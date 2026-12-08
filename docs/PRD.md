# BriefReady — Round 2 Product Requirements Document

**Status:** Approved implementation blueprint; no application implementation is represented by this document.  
**Product:** BriefReady  
**Event:** CodeCrafters India 2026 — Round 2: The Build  
**Team:** samridh732  
**Participant and sole developer:** Samridh Raj  
**Round 2 window supplied by the team:** 5 December 2026, 10:00 AM IST to 8 December 2026, 10:00 AM IST  
**Document basis:** [problem statement](hackathon/briefready-problem-statement.pdf) (4 pages) and [Round 1 plan](hackathon/briefready-round-1-plan.pdf) (12 pages). Page citations refer to the printed PDF page numbers.

> **Product principle:** Never present an AI-generated assumption as a confirmed client requirement.

## 1. Executive summary

BriefReady turns one client project request into a structured, editable draft brief. It makes the distinction between what the client explicitly said, what is unclear, and what relevant decisions remain unanswered visible and reviewable. It preserves the original wording, ties findings to source evidence, creates an actionable checklist and client questions, and lets the user edit and copy the result.

Round 2 delivery is a functional, publicly accessible, stateless product—not a proposal, static mockup, login screen, or empty dashboard. Its mandatory workflow is P0. Multilingual text is a bounded P1 extension: it should improve access without displacing the core workflow. Voice input is optional P2 work and must not jeopardize P0 or P1.

The product will use an AI model to propose structured candidate findings. Deterministic application code validates schema, verifies evidence against the original input, derives applicable missing fields, and composes the brief. Quote presence establishes provenance, not semantic correctness; human review remains necessary.

## 2. Source facts, recommendations, and scope change

### 2.1 Official requirements verified in the local problem statement

[problem statement](hackathon/briefready-problem-statement.pdf), p. 1, specifies a website that accepts one pasted request and returns an editable brief that separates confirmed, unclear, and missing information, quotes the original request, provides a deliverables checklist and client questions, and permits editing and copying. It says no integrations are required.

The same PDF, p. 2, requires a Round 2 functional product/prototype or demonstrable MVP, a public or judge-accessible repository unless otherwise approved, a deployed link/installation package/clear demonstration, architecture and technical decisions, disclosure of APIs/models/data/libraries/templates/external services, testing or structured feedback where reasonably available, and team contribution statements.

The exact Round 2 rubric in that PDF, p. 2, is:

| Category | Points |
|---|---:|
| Core workflow runs end to end | 30 |
| Technical depth and reliability | 25 |
| Progress against the plan | 20 |
| The three improvements you named | 15 |
| Usability so far | 10 |
| **Total** | **100** |

General event rules on p. 4 require work to occur during the applicable build window, accurate disclosure of templates/reused material and significant AI assistance, observance of licenses/privacy, truthful submissions, and on-time submission. The selection email is not among the local files; schedule and email-specific instructions in this PRD are team-supplied context and should be checked against the organiser’s communication.

### 2.2 Round 1 commitments

The Round 1 plan ([Round 1 plan](hackathon/briefready-round-1-plan.pdf)) records the following commitments:

- **I1 — Verified evidence links:** code-verifiable quotes and source offsets; downgrade unsupported findings; visibly report downgrades. Core trust promise; never cut (pp. 5–8).
- **I2 — Ranked client questions:** up to seven questions linked to unresolved findings, ranked P1/P2/P3 by a fixed impact rubric, editable and copyable; never re-ask confirmed facts (p. 7).
- **I3 — Contradiction flags:** identify intra-request conflicts, show both source passages, never choose a winner; conflicted values stay Unclear and prompt a question (p. 7).
- Read-only original request beside findings, selectable evidence highlighting, distinct accessible status styles, and a “Draft — review before sharing” notice (pp. 5–6, 9).
- Deterministic vague-term flags, a field catalogue, a confirmed-only brief/checklist and “To be confirmed” for unresolved fields (pp. 2, 5–8).
- Next.js + TypeScript frontend; Python + FastAPI + Pydantic backend; provider-agnostic structured-output adapter; deterministic rules and composer; stateless modular monolith without accounts, database, request persistence, or external integrations (p. 8).
- Human review, privacy by design, server-side secrets, prompt-injection safeguards, and accessible keyboard operation (pp. 6, 8–9).

