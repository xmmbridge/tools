// The scorer's rules, with no page code, so tests/scorer.js can check them.
(() => {
const SEATS = 'NESW', STRAINS = ['C', 'D', 'H', 'S', 'NT'];
const clean = v => String(v ?? '').replace(/\0/g, '').trim();

// A result is {pass} or {level, strain, dbl: ''|'x'|'xx', by, tricks, lead}. Bridgemate writes "3 NT x", "N" and "+1".
function contract(text) {
  const t = clean(text).toUpperCase().replace(/\s+/g, ''); if (/^(PASS|P|PASSEDOUT|AP)$/.test(t)) return { pass: true };
  const m = /^([1-7])(NT|N|S|H|D|C)(XX|X|\*\*|\*)?$/.exec(t); if (!m) return null;
  return { level: +m[1], strain: m[2] === 'N' ? 'NT' : m[2], dbl: (m[3] || '').replace(/\*/g, 'X').toLowerCase() };
}
function tricks(level, text) { const t = clean(text); if (t === '=' || t === '0') return 6 + level; const m = /^([+-])(\d+)$/.exec(t); if (!m) return null; const n = 6 + level + (m[1] === '+' ? +m[2] : -m[2]); return n >= 0 && n <= 13 ? n : null; }
const card = t => { const m = /^([SHDC])(10|[AKQJT2-9])$/.exec(clean(t).toUpperCase().replace(/\s+/g, '')); return m ? m[1] + m[2].replace('10', 'T') : ''; };
function fromBridgemate(r) {
  const c = contract(r.Contract); if (!c) return null; if (c.pass) return c;
  const by = clean(r['NS/EW']).toUpperCase(), n = tricks(c.level, r.Result); if (!SEATS.includes(by) || by.length !== 1 || n === null) return null;
  return { ...c, by, tricks: n, lead: card(r.LeadCard) };
}

const vulnerable = (vul, seat) => vul === 'All' || vul === 'Both' || vul === ('NS'.includes(seat) ? 'NS' : 'EW');
// The score from North-South's side
function points(r, vul) {
  if (r.pass) return 0; const v = vulnerable(vul, r.by), d = { '': 1, x: 2, xx: 4 }[r.dbl], over = r.tricks - 6 - r.level, sign = 'NS'.includes(r.by) ? 1 : -1; let p;
  if (over < 0) { p = 0; for (let k = 1; k <= -over; k++) p -= d === 1 ? (v ? 100 : 50) : (v ? (k === 1 ? 200 : 300) : k === 1 ? 100 : k < 4 ? 200 : 300) * d / 2; return sign * p; }
  const each = r.strain === 'C' || r.strain === 'D' ? 20 : 30, trick = (r.level * each + (r.strain === 'NT' ? 10 : 0)) * d; p = trick + (trick >= 100 ? (v ? 500 : 300) : 50);
  if (r.level === 6) p += v ? 750 : 500; if (r.level === 7) p += v ? 1500 : 1000; if (d > 1) p += 25 * d; return sign * (p + over * (d === 1 ? each : (v ? 100 : 50) * d));
}
const outcome = r => { const k = r.tricks - 6 - r.level; return k ? (k > 0 ? '+' : '−') + Math.abs(k) : '='; };

// Everything wanted from a Bridgemate file, keyed "table-board". Later rows replace earlier ones, so corrections win. Players are keyed table + seat, such as "1N".
function read(mdb) {
  const rows = n => { try { return mdb.getTable(n).getData(); } catch { return []; } }; if (!mdb.getTableNames().includes('ReceivedData')) throw new Error('NOTBWS');
  const results = {}, odd = {}, players = {};
  for (const r of rows('ReceivedData').sort((a, b) => a.ID - b.ID)) { if (r.Section !== 1) continue; const k = `${r.Table}-${r.Board}`; delete results[k]; delete odd[k]; if (r.Erased) continue; const x = fromBridgemate(r); if (x) results[k] = x; else odd[k] = clean(r.Remarks) || clean(r.Contract) || 'No result'; }
  for (const r of rows('PlayerNumbers')) { if (r.Section !== 1 || r.Round > 1) continue; const d = clean(r.Direction).toUpperCase(), number = clean(r.Number), name = clean(r.Name); if (d.length === 1 && SEATS.includes(d) && (number || name)) players[r.Table + d] = { number, name }; }
  return { results, odd, players };
}

// The member list is a Google Sheet with the number, first name and surname in columns A to C. Only those columns are ever asked for.
function sheetUrl(link) { const id = /docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})/.exec(link), gid = /[?#&]gid=(\d+)/.exec(link); return id ? `https://docs.google.com/spreadsheets/d/${id[1]}/gviz/tq?tqx=out:csv&headers=1&gid=${gid ? gid[1] : 0}&tq=${encodeURIComponent('select A,B,C')}` : ''; }
function members(csv) {
  const out = {}; for (const line of csv.split(/\r?\n/)) { const c = [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"').trim()); if (!/^\d+$/.test(c[0])) continue; const name = `${c[1] || ''} ${(c[2] || '').replace(/^_+$/, '')}`.trim().replace(/\s+/g, ' '); if (name) out[+c[0]] = name; }
  if (!Object.keys(out).length) throw new Error('NOTMEMBERS'); return out;
}

// What the Windows helper needs to start the session
const sessionFile = (s, list) => JSON.stringify({ app: 'xmmbridge-scorer', version: 1, id: s.id, title: s.title, tables: s.tables, low: s.low, high: s.high, members: Object.entries(list || {}).map(([n, name]) => ({ n: +n, name })) });

// ---- comparing tables ----
// One round and nobody moves. Pair t sits N-S at table t, and pair tables + t sits E-W there.
// Teams: tables 1 and 2 are a match, and so are 3 and 4. Team 1 is N-S at the first table and E-W at the second.
const LADDER = [20, 50, 90, 130, 170, 220, 270, 320, 370, 430, 500, 600, 750, 900, 1100, 1300, 1500, 1750, 2000, 2250, 2500, 3000, 3500, 4000];
const imps = d => Math.sign(d) * LADDER.filter(x => x <= Math.abs(d)).length;
// The same victory point sum as the results site (src/utils/vpCalculator.js)
function vps(margin, boards) { if (!margin || !boards) return [10, 10]; const M = Math.abs(margin), B = 15 * Math.sqrt(boards), tau = (Math.sqrt(5) - 1) / 2, cut = x => Math.floor(x * 100) / 100, win = M >= B ? 20 : Math.min(20, cut(10 + 10 * (1 - tau ** (3 * M / B)) / (1 - tau ** 3))), lose = cut(20 - win); return margin > 0 ? [win, lose] : [lose, win]; }
const modes = tables => tables === 1 ? ['none'] : tables === 3 ? ['mp', 'imps'] : ['teams', 'mp', 'imps'];

// Points for N-S on every score, by mode, plus the standings. results: {"table-board": result}, vul: board => vulnerability
function compare(mode, tables, results, vul) {
  const pts = {}, byBoard = {}, sum = {}, add = (k, n, max) => { const x = sum[k] ??= { total: 0, max: 0, boards: 0 }; x.total += n; x.max += max; x.boards++; };
  for (const [k, r] of Object.entries(results)) { const [t, b] = k.split('-').map(Number); if (t <= tables) (byBoard[b] ??= []).push({ t, k, p: points(r, vul(b)) }); }
  if (mode === 'teams') {
    const matches = []; for (let a = 1; a < tables; a += 2) { const m = { tables: [a, a + 1], margin: 0, boards: 0, won: [0, 0] }; for (const rows of Object.values(byBoard)) { const x = rows.find(r => r.t === a), y = rows.find(r => r.t === a + 1); if (!x || !y) continue; const n = imps(x.p - y.p); pts[x.k] = n; pts[y.k] = 0 - n; m.margin += n; m.boards++; if (n) m.won[n > 0 ? 0 : 1] += Math.abs(n); } m.vps = vps(m.margin, m.boards); matches.push(m); } return { pts, matches };
  }
  if (mode === 'none') return { pts };
  for (const rows of Object.values(byBoard)) for (const r of rows) { const others = rows.filter(o => o !== r); if (!others.length) continue; const top = 2 * others.length, n = others.reduce((s, o) => s + (mode === 'mp' ? r.p > o.p ? 2 : r.p === o.p ? 1 : 0 : imps(r.p - o.p)), 0); pts[r.k] = n; if (mode === 'mp') { add(r.t, n, top); add(tables + r.t, top - n, top); } else { add(r.t, n / others.length, 1); add(tables + r.t, 0 - n / others.length, 1); } }
  const list = Object.entries(sum).map(([pair, x]) => ({ pair: +pair, boards: x.boards, value: mode === 'mp' ? 100 * x.total / x.max : x.total })).sort((a, b) => b.value - a.value); list.forEach((x, i) => { x.place = i && Math.abs(x.value - list[i - 1].value) < 0.005 ? list[i - 1].place : i + 1; }); return { pts, standings: list, compared: byBoard };
}

// What gets uploaded, in the results site's own format: one game, or one for each teams match.
// names: {"1N": name}. hands: {board: {dealer, vul, cards: {N: [S, H, D, C], ...}, dd: [strain S H D C NT][N E S W]}}
function games(s, results, names, hands) {
  const vul = b => hands[b]?.vul || vulOf(b), { mode, tables } = s, c = compare(mode, tables, results, vul), pair = (t, a) => [...a].map(d => names[t + d] || `${NAME[d]} ${t}`), [y, m, d] = s.date.split('-');
  const row = (t, b, ns, ew, nsPlayers, ewPlayers, pts) => { const r = results[`${t}-${b}`], p = points(r, vul(b)); return { ns, ew, nsPlayers, ewPlayers, nsScore: String(p), ewScore: String(0 - p), nsPts: pts[0], ewPts: pts[1], contract: r.pass ? '' : r.level + r.strain + r.dbl, made: r.pass ? '' : String(r.tricks), declarer: r.pass ? '' : r.by, lead: r.lead || '' }; };
  const list = [...new Set(Object.keys(results).map(k => +k.split('-')[1]))].sort((a, b) => a - b), has = (t, b) => !!results[`${t}-${b}`];
  // Our own record of the session, whole and uncompared, so the results site can one day show it in other ways. The rest is the layout its pages read today.
  const session = { version: 1, title: s.title, tables, compare: mode, seats: Object.fromEntries(Array.from({ length: tables }, (_, i) => [...SEATS].map(d => [i + 1 + d, names[i + 1 + d] || ''])).flat()), results };
  const wrap = (title, key, type, scores, travellers, n) => {
    const records = {}; for (const b of Object.keys(travellers)) { const h = hands[b]; if (!h) continue; const rec = records[b] = { dealer: h.dealer, vulnerable: h.vul, deal: {} }; for (const d of SEATS) { const [spades, hearts, diamonds, clubs] = h.cards[d]; rec.deal[d] = { spades, hearts, diamonds, clubs }; } if (h.dd) { rec.ddData = {}; [...SEATS].forEach((d, j) => { rec.ddData[d] = {}; ['S', 'H', 'D', 'C', 'NT'].forEach((x, i) => { rec.ddData[d][x] = h.dd[i][j]; }); }); } }
    const boards = Object.keys(travellers).length; return { title, game_date: s.date, game_type: type, num_boards: boards, director: null, scores, travellers, hand_records: Object.keys(records).length ? records : null, metadata: { Version: 'xmmbridge scorer', Title: title, Date: `${d}/${m}/${y}`, Boards: String(boards), Tables: String(n), Scoring: mode === 'imps' ? '2' : '0', ScorerId: key, Session: session } };
  };
  if (mode === 'teams') return c.matches.map((x, i) => {
    const [a, b] = x.tables, team = [[...pair(a, 'NS'), ...pair(b, 'EW')], [...pair(b, 'NS'), ...pair(a, 'EW')]], travellers = {};
    for (const n of list) if (has(a, n) && has(b, n)) { const p = c.pts[`${a}-${n}`]; travellers[n] = [row(a, n, '1', '2', team[0].join(', '), team[1].join(', '), [p, 0 - p]), row(b, n, '2', '1', team[1].join(', '), team[0].join(', '), [0 - p, p])]; } // a board needs both tables
    const scores = [0, 1].map(k => ({ team: String(k + 1), teamname: '', players: team[k], imps: k ? 0 - x.margin : x.margin, vps: x.vps[k] })).sort((p, q) => q.imps - p.imps).map((p, k) => ({ position: x.margin ? String(k + 1) : '1', ...p }));
    return wrap(c.matches.length > 1 ? `${s.title} (match ${i + 1})` : s.title, `${s.key}-${i + 1}`, 'teams', scores, travellers, 2);
  }).filter(g => g.num_boards);
  const travellers = {}, who = {}; for (let t = 1; t <= tables; t++) { who[t] = pair(t, 'NS'); who[tables + t] = pair(t, 'EW'); }
  for (const b of list) travellers[b] = Array.from({ length: tables }, (_, i) => i + 1).filter(t => has(t, b)).map((t, _, all) => { const p = c.pts[`${t}-${b}`] || 0, top = 2 * (all.length - 1); return row(t, b, String(t), String(tables + t), who[t].join(' - '), who[tables + t].join(' - '), [p, mode === 'mp' ? top - p : 0 - p]); });
  const played = new Set(Object.keys(results).flatMap(k => { const t = parseInt(k, 10); return [t, tables + t]; })), place = new Map((c.standings || []).map(x => [x.pair, x]));
  // the site divides cross-IMP totals by the other tables on the first board
  const scores = [...played].map(n => { const x = place.get(n), total = !x ? 0 : mode === 'imps' ? x.value * (travellers[list[0]].length - 1) : Object.values(travellers).flat().reduce((sum, r) => sum + (r.ns === String(n) ? r.nsPts : r.ew === String(n) ? r.ewPts : 0), 0); return { position: String(x ? x.place : mode === 'none' ? 1 : played.size), pair: String(n), players: who[n], score: total, percent: mode === 'mp' && x ? x.value : 0 }; }).sort((a, b) => a.position - b.position);
  return list.length ? [wrap(s.title, `${s.key}-1`, 'pairs', scores, travellers, tables)] : [];
}
const NAME = { N: 'North', E: 'East', S: 'South', W: 'West' }, vulOf = n => { const k = (n - 1) % 16; return ['None', 'NS', 'EW', 'All'][(k + (k >> 2)) % 4]; }, dealerOf = n => SEATS[(n - 1) % 4];

// Hands from a parsed PBN file. Only complete deals count.
function hands(PBN, text) {
  const doc = PBN.parse(text), out = {}, VUL = { none: 'None', love: 'None', '-': 'None', ns: 'NS', ew: 'EW', all: 'All', both: 'All' };
  doc.games.forEach((g, i) => { const n = parseInt(PBN.get(doc, i, 'Board'), 10), cards = PBN.hands(PBN.get(doc, i, 'Deal')); if (!(n > 0) || out[n]) return; const all = [...SEATS].map(d => cards[d]); if (all.some(h => !h || h.join('').length !== 13) || new Set(all.flatMap(h => h.flatMap((x, k) => [...x].map(c => k + c)))).size !== 52) return;
    const dealer = PBN.get(doc, i, 'Dealer').toUpperCase(); out[n] = { dealer: dealer.length === 1 && SEATS.includes(dealer) ? dealer : dealerOf(n), vul: VUL[PBN.get(doc, i, 'Vulnerable').toLowerCase()] || vulOf(n), cards, dd: PBN.getDD(g) }; });
  return out;
}
const dealText = h => 'N:' + [...SEATS].map(d => h.cards[d].join('.')).join(' ');
const A = { SEATS, STRAINS, NAME, contract, fromBridgemate, points, outcome, read, sheetUrl, members, sessionFile, imps, vps, modes, compare, games, hands, dealText, vulOf, dealerOf }; if (typeof module !== 'undefined') module.exports = A; else window.Score = A;
})();
