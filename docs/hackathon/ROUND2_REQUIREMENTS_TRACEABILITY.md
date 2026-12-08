# BriefReady Round 2 Requirements Traceability

This matrix links local official source requirements, Round 1 commitments, current PRD requirements, implementation work, judging criteria, and acceptance evidence. It is a planning artifact; it does not claim implementation or test completion.

## Sources and priority key

- **OFF** — [problem statement](briefready-problem-statement.pdf) (official problem statement/submission source).
- **R1** — [Round 1 plan](briefready-round-1-plan.pdf) (team’s Round 1 proposal and commitments).
- **EMAIL** — Round 2 schedule/submission details supplied in conversation; selection email itself is not in the local repository.
- **P0** — Must deliver for the functional core; **P1** — bounded multilingual-text extension; **P2** — optional voice extension.
- Rubric abbreviations: **CW** core workflow (30), **TR** technical depth/reliability (25), **PP** progress vs plan (20), **I3** named improvements (15), **UX** usability (10). Exact weights verified in OFF p. 2.

## Official requirements and core product

| Official requirement / source | Round 1 commitment | PRD requirement(s) | MVP implementation task | Rubric | Acceptance evidence |
|---|---|---|---|---|---|
| Accept one pasted request as core input; OFF p. 1 | Paste one request; size cap; R1 pp. 2, 6 | FR-001, FR-002 | Request input, submit action, client/server validation | CW, UX | Valid request submits; empty/oversize input gives clear message |
| Preserve and display original wording alongside review; OFF p. 1 | Read-only source pane and span highlight; R1 pp. 2, 5–6 | FR-003, FR-017 | Keep exact source in response; show in review pane; wire finding selection | CW, TR, UX | Source text unchanged; supported finding selects its source span |
| Extract explicit deliverables, features, constraints, dates and responsibilities when stated; OFF p. 1 | Fixed project field catalogue; R1 pp. 2, 5 | FR-004 | Structured candidate extraction and field mapping | CW, TR | Representative requests retain explicit details without added scope |
| Label Confirmed, Unclear and Missing separately; OFF p. 1 | Three labels; strict definitions; R1 pp. 2, 5 | FR-005, FR-006 | Separate response arrays and distinct UI sections | CW, UX | UI displays all categories separately; Missing not merged into Unclear |
| Quote relevant wording for Confirmed/Unclear; OFF p. 1 | I1 verified quote/offset trust gate; R1 pp. 5, 7–8 | FR-007, FR-017, FR-018 | Quote validator, code offsets, downgrade/review log, source highlighting | TR, PP, I3 | Seeded fake quote cannot remain Confirmed; all shown source-based findings have checked quotes |
| Flag vague terms and unsettled decisions; OFF p. 1 | Vague-term lexicon and conflict flags; R1 pp. 2, 6–7 | FR-008, FR-009 | Deterministic vague-term rules; conflict detection only if time permits | CW, PP | “Modern”/“quickly” remain Unclear; conflicts never silently select a winner |
| Compose editable brief/checklist from confirmed details; unresolved fields “To be confirmed”; OFF p. 1 | Deterministic composer; confirmed-only; R1 pp. 5–8 | FR-010, FR-011 | Compose from validated findings and applicable catalogue | CW, TR | No unsupported confirmed scope; unresolved fields explicitly TBC |
| Suggest short prioritized copyable client questions; OFF p. 1 | I2: ≤7 ranked P1/P2/P3 with reasons; R1 p. 7 | FR-012, FR-013 | Generate relevant questions; apply fixed ranking if feasible | CW, PP, I3 | Questions link to gaps, avoid confirmed facts; P1 before P2/P3 if ranking shipped |
| Editable and copyable result; OFF p. 1 | Inline editing and copy; R1 pp. 5–6 | FR-014, FR-016 | Browser state for actual result; serialize current edited content | CW, UX | Edit a field, click copy, paste and verify edited value |
| Working product/prototype/MVP; OFF p. 2 | Round 2 M1–M4 plan; R1 p. 10 | All P0 FRs | Integrate UI, API, provider and output composer | CW | Judge completes request → review → edit → copy without assistance |
| Public/judge-accessible repo and deployed link or demonstration; OFF p. 2 | Public hosting candidate; R1 p. 8 | NFR availability; FR-024 | Deploy working app; ensure repo access; verify URLs | CW, UX | Independent/incognito access to application and repository |
| Architecture, technical decisions, APIs/models/services; OFF p. 2 | Stack, adapter, stateless architecture; R1 pp. 8, 12 | PRD §§9–11, 16 | Document actual—not intended—provider, stack, services and design | TR, PP | Submission PDF matches deployed code and configuration |
| Testing/structured feedback where reasonably available; OFF p. 2 | AC1–AC11 and 12-input pack planned; R1 pp. 7, 10 | PRD §14 | Run automated and manual representative tests; record outcomes | TR, UX | Test log with sample count and observed results; no unrun test claimed |
| Clear participant contribution statement; OFF p. 2 | Samridh Raj solo contribution; R1 pp. 1, 10–11 | PRD §16 | Report actual individual work in updated submission | PP | Contribution statement names Samridh Raj and actual tasks |
| Build-window compliance and honest disclosure; OFF p. 4 | Zero product code before event window as stated in R1; R1 pp. 1, 12 | PRD §§2, 16 | Track work, disclose AI/tools/reuse, observe licenses | PP, TR | Repository history and submission disclosure are truthful |

