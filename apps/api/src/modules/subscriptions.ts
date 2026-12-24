import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { execute, logAudit, queryAll, queryOne } from "../db";
import { requireAuth, requireRoles } from "../middleware";
import { fail, ok } from "../utils/http";

export const subscriptionsRouter = Router();

subscriptionsRouter.get("/plans", (_req, res) => {
  const plans = queryAll<any>("SELECT * FROM subscription_plans WHERE id != 'enterprise' ORDER BY tier_rank ASC").map((p) => ({
    id: p.id,
    name: p.name,
    priceMonthlyCents: p.price_monthly_cents,
    maxDevices: p.max_devices,
    maxResolution: p.max_resolution,
    tierRank: p.tier_rank,
    features: JSON.parse(p.features_json || "[]"),
  }));
  return ok(res, plans);
});

subscriptionsRouter.get("/me", requireAuth, (req, res) => {
  const sub = queryOne(
    `SELECT s.*, p.name AS plan_name, p.max_devices, p.max_resolution, p.tier_rank, p.price_monthly_cents
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.user_id = ?
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [req.user!.id]
  );
  const entitlements = queryAll(
    `SELECT e.*, c.title AS content_title FROM entitlements e JOIN contents c ON c.id = e.content_id WHERE e.user_id = ?`,
    [req.user!.id]
  );
  return ok(res, { subscription: sub, entitlements });
});

subscriptionsRouter.post("/subscribe", requireAuth, (req, res) => {
  const { planId } = req.body || {};
  const plan = queryOne<any>("SELECT * FROM subscription_plans WHERE id = ?", [planId]);
  if (!plan || plan.id === "enterprise") {
    return fail(res, 400, "INVALID_PLAN", "Please choose a valid plan (free, standard, premium).");
  }
  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const existing = queryOne<any>("SELECT id FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", [req.user!.id]);

  if (existing) {
    execute(
      `UPDATE subscriptions SET plan_id = ?, status = 'ACTIVE', current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0, updated_at = ?
       WHERE id = ?`,
      [plan.id, now.toISOString(), periodEnd, now.toISOString(), existing.id]
    );
  } else {
    execute(
      `INSERT INTO subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at)
       VALUES (?, ?, ?, 'ACTIVE', ?, ?, 0, ?, ?)`,
      [uuidv4(), req.user!.id, plan.id, now.toISOString(), periodEnd, now.toISOString(), now.toISOString()]
    );
  }

  execute(
    `INSERT INTO email_outbox (id, recipient_email, subject, body, status, created_at)
     VALUES (?, ?, ?, ?, 'SENT_SANDBOX', ?)`,
    [
      uuidv4(),
      req.user!.email,
      `Subscription Updated: ${plan.name}`,
      `Your StreamSphere plan is now ${plan.name} (${plan.max_resolution}, ${plan.max_devices} devices).`,
      now.toISOString(),
    ]
  );

  logAudit(req.user!.id, req.user!.role, "SUBSCRIPTION_CHANGED", "subscription", req.user!.id, { planId: plan.id });
  return ok(res, queryOne("SELECT * FROM subscriptions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1", [req.user!.id]));
});

subscriptionsRouter.post("/cancel", requireAuth, (req, res) => {
  execute(
    `UPDATE subscriptions SET cancel_at_period_end = 1, status = 'CANCELED', updated_at = ? WHERE user_id = ?`,
    [new Date().toISOString(), req.user!.id]
  );
  logAudit(req.user!.id, req.user!.role, "SUBSCRIPTION_CANCELED", "subscription", req.user!.id);
  return ok(res, { canceled: true });
});

// Idempotent payment sandbox webhook
subscriptionsRouter.post("/webhooks/payment", (req, res) => {
  const { eventId, eventType, userId, planId } = req.body || {};
  if (!eventId || !eventType) {
    return fail(res, 400, "INVALID_WEBHOOK", "eventId and eventType are required.");
  }
  const existing = queryOne("SELECT id FROM webhook_events WHERE event_id = ?", [eventId]);
  if (existing) {
    return ok(res, { processed: false, duplicate: true, eventId });
  }
  execute(
    `INSERT INTO webhook_events (id, event_id, event_type, payload_json, processed_at) VALUES (?, ?, ?, ?, ?)`,
    [uuidv4(), eventId, eventType, JSON.stringify(req.body), new Date().toISOString()]
  );
  if (eventType === "invoice.payment_failed" && userId) {
    execute("UPDATE subscriptions SET status = 'EXPIRED', updated_at = ? WHERE user_id = ?", [new Date().toISOString(), userId]);
  }
  if (eventType === "invoice.payment_succeeded" && userId && planId) {
    execute("UPDATE subscriptions SET status = 'ACTIVE', plan_id = ?, current_period_end = ?, updated_at = ? WHERE user_id = ?", [
      planId,
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      new Date().toISOString(),
      userId,
    ]);
  }
  return ok(res, { processed: true, duplicate: false, eventId });
});

// Support/Admin: list all user subscriptions
subscriptionsRouter.get("/admin/all", requireAuth, requireRoles("ADMIN", "SUBSCRIPTION_SUPPORT"), (_req, res) => {
  const rows = queryAll(
    `SELECT u.id AS user_id, u.email, u.full_name, u.role, s.id AS subscription_id, s.plan_id, s.status, s.current_period_end
     FROM users u
     LEFT JOIN subscriptions s ON s.user_id = u.id
     ORDER BY u.created_at ASC`
  );
  return ok(res, rows);
});

// Support/Admin: override user plan/status or grant content entitlement
subscriptionsRouter.post("/admin/override", requireAuth, requireRoles("ADMIN", "SUBSCRIPTION_SUPPORT"), (req, res) => {
  const { userId, planId, status } = req.body || {};
  if (!userId || !planId || !status) {
    return fail(res, 400, "INVALID_REQUEST", "userId, planId, and status are required.");
  }
  const endDate =
    status === "EXPIRED"
      ? new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  execute(
    `UPDATE subscriptions SET plan_id = ?, status = ?, current_period_end = ?, updated_at = ? WHERE user_id = ?`,
    [planId, status, endDate, new Date().toISOString(), userId]
  );
  logAudit(req.user!.id, req.user!.role, "SUBSCRIPTION_ADMIN_OVERRIDE", "subscription", userId, { planId, status });
  return ok(res, { updated: true, userId, planId, status });
});

subscriptionsRouter.get("/emails", requireAuth, requireRoles("ADMIN", "SUBSCRIPTION_SUPPORT"), (_req, res) => {
  return ok(res, queryAll("SELECT * FROM email_outbox ORDER BY created_at DESC LIMIT 30"));
});
