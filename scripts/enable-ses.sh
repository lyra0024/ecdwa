#!/usr/bin/env bash
# Enable real emails: SES identities (Terraform) + EMAIL_MODE=ses on payment & check-in.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TF_DIR="$ROOT/infra/terraform"
REGION="${AWS_REGION:-ap-south-1}"

FROM_EMAIL="${1:-devi.dissanyake@gmail.com}"
RECIPIENT="${2:-devi0024@yahoo.com}"

if [[ "$FROM_EMAIL" == "-h" || "$FROM_EMAIL" == "--help" ]]; then
  echo "Usage: $0 [sender@email.com] [passenger@email.com]"
  echo "  sender    — SES FROM + admin ops (default: devi.dissanyake@gmail.com)"
  echo "  passenger — SES sandbox recipient for e-tickets/boarding passes (default: devi0024@yahoo.com)"
  exit 0
fi

export AWS_REGION="$REGION"

ALB="${ALB_DNS_NAME:-}"
if [[ -z "$ALB" ]]; then
  ALB=$(kubectl get ingress -n aerolink aerolink-ingress-a \
    -o jsonpath='{.status.loadBalancer.ingress[0].hostname}' 2>/dev/null || true)
fi
if [[ -z "$ALB" ]]; then
  echo "Could not read ALB from ingress. Set ALB_DNS_NAME or ensure aerolink-ingress-a exists."
  exit 1
fi

SES_TFVARS="$TF_DIR/ses.auto.tfvars"
cat > "$SES_TFVARS" <<EOF
ses_from_email       = "$FROM_EMAIL"
ses_verify_recipient = "$RECIPIENT"
EOF
echo "Wrote $SES_TFVARS"

echo "=== Terraform: SES email identities (ap-south-1) ==="
cd "$TF_DIR"
terraform apply \
  -var-file=short-run.tfvars \
  -var-file=ses.auto.tfvars \
  -var="alb_dns_name=$ALB"

echo ""
echo "=== Check verification status (must be Success before send works) ==="
aws ses get-identity-verification-attributes \
  --identities "$FROM_EMAIL" "$RECIPIENT" \
  --region "$REGION" \
  --output table

echo ""
echo "If VerificationStatus is Pending, open the AWS verification emails and click the links."
echo "Sandbox: passenger booking email must use a verified address (recipient above)."
echo "Re-run this script after verification if Terraform just created identities."

echo "=== Kubernetes: EMAIL_MODE=ses ==="
kubectl patch configmap aerolink-config -n aerolink --type merge -p "$(cat <<EOF
{
  "data": {
    "EMAIL_MODE": "ses",
    "SES_FROM_EMAIL": "$FROM_EMAIL",
    "OPS_NOTIFY_EMAIL": "$FROM_EMAIL",
    "DEFAULT_PASSENGER_EMAIL": "$RECIPIENT"
  }
}
EOF
)"

kubectl rollout restart deployment -n aerolink payment check-in

echo ""
echo "Done. After pods are Running, complete a booking/payment/check-in flow."
echo "Watch logs: kubectl logs -n aerolink deployment/payment -f"
echo "From address: $FROM_EMAIL"
