// Works out standings and the results site's format for a finished room. No page code, so tests/room.js can check it.
// room is what room_state gives: { plan, mode, scores: [{ round, table, board, ns, ew, result }], hands, pairs: [{ pair, a, b }], ... }
(() => {
const X = typeof module !== 'undefined' ? require('../scorer/score.js') : window.Score;
const team = p => Math.ceil(p / 2), key = s => `${s.round}-${s.table}-${s.board}`, vul = (room, b) => room.hands[b]?.vul || X.vulOf(b), real = room => room.scores.filter(s => !s.result.np);
const label = (room, p) => room.plan.type === 'teams' ? `Team ${team(p)}${p % 2 ? 'A' : 'B'}` : `Pair ${p}`;
const people = (room, p) => { const x = room.pairs.find(y => y.pair === p) || {}; return [x.a, x.b].map((n, i) => n || `${label(room, p)} ${i ? 'partner' : 'player'}`); }, named = (room, p) => { const x = room.pairs.find(y => y.pair === p) || {}; return [x.a, x.b].filter(Boolean).join(' & '); };
function rank(list) { list.sort((a, b) => b.value - a.value); list.forEach((x, i) => { x.place = i && Math.abs(x.value - list[i - 1].value) < 0.005 ? list[i - 1].place : i + 1; }); return list; }

// pts: points for N-S on every score. Pairs: standings, in two lists when N-S and E-W never meet their own side. Teams: matches, and standings in VPs.
function compare(room) {
  const pts = {}, by = {}, rows = real(room).map(s => ({ ...s, k: key(s), p: X.points(s.result, vul(room, s.board)) }));
  if (room.mode === 'teams') {
    const m = new Map(); for (const r of rows) { const [a, b] = [team(r.ns), team(r.ew)].sort((x, y) => x - y), id = `${a}-${b}`; if (!m.has(id)) m.set(id, { teams: [a, b], boards: 0, margin: 0, won: [0, 0], rows: {} }); (m.get(id).rows[r.board] ??= []).push(r); }
    const matches = [...m.values()]; for (const x of matches) { for (const two of Object.values(x.rows)) { const u = two.find(r => team(r.ns) === x.teams[0]), v = two.find(r => team(r.ns) === x.teams[1]); if (!u || !v) continue; const n = X.imps(u.p - v.p); pts[u.k] = n; pts[v.k] = 0 - n; x.margin += n; x.boards++; if (n) x.won[n > 0 ? 0 : 1] += Math.abs(n); } x.vps = X.vps(x.margin, x.boards); }
    const t = {}; for (const x of matches) if (x.boards) x.teams.forEach((n, i) => { t[n] = (t[n] || 0) + x.vps[i]; }); return { pts, matches: matches.sort((a, b) => a.teams[0] - b.teams[0] || a.teams[1] - b.teams[1]), standings: [{ title: '', list: rank(Object.entries(t).map(([n, value]) => ({ team: +n, value }))) }] };
  }
  const sum = {}, add = (p, side, n, max) => { const x = sum[p] ??= { total: 0, max: 0, boards: 0, side }; x.total += n; x.max += max; x.boards++; }; for (const r of rows) (by[r.board] ??= []).push(r);
  for (const list of Object.values(by)) for (const r of list) { const others = list.filter(o => o !== r); if (!others.length) continue; const top = 2 * others.length, n = others.reduce((s, o) => s + (room.mode === 'mp' ? r.p > o.p ? 2 : r.p === o.p ? 1 : 0 : X.imps(r.p - o.p)), 0); pts[r.k] = n; if (room.mode === 'mp') { add(r.ns, 'NS', n, top); add(r.ew, 'EW', top - n, top); } else { add(r.ns, 'NS', n / others.length, 1); add(r.ew, 'EW', 0 - n / others.length, 1); } }
  const list = Object.entries(sum).map(([pair, x]) => ({ pair: +pair, side: x.side, boards: x.boards, value: room.mode === 'mp' ? 100 * x.total / x.max : x.total }));
  return { pts, standings: room.plan.kind === 'mitchell' ? ['NS', 'EW'].map(s => ({ title: s === 'NS' ? 'North-South' : 'East-West', list: rank(list.filter(x => x.side === s)) })) : [{ title: '', list: rank(list) }] };
}

// One game for the results site, or one for each teams match
function games(room) {
  const c = compare(room), rows = real(room), key0 = `room-${room.key.slice(0, 16)}`, [y, m, d] = room.held.split('-'), session = { version: 2, title: room.title, compare: room.mode, kind: room.plan.kind, plan: room.plan, pairs: room.pairs.map(({ pair, a, b }) => ({ pair, a, b })), scores: room.scores.map(({ round, table, board, ns, ew, result, calls }) => ({ round, table, board, ns, ew, result, ...calls && { calls } })) };
  const row = (s, ns, ew, nsPlayers, ewPlayers, pts) => { const r = s.result, p = X.points(r, vul(room, s.board)); return { ns: String(ns), ew: String(ew), nsPlayers, ewPlayers, nsScore: String(p), ewScore: String(0 - p), nsPts: pts[0], ewPts: pts[1], contract: r.pass ? '' : r.level + r.strain + r.dbl, made: r.pass ? '' : String(r.tricks), declarer: r.pass ? '' : r.by, lead: r.lead || '', ...s.calls && { calls: s.calls, dealer: X.dealerOf(s.board) } }; };
  const wrap = (title, n, type, scores, travellers) => {
    const records = {}; for (const b of Object.keys(travellers)) { const h = room.hands[b]; if (!h) continue; const rec = records[b] = { dealer: h.dealer, vulnerable: h.vul, deal: {} }; for (const s of X.SEATS) { const [spades, hearts, diamonds, clubs] = h.cards[s]; rec.deal[s] = { spades, hearts, diamonds, clubs }; } if (h.dd) { rec.ddData = {}; [...X.SEATS].forEach((s, j) => { rec.ddData[s] = {}; ['S', 'H', 'D', 'C', 'NT'].forEach((z, i) => { rec.ddData[s][z] = h.dd[i][j]; }); }); } }
    const boards = Object.keys(travellers).length; return { title, game_date: room.held, game_type: type, num_boards: boards, director: null, scores, travellers, hand_records: Object.keys(records).length ? records : null, metadata: { Version: 'xmmbridge room', Title: title, Date: `${d}/${m}/${y}`, Boards: String(boards), Tables: String(type === 'teams' ? 2 : room.plan.tables), Scoring: room.mode === 'imps' ? '2' : '0', ScorerId: `${key0}-${n}`, Session: session } };
  };
  if (room.mode === 'teams') return c.matches.map((x, i) => {
    const four = t => [...people(room, 2 * t - 1), ...people(room, 2 * t)], side = p => x.teams.indexOf(team(p)) + 1, travellers = {};
    for (const [b, two] of Object.entries(x.rows)) if (two.length === 2 && c.pts[two[0].k] !== undefined) travellers[b] = [...two].sort((u, v) => side(u.ns) - side(v.ns)).map(s => row(s, side(s.ns), side(s.ew), people(room, s.ns).join(' - '), people(room, s.ew).join(' - '), [c.pts[s.k], 0 - c.pts[s.k]])); // named by pair, because pairs change places at half-time
    const scores = [0, 1].map(k => ({ team: String(k + 1), teamname: '', players: four(x.teams[k]), imps: k ? 0 - x.margin : x.margin, vps: x.vps[k] })).sort((p, q) => q.imps - p.imps).map((p, k) => ({ position: x.margin ? String(k + 1) : '1', ...p }));
    return wrap(c.matches.length > 1 ? `${room.title} (team ${x.teams[0]} v ${x.teams[1]})` : room.title, i + 1, 'teams', scores, travellers);
  }).filter(g => g.num_boards);
  const travellers = {}; for (const s of rows) { const same = rows.filter(o => o.board === s.board).length, p = c.pts[key(s)] || 0; (travellers[s.board] ??= []).push(row(s, s.ns, s.ew, people(room, s.ns).join(' - '), people(room, s.ew).join(' - '), [p, room.mode === 'mp' ? 2 * (same - 1) - p : 0 - p])); }
  const list = rank(c.standings.flatMap(x => x.list).map(x => ({ ...x }))), first = travellers[Object.keys(travellers)[0]]?.length || 1, total = n => Object.values(travellers).flat().reduce((sum, r) => sum + (r.ns === String(n) ? r.nsPts : r.ew === String(n) ? r.ewPts : 0), 0), played = new Set(rows.flatMap(s => [s.ns, s.ew]));
  const scores = [...played].map(n => { const x = list.find(z => z.pair === n); return { position: String(x ? x.place : played.size), pair: String(n), players: people(room, n), score: !x ? 0 : room.mode === 'imps' ? x.value * (first - 1) : total(n), percent: room.mode === 'mp' && x ? x.value : 0 }; }).sort((a, b) => a.position - b.position); // the site divides cross-IMP totals by the other tables on the first board
  return rows.length ? [wrap(room.title, 1, 'pairs', scores, travellers)] : [];
}
const A = { compare, games, label, named, people, team, key, vul }; if (typeof module !== 'undefined') module.exports = A; else window.Rules = A;
})();
