import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    // API GW + EKS: p95 often 600–900ms at 50 VUs; 0% error rate is the key SLO
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.05'],
    checks: ['rate>0.99'],
  },
};

const BASE = __ENV.BASE_URL || 'https://ksccml6a57.execute-api.ap-south-1.amazonaws.com';

export default function () {
  const res = http.get(`${BASE}/flights`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has flights': (r) => JSON.parse(r.body).length > 0,
  });
  sleep(0.5);
}
