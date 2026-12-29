/* Operator Arena · Cape Harrow Nuclear: the reactor side. Three units: reactor core, vessel and main steam, emergency cooling
   and containment. A boiling water reactor of 3,300 MW heat and 1,100 MW electricity: the core boils the water, the steam goes
   straight to the turbine, and the bubbles in the core help to control the power. Simplified teaching model. */
(() => {
  const { clamp, lag } = PL;
  const mk = u => ({
    T: (id, o) => PL.tag(id, Object.assign({ unit: u }, o)),
    V: (id, o) => PL.valve(id, Object.assign({ unit: u }, o)),
    P: (id, o) => PL.pump(id, Object.assign({ unit: u }, o)),
    C: (id, o) => PL.ctl(id, Object.assign({ unit: u }, o)),
    F: (id, o) => PL.field(id, Object.assign({ unit: u }, o)),
  });
  const g = id => PL.get(id), st = (id, v) => PL.set(id, v), pos = (S, id) => S.vlv[id].pos / 100, run = (S, id) => S.pmp[id].run;
  const reg = (S, u) => (u.m || []).forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));

  // ---------- how the two simulation files work together ----------
  // core.js computes the steam flows from the valve positions: S.u.vsl.wTurb (to the turbine) and wByp (to the condenser), t/h, and steam = both.
  // It sets SV-301 from PIC-201 while S.u.tg.brk is true and S.u.tg.trip is false. Off the grid, plant.js sets SV-301 (SIC-302).
  // plant.js gives S.u.fw.w (t/h) and S.u.fw.t (°C), S.u.cnd.ok (false: no vacuum, bypass shut) and S.u.pwr.norm / busA / busB / dc.
  // Also from here: S.u.vsl.dem (feedwater demand, t/h), S.u.vsl.wLet (water let down to the hotwell, t/h), S.u.vsl.act (activity from a leaking fuel rod, 0 to 1).

  // ---------- water and steam (fits to the steam tables, pressures in bar above outside air) ----------
  const X = window.Phys;
  const tsat = p => X.tsat(Math.max(0, p) + 1.013);
  const hf = T => 4.19 * T * (1 + 5.89e-6 * Math.pow(Math.max(0, T - 100), 1.757)); // water, kJ/kg
  const thf = h => { let T = h / 4.3; for (let i = 0; i < 4; i++) T -= (hf(T) - h) / 4.8; return T; };
  const hfg = T => 2257 * Math.pow(Math.max(0.001, (374 - T) / 274), 0.36);
  const rg = p => { const a = Math.max(0, p) + 1.013; return 0.59 * Math.pow(a, 0.94) * (1 + 0.002 * a); }; // steam density, kg/m³
  const rl = T => 1000 * (1 - Math.pow(Math.max(0, T) / 617, 1.742)); // water density, kg/m³

  // ---------- core physics (reactivity in pcm) ----------
  const FULL = 3300, WCORE = 13000; // MW, kg/s through the core at 100 %
  const BET = [22, 268, 310], LAM = [0.0127, 0.07, 0.35], BETA = 600; // delayed neutrons in three groups
  const SRC = 4.8e-6; // neutron source: a shut-down core settles near 1e-5 % power
  const DEC = [[0.016, 6], [0.013, 70], [0.013, 450], [0.0095, 2500], [0.005, 25000], [0.0045, 2e5], [0.004, 5e6]]; // decay heat: share, time constant
  const DSUM = DEC.reduce((a, d) => a + d[0], 0);
  const LI = 2.93e-5, LX = 2.11e-5, SX = 5.5e-5; // iodine and xenon decay, xenon burn-up at full power, 1/s
  const rodW = z => { const x = clamp(z / 100, 0, 1); return 16000 * (x - 0.7 * Math.sin(2 * Math.PI * x) / (2 * Math.PI)); };
  const voidSS = (x, p) => (x <= 0 ? 0 : 70 * x / (x + 0.09 * Math.pow(rg(p) / rg(70), 0.6)));
  const T70 = tsat(70), DTF = 464; // fuel average above the water at full power
  // everything relative to full power with the rods at 82 %
  const boil = (q, w, hsub, p) => Math.max(0, (q * 1000 - w * hsub) / hfg(tsat(p))); // kg/s of steam made in the core
  const REF = (() => { const f = FULL * 1000 / (hfg(T70) + hf(T70) - hf(215)), sub = f / WCORE * (hf(T70) - hf(215)); return { w: f, a: voidSS(boil(FULL, WCORE, sub, 70) / WCORE, 70) }; })();
  const rho = (z, tf, tw, a, xe, b) => rodW(z) - rodW(82) - 110 * (Math.sqrt(tf + 273) - Math.sqrt(T70 + DTF + 273)) - 110 * (a - REF.a) - 2600 * (xe - 1) - 5 * (tw - T70) - 7 * b;
  const natural = q => 10 + 20 * clamp(q / (0.25 * FULL), 0, 1); // natural circulation, % flow
  const flowOf = (sa, sb, q) => Math.hypot(natural(q), 95.4 * (sa + sb) / 180);
  const vol0 = 300e3 / rl(T70) + 0.55 * REF.a; // water plus bubbles at normal level, m³
  const AV = 25, VB = 0.55; // vessel cross-section m², bubble volume m³ per % void
  const alive = S => { const p = S.u.pwr || {}; return { norm: p.norm !== false, a: p.busA !== false, b: p.busB !== false, dc: p.dc !== false }; };

  // a consistent start for any power: flow and rods that make the core exactly critical
  function startState(o) {
    const s = { p: 70, tw: T70, z: 82, w: 100, sp: 90, n: 1, q: FULL, xe: 1, io: 1, hrs: null, mode: 'power' };
    if (o.cold) return Object.assign(s, { mode: 'cold', p: 0, tw: 60, z: 0, sp: 30, n: 0, q: 0, xe: (o.xenon ?? 0) / 100, io: 0, hrs: 720 });
    if (o.scrammed != null) { const t = Math.max(30, o.scrammed); return Object.assign(s, { mode: 'scram', z: 0, sp: 30, n: 0, xe: 1, io: Math.exp(-LI * t), hrs: t / 3600 }); }
    if (o.heat) { // critical and warming up: o.heat is the reactor pressure in bar
      const T = tsat(o.heat), f = 0.008; Object.assign(s, { mode: 'heat', p: o.heat, tw: T, sp: 30, w: 34, n: f, q: FULL * f, xe: 0, io: 0, tfw: 60 }); s.z = X.bisect(z => rho(z, T + DTF * f, T, 0, 0, 0), 5, 100); return s; }
    if (o.hot || o.power === 0) return Object.assign(s, { mode: 'hot', z: 0, sp: 30, n: 0, xe: (o.xenon ?? 150) / 100, io: 0.35 * (o.xenon ?? 150) / 150, hrs: o.hours ?? 9 });
    const f = clamp((o.power ?? 100) / 100, 0.02, 1.05); s.n = f; s.q = FULL * f;
    s.io = f; s.xe = o.xenon != null ? o.xenon / 100 : (LX + SX) * f / (LX + SX * f);
    const tf = T70 + DTF * f, tfw = 215 * Math.pow(f, 0.22) - (f < 0.2 ? (0.2 - f) * 400 : 0), st0 = s.q * 1000 / (hfg(T70) + hf(T70) - hf(tfw));
    const at = (z, w) => { const W = WCORE * w / 100; return rho(z, tf, T70, voidSS(boil(s.q, W, st0 / W * (hf(T70) - hf(tfw)), 70) / W, 70), s.xe, 0); };
    if (f >= 0.7 && at(82, 104) > 0 && at(82, 45) < 0) s.w = X.bisect(w => at(82, w), 45, 104);
    else { s.w = f >= 0.4 ? 62 : 45; s.z = X.bisect(z => at(z, s.w), 5, 100); }
    s.sp = clamp(Math.sqrt(Math.max(0, s.w * s.w - natural(s.q) ** 2)) / 95.4 * 90, 30, 100); s.tfw = tfw;
    return s;
  }

  // ================= 1. REACTOR CORE =================
  const RX = {
    id: 'rx', tab: 'Reactor', name: 'Reactor core and recirculation', short: 'RX', hue: '#7f8dff', pad: [-60, -20, 60, 50],
    blurb: '764 fuel assemblies stand in water at 286 °C and split uranium atoms at a steady rate. Rods pull the power down or let it rise, and the recirculation pumps trim it: more flow sweeps the steam bubbles out of the core, and water without bubbles makes the reaction go faster.',
    kpis: ['NI-101', 'ZI-104', 'FI-105', 'JI-108', 'XI-112', 'TI-111'],
    pens: ['NI-101', 'FI-105', 'ZI-104', 'XI-113', 'XI-114', 'JI-108'],
    init(S, o) {
      const { T, V, P, C, F } = mk('rx');
      const s = startState(o), ds = o.decay ?? 1, dk = DEC.map(([a, t]) => (s.hrs == null ? s.n : Math.exp(-s.hrs * 3600 / t)) * (s.mode === 'cold' && o.decay == null ? 0.5 : 1));
      const n0 = s.n || SRC / 6000;
      S.u.rx = { s0: s, n: n0, c: [n0, n0, n0], dk, ds, tf: s.tw + DTF * (s.n ? s.q / FULL : 0.01), tcl: s.tw + 19 * (s.q / FULL) * (s.n ? 1 : 0), qr: s.n ? s.q / FULL : 0.01, a: 0, io: s.io, xe: s.xe, z: s.z, sa: s.sp, sb: s.sp, w: s.w, qc: s.n ? s.q : 0,
        lg: Math.log10(n0 * 100), sur: 0, qth: s.q, decay: 0, scram: s.mode === 'scram', why: s.mode === 'scram' ? 'reactor scram on the shift before' : '', tScram: s.mode === 'scram' ? -(o.scrammed || 0) : -1, boron: (o.boron || 0) * 0.3, niOff: 0, h2: 0, dmg: 0, cov: 1, block: '' };
      { const u = S.u.rx; u.w = flowOf(u.sa, u.sb, u.qc); if (s.n) { const f = s.tfw, W = WCORE * u.w / 100, m = s.q * 1000 / (hfg(s.tw) + hf(s.tw) - hf(f)); u.a = voidSS(boil(s.q, W, m / W * (hf(s.tw) - hf(f)), s.p) / W, s.p); } }
      T('NI-101', { desc: 'Reactor power (neutron monitors)', eu: '%', hi: 125, dec: 1, v: 100, alm: { h: 108, hh: 118 } });
      T('NI-102', { desc: 'Start-up range power (log scale, 2 = 100 %)', eu: 'log %', lo: -7, hi: 2.2, dec: 2, v: 2 });
      T('XI-103', { desc: 'Rate of power change (start-up rate)', eu: 'dec/min', lo: -2, hi: 3, dec: 2, v: 0, alm: { h: 1, hh: 2 } });
      T('ZI-104', { desc: 'Control rods withdrawn', eu: '%', dec: 1, v: 82 });
      T('FI-105', { desc: 'Core flow', eu: '%', hi: 110, dec: 1, v: 100 });
      T('SI-106', { desc: 'Recirculation pump A speed', eu: '%', hi: 110, dec: 1, v: 90 });
      T('SI-107', { desc: 'Recirculation pump B speed', eu: '%', hi: 110, dec: 1, v: 90 });
      T('JI-108', { desc: 'Reactor heat output', eu: 'MW', hi: 4000, dec: 0, v: 3300 });
      T('JI-109', { desc: 'Decay heat (fission products)', eu: 'MW', hi: 300, dec: 1, v: 215 });
      T('TI-110', { desc: 'Fuel centre temperature, hottest rod', eu: '°C', hi: 3000, dec: 0, v: 1650, alm: { h: 2200, hh: 2700 } });
      T('TI-111', { desc: 'Cladding temperature, hottest rod', eu: '°C', hi: 1400, dec: 0, v: 305, alm: { h: 550, hh: 1100 } });
      T('XI-112', { desc: 'Boiling margin of the hottest assembly (1.00 = dries out)', eu: '', lo: 0.8, hi: 3, dec: 2, v: 1.45, alm: { l: 1.25, ll: 1.1 } });
      T('XI-113', { desc: 'Steam bubbles in the core (void)', eu: '%', dec: 1, v: 42 });
      T('XI-114', { desc: 'Xenon in the fuel (100 = normal at full power)', eu: '%', hi: 250, dec: 0, v: 100 });
      T('XI-115', { desc: 'Net reactivity', eu: 'pcm', lo: -600, hi: 300, dec: 0, v: 0 });
      T('AI-116', { desc: 'Boron in the reactor water', eu: 'ppm', hi: 1500, dec: 0, v: 0 });
      V('ZV-104', { desc: 'Rod drive demand (position)', pos: 82, stroke: 600 });
      V('SV-105', { desc: 'Recirculation speed demand', pos: 90, stroke: 40 });
      P('P-105A', { desc: 'Recirculation pump A', rated: 6000, run: true });
      P('P-105B', { desc: 'Recirculation pump B', rated: 6000, run: true });
      C('ZIC-104', { desc: 'Control rod bank position', pv: 'ZI-104', out: 'ZV-104', sp: 82, op: 82, kp: 1, ti: 40 });
      C('JIC-101', { desc: 'Reactor power, by recirculation flow', pv: 'NI-101', out: 'SV-105', sp: 100, hi: 125, kp: 0.9, ti: 30, op: 90, from: 'JIC-301', cas: () => S.ctl['JIC-301'] ? S.ctl['JIC-301'].sp / 11 : 100 });
      { const u = S.u.rx, z = S.ctl['ZIC-104'], j = S.ctl['JIC-101'], s = u.s0;
        S.vlv['ZV-104'].pos = S.vlv['ZV-104'].cmd = z.op = z.sp = s.z; st('ZI-104', s.z);
        S.vlv['SV-105'].pos = S.vlv['SV-105'].cmd = j.op = s.sp; j.olo = 30; j.sp = s.n * 100; if (s.n < 0.3) j.mode = 'MAN'; else j.mode = 'AUTO';
        j.cas = () => { const t = S.ctl['JIC-301'] ? clamp(S.ctl['JIC-301'].sp / 11, 30, 105) : 100; return j.sp + clamp(t - j.sp, -0.05, 0.05); }; // the load target moves the reactor at 12 % a minute at most
        // the rod control is a positioner: in AUTO the rods simply go to the setpoint, as far as the rod block lets them
        z.outFn = () => { const v = S.vlv['ZV-104'], want = z.mode === 'AUTO' ? z.sp : z.op; if (z.mode === 'AUTO') z.op = want; v.cmd = u.scram ? 0 : u.block && want > v.pos ? v.pos : want; };
        S.pmp['P-105A'].permit = S.pmp['P-105B'].permit = () => alive(S).norm ? null : 'No power on the normal buses: the recirculation pumps cannot start.'; }
      F('rx-map', { at: 'RPV', label: 'Reactor engineer: run a core power map', dur: 180, act: S => `Core map: hottest assembly at ${g('XI-112').toFixed(2)} boiling margin, power shape normal.` });
      F('rx-rod', { at: 'CRD', label: 'Repair the control rod drive', dur: 420, act: S => { const u = S.u.rx, a = u.drift, b = u.stick; u.drift = 0; u.stick = 0; PL.clearAlm('RX.DRIFT'); if (b) return 'Blocked scram valves found and freed. ' + (u.scram ? 'The rods are driving in now.' : 'All rods will move on the next scram.'); return a ? 'The drifting rod was moved back into its notch and its drive valve was replaced.' : 'Rod drive water unit checked. No fault found.'; } });
      F('rx-ni', { at: 'RPV', label: 'Calibrate the neutron monitors against the heat balance', dur: 240, act: S => { const u = S.u.rx, d = u.niOff; u.niOff = 0; return Math.abs(d) > 0.5 ? `Neutron monitors read ${Math.abs(d).toFixed(0)} % too ${d < 0 ? 'low' : 'high'}. They agree with the heat balance again.` : 'Neutron monitors agree with the heat balance.'; } });
      reg(S, RX);
    },
    step(S, dt) {
      const u = S.u.rx, v = S.u.vsl, pw = alive(S), p = v.p, tw = v.tw;
      // ---- control rods: a scram drives them in within 3.5 seconds, normal travel follows the demand
      const zv = S.vlv['ZV-104'], zc = S.ctl['ZIC-104'];
      if (u.scram) {
        const stop = u.stick ? Math.min(u.z, u.stop ?? 68) : 0;
        if (u.z > stop) u.z = Math.max(stop, u.z - 28 * dt); zv.pos = u.z; zv.cmd = u.z;
        PL.hold('ZIC-104', 'the reactor is scrammed, reset the scram first (tap the reactor building)', true); zc.op = zc.sp = u.z;
      } else {
        if (zc.lock) { PL.hold('ZIC-104', null); zc.mode = 'AUTO'; zc.sp = zc.op = u.z; zv.cmd = u.z; }
        zv.stroke = u.n < 0.1 && zv.cmd > zv.pos ? (u.z < 25 ? 500 : u.z < 40 ? 2500 : 4000) : 600; // below 10 % power the rods are pulled notch by notch
        u.z = zv.pos;
      }
      if (u.drift) { u.dz = Math.min(1.1, (u.dz || 0) + 0.004 * dt); PL.raise('RX.DRIFT', 'A control rod is moving out without a command', 2, { unit: 'rx', live: true }); } else u.dz = Math.max(0, (u.dz || 0) - 0.05 * dt);
      const z = clamp(u.z + (u.scram ? 0 : u.dz), 0, 100); st('ZI-104', z);
      // ---- recirculation: two pumps plus natural circulation
      for (const [k, id] of [['sa', 'P-105A'], ['sb', 'P-105B']]) {
        const m = S.pmp[id]; if (m.run && !pw.norm) { m.run = false; PL.log('sys', `${id} stopped: no power on the normal buses`); }
        const want = m.run ? S.vlv['SV-105'].pos : 0; u[k] = want > u[k] ? Math.min(want, u[k] + 4 * dt) : lag(u[k], want, 4, dt); m.load = Math.pow(u[k] / 90, 3);
      }
      st('SI-106', u.sa); st('SI-107', u.sb);
      const wT = flowOf(u.sa, u.sb, u.qc) * clamp((v.L + 520) / 200, 0.1, 1); u.w = lag(u.w, wT, 2, dt); st('FI-105', u.w);
      const W = WCORE * u.w / 100, jc = S.ctl['JIC-101'], pumps = S.pmp['P-105A'].run || S.pmp['P-105B'].run;
      if (u.scram || !pumps) { PL.hold('JIC-101', u.scram ? 'the reactor is scrammed, recirculation runs at minimum speed' : 'both recirculation pumps are stopped', true); jc.op = Math.max(30, jc.op - 5 * dt); } else if (jc.lock) PL.hold('JIC-101', null);
      // run-back: the pumps slow down at once until the power is where the remaining equipment can cope with it
      if (u.rb && (u.scram || u.n * 100 < u.rb + 1.5 || S.vlv['SV-105'].pos <= 31)) { u.rb = 0; jc.e1 = null; } else if (u.rb) { const c = S.vlv['SV-105']; c.pos = Math.max(30, c.pos - 5 * dt); jc.op = c.cmd = c.pos; jc.mode = 'AUTO'; jc.sp = u.rb; }
      // ---- steam bubbles: more heat makes them, more flow sweeps them out, a pressure rise squeezes them
      const wb = boil(u.qc * u.cov, W, hf(tsat(p)) - v.hdc, p), aSS = voidSS(wb / W, p);
      u.wb = wb; u.a = clamp(u.a + ((aSS - u.a) / 1.5 - 2.2 * u.a * v.dp / (p + 5)) * dt, 0, 90); st('XI-113', u.a);
      // ---- xenon and iodine, real time constants
      u.io += LI * (u.n - u.io) * dt; u.xe += ((LX + SX) * (0.962 * u.io + 0.038 * u.n) - (LX + SX * u.n) * u.xe) * dt; st('XI-114', u.xe * 100);
      st('AI-116', u.boron / v.M * 1e6);
      // ---- point kinetics with delayed neutrons, prompt-jump form
      const r = rho(z, u.tf, tw, u.a, u.xe, g('AI-116')); u.rho = r; st('XI-115', clamp(r, -600, 300));
      let src = SRC * 100; for (let i = 0; i < 3; i++) src += BET[i] * u.c[i];
      u.n = clamp(src / Math.max(70, BETA - r), 1e-9, 12); for (let i = 0; i < 3; i++) u.c[i] += LAM[i] * (u.n - u.c[i]) * dt;
      const lg = Math.log10(u.n * 100); u.sur = lag(u.sur, clamp((lg - u.lg) / dt * 60, -30, 30), 4, dt); u.lg = lg;
      st('NI-101', Math.max(0, u.n * 100 + u.niOff * clamp(u.n * 5, 0, 1))); st('NI-102', lg); st('XI-103', clamp(u.sur, -2, 3)); S.tags['XI-103'].mute = u.scram;
      // ---- heat: fission, decay heat, fuel storage
      let d = 0; for (let i = 0; i < DEC.length; i++) { u.dk[i] += (u.n - u.dk[i]) * dt / DEC[i][1]; d += DEC[i][0] * u.dk[i]; }
      u.decay = FULL * d * u.ds; u.pth = FULL * (1 - DSUM) * u.n + u.decay; st('JI-109', u.decay);
      u.cov = clamp((v.L + 770) / 370, 0, 1); const cool = u.cov + (1 - u.cov) * 0.04;
      const UA = FULL / DTF, CF = UA * 6; u.qc = UA * (u.tf - tw) * cool; const tf0 = u.tf; u.tf += (u.pth - u.qc) / CF * dt; u.dqf = CF * (u.tf - tf0) / dt;
      u.qr = lag(u.qr, u.pth / FULL, 6, dt); u.qth = u.qc; st('JI-108', Math.max(0, u.qc));
      // ---- hottest rod: boiling margin, cladding, hydrogen from hot cladding
      const cpr = clamp(1.45 * Math.sqrt(u.w / 100) / Math.max(0.02, u.qc / FULL) * (1 - 0.12 * u.dz), 0.8, 3); st('XI-112', cpr);
      if (u.cov < 0.97) { const h2o = Math.max(0, u.tcl - 1000) / 100; u.tcl += (1.35 * u.pth / (CF * 1.25) * (1 - u.cov * 0.3) + 0.04 * h2o * h2o - (u.tcl - tw) * (0.0002 + 0.0012 * u.cov)) * dt; u.tcl = Math.min(u.tcl, 2200); } else u.tcl = lag(u.tcl, tw + 19 * u.qc / FULL + (cpr < 1 ? (1 - cpr) * 1800 : 0), u.tcl > tw + 60 ? 15 : 3, dt);
      st('TI-111', Math.min(1400, u.tcl)); st('TI-110', Math.min(3000, u.tcl + 1345 * u.qr));
      if (u.tcl > 1100) { u.h2 += 0.012 * Math.exp(Math.min(3, (u.tcl - 1100) / 150)) * dt; u.dmg = Math.min(1, u.dmg + dt / 900); }
      if (u.tcl > 1100 && !u.lost) { u.lost = true; PL.raise('RX.FUEL', 'Fuel cladding above 1,100 °C: the fuel is being damaged and makes hydrogen', 1, { unit: 'rx', trip: true, crit: true }); }
      // ---- rod block: power too high for the core flow, or the start-up rate too fast
      const lim = 0.66 * u.w + 42, wasB = u.block; u.block = u.n * 100 > lim ? 'power is too high for the core flow' : u.sur > 1.5 && u.n < 0.2 || wasB === 'the start-up rate is above 1.5 decades a minute' && u.sur > 0.8 ? 'the start-up rate is above 1.5 decades a minute' : '';
      if (!u.scram) PL.hold('ZIC-104', u.block ? `rod block: ${u.block}. Rods can go in, but not out` : null);
      if (u.block && (zc.mode === 'AUTO' ? zc.sp : zc.op) > u.z + 0.2 && !u.scram) PL.raise('RX.BLOCK', `Rod block: ${u.block}`, 2, { unit: 'rx', live: true });
      // ---- balance: water through the core, heat from the fuel
      const mw = W * 3600, hin = v.hdc;
      PL.bal('rx', 'in', 'Water into the core', mw, W * hin); PL.bal('rx', 'in', 'Fission heat', 0, FULL * (1 - DSUM) * u.n * 1000); PL.bal('rx', 'in', 'Decay heat', 0, u.decay * 1000);
      PL.bal('rx', 'out', 'Steam out of the core', wb * 3600, wb * (hf(tsat(p)) + hfg(tsat(p)))); PL.bal('rx', 'out', 'Water back to the pumps', mw - wb * 3600, W * hin + u.qc * 1000 - wb * (hf(tsat(p)) + hfg(tsat(p)))); PL.balAcc('rx', 0, u.dqf * 1000);
    },
    eqActions: {
      RPV: [
        { label: 'Manual scram: all control rods in', fn: S => { if (S.u.rx.scram && !S.u.rx.stick) return 'The reactor is already scrammed, all rods are in.'; NUC.scram('manual scram'); return S.u.rx.stick ? 'Scram signal given. Watch the rods: they may not all go in.' : 'Scram: all rods are driving in. Check that they read zero, then watch pressure and level.'; } },
        { label: 'Reset the scram', fn: S => NUC.resetScram() },
      ],
    },
    faults: [
      { id: 'rx-drift', label: 'A control rod drifts out', apply: S => { S.u.rx.drift = 1; } },
      { id: 'rx-reca', label: 'Recirculation pump A trips', apply: S => { S.pmp['P-105A'].fault = true; PL.tripPump('P-105A', 'motor earth fault'); } },
      { id: 'rx-ni', label: 'Neutron monitors read low', apply: S => { S.u.rx.niOff = -5; } },
      { id: 'rx-atws', label: 'Control rods stick on the next scram', apply: S => { S.u.rx.stick = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 2. VESSEL AND MAIN STEAM =================
  const VSL = {
    id: 'vsl', tab: 'Vessel and steam', name: 'Reactor vessel and main steam', short: 'VSL', hue: '#5fc4ef', pad: [-60, 30, 60, 40],
    blurb: 'The vessel has to stay full of water and at 70 bar. Feedwater comes in as fast as steam leaves, and three signals keep the level: level, steam flow and feedwater flow. Four steam lines run to the turbine. Two valves in each can shut the reactor off from the rest of the plant in four seconds.',
    kpis: ['PI-201', 'LI-202', 'FI-204', 'FI-205', 'TI-206', 'RI-209'],
    pens: ['PI-201', 'LI-202', 'FI-204', 'FI-205', 'FI-207', 'FI-208'],
    init(S, o) {
      const { T, V, P, C, F } = mk('vsl');
      const r0 = S.u.rx, s = r0.s0, f = s.n, w0 = f && s.mode !== 'heat' ? s.q * 1000 / (hfg(s.tw) + hf(s.tw) - hf(s.tfw)) * 3.6 : 0, W0 = WCORE * r0.w / 100;
      S.u.vsl = { p: s.p, L: 0, tw: s.tw, h: hf(s.tw), M: (vol0 - VB * r0.a) * rl(s.tw), hdc: hf(s.tw) - (f ? w0 / 3.6 / W0 * (hf(s.tw) - hf(s.tfw)) : 0), tm: s.tw, dp: 0, vf: 0, dVs: 0, steam: w0, wTurb: w0, wByp: 0, wSrv: 0, wLet: 0, iso: false, isoWhy: '', dem: w0, act: 0, drift: 0, tHi: 0 };
      T('PI-201', { desc: 'Reactor pressure', eu: 'bar', hi: 100, dec: 1, v: 70, alm: { l: 62, h: 72.5, hh: 75 } });
      T('LI-202', { desc: 'Reactor water level (0 = normal, fuel starts at −400)', eu: 'cm', lo: -450, hi: 200, dec: 0, v: 0, alm: { ll: -130, l: -40, h: 40, hh: 60 } });
      T('LI-203', { desc: 'Reactor water level, second channel', eu: 'cm', lo: -450, hi: 200, dec: 0, v: 0 });
      T('FI-204', { desc: 'Main steam flow', eu: 't/h', hi: 8000, dec: 0, v: 6430 });
      T('FI-205', { desc: 'Feedwater flow', eu: 't/h', hi: 8000, dec: 0, v: 6430 });
      T('TI-206', { desc: 'Reactor water temperature', eu: '°C', hi: 350, dec: 0, v: 286 });
      T('FI-207', { desc: 'Relief valve flow to the pool', eu: 't/h', hi: 7000, dec: 0, v: 0, alm: { h: 50 } });
      T('FI-208', { desc: 'Turbine bypass flow', eu: 't/h', hi: 3000, dec: 0, v: 0 });
      T('RI-209', { desc: 'Radiation at the steam lines', eu: 'mSv/h', hi: 20, dec: 1, v: 1.2, alm: { h: 3, hh: 6 } });
      T('XI-210', { desc: 'Heating or cooling rate of the vessel', eu: '°C/h', lo: -200, hi: 200, dec: 0, v: 0, alm: { l: -55, h: 55 } });
      V('XV-211', { desc: 'Steam line isolation valves, inside', kind: 'xv', pos: 100, stroke: 4 });
      V('XV-212', { desc: 'Steam line isolation valves, outside', kind: 'xv', pos: 100, stroke: 4 });
      V('PV-213', { desc: 'Relief valves to the pool', pos: 0, stroke: 2 });
      V('PV-214', { desc: 'Turbine bypass valves', pos: 0, stroke: 3 });
      C('PIC-201', { desc: 'Reactor pressure, by the turbine valves', pv: 'PI-201', sp: 70, hi: 100, kp: 4, ti: 20, dir: -1, op: 88 });
      C('PIC-214', { desc: 'Turbine bypass (opens above its setpoint)', pv: 'PI-201', out: 'PV-214', sp: 71.2, hi: 100, kp: 12, ti: 20, dir: -1, op: 0 });
      C('PIC-213', { desc: 'Relief valves (open above their setpoint)', pv: 'PI-201', out: 'PV-213', sp: 76, hi: 100, kp: 12, ti: 15, dir: -1, op: 0 });
      C('LIC-202', { desc: 'Reactor water level (sets the feedwater flow)', pv: 'LI-202', sp: 0, lo: -450, hi: 200, kp: 1.2, ti: 140, op: 50 });
      { const c = S.ctl['PIC-201'], q = S.vlv; c.op = clamp(88 * f, 0, 100);
        c.outFn = op => { const t = S.u.tg; if (t && t.brk && !t.trip && q['SV-301']) q['SV-301'].cmd = op; };
        const by = s.mode === 'hot' || s.mode === 'scram' ? 3 : f && f < 0.15 && s.mode === 'power' ? w0 / 1607 * 100 : 0; if (by) { S.ctl['PIC-214'].op = q['PV-214'].pos = q['PV-214'].cmd = by; if (by > 5) Object.assign(S.u.vsl, { wTurb: 0, wByp: w0 }); } }
      F('vsl-srv', { at: 'SRV', label: 'Free the relief valve pilot', dur: 420, act: S => { const v = S.u.vsl, a = v.srvStuck; v.srvStuck = 0; PL.clearAlm('VSL.SRV'); return a ? 'The pilot of relief valve C was stuck. It is free again and the valve has closed.' : 'Relief valve pilots checked, all free.'; } });
      F('vsl-lt', { at: 'MSL', label: 'Calibrate the level transmitters', dur: 300, act: S => { const v = S.u.vsl, a = v.drift; v.ltDrift = 0; v.drift = 0; return a > 3 ? `LI-202 read ${a.toFixed(0)} cm too high. It is calibrated and agrees with LI-203 again.` : 'Level transmitters checked, no drift found.'; } });
      F('vsl-chem', { at: 'MSL', label: 'Take a reactor water sample', dur: 240, act: S => { const v = S.u.vsl, b = g('AI-116'); return v.act > 0.05 ? 'Reactor water sample: iodine is well above normal. One or more fuel rods leak. Lower the power to slow the leak down.' : b > 5 ? `Reactor water sample: ${b.toFixed(0)} ppm boron, iodine normal.` : 'Reactor water sample: normal, no boron, iodine low.'; } });
      reg(S, VSL);
    },
    step(S, dt) {
      const v = S.u.vsl, u = S.u.rx, sf = S.u.saf, fw = S.u.fw || { w: v.dem, t: 215 }, tg = S.u.tg || {}, pw = alive(S), q = S.vlv, p = v.p, pa = p + 1.013, ts = tsat(p), hs = hf(ts), lat = hfg(ts), hg = hs + lat;
      // ---- isolation valves
      if (v.iso) { q['XV-211'].cmd = q['XV-212'].cmd = 0; if (q['XV-211'].pos < 5 && !tg.trip && (tg.n || 0) > 900) NUC.turbineTrip('no steam, the steam lines are isolated'); }
      q['XV-211'].why = q['XV-212'].why = v.iso ? `isolated: ${v.isoWhy}. Reopen them at the main steam lines` : null;
      if (v.noAir > 0 && (v.noAir -= dt) <= 0) PL.log('radio', 'The control air to the steam line isolation valves is back.', 'Outside crew');
      const isoP = Math.min(q['XV-211'].pos, q['XV-212'].pos) / 100;
      // ---- steam flows, kg/s: turbine, bypass, relief valves
      const lineF = a => (isoP <= 0.001 ? 0 : a / Math.hypot(1, a / (8 * isoP))), full = REF.w / 71.013;
      const sv = q['SV-301'] ? pos(S, 'SV-301') / 0.88 : 1, stop = q['XV-302'] ? pos(S, 'XV-302') : 1, aT = Math.min(sv, stop * 3), aB = 0.25 * pos(S, 'PV-214'), aAll = lineF(aT + aB) * Math.hypot(1, 1 / 8);
      const wl = p < 0.05 ? 0 : full * pa * aAll * Math.min(1, p / 3), wT = aT + aB > 0 ? wl * aT / (aT + aB) : 0, wB = wl - wT;
      const stuck = v.srvStuck ? 0.065 : 0, pc = g('PI-603') / 1000, aR = 0.85 * pos(S, 'PV-213') + stuck, wR = p < 0.05 ? 0 : full * pa * aR * clamp((p - pc) / 3, 0, 1);
      if (stuck && wR > 5) PL.raise('VSL.SRV', 'A relief valve is open: steam goes to the pool', 1, { unit: 'vsl', live: true });
      const wP = sf ? (sf.wsR || 0) + (sf.wsH || 0) : 0, lkS = sf ? sf.lkS || 0 : 0, lkL = sf ? sf.lkL || 0 : 0;
      const out = wT + wB + wR + wP + lkS;
      // ---- water in: feedwater and emergency pumps; water out: leak, clean-up let-down while the level is high at low power
      const wF = Math.max(0, fw.w || 0) / 3.6, hF = hf(fw.t ?? 215), wI = sf ? (sf.wR || 0) + (sf.wH || 0) + (sf.wL || 0) + (sf.wS || 0) : 0, hI = sf ? hf(sf.tInj || 30) : 126;
      v.wLet = pw.norm && u.qc < 0.15 * FULL && !u.scram || pw.norm && v.tw < 150 ? lag(v.wLet, clamp((v.L - 3) * 12, 0, 160), 20, dt) : lag(v.wLet, 0, 10, dt); const wD = v.wLet / 3.6;
      // ---- pressure: steam made in the core and by flashing, against steam drawn off (implicit, so that it stays stable)
      const wb = u.wb || 0, dh = v.h - hs, F = v.M / ((dh > 0 ? 2 : 6) * lat), Vs = clamp(300 - v.L / 100 * AV, 80, 520), d1 = 0.05, hp = (hf(tsat(p + d1)) - hs) / d1, rp = (rg(p + d1) - rg(p)) / d1;
      let dp = (wb + F * dh - out - rg(p) * v.dVs) * dt / (Vs * rp + dt * F * hp + dt * out / pa), fl;
      if (p + dp < 0) { dp = -p; fl = Math.max(0, F * dh - F * hp * dp); } else fl = F * (dh - hp * dp);
      if (p <= 0 && dp <= 0 && dh < 0) fl = 0;
      const E0 = v.M * v.h + Vs * rg(p) * hg, M0 = v.M + Vs * rg(p);
      v.p = p + dp; v.dp = lag(v.dp, dp / dt, 0.4, dt); v.fl = fl;
      // ---- water mass and heat
      const loss = 1.2 * clamp((v.tw - 40) / 246, 0, 1.2), qm = 1500 * (v.tw - v.tm), dMl = wF + wI - wb - fl - lkL - wD; v.tm += (v.tw - v.tm) / 300 * dt;
      const eIn = u.qc * 1000 - wb * (hg - v.h) - fl * (hg - v.h) + wF * (hF - v.h) + wI * (hI - v.h) - qm - loss * 1000;
      v.h = Math.max(40, v.h + eIn / Math.max(20e3, v.M) * dt); v.M = Math.max(15e3, v.M + dMl * dt); v.tw = thf(v.h);
      const Wc = WCORE * u.w / 100; v.hdc = lag(v.hdc, v.h - clamp((wF * (v.h - hF) + wI * (v.h - hI)) / Math.max(200, Wc), 0, 700), 4, dt);
      // ---- level: water plus bubbles. A pressure drop or more bubbles lift it for a moment (swell), the reverse shrinks it
      v.vf = lag(v.vf, clamp(0.045 * Math.max(0, fl), 0, 45), 5, dt);
      const L = (v.M / rl(v.tw) + VB * u.a + v.vf - vol0) / AV * 100; v.dVs = lag(v.dVs, clamp(-(L - v.L) / 100 * AV / dt, -8, 8), 1, dt); v.L = L;
      if (v.ltDrift) v.drift = Math.min(75, v.drift + 0.075 * dt);
      const LI = clamp(L + v.drift, -450, 200); st('LI-202', LI); st('LI-203', clamp(L, -450, 200)); if (Math.abs(v.drift) > 15) PL.raise('VSL.LTDEV', 'Level transmitters LI-202 and LI-203 disagree', 2, { unit: 'vsl', live: true, tag: 'LI-203' });
      if (v.p > 65) v.up = true; S.tags['PI-201'].mute = !v.up; st('PI-201', v.p); st('TI-206', v.tw); st('XI-210', clamp((v.tw - v.tm) / 300 * 3600, -200, 200));
      v.wTurb = wT * 3.6; v.wByp = wB * 3.6; v.wSrv = wR * 3.6; v.steam = v.wTurb + v.wByp;
      st('FI-204', lag(g('FI-204'), v.steam, 0.6, dt)); st('FI-205', lag(g('FI-205'), wF * 3.6, 0.6, dt)); st('FI-207', v.wSrv < 0.5 ? 0 : v.wSrv); st('FI-208', v.wByp < 0.5 ? 0 : v.wByp);
      // ---- radiation at the steam lines: short-lived nitrogen follows the power, a leaking rod adds gas
      if (v.fuelLeak) v.act = Math.min(1.2, v.act + dt / 1500 * clamp(u.n, 0.02, 1.2) ** 2 * v.fuelLeak);
      st('RI-209', lag(g('RI-209'), (0.05 + 1.15 * Math.min(2, u.n) + 5.2 * v.act * Math.min(1.2, u.n + 0.05) + 60 * u.dmg) * (isoP > 0.01 ? 1 : 0.3), 8, dt));
      // ---- feedwater demand, three signals: steam flow plus a level correction (LIC-202 at 50 % means feedwater = steam)
      v.ff = lag(v.ff ?? v.steam, v.steam, 3, dt);
      { const f = S.ctl['FIC-505'], c = S.ctl['LIC-202']; if (f && f.mode !== 'CAS' && c.mode === 'AUTO' && !u.scram) { c.op = clamp(50 + (g('FI-205') - v.ff) / 6000 * 50, 0, 100); c.e1 = null; } } // the level controller follows along while the flow is on its own setpoint: no jump on the way back to CAS
      v.dem = clamp(v.ff + (S.ctl['LIC-202'].op - 50) / 50 * 6000, 0, 7600);
      if (u.scram && !v.hand) { const lc = S.ctl['LIC-202']; v.dem = Math.min(v.dem, clamp((lc.sp - 5 - g('LI-202')) * 22, 0, 1500)); if (lc.mode === 'AUTO') lc.op = clamp(lc.op, 35, 65); } // after a scram the feedwater follows a gentle curve, so that the level does not overshoot
      // ---- who holds the pressure: turbine valves on the grid, bypass otherwise, relief valves when both are cut off
      const on = !!tg.brk && !tg.trip, c1 = S.ctl['PIC-201'], c2 = S.ctl['PIC-214'], c3 = S.ctl['PIC-213'];
      if (!on) { PL.hold('PIC-201', tg.trip ? 'the turbine is tripped, the bypass valves hold the pressure (PIC-214)' : 'the generator is not on the grid, the bypass valves hold the pressure (PIC-214)', true); if (q['SV-301']) c1.op = q['SV-301'].pos; }
      else if (c1.lock) { PL.hold('PIC-201', null); c1.mode = 'AUTO'; c1.sp = Math.min(70, c2.sp - 1.2); }
      if (v.on && !on && tg.trip && c2.mode === 'AUTO') { c2.op = Math.max(c2.op, clamp(v.steam / 1607 * 100, 0, 100)); c2.e1 = null; } v.on = on;
      const vac = !S.u.cnd || S.u.cnd.ok !== false;
      if (!vac) { PL.hold('PIC-214', 'the condenser has lost its vacuum, the bypass valves are locked shut', true); c2.op = 0; } else if (c2.lock) { PL.hold('PIC-214', null); c2.mode = 'AUTO'; }
      if (v.ads && !pw.dc) { v.ads = false; PL.log('sys', 'Relief valves close: no battery power for the pilots'); }
      if (v.ads) { PL.hold('PIC-213', 'the relief valves are held open to depressurize the reactor', true); c3.op = 45; } else if (c3.lock) { PL.hold('PIC-213', null); c3.mode = 'AUTO'; c3.op = 0; }
      protect(S, dt, isoP);
      // ---- balance
      const M1 = v.M + clamp(300 - v.L / 100 * AV, 80, 520) * rg(v.p), hg1 = hf(tsat(v.p)) + hfg(tsat(v.p)), E1 = v.M * v.h + (M1 - v.M) * hg1; v.aM = lag(v.aM || 0, (M1 - M0) / dt, 2, dt); v.aE = lag(v.aE || 0, (E1 - E0) / dt, 2, dt);
      const B = (d, n, w, h) => PL.bal('vsl', d, n, w * 3600, w * h);
      B('in', 'Feedwater', wF, hF); PL.bal('vsl', 'in', 'Heat from the core', 0, u.qc * 1000); B('in', 'Emergency and boron pumps', wI, hI);
      B('out', 'Steam to the turbine', wT, hg); B('out', 'Steam to the bypass', wB, hg); B('out', 'Steam to the pool', wR + wP, hg); B('out', 'Leak into the containment', lkS + lkL, lkL > 0 ? v.h : hg); B('out', 'Clean-up let-down', wD, v.h); PL.bal('vsl', 'out', 'Heat into vessel steel and losses', 0, qm + loss * 1000);
      PL.balAcc('vsl', v.aM * 3600, v.aE);
    },
    eqActions: {
      MSL: [
        { label: 'Close the steam line isolation valves', fn: S => { NUC.isolate('closed by the operator'); return 'Isolation valves closing. The reactor scrams and the relief valves take the pressure.'; } },
        { label: 'Open the steam line isolation valves', fn: S => NUC.unisolate() },
      ],
      SRV: [{ label: 'Depressurize the reactor through the relief valves', fn: S => { if (!alive(S).dc) return 'No battery power for the relief valve pilots.'; S.u.vsl.ads = true; PL.log('op', 'Relief valves opened to depressurize the reactor'); return 'Relief valves open. Pressure falls fast: the low-pressure pumps take over below 20 bar.'; } }, { label: 'Close the relief valves', fn: S => { S.u.vsl.ads = false; S.u.saf.adsT = -600; PL.log('op', 'Relief valves told to close'); return S.u.vsl.srvStuck ? 'Relief valves told to close. One stays open: free its pilot.' : 'Relief valves told to close.'; } }],
    },
    faults: [
      { id: 'vsl-srv', label: 'A relief valve sticks open', apply: S => { S.u.vsl.srvStuck = 1; } },
      { id: 'vsl-msiv', label: 'Steam line isolation valves close', apply: S => { NUC.isolate('loss of control air'); S.u.vsl.noAir = 3000; } },
      { id: 'vsl-lt', label: 'Level transmitter drifts high', apply: S => { S.u.vsl.ltDrift = 1; } },
      { id: 'vsl-fuel', label: 'A fuel rod starts to leak', apply: S => { S.u.vsl.fuelLeak = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 6. EMERGENCY COOLING AND CONTAINMENT =================
  const SAF = {
    id: 'saf', tab: 'Emergency cooling', name: 'Emergency cooling and containment', short: 'ECC', hue: '#e5533d', pad: [-60, -75, 60, 40],
    blurb: 'If feedwater is lost the fuel still makes heat, so water has to get in some other way. Two steam-driven pumps work at full pressure and need no power from outside. The big electric pumps only push below 20 bar. The pool under the reactor takes the steam, and the pool itself has to be cooled.',
    kpis: ['TI-602', 'PI-603', 'LI-601', 'FI-606', 'FI-607', 'LI-605'],
    pens: ['TI-602', 'PI-603', 'LI-601', 'FI-606', 'FI-607', 'LI-202'],
    init(S, o) {
      const { T, V, P, C, F } = mk('saf');
      S.u.saf = { inj: 0, sig: false, iso: false, mode: 'pool', mp: 3375e3, ps: 0, pn: 0, leak: 0, wR: 0, wH: 0, wL: 0, wS: 0, tInj: 28, suct: 'tank', adsT: 0, h2: 0 };
      T('LI-601', { desc: 'Pool level', eu: 'm', hi: 8, dec: 2, v: 3.75, alm: { l: 3.4, h: 4.3 } });
      T('TI-602', { desc: 'Pool temperature', eu: '°C', hi: 140, dec: 1, v: 27, alm: { h: 35, hh: 49 } });
      T('PI-603', { desc: 'Containment pressure (above outside air)', eu: 'mbar', hi: 4000, dec: 0, v: 10, alm: { h: 60, hh: 120 } });
      T('TI-604', { desc: 'Containment air temperature', eu: '°C', hi: 200, dec: 0, v: 55, alm: { h: 66 } });
      T('LI-605', { desc: 'Condensate storage tank level', eu: '%', dec: 1, v: 88, alm: { l: 30, ll: 10 } });
      T('FI-606', { desc: 'Small steam-driven pump flow (RCIC)', eu: 't/h', hi: 200, dec: 0, v: 0 });
      T('FI-607', { desc: 'Large steam-driven pump flow (HPCI)', eu: 't/h', hi: 1500, dec: 0, v: 0 });
      T('FI-608', { desc: 'Low-pressure injection flow', eu: 't/h', hi: 10000, dec: 0, v: 0 });
      T('JI-609', { desc: 'Heat removed from the pool', eu: 'MW', hi: 100, dec: 1, v: 0 });
      T('AI-610', { desc: 'Hydrogen in the containment', eu: '%', hi: 10, dec: 1, v: 0, alm: { h: 2, hh: 4 } });
      T('RI-611', { desc: 'Radiation in the containment', eu: 'Sv/h', hi: 100, dec: 2, v: 0.02, alm: { h: 1 } });
      T('FI-612', { desc: 'Leakage into the containment sump', eu: 'm³/h', hi: 50, dec: 2, v: 0.4, alm: { h: 1.1, hh: 5 } });
      V('FV-606', { desc: 'RCIC turbine governor', pos: 0, stroke: 6 });
      V('FV-607', { desc: 'HPCI turbine governor', pos: 0, stroke: 8 });
      V('FV-608', { desc: 'Low-pressure injection valves', pos: 0, stroke: 15 });
      V('TV-609', { desc: 'Pool cooler water valve', pos: 0, stroke: 20 });
      V('XV-613', { desc: 'Filtered containment vent', kind: 'xv', pos: 0, stroke: 20 });
      P('P-606', { drv: 'Steam turbine', desc: 'RCIC steam-driven pump', rated: 0, run: false, auto: true });
      P('P-607', { drv: 'Steam turbine', desc: 'HPCI steam-driven pump', rated: 0, run: false, auto: true });
      P('P-608A', { desc: 'Low-pressure injection and pool cooling pump A', rated: 180, run: false, auto: true });
      P('P-608B', { desc: 'Low-pressure injection and pool cooling pump B', rated: 180, run: false, auto: true });
      P('P-614', { desc: 'Boron injection pump', rated: 60, run: false });
      C('FIC-606', { desc: 'RCIC flow', pv: 'FI-606', out: 'FV-606', sp: 140, hi: 200, kp: 0.6, ti: 8, op: 0 });
      C('FIC-607', { desc: 'HPCI flow', pv: 'FI-607', out: 'FV-607', sp: 1100, hi: 1500, kp: 0.6, ti: 8, op: 0 });
      C('TIC-602', { desc: 'Pool cooling', pv: 'TI-602', out: 'TV-609', sp: 27, hi: 140, kp: 5, ti: 60, dir: -1, op: 0 });
      { const P6 = S.pmp, u = S.u.saf, lowS = () => S.u.vsl.p < 7 ? 'Reactor pressure is too low to drive the steam turbine (below 7 bar).' : !alive(S).dc ? 'No battery power for the controls.' : S.u.vsl.L > 55 ? 'Reactor level is high: the pump stays stopped above +55 cm.' : null;
        P6['P-606'].permit = () => u.rcicBad === 2 ? 'The RCIC trip valve has to be latched by hand in the pump room first.' : lowS(); P6['P-607'].permit = () => u.hpciBad ? 'HPCI does not start: its oil pump has no pressure.' : lowS();
        P6['P-608A'].permit = () => alive(S).a ? null : 'No voltage on safety bus A.'; P6['P-608B'].permit = () => alive(S).b ? null : 'No voltage on safety bus B.';
        P6['P-614'].permit = () => alive(S).a || alive(S).b ? null : 'No voltage on the safety buses.'; }
      F('saf-rcic', { at: 'RCIC', label: 'Latch the RCIC trip valve by hand', dur: 300, act: S => { const u = S.u.saf, b = u.rcicBad; u.rcicBad = 0; S.pmp['P-606'].fault = false; if (b) { PL.resetPump('P-606'); return 'The RCIC trip valve is latched again. The pump can be started.'; } return 'RCIC trip valve is latched.'; } });
      F('saf-walk', { at: 'POOL', label: 'Check the pool and the pump rooms', dur: 240, act: S => `Pump rooms dry, pool at ${g('TI-602').toFixed(0)} °C.` });
      F('saf-cst', { at: 'CST', label: 'Refill the condensate storage tank from the fire main', dur: 600, act: S => { st('LI-605', Math.min(100, g('LI-605') + 25)); return 'Storage tank refilled.'; } });
      reg(S, SAF);
    },
    step(S, dt) {
      const u = S.u.saf, v = S.u.vsl, r = S.u.rx, pw = alive(S), p = v.p, Pm = S.pmp, q = S.vlv, tp = g('TI-602'), pc = g('PI-603') / 1000;
      // ---- steam-driven pumps: reactor steam drives them, the batteries control them
      for (const [id, cid, fv, tag, cap, wk, sk, nm, pmin, stm] of [['P-606', 'FIC-606', 'FV-606', 'FI-606', 170, 'wR', 'wsR', 'RCIC', 5, 0.085], ['P-607', 'FIC-607', 'FV-607', 'FI-607', 1300, 'wH', 'wsH', 'HPCI', 7, 0.075]]) {
        const m = Pm[id], c = S.ctl[cid];
        if (m.run && id === 'P-606' && u.rcicBad) { u.rcicBad = 2; m.fault = true; PL.tripPump(id, 'overspeed trip valve let go at start'); }
        if (m.run && id === 'P-607' && u.hpciBad) { m.run = false; PL.raise('SAF.HPCI', 'HPCI failed to start: no oil pressure', 1, { unit: 'saf', live: true }); }
        if (m.run && !pw.dc) { m.run = false; PL.log('sys', `${nm} stopped: no battery power for the governor`); }
        if (m.run && p < pmin) { m.run = false; PL.log('sys', `${nm} stopped: reactor pressure is too low to drive it`); }
        if (m.run && u.suct === 'pool' && tp > 115) PL.tripPump(id, 'bearing oil too hot, the pool water is above 115 °C');
        if (m.run && c.lock) { PL.hold(cid, null); c.mode = 'AUTO'; c.op = 10; if (c.sp < c.hi * 0.1) c.sp = id === 'P-606' ? 140 : 1100; }
        if (!m.run) { PL.hold(cid, `the ${nm} pump is stopped`, true, false, !m.trip); c.op = 0; }
        const w = m.run ? cap * pos(S, fv) * Math.min(1.05, Math.sqrt((p + 1) / 50)) : 0; st(tag, w < 0.5 && !m.run && g(tag) < 0.5 ? 0 : lag(g(tag), w, 4, dt)); u[wk] = g(tag) / 3.6; u[sk] = u[wk] * stm; m.load = g(tag) / (cap * 0.85);
      }
      if (u.suct === 'tank' && g('LI-605') < 10) { u.suct = 'pool'; PL.log('sys', 'Storage tank low: RCIC and HPCI now take their water from the pool'); } else if (u.suct === 'pool' && g('LI-605') > 20) { u.suct = 'tank'; PL.log('sys', 'RCIC and HPCI take their water from the storage tank again'); }
      // ---- electric pumps: injection below 20 bar, or pool cooling
      for (const [id, k] of [['P-608A', 'a'], ['P-608B', 'b']]) if (Pm[id].run && !pw[k]) { Pm[id].run = false; PL.log('sys', `${id} stopped: safety bus ${k.toUpperCase()} is dead`); u.re = true; }
      const np = (Pm['P-608A'].run ? 1 : 0) + (Pm['P-608B'].run ? 1 : 0), inj = u.mode === 'inj';
      if (inj && np && p < 20) u.full = u.full ? v.L > -20 : v.L > 30; else u.full = false;
      q['FV-608'].cmd = inj && np && p < 20 && !u.full ? 100 : 0; q['FV-608'].why = inj ? null : 'the electric pumps are lined up to cool the pool';
      const wL = np && p < 20 ? np * 4500 * Math.sqrt(1 - p / 20) * pos(S, 'FV-608') : 0; st('FI-608', g('FI-608') < 1 && wL < 1 ? 0 : lag(g('FI-608'), wL, 2, dt)); u.wL = g('FI-608') / 3.6;
      Pm['P-608A'].load = Pm['P-608B'].load = np ? 0.6 + 0.4 * (inj ? g('FI-608') / 4500 / np : 1) : 0;
      const c6 = S.ctl['TIC-602'], cooling = np > 0 && !inj;
      if (!cooling) { PL.hold('TIC-602', np ? 'the electric pumps are lined up to the reactor, not to the pool coolers' : 'no electric pump is running, start P-608A or P-608B first', true, false, !Pm['P-608A'].trip && !Pm['P-608B'].trip); c6.op = 0; } else if (c6.lock) { PL.hold('TIC-602', null); c6.mode = 'AUTO'; c6.sp = 27; }
      const sw = S.tags['FI-709'] ? clamp(g('FI-709') / 5200, 0, 1.2) : 1, qx = cooling ? 0.75 * np * pos(S, 'TV-609') * Math.min(1, sw * 1.2) * Math.max(0, tp - 20) : 0; st('JI-609', lag(g('JI-609'), qx, 10, dt));
      // ---- boron
      const bp = Pm['P-614']; if (bp.run && !pw.a && !pw.b) { bp.run = false; PL.log('sys', 'P-614 stopped: no voltage on the safety buses'); } bp.load = 0.9;
      u.wS = bp.run ? 2.6 : 0; if (bp.run) r.boron += 0.24 * dt; else if (r.boron > 0) r.boron = Math.max(0, r.boron * (1 - dt / 14000 * (pw.norm && !r.scram ? 1 : 0)) - 1e-5 * dt); r.boron = Math.max(0, r.boron - (u.lkL || 0) * r.boron / v.M * dt);
      // ---- leak into the containment: small ones are steam, big ones are hot water that partly flashes
      if (u.leakTo) u.leak = Math.min(u.leakTo, u.leak + 0.55 / 1800 * dt); const lk = u.leak || 0, cl = Math.max(0, p - pc), w1 = 2.2 * Math.pow(lk, 2.4); u.lkS = lk && lk < 1.6 ? w1 * (p + 1) / 71 * Math.min(1, cl / 2) : 0; u.lkL = lk >= 1.6 && v.M > 30e3 ? w1 * Math.sqrt(cl / 70) : 0;
      const wk = u.lkS + u.lkL, fr = u.lkS ? 1 : clamp((v.h - hf(100 + 20 * pc)) / 2200, 0, 0.4), cooler = pw.norm ? 1 : 0;
      const td = 55 + (cooler ? 0 : 45) + 12 * Math.min(4, u.ps / 100) + (tp > 60 ? (tp - 60) * 0.5 : 0); st('TI-604', lag(g('TI-604'), td, cooler ? 500 : 2600, dt));
      const over = Math.max(0, u.ps - 200) * 0.08, cond = u.ps / (cooler ? 550 : 900); u.ps = Math.max(0, u.ps + (0.3 * wk * fr - cond - over) * dt);
      if (r.h2 > (u.h0 || 0)) { u.h2 += (r.h2 - (u.h0 || 0)) * 0.05; u.h0 = r.h2; } const vent = pos(S, 'XV-613'); u.h2 = Math.max(0, u.h2 - u.h2 * vent * dt / 900); st('AI-610', u.h2);
      const pPool = Math.max(0, X.psat(tp) - X.psat(27)) * 900, tgt = 10 + 3.2 * (g('TI-604') - 55) + u.ps + pPool + 10 * u.h2; u.pn = clamp((u.pn || 0) + (-vent * Math.max(0, tgt + (u.pn || 0)) / 300 + (vent ? 0 : -(u.pn || 0) / 40000)) * dt, -900, 0);
      st('PI-603', Math.max(-20, lag(g('PI-603'), tgt + u.pn, 3, dt)));
      st('FI-612', lag(g('FI-612'), Math.min(50, 0.4 + 3.6 * wk * (lk < 1.6 ? 0.7 : 1)), 90, dt)); st('RI-611', lag(g('RI-611'), 0.02 + wk * 0.004 * (1 + 20 * v.act) + 90 * r.dmg * (1 - 0.5 * vent), 60, dt));
      // ---- pool: takes the steam, gives water to the injection pumps
      const hgP = 2770, wIn = v.wSrv / 3.6 + (u.wsR || 0) + (u.wsH || 0), sucP = u.wL + (u.suct === 'pool' ? u.wR + u.wH : 0), hp = 4.19 * tp, sucT = u.suct === 'tank' ? u.wR + u.wH : 0;
      const eP = wIn * (hgP - hp) + wk * ((fr * hgP + (1 - fr) * 450) - hp) - g('JI-609') * 1000 - 25 * (tp - 27), dM = wIn + wk - sucP; u.mp += dM * dt; const tp1 = clamp(tp + eP / (u.mp * 4.19) * dt, 5, 139); st('TI-602', tp1); st('LI-601', u.mp / 900e3);
      st('LI-605', clamp(g('LI-605') - (sucT * dt) / 25e3, 0, 100));
      const wI = u.wR + u.wH + u.wL + u.wS; u.tInj = wI > 0.01 ? ((u.wL + (u.suct === 'pool' ? u.wR + u.wH : 0)) * tp + (sucT + u.wS) * 28) / wI : 28; u.inj = wI * 3.6;
      PL.bal('saf', 'in', 'Relief valve steam', v.wSrv * 1000, v.wSrv / 3.6 * hgP); PL.bal('saf', 'in', 'Exhaust of the steam-driven pumps', ((u.wsR || 0) + (u.wsH || 0)) * 3600, ((u.wsR || 0) + (u.wsH || 0)) * hgP); PL.bal('saf', 'in', 'Leak from the reactor', wk * 3600, wk * (fr * hgP + (1 - fr) * 450)); PL.bal('saf', 'in', 'Storage tank', sucT * 3600, sucT * 117);
      PL.bal('saf', 'out', 'Injection into the reactor', (sucP + sucT) * 3600, sucP * hp + sucT * 117); PL.bal('saf', 'out', 'Pool coolers and losses', 0, g('JI-609') * 1000 + 25 * (tp - 27)); PL.balAcc('saf', dM * 3600, eP + dM * hp);
    },
    eqActions: {
      RHR: [{ label: 'Switch the electric pumps to reactor injection', fn: S => { S.u.saf.mode = 'inj'; PL.log('op', 'Electric pumps lined up to the reactor'); return 'Lined up to the reactor. Flow starts below 20 bar.'; } }, { label: 'Switch the electric pumps to pool cooling', fn: S => { if (S.u.vsl.L < -300) return 'Not possible: reactor level is below −300 cm and needs the water.'; S.u.saf.mode = 'pool'; PL.log('op', 'Electric pumps lined up to the pool coolers'); return S.pmp['P-608A'].run || S.pmp['P-608B'].run ? 'Lined up to cool the pool.' : 'Lined up to cool the pool. Start P-608A or P-608B.'; } }],
    },
    faults: [
      { id: 'saf-leak', label: 'Small steam leak inside the containment', apply: S => { S.u.saf.leak = 0.36; S.u.saf.leakTo = 0.6; } },
      { id: 'saf-loca', label: 'A recirculation pipe breaks', apply: S => { S.u.saf.leak = 12; } },
      { id: 'saf-rcic', label: 'RCIC trips when it starts', apply: S => { S.u.saf.rcicBad = 1; } },
      { id: 'saf-hpci', label: 'HPCI does not start', apply: S => { S.u.saf.hpciBad = 1; } },
    ],
    g: [], m: [],
  };

  // ================= PROTECTION SYSTEM =================
  // reasons that call for a scram right now, first the text for the alarm
  function scramCause(S, isoP) {
    const v = S.u.vsl, u = S.u.rx, hot = v.p > 40 || u.n > 0.05, pw = alive(S), t = S.u.tg;
    if (g('NI-101') >= 118) return 'reactor power above 118 %';
    if (v.p >= 75) return 'reactor pressure above 75 bar';
    if (u.sur >= 2 && u.n < 0.1 && !u.scram) return 'start-up rate above 2 decades a minute';
    if (v.L <= -60) return 'reactor water level below −60 cm';
    if (g('PI-603') >= 120) return 'containment pressure above 120 mbar';
    if (g('RI-209') >= 6) return 'radiation at the steam lines too high';
    if (!pw.norm) return 'loss of the normal power supply';
    if (isoP < 0.9 && hot) return 'steam line isolation valves closed';
    if (t && t.trip && u.qc > 0.3 * FULL && !u.scram) return 'turbine trip above 30 % power';
    return '';
  }
  const autoStart = (S, id, why) => { const m = S.pmp[id]; if (m.run || m.trip || !m.auto) return false; if (m.permit && m.permit()) return false; m.run = true; PL.log('sys', `${id} started by itself: ${why}`); return true; };
  function protect(S, dt, isoP) {
    const v = S.u.vsl, u = S.u.rx, f = S.u.saf, pw = alive(S), L = v.L, Pm = S.pmp; if (!f) return;
    if (S.t < 0) return;
    const why = scramCause(S, isoP); if (why && !u.scram) NUC.scram(why);
    if (u.scram && !S.settling && !S.alarms['RX.SCRAM']) PL.raise('RX.SCRAM', `Reactor scram: ${u.why}`, u.why === 'manual scram' ? 2 : 1, { unit: 'rx' });
    // steam line isolation
    if (!v.iso) { const w = g('RI-209') >= 6 ? 'radiation at the steam lines' : !pw.norm ? 'loss of the normal power supply' : L < -300 ? 'reactor level below −300 cm' : v.p < 58 && u.qc > 0.2 * FULL && !u.scram ? 'steam pressure too low at power' : ''; if (w) NUC.isolate(w); }
    // high level: feed pumps, turbine and the steam-driven emergency pumps stop
    if (L >= 60) {
      for (const id of ['P-505A', 'P-505B', 'P-506']) if (Pm[id] && Pm[id].run) PL.tripPump(id, 'reactor level above +60 cm');
      if (S.u.tg && !S.u.tg.trip) NUC.turbineTrip('reactor level above +60 cm');
      for (const [id, nm] of [['P-606', 'RCIC'], ['P-607', 'HPCI']]) if (Pm[id].run) { Pm[id].run = false; PL.log('sys', `${nm} stopped: reactor level above +60 cm. It starts again at −130 cm`); }
    }
    // low level: -130 steam-driven pumps, recirculation pumps off; -300 electric pumps and relief valves
    if (L < -130) { autoStart(S, 'P-606', 'reactor level below −130 cm (RCIC)'); autoStart(S, 'P-607', 'reactor level below −130 cm (HPCI)'); }
    if (L < -130 || v.p > 78) for (const id of ['P-105A', 'P-105B']) if (Pm[id].run) { Pm[id].run = false; PL.log('sys', `${id} stopped by the protection system: ${L < -130 ? 'reactor level below −130 cm' : 'reactor pressure above 78 bar'}`); }
    if (L < -300 || g('PI-603') > 120 && v.p < 25 || f.re && (pw.a || pw.b)) {
      const w = L < -300 ? 'reactor level below −300 cm' : f.re ? 'safety bus voltage is back' : 'high containment pressure and low reactor pressure'; if (L < -300 && f.mode !== 'inj') { f.mode = 'inj'; PL.log('sys', 'Electric pumps lined up to the reactor: level below −300 cm'); }
      autoStart(S, 'P-608A', w); autoStart(S, 'P-608B', w); if (f.re && (pw.a && pw.b || Pm['P-608A'].run || Pm['P-608B'].run)) f.re = false;
    }
    const lpReady = Pm['P-608A'].run || Pm['P-608B'].run;
    if (L < -300 && !v.ads && v.p > 8 && lpReady && pw.dc) { f.adsT += dt; if (f.adsT >= 120) { v.ads = true; f.adsT = 0; PL.log('sys', 'Relief valves opened by themselves: level below −300 cm for 2 minutes and an electric pump is running'); PL.raise('VSL.ADS', 'Automatic depressurization: the relief valves are open', 1, { unit: 'vsl', live: true }); } } else if (L > -300) f.adsT = Math.min(0, f.adsT);
  }
  // actions other units use
  window.NUC = {
    scram(why) {
      const S = PL.S, r = S.u.rx; if (r.scram) { if (r.stick) { r.stop = Math.max(20, (r.stop ?? 68) - 0); } return; }
      r.scram = true; r.why = why; r.tScram = S.t; r.stop = Math.min(r.z, (r.stop ?? 88) - 10);
      const own = why === 'manual scram'; PL.raise('RX.SCRAM', `Reactor scram: ${why}`, own ? 2 : 1, own ? { unit: 'rx' } : { unit: 'rx', trip: true, crit: true }); PL.log(own ? 'op' : 'sys', r.stick ? `Reactor scram: ${why}. Not all rods are moving in.` : `Reactor scram: ${why}. All rods in.`);
      if (r.stick) PL.raise('RX.ATWS', 'Control rods did not go in after the scram: start the boron pump P-614', 1, { unit: 'rx', crit: true });
    },
    resetScram() {
      const S = PL.S, r = S.u.rx, v = S.u.vsl; if (!r.scram) return 'There is no scram to reset.';
      const isoP = Math.min(S.vlv['XV-211'].pos, S.vlv['XV-212'].pos) / 100, why = scramCause(S, isoP); if (why) return `The scram cannot be reset yet: ${why}.`;
      if (S.t - r.tScram < 10) return 'Wait ten seconds until all rods have reached the end.';
      r.scram = false; r.why = ''; PL.clearAlm('RX.SCRAM'); PL.clearAlm('RX.ATWS'); PL.log('op', 'Scram reset'); return r.z > 1 ? `Scram reset. The rods stand at ${r.z.toFixed(0)} %: scram again or drive them in with ZIC-104.` : 'Scram reset. The rods stay in until you pull them.';
    },
    isolate(why) { const S = PL.S, v = S.u.vsl; if (v.iso) return; v.iso = true; v.isoWhy = why; ['XV-211', 'XV-212'].forEach(i => { S.vlv[i].cmd = 0; }); PL.raise('VSL.ISO', `Steam line isolation: ${why}`, 1, { unit: 'vsl' }); PL.log('sys', `Steam line isolation valves closing: ${why}`); },
    unisolate() {
      const S = PL.S, v = S.u.vsl; if (!v.iso && S.vlv['XV-211'].cmd > 50) return 'The isolation valves are already open.';
      const no = v.noAir > 0 ? 'there is no control air to hold them open yet' : !alive(S).norm ? 'the normal power supply is missing' : v.L < -130 ? 'the reactor level is below −130 cm' : g('RI-209') >= 3 ? 'radiation at the steam lines is high' : ''; if (no) return `The isolation valves cannot be opened: ${no}.`;
      v.iso = false; ['XV-211', 'XV-212'].forEach(i => { S.vlv[i].cmd = 100; }); PL.clearAlm('VSL.ISO'); PL.log('op', 'Steam line isolation valves opened'); return 'Isolation valves opening.';
    },
    runback(pct, why) { const S = PL.S, r = S.u.rx, j = S.ctl['JIC-101']; if (r.scram || r.rb) return; r.rb = pct; j.mode = 'AUTO'; j.sp = pct; const l = S.ctl['JIC-301']; if (l) l.sp = Math.round(11 * pct); },
    turbineTrip(why) { }, // filled in by plant.js
  };
  PL.UNITS.push(RX, VSL);
  PL.SAF = SAF; // plant.js puts the units in order
})();
