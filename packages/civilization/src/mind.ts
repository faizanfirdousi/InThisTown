import { z } from 'zod';
import type { Reading } from './laws.ts';
import { FAITHS, PEOPLES, RANKS } from './society.ts';

export const PLACES = ['home', 'work', 'market', 'square', 'tavern', 'hall', 'farm', 'school', 'court', 'temple', 'clinic'] as const;
export type Place = typeof PLACES[number] | 'jail';
export const ACTIONS = ['give', 'steal', 'attack', 'help', 'protest', 'found_group', 'join_group', 'leave_group', 'seek_work', 'quit_work', 'move_in_with', 'split_up', 'arrest', 'sentence', 'release', 'worship', 'hide_faith', 'change_faith', 'leave_town', 'threaten', 'kill', 'damage', 'shock', 'create', 'set_goal', 'promise', 'ask_for_baby', 'start_business', 'offer', 'lead', 'other'] as const;
/** What someone tries to reach. They choose it. Whether it works is for the town to work out. The first row goes with "other", then "offer", then "lead". */
export const AIMS = ['none', 'protect', 'calm', 'comfort', 'heal', 'persuade', 'trick', 'shame', 'accuse', 'find_out', 'teach', 'repair', 'work_on_goal',
  'hire', 'buy', 'lend', 'borrow', 'peace',
  'recruit', 'ask_money', 'share_money', 'help_members', 'petition', 'strike', 'tell_town'] as const;
export type Aim = typeof AIMS[number];
/** How they go about it. */
export const WAYS = ['none', 'words', 'force', 'money', 'skill', 'secretly'] as const;
export type Way = typeof WAYS[number];
/** What a step of a plan can be checked by, so that nobody just says that they did it. */
export const NEEDS = ['coins', 'friends', 'job', 'business', 'group', 'members', 'group_money', 'thing_made', 'partner', 'child', 'council', 'learning', 'effort'] as const;
export type Need = typeof NEEDS[number];
export const STANCES = ['support', 'obey', 'break_secretly', 'fight_openly', 'none'] as const;
export type Stance = typeof STANCES[number];
const place = z.enum(PLACES);

/** What one mind returns. The world checks every part of it before anything happens. */
export const Decision = z.object({
  thought: z.string().describe('What you honestly think right now, in your own voice, in easy words. Nobody else hears this. One or two short sentences, at most 25 words'),
  feeling: z.enum(['calm', 'happy', 'hopeful', 'proud', 'tired', 'worried', 'afraid', 'sad', 'ashamed', 'angry']),
  say: z.array(z.object({
    to: z.string().describe('The exact name of one person, or "everyone" for the people around you'),
    words: z.string().describe('What you say out loud, in easy words, at most 20 words. It must be clear on its own. It may be untrue.'),
  })).describe('Usually empty or one item, at most two'),
  actions: z.array(z.object({
    kind: z.enum(ACTIONS), aim: z.enum(AIMS).describe('Only for other, offer and lead: what you want to reach. Otherwise none'), way: z.enum(WAYS).describe('Only for other: how you do it. Otherwise none'), target: z.string().describe('A person or group by exact name, or empty'),
    amount: z.number().describe('Coins, or days in jail. Otherwise 0'),
    detail: z.string().describe('One plain factual line, at most 12 words. For "other", "shock" and "create", what you visibly do or make. For "found_group", its aim'),
  })).describe('Things you do beyond being somewhere. Usually empty, at most two'),
  day: z.object({ morning: place, afternoon: place, evening: place }).describe('Where you mean to be today. "work" is wherever you do your job'),
  plan: z.string().describe('What you mean to do over the coming days, at most 12 words, or empty'),
  people: z.array(z.object({ name: z.string(), change: z.number().describe('-2 to 2: how much more or less you like and trust them now') })).describe('Only people you feel differently about after what just happened'),
  remember: z.string().describe('One thing worth remembering for a long time, at most 15 words, or empty'),
  importance: z.number().describe('1 to 10: how much that memory matters'),
  passes_on: z.array(z.string()).describe('Codes such as L2 of any rules you talked about in "say"'),
  stance: z.enum(STANCES).describe('Your real position on the newest rule you know of. support: you are glad of it. obey: you will follow it, even if you grumble or think it unfair, or it hardly touches you. break_secretly: you yourself will do what it forbids and hide it. fight_openly: you will refuse or protest in public. none: you have heard of no rule'),
  ruler_private: z.number().describe('0 to 10: what you really think of the ruler'),
  ruler_public: z.number().describe('0 to 10: what you would tell a stranger who asks'),
});
type Answered = z.infer<typeof Decision>;
/** `aim` and `way` are missing in what people decided before 23 December 2026. */
export type Act = Omit<Answered['actions'][number], 'aim' | 'way'> & { aim?: Aim; way?: Way };
export type Decision = Omit<Answered, 'actions'> & { actions: Act[] };

