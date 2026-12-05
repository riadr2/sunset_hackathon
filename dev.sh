#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "→ Checking Ollama (11434)..."
if ! lsof -ti:11434 >/dev/null 2>&1; then
  ollama serve >/tmp/ollama.log 2>&1 &
  sleep 2
fi

echo "→ Starting FastAPI Backend (127.0.0.1:8000)..."
lsof -ti:8000 | xargs kill -9 2>/dev/null || true
(
  cd "$ROOT/backend"
  source .venv/bin/activate
  exec uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
) &
BACK_PID=$!

echo "→ Starting Vite Frontend (localhost:5173)..."
pkill -f vite 2>/dev/null || true
(
  cd "$ROOT/frontend"
  exec npm run dev
) &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null || true" EXIT INT TERM
wait
