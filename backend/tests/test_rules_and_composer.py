from __future__ import annotations

from app.schemas.brief import (
    Evidence,
    EvidenceKind,
    Finding,
    FindingCategory,
    FindingState,
    GenerateBriefRequest,
)
from app.services.composer import compose_brief_response
from app.services.input_guard import validate_and_prepare_input
from app.services.rules_engine import apply_deterministic_rules


def test_vague_terms_and_nine_field_catalogue_on_sample_phrase() -> None:
    src = "Build a modern website quickly."
    website_finding = Finding(
        id="f-website",
        category=FindingCategory.CONFIRMED,
        state=FindingState.VERIFIED,
        field_id="deliverables",
        title="Website requested",
        description="The request asks for a website.",
        evidence=[
            Evidence(
                kind=EvidenceKind.SOURCE_QUOTE,
                quote="website",
                start=15,
                end=22,
                source="original_request",
            )
        ],
    )
    findings = apply_deterministic_rules(src, [website_finding])
    by_cat = {c: [f for f in findings if f.category == c] for c in FindingCategory}
    assert len(by_cat[FindingCategory.CONFIRMED]) == 1
    assert {f.evidence[0].quote for f in by_cat[FindingCategory.UNCLEAR]} == {"modern", "quickly"}
    assert {f.field_id for f in by_cat[FindingCategory.MISSING]} == {
        "pages_scope",
        "responsibilities",
        "budget",
        "definition_of_done",
    }

    prepared = validate_and_prepare_input(GenerateBriefRequest(request_text=src))
    resp = compose_brief_response(prepared, findings, [])
    assert resp.editable_brief.draft_label == "Draft — review before sharing"
    assert len(resp.client_questions) <= 7
    style_question = next(q for q in resp.client_questions if q.id == "q-features-constraints")
    assert "Which example websites" in style_question.text
    assert any(
        f.id in style_question.linked_finding_ids and f.evidence[0].quote == "modern"
        for f in by_cat[FindingCategory.UNCLEAR]
    )
    ranks = [{"P1": 0, "P2": 1, "P3": 2}[q.priority] for q in resp.client_questions]
    assert ranks == sorted(ranks)
    assert all(
        all(
            next(f for f in resp.findings if f.id == fid).category != FindingCategory.CONFIRMED
            for fid in q.linked_finding_ids
        )
        for q in resp.client_questions
    )


def test_conditional_catalogue_fields_trigger_only_when_established() -> None:
    src = "Build a store with logo branding for team approval."
    findings = apply_deterministic_rules(src, [])
    missing_fields = {f.field_id for f in findings if f.category == FindingCategory.MISSING}
    assert "content_assets" in missing_fields
    assert "approver" in missing_fields


def test_contradiction_detection_preserves_both_quotes_and_never_confirms() -> None:
    # Seeded contradiction 1: two conflicting dates
    src_dates = "Launch the website on 10 Jan, and final launch must be 25 Feb."
    confirmed_date = Finding(
        id="f-date",
        category=FindingCategory.CONFIRMED,
        state=FindingState.VERIFIED,
        field_id="dates",
        title="Launch date 10 Jan",
        description="Launch on 10 Jan.",
        evidence=[
            Evidence(
                kind=EvidenceKind.SOURCE_QUOTE,
                quote="10 Jan",
                start=22,
                end=28,
                source="original_request",
            )
        ],
    )
    findings_dates = apply_deterministic_rules(src_dates, [confirmed_date])
    date_findings = [f for f in findings_dates if f.field_id == "dates"]
    assert all(f.category != FindingCategory.CONFIRMED for f in date_findings)
    conflict_flags = [f for f in date_findings if f.conflict_group_id == "cg-dates" and len(f.evidence) >= 2]
    assert len(conflict_flags) == 1

    # Seeded contradiction 2: single-page vs multi-page
    src_pages = "Build a one-page website with 5 pages for products."
    findings_pages = apply_deterministic_rules(src_pages, [])
    page_conflicts = [f for f in findings_pages if f.conflict_group_id == "cg-pages"]
    assert len(page_conflicts) == 1
    assert len(page_conflicts[0].evidence) == 2

    # Clean control: 0 conflict flags
    clean = "Build a website with 5 pages by 2026-12-20."
    clean_findings = apply_deterministic_rules(clean, [])
    assert [f for f in clean_findings if f.conflict_group_id is not None] == []
