/* Operator Arena · Ridgeway Energy Centre: a combined-cycle gas turbine power station, 50 Hz, two gas turbines and one steam turbine (2x1).
   Basis at 15 °C: each gas turbine 275 MW from 720 MW of gas heat (38 %), 655 kg/s of exhaust at 600 °C. Each heat recovery boiler
   (HRSG) makes 300 t/h of steam at 125 bar and 565 °C with reheat, plus 80 t/h at 5 bar. The steam turbine makes 285 MW at 50 mbar.
   Together about 835 MW at the generators, 815 MW to the grid, 57 % net. Simplified on purpose: two steam pressures instead of three,
   and the reheat is part of the boiler duty. Pressures are in bar above outside air, the condenser in mbar absolute. */
(() => {
  const { clamp, lag } = PL;
  const X = window.Phys;
  const mk = u => ({
    T: (id, o) => PL.tag(id, Object.assign({ unit: u }, o)),
    V: (id, o) => PL.valve(id, Object.assign({ unit: u }, o)),
    P: (id, o) => PL.pump(id, Object.assign({ unit: u }, o)),
    C: (id, o) => PL.ctl(id, Object.assign({ unit: u }, o)),
    F: (id, o) => PL.field(id, Object.assign({ unit: u }, o)),
  });
  const g = id => PL.get(id), st = (id, v) => PL.set(id, v), pos = (S, id) => S.vlv[id].pos / 100, run = (S, id) => (S.pmp[id].run ? 1 : 0);
  const reg = (S, u) => (u.m || []).forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));
  const slow = (id, v, tau, dt) => st(id, lag(g(id), v, tau, dt)); // a reading with the lag of its instrument

  // ---------- steam: ideal gas enthalpy less a real-gas part that fades with superheat. A few per cent off the steam tables. ----------
  const TS = p => X.tsat(Math.max(0.02, p + 1.013));
  const hig = T => 2501 + 1.86 * T + 0.0002 * T * T, hgs = p => { const t = TS(p); return X.hl(t) + X.hfg(t); };
  const hs = (p, T) => { const t = TS(p); return T <= t ? hgs(p) : hig(T) - (hig(t) - hgs(p)) * Math.exp(-(T - t) / (88 + 0.68 * p)); };

  // ---------- the gas turbine: a straight line from fuel to power, all other heat goes out with the exhaust ----------
  const LHV = 48.1, CPX = 1.145, ETA = 0.494, QMAX = 800, TLIM = 630, RATED = 285; // MJ/kg, kJ/kg K, MW per MW above idle, MW at 100 % fuel, °C, MW
  const airOf = (igv, amb, foul, n) => 640 * (0.62 + 0.38 * igv) * 288 / (273 + amb) * (1 - 0.07 * foul) * n;
  const idle = (igv, n) => 163 * (0.35 + 0.65 * (0.62 + 0.38 * igv)) * n;                      // heat that only keeps the machine turning
  const W0 = 83, PST = 285, DHHP = 370, DHLP = 1210;                                            // kg/s HP steam of one HRSG, MW, kJ/kg in the high and the lower stages

  const start = o => { const mw = o.load ?? 275, off2 = !!o.gt2off, f = mw / 275; return { mw, off2, f, amb: o.amb ?? 15, st: o.stOff ? 0 : 1 }; };
  const GTN = [1, 2], T2 = n => 200 + n, H3 = (n, k) => 300 + k * 2 + n - 1; // tag numbers: 201/202, and 300 + pairs in the HRSG

  // ================= 1. FUEL GAS =================
  const GAS = {
    id: 'gas', tab: 'Fuel gas', name: 'Gas supply and fuel', short: 'GAS', hue: '#d9b13b', pad: [-150, -60, 60, 60],
    blurb: 'Natural gas comes in from the pipeline at about 50 bar. A filter takes out dust and liquid, a control valve brings the pressure down to 30 bar, and a heater warms the gas with hot feedwater so that no liquid can form. Without steady gas pressure the flames go out.',
    kpis: ['PI-101', 'PI-102', 'FI-103', 'TI-105', 'PDI-106', 'LI-104'],
    pens: ['PI-101', 'PI-102', 'FI-103', 'TI-105', 'PDI-106', 'LI-104'],
    init(S, o) {
      const { T, V, P, C, F } = mk('gas'), i = start(o), w = i.off2 ? 54 * i.f : 108 * i.f;
      S.u.gas = { sup: 52, supT: 52, foul: 0.15, dirt: 0, liq: 0, bad: 0 };
      T('PI-101', { desc: 'Gas pressure from the pipeline', eu: 'bar', hi: 80, v: 50, alm: { l: 38, ll: 28 } });
      T('PI-102', { desc: 'Gas pressure to the turbines', eu: 'bar', hi: 50, v: 30, alm: { ll: 24, l: 27, h: 35.5 } });
      T('FI-103', { desc: 'Gas flow to the station', eu: 't/h', hi: 160, v: w });
      T('LI-104', { desc: 'Liquid in the gas filter', eu: '%', v: 20, alm: { h: 60, hh: 85 } });
      T('TI-105', { desc: 'Gas temperature to the turbines', eu: '°C', hi: 250, dec: 0, v: 185, alm: { l: 120, h: 215 } });
      T('PDI-106', { desc: 'Gas filter pressure drop', eu: 'bar', hi: 2, dec: 2, v: 0.35, alm: { h: 0.9, hh: 1.4 } });
      T('AI-107', { desc: 'Heating value of the gas', eu: 'MJ/kg', lo: 40, hi: 55, dec: 1, v: LHV });
      V('XV-101', { desc: 'Gas emergency shut-off valve', kind: 'xv', pos: 100, stroke: 3 });
      V('PV-102', { desc: 'Gas pressure control valve', pos: 45, stroke: 8 });
      V('LV-104', { desc: 'Gas filter drain valve', pos: 10, stroke: 8 });
      V('TV-105', { desc: 'Hot water to the gas heater', pos: 45, stroke: 12 });
      P('F-103B', { desc: 'Second gas filter in service', rated: 1, kind: 'filter', run: false });
      C('PIC-102', { desc: 'Gas pressure to the turbines', pv: 'PI-102', out: 'PV-102', sp: 30, hi: 50, kp: 1.2, ti: 12, op: 45 });
      C('LIC-104', { desc: 'Gas filter liquid level', pv: 'LI-104', out: 'LV-104', sp: 20, kp: 4, ti: 350, dir: -1, op: 10 });
      C('TIC-105', { desc: 'Gas temperature to the turbines', pv: 'TI-105', out: 'TV-105', sp: 185, hi: 250, kp: 1.2, ti: 60, op: 45 });
      F('gas-filter', { at: 'F-103', label: 'Fit new gas filter elements', dur: 420, act: S => { const u = S.u.gas, was = u.foul; u.foul = 0.1; u.dirt = 0; return was > 0.8 ? 'The filter elements were packed with black rust powder. New elements are in and the pressure drop is back to normal.' : 'New filter elements fitted. The old ones were still usable.'; } });
      F('gas-heater', { at: 'E-105', label: 'Free the water valve of the gas heater', dur: 300, act: S => { const v = S.vlv['TV-105'], was = v.stuck; v.stuck = false; return was ? 'TV-105 had lost its instrument air. The hose is replaced and the valve follows TIC-105 again.' : 'TV-105 moves freely.'; } });
      F('gas-call', { at: 'PRS-102', label: 'Call the gas network operator', dur: 60, act: S => { const u = S.u.gas; return u.supT < 45 ? `Gas network: a compressor station upstream is down. Expect about ${u.supT.toFixed(0)} bar until it is back. Please take less gas if you can.` : 'Gas network: normal operation, about 52 bar at your fence.'; } });
      reg(S, GAS);
    },
    step(S, dt) {
      const u = S.u.gas, w = S.u.gt.wf; // kg/s the turbines burn
      u.sup += clamp(u.supT - u.sup, -0.045 * dt, 0.045 * dt);
      const P1 = g('PI-101'), P2 = g('PI-102'), flow = 8.6 / 3.6 * pos(S, 'PV-102') * pos(S, 'XV-101') * Math.sqrt(Math.max(0, (P1 - P2) * (P1 + P2 + 2) / 2));
      u.foul = Math.min(3, u.foul + u.dirt * dt);
      const two = run(S, 'F-103B') ? 0.3 : 1, dp = 0.3 * (0.7 + 1.1 * u.foul) * Math.pow(flow / 30, 2) * two;
      slow('PDI-106', Math.min(2, dp), 4, dt);
      slow('PI-101', Math.max(0, u.sup - 2.1 * Math.pow(flow / 30, 2) - dp), 3, dt);
      u.p = clamp(P2 + (flow - w) / 14 * dt, 0, 50); st('PI-102', u.p); slow('FI-103', flow * 3.6, 1.5, dt); u.flow = flow;
      st('LI-104', clamp(g('LI-104') + (0.012 + u.liq - 0.12 * pos(S, 'LV-104') * Math.min(1, g('LI-104') / 5)) * dt, 0, 100));
      // expansion cools the gas by about half a degree per bar, the heater brings it up again
      const cold = 12 - 0.5 * Math.max(0, P1 - P2), hot = g('TI-602') > 90 ? 1 : 0, q = 25500 * pos(S, 'TV-105') * hot, cap = Math.max(1.5, flow) * 2.35, tq = Math.min(228, cold + q / cap);
      u.qh = flow > 0.5 ? (tq - cold) * cap : 0; slow('TI-105', flow > 0.5 ? tq : 60, 45, dt);
      const kg = flow * 3600; PL.bal('gas', 'in', 'Gas from the pipeline', kg, flow * LHV * 1000); PL.bal('gas', 'in', 'Hot water to the heater', 0, u.qh);
      PL.bal('gas', 'out', 'Gas to the turbines', w * 3600, w * LHV * 1000); PL.bal('gas', 'out', 'Heat in the warm gas', 0, u.qh); PL.balAcc('gas', (flow - w) * 3600, (flow - w) * LHV * 1000);
    },
    eqActions: { 'F-103': [{ label: 'Bring the second gas filter into service', fn: S => { if (run(S, 'F-103B')) return 'Both filters are in service.'; S.pmp['F-103B'].run = true; PL.log('op', 'Second gas filter in service'); return 'Both filters share the flow now. The first one can be isolated and opened.'; } }] },
    faults: [
      { id: 'gas-press', label: 'The pipeline pressure falls', apply: S => { S.u.gas.supT = 28.6; } },
      { id: 'gas-heater', label: 'The gas heater loses its hot water', apply: S => { const v = S.vlv['TV-105']; v.pos = v.cmd = 4; v.stuck = true; } },
      { id: 'gas-dirt', label: 'Dust blocks the gas filter', apply: S => { S.u.gas.dirt = 1 / 260; } },
    ],
    g: [], m: [],
  };

  // ================= 2. GAS TURBINES =================
  const GT = {
    id: 'gt', tab: 'Gas turbines', name: 'Gas turbines 1 and 2', short: 'GT', hue: '#ff8a3d', pad: [-90, -60, 90, 80],
    blurb: 'Two machines like very large jet engines. Each takes in 640 kg of air a second, burns gas in it and turns a generator of 275 MW. The exhaust leaves at 600 °C and makes the steam for a third generator. More fuel means more load, and the inlet vanes keep the exhaust hot when the load is lower.',
    kpis: ['JI-201', 'JI-202', 'TI-203', 'TI-204', 'VI-207', 'AI-211'],
    pens: ['JI-201', 'JI-202', 'TI-203', 'TI-204', 'VI-207', 'VI-208', 'AI-211', 'XI-213'],
    init(S, o) {
      const { T, V, P, C, F } = mk('gt'), i = start(o);
      S.u.gt = { wf: 0, amb: i.amb, ambT: i.amb, m: {} };
      T('TI-200', { desc: 'Outside air temperature', eu: '°C', lo: -20, hi: 50, v: i.amb });
      for (const n of GTN) {
        const on = !(n === 2 && i.off2), mw = on ? i.mw : 0, N = 'GT-' + n;
        const m = S.u.gt.m[n] = { st: on ? 'on' : 'off', brk: on, n: on ? 1 : 0, foul: (o.foul && o.foul[n - 1]) ?? 0.05, dirty: 0, igv: on ? 0.94 : 0, tx: on ? 609 : 90, mg: on ? 655 : 0, mw, qf: 0, vib: 0, spread: 0, can: 0, droop: 0, wash: 0, t: 0, low: 0, vt: 0, tt: 0 };
        T(`JI-${200 + n}`, { desc: `Gas turbine ${n} output`, eu: 'MW', hi: 320, v: mw });
        T(`TI-${202 + n}`, { desc: `Gas turbine ${n} exhaust temperature`, eu: '°C', hi: 750, dec: 0, v: m.tx, alm: { h: 645, hh: 665 } });
        T(`SI-${204 + n}`, { desc: `Gas turbine ${n} speed`, eu: 'rpm', hi: 3600, dec: 0, v: 3000 * m.n, alm: { h: 3120, hh: 3270 } });
        T(`VI-${206 + n}`, { desc: `Gas turbine ${n} bearing vibration`, eu: 'mm/s', hi: 25, v: on ? 2.8 : 0, alm: { h: 9, hh: 14 } });
        T(`TI-${208 + n}`, { desc: `Gas turbine ${n} exhaust temperature spread`, eu: '°C', hi: 120, dec: 0, v: on ? 18 : 0, alm: { h: 40, hh: 65 } });
        T(`AI-${210 + n}`, { desc: `Gas turbine ${n} NOx in the stack`, eu: 'ppm', dec: 0, v: on ? 14 : 0, alm: { h: 30 } });
        T(`XI-${212 + n}`, { desc: `Gas turbine ${n} compressor efficiency`, eu: '%', lo: 70, hi: 95, v: 88, alm: { l: 85 } });
        T(`FI-${214 + n}`, { desc: `Gas turbine ${n} fuel`, eu: 't/h', hi: 70, v: on ? 54 : 0 });
        V(`FV-${200 + n}`, { desc: `Gas turbine ${n} fuel demand`, pos: on ? 88 : 0, stroke: 1100 }); // slow on purpose: about 22 MW a minute, the normal loading rate
        V(`ZV-${202 + n}`, { desc: `Gas turbine ${n} inlet guide vanes`, pos: on ? 94 : 0, stroke: 60 });
        V(`XV-${204 + n}`, { desc: `Gas turbine ${n} fuel stop valve`, kind: 'xv', pos: on ? 100 : 0, stroke: 0.5 });
        P(N, { desc: `Gas turbine ${n}`, rated: 100, kind: 'gen', run: on, permit: () => gtPermit(S, n) });
        const c = C(`JIC-${200 + n}`, { desc: `Gas turbine ${n} load`, pv: `JI-${200 + n}`, out: `FV-${200 + n}`, sp: on ? i.mw : 0, hi: 320, kp: 0.5, ti: 12, op: on ? 88 : 0, track: false });
        c.ff = dt => { const d = m.droop, k = c.kp / 3.2 * (d - (m.d0 || 0) + dt / c.ti * d); m.d0 = d; return k; }; // the load loop does not undo what the speed governor adds
        C(`TIC-${202 + n}`, { desc: `Gas turbine ${n} exhaust temperature, by the inlet vanes`, pv: `TI-${202 + n}`, out: `ZV-${202 + n}`, sp: 610, hi: 750, kp: 1, ti: 25, dir: -1, op: on ? 94 : 0, track: false });
        F(`gt-look${n}`, { at: N, label: `Walk round gas turbine ${n}`, dur: 150, act: S => { const v = g(`VI-${206 + n}`), s = g(`TI-${208 + n}`); return `Gas turbine ${n}: vibration ${v.toFixed(1)} mm/s, exhaust spread ${s.toFixed(0)} °C. ${m.vib ? 'Bearing 2 is warm and rough. It gets better with less load.' : m.can ? 'One burner runs colder than the others.' : m.foul > 0.5 ? 'The first compressor blades are grey with dirt.' : 'Nothing unusual.'}`; } });
      }
      F('gt-scan', { at: 'GT-2', label: 'Clean the flame detectors of gas turbine 2', dur: 300, act: S => { const p = S.pmp['GT-2'], was = p.fault; p.fault = false; return was ? 'The flame detector lens was fogged. It is clean and tested. The turbine trip can be reset.' : 'Flame detectors are clean.'; } });
      F('gt-brg', { at: 'GT-1', label: 'Change the oil filter at bearing 2 of gas turbine 1', dur: 420, act: S => { const was = S.u.gt.m[1].vib; S.u.gt.m[1].vib = 0; return was ? 'The oil filter at bearing 2 was half blocked. The new one is in and the oil flow is back.' : 'Oil filter changed. The old one was clean.'; } });
      reg(S, GT);
    },
    step(S, dt) {
      const u = S.u.gt, fr = S.u.grd ? S.u.grd.f : 50, pg = g('PI-102'); let wf = 0;
      u.amb = lag(u.amb, u.ambT, 700, dt); st('TI-200', u.amb);
      for (const n of GTN) {
        const m = u.m[n], N = 'GT-' + n, p = S.pmp[N], fv = S.vlv[`FV-${200 + n}`], jc = S.ctl[`JIC-${200 + n}`], ic = S.ctl[`TIC-${202 + n}`], lvl = g(`LI-${300 + n}`);
        // ---- start and stop sequence
        m.t += dt;
        const go = s => { m.st = s; m.t = 0; };
        if (m.st === 'off' && p.run) { go('purge'); PL.log('sys', `${N}: starter motor turns the shaft, air blows through the boiler.`); }
        if (p.trip && m.st !== 'coast' && m.st !== 'off') go('coast');
        if (!p.run && !p.trip) { if (m.st === 'on') { go('unload'); PL.log('sys', `${N}: unloading for a normal stop.`); } else if (['purge', 'fire', 'fsnl'].includes(m.st)) go('coast'); }
        if (m.st === 'unload' && p.run) go('on');
        if (m.st === 'purge') { m.n = Math.min(0.2, m.n + dt / 200); if (m.t > 150) { go('fire'); PL.log('sys', `${N}: purge finished, flame on, speeding up.`); } }
        else if (m.st === 'fire') { m.n = Math.min(1, m.n + dt / 190); if (m.n >= 1) { go('fsnl'); PL.log('sys', `${N}: 3,000 rpm, ready for the grid.`); } }
        else if (m.st === 'fsnl') m.n = lag(m.n, fr / 50, 5, dt);
        else if (m.st === 'on' || m.st === 'unload') m.n = fr / 50;
        else { m.n = m.st === 'off' ? 0 : lag(m.n, 0, 140, dt); if (m.st === 'coast' && m.n < 0.03) { go('off'); m.n = 0; } }
        const flame = ['fire', 'fsnl', 'on', 'unload'].includes(m.st), grid = m.st === 'on' || m.st === 'unload'; m.brk = grid; m.flame = flame;
        S.vlv[`XV-${204 + n}`].cmd = flame ? 100 : 0; if (!flame) S.vlv[`XV-${204 + n}`].pos = Math.min(S.vlv[`XV-${204 + n}`].pos, 40);
        // ---- load and vane control only make sense on the grid
        PL.needs(`JIC-${200 + n}`, grid, `gas turbine ${n} is not on the grid`, 0, true);
        PL.needs(`TIC-${202 + n}`, grid && m.mw > 30, `gas turbine ${n} is below 30 MW, the vanes stay closed`, 0, true);
        if (m.sync) { m.sync = 0; jc.mode = 'AUTO'; jc.sp = 20; ic.mode = 'AUTO'; const q = (idle(m.igv, 1) + 20 / ETA) / QMAX * 100; fv.pos = fv.cmd = jc.op = q; }
        if (m.st === 'unload') { fv.cmd = 0; jc.sp = Math.min(jc.sp, g(`JI-${200 + n}`)); jc.op = fv.pos; if (m.mw < 8) go('coast'); }
        m.igv = pos(S, `ZV-${202 + n}`);
        // ---- air, dirt and washing
        m.foul = clamp(m.foul + (m.dirty + 2e-8) * dt, 0, 1.4);
        if (m.wash > 0) { m.wash -= dt; m.foul = Math.max(0.12, m.foul - m.foul * 0.62 / 600 * dt); if (m.wash <= 0) PL.log('sys', `${N}: washing on load is finished.`); }
        const eff = 1 - 0.05 * m.foul - 0.01 * (m.wash > 0 ? 1 : 0), air = airOf(m.igv, u.amb, m.foul, Math.max(0.02, m.n)), q0 = idle(m.igv, m.n);
        // ---- fuel: demand, speed governor (4 % droop), exhaust temperature limit, gas pressure
        const df = fr - 50, d = m.st === 'on' ? clamp(-(Math.abs(df) > 0.03 ? df - Math.sign(df) * 0.03 : 0) / 2 * RATED, -110, 60) : 0;
        const wantQ = grid ? fv.pos / 100 * QMAX : m.st === 'fire' ? 40 + 85 * m.n * m.n : q0;
        const mgx = air + 15, qLim = ((TLIM - u.amb) * mgx * CPX / 1000 + 5 - ETA * eff * q0) / (1 - ETA * eff), ask = wantQ + d / ETA, av = QMAX * 1.05 * clamp((pg - 9) / 14, 0, 1);
        m.lim = grid && ask > Math.min(qLim, av) + 0.5; m.hot = grid && ask > qLim;
        const q = flame ? Math.min(ask, qLim, av) : 0; m.qf = lag(m.qf, Math.max(0, q), 0.8, dt); if (!flame) m.qf = 0;
        m.droop = grid ? Math.min(d, (m.qf - wantQ) * ETA + 0.01 * d) * (d > 0 ? 1 : 0) + (d < 0 ? d : 0) : 0; if (d > 0) m.droop = clamp(m.droop, 0, d);
        jc.ohi = clamp(fv.pos + (m.lim ? 0.02 : 1.2), 0, 100); jc.olo = clamp(fv.pos - 1.2, 12, 100); if (m.lim && jc.op > jc.ohi) jc.op = jc.ohi;
        // ---- power and exhaust
        m.mw = grid ? Math.max(-5, ETA * eff * (m.qf - q0)) : 0; m.wf = m.qf / LHV; wf += m.wf; m.mg = air + m.wf;
        const loss = grid ? 5 : 1, E = Math.max(0, m.qf - m.mw - (grid ? loss : 0)), tx = flame ? u.amb + E * 1000 / (Math.max(60, m.mg) * CPX) : m.n > 0.05 ? 130 : g(`TI-${202 + n}`) - 0.01 * dt;
        m.E = E; m.tx = lag(m.tx, tx, flame ? 5 : 40, dt);
        st(`JI-${200 + n}`, grid ? lag(g(`JI-${200 + n}`), m.mw, 1, dt) : 0); st(`TI-${202 + n}`, m.tx + (m.can || 0) * 0.3); st(`SI-${204 + n}`, m.n * 3000); slow(`FI-${214 + n}`, m.wf * 3.6, 1, dt);
        // ---- vibration, burners, emissions, compressor
        m.vibA = lag(m.vibA || 0, m.vib ? 1.5 + 11.5 * Math.pow(clamp(m.mw / 275, 0, 1.1), 2.2) : 0, 420, dt);
        slow(`VI-${206 + n}`, clamp(2.8 * Math.pow(m.n, 1.5) + 5 * Math.exp(-Math.pow((m.n - 0.55) / 0.06, 2)) + m.vibA, 0, 25), 3, dt);
        m.canA = lag(m.canA || 0, m.can ? 20 + 28 * clamp(m.mw / 275, 0, 1.1) : 0, 300, dt); slow(`TI-${208 + n}`, flame ? 18 + m.canA : 0, 8, dt);
        const rich = clamp((130 - m.mw) / 30, 0, 1); slow(`AI-${210 + n}`, flame ? clamp(14 + 55 * rich + Math.max(0, m.tx - 625) * 0.8 + m.canA * 0.2, 0, 100) : 0, 25, dt); S.tags[`AI-${210 + n}`].mute = !grid || m.mw < 135;
        st(`XI-${212 + n}`, 88.4 - 6 * m.foul); S.tags[`XI-${212 + n}`].mute = !grid;
        // ---- trips
        if (flame) {
          m.low = pg < 23 ? m.low + dt : 0; m.vt = g(`VI-${206 + n}`) > 14 ? m.vt + dt : 0; m.tt = m.tx > 665 || g(`TI-${208 + n}`) > 65 ? m.tt + dt : 0; m.ft = fr < 47.5 || fr > 52 ? (m.ft || 0) + dt : 0;
          const why = m.low > 2 ? 'flame-out, gas pressure too low' : m.vt > 3 ? 'high bearing vibration' : m.tt > 5 ? 'exhaust too hot or uneven' : m.ft > 2 ? 'grid frequency outside 47.5 to 52 Hz' : lvl < -250 && m.st !== 'fire' ? 'boiler drum level too low' : lvl > 300 ? 'boiler drum overfilled' : '';
          if (why) CCGT.gtTrip(n, why);
        }
        p.load = grid ? m.mw / 275 : 0;
      }
      u.wf = wf;
      const m1 = u.m[1], m2 = u.m[2], E = (m1.E + m2.E) * 1000, W = (m1.mw + m2.mw) * 1000;
      PL.bal('gt', 'in', 'Fuel gas', wf * 3600, (m1.qf + m2.qf) * 1000); PL.bal('gt', 'in', 'Air', (m1.mg + m2.mg - wf) * 3600, 0);
      PL.bal('gt', 'out', 'Electricity JI-201 and JI-202', 0, W); PL.bal('gt', 'out', 'Exhaust to the boilers', (m1.mg + m2.mg) * 3600, E); PL.bal('gt', 'out', 'Losses', 0, Math.max(0, (m1.qf + m2.qf) * 1000 - W - E)); PL.balAcc('gt', 0, 0);
    },
    eqActions: Object.fromEntries(GTN.map(n => ['GT-' + n, [
      { label: 'Start the gas turbine', fn: S => { const m = S.u.gt.m[n]; if (S.pmp['GT-' + n].run) return 'It is running already.'; const r = PL.startPump('GT-' + n); return r || `Start sequence running: purge, flame, speed. About ${m.n < 0.1 ? 6 : 5} minutes to 3,000 rpm.`; } },
      { label: 'Close the generator breaker (synchronize)', fn: S => { const m = S.u.gt.m[n]; if (m.brk) return 'The generator is on the grid already.'; if (m.st !== 'fsnl') return `Not possible yet: the shaft turns at ${(m.n * 3000).toFixed(0)} rpm and has to be steady at 3,000.`; m.st = 'on'; m.t = 0; m.brk = true; m.sync = 1; PL.log('op', `GT-${n} breaker closed, on the grid with 20 MW.`); return `On the grid with 20 MW. Raise JIC-${200 + n} in steps.`; } },
      { label: 'Normal stop: unload, then open the breaker', fn: S => { if (!S.pmp['GT-' + n].run) return 'It is not running.'; PL.stopPump('GT-' + n); return 'Unloading at about 22 MW a minute. The breaker opens near zero.'; } },
      { label: 'Emergency trip', fn: S => { CCGT.gtTrip(n, 'tripped by the operator'); return 'Tripped. Fuel is off.'; } },
      { label: 'Wash the compressor on load (10 minutes)', fn: S => { const m = S.u.gt.m[n]; if (m.st !== 'on' || m.mw < 200) return 'Washing on load needs the machine above 200 MW, with the inlet vanes open.'; if (u200(S) < 8) return 'Not below 8 °C: the water would freeze at the inlet.'; if (m.wash > 0) return 'Washing is running.'; m.wash = 600; PL.log('op', `GT-${n} washing on load started`); return 'Hot clean water is sprayed into the running compressor for ten minutes. You lose a few megawatts while it runs, and win back part of the lost output.'; } },
      { label: 'Wash the compressor off line', fn: S => { const m = S.u.gt.m[n]; if (m.st !== 'off') return 'The machine must stand still and be cool. That is a job for a planned night stop.'; m.foul = 0.02; PL.log('op', `GT-${n} washed off line`); return 'Soaked, rinsed and dried. The compressor is as good as new.'; } },
    ]])),
    faults: [
      { id: 'gt-foul', label: 'The compressor of gas turbine 1 gets dirty', apply: S => { S.u.gt.m[1].dirty = 1 / 2600; } },
      { id: 'gt-trip', label: 'Gas turbine 2 trips on a flame signal', apply: S => { S.pmp['GT-2'].fault = true; CCGT.gtTrip(2, 'flame signal lost'); } },
      { id: 'gt-vib', label: 'A bearing of gas turbine 1 vibrates', apply: S => { S.u.gt.m[1].vib = 1; } },
      { id: 'gt-can', label: 'A burner of gas turbine 2 runs cold', apply: S => { S.u.gt.m[2].can = 1; } },
    ],
    g: [], m: [],
  };
  const u200 = S => S.u.gt.amb;
  function gtPermit(S, n) {
    const m = S.u.gt.m[n]; if (S.pmp['GT-' + n].fault) return 'The trip cause is still there. Ask for the repair first.';
    if (m.n > 0.25) return `The shaft still turns at ${(m.n * 3000).toFixed(0)} rpm. Wait until it is below 750.`;
    if (g('PI-102') < 25) return `Gas pressure is ${g('PI-102').toFixed(1)} bar. A start needs 25 bar.`;
    if (g(`LI-${300 + n}`) < -150) return 'The boiler drum is too low. Fill it first.';
    if (g(`LI-${300 + n}`) > 200) return 'The boiler drum is too full. Drain it first.';
    if (g('FI-603') < 1 && !run(S, 'P-601A') && !run(S, 'P-601B') && !run(S, 'P-601C')) return 'No feed pump is running. The boiler needs water.';
    return null;
  }

  // ================= 3. HEAT RECOVERY BOILERS =================
  const HR = {
    id: 'hrsg', tab: 'Boilers', name: 'Heat recovery boilers and drums', short: 'HRSG', hue: '#f25d4d', pad: [-10, -60, 110, 90],
    blurb: 'The exhaust of each gas turbine flows through a boiler as long as a tennis court. It has no fire of its own. The heat makes steam at 125 bar in the high-pressure drum, then more steam at 5 bar, and leaves the stack at about 100 °C. Water level in the drum is the number to watch: a sudden pressure drop makes it swell first and sink later.',
    kpis: ['LI-301', 'LI-302', 'PI-303', 'PI-304', 'TI-309', 'TI-310'],
    pens: ['LI-301', 'LI-302', 'PI-303', 'FI-305', 'FI-307', 'LI-306', 'TI-309', 'TI-310'],
    init(S, o) {
      const { T, V, P, C, F } = mk('hrsg'), i = start(o); S.u.hr = { lp: 5, wlp: 0, m: {} };
      for (const n of GTN) {
        const on = !(n === 2 && i.off2), p = on ? 124 : (o.warm ?? 62), w = on ? W0 * 3.6 * Math.pow(i.f, 0.7) : 0;
        S.u.hr.m[n] = { M: 0, p, sw: on ? 70 : 0, q: on ? 1 : 0, tg: on ? 609 : TS(p) - 5, mg: on ? 655 : 0, wg: w / 3.6, wo: w / 3.6, wf: w / 3.6, lp: 0, leak: 0, vent: 0, ts0: TS(p), rate: 0, rs: 0, relief: 0 };
        T(`LI-${300 + n}`, { desc: `Boiler ${n} high-pressure drum level`, eu: 'mm', lo: -400, hi: 400, dec: 0, v: 0, alm: { ll: -250, l: -150, h: 150, hh: 230 } });
        T(`PI-${302 + n}`, { desc: `Boiler ${n} high-pressure drum pressure`, eu: 'bar', hi: 160, v: p, alm: { h: 133, hh: 137 } });
        T(`FI-${304 + n + (n - 1)}`, { desc: `Boiler ${n} steam flow`, eu: 't/h', hi: 400, dec: 0, v: w }); // 305, 307
        T(`FI-${305 + n + (n - 1)}`, { desc: `Boiler ${n} feedwater flow`, eu: 't/h', hi: 400, dec: 0, v: w }); // 306, 308
        T(`TI-${308 + n}`, { desc: `Boiler ${n} steam temperature`, eu: '°C', hi: 650, dec: 0, v: on ? 565 : 400, alm: { h: 580, hh: 595 } });
        T(`LI-${310 + n}`, { desc: `Boiler ${n} low-pressure drum level`, eu: 'mm', lo: -400, hi: 400, dec: 0, v: 0, alm: { ll: -300, l: -200, h: 200, hh: 300 } });
        T(`TI-${312 + n}`, { desc: `Boiler ${n} stack temperature`, eu: '°C', hi: 250, dec: 0, v: on ? 98 : 70, alm: { l: 60 } });
        T(`XI-${314 + n}`, { desc: `Boiler ${n} drum warming rate`, eu: '°C/min', lo: -20, hi: 20, v: 0, alm: { l: -9, h: 9 } });
        V(`LV-${300 + n}`, { desc: `Boiler ${n} feedwater valve`, pos: on ? 44 : 0, stroke: 10 });
        V(`TV-${308 + n}`, { desc: `Boiler ${n} steam cooling spray`, pos: on ? 34 : 0, stroke: 8 });
        V(`LV-${310 + n}`, { desc: `Boiler ${n} low-pressure feed valve`, pos: on ? 56 : 0, stroke: 10 });
        V(`XV-${316 + n}`, { desc: `Boiler ${n} steam stop valve`, kind: 'xv', pos: on ? 100 : 0, stroke: 40 });
        C(`LIC-${300 + n}`, { desc: `Boiler ${n} drum level (sets the feedwater)`, pv: `LI-${300 + n}`, sp: 0, lo: -400, hi: 400, kp: 1.4, ti: 260, op: 50, track: false });
        const a = `FI-${304 + n + (n - 1)}`, b = `FI-${305 + n + (n - 1)}`, m = S.u.hr.m[n];
        const f = C(`FIC-${305 + n + (n - 1)}`, { desc: `Boiler ${n} feedwater flow`, pv: b, out: `LV-${300 + n}`, sp: w, hi: 400, kp: 0.7, ti: 8, op: on ? 44 : 0, mode: 'CAS', from: `LIC-${300 + n}` });
        f.cas = () => clamp((m.ff ?? w) + (S.ctl[`LIC-${300 + n}`].op - 50) * 4, 0, 400); // three signals: steam flow, feedwater flow, level
        C(`TIC-${308 + n}`, { desc: `Boiler ${n} steam temperature, by water spray`, pv: `TI-${308 + n}`, out: `TV-${308 + n}`, sp: 565, hi: 650, kp: 1.2, ti: 45, dir: -1, op: on ? 34 : 0, track: false });
        C(`LIC-${310 + n}`, { desc: `Boiler ${n} low-pressure drum level`, pv: `LI-${310 + n}`, out: `LV-${310 + n}`, sp: 0, lo: -400, hi: 400, kp: 2, ti: 300, op: on ? 56 : 0 });
        F(`hr-glass${n}`, { at: 'HRSG-' + n, label: `Read the gauge glass of boiler ${n}`, dur: 120, act: S => { const x = S.u.hr.m[n]; return `Gauge glass of boiler ${n}: ${x.L.toFixed(0)} mm. ${Math.abs(x.L - g(`LI-${300 + n}`)) > 25 ? `The transmitter reads ${g(`LI-${300 + n}`).toFixed(0)} mm, so it is wrong.` : 'The transmitter agrees.'}${x.leak > 0.05 ? ' We hear hissing in the casing and see water at the drain below the evaporator. A tube is leaking.' : ''}`; } });
      }
      T('PI-319', { desc: 'Low-pressure steam pressure', eu: 'bar', hi: 12, dec: 2, v: 5, alm: { h: 8 } });
      T('FI-320', { desc: 'Low-pressure steam flow', eu: 't/h', hi: 250, dec: 0, v: 160 });
      F('hr-spray', { at: 'HRSG-1', label: 'Free the spray valve of boiler 1', dur: 300, act: S => { const v = S.vlv['TV-309'], was = v.stuck; v.stuck = false; return was ? 'The packing of TV-309 was too tight. It moves again and follows TIC-309.' : 'TV-309 moves freely.'; } });
      reg(S, HR);
    },
    step(S, dt) {
      const u = S.u.hr, gt = S.u.gt, ph = S.u.st.ph, pd = g('PI-603'), tT = g('TI-602'), plp = u.lp; let wlp = 0, qAll = 0, stack = 0, qS = 0, qL = 0, qC = 0, wf = 0, ws = 0;
      const hT = X.hl(tT);
      for (const n of GTN) {
        const m = u.m[n], t = gt.m[n], fs = `FI-${304 + n + (n - 1)}`, ff = `FI-${305 + n + (n - 1)}`, xv = pos(S, `XV-${316 + n}`), fc = S.ctl[`FIC-${305 + n + (n - 1)}`];
        // ---- the metal of the boiler follows the exhaust within a minute or two
        m.mg = lag(m.mg, t.mg, 20, dt); m.tg = lag(m.tg, t.mg > 100 ? t.tx : Math.min(m.tg, TS(m.p)), t.mg > 100 ? 75 : 300, dt);
        const Ts = TS(m.p), C1 = m.mg * CPX, hl = X.hl(Ts), hv = hs(m.p, 565), pinch = Ts + 12;
        const Q1 = Math.max(0, C1 * (m.tg - pinch)), wg = Q1 / Math.max(1500, hv - hl + hs(28, 565) - hv + DHHP); // superheat, boiling and reheat
        // ---- steam out: to the header, or through the warm-up line to the condenser while the stop valve is shut; relief valves above 138 bar
        const wo = Math.max(0, 21 * (m.p - ph)) * xv, vent = xv < 0.5 && t.mg > 100 ? clamp((m.p - (ph + 0.5)) * 6, 0, 40) : 0; m.relief = clamp((m.p - 138) * 25, 0, 110); m.vent = vent;
        if (m.relief > 3) PL.raise(`HRSG-${n}.PSV`, `Boiler ${n}: safety valves blow off`, 1, { unit: 'hrsg', live: true, tag: `PI-${302 + n}` });
        const ts = pos(S, `TV-${308 + n}`) * 8 * clamp((pd - m.p) / 20, 0, 1.2), dp = (wg + ts - wo - vent - m.relief) / 450; m.p = clamp(m.p + dp * dt - (wg < 0.5 && !xv ? 0.0003 * dt * m.p / 60 : 0), 0, 145);
        st(`PI-${302 + n}`, m.p); m.wo = wo; const out = wo + vent; slow(fs, out * 3.6, 1.5, dt); m.ff = lag(m.ff ?? out * 3.6, Math.max(0, out - ts) * 3.6, 4, dt); m.spray = ts;
        // ---- feedwater
        const w = 1.62 * 2.35 * pos(S, `LV-${300 + n}`) * 10 * Math.sqrt(Math.max(0, pd - m.p)); m.wf = lag(m.wf, w, 1, dt); slow(ff, m.wf * 3.6, 1, dt);
        // ---- drum: water in, steam out, and the bubbles that lift the level when the pressure drops
        if (m.leakT) m.leak = Math.min(m.leakT, m.leak + dt / 1500);
        const flash = Math.max(0, -dp * 450), lk = m.leak * 9 * Math.sqrt(Math.max(0, m.p) / 124); m.lk = lk; m.M += (m.wf - wg - flash * 0 - lk) * dt; // drum water in kg around normal level
        const vs = clamp(62 * (wg + 1.6 * flash - 0.35 * Math.max(0, dp * 450)) / W0 * Math.pow(124 / Math.max(20, m.p), 0.6) - 0.5 * (m.wf - out), -120, 260); m.sw = lag(m.sw, vs, 9, dt);
        if (m.sw0 == null) { m.sw0 = t.mg > 100 ? vs : 0; m.sw = m.sw0; m.M = t.mg > 100 ? 0 : (o0(S) - 0) * 20; }
        m.L = clamp(m.M / 20 + (t.mg > 100 || m.sw0 ? m.sw - 62 : 0), -700, 600); st(`LI-${300 + n}`, clamp(m.L, -400, 400));
        // ---- steam temperature: what the exhaust gives, less the spray
        const tn = clamp(m.tg - 21 - 4 * (wg / W0 - 1), Ts, 640), cool = wg > 5 ? ts * 1050 / wg : 0; if (wg > 5) slow(`TI-${308 + n}`, Math.max(Ts + 5, tn - cool), 18, dt); else slow(`TI-${308 + n}`, Ts + 40, 3000, dt);
        PL.needs(`TIC-${308 + n}`, wg > 20, `boiler ${n} makes too little steam for the spray`, 0, true);
        m.wg = wg; const rt = (Ts - m.ts0) / dt * 60; m.ts0 = Ts; m.rate = lag(m.rate, clamp(rt, -40, 40), 25, dt); st(`XI-${314 + n}`, clamp(m.rate, -20, 20));
        // ---- further back: feedwater heating, low-pressure steam, condensate preheater
        const Qe = Math.min(m.wf * Math.max(0, hl - hT), Math.max(0, C1 * (pinch - tT - 15))), t2 = C1 > 20 ? pinch - Qe / C1 : pinch, tl = TS(plp), hlv = hs(plp, 230), Q2 = C1 > 20 ? Math.max(0, C1 * 0.97 * (Math.min(t2, m.tg) - tl - 10)) : 0, wl = Q2 / (hlv - hT); m.wl = wl; wlp += wl;
        const wL = 40 * pos(S, `LV-${310 + n}`) * (pd > 20 ? 1 : 0); m.wL = lag(m.wL ?? wl, wL, 1, dt); m.LL = clamp((m.LL ?? 0) + (m.wL - wl) / 14 * dt, -450, 450); st(`LI-${310 + n}`, clamp(m.LL, -400, 400));
        const t3 = C1 > 20 ? Math.min(t2, m.tg) - Q2 / C1 : 80, wc = (S.u.fw.wc || 0) * (wl + wg + 0.01) / (u.wsum || 200), tc = g('TI-501H') || 34;
        const Q3 = C1 > 20 ? Math.min(0.86 * Math.min(C1 * 0.95, Math.max(0.1, wc) * 4.22) * Math.max(0, t3 - S.u.cnd.ts), wc * 4.22 * (146 - S.u.cnd.ts)) : 0; m.Q3 = Math.max(0, Q3); const tk = C1 > 20 ? t3 - m.Q3 / (C1 * 0.95) - lk * 3.2 : 60; slow(`TI-${312 + n}`, clamp(tk, 20, 240), 40, dt);
        S.tags[`TI-${312 + n}`].mute = t.mg < 300; S.tags[`FI-${304 + n + (n - 1)}`].mute = false;
        qAll += C1 * (m.tg - gt.amb); stack += C1 * Math.max(0, m.tg - gt.amb) - Q1 - Qe - Q2 - m.Q3; qS += Q1; qC += m.Q3 + Qe; qL += Q2; wf += m.wf + m.wL; ws += wg + wl;
        if (g(`LI-${300 + n}`) > 230 && !S.u.st.trip && xv > 0.5) CCGT.stTrip(`water in drum ${n} too high, it could reach the turbine`);
      }
      u.wsum = lag(u.wsum ?? 200, Math.max(20, u.m[1].wg + u.m[2].wg + wlp), 5, dt); u.wlp = wlp; u.q3 = u.m[1].Q3 + u.m[2].Q3;
      u.lp = lag(u.lp, clamp(5 * wlp / 44, 1.5, 11), 60, dt); st('PI-319', u.lp); slow('FI-320', wlp * 3.6, 3, dt);
      PL.bal('hrsg', 'in', 'Exhaust from the gas turbines', 0, qAll); PL.bal('hrsg', 'in', 'Feedwater', wf * 3600, 0);
      PL.bal('hrsg', 'out', 'High-pressure steam and reheat', (u.m[1].wg + u.m[2].wg) * 3600, qS); PL.bal('hrsg', 'out', 'Low-pressure steam', wlp * 3600, qL); PL.bal('hrsg', 'out', 'Water heated for the drums', 0, qC); PL.bal('hrsg', 'out', 'Up the stacks', 0, stack); PL.balAcc('hrsg', (wf - ws) * 3600, 0);
    },
    eqActions: Object.fromEntries(GTN.map(n => ['HRSG-' + n, [
      { label: 'Open the steam stop valve to the common line', fn: S => { const m = S.u.hr.m[n], v = S.vlv[`XV-${316 + n}`], d = m.p - S.u.st.ph, T = g(`TI-${308 + n}`); if (v.cmd > 50) return 'It is open.'; if (Math.abs(d) > 6) return `Not yet: the drum is at ${m.p.toFixed(0)} bar and the steam line at ${S.u.st.ph.toFixed(0)}. They must be within 6 bar.`; if (T < 460) return `Not yet: the steam is at ${T.toFixed(0)} °C. Below 460 °C it would chill the steam turbine.`; if (g(`LI-${300 + n}`) > 150) return 'Not yet: the drum level is too high. Water could go over with the steam.'; v.cmd = 100; PL.log('op', `XV-${316 + n} open command, boiler ${n} feeds the steam line`); return `Boiler ${n} joins the common steam line. The valve takes 40 seconds.`; } },
      { label: 'Close the steam stop valve', fn: S => { S.vlv[`XV-${316 + n}`].cmd = 0; PL.log('op', `XV-${316 + n} close command`); return `Boiler ${n} is being taken off the steam line. Its steam goes through the warm-up line to the condenser, which can take about half load.`; } },
    ]])),
    faults: [
      { id: 'hr-leak', label: 'A tube leaks in boiler 2', apply: S => { S.u.hr.m[2].leakT = 1; S.u.hr.m[2].leak = 0.25; } },
      { id: 'hr-spray', label: 'The spray valve of boiler 1 sticks', apply: S => { S.vlv['TV-309'].stuck = true; } },
    ],
    g: [], m: [],
  };
  const o0 = () => 0;

  // ================= 4. STEAM TURBINE =================
  const ST = {
    id: 'st', tab: 'Steam turbine', name: 'Steam turbine and bypass', short: 'ST', hue: '#5fc4ef', pad: [70, -60, 80, 70],
    blurb: 'One steam turbine for both boilers. High-pressure steam goes through the first stages, back to the boilers for reheating, and then through the lower stages down to the vacuum of the condenser. When the turbine trips, bypass valves open within two seconds and send the steam past it, so the gas turbines can keep running.',
    kpis: ['JI-401', 'PI-402', 'FI-403', 'SI-405', 'VI-406', 'FI-404'],
    pens: ['JI-401', 'PI-402', 'FI-403', 'FI-404', 'SI-405', 'VI-406', 'TI-407', 'PI-501'],
    init(S, o) {
      const { T, V, P, C, F } = mk('st'), i = start(o), k = i.off2 ? 0.5 : 1, on = !!i.st;
      S.u.st = { ph: 120, trip: !on, brk: on, n: on ? 3000 : 3, w: on ? 166 * k : 0, wb: 0, mw: on ? PST * k : 0, lim: 100, vib: 0, qx: 0, vt: 0, why: '', cold: 0 };
      T('JI-401', { desc: 'Steam turbine output', eu: 'MW', hi: 350, v: S.u.st.mw });
      T('PI-402', { desc: 'Steam pressure in the common line', eu: 'bar', hi: 160, v: 120, alm: { l: 85, h: 131, hh: 136 } });
      T('FI-403', { desc: 'Steam to the turbine', eu: 't/h', hi: 800, dec: 0, v: 598 * k });
      T('FI-404', { desc: 'Steam through the bypass', eu: 't/h', hi: 800, dec: 0, v: 0, alm: { h: 30 } });
      T('SI-405', { desc: 'Steam turbine speed', eu: 'rpm', hi: 3600, dec: 0, v: S.u.st.n, alm: { h: 3120, hh: 3270 } });
      T('VI-406', { desc: 'Steam turbine bearing vibration', eu: 'mm/s', hi: 20, v: 2.4, alm: { h: 7, hh: 11 } });
      T('TI-407', { desc: 'Steam temperature at the turbine', eu: '°C', hi: 650, dec: 0, v: 562, alm: { l: 500, h: 580, hh: 595 } });
      T('PI-408', { desc: 'Bearing oil pressure', eu: 'bar', hi: 4, dec: 2, v: 1.8, alm: { l: 1.2, ll: 0.8 } });
      V('SV-401', { desc: 'Steam turbine control valves', pos: on ? 80 * k : 0, stroke: 8 });
      V('XV-402', { desc: 'Steam turbine stop valves', kind: 'xv', pos: on ? 100 : 0, stroke: 0.5 });
      V('PV-404', { desc: 'Bypass valve to the condenser', pos: 0, stroke: 3 });
      P('P-408A', { desc: 'Turbine oil pump A', rated: 60, run: true, partner: 'P-408B' });
      P('P-408B', { desc: 'Turbine oil pump B', rated: 60, run: false, auto: true });
      const pc = C('PIC-402', { desc: 'Steam pressure, by the turbine valves', pv: 'PI-402', sp: 120, hi: 160, kp: 9, ti: 160, dir: -1, op: 80 * k, olo: 0 });
      pc.outFn = op => { const u = S.u.st; if (u.brk && !u.trip) S.vlv['SV-401'].cmd = op; };
      C('PIC-404', { desc: 'Bypass (opens above its setpoint)', pv: 'PI-402', out: 'PV-404', sp: 126, hi: 160, kp: 8, ti: 60, dir: -1, op: 0, track: false });
      C('SIC-405', { desc: 'Turbine speed before the generator is on the grid', pv: 'SI-405', sp: 3000, hi: 3600, kp: 1.2, ti: 30, op: 0, mode: 'MAN', ohi: 3, track: false });
      F('st-vib', { at: 'ST-401', label: 'Listen to the steam turbine bearings', dur: 150, act: S => `Bearings run at ${g('VI-406').toFixed(1)} mm/s, oil pressure ${g('PI-408').toFixed(2)} bar. ${S.u.st.oil ? 'The oil filter is almost blocked.' : 'Nothing unusual.'}` });
      F('st-oil', { at: 'ST-401', label: 'Change over the turbine oil filter', dur: 300, act: S => { const was = S.u.st.oil; S.u.st.oil = 0; S.u.st.clog = 0; return was ? 'The second oil filter is in service. The old one was full of sludge. Oil pressure is coming back.' : 'Changed over. The old filter was clean.'; } });
      reg(S, ST);
    },
    step(S, dt) {
      const u = S.u.st, h = S.u.hr, c = S.u.cnd, gov = S.vlv['SV-401'], sic = S.ctl['SIC-405'], pic = S.ctl['PIC-402'], byp = S.ctl['PIC-404'], pc = g('PI-501');
      // ---- bearing oil
      if (u.oil) u.clog = Math.min(0.7, (u.clog || 0) + dt / 900); const oil = (run(S, 'P-408A') + run(S, 'P-408B') ? 1.8 + 0.2 * (run(S, 'P-408A') + run(S, 'P-408B') - 1) : 0) * (1 - (u.clog || 0)); slow('PI-408', oil, 3, dt); S.pmp['P-408A'].load = S.pmp['P-408B'].load = 0.8;
      // ---- the common steam line: both boilers in, turbine and bypass out
      const w = 1.72 * gov.pos / 100 * pos(S, 'XV-402') * (u.ph + 1), bOk = c.ok, wb = 1.95 * pos(S, 'PV-404') * (u.ph + 1) * (bOk ? 1 : 0), in_ = h.m[1].wo + h.m[2].wo;
      u.ph = clamp(u.ph + (in_ - w - wb) / 90 * dt, 0, 150); st('PI-402', u.ph); u.w = w; u.wb = wb; slow('FI-403', w * 3.6, 1.2, dt); slow('FI-404', wb * 3.6 < 0.5 ? 0 : wb * 3.6, 1.2, dt);
      if (!bOk && !byp.lock) PL.hold('PIC-404', 'the condenser has no vacuum, the bypass is blocked', true); else if (bOk && byp.lock) { PL.hold('PIC-404', null); byp.mode = 'AUTO'; } if (!bOk) { byp.op = 0; S.vlv['PV-404'].cmd = 0; }
      const wo = in_ > 1 ? (h.m[1].wo * g('TI-309') + h.m[2].wo * g('TI-310')) / in_ : g('TI-407'); slow('TI-407', wo, in_ > 1 ? 10 : 600, dt);
      // ---- power from the steam: less with a poor vacuum, less with cooler steam
      const Tf = (g('TI-407') + 273) / 838, dl = Math.max(300, (DHLP - 112 * Math.log(Math.max(20, pc) / 50))) * Tf, dhh = DHHP * Tf, wl = u.brk ? h.wlp : 0, p = (w * (dhh + dl) + wl * dl * 0.52) * 0.985 / 1000;
      u.p = p; const x = p / PST, n = u.n / 3000, fr = S.u.grd ? S.u.grd.f : 50;
      if (u.brk) { u.n = lag(u.n, fr * 60, 0.5, dt); u.mw = Math.max(-4, p - 2); } else { u.mw = 0; const loss = 0.002 + 0.009 * Math.pow(n, 1.5) * (0.7 + pc / 200); u.n = Math.max(3, u.n + 260 * (x - loss) * dt); }
      st('SI-405', u.n); st('JI-401', u.brk ? lag(g('JI-401'), u.mw, 1.5, dt) : 0);
      // ---- vibration: a critical speed near 1,700 rpm, a poor vacuum, or thin oil
      slow('VI-406', clamp(0.3 + 2.1 * n + 4.6 * Math.exp(-Math.pow((u.n - 1700) / 130, 2)) + Math.max(0, pc - 170) * 0.05 * n + (n > 0.2 ? clamp((1.15 - g('PI-408')) * 14, 0, 14) : 0), 0, 20), 2.5, dt);
      // ---- who moves the control valves
      if (u.trip) { PL.hold('PIC-402', 'the steam turbine is tripped, the bypass holds the pressure', true); PL.hold('SIC-405', 'the steam turbine is tripped. Reset it first', true); pic.op = sic.op = 0; gov.cmd = 0; S.vlv['XV-402'].cmd = 0; }
      else if (u.brk) {
        if (pic.lock) { PL.hold('PIC-402', null); pic.mode = 'AUTO'; pic.sp = 120; pic.op = gov.pos; } PL.hold('SIC-405', 'the generator is on the grid, PIC-402 moves the valves', true, false, true); sic.op = gov.pos;
        u.lim = Math.min(100, u.lim + 0.16 * dt); pic.ohi = u.lim; // a hot turbine takes load at about 30 MW a minute
      } else {
        PL.hold('PIC-402', 'the generator is not on the grid. The bypass holds the pressure', true); pic.op = gov.pos;
        if (sic.lock) { PL.hold('SIC-405', null); sic.mode = 'AUTO'; sic.op = 0; } sic.ohi = 2.6 * 121 / Math.max(40, u.ph + 1); gov.cmd = sic.mode === 'MAN' ? Math.min(sic.op, sic.ohi) : sic.op;
      }
      // ---- trips
      if (!u.trip) {
        u.vt = g('VI-406') > 11 ? u.vt + dt : 0; u.ct = u.brk && w > 30 && g('TI-407') < 450 ? (u.ct || 0) + dt : 0; u.ht = g('TI-407') > 595 ? (u.ht || 0) + dt : 0;
        const why = u.n > 3270 ? 'overspeed' : pc > 250 ? 'low condenser vacuum' : u.vt > 4 ? 'high bearing vibration' : g('PI-408') < 0.8 ? 'low bearing oil pressure' : u.ct > 10 ? 'steam too cold' : u.ht > 20 ? 'steam too hot' : fr < 47.5 || fr > 52 ? 'grid frequency outside 47.5 to 52 Hz' : '';
        if (why) CCGT.stTrip(why); else if (u.brk && u.mw < -2 && u.lim > 20) { u.rp = (u.rp || 0) + dt; if (u.rp > 20) CCGT.stTrip('reverse power, no steam'); } else u.rp = 0;
      }
      // ---- what goes to the condenser
      const hh = hs(u.ph, g('TI-407')), hr = hs(28, g('TI-407')), E = w * (hh + (hr - hh + dhh)), El = h.wlp * hs(h.lp, 230), Eb = wb * hr + (h.m[1].vent + h.m[2].vent) * hr;
      u.Ex = Math.max(0, E + El - p / 0.985 * 1000) + Eb; u.wx = w + h.wlp + wb + h.m[1].vent + h.m[2].vent;
      PL.bal('st', 'in', 'High-pressure steam with reheat', (w + wb) * 3600, E + wb * hr); PL.bal('st', 'in', 'Low-pressure steam', h.wlp * 3600, El);
      PL.bal('st', 'out', 'Electricity JI-401', 0, Math.max(0, u.mw) * 1000); PL.bal('st', 'out', 'Exhaust to the condenser', (w + h.wlp) * 3600, Math.max(0, E + El - p / 0.985 * 1000)); PL.bal('st', 'out', 'Bypass to the condenser', wb * 3600, wb * hr); PL.bal('st', 'out', 'Losses', 0, Math.max(0, p / 0.985 - Math.max(0, u.mw)) * 1000); PL.balAcc('st', 0, 0);
    },
    eqActions: {
      'ST-401': [
        { label: 'Reset the trip and open the stop valves', fn: S => { const u = S.u.st; if (!u.trip) return 'The turbine is not tripped.'; if (u.block) return `Not possible yet: ${u.block}.`; if (g('PI-501') > 180) return `Not possible yet: the condenser is at ${g('PI-501').toFixed(0)} mbar and has to be below 180.`; if (g('PI-408') < 1.2) return 'Not possible yet: bearing oil pressure is too low.'; if (Math.max(g('LI-301'), g('LI-302')) > 150) return 'Not possible yet: a drum level is too high. Water could reach the turbine.'; if (g('TI-407') < 480) return `Not possible yet: steam at ${g('TI-407').toFixed(0)} °C is too cold.`; u.trip = false; u.vt = 0; S.vlv['XV-402'].cmd = 100; const c = S.ctl['SIC-405']; PL.hold('SIC-405', null); c.mode = 'AUTO'; c.op = 0; c.sp = 3000; PL.clearAlm('ST-401.TRIP'); PL.log('op', 'Steam turbine trip reset, stop valves open'); return 'Stop valves open. SIC-405 brings the shaft to 3,000 rpm.'; } },
        { label: 'Close the generator breaker (synchronize)', fn: S => { const u = S.u.st; if (u.brk) return 'On the grid already.'; if (u.trip) return 'The turbine is tripped. Reset it first.'; if (Math.abs(u.n - 60 * S.u.grd.f) > 12) return `Not possible yet: ${u.n.toFixed(0)} rpm. It has to be within 12 rpm of the grid.`; u.brk = true; u.lim = Math.max(4, S.vlv['SV-401'].pos + 2); PL.log('op', 'Steam turbine generator on the grid'); return 'On the grid. PIC-402 opens the valves at about 30 MW a minute, and the bypass closes by itself.'; } },
        { label: 'Trip the steam turbine', fn: S => { CCGT.stTrip('tripped by the operator'); return 'Tripped. The bypass takes the steam.'; } },
      ],
    },
    faults: [
      { id: 'st-trip', label: 'The steam turbine trips', apply: S => CCGT.stTrip('false signal from the thrust bearing') },
      { id: 'st-oil', label: 'The turbine oil filter blocks', apply: S => { S.u.st.oil = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 5. CONDENSER AND COOLING TOWER =================
  const CND = {
    id: 'cnd', tab: 'Condenser', name: 'Condenser and cooling tower', short: 'CND', hue: '#4fb6a8', pad: [90, 30, 110, 80],
    blurb: 'The steam from the turbine turns back into water on cold tubes. That pulls a vacuum, and a good vacuum is worth 20 MW and more. Two pumps move 38,000 cubic metres of cooling water an hour to a tower with fans. On a hot, humid day the water comes back warmer, and the vacuum gets worse.',
    kpis: ['PI-501', 'LI-502', 'FI-503', 'TI-504', 'TI-505', 'AI-508'],
    pens: ['PI-501', 'TI-504', 'TI-505', 'LI-502', 'FI-503', 'AI-508', 'LI-507'],
    init(S, o) {
      const { T, V, P, C, F } = mk('cnd'), i = start(o);
      S.u.cnd = { p: 50, ts: 33, tin: 20, tout: 30, wb: o.wb ?? 11, wbT: o.wb ?? 11, air: 3, leak: 0, leakN: 0, ok: true, clean: 1, fanOut: 0 };
      T('PI-501', { desc: 'Condenser pressure (absolute)', eu: 'mbar', hi: 400, dec: 0, v: 50, alm: { h: 120, hh: 220 } });
      T('LI-502', { desc: 'Condensate level (hotwell)', eu: '%', v: 50, alm: { ll: 10, l: 25, h: 80 } });
      T('FI-503', { desc: 'Cooling water flow', eu: 'm³/h', hi: 50000, dec: 0, v: 38000, alm: { l: 20000 } });
      T('TI-504', { desc: 'Cooling water to the condenser', eu: '°C', hi: 60, v: 20, alm: { h: 34 } });
      T('TI-505', { desc: 'Cooling water from the condenser', eu: '°C', hi: 80, v: 30, alm: { h: 48 } });
      T('FI-506', { desc: 'Make-up water to the condenser', eu: 't/h', hi: 100, dec: 1, v: 10, alm: { h: 45 } });
      T('LI-507', { desc: 'Cooling tower basin level', eu: '%', v: 70, alm: { l: 40, ll: 20 } });
      T('AI-508', { desc: 'Condensate conductivity', eu: 'µS/cm', hi: 5, dec: 2, v: 0.12, alm: { h: 0.4, hh: 1.5 } });
      T('FI-509', { desc: 'Air drawn out of the condenser', eu: 'kg/h', hi: 400, dec: 0, v: 25, alm: { h: 120 } });
      V('LV-502', { desc: 'Make-up water valve', pos: 12, stroke: 12 });
      V('SV-504', { desc: 'Cooling tower fan speed', pos: 70, stroke: 40 });
      V('LV-507', { desc: 'Tower make-up valve', pos: 45, stroke: 30 });
      const low = () => g('LI-507') < 15 ? 'The tower basin is too low, the pump would draw air.' : null;
      P('P-503A', { desc: 'Cooling water pump A', rated: 300, run: true, permit: low }); P('P-503B', { desc: 'Cooling water pump B', rated: 300, run: true, permit: low });
      P('P-509A', { desc: 'Vacuum pump A', rated: 90, run: true, partner: 'P-509B' }); P('P-509B', { desc: 'Vacuum pump B', rated: 90, run: false, auto: false });
      C('LIC-502', { desc: 'Condensate level, by make-up water', pv: 'LI-502', out: 'LV-502', sp: 50, kp: 6, ti: 900, op: 9 });
      C('TIC-504', { desc: 'Cooling water temperature, by the tower fans', pv: 'TI-504', out: 'SV-504', sp: 20, hi: 60, kp: 3, ti: 200, dir: -1, op: 70, olo: 10 });
      C('LIC-507', { desc: 'Tower basin level', pv: 'LI-507', out: 'LV-507', sp: 70, kp: 8, ti: 1500, op: 43 });
      F('cnd-leak', { at: 'COND', label: 'Find the air leak with helium', dur: 480, act: S => { const u = S.u.cnd, was = u.leak; u.leak = 0; return was ? 'Leak found at a valve stem on the drain line and sealed. The vacuum recovers now.' : 'Helium test: no leak found.'; } });
      F('cnd-tube', { at: 'COND', label: 'Plug the leaking condenser tube', dur: 600, act: S => { const u = S.u.cnd, was = u.tube; u.tube = 0; return was ? 'The leaking tube is plugged. The conductivity will fall over the next minutes.' : 'No leaking tube found.'; } });
      F('cnd-pump', { at: 'CWP', label: 'Repair cooling water pump A', dur: 600, act: S => { const p = S.pmp['P-503A'], was = p.fault; p.fault = false; PL.resetPump('P-503A'); return was ? 'New bearing sensor fitted at P-503A. The pump is ready to start.' : 'P-503A is in order.'; } });
      F('cnd-fan', { at: 'CT-504', label: 'Reset the tower fan drives', dur: 420, act: S => { const u = S.u.cnd, was = u.fanOut; u.fanOut = 0; return was ? 'The four fan drives had overheated. Their filters are clean and all ten fans turn again.' : 'All ten fans run.'; } });
      reg(S, CND);
    },
    step(S, dt) {
      const u = S.u.cnd, s = S.u.st, n = run(S, 'P-503A') + run(S, 'P-503B');
      for (const k of ['A', 'B']) { S.pmp['P-503' + k].load = n === 1 ? 1.15 : 0.95; if (S.pmp['P-503' + k].run && g('LI-507') < 8) PL.tripPump('P-503' + k, 'tower basin empty'); }
      st('FI-503', lag(g('FI-503'), [0, 23500, 38000][n], n ? 5 : 9, dt)); const F = g('FI-503'), C = F / 3.6 * 4.19, Qcw = C * (u.tout - u.tin);
      // ---- tower: the closer to the wet-bulb temperature, the harder it gets. Fans help
      u.wb = lag(u.wb, u.wbT, 700, dt); const fan = (0.25 + 0.75 * pos(S, 'SV-504')) * (1 - u.fanOut), load = clamp(Qcw / 4.7e5, 0, 2); u.fan = fan;
      u.tin = lag(u.tin, u.wb + 7.4 * Math.pow(load, 0.8) * Math.pow(Math.max(0.1, fan), -0.9), 170, dt); st('TI-504', u.tin);
      u.tout += (s.Ex - s.wx * 139 - Qcw) / 1.25e6 * dt; u.tout = clamp(u.tout, 3, 95); st('TI-505', clamp(u.tout, 0, 80));
      const UA = 9e4 * u.clean * Math.sqrt(Math.max(F, 1500) / 38000) / (1 + 0.012 * Math.max(0, u.air - 3)), ex = Math.exp(-Math.min(15, UA / Math.max(C, 1500))); u.ts = clamp(u.tout + (u.tout - u.tin) * ex / (1 - ex), 8, 95);
      // ---- air that leaks in against the vacuum pumps
      u.leakN = lag(u.leakN, u.leak * 330, 420, dt); const nv = run(S, 'P-509A') + run(S, 'P-509B'), inn = 25 + u.leakN, out = nv * Math.min(8.4 * u.air, 230); u.air = clamp(u.air + (inn * clamp((1013 - u.p) / 900, 0, 1) - out) / 3600 * 3 * dt, 0, 1000); slow('FI-509', Math.min(400, out), 5, dt);
      u.p = lag(u.p, clamp(X.psat(u.ts) * 1000 + u.air, 15, 1013), 4, dt); st('PI-501', Math.min(400, u.p)); u.ok = u.ok ? u.p < 300 : u.p < 220; for (const k of ['A', 'B']) S.pmp['P-509' + k].load = 0.8;
      // ---- condensate: all steam comes back except blowdown and vents, make-up replaces it
      const mk = 80 * pos(S, 'LV-502') * (g('LI-606') > 2 ? 1 : 0), dump = clamp((g('LI-502') - 82) / 8, 0, 1) * 200, L = g('LI-502'); u.mk = mk; slow('FI-506', mk, 2, dt);
      st('LI-502', clamp(L + (s.wx * 3.6 + mk - (S.u.fw.wc || 0) * 3.6 - dump) / 3600 / 1.3 * dt, 0, 100));
      slow('AI-508', clamp(0.12 + (u.tube ? 1.9 * clamp(F / 38000, 0, 1) : 0), 0, 5), 500, dt);
      const ev = 0.8 * Math.max(0, Qcw) / 2430 * 3.6, mu = 1600 * pos(S, 'LV-507'); st('LI-507', clamp(g('LI-507') + (mu - ev - 130 * clamp(F / 38000, 0, 1)) / 3600 / 30 * dt, 0, 100));
      const hc = 139; PL.bal('cnd', 'in', 'Steam from the turbine and the bypass', s.wx * 3600, s.Ex); PL.bal('cnd', 'in', 'Make-up water', mk * 1000, mk / 3.6 * 84);
      PL.bal('cnd', 'out', 'Condensate', (S.u.fw.wc || 0) * 3600, (S.u.fw.wc || 0) * hc); PL.bal('cnd', 'out', 'Heat to the cooling water', 0, Qcw); PL.balAcc('cnd', (s.wx - (S.u.fw.wc || 0)) * 3600 + mk * 1000, s.Ex - s.wx * hc - Qcw + (s.wx - (S.u.fw.wc || 0)) * hc + mk / 3.6 * 84);
    },
    faults: [
      { id: 'cnd-cw', label: 'Cooling water pump A trips', apply: S => { S.pmp['P-503A'].fault = true; PL.tripPump('P-503A', 'bearing temperature'); } },
      { id: 'cnd-air', label: 'Air leaks into the condenser', apply: S => { S.u.cnd.leak = 1; } },
      { id: 'cnd-hot', label: 'A hot, humid day', apply: S => { S.u.cnd.wbT = 25; S.u.gt.ambT = 34; } },
      { id: 'cnd-fan', label: 'Four of ten tower fans stop', apply: S => { S.u.cnd.fanOut = 0.4; } },
      { id: 'cnd-tube', label: 'A condenser tube leaks', apply: S => { S.u.cnd.tube = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 6. FEEDWATER AND WATER CHEMISTRY =================
  const FW = {
    id: 'fw', tab: 'Feedwater', name: 'Feedwater and water chemistry', short: 'FW', hue: '#4c86ff', pad: [-10, 30, 90, 60],
    blurb: 'Condensate is warmed in the back of the boilers and collected in the feedwater tank. From there the feed pumps push it into the drums at 150 bar. Two pumps carry the station, the third stands by. The water has to be cleaner than drinking water, and a little ammonia keeps the steel from rusting.',
    kpis: ['LI-601', 'PI-603', 'FI-603', 'TI-602', 'AI-604', 'LI-606'],
    pens: ['LI-601', 'PI-603', 'FI-603', 'FI-605', 'SI-607', 'AI-604', 'AI-608'],
    init(S, o) {
      const { T, V, P, C, F } = mk('fw'), i = start(o), k = i.off2 ? 0.5 : 1;
      S.u.fw = { wc: 210 * k, nh3: 1, out: 210 * k };
      T('LI-601', { desc: 'Feedwater tank level', eu: '%', v: 65, alm: { ll: 15, l: 35, h: 85 } });
      T('TI-602', { desc: 'Feedwater tank temperature', eu: '°C', hi: 200, dec: 0, v: 142, alm: { l: 105 } });
      T('PI-603', { desc: 'Feed pump discharge pressure', eu: 'bar', hi: 250, dec: 0, v: 148, alm: { l: 134 } });
      T('FI-603', { desc: 'Feedwater to both boilers', eu: 't/h', hi: 1000, dec: 0, v: 760 * k });
      T('AI-604', { desc: 'Feedwater pH', eu: '', lo: 7, hi: 11, dec: 2, v: 9.5, alm: { ll: 8.8, l: 9.2, h: 9.8 } });
      T('FI-605', { desc: 'Condensate flow to the tank', eu: 't/h', hi: 1000, dec: 0, v: 760 * k });
      T('LI-606', { desc: 'Clean water storage tank', eu: '%', v: 82, alm: { l: 30, ll: 10 } });
      T('SI-607', { desc: 'Feed pump speed', eu: '%', hi: 110, v: 90 });
      T('AI-608', { desc: 'Boiler water silica', eu: 'ppb', hi: 1000, dec: 0, v: 160, alm: { h: 400 } });
      V('LV-601', { desc: 'Condensate valve to the feedwater tank', pos: 60 * k, stroke: 12 });
      V('SV-603', { desc: 'Feed pump speed demand', pos: 73, stroke: 20 });
      V('AV-604', { desc: 'Ammonia dosing', pos: 50, stroke: 10 });
      V('HV-608', { desc: 'Drum blowdown', pos: 30, stroke: 20 });
      const ok = () => g('LI-601') < 20 ? 'The feedwater tank is too low. Below 20 % the pump would run dry.' : null, fp = (x, o) => P('P-601' + x, Object.assign({ desc: 'Feed pump ' + x, rated: 380, permit: () => S.pmp['P-601' + x].fault ? 'This pump has a fault. It needs a repair first.' : ok() }, o));
      fp('A', { run: true, partner: 'P-601C' }); fp('B', { run: !i.off2, partner: 'P-601C' }); fp('C', { run: false, auto: !i.off2 });
      P('P-605A', { desc: 'Condensate pump A', rated: 160, run: true, partner: 'P-605B' }); P('P-605B', { desc: 'Condensate pump B', rated: 160, run: false, auto: true });
      C('LIC-601', { desc: 'Feedwater tank level', pv: 'LI-601', out: 'LV-601', sp: 65, kp: 3, ti: 300, op: 60 * k });
      C('PIC-603', { desc: 'Feed pump pressure, by the pump speed', pv: 'PI-603', out: 'SV-603', sp: 148, hi: 250, kp: 0.5, ti: 12, op: 73 });
      C('AIC-604', { desc: 'Feedwater pH, by ammonia', pv: 'AI-604', out: 'AV-604', sp: 9.5, lo: 7, hi: 11, kp: 4, ti: 300, op: 50 });
      F('fw-pump', { at: 'FWP', label: 'Repair the tripped feed pump', dur: 600, act: S => { const l = ['A', 'B', 'C'].filter(x => S.pmp['P-601' + x].fault); l.forEach(x => { S.pmp['P-601' + x].fault = false; PL.resetPump('P-601' + x); }); return l.length ? `Feed pump ${l.join(' and ')}: seal water filter changed, ready to start.` : 'Feed pumps are in order.'; } });
      F('fw-sample', { at: 'CHEM', label: 'Take a water sample', dur: 180, act: S => `Sample: pH ${g('AI-604').toFixed(2)}, silica ${g('AI-608').toFixed(0)} ppb, condensate ${g('AI-508').toFixed(2)} µS/cm. ${g('AI-508') > 0.4 ? 'There is salt in the condensate: a condenser tube leaks.' : g('AI-604') < 9.2 ? 'Too little ammonia.' : 'All as it should be.'}` });
      F('fw-dose', { at: 'CHEM', label: 'Repair the ammonia dosing pump', dur: 300, act: S => { const v = S.vlv['AV-604'], was = v.stuck; v.stuck = false; return was ? 'The dosing pump had lost its prime. It is vented and pumps again.' : 'Dosing pump runs well.'; } });
      reg(S, FW);
    },
    step(S, dt) {
      const u = S.u.fw, h = S.u.hr, L = g('LI-601'), ids = ['P-601A', 'P-601B', 'P-601C'], n = ids.reduce((a, i) => a + run(S, i), 0), sp = 0.5 + 0.55 * pos(S, 'SV-603');
      ids.forEach(i => { if (S.pmp[i].run && L < 10) PL.tripPump(i, 'low level in the feedwater tank'); });
      const q = h.m[1].wf + h.m[2].wf + h.m[1].wL + h.m[2].wL + h.m[1].spray + h.m[2].spray || 0; u.sp = lag(u.sp ?? sp, n ? sp : 0, 4, dt); u.out = q;
      slow('PI-603', n ? Math.max(5, 235 * u.sp * u.sp - 55 * Math.pow(q * 3.6 / n / 440, 2)) : 5, 1.6, dt); slow('SI-607', n ? u.sp * 100 : 0, 1, dt); slow('FI-603', q * 3.6, 1.5, dt); ids.forEach(i => { S.pmp[i].load = n ? clamp(q * 3.6 / n / 440, 0.2, 1.3) : 0; });
      // ---- condensate
      const nc = run(S, 'P-605A') + run(S, 'P-605B'), wc = nc && g('LI-502') > 3 ? 345 * pos(S, 'LV-601') * (nc > 1 ? 1.12 : 1) : 0; u.wc = lag(u.wc, wc, 2, dt); slow('FI-605', u.wc * 3.6, 1.5, dt); S.pmp['P-605A'].load = S.pmp['P-605B'].load = clamp(u.wc / 230 / Math.max(1, nc), 0.2, 1.2);
      const bd = 6.5 * pos(S, 'HV-608') * (n ? 1 : 0); u.bd = bd; // blowdown and vents, kg/s
      st('LI-601', clamp(L + (u.wc - q - bd) / 1600 * dt, 0, 100));
      const tin = u.wc > 5 ? S.u.cnd.ts + h.q3 / (u.wc * 4.22) : g('TI-602'); st('TI-602', clamp(g('TI-602') + (tin - g('TI-602')) * u.wc / 100000 * dt, 20, 160));
      if (S.t < -1e9) u.nh3 = 1;
      // ---- chemistry
      u.nh3 = clamp(u.nh3 + (pos(S, 'AV-604') * 2 * 210 / Math.max(60, u.wc) - u.nh3 - (S.u.cnd.tube ? 0.12 : 0)) / 420 * dt, 0.02, 3); st('AI-604', clamp(9.5 + 0.72 * Math.log10(u.nh3), 7, 11));
      slow('AI-608', clamp(48 / Math.max(0.05, pos(S, 'HV-608')) * (1 + 1.6 * Math.max(0, g('AI-508') - 0.12)), 0, 1000), 900, dt);
      st('LI-606', clamp(g('LI-606') + (22 - S.u.cnd.mk) / 3600 / 25 * dt * (g('LI-606') > 82 && S.u.cnd.mk < 22 ? 0 : 1), 0, 100));
      const kg = 3600; PL.bal('fw', 'in', 'Condensate', u.wc * kg, u.wc * X.hl(S.u.cnd.ts)); PL.bal('fw', 'in', 'Heat from the back of the boilers', 0, h.q3); PL.bal('fw', 'out', 'Feedwater to the boilers', q * kg, q * X.hl(g('TI-602'))); PL.bal('fw', 'out', 'Blowdown and vents', bd * kg, bd * X.hl(g('TI-602'))); PL.balAcc('fw', (u.wc - q - bd) * kg, u.wc * X.hl(S.u.cnd.ts) + h.q3 - (q + bd) * X.hl(g('TI-602')));
    },
    faults: [
      { id: 'fw-pump', label: 'Feed pump A trips', apply: S => { S.pmp['P-601A'].fault = true; PL.tripPump('P-601A', 'seal water pressure low'); } },
      { id: 'fw-pump2', label: 'Feed pump A trips and the standby pump is out', apply: S => { const c = S.pmp['P-601C']; c.auto = false; c.fault = true; S.pmp['P-601A'].fault = true; PL.tripPump('P-601A', 'seal water pressure low'); } },
      { id: 'fw-dose', label: 'The ammonia dosing pump stops', apply: S => { const v = S.vlv['AV-604']; v.pos = v.cmd = 3; v.stuck = true; } },
    ],
    g: [], m: [],
  };

  // ================= 7. GENERATORS AND GRID =================
  const GRD = {
    id: 'grd', tab: 'Grid', name: 'Generators, grid and station power', short: 'GRD', hue: '#9b8cff', pad: [70, 110, 100, 60],
    blurb: 'Three generators feed the 400 kV grid through three transformers. The frequency tells how well supply and demand match in the whole country: at 50.00 Hz they are equal. When it falls, the gas turbines push harder by themselves within seconds. A small part of the power stays here and drives the pumps and fans.',
    kpis: ['JI-701', 'JI-703', 'XI-702', 'JI-704', 'TI-705', 'XI-709'],
    pens: ['JI-701', 'JI-703', 'XI-702', 'JI-201', 'JI-202', 'JI-401', 'TI-705'],
    init(S, o) {
      const { T, V, P, C, F } = mk('grd'), i = start(o);
      S.u.grd = { f: 50, ev: 0, evT: 0, dem: i.off2 ? 395 : Math.round(815 * i.f / 5) * 5, tx: 78, fans: 1, h2: 40, n0: null };
      T('JI-701', { desc: 'Power to the grid', eu: 'MW', hi: 1000, dec: 0, v: S.u.grd.dem });
      T('XI-702', { desc: 'Grid frequency', eu: 'Hz', lo: 47, hi: 53, dec: 2, v: 50, alm: { ll: 48, l: 49.5, h: 50.5, hh: 51.5 } });
      T('JI-703', { desc: 'Load the grid control asks for', eu: 'MW', hi: 1000, dec: 0, v: S.u.grd.dem });
      T('JI-704', { desc: 'Power the station uses itself', eu: 'MW', hi: 40, dec: 1, v: 18 });
      T('TI-705', { desc: 'Transformer 2 winding temperature', eu: '°C', hi: 160, dec: 0, v: 78, alm: { h: 105, hh: 125 } });
      T('TI-706', { desc: 'Generator cooling gas temperature', eu: '°C', hi: 100, v: 40, alm: { h: 50, hh: 60 } });
      T('XI-708', { desc: 'Station bus voltage', eu: '%', hi: 120, dec: 0, v: 100, alm: { l: 90 } });
      T('XI-709', { desc: 'Net efficiency of the station', eu: '%', hi: 70, v: 56.5 });
      T('XI-710', { desc: 'CO₂ from the stacks', eu: 't/h', hi: 450, dec: 0, v: 295 });
      V('TV-706', { desc: 'Cooling water to the generator coolers', pos: 50, stroke: 15 });
      C('TIC-706', { desc: 'Generator cooling gas temperature', pv: 'TI-706', out: 'TV-706', sp: 40, kp: 2, ti: 60, dir: -1, op: 50 });
      F('grd-fans', { at: 'T-702', label: 'Repair the fans of transformer 2', dur: 420, act: S => { const u = S.u.grd, was = u.fans; u.fans = 1; return was < 1 ? 'A fuse in the fan cabinet had blown. All fans of transformer 2 run again.' : 'All transformer fans run.'; } });
      F('grd-h2', { at: 'ST-401', label: 'Free the generator cooler valve', dur: 240, act: S => { const v = S.vlv['TV-706'], was = v.stuck; v.stuck = false; return was ? 'The cooler valve is free and follows TIC-706 again.' : 'The cooler valve moves freely.'; } });
      reg(S, GRD);
    },
    step(S, dt) {
      const u = S.u.grd, m = S.u.gt.m, s = S.u.st, gross = m[1].mw + m[2].mw + s.mw, nfp = ['A', 'B', 'C'].reduce((a, x) => a + run(S, 'P-601' + x), 0);
      const aux = 4.6 + 0.0065 * Math.max(0, m[1].mw + m[2].mw) + nfp * 3.1 * Math.pow(clamp(g('SI-607') / 90, 0, 1.1), 3) + 1.9 * (run(S, 'P-503A') + run(S, 'P-503B')) + 1.6 * Math.pow(pos(S, 'SV-504'), 3) * (1 - S.u.cnd.fanOut) + 0.7 * (run(S, 'P-605A') + run(S, 'P-605B')) + 0.4; slow('JI-704', aux, 2, dt);
      const net = gross - aux; u.net = net; slow('JI-701', Math.max(0, net), 1, dt); st('JI-703', u.dem);
      // ---- frequency: a large station elsewhere is lost or a line opens; every megawatt you add helps a little
      if (u.ev) { u.evT += dt; if (u.n0 == null) u.n0 = net; const t = u.evT, k = u.ev > 0 ? 1 : -1; const dip = Math.abs(u.ev) * (1 - Math.exp(-t / 9)) * (t < 40 ? 1 : 0.42 + 0.58 * Math.exp(-(t - 40) / 260)) * (t > 1500 ? Math.exp(-(t - 1500) / 200) : 1); u.fT = 50 - k * dip + clamp((net - u.n0) * 0.0045, -0.4, 0.4); if (t > 2500) { u.ev = 0; u.evT = 0; u.n0 = null; } } else u.fT = 50;
      u.f = lag(u.f, u.fT, 4, dt); st('XI-702', u.f);
      // ---- transformer 2 and generator cooling
      const l2 = Math.pow(Math.max(0, m[2].mw) / 275, 2); u.tx = lag(u.tx, S.u.gt.amb + 11 + (u.fans ? 52 : 108) * l2, u.fans ? 420 : 900, dt); st('TI-705', u.tx); if (u.tx > 125) CCGT.gtTrip(2, 'transformer 2 too hot');
      const heat = 0.15 + 0.85 * Math.pow(Math.max(0, s.mw) / PST, 2); st('TI-706', clamp(g('TI-706') + (heat * 10 - (0.05 + 1.2 * pos(S, 'TV-706')) * (g('TI-706') - g('TI-504')) * 0.8) / 80 * dt, 5, 95));
      const q = (m[1].qf + m[2].qf) || 0; slow('XI-709', q > 50 ? clamp(net / q * 100, 0, 65) : 0, 20, dt); slow('XI-710', S.u.gt.wf * 3.6 * 2.74, 5, dt); st('XI-708', 100 + (u.f - 50) * 2);
      PL.bal('grd', 'in', 'Gas turbine generators', 0, (m[1].mw + m[2].mw) * 1000); PL.bal('grd', 'in', 'Steam turbine generator', 0, s.mw * 1000); PL.bal('grd', 'out', 'Power to the grid', 0, net * 1000); PL.bal('grd', 'out', 'Used by the station', 0, aux * 1000); PL.balAcc('grd', 0, 0);
    },
    faults: [
      { id: 'grd-low', label: 'A large power station elsewhere is lost', apply: S => { const u = S.u.grd; u.ev = 0.85; u.evT = 0; u.n0 = null; } },
      { id: 'grd-high', label: 'A big consumer drops off the grid', apply: S => { const u = S.u.grd; u.ev = -0.8; u.evT = 0; u.n0 = null; } },
      { id: 'grd-fans', label: 'The fans of transformer 2 stop', apply: S => { S.u.grd.fans = 0; } },
    ],
    g: [], m: [],
  };

  // ---------- trips shared by the units ----------
  window.CCGT = {
    gtTrip(n, why) { const S = PL.S, m = S.u.gt.m[n], id = 'GT-' + n; if (S.pmp[id].trip) return; PL.tripPump(id, why); m.brk = false; m.st = 'coast'; m.t = 0; m.qf = 0; m.flame = false; S.vlv[`FV-${200 + n}`].pos = S.vlv[`FV-${200 + n}`].cmd = 0; PL.log('sys', `${id} trip: ${why}. Fuel shut, breaker open.`); },
    stTrip(why) {
      const S = PL.S, u = S.u.st; if (u.trip) return; const cap = u.w / (1.95 * (u.ph + 1)) * 100; u.trip = true; u.brk = false; u.why = why; u.lim = 0; S.vlv['XV-402'].cmd = 0; S.vlv['SV-401'].cmd = 0;
      const c = S.ctl['PIC-404']; if (c.mode !== 'MAN' && S.u.cnd.ok && cap > c.op) { c.op = Math.min(100, cap); S.vlv['PV-404'].cmd = c.op; c.e1 = null; } // the bypass opens at once by as much as the turbine took
      PL.raise('ST-401.TRIP', `Steam turbine tripped: ${why}`, 1, { unit: 'st', trip: true }); PL.log('sys', `Steam turbine trip: ${why}. Stop valves shut, bypass opens.`);
    },
  };
  PL.UNITS.push(GAS, GT, HR, ST, CND, FW, GRD);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.U_BASE = { hs, TS };
})();
