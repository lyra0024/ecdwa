variable "project_name" { type = string }
variable "environment" { type = string }
variable "vpc_id" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "public_subnet_ids" { type = list(string) }
variable "node_instance_types" { type = list(string) }
variable "node_min_size" { type = number }
variable "node_max_size" { type = number }
variable "node_desired_size" { type = number }
variable "enable_dual_alb" { type = bool }

variable "cluster_version" {
  type        = string
  description = "EKS control plane version (must be supported in your region, e.g. 1.30+ in ap-south-1)"
  default     = "1.30"
}
