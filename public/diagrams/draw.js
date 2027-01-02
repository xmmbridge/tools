// Draws a hand diagram on a canvas. Everything is measured in the text size, so every diagram made with the same style matches.
const Draw = (() => {
  const SYM = { // suit shapes on a 100 x 100 square, drawn rather than typed so they look the same on every device
    S: 'M50 4C60 24 94 42 94 66C94 82 82 90 71 90C63 90 57 86 54 80C55 88 58 93 64 97H36C42 93 45 88 46 80C43 86 37 90 29 90C18 90 6 82 6 66C6 42 40 24 50 4Z',
    H: 'M50 95C42 76 6 58 6 31C6 15 17 6 29 6C39 6 47 12 50 22C53 12 61 6 71 6C83 6 94 15 94 31C94 58 58 76 50 95Z',
    D: 'M50 3C59 21 72 38 88 50C72 62 59 79 50 97C41 79 28 62 12 50C28 38 41 21 50 3Z',
    C: 'M50 4C62 4 71 13 71 25C71 32 68 38 63 42C66 41 70 40 74 40C87 40 96 49 96 62C96 75 87 84 75 84C66 84 58 79 54 71C55 82 58 91 65 97H35C42 91 45 82 46 71C42 79 34 84 25 84C13 84 4 75 4 62C4 49 13 40 26 40C30 40 34 41 37 42C32 38 29 32 29 25C29 13 38 4 50 4Z'};
  const NAME = {N: 'North', E: 'East', S: 'South', W: 'West'}, VUL = {None: 'None vul', NS: 'N-S vul', EW: 'E-W vul', Both: 'Both vul'};
  const INK = {white: '#1a1a1a', clear: '#1a1a1a', light: '#ffffff'};
  const COL = {two: {S: 'ink', H: '#c8102e', D: '#c8102e', C: 'ink'}, four: {S: 'ink', H: '#c8102e', D: '#e07b00', C: '#14823c'}}, LIGHT = {'#c8102e': '#ff7b88', '#e07b00': '#ffb04d', '#14823c': '#6fdc8c'};
  const FONT = {calibri: 'Carlito, Calibri', arial: 'Arial, "Liberation Sans"', times: '"Times New Roman", "Liberation Serif"', comic: '"Comic Sans MS", "Comic Neue", cursive'};
  const hcp = h => [...h.join('')].reduce((t, c) => t + ({A: 4, K: 3, Q: 2, J: 1}[c] || 0), 0);

  function render(b, o, scale = 4) {
    const px = o.size * 4 / 3, fam = (FONT[o.font] || FONT.calibri) + ', sans-serif', ink = INK[o.paper] || INK.white, cv = document.createElement('canvas'), g = cv.getContext('2d');
    const color = s => { const c = COL[o.suits][s]; return c === 'ink' ? ink : o.paper === 'light' ? LIGHT[c] : c; }, set = (w = 400, k = 1) => { g.font = `${w} ${px * k}px ${fam}`; }, lh = px * 1.28, wt = o.bold ? 700 : 400;
    const width = (t, w = 400, k = 1) => { set(w, k); return g.measureText(t).width; }, gapS = px * 1.08, gapC = px * (o.spaced ? .16 : .03);
    const cardsW = t => [...t].reduce((a, c) => a + width(c === 'X' ? 'x' : c, wt) + gapC, 0), show = o.show.split('').filter(s => b.hands[s]), two = s => show.includes(s);
    const handW = s => b.hands[s] ? Math.max(...b.hands[s].map(x => gapS + cardsW(x || '–'))) : 0, label = s => (o.label ? NAME[s] : '') + (o.points && b.hands[s] ? (o.label ? ` (${hcp(b.hands[s])})` : `${hcp(b.hands[s])} points`) : '');
    const lab = o.label || o.points, hh = lh * 4 + (lab ? lh * .92 : 0), side = two('W') || two('E'), pad = px * .5;
    // text with suit symbols in it, as pieces: [text] or {suit}
    const rich = t => t.split(/([♠♥♦♣])/).filter(Boolean).map(x => '♠♥♦♣'.includes(x) ? {s: 'SHDC'['♠♥♦♣'.indexOf(x)]} : x), richW = (t, w, k = 1) => rich(t).reduce((a, x) => a + (x.s ? px * k * .84 : width(x, w, k)), 0);
    const sym = {S: '♠', H: '♥', D: '♦', C: '♣', N: 'NT'}, con = Formats.contract(b) || b.contract, info = [], foot = [];
    if (o.info) { if (b.board) info.push('Board ' + b.board); if (b.dealer) info.push('Dealer ' + NAME[b.dealer]); if (b.vul) info.push(VUL[b.vul]); }
    if (o.contract && con) foot.push(`${con.level}${sym[con.strain]}${{X: ' doubled', XX: ' redoubled'}[con.dbl] || ''} by ${NAME[con.by]}`); if (o.contract && b.lead) foot.push(`${foot.length ? 'Lead' : 'Lead:'} ${sym[b.lead[0]]}${b.lead[1]}`);
    const footT = foot.join('. '), cols = ['W', 'N', 'E', 'S'], calls = (o.auction || !o.show) && (b.calls.length || o.ask) ? [...b.calls, ...(o.ask && !Formats.state(b.calls).over ? ['?'] : [])] : [], shift = Math.max(0, cols.indexOf(b.dealer)), aRows = calls.length ? Math.ceil((calls.length + shift) / 4) + 1 : 0, aw = px * 3.1;
    // grid: side hands take a standard width, and grow only for a very long suit
    const std = px * 6.4, wW = side ? Math.max(std, two('W') ? handW('W') : 0) : 0, eW = side ? Math.max(two('E') ? std : 0, two('E') ? handW('E') : 0) : 0, mid = Math.max(px * 5.6, o.compass && side ? hh * .86 : 0, two('N') ? handW('N') : 0, two('S') ? handW('S') : 0), gp = px * 1.1;
    const comp = o.compass && side, infoTop = info.length && (!side || !two('N')), infoW = Math.max(0, ...info.map(t => width(t))), infoLine = info.join(' · ');
    const leftW = Math.max(wW, side && !infoTop ? infoW : 0), x1 = side ? leftW + gp : 0, x2 = x1 + mid + gp, W0 = Math.max(side ? x2 + eW : mid, calls.length ? aw * 4 : 0, richW(footT, 400), infoTop ? width(infoLine) : 0);
    let y = infoTop ? lh * 1.25 : 0; const yN = y; if (two('N')) y += hh + px * .55; const yM = y; if (side) y += hh + px * .55; const yS = y; if (two('S')) y += hh + px * .55; y = Math.max(y - px * .55, 0); const yF = y ? y + px * .55 : 0; if (footT) y = yF + lh; const yA = y ? y + px * (show.length ? 1.5 : .55) : 0; if (calls.length) y = yA + aRows * lh;
    const W = W0 + pad * 2, H = Math.max(y, lh) + pad * 2; cv.width = Math.ceil(W * scale); cv.height = Math.ceil(H * scale); g.scale(scale, scale); if (o.paper === 'white') { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); } g.translate(pad, pad); g.textBaseline = 'alphabetic';
    const base = lh * .78, suit = (s, x, yy, k = 1, c) => { const z = px * .74 * k; g.save(); g.translate(x, yy - z * .93); g.scale(z / 100, z / 100); g.fillStyle = c || color(s); g.fill(new Path2D(SYM[s])); g.restore(); };
    const text = (t, x, yy, w = 400, k = 1, c = ink) => { for (const p of rich(t)) { if (p.s) { suit(p.s, x, yy, k); x += px * k * .84; } else { set(w, k); g.fillStyle = c; g.fillText(p, x, yy); x += width(p, w, k); } } return x; };
    const hand = (s, x, yy) => { if (lab) { text(label(s), x, yy + base, 700, .86); yy += lh * .92; } b.hands[s].forEach((t, i) => { suit('SHDC'[i], x, yy + base); let u = x + gapS; set(wt); g.fillStyle = ink; for (const c of t || '–') { const q = c === 'X' ? 'x' : c; g.fillText(q, u, yy + base); u += width(q, wt) + gapC; } yy += lh; }); };
    if (infoTop) text(infoLine, 0, base); else info.forEach((t, i) => text(t, 0, yN + base + i * lh));
    if (two('N')) hand('N', x1, yN); if (two('W')) hand('W', leftW - wW, yM); if (two('E')) hand('E', x2, yM); if (two('S')) hand('S', x1, yS);
    if (comp) { // dark square with the four seats; vulnerable seats in red
      const z = Math.min(mid, hh * .86), cx = x1 + z / 2, cy = yM + hh / 2, r = z / 2; g.fillStyle = o.paper === 'light' ? '#ffffff22' : '#24161f'; g.beginPath(); g.roundRect(cx - r, cy - r, z, z, px * .45); g.fill();
      for (const [s, dx, dy] of [['N', 0, -1], ['S', 0, 1], ['W', -1, 0], ['E', 1, 0]]) { const u = cx + dx * r * .66, v = cy + dy * r * .66, q = px * .6, vu = b.vul === 'Both' || b.vul.includes(s) && b.vul !== 'None'; if (vu) { g.fillStyle = '#c8102e'; g.beginPath(); g.roundRect(u - q, v - q, q * 2, q * 2, px * .22); g.fill(); } set(700, .9); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(s, u, v + px * .3); if (b.dealer === s) { g.fillRect(u - px * .3, v + px * .38, px * .6, px * .08); } g.textAlign = 'left'; }
    }
    if (footT) text(footT, 0, yF + base);
    if (calls.length) { const xA = side ? Math.max(0, Math.min(W0 - aw * 4, x1 + Math.min(mid, hh * .86) / 2 - aw * 2)) : 0; /* centred under the compass */ g.strokeStyle = ink; g.globalAlpha = .35; g.lineWidth = px * .06; g.beginPath(); g.moveTo(xA, yA + lh); g.lineTo(xA + aw * 4, yA + lh); g.stroke(); g.globalAlpha = 1; cols.forEach((s, i) => text(NAME[s], xA + i * aw, yA + base, 700, .92)); calls.forEach((c, i) => { const k = i + shift, t = c === 'P' ? 'Pass' : c === 'X' ? 'Dbl' : c === 'XX' ? 'Rdbl' : c === '?' ? c : c[0] + sym[c[1]]; text(t, xA + (k % 4) * aw, yA + lh * (1 + (k >> 2)) + base + px * .1); }); }
    return {canvas: cv, w: W, h: H};
  }

  // PNG with its print size written in, so Word and PowerPoint place it at the chosen text size
  async function png(cv, scale) {
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')), a = new Uint8Array(await blob.arrayBuffer()), ppm = Math.round(96 * scale / .0254), c = new Uint8Array(21), v = new DataView(c.buffer); v.setUint32(0, 9); c.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); c[16] = 1;
    let crc = -1; for (let i = 4; i < 17; i++) { crc ^= c[i]; for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xEDB88320 : crc >>> 1; } v.setUint32(17, ~crc >>> 0); return new Blob([a.slice(0, 33), c, a.slice(33)], {type: 'image/png'});
  }
  // The style is remembered once and shared by every tool on the site
  const KEY = 'diagram-style-2', OPTS = {size: 11, font: 'calibri', suits: 'two', paper: 'white', show: 'NESW', compass: true, info: true, label: false, points: false, contract: false, auction: false, ask: false, bold: true, spaced: false};
  const readStyle = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } };
  function loadStyle() { const old = readStyle('diagram-style-1'); delete old.bold; return {...OPTS, ...old, ...readStyle(KEY)}; }
  function saveStyle(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  return {render, png, hcp, NAME, VUL, OPTS, loadStyle, saveStyle};
})();
