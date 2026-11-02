const pool = require("../database/pool");

async function notifyUsers(recipientIds, type, title, message, data = {}, executor = pool) {
  const ids = [...new Set(recipientIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  if (!ids.length) return;
  await executor.query(
    `INSERT INTO notifications (recipient_id, type, title, message, data)
     SELECT recipient_id, $1, $2, $3, $4::jsonb
     FROM unnest($5::integer[]) AS recipient_id`,
    [type, title, message, JSON.stringify(data), ids]
  );
}

async function notifyAdmins(type, title, message, data = {}, executor = pool) {
  const admins = await executor.query("SELECT id FROM users WHERE role = 'admin'");
  await notifyUsers(admins.rows.map((admin) => admin.id), type, title, message, data, executor);
}

function queueNotifications(recipientIds, type, title, message, data = {}) {
  setImmediate(() => {
    notifyUsers(recipientIds, type, title, message, data).catch((error) => {
      console.error("Notification delivery failed:", error.message);
    });
  });
}

function queueAdminNotification(type, title, message, data = {}) {
  setImmediate(() => {
    notifyAdmins(type, title, message, data).catch((error) => {
      console.error("Admin notification delivery failed:", error.message);
    });
  });
}

module.exports = {
  notifyAdmins,
  notifyUsers,
  queueAdminNotification,
  queueNotifications,
};
