import type { Day, Town } from '../town.ts';
import { reasons } from '../town.ts';
import type { Person } from '../types.ts';
import { clamp } from '../math.ts';

/** Choices, legal or not. An opening comes up and the person weighs it: need, greed, anger and
    impulse on one side, conscience and the risk they believe in on the other. */
export function choices(t: Town, d: Day): void {
  const { policy: P, assume: A } = t, term = Math.min(1.6, P.jail / 60);
  for (const p of d.live) {
    if (!p.alive || p.jail) continue;
    const deter = A.deterrence * p.caught * (0.25 + term) * (0.35 + p.caution);
    const moral = 1.05 * p.empathy + 0.35 * p.conform;
    const mood = 0.55 * p.impulse * p.stress * 2;
    const noise = (t.r(p.id, 2) + t.r(p.id, 3) - 1) * 0.55;
    if (p.job === 'official' && t.r(p.id, 4) < 0.12 && t.treasury > 300 && embezzle(t, p, noise)) continue;
    if (t.r(p.id, 6) > 0.16) continue; // no opening today
    const v = t.person(Math.floor(t.r(p.id, 7) * t.people.length));
    const reachable = v !== p && v.alive && v.here && !v.jail, kind = t.r(p.id, 8);
    if (kind < 0.5 && reachable) steal(t, d, p, v, 1.05 * p.poor + 0.35 * p.greed + mood + 0.25 * clamp(p.hungry / 4) + 0.2 * p.griev - moral - deter - 0.44 + noise, mood);
    else if (kind < 0.72 && p.friends.length) deceive(t, d, p, 0.75 * p.greed + 0.6 * p.poor + 0.2 * mood - 1.15 * moral * 0.85 - deter * 0.55 - 0.42 + noise);
    else if (kind < 0.96) attack(t, d, p, reachable ? v : null, 1.7 * mood + 0.2 * p.griev + 0.25 * p.stress - 1.05 * moral - deter * 0.8 - 0.5 + noise);
    else if (reachable && 0.5 * p.impulse + 0.45 * (1 - p.empathy) + 0.25 * (P.courts ? 0 : 1) - 1.15 * moral * 0.8 - deter - 0.44 + noise > 0) {
      // Sexual violence: counted, never described and never in the news (PRD 2.8). Impunity matters most.
      t.count.sexual++; d.crime++; d.violent++; p.crimes++;
      v.shock = clamp(v.shock + 0.6); v.health = clamp(v.health - 0.15, 0.05);
      const told = t.r(p.id, 17) < 0.1 + 0.35 * v.legit + (P.courts ? 0.1 : 0);
      if (told) t.count.sexualReported++;
      const caught = told && t.r(p.id, 18) < t.catchChance(0.2);
      t.learn(p, caught);
      if (caught) t.arrest(p, P.jail * 6, 'a violent crime');
    }
  }
}

/** Returns true if they were caught, which ends their day. */
function embezzle(t: Town, p: Person, noise: number): boolean {
  const { policy: P, assume: A } = t;
  const risk = P.courts ? (P.press ? 0.2 : 0.12) : (P.press ? 0.05 : 0.008);
  const urge = 1.1 * p.greed + 0.2 - 0.7 * p.empathy - risk * 5 * (0.4 + p.caution) * A.deterrence - (P.rulers === 'elected' ? 0.12 : 0) + noise;
  if (urge <= 0) return false;
  const amount = t.treasury * (0.015 + 0.05 * p.greed);
  t.treasury -= amount; p.cash += amount; t.count.graft++; t.count.stolen += amount;
  t.graft = clamp(t.graft + 0.05); p.crimes++;
  t.mem(p, 'Took ' + Math.round(amount) + ' crowns from the treasury');
  if (t.r(p.id, 5) < risk) {
    const e = t.note('graft', p.name + ' was caught stealing from the treasury', p, 'audits or the press found it');
    const back = Math.min(p.cash, amount); p.cash -= back; t.treasury += back;
    t.arrest(p, P.jail * 1.5, 'stealing public money', e); t.graft = clamp(t.graft + 0.04);
    return true;
  }
  t.note('graft', p.name + ', an official, took ' + Math.round(amount) + ' crowns of public money', p,
    reasons([[p.greed, 'greed'], [0.5 - risk * 2.4, 'little chance of being caught'], [0.5 - p.empathy, 'low concern for others']]));
  return false;
}

