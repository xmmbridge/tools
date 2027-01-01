// Card play, turning boards and LIN files in the PBN editor.
const fs = require('fs'), A = require('assert'), rd = f => fs.readFileSync(__dirname + '/../public/' + f, 'utf8').replace(/if \(typeof module.*/, '');
const [P, E, F] = new Function(rd('diagrams/formats.js') + rd('pbn/pbn.js') + rd('pbn/extras.js') + ';return [PBN, Extras, Formats]')();
const LIN = 'pn|Ann,Bob,Cat,Dan|st||md|1S34KH79D2356C47TA,S278TJQH568D7TKC3,S6H4TJQKD9QC2589K,S59AH23AD48JAC6JQ|rh||ah|Board 3|sv|e|mb|p|mb|p|mb|1H|mb|1N!|an|15-17|mb|p|mb|2H!|an|Transfer, five|mb|p|mb|2S|mb|p|mb|3S|mb|p|mb|4S|mb|p|mb|p|mb|p|pg||pc|H9|pc|H6|pc|HT|pc|HA|pg||pc|D4|pc|D2|pc|DK|pc|D9|pg||pc|S8|pc|S6|pc|S5|pc|SK|pg||pc|H7|pg||mc|9|';
let d = E.fromLIN(LIN), g = d.games[0], t = E.tricks(d, 0); A.equal(P.get(d, 0, 'Contract'), '4S'); A.equal(P.get(d, 0, 'Declarer'), 'E'); A.equal(P.get(d, 0, 'Result'), '9'); A.equal(P.get(d, 0, 'South'), 'Ann');
A.deepEqual(t.tricks.map(x => x.map(y => y.s + y.c).join(' ')), ['SH9 WH6 NHT EHA', 'ED4 SD2 WDK ND9', 'WS8 NS6 ES5 SSK', 'SH7']); A.equal(t.won, 2); A.equal(t.turn, 'W'); A.equal(t.lead, 'H');
A.equal(E.toLIN(d).text.trim(), LIN); // there and back
let r = P.parse(P.write(d)); A.equal(r.games.length, 1); A.equal(E.toLIN(r).text.trim(), LIN); A.ok(P.write(d).includes('1NT =1=') && P.write(d).includes('[Note "2:Transfer, five"]'));
// turning: East's 4S becomes South's
P.addComment(d, g, 'East should duck. N-S can beat it; EW are vul. WEST leads north.'); const dd = [[3, 10, 3, 10], [7, 5, 7, 5], [5, 8, 5, 7], [8, 5, 8, 5], [3, 6, 3, 6]]; P.setDD(d, g, dd); const before = P.write(d), cards = E.tricks(d, 0).tricks.flat().map(x => x.c).join();
E.turn(d, 0, 1, true); const at = n => P.get(d, 0, n); A.deepEqual([at('Dealer'), at('Vulnerable'), at('Declarer'), at('Auction'), at('Play'), at('West'), at('Contract')], ['W', 'NS', 'S', 'W', 'W', 'Ann', '4S']); A.equal(E.declarer(d, 0), 'S'); A.deepEqual(P.hands(at('Deal')).S, ['A95', 'A32', 'AJ84', 'QJ6']); A.equal(P.getDD(d.games[0])[0][2], 10); A.equal(E.tricks(d, 0).tricks.flat().map(x => x.c).join(), cards); A.equal(E.tricks(d, 0).won, 2);
A.ok(P.write(d).includes('South should duck. E-W can beat it; NS are vul. NORTH leads east.')); E.turn(d, 0, 3, true); A.equal(P.write(d), before); // full circle is exact
E.turn(d, 0, 1, false); E.renumber(d); A.equal(P.get(d, 0, 'Board'), '12');
// card play edits keep marks and notes
const X = '[Board "1"]\n[Dealer "N"]\n[Deal "N:AK2.AK2.AK32.432 543.543.654.8765 QJ76.QJ76.QJ7.AK T98.T98.T98.QJT9"]\n[Declarer "S"]\n[Contract "3NT"]\n[Auction "N"]\n1NT Pass 3NT AP\n[Play "W"]\nCQ! =1= C2 C5 CA\n*\n{Good lead}\n[Event2 "x"]\n\n'; d = P.parse(X); t = E.tricks(d, 0); A.equal(t.turn, 'S'); E.setTricks(d, 0, 'W', [...t.tricks, [{s: 'S', c: 'SQ'}, {s: 'W', c: 'ST'}]]); let w = P.write(d); A.ok(w.includes('CQ! =1= C2 C5 CA\nST -  -  SQ\n*\n{Good lead}\n[Event2')); A.deepEqual(E.tricks(P.parse(w), 0).tricks[1].map(x => x.c), ['SQ', 'ST']);
d = P.parse(X.replace(/\[Play[\s\S]*lead\}\n/, '')); E.setTricks(d, 0, 'W', [[{s: 'W', c: 'CQ'}]]); w = P.write(d); A.ok(/AP\n\[Play "W"\]\nCQ[\s\S]*\*\n\[Event2 "x"\]\n\n$/.test(w), w);
const s = E.shares(16); for (const x of 'NESW') A.equal(s.filter(y => y === x).length, 4);
const two = E.fromLIN('qx|o1|md|1SAK,SQJ,ST9|sv|o|nt|^^@2Hello there|qx|c1|md|1SAK,SQJ,ST9|sv|o|mb|1S|'); A.equal(two.games.length, 2); A.equal(P.get(two, 1, 'Room'), 'Closed');
console.log('All good');
