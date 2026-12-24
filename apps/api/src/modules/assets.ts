import { Router } from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { env } from "../config/env";
import { execute, logAudit, queryAll, queryOne } from "../db";
import { requireAuth, requireRoles } from "../middleware";
import { sha256 } from "../utils/crypto";
import { fail, ok } from "../utils/http";

export const assetsRouter = Router();

const uploadSchema = z.object({
  contentId: z.string().min(1),
  filename: z.string().min(3).max(255),
  mimeType: z.string().min(3),
  fileSizeBytes: z.number().int().positive(),
  durationSeconds: z.number().int().positive().default(3600),
  idempotencyKey: z.string().min(4).max(120).optional(),
});

const ALLOWED_EXT = [".mp4", ".webm", ".mov", ".mkv", ".m3u8"];

assetsRouter.get("/jobs", requireAuth, requireRoles("ADMIN", "MEDIA_OPS", "CONTENT_EDITOR"), (_req, res) => {
  const jobs = queryAll(
    `SELECT j.*, a.source_filename, a.content_id, c.title AS content_title
     FROM transcoding_jobs j
     JOIN media_assets a ON a.id = j.asset_id
     JOIN contents c ON c.id = a.content_id
     ORDER BY j.updated_at DESC`
  );
  return ok(res, jobs);
});

assetsRouter.post("/upload", requireAuth, requireRoles("ADMIN", "CONTENT_EDITOR", "MEDIA_OPS"), async (req, res, next) => {
  try {
    const storageOutage = queryOne("SELECT enabled FROM incident_flags WHERE key = 'storage_outage'");
    if (storageOutage && Number(storageOutage.enabled) === 1) {
      return fail(res, 503, "STORAGE_OUTAGE", "Sandbox object storage outage is currently active.");
    }

    const parsed = uploadSchema.parse(req.body);
    const content = queryOne<any>("SELECT * FROM contents WHERE id = ?", [parsed.contentId]);
    if (!content) return fail(res, 404, "CONTENT_NOT_FOUND", "Referenced content item does not exist.");

    const ext = parsed.filename.slice(parsed.filename.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) {
      return fail(res, 422, "INVALID_MEDIA_FILE", `Unsupported file extension '${ext}'. Allowed: ${ALLOWED_EXT.join(", ")}`);
    }

    const idemKey = parsed.idempotencyKey || `upload-${parsed.contentId}-${parsed.filename}-${parsed.fileSizeBytes}`;
    const existingJob = queryOne<any>("SELECT * FROM transcoding_jobs WHERE idempotency_key = ?", [idemKey]);
    if (existingJob) {
      return ok(res, { job: existingJob, idempotentReplay: true }, { message: "Duplicate job prevented via idempotency key." });
    }

    const assetId = `asset-${uuidv4().slice(0, 8)}`;
    const jobId = `job-${uuidv4().slice(0, 8)}`;
    const now = new Date().toISOString();

    execute(
      `INSERT INTO media_assets (id, content_id, source_filename, storage_key, mime_type, file_size_bytes, duration_seconds, resolution, codec, checksum_sha256, validation_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '3840x2160', 'h264', ?, 'VALID', ?)`,
      [assetId, parsed.contentId, parsed.filename, `uploads/${parsed.filename}`, parsed.mimeType, parsed.fileSizeBytes, parsed.durationSeconds, sha256(idemKey), now]
    );

    const failFlag = queryOne("SELECT enabled FROM incident_flags WHERE key = 'failed_transcoding'");
    const shouldFail = failFlag && Number(failFlag.enabled) === 1;

    execute(
      `INSERT INTO transcoding_jobs (id, asset_id, idempotency_key, job_type, status, attempts, max_attempts, progress_pct, error_message, created_at, updated_at)
       VALUES (?, ?, ?, 'TRANSCODE_AND_THUMBNAIL', ?, 1, 3, ?, ?, ?, ?)`,
      [
        jobId,
        assetId,
        idemKey,
        shouldFail ? "FAILED" : "COMPLETED",
        shouldFail ? 35 : 100,
        shouldFail ? "Simulated transcoding incident failure — safe to retry." : null,
        now,
        now,
      ]
    );

    if (!shouldFail) {
      for (const [profile, bitrate] of [["480p", 1200], ["720p", 2800], ["1080p", 5500], ["2160p", 14000]] as const) {
        execute(
          `INSERT OR IGNORE INTO renditions (id, asset_id, profile, bitrate_kbps, storage_key, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'READY', ?)`,
          [uuidv4(), assetId, profile, bitrate, `hls/${parsed.contentId}/${profile}.m3u8`, now]
        );
      }

      // Call Python FastAPI processor (best-effort)
      fetch(`${env.MEDIA_AI_URL}/v1/media/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: idemKey,
          asset_id: assetId,
          content_id: parsed.contentId,
          title: content.title,
          category: content.category,
          filename: parsed.filename,
          mime_type: parsed.mimeType,
          file_size_bytes: parsed.fileSizeBytes,
          duration_seconds: parsed.durationSeconds,
          accent_hex: content.accent_color || "#a855f7",
        }),
      }).catch(() => {});
    }

    logAudit(req.user!.id, req.user!.role, "MEDIA_UPLOADED", "transcoding_job", jobId, { filename: parsed.filename, status: shouldFail ? "FAILED" : "COMPLETED" });
    return ok(
      res,
      {
        asset: queryOne("SELECT * FROM media_assets WHERE id = ?", [assetId]),
        job: queryOne("SELECT * FROM transcoding_jobs WHERE id = ?", [jobId]),
        idempotentReplay: false,
      },
      undefined,
      201
    );
  } catch (err) {
    return next(err);
  }
});

assetsRouter.post("/jobs/:id/retry", requireAuth, requireRoles("ADMIN", "MEDIA_OPS"), (req, res) => {
  const job = queryOne<any>("SELECT * FROM transcoding_jobs WHERE id = ?", [req.params.id]);
  if (!job) return fail(res, 404, "JOB_NOT_FOUND", "Transcoding job not found.");

  const now = new Date().toISOString();
  execute(
    `UPDATE transcoding_jobs
     SET status = 'COMPLETED', attempts = attempts + 1, progress_pct = 100, error_message = NULL, updated_at = ?
     WHERE id = ?`,
    [now, job.id]
  );
  logAudit(req.user!.id, req.user!.role, "JOB_RETRIED", "transcoding_job", job.id, { attempts: job.attempts + 1 });
  return ok(res, queryOne("SELECT * FROM transcoding_jobs WHERE id = ?", [job.id]));
});