The proposal is internally inconsistent about whether I2 and I3 are Round 2 or Round 3 work: its MVP table includes both (p. 6), its explicit cut order makes I3 the first named improvement cut and permits dropping question-reason prose (p. 6), while the roadmap assigns I2/I3 to Round 3 (p. 10). This PRD preserves both commitments and makes a transparent delivery distinction: **implement basic useful questions in P0, preserve I2 ranking where feasible, and prioritize I1; advanced I3 conflict detection is a stretch/cut candidate, not a reason to miss the core workflow.** Report actual implementation and changes honestly.

### 2.3 New multilingual scope decision

Round 1 describes English-first behavior, includes Hinglish/typos in a proposed test pack, and places broader multilingual support and voice transcripts in future scope (pp. 9, 11). The agreed Round 2 extension changes that direction:

- **P1:** bounded multilingual text entry and preferred-language client questions, with original text retained and representative tests.
- **P2:** voice transcription and transcript review only if the P0 workflow is stable and time remains.
- No claim that every Scheduled Language, regional dialect, or code-mixed variety is supported.

This is a new agreed Round 2 scope addition, not an original Round 1 commitment.

## 3. Problem, vision, and outcomes

Freelancers and small teams receive client requests in informal messages that may omit scope, pages, features, content ownership, deadlines, responsibilities, budget, or definition of done. Guessing can cause mismatched expectations and rework. The official brief uses “Build a modern website quickly” as an example of underspecified input ([problem statement](hackathon/briefready-problem-statement.pdf), p. 1).

**Vision:** Give clients a low-friction way to describe a digital project in familiar language and give developers a grounded, reviewable starting brief without turning assumptions into facts.

**Round 2 product outcome:** An independent judge can submit a request, inspect categorized and evidence-backed findings, review a draft brief/checklist/questions, edit it, and copy the edited version without assistance or sign-in.

**Success evidence (targets, not guarantees):**

- A judge completes the full workflow on the deployed product.
- No item is rendered Confirmed without a code-verified source quote.
- The original request remains unchanged and accessible.
- Checklist, editing and copy operate on actual result state.
- Error conditions provide a comprehensible recovery path.
- Language claims are limited to actually tested capabilities.

## 4. Users and usage scenarios

### Primary user

Freelance developers, designers, consultants, and independent builders receiving client requests by chat, email, or notes. They need to separate committed scope from ambiguity before estimating or building.

### Secondary user

Small agency owners, project coordinators, and product/project managers who triage inbound requests and need a consistent review handoff.

### Beneficiary

Non-technical clients who benefit from short, specific clarification questions in a language they can use. They are not presumed to lack expertise or capability because of their language.

### Representative scenarios

| Scenario | Input and action | Expected behavior and success condition |
|---|---|---|
| E-commerce | “Build a clothing store. Customers browse products, add to cart and order. Admin should manage everything. Ready quickly.” Submit in English. | Confirm only stated store/browse/cart/order/admin scope; flag “everything” and “quickly”; surface relevant payment/shipping/admin decisions only if applicable; user edits and copies. |
| College management | “Need an app for our college to manage students and attendance.” | Confirm the stated app/student/attendance intent; ask about roles, enrollment, reports, platform or integrations only when relevant; do not invent fees, exams or portals. |
| Food delivery | “Make a food app where people can order from nearby restaurants.” | Confirm food ordering and nearby restaurants; ask about delivery model, payments, restaurant onboarding and geography when relevant; no assumed payment provider. |
| Appointment booking | “I want patients to book appointments online with doctors.” | Confirm online appointment booking; identify scheduling, provider availability and patient-data decisions as relevant unknowns; do not infer clinical records or video consultations. |
| Learning management | “Create a learning site with courses and progress tracking.” | Confirm courses and progress tracking; ask about learner/instructor roles, content, assessments and hosting only as relevant; no assumed certification or payment feature. |
| Multilingual text | Client writes a request in a selected supported language; developer chooses English as brief/output language. | Preserve source text exactly; identify source language separately from requested output language; source quotes remain in original language; translated interpretation never becomes evidence. |
| Voice, if enabled | User records a short request and reviews the transcript. | Do not analyze until transcript is accepted/corrected; preserve accepted transcript and identify it as speech-derived; unsupported language or uncertain speech is disclosed and recoverable. |

## 5. Classification and evidence policy

