import { createApp } from "./app";
import { env } from "./config/env";
import { initDatabase } from "./db";
import { seedDatabase } from "./db/seed";

async function start() {
  await initDatabase();
  await seedDatabase();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[StreamSphere API] Running on http://localhost:${env.PORT}`);
    console.log(`[StreamSphere API] Swagger Docs: http://localhost:${env.PORT}/api/docs`);
  });

  const shutdown = () => {
    console.log("[StreamSphere API] Graceful shutdown initiated...");
    server.close(() => process.exit(0));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error("[StreamSphere API] Failed to start:", err);
  process.exit(1);
});
