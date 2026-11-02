const bcrypt = require("bcryptjs");
const pool = require("../database/pool");
const { queueNotifications } = require("../services/notificationService");

async function listUsers(_request, response, next) {
  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.driver_approved, u.phone, u.created_at,
              COALESCE(dc.approved_documents, 0)::integer AS approved_documents,
              COALESCE(dc.submitted_documents, 0)::integer AS submitted_documents
       FROM users u
       LEFT JOIN (
         SELECT driver_id,
                COUNT(*) FILTER (WHERE status = 'approved') AS approved_documents,
                COUNT(*) AS submitted_documents
         FROM driver_documents GROUP BY driver_id
       ) dc ON dc.driver_id = u.id
       ORDER BY u.id DESC`
    );
    response.json({ data: result.rows });
  } catch (error) {
    next(error);
  }
}

async function getProfilePicture(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT profile_image_data, profile_image_mime_type, profile_image_name
       FROM users WHERE id = $1`,
      [request.user.sub]
    );
    const profile = result.rows[0];
    if (!profile || !profile.profile_image_data) {
      return response.json({ data: null });
    }
    return response.json({
      data: {
        base64: profile.profile_image_data.toString("base64"),
        mimeType: profile.profile_image_mime_type,
        name: profile.profile_image_name,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function uploadProfilePicture(request, response, next) {
  if (!request.file) {
    return response.status(400).json({ error: "A profile image is required" });
  }
  try {
    await pool.query(
      `UPDATE users
       SET profile_image_data = $1, profile_image_mime_type = $2, profile_image_name = $3
       WHERE id = $4`,
      [request.file.buffer, request.file.mimetype, request.file.originalname, request.user.sub]
    );
    return response.json({ data: { saved: true } });
  } catch (error) {
    return next(error);
  }
}

async function createUser(request, response, next) {
  const { name, email, password } = request.body;

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    password.length < 12
  ) {
    return response
      .status(400)
      .json({
        error: "name, email, and a password of at least 12 characters are required",
      });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role, created_at",
      [name.trim(), email.trim().toLowerCase(), passwordHash]
    );
    return response.status(201).json({ data: result.rows[0] });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({ error: "email already exists" });
    }
    return next(error);
  }
}

async function approveDriver(request, response, next) {
  const userId = Number(request.params.id);
  if (!Number.isInteger(userId) || userId < 1) {
    return response.status(400).json({ error: "valid user id is required" });
  }

  try {
    const result = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE document_type IN ('profile_image', 'driving_license', 'vehicle_document', 'insurance_document') AND status = 'approved')::integer AS approved_count
       FROM driver_documents WHERE driver_id = $1`,
      [userId]
    );
    if (!result.rows[0] || Number(result.rows[0].approved_count) !== 4) {
      return response.status(400).json({ error: "All required driver documents must be approved first" });
    }
    const updated = await pool.query(
      `UPDATE users
       SET driver_approved = TRUE
       WHERE id = $1 AND role = 'driver'
       RETURNING id, name, email, role, driver_approved, created_at`,
      [userId]
    );
    if (!updated.rowCount) {
      return response.status(404).json({ error: "driver not found" });
    }
    queueNotifications(
      [userId],
      "driver_approved",
      "Driver account approved",
      "Your driver account has been approved. You can now publish rides.",
      { driverId: userId }
    );
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function deleteUser(request, response, next) {
  const userId = Number(request.params.id);
  if (!Number.isInteger(userId) || userId < 1) {
    return response.status(400).json({ error: "valid user id is required" });
  }
  if (userId === Number(request.user.sub)) {
    return response.status(400).json({ error: "You cannot delete your own account" });
  }

  try {
    const result = await pool.query(
      `DELETE FROM users
       WHERE id = $1 AND role IN ('user', 'driver')
       RETURNING id, name, email, role`,
      [userId]
    );
    if (!result.rowCount) {
      return response.status(404).json({ error: "user or driver not found" });
    }
    return response.json({ data: { deleted: true, user: result.rows[0] } });
  } catch (error) {
    return next(error);
  }
}

async function listRideAudit(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT e.id, e.event_type, e.details, e.created_at,
              e.ride_id, e.booking_id, a.name AS actor_name,
              r.origin, r.destination
       FROM ride_audit_events e
       LEFT JOIN users a ON a.id = e.actor_id
       LEFT JOIN rides r ON r.id = e.ride_id
       ORDER BY e.created_at DESC
       LIMIT 100`
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function getRideReports(_request, response, next) {
  try {
    const [summary, daily] = await Promise.all([
      pool.query(
        `SELECT
           (SELECT COUNT(*)::integer FROM rides) AS total_rides,
           (SELECT COUNT(*)::integer FROM ride_bookings) AS total_bookings,
           (SELECT COUNT(*)::integer FROM ride_bookings WHERE status IN ('confirmed', 'completed')) AS confirmed_bookings,
           (SELECT COUNT(*)::integer FROM users WHERE role = 'user') AS total_users,
           (SELECT COUNT(*)::integer FROM users WHERE role = 'driver') AS total_drivers,
           COALESCE((
             SELECT SUM(r.price * b.seats)
             FROM ride_bookings b
             JOIN rides r ON r.id = b.ride_id
             WHERE b.status IN ('confirmed', 'completed')
           ), 0)::numeric AS revenue`
      ),
      pool.query(
        `WITH days AS (
           SELECT generate_series(
             CURRENT_DATE - INTERVAL '6 days',
             CURRENT_DATE,
             INTERVAL '1 day'
           )::date AS report_date
         )
         SELECT
           days.report_date,
           COUNT(DISTINCT r.id)::integer AS rides,
           COUNT(b.id)::integer AS bookings,
           COALESCE(SUM(
             CASE WHEN b.status IN ('confirmed', 'completed')
             THEN r.price * b.seats ELSE 0 END
           ), 0)::numeric AS revenue
         FROM days
         LEFT JOIN rides r ON r.created_at::date = days.report_date
         LEFT JOIN ride_bookings b ON b.ride_id = r.id
         GROUP BY days.report_date
         ORDER BY days.report_date`
      ),
    ]);
    return response.json({
      data: {
        summary: summary.rows[0],
        daily: daily.rows,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  approveDriver,
  deleteUser,
  getProfilePicture,
  getRideReports,
  listRideAudit,
  listUsers,
  createUser,
  uploadProfilePicture,
};
