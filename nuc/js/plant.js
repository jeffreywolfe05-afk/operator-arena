/* Operator Arena · Cape Harrow Nuclear: the power side. Four units: turbine and generator, condenser and cooling towers,
   feedwater, electrical power and service water. Simplified teaching model. */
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
  const X = Phys;
  const W0 = 6430, MW0 = 1100, P0 = 50;                       // full power: steam t/h, output MW, condenser mbar
  const hw = t => 4.19 * t * (1 + 0.00022 * Math.max(0, t - 100)); // water enthalpy, kJ/kg
  const hs = p => X.hv(Math.max(1, p), X.tsat(Math.max(1, p)));    // dry steam enthalpy at pressure p, kJ/kg
  const nrun = (S, ...ids) => ids.filter(i => S.pmp[i] && S.pmp[i].run).length;
  const fbad = (id, field) => () => { const p = PL.S.pmp[id]; return p.fault ? `${id} has a fault. It needs a repair in the field first: ${field}.` : null; };
  // the state the plant starts in: everything the four units need to agree on
  function start(S, o) {
    const pw = o.power == null ? 100 : clamp(o.power, 0, 100), off = !!(o.cold || o.heat || o.hot || o.scrammed || o.sync || pw < 15);
    const x = off ? 0 : clamp((S.u.vsl && S.u.vsl.wTurb || W0 * pw / 100) / W0, 0, 1.1);
    const vac = o.vac != null ? !!o.vac : !(o.cold && !o.sync), feed = off && !o.cold;
    return { pw, off, x, vac, feed, sync: !!o.sync };
  }
  const tfw = (x, hf = 1) => 33 + 182 * Math.pow(clamp(x, 0, 1.15), 0.32) * hf; // feedwater temperature the heaters reach at steam load x
  const reg = (S, u) => (u.m || []).forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));

  // ================= 3. TURBINE AND GENERATOR =================
  const TG = {
    id: 'tg', tab: 'Turbine', name: 'Turbine and generator', short: 'TG', hue: '#ff9a4d', pad: [35, 0, 90, 44],
    blurb: 'One shaft, 60 metres long, at 1,800 revolutions a minute. A high-pressure turbine, dryers that take the water out of the steam, and two low-pressure turbines turn a generator that feeds 1,100 MW into the grid. When it trips, the steam has to go somewhere else within a second.',
    kpis: ['JI-301', 'SI-302', 'FI-303', 'XI-306', 'PI-307', 'XI-308'],
    pens: ['JI-301', 'FI-303', 'SI-302', 'XI-306', 'TI-311', 'PI-201'],
    init(S, o) {
      const { T, V, P, C, F } = mk('tg');
      const i = start(S, o), N = i.off ? (i.sync ? 1800 : 3) : 1800;
      S.u.tg = { trip: i.off && !i.sync, brk: !i.off, mw: i.off ? 0 : MW0 * (1.02 * i.x * (1 + (215 - tfw(i.x)) * 0.0018) - 0.02), w: W0 * i.x, n: N, soak: i.off && o.cold ? 0 : 1, res: 0, vibT: 0, vibA: 0, clog: 0, kv: 73, noV: 0, rev: 0, rate: 180, qx: 0, Ex: 0, tHyd: 0, wasBrk: !i.off };
      T('JI-301', { desc: 'Generator output', eu: 'MW', hi: 1300, dec: 0, v: S.u.tg.mw });
      T('SI-302', { desc: 'Turbine speed', eu: 'rpm', hi: 2200, dec: 0, v: N, alm: { h: 1870, hh: 1980 } });
      T('FI-303', { desc: 'Steam to the turbine', eu: 't/h', hi: 8000, dec: 0, v: W0 * i.x });
      T('PI-304', { desc: 'Steam pressure after the high-pressure turbine', eu: 'bar', hi: 20, dec: 1, v: 12 * i.x });
      T('TI-305', { desc: 'Steam temperature after the dryers', eu: '°C', hi: 350, dec: 0, v: i.off ? 120 : 255 });
      T('XI-306', { desc: 'Bearing vibration', eu: 'mm/s', hi: 20, dec: 1, v: N > 1000 ? 2.6 : 0.3, alm: { h: 7, hh: 11 } });
      T('PI-307', { desc: 'Bearing oil pressure', eu: 'bar', hi: 4, dec: 2, v: 1.8, alm: { l: 1.2, ll: 0.8 } });
      T('XI-308', { desc: 'Grid frequency', eu: 'Hz', lo: 58, hi: 62, dec: 2, v: 60, alm: { l: 59.4, h: 60.6 } });
      T('TI-311', { desc: 'Generator cooling gas temperature', eu: '°C', hi: 100, dec: 1, v: i.off ? 34 : 40, alm: { h: 48, hh: 58 } });
      T('PI-312', { desc: 'Generator hydrogen pressure', eu: 'bar', hi: 8, dec: 2, v: 5.2, alm: { l: 4.6 } });
      T('SI-313', { desc: 'Turbine roll-up rate', eu: 'rpm/min', lo: -200, hi: 600, dec: 0, v: 0 });
      V('SV-301', { desc: 'Turbine governor valves', pos: i.off ? (i.sync ? 1.8 : 0) : (S.ctl['PIC-201'] ? S.ctl['PIC-201'].op : 88 * i.x), stroke: 6 });
      V('XV-302', { desc: 'Turbine stop valves', kind: 'xv', pos: S.u.tg.trip ? 0 : 100, stroke: 0.4 });
      V('TV-311', { desc: 'Hydrogen cooler water valve', pos: i.off ? 15 : 50, stroke: 15 });
      P('P-307A', { desc: 'Shaft oil pump', rated: 80, run: N > 900, partner: 'P-307B', permit: () => S.u.tg.n < 900 ? 'P-307A sits on the turbine shaft: it only pumps when the turbine turns faster than 900 rpm.' : null });
      P('P-307B', { desc: 'Standby oil pump', rated: 80, run: N <= 900, auto: true, permit: () => pwrFor(S, 'any') });
      C('JIC-301', { desc: 'Generator load target (sets the reactor power)', pv: 'JI-301', sp: i.off ? 1100 : Math.round(11 * i.pw), hi: 1300, kp: 0.2, ti: 60, op: 50, track: false });
      C('SIC-302', { desc: 'Turbine speed before the generator is on the grid', pv: 'SI-302', sp: i.off && !i.sync ? 3 : 1800, hi: 2200, kp: 2, ti: 15, op: i.sync ? 1.8 : 0, ohi: 6, mode: i.sync ? 'AUTO' : 'MAN' });
      C('TIC-311', { desc: 'Generator cooling gas temperature', pv: 'TI-311', out: 'TV-311', sp: 40, kp: 2, ti: 40, dir: -1, op: i.off ? 15 : 50 });
      F('tg-oil', { at: 'TG-301', label: 'Change the oil filter', dur: 300, act: S => { const u = S.u.tg, was = u.clog; u.oilF = 0; u.clog = 0; return was > 0.1 ? 'Turned the oil over to the clean filter. The old one was full of sludge. Oil pressure is coming back.' : 'Oil filter changed over. The old one was still clean.'; } });
      F('tg-vib', { at: 'TG-301', label: 'Listen to the turbine bearings', dur: 180, act: S => { const u = S.u.tg, v = g('XI-306').toFixed(1); if (!u.vib) return `Bearings sound even, highest reading ${v} mm/s.`; u.vibFound = 1; return `Bearing 5 is rough, ${v} mm/s, and it follows the load. We opened its oil supply. Hold the output below 750 MW so that it can run in again.`; } });
      F('tg-gov', { at: 'TG-301', label: 'Free the governor valve', dur: 360, act: S => { const v = S.vlv['SV-301'], was = v.stuck; v.stuck = false; return was ? 'Governor valve is free: the pilot was dirty. It follows its controller again, so watch the reactor pressure.' : 'Governor valves move freely.'; } });
      F('tg-h2', { at: 'GEN', label: 'Free the hydrogen cooler valve', dur: 240, act: S => { const v = S.vlv['TV-311'], was = v.stuck; v.stuck = false; S.u.tg.h2v = 0; return was ? 'Hydrogen cooler valve is free and follows TIC-311 again.' : 'Hydrogen cooler valve moves freely.'; } });
      reg(S, TG);
    },
    step(S, dt) {
      const u = S.u.tg, c = S.u.cnd, v = S.u.vsl, w = Math.max(0, v.wTurb || 0), gov = S.vlv['SV-301'], stop = S.vlv['XV-302'], sic = S.ctl['SIC-302'], pic = S.ctl['PIC-201'];
      const x = w / W0, p = g('PI-401'), mw0 = u.mw;
      u.w = w; st('FI-303', w);
      // ---- shaft: steam torque against losses. On the grid the frequency holds the speed, off the grid the balance decides
      const fv = p > P0 ? 1 - 0.0009 * Math.min(p - P0, 400) : 1 + 0.0005 * (P0 - p), fh = 1 + (215 - clamp(g('TI-504'), 130, 225)) * 0.0018;
      const pst = 1.02 * x * fv * fh, n = u.n / 1800, loss = (u.n > 0 ? 0.003 : 0) + 0.017 * n * n * (0.85 + p / 330);
      const rot = g('PI-307') > 0.6 && !u.gearOff;
      u.pst = pst; u.loss = loss;
      if (u.brk) { u.n = lag(u.n, 30 * g('XI-308'), 0.5, dt); u.mw = MW0 * (pst - 0.02); }
      else { u.mw = 0; const tq = pst * 2 / (1 + n); u.n = Math.max(0, u.n + 180 * (tq - loss) * dt); if (u.n < 3 && rot) u.n = 3; }
      const rateNow = (u.n - (u.nP ?? u.n)) / dt * 60; u.nP = u.n; st('SI-313', lag(g('SI-313'), u.brk ? 0 : clamp(rateNow, -200, 600), 8, dt));
      st('SI-302', u.n); st('JI-301', u.brk ? lag(g('JI-301'), u.mw, 1.5, dt) : 0);
      st('PI-304', lag(g('PI-304'), 12 * x, 3, dt)); st('TI-305', lag(g('TI-305'), w > 300 ? 190 + 65 * Math.min(1, x * 1.6) : 60, w > 300 ? 60 : 1800, dt));
      u.soak = lag(u.soak, u.n > 300 ? 1 : u.n < 50 && w < 1 ? 0 : u.soak, u.n > 300 ? 600 : 20000, dt);
      // ---- bearing oil: shaft pump above about 1,500 rpm, electric standby pump below that
      const pa = S.pmp['P-307A'], pb = S.pmp['P-307B'];
      if (!pa.trip) pa.run = u.n > 900 && !pa.fault;
      if (u.oilF) u.clog = Math.min(0.72, u.clog + dt / 700);
      const oil = Math.max(pa.run ? 1.8 * n * n : 0, pb.run ? 1.65 : 0) + (pa.run && pb.run ? 0.25 * Math.min(1, n * n) : 0);
      st('PI-307', lag(g('PI-307'), oil * (1 - u.clog), 3, dt));
      pa.load = n; pb.load = 0.8;
      if (pb.auto && !pb.run && !pb.trip && g('PI-307') < 1.3 && !pwrFor(S, 'any')) { pb.run = true; PL.log('sys', 'Bearing oil pressure low: standby oil pump P-307B started by itself.'); }
      // ---- vibration: critical speed near 1,100 rpm, worse on a cold rotor and when the roll-up lingers there
      const near = Math.exp(-Math.pow((u.n - 1100) / 75, 2)), amp = u.trip ? 5.5 : 15 * Math.max(0.9, 2.63 - 3.3 * u.soak); // a cold rotor is slightly bent
      u.ling = !u.trip && u.n > 900 && u.n < 1500 ? (u.ling || 0) + dt : 0; // a rotor held between its swing speeds keeps building up
      u.res = lag(u.res, amp * (near + 0.3 * clamp((u.ling - 150) / 120, 0, 3)), near > 0.1 ? 45 : 12, dt);
      const vt = u.vib && u.n > 500 ? (u.vibFound && u.brk && u.mw < 760 ? 0 : 3 + 9 * clamp(u.brk ? u.mw / MW0 : 0.3, 0, 1)) : 0;
      u.vibA = lag(u.vibA, vt, vt > u.vibA ? 420 : 200, dt); if (u.vib && u.vibFound && u.vibA < 0.6) { u.vib = 0; u.vibFound = 0; PL.log('sys', 'Bearing 5 runs smoothly again. The load can go back up.'); }
      const oilV = u.n > 500 ? clamp((1.0 - g('PI-307')) * 8, 0, 5) : 0;
      st('XI-306', lag(g('XI-306'), 0.3 + 2.3 * Math.min(1, n) + u.res + u.vibA + oilV + (p > 180 && u.n > 1000 ? (p - 180) * 0.02 : 0), 2, dt));
      // ---- generator cooling: hydrogen, cooled by the closed cooling water
      if (u.h2v) S.vlv['TV-311'].pos = Math.max(12, S.vlv['TV-311'].pos - dt * 0.3);
      const cw = S.u.pwr ? S.u.pwr.ccwF ?? 1 : 1, heat = u.n > 600 ? 0.15 + 0.85 * Math.pow(u.brk ? u.mw / MW0 : 0, 2) : 0.01;
      const cool = clamp(cw, 0, 1.2) * pos(S, 'TV-311') * 2 + 0.06;
      st('TI-311', clamp(g('TI-311') + (heat * 10 - cool * (g('TI-311') - g('TI-710'))) / 90 * dt, 10, 140));
      st('PI-312', 5.2 * (273 + g('TI-311')) / 313);
      // ---- who moves the governor valves: pressure control on the grid, speed control before that, nobody after a trip
      if (u.brk && !u.wasBrk) { u.noV = 0; u.rev = 0; }
      const k = gov.pos > 0.4 && w > 5 ? w / gov.pos : 0; if (k) u.kv = lag(u.kv, k, 10, dt); else u.kv = lag(u.kv, 73 * g('PI-201') / 70, 30, dt);
      if (u.trip) {
        PL.hold('SIC-302', 'the turbine is tripped. Reset the trip on the turbine first', true); sic.op = 0; gov.cmd = 0; stop.cmd = 0; if (pic && !gov.stuck) { pic.op = 0; pic.e1 = null; }
      } else if (u.brk) {
        PL.hold('SIC-302', 'the generator is on the grid. The pressure controller PIC-201 moves the governor valves now', true, false, true); sic.op = gov.pos;
        gov.cmd = pic ? pic.op : gov.cmd;
      } else {
        if (sic.lock) { PL.hold('SIC-302', null); sic.mode = 'AUTO'; sic.sp = Math.max(3, Math.round(u.n / 10) * 10); if (u.wasBrk) sic.sp = 1800; }
        // acceleration limiter: the valve may open no further than the roll-up rate allows
        const tr = 180 * (0.003 + 0.017 * n * n * (0.85 + p / 330)), need = (tr + u.rate / 60) / 180 * (1 + n) / 2 / (1.02 * Math.max(0.5, fv) * fh) * W0;
        sic.ohi = clamp(need / Math.max(1, u.kv), 0.2, 60); sic.op = Math.min(sic.op, sic.ohi);
        gov.cmd = sic.op; if (pic) { pic.op = gov.pos; pic.e1 = null; }
      }
      u.wasBrk = u.brk; PL.needs('JIC-301', u.brk, 'the generator is not on the grid. The setpoint waits for the breaker');
      // ---- load rejection: the breaker opens at full load and the governor valves slam shut on oil pressure
      if (u.reject) { u.reject = 0; if (u.brk) {
        const big = u.mw > 0.4 * MW0; u.brk = false; PL.raise('TG.BRK', 'Generator breaker open: the grid rejected the load', 1, { unit: 'tg' }); PL.log('sys', `The grid rejected ${u.mw.toFixed(0)} MW. Governor valves close in a quarter of a second.`);
        if (!gov.stuck) gov.pos = Math.min(gov.pos, 1.8); sic.op = 1.8; if (big) NUC.turbineTrip('load rejection'); } }
      if (S.t < 1) u.mwP = null;
      // reverse power: the generator would run as a motor
      if (u.brk) { u.rev = u.mw < -8 ? u.rev + dt : 0; if (u.rev > 15) { u.rev = 0; u.brk = false; PL.raise('TG.BRK', 'Generator breaker open: reverse power, no steam to the turbine', 2, { unit: 'tg' }); PL.log('sys', 'Reverse power relay opened the generator breaker. The turbine stays at speed on SIC-302.'); } }
      // ---- trips
      if (!u.trip) {
        const vib = g('XI-306') >= 11; u.vibT = vib ? u.vibT + dt : 0;
        if (u.n >= 1980) NUC.turbineTrip('overspeed');
        else if (g('PI-401') > 250) NUC.turbineTrip('low condenser vacuum');
        else if (g('PI-307') < 0.8) NUC.turbineTrip('low bearing oil pressure');
        else if (u.vibT >= 5) NUC.turbineTrip('high bearing vibration');
        else if (S.u.vsl.L > 61) NUC.turbineTrip('high reactor water level');
        else if (g('TI-311') > 58) NUC.turbineTrip('generator too hot');
      }
      S.tags['TI-305'].mute = u.trip;
      // ---- balance
      const E = w / 3.6 * hs(g('PI-201')), Pm = Math.max(0, (u.brk ? u.mw / 0.985 : pst * MW0) * 1000), q = Math.min(E, S.u.fw ? S.u.fw.qs || 0 : 0);
      u.Ex = Math.max(0, E - Pm - q); u.wEx = w;
      const wh = Math.min(w * 0.42, q / 2150 * 3.6);
      PL.bal('tg', 'in', 'Main steam FI-303', w * 1000, E);
      PL.bal('tg', 'out', 'Exhaust steam to the condenser', (w - wh) * 1000, u.Ex); PL.bal('tg', 'out', 'Steam taken out for the feedwater heaters', wh * 1000, q);
      PL.bal('tg', 'out', 'Electricity JI-301', 0, Math.max(0, u.mw) * 1000); PL.bal('tg', 'out', 'Bearing and generator losses', 0, u.brk ? Math.max(0, u.mw) * 1000 * (1 / 0.985 - 1) : Pm); PL.balAcc('tg', 0, E - Pm - q - u.Ex);
    },
    eqActions: {
      'TG-301': [
        { label: 'Trip the turbine', fn: S => { NUC.turbineTrip('tripped by the operator'); return 'Turbine tripped.'; } },
        { label: 'Reset the turbine trip and open the stop valves', fn: S => {
          const u = S.u.tg; if (!u.trip) return 'The turbine is not tripped. The stop valves are open.';
          if (g('PI-307') < 1.2) return `Not possible yet: bearing oil pressure is ${g('PI-307').toFixed(2)} bar and has to be above 1.2 bar. Start the standby oil pump P-307B or change the oil filter.`;
          if (g('PI-401') > 200) return `Not possible yet: condenser pressure is ${g('PI-401').toFixed(0)} mbar and has to be below 200 mbar. Build up the vacuum first.`;
          if (g('LI-202') > 40) return `Not possible yet: the reactor level is ${g('LI-202').toFixed(0)} cm. Bring it below +40 cm, or water could reach the turbine.`;
          if (g('TI-311') > 52) return `Not possible yet: the generator is at ${g('TI-311').toFixed(0)} °C. Let it cool below 52 °C.`;
          if (g('XI-306') > 10) return `Not possible yet: vibration is ${g('XI-306').toFixed(1)} mm/s. Wait until it is below 10 mm/s.`;
          u.trip = false; u.vibT = 0; S.vlv['XV-302'].cmd = 100; PL.clearAlm('TG.TRIP'); PL.log('op', 'Turbine trip reset, stop valves open.');
          return u.n > 1700 ? 'Turbine latched. SIC-302 holds the speed: set it to 1,800 rpm and close the generator breaker.' : `Turbine latched at ${u.n.toFixed(0)} rpm. Raise the setpoint of SIC-302: first 800 rpm to warm the rotor, then 1,800 rpm. Do not stop near 1,100 rpm, where the shaft shakes.`; } },
        { label: 'Roll-up rate: slow, 90 rpm a minute (only below the swing speeds)', fn: S => { S.u.tg.rate = 90; return 'Roll-up rate set to 90 rpm a minute.'; } },
        { label: 'Roll-up rate: normal, 180 rpm a minute', fn: S => { S.u.tg.rate = 180; return 'Roll-up rate set to 180 rpm a minute.'; } },
        { label: 'Roll-up rate: fast, 360 rpm a minute (warm rotor)', fn: S => { S.u.tg.rate = 360; return 'Roll-up rate set to 360 rpm a minute.'; } },
      ],
      GEN: [
        { label: 'Close the generator breaker (synchronize)', fn: S => {
          const u = S.u.tg, pic = S.ctl['PIC-201']; if (u.brk) return 'The generator is already on the grid.';
          if (S.u.pwr && !S.u.pwr.grid) return 'Not possible: the grid connection is dead. Connect the plant to the grid first.';
          if (u.trip) return 'Not possible: the turbine is tripped. Reset the trip and bring it to 1,800 rpm first.';
          if (Math.abs(u.n - 1800) > 8) return `Not possible yet: the turbine runs at ${u.n.toFixed(0)} rpm. It has to be within 8 rpm of 1,800.`;
          if (g('PI-401') > 200) return `Not possible yet: condenser pressure is ${g('PI-401').toFixed(0)} mbar and has to be below 200 mbar.`;
          if (g('PI-307') < 1.2) return `Not possible yet: bearing oil pressure is ${g('PI-307').toFixed(2)} bar and has to be above 1.2 bar.`;
          if (g('TI-311') > 52) return `Not possible yet: the generator is at ${g('TI-311').toFixed(0)} °C. Cool it below 52 °C.`;
          u.brk = true; u.rev = 0; PL.clearAlm('TG.BRK'); PL.log('op', 'Generator breaker closed: on the grid.');
          let t = 'Breaker closed: the generator is on the grid. PIC-201 now moves the governor valves and the bypass closes as the turbine takes the steam.';
          if (pic && pic.mode === 'AUTO' && pic.sp > g('PI-201') - 0.3) { pic.sp = Math.round((g('PI-201') - 0.5) * 10) / 10; t += ` Its setpoint moved to ${pic.sp.toFixed(1)} bar, just below the present pressure.`; }
          return t; } },
        { label: 'Open the generator breaker', fn: S => {
          const u = S.u.tg; if (!u.brk) return 'The breaker is open already.';
          if (u.mw > 0.15 * MW0) return `Not at ${u.mw.toFixed(0)} MW: the turbine would race. Lower the load below ${0.15 * MW0} MW first, or trip the turbine.`;
          u.brk = false; if (!S.vlv['SV-301'].stuck) S.vlv['SV-301'].pos = Math.min(S.vlv['SV-301'].pos, 1.8); S.ctl['SIC-302'].op = 1.8; PL.log('op', 'Generator breaker opened by the operator.'); return 'Breaker opened. The turbine stays at 1,800 rpm on speed control and the bypass takes the steam.'; } },
      ],
    },
    faults: [
      { id: 'tg-vib', label: 'Turbine vibration rises', apply: S => { S.u.tg.vib = 1; } },
      { id: 'tg-oil', label: 'Turbine oil filter blocks', apply: S => { S.u.tg.oilF = 1; } },
      { id: 'tg-gov', label: 'A turbine governor valve sticks', apply: S => { const v = S.vlv['SV-301']; v.stuck = true; v.pos = Math.max(0, v.pos - 7); } },
      { id: 'tg-grid', label: 'The grid rejects the load', apply: S => { S.u.tg.reject = 1; } },
      { id: 'tg-h2', label: 'Hydrogen cooler valve sticks', apply: S => { S.vlv['TV-311'].stuck = true; S.u.tg.h2v = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 4. CONDENSER =================
  const CND = {
    id: 'cnd', tab: 'Condenser', name: 'Condenser and cooling towers', short: 'CND', hue: '#4fb6a8', pad: [120, -50, 80, 90],
    blurb: 'Two thirds of the heat ends here. The steam condenses on 60,000 tubes at 33 °C, which pulls a vacuum that the turbine needs. Cooling water carries the heat to two towers 150 metres high, and part of the water leaves as the white plume everybody knows.',
    kpis: ['PI-401', 'LI-402', 'FI-403', 'TI-404', 'AI-407', 'RI-409'],
    pens: ['PI-401', 'LI-402', 'TI-404', 'TI-405', 'FI-408', 'AI-407'],
    init(S, o) {
      const { T, V, P, C, F } = mk('cnd');
      const i = start(S, o), v = i.vac, nP = v ? (i.off ? 2 : 3) : (o.cwOff ? 0 : 1), x = i.x, F0 = [0, 68000, 125000, 170000][nP], tin = v ? 10 + 9 * Math.pow(Math.max(x, i.off ? 0.06 : 0), 0.6) : 14;
      S.u.cnd = { p: v ? 50 : 1000, air: v ? 4 : 985, ok: v, leakN: 0, tin, tout: tin + 11 * x * W0 * 0 + 11 * x, wb: 10, up: v, clean: 0.88, half: false, off: 0.02, q: 0 };
      T('PI-401', { desc: 'Condenser pressure (absolute)', eu: 'mbar', hi: 1000, dec: 0, v: S.u.cnd.p, alm: { h: 110, hh: 250 } });
      T('LI-402', { desc: 'Hotwell level', eu: '%', dec: 1, v: 50, alm: { ll: 10, l: 25, h: 75 } });
      T('FI-403', { desc: 'Cooling water flow', eu: 'm³/h', hi: 220000, dec: 0, v: F0, alm: { l: 90000 } });
      T('TI-404', { desc: 'Cooling water to the condenser', eu: '°C', hi: 60, dec: 1, v: tin });
      T('TI-405', { desc: 'Cooling water from the condenser', eu: '°C', hi: 60, dec: 1, v: S.u.cnd.tout, alm: { h: 42 } });
      T('XI-406', { desc: 'Condenser tube cleanliness', eu: '%', dec: 0, v: 88, alm: { l: 65 } });
      T('AI-407', { desc: 'Condensate conductivity', eu: 'µS/cm', hi: 5, dec: 2, v: 0.07, alm: { h: 0.3, hh: 1 } });
      T('FI-408', { desc: 'Off-gas flow (air drawn out of the condenser)', eu: 'm³/h', hi: 400, dec: 0, v: v ? 40 : 0, alm: { h: 120 } });
      T('RI-409', { desc: 'Off-gas radiation after the filters (100 = limit)', eu: '%', hi: 200, dec: 1, v: 2 * i.x, alm: { h: 30, hh: 100 } });
      T('LI-411', { desc: 'Cooling tower basin level', eu: '%', dec: 1, v: 70, alm: { l: 40, ll: 20 } });
      V('LV-402', { desc: 'Condensate make-up valve', pos: 100 / 3, stroke: 15 });
      V('FV-408', { desc: 'Steam to the air ejectors', pos: v ? 60 : 0, stroke: 10 });
      V('LV-411', { desc: 'Tower make-up valve from the river', pos: 45 * x, stroke: 30 });
      const cwp = id => () => pwrFor(S, 'norm') || (g('LI-411') < 15 ? 'The tower basin is too low: below 15 % the pump would draw air.' : null);
      P('P-403A', { desc: 'Cooling water pump A', rated: 520, run: nP > 0, permit: cwp('P-403A') });
      P('P-403B', { desc: 'Cooling water pump B', rated: 520, run: nP > 1, permit: cwp('P-403B') });
      P('P-403C', { desc: 'Cooling water pump C', rated: 520, run: nP > 2, permit: cwp('P-403C') });
      P('P-408', { desc: 'Vacuum pump (start-up and standby)', rated: 90, run: false, permit: () => pwrFor(S, 'norm') });
      C('LIC-402', { desc: 'Hotwell level', pv: 'LI-402', out: 'LV-402', sp: 50, kp: 12, ti: 900, op: 100 / 3 });
      C('FIC-408', { desc: 'Air ejector steam', pv: 'FI-408', out: 'FV-408', sp: 40, hi: 400, kp: 0.3, ti: 30, op: v ? 60 : 0, mode: 'MAN' });
      C('LIC-411', { desc: 'Tower basin level', pv: 'LI-411', out: 'LV-411', sp: 70, kp: 20, ti: 4000, op: 45 * x });
      F('cnd-leak', { at: 'COND', label: 'Find the air leak with helium', dur: 420, act: S => { const u = S.u.cnd, was = u.airLeak; u.airLeak = 0; return was ? 'Helium test found the leak at the seal of a low-pressure turbine. It is sealed. The vacuum recovers in about ten minutes.' : 'Helium test: no leak found.'; } });
      F('cnd-tube', { at: 'COND', label: 'Isolate the leaking condenser half', dur: 480, act: S => { const u = S.u.cnd, was = u.tube; u.tube = 0; u.half = false; return was ? 'Leaking tube found and plugged. Both condenser halves are back in service and the conductivity is falling.' : 'No tube leak found. Both condenser halves are back in service.'; } });
      F('cnd-clean', { at: 'COND', label: 'Run the sponge balls through the tubes', dur: 600, act: S => { S.u.cnd.clean = 0.97; return 'Sponge balls went through all tubes. Cleanliness is back at 97 %.'; } });
      F('cnd-pump', { at: 'CWP', label: 'Repair the cooling water pump', dur: 480, act: S => { const b = ['P-403A', 'P-403B', 'P-403C'].filter(i => S.pmp[i].fault || S.pmp[i].trip); b.forEach(i => { S.pmp[i].fault = false; PL.resetPump(i); }); return b.length ? `${b.join(' and ')}: bearing grease renewed, ready to start.` : 'Cooling water pumps are in order.'; } });
      reg(S, CND);
    },
    step(S, dt) {
      const u = S.u.cnd, t = S.u.tg, v = S.u.vsl, f = S.u.fw, norm = S.u.pwr.norm, x = Math.max(0, v.wTurb || 0) / W0;
      // ---- cooling water and towers
      ['P-403A', 'P-403B', 'P-403C'].forEach(id => { if (S.pmp[id].run && g('LI-411') < 8) PL.tripPump(id, 'tower basin empty'); });
      const n = nrun(S, 'P-403A', 'P-403B', 'P-403C'); st('FI-403', lag(g('FI-403'), [0, 68000, 125000, 170000][n], n ? 6 : 10, dt));
      const F = Math.max(0, g('FI-403')), W = F / 3.6 * 4.19;  // kW per degree
      ['P-403A', 'P-403B', 'P-403C'].forEach(id => { S.pmp[id].load = [0, 1.15, 1.05, 1][n]; });
      u.wb = lag(u.wb, u.hot ? 26 : 10, 900, dt);
      const Qcw = W * (u.tout - u.tin);
      u.tin = lag(u.tin, u.wb + 9 * Math.pow(clamp(Qcw / 2.17e6, 0, 1.5), 0.6), 240, dt); st('TI-404', u.tin);
      // ---- heat into the condenser: turbine exhaust and bypass steam
      const hc = hw(g('TI-502') || 33), wb = Math.max(0, v.wByp || 0), wt = Math.max(0, v.wTurb || 0), hb = hs(g('PI-201'));
      const Qin = Math.max(0, (t.Ex || 0) - wt / 3.6 * hc) + wb / 3.6 * (hb - hc);
      const Mcp = 9e5 * 4.19 / 1000 * 1000 / 1000 * 1000; // tube and water-box water, kJ/K
      const half = (PL.jobOf('cnd-tube') || u.half) && u.tube ? 0.17 : 1;
      u.tout = clamp(u.tout + (Qin - Qcw) / Mcp * dt, 5, 140); if (F < 3000 && Qin < 1000) u.tout = lag(u.tout, 25, 20000, dt); st('TI-405', u.tout);
      const blank = 1 / (1 + 0.02 * Math.max(0, u.air - 4)), UA = 3.85e5 * (u.clean / 0.88) * Math.sqrt(Math.max(F, 2000) / 170000) * blank * half, ex = Math.exp(-Math.min(20, UA / Math.max(W, 2000)));
      const Ts = clamp(u.tout + Math.max(0, u.tout - u.tin) * ex / Math.max(0.02, 1 - ex), 15, 160); u.ts = Ts;
      // ---- air: what leaks in against what the ejectors and the vacuum pump take out
      const steamOk = g('PI-201') > 10 && !v.iso, seal = steamOk || norm, base = 40;
      if (u.airLeak) u.leakN = Math.min(1700, u.leakN + 1.6 * dt); else u.leakN = lag(u.leakN, 0, 20, dt);
      const leak = (base + u.leakN + (seal ? 0 : 3000)) * clamp((1013 - u.p) / 963, 0, 1), ej = steamOk ? Math.min(pos(S, 'FV-408') * 16.67 * u.air, 420 * pos(S, 'FV-408')) : 0, vp = S.pmp['P-408'].run ? 12 * u.air * clamp(u.air / 5, 0, 1) : 0;
      u.air = clamp(u.air + (leak - ej - vp) / 3600 / 1.5 * dt, 0, 1013); S.pmp['P-408'].load = clamp(0.5 + u.p / 600, 0, 1.2);
      st('FI-408', lag(g('FI-408'), Math.min(400, ej + Math.min(vp, 250)), 5, dt));
      if (!steamOk && S.vlv['FV-408'].pos > 1) PL.hold('FIC-408', 'the air ejectors have no steam. They need reactor steam above 10 bar and open steam lines'); else PL.hold('FIC-408', null);
      u.p = lag(u.p, clamp(X.psat(Ts) * 1000 + u.air, 15, 1020), 5, dt); st('PI-401', u.p);
      u.ok = u.ok ? u.p < 250 : u.p < 200; if (u.p < 110) u.up = true;
      S.tags['PI-401'].mute = !u.up; S.tags['FI-403'].mute = t.trip && u.p > 500 && !u.up; S.tags['FI-408'].mute = !u.up || S.pmp['P-408'].run && !u.airLeak;
      // ---- tubes: slow fouling, and a leak that lets river water into the condensate
      u.clean = Math.max(0.5, u.clean - 0.004 / 3600 * dt * (n / 3)); st('XI-406', u.clean * 100);
      st('AI-407', lag(g('AI-407'), 0.07 + (u.tube && F > 3000 ? 1.35 * (half < 1 ? 0.25 : 1) : 0), 900, dt));
      // ---- off-gas radiation: fission gas from the fuel, held up for some minutes in the filters
      const fl = Math.max(0, +v.fuelLeak || 0), n0 = clamp(g('NI-101') / 100, 0, 1.2); u.rad = lag(u.rad ?? 2, 2 * n0 + 42 * Math.min(3, fl) * n0 * n0, 420, dt); st('RI-409', u.rad * (steamOk || vp ? 1 : 0.2));
      // ---- hotwell: steam in, condensate out, make-up from the storage tank, 100 t/h of drains back to it
      const tank = S.tags['LI-605'] ? g('LI-605') : 88, mk = tank > 2 && g('PI-401') < 1100 ? 300 * pos(S, 'LV-402') : 0, out = f.cond || 0, L = g('LI-402');
      const dr = L > 2 && (norm || L > 75) ? 100 * clamp(L / 20, 0, 1) + clamp((L - 75) / 10, 0, 1) * 600 : 0, net = wt + wb + mk + (u.tube ? 2 : 0) - out - dr;
      st('LI-402', clamp(L + net / 3600 / 4 * dt, 0, 100)); u.mk = mk; u.dr = dr;
      if (S.tags['LI-605']) st('LI-605', clamp(g('LI-605') - (mk - dr) / 3600 / 25 * dt, 0, 100));
      // ---- tower basin: evaporation, blowdown and make-up from the river
      const ev = 0.8 * Qcw / 2430 * 3.6, bd = F > 5000 && g('LI-411') > 30 ? 900 * clamp(F / 170000, 0, 1) : 0, mu = norm ? 7760 * pos(S, 'LV-411') : 0;
      st('LI-411', clamp(g('LI-411') + (mu - Math.max(0, ev) - bd) / 3600 / 400 * 1 * dt, 0, 100)); u.ev = ev; u.mu = mu;
      // ---- balance
      const kg = 1000, hm = hw(20);
      PL.bal('cnd', 'in', 'Turbine exhaust and heater drains', wt * kg, t.Ex || 0); PL.bal('cnd', 'in', 'Bypass steam FI-208', wb * kg, wb / 3.6 * hb); PL.bal('cnd', 'in', 'Make-up from the storage tank', mk * kg, mk / 3.6 * hm);
      PL.bal('cnd', 'out', 'Condensate to the feedwater system', out * kg, out / 3.6 * hc); PL.bal('cnd', 'out', 'Drains back to the storage tank', dr * kg, dr / 3.6 * hc); PL.bal('cnd', 'out', 'Heat to the cooling water', 0, Qcw);
      PL.balAcc('cnd', net * kg, Qin - Qcw + (net - mk + (mk - 0)) / 3.6 * hc - mk / 3.6 * (hc - hm));
    },
    faults: [
      { id: 'cnd-cw', label: 'Cooling water pump A trips', apply: S => { S.pmp['P-403A'].fault = true; PL.tripPump('P-403A', 'bearing temperature'); } },
      { id: 'cnd-air', label: 'Air leaks into the condenser', apply: S => { S.u.cnd.airLeak = 1; } },
      { id: 'cnd-tube', label: 'A condenser tube leaks', apply: S => { S.u.cnd.tube = 1; } },
      { id: 'cnd-hot', label: 'A hot, humid day', apply: S => { S.u.cnd.hot = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 5. FEEDWATER =================
  const FW = {
    id: 'fw', tab: 'Feedwater', name: 'Condensate and feedwater', short: 'FW', hue: '#4c86ff', pad: [40, -50, 80, 44],
    blurb: 'Every second 1.8 tonnes of water go back to the reactor. Condensate pumps, filters that keep it cleaner than drinking water, six heaters that warm it to 215 °C with steam from the turbine, and two feed pumps with their own steam turbines. Cold feedwater makes the reactor go faster.',
    kpis: ['FI-502', 'PI-503', 'TI-504', 'PI-511', 'SI-505', 'PDI-509'],
    pens: ['FI-205', 'FI-502', 'TI-504', 'PI-503', 'SI-505', 'SI-506'],
    init(S, o) {
      const { T, V, P, C, F } = mk('fw');
      const i = start(S, o), x = i.off ? 0 : i.x, su = i.feed && !i.sync || i.sync, W = W0 * x, tf = i.off ? (o.scrammed ? 110 : 45) : tfw(x), n = x > 0.62 ? 2 : x > 0 ? 1 + (x > 0.45 ? 1 : 0) : 0;
      const sq = n ? Math.sqrt((70 - 37 + 9 * x * x + 75 * 0 + (21 + 12 * n * n / 4) * Math.pow(Math.max(0.35, 2 * x / n), 2)) / 75 + 0.0) : 0, op0 = n ? clamp((sq * 5000 - 2400) / 33.78, 0, 100) : 15;
      S.u.fw = { w: W, t: tf, ok: true, cond: W, qs: 0, clog: 1, htr: 0, htrOff: false, sA: n > 0 ? 2400 + 33.78 * op0 : 0, sB: n > 1 ? 2400 + 33.78 * op0 : 0, two: n > 1, wt: W, ws: 0, suc: 0, over: 0 };
      T('PI-501', { desc: 'Condensate pump pressure', eu: 'bar', hi: 60, dec: 1, v: 38 });
      T('TI-502', { desc: 'Condensate temperature', eu: '°C', hi: 100, dec: 1, v: 33 });
      T('FI-502', { desc: 'Condensate flow', eu: 't/h', hi: 8000, dec: 0, v: W });
      T('PI-503', { desc: 'Feed pump suction pressure', eu: 'bar', hi: 60, dec: 1, v: 28, alm: { l: 18, ll: 13 } });
      T('TI-504', { desc: 'Feedwater temperature to the reactor', eu: '°C', hi: 250, dec: 0, v: tf, alm: { l: 185 } });
      T('SI-505', { desc: 'Feed pump A speed', eu: 'rpm', hi: 6000, dec: 0, v: S.u.fw.sA, alm: { h: 5700 } });
      T('SI-506', { desc: 'Feed pump B speed', eu: 'rpm', hi: 6000, dec: 0, v: S.u.fw.sB, alm: { h: 5700 } });
      T('LI-508', { desc: 'High-pressure heater level', eu: '%', dec: 1, v: 50, alm: { h: 70, hh: 90 } });
      T('PDI-509', { desc: 'Pressure drop over the condensate filters', eu: 'bar', hi: 8, dec: 2, v: 2.2, alm: { h: 4 } });
      T('PI-511', { desc: 'Feed pump discharge pressure', eu: 'bar', hi: 120, dec: 1, v: 82 });
      V('SV-505', { desc: 'Feed pump turbine speed demand', pos: op0, stroke: 6 });
      V('LV-508', { desc: 'High-pressure heater drain valve', pos: 50, stroke: 10 });
      V('LV-512', { desc: 'Start-up feedwater valve', pos: su ? 12 : 0, stroke: 15 });
      const cp = () => pwrFor(S, 'norm') || (g('LI-402') < 15 ? `The hotwell is at ${g('LI-402').toFixed(0)} %. It has to be above 15 % before a condensate pump starts.` : null);
      const suct = m => g('PI-503') < m ? `Suction pressure is ${g('PI-503').toFixed(0)} bar and has to be above ${m} bar. Start a condensate pump first.` : g('LI-202') > 40 ? `The reactor level is ${g('LI-202').toFixed(0)} cm. Feed pumps may start below +40 cm.` : null;
      const fp = () => S.u.vsl.iso || g('PI-201') < 12 ? 'No steam for the pump turbine: it needs open steam lines and more than 12 bar in the reactor.' : suct(18);
      P('P-501A', { desc: 'Condensate pump A', rated: 300, run: true, partner: 'P-501C', permit: cp });
      P('P-501B', { desc: 'Condensate pump B', rated: 300, run: !i.off, partner: 'P-501C', permit: cp });
      P('P-501C', { desc: 'Condensate pump C (standby)', rated: 300, run: false, auto: true, permit: cp });
      P('P-505A', { drv: 'Steam turbine', meter: 'SI-505', desc: 'Steam-driven feed pump A', rated: 0, run: n > 0, permit: fp });
      P('P-505B', { drv: 'Steam turbine', meter: 'SI-506', desc: 'Steam-driven feed pump B', rated: 0, run: n > 1, permit: fp });
      P('P-506', { desc: 'Motor-driven start-up feed pump', rated: 420, run: su, permit: () => pwrFor(S, 'norm') || suct(15) });
      C('FIC-505', { desc: 'Feedwater flow', pv: 'FI-205', out: 'SV-505', sp: W, hi: 8000, kp: 0.45, ti: 7, op: op0, mode: n ? 'CAS' : 'MAN', from: 'LIC-202', cas: () => S.u.vsl.dem });
      C('LIC-508', { desc: 'High-pressure heater level', pv: 'LI-508', out: 'LV-508', sp: 50, kp: 1.2, ti: 40, dir: -1, op: 50 });
      C('LIC-512', { desc: 'Reactor level with the start-up valve (low power)', pv: 'LI-202', out: 'LV-512', sp: 0, lo: -450, hi: 200, kp: 4, ti: 180, op: su ? 12 : 0, mode: su ? 'AUTO' : 'MAN' });
      F('fw-filter', { at: 'DEM', label: 'Change over the condensate filters', dur: 360, act: S => { const u = S.u.fw, was = u.clog; u.dem = 0; u.clog = 1; return was > 1.5 ? 'Fresh filters are in service. The old ones were full of rust. Pressure drop is back to normal.' : 'Fresh filters are in service.'; } });
      F('fw-pump', { at: 'FWP', label: 'Repair the feed pump oil line', dur: 480, act: S => { const b = ['P-505A', 'P-505B', 'P-506'].filter(i => S.pmp[i].fault || S.pmp[i].trip); b.forEach(i => { S.pmp[i].fault = false; PL.resetPump(i); }); return b.length ? `${b.join(' and ')}: oil line repaired, trip reset, ready to start.` : 'Feed pumps checked, all in order.'; } });
      F('fw-heater', { at: 'HTR', label: 'Put the high-pressure heater back in service', dur: 360, act: S => { const u = S.u.fw, was = u.htr || u.htrOff; u.htr = 0; u.htrOff = false; PL.clearAlm('FW.HTR'); return was ? 'Leaking heater tube plugged and the heater is back in service. The feedwater warms up over several minutes, so the reactor power will come down a little.' : 'Heaters are in service.'; } });
      F('fw-card', { at: 'FWP', label: 'Replace the feedwater controller card', dur: 300, act: S => { const u = S.u.fw, was = u.over; u.over = 0; return was ? 'New controller card fitted. FIC-505 can go back to cascade.' : 'Feedwater controller tested, no fault found.'; } });
      reg(S, FW);
    },
    step(S, dt) {
      const u = S.u.fw, v = S.u.vsl, t = S.u.tg, norm = S.u.pwr.norm, pr = g('PI-201'), L = S.u.vsl.L, fic = S.ctl['FIC-505'], A = S.pmp['P-505A'], B = S.pmp['P-505B'], M = S.pmp['P-506'];
      const cps = ['P-501A', 'P-501B', 'P-501C'], nc = nrun(S, ...cps), hot = g('LI-402');
      // ---- condensate pumps and filters
      if (u.dem) u.clog = Math.min(9, u.clog + dt * (u.clog < 2 ? 0.006 : 0.009)); else u.clog = Math.min(3, u.clog + dt * 2e-6);
      const Q = u.cond / W0, qp = nc ? u.cond / nc / 3215 : 0, disc = nc ? Math.max(4, 46 - 8 * qp * qp) * clamp(hot / 6, 0, 1) : 0;
      st('PI-501', lag(g('PI-501'), disc, 2, dt)); st('PDI-509', lag(g('PDI-509'), 2.2 * Q * Q * u.clog, 3, dt));
      u.suc = lag(u.suc || disc, Math.max(0, disc - (2.2 * u.clog + 7.8) * Q * Q), 2, dt); st('PI-503', u.suc);
      cps.forEach(id => { const p = S.pmp[id]; p.load = 0.35 + 0.65 * qp; });
      u.lowH = hot < 5 && nc ? (u.lowH || 0) + dt : 0; if (u.lowH > 5) { u.lowH = 0; cps.forEach(id => { if (S.pmp[id].run) { S.pmp[id].run = false; } }); PL.raise('FW.HOTW', 'Condensate pumps stopped: hotwell empty', 1, { unit: 'fw', trip: true }); }
      if (hot > 20) PL.clearAlm('FW.HOTW');
      const C = S.pmp['P-501C']; if (norm && C.auto && !C.run && !C.trip && nc && u.suc < 20 && hot > 15) { C.run = true; PL.log('sys', 'Feed pump suction pressure low: standby condensate pump P-501C started by itself.'); }
      // ---- feed pump trips
      const nt = (A.run ? 1 : 0) + (B.run ? 1 : 0), all = why => ['P-505A', 'P-505B', 'P-506'].forEach(id => { if (S.pmp[id].run) PL.tripPump(id, why); });
      u.lowS = u.suc < 13 && (nt || M.run) ? (u.lowS || 0) + dt : 0;
      if (L > 60 && (nt || M.run)) all('high reactor level'); else if (u.lowS > 3) all('low suction pressure');
      const drive = pr > 9 && !v.iso; u.noSt = !drive && nt ? (u.noSt || 0) + dt : 0; if (u.noSt > 6) ['P-505A', 'P-505B'].forEach(id => { if (S.pmp[id].run) PL.tripPump(id, 'no drive steam'); });
      // one pump lost at high power: automatic run-back of the reactor to 65 %
      if (u.two && nt === 1 && g('NI-101') > 66 && !S.u.rx.scram && !u.noRb) {
        NUC.runback(65);
        PL.log('sys', 'One feed pump lost: automatic run-back of the reactor to 65 %.'); PL.raise('FW.RB', 'Reactor run-back to 65 %: one feed pump lost', 2, { unit: 'fw' }); }
      u.two = nt === 2; if (nt === 2 || g('NI-101') < 66 && S.alarms['FW.RB'] && S.t - S.alarms['FW.RB'].t > 120) PL.clearAlm('FW.RB');
      // ---- flow controller: held while no steam-driven pump runs, failure drives it open unless it is in manual
      if (!nt) { PL.hold('FIC-505', 'no steam-driven feed pump is running', true); fic.op = 20; u.wasOff = true; }
      else if (fic.lock) { PL.hold('FIC-505', null); fic.mode = v.hand ? 'AUTO' : 'CAS'; if (v.hand) fic.sp = v.hand; fic.op = 20; } // level control out for repair: back to its fixed flow
      if (u.over && fic.mode !== 'MAN') { fic.op = Math.min(100, fic.op + 0.8 * dt); fic.kp = 0; fic.ti = 1e9; u.failK = 1; } else if (u.failK) { fic.kp = fic.kp0; fic.ti = fic.ti0; fic.e1 = null; u.failK = 0; }
      PL.hold('LIC-512', M.run ? null : 'the start-up pump P-506 is not running', false, false, !M.trip);
      // ---- steam-driven pumps: speed follows SV-505, flow from the pump curve against reactor pressure
      const dem = 2400 + 33.78 * S.vlv['SV-505'].pos, sp = (r, s) => r && drive ? lag(s, dem, s < 2800 ? 12 : 2.5, dt) : lag(s, 0, 25, dt);
      u.sA = sp(A.run, u.sA); u.sB = sp(B.run, u.sB); st('SI-505', u.sA); st('SI-506', u.sB);
      const cap = clamp((u.suc - 9) / 6, 0, 1), one = (r, s, n) => { if (!r) return 0; const z = s / 5000, a = u.suc + 75 * z * z - pr; if (a <= 0) return 0; const k = 21 + 3 * n * n; const y = Math.sqrt(a / k); return Math.min(1.42, y < 0.5 ? y * y / 0.5 : y) * cap; };
      const qa = one(A.run, u.sA, nt), qb = one(B.run, u.sB, nt);
      u.wt = lag(u.wt, Math.min(8000, (qa + qb) * 3215) * clamp(S.vlv['SV-505'].pos / 12, 0, 1), 2, dt); if (!nt && u.wt < 5) u.wt = 0;
      // ---- motor-driven start-up pump through LV-512
      const pm = u.suc + 82; u.ws = lag(u.ws, M.run ? Math.min(950, 900 * pos(S, 'LV-512') * Math.sqrt(Math.max(0, pm - pr) / 35)) * cap : 0, 2, dt); if (!M.run && u.ws < 1) u.ws = 0;
      u.w = u.wt + u.ws; u.cond = u.w; st('FI-502', u.w + (nc && u.w < 300 ? 0 : 0));
      A.load = qa; B.load = qb; M.load = 0.4 + 0.6 * u.ws / 900;
      st('PI-511', lag(g('PI-511'), nt || M.run ? Math.max(M.run ? Math.min(pm, pr + 12) : 0, nt ? Math.max(pr + 12 * Math.pow(u.w / W0, 2), u.suc + 75 * Math.pow(Math.max(u.sA, u.sB) / 5000, 2) * (u.w < 200 ? 1 : 0)) : 0) : u.suc, 2, dt));
      // ---- heaters: steam from the turbine warms the water, so a trip or a lost heater makes the feedwater cold
      const xt = Math.max(0, v.wTurb || 0) / W0; u.hf = lag(u.hf ?? 1, u.htrOff ? 0.78 : 1, 20, dt);
      st('TI-502', lag(g('TI-502'), clamp(X.tsat(Math.max(0.012, S.u.cnd.p / 1000)) + 0.3, 15, 60), 60, dt)); const tc = g('TI-502');
      const tt = Math.max(tc, tfw(xt, u.hf)); u.t = lag(u.t, tt, 430 * 3600 / Math.max(2200, u.w) , dt); st('TI-504', u.t);
      u.qs = u.w / 3.6 * Math.max(0, hw(tt) - hw(tc)); S.tags['TI-504'].mute = !t.brk || t.mw < 600;
      if (u.htr && !u.htrOff && g('LI-508') > 90) { u.htrOff = true; PL.raise('FW.HTR', 'High-pressure heater tripped: high level', 1, { unit: 'fw', trip: true }); PL.log('sys', 'High-pressure heater isolated on high level. The feedwater gets colder and the reactor power will rise: lower it in time.'); }
      const di = u.htrOff ? 0 : xt * Math.min(1, u.w / W0 + 0.15) + (u.htr && u.w > 200 ? 2.3 : 0), dout = 2 * pos(S, 'LV-508') * Math.sqrt(clamp(g('LI-508') / 50, 0, 1.6));
      st('LI-508', clamp(g('LI-508') + (di - dout) * 0.55 * dt, 0, 100));
      if (u.htrOff && !u.htr) u.htrOff = false;
      u.ok = u.w > 100;
      // ---- balance
      const Ec = u.w / 3.6 * hw(tc), Ef = u.w / 3.6 * hw(u.t), Pp = u.w / 3.6 * 0.1 * 45 / 0.8;
      PL.bal('fw', 'in', 'Condensate FI-502', u.cond * 1000, Ec); PL.bal('fw', 'in', 'Steam to the heaters', 0, u.qs); PL.bal('fw', 'in', 'Pump work', 0, Pp);
      PL.bal('fw', 'out', 'Feedwater to the reactor FI-205', u.w * 1000, Ef); PL.bal('fw', 'out', 'Pump and pipe losses', 0, Pp); PL.balAcc('fw', (u.cond - u.w) * 1000, Ec + u.qs - Ef);
    },
    faults: [
      { id: 'fw-pumpa', label: 'Feed pump A trips', apply: S => { S.pmp['P-505A'].fault = true; PL.tripPump('P-505A', 'low oil pressure'); } },
      { id: 'fw-heater', label: 'A high-pressure heater is lost', apply: S => { S.u.fw.htr = 1; } },
      { id: 'fw-filter', label: 'The condensate filters block', apply: S => { S.u.fw.dem = 1; } },
      { id: 'fw-over', label: 'The feedwater controller fails high', apply: S => { S.u.fw.over = 1; } },
    ],
    g: [], m: [],
  };

  // ================= 7. POWER SUPPLY AND SERVICE WATER =================
  const PWR = {
    id: 'pwr', tab: 'Power', name: 'Power supply and service water', short: 'PWR', hue: '#e8c547', pad: [120, 50, 80, 60],
    blurb: 'A power plant that cannot do without power. Normally the grid or its own generator feeds the pumps. If both are gone, two diesels start within ten seconds and carry what the reactor needs to stay cool. If those fail too, the batteries keep the instruments alive for a few hours.',
    kpis: ['XI-702', 'JI-701', 'XI-703', 'XI-704', 'TI-710', 'TI-711'],
    pens: ['XI-702', 'JI-701', 'JI-705', 'JI-706', 'TI-710', 'XI-708'],
    init(S, o) {
      const { T, V, P, C, F } = mk('pwr');
      const i = start(S, o);
      S.u.pwr = { grid: true, busA: true, busB: true, norm: true, dc: true, line: true, dA: 0, dB: 0, tA: 999, tB: 999, tOn: 999, ccwF: 1, swF: 1, river: 16, was: {}, loopT: 0 };
      T('JI-701', { desc: 'Power the plant uses itself', eu: 'MW', hi: 100, dec: 1, v: i.off ? 25 : 45 });
      T('XI-702', { desc: 'Grid voltage', eu: 'kV', hi: 400, dec: 0, v: 345, alm: { l: 330, ll: 300 } });
      T('XI-703', { desc: 'Safety bus A voltage', eu: '%', hi: 120, dec: 0, v: 100, alm: { l: 90, ll: 70 } });
      T('XI-704', { desc: 'Safety bus B voltage', eu: '%', hi: 120, dec: 0, v: 100, alm: { l: 90, ll: 70 } });
      T('JI-705', { desc: 'Diesel generator A output', eu: 'MW', hi: 8, dec: 2, v: 0 });
      T('JI-706', { desc: 'Diesel generator B output', eu: 'MW', hi: 8, dec: 2, v: 0 });
      T('LI-707', { desc: 'Diesel fuel tank level', eu: '%', dec: 1, v: 96, alm: { l: 40 } });
      T('XI-708', { desc: 'Battery charge', eu: '%', dec: 1, v: 100, alm: { l: 60, ll: 25 } });
      T('FI-709', { desc: 'Service water flow', eu: 'm³/h', hi: 8000, dec: 0, v: 5200, alm: { l: 2500 } });
      T('TI-710', { desc: 'Closed cooling water temperature', eu: '°C', hi: 80, dec: 1, v: 30, alm: { h: 38, hh: 48 } });
      T('TI-711', { desc: 'Spent fuel pool temperature', eu: '°C', hi: 100, dec: 1, v: 34, alm: { h: 50, hh: 65 } });
      T('LI-712', { desc: 'Water above the spent fuel', eu: 'm', hi: 10, dec: 2, v: 7.2, alm: { l: 6.8 } });
      V('TV-710', { desc: 'Closed cooling water cooler valve', pos: 50, stroke: 20 });
      V('TV-711', { desc: 'Fuel pool cooler valve', pos: 50, stroke: 20 });
      const dg = () => g('LI-707') < 1 ? 'The diesel fuel tank is empty.' : !S.u.pwr.dc ? 'The batteries are flat, so the starting system has no power.' : null;
      P('G-705A', { drv: 'Diesel engine', desc: 'Diesel generator A', rated: 700, run: false, auto: true, kind: 'gen', permit: dg });
      P('G-705B', { drv: 'Diesel engine', desc: 'Diesel generator B', rated: 700, run: false, auto: true, kind: 'gen', permit: dg });
      P('P-709A', { desc: 'Service water pump A', rated: 110, run: true, partner: 'P-709B', permit: () => pwrFor(S, 'A') });
      P('P-709B', { desc: 'Service water pump B', rated: 110, run: false, auto: true, permit: () => pwrFor(S, 'B') });
      P('P-710A', { desc: 'Closed cooling water pump A', rated: 60, run: true, partner: 'P-710B', permit: () => pwrFor(S, 'A') });
      P('P-710B', { desc: 'Closed cooling water pump B', rated: 60, run: false, auto: true, permit: () => pwrFor(S, 'B') });
      P('P-711', { desc: 'Fuel pool cooling pump', rated: 30, run: true, permit: () => pwrFor(S, 'either') || (g('LI-712') < 5 ? 'The fuel pool level is below the suction line. Top up the pool first.' : null) });
      C('TIC-710', { desc: 'Closed cooling water temperature', pv: 'TI-710', out: 'TV-710', sp: 30, hi: 80, kp: 2, ti: 60, dir: -1, op: 50 });
      C('TIC-711', { desc: 'Fuel pool temperature', pv: 'TI-711', out: 'TV-711', sp: 34, kp: 8, ti: 1200, dir: -1, op: 50 });
      F('pwr-dga', { at: 'DG-A', label: 'Repair diesel generator A', dur: 600, act: S => mend(S, 'A') });
      F('pwr-dgb', { at: 'DG-B', label: 'Repair diesel generator B', dur: 720, act: S => mend(S, 'B') });
      F('pwr-shed', { at: 'BAT', label: 'Switch off the loads the batteries do not need', dur: 300, act: S => { S.u.pwr.shed = true; return 'Loads that the batteries do not need are off. The batteries now last twice as long.'; } });
      F('pwr-sfp', { at: 'SFP', label: 'Top up the fuel pool with clean water', dur: 420, act: S => { const l = g('LI-712'); st('LI-712', Math.max(l, 7.2)); st('TI-711', g('TI-711') - clamp((7.2 - l) * 5, 0, 15)); return 'Fuel pool topped up to 7.2 m of water above the fuel.'; } });
      F('pwr-pumps', { at: 'CCW', label: 'Repair the tripped cooling water pump', dur: 420, act: S => { const b = ['P-709A', 'P-709B', 'P-710A', 'P-710B', 'P-711'].filter(i => S.pmp[i].trip || S.pmp[i].fault); b.forEach(i => { S.pmp[i].fault = false; PL.resetPump(i); }); return b.length ? `${b.join(' and ')}: checked and reset, ready to start.` : 'Service water and closed cooling water pumps are in order.'; } });
      reg(S, PWR);
    },
    step(S, dt) {
      const u = S.u.pwr, t = S.u.tg, P = S.pmp, ft = S.u.fw;
      // ---- the grid: a lost line comes back after a while, the plant then has to be connected again by hand
      if (u.loop && u.line) { u.line = false; u.loopT = u.loopFor || 1200; }
      if (!u.line) { u.loopT -= dt; if (u.loopT <= 0) { u.line = true; u.loop = 0; PL.log('radio', 'Grid control: the line is live again at 345 kV. You can connect the plant when you are ready.', 'Grid control'); } }
      st('XI-702', lag(g('XI-702'), u.line ? 345 + 1.2 * Math.sin(S.t / 97) + 0.6 * Math.sin(S.t / 31) : 0, u.line ? 3 : 0.4, dt));
      st('XI-308', u.line ? 60 + 0.012 * Math.sin(S.t / 23) + 0.008 * Math.sin(S.t / 7.3) : 0); S.tags['XI-308'].mute = !u.line;
      if (!u.line && u.grid) {
        u.grid = false; u.norm = false; u.tOff = 0; PL.raise('PWR.LOOP', 'Grid connection lost: normal power is gone, diesels are starting', 1, { unit: 'pwr', crit: true }); PL.log('sys', 'Grid connection lost. Cooling water, condensate and feed pumps stop. Both diesels get a start signal.');
        NUC.turbineTrip('loss of the grid'); NUC.scram('loss of the grid');
        ['P-403A', 'P-403B', 'P-403C', 'P-408', 'P-501A', 'P-501B', 'P-501C', 'P-506', 'P-505A', 'P-505B'].forEach(i => { P[i].run = false; });
      }
      if (!u.norm) { u.tOff += dt; if (u.tOff > 3 && !u.isoSent) { u.isoSent = true; if (!S.u.vsl.iso) NUC.isolate('loss of power'); } ['P-403A', 'P-403B', 'P-403C', 'P-408', 'P-501A', 'P-501B', 'P-501C', 'P-506'].forEach(i => { P[i].run = false; }); } else u.isoSent = false;
      // ---- diesels: about ten seconds from the start signal to full voltage
      for (const s of ['A', 'B']) {
        const G = P['G-705' + s], bad = u['dg' + s.toLowerCase() + 'Bad'], bus = 'bus' + s, was = u[bus], fuel = g('LI-707') > 0.5, need = !u.norm;
        if (need && !G.run && G.auto && !G.trip && !G.fault && u.dc && fuel && !G.hold) { G.run = true; u['d' + s] = 0; u['au' + s] = true; }
        if (G.run) { u['d' + s] += dt; if (bad && u['d' + s] > (need ? 7 : 2)) { G.fault = true; PL.tripPump('G-705' + s, 'the engine did not fire'); } else if (!fuel) PL.tripPump('G-705' + s, 'no fuel'); } else u['d' + s] = 0;
        const up = G.run && u['d' + s] >= 9.5; u['up' + s] = up;
        u[bus] = u.norm || up;
        if (was && !u[bus]) { (s === 'A' ? ['P-709A', 'P-710A'] : ['P-709B', 'P-710B']).forEach(i => { P[i].run = false; }); u['t' + s] = 0; }
        if (!was && u[bus]) { u['t' + s] = 0; if (up && need) PL.log('sys', `Diesel ${s} carries safety bus ${s}. The pumps come back one after the other.`); }
        if (u[bus]) u['t' + s] += dt;
        if (u.norm && G.run && u['au' + s]) { u['cd' + s] = (u['cd' + s] || 0) + dt; if (u['cd' + s] > 300) { G.run = false; u['cd' + s] = 0; u['au' + s] = false; PL.log('sys', `Diesel ${s} has cooled down and stopped. It is ready for the next start.`); } } else u['cd' + s] = 0;
      }
      if (!u.busA && !u.busB && P['P-711'].run) { P['P-711'].run = false; u.was711 = true; }
      if ((u.busA && u.tA > 15 || u.busB && u.tB > 15) && u.was711 && !P['P-711'].trip) { P['P-711'].run = true; u.was711 = false; }
      // load steps: service water after 5 s, closed cooling water after 10 s, on whichever bus has power
      for (const [id, d] of [['P-709', 5], ['P-710', 10]]) { const a = P[id + 'A'], b = P[id + 'B']; if (!a.run && !b.run) { if (u.busA && u.tA > d && u.tA < d + 20 && !a.trip) { a.run = true; } else if (u.busB && u.tB > d && u.tB < d + 60 && !b.trip && b.auto && (!u.busA || a.trip)) b.run = true; } }
      // motors that start on a diesel within four seconds of each other: too much current, the voltage sags and they drop out again
      for (const [s, L] of [['A', [['P-608A', 1.5], ['P-709A', 0.7], ['P-710A', 0.45], ['P-614', 0.3]]], ['B', [['P-608B', 1.5], ['P-709B', 0.7], ['P-710B', 0.45]]]]) {
        const w = u['st' + s] ||= {}, was = w.on || {}; w.on = {}; w.new = (w.new || []).filter(x => S.t - x.t < 4);
        for (const [i, mw] of L) { const m = P[i]; if (!m) continue; if (m.run && !was[i]) w.new.push({ i, mw, t: S.t }); w.on[i] = m.run; }
        if (!u.norm && u['up' + s] && w.new.reduce((a, x) => a + x.mw, 0) > 2.21) {
          w.new.forEach(x => { P[x.i].run = false; w.on[x.i] = false; }); PL.log('sys', `Too many motors started at once on diesel ${s}: the voltage sagged and ${w.new.map(x => x.i).join(', ')} dropped out. Start them one at a time.`); w.new = []; w.sag = S.t; u.sags = (u.sags || 0) + 1;
        }
      }
      const sag = s => S.t - (u['st' + s].sag ?? -99) < 3 ? 35 : 0;
      const pa = !u.busA ? 0 : u.norm ? 100 : 100 - 7 * Math.exp(-(u.tA % 5) / 0.8) * (u.tA < 26 ? 1 : 0), pb = !u.busB ? 0 : u.norm ? 100 : 100 - 7 * Math.exp(-(u.tB % 5) / 0.8) * (u.tB < 26 ? 1 : 0);
      st('XI-703', lag(g('XI-703'), Math.max(0, pa - sag('A')), 0.6, dt)); st('XI-704', lag(g('XI-704'), Math.max(0, pb - sag('B')), 0.6, dt));
      const on = i => (P[i] && P[i].run ? 1 : 0), lA = 0.9 + 0.7 * on('P-709A') + 0.45 * on('P-710A') + 0.12 * on('P-711') + 1.5 * on('P-608A') + 0.3 * on('P-614') + (u.tA > 20 ? 0.6 : 0), lB = 0.9 + 0.7 * on('P-709B') + 0.45 * on('P-710B') + 1.5 * on('P-608B') + (u.tB > 20 ? 0.6 : 0);
      const ja = u.upA && !u.norm ? lA : 0, jb = u.upB && !u.norm ? lB : 0; st('JI-705', lag(g('JI-705'), ja, 1, dt)); st('JI-706', lag(g('JI-706'), jb, 1, dt)); P['G-705A'].load = ja / 5; P['G-705B'].load = jb / 5;
      st('LI-707', Math.max(0, g('LI-707') - (on('G-705A') * (0.08 + ja / 16) + on('G-705B') * (0.08 + jb / 16)) * dt / 3600));
      // ---- batteries: four hours without any charger, eight when the loads are cut
      const chg = u.busA || u.busB; st('XI-708', clamp(g('XI-708') + (chg ? 100 / 28800 : -100 / 14400 * (u.shed ? 0.5 : 1)) * dt, 0, 100)); if (chg && u.norm && u.shed) u.shed = false;
      u.dc = u.dc ? g('XI-708') > 1 : g('XI-708') > 5;
      if (!u.dc) PL.raise('PWR.DC', 'Batteries are flat: instruments and controls lose power', 1, { unit: 'pwr', crit: true }); else PL.clearAlm('PWR.DC');
      if (!u.busA && !u.busB) { u.dark = (u.dark || 0) + dt; if (u.dark > 20) PL.raise('PWR.SBO', 'No alternating current: both safety buses are dead, only the batteries are left', 1, { unit: 'pwr', crit: true }); } else { u.dark = 0; PL.clearAlm('PWR.SBO'); }
      // ---- what the plant uses itself
      const ncw = nrun(S, 'P-403A', 'P-403B', 'P-403C'), ncp = nrun(S, 'P-501A', 'P-501B', 'P-501C'), rec = on('P-105A') * Math.pow(g('SI-106') / 90, 3) + on('P-105B') * Math.pow(g('SI-107') / 90, 3);
      const cons = u.norm ? { 'Cooling water pumps': 5.2 * ncw, 'Condensate and feed pumps': 2.6 * ncp + 7 * on('P-506'), 'Recirculation pumps': 4 * rec, 'Safety buses': lA + lB, 'Ventilation, lighting and small users': 10.8 } : { 'Safety buses on the diesels': ja + jb };
      const tot = Object.values(cons).reduce((a, b) => a + b, 0); st('JI-701', lag(g('JI-701'), tot, 2, dt)); u.house = tot;
      // ---- service water and closed cooling water
      const ns = nrun(S, 'P-709A', 'P-709B'), nk = nrun(S, 'P-710A', 'P-710B'); st('FI-709', lag(g('FI-709'), [0, 5200, 7600][ns], 4, dt)); u.swF = g('FI-709') / 5200; u.ccwF = lag(u.ccwF, [0, 1, 1.25][nk], 4, dt); P['P-709A'].load = P['P-709B'].load = P['P-710A'].load = P['P-710B'].load = 0.9; P['P-711'].load = 0.9;
      u.river = lag(u.river, S.u.cnd.hot ? 23 : 16, 1200, dt);
      const gh = Math.pow(clamp(t.brk ? t.mw / MW0 : 0, 0, 1.2), 2), hot = 0.35 + 0.35 * gh + 0.1 * Math.min(2, rec) + 0.1 * Math.min(1, ncp / 2), sw = Math.min(1.2, u.swF), T = g('TI-710');
      const ex = 2 * pos(S, 'TV-710') * Math.min(1, sw) * Math.min(1, u.ccwF) * (T - u.river); st('TI-710', clamp(T + (hot * 14 - ex) / 260 * dt, 10, 95));
      // too hot for the bearings: the pumps protect themselves
      u.hotT = T > 55 ? (u.hotT || 0) + dt : 0; if (u.hotT > 60) { const l = ['P-501A', 'P-501B', 'P-501C', 'P-105A', 'P-105B', 'P-506'].filter(i => P[i] && P[i].run); if (l.length) { PL.tripPump(l[0], 'hot bearings, no cooling water'); u.hotT = 40; } }
      // ---- spent fuel pool: a lot of water, so it takes hours
      const q = g('TI-711'), pc = P['P-711'].run ? 2 * pos(S, 'TV-711') * clamp(u.ccwF, 0, 1) * (q - T) / 4 : 0; st('TI-711', clamp(q + (1 - pc - Math.max(0, q - 60) * 0.022) * 7 / 3600 * dt, 10, 100));
      st('LI-712', Math.max(0, g('LI-712') - Math.pow(Math.max(0, q - 40) / 60, 3) * 0.12 / 3600 * dt));
      if (q > 99.5) PL.raise('PWR.SFP', 'The fuel pool is boiling: top it up and restore cooling', 1, { unit: 'pwr', crit: true, live: true });
      if (P['P-711'].run && g('LI-712') < 4.5) PL.tripPump('P-711', 'low suction level');
      // ---- balance (service water by mass, electricity by energy)
      const kg = g('FI-709') * 1000, Qx = ex / 14 * 30000;
      PL.bal('pwr', 'in', 'Service water from the river FI-709', kg, 0); PL.bal('pwr', 'out', 'Service water back to the river', kg, 0);
      PL.bal('pwr', 'in', 'From the generator or the grid', 0, u.norm ? tot * 1000 : 0); PL.bal('pwr', 'in', 'Diesel generators JI-705 and JI-706', 0, u.norm ? 0 : (ja + jb) * 1000);
      const o = (S.bal.pwr || {}).out; if (o) for (const n of Object.keys(o)) if (n !== 'Service water back to the river' && !(n in cons)) delete o[n];
      for (const n in cons) PL.bal('pwr', 'out', n, 0, cons[n] * 1000); PL.balAcc('pwr', 0, 0); u.qcc = Qx;
    },
    eqActions: {
      SWYD: [{ label: 'Connect the plant to the grid again', fn: S => {
        const u = S.u.pwr; if (u.norm) return 'The plant is on the grid.';
        if (!u.line) return 'Not possible: the line is still dead. Grid control is working on it, so stay on the diesels.';
        u.grid = true; u.norm = true; PL.clearAlm('PWR.LOOP'); PL.log('op', 'Plant connected to the grid again. Safety buses moved over, diesels cool down.');
        return 'Connected. The safety buses are back on the grid and the diesels stop in five minutes. Now start the big pumps one by one: cooling water first, then the vacuum pump and a condensate pump, then the start-up feed pump P-506.'; } }],
    },
    faults: [
      { id: 'pwr-loop', label: 'The grid connection is lost', apply: S => { S.u.pwr.loop = 1; } },
      { id: 'pwr-dga', label: 'Diesel A does not start', apply: S => { S.u.pwr.dgaBad = 1; } },
      { id: 'pwr-dgb', label: 'Diesel B does not start', apply: S => { S.u.pwr.dgbBad = 1; } },
      { id: 'pwr-ccw', label: 'Closed cooling water pump A trips', apply: S => { S.pmp['P-710B'].auto = false; PL.tripPump('P-710A', 'motor overload'); } },
      { id: 'pwr-sfp', label: 'Fuel pool cooling pump trips', apply: S => { PL.tripPump('P-711', 'low suction flow'); } },
    ],
    g: [], m: [],
  };

  // is there power for this pump? null = yes, otherwise the reason why it cannot start
  function pwrFor(S, need) {
    const u = S.u.pwr; if (!u) return null;
    if (need === 'norm') return u.norm ? null : 'No normal power: the plant is off the grid. This pump is too big for the diesels.';
    if (need === 'A' || need === 'B') return u['bus' + need] ? null : `Safety bus ${need} is dead. Diesel ${need} has to carry it first.`;
    if (need === 'either') return u.busA || u.busB ? null : 'Both safety buses are dead.';
    return u.norm || u.busA || u.busB || u.dc ? null : 'No power at all, not even from the batteries.';
  }
  function mend(S, s) {
    const G = S.pmp['G-705' + s], k = 'dg' + s.toLowerCase() + 'Bad', was = S.u.pwr[k] || G.trip; S.u.pwr[k] = 0; G.fault = false; PL.resetPump('G-705' + s);
    return was ? `Diesel ${s}: blocked fuel valve replaced. ${S.u.pwr.norm ? 'It is ready to start.' : G.auto ? 'It starts by itself now.' : 'Start it from the board.'}` : `Diesel ${s} checked: oil warm, starting air full, ready.`;
  }
  NUC.turbineTrip = why => {
    const S = PL.S, t = S.u.tg; if (t.trip) return; t.trip = true; t.brk = false; t.vibT = 0; t.why = why;
    S.vlv['XV-302'].cmd = 0; S.vlv['SV-301'].cmd = 0;
    PL.raise('TG.TRIP', `Turbine trip: ${why}`, 1, { unit: 'tg', trip: true }); PL.log('sys', `Turbine trip: ${why}. Stop valves shut, generator breaker open.`);
    if (g('NI-101') > 30) NUC.scram('turbine trip');
  };
  PL.UNITS.push(TG, CND, FW, PL.SAF, PWR);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
})();
