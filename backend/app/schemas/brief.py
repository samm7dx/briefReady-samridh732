from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

ShortText = Annotated[str, StringConstraints(min_length=1, max_length=500)]
Id = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_-]{0,63}$")]
LanguageTag = Annotated[
    str,
    StringConstraints(pattern=r"^(und|[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*)$", max_length=35),
]


class StrictModel(BaseModel):
    """Base model forbidding unknown fields and preserving exact whitespace."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class FindingCategory(StrEnum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class FindingState(StrEnum):
    CANDIDATE = "candidate"  # internal only; forbidden in API response
    VERIFIED = "verified"  # backend evidence gate passed; not semantic certainty
    NEEDS_REVIEW = "needs_review"  # evidence or interpretation is insufficient
    USER_EDITED = "user_edited"  # client-side edit; never inherits verified status


class EvidenceKind(StrEnum):
    SOURCE_QUOTE = "source_quote"
    CATALOGUE = "catalogue"


class Evidence(StrictModel):
    kind: EvidenceKind
    quote: Annotated[str, StringConstraints(min_length=1, max_length=1000)] | None
    start: int | None = Field(default=None, ge=0)
    end: int | None = Field(default=None, ge=0)
    source: Literal["original_request", "catalogue"]

    @model_validator(mode="after")
    def validate_evidence(self) -> Evidence:
        if self.kind == EvidenceKind.SOURCE_QUOTE:
            if (
                self.source != "original_request"
                or self.quote is None
                or self.start is None
                or self.end is None
            ):
                raise ValueError("source_quote requires original_request, quote, start and end")
            if self.end <= self.start:
                raise ValueError("evidence span must be non-empty")
        elif any(v is not None for v in (self.quote, self.start, self.end)) or self.source != "catalogue":
            raise ValueError("catalogue evidence must not carry a quote or source offsets")
        return self


class Finding(StrictModel):
    id: Id
    category: FindingCategory
    state: FindingState
    field_id: Id
    title: ShortText
    description: ShortText
    rationale: Annotated[str, StringConstraints(max_length=500)] = ""
    evidence: list[Evidence] = Field(max_length=4)
    conflict_group_id: Id | None = None

    @model_validator(mode="after")
    def validate_category_state(self) -> Finding:
        if self.state == FindingState.CANDIDATE:
            raise ValueError("candidate is internal-only and cannot appear in API response")
        if self.category == FindingCategory.MISSING:
            if self.state == FindingState.VERIFIED or any(
                e.kind != EvidenceKind.CATALOGUE for e in self.evidence
            ):
                raise ValueError("missing findings are catalogue-derived, not source-verified")
            if self.state not in (FindingState.NEEDS_REVIEW, FindingState.USER_EDITED):
                raise ValueError("missing finding state must indicate review or user edit")
        elif not self.evidence or any(e.kind != EvidenceKind.SOURCE_QUOTE for e in self.evidence):
            raise ValueError("confirmed/unclear findings require source quote evidence")
        if self.category == FindingCategory.CONFIRMED and self.state != FindingState.VERIFIED:
            raise ValueError("confirmed findings require verified state; edited claims cannot remain Confirmed")
        return self


class Deliverable(StrictModel):
    id: Id
    title: ShortText
    description: Annotated[str, StringConstraints(max_length=500)] = ""
    source_finding_ids: list[Id] = Field(min_length=1, max_length=10)
    kind: Literal["confirmed_scope", "clarification_task"]
    initial_checked: bool = False


class ClientQuestion(StrictModel):
    id: Id
    text: ShortText
    linked_finding_ids: list[Id] = Field(min_length=1, max_length=10)
    priority: Literal["P1", "P2", "P3"] | None = None
    priority_reason: Annotated[str, StringConstraints(max_length=200)] | None = None


class EditableBriefField(StrictModel):
    id: Id
    label: ShortText
    value: Annotated[str, StringConstraints(max_length=1000)]
    status: Literal["confirmed", "to_be_confirmed", "user_edited"]
    source_finding_ids: list[Id] = Field(max_length=10)


class EditableBrief(StrictModel):
    title: ShortText
    draft_label: Literal["Draft — review before sharing"]
    fields: list[EditableBriefField] = Field(max_length=30)
    deliverable_ids: list[Id] = Field(max_length=30)
    question_ids: list[Id] = Field(max_length=7)


class ReviewItem(StrictModel):
    id: Id
    code: Literal["EVIDENCE_NOT_FOUND", "AMBIGUOUS_SPAN", "SEMANTIC_REVIEW", "OUTPUT_DROPPED"]
    message: ShortText
    related_finding_id: Id | None = None


class GuidedAnswer(StrictModel):
    question_id: Annotated[str, StringConstraints(pattern=r"^[a-zA-Z][a-zA-Z0-9_-]{0,63}$")]
    question: Annotated[str, StringConstraints(min_length=1, max_length=500, pattern=r"^[^\r\n]+$")]
    answer: Annotated[str, StringConstraints(min_length=1, max_length=3000)]


class GuidedAnswers(StrictModel):
    version: Literal[1]
    answers: list[GuidedAnswer] = Field(max_length=80)


class WorkflowResolution(StrictModel):
    conflict_id: Id
    quote: ShortText
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    previous_alternative: ShortText | None = None


class GenerateBriefRequest(StrictModel):
    request_text: Annotated[str, StringConstraints(min_length=1, max_length=12000)]
    client_language: LanguageTag = "und"
    output_language: LanguageTag = "en"
    question_language: LanguageTag = "und"
    guided_answers: GuidedAnswers | None = None
    workflow_resolutions: list[WorkflowResolution] = Field(default_factory=list, max_length=8)

    @model_validator(mode="after")
    def validate_source(self) -> GenerateBriefRequest:
        if len({item.conflict_id for item in self.workflow_resolutions}) != len(self.workflow_resolutions):
            raise ValueError("workflow resolutions must be unique")
        if not self.request_text.strip():
            raise ValueError("request_text must contain non-whitespace text")
        if len(self.request_text.encode("utf-8")) > 48 * 1024:
            raise ValueError("request_text exceeds UTF-8 byte limit")
        if self.guided_answers is not None:
            entries = self.guided_answers.answers
            if len({entry.question_id for entry in entries}) != len(entries):
                raise ValueError("guided answer IDs must be unique")
            transcript = "\n\n".join(["Client discovery answers", *(
                f"{entry.question}\n{entry.answer}" for entry in entries
            )])
            if self.request_text != transcript and not self.request_text.startswith(transcript + "\n\nClient clarification:\n"):
                raise ValueError("guided answers must match the original request")
        return self


class GenerateBriefResponse(StrictModel):
    contract_version: Literal["1.0.0"]
    original_request: Annotated[str, StringConstraints(min_length=1, max_length=12000)]
    client_language: LanguageTag
    output_language: LanguageTag
    question_language: LanguageTag
    findings: list[Finding] = Field(max_length=60)
    editable_brief: EditableBrief
    deliverables: list[Deliverable] = Field(max_length=30)
    client_questions: list[ClientQuestion] = Field(max_length=7)
    review_items: list[ReviewItem] = Field(max_length=60)

    @model_validator(mode="after")
    def validate_references_and_evidence(self) -> GenerateBriefResponse:
        findings = {f.id: f for f in self.findings}
        if len(findings) != len(self.findings):
            raise ValueError("finding ids must be unique within response")
        for f in self.findings:
            if f.category != FindingCategory.MISSING:
                for e in f.evidence:
                    assert e.quote is not None and e.start is not None and e.end is not None
                    if e.end > len(self.original_request):
                        raise ValueError("evidence end exceeds source code-point length")
                    if self.original_request[e.start:e.end] != e.quote:
                        raise ValueError("evidence span does not exactly match original_request")
        for q in self.client_questions:
            if any(
                i not in findings
                or findings[i].category not in (FindingCategory.UNCLEAR, FindingCategory.MISSING)
                for i in q.linked_finding_ids
            ):
                raise ValueError("each question must link only to Unclear/Missing findings")
        for d in self.deliverables:
            if any(i not in findings for i in d.source_finding_ids):
                raise ValueError("deliverable references unknown finding")
        return self


# --- Internal candidate schemas (never returned directly in API responses) ---


class CandidateFinding(StrictModel):
    """Untrusted provider-proposed finding prior to deterministic verification."""

    field_id: Id
    category: Literal["confirmed", "unclear"]
    title: ShortText
    description: ShortText
    rationale: Annotated[str, StringConstraints(max_length=500)] = ""
    quotes: list[Annotated[str, StringConstraints(min_length=1, max_length=1000)]] = Field(
        default_factory=list, max_length=4
    )
    conflict_group_id: Id | None = None


class CandidateTechnicalGap(StrictModel):
    """A model can nominate a catalogue decision, with a source quote, for review."""

    decision_id: Id
    quote: Annotated[str, StringConstraints(min_length=8, max_length=360)]


class TechnicalGapExtraction(StrictModel):
    technical_gaps: list[CandidateTechnicalGap] = Field(max_length=8)


class CandidateExtraction(StrictModel):
    """Untrusted structured extraction returned by a StructuredBriefProvider."""

    findings: list[CandidateFinding] = Field(max_length=60)
    technical_gaps: list[CandidateTechnicalGap] = Field(default_factory=list, max_length=8)
