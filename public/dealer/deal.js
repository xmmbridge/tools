// Dealing, themes, the contract a hand is judged on, and how hard it is. No page code, so tests/dealer.js can check it.
// A hand is four strings, spades to clubs. A deal is four hands, in the order N E S W.
(() => {
const RANKS = 'AKQJT98765432', SEATS = 'NESW', SUITS = 'SHDC', sum = a => a.reduce((x, y) => x + y, 0);
const hcp = h => { let n = 0; for (const s of h) for (const c of s) n += 'JQKA'.indexOf(c) + 1; return n; }, lens = h => h.map(s => s.length), shape = h => lens(h).sort((a, b) => b - a).join(''), balanced = h => ['4333', '4432', '5332'].includes(shape(h));
const show = d => 'N:' + d.map(h => h.join('.')).join(' '), turn = (d, k) => d.map((_, i) => d[(i - k + 8) % 4]); // turn: every hand moves k seats to the left
const dealer = n => (n - 1) % 4, VUL = ['None', 'NS', 'EW', 'All', 'NS', 'EW', 'All', 'None', 'EW', 'All', 'None', 'NS', 'All', 'None', 'NS', 'EW'], vul = n => VUL[(n - 1) % 16];

// A fair whole number below n, from the browser's secure random source
let pool = new Uint32Array(1024), at = 1024;
function below(n) { const top = Math.floor(2 ** 32 / n) * n; for (;;) { if (at >= 1024) { crypto.getRandomValues(pool); at = 0; } const x = pool[at++]; if (x < top) return x % n; } }
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pack = Array.from({ length: 52 }, (_, i) => i);
function random() { const p = shuffle(pack.slice()); return [0, 1, 2, 3].map(s => { const h = ['', '', '', '']; for (const c of p.slice(s * 13, s * 13 + 13).sort((a, b) => a - b)) h[c / 13 | 0] += RANKS[c % 13]; return h; }); }

// Would this hand open? 12 points, the rule of 20, a weak two or a long suit
const weak2 = h => { const p = hcp(h), l = lens(h); if (p < 6 || p > 10 || Math.max(...l) !== 6 || l.includes(0) || l[3] === 6) return false; const i = l.indexOf(6); return !(i !== 0 && l[0] > 3) && !(i !== 1 && l[1] > 3) && [...h[i]].filter(c => 'AKQJT'.includes(c)).length >= 2; };
const opens = h => { const p = hcp(h), l = lens(h).sort((a, b) => b - a); return p >= 12 || p >= 10 && p + l[0] + l[1] >= 20 || weak2(h) || l[0] >= 7 && p >= 5; };

// ---- themes: o opens, l sits on the left, p is partner, r is on the right ----
const nt = h => balanced(h) && hcp(h) >= 15 && hcp(h) <= 17, over = h => { const p = hcp(h), l = lens(h); return p >= 8 && p <= 16 && l.some((n, i) => n >= 5 && i < 3 && [...h[i]].filter(c => 'AKQJT'.includes(c)).length >= 2); };
const THEMES = {
  nt: { name: '1NT openings', about: 'The opener has 15 to 17 points, balanced.', ok: o => nt(o) },
  stayman: { name: 'Stayman and transfers', about: 'The opener has 15 to 17 balanced. Partner has a five-card major, or a four-card major with 8 or more points.', ok: (o, l, p) => nt(o) && (Math.max(p[0].length, p[1].length) >= 5 || Math.max(p[0].length, p[1].length) === 4 && hcp(p) >= 8) },
  weak2: { name: 'Weak twos', about: 'The opener has 6 to 10 points and a six-card suit, in spades, hearts or diamonds.', ok: o => weak2(o) },
  strong2: { name: 'Strong 2♣', about: 'The opener has 22 or more points.', ok: o => hcp(o) >= 22 },
  slam: { name: 'Slam zone', about: 'The opener’s side has 32 or more points, or 29 or more with a nine-card major.', ok: (o, l, p) => { const a = hcp(o), t = a + hcp(p); return a >= 12 && (t >= 32 || t >= 29 && (o[0].length + p[0].length >= 9 || o[1].length + p[1].length >= 9)); } },
  both: { name: 'Both sides bidding', about: 'The opener has an opening bid, and the next player has a good five-card suit to overcall.', ok: (o, l) => hcp(o) >= 11 && hcp(o) <= 17 && opens(o) && over(l) },
};
// A theme of the user's own: for each of o l p r, points and suit lengths as [low, high], and balanced or not
const fits = (h, w) => { if (!w) return true; const p = hcp(h); if (w.p && (p < w.p[0] || p > w.p[1])) return false; if (w.bal && !balanced(h)) return false; return !w.s || w.s.every((r, i) => !r || h[i].length >= r[0] && h[i].length <= r[1]); };

// ---- the contract a sensible pair would reach: {level, strain: 0-4 (S H D C NT), by: seat} ----
function contract(d) {
  const pts = d.map(hcp), ns = pts[0] + pts[2], ew = pts[1] + pts[3], a = ns > ew || ns === ew && d[0][0].length + d[2][0].length >= d[1][0].length + d[3][0].length ? 0 : 1, x = d[a], y = d[a + 2], p = Math.max(ns, ew), fit = SUITS.split('').map((_, i) => x[i].length + y[i].length);
  let t = 4; if (Math.max(fit[0], fit[1]) >= 8) t = fit[0] >= fit[1] ? 0 : 1; else if (Math.max(fit[2], fit[3]) >= 9 && Math.min(...lens(x), ...lens(y)) < 2) t = fit[2] >= fit[3] ? 2 : 3;
  const level = p >= 37 ? 7 : p >= 32 ? 6 : p >= 24 ? [4, 4, 5, 5, 3][t] : t === 4 ? (p === 23 ? 2 : 1) : t < 2 ? 2 : 3;
  const first = t < 4 && x[t].length !== y[t].length ? x[t].length > y[t].length : pts[a] >= pts[a + 2]; return { level, strain: t, by: first ? a : a + 2 };
}
// Do these hands suit a contract the teacher has fixed?
function suits(d, c) {
  const x = d[c.by], y = d[(c.by + 2) % 4], p = hcp(x) + hcp(y), t = c.strain, [lo, hi] = c.level === 7 ? [34, 40] : c.level === 6 ? [30, 36] : c.level === 5 ? (t < 2 ? [26, 31] : [23, 30]) : c.level === 4 && t < 2 || c.level >= 3 && t === 4 ? [23, c.level === 3 || t < 2 ? 30 : 33] : [18, 24];
  if (p < lo || p > hi) return false; if (t === 4) return Math.max(x[0].length + y[0].length, x[1].length + y[1].length) < 8 && hcp(x) >= hcp(y); return x[t].length + y[t].length >= 8 && x[t].length >= y[t].length && x[t].length >= 4;
}

// ---- difficulty ----
// The hand is played out with everyone playing well. Each time the side that can succeed has a choice, count what share of its cards keep it on course.
// The score adds up how narrow those choices were, in bits: 1 for every time only half the cards are good enough.
// Following suit with the textbook card costs nothing when that card is right, and one extra when it is wrong.
const beats = (x, y, t) => x.s === y.s ? x.r > y.r : x.s === t; // does x beat y, the best card so far?
function textbook(r, table, led, trump, decl) { // the option a player would pick by habit, or -1 when it's a real decision
  if (!table.length || r.suit[0] !== led) return -1; let b = 0; table.forEach((x, i) => { if (i && beats(x, table[b], trump)) b = i; }); const top = table[b], j = table.length, o = r.rank.map((v, i) => ({ v, i })).sort((x, y) => x.v - y.v), low = o[0], win = o.find(x => beats({ s: led, r: x.v }, top, trump));
  if (j === 1) return low.i; if (j === 3) return b === 1 || !win ? low.i : win.i; return decl ? -1 : b === 0 && table[0].r >= 11 || !win ? low.i : o[o.length - 1].i;
}
function hardness(d, c, solve, tricks = 9) {
  const left = d.map(h => h.slice()), out = { score: 0, moments: 0, side: '' }, need = c.level + 6; let lead = (c.by + 1) % 4, mine = 0, goal = null; // mine: declarer's tricks so far
  for (let k = 0; k < tricks; k++) {
    const table = []; let who = lead;
    for (let j = 0; j < 4; j++, who = (who + 1) % 4) {
      const decl = (who - c.by + 4) % 2 === 0, r = solve({ trump: c.strain, first: lead, currentTrickSuit: table.map(x => x.s), currentTrickRank: table.map(x => x.r), remainCards: show(left) }, true), best = Math.max(...r.score), rest = 13 - k;
      if (goal === null) { const makes = mine + rest - best; out.tricks = makes; out.over = makes - need; if (makes !== need && makes !== need - 1) return out; goal = makes === need; out.side = goal ? 'declarer' : 'defence'; }
      // r.score is tricks still to come for the side on play. The goal is need tricks for declarer, or 14 - need for the defenders.
      const have = decl ? mine : k - mine, want = decl ? need : 14 - need, good = r.score.map(v => have + v >= want); let pick = 0;
      if (decl === goal && r.cards > 1) { const g = good.filter(Boolean).length; const h = textbook(r, table, table[0]?.s, c.strain, decl); if (g && g < r.cards && !(h >= 0 && good[h])) { out.score += (h >= 0 ? 1 : 0) + Math.log2(r.cards / g) * (table.length && h < 0 && r.suit[0] !== table[0].s ? .5 : 1); out.moments++; } }
      // Play on with the smallest of the best cards
      let low = 99; r.score.forEach((v, i) => { if (v !== best) return; let x = r.rank[i]; for (let b = 2; b < x; b++) if (r.equals[i] >> b & 1) { x = b; break; } const cost = x + (r.suit[i] === c.strain ? 5 : 0); if (cost < low) { low = cost; pick = { s: r.suit[i], r: x }; } });
      const ch = RANKS[14 - pick.r]; left[who] = left[who].map((s, i) => i === pick.s ? s.replace(ch, '') : s); table.push({ ...pick, who });
    }
    let w = table[0]; for (const x of table.slice(1)) if (x.s === w.s ? x.r > w.r : x.s === c.strain) w = x; lead = w.who; if ((lead - c.by + 4) % 2 === 0) mine++;
  }
  return out;
}
// A third of random hands that turn on the contract itself are easy, a quarter are hard. Overtricks count as easy, and hopeless contracts as neither.
const levelOf = r => r.over > 0 ? 'easy' : !r.side ? '' : r.score < 4.5 ? 'easy' : r.score < 9.5 ? 'medium' : 'hard';

// ---- one board ----
// spec: {theme, own, sits: 'dealer' or a seat, fixed: contract, level, pass, dd}. seat: who should declare, or null. dd: {table, cards}, or null when not needed.
function make(spec, board, seat, dd, tries = 3e6) {
  const themed = spec.own ? (o, l, p, r) => fits(o, spec.own.o) && fits(l, spec.own.l) && fits(p, spec.own.p) && fits(r, spec.own.r) : spec.theme ? THEMES[spec.theme].ok : null, main = spec.sits === 'dealer' || !spec.sits ? dealer(board) : SEATS.indexOf(spec.sits);
  for (let n = 0; n < tries; n++) {
    let d = random(), c, r = null; if (spec.pass && !d.some(opens)) continue;
    if (themed) { if (!themed(...d)) continue; d = turn(d, main); } else if (spec.fixed && !suits(d, spec.fixed)) continue;
    c = spec.fixed || contract(d); if (!themed && !spec.fixed && seat !== null) { const k = (seat - c.by + 4) % 4; d = turn(d, k); c = { ...c, by: seat }; }
    if (spec.level || spec.fixed) { r = hardness(d, c, dd.cards, spec.level ? 9 : 1); if (spec.level ? levelOf(r) !== spec.level : r.over < -1 || r.over > 1) continue; }
    return { board, d, c, table: spec.dd ? dd.table(show(d)).map(x => [...x]) : null };
  }
  return null;
}
// Who should declare each board of a set: everyone equally often, in no order
const turns = n => { const a = []; const extra = shuffle([0, 1, 2, 3]); for (let i = 0; i < n; i++) a.push(i < n - n % 4 ? i % 4 : extra[i % 4]); return shuffle(a); };

// ---- files ----
const two = n => String(n).padStart(2, '0'), STRAIN = ['S', 'H', 'D', 'C', 'NT'];
function pbn(boards, event, date, fixed) {
  const q = s => String(s).replace(/[\\"]/g, "'"), out = ['% PBN 2.1', '% EXPORT', ''];
  for (const b of boards) {
    const t = [['Event', event], ['Site', ''], ['Date', `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())}`], ['Board', b.board], ['West', ''], ['North', ''], ['East', ''], ['South', ''], ['Dealer', SEATS[dealer(b.board)]], ['Vulnerable', vul(b.board)], ['Deal', show(b.d)], ['Scoring', ''], ['Declarer', fixed ? SEATS[b.c.by] : ''], ['Contract', fixed ? b.c.level + STRAIN[b.c.strain] : ''], ['Result', '']];
    for (const [k, v] of t) out.push(`[${k} "${q(v)}"]`);
    if (b.table) { out.push('[OptimumResultTable "Declarer;Denomination\\2R;Result\\2R"]'); [0, 2, 1, 3].forEach(s => [4, 0, 1, 2, 3].forEach(x => out.push(`${SEATS[s]} ${STRAIN[x].padStart(2)} ${String(b.table[x][s]).padStart(2)}`))); }
    out.push('');
  }
  return out.join('\r\n');
}
const PLACES = ['set', 'pbn', 'sets', 'boards', 'level', 'date'];
function fileNames(pattern, o) { // o: {sets, pbns, boards, level, date}. One folder per set, when a set has several files and there are several sets.
  const pbns = o.pbns || 1, d = o.date, base = pattern.trim() || 'Hands [set]', part = o.sets > 1 && !/\[set\]/i.test(base) ? base + ' [set]' : base, many = pbns > 1 && !/\[pbn\]/i.test(part) ? part + ' PBN [pbn]' : part;
  const fill = (s, set, pbn) => s.replace(/\[(\w+)\]/g, (m, k) => ({ set, pbn, sets: o.sets, boards: o.boards, level: o.level || 'Random', date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` })[k.toLowerCase()] ?? m).replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'Hands';
  const pad = (n, top) => String(n).padStart(Math.max(2, String(top).length), '0'), span = top => top > 1 ? pad(1, top) + '-' + pad(top, top) : pad(1, top), folders = o.sets > 1 && pbns > 1;
  return { files: Array.from({ length: o.sets * pbns }, (_, i) => fill(many, pad(Math.floor(i / pbns) + 1, o.sets), pad(i % pbns + 1, pbns))), folders: folders ? Array.from({ length: o.sets }, (_, i) => 'Set ' + pad(i + 1, o.sets)) : null, zip: fill(many, span(o.sets), span(pbns)) };
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
function zip(files, date) { // files: [[name, text], ...]. Stored without compression, which every system can open.
  const E = new TextEncoder(), parts = [], dir = []; let at = 0; const time = date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1, day = date.getFullYear() - 1980 << 9 | date.getMonth() + 1 << 5 | date.getDate();
  const rec = (sig, f) => { const b = new DataView(new ArrayBuffer(f.reduce((n, x) => n + x[0], 4))); b.setUint32(0, sig, true); let p = 4; for (const [w, v] of f) { w === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += w; } return new Uint8Array(b.buffer); };
  for (const [name, text] of files) { const n = E.encode(name), b = E.encode(text), same = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]], h = rec(0x04034b50, same); parts.push(h, n, b); dir.push(rec(0x02014b50, [[2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += h.length + n.length + b.length; }
  const size = dir.reduce((n, x) => n + x.length, 0); return [...parts, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])];
}
const API = { levelOf, make, turns, pbn, PLACES, fileNames, zip, shape, RANKS, SEATS, SUITS, hcp, lens, balanced, show, turn, dealer, vul, below, shuffle, random, opens, weak2, THEMES, fits, contract, suits, hardness }; if (typeof module !== 'undefined') module.exports = API; else self.Deal = API;
})();
