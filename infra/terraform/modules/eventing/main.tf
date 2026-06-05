locals {
  lambdas = {
    baggage-handler = {
      handler = "dist/index.handler"
      path    = "lambdas/baggage-handler"
      env     = ["BAGGAGE_EVENTS_TABLE"]
    }
    seat-availability = {
      handler = "dist/index.handler"
      path    = "lambdas/seat-availability"
      env = ["SEAT_SNS_TOPIC_ARN"]
    }
    payment-webhook = {
      handler = "dist/index.handler"
      path    = "lambdas/payment-webhook"
      env = ["EVENT_BUS_NAME"]
    }
  }
}

resource "aws_cloudwatch_event_bus" "main" {
  name = "${var.project_name}-events"
}

resource "aws_sns_topic" "baggage" {
  name = "${var.project_name}-baggage-status"
}

resource "aws_sns_topic" "seat" {
  name = "${var.project_name}-seat-availability"
}

resource "aws_sqs_queue" "baggage_dlq" {
  name = "${var.project_name}-baggage-status-failed"
}

resource "aws_sqs_queue" "baggage" {
  name                      = "${var.project_name}-baggage-status"
  visibility_timeout_seconds = 60
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.baggage_dlq.arn
    maxReceiveCount     = 3
  })
}

resource "aws_sqs_queue" "booking_confirmed" {
  name = "${var.project_name}-booking-confirmed"
}

resource "aws_sqs_queue" "seat_changed" {
  name = "${var.project_name}-seat-availability-queue"
}

resource "aws_sqs_queue_policy" "booking_confirmed" {
  queue_url = aws_sqs_queue.booking_confirmed.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowEventBridge"
      Effect    = "Allow"
      Principal = { Service = "events.amazonaws.com" }
      Action    = "sqs:SendMessage"
      Resource  = aws_sqs_queue.booking_confirmed.arn
      Condition = {
        ArnEquals = { "aws:SourceArn" = aws_cloudwatch_event_rule.booking_confirmed.arn }
      }
    }]
  })
}

resource "aws_sns_topic_subscription" "baggage_to_sqs" {
  topic_arn = aws_sns_topic.baggage.arn
  protocol  = "sqs"
  endpoint  = aws_sqs_queue.baggage.arn
}

resource "aws_sqs_queue_policy" "baggage" {
  queue_url = aws_sqs_queue.baggage.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowSNS"
      Effect    = "Allow"
      Principal = { Service = "sns.amazonaws.com" }
      Action    = "sqs:SendMessage"
      Resource  = aws_sqs_queue.baggage.arn
      Condition = {
        ArnEquals = { "aws:SourceArn" = aws_sns_topic.baggage.arn }
      }
    }]
  })
}

resource "aws_sns_topic_subscription" "seat_to_sqs" {
  topic_arn = aws_sns_topic.seat.arn
  protocol  = "sqs"
  endpoint  = aws_sqs_queue.seat_changed.arn
}

resource "aws_sqs_queue_policy" "seat_changed" {
  queue_url = aws_sqs_queue.seat_changed.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AllowSNS"
        Effect    = "Allow"
        Principal = { Service = "sns.amazonaws.com" }
        Action    = "sqs:SendMessage"
        Resource  = aws_sqs_queue.seat_changed.arn
        Condition = {
          ArnEquals = { "aws:SourceArn" = aws_sns_topic.seat.arn }
        }
      }
    ]
  })
}

resource "aws_iam_role" "lambda" {
  name = "${var.project_name}-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "lambda_eventing" {
  name = "${var.project_name}-lambda-eventing"
  role = aws_iam_role.lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["sns:Publish"]
        Resource = [aws_sns_topic.seat.arn]
      },
      {
        Effect   = "Allow"
        Action   = ["events:PutEvents"]
        Resource = aws_cloudwatch_event_bus.main.arn
      },
      {
        Effect = "Allow"
        Action = [
          "sqs:ReceiveMessage",
          "sqs:DeleteMessage",
          "sqs:GetQueueAttributes"
        ]
        Resource = [aws_sqs_queue.baggage.arn]
      }
    ]
  })
}

data "archive_file" "lambda" {
  for_each = local.lambdas

  type        = "zip"
  source_dir  = "${var.lambda_source_root}/${each.value.path}/dist"
  output_path = "${path.module}/build/${each.key}.zip"
}

