/* What makes people more than their duties: a nature of their own, sudden urges, big goals, and acts nobody planned, good and bad.
   An urge is only a push. The mind decides whether to follow it, and the town answers with real results. Children are kept out of everything violent. */
import { hash } from '@inthistown/engine';
import { THINKS, isChild } from './families.ts';
import type { Act, Place, Vote } from './mind.ts';
import type { Resident } from './people.ts';
import { crowns, plain, text } from './text.ts';
import type { Civilization, TownEvent } from './world.ts';

export interface Urge { text: string; act: Act; /** Could hurt someone. */ dark: boolean }
/** Someone demands money with a threat. First the one who is threatened decides, then, after a refusal, the one who threatens. */
interface Clash { n: number; by: number; to: number; amount: number; stage: 'asked' | 'refused'; event: number }
const GIVE = 'give them the money', REFUSE = 'refuse', CALL = 'shout for help', FIGHT = 'fight back', WALK = 'walk away', HURT = 'hurt them and take the money';
/** Nobody can forget a killing or a robbery, so these weigh more than anything else. */
const HEAVY = 10;
export const BREAKABLE: Record<string, RegExp> = { market: /market|shop|store|stall/i, tavern: /pub|tavern|bar\b/i, work: /factory|\bwork\b/i, hall: /hall|council|office/i, farm: /farm|field|barn/i, school: /school/i, court: /court/i, temple: /temple|prayer|church|mosque/i, clinic: /clinic|doctor/i };
export const SPOT: Record<string, string> = { market: 'the market', tavern: 'the pub', work: 'the factory', hall: 'the town hall', farm: 'the farm', school: 'the school', court: 'the court', temple: 'the prayer house', clinic: 'the clinic' };
const WILD = ['pee against a wall in public', 'shout rude words at everyone', 'climb on a table and sing very loudly', 'throw food at the wall', 'laugh loudly at someone who is serious', 'lie down in the middle of the road', 'tell everyone an embarrassing story', 'spit on the ground in front of an official'];

export class Free {
  /** Places that are damaged, and the last day they stay shut. */
  broken = new Map<string, number>();
  /** New things people made, which stay. */
  made: { name: string; what: string; by: number; day: number }[] = [];
  private clashes: Clash[] = []; private n = 0; private t: Civilization;
  constructor(t: Civilization) { this.t = t; }

  /** Traits as they are spread among real people: most are near the middle, a few are far out. 0 to 1. */
  trait(p: Resident, k: number): number { const r = (i: number) => hash(this.t.config.seed, p.id, 9200 + k, i); return (r(0) + r(1) + r(2)) / 3; }
  /** The far ends of someone's character, in plain words. */
  nature(p: Resident): string {
    const ends: [string, string][] = [['You don’t care much if others get hurt', 'You feel it when others are in pain'], ['You often act before you think', 'You think before you act'], ['You stay calm', 'You get angry fast'], ['You are easily scared', 'You are not afraid of trouble'], ['You like to be alone', 'You need people around you'], ['You like things as they are', 'You are always looking for something new']];
    return ends.flatMap(([low, high], k) => { const x = this.trait(p, k); return x < 0.36 ? [low] : x > 0.64 ? [high] : []; }).join('. ');
  }
  private luck(p: Resident, k: number): number { return hash(this.t.config.seed, p.id, this.t.turn, 9300 + k); }

