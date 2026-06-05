#!/usr/bin/env bash
# Load demo flights (and related rows) into Postgres.
# Local:  ./scripts/seed-db.sh docker
# AWS:    DATABASE_URL="$(cd infra/terraform && terraform output -raw database_url)" ./scripts/seed-db.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SQL="$ROOT/scripts/seed-data.sql"

run_psql() {
  local url="$1"
  if command -v psql >/dev/null 2>&1; then
    psql "$url" -v ON_ERROR_STOP=1 -f "$SQL"
  else
    echo "psql not found. Install PostgreSQL client or run: ./scripts/seed-db.sh docker"
    exit 1
  fi
}

if [[ "${1:-}" == "docker" ]]; then
  cd "$ROOT"
  docker compose exec -T postgres psql -U aerolink -d aerolink -v ON_ERROR_STOP=1 < "$SQL"
  echo "Seeded via docker compose postgres."
  exit 0
fi

if [[ "${1:-}" == "aws" ]]; then
  aws eks update-kubeconfig --region "${AWS_REGION:-ap-south-1}" --name "${EKS_CLUSTER:-aerolink-short-run}" >/dev/null
  kubectl -n aerolink create configmap aerolink-seed-sql \
    --from-file=seed-data.sql="$SQL" \
    --dry-run=client -o yaml | kubectl apply -f -
  kubectl -n aerolink delete job aerolink-seed-db --ignore-not-found=true
  kubectl apply -f "$ROOT/k8s/seed-job.yaml"
  kubectl -n aerolink wait --for=condition=complete job/aerolink-seed-db --timeout=120s
  kubectl -n aerolink logs job/aerolink-seed-db
  echo "Seeded via EKS job (RDS inside VPC)."
  exit 0
fi

DB_URL="${DATABASE_URL:-postgresql://aerolink:aerolink@127.0.0.1:5432/aerolink}"
case "$DB_URL" in
  *sslmode=*) ;;
  *rds.amazonaws.com*)
    case "$DB_URL" in
      *\?*) DB_URL="${DB_URL}&sslmode=no-verify" ;;
      *)    DB_URL="${DB_URL}?sslmode=no-verify" ;;
    esac
    ;;
esac

run_psql "$DB_URL"
echo "Seeded database: ${DB_URL%%@*}@…"
