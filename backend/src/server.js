const cors = require("cors");
const http = require("http");
const express = require("express");
const helmet = require("helmet");
const morgan = require("morgan");
const { frontendOrigin, port } = require("./config/env");
const seedAdmin = require("./database/seedAdmin");
const errorHandler = require("./middleware/errorHandler");
const authRoutes = require("./routes/authRoutes");
const healthRoutes = require("./routes/healthRoutes");
const userRoutes = require("./routes/userRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const rideRoutes = require("./routes/rideRoutes");
const chatRoutes = require("./routes/chatRoutes");
const configureSocket = require("./socket");
const supportRoutes = require("./routes/supportRoutes");
const pool = require("./database/pool");
const ensureScheduledSchema = require("./database/ensureScheduledSchema");
const rideChatRoutes = require("./routes/rideChatRoutes");
const scheduledRideRoutes = require("./routes/scheduledRideRoutes");
const sharedRideRoutes = require("./routes/sharedRideRoutes");
const safetyRoutes = require("./routes/safetyRoutes");
const { startScheduledRideJob } = require("./services/scheduledRideService");

const app = express();
const httpServer = http.createServer(app);
configureSocket(httpServer, frontendOrigin);

app.use(helmet());
app.use(cors({ origin: frontendOrigin === "*" ? true : frontendOrigin }));
morgan.token("safe-url", (request) => (request.originalUrl || request.url || "").split("?")[0]);
app.use(
  morgan(":method :safe-url :status :response-time ms - :res[content-length]")
);
app.use(express.json());

app.get("/", (_request, response) => {
  response.json({ name: "Mobile REST API", version: "1.0.0" });
});
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/rides", rideRoutes);
app.use("/api/scheduled-rides", scheduledRideRoutes);
app.use("/api/shared-rides", sharedRideRoutes);
app.use("/api/safety", safetyRoutes);
app.use("/api/ride-chats", rideChatRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/support", supportRoutes);
app.use((_request, response) => {
  response.status(404).json({ error: "Route not found" });
});
app.use(errorHandler);

async function startServer() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_reset_otps (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      otp_hash VARCHAR(128) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS password_reset_otps_user_idx
    ON password_reset_otps (user_id, created_at DESC)
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ride_chat_rooms (
      id SERIAL PRIMARY KEY,
      ride_id INTEGER NOT NULL UNIQUE REFERENCES rides(id) ON DELETE CASCADE,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ride_chat_members (
      room_id INTEGER NOT NULL REFERENCES ride_chat_rooms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (room_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS ride_chat_messages (
      id SERIAL PRIMARY KEY,
      room_id INTEGER NOT NULL REFERENCES ride_chat_rooms(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message VARCHAR(2000) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS ride_chat_messages_room_idx
    ON ride_chat_messages (room_id, created_at ASC, id ASC)
  `);
  await pool.query(`
    ALTER TABLE rides ADD COLUMN IF NOT EXISTS ride_type VARCHAR(20) NOT NULL DEFAULT 'vehicle';
    ALTER TABLE rides DROP CONSTRAINT IF EXISTS rides_ride_type_check;
    ALTER TABLE rides ADD CONSTRAINT rides_ride_type_check
      CHECK (ride_type IN ('vehicle', 'route_request'));
  `);
  await ensureScheduledSchema();
  console.log("Scheduled rides and safety schema ready");
  console.log("Password reset schema ready");

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const admin = await seedAdmin();
    console.log("Admin seed complete:", admin);
  } else {
    console.warn(
      "Admin seed skipped: set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env"
    );
  }

  httpServer.once("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `Port ${port} is already in use. Stop the existing backend process or set a different PORT in backend/.env.`
      );
    } else {
      console.error("Backend server failed to start:", error.message);
    }
    process.exitCode = 1;
  });
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`API listening on port ${port}`);
    startScheduledRideJob();
  });
}

startServer().catch((error) => {
  console.error("Backend startup failed:", error.message);
  process.exitCode = 1;
});
