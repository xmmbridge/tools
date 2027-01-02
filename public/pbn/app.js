{
const $ = i => document.getElementById(i), P = PBN, X = Extras, KEY = 'pbn-editor-1', NAME = {N: 'North', E: 'East', S: 'South', W: 'West'}, SYM = '♠♥♦♣', SUIT = 'SHDC', CALLSYM = {S: '♠', H: '♥', D: '♦', C: '♣', N: 'NT'};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), red = i => i === 1 || i === 2 ? 'r' : '';
let doc, cur = 0, file = 'New boards.pbn', enc = 'utf-8', past = [], ahead = [], pick = null, fill = 'N', tt;
const g = () => doc.games[cur], val = n => P.get(doc, cur, n), toast = m => { const t = $('toast'); (document.querySelector('dialog[open]') || document.body).append(t); t.textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 4500); };
const vulOf = v => ({none: 'None', love: 'None', '-': 'None', ns: 'NS', ew: 'EW', all: 'All', both: 'All'})[v.trim().toLowerCase()] || '';
const snap = () => ({text: P.write(doc), cur, file, enc, fill}), restore = s => { doc = P.parse(s.text); file = s.file; enc = s.enc; fill = s.fill; cur = Math.min(s.cur, doc.games.length - 1); pick = null; if (rec && !X.declarer(doc, cur)) rec = null; draw(); };
function keep() { try { localStorage.setItem(KEY, JSON.stringify({text: P.write(doc), cur, file, enc})); } catch (e) {} }
// Every change goes through here, so every change can be undone
function edit(fn, say) { const was = snap(); fn(); if (P.write(doc) === was.text) { draw(); return; } past.push(was); if (past.length > 200) past.shift(); ahead = []; pick = null; draw(); if (say) toast(say); }

