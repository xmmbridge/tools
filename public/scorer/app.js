// The scorer page. The Bridgemate file is read every 3 seconds and never leaves the computer. The member list comes from a Google Sheet. Only Upload sends anything out, and only to the results site.
{
const $ = i => document.getElementById(i), X = Score, KEY = 'scorer-2', SITE = 'https://results.xmmbridge.club', EVERY = 3000, SYM = { S: '♠', H: '♥', D: '♦', C: '♣', NT: 'NT' }, el = (t, c, x) => Object.assign(document.createElement(t), { className: c || '', textContent: x ?? '' });
const pad = n => String(n).padStart(2, 0), today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fresh = () => ({ key: today().replace(/-/g, '') + '-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), x => x.toString(16).padStart(2, 0)).join(''), id: '', saved: null, title: '', date: today(), tables: 1, mode: 'none', view: 1, low: 1, high: 16, pbn: '', pbnName: '', dd: {}, got: {}, odd: {}, seats: {}, names: {}, edits: {}, sent: '' });
// Scores are keyed table-board, such as 1-16, and players table + seat, such as 1N. key names this session on the results site.
// view: the table on show, or 0 for the comparison of all tables.
// got: from Bridgemate. edits: scores typed here, which win; null means cleared. names: typed names, which win. saved: what the session file says.
let S = fresh(); try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
let hands = S.pbn ? X.hands(PBN, S.pbn) : {}, members = {}, dir = null, ask = false, fails = 0, last = 0, timer = 0, cur = '', solver = null, sending = '';

// The folder and the member list are kept in the browser's own database
const db = (mode, f) => new Promise(ok => { try { const q = indexedDB.open(KEY, 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = () => ok(null); q.onsuccess = () => { try { const t = q.result.transaction('f', mode), r = f(t.objectStore('f')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ok(null); } catch { ok(null); } }; } catch { ok(null); } });
const keep = (k, v) => db('readwrite', s => s.put(v, k)), fetchKept = k => db('readonly', s => s.get(k));

const boards = () => Array.from({ length: Math.max(0, S.high - S.low + 1) }, (_, i) => S.low + i), vul = b => hands[b]?.vul || X.vulOf(b);
const tables = () => Array.from({ length: S.tables }, (_, i) => i + 1), keys = () => boards().flatMap(b => tables().map(t => `${t}-${b}`)), boardOf = k => +k.split('-')[1];
const result = k => k in S.edits ? S.edits[k] : S.got[k], all = () => Object.fromEntries(keys().filter(result).map(k => [k, result(k)]));
const chairs = () => tables().flatMap(t => [...X.SEATS].map(d => t + d)), nameOf = c => S.names[c] ?? (members[S.seats[c]?.number] || S.seats[c]?.name || ''), seatNames = () => Object.fromEntries(chairs().map(c => [c, nameOf(c).trim()]));

// ---- session ----
function fields() { for (const k of ['title', 'date', 'low', 'high']) if (document.activeElement !== $(k)) $(k).value = S[k]; $('title').placeholder = plain(); set('tb', S.tables); }
const plain = () => S.tables === 1 ? 'Single table' : S.mode === 'teams' ? 'Teams' : 'Pairs', title = () => S.title.trim() || plain();
for (const k of ['title', 'date', 'low', 'high']) { $(k).oninput = () => { const v = $(k).value; if (k === 'title') S.title = v; else if (k === 'date') { if (v) S.date = v; } else { const n = +v; if (!(Number.isInteger(n) && n > 0 && n < 1000)) return; if (k === 'low' ? n > S.high + 0 && n - S.high > 99 : n - S.low > 99) return; S[k] = n; } save(); draw(); }; $(k).onblur = () => { if (S.high < S.low) { S.high = S.low; save(); } fields(); draw(); }; }
$('pbn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const text = PBN.decode(new Uint8Array(await f.arrayBuffer())).text, h = X.hands(PBN, text), n = Object.keys(h).map(Number);
  if (!n.length) return note('No complete hands were found in that file.'); if (n.length > 100) return note('That file has more than 100 boards. Use the one for this session.');
  hands = h; S.pbn = text; S.pbnName = f.name; S.dd = {}; if (!S.saved && !Object.keys(S.edits).length) { S.low = Math.min(...n); S.high = Math.max(...n); } save(); fields(); note(); draw(); solve();
};
function note(err) { const n = boards().filter(b => hands[b]).length, t = boards().length; $('pbnm').className = err || S.pbn && n < t ? 'warn' : 'soft'; $('pbnm').textContent = err || (S.pbn ? `${S.pbnName}: hands for ${n === t ? `all ${t}` : `${n} of ${t}`} boards.` : 'Optional. Lets people see the hands on the results site.'); $('pbnl').textContent = S.pbn ? 'Change hands' : 'Add hands (PBN)'; }
// Double dummy tricks for hands that came without them, worked out in the background
function solve() {
  if (solver) solver.terminate(); solver = null; const todo = boards().filter(b => hands[b] && !hands[b].dd && !S.dd[b]); if (!todo.length) return; let k = 0; const w = solver = new Worker('/pbn/dd-worker.js'), stop = () => { w.terminate(); if (solver === w) solver = null; draw(); };
  w.onmessage = ({ data }) => { if (solver !== w) return; if (data.table) { S.dd[todo[k]] = data.table; save(); } if (++k < todo.length) w.postMessage({ deal: X.dealText(hands[todo[k]]) }); else stop(); }; w.onerror = stop; w.postMessage({ deal: X.dealText(hands[todo[0]]) });
}

// ---- members: the link and the last list are remembered, so the page also works offline ----
let sheet = { link: '', at: 0 }, asking = false;
function roll(err) { const n = Object.keys(members).length, on = !!n && !asking; $('memf').hidden = on; $('memr').hidden = !on; $('memm').className = err ? 'warn' : 'soft'; $('memm').textContent = err || (n ? `${n.toLocaleString('en')} members, updated ${new Date(sheet.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'Number, first name and surname must be in columns A to C. Anyone with the link must be able to view the sheet.'); }
async function load(link, quiet) {
  const url = X.sheetUrl(link); if (!url) return roll('That isn’t a Google Sheet link.'); if (!quiet) { $('memm').className = 'soft'; $('memm').textContent = 'Loading…'; }
  try { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw 0; const m = X.members(await r.text()); members = m; sheet = { link, at: Date.now() }; asking = false; keep('members', m); keep('sheet', sheet); $('link').value = ''; roll(); draw(); }
  catch { if (!quiet) roll(Object.keys(members).length && !asking ? 'Couldn’t reach the sheet. Still using the last list.' : 'Couldn’t read that sheet. Check the link, and that anyone with the link can view it.'); }
}
$('memf').onsubmit = e => { e.preventDefault(); load($('link').value.trim()); }; $('again').onclick = () => load(sheet.link); $('other').onclick = () => { asking = true; roll(); $('link').focus(); };

// ---- Bridgemate ----
const can = !!window.showDirectoryPicker;
function bm() { $('steps').hidden = !can; $('nobm').hidden = can; if (!can) return; $('dir').textContent = ask ? 'Reconnect folder' : dir ? 'Change folder' : 'Choose folder'; $('dir').className = ask ? 'go' : ''; $('dirm').textContent = dir ? dir.name : ''; $('save').disabled = !dir || ask; $('save').textContent = S.saved && !changed() ? 'Save again' : 'Save session'; }
const changed = () => S.saved && (S.saved.tables !== S.tables || S.saved.low !== S.low || S.saved.high !== S.high);
function live(t, c = '') { if ($('live').textContent !== t) $('live').textContent = t; $('live').className = c; }
$('dir').onclick = async () => {
  try { if (ask) { if (await dir.requestPermission({ mode: 'readwrite' }) !== 'granted') return; ask = false; } else { const d = await showDirectoryPicker({ id: 'scorer', mode: 'readwrite' }); dir = d; keep('dir', d); } bm(); look(); }
  catch (e) { if (e.name !== 'AbortError') live('That folder can’t be used. Try making a new one inside Documents.', 'bad'); }
};
$('save').onclick = async () => {
  const begun = Object.keys(S.got).length; if (begun && changed() && !confirm('Bridgemate already has scores for this session. Changing the tables or boards starts a new Bridgemate session, and every score must be entered again. Continue?')) return;
  if (!S.id || changed()) { const d = new Date(); S.id = today(d).replace(/-/g, '') + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()); S.got = {}; S.odd = {}; S.seats = {}; }
  try { const h = await dir.getFileHandle('xmmbridge-session.json', { create: true }), w = await h.createWritable(); await w.write(X.sessionFile({ ...S, title: title() }, members)); await w.close(); S.saved = { tables: S.tables, low: S.low, high: S.high }; last = 0; save(); bm(); draw(); look(); }
  catch { live('The session couldn’t be saved in that folder. Choose it again.', 'bad'); }
};
async function look() {
  clearTimeout(timer); if (!dir || ask || !S.saved) return state(); const id = S.id; timer = setTimeout(look, EVERY);
  try {
    const f = await (await dir.getFileHandle(`scores-${id}.bws`)).getFile(); if (f.lastModified === last && !fails) return state(); const d = X.read(new MDB(Buffer.from(await f.arrayBuffer()))); if (id !== S.id) return;
    last = f.lastModified; fails = 0; S.got = d.results; S.odd = d.odd; S.seats = d.players; save(); state(true); draw();
  } catch (e) { if (id !== S.id) return; if (e.name === 'NotFoundError') { fails = 0; last = 0; } else fails++; state(); }
}
function state() {
  if (!can) return live(''); if (ask) return live('Reconnect the folder to carry on.', 'bad'); if (!S.saved) return live(''); if (changed()) return live('You changed the tables or boards. Save the session again.', 'bad'); if (fails > 2) return live('Can’t read the Bridgemate file. Trying again.', 'bad');
  if (!last) return live('Session saved. Now double-click start-bridgemate in the folder.'); const n = Object.keys(S.got).length; live(`Connected. ${n ? `${n} score${n > 1 ? 's' : ''} received` : 'Waiting for the first score'}.`, 'on');
}

// ---- timer: gets this session's boards and, with Bridgemate, the folder and file to follow. The file may not exist yet. ----
$('time').onclick = async () => {
  const follow = dir && !ask && S.saved && !changed() ? { dir, name: `scores-${S.id}.bws` } : null;
  await new Promise(ok => { const q = indexedDB.open('teammatch-timer', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = ok; q.onsuccess = () => { try { const t = q.result.transaction('f', 'readwrite'); t.objectStore('f').put({ key: S.key, title: title(), boards: boards().length, follow }, 'next'); t.oncomplete = t.onerror = t.onabort = () => { q.result.close(); ok(); }; } catch { ok(); } }; });
  save(); if (!open('/timer/#scorer', 'xmm-timer')) $('timem').textContent = 'Your browser blocked the timer. Allow pop-ups for this site, then try again.';
};

// ---- results ----
function text(r) { const s = el('span'); if (r.pass) { s.textContent = 'Passed out'; return s; } s.append(String(r.level), el('span', 'HD'.includes(r.strain) ? 'red' : '', SYM[r.strain]), r.dbl); return s; }
const MODE = { teams: 'Teams', mp: 'Matchpoints', imps: 'Cross-IMPs' }, short = n => n.trim().split(/\s+/).at(-1) || '', signed = (n, d = 0) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
const shown = () => S.view ? [S.view] : [];
function players() {
  const want = `${S.tables}${S.mode}${S.view}`; if ($('who').dataset.w !== want) { $('who').dataset.w = want; $('who').replaceChildren(...shown().map(t => {
    const box = el('div', 'tbl'), side = (t - 1) % 2, m = S.tables === 4 ? `Match ${Math.ceil(t / 2)}: ` : ''; if (S.tables > 1) { const h = el('h3', '', `Table ${t}`); if (S.mode === 'teams') h.append(el('small', '', `${m}Team ${side ? 2 : 1} N-S, Team ${side ? 1 : 2} E-W`)); box.append(h); }
    for (const d of X.SEATS) { const c = t + d, l = el('label', '', X.NAME[d]), i = el('input'); i.id = 'p' + c; i.maxLength = 50; i.autocomplete = 'off'; if (S.tables > 1) i.setAttribute('aria-label', `Table ${t} ${X.NAME[d]}`); i.oninput = () => { S.names[c] = i.value; save(); draw(); }; i.onblur = () => { if (!i.value.trim()) { delete S.names[c]; save(); draw(); } }; l.append(i); box.append(l); } return box; })); }
  for (const c of chairs()) { const i = $('p' + c); if (!i) continue; if (document.activeElement !== i) i.value = nameOf(c); i.placeholder = S.seats[c]?.number ? `No. ${S.seats[c].number}` : 'Name'; }
}
const pairName = n => { const t = n > S.tables ? n - S.tables : n, ew = n > S.tables, names = [...(ew ? 'EW' : 'NS')].map(d => short(nameOf(t + d))).filter(Boolean); return names.length === 2 ? names.join(' & ') : `Table ${t} ${ew ? 'E-W' : 'N-S'}`; };
function standings(c) {
  const box = []; if (c.matches) c.matches.forEach((m, i) => { const [a, b] = m.tables, d = el('div', 'mt'), team = (x, y) => { const n = [...[...'NS'].map(k => nameOf(x + k)), ...[...'EW'].map(k => nameOf(y + k))].map(short); return n.every(Boolean) ? n.join(', ') : ''; }; d.append(el('div', 'h', `${c.matches.length > 1 ? `Match ${i + 1}, ` : ''}${m.boards} board${m.boards === 1 ? '' : 's'} compared`)); [team(a, b), team(b, a)].forEach((n, k) => { const win = k ? m.margin < 0 : m.margin > 0; for (const x of [n || `Team ${k + 1}`, `${m.won[k]} IMPs`, `${m.vps[k].toFixed(2)} VPs`]) { const s = el('span'); s.append(win ? el('b', '', x) : x); d.append(s); } }); if (m.boards) box.push(d); });
  if (c.standings?.length) { const d = el('div', 'mt pr'); for (const x of c.standings) for (const v of [x.place, pairName(x.pair), S.mode === 'mp' ? `${x.value.toFixed(1)}%` : `${signed(x.value, 1)} IMPs`]) { const s = el('span'); s.append(x.place === 1 ? el('b', '', v) : String(v)); d.append(s); } box.push(d); }
  $('stand').replaceChildren(...box);
}
function views(many, got, n) {
  $('views').hidden = !many; if (!many) return; if ($('views').children.length !== S.tables + 1) $('views').replaceChildren(...[...tables(), 0].map(v => { const b = el('button', '', v ? `Table ${v}` : 'Compare'); b.type = 'button'; b.append(el('small')); b.onclick = () => { S.view = v; save(); draw(); }; return b; }));
  [...tables(), 0].forEach((v, i) => { const b = $('views').children[i]; b.setAttribute('aria-pressed', S.view === v); b.lastChild.textContent = v ? `${boards().filter(x => got[`${v}-${x}`]).length} of ${n}` : 'all tables'; });
}
function draw() {
  if (!X.modes(S.tables).includes(S.mode)) { S.mode = X.modes(S.tables)[0]; save(); } const many = S.tables > 1, opts = X.modes(S.tables), got = all(), c = X.compare(S.mode, S.tables, got, vul), list = boards(), done = Object.keys(got).length, total = list.length * S.tables, focus = document.activeElement?.dataset?.k;
  if (S.view > S.tables || !many && !S.view) S.view = 1; views(many, got, list.length); const at = S.view ? [S.view] : tables(), split = many && !S.view;
  $('cmpf').hidden = !split; if (many) { if ($('cmp').dataset.w !== opts.join()) { $('cmp').dataset.w = opts.join(); seg('cmp', opts.map(m => [m, MODE[m]])); } set('cmp', S.mode); } $('title').placeholder = plain(); players(); standings(split ? c : {});
  const head = el('tr'); for (const [x, k] of [['Board'], split && ['Table'], ['Contract'], ['By'], ['Lead', 'ld'], ['Tricks', 'n'], ['NS+', 'n'], ['NS−', 'n'], many && [S.mode === 'mp' ? 'NS %' : 'NS IMPs', 'n']].filter(Boolean)) head.append(el('th', k, x)); $('score').tHead.replaceChildren(head);
  $('score').tBodies[0].replaceChildren(...list.flatMap(b => { const here = tables().filter(t => got[`${t}-${b}`]).length; return at.map(t => {
    const k = `${t}-${b}`, r = got[k], tr = el('tr', 'r' + (split && t > 1 ? ' same' : '')), td = (x, cl) => { const z = el('td', cl); z.append(x ?? ''); tr.append(z); return z; }, n = el('button', '', split ? t : b); n.type = 'button'; n.dataset.k = k; n.setAttribute('aria-label', `Board ${b}${many ? `, table ${t}` : ''}, ${r ? 'change' : 'enter'} score`); tr.onclick = () => edit(k);
    if (split && t === 1) { const z = td(b, 'b'); z.rowSpan = S.tables; z.onclick = e => e.stopPropagation(); } td(n);
    if (!r) { const z = td(S.odd[k] && !(k in S.edits) ? S.odd[k] : 'Not scored yet', 'none'); z.colSpan = 5 + split + many; return tr; }
    const x = text(r); if (k in S.edits && S.got[k]) x.append(el('span', 'ed', 'edited')); td(x); const p = X.points(r, vul(b)), lead = el('span'), v = c.pts[k]; if (r.lead) lead.append(el('span', 'HD'.includes(r.lead[0]) ? 'red' : '', SYM[r.lead[0]]), r.lead[1]);
    td(r.pass ? '' : r.by); td(lead, 'ld'); td(r.pass ? '' : X.outcome(r), 'n'); td(p > 0 ? p : r.pass ? 0 : '', 'n'); td(p < 0 ? -p : '', 'n'); if (many) td(v === undefined ? '' : S.mode === 'mp' ? Math.round(50 * v / (here - 1)) : S.mode === 'imps' ? signed(v / (here - 1), 1) : signed(v), 'n'); return tr;
  }); })); if (focus) document.querySelector(`[data-k="${focus}"]`)?.focus();
  $('prog').textContent = !S.view ? `${done} of ${total} scores in` : !done && !S.saved ? 'Press a board to enter its score.' : `${list.filter(b => got[`${S.view}-${b}`]).length} of ${list.length} boards scored${many ? ' at this table' : ''}`; const miss = chairs().filter(x => !nameOf(x).trim()), ready = games().length, lone = S.mode === 'teams' ? list.filter(b => [1, 3].some(a => a < S.tables && !got[`${a}-${b}`] !== !got[`${a + 1}-${b}`])).length : 0;
  $('send').disabled = !ready || !!miss.length || !!solver; $('send').textContent = S.sent ? 'Upload again' : 'Upload to results site'; const moved = S.sent && S.sent !== print();
  say(!done ? '' : !ready ? 'Each match needs a board scored at both tables.' : miss.length ? `Add the missing player names${many ? ` at table ${[...new Set(miss.map(x => x[0]))].join(', ').replace(/, (\d)$/, ' and $1')}` : ''} to upload.` : solver ? 'Working out double dummy results…' : moved ? 'You’ve made changes since the last upload.' : S.sent ? 'Uploaded.' : lone ? `${lone} board${lone > 1 ? 's' : ''} scored at only one table will be left out.` : done < total ? `${total - done} score${total - done > 1 ? 's are' : ' is'} still missing.` : '', !S.sent && (miss.length || done < total) && done || moved);
  note(); bm(); state(); $('timem').textContent = `Set to ${list.length} board${list.length === 1 ? '' : 's'}${can && dir && S.saved && !changed() ? `, with a progress bar for ${many ? 'each table' : 'the table'}` : can ? '. Save the Bridgemate session first to see progress bars' : ''}.`;
}
const say = (t, w) => { $('sendm').textContent = t; $('sendm').className = w ? 'warn' : 'soft'; };

// ---- entering a score: saving a new one moves on to the table's next board without a score ----
const nextAt = k => { const [t, b] = k.split('-').map(Number), list = boards(), i = list.indexOf(b); return [...list.slice(i + 1), ...list.slice(0, i)].map(x => `${t}-${x}`).find(x => !result(x)); };
const seg = (id, list) => $(id).replaceChildren(...list.map(([v, t, c]) => { const l = el('label'), i = el('input'); i.type = 'radio'; i.name = id; i.value = v; l.append(i, el('span', c, t)); return l; })), val = id => document.querySelector(`input[name=${id}]:checked`)?.value, set = (id, v) => { for (const i of document.getElementsByName(id)) i.checked = i.value === String(v); };
seg('lv', [...'1234567'].map(x => [x, x]).concat([['pass', 'Passed out']])); seg('st', X.STRAINS.map(s => [s, SYM[s], 'HD'.includes(s) ? 'rd' : ''])); seg('db', [['', 'No'], ['x', 'X'], ['xx', 'XX']]); seg('by', [...X.SEATS].map(d => [d, d])); seg('tb', [1, 2, 3, 4].map(n => [n, n]));
$('tb').onchange = () => { S.tables = +val('tb'); S.mode = X.modes(S.tables)[0]; S.view = 1; save(); fields(); draw(); }; $('cmp').onchange = () => { S.mode = val('cmp'); save(); draw(); };
function edit(k) {
  cur = k; const r = result(k); $('edt').textContent = `Board ${boardOf(k)}${S.tables > 1 ? `, table ${k.split('-')[0]}` : ''}`; set('lv', r ? r.pass ? 'pass' : r.level : ''); set('st', r?.strain); set('db', r?.dbl || ''); set('by', r?.by); $('ld').value = r?.lead || ''; $('tk').dataset.v = ''; $('tk').replaceChildren(); made(r?.tricks); const typed = k in S.edits, more = !r && nextAt(k); $('ok').textContent = more ? 'Save and next board' : 'Save score'; $('stay').hidden = !more; $('undo').hidden = !typed && !r; $('undo').textContent = typed && S.got[k] ? 'Use Bridgemate score' : 'Clear score'; check(); $('ed').showModal();
}
function made(v) { const l = +val('lv'); if (!l) return; if ($('tk').dataset.v === String(l) && v === undefined) return; $('tk').dataset.v = l; $('tk').replaceChildren(...Array.from({ length: 14 }, (_, i) => 13 - i).map(n => { const o = el('option', '', `${n} (${X.outcome({ level: l, tricks: n })})`); o.value = n; return o; })); $('tk').value = v ?? l + 6; }
const lead = () => $('ld').value.trim().toUpperCase().replace(/\s/g, '').replace('10', 'T');
function typed() { if (val('lv') === 'pass') return { pass: true }; const l = +val('lv'), strain = val('st'), by = val('by'); if (!l || !strain || !by || lead() && !/^[SHDC][AKQJT2-9]$/.test(lead())) return null; return { level: l, strain, dbl: val('db') || '', by, tricks: +$('tk').value, lead: lead() }; }
function check() { made(); $('rest').hidden = val('lv') === 'pass'; $('rest').style.display = val('lv') === 'pass' ? 'none' : 'grid'; const r = typed(), p = r && X.points(r, vul(boardOf(cur))); $('ok').disabled = $('stay').disabled = !r; $('prev').textContent = r ? p ? `${p > 0 ? 'N-S' : 'E-W'} +${Math.abs(p)}` : 'No score' : lead() && !/^[SHDC][AKQJT2-9]$/.test(lead()) ? 'Write the lead like HQ or ST.' : ''; }
$('ed').oninput = $('ed').onchange = check;
$('ed').onclose = () => { const v = $('ed').returnValue; $('ed').returnValue = ''; const more = v === 'ok' && !$('stay').hidden && nextAt(cur); if (v === 'ok' || v === 'stay') { const r = typed(); if (r) S.edits[cur] = r; } else if (v === 'undo') { if (cur in S.edits && S.got[cur]) delete S.edits[cur]; else if (S.got[cur]) S.edits[cur] = null; else delete S.edits[cur]; } save(); draw(); if (more) return edit(more); document.querySelector(`[data-k="${cur}"]`)?.focus(); };

// ---- upload: a box shows the results site's own page, which asks for its password once, and saves what it gets from here. Pressing Upload is the check that all is well. ----
const games = () => X.games({ key: S.key, title: title(), date: S.date, tables: S.tables, mode: S.mode }, all(), seatNames(), Object.fromEntries(Object.entries(hands).map(([b, h]) => [b, { ...h, dd: h.dd || S.dd[b] || null }]))), print = () => { const s = JSON.stringify(games()); let h = 7; for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i) | 0; return String(h); };
$('send').onclick = () => { $('upf').src = SITE + '/scorer-upload'; $('upd').showModal(); }; $('upx').onclick = () => $('upd').close(); $('upd').onclose = () => { $('upf').src = 'about:blank'; $('send').focus(); };
addEventListener('message', e => { const box = $('upf').contentWindow; if (e.origin !== SITE || e.source !== box) return; if (e.data?.type === 'results-ready') { sending = print(); box.postMessage({ type: 'scorer-games', key: S.key, games: games() }, SITE); } if (e.data?.type === 'results-saved') { S.sent = sending; save(); draw(); } });
// ---- recent sessions: the last ten are kept in this browser, so starting a new one loses nothing ----
let past = []; const used = s => Object.keys({ ...s.got, ...s.edits }).length || s.pbn || s.title || Object.keys(s.names).length;
function shelve() { if (used(S)) past = [{ ...S, title: title(), at: Date.now() }, ...past.filter(x => x.key !== S.key)].slice(0, 10); }
function switchTo(s, msg) { shelve(); past = past.filter(x => x.key !== s.key); keep('past', past); if (solver) solver.terminate(); solver = null; S = { ...fresh(), ...s }; hands = S.pbn ? X.hands(PBN, S.pbn) : {}; last = fails = 0; save(); fields(); draw(); recent(); $('pastm').textContent = msg; if (S.pbn) solve(); look(); }
function recent() {
  $('pastb').hidden = !past.length; $('past').replaceChildren(...past.map(s => {
    const li = el('li'), d = el('div'), b = el('button', '', 'Open'), n = Object.keys({ ...s.got, ...s.edits }).filter(k => k in s.edits ? s.edits[k] : s.got[k]).length; d.append(el('b', '', s.title), el('small', '', `${new Date(s.date + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${s.tables} table${s.tables > 1 ? 's' : ''}, ${n} score${n === 1 ? '' : 's'}${s.sent ? ', uploaded' : ''}`));
    b.setAttribute('aria-label', `Open ${s.title}`); b.onclick = () => switchTo(s, `${s.title} is open again.`); li.append(d, b); return li; }));
}
$('new').onclick = () => { const had = used(S); switchTo(fresh(), had ? 'New session started. The last one is under Recent sessions.' : ''); $('title').focus(); };

fields(); draw(); if (S.pbn) solve();
(async () => { members = await fetchKept('members') || {}; sheet = await fetchKept('sheet') || sheet; past = await fetchKept('past') || []; recent(); roll(); if (sheet.link) load(sheet.link, true); const d = can && await fetchKept('dir'); if (d) { dir = d; try { ask = await d.queryPermission({ mode: 'readwrite' }) !== 'granted'; } catch { dir = null; } } draw(); look(); })();
}
