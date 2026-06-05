# Task 4: Schedule/pricing sync + SQS consumers for orphan queues (booking-confirmed, seat-availability).

resource "aws_sqs_queue" "schedule_pricing" {
  name = "${var.project_name}-schedule-pricing"
}

resource "aws_sqs_queue_policy" "schedule_pricing" {
  queue_url = aws_sqs_queue.schedule_pricing.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowEventBridge"
      Effect    = "Allow"
      Principal = { Service = "events.amazonaws.com" }
      Action    = "sqs:SendMessage"
      Resource  = aws_sqs_queue.schedule_pricing.arn
      Condition = {
        ArnEquals = { "aws:SourceArn" = aws_cloudwatch_event_rule.schedule_pricing.arn }
      }
    }]
  })
}

resource "aws_cloudwatch_event_rule" "schedule_pricing" {
  name           = "${var.project_name}-schedule-pricing"
  event_bus_name = aws_cloudwatch_event_bus.main.name
  event_pattern = jsonencode({
    "detail-type" = ["SchedulePricingUpdated"]
  })
}

resource "aws_cloudwatch_event_target" "schedule_pricing_sqs" {
  rule           = aws_cloudwatch_event_rule.schedule_pricing.name
  event_bus_name = aws_cloudwatch_event_bus.main.name
  target_id      = "schedule-pricing-sqs"
  arn            = aws_sqs_queue.schedule_pricing.arn
  role_arn       = aws_iam_role.eventbridge_sqs.arn
}

data "archive_file" "booking_sync" {
  type        = "zip"
  source_dir  = "${var.lambda_source_root}/lambdas/booking-sync/dist"
  output_path = "${path.module}/build/booking-sync.zip"
}

resource "aws_lambda_function" "booking_sync" {
  function_name = "${var.project_name}-booking-sync"
  role          = aws_iam_role.lambda.arn
  handler       = "dist/index.handler"
  runtime       = "nodejs20.x"
  timeout       = 30
  memory_size   = 256

  filename         = data.archive_file.booking_sync.output_path
  source_code_hash = data.archive_file.booking_sync.output_base64sha256

  environment {
    variables = {
      API_GATEWAY_URL   = var.api_gateway_url
      INTERNAL_SYNC_KEY = var.internal_sync_key
    }
  }

  tracing_config {
    mode = "Active"
  }
}

resource "aws_lambda_event_source_mapping" "booking_confirmed" {
  event_source_arn = aws_sqs_queue.booking_confirmed.arn
  function_name    = aws_lambda_function.booking_sync.arn
  batch_size       = 10
}

resource "aws_lambda_event_source_mapping" "seat_availability" {
  event_source_arn = aws_sqs_queue.seat_changed.arn
  function_name    = aws_lambda_function.booking_sync.arn
  batch_size       = 10
}

resource "aws_lambda_event_source_mapping" "schedule_pricing" {
  event_source_arn = aws_sqs_queue.schedule_pricing.arn
  function_name    = aws_lambda_function.booking_sync.arn
  batch_size       = 10
}

resource "aws_iam_role_policy" "lambda_sqs_consumers" {
  name = "${var.project_name}-lambda-sqs-consumers"
  role = aws_iam_role.lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage",
        "sqs:GetQueueAttributes"
      ]
      Resource = [
        aws_sqs_queue.booking_confirmed.arn,
        aws_sqs_queue.seat_changed.arn,
        aws_sqs_queue.schedule_pricing.arn
      ]
    }]
  })
}
