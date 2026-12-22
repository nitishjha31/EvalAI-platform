#!/usr/bin/env bash
# One-click start for macOS / Linux: sets up on first run, then starts backend + frontend.
set -e
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"

if [ ! -d backend/.venv ]; then
  echo "[EvalAI] Creating Python virtual environment..."
  "$PY" -m venv backend/.venv
  backend/.venv/bin/python -m pip install -r backend/requirements.txt
fi
if [ ! -d frontend/node_modules ]; then
  echo "[EvalAI] Installing frontend packages..."
  (cd frontend && npm install)
fi

(cd backend && .venv/bin/python -m uvicorn app.main:app --reload --port 8000) &
BACKEND_PID=$!
trap 'kill $BACKEND_PID 2>/dev/null' EXIT INT TERM

echo "[EvalAI] Open http://localhost:5173"
cd frontend && npm run dev
