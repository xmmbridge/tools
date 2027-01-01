// Recognition engine: reads Synrey replay frames (RGBA, 1080 px wide) without any AI service.
const Synrey = (() => {
  const SEATS = ['N','E','S','W'], SUITS = ['S','H','D','C'], RANKS = ['A','K','Q','J','T','9','8','7','6','5','4','3','2'];
  const IW = 26, RH = 32, SH = 24, RV = 8, SV = 41;           // index glyph cells, relative to a card's corner
  let T = null;                                              // templates: rank, suit, head, digit, pip
  const unpack = (s, n) => { const b = atob(s), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = b.charCodeAt(i); return norm(a); };
  function norm(a) { let m = 0; for (const v of a) m += v; m /= a.length; let q = 0; for (let i = 0; i < a.length; i++) { a[i] -= m; q += a[i] * a[i]; } q = Math.sqrt(q) || 1; for (let i = 0; i < a.length; i++) a[i] /= q; return a; }
  function load(raw) { T = {}; const size = { rank: IW * RH, suit: IW * SH, head: 32 * 40, digit: 16 * 24, pip: 24 * 24 }; for (const k in raw) { T[k] = {}; for (const g in raw[k]) T[k][g] = unpack(raw[k][g], size[k]); } }
  const white = (d, i) => d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215;

  // Find the four fans of cards. Needs a frame where the hands are long (start of the deal).
  function calibrate(f) {
    const { d, W, H } = f, rowW = (y, a, b) => { let c = 0; for (let x = a; x < b; x += 4) c += white(d, (y * W + x) * 4); return c * 4 / (b - a); };
    const colW = (x, a, b) => { let c = 0; for (let y = a; y < b; y += 4) c += white(d, (y * W + x) * 4); return c * 4 / (b - a); };
    let n = 0; while (n < H / 2 && !(rowW(n, 400, 680) > .85 && rowW(n + 3, 400, 680) > .85)) n++;
    let s = H - 1; while (s > H / 2 && !(rowW(s, 400, 680) > .85 && rowW(s - 3, 400, 680) > .85)) s--;
    if (n >= H / 2 || s <= H / 2) return null;
    const mid = (n + s) >> 1; let w = 268, e = 812;
    while (w > 0 && colW(w, mid - 120, mid + 120) < .8) w--;
    while (e < W && colW(e, mid - 120, mid + 120) < .8) e++;
    if (w < 40 || e > W - 40) return null;
    const ext = x => { let a = mid - 420, b = mid + 420; while (a < mid && !white(d, (a * W + x) * 4)) a++; while (b > mid && !white(d, (b * W + x) * 4)) b--; return (a + b) / 2; };
    return { N: n - 1, S: s - 272, W: w + 1, E: e - 1, cy: Math.round(ext(w - 3)), H };
  }

  // A hand as an upright strip: u runs along the fan, v runs down from the cards' top edge.
  function strip(f, cal, seat) {
    const { d, W, H } = f, L = 760, V = 72, ink = new Uint8Array(L * V), red = new Uint8Array(L * V);
    const u0 = seat === 'N' || seat === 'S' ? 160 : cal.cy - 380;
    for (let v = 0; v < V; v++) for (let u = 0; u < L; u++) {
      let x, y;
      if (seat === 'N') { x = u0 + u; y = cal.N + v; } else if (seat === 'S') { x = u0 + u; y = cal.S + v; }
      else if (seat === 'W') { x = cal.W - v; y = u0 + u; } else { x = cal.E + v; y = u0 + L - 1 - u; }
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = (y * W + x) * 4, k = v * L + u;
      ink[k] = 255 - d[i + 1]; red[k] = d[i] > d[i + 1] + 70 ? 1 : 0;
    }
    return { ink, red, L, V };
  }
  function ncc(ink, L, u, v, w, h, t) {
    let m = 0, q = 0, p = 0, i = 0;
    for (let y = 0; y < h; y++) { let k = (v + y) * L + u; for (let x = 0; x < w; x++, k++, i++) { const a = ink[k]; m += a; q += a * a; p += a * t[i]; } }
    const s = q - m * m / i; return s < 40000 ? 0 : p / Math.sqrt(s);
  }
  function readStrip(s) {
    const { ink, red, L } = s, hits = [];
    for (let u = 0; u < L - IW; u++) {
      let c = 0, r = 0; for (let v = SV + 3; v < SV + SH - 2; v += 3) for (let x = 4; x < 22; x += 2) { const k = v * L + u + x; if (ink[k] > 110) { c++; r += red[k]; } }
      if (c < 8 || c > 62) continue;
      const pair = r > c * .5 ? 'HD' : 'SC'; let best = 0, g = '', bv = 0;
      for (const q of pair) for (let dv = -2; dv <= 2; dv++) { const z = ncc(ink, L, u, SV + dv, IW, SH, T.suit[q]); if (z > best) { best = z; g = q; bv = dv; } }
      if (best > .7) hits.push({ u, g, z: best, dv: bv });
    }
    const out = [];
    for (const h of hits) {
      if (hits.some(o => Math.abs(o.u - h.u) < 9 && (o.z > h.z || (o.z === h.z && o.u < h.u)))) continue;
      let best = 0, g = '';
      for (const q of RANKS) for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++) { const uu = h.u + du; if (uu < 0 || uu + IW > L) continue; const z = ncc(ink, L, uu, RV + dv, IW, RH, T.rank[q]); if (z > best) { best = z; g = q; } }
      if (best > .72) out.push({ c: h.g + g, z: Math.min(best, h.z), u: h.u });
    }
    return out;
  }

  // Normalised w×h picture of the bounding box of a mask.
  function boxed(mask, W, x0, y0, x1, y1, w, h) {
    const a = new Float32Array(w * h), sx = (x1 - x0) / w, sy = (y1 - y0) / h;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let p = 0; p < 9; p++) { const x = Math.min(x1 - 1, x0 + (i + ((p % 3) + .5) / 3) * sx | 0), y = Math.min(y1 - 1, y0 + (j + ((p / 3 | 0) + .5) / 3) * sy | 0); s += mask[y * W + x]; } a[j * w + i] = s / 9 * 255; }
    return a;
  }
  const match = (a, set, keys) => { norm(a); let best = -1, g = ''; for (const k of keys || Object.keys(set)) { let z = 0; const t = set[k]; for (let i = 0; i < a.length; i++) z += a[i] * t[i]; if (z > best) { best = z; g = k; } } return { g, z: best }; };
  function bbox(m, W, x0, y0, x1, y1) { let a = 1e9, b = 1e9, c = -1, e = -1; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (m[y * W + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return c < 0 ? null : [a, b, c + 1, e + 1]; }

  // Auction panel. Returns null when the panel is not on screen.
  function readAuction(f, cal) {
    const { d, W } = f, X0 = 282, P = 135, top = cal.cy - 318, cols = [], parts = { head: [], digit: [], pip: [] };
    for (let c = 0; c < 4; c++) {
      const x0 = X0 + c * P, w = 111, h = 48, m = new Uint8Array(w * h); let r = 0, n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((top + y) * W + x0 + x) * 4; if (d[i] > 150) { m[y * w + x] = 1; n++; r += d[i + 1] < 150 ? 1 : 0; } }
      const b = bbox(m, w, 0, 0, w, h); if (!b || n < 60 || b[2] - b[0] > 60 || b[3] - b[1] < 25) return null;
      const a = boxed(m, w, ...b, 32, 40); parts.head.push(a.slice());
      const g = T && T.head ? match(a, T.head) : { g: 'SWNE'[c], z: 1 }; if (g.z < .6) return null;
      cols.push({ seat: g.g, red: r > n / 2, x0 });
    }
    if (new Set(cols.map(c => c.seat)).size < 4) return null;
    const rows = [];
    cols.forEach((col, ci) => {
      const y0 = cal.cy - 262, w = 100, h = 700, m = new Uint8Array(w * h), bgs = [];
      for (let y = 0; y < h; y++) {
        const k = ((y0 + y) * W + col.x0 + 5) * 4, bg = [d[k], d[k + 1], d[k + 2]]; bgs.push(bg);
        if (y0 + y > cal.S - 300) break;
        if (bg[0] + bg[1] + bg[2] < 130) continue;
        let n = 0; for (let x = 0; x < w; x++) { const i = ((y0 + y) * W + col.x0 + 7 + x) * 4; const q = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]); if (q > 150) { m[y * w + x] = 1; n++; } }
        if (n > 92) for (let x = 0; x < w; x++) m[y * w + x] = 0;
      }
      let s = -1;
      for (let y = 0; y <= h; y++) {
        let n = 0; if (y < h) for (let x = 2; x < 96; x++) n += m[y * w + x];
        if (n >= 3 && s < 0) s = y; if (n < 3 && s >= 0) { if (y - s >= 18) rows.push({ ci, ...call(f, m, w, s, y, col, bgs[(s + y) >> 1], y0, parts) }); s = -1; }
      }
    });
    if (!rows.length) return null;
    // group calls into rows of the grid by height on the panel, then read left to right
    rows.sort((a, b) => a.y - b.y); const grid = []; for (const r of rows) { const g = grid[grid.length - 1]; if (g && r.y - g.y < 22) { g.r.push(r); } else grid.push({ y: r.y, r: [r] }); }
    const flat = grid.flatMap(g => g.r.sort((a, b) => a.ci - b.ci)), calls = [];
    flat.forEach(r => { let t = r.t; if (t === 'D') { const q = calls.filter(c => c !== 'P'); t = q[q.length - 1] === 'X' ? 'XX' : 'X'; } calls.push(t); });
    return { dealer: cols[flat[0].ci].seat, calls, seats: flat.map(r => cols[r.ci].seat), redNS: cols.find(c => c.seat === 'N').red, redEW: cols.find(c => c.seat === 'E').red, z: Math.min(...flat.map(r => r.z)), parts };
  }
  function call(f, m, w, s, e, col, bg, y0, parts) {
    const { d, W } = f; let wh = 0, n = 0;
    for (let y = s; y < e; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { const i = ((y0 + y) * W + col.x0 + 7 + x) * 4; n++; if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) wh++; }
    // rows are aligned on the card, not on the text: PASS text sits lower than a digit does
    const mid = y0 + (s + e) / 2;
    if (wh > n * .45) { const green = bg[1] > bg[0] + 30 && bg[1] > bg[2] + 50; return { t: green ? 'P' : 'D', y: green ? mid - 14 : mid, z: 1 }; }
    const occ = []; for (let x = 0; x < w; x++) { let c = 0; for (let y = s; y < e; y++) c += m[y * w + x]; occ.push(c > 0); }
    const seg = []; let a = -1; for (let x = 0; x <= w; x++) { if (x < w && occ[x] && a < 0) a = x; if ((x === w || !occ[x]) && a >= 0) { if (x - a > 4) seg.push([a, x]); a = -1; } }
    if (seg.length < 2) return { t: '?', y: mid, z: 0 };
    const db = bbox(m, w, seg[0][0], s, seg[0][1], e), da = boxed(m, w, ...db, 16, 24); parts.digit.push(da.slice());
    const dg = T && T.digit ? match(da, T.digit) : { g: '?', z: 0 }; let strain, z = dg.z;
    const pb = bbox(m, w, seg[1][0], s, seg[seg.length - 1][1], e);
    if (seg.length >= 3 || (pb[2] - pb[0]) / (pb[3] - pb[1]) > 1.35) strain = 'N';
    else { const pa = boxed(m, w, ...pb, 24, 24); parts.pip.push(pa.slice()); const cx = (pb[0] + pb[2]) >> 1, cyy = (pb[1] + pb[3]) >> 1, i = ((y0 + cyy) * W + col.x0 + 7 + cx) * 4, hot = d[i] > d[i + 1] + 60; const p = T && T.pip ? match(pa, T.pip, hot ? ['H', 'D'] : null) : { g: '?', z: 0 }; strain = p.g; z = Math.min(z, p.z); }
    return { t: dg.g + strain, y: mid, z };
  }

  // Side text: dealer letter and vulnerability, compared with the N/S/E/W glyphs of the "NS:" and "EW:" lines above them.
  function readText(f, cal) {
    const { d, W } = f, y0 = cal.cy + 360, h = 300, w = 220, m = new Uint8Array(w * h), lines = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y0 + y) * W + 12 + x) * 4; if (d[i] > 115) m[y * w + x] = 1; }
    let s = -1; for (let y = 0; y <= h; y++) { let n = 0; if (y < h) for (let x = 0; x < w; x++) n += m[y * w + x]; if (n && s < 0) s = y; if (!n && s >= 0) { if (y - s > 14) lines.push([s, y]); s = -1; } }
    if (lines.length < 4) return null;
    const glyphs = l => { const o = []; let a = -1; for (let x = 0; x <= w; x++) { let n = 0; if (x < w) for (let y = l[0]; y < l[1]; y++) n += m[y * w + x]; if (n && a < 0) a = x; if (!n && a >= 0) { const b = bbox(m, w, a, l[0], x, l[1]); o.push({ a: norm(boxed(m, w, ...b, 20, 24)), h: b[3] - b[1], w: b[2] - b[0] }); a = -1; } } return o; };
    const L = lines.map(glyphs), ref = { N: L[0][0], S: L[0][1], E: L[1][0], W: L[1][1] }; if (!ref.S || !ref.W) return null;
    const who = g => { let b = -1, k = ''; for (const q in ref) { let z = 0; for (let i = 0; i < 480; i++) z += g.a[i] * ref[q].a[i]; if (z > b) { b = z; k = q; } } return b > .6 ? k : ''; };
    const dl = L[2], v = L[3]; let vul = ''; if (v.length > 2 && v[1].h < v[0].h * .4) vul = { N: 'NS', E: 'EW' }[who(v[0])] || '';
    return { dealer: who(dl[dl.length - 1]), vul, vulOther: !vul };
  }

  class Reader {
    constructor() { this.cal = null; this.log = []; this.auc = null; this.text = null; this.cache = {}; }
    frame(d, W, H, t) {
      const f = { d, W, H };
      if (!this.cal) { this.cal = calibrate(f); if (!this.cal) return null; }
      const hands = {}; let changed = false;
      for (const s of SEATS) {
        const st = strip(f, this.cal, s); let h = 0; for (let i = 0; i < st.ink.length; i += 3) h = (h * 31 + (st.ink[i] >> 5)) | 0;
        const c = this.cache[s]; if (c && c.h === h) hands[s] = c.r; else { hands[s] = [...new Set(readStrip(st).map(q => q.c))]; this.cache[s] = { h, r: hands[s] }; changed = true; }
      }
      const a = readAuction(f, this.cal); if (a && (!this.auc || a.calls.length > this.auc.calls.length || (a.calls.length === this.auc.calls.length && a.z > this.auc.z))) this.auc = a;
      if (!this.text) this.text = readText(f, this.cal);
      const e = { t, hands, auction: !!a }; this.log.push(e); return e;
    }
    result() { return analyse(this); }
  }

  const val = c => 14 - RANKS.indexOf(c[1]);
  const next = (s, n = 1) => SEATS[(SEATS.indexOf(s) + n) % 4];
  function winner(tr, trump) { let b = tr[0]; for (const p of tr) { if (p.c[0] === b.c[0] ? val(p.c) > val(b.c) : p.c[0] === trump) b = p; } return b.s; }
  function contract(calls, dealer) {
    let last = -1, dbl = ''; calls.forEach((c, i) => { if (/^[1-7]/.test(c)) { last = i; dbl = ''; } else if (c === 'X' || c === 'XX') dbl = c; });
    if (last < 0) return null; const seat = i => next(dealer, i), strain = calls[last][1], side = last % 2;
    const first = calls.findIndex((c, i) => i % 2 === side && /^[1-7]/.test(c) && c[1] === strain);
    return { level: +calls[last][0], strain, dbl, declarer: seat(first) };
  }
  function auctionError(calls) {
    let hi = 0, hs = -1, dbl = 0, p = 0;
    for (let i = 0; i < calls.length; i++) {
      const c = calls[i]; if (p >= 3 && (hi || p >= 4)) return 'there are calls after the auction ended';
      if (c === 'P') { p++; continue; }
      if (c === 'X') { if (!hi || dbl || (i - hs) % 2 === 0) return `call ${i + 1} is a double that isn't legal`; dbl = 1; }
      else if (c === 'XX') { if (dbl !== 1 || (i - hs) % 2) return `call ${i + 1} is a redouble that isn't legal`; dbl = 2; }
      else { if (!/^[1-7][CDHSN]$/.test(c)) return `call ${i + 1} wasn't recognised`; const v = +c[0] * 5 + 'CDHSN'.indexOf(c[1]); if (v <= hi) return `call ${i + 1} (${c}) isn't higher than the bid before it`; hi = v; hs = i; dbl = 0; }
      p = 0;
    }
    return p >= 3 && (hi || p === 4) ? '' : 'the auction doesn\'t finish with three passes';
  }
  // Lays out tricks in playing order from each seat's own sequence of cards.
  function order(seq, leader, trump) {
    const out = []; let l = leader;
    for (let t = 0; t < 13; t++) { const tr = []; for (let k = 0; k < 4; k++) { const s = next(l, k), c = seq[s][t]; if (!c) break; tr.push({ s, c }); } if (!tr.length) break; out.push(tr); if (tr.length < 4) break; l = winner(tr, trump); }
    return out;
  }
  function revoke(tricks, hands) {
    const left = {}; SEATS.forEach(s => left[s] = new Set(hands[s]));
    for (let i = 0; i < tricks.length; i++) for (const p of tricks[i]) { const l = tricks[i][0].c[0]; if (p.c[0] !== l && [...left[p.s]].some(c => c[0] === l)) return `Trick ${i + 1}: ${NAME[p.s]} played ${show(p.c)} while still holding the suit led. Check the play.`; left[p.s].delete(p.c); }
    return '';
  }
  const Env = {};
  const sortCards = a => a.slice().sort((x, y) => SUITS.indexOf(x[0]) - SUITS.indexOf(y[0]) || val(y) - val(x));

  function analyse(r) {
    const log = r.log, warn = []; if (!log.length) return null;
    const n = log.length, count = {};
    log.forEach(e => SEATS.forEach(s => e.hands[s].forEach(c => { (count[c] ||= { N: 0, E: 0, S: 0, W: 0 })[s]++; })));
    const hands = { N: [], E: [], S: [], W: [] }, owner = {};
    for (const c in count) { const s = SEATS.reduce((a, b) => count[c][b] > count[c][a] ? b : a); if (count[c][s] >= 2 || log[0].hands[s].includes(c)) { hands[s].push(c); owner[c] = s; } }
    const missing = SUITS.flatMap(s => RANKS.map(k => s + k)).filter(c => !owner[c]);
    // presence on a timeline, with short gaps (a card flying past) filled in
    const on = {}; for (const c in owner) { const a = log.map(e => e.hands[owner[c]].includes(c)); let last = -1; a.forEach((v, i) => { if (v) { if (last >= 0 && i - last > 1 && log[i].t - log[last].t < 1.2) for (let k = last + 1; k < i; k++) a[k] = true; last = i; } }); on[c] = a; }
    let best = 99, stop = n - 1; for (let i = 0; i < n; i++) { let k = 0; for (const c in on) k += on[c][i]; if (k <= best) { best = k; stop = i; } }
    const gone = { N: [], E: [], S: [], W: [] };
    for (const c in on) { if (on[c][stop]) continue; let i = stop; while (i >= 0 && !on[c][i]) i--; gone[owner[c]].push({ c, t: i < 0 ? -1 : log[i].t }); }
    const seq = {}; SEATS.forEach(s => { gone[s].sort((a, b) => a.t - b.t); seq[s] = gone[s].map(g => g.c); for (let i = 1; i < gone[s].length; i++) if (gone[s][i].t === gone[s][i - 1].t) warn.push(`${NAME[s]}'s ${show(gone[s][i - 1].c)} and ${show(gone[s][i].c)} left the hand together, so check their order.`); });
    if (SEATS.every(s => seq[s].length === 12 && hands[s].length === 13)) SEATS.forEach(s => seq[s].push(hands[s].find(c => !seq[s].includes(c))));
    if (missing.length) warn.push(`Not seen in any hand: ${missing.map(show).join(' ')}. Start the recording on the bidding screen, before the lead.`);
    SEATS.forEach(s => { if (hands[s].length !== 13 && !missing.length) warn.push(`${NAME[s]} has ${hands[s].length} cards.`); });
    const a = r.auc, tx = r.text || {}; let calls = a ? a.calls : [], dealer = a ? a.dealer : tx.dealer || 'N';
    if (!a) warn.push('The bidding screen wasn\'t in the recording. Add the auction under Edit.');
    else { const e = auctionError(calls); if (e) warn.push(`Check the auction: ${e}.`); else if (a.z < .8) warn.push('Some calls in the auction were hard to read. Please check it.'); if (a.seats.some((s, i) => s !== next(dealer, i))) warn.push('The auction columns didn\'t line up. Please check it.'); if (tx.dealer && tx.dealer !== dealer) warn.push(`The side text says dealer ${tx.dealer}, the auction says ${dealer}.`); }
    let vul = a ? (a.redNS ? (a.redEW ? 'Both' : 'NS') : a.redEW ? 'EW' : 'None') : tx.vul || 'None';
    if (a && tx.vul && tx.vul !== vul) { warn.push(`Vulnerability was unclear; using ${tx.vul}.`); vul = tx.vul; }
    if (!a && !tx.vul) warn.push('Check the vulnerability.');
    const con = contract(calls, dealer), firstGone = k => SEATS.filter(s => gone[s][k]).sort((x, y) => gone[x][k].t - gone[y][k].t)[0];
    const leader = con ? next(con.declarer) : firstGone(0) || next(dealer), trump = con ? con.strain : '';
    const tricks = order(seq, leader, trump);
    if (con && tricks.length && !missing.length) { const lag = tricks.map((tr, i) => tr.length === 4 ? gone[tr[0].s][i].t - gone[firstGone(i)][i].t : 0), bad = lag.filter(x => x > .2);
      if (Env.debug) Env.debug(lag); if (bad.length > 1 || bad.some(x => x > .6)) warn.push(`Trick ${lag.findIndex(x => x > .2) + 1}: the order seen doesn't match who should be on lead. Check the trumps and the play.`);
      const rev = revoke(tricks, hands); if (rev) warn.push(rev); }
    SEATS.forEach(s => hands[s] = sortCards(hands[s]));
    return { dealer, vul, hands, calls, plays: tricks.flat().map(p => p.c), warn };
  }
  const NAME = { N: 'North', E: 'East', S: 'South', W: 'West' }, show = c => ({ S: '♠', H: '♥', D: '♦', C: '♣' })[c[0]] + (c[1] === 'T' ? '10' : c[1]);
  return { load, Reader, Env, order, revoke, calibrate, strip, readStrip, readAuction, readText, contract, auctionError, winner, next, sortCards, show, NAME, SEATS, SUITS, RANKS, IW, RH, SH, RV, SV, boxed, bbox };
})();
