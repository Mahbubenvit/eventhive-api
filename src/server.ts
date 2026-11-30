import { app } from "./app.js";
import { pool } from "./config/db.js";
import { env } from "./config/env.js";
import { initDatabase } from "./db/init.js";

async function bootstrap() {
  await pool.query("SELECT 1"); // fail fast if the DB is unreachable
  await initDatabase();
  console.log("✅ Database connected & schema ready");

  const server = app.listen(env.port, () => {
    console.log(`🚀 EventHive API listening on port ${env.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down gracefully...`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

bootstrap().catch((err: unknown) => {
  console.error("❌ Failed to start server:", err);
  process.exit(1);
});
