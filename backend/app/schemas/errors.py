from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict

ErrorCode = Literal[
    "INVALID_INPUT",
    "INPUT_TOO_LARGE",
    "INVALID_REQUEST",
    "RATE_LIMITED",
    "PROVIDER_INVALID_OUTPUT",
    "OUTPUT_VALIDATION_FAILED",
    "PROVIDER_UNAVAILABLE",
    "PROVIDER_TIMEOUT",
    "INTERNAL_ERROR",
]


class ErrorDetail(BaseModel):
    """Safe, non-sensitive API error payload."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)

    code: ErrorCode
    message: str
    retryable: bool
    request_id: str


class ErrorResponse(BaseModel):
    """Top-level error envelope matching API Contract v1.0.0."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)

    error: ErrorDetail


class BriefReadyAPIError(Exception):
    """Domain exception mapped to safe JSON error envelopes."""

    def __init__(
        self,
        *,
        status_code: int,
        code: ErrorCode,
        message: str,
        retryable: bool = False,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.retryable = retryable
        self.headers = headers or {}
