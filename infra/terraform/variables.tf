variable "project_name" {
  type    = string
  default = "aerolink"
}

variable "environment" {
  type    = string
  default = "short-run"
}

variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "domain_name" {
  type        = string
  description = "Optional custom domain for Route53 + ACM. Leave empty to use CloudFront default domain only."
  default     = ""
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "eks_node_instance_types" {
  type    = list(string)
  default = ["t3.medium"]
}

variable "eks_node_min_size" {
  type    = number
  default = 2
}

variable "eks_node_max_size" {
  type    = number
  default = 4
}

variable "eks_node_desired_size" {
  type    = number
  default = 2
}

variable "enable_dual_alb" {
  type        = bool
  description = "Two ALBs across AZ subnets (diagram shows two ALB boxes)"
  default     = true
}

variable "eks_cluster_version" {
  type        = string
  description = "EKS version supported in aws_region (1.29 is not available in ap-south-1)"
  default     = "1.30"
}

variable "opensearch_instance_type" {
  type    = string
  default = "t3.small.search"
}

variable "opensearch_instance_count" {
  type    = number
  default = 1
}

variable "lambda_source_root" {
  type        = string
  description = "Path to repo root for Lambda zip builds"
  default     = "../.."
}

variable "alb_dns_name" {
  type        = string
  description = "ALB hostname from kubectl ingress after EKS deploy"
  default     = ""
}

variable "ses_from_email" {
  type        = string
  description = "Verified SES sender (your email or domain in AWS SES)"
  default     = ""
}

variable "use_cognito_auth" {
  type        = bool
  description = "Set true only if frontend uses Cognito tokens"
  default     = false
}

variable "ses_verify_recipient" {
  type        = string
  description = "In SES sandbox, also verify this test passenger inbox"
  default     = ""
}
