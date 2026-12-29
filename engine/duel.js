/* Beat my shift: race the same shift as somebody else, or your own best run.
   There is no server. The whole run of the sender travels in the link: #assignments/<id>/<code>. Loaded after board.js, net.js and platform.js, before app.js.
   Nothing else has to know about it: it wraps Board.start, Board.tick and Board.briefHtml, listens to "arena:result", and app.js asks Duel.ghost() for the second line of a trend.

   The code: one character for the version, then letters and digits only (base 62), because chat apps cut links at other signs. The bytes, in version 1:
     check 3 · score 1 · five category points 5 · early 1 · end 2 · flags 1 (hint, starts on target) · trips 1 · critical alarms 1 · tag check 1 · name 1 + n
     count + 2 bytes each: moves, alarms, trips, times the goals were met or lost · count of readings, then for each: place in the run's tag list 1, low 2, high 2, 90 points
   The check covers plant, assignment and bytes, so a cut link or one of another assignment is noticed. It proves nothing about the score: anybody can write a code. */
window.DuelCode = (() => {
  const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', V = 1, N = 90, MAX = 1200, NONE = 65535, CAP = [45, 20, 15, 10, 10];
  const cl = (v, a, b) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a; }, int = (v, a, b) => Math.round(cl(v, a, b));
  const hash = (s, h = 2166136261) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ (typeof s === 'string' ? s.charCodeAt(i) : s[i]), 16777619); return h >>> 0; };
  const name = s => String(s == null ? '' : s).replace(/[^A-Za-z0-9_\-. ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
  const to62 = b => { let n = 1n, s = ''; for (const x of b) n = n * 256n + BigInt(x); while (n) { s = A[Number(n % 62n)] + s; n /= 62n; } return s; };
  const from62 = s => { let n = 0n; for (const c of s) { const i = A.indexOf(c); if (i < 0) return null; n = n * 62n + BigInt(i); } const b = []; while (n > 255n) { b.push(Number(n % 256n)); n /= 256n; } return n === 1n ? b.reverse() : null; };
  const span = t => { const lo = Number.isFinite(t.lo) ? t.lo : 0, w = t.hi - lo || 1; return [lo - w, 3 * w]; }; // a reading may leave its scale, by one scale at most
  const early = (def, e) => { const ev = ((def.events || [])[0] || [])[0]; return !def.track && !def.steps && ev >= 45 ? int(e, 0, 25) : 0; }; // the same rule as Board.start
  const tagCheck = tags => hash(tags.join('|')) & 255;
  // run: { score, cats, early, end, hint, trips, crit, name, moves, alarms, tripsAt, on0, flips, lines: [{ k, v: values, evenly spread from 0 to end }] }; tags: ids the run watches, T: id => tag
  function encode(map, def, tags, T, r) {
    const b = [], u8 = v => b.push(int(v, 0, 255)), u16 = v => { v = int(v, 0, 65535); b.push(v >> 8, v & 255); }, list = (L, m) => { L = (L || []).slice(0, m); u8(L.length); L.forEach(u16); };
    u8(r.score); CAP.forEach((m, i) => u8(cl(r.cats[i], 0, m))); u8(early(def, r.early)); u16(r.end); u8((r.hint ? 1 : 0) + (r.on0 ? 2 : 0)); u8(r.trips); u8(r.crit); u8(tagCheck(tags));
    const nm = name(r.name); u8(nm.length); for (const c of nm) u8(c.charCodeAt(0)); list(r.moves, 16); list(r.alarms, 12); list(r.tripsAt, 6);
    let f = r.flips || []; if (f.length > 16) f = f.slice((f.length - 16 + 1) & ~1); list(f, 16);
    const L = (r.lines || []).filter(l => T(tags[l.k])).slice(0, 2); u8(L.length);
    for (const l of L) { const [z, w] = span(T(tags[l.k])), v = l.v.map(x => cl(x, z, z + w)), q = x => Math.round((x - z) / w * 65535), lo = Math.floor((Math.min(...v) - z) / w * 65535), hi = Math.max(lo + 1, Math.ceil((Math.max(...v) - z) / w * 65535)); u8(l.k); u16(lo); u16(hi); for (let i = 0; i < N; i++) { const p = i / (N - 1) * (v.length - 1), j = Math.floor(p), y = v[j] + ((v[j + 1] ?? v[j]) - v[j]) * (p - j); u8((q(y) - lo) / (hi - lo) * 255); } }
    const c = hash(b, hash(map + '/' + def.id)); return V + to62([c & 255, c >> 8 & 255, c >> 16 & 255, ...b]);
  }
  // Everything in a code may have been written by a stranger: every read is checked for its end, every number is held inside what the assignment allows, the name keeps letters, digits and - _ . only.
  function decode(map, def, tags, T, s) {
    s = String(s == null ? '' : s); if (!s || s.length > MAX) return { err: 'bad' };
    if (!/^[0-9A-Za-z]+$/.test(s)) return { err: 'bad' }; if (s[0] !== String(V)) return { err: /[2-9]/.test(s[0]) ? 'new' : 'bad' };
    const a = from62(s.slice(1)); if (!a || a.length < 24) return { err: 'bad' };
    const b = a.slice(3), c = hash(b, hash(map + '/' + def.id)); if ((c & 255) !== a[0] || (c >> 8 & 255) !== a[1] || (c >> 16 & 255) !== a[2]) return { err: 'bad' };
    try {
      let i = 0; const u8 = () => { if (i >= b.length) throw 0; return b[i++]; }, u16 = () => u8() * 256 + u8(), top = Math.min(NONE - 1, Math.max(60, def.limit || 3600) + 5);
      const o = { score: int(u8(), 0, 100), cats: CAP.map(m => int(u8(), 0, m)), early: early(def, u8()), end: int(u16(), 60, top) }, fl = u8(); o.hint = !!(fl & 1); o.on0 = !!(fl & 2); o.trips = int(u8(), 0, 99); o.crit = int(u8(), 0, 99);
      const same = u8() === tagCheck(tags), list = m => { const n = u8(), L = []; if (n > m) throw 0; for (let k = 0; k < n; k++) L.push(int(u16(), 0, o.end)); return L.sort((x, y) => x - y); };
      let nm = '', n = u8(); if (n > 20) throw 0; while (n--) nm += String.fromCharCode(u8()); o.name = name(nm) || 'Someone';
      o.moves = list(16); o.alarms = list(12); o.tripsAt = list(6); o.flips = list(16); o.lines = [];
      n = u8(); if (n > 2) throw 0;
      while (n--) { const k = u8(), lo = u16(), hi = u16(), v = []; for (let j = 0; j < N; j++) v.push(u8()); const id = tags[k], t = id && T(id); if (!same || !t || hi <= lo || o.lines.some(l => l.id === id)) continue; const [z, w] = span(t); o.lines.push({ k, id, v: v.map(x => z + w * (lo + (hi - lo) * x / 255) / 65535) }); }
      if (i !== b.length) throw 0; return { run: o };
    } catch { return { err: 'bad' }; }
  }
  return { V, N, encode, decode, name, early };
})();

