# BriefReady Round 2 Execution Plan

For the current architecture review, guided-intake design, and next implementation order, see [BriefReady technical plan](../TECHNICAL_PLAN.md). This document records the original Round 2 delivery milestones.

**Owner:** Samridh Raj (solo developer)  
**Round 2 window supplied by team:** 5 Dec 2026, 10:00 AM IST – 8 Dec 2026, 10:00 AM IST  
**Planning status:** Batches 1–2 implemented and verified. Batch 3 in progress.  
**Current planning date:** 6 Dec 2026. Confirm local time and remaining organizer window before committing to estimates.

## 1. Delivery strategy

The deadline is close. Build the smallest complete, judge-operable product first. P0 takes precedence over multilingual expansion; P1 is allowed only after the P0 workflow and evidence gate work. Voice is P2 and should be skipped unless the product is already stable and there is enough time to test the complete transcript-correction path.

No milestone should be interpreted as permission to build outside the official window. The event PDF requires development during the applicable window ([problem statement](briefready-problem-statement.pdf), p. 4); its exact timing is provided here from team context and should be confirmed against the selection email.

### Fixed cut order

1. Remove optional voice, model/provider experiments beyond the chosen adapter, cosmetic polish, export formats and advanced extras.
2. Defer advanced I3 contradiction detection if needed, but preserve its Round 1 status and disclose the deferral.
3. Simplify I2 explanatory prose if needed; keep relevant client questions and avoid asking about confirmed facts.
4. Do not cut P0 workflow, original request preservation, evidence verification (I1), separate categories, deterministic confirmed-only brief, editing or copying.

## 2. Milestones and estimates

Estimates are solo focused-work estimates, not guarantees. Milestones are ordered by dependency; work can be shortened only by the cut order above. Dates are planning targets within the supplied window, not organizer-verified checkpoints.

