# One town on AWS: a single small container, its history on a durable disk, HTTPS in front.
# It must never run twice at once, because two servers would write two histories.
terraform {
  required_version = ">= 1.6"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}
variable "region" {
  type    = string
  default = "us-east-1"
}
variable "image_tag" {
  type        = string
  description = "Tag of the image pushed to the repository this creates"
}
variable "daily_budget_usd" {
  type        = number
  description = "The most the town may spend on AI in a day (UTC)"
}
variable "model" {
  type    = string
  default = "claude-opus-5-6"
}
variable "town_size" {
  type    = number
  default = 250
}

provider "aws" {
  region = var.region
  default_tags { tags = { project = "inthistown" } }
}
data "aws_caller_identity" "me" {}
data "aws_vpc" "main" { default = true }
data "aws_subnets" "main" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.main.id]
  }
  filter {
    name   = "default-for-az"
    values = ["true"]
  }
}
data "aws_ec2_managed_prefix_list" "cloudfront" { name = "com.amazonaws.global.cloudfront.origin-facing" }
locals {
  name    = "inthistown"
  subnets = slice(sort(data.aws_subnets.main.ids), 0, 2)
}

resource "aws_ecr_repository" "town" {
  name                 = local.name
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
}
resource "random_password" "ruler" {
  length  = 32
  special = false
}
resource "random_password" "origin" {
  length  = 32
  special = false
}
resource "aws_ssm_parameter" "ruler" {
  name  = "/${local.name}/ruler-key"
  type  = "SecureString"
  value = random_password.ruler.result
}
resource "aws_cloudwatch_log_group" "town" {
  name              = "/${local.name}"
  retention_in_days = 30
}

# ---------------------------------------------------------------- who may reach what
resource "aws_security_group" "door" {
  name_prefix = "${local.name}-door-"
  vpc_id      = data.aws_vpc.main.id
  ingress {
    description     = "Only CloudFront"
    from_port       = 80
    to_port         = 80
    protocol        = "tcp"
    prefix_list_ids = [data.aws_ec2_managed_prefix_list.cloudfront.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = [data.aws_vpc.main.cidr_block]
  }
}
resource "aws_security_group" "town" {
  name_prefix = "${local.name}-town-"
  vpc_id      = data.aws_vpc.main.id
  ingress {
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.door.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_security_group" "disk" {
  name_prefix = "${local.name}-disk-"
  vpc_id      = data.aws_vpc.main.id
  ingress {
    from_port       = 2049
    to_port         = 2049
    protocol        = "tcp"
    security_groups = [aws_security_group.town.id]
  }
}

# ---------------------------------------------------------------- the town's memory
resource "aws_efs_file_system" "town" {
  encrypted = true
  lifecycle { prevent_destroy = true }
}
resource "aws_efs_backup_policy" "town" {
  file_system_id = aws_efs_file_system.town.id
  backup_policy { status = "ENABLED" }
}
resource "aws_efs_mount_target" "town" {
  count           = 2
  file_system_id  = aws_efs_file_system.town.id
  subnet_id       = local.subnets[count.index]
  security_groups = [aws_security_group.disk.id]
}
resource "aws_efs_access_point" "town" {
  file_system_id = aws_efs_file_system.town.id
  posix_user {
    uid = 1000
    gid = 1000
  }
  root_directory {
    path = "/town"
    creation_info {
      owner_uid   = 1000
      owner_gid   = 1000
      permissions = "0700"
    }
  }
}

# ---------------------------------------------------------------- what the container may do
data "aws_iam_policy_document" "ecs" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}
resource "aws_iam_role" "start" {
  name_prefix        = "${local.name}-start-"
  assume_role_policy = data.aws_iam_policy_document.ecs.json
}
resource "aws_iam_role_policy_attachment" "start" {
  role       = aws_iam_role.start.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}
resource "aws_iam_role_policy" "start" {
  role   = aws_iam_role.start.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Action = "ssm:GetParameters", Resource = aws_ssm_parameter.ruler.arn }] })
}
resource "aws_iam_role" "town" {
  name_prefix        = "${local.name}-town-"
  assume_role_policy = data.aws_iam_policy_document.ecs.json
}
resource "aws_iam_role_policy" "town" {
  role = aws_iam_role.town.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = "bedrock:InvokeModel", Resource = [
      "arn:aws:bedrock:${var.region}:${data.aws_caller_identity.me.account_id}:inference-profile/global.anthropic.${var.model}",
      "arn:aws:bedrock:*::foundation-model/anthropic.${var.model}"
    ] },
    { Effect = "Allow", Action = ["elasticfilesystem:ClientMount", "elasticfilesystem:ClientWrite"], Resource = aws_efs_file_system.town.arn }
  ] })
}