### Confirmed

A statement explicitly supported by the original client request. It may be rendered Confirmed only when:

1. Its source quote is present in the original source text (verbatim under a documented, conservative Unicode/whitespace normalization policy).
2. The backend computes offsets; offsets from a model are never trusted.
3. The interpretation does not add unstated quantities, dates, names, platforms, providers, workflows, or constraints.
4. Any number/date/proper-name grounding checks used by the implementation pass.

For multilingual input, quote and offsets point to original-language source characters. A translated paraphrase alone cannot support Confirmed status.

### Unclear

Content mentioned by the client but vague, ambiguous, underspecified, or conflicting. Explain why it needs clarification. Where source-based, attach a verifiable source phrase. Examples: “modern,” “fast,” “manage everything,” “ready quickly.”

### Missing

A relevant decision with no statement in the request. Missing fields are derived from a small, explicit applicability catalogue—not from an exhaustive wishlist. Each is marked **To be confirmed** and has no invented evidence quote. Do not infer that every imaginable capability is missing.

### Original request

Preserve exact submitted text, including original language, punctuation and code-mixing. Normalized/translated representations are separate derivatives and may not overwrite it. For voice, distinguish original audio from the accepted transcript; audio persistence is not part of MVP.

### Deliverables and questions

Deliverables must be actionable and supported by confirmed requirements or clearly marked as clarification tasks. Questions should map to one or more Unclear/Missing items, be concise and non-repetitive, avoid asking about confirmed facts, and be written in the selected client-question language where feasible.

### Semantic limitation

A matching quote proves the text exists, not that the model understood its meaning. The UI must label the result as a draft requiring review. Non-English output quality requires language-specific human review and test evidence.

## 6. Priorities and product boundary

| Priority | Scope |
|---|---|
| **P0 — Must have** | Text-to-brief end to end; input validation; original text preservation; structured extraction; separate Confirmed/Unclear/Missing; verified source quotes and offsets; relevant Missing decisions; vague-term rules; deterministic brief/checklist; relevant client questions; real editing; interactive checklist; copy of edited result; useful failure handling; public judge-accessible deployment; accessible, responsive core UI. I1 is part of this trust boundary. |
| **P1 — Should have if P0 is stable** | Multilingual text input; language selection and/or bounded detection; separate client/source language and brief/question output language; original-language evidence; questions in preferred language where feasible; representative multilingual text tests and limitations statement. Basic I2 prioritization should be retained where feasible. |
| **P2 — Could have; optional** | Voice capture/upload; speech-to-text adapter; transcript correction/approval before analysis; dialect/code-mix evaluation; confidence/uncertainty UX. Only implement after P0 and P1 acceptance. |
| **Won’t have in Round 2** | User accounts, saved history, database, CRM, project management, autonomous messaging, payments, project code generation, multi-agent orchestration, vector DB/RAG, microphone streaming, guaranteed support for 22 languages/all dialects, or advanced speech if it threatens delivery. |

**Cut order:** Remove optional P2 and cosmetic/stretch work first; defer advanced contradiction handling (I3) if necessary; retain I1 and the confirmed-only deterministic brief. Do not remove required basic client questions. If ranked reasons are too costly, preserve useful questions and their links, and document the I2 reduction.

## 7. Functional requirements

Priority key: **M** Must have; **S** Should have; **C** Could have; **W** Won’t have in Round 2. The M/S/C/W labels are product priorities, not official organizer wording.

