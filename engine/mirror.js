/* Second screen, part 1: the link between two windows of the same plant (part 2, the buttons, bars and pins, is engine/screens.js).
   The first window runs the plant. A second window (?screen=1, opened from the first) shows any page of it: here PL is a thin layer
   over the first window's PL, so both read the same tags and alarms, and a setpoint moved in either one lands in the same plant.
   Loaded right after js/units.js, before anything that keeps a hold of PL. */
window.Mirror = (() => {
  const own = window.PL, KEY = window.MAPKEY || 'arena-lng', Q = new URLSearchParams(location.search), now = () => Date.now();
  // ---------- first window: one clock, whichever window is in sight drives it ----------
  // Browsers stop the drawing loop of a covered or minimised window. Then a second window that is in sight keeps the plant running.
  let driver = 'main', beat = 0;
  const run = own.advance;
  function drive(who, dt) { if (who !== driver && now() - beat < 700) return; driver = who; beat = now(); run(dt); }
  const wins = []; // second windows: { w, id, title }
  const live = () => { for (let i = wins.length - 1; i >= 0; i--) { let gone = true; try { gone = wins[i].w.closed; } catch {} if (gone) wins.splice(i, 1); } return wins; };
  let n = 1;
  const M = { on: false, linked: true, key: KEY, drive, live, join(w) { const f = live().find(x => x.w === w); if (f) { f.ok = true; return f.id; } const id = ++n; wins.push({ w, id, ok: true, title: '' }); return id; }, expect(w) { wins.push({ w, id: ++n, ok: false, title: '' }); return wins[wins.length - 1]; } };
  own.advance = dt => drive('main', dt);

  // ---------- second window ----------
  if (!Q.has('screen')) return M;
  let H = null;
  const runs = w => { try { return !!(w && !w.closed && w.PL && w.PL.S && w.Mirror && !w.Mirror.on && w.MAPKEY === window.MAPKEY); } catch { return false; } };
  const host = () => { if (runs(H)) return H; try { let o = window.opener; if (o && !o.closed && o.Mirror && o.Mirror.on) o = o.Mirror.host(); return runs(o) ? o : null; } catch { return null; } };
  H = host(); if (!H) { M.alone = true; return M; } // opened by itself, or restored by the browser: an ordinary page
  let src = H.PL, me = H.Mirror.join(window);
  const L = {}, still = { reset() {}, settle() {}, on() {}, emit() {}, advance(dt) { if (M.linked) try { H.Mirror.drive('s' + me, dt); } catch {} } };
  for (const k of Object.keys(own)) if (!(k in still) && !['MAP', 'UNITS', 'U'].includes(k)) Object.defineProperty(L, k, { get: () => src[k], set() {}, enumerable: true });
  Object.assign(L, still, { MAP: own.MAP, UNITS: own.UNITS, U: own.U });
  window.PL = L; M.on = true; M.id = () => me; M.host = () => H; M.why = '';
  // the first window can reload, move to another page or close: look for it twice a second
  setInterval(() => {
    const h = host(); let why = '';
    if (h) { if (h.PL !== src) { H = h; src = h.PL; me = h.Mirror.join(window); M.back = true; } } else { let c = true; try { c = H.closed; } catch {} why = c ? 'closed' : 'away'; }
    M.linked = !why; M.why = why;
  }, 500);
  // what this window starts with; its own unit, view and chart layout stay in this window
  const put = (k, v) => { try { sessionStorage.setItem(KEY + '.' + k, JSON.stringify(v)); } catch {} };
  if (!Q.has('kept')) { for (const k of ['unit', 'view', 'trends', 'dock']) try { sessionStorage.removeItem(KEY + '.' + k); } catch {} if (Q.has('unit')) put('unit', Q.get('unit')); put('view', Q.get('view') || 'sch'); if (Q.has('chart')) { try { const t = JSON.parse(localStorage.getItem(KEY + '.trends')) || {}; const ids = Q.get('chart').split(',').filter(id => src.S.tags[id]); if (ids.length) put('trends', Object.assign({}, t, { charts: [ids], stars: t.stars || ids, lanes: null })); } catch {} } history.replaceState(null, '', location.pathname + '?screen=1&kept=1' + location.hash); }
  return M;
})();
