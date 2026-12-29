/* Rewind: go back into a shift that has just been graded and play on from there. Practice only, it never counts.
   While a shift runs, the plant and the marking are kept in memory about every 30 seconds of plant time and just before each move.
   A checkpoint does not turn anything into text: it notes, object by object, what every object held, and going back writes that into the
   same objects again. So functions, shared objects and links between them survive, and parts that did not change are kept only once.
   Chance (wind, measurement noise) comes from a number that is part of the plant, so it is the same again after going back.
   The first half needs no page and is tested by tools/rewind-check.js; the second half is what the player sees. */
window.Rewind = (() => {
  if (window.Mirror && Mirror.on) return { on: false }; // the first window keeps the shift
  const EVERY = 30, MAX = 180, RING = 8, HN = PL.HN;
  const SKIP = new Set(['def', 'src', 'listeners']); // the assignment itself never changes
  const mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // ---------- chance belongs to the plant ----------
  const real = Math.random, mix = (a, b) => { let x = Math.imul((a ^ b) + 0x9E3779B9 | 0, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); return (x ^ x >>> 16) | 0; };
  const dice = () => { const S = PL.S, a = S._rs = S._rs + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let inside = false; const adv = PL.advance;
  PL.advance = function () {
    const S = PL.S; if (S._seed == null) S._rs = S._seed = real() * 4294967296 | 0;
    const m = Math.random; Math.random = dice; inside = true; try { return adv.apply(this, arguments); } finally { Math.random = m; inside = false; }
  };

  // ---------- checkpoints ----------
  const leaf = v => v === null || typeof v !== 'object' || typeof v.nodeType === 'number';
  function snap(S, r, prev) { // prev: an earlier checkpoint of the same shift, whose unchanged parts are shared
    const old = prev ? prev.n : null, n = new Map(), todo = [S, r];
    const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !(a[i] !== a[i] && b[i] !== b[i])) return false; return true; };
    while (todo.length) {
      const o = todo.pop(); if (n.has(o)) continue; let k = null, v;
      if (ArrayBuffer.isView(o)) { if (o.length === HN) continue; v = o.slice(); } // the trend history is a ring and is dealt with on its own
      else if (Array.isArray(o)) v = o.slice(); else if (o instanceof Map) { k = [...o.keys()]; v = [...o.values()]; } else if (o instanceof Set) v = [...o];
      else { k = Object.keys(o); v = new Array(k.length); for (let i = 0; i < k.length; i++) v[i] = o[k[i]]; }
      const w = old && old.get(o); n.set(o, w && same(w.v, v) && (!k || same(w.k, k)) ? w : { k: k && w && same(w.k, k) ? w.k : k, v });
      if (!ArrayBuffer.isView(o)) for (let i = 0; i < v.length; i++) if (!leaf(v[i]) && !(k && SKIP.has(k[i])) && !n.has(v[i])) todo.push(v[i]);
    }
    return { t: S.t, hi: S.hi, S, r, n };
  }
  function put(c) { // back into the very same objects
    const hi = Math.max(c.top || 0, c.S.hi);
    for (const [o, { k, v }] of c.n) {
      if (ArrayBuffer.isView(o)) o.set(v); else if (Array.isArray(o)) { o.length = v.length; for (let i = 0; i < v.length; i++) o[i] = v[i]; }
      else if (o instanceof Map) { o.clear(); k.forEach((q, i) => o.set(q, v[i])); } else if (o instanceof Set) { o.clear(); v.forEach(q => o.add(q)); }
      else { const has = new Set(k); for (const q of Object.keys(o)) if (!has.has(q)) delete o[q]; for (let i = 0; i < k.length; i++) o[k[i]] = v[i]; }
    }
    const S = c.S, blank = a => { for (let j = c.hi; j < Math.min(hi, c.hi + HN); j++) a[j % HN] = NaN; }; // what was recorded after this moment has not happened yet
    for (const t of Object.values(S.tags)) blank(t.h); for (const q of Object.values(S.ctl)) { blank(q.sph); blank(q.oph); }
    S.acc = 0;
  }

  let cps = [], ring = [], cur = null, top = 0; // cur: the shift the checkpoints belong to
  const drop = () => { cps = []; ring = []; cur = null; top = 0; };
  const busy = r => r && !r.done && !r.practice && r === cur && cps.S === PL.S;
  function begin(r) { drop(); cur = r; cps.S = PL.S; }
  function keep(c, move) { if (cps.length && c.t <= cps[cps.length - 1].t) return; c.move = !!move; cps.push(c); if (cps.length > MAX) { let k = 0; cps = Object.assign(cps.filter((q, i) => i < 2 || i > cps.length - 20 || q.move || (k++ & 1)), { S: cps.S }); if (cps.length > MAX) cps.splice(2, cps.length - MAX); } }
  const run = () => (window.APP ? APP.run : null) || Board.run;
  let sec = 0; const onSec = [];
  PL.on('sec', () => { // loaded last, so the marking of this second is done
    sec++; const S = PL.S; S._rs = mix(S._seed | 0, S.t * 4 | 0); if (S.settling) return; const r = run(); onSec.forEach(f => f(r));
    if (r && !r.done && !r.practice && r !== cur && S.t < 1e9) begin(r); if (!busy(r)) return;
    const l = ring[ring.length - 1], gap = Math.max(1, S.speed / 5), due = !cps.length || S.t - cps[cps.length - 1].t >= EVERY; if (!due && l && S.t - l.t < gap) return;
    const c = snap(S, r, l || cps[cps.length - 1]); ring.push(c); if (ring.length > RING) ring.shift(); if (due) keep(c);
  });
  PL.on('log', () => { // a move of the player: keep the plant as it was a few seconds before
    const S = PL.S, g = S.log[S.log.length - 1]; if (inside || S.settling || !g || g.kind !== 'op' || !busy(run())) return;
    const before = S.t - Math.max(4, S.speed * 1.5); let c = null; for (const q of ring) if (q.t <= before) c = q; if (c || ring[0]) keep(c || ring[0], true);
  });
  PL.on('reset', drop);
  const at = t => { let c = cps[0]; for (const q of cps) if (q.t <= t + 0.01) c = q; return c; };
  function align() { const S = PL.S; for (let i = 0, n = sec; i < 8 && sec === n; i++) { S.paused = false; S.speed = 1; S.acc = 0; PL.advance(0.25); } S.paused = true; } // the plant records once a second: go back exactly on that beat
  function go(t, tag) { // tag: what marks the run as practice, plain data only
    const c = at(t); if (!c || PL.S !== c.S) return null; const r = c.r; r.done = true; align(); top = Math.max(top, PL.S.hi); c.top = top; put(c);
    r.done = false; r.fast = 0; if (tag) r.practice = tag; PL.S.paused = true; PL.S.speed = 1; return c;
  }

  // ---------- where the points went, and the moment behind each loss ----------
  const cmdsOf = q => String(q[1] || '').split(';').map(c => c.trim().split(/\s+/)).filter(c => c[1]);
  const nameOf = id => { const S = PL.S, o = S.ctl[id] || S.pmp[id] || S.vlv[id] || S.eq[id] || S.field[id] || {}; return String(o.desc || o.label || o.name || '').replace(/ \([^)]*\)$/, ''); };
  function cause(r, T) { // the move that was missing, or went the wrong way, before something broke at T
    const d = r.def, e = Math.max(0, ...r.evT.filter(t => t <= T)), M = (d.run || []).map(q => ({ t: q[0] - r.early, c: cmdsOf(q) })).filter(q => q.c.length && q.t <= T), mine = r.moves.filter(m => m.t <= T);
    const val = m => { const q = m && m.text.match(/(?:setpoint|output) (-?[\d.]+)/); return q ? +q[1] : null; }, on = id => mine.filter(m => m.text.startsWith(id + ' ') || m.text.includes(id));
    const look = (from, only) => {
      const last = {}; let best = null; const take = x => { if (!best || x.t < best.t) best = x; };
      for (const q of M) for (const [w, id, x] of q.c) {
        const set = w === 'sp' || w === 'op', v0 = id in last ? last[id] : w === 'sp' ? (r.pv0 || {})[id] : null; if (set) last[id] = +x; if (q.t < from || only && id !== only) continue;
        const L = on(id), l = L.filter(m => m.t <= q.t + 150), miss = () => take({ t: q.t - 20, kind: 'miss', w, id, desc: nameOf(id) }); if (!l.length) { miss(); continue; }
        const k = l.length - 1, v = val(l[k]), go = v0 == null ? 0 : +x - v0, p = k && val(l[k - 1]) != null ? val(l[k - 1]) : v0; if (!set || v == null || !go || w === 'op' && !/ output /.test(l[k].text)) continue;
        if ((v - v0) * go <= 0) (v - p) * go < 0 ? take({ t: l[k].t - 5, kind: 'move', id, text: l[k].text }) : miss(); else if (Math.abs(v - v0) > 1.6 * Math.abs(go) && Math.abs(v - +x) > 0.03 * ((PL.S.ctl[id] || {}).hi - (PL.S.ctl[id] || {}).lo || 1e9)) take({ t: l[k].t - 5, kind: 'move', id, text: l[k].text });
      } return best;
    };
    let best = r.evT.filter(t => t <= T).length > 1 ? look(e - 30) : look(0); if (best && best.id) best = look(0, best.id) || best; best = best || look(0); if (best) return best; // after the last trouble, unless the same control was already wrong before it
    const ids = new Set(M.flatMap(q => q.c.map(c => c[1]))), odd = mine.filter(m => m.t >= Math.max(e, T - 600) && ![...ids].some(id => m.text.includes(id))).pop(); if (odd) return { t: odd.t - 5, kind: 'move', text: odd.text };
    const near = M.filter(q => q.t >= e - 30 && q.t > T - 900).pop(); if (near) return { t: near.t - 20, kind: 'late', id: near.c[0][1], desc: nameOf(near.c[0][1]) };
    return e ? { t: e - 5, kind: 'event' } : { t: T - 180, kind: 'before' };
  }
  function moments(r, G) { // 1 to 3 of them, the most expensive first
    const d = r.def, S = PL.S, end = S.t, L = [], put1 = (p, x, what) => { if (p > 0 && x) L.push({ p, x: Object.assign({ what }, x) }); };
    const why = k => (G.cats.find(c => c.k === k) || { why: [] }).why, first = re => d.obj.findIndex((o, i) => r.st[i] === 'bad' && (!re || re(o, i)));
    const goal = i => { const o = d.obj[i]; return o ? { x: cause(r, r.broke[i] ?? end), what: o.t, t: r.broke[i] ?? end } : null; }, trip = () => { const q = S.trips.find(q => !r.evT.some(t => q.t >= t && q.t <= t + (d.grace || 6))) || S.trips[0]; return q ? { x: cause(r, q.t), what: q.desc, t: q.t } : null; };
    const add = (p, g) => g && put1(p, Object.assign({}, g.x, { hit: g.t }), g.what), big = () => r.big[0] && { x: { t: r.big[0].t - 8, kind: 'big', id: r.big[0].id }, what: `Big step on ${r.big[0].id}`, t: r.big[0].t };
    for (const [p, t] of why('goal')) { const i = d.obj.findIndex((o, k) => r.st[k] === 'bad' && t.startsWith(o.t)); if (i >= 0) add(p, goal(i)); }
    for (const [p, t] of why('call')) { const c = r.calls.find(c => t.endsWith(c.c.q)); if (c && c.at != null) add(p, { x: { t: c.at - 5, kind: 'call' }, what: c.c.q, t: c.at }); }
    for (const [p, t] of why('resp')) if (/^(First move|Trouble|No moves)/.test(t)) add(p, { x: r.evT.length ? { t: r.evT[0] - 5, kind: 'event' } : cause(r, end), what: t, t: r.evT[0] ?? end });
    for (const [p, t] of why('stab')) if (/trip/.test(t)) add(p, trip()); else { const a = [...r.alm.values()].filter(a => !a.given && a.prio === 1 && a.t > 0)[0]; if (a) add(p, { x: cause(r, a.t), what: a.desc, t: a.t }); }
    for (const [p, t] of why('work')) if (/big step/i.test(t)) add(p, big()); else if (/^Nobody/.test(t)) add(p, { x: r.evT.length ? { t: r.evT[0] - 5, kind: 'event' } : cause(r, end), what: t, t: end });
    for (const [t, p] of G.pen) {
      if (/^Main /.test(t)) add(p, goal(0)); else if (/^A trip/.test(t)) add(p, trip() || goal(first((o, i) => i && o.k === 'keep'))); else if (/^Job not/.test(t)) add(p, goal(first((o, i) => i && o.k === 'reach'))); else if (/^Wrong order/.test(t)) add(p, goal(first(o => o.hard)));
      else if (/^A limit stayed/.test(t)) add(p, goal(d.obj.reduce((a, o, i) => i && o.k === 'keep' && r.st[i] === 'bad' && (a < 0 || r.out[i] > r.out[a]) ? i : a, -1))); else if (/^Plant not/.test(t)) add(p, goal(first(o => o.k === 'end'))); else if (/very big/.test(t)) add(p, big());
      else if (/shut down and not/.test(t)) { const m = r.moves.find(m => t.includes(m.text.split(' ')[0]) && /stop command|setpoint|output/.test(m.text)); if (m) add(p, { x: { t: m.t - 5, kind: 'move', text: m.text }, what: t.replace(/: score.*/, ''), t: end }); }
      else if (/^(None of|No moves)/.test(t)) add(p, { x: cause(r, end), what: t.replace(/: score.*/, ''), t: end }); else if (/^A top-priority/.test(t)) { const a = [...r.alm.values()].filter(a => !a.given && a.prio === 1 && a.t > 0)[0]; if (a) add(p, { x: cause(r, a.t), what: a.desc, t: a.t }); }
    }
    const out = []; L.sort((a, b) => b.p - a.p);
    for (const { p, x } of L) { const c = at(Math.max(0, x.t)); if (!c) continue; const m = out.find(m => Math.abs(m.t - c.t) < 45); if (m) { m.p += p; if (c.t < m.t) { m.t = c.t; } if (!m.what.includes(x.what)) m.what.push(x.what); } else out.push({ t: c.t, p, x, what: [x.what] }); }
    out.sort((a, b) => b.p - a.p); return out.filter((m, i) => i === 0 || m.p >= 4).slice(0, 3).map(m => ({ t: m.t, p: Math.round(m.p), text: say(m.x), what: m.what[0].replace(/ \((?:broken|left|aim)[^)]*\)$/, '') }));
  }
  const say = x => {
    const d = x.desc && x.desc !== x.id ? /^[A-Z][a-z]/.test(x.desc) ? x.desc[0].toLowerCase() + x.desc.slice(1) : x.desc : '', nm = !d || !x.id ? x.id : d.includes(x.id) ? d : `${x.id} (${d})`, need = { start: 'had to start', stop: 'had to stop', open: 'had to open', close: 'had to close', reset: 'had to be reset', act: 'needed you' }[x.w] || 'had to move';
    return x.kind === 'miss' ? x.w === 'call' ? `before the outside crew was needed: ${d || x.id}` : `before ${nm} ${need}` : x.kind === 'late' ? `before the move on ${nm}` : x.kind === 'move' ? `before your move: ${x.text}` : x.kind === 'big' ? `before the big step on ${x.id}` : x.kind === 'call' ? 'before a decision' : x.kind === 'event' ? 'just before the trouble' : 'three minutes before it went wrong';
  };
  // what came next in the first run
  const story = r => { const T = PL.S.t, L = r.log.map(x => ({ t: x.t, k: x.k, text: x.text })).concat(PL.S.trips.map(q => ({ t: q.t, k: 'trip', text: 'Trip: ' + q.desc })), r.def.obj.map((o, i) => o.k !== 'keep' && r.st[i] === 'bad' && { t: T, k: 'miss', text: o.t }).filter(Boolean)).filter(x => x.t >= 0).sort((a, b) => a.t - b.t); return { T, L }; };
  function next(st, t) {
    const L = st.L.filter(x => x.t > t + 1 && (/^(event|alarm|trip|miss)$/.test(x.k) || x.k === 'bad' && /^Limit/.test(x.text))), a = L[0]; if (!a) return 'Nothing broke after this point the first time.';
    const nm = x => x.k === 'event' ? x.text : x.k === 'alarm' ? `the alarm “${x.text}”` : x.k === 'trip' ? x.text.replace(/^Trip: /, 'a trip, “') + '”' : x.k === 'miss' ? `the shift ends without “${x.text}”` : x.text.replace(/^Limit broken: /, 'the limit “') + '” is broken';
    const b = a.k === 'event' && L.find(x => x.k !== 'event' && x.t > a.t + 5), end = b || a, moved = st.L.some(x => x.k === 'move' && x.t > t + 1 && x.t < end.t), put = x => `${nm(x)} in ${mmss(x.t - t)}`;
    return `${moved ? 'If you play it the same way' : 'If nothing changes'}: ${put(a)}${b ? `, then ${put(b)}` : ''}.`;
  }
  const api = { snap, put, go, at, moments, next, story, mmss, onSec, get on() { const r = run(); return !!(r && r.practice); }, get list() { return cps; }, get shift() { return cur; }, ghost() {}, back() {} };
  return api;
})();

