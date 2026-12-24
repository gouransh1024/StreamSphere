import express from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { queryOne } from "./db";
import { errorHandler, requestIdMiddleware } from "./middleware";
import { openApiSpec } from "./docs/openapi";
import { authRouter } from "./modules/auth";
import { catalogRouter } from "./modules/catalog";
import { assetsRouter } from "./modules/assets";
import { playbackRouter } from "./modules/playback";
import { playlistsRouter } from "./modules/playlists";
import { subscriptionsRouter } from "./modules/subscriptions";
import { analyticsRouter } from "./modules/analytics";
import { incidentsRouter } from "./modules/incidents";

export function createApp() {
  const app = express();
  const startedAt = Date.now();
  let requestCount = 0;

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "5mb" }));
  app.use(requestIdMiddleware);

  // Metrics & simulated latency middleware
  app.use(async (_req, _res, next) => {
    requestCount++;
    try {
      const flag = queryOne("SELECT enabled FROM incident_flags WHERE key = 'high_api_latency'");
      if (flag && Number(flag.enabled) === 1) {
        await new Promise((r) => setTimeout(r, 450));
      }
    } catch {
      // db may not be ready in early test hook
    }
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "streamsphere-api",
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    });
  });

  app.get("/ready", (_req, res) => {
    const check = queryOne("SELECT COUNT(*) AS cnt FROM subscription_plans");
    res.json({ ready: Boolean(check), plansCount: Number(check?.cnt || 0) });
  });

  app.get("/metrics", (_req, res) => {
    res.json({
      requestsTotal: requestCount,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    });
  });

  // Swagger & OpenAPI
  app.get("/api/openapi.json", (_req, res) => res.json(openApiSpec));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Versioned REST API routes
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/catalog", catalogRouter);
  app.use("/api/v1/assets", assetsRouter);
  app.use("/api/v1/playback", playbackRouter);
  app.use("/api/v1/playlists", playlistsRouter);
  app.use("/api/v1/subscriptions", subscriptionsRouter);
  app.use("/api/v1/analytics", analyticsRouter);
  app.use("/api/v1/incidents", incidentsRouter);

  app.use(errorHandler);
  return app;
}
