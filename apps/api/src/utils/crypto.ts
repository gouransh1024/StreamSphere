import crypto from "crypto";
import { env } from "../config/env";

export interface PlaybackTokenPayload {
  sid: string;   // session id
  uid: string;   // user id
  cid: string;   // content id
  jti: string;   // unique token id for replay protection
  exp: number;   // unix epoch seconds
  plan: string;
}

export function signPlaybackToken(payload: PlaybackTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", env.PLAYBACK_SIGNING_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyPlaybackToken(token: string): PlaybackTokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expected = crypto
      .createHmac("sha256", env.PLAYBACK_SIGNING_SECRET)
      .update(encoded)
      .digest("base64url");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as PlaybackTokenPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function signWebhook(payloadRaw: string): string {
  return crypto.createHmac("sha256", env.WEBHOOK_SIGNING_SECRET).update(payloadRaw).digest("hex");
}
