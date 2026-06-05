variable "project_name" { type = string }
variable "environment" { type = string }
variable "lambda_source_root" { type = string }

variable "baggage_events_table_name" {
  type        = string
  description = "DynamoDB table for baggage handler output"
}

variable "private_subnet_ids" {
  type        = list(string)
  description = "Private subnets for VPC-attached Lambdas"
  default     = []
}

variable "redis_endpoint" {
  type        = string
  description = "ElastiCache Redis hostname"
  default     = ""
}

variable "redis_security_group_id" {
  type        = string
  description = "Redis security group for Lambda ingress rule"
  default     = ""
}

variable "vpc_id" {
  type        = string
  default     = ""
}

variable "api_gateway_url" {
  type        = string
  description = "Public API Gateway base URL for sync Lambdas to call EKS services"
  default     = ""
}

variable "internal_sync_key" {
  type        = string
  description = "Shared secret for /internal/* sync routes"
  sensitive   = true
  default     = ""
}
