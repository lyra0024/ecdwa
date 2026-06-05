resource "aws_security_group" "lambda_vpc" {
  count = length(var.private_subnet_ids) > 0 ? 1 : 0

  name        = "${var.project_name}-lambda-vpc"
  description = "VPC Lambdas (seat-availability, ws-connection)"
  vpc_id      = var.vpc_id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group_rule" "redis_from_lambda" {
  count = length(var.private_subnet_ids) > 0 && var.redis_security_group_id != "" ? 1 : 0

  type                     = "ingress"
  from_port                = 6379
  to_port                  = 6379
  protocol                 = "tcp"
  security_group_id        = var.redis_security_group_id
  source_security_group_id = aws_security_group.lambda_vpc[0].id
}

resource "aws_iam_role_policy_attachment" "lambda_vpc" {
  count = length(var.private_subnet_ids) > 0 ? 1 : 0

  role       = aws_iam_role.lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

resource "aws_iam_role_policy" "lambda_seat_redis_ws" {
  count = length(var.private_subnet_ids) > 0 ? 1 : 0

  name = "${var.project_name}-lambda-seat-redis-ws"
  role = aws_iam_role.lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "elasticache:Connect"
        ]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["execute-api:ManageConnections"]
        Resource = "arn:aws:execute-api:*:*:${aws_apigatewayv2_api.websocket.id}/${aws_apigatewayv2_stage.websocket.name}/POST/@connections/*"
      }
    ]
  })
}

resource "aws_apigatewayv2_api" "websocket" {
  name                       = "${var.project_name}-seat-ws"
  protocol_type              = "WEBSOCKET"
  route_selection_expression = "$request.body.action"
}

resource "aws_apigatewayv2_stage" "websocket" {
  api_id      = aws_apigatewayv2_api.websocket.id
  name        = "v1"
  auto_deploy = true
}

resource "aws_apigatewayv2_integration" "ws_connect" {
  api_id           = aws_apigatewayv2_api.websocket.id
  integration_type = "AWS_PROXY"
  integration_uri  = aws_lambda_function.ws_connection.invoke_arn
}

resource "aws_apigatewayv2_route" "ws_connect" {
  api_id    = aws_apigatewayv2_api.websocket.id
  route_key = "$connect"
  target    = "integrations/${aws_apigatewayv2_integration.ws_connect.id}"
}

resource "aws_apigatewayv2_route" "ws_disconnect" {
  api_id    = aws_apigatewayv2_api.websocket.id
  route_key = "$disconnect"
  target    = "integrations/${aws_apigatewayv2_integration.ws_connect.id}"
}

resource "aws_lambda_function" "ws_connection" {
  function_name = "${var.project_name}-ws-connection"
  role          = aws_iam_role.lambda.arn
  handler       = "dist/index.handler"
  runtime       = "nodejs20.x"
  timeout       = 30
  memory_size   = 128

  filename         = data.archive_file.ws_connection.output_path
  source_code_hash = data.archive_file.ws_connection.output_base64sha256

  environment {
    variables = {
      REDIS_HOST = var.redis_endpoint
    }
  }

  dynamic "vpc_config" {
    for_each = length(var.private_subnet_ids) > 0 ? [1] : []
    content {
      subnet_ids         = var.private_subnet_ids
      security_group_ids = [aws_security_group.lambda_vpc[0].id]
    }
  }

  tracing_config {
    mode = "Active"
  }
}

data "archive_file" "ws_connection" {
  type        = "zip"
  source_dir  = "${var.lambda_source_root}/lambdas/ws-connection/dist"
  output_path = "${path.module}/build/ws-connection.zip"
}

resource "aws_lambda_permission" "ws_connect" {
  statement_id  = "AllowAPIGatewayWS"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.ws_connection.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.websocket.execution_arn}/*"
}

