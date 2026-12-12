import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.providers.mock import MockStructuredBriefProvider


@pytest.fixture
def client():
    return TestClient(create_app(provider=MockStructuredBriefProvider()))


@pytest.mark.parametrize(("first", "second", "key"), [
    ("hold before payment", "only reserve after payment", "hold"),
    ("online payments only", "cash payments only", "payment"),
    ("only staff can approve requests", "all users can approve requests", "access-approve-request"),
])
def test_workflow_rule_requires_confirmation_and_updates_the_brief(client, first, second, key):
    source = f"🧥 Build a website. {first}; {second}."
    request = {"request_text": source}
    result = client.post("/api/v1/briefs/generate", json=request)
    assert result.status_code == 200, result.text
    initial = result.json()
    pending = next(item for item in initial["findings"] if item["conflict_group_id"] == f"cg-workflow-{key}")
    assert pending["category"] == "unclear"
    assert [source[item["start"]:item["end"]] for item in pending["evidence"]] == [first, second]
    field_id = f"bf-workflow-{key}"
    assert next(item for item in initial["editable_brief"]["fields"] if item["id"] == field_id)["value"] == "To be confirmed"

    choice = {k: pending["evidence"][1][k] for k in ("quote", "start", "end")}
    resolution = {"conflict_id": pending["conflict_group_id"], **choice}
    result = client.post("/api/v1/briefs/generate", json={**request, "workflow_resolutions": [resolution]})
    assert result.status_code == 200, result.text
    updated = result.json()
    assert updated["original_request"] == source
    selected = next(item for item in updated["findings"] if item["id"] == f"f-resolved-workflow-{key}")
    assert selected["category"] == "confirmed"
    assert selected["evidence"] == [pending["evidence"][1]]
    assert not any(item["conflict_group_id"] == pending["conflict_group_id"] for item in updated["findings"])
    assert next(item for item in updated["editable_brief"]["fields"] if item["id"] == field_id)["value"] == second
    assert any(item["description"] == second for item in updated["deliverables"])
    assert not any(selected["id"] in question["linked_finding_ids"] for question in updated["client_questions"])
    assert any(item["field_id"] == "deliverables" and item["category"] == "confirmed" for item in updated["findings"])

    stale = client.post("/api/v1/briefs/generate", json={
        "request_text": "Updated. " + source, "workflow_resolutions": [resolution],
    })
    assert stale.status_code == 422
    assert stale.json()["error"]["code"] == "INVALID_REQUEST"

    prefix = "🧵 Updated. "
    carried = {**resolution, "start": choice["start"] + len(prefix), "end": choice["end"] + len(prefix),
               "previous_alternative": first}
    result = client.post("/api/v1/briefs/generate", json={
        "request_text": prefix + source, "workflow_resolutions": [carried],
    })
    assert result.status_code == 200
    assert next(item for item in result.json()["editable_brief"]["fields"] if item["id"] == field_id)["value"] == second

    result = client.post("/api/v1/briefs/generate", json={
        "request_text": prefix + source.replace(first, "Other wording"),
        "workflow_resolutions": [carried],
    })
    assert result.status_code == 200
    assert not any(item["id"] == selected["id"] for item in result.json()["findings"])


@pytest.mark.parametrize("source", [
    "Build a website. Hold before payment for members; only reserve after payment for guests.",
    "Build a website. Do not hold before payment. Only reserve after payment.",
    "Build a website. Only staff can edit requests. All users can view requests.",
    "Build a website. Accept cash and online payments.",
    "Build a website. Product A: hold before payment. Product B: only reserve after payment.",
    "Build a website. Store pickup: cash payments only. Delivery: online payments only.",
    "Build a website. Never accept cash payments only. Online payments only.",
    "Build a website. Online payments only; cash only is an old rule that was replaced.",
])
def test_compatible_or_scoped_rules_do_not_raise_conflicts(client, source):
    result = client.post("/api/v1/briefs/generate", json={"request_text": source})
    assert result.status_code == 200, result.text
    assert not any(item["id"].startswith("f-conflict-workflow-") for item in result.json()["findings"])
