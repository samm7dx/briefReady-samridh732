# Development Scripts

Quick-start scripts for running BriefReady locally.

## Prerequisites

1. **Backend dependencies installed**:
   ```powershell
   cd backend
   python -m venv .venv
   .venv\Scripts\pip install -r requirements.txt
   ```

2. **Frontend dependencies installed**:
   ```powershell
   cd frontend
   npm install
   ```

3. **Gemini API key** (for `run-gemini.ps1` / `run-gemini.bat`):
   - Use a key from a [Google AI Studio Free Tier project](https://aistudio.google.com/projects). Google lists standard text input and output for this model as free on that tier. [Gemini API pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)
   - Add to `backend/.env`:
     ```env
     BRIEFREADY_PROVIDER=gemini
     GEMINI_API_KEY=your-key-here
     GEMINI_MODEL=gemini-3.5-flash-lite
     BRIEFREADY_CORS_ORIGINS=http://localhost:3000
     BRIEFREADY_ENV=development
     ```

---

## Scripts

### `run-gemini.ps1` (PowerShell — Recommended)

Full-featured launcher with health checks, colored output, and clean shutdown.

```powershell
# Uses GEMINI_API_KEY from backend/.env
.\run-gemini.ps1

# Custom backend port
.\run-gemini.ps1 -Port 8080
```

**Parameters:**
| Parameter | Default | Description |
|---|---|---|
| `-ApiKey` | (from .env) | Gemini API key |
| `-Model` | `gemini-3.5-flash-lite` | Model identifier |
| `-Port` | `8000` | Backend port |
| `-FrontendPort` | `3000` | Frontend port |
| `-CorsOrigins` | `http://localhost:3000` | CORS allowlist |

---

### `run-mock.ps1` (PowerShell — No API Key)

Runs with the deterministic `MockStructuredBriefProvider`. No network calls, no API key needed.

```powershell
.\run-mock.ps1
```

Useful for:
- Offline development
- CI/CD pipelines
- Testing all 11 mock scenarios (explicit, ambiguous, missing, contradictory, etc.)

---

### `run-gemini.bat` (Batch File)

Minimal Windows batch alternative. Less features, no health check polling.

```bat
REM Uses backend\.env
run-gemini.bat
```

---

## Manual Commands (If Scripts Fail)

### Backend (Terminal 1)
```powershell
cd backend
$env:BRIEFREADY_PROVIDER="gemini"
$env:BRIEFREADY_CORS_ORIGINS="http://localhost:3000"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

### Frontend (Terminal 2)
```powershell
cd frontend
$env:NEXT_PUBLIC_API_BASE_URL="http://localhost:8000"
npm run dev
```

---

## Verification

| Check | Command |
|---|---|
| Backend health | `curl http://localhost:8000/health` |
| Generate brief | `curl -X POST http://localhost:8000/api/v1/briefs/generate -H "Content-Type: application/json" -d "{\"request_text\":\"Build a modern website quickly.\",\"client_language\":\"en\",\"output_language\":\"en\",\"question_language\":\"en\"}"` |
| Frontend | Open `http://localhost:3000` |

---

## Common Issues

| Issue | Fix |
|---|---|
| `python.exe not recognized` | Run from `briefReady-samridh732\backend` or use full path |
| `Port 8000 in use` | `netstat -ano \| findstr :8000` then `taskkill /PID <pid> /F` |
| `GEMINI_API_KEY not found` | Add the key to the ignored `backend/.env` file |
| `Model not found` | Use `gemini-3.5-flash-lite` (verified free-tier model) |
| `429 RATE_LIMITED` | Respect `Retry-After` when provided and check the project's quota in AI Studio |
| `503 PROVIDER_UNAVAILABLE` | Check the Gemini key, model access, and service availability |

---

## Test Commands

```powershell
# Backend tests (all providers)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend tests
cd frontend
npm run test
npm run typecheck
npm run lint
npm run build
```
