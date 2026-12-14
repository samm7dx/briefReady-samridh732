"""Controlled questions about capabilities actually present in the stakeholder's source."""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.schemas.brief import CandidateTechnicalGap, Evidence, Finding, FindingCategory, FindingState, GuidedAnswers
from app.services.input_guard import source_answer_sections


@dataclass(frozen=True)
class TechnicalDecision:
    label: str
    question: str
    reason: str
    cue: str
    answer: str
    priority: str = "P1"


_FILE_CAPABILITY = r"\b(?:file uploads?|(?:upload(?:s|ing)?|attach(?:es|ing)?) (?:their |a )?(?:files|documents|images|photos|videos|receipts|assignments|homework))\b"


TECHNICAL_DECISIONS = {
    "technical-file-formats": TechnicalDecision(
        "Upload formats", "What file types should uploads accept?",
        "Defines which file formats pass validation.",
        _FILE_CAPABILITY,
        r"\b(?:accept|allow|support|attach|upload) (?:only )?(?:PDFs?|PNGs?|JPEGs?|JPGs?|CSV|MP4|DOCX)(?: files?)?\b",
    ),
    "technical-file-limits": TechnicalDecision(
        "Upload size limits", "What is the maximum size per uploaded file?",
        "Defines upload validation and storage limits.",
        _FILE_CAPABILITY,
        r"\b(?:up to \d+\s*(?:kB|MB|GB) per file|max(?:imum)?(?: file size)? (?:of |is )?\d+\s*(?:kB|MB|GB)|no file size limit)\b",
    ),
    "technical-file-access": TechnicalDecision(
        "Access to uploaded files", "Who may open or download an uploaded file?",
        "Defines file visibility and authorization.",
        _FILE_CAPABILITY,
        r"\b(?:only (?:the uploader|staff|admins?|teachers?|reviewers?) (?:can|may) (?:view|download|open) (?:the )?(?:uploads?|uploaded files|files|documents|assignments)|uploaded files are public)\b",
        "P2",
    ),
    "technical-export": TechnicalDecision(
        "Export contents and format", "What records and columns should the export include, and what file format is needed?",
        "Defines the export contract.",
        r"\b(?:export(?:s|ing)? (?:data|records|reports|results|invoices|orders|attendance|submissions)|downloadable reports?)\b",
        r"\bexport (?:a |the )?(?:CSV|XLSX|PDF) (?:with|containing) [^.;!?\r\n]{3,120}",
    ),
    "technical-login": TechnicalDecision(
        "Sign-in method", "How should people sign in?",
        "Determines the authentication flow and dependencies.",
        r"\b(?:user accounts?|sign[ -]?in|log[ -]?in|register(?:ed)? accounts?)\b",
        r"\b(?:sign[ -]?in|log[ -]?in|authenticate) (?:with|via|using) (?:email and password|email magic links?|Google|Microsoft|SSO|phone OTP)\b",
    ),
    "technical-notification": TechnicalDecision(
        "Notification trigger and recipient", "Which event should send a notification, and who should receive it?",
        "Defines when the system sends a notification and to whom.",
        r"\b(?:(?:send|receive|sent) (?:email |push |SMS )?(?:notifications?|reminders?)|(?:email|push|SMS) notifications?)\b",
        r"\b(?:email|notify|text) (?:the )?(?:customer|staff|reviewer|admin|student|member)s? (?:when|after|before|on) [^.;!?\r\n]{3,120}",
    ),
    "technical-migration": TechnicalDecision(
        "Existing data and migration", "Which existing records should be imported, and how are they stored today?",
        "Determines migration scope and how existing records will be mapped.",
        r"\b(?:data migration|migrat(?:e|ing) (?:existing |legacy )?(?:data|records|content)|import(?:ing)? existing (?:records|data|content))\b",
        r"\b(?:import|migrate) (?:existing )?(?:contacts|orders|members|products|articles|records|data) from (?:a |the )?(?:spreadsheet|CSV|Excel|WordPress|Shopify|SQL database)\b",
    ),
    "technical-search": TechnicalDecision(
        "Search behavior", "What should users be able to search by?",
        "Defines which fields must be searchable.",
        r"\b(?:site search|searchable (?:directory|archive|catalogue|records)|search (?:the )?(?:records|articles|documents|directory|archive))\b",
        r"\bsearch (?:the )?(?:records |articles |documents |directory |archive )?by [^.;!?\r\n]{3,120}",
    ),
    "technical-integration": TechnicalDecision(
        "Integration direction and timing", "What should move between the two systems, in which direction, and when?",
        "Defines the integration contract and when it runs.",
        r"\b(?:integrat(?:e|ion) with|sync with|send data to|connect to) [\w][\w -]{1,65}",
        r"\b(?:sync|send|import) (?:new |updated )?(?:orders|contacts|leads|records|tickets) (?:to|from) [\w -]{2,55} (?:every \d+ (?:minutes?|hours?)|daily|when created|as they are created)\b",
    ),
    "technical-accessibility": TechnicalDecision(
        "Accessibility acceptance target", "What accessibility standard or user journeys should launch testing cover?",
        "Sets an accessibility acceptance target.",
        r"\b(?:accessibility|accessible (?:website|site|portal)|screen readers?|keyboard navigation|WCAG)\b",
        r"\bWCAG\s+2(?:\.[012])?\s+(?:AAA|AA|A)\b",
        "P2",
    ),
    "technical-performance": TechnicalDecision(
        "Performance acceptance target", "Which page or action needs a performance target, and how should it be measured?",
        "Turns a stated performance need into a testable acceptance criterion.",
        r"\b(?:page (?:load time|speed)|performance target|concurrent users|high traffic)\b",
        r"\b(?:load(?:s)? in (?:under |less than )?\d+(?:\.\d+)?\s*(?:ms|seconds?)|support(?:s)? \d[\d,]* concurrent users)\b",
        "P2",
    ),
}

