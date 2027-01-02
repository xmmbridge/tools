// Daily Suit: the day list, Singapore dates, streaks, and that saved moves always play back the same.
const fs = require('fs'), A = require('assert'), rd = f => fs.readFileSync(__dirname + '/../public/' + f, 'utf8');
const {Plan, Explain, Trainer, Suit, D, DAYS, Q} = new Function(rd('suits/solver.js') + rd('trainer/engine.js') + rd('trainer/questions.js') + rd('daily/days.js') + rd('daily/daily.js') + rd('trainer/plan.js') + rd('trainer/explain.js') + ';return {Plan, Explain,Trainer,Suit,D:Daily,DAYS,Q:QUESTIONS}')();
A.equal(DAYS.length, 300); const all = DAYS.map(d => d.split(', ')); all.forEach(d => { A.equal(d.length, 4); d.forEach((q, i) => A(/^[AKQJT2-9-]+ [AKQJT2-9-]+ \d+$/.test(q) || / \d+$/.test(q), q)); }); A.equal(new Set(all.flat()).size, 1200, 'a suit repeats');
// Singapore is 8 hours ahead: midnight there is 16:00 UTC
A.equal(D.today(Date.UTC(2027, 0, 1, 15, 59)), 0); A.equal(D.today(Date.UTC(2027, 0, 1, 16, 0)), 1); A.equal(D.today(Date.UTC(2027, 0, 2, 15, 59, 59)), 1); A.equal(D.today(Date.UTC(2027, 0, 2, 16)), 2); A.equal(D.left(Date.UTC(2027, 0, 2, 15)), 36e5);
A.equal(D.date(1, true), 'Saturday 2 January 2027'.replace('Saturday ', D.date(1, true).includes(',') ? 'Saturday, ' : 'Saturday ')); A.equal(D.weekday(1), 5); A.equal(D.weekday(3), 0);
const day = (on, ...s) => ({on, s, m: []}), days = {1: day(1, 100, 100, 100, 100), 2: day(2, 100, 50, 80, 30), 3: day(4, 1, 1, 1, 1), 4: day(4, 100, 70, 60, 100), 5: day(5, 100, 80)};
A.equal(D.streak(days, 2), 2); A.equal(D.streak(days, 3), 2, 'yesterday still counts'); A.equal(D.streak(days, 4), 1, 'a late day breaks it'); A.equal(D.streak(days, 5), 1); A.equal(D.streak(days, 6), 0);
A.deepEqual([D.week(days, 2).total, D.week(days, 2).played], [660, 2]); A.deepEqual([D.week(days, 5).total, D.week(days, 5).played], [330, 1]);
A.equal(D.level(400), 'Grandmaster'); A.equal(D.level(399), 'Master'); A.equal(D.level(0), 'Novice'); A(D.share(days, 2, 2).includes('#2: 260/400') && D.share(days, 2, 2).includes('🟩🟥🟨🟥 Tournament player\nStreak: 2 days')); A(!D.share(days, 1, 2).includes('Streak'));
let n = 0, right = 0, told = 0; const end = G => JSON.stringify([G.over, G.won, G.yours, G.best, G.W, G.E, G.tricks, G.mistake, D.points(G)]), deal = (d, k) => { const q = D.suits(d)[k], G = Trainer.game(q.n, q.s, q.need, D.dice(d, k)); if (!G[G.turn]) G.turn = G.turn === 'N' ? 'S' : 'N'; return G; };
for (let d = 1; d <= 300; d += 3) for (let k = 0; k < 4; k++) for (let r = 0; r < 3; r++) {
  const G = deal(d, k); let mv = ''; while (!G.over) { if (Math.random() < .35 && G[G.turn === 'N' ? 'S' : 'N']) { G.cross(); mv += '+'; } const c = G[G.turn][Math.floor(Math.random() * G[G.turn].length)]; G.lead(c); const o = G[G.now.h === 'N' ? 'S' : 'N'], c2 = o ? o[Math.floor(Math.random() * o.length)] : ''; G.follow(c2); mv += c + (c2 || '-'); }
  const strip = G => { G.tricks.forEach(t => delete t.moved); return end(G); }; if (r === 2) Suit.reset(); const H = D.redo(deal(d, k), mv); A.equal(strip(H), strip(G), `day ${d} suit ${k} ${mv}`);
  const half = mv.slice(0, 1 + Math.floor(mv.length / 2)), J = D.redo(D.redo(deal(d, k), half), mv.slice(half.length)); A.equal(strip(J), strip(G)); const p = D.points(G); if (G.mistake) { // the layouts behind the two percentages
    const sum = f => G.rows.filter(f).reduce((t, x) => t + x.p, 0), up = G.rows.filter(x => x.best && !x.yours); A(Math.abs(sum(x => x.yours) - G.yours) < 1e-9 && Math.abs(sum(x => x.best) - G.best) < 1e-9, mv); A(up.some(x => x.met) || !G.replay, 'the layout met should be one only the best line wins ' + mv);
    const x = Explain.of(G), good = t => A(/^[A-Z].*\.$/.test(t) && !/undefined|NaN|null|  /.test(t), t); told += / whenever | unless /.test(x.yours.when); [x.mistake, ...x.yours.steps, x.yours.when, ...x.best.steps, x.best.when, x.why].forEach(good);
    const add = f => x.rows.filter(f).reduce((t, r) => t + r.p, 0); A(Math.abs(add(r => r.yours) - G.yours) < 1e-9 && Math.abs(add(r => r.best) - G.best) < 1e-9 && Math.abs(add(() => true) + x.neither - 1) < 1e-6, mv); A.equal(x.rows.filter(r => r.met).length, 1);
    const say = Plan.steps(...G.start, G.need, G.ideal, G.led); A(say.length && say.length < 6 && say.every(t => /^[A-Z].*\.$/.test(t) && !/undefined|NaN|null|  /.test(t)), say.join(' ')); if (G.mistake.trick === 1 && G.mistake.part === 'lead' && /^Lead /.test(say[0])) A(say[0].includes(G.mistake.hand === 'N' ? 'from dummy' : 'from your hand'), say[0] + JSON.stringify(G.mistake));
  }
  A(G.mistake ? p >= 0 && p <= 80 : p === 100); right += p === 100; n++;
}
// A later card counts in the other layouts too: A, K, then low from Q93 doesn't catch the 3-3 breaks, only a J that falls in two rounds
for (let i = 0; i < 20; i++) { const G = Trainer.game('KT', 'AQ932', 5); G.lead('A'); G.follow('T'); G.cross(); G.lead('K'); G.follow('2'); G.turn = 'S'; G.lead('3'); G.follow(''); while (!G.over) { G.lead(G[G.turn][0]); G.follow(''); } A.equal(Explain.of(G).why, 'The best line catches 6 layouts (54.1%), while your line catches 2 layouts (16.1%).'); }
console.log('replayed', n, 'right', right, 'explained in words', told); console.log('All good');
