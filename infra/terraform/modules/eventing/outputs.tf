output "event_bus_name" {
  value = aws_cloudwatch_event_bus.main.name
}

output "event_bus_arn" {
  value = aws_cloudwatch_event_bus.main.arn
}

output "payment_webhook_url" {
  value = "${aws_apigatewayv2_api.payment_webhook.api_endpoint}/webhooks/payment"
}

output "lambda_function_names" {
  value = merge(
    { for k, f in aws_lambda_function.handlers : k => f.function_name },
    {
      ws-connection = aws_lambda_function.ws_connection.function_name
      booking-sync  = aws_lambda_function.booking_sync.function_name
    }
  )
}

output "sns_topic_arns" {
  value = {
    baggage = aws_sns_topic.baggage.arn
    seat    = aws_sns_topic.seat.arn
  }
}

output "sqs_queue_urls" {
  value = {
    baggage            = aws_sqs_queue.baggage.url
    baggage_dlq        = aws_sqs_queue.baggage_dlq.url
    booking_confirmed  = aws_sqs_queue.booking_confirmed.url
    seat_availability  = aws_sqs_queue.seat_changed.url
    schedule_pricing   = aws_sqs_queue.schedule_pricing.url
  }
}

output "websocket_api_endpoint" {
  value = try(aws_apigatewayv2_stage.websocket.invoke_url, null)
}
