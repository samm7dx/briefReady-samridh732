from __future__ import annotations

import asyncio

from app.providers.base import (
    ProviderError,
    ProviderExtractionInput,
    ProviderInvalidOutputError,
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    StructuredBriefProvider,
)
from app.schemas.brief import GenerateBriefRequest, GenerateBriefResponse
from app.schemas.errors import BriefReadyAPIError
from app.services.brief_details import enrich_brief
from app.services.composer import compose_brief_response
from app.services.evidence import verify_candidate_findings
from app.services.guided import guided_findings, guided_open_decisions
from app.services.input_guard import source_answer_sections, validate_and_prepare_input
from app.services.rules_engine import apply_deterministic_rules
from app.services.technical_discovery import settled_technical_decisions, technical_findings
from app.services.workflow_conflicts import overlaps_workflow_rule, review_workflow_rules


async def _call_provider_with_retry(
    provider: StructuredBriefProvider,
    payload: ProviderExtractionInput,
    timeout_seconds: float,
):
    """Call the provider with a timeout and at most one retry after a timeout."""
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            return await asyncio.wait_for(
                provider.extract_candidates(payload),
                timeout=timeout_seconds,
            )
        except (TimeoutError, ProviderTimeoutError) as exc:
            last_exc = exc
            if attempt == 0:
                continue
            raise BriefReadyAPIError(
                status_code=504,
                code="PROVIDER_TIMEOUT",
                message="The analysis service took too long. Please retry.",
                retryable=True,
            ) from exc
        except ProviderRateLimitError as exc:
            headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after is not None else {}
            raise BriefReadyAPIError(
                status_code=429,
                code="RATE_LIMITED",
                message="The analysis service is temporarily rate limited. Please retry shortly.",
                retryable=True,
                headers=headers,
            ) from exc
        except ProviderUnavailableError as exc:
            raise BriefReadyAPIError(
                status_code=503,
                code="PROVIDER_UNAVAILABLE",
                message="The analysis service is currently unavailable.",
                retryable=True,
            ) from exc
        except ProviderInvalidOutputError as exc:
            # No retry for schema or evidence defects per API_CONTRACT.md §2
            raise BriefReadyAPIError(
                status_code=502,
                code="PROVIDER_INVALID_OUTPUT",
                message="The analysis service returned an invalid structure. Please retry.",
                retryable=False,
            ) from exc
        except ProviderError as exc:
            raise BriefReadyAPIError(
                status_code=502,
                code="PROVIDER_INVALID_OUTPUT",
                message="The analysis service could not process the request.",
                retryable=False,
            ) from exc

    raise BriefReadyAPIError(
        status_code=504,
        code="PROVIDER_TIMEOUT",
        message="The analysis service took too long. Please retry.",
        retryable=True,
    ) from last_exc


async def run_analysis_pipeline(
    request: GenerateBriefRequest,
    provider: StructuredBriefProvider,
    *,
    max_chars: int = 12_000,
    max_bytes: int = 48 * 1024,
    timeout_seconds: float = 30.0,
) -> GenerateBriefResponse:
    """Execute the full stateless BriefReady analysis pipeline."""
    prepared = validate_and_prepare_input(
        request,
        max_chars=max_chars,
        max_bytes=max_bytes,
    )
    sections = source_answer_sections(prepared.original_request, request.guided_answers)
    stakeholder_text = prepared.original_request
    if request.guided_answers:
        # Preserve source offsets while preventing UI questions from supplying rule evidence.
        masked = ["\n" if char == "\n" else " " for char in stakeholder_text]
        for offset, text in sections:
            masked[offset:offset + len(text)] = text
        stakeholder_text = "".join(masked)
    workflow_findings, workflow_alternatives = review_workflow_rules(
        stakeholder_text, request.workflow_resolutions,
    )
    explicit_answers = guided_findings(prepared.original_request, request.guided_answers)
    local_technical = technical_findings(prepared.original_request, request.guided_answers, explicit_answers)
    extraction_input = ProviderExtractionInput(
        delimited_text=prepared.delimited_text,
        client_language=prepared.client_language,
        output_language=prepared.output_language,
        question_language=prepared.question_language,
        timeout_seconds=timeout_seconds,
        settled_decision_ids=settled_technical_decisions([*explicit_answers, *local_technical]),
    )
    candidates = await _call_provider_with_retry(provider, extraction_input, timeout_seconds)
    verification = verify_candidate_findings(
        prepared.original_request, candidates.findings, answer_sections=sections,
        extractive=provider.extractive_evidence,
    )
    provider_findings = [
        finding for finding in verification.findings
        if finding.category != "confirmed" or not any(
            reply.field_id == finding.field_id and any(
                provider_quote.quote and provider_quote.quote in (reply.evidence[0].quote or "")
                for provider_quote in finding.evidence
            ) for reply in explicit_answers
        )
    ]
    grounded = [
        *workflow_findings,
        *(finding for finding in [*explicit_answers, *provider_findings]
          if not overlaps_workflow_rule(finding, workflow_alternatives)),
        *guided_open_decisions(request.guided_answers),
    ]
    enriched = enrich_brief(prepared.original_request, request.guided_answers, grounded)
    technical = technical_findings(
        prepared.original_request, request.guided_answers, enriched, candidates.technical_gaps,
    ) if candidates.technical_gaps else local_technical
    ruled_findings = apply_deterministic_rules(stakeholder_text, [*enriched, *technical])
    return compose_brief_response(prepared, ruled_findings, verification.review_items)
