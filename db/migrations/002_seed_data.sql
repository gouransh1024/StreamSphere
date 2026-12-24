-- =====================================================================
-- StreamSphere Seed Data Reference
-- Migration: 002_seed_data.sql (PostgreSQL reference; API auto-seeds on boot)
-- =====================================================================

INSERT INTO subscription_plans (id, name, price_monthly_cents, max_devices, max_resolution, tier_rank, features_json)
VALUES
  ('free', 'Free Explorer', 0, 1, '720p', 0, '["Ad-supported Free Catalog", "1 Active Device", "720p HD Playback", "Personal Playlists"]'::jsonb),
  ('standard', 'Standard Neon', 999, 2, '1080p', 1, '["Full Standard Library", "2 Concurrent Devices", "1080p Full HD", "Progress Sync Across Devices"]'::jsonb),
  ('premium', 'Premium Ultra', 1799, 4, '4K HDR', 2, '["All Movies & Originals", "4 Concurrent Devices", "4K HDR Adaptive Streaming", "AI Personalized Picks", "Priority Support"]'::jsonb),
  ('enterprise', 'Enterprise Admin', 0, 10, '4K HDR', 3, '["Unrestricted Admin & Ops Access", "10 Concurrent Devices", "4K HDR Master Streams", "Incident Simulator Access"]'::jsonb)
ON CONFLICT (id) DO NOTHING;
