# State migration after Aurora removal — keeps existing RDS/SG/subnet group addresses.
moved {
  from = aws_security_group.aurora
  to   = aws_security_group.postgres
}

moved {
  from = aws_db_subnet_group.aurora
  to   = aws_db_subnet_group.postgres
}

moved {
  from = aws_db_instance.postgres[0]
  to   = aws_db_instance.postgres
}
