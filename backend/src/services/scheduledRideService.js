const pool = require("../database/pool");
const env = require("../config/env");
const { notifyUsers, queueNotifications } = require("./notificationService");

const VEHICLE_TYPES = {
  bike: {
    key: "bike",
    label: "Bike",
    seats: 1,
    baseFare: 25,
    perKm: 9,
    perMin: 1.5,
    minFare: 40,
    avgSpeedKmh: 28,
  },
  auto: {
    key: "auto",
    label: "Auto",
    seats: 3,
    baseFare: 35,
    perKm: 13,
    perMin: 2,
    minFare: 55,
    avgSpeedKmh: 24,
  },
  sedan: {
    key: "sedan",
    label: "Sedan",
    seats: 4,
    baseFare: 60,
    perKm: 18,
    perMin: 2.5,
    minFare: 110,
    avgSpeedKmh: 30,
  },
  suv: {
    key: "suv",
    label: "SUV",
    seats: 6,
    baseFare: 90,
    perKm: 24,
    perMin: 3.5,
    minFare: 160,
    avgSpeedKmh: 28,
  },
};

const ACTIVE_STATUSES = [
  "scheduled",
  "driver_assigned",
  "driver_confirmed",
  "driver_arriving",
  "in_progress",
];

const VALID_TRANSITIONS = {
  driver_confirmed: ["driver_arriving"],
  driver_arriving: ["in_progress"],
  in_progress: ["completed"],
};

const ROAD_DISTANCE_FACTOR = 1.25;
const DRIVER_BUFFER_MINUTES = 30;

function getSchedulingRules() {
  return {
    minAdvanceMinutes: env.scheduleMinAdvanceMinutes,
    maxAdvanceDays: env.scheduleMaxAdvanceDays,
    reminderMinutes: env.scheduleReminderMinutes,
    slotIntervalMinutes: env.scheduleSlotIntervalMinutes,
    rescheduleCutoffMinutes: env.scheduleRescheduleCutoffMinutes,
    vehicleTypes: Object.values(VEHICLE_TYPES),
  };
}

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function calculateDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng) {
  const earthRadiusKm = 6371;
  const dLat = toRadians(dropoffLat - pickupLat);
  const dLng = toRadians(dropoffLng - pickupLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(pickupLat)) *
      Math.cos(toRadians(dropoffLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const rawKm = earthRadiusKm * c;
  return Number(Math.max(rawKm * ROAD_DISTANCE_FACTOR, 0.5).toFixed(2));
}

function estimateTrip(vehicleTypeKey, pickupLat, pickupLng, dropoffLat, dropoffLng) {
  const vehicle = VEHICLE_TYPES[vehicleTypeKey];
  if (!vehicle) {
    throw new Error("Invalid vehicle type");
  }
  const distanceKm = calculateDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng);
  const durationMinutes = Math.max(Math.round((distanceKm / vehicle.avgSpeedKmh) * 60), 5);
  const rawFare =
    vehicle.baseFare + distanceKm * vehicle.perKm + durationMinutes * vehicle.perMin;
  const estimatedFare = Number(Math.max(rawFare, vehicle.minFare).toFixed(2));
  return {
    vehicleType: vehicle.key,
    label: vehicle.label,
    seats: vehicle.seats,
    distanceKm,
    durationMinutes,
    estimatedFare,
  };
}

function validateScheduledTimestamp(isoString) {
  const parsed = new Date(isoString);
  if (!isoString || Number.isNaN(parsed.getTime())) {
    return { valid: false, error: "A valid scheduled date and time is required" };
  }
  const now = Date.now();
  const minTime = now + env.scheduleMinAdvanceMinutes * 60 * 1000;
  const maxTime = now + env.scheduleMaxAdvanceDays * 24 * 60 * 60 * 1000;

  if (parsed.getTime() < now) {
    return { valid: false, error: "Scheduled pickup time cannot be in the past" };
  }
  if (parsed.getTime() < minTime) {
    return {
      valid: false,
      error: `Rides must be scheduled at least ${env.scheduleMinAdvanceMinutes} minutes in advance`,
    };
  }
  if (parsed.getTime() > maxTime) {
    return {
      valid: false,
      error: `Rides can be scheduled at most ${env.scheduleMaxAdvanceDays} days in advance`,
    };
  }
  return { valid: true, date: parsed };
}

function generateAvailableSlots(dateStr, timezoneOffsetMinutes = 330) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const interval = env.scheduleSlotIntervalMinutes;
  const now = Date.now();
  const minTime = now + env.scheduleMinAdvanceMinutes * 60 * 1000;
  const maxTime = now + env.scheduleMaxAdvanceDays * 24 * 60 * 60 * 1000;
  const slots = [];

  for (let minutes = 0; minutes < 24 * 60; minutes += interval) {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    const utcMs = Date.UTC(year, month - 1, day, hour, minute, 0) - timezoneOffsetMinutes * 60 * 1000;
    const slotDate = new Date(utcMs);
    const available = slotDate.getTime() >= minTime && slotDate.getTime() <= maxTime;
    slots.push({
      iso: slotDate.toISOString(),
      label: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      available,
    });
  }
  return slots;
}