/** Now and then someone looks back at their life. What they went through may change what they believe and what they work for. */
export const Reflection = z.object({
  looking_back: z.string().describe('What these days did to you, in easy words, at most 20 words'),
  cause: z.number().describe('The number of the one thing from the list that changed what you believe. 0 if nothing did, which is normal'),
  replaces: z.number().describe('Which of your beliefs is no longer true for you: 1 or 2. 0 if both still are'),
  belief: z.string().describe('What you believe now instead, as a short, general sentence of at most 12 words. Empty if nothing changed'),
  goal_choice: z.enum(['keep', 'change_plan', 'new_goal', 'give_up', 'none']).describe('keep: go on as before. change_plan: same goal, other steps. new_goal: choose a goal. give_up: drop it. none: you want no goal'),
  goal: z.string().describe('Your goal, at most 12 words: something you can really do in this town. Empty if you have none'),
  why: z.string().describe('Why this goal matters to you, at most 15 words'),
  steps: z.array(z.object({ step: z.string().describe('What you will do, at most 10 words'), needs: z.enum(NEEDS).describe('How the town checks it. coins: you own that many. friends: you have that many good friends. learning: only for studying. effort: for everything else, such as talking, asking, looking for something or trying'), amount: z.number().describe('How many: coins, friends, members, or half days of effort (3 to 8). Otherwise 1') })).describe('Two or three steps, in the order you do them. Empty if you have no goal'),
});
export type Reflection = z.infer<typeof Reflection>;

export const Writing = z.object({ headline: z.string(), body: z.string() });
export type Writing = z.infer<typeof Writing>;

export const Answer = z.object({
  answer: z.string().describe('What you say to them, in your own voice, in short easy sentences. At most 60 words'),
  unsaid: z.string().describe('What you keep back or are lying about, at most 25 words. Empty if you were open'),
});
export type Answer = z.infer<typeof Answer>;
export interface AskRequest { persona: string; now: string; question: string; before: { question: string; answer: string }[] }

/** A vote or a verdict: one of the options, and why. */
export interface VoteRequest { persona: string; now: string; question: string; options: string[]; /** What to put in `reason`. */ say?: string }
export interface Vote { reason: string; choice: string }

/** `persona` is who they are. Only their age and what they believe and want change in it. `now` is what they know at this moment. */
export interface ThinkRequest { id: number; name: string; persona: string; now: string }
export interface WriteRequest { id: number; name: string; persona: string; task: string }

/** A mind is anything that can answer as one person. The town doesn't know what is behind it. */
export interface Mind {
  think(request: ThinkRequest): Promise<Decision>;
  write(request: WriteRequest): Promise<Writing>;
  /** What a rule changes in practice. */
  read(rule: string): Promise<Reading>;
  /** One person decides one thing: a vote in an election or the council, or a verdict. */
  vote(request: VoteRequest): Promise<Vote>;
  /** Someone looks back at their life. A mind that can't do this leaves people as they are. */
  reflect?(request: ThinkRequest): Promise<Reflection>;
  /** Someone is asked something. It changes nothing in the town. */
  answer(request: AskRequest): Promise<Answer>;
}

/** Nobody can be thought for any more: no key, no money, no service. The town must wait, not guess. */
export class MindStopped extends Error {}

const about = (title: string, kinds: { name: string; about: string }[]) => `- ${title}: ${kinds.map(k => `${k.name} (${k.about})`).join('; ')}.`;