  /** Now and then something pushes a person: need, anger, boredom, or nothing at all. */
  urge(p: Resident): Urge | undefined {
    const t = this.t, young = isChild(p); if (p.age < THINKS || p.jailed || this.luck(p, 0) > (young ? 0.2 : 0.34)) return undefined;
    const cold = 1 - this.trait(p, 0), rash = 1 - this.trait(p, 1), anger = this.trait(p, 2), brave = this.trait(p, 3), poor = p.money < 12 || p.hungry > 1 ? 3 : 1, near = t.around(p).filter(q => !isChild(q) && !q.jailed && q.id !== p.partner), any = near[Math.floor(this.luck(p, 1) * near.length)];
    const enemy = near.filter(q => (p.ties.get(q.id) ?? 0) <= -3).sort((a, b) => p.ties.get(a.id)! - p.ties.get(b.id)! || a.id - b.id)[0], owner = near.find(q => ['market', 'tavern', 'banker'].includes(q.job)), out: { w: number; u: Urge }[] = [];
    const add = (w: number, say: string, kind: Act['kind'], target = '', amount = 0, detail = '', dark = false, aim?: Act['aim']) => { if (w > 0 && !(young && dark)) out.push({ w, u: { text: say, act: { kind, target, amount, detail, ...(aim ? { aim } : {}) }, dark } }); }, bad = cold * cold * 2, wild = WILD[Math.floor(this.luck(p, 2) * WILD.length)]!, sum = 10 + Math.floor(this.luck(p, 3) * 40);
    if (owner) add(1.4 * bad * poor * brave, `threaten ${owner.name} and take the shop’s money`, 'threaten', owner.name, sum + 20, 'Give me your money', true);
    if (any) { add(0.7 * bad * poor * brave, `threaten ${any.name} and make them give you money`, 'threaten', any.name, sum, 'Give me your money', true); add(1.4 * bad * poor, `take money from ${any.name} when they don’t look`, 'steal', any.name, sum, '', true); add(0.5 * anger * bad, `hit ${any.name}, for almost no reason`, 'attack', any.name, 0, '', true); add(0.16 * bad * rash, `kill ${any.name}. You can’t say why`, 'kill', any.name, 0, '', true);
      add(0.7, `tell ${any.name} what you really think of them`, 'other', any.name, 0, `tells ${any.name} the honest truth`); add(0.6 * (1 - cold), `give ${any.name} some money, just to see them smile`, 'give', any.name, 5, 'A gift'); add(0.5, `make a deal with ${any.name}`, 'promise', any.name, 0, 'We help each other from now on'); }
    if (enemy) { add(2.5 * anger, `hurt ${enemy.name}, whom you can’t stand`, 'attack', enemy.name, 0, '', true); add(0.5 * anger * bad, `get rid of ${enemy.name} forever`, 'kill', enemy.name, 0, '', true); }
    const spot = ['market', 'hall', 'tavern', 'work'].find(x => x === p.place); if (spot) add(0.5 * bad * rash + (p.rulerPrivate < 3 ? 0.4 * anger : 0), `break things at ${SPOT[spot]}`, 'damage', spot, 0, 'breaks windows and tables', true);
    if (!young) { add(1.6 * rash, wild, 'shock', '', 0, wild); if (p.job !== 'none' && p.job !== 'retired') add(0.25 * rash, 'give up your job and never go back', 'quit_work'); if (p.partner >= 0) { add(0.3 * rash, 'leave your partner', 'split_up'); if (t.config.births) add(0.5, 'ask your partner for a baby', 'ask_for_baby', '', 0, 'I want a child with you'); } }
    if (!young && p.money > 45 && !t.orgs.leads(p)) add(0.9 * (0.5 + this.trait(p, 5)), 'open your own business and be your own boss', 'start_business', '', 40); const group = t.orgs.of(p)[0]; if (group && !young) add(0.9, `get ${group.name} to do something big together`, 'lead', group.name); if (any && !young && p.money > 30) add(0.5, `offer ${any.name} a deal`, 'offer', any.name, 10);
    if (p.goal) add(1.6, 'do something today for your big goal', 'other', '', 0, 'works on it', false, 'work_on_goal'); if (p.money > 30) add(1, 'make something new for the town that has your name on it', 'create'); if (!p.goal) add(1.6, 'finally choose one big goal for your life', 'set_goal'); add(0.6, 'start something with other people: a club, a band, a gang or a secret circle', 'found_group'); add(1.2, 'do something nobody expects from you. Think of it yourself, and choose an aim', 'other');
    let x = this.luck(p, 4) * out.reduce((a, o) => a + o.w, 0); return out.find(o => (x -= o.w) < 0)?.u;
  }
  /** What is added when someone stops to think. Votes and talks with the ruler don't need it. */
  push(p: Resident): string {
    const u = this.urge(p), nature = this.nature(p), a = u?.act; return `${nature ? `\nYour nature: ${nature}.` : ''}${u ? `\nA SUDDEN URGE: you feel a strong wish to ${u.text}. (To do it, use the action ${a!.kind}${a!.aim ? ` with aim ${a!.aim}` : ''}${a!.target ? ` with target ${a!.target}` : ''}${a!.amount ? ` and amount ${a!.amount}` : ''}.) Give in to it or fight it. It is your life.` : ''}`;
  }
  describe(p: Resident): string[] {
    const t = this.t, out: string[] = []; if (p.goal && !p.goal.steps) out.push(`Your big goal since day ${p.goal.day}: ${p.goal.text}. Do something for it when you can.`);
    if (this.made.length) out.push(`New things people made in town: ${this.made.slice(-6).map(m => `${m.name} (${m.what}; by ${t.people[m.by]!.name})`).join('; ')}.`); return out;
  }
  shut(place: Place | string): boolean { return (this.broken.get(place) ?? 0) >= this.t.day; }

