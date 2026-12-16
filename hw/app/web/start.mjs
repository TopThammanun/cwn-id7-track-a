// Container entry: wait for PostgreSQL, apply db/schema.sql (idempotent), seed the 4 test
// accounts, then start the Next.js standalone server (the Dispatcher starts from instrumentation.ts).
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";

const PASSWORD = "Hw-test-pass";
const USERS = [
  ["staff1", "staff", "U1"],
  ["staff2", "staff", "U2"],
  ["reviewer1", "reviewer", null],
  ["admin1", "admin", null],
];

function hash(password) {
  const salt = randomBytes(16).toString("hex");
  return "scrypt$" + salt + "$" + scryptSync(password, salt, 32).toString("hex");
}

async function connect() {
  for (let i = 1; ; i += 1) {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    try {
      await client.connect();
      return client;
    } catch (err) {
      await client.end().catch(() => {});
      if (i >= 120) throw err;
      console.log(`[start] waiting for db (${i}): ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

const client = await connect();
await client.query("SELECT pg_advisory_lock(7001)");
await client.query(readFileSync(new URL("./db/schema.sql", import.meta.url), "utf8"));
for (const [username, role, unit] of USERS) {
  await client.query(
    `INSERT INTO users (username, password_hash, role, unit) VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO NOTHING`,
    [username, hash(PASSWORD), role, unit],
  );
}
await client.query("SELECT pg_advisory_unlock(7001)");
await client.end();
console.log("[start] schema ready, starting web on port", process.env.PORT || 3430);
await import("./server.js");