// ---- hands ----
const full = h => Object.fromEntries([...P.SEATS].map(s => [s, h[s] ? h[s].slice() : ['', '', '', '']])), handsOf = k => P.hands(P.get(doc, k, 'Deal'));
function check(h) { const where = {}, out = {dup: new Set(), left: ['', '', '', ''], n: {}}; for (const s of P.SEATS) { out.n[s] = 0; (h[s] || []).forEach((t, i) => { for (const c of t) { out.n[s]++; const k = SUIT[i] + c; if (where[k]) out.dup.add(k); where[k] = s; } }); } for (let i = 0; i < 4; i++) for (const c of P.CARDS) if (!where[SUIT[i] + c]) out.left[i] += c; return out; }
const SOLVED = () => g().tags.filter(t => P.SOLVED.test(t.name)).map(t => t.name);
function putHands(h, more) { // stored double-dummy results belong to the old cards, so they go
  const old = SOLVED(); for (const n of old) P.drop(g(), n); for (const s of P.SEATS) if (h[s] && !h[s].join('') && !handsOf(cur)[s]) h[s] = null; P.setHands(doc, g(), h); return old.length ? 'The stored double-dummy results were for the old cards, so they were removed.' : more;
}
const remove = (h, s, k) => { const i = SUIT.indexOf(k[0]); h[s][i] = h[s][i].replace(k[1], ''); }, give = (h, s, k) => { h[s][SUIT.indexOf(k[0])] += k[1]; };
function tap(s, k) { // tap one card, then another, to swap them
  if (!pick) { pick = {s, k}; return table(); } if (pick.s === s) { pick = pick.k === k ? null : {s, k}; return table(); }
  const a = pick, h = full(handsOf(cur)); let m; edit(() => { if (a.s) remove(h, a.s, a.k); if (s) remove(h, s, k); if (s) give(h, s, a.k); if (a.s) give(h, a.s, k); m = putHands(h); }); if (m) toast(m);
}
function move(s) { const a = pick, h = full(handsOf(cur)); let m; edit(() => { if (a.s) remove(h, a.s, a.k); if (s) give(h, s, a.k); m = putHands(h); }); if (m) toast(m); }
// Filling a hand: every card tapped in the keypad goes to the chosen hand, until it has 13 and the next short hand takes over
const short = n => [...P.SEATS].filter(s => n[s] < 13), nextShort = (n, s) => [1, 2, 3, 4].map(i => Formats.next(s, i)).find(x => n[x] < 13);
function deal(k) {
  const h = full(handsOf(cur)), c = check(h), i = SUIT.indexOf(k[0]), s = fill, mine = h[s][i].includes(k[1]); let m, say = '';
  if (!mine && c.n[s] >= 13) return toast(`${NAME[s]} already has 13 cards. Choose another hand, or tap one of ${NAME[s]}'s cards to take it out.`);
  edit(() => {
    if (mine) remove(h, s, k); else { give(h, s, k); const q = check(h), open = short(q.n); if (q.n[s] === 13 && open.length) { fill = nextShort(q.n, s); if (open.length === 1 && q.left.join('').length === 13 - q.n[fill]) { const t = fill; q.left.forEach((x, j) => h[t][j] += x); say = `${NAME[t]} gets the cards that are left.`; } } }
    m = putHands(h);
  }); if (m || say) toast([say, m].filter(Boolean).join(' '));
}
function keypad(h, c) { // all 52 cards stay in place, so nothing moves under your finger
  return `<h3>Tap cards to fill a hand</h3><div id="seats" role="group" aria-label="Hand to fill">${[...P.SEATS].map(s => `<button data-fill="${s}" aria-pressed="${s === fill}" aria-label="Fill ${NAME[s]}, ${c.n[s]} of 13 cards"><span>${NAME[s]}</span><small>${c.n[s]} of 13</small></button>`).join('')}</div><div id="keys">${[0, 1, 2, 3].map(i => `<div class="ks"><span class="${red(i)}">${SYM[i]}</span><div>${[...P.CARDS].map(x => { const k = SUIT[i] + x, mine = !!h[fill] && h[fill][i].includes(x), free = c.left[i].includes(x), at = mine ? fill : [...P.SEATS].find(s => h[s] && h[s][i].includes(x)); return `<button class="key ${red(i)}" data-key="${k}" aria-pressed="${mine}" ${mine || free ? '' : 'disabled'} aria-label="${k}${at ? ', ' + NAME[at] : ''}">${x}</button>`; }).join('')}</div></div>`).join('')}</div>`;
}
function table() {
  const h = handsOf(cur), c = check(h);
  const pn = rec ? playNow() : null, v = vulOf(val('Vulnerable')), card = (s, k, bad) => `<button class="c ${bad ? 'dup' : ''}${pn ? pn.done.has(k) ? ' gone' : pn.turn === s && pn.can(k) ? ' can' : '' : ''}" ${pn && !(pn.turn === s && pn.can(k)) ? 'disabled' : ''} data-s="${s}" data-k="${k}" aria-pressed="${!!pick && pick.s === s && pick.k === k}" aria-label="${s ? NAME[s] + ' ' : ''}${k}">${k[1]}</button>`;
  const hcp = s => [...(h[s] || []).join('')].reduce((t, x) => t + ({A: 4, K: 3, Q: 2, J: 1}[x] || 0), 0);
  $('table').innerHTML = [...P.SEATS].map(s => `<div class="hand ${s.toLowerCase()}${pn && pn.turn === s ? ' turn' : ''}"><h3><span>${esc(val(NAME[s]).replace(/^\?$/, '') || NAME[s])}</span><span class="${c.n[s] === 13 ? '' : 'bad'}">${c.n[s] === 13 ? hcp(s) + ' pts' : c.n[s] + ' cards'}</span></h3>${[0, 1, 2, 3].map(i => `<div class="suit"><span class="${red(i)}">${SYM[i]}</span>${[...(h[s] ? h[s][i] : '')].map(x => card(s, SUIT[i] + x, c.dup.has(SUIT[i] + x))).join('')}</div>`).join('')}${pick && pick.s !== s ? `<button class="here" data-to="${s}">Move here</button>` : ''}</div>`).join('') + `<div id="mid"><b>${esc(val('Board')) || '–'}</b>Dealer ${esc(val('Dealer')) || '?'}<br>${{None: 'None vul', NS: 'N-S vul', EW: 'E-W vul', All: 'Both vul'}[v] || 'Vul ?'}</div><div class="ddw" id="ddw"></div>`;
  const left = c.left.join('').length, pad = !rec && left > 0 && short(c.n).length > 0, was = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset : {}; $('pad').hidden = !pad; $('pad').innerHTML = pad ? keypad(h, c) : ''; if (pad && (was.key || was.fill)) { const b = $('pad').querySelector(was.key ? `[data-key="${was.key}"]` : `[data-fill="${was.fill}"]`); if (b) b.focus({preventScroll: true}); }
  $('tray').hidden = pad ? !(pick && pick.s) : !left && !(pick && pick.s); $('tray').innerHTML = pad ? '<button class="here" data-to="">Take out of the deal</button>' : `<h3>${left ? `${left} card${left > 1 ? 's' : ''} not dealt` : 'Not dealt'}</h3>${c.left.map((t, i) => t ? `<div class="suit"><span class="${red(i)}">${SYM[i]}</span>${[...t].map(x => card('', SUIT[i] + x)).join('')}</div>` : '').join('')}${pick && pick.s ? '<button class="here" data-to="">Take out of the deal</button>' : ''}`;
  const con = val('Contract'), by = val('Declarer'), res = val('Result'); $('top').innerHTML = `<span><b>Board ${esc(val('Board')) || '–'}</b></span><span>${con && !/^(pass|\?)$/i.test(con) ? `<b>${pretty(con)}</b>${NAME[by] ? ' by ' + NAME[by] : ''}${res ? `, ${esc(res)} tricks` : ''}` : /^pass$/i.test(con) ? 'Passed out' : 'No contract yet'}</span>`;
  playBar(); $('tip').textContent = rec ? 'Tap the card played. Only legal cards are lit.' : pick ? 'Now tap a card in another hand to swap, or choose where to move it.' : pad ? 'To move a card between hands, tap it in the diagram.' : 'Tap a card, then a card in another hand, to swap them.'; $('rest').disabled = $('even').disabled = !left;
  const w = []; if (c.dup.size) w.push([...c.dup].map(k => SYM[SUIT.indexOf(k[0])] + k[1]).join(' ') + (c.dup.size > 1 ? ' appear' : ' appears') + ' twice.'); const bid = auctionOf(), e = bid.calls.length && legal(bid.calls); if (e) w.push(e); if (bid.odd.length) w.push(`Part of the auction wasn't understood: ${bid.odd.slice(0, 4).join(' ')}.`); const p = playFits(h); if (p) w.push(p);
  const std = P.fresh(parseInt(val('Board')) || 0); if (parseInt(val('Board')) && (val('Dealer') !== std.Dealer || v !== std.Vulnerable)) w.push(`Dealer and vulnerability aren't the usual ones for board ${esc(val('Board'))}.`); $('msg').textContent = w.join(' ');
}
const pretty = t => esc(t).replace(/^([1-7])(NT|[SHDC])/i, (m, a, b) => a + (b.length > 1 ? 'NT' : `<span class="${/[HD]/i.test(b) ? 'r' : ''}">${CALLSYM[b.toUpperCase()]}</span>`));

