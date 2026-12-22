{
const { Town, ORDINARY, ASSUME, YEAR, hash } = window.TownSim, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fmt = (x, d = 0) => (Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x).toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d });
/* ---------- what can be decided ---------- */
const CONTROLS = [
 ['Work and time', [['days', 'Working days a week', 2, 7, 1, v => v, '7 means nobody has a weekend'], ['hours', 'Hours in a working day', 4, 14, 1, v => v + ' h', ''], ['ritual', 'Mandatory rituals', 0, 14, 1, v => v ? v + ' h a week' : 'None', 'Takes free time and some work time. Skipping it can mean a fine']]],
 ['Money', [['tax', 'Income tax', 0, 60, 1, v => v + '%', 'Pays for police, pensions, benefits and the clinic'], ['minWage', 'Minimum daily wage', 0, 16, 1, v => v + ' cr', ''], ['ubi', 'Basic income for everyone', 0, 8, 1, v => v ? v + ' cr a day' : 'None', ''], ['print', 'Print money and hand it out', 0, 1500, 50, v => v ? v + ' cr a day' : 'None', ''], ['clinic', 'Clinic budget', 0, 300, 10, v => v + ' cr a day', '']]],
 ['Order', [['police', 'Police officers', 0, 40, 1, v => v, ''], ['jail', 'Jail for theft', 0, 180, 5, v => v ? v + ' days' : 'None', 'Worse crimes are multiples of this'], ['crackdown', 'Arrest protesters', 0], ['borders', 'Forbid people to leave', 0]]],
 ['Who can hold you to account', [['elections', 'Yearly elections', 0], ['courts', 'Independent courts and audits', 0], ['press', 'Free press', 0, 0, 0, 0, 'Without it, people tell pollsters what you want to hear']]],
];
const PRESETS = { noweekend: ['No weekends', { days: 7 }], threeday: ['Three-day week', { days: 3 }], rituals: ['Forced daily rituals', { ritual: 7 }], unaccountable: ['No accountability', { elections: false, courts: false, press: false }], nopolice: ['No police', { police: 0 }], ubi: ['Basic income', { ubi: 3, tax: 40 }], iron: ['Iron rule', { elections: false, courts: false, press: false, crackdown: true, borders: true, days: 7, hours: 10, ritual: 7 }] };
const METRICS = [['gdp', 'Output per day', 0, ' cr'], ['perHour', 'Output per hour worked', 2, ' cr'], ['well', 'Wellbeing', 0, '/100'], ['crime', 'Crimes a week per 1,000', 1, ''], ['tired', 'Tiredness', 0, '/100'], ['belong', 'Sense of belonging', 0, '/100'], ['approve', 'Real approval', 0, '%'], ['gini', 'Wealth inequality', 0, '/100'], ['unemp', 'Unemployment', 1, '%'], ['health', 'Health', 0, '/100'], ['price', 'Price level', 1, ' cr'], ['pop', 'Population', 0, '']];
const ASS = { fatigue: ['How much tiredness hurts', 'Lower output and health when people are exhausted'], bonding: ['How much rituals bond people', 'Belonging gained from doing things together'], deterrence: ['How much punishment scares people', 'Weight people give to being caught'], resent: ['How much force is resented', 'Anger from being compelled'] };

/* ---------- state: a seed plus a list of dated decisions replays exactly ---------- */
let seed = 11, assume = { ...ASSUME }, changes = [], mine, ctrl, picked = -1, playing = true, speed = 4, tab = 'decide', filter = 'all';
const policy = { ...ORDINARY };
function build(toDay) {
  mine = new Town(seed, ORDINARY, assume, true); ctrl = new Town(seed, ORDINARY, assume, false);
  let i = 0; while (mine.day < toDay) { while (i < changes.length && changes[i].day <= mine.day) Object.assign(mine.policy, changes[i++].set); mine.step(); ctrl.step(); }
  while (i < changes.length) Object.assign(mine.policy, changes[i++].set);
  Object.assign(policy, mine.policy);
}
const snap = () => ({ seed, assume, changes, day: mine.day, playing, speed, tab, picked });
function save() { try { localStorage.setItem('bellmere', JSON.stringify(snap())); } catch (e) {} }
function decide(set) {
  const real = {}; for (const k in set) if (policy[k] !== set[k]) real[k] = set[k];
  if (!Object.keys(real).length) return;
  Object.assign(policy, real); Object.assign(mine.policy, real); changes.push({ day: mine.day, set: real }); syncControls(); save(); if (!playing) paint();
}

