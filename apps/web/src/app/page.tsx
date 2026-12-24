"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Play,
  Search,
  Sparkles,
  ListVideo,
  CreditCard,
  User,
  ShieldCheck,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Clock,
  CheckCircle2,
  Tv,
  Flame,
  LayoutDashboard,
} from "lucide-react";
import {
  apiRequest,
  ContentItem,
  formatDuration,
  SubscriptionInfo,
  UserProfile,
} from "@/lib/api";
import PlayerModal from "@/components/PlayerModal";
import AdminConsole from "@/components/AdminConsole";
import AuthScreen from "@/components/AuthScreen";
import InteractiveDashboard from "@/components/InteractiveDashboard";

type ViewTab = "dashboard" | "home" | "catalog" | "playlists" | "subscriptions" | "account" | "admin";

export default function StreamSpherePage() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [view, setView] = useState<ViewTab>("dashboard");
  const [showAuthPage, setShowAuthPage] = useState(false);

  const [catalog, setCatalog] = useState<ContentItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [recommendations, setRecommendations] = useState<{ strategy: string; items: ContentItem[] }>({
    strategy: "",
    items: [],
  });
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [activeContent, setActiveContent] = useState<ContentItem | null>(null);

  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const isStaff = user ? ["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS", "SUBSCRIPTION_SUPPORT"].includes(user.role) : false;

  async function loadCatalog() {
    const res = await apiRequest<ContentItem[]>("/catalog?limit=50");
    if (res.ok && res.data) {
      setCatalog(res.data);
      setCategories(["All", ...(res.meta?.categories || [])]);
    }
  }

  async function loadPlans() {
    const res = await apiRequest<any[]>("/subscriptions/plans");
    if (res.ok && res.data) setPlans(res.data);
  }

  async function loadUserData(activeToken: string) {
    const [me, rec, pl, hist] = await Promise.all([
      apiRequest("/auth/me", {}, activeToken),
      apiRequest("/analytics/recommendations", {}, activeToken),
      apiRequest("/playlists", {}, activeToken),
      apiRequest("/playback/history", {}, activeToken),
    ]);
    if (me.ok && me.data) {
      setUser(me.data.user);
      setSubscription(me.data.subscription);
    } else if (me.status === 401) {
      localStorage.removeItem("ss_token");
      setToken(null);
      setUser(null);
      setShowAuthPage(true);
    }
    if (rec.ok && rec.data) setRecommendations(rec.data);
    if (pl.ok && pl.data) setPlaylists(pl.data);
    if (hist.ok && hist.data) setHistory(hist.data);
  }

  async function handleAuthSuccess(newToken: string, newUser: UserProfile, newSub: SubscriptionInfo) {
    setToken(newToken);
    setUser(newUser);
    setSubscription(newSub);
    localStorage.setItem("ss_token", newToken);
    setShowAuthPage(false);
    await loadUserData(newToken);
    if (newUser.role === "VIEWER" && view === "admin") {
      setView("dashboard");
    }
    setStatusBanner(`Signed in as ${newUser.fullName} (${newUser.role})`);
    setTimeout(() => setStatusBanner(null), 3500);
  }

  useEffect(() => {
    loadCatalog();
    loadPlans();
    const saved = typeof window !== "undefined" ? localStorage.getItem("ss_token") : null;
    if (saved) {
      setToken(saved);
      loadUserData(saved);
    } else {
      // Auto sign-in as Pro Viewer so dashboard is immediately interactive
      apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "viewer.pro@streamsphere.io", password: "Viewer@123!" }),
      }).then((res) => {
        if (res.ok && res.data) {
          handleAuthSuccess(res.data.accessToken, res.data.user, res.data.subscription);
        } else {
          setShowAuthPage(true);
        }
      });
    }
  }, []);

  const filteredCatalog = useMemo(() => {
    return catalog.filter((item) => {
      const catMatch = selectedCategory === "All" || item.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const searchMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.synopsis.toLowerCase().includes(q) ||
        item.genres.some((g) => g.toLowerCase().includes(q));
      return catMatch && searchMatch;
    });
  }, [catalog, selectedCategory, searchQuery]);

  function canAccessPlan(requiredPlanId: string): boolean {
    if (!user) return requiredPlanId === "free";
    if (["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS"].includes(user.role)) return true;
    if (requiredPlanId === "free") return true;
    if (!subscription || subscription.status !== "ACTIVE") return false;
    const rankMap: Record<string, number> = { free: 0, standard: 1, premium: 2, enterprise: 3 };
    return (rankMap[subscription.plan_id] ?? 0) >= (rankMap[requiredPlanId] ?? 1);
  }

  async function handleCreatePlaylist(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !newPlaylistName.trim()) return;
    const res = await apiRequest("/playlists", { method: "POST", body: JSON.stringify({ name: newPlaylistName }) }, token);
    if (res.ok) {
      setNewPlaylistName("");
      loadUserData(token);
      setStatusBanner("Playlist created!");
      setTimeout(() => setStatusBanner(null), 2500);
    }
  }

  async function handleDeletePlaylist(id: string) {
    if (!token) return;
    await apiRequest(`/playlists/${id}`, { method: "DELETE" }, token);
    loadUserData(token);
  }

  async function handleSubscribe(planId: string) {
    if (!token) {
      setShowAuthPage(true);
      return;
    }
    const res = await apiRequest("/subscriptions/subscribe", { method: "POST", body: JSON.stringify({ planId }) }, token);
    if (res.ok) {
      await loadUserData(token);
      setStatusBanner(`Plan updated to ${planId.toUpperCase()}!`);
      setTimeout(() => setStatusBanner(null), 3000);
    }
  }

  function handleLogout() {
    localStorage.removeItem("ss_token");
    setToken(null);
    setUser(null);
    setSubscription(null);
    setPlaylists([]);
    setHistory([]);
    setView("dashboard");
    setShowAuthPage(true);
  }

  // Show full-page Login / Sign Up screen when requested or unauthenticated
  if (showAuthPage) {
    return (
      <AuthScreen
        onSuccess={handleAuthSuccess}
        onCancel={user ? () => setShowAuthPage(false) : undefined}
      />
    );
  }

  const hero = catalog[0];

  function renderCard(item: ContentItem) {
    const unlocked = canAccessPlan(item.requiredPlanId);
    return (
      <div
        key={item.id}
        onClick={() => setActiveContent(item)}
        className="content-card cursor-pointer flex flex-col justify-between group"
      >
        <div
          className="relative h-48 overflow-hidden flex items-end p-4"
          style={{
            background: `linear-gradient(135deg, ${item.accentColor || "#a855f7"}77 0%, ${item.secondaryColor || "#ff2a6d"}66 55%, #0ea5e955 100%)`,
          }}
        >
          <img
            src={item.thumbnailUrl}
            alt={item.title}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
            className="absolute inset-0 w-full h-full object-cover opacity-95 group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/20 to-transparent" />
          <div className="absolute top-3 left-3 flex gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-white/85 text-purple-900 shadow-sm backdrop-blur-md">
              {item.category}
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase backdrop-blur-md flex items-center gap-1 shadow-sm ${
                unlocked
                  ? "bg-sky-100/90 text-sky-900"
                  : "bg-rose-600/90 text-white"
              }`}
            >
              {!unlocked && <Lock className="w-3 h-3" />} {item.requiredPlanId}
            </span>
          </div>
          <div className="relative z-10 w-full flex items-end justify-between">
            <div>
              <h3 className="text-xl font-extrabold text-white drop-shadow">{item.title}</h3>
              <p className="text-sm text-sky-100 font-medium">
                {item.releaseYear} • {formatDuration(item.durationSeconds)} • ★ {item.ratingAvg}
              </p>
            </div>
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-purple-600 via-rose-500 to-sky-500 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
              <Play className="w-5 h-5 fill-white text-white ml-0.5" />
            </div>
          </div>
        </div>
        <div className="p-4">
          <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed font-medium">
            {item.reason || item.synopsis}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Crisp Single-Row Responsive Navbar (tuned for 1920x1080 and laptops) */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/75 border-b border-purple-200/80 shadow-sm">
        <div className="max-w-[1840px] mx-auto px-5 xl:px-8 h-20 flex items-center justify-between gap-4 overflow-x-auto">
          {/* Brand */}
          <div className="flex items-center gap-3 cursor-pointer shrink-0" onClick={() => setView("dashboard")}>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-600 via-rose-500 to-sky-500 flex items-center justify-center shadow-md shadow-purple-500/25">
              <Tv className="w-6 h-6 text-white" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-2xl font-black tracking-tight neon-text leading-none">StreamSphere</h1>
              <p className="text-[11px] font-bold text-sky-700 tracking-widest uppercase">OTT • Entitlements • AI</p>
            </div>
          </div>

          {/* Center Bubble Navigation — stays cleanly on 1 row */}
          <nav className="flex items-center gap-2 shrink-0">
            <button onClick={() => setView("dashboard")} className={`bubble-btn ${view === "dashboard" ? "bubble-btn-primary" : ""}`}>
              <LayoutDashboard className="w-4 h-4" /> Dashboard
            </button>
            <button onClick={() => setView("home")} className={`bubble-btn ${view === "home" ? "bubble-btn-primary" : ""}`}>
              <Flame className="w-4 h-4" /> Home
            </button>
            <button onClick={() => setView("catalog")} className={`bubble-btn ${view === "catalog" ? "bubble-btn-primary" : ""}`}>
              <Search className="w-4 h-4" /> Browse
            </button>
            <button onClick={() => setView("playlists")} className={`bubble-btn ${view === "playlists" ? "bubble-btn-primary" : ""}`}>
              <ListVideo className="w-4 h-4" /> Playlists
            </button>
            <button onClick={() => setView("subscriptions")} className={`bubble-btn ${view === "subscriptions" ? "bubble-btn-primary" : ""}`}>
              <CreditCard className="w-4 h-4" /> Plans
            </button>
            <button onClick={() => setView("account")} className={`bubble-btn ${view === "account" ? "bubble-btn-primary" : ""}`}>
              <User className="w-4 h-4" /> Account
            </button>
            {isStaff && (
              <button onClick={() => setView("admin")} className={`bubble-btn ${view === "admin" ? "bubble-btn-primary" : "bubble-btn-purple"}`}>
                <ShieldCheck className="w-4 h-4" /> Staff Console
              </button>
            )}
          </nav>

          {/* Right Auth / Role Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button onClick={() => setShowAuthPage(true)} className="bubble-btn bubble-btn-sky">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-extrabold">{user.role}</span>
                <span className="hidden lg:inline text-sky-700 font-semibold">| Switch</span>
              </button>
            ) : (
              <button onClick={() => setShowAuthPage(true)} className="bubble-btn bubble-btn-primary">
                Sign In / Sign Up
              </button>
            )}
          </div>
        </div>
      </header>

      {statusBanner && (
        <div className="max-w-[1840px] w-full mx-auto px-5 xl:px-8 pt-4">
          <div className="p-3 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-center font-bold text-base shadow-sm">
            {statusBanner}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1840px] w-full mx-auto px-5 xl:px-8 py-7 space-y-9">
        {/* INTERACTIVE DASHBOARD */}
        {view === "dashboard" && user && token && (
          <InteractiveDashboard
            user={user}
            token={token}
            subscription={subscription}
            catalog={catalog}
            playlists={playlists}
            history={history}
            onPlay={(item) => setActiveContent(item)}
            onNavigate={(tab) => setView(tab)}
          />
        )}

        {/* HOME / DISCOVERY */}
        {view === "home" && (
          <>
            {hero && (
              <section
                className="glass-panel relative overflow-hidden p-8 md:p-12 min-h-[380px] flex items-end border-2 border-purple-300/70"
                style={{
                  background: `linear-gradient(125deg, #2e1065 0%, #831843 52%, #075985 100%)`,
                }}
              >
                <img
                  src={hero.thumbnailUrl}
                  alt={hero.title}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                  className="absolute inset-0 w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/40 to-transparent" />
                <div className="relative z-10 max-w-3xl space-y-3.5">
                  <div className="flex flex-wrap gap-2.5">
                    <span className="px-4 py-1 rounded-full text-xs font-black bg-gradient-to-r from-purple-500 to-rose-500 text-white uppercase tracking-wider">
                      Featured Original
                    </span>
                    <span className="px-4 py-1 rounded-full text-xs font-bold bg-sky-400/30 border border-sky-200/70 text-white">
                      4K HDR • Spatial Audio
                    </span>
                  </div>
                  <h2 className="text-4xl md:text-5xl font-black text-white leading-tight drop-shadow-lg">
                    {hero.title}
                  </h2>
                  <p className="text-lg text-slate-100 leading-relaxed">{hero.synopsis}</p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button onClick={() => setActiveContent(hero)} className="bubble-btn bubble-btn-primary !px-7 !py-3.5 !text-base">
                      <Play className="w-5 h-5 fill-white" /> Stream Now
                    </button>
                    <button onClick={() => setView("catalog")} className="bubble-btn !px-7 !py-3.5 !text-base">
                      Explore All {catalog.length} Titles
                    </button>
                  </div>
                </div>
              </section>
            )}

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl md:text-3xl font-black flex items-center gap-2.5">
                  <Sparkles className="w-7 h-7 text-sky-600" />
                  <span className="neon-text">AI Picks For You</span>
                </h2>
                <span className="px-4 py-1.5 rounded-full bg-white/80 border border-purple-200 text-xs font-mono font-bold text-purple-700">
                  Engine: {recommendations.strategy || "personalized"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {(recommendations.items.length ? recommendations.items : catalog.slice(0, 8)).map((item) =>
                  renderCard(item)
                )}
              </div>
            </section>
          </>
        )}

        {/* CATALOG VIEW */}
        {view === "catalog" && (
          <section className="space-y-6">
            <div className="glass-panel p-5 flex flex-col xl:flex-row gap-4 items-center justify-between">
              <div className="relative w-full xl:w-96">
                <Search className="w-5 h-5 text-purple-600 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies, genres, sci-fi..."
                  className="glass-input !pl-12"
                />
              </div>
              <div className="flex flex-wrap gap-2 justify-center">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`bubble-btn !py-2 !px-4 ${selectedCategory === cat ? "bubble-btn-primary" : ""}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filteredCatalog.map((item) => renderCard(item))}
            </div>
          </section>
        )}

        {/* PLAYLISTS VIEW */}
        {view === "playlists" && (
          <section className="space-y-6">
            <div className="glass-panel p-6 flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div>
                <h2 className="text-3xl font-black neon-text">Your Playlists</h2>
                <p className="text-base text-slate-600">Organize your favorite streams & watch queues.</p>
              </div>
              <form onSubmit={handleCreatePlaylist} className="flex gap-2.5 w-full sm:w-auto">
                <input
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="New playlist name..."
                  className="glass-input sm:w-72"
                />
                <button type="submit" className="bubble-btn bubble-btn-primary">
                  <Plus className="w-4 h-4" /> Create
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {playlists.map((pl) => (
                <div key={pl.id} className="glass-panel p-6 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-xl font-extrabold text-slate-900">{pl.name}</h3>
                      <p className="text-sm text-slate-500">{pl.items?.length || 0} titles</p>
                    </div>
                    <button onClick={() => handleDeletePlaylist(pl.id)} className="bubble-btn bubble-btn-red !p-2">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(pl.items || []).map((it: any) => (
                      <div
                        key={it.id}
                        onClick={() => {
                          const found = catalog.find((c) => c.id === it.id);
                          if (found) setActiveContent(found);
                        }}
                        className="p-3 rounded-2xl bg-white/85 border border-purple-200 hover:border-sky-400 cursor-pointer flex items-center justify-between transition"
                      >
                        <div>
                          <div className="font-bold text-slate-900">{it.title}</div>
                          <div className="text-xs text-sky-700 font-semibold">{it.category} • {it.required_plan_id.toUpperCase()}</div>
                        </div>
                        <Play className="w-4 h-4 text-rose-500 fill-rose-500" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SUBSCRIPTIONS VIEW */}
        {view === "subscriptions" && (
          <section className="space-y-6">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="text-4xl font-black neon-text">Choose Your StreamSphere Plan</h2>
              <p className="text-lg text-slate-600 mt-2">
                Active Status:{" "}
                <span className={`font-bold ${subscription?.status === "ACTIVE" ? "text-emerald-700" : "text-rose-600"}`}>
                  {subscription ? `${subscription.plan_name} (${subscription.status})` : "No active plan"}
                </span>
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {plans.map((p) => {
                const isCurrent = subscription?.plan_id === p.id && subscription?.status === "ACTIVE";
                return (
                  <div
                    key={p.id}
                    className={`glass-panel p-8 flex flex-col justify-between border-2 ${
                      p.id === "premium" ? "border-rose-400 shadow-[0_12px_36px_rgba(255,42,109,0.18)]" : "border-purple-200"
                    }`}
                  >
                    <div>
                      <span className="px-4 py-1 rounded-full text-xs font-extrabold bg-sky-100 border border-sky-300 text-sky-800 uppercase">
                        {p.maxResolution} • {p.maxDevices} Devices
                      </span>
                      <h3 className="text-3xl font-black mt-4 text-slate-900">{p.name}</h3>
                      <p className="text-5xl font-black neon-text my-4">
                        ${(p.priceMonthlyCents / 100).toFixed(2)}
                        <span className="text-lg text-slate-500 font-normal">/mo</span>
                      </p>
                      <ul className="space-y-3 text-base text-slate-700 mt-4">
                        {(p.features || []).map((f: string) => (
                          <li key={f} className="flex items-center gap-2.5 font-medium">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button
                      onClick={() => handleSubscribe(p.id)}
                      className={`bubble-btn w-full mt-8 !py-3.5 ${
                        isCurrent ? "bubble-btn-sky" : "bubble-btn-primary"
                      }`}
                    >
                      {isCurrent ? "Current Active Plan" : `Switch to ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ACCOUNT & WATCH HISTORY */}
        {view === "account" && (
          <section className="space-y-6">
            <div className="glass-panel p-8 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-black neon-text">{user?.fullName || "Guest Viewer"}</h2>
                <p className="text-base text-slate-600 mt-1">
                  {user?.email} • Role: <strong className="text-purple-700">{user?.role}</strong> • Plan:{" "}
                  <strong className="text-sky-700">{subscription?.plan_name || "None"} ({subscription?.status})</strong>
                </p>
              </div>
              <div className="flex gap-2.5">
                <button onClick={() => setShowAuthPage(true)} className="bubble-btn bubble-btn-sky">
                  Switch Account
                </button>
                <button onClick={handleLogout} className="bubble-btn bubble-btn-red">
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </div>
            </div>

            <div className="glass-panel p-6 space-y-4">
              <h3 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
                <Clock className="w-6 h-6 text-purple-600" /> Watch Progress History
              </h3>
              {history.length === 0 ? (
                <p className="text-base text-slate-500">Start streaming any title to track watch progress here.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {history.map((h) => (
                    <div key={h.id} className="p-4 rounded-2xl bg-white/85 border border-purple-200 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900">{h.title}</span>
                        <span className="text-sky-700 font-extrabold">{Math.round(h.progress_pct)}%</span>
                      </div>
                      <div className="h-3 rounded-full bg-purple-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, h.progress_pct)}%`,
                            background: "linear-gradient(90deg, #9333ea, #ff2a6d, #0ea5e9)",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* STAFF COMMAND CENTER */}
        {view === "admin" && token && user && isStaff && (
          <AdminConsole token={token} role={user.role} catalog={catalog} onRefreshCatalog={loadCatalog} />
        )}
      </main>

      {activeContent && (
        <PlayerModal
          content={activeContent}
          token={token}
          playlists={playlists}
          onClose={() => setActiveContent(null)}
          onProgressSaved={() => token && loadUserData(token)}
          onNeedUpgrade={() => {
            setActiveContent(null);
            setView("subscriptions");
          }}
        />
      )}
    </div>
  );
}
