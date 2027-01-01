// Plays thousands of hands: best play must always make the target, and any worse play must always fail.
const fs = require('fs'), rd = f => fs.readFileSync(__dirname + '/../public/' + f, 'utf8'), {Trainer, Suit} = new Function(rd('suits/solver.js') + rd('trainer/engine.js') + ';return {Trainer,Suit}')();
let x = 11; const r = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; let list = [['AJT', '432', 2], ['AJ956', 'QT432', 5], ['KQT92', '76543', 4], ['AQ932', 'KT54', 5], ['AT42', '953', 2], ['K92', 'T8543', 3], ['', 'AQT98', 4], ['K87654', 'J932', 5]];
try { list = list.concat(new Function(rd('trainer/questions.js') + ';return QUESTIONS')().flat().filter((_, i) => i % 3 === 0).map(q => { const [a, b, c] = q.split(' '); return [a, b, +c]; })); } catch (e) { if (e.code !== 'ENOENT') throw e; }
let games = 0, right = 0, wrong = 0, bad = 0, slow = 0, full = 0, lost = 0; const die = (...a) => { bad++; if (bad < 12) console.log(...a); };
for (const [n, s, need] of list) for (let k = 0; k < 10; k++) {
  Suit.reset(); let g, log = []; try { g = Trainer.game(n, s, need, r); const smart = k % 2 === 0;
    while (!g.over) {
      const t0 = Date.now(); if (r() < .4) g.cross(); let ch;
      // the good player asks the engine's own advice, by trying each card on a copy of the game: too slow, so it retries until no mistake
      ch = [...g[g.turn]][Math.floor(r() * g[g.turn].length)]; log.push(g.turn + ch); log.push(g.lead(ch)); const o = g[g.now.h === 'N' ? 'S' : 'N'], c3 = o ? o[Math.floor(r() * o.length)] : ''; log.push(c3); const T = g.follow(c3); log.push(T.by); slow = Math.max(slow, Date.now() - t0); }
  } catch (e) { die('crash', n, s, need, log.join(' '), e.message); continue; }
  games++; const ok = !g.mistake; ok ? right++ : wrong++; if (ok !== (g.over === 'made')) die('result', n, s, need, g.over, JSON.stringify(g.mistake), log.join(' '));
  if (ok !== (g.yours > g.best - 1e-9)) die('odds', n, s, g.yours, g.best);
  const all = [n, s, g.W, g.E].join(''); if (all.length !== 13 || new Set(all).size !== 13) die('cards', n, s, g.W, g.E); for (const T of g.tricks) if (T.W && !g.W.includes(T.W) || T.E && !g.E.includes(T.E)) die('played', n, s);
  const seen = {W: g.W, E: g.E}; for (const T of g.tricks) for (const d of 'WE') { if (!T[d] && seen[d]) die('revoke', n, s, log.join(' ')); seen[d] = seen[d].replace(T[d] || '-', ''); }
  if (g.mistake && !g.replay) lost++; else if (g.mistake) { if (!g.replay.made) die('replay fails', n, s, need, g.W, g.E, JSON.stringify(g.replay)); else full++; }
}
// Replay the same hand with the advised card: it must be accepted, until the whole suit is played right.
const mk = s => () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; let advised = 0;
for (const [i, [n, s, need]] of list.entries()) for (let k = 0; k < 20; k++) { if (k === 0) Suit.reset(); const seed = 1000 + i * 131 + k * 7919; let plan = [], last = '';
  for (let round = 0; round < 15; round++) { const g = Trainer.game(n, s, need, mk(seed)), you = mk(seed + 1 + round); let j = 0;
    while (!g.over) { const p = plan[j] || (plan[j] = {}); if (p.h) while (g.turn !== p.h) g.cross(); else if (you() < .4) g.cross(); p.h = g.turn; p.c ??= [...g[g.turn]][Math.floor(you() * g[g.turn].length)]; g.lead(p.c); if (g.mistake) break; const o = g[g.now.h === 'N' ? 'S' : 'N']; if (!o) p.t = ''; p.t ??= o[Math.floor(you() * o.length)]; g.follow(p.t); if (g.mistake) break; j++; }
    if (!g.mistake) break; const m = g.mistake, key = m.trick + m.part; advised++; if (key === last) { die('advice rejected', n, s, need, JSON.stringify(plan), JSON.stringify(m)); break; } last = key; plan = plan.slice(0, m.trick); if (m.part === 'lead') plan[m.trick - 1] = {h: m.hand, c: m.better}; else plan[m.trick - 1].t = m.better; } }
console.log('advice followed', advised);
console.log('suits', list.length, 'games', games, 'right', right, 'wrong', wrong, 'replays', full, 'without replay', lost, 'slowest trick ms', slow); console.log(bad ? 'FAILED ' + bad : 'All good'); process.exitCode = bad ? 1 : 0;
