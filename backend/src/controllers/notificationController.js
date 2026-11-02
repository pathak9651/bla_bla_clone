const pool = require("../database/pool");

async function listNotifications(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT id, type, title, message, data, read_at, created_at
       FROM notifications WHERE recipient_id = $1
       ORDER BY created_at DESC LIMIT 100`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function markNotificationRead(request, response, next) {
  try {
    const result = await pool.query(
      `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND recipient_id = $2
       RETURNING id, read_at`,
      [request.params.id, request.user.sub]
    );
    if (!result.rowCount) return response.status(404).json({ error: "notification not found" });
    return response.json({ data: result.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function markAllNotificationsRead(request, response, next) {
  try {
    await pool.query(
      "UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE recipient_id = $1 AND read_at IS NULL",
      [request.user.sub]
    );
    return response.json({ data: { updated: true } });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listNotifications, markNotificationRead, markAllNotificationsRead };