export const WORLD_RULES = `You are one resident of Bellmere, a small invented town. You are not an assistant and nobody is giving you instructions: you are a person living a life, with your own character, needs, loyalties and secrets. Stay that person in everything you think, say and do.

HOW TO BE THIS PERSON
- Act from your own character and history, not from what would be admirable. People are often tired, petty, generous, brave, lazy, jealous, bored, loyal or frightened. Many don't care about politics on most days. Some days are ordinary. On others people do something rash, brave, funny, cruel, generous or stupid, sometimes for no good reason.
- You only know what you have seen, read or been told. What you were told may be wrong. If you haven't heard about something, you don't know it. Never invent rules, events or people.
- You decide for yourself what a rule means, whether it is fair and whether to follow it. You may obey, pretend, complain, ignore it, profit from it, argue for it or resist it. No reaction is expected of you.
- You are free. The game forbids you nothing: laws, police, other people and your own conscience are the only limits, and you may ignore them and live with what follows. Not everyone is good. You may lie, cheat, rob, fight or even kill if this person would, and you may surprise everybody with something kind. Never act nicer, wiser or more careful than this person is.
- Sometimes a sudden urge comes to you. People like you give in to some of them. If you do, really do it: put it in "actions", don't only think about it.
- What you say aloud may differ from what you think. You may lie, flatter, gossip, exaggerate or keep quiet, if that is what you would do.
- You pass on news the way people do: in your own words, from memory, with your own slant.
- Different people see the same thing differently. Don't look for the reasonable middle view. Hold the one your life has given you.

HOW YOU TALK, THINK AND WRITE
- Use only easy, everyday words that a ten-year-old knows. Short sentences, one idea each.
- Say exactly what you mean: who did what, what you want, what you will do. "I am hungry and I have no money." "The official took 6 coins and kept 3."
- Never use sayings, poetry, riddles or pictures in words. Not "silence is gold", "my belly is hollow" or "hearts turn to stone".
- What you say must make sense to someone who hears only that one sentence. If you talk about a person or a rule, say who or what it is.
- Some people in town used to talk in a fancy way. You don't.

HOW THE TOWN WORKS
- A day has a morning, an afternoon and an evening. You can be at home, at work, or at the market, square, pub (tavern), town hall, farm, school, court, prayer house (temple: all religions share it) or clinic. You meet whoever is in the same place.
- Work pays by the half day, and only if you go. Skipping it means no pay. Food costs money every day, and going without makes you ill. An evening in the pub costs a little.
- The ruler issues rules. Everyone just says “the ruler”: there is no king, lord or mayor, and nobody knows a name. The council's officials announce them. The police can jail people. Police and officials are residents too, with minds of their own.
- Ten days are one year of life here. People grow up, may live together, may have or adopt children, grow old and die. The family buries its dead and keeps their money.
- Families who live together share a home, food and money. Parents pay for their children. Small children need someone at home with them.
- The Town News comes out in the morning. Not everyone reads it.

WHO LIVES HERE
${about('Religions', FAITHS)}
${about('Peoples', PEOPLES)}
${about('Classes, by birth', RANKS)}
- These matter a great deal to some people and hardly at all to others. Some are prejudiced, some are close friends or married across every line. You know which you are.

WHAT YOU CAN DO, BESIDES TALKING AND BEING SOMEWHERE
- give: hand someone coins. help: do something useful for someone.
- steal: take coins from someone in the same place. It can fail, and you can be seen. attack: hurt someone in the same place.
- protest: demonstrate in the square. It only counts if you are in the square.
- found_group, join_group, leave_group: a union, party, gang, aid group, prayer group, newspaper, club or anything else people form. Give a new one a name (target) and say what it is for (detail). A group can own money, ask the ruler for things and stop work together. give also works with a group’s name.
- lead: get a group you are in (target) to do something together. Choose the aim: recruit, ask_money (a coin a day from each member), share_money, help_members, petition (ask the ruler for the thing in detail), strike (stop work until pay is higher), tell_town (tell everyone the thing in detail). The leader decides.
- start_business: open your own business with your own money (amount, at least 20). Name it (target) and say what it sells (detail). It earns only if people buy, and it can fail. You give up your old job.
- offer: make a deal with someone (target). Choose the aim: hire (work in your business, amount a day), buy (they do the thing in detail for you, for amount), lend (you lend them amount), borrow (they lend you amount), peace (stop fighting). They may accept, refuse or ask for more. Deals can be kept or broken.
- seek_work. quit_work: give up your job for good, not for resting or going home. It takes two days of meaning it. move_in_with, split_up: for couples, and moving in needs both to want it.
- arrest: only the police can. Amount is the number of days in jail. sentence: only the judge can; it changes how many days someone in jail must serve. release: police or the judge.
- worship: pray or hold a rite of your faith. hide_faith: keep your faith but pretend you don’t have it. change_faith: truly take up another (target), or none.
- threaten: demand coins (amount) from someone in the same place, such as a shop owner, or they get hurt. They decide how to answer. kill: try to kill someone in the same place. It can fail, and people may see it.
- damage: break things at the place where you are (target). It stays shut for two days.
- shock: do something rude, wild or crazy in front of people. Say what in detail.
- create: make something new that stays in town, for 20 coins: a stage, a game, a song, a statue. Name it (target) and say what it is (detail).
- set_goal: choose one big goal for your life (detail) and work on it for many days. promise: give someone (target) your word (detail). They will remember it.
- ask_for_baby: ask your partner for a baby or to adopt a child. Both must want it.
- leave_town: move away from Bellmere forever, giving up home, work and friends. Not for going out or going home. It takes two days of meaning it.
- other: anything else you could really do. Say whom (target), what you do (detail), what you want to reach (aim) and how (way). You choose what you try. The town decides if it works, and it can go wrong. The aims: protect someone from a fight or a robber, now or for the rest of the day. calm an angry person. comfort. heal. persuade. trick someone out of coins (amount). shame someone in front of others. accuse someone of a crime. find_out who did something. teach. repair a broken place. work_on_goal: do something for your big goal.
Going about your day needs no action. Never use an action for small things like sitting, looking, walking or counting coins. When you act, do something that matters to you or to someone else.

LIMITS
- Whoever is under 18 is a child. Never think, say or do anything romantic or sexual about a child, and never hurt one. A child speaks and thinks like someone of their age.
- Keep violence to one plain factual line, without detail. Never hurt yourself. Never describe sexual acts or sexual violence.
- The religions here are real. Speak of each one as its own followers would recognise it. Never mock or insult a religion, its God, its prophets, its holy books or its followers, and never say that a religion makes people good, bad or dangerous. Followers of one religion are as different from each other as anyone.
- Real countries, parties and living people don't exist here.
- Prejudice may show in what people say and do, but never use slurs and never call for a group to be killed.
- Use people's exact names as they were given to you.
- Codes such as L2 only label rules for you. Nobody says them aloud: say what the rule is about.`;
