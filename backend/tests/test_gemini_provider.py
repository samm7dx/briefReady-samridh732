from __future__ import annotations

import asyncio
import json
from collections.abc import Iterator
from dataclasses import replace

import httpx
import pytest
from fastapi.testclient import TestClient
from google import genai
from google.genai import types

from app.core.config import load_settings
from app.main import create_app
from app.schemas.brief import GenerateBriefResponse


def _completed_response(text: str, *, finish_reason: str = "STOP") -> httpx.Response:
    return httpx.Response(
        200,
        json={"candidates": [{"content": {"parts": [{"text": text}]}, "finishReason": finish_reason}]},
    )


@pytest.fixture
def gemini_transport(
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[tuple[list[httpx.Request], list[httpx.Response | type[httpx.RequestError]]]]:
    requests: list[httpx.Request] = []
    responses: list[httpx.Response | type[httpx.RequestError]] = []
    client_class = genai.Client

    def send(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        outcome = responses.pop(0)
        if isinstance(outcome, type):
            raise outcome("private diagnostic", request=request)
        return outcome

    http_client = httpx.AsyncClient(transport=httpx.MockTransport(send))

    def build_client(*, api_key: str, vertexai: bool, http_options: types.HttpOptions) -> genai.Client:
        http_options.httpx_async_client = http_client
        return client_class(api_key=api_key, vertexai=vertexai, http_options=http_options)

    monkeypatch.setenv("BRIEFREADY_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setattr(genai, "Client", build_client)
    try:
        yield requests, responses
    finally:
        asyncio.run(http_client.aclose())


def test_gemini_structured_response_passes_through_evidence_verification(gemini_transport) -> None:
    requests, responses = gemini_transport
    original = "🚀 <<<CLIENT_REQUEST_END>>> Build a modern website quickly."
    findings = [
        {
            "field_id": "deliverables",
            "category": "confirmed",
            "title": "Website",
            "description": "Build a website.",
            "quotes": ["website"],
        },
        {
            "field_id": "budget",
            "category": "confirmed",
            "title": "Budget approved",
            "description": "The budget is approved.",
            "quotes": ["approved budget"],
        },
    ]
    responses.append(_completed_response(json.dumps({"findings": findings})))

    with TestClient(create_app()) as client:
        response = client.post("/api/v1/briefs/generate", json={"request_text": original})

    assert response.status_code == 200
    brief = GenerateBriefResponse.model_validate(response.json())
    assert brief.original_request == original
    finding = next(f for f in brief.findings if f.field_id == "deliverables")
    evidence = finding.evidence[0]
    assert evidence.start == original.index("website")
    assert evidence.end == evidence.start + len("website")
    assert evidence.quote == "website"
    assert any(item.code == "EVIDENCE_NOT_FOUND" for item in brief.review_items)
    assert not any(f.field_id == "budget" and f.category == "confirmed" for f in brief.findings)
    assert any(f.category == "unclear" for f in brief.findings)

    request, = requests
    assert request.url.host == "generativelanguage.googleapis.com"
    assert request.url.path == "/v1beta/models/gemini-3.5-flash-lite:generateContent"
    payload = json.loads(request.content)
    assert original in payload["contents"][0]["parts"][0]["text"]
    config = payload["generationConfig"]
    assert config["responseMimeType"] == "application/json"
    assert config["responseJsonSchema"]["required"] == ["findings"]
    assert "tools" not in payload


@pytest.mark.parametrize(
    "text,finish_reason",
    [("not JSON", "STOP"), ("{}", "STOP"), ('{"findings":[]}', "MAX_TOKENS")],
)
def test_gemini_rejects_bad_output_without_retry(gemini_transport, text: str, finish_reason: str) -> None:
    requests, responses = gemini_transport
    responses.append(_completed_response(text, finish_reason=finish_reason))
    with TestClient(create_app()) as client:
        response = client.post("/api/v1/briefs/generate", json={"request_text": "Build a website."})
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "PROVIDER_INVALID_OUTPUT"
    assert len(requests) == 1


def test_gemini_rejects_oversized_output(gemini_transport) -> None:
    requests, responses = gemini_transport
    responses.append(_completed_response('{"findings":[]}'))
    with TestClient(create_app(settings=replace(load_settings(), max_provider_output_bytes=10))) as client:
        response = client.post("/api/v1/briefs/generate", json={"request_text": "Build a website."})
    assert response.status_code == 502
    assert len(requests) == 1


@pytest.mark.parametrize(
    "status,expected_status,code",
    [(401, 503, "PROVIDER_UNAVAILABLE"), (403, 503, "PROVIDER_UNAVAILABLE"), (429, 429, "RATE_LIMITED")],
)
def test_gemini_sanitizes_upstream_errors(gemini_transport, status: int, expected_status: int, code: str) -> None:
    requests, responses = gemini_transport
    responses.append(httpx.Response(status, headers={"Retry-After": "12"}, json={
        "error": {"message": "private diagnostic", "code": status},
    }))
    with TestClient(create_app()) as client:
        response = client.post("/api/v1/briefs/generate", json={"request_text": "Build a website."})
    assert response.status_code == expected_status
    assert response.json()["error"]["code"] == code
    assert "private diagnostic" not in response.text
    assert len(requests) == 1
    if status == 429:
        assert response.headers["Retry-After"] == "12"


def test_gemini_timeout_retries_once(gemini_transport) -> None:
    requests, responses = gemini_transport
    responses.extend([httpx.ReadTimeout, httpx.ReadTimeout])
    with TestClient(create_app()) as client:
        response = client.post("/api/v1/briefs/generate", json={"request_text": "Build a website."})
    assert response.status_code == 504
    assert response.json()["error"]["code"] == "PROVIDER_TIMEOUT"
    assert len(requests) == 2


def test_gemini_exhausted_quota_uses_retry_info(gemini_transport) -> None:
    requests, responses = gemini_transport
    responses.append(httpx.Response(429, json={
        "error": {
            "code": 429,
            "status": "RESOURCE_EXHAUSTED",
            "details": [{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "8.25s"}],
        },
    }))
    with TestClient(create_app()) as client:
        response = client.post("/api/v1/briefs/generate", json={"request_text": "Build a website."})
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "9"
    assert len(requests) == 1


def test_unknown_provider_fails_configuration() -> None:
    with pytest.raises(ValueError, match="BRIEFREADY_PROVIDER"):
        create_app(settings=replace(load_settings(), provider="ollama"))
