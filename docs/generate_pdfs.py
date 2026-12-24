import os
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    HRFlowable,
    PageBreak,
)

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
DOCS.mkdir(parents=True, exist_ok=True)

PURPLE = colors.HexColor("#7C3AED")
NEON_RED = colors.HexColor("#FF2A6D")
SKY_BLUE = colors.HexColor("#0EA5E9")
DARK_BG = colors.HexColor("#0B061E")
LIGHT_TINT = colors.HexColor("#F5F3FF")
SLATE = colors.HexColor("#1E293B")


def make_styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle("Title", parent=base["Title"], fontName="Helvetica-Bold", fontSize=24, textColor=DARK_BG, spaceAfter=6),
        "subtitle": ParagraphStyle("Sub", parent=base["Normal"], fontName="Helvetica", fontSize=12, textColor=PURPLE, spaceAfter=14),
        "h1": ParagraphStyle("H1", parent=base["Heading1"], fontName="Helvetica-Bold", fontSize=15, textColor=PURPLE, spaceBefore=14, spaceAfter=6),
        "h2": ParagraphStyle("H2", parent=base["Heading2"], fontName="Helvetica-Bold", fontSize=12, textColor=SKY_BLUE, spaceBefore=10, spaceAfter=4),
        "body": ParagraphStyle("Body", parent=base["BodyText"], fontName="Helvetica", fontSize=10, leading=14.5, textColor=SLATE, spaceAfter=6),
        "bullet": ParagraphStyle("Bullet", parent=base["BodyText"], fontName="Helvetica", fontSize=9.5, leading=14, leftIndent=14, textColor=SLATE, spaceAfter=3),
    }


def header_footer(canvas, doc, doc_label):
    canvas.saveState()
    w, h = letter
    # Top neon accent strip
    canvas.setFillColor(PURPLE)
    canvas.rect(0, h - 10, w * 0.4, 10, fill=1, stroke=0)
    canvas.setFillColor(NEON_RED)
    canvas.rect(w * 0.4, h - 10, w * 0.3, 10, fill=1, stroke=0)
    canvas.setFillColor(SKY_BLUE)
    canvas.rect(w * 0.7, h - 10, w * 0.3, 10, fill=1, stroke=0)
    # Footer
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.grey)
    canvas.drawString(0.75 * inch, 0.4 * inch, f"StreamSphere • Project 14 • {doc_label}")
    canvas.drawRightString(w - 0.75 * inch, 0.4 * inch, f"Page {doc.page}")
    canvas.restoreState()


