# Diagram → Terraform checklist

| Diagram label | Terraform resource / output |
|---------------|----------------------------|
| Route 53 | `module.edge` (optional if `domain_name` set) |
| CloudFront | `aws_cloudfront_distribution.main` |
| AWS WAF | CloudFront: `aws_wafv2_web_acl.cloudfront`; regional: `aws_wafv2_web_acl.regional` on EKS ALB (HTTP API stages are not WAF-associable) |
| AWS Shield | Shield Standard (automatic on CloudFront) |
| ACM | `aws_acm_certificate.cloudfront` (if domain set) |
| VPC / 2 AZ | `module.network` |
| Internet gateway | VPC module IGW |
| NAT gateway ×2 | VPC module NAT (HA) |
| S3 | `aws_s3_bucket.assets` |
| API Gateway | `module.api` + payment webhook API in `module.eventing` |
| Cognito | `aws_cognito_user_pool` |
| KMS | `aws_kms_key.main` |
| Secrets Manager | `aws_secretsmanager_secret.*` |
| ALB ×2 | `k8s/ingress.yaml` groups `aerolink-a` / `aerolink-b` |
| EKS | `module.eks` |
| 5 microservices | `k8s/services.yaml` |
| HPA | `k8s/hpa.yaml` |
| Cluster Autoscaler | IAM role `cluster_autoscaler` + Helm (install post-apply) |
| RDS PostgreSQL (db.t4g.micro) | `aws_db_instance.postgres` — subnet group spans both AZs |
| ElastiCache | `aws_elasticache_cluster.redis` |
| DynamoDB | `aws_dynamodb_table.seat_holds`, `baggage_events` |
| EventBridge | `aws_cloudwatch_event_bus.main` |
| 5 Lambdas (all labelled on diagram) | **baggage-handler** (SQS→DynamoDB), **seat-availability** (EventBridge→Redis/WS), **payment-webhook** (Stripe HTTP API), **booking-sync** (SQS→booking internal API), **ws-connection** (WebSocket $connect) |
| X-Ray (EKS demo) | **booking** + `k8s/xray-daemon.yaml`; Lambdas `tracing_config` Active |
| OpenSearch analytics | Booking → index `aerolink-events`; IAM on app IRSA role |
| CloudWatch custom metrics | `AeroLink/Booking` `BookingsCreated` from booking service |
| SNS | `aws_sns_topic.baggage`, `seat` — baggage via EventBridge target |
| SQS + DLQ | baggage → baggage-handler → check-in sync; `booking-confirmed` + `seat-availability-queue` + `schedule-pricing` → `booking-sync` Lambda |
| Real-time sync | `SchedulePricingUpdated` / `SeatAvailabilityChanged` / `BookingConfirmed` → booking `flight_pricing_view`; baggage → check-in `baggage_status_sync` |
| Circuit breaker | `@aerolink/shared` `resilientFetch` + `CircuitBreaker` on booking/payment/check-in HTTP |
| Stripe / PaymentSucceeded | `payment_webhook` Lambda + API route |
| CloudWatch | `aws_cloudwatch_dashboard.main` |
| X-Ray | Lambda `tracing_config` Active |
| OpenSearch (us-east-1) | `aws_opensearch_domain.main` (provider `use1`) |
| ECR | `module.ecr` |
| SES (email) | `module.ses` when `ses_from_email` set — `./scripts/enable-ses.sh` |

Verify: `terraform output` after apply.
