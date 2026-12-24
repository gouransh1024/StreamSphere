import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { initDatabase } from "../src/db";
import { seedDatabase } from "../src/db/seed";

const app = createApp();

async function login(email: string, password: string) {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password });
  return res.body.data.accessToken as string;
}

beforeAll(async () => {
  await initDatabase(":memory:");
  await seedDatabase();
});

describe("StreamSphere API — Assessment 12 Comprehensive Security & Reliability Suite", () => {
  it("health and catalog endpoints return expected payloads", async () => {
    const h = await request(app).get("/health");
    expect(h.status).toBe(200);
    expect(h.body.status).toBe("ok");

    const cat = await request(app).get("/api/v1/catalog");
    expect(cat.status).toBe(200);
    expect(cat.body.data.length).toBeGreaterThanOrEqual(10);
  });

  it("blocks VIEWER from admin operations (RBAC enforcement)", async () => {
    const viewerToken = await login("viewer.free@streamsphere.io", "Viewer@123!");
    const adminCreate = await request(app)
      .post("/api/v1/catalog")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({ title: "Unauthorized Movie", synopsis: "Should be blocked by RBAC middleware.", category: "Action" });
    expect(adminCreate.status).toBe(403);

    const adminUsers = await request(app)
      .get("/api/v1/analytics/users")
      .set("Authorization", `Bearer ${viewerToken}`);
    expect(adminUsers.status).toBe(403);
  });

  it("blocks expired subscriber from playing protected content", async () => {
    const expiredToken = await login("viewer.expired@streamsphere.io", "Viewer@123!");
    const authRes = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${expiredToken}`)
      .send({ contentId: "neon-odyssey", deviceFingerprint: "exp-dev-1" });
    expect(authRes.status).toBe(403);
    expect(authRes.body.error.code).toBe("SUBSCRIPTION_EXPIRED");
  });

  it("blocks free viewer from premium content but allows free content", async () => {
    const freeToken = await login("viewer.free@streamsphere.io", "Viewer@123!");
    const paid = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${freeToken}`)
      .send({ contentId: "neon-odyssey", deviceFingerprint: "free-dev-1" });
    expect(paid.status).toBe(403);
    expect(paid.body.error.code).toBe("PLAN_UPGRADE_REQUIRED");

    const free = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${freeToken}`)
      .send({ contentId: "skyline-echoes", deviceFingerprint: "free-dev-1" });
    expect(free.status).toBe(200);
    expect(free.body.data.playbackToken).toBeTruthy();

    // End the session cleanly so the next test starts fresh
    await request(app)
      .delete(`/api/v1/playback/sessions/${free.body.data.sessionId}`)
      .set("Authorization", `Bearer ${freeToken}`);
  });

  it("blocks signed playback token replay attack (single-use jti)", async () => {
    const proToken = await login("viewer.pro@streamsphere.io", "Viewer@123!");
    const authRes = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${proToken}`)
      .send({ contentId: "neon-odyssey", deviceFingerprint: "pro-replay-dev" });
    expect(authRes.status).toBe(200);
    const playbackToken = authRes.body.data.playbackToken;

    const firstUse = await request(app).get(`/api/v1/playback/verify?token=${encodeURIComponent(playbackToken)}`);
    expect(firstUse.status).toBe(200);
    expect(firstUse.body.data.verified).toBe(true);

    const replayUse = await request(app).get(`/api/v1/playback/verify?token=${encodeURIComponent(playbackToken)}`);
    expect(replayUse.status).toBe(403);
    expect(replayUse.body.error.code).toBe("TOKEN_REPLAY_DETECTED");
  });

  it("enforces concurrent device limits on Free plan (max 1)", async () => {
    const freeToken = await login("viewer.free@streamsphere.io", "Viewer@123!");
    const dev1 = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${freeToken}`)
      .send({ contentId: "skyline-echoes", deviceFingerprint: "limit-dev-A" });
    expect(dev1.status).toBe(200);

    const dev2 = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${freeToken}`)
      .send({ contentId: "velvet-nebula", deviceFingerprint: "limit-dev-B" });
    expect(dev2.status).toBe(429);
    expect(dev2.body.error.code).toBe("DEVICE_LIMIT_REACHED");
  });

  it("rejects invalid upload extension & deduplicates duplicate transcoding job", async () => {
    const opsToken = await login("ops@streamsphere.io", "Ops@123!");
    const bad = await request(app)
      .post("/api/v1/assets/upload")
      .set("Authorization", `Bearer ${opsToken}`)
      .send({ contentId: "neon-odyssey", filename: "bad.exe", mimeType: "application/octet-stream", fileSizeBytes: 5000 });
    expect(bad.status).toBe(422);

    const idemPayload = {
      contentId: "neon-odyssey",
      filename: "master_v2.mp4",
      mimeType: "video/mp4",
      fileSizeBytes: 5000000,
      idempotencyKey: "vitest-idem-job-101",
    };
    const first = await request(app).post("/api/v1/assets/upload").set("Authorization", `Bearer ${opsToken}`).send(idemPayload);
    expect(first.status).toBe(201);
    expect(first.body.data.idempotentReplay).toBe(false);

    const second = await request(app).post("/api/v1/assets/upload").set("Authorization", `Bearer ${opsToken}`).send(idemPayload);
    expect(second.status).toBe(200);
    expect(second.body.data.idempotentReplay).toBe(true);
  });

  it("syncs watch progress and deduplicates payment webhooks", async () => {
    const proToken = await login("viewer.pro@streamsphere.io", "Viewer@123!");
    const prog = await request(app)
      .post("/api/v1/playback/progress")
      .set("Authorization", `Bearer ${proToken}`)
      .send({ contentId: "neon-odyssey", positionSeconds: 4900, durationSeconds: 5400 });
    expect(prog.status).toBe(200);
    expect(prog.body.data.completed).toBe(true);

    const wh1 = await request(app)
      .post("/api/v1/subscriptions/webhooks/payment")
      .send({ eventId: "evt-vitest-001", eventType: "invoice.payment_succeeded", userId: "u-viewer-pro", planId: "premium" });
    expect(wh1.body.data.duplicate).toBe(false);

    const wh2 = await request(app)
      .post("/api/v1/subscriptions/webhooks/payment")
      .send({ eventId: "evt-vitest-001", eventType: "invoice.payment_succeeded", userId: "u-viewer-pro", planId: "premium" });
    expect(wh2.body.data.duplicate).toBe(true);
  });

  it("allows ADMIN full unrestricted access to watch & manage users", async () => {
    const adminToken = await login("admin@streamsphere.io", "Admin@123!");
    const play = await request(app)
      .post("/api/v1/playback/authorize")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ contentId: "crimson-protocol", deviceFingerprint: "admin-console" });
    expect(play.status).toBe(200);
    expect(play.body.data.entitlementReason).toBe("STAFF_ROLE_BYPASS");

    const users = await request(app).get("/api/v1/analytics/users").set("Authorization", `Bearer ${adminToken}`);
    expect(users.status).toBe(200);
    expect(users.body.data.length).toBe(7);
  });
});
