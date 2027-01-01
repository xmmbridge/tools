{
const $ = i => document.getElementById(i), {SEATS, SUITS, RANKS, NAME, show, next} = Synrey, KEY = 'synrey-lin-1';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const col = c => (c[0] === 'H' || c[0] === 'D' ? `<span class="red">${show(c)}</span>` : show(c));
const sym = {S:'♠',H:'♥',D:'♦',C:'♣',N:'NT'}, VULS = {None:'None', NS:'N-S', EW:'E-W', Both:'Both'};
const SAMPLE = {"dealer":"S","vul":"EW","hands":{"N":["S6","HK","HQ","HJ","HT","H4","DQ","D9","CK","C9","C8","C5","C2"],"E":["SA","S9","S5","HA","H3","H2","DA","DJ","D8","D4","CQ","CJ","C6"],"S":["SK","S4","S3","H9","H7","D6","D5","D3","D2","CA","CT","C7","C4"],"W":["SQ","SJ","ST","S8","S7","S2","H8","H6","H5","DK","DT","D7","C3"]},"calls":["P","P","1H","1N","P","2H","P","2S","P","3S","P","4S","P","P","P"],"plays":["H9","H6","HT","HA","D4","D2","DK","D9","S8","S6","S5","SK","H7","H5","HJ","H3","HK","H2","S3","H8","CA","C3","C9","C6","S4","S2","H4","S9"],"warn":[]};
let S = {boards: [], cur: 0}, stop = false, busy = false;
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

// Board number 1-16 that has this dealer and vulnerability
function boardNo(dealer, vul) { const v = ['None','NS','EW','Both']; for (let b = 1; b <= 16; b++) if ('NESW'[(b - 1) % 4] === dealer && v[((b - 1) + ((b - 1) >> 2)) % 4] === vul) return b; return 1; }
function make(r, src) { const last = S.boards[S.boards.length - 1]; return {...r, src, no: boardNo(r.dealer, r.vul), claim: '', names: last ? {...last.names} : {N:'North',E:'East',S:'South',W:'West'}}; }
function info(b) {
  const con = Synrey.contract(b.calls, b.dealer), own = {}; SEATS.forEach(s => b.hands[s].forEach(c => own[c] = s));
  const tricks = []; for (let i = 0; i < b.plays.length; i += 4) tricks.push(b.plays.slice(i, i + 4).map(c => ({s: own[c], c})));
  let won = 0, done = 0; tricks.forEach(t => { if (t.length === 4) { done++; t.win = Synrey.winner(t, con ? con.strain : ''); if (con && (SEATS.indexOf(t.win) - SEATS.indexOf(con.declarer)) % 2 === 0) won++; } });
  return {con, own, tricks, won, done};
}
function lin(b, multi) {
  const h = s => SUITS.map(x => x + b.hands[s].filter(c => c[0] === x).map(c => c[1]).reverse().join('')).join(''), nm = s => (b.names[s] || NAME[s]).replace(/[|,]/g, ' ');
  let o = multi ? `qx|o${b.no}|` : ''; o += `pn|${['S','W','N','E'].map(nm).join(',')}|st||md|${'SWNE'.indexOf(b.dealer) + 1}${['S','W','N','E'].map(h).join(',')}|rh||ah|Board ${b.no}|sv|${{None:'o',NS:'n',EW:'e',Both:'b'}[b.vul]}|`;
  o += b.calls.map(c => `mb|${{P:'p',X:'d',XX:'r'}[c] || c}|`).join('') + 'pg||';
  for (let i = 0; i < b.plays.length; i += 4) o += b.plays.slice(i, i + 4).map(c => `pc|${c}|`).join('') + 'pg||';
  return o + (b.claim !== '' ? `mc|${b.claim}|` : '');
}
const conText = c => c ? `${c.level}${sym[c.strain]}${{X:' doubled',XX:' redoubled'}[c.dbl] || ''} by ${NAME[c.declarer]}` : 'No contract';
function outcome(b, i) { const t = b.claim !== '' ? +b.claim : i.done === 13 ? i.won : null; if (t === null || !i.con) return i.done ? `${i.won} of ${i.done} tricks to declarer` : ''; const d = t - i.con.level - 6; return d < 0 ? `down ${-d}` : d ? `made with ${d} over` : 'made exactly'; }
const handText = (b, s) => SUITS.map(x => b.hands[s].filter(c => c[0] === x).map(c => c[1]).join('') || '-').join('.');

function draw() {
  const b = S.boards[S.cur]; $('view').hidden = !b; $('empty').hidden = !!b; $('tabs').hidden = S.boards.length < 2;
  $('tabs').innerHTML = S.boards.map((x, i) => `<button aria-pressed="${i === S.cur}" data-i="${i}">Board ${esc(x.no)}</button>`).join('');
  if (!b) return; const i = info(b), vulS = s => b.vul === 'Both' || b.vul.includes(s);
  $('top').innerHTML = `<b>${conText(i.con)}</b><span>${outcome(b, i)}</span><span>${esc(b.src)}</span>`;
  $('warn').innerHTML = b.warn.map(w => `<li>${esc(w)}</li>`).join('');
  $('table').innerHTML = SEATS.map(s => `<div class="hand ${s.toLowerCase()}"><small>${esc(b.names[s] || NAME[s])}</small>${SUITS.map(x => `<div><span class="${x === 'H' || x === 'D' ? 'red' : ''}">${sym[x]}</span> ${b.hands[s].filter(c => c[0] === x).map(c => c[1] === 'T' ? '10' : c[1]).join(' ').replace(/ /g, '\u200a\u200a') || '–'}</div>`).join('')}</div>`).join('') + `<div id="mid"><b>${esc(b.no)}</b>Dealer ${b.dealer}<br>Vul ${VULS[b.vul]}</div>`;
  const ord = ['W','N','E','S'], off = ord.indexOf(b.dealer);
  $('auc').innerHTML = ord.map(s => `<span class="h ${vulS(s) ? 'v' : ''}">${NAME[s]}</span>`).join('') + '<span class="no"></span>'.repeat(off) + b.calls.map(c => c === 'P' ? '<span class="p">Pass</span>' : c === 'X' ? '<span class="x">X</span>' : c === 'XX' ? '<span class="xx">XX</span>' : `<span>${esc(c[0])}<span class="${c[1] === 'H' || c[1] === 'D' ? 'red' : ''}" style="padding:0">${sym[c[1]] || '?'}</span></span>`).join('');
  $('play').innerHTML = i.tricks.map((t, n) => `<tr><td>${n + 1}</td>${ord.map(s => { const p = t.find(q => q.s === s); return `<td class="${t.win === s ? 'w' : ''} ${t[0].s === s ? 'l' : ''}">${p ? col(p.c) : ''}</td>`; }).join('')}</tr>`).join('');
  const left = 13 - i.done;
  $('names').innerHTML = `<label>Board number<input id="f-no" inputmode="numeric" value="${esc(b.no)}"></label>` + (left && i.con ? `<label>Claim: declarer's total tricks<select id="f-claim"><option value="">Not recorded</option>${Array.from({length: left + 1}, (_, k) => i.won + k).map(k => `<option ${String(k) === String(b.claim) ? 'selected' : ''}>${k}</option>`).join('')}</select></label>` : '') + ord.map(s => `<label>${NAME[s]}'s name<input id="f-n${s}" value="${esc(b.names[s])}"></label>`).join('');
  $('fields').innerHTML = `<label>Dealer<select id="e-d">${SEATS.map(s => `<option ${s === b.dealer ? 'selected' : ''} value="${s}">${NAME[s]}</option>`).join('')}</select></label><label>Vulnerable<select id="e-v">${Object.keys(VULS).map(v => `<option ${v === b.vul ? 'selected' : ''} value="${v}">${VULS[v]}</option>`).join('')}</select></label>` + ord.map(s => `<label>${NAME[s]} (spades.hearts.diamonds.clubs)<input id="e-${s}" value="${handText(b, s)}" autocapitalize="characters" autocomplete="off"></label>`).join('') + `<label>Auction from the dealer (P, X, XX, 1H, 1N…)<input id="e-a" value="${b.calls.join(' ')}" autocapitalize="characters" autocomplete="off"></label><label>Play, one trick per line, in the order played<textarea id="e-p" rows="8" autocapitalize="characters">${i.tricks.map(t => t.map(p => p.c).join(' ')).join('\n')}</textarea></label>`;
  out();
}
function out() { const b = S.boards[S.cur], l = lin(b); $('lin').value = l; $('bbo').href = 'https://www.bridgebase.com/tools/handviewer.html?lin=' + encodeURIComponent(l); $('all').hidden = S.boards.length < 2; $('all').textContent = `Save all ${S.boards.length} hands`; }

$('names').addEventListener('input', e => { const b = S.boards[S.cur], k = e.target.id; if (k === 'f-no') b.no = parseInt(e.target.value) || b.no; else if (k === 'f-claim') b.claim = e.target.value; else b.names[k.slice(3)] = e.target.value; keep(); out(); });
$('names').addEventListener('change', e => { const f = e.target.id; setTimeout(() => { const a = document.activeElement && document.activeElement.id; draw(); if (a && $(a)) $(a).focus(); }); });
$('tabs').onclick = e => { const t = e.target.closest('button'); if (t) { S.cur = +t.dataset.i; keep(); draw(); } };

$('apply').onclick = () => {
  const b = S.boards[S.cur], n = {...b, hands: {}, warn: []}, all = new Set(), bad = m => { $('emsg').textContent = m; };
  n.dealer = $('e-d').value; n.vul = $('e-v').value; if (n.dealer !== b.dealer || n.vul !== b.vul) n.no = boardNo(n.dealer, n.vul);
  for (const s of SEATS) {
    const p = $('e-' + s).value.toUpperCase().replace(/10/g, 'T').replace(/\s/g, '').split('.'); if (p.length !== 4) return bad(`${NAME[s]}'s hand needs four suits separated by dots.`);
    const h = p.flatMap((x, k) => [...x.replace(/-/g, '')].map(r => SUITS[k] + r));
    for (const c of h) { if (!RANKS.includes(c[1])) return bad(`${NAME[s]}: “${c[1]}” isn't a card.`); if (all.has(c)) return bad(`${show(c)} appears twice.`); all.add(c); }
    if (h.length !== 13) return bad(`${NAME[s]} has ${h.length} cards, not 13.`); n.hands[s] = Synrey.sortCards(h);
  }
  n.calls = $('e-a').value.toUpperCase().replace(/NT/g, 'N').split(/[\s,]+/).filter(Boolean).map(c => ({PASS:'P',DBL:'X',D:'X',RDBL:'XX',R:'XX'}[c] || c));
  const ae = Synrey.auctionError(n.calls); if (ae) return bad(`Auction: ${ae}.`);
  const pl = $('e-p').value.toUpperCase().replace(/10/g, 'T').split(/[\s,]+/).filter(Boolean), seen = new Set(), own = {}; SEATS.forEach(s => n.hands[s].forEach(c => own[c] = s));
  for (const c of pl) { if (!own[c]) return bad(`Play: “${c}” isn't a card. Write the suit first, like H9.`); if (seen.has(c)) return bad(`Play: ${show(c)} is played twice.`); seen.add(c); }
  const con = Synrey.contract(n.calls, n.dealer), seq = {N:[],E:[],S:[],W:[]}; pl.forEach(c => seq[own[c]].push(c));
  const tr = con ? Synrey.order(seq, next(con.declarer), con.strain) : [], flat = tr.flat().map(p => p.c);
  if (flat.length !== pl.length) return bad('Play: each player must have played one card to every trick.');
  const rv = Synrey.revoke(tr, n.hands); if (rv) n.warn.push(rv);
  n.plays = flat; const i = info(n); if (n.claim !== '' && (+n.claim < i.won || i.done === 13 || +n.claim > i.won + 13 - i.done)) n.claim = '';
  S.boards[S.cur] = n; $('emsg').textContent = ''; $('edit').open = false; keep(); draw(); toast('Changes applied');
};
$('del').onclick = () => { const i = S.cur, [b] = S.boards.splice(i, 1); S.cur = Math.max(0, Math.min(i, S.boards.length - 1)); keep(); draw(); toast(`Board ${b.no} deleted`, () => { S.boards.splice(i, 0, b); S.cur = i; keep(); draw(); }); };
let tt; function toast(m, undo) { const t = $('toast'); t.textContent = m; if (undo) { const u = document.createElement('button'); u.textContent = 'Undo'; u.onclick = () => { undo(); t.hidden = true; }; t.append(u); } t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, undo ? 7000 : 3000); }
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('lin').value); toast('LIN copied'); } catch (e) { $('lin').focus(); $('lin').select(); toast('Press copy on the selected text'); } };

