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
  function cause(r, T) { // the move that was missing, or went the wrong way, before something broke at T
    const d = r.def, e = Math.max(0, ...r.evT.filter(t => t <= T)), M = (d.run || []).map(q => ({ t: q[0] - r.early, c: cmdsOf(q) })).filter(q => q.c.length && q.t <= T), mine = r.moves.filter(m => m.t <= T);
    const val = m => { const q = m.text.match(/(?:setpoint|output) (-?[\d.]+)/); return q ? +q[1] : null; }, on = id => mine.filter(m => m.text.startsWith(id + ' ') || m.text.includes(id));
    const last = {}; let best = null; const take = x => { if (!best || x.t < best.t) best = x; };
    for (const q of M) for (const [w, id, x] of q.c) {
      const c = PL.S.ctl[id], v0 = id in last ? last[id] : w === 'sp' ? (r.pv0 || {})[id] : null; if (w === 'sp' || w === 'op') last[id] = +x; if (q.t < e - 30) continue;
      const L = on(id); if (!L.length || L.every(m => m.t > q.t + 150)) { take({ t: q.t - 20, kind: 'miss', id, desc: (c || PL.S.pmp[id] || PL.S.vlv[id] || PL.S.eq[id] || PL.S.field[id] || {}).desc || (PL.S.field[id] || PL.S.eq[id] || {}).label || '' }); continue; }
      if (w === 'sp' && v0 != null && +x !== v0) { const bad = L.find(m => { const v = val(m); return / setpoint /.test(m.text) && v != null && (v - v0) * (+x - v0) < 0; }); if (bad) take({ t: bad.t - 5, kind: 'move', text: bad.text }); }
    }
    if (best) return best;
    const ids = new Set(M.flatMap(q => q.c.map(c => c[1]))), odd = mine.filter(m => m.t >= Math.max(e, T - 600) && ![...ids].some(id => m.text.includes(id))).pop(); if (odd) return { t: odd.t - 5, kind: 'move', text: odd.text };
    const near = M.filter(q => q.t >= e - 30 && q.t > T - 900).pop(); if (near) return { t: near.t - 20, kind: 'late', id: near.c[0][1], desc: (PL.S.ctl[near.c[0][1]] || {}).desc || '' };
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
    out.sort((a, b) => b.p - a.p); return out.filter((m, i) => i === 0 || m.p >= 4).slice(0, 3).map(m => ({ t: m.t, p: Math.round(m.p), text: say(m.x), what: m.what[0], more: m.what.length - 1 }));
  }
  const say = x => { const who = x.desc ? `${x.desc.replace(/ \([^)]*\)$/, '')} (${x.id})` : x.id; return x.kind === 'miss' ? `before ${who} had to move` : x.kind === 'late' ? `before the move on ${who}` : x.kind === 'move' ? `before your move: ${x.text}` : x.kind === 'big' ? `before the big step on ${x.id}` : x.kind === 'call' ? 'before the decision' : x.kind === 'event' ? 'just before the trouble' : 'three minutes before it broke'; };
  // what came next in the first run
  const story = r => { const L = r.log.map(x => ({ t: x.t, k: x.k, text: x.text })).concat(PL.S.trips.map(q => ({ t: q.t, k: 'trip', text: 'Trip: ' + q.desc }))).filter(x => x.t >= 0).sort((a, b) => a.t - b.t); return { T: PL.S.t, L }; };
  function next(st, t) {
    const L = st.L.filter(x => x.t > t + 1 && (x.k === 'event' || x.k === 'alarm' || x.k === 'trip' || x.k === 'bad' && /^Limit/.test(x.text))), a = L[0]; if (!a) return 'Nothing broke after this point the first time.';
    const nm = x => x.k === 'event' ? x.text : x.k === 'alarm' ? `alarm “${x.text}”` : x.text.replace(/^Limit broken: /, 'limit broken, “') + (x.k === 'bad' ? '”' : ''), b = a.k === 'event' && L.find(x => x.k !== 'event'), last = b || a, moved = st.L.some(x => x.k === 'move' && x.t > t + 1 && x.t < last.t);
    return `${moved ? 'If you play it the same way' : 'If nothing changes'}: ${nm(a)} in ${mmss(a.t - t)}${b ? `, then ${nm(b)} in ${mmss(b.t - t)}` : ''}.`;
  }
  const api = { snap, put, go, at, moments, next, story, mmss, onSec, get on() { const r = run(); return !!(r && r.practice); }, get list() { return cps; }, get shift() { return cur; }, ghost() {}, back() {} };
  return api;
})();
