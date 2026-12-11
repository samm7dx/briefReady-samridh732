# BriefReady Development Log

## Round 2 release verification

The public build uses the deterministic mock provider. Entries below describe earlier prototypes, tests, and deployment plans. [Live demo](https://briefready-samridh732.onrender.com) · [Final submission](hackathon/briefready-round-2-the-build.pdf)

| Check | Observed result |
|---|---|
| Public API, 11 Dec 2026 | Health reported `mock`. “Build a modern website quickly.” returned seven findings and six follow-up questions. A one-page versus five-page request returned an Unclear conflict with both source quotes. |
| Public guided request | An earlier live API check retained a reservation acceptance test in the brief and skipped the expiry follow-up after receiving a duration. |
| Local verification | The submission records 50 backend and 22 frontend tests passing, including contract, evidence, workflow, and simulated voice coverage. The guided reservation walkthrough ran locally. |
| Verification limits | The public checks cover HTTP generation. They do not establish physical microphone performance, hosted Gemini accuracy, or external participant feedback. |

## Batch 0 — Phase 0 Contract Freeze Cleanup (Completed)
- Corrected evidence offsets (`modern` `[8, 14)`, `website` `[15, 22)`, `quickly` `[23, 30)`), `Finding.validate_category_state`, §5 catalogue completeness, limits table, and Python `>=3.11` requirement in `docs/API_CONTRACT.md` (`1.0.0`).
- Added superseded notice in `docs/PRD.md` §11 and updated `OD-10` in `docs/ROUND2_OPEN_DECISIONS.md`.
- Initialized Git in `C:\Users\samri\briefReady-samridh732` with `.gitignore` and `.env.example`.

## Batch 1 — Phases 1 & 2: Backend Foundation + Core Analysis Pipeline (Completed)
### Architecture & Implementation Decisions
- **Runtime:** Python `3.14.2` in `backend/.venv` with FastAPI, Pydantic v2, Uvicorn, pytest, and httpx.
- **Configuration (`backend/app/core/config.py`):** Stateless env-based config (`BRIEFREADY_ENV`, `BRIEFREADY_PROVIDER=mock`, `BRIEFREADY_CORS_ORIGINS=http://localhost:3000`); no database, auth, Redis, or secrets in code.
- **Contracts (`backend/app/schemas/brief.py`, `errors.py`):** Exact Pydantic v2 models matching `docs/API_CONTRACT.md` (`1.0.0`), plus internal-only `CandidateFinding` / `CandidateExtraction` models.
- **Provider Abstraction (`backend/app/providers/`):** `StructuredBriefProvider` abstract interface with `MockStructuredBriefProvider` supporting deterministic scenarios (`auto`, `explicit`, `ambiguous`, `missing`, `contradictory`, `unsupported_claim`, `malformed_output`, `empty_extraction`, `boundary`, `timeout`, `rate_limited`, `unavailable`). No model tools.
- **Analysis Pipeline (`backend/app/services/`):**
  - `input_guard.py`: Enforces 12,000 code-point and 48 KiB UTF-8 caps, preserves `original_request` verbatim, normalizes only `working_text`, and wraps untrusted input in delimiters.
  - `evidence.py`: Exact Unicode code-point `[start, end)` quote matching, ambiguous-span logging, numeric/currency semantic grounding, and downgrade/drop logging to `review_items`.
  - `rules_engine.py`: Deterministic vague-term lexicon, bounded I3 intra-request contradiction detection (dates and single-page vs multi-page, preserving both quotes and ensuring conflicted fields never render `confirmed`), and 9-field applicability catalogue (`missing` with `catalogue` evidence).
  - `composer.py`: Deterministic `EditableBrief`, `Deliverable` checklist, `<=7` `P1`/`P2`/`P3` `ClientQuestion`s (never linked to `confirmed`), and response cap enforcement.
  - `pipeline.py`: Orchestrates pipeline with 30s timeout and at most one bounded retry on transient timeout/rate-limit errors (no retry on schema defects).

### Verification
- Command: `.\.venv\Scripts\python.exe -m pytest -v` (run in `backend/`)
- Result: **32 passed, 0 failed** in 1.20s across `test_api_foundation.py`, `test_contracts.py`, `test_evidence.py`, `test_input_guard.py`, `test_provider_and_pipeline.py`, and `test_rules_and_composer.py`.

### Known Limitations & Remaining Blockers
- `POST /api/v1/briefs/generate` endpoint and Next.js frontend are not yet implemented (scheduled for Batch 2).
- Live LLM provider (`OD-01`–`OD-03`: Gemini / Ollama) remains unselected and unverified; backend operates offline with `MockStructuredBriefProvider`.
- Contradiction detection (`I3`) is bounded to deterministic date and page-scope conflicts plus provider-flagged conflicts.

### Next Concrete Task
- **Batch 2 (Phases 3 + 4):** Wire `POST /api/v1/briefs/generate` in FastAPI and build the complete Next.js + TypeScript + Tailwind frontend workspace with UTF-16 offset conversion, span highlighting, inline editing, checklist state, and clipboard copy.

## Batch 2 — Phases 3 & 4: API Integration + Complete Frontend (Completed)
### Features & Integration Implemented
- **Generation Endpoint (`backend/app/api/routes/briefs.py`, `backend/app/main.py`):**
  - `POST /api/v1/briefs/generate` validates `GenerateBriefRequest`, executes `run_analysis_pipeline`, and returns `GenerateBriefResponse` (`1.0.0`).
  - Fixed `RequestValidationError` handler in `main.py` so `@model_validator` errors on `request_text` (whitespace-only -> `400 INVALID_INPUT`, UTF-8 overflow -> `413 INPUT_TOO_LARGE`) map to the exact contract envelopes.
- **Next.js + TypeScript + Tailwind Frontend (`frontend/`):**
  - `src/lib/api.ts`: Centralized `generateBrief` client using `NEXT_PUBLIC_API_BASE_URL`, 35s client timeout, response-shape guard, and `BriefReadyClientError` mapping.
  - `src/lib/offsets.ts`: `codePointToUtf16Offset` and `splitSourceByCodePointRange` for exact non-BMP Unicode span highlighting with quote-match verification.
  - `src/lib/clipboard.ts`: Structured plain-text/Markdown-like formatters for Complete Brief, Brief, Deliverables Checklist, and Client Questions.
  - `src/components/BriefWorkspace.tsx`, `OriginalRequestPane.tsx`, `FindingCard.tsx`: Single-workspace UI (no auth), sample loaders, live char counter, duplicate-submit protection, stale-response guard (`requestSeqRef`), error/retry UX preserving input, two-pane desktop / stacked mobile layout, non-color WCAG cues, inline finding/field/question editing (`user_edited` state transitions; edited claims cannot remain `confirmed`), interactive checklist, and clipboard copy.

### Status of Round 1 Commitments (I1, I2, I3)
- **I1 (Verified Evidence Links):** Implemented end-to-end (backend code-point verification + downgrade/review log + frontend UTF-16 span highlighting).
- **I2 (Ranked Client Questions):** Implemented (<=7 questions, `P1`/`P2`/`P3` rubric ordering, `priority_reason`, linked to Unclear/Missing only, inline-editable and copyable).
- **I3 (Contradiction Flags):** Bounded deterministic date and single-page vs multi-page conflict detection + provider conflict support; preserves both quotes side-by-side and prevents `confirmed` rendering.

### Verification
- **Backend (`backend/.venv/Scripts/python.exe -m pytest -q`):** **36 passed, 0 failed** (0.90s).
- **Frontend:** `npm run typecheck` passed; `npm run lint` passed (0 warnings/errors); `npm test` (Vitest) **6 passed, 0 failed**; `npm run build` (`next build`) succeeded.
- **Live HTTP integration:** Verified `GET /` (200), `GET /health` (200), `POST /api/v1/briefs/generate` (200 + CORS) against live Uvicorn + Next.js servers.
- **Browser E2E (`browser` subagent):** Blocked in this environment because Chrome DevTools remote debugging (`DevToolsActivePort`) was unavailable; UI interactions were verified via Vitest + React Testing Library instead.

### Known Limitations & Remaining Deployment Requirements
- Live LLM provider (`OD-01`–`OD-03`: Gemini / Ollama) is not yet configured or wired; backend runs on `MockStructuredBriefProvider` (`BRIEFREADY_PROVIDER=mock`).
- Public deployment (frontend + backend HTTPS hosting, production `BRIEFREADY_CORS_ORIGINS`, `NEXT_PUBLIC_API_BASE_URL`, and real-browser E2E smoke test) remains for **Batch 3B**.

## Batch 3A — Documentation Reconciliation & Provider Readiness (Completed)
### Documentation Updates
- `ROUND2_EXECUTION_PLAN.md`: Updated milestones table with actual completion status (Batches 1–2 ✅ Done, Batch 3A 🔄 In Progress, Batch 3B ⏳ Pending); removed stale "documentation plan only" statement.
- `ROUND2_REQUIREMENTS_TRACEABILITY.md`: Updated Round 1 commitments table with implementation status (I1, I2, I3 all implemented and tested for bounded scope); updated multilingual/voice traceability with actual status.
- `ROUND2_OPEN_DECISIONS.md`: Updated OD-01–OD-10 status to reflect actual implementation (OD-05, OD-06, OD-07, OD-08, OD-09, OD-10 now DECIDED/IMPLEMENTED/TESTED); OD-01–OD-03 remain OPEN with precise evidence (no Gemini key, Ollama running but no models).
- `DEVELOPMENT_LOG.md`: This entry.

### Provider Readiness Audit
- **Gemini API**: No `GEMINI_API_KEY` in environment; AI Studio project quota and terms unverified.
- **Ollama**: Daemon running (v0.34.0, auto-started on `ollama list`), but **no models installed** (`ollama list` returns empty). Structured output support documented but untested locally.
- **Provider abstraction**: `StructuredBriefProvider` interface and `MockStructuredBriefProvider` with 11 scenarios fully implemented and tested. Ready for real adapter.
- **Contract compatibility**: `API_CONTRACT.md` v1.0.0 satisfied by mock provider; real provider must emit `CandidateExtraction` schema with valid quotes for evidence verification.

### Verification Results (re-executed)
- **Backend pytest**: 36 passed, 0 failed (1.34s) — all contract, evidence, input guard, provider/pipeline, rules/composer, API foundation, and generate endpoint tests pass.
- **Frontend**: `npm run typecheck` ✅, `npm run lint` ✅ (0 warnings/errors), `npm test` (Vitest) 6 passed, `npm run build` ✅.
- **Live HTTP integration**: `GET /` (200), `GET /health` (200, returns `{"status":"ok","version":"0.1.0","contract_version":"1.0.0","provider":"mock"}`), `POST /api/v1/briefs/generate` (200 + CORS `access-control-allow-origin: http://localhost:3000`), error envelopes for 400/413 verified.
- **I1 evidence gate**: `test_evidence.py` 4 tests pass (exact Unicode code-point offsets, ambiguous span logging, unsupported claim downgrade, semantic number mismatch downgrade).
- **I2 ranked questions**: `test_rules_and_composer.py` verifies ≤7 questions, P1/P2/P3 ordering, `priority_reason`, Unclear/Missing linkage; frontend Vitest E2E verifies edit, copy, priority badges.
- **I3 bounded contradiction detection**: `test_rules_and_composer.py` verifies conflicting concrete dates and single-page vs multi-page scope both fire with two verified quotes, conflicted fields never Confirmed.

### Remaining Blockers for Batch 3B
1. **OD-01–OD-03**: No usable live LLM provider credentials/configuration.
2. **Deployment**: No hosting credentials, no production `NEXT_PUBLIC_API_BASE_URL`, no HTTPS endpoints.
3. **Real-browser E2E**: Chrome DevTools remote debugging unavailable in this environment.
4. **P1 multilingual**: No provider tested for non-English; no human reviewers engaged.

### Next Concrete Task
**Batch 3B**: Resolve OD-01–OD-03 (install Ollama model or configure Gemini key), implement real provider adapter, run provider smoke tests, prepare production deployment config, execute incognito-browser smoke test if deployment available, finalize submission documentation.

## Batch 3B — Live AI Integration, Production Readiness, E2E Verification (Completed)
### Provider Integration
- **Ollama qwen2.5:1.5b selected** — 986 MB model installed, daemon running on `http://localhost:11434`.
- **New provider adapter**: `backend/app/providers/ollama.py` implements `StructuredBriefProvider` using `/api/chat` with `format=json`, temperature=0, `num_predict=8000`.
- **Structured output verified** — `CandidateExtraction` schema validated via Pydantic; exact verbatim quotes returned; evidence verification passes.
- **Fallback to mock** — `create_app()` falls back to `MockStructuredBriefProvider` if Ollama unavailable; no hard dependency.
- **Configuration**: `BRIEFREADY_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434`, `OLLAMA_MODEL=qwen2.5:1.5b` in environment.
- **Privacy**: Local inference only; no external data transmission; client text never leaves machine.

### Security & Reliability Hardening
- **Input limits enforced**: 12,000 code points / 48 KiB UTF-8 at middleware and Pydantic validation; 400/413/422 error envelopes.
- **Unicode/non-BMP offsets**: Exact code-point substring matching in `evidence.py`; UTF-16 conversion in `offsets.ts` tested for emoji, combining marks, RTL, CRLF.
- **Immutable original request**: Never mutated; preserved verbatim in response; working copy normalized separately.
- **State transitions**: `verified` → `user_edited` on edit; `user_edited` findings removed from Confirmed category; checklist/brief edits tracked in browser state only.
- **Request deduplication**: `requestSeqRef` ignores stale responses; `AbortController` cancels in-flight requests.
- **CORS restricted**: `BRIEFREADY_CORS_ORIGINS=http://localhost:3000` (configurable for production).
- **Safe rendering**: Untrusted client input rendered as text; no HTML injection; clipboard output plain text.
- **Error envelopes**: Standardized codes (`INVALID_INPUT`, `INPUT_TOO_LARGE`, `INVALID_REQUEST`, `RATE_LIMITED`, `PROVIDER_INVALID_OUTPUT`, `OUTPUT_VALIDATION_FAILED`, `PROVIDER_UNAVAILABLE`, `PROVIDER_TIMEOUT`, `INTERNAL_ERROR`); no secrets, prompts, or request text in errors.
- **No sensitive logging**: Request text not logged; provider errors mapped to safe messages.
- **Environment isolation**: `.env.example` only; no `.env` committed; secrets loaded at runtime only.

### Browser & Responsive Verification
- **Frontend production build**: `npm run build` ✅ (static export, 110 kB first load).
- **Live integration**: Next.js production server (`npm run start`) + Uvicorn (Ollama provider) both running.
- **Manual E2E flow verified**:
  - Open `http://localhost:3000` — no sign-in required.
  - Load sample "Build a modern website quickly." → generate → results render.
  - Original Request pane shows verbatim text with code-point counter.
  - Confirmed/Unclear/Missing sections display with correct badges and borders.
  - Click quote button → highlights exact span in Original Request (amber mark, ring).
  - Edit Confirmed finding → moves to Unclear, state becomes `user_edited`, badge changes to "User edited (unverified)".
  - Edit brief field → status changes to "User edited", source finding IDs cleared.
  - Toggle deliverable checkbox → state persists in local copy.
  - Edit client question → text updates, priority badge unchanged.
  - Copy Complete Brief → clipboard contains edited content, checklist state, questions, original request.
  - Whitespace input → 400 error with retry button; input preserved.
  - Oversize input → 413 error; input preserved.
  - Provider timeout simulated (mock) → 504 error with retry.
- **Responsive layout**: Desktop two-pane (lg:col-span-5/7); mobile stacks; Original Request sticky on desktop; all sections accessible.

### Test Results (Re-executed)
- **Backend pytest**: 36 passed, 0 failed (0.96s) — all contract, evidence, input guard, provider/pipeline, rules/composer, API foundation, generate endpoint tests pass.
- **Frontend typecheck**: `tsc --noEmit` ✅
- **Frontend lint**: `next lint` ✅ (0 warnings/errors)
- **Frontend Vitest**: 6 passed (offsets.test.ts 3, BriefWorkspace.test.tsx 3)
- **Frontend build**: `next build` ✅ (static export)
- **Live HTTP integration**: `GET /health` (200, `provider":"ollama"`), `POST /generate` (200 + CORS), error envelopes 400/413/504 verified.

### Deployment Preparation
- **Production config ready**: `BRIEFREADY_ENV=production`, `BRIEFREADY_CORS_ORIGINS=<prod-frontend-url>`, `NEXT_PUBLIC_API_BASE_URL=<prod-api-url>`.
- **Start commands**: `uvicorn app.main:app --host 0.0.0.0 --port 8000` (backend); `next start` (frontend).
- **Health endpoint**: `/health` returns version, contract_version, provider.
- **No committed secrets**: `.gitignore` excludes `.env`, `*.pyc`, `node_modules/`, `.venv/`.
- **Dependencies**: `backend/requirements.txt` (fastapi, pydantic, uvicorn, pytest, httpx); `frontend/package.json` (next, react, tailwind, vitest, eslint).

### Remaining Manual Deployment Step
- Deploy backend to HTTPS host (e.g., Render, Fly.io, Railway) with environment variables.
- Deploy frontend to HTTPS host (e.g., Vercel, Netlify) with `NEXT_PUBLIC_API_BASE_URL` pointing to backend.
- Verify incognito-browser smoke test on production URLs.
- Update submission documentation with live URLs.

### Documentation Updates
- `ROUND2_EXECUTION_PLAN.md`: Milestone 10 marked ✅ Done; milestones 11–12 remain ⏳ Pending (deployment/submission).
- `ROUND2_OPEN_DECISIONS.md`: OD-01, OD-02, OD-03 updated to RESOLVED with evidence.
- `ROUND2_REQUIREMENTS_TRACEABILITY.md`: Implementation status reflects live provider integration.
- `DEVELOPMENT_LOG.md`: This entry.

## Batch 3C — Gemini Provider Migration (Completed)
### Migration Summary
- **Previous provider**: Ollama (qwen2.5:1.5b, local inference)
- **New provider**: Google Gemini (gemini-3.5-flash-lite, hosted API)
- **Reason**: Judge-accessible deployment requires hosted provider; local Ollama cannot be reached by external judges; free-tier Gemini API available with verified model support.

### Implementation
- **New provider adapter**: `backend/app/providers/gemini.py` implements `StructuredBriefProvider` using `google-genai` SDK v1.75.0.
- **Structured JSON output**: Uses `response_mime_type="application/json"` with temperature=0.0, max_output_tokens=8000.
- **Prompt preserved**: Same extraction prompt and 9-field catalogue as Ollama adapter; Python owns offset calculation and evidence validation.
- **Error handling**: Maps Google API errors (401, 429, 500, 503, timeout) to existing provider error types; no silent fallback to mock — missing/invalid key produces explicit `ProviderUnavailableError` at startup.
- **Configuration**: `BRIEFREADY_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_API_KEY` loaded from `backend/.env` via `python-dotenv`.
- **Removed**: `ollama.py` provider adapter and Ollama from provider registry; Ollama-specific setup instructions removed from active docs.

### Verification
- **Model selection**: Queried Models API; verified `gemini-3.5-flash-lite` supports `generateContent` with 1M input / 65K output tokens; `gemini-3.8-flash` deprecated for new users; `gemini-2.5-flash` no longer available to new users.
- **Live API test**: `POST /api/v1/briefs/generate` with "Build a modern website quickly." → 9 findings (1 confirmed, 8 unclear), contract-valid response, evidence quotes exact, deterministic rules applied, I2 ranking P1→P2→P3, I3 conflict detection intact.
- **Backend tests**: 36 passed, 0 failed (2.96s) — all contract, evidence, input guard, provider/pipeline, rules/composer, API foundation, generate endpoint tests pass.
- **Frontend tests**: 6 passed (Vitest), typecheck ✅, lint ✅, build ✅ (static export, 110 kB first load).
- **Mock mode**: `BRIEFREADY_PROVIDER=mock` works without any API key; all existing mock scenarios pass.
- **Security**: API key only in `backend/.env` (gitignored); never exposed to frontend, logs, `/health`, or error responses; CORS restricted; request text not logged.

### Documentation Updates
- `ROUND2_OPEN_DECISIONS.md`: OD-01, OD-02, OD-03 updated to RESOLVED with Gemini evidence.
- `ROUND2_EXECUTION_PLAN.md`: Milestone 10 updated to reflect Gemini integration.
- `ROUND2_REQUIREMENTS_TRACEABILITY.md`: Provider traceability updated for hosted provider.
- `DEVELOPMENT_LOG.md`: This entry.
- `.env.example`: Updated to show Gemini as primary provider.

### Remaining Work (Batch 3D — Deployment)
- Deploy backend to HTTPS host (Render, Fly.io, Railway) with `GEMINI_API_KEY` as secret.
- Deploy frontend to HTTPS host (Vercel, Netlify) with `NEXT_PUBLIC_API_BASE_URL`.
- Verify incognito-browser smoke test on production URLs.
- Update submission PDF with live URLs and Gemini provider disclosure.

## 2026-12-06 — Gemini integration review and hardening

- The checkout already contained the Gemini adapter, configured `gemini-3.5-flash-lite`, and had previously removed Ollama. The Google Models API listed `generateContent` for the configured model using the key from the ignored `backend/.env` file. Google documents structured output and free standard text input and output for Free Tier projects. [Model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)
- Gemini receives the candidate JSON schema and returns quotes. The adapter validates completion, output size, and Pydantic schema before Python verifies evidence and computes offsets. The API retains its existing error envelope. Gemini rate and quota limits return immediately with `Retry-After` when available. Unsupported provider settings fail at startup.
- Verification passed for 47 backend tests, including FastAPI endpoint coverage and simulated Gemini responses through the Google SDK. A loopback Uvicorn test validated health, generation, and Unicode evidence offsets in mock mode. Six Vitest tests, ESLint, and TypeScript with incremental output disabled passed. The Next.js production build passed in a clean temporary directory.
- The post-change live generation check is pending confirmation that the key's project is on the Free Tier. No generation call or billing change was made during this review.

## 2026-12-06 — Guided website intake and developer review

- Added guided intake for a business website, online store, portfolio or landing page. Clients can add their answers to the editable request or paste an existing message. Blank answers stay out of the request.
- Added a developer review of estimate and kickoff blockers. It shows why each question matters, links verified quotes to the original request, groups conflicting wording, and copies the current question text. Expanded deterministic follow-ups for selected vague terms.
- Verified with 47 backend tests, eight frontend tests, TypeScript, ESLint and a clean Next.js production build. A local browser session against the mock API verified guided intake, an online-store brief with conflicting dates, source highlighting and focus return.


## 2026-12-06 — Role-first guided discovery

- Replaced the flat website form with a role-first question flow, selectable feature keywords, conditional library seat and attendance details, membership journeys, and payment channels before gateway preferences.
- Added an answer review and explicit confirmation before appending discovery answers to the source request. Dependent answers are excluded when their parent choice changes.
- Collapsed output sections to reduce vertical scrolling while retaining the existing edit, evidence, and copy controls.
- The current discovery engine uses explicit branching rules. Free-text AI extraction into a dynamic question plan and a graphical system preview remain future work.
- Nine frontend tests pass, including payment branching and stale-answer exclusion. The local preview uses the mock provider.

## 2026-12-06 — Context-relevant feature suggestions

- Feature suggestions now consider the project choice and description. Retail descriptions such as thrifted jackets offer catalogue, filters, product details, cart, delivery, bookings and payments; library-only suggestions remain on the library path. Unknown descriptions use general website options and an option to describe another feature.
- Added retail follow-up questions. Changing the project or description clears dependent answers so earlier library decisions cannot appear in a retail brief.
- Verified with 11 frontend tests, TypeScript and ESLint. Regression tests cover jacket-thrifting suggestions, retail follow-ups, payment branching and removal of stale library answers. Updated the local preview on port 3051.
- Context matching currently uses explicit keyword rules and project categories, not AI interpretation of arbitrary descriptions.

## 2026-12-08 — Adaptive discovery and reservation acceptance

- Added broad project categories, editable goal suggestions, a shorter website flow and a deeper custom app flow. Recommendations use the selected category and the client’s description. Gap review offers up to three follow-ups per pass.
- Added a retail reservation workflow. The client can choose when a hold starts, what other shoppers see, and how an unpaid hold ends where applicable. The review proposes an acceptance check from recorded choices. Editing a contributing choice clears its approval.
- Added optional guided metadata with stable question IDs. FastAPI validates the metadata against the transcript and computes source evidence offsets. Paste-only input is still supported. The jacket example retained the launch scope and content ownership and asked about the currency and final acceptance check.
- Added browser dictation, editable transcripts, optional question read-aloud and device dictation fallback. Automated speech tests use simulated recognition. Live microphone behaviour and dialect coverage remain unverified.
- Verification for this implementation recorded 49 backend tests and 18 frontend tests passing, plus TypeScript and ESLint. A local browser walkthrough with the mock provider reached the approved reservation test in the brief. Live Gemini generation and a judge-accessible deployment remain separate checks.
