from __future__ import annotations

from app.schemas.brief import (
    ClientQuestion,
    Deliverable,
    EditableBrief,
    EditableBriefField,
    Finding,
    FindingCategory,
    FindingState,
    GenerateBriefResponse,
    ReviewItem,
)
from app.schemas.errors import BriefReadyAPIError
from app.services.brief_details import DETAILS, WEATHER_QUESTION_ORDER
from app.services.input_guard import PreparedInput
from app.services.rules_engine import NINE_FIELD_CATALOGUE
from app.services.technical_discovery import TECHNICAL_DECISIONS

_FIELD_PRIORITY: dict[str, tuple[str, str]] = {
    "reservation_expiry": ("P1", "Determines when an item can be reserved again."),
    "reservation_visibility": ("P1", "Determines what other shoppers can do during a hold."),
    "reservation_deposit": ("P1", "Determines when a paid reservation can start."),
    "pages_scope": ("P1", "Blocks scope and estimation."),
    "dates": ("P1", "Blocks schedule planning."),
    "responsibilities": ("P1", "Blocks handoff and ownership."),
    "deliverables": ("P1", "Blocks core deliverable definition."),
    "features_constraints": ("P2", "Affects design/feature acceptance."),
    "definition_of_done": ("P2", "Affects acceptance and sign-off."),
    "content_assets": ("P2", "Affects asset readiness and timeline."),
    "approver": ("P2", "Affects review and sign-off."),
    "budget": ("P3", "Helps align scope options."),
}

_QUESTION_TEMPLATES: dict[str, str] = {
    "reservation_expiry": "When should an unpaid hold expire?",
    "reservation_visibility": "What should another shopper see during the hold?",
    "reservation_deposit": "What deposit should a customer pay?",
    "deliverables": "What specific product or deliverable should be built?",
    "pages_scope": "Which pages, screens, or core modules must be included?",
    "dates": "What target delivery date should we plan for?",
    "responsibilities": "Who will provide content, inputs, and final approvals?",
    "features_constraints": "What specific features, examples, or technical constraints apply?",
    "definition_of_done": "What criteria will confirm the project is complete and ready to launch?",
    "content_assets": "Who will supply the text, images, and brand assets?",
    "approver": "Who has final sign-off authority for deliverables?",
    "budget": "Do you have a target budget range for this project?",
}

_VAGUE_TERM_QUESTIONS: dict[str, str] = {
    "modern": "Which example websites reflect the look you want, and which details should we follow?",
    "simple": "Which pages and features are essential for launch, and which can wait?",
    "fast": "Does “fast” mean a delivery deadline or website performance? What date or measurable target should we use?",
    "everything": "Which actions must users or administrators be able to complete at launch?",
    "user-friendly": "Which user tasks should we test, and what would count as completing them successfully?",
    "scalable": "How many concurrent users or requests should the site support during peak use?",
}

_PRIORITY_RANK = {"P1": 0, "P2": 1, "P3": 2}


def _enforce_finding_caps(
    findings: list[Finding],
    review_items: list[ReviewItem],
) -> tuple[list[Finding], list[ReviewItem]]:
    """Enforce contract caps: <=30 per category and <=60 total."""
    counts = {FindingCategory.CONFIRMED: 0, FindingCategory.UNCLEAR: 0, FindingCategory.MISSING: 0}
    kept: list[Finding] = []
    updated_reviews = list(review_items)

    for f in findings:
        if len(kept) >= 60 or counts[f.category] >= 30:
            if len(updated_reviews) < 60:
                updated_reviews.append(
                    ReviewItem(
                        id=f"rev-drop-{len(updated_reviews) + 1}",
                        code="OUTPUT_DROPPED",
                        message=f'Finding "{f.title[:80]}" omitted because response limit was reached.',
                        related_finding_id=None,
                    )
                )
            continue
        counts[f.category] += 1
        kept.append(f)

    return kept, updated_reviews[:60]


