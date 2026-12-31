const crypto = require("node:crypto");
const pool = require("../database/pool");
const env = require("../config/env");
const { notifyUsers, queueNotifications } = require("./notificationService");
const {
  ACTIVE_STATUSES,
  assignBestDriver,
  calculateDistanceKm,
  estimateTrip,
  logEvent,
} = require("./scheduledRideService");

function generateInviteCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function generateBoardingOtp() {
  return String(crypto.randomInt(1000, 10000));
}

function generateShareToken() {
  return crypto.randomBytes(16).toString("hex");
}

async function recalculateSharedSplit(scheduledRideId, client) {
  const rideResult = await client.query(
    `SELECT id, vehicle_type, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng,
            distance_km, estimated_fare
     FROM scheduled_rides
     WHERE id = $1
     FOR UPDATE`,
    [scheduledRideId]
  );
  const ride = rideResult.rows[0];
  if (!ride) return [];

  const membersResult = await client.query(
    `SELECT id, user_id, role, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, status
     FROM scheduled_ride_members
     WHERE scheduled_ride_id = $1
       AND status NOT IN ('cancelled', 'no_show')
     ORDER BY CASE WHEN role = 'host' THEN 0 ELSE 1 END, id ASC`,
    [scheduledRideId]
  );
  const activeMembers = membersResult.rows;
  if (!activeMembers.length) return [];

  const withMetrics = activeMembers.map((member) => {
    const memberDistanceKm = calculateDistanceKm(
      member.pickup_lat,
      member.pickup_lng,
      member.dropoff_lat,
      member.dropoff_lng
    );
    const distFromHostPickup = calculateDistanceKm(
      ride.pickup_lat,
      ride.pickup_lng,
      member.pickup_lat,
      member.pickup_lng
    );
    const distFromHostDrop = calculateDistanceKm(
      ride.dropoff_lat,
      ride.dropoff_lng,
      member.dropoff_lat,
      member.dropoff_lng
    );
    return { ...member, memberDistanceKm, distFromHostPickup, distFromHostDrop };
  });

  const pickupSorted = [...withMetrics].sort((a, b) => a.distFromHostPickup - b.distFromHostPickup);
  const dropoffSorted = [...withMetrics].sort((a, b) => b.distFromHostDrop - a.distFromHostDrop);

  const pickupOrderMap = new Map(pickupSorted.map((m, idx) => [m.id, idx + 1]));
  const dropoffOrderMap = new Map(dropoffSorted.map((m, idx) => [m.id, idx + 1]));

  const maxMemberDist = Math.max(...withMetrics.map((m) => m.memberDistanceKm), Number(ride.distance_km) || 0.5);
  const multiStopEstimate = estimateTrip(
    ride.vehicle_type,
    ride.pickup_lat,
    ride.pickup_lng,
    ride.dropoff_lat,
    ride.dropoff_lng
  );
  const baseTotalFare = Math.max(Number(ride.estimated_fare), multiStopEstimate.estimatedFare);
  const totalMemberKm = withMetrics.reduce((sum, m) => sum + m.memberDistanceKm, 0) || 1;
  const totalFarePool =
    activeMembers.length === 1
      ? baseTotalFare
      : Number((baseTotalFare * (1 + (activeMembers.length - 1) * 0.08)).toFixed(2));

  let allocated = 0;
  for (let i = 0; i < withMetrics.length; i += 1) {
    const m = withMetrics[i];
    const isLast = i === withMetrics.length - 1;
    const rawShare = isLast
      ? Number(Math.max(totalFarePool - allocated, 0).toFixed(2))
      : Number(((m.memberDistanceKm / totalMemberKm) * totalFarePool).toFixed(2));
    allocated = Number((allocated + rawShare).toFixed(2));

    await client.query(
      `UPDATE scheduled_ride_members
       SET distance_km = $2,
           fare_share = $3,
           pickup_order = $4,
           dropoff_order = $5,
           updated_at = NOW()
       WHERE id = $1`,
      [m.id, m.memberDistanceKm, rawShare, pickupOrderMap.get(m.id), dropoffOrderMap.get(m.id)]
    );
  }

  await client.query(
    `UPDATE scheduled_rides
     SET distance_km = $2,
         estimated_fare = $3,
         updated_at = NOW()
     WHERE id = $1`,
    [scheduledRideId, Number(maxMemberDist.toFixed(2)), totalFarePool]
  );

  const refreshed = await client.query(
    `SELECT m.*, u.name AS user_name, u.gender
     FROM scheduled_ride_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.scheduled_ride_id = $1
     ORDER BY m.pickup_order ASC, m.id ASC`,
    [scheduledRideId]
  );
  return refreshed.rows;
}

