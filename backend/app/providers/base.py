from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass

from app.schemas.brief import CandidateExtraction, CandidateTechnicalGap


class ProviderError(Exception):
    """Base error raised by provider adapters."""


class ProviderTimeoutError(ProviderError):
    """Provider exceeded configured deadline."""


class ProviderRateLimitError(ProviderError):
    """Provider reported rate or quota limit."""

    def __init__(self, message: str = "Rate limit exceeded", retry_after: int | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class ProviderUnavailableError(ProviderError):
    """Provider is not configured or unreachable."""


class ProviderInvalidOutputError(ProviderError):
    """Provider returned unparsable or schema-invalid output."""


@dataclass(frozen=True)
class ProviderExtractionInput:
    """Bounded, delimited input passed to a StructuredBriefProvider."""

    delimited_text: str
    client_language: str
    output_language: str
    question_language: str
    timeout_seconds: float = 30.0
    settled_decision_ids: tuple[str, ...] = ()


class StructuredBriefProvider(ABC):
    """Provider-agnostic interface for structured candidate extraction (no tools)."""

    extractive_evidence = False

    @abstractmethod
    async def extract_candidates(self, payload: ProviderExtractionInput) -> CandidateExtraction:
        """Return untrusted candidate findings from bounded client request text."""

    async def suggest_technical_gaps(self, payload: ProviderExtractionInput) -> list[CandidateTechnicalGap]:
        """Optional model assistance for discovery before the final analysis."""
        return []
