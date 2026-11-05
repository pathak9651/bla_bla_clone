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

const app = express();
const httpServer = http.createServer(app);
configureSocket(httpServer, frontendOrigin);

app.use(helmet());
app.use(cors({ origin: frontendOrigin === "*" ? true : frontendOrigin }));
morgan.token("safe-url", (request) => request.path);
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
  });
}

startServer().catch((error) => {
  console.error("Backend startup failed:", error.message);
  process.exitCode = 1;
});
