const dotenv = require("dotenv");
const path = require("node:path");

dotenv.config({ path: path.resolve(__dirname, "../../../.env.local") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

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
  scheduleMinAdvanceMinutes: Number(process.env.SCHEDULE_MIN_ADVANCE_MINUTES || 30),
  scheduleMaxAdvanceDays: Number(process.env.SCHEDULE_MAX_ADVANCE_DAYS || 30),
  scheduleReminderMinutes: Number(process.env.SCHEDULE_REMINDER_MINUTES || 30),
  scheduleSlotIntervalMinutes: Number(process.env.SCHEDULE_SLOT_INTERVAL_MINUTES || 30),
  scheduleRescheduleCutoffMinutes: Number(process.env.SCHEDULE_RESCHEDULE_CUTOFF_MINUTES || 60),
  scheduleJobIntervalSeconds: Number(process.env.SCHEDULE_JOB_INTERVAL_SECONDS || 60),
  scheduleReconfirmMinutes: Number(process.env.SCHEDULE_RECONFIRM_MINUTES || 45),
  scheduleReconfirmTimeoutMinutes: Number(process.env.SCHEDULE_RECONFIRM_TIMEOUT_MINUTES || 10),
  scheduleMaxDaysShared: Number(process.env.SCHEDULE_MAX_DAYS_SHARED || 7),
};
