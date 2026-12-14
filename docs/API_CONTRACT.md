# BriefReady API Contract — Contract Freeze

**Status:** Implemented engineering contract for the BriefReady API.  
**Contract version:** `1.0.0`  
**Authority:** Product/engineering decision. The official problem statement requires the product behavior, not these JSON names, limits, or HTTP mappings.  
**Source:** [Round 1 plan](hackathon/briefready-round-1-plan.pdf), pp. 2, 5–9; `docs/PRD.md` §§5, 7, 9–10; this document supersedes the illustrative shapes in PRD §11.

## 1. Contract decisions

- `POST /api/v1/briefs/generate` accepts one text request and three separate language tags. Audio is excluded.
- Exact request text is immutable source material for the lifetime of a response. Validate blankness using a derived/trimmed view; never trim, normalize, translate, or replace the stored source.
- Findings are typed by product category (`confirmed`, `unclear`, `missing`) and have a separate processing state (`candidate`, `verified`, `needs_review`, `user_edited`). A finding is renderable as Confirmed only when its state is `verified`, with evidence verified by backend code against the original source. `candidate` is an internal model-output state and is never returned as a confirmed user-facing fact.
- Missing findings have no evidence; their provenance is `catalogue`. Source-derived findings use original-source evidence only. Translated text cannot serve as a verbatim quote.
- Offsets are zero-based, start-inclusive/end-exclusive **Unicode code-point indices** into the exact Python string `original_request` (equivalent to Python string indexing). JavaScript clients MUST convert to UTF-16 code-unit positions before using native string slicing/DOM APIs. Do not use UTF-8 byte offsets or browser `.length` as the contract unit.
- Editing never mutates `original_request` or source evidence. An edited finding's state becomes `user_edited`; it is no longer represented as verified model/source content. User edits cannot be promoted back to `verified` through this API. The frontend holds edits locally; no persistence endpoint exists.
- Every client question must link to at least one returned `unclear` or `missing` finding. A question may not link to confirmed findings.
- `POST /api/v1/briefs/technical-discovery` accepts the same validated transcript and response shapes. It checks stakeholder wording against a technical decision catalogue. In Gemini mode, the model can nominate catalogue decisions using verbatim source excerpts. Timeouts and provider errors leave the deterministic preview available. The normal generation endpoint applies the same evidence checks to its model nominations.
- Guided interview prompts are excluded as evidence. Technical follow-ups use server-written questions and link to the exact stakeholder statement that made the decision applicable.
- Stable IDs are unique within a single response only; no cross-run identity is promised.

## 2. Limits and validation

All limits below are team engineering decisions, not organizer requirements:

| Constraint | Frozen limit |
|---|---:|
| `request_text` | 1–12,000 Unicode code points; reject empty/whitespace-only |
| `guided_answers` | Optional versioned metadata for guided intake. Paste-only requests can omit it. |
| `workflow_resolutions` | Optional array of up to eight explicit workflow rule choices. Each conflict ID may appear once. |
| Request bytes | 48 KiB UTF-8 maximum |
| Language tags | BCP 47-like tag, 2–35 ASCII characters; allow `und`; values are metadata, not proof of support |
| Findings | At most 60 total; at most 30 per category |
| Evidence per finding | 0–4; Missing requires 0; source-based finding requires ≥1 |
| Questions | 0–7 |
| Deliverables | 0–30 |
| Review items | 0–60 |
| Display text | Title/label 1–500 chars; description 1–500 (deliverable description 0–500); rationale 0–500; question 1–500; `priority_reason` 0–200; brief field value 0–1000 |
| Provider candidate output | At most 24 KiB UTF-8 and 8,000 generated tokens (provider adapter must enforce where supported) |
| Provider call | 30 seconds per attempt, with at most one retry after a timeout. Rate and quota errors return immediately. |

Enforce body-size limits before JSON parsing where the ASGI server allows. Reject unknown request fields (`extra="forbid"`). Response and provider payloads also reject unknown fields. Output limits apply before returning a response; if deterministic composition exceeds a limit, return a safe server error rather than silently truncate a linked structure.

