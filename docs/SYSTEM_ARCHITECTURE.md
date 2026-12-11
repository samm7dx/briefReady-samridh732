# BriefReady system architecture

This document describes the public Round 2 deployment and the local development setup. The [Round 2 submission PDF](hackathon/briefready-round-2-the-build.pdf) includes the illustrated system and workflow diagrams.

## System overview

The public Render service runs one Docker container. A multi-stage build exports the Next.js workspace as static assets. FastAPI serves those files and the generation API on the same HTTPS origin. It uses the configured provider to extract candidate findings, then verifies and composes the evidence-linked brief. Interview state and edits live in React memory for the open page. Local development runs the frontend and API on separate ports.

```mermaid
flowchart LR
    Client["Client or developer"] --> Workspace["React workspace in browser"]
    Speech["Browser or OS speech service"] -->|Editable text| Workspace
    subgraph Render["Render · one Docker container"]
        Static["Static Next.js export served by FastAPI"]
        API["FastAPI and Pydantic"]
        Mock["Deterministic mock provider"]
        Evidence["Verify quotes and compute offsets"]
        Guided["Read structured answers and applicable gaps"]
        Rules["Apply ambiguity, conflict, and missing-decision rules"]
        Composer["Compose and validate response"]
        API -->|Public demo| Mock
        Mock --> Evidence
        API -->|"Validated guided metadata and original text"| Guided
        Evidence --> Rules
        Guided --> Rules
        Rules --> Composer
    end
    Static -->|Same-origin HTTPS assets| Workspace
    Workspace -->|"POST /api/v1/briefs/generate"| API
    API -.->|Optional server configuration| Gemini["Google Gemini API"]
    Gemini -.-> Evidence
    Composer -->|"Brief, findings, evidence, checklist, questions"| Workspace
    Workspace --> Clipboard["Local clipboard"]
```

The diagram shows logical data dependencies. In the current pipeline, provider extraction completes before guided findings are assembled. A provider failure therefore stops generation for both pasted and guided requests.

## Components and ownership

| Layer | Responsibility | Code |
|---|---|---|
| Web workspace | Owns input, brief generation, original source display, local edits, and copy actions | [BriefWorkspace](../frontend/src/components/BriefWorkspace.tsx), [API client](../frontend/src/lib/api.ts), [clipboard](../frontend/src/lib/clipboard.ts) |
| Guided discovery | Chooses follow-up questions using rules and earlier decisions. Tracks question IDs, notebook statuses, and the journey preview. Builds an optional reservation acceptance test and clears its approval when a contributing rule changes. | [WebsiteIntake](../frontend/src/components/WebsiteIntake.tsx), [discovery rules](../frontend/src/lib/discovery.ts), [JourneyPreview](../frontend/src/components/JourneyPreview.tsx) |
| Voice | Uses browser recognition for short dictation, displays interim words, and lets users review the transcript. Device dictation can enter text directly in the answer field. | [VoiceInput](../frontend/src/components/VoiceInput.tsx) |
| API boundary | Selects the provider, applies CORS and size checks, validates input, and returns consistent errors. `GET /health` reports mode and versions. | [FastAPI app](../backend/app/main.py), [generation route](../backend/app/api/routes/briefs.py), [request and response schemas](../backend/app/schemas/brief.py), [health route](../backend/app/api/routes/health.py) |
| Extraction | Receives delimited original text and language tags. The mock runs locally. Gemini receives a schema-constrained extraction prompt through the server-side `google-genai` SDK. Guided metadata stays in FastAPI. | [Provider interface](../backend/app/providers/base.py), [Mock provider](../backend/app/providers/mock.py), [Gemini adapter](../backend/app/providers/gemini.py) |
| Verification and composition | Preserves the source, verifies candidate evidence, reads guided answers, applies scoped rules, and builds the draft and prioritized questions. | [Pipeline](../backend/app/services/pipeline.py), [evidence](../backend/app/services/evidence.py), [guided answers](../backend/app/services/guided.py), [rules](../backend/app/services/rules_engine.py), [composer](../backend/app/services/composer.py) |

