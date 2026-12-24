import time
from fastapi import APIRouter, HTTPException
from app.schemas import ApiResponse, MediaProcessRequest, MediaValidateRequest, ThumbnailRequest
from app.services.processor import generate_neon_thumbnail, process_media_job, validate_media_file

router = APIRouter(prefix="/v1/media", tags=["Media Processing"])


@router.post("/validate", response_model=ApiResponse)
def validate_upload(req: MediaValidateRequest):
    result = validate_media_file(req.filename, req.mime_type, req.file_size_bytes)
    return ApiResponse(success=result["valid"], data=result)


@router.post("/thumbnail", response_model=ApiResponse)
def create_thumbnail(req: ThumbnailRequest):
    result = generate_neon_thumbnail(
        content_id=req.content_id,
        title=req.title,
        category=req.category,
        subtitle=req.subtitle,
        accent_hex=req.accent_hex,
        secondary_hex=req.secondary_hex,
        width=req.width,
        height=req.height,
    )
    return ApiResponse(success=True, data=result)


@router.post("/process", response_model=ApiResponse)
def process_media(req: MediaProcessRequest):
    try:
        result = process_media_job(
            idempotency_key=req.idempotency_key,
            asset_id=req.asset_id,
            content_id=req.content_id,
            title=req.title,
            category=req.category,
            filename=req.filename,
            mime_type=req.mime_type,
            file_size_bytes=req.file_size_bytes,
            duration_seconds=req.duration_seconds,
            accent_hex=req.accent_hex,
            simulate_failure=req.simulate_failure,
        )
        return ApiResponse(success=True, data=result)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/benchmark", response_model=ApiResponse)
def benchmark_pipeline():
    t0 = time.perf_counter()
    res = generate_neon_thumbnail(
        content_id="_benchmark_sample",
        title="Benchmark Frame",
        category="Diagnostics",
        width=640,
        height=360,
    )
    total_ms = round((time.perf_counter() - t0) * 1000, 2)
    return ApiResponse(success=True, data={"thumbnail_render_ms": res["render_ms"], "total_ms": total_ms, "status": "ok"})