def compose_brief_response(
    prepared: PreparedInput,
    all_findings: list[Finding],
    review_items: list[ReviewItem],
) -> GenerateBriefResponse:
    """Deterministically compose EditableBrief, deliverables, and <=7 ranked questions."""
    findings, final_reviews = _enforce_finding_caps(all_findings, review_items)
    by_field: dict[str, list[Finding]] = {}
    for f in findings:
        by_field.setdefault(f.field_id, []).append(f)

    # 1. Editable brief fields from the 9-field catalogue (confirmed only from VERIFIED CONFIRMED)
    brief_fields: list[EditableBriefField] = []
    for spec in NINE_FIELD_CATALOGUE:
        field_findings = by_field.get(spec.field_id, [])
        if not field_findings:
            continue
        confirmed = [
            f for f in field_findings if f.category == FindingCategory.CONFIRMED and f.state == FindingState.VERIFIED
        ]
        unresolved = [f for f in field_findings if f.category != FindingCategory.CONFIRMED]

        if confirmed and not unresolved:
            value = "; ".join(f.description for f in confirmed)[:1000]
            status = "confirmed"
            source_ids = [f.id for f in confirmed][:10]
        else:
            value = "To be confirmed"
            status = "to_be_confirmed"
            source_ids = [f.id for f in (unresolved or field_findings)][:10]

        brief_fields.append(
            EditableBriefField(
                id=f"bf-{spec.field_id.replace('_', '-')}",
                label=spec.label,
                value=value,
                status=status,
                source_finding_ids=source_ids,
            )
        )

    for field_id, workflow in by_field.items():
        if detail := DETAILS.get(field_id) or TECHNICAL_DECISIONS.get(field_id):
            confirmed = [f for f in workflow if f.category == FindingCategory.CONFIRMED]
            unresolved = [f for f in workflow if f.category != FindingCategory.CONFIRMED]
            sources = (confirmed if not unresolved else unresolved)[:10]
            brief_fields.append(EditableBriefField(
                id=f"bf-{field_id}", label=detail.label,
                value="; ".join(f.description for f in confirmed)[:1000] if confirmed and not unresolved else "To be confirmed",
                status="confirmed" if confirmed and not unresolved else "to_be_confirmed",
                source_finding_ids=[f.id for f in sources],
            ))
            continue
        if not field_id.startswith("workflow-"):
            continue
        finding = next((item for item in workflow if item.id.startswith(("f-conflict-workflow-", "f-resolved-workflow-"))), None)
        if finding is None:
            continue
        confirmed = finding.category == FindingCategory.CONFIRMED
        brief_fields.append(EditableBriefField(
            id=f"bf-{field_id}", label=finding.title,
            value=finding.description if confirmed else "To be confirmed",
            status="confirmed" if confirmed else "to_be_confirmed",
            source_finding_ids=[finding.id],
        ))

    # 2. Deliverables checklist (confirmed_scope only from VERIFIED CONFIRMED)
    deliverables: list[Deliverable] = []
    for f in findings:
        if len(deliverables) >= 30:
            break
        if f.category == FindingCategory.CONFIRMED and f.state == FindingState.VERIFIED:
            deliverables.append(
                Deliverable(
                    id=f"d-{len(deliverables) + 1}",
                    title=f.title,
                    description=f.description,
                    source_finding_ids=[f.id],
                    kind="confirmed_scope",
                    initial_checked=False,
                )
            )
        elif f.category in (FindingCategory.MISSING, FindingCategory.UNCLEAR):
            deliverables.append(
                Deliverable(
                    id=f"d-{len(deliverables) + 1}",
                    title=f"Confirm {f.title.lower()}"[:120],
                    description="Clarification task; not a committed feature.",
                    source_finding_ids=[f.id],
                    kind="clarification_task",
                    initial_checked=False,
                )
            )

    # 3. Ranked client questions (<=7, P1 before P2 before P3, never linked to CONFIRMED)
    unresolved_by_field: dict[str, list[Finding]] = {}
    for f in findings:
        if f.category in (FindingCategory.UNCLEAR, FindingCategory.MISSING):
            unresolved_by_field.setdefault(f.field_id, []).append(f)

    candidate_questions: list[tuple[int, int, int, ClientQuestion]] = []
    for field_id, u_findings in unresolved_by_field.items():
        has_conflict = any(f.conflict_group_id is not None for f in u_findings)
        detail = DETAILS.get(field_id) or TECHNICAL_DECISIONS.get(field_id)
        needs_currency = field_id == "budget" and any(f.title == "Budget currency unclear" for f in u_findings)
        if has_conflict:
            priority = "P1"
            reason = "Resolves conflicting statements in the request."
            if field_id.startswith("workflow-"):
                q_text = f"Which source statement should we use for {u_findings[0].title.lower()}?"
            else:
                q_text = f"The request has conflicting details for {field_id.replace('_', ' ')} — which should we follow?"
        elif needs_currency:
            priority, reason = "P1", "Needed to interpret the amount already supplied."
            q_text = "What currency is that budget in?"
        elif detail:
            priority = detail.priority
            reason = detail.reason
            q_text = detail.question
        else:
            priority, reason = _FIELD_PRIORITY.get(field_id, ("P2", "Clarifies open requirement."))
            q_text = next(
                (
                    _VAGUE_TERM_QUESTIONS[term]
                    for finding in u_findings
                    for evidence in finding.evidence
                    if (term := (evidence.quote or "").strip().casefold()) in _VAGUE_TERM_QUESTIONS
                ),
                _QUESTION_TEMPLATES.get(
                    field_id, f"Can you clarify the requirements for {field_id.replace('_', ' ')}?"
                ),
            )
            if field_id == "definition_of_done" and any(f.description.casefold() == "testing" for f in u_findings):
                q_text = "What should a user be able to finish in the final test?"
            if field_id == "responsibilities" and any(
                f.category == FindingCategory.CONFIRMED
                for f in by_field.get("content_assets", [])
            ):
                q_text = "Who will handle launch and ongoing maintenance?"

        candidate_questions.append(
            (
                _PRIORITY_RANK[priority],
                0 if has_conflict else 1 if detail or needs_currency else 2,
                WEATHER_QUESTION_ORDER.get(field_id, 0),
                ClientQuestion(
                    id=f"q-{field_id.replace('_', '-')}",
                    text=q_text,
                    linked_finding_ids=[f.id for f in u_findings[:10]],
                    priority=priority,  # type: ignore[arg-type]
                    priority_reason=reason[:200],
                ),
            )
        )

    candidate_questions.sort(key=lambda item: item[:3])
    client_questions = [q for _, _, _, q in candidate_questions[:7]]

    editable_brief = EditableBrief(
        title="Project brief",
        draft_label="Draft — review before sharing",
        fields=brief_fields[:30],
        deliverable_ids=[d.id for d in deliverables],
        question_ids=[q.id for q in client_questions],
    )

    try:
        response = GenerateBriefResponse(
            contract_version="1.0.0",
            original_request=prepared.original_request,
            client_language=prepared.client_language,
            output_language=prepared.output_language,
            question_language=prepared.question_language,
            findings=findings,
            editable_brief=editable_brief,
            deliverables=deliverables,
            client_questions=client_questions,
            review_items=final_reviews,
        )
    except Exception as exc:
        raise BriefReadyAPIError(
            status_code=502,
            code="OUTPUT_VALIDATION_FAILED",
            message="The service could not compose a contract-valid brief.",
            retryable=False,
        ) from exc

    # Service-level cross-reference verification
    if response.original_request != prepared.original_request:
        raise BriefReadyAPIError(
            status_code=502,
            code="OUTPUT_VALIDATION_FAILED",
            message="Source preservation check failed.",
            retryable=False,
        )

    return response
