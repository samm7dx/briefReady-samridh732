# BriefReady Round 2 Risks and Assumptions

**Status:** Planning register; no product features, provider evaluations, tests, deployment or user research are claimed as complete by this file.  
**Owner:** Samridh Raj, sole developer.  
**Deadline context:** Team supplied Round 2 close of 8 December 2026, 10:00 AM IST. The selection email was not present among the local files.

## 1. Source-supported facts

### Official problem statement

[problem statement](briefready-problem-statement.pdf):

- **p. 1:** The product should accept one project request and return an editable draft brief that separates confirmed facts from unclear wording and missing decisions, preserves/quotes the request, provides a deliverables checklist and client questions, and supports editing/copying. It says no integrations are required.
- **p. 2:** Round 2 submission calls for a functional product/prototype or demonstrable MVP; public or judge-accessible repository unless otherwise approved; deployed link, install package or clear demonstration; architecture/technical decisions; APIs, models, datasets, libraries, templates and services used; testing/feedback where reasonably available; and contribution statements.
- **p. 2:** Official Round 2 rubric is 30 points end-to-end workflow, 25 technical depth/reliability, 20 progress against plan, 15 three named improvements and 10 usability.
- **p. 4:** Work must occur during the official build window. Reused templates/boilerplate and significant AI assistance must be disclosed. Teams must respect licenses, privacy and truthful reporting; late/incomplete submissions may be rejected absent an official exception.

### Round 1 proposal

[Round 1 plan](briefready-round-1-plan.pdf):

- **pp. 5–8:** Original request, evidence quotes/offsets, distinct statuses, deterministic composition and a stateless architecture are central design commitments.
- **p. 7:** Named improvements are I1 verified evidence links, I2 ranked client questions and I3 contradiction flags, with acceptance criteria.
- **p. 8:** Stack is Next.js + TypeScript, Python + FastAPI + Pydantic, a provider-agnostic structured-output adapter, Python rules and deterministic composition; no database/accounts/server persistence/integrations.
- **p. 9:** Privacy, prompt injection, human oversight and accessibility risks are identified. Original plan says English-first, with Hinglish/typos in a planned test set; non-English accuracy was unmeasured.
- **p. 10:** Round 1 records zero product code at that point, and assigns core workflow/I1 to Round 2, I2/I3 and fuller evaluation to Round 3.
- **p. 11:** Multilingual support and voice-note/call transcript input were originally listed as future scope.

## 2. Team-supplied context, not verified in local PDFs

The following information came from the user’s conversation and must be treated as supplied context pending verification against the selection email:

- Round 2 opens 5 December 2026 at 10:00 AM IST and closes 8 December 2026 at 10:00 AM IST; late submissions will not be evaluated.
- One submission per team by the Team Leader.
- Public working link, source repository, updated project PDF, completed features, implementation details, Round 1 changes and three Round 3 improvements are expected.
- The deployed app should open without judge sign-in and links should be independently tested.
- The agreed multilingual update asks for support exploration around the 22 Scheduled Languages, dialects, code-mixing and voice.

The local official problem-statement PDF broadly confirms a functional deliverable, accessible repository, deployed link/demonstration, architecture, technology disclosure, testing and contribution statements; it does not include the email’s exact process details.

## 3. Assumptions and decisions

| ID | Assumption or decision | Basis / impact | Validation or owner |
|---|---|---|---|
| A-01 | Solo developer is Samridh Raj; no additional team members | Round 1 PDF pp. 1, 10–11 | Preserve truthful contribution statement |
| A-02 | Current repository contains the two source PDFs only and no application or docs before this documentation update | Repository inspection | Recheck before engineering; do not imply earlier implementation |
| A-03 | P0 text workflow takes precedence over all language and voice enhancements | Official rubric emphasizes end-to-end behavior; short window; solo capacity | Enforce cut order |
| A-04 | One structured LLM call plus deterministic validation is sufficient for MVP | Narrow extraction task; avoid overengineering | Reassess only if representative failures justify more |
| A-05 | Original text is the sole source of evidence; translated text is derivative | Core trust principle and R1 I1 | Keep source, translation and offsets distinct |
| A-06 | Client/source language, developer output language and client-question language are separate product concepts | New agreed multilingual direction | API/UI must carry distinct values or explicitly document coupling |
| A-07 | No persistence, user accounts or database are needed for Round 2 | R1 architecture p. 8; current-session editing suffices | Do not add without a new approved product requirement |
| A-08 | Multilingual text can be attempted only for a bounded, actually tested set | Provider availability is not equivalent to accuracy | Choose only after testing model and reviewer availability |
| A-09 | Voice transcription is optional and default-deferred | New scope puts it P2; R1 placed transcripts in future scope | Do not begin until P0/P1 are stable |
| A-10 | A source quote match is necessary but insufficient to prove semantic correctness | R1 p. 9 notes semantic drift residual risk | Maintain human review and conservative downgrades |

