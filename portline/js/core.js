/* Portline core: tags, valves, pumps, controllers, alarms, field crew, history */
window.PL = (() => {
  const HN = 3600; // seconds of history kept per tag
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lag = (cur, tgt, tau, dt) => cur + (tgt - cur) * Math.min(1, dt / Math.max(tau, 1e-6));
  let S;
  const UNITS = []; // unit definitions registered by units.js

  function fresh() {
    S = {
      t: 0, hi: 0, speed: 1, paused: false, settling: false,
      tags: {}, ctl: {}, vlv: {}, pmp: {}, alarms: {}, log: [], faults: {},
      ops: [], jobs: [], eq: {}, field: {}, u: {}, done: {}, trips: [], stats: { trips: 0, crit: 0, alarms: 0 }, listeners: [],
    };
    PL.S = S;
    return S;
  }

  // ---------- registries ----------
  function tag(id, o) {
    const t = Object.assign({ id, desc: '', eu: '', lo: 0, hi: 100, v: 0, dec: 1, unit: '', alm: null, frozen: false }, o);
    t.h = new Float32Array(HN).fill(NaN);
    S.tags[id] = t;
    return t;
  }
  function set(id, v) { const t = S.tags[id]; if (t && !t.frozen) t.v = v; }
  function get(id) { const t = S.tags[id]; return t ? t.v : 0; }
  function valve(id, o) {
    const v = Object.assign({ id, desc: '', pos: 0, cmd: 0, stroke: 12, kind: 'cv', stuck: false, unit: '', fail: 'FC' }, o);
    v.cmd = v.pos; S.vlv[id] = v; return v;
  }
  function pump(id, o) {
    const p = Object.assign({ id, desc: '', run: false, trip: false, tripWhy: '', amps: 0, rated: 60, load: 0, unit: '', auto: false, kind: 'pump', fault: false }, o);
    S.pmp[id] = p; return p;
  }
  function ctl(id, o) {
    const c = Object.assign({ id, desc: '', pv: '', out: '', sp: 0, op: 0, mode: 'AUTO', kp: 1, ti: 30, dir: 1, lo: 0, hi: 100, e1: null, unit: '', cas: null, track: true }, o);
    c.sph = new Float32Array(HN).fill(NaN); c.oph = new Float32Array(HN).fill(NaN);
    S.ctl[id] = c; return c;
  }
  function eq(id, o) { S.eq[id] = Object.assign({ id }, o); return S.eq[id]; }
  function field(id, o) { S.field[id] = Object.assign({ id, dur: 45 }, o); return S.field[id]; }

  // ---------- messages & alarms ----------
  function log(kind, text, who) {
    if (who && text.startsWith(who + ': ')) { const t = text.slice(who.length + 2); text = t.charAt(0).toUpperCase() + t.slice(1); } // the name stands in front of it already
    S.log.push({ t: S.t, kind, text, who });
    if (S.log.length > 300) S.log.shift();
    emit('log');
  }
  function raise(key, desc, prio, o = {}) {
    if (S.settling) return;
    let a = S.alarms[key];
    if (a && a.active) { a.seen = S.t; return; }
    a = Object.assign({ key, desc, prio, t: S.t, seen: S.t, active: true, acked: false }, o);
    S.alarms[key] = a; S.stats.alarms++;
    if (o.trip) { S.stats.trips++; S.trips.push({ t: S.t, desc, unit: o.unit, key }); }
    if (o.crit) S.stats.crit++;
    emit('alarm', a);
  }
  function clearAlm(key) {
    const a = S.alarms[key]; if (!a || !a.active) return;
    a.active = false; if (a.acked) delete S.alarms[key];
    emit('alarm');
  }
  function ack(key) {
    const a = S.alarms[key]; if (!a) return;
    a.acked = true; if (!a.active) delete S.alarms[key];
    emit('alarm');
  }
  function ackAll() { Object.keys(S.alarms).forEach(ack); }
  const LIM = { hh: ['HH', 1, true], h: ['H', 2], l: ['L', 2], ll: ['LL', 1, true] };
  function checkAlarms() {
    // events raised by the unit code (live) clear by themselves once the cause has been gone for 10 seconds
    for (const k in S.alarms) { const a = S.alarms[k]; if (a.live && a.active && S.t - a.seen > 10) clearAlm(k); }
    for (const t of Object.values(S.tags)) {
      if (!t.alm) continue;
      if (t.mute) { for (const k in LIM) clearAlm(t.id + '.' + LIM[k][0]); continue; }
      const db = (t.hi - t.lo) * 0.01;
      for (const k in LIM) {
        const lim = t.alm[k]; if (lim == null) continue;
        const key = t.id + '.' + LIM[k][0];
        const hiSide = k[0] === 'h';
        const on = hiSide ? t.v >= lim : t.v <= lim;
        const off = hiSide ? t.v < lim - db : t.v > lim + db;
        if (on) raise(key, `${t.desc.replace(/ \([^)]*\)/, '')} ${LIM[k][0]} ${String(lim).replace('-', '−')} ${t.eu}`, LIM[k][1], { tag: t.id, unit: t.unit, crit: !!LIM[k][2], kind: LIM[k][0] });
        else if (off) clearAlm(key);
      }
    }
  }

  // ---------- equipment actions ----------
  function tripPump(id, why) {
    const p = S.pmp[id]; if (!p || p.trip) return;
    const was = p.run;
    p.run = false; p.trip = true; p.tripWhy = why;
    raise(id + '.TRIP', `${p.desc} tripped: ${why}`, 1, { unit: p.unit, trip: was, pump: id });
    // standby auto start
    if (p.partner) {
      const b = S.pmp[p.partner];
      if (b && b.auto && !b.run && !b.trip) { b.run = true; log('sys', `${b.id} auto-started on trip of ${id}`); }
    }
  }
  function startPump(id) {
    const p = S.pmp[id]; if (!p) return 'No such pump';
    if (p.trip) return 'Reset the trip first';
    if (p.permit) { const r = p.permit(); if (r) return r; }
    p.run = true; log('op', `${id} start command`); return null;
  }
  function stopPump(id) { const p = S.pmp[id]; if (p) { p.run = false; log('op', `${id} stop command`); } }
  function resetPump(id) {
    const p = S.pmp[id]; if (!p) return;
    if (p.fault) return 'Trip cannot reset: fault still present in the field';
    p.trip = false; p.tripWhy = ''; clearAlm(id + '.TRIP'); log('op', `${id} trip reset`); return null;
  }
  // an interlock holds a controller: the faceplate says why, and with lock it cannot leave MAN. pin: only the output is held, the mode and the setpoint for the restart are free. calm: this is how the unit normally runs, so no warning
  function hold(id, why, lock, pin, calm) { const c = S.ctl[id]; if (!c) return; c.why = why || null; c.pin = !!(why && pin); c.calm = !!(why && calm); c.lock = !!(why && lock); if (c.lock) { c.mode = 'MAN'; c.e1 = null; } }
  // a loop whose machine stands still is held: output at rest (null: where it was), setpoint waiting. When the machine runs again the loop goes back to the mode and the output it had.
  function needs(id, ok, why, rest = 0, stay = false) { // stay: the loop starts from the rest position (a recycle valve that closes slowly after a start)
    const c = S.ctl[id]; if (!c) return;
    if (!ok) { if (!c.back) c.back = { m: c.mode, op: c.op, tr: c.track }; c.track = false; c.at = null; hold(id, why, true); c.op = rest ?? c.back.op; }
    else if (c.back) { const b = c.back; c.back = null; hold(id, null); c.mode = b.m; c.track = b.tr; if (!stay) c.op = b.op; c.e1 = null; }
  }
  const names = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]} are stopped` : `${l[0]} is stopped`;
  function driven() { for (const c of Object.values(S.ctl)) if (c.drv) needs(c.id, c.drv.some(p => S.pmp[p] && S.pmp[p].run), names(c.drv), c.rest); } // drv: the machines that make this loop work
  function setMode(id, m) {
    const c = S.ctl[id]; if (!c) return;
    if (m === 'CAS' && !c.cas) return;
    c.mode = m; c.e1 = null; log('op', `${id} mode ${m}`);
  }

  // ---------- controllers ----------
  function stepCtl(c, dt) {
    const pv = get(c.pv);
    if (c.mode === 'MAN') {
      if (c.track) c.sp = pv;
      c.e1 = null;
    } else {
      if (c.mode === 'CAS' && c.cas) c.sp = c.cas();
      const e = (c.sp - pv) / (c.hi - c.lo) * 100 * c.dir;
      if (c.e1 == null) c.e1 = e;
      c.op = clamp(c.op + c.kp * ((e - c.e1) + dt / c.ti * e), 0, 100);
      c.e1 = e;
    }
    if (c.out && S.vlv[c.out]) S.vlv[c.out].cmd = c.op;
    if (c.outFn) c.outFn(c.op);
  }
  function stepValves(dt) {
    for (const v of Object.values(S.vlv)) {
      if (v.stuck) continue;
      if (v.force != null) v.cmd = v.force;
      const r = 100 / v.stroke * dt;
      v.pos = clamp(v.pos + clamp(v.cmd - v.pos, -r, r), 0, 100);
    }
  }
  function stepPumps() {
    for (const p of Object.values(S.pmp)) p.amps = p.run ? p.rated * (0.35 + 0.65 * clamp(p.load, 0, 1.3)) : 0;
  }

  // ---------- field tasks (no characters: a request takes travel time plus the job time) ----------
  const TRAVEL = 20;
  function initOps() { S.ops = []; S.jobs = []; }
  function jobOf(fieldId) { return (S.jobs || []).find(j => j.f.id === fieldId); }
  function dispatch(a, b) {
    const f = S.field[b ?? a]; if (!f) return 'Unknown task';
    if (jobOf(f.id)) return 'Already in progress';
    const tot = TRAVEL + f.dur; S.jobs.push({ f, left: tot, tot });
    const e = S.eq[f.at]; log('radio', `Request sent: ${f.label[0].toLowerCase() + f.label.slice(1)} at ${e?.label || f.at}. About ${Math.ceil(tot / 60)} min.`, 'Field');
    return null;
  }
  function stepOps(dt) {
    for (const j of S.jobs.slice()) {
      j.left -= dt;
      if (j.left <= 0) { S.jobs.splice(S.jobs.indexOf(j), 1); const msg = j.f.act ? j.f.act(S) : 'Done.'; S.done[j.f.id] = S.t; log('radio', msg || 'Done.', 'Field'); }
    }
  }

  // ---------- history ----------
  function record() {
    const i = S.hi % HN;
    for (const t of Object.values(S.tags)) { if (t.id === 'TT-SHIP' || t.dec === 0 && t.hi - t.lo < 20) { t.h[i] = t.v; continue; } t.nz = (t.nz || 0) * 0.97 + (Math.random() - 0.5) * (t.hi - t.lo) * 0.0006; t.nz2 = (t.nz2 || 0) * 0.75 + t.nz * 0.25; t.h[i] = t.v + t.nz2; }
    for (const c of Object.values(S.ctl)) { c.sph[i] = c.sp; c.oph[i] = c.op; }
    S.hi++;
  }
  function series(arr, n, endAt) { // last n seconds, oldest first
    const out = new Array(n); const end = endAt ?? S.hi;
    for (let k = 0; k < n; k++) { const j = end - n + k; out[k] = j < 0 ? NaN : arr[((j % HN) + HN) % HN]; }
    return out;
  }

  // ---------- main loop ----------
  const DT = 0.25;
  let acc1 = 0;
  function step(dt) {
    stepValves(dt);
    for (const u of UNITS) u.step(S, dt);
    driven();
    for (const c of Object.values(S.ctl)) stepCtl(c, dt);
    stepPumps();
    stepOps(dt);
    S.t += dt; acc1 += dt;
    if (acc1 >= 1) { acc1 -= 1; checkAlarms(); record(); emit('sec'); }
  }
  function advance(realDt) {
    if (S.paused) return;
    S.acc = Math.min((S.acc || 0) + realDt * S.speed, 400 * DT);
    while (S.acc >= DT) { step(DT); S.acc -= DT; }
  }
  function settle(sec) { S.settling = true; for (let i = 0; i < sec / DT; i++) step(DT); S.settling = false; S.alarms = {}; S.stats = { trips: 0, crit: 0, alarms: 0 }; S.log = []; }

  function reset(opts = {}) {
    fresh();
    for (const u of UNITS) u.init(S, opts);
    initOps();
    if (opts.settle == null) { // a calm-but-living shift history: a few routine setpoint moves the previous crew made
      settle(700);
      const bump = (id, d) => { const c = S.ctl[id]; if (c && c.mode !== 'MAN') { const o = c.sp; c.sp += d; return () => { c.sp = o; }; } return () => {}; };
      const r1 = bump('FIC-120', 30), r2 = bump('TIC-201', -4); settle(260); const r3 = bump('PIC-502', -1.2); settle(240); r1(); r2(); settle(200); r3(); settle(400);
    } else settle(opts.settle);
    if (opts.settle == null) { // the previous crew's moves, so the trend flags line up with the history
      const L0 = S.t; const at = (dt, kind, text) => S.log.push({ t: dt, kind, text, who: kind === 'radio' ? '' : 'night shift' });
      at(-1100, 'op', 'Night shift: FIC-120 crude transfer SP raised 30 m³/h (tank swing)');
      at(-1100, 'op', 'Night shift: TIC-201 furnace outlet SP lowered 4 °C for a lighter crude');
      at(-950, 'radio', 'Field: furnace burners checked, flames even on all cells');
      at(-840, 'op', 'Night shift: PIC-502 steam header SP lowered 1.2 bar');
      at(-600, 'op', 'Night shift: FIC-120 and TIC-201 back to normal setpoints');
      at(-400, 'op', 'Night shift: PIC-502 back to 40 barg');
    }
    S.t = 0; // history recorded while settling stays, so trends open full (it shows as negative time)
    emit('reset');
  }

  // ---------- events ----------
  const subs = {};
  function on(ev, fn) { (subs[ev] ||= []).push(fn); }
  function emit(ev, a) { (subs[ev] || []).forEach(f => { try { f(a); } catch (e) { console.error(e); } }); }

  function fmt(id) { const t = S.tags[id]; if (!t) return '--'; return t.v.toFixed(t.dec); }
  function clock(t) { if (t < 0) return '−' + clock(-t); t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }

  return { UNITS, HN, clamp, lag, tag, set, get, valve, pump, ctl, eq, field, log, raise, clearAlm, ack, ackAll, tripPump, startPump, stopPump, resetPump, setMode, hold, needs, dispatch, jobOf, series, advance, reset, on, emit, fmt, clock, S: null };
})();
