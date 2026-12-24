import { Router } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { execute, logAudit, queryAll, queryOne } from "../db";
import { optionalAuth, requireAuth, requireRoles } from "../middleware";
import { fail, ok } from "../utils/http";

export const catalogRouter = Router();

const createContentSchema = z.object({
  title: z.string().min(2).max(200),
  synopsis: z.string().min(10).max(2000),
  category: z.string().min(2).max(80),
  genres: z.array(z.string()).default(["Original"]),
  releaseYear: z.number().int().min(1950).max(2035).default(2026),
  durationSeconds: z.number().int().min(60).max(36000).default(3600),
  maturityRating: z.string().default("PG-13"),
  requiredPlanId: z.enum(["free", "standard", "premium", "enterprise"]).default("standard"),
  status: z.enum(["DRAFT", "PROCESSING", "PUBLISHED", "ARCHIVED"]).default("PUBLISHED"),
  videoUrl: z.string().url().optional(),
  accentColor: z.string().default("#a855f7"),
  secondaryColor: z.string().default("#ff2a6d"),
});

function formatContent(row: any) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    synopsis: row.synopsis,
    category: row.category,
    genres: JSON.parse(row.genres_json || "[]"),
    releaseYear: row.release_year,
    durationSeconds: row.duration_seconds,
    maturityRating: row.maturity_rating,
    requiredPlanId: row.required_plan_id,
    status: row.status,
    thumbnailUrl: row.thumbnail_url,
    bannerUrl: row.banner_url,
    videoUrl: row.video_url,
    accentColor: row.accent_color,
    secondaryColor: row.secondary_color,
    viewsCount: Number(row.views_count || 0),
    ratingAvg: Number(row.rating_avg || 4.5),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

catalogRouter.get("/", optionalAuth, (req, res) => {
  const { category, search, plan, includeDrafts, page = "1", limit = "20" } = req.query as Record<string, string>;
  const canSeeAll = req.user && ["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS"].includes(req.user.role) && includeDrafts === "true";

  let sql = "SELECT * FROM contents WHERE 1=1";
  const params: any[] = [];
  if (!canSeeAll) {
    sql += " AND status = 'PUBLISHED'";
  }
  if (category && category !== "All") {
    sql += " AND LOWER(category) = LOWER(?)";
    params.push(category);
  }
  if (plan && plan !== "all") {
    sql += " AND required_plan_id = ?";
    params.push(plan);
  }
  if (search) {
    sql += " AND (LOWER(title) LIKE LOWER(?) OR LOWER(synopsis) LIKE LOWER(?) OR LOWER(genres_json) LIKE LOWER(?))";
    const q = `%${search}%`;
    params.push(q, q, q);
  }
  sql += " ORDER BY views_count DESC, created_at DESC";

  const all = queryAll(sql, params);
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(50, Math.max(1, Number(limit) || 20));
  const sliced = all.slice((p - 1) * l, p * l).map(formatContent);

  const categories = queryAll("SELECT DISTINCT category FROM contents WHERE status = 'PUBLISHED' ORDER BY category")
    .map((r: any) => r.category);

  return ok(res, sliced, { total: all.length, page: p, limit: l, categories });
});

catalogRouter.get("/:id", optionalAuth, (req, res) => {
  const row = queryOne("SELECT * FROM contents WHERE id = ? OR slug = ?", [req.params.id, req.params.id]);
  if (!row) return fail(res, 404, "CONTENT_NOT_FOUND", "Content item not found.");

  const assets = queryAll("SELECT * FROM media_assets WHERE content_id = ?", [row.id]);
  const renditions = assets.length
    ? queryAll("SELECT * FROM renditions WHERE asset_id = ? ORDER BY bitrate_kbps ASC", [assets[0].id])
    : [];

  let userProgress = null;
  if (req.user) {
    userProgress = queryOne("SELECT * FROM watch_progress WHERE user_id = ? AND content_id = ?", [req.user.id, row.id]);
  }

  return ok(res, {
    ...formatContent(row),
    assets,
    renditions,
    userProgress,
  });
});

catalogRouter.post("/", requireAuth, requireRoles("ADMIN", "CONTENT_EDITOR"), (req, res, next) => {
  try {
    const parsed = createContentSchema.parse(req.body);
    const id = parsed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") + "-" + uuidv4().slice(0, 5);
    const now = new Date().toISOString();
    const defaultVideo = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";

    execute(
      `INSERT INTO contents (id, title, slug, synopsis, category, genres_json, release_year, duration_seconds, maturity_rating, required_plan_id, status, thumbnail_url, banner_url, video_url, accent_color, secondary_color, views_count, rating_avg, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 4.6, ?, ?, ?)`,
      [
        id,
        parsed.title,
        id,
        parsed.synopsis,
        parsed.category,
        JSON.stringify(parsed.genres),
        parsed.releaseYear,
        parsed.durationSeconds,
        parsed.maturityRating,
        parsed.requiredPlanId,
        parsed.status,
        `http://localhost:8000/thumbnails/${id}.png`,
        `http://localhost:8000/thumbnails/${id}.png`,
        parsed.videoUrl || defaultVideo,
        parsed.accentColor,
        parsed.secondaryColor,
        req.user!.id,
        now,
        now,
      ]
    );

    // Best-effort trigger thumbnail generation in FastAPI
    fetch("http://localhost:8000/v1/media/thumbnail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content_id: id,
        title: parsed.title,
        category: parsed.category,
        accent_hex: parsed.accentColor,
        secondary_hex: parsed.secondaryColor,
      }),
    }).catch(() => {});

    logAudit(req.user!.id, req.user!.role, "CONTENT_CREATED", "content", id, { title: parsed.title });
    const created = queryOne("SELECT * FROM contents WHERE id = ?", [id]);
    return ok(res, formatContent(created), undefined, 201);
  } catch (err) {
    return next(err);
  }
});

catalogRouter.patch("/:id", requireAuth, requireRoles("ADMIN", "CONTENT_EDITOR"), (req, res) => {
  const existing = queryOne("SELECT * FROM contents WHERE id = ?", [req.params.id]);
  if (!existing) return fail(res, 404, "CONTENT_NOT_FOUND", "Content not found.");

  const { title, synopsis, category, status, requiredPlanId } = req.body || {};
  execute(
    `UPDATE contents
     SET title = ?, synopsis = ?, category = ?, status = ?, required_plan_id = ?, updated_at = ?
     WHERE id = ?`,
    [
      title ?? existing.title,
      synopsis ?? existing.synopsis,
      category ?? existing.category,
      status ?? existing.status,
      requiredPlanId ?? existing.required_plan_id,
      new Date().toISOString(),
      existing.id,
    ]
  );
  logAudit(req.user!.id, req.user!.role, "CONTENT_UPDATED", "content", existing.id);
  return ok(res, formatContent(queryOne("SELECT * FROM contents WHERE id = ?", [existing.id])));
});

catalogRouter.delete("/:id", requireAuth, requireRoles("ADMIN"), (req, res) => {
  const existing = queryOne("SELECT id FROM contents WHERE id = ?", [req.params.id]);
  if (!existing) return fail(res, 404, "CONTENT_NOT_FOUND", "Content not found.");
  execute("DELETE FROM contents WHERE id = ?", [existing.id]);
  logAudit(req.user!.id, req.user!.role, "CONTENT_DELETED", "content", existing.id);
  return ok(res, { deleted: true, id: existing.id });
});
