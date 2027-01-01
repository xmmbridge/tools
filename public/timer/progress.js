// Works out how far each table has got. No page code in here, so tests/timer.js can check it.
(() => {
const rows = (r, n) => { try { return r.getTable(n).getData(); } catch { return []; } };
const boards = d => d.CustomBoards ? String(d.CustomBoards).split(',').map(Number).filter(Boolean) : d.LowBoard > 0 ? Array.from({ length: d.HighBoard - d.LowBoard + 1 }, (_, i) => d.LowBoard + i) : [];
// Bridgemate stores local date and time in two fields, and the reader hands them over as if they were UTC.
const stamp = (d, t) => d instanceof Date && t instanceof Date ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds()).getTime() : null;

// r is an opened Bridgemate file (MDB). Only the first round is followed. The long PlayerNames list is never read.
function read(r) {
  const names = new Set(r.getTableNames()); if (!names.has('RoundData') || !names.has('ReceivedData')) throw new Error('NOTBWS');
  const sec = rows(r, 'Section'), letter = new Map(sec.map(s => [s.ID, String(s.Letter || '').trim()])), seat = new Map(), got = new Map(), first = new Map();
  for (const x of rows(r, 'ReceivedData').sort((a, b) => a.ID - b.ID)) { const k = [x.Section, x.Table, x.Round, x.Board].join(), at = stamp(x.DateLog, x.TimeLog); if (!first.has(k)) first.set(k, at); x.Erased ? got.delete(k) : got.set(k, first.get(k)); } // a corrected score keeps its first time
  const sure = new Set(sec.filter(s => !s.EWMoveBeforePlay).map(s => s.ID)); // otherwise E-W may have moved since they entered their numbers
  for (const x of rows(r, 'PlayerNumbers')) if (x.Round === 0 && sure.has(x.Section)) seat.set([x.Section, x.Table, x.Direction].join(), String(x.Name || '').trim());
  const plan = rows(r, 'RoundData'), low = Math.min(...plan.map(d => d.Round)), many = new Set(plan.map(d => d.Section)).size > 1;
  const tables = plan.filter(d => d.Round === low && d.NSPair && d.EWPair && boards(d).length).sort((a, b) => a.Section - b.Section || a.Table - b.Table).map(d => {
    const mine = boards(d).map(n => [d.Section, d.Table, d.Round, n].join()).filter(k => got.has(k));
    return { id: d.Section + '-' + d.Table, name: 'Table ' + (many ? letter.get(d.Section) || '' : '') + d.Table, boards: boards(d).length, results: mine.map(k => ({ k, at: got.get(k) })), players: [...'NSEW'].map(s => seat.get([d.Section, d.Table, s].join())).filter(Boolean) };
  });
  return { tables, rounds: new Set(plan.map(d => d.Round)).size };
}

// Time played so far at clock time `at`, in ms, leaving out pauses. s is {start, pauses: [[from, to], ...]}; an open pause has to = null.
const played = (s, at) => Math.max(0, at - s.start - s.pauses.reduce((n, [a, b]) => n + Math.max(0, Math.min(b ?? at, at) - Math.max(a, s.start)), 0));

// How one table stands. done: when each result came in, in ms of play. per: ms per board.
// Green until a minute late, then amber, then red once more than one board late. A table stays as late as its last result until it makes up time.
const GRACE = 60000;
function status(done, n, per, t) {
  const d = [...done].sort((a, b) => a - b), k = d.length, last = k ? d[k - 1] - k * per : 0;
  if (k >= n) return { done: k, finished: true, late: last, light: 'ok' };
  const late = Math.max(last, t - (k + 1) * per); return { done: k, finished: false, late, light: late <= GRACE ? 'ok' : late <= per ? 'slow' : 'late' };
}
const P = { read, played, status }; if (typeof module !== 'undefined') module.exports = P; else window.Progress = P;
})();
