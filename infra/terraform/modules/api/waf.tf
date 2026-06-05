# REGIONAL scope for ALB (CLOUDFRONT scope WAF lives in module.edge).
#
# AWS WAF AssociateWebACL only supports REST API stages (/restapis/...), ALB, AppSync, etc.
# HTTP API (apigatewayv2) stage ARNs (/apis/...) are rejected — protect traffic at the ALB instead.

locals {
  waf_alb_enabled    = var.alb_dns_name != "" && var.alb_dns_name != "placeholder.local"
  alb_hostname_parts = split("-", split(".", var.alb_dns_name)[0])
  # DNS: k8s-aerolinka-d37d5f91b0-992243372... -> LB name k8s-aerolinka-d37d5f91b0 (drop trailing ELB id segment)
  alb_lb_name = join("-", slice(local.alb_hostname_parts, 0, length(local.alb_hostname_parts) - 1))
}

resource "aws_wafv2_web_acl" "regional" {
  name  = "${var.project_name}-waf-regional"
  scope = "REGIONAL"

  default_action {
    allow {}
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.project_name}WAFRegional"
    sampled_requests_enabled   = true
  }

  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "AWSManagedRulesCommonRuleSetRegional"
      sampled_requests_enabled   = true
    }
  }
}

data "aws_lb" "ingress_a" {
  count = local.waf_alb_enabled ? 1 : 0
  name  = local.alb_lb_name
}

# AWS LB controller tags stack as aerolink-b (group.name), not namespace/ingress name.
data "aws_lb" "ingress_b" {
  count = local.waf_alb_enabled && var.enable_dual_alb ? 1 : 0

  tags = {
    "ingress.k8s.aws/stack" = "aerolink-b"
    "elbv2.k8s.aws/cluster" = var.eks_cluster_name
  }
}

resource "aws_wafv2_web_acl_association" "alb_a" {
  count = length(data.aws_lb.ingress_a) > 0 ? 1 : 0

  resource_arn = data.aws_lb.ingress_a[0].arn
  web_acl_arn  = aws_wafv2_web_acl.regional.arn
}

resource "aws_wafv2_web_acl_association" "alb_b" {
  count = length(data.aws_lb.ingress_b) > 0 ? 1 : 0

  resource_arn = data.aws_lb.ingress_b[0].arn
  web_acl_arn  = aws_wafv2_web_acl.regional.arn
}
