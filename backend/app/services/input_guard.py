from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from app.schemas.brief import GenerateBriefRequest, GuidedAnswers
from app.schemas.errors import BriefReadyAPIError

_DELIM_START = "<<<CLIENT_REQUEST_START>>>"
_DELIM_END = "<<<CLIENT_REQUEST_END>>>"


@dataclass(frozen=True)
class PreparedInput:
    """Validated request with immutable original text and derived working representations."""

    original_request: str
    working_text: str
    delimited_text: str
    client_language: str
    output_language: str
    question_language: str


def source_answer_sections(source: str, guided: GuidedAnswers | None) -> list[tuple[int, str]]:
    """Keep verbatim stakeholder answers and their source offsets, excluding UI prompts."""
    if guided is None:
        return [(0, source)]
    sections = []
    offset = len("Client discovery answers")
    for entry in guided.answers:
        offset += len(entry.question) + 3
        sections.append((offset, entry.answer))
        offset += len(entry.answer)
    marker = "\n\nClient clarification:\n"
    if source[offset:].startswith(marker):
        offset += len(marker)
        sections.append((offset, source[offset:]))
    return sections


def validate_and_prepare_input(
    request: GenerateBriefRequest,
    *,
    max_chars: int = 12_000,
    max_bytes: int = 48 * 1024,
) -> PreparedInput:
    """Validate bounds without mutating original_request; normalize only working_text."""
    raw = request.request_text
    if not raw.strip():
        raise BriefReadyAPIError(
            status_code=400,
            code="INVALID_INPUT",
            message="Enter a project request before generating a brief.",
            retryable=False,
        )
    if len(raw) > max_chars or len(raw.encode("utf-8")) > max_bytes:
        raise BriefReadyAPIError(
            status_code=413,
            code="INPUT_TOO_LARGE",
            message="Project request exceeds the maximum allowed size.",
            retryable=False,
        )

    # Normalize only the working copy for pattern matching; original_request stays untouched.
    working = unicodedata.normalize("NFC", raw)
    working = re.sub(r"[ \t\r\n]+", " ", working).strip()
    delimited = f"{_DELIM_START}\n{raw}\n{_DELIM_END}"

    return PreparedInput(
        original_request=raw,
        working_text=working,
        delimited_text=delimited,
        client_language=request.client_language,
        output_language=request.output_language,
        question_language=request.question_language,
    )
