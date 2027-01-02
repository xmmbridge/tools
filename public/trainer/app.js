const $ = i => document.getElementById(i), KEY = 'suit-trainer', NAMES = ['Easy', 'Medium', 'Hard', 'Safety'], el = (t, c, x) => Object.assign(document.createElement(t), { className: c || '', textContent: x ?? '' });
// Progress stays in this browser. log: question -> [goes, right first time, right last time]. recent: the last 20 first goes, 1 for right.
let S = { level: 0, log: {}, recent: [], run: 0 }; try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
if (S.done) { S.done.flat().forEach(k => { S.log[k] ??= [1, 1, 1]; }); delete S.done; save(); }
const solved = i => QUESTIONS[i].filter(k => S.log[k]?.[2]).length, wrongs = () => QUESTIONS.flat().filter(k => S.log[k] && !S.log[k][2]); let fixing = false; // fixing: working through past mistakes
let q = null, G = null, trick = null, busy = false, tried = false; // tried: only the first go at a question counts towards the run
const tr = n => `${n} trick${n === 1 ? '' : 's'}`, pc = p => p > .999 && p < 1 - 1e-9 ? '99.9%' : Math.round(p * 1000) / 10 + '%', who = h => h === 'N' ? 'dummy' : 'your hand', wait = ms => new Promise(r => setTimeout(r, ms));
const reverse = h => h === 'N' ? 'S' : 'N';

function begin(n, s, need, own) {
  q = { n, s, need, own, key: [n, s, need].join(' ') }; tried = false; restart(); try { history.replaceState(null, '', own ? `#${n || '-'}/${s || '-'}/${need}` : location.pathname); } catch { }
}
function restart() { G = Trainer.game(q.n, q.s, q.need); trick = null; busy = false; thrown = {}; used = new Set(); if (!G[G.turn]) G.turn = reverse(G.turn); $('res').replaceChildren(el('h2', '', 'How it works'), el('p', '', 'The defenders’ cards aren’t fixed. Play the best line and it always works. Play anything worse and they turn out to hold the cards that beat you.'), el('p', '', 'The hand that wins a trick leads the next one. To lead from the other hand, use the side entry button. You have as many side entries as you need.')); draw(); }
function next() {
  const all = QUESTIONS[S.level], bad = fixing ? wrongs() : [], other = bad.filter(k => k !== q?.key); if (!bad.length) fixing = false; const fresh = all.filter(k => !S.log[k] && k !== q?.key), left = all.filter(k => !S.log[k]?.[2] && k !== q?.key), pool = fixing ? (other.length ? other : bad) : fresh.length ? fresh : left.length ? left : all, [n, s, t] = pool[Math.floor(Math.random() * pool.length)].split(' '); begin(n, s, +t, false); scrollTo({ top: 0 }); }

