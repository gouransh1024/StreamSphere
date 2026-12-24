import dotenv from "dotenv";
dotenv.config();

export const env = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.API_PORT || 4000),
  CORS_ORIGIN: process.env.CORS_ORIGIN || "http://localhost:3000",
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || "streamsphere-dev-access-secret-key-min-32-chars",
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || "streamsphere-dev-refresh-secret-key-min-32-chars",
  PLAYBACK_SIGNING_SECRET: process.env.PLAYBACK_SIGNING_SECRET || "streamsphere-dev-playback-hmac-secret",
  PLAYBACK_TOKEN_TTL_SECONDS: Number(process.env.PLAYBACK_TOKEN_TTL_SECONDS || 120),
  WEBHOOK_SIGNING_SECRET: process.env.WEBHOOK_SIGNING_SECRET || "streamsphere-dev-webhook-hmac-secret",
  SQLITE_PATH: process.env.SQLITE_PATH || "./data/streamsphere.sqlite",
  MEDIA_AI_URL: process.env.MEDIA_AI_URL || "http://localhost:8000",
  STORAGE_DIR: process.env.MEDIA_STORAGE_DIR || "../../storage",
};
