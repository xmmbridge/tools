// Plays one suit against the student and marks every card. Uses ../suits/solver.js.
//
// The hidden cards aren't fixed. `alive` holds every layout that fits the cards seen so far. While the student is on a best line,
// the defenders' cards come from layouts where that line works. After the first mistake, only layouts the best line would have beaten
// stay alive, and the defenders always pick a card that leaves the student without a sure way home.
const Trainer = (() => {
  const {step, blocks, moves, plans, afterLead, third, legalW, legalE, west, has, set, full, inside, setup, begin} = Suit, EPS = 1e-9;
  const add = (list, v) => { for (const u of list) if (inside(v, u)) return; let k = 0; for (const u of list) if (!inside(u, v)) list[k++] = u; list.length = k; list.push(v); };
  const both = (A, B) => { if (!A) return B; const out = []; for (const a of A) for (const b of B) { const v = new Uint32Array(a.length); for (let i = 0; i < v.length; i++) v[i] = a[i] & b[i]; add(out, v); } return out; };

  // Every plan that starts with the plays in `path` and is free after that. path: [{h, i, a, t, b}], and the last one may be unfinished.
  function following(st, need, path) {
    if (need <= 0) return [full(st)]; if (!path.length || !st.gT) return plans(st, need); const [{h, i, a, t, b}, ...rest] = path; if (a === undefined) return afterLead(st, h, i, need); let acc = null;
    for (const x of moves(st)) { let any = false; for (let w = 0; w < st.W && !any; w++) any = (h === 'N' ? legalE : legalW)(st, w, x); if (any) acc = both(acc, x === a && t !== undefined ? last(st, h, i, a, t, b, need, rest) : third(st, h, i, x, need)); }
    return acc || [full(st)];
  }
  function last(st, h, i, a, t, b, need, rest) {
    if (b === undefined) return Suit.fourth(st, h, i, a, t, need); let acc = null;
    for (const x of moves(st)) { const W = h === 'N' ? x : a, E = h === 'N' ? a : x; if (W < 0 && E < 0 || W === E && st.g[W] < 2) continue; const r = step(st, h === 'N' ? i : t, h === 'N' ? t : i, W, E); if (!r.map.some(y => y >= 0)) continue;
      const list = []; for (const p of x === b ? following(r.nx, need - r.won, rest) : plans(r.nx, need - r.won)) { const v = full(st); for (let y = 0; y < st.W; y++) if (r.map[y] >= 0 && !has(p, r.map[y])) v[y >>> 5] &= ~(1 << (y & 31)); add(list, v); } acc = both(acc, list); }
    return acc || [full(st)];
  }

  // The student's line as a whole: the cards they played, carried over to every layout where things had gone the same way so far.
  // It isn't carried over where the tricks left are certain (nobody gets that wrong), where an earlier trick was won by the other side,
  // or where the card was right for what had been seen at the table, such as a defender showing out. There it is best play.
  // It gives the line's plan and, in `mistakes`, every card that cost something. Each cost is what the line loses when that card is added to
  // the ones before it, so together they make up the whole gap to the best line.
  function literal(G, path, pos0) {
    const {AVG, pick, fourth} = Suit, need0 = G.need, other = h => h === 'N' ? 'S' : 'N', find = (ranks, c) => ranks.findIndex(x => x.includes(c)), rk = (pos, h) => h === 'N' ? pos.ranksN : pos.ranksS, value = (p, list) => pick(p, list).p;
    const move = (r, p, len) => { const q = new Float64Array(len); for (let w = 0; w < p.length; w++) if (r.map[w] >= 0) q[r.map[w]] += p[w]; return q; }, sure = (p, v) => p.every((x, w) => !x || has(v, w)), take = (s, c) => c ? s.replace(c, '') : s;
    // The positions the student was really in, to judge whether a card was an answer to what had been seen
    const seen = []; { let pos = pos0, p = pos0.p, miss = pos0.ranksG.flat().join(''), [n, s] = G.start; for (const [k, m] of path.entries()) { const T = G.tricks[k], {h, i, a, t, b} = m; seen.push({pos, p, n, s}); const r = step(pos.st, h === 'N' ? i : t, h === 'N' ? t : i, h === 'N' ? b : a, h === 'N' ? a : b); p = move(r, p, r.nx.W); n = take(n, T.N); s = take(s, T.S); miss = take(take(miss, T.W), T.E); if (!miss || !(n || s)) break; pos = setup(n, s, miss); } }
    const blown = seen.map((x, k) => { const w = need0 - G.tricks.slice(0, k).filter(t => 'NS'.includes(t.by)).length; return w <= 0 || plans(x.pos.st, w).some(v => sure(x.p, v)); }); // certain, and still thrown away
    // Was the card right for what had been seen, while there was still hope?
    const wanted = k => need0 - G.tricks.slice(0, k).filter(t => 'NS'.includes(t.by)).length, right = seen.map(({pos, p}, k) => {
      const need = wanted(k), {h, i, a, t} = path[k]; if (need <= 0) return [true, true]; const top = value(p, plans(pos.st, need)), ok = Suit.secondOk(pos.st, h, a), q = p.map((x, w) => ok(w) ? x : 0), t3 = value(q, third(pos.st, h, i, a, need));
      return [top > 1e-9 && value(p, afterLead(pos.st, h, i, need)) > top - 1e-9, t3 > 1e-9 && value(q, fourth(pos.st, h, i, a, t, need)) > t3 - 1e-9]; });
    const won = k => 'NS'.includes(G.tricks[k].by) ? 1 : 0;

    let upto = Infinity, swap = null; // count only the student's first `upto` cards, with the last of them swapped for another
    const trick = k => swap && swap.k === k ? {...G.tricks[k], ...swap.T} : G.tricks[k];
    function go(n, s, miss, need, k, p, met) {
      const pos = setup(n, s, miss), st = pos.st, free = plans(st, need), T = 2 * k < upto ? trick(k) : null; if (need <= 0 || !T || !st.gT) return free; if (!met && !blown[k] && free.some(v => sure(p, v))) return free.filter(v => sure(p, v));
      const h = T.h, o = other(h), c = T[h], d = T[o], own = h === 'N' ? n : s, mate = h === 'N' ? s : n; if (!own.includes(c)) return free; const i = find(rk(pos, h), c), two = h === 'S' ? 'W' : 'E';
      const was = seen[k], answer = (mine, bestHere, there) => !met && was && there(mine) > there(bestHere) + 1e-9; // better than the usual card, but only because of what was seen
      if (!met) { const all = Suit.leads(st).map(([x, j]) => ({x, j, c: rk(pos, x)[j][0], v: value(p, afterLead(st, x, j, need))})), top = all.reduce((a, b) => b.v > a.v + 1e-12 ? b : a), me = value(p, afterLead(st, h, i, need));
        if (me < top.v - 1e-12 && (!swap || swap.k !== k) && right[k][0]) return free; if (me < top.v - 1e-12 && answer([h, c], [top.x, top.c], ([x, y]) => { const j = find(rk(was.pos, x), y); return j < 0 ? 99 : value(was.p, afterLead(was.pos.st, x, j, AVG)); })) return free; }
      let acc = null;
      for (const a of moves(st)) {
        let any = false; for (let w = 0; w < st.W && !any; w++) any = (h === 'N' ? legalE : legalW)(st, w, a); if (!any) continue;
        const card = a < 0 ? '' : pos.ranksG[a][pos.ranksG[a].length - 1], here = met && a === path[k].a, out = []; let keep = 2 * k + 1 < upto && !!d && mate.includes(d);
        if (keep && !here) { const ok = Suit.secondOk(st, h, a), q = p.map((x, w) => ok(w) ? x : 0), R2 = rk(pos, o), val = t => value(q, fourth(st, h, i, a, t, need)), own3 = blocks(h === 'N' ? st.s : st.n), top = own3.reduce((x, y) => val(y) > val(x) + 1e-12 ? y : x), me = find(R2, d), wa = path[k].a; if (a >= 0 && a < Math.min(i, me) && !(wa >= 0 && wa < Math.min(path[k].i, path[k].t))) keep = false; // second hand has gone in with something higher
          else if (was && val(me) < val(top) - 1e-12) { const ws = was.pos.st, wi = find(rk(was.pos, h), c), okw = Suit.secondOk(ws, h, wa), qw = was.p.map((x, w) => okw(w) ? x : 0), there = y => { const j = find(rk(was.pos, o), y); return j < 0 ? 99 : value(qw, fourth(ws, h, wi, wa, j, AVG)); }; if (right[k][1] && (!swap || swap.k !== k) || there(d) > there(R2[top][0]) + 1e-9) keep = false; } }

        for (const t of keep ? [find(rk(pos, o), d)] : blocks(h === 'N' ? st.s : st.n)) {
          let all = null; for (const b of moves(st)) { const W = h === 'N' ? b : a, E = h === 'N' ? a : b; if (W < 0 && E < 0 || W === E && st.g[W] < 2) continue; const r = step(st, h === 'N' ? i : t, h === 'N' ? t : i, W, E); if (!r.map.some(y => y >= 0)) continue;
            let next; const q = move(r, p, r.nx.W); if ((keep || t < 0) && r.won === won(k) && need > r.won && r.nx.gT) { const x = a < 0 ? '' : card, y = b < 0 ? '' : pos.ranksG[b].filter(z => z !== x).pop(); next = go(take(n, h === 'N' ? c : d), take(s, h === 'N' ? d : c), take(take(miss, x), y), need - r.won, k + 1, q, met && a === path[k].a && b === path[k].b); } else next = plans(r.nx, need - r.won);
            const list = []; for (const z of next) { const v = full(st); for (let y = 0; y < st.W; y++) if (r.map[y] >= 0 && !has(z, r.map[y])) v[y >>> 5] &= ~(1 << (y & 31)); add(list, v); } all = both(all, list); }
          for (const v of all || [full(st)]) add(out, v);
        }
        acc = both(acc, out);
      }
      return acc || [full(st)];
    }
    const line = (n, alt) => { upto = n; swap = alt; const l = pick(pos0.p, go(...G.start, pos0.ranksG.flat().join(''), need0, 0, pos0.p, true)); upto = Infinity; swap = null; return l; }, all = line(Infinity), mistakes = [];
    let before = G.best, spare = 0; for (let j = 0; j < 2 * seen.length; j++) {
      const k = j >> 1, T = G.tricks[k], lead = j % 2 === 0, h = lead ? T.h : other(T.h), c = T[h]; if (!c) continue; const now = Math.min(before, line(j + 1).p); if (now > before - 1e-9) continue;
      const {pos, n, s} = seen[k], hand = x => blocks(x === 'N' ? pos.st.n : pos.st.s).filter(b => b >= 0).map(b => { const r = rk(pos, x)[b]; return [x, b === Suit.lowest(x === 'N' ? pos.st.n : pos.st.s) ? r[r.length - 1] : r[0]]; }), list = lead ? [...(h === 'N' ? n : s ? s : '') ? hand(h) : [], ...((h === 'N' ? s : n) ? hand(other(h)) : [])] : hand(h).reverse();
      const first = G.mistake.trick === k + 1 && (G.mistake.part === 'lead') === lead; let better = null; if (first) better = [G.mistake.hand, G.mistake.better]; else { let top = -1; for (const [x, y] of list) { if (x === h && find(rk(pos, x), y) === find(rk(pos, x), c)) continue; const v = line(j + 1, {k, T: lead ? {h: x, [x]: y} : {[x]: y}}).p; if (v > top + 1e-9) { top = v; better = [x, y]; } } if (top < now + 1e-9) better = null; }
      // A loss no other card at that moment would have saved belongs to the mistake it followed from
      if (!better) { if (mistakes.length) mistakes[mistakes.length - 1].cost += before - now; else spare += before - now; before = now; continue; }
      mistakes.push({trick: k + 1, part: lead ? 'lead' : 'third', from: h, played: c, hand: better[0], better: better[1], cost: before - now + spare}); before = now; spare = 0;
    }
    if (spare) mistakes.push({...G.mistake, cost: spare});
    return {...all, mistakes};
  }

  function game(north, south, need, rnd = Math.random) {
    begin(0); const pos0 = setup(north, south), st0 = pos0.st, p = pos0.p, best = path => Suit.pick(p, following(st0, need, path));
    const G = {N: north, S: south, need, won: 0, turn: 'S', tricks: [], now: null, over: null, mistake: null, crossed: 0, start: [north, south]};
    let st = st0, pos = pos0, opp = pos0.ranksG.flat(), cur = Int32Array.from({length: st0.W}, (_, w) => w), alive = new Uint8Array(st0.W).fill(1), path = [], top = best([]), plan = null, mine = null, ideal = null, mixed = false; G.best = G.yours = top.p;
    const layouts = f => { const o = []; for (let w = 0; w < st0.W; w++) if (alive[w] && cur[w] >= 0 && (!f || f(w))) o.push(w); return o; };
    const draw = list => { let z = list.reduce((n, x) => n + x[0], 0) * rnd(); for (const x of list) if ((z -= x[0]) <= 0) return x; return list[list.length - 1]; };
    const block = (ranks, c) => ranks.findIndex(x => x.includes(c)), ranks = h => h === 'N' ? pos.ranksN : pos.ranksS, other = h => h === 'N' ? 'S' : 'N';
    const toNow = v => { const q = new Uint32Array(st.len); for (const w of layouts()) if (has(v, w)) set(q, cur[w]); return q; };
    // Defenders play real cards, so their choices are blocks of the original position: what each has left there depends on the layout.
    const gone = {W: st0.g.map(() => 0), E: st0.g.map(() => 0)}, held = (w, s, x) => (s === 'W' ? west(st0, w, x) : st0.g[x] - west(st0, w, x)) - gone[s][x];
    const choices = () => [...pos0.ranksG.keys()].filter(x => pos0.ranksG[x].some(c => opp.includes(c))).concat(-1), now = x => x < 0 ? -1 : block(pos.ranksG, pos0.ranksG[x].find(c => opp.includes(c)));
    const can = (w, s, x) => x < 0 ? !gone[s].some((_, y) => held(w, s, y) > 0) : held(w, s, x) > 0;
    const card = (x, not) => { if (x < 0) return ''; const c = pos0.ranksG[x].filter(y => opp.includes(y) && y !== not), hon = c.filter(y => 'AKQJT'.includes(y)); return hon.includes(c[0]) ? hon[Math.floor(rnd() * hon.length)] : c[c.length - 1]; };
    const played = (s, x) => { for (const w of layouts()) if (!can(w, s, x)) alive[w] = 0; if (x >= 0) gone[s][x]++; };
    // The best plan that starts with these plays. Among plans with equal odds overall, take the one that does best from here:
    // two can tie because one gives up this position to gain in another that never came up.
    const sure = path => { const list = following(st0, need, path).map(v => ({v, p: Suit.chance(p, v), here: 0})), m = Math.max(...list.map(x => x.p)); let b = null; for (const x of list) { if (x.p < m - EPS) continue; for (const w of layouts()) if (has(x.v, w)) x.here += p[w]; if (!b || x.here > b.here) b = x; } return b; };
    // Mark a choice. advice() says what would have been better, and is only asked for at the first mistake.
    function mark(next, advice) {
      if (!G.mistake) top = sure(path); const was = top, b = sure(next), lost = b.p < G.yours - EPS, here = !G.mistake && b.here < top.here - EPS;
      if ((lost || here) && !G.mistake) {
        const list = following(st0, need, next), safe = ws => list.some(v => ws.every(w => has(v, w))), rest = layouts(w => has(top.v, w)); // can it still lose, from here?
        if (!safe(layouts())) { G.mistake = {trick: G.tricks.length + 1, ...advice(toNow(top.v))}; plan = top.v; if (!safe(rest)) for (let w = 0; w < st0.W; w++) if (!has(plan, w)) alive[w] = 0; }
      }
      // mine: the layouts where the student's line works, with best play from there on. ideal: the same for the best line.
      if ((lost || here) && !ideal) ideal = was.v;
      if (lost) { mine = b.v; mixed = false; } else if (G.mistake && !here && !mixed) mine = b.v; else if (G.mistake) { mixed = true; mine = Uint32Array.from(mine || was.v); for (const w of layouts()) if (!has(b.v, w)) mine[w >>> 5] &= ~(1 << (w & 31)); else set(mine, w); }
      if (lost) G.yours = b.p; else if (here && G.mistake) G.yours -= top.here - b.here;
      top = b; path = next;
    }
    // Advice has to pass the same test as the student's own card. `first` is the solver's natural pick.
    const advise = (first, all, as) => [first, ...all].find(x => { const b = sure(as(x)); return b.p >= G.yours - EPS && b.here >= top.here - EPS; }) || first;
    const good = () => G.mistake ? null : w => has(top.v, w), set1 = (ws, map) => { const q = new Uint32Array(map ? map.len : st.len); for (const w of ws) set(q, map ? map.f[cur[w]] : cur[w]); return q; };
    // How natural a defender's card is: low as second hand, and as fourth hand the cheapest card that wins
    const lowest = (w, s) => { for (let x = st0.g.length - 1; x >= 0; x--) if (held(w, s, x) > 0) return x; return -1; };
    const any = s => layouts().flatMap(w => choices().filter(x => can(w, s, x)).map(x => [p[w], x])); // nothing left that is sure to beat the student: just follow suit
    function second(h, i) {
      const s = h === 'S' ? 'W' : 'E', list = [], ok = choices().filter(x => { const ws = layouts(w => can(w, s, x)); if (!ws.length) return false; if (!G.mistake) return true; const q = set1(ws); return !blocks(h === 'N' ? st.s : st.n).some(t => Suit.fourth(st, h, i, now(x), t, need - G.won).some(v => inside(q, v))); });
      for (const w of layouts(good())) for (const x of ok) if (can(w, s, x)) list.push([p[w] * (x === lowest(w, s) ? 1 : x >= 0 && now(x) < i ? .2 : .03), x]);
      return draw(list.length ? list : any(s))[1];
    }
    function fourthHand(h, i, a, t) {
      const W = h === 'N', s = W ? 'W' : 'E', ni = h === 'N' ? i : t, sj = h === 'N' ? t : i, us = Math.min(ni < 0 ? 99 : ni, sj < 0 ? 99 : sj), list = [], theirs = a >= 0 && a < us;
      const ok = choices().filter(x => { const ws = layouts(w => can(w, s, x)); if (!ws.length) return false; if (!G.mistake) return true; const b = now(x), r = step(st, ni, sj, W ? b : a, W ? a : b), q = set1(ws, {len: r.nx.len, f: r.map}); return !plans(r.nx, need - G.won - r.won).some(v => inside(q, v)); });
      for (const w of layouts(good())) { const mine = ok.filter(x => can(w, s, x)), cheap = theirs ? -9 : Math.max(-9, ...mine.filter(x => x >= 0 && now(x) < us)), pick = cheap > -9 ? cheap : lowest(w, s); for (const x of mine) list.push([p[w] * (x === pick ? 1 : .04), x]); }
      return draw(list.length ? list : any(s))[1];
    }
    G.cross = () => { if (G[other(G.turn)] && !G.now && !G.over) { G.turn = other(G.turn); G.crossed++; } };
    // The student leads card c from the hand on lead. Returns second hand's card ('' when showing out).
    G.lead = c => {
      const h = G.turn, i = block(ranks(h), c); mark([...path, {h, i}], R => { const old = path, [bh, bi] = advise(Suit.leadChoice(st, need - G.won, R), Suit.leads(st).reverse(), ([h, i]) => [...old, {h, i}]), x = ranks(bh)[bi]; return {part: 'lead', from: h, played: c, better: bi === Suit.lowest(bh === 'N' ? st.n : st.s) ? x[x.length - 1] : x[0], hand: bh}; });
      const x = second(h, i), q = card(x), a = now(x); played(h === 'S' ? 'W' : 'E', x);
      G.now = {h, c, i, a, second: q}; path = [...path.slice(0, -1), {h, i, a}]; return q;
    };
    // The student plays card c from the other hand ('' when it has none). Finishes the trick.
    G.follow = c => {
      const {h, i, a} = G.now, o = other(h), t = c ? block(ranks(o), c) : -1, before = path.slice(0, -1);
      mark([...before, {h, i, a, t}], R => { const bt = advise(Suit.thirdChoice(st, h, i, a, need - G.won, R), blocks(o === 'N' ? st.n : st.s).reverse(), t => [...before, {h, i, a, t}]), x = ranks(o)[bt]; return {part: 'third', from: o, played: c, better: bt === Suit.lowest(o === 'N' ? st.n : st.s) ? x[x.length - 1] : x[0], hand: o}; });
      const x = fourthHand(h, i, a, t), d = card(x, G.now.second), b = now(x); played(h === 'S' ? 'E' : 'W', x);
      const W = h === 'N' ? b : a, E = h === 'N' ? a : b, r = step(st, h === 'N' ? i : t, h === 'N' ? t : i, W, E);
      const T = {h, [h]: G.now.c, [o]: c, [h === 'S' ? 'W' : 'E']: G.now.second, [h === 'S' ? 'E' : 'W']: d}, order = Suit.RANKS; T.by = ['N', 'S', 'E', 'W'].filter(s => T[s]).sort((x, y) => order.indexOf(T[x]) - order.indexOf(T[y]))[0];
      path = [...before, {h, i, a, t, b}]; for (let w = 0; w < st0.W; w++) { cur[w] = cur[w] < 0 ? -1 : r.map[cur[w]]; if (cur[w] < 0) alive[w] = 0; }
      for (const s of 'NS') G[s] = G[s].replace(T[s] || '-', ''); opp = opp.filter(x => x !== T.W && x !== T.E); G.won += r.won; G.tricks.push(T); G.now = null;
      const left = Math.max(G.N.length, G.S.length); if (G.won < need && opp.length && left) { pos = setup(G.N, G.S, opp.join('')); st = pos.st; if (st.key !== r.nx.key) throw new Error('lost track'); }
      if (!opp.length && G.won < need) G.won += left; // the rest are winners
      if (T.by === 'N' || T.by === 'S') G.turn = T.by; if (!G[G.turn]) G.turn = other(G.turn);
      if (G.won >= need) G.over = 'made'; else if (!opp.length || G.won + left < need) G.over = 'failed'; if (G.over === 'made') { G.mistake = plan = null; G.yours = G.best; } if (G.over) finish(); return T;
    };
    function finish() {
      if (G.mistake && mine) { const l = literal(G, path, pos0); G.mistakes = l.mistakes; if (l.p < G.yours + EPS) { mine = l.v; G.yours = l.p; }
        // Rarely the line ties overall because it does better in layouts that weren't met. The card still lost where it was played, so keep that cost.
        const gap = G.best - G.yours - G.mistakes.reduce((t, m) => t + m.cost, 0); if (gap > EPS) { const m = G.mistakes.find(m => m.trick === G.mistake.trick && m.part === G.mistake.part); if (m) m.cost += gap; else { G.mistakes.push({...G.mistake, cost: gap}); G.mistakes.sort((a, b) => a.trick - b.trick || (a.part < b.part ? -1 : 1)); } } }
      const ws = layouts(good()), w = draw((plan && ws.some(y => has(plan, y)) ? ws.filter(y => has(plan, y)) : ws.length ? ws : layouts()).map(x => [p[x], x]))[1]; if (G.mistake && mine) { G.ideal = ideal; G.led = G.mistake.trick === 1 && G.mistake.part === 'lead' ? null : [path[0].h, path[0].i, G.tricks[0][path[0].h]]; } if (G.mistake && mine) G.rows = Suit.layouts(pos0, mine, ideal).map(({r, b, id, ...x}) => ({...x, yours: r, best: b, met: id === w})); const W = G.tricks.map(t => t.W).filter(Boolean), E = G.tricks.map(t => t.E).filter(Boolean); G.w = w;
      pos0.ranksG.forEach((b, x) => { const c = b.filter(y => opp.includes(y)), n = held(w, 'W', x); c.forEach((y, j) => (j >= c.length - n ? W : E).push(y)); });
      const sort = x => x.sort((a, b) => Suit.RANKS.indexOf(a) - Suit.RANKS.indexOf(b)).join(''); G.W = sort(W); G.E = sort(E); if (plan) { const inPlan = ws.filter(y => has(plan, y)); G.replay = !inPlan.length ? null : replay(G.start, need, plan, w, G.W, G.E); }
    }
    return G;
  }

  // Plays a plan out against one layout, with the defenders following suit naturally
  function replay([n, s], need, v, w0, W, E) {
    const out = [], order = Suit.RANKS, low = x => x[x.length - 1]; let at = 'S', won = 0, w = w0, R = null, opp = [...order].filter(c => (W + E).includes(c)).join('');
    while (won < need && (n || s)) {
      if (!opp) { won += Math.max(n.length, s.length); out.push({rest: true}); break; }
      const pos = setup(n, s, opp), st = pos.st; if (!R) R = v; const [h, i] = Suit.leadChoice(st, need - won, R), me = h === 'N' ? pos.ranksN : pos.ranksS, pd = h === 'N' ? pos.ranksS : pos.ranksN, c = i === Suit.lowest(h === 'N' ? st.n : st.s) ? low(me[i]) : me[i][0];
      const beat = (hand, c2, mate) => { if (!hand) return ''; const can = [...hand].filter(x => order.indexOf(x) < order.indexOf(c2)); return mate && can.length ? low(can) : low(hand); }, bl = x => x ? pos.ranksG.findIndex(r => r.includes(x)) : -1;
      const x = h === 'S' ? W : E, y = h === 'S' ? E : W, two = beat(x, c, false), a = bl(two), t = Suit.thirdChoice(st, h, i, a, need - won, R), c3 = t < 0 ? '' : t === Suit.lowest(h === 'N' ? st.s : st.n) ? low(pd[t]) : pd[t][0];
      const ours = [c, c3].filter(Boolean).sort((p, q) => order.indexOf(p) - order.indexOf(q))[0], four = beat(y, ours, !two || order.indexOf(two) > order.indexOf(ours)), b = bl(four), r = step(st, h === 'N' ? i : t, h === 'N' ? t : i, h === 'S' ? a : b, h === 'S' ? b : a);
      const T = {h, side: h !== at, [h]: c, [h === 'N' ? 'S' : 'N']: c3, [h === 'S' ? 'W' : 'E']: two, [h === 'S' ? 'E' : 'W']: four}; T.by = ['N', 'S', 'E', 'W'].filter(k => T[k]).sort((p, q) => order.indexOf(T[p]) - order.indexOf(T[q]))[0]; out.push(T);
      R = Suit.carry(st, r, need - won, R); w = r.map[w]; if (w < 0) throw new Error('replay'); won += r.won; n = n.replace(T.N || '-', ''); s = s.replace(T.S || '-', ''); W = W.replace(T.W || '-', ''); E = E.replace(T.E || '-', ''); opp = [...opp].filter(k => k !== T.W && k !== T.E).join(''); at = 'NS'.includes(T.by) ? T.by : at;
    }
    out.made = won >= need; return out;
  }
  return {game};
})();