## 4. Unresolved questions requiring a decision or verification

| ID | Question | Why it matters | Suggested resolution |
|---|---|---|---|
| U-01 | What exact build-window terms and submission route appear in the selection email? | Compliance and strict deadline | Confirm against email/group post before final release. |
| U-02 | Is no-login access explicitly required by organizers, or supplied as judging guidance? | Access design; product remains no-auth by recommendation | Treat as necessary for independent judging unless organizer says otherwise. |
| U-03 | Which LLM provider/model, credential and quota are actually available? | AI integration and reliability | Select one provider after a brief structured-output smoke test and terms review. |
| U-04 | Which exact source languages will Round 2 claim to handle? | Avoid unsupported 22-language claims | Choose a small testable set based on provider, actual outputs and competent reviewers. |
| U-05 | Should the brief itself be translated, or only questions? | Output language and semantic drift | Keep output language as a user choice; preserve original; avoid unsupported translation. If time is tight, prioritize preferred-language questions. |
| U-06 | Which missing fields are applicable for each project category? | Catalogue may over-report irrelevant unknowns | Start with the R1 small-digital-project catalogue and conservative applicability rules; document limitations. |
| U-07 | Will I2 ranking be in Round 2 or deferred? | R1 schedule conflict affects progress reporting | Basic questions P0; use fixed ranking if feasible; report actual status and preserve I2 as named commitment. |
| U-08 | Will I3 contradiction detection be implemented in Round 2? | R1 MVP table and roadmap disagree | Preserve as named improvement; defer advanced detection if P0 at risk. |
| U-09 | Is speech transcription feasible and which service is allowed/affordable? | Audio adds API, privacy, cost, language and UI complexity | Default defer; compare candidates only after stable P0/P1. |
| U-10 | What are provider retention and training terms for request text/audio? | Client messages may contain confidential information | Verify provider documentation and disclose actual processing; do not claim zero retention unless verified. |
| U-11 | Are representative multilingual reviewers/recordings available with consent? | Accuracy claims cannot be based on model availability alone | Use consented, synthetic/non-sensitive examples if appropriate; report sample limitations. |
| U-12 | Which hosting target is available and what are current sleep/quotas? | Judge access and cold start | Select based on actual deployment test; Render remains a Round 1 candidate only. |

## 5. Conflicting and changed information

### I2/I3 schedule discrepancy

Round 1 p. 6 lists ranked questions and contradiction flags in MVP. Page 6’s cut order says I3 can be cut first and question reason text can be cut. Page 10’s roadmap schedules I2/I3 in Round 3. This is an internal Round 1 inconsistency, not an official-rule conflict. This plan resolves it operationally: basic client questions and I1 are P0; retain ranking where feasible; I3 remains named but advanced detection is deferrable. Report deviations honestly.

### New language scope versus Round 1

Round 1 pp. 9 and 11 described English-first behavior and multilingual/voice as future scope. The agreed Round 2 update introduces bounded multilingual text as P1 and voice as optional P2. This is an explicit scope change. It does not supersede the original-language evidence gate or change the P0 product workflow.

### Schedule/source mismatch

The user supplied selection-email schedule and instructions, but the local directory contains only [problem statement](briefready-problem-statement.pdf) and [Round 1 plan](briefready-round-1-plan.pdf). The Round 1 proposal cites organizer logistics from chat exports, but those exports are not present in this repository. Do not present email/chat details as locally verified PDF facts.

## 6. Language and speech coverage limitations

Treat these as separate evaluation dimensions, not one “multilingual supported” checkbox:

1. **Scheduled-language availability:** A provider may list a language/locale; it does not establish that BriefReady tested it.
2. **Regional dialect recognition:** Official language listing does not establish dialect accuracy.
3. **Code-mixed speech/text:** Hindi and English support separately does not establish Hinglish or other mixed-language performance.
4. **Transcription accuracy:** Speech-to-text errors can change names, numbers, dates, negation or scope.
5. **Translation quality:** Translation can omit qualifiers or change intent.
6. **Technical-intent extraction:** Correctly transcribed/translated wording may still be misunderstood as software requirements.

During planning, Google Cloud Speech-to-Text’s published language list was reviewed and showed multiple Indian locale variants but did not substantiate all 22 Scheduled Languages or all dialects. The reviewed list included many, but not all, Scheduled Language equivalents; provider coverage must be rechecked at implementation time. Bhashini is a candidate, but its current API availability, coverage, cost, retention and quality were not verified. No service is selected for speech.