/* ---------- decisions panel ---------- */
$('presets').innerHTML = Object.entries(PRESETS).map(([k, [n]]) => `<button data-p="${k}">${n}</button>`).join('') + '<button data-p="">Ordinary rules</button>';
$('presets').onclick = e => { const b = e.target.closest('button'); if (b) decide(b.dataset.p ? { ...ORDINARY, ...PRESETS[b.dataset.p][1] } : { ...ORDINARY }); };
$('controls').innerHTML = CONTROLS.map(([g, list]) => `<fieldset><legend>${g}</legend>` + list.map(([k, n, a, b, s, , help]) => b ? `<div class="ctl" id="w-${k}"><label for="c-${k}">${n}</label><output id="o-${k}"></output><input type="range" id="c-${k}" min="${a}" max="${b}" step="${s}"><small>${help}</small></div>` : `<div class="ctl" id="w-${k}"><label for="c-${k}">${n}</label><input type="checkbox" role="switch" id="c-${k}"><small>${help || ''}</small></div>`).join('') + '</fieldset>').join('');
const flat = CONTROLS.flatMap(g => g[1]);
for (const [k, , , max, , f] of flat) { const el = $('c-' + k); if (max) { el.oninput = () => $('o-' + k).textContent = f(+el.value); el.onchange = () => decide({ [k]: +el.value }); } else el.onchange = () => decide({ [k]: el.checked }); }
function syncControls() {
  for (const [k, , , max, , f] of flat) { const el = $('c-' + k), ch = policy[k] !== ORDINARY[k]; if (max) { el.value = policy[k]; $('o-' + k).textContent = f(policy[k]); } else el.checked = policy[k]; $('w-' + k).classList.toggle('off', ch); }
  const same = s => Object.keys(ORDINARY).every(k => policy[k] === ({ ...ORDINARY, ...s })[k]);
  for (const b of $('presets').children) b.setAttribute('aria-pressed', same(b.dataset.p ? PRESETS[b.dataset.p][1] : {}));
}

