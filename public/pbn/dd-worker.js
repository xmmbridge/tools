// Solves one deal at a time, away from the page. Answers tricks as [strain S H D C NT][declarer N E S W].
importScripts('dds.js');
const ready = DDS.load();
onmessage = async ({data: {deal}}) => { try { const solve = await ready; postMessage({deal, table: solve(deal).map(r => [...r])}); } catch (e) { postMessage({deal, table: null}); } };
