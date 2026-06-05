variable "project_name" { type = string }
variable "services" {
  type    = list(string)
  default = ["flight-ops", "booking", "payment", "check-in", "baggage", "gateway"]
}