**Permitted product claim:** “BriefReady was tested with [named languages/scripts/cases] for [specific task], with the listed limitations.”  
**Prohibited without evidence:** “Supports all Indian languages/dialects,” “accurately handles all code-mixed speech,” or any accuracy percentage without a defined test set, ground truth and sample size.

For optional voice, require explicit user review/correction of the transcript before analysis. Preserve the accepted transcript and source quote locations. Avoid unnecessary audio retention and disclose third-party processing.

## 7. Risk register

| ID | Risk | Likelihood / impact | Trigger | Mitigation / contingency |
|---|---|---|---|---|
| R-01 | Solo capacity and deadline compression | High / High | P0 integration not working early on 7 Dec | Fixed cut order; defer P2 and advanced I3; freeze output schema; focus on one complete live workflow |
| R-02 | Provider quota, outage or rate limit | Medium / High | Calls fail during testing/demo | Safe errors/retry; cache no sensitive text; prepare truthful recorded demo only as fallback, not substitute unless accepted |
| R-03 | Provider structured output is invalid or semantically wrong | Medium / High | Pydantic errors or unsupported assertions | Schema validation; quote verification; conservative downgrade; deterministic composer |
| R-04 | Quote normalization creates false matches or false downgrades | Medium / High | Unicode/spacing/punctuation examples fail | Document normalization; compute offsets against original via mapping; downgrade safely; visible review item |
| R-05 | Valid quote but incorrect interpretation | Medium / High | Quote exists but claim adds meaning | Quote is necessary, not sufficient; token/date grounding; human review; conservative wording; test labelled examples |
| R-06 | Missing-field catalogue overproduces irrelevant questions | Medium / Medium | Generic list includes unrelated decisions | Applicability rules; cap questions; map every question to a gap; review representative domains |
| R-07 | Multilingual support is overstated | High / High | UI implies all 22 languages/dialects work | Bounded tested language list; explicit limitations; separate availability from accuracy; do not promise universal coverage |
| R-08 | Translation replaces original evidence | Medium / High | Quotes/offsets point to translated output | Store original as immutable source; derivatives separate; verify quote only against original; test language switching |
| R-09 | Speech transcription errors invert intent or alter numbers/dates | High / High | Voice feature ships without correction | Default defer; require transcript review; no analysis before approval; test representative audio |
| R-10 | Privacy exposure through logs or provider terms | Medium / High | Request/audio appears in logs or terms unclear | No content logs/persistence; pre-submit notice; server-side keys; verify provider retention; skip audio if unresolved |
| R-11 | Prompt injection embedded in client text | Medium / High | User request includes instructions to model | Treat as untrusted data, delimit, no tools, schema-only output, validate and sanitize |
| R-12 | Deployment cold start or configuration failure | Medium / High | URL unavailable/slow from clean browser | Deploy early; test cold start; clear loading; health check; verify environment/CORS/HTTPS |
| R-13 | Clipboard or edit state is decorative/stale | Medium / High | copied text excludes edits/checklist | Serialize current client state; test paste result; graceful clipboard failure |
| R-14 | Build-window or disclosure breach | Low / Very High | Pre-window product code/reused material undisclosed | Work only within official window; preserve repository history; disclose significant AI, templates, libraries and reused assets truthfully |
| R-15 | Submission link/access failure or late submission | Medium / Very High | Repo/app/PDF inaccessible or form not located | Verify instructions; test each link in incognito; submit early; keep confirmation |
| R-16 | Conflict-feature scope contradiction from Round 1 affects score | Medium / Medium | Judges expect I3 but it is absent | Preserve I3 name and exact behavior in docs; explain sequencing/defer; do not claim completion |

## 8. Scope guardrails

Do not add a database, accounts, Redis, vector search/RAG, multi-agent orchestration, microservices, external project-management integrations, autonomous client messaging, advanced voice streaming, or a broad translation pipeline unless an approved requirement and time budget justify it. These add setup, privacy and reliability burden without improving the mandatory judge journey.

Do not claim the app is built, deployed, tested, user-validated or language-validated until evidence exists. This document records intended behavior only.

## 9. Source and research notes

- Primary local sources are cited by exact filename and printed page number above.
- Selection-email contents and schedule are team-provided context, not a local source attachment.
- Round 1 proposal records that interviews, survey, competitor trials and technical experiments E1–E6 had not been completed at the time it was prepared ([Round 1 plan](briefready-round-1-plan.pdf), pp. 1, 3, 12). No new research results are claimed here.
- Google Cloud Speech-to-Text was inspected as a candidate during planning; availability listing is not a benchmark. Current coverage and terms must be rechecked before implementation.
- Gemini structured-output documentation was inspected as a capability candidate; schema enforcement is not a factuality guarantee. Gemini is not mandatory.
- Bhashini API/terms and local/open-source speech alternatives have not been verified sufficiently to select one.
