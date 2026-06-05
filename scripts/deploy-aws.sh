#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TF_DIR="$ROOT/infra/terraform"
REGION="${AWS_REGION:-ap-south-1}"

echo "=== Build application ==="
cd "$ROOT"
npm install
npm run build --workspaces --if-present

for lambda in baggage-handler seat-availability payment-webhook ws-connection booking-sync; do
  echo "Building lambda: $lambda"
  (cd "$ROOT/lambdas/$lambda" && npm install && npm run build)
done

echo "=== Terraform apply ==="
cd "$TF_DIR"
terraform init -input=false
terraform apply -var-file=short-run.tfvars -auto-approve

ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
CLUSTER=$(terraform output -raw eks_cluster_name)
REGISTRY="$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"

echo "=== ECR push ==="
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"

for svc in flight-ops booking payment check-in baggage gateway; do
  echo "Pushing aerolink-$svc (linux/amd64 for EKS) ..."
  docker build --platform linux/amd64 \
    -f "$ROOT/services/$svc/Dockerfile" \
    -t "${REGISTRY}/aerolink-${svc}:latest" \
    "$ROOT"
  docker push "${REGISTRY}/aerolink-${svc}:latest"
done

echo "=== EKS kubeconfig ==="
aws eks update-kubeconfig --region "$REGION" --name "$CLUSTER"

TMP_K8S=$(mktemp -d)
cp "$ROOT/k8s/"*.yaml "$TMP_K8S/"
sed -i.bak "s/ACCOUNT_ID/$ACCOUNT_ID/g;s/ap-south-1/$REGION/g" "$TMP_K8S"/*.yaml && rm -f "$TMP_K8S"/*.bak

kubectl apply -f "$TMP_K8S/namespace.yaml"

DB_URL=$(cd "$TF_DIR" && terraform output -raw database_url 2>/dev/null || echo "")
JWT_SEC=$(cd "$TF_DIR" && terraform output -raw jwt_secret 2>/dev/null || echo "")
APP_ROLE=$(cd "$TF_DIR" && terraform output -raw app_iam_role_arn 2>/dev/null || echo "")
EVENT_BUS=$(cd "$TF_DIR" && terraform output -raw event_bus_name 2>/dev/null || echo "aerolink-events")

if [[ -n "$DB_URL" && -n "$JWT_SEC" ]]; then
  case "$DB_URL" in
    *sslmode=*) ;;
    *\?*) DB_URL="${DB_URL}&sslmode=no-verify" ;;
    *)    DB_URL="${DB_URL}?sslmode=no-verify" ;;
  esac
  kubectl -n aerolink create secret generic aerolink-secrets \
    --from-literal=DATABASE_URL="$DB_URL" \
    --from-literal=JWT_SECRET="$JWT_SEC" \
    --from-literal=INTERNAL_SYNC_KEY="$JWT_SEC" \
    --dry-run=client -o yaml | kubectl apply -f -
fi

sed -i.bak "s/aerolink-events/$EVENT_BUS/g" "$TMP_K8S/config.yaml" 2>/dev/null || true
OS_HOST=$(cd "$TF_DIR" && terraform output -raw opensearch_endpoint 2>/dev/null | sed 's#^https\?://##' || true)
if [[ -n "$OS_HOST" ]]; then
  if grep -q 'OPENSEARCH_ENDPOINT:' "$TMP_K8S/config.yaml"; then
    sed -i.bak2 "s|# OPENSEARCH_ENDPOINT:.*|OPENSEARCH_ENDPOINT: \"$OS_HOST\"|" "$TMP_K8S/config.yaml"
  else
    echo "  OPENSEARCH_ENDPOINT: \"$OS_HOST\"" >>"$TMP_K8S/config.yaml"
  fi
  rm -f "$TMP_K8S/config.yaml.bak2"
fi
rm -f "$TMP_K8S/config.yaml.bak"
kubectl apply -f "$TMP_K8S/config.yaml"
kubectl apply -f "$ROOT/k8s/xray-daemon.yaml" 2>/dev/null || true
kubectl apply -f "$TMP_K8S/rbac.yaml"
if [[ -n "$APP_ROLE" ]]; then
  kubectl -n aerolink annotate serviceaccount aerolink-app \
    "eks.amazonaws.com/role-arn=$APP_ROLE" --overwrite 2>/dev/null || true
fi
kubectl apply -f "$TMP_K8S/services.yaml"
kubectl apply -f "$TMP_K8S/hpa.yaml"
kubectl apply -f "$TMP_K8S/ingress.yaml" || echo "Note: install AWS Load Balancer Controller if ingress fails"

ALB=""
for i in $(seq 1 30); do
  ALB=$(kubectl get ingress -n aerolink aerolink-ingress-a -o jsonpath='{.status.loadBalancer.ingress[0].hostname}' 2>/dev/null || true)
  [[ -n "$ALB" ]] && break
  sleep 10
done

if [[ -n "$ALB" ]]; then
  echo "=== Wiring API Gateway to ALB: $ALB ==="
  terraform apply -var-file=short-run.tfvars -var="alb_dns_name=$ALB" -auto-approve
fi

echo "=== Outputs ==="
terraform output