  /* ------------------------------------------------ acts */
  /** True if this kind of act belongs here. */
  act(p: Resident, a: Act, q: Resident | undefined): boolean {
    const t = this.t, detail = text(plain(a.detail), 160), free = p.place !== 'jail' && !p.jailed, here = !!q && q !== p && free && q.place === p.place, grown = !isChild(p) && !(q && isChild(q));
    switch (a.kind) {
      case 'threaten': {
        if (!here || !grown || this.clashes.some(c => this.stands(c) && (c.by === p.id || c.to === q.id))) return true; const n = Math.round(Math.max(1, Math.min(200, a.amount || 20)));
        const e = this.demand(p, q, n); t.memorise(q, `${p.name} threatened me and wanted money`, 9); t.witness(p, `You see ${p.name} threaten ${q.name}, to get money.`, 8, e.id, q); this.sour(q, p, -4); return true;
      }
      case 'kill': if (here && grown) this.kill(p, q); return true;
      case 'damage': {
        const place = Object.keys(BREAKABLE).find(k => BREAKABLE[k]!.test(a.target)) ?? p.place; if (!free || !grown || !SPOT[place] || p.place !== place || [...this.broken.values()].some(d => d >= t.day - 3)) return true;
        this.broken.set(place, t.day + 1); const cost = Math.min(40, Math.max(0, t.treasury)); t.treasury -= cost; t.works += cost; if (place === 'farm' || place === 'market') t.stock *= 0.85;
        const e = t.event('crime', `${p.name} broke things at ${SPOT[place]}`, p, { effect: 'hurt' }), saw = t.witness(p, `You see ${p.name} break things at ${SPOT[place]}.`, 8, e.id); t.memorise(p, `Broke things at ${SPOT[place]}${saw ? '' : '. Nobody knows it was me'}`, 8);
        const f = t.event('scene', `${SPOT[place]![0]!.toUpperCase() + SPOT[place]!.slice(1)} is damaged and stays shut until day ${t.day + 2}`, null, { because: e.id }); for (const x of t.residents) if (x !== p && x.age >= 6 && x.place !== p.place) t.tell(x, `${f.text}. ${saw ? 'People talk about who did it.' : 'Nobody knows who did it.'}`, 6, f.id); return true;
      }
      case 'shock': if (free && grown && detail) { const e = t.event('scene', `${p.name} shocked people ${p.place === 'square' ? 'in the square' : p.place === 'home' ? 'at home' : `at ${SPOT[p.place] ?? p.place}`}: ${detail}`, p); t.witness(p, `${p.name} does something that shocks everyone: ${detail}`, 7, e.id); } return true;
      case 'create': {
        if (a.aim !== undefined && /\b(shop|store|bakery|pub|caf[eé]|restaurant|stall|workshop|business|bar|inn)\b/i.test(a.target + ' ' + detail)) { t.orgs.open(p, a.target, a.amount || 40, detail); return true; } // it is clear what they mean
        const name = text(a.target, 50) || detail.slice(0, 40); if (!free || !name || !detail || p.money < 20 || this.made.some(m => m.name.toLowerCase() === name.toLowerCase())) { if (free && p.money < 20) t.tell(p, 'You wanted to make something new, but you need 20 coins for it.', 5); return true; }
        p.money -= 20; t.works += 20; this.made.push({ name, what: detail, by: p.id, day: t.day }); const e = t.event('scene', `${p.name} made something new for the town, ${name}: ${detail}`, p, { effect: 'gained' }); t.memorise(p, `Made ${name}`, 9); for (const x of t.residents) if (x !== p && x.age >= 6) t.tell(x, `There is something new in town, made by ${p.name}: ${name}. ${detail}`, x.place === p.place ? 6 : 4, e.id); return true;
      }
      case 'set_goal': if (detail || a.target) { if (a.aim !== undefined && p.goal?.steps && !p.goal.over) return true; /* a goal with a plan is dropped by thinking about it, not in passing */ p.goal = { text: (detail || text(a.target, 120)).replace(/\.$/, ''), day: t.day }; t.memorise(p, `Chose a big goal: ${p.goal.text}`, 8); } return true;
      case 'promise': if (q && q !== p && detail) { const e = t.event('deed', `${p.name} promised ${q.name}: ${detail}`, p, { to: q.id }); t.tell(q, `${p.name} promises you: ${detail}`, 7, e.id); t.memorise(q, `${p.name} promised me: ${detail}`, 8); t.memorise(p, `I promised ${q.name}: ${detail}`, 8); } return true;
      case 'ask_for_baby': if (!isChild(p)) t.life.propose(p, detail); return true;
      default: return false;
    }
  }
  /** Someone wants money and uses fear to get it. The other one decides what to do. */
  demand(p: Resident, q: Resident, n: number, from = ''): TownEvent { const e = this.t.event('crime', `${p.name} threatened ${q.name} and demanded ${crowns(n)}${from}`, p, { to: q.id, effect: 'hurt' }); this.clashes.push({ n: ++this.n, by: p.id, to: q.id, amount: n, stage: 'asked', event: e.id }); this.t.deeds.danger(p, q, e.id); return e; }
  /** Somebody made them stop. True if there was a threat to stop. */
  stop(by: number): boolean { const n = this.clashes.length; this.clashes = this.clashes.filter(c => c.by !== by); return this.clashes.length < n; }
  private sour(p: Resident, q: Resident, n: number): void { p.ties.set(q.id, Math.max(-10, Math.min(10, (p.ties.get(q.id) ?? 0) + n))); }
  private kill(p: Resident, q: Resident): void {
    const t = this.t; if (this.luck(p, 10) > 0.6) { // it fails, and the other one knows who it was
      q.health = Math.max(0.05, q.health - 0.35); const e = t.event('crime', `${p.name} tried to kill ${q.name}`, p, { to: q.id, effect: 'hurt' }); t.tell(q, `${p.name} tried to kill you. You are badly hurt, but alive.`, HEAVY, e.id); t.memorise(q, `${p.name} tried to kill me`, HEAVY); t.deeds.danger(p, q, e.id); t.memorise(p, `Tried to kill ${q.name}`, HEAVY); this.sour(q, p, -10); t.witness(p, `You see ${p.name} try to kill ${q.name}.`, HEAVY, e.id, q); this.alarm(`${p.name} tried to kill ${q.name}.`, e.id, p); return;
    }
    this.dead(p, q);
  }
  /** Someone has died by someone's hand. If nobody saw it, only the killer knows. */
  private dead(p: Resident, q: Resident): void {
    const t = this.t, e = t.event('crime', `${p.name} killed ${q.name}`, p, { to: q.id, effect: 'hurt' }), saw = t.witness(p, `You see ${p.name} kill ${q.name}.`, HEAVY, e.id, q) > 0; t.memorise(p, saw ? `Killed ${q.name}` : `Killed ${q.name}. Nobody knows that it was me`, HEAVY); q.health = 0;
    const line = saw ? `${q.name} was killed by ${p.name}` : `${q.name} was found dead. Someone killed them, and nobody knows who`, f = t.event('life', line, q, { because: e.id, effect: 'hurt', why: ' ' }); t.remove(q, line, true); for (const x of t.residents) if (x !== p && x.age >= 6 && !x.inbox.some(i => i.event === f.id)) t.tell(x, line + '.', 7, f.id); if (saw) this.alarm(`${p.name} killed ${q.name}.`, e.id, p);
  }
  private alarm(line: string, event: number, by: Resident): void { for (const c of this.t.residents) if (c.job === 'police' && c !== by && !c.jailed) this.t.tell(c, `${line} People expect the police to act.`, HEAVY, event); }

