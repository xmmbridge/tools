// Runs the solver away from the page, so the screen never freezes.
importScripts('solver.js');
const LIMIT = 15000, {AVG, at} = Suit;
const last = a => a[a.length - 1];
const side = (pos, h) => h === 'N' ? pos.ranksN : pos.ranksS, other = h => h === 'N' ? 'S' : 'N';
const lowBlock = (pos, h) => Suit.lowest(h === 'N' ? pos.st.n : pos.st.s);

// Some cards of one opposing block: "(K or Q)", "(2 of K Q J)", or x for small ones
function some(cards, k, tail) {
  if (!k) return ''; if (tail && !'AKQJ'.includes(cards[0])) return Array(k).fill('x').join(' ');
  return k === cards.length ? cards.join(' ') : k === 1 ? `(${cards.join(' or ')})` : `(${k} of ${cards.join(' ')})`;
}
function layouts(pos, v, v2, at0 = {}) { // at0: cards whose place is known
  const {st, p, ranksG} = pos, g = st.g.length, out = [], sides = ranksG.map(r => ({W: r.filter(c => at0[c] === 'W'), E: r.filter(c => at0[c] === 'E'), free: r.filter(c => !at0[c])}));
  for (let w = 0; w < st.W; w++) {
    if (!p[w]) continue; const W = [], E = []; for (let i = 0; i < g; i++) { const k = Suit.west(st, w, i), s = sides[i]; W.push(...s.W, some(s.free, k - s.W.length, i === g - 1)); E.push(...s.E, some(s.free, st.g[i] - k - s.E.length, i === g - 1)); }
    out.push({w: W.filter(Boolean).join(' ') || '–', e: E.filter(Boolean).join(' ') || '–', p: p[w], r: at(v, w), ...(v2 ? {b: at(v2, w)} : {})});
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

// The cards a defender could be playing from a block, and the one to take as played: a card known to be there, if any, as that gives least away
const from = (pos, b, s, at0, gone) => b < 0 ? [] : pos.ranksG[b].filter(c => c !== gone && (!at0[c] || at0[c] === s)), played = (cards, s, at0) => cards.find(c => at0[c] === s) || last(cards);

// One trick of the plan, with every play the defenders could make
function trick(d) {
  const at0 = d.clues && d.clues.at || {}, pos = Suit.setup(d.n, d.s, d.miss, d.alive ? undefined : d.clues), {st} = pos, {R, first, need} = d, alive = d.alive || Uint8Array.from(pos.p, x => x > 0 ? 1 : 0), opts = [];
  const [h, i] = first ? [first.h, first.i] : Suit.leadChoice(st, need, R), L = h === 'N', drop = (s, c) => c ? s.replace(c, '') : s, two = L ? 'E' : 'W', four = L ? 'W' : 'E';
  for (const a of Suit.moves(st)) {
    const ok = Suit.secondOk(st, h, a); if (!alive.some((x, w) => x && ok(w))) continue;
    const t = first && a === st.g.length - 1 ? first.t : Suit.thirdChoice(st, h, i, a, need, R), mine = name(pos, h, i, t), first2 = from(pos, a, two, at0), c2 = a < 0 ? '' : played(first2, two, at0), ends = [];
    for (const b of Suit.moves(st)) {
      const W = L ? b : a, E = L ? a : b; if ((a < 0 && b < 0) || (W === E && st.g[W] < 2)) continue;
      const q = Suit.step(st, L ? i : t, L ? t : i, W, E), next = new Uint8Array(q.nx.W); let live = false;
      for (let w = 0; w < st.W; w++) if (alive[w] && q.map[w] >= 0) { next[q.map[w]] = 1; live = true; } if (!live) continue;
      const cards = b < 0 ? null : from(pos, b, four, at0, c2), miss = drop(drop(d.miss, c2), b < 0 ? '' : played(cards, four, at0));
      const n = drop(d.n, L ? mine.c : mine.t), s = drop(d.s, L ? mine.t : mine.c), R2 = Suit.carry(st, q, need, R), left = need === AVG ? AVG : need - q.won, top = Math.max(n.length, s.length);
      const hope = next.some((x, w) => x && at(R2, w) > 0);
      const end = left !== AVG && left <= 0 ? 'made' : !miss ? (left === AVG || top >= left ? 'rest' : 'down') : !top ? (left === AVG ? 'over' : 'down') : left !== AVG && !hope ? 'down' : '';
      ends.push({cards, won: q.won, end, top, next: {n, s, miss, need: left, R: R2, alive: next, clues: d.clues}});
    }
    if (ends.length) opts.push({cards: a < 0 ? null : first2, play: mine.t, ends});
  }
  return {lead: name(pos, h, i, first ? first.t : -1), opts};
}

// The user's own line: its odds against the best line, and the choices at one point in it.
// path: what has happened on the way there, as [second hand's block, partner's block, fourth hand's block] for each trick
function mine(d) {
  const at0 = d.clues && d.clues.at || {}, pos0 = Suit.setup(d.n, d.s, undefined, d.clues), good = Suit.best(pos0, d.need), own = Suit.pick(pos0.p, Suit.following(pos0.st, d.need, d.tree)), rep = r => 'AKQJT'.includes(r[0]) ? r[0] : last(r), drop = (s, c) => c ? s.replace(c, '') : s;
  const out = {p: own.p, best: good.p, rows: layouts(pos0, own.v, good.v, at0)}; let {n, s, need, tree: node} = d, miss = pos0.ranksG.flat().join(''), pos = pos0, alive = Uint8Array.from(pos0.p, x => x > 0 ? 1 : 0), R = own.v, won = 0; const past = [];
  const who = (h, a, b) => h === 'N' ? [b, a] : [a, b]; // West's block, East's block
  for (const [a, t, b] of d.path) {
    const [h, i] = node.lead, [W, E] = who(h, a, b), two = h === 'N' ? 'E' : 'W', four = h === 'N' ? 'W' : 'E', c = rep(side(pos, h)[i]), c3 = t < 0 ? '' : rep(side(pos, other(h))[t]), f2 = from(pos, a, two, at0), c2 = a < 0 ? '' : played(f2, two, at0), f4 = from(pos, b, four, at0, c2), r = Suit.step(pos.st, h === 'N' ? i : t, h === 'N' ? t : i, W, E);
    past.push({h, c, t: c3, two: a < 0 ? null : f2, four: b < 0 ? null : f4, won: r.won}); const next = new Uint8Array(r.nx.W); for (let w = 0; w < pos.st.W; w++) if (alive[w] && r.map[w] >= 0) next[r.map[w]] = 1;
    R = Suit.carry(pos.st, r, need, R); need = need === AVG ? AVG : need - r.won; won += r.won; n = drop(n, h === 'N' ? c : c3); s = drop(s, h === 'N' ? c3 : c); miss = drop(drop(miss, c2), b < 0 ? '' : played(f4, four, at0)); alive = next; pos = Suit.setup(n, s, miss); node = node.next && node.next[a + ',' + t + ',' + b] || {};
  }
  const {st} = pos, leads = Suit.leads(st).map(([h, i]) => ({h, i, c: rep(side(pos, h)[i])})), bl = Suit.leadChoice(st, need, R), view = {past, won, leads, lead: node.lead || null, best: {h: bl[0], i: bl[1], c: rep(side(pos, bl[0])[bl[1]])}, seconds: [], outs: []};
  if (node.lead) {
    const [h, i] = node.lead, o = other(h), two = h === 'N' ? 'E' : 'W', four = h === 'N' ? 'W' : 'E', mineT = Suit.blocks(h === 'N' ? st.s : st.n).filter(t => t >= 0);
    for (const a of Suit.moves(st)) {
      const ok = Suit.secondOk(st, h, a); if (!alive.some((x, w) => x && ok(w))) continue;
      const set = node.third && node.third[a], f2 = from(pos, a, two, at0), c2 = a < 0 ? '' : played(f2, two, at0), best = mineT.length ? Suit.thirdChoice(st, h, i, a, need, R) : -1, t = set === undefined ? best : set;
      view.seconds.push({a, cards: a < 0 ? null : f2, opts: mineT.map(x => ({t: x, c: rep(side(pos, o)[x])})), set: set === undefined ? null : set, best});
      for (const b of Suit.moves(st)) {
        const [W, E] = who(h, a, b); if (a < 0 && b < 0 || W === E && st.g[W] < 2) continue; const r = Suit.step(st, h === 'N' ? i : t, h === 'N' ? t : i, W, E), live = alive.some((x, w) => x && r.map[w] >= 0); if (!live) continue;
        const left = need === AVG ? AVG : need - r.won, top = Math.max(r.nx.nT, r.nx.sT), end = left !== AVG && left <= 0 ? 'made' : !top ? 'over' : !r.nx.gT ? 'rest' : left !== AVG && left > top ? 'down' : '', k = a + ',' + t + ',' + b;
        view.outs.push({a, t, b, two: a < 0 ? null : f2, four: b < 0 ? null : from(pos, b, four, at0, c2), won: r.won, end, set: !!(node.next && node.next[k] && node.next[k].lead)});
      }
    }
  }
  return {...out, view};
}

onmessage = ({data: d}) => {
  try {
    if (d.type === 'solve' && Suit.setup(d.n, d.s, undefined, d.clues).p.every(x => !x)) postMessage({type: 'clash'});
    else if (d.type === 'mine') { Suit.begin(LIMIT * 2); postMessage({id: d.id, type: 'mine', ...mine(d)}); }
    else if (d.type === 'solve') {
      const pos = Suit.setup(d.n, d.s, undefined, d.clues), top = Math.max(d.n.length, d.s.length);
      for (const need of [...Array.from({length: top}, (_, k) => top - k), AVG]) { let p = null; try { Suit.begin(LIMIT); p = Suit.best(pos, need).p; } catch (e) { if (!(e instanceof Suit.TooBig)) throw e; } postMessage({type: 'row', need, p}); }
      postMessage({type: 'done'});
    } else if (d.type === 'lines') {
      const pos = Suit.setup(d.n, d.s, undefined, d.clues), seen = new Set(), out = []; Suit.begin(LIMIT * 2);
      const all = Suit.lines(pos, d.need).map(l => ({...l, t3: l.t, t: name(pos, l.h, l.i, l.t)})), plain = l => (l.t.under ? 2 : 0) + (l.i === 0 ? 0 : 1);
      all.sort((a, b) => Math.abs(a.p - b.p) > 1e-9 ? b.p - a.p : plain(a) - plain(b));
      for (const l of all) { const t = l.t, key = t.cash ? t.cash + '/' + t.under : t.h + t.c + t.t; if (seen.has(key) || (out.length && l.p < 5e-5)) continue; seen.add(key); out.push({text: t, p: l.p, R: l.v, first: {h: l.h, i: l.i, t: l.t3}, layouts: layouts(pos, l.v, null, d.clues && d.clues.at || {})}); }
      postMessage({id: d.id, type: 'lines', lines: out, miss: pos.ranksG.flat().join(''), small: last(pos.ranksG) || []});
    } else { Suit.begin(LIMIT * 2); postMessage({id: d.id, type: 'trick', trick: trick(d)}); }
  } catch (e) { postMessage({id: d.id, type: d.type === 'mine' ? 'mine' : 'error', slow: e instanceof Suit.TooBig}); if (!(e instanceof Suit.TooBig)) throw e; }
};
