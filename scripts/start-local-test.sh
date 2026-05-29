#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="$ROOT_DIR/.run/logs"
PID_FILE="$ROOT_DIR/.run/local-test.pids"
MODE_FILE="$ROOT_DIR/.run/local-test.mode"
CERT_DIR="$ROOT_DIR/.run/certs"
MODE="local"

mkdir -p "$LOG_DIR"
mkdir -p "$(dirname "$PID_FILE")"
mkdir -p "$CERT_DIR"

usage() {
  cat <<'EOF'
Usage:
  ./scripts/start-local-test.sh [--docker] [--help]

Modes:
  default (no flag): pure local Node.js services, expects local PostgreSQL on localhost:5432
  --docker: run full stack using docker compose
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --docker)
      MODE="docker"
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      usage
      exit 1
      ;;
  esac
done

if [[ -f "$PID_FILE" || -f "$MODE_FILE" ]]; then
  echo "A previous local test run seems active."
  echo "If needed, run scripts/stop-local-test.sh first."
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "curl is required but not found in PATH"
  exit 1
fi

if [[ "$MODE" == "docker" ]]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "docker is required for --docker mode but not found in PATH"
    exit 1
  fi

  echo "docker" >"$MODE_FILE"
  echo "Starting full stack with Docker Compose..."
  (
    cd "$ROOT_DIR"
    docker compose up -d --build
  )

  wait_for() {
    local name="$1"
    local url="$2"
    local max_attempts="${3:-120}"
    local attempt=1

    while [[ $attempt -le $max_attempts ]]; do
      if curl -kfsS "$url" >/dev/null 2>&1; then
        echo "Ready: $name"
        return 0
      fi
      attempt=$((attempt + 1))
      sleep 1
    done

    echo "Timed out waiting for $name at $url"
    return 1
  }

  wait_for "api-gateway" "https://localhost:8443/ready" 180

  echo
  echo "Docker test environment started."
  echo "UI: https://localhost:8443"
  echo "API: https://localhost:8443/api/orders"
  echo "To stop: $ROOT_DIR/scripts/stop-local-test.sh"
  exit 0
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is required but not found in PATH"
  exit 1
fi

echo "local" >"$MODE_FILE"
touch "$PID_FILE"

LOCAL_CERT_PATH=""
LOCAL_KEY_PATH=""

setup_local_tls_cert() {
  if ! command -v mkcert >/dev/null 2>&1; then
    echo "mkcert not found. Using self-signed certificate (browser warning expected)."
    return
  fi

  local cert_path="$CERT_DIR/localhost.pem"
  local key_path="$CERT_DIR/localhost-key.pem"

  if [[ ! -f "$cert_path" || ! -f "$key_path" ]]; then
    echo "Generating trusted local TLS certificate using mkcert..."
    (
      cd "$CERT_DIR"
      mkcert -install >/dev/null 2>&1 || true
      mkcert -cert-file "localhost.pem" -key-file "localhost-key.pem" localhost 127.0.0.1 ::1 >/dev/null 2>&1
    ) || {
      echo "mkcert certificate generation failed. Falling back to self-signed certificate."
      return
    }
  fi

  LOCAL_CERT_PATH="$cert_path"
  LOCAL_KEY_PATH="$key_path"
  echo "Using trusted local TLS certificate: $LOCAL_CERT_PATH"
}

ensure_node_modules() {
  local service_dir="$1"
  local service_name
  service_name="$(basename "$service_dir")"

  if [[ ! -d "$service_dir/node_modules" ]]; then
    echo "Installing dependencies in $service_name..."
    (
      cd "$service_dir"
      npm install
    )
    return
  fi

  if ! (
    cd "$service_dir"
    npm ls --depth=0 >/dev/null 2>&1
  ); then
    echo "Dependency drift detected in $service_name. Reinstalling dependencies..."
    (
      cd "$service_dir"
      npm install
    )
  fi
}

start_service() {
  local name="$1"
  local service_dir="$2"
  shift 2

  ensure_node_modules "$service_dir"

  echo "Starting $name..."
  (
    cd "$service_dir"
    env "$@" nohup npm start >"$LOG_DIR/$name.log" 2>&1 &
    echo "$name:$!" >>"$PID_FILE"
  )
}

start_service "user-service" "$ROOT_DIR/user-service" \
  PORT=3001

start_service "product-service" "$ROOT_DIR/product-service" \
  PORT=3002

start_service "order-service" "$ROOT_DIR/order-service" \
  PORT=3003 \
  DATABASE_URL=postgresql://postgres:postgres@localhost:5432/orders_db \
  USER_SERVICE_URL=http://localhost:3001 \
  PRODUCT_SERVICE_URL=http://localhost:3002

start_service "ui" "$ROOT_DIR/ui" \
  PORT=8081

setup_local_tls_cert

gateway_env=(
  "PORT=8080"
  "HTTPS_ENABLED=true"
  "HTTPS_PORT=8443"
  "HTTP_TO_HTTPS_REDIRECT=true"
  "UI_SERVICE_URL=http://localhost:8081"
  "USER_SERVICE_URL=http://localhost:3001"
  "PRODUCT_SERVICE_URL=http://localhost:3002"
  "ORDER_SERVICE_URL=http://localhost:3003"
)

if [[ -n "$LOCAL_CERT_PATH" && -n "$LOCAL_KEY_PATH" ]]; then
  gateway_env+=("HTTPS_CERT_PATH=$LOCAL_CERT_PATH")
  gateway_env+=("HTTPS_KEY_PATH=$LOCAL_KEY_PATH")
fi

start_service "api-gateway" "$ROOT_DIR/api-gateway" "${gateway_env[@]}"

wait_for() {
  local name="$1"
  local url="$2"
  local max_attempts="${3:-60}"
  local insecure="${4:-false}"
  local attempt=1

  while [[ $attempt -le $max_attempts ]]; do
    local curl_args=("-fsS")
    if [[ "$insecure" == "true" ]]; then
      curl_args=("-kfsS")
    fi

    if curl "${curl_args[@]}" "$url" >/dev/null 2>&1; then
      echo "Ready: $name"
      return 0
    fi
    attempt=$((attempt + 1))
    sleep 1
  done

  echo "Timed out waiting for $name at $url"
  return 1
}

wait_for "user-service" "http://localhost:3001/ready"
wait_for "product-service" "http://localhost:3002/ready"
wait_for "order-service" "http://localhost:3003/ready"
wait_for "ui" "http://localhost:8081/ready"
wait_for "api-gateway" "https://localhost:8443/ready" 90 true || {
  echo "Gateway did not become ready. Check logs in $LOG_DIR"
  echo "Common cause: missing dependencies in api-gateway."
  echo "Run: cd $ROOT_DIR/api-gateway && npm install"
  exit 1
}

echo
echo "Local test environment started."
echo "UI: https://localhost:8443"
echo "API: https://localhost:8443/api/orders"
echo "HTTP redirects: http://localhost:8080"
echo "Logs: $LOG_DIR"
if [[ -z "$LOCAL_CERT_PATH" || -z "$LOCAL_KEY_PATH" ]]; then
  echo "Tip: install mkcert for trusted local HTTPS certificates (no browser warning)."
fi
echo "To stop: $ROOT_DIR/scripts/stop-local-test.sh"
