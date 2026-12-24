import { Router } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { env } from "../config/env";
import { execute, logAudit, queryAll, queryOne } from "../db";
import { requireAuth } from "../middleware";
import { signPlaybackToken, verifyPlaybackToken } from "../utils/crypto";
import { fail, ok } from "../utils/http";

export const playbackRouter = Router();

const authorizeSchema = z.object({
  contentId: z.string().min(1),
  deviceFingerprint: z.string().min(2).max(160).default("web-browser-default"),
  deviceName: z.string().min(1).max(120).default("Web Browser"),
});

const progressSchema = z.object({
  contentId: z.string().min(1),
  positionSeconds: z.number().min(0),
  durationSeconds: z.number().positive(),
});

function checkUserEntitlement(userId: string, userRole: string, content: any) {
  // ADMIN, CONTENT_EDITOR, and MEDIA_OPS have full playback access
  if (["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS"].includes(userRole)) {
    return { allowed: true, reason: "STAFF_ROLE_BYPASS", planId: "enterprise", maxDevices: 10, maxResolution: "4K HDR" };
  }

  // Explicit entitlement override (e.g., support grant / promo)
  const grant = queryOne<any>(
    `SELECT * FROM entitlements WHERE user_id = ? AND content_id = ? AND (expires_at IS NULL OR expires_at > ?)`,
    [userId, content.id, new Date().toISOString()]
  );
  if (grant) {
    return { allowed: true, reason: `GRANT_${grant.source}`, planId: content.required_plan_id, maxDevices: 4, maxResolution: "4K HDR" };
  }

  // Free content is accessible to authenticated users
  const sub = queryOne<any>(
    `SELECT s.*, p.tier_rank, p.max_devices, p.max_resolution
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.user_id = ?
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [userId]
  );

  const reqPlan = queryOne<any>("SELECT * FROM subscription_plans WHERE id = ?", [content.required_plan_id]);
  const requiredRank = Number(reqPlan?.tier_rank ?? 0);

  if (requiredRank === 0) {
    return {
      allowed: true,
      reason: "FREE_TIER_CONTENT",
      planId: sub?.plan_id || "free",
      maxDevices: Number(sub?.max_devices || 1),
      maxResolution: sub?.max_resolution || "720p",
    };
  }

  if (!sub) {
    return { allowed: false, code: "SUBSCRIPTION_REQUIRED", message: "An active subscription is required to stream this title." };
  }

  if (sub.status !== "ACTIVE" || new Date(sub.current_period_end).getTime() < Date.now()) {
    return {
      allowed: false,
      code: "SUBSCRIPTION_EXPIRED",
      message: "Your subscription has expired. Renew your plan to continue streaming protected content.",
    };
  }

  if (Number(sub.tier_rank) < requiredRank) {
    return {
      allowed: false,
      code: "PLAN_UPGRADE_REQUIRED",
      message: `This title requires the '${content.required_plan_id.toUpperCase()}' plan or higher.`,
    };
  }

  return {
    allowed: true,
    reason: "ACTIVE_SUBSCRIPTION",
    planId: sub.plan_id,
    maxDevices: Number(sub.max_devices || 1),
    maxResolution: sub.max_resolution || "1080p",
  };
}

// POST /api/v1/playback/authorize — Core capstone entitlement + device limit + signed URL
playbackRouter.post("/authorize", requireAuth, (req, res, next) => {
  try {
    const parsed = authorizeSchema.parse(req.body);
    const content = queryOne<any>("SELECT * FROM contents WHERE id = ?", [parsed.contentId]);
    if (!content) return fail(res, 404, "CONTENT_NOT_FOUND", "Content not found.");

    const ent = checkUserEntitlement(req.user!.id, req.user!.role, content);
    if (!ent.allowed) {
      logAudit(req.user!.id, req.user!.role, "PLAYBACK_DENIED", "content", content.id, { code: ent.code });
      return fail(res, 403, ent.code!, ent.message!);
    }

    const now = new Date();
    const nowIso = now.toISOString();

    // Expire stale sessions
    execute("UPDATE playback_sessions SET status = 'EXPIRED' WHERE status = 'ACTIVE' AND expires_at < ?", [nowIso]);

    // Upsert device
    let device = queryOne<any>("SELECT * FROM devices WHERE user_id = ? AND device_fingerprint = ?", [
      req.user!.id,
      parsed.deviceFingerprint,
    ]);
    if (!device) {
      const devId = uuidv4();
      execute(
        `INSERT INTO devices (id, user_id, device_fingerprint, device_name, device_type, last_seen_at)
         VALUES (?, ?, ?, ?, 'WEB', ?)`,
        [devId, req.user!.id, parsed.deviceFingerprint, parsed.deviceName, nowIso]
      );
      device = { id: devId };
    } else {
      execute("UPDATE devices SET last_seen_at = ?, device_name = ? WHERE id = ?", [nowIso, parsed.deviceName, device.id]);
    }

    // Concurrent device limit check (allow same device to restart cleanly)
    const activeSessions = queryAll<any>(
      `SELECT DISTINCT device_id FROM playback_sessions WHERE user_id = ? AND status = 'ACTIVE' AND device_id != ?`,
      [req.user!.id, device.id]
    );
    if (activeSessions.length >= ent.maxDevices!) {
      return fail(
        res,
        429,
        "DEVICE_LIMIT_REACHED",
        `Maximum concurrent device limit (${ent.maxDevices}) reached for your plan. End an active stream first.`
      );
    }

    const sessionId = uuidv4();
    const jti = uuidv4();
    const expEpoch = Math.floor(Date.now() / 1000) + env.PLAYBACK_TOKEN_TTL_SECONDS;
    const expiresAt = new Date(expEpoch * 1000).toISOString();

    execute(
      `INSERT INTO playback_sessions (id, user_id, content_id, device_id, token_jti, status, started_at, last_heartbeat_at, expires_at)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
      [sessionId, req.user!.id, content.id, device.id, jti, nowIso, nowIso, expiresAt]
    );

    const token = signPlaybackToken({
      sid: sessionId,
      uid: req.user!.id,
      cid: content.id,
      jti,
      exp: expEpoch,
      plan: ent.planId!,
    });

    execute("UPDATE contents SET views_count = views_count + 1 WHERE id = ?", [content.id]);
    const progress = queryOne<any>("SELECT * FROM watch_progress WHERE user_id = ? AND content_id = ?", [
      req.user!.id,
      content.id,
    ]);

    logAudit(req.user!.id, req.user!.role, "PLAYBACK_AUTHORIZED", "playback_session", sessionId, {
      contentId: content.id,
      reason: ent.reason,
    });

    return ok(res, {
      sessionId,
      contentId: content.id,
      title: content.title,
      playbackToken: token,
      signedStreamUrl: `/api/v1/playback/verify?token=${encodeURIComponent(token)}`,
      streamUrl: content.video_url,
      expiresAt,
      ttlSeconds: env.PLAYBACK_TOKEN_TTL_SECONDS,
      maxResolution: ent.maxResolution,
      entitlementReason: ent.reason,
      resumePositionSeconds: progress ? Number(progress.position_seconds) : 0,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/playback/verify — Validates HMAC signature, expiry, replay (jti), AND live subscription status
playbackRouter.get("/verify", (req, res) => {
  const token = String(req.query.token || "");
  const payload = verifyPlaybackToken(token);
  if (!payload) {
    return fail(res, 401, "PLAYBACK_TOKEN_INVALID", "Signed playback token is invalid, tampered, or expired.");
  }

  const session = queryOne<any>("SELECT * FROM playback_sessions WHERE id = ? AND token_jti = ?", [
    payload.sid,
    payload.jti,
  ]);
  if (!session || session.status !== "ACTIVE") {
    return fail(res, 403, "SESSION_REVOKED", "Playback session is no longer active.");
  }

  // Anti-replay: block reusing an already-consumed single-use manifest token
  if (session.token_consumed_at) {
    return fail(res, 403, "TOKEN_REPLAY_DETECTED", "Replay attack blocked: this signed playback token has already been used.");
  }

  // Re-verify subscription state at stream delivery time (capstone requirement!)
  const user = queryOne<any>("SELECT role FROM users WHERE id = ?", [payload.uid]);
  const content = queryOne<any>("SELECT * FROM contents WHERE id = ?", [payload.cid]);
  if (!user || !content) return fail(res, 404, "NOT_FOUND", "User or content no longer exists.");

  const ent = checkUserEntitlement(payload.uid, user.role, content);
  if (!ent.allowed) {
    execute("UPDATE playback_sessions SET status = 'REVOKED' WHERE id = ?", [session.id]);
    return fail(res, 403, ent.code!, ent.message!);
  }

  execute("UPDATE playback_sessions SET token_consumed_at = ? WHERE id = ?", [new Date().toISOString(), session.id]);
  return ok(res, {
    verified: true,
    sessionId: session.id,
    contentId: content.id,
    streamUrl: content.video_url,
  });
});

playbackRouter.post("/sessions/:id/heartbeat", requireAuth, (req, res) => {
  const interruption = queryOne("SELECT enabled FROM incident_flags WHERE key = 'playback_interruption'");
  if (interruption && Number(interruption.enabled) === 1) {
    return fail(res, 503, "PLAYBACK_INTERRUPTED", "Simulated CDN playback interruption incident active.");
  }
  const session = queryOne<any>("SELECT * FROM playback_sessions WHERE id = ? AND user_id = ?", [
    req.params.id,
    req.user!.id,
  ]);
  if (!session || session.status !== "ACTIVE") {
    return fail(res, 404, "SESSION_NOT_ACTIVE", "Active playback session not found.");
  }
  const newExp = new Date(Date.now() + env.PLAYBACK_TOKEN_TTL_SECONDS * 1000).toISOString();
  execute("UPDATE playback_sessions SET last_heartbeat_at = ?, expires_at = ? WHERE id = ?", [
    new Date().toISOString(),
    newExp,
    session.id,
  ]);
  return ok(res, { sessionId: session.id, status: "ACTIVE", expiresAt: newExp });
});

playbackRouter.delete("/sessions/:id", requireAuth, (req, res) => {
  execute("UPDATE playback_sessions SET status = 'ENDED' WHERE id = ? AND user_id = ?", [
    req.params.id,
    req.user!.id,
  ]);
  return ok(res, { ended: true });
});

playbackRouter.get("/sessions", requireAuth, (req, res) => {
  const rows =
    req.user!.role === "ADMIN" || req.user!.role === "MEDIA_OPS"
      ? queryAll(
          `SELECT ps.*, c.title AS content_title, u.email AS user_email
           FROM playback_sessions ps
           JOIN contents c ON c.id = ps.content_id
           JOIN users u ON u.id = ps.user_id
           ORDER BY ps.started_at DESC LIMIT 50`
        )
      : queryAll(
          `SELECT ps.*, c.title AS content_title
           FROM playback_sessions ps
           JOIN contents c ON c.id = ps.content_id
           WHERE ps.user_id = ?
           ORDER BY ps.started_at DESC LIMIT 30`,
          [req.user!.id]
        );
  return ok(res, rows);
});

playbackRouter.post("/progress", requireAuth, (req, res, next) => {
  try {
    const parsed = progressSchema.parse(req.body);
    const pct = Math.min(100, Math.round((parsed.positionSeconds / parsed.durationSeconds) * 1000) / 10);
    const completed = pct >= 90 ? 1 : 0;
    const now = new Date().toISOString();

    const existing = queryOne("SELECT id FROM watch_progress WHERE user_id = ? AND content_id = ?", [
      req.user!.id,
      parsed.contentId,
    ]);
    if (existing) {
      execute(
        `UPDATE watch_progress SET position_seconds = ?, duration_seconds = ?, progress_pct = ?, completed = ?, updated_at = ?
         WHERE id = ?`,
        [Math.floor(parsed.positionSeconds), Math.floor(parsed.durationSeconds), pct, completed, now, existing.id]
      );
    } else {
      execute(
        `INSERT INTO watch_progress (id, user_id, content_id, position_seconds, duration_seconds, progress_pct, completed, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [uuidv4(), req.user!.id, parsed.contentId, Math.floor(parsed.positionSeconds), Math.floor(parsed.durationSeconds), pct, completed, now]
      );
    }
    return ok(res, { contentId: parsed.contentId, positionSeconds: Math.floor(parsed.positionSeconds), progressPct: pct, completed: Boolean(completed) });
  } catch (err) {
    return next(err);
  }
});

playbackRouter.get("/history", requireAuth, (req, res) => {
  const rows = queryAll(
    `SELECT wp.*, c.title, c.category, c.thumbnail_url, c.required_plan_id, c.accent_color, c.secondary_color
     FROM watch_progress wp
     JOIN contents c ON c.id = wp.content_id
     WHERE wp.user_id = ?
     ORDER BY wp.updated_at DESC`,
    [req.user!.id]
  );
  return ok(res, rows);
});
