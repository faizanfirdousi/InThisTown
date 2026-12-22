# InThisTown

A town of 50 to 80 people (up to 300), each one an AI agent with their own character, memories, relationships, money and secrets. You rule it. You don't command anyone: you announce a policy, and it spreads through the paper, speeches and gossip while each person decides for themselves what it means and what to do.

The vision is in [Govern_One_Town_PRD_and_SOP.md](Govern_One_Town_PRD_and_SOP.md), and how it works is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it

Needs Node 22.18 or newer and pnpm 10.

```sh
pnpm install
pnpm demo         # no AI: people follow a script. For looking around without spending anything
pnpm start        # real AI people, on this computer through Ollama. Free, no account
node apps/server/src/try.ts 3   # ask three residents one question, and see the answers and the cost
pnpm check        # types, all tests, browser tests
```

| Setting | Default | What it does |
|---|---|---|
| `AI_PROVIDER` | `local` | `local` (Ollama), `nvidia` (free hosted Nemotron, needs `NVIDIA_API_KEY`), `bedrock`, `aws` (Claude Platform on AWS), `anthropic` or `demo` |
| `AI_MODEL` | `qwen3.5:9b`, `nvidia/nemotron-3.5-lightning-30b-a3b`, or `claude-opus-5-6` for the paid services | `local`: any model in `ollama list`. Paid: the ones with a price in `apps/server/src/ai.ts` |
| `AI_EFFORT` | `low` | How hard each person thinks: `low`, `medium` or `high` |
| `AI_DAILY_BUDGET_USD` | `10` | Hard limit per day (UTC) for paid AI. The town rests when it is reached |
| `AI_AT_ONCE` | `2` local, `16` others | People thinking at the same time |
| `MINDS_PER_MOMENT` | `12` local, everyone (`0`) others | How many people stop to think in one moment. Fewer is faster |
| `NVIDIA_API_KEY` | none | Free key from build.nvidia.com. Settings can go in a file named `.env`, which git ignores |
| `NVIDIA_PER_MINUTE` | `36` | Calls a minute. Keep it below the limit NVIDIA shows for your account |
| `TOWN_SIZE` | `60` | For a new town, 10 to 300 |
| `SECONDS_BETWEEN_MOMENTS` | `2` local, `10` others | Pause between morning, afternoon and evening |
| `RULER_KEY` | none | Who holds it rules. Required when the server is open to a network |
| `DATA_DIR` | `data` | Where the town's history is kept |

## Put it on AWS

`deploy/aws/main.tf` sets up one container (ECS Fargate), a durable disk with backups (EFS), a load balancer and HTTPS (CloudFront). It costs money for as long as it exists. It uses Claude in Bedrock, so AWS must allow your account to use Bedrock first (`aws bedrock-runtime converse` must not answer "Operation not allowed").

```sh
cd deploy/aws && terraform init
terraform apply -target=aws_ecr_repository.town -var image_tag=v1 -var daily_budget_usd=10
REPO=$(terraform output -raw repository)
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin "${REPO%%/*}"
docker build --platform linux/amd64 -t "$REPO:v1" ../.. && docker push "$REPO:v1"
terraform apply -var image_tag=v1 -var daily_budget_usd=10
terraform output -raw ruler_key
```

Keep the Terraform state file private: it holds the ruler's key.

## Where things are

| Path | What it is |
|---|---|
| `packages/civilization` | The town: people, what each one knows, how news travels, what is possible |
| `apps/server` | Asks the AI for every person, keeps the history and the budget, serves the site |
| `apps/web` | The site |
| `packages/engine`, `apps/web/lab.html` | The Lab, an earlier version with rules instead of AI |
| `Govern one town` | The original prototype, the reference for the look. Keep it: the engine tests read it |
