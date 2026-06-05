module "network" {
  source = "./modules/network"

  project_name = var.project_name
  environment  = var.environment
  vpc_cidr       = var.vpc_cidr
  aws_region     = var.aws_region
}

module "security" {
  source = "./modules/security"

  project_name = var.project_name
  environment  = var.environment
}

module "data" {
  source = "./modules/data"

  project_name          = var.project_name
  environment           = var.environment
  vpc_id                  = module.network.vpc_id
  private_subnet_ids      = module.network.private_subnet_ids
  kms_key_arn             = module.security.kms_key_arn
  db_username             = module.security.db_username
  db_password             = module.security.db_password
}

module "ecr" {
  source       = "./modules/ecr"
  project_name = var.project_name
}

module "api" {
  source = "./modules/api"

  project_name     = var.project_name
  environment      = var.environment
  alb_dns_name     = var.alb_dns_name
  alb_listener_arn = ""
  use_cognito_auth   = var.use_cognito_auth
  enable_dual_alb    = var.enable_dual_alb
  eks_cluster_name   = module.eks.cluster_name
}

module "eventing" {
  source = "./modules/eventing"

  project_name              = var.project_name
  environment               = var.environment
  lambda_source_root        = var.lambda_source_root
  baggage_events_table_name = module.data.dynamodb_baggage_events_table
  api_gateway_url           = module.api.api_endpoint
  internal_sync_key         = module.security.jwt_secret
  private_subnet_ids        = module.network.private_subnet_ids
  vpc_id                    = module.network.vpc_id
  redis_endpoint            = module.data.redis_endpoint
  redis_security_group_id   = module.data.redis_security_group_id
}

module "eks" {
  source = "./modules/eks"

  project_name        = var.project_name
  environment         = var.environment
  vpc_id              = module.network.vpc_id
  private_subnet_ids  = module.network.private_subnet_ids
  public_subnet_ids   = module.network.public_subnet_ids
  node_instance_types = var.eks_node_instance_types
  node_min_size       = var.eks_node_min_size
  node_max_size       = var.eks_node_max_size
  node_desired_size   = var.eks_node_desired_size
  enable_dual_alb     = var.enable_dual_alb
  cluster_version     = var.eks_cluster_version
}

module "edge" {
  source = "./modules/edge"

  providers = {
    aws.use1 = aws.use1
  }

  project_name = var.project_name
  environment  = var.environment
  domain_name  = var.domain_name
  api_endpoint = module.api.api_endpoint
}

module "ses" {
  count  = var.ses_from_email != "" ? 1 : 0
  source = "./modules/ses"

  project_name         = var.project_name
  ses_from_email       = var.ses_from_email
  ses_verify_recipient = var.ses_verify_recipient
}

module "observability" {
  source = "./modules/observability"

  providers = {
    aws.use1 = aws.use1
  }

  project_name              = var.project_name
  environment               = var.environment
  lambda_function_names     = module.eventing.lambda_function_names
  eks_cluster_name          = module.eks.cluster_name
  opensearch_instance_type  = var.opensearch_instance_type
  opensearch_instance_count     = var.opensearch_instance_count
  aws_region                    = var.aws_region
  baggage_sqs_queue_name        = "${var.project_name}-baggage-status"
  node_autoscaling_group_names  = module.eks.node_autoscaling_group_names
  app_iam_role_arn              = module.eks.app_role_arn
}
