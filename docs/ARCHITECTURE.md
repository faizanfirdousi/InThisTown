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

## Families

`families.ts` builds a new town household by household: parents, children, grandparents, brothers and sisters. A person only stores their parents, partner and home. `relatives()` works out every other word, such as "aunt", from those.

- **Money and food.** `payer()` finds who pays for a meal: the person, then someone at home, and for a child also relatives elsewhere. Money meant for a child goes to `guardian()`.
- **Each night** `familyNight()` handles birthdays, school, and children who need a new home. A year is ten days.
- **Who thinks.** Children under 13 never cost an AI call. The number of people who think in one moment stays the same, so families don't make days longer.
- **Limits.** The world refuses violence, romance and jail for anyone under 18, whatever a mind or a rule says.
- **Birth and death** are in `life.ts`. Chance decides when a question comes up ("do you want a baby?"), and the people answer it through `Mind.vote`, one after the other. Only a yes from both counts. The question comes up more often when many say no or when the town gets smaller, so a town stays about the same size.
- **New people** are added at the end of `people`, so an id never changes its owner. Copies of a town can have different children under the same id, and `comparison()` leaves those out.
- **Needed jobs** never stay empty for long: `successor()` finds someone.
- **Older towns** have no `families` or `births` in their first journal line and go on as they were.

Children eat half and work less, so a town has fewer hands for the same number of people. `moreFarmers()` moves workers to the farm when food runs low. Without it, some small towns starved.

## Free will

`free.ts` adds what a small model doesn't do by itself. Left alone, it is too polite: in 947 decisions of one town there was a single theft.

- **Nature.** `trait()` gives six traits. Each is the average of three chance numbers, so most people are near the middle and a few are far out.
- **Urges.** `urge()` picks a push for about one in three moments, weighted by nature, money, hunger, grudges and who is near. It is added to what the mind reads. The mind follows it or not, and only its answer counts and is written down.
- **Two-sided acts.** A threat is asked of the victim and then of the robber, through `Mind.vote`. Asking never changes the town, only answers do, because only answers are in the journal.
- **Results are real.** Money moves, people get hurt, places shut, witnesses remember. An unseen killing is told as "found dead", and the true event stays hidden from the ruler.

## From a wish to what happens

A mind chooses an aim, a way, a target and words. It never chooses the result.

```mermaid
flowchart LR
  A[Aim, way, target] --> B{Possible here?}
  B -->|yes| C[Chance, from reasons]
  C --> D[Went well, worked, failed or backfired]
  D --> E[Money, health, trust, places]
  E --> F[Event, news and memories]
```

- **`deeds.ts`** handles everything without an action of its own. `weigh()` adds up named reasons, such as strength, trust or being tired, into a chance, and `hash()` draws the result. Each `Outcome` keeps the reasons and every change it made, so the event page can explain it. Accusing someone only convinces the police if the accuser really knows about the crime. Persuading someone only makes them remember the words: what they believe stays their own.
- **`self.ts`** holds three layers. Nature never changes. Beliefs change only in a `reflect` answer that points to one of the person's own memories, and each change is an event with its cause. The goal changes most often. Every step has something the town can check, and `check()` ticks it off. Without such a thing it takes half days of effort. Looking back costs an AI call, so at most two people do it in one moment, and each about every 12 days, or sooner after something heavy.
- **`orgs.ts`** is one engine for businesses, unions, parties, gangs, aid groups and clubs: money, leader, members, trust. `choices()` lists what makes sense now, and the leader picks through `Mind.vote`. Strikes, loans and invitations ask each person in turn. Bills, sales, bankruptcy and finding a new leader are plain code.
- **`deals.ts`** has offers between two people: accept, refuse, or ask for more once. Then the promise falls due, and can be kept or broken, let go or taken to the judge.
- **`agency.ts`** compares the town before and after each act. An act counts as real only if money, health, work, homes, groups, deals or places are different afterwards. Words and feelings don't count.

**Older towns.** Decisions from before this have no `aim`, so replay treats them the old way. The new parts wake up (`orgs.awake`) with the first decision in the new form.

**An answer that never comes** must not stop the town. Whatever is asked in `next()` has to be settled, put off or dropped when the answer is empty. A test with nonsense answers checks this.

## What a rule changes

Plain rules that ban or allow a religion, or are about children, are read by fixed code (`readFaiths`, `readChildren`), because a small model mixes them up. For the rest a clerk, which is one AI call, reads the ruler's words and picks from a fixed list in `laws.ts`: forbid a religion, close a place, bar a group from work, set a tax, and so on. If a rule only asks people to behave in some way, the list is empty and it is left to people and the police. The town never works from the raw text.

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
