const pool = require("../database/pool");
const env = require("../config/env");
const { queueNotifications } = require("../services/notificationService");
const {
  VALID_TRANSITIONS,
  VEHICLE_TYPES,
  assignBestDriver,
  countEligibleDrivers,
  estimateTrip,
  generateAvailableSlots,
  getSchedulingRules,
  logEvent,
  validateScheduledTimestamp,
} = require("../services/scheduledRideService");

const BASE_RIDE_SELECT = `
  SELECT sr.*,
         u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
         d.name AS driver_name, d.email AS driver_email, d.phone AS driver_phone,
         dp.vehicle_make, dp.vehicle_model, dp.vehicle_number, dp.vehicle_type AS driver_vehicle_type
  FROM scheduled_rides sr
  JOIN users u ON u.id = sr.user_id
  LEFT JOIN users d ON d.id = sr.driver_id
  LEFT JOIN driver_profiles dp ON dp.driver_id = sr.driver_id
`;

function parseCoordinate(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    return null;
  }
  return num;
}

function sanitizeRideForRole(ride, viewerRole, viewerId) {
  const isOwner = Number(ride.user_id) === Number(viewerId);
  const isAssignedDriver = Number(ride.driver_id) === Number(viewerId);
  const isAdmin = viewerRole === "admin";
  if (isOwner || isAssignedDriver || isAdmin) {
    return ride;
  }
  return {
    ...ride,
    customer_email: undefined,
    customer_phone: undefined,
  };
}