def build_architecture_pdf():
    out = DOCS / "StreamSphere_Architecture_Design.pdf"
    doc = SimpleDocTemplate(str(out), pagesize=letter, topMargin=0.75 * inch, bottomMargin=0.75 * inch, leftMargin=0.75 * inch, rightMargin=0.75 * inch)
    s = make_styles()
    story = []

    story.append(Paragraph("StreamSphere — Architectural Design Document", s["title"]))
    story.append(Paragraph("Project 14 | Video Content, Playback Entitlements & Subscription Platform | Orion LMS", s["subtitle"]))
    story.append(HRFlowable(width="100%", thickness=2, color=PURPLE, spaceAfter=12))

    story.append(Paragraph("1. System Overview", s["h1"]))
    story.append(Paragraph(
        "StreamSphere is a modular, production-grade OTT streaming platform engineered to satisfy all 15 hands-on assessments. "
        "It enforces strict server-side Role-Based Access Control (RBAC), short-lived HMAC-SHA256 signed playback URLs with single-use "
        "jti anti-replay protection, concurrent device limits, retry-safe media transcoding orchestration, personalized FastAPI recommendations, "
        "and a responsive neon purple / neon red / sky blue Next.js web application.",
        s["body"]
    ))

    story.append(Paragraph("2. High-Level Service Architecture", s["h1"]))
    arch_data = [
        ["Layer", "Technology", "Responsibility & Port"],
        ["Web Frontend", "Next.js 15, React 19, TypeScript, Tailwind CSS", "Responsive OTT UI, player, playlists, plans, RBAC Staff Console (:3000)"],
        ["Core Business API", "Node.js 22, Express.js, TypeScript, OpenAPI/Swagger", "Auth/JWT, RBAC, catalog, playback engine, billing, webhooks (:4000)"],
        ["Media & AI Service", "Python 3.13, FastAPI, Pydantic, Pillow", "File validation, thumbnails, transcode orchestration, AI recommendations (:8000)"],
        ["Database (System of Record)", "PostgreSQL 16 DDL + sql.js local adapter", "16 normalized tables: users, catalog, jobs, sessions, entitlements (:5432)"],
        ["Caching & Queue Layer", "Redis 7 (Docker Compose) + Idempotency Keys", "Session cache, rate limiting, safe retries (:6379)"],
        ["Reverse Proxy & DevOps", "Nginx, Docker Compose, GitHub Actions", "Unified ingress, security headers, automated CI/CD (:80)"],
    ]
    t = Table(arch_data, colWidths=[1.5 * inch, 2.2 * inch, 3.3 * inch])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), DARK_BG),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_TINT]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(t)
    story.append(Spacer(1, 10))

    story.append(Paragraph("3. Data Model & Entity Ownership (16 Core Tables)", s["h1"]))
    story.append(Paragraph("All authoritative business data lives in PostgreSQL (`db/migrations/001_initial_schema.sql`). Key domains:", s["body"]))
    for line in [
        "• Identity & Security: users, refresh_tokens (hashed & rotated), audit_logs.",
        "• Catalog & Media: contents, media_assets, renditions (480p/720p/1080p/2160p), transcoding_jobs (unique idempotency_key).",
        "• Entitlements & Billing: subscription_plans, subscriptions, entitlements (overrides), webhook_events, email_outbox.",
        "• Playback & Engagement: devices, playback_sessions (unique token_jti), watch_progress, playlists, playlist_items.",
    ]:
        story.append(Paragraph(line, s["bullet"]))

    story.append(PageBreak())

    story.append(Paragraph("4. Role-Based Access Control (RBAC) Matrix", s["h1"]))
    rbac_data = [
        ["Capability", "ADMIN", "EDITOR", "MEDIA_OPS", "SUPPORT", "VIEWER"],
        ["Browse & search published catalog", "ALL", "YES", "YES", "YES", "YES"],
        ["Stream protected content", "BYPASS", "BYPASS", "BYPASS", "Plan-based", "Plan-based"],
        ["Create / edit catalog metadata", "YES", "YES", "NO", "NO", "NO"],
        ["Upload media & view assets", "YES", "YES", "YES", "NO", "NO"],
        ["Retry transcoding jobs & incidents", "YES", "NO", "YES", "NO", "NO"],
        ["Override user subscriptions", "YES", "NO", "NO", "YES", "NO"],
        ["User role management & audit logs", "YES", "NO", "NO", "NO", "NO"],
    ]
    rt = Table(rbac_data, colWidths=[2.3 * inch, 0.85 * inch, 0.9 * inch, 0.95 * inch, 0.95 * inch, 0.95 * inch])
    rt.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PURPLE),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("ALIGN", (1, 0), (-1, -1), "CENTER"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_TINT]),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(rt)

    story.append(Paragraph("5. Security & Capstone Challenge Design", s["h1"]))
    for line in [
        "• Expired Subscription Protection: Server re-validates subscription status AND period end at both /playback/authorize and /playback/verify.",
        "• Replay Attack Defense: Every playback token embeds a unique UUID `jti` stored in `playback_sessions`. Reusing a consumed token returns 403 TOKEN_REPLAY_DETECTED.",
        "• Concurrent Device Limits: Active non-expired sessions per distinct device fingerprint are counted against the user's plan max_devices (returns 429 DEVICE_LIMIT_REACHED).",
        "• Idempotent Processing & Webhooks: Unique constraints on `idempotency_key` (transcoding jobs) and `event_id` (payment webhooks) prevent duplicate execution.",
        "• Input Validation & Hardening: Zod schemas (Node), Pydantic v2 models (Python), Helmet headers, bcrypt password hashing, and sanitized error envelopes.",
    ]:
        story.append(Paragraph(line, s["bullet"]))

    story.append(Paragraph("6. Non-Functional & Production Readiness", s["h1"]))
    story.append(Paragraph(
        "Health (`/health`), readiness (`/ready`), and metrics (`/metrics`) endpoints are exposed on both API and FastAPI services. "
        "Structured request IDs (`X-Request-ID`) propagate across responses for end-to-end tracing. Docker Compose defines resource limits "
        "for the processing worker, persistent Postgres volume mounts, and Nginx reverse proxy configuration.",
        s["body"]
    ))

    doc.build(story, onFirstPage=lambda c, d: header_footer(c, d, "Architecture Design"), onLaterPages=lambda c, d: header_footer(c, d, "Architecture Design"))
    print("Generated:", out)


