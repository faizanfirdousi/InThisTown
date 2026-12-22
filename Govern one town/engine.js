/* Town engine. No drawing in here, so it can run in the page or in Node.
   One step = one day. Every random draw is a hash of (seed, person, day, purpose),
   so two towns with the same seed get the same luck and differ only by policy. */
(function (root) {
'use strict';
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
function hash(a, b, c, d) {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f) ^ Math.imul(d + 1, 0x165667b1);
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}
const ORDINARY = { days: 5, hours: 8, ritual: 0, tax: 18, minWage: 5, ubi: 0, print: 0, police: 8, jail: 40, clinic: 60,
  crackdown: false, borders: false, elections: true, courts: true, press: true };
const ASSUME = { fatigue: 1, bonding: 1, deterrence: 1, resent: 1 };
const FIRST = 'Asha Bram Cleo Dov Esme Farid Greta Hugo Ines Jonas Kaya Lior Mira Nils Oona Pavel Quinn Rosa Silas Tara Umar Vera Wren Yusuf Zola Anya Bruno Dalia Emil Freya Goran Hana Ivo Juno Kiran Lena Marek Nadia Otis Priya Remy Sana Theo Uma Viktor Willa Yara Zane'.split(' ');
const LAST = 'Alder Birch Calder Dunmore Eastley Fenn Garrow Holt Ives Kestrel Lark Marsh Norcott Oakes Penhale Quill Rook Sedge Thorne Upwell Vale Wick Yarrow'.split(' ');
const FOOD = 0.6, BASEP = 5, YEAR = 360;

class Town {
  constructor(seed, policy, assume, keepLog) {
    this.seed = seed; this.policy = Object.assign({}, ORDINARY, policy); this.assume = Object.assign({}, ASSUME, assume);
    this.log = !!keepLog; this.news = []; this.day = 0; this.people = [];
    this.price = BASEP; this.treasury = 6000; this.stock = 700; this.minted = 0; // minted: money entering or leaving town
    this.firms = []; this.protest = 0; this.protestRun = 0; this.unsafe = 0; this.graft = 0; this.falls = 0;
    this.hist = []; this.count = { theft: 0, fraud: 0, assault: 0, sexual: 0, sexualReported: 0, murder: 0, graft: 0, stolen: 0, deaths: 0, left: 0, came: 0, votedOut: 0, falls: 0 };
    this.week = { gdp: 0, hours: 0, crime: 0, violent: 0 };
    for (let i = 0; i < 240; i++) this.add(true);
    for (let f = 0; f < 12; f++) {
      this.firms.push({ id: f, cash: 2300, wage: 10, owner: f * 17 + 3, staff: 0, out: 0 });
      this.people[f * 17 + 3].owns = f; this.people[f * 17 + 3].job = 'owner'; this.people[f * 17 + 3].cash += 400;
    }
    let off = 0;
    for (const p of this.people) {
      if (p.job === 'owner' || p.age > 65) { if (p.age > 65 && p.job !== 'owner') p.job = 'retired'; continue; }
      if (off < 5 && p.greed + p.skill * 0.3 > 0.72) { p.job = 'official'; off++; }
      else if (this.r(p.id, 9) < 0.94) { p.job = 'worker'; p.firm = p.id % 12; this.firms[p.firm].staff++; }
    }
    for (const p of this.people) this.befriend(p, 5);
    this.staffPolice();
    this.money0 = this.money();
  }
  r(id, ch) { return hash(this.seed, id, this.day, ch); }
  add(start) {
    const id = this.people.length, t = k => hash(this.seed, id, 7777, k), bell = k => (t(k) + t(k + 50) + t(k + 100)) / 3;
    const p = { id, name: FIRST[Math.floor(t(1) * FIRST.length)] + ' ' + LAST[Math.floor(t(2) * LAST.length)], age: 19 + Math.floor(Math.pow(t(3), 1.25) * 58),
      empathy: bell(4), impulse: bell(5), greed: bell(6), conform: bell(7), caution: bell(8), courage: bell(9), skill: 0.6 + bell(10) * 0.8,
      cash: start ? 60 + 140 * Math.pow(t(11), 2) + 40 * t(12) : 90, job: 'none', firm: -1, owns: -1, fatigue: 0.28, stress: 0.25, health: 0.75 + 0.25 * t(13),
      belong: 0.5, griev: 0.05, legit: 0.72, lean: bell(14) - 0.5, caught: 0.3, enemy: -1, hate: 0, partner: -1, friends: [], jail: 0, hungry: 0, shock: 0, alive: true, here: true,
      life: [], where: 'home', crimes: 0, protesting: false };
    this.people.push(p);
    if (!start) { this.minted += p.cash; this.befriend(p, 2); }
    return p;
  }
  befriend(p, n) {
    const N = this.people.length;
    for (let k = 0; k < n * 4 && p.friends.length < n; k++) {
      const near = hash(this.seed, p.id, 5555 + this.day, k) < 0.7, h = hash(this.seed, p.id, 6666 + this.day, k);
      const q = this.people[near ? (p.id + 1 + Math.floor(h * 9)) % N : Math.floor(h * N)];
      if (q !== p && q.here && q.alive && !p.friends.includes(q.id)) { p.friends.push(q.id); if (q.friends.length < 9 && !q.friends.includes(p.id)) q.friends.push(p.id); }
    }
  }
  money() { let m = this.treasury; for (const f of this.firms) m += f.cash; for (const p of this.people) if (p.here && p.alive) m += p.cash; return m; }
  note(kind, text, p, why) {
    if (!this.log) return;
    const e = { day: this.day, kind, text, why: why || '', who: p ? p.id : -1 };
    this.news.push(e); if (this.news.length > 400) this.news.splice(0, 100);
  }
  mem(p, text) { if (this.log) { p.life.push([this.day, text]); if (p.life.length > 40) p.life.splice(0, 10); } }
  why(parts) { return parts.filter(a => a[0] > 0.12).sort((a, b) => b[0] - a[0]).slice(0, 3).map(a => a[1]).join(', '); }
  staffPolice() {
    let have = this.people.filter(p => p.here && p.alive && p.job === 'police');
    const want = this.policy.police;
    while (have.length > want) { const p = have.pop(); p.job = 'none'; this.mem(p, 'Let go from the police'); }
    if (have.length < want) for (const p of this.people) {
      if (have.length >= want) break;
      if (p.here && p.alive && !p.jail && p.job === 'none' && p.age < 60 && p.crimes === 0) { p.job = 'police'; p.firm = -1; have.push(p); }
    }
    if (have.length < want) for (const p of this.people) {
      if (have.length >= want) break;
      if (p.here && p.alive && !p.jail && p.job === 'worker' && p.age < 55 && p.conform > 0.55) { this.quit(p); p.job = 'police'; have.push(p); }
    }
    this.cops = have.length;
  }
  quit(p) { if (p.firm >= 0) { this.firms[p.firm].staff--; p.firm = -1; } if (p.job === 'worker') p.job = 'none'; }
  gone(p) { // leaves the simulation, dead or departed
    this.quit(p);
    if (p.owns >= 0) { // the firm passes to partner, friend or the richest person
      let h = p.partner >= 0 ? this.people[p.partner] : null;
      if (!h || !h.here || !h.alive || h.owns >= 0) h = this.people.find(q => q.here && q.alive && q !== p && q.owns < 0 && !q.jail && (q.job === 'worker' || q.job === 'none'));
      if (h) { this.quit(h); h.owns = p.owns; h.job = 'owner'; this.firms[p.owns].owner = h.id; this.mem(h, 'Took over a business from ' + p.name); }
      p.owns = -1;
    }
    p.job = 'none';
  }
  die(p, how) {
    p.alive = false; this.count.deaths++;
    let heir = p.partner >= 0 ? this.people[p.partner] : null;
    if (!heir || !heir.alive || !heir.here) heir = p.friends.map(i => this.people[i]).find(q => q.alive && q.here);
    if (heir) heir.cash += p.cash; else this.treasury += p.cash;
    p.cash = 0; this.gone(p); this.mem(p, how);
    for (const i of p.friends) { const q = this.people[i]; if (q.alive && q.here) { q.shock = clamp(q.shock + (i === p.partner ? 0.6 : 0.15)); this.mem(q, (i === p.partner ? 'Lost their partner ' : 'Lost a friend, ') + p.name); } }
    if (p.partner >= 0) this.people[p.partner].partner = -1;
  }
  /* Chance the town actually catches someone. Depends on officers per head and honest courts. */
  catchP(k) { const per = this.cops * 100 / Math.max(1, this.pop); return (1 - Math.exp(-k * per * (this.payCut ? 0.6 : 1))) * (this.policy.courts ? 1 : 0.75); }
  arrest(p, days, what) {
    if (days <= 0) { this.mem(p, 'Caught for ' + what + ' but not jailed'); return; }
    p.jail = Math.round(days); this.quit(p); if (p.job === 'police' || p.job === 'official') p.job = 'none';
    this.mem(p, 'Jailed ' + p.jail + ' days for ' + what);
  }
  learn(p, caught) { p.caught += 0.35 * ((caught ? 1 : 0) - p.caught); for (const i of p.friends) { const q = this.people[i]; q.caught += 0.06 * ((caught ? 1 : 0) - q.caught); } }
  wrong(v, p, hate) { if (hate > v.hate) { v.enemy = p.id; v.hate = clamp(hate); } p.friends = p.friends.filter(i => i !== v.id); v.friends = v.friends.filter(i => i !== p.id); if (v.partner === p.id) { v.partner = -1; p.partner = -1; } }

  step() {
    const P = this.policy, A = this.assume, ppl = this.people; let live = [];
    for (const p of ppl) if (p.alive && p.here) live.push(p);
    this.pop = live.length;
    const dow = this.day % 7, workday = dow < P.days, ritualDay = P.ritual / 7; // ritual hours are spread evenly over the week
    if (this.day % 7 === 0) this.staffPolice();
    this.payCut = false;
    /* 1. Work and pay */
    const hrs = workday ? Math.max(1, P.hours - 0.4 * ritualDay) : 0, load = Math.pow(hrs / 8, 1.6);
    let output = 0, hours = 0; for (const f of this.firms) f.out = 0;
    const free = clamp(14 - (workday ? hrs + 0 : 1) - ritualDay * 0.6, 0.5, 13);
    const tax = P.tax / 100;
    for (const p of live) {
      p.protesting = false; p.where = 'home';
      if (p.jail > 0) { p.jail--; p.where = 'jail'; p.fatigue *= 0.93; if (p.jail === 0) { p.where = 'home'; this.mem(p, 'Released from jail'); } continue; }
      let worked = false;
      if (workday && (p.job === 'worker' || p.job === 'owner') && this.r(p.id, 1) > 0.01 + 0.12 * Math.max(0, 0.6 - p.health) + 0.06 * p.fatigue * A.fatigue) {
        worked = true; p.where = 'work';
        const eff = clamp(1 - 0.66 * A.fatigue * Math.pow(p.fatigue, 1.5), 0.08) * (0.55 + 0.45 * p.health) * (1.08 - 0.25 * p.stress);
        const q = 3.35 * p.skill * hrs / 8 * eff; output += q; hours += hrs;
        const f = this.firms[p.job === 'owner' ? p.owns : p.firm]; f.out += q;
        if (p.job === 'worker') {
          const w = Math.max(P.minWage, f.wage * p.skill) * hrs / 8, pay = Math.min(w, Math.max(0, f.cash));
          f.cash -= pay; p.cash += pay * (1 - tax); this.treasury += pay * tax;
          if (pay < w * 0.5) { p.shock = clamp(p.shock + 0.03); }
        }
      } else if (workday && (p.job === 'police' || p.job === 'official')) { worked = true; p.where = p.job === 'police' ? 'beat' : 'hall'; hours += hrs; }
      p.fatigue = clamp((p.fatigue + (worked ? 0.062 * load : 0) + 0.004 * ritualDay) * (workday && worked ? 0.92 : 0.78));
    }
    /* 2. Government spending, cut back when the money runs out. Pay and pensions follow prices. */
    if (P.print) { for (const p of live) p.cash += P.print / live.length; this.minted += P.print; } // handed out equally
    const idx = this.price / BASEP, due = p => p.jail ? 0 : P.ubi + idx * (p.job === 'police' ? 6.4 : p.job === 'official' ? 10.3 : p.job === 'retired' ? 5 : p.job === 'none' ? 3 : 0);
    let need = P.clinic * idx; for (const p of live) need += due(p);
    const share = need > 0 ? clamp(this.treasury / need) : 1;
    this.payCut = share < 0.7; this.treasury -= need * share;
    for (const p of live) p.cash += due(p) * share;
    for (const f of this.firms) f.cash += P.clinic * idx * share / 12; // clinic staff are paid through the firms
    /* 3. Market: food first, then everything else with the time and money left */
    this.stock = this.stock * 0.97 + output;
    const pr = this.price; let sold = 0, wanted = 0, avail = this.stock, rev = 0;
    const spendTime = 0.45 + 0.07 * free;
    for (const p of live) {
      if (p.jail) { continue; }
      const can = Math.min(FOOD, p.cash / pr, avail / Math.max(1, live.length) * 3); wanted += FOOD;
      p.cash -= can * pr; rev += can * pr; sold += can; avail -= can;
      if (can < FOOD * 0.7) { p.hungry++; if (p.hungry === 4) this.mem(p, 'Could not afford enough food'); } else p.hungry = Math.max(0, p.hungry - 2);
    }
    for (const p of live) {
      if (p.jail) continue;
      const m = Math.max(0, p.cash / pr - 9), w = 0.044 * spendTime * m / (1 + m / 1200); wanted += w;
      const q = Math.min(w, Math.max(0, avail) * 0.05 + 0.2, Math.max(0, avail)); p.cash -= q * pr; rev += q * pr; sold += q; avail -= q;
      if (!workday && !p.jail && w > 0.4 && this.r(p.id, 20) < 0.4) p.where = 'market';
    }
    this.stock = Math.max(0, avail);
    for (const f of this.firms) f.cash += rev / 12;
    const goal = Math.max(120, wanted * 1.8);
    this.price = clamp(pr * (1 + 0.008 * clamp((goal - this.stock) / goal, -1, 1)), 0.5, 500);
    /* 4. Hiring, firing, wages, profits */
    if (dow === 6) {
      let seekers = live.filter(p => p.job === 'none' && !p.jail && p.age <= 65);
      const force = live.filter(p => p.job === 'worker').length + seekers.length, un = force ? seekers.length / force : 0; this.unemp = un;
      for (const f of this.firms) {
        const pay = Math.max(1, f.staff * f.wage * P.days * P.hours / 8);
        if (un < 0.05) f.wage *= 1.01; else if (un > 0.1) f.wage *= 0.99;
        if (f.cash < pay * 1.6) f.wage *= 0.985; f.wage += 0.3 * (0.6 * this.price * 3.2 - f.wage);
        f.wage = Math.max(1, f.wage);
        if (f.cash < pay * 1.0 && f.staff > 3) {
          const s = live.filter(p => p.firm === f.id); s.sort((a, b) => a.skill - b.skill);
          for (let k = 0; k < Math.ceil(f.staff * 0.08); k++) { const p = s[k]; if (!p) break; this.quit(p); p.shock = clamp(p.shock + 0.2); this.mem(p, 'Laid off'); }
        } else if (f.cash > pay * 1.8 && seekers.length) {
          for (let k = 0; k < 2 && seekers.length; k++) { const i = Math.floor(hash(this.seed, f.id, this.day, 40 + k) * seekers.length), p = seekers.splice(i, 1)[0]; if (p.crimes && this.r(p.id, 41) < 0.5) continue; p.job = 'worker'; p.firm = f.id; f.staff++; this.mem(p, 'Found a job'); }
        }
        const spare = f.cash - pay * 2.5; if (spare > 0) { const d = spare * 0.35, o = ppl[f.owner]; f.cash -= d; if (o.alive && o.here) { o.cash += d * (1 - tax); this.treasury += d * tax; } else this.treasury += d; }
      }
      for (const p of live) if (p.job === 'worker' && this.r(p.id, 42) < 0.006) { this.quit(p); this.mem(p, 'Left their job'); }
    }
    /* 5. Body, mind and opinion of the state */
    let crimeToday = 0, violentToday = 0;
    const visible = clamp(this.graft * (P.press ? 1 : 0.3));
    const force = A.resent * (0.09 * (P.crackdown ? 1 : 0) + 0.06 * (P.borders ? 1 : 0) + 0.5 * clamp((P.days * P.hours - 42) / 42, 0, 1.5) + Math.max(0, tax - 0.3) * 0.7);
    const extraRest = 0.004 * Math.sqrt(P.clinic * share / 60);
    for (const p of live) {
      const poor = p.jail ? 0.3 : clamp(1 - p.cash / (this.price * FOOD * 28)); p.poor = poor;
      let attends = false;
      if (P.ritual > 0 && !p.jail) {
        attends = p.conform + 0.25 > 0.15 + 0.5 * this.r(p.id, 30) + p.griev * 0.4;
        if (!attends && this.r(p.id, 31) < 0.15) { const fine = Math.min(p.cash, 5); p.cash -= fine; this.treasury += fine; p.griev = clamp(p.griev + 0.02 * A.resent); }
        if (attends && this.r(p.id, 32) < 0.5) p.where = 'square';
      }
      let fr = 0; for (const i of p.friends) { const q = ppl[i]; if (q.alive && q.here && !q.jail) fr++; }
      const tie = 0.1 + 0.058 * free * Math.min(1, fr / 5) + (p.partner >= 0 ? 0.1 : 0) + (attends ? 0.13 * A.bonding * Math.sqrt(ritualDay) : 0) - (p.jail ? 0.2 : 0);
      p.belong += 0.03 * (clamp(tie) - p.belong);
      const st = 0.08 + 0.35 * poor + 0.3 * p.fatigue + 0.25 * (1 - p.belong) + 0.15 * clamp(this.unsafe * 6) + 0.6 * p.shock + 0.1 * p.hate;
      p.stress += 0.12 * (clamp(st) - p.stress); p.shock *= 0.985; p.hate *= 0.994;
      p.health = clamp(p.health + extraRest + 0.001 - 0.0065 * p.fatigue * p.fatigue * A.fatigue - 0.005 * p.stress - (p.hungry > 3 ? 0.012 : 0) - (p.age > 60 ? 0.0006 : 0), 0, 1);
      const hard = 0.5 * poor + 0.3 * p.stress + 0.2 * p.fatigue;
      const lt = 0.78 - 0.75 * visible - 0.25 * clamp(this.unsafe * 6) - (P.elections ? 0 : 0.12) - (P.courts ? 0 : 0.12) - (P.press ? 0 : 0.05) + 0.12 * (p.conform - 0.5) - (this.payCut ? 0.12 : 0) + (P.ubi > 0 ? 0.04 : 0);
      p.legit += 0.02 * (clamp(lt) - p.legit);
      const gt = hard * (1 - p.legit) + force * (1.25 - p.conform) + A.resent * 0.055 * ritualDay * clamp(1.3 - p.conform * 1.2);
      p.griev += 0.035 * (clamp(gt) - p.griev);
      const base = 0.000006 * Math.exp(Math.max(0, p.age - 30) * 0.062); // chance of natural death per day
      if (this.r(p.id, 33) < base * (1 + 6 * Math.pow(1 - p.health, 2)) + (p.health < 0.06 ? 0.004 : 0)) { this.note('death', p.name + ' died, aged ' + p.age, p, p.health < 0.2 ? 'poor health' : ''); this.die(p, 'Died'); }
    }
    /* 6. Choices, legal or not. An opening comes up, the person weighs it. */
    const term = Math.min(1.6, P.jail / 60), N = live.length;
    for (const p of live) {
      if (!p.alive || p.jail) continue;
      const deter = A.deterrence * p.caught * (0.25 + term) * (0.35 + p.caution), moral = 1.05 * p.empathy + 0.35 * p.conform;
      const mood = 0.55 * p.impulse * p.stress * 2, noise = (this.r(p.id, 2) + this.r(p.id, 3) - 1) * 0.55;
      if (p.job === 'official' && this.r(p.id, 4) < 0.12 && this.treasury > 300) {
        const risk = P.courts ? (P.press ? 0.2 : 0.12) : (P.press ? 0.05 : 0.008);
        const u = 1.1 * p.greed + 0.2 - 0.7 * p.empathy - risk * 5 * (0.4 + p.caution) * A.deterrence - (P.elections ? 0.12 : 0) + noise;
        if (u > 0) {
          const amt = this.treasury * (0.015 + 0.05 * p.greed); this.treasury -= amt; p.cash += amt; this.count.graft++; this.count.stolen += amt;
          this.graft = clamp(this.graft + 0.05); p.crimes++; const c = this.r(p.id, 5) < risk; this.mem(p, 'Took ' + Math.round(amt) + ' crowns from the treasury');
          if (c) { this.note('graft', p.name + ' was caught stealing from the treasury', p, 'audits or the press found it'); const back = Math.min(p.cash, amt); p.cash -= back; this.treasury += back; this.arrest(p, P.jail * 1.5, 'stealing public money'); this.graft = clamp(this.graft + 0.04); continue; }
          else this.note('graft', p.name + ', an official, took ' + Math.round(amt) + ' crowns of public money', p, this.why([[p.greed, 'greed'], [0.5 - risk * 2.4, 'little chance of being caught'], [0.5 - p.empathy, 'low concern for others']]));
        }
      }
      if (this.r(p.id, 6) > 0.16) continue; // no opening today
      let v = ppl[Math.floor(this.r(p.id, 7) * ppl.length)]; const okV = v !== p && v.alive && v.here && !v.jail;
      const kind = this.r(p.id, 8);
      if (kind < 0.5 && okV) { // theft
        const u = 1.05 * p.poor + 0.35 * p.greed + mood + 0.25 * clamp(p.hungry / 4) + 0.2 * p.griev - moral - deter - 0.44 + noise;
        if (u > 0 && v.cash > 8) {
          const amt = Math.min(v.cash * (0.12 + 0.2 * this.r(p.id, 10)), 120); v.cash -= amt; p.cash += amt; this.count.theft++; crimeToday++; p.crimes++; v.shock = clamp(v.shock + 0.08);
          const why = this.why([[p.poor, 'short of money'], [clamp(p.hungry / 4), 'hungry'], [p.greed - 0.4, 'greed'], [mood, 'stress and impulse'], [0.35 - p.caught, 'did not expect to be caught']]);
          const c = this.r(p.id, 11) < this.catchP(0.11); this.learn(p, c); const seen = c || this.r(p.id, 12) < 0.35;
          this.mem(p, 'Stole ' + Math.round(amt) + ' crowns from ' + v.name + (why ? ' (' + why + ')' : '')); this.mem(v, 'Robbed of ' + Math.round(amt) + ' crowns' + (seen ? ' by ' + p.name : ''));
          this.note('theft', p.name + ' stole ' + Math.round(amt) + ' crowns from ' + v.name + (c ? ' and was caught' : ''), p, why); if (seen) this.wrong(v, p, 0.45);
          if (c) this.arrest(p, P.jail, 'theft');
        }
      } else if (kind < 0.72 && p.friends.length) { // deceiving someone who trusts them
        v = ppl[p.friends[Math.floor(this.r(p.id, 13) * p.friends.length)]];
        const u = 0.75 * p.greed + 0.6 * p.poor + 0.2 * mood - 1.15 * moral * 0.85 - deter * 0.55 - 0.42 + noise;
        if (u > 0 && v.alive && v.here && v.cash > 20) {
          const amt = Math.min(v.cash * 0.25, 160); v.cash -= amt; p.cash += amt; this.count.fraud++; crimeToday++; p.crimes++;
          const found = this.r(p.id, 14) < 0.5, why = this.why([[p.greed, 'greed'], [p.poor, 'short of money'], [0.55 - p.empathy, 'low concern for others']]);
          this.mem(p, 'Tricked a friend, ' + v.name + ', out of ' + Math.round(amt) + ' crowns'); this.note('fraud', p.name + ' lied to a friend, ' + v.name + ', and took ' + Math.round(amt) + ' crowns' + (found ? '. The lie came out' : '. Nobody knows'), p, why);
          if (found) { this.wrong(v, p, 0.65); v.shock = clamp(v.shock + 0.15); this.mem(v, 'Betrayed by ' + p.name); }
        }
      } else if (kind < 0.96) { // violence against someone they hate, or whoever is near
        const foe = p.hate > 0.2 && p.enemy >= 0 && ppl[p.enemy].alive && ppl[p.enemy].here && !ppl[p.enemy].jail; if (foe) v = ppl[p.enemy]; else if (!okV) continue;
        const u = (foe ? 0.95 * p.hate : 0) + 1.7 * mood + 0.2 * p.griev + 0.25 * p.stress - 1.05 * moral - deter * 0.8 - 0.5 + noise;
        if (u > 0) {
          const kill = foe && u > 0.3 + 0.4 * p.empathy, why = this.why([[foe ? p.hate : 0, 'hatred of ' + v.name], [p.stress - 0.2, 'stress'], [p.impulse - 0.35, 'poor impulse control'], [p.poor * 0.6, 'poverty'], [0.3 - p.caught, 'did not expect to be caught']]);
          violentToday++; crimeToday++; p.crimes++; const c = this.r(p.id, 15) < this.catchP(kill ? 0.45 : 0.2); this.learn(p, c); v.health -= 0.15 + 0.3 * this.r(p.id, 16);
          if (kill || v.health <= 0) { this.count.murder++; this.mem(p, 'Killed ' + v.name + (why ? ' (' + why + ')' : '')); this.note('murder', p.name + ' killed ' + v.name + (c ? ' and was arrested' : '. No arrest'), p, why);
            for (const i of v.friends.slice()) { const q = ppl[i]; if (q !== p && q.alive && q.here) { q.hate = clamp(i === v.partner ? 0.95 : 0.5 + 0.2 * q.empathy); q.enemy = p.id; } } this.die(v, 'Killed by ' + p.name); if (c) this.arrest(p, Math.max(P.jail * 12, 0), 'murder'); }
          else { this.count.assault++; v.shock = clamp(v.shock + 0.25); this.wrong(v, p, 0.75); this.mem(p, 'Attacked ' + v.name + (why ? ' (' + why + ')' : '')); this.mem(v, 'Attacked by ' + p.name); this.note('assault', p.name + ' attacked ' + v.name + (c ? ' and was arrested' : ''), p, why); if (c) this.arrest(p, P.jail * 2, 'assault'); }
        }
      } else if (okV) { // sexual violence: counted, never described. Impunity matters most.
        const u = 0.5 * p.impulse + 0.45 * (1 - p.empathy) + 0.25 * (P.courts ? 0 : 1) - 1.15 * moral * 0.8 - deter - 0.44 + noise;
        if (u > 0) { this.count.sexual++; crimeToday++; violentToday++; p.crimes++; v.shock = clamp(v.shock + 0.6); v.health = clamp(v.health - 0.15, 0.05);
          const told = this.r(p.id, 17) < 0.1 + 0.35 * v.legit + (P.courts ? 0.1 : 0); if (told) this.count.sexualReported++; const c = told && this.r(p.id, 18) < this.catchP(0.2); this.learn(p, c); if (c) this.arrest(p, P.jail * 6, 'a violent crime'); }
      }
    }
    this.unsafe += 0.05 * ((crimeToday + violentToday * 2) / Math.max(1, N) * 7 - this.unsafe); this.graft *= 0.985;
    /* 7. Protest, after Epstein (2002): anger minus the risk of arrest */
    const act = this.protest + 1, pa = 1 - Math.exp(-2.3 * this.cops * (P.crackdown ? 2.2 : 0.8) / act / 3); let prot = 0;
    for (const p of live) {
      if (!p.alive || p.jail || p.job === 'police') continue;
      if (p.griev - 0.3 * pa * (1.1 - p.courage) * (P.crackdown ? 1.3 : 0.6) * A.deterrence > 0.27) { prot++; p.protesting = true; p.where = 'square'; if (P.crackdown && this.r(p.id, 50) < 0.03 * this.cops / 8) { this.arrest(p, P.jail * 0.5, 'protesting'); for (const i of p.friends) ppl[i].griev = clamp(ppl[i].griev + 0.03 * A.resent); } }
    }
    if (prot > 12 && this.protest <= 12) this.note('protest', prot + ' people are protesting in the square', null, '');
    this.protest = prot; this.protestRun = prot > N * 0.3 ? this.protestRun + 1 : Math.max(0, this.protestRun - 1);
    if (this.protestRun > 40) {
      this.count.falls++; this.protestRun = 0; this.note('fall', 'The town hall was stormed and the government fell', null, 'a third of the town protested for weeks');
      this.newCouncil(live); const loot = this.treasury * 0.4; this.treasury -= loot; for (const p of live) if (p.protesting && prot) p.cash += loot / prot; if (!prot) this.treasury += loot;
      for (const p of live) { p.griev *= 0.35; p.legit = clamp(p.legit + 0.25); }
    }
    /* 8. Pairing up, leaving, arriving, voting */
    if (this.day % 10 === 5) for (const p of live) {
      if (!p.alive || p.jail) continue;
      if (p.partner < 0 && p.friends.length && this.r(p.id, 60) < 0.05 * free / 8) { const q = ppl[p.friends[Math.floor(this.r(p.id, 61) * p.friends.length)]]; if (q.alive && q.here && !q.jail && q.partner < 0 && Math.abs(q.age - p.age) < 16) { p.partner = q.id; q.partner = p.id; if (!q.friends.includes(p.id)) q.friends.push(p.id); this.mem(p, 'Moved in with ' + q.name); this.mem(q, 'Moved in with ' + p.name); this.note('pair', p.name + ' and ' + q.name + ' moved in together', p, ''); } }
      else if (p.partner >= 0 && p.stress > 0.55 && this.r(p.id, 62) < 0.03) { const q = ppl[p.partner]; q.partner = -1; p.partner = -1; p.shock = clamp(p.shock + 0.25); q.shock = clamp(q.shock + 0.25); this.mem(p, 'Split up with ' + q.name); this.mem(q, 'Split up with ' + p.name); }
      if (p.friends.length < 5 && this.r(p.id, 63) < 0.04 * free) this.befriend(p, p.friends.length + 1);
      if (!P.borders && p.griev > 0.2 + 0.25 * p.belong && p.cash > this.price * 6 && this.r(p.id, 64) < 0.1) {
        p.here = false; this.count.left++; this.minted -= p.cash; this.mem(p, 'Left town'); this.note('left', p.name + ' left town for good', p, this.why([[p.poor, 'poverty'], [p.griev, 'anger at the government'], [p.fatigue - 0.3, 'exhaustion'], [0.4 - p.belong, 'loneliness']])); this.gone(p);
        if (p.partner >= 0) { ppl[p.partner].partner = -1; ppl[p.partner].shock = 0.4; p.partner = -1; } }
    }
    this.day++;
    this.week.gdp += sold * BASEP; this.week.hours += hours; this.week.crime += crimeToday; this.week.violent += violentToday;
    if (this.day % 7 === 0) this.weekly();
    if (P.elections && this.day % YEAR === 0) {
      let no = 0, all = 0; for (const p of ppl) if (p.alive && p.here && !p.jail) { all++; if (!this.approves(p)) no++; }
      if (no > all / 2) { this.count.votedOut++; this.note('vote', 'Voters threw the government out, ' + Math.round(no / all * 100) + '% against', null, 'a new council takes over'); this.newCouncil(live); for (const p of live) { p.griev *= 0.7; p.legit = clamp(p.legit + 0.1); } }
      else this.note('vote', 'The government won the election with ' + Math.round((all - no) / all * 100) + '%', null, '');
    }
  }
  newCouncil(live) { const old = live.filter(p => p.job === 'official'); let n = Math.max(5, old.length); for (const p of old) p.job = 'none'; for (const p of live) { if (!n) break; if (p.alive && p.here && !p.jail && !p.crimes && p.job === 'worker' && this.r(p.id, 70) < 0.25) { this.quit(p); p.job = 'official'; n--; this.mem(p, 'Joined the town council'); } } }
  approves(p) { return p.legit - p.griev * 1.3 + 0.1 * p.belong + 0.7 * p.lean > 0.63; }
  says(p) { const P = this.policy, fear = (P.press ? 0 : 0.35) + (P.crackdown ? 0.3 : 0) + (P.courts ? 0 : 0.2); return this.approves(p) || p.courage < fear; }
  weekly() {
    const L = this.people.filter(p => p.alive && p.here), n = L.length || 1; let s = { w: 0, f: 0, b: 0, a: 0, sa: 0, h: 0, g: 0, poor: 0 };
    let off = 0;
    for (const p of L) { s.w += 1 - (0.38 * p.stress + 0.2 * p.fatigue + 0.17 * (1 - p.belong) + 0.13 * p.poor + 0.12 * (1 - p.health)); s.f += p.fatigue; s.b += p.belong; s.h += p.health; if (this.approves(p)) s.a++; if (this.says(p)) s.sa++; if (p.poor > 0.6) s.poor++; if (p.job === 'official') off++; }
    const c = L.map(p => p.cash).sort((a, b) => a - b), tot = c.reduce((a, b) => a + b, 0) || 1; let acc = 0; c.forEach((x, i) => { acc += (2 * (i + 1) - n - 1) * x; });
    this.hist.push({ day: this.day, gdp: this.week.gdp / 7, perHour: this.week.hours ? this.week.gdp / this.week.hours : 0, perHead: this.week.gdp / 7 / n, crime: this.week.crime / n * 1000, well: s.w / n * 100, tired: s.f / n * 100, belong: s.b / n * 100, health: s.h / n * 100,
      approve: s.a / n * 100, says: s.sa / n * 100, gini: acc / (n * tot) * 100, unemp: (this.unemp || 0) * 100, pop: n, price: this.price, treasury: this.treasury, poor: s.poor / n * 100 });
    this.week = { gdp: 0, hours: 0, crime: 0, violent: 0 };
    const h = this.hist[this.hist.length - 1];
    if (!this.policy.borders && n < 262 && h.well > 52 && h.unemp < 14) { const k = 1 + (n < 225 ? 1 : 0); for (let i = 0; i < k; i++) if (hash(this.seed, i, this.day, 80) < 0.45) { const p = this.add(false); this.count.came++; this.mem(p, 'Arrived in town'); } }
    if (off < 5) { const p = L.find(q => q.job === 'worker' && q.crimes === 0 && this.r(q.id, 81) < 0.1); if (p) { this.quit(p); p.job = 'official'; this.mem(p, 'Joined the town council'); } }
  }
  run(days) { for (let i = 0; i < days; i++) this.step(); return this; }
  avg(key, from) { const h = this.hist.filter(x => x.day > from); return h.reduce((a, x) => a + x[key], 0) / (h.length || 1); }
}
root.TownSim = { Town, ORDINARY, ASSUME, YEAR, hash };
if (typeof module !== 'undefined') module.exports = root.TownSim;
})(typeof window !== 'undefined' ? window : globalThis);
