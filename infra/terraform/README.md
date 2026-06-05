# AeroLink Terraform (diagram-identical)

Provisions the AWS architecture from your draw.io diagram (default region **ap-south-1** in `short-run.tfvars`; OpenSearch in **us-east-1**).

## Prerequisites

- AWS CLI configured (`aws sts get-caller-identity`)
- Terraform >= 1.5
- Docker
- kubectl
- **AWS Load Balancer Controller** on EKS (install after cluster creation)

## 4–5 day run

```bash
# From repo root
chmod +x scripts/deploy-aws.sh
./scripts/deploy-aws.sh
```

Or step by step:

```bash
cd infra/terraform
terraform init
terraform apply -var-file=short-run.tfvars
```

## After apply

1. Install [AWS Load Balancer Controller](https://kubernetes-sigs.github.io/aws-load-balancer-controller/) on the cluster
2. Push images & apply manifests (see `scripts/deploy-aws.sh`)
3. Second apply with ALB DNS:  
   `terraform apply -var-file=short-run.tfvars -var="alb_dns_name=<alb-hostname>"`

## Teardown (important)

```bash
cd infra/terraform
terraform destroy -var-file=short-run.tfvars
```

## Diagram checklist

See [diagram-checklist.md](./diagram-checklist.md) — tick each diagram component against `terraform output`.

## Archived (replaced)

- `infra/archive/template.yaml` — former SAM template
- `infra/archive/eksctl-cluster.yaml` — former eksctl config