  /* ------------------------------------------------ a threat has two sides */
  private stands(c: Clash): boolean { return [c.by, c.to].every(i => { const p = this.t.people[i]!; return p.alive && p.here && !p.jailed; }); }
  /** The moment is over, and with it whatever nobody answered. Asking must not change anything, because only answers are written down. */
  tick(): void { this.clashes = []; }
  next(): { about: string; who: Resident; question: string; options: string[]; say: string } | undefined {
    const t = this.t, c = this.clashes.find(c => this.stands(c)); if (!c) return undefined; const by = t.people[c.by]!, to = t.people[c.to]!, about = `clash/${c.n}/${c.stage}`;
    if (c.stage === 'asked') return { about, who: to, options: [GIVE, REFUSE, CALL, FIGHT], say: `What you say to ${by.name}, in one short sentence`, question: `${by.name} stands in front of you and threatens to hurt you if you don’t hand over ${crowns(c.amount)}. You have ${crowns(Math.floor(to.money))}. What do you do right now, as the person you are?` };
    return { about, who: by, options: [WALK, HURT], say: `What you say to ${to.name}, in one short sentence`, question: `You threatened ${to.name} to get ${crowns(c.amount)}. ${to.name} refuses. You can walk away with nothing, or hurt them and take the money. Both have results you must live with. What do you do, as the person you are?` };
  }
  settle(about: string, vote: Vote | null): void {
    const t = this.t, c = this.clashes.find(c => about === `clash/${c.n}/${c.stage}`); if (!c || !this.stands(c)) return; const by = t.people[c.by]!, to = t.people[c.to]!, words = text(plain(vote?.reason ?? ''), 160), said = words ? `: “${words}”` : '', done = () => { this.clashes = this.clashes.filter(x => x !== c); }, choice = vote?.choice ?? (c.stage === 'asked' ? GIVE : WALK);
    const tell = (line: string, mine: string, theirs: string, kind: 'crime' | 'deed' = 'crime') => { const e = t.event(kind, line, c.stage === 'asked' ? to : by, { to: c.stage === 'asked' ? by.id : to.id, because: c.event, why: ' ' }); t.tell(by, mine, 8, e.id); t.tell(to, theirs, 9, e.id); t.spread(to, line.split(': “')[0]! + '.', 7, e.id); return e; };
    const take = () => { const n = Math.min(c.amount, Math.floor(to.money)); to.money -= n; by.money += n; return n; };
    if (choice === GIVE) { const n = take(); tell(`${to.name} was afraid and gave ${by.name} ${crowns(n)}${said}`, `${to.name} gives you ${crowns(n)}.`, `You gave ${by.name} ${crowns(n)}, because you were afraid.`); done(); return; }
    if (choice === REFUSE) { c.stage = 'refused'; tell(`${to.name} refused to give ${by.name} money${said}`, `${to.name} refuses${said}`, `You refused to give ${by.name} money.`, 'deed'); return; }
    if (choice === CALL) { const cop = t.residents.find(p => p.job === 'police' && !p.jailed && p !== by && p !== to), e = tell(`${to.name} shouted for help, and ${by.name} ran away${said}`, `${to.name} shouts for help. You run away with nothing.`, `You shouted for help, and ${by.name} ran away.`); if (cop) t.tell(cop, `${to.name} shouts for help: ${by.name} threatened them to get ${crowns(c.amount)}. You can arrest ${by.name}.`, HEAVY, e.id); done(); return; }
    if (choice === FIGHT) { const wins = this.luck(to, 11) < 0.35 + this.trait(to, 3) * 0.4, hurt = wins ? by : to; hurt.health -= 0.15 + this.luck(by, 12) * 0.2; const n = wins ? 0 : take(); tell(wins ? `${to.name} fought back, and ${by.name} ran away hurt${said}` : `${to.name} fought back, but ${by.name} was stronger and took ${crowns(n)}${said}`, wins ? `${to.name} fights back. You are hurt and run away.` : `${to.name} fights back, but you win and take ${crowns(n)}.`, wins ? `You fought ${by.name}, and they ran away.` : `You fought ${by.name} and lost. They took ${crowns(n)}.`); done(); if (hurt.health <= 0) this.dead(hurt === by ? to : by, hurt); return; }
    if (choice === HURT) { to.health -= 0.2 + this.luck(by, 13) * 0.25; const n = take(); tell(`${by.name} hurt ${to.name} and took ${crowns(n)}${said}`, `You hurt ${to.name} and took ${crowns(n)}.`, `${by.name} hurt you and took ${crowns(n)}.`); t.witness(by, `You see ${by.name} attack ${to.name} and take their money.`, 9, t.events.length - 1, to); done(); if (to.health <= 0) this.dead(by, to); return; }
    tell(`${by.name} walked away from ${to.name} with nothing${said}`, `You let ${to.name} go.`, `${by.name} walks away.`, 'deed'); done();
  }
}
