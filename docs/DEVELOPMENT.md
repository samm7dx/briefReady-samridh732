# Development Scripts

Run BriefReady locally with Python 3.11+ and Node.js. Start in the repository root. For a first run, use the mock launcher and open `http://localhost:3000`.

## Prerequisites

1. **Backend dependencies installed**:
   ```powershell
   python -m venv backend/.venv
   .\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
   ```

2. **Frontend dependencies installed**:
   ```powershell
   npm --prefix frontend ci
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
| `-FrontendPort` | `3000` | Displayed in launcher output. Use the manual commands below to bind a different frontend port. |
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

## Manual commands with custom ports

Run these in two PowerShell terminals from the repository root. This example uses the mock provider. For Gemini, set `BRIEFREADY_PROVIDER` to `gemini` and configure `backend/.env` as described above.

Backend:

```powershell
Set-Location backend
$env:BRIEFREADY_PROVIDER = "mock"
$env:BRIEFREADY_CORS_ORIGINS = "http://127.0.0.1:3051"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8051
```

Frontend:

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:8051"
npm run dev -- --hostname 127.0.0.1 --port 3051
```

Open `http://127.0.0.1:3051/`. The browser URL must match the API CORS origin exactly.

## Smoke check

These commands use the default API port. Substitute `http://127.0.0.1:8051` when using the manual setup.

```powershell
Invoke-RestMethod http://localhost:8000/health
$body = @{ request_text = 'Build a modern website quickly.' } | ConvertTo-Json
Invoke-RestMethod http://localhost:8000/api/v1/briefs/generate -Method Post -ContentType 'application/json' -Body $body
```

## Common Issues

| Issue | Fix |
|---|---|
| `python.exe not recognized` | Run from `briefReady-samridh732\backend` or use full path |
| Port in use | Check the listening process or use the custom-port commands above. |
| `GEMINI_API_KEY not found` | Add the key to the ignored `backend/.env` file |
| Model not found | Check `GEMINI_MODEL` against the models available to your Gemini project. |
| `429 RATE_LIMITED` | Respect `Retry-After` when provided and check the project's quota in AI Studio |
| `503 PROVIDER_UNAVAILABLE` | Check the Gemini key, model access, and service availability |

---

## Test commands

Run from the repository root.

```powershell
Push-Location backend
.\.venv\Scripts\python.exe -m pytest -q
Pop-Location

Push-Location frontend
npm test -- --maxWorkers=1
npx tsc --noEmit --incremental false
npx eslint src
npm run build
Pop-Location
```
