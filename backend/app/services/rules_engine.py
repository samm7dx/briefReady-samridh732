from __future__ import annotations

import re
from dataclasses import dataclass

from app.schemas.brief import (
    Evidence,
    EvidenceKind,
    Finding,
    FindingCategory,
    FindingState,
)


@dataclass(frozen=True)
class CatalogueFieldSpec:
    field_id: str
    label: str
    title: str
    rationale: str
    always_applicable: bool = False


NINE_FIELD_CATALOGUE: tuple[CatalogueFieldSpec, ...] = (
    CatalogueFieldSpec(
        field_id="deliverables",
        label="Deliverable",
        title="Deliverables / project type",
        rationale="No concrete deliverable or output type is stated.",
        always_applicable=True,
    ),
    CatalogueFieldSpec(
        field_id="features_constraints",
        label="Features and constraints",
        title="Features and constraints",
        rationale="No functional requirements or technical constraints are stated.",
        always_applicable=True,
    ),
    CatalogueFieldSpec(
        field_id="dates",
        label="Deadline / schedule",
        title="Deadline / schedule",
        rationale="No target delivery date or timeline is stated.",
        always_applicable=True,
    ),
    CatalogueFieldSpec(
        field_id="responsibilities",
        label="Client/developer responsibilities",
        title="Client and developer responsibilities",
        rationale="No ownership of content, inputs, or approvals is stated.",
        always_applicable=True,
    ),
    CatalogueFieldSpec(
        field_id="pages_scope",
        label="Pages and scope",
        title="Pages and scope",
        rationale="A digital product is named, but no pages, screens, or scope boundary are stated.",
        always_applicable=False,
    ),
    CatalogueFieldSpec(
        field_id="content_assets",
        label="Content / assets",
        title="Content and assets",
        rationale="Project context indicates content or media assets, but ownership is unstated.",
        always_applicable=False,
    ),
    CatalogueFieldSpec(
        field_id="budget",
        label="Budget / commercial constraint",
        title="Budget or commercial constraint",
        rationale="No budget range or commercial constraint is stated.",
        always_applicable=True,
    ),
    CatalogueFieldSpec(
        field_id="definition_of_done",
        label="Acceptance / definition of done",
        title="Acceptance and definition of done",
        rationale="No completion or acceptance criteria are stated.",
        always_applicable=True,
    ),
    CatalogueFieldSpec(
        field_id="approver",
        label="Decision-maker / approver",
        title="Decision-maker / approver",
        rationale="Multi-stakeholder or approval context is mentioned without naming an approver.",
        always_applicable=False,
    ),
)

_VAGUE_TERMS: tuple[tuple[str, str, str, str], ...] = (
    ("modern", "features_constraints", "Style direction is vague", "“Modern” has no agreed visual examples or criteria."),
    ("simple", "features_constraints", "Simplicity scope is vague", "“Simple” does not define exact feature or page limits."),
    ("quickly", "dates", "Timeline is vague", "“Quickly” does not specify a date or schedule."),
    ("fast", "dates", "Timeline or performance target is vague", "“Fast” does not specify a target date or measurable speed."),
    ("asap", "dates", "Timeline is vague", "“ASAP” does not establish a concrete calendar deadline."),
    ("soon", "dates", "Timeline is vague", "“Soon” does not specify a target delivery date."),
    ("everything", "features_constraints", "Scope boundary is vague", "“Everything” leaves required capabilities undefined."),
    ("user-friendly", "features_constraints", "Usability expectation is vague", "“User-friendly” needs concrete UX or accessibility criteria."),
    ("scalable", "features_constraints", "Scale expectation is vague", "“Scalable” needs target user or traffic numbers."),
)

_WEB_APP_CONTEXT_RE = re.compile(
    r"\b(website|web\s*app|site|app|portal|store|platform|dashboard|pages?|screens?)\b",
    re.IGNORECASE,
)
_CONTENT_CONTEXT_RE = re.compile(
    r"\b(content|copy|text|images?|photos?|videos?|logo|branding|media|assets?|blog|catalog)\b",
    re.IGNORECASE,
)
_APPROVER_CONTEXT_RE = re.compile(
    r"\b(team|manager|stakeholders?|committee|approv(?:al|e|er)|sign[- ]?off|college|department|board)\b",
    re.IGNORECASE,
)
_CONFLICT_DATE_RE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2})\b",
    re.IGNORECASE,
)
_SINGLE_PAGE_RE = re.compile(r"\b(?:one[- ]page|single[- ]page)\b", re.IGNORECASE)
_MULTI_PAGE_RE = re.compile(r"\b(?:multi[- ]page|\d+\s+pages)\b", re.IGNORECASE)


def _has_overlapping_span(findings: list[Finding], start: int, end: int) -> bool:
    for f in findings:
        for e in f.evidence:
            if e.start is not None and e.end is not None:
                if not (end <= e.start or start >= e.end):
                    return True
    return False