async function checkAvailability(request, response, next) {
  try {
    const rules = getSchedulingRules();
    const {
      date,
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
      timezoneOffsetMinutes,
    } = request.query;

    const tzOffset =
      timezoneOffsetMinutes !== undefined &&
      timezoneOffsetMinutes !== "" &&
      Number.isFinite(Number(timezoneOffsetMinutes))
        ? Number(timezoneOffsetMinutes)
        : 330;

    let slots = [];
    if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return response.status(400).json({ error: "date must use YYYY-MM-DD format" });
      }
      slots = generateAvailableSlots(date, tzOffset);
    }

    const pLat = parseCoordinate(pickupLat, -90, 90);
    const pLng = parseCoordinate(pickupLng, -180, 180);
    const dLat = parseCoordinate(dropoffLat, -90, 90);
    const dLng = parseCoordinate(dropoffLng, -180, 180);

    const hasCoords = pLat !== null && pLng !== null && dLat !== null && dLng !== null;
    const sampleSlot = slots.find((s) => s.available)?.iso || new Date(Date.now() + rules.minAdvanceMinutes * 60000).toISOString();

    const estimates = await Promise.all(
      Object.keys(VEHICLE_TYPES).map(async (vehicleKey) => {
        const trip = hasCoords
          ? estimateTrip(vehicleKey, pLat, pLng, dLat, dLng)
          : {
              vehicleType: vehicleKey,
              label: VEHICLE_TYPES[vehicleKey].label,
              seats: VEHICLE_TYPES[vehicleKey].seats,
              distanceKm: null,
              durationMinutes: null,
              estimatedFare: VEHICLE_TYPES[vehicleKey].minFare,
            };
        const availableDrivers = await countEligibleDrivers(
          vehicleKey,
          sampleSlot,
          trip.durationMinutes || 30,
          pLat,
          pLng
        );
        return { ...trip, availableDrivers };
      })
    );

    return response.json({
      data: {
        rules,
        slots,
        estimates,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function createScheduledRide(request, response, next) {
  const {
    pickupAddress,
    pickupLat,
    pickupLng,
    dropoffAddress,
    dropoffLat,
    dropoffLng,
    scheduledAt,
    timezone = "Asia/Kolkata",
    vehicleType,
    driverInstructions = "",
  } = request.body;

  const pLat = parseCoordinate(pickupLat, -90, 90);
  const pLng = parseCoordinate(pickupLng, -180, 180);
  const dLat = parseCoordinate(dropoffLat, -90, 90);
  const dLng = parseCoordinate(dropoffLng, -180, 180);

  if (typeof pickupAddress !== "string" || !pickupAddress.trim() || pLat === null || pLng === null) {
    return response.status(400).json({ error: "Valid pickup address and coordinates are required" });
  }
  if (typeof dropoffAddress !== "string" || !dropoffAddress.trim() || dLat === null || dLng === null) {
    return response.status(400).json({ error: "Valid drop-off address and coordinates are required" });
  }
  if (!VEHICLE_TYPES[vehicleType]) {
    return response.status(400).json({ error: "vehicleType must be bike, auto, sedan, or suv" });
  }

  const timeCheck = validateScheduledTimestamp(scheduledAt);
  if (!timeCheck.valid) {
    return response.status(400).json({ error: timeCheck.error });
  }

  const instructions = typeof driverInstructions === "string" ? driverInstructions.trim().slice(0, 500) : "";
  const estimate = estimateTrip(vehicleType, pLat, pLng, dLat, dLng);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO scheduled_rides
         (user_id, pickup_address, pickup_lat, pickup_lng,
          dropoff_address, dropoff_lat, dropoff_lng,
          scheduled_at, timezone, vehicle_type,
          distance_km, duration_minutes, estimated_fare,
          driver_instructions, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'scheduled')
       RETURNING *`,
      [
        request.user.sub,
        pickupAddress.trim().slice(0, 255),
        pLat,
        pLng,
        dropoffAddress.trim().slice(0, 255),
        dLat,
        dLng,
        timeCheck.date.toISOString(),
        typeof timezone === "string" && timezone.trim() ? timezone.trim().slice(0, 64) : "Asia/Kolkata",
        vehicleType,
        estimate.distanceKm,
        estimate.durationMinutes,
        estimate.estimatedFare,
        instructions || null,
      ]
    );

    const createdRide = inserted.rows[0];
    await logEvent(client, createdRide.id, request.user.sub, "created", null, "scheduled", {
      vehicleType,
      estimatedFare: estimate.estimatedFare,
      distanceKm: estimate.distanceKm,
    });

    const assignment = await assignBestDriver(createdRide.id, request.user.sub, client);
    await client.query("COMMIT");

    const pickupLabel = timeCheck.date.toLocaleString("en-IN", {
      timeZone: createdRide.timezone || "Asia/Kolkata",
    });
    queueNotifications(
      [request.user.sub],
      "scheduled_ride_created",
      "Scheduled ride confirmed",
      `Your ${VEHICLE_TYPES[vehicleType].label} ride from ${createdRide.pickup_address} to ${createdRide.dropoff_address} is booked for ${pickupLabel}.`,
      { scheduledRideId: createdRide.id }
    );

    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [createdRide.id]);
    return response.status(201).json({
      data: {
        ride: fullResult.rows[0],
        driverAssigned: assignment.assigned,
        assignmentMessage: assignment.assigned
          ? `Driver ${assignment.driver.name} assigned`
          : "Ride scheduled. We will automatically assign a driver when one becomes available.",
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return response.status(409).json({
        error: "You already have an active scheduled ride at this exact date and time",
      });
    }
    return next(error);
  } finally {
    client.release();
  }
}

async function listScheduledRides(request, response, next) {
  try {
    const scope = request.query.scope || "all";
    const values = [];
    const conditions = [];

    if (request.user.role === "driver") {
      values.push(request.user.sub);
      conditions.push(`sr.driver_id = $${values.length}`);
    } else if (request.user.role !== "admin") {
      values.push(request.user.sub);
      conditions.push(`sr.user_id = $${values.length}`);
    }

    if (scope === "upcoming") {
      conditions.push("sr.status NOT IN ('completed', 'cancelled')");
    } else if (scope === "past") {
      conditions.push("sr.status IN ('completed', 'cancelled')");
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const orderClause = scope === "upcoming" ? "ORDER BY sr.scheduled_at ASC" : "ORDER BY sr.scheduled_at DESC";

    const result = await pool.query(
      `${BASE_RIDE_SELECT} ${whereClause} ${orderClause} LIMIT 100`,
      values
    );

    const rows = result.rows.map((row) => sanitizeRideForRole(row, request.user.role, request.user.sub));
    return response.json({ data: rows });
  } catch (error) {
    return next(error);
  }
}

async function getScheduledRideById(request, response, next) {
  const rideId = Number(request.params.id);
  if (!Number.isInteger(rideId) || rideId < 1) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }

  try {
    const rideResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    const ride = rideResult.rows[0];
    if (!ride) {
      return response.status(404).json({ error: "Scheduled ride not found" });
    }

    const isOwner = Number(ride.user_id) === Number(request.user.sub);
    const isDriver = Number(ride.driver_id) === Number(request.user.sub);
    const isAdmin = request.user.role === "admin";
    if (!isOwner && !isDriver && !isAdmin) {
      return response.status(403).json({ error: "You are not authorized to view this scheduled ride" });
    }

    const eventsResult = await pool.query(
      `SELECT e.*, a.name AS actor_name
       FROM scheduled_ride_events e
       LEFT JOIN users a ON a.id = e.actor_id
       WHERE e.scheduled_ride_id = $1
       ORDER BY e.created_at DESC`,
      [rideId]
    );

    return response.json({ data: { ride, events: eventsResult.rows } });
  } catch (error) {
    return next(error);
  }
}

async function updateScheduledRide(request, response, next) {
  const rideId = Number(request.params.id);
  if (!Number.isInteger(rideId) || rideId < 1) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existingResult = await client.query(
      "SELECT * FROM scheduled_rides WHERE id = $1 FOR UPDATE",
      [rideId]
    );
    const ride = existingResult.rows[0];
    if (!ride) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Scheduled ride not found" });
    }

    const isOwner = Number(ride.user_id) === Number(request.user.sub);
    const isAdmin = request.user.role === "admin";
    if (!isOwner && !isAdmin) {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Only the passenger or admin can modify this ride" });
    }

    if (!["scheduled", "driver_assigned", "driver_confirmed"].includes(ride.status)) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: `Cannot modify a ride in '${ride.status}' status` });
    }

    const cutoffMs = env.scheduleRescheduleCutoffMinutes * 60 * 1000;
    if (!isAdmin && new Date(ride.scheduled_at).getTime() - Date.now() < cutoffMs) {
      await client.query("ROLLBACK");
      return response.status(400).json({
        error: `Rides cannot be rescheduled within ${env.scheduleRescheduleCutoffMinutes} minutes of pickup`,
      });
    }

    const nextScheduledAt = request.body.scheduledAt || ride.scheduled_at;
    let timeChanged = false;
    let parsedDate = new Date(ride.scheduled_at);
    if (request.body.scheduledAt) {
      const check = validateScheduledTimestamp(request.body.scheduledAt);
      if (!check.valid) {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: check.error });
      }
      parsedDate = check.date;
      timeChanged = parsedDate.getTime() !== new Date(ride.scheduled_at).getTime();
    }

    const nextVehicleType = request.body.vehicleType || ride.vehicle_type;
    if (!VEHICLE_TYPES[nextVehicleType]) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "vehicleType must be bike, auto, sedan, or suv" });
    }

    const nextPickupAddress = request.body.pickupAddress?.trim() || ride.pickup_address;
    const nextPickupLat = request.body.pickupLat !== undefined ? parseCoordinate(request.body.pickupLat, -90, 90) : ride.pickup_lat;
    const nextPickupLng = request.body.pickupLng !== undefined ? parseCoordinate(request.body.pickupLng, -180, 180) : ride.pickup_lng;
    const nextDropoffAddress = request.body.dropoffAddress?.trim() || ride.dropoff_address;
    const nextDropoffLat = request.body.dropoffLat !== undefined ? parseCoordinate(request.body.dropoffLat, -90, 90) : ride.dropoff_lat;
    const nextDropoffLng = request.body.dropoffLng !== undefined ? parseCoordinate(request.body.dropoffLng, -180, 180) : ride.dropoff_lng;

    if (nextPickupLat === null || nextPickupLng === null || nextDropoffLat === null || nextDropoffLng === null) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "Invalid pickup or drop-off coordinates" });
    }

    const nextInstructions =
      request.body.driverInstructions !== undefined
        ? String(request.body.driverInstructions).trim().slice(0, 500) || null
        : ride.driver_instructions;

    const estimate = estimateTrip(nextVehicleType, nextPickupLat, nextPickupLng, nextDropoffLat, nextDropoffLng);
    const vehicleChanged = nextVehicleType !== ride.vehicle_type;
    const needsReassign = timeChanged || vehicleChanged;

    const updated = await client.query(
      `UPDATE scheduled_rides
       SET scheduled_at = $2,
           vehicle_type = $3,
           pickup_address = $4,
           pickup_lat = $5,
           pickup_lng = $6,
           dropoff_address = $7,
           dropoff_lat = $8,
           dropoff_lng = $9,
           distance_km = $10,
           duration_minutes = $11,
           estimated_fare = $12,
           driver_instructions = $13,
           driver_id = CASE WHEN $14 THEN NULL ELSE driver_id END,
           status = CASE WHEN $14 THEN 'scheduled' ELSE status END,
           reminder_sent_at = CASE WHEN $15 THEN NULL ELSE reminder_sent_at END,
           reschedule_count = reschedule_count + CASE WHEN $15 THEN 1 ELSE 0 END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        rideId,
        parsedDate.toISOString(),
        nextVehicleType,
        nextPickupAddress.slice(0, 255),
        nextPickupLat,
        nextPickupLng,
        nextDropoffAddress.slice(0, 255),
        nextDropoffLat,
        nextDropoffLng,
        estimate.distanceKm,
        estimate.durationMinutes,
        estimate.estimatedFare,
        nextInstructions,
        needsReassign,
        timeChanged,
      ]
    );

    await logEvent(
      client,
      rideId,
      request.user.sub,
      timeChanged ? "rescheduled" : "updated",
      ride.status,
      updated.rows[0].status,
      { scheduledAt: parsedDate.toISOString(), vehicleType: nextVehicleType }
    );

    if (needsReassign) {
      await assignBestDriver(rideId, request.user.sub, client);
    }

    await client.query("COMMIT");

    if (needsReassign && ride.driver_id) {
      queueNotifications(
        [ride.driver_id],
        "scheduled_ride_updated",
        "Scheduled ride updated",
        `Ride #${rideId} was rescheduled or updated by the passenger and is being reassigned.`,
        { scheduledRideId: rideId }
      );
    }

    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    return response.json({ data: fullResult.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return response.status(409).json({
        error: "You already have another active scheduled ride at this date and time",
      });
    }
    return next(error);
  } finally {
    client.release();
  }
}

async function cancelScheduledRide(request, response, next) {
  const rideId = Number(request.params.id);
  if (!Number.isInteger(rideId) || rideId < 1) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }
  const reason = typeof request.body?.reason === "string" ? request.body.reason.trim().slice(0, 300) : "";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM scheduled_rides WHERE id = $1 FOR UPDATE", [rideId]);
    const ride = result.rows[0];
    if (!ride) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Scheduled ride not found" });
    }

    const isOwner = Number(ride.user_id) === Number(request.user.sub);
    const isDriver = Number(ride.driver_id) === Number(request.user.sub);
    const isAdmin = request.user.role === "admin";
    if (!isOwner && !isDriver && !isAdmin) {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Not authorized to cancel this ride" });
    }
    if (["completed", "cancelled", "in_progress"].includes(ride.status)) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: `Cannot cancel a ride in '${ride.status}' status` });
    }

    if (isDriver && !isOwner && !isAdmin) {
      await client.query(
        `UPDATE scheduled_rides
         SET driver_id = NULL,
             status = 'scheduled',
             rejected_driver_ids = array_append(rejected_driver_ids, $2::integer),
             updated_at = NOW()
         WHERE id = $1`,
        [rideId, request.user.sub]
      );
      await logEvent(client, rideId, request.user.sub, "driver_cancelled_reassign", ride.status, "scheduled", {
        reason,
      });
      const reassignment = await assignBestDriver(rideId, request.user.sub, client);
      await client.query("COMMIT");

      if (!reassignment.assigned) {
        queueNotifications(
          [ride.user_id],
          "scheduled_driver_reassignment",
          "Finding a new driver",
          `Your driver had to cancel ride #${rideId}. We are automatically searching for another nearby driver.`,
          { scheduledRideId: rideId }
        );
      }

      const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
      return response.json({ data: { ride: fullResult.rows[0], reassigned: reassignment.assigned } });
    }

    const cancelledBy = isAdmin && !isOwner ? "admin" : "user";
    await client.query(
      `UPDATE scheduled_rides
       SET status = 'cancelled',
           cancellation_reason = $2,
           cancelled_by = $3,
           cancelled_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [rideId, reason || null, cancelledBy]
    );
    await logEvent(client, rideId, request.user.sub, "cancelled", ride.status, "cancelled", {
      cancelledBy,
      reason,
    });
    await client.query("COMMIT");

    const recipients = [ride.user_id];
    if (ride.driver_id) recipients.push(ride.driver_id);
    queueNotifications(
      recipients,
      "scheduled_ride_cancelled",
      "Scheduled ride cancelled",
      `Scheduled ride from ${ride.pickup_address} to ${ride.dropoff_address} has been cancelled.`,
      { scheduledRideId: rideId, reason }
    );

    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    return response.json({ data: { ride: fullResult.rows[0], reassigned: false } });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function driverAcceptRide(request, response, next) {
  const rideId = Number(request.params.id);
  if (!Number.isInteger(rideId) || rideId < 1) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM scheduled_rides WHERE id = $1 FOR UPDATE", [rideId]);
    const ride = result.rows[0];
    if (!ride || Number(ride.driver_id) !== Number(request.user.sub)) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Assigned scheduled ride not found" });
    }
    if (ride.status !== "driver_assigned") {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: `Ride cannot be accepted from '${ride.status}' status` });
    }

    await client.query(
      `UPDATE scheduled_rides
       SET status = 'driver_confirmed',
           driver_confirmed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [rideId]
    );
    await logEvent(client, rideId, request.user.sub, "driver_confirmed", "driver_assigned", "driver_confirmed");
    await client.query("COMMIT");

    queueNotifications(
      [ride.user_id],
      "scheduled_driver_confirmed",
      "Driver confirmed your scheduled ride",
      `Your driver has confirmed pickup from ${ride.pickup_address}.`,
      { scheduledRideId: rideId }
    );

    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    return response.json({ data: fullResult.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function driverRejectRide(request, response, next) {
  const rideId = Number(request.params.id);
  if (!Number.isInteger(rideId) || rideId < 1) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM scheduled_rides WHERE id = $1 FOR UPDATE", [rideId]);
    const ride = result.rows[0];
    if (!ride || Number(ride.driver_id) !== Number(request.user.sub)) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Assigned scheduled ride not found" });
    }
    if (ride.status !== "driver_assigned") {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "Only newly assigned rides can be rejected" });
    }

    await client.query(
      `UPDATE scheduled_rides
       SET driver_id = NULL,
           status = 'scheduled',
           rejected_driver_ids = array_append(rejected_driver_ids, $2::integer),
           updated_at = NOW()
       WHERE id = $1`,
      [rideId, request.user.sub]
    );
    await logEvent(client, rideId, request.user.sub, "driver_rejected", "driver_assigned", "scheduled");
    const reassignment = await assignBestDriver(rideId, request.user.sub, client);
    await client.query("COMMIT");

    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    return response.json({ data: { ride: fullResult.rows[0], reassigned: reassignment.assigned } });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function updateRideStatus(request, response, next) {
  const rideId = Number(request.params.id);
  const { status: nextStatus } = request.body;
  if (!Number.isInteger(rideId) || rideId < 1 || typeof nextStatus !== "string") {
    return response.status(400).json({ error: "Valid scheduled ride id and status are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM scheduled_rides WHERE id = $1 FOR UPDATE", [rideId]);
    const ride = result.rows[0];
    if (!ride) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Scheduled ride not found" });
    }

    const isDriver = Number(ride.driver_id) === Number(request.user.sub);
    const isAdmin = request.user.role === "admin";
    if (!isDriver && !isAdmin) {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Only the assigned driver or admin can update ride status" });
    }

    const allowedNext = VALID_TRANSITIONS[ride.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      await client.query("ROLLBACK");
      return response.status(400).json({
        error: `Invalid status transition from '${ride.status}' to '${nextStatus}'`,
      });
    }

    const timestampColumn =
      nextStatus === "driver_arriving"
        ? "driver_arriving_at"
        : nextStatus === "in_progress"
          ? "started_at"
          : "completed_at";

    await client.query(
      `UPDATE scheduled_rides
       SET status = $2,
           ${timestampColumn} = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [rideId, nextStatus]
    );
    await logEvent(client, rideId, request.user.sub, `status_${nextStatus}`, ride.status, nextStatus);
    await client.query("COMMIT");

    if (nextStatus === "driver_arriving") {
      queueNotifications(
        [ride.user_id],
        "scheduled_driver_arriving",
        "Your driver is arriving",
        `Your driver is on the way to ${ride.pickup_address}.`,
        { scheduledRideId: rideId }
      );
    } else if (nextStatus === "completed") {
      queueNotifications(
        [ride.user_id],
        "scheduled_ride_completed",
        "Scheduled ride completed",
        `Your ride from ${ride.pickup_address} to ${ride.dropoff_address} is complete. Thank you for riding with RideGo!`,
        { scheduledRideId: rideId }
      );
    }

    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    return response.json({ data: fullResult.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function triggerAutoAssign(request, response, next) {
  const rideId = Number(request.params.id);
  if (!Number.isInteger(rideId) || rideId < 1) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }
  try {
    const result = await assignBestDriver(rideId, request.user.sub);
    const fullResult = await pool.query(`${BASE_RIDE_SELECT} WHERE sr.id = $1`, [rideId]);
    return response.json({ data: { ...result, ride: fullResult.rows[0] || null } });
  } catch (error) {
    return next(error);
  }
}

async function updateDriverAvailability(request, response, next) {
  const { vehicleType, isAvailable, lastLat, lastLng } = request.body;
  if (vehicleType && !VEHICLE_TYPES[vehicleType]) {
    return response.status(400).json({ error: "vehicleType must be bike, auto, sedan, or suv" });
  }

  try {
    const pLat = lastLat !== undefined ? parseCoordinate(lastLat, -90, 90) : null;
    const pLng = lastLng !== undefined ? parseCoordinate(lastLng, -180, 180) : null;

    await pool.query(
      `INSERT INTO driver_profiles (driver_id, vehicle_type, is_available, last_lat, last_lng, updated_at)
       VALUES ($1, COALESCE($2, 'sedan'), COALESCE($3, TRUE), $4, $5, NOW())
       ON CONFLICT (driver_id) DO UPDATE
       SET vehicle_type = COALESCE($2, driver_profiles.vehicle_type),
           is_available = COALESCE($3, driver_profiles.is_available),
           last_lat = COALESCE($4, driver_profiles.last_lat),
           last_lng = COALESCE($5, driver_profiles.last_lng),
           updated_at = NOW()`,
      [request.user.sub, vehicleType || null, typeof isAvailable === "boolean" ? isAvailable : null, pLat, pLng]
    );

    const profile = await pool.query("SELECT * FROM driver_profiles WHERE driver_id = $1", [request.user.sub]);
    return response.json({ data: profile.rows[0] });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  cancelScheduledRide,
  checkAvailability,
  createScheduledRide,
  driverAcceptRide,
  driverRejectRide,
  getScheduledRideById,
  listScheduledRides,
  triggerAutoAssign,
  updateDriverAvailability,
  updateRideStatus,
  updateScheduledRide,
};
