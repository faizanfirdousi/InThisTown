# Architecture

**The mind is AI. The body and the world are rules.** An AI decides what a person thinks, says, believes and tries to do. The world decides what is possible: nobody can give money they don't have, steal from someone who isn't there, or arrest anyone without being police.

```mermaid
flowchart LR
  R[Ruler] -->|decree| T[Town]
  T -->|what this one person knows| M[Minds: one AI call each]
  M -->|thought, words, plans, actions| C{Possible?}
  C -->|yes| T
  T --> J[(Journal)]
  T --> K{Known to the ruler?}
  K --> S[Site: map, matters, people, papers]
  B[Daily budget] -.limits.-> M
```

## How a policy travels

1. The ruler writes a decree. Only officials and police are told directly.
2. The ruler picks the channels: the paper, a gathering, the notice board, or none.
3. All of this happens within the same moment. The notice is read by whoever is out, an official gives a speech in their own words to a crowd in the square, and the editor, a resident with opinions, brings out a special edition for the paper's readers. Then people chat: everyone with news tells about one more person per moment, without an AI call.
4. Everyone else hears it from someone. They get that person's words, never the original.
5. People also feel policy directly: a new tax shows up in their pay, whether or not they heard of it.

`heard` records, for every person and decree, how it reached them, from whom and in which words. The Rules page is built from it.

## One moment

A day has a morning, an afternoon and an evening. In each, a set number of people stop to think (`MINDS_PER_MOMENT`, 12 on a home computer): first those something just happened to, then those who have waited longest. The others carry on with their day. Each answer takes effect as soon as it arrives and is written down, so the next person can react to it, a decree never has to wait, and a crash loses at most the thoughts in progress.

A person is sent the shared rules of the world (cached, so cheaper), their character, and what they know now: where they are, who is there, the people they know, what they heard, up to ten memories that fit the moment, their plan, and what just happened. They never see another person's thoughts or a policy they haven't heard about.

## Who lives there

`society.ts` holds six real religions and having none, four peoples, four classes and 20 occupations. The peoples and classes are invented. They are dealt out so that even a town of 50 has all of them. Old customs show in who gets which work, and someone from the lowest class may be turned away when looking for it.

## What a rule changes

Plain rules that ban or allow a religion are read by fixed code (`readFaiths`), because a small model mixes them up. For the rest a clerk, which is one AI call, reads the ruler's words and picks from a fixed list in `laws.ts`: forbid a religion, close a place, bar a group from work, set a tax, and so on. If a rule only asks people to behave in some way, the list is empty and it is left to people and the police. The town never works from the raw text.

The state of the town's rules is worked out afresh from the rules in force each time one is added or removed. So removing a rule puts back taxes, doors and jobs exactly. It does not undo what people did or felt meanwhile: conversions, arrests, grudges and memories stay. The removal is news like any other, and people believe in the old rule until they hear of it.

`figures()` measures the town each night (work, output, savings, inequality, poverty, health, schooling, trust, crime), and `society()` gives the same for each group.

## Stories and causes

When something reaches a person, the town notes which event it came from. When that person then acts, the action records what weighed most on them just before. `story.ts` reads those links:

- `stories()` joins linked moments of a few people. News that everyone gets starts stories but never joins them.
- `trace()` gives what led to an event, who had a part in it, and what came after. For a rule, only what is tied to the rule itself counts as gain or loss.
- `watch()` and `mistaken()` find people whose lives are changing, and what someone has wrong.

No AI is involved, so nothing is invented. A link means "this came just before", not "this caused it", and the screen says so.

Interviews (`/api/ask`) send one person's character and knowledge with a question. Nothing is journaled, so the town can't change.

## Government

`forms.ts` lists seven institutions and their options. Changing one is an ordinary announcement with a `form`, so it spreads, is remembered and can be removed like any rule. `arrange()` works out the present form from the rules in force. No option has a built-in reward or penalty: they change who decides, who gets paid what and who may hold office, and people react for themselves.

With a council, an announcement waits in the state `voting` until every member who can has voted. Each vote is one AI call with a fixed list of answers, and so is a judge's verdict or a vote in an election. A tie passes. On election day only some people think about their vote. The others vote for the candidate they like best, or stay at home.

Appointments, dismissals, jail decisions and overruling the council are `Ruling` entries. `refuse()` says when the form of government doesn't allow one.

