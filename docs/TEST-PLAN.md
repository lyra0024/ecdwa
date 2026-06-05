# AeroLink Test Plan (ECDWA)

## 1. Scope

| Layer | Tool | What it validates |
|-------|------|-------------------|
| **Unit** | Node test runner | Shared `param()` helper (`shared/test/params.unit.cjs`) |
| **API / contract** | Postman | Each microservice endpoint, auth, chained IDs |
| **Integration (E2E API)** | `scripts/smoke-test.sh`, `scripts/verify-aws.sh` | Full passenger journey across services on AWS |
| **UI / E2E** | Playwright | Browser flows — sign-in, hub, book, check-in, baggage |
| **Load / performance** | k6 | Concurrent users, latency thresholds, error rate |

**In scope:** Booking, payment, check-in, baggage, flight-ops, API Gateway, ALB, EKS services.  
**Out of scope:** Real Cognito login, real Stripe charges, SES inbox delivery (verified manually).

---

## 2. Test environments

| Environment | UI (Playwright) | API (Postman / k6 / smoke) |
|-------------|-----------------|----------------------------|
| **AWS (primary)** | `http://k8s-aerolinka-d37d5f91b0-992243372.ap-south-1.elb.amazonaws.com` | `https://ksccml6a57.execute-api.ap-south-1.amazonaws.com` |
| **Local** | `http://localhost:8080` | Per-service ports or docker-compose gateway |

Set URLs via env vars — see commands below.

---

## 3. Test cases

### 3.1 Postman — API testing

**Collection:** `postman/AeroLink.postman_collection.json`

| ID | Scenario | Expected |
|----|----------|----------|
| P1 | Passenger auth token | 200, `accessToken` returned |
| P2 | List flights | 200, non-empty array |
| P3 | Create booking | 201, `status: pending` |
| P4 | Confirm payment | 200, `status: succeeded` |
| P5 | Check-in with email | 200/201, `boardingPassCode` |
| P6 | Register baggage | 201, `tagNumber` like `BAG-*` |
| P7 | List bookings | 200, array includes booking |
| A1 | Agent update pricing | 200 |
| A2 | Agent update baggage status | 200 |

**Run:** Import collection → open **Passenger Journey** folder → **Run collection** (all steps in order).

---

### 3.2 Integration testing (API journey)

**Script:** `scripts/smoke-test.sh` (local) or `scripts/verify-aws.sh` (AWS + EventBridge pricing sync)

| Step | Action | Pass criteria |
|------|--------|---------------|
| I1 | POST `/auth/token` | JWT acquired |
| I2 | GET `/flights` | Flight ID returned |
| I3 | POST `/bookings` | Booking created |
| I4 | POST `/payments` + confirm | Payment succeeded |
| I5 | POST `/check-in` | Boarding pass returned |
| I6 | POST `/baggage` | Bag tag returned |

```bash
# AWS
API=https://ksccml6a57.execute-api.ap-south-1.amazonaws.com ./scripts/verify-aws.sh
```

---

### 3.3 Playwright — UI / E2E testing

**Location:** `tests/e2e/`

| ID | Scenario | Pass criteria |
|----|----------|---------------|
| E1 | Sign in as passenger | Travel hub visible, nav links shown |
| E2 | Open flights | Flight cards load |
| E3 | Book flow (partial) | Seat map opens after selecting a flight |
| E4 | Check-in page | Lookup form visible |
| E5 | Baggage page | Register form + track-by-tag visible |
| E6 | My trips | Bookings list or empty state loads |

```bash
cd tests/e2e
npm install
npx playwright install chromium
BASE_URL=http://k8s-aerolinka-d37d5f91b0-992243372.ap-south-1.elb.amazonaws.com npm test
```

---

### 3.4 Load testing (k6)

**Location:** `tests/k6/`

| Script | Scenario | VUs | Duration | Thresholds |
|--------|----------|-----|----------|------------|
| `load-flights.js` | Read-heavy: GET `/flights` | 20 → 50 → 0 | ~2 min | p95 < 1500ms, errors < 5% |
| `load-booking-flow.js` | Write path: auth + list + book | 5 → 20 → 0 | ~2 min | p95 < 2s, errors < 10% |

```bash
# Install k6 once: brew install k6

# Flights read load (API Gateway)
BASE_URL=https://ksccml6a57.execute-api.ap-south-1.amazonaws.com \
  k6 run tests/k6/load-flights.js

# Booking flow load
BASE_URL=https://ksccml6a57.execute-api.ap-south-1.amazonaws.com \
  k6 run tests/k6/load-booking-flow.js

# Or run both:
./scripts/run-load-tests.sh
```

**What to capture for the report:** k6 summary screenshot — `http_reqs`, `http_req_duration p(95)`, `http_req_failed`, pass/fail on thresholds. Optionally CloudWatch CPU/HPA scale-out during the run.

---

## 4. Entry / exit criteria

**Entry:** Cluster healthy (`kubectl -n aerolink get pods`), API GW routes applied, seed data present.

**Exit (release-ready demo):**
- Postman Passenger Journey: all green
- `verify-aws.sh`: completes without error
- Playwright: all specs pass against ALB
- k6: thresholds pass (or documented with mitigation — e.g. scale nodes)

---

## 5. Roles & responsibilities (assignment)

| Activity | Owner | Evidence |
|----------|-------|----------|
| Test plan | Team | This document |
| Postman run | Team | Collection runner screenshot |
| Integration | Team | Terminal output / CI log |
| Playwright | Team | HTML report (`tests/e2e/playwright-report`) |
| Load test | Team | k6 terminal summary + optional CloudWatch graph |

---

## 6. Quick reference

```bash
npm test                          # Jest (shared unit tests)
./scripts/smoke-test.sh           # Local integration
API=https://ksccml6a57.execute-api.ap-south-1.amazonaws.com ./scripts/verify-aws.sh
./scripts/run-load-tests.sh       # k6 load suite
cd tests/e2e && npm test          # Playwright UI tests
```