## Request lifecycle

1. **Collect input.** A user pastes a request or completes guided questions. The guided route sends a human-readable transcript plus optional `guided_answers` v1 containing unique question IDs and the recorded text. The server reconstructs the transcript and rejects a mismatch. It accepts a clarification appended to that transcript. The pasted route sends the text on its own. Both routes use the same generation endpoint.
2. **Extract candidates.** FastAPI preserves the exact input and calls the configured provider with delimited text and language tags. Gemini returns structured JSON containing candidate findings and verbatim quotes. The server validates that response and computes the offsets itself.
3. **Apply the evidence checks.** The verifier drops findings without matching source quotes. Unsupported numeric claims and findings with incomplete evidence can be downgraded to Unclear. Repeated quotes use the first exact match and produce a review entry. Known guided decisions contribute evidence at positions computed from the transcript. Backend rules detect supported ambiguity and conflicts and derive applicable gaps.
4. **Compose the response.** FastAPI returns the original source, classified findings, an editable draft, checklist items, review entries, and up to seven prioritized questions. The browser converts Unicode code-point offsets to UTF-16 positions for highlighting. `Check for gaps` uses this endpoint and brings up at most three new questions per review pass.
5. **Review and hand off.** Users can edit the brief, check deliverables, and copy the result. Edits change browser state. Editing a confirmed finding moves it to Unclear and marks it as user-edited. The original request remains the source for evidence.

## Data and trust boundaries

| Data | Location and purpose |
|---|---|
| Audio | Handled by the browser or operating system speech service. BriefReady's API receives text. |
| Original request and guided answer IDs | Sent to FastAPI. The request text is forwarded to the external Gemini endpoint in Gemini mode. |
| Findings and evidence | Each source-backed finding carries the quote and its start/end code-point offsets. Missing findings are derived from applicable decision fields or rules. |
| Client acceptance and output edits | A selected reservation test can become part of the source transcript. Other workspace edits and checklist state live in browser memory. The project currently has no database, sign-in, or durable approval history. |
| Provider credentials | `GEMINI_API_KEY` and `GEMINI_MODEL` are backend settings. The frontend only needs `NEXT_PUBLIC_API_BASE_URL`. |

An exact quote proves the wording appears in the source. Semantic checks are bounded, so a human still reviews whether each claim follows from that wording. The backend's built-in conflict cases include multiple concrete dates and single-page versus multi-page scope.

## Runtime and verification

- **Public runtime.** FastAPI serves the exported UI and API on the Render HTTPS origin. The deployed demo reports `mock` and runs without a model key. Gemini requires a configured model and server-side credentials. [Live demo](https://briefready-samridh732.onrender.com) · [Deployment guide](DEPLOYMENT.md)
- **Local runtime.** Next.js and Uvicorn run on ports `3000` and `8000` in the development setup. The browser's exact origin must appear in `BRIEFREADY_CORS_ORIGINS`. [Development guide](DEVELOPMENT.md)
- **Limits and failure behavior.** Source text is limited to 12,000 Unicode code points and 48 KiB. An early middleware check also caps declared HTTP body length, which matters for requests that include a transcript plus guided metadata. The browser waits up to 35 seconds. The backend allows up to 30 seconds per provider attempt and retries a provider timeout once, so the browser can time out before the retry completes. Provider errors surface as structured responses. [API contract](API_CONTRACT.md)
- **Verification scope.** Public HTTP checks cover the mock provider and synthetic generation requests. The guided walkthrough was exercised locally, and the test suite covers contract, evidence, edit/copy, and simulated voice behavior. Hosted Gemini generation and physical microphone behavior were outside the public checks. [Development log](DEVELOPMENT_LOG.md)
