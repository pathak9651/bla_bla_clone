const dotenv = require("dotenv");

dotenv.config();

function envValue(name, fallback = "") {
  return (process.env[name] || fallback).trim();
}

module.exports = {
  port: Number(process.env.PORT || 4001),
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/mobile_app",
  frontendOrigin: process.env.FRONTEND_ORIGIN || "*",
  jwtSecret: process.env.JWT_SECRET || "development-only-change-this-secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  smtpHost: envValue("SMTP_HOST"),
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: envValue("SMTP_USER"),
  smtpPassword: envValue("SMTP_PASSWORD", process.env.SMTP_PASS || ""),
  smtpFrom: envValue("SMTP_FROM", process.env.SMTP_USER || ""),
};