## 3. Pydantic v2 model definitions

The following is the normative model definition, intended to be copied into backend schema implementation. It uses Pydantic v2 APIs and requires **Python `>=3.11`** (for `enum.StrEnum`). On the local Windows environment, Python 3.14 is available via the `py` launcher (`py -3.14`); do not assume bare `python` on `PATH` uses `>=3.11`. The endpoint is not implemented by this document.

```python
from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

ShortText = Annotated[str, StringConstraints(min_length=1, max_length=500)]
Id = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_-]{0,63}$")]
LanguageTag = Annotated[str, StringConstraints(pattern=r"^(und|[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*)$", max_length=35)]

class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)

class FindingCategory(StrEnum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"

class FindingState(StrEnum):
    CANDIDATE = "candidate"       # internal only; forbidden in API response
    VERIFIED = "verified"         # backend evidence gate passed; not semantic certainty
    NEEDS_REVIEW = "needs_review" # evidence or interpretation is insufficient
    USER_EDITED = "user_edited"   # client-side edit; never inherits verified status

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
    def validate_evidence(self):
        if self.kind == EvidenceKind.SOURCE_QUOTE:
            if self.source != "original_request" or self.quote is None or self.start is None or self.end is None:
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
    def validate_category_state(self):
        if self.state == FindingState.CANDIDATE:
            raise ValueError("candidate is internal-only and cannot appear in API response")
        if self.category == FindingCategory.MISSING:
            if self.state == FindingState.VERIFIED or any(e.kind != EvidenceKind.CATALOGUE for e in self.evidence):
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
    def validate_source(self):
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
    def validate_references_and_evidence(self):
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
            if any(i not in findings or findings[i].category not in (FindingCategory.UNCLEAR, FindingCategory.MISSING)
                   for i in q.linked_finding_ids):
                raise ValueError("each question must link only to Unclear/Missing findings")
        for d in self.deliverables:
            if any(i not in findings for i in d.source_finding_ids):
                raise ValueError("deliverable references unknown finding")
        return self
```

**Required implementation note:** Pydantic model validation above checks structural and exact-span constraints. The service must additionally prove `original_request == request.request_text`, enforce finding-count per category, require `verified` findings' evidence verifier result, validate all `EditableBrief` IDs, and ensure each `confirmed_scope` deliverable/confirmed field references only verified Confirmed findings. Those checks require request context or service-level validation and are intentionally not claimed as model-only guarantees.

`candidate` is an internal candidate-extraction enum, not a valid response state. The provider candidate schema may use candidate state, but it must be a separate internal model and pass through the verifier. The public response schema must reject candidate.

## 4. Nine-field catalogue and applicability

This catalogue is based on Round 1 p. 2 and examples on pp. 5–6. Field IDs and applicability rules below are team decisions to operationalize that proposal. Catalogue absence means no relevant statement was found; it does not mean the client has made a decision in either direction.

| Field ID | Field | Applicable when | Applicability / missing rule |
|---|---|---|---|
| `deliverables` | Deliverables / project type | Always | At least one output must be stated; broad labels are still valid but may coexist with an Unclear scope finding. |
| `features_constraints` | Features and constraints | Digital project always | Missing if no functional requirement/constraint is stated. Do not infer features from project type. |
| `dates` | Deadline / schedule | Always | Missing if no timing is stated; vague timing such as “quickly” creates Unclear and does not count as a confirmed date. |
| `responsibilities` | Client/developer responsibilities | Always | Missing if no ownership/inputs/approval responsibility is stated. |
| `pages_scope` | Pages / scope boundary | Web/site/app project | Missing if no pages, screens, modules, or explicit scope boundary is stated. |
| `content_assets` | Content / assets | Project needs client-provided content/assets or design/media | Missing only when applicability is established by the stated deliverable/context; otherwise omit rather than ask generically. |
| `budget` | Budget / commercial constraint | Always relevant before estimation, but optional in brief | Missing when no budget/range/price constraint is stated; ask only as a clarification decision, not as an assumed prerequisite to all work. |
| `definition_of_done` | Acceptance / definition of done | Always | Missing if no testable acceptance, completion, or approval criterion is stated. |
| `approver` | Decision-maker / approver | Multi-stakeholder or explicit approval/handoff context; otherwise conditional | Missing only if context establishes multiple stakeholders or approval, and no responsible approver is stated. |

