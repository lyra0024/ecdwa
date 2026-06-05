output "dashboard_name" {
  value = aws_cloudwatch_dashboard.main.dashboard_name
}

output "opensearch_endpoint" {
  value = aws_opensearch_domain.main.endpoint
}

output "opensearch_domain_name" {
  value = aws_opensearch_domain.main.domain_name
}
