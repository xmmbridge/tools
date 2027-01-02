// Suit combination solver. Finds declarer's best plan in one suit against best defence.
//
// Model: declarer sees only the cards played; the defenders see everything and know declarer's plan.
// Entries are unlimited and no other suit matters. A plan is scored by the set of layouts where it works,
// so each position keeps every plan whose set isn't contained in another's.
//
// A position is a run of blocks from high to low: our cards, theirs, ours, theirs ... ours.
// Cards in one block are equals, so only counts matter: n[i], s[i] for us and g[i] for them.
const Suit = (() => {
  const RANKS = 'AKQJT98765432';
  let memo = new Map(), states = new Map(), deadline = 0, ticks = 0;
  class TooBig extends Error {}

  function make(n, s, g) {                       // tidy a position: drop empty blocks and join what they separated
    const N = [n[0]], S = [s[0]], G = [], to = new Array(g.length).fill(-1);
    for (let i = 0; i < g.length; i++) {
      if (g[i] === 0) { N[N.length - 1] += n[i + 1]; S[S.length - 1] += s[i + 1]; continue; }
      if (G.length && N[N.length - 1] + S[S.length - 1] === 0) { G[G.length - 1] += g[i]; to[i] = G.length - 1; N[N.length - 1] = n[i + 1]; S[S.length - 1] = s[i + 1]; continue; }
      G.push(g[i]); to[i] = G.length - 1; N.push(n[i + 1]); S.push(s[i + 1]);
    }
    const key = N.join() + '|' + S.join() + '|' + G.join(); let st = states.get(key);
    if (!st) { const rad = []; let W = 1; for (const x of G) { rad.push(W); W *= x + 1; } st = {n: N, s: S, g: G, key, rad, W, len: (W + 31) >>> 5, maps: new Map(), nT: N.reduce((a, b) => a + b, 0), sT: S.reduce((a, b) => a + b, 0), gT: G.reduce((a, b) => a + b, 0)}; states.set(key, st); }
    return {st, to};
  }
  const west = (st, w, i) => Math.floor(w / st.rad[i]) % (st.g[i] + 1);
  const westTotal = (st, w) => { let t = 0; for (let i = 0; i < st.g.length; i++) t += west(st, w, i); return t; };
  // Can West play from block a and East from block b (-1: void) in layout w?
  const legal = (st, w, a, b) => (a < 0 ? westTotal(st, w) === 0 : west(st, w, a) > 0) && (b < 0 ? westTotal(st, w) === st.gT : west(st, w, b) < st.g[b]);
  const has = (v, w) => (v[w >>> 5] >>> (w & 31)) & 1;
  const set = (v, w) => { v[w >>> 5] |= 1 << (w & 31); };
  // Two kinds of plan value: a bit per layout (target reached or not) or, for need === AVG, tricks per layout.
  const AVG = 'avg';
  const fullFor = (st, need) => need === AVG ? new Uint8Array(st.W).fill(99) : full(st);
  const at = (v, w) => v instanceof Uint8Array ? v[w] : has(v, w);
  const less = (need, won) => need === AVG ? AVG : need - won;
  const full = st => { const v = new Uint32Array(st.len).fill(0xffffffff); if (st.W & 31) v[st.len - 1] = (2 ** (st.W & 31)) - 1; return v; };

  // After one trick: the new position, and where each layout goes (-1: that play isn't possible in it)
  function step(st, ni, sj, a, b) {
    const k = ni * 4096 + sj * 256 + (a + 1) * 16 + b + 1; let r = st.maps.get(k); if (r) return r;
    const n = st.n.slice(), s = st.s.slice(), g = st.g.slice(); if (ni >= 0) n[ni]--; if (sj >= 0) s[sj]--; if (a >= 0) g[a]--; if (b >= 0) g[b]--;
    const {st: nx, to} = make(n, s, g), map = new Int32Array(st.W).fill(-1);
    for (let w = 0; w < st.W; w++) { if (!legal(st, w, a, b)) continue; let x = 0; for (let i = 0; i < g.length; i++) { const c = west(st, w, i) - (i === a ? 1 : 0); if (to[i] >= 0) x += c * nx.rad[to[i]]; } map[w] = x; }
    const us = Math.min(ni < 0 ? 99 : ni, sj < 0 ? 99 : sj), them = Math.min(a < 0 ? 99 : a, b < 0 ? 99 : b);
    r = {nx, map, won: us <= them ? 1 : 0}; st.maps.set(k, r); return r;
  }

  const inside = (a, b) => { if (a instanceof Uint8Array) { for (let i = 0; i < a.length; i++) if (a[i] > b[i]) return false; return true; } for (let i = 0; i < a.length; i++) if (a[i] & ~b[i]) return false; return true; };
  function add(list, v) { for (const u of list) if (inside(v, u)) return; let k = 0; for (const u of list) if (!inside(u, v)) list[k++] = u; list.length = k; list.push(v); }
  function both(A, B) { if (!A) return B; const out = []; for (const a of A) for (const b of B) { const v = new a.constructor(a.length); if (v instanceof Uint8Array) for (let i = 0; i < v.length; i++) v[i] = a[i] < b[i] ? a[i] : b[i]; else for (let i = 0; i < v.length; i++) v[i] = a[i] & b[i]; add(out, v); } if (++ticks % 64 === 0 && deadline && Date.now() > deadline) throw new TooBig(); return out; }
  const blocks = a => { const o = []; for (let i = 0; i < a.length; i++) if (a[i]) o.push(i); return o.length ? o : [-1]; };
  const moves = st => { const o = []; for (let i = 0; i < st.g.length; i++) o.push(i); o.push(-1); return o; };

  // Plans once the lead, second hand's card and third hand's card are on the table
  function fourth(st, lead, li, second, ti, need, next) { // next(b): the user's own plan after fourth hand plays b, if there is one
    let acc = null; const ni = lead === 'N' ? li : ti, sj = lead === 'N' ? ti : li;
    for (const b of moves(st)) {
      const w = lead === 'N' ? b : second, e = lead === 'N' ? second : b; if (w < 0 && e < 0) continue;
      if (w === e && st.g[w] < 2) continue;
      const r = step(st, ni, sj, w, e); if (!r.map.some(x => x >= 0)) continue;
      const list = [];
      for (const p of next ? following(r.nx, less(need, r.won), next(b)) : plans(r.nx, less(need, r.won))) { const v = fullFor(st, need); if (need === AVG) { for (let x = 0; x < st.W; x++) if (r.map[x] >= 0) v[x] = p[r.map[x]] + r.won; } else for (let x = 0; x < st.W; x++) if (r.map[x] >= 0 && !has(p, r.map[x])) v[x >>> 5] &= ~(1 << (x & 31)); add(list, v); }
      acc = both(acc, list);
    }
    return acc || [fullFor(st, need)];
  }
  function third(st, lead, li, second, need) { const out = []; for (const t of blocks(lead === 'N' ? st.s : st.n)) for (const v of fourth(st, lead, li, second, t, need)) add(out, v); return out; }
  function afterLead(st, lead, li, need, fixed) {
    let acc = null;
    for (const a of moves(st)) {
      let any = false; for (let w = 0; w < st.W && !any; w++) any = lead === 'N' ? legalE(st, w, a) : legalW(st, w, a); if (!any) continue;
      acc = both(acc, fixed && fixed.a === a ? fourth(st, lead, li, a, fixed.t, need) : third(st, lead, li, a, need));
    }
    return acc || [fullFor(st, need)];
  }
  const legalW = (st, w, a) => a < 0 ? westTotal(st, w) === 0 : west(st, w, a) > 0;
  const legalE = (st, w, a) => a < 0 ? westTotal(st, w) === st.gT : west(st, w, a) < st.g[a];
  const leads = st => [...(st.nT ? blocks(st.n).map(i => ['N', i]) : []), ...(st.sT ? blocks(st.s).map(i => ['S', i]) : [])];

  function plans(st, need) {
    const top = Math.max(st.nT, st.sT);
    if (need === AVG) { if (!st.gT || !top) return [new Uint8Array(st.W).fill(top)]; }
    else if (need <= 0) return [full(st)]; else if (need > top) return [new Uint32Array(st.len)]; else if (!st.gT) return [full(st)];
    const key = st.key + '#' + need, m = memo.get(key); if (m) return m;
    const all = need === AVG ? new Uint8Array(st.W).fill(top) : full(st), out = [need === AVG ? new Uint8Array(st.W) : new Uint32Array(st.len)];
    for (const [h, i] of leads(st)) { for (const v of afterLead(st, h, i, need)) add(out, v); if (out.length === 1 && inside(all, out[0])) break; }
    memo.set(key, out); return out;
  }

  // Plans that keep to the user's own line, with best play wherever the line doesn't say.
  // node: {lead: [hand, block], third: {second hand's block: partner's block}, next: {'a,t,b': node}}
  function following(st, need, node) {
    if (!node || !node.lead || !st.gT || !Math.max(st.nT, st.sT) || (need !== AVG && (need <= 0 || need > Math.max(st.nT, st.sT)))) return plans(st, need);
    const [h, i] = node.lead; let acc = null;
    for (const a of moves(st)) {
      let any = false; for (let w = 0; w < st.W && !any; w++) any = h === 'N' ? legalE(st, w, a) : legalW(st, w, a); if (!any) continue;
      const mine = node.third && node.third[a], out = []; for (const t of mine === undefined ? blocks(h === 'N' ? st.s : st.n) : [mine]) for (const v of fourth(st, h, i, a, t, need, b => node.next && node.next[a + ',' + t + ',' + b])) add(out, v);
      acc = both(acc, out);
    }
    return acc || [fullFor(st, need)];
  }

  const C = (() => { const t = []; for (let i = 0; i <= 26; i++) { t.push([1]); for (let j = 1; j <= i; j++) t[i][j] = t[i - 1][j - 1] + (t[i - 1][j] || 0); } return (n, k) => n < 0 || k < 0 || k > n ? 0 : t[n][k]; })();
  // clues: {ow, oe: cards known in other suits; lw, le: [low, high] length in this suit; at: {K: 'W', ...}}
  function odds(st, ranksG, c = {}) {
    const p = new Float64Array(st.W), vw = 13 - (c.ow || 0), ve = 13 - (c.oe || 0), on = s => ranksG.map(r => r.filter(x => c.at && c.at[x] === s).length), kw = on('W'), ke = on('E'); let all = 0;
    for (let w = 0; w < st.W; w++) { const t = westTotal(st, w), e = st.gT - t; if (t > vw || e > ve || c.lw && (t < c.lw[0] || t > c.lw[1]) || c.le && (e < c.le[0] || e > c.le[1])) continue; let q = C(vw + ve - st.gT, vw - t); for (let i = 0; i < st.g.length; i++) q *= C(st.g[i] - kw[i] - ke[i], west(st, w, i) - kw[i]); p[w] = q; all += q; }
    if (all) for (let w = 0; w < st.W; w++) p[w] /= all; return p; // all zero: the clues can't all be true
  }
  function setup(north, south, missing, clues) {
    const own = {}; for (const c of north) own[c] = 'N'; for (const c of south) own[c] = 'S';
    const n = [0], s = [0], g = [], ranksN = [[]], ranksS = [[]], ranksG = []; let theirs = false;
    for (const c of RANKS) { if (own[c]) { if (theirs) { n.push(0); s.push(0); ranksN.push([]); ranksS.push([]); theirs = false; } const k = n.length - 1; if (own[c] === 'N') { n[k]++; ranksN[k].push(c); } else { s[k]++; ranksS[k].push(c); } } else if (!missing || missing.includes(c)) { if (!theirs) { g.push(0); ranksG.push([]); theirs = true; } g[g.length - 1]++; ranksG[ranksG.length - 1].push(c); } }
    if (theirs) { n.push(0); s.push(0); ranksN.push([]); ranksS.push([]); }
    const {st} = make(n, s, g), p = odds(st, ranksG, clues);
    return {st, p, ranksN, ranksS, ranksG};
  }
  const chance = (p, v) => { let t = 0; for (let w = 0; w < p.length; w++) t += p[w] * at(v, w); return t; };
  const pick = (p, list) => { let b = null, z = -1; for (const v of list) { const q = chance(p, v); if (q > z + 1e-12) { z = q; b = v; } } return {v: b, p: z}; };
  function begin(ms) { deadline = ms ? Date.now() + ms : 0; if (memo.size > 150000) { memo = new Map(); states = new Map(); } }
  const best = (pos, need) => pick(pos.p, plans(pos.st, need));
  // ---- Turning a plan back into plays. R says what the plan must still achieve in each layout. ----
  const lowest = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i]) return i; return -1; };
  const only = (st, R, ok) => { const v = R.slice(); for (let w = 0; w < st.W; w++) if (!ok(w)) { if (v instanceof Uint8Array) v[w] = 0; else v[w >>> 5] &= ~(1 << (w & 31)); } return v; };
  const nothing = R => R.every(x => !x);
  const secondOk = (st, h, a) => w => h === 'N' ? legalE(st, w, a) : legalW(st, w, a);
  function thirdChoice(st, h, li, a, need, R) {
    const own = h === 'N' ? st.s : st.n, r = only(st, R, secondOk(st, h, a)), bl = blocks(own), low = bl[bl.length - 1];
    const beat = i => i >= 0 && (a < 0 || i <= a), cheap = bl.filter(beat).pop();
    const order = (li <= (a < 0 ? 99 : a) && li === 0 ? [low] : a >= 0 && a < st.g.length - 1 && cheap !== undefined ? [cheap] : bl.includes(0) ? [0] : []).concat([...bl].reverse());
    for (const t of order) if (fourth(st, h, li, a, t, need).some(v => inside(r, v))) return t;
    return low;
  }
  function leadChoice(st, need, R) {
    const all = leads(st), cash = ([h, i]) => i === 0 || (h === 'N' ? st.s : st.n)[0] > 0, low = ([h, i]) => i === lowest(h === 'N' ? st.n : st.s);
    const score = l => (low(l) ? 2 : 0) + (cash(l) ? 1 : 0); all.sort((x, y) => score(y) - score(x));
    for (const [h, i] of all) if (afterLead(st, h, i, need).some(v => inside(R, v))) return [h, i];
    return all[0];
  }
  // Move R on to the position after a trick
  function carry(st, r, need, R) { const q = need === AVG ? new Uint8Array(r.nx.W) : new Uint32Array(r.nx.len); for (let w = 0; w < st.W; w++) if (r.map[w] >= 0 && at(R, w)) { if (need === AVG) q[r.map[w]] = Math.max(q[r.map[w]], R[w] - r.won); else set(q, r.map[w]); } return q; }
  // Every sensible first trick, with its best chance: who leads what, and third hand's card if second hand plays low
  function lines(pos, need) {
    const {st, p} = pos, out = [], a = st.g.length - 1;
    for (const [h, i] of leads(st)) for (const t of blocks(h === 'N' ? st.s : st.n)) { const b = pick(p, afterLead(st, h, i, need, {a, t})); out.push({h, i, t, v: b.v, p: b.p}); }
    return out.sort((x, y) => y.p - x.p);
  }
  // Every layout with its chance and result, for showing to people. l: how many cards West has. h: who has each honour, or '' if it could be either.
  // Some cards of one opposing block: "(K or Q)", "(2 of K Q J)", or x for small ones
  function some(cards, k, tail) {
    if (!k) return ''; if (tail && !'AKQJ'.includes(cards[0])) return Array(k).fill('x').join(' ');
    return k === cards.length ? cards.join(' ') : k === 1 ? `(${cards.join(' or ')})` : `(${k} of ${cards.join(' ')})`;
  }
  function layouts(pos, v, v2, at0 = {}) { // at0: cards whose place is known
    const {st, p, ranksG} = pos, g = st.g.length, out = [], sides = ranksG.map(r => ({W: r.filter(c => at0[c] === 'W'), E: r.filter(c => at0[c] === 'E'), free: r.filter(c => !at0[c])}));
    for (let w = 0; w < st.W; w++) {
      if (!p[w]) continue; const W = [], E = [], h = {}; let l = 0; for (let i = 0; i < g; i++) { const k = west(st, w, i), s = sides[i]; l += k; for (const c of ranksG[i]) if ('AKQJT'.includes(c)) h[c] = k === st.g[i] ? 'W' : k === 0 ? 'E' : ''; W.push(...s.W, some(s.free, k - s.W.length, i === g - 1)); E.push(...s.E, some(s.free, st.g[i] - k - s.E.length, i === g - 1)); }
      out.push({w: W.filter(Boolean).join(' ') || '–', e: E.filter(Boolean).join(' ') || '–', id: w, l, h, p: p[w], r: at(v, w), ...(v2 ? {b: at(v2, w)} : {})});
    }
    return out.sort((a, b) => b.p - a.p);
  }
  const reset = () => { memo = new Map(); states = new Map(); };
  return {AVG, at, layouts, nothing, secondOk, thirdChoice, leadChoice, carry, lines, lowest, only, RANKS, TooBig, setup, begin, best, reset, plans, afterLead, following, third, fourth, step, blocks, moves, leads, legalW, legalE, west, westTotal, has, set, full, inside, chance, pick, stats: () => [states.size, memo.size]};
})();
