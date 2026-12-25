/* Operator Arena core (LNG map): tags, valves, pumps, controllers, alarms, field crew, history */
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
      ops: [], jobs: [], eq: {}, field: {}, u: {}, done: {}, trips: [], stats: { trips: 0, crit: 0, alarms: 0 }, listeners: [], bal: {},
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
    const v = Object.assign({ id, desc: '', pos: 0, cmd: 0, stroke: 12, kind: 'cv', stuck: false, unit: '', fail: 'FC', char: 'lin', R: 50, cv: 0, stic: 0, leak: 0 }, o);
    v.cmd = v.pos; S.vlv[id] = v; return v;
  }
  function pump(id, o) {
    const p = Object.assign({ id, desc: '', run: false, trip: false, tripWhy: '', amps: 0, rated: 60, load: 0, unit: '', auto: false, kind: 'pump', fault: false }, o);
    S.pmp[id] = p; return p;
  }
  function ctl(id, o) {
    const c = Object.assign({ id, desc: '', pv: '', out: '', sp: 0, op: 0, mode: 'AUTO', kp: 1, ti: 30, td: 0, tf: 0.1, olo: 0, ohi: 100, dir: 1, lo: 0, hi: 100, e1: null, unit: '', cas: null, track: true, iae: 0, iaeT: 0 }, o);
    c.kp0 = c.kp; c.ti0 = c.ti; c.td0 = c.td;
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
  // PID in velocity form: proportional and integral on error, derivative on the filtered measurement (no kick on a setpoint change).
  // Output limits give anti-windup for free. A relay auto-tune finds the ultimate gain and period (Astrom-Hagglund).
  function stepCtl(c, dt) {
    const pv = get(c.pv), span = (c.hi - c.lo) || 1, pvp = (pv - c.lo) / span * 100;
    c.pf = c.pf == null ? pvp : c.pf + (pvp - c.pf) * Math.min(1, dt / Math.max(dt, c.tf * Math.max(c.td, 1)));
    if (c.at) { autotuneStep(c, dt, pv); c.pf2 = c.pf1; c.pf1 = c.pf; }
    else if (c.mode === 'MAN') {
      if (c.track) c.sp = pv;
      c.e1 = null; c.pf1 = c.pf2 = c.pf;
    } else {
      if (c.mode === 'CAS' && c.cas) c.sp = c.cas();
      const e = (c.sp - pv) / span * 100 * c.dir;
      if (c.e1 == null) { c.e1 = e; c.pf1 = c.pf2 = c.pf; }
      const dterm = c.td > 0 ? -c.dir * c.td / dt * (c.pf - 2 * c.pf1 + c.pf2) : 0;
      c.op = clamp(c.op + c.kp * ((e - c.e1) + dt / c.ti * e + dterm) + (c.ff ? c.ff(dt) : 0), c.olo, c.ohi);
      c.e1 = e; c.pf2 = c.pf1; c.pf1 = c.pf;
      // loop performance: integral of absolute error (in % of span) over a rolling 10 minutes, and step-response stats after a setpoint move
      c.iae = c.iae * (1 - dt / 600) + Math.abs(e) * dt; c.iaeT += Math.abs(e) * dt;
      if (c.spLast != null && Math.abs(c.sp - c.spLast) > span * 0.004) c.stepT = { t0: S.t, from: pv, to: c.sp, peak: 0, settled: null };
      if (c.stepT) { const k = c.stepT, d = k.to - k.from; if (Math.abs(d) > 1e-9) { k.peak = Math.max(k.peak, (pv - k.to) / d * 100); if (Math.abs(pv - k.to) < Math.abs(d) * 0.05) { if (k.in == null) k.in = S.t; if (S.t - k.in > 30 && k.settled == null) k.settled = k.in - k.t0; } else k.in = null; } }
    }
    c.spLast = c.sp;
    if (c.out && S.vlv[c.out]) S.vlv[c.out].cmd = c.op;
    if (c.outFn) c.outFn(c.op);
  }
  function autotune(id, d = 5) {
    const c = S.ctl[id]; if (!c) return 'No such controller';
    if (c.at) { c.at = null; log('op', `${id} auto-tune cancelled`); return null; }
    c.at = { op0: c.op, d, sp: c.mode === 'MAN' ? get(c.pv) : c.sp, hi: true, sw: [], pmax: -1e9, pmin: 1e9, t0: S.t, mode: c.mode };
    c.mode = 'AUTO'; log('op', `${id} relay auto-tune started (output ±${d} %)`); return null;
  }
  function autotuneStep(c, dt, pv) {
    const a = c.at, span = (c.hi - c.lo) || 1, e = (a.sp - pv) / span * 100 * c.dir, h = 0.15;
    if (a.hi && e < -h) { a.hi = false; a.sw.push(S.t); } else if (!a.hi && e > h) { a.hi = true; a.sw.push(S.t); }
    c.op = clamp(a.op0 + (a.hi ? a.d : -a.d), 0, 100);
    if (a.sw.length >= 3) { a.pmax = Math.max(a.pmax, pv); a.pmin = Math.min(a.pmin, pv); }
    if (a.sw.length >= 7 || S.t - a.t0 > 3600) {
      const per = a.sw.length >= 7 ? (a.sw[6] - a.sw[2]) / 2 : 0, amp = (a.pmax - a.pmin) / 2 / span * 100;
      if (per > 0 && amp > 0.01) {
        const ku = 4 * a.d / (Math.PI * amp);
        c.atRes = { ku: +ku.toFixed(3), pu: +per.toFixed(1), zn: { kp: +(0.45 * ku).toFixed(3), ti: +(per / 1.2).toFixed(1) }, tl: { kp: +(ku / 3.2).toFixed(3), ti: +(2.2 * per).toFixed(1) }, pid: { kp: +(0.6 * ku).toFixed(3), ti: +(per / 2).toFixed(1), td: +(per / 8).toFixed(1) } };
        log('op', `${c.id} auto-tune done: Ku ${c.atRes.ku}, Pu ${c.atRes.pu} s`);
      } else { c.atRes = { fail: true }; log('op', `${c.id} auto-tune gave no clean oscillation`); }
      c.op = a.op0; c.e1 = null; c.sp = a.sp; c.at = null;
    }
  }
  // inherent valve characteristic: fraction of full flow capacity at a given opening
  function vchar(v, x) { x = clamp(x / 100, 0, 1); const f = v.char === 'eq' ? (x <= 0 ? 0 : Math.pow(v.R, x - 1) - (1 - x) / v.R) : v.char === 'qo' ? Math.sqrt(x) : x; return Math.max(v.leak, f); }
  function vf(id) { const v = S.vlv[id]; return v ? vchar(v, v.pos) : 0; }
  // flow through a valve from its Cv: Q (m3/h) = 0.865 Cv f(x) sqrt(dP bar / SG)
  function vflow(id, dp, sg = 1) { const v = S.vlv[id]; return v ? 0.865 * v.cv * vchar(v, v.pos) * Math.sqrt(Math.max(0, dp) / sg) * Math.sign(dp) : 0; }
  // mass and energy balance bookkeeping: units report their streams each step, the UI shows closure
  function bal(unit, dir, name, kgh, kw) { const b = (S.bal[unit] ||= { in: {}, out: {}, acc: 0, accE: 0 }); b[dir][name] = [kgh, kw || 0]; }
  function balAcc(unit, kgh, kw) { const b = (S.bal[unit] ||= { in: {}, out: {}, acc: 0, accE: 0 }); b.acc = kgh; b.accE = kw || 0; }
  function stepValves(dt) {
    for (const v of Object.values(S.vlv)) {
      if (v.stuck) continue;
      if (v.force != null) v.cmd = v.force;
      const r = 100 / v.stroke * dt;
      if (v.stic > 0 && Math.abs(v.cmd - v.pos) < v.stic && !v.moving) continue;
      v.moving = Math.abs(v.cmd - v.pos) > 0.05;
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
    for (const t of Object.values(S.tags)) { if (t.id === 'TT-SHIP' || t.id === 'LC-SHIP' || t.dec === 0 && t.hi - t.lo < 20) { t.h[i] = t.v; continue; } t.nz = (t.nz || 0) * 0.97 + (Math.random() - 0.5) * (t.hi - t.lo) * 0.0006; t.nz2 = (t.nz2 || 0) * 0.75 + t.nz * 0.25; t.h[i] = t.v + t.nz2; }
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
    const HIS = (window.PL && PL.MAP && PL.MAP.history) || null;
    S.lead = opts.settle == null ? (HIS ? 1000 + HIS.steps.reduce((a, s) => a + (s.wait || 200), 0) : 900) : opts.settle; // seconds of history before the shift starts
    for (const u of UNITS) u.init(S, opts);
    initOps();
    if (opts.settle == null && HIS) { // a calm-but-living shift history: a few routine setpoint moves the previous crew made
      settle(700);
      const bump = (id, d) => { const c = S.ctl[id]; if (c && c.mode !== 'MAN') { const o = c.sp; c.sp += d; return () => { c.sp = o; }; } return () => {}; };
      const undo = [];
      for (const st of HIS.steps) { if (st.bump) undo.push(bump(st.bump[0], st.bump[1])); if (st.undo) undo.splice(0).forEach(f => f()); settle(st.wait || 200); }
      undo.forEach(f => f()); settle(300);
      for (const [t, kind, text] of HIS.log) S.log.push({ t, kind, text, who: kind === 'radio' ? '' : 'night shift' });
    } else settle(opts.settle == null ? 900 : opts.settle);
    S.t = 0; // history recorded while settling stays, so trends open full (it shows as negative time)
    emit('reset');
  }

  // ---------- events ----------
  const subs = {};
  function on(ev, fn) { (subs[ev] ||= []).push(fn); }
  function emit(ev, a) { (subs[ev] || []).forEach(f => { try { f(a); } catch (e) { console.error(e); } }); }

  function fmt(id) { const t = S.tags[id]; if (!t) return '--'; return t.v.toFixed(t.dec); }
  function clock(t) { if (t < 0) return '−' + clock(-t); t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }

  return { autotune, vchar, vf, vflow, bal, balAcc, UNITS, HN, clamp, lag, tag, set, get, valve, pump, ctl, eq, field, log, raise, clearAlm, ack, ackAll, tripPump, startPump, stopPump, resetPump, setMode, hold, needs, dispatch, jobOf, series, advance, reset, on, emit, fmt, clock, S: null };
})();
