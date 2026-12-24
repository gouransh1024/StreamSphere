import { Router } from "express";
import { execute, logAudit, queryAll, queryOne } from "../db";
import { requireAuth, requireRoles } from "../middleware";
import { fail, ok } from "../utils/http";

export const incidentsRouter = Router();

incidentsRouter.get("/", requireAuth, requireRoles("ADMIN", "MEDIA_OPS"), (_req, res) => {
  return ok(res, queryAll("SELECT * FROM incident_flags ORDER BY key ASC"));
});

incidentsRouter.patch("/:key", requireAuth, requireRoles("ADMIN", "MEDIA_OPS"), (req, res) => {
  const existing = queryOne("SELECT * FROM incident_flags WHERE key = ?", [req.params.key]);
  if (!existing) return fail(res, 404, "FLAG_NOT_FOUND", "Incident flag not found.");
  const enabled = req.body?.enabled ? 1 : 0;
  execute("UPDATE incident_flags SET enabled = ?, updated_at = ? WHERE key = ?", [
    enabled,
    new Date().toISOString(),
    req.params.key,
  ]);
  logAudit(req.user!.id, req.user!.role, "INCIDENT_FLAG_TOGGLED", "incident_flag", String(req.params.key), { enabled: Boolean(enabled) });
  return ok(res, queryOne("SELECT * FROM incident_flags WHERE key = ?", [req.params.key]));
});