## Round 1 commitments and status

| Round 1 commitment | Source page | Round 2 status | MVP implementation action | Priority / cut treatment | Acceptance evidence | **Implementation status** |
|---|---:|---|---|---|---|---|
| I1 Verified evidence links, quote verification, computed offsets, downgrade, review log | 5–8 | **Mandatory Round 2 trust gate; Round 3 refinement may continue** | Verify quotes against original source, calculate offsets in backend, downgrade unverifiable candidates, show review outcome | P0; **never cut** | Seeded unsupported-confirmed test fails safely; every displayed source-based item has verified evidence | ✅ **Implemented & tested** — `evidence.py` exact code-point verification; `test_evidence.py` 4 tests pass (exact match, ambiguous span, unsupported claim downgrade, semantic number mismatch downgrade); frontend `OriginalRequestPane` highlights via UTF-16 conversion tested in `offsets.test.ts` |
| I2 Ranked client questions, ≤7, priority rubric, links to gaps, reasons | 7 | **Recommended Round 2; named improvement retained** | Basic relevant questions are P0; add P1/P2/P3 links/order where feasible; reason prose may be simplified | Basic questions P0; ranking P1/S; cut generated reason text before ranking | No question re-asks confirmed content; ranking test passes if shipped | ✅ **Implemented & tested** — `composer.py` generates ≤7 questions with P1/P2/P3 ordering, `priority_reason`, linked to Unclear/Missing only; `test_rules_and_composer.py` verifies; frontend `BriefWorkspace` renders priority badges, edit, copy; Vitest E2E verifies question edit & copy |
| I3 Intra-request contradiction flags with two quotes; no winner | 7; roadmap p. 10 | **Named improvement retained; bounded detection implemented** | Bounded deterministic date and single-page vs multi-page conflict detection + provider conflict support; preserves both quotes side-by-side and prevents `confirmed` rendering | S/stretch; first named improvement cut under R1 scope rule | Seeded conflict never appears as a single Confirmed winner | ✅ **Bounded implementation & tested** — `rules_engine.py` detects conflicting concrete dates and single-page vs multi-page scope; `mock.py` `contradictory` scenario; `test_rules_and_composer.py` verifies both quotes preserved, conflicted fields never Confirmed; AC9–AC11 met for bounded scope |
| Read-only original request beside findings; evidence span highlighting | 5–6 | **Should build in Round 2** | Two-pane desktop UI, stacked mobile layout, finding-to-source selection | P0 preservation; highlight can be simplified if schedule critical, without dropping source visibility | Original unchanged; finding highlight works by mouse/keyboard if shipped |
| Three distinct classifications with accessible non-color cues | 5, 9 | **Mandatory** | Separate sections, text labels, icons/shapes/borders, visible focus | P0 | Keyboard-only review can identify categories without color |
| Deterministic vague-term rules and relevant missing catalogue | 2, 6, 8 | **Mandatory basic behavior** | Small scoped lexicon and applicability catalogue; avoid unrelated missing features | P0 | Test “modern”, “quickly”; unrelated missing items absent |
| Confirmed-only deterministic brief/checklist; To be confirmed | 5–8 | **Mandatory** | Template compose only from validated items; unresolved fields TBC | P0; never cut | Unsupported detail cannot appear as confirmed brief content |
| Editable output and checklist; copy-ready questions | 5–6 | **Mandatory core behavior** | Maintain real client-side edit/check state; copy serialized latest state | P0 | Edit/check/copy end-to-end test |
| Stateless modular monolith; no database/accounts/request persistence | 8 | **Retained** | Next.js + FastAPI, browser session state only, no storage layer | P0 architecture constraint | No persistence service or account flow required |
| Provider-agnostic structured LLM adapter; Pydantic and deterministic validation | 8 | **Retained** | One selected provider (Google Gemini gemini-3.5-flash-lite) behind narrow adapter; schema + Pydantic + evidence checks | P0 | Malformed/provider failure safe; schema validation tested; live provider integrated and verified |
| Privacy, secrets, prompt injection handling, human review | 9 | **Retained** | Server-side secrets, untrusted input boundaries, no text logs, draft notice | P0 | No secret in browser; no raw request in logs; user sees review warning; Gemini API free-tier data may be used for Google service improvement per terms; paid tier offers data residency and no-training guarantees |
| Keyboard operation and responsive product UI | 6, 9 | **Retained at practical MVP level** | Labels, visible focus, usable narrow layout, non-color status | P0 basics | Keyboard walkthrough on core flow |
| English-first with Hinglish/typos test plan; broader languages and voice in future | 9, 11 | **Superseded by bounded P1 text addition; P2 voice optional** | Preserve original-language source, separate client/output language, representative tests only | P1; voice P2 | Language tested and limitation stated; transcript correction required if P2 voice exists |
| No integrations, CRM, project management, autonomous messaging, accounts | 6, 8 | **Retained as explicit exclusions** | No integration or adjacent product feature | Won’t have | Scope review shows no added subsystem |

