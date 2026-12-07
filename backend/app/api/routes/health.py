from __future__ import annotations

from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str
    version: str
    contract_version: str
    provider: str


@router.get("/health", response_model=HealthResponse)
async def health_check(request: Request) -> HealthResponse:
    """Minimal service health check without secrets or user data."""
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        version=settings.app_version,
        contract_version=settings.contract_version,
        provider=settings.provider,
    )
