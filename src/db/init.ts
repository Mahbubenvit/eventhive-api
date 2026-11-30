import { pool } from "../config/db.js";
import { schemaSql } from "./schema.js";

/** Creates tables, constraints, indexes and triggers if they don't exist yet. */
export async function initDatabase(): Promise<void> {
  // Serialize concurrent startups (e.g. two instances booting at once)
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(727274)");
    await client.query(schemaSql);
  } finally {
    await client.query("SELECT pg_advisory_unlock(727274)").catch(() => undefined);
    client.release();
  }
}

// Allow `npm run db:init` to run this file directly
const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("db/init.ts");
if (isDirectRun) {
  initDatabase()
    .then(() => {
      console.log("✅ Database schema is ready");
      return pool.end();
    })
    .catch((err: unknown) => {
      console.error("❌ Failed to initialize database:", err);
      process.exit(1);
    });
}
