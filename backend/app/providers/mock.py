from __future__ import annotations

import re
from typing import Literal

from pydantic import ValidationError

from app.providers.base import (
    ProviderExtractionInput,
    ProviderInvalidOutputError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    StructuredBriefProvider,
)
from app.schemas.brief import CandidateExtraction, CandidateFinding
from app.services.brief_details import stated_quote

MockScenario = Literal[
    "auto",
    "explicit",
    "ambiguous",
    "missing",
    "contradictory",
    "unsupported_claim",
    "malformed_output",
    "empty_extraction",
    "boundary",
    "timeout",
    "rate_limited",
    "unavailable",
]

_DELIM_START = "<<<CLIENT_REQUEST_START>>>"
_DELIM_END = "<<<CLIENT_REQUEST_END>>>"


def _unwrap_delimited_text(delimited: str) -> str:
    if _DELIM_START in delimited and _DELIM_END in delimited:
        after_start = delimited.split(_DELIM_START, 1)[1]
        return after_start.split(_DELIM_END, 1)[0].strip("\n")
    return delimited


def _find_exact_span(source: str, pattern: str) -> str | None:
    match = re.search(pattern, source, flags=re.IGNORECASE)
    return match.group(0) if match else None


class MockStructuredBriefProvider(StructuredBriefProvider):
    """Deterministic mock provider for offline development and all test scenarios."""

    def __init__(self, scenario: MockScenario = "auto") -> None:
        self.scenario: MockScenario = scenario

    async def extract_candidates(self, payload: ProviderExtractionInput) -> CandidateExtraction:
        raw_text = _unwrap_delimited_text(payload.delimited_text)
        scenario = self.scenario

        if scenario == "timeout":
            raise ProviderTimeoutError("Mock provider simulated timeout.")
        if scenario == "rate_limited":
            raise ProviderRateLimitError("Mock provider simulated rate limit.", retry_after=15)
        if scenario == "unavailable":
            raise ProviderUnavailableError("Mock provider simulated unavailable state.")
        if scenario == "malformed_output":
            try:
                CandidateExtraction.model_validate({"findings": "not-a-list"})
            except ValidationError as exc:
                raise ProviderInvalidOutputError("Mock provider simulated malformed JSON/schema.") from exc
        if scenario == "empty_extraction":
            return CandidateExtraction(findings=[])

        if scenario == "unsupported_claim":
            return CandidateExtraction(
                findings=[
                    CandidateFinding(
                        field_id="budget",
                        category="confirmed",
                        title="Confirmed budget of $50,000",
                        description="The client confirmed a $50,000 budget.",
                        rationale="Simulated hallucinated quote for trust-gate testing.",
                        quotes=["approved budget is $50,000"],
                    )
                ]
            )

        if scenario == "explicit":
            quote = _find_exact_span(raw_text, r"\b(website|web app|mobile app|store|portal)\b")
            findings: list[CandidateFinding] = []
            if quote:
                findings.append(
                    CandidateFinding(
                        field_id="deliverables",
                        category="confirmed",
                        title=f"{quote.capitalize()} requested",
                        description=f"The request explicitly asks for a {quote}.",
                        rationale="Explicit deliverable named in the request.",
                        quotes=[quote],
                    )
                )
            return CandidateExtraction(findings=findings)

        if scenario == "ambiguous":
            quote = _find_exact_span(raw_text, r"\b(modern|quickly|simple|asap|everything|fast)\b")
            if not quote:
                return CandidateExtraction(findings=[])
            return CandidateExtraction(
                findings=[
                    CandidateFinding(
                        field_id="features_constraints",
                        category="unclear",
                        title=f'Ambiguous term "{quote}"',
                        description=f'"{quote}" needs concrete acceptance criteria.',
                        rationale="Vague qualifier without measurable definition.",
                        quotes=[quote],
                    )
                ]
            )

        if scenario == "missing":
            return CandidateExtraction(findings=[])

        if scenario == "contradictory":
            date_matches = list(
                re.finditer(
                    r"\b(?:by|on|before)\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2})\S*(?:\s+\d{1,4})?",
                    raw_text,
                    flags=re.IGNORECASE,
                )
            )
            if len(date_matches) >= 2:
                return CandidateExtraction(
                    findings=[
                        CandidateFinding(
                            field_id="dates",
                            category="unclear",
                            title="Conflicting delivery dates",
                            description="Two different target dates appear in the request.",
                            rationale="Both dates are preserved without choosing a winner.",
                            quotes=[date_matches[0].group(0), date_matches[1].group(0)],
                            conflict_group_id="cg-dates",
                        )
                    ]
                )
            return CandidateExtraction(findings=[])

        if scenario == "boundary":
            first_word = _find_exact_span(raw_text, r"\S+")
            if not first_word:
                return CandidateExtraction(findings=[])
            return CandidateExtraction(
                findings=[
                    CandidateFinding(
                        field_id="deliverables",
                        category="confirmed",
                        title="Boundary request deliverable",
                        description="Captured first token from boundary-length request.",
                        rationale="Validates extraction on boundary-sized inputs.",
                        quotes=[first_word],
                    )
                ]
            )

        # Default "auto" heuristic extraction for local/integration usage
        return self._auto_extract(raw_text)

    def _auto_extract(self, text: str) -> CandidateExtraction:
        findings: list[CandidateFinding] = []

        deliverable_patterns = [
            (r"\bclothing store\b", "Clothing store requested", "The request asks for a clothing store."),
            (r"\bonline store\b", "Online store requested", "The request asks for an online store."),
            (r"\bportfolio website\b", "Portfolio website requested", "The request asks for a portfolio website."),
            (r"\blanding page\b", "Landing page requested", "The request asks for a landing page."),
            (r"\bbusiness website\b", "Business website requested", "The request asks for a business website."),
            (r"\bfood app\b", "Food ordering app requested", "The request asks for a food ordering app."),
            (r"\blearning site\b", "Learning site requested", "The request asks for a learning site."),
            (r"\b(?:build|create|launch|need|want|develop) (?:a |the )?store\b", "Store requested", "The request asks for a store."),
            (r"\b(?:build|create|launch|need|want|develop) (?:a |the )?portal\b", "Portal requested", "The request asks for a portal."),
            (r"\b(?:créer|concevoir|développer|construire) un site web\b", "Website requested", "The request asks for a website."),
            (r"\bwebsite\b", "Website requested", "The request asks for a website."),
            (r"\bweb app\b", "Web application requested", "The request asks for a web application."),
            (r"\bmobile app\b", "Mobile app requested", "The request asks for a mobile app."),
            (r"\bapp\b", "Application requested", "The request asks for an application."),
        ]
        for pattern, title, desc in deliverable_patterns:
            quote = stated_quote(text, pattern)
            if quote:
                findings.append(
                    CandidateFinding(
                        field_id="deliverables",
                        category="confirmed",
                        title=title,
                        description=desc,
                        rationale="Deliverable is explicitly stated in the request.",
                        quotes=[quote],
                    )
                )
                break

        feature_patterns = [
            (r"\bbrowse products\b", "Product browsing requested", "Customers can browse products."),
            (r"\badd to cart\b", "Shopping cart requested", "Customers can add items to a cart."),
            (r"\bmanage students and attendance\b", "Student & attendance management", "App must manage students and attendance."),
            (r"\b(?:register (?:classroom )?attendance|track attendance)\b", "Attendance tracking requested", "The request specifies attendance tracking."),
            (r"\bmultilingual navigation\b", "Multilingual navigation requested", "The request specifies multilingual navigation."),
            (r"\border from nearby restaurants\b", "Nearby restaurant ordering", "Users can order from nearby restaurants."),
            (r"\bbook appointments online\b", "Online appointment booking", "Users can book appointments online."),
            (r"\bcourses and progress tracking\b", "Courses and progress tracking", "Site includes courses and progress tracking."),
        ]
        for pattern, title, desc in feature_patterns:
            quote = stated_quote(text, pattern)
            if quote:
                findings.append(
                    CandidateFinding(
                        field_id="features_constraints",
                        category="confirmed",
                        title=title,
                        description=desc,
                        rationale="Feature is explicitly stated in the request.",
                        quotes=[quote],
                    )
                )

        # Explicit date detection (simple concrete date like "15 Jan", "2026-12-20", "March 10")
        date_matches = list(
            re.finditer(
                r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2})\b",
                text,
                flags=re.IGNORECASE,
            )
        )
        if len(date_matches) == 1:
            q = date_matches[0].group(0)
            findings.append(
                CandidateFinding(
                    field_id="dates",
                    category="confirmed",
                    title="Target date stated",
                    description=f"Target date {q} is stated.",
                    rationale="Concrete calendar date appears in the request.",
                    quotes=[q],
                )
            )
        elif len(date_matches) >= 2:
            findings.append(
                CandidateFinding(
                    field_id="dates",
                    category="unclear",
                    title="Conflicting target dates",
                    description="Multiple dates appear in the request.",
                    rationale="Both dates must be clarified with the client.",
                    quotes=[date_matches[0].group(0), date_matches[1].group(0)],
                    conflict_group_id="cg-dates",
                )
            )

        return CandidateExtraction(findings=findings[:60])
