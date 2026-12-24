"use client";

import { useEffect, useRef, useState } from "react";
import { X, ShieldCheck, ShieldAlert, Play, ListPlus, Lock, Sparkles } from "lucide-react";
import { apiRequest, ContentItem, formatDuration } from "@/lib/api";

interface PlayerModalProps {
  content: ContentItem;
  token: string | null;
  playlists: any[];
  onClose: () => void;
  onProgressSaved: () => void;
  onNeedUpgrade: () => void;
}

export default function PlayerModal({
  content,
  token,
  playlists,
  onClose,
  onProgressSaved,
  onNeedUpgrade,
}: PlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [authData, setAuthData] = useState<any>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [playlistMsg, setPlaylistMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function authorize() {
      setLoading(true);
      setError(null);
      if (!token) {
        setError({ code: "AUTH_REQUIRED", message: "Please sign in to stream content." });
        setLoading(false);
        return;
      }
      const res = await apiRequest(
        "/playback/authorize",
        {
          method: "POST",
          body: JSON.stringify({
            contentId: content.id,
            deviceFingerprint: "streamsphere-web-client",
            deviceName: "Web Browser",
          }),
        },
        token
      );
      if (!active) return;
      if (res.ok && res.data) {
        setAuthData(res.data);
      } else {
        setError(res.error || { code: "DENIED", message: "Playback authorization denied." });
      }
      setLoading(false);
    }
    authorize();
    return () => {
      active = false;
    };
  }, [content.id, token]);

  async function testReplayProtection() {
    if (!authData?.playbackToken) return;
    const res = await apiRequest(`/playback/verify?token=${encodeURIComponent(authData.playbackToken)}`);
    if (res.ok) {
      setVerifyMsg("First verification PASSED (200 OK). Click again to test anti-replay block!");
    } else {
      setVerifyMsg(`Blocked (${res.status}): ${res.error?.code} — ${res.error?.message}`);
    }
  }

  async function saveProgress() {
    if (!token || !videoRef.current) return;
    const pos = Math.max(10, Math.floor(videoRef.current.currentTime || 600));
    await apiRequest(
      "/playback/progress",
      {
        method: "POST",
        body: JSON.stringify({
          contentId: content.id,
          positionSeconds: pos,
          durationSeconds: content.durationSeconds,
        }),
      },
      token
    );
    onProgressSaved();
  }

  async function addToPlaylist(playlistId: string) {
    if (!token) return;
    const res = await apiRequest(
      `/playlists/${playlistId}/items`,
      { method: "POST", body: JSON.stringify({ contentId: content.id }) },
      token
    );
    setPlaylistMsg(res.ok ? "Added to playlist!" : res.error?.message || "Failed to add.");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="glass-panel w-full max-w-5xl max-h-[92vh] overflow-y-auto p-6 relative border-2 border-purple-500/45">
        <button
          onClick={() => {
            saveProgress();
            onClose();
          }}
          className="bubble-btn bubble-btn-red !p-2.5 absolute top-5 right-5 z-10"
          aria-label="Close player"
        >
          <X className="w-6 h-6" />
        </button>

        <div className="mb-4 pr-14">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <span className="px-4 py-1 rounded-full text-sm font-bold bg-purple-600/40 border border-purple-400/60">
              {content.category}
            </span>
            <span className="px-4 py-1 rounded-full text-sm font-bold bg-sky-500/25 border border-sky-400/60 uppercase">
              {content.requiredPlanId} plan
            </span>
            <span className="text-base text-slate-300">{formatDuration(content.durationSeconds)}</span>
            <span className="text-base text-amber-300 font-bold">★ {content.ratingAvg}</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold neon-text">{content.title}</h2>
          <p className="text-lg text-slate-200 mt-2 leading-relaxed">{content.synopsis}</p>
        </div>

        {/* Video Area / Server-Side Entitlement Gate */}
        <div className="rounded-3xl overflow-hidden bg-black/90 border border-sky-400/35 aspect-video flex items-center justify-center relative">
          {loading && (
            <div className="text-center p-8">
              <div className="w-12 h-12 rounded-full border-4 border-purple-500 border-t-sky-400 animate-spin mx-auto mb-4" />
              <p className="text-xl text-sky-200 font-semibold">Checking server-side entitlement & signing playback URL...</p>
            </div>
          )}

          {!loading && error && (
            <div className="text-center p-8 max-w-xl">
              <div className="w-20 h-20 rounded-full bg-rose-500/20 border-2 border-rose-500 flex items-center justify-center mx-auto mb-4">
                {error.code === "SUBSCRIPTION_EXPIRED" ? (
                  <ShieldAlert className="w-10 h-10 text-rose-400" />
                ) : (
                  <Lock className="w-10 h-10 text-purple-300" />
                )}
              </div>
              <p className="text-sm font-mono uppercase tracking-widest text-rose-300 mb-2">
                {error.code}
              </p>
              <h3 className="text-2xl font-bold text-white mb-3">Playback Blocked by Server Security</h3>
              <p className="text-lg text-slate-300 mb-6">{error.message}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <button onClick={onNeedUpgrade} className="bubble-btn bubble-btn-primary text-lg px-7 py-3">
                  <Sparkles className="w-5 h-5" /> Upgrade / Renew Plan
                </button>
                <button onClick={onClose} className="bubble-btn">Close</button>
              </div>
            </div>
          )}

          {!loading && authData && (
            <video
              ref={videoRef}
              src={authData.streamUrl}
              controls
              autoPlay
              className="w-full h-full object-cover"
              onPause={saveProgress}
              onEnded={saveProgress}
            />
          )}
        </div>

        {/* Security Metadata & Actions */}
        {authData && (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-purple-950/40 border border-purple-400/35 p-4">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-lg mb-2">
                <ShieldCheck className="w-6 h-6" /> Signed Playback Authorized
              </div>
              <p className="text-base text-slate-200">
                Reason: <span className="text-sky-300 font-semibold">{authData.entitlementReason}</span> • Quality:{" "}
                <span className="text-purple-300 font-semibold">{authData.maxResolution}</span> • TTL:{" "}
                {authData.ttlSeconds}s
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={testReplayProtection} className="bubble-btn bubble-btn-sky text-sm py-2 px-4">
                  Test Token Replay Guard
                </button>
                <button onClick={saveProgress} className="bubble-btn bubble-btn-purple text-sm py-2 px-4">
                  <Play className="w-4 h-4" /> Sync Watch Progress
                </button>
              </div>
              {verifyMsg && <p className="mt-2 text-sm font-mono text-sky-200 bg-black/40 p-2 rounded-xl">{verifyMsg}</p>}
            </div>

            <div className="rounded-2xl bg-sky-950/35 border border-sky-400/35 p-4">
              <div className="flex items-center gap-2 text-sky-300 font-bold text-lg mb-2">
                <ListPlus className="w-6 h-6" /> Save to Playlist
              </div>
              <div className="flex flex-wrap gap-2">
                {playlists.length === 0 ? (
                  <p className="text-slate-300">Create a playlist in the Playlists tab first.</p>
                ) : (
                  playlists.map((pl) => (
                    <button key={pl.id} onClick={() => addToPlaylist(pl.id)} className="bubble-btn text-sm py-2 px-4">
                      + {pl.name}
                    </button>
                  ))
                )}
              </div>
              {playlistMsg && <p className="mt-2 text-sm text-emerald-300 font-semibold">{playlistMsg}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
