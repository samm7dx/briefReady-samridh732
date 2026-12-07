@echo off
REM BriefReady - Gemini Provider Launcher (Batch file version)
REM Usage: run-gemini.bat [API_KEY] [MODEL] [PORT] [FRONTEND_PORT]

setlocal enabledelayedexpansion

SET PROJECT_ROOT=%~dp0
SET BACKEND_DIR=%PROJECT_ROOT%backend
SET FRONTEND_DIR=%PROJECT_ROOT%frontend
SET PYTHON_EXE=%BACKEND_DIR%.venv\Scripts\python.exe
SET ENV_FILE=%BACKEND_DIR%.env

REM Defaults
SET GEMINI_MODEL=gemini-3.5-flash-lite
SET PORT=8000
SET FRONTEND_PORT=3000
SET CORS_ORIGINS=http://localhost:3000

REM Parse arguments
IF NOT "%~1"=="" SET GEMINI_API_KEY=%~1
IF NOT "%~2"=="" SET GEMINI_MODEL=%~2
IF NOT "%~3"=="" SET PORT=%~3
IF NOT "%~4"=="" SET FRONTEND_PORT=%~4

REM Load API key from .env if not provided
IF NOT DEFINED GEMINI_API_KEY (
    IF EXIST "%ENV_FILE%" (
        FOR /F "tokens=2 delims==" %%A IN ('FINDSTR /R "^GEMINI_API_KEY=" "%ENV_FILE%"') DO SET GEMINI_API_KEY=%%A
    )
)

IF NOT DEFINED GEMINI_API_KEY (
    echo ERROR: GEMINI_API_KEY not provided and not found in backend\.env
    echo Create backend\.env with:
    echo BRIEFREADY_PROVIDER=gemini
    echo GEMINI_API_KEY=your-key-here
    echo GEMINI_MODEL=gemini-3.5-flash-lite
    echo BRIEFREADY_CORS_ORIGINS=http://localhost:3000
    echo BRIEFREADY_ENV=development
    pause
    exit /b 1
)

IF NOT EXIST "%PYTHON_EXE%" (
    echo ERROR: Python venv not found at %PYTHON_EXE%
    echo Run: python -m venv .venv && .venv\Scripts\pip install -r requirements.txt in backend/
    pause
    exit /b 1
)

echo ============================================================
echo  BriefReady - Gemini Provider Development Server
echo ============================================================
echo Provider:    gemini
echo Model:       %GEMINI_MODEL%
echo Backend:     http://localhost:%PORT%
echo Frontend:    http://localhost:%FRONTEND_PORT%
echo CORS:        %CORS_ORIGINS%
echo ============================================================

SET BRIEFREADY_PROVIDER=gemini
SET GEMINI_API_KEY=%GEMINI_API_KEY%
SET GEMINI_MODEL=%GEMINI_MODEL%
SET BRIEFREADY_CORS_ORIGINS=%CORS_ORIGINS%
SET BRIEFREADY_ENV=development

REM Start backend in background
start "BriefReady Backend" /B "%PYTHON_EXE%" -m uvicorn app.main:app --host 127.0.0.1 --port %PORT%

echo Starting backend on port %PORT%...

REM Wait for backend health
SET READY=0
FOR /L %%i IN (1,1,30) DO (
    curl -s -o nul -w "%%{http_code}" http://127.0.0.1:%PORT%/health 2>nul | findstr /R "^200$" >nul
    IF !ERRORLEVEL! EQU 0 (
        echo Backend ready
        SET READY=1
        goto :backend_ready
    )
    timeout /t 1 /nobreak >nul
)

:backend_ready
IF %READY%==0 (
    echo ERROR: Backend failed to start
    pause
    exit /b 1
)

echo Starting frontend on port %FRONTEND_PORT%...
SET NEXT_PUBLIC_API_BASE_URL=http://localhost:%PORT%
cd /d "%FRONTEND_DIR%"
npm run dev

REM Note: Batch file can't easily wait for both processes.
REM Press Ctrl+C in the frontend window to stop.