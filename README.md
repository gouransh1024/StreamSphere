# StreamSphere — Video Content, Playback Entitlements & Subscription Platform

> **Project 14 | Media & Entertainment / OTT Streaming | Orion LMS — Technical Skills Evaluation Cohort**

**StreamSphere** is a full-stack, OTT-style video streaming, playback entitlements, and subscription platform built with a **Next.js (TypeScript / Tailwind CSS)** frontend, a **Node.js / Express** core REST API, a **Python / FastAPI** media processing and AI recommendations service, and **PostgreSQL** (with local `sql.js` support) for persistence. It lets viewers browse and search a rich media catalog, stream authorized titles with short-lived HMAC-signed playback URLs and anti-replay protection, sync watch progress, manage personal playlists, and upgrade or track subscriptions, while enforcing strict server-side Role-Based Access Control (RBAC) across five roles (`ADMIN`, `CONTENT_EDITOR`, `MEDIA_OPS`, `SUBSCRIPTION_SUPPORT`, and `VIEWER`). Complete with automated Pillow thumbnail generation, retry-safe transcoding job orchestration, concurrent device limits, idempotent payment webhooks, an interactive frosted-neon dashboard, a dedicated Login/Sign Up portal, live incident simulation, Docker/CI/CD workflows, automated test suites, Swagger/Postman API docs, and two architecture & workflow PDFs, StreamSphere delivers a secure, responsive, end-to-end streaming architecture.

---

## Key Features

- **Interactive Light Neon Aurora UI (`apps/web`)**: Frosted glass layout blending neon purple, neon red, and sky blue over a pearl-white background, tuned for `1920×1080` single-row bubble navigation, hover glow lift effects, and crisp readable typography.
- **Dedicated Login / Sign Up Portal & Role Switcher**: Full-screen authentication page wired to live `/api/v1/auth/login` and `/api/v1/auth/register` endpoints, plus one-click demo role cards.
- **Interactive Dashboard**: Adapts dynamically to the active user's role — showing KPI stat bubbles, an interactive hover-highlighted category views bar chart, Continue Watching progress bars, and quick-action navigation.
- **Strict Server-Side RBAC & Resource Authorization**: Every protected endpoint enforces JWT authentication, role checks, plan tier checks, and explicit entitlement overrides on the backend.
- **Playback Session Engine & Anti-Replay Security**: Issues short-lived HMAC-SHA256 signed playback tokens embedding a single-use `jti`. Blocks expired subscriptions, plan mismatches, concurrent device overflow (`429 DEVICE_LIMIT_REACHED`), and token replay attacks (`403 TOKEN_REPLAY_DETECTED`).
- **Python FastAPI Media AI Service (`services/media-ai`)**: Validates uploads, generates 1280×720 neon PNG thumbnails with Pillow, orchestrates idempotent transcoding jobs with ABR renditions (`480p`–`2160p`), and serves personalized recommendations with cold-start fallback for new viewers.
- **Staff Command Center**: Role-gated management console for publishing content, uploading media assets, retrying failed transcoding jobs, overriding user subscriptions, simulating production incidents (`failed_transcoding`, `playback_interruption`, `high_api_latency`, `storage_outage`), managing user roles, and inspecting security audit logs.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Zod |
| **Core Backend API** | Node.js 22, Express.js, TypeScript, JWT, bcrypt, Helmet, OpenAPI/Swagger UI |
| **Python Media & AI Service** | Python 3.13, FastAPI, Pydantic v2, Pillow, Uvicorn |
| **Database** | PostgreSQL 16 DDL (`db/migrations/`) + `sql.js` local adapter (16 relational tables) |
| **Caching & Jobs** | Redis 7 (Docker Compose) + idempotency keys & retry-safe job pipeline |
| **Testing** | Vitest + Supertest (API), pytest + HTTPX (Python) |
| **DevOps & Docs** | Docker, Docker Compose, Nginx, GitHub Actions CI/CD, Swagger, Postman, ReportLab PDFs |

---

## Role-Based Access Control (RBAC) Matrix

| Capability | `ADMIN` | `CONTENT_EDITOR` | `MEDIA_OPS` | `SUBSCRIPTION_SUPPORT` | `VIEWER` |
|---|:---:|:---:|:---:|:---:|:---:|
| Browse & search catalog | YES | YES | YES | YES | YES |
| Stream protected content | ALL (bypass) | ALL (bypass) | ALL (bypass) | Plan-based | Plan-based |
| Playlists, watch progress & own plan | YES | YES | YES | YES | YES |
| Create/edit/publish catalog metadata | YES | YES | NO | NO | NO |
| Upload media assets | YES | YES | YES | NO | NO |
| Retry transcoding jobs & incident sim | YES | NO | YES | NO | NO |
| Manage user subscriptions & overrides | YES | NO | NO | YES | NO |
| User role management & audit logs | YES | NO | NO | NO | NO |

