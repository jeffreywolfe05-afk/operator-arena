/* Records one case: node record.js <case id> <out.json>. Used by build.js, one process for each case.
   The plant settles for 120 s, the fault goes in, nobody acts. Recording starts 300 s before the fault and stops at the event that ends the case. */
const fs = require('fs'), L = require('./load'), [,, id, out] = process.argv, c = require('./written').find(c => c.id === id), PL = L(c.m).PL;
L.reseed(); PL.reset({}); const S = PL.S; S.speed = 1; while (S.t < 120) PL.advance(1);
const f = Object.values(PL.U).flatMap(u => u.faults || []).find(f => f.id === c.f); if (!f) throw Error(`no fault ${c.f} on ${c.m}`);
f.apply(S); const al = [], seen = new Set(); let end = 0;
while (!end && S.t < 120 + 3600) { PL.advance(1); for (const a of Object.values(S.alarms)) if (!seen.has(a.key)) { seen.add(a.key); al.push([Math.max(0, Math.round(a.t - 120)), a.desc, a.prio]); if (c.end.test(a.desc)) end = Math.max(1, Math.round(a.t - 120)); } }
if (!end) throw Error(`${id}: ${c.end} never came. Alarms: ${al.map(a => a[0] + ' ' + a[1]).join('; ')}`);
while (S.t < 120 + end) PL.advance(1);
al.sort((a, b) => a[0] - b[0]); const cut = al.filter(a => a[0] <= end), i = cut.findIndex(a => c.end.test(a[1])); cut.push(cut.splice(i, 1)[0]); // the event itself closes the list
const pre = 300, n = pre + Math.round(S.t - 120), st = Math.max(2, Math.round(n / 170)), tg = {}, all = {};
for (const t of Object.values(S.tags)) { const s = PL.series(t.h, n), full = Array.from(s).slice(0, pre + end); const least = t.lo >= 0 ? 0 : -Infinity; full.forEach((x, i) => { if (x < least) full[i] = least; }); /* noise round zero is not a backward flow */ const dec = t.hi - t.lo > 5000 ? 0 : t.dec;
  all[t.id] = { v: full.map(x => +x.toFixed(dec + 1)), alm: t.alm || {}, d: t.dec };
  if (c.tags[t.id]) { const v = []; for (let k = 0; k < pre + end; k += st) v.push(+full[k].toFixed(dec)); tg[t.id] = { u: t.eu, d: t.dec, sp: t.hi - t.lo, alm: t.alm || {}, v }; } }
for (const k in c.tags) if (!tg[k]) throw Error(`${id}: no reading ${k} on ${c.m}`);
const plays = window.CONTENT.SCN.map(d => [d.id, d.title]);
fs.writeFileSync(out, JSON.stringify({ t0: -pre, st, end, al: cut, tg, all, plays, fault: f.label, cause: String(f.apply).slice(0, 300) }));
process.exit(0);
