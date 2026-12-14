# Local development

Run BriefReady locally with Python 3.11+ and Node.js. Install dependencies from the repository root.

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

3. **Gemini API key** for optional Gemini mode:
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

## Start the app

Run these in two PowerShell terminals from the repository root. The example uses mock mode and needs no API key. For Gemini, configure `backend/.env` as described above and replace the backend command's `$env:BRIEFREADY_PROVIDER = "mock"` with `$env:BRIEFREADY_PROVIDER = "gemini"`. Keep the key in the backend environment. Check `/health` for `"provider":"gemini"` after startup.

Gemini can suggest source-backed technical follow-ups during guided discovery and final brief generation. The backend accepts only supported decision IDs with matching stakeholder wording and keeps answered decisions out of the follow-up list. If the early model call is unavailable, discovery uses the local rules.

Backend:

```powershell
Set-Location backend
$env:BRIEFREADY_PROVIDER = "mock"
$env:BRIEFREADY_CORS_ORIGINS = "http://127.0.0.1:3000"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend:

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:8000"
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open `http://127.0.0.1:3000/`. The browser URL must match the API CORS origin exactly.

## Smoke check

Run these from a third terminal while both services are running.

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
$body = @{ request_text = 'Build a modern website quickly.' } | ConvertTo-Json
Invoke-RestMethod http://127.0.0.1:8000/api/v1/briefs/generate -Method Post -ContentType 'application/json' -Body $body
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
