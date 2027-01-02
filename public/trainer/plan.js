// Puts a whole line of play into words, from the solver's own plan. Plan.steps(north, south, need, v) gives one sentence or two for each trick of the main line.
// led: the first lead, as [hand, block, card], when it was a good one that the student already made.
// It follows every way the defenders' cards can fall. What most of them call for is the main line, and the others come first ("If East shows out, ... Otherwise, ...").
const Plan = (() => {
  const S = Suit, SIDE = { N: 'dummy', S: 'your hand' }, NAME = { W: 'West', E: 'East' }, other = h => h === 'N' ? 'S' : 'N', last = a => a[a.length - 1], up = t => t[0].toUpperCase() + t.slice(1);
  const ranks = (x, h) => h === 'N' ? x.pos.ranksN : x.pos.ranksS, lowest = (x, h) => S.lowest(h === 'N' ? x.pos.st.n : x.pos.st.s);
  const small = (x, h, b) => b > 0 && b === lowest(x, h) && '8765432'.includes(last(ranks(x, h)[b])), word = (x, h, b) => b < 0 ? '' : small(x, h, b) ? 'low' : b === lowest(x, h) && b > 0 ? last(ranks(x, h)[b]) : ranks(x, h)[b][0], the = w => w === 'low' ? 'low' : `the ${w}`, use = (x, h, b) => { const r = ranks(x, h)[b]; return b === lowest(x, h) && b > 0 ? last(r) : r[0]; };
  const gang = (x, b) => { const r = x.pos.ranksG[b]; return b === x.pos.ranksG.length - 1 && !'AKQJ'.includes(r[0]) ? 'low' : r.length < 4 ? r.join(' or ') : `${r[0]} to ${last(r)}`; };

  // Enough winners on top to claim, as there are always entries
  const claim = (x, need) => { const { st } = x.pos, n = h => S.blocks(h === 'N' ? st.n : st.s).includes(0) ? ranks(x, h)[0].length : 0; return Math.min(n('N') + n('S'), Math.max(st.nT, st.sT)) >= need; };
  const list = (c, w) => { c = c.split(' or '); return c.length < 2 ? c[0] : c.slice(0, -1).join(', ') + ` ${w} ` + last(c); };

  // One trick of the plan from one position: what to lead, what to play third, and every way it can go
  function trick(x, led) {
    const { st } = x.pos, [h, i] = led || S.leadChoice(st, x.need, x.R), o = other(h), two = h === 'S' ? 'W' : 'E', four = two === 'W' ? 'E' : 'W', oks = S.moves(st).map(a => [a, S.secondOk(st, h, a)]), plain = Array.from({ length: st.W }, (_, w) => Math.max(...oks.filter(q => q[1](w)).map(q => q[0]))), mine = S.blocks(h === 'N' ? st.s : st.n).filter(t => t >= 0), third = [], outs = [];
    for (const a of S.moves(st)) {
      const ok = S.secondOk(st, h, a); let w2 = 0; for (let w = 0; w < st.W; w++) if (x.p[w] && S.has(x.R, w) && ok(w)) w2 += x.p[w]; if (!w2) continue;
      const t = mine.length ? S.thirdChoice(st, h, i, a, x.need, x.R) : -1; third.push({ a, t, p: w2 }); const us = Math.min(i, t < 0 ? 99 : t), ways = [];
      for (const b of S.moves(st)) {
        const W = h === 'N' ? b : a, E = h === 'N' ? a : b; if (a < 0 && b < 0 || W === E && st.g[W] < 2) continue; ways.push([b, W, E, S.step(st, h === 'N' ? i : t, h === 'N' ? t : i, W, E)]);
      }
      // A defender normally follows low, and fourth hand wins as cheaply as it can. Anything else is possible but rare.
      const normal = Array.from({ length: st.W }, (_, w) => { const can = ways.filter(y => y[3].map[w] >= 0).map(y => y[0]), win = a >= 0 && a < us ? [] : can.filter(b => b >= 0 && b < us); return Math.max(...(win.length ? win : can)); });
      for (const [b, W, E, r] of ways) {
        const p = new Float64Array(r.nx.W); let sum = 0, all = 0; const R2 = S.carry(st, r, x.need, x.R);
        for (let w = 0; w < st.W; w++) if (x.p[w] && r.map[w] >= 0) { const q = x.p[w] * (a === plain[w] ? 1 : .05) * (b === normal[w] ? 1 : .05); all += q; if (S.has(x.R, w)) { p[r.map[w]] += q; sum += q; } } if (!all) continue;
        const ev = { won: r.won, [two]: a < 0 ? null : gang(x, a), [four]: b < 0 ? null : gang(x, b) }, need = x.need - r.won, left = Math.max(r.nx.nT, r.nx.sT), y = { ev, sum: sum || all, dead: !sum, need, R: R2, p, gone: new Set([...x.gone, ev.W, ev.E].filter(c => c && c !== 'low')), out: new Set([...x.out, ...(a < 0 ? [two] : []), ...(b < 0 ? [four] : [])]) };
        if (!y.dead) { if (need <= 0) y.end = 'made'; else if (!r.nx.gT) y.end = 'rest'; else { const drop = (s, c) => c ? s.replace(c, '') : s, c1 = use(x, h, i), c3 = t < 0 ? '' : use(x, o, t); let miss = x.miss; for (const q of [a, b]) if (q >= 0) miss = drop(miss, [...x.pos.ranksG[q]].reverse().find(c => miss.includes(c))); y.n = drop(x.n, h === 'N' ? c1 : c3); y.s = drop(x.s, h === 'N' ? c3 : c1); y.miss = miss; y.pos = S.setup(y.n, y.s, miss); if (claim(y, need)) y.end = 'rest'; } if (y.end !== 'made' && !left) y.dead = true; }
        outs.push(y);
      }
    }
    // in words
    const usual = third.filter(q => q.a >= 0).sort((p, q) => q.a - p.a)[0] || third[0], lw = led && led[2] && !small(x, h, i) ? led[2] : word(x, h, i), t = usual.t, tw = word(x, o, t), from = SIDE[h], T = t < 0 ? 99 : t, varied = third.some(q => q.t !== t && q.t >= 0), deep = tw !== 'low' && T < i && T > 0; let text;
    if (i === 0) text = `cash the ${lw}${tw && tw !== 'low' && 'AKQJT'.includes(tw) ? `, playing the ${tw} under it` : ''}`;
    else if (T === 0 && !varied && !'AKQJT'.includes(lw)) text = `cash the ${tw}`;
    else if (T === 0) text = lw === 'low' ? `lead low from ${from} to the ${tw}` : `lead the ${lw} from ${from} and overtake it with the ${tw}`;
    else if (t < 0) text = `lead ${the(lw)} from ${from}`;
    else if (deep) text = `lead ${the(lw)} from ${from} and ${x.pos.ranksG.length && ranks(x, o).some((r, b) => r.length && b < T && S.blocks(o === 'N' ? st.n : st.s).includes(b)) ? `finesse the ${tw}` : `put in the ${tw}`}`;
    else text = lw === 'low' ? 'duck, playing low from both hands' : `lead the ${lw} from ${from} and let it run`;
    const sons = []; for (const q of third) { if (q.t === t || q.t < 0) continue; const beats = q.a < 0 || q.t <= q.a, v = word(x, o, q.t); if (!beats && v === 'low') continue; const c = q.a < 0 ? '' : gang(x, q.a), f = sons.find(y => y.v === v); if (f) f.c.push(c); else sons.push({ v, c: [c] }); }
    const notes = sons.map(y => { const c = y.c.filter(c => c && c !== 'low'), why = [...(c.length ? [`plays the ${list(c.join(' or '), 'or')}`] : []), ...(y.c.includes('low') ? ['plays low'] : []), ...(y.c.includes('') ? ['shows out'] : [])].join(' or '); return `If ${NAME[two]} ${why}, play ${the(y.v)} instead`; });
    return { text, notes, outs, key: text + '|' + notes.join() };
  }

  // The plainest words that are true of every position in A and of none in B
  function when(A, B, plain) {
    if (!B.length) return ''; const both = [...A, ...B], cards = [...new Set(both.flatMap(x => [...x.gone]))].filter(c => c.length < 12), tests = [['it wins', x => x.ev.won], ['it loses', x => !x.ev.won], ['both defenders follow', x => x.ev.W !== null && x.ev.E !== null], ['West shows out', x => x.ev.W === null], ['East shows out', x => x.ev.E === null], ['a defender shows out', x => x.ev.W === null || x.ev.E === null]];
    for (const c of cards) { const n = c.split(' or ').length; if (n === 2) tests.push([`the ${list(c, 'and')} fall together`, x => x.ev.W === c && x.ev.E === c]); tests.push([`the ${list(c, 'or')} appears`, x => x.ev.W === c || x.ev.E === c], [`West plays the ${list(c, 'or')}`, x => x.ev.W === c], [`East plays the ${list(c, 'or')}`, x => x.ev.E === c], [n > 1 ? `${n > 2 ? 'none' : 'neither'} of the ${list(c, 'and')} has appeared` : `the ${c} hasn’t appeared`, x => !x.gone.has(c)], [`the ${list(c, 'or')} has gone`, x => x.gone.has(c)]); }
    tests.push(['West is out of the suit', x => x.out.has('W')], ['East is out of the suit', x => x.out.has('E')]);
    const fits = f => A.every(f) && !B.some(f), one = tests.find(t => fits(t[1])); if (one) return one[0]; if (plain) return null; const good = tests.filter(t => A.every(t[1])); for (const p of good) for (const q of good) if (p !== q && fits(x => p[1](x) && q[1](x))) { const m = [p[0], q[0]].map(t => /^the (\S) hasn’t appeared$/.exec(t)); return m[0] && m[1] ? `neither the ${m[0][1]} nor the ${m[1][1]} has appeared` : `${p[0]} and ${q[0]}`; } return null;
  }

  function steps(n, s, need, v, led, most = 3) {
    const pos = S.setup(n, s), out = []; let front = [{ pos, n, s, miss: pos.ranksG.flat().join(''), need, R: v, p: pos.p, gone: new Set(), out: new Set(), ev: null, sum: 1 }]; const size = l => l.reduce((a, x) => a + x.sum, 0);
    while (front.length) {
      const sets = new Map(); for (const x of front) { let k; if (x.dead) k = 'dead'; else if (x.end) k = x.end; else { x.t = trick(x, out.length ? null : led); k = x.t.key; } (sets.get(k) || sets.set(k, []).get(k)).push(x); }
      const made = sets.get('made') || [], dead = sets.get('dead') || [], rest = sets.get('rest') || [], live = [...sets].filter(([k]) => !['dead', 'made', 'rest'].includes(k)).map(x => x[1]).sort((a, b) => size(b) - size(a));
      if (!live.length) { if (rest.length) { const w = when(rest, dead, true); out.push(up(`${w ? `if ${w}, ` : ''}cash your winners.`)); } break; }
      if (out.length >= most) { out.push('After that, it depends on the cards you’ve seen.'); break; }
      const main = live[0], others = l => [...live, rest].filter(y => y !== l).flat(), say = [], side = [...live.slice(1)]; let missed = 0; if (rest.length) { const c = when(rest, others(rest)); if (c) say.push(`If ${c}, cash your winners.`); else missed++; }
      for (const l of side) { const c = say.length < 2 && when(l, others(l)); if (c) say.push(`If ${c}, ${l[0].t.text}.`); else missed++; }
      const c0 = when(main, [...others(main), ...dead], true) || (say.length || missed ? null : ''), lead = !out.length ? '' : c0 && (!say.length || missed) ? `if ${c0}, ` : missed ? 'most often, ' : say.length ? 'otherwise, ' : c0 ? `if ${c0}, ` : 'then ';
      out.push([...say, up(`${lead}${main[0].t.text}.`), ...main[0].t.notes.map(t => t + '.')].join(' ')); front = main.flatMap(x => x.t.outs);
    }
    // "Cash the A. Then cash the K." is one step
    for (let i = out.length - 1; i > 0; i--) { const a = /^Cash the ([^.,]+)\.$/.exec(out[i - 1]), b = /^Then cash the ([^.,]+)\.$/.exec(out[i]); if (a && b) out.splice(i - 1, 2, `Cash the ${a[1]}, then the ${b[1]}.`); }
    return out;
  }
  return { steps };
})();
