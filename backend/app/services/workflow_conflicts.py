"""Detect and confirm explicit, competing rules for the same workflow decision."""
from __future__ import annotations

import re
from collections.abc import Iterator

from app.schemas.brief import Evidence, Finding, FindingCategory, FindingState, WorkflowResolution
from app.schemas.errors import BriefReadyAPIError


_HOLD = (
    r"\b(?:hold|reserve)(?: (?:the|an?|this) (?:item|product|slot))? before (?:payment|paying)\b",
    r"\b(?:only (?:reserve|hold)(?: (?:the|an?|this) (?:item|product|slot))? after|(?:reserve|hold) only after) (?:payment|paying)\b",
)
_PAYMENT = (
    r"\b(?:online (?:payments? )?only|(?:accept|allow) only online payments?)\b",
    r"\b(?:cash (?:payments? )?only|(?:accept|allow) only cash payments?)\b",
)
_CLAUSE = re.compile(r"[^.!?;\n]+")
_SCOPED = re.compile(r"\b(?:if|unless|except|when|for(?! the same (?:item|product|slot)\b))\b", re.I)
_NEGATED = re.compile(r"\b(?:never|not|don't|do not|cannot|can't)\s+(?:(?:accept|allow|permit|use|offer)\s+)?$", re.I)
_LABELED_SCOPE = re.compile(r"^\s*(?:(?:product|item|service|booking)\s+[^:]{1,30}|store pickup|delivery)\s*:", re.I)
_SUPERSEDED = re.compile(r"^\s+is (?:an? |the )?(?:old|previous|superseded|obsolete)\b", re.I)


def _matches(source: str, pattern: str) -> list[Evidence]:
    matches: list[Evidence] = []
    for clause in _CLAUSE.finditer(source):
        text = clause.group()
        if _SCOPED.search(text) or _LABELED_SCOPE.search(text):
            continue
        for match in re.finditer(pattern, text, re.I):
            if _NEGATED.search(text[:match.start()]) or _SUPERSEDED.search(text[match.end():]):
                continue
            start = clause.start() + match.start()
            end = clause.start() + match.end()
            matches.append(Evidence(kind="source_quote", quote=source[start:end], start=start, end=end, source="original_request"))
    return matches


def _workflow_pairs() -> Iterator[tuple[str, str, tuple[str, str]]]:
    yield "hold", "Reservation timing", _HOLD
    yield "payment", "Payment channel", _PAYMENT
    for action in ("view", "edit", "approve"):
        for target in ("request", "booking"):
            yield f"access-{action}-{target}", f"Who can {action} {target}s", (
                rf"\bonly (?:staff|admins?|managers?) can {action} {target}s?\b",
                rf"\b(?:everyone|anyone|all users) can {action} {target}s?\b",
            )


def review_workflow_rules(
    source: str, selections: list[WorkflowResolution],
) -> tuple[list[Finding], list[Evidence]]:
    findings: list[Finding] = []
    alternatives: list[Evidence] = []
    pending = {item.conflict_id: item for item in selections}

    for key, title, (first, second) in _workflow_pairs():
        side_a, side_b = _matches(source, first), _matches(source, second)
        if not side_a or not side_b:
            continue
        group = f"cg-workflow-{key}"
        choices = sorted([side_a[0], side_b[0]], key=lambda item: item.start or 0)
        alternatives.extend([*side_a, *side_b])
        selection = pending.get(group)
        chosen = next((evidence for evidence in choices if selection and (
            evidence.quote, evidence.start, evidence.end
        ) == (selection.quote, selection.start, selection.end)), None)
        if selection and selection.previous_alternative is not None:
            pending.pop(group)
            if not any(evidence != chosen and evidence.quote == selection.previous_alternative for evidence in choices):
                chosen = None
        if chosen:
            pending.pop(group, None)
            findings.append(Finding(
                id=f"f-resolved-workflow-{key}", field_id=f"workflow-{key}", title=title,
                category=FindingCategory.CONFIRMED, state=FindingState.VERIFIED,
                description=chosen.quote or "", rationale="The client selected this rule from the conflicting source statements.",
                evidence=[chosen],
            ))
        else:
            findings.append(Finding(
                id=f"f-conflict-workflow-{key}", field_id=f"workflow-{key}", title=title,
                category=FindingCategory.UNCLEAR, state=FindingState.NEEDS_REVIEW,
                description="The request gives two incompatible rules for this decision.",
                rationale="Choose the rule the client wants to use in the brief.",
                evidence=choices, conflict_group_id=group,
            ))

    if any(selection.previous_alternative is None for selection in pending.values()):
        raise BriefReadyAPIError(
            status_code=422, code="INVALID_REQUEST",
            message="A selected workflow rule no longer matches the request. Review the original wording again.",
            retryable=False,
        )
    return findings, alternatives


def overlaps_workflow_rule(finding: Finding, alternatives: list[Evidence]) -> bool:
    if finding.field_id not in {"features_constraints", "detail-access-roles"}:
        return False
    return any(
        quote.start is not None and quote.end is not None and
        candidate.start is not None and candidate.end is not None and
        quote.start < candidate.end and candidate.start < quote.end
        for quote in finding.evidence for candidate in alternatives
    )
