// The timer page. Everything runs in the browser: the Bridgemate file is read every 3 seconds and never leaves the computer.
const $ = i => document.getElementById(i), KEY = 'teammatch-timer', MIN = 60000, EVERY = 3000, el = (t, c, x) => Object.assign(document.createElement(t), { className: c || '', textContent: x ?? '' });
let S = { per: 8, boards: 16, skip: [], sound: true, big: false, session: '', title: '', start: null, pauses: [], file: '' }; try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
let handle = null, data = null, waiting = false, seen = new Map(), fails = 0, run = 0, poll = 0, ask = false, left0 = null, audio = null, lock = null;

// The chosen file is remembered, so the timer can pick it up again after a refresh.
const db = (mode, f) => new Promise(ok => { try { const q = indexedDB.open(KEY, 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = () => ok(null); q.onsuccess = () => { try { const r = f(q.result.transaction('f', mode).objectStore('f')); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } }; } catch { ok(null); } });
const keep = h => db('readwrite', s => h ? s.put(h, 'bws') : s.delete('bws'));

// From the scorer comes a folder and a file name, because Bridgemate may not have been started yet. Wrapped, it works like a chosen file.
const wrap = h => h?.dir ? { getFile: async () => (await h.dir.getFileHandle(h.name)).getFile(), queryPermission: o => h.dir.queryPermission(o), requestPermission: o => h.dir.requestPermission(o) } : h;

const playing = () => data ? data.tables.filter(t => !S.skip.includes(t.id)) : [], boards = () => { const p = playing(); return p.length ? Math.max(...p.map(t => t.boards)) : S.boards; }, held = () => S.pauses.length && S.pauses.at(-1)[1] === null;
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

// ---- reading the Bridgemate file ----
async function look(me) {
  if (me !== run) return; let stop = false;
  try {
    const f = await handle.getFile(), d = Progress.read(new MDB(Buffer.from(await f.arrayBuffer()))), now = Date.now(); if (me !== run) return;
    if (!d.tables.length) throw new Error('NOTABLES');
    for (const t of d.tables) for (const r of t.results) { if (!seen.has(r.k)) seen.set(r.k, data ? now : null); const s = seen.get(r.k); if (r.at === null || s && Math.abs(s - r.at) > 2 * MIN) r.at = s || now; } // if the two clocks disagree, trust when it arrived here
    const fresh = !data; data = d; fails = 0; waiting = false; ask = false; S.file = f.name; if (fresh) { save(); setup(); } draw();
  } catch (e) { if (me !== run) return; if (e.name === 'NotFoundError' && S.session && !data) { const first = !waiting; waiting = true; fails = 0; if (first) setup(); } else fails++; if (!data && !S.start && (e.message === 'NOTBWS' || e.message === 'NOTABLES' || fails > 2)) { stop = true; handle = null; keep(null); say(e.message === 'NOTABLES' ? 'That file has no tables set up yet. Start the session in Bridgemate first, then choose it again.' : 'That file couldn’t be read. Choose the .bws file for this session.'); } draw(); }
  if (!stop) poll = setTimeout(() => look(me), EVERY);
}
function follow(h) { clearTimeout(poll); handle = h; data = null; waiting = false; seen = new Map(); fails = 0; look(++run); }
const say = m => { $('msg').textContent = m; };
async function pick() {
  if (!window.showOpenFilePicker) return;
  try { const [h] = await showOpenFilePicker({ id: 'bws', types: [{ description: 'Bridgemate file', accept: { 'application/octet-stream': ['.bws'] } }] }); S.skip = []; S.session = S.title = ''; say('Opening…'); keep(h); follow(h); }
  catch (e) { if (e.name !== 'AbortError') say('That file couldn’t be opened. ' + e.message); }
}
async function again() { try { if (await handle.requestPermission({ mode: 'read' }) === 'granted') { const h = handle; ask = false; say('Opening…'); follow(h); } } catch { } setup(); draw(); }

// ---- set-up ----
function setup() {
  const can = !!window.showOpenFilePicker; $('pick').hidden = !can; $('ftext').textContent = can ? 'Start the session in Bridgemate first. The file is only read, and it stays on this computer.' : 'To follow Bridgemate, open this page in Chrome or Edge on the scoring computer. Here you can still use it as a plain timer.';
  $('pick').textContent = ask ? 'Reconnect the Bridgemate file' : data || S.session ? 'Choose another file' : 'Choose the .bws file'; $('pick').className = ask || !data && !S.session ? 'go' : ''; if (can && S.session && handle) $('ftext').textContent = 'Following the session from the scorer.'; $('for').hidden = !S.title; $('for').textContent = S.title; if (waiting) say('Waiting for Bridgemate to start. The progress bars will appear by themselves, even after you press Start.');
  $('tabs').hidden = !data; $('nbl').hidden = !!data; $('mpb').value = S.per; $('nb').value = S.boards;
  if (data) { const n = data.tables.reduce((a, t) => a + t.results.length, 0); say(`Following ${S.file}.` + (n ? ` It already has ${n} result${n > 1 ? 's' : ''}.` : '') + (data.rounds > 1 ? ' Only the first round is timed.' : ''));
    $('tabs').replaceChildren($('tabs').firstElementChild, ...data.tables.map(t => { const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = !S.skip.includes(t.id); c.onchange = () => { S.skip = S.skip.filter(x => x !== t.id); if (!c.checked) S.skip.push(t.id); save(); sum(); }; l.append(c, t.name); return l; })); }
  $('start').textContent = S.start ? 'Back to the clock' : 'Start'; $('endm').hidden = !S.start; sum();
}
function sum() { const none = data && !playing().length, n = boards(); if (data && !none && S.boards !== n) { S.boards = n; save(); } const t = n * S.per; $('start').disabled = none; const h = Math.floor(t / 60), m = Math.round(t % 60), span = [h && `${h} hour${h > 1 ? 's' : ''}`, m && `${m} minute${m > 1 ? 's' : ''}`].filter(Boolean).join(' '); $('sum').textContent = none ? 'Tick at least one table.' : `${n} board${n > 1 ? 's' : ''}, ${span}.` + (S.start ? '' : ` If you start now, it ends at ${clock(Date.now() + t * MIN)}.`); }
for (const [i, k, lo, hi] of [['mpb', 'per', 1, 30], ['nb', 'boards', 1, 40]]) { $(i).oninput = () => { const v = +$(i).value; if (v >= lo && v <= hi) { S[k] = k === 'boards' ? Math.round(v) : v; save(); sum(); } }; $(i).onblur = () => { $(i).value = S[k]; }; }
function show(on) { $('screen').hidden = !on; $('setup').hidden = on; document.title = 'Teammatch timer | xmmbridge tools'; if (on) { wake(); stir(); draw(); } else { if (document.fullscreenElement) document.exitFullscreen(); setup(); } }
$('pick').onclick = () => ask ? again() : pick(); $('start').onclick = () => { if (!S.start) { S.start = Date.now(); S.pauses = []; left0 = null; save(); } sound(); show(true); };
$('endm').onclick = () => { if (!confirm('End this match? The clock will be cleared.')) return; S.start = null; S.pauses = []; left0 = null; run++; clearTimeout(poll); data = handle = null; fails = 0; S.file = ''; S.session = S.title = ''; waiting = false; ask = false; S.skip = []; keep(null); save(); say(''); setup(); };

// ---- the big screen ----
function draw() {
  if (!S.start || $('screen').hidden) return;
  const now = Date.now(), per = S.per * MIN, n = boards(), len = n * per, p = playing(), at = x => Progress.played(S, x); let t = at(now);
  const st = p.map(x => { const d = x.results.map(r => at(r.at)); return { x, last: Math.max(0, ...d), ...Progress.status(d, x.boards, per, t) }; }), open = st.filter(s => !s.finished), fin = st.length && !open.length; if (fin) t = Math.min(t, Math.max(...st.map(s => s.last))); // stop the clock at the last result
  const left = len - t, s = left >= 0 ? Math.ceil(left / 1000) : Math.floor(-left / 1000), h = Math.floor(s / 3600), pad = v => String(v).padStart(2, 0), txt = (left < 0 && s ? '+' : '') + (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60);
  if ($('clock').dataset.t !== txt) { $('clock').dataset.t = txt; $('clock').replaceChildren(...[...txt].map(c => el('i', c === ':' ? 'p' : '', c))); $('clock').setAttribute('aria-label', txt); }
  $('clock').className = (left <= 0 ? 'over' : left <= 5 * MIN ? 'soon' : '') + (held() ? ' held' : ''); $('end').textContent = `Now ${clock(now)}` + (fin ? '' : `  ·  End${left > 0 ? 's' : 'ed'} ${clock(now + left)}`);
  const names = open.map(o => o.x.name), up = left <= 0, u = $('under'); u.textContent = held() ? 'Paused' : fin ? 'All tables finished' : up ? (!p.length ? 'Time’s up' : open.length > 2 ? 'Time’s up. Please finish' : 'Everyone is waiting for ' + names.join(' and ')) : `You should be on board ${Math.min(n, Math.floor(t / per) + 1)} of ${n}`;
  if (up && !held() && open.length < 3) for (const o of open) if (o.x.players.length) { const l = el('span'); if (open.length > 1) l.append(el('em', '', o.x.name)); l.append(o.x.players.map(y => y.replace(/ /g, '\u00a0')).join(' · ')); u.append(l); }
  $('screen').classList.toggle('big', S.big || !p.length); $('big').hidden = !p.length; $('rows').style.setProperty('--n', st.length);
  const worst = Math.max(0, ...st.filter(x => x.light === 'late').map(x => Math.floor(x.late / MIN)));
  $('rows').replaceChildren(...st.map(o => { const r = el('div', 'row ' + o.light), a = el('div', 'nm', o.x.name), b = el('div', 'tr'), q = Math.floor(o.late / MIN); a.append(el('small', '', `${o.done} of ${o.x.boards}`)); for (let k = 0; k < o.x.boards; k++) b.append(el('b', k < o.done ? 'd' : '')); const f = t / (o.x.boards * per); if (f < 1) { const m = el('span', 'mk'); m.style.left = f * 100 + '%'; b.append(m); }
    r.append(a, b, el('div', 'st', o.finished ? 'Finished' : o.light !== 'ok' ? `${o.light === 'late' && q === worst ? '🐌 ' : ''}${Math.max(1, q)} min behind` : o.late <= -MIN ? `${Math.floor(-o.late / MIN)} min ahead` : 'On time')); return r; }));
  const note = ask ? 'ask' : fails > 2 ? 'Can’t read the Bridgemate file. The bars may be out of date.' : waiting ? 'Waiting for Bridgemate to start' : handle && !data ? 'Opening the Bridgemate file…' : ''; if ($('note').dataset.n !== note) { $('note').dataset.n = note; if (note === 'ask') { const b = el('button', '', 'Reconnect the Bridgemate file'); b.onclick = again; $('note').replaceChildren(b); } else $('note').textContent = note; }
  $('pause').textContent = held() ? 'Resume' : 'Pause'; $('pause').className = held() ? 'go' : ''; $('big').setAttribute('aria-pressed', S.big); $('big').className = S.big ? 'go' : ''; $('snd').textContent = S.sound ? 'Sound on' : 'Sound off'; $('fs').hidden = !document.documentElement.requestFullscreen; $('fs').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  if (left0 !== null && !held() && !fin) { if (left0 > 0 && left <= 0) chime([784, 659, 523, 523]); else if (len > 10 * MIN && left0 > 5 * MIN && left <= 5 * MIN) chime([659, 784]); } left0 = left;
}
const sound = () => { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { } };
function chime(notes) { if (!S.sound || !audio) return; notes.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), a = audio.currentTime + i * .45; o.frequency.value = f; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.5, a + .02); g.gain.exponentialRampToValueAtTime(.001, a + 1.1); o.start(a); o.stop(a + 1.2); }); }
async function wake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch { } }
$('pause').onclick = () => { if (held()) S.pauses.at(-1)[1] = Date.now(); else S.pauses.push([Date.now(), null]); save(); draw(); };
const shift = m => { S.start += m * MIN; left0 = null; save(); draw(); }; $('less').onclick = () => shift(-1); $('more').onclick = () => shift(1); // as if the match had started a minute earlier or later
$('big').onclick = () => { S.big = !S.big; save(); draw(); }; $('snd').onclick = () => { S.sound = !S.sound; save(); sound(); if (S.sound) chime([659]); draw(); }; $('set').onclick = () => show(false);
$('fs').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => { }); };
// The controls slide away when the mouse rests.
let rest; function stir() { $('bar').classList.remove('off'); $('screen').classList.remove('idle'); clearTimeout(rest); rest = setTimeout(() => { if ($('bar').matches(':focus-within') && document.activeElement.matches(':focus-visible') || $('bar').matches(':hover')) return stir(); $('bar').classList.add('off'); $('screen').classList.add('idle'); }, 4000); }
for (const e of ['mousemove', 'pointerdown', 'keydown', 'focusin']) $('screen').addEventListener(e, stir); addEventListener('keydown', e => { if (!$('screen').hidden) { stir(); if (e.key === ' ' && e.target === document.body) { e.preventDefault(); $('pause').click(); } } });
addEventListener('pointerdown', () => { if (S.start) sound(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('screen').hidden) { wake(); draw(); } }); document.addEventListener('fullscreenchange', draw); setInterval(() => $('screen').hidden ? sum() : draw(), 250);

// Opened from the scorer: take over its session, unless that match is already on the clock
addEventListener('hashchange', () => { if (location.hash === '#scorer') location.reload(); });
async function fromScorer() {
  const n = await db('readonly', s => s.get('next')); history.replaceState(null, '', location.pathname); if (!n) return; const same = S.session === n.key;
  if (!same && S.start && !confirm('A match is still on the clock. End it and set up this one?')) return;
  if (!same) { S.start = null; S.pauses = []; S.skip = []; S.file = ''; } S.session = n.key; S.title = n.title; S.boards = Math.min(40, n.boards); save(); if (!same || n.follow) await keep(n.follow);
}

(async () => {
  if (location.hash === '#scorer') await fromScorer();
  show(!!S.start); const h = wrap(await db('readonly', s => s.get('bws'))); if (!h?.getFile || handle) return;
  let ok = false; try { ok = (await h.queryPermission({ mode: 'read' })) === 'granted'; } catch { }
  if (!S.start && !S.session) { if (ok) follow(h); return; } if (ok) follow(h); else { handle = h; ask = true; setup(); draw(); }
})();