async function logEvent(executor, rideId, actorId, eventType, fromStatus, toStatus, details = {}) {
  await executor.query(
    `INSERT INTO scheduled_ride_events
       (scheduled_ride_id, actor_id, event_type, from_status, to_status, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [rideId, actorId || null, eventType, fromStatus || null, toStatus || null, JSON.stringify(details)]
  );
}

async function countEligibleDrivers(vehicleType, scheduledAt, durationMinutes = 30, pickupLat = null, pickupLng = null) {
  const result = await pool.query(
    `SELECT COUNT(*)::integer AS eligible_count
     FROM users u
     LEFT JOIN driver_profiles dp ON dp.driver_id = u.id
     WHERE u.role = 'driver'
       AND u.driver_approved = TRUE
       AND COALESCE(dp.is_available, TRUE) = TRUE
       AND (dp.vehicle_type IS NULL OR dp.vehicle_type = $1)
       AND NOT EXISTS (
         SELECT 1
         FROM scheduled_rides sr
         WHERE sr.driver_id = u.id
           AND sr.status = ANY($2::text[])
           AND sr.scheduled_at BETWEEN ($3::timestamptz - make_interval(mins => $4))
                                   AND ($3::timestamptz + make_interval(mins => $4))
       )`,
    [
      vehicleType,
      ACTIVE_STATUSES,
      scheduledAt,
      Number(durationMinutes) + DRIVER_BUFFER_MINUTES,
    ]
  );
  return Number(result.rows[0]?.eligible_count || 0);
}

async function assignBestDriver(scheduledRideId, actorId = null, existingClient = null) {
  const ownsClient = !existingClient;
  const client = existingClient || (await pool.connect());

  try {
    if (ownsClient) {
      await client.query("BEGIN");
    }

    const rideResult = await client.query(
      `SELECT id, user_id, driver_id, pickup_address, pickup_lat, pickup_lng,
              dropoff_address, scheduled_at, vehicle_type, duration_minutes,
              status, rejected_driver_ids
       FROM scheduled_rides
       WHERE id = $1
       FOR UPDATE`,
      [scheduledRideId]
    );

    const ride = rideResult.rows[0];
    if (!ride || ride.status !== "scheduled") {
      if (ownsClient) await client.query("ROLLBACK");
      return { assigned: false, reason: "Ride is not awaiting driver assignment" };
    }

    const bufferMinutes = Number(ride.duration_minutes) + DRIVER_BUFFER_MINUTES;
    const rejectedIds = Array.isArray(ride.rejected_driver_ids) ? ride.rejected_driver_ids : [];

    const candidateResult = await client.query(
      `SELECT u.id, u.name, u.phone,
              dp.vehicle_type, dp.vehicle_make, dp.vehicle_model, dp.vehicle_number,
              dp.last_lat, dp.last_lng,
              CASE
                WHEN dp.last_lat IS NOT NULL AND dp.last_lng IS NOT NULL
                THEN (
                  6371 * acos(
                    LEAST(1.0, GREATEST(-1.0,
                      cos(radians($5)) * cos(radians(dp.last_lat)) *
                      cos(radians(dp.last_lng) - radians($6)) +
                      sin(radians($5)) * sin(radians(dp.last_lat))
                    ))
                  )
                )
                ELSE 99999
              END AS distance_from_pickup_km,
              (
                SELECT COUNT(*)::integer
                FROM scheduled_rides active_sr
                WHERE active_sr.driver_id = u.id
                  AND active_sr.status = ANY($2::text[])
              ) AS active_count
       FROM users u
       LEFT JOIN driver_profiles dp ON dp.driver_id = u.id
       WHERE u.role = 'driver'
         AND u.driver_approved = TRUE
         AND u.id <> $7
         AND COALESCE(dp.is_available, TRUE) = TRUE
         AND (dp.vehicle_type IS NULL OR dp.vehicle_type = $1)
         AND NOT (u.id = ANY($8::integer[]))
         AND NOT EXISTS (
           SELECT 1
           FROM scheduled_rides conflict_sr
           WHERE conflict_sr.driver_id = u.id
             AND conflict_sr.id <> $9
             AND conflict_sr.status = ANY($2::text[])
             AND conflict_sr.scheduled_at BETWEEN ($3::timestamptz - make_interval(mins => $4))
                                              AND ($3::timestamptz + make_interval(mins => $4))
         )
       ORDER BY
         CASE WHEN dp.vehicle_type = $1 THEN 0 ELSE 1 END,
         distance_from_pickup_km ASC,
         active_count ASC,
         u.id ASC
       LIMIT 1`,
      [
        ride.vehicle_type,
        ACTIVE_STATUSES,
        ride.scheduled_at,
        bufferMinutes,
        ride.pickup_lat,
        ride.pickup_lng,
        ride.user_id,
        rejectedIds,
        ride.id,
      ]
    );

    const driver = candidateResult.rows[0];
    if (!driver) {
      if (ownsClient) await client.query("COMMIT");
      return { assigned: false, reason: "No eligible drivers available for this slot" };
    }

    const updated = await client.query(
      `UPDATE scheduled_rides
       SET driver_id = $2,
           status = 'driver_assigned',
           driver_assigned_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [ride.id, driver.id]
    );

    await logEvent(client, ride.id, actorId, "driver_assigned", "scheduled", "driver_assigned", {
      driverId: driver.id,
      driverName: driver.name,
    });

    if (ownsClient) {
      await client.query("COMMIT");
    }

    const pickupLabel = new Date(ride.scheduled_at).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
    });

    queueNotifications(
      [ride.user_id],
      "scheduled_driver_assigned",
      "Driver assigned to your scheduled ride",
      `${driver.name} has been assigned for ${ride.pickup_address} to ${ride.dropoff_address} (${pickupLabel}).`,
      { scheduledRideId: ride.id, driverId: driver.id, driverName: driver.name }
    );
    queueNotifications(
      [driver.id],
      "scheduled_ride_request",
      "New scheduled ride assigned",
      `Pickup from ${ride.pickup_address} to ${ride.dropoff_address} at ${pickupLabel}. Please accept or reject.`,
      { scheduledRideId: ride.id }
    );

    return { assigned: true, ride: updated.rows[0], driver };
  } catch (error) {
    if (ownsClient) {
      await client.query("ROLLBACK");
    }
    throw error;
  } finally {
    if (ownsClient) {
      client.release();
    }
  }
}

