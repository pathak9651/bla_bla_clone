const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const pool = require("../database/pool");
const { jwtExpiresIn, jwtSecret } = require("../config/env");
const { isSmtpConfigured, sendPasswordResetOtp } = require("../services/emailService");

function createToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    jwtSecret,
    { expiresIn: jwtExpiresIn }
  );
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    driver_approved: user.driver_approved,
    phone: user.phone,
    created_at: user.created_at,
  };
}

async function register(request, response, next) {
  const { name, email, password, phone, role } = request.body;
  const selectedRole = role || "user";

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    password.length < 12 ||
    !["user", "driver"].includes(selectedRole)
    || typeof phone !== "string" ||
    !phone.trim()
  ) {
    return response.status(400).json({
      error:
        "name, email, role, and a password of at least 12 characters are required",
    });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, phone)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, role, driver_approved, phone, created_at`,
      [name.trim(), email.trim().toLowerCase(), passwordHash, selectedRole, phone.trim()]
    );
    const user = result.rows[0];
    return response.status(201).json({
      data: { user: publicUser(user), token: createToken(user) },
    });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({ error: "email already exists" });
    }
    return next(error);
  }
}

async function login(request, response, next) {
  const { email, password } = request.body;

  if (typeof email !== "string" || typeof password !== "string") {
    return response.status(400).json({ error: "email and password are required" });
  }

  try {
    const result = await pool.query(
      "SELECT id, name, email, password_hash, role, driver_approved, phone, created_at FROM users WHERE email = $1",
      [email.trim().toLowerCase()]
    );
    const user = result.rows[0];
    const validPassword =
      user && user.password_hash
        ? await bcrypt.compare(password, user.password_hash)
        : false;

    if (!validPassword) {
      return response.status(401).json({ error: "Invalid email or password" });
    }

    return response.json({
      data: { user: publicUser(user), token: createToken(user) },
    });
  } catch (error) {
    return next(error);
  }

}

async function requestPasswordReset(request, response, next) {
  const email = typeof request.body.email === "string"
    ? request.body.email.trim().toLowerCase()
    : "";
  if (!email) return response.status(400).json({ error: "Email is required" });
  if (!isSmtpConfigured()) {
    return response.status(503).json({
      error: "Password reset email is unavailable. Configure SMTP settings.",
    });
  }

  try {
    const result = await pool.query(
      "SELECT id, email FROM users WHERE email = $1",
      [email]
    );
    if (result.rows[0]) {
      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
      await pool.query(
        "UPDATE password_reset_otps SET consumed_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL",
        [result.rows[0].id]
      );
      await pool.query(
        `INSERT INTO password_reset_otps (user_id, otp_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '10 minutes')`,
        [result.rows[0].id, otpHash]
      );
      await sendPasswordResetOtp(email, otp);
    }
    return response.json({
      data: { sent: true },
      message: "If an account exists for this email, a reset code has been sent.",
    });
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(request, response, next) {
  const email = typeof request.body.email === "string"
    ? request.body.email.trim().toLowerCase()
    : "";
  const otp = typeof request.body.otp === "string"
    ? request.body.otp.trim()
    : "";
  const newPassword = request.body.newPassword;

  if (
    !email ||
    !/^\d{6}$/.test(otp) ||
    typeof newPassword !== "string" ||
    newPassword.length < 12
  ) {
    return response.status(400).json({
      error: "Email, 6-digit OTP, and a password of at least 12 characters are required",
    });
  }

  try {
    const result = await pool.query(
      `SELECT o.id, o.otp_hash, o.expires_at, u.id AS user_id
       FROM password_reset_otps o
       JOIN users u ON u.id = o.user_id
       WHERE u.email = $1 AND o.consumed_at IS NULL
       ORDER BY o.created_at DESC
       LIMIT 1`,
      [email]
    );
    const reset = result.rows[0];
    const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
    if (
      !reset ||
      new Date(reset.expires_at) <= new Date() ||
      reset.otp_hash !== otpHash
    ) {
      return response.status(400).json({ error: "Invalid or expired reset code" });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.query(
      "UPDATE users SET password_hash = $1 WHERE id = $2",
      [passwordHash, reset.user_id]
    );
    await pool.query(
      "UPDATE password_reset_otps SET consumed_at = NOW() WHERE id = $1",
      [reset.id]
    );
    return response.json({ data: { reset: true } });
  } catch (error) {
    return next(error);
  }
}

async function changePassword(request, response, next) {
  const { currentPassword, newPassword } = request.body;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < 12) {
    return response.status(400).json({
      error: "Current password and a new password of at least 12 characters are required",
    });
  }
  try {
    const result = await pool.query("SELECT password_hash FROM users WHERE id = $1", [request.user.sub]);
    const user = result.rows[0];
    if (!user?.password_hash || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return response.status(401).json({ error: "Current password is incorrect" });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, request.user.sub]);
    return response.json({ data: { updated: true } });
  } catch (error) {
    return next(error);
  }
}

async function getCurrentUser(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT id, name, email, role, driver_approved, phone, created_at
       FROM users
       WHERE id = $1`,
      [request.user.sub]
    );
    const user = result.rows[0];
    if (!user) {
      return response.status(401).json({ error: "User account no longer exists" });
    }
    return response.json({ data: { user: publicUser(user) } });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  changePassword,
  getCurrentUser,
  login,
  register,
  requestPasswordReset,
  resetPassword,
};
