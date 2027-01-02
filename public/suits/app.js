{
const $ = i => document.getElementById(i), ORDER = 'AKQJT98765432', AVG = 'avg', NAME = {N: 'North', S: 'South', W: 'West', E: 'East'};
const EG = ['AKJ32 654', 'AKJ32 T654', 'AJT 432', 'AJ9 K32', 'KT84 Q32', 'AQ932 KT54'];
const hol = h => h || 'void', tr = n => `${n} trick${n === 1 ? '' : 's'}`;
const pc = p => { const v = p * 100; return v > 99.9 && v < 100 - 1e-7 ? '99.9%' : v.toFixed(1).replace('.0', '') + '%'; };
let w = null, id = 0, hand = null, rows = [], need = null, lines = [], cur = 0, play = null, tricks = 0, small = [];
let clues = {}, tree = {}, path = [], mid = 0; // clues: as typed. tree and path: the user's own line, and the point in it on show

function parse(a, b) {
  const H = [a, b].map(t => t.toUpperCase().replace(/10/g, 'T').replace(/[\s,.\-–]/g, '')), used = new Set();
  for (const h of H) for (const c of h) { if (c === 'X') continue; if (!ORDER.includes(c)) throw `“${c}” isn't a card.`; if (used.has(c)) throw `The ${c} appears twice.`; used.add(c); }
  if (!H[0] && !H[1]) throw 'Enter at least one holding.'; if (H[0].length + H[1].length > 13) throw 'That\'s more than 13 cards.';
  const free = [...ORDER].reverse().filter(c => !used.has(c));
  return H.map(h => [...h].map(c => c === 'X' ? free.shift() : c).sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)).join(''));
}
// ---- clues ----
const CLUES = false; $('know').hidden = !CLUES; // switched off until it has been tried out. Set to true to bring the panel and clue links back.
const KN = ['ow', 'oe', 'lw', 'le'];
function range(t) { t = (t || '').trim().replace(/[–—]/g, '-'); if (!t) return null; const m = /^(\d+)(?:(\+)|-(\d+))?$/.exec(t); if (!m) return undefined; const lo = +m[1], hi = m[2] ? 13 : m[3] ? +m[3] : lo; return lo <= hi && lo <= 13 ? [lo, hi] : undefined; }
function known() { // the clues in the solver's form, or null when there are none
  const c = { at: {} }; for (const k of ['ow', 'oe']) if (/^\d+$/.test(clues[k] || '') && +clues[k] <= 13) c[k] = +clues[k]; for (const k of ['lw', 'le']) { const r = range(clues[k]); if (r) c[k] = r; } for (const [x, s] of Object.entries(clues.at || {})) if (s && hand && !(hand.n + hand.s).includes(x)) c.at[x] = s;
  return c.ow || c.oe || c.lw || c.le || Object.keys(c.at).length ? c : null;
}
function told() { // the clues in words
  const c = known(); if (!c) return ''; const o = [], len = ([a, b]) => a === b ? `${a}` : b === 13 ? `${a} or more` : `${a} to ${b}`;
  for (const [s, other, l] of [['West', 'ow', 'lw'], ['East', 'oe', 'le']]) { if (c[other]) o.push(`${s} has ${c[other]} card${c[other] > 1 ? 's' : ''} known in other suits`); if (c[l]) o.push(`${s} has ${len(c[l])} in this suit`); } for (const [x, s] of Object.entries(c.at)) o.push(`${NAME[s]} has the ${x}`); return o.join('; ');
}
function clueBox() {
  for (const k of KN) { if (document.activeElement !== $(k)) $(k).value = clues[k] || ''; const v = (clues[k] || '').trim(); $(k).classList.toggle('bad', !!v && (k[0] === 'o' ? !/^\d+$/.test(v) || +v > 13 : range(v) === undefined)); }
  $('where').innerHTML = [...'AKQJT'].filter(x => !(hand.n + hand.s).includes(x)).map(x => `<div class="w3" role="group" aria-label="Who has the ${x}"><b>${x}</b><div>${[['W', 'West'], ['', 'Not known'], ['E', 'East']].map(([s, t]) => `<button type="button" data-c="${x}" data-s="${s}" aria-pressed="${((clues.at || {})[x] || '') === s}">${t}</button>`).join('')}</div></div>`).join('');
  const t = told(); $('ks').textContent = t ? `Using: ${t}.` : 'Add what you know from the bidding or play'; $('kclear').hidden = !t; $('foot').textContent = `Assumes best defence and plenty of entries to both hands${t ? '. The odds use your clues.' : ', with nothing known about the other suits.'}`;
}
const address = () => { const c = known(), o = [hand.n + '-' + hand.s]; if (c) { for (const k of KN) if (c[k]) o.push(k + (k[0] === 'o' ? c[k] : clues[k].trim().replace(/[–—]/g, '-'))); for (const [x, s] of Object.entries(c.at)) o.push(x + s); } return '#' + o.join(';'); };
function readClues(list) { const c = { at: {} }; for (const t of list) { const m = /^(ow|oe|lw|le)([\d+-]{1,5})$/.exec(t), q = /^([AKQJT])([WE])$/.exec(t); if (m) c[m[1]] = m[2]; else if (q) c.at[q[1]] = q[2]; } return c; }
let wait = null; const changed = () => { clueBox(); clearTimeout(wait); wait = setTimeout(solve, 350); };
for (const k of KN) $(k).oninput = () => { clues[k] = $(k).value; changed(); };
$('where').onclick = e => { const b = e.target.closest('button'); if (!b) return; (clues.at ||= {})[b.dataset.c] = b.dataset.s; changed(); $('where').querySelector(`[data-c="${b.dataset.c}"][data-s="${b.dataset.s}"]`).focus({ preventScroll: true }); };
$('kclear').onclick = () => { clues = {}; for (const k of KN) $(k).value = ''; changed(); };