---

## Project Structure

```text
StreamSphere/
├── apps/
│   ├── web/                    # Next.js 15 frontend (Dashboard, Auth, Catalog, Player, Staff Console)
│   └── api/                    # Node.js Express TypeScript REST API + Vitest/Supertest tests
├── services/
│   └── media-ai/               # Python FastAPI media processing, Pillow thumbnails & recommendations + pytest
├── db/
│   └── migrations/             # PostgreSQL production schema (001_initial_schema.sql) & seed reference
├── docs/
│   ├── StreamSphere_Architecture_Design.pdf
│   ├── StreamSphere_Workflow_Guide.pdf
│   ├── INCIDENT_PLAYBOOK.md
│   ├── RELEASE_NOTES.md
│   ├── postman_collection.json
│   ├── generate_pdfs.py
│   └── generate_thumbnails.py
├── infra/nginx/nginx.conf      # Reverse proxy & security headers
├── .github/workflows/ci.yml    # GitHub Actions CI/CD pipeline
├── docker-compose.yml          # Full-stack containerized environment
├── .env.example                # Safe placeholder environment variables
└── README.md
```

---

## Local Development Setup

### Prerequisites
- Node.js `v20+` (tested on `v22.12.0`)
- Python `3.11+` (tested on `3.13.1`)
- Docker & Docker Compose (optional, for containerized Postgres/Redis/Nginx stack)

### 1. Environment Variables
Copy `.env.example` to `.env` if you want to customize secrets/ports:
```bash
cp .env.example .env
```

### 2. Start Python FastAPI Media & AI Service (`:8000`)
```bash
cd services/media-ai
pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000
```
- Docs: http://localhost:8000/docs

### 3. Start Node.js Express Core API (`:4000`)
```bash
cd apps/api
npm install
npm run dev
```
- Health: http://localhost:4000/health
- Swagger UI: http://localhost:4000/api/docs
- OpenAPI JSON: http://localhost:4000/api/openapi.json

### 4. Start Next.js Frontend (`:3000`)
```bash
cd apps/web
npm install
npm run dev
```
- App URL: http://localhost:3000

### 5. Docker Compose (Full Stack)
```bash
docker compose up --build
```

---

## Pre-Seeded Demo Accounts

| Role | Email | Password | Access Level |
|---|---|---|---|
| **ADMIN** | `admin@streamsphere.io` | `Admin@123!` | Unrestricted full platform access |
| **CONTENT_EDITOR** | `editor@streamsphere.io` | `Editor@123!` | Catalog CRUD & media uploads |
| **MEDIA_OPS** | `ops@streamsphere.io` | `Ops@123!` | Transcoding jobs & incident simulator |
| **SUBSCRIPTION_SUPPORT** | `support@streamsphere.io` | `Support@123!` | Subscription overrides & billing support |
| **VIEWER (Pro)** | `viewer.pro@streamsphere.io` | `Viewer@123!` | Premium 4K HDR (4 concurrent devices) |
| **VIEWER (Free)** | `viewer.free@streamsphere.io` | `Viewer@123!` | Free titles only (1 concurrent device) |
| **VIEWER (Expired)** | `viewer.expired@streamsphere.io` | `Viewer@123!` | Expired plan (blocked from paid content) |

---

## Automated Tests

```bash
# Core API security, RBAC, replay, concurrency & idempotency tests (Vitest + Supertest)
cd apps/api && npm test

# Python FastAPI media validation, processing & recommendations tests (pytest + HTTPX)
cd services/media-ai && pytest -v

# Frontend TypeScript check
cd apps/web && npx tsc --noEmit
```

---

## Documentation & Assessments Coverage

All **15 mandatory Orion LMS assessments** are implemented and documented:
- **Architecture PDF**: [docs/StreamSphere_Architecture_Design.pdf](docs/StreamSphere_Architecture_Design.pdf)
- **Workflow Guide PDF**: [docs/StreamSphere_Workflow_Guide.pdf](docs/StreamSphere_Workflow_Guide.pdf)
- **Incident Playbook (Assessment 15)**: [docs/INCIDENT_PLAYBOOK.md](docs/INCIDENT_PLAYBOOK.md)
- **Release Notes (Assessment 10)**: [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)
- **Postman Collection (Assessment 13)**: [docs/postman_collection.json](docs/postman_collection.json)
- **CI/CD Workflow (Assessment 11)**: [.github/workflows/ci.yml](.github/workflows/ci.yml)

---

## Security & Sandbox Notice

StreamSphere uses synthetic data, public sample MP4 streams, a sandbox payment webhook endpoint, a local email outbox table, and simulated ABR HLS transcoding outputs paired with real Pillow PNG thumbnail rendering. Do not commit `.env` files or real credentials.
