project_name              = "aerolink"
environment               = "short-run"
aws_region                = "ap-south-1"
domain_name               = ""
# AWS Free Plan: only free-tier-eligible types (t3.medium is blocked in ap-south-1)
eks_node_instance_types   = ["t3.medium"]
eks_node_min_size         = 2
eks_node_max_size         = 6
eks_node_desired_size     = 2
enable_dual_alb           = true
use_cognito_auth          = false
eks_cluster_version       = "1.30"
opensearch_instance_type  = "t3.small.search"
opensearch_instance_count = 1

# SES — run: ./scripts/enable-ses.sh your@email.com [sandbox-recipient@email.com]
# Or copy ses.tfvars.example → ses.auto.tfvars and terraform apply with -var-file=ses.auto.tfvars
# ses_from_email       = "you@yourdomain.com"
# ses_verify_recipient = "you@yourdomain.com"
