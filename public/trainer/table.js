// The playing table: cards, clicks and the explanation afterwards. Used by the trainer and by Daily Suit (../daily).
// A page sets Table.draw (its own headings), Table.end (the suit is over) and, if it wants one, Table.move (told of every card: '+' is a side entry, '-' no card).
const $ = i => document.getElementById(i), NAMES = ['Easy', 'Medium', 'Hard', 'Safety'], el = (t, c, x) => Object.assign(document.createElement(t), { className: c || '', textContent: x ?? '' });
const tr = n => `${n} trick${n === 1 ? '' : 's'}`, pc = p => p > .999 && p < 1 - 1e-9 ? '99.9%' : Math.round(p * 1000) / 10 + '%', who = h => h === 'N' ? 'dummy' : 'your hand', wait = ms => new Promise(r => setTimeout(r, ms));
const reverse = h => h === 'N' ? 'S' : 'N';
const Table = { draw() {}, end() {}, move() {} }; let G = null, trick = null, busy = false;
function deal(n, s, need, rnd) { G = Trainer.game(n, s, need, rnd); trick = null; busy = false; thrown = {}; used = new Set(); if (!G[G.turn]) G.turn = reverse(G.turn); }

// Someone out of the suit throws a small card from another suit. It never matters, so it's picked at random and not repeated.
let thrown = {}, used = new Set(); function toss(h) { if (thrown[h]) return thrown[h]; let c; do c = '23456789'[Math.floor(Math.random() * 8)] + '♥♦♣'[Math.floor(Math.random() * 3)]; while (used.has(c)); used.add(c); return thrown[h] = c; }
const face = (c, tag = 'div') => { const b = el(tag, 'c'); b.append(c, el('small', '', '♠')); if (tag === 'button') b.setAttribute('aria-label', c + ' of spades'); return b; };
const off = ([r, s]) => { const b = el('div', 'c' + (s === '♣' ? '' : ' red')); b.append(r, el('small', '', s)); return b; };
function draw(say) {
  Table.draw();
  const lead = !G.now, act = G.over || busy ? null : lead ? G.turn : reverse(G.now.h);
  for (const h of 'NS') { const box = $(h === 'N' ? 'hn' : 'hs'), row = box.querySelector('.hand'), cards = G[h].replace(trick?.[h] || '-', ''); box.classList.toggle('on', act === h); row.replaceChildren(...[...cards].map(c => { const b = face(c, 'button'); b.disabled = act !== h; b.onclick = () => lead ? play(c) : follow(c); return b; })); if (!cards) row.append(el('span', 'void', 'No cards left')); }
  $('mid').replaceChildren(...[['N', 'n'], ['W', 'w'], ['E', 'e'], ['S', 's']].map(([h, a]) => { const d = el('div'); d.style.gridArea = a; if (trick && h in trick) { const c = trick[h] ? face(trick[h]) : off(toss(h)); if (trick.by === h) c.classList.add('win'); d.append(c); } if (h === 'W' || h === 'E') d.append(h === 'W' ? 'West' : 'East'); return d; }));
  const o = reverse(G.turn); for (const [i, h] of [['cn', 'N'], ['cs', 'S']]) $(i).classList.toggle('off', !(act && lead && G[o] && o === h));
  const T = G.tricks.at(-1), us = T && 'NS'.includes(T.by); $('say').textContent = say ?? (G.over ? '' : !act ? '' : !lead ? `Play a card from ${who(act)}.` : !T ? `The lead is in ${who(G.turn)}. Lead a card.` : T.moved ? `You crossed to ${who(G.turn)}. Lead a card.` : us ? `${T.by === 'N' ? 'Dummy' : 'Your hand'} won${T.by === G.turn ? '' : ', but has no cards left'}. Lead from ${who(G.turn)}.` : `${T.by === 'W' ? 'West' : 'East'} won and switched. You’re back in with a side suit, in ${who(G.turn)}.`);
}
async function play(c) {
  if (busy || G.now || G.over) return; Table.move(c); const h = G.turn, g = G; busy = true; thrown = {}; trick = { [h]: c }; draw(''); await wait(350); if (g !== G) return;
  const two = G.lead(c); trick = { ...trick, [h === 'S' ? 'W' : 'E']: two }; busy = false;
  if (!G[reverse(h)]) { draw(''); return follow(''); } draw();
}
async function follow(c) {
  if (busy || !G.now) return; Table.move(c || '-'); const o = reverse(G.now.h), g = G; busy = true; trick = { ...trick, [o]: c }; draw(''); await wait(350); if (g !== G) return;
  const T = G.follow(c); trick = T; busy = false; if (G.over) Table.end(); draw(); if (G.over && innerWidth < 860) $('res').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('cn').onclick = $('cs').onclick = () => { Table.move('+'); G.cross(); trick = null; if (G.tricks.length) G.tricks.at(-1).moved = true; draw(G.tricks.length ? undefined : `You crossed to ${who(G.turn)}. Lead a card.`); document.querySelector('.on .c')?.focus({ preventScroll: true }); };

// What to say once the suit is over
function verdict() {
  const ok = !G.mistake, m = G.mistake, h = el('h2', ok ? 'y' : 'n', ok ? 'Right line' : 'Not the best line'), sure = G.best > 1 - 1e-9, parts = [h];
  if (ok) parts.push(el('p', '', sure ? 'This works however the cards lie.' : `This works ${pc(G.best)} of the time, and nothing does better. At the table it will sometimes fail, and that’s just bad luck.`));
  else { const lead = m.part === 'lead', did = lead ? `you led the ${m.played} from ${who(m.from)}` : `you played the ${m.played} from ${who(m.from)}`, same = lead && m.hand !== m.from; parts.push(el('p', '', `On trick ${m.trick}, ${did}. Better: ${lead ? 'lead' : 'play'} the ${m.better}${lead ? ` from ${who(m.hand)}` : ''}${same ? ', crossing with a side entry first' : ''}.`));
    const o = el('div', 'odds'); for (const [a, b] of [['Your line', G.yours], ['Best line', G.best]]) { const d = el('div', '', a); d.append(el('b', '', pc(b))); o.append(d); } parts.push(o); }
  parts.push(el('p', '', `West had ${G.W || 'none'}. East had ${G.E || 'none'}.`));
  return parts;
}
// The best line, played out against the same cards
function line(R) {
  const o = el('ol'); for (const t of R) { if (t.rest) { o.append(el('li', '', 'The rest are winners.')); continue; } const p = reverse(t.h), W = t.W ? `West plays the ${t.W}` : 'West has none', E = t.E ? `East plays the ${t.E}` : 'East has none', second = t.h === 'S' ? W : E, last = t.h === 'S' ? E : W;
    o.append(el('li', '', `${t.side ? `Cross to ${who(t.h)} with a side entry. ` : ''}Lead the ${t[t.h]} from ${who(t.h)}. ${second}. ${t[p] ? `Play the ${t[p]} from ${who(p)}.` : `${p === 'N' ? 'Dummy' : 'Your hand'} has none.`} ${last}. ${{ N: 'Dummy wins', S: 'Your hand wins', W: 'West wins', E: 'East wins' }[t.by]}.`)); } return o;
}

// Why the best line is better: the layouts where the two lines part company, and what those layouts have in common.
// facts() returns {text, exact}. exact: every layout like that is in the list, so it can be put as "whenever".
function facts(list, every) {
  const m = every[0].l + every[0].e0, who = { W: 'West', E: 'East' }, n = k => `${k} card${k === 1 ? '' : 's'}`, and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0], out = [];
  for (const c of Object.keys(every[0].h)) for (const s of 'WE') if (list.every(r => r.h[c] === s)) out.push({ s, c, ok: r => r.h[c] === s });
  const pair = r => { const q = /\(([AKQJT]) or ([AKQJT])\)/.exec(r.w); return q && r.e.includes(q[0]) ? q[1] + q[2] : ''; }, two = pair(list[0]); if (two && list.every(r => pair(r) === two)) out.push({ t: `the ${two[0]} and ${two[1]} are in different hands`, ok: r => pair(r) === two });
  const held = (r, c) => r.h[c] === 'W' ? r.l : r.h[c] === 'E' ? m - r.l : 99; for (const c of Object.keys(every[0].h)) if (!out.some(x => x.c === c)) { const k = Math.max(...list.map(r => held(r, c))); if (k < 3 && k < m) out.push({ t: k === 1 ? `the ${c} is alone in one hand` : `the ${c} has at most one card with it`, ok: r => held(r, c) <= k }); }
  // Lengths are told from the side of the defender already named, if there is only one
  const sides = new Set(out.filter(x => x.s).map(x => x.s)), near = every.filter(r => out.every(x => x.ok(r))), one = sides.size === 1 ? [...sides][0] : null, lens = new Set(list.map(r => r.l)), a = Math.min(...lens), b = Math.max(...lens), A = Math.min(...near.map(r => r.l)), B = Math.max(...near.map(r => r.l)), size = (s, t, ok) => out.push({ z: s, t, ok });
  const fixed = s => size(s, n(s === 'W' ? a : m - a), r => r.l === a), least = (s, k, ok) => k === 1 ? out.push({ t: `${who[s]} isn’t void`, ok }) : size(s, `${k} or more cards`, ok), most = (s, k, ok) => size(s, k === 1 ? 'only 1 card' : `at most ${k} cards`, ok);
  if (a === b) { if (a === 0 || a === m) out.push({ t: `${a ? 'West' : 'East'} has every missing card`, ok: r => r.l === a, whole: true }); else if (2 * a === m) out.push({ t: `the missing cards split ${a}-${a}`, ok: r => r.l === a }); else fixed(one || (a > m - a ? 'W' : 'E')); }
  else if (lens.size === 2 && a + b === m) out.push({ t: a ? `the missing cards split ${b}-${a}, either way round` : 'one defender has every missing card', ok: r => lens.has(r.l) });
  else if (a > A && b === B) { const ok = r => r.l >= a; one === 'E' && a > 1 ? most('E', m - a, ok) : least('W', a, ok); } else if (b < B && a === A) { const ok = r => r.l <= b; one === 'W' && m - b > 1 ? most('W', b, ok) : least('E', m - b, ok); }
  else if (a === 1 && b === m - 1 && A === 0 && B === m) out.push({ t: 'neither defender is void', ok: r => r.l >= 1 && r.l < m });
  else if (a > A || b < B) { const [lo, hi] = one === 'E' ? [m - b, m - a] : [a, b]; size(one || 'W', `${lo} to ${hi} cards`, r => r.l >= a && r.l <= b); }
  const hit = f => every.filter(r => f.every(x => x.ok(r))).length; let keep = out.filter(x => hit([x]) < every.length); for (const x of [...keep].reverse()) { const less = keep.filter(y => y !== x); if (less.length && hit(less) === hit(keep)) keep = less; } // say nothing that the rest already implies
  const all = keep.find(x => x.whole); if (all) keep = [all]; if (!keep.length) return null;
  const z = keep.find(x => x.z), parts = ['W', 'E'].map(s => { const c = keep.filter(x => x.s === s).map(x => x.c), k = z && z.z === s ? z.t : ''; if (c.length === 1 && / 1 card$|^1 card$/.test(k)) return `${who[s]} has the ${c[0]} alone`; return c.length || k ? `${who[s]} has ${k}${k && c.length ? ', including ' : ''}${c.length ? 'the ' + and(c) : ''}` : ''; }).filter(Boolean).concat(keep.filter(x => x.t && !x.z).map(x => x.t));
  return { text: parts.length > 1 ? parts.slice(0, -1).join(', ') + (parts[0].includes(', ') ? ', and ' : ' and ') + parts.at(-1) : parts[0], exact: hit(keep) === list.length };
}
// What the student did, trick by trick
function yourLine() {
  return G.tricks.map((t, k) => { const o = reverse(t.h), two = t.h === 'S' ? 'W' : 'E', four = two === 'W' ? 'E' : 'W', out = [two, four].filter(s => !t[s]).map(s => s === 'W' ? 'West' : 'East'), by = t.by;
    return `${k ? 'Then you' : 'You'} led the ${t[t.h]} from ${who(t.h)}${t[o] ? ` and played the ${t[o]} from ${who(o)}` : ''}. ${by === t.h ? `The ${t[by]} won` : by === o ? `The ${t[by]} won` : `${by === 'W' ? 'West' : 'East'} won with the ${t[by]}`}${out.length ? `, and ${out.join(' and ')} showed out` : ''}.`; });
}
// When a line wins, in words where the layouts have something in common
function winsWhen(key, p) {
  const R = G.rows.map(r => ({ ...r, e0: 13 - G.start.join('').length - r.l })), l = R.filter(r => r[key]); if (!l.length) return 'This line can’t take the tricks you need, however the cards lie.'; if (l.length === R.length) return 'This line wins however the cards lie.';
  const f = facts(l, R), miss = R.filter(r => !r[key]), g = !f || !f.exact ? facts(miss, R) : null; return `This line wins ${pc(p)} of the time${f && f.exact ? `: whenever ${f.text}` : g && g.exact ? `: always, unless ${g.text}` : f ? `. Each time, ${f.text}` : ''}.`;
}
// One table of every layout that either line wins, with the two lines side by side. Each column adds up to that line's odds.
function why() {
  const box = el('div', 'why'), R = G.rows.map(r => ({ ...r, e0: 13 - G.start.join('').length - r.l })), sum = l => l.reduce((t, r) => t + r.p, 0), kind = r => r.best ? r.yours ? 2 : 0 : 1, rows = R.filter(r => r.best || r.yours).sort((a, b) => kind(a) - kind(b) || b.p - a.p), up = rows.filter(r => kind(r) === 0), down = rows.filter(r => kind(r) === 1);
  const says = (l, c, name) => { const f = facts(l, R), p = el('p', c); p.append(el('b', '', `Only ${name} wins ${pc(sum(l))}`)); p.append(f ? f.exact ? `: whenever ${f.text}.` : `. In all of these, ${f.text}.` : '.'); return p; };
  const row = (tag, c, cells) => { const r = el('tr', c); cells.forEach((x, i) => { const d = el(i > 1 && tag === 'td' && x === '' ? 'td' : tag, x === '–' && i > 1 ? 'no' : '', x); if (tag === 'th') d.scope = 'col'; r.append(d); }); return r; };
  const t = el('table'), head = el('thead'), body = el('tbody'), foot = el('tfoot'); head.append(row('th', '', ['West', 'East', 'Your line', 'Best line'])); body.append(...rows.map(r => row('td', `${['up', 'down', ''][kind(r)]}${r.met ? ' met' : ''}`, [r.w + (r.met ? ' ◂' : ''), r.e, r.yours ? pc(r.p) : '–', r.best ? pc(r.p) : '–'])));
  foot.append(row('td', '', ['Total', '', pc(G.yours), pc(G.best)])); t.append(head, body, foot); const lose = sum(R) - sum(rows);
  box.append(el('h2', '', 'Why the best line is better'), says(up, 'up', 'the best line')); if (down.length) box.append(says(down, 'down', 'your line')); box.append(t, el('p', 'soft', `${lose > 1e-9 ? `Neither line wins the other ${pc(lose)}. ` : ''}${rows.some(r => r.met) ? '◂ is the layout you met. ' : ''}Your odds assume best play after the cards you chose.`)); return box;
}