// ---- double dummy ----
const solved = new Map(), waiting = new Map(), jobs = []; let crew = null, run = null;
const dealKey = h => [...P.SEATS].every(s => h[s] && h[s].join('').length === 13) && !check(h).dup.size ? 'N:' + [...P.SEATS].map(s => h[s].join('.')).join(' ') : '';
function solve(key, first) { // one worker on small devices, two elsewhere
  if (solved.has(key)) return Promise.resolve(solved.get(key)); if (waiting.has(key)) return waiting.get(key).p; const w = {}; w.p = new Promise(r => w.r = r); waiting.set(key, w); jobs[first ? 'unshift' : 'push'](key);
  if (!crew) crew = Array.from({length: navigator.hardwareConcurrency >= 6 ? 2 : 1}, () => { const k = new Worker('dd-worker.js'); k.onmessage = ({data: d}) => { k.busy = false; done(d.deal, d.table); }; k.onerror = () => { k.dead = true; for (const q of [k.key, ...jobs.splice(0)].filter(Boolean)) done(q, null); }; return k; }); feed(); return w.p;
}
function feed() { for (const k of crew) if (!k.busy && !k.dead && jobs.length) { k.busy = true; k.key = jobs.shift(); k.postMessage({deal: k.key}); } if (crew.every(k => k.dead)) for (const q of jobs.splice(0)) done(q, null); }
function done(key, t) { if (t) solved.set(key, t); const w = waiting.get(key); waiting.delete(key); if (w) w.r(t); feed(); }
function grid(t, k) { const con = /^([1-7])(NT|[SHDC])/i.exec(P.get(doc, k, 'Contract')), by = P.get(doc, k, 'Declarer'), cs = con ? ['S', 'H', 'D', 'C', 'NT'].indexOf(con[2].toUpperCase()) : -1; return `<table class="dd"><thead><tr><th></th>${[3, 2, 1, 0, 4].map(i => `<th class="${red(i)}">${i < 4 ? SYM[i] : 'NT'}</th>`).join('')}</tr></thead><tbody>${[...'NSEW'].map(s => `<tr><th>${s}</th>${[3, 2, 1, 0, 4].map(i => `<td class="${i === cs && s === by ? 'con' : ''}">${t ? t[i][P.SEATS.indexOf(s)] : '·'}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
const known = k => solved.get(dealKey(handsOf(k))) || P.getDD(doc.games[k]);
function analysis() { // fills in by itself for the board on screen
  const key = dealKey(handsOf(cur)), put = (t, m) => { const x = key ? `<h3>${m || 'Double dummy tricks'}</h3>${grid(t, cur)}` : ''; $('dd2').innerHTML = x; const w = $('ddw'); if (w) w.innerHTML = x; }, t = key && solved.get(key); put(t, t || !key ? '' : 'Working it out…'); if (t || !key) return;
  solve(key, true).then(r => { if (view === 'board' && dealKey(handsOf(cur)) === key) put(r, r ? '' : 'Couldn\'t work it out'); });
}
async function all() {
  if (run) { run.stop = true; return; } const me = run = {}, keys = [...new Set(doc.games.map((x, k) => dealKey(handsOf(k))).filter(Boolean))]; let n = 0; const skip = doc.games.filter((x, k) => !dealKey(handsOf(k))).length; if (!keys.length) { run = null; return toast('No complete deals to work out.'); }
  const say = () => document.querySelectorAll('.ddall').forEach(b => b.textContent = `Stop (${n} of ${keys.length})`); say(); let bad = 0;
  const halt = new Promise(r => me.timer = setInterval(() => { if (me.stop) r('stop'); }, 100)), work = Promise.all(keys.map(k => solve(k).then(t => {
    n++; if (!t) bad++; if (me.stop) return; say(); if (view === 'rec' && t) doc.games.forEach((x, i) => { if (dealKey(handsOf(i)) === k) { const c = $('rec').querySelector(`[data-i="${i}"] .k`); if (c) c.innerHTML = grid(t, i); } });
  }))), how = await Promise.race([work, halt]); clearInterval(me.timer); run = null; document.querySelectorAll('.ddall').forEach(b => b.textContent = 'Double dummy all boards');
  if (how === 'stop') { for (const k of jobs.splice(0)) { const w = waiting.get(k); waiting.delete(k); if (w) w.r(null); } draw(); return toast('Stopped. Nothing was added to the file.'); }
  edit(() => doc.games.forEach((x, k) => { const t = solved.get(dealKey(handsOf(k))); if (t) P.setDD(doc, x, t); }), [`Results added to ${doc.games.length - skip - bad} board${doc.games.length - skip - bad === 1 ? '' : 's'}.`, skip ? `${skip} skipped with missing or repeated cards.` : '', bad ? `${bad} couldn't be worked out.` : ''].filter(Boolean).join(' '));
}
document.querySelectorAll('.ddall').forEach(b => b.onclick = all);

// ---- auction ----
const auctionOf = () => { const a = P.auction(g()); return {calls: a.calls.map(c => c.c), tails: a.calls.map(c => c.tail.length + /[!=$]/.test(c.raw)), odd: a.odd}; }, rank = c => +c[0] * 5 + 'CDHSN'.indexOf(c[1]);
function state(calls) { let hi = 0, who = -1, x = 0, p = 0, bid = false; calls.forEach((c, i) => { if (c === 'P') p++; else { p = 0; if (c === 'X') x = 1; else if (c === 'XX') x = 2; else { hi = rank(c); who = i; x = 0; bid = true; } } }); const n = calls.length, them = bid && (n - who) % 2 === 1; return {hi, over: bid ? p >= 3 : p >= 4, dbl: them && !x && bid, rdbl: bid && !them && x === 1}; }
function legal(calls) { for (let i = 0; i < calls.length; i++) { const s = state(calls.slice(0, i)), c = calls[i]; if (s.over || (c === 'X' && !s.dbl) || (c === 'XX' && !s.rdbl) || (/^\d/.test(c) && rank(c) <= s.hi)) return `Call ${i + 1} in the auction isn't legal.`; } return ''; }
function setCalls(calls) {
  const d = val('Dealer') || 'N'; if (!val('Dealer')) P.set(doc, g(), 'Dealer', d); P.setCalls(doc, g(), calls); if (!state(calls).over || legal(calls)) return;
  const c = Formats.contract({calls, dealer: d}); P.set(doc, g(), 'Contract', c ? c.level + (c.strain === 'N' ? 'NT' : c.strain) + c.dbl : 'Pass'); P.set(doc, g(), 'Declarer', c ? c.by : ''); const t = P.tag(g(), 'Play'); if (t && c && !/\S/.test(t.after)) P.set(doc, g(), 'Play', Formats.next(c.by));
}
function bidding() {
  const a = auctionOf(), d = val('Dealer') || 'N', v = vulOf(val('Vulnerable')), cols = ['W', 'N', 'E', 'S'], s = state(a.calls), show = c => c === 'P' ? 'Pass' : c[0] === 'X' ? c : c[0] + `<span class="${/[HD]/.test(c[1]) ? 'r' : ''}" style="display:inline">${CALLSYM[c[1]]}</span>`;
  $('calls').innerHTML = cols.map(x => `<span class="h ${v === 'All' || (v !== 'None' && v.includes(x)) ? 'v' : ''}">${NAME[x]}</span>`).join('') + '<span></span>'.repeat(Math.max(0, cols.indexOf(d))) + a.calls.map((c, i) => `<button data-i="${i}" class="${c === 'P' ? 'p' : c === 'X' ? 'x' : c === 'XX' ? 'xx' : ''}" aria-label="Go back to call ${i + 1}">${show(c)}${a.tails[i] ? '<i>*</i>' : ''}</button>`).join('') + (s.over ? '' : '<span>?</span>');
  let b = ''; for (let l = 1; l < 8; l++) for (const x of 'NSHDC') b += `<button data-c="${l}${x}" ${s.over || rank(l + x) <= s.hi ? 'disabled' : ''}>${show(l + x)}</button>`;
  $('box').innerHTML = s.over ? '<button class="back wide" data-c="-">Change the last calls</button>' : b + `<div class="wide"><button class="pass" data-c="P" ${s.over ? 'disabled' : ''}>Pass</button><button class="dbl" data-c="X" ${s.dbl && !s.over ? '' : 'disabled'}>X</button><button class="rdbl" data-c="XX" ${s.rdbl && !s.over ? '' : 'disabled'}>XX</button><button class="back" data-c="-" ${a.calls.length ? '' : 'disabled'} aria-label="Remove the last call">⌫</button></div>`;
}
$('box').onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = b.dataset.c, a = auctionOf().calls; edit(() => setCalls(c === '-' ? a.slice(0, -1) : [...a, c])); };
$('calls').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i, a = auctionOf().calls; edit(() => setCalls(a.slice(0, i)), `Auction cut back to call ${i + 1}. Use Undo to bring it back.`); };

