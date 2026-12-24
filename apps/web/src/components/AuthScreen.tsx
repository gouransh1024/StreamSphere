"use client";

import { useState } from "react";
import { Tv, LogIn, UserPlus, Sparkles, ShieldCheck, ArrowRight, Eye } from "lucide-react";
import { apiRequest, DEMO_ACCOUNTS } from "@/lib/api";

interface AuthScreenProps {
  onSuccess: (token: string, user: any, subscription: any) => void;
  onCancel?: () => void;
}

export default function AuthScreen({ onSuccess, onCancel }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
    const body = mode === "login" ? { email, password } : { fullName, email, password };
    const res = await apiRequest(endpoint, { method: "POST", body: JSON.stringify(body) });
    setLoading(false);
    if (res.ok && res.data) {
      onSuccess(res.data.accessToken, res.data.user, res.data.subscription);
    } else {
      setError(res.error?.message || "Authentication failed. Check your details.");
    }
  }

  async function quickLogin(accEmail: string, accPass: string) {
    setError(null);
    setLoading(true);
    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: accEmail, password: accPass }),
    });
    setLoading(false);
    if (res.ok && res.data) {
      onSuccess(res.data.accessToken, res.data.user, res.data.subscription);
    } else {
      setError(res.error?.message || "Demo login failed.");
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 lg:p-10">
      <div className="max-w-[1440px] w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Hero Branding Panel */}
        <div className="lg:col-span-5 glass-panel p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-purple-400/25 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-sky-400/30 blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600 via-rose-500 to-sky-500 flex items-center justify-center shadow-lg shadow-purple-500/30">
                <Tv className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-black neon-text leading-none">StreamSphere</h1>
                <p className="text-xs font-bold tracking-widest uppercase text-sky-700 mt-1">
                  OTT • Entitlements • AI
                </p>
              </div>
            </div>

            <div className="pt-4 space-y-3">
              <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-extrabold uppercase bg-purple-100 text-purple-800 border border-purple-300">
                <Sparkles className="w-3.5 h-3.5" /> Project 14 • Orion LMS
              </span>
              <h2 className="text-4xl lg:text-5xl font-black text-slate-900 leading-tight">
                Next-Gen <span className="neon-text">Streaming</span> & Access Control
              </h2>
              <p className="text-lg text-slate-600 leading-relaxed">
                Sign in or create your account to explore 4K HDR originals, manage playlists, sync watch progress, or switch into an Admin / Ops / Support role.
              </p>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-3 pt-8">
            {[
              { icon: ShieldCheck, title: "RBAC Security", desc: "5 Server-Side Roles", color: "text-purple-700 bg-purple-100/80 border-purple-200" },
              { icon: Eye, title: "Signed Streams", desc: "Anti-Replay Protection", color: "text-sky-700 bg-sky-100/80 border-sky-200" },
            ].map((f) => (
              <div key={f.title} className={`rounded-2xl p-4 border ${f.color}`}>
                <f.icon className="w-6 h-6 mb-1.5" />
                <div className="font-bold text-slate-900">{f.title}</div>
                <div className="text-xs text-slate-600">{f.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Login / Sign Up + Quick Demo Switcher */}
        <div className="lg:col-span-7 glass-panel p-8 lg:p-10 space-y-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex p-1.5 rounded-full bg-purple-100/80 border border-purple-200">
              <button
                type="button"
                onClick={() => { setMode("login"); setError(null); }}
                className={`bubble-btn !py-2.5 !px-6 ${mode === "login" ? "bubble-btn-primary" : "!border-transparent !bg-transparent !shadow-none"}`}
              >
                <LogIn className="w-4 h-4" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode("signup"); setError(null); }}
                className={`bubble-btn !py-2.5 !px-6 ${mode === "signup" ? "bubble-btn-primary" : "!border-transparent !bg-transparent !shadow-none"}`}
              >
                <UserPlus className="w-4 h-4" /> Sign Up
              </button>
            </div>
            {onCancel && (
              <button onClick={onCancel} className="bubble-btn">
                Back to App
              </button>
            )}
          </div>

          <form onSubmit={submitAuth} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5 ml-2">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="glass-input"
                />
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5 ml-2">Email Address</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@streamsphere.io"
                  className="glass-input"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5 ml-2">Password</label>
                <input
                  required
                  type="password"
                  minLength={mode === "signup" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "Min. 8 characters" : "Enter password"}
                  className="glass-input"
                />
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl bg-rose-100 border border-rose-300 text-rose-700 font-semibold text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="bubble-btn bubble-btn-primary w-full !py-3.5 !text-lg"
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                ? "Sign In to StreamSphere"
                : "Create Free Account"}
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          {/* One-Click Demo Role Access */}
          <div className="border-t border-purple-200/80 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-extrabold uppercase tracking-wider text-purple-800">
                One-Click Demo Role Login
              </p>
              <span className="text-xs text-slate-500">Live JWT + RBAC</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin(acc.email, acc.password)}
                  className="p-3 rounded-2xl text-left bg-white/80 border border-purple-200 hover:border-sky-400 hover:shadow-md hover:-translate-y-0.5 transition flex flex-col gap-1 cursor-pointer"
                >
                  <span className={`self-start px-2.5 py-0.5 rounded-full text-[11px] font-black text-white bg-gradient-to-r ${acc.color}`}>
                    {acc.badge}
                  </span>
                  <span className="font-bold text-slate-900 text-sm">{acc.label}</span>
                  <span className="text-xs text-slate-500 font-mono truncate w-full">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
