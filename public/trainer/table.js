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
// hide: say nothing yet about what was wrong, so the suit can be tried again
function verdict(hide) {
  const ok = !G.mistake, h = el('h2', ok ? 'y' : 'n', ok ? 'Right line' : 'Not the best line'), sure = G.best > 1 - 1e-9, parts = [h];
  if (ok) parts.push(el('p', '', sure ? 'This works however the cards lie.' : `This works ${pc(G.best)} of the time, and nothing does better. At the table it will sometimes fail, and that’s just bad luck.`));
  else { if (!hide) { const m = Explain.mistakes(G), cost = x => el('b', 'cost', `Cost: ${pc(x.cost)}`), say = (t, x) => { const e = el(t, '', x.text); if (m.length > 1) e.append(' ', cost(x)); return e; };
      if (m.length === 1) parts.push(say('p', m[0])); else { const o = el('ul', 'slips'); o.append(...m.map(x => say('li', x))); parts.push(o); } }
    const o = el('div', 'odds'); for (const [a, b] of [['Your line', G.yours], ['Best line', G.best]]) { const d = el('div', '', a); d.append(el('b', '', pc(b))); o.append(d); } parts.push(o); }
  parts.push(el('p', '', `West had ${G.W || 'none'}. East had ${G.E || 'none'}.`));
  return parts;
}
// The best line, played out against the same cards
function line(R) {
  const o = el('ol'); for (const t of R) { if (t.rest) { o.append(el('li', '', 'The rest are winners.')); continue; } const p = reverse(t.h), W = t.W ? `West plays the ${t.W}` : 'West has none', E = t.E ? `East plays the ${t.E}` : 'East has none', second = t.h === 'S' ? W : E, last = t.h === 'S' ? E : W;
    o.append(el('li', '', `${t.side ? `Cross to ${who(t.h)} with a side entry. ` : ''}Lead the ${t[t.h]} from ${who(t.h)}. ${second}. ${t[p] ? `Play the ${t[p]} from ${who(p)}.` : `${p === 'N' ? 'Dummy' : 'Your hand'} has none.`} ${last}. ${{ N: 'Dummy wins', S: 'Your hand wins', W: 'West wins', E: 'East wins' }[t.by]}.`)); } return o;
}

// The explanation of a wrong line: both lines in words, folded away, then every layout that either line wins with the two side by side
function explained() {
  const x = Explain.of(G); if (!x) return []; const told = (head, l) => { const o = el('ol'), f = el('details', 'told'); o.append(...l.steps.map(t => el('li', '', t))); f.append(el('summary', '', head), o, el('p', '', l.when)); return f; };
  const box = el('div', 'why'), row = (tag, c, cells) => { const r = el('tr', c); cells.forEach((t, i) => { const d = el(tag, i > 1 && t === '–' ? 'no' : '', t); if (tag === 'th') d.scope = 'col'; r.append(d); }); return r; };
  const t = el('table'), head = el('thead'), body = el('tbody'), foot = el('tfoot'); head.append(row('th', '', ['West', 'East', 'Your line', 'Best line'])); body.append(...x.rows.map(r => row('td', `${{ best: 'up', yours: 'down', both: '' }[r.kind]}${r.met ? ' met' : ''}`, [r.west + (r.met ? ' ◂' : ''), r.east, r.yours ? pc(r.p) : '–', r.best ? pc(r.p) : '–']))); foot.append(row('td', '', ['Total', '', pc(x.yours.p), pc(x.best.p)])); t.append(head, body, foot);
  box.append(el('h2', '', 'Why the best line is better'), el('p', '', x.why), t, el('p', 'soft', `${x.neither > 1e-9 ? `Neither line wins the other ${pc(x.neither)}. ` : ''}${x.rows.some(r => r.met) ? '◂ is the layout you met. ' : ''}Your line is the cards you played, carried over to the other layouts. Where they don’t settle it, best play is assumed.`));
  return [told('Your line, step by step', x.yours), told('The best line, step by step', x.best), box];
}
