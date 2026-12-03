const pool = require("../database/pool");

async function getRoomForMember(roomId, userId) {
  const result = await pool.query(
    `SELECT room.id, room.ride_id, r.origin, r.destination, r.departure_time,
            r.available_seats, r.price, r.status, r.driver_id AS owner_id,
            owner.name AS owner_name
     FROM ride_chat_rooms room
     JOIN rides r ON r.id = room.ride_id
     JOIN users owner ON owner.id = room.created_by
     JOIN ride_chat_members member ON member.room_id = room.id
     WHERE room.id = $1 AND member.user_id = $2`,
    [roomId, userId]
  );
  return result.rows[0];
}

async function listRideChatRooms(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT room.id, room.ride_id, r.origin, r.destination, r.departure_time,
              r.available_seats, r.price, r.status, owner.name AS owner_name,
              last_message.message AS last_message,
              last_message.created_at AS last_message_at
       FROM ride_chat_rooms room
       JOIN rides r ON r.id = room.ride_id
       JOIN users owner ON owner.id = room.created_by
       JOIN ride_chat_members member ON member.room_id = room.id
       LEFT JOIN LATERAL (
         SELECT message, created_at FROM ride_chat_messages
         WHERE room_id = room.id ORDER BY created_at DESC, id DESC LIMIT 1
       ) last_message ON TRUE
       WHERE member.user_id = $1
       ORDER BY COALESCE(last_message.created_at, room.created_at) DESC`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function discoverRideChatRooms(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT room.id, room.ride_id, r.origin, r.destination, r.departure_time,
              r.available_seats, r.price, owner.name AS owner_name,
              owner.phone AS owner_phone
       FROM ride_chat_rooms room
       JOIN rides r ON r.id = room.ride_id
       JOIN users owner ON owner.id = room.created_by
       WHERE r.ride_type = 'route_request'
         AND r.status = 'available'
         AND r.departure_time >= NOW()
         AND room.created_by <> $1
         AND NOT EXISTS (
           SELECT 1 FROM ride_chat_members member
           WHERE member.room_id = room.id AND member.user_id = $1
         )
       ORDER BY r.departure_time ASC
       LIMIT 50`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function joinRideChatRoom(request, response, next) {
  const roomId = Number(request.params.id);
  if (!Number.isInteger(roomId) || roomId < 1) {
    return response.status(400).json({ error: "A valid chat room is required" });
  }
  try {
    const roomResult = await pool.query(
      `SELECT room.id, r.status, r.departure_time
       FROM ride_chat_rooms room JOIN rides r ON r.id = room.ride_id
       WHERE room.id = $1`,
      [roomId]
    );
    const room = roomResult.rows[0];
    if (!room || room.status !== "available" || new Date(room.departure_time) <= new Date()) {
      return response.status(404).json({ error: "This ride chat is no longer available" });
    }
    await pool.query(
      `INSERT INTO ride_chat_members (room_id, user_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [roomId, request.user.sub]
    );
    return response.json({ data: { joined: true, roomId } });
  } catch (error) {
    return next(error);
  }
}

async function listRideChatMessages(request, response, next) {
  try {
    const room = await getRoomForMember(Number(request.params.id), request.user.sub);
    if (!room) return response.status(404).json({ error: "Ride chat room not found" });
    const result = await pool.query(
      `SELECT message.id, message.room_id, message.sender_id,
              sender.name AS sender_name, message.message, message.created_at
       FROM ride_chat_messages message
       JOIN users sender ON sender.id = message.sender_id
       WHERE message.room_id = $1
       ORDER BY message.created_at ASC, message.id ASC`,
      [room.id]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function createRideChatMessage(roomId, senderId, message) {
  const room = await getRoomForMember(roomId, senderId);
  if (!room) {
    const error = new Error("Ride chat room not found");
    error.statusCode = 404;
    throw error;
  }
  const result = await pool.query(
    `INSERT INTO ride_chat_messages (room_id, sender_id, message)
     VALUES ($1, $2, $3)
     RETURNING id, room_id, sender_id, message, created_at`,
    [room.id, senderId, message.trim()]
  );
  const sender = await pool.query("SELECT name FROM users WHERE id = $1", [senderId]);
  return { ...result.rows[0], sender_name: sender.rows[0]?.name || "User" };
}

async function sendRideChatMessage(request, response, next) {
  const message = typeof request.body.message === "string" ? request.body.message.trim() : "";
  if (!message || message.length > 2000) {
    return response.status(400).json({ error: "Message must contain 1 to 2000 characters" });
  }
  try {
    return response.status(201).json({
      data: await createRideChatMessage(Number(request.params.id), request.user.sub, message),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createRideChatMessage,
  getRoomForMember,
  discoverRideChatRooms,
  joinRideChatRoom,
  listRideChatMessages,
  listRideChatRooms,
  sendRideChatMessage,
};
