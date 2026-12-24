import hashlib
import os
import time
from pathlib import Path
from typing import Dict, Any, List
from PIL import Image, ImageDraw, ImageFont

ALLOWED_VIDEO_MIMES = {
    "video/mp4",
    "video/webm",
    "video/quicktime",
    "video/x-matroska",
    "application/x-mpegURL",
}
ALLOWED_EXTENSIONS = {".mp4", ".webm", ".mov", ".mkv", ".m3u8"}
MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 * 1024  # 5 GB sandbox limit

# In-memory idempotency cache for processing jobs
_JOB_RESULTS: Dict[str, Dict[str, Any]] = {}


def get_storage_dir() -> Path:
    base = os.getenv("MEDIA_STORAGE_DIR", str(Path(__file__).resolve().parents[4] / "storage"))
    thumb_dir = Path(base) / "thumbnails"
    thumb_dir.mkdir(parents=True, exist_ok=True)
    return Path(base)


def _hex_to_rgb(hex_color: str, fallback=(168, 85, 247)) -> tuple:
    try:
        h = hex_color.lstrip("#")
        if len(h) != 6:
            return fallback
        return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))
    except Exception:
        return fallback


def validate_media_file(filename: str, mime_type: str, file_size_bytes: int) -> Dict[str, Any]:
    ext = Path(filename).suffix.lower()
    errors: List[str] = []
    if ext not in ALLOWED_EXTENSIONS:
        errors.append(f"Unsupported extension '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}")
    if mime_type not in ALLOWED_VIDEO_MIMES:
        errors.append(f"Unsupported MIME type '{mime_type}'. Allowed: {sorted(ALLOWED_VIDEO_MIMES)}")
    if file_size_bytes <= 0:
        errors.append("File size must be greater than 0 bytes.")
    if file_size_bytes > MAX_FILE_SIZE_BYTES:
        errors.append(f"File size exceeds sandbox limit of {MAX_FILE_SIZE_BYTES} bytes.")

    return {
        "valid": len(errors) == 0,
        "extension": ext,
        "mime_type": mime_type,
        "file_size_bytes": file_size_bytes,
        "errors": errors,
    }


