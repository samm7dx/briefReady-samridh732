from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app
from app.providers.mock import MockStructuredBriefProvider
from app.schemas.brief import FindingCategory, GenerateBriefResponse
from app.schemas.errors import ErrorResponse


def test_generate_endpoint_success_on_sample_request() -> None:
    app = create_app(provider=MockStructuredBriefProvider(scenario="auto"))
    client = TestClient(app)

    res = client.post(
        "/api/v1/briefs/generate",
        json={
            "request_text": "Build a modern website quickly.",
            "client_language": "en",
            "output_language": "en",
            "question_language": "en",
        },
    )
    assert res.status_code == 200
    parsed = GenerateBriefResponse.model_validate(res.json())
    assert parsed.original_request == "Build a modern website quickly."
    assert parsed.editable_brief.draft_label == "Draft — review before sharing"
    assert any(f.category == FindingCategory.CONFIRMED and f.field_id == "deliverables" for f in parsed.findings)
    assert any(f.category == FindingCategory.UNCLEAR for f in parsed.findings)
    assert any(f.category == FindingCategory.MISSING for f in parsed.findings)


def test_generate_endpoint_preserves_unicode_and_non_bmp_offsets() -> None:
    text = "🚀 Build a modern website quickly 🎉"
    app = create_app(provider=MockStructuredBriefProvider(scenario="auto"))
    client = TestClient(app)

    res = client.post("/api/v1/briefs/generate", json={"request_text": text})
    assert res.status_code == 200
    parsed = GenerateBriefResponse.model_validate(res.json())
    assert parsed.original_request == text
    website_finding = next(f for f in parsed.findings if f.field_id == "deliverables")
    ev = website_finding.evidence[0]
    assert ev.start is not None and ev.end is not None
    assert text[ev.start:ev.end] == "website"


def test_generate_endpoint_input_validation_errors() -> None:
    app = create_app(provider=MockStructuredBriefProvider(scenario="auto"))
    client = TestClient(app)

    # Empty / whitespace -> 400 INVALID_INPUT
    for bad in ("", "   \n\t "):
        res = client.post("/api/v1/briefs/generate", json={"request_text": bad})
        assert res.status_code == 400
        err = ErrorResponse.model_validate(res.json())
        assert err.error.code == "INVALID_INPUT"
        assert err.error.retryable is False

    # Oversized -> 413 INPUT_TOO_LARGE
    res_big = client.post("/api/v1/briefs/generate", json={"request_text": "a" * 12_001})
    assert res_big.status_code == 413
    assert ErrorResponse.model_validate(res_big.json()).error.code == "INPUT_TOO_LARGE"

    # Unknown field / bad language tag -> 422 INVALID_REQUEST
    res_extra = client.post("/api/v1/briefs/generate", json={"request_text": "Build site", "unknown": 1})
    assert res_extra.status_code == 422
    assert ErrorResponse.model_validate(res_extra.json()).error.code == "INVALID_REQUEST"

    res_lang = client.post("/api/v1/briefs/generate", json={"request_text": "Build site", "client_language": "123!"})
    assert res_lang.status_code == 422
    assert ErrorResponse.model_validate(res_lang.json()).error.code == "INVALID_REQUEST"


def test_generate_endpoint_provider_error_mappings() -> None:
    cases = [
        ("malformed_output", 502, "PROVIDER_INVALID_OUTPUT", False),
        ("unavailable", 503, "PROVIDER_UNAVAILABLE", True),
        ("timeout", 504, "PROVIDER_TIMEOUT", True),
        ("rate_limited", 429, "RATE_LIMITED", True),
    ]
    for scenario, status, code, retryable in cases:
        app = create_app(provider=MockStructuredBriefProvider(scenario=scenario))  # type: ignore[arg-type]
        client = TestClient(app)
        res = client.post("/api/v1/briefs/generate", json={"request_text": "Build a website."})
        assert res.status_code == status
        err = ErrorResponse.model_validate(res.json())
        assert err.error.code == code
        assert err.error.retryable is retryable
        if status == 429:
            assert res.headers.get("Retry-After") == "15"
