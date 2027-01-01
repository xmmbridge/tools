// Deals boards away from the page. Loads the double-dummy solver only when a board needs it.
importScripts('deal.js');
let dd = null;
onmessage = async ({data: {spec, job, board, seat}}) => {
  try { if (!dd && (spec.dd || spec.level || spec.fixed)) { importScripts('../pbn/dds.js'); dd = await DDS.open(); } const b = Deal.make(spec, board, seat, dd); postMessage(b ? {job, b} : {job, none: true}); }
  catch (e) { postMessage({job, error: String(e && e.message || e)}); }
};
