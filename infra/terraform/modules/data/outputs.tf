output "rds_endpoint" {
  value = aws_db_instance.postgres.address
}

output "database_url" {
  value     = "postgresql://${var.db_username}:${var.db_password}@${aws_db_instance.postgres.address}:5432/aerolink?sslmode=no-verify"
  sensitive = true
}

output "redis_endpoint" {
  value = aws_elasticache_cluster.redis.cache_nodes[0].address
}

output "redis_url" {
  value = "redis://${aws_elasticache_cluster.redis.cache_nodes[0].address}:6379"
}

output "dynamodb_seat_holds_table" {
  value = aws_dynamodb_table.seat_holds.name
}

output "dynamodb_baggage_events_table" {
  value = aws_dynamodb_table.baggage_events.name
}

output "s3_bucket_name" {
  value = aws_s3_bucket.assets.id
}

output "postgres_security_group_id" {
  value = aws_security_group.postgres.id
}

output "redis_security_group_id" {
  value = aws_security_group.redis.id
}