function saveFile(name, data) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], {type: 'application/octet-stream'})); a.download = name + '.lin';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('save').onclick = () => { const b = S.boards[S.cur]; saveFile(`Synrey board ${b.no}`, lin(b) + '\n'); };
$('all').onclick = () => saveFile(`Synrey ${S.boards.length} hands`, S.boards.map(b => lin(b, true)).join('\n') + '\n');

// Reading a video: step through it frame by frame and hand each picture to the engine
const ev = (v, name, ms) => new Promise((ok, no) => { const t = setTimeout(() => end(no, new Error('timeout')), ms), end = (f, x) => { clearTimeout(t); v.removeEventListener(name, y); v.removeEventListener('error', z); f(x); }, y = () => end(ok), z = () => end(no, new Error('decode')); v.addEventListener(name, y); v.addEventListener('error', z); });
async function read(file, label) {
  const v = $('vid'), url = URL.createObjectURL(file), r = new Synrey.Reader();
  try {
    const ready = ev(v, 'loadeddata', 20000); v.src = url; v.load(); await ready;
    if (!isFinite(v.duration)) { const s = ev(v, 'seeked', 20000); v.currentTime = 1e7; await s; }
    const D = isFinite(v.duration) ? v.duration : v.currentTime; if (v.videoWidth > v.videoHeight) throw new Error('shape');
    const W = 1080, H = Math.round(1080 * v.videoHeight / v.videoWidth), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', {willReadFrequently: true});
    const times = []; for (let t = 0; t < D - .03; t += t < 1.5 ? 1 / 12 : D > 240 ? .2 : .125) times.push(t); times.push(Math.max(0, D - .04));
    for (let k = 0; k < times.length; k++) {
      if (stop) return null;
      if (Math.abs(v.currentTime - times[k]) > .001) { const s = ev(v, 'seeked', 15000); v.currentTime = times[k]; await s; }
      g.drawImage(v, 0, 0, W, H); const e = r.frame(g.getImageData(0, 0, W, H).data, W, H, times[k]);
      $('fill').style.width = (k + 1) / times.length * 100 + '%';
      $('stat').textContent = label + (e ? (e.auction ? 'reading the auction' : `reading the play, ${52 - SEATS.reduce((a, s) => a + e.hands[s].length, 0)} cards played`) : 'looking for the cards');
      if (k % 3 === 0) await new Promise(q => setTimeout(q));
    }
    const res = r.result(); if (!res || SEATS.some(s => res.hands[s].length < 9)) throw new Error('cards'); return make(res, file.name);
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
const WHY = {decode: 'this browser can\'t play the video format. Record in H.264 (turn off “high efficiency” or HEVC video), or try another browser.', timeout: 'the video took too long to load.', shape: 'it\'s in landscape. Only upright phone recordings of Synrey can be read.', cards: 'the four hands couldn\'t be found. Check that it shows the Synrey replay with all four hands face up.'};
async function run(files) {
  if (busy || !files.length) return; busy = true; stop = false; $('err').textContent = ''; $('work').hidden = false; $('drop').hidden = true; const bad = []; let n = 0;
  for (let i = 0; i < files.length && !stop; i++) { $('fill').style.width = 0; const l = files.length > 1 ? `Video ${i + 1} of ${files.length}: ` : ''; $('stat').textContent = l + 'opening'; try { const b = await read(files[i], l); if (b) { S.boards.push(b); S.cur = S.boards.length - 1; n++; keep(); draw(); } } catch (e) { bad.push(`${files[i].name}: ${WHY[e.message] || 'it couldn\'t be read.'}`); } }
  $('work').hidden = true; $('drop').hidden = false; $('err').textContent = bad.join(' '); busy = false; if (n) { toast(n > 1 ? `${n} hands added` : 'Hand added'); $('top').scrollIntoView({block: 'start'}); }
}
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; run(f); };
$('stop').onclick = () => stop = true;
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); run([...e.dataTransfer.files]); });

try { const got = JSON.parse(localStorage.getItem(KEY)); if (got && got.boards) S = got; } catch (e) {}
let first = true; try { first = !localStorage.getItem(KEY); } catch (e) {}
if (first) S.boards = [make(SAMPLE, 'Example hand')];
draw();
}
