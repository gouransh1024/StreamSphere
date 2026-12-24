from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional


class MediaValidateRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    mime_type: str = Field(..., min_length=3)
    file_size_bytes: int = Field(..., ge=0)
    checksum_sha256: Optional[str] = None


class MediaProcessRequest(BaseModel):
    idempotency_key: str = Field(..., min_length=4, max_length=120)
    asset_id: str
    content_id: str
    title: str = Field(..., min_length=1, max_length=200)
    category: str = "Sci-Fi"
    filename: str
    mime_type: str = "video/mp4"
    file_size_bytes: int = Field(..., gt=0)
    duration_seconds: int = Field(default=5400, gt=0)
    accent_hex: str = "#a855f7"
    simulate_failure: bool = False


class ThumbnailRequest(BaseModel):
    content_id: str
    title: str
    category: str = "Original"
    subtitle: str = "4K HDR • StreamSphere Original"
    accent_hex: str = "#a855f7"
    secondary_hex: str = "#ff2a6d"
    width: int = Field(default=1280, ge=320, le=1920)
    height: int = Field(default=720, ge=180, le=1080)


class CatalogItem(BaseModel):
    id: str
    title: str
    category: str
    genres: List[str] = Field(default_factory=list)
    required_plan_id: str = "free"
    views_count: int = 0
    rating_avg: float = 4.5
    duration_seconds: int = 3600
    release_year: int = 2026


class WatchHistoryItem(BaseModel):
    content_id: str
    progress_pct: float = Field(ge=0, le=100)
    completed: bool = False
    category: str = ""
    genres: List[str] = Field(default_factory=list)


class RecommendationRequest(BaseModel):
    user_id: str
    catalog: List[CatalogItem]
    watch_history: List[WatchHistoryItem] = Field(default_factory=list)
    limit: int = Field(default=8, ge=1, le=50)


class AnalyticsRequest(BaseModel):
    catalog: List[CatalogItem]
    watch_history: List[WatchHistoryItem] = Field(default_factory=list)
    active_sessions_count: int = 0
    failed_jobs_count: int = 0


class ApiResponse(BaseModel):
    success: bool = True
    data: Any
    meta: Dict[str, Any] = Field(default_factory=dict)
