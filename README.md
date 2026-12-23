# InThisTown

**Rule a small town where every person is an AI.** You write a rule in your own words. The news spreads by paper, speech and gossip, and each person decides for themselves what to do about it. They can obey, lie, protest, steal, help each other or leave. They also get sudden urges, and may rob a shop, start a fight, kill, do something wild in public, make something new or choose a big goal for their life. Nobody tells them to: an urge is a push, and each AI person gives in or doesn't. They have parents, children and grandparents in the town, so a rule hits whole families. Couples form, babies are born, old people die, and families mourn and inherit.

It runs on your own computer with a free local model. No account, no API key, no bill.

![The town: a map with people on it, and a list of things that need your attention](docs/images/town.png)

## What makes it different

- **You don't control anyone.** Tax the shops, and an official has to go and collect the money. The owner may pay, lie or offer a bribe. The official may be honest or not.
- **You get reports, not the truth.** The server leaves out what the ruler can't know, and you can look into what seems strange.
- **AI decides, code controls.** An AI chooses what a person thinks, says and tries. Fixed code decides what is possible: nobody can spend money they don't have.
- **People build things you didn't plan.** They open shops, start unions and gangs, lend money, break promises, go on strike and ask you for rules. Each result has reasons you can look up.
- **Life changes them.** A robbery or a kept promise can change what someone believes. The old belief, the new one and the cause are all written down.
- **Nothing is lost.** Every decision is saved, so a town can be rebuilt exactly, or copied from any day to see what would have happened with another rule.
- **No political idea is built in.** You can try councils, elections, shared ownership or one-person rule. None has a hidden bonus or penalty.

It is a story to think with. It is not evidence about real people.

## Try it in two minutes, without AI

You need [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22.18 or newer, and pnpm 10. On Windows, use [WSL](https://learn.microsoft.com/windows/wsl/install).

```sh
npm install -g pnpm@10.29.3
git clone https://github.com/faizanfirdousi/InThisTown.git
cd InThisTown
pnpm install
pnpm demo
```

Open **http://127.0.0.1:8787** and press **Play**. In this mode people follow a script. It is good for looking around.

## Run it with your own local model

**1. Install [Ollama](https://ollama.com/download)** and make sure it is running.

**2. Download a model.** The default is about 6.6 GB and fits a graphics card with 8 GB of memory:

```sh
ollama pull qwen3.5:9b
```

**3. Test it on one person.** You should see a character, then their thoughts and plans as JSON:

```sh
pnpm ask 1
```

**4. Start the town**, open http://127.0.0.1:8787 and press **Play**:

```sh
pnpm start
```

**To use another model**, download it and put its name in a file called `.env` in the project folder:

```sh
ollama pull your-model:tag
echo "AI_MODEL=your-model:tag" >> .env
pnpm ask 1
pnpm start
```

Small models are fast but understand less. [Local models](docs/LOCAL-MODELS.md) explains how to choose one, make the town faster and fix common problems.

## How to play

1. Press **Write a rule** and type it in plain words, such as "Shops must give 20% of what they take in to the town".
2. **Check** what the town understood. A small model can get a rule wrong, so read this step.
3. Choose how people hear about it, and tell the town.
4. Watch what happens. Open a report, look into it, or ask anyone a question.
5. Press **Fast forward** to pass 1 to 30 days in seconds without AI. Press **Reset** to start again.

| Check a rule before it counts | Look into a report |
|---|---|
| ![The town shows what it understood from a rule](docs/images/check.png) | ![A report about one shop](docs/images/report.png) |

The [player's guide](docs/GUIDE.md) explains every page and everything a rule can change.

## How it works

```mermaid
flowchart LR
  R[You] -->|a rule| T[Town]
  T -->|only what this person knows| M[One AI call per person]
  M -->|thoughts, words, actions| C{Possible?}
  C -->|yes| T
  T --> J[(Journal)]
  T --> K{Can the ruler know this?}
  K -->|yes| S[Web page]
```

| Part | Built with |
|---|---|
| The town and its rules: `packages/civilization` | TypeScript, Zod |
| The server: `apps/server` | Node.js without a web framework |
| The web page: `apps/web` | React, Vite, hand-made SVG |
| The AI | Ollama by default. NVIDIA, Amazon Bedrock and Anthropic also have adapters |
| Tests | Vitest, Playwright and axe, on desktop, phone and Firefox |

An earlier version without AI, called the Lab, is still here in `packages/engine`, at `/lab.html`. `Govern one town` is the first prototype, which the Lab's tests compare against.

## Documentation

| Read this | To learn |
|---|---|
| [Player's guide](docs/GUIDE.md) | Every page and button, and what rules can do |
| [Local models](docs/LOCAL-MODELS.md) | Choosing a model, speed, all settings, fixing problems |
| [Architecture](docs/ARCHITECTURE.md) | How it is built, and why |
| [HTTP API](docs/API.md) | Every address the server answers |
| [Developing](docs/DEVELOPING.md) | Tests, code layout, adding a new kind of rule |
| [AWS](docs/AWS.md) | The setup files for running it online. Not tried on a real account yet |
| [The Lab](docs/LAB.md) | The older model without AI, and its assumptions |

## Known limits

- A 9B model sometimes misreads rules about money, or says odd things. Use clear numbers and read the Check step.
- There is no minimum wage yet. Pay can only be changed as a percent of what it is.
- There is no land, housing market or chain of suppliers. Businesses sell to people, not to each other.
- Rules the town hall carries out itself, such as a closed door, can't be broken. People can only fight or get around rules that other people carry out.
- Few AI couples want many children, so the town also needs people who move in from outside. They come only when the town gets smaller.
- The automatic tests use scripted people. They show that the town works, not that the AI people are realistic.

Built with the help of AI coding tools.

## Licence

[MIT](LICENSE). Use it, change it and share it, as long as you keep the copyright notice.
