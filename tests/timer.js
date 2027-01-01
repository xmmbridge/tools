const P = require('../public/timer/progress.js'), assert = require('assert'), min = 60000, U = (h, m) => new Date(Date.UTC(1899, 11, 30, h, m)), D = new Date(Date.UTC(2026, 10, 9));
const res = (ID, Table, Board, h, m, Erased = false) => ({ ID, Section: 1, Table, Round: 1, Board, DateLog: D, TimeLog: U(h, m), Erased });
const file = t => ({ getTableNames: () => Object.keys(t), getTable: n => { if (!t[n]) throw new Error(n); return { getData: () => t[n] }; } });
const base = { Section: [{ ID: 1, Letter: 'A', EWMoveBeforePlay: 0 }], RoundData: [1, 2, 3].map(Table => ({ Section: 1, Table, Round: 1, NSPair: Table === 3 ? 0 : 1, EWPair: 2, LowBoard: 13, HighBoard: 16, CustomBoards: null })),
  ReceivedData: [res(1, 1, 13, 18, 15), res(2, 1, 14, 18, 23), res(3, 1, 14, 18, 50), res(4, 2, 13, 18, 20), res(5, 2, 13, 18, 21, true)], PlayerNumbers: [...'NSEW'].map(Direction => ({ Section: 1, Table: 1, Direction, Round: 0, Name: Direction === 'W' ? '' : 'P ' + Direction })) };
let r = P.read(file(base)); assert.deepEqual(r.tables.map(t => [t.name, t.boards, t.results.length]), [['Table 1', 4, 2], ['Table 2', 4, 0]]); // table 3 sits out, table 2's score was erased
assert.equal(new Date(r.tables[0].results[1].at).getMinutes(), 23); assert.equal(new Date(r.tables[0].results[1].at).getHours(), 18); // the correction keeps the first time
assert.deepEqual(r.tables[0].players, ['P N', 'P S', 'P E']);
assert.deepEqual(P.read(file({ ...base, Section: [{ ID: 1, Letter: 'A', EWMoveBeforePlay: 1 }] })).tables[0].players, []);
assert.equal(P.read(file({ ...base, RoundData: [{ ...base.RoundData[0], CustomBoards: '1,2,5' }] })).tables[0].boards, 3); assert.throws(() => P.read(file({ Cats: [] })), /NOTBWS/);
const s = { start: 1000 * min, pauses: [[1010 * min, 1015 * min], [1030 * min, null]] }, at = m => P.played(s, (1000 + m) * min) / min; assert.deepEqual([at(-5), at(5), at(12), at(20), at(40)], [0, 5, 10, 15, 25]);
const L = (d, t) => { const x = P.status(d.map(v => v * min), 4, 8 * min, t * min); return [x.light, Math.round(x.late / min * 10) / 10]; };
assert.deepEqual([L([], 1), L([], 9), L([], 9.1), L([], 15.9), L([], 16)], [['ok', 0], ['ok', 1], ['slow', 1.1], ['slow', 7.9], ['late', 8]]);
assert.deepEqual([L([17], 17.5), L([17, 20], 20), L([17, 20, 25], 25), L([5], 6), L([5, 9, 15, 22], 40)], [['late', 9], ['slow', 4], ['ok', 1], ['ok', -3], ['ok', -10]]); // catching up
console.log('All good');
