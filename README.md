# BriefReady

**[Open the live Render app](https://briefready-samridh732.onrender.com)** · **[Read the Round 2 submission PDF](docs/hackathon/briefready-round-2-the-build.pdf)**

BriefReady turns a rough client request into an editable developer brief. Clients can paste an existing message or answer guided questions. Developers see what the client stated, what needs clarification, and which original words support each finding.

## Live Round 2 demo

No account is required. The public demo uses deterministic mock analysis. The [health endpoint](https://briefready-samridh732.onrender.com/health) reports the active provider. The first visit after inactivity can take about a minute on the free plan. [Render Free plan limits](https://render.com/docs/free)

To try the core flow, open **Paste a message**, enter “Build a modern website quickly,” and select **Generate Brief**. Review the quoted evidence, then edit and copy the draft.

## Deploy your own copy

Deploy BriefReady as one free Render service. The interview and API share a public HTTPS URL. The default mock provider can generate demo briefs without an API key.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fsamm7dx%2FbriefReady-samridh732)

See the [deployment guide](docs/DEPLOYMENT.md) for setup, an incognito smoke check, and optional Gemini configuration.

## Run locally on Windows

From the repository root, with Python 3.11+ and Node.js installed:

```powershell
python -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm --prefix frontend ci
```

Start the API and frontend in two terminals using the [development guide](docs/DEVELOPMENT.md). Mock mode uses deterministic examples without an API key.

## Try the guided demo

1. Choose **Online store** and enter “Customers should browse thrifted jackets and reserve one.”
2. Select **Browse catalogue** and **Bookings**. Choose **Hold before paying**, **30 minutes**, and **Show it as reserved**.
3. Review the proposed test. It checks that a second shopper sees the item as reserved and that the item becomes available again after 30 minutes without purchase. Approve it or supply your own test. Changing a reservation rule clears its test approval.
4. Open **Review answers** to revisit anything open or run **Check for gaps**. Confirm the recorded decisions and create the brief. Open a confirmed finding and select its quote to inspect the underlying source. Edit or copy the draft when it is ready to share.

The notebook separates recorded answers from unfinished decisions. The final brief preserves the Round 2 **Confirmed**, **Unclear**, and **Missing** categories, with a prioritized follow-up list and a deliverables checklist. **Confirmed** refers to evidence in the request. A test becomes an approved client decision only when the client accepts it.

## How it works

Next.js runs the interview and keeps temporary answers in browser memory. FastAPI validates the submitted transcript and its optional stable question IDs. The mock or Gemini provider proposes findings, and backend rules verify exact source quotes, compute Unicode offsets, flag supported contradictions, and compose the draft. Paste-only requests use the same API without guided metadata.

Initial suggestions and question branches use project categories, keywords, and recorded choices. Retail reservations have the deepest coverage for test approval. Browser speech recognition depends on the browser, microphone permissions, and language. If the browser speech service is unreachable, choose **Use device dictation** or **Focus answer for dictation**, then press **Win + H** on Windows. You can also type or paste your answer. Speech audio may be handled by the browser or operating system's speech service.

## Verification and project documents

| Path | What you'll find |
|---|---|
| [frontend/](frontend/) | Next.js interview, notebook, and brief review |
| [backend/](backend/) | FastAPI endpoints, analysis providers, and source evidence checks |
| [docs/](docs/) | Setup, API contract, technical plan, and development log |
| [docs/hackathon/](docs/hackathon/) | Official challenge, Round 1 proposal, and final Round 2 submission |

- [Development log](docs/DEVELOPMENT_LOG.md) records local verification and known limitations. The public Render homepage, health endpoint, and mock generation API have been verified. The guided walkthrough was exercised locally. Hosted Gemini generation and physical microphone transcription remain unverified.
- [API contract](docs/API_CONTRACT.md) covers generation, guided answers, evidence, and errors.
- [Technical plan](docs/TECHNICAL_PLAN.md) describes the implemented reservation workflow and remaining engineering work.
- [Round 2 traceability](docs/hackathon/ROUND2_REQUIREMENTS_TRACEABILITY.md) maps the app to the hackathon requirements. The original [problem statement](docs/hackathon/briefready-problem-statement.pdf) and [Round 1 plan](docs/hackathon/briefready-round-1-plan.pdf) are stored beside it.
- [Round 2 PDF plan](docs/hackathon/ROUND2_EXECUTION_PLAN.md#8-round-2-build-pdf) records the submission requirements, evidence to capture, and three proposed Round 3 commitments.
