// Plays one assignment and shows the score and the extremes of its readings. To compare a wrong move with the model solution:
//   node test/try.js <map> <id>                                    the model solution
//   node test/try.js <map> <id> -FIC-101 "300: sp TIC-2 80"        without every move on FIC-101, with one move added
//   node test/try.js <map> <id> only "300: sp TIC-2 80"            nothing but this move
//   TAGS=TI-1,PI-2 adds readings, EVERY=120 prints them as a table, LATE=45 delays the model moves
const [map, id, ...rest] = process.argv.slice(2), w = require('./load')(map), play = require('./play'), { PL } = w;
const def = w.CONTENT.SCN.find(d => d.id === id); if (!def) { console.log(w.CONTENT.SCN.map(d => d.id).join(' ')); process.exit(1); }
const drop = rest.filter(a => /^-[A-Z]/.test(a)).map(a => a.slice(1)), add = rest.filter(a => /^\d+:/.test(a)).map(a => { const i = a.indexOf(':'); return [+a.slice(0, i), a.slice(i + 1)]; });
const late = +process.env.LATE || 0, every = +process.env.EVERY || 0;
const model = rest.includes('only') ? [] : (def.run || []).filter(m => m[1]).map(([t, c]) => [t + late, c.split(';').filter(x => x.trim() && !drop.includes(x.trim().split(/\s+/)[1])).join(';')]).filter(m => m[1]);
const tags = [...new Set([...def.obj.flatMap(o => [...String(o.f).matchAll(/g\('([\w-]+)'\)/g)].map(m => m[1])), ...(process.env.TAGS || '').split(',').filter(Boolean)])], ext = {};
PL.on('sec', () => {
  const S = PL.S; if (S.settling) return;
  for (const t of tags) { const v = S.tags[t] ? S.tags[t].v : NaN, e = ext[t] ||= { lo: [Infinity], hi: [-Infinity] }; if (v < e.lo[0]) e.lo = [v, S.t | 0]; if (v > e.hi[0]) e.hi = [v, S.t | 0]; e.end = v; }
  if (every && Math.round(S.t) % every === 0) console.log(String(Math.round(S.t)).padStart(6), tags.map(t => `${t} ${S.tags[t] ? S.tags[t].v.toFixed(2) : '?'}`).join('  '));
});
const g = play(w, def, model.concat(add).sort((a, b) => a[0] - b[0]));
console.log(`${map} ${id}: ${g.score}  ${g.cats.map(c => `${c.n} ${c.v}/${c.m}`).join(', ')}`);
for (const [t, e] of Object.entries(ext)) console.log(`  ${t}: ${e.lo[0].toFixed(2)} at ${e.lo[1]} s, ${e.hi[0].toFixed(2)} at ${e.hi[1]} s, ends ${e.end.toFixed(2)}`);
for (const f of g.flat.slice(0, 5)) console.log(`  -${f[1]} ${f[0]}`);
