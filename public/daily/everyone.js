// Asks the database how everyone did (database/daily.sql), and adds this browser's scores once a day is finished.
// Nothing but the day, four scores and a random id is sent. The key can only call that one function and the room ones, and is meant to be public.
const Everyone = (() => {
  const URL = 'https://qmjfckhzmqcxgwaxcieo.supabase.co/rest/v1/rpc/daily_done', KEY = 'sb_publishable_wxrT8QYdTxrQCIVltga_XA_1C7MB7ox';
  const id = () => crypto.randomUUID ? crypto.randomUUID() : '00000000-0000-4000-8000-000000000000'.replace(/0/g, () => (crypto.getRandomValues(new Uint8Array(1))[0] & 15).toString(16));
  // Answers {n, average, below, above, counted, best}, or null when it can't be reached
  async function done(day, who, scores, count) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 10000);
    try { const r = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY }, body: JSON.stringify({ p_day: day, p_who: who, p_scores: scores, p_count: count }), signal: stop.signal }), x = r.ok ? await r.json() : null; return x && x.n >= 0 ? x : null; } catch { return null; } finally { clearTimeout(t); }
  }
  return { id, done };
})();
