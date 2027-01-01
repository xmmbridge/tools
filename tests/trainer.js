// Plays thousands of hands: best play must always make the target, and any worse play must always fail.
const fs = require('fs'), rd = f => fs.readFileSync(__dirname + '/../public/' + f, 'utf8'), {Trainer, Suit} = new Function(rd('suits/solver.js') + rd('trainer/engine.js') + ';return {Trainer,Suit}')();
let x = 11; const r = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; let list = [['AJT', '432', 2], ['AJ956', 'QT432', 5], ['KQT92', '76543', 4], ['AQ932', 'KT54', 5], ['AT42', '953', 2], ['K92', 'T8543', 3], ['', 'AQT98', 4]];
try { list = list.concat(new Function(rd('trainer/questions.js') + ';return QUESTIONS')().flat().filter((_, i) => i % 3 === 0).map(q => { const [a, b, c] = q.split(' '); return [a, b, +c]; })); } catch (e) { if (e.code !== 'ENOENT') throw e; }
let games = 0, right = 0, wrong = 0, bad = 0, slow = 0, full = 0; const die = (...a) => { bad++; if (bad < 12) console.log(...a); };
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
  if (g.mistake) { if (!g.replay.made) die('replay fails', n, s, need, g.W, g.E, JSON.stringify(g.replay)); else full++; }
}
// A player who always follows the advice
for (const [n, s, need] of list) { const P = new Map(); for (let k = 0; k < 4; k++) { Suit.reset(); const seedy = x; let fix = [], g; for (let tries = 0; tries < 40; tries++) { x = seedy; g = Trainer.game(n, s, need, r); let m = 0; while (!g.over && !g.mistake) { const f = fix[m++]; if (f) while (g.turn !== f.h) g.cross(); g.lead(f ? f.c : g[g.turn].slice(-1)); if (g.mistake) { fix[m - 1] = {h: g.mistake.hand, c: g.mistake.better}; fix.length = m; break; } const o = g.now.h === 'N' ? 'S' : 'N', q = fix[m - 1]?.t; const c = q && g[o].includes(q) ? q : g[o].slice(-1); g.follow(c); if (g.mistake) { fix[m - 1] = {h: fix[m - 1]?.h || g.tricks.at(-1).h, c: g.tricks.at(-1)[g.tricks.at(-1).h], t: g.mistake.better}; fix.length = m; break; } } if (g.over && !g.mistake) break; } if (!(g.over === 'made' && !g.mistake)) die('advice loops', n, s, need, JSON.stringify(fix)); else right++; } }
console.log('suits', list.length, 'games', games, 'right', right, 'wrong', wrong, 'replays', full, 'slowest trick ms', slow); console.log(bad ? 'FAILED ' + bad : 'All good'); process.exitCode = bad ? 1 : 0;