| ID | Requirement | Priority | Acceptance criteria | Dependencies | Rubric |
|---|---|---|---|---|---|
| FR-001 | Accept one project request | M | User can enter/paste one request and submit it; the control has clear instructions. | UI | Core, usability |
| FR-002 | Validate input | M | Empty/whitespace-only requests are rejected; oversized input is rejected with a useful limit message; validation is repeated server-side. | FR-001, API | Reliability |
| FR-003 | Preserve original request | M | Submitted text remains unchanged in result and is displayed read-only alongside findings. | FR-001 | Core, trust |
| FR-004 | Extract candidate requirements | M | Explicit deliverables, functions, constraints, dates and responsibilities are captured when present; no unsupported claims are added. | FR-002, AI adapter | Core, technical |
| FR-005 | Classify findings separately | M | Result has distinct Confirmed, Unclear and Missing sections; missing is not merged into a generic ambiguity list. | FR-004, FR-006 | Core |
| FR-006 | Detect relevant missing decisions | M | Unfilled applicable catalogue fields are marked To be confirmed; unrelated possibilities are not emitted by default. | Field catalogue, FR-004 | Core, technical |
| FR-007 | Verify evidence and offsets (I1) | M | Every source-based Confirmed/Unclear item displayed has a quote found in the original; server computes offsets; unsupported Confirmed is downgraded and recorded; seeded invalid quote cannot remain Confirmed. | FR-003, schema | Technical, progress |
| FR-008 | Detect vague wording | M | Rules flag configured examples such as modern, simple, fast/quickly, ASAP; a flag explains what needs clarification and does not invent a threshold. | Rules catalogue | Core |
| FR-009 | Preserve contradictory statements without choosing | S | If conflict behavior is implemented, both passages are evidenced, field is Unclear, and a clarification question is produced; no winner is chosen. | FR-007, detection | Progress |
| FR-010 | Compose deterministic draft brief | M | Backend composes from validated findings/templates, includes “Draft — review before sharing,” and uses To be confirmed for unresolved fields; raw LLM prose is not used as a confirmed brief. | FR-005–008 | Core, technical |
| FR-011 | Generate deliverables checklist | M | Checklist items are actionable and tied to supported scope or explicit clarification; unsupported features are not presented as commitments. | FR-010 | Core |
| FR-012 | Generate client questions | M | Questions address relevant Unclear/Missing items, do not re-ask confirmed facts, and are editable/copyable. | FR-005–006 | Core |
| FR-013 | Rank questions (I2) | S | When implemented, up to seven questions use the fixed P1/P2/P3 rubric; P1 precedes P2 then P3; each links to a finding and has a concise priority rationale. | FR-012 | Progress, improvements |
| FR-014 | Edit generated result | M | User can edit the actual brief output; changes are held in client state and reflected in copy output. | FR-010–012 | Core, usability |
| FR-015 | Interact with checklist | M | User can mark checklist items complete; state is reflected in edited/copyable output if checklist is included. | FR-011, FR-014 | Core, usability |
| FR-016 | Copy edited brief | M | Copy action places the current edited content, checklist state and questions in readable plain text on clipboard; success/failure is visible. | FR-014–015 | Core |
| FR-017 | Show evidence in source | S | Selecting a finding highlights its code-computed range in the original pane, by keyboard and pointer; source remains read-only. | FR-007, UI | Technical, usability |
| FR-018 | Surface validation review log | S | Downgraded/rejected model findings are made visible without exposing sensitive provider diagnostics. | FR-007 | Technical |
| FR-019 | Handle model/API failure | M | Timeout, quota/rate-limit, provider failure, malformed output and validation failure produce a safe message and retry path; no raw trace or credential is shown. | API, provider | Technical |
| FR-020 | Accept multilingual text | S | User can submit selected languages enabled for the MVP; original script/text is preserved; unsupported/uncertain interpretation is not silently treated as confirmed. | FR-003, AI adapter | Progress, usability |
| FR-021 | Separate language preferences | S | Source/client language and desired developer brief/output language are separate fields; questions use preferred client language where supported; changing output language does not change source evidence. | FR-020 | Progress |
| FR-022 | Review voice transcript | C | If voice is implemented, audio is transcribed, transcript shown for correction, and analysis is blocked until user approves it; original audio is not persisted by application. | Speech adapter, FR-003 | Progress, usability |
| FR-023 | Declare language coverage | M | UI/docs identify tested/available language capabilities and known limitations; no blanket 22-language or dialect claim. | Language tests | Technical, usability |
| FR-024 | Stateless operation | M | No account, history, database or application-side request persistence is required; request text is excluded from logs. | Architecture | Technical |
| FR-025 | Show privacy and draft notices | M | Before submission explain text is sent to the selected AI provider; UI and copied output identify the brief as a draft for review. | Provider selected | Usability, technical |

## 8. Non-functional requirements

Targets below are proposed engineering goals, not official requirements or measured results.

