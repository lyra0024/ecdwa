output "from_email" {
  value = aws_ses_email_identity.from.email
}

output "verified_recipient" {
  value = var.ses_verify_recipient != "" ? var.ses_verify_recipient : null
}
