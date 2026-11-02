const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const { jwtSecret } = require("./config/env");
const {
  createMessage,
  findConversationForUser,
} = require("./controllers/chatController");
const {
  canAccess: canAccessSupport,
  createSupportMessage,
} = require("./controllers/supportController");

function configureSocket(server, frontendOrigin) {
  const io = new Server(server, {
    cors: { origin: frontendOrigin === "*" ? true : frontendOrigin },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error("Authentication required"));
    }
    try {
      socket.user = jwt.verify(token, jwtSecret);
      return next();
    } catch (_error) {
      return next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("join_support", async (conversationId, callback) => {
      try {
        const conversation = await canAccessSupport(Number(conversationId), socket.user);
        if (!conversation) return callback?.({ ok: false, error: "Support conversation not found" });
        socket.join(`support:${conversation.id}`);
        return callback?.({ ok: true });
      } catch (error) {
        console.error("Unable to join support conversation:", error.message);
        return callback?.({ ok: false, error: "Unable to join support conversation" });
      }
    });
    socket.on("send_support_message", async (payload, callback) => {
      const message = typeof payload?.message === "string" ? payload.message.trim() : "";
      const conversationId = Number(payload?.conversationId);
      if (!message || message.length > 2000 || !Number.isInteger(conversationId)) {
        return callback?.({ ok: false, error: "A valid message is required" });
      }
      try {
        const created = await createSupportMessage(conversationId, socket.user, message);
        io.to(`support:${conversationId}`).emit("new_support_message", created);
        return callback?.({ ok: true, data: created });
      } catch (error) {
        return callback?.({ ok: false, error: error.statusCode ? error.message : "Unable to send support message" });
      }
    });
    socket.on("join_conversation", async (conversationId, callback) => {
      try {
        const conversation = await findConversationForUser(
          Number(conversationId),
          socket.user.sub
        );
        if (!conversation) {
          return callback?.({ ok: false, error: "Conversation not found" });
        }
        socket.join(`conversation:${conversation.id}`);
        return callback?.({ ok: true });
      } catch (error) {
        console.error("Unable to join chat conversation:", error.message);
        return callback?.({ ok: false, error: "Unable to join conversation" });
      }
    });

    socket.on("leave_conversation", (conversationId) => {
      socket.leave(`conversation:${Number(conversationId)}`);
    });

    socket.on("send_message", async (payload, callback) => {
      const message = typeof payload?.message === "string" ? payload.message.trim() : "";
      const conversationId = Number(payload?.conversationId);
      if (!message || message.length > 2000 || !Number.isInteger(conversationId)) {
        return callback?.({ ok: false, error: "A valid message is required" });
      }
      try {
        const created = await createMessage(conversationId, socket.user.sub, message);
        io.to(`conversation:${conversationId}`).emit("new_message", created);
        return callback?.({ ok: true, data: created });
      } catch (error) {
        return callback?.({ ok: false, error: error.statusCode ? error.message : "Unable to send message" });
      }
    });
  });

  return io;
}

module.exports = configureSocket;
