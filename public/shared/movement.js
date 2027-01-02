// The movement engine: who sits where, against whom, with which boards, in every round. 2 to 4 tables, pairs or teams.
// It knows nothing about names, scores or pages, so anything can use it. Check it with: node tests/movement.js
//
// Movement.plan({ type: 'pairs', entries: 6, kind: 'everyone', boards: 5, first: 1, copies: 'one' })
//   type     'pairs' (entries = pairs, 4 to 8) or 'teams' (entries = teams of four, 2 to 4)
//   kind     pairs: 'everyone' meets everyone, or 'mitchell', where N-S stay and E-W move. Teams have one kind, 'teams'.
//   boards   boards per round
//   copies   'one' set of boards for the room, or 'each' table has its own copy, so all play the same boards at once
//   rounds   fewer than the full number, where the movement allows it (see options)
// gives { tables, sets, last, rounds: [{ round, out: [pairs sitting out], games: [{ table, ns, ew, set, boards, sharing }] }] }
// boards are in playing order. Tables that share a set start at different places in it, and pass the boards round.
// Everything is in pairs, numbered from 1. Team t is pairs 2t - 1 and 2t.
(() => {
// To add a movement: give it an entry here. rows(n, r) lists round r's tables as [N-S pair, E-W pair, board set], all from 0 except the pairs.
// An odd pair out is made by leaving out the last pair of the next size up.
const SIX = [[[6, 4, 3], [3, 1, 1], [5, 2, 2]], [[6, 2, 1], [4, 1, 2], [5, 3, 4]], [[6, 1, 4], [4, 5, 1], [2, 3, 3]], [[6, 3, 2], [1, 5, 3], [2, 4, 4]], [[6, 5, 0], [1, 2, 0], [3, 4, 0]]]; // only the last round shares boards
const EIGHT = [[1, 3, 2], [2, 6, 4], [4, 5, 1]]; // a Howell: everyone follows the pair one below, and pair 8 stays. No round shares boards.
const everyone = {
  4: { rounds: 3, sets: 3, rows: r => [[[4, 1, r], [2, 3, r]], [[4, 2, r], [3, 1, r]], [[4, 3, r], [1, 2, r]]][r] },
  6: { rounds: 5, sets: 5, rows: r => SIX[r].map(([a, b, s]) => [a, b, (s + 4) % 5]) },
  8: { rounds: 7, sets: 7, rows: r => [[8, r % 7 + 1, r], ...EIGHT.map(([a, b, d]) => [(a + r) % 7 + 1, (b + r) % 7 + 1, (r + d) % 7])] }
};
// E-W go up a table and boards come down one. With 4 tables that would bring E-W back to boards they have played, so they skip a table once.
const mitchell = {
  6: { rounds: 3, sets: 3, rows: r => [0, 1, 2].map(t => [t + 1, 4 + (t - r + 3) % 3, (t + r) % 3]) },
  8: { rounds: 3, sets: 4, rows: r => [0, 1, 2, 3].map(t => [t + 1, 5 + (t - [0, 1, 3][r] + 4) % 4, (t + r) % 4]) }
};
const teams = {
  2: { rounds: 2, sets: 2, rows: r => r ? [[1, 3, 1], [4, 2, 1]] : [[1, 4, 0], [3, 2, 0]] }, // at half-time team 2's pairs change places
  3: { rounds: 2, sets: 3, rows: r => [0, 1, 2].map(t => [2 * t + 1, 2 * ((t + (r ? 2 : 1)) % 3) + 2, r ? (t + 2) % 3 : t]) }, // each match is played half in each round
  4: { rounds: 3, sets: 3, rows: r => [[[1, 2], [3, 4]], [[1, 3], [4, 2]], [[1, 4], [2, 3]]][r].flatMap(([a, b]) => [[2 * a - 1, 2 * b, r], [2 * b - 1, 2 * a, r]]) }
};
const KINDS = { pairs: ['everyone', 'mitchell'], teams: ['teams'] };

function find(type, entries, kind) {
  if (!KINDS[type]) throw new Error('TYPE'); if (!KINDS[type].includes(kind)) throw new Error('KIND');
  if (type === 'teams') { const m = teams[entries]; if (!m) throw new Error('ENTRIES'); return { ...m, full: 2 * entries }; }
  const full = entries + entries % 2, m = (kind === 'everyone' ? everyone : mitchell)[full]; if (!m || entries < 4) throw new Error('ENTRIES'); return { ...m, full };
}
// With a copy of the boards at each table, a round is one set for the whole room, and a 4 table Mitchell can run its full 4 rounds
function fit(m, kind, copies, same) {
  if (copies !== 'each' || same) return m;
  if (kind === 'mitchell') { const n = m.full / 2; return { ...m, rounds: n, sets: n, rows: r => Array.from({ length: n }, (_, t) => [t + 1, n + 1 + (t - r + n) % n, r]) }; }
  return { ...m, sets: m.rounds, rows: r => m.rows(r).map(([a, b]) => [a, b, r]) };
}
const allShare = m => Array.from({ length: m.rounds }, (_, r) => m.rows(r)).every((x, r) => x.every(y => y[2] === r));

function plan({ type = 'pairs', entries, kind = KINDS[type]?.[0], boards = 4, first = 1, copies = 'one', rounds } = {}) {
  if (!['one', 'each'].includes(copies)) throw new Error('COPIES'); if (![boards, first].every(x => Number.isInteger(x) && x > 0 && x < 1000)) throw new Error('BOARDS');
  const m = fit(find(type, entries, kind), kind, copies, type === 'teams' && entries === 3), n = rounds ?? m.rounds; if (!Number.isInteger(n) || n < 1 || n > m.rounds || n < m.rounds && !allShare(m)) throw new Error('ROUNDS');
  const pairs = type === 'teams' ? 2 * entries : entries, table = new Map(); // tables that are empty all session are left out
  const raw = Array.from({ length: n }, (_, r) => m.rows(r).map(([ns, ew, set], t) => ({ t, ns, ew, set })).filter(g => g.ns <= pairs && g.ew <= pairs)); [...new Set(raw.flat().map(g => g.t))].sort((a, b) => a - b).forEach((t, i) => table.set(t, i + 1));
  const sets = [...new Set(raw.flat().map(g => g.set))].sort((a, b) => a - b), out = raw.map((games, r) => {
    const list = games.map(g => { const s = sets.indexOf(g.set), share = copies === 'each' ? [g] : games.filter(x => x.set === g.set), k = Math.floor(share.indexOf(g) * boards / share.length), all = Array.from({ length: boards }, (_, i) => first + s * boards + i); if (share.length > boards) throw new Error('SHARE'); return { table: table.get(g.t), ns: g.ns, ew: g.ew, set: s + 1, boards: [...all.slice(k), ...all.slice(0, k)], sharing: share.filter(x => x !== g).map(x => table.get(x.t)) }; });
    const seated = new Set(games.flatMap(g => [g.ns, g.ew])); return { round: r + 1, games: list, out: Array.from({ length: pairs }, (_, i) => i + 1).filter(p => !seated.has(p)) };
  });
  return { type, kind, entries, pairs, copies, boards, first, last: first + sets.length * boards - 1, sets: sets.length, tables: table.size, rounds: out };
}

// Looks at a finished plan from scratch, without trusting how it was made. problems is empty when it can be played.
function check(p) {
  const problems = [], played = {}, met = {}, board = {}, team = x => Math.ceil(x / 2), everyPair = Array.from({ length: p.pairs }, (_, i) => i + 1); let shared = 0;
  for (const { round, games, out } of p.rounds) {
    const seen = new Set(), at = new Set(), now = {}; if (games.some(g => g.sharing.length)) shared++;
    for (const g of games) {
      if (at.has(g.table)) problems.push(`Round ${round}: table ${g.table} is used twice`); at.add(g.table); if (p.type === 'teams' && team(g.ns) === team(g.ew)) problems.push(`Round ${round}: team ${team(g.ns)} plays itself`);
      for (const x of [g.ns, g.ew]) { if (seen.has(x)) problems.push(`Round ${round}: pair ${x} is in two places`); seen.add(x); for (const b of g.boards) { const k = `${x}-${b}`; if (played[k]) problems.push(`Round ${round}: pair ${x} plays board ${b} again`); played[k] = true; } }
      const k = [g.ns, g.ew].sort((a, b) => a - b).join('-'); met[k] = (met[k] || 0) + 1; for (const b of g.boards) { (now[b] ??= []).push(g.table); (board[b] ??= []).push({ round, ns: g.ns, ew: g.ew }); }
    }
    for (const x of everyPair) if (seen.has(x) === out.includes(x)) problems.push(`Round ${round}: pair ${x} is ${seen.has(x) ? 'seated but marked out' : 'missing'}`);
    if (p.copies === 'one') for (const g of games) for (const b of g.boards) { const others = now[b].filter(t => t !== g.table); if (others.join() !== [...g.sharing].join()) problems.push(`Round ${round}: board ${b} is at tables ${now[b].join(' and ')} without being marked as shared`); }
  }
  const count = x => Object.keys(played).filter(k => k.startsWith(x + '-')).length, times = Object.values(board).map(x => x.length), each = everyPair.map(count), meets = everyPair.flatMap(a => everyPair.filter(b => b > a && !(p.type === 'teams' && team(a) === team(b))).map(b => met[`${a}-${b}`] || 0));
  return { problems, sharedRounds: shared, boardsEach: [Math.min(...each), Math.max(...each)], tablesPerBoard: [Math.min(...times), Math.max(...times)], meetings: [Math.min(...meets), Math.max(...meets)] };
}

// Movements for this many, with the most boards a round that fit the time. perBoard and move are minutes.
function options({ type = 'pairs', entries, copies = 'one', minutes, perBoard = 8, move = 3 }) {
  const list = []; for (const kind of KINDS[type] || []) {
    let m; try { m = fit(find(type, entries, kind), kind, copies, type === 'teams' && entries === 3); } catch { continue; } const least = allShare(m) ? Math.min(2, m.rounds) : m.rounds;
    for (let rounds = m.rounds; rounds >= least; rounds--) { const fits = b => { try { return plan({ type, entries, kind, copies, rounds, boards: b }); } catch { return null; } }, time = b => rounds * b * perBoard + (rounds - 1) * move; let low = 2; while (!fits(low)) low++; let b = low; if (minutes) while (b < 16 && time(b + 1) <= minutes) b++; const p = fits(b), c = check(p); list.push({ kind, rounds, full: rounds === m.rounds, boards: b, total: p.last - p.first + 1, tables: p.tables, minutes: time(b), fits: !minutes || time(b) <= minutes, ...c }); }
  } return list;
}

// One pair's evening: [{ round, table, seat, against, boards, sharing }], or { round, out: true }
const guide = (p, pair) => p.rounds.map(({ round, games }) => { const g = games.find(x => x.ns === pair || x.ew === pair); return g ? { round, table: g.table, seat: g.ns === pair ? 'NS' : 'EW', against: g.ns === pair ? g.ew : g.ns, boards: g.boards, sharing: g.sharing } : { round, out: true }; });
// One table's evening, for a card on the table
const atTable = (p, table) => p.rounds.map(({ round, games }) => { const g = games.find(x => x.table === table); return g ? { round, ...g } : { round, empty: true }; });
const label = (p, pair) => p.type === 'teams' ? `Team ${Math.ceil(pair / 2)}${pair % 2 ? 'A' : 'B'}` : `Pair ${pair}`;
const A = { plan, check, options, guide, atTable, label }; if (typeof module !== 'undefined') module.exports = A; else window.Movement = A;
})();