### Round 1 commitment ambiguity

R1 p. 6 lists I2 and I3 in the planned MVP but its cut order says I3 is first to cut and question reason text can be cut. R1 p. 10 puts I2 and I3 in Round 3. The execution interpretation is therefore: P0 questions and I1 are non-negotiable; retain ranked questions when feasible; I3 remains a named improvement but advanced detection is deferrable. This is transparent scope sequencing, not a silent removal.

## Multilingual and voice traceability

| New scope | Basis | PRD requirement(s) | Planned task | Priority | Acceptance / limitation | **Implementation status** |
|---|---|---|---|---|---|---|
| Multilingual text input | Newly agreed product direction; R1 had multilingual only as future scope (p. 11) | FR-020 | Accept selected supported text; maintain Unicode/source exactly | P1 | At least one supported non-English case passes human review before claiming it | ⏳ **Deferred** — API accepts `client_language`, `output_language`, `question_language` fields; backend preserves original request verbatim; no live provider tested for non-English |
| Language detection/selection | New direction | FR-020, FR-021 | Prefer user selection; optionally provide detection as editable suggestion | P1 | User can correct language; detection never overwrites source | ⏳ **Deferred** — UI has language fields in contract; not rendered in current workspace |
| Separate source/client language from developer output language | New explicit requirement | FR-021 | Carry separate language metadata; localize brief/questions only where feasible | P1 | Changing output language leaves original request, quote and offsets unchanged | ✅ **Contract ready** — API contract v1.0.0 carries three separate language tags; composer preserves source language for evidence |
| Translation/normalization | New direction | FR-020, FR-021 | Optional derivative representation; never source of evidence offsets | P1 only if needed | No translated paraphrase is accepted as a verbatim source quote | ✅ **Enforced by contract** — `Evidence` model requires `source="original_request"` for quotes; `catalogue` evidence has no quote |
| Questions in preferred client language | New direction | FR-021 | Generate/localize questions to selected language; transparent fallback if unsupported | P1 | Human-reviewed representative questions; no blanket accuracy claim | ⏳ **Deferred** — `ClientQuestion` supports `question_language`; generation uses templates in English |
| All 22 Scheduled Languages | Exploration request, not evidence of service support | FR-023 | Do not promise full coverage; publish tested/available set and gaps | Not a Round 2 guarantee | Coverage must be verified per chosen provider/model and tested | ⏳ **Not claimed** — no coverage claim made |
| Regional dialects/code-mixed speech | Exploration request | FR-023 | Treat as separate test dimensions; include Hinglish only if tested | P1/P2 research; no blanket claim | Report actual utterance set, language mix, reviewer and limitations | ⏳ **Not tested** — no test cases or reviewers engaged |
| Voice input and transcription | Optional extension; R1 p. 11 places voice transcripts in future scope | FR-022 | Browser dictation with transcript review and device dictation as a fallback | P2 | Client reviews text before using it. Language and microphone availability depend on the device. | 🟡 **Implemented with limits** — simulated tests cover transcript correction, denied permission and service failure. Live microphone accuracy remains unverified. |
| Speech vendor evaluation | New research requirement | PRD §9.3 and Risks §3 | Compare language support, code mixing, cost, latency, processing terms and integration | Research only | Record which languages and devices were tested | ⏳ **Open** — current voice path uses the browser or operating system. A separate speech service has not been selected. |

