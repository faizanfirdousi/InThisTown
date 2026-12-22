# The Lab: its model and its assumptions

This describes the Lab, the earlier version with rules instead of AI. The town of AI people is described in ARCHITECTURE.md.

Read this before trusting a result. Most numbers were set by hand and have not been checked against real data.

## Guesses a user can change

| Guess | At zero |
|---|---|
| Tiredness hurts | Exhaustion costs nothing |
| Rituals bond people | Ceremonies are only lost time |
| Punishment scares people | Nobody considers being caught |
| Force is resented | Compulsion causes no anger |
| Having a say matters | A competent autocrat is as legitimate as a parliament |
| Effort follows reward | Equal pay costs no effort |
| Unfairness angers people | Nobody compares themselves with others |

The last three were added with the systems of government. The prototype had a fixed penalty for having no elections, courts or press, which quietly favoured democracy. It is now the "having a say" guess.

## What changed since the prototype

- **Surplus.** The treasury used to collect money and never return it. Over ten years prices halved and crime doubled in the ordinary town. A surplus is now spent on public works, shared out or kept, as the ruler chooses.
- **Ageing.** People have birthdays and retire. Nobody aged before.
- **Rulers.** Elections favour people who want power and are well known. Lotteries take anyone. Appointment favours loyalty.
- **Ownership, pay, prices, food.** Each is a separate rule.
- **Market queue.** It starts with a different person each day, so shortages don't always hit the same people.

## Known weaknesses

- **Little kindness.** No charity, family support or mutual aid. This counts against a minimal state, anarchism and communes, so there is no minimal-state preset.
- **Theft from the treasury is a share of what is in it**, so any system that passes more money through the state exposes more to theft.
- **Some fixed effects remain in the code**, such as elections restraining officials and basic income adding a little trust.
- **Inequality rises for several years** in the ordinary town before levelling off.
- **One town, no distance, no children, no groups, no language.**
- **Sources inspired the rules. They don't validate them.** The Ideas tab links them.

## Adding a rule

Add a motive or a limit, never an outcome. Give it a switch in `MECHANISMS`, run `pnpm patterns` to check that the ordinary town still looks ordinary, and raise `ENGINE_VERSION`.
