/* Ripple Map: reads a recording (data-<map>.js). No page in here, so the recorder and the tests use the same rules as the screen.
   al: [start, key, words, priority, unit, 1 if a running machine or unit tripped, end or null, tag]   mv: per unit { a: first reading to move, iv: [[from, to or null], ...] } */
(function (root) {
  const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', IX = {}; for (let i = 0; i < 64; i++) IX[AZ[i]] = i;
  const NOW = 1; // seconds: what happens within the first one is the fault itself
  const dec = (s, t) => { const o = []; for (let i = 0; i < s.length; i += 2) o.push(t[2] + (IX[s[i]] * 64 + IX[s[i + 1]]) / 4095 * (t[3] - t[2])); return o; };
  const at = (ts, v, t) => { let i = 1; while (i < ts.length - 1 && ts[i] < t) i++; const k = Math.max(0, Math.min(1, (t - ts[i - 1]) / (ts[i] - ts[i - 1]))); return v[i - 1] + (v[i] - v[i - 1]) * k; };
  // 0 calm, 1 a reading has moved, 2 an alarm is standing, 3 something tripped (a trip stays until somebody resets it)
  function state(f, u, t) {
    let s = 0; const m = f.mv[u]; if (m && m.iv.some(([a, b]) => a <= t && (b == null || b > t))) s = 1;
    for (const a of f.al) if (a[4] === u && a[0] <= t) { if (a[5]) return 3; if (a[6] == null || a[6] > t) s = 2; }
    return s;
  }
  const hit = (f, u) => { const m = f.mv[u], a = f.al.find(x => x[4] === u); return Math.min(m ? m.iv[0][0] : Infinity, a ? a[0] : Infinity); };
  function sum(d, f) {
    if (f.s) return f.s;
    const hits = d.units.map(u => [u.id, hit(f, u.id)]).filter(x => x[1] < Infinity).sort((a, b) => a[1] - b[1] || (b[0] === f.u) - (a[0] === f.u));
    const first = f.al.filter(a => a[5] && a[0] <= NOW), later = f.al.filter(a => a[5] && a[0] > NOW), own = first.length === 1 ? first[0] : null; // one trip at the start is the fault itself, more than one is already the spread
    const trip = first.length > 1 ? 0 : later.length ? later[0][0] : null, al = f.al.find(a => a !== own), worst = {}; let score = 0;
    for (const [u] of hits) { const L = f.al.filter(a => a[4] === u), w = L.some(a => a[5]) ? 3 : L.length ? 2 : 1; worst[u] = w; score += w === 3 && L.every(a => !a[5] || a === own) ? 2 : w; }
    const others = hits.filter(h => h[0] !== f.u), spare = !Object.keys(f.mv).length && f.log.some(l => / auto-started /.test(l[1]));
    const kind = f.quiet || (Object.keys(f.mv).length || f.al.some(a => a !== own) ? 'live' : spare ? 'spare' : 'alone');
    return f.s = { hits, own, trip, tripA: trip == null ? null : trip === 0 ? first.find(a => a[4] !== f.u) || first[1] : later[0], alarm: al ? al[0] : null, alarmA: al || null, worst, score, others, reach: hits.length, kind };
  }
  const soon = s => (s.trip == null ? 1e6 : s.trip) + (s.alarm == null ? 1e5 : s.alarm) / 1e4;
  const ORDER = {
    hurt: (a, b) => b.score - a.score || soon(a) - soon(b),
    soon: (a, b) => (a.trip == null) - (b.trip == null) || (a.trip ?? 0) - (b.trip ?? 0) || (a.alarm == null) - (b.alarm == null) || (a.alarm ?? 0) - (b.alarm ?? 0) || b.reach - a.reach,
    wide: (a, b) => b.reach - a.reach || b.score - a.score || soon(a) - soon(b)
  };
  const sorted = (d, by) => d.faults.slice().sort((a, b) => ORDER[by](sum(d, a), sum(d, b)) || d.faults.indexOf(a) - d.faults.indexOf(b));
  root.RIPLOGIC = { NOW, dec, at, state, hit, sum, sorted };
})(typeof window === 'undefined' ? globalThis : window);