// Someone out of the suit throws a small card from another suit. It never matters, so it's picked at random and not repeated.
let thrown = {}, used = new Set(); function toss(h) { if (thrown[h]) return thrown[h]; let c; do c = '23456789'[Math.floor(Math.random() * 8)] + '♥♦♣'[Math.floor(Math.random() * 3)]; while (used.has(c)); used.add(c); return thrown[h] = c; }
const face = (c, tag = 'div') => { const b = el(tag, 'c'); b.append(c, el('small', '', '♠')); if (tag === 'button') b.setAttribute('aria-label', c + ' of spades'); return b; };
const off = ([r, s]) => { const b = el('div', 'c' + (s === '♣' ? '' : ' red')); b.append(r, el('small', '', s)); return b; };
function draw(say) {
  $('lv').replaceChildren(...NAMES.map((x, i) => { const b = el('button', '', x); b.append(el('small', '', `${solved(i)} of ${QUESTIONS[i].length}`)); b.setAttribute('aria-pressed', !q.own && !fixing && i === S.level); b.onclick = () => { S.level = i; S.run = 0; fixing = false; save(); next(); }; return b; }));
  $('need').textContent = `Take ${G.need === Math.max(q.n.length, q.s.length) ? 'all ' : ''}${tr(G.need)}` + (!q.own && QUESTIONS[3].includes(q.key) ? ' safely' : ''); $('won').textContent = `${G.won} won`;
  const lead = !G.now, act = G.over || busy ? null : lead ? G.turn : reverse(G.now.h);
  for (const h of 'NS') { const box = $(h === 'N' ? 'hn' : 'hs'), row = box.querySelector('.hand'), cards = G[h].replace(trick?.[h] || '-', ''); box.classList.toggle('on', act === h); row.replaceChildren(...[...cards].map(c => { const b = face(c, 'button'); b.disabled = act !== h; b.onclick = () => lead ? play(c) : follow(c); return b; })); if (!cards) row.append(el('span', 'void', 'No cards left')); }
  $('mid').replaceChildren(...[['N', 'n'], ['W', 'w'], ['E', 'e'], ['S', 's']].map(([h, a]) => { const d = el('div'); d.style.gridArea = a; if (trick && h in trick) { const c = trick[h] ? face(trick[h]) : off(toss(h)); if (trick.by === h) c.classList.add('win'); d.append(c); } if (h === 'W' || h === 'E') d.append(h === 'W' ? 'West' : 'East'); return d; }));
  const o = reverse(G.turn); for (const [i, h] of [['cn', 'N'], ['cs', 'S']]) $(i).classList.toggle('off', !(act && lead && G[o] && o === h));
  const T = G.tricks.at(-1), us = T && 'NS'.includes(T.by); $('say').textContent = say ?? (G.over ? '' : !act ? '' : !lead ? `Play a card from ${who(act)}.` : !T ? `The lead is in ${who(G.turn)}. Lead a card.` : T.moved ? `You crossed to ${who(G.turn)}. Lead a card.` : us ? `${T.by === 'N' ? 'Dummy' : 'Your hand'} won${T.by === G.turn ? '' : ', but has no cards left'}. Lead from ${who(G.turn)}.` : `${T.by === 'W' ? 'West' : 'East'} won and switched. You’re back in with a side suit, in ${who(G.turn)}.`);
}
async function play(c) {
  if (busy || G.now || G.over) return; const h = G.turn, g = G; busy = true; thrown = {}; trick = { [h]: c }; draw(''); await wait(350); if (g !== G) return;
  const two = G.lead(c); trick = { ...trick, [h === 'S' ? 'W' : 'E']: two }; busy = false;
  if (!G[reverse(h)]) { draw(''); return follow(''); } draw();
}
async function follow(c) {
  if (busy || !G.now) return; const o = reverse(G.now.h), g = G; busy = true; trick = { ...trick, [o]: c }; draw(''); await wait(350); if (g !== G) return;
  const T = G.follow(c); trick = T; busy = false; if (G.over) end(); draw(); if (G.over && innerWidth < 860) $('res').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('cn').onclick = $('cs').onclick = () => { G.cross(); trick = null; if (G.tricks.length) G.tricks.at(-1).moved = true; draw(G.tricks.length ? undefined : `You crossed to ${who(G.turn)}. Lead a card.`); document.querySelector('.on .c')?.focus({ preventScroll: true }); };

function end() {
  const ok = !G.mistake, r = $('res'), m = G.mistake, first = !tried; tried = true; let up = false;
  if (!q.own) { const was = S.log[q.key]; if (!was) { S.recent = [...S.recent, +ok].slice(-20); } S.log[q.key] = [(was?.[0] || 0) + 1, was ? was[1] : +ok, +ok]; if (first && !fixing) S.run = ok ? S.run + 1 : 0; up = S.run >= 5 && S.level < QUESTIONS.length - 1 && !fixing; save(); progress(); }
  const h = el('h2', ok ? 'y' : 'n', ok ? 'Right line' : 'Not the best line'), sure = G.best > 1 - 1e-9, parts = [h];
  if (ok) parts.push(el('p', '', sure ? 'This works however the cards lie.' : `This works ${pc(G.best)} of the time, and nothing does better. At the table it will sometimes fail, and that’s just bad luck.`));
  else { const lead = m.part === 'lead', did = lead ? `you led the ${m.played} from ${who(m.from)}` : `you played the ${m.played} from ${who(m.from)}`, same = lead && m.hand !== m.from; parts.push(el('p', '', `On trick ${m.trick}, ${did}. Better: ${lead ? 'lead' : 'play'} the ${m.better}${lead ? ` from ${who(m.hand)}` : ''}${same ? ', crossing with a side entry first' : ''}.`));
    const o = el('div', 'odds'); for (const [a, b] of [['Your line', G.yours], ['Best line', G.best]]) { const d = el('div', '', a); d.append(el('b', '', pc(b))); o.append(d); } parts.push(o); }
  parts.push(el('p', '', `West had ${G.W || 'none'}. East had ${G.E || 'none'}.`));
  const list = el('div'); list.hidden = true;
  const acts = el('div', 'acts'), btn = (t, f, c) => { const b = el('button', c, t); b.onclick = f; acts.append(b); return b; };
  if (q.own) btn('Play it again', restart, 'main'); else btn(!fixing ? 'Next question' : wrongs().length ? `Next mistake (${wrongs().length} left)` : 'All fixed. New question', next, 'main'); if (q.own) btn('Back to the questions', next); else btn('Try again', restart);
  if (!ok && G.replay) { const b = btn('Show the best line', () => { list.hidden = !list.hidden; b.textContent = list.hidden ? 'Show the best line' : 'Hide the best line'; }); list.append(line(G.replay)); }
  const a = el('a', '', 'See all the odds'); a.href = `/suits/#${q.n}-${q.s}`; a.target = '_blank'; acts.append(a);
  if (up) { const u = el('p', '', `Five right in a row. `); const b = el('button', '', `Try ${NAMES[S.level + 1]}`); b.onclick = () => { S.level++; S.run = 0; save(); next(); }; u.append(b); parts.push(u); }
  parts.push(acts, list); r.replaceChildren(...parts);
}
// The best line, played out against the same cards
function line(R) {
  const o = el('ol'); for (const t of R) { if (t.rest) { o.append(el('li', '', 'The rest are winners.')); continue; } const p = reverse(t.h), W = t.W ? `West plays the ${t.W}` : 'West has none', E = t.E ? `East plays the ${t.E}` : 'East has none', second = t.h === 'S' ? W : E, last = t.h === 'S' ? E : W;
    o.append(el('li', '', `${t.side ? `Cross to ${who(t.h)} with a side entry. ` : ''}Lead the ${t[t.h]} from ${who(t.h)}. ${second}. ${t[p] ? `Play the ${t[p]} from ${who(p)}.` : `${p === 'N' ? 'Dummy' : 'Your hand'} has none.`} ${last}. ${{ N: 'Dummy wins', S: 'Your hand wins', W: 'West wins', E: 'East wins' }[t.by]}.`)); } return o;
}

function progress() {
  const box = $('pbox'), goes = QUESTIONS.map(l => l.filter(k => S.log[k])), n = goes.flat().length; if (!n) { box.replaceChildren(el('p', '', 'Nothing yet. Your results will show here after the first question.')); return; }
  const t = el('table'), head = el('tr'), bad = wrongs().length; for (const x of ['Level', 'Tried', 'Solved', 'Right first time', 'To retry']) { const c = el('th', '', x); c.scope = 'col'; head.append(c); } const th = el('thead'); th.append(head); const tb = el('tbody');
  QUESTIONS.forEach((l, i) => { const g = goes[i], f = g.filter(k => S.log[k][1]).length, r = el('tr'), h = el('th', '', NAMES[i]); h.scope = 'row'; r.append(h, ...[g.length, solved(i), g.length ? Math.round(f / g.length * 100) + '%' : '–', g.filter(k => !S.log[k][2]).length].map(x => el('td', '', x))); tb.append(r); }); t.append(th, tb);
  const acts = el('div', 'acts'), r = S.recent, out = [t]; if (r.length) out.push(el('p', '', `Last ${r.length === 1 ? 'new question' : `${r.length} new questions`}: ${r.reduce((a, b) => a + b, 0)} right first time.`));
  if (bad) { const b = el('button', 'main', `Retry my mistakes (${bad})`); b.onclick = () => { fixing = true; next(); }; acts.append(b); }
  const c = el('button', '', 'Clear my progress'); c.onclick = () => { if (c.dataset.sure) { S.log = {}; S.recent = []; S.run = 0; fixing = false; save(); progress(); draw(); } else { c.dataset.sure = 1; c.textContent = 'Tap again to clear everything'; setTimeout(() => { if (c.isConnected) { delete c.dataset.sure; c.textContent = 'Clear my progress'; } }, 4000); } }; acts.append(c);
  box.replaceChildren(...out, acts, el('p', '', 'This is saved in this browser only, so a different device or browser starts from zero.'));
}

// A question of your own
function parse(a, b) {
  const H = [a, b].map(t => t.toUpperCase().replace(/10/g, 'T').replace(/[\s,.\-–]/g, '')), used = new Set(); for (const h of H) for (const c of h) { if (c === 'X') continue; if (!Suit.RANKS.includes(c)) throw `“${c}” isn’t a card.`; if (used.has(c)) throw `The ${c} appears twice.`; used.add(c); }
  if (!H[0] && !H[1]) throw 'Enter the cards first.'; if (H[0].length + H[1].length > 12) throw 'Leave the defenders at least one card.'; const free = [...Suit.RANKS].reverse().filter(c => !used.has(c));
  return H.map(h => [...h].map(c => c === 'X' ? free.shift() : c).sort((x, y) => Suit.RANKS.indexOf(x) - Suit.RANKS.indexOf(y)).join(''));
}
function mine(a, b, t) {
  try { const [n, s] = parse(a, b), top = Math.max(n.length, s.length); if (!(t >= 1 && t <= top)) throw `Choose between 1 and ${tr(top)}.`; Suit.begin(6000); let p; try { p = Suit.best(Suit.setup(n, s), t).p; } catch (e) { if (e instanceof Suit.TooBig) throw 'That suit takes too long to work out. Try one with fewer gaps.'; throw e; } if (p < 1e-9) throw `${tr(t)[0].toUpperCase() + tr(t).slice(1)} can’t be made with those cards.`; $('err').textContent = ''; begin(n, s, t, true); return true; } catch (e) { if (typeof e !== 'string') throw e; $('err').textContent = e; return false; }
}
$('of').onsubmit = e => e.preventDefault(); $('of').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('og').click(); } };
$('og').onclick = () => { if (mine($('on').value, $('os').value, +$('ot').value)) scrollTo({ top: 0, behavior: 'smooth' }); };
progress();
const given = location.hash.slice(1).split('/'); if (given.length !== 3 || !mine(...given.slice(0, 2).map(x => x === '-' ? '' : x), +given[2])) next();
addEventListener('hashchange', () => { const g = location.hash.slice(1).split('/'); if (g.length === 3) mine(...g.slice(0, 2).map(x => x === '-' ? '' : x), +g[2]); });