/* ---------- map ---------- */
const cv = $('map'), cx = cv.getContext('2d'), bgc = document.createElement('canvas'); let W = 0, H = 0, U = 1, houses = [], pos = [], pings = [], lastNews = 0;
const PL = { hall: [.5, .2], square: [.5, .47], market: [.2, .5], work: [.84, .27], jail: [.87, .8] };
const river = t => [W * (.02 + t * .30 + .03 * Math.sin(t * 7)), H * (1.02 - t * .0) - 0];
function rect(c, x, y, w, h, f) { c.fillStyle = f; c.fillRect(x, y, w, h); }
function poly(c, pts, f) { c.fillStyle = f; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); }
function shade(c, x, y, w) { c.fillStyle = 'rgba(20,45,20,.22)'; c.beginPath(); c.ellipse(x + w * .22, y, w * .62, w * .16, 0, 0, 7); c.fill(); }
function house(c, x, y, s, k) { const wall = ['#f7efe0', '#f3d9b8', '#e9e6de', '#f2c9a7'][k % 4], roof = ['#b8472e', '#8f3a2b', '#c8643b', '#6e4a3c'][(k >> 2) % 4]; shade(c, x, y, s * 1.3); rect(c, x - s * .5, y - s * .6, s, s * .6, wall); rect(c, x + s * .2, y - s * .6, s * .3, s * .6, 'rgba(60,30,10,.13)'); poly(c, [[x - s * .62, y - s * .58], [x, y - s * 1.12], [x + s * .62, y - s * .58]], roof); poly(c, [[x, y - s * 1.12], [x + s * .62, y - s * .58], [x + s * .2, y - s * .58]], 'rgba(0,0,0,.16)'); rect(c, x - s * .1, y - s * .32, s * .2, s * .32, '#5a4031'); }
function tree(c, x, y, s) { shade(c, x, y, s); rect(c, x - s * .07, y - s * .4, s * .14, s * .4, '#6b4a30'); c.fillStyle = '#3f7a45'; c.beginPath(); c.arc(x, y - s * .75, s * .46, 0, 7); c.fill(); c.fillStyle = '#5b9a56'; c.beginPath(); c.arc(x - s * .12, y - s * .85, s * .28, 0, 7); c.fill(); }
function name(c, t, x, y) { c.font = `800 ${Math.max(13, U * 13)}px Overpass,sans-serif`; c.textAlign = 'center'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(t, x, y); c.fillStyle = '#17211b'; c.fillText(t, x, y); }
function drawTown() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; W = r.width; H = r.height; cv.width = bgc.width = W * d; cv.height = bgc.height = H * d; U = clamp(Math.sqrt(W * H) / 560, .62, 1.5);
  const c = bgc.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); cx.setTransform(d, 0, 0, d, 0, 0);
  rect(c, 0, 0, W, H, '#93bd78'); c.fillStyle = '#86b26d'; c.beginPath(); c.ellipse(W * .2, H * .05, W * .5, H * .32, 0, 0, 7); c.fill(); c.fillStyle = '#9fc684'; c.beginPath(); c.ellipse(W * .7, H * 1.0, W * .5, H * .3, 0, 0, 7); c.fill();
  // fields
  for (let i = 0; i < 9; i++) poly(c, [[W * (.0 + i * .022), 0], [W * (.012 + i * .022), 0], [W * (.0 + i * .017) , H * .2], [W * (-.012 + i * .017), H * .2]], i % 2 ? '#d9b95a' : '#c9a647');
  // river
  c.strokeStyle = '#4f9fc4'; c.lineWidth = 26 * U; c.lineCap = 'round'; c.beginPath(); c.moveTo(-20, H * .74); c.bezierCurveTo(W * .2, H * .68, W * .25, H * 1.0, W * .52, H * .93); c.bezierCurveTo(W * .7, H * .88, W * .68, H * 1.02, W * .74, H * 1.1); c.stroke(); c.strokeStyle = '#86c4dd'; c.lineWidth = 4 * U; c.stroke();
  // roads
  c.strokeStyle = '#e6dcc4'; c.lineWidth = 11 * U; const S = PL.square; const road = p => { c.beginPath(); c.moveTo(W * S[0], H * S[1]); c.lineTo(W * p[0], H * p[1] + 4); c.stroke(); };
  [PL.hall, PL.market, PL.work, PL.jail, [.5, 1.1], [-.05, .5], [1.05, .5], [.3, -.1]].forEach(road);
  c.fillStyle = '#eee4cd'; c.beginPath(); c.ellipse(W * S[0], H * S[1], 58 * U, 30 * U, 0, 0, 7); c.fill(); c.strokeStyle = '#d3c6a6'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(W * S[0], H * S[1], 44 * U, 21 * U, 0, 0, 7); c.stroke();
  // houses and trees, back to front
  houses = []; const items = [], s = 17 * U; const far = (x, y) => Object.entries(PL).every(([k, p]) => Math.hypot(x - W * p[0], (y - H * p[1] + (k === 'square' ? 0 : 14 * U)) * 1.25) > (k === 'square' ? 66 : 54) * U);
  const roadside = (x, y) => [PL.hall, PL.market, PL.work, PL.jail, [.5, 1.1], [-.05, .5], [1.05, .5], [.3, -.1]].every(p => { const ax = W * S[0], ay = H * S[1], bx = W * p[0], by = H * p[1], t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); return Math.hypot(x - ax - t * (bx - ax), y - s * .4 - ay - t * (by - ay)) > 15 * U; });
  const dry = (x, y) => { const p = c.getImageData(clamp(x * d, 0, W * d - 1), clamp((y - 3) * d, 0, H * d - 1), 1, 1).data; return p[2] < 150 && p[0] < 190; };
  let k = 0; for (let y = 34 * U; y < H - 5; y += 29 * U) for (let x = 16 * U; x < W - 12 * U; x += 28 * U) { k++; const px = x + (hash(3, k, 1, 1) - .5) * 9 * U, py = y + (hash(3, k, 1, 2) - .5) * 8 * U; if (!far(px, py) || !roadside(px, py) || !dry(px, py) || !dry(px - s * .6, py) || !dry(px + s * .6, py)) continue; const q = hash(3, k, 1, 3); if (q < .62) { items.push([py, () => house(c, px, py, s, k * 7 + (k >> 1))]); houses.push([px, py]); } else if (q < .86) items.push([py, () => tree(c, px, py, s * 1.05)]); }
  const at = (p, f) => items.push([H * p[1], () => f(W * p[0], H * p[1])]);
  at(PL.hall, (x, y) => { const u = U; shade(c, x, y, 80 * u); rect(c, x - 36 * u, y - 26 * u, 72 * u, 26 * u, '#f3ecdd'); rect(c, x - 40 * u, y - 31 * u, 80 * u, 6 * u, '#cdbf9f'); rect(c, x - 9 * u, y - 52 * u, 18 * u, 22 * u, '#f3ecdd'); poly(c, [[x - 12 * u, y - 52 * u], [x, y - 68 * u], [x + 12 * u, y - 52 * u]], '#3d6e66'); c.fillStyle = '#17211b'; c.beginPath(); c.arc(x, y - 43 * u, 5.5 * u, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - 43 * u, 4.2 * u, 0, 7); c.fill(); for (let i = -3; i <= 3; i++) if (i) rect(c, x + i * 9.5 * u - 2 * u, y - 24 * u, 4 * u, 22 * u, '#d9cdb0'); rect(c, x - 4 * u, y - 15 * u, 8 * u, 15 * u, '#5a4031'); });
  at(PL.market, (x, y) => { const u = U; shade(c, x, y, 70 * u); for (let i = 0; i < 3; i++) { const X = x - 33 * u + i * 23 * u; rect(c, X, y - 11 * u, 20 * u, 11 * u, '#a9794c'); for (let j = 0; j < 5; j++) poly(c, [[X - 2 * u + j * 4.8 * u, y - 11 * u], [X + j * 4 * u, y - 21 * u], [X + 4 * u + j * 4 * u, y - 21 * u], [X + 2.8 * u + j * 4.8 * u, y - 11 * u]], j % 2 ? '#fff' : ['#cf3518', '#2b6ea3', '#e0a21b'][i]); } });
  at(PL.work, (x, y) => { const u = U; shade(c, x, y, 84 * u); rect(c, x - 38 * u, y - 24 * u, 76 * u, 24 * u, '#a65a43'); for (let i = 0; i < 4; i++) poly(c, [[x - 38 * u + i * 19 * u, y - 24 * u], [x - 38 * u + i * 19 * u, y - 36 * u], [x - 19 * u + i * 19 * u, y - 24 * u]], '#7c4131'); for (let i = 0; i < 6; i++) rect(c, x - 33 * u + i * 12 * u, y - 17 * u, 7 * u, 8 * u, '#f0d48a'); rect(c, x + 24 * u, y - 56 * u, 8 * u, 32 * u, '#7c4131'); });
  at(PL.jail, (x, y) => { const u = U; shade(c, x, y, 50 * u); rect(c, x - 25 * u, y - 28 * u, 50 * u, 28 * u, '#8d9296'); rect(c, x - 28 * u, y - 32 * u, 56 * u, 6 * u, '#6d7276'); for (let i = 0; i < 3; i++) { rect(c, x - 19 * u + i * 14 * u, y - 21 * u, 10 * u, 9 * u, '#23282b'); for (let j = 1; j < 4; j++) rect(c, x - 19 * u + i * 14 * u + j * 2.4 * u, y - 21 * u, 1.1, 9 * u, '#c3c8cb'); } });
  items.sort((a, b) => a[0] - b[0]).forEach(i => i[1]());
  name(c, 'Town hall', W * PL.hall[0], H * PL.hall[1] + 17 * U); name(c, 'Market', W * PL.market[0], H * PL.market[1] - 26 * U); name(c, 'Works', W * PL.work[0], H * PL.work[1] - 40 * U + (U < .8 ? -4 : 0)); name(c, 'Jail', W * PL.jail[0], H * PL.jail[1] - 37 * U); pos = []; drawPeople(1);
}
function target(p, phase) {
  const j = k => hash(9, p.id, k, 1) - .5, h = houses.length ? houses[p.id % houses.length] : [W / 2, H / 2], night = phase > .82 && speed < 2;
  const home = [h[0] + j(1) * 16 * U, h[1] + 4 * U + j(2) * 5 * U];
  if (p.jail > 0) return [W * PL.jail[0] + j(3) * 46 * U, H * PL.jail[1] + 6 * U + j(4) * 8 * U];
  if (p.protesting) return [W * PL.square[0] + j(5) * 100 * U, H * PL.square[1] + j(6) * 48 * U];
  if (night) return home;
  if (p.where === 'work') return [W * PL.work[0] + j(7) * 84 * U, H * PL.work[1] + 15 * U + j(8) * 26 * U];
  if (p.where === 'hall') return [W * PL.hall[0] + j(7) * 70 * U, H * PL.hall[1] + 8 * U + j(8) * 6 * U];
  if (p.where === 'square') return [W * PL.square[0] + j(5) * 96 * U, H * PL.square[1] + j(6) * 44 * U];
  if (p.where === 'market') return [W * PL.market[0] + j(7) * 84 * U, H * PL.market[1] + 12 * U + j(8) * 18 * U];
  if (p.where === 'beat') { const q = houses[Math.floor(hash(4, p.id, Math.floor(mine.day / 3), 2) * houses.length)] || home; return [q[0] + 10 * U, q[1] + 5 * U]; }
  return home;
}
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function drawPeople(k) {
  if (!W) return; cx.drawImage(bgc, 0, 0, W, H); const ph = acc % 1, r = 2.5 * Math.max(.95, U), L = [];
  for (const p of mine.people) { if (!p.alive || !p.here) { pos[p.id] = null; continue; } const t = target(p, ph); let q = pos[p.id]; if (!q) q = pos[p.id] = t.slice(); q[0] += (t[0] - q[0]) * k; q[1] += (t[1] - q[1]) * k; L.push([q[1], q[0], p]); }
  L.sort((a, b) => a[0] - b[0]);
  for (const [y, x, p] of L) { cx.fillStyle = p.protesting ? '#d63216' : p.job === 'police' ? '#20407a' : p.stress > .3 ? '#f5b727' : '#fff'; cx.strokeStyle = 'rgba(23,33,27,.75)'; cx.lineWidth = .9; cx.beginPath(); cx.roundRect(x - r * .85, y - r * 2.2, r * 1.7, r * 2.4, r * .7); cx.fill(); cx.stroke(); cx.fillStyle = ['#8a5a3c', '#c68e63', '#5e3b28', '#e2b48c'][p.id % 4]; cx.beginPath(); cx.arc(x, y - r * 3, r * .95, 0, 7); cx.fill(); cx.stroke();
    if (p.id === picked) { cx.strokeStyle = '#17211b'; cx.lineWidth = 2.5; cx.beginPath(); cx.arc(x, y - r * 1.6, r * 4.6, 0, 7); cx.stroke(); } }
  pings = pings.filter(g => g.t < 1); for (const g of pings) { g.t += .025; const q = pos[g.id]; if (!q) continue; cx.strokeStyle = `rgba(190,30,10,${1 - g.t})`; cx.lineWidth = 3; cx.beginPath(); cx.arc(q[0], q[1] - 4, 6 + g.t * 22, 0, 7); cx.stroke(); }
  if (speed < 2 && playing) { const n = clamp((ph - .75) * 5, 0, 1) * .42; if (n > 0) { cx.fillStyle = `rgba(16,24,70,${n})`; cx.fillRect(0, 0, W, H); } }
}
cv.onclick = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = 30, id = -1; pos.forEach((q, i) => { if (q) { const d = Math.hypot(q[0] - x, q[1] - 5 - y); if (d < b) { b = d; id = i; } } }); if (id >= 0) pick(id, true); };

