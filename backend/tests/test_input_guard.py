from __future__ import annotations

import pytest

from app.schemas.brief import GenerateBriefRequest
from app.schemas.errors import BriefReadyAPIError
from app.services.input_guard import validate_and_prepare_input


def test_whitespace_only_rejected() -> None:
    with pytest.raises(ValueError):
        GenerateBriefRequest(request_text="   \n\t  ")

    req = GenerateBriefRequest.model_construct(
        request_text="   \n\t  ",
        client_language="und",
        output_language="en",
        question_language="und",
    )
    with pytest.raises(BriefReadyAPIError) as exc_info:
        validate_and_prepare_input(req)
    assert exc_info.value.status_code == 400
    assert exc_info.value.code == "INVALID_INPUT"


def test_char_and_byte_limits() -> None:
    # Exactly 12,000 ASCII chars (12,000 bytes) succeeds
    req_ok = GenerateBriefRequest(request_text="a" * 12_000)
    prepared = validate_and_prepare_input(req_ok)
    assert len(prepared.original_request) == 12_000

    # 12,000 4-byte emoji + 1 = 48,004 bytes? Even 12,000 * 4 = 48,000 <= 48 KiB (49,152)
    # Use 12,001 chars via model_construct to verify guard rejects >12,000 chars
    req_chars = GenerateBriefRequest.model_construct(
        request_text="a" * 12_001,
        client_language="und",
        output_language="en",
        question_language="und",
    )
    with pytest.raises(BriefReadyAPIError) as exc_info:
        validate_and_prepare_input(req_chars)
    assert exc_info.value.status_code == 413
    assert exc_info.value.code == "INPUT_TOO_LARGE"


def test_original_request_preserved_verbatim() -> None:
    raw = "  Build\r\n  cafe\u0301   website  \n"
    req = GenerateBriefRequest(request_text=raw)
    prepared = validate_and_prepare_input(req)
    assert prepared.original_request == raw
    assert prepared.working_text == "Build café website"
    assert "<<<CLIENT_REQUEST_START>>>" in prepared.delimited_text
    assert raw in prepared.delimited_text
