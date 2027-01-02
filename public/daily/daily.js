// Days, scores and streaks for Daily Suit. No page code here, so it can be tested with node.
const Daily = (() => {
  const DAY = 864e5, START = Date.UTC(2027, 0, 2) / DAY; // day 1 is 2 January 2027. Days change at midnight in Singapore.
  const today = (now = Date.now()) => Math.floor((now + 8 * 36e5) / DAY) - START + 1, left = (now = Date.now()) => DAY - (now + 8 * 36e5) % DAY;
  const date = (n, long) => new Date((START + n - 1) * DAY).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: long ? 'long' : 'short', ...(long ? { weekday: 'long', year: 'numeric' } : {}) });
  const weekday = n => (START + n - 1 + 3) % 7; // 0 is Monday
  const suits = n => DAYS[(n - 1) % DAYS.length].split(', ').map(q => { const [a, b, t] = q.split(' '); return { n: a, s: b, need: +t }; });
  // 100 for a best line. Otherwise up to 80, by how much of the best line's chance was kept.
  const points = G => G.mistake ? Math.max(0, Math.min(80, Math.round(80 * G.yours / G.best))) : 100, mark = p => p === 100 ? '🟩' : p >= 60 ? '🟨' : '🟥', total = d => d.s.reduce((a, b) => a + b, 0), done = d => !!d && d.s.length === 4;
  const LEVELS = [[400, 'Grandmaster'], [360, 'Master'], [320, 'Expert'], [260, 'Tournament player'], [180, 'Club player'], [0, 'Novice']], level = t => LEVELS.find(l => t >= l[0])[1];
  // The same card choices on the same day always meet the same defenders, so nobody gets luckier cards and a half-played suit can be picked up again.
  function dice(day, k) { let a = day * 7919 + k * 104729 + 17; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // Plays saved moves again. '+' is a side entry, '-' is no card to play.
  function redo(G, moves) { for (const c of moves) { if (G.over) break; if (c === '+') { G.cross(); if (G.tricks.length) G.tricks.at(-1).moved = true; } else if (!G.now) { if (!G[G.turn].includes(c)) throw new Error('moves'); G.lead(c); } else G.follow(c === '-' ? '' : c); } return G; }
  const live = (days, n) => done(days[n]) && days[n].on === n; // finished suits that were started on their own day
  function streak(days, now) { let n = live(days, now) ? now : now - 1, c = 0; while (n > 0 && live(days, n)) { c++; n--; } return c; }
  function week(days, now) { const first = now - weekday(now), list = Array.from({ length: 7 }, (_, i) => ({ n: first + i, t: live(days, first + i) ? total(days[first + i]) : null })), got = list.filter(x => x.t !== null); return { list, played: got.length, total: got.reduce((a, x) => a + x.t, 0) }; }
  const share = (days, n, now) => { const d = days[n], r = n === now ? streak(days, now) : 0; return `Daily Suit #${n}: ${total(d)}/400 ♠\n${d.s.map(mark).join('')} ${level(total(d))}${r > 1 ? `\nStreak: ${r} days` : ''}\nhttps://tools.xmmbridge.club/daily/`; };
  // How everyone did, in words. x comes from everyone.js. Percentages wait until 10 people have played, as they say little before that.
  const FEW = 10, pct = (a, b) => Math.round(100 * a / b) + '%';
  function crowd(x, isToday) {
    const when = isToday ? ' so far today' : ' on the day'; if (!x.n) return { n: 0, text: 'Nobody finished this one on its day.', rank: '', best: null };
    if (x.n === 1 && x.counted) return { n: 1, text: isToday ? 'You’re the first to finish today. Come back later to see how others did.' : 'You were the only one to finish on the day.', rank: '', best: null };
    const others = x.n - (x.counted ? 1 : 0), rank = x.n < FEW ? '' : !x.above ? 'Nobody has scored higher.' : x.below ? `You beat ${pct(x.below, others)} of them.` : '';
    return { n: x.n, text: `${x.n.toLocaleString('en-GB')} ${x.n === 1 ? 'person has' : 'people have'} finished${when}.`.replace(' have finished on', ' finished on').replace(' has finished on', ' finished on'), average: x.average, rank, best: x.n < FEW ? null : x.best.map(b => pct(b, x.n)) };
  }
  return { crowd, today, left, date, weekday, suits, points, mark, total, done, level, LEVELS, dice, redo, live, streak, week, share };
})();
