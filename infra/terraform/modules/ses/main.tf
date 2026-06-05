resource "aws_ses_email_identity" "from" {
  email = var.ses_from_email
}

resource "aws_ses_email_identity" "test_recipient" {
  count = var.ses_verify_recipient != "" ? 1 : 0
  email = var.ses_verify_recipient
}
