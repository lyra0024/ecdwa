#!/usr/bin/env bash
# Build and push all service images to ECR (replace ACCOUNT_ID)
set -euo pipefail

REGION="${AWS_REGION:-ap-south-1}"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
REGISTRY="$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"

aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"

SERVICES=(flight-ops booking payment check-in baggage gateway)

for svc in "${SERVICES[@]}"; do
  REPO="aerolink-$svc"
  aws ecr describe-repositories --repository-names "$REPO" --region "$REGION" 2>/dev/null || \
    aws ecr create-repository --repository-name "$REPO" --region "$REGION"
  docker build --platform linux/amd64 -f "services/$svc/Dockerfile" -t "${REGISTRY}/${REPO}:latest" .
  docker push "${REGISTRY}/${REPO}:latest"
  echo "Pushed $REGISTRY/$REPO:latest"
done

echo "Update k8s manifests with ACCOUNT_ID=$ACCOUNT_ID then: kubectl apply -f k8s/"