// ---- recording card play on the diagram ----
let rec = null; // {k: board} while recording
function playNow() { const t = X.tricks(doc, cur), done = new Set(t.tricks.flat().map(p => p.c)), h = handsOf(cur), held = t.turn && h[t.turn] ? h[t.turn].map(x => [...x]) : []; const i = SUIT.indexOf(t.lead), left = i < 0 ? [] : held[i].filter(c => !done.has(t.lead + c)); return {...t, done, can: k => !!t.turn && !done.has(k) && held[SUIT.indexOf(k[0])].includes(k[1]) && (!t.lead || !left.length || k[0] === t.lead)}; }
function startPlay() { if (!X.declarer(doc, cur) || !X.trumps(doc, cur)) return toast('Set the contract and declarer first, or finish the auction.'); if (!dealKey(handsOf(cur))) return toast('Every hand needs 13 different cards first.'); if (playFits(handsOf(cur))) return toast('The recorded play doesn\'t fit these hands. Remove it first, then record it again.'); rec = {}; pick = null; draw(); scrollTo({top: $('view').getBoundingClientRect().top + scrollY - 70}); }
function lay(k) { const t = X.tricks(doc, cur), list = t.tricks.map(x => [...x]); if (!list.length || list[list.length - 1].length === 4) list.push([]); list[list.length - 1].push({s: t.turn, c: k}); edit(() => { X.setTricks(doc, cur, t.first, list); const n = X.tricks(doc, cur); if (n.won + n.lost === 13) P.set(doc, g(), 'Result', String(n.won)); }); }
function back() { const t = X.tricks(doc, cur), list = t.tricks.map(x => [...x]); if (!list.length) return; list[list.length - 1].pop(); if (!list[list.length - 1].length) list.pop(); edit(() => X.setTricks(doc, cur, t.first, list)); }
function playBar() {
  const b = $('pbar'); b.hidden = !rec; if (!rec) return; const t = playNow(), last = t.tricks[t.tricks.length - 1]; b.innerHTML = `<div>${t.turn ? `Trick ${t.won + t.lost + 1}: ${NAME[t.turn]} to ${t.lead ? 'play' : 'lead'}` : 'All 13 tricks recorded'}. Declarer ${t.won}, defence ${t.lost}.</div>${last ? `<div style="font-weight:400">${last.map(p => `${NAME[p.s]} ${SYM[SUIT.indexOf(p.c[0])]}${p.c[1]}`).join(', ')}</div>` : ''}<div class="row"><button id="pback" ${last ? '' : 'disabled'}>Take back a card</button><button id="pdone" class="main">Done</button></div>`;
  $('pback').onclick = back; $('pdone').onclick = () => { rec = null; draw(); };
}