def build_workflow_pdf():
    out = DOCS / "StreamSphere_Workflow_Guide.pdf"
    doc = SimpleDocTemplate(str(out), pagesize=letter, topMargin=0.75 * inch, bottomMargin=0.75 * inch, leftMargin=0.75 * inch, rightMargin=0.75 * inch)
    s = make_styles()
    story = []

    story.append(Paragraph("StreamSphere — Workflow & Project Guide", s["title"]))
    story.append(Paragraph("End-to-End Operational Flows, 15 Assessments & Demo Walkthrough | Version 1.0", s["subtitle"]))
    story.append(HRFlowable(width="100%", thickness=2, color=SKY_BLUE, spaceAfter=12))

    story.append(Paragraph("1. Project Description & Purpose", s["h1"]))
    story.append(Paragraph(
        "StreamSphere delivers a realistic OTT media streaming experience where administrators and operations staff manage "
        "catalog metadata, sandbox video uploads, ABR transcoding pipelines, subscription plans, and incident simulations — "
        "while viewers discover content via AI recommendations, stream entitled videos securely, sync watch progress, and curate playlists.",
        s["body"]
    ))

    story.append(Paragraph("2. Core End-to-End Workflows", s["h1"]))
    workflows = [
        ("Flow A — Authentication & RBAC Session", "User logs in via /api/v1/auth/login -> bcrypt verifies hash -> server issues 15m JWT access token + rotated 7d hashed refresh token -> UI adapts navigation based on server-provided role."),
        ("Flow B — Secure Playback Authorization", "Viewer clicks a title -> UI posts POST /api/v1/playback/authorize -> API checks role bypass, explicit grants, active subscription & tier rank, and concurrent device limit -> creates playback_session with unique jti -> returns HMAC-SHA256 signed URL (120s TTL)."),
        ("Flow C — Replay Attack & Expired Sub Blocking", "When /api/v1/playback/verify?token=... is called the first time, it verifies signature, expiry, live subscription state, and stamps token_consumed_at. Any second attempt immediately returns 403 TOKEN_REPLAY_DETECTED."),
        ("Flow D — Media Upload & Retry-Safe Transcoding", "Editor/Ops submits upload -> extension/MIME validated -> SHA-256 idempotency key prevents duplicates -> creates 4 ABR renditions (480p-2160p) -> invokes FastAPI Pillow thumbnail generator -> failed jobs can be safely retried."),
        ("Flow E — FastAPI Personalized Recommendations", "API sends catalog + user watch history to POST /v1/recommendations -> Python service applies cold-start trending fallback for new users, or genre/category/completion affinity ranking for returning viewers."),
        ("Flow F — Payment Webhook & Subscription Lifecycle", "POST /api/v1/subscriptions/webhooks/payment records event_id inside webhook_events. Duplicate deliveries are safely ignored. Failures flip subscription to EXPIRED, instantly revoking protected playback."),
        ("Flow G — Incident Simulation & Recovery", "ADMIN/MEDIA_OPS toggle live incident flags (failed_transcoding, playback_interruption, high_api_latency, storage_outage) from the Staff Console to rehearse detection, diagnosis, and recovery."),
    ]
    for title, desc in workflows:
        story.append(Paragraph(title, s["h2"]))
        story.append(Paragraph(desc, s["body"]))

    story.append(PageBreak())

    story.append(Paragraph("3. Seeded Demo Accounts", s["h1"]))
    acct_data = [
        ["Role", "Email", "Password", "Plan / Access"],
        ["ADMIN", "admin@streamsphere.io", "Admin@123!", "Enterprise (All Access)"],
        ["CONTENT_EDITOR", "editor@streamsphere.io", "Editor@123!", "Catalog & Uploads"],
        ["MEDIA_OPS", "ops@streamsphere.io", "Ops@123!", "Jobs & Incident Sim"],
        ["SUBSCRIPTION_SUPPORT", "support@streamsphere.io", "Support@123!", "Billing & Overrides"],
        ["VIEWER (Pro)", "viewer.pro@streamsphere.io", "Viewer@123!", "Premium (4K, 4 devices)"],
        ["VIEWER (Free)", "viewer.free@streamsphere.io", "Viewer@123!", "Free (Free titles, 1 dev)"],
        ["VIEWER (Expired)", "viewer.expired@streamsphere.io", "Viewer@123!", "Expired (Blocked)"],
    ]
    at = Table(acct_data, colWidths=[1.6 * inch, 2.2 * inch, 1.15 * inch, 2.0 * inch])
    at.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), SKY_BLUE),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_TINT]),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(at)

    story.append(Paragraph("4. Local Run & Verification Commands", s["h1"]))
    for line in [
        "• Python Media AI Service (:8000): cd services/media-ai && uvicorn app.main:app --port 8000",
        "• Node.js Express API (:4000): cd apps/api && npm run dev (Swagger UI at /api/docs)",
        "• Next.js Web Frontend (:3000): cd apps/web && npm run dev",
        "• Automated Tests: pytest -v (services/media-ai)  |  npm test (apps/api)",
        "• Docker Full Stack: docker compose up --build",
    ]:
        story.append(Paragraph(line, s["bullet"]))

    story.append(Paragraph("5. Limitations & Sandbox Notice", s["h1"]))
    story.append(Paragraph(
        "StreamSphere uses synthetic catalog data, public sample MP4 streams, a sandbox payment webhook endpoint, "
        "a local email outbox table, and simulated ABR HLS transcoding outputs paired with real Pillow PNG thumbnail rendering. "
        "No real financial or personal data is processed.",
        s["body"]
    ))

    doc.build(story, onFirstPage=lambda c, d: header_footer(c, d, "Workflow Guide"), onLaterPages=lambda c, d: header_footer(c, d, "Workflow Guide"))
    print("Generated:", out)


if __name__ == "__main__":
    build_architecture_pdf()
    build_workflow_pdf()
