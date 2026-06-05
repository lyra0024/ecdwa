output "cloudfront_url" {
  value       = module.edge.public_url
  description = "Public entry (Route53 or CloudFront default domain)"
}

output "api_gateway_url" {
  value = module.api.api_endpoint
}

output "payment_webhook_url" {
  value = module.eventing.payment_webhook_url
}

output "cognito_user_pool_id" {
  value = module.api.cognito_user_pool_id
}

output "cognito_client_id" {
  value = module.api.cognito_client_id
}

output "event_bus_name" {
  value = module.eventing.event_bus_name
}

output "rds_endpoint" {
  value = module.data.rds_endpoint
}

output "database_url" {
  value     = module.data.database_url
  sensitive = true
}

output "jwt_secret" {
  value     = module.security.jwt_secret
  sensitive = true
}

output "app_iam_role_arn" {
  value = module.eks.app_role_arn
}

output "ecr_repository_urls" {
  value = module.ecr.repository_urls
}

output "eks_cluster_name" {
  value = module.eks.cluster_name
}

output "eks_configure_kubectl" {
  value = "aws eks update-kubeconfig --region ${var.aws_region} --name ${module.eks.cluster_name}"
}

output "opensearch_endpoint" {
  value = module.observability.opensearch_endpoint
}

output "cloudwatch_dashboard" {
  value = module.observability.dashboard_name
}

output "sqs_queue_urls" {
  value = module.eventing.sqs_queue_urls
}

output "ses_enabled" {
  value       = var.ses_from_email != ""
  description = "True when ses_from_email is set and module.ses was applied"
}

output "ses_from_email" {
  value       = var.ses_from_email != "" ? var.ses_from_email : null
  description = "Verified SES sender (set in tfvars or ses.auto.tfvars)"
}

output "deploy_next_steps" {
  value = <<-EOT
    1. npm run build (root) && npm run build --workspace=@aerolink/* lambdas
    2. ./scripts/deploy-aws.sh
    3. kubectl apply -f k8s/
    4. terraform apply -var="alb_dns_name=$(kubectl get ingress -n aerolink aerolink-ingress -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')"
  EOT
}