// ---- play, notes, tags ----
function playFits(h) { const p = P.play(g()); if (!p || !p.rows.length || !NAME[p.leader]) return ''; for (const r of p.rows) for (let i = 0; i < r.length; i++) { const s = Formats.next(p.leader, i), k = r[i]; if (k !== '-' && h[s] && !h[s][SUIT.indexOf(k[0])].includes(k[1])) return `The recorded card play no longer fits the hands (${NAME[s]} doesn't hold ${SYM[SUIT.indexOf(k[0])]}${k[1]}).`; } return ''; }
function side() {
  for (const n of ['Board', 'Result', 'Dealer', 'Contract', 'Declarer']) $('t-' + n).value = val(n); $('t-Vulnerable').value = vulOf(val('Vulnerable')); const h = handsOf(cur); for (const s of P.SEATS) $('h-' + s).value = h[s] ? h[s].join('.') : '';
  const cs = P.comments(g()); $('notes').innerHTML = cs.map((c, i) => `<label>${c.k < 0 ? 'Above the board' : 'After ' + esc(c.after)}<textarea id="n-${i}" data-i="${i}" rows="${Math.min(10, Math.max(3, Math.ceil(c.text.length / 46)))}">${esc(c.text)}</textarea></label>`).join('') || '<p class="note">No notes on this board.</p>';
  const p = P.play(g()); if (p) $('play').innerHTML = (p.rows.length ? `<table id="pt"><thead><tr>${[0, 1, 2, 3].map(i => `<th>${NAME[Formats.next(p.leader || 'N', i)] || ''}</th>`).join('')}</tr></thead><tbody>${p.rows.map(r => `<tr>${[0, 1, 2, 3].map(i => `<td>${r[i] && r[i] !== '-' ? `<span class="${/[HD]/.test(r[i][0]) ? 'r' : ''}">${SYM[SUIT.indexOf(r[i][0])]}</span>${r[i][1]}` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="note">No cards recorded.</p>') + '<div class="row"><button id="noplay">Remove card play</button></div>'; else $('play').innerHTML = '<p class="note">No card play on this board.</p>'; $('play').insertAdjacentHTML('beforeend', `<button id="goplay" style="margin-top:8px">${p && p.rows.length ? 'Change or add to the play' : 'Record the play'}</button>`);
  $('tags').innerHTML = g().tags.map((t, i) => `<label>${esc(t.name)}<input id="x-${i}" data-i="${i}" value="${esc(t.value)}"></label>`).join('');
}
$('notes').onchange = e => { const c = P.comments(g())[e.target.dataset.i]; edit(() => P.setComment(doc, g(), c, e.target.value), e.target.value.trim() ? '' : 'Note removed'); };
$('addnote').onclick = () => { edit(() => P.addComment(doc, g(), 'New note')); const a = [...$('notes').querySelectorAll('textarea')], t = a.reverse().find(x => x.value === 'New note'); if (t) { t.focus(); t.select(); } };
$('tags').onchange = e => { const t = g().tags[e.target.dataset.i]; edit(() => P.set(doc, g(), t.name, e.target.value)); };
$('play').onclick = e => { if (e.target.id === 'goplay') startPlay(); if (e.target.id === 'noplay') { rec = null; edit(() => P.drop(g(), 'Play'), 'Card play removed'); } };
for (const n of ['Board', 'Result', 'Dealer', 'Vulnerable', 'Contract', 'Declarer']) $('t-' + n).onchange = e => edit(() => {
  let v = e.target.value.trim(); if (n === 'Contract') { v = v.toUpperCase().replace(/\s/g, '').replace(/^([1-7])N(?!T)/, '$1NT').replace(/♠/, 'S').replace(/♥/, 'H').replace(/♦/, 'D').replace(/♣/, 'C'); if (v === 'PASS' || v === 'P') v = 'Pass'; } P.set(doc, g(), n, v); if (n === 'Dealer' && P.tag(g(), 'Auction')) { P.set(doc, g(), 'Auction', v); const a = auctionOf().calls; if (a.length) setCalls(a); }
});
for (const s of P.SEATS) $('h-' + s).onchange = e => { const h = handsOf(cur), x = e.target.value.trim(); h[s] = x ? P.hands('N:' + x.replace(/\s/g, '').replace(/^([^.]*)$/, '$1...')).N : null; let m; edit(() => { m = putHands(h); aim(); }); if (m) toast(m); };

// ---- hand records: every board at once ----
let view = 'board'; try { view = localStorage.getItem('pbn-view') || view; } catch (e) {}
function records() {
  $('rec').innerHTML = doc.games.map((x, k) => {
    const h = handsOf(k), q = check(h), at = n => P.get(doc, k, n), con = at('Contract'), by = at('Declarer'), res = at('Result'), pts = s => h[s] ? [...h[s].join('')].reduce((t, c) => t + ({A: 4, K: 3, Q: 2, J: 1}[c] || 0), 0) : '', wrong = q.dup.size || [...P.SEATS].some(s => q.n[s] !== 13);
    return `<button class="rb" data-i="${k}" aria-current="${k === cur}" aria-label="Open board ${esc(at('Board')) || k + 1}"><span class="i"><b>${esc(at('Board')) || k + 1}</b>${NAME[at('Dealer')] ? 'Dlr ' + NAME[at('Dealer')] : ''}<br>${{None: 'None vul', NS: 'N-S vul', EW: 'E-W vul', All: 'Both vul'}[vulOf(at('Vulnerable'))] || ''}</span>${[...P.SEATS].map(s => `<span class="${s.toLowerCase()}">${[0, 1, 2, 3].map(i => `<span class="${red(i)}">${SYM[i]}</span> ${h[s] && h[s][i] || '–'}`).join('<br>')}</span>`).join('')}<span class="p"><span></span><span>${pts('N')}</span><span></span><span>${pts('W')}</span><span></span><span>${pts('E')}</span><span></span><span>${pts('S')}</span><span></span></span><span class="t">${wrong ? '<span class="bad">Check cards</span><br>' : ''}${/^pass$/i.test(con) ? 'Passed out' : con && con !== '?' ? `<b>${pretty(con)}${by ? ' ' + esc(by) : ''}</b>${res ? '<br>' + esc(res) + ' tricks' : ''}` : ''}</span><span class="k">${!wrong && known(k) ? grid(known(k), k) : ''}</span></button>`;
  }).join('');
}
function show(v) { view = v; rec = null; try { localStorage.setItem('pbn-view', v); } catch (e) {} pick = null; draw(); if (v === 'rec') { const b = $('rec').children[cur]; if (b && cur > 2) b.scrollIntoView({block: 'center'}); else scrollTo(0, 0); } else scrollTo(0, 0); }
$('v-board').onclick = () => show('board'); $('v-rec').onclick = () => show('rec'); $('rec').onclick = e => { const b = e.target.closest('.rb'); if (b) { cur = +b.dataset.i; aim(); show('board'); } };

// ---- boards and files ----
function label(k) { const c = P.get(doc, k, 'Contract'), by = P.get(doc, k, 'Declarer'), h = handsOf(k), q = check(h); return {n: P.get(doc, k, 'Board') || k + 1, t: (c && c !== '?' ? c + (by ? ' ' + by : '') : '') + (q.dup.size || P.SEATS.split('').some(s => q.n[s] !== 13) ? ' ⚠' : '')}; }
function draw() {
  if (rec && !X.declarer(doc, cur)) rec = null;
  const recs = view === 'rec'; $('rec').hidden = $('recbar').hidden = !recs; $('nav').hidden = $('view').hidden = $('side').hidden = recs; $('v-board').setAttribute('aria-pressed', !recs); $('v-rec').setAttribute('aria-pressed', recs); if (recs) records();
  const l = doc.games.map((x, i) => label(i)); $('name').textContent = `${file}: ${l.length} board${l.length === 1 ? '' : 's'}. Saved on this device as you work; use Save PBN to get the file.`;
  $('pick').innerHTML = l.map((x, i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>Board ${esc(x.n)}${x.t ? ' · ' + esc(x.t) : ''} (${i + 1} of ${l.length})</option>`).join(''); const top = $('list').scrollTop; $('list').innerHTML = l.map((x, i) => `<button data-i="${i}" aria-pressed="${i === cur}"><span>${esc(x.n)}</span><small>${esc(x.t)}</small></button>`).join(''); $('list').scrollTop = top;
  $('undo').disabled = !past.length; $('redo').disabled = !ahead.length; $('prev').disabled = $('up').disabled = cur < 1; $('next').disabled = $('down').disabled = cur >= l.length - 1; $('del').disabled = l.length < 2; table(); bidding(); side(); analysis(); keep();
}
function open(text, name, e) { const lin = !/\[\s*\w+\s+"/.test(text) && /md\|/i.test(text), d = lin ? X.fromLIN(text) : P.parse(text); if (lin) { name = name.replace(/\.[^.]*$/, '') + '.pbn'; e = 'utf-8'; } if (!d.games.length) return toast('No boards found. Is it a PBN or LIN file?'); doc = d; cur = 0; file = name; enc = e; past = []; ahead = []; pick = rec = null; aim(); draw(); toast(`${d.games.length} board${d.games.length === 1 ? '' : 's'} opened`); }
async function load(f) { if (!f) return; const r = P.decode(new Uint8Array(await f.arrayBuffer())); open(r.text, f.name, r.enc); }
const aim = () => { fill = short(check(handsOf(cur)).n)[0] || 'N'; };
const go = i => { cur = i; pick = rec = null; aim(); draw(); const b = $('list').children[i]; if (b) b.scrollIntoView({block: 'nearest'}); };
$('pad').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.fill) { fill = b.dataset.fill; pick = null; table(); } else if (pick && pick.s && !(handsOf(cur)[fill] || []).some((t, i) => SUIT[i] === b.dataset.key[0] && t.includes(b.dataset.key[1]))) tap('', b.dataset.key); else deal(b.dataset.key); };
$('table').onclick = $('tray').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('here')) move(b.dataset.to); else if (rec) lay(b.dataset.k); else tap(b.dataset.s, b.dataset.k); };
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; load(f); };
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); }); addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); load(e.dataTransfer.files[0]); });
$('undo').onclick = () => { ahead.push(snap()); restore(past.pop()); }; $('redo').onclick = () => { past.push(snap()); restore(ahead.pop()); };
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey && past.length) { e.preventDefault(); $('undo').click(); } else if ((k === 'y' || (k === 'z' && e.shiftKey)) && ahead.length) { e.preventDefault(); $('redo').click(); } });
$('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur + 1); $('pick').onchange = e => go(+e.target.value); $('list').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
const copy = x => P.parse(P.textOf(x).replace(/\s*$/, doc.eol + doc.eol)).games[0], numbers = () => doc.games.map((x, i) => parseInt(P.get(doc, i, 'Board')) || 0), swap = d => edit(() => { P.settle(doc); const a = doc.games; [a[cur], a[cur + d]] = [a[cur + d], a[cur]]; cur += d; aim(); });
$('add').onclick = () => edit(() => { P.settle(doc); doc.games.splice(++cur, 0, P.newGame(doc, Math.max(...numbers(), 0) + 1)); fill = 'N'; }); $('dupe').onclick = () => edit(() => { P.settle(doc); const c = copy(g()); P.set(doc, c, 'Board', String(Math.max(...numbers()) + 1)); doc.games.splice(++cur, 0, c); aim(); }, 'Copied. The copy has the next free board number.');
$('up').onclick = () => swap(-1); $('down').onclick = () => swap(1); $('del').onclick = () => { const n = val('Board'); edit(() => { P.settle(doc); doc.games.splice(cur, 1); cur = Math.min(cur, doc.games.length - 1); aim(); }, `Board ${n} deleted. Use Undo to bring it back.`); };
$('num').onclick = () => edit(() => doc.games.forEach((x, i) => P.set(doc, x, 'Board', String(i + 1))), 'Boards numbered from 1. Dealer and vulnerability were left alone.');
$('std').onclick = () => { const n = parseInt(val('Board')); if (!n) return toast('Give the board a number first.'); edit(() => { const f = P.fresh(n); P.set(doc, g(), 'Vulnerable', f.Vulnerable); P.set(doc, g(), 'Dealer', f.Dealer); if (P.tag(g(), 'Auction')) { P.set(doc, g(), 'Auction', f.Dealer); const a = auctionOf().calls; if (a.length) setCalls(a); } }); };
$('clear').onclick = () => { let m; edit(() => { m = putHands(full({})); fill = 'N'; }, 'Hands cleared'); if (m) toast(m); };
// Autofill: share the undealt cards among the unfinished hands. Cards already placed never move.
// Balanced means each suit splits as evenly as it can between those hands, such as 3-2 or 4-3; which cards go where is still random.
function autofill(even) {
  const h = full(handsOf(cur)), c = check(h), rnd = n => Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * n), mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const open = [...P.SEATS].filter(s => c.n[s] < 13), deck = c.left.flatMap((t, i) => [...t].map(x => SUIT[i] + x)); let best = null, low = Infinity;
  for (let go = 0; go < (even ? 25 : 1); go++) {
    const x = full(h), d = mix([...deck]); for (const s of open) for (let n = c.n[s]; n < 13 && d.length; n++) give(x, s, d.pop());
    const len = s => x[s].map(y => y.length); let better = even; while (better) { better = false; for (const s of mix([...open])) for (const t of open) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { // swap a card of suit i in s for one of suit j in t while that evens things out
      if (s === t || i === j) continue; const a = len(s), b = len(t); if (a[i] - b[i] + b[j] - a[j] <= 2) continue; const own = (q, k) => [...x[q][k]].filter(y => !h[q][k].includes(y)), p = own(s, i), q = own(t, j); if (!p.length || !q.length) continue;
      const u = SUIT[i] + p[rnd(p.length)], v = SUIT[j] + q[rnd(q.length)]; remove(x, s, u); give(x, t, u); remove(x, t, v); give(x, s, v); better = true; } }
    const sum = open.reduce((n, s) => n + len(s).reduce((m, y) => m + y * y, 0), 0); if (sum < low) { low = sum; best = x; }
  }
  let m; edit(() => m = putHands(best)); if (m) toast(m);
}
$('rest').onclick = () => autofill(false); $('even').onclick = () => autofill(true);
$('new').onclick = () => { const was = snap(), f = file; past.push(was); doc = P.parse('% PBN 2.1\n\n'); doc.games.push(P.newGame(doc, 1)); cur = 0; fill = 'N'; file = 'New boards.pbn'; enc = 'utf-8'; ahead = []; draw(); toast(`Started a new file. Undo brings back ${f}.`); };
function down(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
$('save').onclick = () => { if (document.activeElement) document.activeElement.blur(); down(new Blob([P.encode(P.write(doc), enc)], {type: 'application/x-pbn'}), file.replace(/(\.pbn|\.txt)?$/i, '.pbn')); };

$('savelin').onclick = () => { if (document.activeElement) document.activeElement.blur(); const r = X.toLIN(doc); if (!r.boards) return toast('There are no hands to save.'); down(new Blob([r.text], {type: 'text/plain'}), file.replace(/(\.pbn|\.txt)?$/i, '.lin')); toast(`${r.boards} board${r.boards === 1 ? '' : 's'} saved as LIN.${r.notes ? ' Notes aren\'t included, so keep the PBN too.' : ''}`); };
$('print').onclick = () => print();

// ---- dialogs ----
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close()); document.querySelectorAll('dialog').forEach(d => d.onclick = e => { if (e.target === d) d.close(); });
let style, shot; const SCALE = 4;
function board(k) { const at = n => P.get(doc, k, n), t = X.tricks(doc, k), b = {...Formats.blank(), board: at('Board'), dealer: NAME[at('Dealer')] ? at('Dealer') : '', vul: vulOf(at('Vulnerable')).replace('All', 'Both'), hands: handsOf(k), calls: P.auction(doc.games[k]).calls.map(c => c.c), lead: t.tricks.length ? t.tricks[0][0].c : ''}, m = /^([1-7])(NT?|[SHDC])(X{0,2})$/i.exec(at('Contract')), by = X.declarer(doc, k); if (m && by) b.contract = {level: m[1], strain: m[2][0].toUpperCase(), dbl: m[3].toUpperCase(), by}; return b; }
function paint() { const r = Draw.render(board(cur), style, SCALE); shot = r.canvas; shot.style.width = r.w + 'px'; $('stage').className = style.paper === 'light' ? 'dark' : style.paper === 'clear' ? 'clear' : ''; $('stage').replaceChildren(shot); }
$('pic').onclick = () => { const h = handsOf(cur); if (![...P.SEATS].some(s => h[s] && h[s].join(''))) return toast('This board has no cards yet.'); style = Draw.loadStyle(); for (const k in Draw.OPTS) { const e = $('o-' + k); if (e) e.type === 'checkbox' ? e.checked = style[k] : e.value = style[k]; } $('psall').textContent = `Save a picture of all ${doc.games.length} boards`; $('psall').hidden = doc.games.length < 2; paint(); $('picd').showModal(); Promise.all(['400 16px Carlito', '700 16px Carlito'].map(f => document.fonts.load(f))).then(paint, () => {}); };
for (const k in Draw.OPTS) { const e = $('o-' + k); if (e) e.onchange = () => { style[k] = e.type === 'checkbox' ? e.checked : k === 'size' ? +e.value : e.value; Draw.saveStyle(style); paint(); }; }
const pname = k => `Board ${String(P.get(doc, k, 'Board') || k + 1).replace(/[^\w -]/g, '')}.png`;
$('pcopy').onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({'image/png': Draw.png(shot, SCALE)})]); toast('Picture copied'); } catch (e) { toast('This browser can\'t copy pictures. Use Save picture.'); } };
$('psave').onclick = async () => down(await Draw.png(shot, SCALE), pname(cur));
$('psall').onclick = async () => { let n = 0; for (let k = 0; k < doc.games.length; k++) { const b = board(k); if (!Object.values(b.hands).some(Boolean)) continue; down(await Draw.png(Draw.render(b, style, SCALE).canvas, SCALE), pname(k)); n++; await new Promise(r => setTimeout(r, 250)); } toast(`${n} pictures saved`); };

