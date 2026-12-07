<# 
.SYNOPSIS
    Starts BriefReady backend with Google Gemini provider and frontend in development mode.

.DESCRIPTION
    This script sets up the required environment variables and launches both the FastAPI backend
    and Next.js frontend. The backend runs with the Gemini provider (gemini-3.5-flash-lite).
    Requires a valid GEMINI_API_KEY in backend/.env or passed as parameter.

.PARAMETER ApiKey
    Optional Gemini API key. If not provided, reads from backend/.env file.

.PARAMETER Model
    Gemini model to use. Default: gemini-3.5-flash-lite

.PARAMETER Port
    Backend port. Default: 8000

.PARAMETER FrontendPort
    Frontend port. Default: 3000

.PARAMETER CorsOrigins
    CORS allowed origins. Default: http://localhost:3000

.EXAMPLE
    .\run-gemini.ps1
    # Uses GEMINI_API_KEY from backend/.env

.EXAMPLE
    .\run-gemini.ps1 -ApiKey "your-api-key-here"
    # Overrides .env with provided key

.EXAMPLE
    .\run-gemini.ps1 -Model "gemini-3.5-flash" -Port 8080
    # Uses different model and port
#>

param(
    [string]$ApiKey = "",
    [string]$Model = "gemini-3.5-flash-lite",
    [int]$Port = 8000,
    [int]$FrontendPort = 3000,
    [string]$CorsOrigins = "http://localhost:3000"
)

$ErrorActionPreference = "Stop"

# Resolve project root (where this script lives)
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$BackendDir = Join-Path $ScriptDir "backend"
$FrontendDir = Join-Path $ScriptDir "frontend"
$EnvFile = Join-Path $BackendDir ".env"
$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"

# Verify paths exist
if (-not (Test-Path $BackendDir)) {
    Write-Error "Backend directory not found: $BackendDir"
    exit 1
}
if (-not (Test-Path $FrontendDir)) {
    Write-Error "Frontend directory not found: $FrontendDir"
    exit 1
}
if (-not (Test-Path $PythonExe)) {
    Write-Error "Python venv not found at $PythonExe. Run `python -m venv .venv && .venv\Scripts\pip install -r requirements.txt` in backend/"
    exit 1
}

# Load API key from .env if not provided
if (-not $ApiKey -and (Test-Path $EnvFile)) {
    $EnvContent = Get-Content $EnvFile -Raw
    $Match = [regex]::Match($EnvContent, 'GEMINI_API_KEY=([^\r\n]+)')
    if ($Match.Success) {
        $ApiKey = $Match.Groups[1].Value.Trim()
        Write-Host "Loaded GEMINI_API_KEY from .env" -ForegroundColor Green
    }
}

if (-not $ApiKey) {
    Write-Error "GEMINI_API_KEY not provided and not found in backend/.env"
    Write-Host "Create backend/.env with:" -ForegroundColor Yellow
    Write-Host @"
BRIEFREADY_PROVIDER=gemini
GEMINI_API_KEY=your-key-here
GEMINI_MODEL=gemini-3.5-flash-lite
BRIEFREADY_CORS_ORIGINS=http://localhost:3000
BRIEFREADY_ENV=development
"@
    exit 1
}

# Set environment variables for backend
$env:BRIEFREADY_PROVIDER = "gemini"
$env:GEMINI_API_KEY = $ApiKey
$env:GEMINI_MODEL = $Model
$env:BRIEFREADY_CORS_ORIGINS = $CorsOrigins
$env:BRIEFREADY_ENV = "development"
$env:BRIEFREADY_PORT = $Port.ToString()

Write-Host "============================================================"
Write-Host "  BriefReady - Gemini Provider Development Server"
Write-Host "============================================================"
Write-Host "  Provider:    gemini"
Write-Host "  Model:       $Model"
Write-Host "  Backend:     http://localhost:$Port"
Write-Host "  Frontend:    http://localhost:$FrontendPort"
Write-Host "  CORS:        $CorsOrigins"
Write-Host "============================================================"

# Start backend in background job
$BackendJob = Start-Job -ScriptBlock {
    param($BackendDir, $PythonExe, $Port)
    Set-Location $BackendDir
    & $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port $Port
} -ArgumentList $BackendDir, $PythonExe, $Port

Write-Host "Starting backend on port $Port..." -ForegroundColor Yellow

# Wait for backend to be ready
$Ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
        $Response = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($Response.StatusCode -eq 200) {
            $Data = $Response.Content | ConvertFrom-Json
            if ($Data.provider -eq "gemini") {
                Write-Host "Backend ready (provider: $($Data.provider))" -ForegroundColor Green
                $Ready = $true
                break
            }
        }
    }
    catch { }
}
if (-not $Ready) {
    Write-Error "Backend failed to start or health check failed"
    $BackendJob | Stop-Job
    exit 1
}

# Start frontend
Write-Host "Starting frontend on port $FrontendPort..." -ForegroundColor Yellow
$env:NEXT_PUBLIC_API_BASE_URL = "http://localhost:$Port"

try {
    Set-Location $FrontendDir
    # Run npm dev in foreground (blocks until Ctrl+C)
    npm run dev
}
finally {
    Write-Host "`nShutting down backend..." -ForegroundColor Yellow
    $BackendJob | Stop-Job
    $BackendJob | Remove-Job
    Write-Host "Done." -ForegroundColor Green
}