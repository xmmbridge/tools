// Picks the questions for the suit trainer and writes public/trainer/questions.js. Run: node scripts/trainer-questions.js (a few minutes)
// A question needs a best first play that beats the next sensible one by 5% or more, where the worse play still works fairly often.
const fs = require('fs'), dir = __dirname + '/../public/', {Trainer, Suit: S} = new Function(fs.readFileSync(dir + 'suits/solver.js', 'utf8') + fs.readFileSync(dir + 'trainer/engine.js', 'utf8') + ';return {Trainer,Suit}')();
const H = [...'AKQJT9'], HON = 'AKQJT', SHAPES = [[4, 3], [5, 2], [4, 4], [5, 3], [6, 2], [5, 4], [6, 3], [5, 5], [6, 4], [3, 3], [4, 2]], EACH = +process.argv[2] || 300;
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const order = h => [...h].sort((a, b) => S.RANKS.indexOf(a) - S.RANKS.indexOf(b)).join(''), seen = new Set(), found = [[], [], []];
for (let m = 0; m < 729; m++) for (const [p, q] of SHAPES) {
  let x = m; const a = [], b = [], low = [...'8765432']; for (const h of H) { const o = x % 3; x = (x / 3) | 0; if (o === 0) a.push(h); if (o === 1) b.push(h); } if (a.length > p || b.length > q) continue;
  while (b.length < q && low.length) b.push(low.pop()); while (a.length < p && low.length) a.push(low.pop()); if (a.length < p || b.length < q) continue; const N = order(a), Q = order(b), key = [N, Q].sort().join(); if (seen.has(key)) continue; seen.add(key);
  S.reset(); S.begin(0); const pos = S.setup(N, Q), {st} = pos;
  for (let need = 1; need <= Math.max(p, q); need++) {
    const best = S.best(pos, need).p; if (best < .25 || best > .96) continue;
    // Leave out plays nobody would make: two honours on one trick when a small card would do
    const lines = S.lines(pos, need).filter(l => { const [me, pd] = l.h === 'N' ? [pos.ranksN, pos.ranksS] : [pos.ranksS, pos.ranksN]; const c = me[l.i][0], t = l.t < 0 ? '' : pd[l.t][0], spare = r => r.flat().some(y => !HON.includes(y)); return !(t && HON.includes(c) && HON.includes(t) && (spare(pd) || spare(me))); });
    const next = lines.find(l => l.p < best - .005); if (!next || best - next.p < .05 || next.p < .4 * best || lines[0].p < best - 1e-9) continue;
    const gap = best - next.p; found[gap >= .2 ? 0 : gap >= .1 ? 1 : 2].push({N, Q, need, best, gap, shape: p + '' + q});
  }
}
const honoursOf = q => [q.N, q.Q].map(h => [...h].filter(c => H.includes(c)).join('')).sort().join();
console.log('different honour holdings', found.map(f => new Set(f.map(honoursOf)).size), 'questions at most 2, 3, 4 each', [2, 3, 4].map(l => found.map(f => { const m = new Map(), suits = new Set(); let n = 0; for (const q of f) { const k = honoursOf(q); if (suits.has(q.N + q.Q) || (m.get(k) || 0) >= l) continue; suits.add(q.N + q.Q); m.set(k, (m.get(k) || 0) + 1); n++; } return n; })));
const out = found.map(list => { // spread over shapes and honours, and only ask for each suit once
  const suits = new Set(), honours = new Map(), pick = []; for (const limit of [1, 2, 3, 4]) for (const q of shuffle(list)) { if (pick.length >= EACH) break; const k = honoursOf(q); if (suits.has(q.N + q.Q) || (honours.get(k) || 0) >= limit) continue; suits.add(q.N + q.Q); honours.set(k, (honours.get(k) || 0) + 1); pick.push(q); }
  return pick.sort((a, b) => b.gap - a.gap).map(q => (rnd() < .5 ? [q.N, q.Q] : [q.Q, q.N]).concat(q.need).join(' '));
});
fs.writeFileSync(dir + 'trainer/questions.js', '// Made by scripts/trainer-questions.js. Easy, medium, hard: dummy, declarer, tricks needed.\nconst QUESTIONS = ' + JSON.stringify(out).replace(/\],\[/g, '],\n[') + ';\n');
console.log('suits tried', seen.size, 'possible questions', found.map(f => f.length), 'kept', out.map(o => o.length)); for (const o of out) console.log(o.filter((_, i) => i % 9 === 0).join(' | '));