/* ---------- people and news ---------- */
function pick(id, go) { picked = id; if (go) show('news'); paintPerson(); if (go) $('who').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }
const date = d => 'Year ' + (Math.floor(d / YEAR) + 1) + ', day ' + (d % YEAR + 1);
function paintPerson() {
  const p = mine.people[picked]; if (!p) return; const job = p.job === 'none' ? 'out of work' : p.job === 'owner' ? 'business owner' : p.job === 'official' ? 'town official' : p.job === 'police' ? 'police officer' : p.job;
  const st = !p.alive ? 'dead' : !p.here ? 'left town' : p.jail ? 'in jail for ' + p.jail + ' more days' : job, pt = p.partner >= 0 ? ', lives with ' + mine.people[p.partner].name : '', alive = p.alive && p.here;
  const T = [['Empathy', p.empathy], ['Impulsiveness', p.impulse], ['Greed', p.greed], ['Conformity', p.conform], ['Stress', p.stress], ['Tiredness', p.fatigue], ['Belonging', p.belong], ['Anger at you', Math.min(1, p.griev * 2)]];
  $('who').innerHTML = `<h2>${esc(p.name)}, ${p.age}</h2><p>${st}${pt}. ${alive ? fmt(p.cash) + ' crowns. ' + (mine.approves(p) ? 'Supports the government.' : mine.says(p) ? 'Says they support you. Privately doesn’t.' : 'Opposes the government.') : ''}</p><div class="tr">${T.map(([n, v]) => `<span>${n}<i><b style="width:${Math.round(v * 100)}%"></b></i></span>`).join('')}</div><h3>Life so far</h3><ol>${p.life.slice(-12).reverse().map(l => `<li>${esc(l[1])}<br><small>${date(l[0])}</small></li>`).join('') || '<li>Nothing out of the ordinary yet.</li>'}</ol><div class="row"><button id="other">Someone with a story</button></div>`;
  $('other').onclick = () => { const L = mine.people.filter(q => q.alive && q.here && q.id !== picked).sort((a, b) => b.life.length - a.life.length).slice(0, 25); pick(L[Math.floor(Math.random() * L.length)].id); };
}
const FILT = { all: ['Everything', null], crime: ['Crime', ['theft', 'fraud', 'assault', 'murder']], power: ['Power', ['graft', 'protest', 'fall', 'vote']], life: ['Lives', ['pair', 'left', 'death']] };
$('filters').innerHTML = Object.entries(FILT).map(([k, v]) => `<button data-f="${k}">${v[0]}</button>`).join(''); $('filters').onclick = e => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; paintNews(); } };
function paintNews() {
  for (const b of $('filters').children) b.setAttribute('aria-pressed', b.dataset.f === filter); const F = FILT[filter][1], c = mine.count, o = ctrl.count;
  $('tally').textContent = `So far (ordinary town in brackets): ${c.murder} killings (${o.murder}), ${c.assault} assaults (${o.assault}), ${c.theft + c.fraud} thefts and frauds (${o.theft + o.fraud}), ${c.sexual} sexual assaults, ${c.sexualReported} of them reported (${o.sexual}, ${o.sexualReported}), ${fmt(c.stolen)} crowns taken by officials (${fmt(o.stolen)}), ${c.left} people left (${o.left}).`;
  $('feed').innerHTML = mine.news.filter(n => !F || F.includes(n.kind)).slice(-40).reverse().map(n => `<li><button data-id="${n.who}"><span class="${/murder|fall|vote|protest/.test(n.kind) ? 'big' : ''}">${esc(n.text)}</span><br><small>${date(n.day)}${n.why ? '. Why: ' + esc(n.why) : ''}</small></button></li>`).join('') || '<li class="soft">Nothing yet.</li>';
}
$('feed').onclick = e => { const b = e.target.closest('button'); if (b && +b.dataset.id >= 0) pick(+b.dataset.id, true); };

