/* Operator Arena board scenarios: the rules that run and grade an assignment, shared by every map (Portline included).
   Loaded after a map's content.js and calls.js, before app.js. No DOM in here except the HTML strings it returns.

   What an assignment (def) can carry on top of id/title/brief/obj/events/steps/hint:
     calls  [{ at, need, q, o: ['right answer', ['wrong answer', 'why it is wrong'], ...], why, by }]   a decision the board operator has to make (need: only asked once this is true, for questions that follow a move)
     crew   [[fieldTaskId, t]]   the outside crew is already on this job and reports done at plant time t; the player runs the board meanwhile
     after  S => html      an extra block in the debrief, above the points
     unsafe () => n        points off the safety figure in the debrief, for what a trip or an alarm does not show
     run    [[t, 'commands', 'what and why']]   a model run: shown in the debrief and replayed by the tests
     In the text of a decision {TAG} is the live reading, {CTL.op} the output of a controller and {alarms} the number of standing alarms, all taken at the moment it is asked.
     hold   seconds the plant has to stay steady after the last goal (default 180)
     full   true = always play to the time limit
     man    [controller ids that may be left in MAN]
     off    [controller and machine ids that may end the shift shut down, because shutting down is the job]
     grace  seconds after an event in which trips and critical alarms are part of the event itself (a shift that starts with a trip)
     hard   on a goal: an order of work or a ramp that has to be right the first time. Breaking it earns nothing back and caps the score at 74
     par    { crit, p1 } = critical alarms, and share of the shift with a top alarm, that even a perfect run gets
     ramp   false = no check on step size (otherwise taken from the model run)
     board  true = one of the multi-stage board scenarios */
