<# 
.SYNOPSIS
    Starts BriefReady backend with Mock provider and frontend in development mode.

.DESCRIPTION
    No API key required. Uses the deterministic MockStructuredBriefProvider for offline
    development and testing. All 11 mock scenarios work (explicit, ambiguous, missing,
    contradictory, unsupported_claim, malformed_output, empty_extraction, boundary,
    timeout, rate_limited, unavailable).

.EXAMPLE
    .\run-mock.ps1
#>

param(
    [int]$Port = 8000,
    [int]$FrontendPort = 3000,
    [string]$CorsOrigins = "http://localhost:3000"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$BackendDir = Join-Path $ScriptDir "backend"
$FrontendDir = Join-Path $ScriptDir "frontend"
$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"

if (-not (Test-Path $PythonExe)) {
    Write-Error "Python venv not found. Run setup in backend/ first."
    exit 1
}

$env:BRIEFREADY_PROVIDER = "mock"
$env:BRIEFREADY_CORS_ORIGINS = $CorsOrigins
$env:BRIEFREADY_ENV = "development"
$env:BRIEFREADY_PORT = $Port.ToString()

Write-Host "============================================================"
Write-Host "  BriefReady - Mock Provider Development Server"
Write-Host "============================================================"
Write-Host "  Provider:    mock (no API key needed)"
Write-Host "  Backend:     http://localhost:$Port"
Write-Host "  Frontend:    http://localhost:$FrontendPort"
Write-Host "============================================================"

$BackendJob = Start-Job -ScriptBlock {
    param($BackendDir, $PythonExe, $Port)
    Set-Location $BackendDir
    & $PythonExe -m uvicorn app.main:app --host 127.0.0.1 --port $Port
} -ArgumentList $BackendDir, $PythonExe, $Port

Write-Host "Starting backend on port $Port..." -ForegroundColor Yellow

$Ready = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    try {
        $Response = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($Response.StatusCode -eq 200) {
            $Data = $Response.Content | ConvertFrom-Json
            Write-Host "Backend ready (provider: $($Data.provider))" -ForegroundColor Green
            $Ready = $true
            break
        }
    }
    catch { }
}
if (-not $Ready) {
    Write-Error "Backend failed to start"
    $BackendJob | Stop-Job
    exit 1
}

Write-Host "Starting frontend on port $FrontendPort..." -ForegroundColor Yellow
$env:NEXT_PUBLIC_API_BASE_URL = "http://localhost:$Port"

try {
    Set-Location (Join-Path $ScriptDir "frontend")
    npm run dev
}
finally {
    Write-Host "`nShutting down backend..." -ForegroundColor Yellow
    $BackendJob | Stop-Job
    $BackendJob | Remove-Job
    Write-Host "Done." -ForegroundColor Green
}