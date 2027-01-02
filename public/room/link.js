// Talks to the room database. Only the room_ functions in database/rooms.sql can be called with this key, which is meant to be public.
const Link = (() => {
  const URL = 'https://qmjfckhzmqcxgwaxcieo.supabase.co/rest/v1/rpc/room_', KEY = 'sb_publishable_wxrT8QYdTxrQCIVltga_XA_1C7MB7ox', SAVE = 'rooms-wait';
  // Answers the function's own reply. Throws only when it can't be reached.
  async function call(name, args) { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000); try { const r = await fetch(URL + name, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY }, body: JSON.stringify(args), signal: stop.signal }); if (r.status >= 500 || r.status === 429) throw new Error('DOWN'); const x = await r.json(); return r.ok ? x : { error: 'WHAT' }; } finally { clearTimeout(t); } }
  // Scores and agreements are kept on the phone until they get through, in order
  let list = []; try { list = JSON.parse(localStorage.getItem(SAVE)) || []; } catch { } const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(list)); } catch { } }; let busy = null;
  const waiting = token => list.filter(x => x.args.p_token === token), add = (name, args) => { list.push({ name, args }); keep(); };
  async function work(said) { while (list.length) { const x = list[0], r = await call(x.name, x.args); list.shift(); keep(); if (r.error) said(r.error, x); } }
  const send = said => { if (!busy && list.length) busy = work(said).finally(() => { busy = null; }); return busy; }; // one at a time
  return { call, add, send, waiting };
})();
