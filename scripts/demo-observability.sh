#!/usr/bin/env bash
# Quick observability demo after deploy (X-Ray + CloudWatch metric + OpenSearch).
set -euo pipefail

API="${API:-https://ksccml6a57.execute-api.ap-south-1.amazonaws.com}"
FLIGHT_ID="${FLIGHT_ID:-11111111-1111-1111-1111-111111111111}"

echo "=== 1. Observability status ==="
curl -sf "$API/bookings/observability/status" | jq .

echo "=== 2. Create booking (trace + metric + index) ==="
TOKEN=$(curl -sf -X POST "$API/auth/token" -H "Content-Type: application/json" \
  -d '{"email":"obs@aerolink.com","role":"passenger"}' | jq -r '.accessToken')
SEAT="${RANDOM}${RANDOM:0:1}"
curl -sf -X POST "$API/bookings" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"flightId\":\"$FLIGHT_ID\",\"passengerName\":\"Obs Demo\",\"passengerEmail\":\"obs@aerolink.com\",\"seatNumber\":\"${SEAT}A\"}" | jq '{id, flightId}'

echo "=== 3. Next steps (manual) ==="
echo "  X-Ray console (ap-south-1): Service map → booking-service"
echo "  CloudWatch dashboard: aerolink-short-run → BookingsCreated"
echo "  OpenSearch (us-east-1): GET aerolink-events/_search"
echo "  Booking logs: kubectl logs -n aerolink deploy/booking --tail=30 | grep analytics"
