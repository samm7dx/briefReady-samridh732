from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.schemas.brief import (
    ClientQuestion,
    Deliverable,
    Evidence,
    EvidenceKind,
    Finding,
    FindingCategory,
    FindingState,
    GenerateBriefRequest,
    GenerateBriefResponse,
)


def _sample_response_dict() -> dict:
    return {
        "contract_version": "1.0.0",
        "original_request": "Build a modern website quickly.",
        "client_language": "en",
        "output_language": "en",
        "question_language": "en",
        "findings": [
            {
                "id": "f-website",
                "category": "confirmed",
                "state": "verified",
                "field_id": "deliverables",
                "title": "Website requested",
                "description": "The request asks for a website.",
                "rationale": "Explicitly names a website.",
                "evidence": [
                    {
                        "kind": "source_quote",
                        "quote": "website",
                        "start": 15,
                        "end": 22,
                        "source": "original_request",
                    }
                ],
                "conflict_group_id": None,
            },
            {
                "id": "f-modern",
                "category": "unclear",
                "state": "needs_review",
                "field_id": "features_constraints",
                "title": "Style direction is vague",
                "description": "“Modern” has no agreed visual examples or criteria.",
                "rationale": "Request concrete references.",
                "evidence": [
                    {
                        "kind": "source_quote",
                        "quote": "modern",
                        "start": 8,
                        "end": 14,
                        "source": "original_request",
                    }
                ],
                "conflict_group_id": None,
            },
            {
                "id": "f-pages",
                "category": "missing",
                "state": "needs_review",
                "field_id": "pages_scope",
                "title": "Pages and scope",
                "description": "To be confirmed",
                "rationale": "No page count stated.",
                "evidence": [
                    {
                        "kind": "catalogue",
                        "quote": None,
                        "start": None,
                        "end": None,
                        "source": "catalogue",
                    }
                ],
                "conflict_group_id": None,
            },
        ],
        "editable_brief": {
            "title": "Project brief",
            "draft_label": "Draft — review before sharing",
            "fields": [
                {
                    "id": "bf-deliverable",
                    "label": "Deliverable",
                    "value": "Website",
                    "status": "confirmed",
                    "source_finding_ids": ["f-website"],
                }
            ],
            "deliverable_ids": ["d-website"],
            "question_ids": ["q-pages"],
        },
        "deliverables": [
            {
                "id": "d-website",
                "title": "Build the requested website",
                "description": "Website is explicitly requested.",
                "source_finding_ids": ["f-website"],
                "kind": "confirmed_scope",
                "initial_checked": False,
            }
        ],
        "client_questions": [
            {
                "id": "q-pages",
                "text": "Which pages must the website include?",
                "linked_finding_ids": ["f-pages"],
                "priority": "P1",
                "priority_reason": "Blocks scope and estimation.",
            }
        ],
        "review_items": [],
    }


def test_valid_request_and_response_contracts() -> None:
    req = GenerateBriefRequest.model_validate(
        {
            "request_text": "Build a modern website quickly.",
            "client_language": "en",
            "output_language": "en",
            "question_language": "en",
        }
    )
    assert req.request_text == "Build a modern website quickly."
    resp = GenerateBriefResponse.model_validate(_sample_response_dict())
    assert resp.contract_version == "1.0.0"


def test_extra_fields_forbidden() -> None:
    with pytest.raises(ValidationError):
        GenerateBriefRequest.model_validate({"request_text": "Build site", "unexpected": True})

    data = _sample_response_dict()
    data["extra_key"] = "nope"
    with pytest.raises(ValidationError):
        GenerateBriefResponse.model_validate(data)


@pytest.mark.parametrize("bad_state", ["candidate", "needs_review", "user_edited"])
def test_confirmed_finding_requires_verified_state(bad_state: str) -> None:
    data = _sample_response_dict()["findings"][0]
    data["state"] = bad_state
    with pytest.raises(ValidationError):
        Finding.model_validate(data)


def test_unclear_user_edited_allowed_and_missing_rules_enforced() -> None:
    unclear = _sample_response_dict()["findings"][1]
    unclear["state"] = "user_edited"
    assert Finding.model_validate(unclear).state == FindingState.USER_EDITED

    missing = _sample_response_dict()["findings"][2]
    missing["state"] = "verified"
    with pytest.raises(ValidationError):
        Finding.model_validate(missing)

    with pytest.raises(ValidationError):
        Evidence.model_validate(
            {
                "kind": EvidenceKind.CATALOGUE,
                "quote": "invented",
                "start": 0,
                "end": 8,
                "source": "catalogue",
            }
        )


def test_cross_reference_and_offset_mismatch_rejected() -> None:
    # Question cannot link to confirmed finding
    data = _sample_response_dict()
    data["client_questions"][0]["linked_finding_ids"] = ["f-website"]
    with pytest.raises(ValidationError):
        GenerateBriefResponse.model_validate(data)

    # Deliverable cannot reference unknown finding
    data2 = _sample_response_dict()
    data2["deliverables"][0]["source_finding_ids"] = ["f-unknown"]
    with pytest.raises(ValidationError):
        GenerateBriefResponse.model_validate(data2)

    # Mismatched span quote rejected
    data3 = _sample_response_dict()
    data3["findings"][0]["evidence"][0]["start"] = 16
    with pytest.raises(ValidationError):
        GenerateBriefResponse.model_validate(data3)