window.Duel = (() => {
  if (typeof document === 'undefined' || !document.body || !document.body.insertAdjacentHTML || !window.Board || window.Mirror && Mirror.on) return null; // the tests have no page; a second window leaves the shift to the first
  const $ = i => document.getElementById(i), S = () => PL.S, C = DuelCode, MAP = (window.MAPKEY || 'arena-lng').replace('arena-', ''), KEY = 'arena.duel.best.' + MAP, OPEN = 'arena.duel.open';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const T = id => S().tags[id], fx = (v, t) => (+v.toFixed(t.dec) || 0).toFixed(t.dec), scn = id => (window.CONTENT && CONTENT.SCN || []).find(s => s.id === id);
  const { start, tick, briefHtml } = Board, ME = '#5b9cff', HE = '#ffb36b';
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../engine/duel.css'; document.head.append(l); }

  // ---------- your own best run of each assignment, kept as a code ----------
  const all = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
  const own = id => { const o = all(); return Object.prototype.hasOwnProperty.call(o, id) && typeof o[id] === 'string' ? o[id] : null; };
  const keep = (id, code) => { try { const o = all(); o[id] = code; localStorage.setItem(KEY, JSON.stringify(o)); } catch { } };
  const sess = v => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(OPEN)); v ? sessionStorage.setItem(OPEN, JSON.stringify(v)) : sessionStorage.removeItem(OPEN); } catch { } return null; };

  // ---------- the run of the other one: { code, self } on the run itself, so that a reload brings it back with the shift ----------
  const memo = new Map();
  function rival(r = Board.run) { const q = r && r.duel; if (!q || typeof q.code !== 'string') return null; const k = r.def.id + q.code; if (!memo.has(k)) { if (memo.size > 20) memo.clear(); memo.set(k, C.decode(MAP, r.def, r.tags, T, q.code)); } return memo.get(k).run || null; }
  const nameOf = (r, g) => r.duel.self ? 'Your best run' : g.name;

  // ---------- a link: taken out of the address before the page's own router sees it, which then opens the assignment as always ----------
  let next = null, fresh = false; // next: { id, code, self } waiting for its assignment to start
  function link() {
    const m = location.hash.match(/^#assignments\/([^/]+)\/(.*)$/); if (!m) return; let id = m[1]; try { id = decodeURIComponent(id); } catch { }
    history.replaceState(history.state, '', '#assignments/' + encodeURIComponent(id)); const d = scn(id); if (d) { next = { id, code: m[2].slice(0, 1300) }; } else setTimeout(() => window.APP && APP.toast('This link does not name an assignment of this plant. Pick one from the list.'), 400);
  }
  link(); addEventListener('hashchange', link);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-m]'), m = b && b.dataset.m, r = Board.run; if (!m) return;
    if (m === 'retry') { next = r && r.duel && r.duel.code ? { id: r.def.id, code: r.duel.code, self: r.duel.self } : null; fresh = true; } else if (m === 'sw-go') fresh = true; else if (m === 'sw-back') next = null;
    if (fresh) setTimeout(() => { fresh = false; }, 0); }, true);

  Board.start = function (def, vary, fixed) {
    let q = null; const boot = document.readyState === 'loading' && fixed === 0 ? sess() : null; // the page went away while the brief was being read
    if (next && next.id === def.id && (fixed == null || fresh)) { q = next; next = null; } else if (boot && boot.id === def.id && boot.map === MAP) q = boot; else if (fixed == null || fresh) next = null;
    if (q && !def.custom) { let r = start(def, vary, 0), g = C.decode(MAP, def, r.tags, T, q.code); if (g.run && g.run.early) r = start(def, vary, g.run.early); // timed as the sender had it
      r.duel = g.run ? { code: String(q.code), self: !!q.self } : { err: g.err }; if (g.run) sess({ map: MAP, id: def.id, code: q.code, self: !!q.self }); return trace(r); }
    sess(null); return trace(start(def, vary, fixed));
  };

  // ---------- what this run looks like: two readings, when the goals were met, when something tripped ----------
  const WEATHER = /wave height|wind speed|renewable power available/i, COUNT = /cargo remaining|cargo loaded|cargo tanks filled|people on board|tube trailer fill/i; // nobody steers the weather; a count that only runs one way has no swing
  function lines(r) { const ids = []; for (const o of r.def.obj) for (const m of String(o.f).matchAll(/\bg\('([\w-]+)'\)/g)) if (!ids.includes(m[1])) ids.push(m[1]); const good = id => T(id) && !WEATHER.test(T(id).desc) && !(T(id).dec === 0 && T(id).hi - (T(id).lo || 0) < 20), k = [...ids.filter(id => r.tags.includes(id)), ...r.tags]; return [...new Set([...k.filter(good), ...k])].slice(0, 2).map(id => r.tags.indexOf(id)); }
  function trace(r) { const k = lines(r); r.trace = { k, dt: Math.max(10, Math.ceil(r.def.limit / 360)), v: k.map(i => [T(r.tags[i]).v]), out: r.out.slice(), on: null, on0: false, flips: [], tr: [], n: S().stats.trips }; return r; }
  Board.tick = function (r) {
    const over = tick(r), s = S(), q = r.trace; if (!q) return over;
    const on = r.def.obj.every((o, i) => o.k === 'keep' ? r.out[i] === q.out[i] : o.k !== 'reach' || r.st[i] === 'ok'); q.out = r.out.slice();
    if (q.on == null) q.on0 = on; else if (on !== q.on && q.flips.length < 400) q.flips.push(Math.round(s.t)); q.on = on;
    if (s.stats.trips > q.n) { if (q.tr.length < 6) q.tr.push(Math.round(s.t)); q.n = s.stats.trips; }
    const n = Math.floor(s.t / q.dt); q.k.forEach((i, j) => { const x = +T(r.tags[i]).v.toPrecision(6); while (q.v[j].length <= n) q.v[j].push(x); });
    return over;
  };
  const val = (v, end, t) => { const p = t / end * (v.length - 1), i = Math.floor(p); return p < 0 || i >= v.length ? NaN : i + 1 < v.length ? v[i] + (v[i + 1] - v[i]) * (p - i) : p === i ? v[i] : NaN; };
  const mineAt = (r, j, t) => { const q = r.trace, v = q.v[j], p = t / q.dt, i = Math.floor(p); return i + 1 < v.length ? v[i] + (v[i + 1] - v[i]) * (p - i) : i < v.length ? v[i] : NaN; };
  // on target or not at time t, and since when
  const state = (on0, flips, t) => { let on = on0, since = 0; for (const f of flips) { if (f > t) break; on = !on; since = f; } return { on, since }; };
  const gap = f => { const L = []; for (let i = 0; i <= 88; i++) { const v = f(i / 88); if (!isNaN(v)) L.push(v); } return L.length ? Math.max(...L) - Math.min(...L) : 0; }; // both runs are read at the same moments
  function compare(r, g, t) { // swing of the main reading up to t, and who has all goals met since when
    const j = r.trace.k.findIndex(i => g.lines[0] && r.tags[i] === g.lines[0].id), te = Math.min(t, g.end), o = { me: state(r.trace.on0, r.trace.flips, t), he: state(g.on0, g.flips, te) };
    if (j >= 0 && t >= 30 && !COUNT.test(T(g.lines[0].id).desc)) { const tg = T(g.lines[0].id), a = gap(f => mineAt(r, j, f * te)), b = gap(f => val(g.lines[0].v, g.end, f * te)), e = Math.max((tg.hi - (tg.lo || 0)) * 0.004, 0.6 * 10 ** -tg.dec); Object.assign(o, { tag: tg, a, b, steady: Math.abs(a - b) < e ? 0 : a < b ? 1 : -1 }); }
    const x = o.me, y = o.he; o.first = x.on !== y.on ? (x.on ? 1 : -1) : !x.on ? null : x.since === y.since ? 0 : x.since < y.since ? 1 : -1; return o;
  }
  const moves = r => { const L = []; for (const m of r.moves) if (!L.length || m.t - L[L.length - 1] >= 15) L.push(Math.round(m.t)); return L; }; // several inside 15 seconds count as one, on both sides
  function code(r, G, nm) { // this run as a code
    const s = S(), q = r.trace, end = Math.max(60, Math.round(s.t)), mv = moves(r);
    const pick = L => L.length <= 16 ? L : L.filter((_, i) => Math.floor(i * 16 / L.length) !== Math.floor((i - 1) * 16 / L.length));
    return C.encode(MAP, r.src || r.def, r.tags, T, { score: G.score, cats: G.cats.map(k => k.v), early: r.early, end, hint: r.hint, on0: q.on0, trips: G.stats.trips, crit: G.stats.crit, name: nm, moves: pick(mv), alarms: [...r.alm.values()].filter(a => a.t > 0).map(a => Math.round(a.t)).sort((a, b) => a - b), tripsAt: q.tr, flips: q.flips, lines: q.k.map((k, j) => ({ k, v: Array.from({ length: C.N }, (_, i) => { const v = mineAt(r, j, i / (C.N - 1) * end); return isNaN(v) ? q.v[j][q.v[j].length - 1] : v; }) })) });
  }

  // ---------- the brief: who challenges you, or an offer to race your own best run ----------
  const BAD = { new: 'This link was made with a newer version of the site. Reload the page and open the link again.', bad: 'This challenge link is damaged or was cut short, so there is no run to race. Ask for a new link. You can still play the assignment.' };
  Board.briefHtml = function (d) {
    const h = briefHtml(d), r = Board.run, q = r && r.duel, g = rival(r); let c = '';
    if (q && q.err) c = `<div class="dl-card bad" role="note"><p>${BAD[q.err] || BAD.bad}</p></div>`;
    else if (g) c = `<div class="dl-card"><div class="dl-vs"><p><small>${q.self ? 'Race yourself' : 'You are challenged by'}</small><b>${esc(nameOf(r, g))}</b></p><p><small>Score to beat</small><strong>${g.score}</strong></p></div><p>The trouble comes at the same minute as in ${q.self ? 'that run' : 'their run'}. ${g.lines[0] ? `${q.self ? 'Its' : 'Their'} ${esc(g.lines[0].id)} runs along as a second line.` : 'There is no line to race: the assignment has changed since that run.'}</p>${q.self ? '' : '<p class="note">Scores in a link are not verified.</p>'}<button type="button" class="dl-l" data-duel="off">Play without ${q.self ? 'it' : 'the challenge'}</button></div>`;
    else { const s = r && !d.custom && own(d.id), o = s && C.decode(MAP, d, r.tags, T, s).run; if (o) c = `<div class="dl-card self"><p><b>Race yourself.</b> Your best saved run scored ${o.score}. Play against its line, with the trouble at the same minute.</p><button type="button" data-duel="self">Race my best run</button></div>`; }
    return c ? h.replace('<div class="bb-c">', () => c + '<div class="bb-c">') : h;
  };

  // ---------- during the shift: a bar under the assignment bar with both lines and who is ahead ----------
  const bar = document.createElement('button'); bar.id = 'duelBar'; bar.type = 'button'; bar.hidden = true; bar.setAttribute('aria-expanded', 'false'); if ($('scnBar')) $('scnBar').after(bar);
  bar.innerHTML = '<span class="db-h"><b></b><i></i></span><span class="db-c"><canvas aria-hidden="true"></canvas><em></em></span><span class="db-t"></span>';
  bar.onclick = () => { const o = bar.classList.toggle('open'); bar.setAttribute('aria-expanded', o); upd(); dispatchEvent(new Event('resize')); };
  // chart of one reading: mine to t1, the other one's never further than mine while the shift runs
  function chart(cv, me, he, t0, t1, tg, o = {}) {
    const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; const k = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    const x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); const n = Math.max(40, Math.min(300, Math.round(W / 2))), at = f => Array.from({ length: n }, (_, i) => f(t0 + (t1 - t0) * i / (n - 1))), a = at(me), b = at(he), v = [...a, ...b].filter(q => !isNaN(q)); if (!v.length) return;
    let lo = Math.min(...v), hi = Math.max(...v); const m = (tg.hi - (tg.lo || 0)) * 0.04; if (hi - lo < m) { const c = (hi + lo) / 2; lo = c - m / 2; hi = c + m / 2; } if (tg.lo >= 0 && Math.min(...v) >= tg.lo) lo = Math.max(lo, tg.lo);
    x.font = '14px "IBM Plex Mono", monospace'; const f = q => fx(q, tg), L = o.axis ? Math.ceil(Math.max(x.measureText(f(lo)).width, x.measureText(f(hi)).width)) + 8 : 2, B = o.axis ? 30 : 4, P = o.live ? 21 : 6, Y = q => H - B - (H - B - P) * (q - lo) / (hi - lo), X = t => L + (W - L - 4) * (t - t0) / (t1 - t0);
    if (o.axis) { x.strokeStyle = 'rgba(140,160,190,.25)'; x.lineWidth = 1; for (const q of [lo, hi]) { x.beginPath(); x.moveTo(L, Y(q)); x.lineTo(W - 4, Y(q)); x.stroke(); } x.fillStyle = '#9fb0c8'; x.textAlign = 'right'; x.fillText(f(hi), L - 6, Y(hi) + 11); x.fillText(f(lo), L - 6, Y(lo)); x.textAlign = 'left'; x.fillText(mmss(t0), L, H - 2); x.textAlign = 'right'; x.fillText(mmss(t1), W - 4, H - 2); }
    const line = (ys, c, w, al) => { x.globalAlpha = al; x.strokeStyle = c; x.lineWidth = w; x.lineJoin = 'round'; x.beginPath(); let on = false; ys.forEach((q, i) => { if (isNaN(q)) { on = false; return; } const px = L + (W - L - 4) * i / (n - 1); on ? x.lineTo(px, Y(q)) : x.moveTo(px, Y(q)); on = true; }); x.stroke(); x.globalAlpha = 1; };
    for (const [M, c, y] of o.ticks || []) { x.fillStyle = c; for (const t of M) if (t <= t1) x.fillRect(X(t) - 1, H - B + y, 2, 5); }
    line(b, HE, 1.6, 0.75); line(a, ME, 2.2, 1); const e = [[he, HE, 2.6], [me, ME, 3.2]]; if (o.live) for (const [g, c, w] of e) { const q = g(t1); if (!isNaN(q)) { x.fillStyle = c; x.beginPath(); x.arc(X(t1) - 2, Y(q), w, 0, 7); x.fill(); } }
  }
  const from = q => q.since ? 'since ' + mmss(q.since) : 'from the start', who = (n, self) => n == null ? 'nobody yet' : n === 0 ? 'even' : n > 0 ? 'you' : self ? 'best run' : 'them';
  function upd() {
    const r = window.APP && APP.run, g = r && !r.done && r === Board.run ? rival(r) : null; if (bar.hidden !== !g) { bar.hidden = !g; document.body.classList.toggle('dueling', !!g); if (!g) { bar.classList.remove('open'); bar.setAttribute('aria-expanded', 'false'); } } if (!g || !bar.offsetParent) return;
    const t = S().t, c = compare(r, g, t), self = r.duel.self, l = g.lines[0], open = bar.classList.contains('open'), put = (n, h) => { if (n._h !== h) { n._h = h; n.innerHTML = h; } }, w = (n, s) => `<u class="${n > 0 ? 'me' : n < 0 ? 'he' : ''}">${who(n, self)}</u>${s || ''}`;
    put(bar.querySelector('.db-h b'), esc(nameOf(r, g))); put(bar.querySelector('.db-h i'), `${g.score} to beat`); bar.classList.toggle('noline', !l);
    put(bar.querySelector('.db-t'), `${l && !COUNT.test(T(l.id).desc) ? `<span>Steadier: ${c.steady == null ? '<u>too early</u>' : w(c.steady)}</span>` : ''}<span>First on target: ${w(c.first)}</span>${open ? `${c.tag ? `<span>Swing of ${esc(l.id)}: you ${fx(c.a, c.tag)}, ${self ? 'best run' : 'them'} ${fx(c.b, c.tag)} ${esc(c.tag.eu)}</span>` : ''}<span>All goals met: you ${c.me.on ? from(c.me) : 'not now'}, ${self ? 'best run' : 'them'} ${c.he.on ? from(c.he) : 'not now'}</span>${g.moves.length < 16 ? `<span>Moves so far: you ${moves(r).length}, ${self ? 'best run' : 'them'} ${g.moves.filter(m => m <= t).length}</span>` : ''}` : ''}`);
    bar.setAttribute('aria-label', `${nameOf(r, g)}, ${g.score} to beat. ${open ? 'Hide' : 'Show'} the comparison`);
    if (l) { const j = r.trace.k.findIndex(i => r.tags[i] === l.id); put(bar.querySelector('.db-c em'), esc(l.id)); chart(bar.querySelector('canvas'), q => q > t ? NaN : q > t - r.trace.dt ? T(l.id).v : mineAt(r, j, q), q => val(l.v, g.end, q), 0, Math.max(180, t), T(l.id), { live: true, axis: open }); }
  }
  setInterval(() => { try { upd(); } catch (e) { console.error('duel', e); } }, 500);
  // the second line on the trends of the page: n values, one a second, up to tEnd. Empty when there is nobody to race
  function ghost(id, n, tEnd, lo, hi) {
    const r = window.APP && APP.run, g = r && r === Board.run && !r.done ? rival(r) : null, l = g && g.lines.find(q => q.id === id); if (!l) return []; const e = tEnd ?? S().t, out = new Array(n);
    for (let k = 0; k < n; k++) { const t = e - n + 1 + k, v = t < 0 || t > S().t ? NaN : val(l.v, g.end, t); out[k] = lo != null && (v < lo || v > hi) ? NaN : v; } return out;
  }

  // ---------- the end: head to head, and a link for the next one ----------
  function sendHtml(back) { return `<div class="dl-send" hidden><label for="dlName">Your name in the message</label><input id="dlName" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(C.name(window.NET && NET.me && NET.me.callsign) || 'Operator')}"><p class="note">The link holds this name, your score, your moves and two readings. Nothing is stored on a server.</p><div class="dl-b"><button type="button" class="pri" data-duel="send">${navigator.share ? 'Send the link' : 'Copy the link'}</button>${navigator.share ? '<button type="button" data-duel="copy">Copy it instead</button>' : ''}</div><p class="dl-msg" role="status"></p><textarea class="dl-url" readonly rows="4" aria-label="Challenge link" hidden></textarea></div>`; }
  let last = null; // { r, G, def }
  const url = () => `${location.origin}${location.pathname.replace(/index\.html$/, '')}#assignments/${encodeURIComponent(last.def.id)}/${code(last.r, last.G, C.name($('dlName').value) || 'Someone')}`;
  const words = () => { const t = last.def.title, s = last.G.score, g = last.g && !last.r.duel.self ? last.g : null; return g ? `I scored ${s} on “${t}” in Operator Arena. You had ${g.score}. Your turn:` : `I scored ${s} on “${t}” in Operator Arena. Same shift, same trouble. Can you beat it?`; };
  async function copy(msg) { const s = `${words()} ${url()}`, m = msg.querySelector('.dl-msg'), a = msg.querySelector('.dl-url'); try { await navigator.clipboard.writeText(s); m.textContent = 'Copied. Paste it into a text message.'; a.hidden = true; } catch { a.hidden = false; a.value = s; m.textContent = 'Select this text and copy it into a message.'; a.focus(); a.select(); } }
  function result(d) {
    const r = Board.run, old = $('duelRes'); if (old) old.remove(); if (!r || d.def !== r.def || d.def.custom || !$('modal').classList.contains('on')) return;
    if (!d.repeat || !last || last.r !== r) { const G = { score: d.score, cats: d.cats, stats: d.stats }; last = { r, G, def: r.def, g: rival(r) }; const c = code(r, G, window.NET && NET.me && NET.me.callsign), was = own(r.def.id), o = was && C.decode(MAP, r.def, r.tags, T, was).run; if (!o || d.score > o.score) keep(r.def.id, c); sess(null); }
    const { G, g } = last, self = g && r.duel.self, box = document.createElement('section'); box.id = 'duelRes'; box.className = 'dl-res'; let h = '';
    if (g) { const nm = nameOf(r, g), x = G.score - g.score, t = Math.max(S().t, 60), c = compare(r, g, t), all = state(g.on0, g.flips, g.end), short = self ? 'Best run' : esc(g.name), on = q => q.on ? q.since ? 'since ' + mmss(q.since) : 'all shift' : 'no'; c.first = c.me.on !== all.on ? (c.me.on ? 1 : -1) : !c.me.on ? 0 : c.me.since === all.since ? 0 : c.me.since < all.since ? 1 : -1;
      const row = (n, a, b, w) => `<tr><th scope="row">${n}</th><td class="${w > 0 ? 'win' : ''}">${a}</td><td class="${w < 0 ? 'win' : ''}">${b}</td></tr>`, less = (a, b) => Math.sign(b - a), more = (a, b) => Math.sign(a - b);
      const l = g.lines, sw = l[0] && c.tag ? [gap(f => mineAt(r, r.trace.k.findIndex(i => r.tags[i] === l[0].id), f * t)), gap(f => val(l[0].v, g.end, f * g.end))] : null;
      h = `<h3>Head to head</h3><p class="dl-v ${x > 0 ? 'up' : ''}">${x > 0 ? `You beat ${self ? 'your best run' : esc(nm)} by ${x}.` : x < 0 ? `${self ? 'Your best run' : esc(nm)} stays ahead by ${-x}.` : 'A draw. Same score.'}</p>
        <table class="dl-t"><thead><tr><td></td><th scope="col" class="me">You</th><th scope="col" class="he">${short}</th></tr></thead><tbody>${row('Score', G.score, g.score, more(G.score, g.score))}${G.cats.map((k, i) => row(esc(k.n), k.v, g.cats[i], more(k.v, g.cats[i]))).join('')}${sw ? row(`Swing of ${esc(l[0].id)}`, `${fx(sw[0], c.tag)} ${esc(c.tag.eu)}`, `${fx(sw[1], c.tag)} ${esc(c.tag.eu)}`, fx(sw[0], c.tag) === fx(sw[1], c.tag) ? 0 : less(sw[0], sw[1])) : ''}${row('All goals met', on(c.me), on(all), c.first)}${row('Alarms', Math.min(12, [...r.alm.values()].filter(a => a.t > 0).length) + ([...r.alm.values()].filter(a => a.t > 0).length > 12 ? '+' : ''), g.alarms.length + (g.alarms.length === 12 ? '+' : ''), less(Math.min(12, [...r.alm.values()].filter(a => a.t > 0).length), g.alarms.length))}${row('Avoidable trips', G.stats.trips, g.trips, less(G.stats.trips, g.trips))}${row('Hint', r.hint ? 'used' : 'no', g.hint ? 'used' : 'no', less(r.hint ? 1 : 0, g.hint ? 1 : 0))}</tbody></table>
        ${l.map((q, i) => `<figure><figcaption>${esc(q.id)} · ${esc(T(q.id).desc)}${!T(q.id).eu || T(q.id).desc.toLowerCase().includes(T(q.id).eu.toLowerCase()) ? '' : ', ' + esc(T(q.id).eu)}</figcaption><canvas data-l="${i}" role="img" aria-label="${esc(q.id)} in both runs"></canvas></figure>`).join('')}${l.length ? `<p class="dl-k"><span class="me">You</span><span class="he">${short}</span><span class="tk">Marks below: moves</span></p>` : ''}
        ${self ? '' : '<p class="note">Scores in a link are not verified. The numbers on the right are what the link says.</p>'}`; }
    box.innerHTML = `${h}<button type="button" class="dl-go" data-duel="open">${g && !self ? 'Send a challenge back' : 'Challenge someone'}</button>${sendHtml()}`;
    const mb = $('modalBody'), at = (g || G.score >= 65) && mb.querySelector('.f1l') || mb.querySelector('.bd-l'); at ? at.after(box) : mb.append(box); paint();
  }
  function paint() { if (!last || !last.g || !$('duelRes')) return; const { r, g } = last, t = Math.max(S().t, g.end, 60); $('duelRes').querySelectorAll('canvas').forEach(cv => { const l = g.lines[+cv.dataset.l], j = r.trace.k.findIndex(i => r.tags[i] === l.id); chart(cv, q => q > S().t ? NaN : mineAt(r, j, q), q => q > g.end ? NaN : val(l.v, g.end, q), 0, t, T(l.id), { axis: true, ticks: +cv.dataset.l ? [] : [[r.moves.map(m => m.t), ME, 2], [g.moves, HE, 8]] }); }); }
  addEventListener('resize', () => setTimeout(paint, 50));
  document.addEventListener('arena:result', e => { try { result(e.detail); } catch (er) { console.error('duel', er); } });

  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-duel]'); if (!b) return; const a = b.dataset.duel, r = Board.run;
    if (a === 'off' && r) { delete r.duel; sess(null); APP.modal(Board.briefHtml(r.def), 'brief'); }
    if (a === 'self' && r) { next = { id: r.def.id, code: own(r.def.id), self: true }; APP.startScn(r.src || r.def); }
    if (a === 'open') { const p = $('duelRes').querySelector('.dl-send'); p.hidden = false; b.hidden = true; p.querySelector('.pri').focus({ preventScroll: true }); p.scrollIntoView({ block: 'nearest' }); }
    if (a === 'copy') copy($('duelRes'));
    if (a === 'send') { const box = $('duelRes'); if (!navigator.share) return copy(box); try { await navigator.share({ title: 'Beat my shift', text: words(), url: url() }); box.querySelector('.dl-msg').textContent = 'Passed to your app.'; } catch (er) { if (!er || er.name !== 'AbortError') copy(box); } }
  });
  return { ghost, compare, rival, mine: code, get waiting() { return next; } };
})();