## Rubric evidence mapping

| Official criterion | Product evidence planned | Requirements/tasks | Common mark-loss risk |
|---|---|---|---|
| Core workflow end to end — 30 | Independent judge can submit, inspect, edit, check and copy a live generated brief | FR-001–016, E2E release gate | Static mockup, decorative buttons, copy of stale state, unavailable link |
| Technical depth and reliability — 25 | Pydantic validation, evidence gate, deterministic composition, error states, tests, provider/privacy documentation | FR-007, FR-018–019, FR-024–025; backend and test milestones | Trusting raw model JSON, treating quote match as semantic proof, leaking secrets, no fallback |
| Progress against plan — 20 | Implemented Round 1 architecture and I1; honest account of I2/I3 and new P1 scope | R1 matrix and release notes | Silent commitment removal or claiming unimplemented features |
| Three improvements named — 15 | Show evidence linking; demonstrate ranked questions if shipped; state/demo conflict improvement status truthfully | I1–I3 | Cosmetic “improvements,” claiming future work is delivered |
| Usability so far — 10 | Clear input, original text visible, categories distinct, draft notice, accessible editing and copy, usable mobile layout | FR-001, FR-003, FR-005, FR-014–017, FR-025 | Unclear categories, hidden source, unclear loading/error, color-only statuses |

## Acceptance test index

| Test ID | Coverage | Requirement link |
|---|---|---|
| AT-01 | Empty/whitespace/oversize validation | FR-002 |
| AT-02 | Exact original preservation including Unicode | FR-003, FR-020 |
| AT-03 | Explicit requirements extracted; no invented scope | FR-004, FR-007 |
| AT-04 | Confirmed, Unclear, Missing displayed separately | FR-005–006 |
| AT-05 | Fake/malformed quote downgrades and logs; computed offsets | FR-007, FR-018 |
| AT-06 | Vague wording flagged without made-up threshold | FR-008 |
| AT-07 | Relevant missing fields and TBC behavior | FR-006, FR-010 |
| AT-08 | Deterministic brief and checklist use only supported scope | FR-010–011 |
| AT-09 | Client questions relevant; no confirmed facts re-asked | FR-012 |
| AT-10 | P1/P2/P3 ranking order and finding links, if shipped | FR-013 |
| AT-11 | Actual output and checklist can be edited/toggled | FR-014–015 |
| AT-12 | Clipboard contains edited version | FR-016 |
| AT-13 | Provider timeout, quota, invalid output and retry UX | FR-019 |
| AT-14 | Language source/output separation and source quote integrity | FR-020–023 |
| AT-15 | Transcript correction before analysis, if voice is shipped | FR-022 |
| AT-16 | Clean-browser end-to-end judge journey | All P0; CW |

## Change-control note

The official local PDFs do not mention multilingual/voice as Round 2 requirements. Those are newly agreed product scope changes from the conversation. The selection email is not locally available. Record language coverage and actual implementation only after provider verification and tests.
