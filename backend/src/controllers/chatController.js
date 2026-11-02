const pool = require("../database/pool");

const conversationDetails = `
  SELECT c.id, c.booking_id, r.id AS ride_id, r.origin, r.destination,
         r.departure_time, b.status AS booking_status,
         passenger.id AS passenger_id, passenger.name AS passenger_name,
         driver.id AS driver_id, driver.name AS driver_name,
         last_message.message AS last_message,
         last_message.created_at AS last_message_at
  FROM chat_conversations c
  JOIN ride_bookings b ON b.id = c.booking_id
  JOIN rides r ON r.id = b.ride_id
  JOIN users passenger ON passenger.id = b.passenger_id
  JOIN users driver ON driver.id = r.driver_id
  LEFT JOIN LATERAL (
    SELECT message, created_at
    FROM chat_messages
    WHERE conversation_id = c.id
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  ) last_message ON TRUE
`;

async function findConversationForUser(conversationId, userId) {
  const result = await pool.query(
    `SELECT c.id, c.booking_id, b.passenger_id, r.driver_id
     FROM chat_conversations c
     JOIN ride_bookings b ON b.id = c.booking_id
     JOIN rides r ON r.id = b.ride_id
     WHERE c.id = $1
       AND b.status IN ('requested', 'confirmed')
       AND (b.passenger_id = $2 OR r.driver_id = $2)`,
    [conversationId, userId]
  );
  return result.rows[0];
}

async function listConversations(request, response, next) {
  try {
    await pool.query(
      `INSERT INTO chat_conversations (booking_id)
       SELECT b.id
       FROM ride_bookings b
       JOIN rides r ON r.id = b.ride_id
       WHERE b.status IN ('requested', 'confirmed')
         AND (b.passenger_id = $1 OR r.driver_id = $1)
       ON CONFLICT (booking_id) DO NOTHING`,
      [request.user.sub]
    );
    const result = await pool.query(
      `${conversationDetails}
       WHERE b.status IN ('requested', 'confirmed')
         AND (b.passenger_id = $1 OR r.driver_id = $1)
       ORDER BY COALESCE(last_message.created_at, c.created_at) DESC`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function listMessages(request, response, next) {
  try {
    const conversation = await findConversationForUser(
      Number(request.params.id),
      request.user.sub
    );
    if (!conversation) {
      return response.status(404).json({ error: "Conversation not found" });
    }
    const result = await pool.query(
      `SELECT m.id, m.conversation_id, m.sender_id, u.name AS sender_name,
              m.message, m.created_at
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at ASC, m.id ASC`,
      [conversation.id]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function createMessage(conversationId, senderId, message) {
  const conversation = await findConversationForUser(conversationId, senderId);
  if (!conversation) {
    const error = new Error("Conversation not found");
    error.statusCode = 404;
    throw error;
  }
  const result = await pool.query(
    `INSERT INTO chat_messages (conversation_id, sender_id, message)
     VALUES ($1, $2, $3)
     RETURNING id, conversation_id, sender_id, message, created_at`,
    [conversation.id, senderId, message.trim()]
  );
  const sender = await pool.query("SELECT name FROM users WHERE id = $1", [senderId]);
  return { ...result.rows[0], sender_name: sender.rows[0]?.name || "User" };
}

async function sendMessage(request, response, next) {
  const message = typeof request.body.message === "string" ? request.body.message.trim() : "";
  if (!message || message.length > 2000) {
    return response.status(400).json({ error: "Message must contain 1 to 2000 characters" });
  }
  try {
    const created = await createMessage(Number(request.params.id), request.user.sub, message);
    return response.status(201).json({ data: created });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createMessage,
  findConversationForUser,
  listConversations,
  listMessages,
  sendMessage,
};
