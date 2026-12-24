"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Film,
  RefreshCw,
  Shield,
  Upload,
  Users,
  CreditCard,
} from "lucide-react";
import { apiRequest, UserRole } from "@/lib/api";

interface AdminConsoleProps {
  token: string;
  role: UserRole;
  catalog: any[];
  onRefreshCatalog: () => void;
}

export default function AdminConsole({ token, role, catalog, onRefreshCatalog }: AdminConsoleProps) {
  const canOverview = ["ADMIN", "MEDIA_OPS", "SUBSCRIPTION_SUPPORT"].includes(role);
  const canContent = ["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS"].includes(role);
  const canOps = ["ADMIN", "MEDIA_OPS"].includes(role);
  const canSupport = ["ADMIN", "SUBSCRIPTION_SUPPORT"].includes(role);
  const isAdmin = role === "ADMIN";

  const [tab, setTab] = useState<"overview" | "content" | "jobs" | "subs" | "incidents" | "users">(
    canOverview ? "overview" : canContent ? "content" : "jobs"
  );
  const [overview, setOverview] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);
  const [flags, setFlags] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Create content form
  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [category, setCategory] = useState("Sci-Fi");
  const [planId, setPlanId] = useState("standard");

  // Upload form
  const [uploadContentId, setUploadContentId] = useState(catalog[0]?.id || "neon-odyssey");
  const [filename, setFilename] = useState("director_cut_4k.mp4");

  async function loadAll() {
    if (canOverview) {
      const r = await apiRequest("/analytics/overview", {}, token);
      if (r.ok) setOverview(r.data);
    }
    if (canContent) {
      const j = await apiRequest("/assets/jobs", {}, token);
      if (j.ok) setJobs(j.data || []);
    }
    if (canSupport) {
      const s = await apiRequest("/subscriptions/admin/all", {}, token);
      if (s.ok) setSubs(s.data || []);
    }
    if (canOps) {
      const f = await apiRequest("/incidents", {}, token);
      if (f.ok) setFlags(f.data || []);
    }
    if (isAdmin) {
      const u = await apiRequest("/analytics/users", {}, token);
      if (u.ok) setUsers(u.data || []);
      const l = await apiRequest("/analytics/audit-logs", {}, token);
      if (l.ok) setLogs(l.data || []);
    }
  }

  useEffect(() => {
    loadAll();
  }, [role, token]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function handleCreateContent(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiRequest(
      "/catalog",
      {
        method: "POST",
        body: JSON.stringify({
          title,
          synopsis,
          category,
          requiredPlanId: planId,
          genres: [category, "Original"],
          status: "PUBLISHED",
        }),
      },
      token
    );
    if (res.ok) {
      notify(`Published '${title}' with AI neon thumbnail!`);
      setTitle("");
      setSynopsis("");
      onRefreshCatalog();
      loadAll();
    } else {
      notify(res.error?.message || "Failed to create content.");
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    const res = await apiRequest(
      "/assets/upload",
      {
        method: "POST",
        body: JSON.stringify({
          contentId: uploadContentId,
          filename,
          mimeType: "video/mp4",
          fileSizeBytes: 245000000,
          idempotencyKey: `ui-upload-${uploadContentId}-${Date.now()}`,
        }),
      },
      token
    );
    if (res.ok) {
      notify(`Upload processed! Job status: ${res.data.job.status}`);
      loadAll();
    } else {
      notify(`Upload blocked: ${res.error?.message}`);
    }
  }

  async function retryJob(id: string) {
    const res = await apiRequest(`/assets/jobs/${id}/retry`, { method: "POST" }, token);
    if (res.ok) {
      notify("Job retried and COMPLETED safely!");
      loadAll();
    }
  }

  async function toggleFlag(key: string, current: number) {
    const res = await apiRequest(`/incidents/${key}`, { method: "PATCH", body: JSON.stringify({ enabled: !current }) }, token);
    if (res.ok) {
      notify(`Incident flag '${key}' ${!current ? "ACTIVATED" : "CLEARED"}.`);
      loadAll();
    }
  }

  async function overrideSub(userId: string, plan: string, status: string) {
    const res = await apiRequest(
      "/subscriptions/admin/override",
      { method: "POST", body: JSON.stringify({ userId, planId: plan, status }) },
      token
    );
    if (res.ok) {
      notify(`Updated subscription -> ${plan.toUpperCase()} / ${status}`);
      loadAll();
    }
  }

  async function updateUserRole(userId: string, newRole: string) {
    const res = await apiRequest(
      `/analytics/users/${userId}/role`,
      { method: "PATCH", body: JSON.stringify({ role: newRole }) },
      token
    );
    if (res.ok) {
      notify(`Role updated to ${newRole}`);
      loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-extrabold neon-text">Staff Command Center</h2>
          <p className="text-base text-slate-600 mt-1">
            Active Role: <span className="font-bold text-purple-700">{role}</span> — Showing only modules authorized for your role.
          </p>
        </div>
        <button onClick={loadAll} className="bubble-btn bubble-btn-sky">
          <RefreshCw className="w-5 h-5" /> Refresh Data
        </button>
      </div>

      {toast && (
        <div className="p-4 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-800 text-base font-bold">
          {toast}
        </div>
      )}

      {/* Sub-navigation bubbles */}
      <div className="flex flex-wrap gap-3">
        {canOverview && (
          <button onClick={() => setTab("overview")} className={`bubble-btn ${tab === "overview" ? "bubble-btn-primary" : ""}`}>
            <BarChart3 className="w-5 h-5" /> Overview
          </button>
        )}
        {canContent && (
          <button onClick={() => setTab("content")} className={`bubble-btn ${tab === "content" ? "bubble-btn-primary" : ""}`}>
            <Film className="w-5 h-5" /> Catalog & Upload
          </button>
        )}
        {canContent && (
          <button onClick={() => setTab("jobs")} className={`bubble-btn ${tab === "jobs" ? "bubble-btn-primary" : ""}`}>
            <Activity className="w-5 h-5" /> Transcoding Jobs
          </button>
        )}
        {canSupport && (
          <button onClick={() => setTab("subs")} className={`bubble-btn ${tab === "subs" ? "bubble-btn-primary" : ""}`}>
            <CreditCard className="w-5 h-5" /> Subscriptions
          </button>
        )}
        {canOps && (
          <button onClick={() => setTab("incidents")} className={`bubble-btn ${tab === "incidents" ? "bubble-btn-primary" : ""}`}>
            <AlertTriangle className="w-5 h-5" /> Incident Simulator
          </button>
        )}
        {isAdmin && (
          <button onClick={() => setTab("users")} className={`bubble-btn ${tab === "users" ? "bubble-btn-primary" : ""}`}>
            <Users className="w-5 h-5" /> RBAC & Audit Logs
          </button>
        )}
      </div>

      {/* OVERVIEW */}
      {tab === "overview" && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Users", value: overview.totalUsers, color: "border-purple-300 text-purple-800" },
              { label: "Catalog Titles", value: overview.totalTitles, color: "border-sky-300 text-sky-800" },
              { label: "Total Views", value: overview.totalViews.toLocaleString(), color: "border-rose-300 text-rose-700" },
              { label: "Failed Jobs", value: overview.failedJobs, color: "border-rose-400 text-rose-700" },
              { label: "Active Sessions", value: overview.activeSessions, color: "border-emerald-300 text-emerald-800" },
              { label: "Active Subs", value: overview.activeSubs, color: "border-sky-300 text-sky-800" },
              { label: "Expired Subs", value: overview.expiredSubs, color: "border-amber-300 text-amber-800" },
            ].map((k) => (
              <div key={k.label} className={`glass-panel p-5 border-2 ${k.color}`}>
                <p className="text-sm font-bold text-slate-600">{k.label}</p>
                <p className="text-4xl font-black mt-2">{k.value}</p>
              </div>
            ))}
          </div>

          <div className="glass-panel p-6">
            <h3 className="text-2xl font-bold mb-4 text-slate-900">Views by Category</h3>
            <div className="space-y-3">
              {(overview.byCategory || []).map((row: any) => {
                const max = Math.max(...overview.byCategory.map((r: any) => Number(r.views || 1)));
                const pct = Math.max(8, Math.round((Number(row.views || 0) / max) * 100));
                return (
                  <div key={row.category}>
                    <div className="flex justify-between text-base mb-1">
                      <span className="font-semibold text-slate-800">{row.category} ({row.count} titles)</span>
                      <span className="text-sky-700 font-bold">{Number(row.views).toLocaleString()} views</span>
                    </div>
                    <div className="h-4 rounded-full bg-purple-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: "linear-gradient(90deg, #9333ea, #ff2a6d, #0ea5e9)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CONTENT & UPLOAD */}
      {tab === "content" && canContent && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateContent} className="glass-panel p-6 space-y-4">
            <h3 className="text-2xl font-bold text-purple-200 flex items-center gap-2">
              <Film className="w-6 h-6" /> Publish New Content
            </h3>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g. Hyperion Rising)"
              className="w-full p-3.5 rounded-2xl bg-black/40 border border-purple-400/40 text-lg outline-none focus:border-sky-400"
            />
            <textarea
              required
              minLength={10}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="Synopsis (at least 10 characters)..."
              rows={3}
              className="w-full p-3.5 rounded-2xl bg-black/40 border border-purple-400/40 text-lg outline-none focus:border-sky-400"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="p-3.5 rounded-2xl bg-[#110a28] border border-purple-400/40 text-lg"
              >
                {["Sci-Fi", "Thriller", "Action", "Anime", "Drama", "Documentary", "Music"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="p-3.5 rounded-2xl bg-[#110a28] border border-purple-400/40 text-lg"
              >
                <option value="free">Free Plan</option>
                <option value="standard">Standard Plan</option>
                <option value="premium">Premium Plan</option>
              </select>
            </div>
            <button type="submit" className="bubble-btn bubble-btn-primary w-full text-lg py-3.5">
              Publish & Auto-Generate Thumbnail
            </button>
          </form>

          <form onSubmit={handleUpload} className="glass-panel p-6 space-y-4">
            <h3 className="text-2xl font-bold text-sky-200 flex items-center gap-2">
              <Upload className="w-6 h-6" /> Sandbox Media Upload & Transcode
            </h3>
            <select
              value={uploadContentId}
              onChange={(e) => setUploadContentId(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-[#110a28] border border-sky-400/40 text-lg"
            >
              {catalog.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
            <input
              required
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="Filename (e.g. master.mp4)"
              className="w-full p-3.5 rounded-2xl bg-black/40 border border-sky-400/40 text-lg outline-none focus:border-purple-400"
            />
            <p className="text-base text-slate-300">
              Validates MIME/extension, creates SHA-256 idempotency key, generates 4 ABR renditions (480p–2160p), and invokes the FastAPI processor.
            </p>
            <button type="submit" className="bubble-btn bubble-btn-sky w-full text-lg py-3.5">
              Upload & Trigger Transcoding Job
            </button>
          </form>
        </div>
      )}

      {/* JOBS */}
      {tab === "jobs" && (
        <div className="glass-panel p-6 overflow-x-auto">
          <h3 className="text-2xl font-bold mb-4 text-sky-200">Transcoding & Thumbnail Pipeline</h3>
          <table className="w-full text-left text-base min-w-[700px]">
            <thead>
              <tr className="border-b border-white/15 text-slate-300">
                <th className="py-3 pr-4">Content</th>
                <th className="py-3 pr-4">Filename</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4">Attempts</th>
                <th className="py-3 pr-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-white/10">
                  <td className="py-3 pr-4 font-bold">{j.content_title}</td>
                  <td className="py-3 pr-4 font-mono text-sm text-sky-200">{j.source_filename}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-bold ${
                        j.status === "COMPLETED"
                          ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/50"
                          : j.status === "FAILED"
                          ? "bg-rose-500/25 text-rose-300 border border-rose-400/50"
                          : "bg-amber-500/25 text-amber-300 border border-amber-400/50"
                      }`}
                    >
                      {j.status} ({j.progress_pct}%)
                    </span>
                  </td>
                  <td className="py-3 pr-4">{j.attempts}/{j.max_attempts}</td>
                  <td className="py-3">
                    {j.status === "FAILED" && canOps && (
                      <button onClick={() => retryJob(j.id)} className="bubble-btn bubble-btn-purple text-sm py-1.5 px-4">
                        Retry Safe
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SUBSCRIPTIONS */}
      {tab === "subs" && canSupport && (
        <div className="glass-panel p-6 overflow-x-auto">
          <h3 className="text-2xl font-bold mb-4 text-purple-200">Subscription Support Console</h3>
          <table className="w-full text-left text-base min-w-[760px]">
            <thead>
              <tr className="border-b border-white/15 text-slate-300">
                <th className="py-3 pr-4">User</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Plan</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Quick Override</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.user_id} className="border-b border-white/10">
                  <td className="py-3 pr-4">
                    <div className="font-bold">{s.full_name}</div>
                    <div className="text-sm text-slate-400">{s.email}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-sm">{s.role}</td>
                  <td className="py-3 pr-4 uppercase font-bold text-sky-300">{s.plan_id}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-3 py-1 rounded-full text-sm font-bold ${s.status === "ACTIVE" ? "bg-emerald-500/25 text-emerald-300" : "bg-rose-500/25 text-rose-300"}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3 flex flex-wrap gap-2">
                    <button onClick={() => overrideSub(s.user_id, "premium", "ACTIVE")} className="bubble-btn bubble-btn-sky text-xs py-1.5 px-3">
                      Grant Premium
                    </button>
                    <button onClick={() => overrideSub(s.user_id, s.plan_id || "free", "EXPIRED")} className="bubble-btn bubble-btn-red text-xs py-1.5 px-3">
                      Set Expired
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* INCIDENT SIMULATOR */}
      {tab === "incidents" && canOps && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {flags.map((f) => (
            <div key={f.key} className={`glass-panel p-6 border-2 ${f.enabled ? "border-rose-500" : "border-purple-400/30"}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="text-xl font-bold font-mono text-sky-200">{f.key}</h4>
                  <p className="text-base text-slate-300 mt-1">{f.description}</p>
                </div>
                <button
                  onClick={() => toggleFlag(f.key, f.enabled)}
                  className={`bubble-btn text-sm px-5 py-2 ${f.enabled ? "bubble-btn-red" : "bubble-btn-sky"}`}
                >
                  {f.enabled ? "ACTIVE (Stop)" : "Simulate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* USERS & AUDIT LOGS (ADMIN ONLY) */}
      {tab === "users" && isAdmin && (
        <div className="space-y-6">
          <div className="glass-panel p-6 overflow-x-auto">
            <h3 className="text-2xl font-bold mb-4 text-purple-200 flex items-center gap-2">
              <Shield className="w-6 h-6" /> User Role Management (Admin Only)
            </h3>
            <table className="w-full text-left text-base min-w-[680px]">
              <thead>
                <tr className="border-b border-white/15 text-slate-300">
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Plan</th>
                  <th className="py-3">Assign Role</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-white/10">
                    <td className="py-3 pr-4 font-bold">{u.full_name}</td>
                    <td className="py-3 pr-4 text-slate-300">{u.email}</td>
                    <td className="py-3 pr-4 uppercase text-sky-300 font-semibold">{u.plan_id}</td>
                    <td className="py-3">
                      <select
                        value={u.role}
                        onChange={(e) => updateUserRole(u.id, e.target.value)}
                        className="p-2 rounded-xl bg-[#110a28] border border-purple-400/50 text-base"
                      >
                        {["ADMIN", "CONTENT_EDITOR", "MEDIA_OPS", "SUBSCRIPTION_SUPPORT", "VIEWER"].map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="glass-panel p-6">
            <h3 className="text-2xl font-bold mb-4 text-sky-200">Live Security Audit Log</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
              {logs.map((l) => (
                <div key={l.id} className="p-3 rounded-xl bg-black/35 border border-white/10 flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-mono font-bold text-purple-300">{l.action}</span>
                  <span className="text-sky-200">{l.actor_role || "SYSTEM"} • {l.resource_type}</span>
                  <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