document.querySelectorAll('.turnb').forEach(b => b.onclick = () => { const no = doc.games.filter((x, k) => !X.declarer(doc, k)).length; $('q-skip').textContent = no ? `${no} board${no > 1 ? 's have' : ' has'} no declarer yet, so ${no > 1 ? 'they' : 'it'} won't be turned.` : ''; $('q-south').disabled = !X.declarer(doc, cur); $('q-all').disabled = $('q-even').disabled = no === doc.games.length; $('q-one').parentElement.previousElementSibling.textContent = view === 'rec' ? `Board ${val('Board') || cur + 1}` : 'This board'; $('turnd').showModal(); });
function turnTo(list, msg) { // list of [board index, quarter turns]
  const now = g(); let n = 0; const match = $('num-match').checked, had = doc.games.some(x => x.tags.some(t => P.SOLVED.test(t.name) && t.name !== 'OptimumResultTable') && !P.getDD(x)); rec = null;
  edit(() => { if (X.inherits(doc)) P.settle(doc); for (const [k, q] of list) if (q % 4) { X.turn(doc, k, q, $('q-notes').checked); n++; } if (match) { X.renumber(doc); cur = doc.games.indexOf(now); } }); $('turnd').close(); document.body.append($('toast')); toast(msg(n) + (match ? ' Boards renumbered.' : '') + (had && n ? ' Old double-dummy tags were removed; run it again if you need them.' : ''));
}
const quarter = (from, to) => (P.SEATS.indexOf(to) - P.SEATS.indexOf(from) + 4) % 4, some = n => `${n} board${n === 1 ? '' : 's'} turned.`;
$('q-one').onclick = () => turnTo([[cur, 1]], some); $('q-south').onclick = () => turnTo([[cur, quarter(X.declarer(doc, cur), 'S')]], n => n ? 'South now declares.' : 'South already declares this board.');
$('q-all').onclick = () => turnTo(doc.games.map((x, k) => [k, X.declarer(doc, k)]).filter(x => x[1]).map(([k, d]) => [k, quarter(d, 'S')]), n => n ? some(n) + ' South now declares.' : 'South already declares every board.');
$('q-even').onclick = () => { const l = doc.games.map((x, k) => [k, X.declarer(doc, k)]).filter(x => x[1]), to = X.shares(l.length); turnTo(l.map(([k, d], i) => [k, quarter(d, to[i])]), n => `Declarers spread evenly. ${some(n)}`); };

