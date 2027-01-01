{
const $ = i => document.getElementById(i), KEY = 'diagram-style-2', SEATS = 'NESW', SCALE = 4;
const OPTS = {size: 11, font: 'calibri', suits: 'two', paper: 'white', show: 'NESW', compass: true, info: true, label: false, points: false, contract: false, auction: false, bold: true, spaced: false};
const EXAMPLE = '[Board "3"]\n[Dealer "S"]\n[Vulnerable "EW"]\n[Deal "N:6.KQJT4.Q9.K9852 A95.A32.AJ84.QJ6 K43.97.6532.AT74 QJT872.865.KT7.3"]\n[Auction "S"]\nPass Pass 1H 1NT\nPass 2H Pass 2S\nPass 3S Pass 4S\nPass Pass Pass\n[Play "S"]\nH9';
let o = {...OPTS}, boards = [], cur = 0, tt; try { const old = JSON.parse(localStorage.getItem('diagram-style-1') || '{}'); delete old.bold; o = {...o, ...old, ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch (e) {}
const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 3500); }, say = m => { $('msg').textContent = m; }, show = c => '♠♥♦♣'['SHDC'.indexOf(c[0])] + c[1];

function problems(b) {
  const out = [], seen = {}, full = SEATS.split('').filter(s => b.hands[s]); for (const s of full) b.hands[s].forEach((t, i) => { for (const c of t) if (c !== 'X') { const k = 'SHDC'[i] + c; (seen[k] ||= []).push(s); } });
  const dup = Object.keys(seen).filter(k => seen[k].length > 1), n = full.map(s => [s, b.hands[s].join('').length]), same = new Set(n.map(x => x[1])).size === 1;
  if (dup.length) out.push(`${dup.map(show).join(' ')} ${dup.length > 1 ? 'appear' : 'appears'} twice.`); const over = n.filter(x => x[1] > 13 || (b.pic && !same && x[1] !== 13)); if (over.length) out.push(over.map(x => `${Draw.NAME[x[0]]} has ${x[1]} cards`).join(', ') + '.');
  if (b.doubt && b.doubt.length) out.push(`Hard to read: ${b.doubt.map(d => `${Draw.NAME[d[0]]}'s ${show(d.slice(1))}`).join(', ')}.`); return out;
}
function paint() {
  const b = boards[cur]; if (!b) return; const r = Draw.render(b, o, SCALE); r.canvas.style.width = r.w + 'px'; r.canvas.setAttribute('role', 'img'); r.canvas.setAttribute('aria-label', SEATS.split('').filter(s => b.hands[s] && o.show.includes(s)).map(s => `${Draw.NAME[s]} ${b.hands[s].map(x => x || 'void').join(', ')}`).join('; '));
  $('stage').className = o.paper === 'light' ? 'dark' : o.paper === 'clear' ? 'clear' : ''; $('stage').replaceChildren(r.canvas); b.cv = r.canvas;
  const p = problems(b); say((b.pic ? (p.length ? 'Check this against your picture. ' : 'Read from your picture. Give it a quick check. ') : '') + p.join(' '));
}
function fill() {
  const b = boards[cur]; for (const s of SEATS) $('e-' + s).value = b.hands[s] ? b.hands[s].map(x => x.replace(/X/g, 'x')).join('.') : ''; $('e-board').value = b.board; $('e-lead').value = b.lead; $('e-dealer').value = b.dealer; $('e-vul').value = b.vul; $('e-calls').value = b.calls.join(' ');
  $('src').hidden = !b.pic; if (b.pic) $('src').src = b.pic; $('nav').hidden = $('all').hidden = boards.length < 2; $('all').textContent = `Save all ${boards.length} pictures`; $('pick').innerHTML = boards.map((x, i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>${x.board ? 'Board ' + String(x.board).replace(/[<&]/g, '') : 'Hand ' + (i + 1)} (${i + 1} of ${boards.length})</option>`).join(''); paint();
}
function load(list) { boards = list; cur = 0; fill(); }
function text(t) { if (!t.trim()) return; const r = Formats.read(t); if (!r.length) return say('No hand found in that text. Paste PBN, LIN or a BBO hand link.'); load(r); toast(r.length > 1 ? `${r.length} boards found` : 'Hand found'); }

async function picture(blob) {
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; say('Reading the picture…'); try { await im.decode(); } catch (e) { return say('That picture couldn\'t be opened. Try a PNG or JPEG.'); } await new Promise(r => setTimeout(r, 30));
  const W = im.naturalWidth, H = im.naturalHeight, get = k => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d', {willReadFrequently: true}); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); };
  let b = null; if (H > W * 1.5) try { b = synrey(get(1080 / W)); } catch (e) {}
  if (!b) { const r = Reader.read(get, W, H); if (r) b = {...Formats.blank(), hands: r.hands, doubt: r.doubt}; }
  if (!b) return say('No hand diagram found in that picture. It needs suit symbols with the cards printed beside them, or a Synrey replay with all four hands showing.');
  // exactly one card unread and one hand a card short: it must go there
  const all = SEATS.split('').map(s => b.hands[s]), deck = all.every(Boolean) ? all.map(h => h.join('').length) : []; if (deck.length && deck.reduce((x, y) => x + y) === 51 && new Set(all.flatMap(h => h.flatMap((t, i) => [...t].map(c => i + c)))).size === 51) { const k = deck.indexOf(12); if (k >= 0 && deck.filter(n => n === 13).length === 3) for (let i = 0; i < 4; i++) for (const c of 'AKQJT98765432') if (!all.some(h => h[i].includes(c))) { all[k][i] = Formats.tidy(all[k][i] + c); (b.doubt ||= []).push(SEATS[k] + 'SHDC'[i] + c); } }
  Formats.complete(b); b.pic = url; load([b]);
}
function synrey(i) { // a Synrey replay screen shows picture cards, so it has its own reader
  const r = new Synrey.Reader(), f = r.frame(i.data, i.width, i.height, 0); if (!f || SEATS.split('').reduce((t, s) => t + f.hands[s].length, 0) < 20) return null; const b = Formats.blank(), a = r.auc, x = r.text || {};
  for (const s of SEATS) b.hands[s] = [...'SHDC'].map(k => Formats.tidy(f.hands[s].filter(c => c[0] === k).map(c => c[1]).join(''))); b.dealer = a ? a.dealer : x.dealer || ''; b.vul = a ? (a.redNS ? a.redEW ? 'Both' : 'NS' : a.redEW ? 'EW' : 'None') : x.vul || ''; if (a && !Synrey.auctionError(a.calls)) b.calls = a.calls; return b;
}
async function file(f) { if (!f) return; if (f.type.startsWith('image/')) return picture(f); const t = await f.text(); $('text').value = t.slice(0, 20000); text(t); }
function take(dt) { const f = [...dt.items || []].find(i => i.type.startsWith('image/')) || [...dt.items || []].find(i => i.kind === 'file'); if (f) { file(f.getAsFile()); return true; } return false; }

addEventListener('paste', e => { if (!e.clipboardData) return; const t = e.clipboardData.getData('text/plain'); if (t && (Formats.read(t).length || e.target.id === 'text')) { if (e.target.id === 'text') setTimeout(() => text($('text').value)); else if (!/INPUT/.test(e.target.tagName)) { $('text').value = t; text(t); } } else if (take(e.clipboardData)) e.preventDefault(); });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); take(e.dataTransfer); });
$('text').addEventListener('input', () => { const r = Formats.read($('text').value); if (r.length) load(r); });
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; file(f); };
$('paste').onclick = async () => { try { for (const i of await navigator.clipboard.read()) { const t = i.types.find(x => x.startsWith('image/')); if (t) return picture(await i.getType(t)); if (i.types.includes('text/plain')) { const s = await (await i.getType('text/plain')).text(); $('text').value = s; return text(s); } } say('There\'s nothing to paste yet.'); } catch (e) { $('text').focus(); say('Your browser blocked the button. Press and hold in the box and choose Paste, or use Ctrl+V.'); } };

for (const k in OPTS) { const e = $('o-' + k); if (typeof OPTS[k] === 'boolean') e.checked = o[k]; else e.value = o[k]; e.onchange = () => { o[k] = typeof OPTS[k] === 'boolean' ? e.checked : k === 'size' ? +e.value : e.value; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (x) {} paint(); }; }
$('ed').addEventListener('input', e => {
  const b = boards[cur], k = e.target.id.slice(2), v = e.target.value; if (SEATS.includes(k)) { const p = v.split('.'); b.hands[k] = v.trim() ? [0, 1, 2, 3].map(i => Formats.tidy(p[i] || '')) : null; b.doubt = []; }
  else if (k === 'calls') b.calls = v.split(/[\s,]+/).map(Formats.call).filter(Boolean); else if (k === 'lead') { const t = v.toUpperCase().replace('10', 'T'); b.lead = /^[SHDC][AKQJT2-9]$/.test(t) ? t : ''; } else b[k] = v; paint();
});
const go = i => { cur = (i + boards.length) % boards.length; fill(); }; $('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur + 1); $('pick').onchange = e => go(+e.target.value);
function down(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
const named = (b, i) => `${b.board ? 'Board ' + String(b.board).replace(/[^\w -]/g, '') : 'Hand ' + (i + 1)}.png`;
$('copy').onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({'image/png': Draw.png(boards[cur].cv, SCALE)})]); toast('Picture copied'); } catch (e) { toast('This browser can\'t copy pictures. Use Save picture.'); } };
$('save').onclick = async () => down(await Draw.png(boards[cur].cv, SCALE), named(boards[cur], cur));
$('all').onclick = async () => { for (let i = 0; i < boards.length; i++) { down(await Draw.png(Draw.render(boards[i], o, SCALE).canvas, SCALE), named(boards[i], i)); await new Promise(r => setTimeout(r, 250)); } toast(`${boards.length} pictures saved`); };
const words = async (t, m) => { try { await navigator.clipboard.writeText(t); toast(m); } catch (e) { $('text').value = t; $('text').select(); toast('Copy the selected text'); } }; $('cpbn').onclick = () => words(Formats.toPBN(boards[cur]), 'PBN copied'); $('clin').onclick = () => words(Formats.toLIN(boards[cur]), 'LIN copied');
load(Formats.read(EXAMPLE)); Promise.all(['400 16px Carlito', '700 16px Carlito'].map(f => document.fonts.load(f))).then(paint, paint);
}
