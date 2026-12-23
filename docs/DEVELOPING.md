# Developing

## Commands

| Command | Does |
|---|---|
| `pnpm demo` | Runs a scripted town, saved in `data-demo/` |
| `pnpm start` | Builds the page and runs the real town, saved in `data/` |
| `pnpm ask 3` | Asks three people one question, and prints the answers and the cost |
| `pnpm experiment 20 60` | Starts 20 towns for each of six conditions, runs 60 days by habit, and compares them |
| `pnpm typecheck` | Checks types everywhere |
| `pnpm test` | Unit tests: the town, the server and the Lab |
| `pnpm test:e2e` | Browser tests |
| `pnpm check` | All three |

Before the first browser test, run `pnpm --filter @inthistown/web exec playwright install chromium firefox`.

No test calls an AI. GitHub Actions runs them all on every push to `main`, and also builds and starts the Docker image.

There is no build step for the server. Node runs the TypeScript files directly, so imports end in `.ts`, and code that needs compiling, such as `enum`, isn't allowed.

## Where things are

| File in `packages/civilization/src` | Holds |
|---|---|
| `world.ts` | The town itself: time, money, food, news, what is possible |
| `people.ts`, `society.ts` | How people are made. Religions, peoples, classes, jobs |
| `families.ts` | Who belongs to whom, and what makes someone a child |
| `life.ts` | Couples, babies, adoption, grief, funerals and inheritance |
| `free.ts` | Nature, sudden urges, robbery, killing, wild acts, goals and things people make |
| `deeds.ts` | What comes of what someone tries, with the reasons |
| `self.ts` | Goals with steps, and beliefs that change |
| `orgs.ts`, `deals.ts` | Groups, businesses, strikes and requests. Deals between two people |
| `agency.ts` | How much people really change |
| `mind.ts` | What a mind is asked and must answer, and the instructions all people share |
| `laws.ts` | What a rule can change, and how rules are read |
| `forms.ts`, `government.ts` | The choices of government |
| `levy.ts` | The shop tax: owner, official, report |
| `known.ts` | What the ruler can know |
| `story.ts`, `compare.ts` | Stories and causes. Two towns side by side |
| `habit.ts`, `demo.ts` | Minds without AI, for Fast forward and for tests |
| `simple.ts` | Reads journals from older versions |

| File in `apps/server/src` | Holds |
|---|---|
| `main.ts` | Settings and start |
| `keeper.ts` | Keeps the town alive: play, pause, Fast forward, copies |
| `ai.ts` | Asks the AI, checks answers, keeps the budget |
| `local.ts`, `nvidia.ts`, `converse.ts` | Adapters for Ollama, NVIDIA and Bedrock |
| `store.ts`, `budget.ts` | Files on disk |
| `http.ts`, `view.ts` | The [HTTP API](API.md), and what each reader may see |

The page is in `apps/web/src/town`, starting at `TownApp.tsx`.

## Rules to keep

1. **Only journaled entries change a town.** Anything else breaks replay. Use `hash(seed, ...)` for chance, never `Math.random()` or the clock.
2. **The world never trusts a mind.** Check every wish against what is possible.
3. **Hide secrets on the server.** If the ruler can't know it, `view.ts` must leave it out.
4. **Don't build in a verdict.** A rule changes money, doors and permits. How people take it is up to them.
5. **Asking changes nothing.** Only answers are in the journal, so `next()` may not touch the town. An empty answer must still move things on.
6. **Use easy words** in everything people see, and never describe a religion as better or worse.

## Adding something a rule can change

1. Add its name to `MEASURES` in `laws.ts`, and one line about it to `CLERK`.
2. Say it in plain words in `inWords()`.
3. Put it into effect where `world.ts` works out the order from the rules in force.
4. Add it to the test "every kind of measure is gone without a trace once the rule is taken back".
5. Try it with a real model: write the rule on the page and read the Check step.

## Adding another AI service

Write an adapter that takes the same request as `local.ts` and gives the same kind of answer. Then add it to `PROVIDERS` and `connect()` in `ai.ts`. For something that isn't a language model, implement the `Mind` interface in `mind.ts`. It has five functions: `think`, `write`, `read`, `vote` and `answer`. A sixth, `reflect`, is optional: without it, people never change their beliefs or plans.