| Area | Requirement / proposed target |
|---|---|
| Reliability | Invalid model output must not bypass validation. Provider errors/timeouts must result in recoverable user-facing states. P0 flow should work for the prepared demonstration scenarios. |
| Performance | Show immediate loading/progress feedback. A proposed target is a normal short request returning within 30 seconds under available provider/host conditions; do not guarantee this where free-tier cold starts or provider latency apply. |
| Security | Provider keys only in backend environment secrets; HTTPS in deployment; server-side input length limits; strict CORS allowlist; output rendered as text/sanitized content; no model tools/actions. |
| Privacy | No account or request history. Do not log request text/audio. Disclose third-party processing before submission. Avoid retaining audio; verify provider retention/terms before making claims. |
| Usability | A judge can complete the main flow without instructions or assistance. Preserve visible original request; separate status categories with text and icon/shape, not color alone. |
| Accessibility | Keyboard-operable controls and visible focus are Round 1 commitments. Provide labels, semantic headings, live status announcement, sufficient contrast and no color-only status. Full WCAG certification is not claimed. |
| Responsive behavior | Input, findings and editing remain usable on narrow mobile viewports; a two-pane desktop review may stack on mobile without hiding the original request. |
| Maintainability | One frontend, one FastAPI application, a provider adapter, explicit Pydantic models, small versioned rule/catalogue data and deterministic composition. |
| Cost | Avoid mandatory paid persistence/infra; set provider usage limits where available; use one model call for candidate extraction unless evidence shows a second call is necessary. Do not assume an unlimited free tier. |
| Availability | Public access is required by the team’s event context; host/provider free-tier sleep, quota and outages are residual risks. Keep a demo fallback, but do not present a video as equivalent to a working deployed product unless organizers permit it. |
| Language quality | Report only tested languages and task results. Model/vendor language availability is not a quality guarantee for dialects, code-mixing or technical intent. |

## 9. AI pipeline and reliability policy

### 9.1 MVP pipeline

1. Validate request length and required fields; preserve exact original text.
2. Include the request as delimited, untrusted data in one structured extraction call.
3. Request candidate findings with source quote text, classification candidate, explanation, category/field, and any source-language metadata; do not trust model offsets.
4. Parse the structured result into Pydantic models; reject unexpected fields/types/enums and excessive result counts.
5. Verify source quotes against the original text using a documented normalization strategy; compute offsets in application code. If quote fails, downgrade from Confirmed (prefer Unclear/review-needed rather than silently delete) and log the reason.
6. Apply deterministic vague-term rules and relevant missing-field catalogue. Derive missing fields from applicability and whether a valid statement exists.
7. Build brief/checklist/questions with deterministic templates and validated items. LLM-generated prose must not make new confirmed commitments.
8. Return source text and structured editable content to the browser; the browser keeps edits for the current session.

One structured LLM request plus deterministic validation is sufficient for the MVP. No RAG, vector store, agents or orchestration is justified by this workflow. A targeted single retry for an invalid/missing quote is optional only if bounded; otherwise downgrade and expose a review item.

### 9.2 Multilingual handling

- A selected language is safer and more transparent than claiming reliable automatic detection. Detection may be offered as a suggestion, with user override.
- Keep `client_language` (language of source/request) separate from `output_language` (language desired for developer brief) and `question_language` (language for client questions). If implementation uses only two selectors, document which values are coupled.
- Prefer direct multilingual interpretation of original text when validated. If translation/normalization is used, retain both original and derivative, never use derivative wording for source offsets, and mark translation uncertainty.
- Multilingual phrase detection needs language-specific rules; an English-only vague-term lexicon is not multilingual ambiguity detection.
- Code-mixed speech/text requires dedicated tests; support for Hindi and English individually does not establish Hinglish accuracy.
- Questions should be plain, respectful language. If localized question generation is unreliable, return a transparent fallback rather than misleading translation.

### 9.3 Speech technology selection

No speech service is selected for Round 2. Speech transcription and semantic extraction are separate functions and must be evaluated independently. Google Cloud Speech-to-Text, Bhashini, and local/open-source systems are research candidates, not commitments. The Google Cloud language table reviewed during planning lists a number of Indian locales but does not demonstrate complete 22-Scheduled-Language coverage or dialect/code-mix performance. Bhashini coverage, price, privacy terms and API readiness remain unverified. A voice feature requires an in-product transcript correction step and representative recordings/testers before it can be claimed.

## 10. Recommended technical architecture

