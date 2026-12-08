from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes.briefs import router as briefs_router
from app.api.routes.health import router as health_router
from app.core.config import Settings, load_settings
from app.providers.base import StructuredBriefProvider
from app.providers.mock import MockStructuredBriefProvider
from app.providers.gemini import GeminiStructuredBriefProvider
from app.schemas.errors import BriefReadyAPIError, ErrorDetail, ErrorResponse


def _make_request_id() -> str:
    return f"req-{uuid.uuid4().hex[:8]}"


def _error_response(
    *,
    status_code: int,
    code: str,
    message: str,
    retryable: bool,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    payload = ErrorResponse(
        error=ErrorDetail(
            code=code,  # type: ignore[arg-type]
            message=message,
            retryable=retryable,
            request_id=_make_request_id(),
        )
    )
    return JSONResponse(status_code=status_code, content=payload.model_dump(), headers=headers)


def _create_provider(cfg: Settings) -> StructuredBriefProvider:
    """Instantiate the configured provider."""
    provider_name = cfg.provider.lower()
    if provider_name == "gemini":
        return GeminiStructuredBriefProvider(max_output_bytes=cfg.max_provider_output_bytes)
    if provider_name == "mock":
        return MockStructuredBriefProvider(scenario="auto")
    raise ValueError("BRIEFREADY_PROVIDER must be 'gemini' or 'mock'.")


def create_app(
    *,
    settings: Settings | None = None,
    provider: StructuredBriefProvider | None = None,
) -> FastAPI:
    """Create the stateless BriefReady FastAPI application."""
    cfg = settings or load_settings()
    active_provider = provider if provider is not None else _create_provider(cfg)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        try:
            yield
        finally:
            if provider is None and isinstance(active_provider, GeminiStructuredBriefProvider):
                await active_provider.aclose()

    app = FastAPI(
        title="BriefReady API",
        version=cfg.app_version,
        docs_url="/docs" if cfg.env == "development" else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    app.state.settings = cfg
    app.state.provider = active_provider

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def enforce_body_size_limit(request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > cfg.max_request_bytes + 4096:
                    return _error_response(
                        status_code=413,
                        code="INPUT_TOO_LARGE",
                        message="Request payload exceeds maximum allowed bytes.",
                        retryable=False,
                    )
            except ValueError:
                pass
        return await call_next(request)

    @app.exception_handler(BriefReadyAPIError)
    async def handle_api_error(_request: Request, exc: BriefReadyAPIError) -> JSONResponse:
        return _error_response(
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            retryable=exc.retryable,
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        # Map empty/whitespace request_text to 400 INVALID_INPUT, size to 413, else 422
        for err in exc.errors():
            loc = err.get("loc", ())
            msg = str(err.get("msg", ""))
            if "request_text" in loc or "request_text" in msg:
                if "non-whitespace" in msg or err.get("type") == "string_too_short":
                    return _error_response(
                        status_code=400,
                        code="INVALID_INPUT",
                        message="Enter a project request before generating a brief.",
                        retryable=False,
                    )
                if "exceeds UTF-8 byte limit" in msg or err.get("type") == "string_too_long":
                    return _error_response(
                        status_code=413,
                        code="INPUT_TOO_LARGE",
                        message="Project request exceeds the maximum allowed size.",
                        retryable=False,
                    )
        return _error_response(
            status_code=422,
            code="INVALID_REQUEST",
            message="Request validation failed. Check required fields and language tags.",
            retryable=False,
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, _exc: Exception) -> JSONResponse:
        return _error_response(
            status_code=500,
            code="INTERNAL_ERROR",
            message="An unexpected server error occurred.",
            retryable=False,
        )

    app.include_router(health_router)
    app.include_router(briefs_router)
    if cfg.static_dir is not None:
        if not (Path(cfg.static_dir) / "index.html").is_file():
            raise RuntimeError("BRIEFREADY_STATIC_DIR must contain the exported index.html.")
        app.mount("/", StaticFiles(directory=cfg.static_dir, html=True), name="frontend")
    return app


app = create_app()