Rules: (1) emit a Missing finding only for applicable fields with no direct statement; (2) an applicable field with vague or conflicting statements is Unclear, not Missing; (3) do not create a Missing finding solely because a field is commonly useful; (4) each emitted missing field gets a catalogue evidence object and “To be confirmed”; (5) keep a concise deterministic relevance reason; (6) field inference itself is a bounded heuristic and must be reported as a limitation.

## 5. Complete request and response examples

### Guided intake metadata

The optional `guided_answers` object has `version: 1` and an ordered `answers` array. Each entry contains a unique `question_id`, the displayed one-line `question`, and the recorded `answer`. The transcript starts with `Client discovery answers` and separates each question/answer block by a blank line. The API validates the reconstructed transcript against `request_text`. It also accepts a subsequent clarification appended under `Client clarification:`.

To confirm a supported workflow conflict, repeat the same request with a `workflow_resolutions` entry containing its `conflict_group_id` as `conflict_id` and the selected evidence's exact `quote`, `start`, and `end`. Offsets are Unicode code points. The server re-detects the conflict and verifies the choice against the source before composing the brief. A stale or invalid choice returns `422 INVALID_REQUEST`. The original request remains intact.

For an existing decision carried into a revision, send the competing quote as `previous_alternative` with rebased offsets. The API carries the decision only if the same conflict and both quotes still match. A changed pair that still conflicts stays open for review.

The backend maps recognized decisions by stable ID and computes Unicode evidence offsets from the matching transcript. The payload supplies neither evidence offsets nor trust classifications. A proposed reservation test enters the transcript only after the client records an approved or custom test.

### Request

```json
{
  "request_text": "Build a modern website quickly.",
  "client_language": "en",
  "output_language": "en",
  "question_language": "en"
}
```

### Response

