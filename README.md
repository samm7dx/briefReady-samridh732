# BriefReady | Round 3: The Finish

**CodeCrafters India 2026** · **Team `samridh732`** · **Solo submission**

Freelancers and small software teams often start with client messages that leave scope, workflow rules, and acceptance criteria open. BriefReady turns one request into two handoff views. The **Client Brief** explains decisions and open questions in plain language. The **Developer Brief** adds editable requirements, source evidence, a deliverables checklist, and prioritized questions. Each view can be copied or printed separately.

[Render demo](https://briefready-samridh732.onrender.com/) · [Health endpoint](https://briefready-samridh732.onrender.com/health) · [Round 2 submission](docs/hackathon/briefready-round-2-the-build.pdf) · [How to run locally](#run-locally)

The Round 3 workflows below were verified locally with the mock provider. The public Render app loaded and flagged a reservation conflict, but showed the earlier single-brief interface when checked. Render is configured for manual deployment. Use the local setup to reproduce the checks against this repository revision.

## System architecture

![BriefReady architecture showing the browser intake, the FastAPI verification pipeline, and the two brief outputs](docs/assets/briefready-round-3-architecture.svg)

| Layer | Responsibility | Implementation |
|---|---|---|
| Browser workspace | Collects guided answers or pasted text, presents the Project Notebook, and owns brief edits and the open-tab revision comparison. | [BriefWorkspace](frontend/src/components/BriefWorkspace.tsx), [WebsiteIntake](frontend/src/components/WebsiteIntake.tsx), [discovery rules](frontend/src/lib/discovery.ts) |
| API and deployment | Serves the static Next.js export and FastAPI on one HTTPS origin in Docker. Pydantic validates the request and response. | [Dockerfile](Dockerfile), [Render configuration](render.yaml), [API contract](docs/API_CONTRACT.md) |
| Extraction | Produces candidate findings through a deterministic mock provider or the optional Gemini adapter. Gemini uses the Google Gen AI SDK and a structured response schema. | [Mock provider](backend/app/providers/mock.py), [Gemini provider](backend/app/providers/gemini.py) |
| Evidence and rules | Verifies quotes against the original text, computes Unicode code-point offsets, and checks scoped conflicts and category-specific decisions. | [Analysis pipeline](backend/app/services/pipeline.py), [evidence verifier](backend/app/services/evidence.py), [category rules](backend/app/services/brief_details.py) |
| Brief composition | Assembles findings, editable fields, deliverables, review items, and up to seven ranked questions. The browser renders both handoff views. | [Composer](backend/app/services/composer.py), [brief export](frontend/src/lib/clipboard.ts) |

The application uses browser memory for interview state, local edits, and revision comparisons. The backend handles each generation request independently. Voice input is optional and produces editable text through browser or device dictation. In Gemini mode the server sends request text to the configured model provider. [Architecture notes](docs/SYSTEM_ARCHITECTURE.md) · [Deployment guide](docs/DEPLOYMENT.md)

## End-to-end workflow

1. **Capture the request.** Start with **Guided intake** or **Paste request**. Guided intake asks about the client’s role, project category, and goal before offering feature choices. Paste mode accepts an existing client message.
2. **Narrow the scope.** Selected features unlock relevant decisions. For example, event registration opens the capacity question. Choosing a waitlist then opens the question about how freed-up seats are offered. The **Project Notebook** records answered, unclear, unconfirmed, and missing items.
3. **Review and submit.** Open **Review answers**, run **Check for gaps** if needed, then confirm the recorded answers and select **Generate briefs**. The guided route sends a readable transcript and optional structured answer IDs. Paste mode uses **Generate Brief** and sends the pasted text.
4. **Validate and analyze.** The same generation endpoint handles both routes. It validates transcript consistency and any rule selections, extracts candidates, and checks source quotes before composing the brief. Deterministic rules identify applicable gaps and supported contradictions.
5. **Resolve and revise.** Review source quotes, choose a rule when two statements conflict, or add a clarification and regenerate. For a revised request, **Compare revisions** shows changed or removed evidence. An affected reservation test can return to review.
6. **Hand off the result.** Share the **Client Brief** for agreement on scope and open decisions. Use the **Developer Brief** to inspect field statuses, source evidence, deliverables, and question priorities. Each view has its own copy and print output.

## The three delivered Round 3 improvements

The commitments and original judging examples are recorded on page 7 of the [Round 2 submission](docs/hackathon/briefready-round-2-the-build.pdf).

### 01 · Track evidence across revisions

- **Delivered** — Compare consecutive successful analyses in the same browser tab. The comparison flags supported wording that changed or disappeared and shows both versions of the source.
- **Implementation** — Guided answers are matched by stable question ID. For pasted requests, the comparison checks whether previously supporting quotes disappeared or occur fewer times. Checklist checks and local edits carry forward where their underlying evidence still matches.
- **Judge walkthrough** — Start an **Online store** intake for thrifted jackets. Select **Bookings**, choose **Hold before paying**, set **30 minutes**, and choose **Show it as reserved**. Approve the proposed reservation test and generate revision A. Return to discovery, set **15 minutes**, and generate revision B without reapproving the test.
- **Pass condition** — **Compare revisions** shows the 30-to-15-minute change, marks the reservation acceptance check **Needs review**, and preserves unrelated scope and supported checks. Reapproving the revised test records the new approval.
- **Code and tests** — [Revision comparison logic](frontend/src/lib/revisions.ts) · [Comparison UI](frontend/src/components/RevisionComparison.tsx) · [Revision tests](frontend/src/__tests__/revisions.test.ts) · [Workspace tests](frontend/src/__tests__/BriefWorkspace.test.tsx)

### 02 · Rank follow-ups by decision dependencies

- **Delivered** — Guided discovery handles service booking and custom request approval. It keeps **Next workflow decisions** focused on unanswered questions that apply to the current rules.
- **Implementation** — The interview evaluates prerequisites before showing dependent questions. Staff approval needs an approver before asking what happens after a decline. Automatic confirmation asks about eligible slots. Custom approval branches between one reviewer, two sequential reviewers, and automatic approval by rule. Switching branches drops stale dependent answers from the transcript.
- **Judge walkthrough** — Choose **Bookings**, **Appointment or service**, and **Staff approval**. Enter an approver and review the next decisions. Go back and switch to **Automatic confirmation**. For the custom path, choose **Custom application**, select **Review and approve**, then choose **Two sequential approvers**.
- **Pass condition** — Changing to automatic confirmation exposes eligible-slot rules and removes staff-only questions and answers. In the two-reviewer path, the second reviewer appears after the first reviewer is recorded.
- **Code and tests** — [Dependency rules](frontend/src/lib/discovery.ts) · [Decision shortlist and gap review](frontend/src/components/WebsiteIntake.tsx) · [Guided interview tests](frontend/src/__tests__/WebsiteIntake.test.tsx) · [Question ranking tests](backend/tests/test_brief_details.py)

### 03 · Resolve workflow contradictions

- **Delivered** — BriefReady detects supported conflicts in reservation timing, payment channels, and role-based access for requests or bookings. **Review workflow rules** shows both original statements and asks the client which one applies.
- **Implementation** — The server matches rule pairs and checks the selected quote and offsets against the submitted source. The rule stays **Unclear** while the choice is open. On confirmation, the brief records the selected rule with its source quote and preserves the original request. Scoped, negated, and superseded examples are covered by regression tests.
- **Judge walkthrough** — In **Paste request**, enter: “Build an online store. Hold before payment; only reserve after payment.” Generate the brief. In **Review workflow rules**, choose **only reserve after payment** and confirm it. Switch to **Developer Brief** to inspect the result and evidence.
- **Pass condition** — The review displays both statements before confirmation. The resulting brief records the chosen rule with the matching quote.
- **Code and tests** — [Conflict rules and validation](backend/app/services/workflow_conflicts.py) · [Conflict review UI](frontend/src/components/WorkflowConflictReview.tsx) · [Backend conflict tests](backend/tests/test_workflow_conflicts.py) · [Workspace tests](frontend/src/__tests__/BriefWorkspace.test.tsx)

The release also adds the fax-style intake and output, five website categories, and separate Client and Developer exports.

## Verification

| Check | Result |
|---|---|
| Backend | **79 tests passed**, including evidence offsets, question ranking, and conflict resolution. |
| Frontend | **37 tests passed**, including revision review, branch changes, notebook expansion, and the two brief exports. |
| Build | Type checking, lint, and the production static export passed. |
| Local browser | The guided event waitlist path generated both brief views against the local mock API. |

## Privacy, accessibility, and limitations

- **Privacy and security** — Interview state and revisions stay in the open tab. The API validates transcript consistency and rule selections, and Gemini credentials stay on the server. Voice audio is handled by the browser or device speech service.
- **Accessibility** — The notebook uses a keyboard-operable disclosure. Form controls have labels, analysis status is announced, and typing or pasting is available alongside voice.
- **Responsible design** — The draft shows gaps as open decisions, marks user edits for review, and keeps the original source available for verification.
- **Known limits** — Revision history ends when the tab closes or reloads. Conflict coverage is limited to supported rule patterns. Hosted Gemini and physical microphone transcription are outside the Round 3 verification reported here.

**Next steps** — Trial the two briefs with clients and freelancers, use their feedback to improve question relevance and accessibility, then evaluate a consent-based way to save or export revision history.

## Run locally

Install Python 3.11+ and Node.js 22. From the repository root, run:

```powershell
python -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm --prefix frontend ci
```

Start the API and frontend in two terminals using the [development guide](docs/DEVELOPMENT.md#start-the-app), then open [http://127.0.0.1:3000](http://127.0.0.1:3000). Mock mode runs without a model API key. The guide also lists the test commands and the optional Gemini setup.

## Team and contribution

| Team | Participant | Role and contribution |
|---|---|---|
| `samridh732` | Samridh Raj ([`samm7dx`](https://github.com/samm7dx)) | Team leader and sole participant. Defined the product and Round 3 acceptance criteria and led the frontend, backend, verification, deployment setup, and submission documentation. |

**Tools and reuse** — Round 3 builds on the team’s Round 2 code. OpenAI Codex assisted with implementation, tests, and documentation. The application uses Next.js, React, Tailwind CSS, FastAPI, Pydantic, and optional Google Gemini, with synthetic scenarios for automated tests. [Round 1 team record](docs/hackathon/briefready-round-1-plan.pdf) · [Official challenge](docs/hackathon/briefready-problem-statement.pdf)