async function assignBackupDriver(scheduledRideId, client) {
  const rideResult = await client.query(
    `SELECT id, user_id, driver_id, backup_driver_id, vehicle_type, scheduled_at,
            duration_minutes, rejected_driver_ids, status
     FROM scheduled_rides
     WHERE id = $1`,
    [scheduledRideId]
  );
  const ride = rideResult.rows[0];
  if (!ride || !ride.driver_id || ride.backup_driver_id) return null;

  const excluded = [
    ride.driver_id,
    ride.user_id,
    ...(Array.isArray(ride.rejected_driver_ids) ? ride.rejected_driver_ids : []),
  ];
  const bufferMinutes = Number(ride.duration_minutes) + 30;

  const candidate = await client.query(
    `SELECT u.id, u.name
     FROM users u
     LEFT JOIN driver_profiles dp ON dp.driver_id = u.id
     WHERE u.role = 'driver'
       AND u.driver_approved = TRUE
       AND COALESCE(dp.is_available, TRUE) = TRUE
       AND (dp.vehicle_type IS NULL OR dp.vehicle_type = $1)
       AND NOT (u.id = ANY($2::integer[]))
       AND NOT EXISTS (
         SELECT 1 FROM scheduled_rides sr
         WHERE sr.driver_id = u.id
           AND sr.status = ANY($3::text[])
           AND sr.scheduled_at BETWEEN ($4::timestamptz - make_interval(mins => $5))
                                   AND ($4::timestamptz + make_interval(mins => $5))
       )
     ORDER BY CASE WHEN dp.vehicle_type = $1 THEN 0 ELSE 1 END, u.id ASC
     LIMIT 1`,
    [ride.vehicle_type, excluded, ACTIVE_STATUSES, ride.scheduled_at, bufferMinutes]
  );

  const backup = candidate.rows[0];
  if (!backup) return null;

  await client.query(
    `UPDATE scheduled_rides
     SET backup_driver_id = $2, updated_at = NOW()
     WHERE id = $1`,
    [ride.id, backup.id]
  );
  await client.query(
    `INSERT INTO driver_assignments (scheduled_ride_id, driver_id, assignment_role, status)
     VALUES ($1, $2, 'backup', 'offered')`,
    [ride.id, backup.id]
  );
  return backup;
}

async function processReconfirmationsAndBackups() {
  const dueToAsk = await pool.query(
    `UPDATE scheduled_rides
     SET reconfirm_due_at = NOW() + make_interval(mins => $2),
         updated_at = NOW()
     WHERE status = 'driver_confirmed'
       AND driver_reconfirmed_at IS NULL
       AND reconfirm_due_at IS NULL
       AND scheduled_at > NOW()
       AND scheduled_at <= NOW() + make_interval(mins => $1)
     RETURNING id, user_id, driver_id, pickup_address, scheduled_at`,
    [env.scheduleReconfirmMinutes, env.scheduleReconfirmTimeoutMinutes]
  );

  for (const ride of dueToAsk.rows) {
    await notifyUsers(
      [ride.driver_id],
      "scheduled_reconfirm_required",
      "Please reconfirm your upcoming ride",
      `Ride from ${ride.pickup_address} starts soon. Reconfirm within ${env.scheduleReconfirmTimeoutMinutes} minutes to keep this booking.`,
      { scheduledRideId: ride.id }
    );
    await logEvent(pool, ride.id, null, "reconfirm_requested", "driver_confirmed", "driver_confirmed");
  }

  const timedOut = await pool.query(
    `SELECT id, user_id, driver_id, backup_driver_id, pickup_address
     FROM scheduled_rides
     WHERE status = 'driver_confirmed'
       AND driver_reconfirmed_at IS NULL
       AND reconfirm_due_at IS NOT NULL
       AND reconfirm_due_at < NOW()
       AND scheduled_at > NOW()
     LIMIT 20`
  );

  for (const ride of timedOut.rows) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE scheduled_rides
         SET rejected_driver_ids = array_append(rejected_driver_ids, $2::integer),
             driver_id = NULL,
             backup_driver_id = NULL,
             reconfirm_due_at = NULL,
             driver_reconfirmed_at = NULL,
             status = 'scheduled',
             updated_at = NOW()
         WHERE id = $1`,
        [ride.id, ride.driver_id]
      );
      await logEvent(client, ride.id, null, "driver_reconfirm_timeout", "driver_confirmed", "scheduled", {
        previousDriverId: ride.driver_id,
      });

      if (ride.backup_driver_id) {
        await client.query(
          `UPDATE scheduled_rides
           SET driver_id = $2,
               status = 'driver_assigned',
               driver_assigned_at = NOW(),
               updated_at = NOW()
           WHERE id = $1`,
          [ride.id, ride.backup_driver_id]
        );
        await client.query(
          `INSERT INTO driver_assignments (scheduled_ride_id, driver_id, assignment_role, status)
           VALUES ($1, $2, 'primary', 'offered')`,
          [ride.id, ride.backup_driver_id]
        );
        await logEvent(client, ride.id, null, "backup_driver_promoted", "scheduled", "driver_assigned", {
          driverId: ride.backup_driver_id,
        });
        await client.query("COMMIT");
        queueNotifications(
          [ride.user_id, ride.backup_driver_id],
          "scheduled_backup_promoted",
          "Backup driver assigned",
          `Primary driver did not reconfirm. Backup driver has been assigned for ${ride.pickup_address}.`,
          { scheduledRideId: ride.id }
        );
      } else {
        await assignBestDriver(ride.id, null, client);
        await client.query("COMMIT");
      }
    } catch (error) {
      await client.query("ROLLBACK");
      console.error(`Reconfirm timeout handler failed for #${ride.id}:`, error.message);
    } finally {
      client.release();
    }
  }
}

