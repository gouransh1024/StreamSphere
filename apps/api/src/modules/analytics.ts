import { Router } from "express";
import { env } from "../config/env";
import { execute, logAudit, queryAll, queryOne } from "../db";
import { requireAuth, requireRoles } from "../middleware";
import { fail, ok } from "../utils/http";

export const analyticsRouter = Router();

analyticsRouter.get("/recommendations", requireAuth, async (req, res) => {
  const catalog = queryAll<any>("SELECT * FROM contents WHERE status = 'PUBLISHED'").map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    genres: JSON.parse(c.genres_json || "[]"),
    required_plan_id: c.required_plan_id,
    views_count: Number(c.views_count || 0),
    rating_avg: Number(c.rating_avg || 4.5),
    duration_seconds: Number(c.duration_seconds || 3600),
    release_year: Number(c.release_year || 2026),
  }));

  const history = queryAll<any>(
    `SELECT wp.content_id, wp.progress_pct, wp.completed, c.category, c.genres_json
     FROM watch_progress wp
     JOIN contents c ON c.id = wp.content_id
     WHERE wp.user_id = ?`,
    [req.user!.id]
  ).map((h) => ({
    content_id: h.content_id,
    progress_pct: Number(h.progress_pct),
    completed: Boolean(h.completed),
    category: h.category,
    genres: JSON.parse(h.genres_json || "[]"),
  }));

  try {
    const resp = await fetch(`${env.MEDIA_AI_URL}/v1/recommendations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: req.user!.id, catalog, watch_history: history, limit: 6 }),
      signal: AbortSignal.timeout(2500),
    });
    if (resp.ok) {
      const json: any = await resp.json();
      return ok(res, json.data, { source: "fastapi_media_ai" });
    }
  } catch {
    // Graceful fallback if FastAPI is offline
  }

  return ok(
    res,
    {
      user_id: req.user!.id,
      strategy: "local_popularity_fallback",
      items: catalog.slice(0, 6).map((c) => ({ ...c, score: c.rating_avg * 20, reason: "Popular on StreamSphere" })),
    },
    { source: "api_fallback" }
  );
});

analyticsRouter.get("/overview", requireAuth, requireRoles("ADMIN", "MEDIA_OPS", "SUBSCRIPTION_SUPPORT"), (_req, res) => {
  const totalUsers = Number(queryOne<any>("SELECT COUNT(*) AS cnt FROM users")?.cnt || 0);
  const totalTitles = Number(queryOne<any>("SELECT COUNT(*) AS cnt FROM contents")?.cnt || 0);
  const totalViews = Number(queryOne<any>("SELECT COALESCE(SUM(views_count), 0) AS cnt FROM contents")?.cnt || 0);
  const activeSessions = Number(queryOne<any>("SELECT COUNT(*) AS cnt FROM playback_sessions WHERE status = 'ACTIVE'")?.cnt || 0);
  const failedJobs = Number(queryOne<any>("SELECT COUNT(*) AS cnt FROM transcoding_jobs WHERE status = 'FAILED'")?.cnt || 0);
  const activeSubs = Number(queryOne<any>("SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'ACTIVE'")?.cnt || 0);
  const expiredSubs = Number(queryOne<any>("SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'EXPIRED'")?.cnt || 0);

  const byCategory = queryAll("SELECT category, COUNT(*) AS count, SUM(views_count) AS views FROM contents GROUP BY category ORDER BY views DESC");
  return ok(res, { totalUsers, totalTitles, totalViews, activeSessions, failedJobs, activeSubs, expiredSubs, byCategory });
});

analyticsRouter.get("/audit-logs", requireAuth, requireRoles("ADMIN"), (_req, res) => {
  return ok(res, queryAll("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50"));
});

analyticsRouter.get("/users", requireAuth, requireRoles("ADMIN"), (_req, res) => {
  return ok(
    res,
    queryAll(
      `SELECT u.id, u.email, u.full_name, u.role, u.is_active, u.created_at, s.plan_id, s.status AS sub_status
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id
       ORDER BY u.created_at ASC`
    )
  );
});

analyticsRouter.patch("/users/:id/role", requireAuth, requireRoles("ADMIN"), (req, res) => {
  const { role } = req.body || {};
  const allowed = ["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS", "SUBSCRIPTION_SUPPORT", "VIEWER"];
  if (!allowed.includes(role)) {
    return fail(res, 400, "INVALID_ROLE", `Role must be one of: ${allowed.join(", ")}`);
  }
  execute("UPDATE users SET role = ?, updated_at = ? WHERE id = ?", [role, new Date().toISOString(), req.params.id]);
  logAudit(req.user!.id, req.user!.role, "USER_ROLE_UPDATED", "user", String(req.params.id), { role });
  return ok(res, { updated: true, id: req.params.id, role });
});
