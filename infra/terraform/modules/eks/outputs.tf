output "cluster_name" {
  value = module.eks.cluster_name
}

output "cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "cluster_certificate_authority_data" {
  value = module.eks.cluster_certificate_authority_data
}

output "oidc_provider_arn" {
  value = module.eks.oidc_provider_arn
}

output "cluster_autoscaler_role_arn" {
  value = aws_iam_role.cluster_autoscaler.arn
}

output "app_role_arn" {
  value = aws_iam_role.eventbridge_put.arn
}

output "node_autoscaling_group_names" {
  value = module.eks.eks_managed_node_groups["default"].node_group_autoscaling_group_names
}