```json
{
  "contract_version": "1.0.0",
  "original_request": "Build a modern website quickly.",
  "client_language": "en",
  "output_language": "en",
  "question_language": "en",
  "findings": [
    {
      "id": "f-website",
      "category": "confirmed",
      "state": "verified",
      "field_id": "deliverables",
      "title": "Website requested",
      "description": "The request asks for a website.",
      "rationale": "The wording explicitly names a website; this does not establish pages or features.",
      "evidence": [
        {
          "kind": "source_quote",
          "quote": "website",
          "start": 15,
          "end": 22,
          "source": "original_request"
        }
      ],
      "conflict_group_id": null
    },
    {
      "id": "f-modern",
      "category": "unclear",
      "state": "needs_review",
      "field_id": "features_constraints",
      "title": "Style direction is vague",
      "description": "“Modern” has no agreed visual examples or criteria.",
      "rationale": "Request concrete references or design constraints.",
      "evidence": [
        {
          "kind": "source_quote",
          "quote": "modern",
          "start": 8,
          "end": 14,
          "source": "original_request"
        }
      ],
      "conflict_group_id": null
    },
    {
      "id": "f-quickly",
      "category": "unclear",
      "state": "needs_review",
      "field_id": "dates",
      "title": "Timeline is vague",
      "description": "“Quickly” does not specify a date or schedule.",
      "rationale": "A concrete target date is needed to plan delivery.",
      "evidence": [
        {
          "kind": "source_quote",
          "quote": "quickly",
          "start": 23,
          "end": 30,
          "source": "original_request"
        }
      ],
      "conflict_group_id": null
    },
    {
      "id": "f-pages",
      "category": "missing",
      "state": "needs_review",
      "field_id": "pages_scope",
      "title": "Pages and scope",
      "description": "To be confirmed",
      "rationale": "A website is named, but no page or scope details are stated.",
      "evidence": [
        {
          "kind": "catalogue",
          "quote": null,
          "start": null,
          "end": null,
          "source": "catalogue"
        }
      ],
      "conflict_group_id": null
    },
    {
      "id": "f-responsibilities",
      "category": "missing",
      "state": "needs_review",
      "field_id": "responsibilities",
      "title": "Client and developer responsibilities",
      "description": "To be confirmed",
      "rationale": "No ownership of content, inputs, or approvals is stated.",
      "evidence": [
        {
          "kind": "catalogue",
          "quote": null,
          "start": null,
          "end": null,
          "source": "catalogue"
        }
      ],
      "conflict_group_id": null
    },
    {
      "id": "f-budget",
      "category": "missing",
      "state": "needs_review",
      "field_id": "budget",
      "title": "Budget or commercial constraint",
      "description": "To be confirmed",
      "rationale": "No budget range or commercial constraint is stated.",
      "evidence": [
        {
          "kind": "catalogue",
          "quote": null,
          "start": null,
          "end": null,
          "source": "catalogue"
        }
      ],
      "conflict_group_id": null
    },
    {
      "id": "f-definition-of-done",
      "category": "missing",
      "state": "needs_review",
      "field_id": "definition_of_done",
      "title": "Acceptance and definition of done",
      "description": "To be confirmed",
      "rationale": "No completion or acceptance criteria are stated.",
      "evidence": [
        {
          "kind": "catalogue",
          "quote": null,
          "start": null,
          "end": null,
          "source": "catalogue"
        }
      ],
      "conflict_group_id": null
    }
  ],
  "editable_brief": {
    "title": "Project brief",
    "draft_label": "Draft — review before sharing",
    "fields": [
      {
        "id": "bf-deliverable",
        "label": "Deliverable",
        "value": "Website",
        "status": "confirmed",
        "source_finding_ids": ["f-website"]
      },
      {
        "id": "bf-features",
        "label": "Features and constraints",
        "value": "To be confirmed",
        "status": "to_be_confirmed",
        "source_finding_ids": ["f-modern"]
      },
      {
        "id": "bf-dates",
        "label": "Deadline / schedule",
        "value": "To be confirmed",
        "status": "to_be_confirmed",
        "source_finding_ids": ["f-quickly"]
      },
      {
        "id": "bf-pages",
        "label": "Pages and scope",
        "value": "To be confirmed",
        "status": "to_be_confirmed",
        "source_finding_ids": ["f-pages"]
      },
      {
        "id": "bf-responsibilities",
        "label": "Client/developer responsibilities",
        "value": "To be confirmed",
        "status": "to_be_confirmed",
        "source_finding_ids": ["f-responsibilities"]
      },
      {
        "id": "bf-budget",
        "label": "Budget / commercial constraint",
        "value": "To be confirmed",
        "status": "to_be_confirmed",
        "source_finding_ids": ["f-budget"]
      },
      {
        "id": "bf-definition-of-done",
        "label": "Acceptance / definition of done",
        "value": "To be confirmed",
        "status": "to_be_confirmed",
        "source_finding_ids": ["f-definition-of-done"]
      }
    ],
    "deliverable_ids": ["d-website", "d-scope", "d-responsibilities", "d-dod"],
    "question_ids": ["q-pages", "q-deadline", "q-responsibilities", "q-style", "q-dod", "q-budget"]
  },
  "deliverables": [
    {
      "id": "d-website",
      "title": "Build the requested website",
      "description": "Website is explicitly requested.",
      "source_finding_ids": ["f-website"],
      "kind": "confirmed_scope",
      "initial_checked": false
    },
    {
      "id": "d-scope",
      "title": "Confirm required pages and scope",
      "description": "Clarification task; not a committed feature.",
      "source_finding_ids": ["f-pages"],
      "kind": "clarification_task",
      "initial_checked": false
    },
    {
      "id": "d-responsibilities",
      "title": "Confirm client and developer responsibilities",
      "description": "Clarification task; not a committed feature.",
      "source_finding_ids": ["f-responsibilities"],
      "kind": "clarification_task",
      "initial_checked": false
    },
    {
      "id": "d-dod",
      "title": "Confirm acceptance and definition of done",
      "description": "Clarification task; not a committed feature.",
      "source_finding_ids": ["f-definition-of-done"],
      "kind": "clarification_task",
      "initial_checked": false
    }
  ],
  "client_questions": [
    {
      "id": "q-pages",
      "text": "Which pages and features must the website include?",
      "linked_finding_ids": ["f-pages"],
      "priority": "P1",
      "priority_reason": "Blocks scope and estimation."
    },
    {
      "id": "q-deadline",
      "text": "What delivery date should we plan for?",
      "linked_finding_ids": ["f-quickly"],
      "priority": "P1",
      "priority_reason": "Blocks schedule planning."
    },
    {
      "id": "q-responsibilities",
      "text": "Who will provide copy, images, and final approvals?",
      "linked_finding_ids": ["f-responsibilities"],
      "priority": "P1",
      "priority_reason": "Blocks handoff and ownership."
    },
    {
      "id": "q-style",
      "text": "What does “modern” mean for this website? Can you share examples?",
      "linked_finding_ids": ["f-modern"],
      "priority": "P2",
      "priority_reason": "Affects design quality and acceptance."
    },
    {
      "id": "q-dod",
      "text": "What criteria will confirm the website is complete and ready to launch?",
      "linked_finding_ids": ["f-definition-of-done"],
      "priority": "P2",
      "priority_reason": "Affects acceptance and sign-off."
    },
    {
      "id": "q-budget",
      "text": "Do you have a target budget range for this project?",
      "linked_finding_ids": ["f-budget"],
      "priority": "P3",
      "priority_reason": "Helps align scope options."
    }
  ],
  "review_items": []
}
```