/* ---------- results ---------- */
$('charts').innerHTML = METRICS.slice(0, 10).map(m => `<div class="ch"><h3>${m[1]}</h3><p id="v-${m[0]}" class="num"></p><svg id="g-${m[0]}" role="img" aria-label="${m[1]} over time in your town and the ordinary town"></svg></div>`).join('');
let hover = null;
function chart(m) {
  const [k, , d, u] = m, A = mine.hist, B = ctrl.hist, svg = $('g-' + k), w = svg.clientWidth, h = 120; if (!w || !A.length) return; const n = A.length, i = hover && hover.k === k ? clamp(Math.round(hover.f * (n - 1)), 0, n - 1) : n - 1;
  let lo = Infinity, hi = -Infinity; for (let j = 0; j < n; j++) { lo = Math.min(lo, A[j][k], B[j][k]); hi = Math.max(hi, A[j][k], B[j][k]); } const pad = Math.max((hi - lo) * .12, Math.abs(hi) * .03, .01); if (k === 'gdp' || k === 'crime') lo = 0; else lo = Math.max(0, lo - pad); hi += pad;
  const X = j => n < 2 ? 0 : 2 + j / (n - 1) * (w - 8), Y = v => h - 18 - (v - lo) / (hi - lo) * (h - 26), st = Math.max(1, Math.floor(n / w)), path = S => { let s = ''; for (let j = 0; j < n; j += st) s += (s ? 'L' : 'M') + X(j).toFixed(1) + ' ' + Y(S[j][k]).toFixed(1); return s; };
  $('v-' + k).innerHTML = `<span class="v">${fmt(A[i][k], d)}${u}</span> vs ${fmt(B[i][k], d)}${u}${i < n - 1 ? ', ' + date(A[i].day - 1).toLowerCase() : ''}`;
  const marks = [...new Set(changes.map(c => c.day))].map(c => X((c / 7) - 1)).filter(x => x > 0 && x < w).map(x => `<line x1="${x}" x2="${x}" y1="4" y2="${h - 18}" stroke="var(--soft)" stroke-width="1" stroke-dasharray="2 4"/>`).join('');
  svg.innerHTML = `<line x1="0" x2="${w}" y1="${h - 18}" y2="${h - 18}" stroke="var(--line)"/><text x="0" y="${h - 3}" font-size="13" fill="var(--soft)">Start</text><text x="${w}" y="${h - 3}" text-anchor="end" font-size="13" fill="var(--soft)">Now</text>${marks}<path d="${path(B)}" fill="none" stroke="var(--ctl)" stroke-width="2"/><path d="${path(A)}" fill="none" stroke="var(--you)" stroke-width="2.5" stroke-linejoin="round"/>${i < n - 1 ? `<line x1="${X(i)}" x2="${X(i)}" y1="4" y2="${h - 18}" stroke="var(--ink)"/>` : ''}<circle cx="${X(i)}" cy="${Y(B[i][k])}" r="4" fill="var(--ctl)" stroke="var(--bg)" stroke-width="2"/><circle cx="${X(i)}" cy="${Y(A[i][k])}" r="4.5" fill="var(--you)" stroke="var(--bg)" stroke-width="2"/>`;
}
for (const m of METRICS.slice(0, 10)) { const s = $('g-' + m[0]), mv = e => { const r = s.getBoundingClientRect(); hover = { k: m[0], f: (e.clientX - r.left) / r.width }; chart(m); }; s.onpointermove = s.onpointerdown = mv; s.onpointerleave = () => { hover = null; chart(m); }; }
const last = (t, k, n = 8) => { const h = t.hist.slice(-n); return h.reduce((a, x) => a + x[k], 0) / (h.length || 1); };
function paintResults() {
  const D = METRICS.slice(0, 8).map(m => { const a = last(mine, m[0]), b = last(ctrl, m[0]); return { m, a, b, r: (a - b) / Math.max(Math.abs(b), m[0] === 'crime' ? 3 : .01) }; }).filter(x => Math.abs(x.r) > .03).sort((p, q) => Math.abs(q.r) - Math.abs(p.r)).slice(0, 3);
  const pretty = x => `${x.m[1].toLowerCase()} ${x.a > x.b ? 'up' : 'down'} from ${fmt(x.b, x.m[2])} to ${fmt(x.a, x.m[2])}${x.m[3]}`;
  $('say').textContent = !changes.length ? 'You haven’t changed anything, so the two towns are living identical lives.' : D.length ? 'Compared with the ordinary town over the last 8 weeks: ' + D.map(pretty).join(', ') + '.' : 'No clear difference from the ordinary town in the last 8 weeks.';
  METRICS.slice(0, 10).forEach(chart); $('tab').innerHTML = '<tr><th>Last 8 weeks</th><th>Yours</th><th>Ordinary</th></tr>' + METRICS.map(m => `<tr><td>${m[1]}</td><td>${fmt(last(mine, m[0]), m[2])}${m[3]}</td><td>${fmt(last(ctrl, m[0]), m[2])}${m[3]}</td></tr>`).join('');
}
function paintStats() {
  $('when').textContent = date(mine.day); const g = last(mine, 'gdp', 4), g0 = last(ctrl, 'gdp', 4), c = last(mine, 'crime', 4), c0 = last(ctrl, 'crime', 4), h = mine.hist[mine.hist.length - 1], w = last(mine, 'well', 4), w0 = last(ctrl, 'well', 4);
  if (!h) return; const pc = (a, b) => { const r = Math.round((a / Math.max(b, .01) - 1) * 100); return r ? (r > 0 ? '+' : '−') + Math.abs(r) + '% vs ordinary' : 'same as ordinary'; }, df = (a, b) => { const r = Math.round(a - b); return r ? (r > 0 ? '+' : '−') + Math.abs(r) + ' vs ordinary' : 'same as ordinary'; };
  $('stats').innerHTML = [['Output', fmt(g), pc(g, g0)], ['Wellbeing', fmt(w), df(w, w0)], ['Crime', fmt(c, 1), df(c, c0)], ['Approval poll', fmt(h.says) + '%', 'really ' + fmt(h.approve) + '%']].map(x => `<div><span>${x[0]}</span><b>${x[1]}</b><span>${x[2]}</span></div>`).join('');
}
function paint() { paintStats(); if (tab === 'results') paintResults(); if (tab === 'news') { paintNews(); paintPerson(); } }
function show(t) { tab = t; const wide = matchMedia('(min-width:1000px)').matches; if (wide && t === 'decide') tab = t = 'results'; for (const s of ['decide', 'results', 'news', 'test']) $('s-' + s).hidden = s !== t; for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.t === t); paint(); }
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.t); };

