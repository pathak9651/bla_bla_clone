const pool = require("../database/pool");
const { queueAdminNotification } = require("../services/notificationService");
const { generateShareToken } = require("../services/sharedRideService");

function parsePositiveInt(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseOptionalCoord(val, min, max) {
  if (val === null || val === undefined || val === "") {
    return null;
  }
  const num = Number(val);
  return Number.isFinite(num) && num >= min && num <= max ? num : undefined;
}

async function updateSafetyProfile(request, response, next) {
  const { gender } = request.body;
  const allowed = ["female", "male", "other", "prefer_not_to_say", null];
  if (!allowed.includes(gender)) {
    return response.status(400).json({ error: "Invalid gender value" });
  }
  try {
    const updated = await pool.query(
      "UPDATE users SET gender = $2 WHERE id = $1 RETURNING id, name, email, role, gender",
      [request.user.sub, gender]
    );
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function listEmergencyContacts(request, response, next) {
  try {
    const result = await pool.query(
      "SELECT * FROM emergency_contacts WHERE user_id = $1 ORDER BY id DESC",
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function addEmergencyContact(request, response, next) {
  const { name, phone, relationship = "" } = request.body;
  if (!name?.trim() || !phone?.trim()) {
    return response.status(400).json({ error: "Name and phone number are required" });
  }
  try {
    const inserted = await pool.query(
      `INSERT INTO emergency_contacts (user_id, name, phone, relationship)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [request.user.sub, name.trim().slice(0, 120), phone.trim().slice(0, 30), relationship.trim().slice(0, 60) || null]
    );
    return response.status(201).json({ data: inserted.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function deleteEmergencyContact(request, response, next) {
  const id = parsePositiveInt(request.params.id);
  if (!id) {
    return response.status(400).json({ error: "Valid contact id is required" });
  }
  try {
    const deleted = await pool.query(
      "DELETE FROM emergency_contacts WHERE id = $1 AND user_id = $2 RETURNING id",
      [id, request.user.sub]
    );
    if (!deleted.rowCount) {
      return response.status(404).json({ error: "Emergency contact not found" });
    }
    return response.json({ data: { deleted: true } });
  } catch (error) {
    return next(error);
  }
}

async function triggerSosAlert(request, response, next) {
  const { scheduledRideId = null, lat = null, lng = null, note = "" } = request.body || {};
  let rideId = null;
  if (scheduledRideId !== null && scheduledRideId !== undefined && scheduledRideId !== "") {
    rideId = parsePositiveInt(scheduledRideId);
    if (!rideId) {
      return response.status(400).json({ error: "Valid scheduledRideId is required" });
    }
  }
  const parsedLat = parseOptionalCoord(lat, -90, 90);
  const parsedLng = parseOptionalCoord(lng, -180, 180);
  if (parsedLat === undefined || parsedLng === undefined) {
    return response.status(400).json({ error: "Invalid coordinates" });
  }
  try {
    if (rideId) {
      const rideCheck = await pool.query("SELECT id FROM scheduled_rides WHERE id = $1", [rideId]);
      if (!rideCheck.rowCount) {
        rideId = null;
      }
    }
    const inserted = await pool.query(
      `INSERT INTO sos_alerts (scheduled_ride_id, user_id, lat, lng, note)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [rideId, request.user.sub, parsedLat, parsedLng, String(note || "").trim().slice(0, 300) || null]
    );
    const alert = inserted.rows[0];
    queueAdminNotification(
      "sos_alert",
      "SOS Emergency Alert",
      `SOS triggered by user #${request.user.sub}${rideId ? ` on scheduled ride #${rideId}` : ""}.`,
      { sosAlertId: alert.id, scheduledRideId: rideId, lat: parsedLat, lng: parsedLng }
    );
    return response.status(201).json({ data: alert });
  } catch (error) {
    return next(error);
  }
}

async function listSosAlerts(_request, response, next) {
  try {
    const result = await pool.query(
      `SELECT s.*, u.name AS user_name, u.phone AS user_phone,
              sr.pickup_address, sr.dropoff_address, sr.status AS ride_status
       FROM sos_alerts s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN scheduled_rides sr ON sr.id = s.scheduled_ride_id
       ORDER BY CASE WHEN s.status = 'open' THEN 0 ELSE 1 END, s.created_at DESC
       LIMIT 50`
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function updateSosAlert(request, response, next) {
  const id = parsePositiveInt(request.params.id);
  const { status } = request.body || {};
  if (!id) {
    return response.status(400).json({ error: "Valid alert id is required" });
  }
  if (!["acknowledged", "resolved"].includes(status)) {
    return response.status(400).json({ error: "status must be acknowledged or resolved" });
  }
  try {
    const updated = await pool.query(
      `UPDATE sos_alerts
       SET status = $2::varchar,
           resolved_by = CASE WHEN $2::varchar = 'resolved' THEN $3::integer ELSE resolved_by END,
           resolved_at = CASE WHEN $2::varchar = 'resolved' THEN NOW() ELSE resolved_at END
       WHERE id = $1::integer
       RETURNING *`,
      [id, status, request.user.sub]
    );
    if (!updated.rowCount) {
      return response.status(404).json({ error: "SOS alert not found" });
    }
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function createTripShareLink(request, response, next) {
  const rideId = parsePositiveInt(request.body?.scheduledRideId);
  if (!rideId) {
    return response.status(400).json({ error: "Valid scheduledRideId is required" });
  }
  try {
    const rideRes = await pool.query(
      `SELECT sr.id, sr.user_id, sr.driver_id,
              EXISTS (
                SELECT 1 FROM scheduled_ride_members m
                WHERE m.scheduled_ride_id = sr.id AND m.user_id = $2
              ) AS is_member
       FROM scheduled_rides sr
       WHERE sr.id = $1`,
      [rideId, request.user.sub]
    );
    const ride = rideRes.rows[0];
    if (!ride) {
      return response.status(404).json({ error: "Scheduled ride not found" });
    }
    const isAuthorized =
      Number(ride.user_id) === Number(request.user.sub) ||
      Number(ride.driver_id) === Number(request.user.sub) ||
      ride.is_member ||
      request.user.role === "admin";
    if (!isAuthorized) {
      return response.status(403).json({ error: "Not authorized to share this trip" });
    }
    const token = generateShareToken();
    const expiresAt = new Date(Date.now() + 24 * 3600000).toISOString();
    const inserted = await pool.query(
      `INSERT INTO trip_share_links (scheduled_ride_id, user_id, token, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [rideId, request.user.sub, token, expiresAt]
    );
    return response.status(201).json({
      data: {
        link: inserted.rows[0],
        trackPath: `/track/${token}`,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function trackTripByToken(request, response, next) {
  const token = String(request.params.token || "").trim();
  try {
    const result = await pool.query(
      `SELECT l.token, l.expires_at, l.active,
              sr.id AS scheduled_ride_id, sr.pickup_address, sr.pickup_lat, sr.pickup_lng,
              sr.dropoff_address, sr.dropoff_lat, sr.dropoff_lng,
              sr.scheduled_at, sr.vehicle_type, sr.status, sr.distance_km, sr.duration_minutes,
              u.name AS rider_first_name,
              d.name AS driver_name,
              dp.vehicle_make, dp.vehicle_model, dp.vehicle_number, dp.last_lat, dp.last_lng
       FROM trip_share_links l
       JOIN scheduled_rides sr ON sr.id = l.scheduled_ride_id
       JOIN users u ON u.id = l.user_id
       LEFT JOIN users d ON d.id = sr.driver_id
       LEFT JOIN driver_profiles dp ON dp.driver_id = sr.driver_id
       WHERE l.token = $1`,
      [token]
    );
    const trip = result.rows[0];
    if (!trip || !trip.active || new Date(trip.expires_at) <= new Date()) {
      return response.status(404).json({ error: "Tracking link is invalid or expired" });
    }
    return response.json({ data: trip });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  addEmergencyContact,
  createTripShareLink,
  deleteEmergencyContact,
  listEmergencyContacts,
  listSosAlerts,
  trackTripByToken,
  triggerSosAlert,
  updateSafetyProfile,
  updateSosAlert,
};