| # / target | Objective and tasks | Deliverables | Acceptance / exit criteria | Dependencies | Estimate | Status |
|---|---|---|---|---|---:|---|
| **1. Foundation — Completed** | Inspect repository; establish minimal frontend/backend structure; environment configuration; local run instructions; `.env.example` without secrets. | Runnable frontend and API skeleton; `.env.example`; `pyproject.toml` / `package.json`. | Both services start locally; no secrets committed. | None | 1–2 h | ✅ Done |
| **2. Backend contracts — Completed** | Define Pydantic v2 request, candidate/result/error models; input limits; `/health`; `POST /api/v1/briefs/generate` skeleton; CORS; safe error shape. | `backend/app/schemas/brief.py`, `errors.py`; `API_CONTRACT.md` v1.0.0. | Valid request accepted; empty/oversize rejected; health endpoint responds; no persistence. | 1 | 1–2 h | ✅ Done |
| **3. Core pipeline — Completed** | Input guard; evidence validation (Unicode code-point offsets); deterministic rules (vague terms, 9-field catalogue, bounded I3); composer (editable brief, deliverables, ranked questions); pipeline orchestration with 30s timeout and 1 bounded retry. | `input_guard.py`, `evidence.py`, `rules_engine.py`, `composer.py`, `pipeline.py`. | Seeded fake quote never Confirmed; vague phrases stay Unclear; Missing only from applicable fields; no model offsets trusted; response caps enforced. | 2 | 2–4 h | ✅ Done |
| **4. Provider abstraction — Completed** | `StructuredBriefProvider` interface; `MockStructuredBriefProvider` with 11 deterministic scenarios + error mapping (timeout, rate limit, unavailable, malformed). | `backend/app/providers/base.py`, `mock.py`. | All scenarios produce contract-valid output; error mapping matches API contract. | 2 | 1–2 h | ✅ Done |
| **5. API integration — Completed** | `POST /api/v1/briefs/generate` wired to pipeline; `RequestValidationError` → contract envelopes (400/413/422/429/502/503/504). | `backend/app/api/routes/briefs.py`, updated `main.py`. | Endpoint returns `GenerateBriefResponse` v1.0.0; all error codes mapped. | 3, 4 | 1–2 h | ✅ Done |
| **6. Frontend workspace — Completed** | Next.js + TypeScript + Tailwind: request input, samples, char/byte counter, duplicate-submit guard, loading/error/retry, original request pane with UTF-16 span highlighting, editable draft brief, Confirmed/Unclear/Missing sections, FindingCard with quote buttons & inline edit, deliverables checklist (toggle + copy), client questions (P1/P2/P3 badges, edit, copy), review log, responsive desktop/mobile layout. | `frontend/src/app/`, `components/`, `lib/`. | Submit/result/edit/check/copy all real; original request read-only; draft notice visible; non-BMP Unicode highlights verified. | 2, 5 | 4–6 h | ✅ Done |
| **7. Integration & core QA — Completed** | Live Uvicorn + Next.js integration; backend 36 tests pass; frontend typecheck/lint/test/build pass; live HTTP `GET /`, `GET /health`, `POST /generate` verified with CORS. | End-to-end working local product. | AT-01–AT-13 and AT-16 verified at code level; no fake/static result presented as live AI output. | 5, 6 | 2–4 h | ✅ Done |
| **8. P1 multilingual text gate — Deferred** | Decide supported set from actual model/service behavior; add source/output/question language fields; test selected non-English cases with reviewer; state fallback/limitations. | Bounded multilingual support or explicit deferral. | Source preserved; source evidence remains original-language text; output language distinct; no unsupported coverage claim. | 7 stable; model suitability | 1–3 h | ⏳ Deferred (P1) |
| **9. P2 voice decision — Deferred** | Check time, credentials, provider terms, supported languages. If proceeding: audio capture/upload, speech adapter, transcript correction/approval, then invoke text pipeline. | Optional tested speech path or documented deferral. | No analysis before transcript approval; supported utterance set tested; no universal dialect claim. | P0/P1 stable; speech provider | 3–6 h | ⏳ Deferred (P2, default) |
| **10. Provider integration — Completed** | Select and wire real LLM provider (Google Gemini gemini-3.5-flash-lite); validate structured output, retries, evidence gate, I2 ranking, I3 conflicts; replace mock in `create_app()`. | `GeminiStructuredBriefProvider` adapter using `google-genai` SDK; `BRIEFREADY_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite`; smoke tests pass. | Representative requests produce contract-valid output; all error modes mapped; provider terms documented; **no fallback to mock** — missing key produces explicit configuration error. | OD-01–OD-03 resolved | 2–4 h | ✅ Done |
| **11. Deployment & independent access — Batch 3B** | Deploy frontend/API; configure production `BRIEFREADY_CORS_ORIGINS`, `NEXT_PUBLIC_API_BASE_URL`, HTTPS; run smoke test from clean/incognito browser; verify cold start and provider. | Public judge-accessible application URL. | Judge can use P0 without account or assistance; API health and generation path work from deployed site. | 10; hosting credentials | 2–4 h | ⏳ Pending |
| **12. Submission/documentation — Batch 3B** | Record actual completed features, stack/provider, architecture, tests, limitations; update project PDF; links/repository/contribution; disclose AI/reuse; verify organizer submission route and deadline. | Updated submission package and submitted entry. | All materials accurate and accessible; submitted before deadline; no unverified claims. | 11; organizer instructions | 2–3 h | ⏳ Pending |

## 3. Language-provider research gate

Provider research must be timeboxed; do not conduct an open-ended comparison during implementation.

1. Select the LLM provider based on currently available credentials, structured-output support, latency/quota and terms.
2. For P1 text, test direct multilingual interpretation before introducing a translation API. Preserve raw client text regardless.
3. If translation is necessary, use it only as a derivative; keep source quotes, evidence and offsets attached to original text.
4. For voice, assess speech recognition independently from semantic extraction. Compare only a small number of viable candidates using verified documentation and actual test recordings.
5. Record price/free quota, supported language codes, retention/processing terms and tested latency; do not promise free unlimited use.

Google Cloud Speech-to-Text was reviewed as a candidate and its published table lists several Indian language variants, but this does not establish all 22 Scheduled Languages or dialect/code-mix quality. Bhashini is also a research candidate; current terms and integration details remain unverified. Do not select either by brand alone.

## 4. Test pack for release

Minimum representative request cases:

