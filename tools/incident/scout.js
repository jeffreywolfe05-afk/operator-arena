/* For whoever writes the next case.
   node scout.js <map>                     every fault, when its alarms come, nobody at the board
   node scout.js <map> <fault> [seconds]   one fault: the alarms in full and every reading, start -> value at the last alarm that counts (lowest..highest) */
const L = require('./load'), [,, m, id, T = 2400] = process.argv, PL = L(m).PL;
const run = (f, end) => { L.reseed(); PL.reset({}); const S = PL.S; S.speed = 1; while (S.t < 120) PL.advance(1); f.apply(S); const al = [], seen = new Set(), v0 = {}, lo = {}, hi = {}, t5 = {};
  for (const t of Object.values(S.tags)) v0[t.id] = lo[t.id] = hi[t.id] = t.v;
  while (S.t < 120 + end) { PL.advance(1); for (const a of Object.values(S.alarms)) if (!seen.has(a.key)) { seen.add(a.key); al.push([Math.round(a.t - 120), a.key, a.desc, a.prio]); }
    for (const t of Object.values(S.tags)) { lo[t.id] = Math.min(lo[t.id], t.v); hi[t.id] = Math.max(hi[t.id], t.v); if (t5[t.id] == null && Math.abs(t.v - v0[t.id]) > .05 * (t.hi - t.lo)) t5[t.id] = Math.round(S.t - 120); } }
  return { S, al, v0, lo, hi, t5 }; };
const F = Object.values(PL.U).flatMap(u => u.faults || []);
if (!id) for (const f of F) console.log(`${f.id}: ${f.label}\n   ${run(f, +T).al.slice(0, 14).map(a => a[0] + ' ' + a[1]).join(', ') || 'no alarm'}`);
else { const f = F.find(f => f.id === id), r = run(f, +T); console.log(f.label, String(f.apply).slice(0, 400)); for (const a of r.al) console.log('  alarm', a.join(' | '));
  for (const t of Object.values(r.S.tags)) console.log(`  ${r.t5[t.id] == null ? '   -' : String(r.t5[t.id]).padStart(4)} ${t.id} ${t.desc} [${t.lo}..${t.hi} ${t.eu}] ${JSON.stringify(t.alm || {})} ${r.v0[t.id].toFixed(t.dec)} -> ${t.v.toFixed(t.dec)} (${r.lo[t.id].toFixed(t.dec)}..${r.hi[t.id].toFixed(t.dec)})`); }
