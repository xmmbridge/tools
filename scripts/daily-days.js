// Picks the suits for Daily Suit: 300 days, each with one easy, medium, hard and safety question from the trainer.
// The list is frozen on purpose. Running this again changes every day, past ones included, so only do it before people have played.
// To add days later, append lines to public/daily/days.js. Usage: node scripts/daily-days.js
const fs = require('fs'), P = __dirname + '/../public/', Q = new Function(fs.readFileSync(P + 'trainer/questions.js', 'utf8') + ';return QUESTIONS')();
let x = 20270102; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648, mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const tops = q => q.split(' ').slice(0, 2).map(h => h.replace(/[^AKQJT]/g, '') || '-').sort().join(), same = (d, q) => d.some(y => tops(y) === tops(q)); // no two suits alike on one day
const cols = Q.map(mix), days = cols[0].map(q => [q]);
for (const c of cols.slice(1)) for (const d of days) { const i = c.findIndex(q => !same(d, q)); d.push(c.splice(i < 0 ? 0 : i, 1)[0]); }
fs.writeFileSync(P + 'daily/days.js', '// Made by scripts/daily-days.js. One line a day, from day 1: easy, medium, hard, safety. Don\'t change a day that has been played.\nconst DAYS = [\n' + days.map(d => JSON.stringify(d.join(', '))).join(',\n') + '\n];\n'); console.log(days.length, 'days');
