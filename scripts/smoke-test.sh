#!/usr/bin/env bash
set -euo pipefail

BASE="${BOOKING_URL:-http://localhost:3001}"
FLIGHT_OPS="${FLIGHT_OPS_URL:-http://localhost:3004}"
PAYMENT="${PAYMENT_URL:-http://localhost:3005}"
CHECKIN="${CHECKIN_URL:-http://localhost:3002}"
BAGGAGE="${BAGGAGE_URL:-http://localhost:3003}"

echo "=== 1. Get JWT token ==="
TOKEN=$(curl -s -X POST "$BASE/auth/token" \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@aerolink.com","role":"passenger"}' | jq -r '.accessToken')
AUTH="Authorization: Bearer $TOKEN"
echo "Token acquired"

echo "=== 2. List flights ==="
FLIGHT_ID=$(curl -s "$FLIGHT_OPS/flights" | jq -r '.[0].id')
echo "Flight: $FLIGHT_ID"

echo "=== 3. Create booking ==="
BOOKING=$(curl -s -X POST "$BASE/bookings" \
  -H "Content-Type: application/json" -H "$AUTH" \
  -d "{\"flightId\":\"$FLIGHT_ID\",\"passengerName\":\"Jane Doe\",\"passengerEmail\":\"jane@example.com\",\"seatNumber\":\"$((RANDOM % 150 + 10))$(printf '%c' $((65 + RANDOM % 6)))\"}")
BOOKING_ID=$(echo "$BOOKING" | jq -r '.id')
echo "Booking: $BOOKING_ID"

echo "=== 4. Mock payment ==="
PAYMENT_ID=$(curl -s -X POST "$PAYMENT/payments" \
  -H "Content-Type: application/json" -H "$AUTH" \
  -d "{\"bookingId\":\"$BOOKING_ID\",\"amount\":450}" | jq -r '.id')
curl -s -X POST "$PAYMENT/payments/$PAYMENT_ID/confirm" -H "$AUTH" | jq .
echo "Payment confirmed"

echo "=== 5. Check-in ==="
curl -s -X POST "$CHECKIN/check-in/$BOOKING_ID" -H "$AUTH" | jq .

echo "=== 6. Register baggage ==="
curl -s -X POST "$BAGGAGE/baggage" \
  -H "Content-Type: application/json" -H "$AUTH" \
  -d "{\"bookingId\":\"$BOOKING_ID\"}" | jq .

echo "=== Done ==="
