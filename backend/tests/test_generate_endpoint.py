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


def test_guided_jacket_brief_preserves_answers_and_asks_only_for_missing_currency() -> None:
    text = "\n\n".join([
        "Client discovery answers",
        "What are you planning?\nBusiness website",
        "What should people be able to do?\nBrowse catalogue, Payments, Product customisation",
        "What can visitors browse?\n🧥 Thrifted jackets sourced from outside India",
        "Who will supply the content?\nI will supply all content",
        "Which pages must be included at launch?\nNo",
        "What should be in the first release?\nProduct listings and item details, Product customisation",
        "What budget should we plan around?\n10000",
        "What should work before you approve it?\nTesting",
    ])
    client = TestClient(create_app(provider=MockStructuredBriefProvider()))

    def generate(source: str) -> GenerateBriefResponse:
        result = client.post("/api/v1/briefs/generate", json={"request_text": source})
        assert result.status_code == 200
        return GenerateBriefResponse.model_validate(result.json())

    result = generate(text)
    confirmed = {item.field_id for item in result.findings if item.category == "confirmed"}
    assert {"features_constraints", "pages_scope", "content_assets"} <= confirmed
    assert "definition_of_done" not in confirmed
    assert any(question.text == "What currency is that budget in?" for question in result.client_questions)
    assert not any("supply the text" in question.text for question in result.client_questions)
    assert not any(question.id == "q-pages-scope" for question in result.client_questions)
    assert any(question.text == "What should a user be able to finish in the final test?" for question in result.client_questions)
    for item in result.findings:
        for evidence in item.evidence:
            if evidence.kind == "source_quote":
                assert text[evidence.start:evidence.end] == evidence.quote

    clarified = generate(text + "\n\nWhat currency is that budget in?\nINR")
    budget = next(field for field in clarified.editable_brief.fields if field.id == "bf-budget")
    assert budget.status == "confirmed"
    assert "10000" in budget.value and "INR" in budget.value
    assert not any(question.id == "q-budget" for question in clarified.client_questions)


def test_structured_reservation_answers_keep_quote_offsets_and_surface_applicable_gaps() -> None:
    client = TestClient(create_app(provider=MockStructuredBriefProvider()))
    entries = [
        {"question_id": "project", "question": "Pick your project category", "answer": "Online store"},
        {"question_id": "features", "question": "Choose what shoppers can do", "answer": "Bookings"},
        {"question_id": "bookings", "question": "When should the hold start?", "answer": "Hold before paying"},
        {"question_id": "holdVisibility", "question": "What should shoppers see?", "answer": "Show it as reserved\n\n🧥 Keep the photo visible."},
    ]

    def payload() -> dict:
        transcript = "\n\n".join(["Client discovery answers", *(f"{entry['question']}\n{entry['answer']}" for entry in entries)])
        return {"request_text": transcript, "guided_answers": {"version": 1, "answers": entries}}

    result = client.post("/api/v1/briefs/generate", json=payload())
    assert result.status_code == 200
    brief = GenerateBriefResponse.model_validate(result.json())
    visibility = next(f for f in brief.findings if f.title == "Availability during a hold")
    quote = visibility.evidence[0]
    assert brief.original_request[quote.start:quote.end] == entries[-1]["answer"]
    assert any(q.id == "q-reservation-expiry" for q in brief.client_questions)
    assert not any(q.id == "q-reservation-deposit" for q in brief.client_questions)

    entries.extend([
        {"question_id": "holdDuration", "question": "When should it expire?", "answer": "30 minutes"},
        {"question_id": "reservationTest", "question": "How do we test this?", "answer": "After 30 minutes without purchase, the item becomes available again."},
    ])
    result = client.post("/api/v1/briefs/generate", json=payload())
    assert result.status_code == 200
    brief = GenerateBriefResponse.model_validate(result.json())
    assert not any(q.id == "q-reservation-expiry" for q in brief.client_questions)
    assert any(f.title == "Reservation acceptance check" and f.category == "confirmed" for f in brief.findings)

    malformed = payload()
    malformed["request_text"] = "Other text"
    assert client.post("/api/v1/briefs/generate", json=malformed).status_code == 422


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
