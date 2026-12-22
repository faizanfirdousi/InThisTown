# Local models and settings

InThisTown talks to [Ollama](https://ollama.com) on your computer. The steps to start are in the [README](../README.md#run-it-with-your-own-local-model).

## Choosing a model

Any chat model in Ollama can be used, because Ollama holds each answer to the shape the town needs. How well people think depends on the model.

| Model | Download | Tried on | One person's answer | What to expect |
|---|---|---|---|---|
| `qwen3.5:9b` (default) | 6.6 GB | Laptop RTX 4060, 8 GB | Most took 2 to 12 seconds | People stay in character. Sometimes misreads rules about money |
| `qwen2.5:1.5b-instruct` | 1 GB | The same | About 2 seconds | Works, but only tested on one person. Weaker answers |

These are the only two models tried so far. As a rough guide, pick a model whose download is at least 1 to 2 GB smaller than your graphics card's memory. A larger one runs partly on the processor and is much slower.

With the default model and 60 people, a day in the town took about 5 minutes on that laptop.

## Making it faster

- Use **Fast forward** for days you don't need to watch.
- Let fewer people think in each moment: `MINDS_PER_MOMENT=6`.
- Make a smaller town: `TOWN_SIZE=30`.
- Use a smaller model.
- Check `ollama ps`. It should say `100% GPU`.

## Settings

Put settings in a file named `.env` in the project folder, one per line. Git ignores this file.

```sh
AI_MODEL=qwen3.5:9b
TOWN_SIZE=40
MINDS_PER_MOMENT=8
```

| Setting | Default | What it does |
|---|---|---|
| `AI_PROVIDER` | `local` | `local`, `demo` (scripted, no AI), `nvidia`, `bedrock`, `aws` or `anthropic` |
| `AI_MODEL` | `qwen3.5:9b` for `local` | The model's name, as `ollama list` shows it |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama is, if it runs on another computer |
| `AI_AT_ONCE` | `2` local, `16` others | How many people think at the same time |
| `MINDS_PER_MOMENT` | `12` local and demo, `0` others | How many people think in one moment. `0` means everyone |
| `SECONDS_BETWEEN_MOMENTS` | `2` local, `10` others | The pause between morning, afternoon and evening |
| `TOWN_SIZE` | `60` | People in a new town, 10 to 300 |
| `TOWN_SEED` | `7` | Another number gives a first town with other people |
| `DATA_DIR` | `data` | Where towns are saved |
| `HOST`, `PORT` | `127.0.0.1`, `8787` | Where the page is served |
| `RULER_KEY` | none | A password of 16 or more characters. Required when `HOST` is open to a network |

`TOWN_SIZE` and `TOWN_SEED` only count when a new town begins.

### Models that run online

These send each person's character and situation to that company.

| Provider | Needs | Cost |
|---|---|---|
| `nvidia` | `NVIDIA_API_KEY` from build.nvidia.com | Free within NVIDIA's limits. `NVIDIA_PER_MINUTE` (default `36`) sets the pace |
| `anthropic` | Anthropic sign-in or `ANTHROPIC_API_KEY` | Paid |
| `bedrock`, `aws` | AWS sign-in and `AWS_REGION` (`bedrock` uses `eu-west-1` if it is missing) | Paid |

For paid models, `AI_DAILY_BUDGET_USD` (default `10`) is a hard limit per day. `AI_EFFORT` is `low`, `medium` or `high`. Only models with a price in `apps/server/src/ai.ts` can be used, because the budget couldn't be kept otherwise.

## Fixing problems

| What you see | What to do |
|---|---|
| "Ollama can't be reached" | Start the Ollama app, or run `ollama serve` |
| "Ollama doesn't have the model" | Run `ollama pull` with that name |
| A new model gives no answer | The old one may still fill the graphics memory. Stop the town, run `ollama ps`, then `ollama stop` with the old model's name |
| Very slow | Run `ollama ps`. If it doesn't say `100% GPU`, use a smaller model |
| "address already in use" | The town is already running, or another program uses the port. Set `PORT=8790` |
| A rule does something strange | The model misread it. Remove it under Rules, and write it again with clear numbers |
| Want to start over completely | Press **Reset**. The old town is kept |

## Run it in Docker

This runs the scripted town. The town is saved in the volume `town`.

```sh
docker build -t inthistown .
docker run -d --name inthistown -p 127.0.0.1:8080:8080 -v town:/data \
  -e AI_PROVIDER=demo -e RULER_KEY=choose-a-long-password inthistown
```

Open http://127.0.0.1:8080. For real AI people on Linux, where Ollama runs on the same computer:

```sh
docker run -d --name inthistown --network host -v town:/data \
  -e HOST=127.0.0.1 -e PORT=8787 inthistown
```
