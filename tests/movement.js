const M = require('../public/shared/movement.js'), assert = require('assert');
// every movement, both ways of supplying boards, several sizes: playable, fair and complete
let n = 0; const sizes = { pairs: [4, 5, 6, 7, 8], teams: [2, 3, 4] };
for (const type of ['pairs', 'teams']) for (const entries of sizes[type]) for (const kind of type === 'teams' ? ['teams'] : entries > 4 ? ['everyone', 'mitchell'] : ['everyone']) for (const copies of ['one', 'each']) for (const boards of [4, 5, 8]) {
  const p = M.plan({ type, entries, kind, copies, boards, first: 9 }), c = M.check(p), at = `${type} ${entries} ${kind} ${copies} ${boards}`; n++;
  assert.deepEqual(c.problems, [], at); assert.ok(p.tables >= 2 && p.tables <= 4, at); assert.deepEqual(p.rounds.flatMap(r => r.games).map(g => g.table).sort().at(0), 1); assert.ok(p.rounds.every(r => r.games.every(g => new Set(g.boards).size === boards)));
  const used = [...new Set(p.rounds.flatMap(r => r.games.flatMap(g => g.boards)))].sort((a, b) => a - b); assert.equal(used[0], 9); assert.equal(used.at(-1), p.last); assert.equal(used.length, p.sets * boards, at);
  if (kind === 'everyone') { assert.deepEqual(c.meetings, [1, 1], at); assert.ok(p.rounds.every(r => r.out.length === entries % 2)); if (copies === 'each') assert.deepEqual(c.tablesPerBoard, [p.tables, p.tables], at); }
  if (type === 'teams') { const faced = {}; for (const r of p.rounds) for (const g of r.games) for (const b of g.boards) (faced[b + ':' + [g.ns, g.ew].map(x => Math.ceil(x / 2)).sort()] ??= []).push(Math.ceil(g.ns / 2)); assert.ok(Object.values(faced).every(x => x.length === 2 && x[0] !== x[1]), at + ': every board once each way'); assert.equal(new Set(Object.keys(faced).map(k => k.split(':')[1])).size, entries * (entries - 1) / 2, at); }
  // no two tables hold the same single board at the same moment, as long as they keep pace
  if (copies === 'one') for (const r of p.rounds) for (let i = 0; i < boards; i++) assert.equal(new Set(r.games.map(g => g.boards[i])).size, r.games.length, at + ' pace');
  for (let x = 1; x <= p.pairs; x++) { const g = M.guide(p, x); assert.equal(g.length, p.rounds.length); g.forEach((e, i) => e.out ? assert.ok(p.rounds[i].out.includes(x)) : assert.ok(M.atTable(p, e.table)[i][e.seat.toLowerCase()] === x)); }
}
// how much sharing one set of boards needs
const shared = (entries, kind) => M.check(M.plan({ entries, kind })).sharedRounds; assert.deepEqual([[4, 'everyone'], [6, 'everyone'], [8, 'everyone'], [6, 'mitchell'], [8, 'mitchell']].map(x => shared(...x)), [3, 1, 0, 0, 0]);
assert.deepEqual([4, 5, 6, 7, 8].map(e => M.plan({ entries: e }).tables), [2, 2, 3, 3, 4]); assert.deepEqual([4, 6, 8].map(e => M.plan({ entries: e }).rounds.length), [3, 5, 7]);
// with one set, 6 and 8 pairs still play every board of the session, and each pair plays N-S and E-W about equally, except the one that stays put
for (const e of [4, 6, 8]) { const p = M.plan({ entries: e }); assert.deepEqual(M.check(p).boardsEach, [p.last, p.last]); for (let x = 1; x < e; x++) { const s = M.guide(p, x).filter(g => g.seat === 'NS').length; assert.ok(Math.abs(2 * s - (e - 1)) <= 1, `${e} pairs, pair ${x}: ${s} N-S`); } assert.ok(M.guide(p, e).every(g => g.table === 1 && g.seat === 'NS')); }
// fewer rounds only where every table plays the same boards
assert.equal(M.plan({ entries: 8, copies: 'each', rounds: 4 }).rounds.length, 4); assert.throws(() => M.plan({ entries: 8, rounds: 4 }), /ROUNDS/); assert.equal(M.plan({ type: 'teams', entries: 2, rounds: 1 }).rounds.length, 1);
for (const [bad, e] of [[{ entries: 3 }, 'ENTRIES'], [{ entries: 9 }, 'ENTRIES'], [{ entries: 4, kind: 'mitchell' }, 'ENTRIES'], [{ type: 'teams', entries: 5 }, 'ENTRIES'], [{ entries: 4, boards: 1 }, 'SHARE'], [{ entries: 4, boards: 0 }, 'BOARDS'], [{ type: 'x', entries: 4 }, 'TYPE'], [{ entries: 6, kind: 'x' }, 'KIND'], [{ entries: 6, copies: 'two' }, 'COPIES']]) assert.throws(() => M.plan(bad), new RegExp(e), JSON.stringify(bad));
// the checker does catch broken plans
const broken = f => { const p = structuredClone(M.plan({ entries: 8 })); f(p); return M.check(p).problems.length; }; assert.ok(broken(p => { p.rounds[1].games[0].boards = p.rounds[0].games[0].boards; }) && broken(p => { p.rounds[0].games[0].ew = p.rounds[0].games[1].ew; }) && broken(p => { p.rounds[0].games[1].table = 1; }) && broken(p => { p.rounds.at(-1).out = [3]; }));
// options: 3 hours for 6 pairs
const o = M.options({ entries: 6, minutes: 180 }); assert.ok(o.every(x => x.fits && x.minutes <= 180 && !x.problems.length)); assert.deepEqual(o.map(x => [x.kind, x.rounds, x.boards]), [['everyone', 5, 4], ['mitchell', 3, 7]]); assert.equal(M.options({ entries: 8, minutes: 30 })[0].fits, false); assert.deepEqual(M.options({ entries: 12 }), []);
console.log(`All good (${n} plans checked)`);
