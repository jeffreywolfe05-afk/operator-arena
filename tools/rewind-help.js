// node tools/rewind-help.js <map>   does the first suggested moment help? Every assignment is played badly in three ways; then the player goes
// back to the suggested moment and plays the rest like the model solution. Prints the old and the new score and the moment.
const fs = require('fs'), path = require('path'), vm = require('vm'), map = process.argv[2] || 'portline', only = process.argv[3];
const w = require('../test/load')(map), { start, drive } = require('./rewind-play')(w); vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../engine/rewind.js'), 'utf8'), { filename: 'rewind.js' });
const { PL, Board, Rewind, CONTENT } = w; let n = 0, up = 0, passed = 0, none = 0, sum = 0; const t0 = Date.now();
for (const def of CONTENT.SCN) {
  if (only && def.id !== only) continue; if (!only && Date.now() - t0 > 100000) { console.log('stopped for time'); break; }
  const M = (def.run || []).filter(m => m[1]), half = M.slice(0, Math.floor(M.length / 2)), late = M.map(m => [m[0] + 420, m[1]]);
  for (const [name, moves, o] of [['half the moves', half, {}], ['seven minutes late', late, {}], ['wrong answers, big jump', M.map(m => [m[0], m[1].replace(/(sp|op) (\S+) (-?[\d.]+)/, (q, a, id, v) => { const c = PL.S && PL.S.ctl[id], t = c && PL.S.tags[c.pv]; return a === 'sp' && t ? `sp ${id} ${+(+v + (t.hi - t.lo) * 0.2).toFixed(2)}` : q; })]), { wrong: 1 }]]) {
    const r = start(def); drive(r, moves, o); const G = Board.grade(r); if (G.score >= 90) continue; const m = Rewind.moments(r, G); n++;
    if (!m.length) { none++; console.log(`${def.id} | ${name} | ${G.score} | no moment | ${G.flat.slice(0, 3).map(x => x[0]).join('; ')}`); continue; }
    const s = Rewind.story(r), nx = Rewind.next(s, m[0].t); Rewind.go(m[0].t, { t: 1 }); drive(r, M); const g = Board.grade(r).score; if (g > G.score) up++; if (g >= 65) passed++; sum += g - G.score;
    console.log(`${def.id} | ${name} | ${G.score} -> ${g} | ${m.map(q => Rewind.mmss(q.t) + ' ' + q.text + ' (' + q.p + ': ' + q.what.slice(0, 50) + ')').join(' / ')} | ${nx}`);
  }
}
console.log(`${map}: ${n} bad runs, ${up} better after going back, ${passed} pass, ${none} without a moment, average gain ${(sum / Math.max(1, n - none)).toFixed(0)}`);
