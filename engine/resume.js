/* A shift survives a reload. While an assignment runs, the plant and the marking are saved every few seconds on this device;
   after a reload (a phone drops pages it has not shown for a while) the shift comes back paused, or waits behind a "Resume" bar. */
(() => {
  const KEY = (window.MAPKEY || 'arena-lng') + '.run', SKIP = new Set(['listeners', 'def', 'src', 'c', 'h', 'sph', 'oph']), N = 225, EVERY = 8, $ = i => document.getElementById(i);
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
    const o = {}; for (const k in v) { if (SKIP.has(k)) continue; const e = enc(v[k], path.concat(k), seen); if (e !== undefined) o[k] = e; } return o;
  }
  // ---------- and back, into the objects a fresh start of the same assignment has just made ----------
  function dec(live, s, root) {
    if (s === null || typeof s !== 'object') return s;
    if ('$n' in s) return Number(s.$n); if (s.$p) return new Ref(s.$p); if (s.$s) return new Set(s.$s); if (s.$a) return Float32Array.from(s.$a);
    if (s.$m) return new Map(s.$m.map(([k, x]) => [k, dec(null, x)]));
    if (Array.isArray(s)) { const a = s.map((x, i) => dec(Array.isArray(live) ? live[i] : null, x)); if (Array.isArray(live)) { live.length = 0; live.push(...a); return live; } return a; }
    const o = live && typeof live === 'object' && !Array.isArray(live) && plain(live) ? live : {};
    for (const k in o) if (!(k in s) && !SKIP.has(k) && typeof o[k] !== 'function') delete o[k];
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
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, drop = () => { try { localStorage.removeItem(KEY); } catch {} };
  let kept = null;
  function save() {
    const r = window.APP && APP.run, S = PL.S; if (!r || r.done || !r.src || r.src.custom) { if (kept) { drop(); kept = null; } return; } if (S.t < 5 || S.settling) return;
    try { const h = {}; for (const t of Object.values(S.tags)) h['t' + t.id] = pack(t.h, S.hi); for (const c of Object.values(S.ctl)) { h['s' + c.id] = pack(c.sph, S.hi); h['o' + c.id] = pack(c.oph, S.hi); }
      const seen = new Map(), root = enc({ S, r }, [], seen); localStorage.setItem(KEY, JSON.stringify({ v: 1, id: r.src.id, title: r.src.title, unit: r.src.unit, t: S.t, left: r.src.limit - S.t, at: Date.now(), early: r.early || 0, root, h })); kept = r;
    } catch (e) { drop(); }
  }
  function resume(k) {
    const def = CONTENT.SCN.find(s => s.id === k.id); if (!def) { drop(); return false; }
    try {
      APP.startScn(def, k.early); APP.closeModal(); const root = { S: PL.S, r: APP.run }; dec(root, k.root); link(root, root);
      const S = PL.S; for (const t of Object.values(S.tags)) if (k.h['t' + t.id]) unpack(k.h['t' + t.id], t.h, S.hi); for (const c of Object.values(S.ctl)) if (k.h['s' + c.id]) { unpack(k.h['s' + c.id], c.sph, S.hi); unpack(k.h['o' + c.id], c.oph, S.hi); }
      S.paused = true; S.speed = 1; kept = APP.run; APP.refresh(); location.hash = 'control'; APP.toast('Your shift is back, paused where you left it. Press play to go on.'); return true;
    } catch (e) { console.error('resume', e); drop(); PL.reset({}); APP.endRun(); APP.refresh(); APP.toast('Your last shift could not be brought back. Start it again from the list.'); return false; }
  }
  window.Resume = { save, read, resume };
  // ---------- on load ----------
  const k = read(), live = (() => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } })();
  if (k && k.v === 1 && Date.now() - k.at < 7 * 864e5) {
    if (live && /^#(control|trends)/.test(location.hash) || location.hash === '#resume') resume(k);
    else {
      const b = document.createElement('div'); b.className = 'resbar'; b.setAttribute('role', 'status'); const m = Math.max(1, Math.round(k.left / 60));
      b.innerHTML = '<div><small>Shift in progress</small><b></b><span></span></div><button class="pri">Resume</button><button aria-label="Drop this shift">Drop</button>'; b.querySelector('b').textContent = k.title; b.querySelector('span').textContent = `${PL.clock(k.t)} done · ${m} min left`;
      const [go, no] = b.querySelectorAll('button'); go.onclick = () => { b.remove(); resume(k); }; no.onclick = () => { b.remove(); drop(); }; document.querySelector('header.site').after(b);
      document.addEventListener('arena:start', () => b.remove());
    }
  } else if (k) drop();
  setInterval(() => { save(); try { APP.run && !APP.run.done ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY); } catch {} }, 5000);
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
})();