/* ---------- theory tester ---------- */
$('q-pol').innerHTML = Object.entries(PRESETS).map(([k, v]) => `<option value="${k}">${v[0].toLowerCase()}</option>`).join('') + '<option value="mine">my current decisions</option>';
$('q-met').innerHTML = METRICS.map(m => `<option value="${m[0]}">${m[1].toLowerCase()}</option>`).join(''); $('q-ass').innerHTML = Object.entries(ASS).map(([k, v]) => `<option value="${k}">${v[0].toLowerCase()}</option>`).join('');
$('q-pol').onchange = () => { $('q-ass').value = { rituals: 'bonding', unaccountable: 'deterrence', nopolice: 'deterrence', iron: 'resent' }[$('q-pol').value] || 'fatigue'; };
let job = 0;
$('run').onclick = async () => {
  const id = ++job, pk = $('q-pol').value, pol = pk === 'mine' ? { ...policy } : { ...ORDINARY, ...PRESETS[pk][1] }, M = METRICS.find(m => m[0] === $('q-met').value), dir = +$('q-dir').value, days = +$('q-yr').value, ak = $('q-ass').value, was = playing; playing = false;
  $('run').disabled = true; $('run').textContent = 'Running'; $('prog').hidden = false; $('verdict').innerHTML = ''; const out = []; let done = 0, t0 = performance.now();
  for (const [lab, f] of [['Weak', .4], ['Normal', 1], ['Strong', 1.6]]) { const ds = []; let base = 0; for (let s = 0; s < 20; s++) { const as = { ...ASSUME, [ak]: f }, r = [ORDINARY, pol].map(p => new Town(1000 + s, p, as)); for (const t of r) { for (let d = 0; d < days; d++) { t.step(); if (performance.now() - t0 > 24) { $('prog').value = (done + d / days) / 120; await new Promise(q => setTimeout(q)); t0 = performance.now(); } } done++; } const from = days / 3, a = r[0].avg(M[0], from), b = r[1].avg(M[0], from); ds.push(b - a); base += a / 20; } ds.sort((x, y) => x - y); out.push({ lab, ds, base, med: (ds[9] + ds[10]) / 2, yes: ds.filter(x => x * dir > 0).length }); }
  $('run').disabled = false; $('run').textContent = 'Run 120 towns'; $('prog').hidden = true; playing = was; if (id !== job) return;
  const st = out.map(o => o.yes >= 16 ? 1 : o.yes <= 4 ? -1 : 0), pn = $('q-pol').selectedOptions[0].text, mn = M[1].toLowerCase(), up = dir > 0 ? 'up' : 'down'; const an = ASS[ak][0].toLowerCase();
  const head = st.every(x => x === 1) ? `Holds at every setting: with ${pn}, ${mn} goes ${up}.` : st.every(x => x === -1) ? `Fails at every setting: with ${pn}, ${mn} goes the other way.` : st.every(x => x === 0) ? `No clear effect of ${pn} on ${mn}.` : `It depends on ${an}.`;
  const mx = Math.max(...out.flatMap(o => o.ds.map(Math.abs)), 1e-6) * 1.08;
  $('verdict').innerHTML = `<p class="say">${head}</p><p class="soft">Each dot is one pair of towns. Dots right of the line mean ${mn} went up. The setting is ${an}. The ordinary town averages ${fmt(out[1].base, M[2])}${M[3]}.</p>` + out.map((o, i) => `<div class="lev"><div><h3>${o.lab} setting</h3><b class="num">${o.med > 0 ? '+' : o.med < 0 ? '−' : ''}${fmt(Math.abs(o.med), Math.max(M[2], 1))}${M[3]}</b></div><svg id="d-${i}" role="img" aria-label="${o.lab} setting: ${o.yes} of 20 pairs agree with the theory"></svg><p class="soft">${o.yes} of 20 pairs agree with the theory</p></div>`).join('');
  out.forEach((o, i) => { const s = $('d-' + i), w = s.clientWidth, X = v => w / 2 + v / mx * (w / 2 - 8); s.innerHTML = `<line x1="0" x2="${w}" y1="27" y2="27" stroke="var(--line)"/><line x1="${w / 2}" x2="${w / 2}" y1="4" y2="50" stroke="var(--ink)" stroke-width="1.5"/>` + o.ds.map((v, j) => `<circle cx="${X(v)}" cy="${17 + (j % 3) * 10}" r="4.5" fill="var(--you)" stroke="var(--bg)" stroke-width="1.5"><title>${fmt(v, Math.max(M[2], 1))}</title></circle>`).join(''); });
};
const LEV = v => v === 0 ? 'Off' : v < .7 ? 'Weak' : v <= 1.3 ? 'Normal' : 'Strong';
$('assume').innerHTML = Object.entries(ASS).map(([k, v]) => `<div class="ctl"><label for="a-${k}">${v[0]}</label><output id="ao-${k}"></output><input type="range" id="a-${k}" min="0" max="2" step="0.2"><small>${v[1]}</small></div>`).join('');
function syncAssume() { for (const k in ASS) { $('a-' + k).value = assume[k]; $('ao-' + k).textContent = LEV(+assume[k]); } }
function restart() { changes = []; const keep = { ...policy }; build(0); picked = 0; lastNews = 0; pos = []; decide(keep); acc = 0; for (let i = 0; i < 28; i++) { mine.step(); ctrl.step(); } syncControls(); paint(); save(); }
for (const k in ASS) { $('a-' + k).oninput = e => $('ao-' + k).textContent = LEV(+e.target.value); $('a-' + k).onchange = e => { assume[k] = +e.target.value; restart(); }; }
$('newtown').onclick = () => { seed = 1 + Math.floor(Math.random() * 99999); restart(); };