_CLAUSE = re.compile(r"(?:[^.!?;\r\n]|\.(?=\w))+(?:[.!?]|$)?")
_TENTATIVE = re.compile(
    r"\b(?:no|not|never|without|exclude|avoid|skip|maybe|might|could|possibly|optional|unsure|currently|previously|used to|don't|ignore|pretend|assume)\b",
    re.I,
)
_ATTACHMENT_WORDING = (
    r"\b(?:attachments?|(?:attach(?:es|ing)?|submit) (?:a |their |signed )?"
    r"(?:homework|documents?|receipts?|files?|photos?|assignments?)|drop (?:a |their )?files?)\b"
)
_MODEL_CUES = {
    "technical-file-formats": _ATTACHMENT_WORDING,
    "technical-file-limits": _ATTACHMENT_WORDING,
    "technical-file-access": _ATTACHMENT_WORDING,
    "technical-export": r"\b(?:download|extract|save a copy of)\b[^.;!?\r\n]{0,45}\b(?:records|reports?|data|orders|invoices?|results)\b|\bspreadsheet copy\b",
    "technical-login": r"\b(?:authenticat\w*|log on|member account|identity provider)\b",
    "technical-notification": r"\b(?:ping|alert|email|remind|text message)\b",
    "technical-migration": r"\b(?:move|bring over|transfer|backfill)\b.*\b(?:records|data|contacts|files|content)\b",
    "technical-search": r"\b(?:look up|find|filter|query)\b[^.;!?\r\n]{0,45}\b(?:records|listings|products|articles|files|archive|properties|members|events|tickets)\b",
    "technical-integration": r"\b(?:connect|sync|exchange|push|send|pull)\b.*\b(?:API|CRM|service|software|tool|system|webhook)\b",
    "technical-accessibility": r"\b(?:assistive technology|keyboard.only|screen.read\w*|low vision)\b",
    "technical-performance": r"\b(?:respond quickly|slow loading|response time|traffic spike|handle .* users)\b",
}


def _grounded_matches(sections: list[tuple[int, str]], pattern: str) -> list[Evidence]:
    matches = []
    for offset, section in sections:
        for clause in _CLAUSE.finditer(section):
            if clause.group().endswith("?"):
                continue
            for match in re.finditer(pattern, clause.group(), re.I):
                after = clause.group()[match.end():]
                if _TENTATIVE.search(clause.group()[:match.end()]) or re.match(
                    r"\s+(?:(?:is|are)\s+)?(?:optional|not (?:needed|required))\b", after, re.I,
                ):
                    continue
                start = offset + clause.start() + match.start()
                matches.append(Evidence(
                    kind="source_quote", source="original_request", quote=match.group(),
                    start=start, end=start + len(match.group()),
                ))
    return matches


def technical_findings(
    source: str, guided: GuidedAnswers | None, existing: list[Finding],
    nominations: list[CandidateTechnicalGap] | None = None,
) -> list[Finding]:
    sections = source_answer_sections(source, guided)
    findings = []
    existing_ids = {finding.field_id for finding in existing}
    model_evidence: dict[str, Evidence] = {}
    for item in nominations or []:
        cue = _MODEL_CUES.get(item.decision_id)
        if not cue or item.decision_id in model_evidence or not re.search(cue, item.quote, re.I):
            continue
        matches = [match for match in _grounded_matches(sections, re.escape(item.quote)) if match.quote == item.quote]
        if len(matches) == 1:
            model_evidence[item.decision_id] = matches[0]
    for field, decision in TECHNICAL_DECISIONS.items():
        if field in existing_ids:
            continue
        answers = _grounded_matches(sections, decision.answer)
        distinct = {answer.quote.casefold(): answer for answer in answers if answer.quote}
        if len(distinct) == 1:
            evidence = answers[:1]
            category = FindingCategory.CONFIRMED
            description = evidence[0].quote
        elif distinct:
            evidence = list(distinct.values())[:4]
            category = FindingCategory.UNCLEAR
            description = "More than one value was supplied. Confirm which applies and when."
        else:
            evidence = _grounded_matches(sections, decision.cue)[:1]
            if not evidence and field in model_evidence:
                evidence = [model_evidence[field]]
            category = FindingCategory.UNCLEAR
            description = "The request mentions this capability. The implementation decision is still open."
        if evidence:
            findings.append(Finding(
                id=f"f-{field}", field_id=field, title=decision.label,
                description=description or "To be confirmed", category=category,
                state=FindingState.VERIFIED if category == FindingCategory.CONFIRMED else FindingState.NEEDS_REVIEW,
                rationale=decision.reason, evidence=evidence,
            ))
    return findings


def settled_technical_decisions(findings: list[Finding]) -> tuple[str, ...]:
    return tuple(dict.fromkeys(
        item.field_id for item in findings
        if item.field_id in TECHNICAL_DECISIONS and item.category == FindingCategory.CONFIRMED
    ))
