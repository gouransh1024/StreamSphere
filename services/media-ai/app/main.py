import uuid
import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.routers import media, recommendations
from app.services.processor import get_storage_dir

app = FastAPI(
    title="StreamSphere Media AI & Processing Service",
    version="1.0.0",
    description="Python FastAPI service for media validation, metadata extraction, Pillow thumbnail generation, retry-safe job orchestration, personalized recommendations, and viewing analytics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

METRICS = {"requests_total": 0, "errors_total": 0, "started_at": time.time()}


@app.middleware("http")
async def add_request_id_and_metrics(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
    METRICS["requests_total"] += 1
    try:
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response
    except Exception:
        METRICS["errors_total"] += 1
        raise


storage_dir = get_storage_dir()
app.mount("/thumbnails", StaticFiles(directory=str(storage_dir / "thumbnails")), name="thumbnails")

app.include_router(media.router)
app.include_router(recommendations.router)


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok", "service": "streamsphere-media-ai", "uptime_seconds": round(time.time() - METRICS["started_at"], 2)}


@app.get("/ready", tags=["Health"])
def ready():
    return {"ready": True, "storage_writable": (storage_dir / "thumbnails").exists()}


@app.get("/metrics", tags=["Health"])
def metrics():
    return METRICS
