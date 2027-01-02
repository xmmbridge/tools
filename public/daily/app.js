// The Daily Suit page. Everything is kept in this browser: days[n] = {on: the day it was started, m: [cards played, one string a suit], s: [points]}
const KEY = 'daily-suit', D = Daily; let S = { days: {} }; try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
let now = D.today(), day = 0, k = 0, looking = false, older = 10; // day 0 is the front page; looking: reading a finished suit again
const btn = (t, f, c) => { const b = el('button', c, t); b.onclick = f; return b; }, nice = n => n.toLocaleString('en-GB'), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, view = v => { for (const x of ['front', 'play', 'done']) $(x).hidden = x !== v; };
const go = n => { try { history.pushState(null, '', n ? '#' + n : location.pathname); } catch { } open(n); };

function open(n) { G = null; day = n; looking = false; now = D.today(); if (!n) front(); else if (D.done(S.days[n])) results(); else suit(); scrollTo({ top: 0 }); }

// ---- front page ----
function front() {
  view('front'); const d = S.days[now], fin = D.done(d), run = D.streak(S.days, now), w = D.week(S.days, now);
  $('no').textContent = `Daily Suit #${now}`; $('when').textContent = D.date(now, true); $('go').textContent = fin ? 'See my result' : d ? `Carry on (${d.s.length} of 4 done)` : 'Play today’s suits'; $('go').onclick = () => go(now); clock();
  $('last').textContent = fin ? `${D.total(d)} out of 400. Level today: ${D.level(D.total(d))}.` : '';
  $('run').textContent = run; $('runt').textContent = (run === 1 ? 'day' : 'days') + ' in a row'; $('wk').textContent = nice(w.total); $('wkt').textContent = `points this week, from ${plural(w.played, 'day')}`;
  $('week').replaceChildren(...w.list.map((x, i) => { const c = el('li', x.n === now ? 'now' : ''); c.append(el('span', '', 'MTWTFSS'[i]), el('b', '', x.t ?? (x.n > now || x.n < 1 ? '' : '–'))); c.setAttribute('aria-label', `${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}: ${x.t ?? 'no score'}`); return c; }));
  const rows = []; for (let n = now - 1; n > 0 && rows.length < older; n--) { const e = S.days[n], li = el('li'), b = btn('', () => go(n)); b.append(el('b', '', '#' + n), el('span', '', D.date(n)), el('span', 'sc', D.done(e) ? `${e.s.map(D.mark).join('')} ${D.total(e)}` : e ? `${e.s.length} of 4 done` : 'Not played')); li.append(b); rows.push(li); }
  $('past').hidden = !rows.length; $('days').replaceChildren(...rows); $('more').hidden = now - 1 <= older;
}
function clock() { const m = Math.ceil(D.left() / 6e4), h = Math.floor(m / 60); $('next').textContent = $('next2').textContent = `New suits in ${h ? h + ' h ' : ''}${m % 60} min, at midnight in Singapore.`; }
$('more').onclick = () => { older += 30; front(); };

// ---- playing ----
function start(moves) { const q = D.suits(day)[k], seed = () => D.dice(day, k); deal(q.n, q.s, q.need, seed()); if (moves) try { D.redo(G, moves); } catch { deal(q.n, q.s, q.need, seed()); return false; } return true; }
function suit() {
  const d = S.days[day]; k = d ? d.s.length : 0; looking = false; view('play'); if (!start(d && d.m[k]) && d) { d.m[k] = ''; save(); }
  if (G.now) trick = { [G.now.h]: G.now.c, [G.now.h === 'S' ? 'W' : 'E']: G.now.second };
  $('res').replaceChildren(el('h2', '', 'One try each'), el('p', '', 'The defenders’ cards aren’t fixed. The best line always works. Play anything worse and they turn out to hold the cards that beat you.'), el('p', '', 'The best line scores 100. Anything else scores up to 80, depending on how close its odds come.'), el('p', '', 'The hand that wins a trick leads the next one. To lead from the other hand, use the side entry button, as often as you like.'));
  if (G.over) return Table.end(), draw(); draw(); if (G.now && !G[reverse(G.now.h)]) follow('');
}
Table.move = c => { if (looking) return; const d = S.days[day] ??= { on: D.today(), m: [], s: [] }; d.m[k] = (d.m[k] || '') + c; save(); };
Table.draw = () => {
  const d = S.days[day], q = D.suits(day)[k]; $('which').textContent = `#${day}, ${D.date(day)}`;
  $('steps').replaceChildren(...NAMES.map((x, i) => { const p = d?.s[i], li = el('li', i === k ? 'now' : ''); li.append(el('span', '', x), el('b', '', p === undefined ? '' : p)); if (i === k) li.setAttribute('aria-current', 'step'); return li; }));
  $('need').textContent = `Take ${q.need === Math.max(q.n.length, q.s.length) ? 'all ' : ''}${tr(q.need)}${k === 3 ? ' safely' : ''}`; $('won').textContent = `${G.won} won`;
};
Table.end = () => {
  const d = S.days[day], q = D.suits(day)[k]; if (!looking && d.s.length === k) { d.s.push(D.points(G)); save(); }
  const parts = verdict(), p = d.s[k]; parts.splice(1, 0, el('p', 'pts', plural(p, 'point'))); parts.push(...explained()); const acts = el('div', 'acts');
  if (looking) acts.append(btn('Back to my result', () => { looking = false; results(); scrollTo({ top: 0 }); }, 'main')); else acts.append(btn(k < 3 ? `Next: ${NAMES[k + 1]}` : 'See my result', () => { if (k < 3) suit(); else results(); scrollTo({ top: 0 }); }, 'main'));
  if (G.mistake && G.replay) { const list = el('div'), b = btn('See it on these cards', () => { list.hidden = !list.hidden; b.textContent = list.hidden ? 'See it on these cards' : 'Hide the play'; }); list.hidden = true; list.append(line(G.replay)); acts.append(b); parts.push(acts, list); } else parts.push(acts);
  const a = el('a', '', 'Try it again in the trainer'); a.href = `/trainer/#${q.n}/${q.s}/${q.need}`; a.target = '_blank'; acts.append(a); $('res').replaceChildren(...parts);
};
function look(i) { k = i; looking = true; view('play'); start(S.days[day].m[i]); if (!G.over) { looking = false; return results(); } trick = G.tricks.at(-1); Table.end(); draw(); scrollTo({ top: 0 }); }

