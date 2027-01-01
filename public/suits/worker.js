// Runs the solver away from the page, so the screen never freezes.
importScripts('solver.js');
const LIMIT = 15000, {AVG, at} = Suit;
const last = a => a[a.length - 1], nm = c => c === 'T' ? '10' : c;
const side = (pos, h) => h === 'N' ? pos.ranksN : pos.ranksS, other = h => h === 'N' ? 'S' : 'N';
const lowBlock = (pos, h) => Suit.lowest(h === 'N' ? pos.st.n : pos.st.s);

// Some cards of one opposing block: "(K or Q)", "(2 of K Q J)", or x for small ones
function some(cards, k, tail) {
  if (!k) return ''; if (tail && !'AKQJ'.includes(cards[0])) return Array(k).fill('x').join(' ');
  const n = cards.map(nm); return k === n.length ? n.join(' ') : k === 1 ? `(${n.join(' or ')})` : `(${k} of ${n.join(' ')})`;
}
function layouts(pos, v) {
  const {st, p, ranksG} = pos, g = st.g.length, out = [];
  for (let w = 0; w < st.W; w++) {
    const W = [], E = []; for (let i = 0; i < g; i++) { const k = Suit.west(st, w, i); W.push(some(ranksG[i], k, i === g - 1)); E.push(some(ranksG[i], st.g[i] - k, i === g - 1)); }
    out.push({w: W.filter(Boolean).join(' ') || '–', e: E.filter(Boolean).join(' ') || '–', p: p[w], r: at(v, w)});
  }
  return out.sort((a, b) => b.p - a.p);
}
// Names the cards for a lead from block i and partner's card from block t. Cards in a block are equals:
// show the top one when it is meant to win, otherwise the smallest.
function name(pos, h, i, t) {
  const o = other(h), low = i === lowBlock(pos, h) && i > 0, tlow = t < 0 || t === lowBlock(pos, o), top = !low;
  const c = top ? side(pos, h)[i][0] : last(side(pos, h)[i]), p = t < 0 ? '' : t === 0 && i > 0 ? side(pos, o)[0][0] : last(side(pos, o)[t]);
  const cash = i === 0 ? c : t === 0 ? p : '', under = i === 0 ? (tlow ? '' : p) : t === 0 && !low ? c : '';
  return {h, to: o, c, t: p, low, tlow, aim: t >= 0 && t < pos.st.g.length, cash, under};
}

// One trick of the plan, with every play the defenders could make
function trick(d) {
  const pos = Suit.setup(d.n, d.s, d.miss), {st} = pos, {R, first, need} = d, alive = d.alive || new Uint8Array(st.W).fill(1), opts = [];
  const [h, i] = first ? [first.h, first.i] : Suit.leadChoice(st, need, R), L = h === 'N', drop = (s, c) => c ? s.replace(c, '') : s;
  for (const a of Suit.moves(st)) {
    const ok = Suit.secondOk(st, h, a); if (!alive.some((x, w) => x && ok(w))) continue;
    const t = first && a === st.g.length - 1 ? first.t : Suit.thirdChoice(st, h, i, a, need, R), mine = name(pos, h, i, t), c2 = a < 0 ? '' : last(pos.ranksG[a]), ends = [];
    for (const b of Suit.moves(st)) {
      const W = L ? b : a, E = L ? a : b; if ((a < 0 && b < 0) || (W === E && st.g[W] < 2)) continue;
      const q = Suit.step(st, L ? i : t, L ? t : i, W, E), next = new Uint8Array(q.nx.W); let live = false;
      for (let w = 0; w < st.W; w++) if (alive[w] && q.map[w] >= 0) { next[q.map[w]] = 1; live = true; } if (!live) continue;
      const cards = b < 0 ? null : pos.ranksG[b].filter(x => x !== c2), miss = drop(drop(d.miss, c2), b < 0 ? '' : last(cards));
      const n = drop(d.n, L ? mine.c : mine.t), s = drop(d.s, L ? mine.t : mine.c), R2 = Suit.carry(st, q, need, R), left = need === AVG ? AVG : need - q.won, top = Math.max(n.length, s.length);
      const hope = next.some((x, w) => x && at(R2, w) > 0);
      const end = left !== AVG && left <= 0 ? 'made' : !miss ? (left === AVG || top >= left ? 'rest' : 'down') : !top ? (left === AVG ? 'over' : 'down') : left !== AVG && !hope ? 'down' : '';
      ends.push({cards, won: q.won, end, top, next: {n, s, miss, need: left, R: R2, alive: next}});
    }
    if (ends.length) opts.push({cards: a < 0 ? null : pos.ranksG[a], play: mine.t, ends});
  }
  return {lead: name(pos, h, i, first ? first.t : -1), opts};
}

onmessage = ({data: d}) => {
  try {
    if (d.type === 'solve') {
      const pos = Suit.setup(d.n, d.s), top = Math.max(d.n.length, d.s.length);
      for (const need of [...Array.from({length: top}, (_, k) => top - k), AVG]) { let p = null; try { Suit.begin(LIMIT); p = Suit.best(pos, need).p; } catch (e) { if (!(e instanceof Suit.TooBig)) throw e; } postMessage({type: 'row', need, p}); }
      postMessage({type: 'done'});
    } else if (d.type === 'lines') {
      const pos = Suit.setup(d.n, d.s), seen = new Set(), out = []; Suit.begin(LIMIT * 2);
      const all = Suit.lines(pos, d.need).map(l => ({...l, t3: l.t, t: name(pos, l.h, l.i, l.t)})), plain = l => (l.t.under ? 2 : 0) + (l.i === 0 ? 0 : 1);
      all.sort((a, b) => Math.abs(a.p - b.p) > 1e-9 ? b.p - a.p : plain(a) - plain(b));
      for (const l of all) { const t = l.t, key = t.cash ? t.cash + '/' + t.under : t.h + t.c + t.t; if (seen.has(key) || (out.length && l.p < 5e-5)) continue; seen.add(key); out.push({text: t, p: l.p, R: l.v, first: {h: l.h, i: l.i, t: l.t3}, layouts: layouts(pos, l.v)}); }
      postMessage({id: d.id, type: 'lines', lines: out, miss: pos.ranksG.flat().join(''), small: last(pos.ranksG) || []});
    } else { Suit.begin(LIMIT * 2); postMessage({id: d.id, type: 'trick', trick: trick(d)}); }
  } catch (e) { postMessage({id: d.id, type: 'error', slow: e instanceof Suit.TooBig}); if (!(e instanceof Suit.TooBig)) throw e; }
};
