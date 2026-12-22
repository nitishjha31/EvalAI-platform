@echo off
REM One-click start for Windows: sets up on first run, then starts backend + frontend.
cd /d %~dp0

if not exist backend\.venv (
  echo [EvalAI] Creating Python virtual environment...
  python -m venv backend\.venv || goto :error
  backend\.venv\Scripts\python -m pip install -r backend\requirements.txt || goto :error
)
if not exist frontend\node_modules (
  echo [EvalAI] Installing frontend packages...
  pushd frontend
  call npm install || goto :error
  popd
)

start "EvalAI backend" cmd /k "cd backend && .venv\Scripts\python -m uvicorn app.main:app --reload --port 8000"
start "EvalAI frontend" cmd /k "cd frontend && npm run dev"
echo [EvalAI] Opening http://localhost:5173 ...
timeout /t 7 >nul
start http://localhost:5173
exit /b 0

:error
echo [EvalAI] Setup failed. Check that Python 3.10+ and Node.js 18+ are installed and on PATH.
pause
exit /b 1
