// node tools/rewind-check.js <map> [assignment id ...]   proves that going back is exact, on one plant (without ids: the first and the last two)
// For each assignment: play the model solution to the end, go back to a third and two thirds of the way, play the rest with the same moves,
// and compare every reading, controller, valve, machine and unit value, and the score, with the first run.
const fs = require('fs'), path = require('path'), vm = require('vm'), map = process.argv[2] || 'portline', ids = process.argv.slice(3);
const w = require('../test/load')(map), { start, drive } = require('./rewind-play')(w); vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../engine/rewind.js'), 'utf8'), { filename: 'rewind.js' });
const { PL, Board, Rewind, CONTENT } = w;
const flat = S => { const o = {}, seen = new Set(); const walk = (v, p) => { if (typeof v === 'number') o[p] = v; else if (typeof v === 'boolean' || typeof v === 'string') o[p] = v; else if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); if (ArrayBuffer.isView(v) && v.length === PL.HN) return; for (const k in v) if (!['acc', 'def', 'src', '_b', 'speed', 'paused'].includes(k)) walk(v[k], p + '.' + k); } }; for (const k of ['tags', 'ctl', 'vlv', 'pmp', 'alarms', 'u', 'jobs', 'done', 'stats', 'trips', 'log', 't', 'hi']) walk(S[k], k); return o; };
const hist = S => { const o = {}; for (const t of Object.values(S.tags)) o[t.id] = PL.series(t.h, Math.min(PL.HN - 1, S.hi, Math.floor(S.t))); return o; };
const list = ids.length ? ids.map(i => CONTENT.SCN.find(d => d.id === i)) : [CONTENT.SCN[0], ...CONTENT.SCN.slice(-2)]; let worst = 0, bad = 0;
for (const def of list) {
  const moves = (def.run || []).filter(m => m[1]), r = start(def); const t0 = performance.now(); drive(r, moves); const ms = performance.now() - t0, G = Board.grade(r).score, A = flat(PL.S), H = hist(PL.S), T = PL.S.t, n = Rewind.list.length;
  for (const f of [1 / 3, 2 / 3]) {
    const c = Rewind.go(T * f, { t: 0 }); drive(r, moves); const g = Board.grade(r).score, B = flat(PL.S); let big = 0, where = '', words = 0;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const a = A[k], b = B[k]; if (a === b) continue; if (typeof a === 'number' && typeof b === 'number') { const d = Math.abs(a - b) / Math.max(1e-9, Math.abs(a), Math.abs(b)); if (d > big) { big = d; where = k; } } else { words++; where = where || k; } }
    let noise = 0; const H2 = hist(PL.S); for (const k in H) H[k].forEach((v, i) => { if (v === v && H2[k][i] === H2[k][i]) noise = Math.max(noise, Math.abs(v - H2[k][i])); });
    worst = Math.max(worst, big); const ok = !big && !words && g === G && PL.S.t === T; if (!ok) bad++;
    console.log(`${map} ${def.id}: back from ${Rewind.mmss(T)} to ${Rewind.mmss(c.t)}, score ${G} then ${g}, largest difference ${big ? big.toExponential(1) + ' at ' + where : 0}${words ? `, ${words} other (${where})` : ''}, trend ${noise}, ${ok ? 'same' : 'DIFFERENT'}`);
  }
  console.log(`   ${Object.keys(A).length} values compared, ${n} checkpoints, first run ${Math.round(ms)} ms`);
}
console.log(`${map}: ${bad ? bad + ' differ' : 'all the same'}, largest difference ${worst}`); process.exitCode = bad ? 1 : 0;
