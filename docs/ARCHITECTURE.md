# Architecture

**The mind is AI. The body and the world are rules.** An AI decides what a person thinks, says, believes and tries to do. The world decides what is possible: nobody can give money they don't have, steal from someone who isn't there, or arrest anyone without being police.

```mermaid
flowchart LR
  R[Ruler] -->|decree| T[Town]
  T -->|what this one person knows| M[250 minds: one AI call each]
  M -->|thought, words, plans, actions| C{Possible?}
  C -->|yes| T
  T --> J[(Journal)]
  T --> S[Site: map, talk, paper, people]
  B[Daily budget] -.limits.-> M
```

## How a policy travels

1. The ruler writes a decree. Only officials and police are told directly.
2. The ruler picks the channels: the paper, a gathering, the notice board, or none.
3. All of this happens within the same moment. The notice is read by whoever is out, an official gives a speech in their own words to a crowd in the square, and the editor, a resident with opinions, brings out a special edition for the paper's readers. Then people chat: everyone with news tells about one more person per moment, without an AI call.
4. Everyone else hears it from someone. They get that person's words, never the original.
5. People also feel policy directly: a new tax shows up in their pay, whether or not they heard of it.

`heard` records, for every person and decree, how it reached them, from whom and in which words. The Rule tab is built from it.

## One moment

A day has a morning, an afternoon and an evening. In each, a set number of people stop to think (`MINDS_PER_MOMENT`, 12 on a home computer): first those something just happened to, then those who have waited longest. The others carry on with their day. Each answer takes effect as soon as it arrives and is written down, so the next person can react to it, a decree never has to wait, and a crash loses at most the thoughts in progress.

A person is sent the shared rules of the world (cached, so cheaper), their character, and what they know now: where they are, who is there, the people they know, what they heard, up to ten memories that fit the moment, their plan, and what just happened. They never see another person's thoughts or a policy they haven't heard about.

## Who lives there

`society.ts` holds four religions (one is having none), four peoples, four birth ranks and 20 occupations. All groups are invented. They are dealt out so that even a town of 50 has all of them. Old customs show in who gets which work, and an Ashborn may be turned away when looking for it.

## What a rule changes

A clerk, which is one AI call, reads the ruler's words and picks from a fixed list in `laws.ts`: forbid a religion, close a place, bar a group from work, set a tax, and so on. If a rule only asks people to behave in some way, the list is empty and it is left to people and the police. The town never works from the raw text.

The state of the town's rules is worked out afresh from the rules in force each time one is added or removed. So removing a rule puts back taxes, doors and jobs exactly. It does not undo what people did or felt meanwhile: conversions, arrests, grudges and memories stay. The removal is news like any other, and people believe in the old rule until they hear of it.

`figures()` measures the town each night (work, output, savings, inequality, poverty, health, schooling, trust, crime), and `society()` gives the same for each group.

## Decisions and why

**Everything is written down.** The journal has one line per event, with every AI answer in it. Replaying it rebuilds the town exactly, without asking the AI again. A restart costs nothing, and thoughts from an unfinished moment are kept too.

**The town waits instead of guessing.** If more than a fifth of the people can't be reached, the moment doesn't happen and is tried again. Below that, those few carry on with their day. An answer the AI declines or gets wrong twice counts the same way.

**The budget can't be overshot.** The worst case of each call is set aside before it is sent. Spending is on disk, so a restart doesn't reset it.

**One town, one server, one ruler.** Everyone watches the same town, so cost doesn't grow with visitors. Only the holder of the ruler's key can decide or start time. Two servers would write two histories, so the AWS setup stops the old one before starting the new one.

**No ideology is built in.** The shared instructions say that no reaction to a decree is expected, and name no political system. A test checks this. The AI has leanings of its own all the same, so treat the town as a story to think with, not as evidence about real people.

## What the tests cover

News reaches only those it should, impossible actions are ignored, money balances for 60 days, replay is exact, restarts and cut-off files are survived, the budget holds under load, and only the ruler can rule. Browser tests cover desktop, phone and Firefox with accessibility checks. All of them use scripted people, so they cost nothing and say nothing about how good the AI people are.
