export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "StreamSphere Core API",
    version: "1.0.0",
    description:
      "REST API for StreamSphere OTT Platform: RBAC auth, catalog, media uploads, transcoding jobs, signed playback authorization with replay protection, concurrent device limits, watch progress, playlists, subscriptions, analytics, and incident simulation.",
  },
  servers: [{ url: "http://localhost:4000/api/v1", description: "Local Development API" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  paths: {
    "/auth/login": { post: { tags: ["Auth"], summary: "Login & issue JWT access + refresh token", responses: { "200": { description: "Authenticated" } } } },
    "/auth/register": { post: { tags: ["Auth"], summary: "Register new viewer account", responses: { "201": { description: "Created" } } } },
    "/auth/refresh": { post: { tags: ["Auth"], summary: "Rotate refresh token", responses: { "200": { description: "Tokens rotated" } } } },
    "/auth/me": { get: { tags: ["Auth"], summary: "Get current user & active subscription", security: [{ bearerAuth: [] }], responses: { "200": { description: "Profile returned" } } } },
    "/catalog": {
      get: { tags: ["Catalog"], summary: "Browse, search, filter, and paginate catalog", responses: { "200": { description: "List of content" } } },
      post: { tags: ["Catalog"], summary: "Create new content metadata (ADMIN/CONTENT_EDITOR)", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/catalog/{id}": { get: { tags: ["Catalog"], summary: "Get content detail, renditions, and progress", responses: { "200": { description: "Content detail" } } } },
    "/assets/upload": { post: { tags: ["Media & Jobs"], summary: "Validate upload & trigger idempotent transcoding job", security: [{ bearerAuth: [] }], responses: { "201": { description: "Asset & job created" } } } },
    "/assets/jobs": { get: { tags: ["Media & Jobs"], summary: "List transcoding jobs (ADMIN/MEDIA_OPS/EDITOR)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Jobs list" } } } },
    "/assets/jobs/{id}/retry": { post: { tags: ["Media & Jobs"], summary: "Retry failed transcoding job (ADMIN/MEDIA_OPS)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Job retried" } } } },
    "/playback/authorize": { post: { tags: ["Playback"], summary: "Check entitlement, device limit & issue signed single-use token", security: [{ bearerAuth: [] }], responses: { "200": { description: "Signed URL issued" }, "403": { description: "Expired or unauthorized" }, "429": { description: "Device limit reached" } } } },
    "/playback/verify": { get: { tags: ["Playback"], summary: "Verify HMAC playback token, anti-replay jti, and live subscription", responses: { "200": { description: "Verified" }, "403": { description: "Replay or expired" } } } },
    "/playback/progress": { post: { tags: ["Playback"], summary: "Sync watch progress", security: [{ bearerAuth: [] }], responses: { "200": { description: "Progress saved" } } } },
    "/playback/history": { get: { tags: ["Playback"], summary: "Get user watch history", security: [{ bearerAuth: [] }], responses: { "200": { description: "History returned" } } } },
    "/playlists": {
      get: { tags: ["Playlists"], summary: "List user playlists", security: [{ bearerAuth: [] }], responses: { "200": { description: "Playlists returned" } } },
      post: { tags: ["Playlists"], summary: "Create playlist", security: [{ bearerAuth: [] }], responses: { "201": { description: "Created" } } },
    },
    "/subscriptions/plans": { get: { tags: ["Subscriptions"], summary: "List available plans", responses: { "200": { description: "Plans" } } } },
    "/subscriptions/subscribe": { post: { tags: ["Subscriptions"], summary: "Subscribe or change plan", security: [{ bearerAuth: [] }], responses: { "200": { description: "Updated" } } } },
    "/subscriptions/webhooks/payment": { post: { tags: ["Subscriptions"], summary: "Idempotent payment webhook sandbox", responses: { "200": { description: "Processed or deduplicated" } } } },
    "/analytics/recommendations": { get: { tags: ["Analytics"], summary: "Personalized picks from FastAPI service", security: [{ bearerAuth: [] }], responses: { "200": { description: "Ranked items" } } } },
    "/analytics/overview": { get: { tags: ["Analytics"], summary: "Platform KPI overview (ADMIN/OPS/SUPPORT)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Metrics" } } } },
    "/incidents": { get: { tags: ["Incidents"], summary: "List incident simulator flags (ADMIN/OPS)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Flags" } } } },
  },
};