resource "aws_lambda_function" "handlers" {
  for_each = local.lambdas

  function_name = "${var.project_name}-${each.key}"
  role          = aws_iam_role.lambda.arn
  handler       = each.value.handler
  runtime       = "nodejs20.x"
  timeout       = 30
  memory_size   = 256

  filename         = data.archive_file.lambda[each.key].output_path
  source_code_hash = data.archive_file.lambda[each.key].output_base64sha256

  environment {
    variables = each.key == "baggage-handler" ? {
      BAGGAGE_EVENTS_TABLE = var.baggage_events_table_name
      API_GATEWAY_URL      = var.api_gateway_url
      INTERNAL_SYNC_KEY    = var.internal_sync_key
    } : each.key == "seat-availability" ? {
      SEAT_SNS_TOPIC_ARN        = aws_sns_topic.seat.arn
      REDIS_HOST                = var.redis_endpoint
      WEBSOCKET_API_ENDPOINT    = replace(aws_apigatewayv2_stage.websocket.invoke_url, "wss://", "https://")
    } : {
      EVENT_BUS_NAME = aws_cloudwatch_event_bus.main.name
    }
  }

  tracing_config {
    mode = "Active"
  }

  dynamic "vpc_config" {
    for_each = each.key == "seat-availability" && length(var.private_subnet_ids) > 0 ? [1] : []
    content {
      subnet_ids         = var.private_subnet_ids
      security_group_ids = [aws_security_group.lambda_vpc[0].id]
    }
  }
}

resource "aws_cloudwatch_event_rule" "baggage" {
  name           = "${var.project_name}-baggage-changed"
  event_bus_name = aws_cloudwatch_event_bus.main.name
  event_pattern = jsonencode({
    "detail-type" = ["BaggageStatusChanged"]
  })
}

resource "aws_iam_role" "eventbridge_sns" {
  name = "${var.project_name}-eventbridge-sns"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "events.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "eventbridge_sns" {
  role = aws_iam_role.eventbridge_sns.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["sns:Publish"]
      Resource = [aws_sns_topic.baggage.arn]
    }]
  })
}

resource "aws_cloudwatch_event_target" "baggage" {
  rule           = aws_cloudwatch_event_rule.baggage.name
  event_bus_name = aws_cloudwatch_event_bus.main.name
  target_id      = "baggage-sns"
  arn            = aws_sns_topic.baggage.arn
  role_arn       = aws_iam_role.eventbridge_sns.arn
}

resource "aws_lambda_event_source_mapping" "baggage_sqs" {
  event_source_arn = aws_sqs_queue.baggage.arn
  function_name    = aws_lambda_function.handlers["baggage-handler"].arn
  batch_size       = 10
}

resource "aws_iam_role_policy" "lambda_baggage_dynamodb" {
  name = "${var.project_name}-lambda-baggage-ddb"
  role = aws_iam_role.lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:PutItem"]
      Resource = "arn:aws:dynamodb:*:*:table/${var.baggage_events_table_name}"
    }]
  })
}

resource "aws_cloudwatch_event_rule" "seat" {
  name           = "${var.project_name}-seat-changed"
  event_bus_name = aws_cloudwatch_event_bus.main.name
  event_pattern = jsonencode({
    "detail-type" = ["SeatAvailabilityChanged"]
  })
}

resource "aws_cloudwatch_event_target" "seat" {
  rule           = aws_cloudwatch_event_rule.seat.name
  event_bus_name = aws_cloudwatch_event_bus.main.name
  target_id      = "seat-lambda"
  arn            = aws_lambda_function.handlers["seat-availability"].arn
}

resource "aws_lambda_permission" "seat" {
  statement_id  = "AllowEventBridgeSeat"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.handlers["seat-availability"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.seat.arn
}

resource "aws_cloudwatch_event_rule" "booking_confirmed" {
  name           = "${var.project_name}-booking-confirmed"
  event_bus_name = aws_cloudwatch_event_bus.main.name
  event_pattern = jsonencode({
    "detail-type" = ["BookingConfirmed"]
  })
}

resource "aws_cloudwatch_event_target" "booking_sqs" {
  rule           = aws_cloudwatch_event_rule.booking_confirmed.name
  event_bus_name = aws_cloudwatch_event_bus.main.name
  target_id      = "booking-sqs"
  arn            = aws_sqs_queue.booking_confirmed.arn
  role_arn       = aws_iam_role.eventbridge_sqs.arn
}

resource "aws_iam_role" "eventbridge_sqs" {
  name = "${var.project_name}-eventbridge-sqs"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "events.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "eventbridge_sqs" {
  role = aws_iam_role.eventbridge_sqs.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["sqs:SendMessage"]
      Resource = [
        aws_sqs_queue.booking_confirmed.arn,
        aws_sqs_queue.seat_changed.arn,
        aws_sqs_queue.schedule_pricing.arn
      ]
    }]
  })
}

resource "aws_apigatewayv2_api" "payment_webhook" {
  name          = "${var.project_name}-payment-webhook"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "payment_webhook" {
  api_id                 = aws_apigatewayv2_api.payment_webhook.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.handlers["payment-webhook"].invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "payment_webhook" {
  api_id    = aws_apigatewayv2_api.payment_webhook.id
  route_key = "POST /webhooks/payment"
  target    = "integrations/${aws_apigatewayv2_integration.payment_webhook.id}"
}

resource "aws_apigatewayv2_stage" "payment_webhook" {
  api_id      = aws_apigatewayv2_api.payment_webhook.id
  name        = "$default"
  auto_deploy = true
}

resource "aws_lambda_permission" "payment_webhook" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.handlers["payment-webhook"].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.payment_webhook.execution_arn}/*/*"
}
