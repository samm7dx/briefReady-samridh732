from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.schemas.errors import ErrorResponse


def test_health_endpoint_and_cors() -> None:
    app = create_app(
        settings=Settings(
            env="test",
            provider="mock",
            cors_origins=("http://localhost:3000",),
        )
    )
    client = TestClient(app)
    res = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert res.status_code == 200
    body = res.json()
    assert body == {
        "status": "ok",
        "version": "0.1.0",
        "contract_version": "1.0.0",
        "provider": "mock",
    }
    assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_static_frontend_and_api_share_one_origin(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<title>BriefReady</title>", encoding="utf-8")
    asset = tmp_path / "_next" / "static" / "app.js"
    asset.parent.mkdir(parents=True)
    asset.write_text("console.log('BriefReady')", encoding="utf-8")
    app = create_app(
        settings=Settings(
            env="production",
            provider="mock",
            cors_origins=(),
            static_dir=str(tmp_path),
        )
    )

    with TestClient(app) as client:
        assert client.get("/").text == "<title>BriefReady</title>"
        assert client.get("/_next/static/app.js").text == "console.log('BriefReady')"
        assert client.get("/health").json()["provider"] == "mock"
        result = client.post(
            "/api/v1/briefs/generate",
            json={"request_text": "Build a modern website quickly."},
        )

    assert result.status_code == 200
    assert result.json()["original_request"] == "Build a modern website quickly."


def test_oversized_content_length_returns_413_error_envelope() -> None:
    app = create_app()
    client = TestClient(app)
    res = client.post(
        "/health",
        content=b"{}",
        headers={"Content-Length": str(60 * 1024)},
    )
    assert res.status_code == 413
    parsed = ErrorResponse.model_validate(res.json())
    assert parsed.error.code == "INPUT_TOO_LARGE"
    assert parsed.error.retryable is False
