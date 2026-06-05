#!/usr/bin/env bash
# End-to-end verify against API Gateway (run after terraform apply with alb_dns_name set).
set -euo pipefail

API="${API:-https://ksccml6a57.execute-api.ap-south-1.amazonaws.com}"
FLIGHT_ID="${FLIGHT_ID:-11111111-1111-1111-1111-111111111111}"

echo "=== API: $API ==="

echo "1. Health (flight-ops via ingress-b or flight-ops pod)"
curl -sf "$API/flights" >/dev/null && echo "   GET /flights OK"

echo "2. Agent token"
TOKEN=$(curl -sf -X POST "$API/auth/token" \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@test.com","role":"agent"}' | jq -r '.accessToken')
[[ -n "$TOKEN" && "$TOKEN" != "null" ]] || { echo "   FAIL: no token"; exit 1; }
echo "   token OK"

echo "3. PATCH pricing (must not be 404)"
PRICE_RESP=$(curl -s -w "%{http_code}" -X PATCH "$API/flights/$FLIGHT_ID/pricing" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"price":499}')
HTTP="${PRICE_RESP: -3}"
BODY="${PRICE_RESP:0:${#PRICE_RESP}-3}"
echo "   HTTP $HTTP — $BODY"
[[ "$HTTP" == "200" ]] || { echo "   FAIL: add ANY /flights/{proxy+} on API GW and terraform apply"; exit 1; }

echo "4. Wait for booking-sync Lambda (EventBridge → SQS)"
sleep 15
PV=$(curl -sf "$API/bookings/pricing-view")
echo "   pricing-view: $PV"
echo "$PV" | jq -e --arg id "$FLIGHT_ID" 'map(select(.flightId==$id)) | length > 0' >/dev/null \
  || { echo "   WARN: flight not in cache yet — check /aws/lambda/aerolink-booking-sync logs"; }

echo "5. Passenger booking flow"
export BOOKING_URL="$API" FLIGHT_OPS_URL="$API" PAYMENT_URL="$API" CHECKIN_URL="$API" BAGGAGE_URL="$API"
"$(dirname "$0")/smoke-test.sh"

echo "=== verify-aws done ==="
