#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$ROOT_DIR/.run/local-test.pids"
MODE_FILE="$ROOT_DIR/.run/local-test.mode"

if [[ ! -f "$MODE_FILE" ]]; then
  echo "No local test mode file found. Nothing to stop."
  exit 0
fi

MODE="$(cat "$MODE_FILE")"

if [[ "$MODE" == "docker" ]]; then
  echo "Stopping Docker Compose stack..."
  (
    cd "$ROOT_DIR"
    docker compose down >/dev/null 2>&1 || true
  )
  rm -f "$MODE_FILE"
  rm -f "$PID_FILE"
  echo "Stopped docker test environment."
  exit 0
fi

if [[ ! -f "$PID_FILE" ]]; then
  rm -f "$MODE_FILE"
  echo "No local PID file found. Cleaned mode marker."
  exit 0
fi

echo "Stopping local Node services..."
while IFS=: read -r name pid; do
  if [[ -n "${pid:-}" ]] && kill -0 "$pid" >/dev/null 2>&1; then
    kill "$pid" >/dev/null 2>&1 || true
    echo "Stopped $name ($pid)"
  else
    echo "Already stopped $name (${pid:-unknown})"
  fi
done <"$PID_FILE"

rm -f "$PID_FILE"
rm -f "$MODE_FILE"

echo "Stopped local test environment."
