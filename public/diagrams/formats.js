// Reads and writes PBN and LIN. A board: {board, dealer, vul, hands:{N,E,S,W} as [spades,hearts,diamonds,clubs] or null, calls, lead, contract, declarer, names}
const Formats = (() => {
  const SEATS = 'NESW', ORDER = 'AKQJT98765432X', SUIT = 'SHDC';
  const next = (s, n = 1) => SEATS[(SEATS.indexOf(s) + n) % 4];
  const blank = () => ({board: '', dealer: '', vul: '', hands: {N: null, E: null, S: null, W: null}, calls: [], lead: '', names: {}});
  const tidy = t => [...t.toUpperCase().replace(/10/g, 'T').replace(/[-–—]/g, '')].filter(c => ORDER.includes(c)).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
  const vulOf = t => ({none: 'None', love: 'None', '-': 'None', o: 'None', '0': 'None', ns: 'NS', n: 'NS', ew: 'EW', e: 'EW', all: 'Both', both: 'Both', b: 'Both'})[String(t).trim().toLowerCase().replace(/[\s-](?=\w)/g, '')] || '';
  const call = t => { t = t.toUpperCase().replace(/[!*?].*$/, '').replace(/NT$/, 'N'); return {P: 'P', PASS: 'P', '-': 'P', D: 'X', X: 'X', DBL: 'X', R: 'XX', XX: 'XX', RDBL: 'XX'}[t] || (/^[1-7][CDHSN]$/.test(t) ? t : ''); };
  // Board 1-16 pattern
  function byNumber(n) { const v = ['None', 'NS', 'EW', 'Both'], k = (n - 1) % 16; return n > 0 ? {dealer: SEATS[k % 4], vul: v[(k + (k >> 2)) % 4]} : {}; }
  function contract(b) {
    let last = -1, dbl = ''; b.calls.forEach((c, i) => { if (/^[1-7]/.test(c)) { last = i; dbl = ''; } else if (c[0] === 'X') dbl = c; }); if (last < 0 || !b.dealer) return null;
    const c = b.calls[last], first = b.calls.findIndex((x, i) => i % 2 === last % 2 && /^[1-7]/.test(x) && x[1] === c[1]); return {level: c[0], strain: c[1], dbl, by: next(b.dealer, first)};
  }
  // Auction rules: what may be called next, and the first call that isn't legal
  const rank = c => +c[0] * 5 + 'CDHSN'.indexOf(c[1]);
  function state(calls) { let hi = 0, who = -1, x = 0, p = 0, bid = false; calls.forEach((c, i) => { if (c === 'P') p++; else { p = 0; if (c === 'X') x = 1; else if (c === 'XX') x = 2; else { hi = rank(c); who = i; x = 0; bid = true; } } }); const n = calls.length, them = bid && (n - who) % 2 === 1; return {hi, over: bid ? p >= 3 : p >= 4, dbl: them && !x && bid, rdbl: bid && !them && x === 1}; }
  function legal(calls) { for (let i = 0; i < calls.length; i++) { const s = state(calls.slice(0, i)), c = calls[i]; if (s.over || (c === 'X' && !s.dbl) || (c === 'XX' && !s.rdbl) || (/^\d/.test(c) && rank(c) <= s.hi)) return `Call ${i + 1} in the auction isn't legal.`; } return ''; }
  // Fill in the one hand that is missing when the other three are complete
  function complete(b) {
    const gone = SEATS.split('').filter(s => !b.hands[s]), full = s => b.hands[s] && b.hands[s].join('').length === 13 && !b.hands[s].join('').includes('X');
    if (gone.length === 1 && SEATS.split('').every(s => s === gone[0] || full(s))) b.hands[gone[0]] = [0, 1, 2, 3].map(i => ORDER.slice(0, 13).split('').filter(c => !SEATS.split('').some(s => b.hands[s] && b.hands[s][i].includes(c))).join(''));
    return b;
  }

  function deal(t) { // N:AKQ.JT9.876.5432 ...
    const m = /([NESW])\s*:\s*(.+)/i.exec(t.replace(/\s+/g, ' ')); if (!m) return null; const h = {N: null, E: null, S: null, W: null};
    m[2].trim().split(' ').slice(0, 4).forEach((x, i) => { const p = x.split('.'); if (p.length > 1 && p.length < 5) h[next(m[1].toUpperCase(), i)] = [0, 1, 2, 3].map(k => tidy(p[k] || '')); }); return Object.values(h).some(Boolean) ? h : null;
  }
  function pbn(text) {
    const out = []; let b = null, sect = ''; const body = text.replace(/\{[^}]*\}/g, ' ');
    const open = () => { b = blank(); b.auc = ''; b.pl = ''; out.push(b); };
    for (const line of body.split(/\r?\n/)) {
      if (/^\s*[%;]/.test(line)) continue;
      const tags = [...line.matchAll(/\[\s*(\w+)\s+"([^"]*)"\s*\]/g)];
      if (!tags.length) { if (b && sect === 'Auction') b.auc += ' ' + line; if (b && sect === 'Play' && !b.pl) b.pl = line; continue; }
      for (const [, k, v] of tags) {
        sect = k; if (!b || (k === 'Event' && b.hands.seen) || (k === 'Board' && (b.board || b.hands.seen)) || (k === 'Deal' && b.hands.seen)) { const keep = b; open(); if (k === 'Deal' && keep) b.board = ''; }
        if (k === 'Board') b.board = v; else if (k === 'Dealer') b.dealer = /^[NESW]$/i.test(v) ? v.toUpperCase() : ''; else if (k === 'Vulnerable') b.vul = vulOf(v);
        else if (k === 'Deal') { const h = deal(v); if (h) { b.hands = h; Object.defineProperty(b.hands, 'seen', {value: true}); } }
        else if (k === 'Auction') b.first = v.toUpperCase(); else if (k === 'Play') b.onlead = v.toUpperCase();
        else if (/^(North|East|South|West)$/.test(k) && v && v !== '?') b.names[k[0]] = v;
      }
    }
    return out.filter(x => x.hands.seen).map(x => {
      if (!x.dealer && /^[NESW]$/.test(x.first || '')) x.dealer = x.first;
      for (const t of x.auc.replace(/\$\d+|=\d+=/g, ' ').split(/\s+/)) { if (/^AP$/i.test(t)) { let p = 0; while (x.calls[x.calls.length - 1 - p] === 'P') p++; const need = x.calls.some(c => c !== 'P') ? 3 : 4; while (p++ < need) x.calls.push('P'); } else { const c = call(t); if (c && t !== '-') x.calls.push(c); } }
      const l = /^\s*([SHDC][AKQJT2-9])\b/i.exec(x.pl); if (l) x.lead = l[1].toUpperCase(); delete x.auc; delete x.pl; delete x.first; delete x.onlead; x.hands = {...x.hands}; return complete(x);
    });
  }
  function linHand(t) { const h = ['', '', '', '']; let k = -1; for (const c of t.toUpperCase().replace(/10/g, 'T')) { const i = SUIT.indexOf(c); if (i >= 0) k = i; else if (k >= 0) h[k] += c; } return k < 0 ? null : h.map(tidy); }
  function lin(text) {
    const out = [], t = text.replace(/\r?\n/g, ''), re = /([a-z]{2})\|([^|]*)\|/gi; let m, b = null, no = '', names = {}, vul = '';
    while ((m = re.exec(t))) {
      const k = m[1].toLowerCase(), v = m[2];
      if (k === 'qx') no = (/\d+/.exec(v) || [''])[0];
      else if (k === 'pn') { const p = v.split(','); names = {}; ['S', 'W', 'N', 'E'].forEach((s, i) => { if (p[i]) names[s] = p[i]; }); if (b && !Object.keys(b.names).length) b.names = names; }
      else if (k === 'md') {
        const d = /^[1-4]/.test(v) ? 'SWNE'[v[0] - 1] : '', p = v.replace(/^\d/, '').split(','), h = {N: null, E: null, S: null, W: null}; ['S', 'W', 'N', 'E'].forEach((s, i) => { h[s] = linHand(p[i] || ''); });
        if (b && !b.calls.length && !b.lead && JSON.stringify(b.hands) === JSON.stringify(complete({hands: {...h}}).hands)) continue;
        b = {...blank(), hands: h, dealer: d, names, board: no}; no = ''; out.push(complete(b));
      } else if (k === 'sv') { if (b) b.vul = vulOf(v); }
      else if (!b) continue;
      else if (k === 'ah') { const n = /\d+/.exec(v); if (n && !b.board) b.board = n[0]; }
      else if (k === 'mb') { const c = call(v); if (c) b.calls.push(c); }
      else if (k === 'pc' && !b.lead && /^[SHDC][AKQJT2-9]$/i.test(v)) b.lead = v.toUpperCase();
    }
    return out;
  }
  function link(text) { // BBO hand viewer address, with lin= or with n=, e=, s=, w=
    let q; try { q = new URL(text.trim()).searchParams; } catch (e) { return []; }
    if (q.get('lin')) return lin(q.get('lin')); const b = blank(); for (const s of SEATS) { const v = q.get(s.toLowerCase()); if (v) b.hands[s] = linHand(v); } if (!Object.values(b.hands).some(Boolean)) return [];
    b.dealer = (q.get('d') || '').toUpperCase(); b.vul = vulOf(q.get('v') || ''); b.board = q.get('b') || ''; b.calls = (q.get('a') || '').toUpperCase().match(/[1-7][CDHSN]|P|D|R|X+/g)?.map(call).filter(Boolean) || []; const p = /^[SHDC][AKQJT2-9]/i.exec(q.get('p') || ''); b.lead = p ? p[0].toUpperCase() : ''; return [complete(b)];
  }
  function read(text) {
    const t = text.trim(); let r = []; if (/^https?:\/\//i.test(t)) r = link(t); if (!r.length && /md\|/i.test(t)) { let u = t; if (/%7C|%2C/i.test(t)) try { u = decodeURIComponent(t); } catch (e) {} r = lin(u); } if (!r.length && /\[\s*Deal\s/i.test(t)) r = pbn(t);
    if (!r.length) { const h = deal(t); if (h) r = [complete({...blank(), hands: h})]; }
    for (const b of r) { const d = byNumber(parseInt(b.board)); if (!b.dealer) b.dealer = d.dealer || ''; if (!b.vul) b.vul = d.vul || ''; }
    return r;
  }
  function toPBN(b) {
    const d = b.dealer || 'N', h = s => b.hands[s] ? b.hands[s].join('.') : '-', con = contract(b); let o = `[Board "${b.board}"]\n[Dealer "${d}"]\n[Vulnerable "${{Both: 'All'}[b.vul] || b.vul || 'None'}"]\n[Deal "N:${[...SEATS].map(h).join(' ')}"]\n`;
    if (con) o += `[Declarer "${con.by}"]\n[Contract "${con.level}${con.strain === 'N' ? 'NT' : con.strain}${con.dbl}"]\n`; if (b.calls.length) { o += `[Auction "${d}"]\n`; const c = b.calls.map(x => x === 'P' ? 'Pass' : x.replace(/N$/, 'NT')); for (let i = 0; i < c.length; i += 4) o += c.slice(i, i + 4).join(' ') + '\n'; } if (con && b.lead) o += `[Play "${next(con.by)}"]\n${b.lead}\n`; return o;
  }
  function toLIN(b) {
    const h = s => b.hands[s] ? b.hands[s].map((x, i) => SUIT[i] + [...x].reverse().join('')).join('') : ''; let o = `st||md|${'SWNE'.indexOf(b.dealer || 'S') + 1}${['S', 'W', 'N', 'E'].map(h).join(',')}|rh||ah|Board ${b.board || 1}|sv|${{NS: 'n', EW: 'e', Both: 'b'}[b.vul] || 'o'}|`;
    o += b.calls.map(c => `mb|${{P: 'p', X: 'd', XX: 'r'}[c] || c}|`).join(''); return o + 'pg||' + (b.lead ? `pc|${b.lead}|` : '');
  }
  return {SEATS, ORDER, SUIT, next, blank, tidy, call, byNumber, contract, rank, state, legal, complete, linHand, read, toPBN, toLIN};
})();
