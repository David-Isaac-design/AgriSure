output "vpc_cidr" {
  description = "CIDR of the VPC used by private service ingress rules."
  value       = aws_vpc.this.cidr_block
}
