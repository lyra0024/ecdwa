variable "project_name" { type = string }
variable "ses_from_email" { type = string }
variable "ses_verify_recipient" {
  type        = string
  description = "Optional: verify passenger test email in SES sandbox"
  default     = ""
}
