from __future__ import annotations

import asyncio
import logging

from fastapi import APIRouter, Request

from app.providers.base import ProviderError, ProviderExtractionInput
from app.schemas.brief import GenerateBriefRequest, GenerateBriefResponse
from app.services.composer import compose_brief_response
from app.services.guided import guided_findings
from app.services.input_guard import validate_and_prepare_input
from app.services.pipeline import run_analysis_pipeline
from app.services.technical_discovery import TECHNICAL_DECISIONS, settled_technical_decisions, technical_findings

router = APIRouter(prefix="/api/v1/briefs", tags=["briefs"])
_DISCOVERY_TIMEOUT_SECONDS = 10


@router.post("/technical-discovery", response_model=GenerateBriefResponse)
async def preview_technical_questions(payload: GenerateBriefRequest, request: Request) -> GenerateBriefResponse:
    """Use the configured provider to suggest applicable decisions alongside deterministic rules."""
    settings = request.app.state.settings
    prepared = validate_and_prepare_input(
        payload, max_chars=settings.max_request_chars, max_bytes=settings.max_request_bytes,
    )
    answered = [
        item for item in guided_findings(prepared.original_request, payload.guided_answers)
        if item.field_id in TECHNICAL_DECISIONS
    ]
    local = technical_findings(prepared.original_request, payload.guided_answers, answered)
    context = ProviderExtractionInput(
        prepared.delimited_text, prepared.client_language, prepared.output_language,
        prepared.question_language, timeout_seconds=_DISCOVERY_TIMEOUT_SECONDS,
        settled_decision_ids=settled_technical_decisions([*answered, *local]),
    )
    try:
        nominations = await asyncio.wait_for(
            request.app.state.provider.suggest_technical_gaps(context), timeout=_DISCOVERY_TIMEOUT_SECONDS,
        )
    except (TimeoutError, ProviderError) as exc:
        logging.getLogger(__name__).warning("Technical discovery provider unavailable: %s", type(exc).__name__)
        nominations = []
    technical = technical_findings(prepared.original_request, payload.guided_answers, answered, nominations) if nominations else local
    return compose_brief_response(prepared, [*answered, *technical], [])


@router.post("/generate", response_model=GenerateBriefResponse)
async def generate_brief(
    payload: GenerateBriefRequest,
    request: Request,
) -> GenerateBriefResponse:
    """Analyze a single client project request into a verified, editable draft brief."""
    settings = request.app.state.settings
    provider = request.app.state.provider
    return await run_analysis_pipeline(
        payload,
        provider,
        max_chars=settings.max_request_chars,
        max_bytes=settings.max_request_bytes,
        timeout_seconds=settings.provider_timeout_seconds,
    )