def generate_neon_thumbnail(
    content_id: str,
    title: str,
    category: str = "Original",
    subtitle: str = "4K HDR • StreamSphere Original",
    accent_hex: str = "#a855f7",
    secondary_hex: str = "#ff2a6d",
    width: int = 1280,
    height: int = 720,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    storage = get_storage_dir()
    out_path = storage / "thumbnails" / f"{content_id}.png"

    c1 = _hex_to_rgb(accent_hex, (168, 85, 247))      # neon purple default
    c2 = _hex_to_rgb(secondary_hex, (255, 42, 109))   # neon red default
    c3 = (56, 189, 248)                               # sky blue

    img = Image.new("RGB", (width, height), (7, 4, 18))
    draw = ImageDraw.Draw(img, "RGBA")

    # Smooth layered gradient background using horizontal & diagonal bands
    for y in range(0, height, 4):
        ratio = y / max(height - 1, 1)
        r = int(10 + c1[0] * 0.22 * (1 - ratio) + c2[0] * 0.16 * ratio)
        g = int(6 + c1[1] * 0.10 * (1 - ratio) + c3[1] * 0.12 * ratio)
        b = int(24 + c1[2] * 0.30 * (1 - ratio) + c3[2] * 0.25 * ratio)
        draw.rectangle([0, y, width, y + 4], fill=(min(r, 255), min(g, 255), min(b, 255), 255))

    # Glowing orb accents
    draw.ellipse([-120, -140, width // 2 + 120, height // 2 + 140], fill=(*c1, 65))
    draw.ellipse([width // 2 - 40, -100, width + 160, height // 2 + 200], fill=(*c2, 60))
    draw.ellipse([width // 3, height // 3, width + 100, height + 180], fill=(*c3, 50))

    # Subtle geometric rings
    for i in range(3):
        offset = i * 48
        draw.ellipse(
            [width - 520 - offset, 80 - offset, width - 80 + offset, 520 + offset],
            outline=(*c3, 55 - i * 12),
            width=3,
        )

    # Bottom scrim for crisp text legibility
    for y in range(height // 2, height, 4):
        alpha = int(((y - height // 2) / (height // 2)) * 210)
        draw.rectangle([0, y, width, y + 4], fill=(6, 4, 16, min(alpha, 225)))

    try:
        font_lg = ImageFont.truetype("arial.ttf", size=int(height * 0.10))
        font_sm = ImageFont.truetype("arial.ttf", size=int(height * 0.036))
        font_badge = ImageFont.truetype("arial.ttf", size=int(height * 0.028))
    except Exception:
        font_lg = ImageFont.load_default()
        font_sm = ImageFont.load_default()
        font_badge = ImageFont.load_default()

    # Category pill badge
    badge_text = category.upper()
    draw.rounded_rectangle([64, 56, 64 + max(150, len(badge_text) * 20), 104], radius=24, fill=(*c2, 220))
    draw.text((88, 68), badge_text, fill=(255, 255, 255, 255), font=font_badge)

    # Title & subtitle
    draw.text((64, int(height * 0.66)), title[:28], fill=(255, 255, 255, 255), font=font_lg)
    draw.text((64, int(height * 0.80)), subtitle[:56], fill=(186, 230, 253, 255), font=font_sm)

    img.save(out_path, format="PNG")
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

    return {
        "content_id": content_id,
        "thumbnail_filename": f"{content_id}.png",
        "thumbnail_url": f"/thumbnails/{content_id}.png",
        "width": width,
        "height": height,
        "render_ms": elapsed_ms,
        "size_bytes": out_path.stat().st_size,
    }


def process_media_job(
    idempotency_key: str,
    asset_id: str,
    content_id: str,
    title: str,
    category: str,
    filename: str,
    mime_type: str,
    file_size_bytes: int,
    duration_seconds: int,
    accent_hex: str = "#a855f7",
    simulate_failure: bool = False,
) -> Dict[str, Any]:
    # Idempotency check: duplicate job key returns cached deterministic result
    if idempotency_key in _JOB_RESULTS:
        cached = dict(_JOB_RESULTS[idempotency_key])
        cached["idempotent_replay"] = True
        return cached

    validation = validate_media_file(filename, mime_type, file_size_bytes)
    if not validation["valid"]:
        raise ValueError("; ".join(validation["errors"]))

    if simulate_failure:
        raise RuntimeError("Simulated transcoding worker failure (corrupt keyframe / timeout).")

    checksum = hashlib.sha256(f"{asset_id}:{filename}:{file_size_bytes}".encode()).hexdigest()
    thumb = generate_neon_thumbnail(
        content_id=content_id,
        title=title,
        category=category,
        accent_hex=accent_hex,
    )

    renditions = [
        {"profile": "480p", "bitrate_kbps": 1200, "codec": "h264", "storage_key": f"hls/{content_id}/480p.m3u8"},
        {"profile": "720p", "bitrate_kbps": 2800, "codec": "h264", "storage_key": f"hls/{content_id}/720p.m3u8"},
        {"profile": "1080p", "bitrate_kbps": 5500, "codec": "h264", "storage_key": f"hls/{content_id}/1080p.m3u8"},
        {"profile": "2160p", "bitrate_kbps": 14000, "codec": "hevc", "storage_key": f"hls/{content_id}/2160p.m3u8"},
    ]

    result = {
        "idempotency_key": idempotency_key,
        "idempotent_replay": False,
        "asset_id": asset_id,
        "content_id": content_id,
        "status": "COMPLETED",
        "checksum_sha256": checksum,
        "metadata": {
            "duration_seconds": duration_seconds,
            "resolution": "3840x2160",
            "codec": "h264/hevc",
            "audio_codec": "aac",
            "container": validation["extension"].lstrip("."),
        },
        "thumbnail": thumb,
        "renditions": renditions,
        "mode": "sandbox_transcoder_with_real_pillow_thumbnails",
    }
    _JOB_RESULTS[idempotency_key] = result
    return result
