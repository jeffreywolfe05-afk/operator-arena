/* A shift survives a reload. While an assignment runs, the plant and the marking are saved every few seconds on this device;
   after a reload (a phone drops pages it has not shown for a while) the shift comes back paused, or waits behind a "Resume" bar.
   The same bar follows a running shift onto the other pages of the plant, with the time left and the way back. */
(() => {
  if (window.Mirror && Mirror.on) return; // the first window looks after the shift
  const KEY = (window.MAPKEY || 'arena-lng') + '.run', SKIP = new Set(['listeners', 'def', 'src', 'h', 'sph', 'oph']), N = 225, EVERY = 8, $ = i => document.getElementById(i);
  const plain = o => Array.isArray(o) || Object.getPrototypeOf(o) === Object.prototype || Object.getPrototypeOf(o) === null;
  // ---------- plant and marking to plain data: shared objects are kept as a path to the first place they were met ----------
  function enc(v, path, seen) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : { $n: String(v) };
    if (v == null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
    if (seen.has(v)) return { $p: seen.get(v) }; seen.set(v, path);
    if (v instanceof Map) return { $m: [...v].map(([k, x], i) => [k, enc(x, path.concat(['$m', i]), seen)]) };
    if (v instanceof Set) return { $s: [...v] };
    if (ArrayBuffer.isView(v)) return { $a: Array.from(v) };
    if (!plain(v)) return undefined;
    if (Array.isArray(v)) return v.map((x, i) => { const e = enc(x, path.concat(i), seen); return e === undefined ? null : e; });
    const o = {}; for (const k in v) { if (SKIP.has(k) || k === 'c' && v[k] && v[k].q) continue; const e = enc(v[k], path.concat(k), seen); if (e !== undefined) o[k] = e; } return o;
  }
  // ---------- and back, into the objects a fresh start of the same assignment has just made ----------
  function dec(live, s, root) {
    if (s === null || typeof s !== 'object') return s;
    if ('$n' in s) return Number(s.$n); if (s.$p) return new Ref(s.$p); if (s.$s) return new Set(s.$s); if (s.$a) return Float32Array.from(s.$a);
    if (s.$m) return new Map(s.$m.map(([k, x]) => [k, dec(null, x)]));
    if (Array.isArray(s)) { const a = s.map((x, i) => dec(Array.isArray(live) ? live[i] : null, x)); if (Array.isArray(live)) { live.length = 0; live.push(...a); return live; } return a; }
    const o = live && typeof live === 'object' && !Array.isArray(live) && plain(live) ? live : {};
    for (const k in o) if (!(k in s) && !SKIP.has(k) && !(k === 'c' && o[k] && o[k].q) && typeof o[k] !== 'function') delete o[k];
    for (const k in s) o[k] = dec(o[k], s[k]); return o;
  }
  class Ref { constructor(p) { this.p = p; } }
  const follow = (root, p) => { let o = root; for (let i = 0; i < p.length && o != null; i++) o = p[i] === '$m' ? [...o.values()][p[++i]] : o[p[i]]; return o; };
  function link(o, root, seen = new Set()) { if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o)) return; seen.add(o);
    if (o instanceof Map) { for (const [k, v] of o) if (v instanceof Ref) o.set(k, follow(root, v.p)); else link(v, root, seen); return; }
    if (o instanceof Set) return; for (const k in o) { if (SKIP.has(k)) continue; const v = o[k]; if (v instanceof Ref) o[k] = follow(root, v.p); else link(v, root, seen); } }
  // trend history: one point every eight seconds for the last half hour
  const pack = (a, hi) => { const n = Math.min(N, Math.floor(Math.min(hi, a.length) / EVERY)), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = a[(((hi - 1 - (n - 1 - i) * EVERY) % a.length) + a.length) % a.length]; let s = ''; const b = new Uint8Array(f.buffer); for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); };
  const unpack = (str, a, hi) => { const b = Uint8Array.from(atob(str), c => c.charCodeAt(0)), f = new Float32Array(b.buffer), n = f.length; a.fill(NaN); for (let k = 0; k < (n - 1) * EVERY + 1; k++) { const x = (n - 1) - k / EVERY, i = Math.floor(x), v = i + 1 < n ? f[i] + (f[i + 1] - f[i]) * (x - i) : f[i]; a[(((hi - 1 - k) % a.length) + a.length) % a.length] = v; } };
  // free play goes on after a reload of the same tab: the same picture of the plant, without an assignment
  const FREE = KEY + '.free', hist = S => { const h = {}; for (const t of Object.values(S.tags)) h['t' + t.id] = pack(t.h, S.hi); for (const c of Object.values(S.ctl)) { h['s' + c.id] = pack(c.sph, S.hi); h['o' + c.id] = pack(c.oph, S.hi); } return h; };
  const unhist = (S, h) => { for (const t of Object.values(S.tags)) if (h['t' + t.id]) unpack(h['t' + t.id], t.h, S.hi); for (const c of Object.values(S.ctl)) if (h['s' + c.id]) { unpack(h['s' + c.id], c.sph, S.hi); unpack(h['o' + c.id], c.oph, S.hi); } };
  function saveFree() {
    const S = PL.S; if (!window.APP || S.settling) return; try { if (APP.run || S.t < 2) { sessionStorage.removeItem(FREE); return; } if (window.CREW && CREW.role === 'instructor') return;
      sessionStorage.setItem(FREE, JSON.stringify({ v: 1, at: Date.now(), random: !!APP.random, sel: APP.sel, unit: APP.unit, root: enc({ S }, [], new Map()), h: hist(S) })); } catch { try { sessionStorage.removeItem(FREE); } catch {} }
  }
  function goOn() {
    let k = null; try { k = JSON.parse(sessionStorage.getItem(FREE)); } catch {} if (!k || k.v !== 1 || Date.now() - k.at > 12 * 36e5) return;
    try { const root = { S: PL.S }; dec(root, k.root); link(root, root); unhist(PL.S, k.h); APP.refresh(); if (k.random) APP.random = true; if (/^#(control|trends|alarms)/.test(location.hash)) { if (location.hash === '#trends') APP.renderTrends(); const fr = document.getElementById('screen')?.parentNode, nm = fr && fr.dataset.nm, up = nm && location.hash === '#control' && innerWidth <= 700; if (up) { fr.dataset.nm = 'Free play goes on where you left it'; setTimeout(() => { if (/^Free play/.test(fr.dataset.nm)) fr.dataset.nm = PL.U[APP.unit]?.name || ''; }, 5000); } else APP.toast('Free play goes on where you left it.', true); // on a phone the frame says it, so nothing lies over the drawing
      if (k.sel && innerWidth > 1000 && k.unit === APP.unit && APP.sel) APP.select(k.sel); } } catch (e) { console.error('free play', e); PL.reset({}); APP.refresh(); }
  }
  const watching = () => { if (window.CREW && CREW.role) return CREW.role === 'instructor'; try { return (JSON.parse(sessionStorage.getItem('arena.crew.s')) || {}).role === 'instructor'; } catch { return false; } }; // the instructor's window: the shift belongs to the operator's
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, drop = () => { try { localStorage.removeItem(KEY); } catch {} };
  function save() {
    const r = window.APP && APP.run, S = PL.S; if (!r || r.done || !r.src || r.src.custom && !r.src.spec || S.t < 1 || S.settling) return;
    try { const h = {}; for (const t of Object.values(S.tags)) h['t' + t.id] = pack(t.h, S.hi); for (const c of Object.values(S.ctl)) { h['s' + c.id] = pack(c.sph, S.hi); h['o' + c.id] = pack(c.oph, S.hi); }
      const seen = new Map(), root = enc({ S, r }, [], seen); localStorage.setItem(KEY, JSON.stringify({ v: 1, id: r.src.id, spec: r.src.custom ? r.src.spec : undefined, title: r.src.title, unit: r.src.unit, t: S.t, left: r.src.limit - S.t, at: Date.now(), early: r.early || 0, ask: r.calls.map(c => c.at == null ? 0 : { q: c.c.q, o: c.c.o, why: c.c.why }), root, h }));
    } catch (e) { drop(); }
  }
  function resume(k) {
    const def = CONTENT.SCN.find(s => s.id === k.id) || k.spec && window.ArenaX && ArenaX.compile && ArenaX.compile(k.spec); if (!def) { drop(); return false; }
    try {
      APP.startScn(def, k.early, true); APP.closeModal(); const root = { S: PL.S, r: APP.run }; dec(root, k.root); link(root, root); (k.ask || []).forEach((a, i) => { const c = APP.run.calls[i]; if (a && c) c.c = Object.assign({}, c.c, a); }); // a question asked before the reload keeps the readings it was asked with
      const S = PL.S; for (const t of Object.values(S.tags)) if (k.h['t' + t.id]) unpack(k.h['t' + t.id], t.h, S.hi); for (const c of Object.values(S.ctl)) if (k.h['s' + c.id]) { unpack(k.h['s' + c.id], c.sph, S.hi); unpack(k.h['o' + c.id], c.oph, S.hi); }
      S.paused = true; S.speed = 1; APP.refresh(); location.hash = 'control'; APP.toast('Your shift is back, paused where you left it. Press play to go on.'); if (window.Rewind) Rewind.back(); return true;
    } catch (e) { console.error('resume', e); drop(); PL.reset({}); APP.endRun(); APP.refresh(); APP.toast('Your last shift could not be brought back. Start it again from the list.'); return false; }
  }
  // the shift that would be lost if another one began: the one that is running, or the one that waits on this device
  const held = () => { const r = window.APP && APP.run; if (r && r.src) return r.done || PL.S.t < 5 ? null : { id: r.src.id, title: r.src.title, t: PL.S.t, left: r.src.limit - PL.S.t, live: true }; const k = read(); return k && k.v === 1 && Date.now() - k.at < 7 * 864e5 ? k : null; };
  window.Resume = { save, read, resume, held };
  document.addEventListener('arena:end', () => { drop(); bar(); }); // graded, or given up for free play

  // ---------- the bar ----------
  const b = document.createElement('div'); b.className = 'resbar'; b.setAttribute('role', 'status'); b.hidden = true; document.querySelector('header.site').after(b);
  b.innerHTML = '<div><small></small><b></b></div><button data-r="hold" aria-label="Pause the shift"></button><button class="pri" data-r="go"></button><button data-r="no">Drop</button>';
  const at = q => b.querySelector(q), min = s => Math.max(1, Math.round(s / 60)) + ' min left';
  function bar() {
    const r = window.APP && APP.run, live = !!(r && r.src && !r.done), open = document.getElementById('modal').classList.contains('on'), k = live || r || watching() ? null : read(), view = document.body.dataset.view;
    b.hidden = live ? view === 'control' || open || PL.S.t < 0.2 : !(k && k.v === 1); if (b.hidden) { document.body.style.removeProperty('--rb'); return; } const ask = live && Board.openCall(r) >= 0;
    b.classList.toggle('live', live); b.classList.toggle('ask', ask); at('small').textContent = ask ? `To decide · ${PL.clock(Math.max(0, r.src.limit - PL.S.t)).replace(/^00:/, '')} left` : live ? `${PL.S.paused ? 'Paused' : 'Running'} · ${PL.clock(Math.max(0, r.src.limit - PL.S.t)).replace(/^00:/, '')} left` : `Shift open · ${min(k.left)}`; at('b').textContent = live ? r.src.title : k.title;
    at('[data-r=hold]').hidden = !live; at('[data-r=hold]').textContent = PL.S.paused ? '▶' : '❚❚'; at('[data-r=hold]').setAttribute('aria-label', PL.S.paused ? 'Run the shift' : 'Pause the shift'); at('[data-r=no]').hidden = live; at('[data-r=go]').textContent = live ? 'To the board' : 'Resume'; document.body.style.setProperty('--rb', b.offsetHeight + 'px');
  }
  b.onclick = e => { const q = e.target.closest('[data-r]'); if (!q) return; const a = q.dataset.r; if (a === 'hold') $('pause').click(); else if (a === 'no') drop(); else if (b.classList.contains('live')) location.hash = 'control'; else { const k = read(); if (k) resume(k); } bar(); };
  // ---------- on load ----------
  const k = read(), live = (() => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } })();
  const brief = (() => { try { return JSON.parse(sessionStorage.getItem(KEY + '.brief')); } catch { return null; } })(), bdef = brief && /^#control/.test(location.hash) && !watching() && (CONTENT.SCN.find(s => s.id === brief.id) || brief.spec && window.ArenaX && ArenaX.compile && ArenaX.compile(brief.spec));
  if (bdef) APP.startScn(bdef, 0, true); // the page went away while its brief was being read
  else if (k && (k.v !== 1 || Date.now() - k.at > 7 * 864e5)) drop(); else if (!watching() && k && (live && /^#(control|trends)/.test(location.hash) || location.hash === '#resume')) resume(k);
  if (!APP.run) goOn();
  bar(); setInterval(bar, 1000); addEventListener('hashchange', () => setTimeout(bar, 0));
  let was = null; const mark = () => { const r = APP.run && !APP.run.done && APP.run.src, now = r ? PL.S.t < 1 ? JSON.stringify({ id: r.id, spec: r.custom ? r.spec : undefined }) : '1' : ''; if (now === was) return; was = now; try { now ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY); now.length > 1 ? sessionStorage.setItem(KEY + '.brief', now) : sessionStorage.removeItem(KEY + '.brief'); } catch {} };
  { let id = null; setInterval(() => { mark(); const n = APP.run && !APP.run.done && APP.run.src ? APP.run.src.id : null; if (n === id || n && PL.S.t < 1) return; id = n; if (n) save(); }, 500); } // a shift is on this device from its first second
  setInterval(() => { save(); saveFree(); }, 5000);
  addEventListener('pagehide', () => { save(); saveFree(); mark(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); saveFree(); } });
})();