const EXAMPLE = '% PBN 2.1\n\n[Event "Example"]\n[Board "3"]\n[Dealer "S"]\n[Vulnerable "EW"]\n[Deal "N:6.KQJT4.Q9.K9852 A95.A32.AJ84.QJ6 K43.97.6532.AT74 QJT872.865.KT7.3"]\n[Declarer "E"]\n[Contract "4S"]\n[Result "9"]\n[Auction "S"]\nPass Pass 1H 1NT\nPass 2H Pass 2S\nPass 3S Pass 4S\nPass Pass Pass\n{This is an example. Open your own file, or change anything here to try the editor.}\n[Play "S"]\nH9 H6 HT HA\nD2 DK D9 D4\n\n[Event "Example"]\n[Board "4"]\n[Dealer "W"]\n[Vulnerable "All"]\n[Deal "N:AKQ2.K75.A84.J63 ... ... ..."]\n[Declarer ""]\n[Contract ""]\n[Result ""]\n{A part-finished board: tap cards to fill in the other hands, or use Random autofill or Balanced autofill.}\n\n';
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.text) { doc = P.parse(d.text); cur = Math.min(d.cur || 0, doc.games.length - 1); file = d.file; enc = d.enc; } } catch (e) {} if (!doc || !doc.games.length) { doc = P.parse(EXAMPLE); cur = 0; file = 'Example.pbn'; } aim(); draw();
}
