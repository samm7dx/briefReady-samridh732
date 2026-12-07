from __future__ import annotations

import re
from dataclasses import dataclass

from app.schemas.brief import (
    CandidateFinding,
    Evidence,
    EvidenceKind,
    Finding,
    FindingCategory,
    FindingState,
    ReviewItem,
)

_NUMBER_OR_DATE_RE = re.compile(r"\b\d+(?:[.,:/-]\d+)*\b")
_CURRENCY_RE = re.compile(r"(?:[$₹€£]\s*\d[\d,.]*|\b(?:USD|INR|EUR|GBP)\s*\d[\d,.]*)", re.IGNORECASE)


@dataclass
class VerificationResult:
    findings: list[Finding]
    review_items: list[ReviewItem]


def locate_exact_quote(original_request: str, quote: str) -> tuple[int, int, bool] | None:
    """Locate quote in original_request using exact Python Unicode code-point indices.

    Returns (start, end, is_ambiguous) or None if not found verbatim.
    """
    if not quote:
        return None
    start = original_request.find(quote)
    if start == -1:
        return None
    end = start + len(quote)
    is_ambiguous = original_request.find(quote, start + 1) != -1
    return start, end, is_ambiguous


def _numbers_and_amounts_grounded(claim_text: str, verified_quotes: list[str]) -> bool:
    """Verify numbers and currency amounts asserted in a confirmed claim appear in its quotes."""
    combined_quotes = " ".join(verified_quotes).lower()
    for match in _CURRENCY_RE.finditer(claim_text):
        digits = re.sub(r"\D", "", match.group(0))
        if digits and digits not in re.sub(r"\D", "", combined_quotes):
            return False
    for match in _NUMBER_OR_DATE_RE.finditer(claim_text):
        token = match.group(0)
        if token not in combined_quotes:
            return False
    return True


def verify_candidate_findings(
    original_request: str,
    candidates: list[CandidateFinding],
) -> VerificationResult:
    """Verify candidate quotes against original_request and downgrade/log unsupported claims."""
    verified_findings: list[Finding] = []
    review_items: list[ReviewItem] = []

    for idx, cand in enumerate(candidates, start=1):
        finding_id = f"f-cand-{idx}"
        verified_evidence: list[Evidence] = []
        missing_quotes: list[str] = []
        ambiguous = False

        for q in cand.quotes:
            located = locate_exact_quote(original_request, q)
            if located is None:
                missing_quotes.append(q)
            else:
                start, end, is_ambig = located
                if is_ambig:
                    ambiguous = True
                verified_evidence.append(
                    Evidence(
                        kind=EvidenceKind.SOURCE_QUOTE,
                        quote=original_request[start:end],
                        start=start,
                        end=end,
                        source="original_request",
                    )
                )

        if not verified_evidence:
            review_items.append(
                ReviewItem(
                    id=f"rev-ev-{idx}",
                    code="EVIDENCE_NOT_FOUND",
                    message=(
                        f'Candidate finding "{cand.title[:80]}" was dropped because its '
                        "quoted evidence did not match the original request."
                    ),
                    related_finding_id=None,
                )
            )
            continue

        if ambiguous:
            review_items.append(
                ReviewItem(
                    id=f"rev-amb-{idx}",
                    code="AMBIGUOUS_SPAN",
                    message=f'Quote for "{cand.title[:80]}" appears multiple times; anchored to first match.',
                    related_finding_id=finding_id,
                )
            )

        category = FindingCategory(cand.category)
        state = FindingState.VERIFIED if category == FindingCategory.CONFIRMED else FindingState.NEEDS_REVIEW

        # Downgrade if some quotes were missing or if confirmed claim introduces ungrounded numbers/amounts.
        if missing_quotes and category == FindingCategory.CONFIRMED:
            category = FindingCategory.UNCLEAR
            state = FindingState.NEEDS_REVIEW
            review_items.append(
                ReviewItem(
                    id=f"rev-part-{idx}",
                    code="EVIDENCE_NOT_FOUND",
                    message=f'Finding "{cand.title[:80]}" was downgraded to Unclear because part of its evidence was not found.',
                    related_finding_id=finding_id,
                )
            )
        elif category == FindingCategory.CONFIRMED:
            claim_text = f"{cand.title} {cand.description}"
            if not _numbers_and_amounts_grounded(claim_text, [e.quote for e in verified_evidence if e.quote]):
                category = FindingCategory.UNCLEAR
                state = FindingState.NEEDS_REVIEW
                review_items.append(
                    ReviewItem(
                        id=f"rev-sem-{idx}",
                        code="SEMANTIC_REVIEW",
                        message=f'Finding "{cand.title[:80]}" was downgraded to Unclear because numeric/amount details were not grounded in its quote.',
                        related_finding_id=finding_id,
                    )
                )

        # Conflicted findings must never remain Confirmed.
        if cand.conflict_group_id and category == FindingCategory.CONFIRMED:
            category = FindingCategory.UNCLEAR
            state = FindingState.NEEDS_REVIEW

        verified_findings.append(
            Finding(
                id=finding_id,
                category=category,
                state=state,
                field_id=cand.field_id,
                title=cand.title,
                description=cand.description,
                rationale=cand.rationale,
                evidence=verified_evidence[:4],
                conflict_group_id=cand.conflict_group_id,
            )
        )

    return VerificationResult(findings=verified_findings, review_items=review_items)
