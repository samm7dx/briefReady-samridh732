from __future__ import annotations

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
