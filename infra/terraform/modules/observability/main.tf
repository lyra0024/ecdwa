resource "aws_cloudwatch_log_group" "eks" {
  name              = "/aws/eks/${var.eks_cluster_name}"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "lambda" {
  for_each = var.lambda_function_names

  name              = "/aws/lambda/${each.value}"
  retention_in_days = 30
}

resource "aws_cloudwatch_dashboard" "main" {
  dashboard_name = "${var.project_name}-${var.environment}"

  dashboard_body = jsonencode({
    widgets = [
      {
        type   = "text"
        x      = 0
        y      = 0
        width  = 24
        height = 2
        properties = {
          markdown = "# AeroLink Observability\nCloudWatch + X-Ray + OpenSearch (us-east-1)"
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 2
        width  = 12
        height = 6
        properties = {
          title  = "Lambda Invocations"
          region = var.aws_region
          metrics = [
            for name in values(var.lambda_function_names) :
            ["AWS/Lambda", "Invocations", "FunctionName", name]
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 2
        width  = 12
        height = 6
        properties = {
          title  = "Lambda Errors"
          region = var.aws_region
          metrics = [
            for name in values(var.lambda_function_names) :
            ["AWS/Lambda", "Errors", "FunctionName", name]
          ]
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 8
        width  = 12
        height = 6
        properties = {
          title  = "Booking service — custom metric"
          region = var.aws_region
          metrics = [
            ["AeroLink/Booking", "BookingsCreated", { stat = "Sum", period = 300 }]
          ]
        }
      }
    ]
  })
}

data "aws_caller_identity" "current" {}

resource "aws_opensearch_domain" "main" {
  provider = aws.use1

  domain_name    = "${var.project_name}-${var.environment}"
  engine_version = "OpenSearch_2.11"

  cluster_config {
    instance_type  = var.opensearch_instance_type
    instance_count = var.opensearch_instance_count
    zone_awareness_enabled = false
  }

  ebs_options {
    ebs_enabled = true
    volume_size = 10
  }

  encrypt_at_rest {
    enabled = true
  }

  node_to_node_encryption {
    enabled = true
  }

  domain_endpoint_options {
    enforce_https = true
  }

  advanced_security_options {
    enabled                        = false
    internal_user_database_enabled = false
  }
}

resource "aws_opensearch_domain_policy" "app" {
  count      = var.app_iam_role_arn != "" ? 1 : 0
  provider   = aws.use1
  domain_name = aws_opensearch_domain.main.domain_name

  access_policies = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = { AWS = var.app_iam_role_arn }
      Action = [
        "es:ESHttpGet",
        "es:ESHttpPut",
        "es:ESHttpPost",
        "es:ESHttpHead"
      ]
      Resource = "arn:aws:es:us-east-1:${data.aws_caller_identity.current.account_id}:domain/${aws_opensearch_domain.main.domain_name}/*"
    }]
  })
}

resource "aws_cloudwatch_metric_alarm" "baggage_sqs_depth" {
  count = var.baggage_sqs_queue_name != "" ? 1 : 0

  alarm_name          = "${var.project_name}-baggage-sqs-depth"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "ApproximateNumberOfMessagesVisible"
  namespace           = "AWS/SQS"
  period              = 300
  statistic           = "Average"
  threshold           = 100
  alarm_description   = "Baggage SQS queue depth > 100"

  dimensions = {
    QueueName = var.baggage_sqs_queue_name
  }
}

resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  for_each = var.lambda_function_names

  alarm_name          = "${each.value}-error-rate"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "Errors"
  namespace           = "AWS/Lambda"
  period              = 300
  statistic           = "Sum"
  threshold           = 5
  alarm_description   = "Lambda error count > 5 per 5 minutes"

  dimensions = {
    FunctionName = each.value
  }
}

resource "aws_cloudwatch_metric_alarm" "eks_node_cpu" {
  for_each = toset(var.node_autoscaling_group_names)

  alarm_name          = "${var.project_name}-asg-cpu-${replace(each.value, "/", "-")}"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "EKS node ASG CPU > 80%"

  dimensions = {
    AutoScalingGroupName = each.value
  }
}

resource "aws_cloudwatch_log_resource_policy" "opensearch" {
  policy_name = "${var.project_name}-logs"

  policy_document = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = { Service = "logs.${var.aws_region}.amazonaws.com" }
      Action = ["logs:PutLogEvents", "logs:CreateLogStream"]
      Resource = "*"
    }]
  })
}
