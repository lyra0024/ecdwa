output "api_endpoint" {
  value = aws_apigatewayv2_api.main.api_endpoint
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.main.id
}

output "cognito_client_id" {
  value = aws_cognito_user_pool_client.web.id
}

output "api_id" {
  value = aws_apigatewayv2_api.main.id
}

output "regional_waf_acl_arn" {
  value = aws_wafv2_web_acl.regional.arn
}

output "main_api_stage_arn" {
  value = aws_apigatewayv2_stage.main.arn
}
