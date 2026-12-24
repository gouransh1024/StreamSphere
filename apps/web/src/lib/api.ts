export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export type UserRole = "ADMIN" | "CONTENT_EDITOR" | "MEDIA_OPS" | "SUBSCRIPTION_SUPPORT" | "VIEWER";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface SubscriptionInfo {
  plan_id: string;
  plan_name: string;
  status: string;
  max_devices: number;
  max_resolution: string;
  tier_rank: number;
  current_period_end: string;
}

export interface ContentItem {
  id: string;
  title: string;
  synopsis: string;
  category: string;
  genres: string[];
  releaseYear: number;
  durationSeconds: number;
  maturityRating: string;
  requiredPlanId: string;
  status: string;
  thumbnailUrl?: string;
  videoUrl?: string;
  accentColor?: string;
  secondaryColor?: string;
  viewsCount: number;
  ratingAvg: number;
  reason?: string;
  score?: number;
}

export const DEMO_ACCOUNTS: Array<{
  label: string;
  email: string;
  password: string;
  role: UserRole;
  badge: string;
  color: string;
}> = [
  { label: "Admin (All Access)", email: "admin@streamsphere.io", password: "Admin@123!", role: "ADMIN", badge: "ADMIN", color: "from-purple-500 via-pink-500 to-sky-400" },
  { label: "Content Editor", email: "editor@streamsphere.io", password: "Editor@123!", role: "CONTENT_EDITOR", badge: "EDITOR", color: "from-purple-500 to-indigo-500" },
  { label: "Media Ops Engineer", email: "ops@streamsphere.io", password: "Ops@123!", role: "MEDIA_OPS", badge: "OPS", color: "from-sky-400 to-blue-600" },
  { label: "Subscription Support", email: "support@streamsphere.io", password: "Support@123!", role: "SUBSCRIPTION_SUPPORT", badge: "SUPPORT", color: "from-emerald-400 to-sky-500" },
  { label: "Viewer (Premium)", email: "viewer.pro@streamsphere.io", password: "Viewer@123!", role: "VIEWER", badge: "PRO VIEWER", color: "from-pink-500 to-purple-500" },
  { label: "Viewer (Free Plan)", email: "viewer.free@streamsphere.io", password: "Viewer@123!", role: "VIEWER", badge: "FREE VIEWER", color: "from-sky-500 to-cyan-400" },
  { label: "Viewer (Expired Sub)", email: "viewer.expired@streamsphere.io", password: "Viewer@123!", role: "VIEWER", badge: "EXPIRED", color: "from-rose-600 to-red-500" },
];

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<{ ok: boolean; status: number; data?: T; meta?: any; error?: { code: string; message: string } }> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
    const json = await res.json();
    return { ok: res.ok, status: res.status, data: json.data, meta: json.meta, error: json.error };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: { code: "NETWORK_ERROR", message: err?.message || "Unable to connect to StreamSphere API." },
    };
  }
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
