// Work on whole boards: card play, turning the table, and LIN files. Uses PBN (pbn.js) and Formats (diagrams/formats.js).
const Extras = (() => {
  const P = PBN, F = Formats, SEATS = 'NESW', R = 'AKQJT98765432', next = F.next, isSeat = s => s.length === 1 && SEATS.includes(s);
  const finished = c => c.some(x => /^[1-7]/.test(x)) && c.slice(-3).join() === 'P,P,P';
  function bid(doc, k) { const calls = P.auction(doc.games[k]).calls.map(c => c.c), dealer = P.get(doc, k, 'Dealer'); return finished(calls) ? F.contract({calls, dealer}) : null; }
  function declarer(doc, k) { const c = bid(doc, k); if (c) return c.by; const d = P.get(doc, k, 'Declarer').replace('^', '').toUpperCase(); return isSeat(d) ? d : ''; } // never guessed from the cards
  function trumps(doc, k) { const m = /^[1-7](NT?|[SHDC])/i.exec(P.get(doc, k, 'Contract')), c = bid(doc, k); return m ? m[1][0].toUpperCase() : c ? c.strain : ''; }

  // ---- card play: PBN lists cards in columns by seat; here they are in the order played ----
  function winner(t, tr) { let b = t[0]; for (const p of t) if (p.c[0] === b.c[0] ? R.indexOf(p.c[1]) < R.indexOf(b.c[1]) : p.c[0] === tr) b = p; return b.s; }
  function tricks(doc, k) {
    const p = P.play(doc.games[k]), d = declarer(doc, k), first = p && isSeat(p.leader) ? p.leader : d ? next(d) : '', tr = trumps(doc, k), out = []; let l = first;
    if (p && first) for (const r of p.rows) { const t = []; for (let i = 0; i < 4; i++) { const s = next(l, i), c = r[(SEATS.indexOf(s) - SEATS.indexOf(first) + 4) % 4]; if (!c || c === '-') break; t.push({s, c}); } if (!t.length) break; out.push(t); if (t.length < 4) break; l = winner(t, tr); }
    const full = out.filter(t => t.length === 4), last = out[out.length - 1], won = d ? full.filter(t => (SEATS.indexOf(winner(t, tr)) - SEATS.indexOf(d)) % 2 === 0).length : 0;
    return {first, trumps: tr, declarer: d, tricks: out, won, lost: full.length - won, turn: full.length === 13 || !first ? '' : last && last.length < 4 ? next(last[0].s, last.length) : last ? winner(last, tr) : first, lead: last && last.length < 4 ? last[0].c[0] : ''};
  }
  function insert(doc, g, n, v, after) { let t = P.tag(g, n); if (t) return t; t = P.set(doc, g, n, v); let at = -1; g.tags.forEach((x, i) => { if (x !== t && after.includes(x.name)) at = i; }); const i = g.tags.indexOf(t), end = t.after; if (at >= 0 && at < i - 1) { g.tags.splice(i, 1); g.tags.splice(at + 1, 0, t); const l = g.tags[g.tags.length - 1]; l.after = l.after.replace(/\s*$/, '') + end; t.after = doc.eol; if (!/\n\s*$/.test(g.tags[at].after)) g.tags[at].after += doc.eol; } return t; }
  function setTricks(doc, k, first, list) {
    const g = doc.games[k]; if (!list.length && !P.tag(g, 'Play')) return; const t = insert(doc, g, 'Play', first, ['Auction', 'Note']), raw = {}, notes = []; let last = '';
    for (const p of P.pieces(t.after)) { if (p.c) { notes.push(p.s); continue; } for (const w of p.s.split(/\s+/).filter(Boolean)) { const m = /^([SHDC])(10|[AKQJT2-9])/i.exec(w); if (m) { last = (m[1] + m[2]).toUpperCase().replace('10', 'T'); raw[last] = w; } else if (last && /^([!?]+|(=\d+=)+|(\$\d+)+)$/.test(w)) raw[last] += ' ' + w; else last = ''; } }
    if (t.value !== first) P.set(doc, g, 'Play', first); const rows = list.map(x => [0, 1, 2, 3].map(i => { const q = x.find(y => y.s === next(first, i)); return q ? raw[q.c] || q.c : '- '; }).join(' ').trimEnd()), done = list.length === 13 && list[12].length === 4; if (rows.length && !done) rows.push('*');
    t.after = ['', ...rows, ...notes].join(doc.eol) + (/\s*$/.exec(t.after)[0] || doc.eol);
  }

  // ---- turning the table: everything moves q seats clockwise together, so the bidding and play are unchanged ----
  const swap = v => v.replace(/\b(NS|EW)\b/g, x => x === 'NS' ? 'EW' : 'NS');
  function words(text, q) { const W = ['north', 'east', 'south', 'west']; return text.replace(/\b(north|east|south|west)\b/gi, x => { const w = W[(W.indexOf(x.toLowerCase()) + q) % 4]; return x === x.toUpperCase() ? w.toUpperCase() : x[0] < 'a' ? w[0].toUpperCase() + w.slice(1) : w; }).replace(/\b([NE])([-\/]?)([SW])\b/g, (x, a, m, b) => q % 2 && (a + b === 'NS' || a + b === 'EW') ? (a === 'N' ? 'E' + m + 'W' : 'N' + m + 'S') : x); }
  function turn(doc, k, q, notes) {
    q = ((q % 4) + 4) % 4; if (!q) return; const g = doc.games[k], to = s => next(s, q), h = P.hands(P.get(doc, k, 'Deal')), dd = P.getDD(g), nh = {}, full = {N: 'North', E: 'East', S: 'South', W: 'West'}; for (const s of SEATS) nh[to(s)] = h[s]; if (P.tag(g, 'Deal')) P.setHands(doc, g, nh);
    const names = [...SEATS].map(s => [to(s), P.tag(g, full[s]) ? P.tag(g, full[s]).value : null]); for (const [s, v] of names) if (v !== null && (v || P.tag(g, full[s]))) P.set(doc, g, full[s], v); else if (v === null && P.tag(g, full[s])) P.set(doc, g, full[s], '');
    for (const n of ['Dealer', 'Auction', 'Play', 'Declarer']) { const t = P.tag(g, n); if (t) { const v = t.value.replace('^', ''); if (isSeat(v)) P.set(doc, g, n, t.value.replace(v, to(v))); } }
    if (q % 2) for (const t of [...g.tags]) { if (t.name === 'Vulnerable') { const v = {NS: 'EW', EW: 'NS', 'N-S': 'EW', 'E-W': 'NS'}[t.value.toUpperCase()]; if (v) P.set(doc, g, 'Vulnerable', v); } else if (/^Score(IMP|MP|Percentage|Rubber)?$/.test(t.name)) P.set(doc, g, t.name, swap(t.value)); }
    if (dd) P.setDD(doc, g, dd.map(r => { const o = []; r.forEach((v, i) => o[(i + q) % 4] = v); return o; })); else for (const n of g.tags.map(t => t.name)) if (P.SOLVED.test(n)) P.drop(g, n);
    if (notes) { const c = P.comments(g).length; for (let i = 0; i < c; i++) { const x = P.comments(g)[i], t = words(x.text, q); if (t !== x.text) P.setComment(doc, g, x, t); } for (const t of g.tags) if (t.name === 'Note') { const v = words(t.value, q); if (v !== t.value) { t.value = v; t.raw = `[Note "${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`; } } }
  }
  const inherits = doc => doc.games.some(g => g.tags.some(t => t.value === '#'));
  // Give each board a number whose usual dealer and vulnerability match it, then put them in order
  function renumber(doc) { P.settle(doc); const used = new Set(), key = []; doc.games.forEach((g, k) => { const d = P.get(doc, k, 'Dealer'), v = (x => x === 'Both' ? 'All' : x)(P.get(doc, k, 'Vulnerable') || 'None'); let n = 1; while (n < 17 && !(P.fresh(n).Dealer === d && P.fresh(n).Vulnerable === v)) n++; if (n > 16) n = 1000 + k; while (used.has(n)) n += 16; used.add(n); key.push([n, g]); }); key.forEach(([n, g]) => { if (n < 1000) P.set(doc, g, 'Board', String(n)); }); doc.games = key.sort((a, b) => a[0] - b[0]).map(x => x[1]); }
  function shares(n) { const a = []; for (let i = 0; i < n; i++) a.push(SEATS[i % 4]); for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- LIN ----
  const clean = t => t.replace(/\^[a-z*^-]/gi, ' ').replace(/@[a-z0-9]/gi, ' ').replace(/[{}]/g, '').replace(/[ \t]+/g, ' ').trim();
  function fromLIN(text) {
    const bs = [], re = /([a-z]{2})\|([^|]*)\|/gi, t = text.replace(/\r?\n/g, ''); let m, b = null, no = '', room = '', names = {}, loose = [], opened = false;
    while ((m = re.exec(t))) {
      const k = m[1].toLowerCase(), v = m[2];
      if (k === 'qx') { const q = /^([oc]?)\D*(\d+)/i.exec(v); opened = true; no = q ? q[2] : ''; room = q ? q[1].toLowerCase() : ''; }
      else if (k === 'pn') { const p = v.split(','); names = {}; 'SWNE'.split('').forEach((s, i) => { const x = p[i] || (p.length > 4 && room === 'c' ? p[i + 4] : ''); if (x) names[s] = x; }); if (b && !Object.keys(b.names).length) b.names = names; }
      else if (k === 'md') { const p = v.replace(/^\d/, '').split(','), h = {}; 'SWNE'.split('').forEach((s, i) => h[s] = F.linHand(p[i] || '')); F.complete({hands: h}); if (b && !opened && !b.calls.length && !b.cards.length && JSON.stringify(b.hands) === JSON.stringify(h)) continue; b = {hands: h, dealer: /^[1-4]/.test(v) ? 'SWNE'[v[0] - 1] : '', vul: '', no, room, names, calls: [], cards: [], claim: '', notes: loose}; loose = []; opened = false; bs.push(b); }
      else if (k === 'nt') { const x = clean(v); if (x) (b && (b.calls.length || b.cards.length) ? b.notes : loose).push(x); }
      else if (!b) continue;
      else if (k === 'sv') b.vul = {o: 'None', '0': 'None', '-': 'None', n: 'NS', e: 'EW', b: 'All'}[v.toLowerCase()[0]] || '';
      else if (k === 'ah') { const n = /\d+/.exec(v); if (n && !b.no) b.no = n[0]; } else if (k === 'mb') { const c = F.call(v); if (c) b.calls.push({c, an: '', alert: v.includes('!')}); } else if (k === 'an') { if (b.calls.length) b.calls[b.calls.length - 1].an = v.trim(); }
      else if (k === 'pc') { for (const c of v.toUpperCase().replace(/10/g, 'T').match(/[SHDC][AKQJT2-9]/g) || []) b.cards.push(c); } else if (k === 'mc') b.claim = v.replace(/\D/g, '');
    }
    if (loose.length && b) b.notes.push(...loose); const doc = P.parse('% PBN 2.1\n\n'), rooms = new Set(bs.map(x => x.room).filter(Boolean)).size > 1, FULL = {N: 'North', E: 'East', S: 'South', W: 'West'};
    bs.forEach((x, k) => {
      const n = parseInt(x.no) || k + 1, std = P.fresh(n), g = P.newGame(doc, n); doc.games.push(g); P.setHands(doc, g, x.hands); P.set(doc, g, 'Dealer', x.dealer || std.Dealer); P.set(doc, g, 'Vulnerable', x.vul || std.Vulnerable); for (const s in x.names) P.set(doc, g, FULL[s], x.names[s]); if (rooms) P.set(doc, g, 'Room', x.room === 'c' ? 'Closed' : 'Open');
      const calls = x.calls.map(c => c.c), d = x.dealer || std.Dealer; if (calls.length) { P.setCalls(doc, g, calls); const ex = x.calls.filter(c => c.an || c.alert).map(c => c.an || 'Alerted'), list = [...new Set(ex)]; if (list.length) { const a = P.tag(g, 'Auction'), w = a.after.split(/(\s+)/); let i = 0; a.after = w.map(y => { if (!y.trim()) return y; const c = x.calls[i++]; return c && (c.an || c.alert) ? `${y} =${list.indexOf(c.an || 'Alerted') + 1}=` : y; }).join(''); let at = g.tags.indexOf(a), end = /\n(\s*\n\s*)$/.exec(a.after); if (end) a.after = a.after.replace(/\s*$/, '\n'); list.forEach((v, j) => g.tags.splice(++at, 0, {name: 'Note', value: `${j + 1}:${v}`, raw: `[Note "${j + 1}:${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`, after: j === list.length - 1 && end ? '\n\n' : '\n'})); } }
      const con = finished(calls) ? F.contract({calls, dealer: d}) : null; if (con) { P.set(doc, g, 'Contract', con.level + (con.strain === 'N' ? 'NT' : con.strain) + con.dbl); P.set(doc, g, 'Declarer', con.by); } else if (calls.length === 4 && calls.every(c => c === 'P')) P.set(doc, g, 'Contract', 'Pass');
      if (con && x.cards.length) { let l = next(con.by); const first = l, list = []; for (let i = 0; i < x.cards.length; i += 4) { const tk = x.cards.slice(i, i + 4).map((c, j) => ({s: next(l, j), c})); list.push(tk); if (tk.length === 4) l = winner(tk, con.strain); } setTricks(doc, k, first, list); const q = tricks(doc, k); if (x.claim) P.set(doc, g, 'Result', x.claim); else if (q.won + q.lost === 13) P.set(doc, g, 'Result', String(q.won)); } else if (x.claim) P.set(doc, g, 'Result', x.claim);
      if (x.notes.length) P.addComment(doc, g, x.notes.join('\n'));
    }); return doc;
  }
  function toLIN(doc) {
    const safe = t => t.replace(/[|\r\n]+/g, ' ').trim(), lines = [], multi = doc.games.length > 1; let notes = 0;
    doc.games.forEach((g, k) => {
      const at = n => P.get(doc, k, n), h = P.hands(at('Deal')); if (!Object.values(h).some(Boolean)) return; notes += P.comments(g).length; const no = at('Board') || k + 1, a = P.auction(g), defs = {}; g.tags.forEach(t => { const m = t.name === 'Note' && /^(\d+):(.*)$/.exec(t.value); if (m) defs[m[1]] = m[2]; });
      const hand = s => h[s] ? h[s].map((x, i) => 'SHDC'[i] + [...x].reverse().join('')).join('') : '', p = ['South', 'West', 'North', 'East'].map(n => safe(at(n).replace(/^\?$/, '') || n).replace(/,/g, ' '));
      let o = `${multi ? `qx|${/closed/i.test(at('Room')) ? 'c' : 'o'}${no}|` : ''}pn|${p.join(',')}|st||md|${'SWNE'.indexOf(at('Dealer') || 'S') + 1}${['S', 'W', 'N', 'E'].map(hand).join(',')}|rh||ah|Board ${no}|sv|${{none: 'o', ns: 'n', ew: 'e', all: 'b', both: 'b'}[at('Vulnerable').toLowerCase()] || 'o'}|`;
      o += a.calls.map(c => { const r = /=(\d+)=/.exec([c.raw, ...c.tail].join(' ')), d = r && defs[r[1]]; return `mb|${{P: 'p', X: 'd', XX: 'r'}[c.c] || c.c}${r ? '!' : ''}|${d && d !== 'Alerted' ? `an|${safe(d)}|` : ''}`; }).join('') + 'pg||'; const t = tricks(doc, k); if (a.calls.length) o += t.tricks.map(x => x.map(y => `pc|${y.c}|`).join('') + 'pg||').join('');
      const res = at('Result').replace(/\D/g, ''); if (res && t.won + t.lost < 13 && a.calls.length) o += `mc|${res}|`; lines.push(o);
    }); return {text: lines.join('\n') + '\n', boards: lines.length, notes};
  }
  return {declarer, trumps, tricks, setTricks, winner, turn, renumber, shares, inherits, fromLIN, toLIN, words};
})();
if (typeof module !== 'undefined') module.exports = Extras;
