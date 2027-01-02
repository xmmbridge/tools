// The movement planner for anyone hosting a game. The movements come from /shared/movement.js; this file only asks, explains and prints.
{
const $ = i => document.getElementById(i), M = Movement, KEY = 'movements-1', el = (t, c, ...x) => { const e = document.createElement(t); if (c) e.className = c; e.append(...x.filter(y => y !== null && y !== undefined && y !== '')); return e; };
const SIZES = { pairs: [4, 5, 6, 7, 8], teams: [2, 3, 4] }, MOVE = 3, MAX = 16, SEAT = { NS: 'N-S', EW: 'E-W' };
const fresh = { type: 'pairs', n: 6, copies: 'one', kind: 'everyone', rounds: 0, boards: 0, time: 180, per: 8, names: {} }; // rounds and boards: 0 means the best fit
let S = { ...fresh }, view = 'plan', P = null; try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { }
{ const q = new URLSearchParams(location.hash.slice(1)); if (q.has('type') && q.toString() !== S.hash) { // someone else's link: their plan, without my names
  for (const k of ['type', 'copies', 'kind']) S[k] = q.get(k); for (const k of ['n', 'rounds', 'boards', 'time', 'per']) S[k] = parseInt(q.get(k), 10) || 0; S.names = {}; } }

// ---- choices ----
const seg = (id, list, now, then) => $(id).replaceChildren(...list.map(([v, t, more]) => { const i = el('input'); i.type = 'radio'; i.name = id; i.value = v; i.checked = String(v) === String(now); i.onchange = () => then(v); return el('label', '', i, more === undefined ? el('span', '', String(t)) : el('span', '', el('b', '', t), more)); }));
const pick = (id, list, now, then) => { $(id).replaceChildren(...list.map(([v, t]) => { const o = el('option', '', String(t)); o.value = v; return o; })); $(id).value = now; $(id).disabled = list.length < 2; $(id).onchange = () => then(+$(id).value); };
const clock = m => { const h = Math.floor(m / 60), r = m % 60; return [h && `${h} h`, r && `${r} min`].filter(Boolean).join(' '); }, many = (n, x) => `${n} ${x}${n === 1 ? '' : 's'}`;
const set = (k, v, ...reset) => { S[k] = v; for (const r of reset) S[r] = 0; draw(); document.querySelector(`input[name="${k}"]:checked`)?.focus(); };
const KIND = { everyone: ['Everyone meets everyone', 'Every pair plays every other pair once.'], mitchell: ['Shorter: N-S stay, E-W move', 'Fewer, longer rounds. Each side only meets the other side, so N-S and E-W have separate winners.'], teams: { 2: ['Team match', 'At half-time, team 2’s pairs change places.'], 3: ['Three-way match', 'Each team plays both others at the same time. Compare scores after the last round.'], 4: ['Everyone meets everyone', 'Each round is a match against a new team.'] } };

function make() {
  if (!SIZES[S.type]) S.type = 'pairs'; if (!SIZES[S.type].includes(S.n)) S.n = S.type === 'pairs' ? 6 : 2; if (!['one', 'each'].includes(S.copies) || S.type === 'teams' && S.n === 3) S.copies = 'one'; if (!(S.time >= 60 && S.time <= 360)) S.time = 180; if (!(S.per >= 5 && S.per <= 12)) S.per = 8;
  const all = M.options({ type: S.type, entries: S.n, copies: S.copies, minutes: S.time, perBoard: S.per, move: MOVE }), kinds = [...new Set(all.map(o => o.kind))]; if (!kinds.includes(S.kind)) { S.kind = kinds[0]; S.rounds = S.boards = 0; }
  const mine = all.filter(o => o.kind === S.kind), o = mine.find(x => x.rounds === S.rounds) || mine[0], can = b => { try { return M.plan({ type: S.type, entries: S.n, kind: S.kind, copies: S.copies, rounds: o.rounds, boards: b }); } catch { return null; } }; if (!mine.some(x => x.rounds === S.rounds)) S.rounds = 0;
  const sizes = Array.from({ length: MAX }, (_, i) => i + 1).filter(can); if (!sizes.includes(S.boards)) S.boards = 0; return { kinds, mine, o, sizes, p: can(S.boards || o.boards) };
}

// ---- words ----
const range = b => { const s = []; for (const x of b) { const l = s.at(-1); if (l && x === l[1] + 1) l[1] = x; else s.push([x, x]); } return s.map(([a, z]) => a === z ? `${a}` : `${a}–${z}`).join(', then '); }, join = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : `${a[0]}`;
const all = g => range([...g.boards].sort((a, b) => a - b)), tag = p => M.label(P, p), name = p => (S.names[`${P.type}${p}`] || '').trim(), full = p => name(p) ? `${tag(p)}: ${name(p)}` : tag(p), no = p => P.type === 'teams' ? tag(p).slice(5) : String(p), tables = t => `Table${t.length > 1 ? 's' : ''} ${join(t)}`;
const boardsOf = g => [el('span', 'nw', all(g)), g.sharing.length ? el('span', 'sub', `Play ${range(g.boards)}. Share with ${tables(g.sharing)}.`) : ''];
const next = (pair, r) => { const g = M.guide(P, pair), a = g[r - 1], b = g[r]; return !b ? '' : b.out ? 'sit out' : b.table === a.table ? b.seat === a.seat ? 'stay' : `stay, switch to ${SEAT[b.seat]}` : `Table ${b.table}, ${SEAT[b.seat]}`; };
function boardsNext(g, r) { // only when there's one set for the room, and after the last table has finished with it
  if (P.copies === 'each') return ''; const later = P.rounds.slice(r).find(x => x.games.some(y => y.set === g.set)); if (!later) return 'finished'; const to = later.games.filter(y => y.set === g.set).map(y => y.table); return later.round === r + 1 ? to.length > 1 ? `share between ${tables(to)}` : to[0] === g.table ? 'stay here' : `Table ${to[0]}` : `put aside until round ${later.round}`;
}

// ---- sheets, the same ones on screen and on paper ----
const table = (head, rows) => el('table', '', el('thead', '', el('tr', '', ...head.map(h => el('th', '', h)))), el('tbody', '', ...rows)), tr = (...c) => el('tr', '', ...c.map(x => x instanceof HTMLTableCellElement ? x : el('td', '', ...[x].flat())));
function how() {
  const list = [`Set out ${many(P.tables, 'table')} and number them. Pick a North at each, so everyone agrees where N-S is.`, P.type === 'teams' ? 'Give each team its number. Each team has two pairs, A and B.' : 'Give each pair a number. It keeps that number all session.'];
  list.push(P.copies === 'each' ? `Each table needs its own copy of boards ${P.first} to ${P.last}, with the same hands.` : `You need one set of boards, ${P.first} to ${P.last}. Shuffle and deal them before you start, and keep each hand in its slot.`);
  if (P.copies === 'one' && P.rounds.some(r => r.games.some(g => g.sharing.length))) list.push(`Tables share boards in ${P.rounds.every(r => r.games.some(g => g.sharing.length)) ? P.rounds.length > 1 ? 'every round' : 'this round' : `round ${join(P.rounds.filter(r => r.games.some(g => g.sharing.length)).map(r => r.round))}`}. Each table starts at a different board, then passes them round.`);
  list.push('Write each score on the table’s score sheet straight after the hand.'); if (P.rounds.length > 1) list.push('Move only when every table has finished the round.'); return el('ol', 'how', ...list.map(x => el('li', '', x)));
}
function planSheet() {
  const outs = P.rounds.some(r => r.out.length), tn = Array.from({ length: P.tables }, (_, i) => i + 1), c = el('div', 'card', el('h3', '', P.type === 'teams' ? many(P.entries, 'team') : many(P.pairs, 'pair'), el('small', '', `${many(P.rounds.length, 'round')} of ${many(P.boards, 'board')}. N-S is listed first.`)),
    table(['Round', ...tn.map(t => `Table ${t}`), ...(outs ? ['Sits out'] : [])], P.rounds.map(r => tr(String(r.round), ...tn.map(t => { const g = r.games.find(x => x.table === t); return g ? [el('span', 'big', `${no(g.ns)} v ${no(g.ew)}`), el('span', 'sub', el('span', 'w', 'Boards '), el('span', 'nw', all(g)), g.sharing.length ? ', shared' : '')] : ['–']; }), ...(outs ? [el('td', '', el('span', 'big', r.out.map(no).join(', ')))] : [])))));
  const who = Array.from({ length: P.pairs }, (_, i) => i + 1).filter(name); if (who.length) c.append(el('ul', 'who', ...who.map(p => el('li', '', el('b', '', tag(p)), ` ${name(p)}`)))); c.append(how()); return el('div', 'sheet plan cards', c);
}
const tableSheet = () => el('div', 'sheet tables cards', ...Array.from({ length: P.tables }, (_, i) => i + 1).map(t => el('div', 'card', el('h3', '', `Table ${t}`), table(['Round', 'N-S', 'E-W', 'Boards', 'Then'], M.atTable(P, t).map(g => g.empty ? tr(String(g.round), 'Nobody plays here this round', '', '', '') : tr(String(g.round), [el('span', 'big', tag(g.ns)), el('span', 'sub', name(g.ns))], [el('span', 'big', tag(g.ew)), el('span', 'sub', name(g.ew))], boardsOf(g), g.round === P.rounds.length ? 'Finished' : [el('span', 'sub', `N-S: ${next(g.ns, g.round)}`), el('span', 'sub', `E-W: ${next(g.ew, g.round)}`), boardsNext(g, g.round) ? el('span', 'sub', `Boards: ${boardsNext(g, g.round)}`) : '']))))));
const pairSheet = () => el('div', 'sheet pairs cards', ...Array.from({ length: P.pairs }, (_, i) => i + 1).map(p => el('div', 'card', el('h3', '', tag(p), name(p) ? el('small', '', name(p)) : ''), table(['Round', 'Table', 'Sit', 'Against', 'Boards'], M.guide(P, p).map(g => { if (g.out) { const c = el('td', '', 'Sit out this round'); c.colSpan = 4; return tr(String(g.round), c); } return tr(String(g.round), el('span', 'big', String(g.table)), SEAT[g.seat], tag(g.against), el('span', 'nw', all(g))); })))));
const VUL = ['None', 'N-S', 'E-W', 'All'], vul = b => { const k = (b - 1) % 16; return VUL[(k + (k >> 2)) % 4]; };
const scoreSheet = () => el('div', 'sheet score', ...Array.from({ length: P.tables }, (_, i) => i + 1).map(t => el('div', 'card', el('h3', '', `Table ${t} score sheet`), table(['Round', 'Board', 'Dealer', 'Vul', 'N-S', 'E-W', 'Contract', 'By', 'Tricks', 'N-S score', 'E-W score'], M.atTable(P, t).filter(g => !g.empty).flatMap(g => g.boards.map((b, i) => { const r = tr(i ? '' : String(g.round), String(b), 'NESW'[(b - 1) % 4], vul(b), no(g.ns), no(g.ew), '', '', '', '', ''); if (!i) r.className = 'nr'; return r; }))))));

// ---- page ----
const VIEWS = { plan: 'Full plan', tables: 'By table', pairs: 'By pair' }, PRINT = { plan: 'Host’s plan', tables: 'Table cards', pairs: 'Pair cards', score: 'Score sheets' }, on = { plan: true, tables: true, pairs: true, score: true };
function sheets() { $('sheets').dataset.v = view; $('sheets').replaceChildren(planSheet(), tableSheet(), pairSheet(), scoreSheet()); printed(); }
function printed() { Object.keys(PRINT).forEach((k, i) => $('sheets').children[i].classList.toggle('on', on[k])); $('print').disabled = !Object.values(on).some(Boolean); }
function draw() {
  const { kinds, mine, o, sizes, p } = make(); P = p; const teams = S.type === 'teams';
  seg('type', [['pairs', 'Pairs'], ['teams', 'Teams of four']], S.type, v => set('type', v, 'rounds', 'boards')); $('nl').textContent = teams ? 'How many teams?' : 'How many pairs?'; seg('n', SIZES[S.type].map(x => [x, x]), S.n, v => set('n', v, 'rounds', 'boards'));
  pick('time', [90, 120, 150, 180, 210, 240, 300].map(m => [m, clock(m)]), S.time, v => set('time', v, 'boards')); pick('per', [6, 7, 8, 9, 10, 12].map(m => [m, m]), S.per, v => set('per', v, 'boards'));
  seg('copies', [['one', 'One set'], ['each', 'A copy for each table']], S.copies, v => set('copies', v, 'rounds', 'boards')); $('copies').parentElement.hidden = teams && S.n === 3; $('cn').textContent = teams && S.n === 3 ? 'One set is enough. Each table has different boards.' : S.copies === 'one' ? 'The usual choice. Boards move between tables.' : 'Every table plays the same boards at the same time. You need duplicated hands.';
  seg('kind', kinds.map(k => [k, ...(k === 'teams' ? KIND.teams[S.n] : KIND[k])]), S.kind, v => set('kind', v, 'rounds', 'boards'));
  pick('rounds', mine.map(x => [x.rounds, x.rounds + (x.full && mine.length > 1 ? ' (full)' : '')]), o.rounds, v => set('rounds', v, 'boards')); pick('boards', sizes.map(b => [b, b]), P.boards, v => set('boards', v));
  const mins = P.rounds.length * P.boards * S.per + (P.rounds.length - 1) * MOVE, c = M.check(P), over = mins > S.time, notes = [`Each pair plays ${c.boardsEach[0] === c.boardsEach[1] ? c.boardsEach[0] : c.boardsEach.join(' to ')} boards.`, P.rounds.some(r => r.out.length) ? 'One pair sits out each round.' : '', P.rounds.length < mine[0].rounds && S.kind === 'everyone' ? 'Not everyone meets in this many rounds.' : '', P.copies === 'one' ? c.sharedRounds ? `Tables share boards in ${c.sharedRounds === P.rounds.length ? 'every round' : many(c.sharedRounds, 'round')}.` : 'No tables need to share boards.' : ''];
  $('sum').replaceChildren(`${many(P.tables, 'table')}, ${many(P.rounds.length, 'round')} of ${many(P.boards, 'board')}, about ${clock(mins)}`, el('small', '', notes.filter(Boolean).join(' ')), over ? el('small', 'warn', `That’s longer than the ${clock(S.time)} you have. Try fewer boards${kinds.length > 1 && S.kind === 'everyone' ? ', or the shorter movement' : ''}.`) : '');
  const want = S.type + P.pairs; if ($('names').dataset.w !== want) { $('names').dataset.w = want; $('names').replaceChildren(...Array.from({ length: P.pairs }, (_, i) => { const k = `${S.type}${i + 1}`, x = el('input'); x.maxLength = 40; x.autocomplete = 'off'; x.placeholder = 'Ann & Bob'; x.value = S.names[k] || ''; x.oninput = () => { S.names[k] = x.value; save(); sheets(); }; return el('label', '', tag(i + 1), x); })); }
  sheets(); save();
}
const hash = () => new URLSearchParams({ type: S.type, n: S.n, kind: S.kind, copies: S.copies, rounds: P.rounds.length, boards: P.boards, time: S.time, per: S.per }).toString();
function save() { try { S.hash = hash(); localStorage.setItem(KEY, JSON.stringify(S)); } catch { } history.replaceState(null, '', '#' + hash()); }
$('views').replaceChildren(...Object.entries(VIEWS).map(([k, t]) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === view); b.onclick = () => { view = k; for (const x of $('views').children) x.setAttribute('aria-pressed', x === b); $('sheets').dataset.v = k; }; return b; }));
$('pr').replaceChildren(...Object.entries(PRINT).map(([k, t]) => { const i = el('input'); i.type = 'checkbox'; i.checked = on[k]; i.onchange = () => { on[k] = i.checked; printed(); }; return el('label', '', i, t); }));
$('room').onclick = () => { location.href = '/room/#new&' + hash(); }; $('print').onclick = () => print(); $('link').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('lm').textContent = 'Link copied. Names aren’t included.'; } catch { $('lm').textContent = 'Copy the address from your browser’s address bar instead.'; } };
draw(); if (Object.values(S.names).some(Boolean)) $('nd').open = true;
}
