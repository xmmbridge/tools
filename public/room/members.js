// The host's member list. It is the scorer's own list, kept in the same place, so a sheet linked there works here and the other way round.
// Only numbers and names are read from the sheet, and only they go to the room.
const Members = (() => {
  const db = (mode, f) => new Promise(ok => { try { const q = indexedDB.open('scorer-2', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onerror = () => ok(null); q.onsuccess = () => { const done = v => { q.result.close(); ok(v); }; try { const t = q.result.transaction('f', mode), r = f(t.objectStore('f')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => done(null); } catch { done(null); } }; } catch { ok(null); } });
  const get = k => db('readonly', s => s.get(k)), put = (k, v) => db('readwrite', s => s.put(v, k));
  // { list: { number: name }, link, at }. list is empty until a sheet has been linked.
  const kept = async () => ({ list: await get('members') || {}, link: '', at: 0, ...await get('sheet') });
  // Throws LINK or SHEET
  async function load(link) {
    const url = Score.sheetUrl(link); if (!url) throw new Error('LINK'); let list; try { const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw 0; list = Score.members(await r.text()); } catch { throw new Error('SHEET'); }
    const at = Date.now(); await put('members', list); await put('sheet', { link, at }); return { list, link, at };
  }
  return { kept, load };
})();
