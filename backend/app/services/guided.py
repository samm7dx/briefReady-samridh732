"""Read explicit answers from the guided intake transcript."""
from __future__ import annotations

import re

from app.schemas.brief import Evidence, Finding, FindingCategory, FindingState, GuidedAnswers


_QUESTIONS: dict[str, tuple[str, str]] = {
    "What are you planning?": ("deliverables", "Project type"),
    "What should people be able to do?": ("features_constraints", "Requested features"),
    "What can visitors browse?": ("features_constraints", "Catalogue contents"),
    "How should shoppers narrow their search?": ("features_constraints", "Catalogue filters"),
    "What can a customer customise?": ("features_constraints", "Product customisation"),
    "How should customers reserve a product?": ("features_constraints", "Product reservation"),
    "How will you collect payments?": ("features_constraints", "Payment methods"),
    "Do you have a payment gateway preference?": ("features_constraints", "Payment gateway"),
    "What should be in the first release?": ("pages_scope", "First release scope"),
    "Which pages must be included at launch?": ("pages_scope", "Launch pages"),
    "Which pages, screens, or core modules must be included?": ("pages_scope", "Launch pages or screens"),
    "Who will supply the content?": ("content_assets", "Content ownership"),
    "Who will supply the text, images, and brand assets?": ("content_assets", "Content ownership"),
    "Who will handle launch and ongoing maintenance?": ("responsibilities", "Launch and maintenance ownership"),
    "Who has final sign-off authority for deliverables?": ("approver", "Final approver"),
    "What budget should we plan around?": ("budget", "Budget"),
    "Do you have a budget range in mind?": ("budget", "Budget"),
    "What budget range should the developer plan around?": ("budget", "Budget"),
    "Do you have a target budget range for this project?": ("budget", "Budget"),
    "What currency is that budget in?": ("budget", "Budget currency"),
    "What should work before you approve it?": ("definition_of_done", "Acceptance checks"),
    "How will you know the first version is ready?": ("definition_of_done", "Acceptance checks"),
    "How will you decide it is ready?": ("definition_of_done", "Acceptance checks"),
}

_BLOCK = re.compile(r"(?:\r?\n){2,}(?P<title>[^\r\n]+)\r?\n(?P<answer>.+?)(?=(?:\r?\n){2,}|\Z)", re.S)
_UNCERTAIN = re.compile(r"\b(?:to be confirmed|not sure|undecided|don't know|developer to recommend)\b", re.I)
_CURRENCY = re.compile(r"[₹$€£¥]|\b(?:INR|USD|EUR|GBP|CAD|AUD|AED|rupees?|dollars?|euros?|pounds?)\b", re.I)
_VAGUE = {"no", "all", "yes", "everything", "testing", "i have a fixed budget", "i have a rough range", "i need an estimate first", "approve against the agreed scope"}

_DECISIONS = {
    "project": ("deliverables", "Project type"),
    "features": ("features_constraints", "Requested features"),
    "catalogue": ("features_constraints", "Catalogue contents"),
    "offer": ("features_constraints", "Products or services offered"),
    "filters": ("features_constraints", "Catalogue filters"),
    "customisation": ("features_constraints", "Product customisation"),
    "bookings": ("features_constraints", "Booking workflow"),
    "serviceConfirmation": ("features_constraints", "Service booking confirmation"),
    "serviceApprover": ("features_constraints", "Service booking approver"),
    "serviceDecline": ("features_constraints", "Declined booking behavior"),
    "serviceAvailability": ("features_constraints", "Automatic booking availability"),
    "approval": ("features_constraints", "Request approval workflow"),
    "approvalOwner": ("features_constraints", "First request approver"),
    "approvalSecond": ("features_constraints", "Second request approver"),
    "approvalCondition": ("features_constraints", "Automatic request approval rule"),
    "holdDuration": ("features_constraints", "Reservation expiry"),
    "holdVisibility": ("features_constraints", "Availability during a hold"),
    "depositRule": ("features_constraints", "Reservation deposit"),
    "reservationTest": ("definition_of_done", "Reservation acceptance check"),
    "payment": ("features_constraints", "Payment methods"),
    "gateway": ("features_constraints", "Payment gateway"),
    "pages": ("pages_scope", "First release scope"),
    "content": ("content_assets", "Content ownership"),
    "budget": ("budget", "Budget"),
    "success": ("definition_of_done", "Acceptance checks"),
}