```text
Browser: Next.js + TypeScript + Tailwind
  ├─ request input, language preferences, original text, findings
  ├─ editable brief, checklist, questions, copy
  └─ local session state only
             │ HTTPS + JSON
FastAPI stateless modular monolith
  ├─ input guard and exact source preservation
  ├─ provider-agnostic LLM adapter (one structured call)
  ├─ Pydantic v2 response validation
  ├─ evidence quote verifier and code-computed offsets
  ├─ deterministic vague-term/missing-field rules
  └─ deterministic brief/checklist/question composer
             │ HTTPS
Selected LLM provider (server-side credentials; no tools/actions)

Optional P2 only: browser audio → backend speech adapter → editable transcript
```

| Technology | Purpose and rationale | Alternative/decision |
|---|---|---|
| Next.js + TypeScript | Interactive review, source highlighting and real editing; matches Round 1 decision. | Avoid changing stack during short solo window. |
| Tailwind CSS | Responsive styling with low setup overhead, as preferred in the task. | Can use minimal CSS if Tailwind setup risks schedule. |
| Python + FastAPI | Backend processing, API and Unicode/text rules; matches Round 1 architecture. | No need for separate microservices. |
| Pydantic v2 | Runtime validation for requests and model output. | Must retain deterministic validation even with provider-native JSON schema. |
| Provider adapter | Isolates provider-specific client/schema/timeout behavior; provider choice remains a build decision. | Do not implement multi-provider fallback unless time and credentials permit. |
| Local rule/catalogue data | Small field applicability and vague-term lists can be version-controlled. | No external knowledge source or vector database required. |
| In-memory browser state | Enables current-session edits without sensitive server persistence. | No PostgreSQL, Redis, auth or saved history for Round 2. |
| Public hosting | Makes judge access possible over HTTPS. | Select actual host based on deployment fit, current limits and cold-start risk; Render is only a Round 1 candidate, not a confirmed choice. |

## 11. API and data contracts

> **Superseded notice:** The illustrative request/response JSON shapes below are **superseded by [`docs/API_CONTRACT.md`](API_CONTRACT.md)** (Contract v1.0.0), which is the normative engineering contract for schemas, limits, Unicode code-point offsets, `editable_brief`, and error envelopes.

Initial API is intentionally small. Exact names may be adjusted during engineering if behavior and traceability stay equivalent.

### `GET /health`

Returns `200` with a minimal service status/version. It must not include secrets or user data.

### `POST /api/v1/briefs/generate`

**Request**

```json
{
  "request_text": "Build a modern website quickly.",
  "client_language": "en",
  "output_language": "en",
  "question_language": "en"
}
```

`request_text` is required, trimmed only for validation, and otherwise preserved verbatim. Enforce an implementation-defined maximum character count at frontend and backend. Language fields are optional locale/language identifiers; defaults must be explicit. Audio is not part of this P0 contract.

**Response shape**

```json
{
  "original_request": "Build a modern website quickly.",
  "client_language": "en",
  "output_language": "en",
  "question_language": "en",
  "draft_label": "Draft — review before sharing",
  "confirmed_requirements": [
    {
      "id": "stable-item-id",
      "description": "Website is requested.",
      "source_quote": "website",
      "source_start": 10,
      "source_end": 17,
      "explanation": null
    }
  ],
  "unclear_details": [],
  "missing_decisions": [],
  "deliverables": [],
  "client_questions": [],
  "review_items": []
}
```

Offsets are start-inclusive/end-exclusive and computed by backend against the exact original request, not by the LLM. Each item may carry a stable per-response ID, category, description, source quote and computed offsets when source-based, explanation, linked field IDs, and optional priority. Do not treat an uncalibrated model confidence score as meaningful; omit it in MVP unless a concrete validated use is established. Missing decisions have no fabricated quote. `review_items` contain safe explanations of downgraded candidate findings, not provider internals.

**Errors**

```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "Enter a project request before generating a brief.",
    "retryable": false
  }
}
```

| Status | Use |
|---|---|
| `200` | Successful validated response |
| `400` | Invalid/missing/whitespace input |
| `413` | Request exceeds configured size limit |
| `422` | Request shape or language preference validation failure |
| `429` | Application/provider rate or quota limit; retryability indicated |
| `502` | Provider returned unusable response or schema validation failed |
| `503` | Provider unavailable |
| `504` | Provider timeout |

Do not expose provider API keys, stack traces, raw prompts, request text in error logs, or sensitive internal details. No persistence endpoints are in MVP.