# ---------------------------------------------------------------- the server
resource "aws_ecs_cluster" "town" { name = local.name }
resource "aws_ecs_task_definition" "town" {
  family                   = local.name
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 512
  memory                   = 1024
  execution_role_arn       = aws_iam_role.start.arn
  task_role_arn            = aws_iam_role.town.arn
  runtime_platform {
    cpu_architecture        = "X86_64"
    operating_system_family = "LINUX"
  }
  volume {
    name = "data"
    efs_volume_configuration {
      file_system_id     = aws_efs_file_system.town.id
      transit_encryption = "ENABLED"
      authorization_config {
        access_point_id = aws_efs_access_point.town.id
        iam             = "ENABLED"
      }
    }
  }
  container_definitions = jsonencode([{
    name         = "town"
    image        = "${aws_ecr_repository.town.repository_url}:${var.image_tag}"
    essential    = true
    stopTimeout  = 60
    portMappings = [{ containerPort = 8080 }]
    mountPoints  = [{ sourceVolume = "data", containerPath = "/data" }]
    secrets      = [{ name = "RULER_KEY", valueFrom = aws_ssm_parameter.ruler.arn }]
    environment = [
      { name = "AI_PROVIDER", value = "bedrock" }, { name = "AI_MODEL", value = var.model }, { name = "AWS_REGION", value = var.region },
      { name = "AI_DAILY_BUDGET_USD", value = tostring(var.daily_budget_usd) }, { name = "TOWN_SIZE", value = tostring(var.town_size) }
    ]
    logConfiguration = { logDriver = "awslogs", options = { awslogs-group = aws_cloudwatch_log_group.town.name, awslogs-region = var.region, awslogs-stream-prefix = "town" } }
  }])
}
resource "aws_ecs_service" "town" {
  name                               = local.name
  cluster                            = aws_ecs_cluster.town.id
  task_definition                    = aws_ecs_task_definition.town.arn
  launch_type                        = "FARGATE"
  desired_count                      = 1
  deployment_minimum_healthy_percent = 0 # stop the old one before starting the new one
  deployment_maximum_percent         = 100
  availability_zone_rebalancing      = "DISABLED" # it would start a second one first
  health_check_grace_period_seconds  = 120
  network_configuration {
    subnets          = local.subnets
    security_groups  = [aws_security_group.town.id]
    assign_public_ip = true # to reach the AI service without paying for a NAT gateway. Nothing can come in this way.
  }
  load_balancer {
    target_group_arn = aws_lb_target_group.town.arn
    container_name   = "town"
    container_port   = 8080
  }
  depends_on = [aws_lb_listener.town, aws_efs_mount_target.town]
}

# ---------------------------------------------------------------- the way in
resource "aws_lb" "town" {
  name               = local.name
  load_balancer_type = "application"
  subnets            = local.subnets
  security_groups    = [aws_security_group.door.id]
  idle_timeout       = 120
}
resource "aws_lb_target_group" "town" {
  name                 = local.name
  port                 = 8080
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = data.aws_vpc.main.id
  deregistration_delay = 10
  health_check { path = "/healthz" }
}
resource "aws_lb_listener" "town" {
  load_balancer_arn = aws_lb.town.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "text/plain"
      status_code  = "403"
    }
  }
}
resource "aws_lb_listener_rule" "town" { # other people's CloudFront sites could reach the door, but don't know the password
  listener_arn = aws_lb_listener.town.arn
  condition {
    http_header {
      http_header_name = "X-Origin-Key"
      values           = [random_password.origin.result]
    }
  }
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.town.arn
  }
}
data "aws_cloudfront_cache_policy" "off" { name = "Managed-CachingDisabled" }
data "aws_cloudfront_cache_policy" "on" { name = "Managed-CachingOptimized" }
data "aws_cloudfront_origin_request_policy" "all" { name = "Managed-AllViewerExceptHostHeader" }
resource "aws_cloudfront_distribution" "town" {
  enabled         = true
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = "PriceClass_100"
  origin {
    origin_id   = "town"
    domain_name = aws_lb.town.dns_name
    custom_header {
      name  = "X-Origin-Key"
      value = random_password.origin.result
    }
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
      origin_read_timeout    = 60
    }
  }
  default_cache_behavior {
    target_origin_id         = "town"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.off.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all.id
  }
  ordered_cache_behavior {
    path_pattern           = "/assets/*"
    target_origin_id       = "town"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    cache_policy_id        = data.aws_cloudfront_cache_policy.on.id
    compress               = true
  }
  restrictions {
    geo_restriction { restriction_type = "none" }
  }
  viewer_certificate { cloudfront_default_certificate = true }
}

output "site" { value = "https://${aws_cloudfront_distribution.town.domain_name}" }
output "repository" { value = aws_ecr_repository.town.repository_url }
output "ruler_key" {
  value     = random_password.ruler.result
  sensitive = true
}
