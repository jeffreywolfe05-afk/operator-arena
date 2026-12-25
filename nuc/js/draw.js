/* Cape Harrow Nuclear: the seven unit drawings (lists for ../engine/schem.js, positions refined by ../engine/layout.js). */
(() => {
  const D = {};
  const grid = u => { const k = u.kpis || []; return k.map((t, i) => ['v', 40 + (i % 3) * 200, 80 + (i / 3 | 0) * 90, t]); }; // placeholder until the real drawings are in
  for (const u of PL.UNITS) Object.assign(u, { g: grid(u) }, D[u.id] || {});
})();
