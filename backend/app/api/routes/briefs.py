from __future__ import annotations

from fastapi import APIRouter, Request

from app.schemas.brief import GenerateBriefRequest, GenerateBriefResponse
from app.services.pipeline import run_analysis_pipeline

router = APIRouter(prefix="/api/v1/briefs", tags=["briefs"])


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
