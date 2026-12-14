import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.providers.mock import MockStructuredBriefProvider
from app.schemas.brief import CandidateFinding
from app.services.evidence import verify_candidate_findings


@pytest.fixture
def client():
    return TestClient(create_app(provider=MockStructuredBriefProvider()))


@pytest.mark.parametrize(("source", "question"), [
    ("Build a student portal. Learners upload assignments.", "q-technical-file-formats"),
    ("Build a property portal. Visitors search the archive.", "q-technical-search"),
    ("Build a museum website. Import existing records.", "q-technical-migration"),
    ("Build a volunteer portal. Send email reminders.", "q-technical-notification"),
    ("Build a support site. Integrate with our ticketing tool.", "q-technical-integration"),
    ("Build a public library website with keyboard navigation.", "q-technical-accessibility"),
])
def test_cross_domain_questions_point_to_the_exact_statement(client, source, question):
    for route in ("technical-discovery", "generate"):
        response = client.post(f"/api/v1/briefs/{route}", json={"request_text": source})
        assert response.status_code == 200, response.text
        result = response.json()
        item = next(q for q in result["client_questions"] if q["id"] == question)
        supporting = next(f for f in result["findings"] if f["id"] == item["linked_finding_ids"][0])
        assert supporting["category"] == "unclear"
        quote = supporting["evidence"][0]
        assert source[quote["start"]:quote["end"]] == quote["quote"]


def test_one_answer_does_not_confirm_another_open_decision(client):
    source = "Build a university portal. Students upload assignments. Accept PDF files."
    response = client.post("/api/v1/briefs/generate", json={"request_text": source})
    assert response.status_code == 200, response.text
    result = response.json()
    fields = {field["id"]: field for field in result["editable_brief"]["fields"]}
    assert fields["bf-technical-file-formats"]["value"] == "Accept PDF files"
    assert fields["bf-technical-file-formats"]["status"] == "confirmed"
    assert fields["bf-technical-file-limits"]["status"] == "to_be_confirmed"
    assert "q-technical-file-formats" not in {question["id"] for question in result["client_questions"]}


def test_technical_discovery_ignores_ui_prompt_negation_and_speculation(client):
    entries = [
        {"question_id": "idea", "question": "Will people upload documents?", "answer": "A portfolio. No file uploads. Maybe add sign-in. Should we export reports?"},
    ]
    source = "\n\n".join(["Client discovery answers", *(f"{entry['question']}\n{entry['answer']}" for entry in entries)])
    response = client.post("/api/v1/briefs/technical-discovery", json={
        "request_text": source, "guided_answers": {"version": 1, "answers": entries},
    })
    assert response.status_code == 200, response.text
    assert response.json()["client_questions"] == []


def test_technical_answer_becomes_a_sourced_brief_field(client):
    entries = [
        {"question_id": "idea", "question": "What should this project help people do?", "answer": "Students upload assignments."},
        {"question_id": "followup-technical-file-limits", "question": "What is the maximum size per uploaded file?", "answer": "10 MB per file"},
    ]
    source = "\n\n".join(["Client discovery answers", *(f"{entry['question']}\n{entry['answer']}" for entry in entries)])
    response = client.post("/api/v1/briefs/generate", json={
        "request_text": source, "guided_answers": {"version": 1, "answers": entries},
    })
    assert response.status_code == 200, response.text
    result = response.json()
    field = next(f for f in result["editable_brief"]["fields"] if f["id"] == "bf-technical-file-limits")
    assert field["value"] == "10 MB per file"
    assert field["status"] == "confirmed"
    assert "q-technical-file-limits" not in {q["id"] for q in result["client_questions"]}


def test_provider_cannot_use_question_copy_or_publish_unsupported_wording():
    source = "Do customers need Google login?\nCustomers create an account."
    answer = "Customers create an account."
    candidates = [
        CandidateFinding(field_id="features_constraints", category="confirmed", title="Google login", description="Customers use Google login", quotes=["Google login"]),
        CandidateFinding(field_id="features_constraints", category="confirmed", title="Paid membership", description="Customers pay to create an account", quotes=[answer]),
    ]
    results = verify_candidate_findings(
        source, candidates, answer_sections=[(source.index(answer), answer)], extractive=True,
    )
    assert len(results.findings) == 1
    assert results.findings[0].category == "unclear"
    assert results.findings[0].description == answer
    assert results.findings[0].title == "Features constraints"
    assert {item.code for item in results.review_items} == {"EVIDENCE_NOT_FOUND", "SEMANTIC_REVIEW"}


def test_provider_cannot_confirm_a_tentative_option_by_quoting_a_fragment():
    source = "We might use Google login."
    candidate = CandidateFinding(
        field_id="features_constraints", category="confirmed", title="Sign in",
        description="use Google login", quotes=["use Google login"],
    )
    results = verify_candidate_findings(source, [candidate], extractive=True)
    assert results.findings[0].category == "unclear"