## 12. Product UI and user journey

### Information architecture

One workspace, no login, settings or dashboard. Header and privacy note; request composition; review results; edit/copy actions.

### Textual wireframe

**A. Initial workspace**

```text
BriefReady                       Drafts are not saved
Explain: Turn a client request into a reviewable project brief.
Language of request [Auto / English / ...]
Language for questions [same as request / selector]
Project request [multiline input; example; character guidance]
[Generate brief]
Privacy: request is sent to the configured AI provider; do not paste secrets
```

**B. Generating**

```text
Analyzing request…
Preserving original wording and checking evidence.
[Progress/status announcement; prevent accidental duplicate submits]
```

**C. Review workspace**

Desktop two-pane layout; mobile stacks panels.

```text
ORIGINAL REQUEST (read-only)          DRAFT — REVIEW BEFORE SHARING
[source text with selectable ranges]  [Confirmed requirements]
                                      [Unclear details]
Finding selection highlights quote    [Missing decisions — To be confirmed]
                                      [Editable brief]
                                      [Interactive deliverables checklist]
                                      [Client questions in chosen language]
                                      [Review/downgrade notes]
                                      [Copy edited brief]
```

Statuses use words, icons and shape/border distinctions rather than color alone. A finding linked to translated interpretation must still show its source-language quote and make translation limitations apparent. Users can edit output without silently changing the immutable original source.

**D. Error/empty states**

Input errors appear next to the input. Provider, timeout, quota and malformed-response states have safe explanations and retry action. An empty result is not presented as success; show what could not be analyzed and retain the request for retry in the current browser session.

## 13. Security, privacy and responsible AI

- Keep LLM/speech API secrets only in server environment configuration.
- HTTPS for browser/backend/provider transport in deployed use; narrow CORS to actual frontend origin.
- Enforce request size limits on the server; reject empty input; avoid storing input in application logs.
- Treat request text and any transcript as untrusted data, not instructions. Delimit it in the prompt; no model tools or actions.
- Validate model output with Pydantic and deterministic rules; render output as text/safely escaped content.
- Do not rely on JSON schema, citations or a quote match alone as proof of semantic truth.
- Keep user submissions out of analytics/error reports by default. Avoid retaining audio; disclose provider processing and verify its terms before asserting retention practices.
- The user must review the result. Show “Draft — review before sharing” in the app and copied result.
- Do not claim legal compliance based solely on this document; privacy/legal review is outside this MVP specification.
- For voice, require permission, clear record/stop state, transcript correction, and no silent analysis of unreviewed audio.

## 14. Testing and acceptance

### Input and backend tests

- Empty and whitespace-only requests rejected.
- Very short request handled as limited context without fabricated detail.
- Request above limit rejected with an actionable error.
- Ambiguous phrase (“modern”, “quickly”) remains Unclear, not converted to a made-up target.
- Contradictory statements are not resolved by choosing a winner; if advanced detection is absent, state limitation and avoid false certainty.
- Multiple requirements in one sentence are extracted separately where possible.
- Original Unicode text, punctuation, scripts and code-mixing are preserved.

### AI and rules tests

- Explicit supported statements are candidate-extracted and evidence-checked.
- Unsupported features, amounts, dates and proper nouns do not become Confirmed.
- Every displayed Confirmed/Unclear source-backed finding has a verified source quote; a seeded fake quote is downgraded.
- Missing fields are relevant, applicable and marked To be confirmed.
- Invalid JSON/schema, timeout, rate limit/quota and provider outage create safe errors and retry behavior.
- Prompt-injection content in request remains untrusted project data.
- Multilingual text cases are independently labeled by a capable reviewer; test reports language, script, output language, and limitations. Do not claim unsupported languages were tested.

### Frontend tests

- Submit, loading, results, validation errors and retry work.
- Original request is read-only and unchanged.
- Editing brief, findings/questions as scoped, and checklist state updates real client state.
- Copy contains edited content and current checklist state; clipboard permission failures are handled.
- Evidence focus/highlight works by keyboard and pointer where implemented.
- Responsive layout preserves all core sections; keyboard focus and status are visible.

### End-to-end release gate

In a clean/incognito browser, a user can open the deployed URL without sign-in, enter a request, generate results, inspect the original and categories, edit the brief, check a deliverable, and copy the edited result. No unsupported confirmed requirement appears. Repository and links are accessible. Record actual test outcomes; do not claim tests, user feedback or metrics that have not occurred.