def apply_deterministic_rules(
    original_request: str,
    verified_findings: list[Finding],
) -> list[Finding]:
    """Apply vague-term rules, bounded contradiction checks, and 9-field missing derivation."""
    findings = list(verified_findings)

    # 1. Deterministic vague-term detection on original_request (exact code-point spans)
    vague_idx = 0
    for term, field_id, title, desc in _VAGUE_TERMS:
        for match in re.finditer(rf"\b{re.escape(term)}\b", original_request, flags=re.IGNORECASE):
            start, end = match.span()
            if _has_overlapping_span(findings, start, end):
                continue
            vague_idx += 1
            findings.append(
                Finding(
                    id=f"f-vague-{vague_idx}",
                    category=FindingCategory.UNCLEAR,
                    state=FindingState.NEEDS_REVIEW,
                    field_id=field_id,
                    title=title,
                    description=desc,
                    rationale="Clarify concrete criteria rather than assuming a threshold.",
                    evidence=[
                        Evidence(
                            kind=EvidenceKind.SOURCE_QUOTE,
                            quote=original_request[start:end],
                            start=start,
                            end=end,
                            source="original_request",
                        )
                    ],
                )
            )

    # 2. Bounded intra-request contradiction detection (I3)
    conflicted_fields: set[str] = {
        f.field_id for f in findings if f.conflict_group_id is not None
    }

    # Check conflicting concrete dates if not already flagged
    if "dates" not in conflicted_fields:
        date_matches = list(_CONFLICT_DATE_RE.finditer(original_request))
        distinct_dates: list[re.Match[str]] = []
        seen_norm: set[str] = set()
        for m in date_matches:
            norm = m.group(0).lower().strip()
            if norm not in seen_norm:
                seen_norm.add(norm)
                distinct_dates.append(m)
        if len(distinct_dates) >= 2:
            m1, m2 = distinct_dates[0], distinct_dates[1]
            conflicted_fields.add("dates")
            findings.append(
                Finding(
                    id="f-conflict-dates",
                    category=FindingCategory.UNCLEAR,
                    state=FindingState.NEEDS_REVIEW,
                    field_id="dates",
                    title="Conflicting delivery dates",
                    description="The request states incompatible target dates; neither is selected.",
                    rationale="Both quoted dates are preserved for client confirmation.",
                    evidence=[
                        Evidence(
                            kind=EvidenceKind.SOURCE_QUOTE,
                            quote=original_request[m1.start():m1.end()],
                            start=m1.start(),
                            end=m1.end(),
                            source="original_request",
                        ),
                        Evidence(
                            kind=EvidenceKind.SOURCE_QUOTE,
                            quote=original_request[m2.start():m2.end()],
                            start=m2.start(),
                            end=m2.end(),
                            source="original_request",
                        ),
                    ],
                    conflict_group_id="cg-dates",
                )
            )

    # Check single-page vs multi-page contradiction
    if "pages_scope" not in conflicted_fields:
        m_single = _SINGLE_PAGE_RE.search(original_request)
        m_multi = _MULTI_PAGE_RE.search(original_request)
        if m_single and m_multi:
            conflicted_fields.add("pages_scope")
            findings.append(
                Finding(
                    id="f-conflict-pages",
                    category=FindingCategory.UNCLEAR,
                    state=FindingState.NEEDS_REVIEW,
                    field_id="pages_scope",
                    title="Conflicting page scope",
                    description="The request states both single-page and multi-page scope.",
                    rationale="Both scope statements are preserved without picking a winner.",
                    evidence=[
                        Evidence(
                            kind=EvidenceKind.SOURCE_QUOTE,
                            quote=original_request[m_single.start():m_single.end()],
                            start=m_single.start(),
                            end=m_single.end(),
                            source="original_request",
                        ),
                        Evidence(
                            kind=EvidenceKind.SOURCE_QUOTE,
                            quote=original_request[m_multi.start():m_multi.end()],
                            start=m_multi.start(),
                            end=m_multi.end(),
                            source="original_request",
                        ),
                    ],
                    conflict_group_id="cg-pages",
                )
            )

    # AC11: Conflicted fields must never render as Confirmed
    if conflicted_fields:
        updated: list[Finding] = []
        for f in findings:
            if f.field_id in conflicted_fields and f.category == FindingCategory.CONFIRMED:
                updated.append(
                    Finding(
                        id=f.id,
                        category=FindingCategory.UNCLEAR,
                        state=FindingState.NEEDS_REVIEW,
                        field_id=f.field_id,
                        title=f.title,
                        description=f.description,
                        rationale="Downgraded from Confirmed because this field has a conflicting statement.",
                        evidence=f.evidence,
                        conflict_group_id=f.conflict_group_id or f"cg-{f.field_id}",
                    )
                )
            else:
                updated.append(f)
        findings = updated

    # 3. Nine-field applicability catalogue -> Missing findings
    covered_fields = {f.field_id for f in findings}
    for spec in NINE_FIELD_CATALOGUE:
        if spec.field_id in covered_fields:
            continue
        applicable = spec.always_applicable
        if spec.field_id == "pages_scope":
            applicable = bool(_WEB_APP_CONTEXT_RE.search(original_request))
        elif spec.field_id == "content_assets":
            applicable = bool(_CONTENT_CONTEXT_RE.search(original_request))
        elif spec.field_id == "approver":
            applicable = bool(_APPROVER_CONTEXT_RE.search(original_request))

        if not applicable:
            continue

        findings.append(
            Finding(
                id=f"f-missing-{spec.field_id.replace('_', '-')}",
                category=FindingCategory.MISSING,
                state=FindingState.NEEDS_REVIEW,
                field_id=spec.field_id,
                title=spec.title,
                description="To be confirmed",
                rationale=spec.rationale,
                evidence=[
                    Evidence(
                        kind=EvidenceKind.CATALOGUE,
                        quote=None,
                        start=None,
                        end=None,
                        source="catalogue",
                    )
                ],
                conflict_group_id=None,
            )
        )

    return findings
