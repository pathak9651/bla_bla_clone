const pool = require("../database/pool");
const { queueAdminNotification, queueNotifications } = require("../services/notificationService");

async function ensureSupportConversation(userId) {
  const result = await pool.query(
    `INSERT INTO support_conversations (requester_id)
     VALUES ($1)
     ON CONFLICT (requester_id) WHERE status = 'open'
     DO UPDATE SET updated_at = support_conversations.updated_at
     RETURNING id`,
    [userId]
  );
  return result.rows[0].id;
}

async function canAccess(conversationId, user) {
  const result = await pool.query(
    `SELECT c.id, c.requester_id, c.admin_id, u.name AS requester_name
     FROM support_conversations c
     JOIN users u ON u.id = c.requester_id
     WHERE c.id = $1 AND (c.requester_id = $2 OR $3 = 'admin')`,
    [conversationId, user.sub, user.role]
  );
  return result.rows[0];
}

async function listSupportConversations(request, response, next) {
  try {
    if (request.user.role !== "admin") {
      const id = await ensureSupportConversation(request.user.sub);
      return response.json({ data: [{ id, requester_id: request.user.sub }] });
    }
    const result = await pool.query(
      `SELECT c.id, c.requester_id, c.status, c.created_at, c.updated_at,
              u.name AS requester_name, u.email AS requester_email,
              last_message.message AS last_message, last_message.created_at AS last_message_at
       FROM support_conversations c
       JOIN users u ON u.id = c.requester_id
       LEFT JOIN LATERAL (
         SELECT message, created_at FROM support_messages
         WHERE conversation_id = c.id ORDER BY created_at DESC, id DESC LIMIT 1
       ) last_message ON TRUE
       ORDER BY c.updated_at DESC`,
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function listSupportMessages(request, response, next) {
  try {
    const conversation = await canAccess(Number(request.params.id), request.user);
    if (!conversation) return response.status(404).json({ error: "Support conversation not found" });
    const result = await pool.query(
      `SELECT m.id, m.conversation_id, m.sender_id, u.name AS sender_name,
              m.message, m.created_at
       FROM support_messages m JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = $1 ORDER BY m.created_at ASC, m.id ASC`,
      [conversation.id]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function createSupportMessage(conversationId, sender, message) {
  const conversation = await canAccess(conversationId, sender);
  if (!conversation) {
    const error = new Error("Support conversation not found");
    error.statusCode = 404;
    throw error;
  }
  const result = await pool.query(
    `INSERT INTO support_messages (conversation_id, sender_id, message)
     VALUES ($1, $2, $3)
     RETURNING id, conversation_id, sender_id, message, created_at`,
    [conversation.id, sender.sub, message.trim()]
  );
  await pool.query("UPDATE support_conversations SET updated_at = NOW(), admin_id = CASE WHEN $2 = 'admin' THEN $3 ELSE admin_id END WHERE id = $1", [conversation.id, sender.role, sender.sub]);
  if (sender.role === "admin") {
    queueNotifications(
      [conversation.requester_id],
      "support_message",
      "New RideGo support reply",
      "RideGo support sent you a new message.",
      { conversationId: conversation.id }
    );
  } else {
    queueAdminNotification(
      "support_message",
      "New support message",
      `${sender.name || "A user"} sent a message to support.`,
      { conversationId: conversation.id }
    );
  }
  return { ...result.rows[0], sender_name: sender.name || "RideGo support" };
}

async function sendSupportMessage(request, response, next) {
  const message = typeof request.body.message === "string" ? request.body.message.trim() : "";
  if (!message || message.length > 2000) return response.status(400).json({ error: "Message must contain 1 to 2000 characters" });
  try {
    return response.status(201).json({ data: await createSupportMessage(Number(request.params.id), request.user, message) });
  } catch (error) {
    return next(error);
  }
}

module.exports = { canAccess, createSupportMessage, listSupportConversations, listSupportMessages, sendSupportMessage };
