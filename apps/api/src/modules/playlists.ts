import { Router } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { execute, queryAll, queryOne } from "../db";
import { requireAuth } from "../middleware";
import { fail, ok } from "../utils/http";

export const playlistsRouter = Router();

const createSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(400).optional().default(""),
  isPublic: z.boolean().optional().default(false),
});

playlistsRouter.get("/", requireAuth, (req, res) => {
  const playlists = queryAll<any>("SELECT * FROM playlists WHERE user_id = ? ORDER BY updated_at DESC", [req.user!.id]);
  const enriched = playlists.map((pl) => {
    const items = queryAll<any>(
      `SELECT pi.id AS item_id, pi.position, c.id, c.title, c.category, c.thumbnail_url, c.required_plan_id, c.duration_seconds, c.accent_color
       FROM playlist_items pi
       JOIN contents c ON c.id = pi.content_id
       WHERE pi.playlist_id = ?
       ORDER BY pi.position ASC`,
      [pl.id]
    );
    return { ...pl, items };
  });
  return ok(res, enriched);
});

playlistsRouter.post("/", requireAuth, (req, res, next) => {
  try {
    const parsed = createSchema.parse(req.body);
    const id = uuidv4();
    const now = new Date().toISOString();
    execute(
      `INSERT INTO playlists (id, user_id, name, description, is_public, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user!.id, parsed.name, parsed.description, parsed.isPublic ? 1 : 0, now, now]
    );
    return ok(res, { ...queryOne("SELECT * FROM playlists WHERE id = ?", [id]), items: [] }, undefined, 201);
  } catch (err) {
    return next(err);
  }
});

playlistsRouter.post("/:id/items", requireAuth, (req, res) => {
  const pl = queryOne<any>("SELECT * FROM playlists WHERE id = ? AND user_id = ?", [req.params.id, req.user!.id]);
  if (!pl) return fail(res, 404, "PLAYLIST_NOT_FOUND", "Playlist not found.");
  const { contentId } = req.body || {};
  const content = queryOne("SELECT id FROM contents WHERE id = ?", [contentId]);
  if (!content) return fail(res, 404, "CONTENT_NOT_FOUND", "Content not found.");

  const count = queryOne<any>("SELECT COUNT(*) AS cnt FROM playlist_items WHERE playlist_id = ?", [pl.id]);
  execute(
    `INSERT OR IGNORE INTO playlist_items (id, playlist_id, content_id, position, added_at) VALUES (?, ?, ?, ?, ?)`,
    [uuidv4(), pl.id, contentId, Number(count?.cnt || 0), new Date().toISOString()]
  );
  execute("UPDATE playlists SET updated_at = ? WHERE id = ?", [new Date().toISOString(), pl.id]);
  return ok(res, { added: true, playlistId: pl.id, contentId }, undefined, 201);
});

playlistsRouter.delete("/:id/items/:contentId", requireAuth, (req, res) => {
  const pl = queryOne<any>("SELECT * FROM playlists WHERE id = ? AND user_id = ?", [req.params.id, req.user!.id]);
  if (!pl) return fail(res, 404, "PLAYLIST_NOT_FOUND", "Playlist not found.");
  execute("DELETE FROM playlist_items WHERE playlist_id = ? AND content_id = ?", [pl.id, req.params.contentId]);
  return ok(res, { removed: true });
});

playlistsRouter.delete("/:id", requireAuth, (req, res) => {
  execute("DELETE FROM playlists WHERE id = ? AND user_id = ?", [req.params.id, req.user!.id]);
  return ok(res, { deleted: true });
});