// ---- result ----
function results() {
  view('done'); const d = S.days[day], t = D.total(d), run = D.streak(S.days, now), top = D.LEVELS.findIndex(l => l[1] === D.level(t)), live = D.live(S.days, day);
  $('dno').textContent = `Daily Suit #${day}, ${D.date(day)}`; $('lvl').textContent = D.level(t); $('tot').textContent = t; $('up').textContent = top ? `${D.LEVELS[top - 1][0] - t} more points for ${D.LEVELS[top - 1][1]}.` : 'Four best lines out of four.';
  $('rows').replaceChildren(...D.suits(day).map((q, i) => { const li = el('li'), b = btn('', () => look(i)), c = el('span', 'cards'); c.append(el('span', '', q.n || '–'), el('small', '', 'opposite'), el('span', '', q.s || '–')); b.append(el('span', 'mk', D.mark(d.s[i])), el('b', '', NAMES[i]), c, el('span', 'sc', d.s[i])); b.setAttribute('aria-label', `${NAMES[i]}, ${d.s[i]} points. Look at it again`); li.append(b); return li; }));
  $('ds').textContent = !live ? 'Played after its day, so it doesn’t count towards your streak or week.' : day === now ? `${run > 1 ? `${run} days in a row. ` : ''}${nice(D.week(S.days, now).total)} points this week.` : ''; $('next2').hidden = day !== now; clock(); $('copied').textContent = ''; $('txt').hidden = true; everyone();
}
$('share').onclick = async () => {
  const t = D.share(S.days, day, now); if (navigator.share && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(t); $('copied').textContent = 'Result copied. Paste it into WhatsApp.'; } catch { $('txt').hidden = false; $('txt').value = t; $('txt').focus(); $('txt').select(); $('copied').textContent = 'Copy this text and paste it into WhatsApp.'; }
};

// ---- how everyone did ----
// Shown only for a finished day, and only when the database answers. Without it the page works as before.
// A day counts once, and only if it was played on its day. who: this browser's random id. d.sent: the scores got through.
async function tell(n) { const d = S.days[n], live = D.live(S.days, n); if (!S.who) { S.who = Everyone.id(); save(); } const x = await Everyone.done(n, S.who, d.s, live); if (x && live && !d.sent) { d.sent = 1; save(); } return x; }
async function everyone() {
  const n = day, box = $('all'); box.hidden = true; const x = await tell(n); if (!x || day !== n || $('done').hidden) return; const c = D.crowd(x, n === now);
  $('alln').textContent = c.text; $('allr').textContent = c.rank; $('alla').hidden = c.average === undefined; if (c.average !== undefined) { $('avme').textContent = D.total(S.days[n]); $('av').textContent = c.average; }
  $('allb').hidden = $('allt').hidden = !c.best; if (c.best) $('allb').replaceChildren(...c.best.map((p, i) => { const li = el('li'), b = el('i'); b.append(el('s')); b.firstChild.style.width = p; li.append(el('span', '', NAMES[i]), b, el('b', '', p)); return li; })); box.hidden = false;
}
// Days finished without a connection. The database takes them for 3 days.
for (let n = now; n > 0 && n >= now - 3; n--) if (D.live(S.days, n) && !S.days[n].sent) tell(n);

for (const b of document.querySelectorAll('.front')) b.onclick = () => go(0);

const route = () => { const n = parseInt(location.hash.slice(1)) || 0; now = D.today(); open(n > 0 && n <= now ? n : 0); }; addEventListener('popstate', route); route();
const tick = () => { clock(); if (!day && D.today() !== now) open(0); }; setInterval(tick, 3e4); addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