1. “Build a modern website quickly.” — confirmed website; unclear modern/quickly; relevant missing fields.
2. E-commerce with browse/cart/orders/admin — extract explicit features; do not invent gateway or logistics.
3. College management and attendance — no invented examinations, fees or roles.
4. Food ordering request — ask relevant delivery/payment/restaurant questions without asserting a provider.
5. Appointment booking — avoid assuming medical records/video consultation.
6. Learning site with courses and progress — avoid inventing payment/certification.
7. Contradictory deadlines or scope — never select a winner; test only if conflict detection is implemented.
8. Non-English request and Hinglish/code-mixed text — only for language variants actually available; review source anchors manually.
9. Prompt-injection phrase embedded as project text — treat as untrusted input.
10. Provider malformed JSON, timeout, quota/rate limit — safe error and retry path.

For every reported result, state number of cases, languages, reviewer method and limitations. Do not turn a few examples into a generalized accuracy claim.

## 5. Round 2 release checklist

### Product

- [ ] No sign-in is required.
- [ ] One request can be submitted and analyzed.
- [ ] Original text remains unchanged and visible.
- [ ] Confirmed, Unclear and Missing remain distinct.
- [ ] No finding is Confirmed without a verified original quote and backend-computed offset.
- [ ] Brief/checklist do not invent committed scope.
- [ ] Client questions address unresolved decisions.
- [ ] User can edit actual output, interact with checklist and copy the edited result.
- [ ] Failure/retry states work.
- [ ] Draft and privacy notices are visible.

### Multilingual

- [ ] P0 complete before P1 is included.
- [ ] Source/client language is distinct from developer/output language.
- [ ] Original-language evidence remains unchanged.
- [ ] Only tested/verified languages are presented as supported.
- [ ] Dialect and code-mix limitations are stated.
- [ ] Voice is omitted unless transcript correction and full path are tested.

### Submission

- [ ] Deployed URL opens from a clean/incognito browser.
- [ ] Repository is public or explicitly judge-accessible.
- [ ] Updated PDF describes actual implementation.
- [ ] Completed-feature list is truthful.
- [ ] Actual technologies/APIs/models/external services are disclosed.
- [ ] Round 1 changes and all three named improvements are described honestly.
- [ ] Samridh Raj’s role/contribution is accurate.
- [ ] AI and reused-material disclosures follow organizer instructions.
- [ ] Official submission route and deadline are confirmed.

## 6. Deferred work

Unless all release gates are already satisfied, defer voice, broad 22-language coverage, dialect guarantees, translation vendor integration, advanced contradiction detection, saved projects/history, database/authentication, question ranking rationale prose, export formats, themes, user research claims, and all integrations.

## 7. Next engineering task

**Batch 3A (current): Provider readiness audit, documentation reconciliation, real provider integration if credentials available.**  
**Batch 3B: End-to-End browser verification, security/reliability audit, production deployment, submission package.**

Batches 1–2 are complete and verified (36 backend tests, 6 frontend tests, live HTTP integration). Batch 3A begins with the provider decision (OD-01–OD-03). No voice work before P0 release gate.

## 8. Round 2 Build PDF

Prepare a short judge-facing update to the Round 1 proposal. Use the public build and its test evidence as the source for every completion claim.

**Entry details from the Round 1 cover.** CodeCrafters India 2026, team `samridh732`, Samridh Raj (solo participant and team leader). In the form, use the same leader email as Round 1. The event options and exact field wording come from the Round 2 form supplied in chat. [Round 1 plan](briefready-round-1-plan.pdf)

### Requirements to cover

| Source | Required coverage |
|---|---|
| Official problem statement, p. 1 | Accept a pasted request, retain its original wording, and surface stated requirements. Separate Confirmed, Unclear and Missing. Cite original phrases for source-based findings, flag vague terms, and show unresolved decisions. Provide an editable brief, deliverables checklist, and short prioritized questions that users can copy. |
| Official problem statement, p. 2 | Show a functioning product, accessible code, architecture and main engineering choices, and details about the actual APIs, models, libraries, datasets, templates and services used. Include user testing or structured feedback where available and an accurate contribution statement. |
| Round 1 plan, pp. 7–8 | Account for I1 verified evidence links, I2 ranked questions with reasons, and I3 contradiction flags. Demonstrate the bounded behaviors shipped and describe what a judge can reproduce. Explain changes to intake, provider and deployment. |
| Round 2 form | Provide a deployed public product URL, a public repository, and an updated Drive PDF accessible to anyone with the link as Viewer. List completed features one per line, describe the actual implementation, explain changes, disclose what fails or remains unfinished, and name exactly three substantial Round 3 improvements. The team leader submits once after testing all three links in incognito. |
| Official problem statement, p. 4 | Disclose significant AI assistance, reused material and external services. Confirm the organizer's build window and include eligible work with accurate dates. |

