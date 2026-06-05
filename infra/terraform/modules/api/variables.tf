variable "project_name" { type = string }
variable "environment" { type = string }
variable "alb_dns_name" {
  type    = string
  default = ""
}
variable "alb_listener_arn" {
  type    = string
  default = ""
}

variable "use_cognito_auth" {
  type        = bool
  description = "false = use same JWT as local demo through API Gateway"
  default     = false
}

variable "enable_dual_alb" {
  type        = bool
  description = "Associate regional WAF with second ingress ALB (aerolink-ingress-b)"
  default     = false
}

variable "eks_cluster_name" {
  type        = string
  description = "EKS cluster name for ALB tag lookup (ingress-b)"
  default     = ""
}