// ---------- what the player sees: a block in the debrief, the way back, and the practice result ----------
(() => {
  if (!window.APP || !Rewind.go || !document.body || !document.head) return;
  const $ = i => document.getElementById(i), esc = APP.esc, { mmss } = Rewind, clamp = PL.clamp;
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../engine/rewind.css'; document.head.append(l); }
  let F = null; // the first run: what happened, its marks, its trends and the moments worth going back to
  let sel = 0;  // the point chosen on the time line
  const held = on => { try { Profile.hold(on); } catch (e) { console.error(e); } }; // the record of the player stands still during practice

  // ---------- the block ----------
  const tags = t => esc(t).replace(/\b[A-Z]{1,5}-\d{3}[A-Z]?\b/g, '<span class="rw-tg">$&</span>'); // a tag stays on one line
  const col = p => p >= 75 ? '#3ecf6e' : p >= 65 ? '#f2c200' : '#ff9a5c';
  function block() {
    const T = F.st.T, X = t => (clamp(t / T, 0, 1) * 100).toFixed(2) + '%', tick = (re, cl) => F.st.L.filter(x => re(x)).map(x => `<i class="${cl(x)}" style="left:${X(x.t)}"></i>`).join('');
    const lost = tick(x => x.k === 'trip' || x.k === 'miss' || x.k === 'bad' && !/^Big/.test(x.text), x => x.k === 'trip' ? 'trip' : 'bad'), alm = tick(x => x.k === 'alarm' || x.k === 'event', x => x.k), mv = tick(x => x.k === 'move', () => 'move');
    const n = F.mom.length, has = c => [lost, alm].some(q => q.includes(`class="${c}"`));
    return `<section class="rw" id="rw"><h3>Rewind</h3><p>${n ? `Go back to ${n === 1 ? 'the moment' : 'a moment'} that cost you points and play on from there. The plant is exactly as it was.` : 'Go back to any point and play on from there. The plant is exactly as it was.'}</p>
      ${n ? `<div class="rw-m">${F.mom.map((m, i) => `<button type="button" data-rw="pick" data-t="${m.t}" aria-pressed="false"><time>${mmss(m.t)}</time><span><b>${tags(m.text)}</b><small>${tags(m.what)}</small></span><em>−${m.p}</em></button>`).join('')}</div>` : ''}
      <div class="rw-t" id="rwT" role="slider" tabindex="0" aria-label="Moment to go back to" aria-valuemin="0" aria-valuemax="${Math.round(T)}"><div class="rw-l"><small>Lost</small><div>${lost}</div></div><div class="rw-l"><small>Alarms</small><div>${alm}</div></div><div class="rw-l"><small>Moves</small><div>${mv}</div></div><div class="rw-c"><u></u><b></b></div></div>
      <div class="rw-x"><span>0:00</span><span>${mmss(T / 2)}</span><span>${mmss(T)}</span></div>
      <p class="rw-k">${has('bad') ? '<span class="bad">goal or decision lost</span>' : ''}${has('trip') ? '<span class="trip">trip</span>' : ''}${has('event') ? '<span class="event">trouble</span>' : ''}${has('alarm') ? '<span class="alarm">alarm</span>' : ''}${mv ? '<span class="move">your move</span>' : ''}</p>
      <p class="rw-n" id="rwN" aria-live="polite"></p><button type="button" class="pri rw-go" data-rw="go"></button><p class="note rw-f">Practice only: it does not change your best score, rank or profile.</p></section>`;
  }
  function pick(t, exact) {
    const c = Rewind.at(t), e = $('rwT'); if (!c || !e) return; sel = c.t; const p = clamp((exact ? c.t : t) / F.st.T, 0, 1) * 100, q = e.querySelector('.rw-c');
    q.style.setProperty('--p', p + '%'); q.querySelector('b').textContent = mmss(c.t); q.classList.toggle('lt', p < 8); q.classList.toggle('rt', p > 92); e.setAttribute('aria-valuenow', Math.round(c.t)); e.setAttribute('aria-valuetext', mmss(c.t));
    document.querySelectorAll('.rw-m button').forEach(b => b.setAttribute('aria-pressed', Math.abs(+b.dataset.t - c.t) < 0.5)); $('rwN').innerHTML = tags(Rewind.next(F.st, c.t)); document.querySelector('.rw-go').textContent = `Rewind to ${mmss(c.t)}`;
  }
  function show(where) { // into the debrief that is open
    const mb = $('modalBody'); if (!mb || !F || !Rewind.list.length) return; const d = document.createElement('div'); d.innerHTML = block(); const n = d.firstElementChild; where(mb, n); pick(F.mom.length ? F.mom[0].t : F.st.T / 2, true);
  }
  document.addEventListener('arena:result', ev => {
    const r = APP.run, d = ev.detail; if (!r || r.practice || !d || !Array.isArray(d.cats) || r !== Rewind.shift || !Rewind.list.length) return;
    if (!d.repeat || !F || F.r !== r) try { const G = { score: d.score, cats: d.cats, pen: penOf(d), flat: d.pen }; F = { r, G, st: Rewind.story(r), mom: Rewind.moments(r, G), ser: series(r), marks: r.st.slice() }; } catch (e) { console.error('rewind', e); F = null; }
    show((mb, n) => { const a = d.score < 65 && mb.querySelector('.f1l') || mb.querySelector('.bd-l') || mb.querySelector('.mbtns'); a ? a.after(n) : mb.append(n); });
  });
  const penOf = d => { const c = new Set(d.cats.flatMap(k => k.why.map(w => w[1] + w[0]))); return d.pen.filter(p => !c.has(p[0] + p[1])); }; // the ceilings, without what the five parts already list
  function series(r) { const S = PL.S, o = {}, n = Math.min(PL.HN - 2, Math.ceil(S.t)), u = r.def.unit; for (const t of Object.values(S.tags)) if (t.unit === u || r.tags.includes(t.id)) o[t.id] = Float32Array.from(PL.series(t.h, n)); return { t0: S.t - n, n, v: o }; }

  // ---------- going back ----------
  function back(t) {
    if (!F || PL.S !== F.r_S && F.r_S) { APP.toast('This shift is no longer in memory. Start it again to use Rewind.'); return; }
    F.r_S = PL.S; held(true); const tag = { at: 0, first: { score: F.G.score, cats: F.G.cats, flat: F.G.flat, st: F.marks, T: F.st.T } }, c = Rewind.go(t, tag);
    if (!c) { APP.toast('This moment is no longer in memory.'); return; } tag.at = c.t; mark(); APP.closeModal(); if (location.hash !== '#control') location.hash = 'control'; APP.refresh(); const S = PL.S, r = APP.run, lost = r.def.obj.filter((o, i) => r.st[i] === 'bad'), al = Object.values(S.alarms).filter(a => a.active).length;
    APP.modal(`<p class="rw-p">Practice · does not count</p><h2 class="rw-h">Back at ${mmss(c.t)}</h2><p class="rw-n">${tags(Rewind.next(F.st, c.t))}</p><p>The plant is paused, exactly as it was: ${al === 1 ? 'one alarm' : al ? al + ' alarms' : 'no alarms'}, ${mmss(r.def.limit - S.t)} left on the clock.${lost.length ? ` ${lost.length === 1 ? 'One goal was' : lost.length + ' goals were'} already lost by then.` : ''} A thin white line on the trend shows your first run.</p><div class="mbtns"><button class="pri" data-m="bd-go">Press play</button><button data-m="bd-back">Look at the board first</button></div>`, 'call');
  }
  const mark = () => { document.body.classList.toggle('practice', Rewind.on); if (!APP.run) held(false); }; // left without a new shift: the record goes on

  // ---------- the result of a practice run ----------
  Rewind.finish = r => { // called by finishScn in place of the graded debrief: nothing is stored and no result is announced
    document.dispatchEvent(new CustomEvent('arena:end')); const G = Board.grade(r), A = r.practice.first, d = r.def, up = G.score - A.score, mine = !!(F && F.r === r && Rewind.list.length);
    const base = t => String(t).replace(/ \((broken|left)[^)]*\)$|: score capped.*$/, '').replace(/[\d:]+/g, '#'), was = A.flat.map(x => [base(x[0]), x[1], x[0]]), now = G.flat.map(x => [base(x[0]), x[1], x[0]]);
    const diff = (P, Q) => { const out = []; for (const [k, p, t] of P) { const o = out.find(x => x.k === k); if (o) o.p += p; else out.push({ k, p, t }); } for (const o of out) o.p -= Q.filter(x => x[0] === k(o)).reduce((a, x) => a + x[1], 0); return out.filter(o => o.p > 0).sort((a, b) => b.p - a.p).slice(0, 5); }, k = o => o.k;
    const won = diff(was, now), lost = diff(now, was), full = Board.debriefHtml(r, G, null, ''), rest = full.slice(full.indexOf('<h3>Goals</h3>')).replace(/<details class="bd-d" open>/, '<details class="bd-d">').replace(/<button class="mlink" data-m="list">.*$/, '');
    const list = (h, L, s, c) => L.length ? `<h3>${h}</h3><ul class="bd-p ${c}">${L.map(o => `<li><span>${esc(o.t.replace(/: score capped at.*/, ''))}</span><b>${s}${o.p}</b></li>`).join('')}</ul>` : '';
    APP.modal(`<p class="rw-p">Practice · does not count</p><p class="note">${esc(d.title)} · from ${mmss(r.practice.at)} to ${mmss(PL.S.t)}</p>
      <div class="rw-v"><div><small>First run</small><b style="color:${col(A.score)}">${A.score}</b></div><i aria-hidden="true">→</i><div><small>This time</small><b style="color:${col(G.score)}">${G.score}</b></div><em class="${up > 0 ? 'up' : ''}">${up > 0 ? '+' + up : up < 0 ? '−' + -up : 'Same score'}</em></div>
      <p>${up > 0 ? `Going back to ${mmss(r.practice.at)} saved ${up} point${up === 1 ? '' : 's'}.${G.score >= 65 && A.score < 65 ? ' That would have been a pass.' : ''} Now do it in a full shift, where it counts.` : up < 0 ? 'This one went worse than the first. Go back and try another way.' : G.score >= 90 ? 'Both runs were clean.' : 'What you changed did not move the score. Try an earlier moment.'}</p>
      <div class="mbtns">${mine && up <= 0 ? `<button class="pri" data-rw="again">Rewind to ${mmss(r.practice.at)} again</button><button data-m="retry">Full shift for a real score</button>` : `<button class="pri" data-m="retry">Full shift for a real score</button>${mine ? `<button data-rw="again">Rewind to ${mmss(r.practice.at)} again</button>` : ''}`}</div>
      ${chart(r)}${list('What the change saved', won, '+', 'won')}${list('What it cost this time', lost, '−', '')}<span id="rwAt"></span>${rest}<button class="mlink" data-m="list">All assignments</button>`, 'done');
    if (mine) show((mb, n) => $('rwAt').replaceWith(n)); mark();
  };
  function chart(r) { // the reading the main goal is about, both runs on one time line
    if (!F || F.r !== r) return ''; const S = PL.S, id = r.tags.find(q => F.ser.v[q]), t = id && S.tags[id]; if (!t) return ''; const T = Math.max(S.t, F.st.T), W = 600, H = 120, n2 = Math.min(PL.HN - 2, Math.ceil(S.t)), a = F.ser.v[id], b = PL.series(t.h, n2), at = r.practice.at;
    const P = [...a].map((v, i) => [F.ser.t0 + i, v]), Q = b.map((v, i) => [S.t - n2 + i, v]).filter(q => q[0] >= at - 1), all = P.concat(Q).map(q => q[1]).filter(v => v === v); if (all.length < 4) return ''; let lo = Math.min(...all), hi = Math.max(...all); const m = (t.hi - t.lo) * 0.04; if (hi - lo < m) { const c = (hi + lo) / 2; lo = c - m / 2; hi = c + m / 2; } const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    const line = L => { const s = Math.max(1, Math.ceil(L.length / 300)); return L.filter((q, i) => (i % s === 0 || i === L.length - 1) && q[1] === q[1]).map(q => `${(q[0] / T * W).toFixed(1)},${(H - (q[1] - lo) / (hi - lo) * H).toFixed(1)}`).join(' '); };
    return `<h3>Both runs</h3><div class="rw-g"><p><b>${esc(id)}</b> ${esc(t.desc.replace(/ \([^)]*\)$/, ''))}, ${esc(t.eu)}</p><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(id)} in the first run and this time"><polyline class="a" points="${line(P)}"/><polyline class="b" points="${line(Q)}"/><line x1="${at / T * W}" x2="${at / T * W}" y1="0" y2="${H}"/></svg><div class="rw-x"><span>0:00</span><span>${mmss(T / 2)}</span><span>${mmss(T)}</span></div><p class="rw-k"><span class="ga">first run</span><span class="gb">this time</span><span class="gc">where you went back</span></p></div>`;
  }
  // the first run behind the pens of the trend, called by drawTrend for each pen
  Rewind.ghost = (x, id, n, sc, L, w) => {
    if (!F || !Rewind.on || F.r !== APP.run) return; const v = F.ser.v[id]; if (!v) return; const end = PL.S.t, off = Math.round(end - n + 1 - F.ser.t0), top = sc(1e12), low = sc(-1e12); x.save(); x.strokeStyle = 'rgba(232,238,251,.55)'; x.lineWidth = 1.2; x.beginPath(); let m = false;
    for (let k = Math.max(0, Math.round(APP.run.practice.at - end + n - 1)); k < n; k++) { const q = v[k + off]; if (q == null || q !== q || sc(q) === top || sc(q) === low) { m = false; continue; } const px = L + w * k / (n - 1), py = sc(q); m ? x.lineTo(px, py) : x.moveTo(px, py); m = true; } x.stroke(); x.restore();
  };

  // ---------- presses ----------
  document.addEventListener('click', e => { const b = e.target.closest('[data-rw]'); if (!b) return; const w = b.dataset.rw; if (w === 'pick') pick(+b.dataset.t, true); else if (w === 'go') back(sel); else if (w === 'again') back(APP.run.practice.at); });
  let drag = false; const to = e => { const b = $('rwT').querySelector('.rw-l div').getBoundingClientRect(); pick(clamp((e.clientX - b.left) / b.width, 0, 1) * F.st.T); };
  document.addEventListener('pointerdown', e => { if (F && e.target.closest('#rwT')) { drag = true; to(e); } }); document.addEventListener('pointermove', e => { if (drag && $('rwT')) to(e); }); for (const v of ['pointerup', 'pointercancel']) document.addEventListener(v, () => { if (drag && $('rwT')) pick(sel, true); drag = false; });
  document.addEventListener('keydown', e => { if (e.target.id !== 'rwT' || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const L = Rewind.list, i = L.indexOf(Rewind.at(sel)); pick(L[clamp(i + (e.key === 'ArrowLeft' ? -1 : 1), 0, L.length - 1)].t, true); });
  Rewind.back = () => { if (Rewind.on) held(true); mark(); }; // a practice run that came back after a reload is still practice
  PL.on('reset', () => { F = null; held(false); setTimeout(mark, 0); }); setInterval(mark, 700); Rewind.back();
})();
