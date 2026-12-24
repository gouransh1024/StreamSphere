import fs from "fs";
import path from "path";
import initSqlJs, { Database } from "sql.js";
import { env } from "../config/env";

let dbInstance: Database | null = null;
let dbFilePath = "";

export async function initDatabase(customPath?: string): Promise<Database> {
  const SQL = await initSqlJs();
  dbFilePath = customPath || path.resolve(process.cwd(), env.SQLITE_PATH);
  const dir = path.dirname(dbFilePath);
  if (dbFilePath !== ":memory:" && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (dbFilePath !== ":memory:" && fs.existsSync(dbFilePath)) {
    const fileBuffer = fs.readFileSync(dbFilePath);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run("PRAGMA foreign_keys = ON;");
  createSchema(dbInstance);
  saveDatabase();
  return dbInstance;
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error("Database not initialized. Call initDatabase() first.");
  }
  return dbInstance;
}

export function saveDatabase(): void {
  if (!dbInstance || !dbFilePath || dbFilePath === ":memory:") return;
  const data = dbInstance.export();
  fs.writeFileSync(dbFilePath, Buffer.from(data));
}

export function queryAll<T = Record<string, any>>(sql: string, params: any[] = []): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export function queryOne<T = Record<string, any>>(sql: string, params: any[] = []): T | null {
  const rows = queryAll<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function execute(sql: string, params: any[] = []): void {
  const db = getDb();
  db.run(sql, params);
  saveDatabase();
}

export function logAudit(
  actorId: string | null,
  actorRole: string | null,
  action: string,
  resourceType: string,
  resourceId: string | null,
  details?: Record<string, unknown>
): void {
  const { v4: uuidv4 } = require("uuid");
  execute(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uuidv4(),
      actorId,
      actorRole,
      action,
      resourceType,
      resourceId,
      JSON.stringify(details || {}),
      new Date().toISOString(),
    ]
  );
}

function createSchema(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      avatar_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price_monthly_cents INTEGER NOT NULL,
      max_devices INTEGER NOT NULL,
      max_resolution TEXT NOT NULL,
      tier_rank INTEGER NOT NULL UNIQUE,
      features_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      status TEXT NOT NULL,
      current_period_start TEXT NOT NULL,
      current_period_end TEXT NOT NULL,
      cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
    );

    CREATE TABLE IF NOT EXISTS contents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      synopsis TEXT NOT NULL,
      category TEXT NOT NULL,
      genres_json TEXT NOT NULL,
      release_year INTEGER NOT NULL,
      duration_seconds INTEGER NOT NULL,
      maturity_rating TEXT NOT NULL DEFAULT 'PG-13',
      required_plan_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PUBLISHED',
      thumbnail_url TEXT,
      banner_url TEXT,
      video_url TEXT,
      accent_color TEXT DEFAULT '#a855f7',
      secondary_color TEXT DEFAULT '#ff2a6d',
      views_count INTEGER NOT NULL DEFAULT 0,
      rating_avg REAL NOT NULL DEFAULT 4.5,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (required_plan_id) REFERENCES subscription_plans(id)
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL,
      source_filename TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      duration_seconds INTEGER,
      resolution TEXT,
      codec TEXT,
      checksum_sha256 TEXT,
      validation_status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL,
      FOREIGN KEY (content_id) REFERENCES contents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS renditions (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      profile TEXT NOT NULL,
      bitrate_kbps INTEGER NOT NULL,
      storage_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'READY',
      created_at TEXT NOT NULL,
      UNIQUE(asset_id, profile),
      FOREIGN KEY (asset_id) REFERENCES media_assets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transcoding_jobs (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      job_type TEXT NOT NULL DEFAULT 'TRANSCODE_AND_THUMBNAIL',
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      progress_pct INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      output_metadata_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (asset_id) REFERENCES media_assets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      content_id TEXT NOT NULL,
      source TEXT NOT NULL,
      expires_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, content_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (content_id) REFERENCES contents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      device_fingerprint TEXT NOT NULL,
      device_name TEXT NOT NULL,
      device_type TEXT NOT NULL DEFAULT 'WEB',
      last_seen_at TEXT NOT NULL,
      UNIQUE(user_id, device_fingerprint),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS playback_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      content_id TEXT NOT NULL,
      device_id TEXT,
      token_jti TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      token_consumed_at TEXT,
      started_at TEXT NOT NULL,
      last_heartbeat_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (content_id) REFERENCES contents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS watch_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      content_id TEXT NOT NULL,
      position_seconds INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 1,
      progress_pct REAL NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, content_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (content_id) REFERENCES contents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      is_public INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS playlist_items (
      id TEXT PRIMARY KEY,
      playlist_id TEXT NOT NULL,
      content_id TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      added_at TEXT NOT NULL,
      UNIQUE(playlist_id, content_id),
      FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
      FOREIGN KEY (content_id) REFERENCES contents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_outbox (
      id TEXT PRIMARY KEY,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SENT_SANDBOX',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incident_flags (
      key TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}
