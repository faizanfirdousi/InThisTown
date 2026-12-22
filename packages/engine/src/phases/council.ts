import type { Town } from '../town.ts';
import type { Person } from '../types.ts';

const SEATS = 5;

/** The same town, three ways to choose who rules it. Nothing here says which rulers will be better:
    the method picks different *kinds of people*, and their character does the rest. */
function pick(t: Town, pool: Person[], seats: number, channel: number): Person[] {
  const free = pool.filter(p => p.alive && p.here && !p.jail && (p.job === 'worker' || p.job === 'none' || p.job === 'retired'));
  const luck = (p: Person) => t.r(p.id, channel);
  let score: (p: Person) => number, able = free;
  if (t.policy.rulers === 'lottery') score = luck;
  else if (t.policy.rulers === 'elected') { // you have to want it, and people have to know and rate you
    able = free.filter(p => p.courage + p.greed > 0.95 && p.age < 76);
    score = p => p.friends.length / 9 + 0.5 * p.skill + 0.4 * p.courage + 0.6 * luck(p);
  } else score = p => p.conform + p.legit - p.griev + 0.3 * luck(p); // appointed for loyalty
  return able.map(p => ({ p, s: score(p) })).sort((a, b) => b.s - a.s || a.p.id - b.p.id).slice(0, seats).map(x => x.p);
}

function seat(t: Town, chosen: Person[]): void {
  for (const p of chosen) { t.quit(p); p.job = 'official'; t.mem(p, t.policy.rulers === 'lottery' ? 'Drawn by lot to sit on the town council' : 'Joined the town council'); }
}

function leaveOffice(t: Town, p: Person): void { p.job = t.on.lifecycle && p.age > 65 ? 'retired' : 'none'; }

export function newCouncil(t: Town, live: Person[]): void {
  const old = live.filter(p => p.job === 'official' && p.alive && p.here);
  if (t.on.council) {
    for (const p of old) leaveOffice(t, p);
    seat(t, pick(t, live.filter(p => !old.includes(p)), SEATS, 70));
    return;
  }
  let n = Math.max(SEATS, live.filter(p => p.job === 'official').length);
  for (const p of old) p.job = 'none';
  for (const p of live) {
    if (!n) break;
    if (p.alive && p.here && !p.jail && !p.crimes && p.job === 'worker' && t.r(p.id, 70) < 0.25) { t.quit(p); p.job = 'official'; n--; t.mem(p, 'Joined the town council'); }
  }
}

export function fillCouncil(t: Town, residents: Person[]): void {
  const empty = SEATS - residents.filter(p => p.job === 'official').length;
  if (empty > 0) seat(t, pick(t, residents, empty, 81));
}

/** Once a year. Elected governments can be thrown out, lotteries draw again, appointed rulers stay. */
export function election(t: Town, live: Person[]): void {
  const { rulers } = t.policy;
  if (rulers === 'appointed') return;
  if (rulers === 'lottery') { newCouncil(t, live); t.note('council', 'A new council was drawn by lot', null); return; }
  let no = 0, all = 0;
  for (const p of t.people) if (p.alive && p.here && !p.jail) { all++; if (!t.approves(p)) no++; }
  if (no > all / 2) {
    t.count.votedOut++;
    t.note('vote', 'Voters threw the government out, ' + Math.round(no / all * 100) + '% against', null, 'a new council takes over');
    newCouncil(t, live);
    for (const p of live) { p.griev *= 0.7; p.legit = Math.min(1, p.legit + 0.1); }
  } else t.note('vote', 'The government won the election with ' + Math.round((all - no) / Math.max(1, all) * 100) + '%', null);
}
