resource "aws_cognito_user_pool" "main" {
  name = "${var.project_name}-${var.environment}"

  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  password_policy {
    minimum_length = 8
  }
}

resource "aws_cognito_user_pool_client" "web" {
  name         = "${var.project_name}-web"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret                      = false
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["email", "openid", "profile"]
  supported_identity_providers         = ["COGNITO"]

  callback_urls = ["http://localhost:8080", "https://localhost:8080"]
  logout_urls   = ["http://localhost:8080"]
}

resource "aws_apigatewayv2_api" "main" {
  name          = "${var.project_name}-api"
  protocol_type = "HTTP"
  description   = "AeroLink API layer — route to ALB after kubectl apply (see deploy-aws.sh)"

  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["GET", "POST", "PATCH", "OPTIONS"]
    allow_headers = ["authorization", "content-type"]
  }
}

resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.main.id
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]
  name             = "cognito-jwt"

  jwt_configuration {
    audience = [aws_cognito_user_pool_client.web.id]
    issuer   = "https://cognito-idp.${data.aws_region.current.name}.amazonaws.com/${aws_cognito_user_pool.main.id}"
  }
}

data "aws_region" "current" {}

resource "aws_apigatewayv2_stage" "main" {
  api_id      = aws_apigatewayv2_api.main.id
  name        = "$default"
  auto_deploy = true
}

# HTTP_PROXY routes to ALB — configure alb_dns_name after Ingress is ready (terraform apply -var alb_dns_name=...)
locals {
  alb_base = var.alb_dns_name != "" && var.alb_dns_name != "placeholder.local" ? "http://${var.alb_dns_name}" : ""
  public_routes = toset([
    "POST /auth/token",
    "GET /flights",
    "GET /flights/{id}",
    "GET /flights/{id}/seats",
    "GET /health",
    "GET /flights/pricing-view",
    "GET /bookings/pricing-view",
    "GET /flights/{id}/pricing-view",
    "GET /check-in/{bookingId}/baggage-status",
    "GET /observability/status",
    "GET /bookings/observability/status",
  ])
  routes = local.alb_base != "" ? {
    "POST /auth/token"        = "${local.alb_base}/auth/token"
    "GET /flights"            = "${local.alb_base}/flights"
    "GET /flights/{id}"       = "${local.alb_base}/flights/{id}"
    "GET /flights/{id}/seats" = "${local.alb_base}/flights/{id}/seats"
    "ANY /flights/{proxy+}"   = "${local.alb_base}/flights/{proxy}"
    "GET /health"             = "${local.alb_base}/health"
    "POST /bookings"          = "${local.alb_base}/bookings"
    "GET /bookings"           = "${local.alb_base}/bookings"
    "ANY /bookings/{proxy+}"  = "${local.alb_base}/bookings/{proxy}"
    "POST /payments"          = "${local.alb_base}/payments"
    "ANY /payments/{proxy+}"  = "${local.alb_base}/payments/{proxy}"
    "POST /baggage"           = "${local.alb_base}/baggage"
    "POST /check-in"          = "${local.alb_base}/check-in"
    "ANY /check-in/{proxy+}"  = "${local.alb_base}/check-in/{proxy}"
    "ANY /baggage/{proxy+}"   = "${local.alb_base}/baggage/{proxy}"
    "GET /events"             = "${local.alb_base}/events"
    "GET /flights/pricing-view"  = "${local.alb_base}/flights/pricing-view"
    "GET /bookings/pricing-view" = "${local.alb_base}/bookings/pricing-view"
    "GET /flights/{id}/pricing-view" = "${local.alb_base}/flights/{id}/pricing-view"
    "GET /check-in/{bookingId}/baggage-status" = "${local.alb_base}/check-in/{bookingId}/baggage-status"
    "GET /observability/status" = "${local.alb_base}/observability/status"
    "GET /bookings/observability/status" = "${local.alb_base}/bookings/observability/status"
  } : {}
}

resource "aws_apigatewayv2_integration" "alb" {
  for_each = local.routes

  api_id             = aws_apigatewayv2_api.main.id
  integration_type   = "HTTP_PROXY"
  integration_method = "ANY"
  integration_uri    = each.value
}

resource "aws_apigatewayv2_route" "routes" {
  for_each = local.routes

  api_id    = aws_apigatewayv2_api.main.id
  route_key = each.key
  target    = "integrations/${aws_apigatewayv2_integration.alb[each.key].id}"

  authorization_type = var.use_cognito_auth && !contains(local.public_routes, each.key) ? "JWT" : "NONE"
  authorizer_id      = var.use_cognito_auth && !contains(local.public_routes, each.key) ? aws_apigatewayv2_authorizer.cognito.id : null
}
