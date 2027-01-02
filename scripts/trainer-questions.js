// Picks the questions for the suit trainer and writes public/trainer/questions.js. Run: node scripts/trainer-questions.js (a few minutes)
// A question is one suit and one target. Its best first play must beat the next sensible one, and that worse play must still work fairly often.
// Near repeats are left out: the same high cards, tricks to lose and first play only come up again when the odds differ by 8% or more.
const fs = require('fs'), dir = __dirname + '/../public/', S = new Function(fs.readFileSync(dir + 'suits/solver.js', 'utf8') + ';return Suit')();
const H = [...'AKQJT9'], HON = 'AKQJT', EACH = +process.argv[2] || 300, SHAPES = [[3, 2], [3, 3], [4, 1], [4, 2], [4, 3], [4, 4], [5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [6, 1], [6, 2], [6, 3], [6, 4], [7, 2], [7, 3]];
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const order = h => [...h].sort((a, b) => S.RANKS.indexOf(a) - S.RANKS.indexOf(b)).join(''), seen = new Set(), pool = [];
for (let m = 0; m < 729; m++) for (const [p, q] of SHAPES) {
  let x = m; const a = [], b = [], low = [...'8765432']; for (const h of H) { const o = x % 3; x = (x / 3) | 0; if (o === 0) a.push(h); if (o === 1) b.push(h); } if (a.length > p || b.length > q) continue;
  while (b.length < q && low.length) b.push(low.pop()); while (a.length < p && low.length) a.push(low.pop()); if (a.length < p || b.length < q) continue; const N = order(a), Q = order(b), key = [N, Q].sort().join(); if (seen.has(key)) continue; seen.add(key);
  S.reset(); S.begin(0); const pos = S.setup(N, Q), high = [N, Q].map(h => [...h].filter(c => H.includes(c)).join('')).sort().join('/');
  let tops = 0; while ((N + Q).includes(S.RANKS[tops])) tops++; // with this many top cards, a lower target is just cashing them
  for (let need = tops + 1; need <= p; need++) {
    const best = S.best(pos, need).p, safe = best > .96; if (best < .25) continue; // safe: the safety plays level, where the best line nearly always works
    // Leave out plays nobody would make: two honours on one trick when a small card would do
    const lines = S.lines(pos, need).filter(l => { const [me, pd] = l.h === 'N' ? [pos.ranksN, pos.ranksS] : [pos.ranksS, pos.ranksN]; const c = me[l.i][0], t = l.t < 0 ? '' : pd[l.t][0], spare = r => r.flat().some(y => !HON.includes(y)); return !(t && HON.includes(c) && HON.includes(t) && (spare(pd) || spare(me))); });
    const next = lines.find(l => l.p < best - .005), gap = next ? best - next.p : 0; if (gap < (safe ? .02 : .05) || next.p < .4 * best || lines[0].p < best - 1e-9) continue;
    const l = lines[0], face = (h, i) => { const r = (h === 'N' ? pos.ranksN : pos.ranksS)[i]; return !r ? '-' : HON.includes(r[0]) ? r[0] : 'x'; };
    pool.push({N, Q, need, best, gap, high, same: [high, p - need, face(l.h, l.i), face(l.h === 'N' ? 'S' : 'N', l.t)].join(), level: safe ? 3 : gap >= .2 ? 0 : gap >= .1 ? 1 : 2});
  }
}
const groups = new Map(); for (const q of shuffle(pool)) (groups.get(q.same) || groups.set(q.same, []).get(q.same)).push(q);
const different = []; for (const g of groups.values()) { let last = -1; for (const q of g.sort((a, b) => a.best - b.best)) if (q.best - last >= .08) { different.push(q); last = q.best; } }
const out = [0, 1, 2, 3].map(level => { // as many different high card holdings as possible
  const list = shuffle(different.filter(q => q.level === level)), used = new Map(), pick = new Set(); for (let most = 1; pick.size < Math.min(EACH, list.length); most++) for (const q of list) { if (pick.size >= EACH) break; if (pick.has(q) || (used.get(q.high) || 0) >= most) continue; used.set(q.high, (used.get(q.high) || 0) + 1); pick.add(q); }
  console.log('level', level, 'different', list.length, 'kept', pick.size, 'high card holdings', used.size, 'most of one', Math.max(...used.values())); return [...pick].sort((a, b) => b.gap - a.gap).map(q => (rnd() < .5 ? [q.N, q.Q] : [q.Q, q.N]).concat(q.need).join(' '));
});
fs.writeFileSync(dir + 'trainer/questions.js', '// Made by scripts/trainer-questions.js. Easy, medium, hard, safety plays: dummy, declarer, tricks needed.\nconst QUESTIONS = ' + JSON.stringify(out).replace(/\],\[/g, '],\n[') + ';\n');
const all = out.flat(), suits = new Map(); for (const q of all) { const [a, b] = q.split(' '), k = [a, b].sort().join(); suits.set(k, (suits.get(k) || 0) + 1); } console.log('suits tried', seen.size, 'possible', pool.length, 'different', different.length, 'kept', all.length, 'from suits', suits.size); for (const o of out) console.log(o.filter((_, i) => i % 50 === 9).join(' | '));
