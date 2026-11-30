import { Pool, type PoolClient } from "pg";
import { env } from "./env.js";

export const pool = new Pool({
  connectionString: env.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (err) => {
  // An idle client errored (e.g. the DB restarted). Log it; the pool replaces the client.
  console.error("Unexpected PostgreSQL pool error:", err.message);
});

/**
 * Anything that can run a query: the pool itself, or a checked-out client
 * inside a transaction. Repositories accept this so they work in both cases.
 */
export type Queryable = Pick<Pool | PoolClient, "query">;

/**
 * Runs `work` inside BEGIN/COMMIT on a single client.
 * Any thrown error rolls the transaction back and is re-thrown.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