async function materializeRecurrences() {
  const active = await pool.query(
    `SELECT *, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until_iso
     FROM scheduled_ride_recurrences
     WHERE status = 'active' AND active_until >= CURRENT_DATE
     LIMIT 30`
  );

  for (const rec of active.rows) {
    const payload = rec.template_payload || {};
    if (!payload.pickupAddress || !payload.dropoffAddress || !payload.vehicleType) continue;
    const [hour, minute] = String(rec.pickup_time_local || "09:00").split(":").map(Number);
    const activeUntilIso = rec.active_until_iso;

    for (let offset = 0; offset <= env.scheduleMaxDaysShared; offset += 1) {
      const target = new Date();
      target.setDate(target.getDate() + offset);
      const dayOfWeek = target.getDay();
      if (rec.frequency === "weekly" && Array.isArray(rec.days_of_week) && rec.days_of_week.length) {
        if (!rec.days_of_week.includes(dayOfWeek)) continue;
      }
      const pad = (n) => String(n).padStart(2, "0");
      const dateIso = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
      if (dateIso > activeUntilIso) continue;

      const scheduledDate = new Date(
        Date.UTC(target.getFullYear(), target.getMonth(), target.getDate(), hour, minute, 0) - 330 * 60000
      );
      if (scheduledDate.getTime() <= Date.now() + env.scheduleMinAdvanceMinutes * 60000) continue;

      const exists = await pool.query(
        `SELECT 1 FROM scheduled_rides
         WHERE recurrence_id = $1 AND scheduled_at::date = $2::date
         LIMIT 1`,
        [rec.id, dateIso]
      );
      if (exists.rowCount > 0) continue;

      const est = estimateTrip(
        payload.vehicleType,
        Number(payload.pickupLat),
        Number(payload.pickupLng),
        Number(payload.dropoffLat),
        Number(payload.dropoffLng)
      );
      const created = await pool.query(
        `INSERT INTO scheduled_rides
           (user_id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
            scheduled_at, timezone, vehicle_type, distance_km, duration_minutes, estimated_fare,
            driver_instructions, is_shared, women_only, max_riders, recurrence_id, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'scheduled')
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [
          rec.user_id,
          payload.pickupAddress,
          payload.pickupLat,
          payload.pickupLng,
          payload.dropoffAddress,
          payload.dropoffLat,
          payload.dropoffLng,
          scheduledDate.toISOString(),
          rec.timezone || "Asia/Kolkata",
          payload.vehicleType,
          est.distanceKm,
          est.durationMinutes,
          est.estimatedFare,
          payload.driverInstructions || null,
          Boolean(payload.isShared),
          Boolean(payload.womenOnly),
          Number(payload.maxRiders || 4),
          rec.id,
        ]
      );
      if (created.rowCount > 0) {
        await assignBestDriver(created.rows[0].id, null).catch(() => {});
      }
    }
  }
}

module.exports = {
  assignBackupDriver,
  generateBoardingOtp,
  generateInviteCode,
  generateShareToken,
  materializeRecurrences,
  processReconfirmationsAndBackups,
  recalculateSharedSplit,
};