window.Board = (() => {
  const S = () => PL.S, esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const CATS = [['goal', 'Goals', 45], ['call', 'Decisions', 20], ['resp', 'Response', 15], ['stab', 'Stability', 10], ['work', 'Board work', 10]];
  let R = null;

  // ---------- content: attach the decisions and model runs to the assignments, add the board scenarios ----------
  function attach() {
    const C = window.CONTENT, K = window.CALLS; if (!C || !K) return;
    for (const d of C.SCN) Object.assign(d, K.on[d.id] || {});
    C.SCN.unshift(...(K.add || []).map(d => Object.assign({ board: true }, d)));
    C.SCN.sort((a, b) => (b.guided && b.level === 1 ? 1 : 0) - (a.guided && a.level === 1 ? 1 : 0)); // the first guided shift stays on top
  }

  const faultName = f => { const m = String(f).match(/fault\('(\w+)', '([\w-]+)'\)/), x = m && PL.U[m[1]] && PL.U[m[1]].faults.find(q => q.id === m[2]); return x ? x.label : null; };

  // ---------- the run ----------
  const keyTags = d => { const out = []; for (const o of d.obj) for (const m of String(o.f).matchAll(/\bg\('([\w-]+)'\)/g)) if (S().tags[m[1]] && !out.includes(m[1])) out.push(m[1]);
    for (const id of (PL.U[d.unit] || {}).kpis || []) if (out.length < 4 && S().tags[id] && !out.includes(id)) out.push(id); return out; };
  const shuffle = (n, seed) => { const a = [...Array(n).keys()]; let x = seed; for (let i = n - 1; i > 0; i--) { x = (x * 1103515245 + 12345) & 0x7fffffff; const j = x % (i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
  function start(def, vary, fixed) { // vary: the page moves the trouble a little earlier on some attempts and reshuffles the answers, so a replay is not a memory test
    const ev0 = ((def.events || [])[0] || [])[0], early = fixed != null ? fixed : vary && !def.track && !def.steps && ev0 >= 45 ? Math.floor(Math.random() * 26) : 0;
    if (early) def = Object.assign({}, def, { events: def.events.map(e => [e[0] - early, e[1], e[2] || faultName(e[1])]), crew: (def.crew || []).map(c => [c[0], c[1] - early]), calls: (def.calls || []).map(c => typeof c.at === 'number' && c.at > ev0 ? Object.assign({}, c, { at: c.at - early }) : c) });
    const salt = vary ? Math.floor(Math.random() * 1e6) : 0;
    R = {
      def, st: def.obj.map(() => null), broke: def.obj.map(() => null), out: def.obj.map(() => 0), step: 0, hint: false, done: false, ev: (def.events || []).map(() => false),
      calls: (def.calls || []).map((c, i) => ({ c, at: null, tries: [], t: null, order: shuffle(c.o.length, def.id.length * 31 + def.title.length * 7 + i * 13 + 5 + salt) })),
      early, crew: (def.crew || []).map(([id, t]) => ({ id, t, done: false })), moves: [], log: [], alm: new Map(), evT: [], mode0: {}, free: { trips: 0, crit: 0 }, grace: null, p1: 0, held: 0, tags: [...new Set([...(def.watch || []).filter(id => S().tags[id]), ...keyTags(def)])],
    };
    R.ramp = def.ramp === false ? [] : ramps(def); R.big = [];
    for (const c of Object.values(S().ctl)) R.mode0[c.id] = c.mode;
    R.pv0 = {}; for (const c of Object.values(S().ctl)) R.pv0[c.id] = S().tags[c.pv].v;
    R.run0 = Object.values(S().pmp).filter(p => p.run).map(p => p.id);
    note(0, 'start', 'You take the board');
    return R;
  }
  // Where the model run goes up or down in patient steps (90 s or more apart), a step more than one and a half times as big counts as a jump.
  function ramps(d) {
    const T = {}; for (const [t, cmds] of d.run || []) for (const c of cmds.split(';')) { const m = c.trim().match(/^(sp|op) (\S+) (-?[\d.]+)$/); if (m && S().ctl[m[2]]) (T[m[1] + ' ' + m[2]] ||= []).push([t, +m[3]]); }
    const out = []; for (const [k, L] of Object.entries(T)) { const [w, id] = k.split(' '), c = S().ctl[id]; for (const dir of [1, -1]) { let v = w === 'sp' ? c.sp : c.op, t = -1e9, n = 0, gap = 1e9, mx = 0; for (const [q, x] of L) { if ((x - v) * dir > 0) { n++; gap = Math.min(gap, q - t); t = q; mx = Math.max(mx, Math.abs(x - v)); } v = x; } if (n > 1 && gap >= 90) out.push({ id, w, dir, max: Math.max(mx * 1.5, 0.05 * (w === 'op' ? 100 : S().tags[c.pv].hi - (S().tags[c.pv].lo || 0))), h: [], mode: '' }); } }
    return out;
  }
  function watchRamps(r, s) {
    for (const q of r.ramp) {
      const c = s.ctl[q.id], on = q.w === 'op' ? c.mode === 'MAN' : c.mode === 'AUTO', v = q.w === 'op' ? c.op : c.sp; if (!on) { q.h = [[s.t, q.w === 'op' ? c.op : s.tags[c.pv].v]]; continue; }
      q.h.push([s.t, v]); while (q.h[0][0] < s.t - 45) q.h.shift();
      const from = q.h.find(x => (v - x[1]) * q.dir > q.max * 1.001); if (from && !r.evT.some(t => s.t >= t && s.t < t + 240 && [...r.alm.values()].some(a => a.t >= t - 1 && a.t <= s.t))) { const eu = q.w === 'op' ? '%' : s.tags[c.pv].eu, f = x => +x.toFixed(q.max < 5 ? 1 : 0); r.big.push({ id: q.id, t: s.t, x: Math.abs(v - from[1]) / q.max }); r.warn = `Big step on ${q.id}: ${f(from[1])} to ${f(v)} ${eu}. The plant follows better in steps of ${f(q.max)} at most.`; note(s.t, 'bad', r.warn); q.h = [[s.t, v]]; }
    }
  }
  const note = (t, k, text) => R.log.push({ t, k, text });
  let auto = false; const adv = PL.advance; PL.advance = function () { auto = true; try { return adv.apply(this, arguments); } finally { auto = false; } }; // whatever the plant logs while it steps is not a move of the player
  PL.on('log', () => { if (auto) return; const g = S().log[S().log.length - 1]; if (!R || R.done || !g || g.kind !== 'op' || S().settling || g._b) return; g._b = 1; R.moves.push({ t: g.t, text: g.text }); note(g.t, 'move', g.text); });

  // The outside crew works on its own clock in a board scenario, so asking again does not make the plant easier.
  const disp = PL.dispatch;
  PL.dispatch = function (a, b) { const id = b ?? a, w = R && !R.done && R.crew.find(x => x.id === id && !x.done); if (w) return `The outside crew is already on that job: about ${Math.max(1, Math.ceil((w.t - S().t) / 60))} min to go. Hold the plant from the board.`; return disp.apply(this, arguments); };

  const last = r => Math.max(0, ...(r.def.events || []).map(e => e[0]), ...r.crew.map(c => c.t));
  function fixd(v, d) { const r = v.toFixed(d); return /^-0(\.0*)?$/.test(r) ? r.slice(1) : r; }
  const live = t => t.replace(/\{([\w-]+)(\.op)?\}/g, (m, k, op) => { const s = S(), n = Object.values(s.alarms).filter(a => a.active).length; if (k === 'alarms') return n === 1 ? 'one alarm is' : n + ' alarms are'; const c = s.ctl[k], x = s.tags[k]; return op && c ? String(Math.round(c.op)) : x ? fixd(x.v, x.dec) : m; });
  const fill = c => Object.assign({}, c, { q: live(c.q), o: c.o.map(o => Array.isArray(o) ? o.map(live) : live(o)), why: live(c.why) });
  function tick(r) { // once per plant second; returns true when the assignment is over
    const d = r.def, s = S(); R = r;
    (d.events || []).forEach((e, i) => { if (!r.ev[i] && s.t >= e[0]) { r.ev[i] = true; const a = s.stats.trips, b = s.stats.crit; e[1](s); r.free.trips += s.stats.trips - a; r.free.crit += s.stats.crit - b; r.grace = { trips: s.stats.trips, until: s.t + (d.grace || 6), crit: s.stats.crit }; r.evT.push(s.t); note(s.t, 'event', e[2] || faultName(e[1]) || 'Something changes in the plant'); } });
    if (r.grace) { if (s.stats.crit > r.grace.crit) { r.free.crit += s.stats.crit - r.grace.crit; r.grace.crit = s.stats.crit; } if (s.stats.trips > r.grace.trips) { r.free.trips += s.stats.trips - r.grace.trips; r.grace.trips = s.stats.trips; } if (s.t >= r.grace.until) r.grace = null; } // nobody can beat an alarm that comes with the fault itself
    r.crew.forEach(c => { if (!c.done && s.t >= c.t) { c.done = true; const f = s.field[c.id], m = f && f.act ? f.act(s) : 'Done.'; s.done[c.id] = s.t; PL.log('radio', m || 'Done.', 'Outside crew'); note(s.t, 'crew', m || 'Done.'); } });
    d.track?.(s); watchRamps(r, s);
    d.obj.forEach((o, i) => {
      if (o.k === 'end') return; const ok = !!o.f(s);
      if (o.k === 'keep') { if (!ok) { r.out[i]++; if (r.st[i] !== 'bad') { r.st[i] = 'bad'; r.broke[i] = s.t; note(s.t, 'bad', `Limit broken: ${o.t}`); } } }
      else if (r.st[i] !== 'ok' && ok) { r.st[i] = 'ok'; note(s.t, 'good', `Goal reached: ${o.t}`); }
    });
    if (d.steps) while (r.step < d.steps.length && d.steps[r.step].d(s)) r.step++;
    r.calls.forEach(c => { if (c.at == null && (!c.c.need || c.c.need(s)) && (typeof c.c.at === 'function' ? c.c.at(s) : s.t >= (c.c.at || 0))) { c.at = s.t; c.c = fill(c.c); note(s.t, 'ask', `Decision: ${c.c.q}`); } });
    let p1 = false;
    for (const [k, a] of Object.entries(s.alarms)) {
      const id = k + '@' + Math.round(a.t); let w = r.alm.get(id);
      if (!w) { w = { k, t: a.t, prio: a.prio, desc: a.desc, ack: null, given: r.evT.some(t => a.t >= t - 1 && a.t <= t + 2) }; r.alm.set(id, w); if (a.t > 0) note(a.t, 'alarm', a.desc); }
      if (a.acked && w.ack == null) w.ack = s.t;
      if (a.active && a.prio === 1 && !w.given) p1 = true; // the alarm of the fault itself stands until the repair
    }
    for (const w of r.alm.values()) if (w.ack == null && !s.alarms[w.k]) w.ack = s.t;
    if (p1) r.p1++;
    const goals = d.obj.every((o, i) => o.k !== 'reach' || r.st[i] === 'ok') && (!d.steps || r.step >= d.steps.length), ends = d.obj.every(o => o.k !== 'end' || o.f(s));
    const calls = r.calls.every(c => c.t != null), hasReach = d.obj.some(o => o.k === 'reach'), calm = s.t > last(r) + (hasReach ? 0 : 600) && !Object.values(s.alarms).some(a => a.active && a.prio === 1 && a.crit && s.t - a.t < (d.grace ? 120 : 1e9));
    r.ready = goals && calls && !d.full; r.held = r.ready && ends && calm && d.obj.every((o, i) => o.k !== 'keep' || o.f(s)) ? r.held + 1 : 0;
    r.over = s.t >= d.limit || r.held >= (d.hold ?? 180); return r.over;
  }

  // Finishing by hand: nothing to grade while trouble is still on its way; after that the limits earn their points by the time they were held.
  const plan = r => { const d = r.def, run = (d.run || []).reduce((a, x) => Math.max(a, x[0]), 0); return Math.min(d.limit, Math.max(last(r), run) + (d.obj.some(o => o.k === 'reach') ? d.hold ?? 180 : 600)); };
  const pending = r => r.over ? 0 : r.ev.filter(x => !x).length + r.crew.filter(c => !c.done).length;

  // ---------- decisions ----------
  const openCall = r => r && !r.done ? r.calls.findIndex(c => c.at != null && c.t == null) : -1;
  function answer(r, i, k) { const c = r.calls[i]; if (!c || c.t != null || c.tries.includes(k)) return null; c.tries.push(k); const right = k === 0; if (right) { c.t = S().t; note(S().t, 'good', `Right decision: ${c.c.o[0]}`); } else note(S().t, 'bad', `Wrong decision: ${c.c.o[k][0]}`); return right; }
  const callPts = c => { if (c.t == null) return 0; const n = c.tries.length - 1, late = c.t - c.at > (c.c.by || 300); return [1, 0.45, 0.15, 0][Math.min(3, n)] * (late ? 0.75 : 1); };
  function callHtml(r, i, msg) {
    const c = r.calls[i], left = (c.c.by || 300) - (S().t - c.at);
    return `<p class="note bc-k">Decision ${i + 1} of ${r.calls.length} · the plant keeps running</p><h3 class="bc-q">${esc(c.c.q)}</h3>${msg ? `<p class="bc-msg ${c.t != null ? 'ok' : 'no'}">${msg}</p>` : ''}
      <div class="bc-o">${c.order.map(k => { const o = c.c.o[k], t = k === 0 ? o : o[0], tried = c.tries.includes(k); return `<button data-m="bd-ans" data-i="${i}" data-k="${k}" ${tried || c.t != null ? 'disabled' : ''} class="${tried ? (k === 0 ? 'ok' : 'no') : ''}">${esc(t)}</button>`; }).join('')}</div>
      ${c.t != null ? '<div class="mbtns"><button class="pri" data-m="bd-back">Back to the board</button></div>' : `<p class="note">${left > 0 ? `Decide within ${mmss(left)} of plant time for full points.` : 'Late, but still worth points.'} A wrong answer costs points and tells you why.</p><div class="mbtns"><button data-m="bd-back">Look at the board first</button></div>`}`;
  }

  // ---------- grading ----------
  function grade(r) {
    const d = r.def, s = S(), why = { goal: [], call: [], resp: [], stab: [], work: [] }, got = {}, stay = r.over ? 1 : clamp(s.t / plan(r), 0, 1), lose = (k, p, t) => { if (p >= 0.5) why[k].push([Math.round(p), t]); };
    d.obj.forEach((o, i) => { if (o.k === 'keep' && r.st[i] !== 'bad') r.st[i] = 'ok'; if (o.k === 'reach' && r.st[i] !== 'ok') r.st[i] = 'bad'; if (o.k === 'end') r.st[i] = o.f(s) ? 'ok' : 'bad'; });
    // goals: the first one counts double; a broken limit that was brought back earns up to 40 % of its points
    const w = d.obj.map((_, i) => i ? 1 : 2), W = w.reduce((a, b) => a + b, 0); let g = 0;
    d.obj.forEach((o, i) => { let f = r.st[i] === 'ok' ? 1 : 0; if (f && o.k !== 'reach') f = stay; else if (!f && !o.hard && o.k === 'keep' && !/trip|surge|blowout|rollover/i.test(o.t)) f = 0.4 * (1 - r.out[i] / Math.max(1, s.t - r.broke[i])); f = clamp(f, 0, 1); const p = 45 * w[i] / W; g += p * f; lose('goal', p * (1 - f), o.t + (r.st[i] === 'ok' ? ' (left before the end)' : f > 0.05 ? ' (broken, then brought back)' : '')); }); got.goal = g;
    // decisions
    r.calls.forEach(c => { if (c.at == null) c.c = fill(c.c); });
    const asked = r.over && r.st.every(x => x === 'ok') ? r.calls.filter(c => c.at != null) : r.calls; // a question that never came up because the shift went better than planned costs nothing
    if (asked.length) { const p = 20 / asked.length; got.call = asked.reduce((a, c) => { const f = callPts(c); lose('call', p * (1 - f), c.at == null ? `Never got that far: ${c.c.q}` : c.t == null ? `Not decided: ${c.c.q}` : c.tries.length > 1 ? `${c.tries.length - 1} wrong answer${c.tries.length > 2 ? 's' : ''} first: ${c.c.q}` : `Decided late: ${c.c.q}`); return a + p * f; }, 0); } else got.call = 20;
    // response: first move after each event (the clock starts at the first alarm), then acknowledging
    const al = [...r.alm.values()].filter(a => a.t > 0), ops = r.moves; let act = 0, nA = 0, worst = 0;
    const evs = (d.events || []).map(e => e[0]).filter(t => t <= s.t);
    if (!evs.length && !d.steps && (d.run || []).length) evs.push(0);
    const due = (t, end) => { const x = (d.run || []).find(q => q[1] && q[0] - r.early >= t && q[0] - r.early < end); return x ? x[0] - r.early : null; }; // when the model run answers this event
    evs.forEach((t, i) => {
      const end = evs[i + 1] ?? 1e9, a = al.filter(x => x.t >= t - 1 && x.t < end).map(x => x.t).sort((x, y) => x - y)[0], ref = due(t, end); if (ref == null) return; // the model run needs no move here either
      const from = a == null ? ref : clamp(a, ref, ref + 240), m = ops.find(x => x.t >= t); if (!m && ops.length && r.st.every(x => x === 'ok')) return; nA++; if (!m) { worst = 999; return; } // prepared in advance: nothing left to do
      const dt = Math.max(0, m.t - from); worst = Math.max(worst, dt); act += clamp(1 - (dt - 90) / 210, 0, 1);
    });
    const fA = nA ? act / nA : ops.length ? 1 : 0, ak = al.map(a => (a.ack ?? s.t) - a.t).sort((x, y) => x - y), med = ak.length ? ak[ak.length >> 1] : 0, fK = ak.length ? clamp(1 - (med - 60) / 240, 0, 1) : ops.length ? 1 : 0;
    got.resp = 9 * fA + 6 * fK; lose('resp', 9 * (1 - fA), !ops.length ? 'No moves made on the board' : worst >= 999 ? 'Trouble came in and no move followed' : nA ? `First move came ${mmss(worst)} after the signs were on the board (aim for 1:30)` : 'No moves made on the board'); lose('resp', 6 * (1 - fK), ak.length ? `Alarms waited ${mmss(med)} to be acknowledged (aim for 1:00)` : 'There was nothing to acknowledge, and no move either');
    // stability
    const tr = Math.max(0, s.stats.trips - r.free.trips), par = d.par || {}, cr = Math.max(0, s.stats.crit - r.free.crit - (par.crit || 0)), p1 = r.p1 / Math.max(1, s.t);
    const a1 = Math.min(8, tr * 4), a2 = Math.min(5, cr * 1.5), p0 = 0.15 + (par.p1 || 0), a3 = p1 > p0 && !d.grace ? Math.min(4, (p1 - p0) * 8) : 0; got.stab = Math.max(0, 10 - a1 - a2 - a3);
    lose('stab', a1, `${tr} trip${tr > 1 ? 's' : ''} that could have been avoided`); lose('stab', a2, `${cr} critical (HH/LL) alarm${cr > 1 ? 's' : ''}`); lose('stab', a3, `A top-priority alarm stood for ${Math.min(100, Math.round(p1 * 100))} % of the shift`);
    // board work: hand over a board that runs itself
    const man = Object.values(s.ctl).filter(c => c.mode === 'MAN' && !c.lock && r.mode0[c.id] !== 'MAN' && !(d.man || []).includes(c.id)).map(c => c.id), una = Object.values(s.alarms).filter(a => !a.acked).length, rev = {}, dir = {};
    let hunts = 0; for (const m of ops) { const q = m.text.match(/^([\w-]+) (?:setpoint|output) ([-\d.]+)/); if (!q) continue; const v = +q[2], p = dir[q[1]]; if (p && v !== p.v) { const n = v > p.v ? 1 : -1; if (p.n && n !== p.n) rev[q[1]] = (rev[q[1]] || 0) + 1; dir[q[1]] = { v, n }; } else if (!p) dir[q[1]] = { v, n: 0 }; }
    for (const n of Object.values(rev)) hunts += Math.max(0, n - 3);
    const b1 = Math.min(6, man.length * 3), b2 = Math.min(3, una), b3 = Math.min(3, hunts), hit = b => r.broke.some(t => t != null && t > b.t && t < b.t + 600), b4 = Math.min(8, r.big.reduce((a, b) => a + clamp(1 + b.x, 2, 4) + (hit(b) ? 3 : 0), 0)); got.work = Math.max(0, 10 - b1 - b2 - b3 - b4); lose('work', b4, `${r.big.length === 1 ? 'One big step' : r.big.length + ' big steps'} on ${[...new Set(r.big.map(b => b.id))].join(', ')}${r.big.some(hit) ? ', and a limit broke right after' : ''}: go in smaller steps`); lose('work', b1, `Left in MAN at the end: ${man.join(', ')}`); lose('work', b2, `${una} alarm${una > 1 ? 's' : ''} not acknowledged at the end`); lose('work', b3, 'Setpoint moved back and forth: make a move, wait, then look');
    if (!ops.length) { got.work = 0; why.work = [[10, 'Nobody touched the board']]; }
    const raw = CATS.reduce((a, [k]) => a + got[k], 0), pen = []; let score = Math.round(raw);
    if (r.hint) { score -= 5; pen.push(['Hint used', 5]); }
    const mainFail = r.st[0] === 'bad'; if (mainFail) { // a limit that was broken and brought back costs more the longer it lasted; a goal still missed at the end stays at 45
      const o = d.obj[0], back = o.k === 'keep' && r.over && o.f(s), cap = !back ? 45 : /trip|surge|blowout|rollover/i.test(o.t) ? 50 : Math.round(68 - 23 * clamp(r.out[0] / 300, 0, 1));
      if (score > cap) { pen.push([`${back ? 'Main limit broken, then brought back' : 'Main goal missed'}: score capped at ${cap}`, score - cap]); score = cap; }
    }
    // plant safe but shut down is not a good shift: avoidable trips, a limit that stayed broken and a plant not handed back each have a ceiling
    const cap = (n, t) => { if (score > n) { pen.push([`${t}: score capped at ${n}`, score - n]); score = n; } }, isTrip = o => /trip|surge|blowout|rollover|shutdown/i.test(o.t);
    if (tr > (par.trips || 0) || d.obj.some((o, i) => i && o.k === 'keep' && r.st[i] === 'bad' && isTrip(o))) cap(60, 'A trip that could have been avoided');
    // a machine stopped or a feed closed by hand and never brought back is a shutdown too, unless the model run ends that way
    const cmds = (d.run || []).flatMap(x => x[1].split(';').map(c => c.trim().split(/\s+/))), did = (re, id) => ops.some(m => m.text.startsWith(id + ' ') && re.test(m.text));
    const left = r.run0.filter(id => { const p = s.pmp[id]; return !p.run && !(d.off || []).includes(id) && did(/stop command/, id) && !(p.partner && s.pmp[p.partner] && s.pmp[p.partner].run && !r.run0.includes(p.partner)) && !cmds.some(c => c[0] === 'stop' && c[1] === id); });
    const shut = Object.keys(r.pv0).filter(id => { if ((d.off || []).includes(id)) return false; const c = s.ctl[id], v0 = r.pv0[id], hi = s.tags[c.pv].hi; if (!/^[FSJ]/.test(id) || v0 < 0.1 * hi || !did(/setpoint|output/, id)) return false; const m = cmds.filter(x => x[1] === id && (x[0] === 'sp' || x[0] === 'op')).pop(); if (m && m[0] === 'op') return false; return s.tags[c.pv].v < 0.45 * (m ? Math.min(+m[2], v0) : v0); });
    if (r.over && left.length + shut.length) cap(60, `${[...left, ...shut].join(', ')} shut down and not brought back`);
    if (p1 - (par.p1 || 0) > 0.5 && !d.grace) cap(75, 'A top-priority alarm stood for most of the shift');
    if (r.big.some(b => b.x > 1.9)) cap(88, 'One very big step');
    const long = d.obj.reduce((a, o, i) => i && o.k === 'keep' && r.st[i] === 'bad' && !o.hard ? Math.max(a, r.out[i]) : a, 0); if (long > 60) cap(Math.round(88 - 23 * clamp((long - 60) / 540, 0, 1)), `A limit stayed broken for ${mmss(long)}`);
    if (r.over && d.obj.some((o, i) => i && o.k === 'end' && r.st[i] === 'bad')) cap(70, 'Plant not handed back in shape');
    if (d.obj.some((o, i) => i && o.k === 'reach' && r.st[i] === 'bad') && score > 60) { pen.push(['Job not finished: score capped at 60', score - 60]); score = 60; }
    const hard = d.obj.find((o, i) => o.hard && r.st[i] === 'bad'); if (hard && score > 74) { pen.push([`Wrong order of work: score capped at 74`, score - 74]); score = 74; }
    const key = [...new Set((d.run || []).flatMap(x => x[1].match(/[A-Z]+-[0-9]+[A-Z]?/g) || []))]; // the controls that matter here, taken from the model run
    if (key.length && ops.length && !ops.some(m => key.some(k => m.text.includes(k))) && r.st.some(x => x === 'bad')) cap(45, 'None of the controls that matter here were moved');
    if (stay < 0.95 && score > 60) { pen.push(['Left before the end: score capped at 60', score - 60]); score = 60; }
    if (!ops.length && score > 25) { pen.push(['No moves made: score capped at 25', score - 25]); score = 25; }
    score = clamp(score, 0, 100);
    const flat = CATS.flatMap(([k, n]) => why[k].map(x => [x[1], x[0], n])).concat(pen).sort((a, b) => b[1] - a[1]);
    return { score, cats: CATS.map(([k, n, m]) => ({ k, n, m, v: Math.round(got[k]), why: why[k] })), pen, flat, mainFail, stats: Object.assign({}, s.stats, { trips: tr, crit: cr }), first: r.calls.filter(c => c.t != null && c.tries.length === 1).length, nCalls: r.calls.length };
  }

  // ---------- text on the page ----------
  const col = p => p >= 0.8 ? '#3ecf6e' : p >= 0.5 ? '#f2c200' : '#ff6a5a';
  const lim = (o, id) => { if (o.tile && id in o.tile) return o.tile[id]; // a goal may say itself what its tile shows
    const M = [...String(o.f).matchAll(new RegExp(`g\\('${id}'\\)\\s*([<>])=?\\s*([-\\d.]+)`, 'g'))], hi = M.find(m => m[1] === '<'), lo = M.find(m => m[1] === '>'); if (!hi && !lo) return '';
    return (o.k === 'keep' ? '' : '<i>goal </i>') + (hi && lo && +lo[2] < +hi[2] ? `${lo[2]}–${hi[2]}` : hi ? `≤ ${hi[2]}` : `≥ ${lo[2]}`).replace(/-/g, '−');
  };
  function watchHtml(r) { const s = S(); return r.tags.slice(0, 5).map(id => { const t = s.tags[id], o = r.def.obj.find(q => String(q.f).includes(`'${id}'`)), bad = o && o.k === 'keep' && !o.f(s), lm = o ? lim(o, id) : ''; return `<button class="bw${bad ? ' bad' : ''}${id.length + lm.replace(/<[^>]*>/g, '').length > 11 ? ' tight' : ''}" data-sc="tag" data-id="${id}"><small>${id}</small><b><span data-bw="${id}">${fixd(t.v, t.dec)}</span> ${esc(t.eu)}</b><small>${lm || '&nbsp;'}</small></button>`; }).join(''); }
  function statusHtml(r) {
    const i = openCall(r); if (i >= 0) return `<button class="bc-go" data-sc="call" data-i="${i}"><b>Decide</b><span>${esc(r.calls[i].c.q)}</span></button>`;
    const w = r.crew.find(c => !c.done && (r.evT.length || !(r.def.events || []).length)); if (w) { const mn = Math.max(1, Math.ceil((w.t - S().t) / 60)); return `<div class="bc-crew job" data-mn="Crew ${mn} min"><b>Outside crew on the job</b><span>${esc(S().field[w.id]?.label || 'Repair')}, about ${mn} min. You hold the plant.</span></div>`; }
    if (r.held > 0) { const left = Math.ceil(((r.def.hold ?? 180) - r.held) / 15) * 15; return `<div class="bc-crew ok"><b>${r.st.includes('bad') ? 'Back under control' : 'Goals met'}</b><span>${left > 0 ? `Hold it steady for ${mmss(left)} and the shift is done.` : 'The shift is done.'}</span></div>`; }
    return '';
  }
  function briefHtml(d) {
    const s = S(), tags = keyTags(d).slice(0, 5);
    const m = (window.MAPKEY || 'portline').replace('arena-', ''), pic = d.custom ? '' : `<img src="../assets/asg/${m}-${d.id}.jpg" alt="" draggable="false">`;
    return `<div class="bhero">${pic}<div><p class="note bc-k">${d.board ? 'Board scenario' : d.guided ? 'Guided shift' : 'Control room'} · ${Math.round(d.limit / 60)} min of plant time</p><h2 class="bb-t">${esc(d.title)}</h2></div></div><div class="bb-c"><p>${esc(d.brief)}</p>
      <h3>Your goals</h3><ul class="deb bb-g">${d.obj.map((o, i) => `<li>${esc(o.t)}${i ? '' : ' <em>counts double</em>'}</li>`).join('')}</ul></div>
      ${tags.length ? `<h3>Keep an eye on</h3><div class="bb-w">${tags.map(id => { const t = s.tags[id]; return `<span><small>${id} · ${esc(t.desc)}</small><b>${fixd(t.v, t.dec)} ${esc(t.eu)}</b></span>`; }).join('')}</div>` : ''}
      <p class="note">${(d.crew || []).length ? 'The outside crew handles the repair on its own clock. Your job is the board. ' : ''}Scored on goals 45, decisions 20, response 15, stability 10 and board work 10.</p>
      <div class="mbtns stick"><button class="pri" data-m="bd-go">Take the board</button><button data-m="list">Back to the list</button></div>`;
  }
  function timeline(r) {
    const ic = { start: '•', event: '!', alarm: '▲', move: '→', ask: '?', good: '✓', bad: '✗', crew: '⚒' }, L = r.log.slice().sort((a, b) => a.t - b.t), out = [];
    for (const x of L) { const p = out[out.length - 1]; if (p && p.k === x.k && (x.k === 'move' || x.k === 'alarm') && x.t - p.t0 < 90) { p.n++; if (p.n <= 3) p.text += '; ' + x.text; p.t0 = x.t; } else out.push({ ...x, t0: x.t, n: 1 }); }
    return `<details class="bd-d"><summary>Shift log, minute by minute</summary><ol class="bd-tl">${out.slice(0, 40).map(x => `<li class="${x.k}"><time>${mmss(x.t)}</time><i aria-hidden="true">${ic[x.k]}</i><span>${esc(x.text)}${x.n > 3 ? ` and ${x.n - 3} more` : ''}</span></li>`).join('')}</ol></details>`;
  }
  // ---------- replay: one lane per pen, the goal limits, and everything that happened on the same time line ----------
  let RP = null;
  function replayHtml(d, pens) {
    const s = S(), r = R && R.def === d ? R : null, T = Math.ceil(s.t);
    if (T < 30) return '<h3>Replay of your shift</h3><p class="note">The shift was too short to replay: run it for at least 30 simulated seconds.</p>';
    const n = Math.max(30, Math.min(PL.HN - 10, T)), t0 = Math.max(0, s.t - n), P = ['#5b9cff', '#ff8a3d', '#3ecf6e', '#d27cff', '#2fd0e0'], X = t => Math.max(0, Math.min(100, (t - t0) / n * 100));
    const ids = [...new Set([...(r ? r.tags : []), ...pens])].filter(id => s.tags[id]).slice(0, 5), W = 600, H = 60;
    const lanes = ids.map((id, k) => {
      const t = s.tags[id], all = PL.series(t.h, n), st = Math.max(1, Math.ceil(all.length / 400)), ys = all.filter((_, i) => i % st === 0 || i === all.length - 1), v = ys.filter(q => !isNaN(q)); if (v.length < 2) return '';
      let lo = Math.min(...v), hi = Math.max(...v); const ms = (t.hi - t.lo) * 0.04; if (hi - lo < ms) { const c = (hi + lo) / 2; lo = c - ms / 2; hi = c + ms / 2; } const v0 = lo, v1 = hi, sp = hi - lo;
      const o = d.obj.find(q => String(q.f).includes(`'${id}'`)), M = o ? [...String(o.f).matchAll(new RegExp(`g\\('${id}'\\)\\s*([<>])=?\\s*([-\\d.]+)`, 'g'))] : [], gh = M.find(m => m[1] === '<'), gl = M.find(m => m[1] === '>'); let a = gl ? +gl[2] : null, b = gh ? +gh[2] : null;
      if (a != null && (a < lo - sp * 1.2 || a > hi + sp * 1.2)) a = null; if (b != null && (b < lo - sp * 1.2 || b > hi + sp * 1.2)) b = null; if (a != null) { lo = Math.min(lo, a); hi = Math.max(hi, a); } if (b != null) { lo = Math.min(lo, b); hi = Math.max(hi, b); } const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
      const y = q => H - (q - lo) / (hi - lo) * H, line = q => q == null ? '' : `<line x1="0" x2="${W}" y1="${y(q).toFixed(1)}" y2="${y(q).toFixed(1)}" class="gl"/>`, top = b != null ? y(b) : 0, bot = a != null ? y(a) : H;
      return `<div class="rp-l" style="--c:${P[k]}"><div class="rp-h"><b>${id}</b><span>${esc(t.desc.replace(/ \([^)]*\)$/, ''))}</span><em><u data-rp="${k}"></u> ${esc(t.eu)}</em></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${a != null || b != null ? `<rect x="0" width="${W}" y="${top.toFixed(1)}" height="${Math.max(0, bot - top).toFixed(1)}" class="gz"/>` : ''}${line(a)}${line(b)}<polyline points="${ys.map((q, i) => isNaN(q) ? '' : `${(i / (ys.length - 1) * W).toFixed(1)},${y(q).toFixed(1)}`).filter(Boolean).join(' ')}"/></svg></div>`;
    });
    const ev = [], put = (t, k, text) => { const p = ev[ev.length - 1]; if (k === 'move' && p && p.k === 'move' && t - p.t < n * 0.025) { p.text += '; ' + text; return; } ev.push({ t, k, text }); };
    const L = [...(r ? r.log.filter(x => /^(event|move|good|bad)$/.test(x.k)) : []), ...s.trips.map(q => ({ t: q.t, k: 'trip', text: 'Trip: ' + q.desc }))].filter(x => x.t >= t0).sort((a, b) => a.t - b.t); for (const x of L) put(x.t, x.k === 'bad' && /^Limit broken/.test(x.text) ? 'lim' : x.k, x.text);
    const g = { event: '!', trip: '✕', good: '✓', bad: '✗', lim: '!', move: '' }, nm = ev.filter(e => e.k === 'move').length, has = k => ev.some(e => e.k === k), say = (k, re, a, b) => { const E = ev.filter(e => e.k === k); return E.length ? `<span class="${k}">${[E.some(e => re.test(e.text)) && a, E.some(e => !re.test(e.text)) && b].filter(Boolean).join(' or ')}</span>` : ''; };
    RP = { n, t0, ids, ev, ser: ids.map(id => PL.series(s.tags[id].h, n)), dec: ids.map(id => s.tags[id].dec), lo: ids.map(id => s.tags[id].lo ?? -1e9), at: -1, raf: 0 };
    if (typeof document !== 'undefined') setTimeout(() => { const e = ev.find(q => q.k === 'event') || ev[0]; rpSet(e ? (e.t - t0) / n : 0); }, 30);
    return `<h3>Replay of your shift</h3><p class="note">Your moves and the trouble on one time line. Drag across it, or play it back.</p><div class="rp" id="rp" tabindex="0" role="slider" aria-label="Replay time line" aria-valuemin="0" aria-valuemax="${Math.round(n)}" aria-valuenow="0"><div class="rp-m">${ev.map(e => `<i class="${e.k}" style="left:${X(e.t).toFixed(2)}%">${g[e.k]}</i>`).join('')}</div><div class="rp-b"><div class="rp-v" aria-hidden="true">${ev.filter(e => e.k !== 'move').map(e => `<s class="${e.k}" style="left:${X(e.t).toFixed(2)}%"></s>`).join('')}<b id="rpC" style="left:0"></b></div>${lanes.join('')}</div><div class="rp-x">${[0, 1, 2, 3, 4].map(i => `<span>${mmss(t0 + n * i / 4)}</span>`).join('')}</div></div>
      <div class="rp-r"><button type="button" class="blue" id="rpP">Play</button><p id="rpT" aria-live="polite"></p></div>
      <p class="rp-k"><span class="move">your move (${nm})</span>${has('event') ? '<span class="event">trouble</span>' : ''}${say('good', /^Goal/, 'goal reached', 'right decision')}${say('bad', /^Big step/, 'big step', 'wrong decision')}${has('lim') ? '<span class="lim">limit broken</span>' : ''}${has('trip') ? '<span class="trip">trip</span>' : ''}<span class="gz">inside the goal</span></p>`;
  }
  function rpSet(f) { // f: 0 to 1 along the time line
    const c = document.getElementById('rpC'); if (!RP || !c) return; f = Math.max(0, Math.min(1, f)); RP.at = f; c.style.left = f * 100 + '%'; const t = RP.t0 + f * RP.n, i = Math.min(RP.ser[0] ? RP.ser[0].length - 1 : 0, Math.round(f * (RP.n - 1)));
    RP.ser.forEach((q, k) => { const u = document.querySelector(`[data-rp="${k}"]`); if (u) u.textContent = isNaN(q[i]) ? '–' : fixd(Math.max(q[i], RP.lo[k]), RP.dec[k]); });
    let near = null; for (const e of RP.ev) if (e.t <= t + RP.n * 0.012) near = e; const p = document.getElementById('rpT'), w = near ? { event: 'Trouble', trip: 'Trip', good: /^Goal/.test(near.text) ? 'Goal reached' : 'Right decision', bad: /^Big step/.test(near.text) ? 'Big step' : 'Wrong decision', lim: 'Limit broken', move: 'You' }[near.k] : '';
    p.innerHTML = `<time>${mmss(t)}</time>${near ? `<span class="${near.k}"><b>${w}${t - near.t > RP.n * 0.02 ? ` at ${mmss(near.t)}` : ''}:</b> ${esc(near.text.replace(/^(Trip|Limit broken|Goal reached|Right decision|Wrong decision|Wrong): |^Big step on /, ''))}</span>` : '<span>The plant is steady.</span>'}`;
    const h = document.getElementById('rp'); h.setAttribute('aria-valuenow', Math.round(f * RP.n)); h.setAttribute('aria-valuetext', `${mmss(t)}. ${near ? near.text : 'The plant is steady.'}`);
  }
  function rpPlay(on) { const b = document.getElementById('rpP'); if (!RP || !b) return; cancelAnimationFrame(RP.raf); RP.raf = 0; b.textContent = on ? 'Pause' : 'Play'; if (!on) return; if (RP.at >= 0.999) RP.at = 0; let last = performance.now(); const step = q => { if (!document.getElementById('rpC')) return; const f = Math.max(0, RP.at) + (q - last) / 14000; last = q; rpSet(f); if (f >= 1) rpPlay(false); else RP.raf = requestAnimationFrame(step); }; RP.raf = requestAnimationFrame(step); }
  if (typeof document !== 'undefined' && document.addEventListener) {
    const at = e => { const b = document.querySelector('#rp .rp-b').getBoundingClientRect(); rpSet((e.clientX - b.left) / b.width); }; let drag = false;
    document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#rp')) { drag = true; rpPlay(false); at(e); } }); document.addEventListener('pointermove', e => { if (drag && document.getElementById('rp')) at(e); }); for (const q of ['pointerup', 'pointercancel']) document.addEventListener(q, () => { drag = false; });
    document.addEventListener('click', e => { if (e.target.id === 'rpP') rpPlay(!RP.raf); });
    document.addEventListener('keydown', e => { if (e.target.id !== 'rp' || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); rpPlay(false); rpSet(Math.max(0, RP.at) + (e.key === 'ArrowLeft' ? -0.02 : 0.02)); });
  }
  function debriefHtml(r, G, next, replay) {
    const d = r.def, c = G.score >= 75 ? '#3ecf6e' : G.score >= 65 ? '#f2c200' : '#ff9a5c', top = G.flat[0];
    return `<p class="note">${esc(d.title)} · ${mmss(S().t)} of plant time</p><div class="score" style="color:${c}">${G.score}<small> / 100</small></div><p class="grade" style="color:${c}">${G.score >= 90 ? 'Clean shift' : G.score >= 75 ? 'Good shift' : G.score >= 65 ? 'Pass' : `${65 - G.score} short of a pass`}</p>
      <div class="bd-s" aria-hidden="true"><i style="width:${G.score}%;background:${c}"></i>${[[65, 'Pass'], [75, 'Good'], [90, 'Clean']].map(([v, t]) => `<s class="${G.score >= v ? 'on' : ''}" style="left:${v}%"></s><span class="${G.score >= v ? 'on' : ''}" style="left:${v}%">${t}<em>${v}</em></span>`).join('')}</div>
      <p>${G.mainFail ? `The main goal was missed: ${esc(d.obj[0].t)}. ${esc(d.obj[0].why)}` : top ? `Biggest gain next time: <b>${esc(top[0])}</b> (${top[1]} point${top[1] > 1 ? 's' : ''}).` : 'Nothing to improve. That is how it is done.'}</p>
      <div class="mbtns">${G.score >= 65 && next ? `<button class="pri" data-m="bd-next" data-id="${esc(next.id)}">Next shift<small>${esc(next.title)}</small></button><button data-m="retry">Play it again</button>` : `<button class="pri" data-m="retry">Try again</button>${next ? `<button data-m="bd-next" data-id="${esc(next.id)}">Next shift<small>${esc(next.title)}</small></button>` : ''}`}</div><div class="bd-l"><button class="mlink" data-m="stay">Keep running this plant</button><button class="mlink" type="button" data-report>Copy shift report</button></div>
      ${d.after ? d.after(S()) : ''}<h3>Where the points went</h3><ul class="bd-c">${G.cats.map(k => `<li><div><b>${k.n}</b><span>${k.v} / ${k.m}</span></div><i><u style="width:${k.v / k.m * 100}%;background:${col(k.v / k.m)}"></u></i>${k.why.map(w => `<small><em>−${w[0]}</em>${esc(w[1])}</small>`).join('')}</li>`).join('')}</ul><ul class="bd-p">${G.pen.map(p => `<li><span>${esc(p[0])}</span><b>−${p[1]}</b></li>`).join('')}<li class="tot"><span>Final score</span><b>${G.score} / 100</b></li></ul>
      <h3>Goals</h3><ul class="deb">${d.obj.map((o, i) => `<li><b>${r.st[i] === 'ok' ? '✓' : '✗'} ${esc(o.t)}</b>${o.why ? `<br><span class="note">${esc(o.why)}</span>` : ''}</li>`).join('')}</ul>
      ${r.calls.length ? `<h3>Decisions</h3><ul class="deb">${r.calls.map(c => `<li><b>${c.t != null && c.tries.length === 1 ? '✓' : '✗'} ${esc(c.c.q)}</b><br>${esc(c.c.o[0])}. <span class="note">${esc(c.c.why)}</span></li>`).join('')}</ul>` : ''}
      ${d.run && !d.steps ? `<details class="bd-d" ${G.score < 90 ? 'open' : ''}><summary>How a good board operator runs it</summary><ol class="bd-r">${d.run.filter(x => x[2]).map(x => `<li><time>${mmss(x[0])}</time><span>${esc(x[2])}</span></li>`).join('')}</ol></details>` : ''}
      ${replay || ''}${timeline(r)}${next && window.ArenaX && ArenaX.nextCard ? ArenaX.nextCard(d.id) : ''}<button class="mlink" data-m="list">All assignments</button>`;
  }
  // next: the first assignment not passed yet, easiest first, another one than this
  const nextOf = (SCN, best, id) => SCN.filter(s => s.id !== id && (best[s.id] == null || best[s.id] < 75)).sort((a, b) => a.level - b.level || (best[a.id] ?? -1) - (best[b.id] ?? -1))[0] || null;
  attach();
  return { get run() { return R; }, CATS, start, tick, answer, openCall, grade, callHtml, callPts, briefHtml, debriefHtml, replayHtml, statusHtml, watchHtml, nextOf, pending, stop() { if (R) R.done = true; } };
})();
