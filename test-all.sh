#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${ROOT_DIR}"

if [[ ! -f .env ]]; then
  echo "Missing .env — copy .env.example to .env first." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

API_URL="${API_URL:-http://127.0.0.1:8080}"
DEV_EMAIL="${DEV_EMAIL:-dev@incidentix.local}"
DEV_PASS="${DEV_PASS:-password123}"
TEST_LOG_IDENTIFIER="${TEST_LOG_IDENTIFIER:-incidentix-test-source}"
TEST_LOG_INTERVAL="${TEST_LOG_INTERVAL:-3s}"

PIDS=()
cleanup() {
  echo ""
  echo "Stopping local test processes..."
  for pid in "${PIDS[@]:-}"; do
    if kill -0 "${pid}" >/dev/null 2>&1; then
      kill "${pid}" >/dev/null 2>&1 || true
    fi
  done
  wait >/dev/null 2>&1 || true
  echo "Stopped. (Docker services left running; run 'docker compose down' to stop Postgres/API.)"
}
trap cleanup EXIT INT TERM

echo "1/5 Starting Postgres and API via Docker Compose..."
docker compose up -d --build

echo "Waiting for API readiness at ${API_URL}/readyz..."
for _ in $(seq 1 40); do
  if curl -fsS "${API_URL}/readyz" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! curl -fsS "${API_URL}/readyz" >/dev/null 2>&1; then
  echo "API did not become ready. Check 'docker compose logs server'." >&2
  exit 1
fi

echo "2/5 Ensuring dev user and agent token..."
ADMIN_KEY="${ADMIN_API_KEY:-}"
if [[ -n "${ADMIN_KEY}" ]]; then
  curl -fsS -o /dev/null -X POST "${API_URL}/v1/admin/users" \
    -H "Authorization: Bearer ${ADMIN_KEY}" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${DEV_EMAIL}\",\"password\":\"${DEV_PASS}\",\"name\":\"Dev Admin\",\"role\":\"admin\"}" || true
fi

LOGIN_JSON="$(curl -fsS -X POST "${API_URL}/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${DEV_EMAIL}\",\"password\":\"${DEV_PASS}\"}" || true)"

if [[ -z "${LOGIN_JSON}" ]]; then
  LOGIN_JSON="$(curl -fsS -X POST "${API_URL}/v1/auth/signup" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"${DEV_EMAIL}\",\"password\":\"${DEV_PASS}\",\"name\":\"Dev User\"}" || true)"
fi

SESSION_TOKEN="$(python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(d.get("token",""))' "${LOGIN_JSON}" 2>/dev/null || true)"
if [[ -z "${SESSION_TOKEN}" ]]; then
  echo "Could not sign in as ${DEV_EMAIL}. Set ADMIN_API_KEY or ALLOW_SIGNUP=true in .env." >&2
  exit 1
fi

AUTH_TOKEN="${AUTH_TOKEN:-}"
if [[ -f agent.env && -z "${AUTH_TOKEN}" ]]; then
  AUTH_TOKEN="$(grep -E '^AUTH_TOKEN=' agent.env | head -n1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)"
fi

# Verify existing token against /v1/agents/config; register a fresh local server if invalid/empty.
if [[ -z "${AUTH_TOKEN}" ]] || ! curl -fsS -o /dev/null -H "Authorization: Bearer ${AUTH_TOKEN}" "${API_URL}/v1/agents/config"; then
  SERVER_JSON="$(curl -fsS -X POST "${API_URL}/v1/agents/server" \
    -H "Authorization: Bearer ${SESSION_TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{"name":"local-test-vm","preset":"strict"}')"
  AUTH_TOKEN="$(python3 -c 'import json,sys; d=json.loads(sys.argv[1]); print(d.get("token",""))' "${SERVER_JSON}")"
  echo "Registered fresh server 'local-test-vm' (preset=strict)."
fi

echo "3/5 Starting log-test-server (emitting journald logs tagged '${TEST_LOG_IDENTIFIER}' every ${TEST_LOG_INTERVAL})..."
TEST_LOG_IDENTIFIER="${TEST_LOG_IDENTIFIER}" \
TEST_LOG_INTERVAL="${TEST_LOG_INTERVAL}" \
  go run ./tools/log-test-server &
PIDS+=($!)

echo "4/5 Starting incidentix-agent mapped to '${TEST_LOG_IDENTIFIER}' -> ${API_URL}..."
AUTH_TOKEN="${AUTH_TOKEN}" \
SERVER_URL="${API_URL}" \
LOG_IDENTIFIER="${TEST_LOG_IDENTIFIER}" \
LOG_ENVIRONMENT="development" \
LOG_CURSOR_PATH="/tmp/incidentix-test.cursor" \
  go run ./cmd/agent &
PIDS+=($!)

echo "5/5 Starting frontend dev server..."
(cd web/incidentix-frontend && npm run dev) &
PIDS+=($!)

echo ""
echo "================================================================"
echo "Incidentix full local test stack is running:"
echo "  Frontend : http://localhost:5173"
echo "  API      : ${API_URL}"
echo "  Test Logs: http://localhost:8081/stats (journal tag: ${TEST_LOG_IDENTIFIER})"
echo "  Login    : ${DEV_EMAIL} / ${DEV_PASS}"
echo "Press Ctrl+C to stop agent, log-test-server, and frontend."
echo "================================================================"
echo ""

wait