def guided_open_decisions(guided: GuidedAnswers | None) -> list[Finding]:
    if guided is None:
        return []
    answers = {entry.question_id: entry.answer.strip() for entry in guided.answers}
    if "Bookings" not in answers.get("features", "").split("\n", 1)[0].split(", "):
        return []
    mode = answers.get("bookings", "").split("\n", 1)[0]
    if mode not in {"Hold before paying", "Reserve after a deposit", "Request a hold for staff to confirm"}:
        return []
    applicable = [
        ("holdVisibility", "reservation_visibility", "Availability during a hold"),
    ]
    if mode == "Reserve after a deposit":
        applicable.append(("depositRule", "reservation_deposit", "Reservation deposit"))
    else:
        applicable.append(("holdDuration", "reservation_expiry", "Reservation expiry"))
    return [
        Finding(
            id=f"f-missing-{field.replace('_', '-')}", field_id=field, title=title,
            description="To be confirmed", rationale="This decision is open for the selected reservation workflow.",
            category=FindingCategory.MISSING, state=FindingState.NEEDS_REVIEW,
            evidence=[Evidence(kind="catalogue", quote=None, source="catalogue")],
        )
        for decision, field, title in applicable
        if not answers.get(decision) or _UNCERTAIN.search(answers[decision])
    ]


def _guided_blocks(source: str, guided: GuidedAnswers | None):
    if guided is None:
        for match in _BLOCK.finditer(source):
            yield _QUESTIONS.get(match["title"]), match["answer"], match.start("answer")
        return
    offset = len("Client discovery answers")
    for entry in guided.answers:
        start = offset + 2 + len(entry.question) + 1
        yield _DECISIONS.get(entry.question_id) or _QUESTIONS.get(entry.question), entry.answer, start
        offset = start + len(entry.answer)


def guided_findings(source: str, guided: GuidedAnswers | None = None) -> list[Finding]:
    if not re.match(r"^Client discovery answers(?:\r?\n){2}", source):
        return []

    result: list[Finding] = []
    seen: set[tuple[str, str]] = set()
    blocks = list(_guided_blocks(source, guided))
    has_currency = any(
        spec == ("budget", "Budget currency") and _CURRENCY.fullmatch(raw.strip())
        for spec, raw, _ in blocks
    )
    for spec, raw, offset in blocks:
        if spec is None:
            continue
        field, title = spec
        start = offset + len(raw) - len(raw.lstrip())
        quote = raw.strip()[:500].rstrip()
        answer = quote.removeprefix("Custom answer\nClient detail: ")
        answer_key = (field, answer.casefold())
        if not answer or answer_key in seen:
            continue
        seen.add(answer_key)
        if answer.casefold() == "to be confirmed":
            continue

        missing_currency = field == "budget" and bool(re.search(r"\d", answer)) and not (_CURRENCY.search(answer) or has_currency)
        vague = answer.casefold().strip(".?!") in _VAGUE or bool(_UNCERTAIN.search(answer))
        if title == "Budget currency":
            vague = not bool(_CURRENCY.fullmatch(answer))
        unresolved = missing_currency or vague
        result.append(Finding(
            id=f"f-guided-{len(result) + 1}",
            field_id=field,
            title="Budget currency unclear" if missing_currency else title,
            description=answer,
            rationale="The amount is recorded. The currency needs confirmation." if missing_currency else (
                "The answer needs more detail." if vague else "The client supplied this answer during discovery."
            ),
            category=FindingCategory.UNCLEAR if unresolved else FindingCategory.CONFIRMED,
            state=FindingState.NEEDS_REVIEW if unresolved else FindingState.VERIFIED,
            evidence=[Evidence(kind="source_quote", quote=quote, start=start, end=start + len(quote), source="original_request")],
        ))
    # A later concrete answer can settle an earlier placeholder for the same decision.
    # Preserve genuine contradictions for the rule engine to evaluate.
    replaceable_fields = {"pages_scope", "content_assets", "definition_of_done", "approver"}
    later_confirmed: set[str] = set()
    current: list[Finding] = []
    for finding in reversed(result):
        if finding.category == FindingCategory.CONFIRMED:
            later_confirmed.add(finding.field_id)
        if (
            finding.field_id in replaceable_fields
            and finding.field_id in later_confirmed
            and finding.description.casefold().strip(".?!") in _VAGUE
        ):
            continue
        current.append(finding)
    return list(reversed(current))
