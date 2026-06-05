# AeroLink — Cloud-Native Airline Microservices

Node.js/TypeScript microservices for the COMP60010 ECDWA assignment (AeroLink case study).

## Services

| Service | Port | Description |
|---------|------|-------------|
| booking | 3001 | Reservations, JWT auth token (dev) |
| check-in | 3002 | Passenger check-in |
| baggage | 3003 | Baggage tracking |
| flight-ops | 3004 | Flights, seats, schedule, pricing |
| payment | 3005 | **Mock payments** (no Stripe account required) |

## Quick start (local — no AWS)

```bash
cp .env.example .env
docker compose up --build
```

**Seed / refresh demo flights** (10 routes; upserts existing rows):

```bash
chmod +x scripts/seed-db.sh
./scripts/seed-db.sh docker          # local Postgres in Docker
./scripts/seed-db.sh aws             # RDS via one-off Job in EKS (VPC access)
# Or with psql installed:
DATABASE_URL="$(cd infra/terraform && terraform output -raw database_url)" ./scripts/seed-db.sh
```

On first start, **flight-ops** also inserts the same flights if the table is empty.

Open **http://localhost:8080** for the **demo web UI**:

| Role | Flows |
|------|--------|
| **Passenger** | Search flights → **seat map** → book → mock payment (PCI) → check-in → baggage → track by tag |
| **Agent / Admin** | Update **pricing & schedule** (Flight Ops) · advance **baggage status** · live **event stream** |

API reference: **http://localhost:8080/api/info**

### Demo flow

```bash
chmod +x scripts/smoke-test.sh
./scripts/smoke-test.sh
```

Or manually:

1. `POST http://localhost:3001/auth/token` — get JWT  
2. `GET http://localhost:3004/flights` — pick a flight  
3. `POST http://localhost:3001/bookings` — create booking (Bearer token)  
4. `POST http://localhost:3005/payments` then `POST .../confirm` — mock payment  
5. `POST http://localhost:3002/check-in/:bookingId`  
6. `POST http://localhost:3003/baggage` — register baggage  

## Events (Task 4 — real-time sync)

Published to `event_log` table locally; EventBridge when `EVENT_MODE=aws`:

- `SeatAvailabilityChanged`
- `BaggageStatusChanged`
- `SchedulePricingUpdated`
- `BookingConfirmed`
- `PaymentSucceeded`

## AWS deployment (Terraform — 4–5 day window)

All diagram components are in [`infra/terraform/`](infra/terraform/). SAM and eksctl configs are archived under [`infra/archive/`](infra/archive/).

```bash
chmod +x scripts/deploy-aws.sh
./scripts/deploy-aws.sh
```

Teardown when finished:

```bash
cd infra/terraform && terraform destroy -var-file=short-run.tfvars
```

**Start here:** [`docs/AWS-DEPLOY.md`](docs/AWS-DEPLOY.md) (step-by-step from zero).  
Also: [`infra/terraform/README.md`](infra/terraform/README.md) and [`infra/terraform/diagram-checklist.md`](infra/terraform/diagram-checklist.md).

## Payment mode

Uses **mock payments** by default (`PAYMENT_MODE=mock`). No Stripe account needed.  
Production design uses Stripe tokenization (PCI-DSS) — see architecture diagram.

## Customer emails

| When | Email |
|------|--------|
| After **payment** | Booking confirmation → `passengerEmail` |
| After **check-in** | Boarding pass + flight details → `passengerEmail` |

- **Local (`EMAIL_MODE=log`)**: full email printed in `check-in` / `payment` container logs (`docker compose logs check-in`).
- **AWS (`EMAIL_MODE=ses`)**: Amazon SES — verify sender (and recipient in sandbox) in AWS Console → SES.

## Architecture diagram

See [`docs/architecture/`](docs/architecture/).

## Observability demo (X-Ray, CloudWatch, OpenSearch)

Booking service on AWS emits **X-Ray traces**, **CloudWatch custom metric** `BookingsCreated`, and **OpenSearch** documents when `EVENT_MODE=aws`. See [`docs/OBSERVABILITY-DEMO.md`](docs/OBSERVABILITY-DEMO.md) and `./scripts/demo-observability.sh`.

## Testing

```bash
npm install
npm run build
k6 run tests/k6/load-flights.js
```

## Tech stack

- Node.js 20, Express, TypeScript
- RDS PostgreSQL (`db.t4g.micro` via Terraform)
- Docker / Kubernetes / EKS
- AWS EventBridge, SNS, Lambda (SAM)
- JWT auth (Cognito in production)
