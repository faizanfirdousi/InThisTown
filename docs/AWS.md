# Running it on AWS

> **Not tried on a real account yet.** `deploy/aws/main.tf` is written, but nobody has run it from start to finish. It costs money for as long as it exists, and the AI costs extra.

It describes one container (ECS Fargate), a durable disk with backups (EFS), a load balancer and HTTPS (CloudFront). People think with Claude in Amazon Bedrock, so your account must be allowed to use it.

```sh
cd deploy/aws && terraform init
terraform apply -target=aws_ecr_repository.town -var image_tag=v1 -var daily_budget_usd=10
REPO=$(terraform output -raw repository)
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin "${REPO%%/*}"
docker build --platform linux/amd64 -t "$REPO:v1" ../.. && docker push "$REPO:v1"
terraform apply -var image_tag=v1 -var daily_budget_usd=10 -var town_size=60
terraform output -raw ruler_key
```

- `daily_budget_usd` is the most the town may spend on AI in a day.
- Without `town_size`, the town gets 250 people, and more people cost more.
- Keep the Terraform state file private. It holds the ruler's key.
- The town must never run twice at once, because two servers would write two histories.
- To stop paying, run `terraform destroy` with the same settings. This also deletes the town, so copy it first.
