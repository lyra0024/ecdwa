import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Load test: auth → list flights → create booking (pending).
 * Uses random seats; 409 on duplicate seat is acceptable under load.
 */
export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '1m', target: 20 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.10'],
    checks: ['rate>0.85'],
  },
};

const BASE = __ENV.BASE_URL || 'https://ksccml6a57.execute-api.ap-south-1.amazonaws.com';
const PASSENGER_EMAIL = __ENV.PASSENGER_EMAIL || 'devi0024@yahoo.com';

function jsonHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

function randomSeat() {
  // Spread seats across VUs/iterations to reduce 409 collisions under load
  const row = 1 + ((__VU * 17 + __ITER * 13 + Math.floor(Math.random() * 50)) % 45);
  const col = String.fromCharCode(65 + ((__VU + __ITER + Math.floor(Math.random() * 6)) % 6));
  return `${row}${col}`;
}

export default function () {
  const authRes = http.post(
    `${BASE}/auth/token`,
    JSON.stringify({
      email: `load-vu${__VU}-iter${__ITER}@aerolink.test`,
      role: 'passenger',
    }),
    { headers: { 'Content-Type': 'application/json' }, tags: { name: 'auth' } },
  );

  const tokenOk = check(authRes, {
    'auth 200': (r) => r.status === 200,
    'auth has token': (r) => !!r.json('accessToken'),
  });
  if (!tokenOk) {
    sleep(1);
    return;
  }

  const token = authRes.json('accessToken');
  const headers = jsonHeaders(token);

  const flightsRes = http.get(`${BASE}/flights`, { tags: { name: 'flights' } });
  check(flightsRes, {
    'flights 200': (r) => r.status === 200,
    'flights non-empty': (r) => r.json().length > 0,
  });

  const flightId = flightsRes.json()[0].id;
  const bookingRes = http.post(
    `${BASE}/bookings`,
    JSON.stringify({
      flightId,
      passengerName: 'Load Test User',
      passengerEmail: PASSENGER_EMAIL,
      seatNumber: randomSeat(),
    }),
    {
      headers,
      tags: { name: 'booking' },
      // 409 = seat taken; valid under concurrent load — do not count as failure
      responseCallback: http.expectedStatuses(201, 409),
    },
  );

  check(bookingRes, {
    'booking created or seat conflict': (r) =>
      r.status === 201 || r.status === 409,
  });

  sleep(1);
}