let schedulerTimer = null;
let jobRunning = false;

async function runScheduledRideTick() {
  if (jobRunning) return;
  jobRunning = true;

  try {
    const pendingRides = await pool.query(
      `SELECT id
       FROM scheduled_rides
       WHERE status = 'scheduled'
         AND driver_id IS NULL
         AND scheduled_at > NOW()
       ORDER BY scheduled_at ASC
       LIMIT 20`
    );

    for (const row of pendingRides.rows) {
      await assignBestDriver(row.id, null).catch((err) => {
        console.error(`Auto-assign failed for scheduled ride #${row.id}:`, err.message);
      });
    }

    const dueReminders = await pool.query(
      `UPDATE scheduled_rides
       SET reminder_sent_at = NOW(), updated_at = NOW()
       WHERE id IN (
         SELECT id
         FROM scheduled_rides
         WHERE reminder_sent_at IS NULL
           AND status IN ('scheduled', 'driver_assigned', 'driver_confirmed')
           AND scheduled_at > NOW()
           AND scheduled_at <= NOW() + make_interval(mins => $1)
         ORDER BY scheduled_at ASC
         LIMIT 50
       )
       RETURNING id, user_id, driver_id, pickup_address, dropoff_address, scheduled_at, timezone`,
      [env.scheduleReminderMinutes]
    );

    for (const ride of dueReminders.rows) {
      const timeLabel = new Date(ride.scheduled_at).toLocaleString("en-IN", {
        timeZone: ride.timezone || "Asia/Kolkata",
      });
      const recipients = ride.driver_id ? [ride.user_id, ride.driver_id] : [ride.user_id];
      await notifyUsers(
        recipients,
        "scheduled_pickup_reminder",
        "Upcoming scheduled pickup reminder",
        `Reminder: Ride from ${ride.pickup_address} to ${ride.dropoff_address} is scheduled for ${timeLabel}.`,
        { scheduledRideId: ride.id }
      );
      await logEvent(pool, ride.id, null, "reminder_sent", null, null, {
        reminderMinutes: env.scheduleReminderMinutes,
      });
    }

    const {
      materializeRecurrences,
      processReconfirmationsAndBackups,
    } = require("./sharedRideService");
    await processReconfirmationsAndBackups();
    await materializeRecurrences();
  } catch (error) {
    console.error("Scheduled ride background job error:", error.message);
  } finally {
    jobRunning = false;
  }
}

function startScheduledRideJob() {
  if (schedulerTimer) return;
  const intervalMs = Math.max(env.scheduleJobIntervalSeconds, 15) * 1000;
  schedulerTimer = setInterval(runScheduledRideTick, intervalMs);
  if (typeof schedulerTimer.unref === "function") {
    schedulerTimer.unref();
  }
  console.log(`Scheduled ride job active (every ${Math.round(intervalMs / 1000)}s)`);
}

function stopScheduledRideJob() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

module.exports = {
  ACTIVE_STATUSES,
  VALID_TRANSITIONS,
  VEHICLE_TYPES,
  assignBestDriver,
  calculateDistanceKm,
  countEligibleDrivers,
  estimateTrip,
  generateAvailableSlots,
  getSchedulingRules,
  logEvent,
  runScheduledRideTick,
  startScheduledRideJob,
  stopScheduledRideJob,
  validateScheduledTimestamp,
};
