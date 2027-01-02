// Explains a wrong line once the suit is over, as plain data with no page code, so any page or app can show it.
// Needs Suit (../suits/solver.js), Plan (plan.js) and a finished game G from Trainer.game (engine.js). Explain.of(G) gives null when there was no mistake.
const Explain = (() => {
  const other = h => h === 'N' ? 'S' : 'N', who = h => h === 'N' ? 'dummy' : 'your hand', pc = p => p > .999 && p < 1 - 1e-9 ? '99.9%' : Math.round(p * 1000) / 10 + '%', sum = l => l.reduce((t, r) => t + r.p, 0);

  // What a set of layouts have in common, in words. every: all the layouts. Each has l (cards with West), e0 (cards with East) and h (who holds each honour).
  // Gives {text, exact}. exact: every layout like that is in the list, so it can be put as "whenever".
  function facts(list, every) {
    const m = every[0].l + every[0].e0, who = { W: 'West', E: 'East' }, n = k => `${k} card${k === 1 ? '' : 's'}`, and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0], out = [];
    for (const c of Object.keys(every[0].h)) for (const s of 'WE') if (list.every(r => r.h[c] === s)) out.push({ s, c, ok: r => r.h[c] === s });
    const pair = r => { const q = /\(([AKQJT]) or ([AKQJT])\)/.exec(r.w); return q && r.e.includes(q[0]) ? q[1] + q[2] : ''; }, two = pair(list[0]); if (two && list.every(r => pair(r) === two)) out.push({ t: `the ${two[0]} and ${two[1]} are in different hands`, ok: r => pair(r) === two });
    const held = (r, c) => r.h[c] === 'W' ? r.l : r.h[c] === 'E' ? m - r.l : 99; for (const c of Object.keys(every[0].h)) if (!out.some(x => x.c === c)) { const k = Math.max(...list.map(r => held(r, c))); if (k < 3 && k < m) out.push({ t: k === 1 ? `the ${c} is alone in one hand` : `the ${c} has at most one card with it`, ok: r => held(r, c) <= k }); }
    // Lengths are told from the side of the defender already named, if there is only one
    const sides = new Set(out.filter(x => x.s).map(x => x.s)), near = every.filter(r => out.every(x => x.ok(r))), one = sides.size === 1 ? [...sides][0] : null, lens = new Set(list.map(r => r.l)), a = Math.min(...lens), b = Math.max(...lens), A = Math.min(...near.map(r => r.l)), B = Math.max(...near.map(r => r.l)), size = (s, t, ok) => out.push({ z: s, t, ok });
    const fixed = s => size(s, n(s === 'W' ? a : m - a), r => r.l === a), least = (s, k, ok) => k === 1 ? out.push({ t: `${who[s]} isn’t void`, ok }) : size(s, `${k} or more cards`, ok), most = (s, k, ok) => size(s, k === 1 ? 'only 1 card' : `at most ${k} cards`, ok);
    if (a === b) { if (a === 0 || a === m) out.push({ t: `${a ? 'West' : 'East'} has every missing card`, ok: r => r.l === a, whole: true }); else if (2 * a === m) out.push({ t: `the missing cards split ${a}-${a}`, ok: r => r.l === a }); else fixed(one || (a > m - a ? 'W' : 'E')); }
    else if (lens.size === 2 && a + b === m) out.push({ t: a ? `the missing cards split ${b}-${a}, either way round` : 'one defender has every missing card', ok: r => lens.has(r.l) });
    else if (a > A && b === B) { const ok = r => r.l >= a; one === 'E' && a > 1 ? most('E', m - a, ok) : least('W', a, ok); } else if (b < B && a === A) { const ok = r => r.l <= b; one === 'W' && m - b > 1 ? most('W', b, ok) : least('E', m - b, ok); }
    else if (a === 1 && b === m - 1 && A === 0 && B === m) out.push({ t: 'neither defender is void', ok: r => r.l >= 1 && r.l < m });
    else if (a > A || b < B) { const [lo, hi] = one === 'E' ? [m - b, m - a] : [a, b]; size(one || 'W', `${lo} to ${hi} cards`, r => r.l >= a && r.l <= b); }
    const hit = f => every.filter(r => f.every(x => x.ok(r))).length; let keep = out.filter(x => hit([x]) < every.length); for (const x of [...keep].reverse()) { const less = keep.filter(y => y !== x); if (less.length && hit(less) === hit(keep)) keep = less; } // say nothing that the rest already implies
    const all = keep.find(x => x.whole); if (all) keep = [all]; if (!keep.length) return null;
    const z = keep.find(x => x.z), parts = ['W', 'E'].map(s => { const c = keep.filter(x => x.s === s).map(x => x.c), k = z && z.z === s ? z.t : ''; if (c.length === 1 && / 1 card$|^1 card$/.test(k)) return `${who[s]} has the ${c[0]} alone`; return c.length || k ? `${who[s]} has ${k}${k && c.length ? ', including ' : ''}${c.length ? 'the ' + and(c) : ''}` : ''; }).filter(Boolean).concat(keep.filter(x => x.t && !x.z).map(x => x.t));
    return { text: parts.length > 1 ? parts.slice(0, -1).join(', ') + (parts[0].includes(', ') ? ', and ' : ' and ') + parts.at(-1) : parts[0], exact: hit(keep) === list.length };
  }

  // What the student did, trick by trick
  function played(G) {
    return G.tricks.map((t, k) => { const o = other(t.h), two = t.h === 'S' ? 'W' : 'E', four = two === 'W' ? 'E' : 'W', out = [two, four].filter(s => !t[s]).map(s => s === 'W' ? 'West' : 'East'), by = t.by;
      return `${k ? 'Then you' : 'You'} led the ${t[t.h]} from ${who(t.h)}${t[o] ? ` and played the ${t[o]} from ${who(o)}` : ''}. ${by === 'N' || by === 'S' ? `The ${t[by]} won` : `${by === 'W' ? 'West' : 'East'} won with the ${t[by]}`}${out.length ? `, and ${out.join(' and ')} showed out` : ''}.`; });
  }
  // When a line wins, in words where the layouts have something in common
  function when(key, p, R) {
    const l = R.filter(r => r[key]); if (!l.length) return 'This line can’t take the tricks you need, however the cards lie.'; if (l.length === R.length) return 'This line wins however the cards lie.';
    const f = facts(l, R), g = !f || !f.exact ? facts(R.filter(r => !r[key]), R) : null; return `This line wins ${pc(p)} of the time${f && f.exact ? `: whenever ${f.text}` : g && g.exact ? `: always, unless ${g.text}` : f ? `. Each time, ${f.text}` : ''}.`;
  }
  // Every card that gave something up, the better one, and what it cost
  function mistakes(G) {
    return G.mistakes.map(m => { const lead = m.part === 'lead'; return { trick: m.trick, cost: m.cost, text: `On trick ${m.trick}, you ${lead ? 'led' : 'played'} the ${m.played} from ${who(m.from)}. Better: ${lead ? 'lead' : 'play'} the ${m.better}${lead ? ` from ${who(m.hand)}` : ''}${lead && m.hand !== m.from ? ', crossing with a side entry first' : ''}.` }; });
  }

  function of(G) {
    if (!G.over || !G.mistake || !G.rows) return null; const R = G.rows.map(r => ({ ...r, e0: 13 - G.start.join('').length - r.l })), kind = r => r.best ? r.yours ? 'both' : 'best' : 'yours', order = { best: 0, yours: 1, both: 2 };
    const won = R.filter(r => r.best || r.yours).sort((a, b) => order[kind(a)] - order[kind(b)] || b.p - a.p), count = k => won.filter(r => r[k]).length, catches = (k, p) => count(k) ? `catches ${count(k)} layout${count(k) === 1 ? '' : 's'} (${pc(p)})` : 'catches none';
    return {
      mistakes: mistakes(G),
      yours: { p: G.yours, steps: played(G), when: when('yours', G.yours, R) },
      best: { p: G.best, steps: Plan.steps(...G.start, G.need, G.ideal, G.led), when: when('best', G.best, R) },
      why: `The best line ${catches('best', G.best)}, while your line ${catches('yours', G.yours)}.`,
      rows: won.map(r => ({ west: r.w, east: r.e, p: r.p, yours: !!r.yours, best: !!r.best, kind: kind(r), met: !!r.met })),
      neither: Math.max(0, sum(R) - sum(won)),
    };
  }
  return { of, mistakes, facts, percent: pc };
})();
