"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Film,
  Flame,
  ListVideo,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { apiRequest, ContentItem, formatDuration, SubscriptionInfo, UserProfile } from "@/lib/api";

interface InteractiveDashboardProps {
  user: UserProfile;
  token: string;
  subscription: SubscriptionInfo | null;
  catalog: ContentItem[];
  playlists: any[];
  history: any[];
  onPlay: (item: ContentItem) => void;
  onNavigate: (tab: "catalog" | "playlists" | "subscriptions" | "admin") => void;
}

export default function InteractiveDashboard({
  user,
  token,
  subscription,
  catalog,
  playlists,
  history,
  onPlay,
  onNavigate,
}: InteractiveDashboardProps) {
  const [overview, setOverview] = useState<any>(null);
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const isStaff = ["ADMIN", "MEDIA_OPS", "SUBSCRIPTION_SUPPORT"].includes(user.role);

  useEffect(() => {
    if (isStaff) {
      apiRequest("/analytics/overview", {}, token).then((res) => {
        if (res.ok && res.data) setOverview(res.data);
      });
    }
  }, [isStaff, token]);

  // Compute category breakdown from catalog
  const categoryStats = Object.values(
    catalog.reduce<Record<string, { category: string; count: number; views: number }>>((acc, item) => {
      if (!acc[item.category]) acc[item.category] = { category: item.category, count: 0, views: 0 };
      acc[item.category].count += 1;
      acc[item.category].views += item.viewsCount;
      return acc;
    }, {})
  ).sort((a, b) => b.views - a.views);

  const maxViews = Math.max(1, ...categoryStats.map((c) => c.views));
  const totalWatchMins = Math.round(
    history.reduce((sum, h) => sum + Number(h.position_seconds || 0), 0) / 60
  );
  const completedCount = history.filter((h) => h.completed).length;

  const kpis = isStaff && overview
    ? [
        { label: "Total Users", value: overview.totalUsers, icon: Users, grad: "from-purple-600 to-indigo-500", sub: `${overview.activeSubs} Active Subs` },
        { label: "Catalog Titles", value: overview.totalTitles, icon: Film, grad: "from-sky-500 to-cyan-400", sub: `${categoryStats.length} Categories` },
        { label: "Total Views", value: overview.totalViews.toLocaleString(), icon: TrendingUp, grad: "from-rose-500 to-pink-500", sub: "Across all streams" },
        { label: "Active Sessions", value: overview.activeSessions, icon: Activity, grad: "from-emerald-500 to-teal-400", sub: `${overview.failedJobs} Failed Jobs` },
      ]
    : [
        { label: "Minutes Watched", value: totalWatchMins, icon: Clock, grad: "from-purple-600 to-indigo-500", sub: `${completedCount} Completed` },
        { label: "Saved Playlists", value: playlists.length, icon: ListVideo, grad: "from-sky-500 to-cyan-400", sub: "Ready to stream" },
        { label: "Available Titles", value: catalog.length, icon: Film, grad: "from-rose-500 to-pink-500", sub: "4K HDR & Free Vault" },
        { label: "Active Plan", value: (subscription?.plan_name || "Free").split(" ")[0], icon: ShieldCheck, grad: "from-emerald-500 to-sky-500", sub: `${subscription?.max_devices || 1} Device Limit` },
      ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="glass-panel p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-gradient-to-br from-purple-400/25 via-rose-400/20 to-sky-400/25 blur-2xl pointer-events-none" />
        <div className="relative z-10 space-y-1">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-100 border border-purple-300 text-purple-800 text-xs font-extrabold uppercase">
            <Zap className="w-3.5 h-3.5" /> Interactive {isStaff ? "Command" : "Viewer"} Dashboard
          </div>
          <h2 className="text-3xl lg:text-4xl font-black text-slate-900">
            Welcome back, <span className="neon-text">{user.fullName.split(" ")[0]}</span>
          </h2>
          <p className="text-base text-slate-600">
            Role: <strong className="text-purple-700">{user.role}</strong> • Plan:{" "}
            <strong className="text-sky-700">{subscription?.plan_name || "Free Explorer"}</strong> ({subscription?.status || "ACTIVE"})
          </p>
        </div>
        <div className="relative z-10 flex flex-wrap gap-2.5">
          <button onClick={() => onNavigate("catalog")} className="bubble-btn bubble-btn-primary">
            <Flame className="w-4 h-4" /> Browse Catalog
          </button>
          <button onClick={() => onNavigate("playlists")} className="bubble-btn bubble-btn-sky">
            <ListVideo className="w-4 h-4" /> My Playlists
          </button>
          <button onClick={() => onNavigate("subscriptions")} className="bubble-btn bubble-btn-purple">
            <Sparkles className="w-4 h-4" /> Manage Plan
          </button>
          {isStaff && (
            <button onClick={() => onNavigate("admin")} className="bubble-btn bubble-btn-red">
              <ShieldCheck className="w-4 h-4" /> Staff Console
            </button>
          )}
        </div>
      </div>

      {/* KPI Bubble Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="glass-panel p-5 hover:-translate-y-1.5 transition-all duration-200 cursor-default group border-2 border-transparent hover:border-sky-400"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-slate-600">{k.label}</span>
              <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${k.grad} flex items-center justify-center shadow-md group-hover:scale-110 transition-transform`}>
                <k.icon className="w-5 h-5 text-white" />
              </div>
            </div>
            <div className="text-4xl font-black text-slate-900 tracking-tight">{k.value}</div>
            <div className="text-xs font-semibold text-sky-700 mt-1.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Interactive Chart + Continue Watching */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Category Views Interactive Bar Chart */}
        <div className="xl:col-span-7 glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-purple-600" /> Views by Category
            </h3>
            {hoveredCat && (
              <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-bold">
                {hoveredCat}
              </span>
            )}
          </div>
          <div className="space-y-3.5 pt-1">
            {categoryStats.map((cat) => {
              const pct = Math.max(10, Math.round((cat.views / maxViews) * 100));
              const isHover = hoveredCat === `${cat.category}: ${cat.views.toLocaleString()} views`;
              return (
                <div
                  key={cat.category}
                  onMouseEnter={() => setHoveredCat(`${cat.category}: ${cat.views.toLocaleString()} views`)}
                  onMouseLeave={() => setHoveredCat(null)}
                  className="cursor-pointer group"
                >
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="font-bold text-slate-800 group-hover:text-purple-700 transition">
                      {cat.category} <span className="font-normal text-slate-500">({cat.count} titles)</span>
                    </span>
                    <span className="font-bold text-sky-700">{cat.views.toLocaleString()}</span>
                  </div>
                  <div className="h-4 rounded-full bg-purple-100/90 overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        background: isHover
                          ? "linear-gradient(90deg, #ff2a6d, #9333ea, #0ea5e9)"
                          : "linear-gradient(90deg, #9333ea, #ec4899, #38bdf8)",
                        boxShadow: isHover ? "0 0 14px rgba(14,165,233,0.6)" : "none",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Continue Watching / Quick Stream */}
        <div className="xl:col-span-5 glass-panel p-6 space-y-4">
          <h3 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Play className="w-5 h-5 text-rose-500 fill-rose-500" />
            {history.length > 0 ? "Continue Watching" : "Quick Stream Picks"}
          </h3>
          <div className="space-y-3">
            {(history.length > 0 ? history.slice(0, 4) : catalog.slice(0, 4)).map((entry: any) => {
              const target = history.length > 0 ? catalog.find((c) => c.id === entry.content_id) : entry;
              const pct = history.length > 0 ? Math.round(entry.progress_pct) : null;
              return (
                <div
                  key={entry.id}
                  onClick={() => target && onPlay(target)}
                  className="p-3.5 rounded-2xl bg-white/85 border border-purple-200 hover:border-sky-400 hover:shadow-md cursor-pointer transition flex items-center justify-between gap-3 group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-900 truncate group-hover:text-purple-700">{entry.title}</div>
                    <div className="text-xs text-slate-500 font-semibold">
                      {entry.category} • {pct !== null ? `${pct}% watched` : formatDuration(entry.durationSeconds)}
                    </div>
                    {pct !== null && (
                      <div className="h-2 rounded-full bg-purple-100 mt-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            background: "linear-gradient(90deg, #9333ea, #ff2a6d, #0ea5e9)",
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-600 via-rose-500 to-sky-500 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform shadow">
                    <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