function steal(t: Town, d: Day, p: Person, v: Person, urge: number, mood: number): void {
  if (urge <= 0 || v.cash <= 8) return;
  const amount = Math.min(v.cash * (0.12 + 0.2 * t.r(p.id, 10)), 120);
  v.cash -= amount; p.cash += amount; t.count.theft++; d.crime++; p.crimes++; v.shock = clamp(v.shock + 0.08);
  const why = reasons([[p.poor, 'short of money'], [clamp(p.hungry / 4), 'hungry'], [p.greed - 0.4, 'greed'], [mood, 'stress and impulse'], [0.35 - p.caught, 'did not expect to be caught']]);
  const caught = t.r(p.id, 11) < t.catchChance(0.11); t.learn(p, caught);
  const seen = caught || t.r(p.id, 12) < 0.35;
  const because = [p.poor > 0.12 ? p.marks.money : -1, mood > 0.12 ? p.marks.blow : -1];
  const e = t.note('theft', p.name + ' stole ' + Math.round(amount) + ' crowns from ' + v.name + (caught ? ' and was caught' : ''), p, why, v, because);
  t.mem(p, 'Stole ' + Math.round(amount) + ' crowns from ' + v.name + (why ? ' (' + why + ')' : ''), e);
  t.mem(v, 'Robbed of ' + Math.round(amount) + ' crowns' + (seen ? ' by ' + p.name : ''), e);
  if (e >= 0) v.marks.money = e;
  if (seen) t.wrong(v, p, 0.45, e);
  if (caught) t.arrest(p, t.policy.jail, 'theft', e);
}

/** Deceiving someone who trusts them. */
function deceive(t: Town, d: Day, p: Person, urge: number): void {
  const v = t.person(p.friends[Math.floor(t.r(p.id, 13) * p.friends.length)]!);
  if (urge <= 0 || !v.alive || !v.here || v.cash <= 20) return;
  const amount = Math.min(v.cash * 0.25, 160);
  v.cash -= amount; p.cash += amount; t.count.fraud++; d.crime++; p.crimes++;
  const found = t.r(p.id, 14) < 0.5;
  const why = reasons([[p.greed, 'greed'], [p.poor, 'short of money'], [0.55 - p.empathy, 'low concern for others']]);
  const e = t.note('fraud', p.name + ' lied to a friend, ' + v.name + ', and took ' + Math.round(amount) + ' crowns' + (found ? '. The lie came out' : '. Nobody knows'), p, why, v, [p.poor > 0.12 ? p.marks.money : -1]);
  t.mem(p, 'Tricked a friend, ' + v.name + ', out of ' + Math.round(amount) + ' crowns', e);
  if (!found) return;
  t.wrong(v, p, 0.65, e); v.shock = clamp(v.shock + 0.15); t.mem(v, 'Betrayed by ' + p.name, e);
  if (e >= 0) { v.marks.money = e; v.marks.blow = e; }
}

/** Violence against someone they hate, or whoever is near. */
function attack(t: Town, d: Day, p: Person, near: Person | null, urge: number): void {
  const enemy = p.hate > 0.2 && p.enemy >= 0 ? t.person(p.enemy) : null;
  const foe = !!enemy && enemy.alive && enemy.here && !enemy.jail, v = foe ? enemy : near;
  if (!v) return;
  if (foe) urge += 0.95 * p.hate;
  if (urge <= 0) return;
  const kill = foe && urge > 0.3 + 0.4 * p.empathy, jail = t.policy.jail;
  const why = reasons([[foe ? p.hate : 0, 'hatred of ' + v.name], [p.stress - 0.2, 'stress'], [p.impulse - 0.35, 'poor impulse control'], [p.poor * 0.6, 'poverty'], [0.3 - p.caught, 'did not expect to be caught']]);
  d.violent++; d.crime++; p.crimes++;
  const caught = t.r(p.id, 15) < t.catchChance(kill ? 0.45 : 0.2); t.learn(p, caught);
  v.health -= 0.15 + 0.3 * t.r(p.id, 16);
  const because = [foe ? p.marks.hate : -1, p.stress > 0.32 ? p.marks.blow : -1, p.poor * 0.6 > 0.12 ? p.marks.money : -1];
  if (kill || v.health <= 0) {
    t.count.murder++;
    const e = t.note('murder', p.name + ' killed ' + v.name + (caught ? ' and was arrested' : '. No arrest'), p, why, v, because);
    t.mem(p, 'Killed ' + v.name + (why ? ' (' + why + ')' : ''), e);
    for (const i of v.friends.slice()) {
      const q = t.person(i);
      if (q === p || !q.alive || !q.here) continue;
      q.hate = clamp(i === v.partner ? 0.95 : 0.5 + 0.2 * q.empathy); q.enemy = p.id;
      if (e >= 0) q.marks.hate = e;
    }
    t.die(v, 'Killed by ' + p.name, e);
    if (caught) t.arrest(p, Math.max(jail * 12, 0), 'murder', e);
  } else {
    t.count.assault++; v.shock = clamp(v.shock + 0.25);
    const e = t.note('assault', p.name + ' attacked ' + v.name + (caught ? ' and was arrested' : ''), p, why, v, because);
    t.wrong(v, p, 0.75, e);
    t.mem(p, 'Attacked ' + v.name + (why ? ' (' + why + ')' : ''), e); t.mem(v, 'Attacked by ' + p.name, e);
    if (e >= 0) v.marks.blow = e;
    if (caught) t.arrest(p, jail * 2, 'assault', e);
  }
}
