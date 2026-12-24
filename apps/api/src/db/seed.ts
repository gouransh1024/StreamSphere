import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { execute, queryOne } from "./index";

export const DEMO_CONTENT_IDS = [
  "neon-odyssey",
  "crimson-protocol",
  "skyline-echoes",
  "quantum-drift",
  "cyber-ronin",
  "velvet-nebula",
  "zero-gravity-dj",
  "phantom-firewall",
  "orbital-pulse",
  "aurora-archive",
  "midnight-circuit",
  "solar-syndicate",
];

export async function seedDatabase(): Promise<void> {
  const existing = queryOne("SELECT COUNT(*) AS cnt FROM subscription_plans");
  if (existing && Number(existing.cnt) > 0) {
    return;
  }

  const now = new Date().toISOString();
  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();

  // 1. Plans
  const plans = [
    ["free", "Free Explorer", 0, 1, "720p", 0, ["Free Catalog Access", "1 Active Device", "720p HD Playback", "Personal Playlists"]],
    ["standard", "Standard Neon", 999, 2, "1080p", 1, ["Full Standard Library", "2 Concurrent Devices", "1080p Full HD", "Cross-Device Sync"]],
    ["premium", "Premium Ultra", 1799, 4, "4K HDR", 2, ["All Originals & 4K Vault", "4 Concurrent Devices", "4K HDR Adaptive Streams", "AI Picks & Early Access"]],
    ["enterprise", "Enterprise Admin", 0, 10, "4K HDR", 3, ["Unrestricted Admin & Ops", "10 Concurrent Devices", "Master Quality Streams", "Incident Simulator"]],
  ];
  for (const [id, name, cents, maxDev, res, rank, feats] of plans) {
    execute(
      `INSERT INTO subscription_plans (id, name, price_monthly_cents, max_devices, max_resolution, tier_rank, features_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, cents, maxDev, res, rank, JSON.stringify(feats), now]
    );
  }

  // 2. Users across all 5 roles + Free + Expired viewers
  const usersData = [
    { id: "u-admin", email: "admin@streamsphere.io", pass: "Admin@123!", name: "Nova Administrator", role: "ADMIN", plan: "enterprise", status: "ACTIVE", periodEnd: futureDate },
    { id: "u-editor", email: "editor@streamsphere.io", pass: "Editor@123!", name: "Aria Content Editor", role: "CONTENT_EDITOR", plan: "premium", status: "ACTIVE", periodEnd: futureDate },
    { id: "u-ops", email: "ops@streamsphere.io", pass: "Ops@123!", name: "Kael Media Ops", role: "MEDIA_OPS", plan: "premium", status: "ACTIVE", periodEnd: futureDate },
    { id: "u-support", email: "support@streamsphere.io", pass: "Support@123!", name: "Lyra Support Lead", role: "SUBSCRIPTION_SUPPORT", plan: "standard", status: "ACTIVE", periodEnd: futureDate },
    { id: "u-viewer-pro", email: "viewer.pro@streamsphere.io", pass: "Viewer@123!", name: "Zane Pro Viewer", role: "VIEWER", plan: "premium", status: "ACTIVE", periodEnd: futureDate },
    { id: "u-viewer-free", email: "viewer.free@streamsphere.io", pass: "Viewer@123!", name: "Maya Free Viewer", role: "VIEWER", plan: "free", status: "ACTIVE", periodEnd: futureDate },
    { id: "u-viewer-expired", email: "viewer.expired@streamsphere.io", pass: "Viewer@123!", name: "Leo Expired Sub", role: "VIEWER", plan: "premium", status: "EXPIRED", periodEnd: pastDate },
  ];

  for (const u of usersData) {
    const hash = await bcrypt.hash(u.pass, 10);
    execute(
      `INSERT INTO users (id, email, password_hash, full_name, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      [u.id, u.email, hash, u.name, u.role, now, now]
    );
    execute(
      `INSERT INTO subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [uuidv4(), u.id, u.plan, u.status, now, u.periodEnd, now, now]
    );
  }

  // 3. Content Catalog (12 rich titles with public sample mp4 video streams for instant live playback)
  const sampleVideos = [
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
  ];

  const catalog = [
    { id: "neon-odyssey", title: "Neon Odyssey", cat: "Sci-Fi", genres: ["Cyberpunk", "Adventure", "4K Original"], year: 2026, dur: 5400, rating: "PG-13", plan: "premium", views: 48200, stars: 4.9, c1: "#a855f7", c2: "#38bdf8", syn: "A rogue signal architect journeys across orbital megacities to unlock a lost quantum broadcast before the sky grid collapses." },
    { id: "crimson-protocol", title: "Crimson Protocol", cat: "Thriller", genres: ["Action", "Spy", "Cyber"], year: 2026, dur: 4920, rating: "R", plan: "premium", views: 39150, stars: 4.8, c1: "#ff2a6d", c2: "#7c3aed", syn: "When a global streaming cipher leaks live on air, two incident engineers race to contain a rogue replay attack in under sixty minutes." },
    { id: "skyline-echoes", title: "Skyline Echoes", cat: "Drama", genres: ["Urban", "Music", "Feel-Good"], year: 2025, dur: 4200, rating: "PG", plan: "free", views: 54600, stars: 4.7, c1: "#38bdf8", c2: "#a855f7", syn: "An underground rooftop composer turns city noise into a luminous symphony heard across three continents." },
    { id: "quantum-drift", title: "Quantum Drift", cat: "Sci-Fi", genres: ["Space", "Action", "Time"], year: 2026, dur: 5700, rating: "PG-13", plan: "standard", views: 33400, stars: 4.8, c1: "#6366f1", c2: "#38bdf8", syn: "Twin pilots test a hyperspace courier ship that arrives four seconds before every command is transmitted." },
    { id: "cyber-ronin", title: "Cyber Ronin", cat: "Anime", genres: ["Action", "Cyberpunk", "Blade"], year: 2026, dur: 3900, rating: "TV-MA", plan: "premium", views: 61800, stars: 4.9, c1: "#ff2a6d", c2: "#38bdf8", syn: "In a rain-soaked neon district, a wandering guardian defends independent creators from ruthless syndicate takeovers." },
    { id: "velvet-nebula", title: "Velvet Nebula", cat: "Documentary", genres: ["Space", "Science", "Visual"], year: 2025, dur: 3100, rating: "G", plan: "free", views: 27900, stars: 4.6, c1: "#7c3aed", c2: "#ff2a6d", syn: "An ultra-HD voyage through newly imaged stellar nurseries, narrated with crisp spatial audio and astronomer insights." },
    { id: "zero-gravity-dj", title: "Zero Gravity Live", cat: "Music", genres: ["Concert", "Electronic", "Live"], year: 2026, dur: 3600, rating: "PG", plan: "free", views: 44100, stars: 4.8, c1: "#38bdf8", c2: "#ff2a6d", syn: "A full-length holographic electronic festival recorded live inside a glass dome above Tokyo Bay." },
    { id: "phantom-firewall", title: "Phantom Firewall", cat: "Thriller", genres: ["Security", "Mystery", "Tech"], year: 2026, dur: 4650, rating: "PG-13", plan: "standard", views: 21500, stars: 4.5, c1: "#ef4444", c2: "#a855f7", syn: "Inside a high-stakes security operations center, a young analyst discovers the breach is coming from tomorrow's logs." },
    { id: "orbital-pulse", title: "Orbital Pulse", cat: "Sci-Fi", genres: ["Survival", "Space", "Drama"], year: 2025, dur: 5100, rating: "PG-13", plan: "standard", views: 29800, stars: 4.7, c1: "#0ea5e9", c2: "#7c3aed", syn: "A rescue team aboard a solar relay station must restore communications before an eclipse cuts off Earth." },
    { id: "aurora-archive", title: "Aurora Archive", cat: "Documentary", genres: ["History", "Tech", "Culture"], year: 2024, dur: 2940, rating: "G", plan: "free", views: 19300, stars: 4.4, c1: "#a855f7", c2: "#38bdf8", syn: "How archivists preserve iconic cinema reels and live broadcasts inside an Arctic vault." },
    { id: "midnight-circuit", title: "Midnight Circuit", cat: "Action", genres: ["Racing", "Neon", "Adrenaline"], year: 2026, dur: 4800, rating: "PG-13", plan: "premium", views: 37600, stars: 4.8, c1: "#ff2a6d", c2: "#0ea5e9", syn: "Electric street racers compete in an underground midnight grand prix powered by live drone telemetry." },
    { id: "solar-syndicate", title: "Solar Syndicate", cat: "Drama", genres: ["Strategy", "Mystery", "Original"], year: 2025, dur: 4440, rating: "TV-14", plan: "standard", views: 24700, stars: 4.6, c1: "#9333ea", c2: "#ef4444", syn: "Four founders negotiate the fate of the world's largest clean-energy media network during one sleepless summit." },
  ];

  catalog.forEach((c, idx) => {
    const assetId = `asset-${c.id}`;
    execute(
      `INSERT INTO contents (id, title, slug, synopsis, category, genres_json, release_year, duration_seconds, maturity_rating, required_plan_id, status, thumbnail_url, banner_url, video_url, accent_color, secondary_color, views_count, rating_avg, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', ?, ?, ?, ?, ?, ?, ?, 'u-editor', ?, ?)`,
      [
        c.id,
        c.title,
        c.id,
        c.syn,
        c.cat,
        JSON.stringify(c.genres),
        c.year,
        c.dur,
        c.rating,
        c.plan,
        `http://localhost:8000/thumbnails/${c.id}.png`,
        `http://localhost:8000/thumbnails/${c.id}.png`,
        sampleVideos[idx % sampleVideos.length],
        c.c1,
        c.c2,
        c.views,
        c.stars,
        now,
        now,
      ]
    );

    execute(
      `INSERT INTO media_assets (id, content_id, source_filename, storage_key, mime_type, file_size_bytes, duration_seconds, resolution, codec, checksum_sha256, validation_status, created_at)
       VALUES (?, ?, ?, ?, 'video/mp4', ?, ?, '3840x2160', 'h264/hevc', ?, 'VALID', ?)`,
      [assetId, c.id, `${c.id}_master.mp4`, `uploads/${c.id}_master.mp4`, 850_000_000 + idx * 45_000_000, c.dur, `sha256-${c.id}`, now]
    );

    for (const [profile, bitrate] of [["480p", 1200], ["720p", 2800], ["1080p", 5500], ["2160p", 14000]] as const) {
      execute(
        `INSERT INTO renditions (id, asset_id, profile, bitrate_kbps, storage_key, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'READY', ?)`,
        [uuidv4(), assetId, profile, bitrate, `hls/${c.id}/${profile}.m3u8`, now]
      );
    }

    const jobStatus = idx === 11 ? "FAILED" : idx === 10 ? "RUNNING" : "COMPLETED";
    execute(
      `INSERT INTO transcoding_jobs (id, asset_id, idempotency_key, job_type, status, attempts, max_attempts, progress_pct, error_message, output_metadata_json, created_at, updated_at)
       VALUES (?, ?, ?, 'TRANSCODE_AND_THUMBNAIL', ?, ?, 3, ?, ?, ?, ?, ?)`,
      [
        `job-${c.id}`,
        assetId,
        `seed-job-${c.id}`,
        jobStatus,
        jobStatus === "FAILED" ? 2 : 1,
        jobStatus === "COMPLETED" ? 100 : jobStatus === "RUNNING" ? 64 : 38,
        jobStatus === "FAILED" ? "Simulated keyframe drift at 00:14:22 — retry safe." : null,
        JSON.stringify({ renditions: 4, thumbnailGenerated: true }),
        now,
        now,
      ]
    );
  });

  // 4. Watch Progress for Pro Viewer & Admin
  const progressRows = [
    ["u-viewer-pro", "neon-odyssey", 2800, 5400, 51.8, 0],
    ["u-viewer-pro", "cyber-ronin", 3900, 3900, 100.0, 1],
    ["u-viewer-pro", "quantum-drift", 1900, 5700, 33.3, 0],
    ["u-admin", "crimson-protocol", 3600, 4920, 73.2, 0],
  ];
  for (const [uid, cid, pos, dur, pct, comp] of progressRows) {
    execute(
      `INSERT INTO watch_progress (id, user_id, content_id, position_seconds, duration_seconds, progress_pct, completed, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuidv4(), uid, cid, pos, dur, pct, comp, now]
    );
  }

  // 5. Playlists
  execute(
    `INSERT INTO playlists (id, user_id, name, description, is_public, created_at, updated_at)
     VALUES ('pl-neon-favs', 'u-viewer-pro', 'Late Night Neon Picks', 'Curated sci-fi and synthwave originals', 1, ?, ?)`,
    [now, now]
  );
  for (const [cid, pos] of [["neon-odyssey", 0], ["cyber-ronin", 1], ["midnight-circuit", 2]] as const) {
    execute(
      `INSERT INTO playlist_items (id, playlist_id, content_id, position, added_at)
       VALUES (?, 'pl-neon-favs', ?, ?, ?)`,
      [uuidv4(), cid, pos, now]
    );
  }

  execute(
    `INSERT INTO playlists (id, user_id, name, description, is_public, created_at, updated_at)
     VALUES ('pl-free-queue', 'u-viewer-free', 'Weekend Free Queue', 'Top free documentaries and concerts', 0, ?, ?)`,
    [now, now]
  );
  for (const [cid, pos] of [["skyline-echoes", 0], ["velvet-nebula", 1], ["zero-gravity-dj", 2]] as const) {
    execute(
      `INSERT INTO playlist_items (id, playlist_id, content_id, position, added_at)
       VALUES (?, 'pl-free-queue', ?, ?, ?)`,
      [uuidv4(), cid, pos, now]
    );
  }

  // 6. Incident Simulator Flags (Assessment 15)
  const flags = [
    ["failed_transcoding", 0, "Force new transcoding jobs to fail with recoverable worker error"],
    ["playback_interruption", 0, "Inject simulated heartbeat dropout error during playback"],
    ["entitlement_mismatch", 0, "Force strict secondary entitlement check warning"],
    ["high_api_latency", 0, "Add 450ms artificial latency to simulate CDN/API saturation"],
    ["storage_outage", 0, "Simulate object storage outage on upload & signed manifest delivery"],
  ];
  for (const [key, enabled, desc] of flags) {
    execute(
      `INSERT INTO incident_flags (key, enabled, description, updated_at) VALUES (?, ?, ?, ?)`,
      [key, enabled, desc, now]
    );
  }

  // 7. Sample Email Outbox & Audit Log
  execute(
    `INSERT INTO email_outbox (id, recipient_email, subject, body, status, created_at)
     VALUES (?, 'viewer.pro@streamsphere.io', 'Welcome to StreamSphere Premium Ultra', 'Your 4K HDR subscription with 4 concurrent devices is now active.', 'SENT_SANDBOX', ?)`,
    [uuidv4(), now]
  );
  execute(
    `INSERT INTO audit_logs (id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
     VALUES (?, 'u-admin', 'ADMIN', 'SYSTEM_SEED_COMPLETED', 'database', 'streamsphere', ?, ?)`,
    [uuidv4(), JSON.stringify({ users: usersData.length, catalog: catalog.length }), now]
  );
}
