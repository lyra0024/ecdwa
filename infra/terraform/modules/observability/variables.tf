variable "project_name" { type = string }
variable "environment" { type = string }
variable "aws_region" { type = string }
variable "lambda_function_names" { type = map(string) }
variable "eks_cluster_name" { type = string }
variable "opensearch_instance_type" { type = string }
variable "opensearch_instance_count" { type = number }

variable "baggage_sqs_queue_name" {
  type        = string
  description = "Primary baggage SQS queue name for depth alarm"
  default     = ""
}

variable "node_autoscaling_group_names" {
  type        = list(string)
  description = "EKS managed node group ASG names"
  default     = []
}

variable "app_iam_role_arn" {
  type        = string
  description = "EKS app IRSA role allowed to write OpenSearch analytics"
  default     = ""
}
