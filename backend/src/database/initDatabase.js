const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");
const { databaseUrl } = require("../config/env");

function quoteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

async function initializeDatabase() {
  const targetUrl = new URL(databaseUrl);
  const databaseName = decodeURIComponent(targetUrl.pathname.slice(1));

  if (!databaseName) {
    throw new Error("DATABASE_URL must include a database name");
  }

  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = "/postgres";
  const adminClient = new Client({ connectionString: adminUrl.toString() });

  await adminClient.connect();
  try {
    const result = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName]
    );

    if (result.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
      console.log(`Created PostgreSQL database "${databaseName}"`);
    } else {
      console.log(`PostgreSQL database "${databaseName}" already exists`);
    }
  } finally {
    await adminClient.end();
  }

  const databaseClient = new Client({ connectionString: databaseUrl });
  await databaseClient.connect();
  try {
    const schema = fs.readFileSync(
      path.join(__dirname, "schema.sql"),
      "utf8"
    );
    await databaseClient.query(schema);
    console.log("Database schema is ready");
  } finally {
    await databaseClient.end();
  }
}

initializeDatabase().catch((error) => {
  console.error("Database initialization failed:", error.message);
  process.exitCode = 1;
});
