#!/usr/bin/env bash
# Run k6 load tests against API Gateway (or override BASE_URL).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE_URL="${BASE_URL:-https://ksccml6a57.execute-api.ap-south-1.amazonaws.com}"

if ! command -v k6 >/dev/null 2>&1; then
  echo "k6 not found. Install: brew install k6"
  exit 1
fi

echo "=== k6 load tests → $BASE_URL ==="
echo ""

echo "--- 1/2 load-flights.js (GET /flights, up to 50 VUs) ---"
BASE_URL="$BASE_URL" k6 run "$ROOT/tests/k6/load-flights.js"
echo ""

echo "--- 2/2 load-booking-flow.js (auth + book, up to 20 VUs) ---"
BASE_URL="$BASE_URL" k6 run "$ROOT/tests/k6/load-booking-flow.js"
echo ""

echo "=== Load tests complete ==="
