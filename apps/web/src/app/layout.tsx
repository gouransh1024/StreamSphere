import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StreamSphere — OTT Streaming & Entitlements Platform",
  description:
    "Advanced OTT streaming platform with RBAC, signed playback authorization, FastAPI recommendations, media processing pipeline, and neon glassmorphism UI.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="neon-mesh-bg" />
        {children}
      </body>
    </html>
  );
}
