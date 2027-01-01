// Reads a PBN file without losing anything. The file is cut into boards, and each board into tags, where every tag
// keeps its exact text plus whatever follows it. Writing joins the pieces again, so only edited parts change.
const PBN = (() => {
  const SEATS = 'NESW', CARDS = 'AKQJT98765432', STARTS = ['Event', 'Board', 'Deal'];
  const ORDER = ['Event', 'Site', 'Date', 'Board', 'West', 'North', 'East', 'South', 'Dealer', 'Vulnerable', 'Deal', 'Scoring', 'Declarer', 'Contract', 'Result'];
  const STRICT = /\[\s*(\w+)\s+"((?:\\.|[^"\\\r\n])*)"\s*\]/y, LOOSE = /\[\s*(\w+)\s+"([^\r\n]*)"\s*\](?=[ \t]*(?:\r?\n|$))/y; // loose: a path ending in a backslash
  const unesc = v => v.replace(/\\(["\\])/g, '$1'), esc = v => v.replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  function parse(text) {
    const doc = {head: '', games: [], eol: /\r\n/.test(text) ? '\r\n' : '\n'}; let g = null, t = null, from = 0, i = 0;
    const flush = to => { const s = text.slice(from, to); if (t) t.after += s; else doc.head += s; };
    while (i < text.length) {
      const c = text[i];
      if (c === '{') { const e = text.indexOf('}', i); i = e < 0 ? text.length : e + 1; continue; }
      if (c === ';' || (c === '%' && (i === 0 || text[i - 1] === '\n'))) { const e = text.indexOf('\n', i); i = e < 0 ? text.length : e; continue; }
      if (c !== '[') { i++; continue; }
      STRICT.lastIndex = LOOSE.lastIndex = i; const m = STRICT.exec(text) || LOOSE.exec(text); if (!m) { i++; continue; }
      flush(i); const name = m[1];
      if (!g || (STARTS.includes(name) && g.tags.some(x => x.name === name))) {
        g = {pre: '', tags: []}; // a comment written just above a board, after a blank line, belongs to that board
        const above = t ? t.after : doc.head, k = /^([\s\S]*\r?\n[ \t]*\r?\n)([^\s][\s\S]*)$/.exec(above); if (k && /^[{;]/.test(k[2])) { if (t) t.after = k[1]; else doc.head = k[1]; g.pre = k[2]; }
        doc.games.push(g);
      }
      t = {name, value: unesc(m[2]), raw: m[0], after: ''}; g.tags.push(t); i += m[0].length; from = i;
    }
    flush(text.length); return doc;
  }
  const textOf = g => g.pre + g.tags.map(t => t.raw + t.after).join(''), write = doc => doc.head + doc.games.map(textOf).join('');

  const tag = (g, n) => g.tags.find(t => t.name === n);
  // "#" means "same as the board before"
  function get(doc, k, n) { for (let i = k; i >= 0; i--) { const t = tag(doc.games[i], n); if (!t) return ''; if (t.value !== '#') return t.value; } return ''; }
  const put = (t, v) => { if (t.value !== v) { t.value = v; t.raw = `[${t.name} "${esc(v)}"]`; } };
  function set(doc, g, n, v) {
    const t = tag(g, n); if (t) return put(t, v); const nt = {name: n, value: v, raw: `[${n} "${esc(v)}"]`, after: doc.eol}; let at = -1; const o = ORDER.indexOf(n);
    g.tags.forEach((x, i) => { const k = ORDER.indexOf(x.name); if (o >= 0 && k >= 0 && k < o) at = i; }); if (o < 0) at = g.tags.length - 1;
    const p = g.tags[at]; if (p) { const last = at === g.tags.length - 1; if (last || o < 0) { const b = /\s*$/.exec(p.after)[0]; p.after = p.after.slice(0, p.after.length - b.length) + doc.eol; nt.after = b.includes('\n') ? b : doc.eol; } else if (!/\n\s*$/.test(p.after)) p.after += doc.eol; } g.tags.splice(at + 1, 0, nt); return nt;
  }
  function drop(g, n) { // remove a tag and its table, but hand any commentary to the tag before it
    const i = g.tags.findIndex(t => t.name === n); if (i < 0) return; const t = g.tags[i], keep = pieces(t.after).filter(p => p.c).map(p => p.s).join('\n'), end = /\s*$/.exec(t.after)[0]; g.tags.splice(i, 1); const p = g.tags[i - 1]; if (p) { if (keep) p.after = p.after.replace(/\s*$/, '\n') + keep + '\n'; if (i === g.tags.length) p.after = p.after.replace(/\s*$/, '') + end; } else g.pre += keep;
  }
  function tidyEnd(doc) { for (const g of doc.games) { const t = g.tags[g.tags.length - 1]; if (!/\n[ \t]*\r?\n[ \t\r\n]*$/.test(t.after)) t.after = t.after.replace(/\s*$/, '') + doc.eol + doc.eol; } }
  function settle(doc) { doc.games.forEach((g, i) => g.tags.forEach(t => { if (t.value === '#') put(t, get(doc, i, t.name)); })); tidyEnd(doc); } // before boards move

  // Section text as comments and everything else
  function pieces(s) { const o = []; let i = 0, a = 0; const cut = e => { if (e > a) o.push({s: s.slice(a, e), at: a}); }; while (i < s.length) { if (s[i] === '{') { cut(i); let e = s.indexOf('}', i); e = e < 0 ? s.length : e + 1; o.push({s: s.slice(i, e), c: 1, at: i}); i = a = e; } else if (s[i] === ';') { cut(i); let e = s.indexOf('\n', i); if (e < 0) e = s.length; o.push({s: s.slice(i, e), c: 1, at: i}); i = a = e; } else i++; } cut(s.length); return o; }
  function comments(g) { const o = [], f = (s, k) => pieces(s).forEach(p => { if (p.c) o.push({k, at: p.at, len: p.s.length, after: k < 0 ? '' : g.tags[k].name, text: p.s[0] === '{' ? p.s.slice(1).replace(/\}$/, '') : p.s.slice(1).replace(/\r$/, '')}); }); f(g.pre, -1); g.tags.forEach((t, k) => f(t.after, k)); return o; }
  function setComment(doc, g, c, text) { const v = text.replace(/[{}]/g, m => m === '{' ? '(' : ')').replace(/\r?\n/g, doc.eol), put = s => s.slice(0, c.at) + (v.trim() ? `{${v}}` : '') + s.slice(c.at + c.len); if (c.k < 0) g.pre = put(g.pre); else g.tags[c.k].after = put(g.tags[c.k].after); }
  function addComment(doc, g, text) { const t = tag(g, 'Auction') || g.tags[g.tags.length - 1], b = /\s*$/.exec(t.after)[0]; t.after = t.after.slice(0, t.after.length - b.length) + doc.eol + `{${text.replace(/[{}]/g, '').replace(/\r?\n/g, doc.eol)}}` + (b || doc.eol); }

  const sort = s => [...s].sort((a, b) => CARDS.indexOf(a) - CARDS.indexOf(b)).join('');
  function hands(v) { const m = /^\s*([NESW])\s*:\s*(.*)$/i.exec(v), h = {N: null, E: null, S: null, W: null}; if (!m) return h; m[2].trim().split(/\s+/).slice(0, 4).forEach((x, i) => { const p = x.split('.'); if (x !== '-' && x) h[SEATS[(SEATS.indexOf(m[1].toUpperCase()) + i) % 4]] = [0, 1, 2, 3].map(k => sort((p[k] || '').toUpperCase().replace(/10/g, 'T').replace(/[^AKQJT2-9]/g, ''))); }); return h; }
  function setHands(doc, g, h) { const t = tag(g, 'Deal'), a = t && /^\s*([NESW])/i.exec(t.value), s = a ? a[1].toUpperCase() : 'N'; set(doc, g, 'Deal', s + ':' + [0, 1, 2, 3].map(i => h[SEATS[(SEATS.indexOf(s) + i) % 4]]).map(x => x ? x.map(sort).join('.') : '-').join(' ')); }

  const CALL = /^(?:([1-7])(C|D|H|S|NT?)|(PASS|P)|(XX|R|RDBL)|(X|D|DBL)|(AP))$/i;
  const norm = m => m[1] ? m[1] + m[2][0].toUpperCase() : m[3] ? 'P' : m[4] ? 'XX' : m[5] ? 'X' : 'AP';
  function auction(g) { // calls, each with the notes attached to it, then whatever follows the last call
    const t = tag(g, 'Auction'), out = {calls: [], lead: '', post: [], odd: []}; if (!t) return out; let last = null;
    for (const p of pieces(t.after)) { if (p.c) { if (last) last.tail.push(p.s); else out.post.push(p.s); continue; } for (const w of p.s.split(/\s+/).filter(Boolean)) { const k = /^(.*?)([!?]+|(?:=\d+=)+|\$\d+)*$/.exec(w), m = CALL.exec(w.replace(/([!?]+|=\d+=|\$\d+)+$/, '')); if (m) { const c = norm(m), extra = w.slice(m[0].length); if (c === 'AP') { let n = 0; while (out.calls.length - 1 - n >= 0 && out.calls[out.calls.length - 1 - n].c === 'P') n++; const need = out.calls.some(x => x.c !== 'P') ? 3 : 4; for (; n < need; n++) out.calls.push(last = {c: 'P', raw: 'Pass', tail: []}); } else out.calls.push(last = {c, raw: w, tail: []}); } else if (/^([!?]+|(=\d+=)+|(\$\d+)+)$/.test(w)) { if (last) last.tail.push(w); } else if (!/^[*+-]$/.test(w)) out.odd.push(w); } }
    if (last) { const c = last.tail.filter(x => /^[{;]/.test(x)); last.tail = last.tail.filter(x => !/^[{;]/.test(x)); out.post.push(...c); } return out;
  }
  const spell = c => c === 'P' ? 'Pass' : c.replace(/N$/, 'NT');
  function setCalls(doc, g, calls) {
    const old = auction(g), dealer = (tag(g, 'Dealer') || {}).value || 'N'; let t = tag(g, 'Auction'); if (!t) { if (!calls.length) return; t = set(doc, g, 'Auction', dealer); const i = g.tags.indexOf(t), p = g.tags.findIndex(x => x.name === 'Play'); if (p >= 0 && p < i) { g.tags.splice(i, 1); g.tags.splice(p, 0, t); if (/\n\s*\n\s*$/.test(t.after)) { g.tags[g.tags.length - 1].after = g.tags[g.tags.length - 1].after.replace(/\s*$/, '') + t.after; } } }
    let k = 0; while (k < calls.length && k < old.calls.length && old.calls[k].c === calls[k]) k++; const lost = old.calls.slice(k).flatMap(x => x.tail.filter(y => /^[{;]/.test(y))), w = calls.map((c, i) => i < k ? [old.calls[i].raw, ...old.calls[i].tail].join(' ') : spell(c)), rows = []; for (let i = 0; i < w.length; i += 4) rows.push(w.slice(i, i + 4).join(' ').replace(/(;[^\n]*?) /g, '$1' + doc.eol));
    const end = /\s*$/.exec(t.after)[0] || doc.eol; t.after = doc.eol + [...rows, ...lost, ...old.post].join(doc.eol) + end;
  }
  function play(g) { const t = tag(g, 'Play'); if (!t) return null; const c = pieces(t.after).filter(p => !p.c).flatMap(p => p.s.split(/\s+/)).map(w => w.replace(/([!?]+|=\d+=|\$\d+)+$/, '').toUpperCase().replace('10', 'T')).filter(w => /^([SHDC][AKQJT2-9]|-)$/.test(w)), rows = []; for (let i = 0; i < c.length; i += 4) rows.push(c.slice(i, i + 4)); return {leader: t.value.toUpperCase(), rows}; }

  const SOLVED = /^(DoubleDummyTricks|Optimum\w*|ParContract|ParScore|DDTricks)$/;
  // Double-dummy results, stored the standard way: [OptimumResultTable] with a row per declarer and strain
  const STRAINS = ['S', 'H', 'D', 'C', 'NT'];
  function getDD(g) { const t = tag(g, 'OptimumResultTable'); if (!t) return null; const d = STRAINS.map(() => [-1, -1, -1, -1]), txt = pieces(t.after).filter(p => !p.c).map(p => p.s).join(' '); for (const m of txt.matchAll(/\b([NESW])\s+(NT|[SHDC])\s+(\d+)/g)) d[STRAINS.indexOf(m[2])][SEATS.indexOf(m[1])] = +m[3]; return d.flat().includes(-1) ? null : d; }
  function setDD(doc, g, d) {
    if (JSON.stringify(getDD(g)) === JSON.stringify(d)) return; let t = tag(g, 'OptimumResultTable'), notes = [], end; for (const x of g.tags.map(y => y.name)) if (SOLVED.test(x) && x !== 'OptimumResultTable') drop(g, x);
    if (t) { notes = pieces(t.after).filter(p => p.c).map(p => p.s); end = /\s*$/.exec(t.after)[0]; } else { t = set(doc, g, 'OptimumResultTable', 'x'); end = t.after; }
    t.value = 'Declarer;Denomination\\2R;Result\\2R'; t.raw = `[OptimumResultTable "${t.value}"]`; t.after = [''].concat([...'NSEW'].flatMap(s => ['NT', 'S', 'H', 'D', 'C'].map(x => `${s} ${x.padStart(2)} ${String(d[STRAINS.indexOf(x)][SEATS.indexOf(s)]).padStart(2)}`)), notes).join(doc.eol) + (end || doc.eol);
  }
  const fresh = (n, eol = '\n') => { const v = ['None', 'NS', 'EW', 'All'], k = (n - 1) % 16; return {Event: '', Site: '', Date: '', Board: String(n), West: '', North: '', East: '', South: '', Dealer: SEATS[k % 4], Vulnerable: v[(k + (k >> 2)) % 4], Deal: 'N:... ... ... ...', Scoring: '', Declarer: '', Contract: '', Result: ''}; };
  function newGame(doc, n) { const f = fresh(n); return {pre: '', tags: ORDER.map((k, i) => ({name: k, value: f[k], raw: `[${k} "${f[k]}"]`, after: doc.eol.repeat(i === ORDER.length - 1 ? 2 : 1)}))}; }

  // Bytes: older files are Latin-1, newer ones UTF-8. Save in the kind the file came in.
  function decode(bytes) { try { const s = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes); return {text: s, enc: 'utf-8'}; } catch (e) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return {text: s, enc: 'latin1'}; } }
  function encode(text, enc) { if (enc === 'latin1' && !/[^\x00-\xff]/.test(text)) return Uint8Array.from(text, c => c.charCodeAt(0)); return new TextEncoder().encode(text); }
  return {SEATS, CARDS, SOLVED, parse, write, tag, get, set, drop, settle, pieces, comments, setComment, addComment, hands, setHands, auction, setCalls, play, getDD, setDD, newGame, fresh, decode, encode, textOf};
})();
if (typeof module !== 'undefined') module.exports = PBN;