The offsets in this example are Unicode code-point indices: `modern` starts at 8 and ends at 14, `website` starts at 15 and ends at 22, and `quickly` starts at 23 and ends at 30 in the exact request string. For any finding with `state=needs_review`, the evidence is still source-verifiable but semantic classification is not confirmed. No client-facing `candidate` state is valid.

## 6. Editing and trust-state rules

The API returns immutable source plus a structured initial result. Editing is a client-side operation, not an API mutation:

1. `original_request` is displayed read-only and never included in editable controls.
2. If a user edits a finding's title/description/category, mark the local finding `user_edited`; remove any “verified” badge. Preserve evidence as provenance but label it “original source evidence; interpretation edited.” A user-edited item must not remain in Confirmed status; represent it as Unclear or a separate user note in the UI.
3. Editing an editable brief field sets its brief-field status to `user_edited`; clear `source_finding_ids` if the edited content is no longer directly supported. The field cannot claim confirmed status unless unchanged and still linked to a verified finding.
4. Editing a question preserves its finding links if still relevant; otherwise remove or replace links before copying. Questions must remain linked to Unclear/Missing items.
5. Checklist completion toggles `checked` in browser state only; it does not change requirement evidence or verification.
6. Clipboard serialization uses current edited state and includes the draft/review notice. API response is not mutated or persisted.

## 7. Errors, status and retry policy

Error envelope:

```json
{
  "error": {
    "code": "PROVIDER_TIMEOUT",
    "message": "The analysis service took too long. Please retry.",
    "retryable": true,
    "request_id": "req-7c3e"
  }
}
```

| HTTP | Error code | Retryable | Meaning |
|---:|---|---|---|
| 400 | `INVALID_INPUT` | No | Empty/whitespace-only request |
| 413 | `INPUT_TOO_LARGE` | No | UTF-8 bytes or code-point limit exceeded |
| 422 | `INVALID_REQUEST` | No | Invalid JSON, unknown fields, language tag or request shape |
| 429 | `RATE_LIMITED` | Yes, after `Retry-After` | Application/provider rate limit; never automatic tight-loop retries |
| 502 | `PROVIDER_INVALID_OUTPUT` | No automatic retry | Provider response incomplete, too large, unparsable, or schema invalid |
| 502 | `OUTPUT_VALIDATION_FAILED` | No | Service could not produce a safe contract-valid result |
| 503 | `PROVIDER_UNAVAILABLE` | Yes | Provider authentication, access, configuration, or service failure |
| 504 | `PROVIDER_TIMEOUT` | Yes | Provider exceeded 30-second deadline |
| 500 | `INTERNAL_ERROR` | No | Unexpected server failure; generic message only |