function start(a, b, given) {
  let h; try { h = parse(a, b); $('err').textContent = ''; } catch (e) { $('err').textContent = e; return; }
  for (const i of ['n', 's']) $(i).value = $(i).value.toUpperCase().replace(/10/g, 'T');
  hand = {n: h[0], s: h[1]}; clues = given || {}; tree = {}; path = []; keep = null; solve();
}
let keep = null; // the target to go back to after the clues change
function solve() {
  clearTimeout(wait); keep = need ?? keep; rows = []; need = null; $('kmsg').textContent = ''; clueBox(); if (w) w.terminate();
  w = new Worker('worker.js'); w.onmessage = got; w.onerror = () => { $('err').textContent = 'Something went wrong. Please try again.'; };
  $('detail').hidden = $('lay').hidden = $('own').hidden = true; targets(); send({type: 'solve', ...hand}); try { history.replaceState(null, '', address()); } catch (e) {}
}
const send = m => w.postMessage({clues: known() || undefined, ...m, id: ++id});
function got({data: d}) {
  if (d.type === 'row') { rows.push(d); targets(); }
  else if (d.type === 'clash') { rows = []; $('targets').innerHTML = ''; $('ht').textContent = `${hol(hand.n)} opposite ${hol(hand.s)}`; $('kmsg').textContent = 'Those clues can’t all be true. Check the numbers.'; $('know').open = true; }
  else if (d.type === 'mine') { if (d.id === mid) showMine(d); }
  else if (d.type === 'done') { const r = rows.filter(x => x.need !== AVG && x.p > 0), c = r.find(x => x.p >= .2) || r[0] || rows.find(x => x.need === AVG && x.p !== null); const was = r.find(x => x.need === keep) || (keep === AVG && rows.find(x => x.need === AVG && x.p !== null)); if (c && need === null) choose(was ? was.need : c.need); }
  else if (d.id !== id) return;
  else if (d.type === 'lines') { lines = d.lines; hand.miss = d.miss; small = d.small; line(0); $('own').hidden = !hand.miss; if (hand.miss) askMine(); }
  else if (d.type === 'trick') { play = {trick: d.trick}; now(); }
  else $('now').innerHTML = `<p>${d.slow ? 'This holding takes too long to work out.' : 'Something went wrong. Please try again.'}</p>`;
}
function targets() {
  $('ht').textContent = `${hol(hand.n)} opposite ${hol(hand.s)}: tricks needed`;
  const top = Math.max(hand.n.length, hand.s.length), done = rows.length > top, p = q => { const r = rows.find(x => x.need === q); return r ? r.p : undefined; };
  // Once solved, leave out targets that add nothing: below the first certain one, and all but one of the impossible ones
  let list = Array.from({length: top}, (_, k) => top - k); if (done) { const sure = list.find(q => p(q) > 1 - 1e-9), none = list.filter(q => p(q) === 0).pop(); list = list.filter(q => !(sure && q < sure) && !(p(q) === 0 && q !== none)); }
  $('targets').innerHTML = [...list, AVG].map(q => { const v = p(q); return `<button class="t" data-q="${q}" aria-pressed="${q === need}" ${done && v > 0 ? '' : 'disabled'}><span>${q === AVG ? 'Average' : q === top ? `All ${q}` : `${q}+`}</span><b>${v === undefined ? '…' : v === null ? 'Too slow' : q === AVG ? v.toFixed(2) : pc(v)}</b></button>`; }).join('');
}
function choose(q) { need = q; targets(); $('detail').hidden = false; $('lay').hidden = true; lines = []; $('lines').innerHTML = ''; $('past').innerHTML = ''; $('now').textContent = 'Working it out…'; send({type: 'lines', n: hand.n, s: hand.s, need}); $('own').hidden = false; $('steps').textContent = 'Working it out…'; $('res').replaceChildren(); $('sum').replaceChildren(); }
function say(t) {
  if (t.cash) return `Cash the ${t.cash}${t.under ? ` and play the ${t.under} under it` : ''}`;
  const a = t.low ? `Lead low from ${NAME[t.h]}` : `Lead the ${t.c} from ${NAME[t.h]}`; return !t.t ? a : a + (t.tlow && !t.aim ? `, low from ${NAME[t.to]}` : `, play the ${t.t}`);
}
function line(k) {
  cur = k; const l = lines[k], avg = need === AVG;
  $('lines').innerHTML = lines.slice(0, 6).map((x, i) => `<button data-k="${i}" aria-pressed="${i === k}"><span>${say(x.text)}</span><b>${avg ? x.p.toFixed(2) : pc(x.p)}</b></button>`).join('');
  $('lay').hidden = !hand.miss; $('lay').classList.remove('all'); $('more').hidden = l.layouts.length < 9; $('more').textContent = `Show all ${l.layouts.length} layouts`; $('rh').textContent = avg ? 'Tricks' : 'Result'; $('lh').textContent = avg ? 'Tricks in each layout' : `Works in ${pc(l.p)} of layouts`;
  $('rows').innerHTML = l.layouts.map(x => `<tr class="${!avg && !x.r ? 'no' : ''}"><td>${x.w}</td><td>${x.e}</td><td>${pc(x.p)}</td><td>${avg ? x.r : x.r ? 'Works' : 'Fails'}</td></tr>`).join('');
  $('xs').textContent = small.length && !'AKQJ'.includes(small[0]) ? `x is any of the ${small.join(' ')}.` : '';
  restart();
}
function restart() {
  tricks = 0; $('past').innerHTML = ''; const l = lines[cur];
  if (!hand.miss) { $('now').innerHTML = '<p class="end">You hold every card, so they all win.</p>'; return; }
  $('now').textContent = 'Working it out…';
  send({type: 'trick', ...hand, need, R: l.R, first: l.first});
}
const group = c => !c ? 'shows out' : c.length === 1 ? c[0] : !'AKQJ'.includes(c[0]) ? 'low card' : c.length > 3 ? `${c[0]} to ${c[c.length - 1]}` : c.join(' or ');
const cap = s => s[0].toUpperCase() + s.slice(1), pick = (list, k) => `<div class="opts">${list.map((o, i) => `<button data-${k}="${i}">${cap(group(o.cards))}</button>`).join('')}</div>`;
function now() {
  const {trick: t, second: q} = play, L = t.lead, two = L.h === 'N' ? 'E' : 'W', four = L.h === 'N' ? 'W' : 'E';
  $('now').innerHTML = `<p class="say">Lead the ${L.c} from ${NAME[L.h]}.</p>` + (!q ? `<p class="ask">What does ${NAME[two]} play?</p>${pick(t.opts, 'a')}` : `<p class="say">${NAME[two]}: ${group(q.cards)}. ${q.play ? `Play the ${q.play} from ${NAME[L.to]}.` : `${NAME[L.to]} has none left.`}</p><p class="ask">What does ${NAME[four]} play?</p>${pick(q.ends, 'b')}`);
}
$('now').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const L = play.trick.lead, two = L.h === 'N' ? 'E' : 'W', four = two === 'E' ? 'W' : 'E';
  if (b.dataset.a) { play.second = play.trick.opts[b.dataset.a]; now(); $('now').querySelector('button').focus({preventScroll: true}); return; }
  const q = play.second, o = q.ends[b.dataset.b]; tricks += o.won;
  $('past').insertAdjacentHTML('beforeend', `<li>${NAME[L.h]} ${L.c}, ${NAME[two]} ${group(q.cards)}, ${NAME[L.to]} ${q.play ? q.play : 'none'}, ${NAME[four]} ${group(o.cards)}: ${o.won ? 'you win' : 'they win'}</li>`);
  if (o.end === 'down') $('now').innerHTML = '<p class="end no">The target can\'t be reached from here. This is a layout where the plan fails.</p>';
  else if (o.end) $('now').innerHTML = `<p class="end">${o.end === 'made' ? `Target reached with ${tr(tricks)}.` : `${o.end === 'rest' && o.top ? 'The rest are winners. ' : ''}You take ${tr(tricks + (o.end === 'rest' ? o.top : 0))}.`}</p>`;
  else { $('now').textContent = 'Working it out…'; send({type: 'trick', ...o.next}); }
};
// ---- the user's own line ----
const askMine = () => { mid = ++w.mine || (w.mine = 1); w.postMessage({type: 'mine', id: mid, n: hand.n, s: hand.s, clues: known() || undefined, need, tree, path}); };
const nodeAt = () => path.reduce((n, k) => n.next[k.join()], tree), chips = (list, on, k) => list.map(o => `<button type="button" data-${k}="${o.v}" aria-pressed="${o.v === on}">${o.c}</button>`).join('');
const low = c => group(c) === 'low card' ? 'low' : group(c), fold = (list, rare, show, wrap) => { const a = list.filter(x => !rare(x)).map(show), b = list.filter(rare).map(show); return (a.length ? wrap(a) : '') + (b.length ? a.length ? `<details${b.join('').includes('class="set"') ? ' open' : ''}><summary>When someone shows out</summary>${wrap(b)}</details>` : wrap(b) : ''); };
let seen = null; // the last answer, for the click handler
function happened(t) { const two = t.h === 'N' ? 'E' : 'W', four = two === 'E' ? 'W' : 'E', o = reverse(t.h); return `${NAME[t.h]} ${t.c}, ${NAME[two]} ${group(t.two)}, ${NAME[o]} ${t.t || 'none'}, ${NAME[four]} ${group(t.four)}: ${t.won ? 'you win' : 'they win'}`; }
let all = false; // every layout in the comparison, or only where the two lines differ
const reverse = h => h === 'N' ? 'S' : 'N';
function showMine(d) {
  if (!d.view) { $('steps').textContent = d.slow ? 'This takes too long to work out.' : 'Something went wrong. Please try again.'; return; } seen = d; const v = d.view, avg = need === AVG, L = v.lead, h = [];
  if (v.past.length) h.push(`<ol>${v.past.map(t => `<li>${happened(t)}</li>`).join('')}</ol>`);
  h.push(`<div><p class="ask2">${v.past.length ? 'What would you lead next?' : 'What would you lead first?'}</p>${['N', 'S'].map(x => { const l = v.leads.filter(y => y.h === x); return l.length ? `<div class="ch"><span>${NAME[x]}</span>${chips(l.map(y => ({v: x + y.i, c: y.c})), L && L[0] + L[1], 'l')}</div>` : ''; }).join('')}<div class="ch"><span></span><button type="button" class="best" data-l="" aria-pressed="${!L}">Leave it to best play</button></div></div>`);
  if (L) {
    const two = L[0] === 'N' ? 'East' : 'West', four = two === 'East' ? 'West' : 'East', to = NAME[reverse(L[0])], usual = x => x.a < 0 ? 99 : 50 - x.a, asks = v.seconds.filter(s => s.opts.length > 1).sort((x, y) => usual(x) - usual(y)); // low cards first, showing out last
    if (asks.length) h.push(`<div><p class="ask2">What would you play from ${to}?</p>${fold(asks, s => !s.cards, s => `<div class="ch"><span style="min-width:8.5em">If ${two} ${s.cards ? 'plays ' + low(s.cards) : 'shows out'}</span>${chips(s.opts.map(o => ({v: s.a + ',' + o.t, c: o.c})), s.set === null ? '' : s.a + ',' + s.set, 't')}<button type="button" class="best" data-t="${s.a}," aria-pressed="${s.set === null}">Best (${s.opts.find(o => o.t === s.best).c})</button></div>`, l => l.join(''))}</div>`);
    const at2 = b => b < 0 ? 99 : 50 - b, outs = v.outs.filter(o => !o.end).sort((x, y) => usual(x) - usual(y) || at2(x.b) - at2(y.b)); if (outs.length) h.push(`<div class="then"><p class="ask2">Plan the next trick when…</p>${fold(outs, o => !o.two || !o.four, o => `<button type="button" data-o="${o.a},${o.t},${o.b}" class="${o.set ? 'set' : ''}">${o.two && o.four && low(o.two) === 'low' && low(o.four) === 'low' ? 'Both play low' : `${two} ${low(o.two)}, ${four} ${low(o.four)}`}<small>${o.won ? 'You win' : 'They win'}${o.set ? '. Planned ✓' : ''}</small></button>`, l => `<div class="ch">${l.join('')}</div>`)}</div>`);
  }
  if (path.length || tree.lead) h.push(`<div class="nav ch">${path.length ? '<button type="button" data-n="back">← Trick before</button>' : ''}<button type="button" data-n="clear">Clear my line</button></div>`);
  $('steps').innerHTML = h.join('');
  if (!tree.lead) { $('res').replaceChildren(); $('sum').innerHTML = '<p>Choose your lead, then the card you’d play from the other hand. You’ll see your odds beside the best line, and the layouts that beat you.</p><p class="note">Anything you leave open is played as well as it can be.</p>'; return; }
  const f = x => avg ? x.toFixed(2) : pc(x), same = d.p > d.best - 1e-9, rs = [...d.rows].sort((a, b) => (b.b - b.r) - (a.b - a.r) || b.p - a.p), lose = rs.filter(x => x.r < x.b), win = rs.filter(x => x.r > x.b), sum = a => pc(a.reduce((n, x) => n + x.p, 0)), cell = x => avg ? x : x ? 'Works' : 'Fails';
  $('sum').innerHTML = `<div class="two"><div>Your line<b>${f(d.p)}</b></div><div>Best line<b>${f(d.best)}</b></div></div><p>${same ? 'Nothing does better than your line.' : avg ? `The best line takes more tricks in ${sum(lose)} of layouts${win.length ? `, and yours takes more in ${sum(win)}` : ''}.` : `Your line loses in ${sum(lose)} of layouts where the best line works${win.length ? `, and wins in ${sum(win)} where the best line fails` : ''}.`}</p>`;
  const show = all ? rs : rs.filter(x => x.r !== x.b); $('res').innerHTML = (show.length ? `<table><thead><tr><th>West</th><th>East</th><th>Chance</th><th>Yours</th><th>Best</th></tr></thead><tbody>${show.map(x => `<tr class="${x.r < x.b ? 'diff' : x.r > x.b ? 'up' : ''}"><td>${x.w}</td><td>${x.e}</td><td>${pc(x.p)}</td><td>${cell(x.r)}</td><td>${cell(x.b)}</td></tr>`).join('')}</tbody></table>` : '') + `<button type="button" id="allrows">${all ? 'Show only where they differ' : `Show all ${rs.length} layouts`}</button>`; $('allrows').onclick = () => { all = !all; showMine(d); };
}
$('steps').onclick = e => {
  const b = e.target.closest('button'); if (!b || !seen) return; const n = nodeAt(), D = b.dataset;
  if (D.l !== undefined) { const k = D.l ? [D.l[0], +D.l.slice(1)] : null; if (k && n.lead && n.lead.join() === k.join()) return; n.lead = k || undefined; n.third = {}; n.next = {}; }
  else if (D.t !== undefined) { const [a, t] = D.t.split(','); if (t === '') delete n.third[a]; else n.third[a] = +t; }
  else if (D.o !== undefined) { const k = D.o.split(',').map(Number); n.third[k[0]] = k[1]; n.next[k.join()] ||= {}; path = [...path, k]; } // going on from a card fixes it
  else if (D.n === 'back') path = path.slice(0, -1); else if (D.n === 'clear') { tree = {}; path = []; } askMine();
};