The rubric gives 30 points to the end-to-end workflow, 25 to technical depth and reliability, 20 to progress against the plan, 15 to the three named improvements, and 10 to usability. Lead with a reproducible walkthrough and evidence. [Official problem statement](briefready-problem-statement.pdf) · [Requirements traceability](ROUND2_REQUIREMENTS_TRACEABILITY.md)

### Proposed four-page layout

1. **What shipped and how to try it.** Include the live site and repository as clickable links. Use one synthetic request for the core path. Show the original wording, an evidence-linked finding, an unclear phrase, a missing decision, and the editable result. Give a short second path for guided discovery using the jacket reservation scenario. Capture screenshots from the verified public build.
2. **Architecture and technical decisions.** Show the Next.js static UI and FastAPI on one Docker/Render service. Trace text and stable guided answers through Pydantic validation, the active provider, exact-quote and offset checks, gap and conflict rules, and the brief composer. State that the deployed service reports `mock` and uses deterministic analysis. Describe the optional Gemini adapter separately, plus browser/OS speech, data handling, core libraries, and any reused assets or templates.
3. **Round 1 comparison and test evidence.** Show planned versus shipped behavior for I1–I3. Explain why guided discovery and reservation test approval were added alongside paste input, why the provider configuration changed, and why a single public service was chosen. Record the deployed commit, observed results, test counts and limits. Distinguish local automated checks, public HTTP checks, incognito browser walkthroughs and any genuine user feedback.
4. **Known limitations, three Round 3 commitments and contribution.** Record browser speech failures and the typing/device-dictation alternatives, the supported scope of mock and conflict rules, and any unverified provider or user tests. Include the solo contribution and significant AI/tooling disclosure. Use the same three commitments in the PDF and form.

### Proposed Round 3 commitments

1. **Track evidence across client revisions.** Compare two revisions of a brief and flag affected findings and approved tests when their source wording changes or disappears. Demonstrate a changed reservation rule invalidating its earlier approval.
2. **Ask follow-ups in dependency order.** Implement decision dependencies for service bookings and one custom approval workflow. Demonstrate that changing a prerequisite updates the follow-up order and that answered questions stay out of the shortlist.
3. **Resolve workflow contradictions with client confirmation.** Expand checks to conflicting reservation holds, payment rules and access permissions in supported scenarios. Display both source statements and let the client confirm which rule updates the brief.

### Evidence and release steps

- **Verified public HTTP:** The [Render homepage](https://briefready-samridh732.onrender.com), [health endpoint](https://briefready-samridh732.onrender.com/health), and synthetic generation requests worked without sign-in. Health reported `mock`. The API retained both quotes in a scope conflict and carried a guided reservation acceptance check into the brief without re-asking for the hold duration.
- **Capture next:** Run paste → review → edit → copy and the jacket interview → reservation rules → approval → brief in an incognito window. Capture the conflict review with the request “Build a one-page website with 5 pages for products.” Record browser, device, deployed commit, expected outcome, actual outcome, and a screenshot for each judge-facing claim. For voice, record real microphone behavior separately from simulated tests.
- **Update the existing draft:** Replace its pending deployment status, refresh counts from the release commit, include the live screenshots, and preserve the original Round 1 PDF. The existing draft is in `output/pdf/BriefReady-Round-2-Draft.pdf` when available locally.
- **Confirm submission timing and access:** Check the original organizer notice for the final cutoff or any extension. Use the eligible release commit if it differs from the latest work. Export the updated PDF, review every page at normal zoom, upload it to Drive as **Anyone with the link → Viewer**, then open the live app, public repo and Drive PDF in incognito before the team leader submits.
