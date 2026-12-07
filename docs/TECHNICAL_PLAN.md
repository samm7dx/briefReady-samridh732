# BriefReady technical plan

**Status:** Proposed implementation plan following the guided intake and brief review. The existing application and Round 2 traceability matrix remain the baseline for judging delivered work.

The first implementation covers retail reservations. The client selects when a hold starts and what other shoppers see, then reviews a proposed acceptance check. Changing a rule clears the earlier test approval. The guided request carries stable question IDs, and the backend validates those answers against the transcript before it builds evidence. The local browser verification used the mock provider.

## What needs to change

The jacket demo exposed the main design problem. The interview knows the client picked catalogue browsing and supplied a budget. The backend receives a text transcript and has to rediscover those decisions. Today, `discovery.ts` chooses branches and assigns some statuses, `guided.py` recognizes selected English question headings, and the brief pipeline classifies findings again. A wording edit can change what the backend recognizes. The latest regression fixes the pasted example, but the next unusual workflow can expose another gap.

Two related problems remain. The interview uses positional navigation and clears groups of answers when context changes. It has no explicit dependency between a decision and the questions that depend on it. Also, gap review invokes full brief generation. Clicking through review twice can call the provider twice for the same source, even though the built-in choices and exact evidence are already available. The local preview exercises the mock provider. Live Gemini performance, transcription on the target device, and clean-browser deployment are separate verification tasks.

## Target architecture

Use one structured set of client decisions for interview navigation, the notebook, the journey preview, and the developer brief. Keep Next.js and FastAPI. The browser owns the temporary interview state. FastAPI validates it and remains authoritative for evidence and final classifications. The paste-only generation path continues to accept plain text under the existing API contract.

| Layer | Responsibility | Example |
|---|---|---|
| Interview state | Keep stable question and option IDs, original answers, source references, and explicit dependencies. Preserve a client's decision when UI wording changes. | `budget_amount = 10000` and `budget_currency` is unanswered. |
| Question selection | Ask the next open decision that affects scope. Run generic rules first, then use the project profile and selected capabilities for domain questions. | The client selects reservations for one-off jackets. Ask how long to hold an item. |
| Gap review | Show why a decision is open and which answer it came from. Keep current results tied to the answer revision so an edit invalidates only the relevant analysis. | Ask for the currency on 10,000. Leave the amount visible. |
| Developer handoff | Render supported requirements with their sources, key workflow rules, acceptance checks, and separately labeled open decisions. | Show what shoppers can browse, how reservation works once agreed, and the test the client will use to approve it. |

A guided answer should carry a stable `question_id`, chosen option IDs, optional original text, and an explicit state such as `answered` or `deferred`. Applicability comes from dependency rules. “Missing” means an applicable decision has no answer. “Unclear” means the client answered but the answer is incomplete, ambiguous, or conflicts with another answer. Suggestions stay outside confirmed scope until the client adopts them. The backend should preserve the exact submitted transcript and generate or verify its evidence spans. A client-supplied classification or offset has no authority.

For example, “Reserve an item” creates questions about hold duration, release on expiry, and whether a deposit is needed. Changing from reservation to enquiries removes those dependencies from the current brief while preserving unrelated answers about content, currency, and launch timing. A developer-facing draft can include a proposed test, such as “a second shopper sees that the item is reserved,” with an explicit review label until the client confirms the rule.

## Implementation order

1. **Stabilize the guided answer contract.** Add a separate, versioned guided payload alongside the existing paste-only contract. Validate IDs, option membership, answer bounds, dependency applicability, and transcript references in FastAPI. Migrate the jacket and service-booking paths first. Keep the old transcript parser for legacy input. Gate this on unchanged original-text highlighting and equivalent output after renaming a prompt.
2. **Use one question queue.** Route by question ID. Use dependency rules to keep unrelated answers when a client changes an earlier choice. Keep the short default path and the deeper custom path. Review should surface up to three relevant questions per pass, with remaining items visible in the notebook. Gate this on generic website, service booking, retail reservation, and custom approval walkthroughs.
3. **Compose the handoff from decisions.** Build a compact first-release scope, a workflow with alternate outcomes, ownership, and concrete acceptance checks. Quote the supporting answers. Show missing amounts, units, currencies, or dates as precise gaps. Reuse analysis only while it matches the current answer revision. Gemini can propose interpretations of free text and extra questions. Backend validation remains responsible for evidence, conflicts, and what counts as confirmed.
4. **Prove the release.** Run the same fixture set against mock and the configured live provider, on an authorized tier. Record results by mode. Verify a fresh browser can complete generation, evidence highlighting, editing, and copy on the actual demo URL. Verify voice on the target device separately. Use typed input for the core demo if live speech does not pass.

## Acceptance checks

| Fixture | What must happen |
|---|---|
| Jacket store with a bare budget of `10000` | Keep the amount and ask for currency only. Populated scope and content ownership stay out of missing decisions. |
| Jacket rental or reservation changed to enquiry only | Remove hold, release, and deposit from the active brief. Preserve catalogue, budget, and content. |
| Appointment booking with deposits declined | Ask who can book and how availability works. Skip gateway and refund questions that depend on online payments. |
| Custom maintenance workflow | Capture request, reviewer, status, exceptions, and a concrete acceptance check. Ask about integrations only when needed. |
| Conflicting deadlines and an unsupported model quote | Preserve both deadline quotes, keep the conflict out of confirmed scope, and reject the unsupported quote as evidence. |
| Change wording or order of a known intake question | Existing answers still resolve by stable ID and retain exact source spans. |

For each case, record the number of questions shown, repeat questions about already answered decisions, confirmed claims without supporting evidence, and whether the expected open decisions appear. The release gate is zero unsupported confirmed claims and zero repeated questions about resolved decisions in this fixture set. This is a test target, not an accuracy estimate for arbitrary projects.