$('more').onclick = () => { $('lay').classList.add('all'); $('more').hidden = true; };
$('again').onclick = () => { if (lines.length) restart(); };
$('targets').onclick = e => { const b = e.target.closest('button'); if (b) choose(b.dataset.q === AVG ? AVG : +b.dataset.q); };
$('lines').onclick = e => { const b = e.target.closest('button'); if (b) line(+b.dataset.k); };
$('f').onsubmit = e => e.preventDefault(); $('go').onclick = () => start($('n').value, $('s').value); for (const i of ['n', 's']) $(i).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('go').click(); } }; // plain clicks also work where a page frame blocks forms
const load = (a, b) => { $('n').value = a; $('s').value = b; start(a, b); };
$('eg').innerHTML = 'Try ' + EG.map(x => `<button type="button" data-x="${x}">${x.replace(' ', ' / ')}</button>`).join('');
$('eg').onclick = e => { const b = e.target.closest('button'); if (b) load(...b.dataset.x.split(' ')); };
const [first, ...rest] = decodeURIComponent(location.hash).split(';'), m = /^#([2-9TAKQJ]*)-([2-9TAKQJ]*)$/i.exec(first); if (m && (m[1] || m[2])) { $('n').value = m[1].toUpperCase(); $('s').value = m[2].toUpperCase(); start(m[1], m[2], CLUES ? readClues(rest) : {}); if (known()) $('know').open = true; } else load('AKJ32', '654');
}
