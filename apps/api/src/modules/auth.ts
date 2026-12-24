import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { env } from "../config/env";
import { execute, logAudit, queryOne } from "../db";
import { requireAuth, UserRole } from "../middleware";
import { sha256 } from "../utils/crypto";
import { fail, ok } from "../utils/http";

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function issueTokens(user: { id: string; email: string; full_name: string; role: UserRole }) {
  const accessToken = jwt.sign(
    { id: user.id, email: user.email, fullName: user.full_name, role: user.role },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );
  const refreshRaw = `${uuidv4()}.${uuidv4()}`;
  const refreshHash = sha256(refreshRaw);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  execute(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    [uuidv4(), user.id, refreshHash, expiresAt, new Date().toISOString()]
  );
  return { accessToken, refreshToken: refreshRaw, expiresIn: 900 };
}

function getUserSubscription(userId: string) {
  return queryOne(
    `SELECT s.*, p.name AS plan_name, p.max_devices, p.max_resolution, p.tier_rank, p.price_monthly_cents
     FROM subscriptions s
     JOIN subscription_plans p ON p.id = s.plan_id
     WHERE s.user_id = ?
     ORDER BY s.created_at DESC
     LIMIT 1`,
    [userId]
  );
}

authRouter.post("/register", async (req, res, next) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const email = parsed.email.toLowerCase();
    const existing = queryOne("SELECT id FROM users WHERE email = ?", [email]);
    if (existing) {
      return fail(res, 409, "EMAIL_EXISTS", "An account with this email already exists.");
    }
    const id = uuidv4();
    const now = new Date().toISOString();
    const hash = await bcrypt.hash(parsed.password, 10);
    execute(
      `INSERT INTO users (id, email, password_hash, full_name, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'VIEWER', 1, ?, ?)`,
      [id, email, hash, parsed.fullName, now, now]
    );
    execute(
      `INSERT INTO subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at)
       VALUES (?, ?, 'free', 'ACTIVE', ?, ?, 0, ?, ?)`,
      [uuidv4(), id, now, new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), now, now]
    );
    execute(
      `INSERT INTO email_outbox (id, recipient_email, subject, body, status, created_at)
       VALUES (?, ?, 'Welcome to StreamSphere!', ?, 'SENT_SANDBOX', ?)`,
      [uuidv4(), email, `Hi ${parsed.fullName}, your StreamSphere Free Explorer account is ready.`, now]
    );
    const user = { id, email, full_name: parsed.fullName, role: "VIEWER" as UserRole };
    const tokens = issueTokens(user);
    logAudit(id, "VIEWER", "USER_REGISTERED", "user", id, { email });
    return ok(
      res,
      {
        user: { id, email, fullName: user.full_name, role: user.role },
        subscription: getUserSubscription(id),
        ...tokens,
      },
      undefined,
      201
    );
  } catch (err) {
    return next(err);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const user = queryOne<any>("SELECT * FROM users WHERE email = ?", [parsed.email.toLowerCase()]);
    if (!user || !user.is_active) {
      return fail(res, 401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    const valid = await bcrypt.compare(parsed.password, user.password_hash);
    if (!valid) {
      return fail(res, 401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }
    const tokens = issueTokens(user);
    logAudit(user.id, user.role, "USER_LOGIN", "user", user.id);
    return ok(res, {
      user: { id: user.id, email: user.email, fullName: user.full_name, role: user.role },
      subscription: getUserSubscription(user.id),
      ...tokens,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post("/refresh", (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken || typeof refreshToken !== "string") {
    return fail(res, 400, "MISSING_REFRESH_TOKEN", "refreshToken is required.");
  }
  const hash = sha256(refreshToken);
  const stored = queryOne<any>("SELECT * FROM refresh_tokens WHERE token_hash = ?", [hash]);
  if (!stored || stored.revoked_at || new Date(stored.expires_at).getTime() < Date.now()) {
    return fail(res, 401, "REFRESH_REVOKED", "Refresh token is invalid, expired, or revoked.");
  }
  // Rotate refresh token
  execute("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?", [new Date().toISOString(), stored.id]);
  const user = queryOne<any>("SELECT * FROM users WHERE id = ?", [stored.user_id]);
  if (!user) return fail(res, 401, "USER_NOT_FOUND", "User account no longer exists.");
  const tokens = issueTokens(user);
  return ok(res, {
    user: { id: user.id, email: user.email, fullName: user.full_name, role: user.role },
    ...tokens,
  });
});

authRouter.post("/logout", (req, res) => {
  const { refreshToken } = req.body || {};
  if (refreshToken && typeof refreshToken === "string") {
    execute("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?", [
      new Date().toISOString(),
      sha256(refreshToken),
    ]);
  }
  return ok(res, { loggedOut: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  const user = queryOne<any>("SELECT id, email, full_name, role, created_at FROM users WHERE id = ?", [req.user!.id]);
  if (!user) return fail(res, 404, "USER_NOT_FOUND", "User not found.");
  return ok(res, {
    user: { id: user.id, email: user.email, fullName: user.full_name, role: user.role, createdAt: user.created_at },
    subscription: getUserSubscription(user.id),
  });
});
