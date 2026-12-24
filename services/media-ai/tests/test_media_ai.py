from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_endpoint():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_validate_valid_and_invalid_media():
    ok = client.post("/v1/media/validate", json={
        "filename": "neon_odyssey.mp4",
        "mime_type": "video/mp4",
        "file_size_bytes": 1024000,
    })
    assert ok.status_code == 200
    assert ok.json()["data"]["valid"] is True

    bad = client.post("/v1/media/validate", json={
        "filename": "malware.exe",
        "mime_type": "application/octet-stream",
        "file_size_bytes": 500,
    })
    assert bad.status_code == 200
    assert bad.json()["data"]["valid"] is False
    assert len(bad.json()["data"]["errors"]) >= 2


def test_process_media_idempotency_and_failure():
    payload = {
        "idempotency_key": "pytest-job-key-001",
        "asset_id": "asset-1",
        "content_id": "pytest-content-1",
        "title": "Pytest Neon Film",
        "category": "Sci-Fi",
        "filename": "film.mp4",
        "mime_type": "video/mp4",
        "file_size_bytes": 2048000,
        "duration_seconds": 3600,
    }
    first = client.post("/v1/media/process", json=payload)
    assert first.status_code == 200
    assert first.json()["data"]["idempotent_replay"] is False
    assert len(first.json()["data"]["renditions"]) == 4

    second = client.post("/v1/media/process", json=payload)
    assert second.status_code == 200
    assert second.json()["data"]["idempotent_replay"] is True

    fail = client.post("/v1/media/process", json={**payload, "idempotency_key": "pytest-fail-key", "simulate_failure": True})
    assert fail.status_code == 500


def test_recommendations_cold_start_and_personalized():
    catalog = [
        {"id": "c1", "title": "Cyber Pulse", "category": "Sci-Fi", "genres": ["Cyberpunk", "Action"], "views_count": 5000, "rating_avg": 4.8},
        {"id": "c2", "title": "Velvet Horizon", "category": "Drama", "genres": ["Mystery"], "views_count": 3000, "rating_avg": 4.5},
        {"id": "c3", "title": "Quantum Drift", "category": "Sci-Fi", "genres": ["Space", "Action"], "views_count": 4200, "rating_avg": 4.9},
    ]
    cold = client.post("/v1/recommendations", json={"user_id": "new-user", "catalog": catalog, "watch_history": []})
    assert cold.status_code == 200
    assert cold.json()["data"]["strategy"] == "cold_start_trending_fallback"

    pers = client.post("/v1/recommendations", json={
        "user_id": "u1",
        "catalog": catalog,
        "watch_history": [{"content_id": "c1", "progress_pct": 100, "completed": True, "category": "Sci-Fi", "genres": ["Action"]}],
    })
    assert pers.status_code == 200
    assert pers.json()["data"]["strategy"] == "personalized_content_affinity"
    assert pers.json()["data"]["items"][0]["id"] == "c3"
