/* Operator Arena: "Watch it happen in 3D". #watch/<case> plays an accident as a short film in the plant's own 3D scene.
   A second copy of the simulator runs in a hidden frame with the fault put in, so the plant and a shift that is open are never touched:
   its readings are lent to the 3D scene only while a picture is drawn. A quick first run finds out when each event happens; the film is
   timed from that, and a caption shows only once the run on screen has reported its event. Content: engine/watch-shots.js. */
window.Watch = (() => {
  const HERE = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '../engine/', KEY = String(window.MAPKEY || '').replace('arena-', '');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = k => k * k * k * (k * (k * 6 - 15) + 10), ease = k => k * k * (3 - 2 * k), TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), wait = ms => new Promise(r => setTimeout(r, ms));
  const BASE = 120, PRE = 60, KEEP = 60; // seconds the plant runs before the fault, seconds of that shown, seconds between saved pictures of the plant
  let el = null, C = null, id = null, run = 0, sim = null, film = null, held = null, sound = false;
  const $ = q => el.querySelector(q);
  const need = (tag, a) => new Promise((ok, no) => { const n = document.createElement(tag); Object.assign(n, a); n.onload = ok; n.onerror = no; document.head.append(n); });
  let files = null; const load = () => files = files || Promise.all([need('link', { rel: 'stylesheet', href: HERE + 'watch.css' }), need('script', { src: HERE + 'watch-shots.js' })]).catch(e => { files = null; throw e; });
  const go = h => { if (location.hash === '#' + h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; };

  // ---------- the second plant ----------
  async function plant(c) {
    const f = document.createElement('iframe'), src = [...document.scripts].map(s => s.src).filter(s => /\/(core|phys|units|plant)\.js(\?|$)/.test(s)); f.className = 'w-sim'; f.title = 'Simulator of the film'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; el.append(f);
    const d = f.contentDocument, up = new Promise((ok, no) => { f.onload = ok; setTimeout(no, 30000, new Error('The simulator did not load')); });
    d.open(); d.write(`<!doctype html><base href="${esc(location.href.split('#')[0])}"><script>window.MAPKEY=${JSON.stringify(window.MAPKEY || '')};window.seed=20011;Math.random=()=>(seed=seed*16807%2147483647)/2147483647</` + 'script>' + src.map(s => `<script src="${esc(s)}"></` + 'script>').join('')); d.close(); await up;
    const w = f.contentWindow, PL = w.PL; if (!PL || !PL.reset) throw Error('No simulator');
    await wait(0); PL.reset({}); const S = PL.S; S.speed = 1; S.paused = false; for (let i = 0; i < BASE - PRE; i++) PL.advance(1);
    const fault = (PL.U ? PL.U[c.fault[0]].faults : PL.UNITS.find(u => u.id === c.fault[0]).faults).find(x => x.id === c.fault[1]);
    // the whole state as a list of objects and what they held: putting it back keeps every object the plant's code points at
    const save = () => { const out = [], seen = new Set(), todo = [S]; while (todo.length) { const o = todo.pop(); if (!o || typeof o !== 'object' || seen.has(o)) continue; seen.add(o); const k = Object.prototype.toString.call(o); if (ArrayBuffer.isView(o)) { if (o.length < 900) out.push([o, o.slice(), 'v']); continue; } if (k === '[object Map]') { const a = [...o]; out.push([o, a, 'm']); a.forEach(x => todo.push(x[1])); continue; } if (k === '[object Set]') { out.push([o, [...o], 's']); continue; } if (Array.isArray(o)) { out.push([o, o.slice(), 'a']); o.forEach(x => todo.push(x)); continue; } if (k !== '[object Object]') continue; const q = Object.assign({}, o); out.push([o, q, 'o']); for (const n in q) todo.push(q[n]); } return { seed: w.seed, out }; };
    const load = p => { w.seed = p.seed; for (const [o, q, k] of p.out) { if (k === 'v') o.set(q); else if (k === 'm') { o.clear(); q.forEach(x => o.set(x[0], x[1])); } else if (k === 's') { o.clear(); q.forEach(x => o.add(x)); } else if (k === 'a') { o.length = 0; for (const x of q) o.push(x); } else { for (const n in o) if (!(n in q)) delete o[n]; for (const n in q) o[n] = q[n]; } } };
    const P = { PL, S, T: -PRE, hit: new Map(), alarm: null, saves: [], step() {
      if (P.T === 0) fault.apply(S); PL.advance(1); P.T++;
      for (const k in S.alarms) { const a = S.alarms[k]; if (a.active) for (let i = 0; i < c.scenes.length; i++) { const on = c.scenes[i].on, r = on === 'trip' ? c.trip : on; if (!P.hit.has(i) && r.test && r.test(a.desc)) { P.hit.set(i, P.T); P.alarm = a; } } }
      for (let i = 0; i < c.scenes.length; i++) { const on = c.scenes[i].on; if (P.hit.has(i)) continue; if (on === 'fault') { if (P.T >= 1) P.hit.set(i, 0); } else if (Array.isArray(on) && P.T > 0 && (on[3] !== 'trip' || P.trip())) { const v = S.tags[on[0]].v; if (on[1] === '<' ? v < on[2] : v > on[2]) P.hit.set(i, P.T); } }
    }, trip: () => P.hit.has(c.scenes.findIndex(s => s.on === 'trip')), keep() { P.saves.push({ T: P.T, s: save() }); }, seek(T) { let b = P.saves[0]; for (const s of P.saves) if (s.T <= T) b = s; if (P.T > T || b.T > P.T) { load(b.s); P.T = b.T; for (const [i, t] of P.hit) if (t > b.T || (t === 0 && b.T < 1)) P.hit.delete(i); } while (P.T < T) P.step(); }, off: () => f.remove() };
    P.keep(); return P;
  }
  // the first run, in slices so that the page stays alive: when does each event happen, and which ones never do
  async function scout(P, c, my) { let tripAt = null; const at = {}; for (;;) { const t0 = performance.now(); while (performance.now() - t0 < 14) { P.step(); if (P.T % KEEP === 0) P.keep(); for (const [i, t] of P.hit) at[i] = t; if (tripAt == null && P.trip()) tripAt = P.T; const all = P.hit.size === c.scenes.length, last = Math.max(0, ...P.hit.values()); if (all ? P.T >= last + 60 : tripAt != null ? P.T >= tripAt + 600 : P.T >= 3600) return at; } await wait(0); if (my !== run) return at; } }

  // ---------- where the camera can stand and fly: the plot as a grid of heights ----------
  let grid = null; function ground() {
    if (grid) return grid; const h = Scene3D.heights(), nx = Math.ceil(h.B.w / 2), nz = Math.ceil(h.B.d / 2), a = new Float32Array(nx * nz);
    for (let j = 0; j < h.h; j++) for (let i = 0; i < h.w; i++) { const v = h.d[(j * h.w + i) * 4], k = Math.min(nz - 1, j * nz / h.h | 0) * nx + Math.min(nx - 1, i * nx / h.w | 0), y = v > 253 ? 160 : v / 255 * h.max; if (y > a[k]) a[k] = y; }
    const at = (x, z) => { const i = (x - h.B.x) / 2 | 0, j = (z - h.B.z) / 2 | 0; return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : a[j * nx + i]; }; return grid = { at, around: (x, z, r) => { let m = 0; for (let u = -r; u <= r; u += 2) for (let v = -r; v <= r; v += 2) m = Math.max(m, at(x + u, z + v)); return m; }, B: h.B };
  }
  // the free part of the screen, in pixels: captions, readings and buttons lie outside it
  function room(end) {
    const W = el.clientWidth, H = el.clientHeight, t = $('.w-top').getBoundingClientRect().bottom, p = (end ? $('.w-end') : $('.w-panel')).getBoundingClientRect(), side = p.width < W * .7; const r = side ? { x: p.right, y: t, w: W - p.right, h: H - t } : { x: 0, y: t, w: W, h: Math.max(120, p.top - t) };
    return { W, H, ox: r.x + r.w / 2 - W / 2, oy: r.y + r.h / 2 - H / 2, kw: r.w / W, kh: r.h / H, r };
  }
  const v3 = [0, 0, 0]; // scratch: camera position
  const stand = (L, yaw, pit, D) => { const c = Math.cos(pit) * D; v3[0] = L[0] + c * Math.sin(yaw); v3[1] = L[1] + Math.sin(pit) * D; v3[2] = L[2] + c * Math.cos(yaw); return v3; };
  // one shot: every direction is tried, and the best one sees most of the machine, stands clear of everything and has the sun behind it
  function frame(b, m, o, prev) {
    const G = ground(), cam = Scene3D._t.cam, tv = Math.tan(cam.fov * Math.PI / 360), kx = tv * m.W / m.H * m.kw * .8, kt = tv * m.kh * .66, kb = tv * m.kh * .84, L = [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2], hx = (b.max.x - b.min.x) / 2, hy = (b.max.y - b.min.y) / 2, hz = (b.max.z - b.min.z) / 2;
    const pts = []; for (const y of [-.75, -.2, .45, .95]) for (const x of [-.8, 0, .8]) for (const z of [-.8, 0, .8]) if (x || z || y > .9) pts.push([L[0] + x * hx, L[1] + y * hy, L[2] + z * hz]);
    for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) pts.push([L[0] + x * (hx + 3), L[1] - hy * .3, L[2] + z * (hz + 3)]);
    let best = null; const yaws = o.yaw != null ? [o.yaw] : Array.from({ length: 36 }, (_, i) => i * TAU / 36), pits = o.pitch != null ? [o.pitch] : [.2, .3, .4, .52, .66, .8];
    for (const yaw of yaws) for (const pit of pits) {
      const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pit), cp = Math.cos(pit); let D = 0; for (let i = 0; i < 8; i++) { const x = i & 1 ? hx : -hx, y = i & 2 ? hy : -hy, z = i & 4 ? hz : -hz, X = Math.abs(x * cy - z * sy), Y = -sp * sy * x + cp * y - sp * cy * z, F = sy * cp * x + sp * y + cy * cp * z; D = Math.max(D, X / kx + F, (Y > 0 ? Y / kt : -Y / kb) + F); }
      D = Math.max(o.min || 46, D / (o.zoom || 1)); const p = stand(L, yaw, pit, D), px = p[0], py = p[1], pz = p[2]; if (py < G.around(px, pz, 6) + 5) continue; if (Math.max(Math.abs(px - G.B.x - G.B.w / 2) - G.B.w / 2, Math.abs(pz - G.B.z - G.B.d / 2) - G.B.d / 2) > (G.B.w < 600 || py > 70 ? 300 : 40)) continue;
      let see = 0; for (const q of pts) { const dx = px - q[0], dy = py - q[1], dz = pz - q[2], len = Math.hypot(dx, dy, dz), n = Math.ceil(len / 1.6); let ok = 1; for (let i = 1; i < n; i++) { const k = i / n, x = q[0] + dx * k, z = q[2] + dz * k; if (Math.abs(x - L[0]) < hx + 1.5 && Math.abs(z - L[2]) < hz + 1.5) continue; if (q[1] < G.at(q[0], q[2]) && i < 3) continue; if (G.at(x, z) > q[1] + dy * k + .4) { ok = 0; break; } } see += ok; }
      let s = see / pts.length * 2.2 + .32 * Math.cos(yaw + .75) - Math.abs(pit - .36) * .9; if (prev) { const d = Math.abs(wrap(yaw - prev.yaw)); s -= prev.same ? (d < .5 ? .5 : 0) + d * .06 : d * .09; } if (!best || s > best.s) best = { s, see: see / pts.length, L, yaw, pit, D };
    }
    if (!best) best = { s: -9, see: 0, L, yaw: o.yaw ?? (prev ? prev.yaw : -.6), pit: o.pitch ?? .8, D: o.end ? 120 : 330 };
    return Object.assign(best, { ox: m.ox, oy: m.oy, top: [L[0], b.max.y, L[2]], turn: still ? 0 : (prev && prev.same ? -1 : 1) * .012 });
  }
  // the pose of scene i at film time t: a very slow turn and a slow step closer, so that the picture is never dead
  const A = {}, Bp = {}, M = { L: [0, 0, 0] };
  const pose = (s, t, o) => { const q = s.shot, k = clamp((t - s.a) / Math.max(1, s.d - s.a), 0, 1.4); o.yaw = q.yaw + q.turn * (t - s.a); o.pit = q.pit; o.D = q.D * (1 - (still ? 0 : .07) * k); o.L = q.L; o.ox = q.ox; o.oy = q.oy; return o; };
  function place(F, t) { // -> M: where to look, direction, distance and offset at film time t
    const i = sceneAt(F, t), s = F.sc[i], b = pose(s, t, Bp); if (!i || t >= s.b || still) { M.L[0] = b.L[0]; M.L[1] = b.L[1]; M.L[2] = b.L[2]; M.yaw = b.yaw; M.pit = b.pit; M.D = b.D; M.ox = b.ox; M.oy = b.oy; M.lift = 0; return i; }
    const a = pose(F.sc[i - 1], t, A), x = (t - s.a) / (s.b - s.a), k = smooth(x), w = Math.sin(Math.PI * k); for (let j = 0; j < 3; j++) M.L[j] = a.L[j] + (b.L[j] - a.L[j]) * k; M.yaw = a.yaw + wrap(b.yaw - a.yaw) * k; M.pit = a.pit + (b.pit - a.pit) * k; M.D = (a.D + (b.D - a.D) * k) * (1 + s.wide * w); M.ox = a.ox + (b.ox - a.ox) * k; M.oy = a.oy + (b.oy - a.oy) * k; M.lift = s.lift * Math.pow(w, .7); return i;
  }
  const sceneAt = (F, t) => { let i = F.sc.length - 1; while (i > 0 && t < F.sc[i].a) i--; return i; };
  function plan(F) { // choose every shot for this screen, then a flight between them that clears everything on the way
    const m = room(), G = ground(); el.classList.add('w-meas'); const me = room(true); el.classList.remove('w-meas'); let prev = null;
    F.sc.forEach((s, i) => { const b = Scene3D.boxOf(s.look), last = F.sc[i - 1], same = !!last && String(last.look) === String(s.look); if (s.end) { const q = last.shot; s.shot = Object.assign({}, frame(b, me, { yaw: q.yaw, pitch: q.pit }, prev), { turn: 0 }); if (s.shot.s < -5) s.shot = Object.assign({}, q, { D: q.D * 1.25, ox: me.ox, oy: me.oy, turn: 0 }); } else s.shot = frame(b, m, i ? s : { pitch: .34, zoom: m.W < m.H ? 1.25 : 1 }, prev && { yaw: prev.yaw, same }); prev = s.shot; });
    F.sc.forEach((s, i) => { s.lift = s.wide = 0; if (!i || still) return; let best = null; for (const wide of [0, .25, .6, 1.1]) { s.wide = wide; let l = 0; for (let k = 1; k < 40; k++) { const t = s.a + (s.b - s.a) * k / 40; place(F, t); const p = stand(M.L, M.yaw, M.pit, M.D), w = Math.pow(Math.sin(Math.PI * smooth(k / 40)), .7); l = Math.max(l, (G.around(p[0], p[2], 4) + 5 - p[1]) / Math.max(.05, w)); } const cost = l + wide * 26; if (!best || cost < best.cost) best = { cost, l, wide }; } s.lift = Math.min(best.l, 150); s.wide = best.wide; });
  }

  // ---------- the film's timetable ----------
  function table(c, at) {
    const list = c.scenes.map((s, i) => ({ s, i, T: at[i] })).filter(x => x.T != null).sort((a, b) => a.T - b.T || a.i - b.i), all = [...new Set(list.flatMap(x => x.s.look))].filter(k => PL.S.eq[k] && k !== 'FLARE'), sc = []; let t = still ? 4 : 4.6;
    const words = list.map(x => clamp(2.6 + x.s.cap.length * .045, 4.6, 7.4)), fly = still ? .8 : 2.7, sum = t + words.reduce((a, b) => a + b, 0) + fly * list.length, cut = sum > 68 ? (68 - t - fly * list.length) / words.reduce((a, b) => a + b, 0) : 1;
    sc.push({ look: c.open || all, read: list[0].s.read, a: 0, b: 0, c: 0, d: t, T0: -PRE + 1, T1: -PRE + 1, T2: -12, cap: '', tag: [] });
    list.forEach((x, k) => { const p = sc[sc.length - 1], nx = list[k + 1], lead = Math.min(12, (x.T - (k ? list[k - 1].T : -12)) * .4), tail = nx ? clamp((nx.T - x.T) * .4, 1, 45) : 50, a = p.d, b = a + fly, d = b + words[k] * cut; sc.push(Object.assign({}, x.s, { ev: x.i, T: x.T, a, b, c: b + .7, d, T0: Math.min(p.T2, x.T - lead), T1: Math.max(p.T2, x.T - lead), T2: x.T + tail, tag: x.s.tag || x.s.look })); });
    const p = sc[sc.length - 1]; sc.push({ end: 1, look: p.look, read: p.read, a: p.d, b: p.d + 1.4, c: p.d + 1.4, d: p.d + 1.5, T0: p.T2, T1: p.T2, T2: p.T2, cap: '', tag: [] });
    return { c, sc, len: p.d + 1.5, cut: p.d, t: 0, play: true, i: -1, ended: false, tripped: list.some(x => x.s.on === 'trip'), rate: 0 };
  }
  const simAt = (F, t) => { const s = F.sc[sceneAt(F, t)], p = F.sc[sceneAt(F, t) - 1], from = p ? p.T2 : s.T0; return t < s.b ? from + (s.T1 - from) * ease((t - s.a) / (s.b - s.a)) : t < s.c ? s.T1 + ((s.T ?? s.T1) + .5 - s.T1) * (t - s.b) / (s.c - s.b) : (s.T ?? s.T1) + (s.T2 - (s.T ?? s.T1)) * (t - s.c) / Math.max(.1, s.d - s.c); };

  // ---------- one frame ----------
  const real = {}; let NV = null, sweep = 0;
  const D3 = {
    size() { if (film) { plan(film); offset(Scene3D._t.cam); } },
    tick(cam, dt) {
      const F = film; real.S = PL.S; real.get = PL.get; PL.S = sim.S; PL.get = sim.PL.get;
      if (F.play && !F.ended) { const t = Math.min(F.t + dt, F.len), T = Math.floor(simAt(F, t)); const t0 = performance.now(); while (sim.T < T && performance.now() - t0 < 14) sim.step(); if (sim.T >= T) F.t = t; if (F.t >= F.len - .01) finish(); }
      place(F, F.t); const p = stand(M.L, M.yaw, M.pit, M.D); cam.position.set(p[0], p[1] + M.lift, p[2]); cam.lookAt(M.L[0], M.L[1], M.L[2]); offset(cam); show(cam);
    },
    done() { PL.S = real.S; PL.get = real.get; },
  };
  let off = ''; function offset(cam) { const W = el.clientWidth, H = el.clientHeight, x = Math.round(M.ox || 0), y = Math.round(M.oy || 0), n = Math.max(2, (M.D || 60) * .1); if (cam.view && cam.view.enabled && cam.view.fullWidth === W && cam.view.fullHeight === H && cam.view.offsetX === -x && cam.view.offsetY === -y && Math.abs(n - cam.near) < n * .1) return; cam.near = n; cam.setViewOffset(W, H, -x, -y, W, H); }

  // ---------- captions, readings, names ----------
  const text = (n, s) => { if (n._t !== s) n.textContent = n._t = s; }, cls = (n, c, on) => { if (n['_' + c] !== on) { n['_' + c] = on; n.classList.toggle(c, on); } };
  const span = s => { s = Math.max(0, Math.floor(s)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };
  function show(cam) {
    const F = film, i = sceneAt(F, F.t), s = F.sc[i], P = el.p, live = s.ev != null && F.t >= s.b && sim.hit.has(s.ev);
    if (F.i !== i) { F.i = i; const v = s.ev; P.kind = v == null ? '' : s.on === 'fault' ? 'Fault' : s.on === 'trip' ? 'Trip' : s.on.test ? 'Alarm' : 'Then'; Scene3D.mark(i && !s.end ? F.c.mark : null); P.rd.forEach((r, k) => { const q = s.read[k], t = q && sim.S.tags[q[0]]; r.n.hidden = !t; if (t) { text(r.s, q[1]); r.t = t; r.u = t.eu || ''; r.v = ''; } }); $('[data-w=prev]').disabled = i === 0; for (const n of P.tags) n.on = false; s.tag.slice(0, 2).forEach((k, j) => { const n = P.tags[j], b = Scene3D.boxOf([k]), q = sim.S.eq[k]; if (!q || b.isEmpty()) return; n.on = true; n.x = k === 'FLARE' && b.max.x - b.min.x > 50 ? b.max.x - 2 : (b.min.x + b.max.x) / 2; n.y = b.max.y + 9; n.z = (b.min.z + b.max.z) / 2; n.name = String(q.label).split(/[:(]/)[0].trim().replace(/-/g, '\u2060-\u2060'); }); }
    const cap = live ? s.cap : i === 0 ? 'A normal shift, with nobody at the board. One thing is about to break. Watch where it goes.' : ''; if (P.said !== cap) { P.said = cap; if (cap) { text(P.cap, cap); text(P.kindN, i ? P.kind : 'Before'); P.box.dataset.k = i ? P.kind : ''; if (P.kind === 'Trip' || P.kind === 'Alarm') tone(P.kind === 'Trip'); } } cls(P.box, 'on', !!cap);
    const now = performance.now(); if (now - (P.last || 0) > 120 || !F.play) {
      P.last = now; text(P.clock, sim.T < 0 ? 'Before the fault' : `${span(sim.T)} after the fault`); const a = simAt(F, F.t), b = simAt(F, Math.min(F.len, F.t + .25)), r = Math.round((b - a) * 4); text(P.rate, F.ended ? '' : !F.play ? 'Paused' : r > 1 ? `${r > 20 ? Math.round(r / 10) * 10 : r}× speed` : '');
      for (const r of P.rd) if (r.t) { const t = r.t, v = t.v.toFixed(t.dec) + (r.u ? ' ' + r.u : ''); text(r.b, v.replace('-', '−')); let p = 0; for (const k in sim.S.alarms) { const q = sim.S.alarms[k]; if (q.tag === t.id && q.active) p = p === 1 ? 1 : q.prio; } if (r.p !== p) { r.p = p; r.n.dataset.p = p; } const f = clamp((t.v - t.lo) / (t.hi - t.lo), 0, 1); if (Math.abs((r.f || 0) - f) > .002) { r.f = f; r.i.style.transform = `scaleX(${f.toFixed(3)})`; } }
      if (!P.drag) { const v = Math.round(clamp(F.t / F.cut, 0, 1) * 1000); if (+P.bar.value !== v) { P.bar.value = v; P.bar.style.setProperty('--f', v / 10 + '%'); } }
    }
    // names stand above their machines, inside the free part of the screen, and give way to each other
    cam.updateMatrixWorld(); const W = el.clientWidth, H = el.clientHeight, vis = F.t >= s.b - .5 && !s.end; let y0 = -99, x0 = 0, w0 = 0;
    for (const n of P.tags) { const on = n.on && vis; if (!on) { cls(n.n, 'on', false); continue; } text(n.b, n.name); NV.set(n.x, n.y, n.z).project(cam); if (!n.w || n.wt !== n.b._t) { n.w = n.n.offsetWidth; n.h = n.n.offsetHeight; n.wt = n.b._t; } const lo = $r.x + 8 + n.w / 2, hi = $r.x + $r.w - 8 - n.w / 2, x = clamp((NV.x + 1) / 2 * W, lo, Math.max(lo, hi)); let y = Math.max($r.y + 6 + n.h, (1 - NV.y) / 2 * H - 14); if (Math.abs(x - x0) < (n.w + w0) / 2 + 6 && Math.abs(y - y0) < n.h + 6) y = y0 - n.h - 6 < $r.y + 6 + n.h ? y0 + n.h + 6 : y0 - n.h - 6; n.n.style.transform = `translate(${(x - n.w / 2).toFixed(1)}px,${(y - n.h).toFixed(1)}px)`; cls(n.n, 'on', NV.z < 1); x0 = x; y0 = y; w0 = n.w; }
  }
  let $r = { x: 0, y: 0, w: 1, h: 1 };
  const tone = hard => { if (sound && window.APP) { APP.beep(hard ? 520 : 880, .18); if (hard) setTimeout(() => sound && APP.beep(390, .3), 220); } };

  // ---------- buttons ----------
  function toggle(on) { const F = film; if (!F) return; if (F.ended) return again(); F.play = on ?? !F.play; const b = $('[data-w=play]'); b.textContent = F.play ? 'Pause' : 'Play'; el.classList.toggle('w-paused', !F.play); }
  function seek(t) { const F = film; if (!F) return; t = clamp(t, 0, F.cut - .05); F.t = t; F.i = -1; el.p.said = null; if (F.ended) { F.ended = false; el.classList.remove('w-done'); $('.w-end').inert = true; } const T = Math.floor(simAt(F, t)); sim.seek(T); }
  function step(d) { const F = film, i = sceneAt(F, F.t), back = d < 0 && F.t - F.sc[i].b > 2.5 && i; const n = back ? i : clamp(i + d, 0, F.sc.length - 1); if (F.sc[n].end) return skip(); seek(n ? F.sc[n].b + .01 : 0); }
  function skip() { const F = film; F.t = F.len; sim.seek(Math.floor(simAt(F, F.len))); F.i = -1; finish(); }
  function finish() { const F = film; if (F.ended) return; F.ended = true; F.play = false; el.classList.add('w-done'); $('.w-end').inert = false; setTimeout(() => el && F.ended && $('.w-end .pri').focus({ preventScroll: true }), 600); }
  function again() { seek(0); film.play = true; toggle(true); }
  function leave() { // called by the router when another page opens
    if (!el) return; run++; if (window.Scene3D) Scene3D.direct && Scene3D.direct(null); if (held) { held.S.paused = held.was; held = null; } if (sim) sim.off(); sim = film = null; removeEventListener('keydown', keys, true); el.remove(); el = null; document.documentElement.classList.remove('watching'); if (window.APP) APP.updSpeed();
  }
  const out = () => go('control');
  function keys(e) { if (!el) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return out(); } if (e.key === 'Tab') { const f = [...el.querySelectorAll('button,a[href],input')].filter(n => n.offsetParent && !n.disabled && !n.closest('[inert]') && n.tabIndex >= 0); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return; } if (!film || film.ended || e.target.closest('input')) return; if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); toggle(); } else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); }

  // ---------- the page ----------
  const others = now => Object.entries(window.WATCH || {}).map(([k, c]) => k === now ? '' : `<li><a href="${c.m === KEY ? '' : `../${c.m}/index.html`}#watch/${k}"><b>${esc(c.title)}</b><span>${esc(c.plant)}</span></a></li>`).join('');
  function build() {
    el = document.createElement('div'); el.id = 'watch'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Watch it happen in 3D');
    el.innerHTML = '<div class="w-stage"></div><button class="w-tap" tabindex="-1" aria-label="Pause or play" hidden></button><div class="w-tag"><b></b></div><div class="w-tag"><b></b></div><div class="w-top"><div><small></small><b></b></div><button data-w="snd" aria-pressed="false" hidden>Sound off</button><button data-w="out">Leave</button></div><div class="w-msg" hidden></div>'
      + '<div class="w-panel" hidden><div class="w-time"><span></span><span></span></div><div class="w-reads"><div class="w-rd"><span></span><b></b><i><u></u></i></div><div class="w-rd"><span></span><b></b><i><u></u></i></div></div><div class="w-cap" aria-live="polite"><small></small><p></p></div><input type="range" min="0" max="1000" value="0" aria-label="Place in the film"><div class="w-ctl"><button data-w="prev">Back</button><button data-w="play">Pause</button><button data-w="next">Next</button><button data-w="skip">To the end</button></div></div><div class="w-end" inert hidden></div>';
    document.body.append(el); document.documentElement.classList.add('watching'); addEventListener('keydown', keys, true);
    const rd = [...el.querySelectorAll('.w-rd')].map(n => ({ n, s: n.children[0], b: n.children[1], i: n.querySelector('u') })), tg = [...el.querySelectorAll('.w-tag')].map(n => ({ n, b: n.firstChild, on: false })), t = $('.w-time').children; el.p = { rd, tags: tg, clock: t[0], rate: t[1], box: $('.w-cap'), kindN: $('.w-cap small'), cap: $('.w-cap p'), bar: $('input'), drag: false, said: null, kind: '' };
    el.addEventListener('click', e => { const b = e.target.closest('[data-w]'), k = b ? b.dataset.w : e.target.closest('.w-tap') ? 'play' : ''; if (k === 'out') out(); else if (k === 'snd') { sound = !sound; b.textContent = sound ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', sound); tone(false); } else if (k === 'ask') { begin(run); } else if (!film) return; else if (k === 'play') toggle(); else if (k === 'prev') step(-1); else if (k === 'next') step(1); else if (k === 'skip') skip(); else if (k === 'again') again(); });
    const bar = $('input'); let want = null; bar.addEventListener('input', () => { if (!film) return; el.p.drag = true; bar.style.setProperty('--f', bar.value / 10 + '%'); if (want == null) requestAnimationFrame(() => { if (film && want != null) seek(want / 1000 * film.cut); want = null; }); want = +bar.value; }); bar.addEventListener('change', () => { el.p.drag = false; });
  }
  const say = h => { const m = $('.w-msg'); m.innerHTML = h; m.hidden = !h; const b = m.querySelector('button,a'); if (b) b.focus({ preventScroll: true }); };
  const ended = c => `<h2>${film && !film.tripped ? 'This time the plant stayed up' : 'What to remember'}</h2><p>${esc(c.tell)}</p><div><a class="pri" href="#assignments/${esc(c.play[0])}">Now run it yourself</a><button data-w="again">Watch again</button><button data-w="out">Go to the control room</button></div><small>Opens the assignment “${esc(c.play[1])}”.</small>`;
  const story = (c, why) => `<h2>${esc(c.title)}</h2><p>${why}</p><ol>${c.scenes.map(s => `<li>${esc(s.cap)}</li>`).join('')}</ol><p>${esc(c.tell)}</p><div class="w-go"><a class="pri" href="#assignments/${esc(c.play[0])}">Now run it yourself</a><button data-w="out">Go to the control room</button></div>`;

  async function open(sub) {
    let k = ''; try { k = decodeURIComponent(sub || ''); } catch { } if (el && id === k) return; leave(); id = k; const my = ++run; sound = false;
    try { await load(); } catch { go('home'); return; } if (my !== run) return; build();
    C = Object.prototype.hasOwnProperty.call(window.WATCH, k) ? WATCH[k] : null; if (!C) { say(`<h2>Watch it happen in 3D</h2><p>${k ? 'There is no film with that name. ' : ''}Six accidents, each played by the plant’s own simulator.</p><ul>${others('')}</ul>`); return; }
    if (C.m !== KEY) { location.replace(`../${C.m}/index.html#watch/${k}`); return; }
    $('.w-top small').textContent = C.plant; $('.w-top b').textContent = C.title;
    while (document.readyState !== 'complete' || !window.APP) { await wait(50); if (my !== run) return; }
    if (window.Mirror && Mirror.on || window.CREW && CREW.role) { say(`<h2>Not while windows are linked</h2><p>This window shares its plant with another one. Leave the crew session or close the second window, then open the film again.</p><div class="w-go"><button class="pri" data-w="out">Back to the control room</button></div>`); return; }
    const r = APP.run; if (r && !r.done && r.src) { say(`<h2>A shift is open</h2><p>“${esc(r.src.title)}” will be paused while you watch. Nothing in it changes, and it waits for you in the control room.</p><div class="w-go"><button class="pri" data-w="ask">Pause it and watch</button><button data-w="out">Back to my shift</button></div>`); return; }
    begin(my);
  }
  async function begin(my) {
    say(''); if (!held) { held = { S: PL.S, was: PL.S.paused }; PL.S.paused = true; }
    const stage = $('.w-stage'), plain = 'The film needs 3D graphics (WebGL), and this browser has them turned off. This is what happens, step by step.'; try { Scene3D.mount(stage, {}); } catch (e) { console.error(e); } if (!Scene3D.canvas || !stage.contains(Scene3D.canvas)) { stage.innerHTML = ''; say(story(C, plain)); return; }
    try {
      sim = await plant(C); if (my !== run) return; const at = await scout(sim, C, my); if (my !== run) return; while (!Scene3D.ready) { await wait(60); if (my !== run) return; }
      const F = table(C, at); sim.seek(-PRE + 1); NV = Scene3D._t.cam.position.clone(); $('.w-panel').hidden = $('.w-tap').hidden = $('[data-w=snd]').hidden = $('.w-end').hidden = false; film = F; $('.w-end').innerHTML = ended(C); $('input').style.setProperty('--n', F.sc.length - 1);
      await document.fonts.ready; if (my !== run) return; plan(F); $r = room().r; const b = Scene3D.boxOf(F.sc.flatMap(s => s.look).filter(k => k !== 'FLARE')); const box = { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, w: b.max.x - b.min.x + 50, d: b.max.z - b.min.z + 50 }; film = F; $('.w-tap').setAttribute('aria-label', 'Pause or play the film'); toggle(true); Scene3D.direct(D3, box); el.classList.add('w-live'); $('[data-w=play]').focus({ preventScroll: true });
    } catch (e) { console.error('Watch', e); if (my !== run || !el) return; if (sim) { sim.off(); sim = null; } film = null; Scene3D.direct(null); say(story(C, 'The film could not start on this device. This is what happens, step by step.')); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && film && film.play) toggle(false); });
  D3.size = () => { if (!film || !el) return; plan(film); $r = room().r; offset(Scene3D._t.cam); };
  return { open, leave, get on() { return !!el; }, _t: { get film() { return film; }, get sim() { return sim; }, seek, step, skip, get rect() { return $r; }, M } };
})();
