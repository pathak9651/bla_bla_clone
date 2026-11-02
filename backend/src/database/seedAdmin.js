const bcrypt = require("bcryptjs");
const pool = require("./pool");

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD must be set before running the admin seed"
    );
  }

  if (password.length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters long");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, driver_approved)
     VALUES ($1, $2, $3, 'admin', TRUE)
     ON CONFLICT (email)
     DO UPDATE SET
       name = EXCLUDED.name,
       password_hash = EXCLUDED.password_hash,
       role = 'admin',
       driver_approved = TRUE
     RETURNING id, name, email, role`,
    ["Admin", email.trim().toLowerCase(), passwordHash]
  );

  return result.rows[0];
}

if (require.main === module) {
  seedAdmin()
    .then((admin) => console.log("Admin seed complete:", admin))
    .catch((error) => {
      console.error("Admin seed failed:", error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = seedAdmin;
