const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../database/pool");
const { jwtExpiresIn, jwtSecret } = require("../config/env");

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

module.exports = { changePassword, getCurrentUser, login, register };