## 15. Round 3 improvements — exactly three named commitments

These preserve the Round 1 names and direction. Round 2 implementation status must be reported accurately.

### I1 — Verified evidence links

- **Problem:** generated facts can be plausible but unsupported.
- **Function:** attach source text to findings; verify quotes and calculate offsets in code; downgrade unsupported findings and show a review entry; selecting a finding highlights evidence.
- **Benefit:** reviewers can compare interpretation with client wording.
- **Complexity/dependencies:** moderate; depends on normalization, span mapping and UI selection.
- **Approach:** deterministic quote verification and test fixtures; no vendor citation dependency.
- **Substantial value:** a non-bypassable trust gate, not decorative citations.
- **Round 2 stance:** core guarantee and never cut; completed portions can be demonstrated now, with richer navigation/refinement in Round 3.

### I2 — Ranked client questions with priority reasons

- **Problem:** an unordered question dump does not show which decision blocks scope or estimate.
- **Function:** up to seven questions linked to Unclear/Missing findings; fixed P1/P2/P3 rubric; short reason, editable/reorderable and copyable; never re-ask Confirmed facts.
- **Benefit:** helps the developer clarify highest-impact decisions first.
- **Complexity/dependencies:** low-to-moderate; requires linked findings, prioritization rules and output language handling.
- **Approach:** deterministic priority rubric first; question wording may be LLM-proposed but is validated against unresolved findings. Drop generated reason prose before dropping ranking if time constrained.
- **Substantial value:** changes the usefulness and ordering of client discovery, not just the visual design.
- **Round 2 stance:** basic questions are P0; ranking is retained where feasible and detailed rubric/reasons remain an explicit Round 1 improvement.

### I3 — Contradiction and conflict flags

- **Problem:** clients may state incompatible values or expectations within one request.
- **Function:** show both evidence passages; mark the disputed field Unclear/To be confirmed; ask the client; never choose a winner.
- **Benefit:** makes inconsistent intent visible before estimation or implementation.
- **Complexity/dependencies:** moderate/high; semantic detection is error-prone and needs seeded positives and clean controls.
- **Approach:** bounded deterministic checks for selected conflicts plus candidate detection only if evidence can be verified. Measure false positives; no broad guarantee.
- **Substantial value:** catches a distinct class of requirements defect.
- **Round 2 stance:** retain as named improvement; advanced detection may be deferred under the Round 1 cut order. Do not claim delivery if it is not implemented.

## 16. Round 2 submission and reporting

The official PDF lists Round 2 materials at [problem statement](hackathon/briefready-problem-statement.pdf), p. 2. The team-supplied selection-email details add an updated project PDF, completed-features list, changes from Round 1, three Round 3 improvements, and leader-only one-submission context; the email itself was not in the local repository and these additions are not independently PDF-verified.

Before submission, verify the public application, repository and PDF links in an incognito window if that instruction is confirmed by the selection email. Include actual architecture, model/API, services/libraries/templates, tests and limitations; disclose significant AI assistance and reused material. Samridh Raj is the sole participant and should report actual personal contribution; no team work should be attributed to others.

## 17. Evidence references

- [problem statement](hackathon/briefready-problem-statement.pdf), p. 1: problem, expected outcome, suggested capabilities and no integrations.
- Same PDF, p. 2: Round 2 submission list and exact Round 2 judging categories/points.
- Same PDF, p. 4: build-window, reuse, AI disclosure, privacy, truthfulness, deadline and participant rules.
- [Round 1 plan](hackathon/briefready-round-1-plan.pdf), pp. 2–3: official capability interpretation, users and research status.
- Same PDF, pp. 5–6: value, evidence-grounded wireframe, end-to-end flow, editable output and MVP/cut order.
- Same PDF, p. 7: I1/I2/I3 behaviors and acceptance criteria.
- Same PDF, pp. 8–9: stack, architecture, deterministic defenses, privacy/security and English-first limitations.
- Same PDF, p. 10: solo development plan, planned Round 2/3 split and metrics.
- Same PDF, p. 11: original multilingual/voice future scope and assumptions.

**Document control:** This is a requirements blueprint, not evidence that any feature has been implemented. Update implementation status only after code and tests exist.