/* ---------- clock ---------- */
let acc = 0, prev = 0, painted = 0, saved = 0;
function setPlay(v) { playing = v; $('play').textContent = v ? 'Pause' : 'Play'; }
$('play').onclick = () => setPlay(!playing);
document.querySelector('.seg').onclick = e => { const b = e.target.closest('button'); if (b) { speed = +b.dataset.sp; syncSpeed(); setPlay(true); } };
const syncSpeed = () => document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.sp === speed));
function tick(t) {
  const dt = Math.min(.1, (t - prev) / 1000); prev = t;
  if (playing) { const before = Math.floor(acc); acc += dt * speed; for (let i = before; i < Math.floor(acc); i++) { mine.step(); ctrl.step(); }
    if (speed < 10) for (const n of mine.news.slice(-6)) if (n.day === mine.day - 1 && /theft|assault|murder/.test(n.kind) && n.who >= 0 && !pings.some(g => g.id === n.who)) pings.push({ id: n.who, t: 0 }); }
  if (cv.getBoundingClientRect().bottom > 0) drawPeople(still ? 1 : speed > 10 ? .12 : .09);
  if (playing && t - painted > (speed > 10 ? 300 : 700)) { painted = t; const a = document.activeElement; paintStats(); if (tab === 'results' && !hover) paintResults(); if (tab === 'news' && !(a && a.closest && a.closest('#feed,#who') && a.matches(':focus-visible'))) paint(); }
  if (t - saved > 5000) { saved = t; save(); } requestAnimationFrame(tick);
}
const ro = new ResizeObserver(() => { if (Math.abs(cv.clientWidth - W) > 1 || Math.abs(cv.clientHeight - H) > 60) drawTown(); }); 
function start(d) {
  if (!d || !d.changes) { try { d = JSON.parse(localStorage.getItem('bellmere')); } catch (e) { d = null; } }
  if (d && Array.isArray(d.changes) && d.day < 6000) { seed = d.seed; assume = { ...ASSUME, ...d.assume }; changes = d.changes; speed = d.speed || 4; tab = d.tab || 'decide'; picked = d.picked; try { build(d.day); setPlay(d.playing !== false); } catch (e) { changes = []; build(56); } } else build(56);
  if (!(picked >= 0) || !mine.people[picked]) picked = mine.people.filter(p => p.alive && p.here).sort((a, b) => b.life.length - a.life.length)[0].id;
  syncControls(); syncAssume(); syncSpeed(); show(tab); ro.observe(cv); drawTown(); if (document.fonts) document.fonts.ready.then(drawTown); requestAnimationFrame(tick);
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(snap);
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