All errors use `application/json`; error messages are safe, non-sensitive, and do not disclose prompts, request text, stack traces, credentials, or provider raw bodies. Return `Retry-After` for 429 when known. A provider may have successfully processed the request despite a timeout; retry can duplicate provider work/cost. No application-side text persistence or automatic fallback to another provider.

## 8. Evidence verification and Unicode conversion

1. Candidate quote is checked only against the original request. No translated/normalized derivative becomes evidence.
2. The initial contract requires exact quote substring matching. If a future conservative normalization is needed for whitespace/Unicode normalization, it must maintain a source-index map and be separately tested; do not silently shift or fabricate spans.
3. Backend computes `[start, end)` in Python code points and returns the exact substring in `quote`.
4. JavaScript conversion for a code-point offset `n`: `const utf16Offset = Array.from(source).slice(0, n).join("").length;`. For interval `[start,end)`, convert both endpoints this way. For DOM selection, use a tested text-node mapping; do not assume UTF-16 offsets equal code points.
5. Required tests include astral characters before, inside, and after quotes (e.g. emoji), combining marks, RTL text, CRLF, repeated quote occurrences, and supplementary-plane scripts. Verify returned span slices back to the exact quote in Python and that UI highlights the same visible characters.

## 9. Minimum contract test gates

Before the generation endpoint:

- Schema unit tests for valid and invalid request/response/error models, extra fields, enum states, all caps, and cross-reference failures.
- Evidence tests for exact quote and code-point spans including non-BMP Unicode; invalid/missing quote cannot be verified.
- Service-level tests for source immutability, `candidate` exclusion, verified-only Confirmed status, missing catalogue provenance, question linkage, deliverable linkage and editable-field references.
- Editing-state tests proving user edits lose verified status and never mutate source.
- Mocked-provider tests for valid JSON, malformed JSON, schema-invalid payload, unsupported quote, timeout, rate limit, unavailable provider, one-retry cap, and no secret/raw body in public errors.
- API integration tests for all status codes and error envelope, payload limits and contract-valid success.
- E2E minimum: submit sample, inspect source-linked findings, edit brief, toggle checklist, edit a question, copy current result, verify source unchanged and retry a provider error. No frontend work begins until schemas and contract tests pass.

## 10. Provider boundary and evidence status

Core application logic depends on an internal `StructuredBriefProvider` interface that accepts a bounded prompt/input and returns untrusted structured candidate data. It must not import Gemini or Ollama SDK types. The adapter owns provider request/response mapping, timeout, token limit, rate-limit classification and structured-format configuration; application code owns Pydantic parsing, evidence checks and deterministic composition. Do not use model tools/function calling or agent actions.

- **Gemini (selected — `gemini-3.5-flash-lite`):** Official documentation describes JSON Schema structured outputs and Pydantic/SDK schema support: <https://ai.google.dev/gemini-api/docs/structured-output>. Rate limits are project/model-specific and expressed in request/token/time dimensions; verify the actual AI Studio project limits: <https://ai.google.dev/gemini-api/docs/rate-limits>. Additional terms apply: <https://ai.google.dev/gemini-api/terms>. **Verified**: `gemini-3.5-flash-lite` supports `generateContent` with `response_mime_type="application/json"`, 1M input / 65K output tokens, free tier available. Live smoke test passes with exact evidence quotes and deterministic validation intact.
- **Ollama (removed):** Was used for local development but removed because judge-accessible deployment requires a hosted provider. Local Ollama instance cannot be reached by external evaluators.
- **Decision:** Google Gemini selected as the hosted provider. Provider choice and data-processing terms documented in [Round 2 open decisions](hackathon/ROUND2_OPEN_DECISIONS.md).
