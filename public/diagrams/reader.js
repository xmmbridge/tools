// Reads a hand diagram from a picture, on this device. It finds printed shapes, names each one with a small
// neural network (model.js), then uses what a diagram must look like: four suit symbols in a column, cards to their right.
const Reader = (() => {
  const M = READER_MODEL, N = 401, H = M.hidden, CL = M.classes, K = CL.length, RANKS = 'AKQJT98765432';
  const raw = s => new Int8Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), W1 = raw(M.w[0]), W2 = raw(M.w[1]), A = new Float32Array(N);
  function classify() {
    const h = new Float32Array(H), o = new Float32Array(K); let m = -1e9, t = 0;
    for (let j = 0; j < H; j++) { let s = 0; for (let i = 0, k = j * N; i < N; i++, k++) s += A[i] * W1[k]; h[j] = Math.max(0, s * M.s[0] + M.b[0][j]); }
    for (let j = 0; j < K; j++) { let s = 0; for (let i = 0, k = j * H; i < H; i++, k++) s += h[i] * W2[k]; o[j] = s * M.s[1] + M.b[1][j]; if (o[j] > m) m = o[j]; }
    for (let j = 0; j < K; j++) { o[j] = Math.exp(o[j] - m); t += o[j]; } for (let j = 0; j < K; j++) o[j] /= t; return o;
  }
  const of = {}; CL.forEach((c, i) => of[c] = i);

  // How strongly each pixel differs from the paper around it (0-1), and whether it is reddish
  function inkMap(d, w, h) {
    const g = new Float32Array(w * h), red = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { const r = d[i * 4], a = d[i * 4 + 1], b = d[i * 4 + 2]; g[i] = Math.min(r, a, b) * .5 + (r + a + b) / 6; red[i] = r > a + 50 && r > b + 30 ? 1 : 0; }
    // paper colour: the commonest brightness in the surrounding tile, blended between tiles
    const T = 48, tw = Math.ceil(w / T) + 1, th = Math.ceil(h / T) + 1, P = new Float32Array(tw * th * 3);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const c = new Uint32Array(33), m = new Float64Array(132), q = y * tw + x;
      for (let v = Math.max(0, y * T - T); v < Math.min(h, y * T + T); v += 2) for (let u = Math.max(0, x * T - T); u < Math.min(w, x * T + T); u += 2) { const i = v * w + u, b = g[i] >> 3; c[b]++; for (let e = 0; e < 3; e++) m[b * 4 + e] += d[i * 4 + e]; }
      let b = 0; for (let i = 0; i < 32; i++) if (c[i] + c[i + 1] >= c[b] + c[b + 1]) b = i; for (let e = 0; e < 3; e++) P[q * 3 + e] = (m[b * 4 + e] + m[b * 4 + 4 + e]) / (c[b] + c[b + 1] || 1);
    }
    const k = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (Math.round(y / T) * tw + Math.round(x / T)) * 3, i = (y * w + x) * 4; k[y * w + x] = Math.min(1, Math.max(Math.abs(d[i] - P[q]), Math.abs(d[i + 1] - P[q + 1]), Math.abs(d[i + 2] - P[q + 2])) / 190); }
    return {k, red};
  }
  function shapes(k, w, h) {
    const lab = new Int32Array(w * h), out = [], st = [];
    for (let i = 0; i < w * h; i++) {
      if (lab[i] || k[i] < .36) continue; const id = out.length + 1; let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0; lab[i] = id; st.push(i);
      while (st.length) { const q = st.pop(), x = q % w, y = (q / w) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const r = Y * w + X; if (!lab[r] && k[r] >= .36) { lab[r] = id; st.push(r); } } }
      out.push({x0, y0, x1: x1 + 1, y1: y1 + 1, n});
    }
    return out;
  }
  function look(im, s) {
    const {k, red, w} = im, W = s.x1 - s.x0, Hh = s.y1 - s.y0, sc = Math.max(W, Hh) / 20; let top = 0;
    const px = (x, y) => x < 0 || y < 0 || x >= W || y >= Hh ? 0 : k[(s.y0 + y) * w + s.x0 + x]; A.fill(0);
    for (let j = 0; j < 60; j++) { const y = (j + .5) / 3 * sc - (20 * sc - Hh) / 2 - .5, yy = Math.floor(y), fy = y - yy; if (yy < -1 || yy >= Hh) continue; for (let i = 0; i < 60; i++) { const x = (i + .5) / 3 * sc - (20 * sc - W) / 2 - .5, xx = Math.floor(x), fx = x - xx; if (xx < -1 || xx >= W) continue; A[((j / 3) | 0) * 20 + ((i / 3) | 0)] += (px(xx, yy) * (1 - fx) + px(xx + 1, yy) * fx) * (1 - fy) + (px(xx, yy + 1) * (1 - fx) + px(xx + 1, yy + 1) * fx) * fy; } }
    for (let i = 0; i < 400; i++) { A[i] /= 9; if (A[i] > top) top = A[i]; } for (let i = 0; i < 400; i++) A[i] /= top || 1; A[400] = Math.min(W / Hh, 3) / 1.5;
    let c = 0, r = 0; for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) if (k[y * w + x] > .5) { c++; r += red[y * w + x]; }
    return {...s, w: W, h: Hh, cx: (s.x0 + s.x1) / 2, cy: (s.y0 + s.y1) / 2, p: classify(), red: r > c * .5};
  }
  const suitP = s => { let b = 0, g = ''; for (const c of 'SHDC') { const p = s.p[of[c]] * (s.red === (c === 'H' || c === 'D') || c === 'D' ? 1 : s.red ? .05 : .5); if (p > b) { b = p; g = c; } } return [b, g]; };
  const rankP = s => { let b = 0, g = ''; for (const c of RANKS) if (s.p[of[c]] > b) { b = s.p[of[c]]; g = c; } return [b, g]; };

  function attempt(d, w, h) {
    const im = {...inkMap(d, w, h), w, h}; let all = shapes(im.k, w, h).filter(s => s.y1 - s.y0 >= 6 && s.x1 - s.x0 >= 2 && s.y1 - s.y0 < 130 && s.x1 - s.x0 < 190 && s.n > 8);
    if (all.length > 6000) return null; all = all.map(s => look(im, s));
    const sym = all.filter(s => s.w > 5 && s.w < s.h * 1.7 && s.h < s.w * 2).map(s => { const [p, g] = suitP(s); return {...s, sp: p, g, any: s.p[of.S] + s.p[of.H] + s.p[of.D] + s.p[of.C]}; }).filter(s => s.any > .4);
    const fit = (s, c) => Math.max(.08, s.p[of[c]]) * (s.red && (c === 'S' || c === 'C') ? .1 : 1);
    // columns of four symbols, evenly spaced, in the order spades to clubs
    const cols = []; for (const a of sym) for (const c of sym) {
      const gap = (c.cy - a.cy) / 2; if (a === c || fit(a, 'S') < .2 || gap < a.h * .7 || gap > a.h * 4.5 || Math.abs(a.cx - c.cx) > a.w * .45) continue;
      const near = (k, g) => sym.filter(s => Math.abs(s.cx - a.cx) < a.w * .45 && Math.abs(s.cy - a.cy - gap * k) < gap * .22 && s.h < a.h * 1.5 && s.h > a.h * .6).sort((x, y) => fit(y, g) - fit(x, g))[0];
      const q = [a, near(1, 'H'), c, near(3, 'C')]; if (q[1] && q[3]) { const z = q.reduce((t, s, i) => t * fit(s, 'SHDC'[i]), 1); if (z > .004) cols.push({q, z}); }
    }
    cols.sort((a, b) => b.z - a.z); const used = new Set(), groups = []; for (const c of cols) if (!c.q.some(s => used.has(s))) { c.q.forEach(s => used.add(s)); groups.push(c.q); }
    // diagrams written on one line: S H D C from left to right
    if (!groups.length) for (const a of sym.filter(s => s.g === 'S')) { const line = sym.filter(s => Math.abs(s.cy - a.cy) < a.h * .5 && s.x0 >= a.x0).sort((x, y) => x.x0 - y.x0).slice(0, 4); if (line.map(s => s.g).join('') === 'SHDC') groups.push(line); }
    if (!groups.length) return {score: 0}; const flat = groups.flat(), hands = groups.slice(0, 8).map(q => ({x: q[0].x0, y: (q[0].cy + q[3].cy) / 2, rows: q.map(s => row(im, all, flat, s, q)), h: q[0].h}));
    const n = hands.reduce((t, x) => t + x.rows.flat().length, 0), conf = hands.reduce((t, x) => t + x.rows.flat().reduce((u, c) => u + c.b, 0), 0); return {hands, score: hands.length * 5 + conf - Math.max(0, n - 52) * 2, n};
  }
  function row(im, all, syms, s, q) {
    const pitch = Math.abs(q[1].cy - q[0].cy) || s.h * 1.5, end = Math.min(im.w, ...syms.filter(o => o !== s && o.x0 > s.x1 && Math.abs(o.cy - s.cy) < s.h).map(o => o.x0));
    let g = all.filter(o => o.x0 >= s.x1 - 1 && o.x1 <= end && Math.abs(o.cy - s.cy) < Math.min(pitch * .42, s.h * .8) && o.h > s.h * .45 && o.h < Math.min(pitch * 1.25, s.h * 2.2)).sort((a, b) => a.x0 - b.x0);
    const joined = []; for (const o of g) { const l = joined[joined.length - 1]; if (l && o.x0 < l.x1 - Math.min(o.w, l.w) * .5) joined[joined.length - 1] = look(im, {x0: Math.min(l.x0, o.x0), y0: Math.min(l.y0, o.y0), x1: Math.max(l.x1, o.x1), y1: Math.max(l.y1, o.y1)}); else joined.push(o); }
    const cards = []; let x = s.x1, height = 0;
    for (let i = 0; i < joined.length; i++) {
      const o = joined[i], H0 = height || s.h; if (o.x0 - x > H0 * (cards.length ? 1.5 : 3.6)) break; if (height && (o.h < height * .72 || o.h > height * 1.4)) { if (o.h > height * 1.4) break; continue; }
      for (const t of cut(im, o)) { const nx = joined[i + 1], one = t.p[of['1']]; if (one > .3 && t === o && nx && nx.p[of['0']] + nx.p[of.Q] * .5 > .3 && nx.x0 - o.x1 < H0 * .6) { const p = new Float32Array(K); p[of.T] = .98; cards.push({p, b: .98, g: 'T'}); i++; x = nx.x1; height = Math.max(height, nx.h); continue; } const [b, r] = rankP(t); if (b < .12 && t.p[of.junk] > .6) { x = t.x1; if (!cards.length && t.w > t.h * 1.3) return cards; continue; } cards.push({p: t.p, b, g: r}); x = t.x1; height = Math.max(height, t.h); }
    }
    return cards;
  }
  function cut(im, o) { // two or more touching cards: cut at the thinnest places
    if (o.w < o.h * 1.02 || rankP(o)[0] > .9) return [o]; const ink = []; for (let x = o.x0; x < o.x1; x++) { let t = 0; for (let y = o.y0; y < o.y1; y++) t += im.k[y * im.w + x]; ink.push(t); }
    let best = [o], z = rankP(o)[0]; const m = Math.max(3, Math.round(o.h * .28)); for (let c = m; c < ink.length - m; c++) { if (ink[c] > ink[c - 1] || ink[c] > ink[c + 1] || ink[c] > o.h * .45) continue; const a = look(im, {x0: o.x0, x1: o.x0 + c, y0: o.y0, y1: o.y1}), b = look(im, {x0: o.x0 + c, x1: o.x1, y0: o.y0, y1: o.y1}), B = b.w > b.h * 1.02 ? cut(im, b) : [b], all = [a, ...B], v = Math.min(...all.map(s => rankP(s)[0])); if (v > z) { z = v; best = all; } } return best;
  }

  // Each card can appear once, and cards run from high to low: choose the most likely reading of a suit as a whole
  function settle(hands) {
    for (let s = 0; s < 4; s++) {
      const g = hands.flatMap(h => h.rows[s].map((c, i) => ({c, first: i === 0}))); if (!g.length || g.length > 13) continue;
      let beam = [{u: 0, z: 0, last: -1, r: []}];
      for (const {c, first} of g) { const nx = new Map(); for (const b of beam) for (let k = 0; k < 13; k++) { if (b.u >> k & 1) continue; const z = b.z + Math.log(Math.max(c.p[of[RANKS[k]]], 1e-4)) - (!first && k < b.last ? 2.5 : 0), key = (b.u | 1 << k) * 13 + k, o = nx.get(key); if (!o || z > o.z) nx.set(key, {u: b.u | 1 << k, z, last: k, r: [...b.r, k]}); } beam = [...nx.values()].sort((a, b) => b.z - a.z).slice(0, 400); }
      if (beam[0]) g.forEach(({c}, i) => { const r = RANKS[beam[0].r[i]]; c.sure = c.p[of[r]]; c.g = r; });
    }
  }
  function seats(h) {
    if (h.length === 1) return ['S']; if (h.length === 2) return Math.abs(h[0].y - h[1].y) > h[0].h * 2 ? (h[0].y < h[1].y ? ['N', 'S'] : ['S', 'N']) : h[0].x < h[1].x ? ['W', 'E'] : ['E', 'W'];
    const s = h.map(() => ''), by = f => [...h.keys()].filter(i => !s[i]).sort((a, b) => f(h[a]) - f(h[b]))[0]; if (h.length === 3) { const ys = h.map(x => x.y), lvl = h[0].h * 2, pair = [[0, 1], [0, 2], [1, 2]].find(([a, b]) => Math.abs(ys[a] - ys[b]) < lvl); if (pair) { const [a, b] = pair, c = 3 - a - b; s[a] = h[a].x < h[b].x ? 'W' : 'E'; s[b] = s[a] === 'W' ? 'E' : 'W'; s[c] = ys[c] < ys[a] ? 'N' : 'S'; return s; } }
    if (h.length === 3) { const a = by(x => x.y), c = by(x => -x.y), e = 3 - a - c; s[a] = 'N'; s[c] = 'S'; s[e] = h[e].x > (h[a].x + h[c].x) / 2 ? 'E' : 'W'; return s; }
    s[by(x => x.y)] = 'N'; s[by(x => -x.y)] = 'S'; s[by(x => x.x)] = 'W'; s[by(x => -x.x)] = 'E'; return s;
  }
  // get(scale) returns {data, width, height} of the picture at that scale
  function read(get, w, h) {
    let best = null; const long = Math.max(w, h); for (const k of [1, 2, 3, .5]) { if (long * k > 4200 || w * h * k * k > 9e6 || (k < 1 && long < 1400)) continue; const i = get(k), r = attempt(i.data, i.width, i.height); if (r && r.score && (!best || r.score > best.score + .5)) best = r; if (best && best.n === 52 && best.hands.length === 4 && best.score > 70) break; }
    if (!best) return null; let hs = best.hands; if (hs.length > 4) hs = hs.sort((a, b) => b.rows.flat().length - a.rows.flat().length).slice(0, 4); settle(hs); const s = seats(hs), hands = {N: null, E: null, S: null, W: null}, doubt = [];
    hs.forEach((x, i) => { if (!s[i]) return; hands[s[i]] = x.rows.map((r, k) => { r.forEach(c => { if ((c.sure ?? c.b) < .6) doubt.push(s[i] + 'SHDC'[k] + c.g); }); return r.map(c => c.g).sort((a, b) => RANKS.indexOf(a) - RANKS.indexOf(b)).join(''); }); });
    return {hands, doubt, n: best.n};
  }
  return {read};
})();
if (typeof module !== 'undefined') module.exports = Reader;
