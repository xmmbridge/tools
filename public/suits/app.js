{
const $ = i => document.getElementById(i), ORDER = 'AKQJT98765432', AVG = 'avg', NAME = {N: 'North', S: 'South', W: 'West', E: 'East'};
const EG = ['AKJ32 654', 'AJT 432', 'AJ9 K32', 'KT84 Q32', 'AQ932 KT54'];
const nm = c => c === 'T' ? '10' : c, hol = h => h ? [...h].map(nm).join('') : 'void', tr = n => `${n} trick${n === 1 ? '' : 's'}`;
const pc = p => { const v = p * 100; return v > 99.9 && v < 100 - 1e-7 ? '99.9%' : v.toFixed(1).replace('.0', '') + '%'; };
let w = null, id = 0, hand = null, rows = [], need = null, lines = [], cur = 0, play = null, tricks = 0, small = [];

function parse(a, b) {
  const H = [a, b].map(t => t.toUpperCase().replace(/10/g, 'T').replace(/[\s,.\-–]/g, '')), used = new Set();
  for (const h of H) for (const c of h) { if (c === 'X') continue; if (!ORDER.includes(c)) throw `“${c}” isn't a card.`; if (used.has(c)) throw `The ${nm(c)} appears twice.`; used.add(c); }
  if (!H[0] && !H[1]) throw 'Enter at least one holding.'; if (H[0].length + H[1].length > 13) throw 'That\'s more than 13 cards.';
  const free = [...ORDER].reverse().filter(c => !used.has(c));
  return H.map(h => [...h].map(c => c === 'X' ? free.shift() : c).sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)).join(''));
}
function start(a, b) {
  let h; try { h = parse(a, b); $('err').textContent = ''; } catch (e) { $('err').textContent = e; return; }
  hand = {n: h[0], s: h[1]}; rows = []; need = null; if (w) w.terminate();
  w = new Worker('worker.js'); w.onmessage = got; w.onerror = () => { $('err').textContent = 'Something went wrong. Please try again.'; };
  $('detail').hidden = $('lay').hidden = true; targets(); send({type: 'solve', ...hand}); try { history.replaceState(null, '', '#' + h.join('-')); } catch (e) {}
}
const send = m => w.postMessage({...m, id: ++id});
function got({data: d}) {
  if (d.type === 'row') { rows.push(d); targets(); }
  else if (d.type === 'done') { const r = rows.filter(x => x.need !== AVG && x.p > 0), c = r.find(x => x.p >= .2) || r[0] || rows.find(x => x.need === AVG && x.p !== null); if (c && need === null) choose(c.need); }
  else if (d.id !== id) return;
  else if (d.type === 'lines') { lines = d.lines; hand.miss = d.miss; small = d.small; line(0); }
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
function choose(q) { need = q; targets(); $('detail').hidden = false; $('lay').hidden = true; lines = []; $('lines').innerHTML = ''; $('past').innerHTML = ''; $('now').textContent = 'Working it out…'; send({type: 'lines', n: hand.n, s: hand.s, need}); }
function say(t) {
  if (t.cash) return `Cash the ${nm(t.cash)}${t.under ? ` and play the ${nm(t.under)} under it` : ''}`;
  const a = t.low ? `Lead low from ${NAME[t.h]}` : `Lead the ${nm(t.c)} from ${NAME[t.h]}`; return !t.t ? a : a + (t.tlow && !t.aim ? `, low from ${NAME[t.to]}` : `, play the ${nm(t.t)}`);
}
function line(k) {
  cur = k; const l = lines[k], avg = need === AVG;
  $('lines').innerHTML = lines.slice(0, 6).map((x, i) => `<button data-k="${i}" aria-pressed="${i === k}"><span>${say(x.text)}</span><b>${avg ? x.p.toFixed(2) : pc(x.p)}</b></button>`).join('');
  $('lay').hidden = !hand.miss; $('lay').classList.remove('all'); $('more').hidden = l.layouts.length < 9; $('more').textContent = `Show all ${l.layouts.length} layouts`; $('rh').textContent = avg ? 'Tricks' : 'Result'; $('lh').textContent = avg ? 'Tricks in each layout' : `Works in ${pc(l.p)} of layouts`;
  $('rows').innerHTML = l.layouts.map(x => `<tr class="${!avg && !x.r ? 'no' : ''}"><td>${x.w}</td><td>${x.e}</td><td>${pc(x.p)}</td><td>${avg ? x.r : x.r ? 'Works' : 'Fails'}</td></tr>`).join('');
  $('xs').textContent = small.length && !'AKQJ'.includes(small[0]) ? `x is any of the ${small.map(nm).join(' ')}.` : '';
  restart();
}
function restart() {
  tricks = 0; $('past').innerHTML = ''; const l = lines[cur];
  if (!hand.miss) { $('now').innerHTML = '<p class="end">You hold every card, so they all win.</p>'; return; }
  $('now').textContent = 'Working it out…';
  send({type: 'trick', ...hand, need, R: l.R, first: l.first});
}
const group = c => !c ? 'shows out' : c.length === 1 ? nm(c[0]) : !'AKQJ'.includes(c[0]) ? 'low card' : c.length > 3 ? `${nm(c[0])} to ${nm(c[c.length - 1])}` : c.map(nm).join(' or ');
const cap = s => s[0].toUpperCase() + s.slice(1), pick = (list, k) => `<div class="opts">${list.map((o, i) => `<button data-${k}="${i}">${cap(group(o.cards))}</button>`).join('')}</div>`;
function now() {
  const {trick: t, second: q} = play, L = t.lead, two = L.h === 'N' ? 'E' : 'W', four = L.h === 'N' ? 'W' : 'E';
  $('now').innerHTML = `<p class="say">Lead the ${nm(L.c)} from ${NAME[L.h]}.</p>` + (!q ? `<p class="ask">What does ${NAME[two]} play?</p>${pick(t.opts, 'a')}` : `<p class="say">${NAME[two]}: ${group(q.cards)}. ${q.play ? `Play the ${nm(q.play)} from ${NAME[L.to]}.` : `${NAME[L.to]} has none left.`}</p><p class="ask">What does ${NAME[four]} play?</p>${pick(q.ends, 'b')}`);
}
$('now').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const L = play.trick.lead, two = L.h === 'N' ? 'E' : 'W', four = two === 'E' ? 'W' : 'E';
  if (b.dataset.a) { play.second = play.trick.opts[b.dataset.a]; now(); $('now').querySelector('button').focus({preventScroll: true}); return; }
  const q = play.second, o = q.ends[b.dataset.b]; tricks += o.won;
  $('past').insertAdjacentHTML('beforeend', `<li>${NAME[L.h]} ${nm(L.c)}, ${NAME[two]} ${group(q.cards)}, ${NAME[L.to]} ${q.play ? nm(q.play) : 'none'}, ${NAME[four]} ${group(o.cards)}: ${o.won ? 'you win' : 'they win'}</li>`);
  if (o.end === 'down') $('now').innerHTML = '<p class="end no">The target can\'t be reached from here. This is a layout where the plan fails.</p>';
  else if (o.end) $('now').innerHTML = `<p class="end">${o.end === 'made' ? `Target reached with ${tr(tricks)}.` : `${o.end === 'rest' && o.top ? 'The rest are winners. ' : ''}You take ${tr(tricks + (o.end === 'rest' ? o.top : 0))}.`}</p>`;
  else { $('now').textContent = 'Working it out…'; send({type: 'trick', ...o.next}); }
};
$('more').onclick = () => { $('lay').classList.add('all'); $('more').hidden = true; };
$('again').onclick = () => { if (lines.length) restart(); };
$('targets').onclick = e => { const b = e.target.closest('button'); if (b) choose(b.dataset.q === AVG ? AVG : +b.dataset.q); };
$('lines').onclick = e => { const b = e.target.closest('button'); if (b) line(+b.dataset.k); };
$('f').onsubmit = e => { e.preventDefault(); start($('n').value, $('s').value); };
const load = (a, b) => { $('n').value = a.replace('T', '10'); $('s').value = b.replace('T', '10'); start(a, b); };
$('eg').innerHTML = 'Try ' + EG.map(x => `<button type="button" data-x="${x}">${x.replace(/T/g, '10').replace(' ', ' / ')}</button>`).join('');
$('eg').onclick = e => { const b = e.target.closest('button'); if (b) load(...b.dataset.x.split(' ')); };
const m = /^#([2-9TAKQJ]*)-([2-9TAKQJ]*)$/i.exec(location.hash); if (m && (m[1] || m[2])) load(m[1].toUpperCase(), m[2].toUpperCase()); else load('AKJ32', '654');
}