## Orders that pass through people

A tax on pay is taken automatically. A tax on shops isn't: `levy.ts` sends an official to one shop each morning and afternoon. Three people's decisions follow, each its own AI call with a fixed list of answers and the person's own words:

1. **The owner** pays, asks for time, understates the takings, offers a bribe or refuses.
2. **The official** hands it in, keeps some, gives time, warns, seizes goods, takes the bribe, looks away or calls the police.
3. **The report**, by the same official: exact, vague, "all paid" or "the shop was closed".

A `Case` keeps the truth (`did`, `then`, `got`, `kept`) apart from the `claim`. `doubts()` lists only contradictions a ruler could notice from papers they have: the tax list, the treasury's book and other statements. The ruler can send someone (it takes a moment and they may find nothing or cover it up), ask again, pardon, fine (an independent judge must allow it) or dismiss. The money is always moved by the world, so the books balance whatever people claim. If a mind doesn't answer, the dullest option is taken, never the interesting one.

## What the ruler knows

`known.ts` decides it. Decrees, papers, arrests, council business, protests, moves and deaths are public. Anything else is known only if an official or police officer learned of it and doesn't privately dislike the ruler too much (`told` on the event). Said-to-everyone words can be overheard.

`view.ts` leaves out the rest **on the server**, so it isn't hidden in the page. `?all=1` asks for everything, which is what "See everything" does. That switch is a way to look, not a protection: whoever can open the site can use it. People who are interviewed know whether they speak to the ruler or to a stranger.

`developments()` scores what is going on and gives the most pressing first. The Town page shows the first few.

`/api/preview` lets the clerk read a decree before it is announced, and `outlook()` adds who carries it out and who must approve. The reading is sent along with the announcement, so the clerk isn't asked twice.

## The site

`nav.ts` keeps the place and the open panels in the browser's history, so the phone's own Back button works. `TownMap.tsx` is drawn in SVG: buildings are real buttons, and people move with CSS transitions. `Face.tsx` draws each person from their id, age and gender, so they look the same everywhere. All colours are in `town.css`. Animations are off when the device asks for less motion.

## Time machine

A town is its journal, so a copy is a journal cut short: just before a rule, on the morning of a day, or now. Copies live in `data/towns/`, and `data/towns.json` says which one is open. Only the open town lives, because one computer can't think for two.

`comparison()` replays both journals to the last moment they have in common, so an older town is never compared with a younger one. AI answers vary, so two copies drift apart even without a change. The screen says so and suggests an unchanged copy as a control.

## Fast forward

The town asks a `Mind` and doesn't know what is behind it. During Fast forward, `keeper.ts` hands it a `HabitMind` instead of the AI. That one works out each decision from the person's state and `hash(seed, …)`, so the same town always goes the same way. Its decisions are journaled like any other, which means replay needs no special case. Opinions change only for a reason, such as hunger, a lost job, a banned religion or a high tax. A new rule still goes to the AI clerk, because it has to be understood. Interviews also still use the AI.

## Decisions and why

**Everything is written down.** The journal has one line per event, with every AI answer in it. Replaying it rebuilds the town exactly, without asking the AI again. A restart costs nothing, and thoughts from an unfinished moment are kept too.

**The town waits instead of guessing.** If more than a fifth of the people can't be reached, the moment doesn't happen and is tried again. Below that, those few carry on with their day. An answer the AI declines or gets wrong twice counts the same way.

**The budget can't be overshot.** The worst case of each call is set aside before it is sent. Spending is on disk, so a restart doesn't reset it.

**One town, one server, one ruler.** Everyone watches the same town, so cost doesn't grow with visitors. Only the holder of the ruler's key can decide or start time. Two servers would write two histories, so the AWS setup stops the old one before starting the new one.

**No ideology is built in.** The shared instructions say that no reaction to a decree is expected, and name no political system. A test checks this. The AI has leanings of its own all the same, so treat the town as a story to think with, not as evidence about real people.

## What the tests cover

News reaches only those it should, impossible actions are ignored, money balances for 60 days, replay is exact, restarts and cut-off files are survived, the budget holds under load, only the ruler can rule, and no secret leaves the server unless asked for. Browser tests cover desktop, phone and Firefox with accessibility checks. All of them use scripted people, so they cost nothing and say nothing about how good the AI people are.
