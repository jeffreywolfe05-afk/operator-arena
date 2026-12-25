/* Operator Arena · Northgate Ammonia: a 1,500 t/d hydrogen and ammonia plant.
   The chemistry is solved every step with the engine's thermodynamics (Phys): reforming and shift equilibria,
   the methanator rule, ammonia equilibrium in a three-bed converter, the loop's own pressure and inerts, and the steam system. */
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
  const g = id => PL.get(id), st = (id, v) => PL.set(id, v);
  const pos = (S, id) => S.vlv[id].pos / 100, vf = id => PL.vf(id);
  const nrun = (S, ...ids) => ids.filter(i => S.pmp[i] && S.pmp[i].run).length;
  const reg = (S, u) => u.m.forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));
  const sum = o => Object.values(o).reduce((a, v) => a + v, 0);
  const dry = o => sum(o) - (o.H2O || 0) - (o.NH3 || 0);
  const ncp = o => Object.entries(o).reduce((a, [k, v]) => a + v * (X.CP[k] || 30), 0); // kJ/h·K for kmol/h
  const nh3Psat = tC => Math.pow(10, 4.4854 - 926.132 / (tC + 273.15 - 32.98)); // bar, NIST Antoine
  // front-end trip: gas, fuel and air shut at once; process steam stays on at a fixed opening, because it sweeps and cools the tubes
  const frontTrip = (S, why) => { const u = S.u.ref; if (u.trip) return; u.trip = why; u.pg = 0; S.vlv['FV-204'].force = 0; S.vlv['FV-101'].force = 0; S.vlv['FV-207'].force = 0; S.ctl['XIC-106'].mode = 'MAN'; S.ctl['XIC-106'].op = 60; ['FIC-101', 'TIC-201', 'FIC-207'].forEach(c => { PL.hold(c, 'the front end is tripped, reset it on H-201', true); S.ctl[c].op = 0; }); PL.raise('REF.TRIP', 'Front-end trip: ' + why, 1, { unit: 'ref', trip: true }); PL.log('sys', 'Front-end trip: ' + why + '. Gas, fuel and process air are shut. Process steam stays on (XIC-106 in MAN) to sweep the tubes.'); };

  // ================= 1. FEED AND DESULPHURISATION =================
  const FDS = {
    id: 'fds', tab: 'Feed', name: 'Feed and desulphurisation', short: 'FDS', hue: '#3f86d6', pad: [250, -65, 140, 90],
    blurb: 'Natural gas arrives from the grid, is heated, has its sulphur turned into H₂S over a hydrogenation catalyst and caught in zinc oxide beds, then meets process steam. Sulphur poisons every catalyst downstream, and the steam-to-carbon ratio is the number that keeps carbon off the reformer tubes.',
    kpis: ['FI-101', 'XI-106', 'FI-105', 'AI-103', 'PI-101', 'XI-104'],
    pens: ['FI-101', 'FI-105', 'XI-106', 'AI-103', 'TI-102', 'PI-101'],
    init(S, o) {
      const { T, V, C, F } = mk('fds');
      S.u.fds = { sup: o.sup ?? 1, zno: o.zno ?? 0.55, h2s: 0 };
      T('PI-101', { desc: 'Natural gas supply pressure', eu: 'barg', hi: 60, v: 42, alm: { l: 34, ll: 30 } });
      T('FI-101', { desc: 'Process natural gas feed', eu: 't/h', hi: 40, v: o.feed ?? 28, alm: { l: 18 } });
      T('TI-102', { desc: 'Feed preheat to hydrogenator', eu: '°C', hi: 450, v: 380, alm: { l: 340, h: 410 } });
      T('AI-103', { desc: 'H₂S after the zinc oxide beds', eu: 'ppb', hi: 500, dec: 0, v: 20, alm: { h: 100, hh: 200 } });
      T('XI-104', { desc: 'Zinc oxide bed sulphur loading', eu: '%', dec: 0, v: (o.zno ?? 0.55) * 100, alm: { h: 85 } });
      T('FI-105', { desc: 'Process steam to the reformer', eu: 't/h', hi: 160, v: 98 });
      T('XI-106', { desc: 'Steam-to-carbon ratio', eu: 'mol/mol', hi: 5, lo: 0, dec: 2, v: 3.3, alm: { l: 2.8, ll: 2.5 } });
      V('FV-101', { desc: 'Natural gas feed control valve', char: 'eq', cv: 260, pos: 94.8 });
      V('FV-105', { desc: 'Process steam control valve', char: 'eq', cv: 900, pos: 81.9, stic: o.stic ?? 0 });
      C('FIC-101', { desc: 'Natural gas feed flow', pv: 'FI-101', out: 'FV-101', sp: o.feed ?? 28, hi: 40, kp: 0.6, ti: 8, op: 94.8 });
      C('XIC-106', { desc: 'Steam-to-carbon ratio', pv: 'XI-106', out: 'FV-105', sp: o.sc ?? 3.3, lo: 0, hi: 5, kp: 0.5, ti: 12, op: 81.9, olo: 45 }); // minimum steam stop: the ratio loop can never starve the tubes
      F('fds-sample', { at: 'D-103', label: 'Sample gas after the zinc oxide beds', dur: 180, act: S => `Draeger tube after D-103B: ${g('AI-103').toFixed(0)} ppb H₂S. ${g('AI-103') > 100 ? 'That is breakthrough: the lead bed is spent. Swing to the fresh bed.' : 'Normal, well under 100 ppb.'}` });
      F('fds-stick', { at: 'FV-105', label: 'Stroke-check the process steam valve FV-105', dur: 240, act: S => { const v = S.vlv['FV-105']; if (v.stic > 0) { v.stic = 0; return 'FV-105 was sticking: packing too tight. Loosened and re-greased; it strokes smoothly now.'; } return 'FV-105 strokes smoothly, positioner calibrated.'; } });
      reg(S, FDS);
    },
    step(S, dt) {
      const u = S.u.fds;
      st('PI-101', lag(g('PI-101'), 42 * u.sup - 0.08 * Math.max(0, g('FI-101') - 28), 6, dt));
      const dp = Math.max(0, g('PI-101') - 33);
      st('FI-101', lag(g('FI-101'), S.u.ref.trip ? 0 : 0.865 * 260 * vf('FV-101') * Math.sqrt(dp / 0.6) * 0.0395, 2, dt));
      st('FI-105', lag(g('FI-105'), clamp(g('PI-701') / 118, 0, 1.2) * 0.865 * 900 * vf('FV-105') * 0.27, 3, dt));
      const nC = g('FI-101') * 1000 / 17.0 * 1.05, nW = g('FI-105') * 1000 / 18.02;
      st('XI-106', nC > 20 ? clamp(nW / nC, 0, 5) : nW > 20 ? 5 : 0); S.tags['XI-106'].mute = nC <= 20; // no gas: the ratio reads full scale and its alarms mean nothing
      if (!S.u.ref.trip && g('FI-101') > 5 && g('XI-106') < 2.5) frontTrip(S, 'steam-to-carbon ratio low-low');
      st('TI-102', lag(g('TI-102'), 300 + 80 * clamp(g('FI-204') / 10.5, 0, 1.3), 60, dt));
      u.zno = clamp(u.zno + g('FI-101') / 28 * 0.0000025 * dt, 0, 1.2); st('XI-104', u.zno * 100);
      const brk = u.zno > 0.92 ? (u.zno - 0.92) * 3000 : 0;
      st('AI-103', lag(g('AI-103'), 18 + brk + Math.max(0, 360 - g('TI-102')) * 2, 30, dt)); u.h2s = g('AI-103');
      PL.bal('fds', 'in', 'Natural gas FI-101', g('FI-101') * 1000, g('FI-101') * 1000 * 0.75 * (g('TI-102') - 15) / 3600 * 0.6); PL.bal('fds', 'in', 'Process steam FI-105', g('FI-105') * 1000, g('FI-105') * 1000 * X.hv(40, 380) / 3600);
      PL.bal('fds', 'out', 'Mixed feed to reformer', (g('FI-101') + g('FI-105')) * 1000, g('FI-101') * 1000 * 0.75 * (g('TI-102') - 15) / 3600 * 0.6 + g('FI-105') * 1000 * X.hv(40, 380) / 3600);
    },
    eqActions: {
      'D-103': [{ label: 'Swing to the fresh zinc oxide bed', fn: S => { const u = S.u.fds; if (u.zno < 0.6) return 'The lead bed still has capacity. Swing it when the sample shows breakthrough.'; u.zno = 0.08; PL.log('op', 'ZnO beds swung: fresh bed now lead.'); return 'Beds swung. The fresh bed is now lead; the spent one is isolated for unloading.'; } }],
    },
    faults: [
      { id: 'fds-zno', label: 'Zinc oxide lead bed nearly spent', apply: S => { S.u.fds.zno = 0.95; } },
      { id: 'fds-supply', label: 'Grid gas pressure falls', apply: S => { S.u.fds.sup = 0.82; PL.log('radio', 'Gas grid control: a compressor station tripped upstream, your supply pressure will sag for a while.'); setTimeout(() => {}, 0); } },
      { id: 'fds-stick', label: 'Process steam valve starts to stick', apply: S => { S.vlv['FV-105'].stic = 4; } },
    ],
    main: [296, 90, 330, 250, 200],
    g: [
      ['t', 20, 36, 'Natural gas from grid', 13], ['L', '20,70 150,70', 'g', 'FI-101'], ['v', 18, 84, 'PI-101'], ['cv', 110, 70, 'FV-101'], ['c', 40, 130, 'FIC-101'],
      ['L', '150,70 220,70', 'g', 'FI-101'], ['hx', 237, 70, 'E-102'], ['t', 205, 116, 'Feed preheat coil', 11], ['v', 200, 130, 'TI-102'], ['L', '254,70 320,70 320,110', 'g', 'FI-101'],
      ['col', 300, 110, 50, 170, 'R-102', null], ['t', 270, 300, 'Hydrogenator', 11], ['L', '325,280 325,320 420,320 420,280', 'g', 'FI-101'],
      ['col', 400, 120, 50, 160, 'D-103', null], ['col', 470, 120, 50, 160, 'D-103B', null], ['t', 392, 300, 'ZnO beds (lead, lag)', 11], ['L', '425,120 425,95 495,95 495,120', 'g'],
      ['v', 540, 120, 'AI-103'], ['v', 540, 165, 'XI-104'],
      ['L', '495,280 495,380 760,380', 'g', 'FI-101'], ['t', 600, 522, 'Process steam (MP header)', 12], ['L', '640,500 760,500 760,380', 's', 'FI-105'], ['cv', 700, 500, 'FV-105'], ['c', 560, 416, 'XIC-106'], ['v', 790, 470, 'FI-105'],
      ['L', '760,380 940,380 940,260', 'g', 'FI-101'], ['go', 940, 246, 'ref', 'To reformer'], ['v', 790, 330, 'XI-106'],
      ['ld', 700, 470, 700, 476], ['t', 20, 540, 'Raise steam before feed, cut feed before steam: the ratio must never dip.', 12],
    ],
    m: [
      { id: 'R-102', t: 'col', x: 232, z: -82, r: 2.4, h: 18, label: 'Hydrogenator R-102', tags: ['TI-102'] },
      { id: 'D-103', t: 'col', x: 250, z: -82, r: 2.8, h: 16, label: 'Zinc oxide beds D-103A/B', tags: ['AI-103', 'XI-104'], sel: { k: 'tag', id: 'AI-103' } },
      { id: 'D-103B', t: 'col', x: 264, z: -82, r: 2.8, h: 16, label: 'Zinc oxide bed D-103B', tags: ['AI-103'] },
      { id: 'FV-105', t: 'drum', x: 290, z: -40, r: 1.6, len: 8, label: 'Steam mixing tee and FV-105', tags: ['FI-105', 'XI-106'], sel: { k: 'ctl', id: 'XIC-106' } },
      { id: 'E-102', t: 'drum', x: 300, z: -80, r: 2.2, len: 12, label: 'Feed knock-out and preheat E-102', tags: ['FI-101', 'PI-101'], sel: { k: 'ctl', id: 'FIC-101' } },
    ],
  };

  // ================= 2. PRIMARY AND SECONDARY REFORMERS =================
  const REF = {
    id: 'ref', tab: 'Reformers', name: 'Primary and secondary reformers', short: 'REF', hue: '#e0763a', pad: [-40, -70, 170, 90],
    blurb: 'Hundreds of catalyst-filled tubes hang in a fired box. Methane and steam react inside them at 800 °C to make hydrogen; process air is then burned into the gas in the secondary reformer, which finishes the reforming and brings in the nitrogen. Too cold and methane slips through; too hot and the tubes creep. The air you add sets the hydrogen-to-nitrogen ratio for the whole loop.',
    kpis: ['TI-201', 'AI-203', 'TI-202', 'TI-208', 'AI-209', 'FI-207'],
    pens: ['TI-201', 'TI-202', 'AI-203', 'TI-208', 'AI-209', 'AI-206'],
    init(S, o) {
      const { T, V, P, C, F } = mk('ref');
      S.u.ref = { trip: null, T1: o.T1 ?? 800, T2: o.T2 ?? 1000, act: 1, hot: 0, out1: null, out2: null, comp: null, ignite: 1 };
      T('TI-201', { desc: 'Primary reformer outlet', eu: '°C', hi: 900, lo: 300, v: 800, alm: { h: 830, hh: 870, l: 770 } });
      T('TI-202', { desc: 'Hottest tube wall (pyrometer)', eu: '°C', hi: 1000, lo: 300, v: 900, alm: { h: 925, hh: 945 } });
      T('AI-203', { desc: 'Methane slip, primary outlet (dry)', eu: 'mol%', hi: 25, dec: 1, v: 10, alm: { h: 14 } });
      T('FI-204', { desc: 'Reformer fuel gas', eu: 't/h', hi: 16, dec: 2, v: 10.5 });
      T('PI-205', { desc: 'Radiant box draught', eu: 'mmH₂O', lo: -30, hi: 10, dec: 1, v: -5, alm: { h: 0, hh: 3 } });
      T('AI-206', { desc: 'Flue gas oxygen', eu: '%', hi: 10, dec: 1, v: 2.5, alm: { l: 1.2, ll: 0.6 } });
      T('FI-207', { desc: 'Process air to secondary reformer', eu: 't/h', hi: 100, v: o.air ?? 68 });
      T('TI-208', { desc: 'Secondary reformer outlet', eu: '°C', hi: 1200, lo: 300, v: 1000, alm: { h: 1040, l: 950 } });
      T('AI-209', { desc: 'Methane slip, secondary outlet (dry)', eu: 'mol%', hi: 3, dec: 2, v: 0.35, alm: { h: 0.6, hh: 1 } });
      T('SI-210', { desc: 'ID fan speed', eu: '%', dec: 0, v: 72 });
      V('FV-204', { desc: 'Fuel gas control valve', char: 'eq', pos: 86 });
      V('FV-207', { desc: 'Process air control valve', char: 'eq', pos: 88 });
      V('SV-210', { desc: 'ID fan speed demand', pos: 92, stroke: 20 });
      P('K-206', { desc: 'Induced draught fan', rated: 260, run: true, kind: 'comp' });
      P('K-208', { desc: 'Process air compressor', rated: 600, run: true, kind: 'comp' });
      C('TIC-201', { desc: 'Primary outlet temperature (fuel)', pv: 'TI-201', out: 'FV-204', sp: 800, lo: 300, hi: 900, kp: 1.1, ti: 140, td: 10, op: 86 });
      C('PIC-205', { drv: ['K-206'], desc: 'Radiant box draught (ID fan)', pv: 'PI-205', out: 'SV-210', sp: -5, lo: -30, hi: 10, kp: 2, ti: 15, dir: -1, op: 92 });
      C('FIC-207', { drv: ['K-208'], desc: 'Process air flow', pv: 'FI-207', out: 'FV-207', sp: o.air ?? 68, hi: 100, kp: 0.5, ti: 10, op: 88 });
      F('ref-walk', { at: 'H-201', label: 'Walk the reformer peepholes and check tube colour', dur: 300, act: S => { const u = S.u.ref; return u.hot > 0.3 ? `Hot bands on row 4: tubes glowing pinkish-orange in the lower third. Pyrometer says ${g('TI-202').toFixed(0)} °C. That is carbon or poisoned catalyst. Raise steam-to-carbon and ease the firing.` : `Tubes an even cherry red, no hot spots. Burners stable, flames not touching tubes.`; } });
      F('ref-fan', { at: 'K-206', label: 'Check the ID fan K-206', dur: 150, act: S => { const p = S.pmp['K-206']; if (p.fault) { p.fault = false; return 'ID fan tripped on high bearing vibration: a coupling bolt worked loose. Tightened and checked alignment. Fan can be reset and restarted.'; } return 'ID fan running smoothly, vibration normal.'; } });
      reg(S, REF);
    },
    step(S, dt) {
      const u = S.u.ref;
      // fans and draught
      const fan = S.pmp['K-206'].run ? pos(S, 'SV-210') : 0;
      const firing = vf('FV-204') * (u.trip ? 0 : 1) * clamp(g('PI-101') / 40, 0, 1.2);
      st('FI-204', lag(g('FI-204'), 19 * firing, 2, dt));
      st('SI-210', fan * 100);
      const flue = g('FI-204') * 17 + 10; // t/h of flue gas the fire makes
      st('PI-205', lag(g('PI-205'), clamp(4 + flue / 200 * 6 - fan * 17, -30, 10), 2, dt));
      if (!u.trip && u.T1 > 870) frontTrip(S, 'primary reformer outlet temperature high-high');
      if (!u.trip && g('PI-205') > 3) frontTrip(S, 'radiant box pressure high-high (ID fan)');
      const airC = 1.26 * (0.45 + 0.55 * fan / 0.89) / (0.5 + 0.5 * g('FI-204') / 11.64); st('AI-206', lag(g('AI-206'), g('FI-204') > 0.5 ? clamp(21 * (airC - 1) / airC, 0, 12) : 20.9, 5, dt));
      // low oxygen: the firing controller is taken to MAN and the fuel is ramped down until the oxygen is back
      if (!u.trip && !u.o2 && g('FI-204') > 1 && g('AI-206') < 1) { u.o2 = true; PL.hold('TIC-201', 'flue gas oxygen low: the fuel is being cut back', true); PL.raise('REF.O2', 'Flue gas oxygen below 1 %: reformer fuel cut back automatically', 1, { unit: 'ref' }); PL.log('sys', 'Low oxygen cutback: TIC-201 taken to MAN, fuel ramping down until AI-206 is above 2 %.'); }
      if (u.o2 && !u.trip) { const c = S.ctl['TIC-201']; c.op = Math.max(20, c.op - 0.5 * dt); if (g('AI-206') > 2) { u.o2 = false; PL.hold('TIC-201', null); PL.log('sys', 'Oxygen is back above 2 %. TIC-201 stays in MAN at the reduced fuel.'); } }
      if ((!u.o2 || u.trip) && S.alarms['REF.O2']) { u.o2 = false; PL.clearAlm('REF.O2'); }
      if (u.trip) u.pg = S.pmp['K-206'].run && g('PI-205') < 0 ? Math.min(60, (u.pg || 0) + dt) : 0; // the box must be swept by the fan for a minute before it may be lit
      // feed composition (kmol/h)
      const nC = g('FI-101') * 1000 / 17.0 * 1.05, nW = g('FI-105') * 1000 / 18.02, nH = S.u.syn ? S.u.syn.h2rec || 0 : 0;
      const feed = { CH4: nC, H2O: nW, CO: 0, CO2: 0, H2: 20 + nH, N2: 0, Ar: 0 };
      // primary reformer: equilibrium at the outlet temperature, catalyst activity sets the approach
      u.act = clamp(u.act - Math.max(0, S.u.fds.h2s - 100) * 0.0000012 * dt + (S.u.fds.h2s < 60 ? 0.00002 * dt : 0), 0.45, 1);
      const app = (1 - u.act) * 60 + 8; // approach to equilibrium, °C
      let out1 = nC > 1 ? X.reformEq(feed, u.T1 - app, 32) : Object.assign({}, feed); u.out1 = out1;
      const Qabs = g('FI-204') * 1000 * 48000 * 0.51; // kJ/h absorbed by the tubes
      const xr = nC - out1.CH4, yr = out1.CO2;
      const need = ncp(feed) * (u.T1 - 520) + 206000 * xr - 41000 * yr;
      const cap = Math.max(ncp(feed), 4e4);
      u.T1 = clamp(u.T1 + (Qabs - need) / cap / 150 * dt, 300, 1000);
      st('TI-201', u.T1);
      st('AI-203', dry(out1) > 1 ? out1.CH4 / dry(out1) * 100 : g('AI-203'));
      // tube wall: process temperature + flux + hot bands from carbon (low S/C) or poisoned catalyst
      const sc = g('XI-106');
      u.hot = clamp(u.hot + ((sc < 2.9 ? (2.9 - sc) * 0.004 : -0.002) + (u.act < 0.85 ? (0.85 - u.act) * 0.004 : 0)) * dt, 0, 1.5);
      st('TI-202', lag(g('TI-202'), u.T1 + 45 + 55 * Qabs / 3.1e8 + u.hot * 60, 20, dt));
      // secondary reformer: air burns hydrogen, then reforming finishes
      const air = S.pmp['K-208'].run && !u.trip ? 100 * vf('FV-207') * 1.13 : 0;
      st('FI-207', lag(g('FI-207'), air, 2, dt));
      const nA = g('FI-207') * 1000 / 28.96, O2 = 0.21 * nA;
      const mix = Object.assign({}, out1); mix.N2 += 0.781 * nA; mix.Ar += 0.0093 * nA;
      const burn = Math.min(O2 * 2, mix.H2 * 0.9); mix.H2 -= burn; mix.H2O += burn;
      const out2 = mix.CH4 > 0.1 ? X.reformEq(mix, u.T2 - 8, 31) : Object.assign({}, mix); u.out2 = out2;
      const x2 = mix.CH4 - out2.CH4;
      const imb = (burn * 205000 /* 242 MJ/kmol less refractory loss and gas heating of the burner zone */ - ncp(mix) * (u.T2 - u.T1) - 206000 * x2 - 41000 * (out2.CO2 - mix.CO2)) / Math.max(ncp(mix), 4e4);
      u.T2 = clamp(u.T2 + imb / 40 * dt, 300, 1300);
      st('TI-208', u.T2);
      st('AI-209', dry(out2) > 1 ? out2.CH4 / dry(out2) * 100 : g('AI-209'));
      if (!u.trip && g('TI-208') > 1080) frontTrip(S, 'secondary reformer outlet temperature high-high');
      // waste heat boiler duty from cooling the gas to the shift inlet
      u.whb = Math.max(0, ncp(out2) * (u.T2 - 370) / 3600) * (u.trip ? 0.2 : 1); // kW
      u.conv = Math.max(0, Qabs / 0.51 * 0.32 / 3600); // kW to convection coils
      PL.bal('ref', 'in', 'Feed + steam (from FDS)', (g('FI-101') + g('FI-105')) * 1000, 0); PL.bal('ref', 'in', 'Process air FI-207', g('FI-207') * 1000, 0); PL.bal('ref', 'in', 'Fuel fired (LHV)', g('FI-204') * 1000, g('FI-204') * 48000 * 1000 / 3600);
      const m2 = Object.entries(out2).reduce((a, [k, v]) => a + v * X.MW[k], 0);
      PL.bal('ref', 'out', 'Raw synthesis gas to shift', m2, u.whb * 0 + ncp(out2) * (370 - 25) / 3600); PL.bal('ref', 'out', 'Flue gas to stack', g('FI-204') * 1000 * 18.5, g('FI-204') * 48000 * 1000 / 3600 * 0.08);
      PL.bal('ref', 'out', 'Steam raised (WHB + coils)', 0, u.whb + u.conv); PL.balAcc('ref', 0, 0);
    },
    eqActions: {
      'H-201': [{ label: 'Reset front-end trip', fn: S => { const u = S.u.ref; if (!u.trip) return 'The front end is not tripped.'; if (g('LI-702') < 25) return 'Permissive: steam drum level must be above 25 %.'; if (!S.pmp['K-206'].run) return 'Permissive: the ID fan must be running.'; if (g('PI-205') > -2) return 'Permissive: draught must be negative.'; if ((u.pg || 0) < 60) return `Permissive: the fan sweeps the box for one minute first, ${Math.ceil(60 - (u.pg || 0))} s to go.`; if (g('FI-105') < 25) return 'Permissive: process steam must be flowing, FI-105 above 25 t/h. Open XIC-106 in MAN.'; u.trip = null; ['FIC-101', 'TIC-201', 'FIC-207'].forEach(c => PL.hold(c, null)); ['FV-204', 'FV-101', 'FV-207'].forEach(v => S.vlv[v].force = null); PL.clearAlm('REF.TRIP'); PL.ack('REF.TRIP'); S.ctl['FIC-101'].mode = 'MAN'; S.ctl['FIC-101'].op = 0; S.ctl['FIC-207'].mode = 'MAN'; S.ctl['FIC-207'].op = 0; S.ctl['TIC-201'].mode = 'MAN'; S.ctl['TIC-201'].op = 25; return 'Trip reset. Steam is flowing. TIC-201, FIC-101 and FIC-207 are in MAN at minimum: fuel first to warm the tubes, then gas, then air last.'; } }],
    },
    faults: [
      { id: 'ref-fan', label: 'ID fan trips', apply: S => { S.pmp['K-206'].fault = true; PL.tripPump('K-206', 'high bearing vibration'); } },
      { id: 'ref-air', label: 'Process air compressor trips', apply: S => { PL.tripPump('K-208', 'lube oil pressure low-low'); } },
      { id: 'ref-poison', label: 'Sulphur slips into the reformer', apply: S => { S.u.ref.act = 0.7; S.u.ref.hot = 0.5; } },
    ],
    g: [
      ['go', 75, 40, 'fds', 'Mixed feed'], ['L', '75,54 75,126 230,126', 'g', 'FI-101'],
      ['furn', 230, 70, 280, 330, 'H-201'], ['t', 300, 64, 'Primary reformer H-201', 12], ['v', 20, 110, 'TI-202'], ['v', 20, 155, 'AI-206'], ['v', 20, 200, 'PI-205'],
      ['L', '120,470 300,470 300,400', 'f', 'FI-204'], ['t', 60, 465, 'Fuel', 12], ['cv', 200, 470, 'FV-204'], ['c', 40, 380, 'TIC-201'], ['v', 20, 490, 'FI-204'],
      ['comp', 420, 470, 'K-206'], ['L', '510,300 532,300 532,470 444,470', 'fg'], ['c', 452, 534, 'PIC-205'], ['L', '396,470 380,470 380,520', 'fg'], ['ar', 380, 524, 'd'], ['t', 344, 540, 'To stack', 11],
      ['L', '370,400 370,430 600,430 600,250 640,250', 'g', 'FI-101'], ['v', 548, 444, 'TI-201'], ['v', 548, 488, 'AI-203'],
      ['col', 640, 120, 80, 250, 'R-209', null], ['t', 618, 112, 'Secondary reformer', 12],
      ['comp', 760, 470, 'K-208'], ['t', 790, 520, 'Process air', 12], ['L', '784,470 820,470 820,90 680,90 680,120', 'a', 'FI-207'], ['cv', 820, 300, 'FV-207', 'l'], ['c', 840, 330, 'FIC-207'], ['v', 840, 395, 'FI-207'],
      ['L', '680,370 680,410 982,410 982,280', 'g', 'FI-101'], ['go', 940, 266, 'shf', 'To shift'], ['v', 740, 140, 'TI-208'], ['v', 740, 185, 'AI-209'],
    ],
    m: [
      { id: 'H-201', t: 'furn', x: -40, z: -78, w: 46, d: 22, h: 22, glow: 'TI-202', gmax: 950, on: S => !S.u.ref.trip, label: 'Primary reformer H-201', st: S => S.u.ref.trip ? `TRIPPED: ${S.u.ref.trip}` : S.u.ref.o2 ? 'LOW OXYGEN CUTBACK' : '', tags: ['TI-201', 'TI-202', 'AI-203', 'FI-204'], sel: { k: 'ctl', id: 'TIC-201' } },
      { id: 'R-209', t: 'col', x: 22, z: -88, r: 4.2, h: 26, label: 'Secondary reformer R-209', tags: ['TI-208', 'AI-209', 'FI-207'], sel: { k: 'ctl', id: 'FIC-207' } },
      { id: 'K-206', t: 'comp', x: -40, z: -46, p: 'K-206', label: 'ID fan K-206', tags: ['PI-205', 'SI-210'], sel: { k: 'ctl', id: 'PIC-205' } },
      { id: 'K-208', t: 'comp', x: 30, z: -52, p: 'K-208', label: 'Process air compressor K-208', tags: ['FI-207'], sel: { k: 'pmp', id: 'K-208' } },
      { id: 'STK-201', t: 'stack', x: -78, z: -88, r: 2.6, h: 52, label: 'Reformer stack', tags: ['AI-206'] },
    ],
  };

  // ================= 3. SHIFT, CO2 REMOVAL, METHANATION =================
  const SHF = {
    id: 'shf', tab: 'Shift and CO₂', name: 'Shift, CO₂ removal and methanation', short: 'SHF', hue: '#c9a227', pad: [-40, 60, 170, 90],
    blurb: 'Carbon monoxide is shifted with steam to more hydrogen in two catalyst beds, CO₂ is washed out with an amine solvent, and the last traces of both are turned into methane. Every 1 % of CO reaching the methanator lifts its outlet by 74 °C: a CO₂ removal upset can cook the catalyst in minutes.',
    kpis: ['AI-303', 'AI-305', 'AI-308', 'TI-311', 'AI-312', 'FI-306'],
    pens: ['TI-302', 'AI-303', 'AI-305', 'AI-308', 'TI-311', 'AI-312'],
    init(S, o) {
      const { T, V, P, C, F } = mk('shf');
      S.u.shf = { trip: null, actH: 1, actL: o.actL ?? 1, foam: 0, mk: null };
      T('TI-301', { desc: 'HTS inlet temperature', eu: '°C', hi: 500, v: 370, alm: { l: 330, h: 400 } });
      T('TI-302', { desc: 'HTS outlet temperature', eu: '°C', hi: 550, v: 430 });
      T('AI-303', { desc: 'CO after high-temperature shift (dry)', eu: 'mol%', hi: 15, dec: 2, v: 3 });
      T('TI-304', { desc: 'LTS inlet temperature', eu: '°C', hi: 300, v: 210, alm: { l: 195, h: 235 } });
      T('AI-305', { desc: 'CO slip after low-temperature shift (dry)', eu: 'mol%', hi: 3, dec: 2, v: 0.3, alm: { h: 0.5, hh: 0.8 } });
      T('FI-306', { desc: 'Lean solvent to CO₂ absorber', eu: 't/h', hi: 2500, dec: 0, v: 1700, alm: { l: 1300 } });
      T('AI-308', { desc: 'CO₂ slip from absorber', eu: 'ppm', hi: 5000, dec: 0, v: 500, alm: { h: 1000, hh: 2000 } });
      T('TI-309', { desc: 'Regenerator bottom temperature', eu: '°C', hi: 140, v: 118, alm: { l: 112 } });
      T('TI-310', { desc: 'Methanator inlet temperature', eu: '°C', hi: 400, v: 300, alm: { l: 280 } });
      T('TI-311', { desc: 'Methanator outlet temperature', eu: '°C', hi: 550, v: 330, alm: { h: 370, hh: 400 } });
      T('AI-312', { desc: 'CO + CO₂ in make-up gas', eu: 'ppm', hi: 50, dec: 1, v: 2, alm: { h: 5, hh: 10 } });
      V('TV-301', { desc: 'WHB bypass (HTS inlet temperature)', pos: 40 });
      V('TV-304', { desc: 'LTS inlet cooler bypass', pos: 45 });
      V('FV-306', { desc: 'Lean solvent flow valve', char: 'eq', pos: 62 });
      V('TV-309', { desc: 'Regenerator reboiler steam', char: 'eq', pos: 55 });
      V('TV-310', { desc: 'Methanator feed heater', pos: 50 });
      V('XV-313', { desc: 'Methanator inlet ESD valve', kind: 'xv', stroke: 6, pos: 100 });
      V('PV-314', { desc: 'Front-end vent to flare', pos: 0, stroke: 6 });
      P('P-307A', { desc: 'Lean solvent pump A', rated: 420, run: true, partner: 'P-307B' });
      P('P-307B', { desc: 'Lean solvent pump B', rated: 420, partner: 'P-307A', auto: o.p307auto ?? true });
      C('TIC-301', { desc: 'HTS inlet temperature', pv: 'TI-301', out: 'TV-301', sp: 370, hi: 500, kp: 1.2, ti: 60, op: 40 });
      C('TIC-304', { desc: 'LTS inlet temperature', pv: 'TI-304', out: 'TV-304', sp: 210, hi: 300, kp: 1.2, ti: 60, op: 45 });
      C('FIC-306', { drv: ['P-307A', 'P-307B'], desc: 'Lean solvent flow', pv: 'FI-306', out: 'FV-306', sp: 1700, hi: 2500, kp: 0.4, ti: 8, op: 62 });
      C('TIC-309', { desc: 'Regenerator temperature (reboiler steam)', pv: 'TI-309', out: 'TV-309', sp: 118, hi: 140, kp: 2, ti: 90, op: 55 });
      C('TIC-310', { desc: 'Methanator inlet temperature', pv: 'TI-310', out: 'TV-310', sp: 300, hi: 400, kp: 1, ti: 60, op: 50 });
      C('PIC-314', { desc: 'Front-end pressure (vent to flare)', pv: 'PI-315', out: 'PV-314', sp: 30.5, lo: 0, hi: 40, kp: 3, ti: 10, dir: -1, op: 0 });
      T('PI-315', { desc: 'Front-end pressure at the absorber', eu: 'barg', hi: 40, dec: 1, v: 29, alm: { h: 30.5 } });
      F('shf-sample', { at: 'R-302', label: 'Take a gas sample after the LTS', dur: 200, act: S => `Lab: CO after LTS ${g('AI-305').toFixed(2)} %, CO₂ after absorber ${g('AI-308').toFixed(0)} ppm. ${g('AI-305') > 0.5 ? 'CO slip is high: check the LTS inlet temperature and the catalyst age.' : 'Within limits.'}` });
      F('shf-foam', { at: 'C-306', label: 'Check the CO₂ absorber for foaming', dur: 240, act: S => { const u = S.u.shf; if (u.foam > 0.2) { u.foam = 0; return 'Absorber differential pressure was swinging: foaming. Injected antifoam; settling down now.'; } return 'No foam in the sight glass, differential pressure steady.'; } });
      F('shf-pump', { at: 'P-307', label: 'Check lean solvent pumps P-307A/B', dur: 120, act: S => { const p = S.pmp['P-307A']; if (p.trip) return 'P-307A motor protection relay tripped on overcurrent: a seal flush line was blocked and the seal dragged. Flush cleared. You can reset it.'; return 'Both pumps fine.'; } });
      reg(S, SHF);
    },
    step(S, dt) {
      const u = S.u.shf, r = S.u.ref;
      const in2 = r.out2 || {};
      // HTS inlet: WHB bypass mixes hot gas
      st('TI-301', lag(g('TI-301'), 330 + 90 * pos(S, 'TV-301') + (r.T2 - 1000) * 0.08, 20, dt));
      const sat = (n, tin, act, kmin) => { let o = n, tout = tin; for (let i = 0; i < 12; i++) { const e = X.shiftEq(n, tout); const x = e.x * act; o = Object.assign({}, n); o.CO -= x; o.H2O -= x; o.CO2 += x; o.H2 += x; tout = tin + 41000 * x / Math.max(ncp(n), 1e4); } return [o, tout]; };
      const aH = u.actH * clamp((g('TI-301') - 300) / 60, 0, 1);
      const [o1, t1] = in2.CO ? sat(in2, g('TI-301'), aH) : [in2, g('TI-301')];
      st('TI-302', lag(g('TI-302'), t1, 20, dt)); st('AI-303', in2.CO ? o1.CO / dry(o1) * 100 : 0);
      st('TI-304', lag(g('TI-304'), 185 + 55 * pos(S, 'TV-304') + (g('TI-302') - 430) * 0.05, 20, dt));
      u.actL = clamp(u.actL - Math.max(0, g('TI-304') - 245) * 0.0000025 * dt - Math.max(0, S.u.fds.h2s - 150) * 0.0000004 * dt, 0.3, 1);
      const aL = u.actL * clamp((g('TI-304') - 182) / 25, 0, 1);
      const [o2] = in2.CO ? sat(o1, g('TI-304'), aL) : [o1];
      st('AI-305', in2.CO ? o2.CO / dry(o2) * 100 : 0);
      // CO2 removal: slip rises steeply when the solvent is overloaded or lean loading is high (cold regenerator)
      const np = nrun(S, 'P-307A', 'P-307B');
      st('FI-306', lag(g('FI-306'), np ? 2700 * vf('FV-306') * Math.min(np, 1.15) : 0, 3, dt));
      st('TI-309', lag(g('TI-309'), 100 + 26 * vf('TV-309') / 0.39 * 0.7, 120, dt));
      u.foam = clamp(u.foam - 0.0005 * dt, 0, 2);
      const load = (o2.CO2 || 0) / Math.max(1, g('FI-306') * 1.25) * (1 + u.foam * 0.8);
      const slip = clamp(500 * Math.exp(4 * (load - 1)) * Math.exp(-(g('TI-309') - 118) / 5), 30, 120000);
      st('AI-308', lag(g('AI-308'), slip, 25, dt));
      // methanation: the 74/60 rule
      st('TI-310', lag(g('TI-310'), 270 + 60 * pos(S, 'TV-310'), 30, dt));
      const coPct = in2.CO ? o2.CO / dry(o2) * 100 : 0, co2Pct = g('AI-308') / 10000;
      const tout = g('TI-310') + X.methRise(coPct, co2Pct) * pos(S, 'XV-313');
      st('TI-311', lag(g('TI-311'), pos(S, 'XV-313') > 0.05 ? tout : g('TI-310') - 20, 25, dt));
      if (!u.trip && g('TI-311') > 400) { u.trip = 'methanator outlet high-high'; S.vlv['XV-313'].cmd = 0; S.ctl['PIC-314'].sp = 29; PL.raise('MET.TRIP', 'Methanator trip: outlet temperature high-high, XV-313 closed, front end venting', 1, { unit: 'shf', trip: true }); }
      const actM = clamp((g('TI-310') - 250) / 40, 0, 1);
      st('AI-312', lag(g('AI-312'), clamp(1.5 + (1 - actM) * (coPct + co2Pct) * 10000 * 0.5, 0, 50), 20, dt));
      // make-up gas to the loop (after methanation, CO and CO2 turned into methane; water knocked out)
      const mk = { H2: 0, N2: 0, CH4: 0, Ar: 0 };
      if (o2.H2) { const co = o2.CO, co2 = (o2.CO2 || 0) * Math.min(1, g('AI-308') / 1e6 * dry(o2) / Math.max(o2.CO2 || 1, 1)); mk.H2 = Math.max(0, o2.H2 - 3 * co - 4 * co2); mk.N2 = o2.N2; mk.CH4 = o2.CH4 + co + co2; mk.Ar = o2.Ar; }
      const open = pos(S, 'XV-313'), toVent = pos(S, 'PV-314');
      for (const k in mk) mk[k] *= open * (1 - toVent * 0.9);
      u.mk = mk; u.vent = sum(o2.H2 ? { a: dry(o2) } : {}) * Math.max(toVent * 0.9, 1 - open);
      st('PI-315', lag(g('PI-315'), 29 + (1 - open) * 2.5 - toVent * 1.5 + (S.u.sgc && !S.pmp['K-401'].run ? 2 : 0), 6, dt));
      PL.bal('shf', 'in', 'Raw synthesis gas', in2.H2 ? Object.entries(in2).reduce((a, [k, v]) => a + v * X.MW[k], 0) : 0, 0);
      const mm = Object.entries(mk).reduce((a, [k, v]) => a + v * X.MW[k], 0);
      PL.bal('shf', 'out', 'Make-up gas to compressor', mm, 0); PL.bal('shf', 'out', 'CO₂ to urea / vent', (o2.CO2 || 0) * 44 * open, 0); PL.bal('shf', 'out', 'Process condensate', in2.H2O ? (o2.H2O) * 18 : 0, 0); PL.bal('shf', 'out', 'Vent to flare', u.vent * 10, 0);
      const inM = in2.H2 ? Object.entries(in2).reduce((a, [k, v]) => a + v * X.MW[k], 0) : 0; PL.balAcc('shf', inM - mm - (o2.CO2 || 0) * 44 * open - (o2.H2O || 0) * 18 - u.vent * 10, 0);
    },
    eqActions: {
      'R-311': [{ label: 'Reset methanator trip', fn: S => { const u = S.u.shf; if (!u.trip) return 'Methanator is not tripped.'; if (g('AI-308') > 1000) return `Permissive: CO₂ slip must be under 1000 ppm first (now ${g('AI-308').toFixed(0)}).`; if (g('TI-311') > 360) return 'Let the catalyst cool below 360 °C first.'; u.trip = null; S.vlv['XV-313'].cmd = 100; S.ctl['PIC-314'].sp = 30.5; PL.clearAlm('MET.TRIP'); PL.ack('MET.TRIP'); return 'Methanator back in line. Watch the outlet temperature as gas comes through.'; } }],
    },
    faults: [
      { id: 'shf-pump', label: 'Lean solvent pump trips', apply: S => { S.pmp['P-307B'].auto = false; PL.tripPump('P-307A', 'motor overcurrent'); } },
      { id: 'shf-foam', label: 'CO₂ absorber foams', apply: S => { S.u.shf.foam = 1.2; } },
      { id: 'shf-lts', label: 'LTS inlet cooler fouls', apply: S => { S.vlv['TV-304'].stic = 6; S.ctl['TIC-304'].sp = 225; } },
    ],
    g: [
      ['go', 75, 40, 'ref', 'From reformers'], ['L', '75,54 75,110 200,110', 'g', 'FI-101'], ['cv', 130, 110, 'TV-301'], ['c', 20, 136, 'TIC-301'], ['v', 150, 30, 'TI-301'],
      ['col', 200, 90, 56, 180, 'R-301', null], ['t', 216, 84, 'HTS', 12], ['v', 40, 200, 'TI-302'], ['v', 40, 244, 'AI-303'],
      ['L', '228,270 228,300 320,300 320,110 400,110', 'g', 'FI-101'], ['cv', 320, 190, 'TV-304'], ['c', 256, 218, 'TIC-304'], ['v', 300, 30, 'TI-304'],
      ['col', 400, 90, 56, 180, 'R-302', null], ['t', 416, 84, 'LTS', 12], ['v', 466, 100, 'AI-305'],
      ['L', '428,270 428,480 570,480', 'g', 'FI-101'], ['ar', 568, 480, 'r'], ['col', 570, 310, 70, 220, 'C-306', null], ['t', 476, 302, 'CO₂ absorber', 12], ['v', 648, 300, 'AI-308'], ['v', 648, 345, 'PI-315'],
      ['L', '640,250 817,250 817,290', 'g', 'FI-101'], ['xv', 706, 250, 'XV-313'],
      ['L', '640,250 640,206 690,206', 'f', 'PV-314'], ['cv', 664, 206, 'PV-314'], ['t', 695, 210, 'Vent to flare', 11], ['c', 640, 116, 'PIC-314'],
      ['col', 790, 290, 56, 160, 'R-311', null], ['t', 830, 282, 'Methanator', 12], ['v', 856, 300, 'TI-310'], ['v', 856, 345, 'TI-311'], ['v', 856, 390, 'AI-312'], ['cv', 780, 250, 'TV-310'], ['c', 646, 392, 'TIC-310'],
      ['L', '818,450 818,510 875,510', 'g', 'FI-101&XV-313'], ['go', 935, 510, 'sgc', 'Make-up gas'],
      ['col', 250, 350, 50, 180, 'C-308', null], ['t', 306, 360, 'Regenerator', 12], ['L', '605,530 605,556 216,556 216,366 250,366', 'a', 'FI-306'], ['ar', 248, 366, 'r'], ['L', '275,350 275,326 200,326', 'g'], ['ar', 202, 326, 'l'], ['t', 164, 330, 'CO₂', 12],
      ['L', '300,510 345,510', 'a', 'FI-306'], ['L', '322,510 322,430 345,430', 'a', 'P-307B'], ['pump', 360, 510, 'P-307A'], ['pump', 360, 430, 'P-307B'], ['L', '375,510 396,510 396,340 570,340', 'a', 'FI-306'], ['L', '375,430 396,430', 'a', 'P-307B'], ['cv', 494, 340, 'FV-306'],
      ['c', 430, 366, 'FIC-306'], ['v', 80, 350, 'TI-309'], ['v', 80, 394, 'FI-306'], ['L', '30,530 250,530', 's'], ['cv', 130, 530, 'TV-309'], ['c', 60, 440, 'TIC-309'], ['t', 26, 550, 'LP steam', 11],
    ],
    m: [
      { id: 'R-301', t: 'col', x: -100, z: 40, r: 3.4, h: 18, label: 'HTS converter R-301', tags: ['TI-301', 'TI-302', 'AI-303'], sel: { k: 'ctl', id: 'TIC-301' } },
      { id: 'R-302', t: 'col', x: -84, z: 40, r: 3.8, h: 20, label: 'LTS converter R-302', tags: ['TI-304', 'AI-305'], sel: { k: 'ctl', id: 'TIC-304' } },
      { id: 'C-306', t: 'col', x: -50, z: 44, r: 3.2, h: 42, label: 'CO₂ absorber C-306', tags: ['AI-308', 'FI-306'], sel: { k: 'ctl', id: 'FIC-306' } },
      { id: 'C-308', t: 'col', x: -30, z: 44, r: 3.6, h: 38, label: 'Solvent regenerator C-308', tags: ['TI-309'], sel: { k: 'ctl', id: 'TIC-309' } },
      { id: 'R-311', t: 'col', x: 0, z: 40, r: 3.0, h: 16, label: 'Methanator R-311', tags: ['TI-310', 'TI-311', 'AI-312'], sel: { k: 'tag', id: 'TI-311' } },
      { id: 'P-307', t: 'pump', x: -40, z: 76, p: 'P-307A', p2: 'P-307B', label: 'Lean solvent pumps P-307A/B', tags: ['FI-306'] },
    ],
  };

  // ================= 4. SYNTHESIS GAS COMPRESSOR =================
  const SGC = {
    id: 'sgc', main: [240, 80, 260, 230], tab: 'Compressor', name: 'Synthesis gas compressor', short: 'SGC', hue: '#9b7bd6', pad: [115, 75, 100, 110],
    blurb: 'A steam-turbine-driven barrel compressor lifts the make-up gas from 29 to about 150 bar and circulates the loop. Its speed holds the front-end pressure. The hydrogen-to-nitrogen ratio is measured here and trimmed with process air: get it wrong and the loop slowly fills with whichever gas is in excess.',
    kpis: ['SI-401', 'AI-407', 'XI-405', 'FI-402', 'FI-408', 'PI-403'],
    pens: ['SI-401', 'PI-403', 'AI-407', 'XI-405', 'FI-408', 'FI-402'],
    init(S, o) {
      const { T, V, P, C, F } = mk('sgc');
      S.u.sgc = { gov: 0 };
      T('SI-401', { desc: 'Compressor and turbine speed', eu: 'rpm', lo: 0, hi: 12000, dec: 0, v: 10400, alm: { l: 9000, h: 11200, hh: 11600 } });
      T('FI-402', { desc: 'Make-up gas to the loop', eu: 'kNm³/h', hi: 250, dec: 1, v: 180 });
      T('PI-403', { desc: 'Compressor suction pressure', eu: 'barg', hi: 40, dec: 1, v: 28.5, alm: { h: 30.5, l: 26 } });
      T('XI-405', { desc: 'Surge margin', eu: '%', hi: 60, dec: 1, v: 18, alm: { l: 8, ll: 4 } });
      T('AI-407', { desc: 'Make-up H₂/N₂ ratio', eu: 'mol/mol', lo: 1, hi: 5, dec: 2, v: 3.0, alm: { l: 2.8, h: 3.45 } });
      T('FI-408', { desc: 'Turbine HP steam', eu: 't/h', hi: 200, v: 105 });
      T('PI-409', { desc: 'Lube oil header', eu: 'bar', hi: 4, dec: 2, v: 2.4, alm: { l: 1.6, ll: 1.2 } });
      V('SV-401', { desc: 'Turbine governor valve', pos: 64, stroke: 8, stic: o.gov ?? 0 });
      V('FV-406', { desc: 'Anti-surge recycle valve', pos: 0, stroke: 3 });
      P('K-401', { drv: 'Steam turbine', meter: 'SI-401', desc: 'Synthesis gas compressor and turbine', rated: 0, run: true, kind: 'comp' });
      P('P-409B', { desc: 'Auxiliary lube oil pump', rated: 30, auto: true, kind: 'pump' });
      C('PIC-403', { drv: ['K-401'], desc: 'Suction pressure (turbine speed)', pv: 'PI-403', out: 'SV-401', sp: 28.5, hi: 40, kp: 2.2, ti: 25, dir: -1, op: 64 });
      C('FIC-406', { desc: 'Anti-surge (surge margin)', pv: 'XI-405', out: 'FV-406', sp: 10, hi: 60, kp: 3, ti: 6, dir: 1, op: 0 });
      C('AIC-407', { desc: 'H₂/N₂ ratio (trims process air)', pv: 'AI-407', sp: 3.0, lo: 1, hi: 5, kp: 0.5, ti: 300, dir: -1, op: 50, mode: o.hnMan ? 'MAN' : 'AUTO' });
      S.pmp['K-401'].permit = () => g('PI-409') < 1.8 ? 'Start permissive: lube oil header must be above 1.8 bar, start P-409B.' : g('PI-701') < 100 ? 'Start permissive: HP steam must be above 100 barg.' : null;
      F('sgc-walk', { at: 'K-401', label: 'Walk round the compressor and turbine', dur: 180, act: S => { const p = S.pmp['K-401']; return p.trip ? `K-401 tripped: ${p.tripWhy}. Turbine on turning gear, lube oil running.` : `Running at ${g('SI-401').toFixed(0)} rpm, bearings normal, no oil leaks. Governor ${S.vlv['SV-401'].stic ? 'is jerky: the linkage needs cleaning.' : 'moving smoothly.'}`; } });
      F('sgc-gov', { at: 'K-401', label: 'Clean and lubricate the governor linkage', dur: 360, act: S => { S.vlv['SV-401'].stic = 0; return 'Governor linkage cleaned and greased. It responds smoothly to small speed changes now.'; } });
      reg(S, SGC);
    },
    step(S, dt) {
      const u = S.u.sgc, mk = S.u.shf.mk || { H2: 0, N2: 0, CH4: 0, Ar: 0 };
      const run = S.pmp['K-401'].run;
      // H/N ratio controller trims the process air flow setpoint
      const hn = mk.N2 > 1 ? mk.H2 / mk.N2 : mk.H2 > 50 ? 5 : g('AI-407'); S.tags['AI-407'].mute = mk.H2 < 50; // no air: the ratio runs off scale
      st('AI-407', lag(g('AI-407'), clamp(hn, 1, 5), 90, dt)); // analyser lag
      const ac = S.ctl['AIC-407']; if (ac.mode !== 'MAN' && S.ctl['FIC-207'].mode === 'AUTO') S.ctl['FIC-207'].sp = clamp(68 * (0.85 + ac.op / 100 * 0.3), 30, 95);
      // lube oil
      const aux = S.pmp['P-409B'];
      st('PI-409', lag(g('PI-409'), (run ? (u.lube ? 1.1 : 2.4) : 0.2) + (aux.run ? (run ? 1.2 : 2.0) : 0), 2, dt));
      if (g('PI-409') < 1.6 && !aux.run && aux.auto && !aux.trip) { PL.startPump('P-409B'); PL.log('sys', 'P-409B auxiliary lube oil pump auto-started on low header pressure.'); }
      if (run && g('PI-409') < 1.2) PL.tripPump('K-401', 'lube oil pressure low-low');
      // speed follows the governor and the steam
      const steamOk = clamp((g('PI-701') - 80) / 40, 0, 1.1);
      const spd = run ? 6000 + 6200 * pos(S, 'SV-401') * steamOk : 0;
      { const up = run ? lag(g('SI-401'), spd, 6, dt) : Math.max(0, lag(g('SI-401'), 0, 45, dt) - 4 * dt); /* a trip: the train runs down in about three minutes */ st('SI-401', run && g('SI-401') < 8500 ? Math.min(up, g('SI-401') + 110 * dt) : up); } // slow roll and run-up take over a minute
      S.tags['XI-405'].mute = !run || g('SI-401') < 8000; S.tags['SI-401'].mute = !run; PL.hold('FIC-406', run ? null : 'K-401 is stopped, the recycle valve is held open for the next start');
      if (run && g('SI-401') > 11600) PL.tripPump('K-401', 'overspeed');
      const s = g('SI-401') / 10400;
      // flow pulled from the front end, suction pressure balance
      const mkFlow = sum(mk); // kmol/h arriving
      const draw = run ? 8200 * s * s * clamp(g('PI-403') / 28.5, 0.6, 1.3) : 0; // kmol/h the compressor would take
      const loopP = g('PI-501') || 150;
      if (!S.pmp['K-401'].run) S.ctl['FIC-406'].op = 100; // recycle valve stands open while the machine is stopped
      const recyc = 3000 * pos(S, 'FV-406');
      st('PI-403', clamp(g('PI-403') + (mkFlow - draw + recyc * 0) / 2500 * dt * 0.6, 5, 40));
      st('FI-402', lag(g('FI-402'), Math.min(draw, mkFlow + 400) * 22.414 / 1000, 3, dt));
      // surge: needs flow through the machine for the head it makes
      const head = loopP / Math.max(1, g('PI-403'));
      const qsurge = 5200 * s * s * (head / 5.3);
      st('XI-405', lag(g('XI-405'), run ? clamp(((draw + recyc) - qsurge) / Math.max(qsurge, 1) * 100, -20, 60) : 0, 1.5, dt));
      if (run && g('XI-405') < 0 && g('SI-401') > 8000) { u.surgeT = (u.surgeT || 0) + dt; if (u.surgeT > 3) { PL.raise('K-401.SURGE', 'K-401 in surge: violent flow reversals', 1, { live: true, unit: 'sgc' }); if (u.surgeT > 12) PL.tripPump('K-401', 'surge protection'); } } else u.surgeT = 0;
      const pw = run ? X.compPower((draw + recyc) * 8.6 / 3600, 40, head, 8.6, 1.4, 0.76) : 0;
      st('FI-408', lag(g('FI-408'), pw / (300 * 1000 / 3600) / 1000 * 3.6 * 1000 / 3.6 * 0.001 * 3.6 + (run ? 12 : 0), 4, dt));
      u.draw = Math.min(draw, mkFlow + 400); u.pw = pw;
      PL.bal('sgc', 'in', 'Make-up gas', mkFlow * 8.6, 0); PL.bal('sgc', 'in', 'Turbine shaft power', 0, pw);
      PL.bal('sgc', 'out', 'Make-up gas to loop', u.draw * 8.6, pw * 0.95); PL.balAcc('sgc', (mkFlow - u.draw) * 8.6, pw * 0.05);
    },
    eqActions: {
      'K-401': [{ label: 'Restart compressor (slow roll)', fn: S => { const p = S.pmp['K-401']; if (p.run) return 'Already running.'; if (g('PI-409') < 1.8) return 'Permissive: lube oil header must be above 1.8 bar, start P-409B.'; if (g('PI-701') < 100) return 'Permissive: HP steam above 100 barg.'; p.trip = false; p.tripWhy = ''; PL.clearAlm('K-401.TRIP'); p.run = true; S.vlv['FV-406'].cmd = 100; S.ctl['FIC-406'].mode = 'MAN'; S.ctl['FIC-406'].op = 100; PL.log('op', 'K-401 restarted on full recycle.'); return 'K-401 rolling on full anti-surge recycle. Bring speed up, then close the recycle in steps (FIC-406 back to AUTO).'; } }],
    },
    faults: [
      { id: 'sgc-lube', label: 'Main lube oil pump fails', apply: S => { S.u.sgc.lube = true; S.pmp['P-409B'].auto = false; } },
      { id: 'sgc-gov', label: 'Governor linkage starts to stick', apply: S => { S.vlv['SV-401'].stic = 3.5; } },
      { id: 'sgc-asman', label: 'Anti-surge left in manual, closed', apply: S => { const c = S.ctl['FIC-406']; c.mode = 'MAN'; c.op = 0; } },
    ],
    g: [
      ['go', 75, 40, 'shf', 'Make-up gas'], ['L', '75,54 75,130 386,130 386,178', 'g', 'FI-402'], ['v', 90, 146, 'PI-403'], ['v', 90, 190, 'AI-407'],
      ['gt', 400, 200, 'K-401', 'steam turbine'], ['L', '424,200 600,200 600,250', 'g', 'FI-402'], ['go', 600, 266, 'syn', 'To loop'],
      ['L', '480,200 480,84 330,84 330,130', 'g', 'FV-406'], ['cv', 410, 84, 'FV-406'], ['c', 500, 40, 'FIC-406'],
      ['L', '250,330 250,224', 's', 'FI-408'], ['cv', 250, 300, 'SV-401'], ['t', 184, 360, 'HP steam', 12], ['c', 40, 300, 'PIC-403'],
      ['v', 700, 40, 'SI-401'], ['v', 700, 85, 'XI-405'], ['v', 700, 130, 'FI-402'], ['v', 700, 175, 'FI-408'], ['v', 700, 220, 'PI-409'],
      ['pump', 480, 400, 'P-409B'], ['t', 450, 372, 'Aux lube oil', 12], ['ld', 480, 385, 480, 340, 400, 340, 400, 226],
      ['c', 40, 420, 'AIC-407'], ['t', 40, 500, 'AIC-407 trims the process air setpoint (FIC-207 on the reformer screen) to hold H₂/N₂ at 3.0', 12],
    ],
    m: [
      { id: 'K-401', t: 'gt', x: 112, z: 60, w: 40, d: 13, p: 'K-401', label: 'Syngas compressor K-401 and turbine', tags: ['SI-401', 'XI-405', 'PI-403', 'FI-408'], sel: { k: 'ctl', id: 'PIC-403' } },
      { id: 'E-402', t: 'cooler', x: 148, z: 112, w: 30, d: 14, label: 'Interstage coolers', tags: ['FI-402'] },
    ],
  };

  // ================= 5. AMMONIA SYNTHESIS LOOP =================
  const SYN = {
    id: 'syn', tab: 'Ammonia loop', name: 'Ammonia synthesis loop', short: 'SYN', hue: '#43b39a', pad: [260, 70, 130, 100],
    blurb: 'Hot gas passes through three iron catalyst beds at 150 bar. Only about 15 % of it turns to ammonia on each pass, so the rest is chilled, the ammonia condensed out, and the gas circulated again. The loop finds its own pressure: it rises when the converter loses activity. Methane and argon never react, so a small purge keeps them from building up.',
    kpis: ['FI-511', 'PI-501', 'AI-506', 'AI-507', 'TI-503', 'TI-509'],
    pens: ['PI-501', 'TI-502', 'TI-503', 'TI-504', 'AI-506', 'AI-507'],
    init(S, o) {
      const { T, V, P, C, F } = mk('syn');
      S.u.syn = { inert: o.inert ?? 0.1, hnL: 2.9, h2rec: 0, y0: 0.035, beds: [0, 0, 0], quenchStuck: false, act: 1 };
      T('PI-501', { desc: 'Loop pressure', eu: 'barg', hi: 200, dec: 1, v: 150, alm: { h: 160, hh: 168, l: 120 } });
      T('TI-502', { desc: 'Bed 1 inlet', eu: '°C', hi: 600, v: 380, alm: { l: 360 } });
      T('TI-503', { desc: 'Bed 1 outlet', eu: '°C', hi: 600, v: 505, alm: { h: 530, hh: 545 } });
      T('TI-504', { desc: 'Bed 2 outlet', eu: '°C', hi: 600, v: 470 });
      T('TI-505', { desc: 'Bed 3 outlet', eu: '°C', hi: 600, v: 445 });
      T('AI-506', { desc: 'Ammonia at converter outlet', eu: 'mol%', hi: 30, dec: 1, v: 17, alm: { l: 11 } });
      T('AI-507', { desc: 'Inerts in loop gas (CH₄ + Ar)', eu: 'mol%', hi: 30, dec: 1, v: 10, alm: { h: 14, hh: 18 } });
      T('FI-508', { desc: 'Purge gas to hydrogen recovery', eu: 'kmol/h', hi: 1500, dec: 0, v: 520 });
      T('TI-509', { desc: 'Loop chiller outlet', eu: '°C', lo: -30, hi: 40, v: -5, alm: { h: 5 } });
      T('LI-510', { desc: 'Ammonia separator level', eu: '%', v: 50, alm: { h: 75, hh: 88, l: 20, ll: 8 } });
      T('FI-511', { desc: 'Ammonia product', eu: 't/h', hi: 100, v: 62.5 });
      T('AI-512', { desc: 'Loop H₂/N₂ ratio', eu: 'mol/mol', lo: 1, hi: 6, dec: 2, v: 2.9, alm: { l: 2.4, h: 3.4 } });
      V('TV-502', { desc: 'Converter cold-shot bypass', pos: 35 });
      V('TV-515', { desc: 'Bed 2 quench', pos: 30 });
      V('FV-508', { desc: 'Purge gas valve', char: 'eq', pos: 50 });
      V('TV-509', { desc: 'Refrigeration compressor load', pos: 60 });
      V('LV-510', { desc: 'Ammonia letdown to storage', pos: 50 });
      V('PV-517', { desc: 'Loop vent to flare', pos: 0, stroke: 4 });
      P('K-512', { desc: 'Ammonia refrigeration compressor', rated: 380, run: true, kind: 'comp' });
      C('TIC-502', { desc: 'Converter bed 1 inlet (cold-shot)', pv: 'TI-502', out: 'TV-502', sp: 380, hi: 600, kp: 0.8, ti: 90, dir: -1, op: 35 });
      C('TIC-515', { desc: 'Bed 2 inlet (quench)', pv: 'TI-516', out: 'TV-515', sp: 420, hi: 600, kp: 0.8, ti: 90, dir: -1, op: 30 });
      T('TI-516', { desc: 'Bed 2 inlet', eu: '°C', hi: 600, v: 420 });
      C('FIC-508', { desc: 'Purge gas flow', pv: 'FI-508', out: 'FV-508', sp: 520, hi: 1500, kp: 0.4, ti: 10, op: 50 });
      C('TIC-509', { drv: ['K-512'], desc: 'Loop chiller temperature', pv: 'TI-509', out: 'TV-509', sp: -5, lo: -30, hi: 40, kp: 2, ti: 60, dir: -1, op: 60 });
      C('LIC-510', { desc: 'Separator level', pv: 'LI-510', out: 'LV-510', sp: 50, kp: 1.5, ti: 120, dir: -1, op: 50 });
      C('PIC-517', { desc: 'Loop pressure relief to flare', pv: 'PI-501', out: 'PV-517', sp: 162, hi: 200, kp: 3, ti: 8, dir: -1, op: 0 });
      F('syn-quench', { at: 'R-501', label: 'Check the bed 2 quench valve', dur: 240, act: S => { const v = S.vlv['TV-515']; if (v.stuck) { v.stuck = false; return 'TV-515 positioner feedback arm was broken: valve sat wide open. Replaced the arm; it follows its signal again.'; } return 'TV-515 follows its signal correctly.'; } });
      F('syn-chill', { at: 'K-512', label: 'Check the refrigeration compressor', dur: 150, act: S => { const p = S.pmp['K-512']; if (p.trip) return `K-512 tripped: ${p.tripWhy}. Cause found and cleared: you can reset and restart it.`; return 'K-512 running normally.'; } });
      F('syn-gc', { at: 'R-501', label: 'Run a loop gas chromatograph check', dur: 200, act: S => `Loop gas: inerts ${g('AI-507').toFixed(1)} % (CH₄ ${(g('AI-507') * 0.75).toFixed(1)}, Ar ${(g('AI-507') * 0.25).toFixed(1)}), H₂/N₂ ${g('AI-512').toFixed(2)}. ${g('AI-507') > 14 ? 'Inerts are high: open up the purge.' : ''}${Math.abs(g('AI-512') - 2.9) > 0.3 ? ' The ratio is drifting: trim process air.' : ''}` });
      reg(S, SYN);
    },
    step(S, dt) {
      const u = S.u.syn, sg = S.u.sgc, mk = S.u.shf.mk || { H2: 0, N2: 0, CH4: 0, Ar: 0 };
      const P = g('PI-501'), circ = S.pmp['K-401'].run ? 36000 * clamp(g('SI-401') / 10400, 0, 1.2) : 0;
      // make-up actually delivered by the compressor
      const share = sum(mk) > 1 ? (sg.draw || 0) / sum(mk) : 0, inH2 = mk.H2 * share, inN2 = mk.N2 * share, inIn = (mk.CH4 + mk.Ar) * share;
      // loop H/N drifts with the make-up ratio (whatever is in excess accumulates)
      const hold = 9000; // kmol of H2+N2 in the loop
      const cons = u.made || 0; // kmol/h NH3
      const h2c = cons * 1.5, n2c = cons * 0.5, purge = g('FI-508'), vent = 3000 * pos(S, 'PV-517'), off = purge + vent; // both the purge and the flare vent carry loop gas away
      u.nH = (u.nH ?? hold * 0.744) + (inH2 - h2c - off * (1 - u.inert) * 0.744) / 3600 * dt;
      u.nN = (u.nN ?? hold * 0.256) + (inN2 - n2c - off * (1 - u.inert) * 0.256) / 3600 * dt;
      u.nH = Math.max(100, u.nH); u.nN = Math.max(40, u.nN);
      u.hnL = u.nH / u.nN; st('AI-512', clamp(u.hnL, 1, 6));
      // inerts
      const inv = 1200; u.inert = clamp(u.inert + (inIn - off * u.inert) / 3600 / inv * dt, 0.01, 0.5); st('AI-507', u.inert * 100);
      // separator: ammonia left in the recycle gas at the chiller temperature
      const ch = S.pmp['K-512'].run ? pos(S, 'TV-509') : 0;
      st('TI-509', lag(g('TI-509'), 32 - 62 * ch, 90, dt));
      u.y0 = clamp(nh3Psat(g('TI-509')) / Math.max(20, P), 0.01, 0.2);
      // three adiabatic beds with quench between them
      const hn = clamp(u.hnL, 1.5, 6), inert = u.inert;
      st('TI-502', lag(g('TI-502'), 400 - 70 * pos(S, 'TV-502') + ((g('TI-505') || 445) - 445) * 0.35, 30, dt));
      const bed = (tin, yin, k) => { let a = 0, b = 0.35; for (let i = 0; i < 30; i++) { const d = (a + b) / 2, ye = X.nh3Eq(Math.min(tin + 1450 * d, 650), Math.max(P, 20), hn, inert); if (d - k * Math.max(0, ye - yin) > 0) b = d; else a = d; } const d = (a + b) / 2; return [yin + d, tin + 1450 * d]; };
      const kAct = t => u.act * clamp(1 - Math.exp(-2.4 * Math.exp((t - 400) / 32)), 0, 0.97) * clamp(1 - Math.abs(hn - 2.9) * 0.12, 0.4, 1);
      let y = u.y0, t = g('TI-502');
      const [y1, t1] = circ > 0 ? bed(t, y, kAct(t)) : [y, t - 0.5];
      u.beds[0] = lag(u.beds[0] || t1, t1, 40, dt); st('TI-503', u.beds[0]);
      const tq = u.beds[0] - 95 * (S.vlv['TV-515'].stuck ? 1 : pos(S, 'TV-515')) * 1.15; st('TI-516', tq);
      const yq = y1 * (1 - pos(S, 'TV-515') * 0.15) + u.y0 * pos(S, 'TV-515') * 0.15;
      const [y2, t2] = circ > 0 ? bed(tq, yq, kAct(tq)) : [yq, tq - 0.5];
      u.beds[1] = lag(u.beds[1] || t2, t2, 50, dt); st('TI-504', u.beds[1]);
      const t3in = u.beds[1] - 25;
      const [y3, t3] = circ > 0 ? bed(t3in, y2, kAct(t3in) * 0.9) : [y2, t3in - 0.5];
      u.beds[2] = lag(u.beds[2] || t3, t3, 60, dt); st('TI-505', u.beds[2]);
      st('AI-506', lag(g('AI-506'), y3 * 100, 10, dt));
      u.ys = [u.y0, y1, yq, y2, y3]; // for the drawing: ammonia before and after every bed
      if (g('TI-503') > 545) PL.raise('R-501.HOT', 'Converter bed 1 outlet high-high: catalyst damage risk', 1, { live: true, unit: 'syn', crit: true });
      if (circ > 0 && g('TI-503') < 400 && !u.dead) { u.dead = true; PL.raise('R-501.COLD', 'Converter reaction dying: bed 1 below ignition', 1, { unit: 'syn' }); }
      if (u.dead && g('TI-503') > 430) { u.dead = false; PL.clearAlm('R-501.COLD'); }
      // ammonia made and condensed
      u.made = circ * Math.max(0, y3 - u.y0) / (1 + y3);
      const prod = u.made * 17.03 / 1000; // t/h
      // loop pressure: make-up in, consumption and purge out
      const dn = (inH2 + inN2 + inIn) - 2 * u.made - purge - vent;
      st('PI-501', clamp(P + dn / 3600 * dt * 0.012, 20, 200));
      if (P > 168) PL.raise('SYN.PSV', 'Loop safety valve lifting to flare', 1, { live: true, unit: 'syn', crit: true });
      st('FI-508', lag(g('FI-508'), 1400 * vf('FV-508') * clamp(P / 150, 0, 1.4), 3, dt));
      u.h2rec = g('FI-508') * (1 - u.inert) * 0.744 * 0.9; // hydrogen recovery unit returns most of the purged H2 to the feed
      // separator level and product
      const outF = 160 * pos(S, 'LV-510') * clamp(P / 150, 0.3, 1.3);
      st('LI-510', clamp(g('LI-510') + (prod - outF) / 30 * dt * 0.1, 0, 100));
      st('FI-511', lag(g('FI-511'), outF, 3, dt));
      if (g('LI-510') > 88) PL.raise('LI-510.CARRY', 'Separator high-high: liquid ammonia carried to the compressor recycle', 1, { live: true, unit: 'syn', crit: true });
      PL.bal('syn', 'in', 'Make-up H₂ + N₂ + inerts', inH2 * 2.016 + inN2 * 28.01 + inIn * 20, 0);
      PL.bal('syn', 'out', 'Liquid ammonia FI-511', g('FI-511') * 1000, 0); PL.bal('syn', 'out', 'Purge gas FI-508', purge * (u.inert * 22 + (1 - u.inert) * 8.5), 0); PL.bal('syn', 'out', 'Vent to flare', vent * 9, 0);
      PL.balAcc('syn', (prod - g('FI-511')) * 1000 + (dn > 0 ? dn * 8.5 : dn * 8.5), 0);
      PL.bal('syn', 'in', 'Heat of reaction', 0, u.made * 46000 / 3600); PL.bal('syn', 'out', 'Heat recovered (steam + chiller)', 0, u.made * 46000 / 3600 * 0.97);
    },
    faults: [
      { id: 'syn-quench', label: 'Bed 2 quench valve fails open', apply: S => { const v = S.vlv['TV-515']; v.stuck = true; v.pos = 90; } },
      { id: 'syn-chill', label: 'Refrigeration compressor trips', apply: S => { PL.tripPump('K-512', 'high discharge pressure'); } },
      { id: 'syn-purge', label: 'Purge valve sticks shut', apply: S => { const v = S.vlv['FV-508']; v.stuck = true; v.pos = 5; } },
    ],
    g: [
      ['go', 75, 40, 'sgc', 'From compressor'], ['L', '75,54 75,88 256,88', 'g', 'FI-402'], ['v', 6, 98, 'PI-501'], ['c', 6, 142, 'PIC-517'],
      ['col', 256, 60, 80, 420, 'R-501', null], ['t', 346, 56, 'Converter R-501 (3 beds)', 12], ['t', 280, 165, 'Bed 1', 11], ['t', 280, 307, 'Bed 2', 11], ['t', 280, 415, 'Bed 3', 11],
      ['v', 346, 70, 'TI-502'], ['v', 346, 140, 'TI-503'], ['v', 346, 206, 'TI-516'], ['v', 346, 270, 'TI-504'], ['v', 346, 400, 'TI-505'],
      ['L', '160,88 160,345 256,345', 'g'], ['L', '160,222 256,222', 'g'], ['cv', 200, 222, 'TV-502', 'c'], ['c', 6, 202, 'TIC-502'], ['cv', 200, 345, 'TV-515', 'c'], ['c', 6, 316, 'TIC-515'],
      ['L', '296,480 296,524 505,524 505,277', 'g', 'FI-402'], ['v', 360, 470, 'AI-506'], ['hx', 505, 260, 'E-509'], ['t', 440, 264, 'Chiller', 11], ['v', 480, 180, 'TI-509'], ['c', 480, 116, 'TIC-509'],
      ['L', '505,243 505,226 600,226', 'g', 'FI-402'], ['drum', 600, 200, 110, 60, 'LI-510', 'D-510'], ['v', 670, 270, 'LI-510'], ['c', 800, 262, 'LIC-510'],
      ['L', '655,260 655,380 940,380 940,460', 'p', 'FI-511'], ['cv', 830, 380, 'LV-510'], ['go', 935, 474, 'sto', 'To storage'], ['v', 780, 400, 'FI-511'],
      ['L', '710,215 780,215 780,90 940,90', 'g', 'FI-508'], ['ar', 942, 90, 'r'], ['cv', 850, 90, 'FV-508'], ['t', 850, 56, 'Purge to H₂ recovery', 11], ['c', 800, 116, 'FIC-508'], ['v', 800, 176, 'AI-507'], ['v', 800, 220, 'AI-512'],
      ['L', '522,264 545,264 545,470', 'n', 'K-512'], ['comp', 570, 470, 'K-512'], ['L', '594,470 630,470 630,320 560,320 560,252 522,252', 'n', 'K-512'], ['t', 636, 474, 'Ammonia refrigeration loop', 11], ['L', '600,30 75,30 75,54', 'g', 'FI-402'], ['t', 300, 24, 'Recycle gas back to the compressor circulator', 11], ['L', '640,200 640,30 600,30', 'g', 'FI-402'],
    ],
    m: [
      { id: 'R-501', t: 'col', x: 262, z: 50, r: 4.6, h: 34, label: 'Ammonia converter R-501', tags: ['TI-502', 'TI-503', 'TI-504', 'AI-506'], sel: { k: 'ctl', id: 'TIC-502' } },
      { id: 'D-510', t: 'drum', x: 300, z: 90, r: 3, len: 14, lvl: 'LI-510', label: 'Ammonia separator D-510', tags: ['LI-510', 'FI-511'], sel: { k: 'ctl', id: 'LIC-510' } },
      { id: 'K-512', t: 'comp', x: 240, z: 100, p: 'K-512', label: 'Refrigeration compressor K-512', tags: ['TI-509'], sel: { k: 'ctl', id: 'TIC-509' } },
      { id: 'E-509', t: 'cooler', x: 290, z: 40, w: 24, d: 12, label: 'Loop coolers and chiller E-509', tags: ['TI-509'] },
      { id: 'HRU', t: 'col', x: 320, z: 60, r: 2, h: 22, label: 'Hydrogen recovery unit', tags: ['FI-508', 'AI-507'], sel: { k: 'ctl', id: 'FIC-508' } },
    ],
  };

  // ================= 6. STORAGE AND EXPORT =================
  const STO = {
    id: 'sto', tab: 'Storage', name: 'Ammonia storage and ship loading', short: 'STO', hue: '#4f8fd9', pad: [-300, 65, 230, 90],
    blurb: 'Liquid ammonia is stored at −33 °C and just above atmospheric pressure in a double-wall tank. Warm product from the loop flashes when it arrives, so boil-off compressors reliquefy the vapour. Ships load at the jetty through an arm with an emergency release coupling.',
    kpis: ['LI-601', 'PI-602', 'FI-603', 'FI-605', 'LC-SHIP', 'TI-607'],
    pens: ['LI-601', 'PI-602', 'FI-603', 'FI-605', 'LC-SHIP', 'TI-607'],
    init(S, o) {
      const { T, V, P, C, F } = mk('sto');
      S.u.sto = {};
      T('LI-601', { desc: 'Ammonia tank T-601 level', eu: '%', dec: 1, v: o.l601 ?? 55, alm: { h: 90, hh: 95, l: 8 } });
      T('PI-602', { desc: 'Tank pressure', eu: 'mbarg', hi: 200, dec: 0, v: 70, alm: { h: 120, hh: 150, l: 20 } });
      T('FI-603', { desc: 'Boil-off to reliquefaction', eu: 't/h', hi: 20, dec: 1, v: 5 });
      T('FI-605', { desc: 'Ship loading rate', eu: 't/h', hi: 1500, dec: 0, v: o.loading ? 900 : 0 });
      T('LC-SHIP', { desc: 'Gas carrier cargo loaded', eu: '%', dec: 1, v: o.cargo ?? 20 });
      T('TI-607', { desc: 'Product arriving at the tank', eu: '°C', lo: -40, hi: 20, v: -6 });
      V('FV-605', { desc: 'Ship loading valve', pos: o.loading ? 60 : 0, char: 'eq' });
      V('XV-606', { desc: 'Jetty ESD valve', kind: 'xv', stroke: 20, pos: o.loading ? 100 : 0 });
      V('PV-608', { desc: 'Tank relief to flare', pos: 0, stroke: 4 });
      P('K-604A', { desc: 'Boil-off compressor A', rated: 200, run: true, kind: 'comp', partner: 'K-604B' });
      P('K-604B', { desc: 'Boil-off compressor B', rated: 200, kind: 'comp', partner: 'K-604A', auto: true });
      P('P-606A', { desc: 'Loading pump A', rated: 160, run: !!o.loading, partner: 'P-606B' });
      P('P-606B', { desc: 'Loading pump B', rated: 160, partner: 'P-606A' });
      C('FIC-605', { desc: 'Ship loading rate', pv: 'FI-605', out: 'FV-605', sp: o.loading ? 900 : 0, hi: 1500, kp: 0.4, ti: 10, op: o.loading ? 60 : 0, mode: o.loading ? 'AUTO' : 'MAN' });
      C('PIC-608', { desc: 'Tank pressure relief', pv: 'PI-602', out: 'PV-608', sp: 140, hi: 200, kp: 3, ti: 8, dir: -1, op: 0 });
      F('sto-k604', { at: 'K-604', label: 'Check boil-off compressors K-604A/B', dur: 120, act: S => { const p = S.pmp['K-604A']; return p.trip ? 'K-604A tripped on high discharge temperature: the condenser cooling water strainer was blocked. Cleaned it. You can reset and restart.' : 'Both compressors healthy.'; } });
      reg(S, STO);
    },
    step(S, dt) {
      const u = S.u.sto;
      const inP = g('FI-511'); st('TI-607', lag(g('TI-607'), g('TI-509') - 1, 60, dt));
      const flash = inP * clamp((g('TI-607') + 33) * 0.0042 / 1.37, 0, 0.2); // t/h vapour from warm product (cp / latent)
      const np = nrun(S, 'P-606A', 'P-606B');
      const Fl = np && pos(S, 'XV-606') > 0.5 ? 1500 * vf('FV-605') * Math.min(np, 1.4) / 1.4 * 1.4 : 0;
      st('FI-605', lag(g('FI-605'), Fl, 3, dt));
      st('LI-601', clamp(g('LI-601') + (inP - flash - g('FI-605')) / 30000 * 100 / 3600 * dt, 0, 100));
      if (g('LI-601') < 4 && np) ['P-606A', 'P-606B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'tank level low-low'));
      if (g('FI-605') > 10) st('LC-SHIP', Math.min(100, g('LC-SHIP') + g('FI-605') / 38000 * 100 / 3600 * dt));
      if (g('LC-SHIP') >= 98.5 && S.vlv['XV-606'].cmd > 0) { S.vlv['XV-606'].cmd = 0; PL.raise('SHIP.LAHH', 'Gas carrier high-high level: ship ESD stopped loading', 1, { unit: 'sto', trip: true }); }
      const bog = 2.6 + flash + g('FI-605') * 0.004;
      const nk = nrun(S, 'K-604A', 'K-604B');
      if (!nk && S.pmp['K-604B'].auto && !S.pmp['K-604B'].trip && S.pmp['K-604A'].trip) { PL.startPump('K-604B'); PL.log('sys', 'K-604B auto-started on trip of K-604A.'); }
      const cap = nk * 7 * clamp((g('PI-602') - 20) / 50, 0, 1.4);
      st('FI-603', lag(g('FI-603'), Math.min(bog, cap), 4, dt));
      const fl = 30 * pos(S, 'PV-608');
      st('PI-602', clamp(g('PI-602') + (bog - g('FI-603') - fl) * 2.5 * dt / 10, 0, 200));
      if (g('PI-602') > 150) PL.raise('T-601.PSV', 'Ammonia tank relief valves lifting', 1, { live: true, unit: 'sto', crit: true });
      PL.bal('sto', 'in', 'Product from loop FI-511', inP * 1000, 0); PL.bal('sto', 'out', 'Ship loading FI-605', g('FI-605') * 1000, 0); PL.bal('sto', 'out', 'Boil-off reliquefied (returns)', 0, g('FI-603') * 1370 / 3.6);
      PL.balAcc('sto', (inP - flash - g('FI-605')) * 1000, 0);
    },
    faults: [
      { id: 'sto-k604', label: 'Boil-off compressor trips', apply: S => { S.pmp['K-604B'].auto = false; PL.tripPump('K-604A', 'high discharge temperature'); } },
    ],
    g: [
      ['go', 75, 40, 'syn', 'From loop'], ['L', '75,54 75,84 195,84 195,127', 'p', 'FI-511'], ['v', 20, 120, 'TI-607'],
      ['lngt', 160, 110, 260, 330, 'LI-601', 'T-601'], ['v', 200, 460, 'LI-601'], ['v', 328, 460, 'PI-602'],
      ['L', '290,110 290,60 520,60 520,120', 'g', 'FI-603'], ['comp', 540, 140, 'K-604A'], ['comp', 540, 240, 'K-604B'], ['L', '520,140 520,240 516,240', 'g'], ['v', 600, 80, 'FI-603'],
      ['L', '564,140 640,140 640,240 564,240', 'g'], ['L', '640,190 700,190 700,40 75,40', 'p'], ['t', 710, 195, 'Reliquefied back to tank', 11],
      ['L', '420,420 520,420 520,480 600,480', 'p', 'FI-605'], ['pump', 470, 420, 'P-606A'], ['pump', 470, 500, 'P-606B'], ['L', '440,420 440,500 455,500', 'p'], ['L', '485,500 520,500 520,480', 'p'],
      ['cv', 620, 480, 'FV-605', 'l'], ['xv', 680, 480, 'XV-606'], ['L', '600,480 760,480 760,400', 'p', 'FI-605'], ['c', 560, 340, 'FIC-605'], ['v', 720, 300, 'FI-605'],
      ['ship', 760, 400], ['v', 760, 470, 'LC-SHIP'], ['L', '290,110 290,90 420,90', 'f'], ['cv', 360, 90, 'PV-608'], ['t', 425, 95, 'To flare', 11],
    ],
    m: [
      { id: 'T-601', t: 'lngtank', x: -362, z: 66, r: 30, h: 36, lvl: 'LI-601', label: 'Ammonia tank T-601 (−33 °C)', tags: ['LI-601', 'PI-602'], sel: { k: 'tag', id: 'PI-602' } },
      { id: 'K-604', t: 'comp', x: -290, z: 44, p: 'K-604A', label: 'Boil-off compressors K-604A/B', tags: ['FI-603', 'PI-602'], sel: { k: 'pmp', id: 'K-604A' } },
      { id: 'P-606', t: 'pump', x: -300, z: 96, p: 'P-606A', p2: 'P-606B', label: 'Loading pumps P-606A/B', tags: ['FI-605'] },
      { id: 'JETTY', t: 'jetty', x: -250, z: 200, label: 'Ammonia jetty', tags: ['FI-605'], sel: { k: 'ctl', id: 'FIC-605' } },
      { id: 'SHIP', t: 'ship', x: -250, z: 228, cargo: 'LC-SHIP', cap: 100, label: 'Refrigerated gas carrier', tags: ['LC-SHIP', 'FI-605'], sel: { k: 'ctl', id: 'FIC-605' } },
    ],
  };

  // ================= 7. STEAM AND UTILITIES =================
  const UTL = {
    id: 'utl', main: [155, 115, 330, 330], tab: 'Steam', name: 'Steam system and utilities', short: 'UTL', hue: '#8a95a6', pad: [-205, -70, 110, 90],
    blurb: 'The reformer\'s waste heat boiler raises 120 bar steam in a big drum; an auxiliary boiler tops it up. That steam drives the syngas compressor and feeds the reformer. Drum level is held by a three-element controller because of shrink and swell: lose the drum level and the whole front end trips.',
    kpis: ['PI-701', 'LI-702', 'FI-703', 'FI-704', 'FI-708', 'TI-706'],
    pens: ['PI-701', 'LI-702', 'FI-703', 'FI-708', 'FI-704', 'TI-706'],
    init(S, o) {
      const { T, V, P, C, F } = mk('utl');
      S.u.utl = { inv: 50, ltOff: 0, aux: 'run' };
      T('PI-701', { desc: 'HP steam header', eu: 'barg', hi: 140, dec: 1, v: 118, alm: { l: 108, ll: 100, h: 126 } });
      T('LI-702', { desc: 'Steam drum level', eu: '%', v: 50, alm: { l: 30, ll: 15, h: 70, hh: 85 } });
      T('FI-703', { desc: 'Steam from the waste heat boiler', eu: 't/h', hi: 400, dec: 0, v: 180 });
      T('FI-704', { desc: 'Auxiliary boiler steam', eu: 't/h', hi: 200, dec: 0, v: 40 });
      T('TI-706', { desc: 'HP steam superheat temperature', eu: '°C', hi: 600, v: 510, alm: { h: 530, hh: 545 } });
      T('FI-708', { desc: 'Boiler feedwater to drum', eu: 't/h', hi: 400, dec: 0, v: 180 });
      T('JI-710', { desc: 'Power import', eu: 'MW', hi: 40, dec: 1, v: 9 });
      V('FV-704', { desc: 'Auxiliary boiler firing', char: 'eq', pos: 45 });
      V('FV-708', { desc: 'Feedwater control valve', char: 'eq', pos: 60, stroke: 6 });
      V('TV-706', { desc: 'Attemperator spray', pos: 30 });
      P('P-707A', { drv: 'Steam turbine', desc: 'Boiler feedwater pump A (turbine)', rated: 400, run: true, partner: 'P-707B' });
      P('P-707B', { desc: 'Boiler feedwater pump B (motor)', rated: 400, partner: 'P-707A', auto: o.bfwAuto ?? true });
      C('PIC-701', { desc: 'HP header pressure (aux boiler firing)', pv: 'PI-701', out: 'FV-704', sp: 118, hi: 140, kp: 1.5, ti: 60, op: 45 });
      C('FIC-708', { drv: ['P-707A', 'P-707B'], desc: 'Feedwater flow', pv: 'FI-708', out: 'FV-708', sp: 180, hi: 400, kp: 0.3, ti: 6, op: 60, mode: 'CAS', from: 'LIC-702', cas: () => { const c = PL.S.ctl['LIC-702']; return clamp(g('FI-703') + (c.op - 50) * 3, 0, 400); } });
      C('LIC-702', { desc: 'Drum level (three-element: trims feedwater)', pv: 'LI-702', sp: 50, kp: 1.2, ti: 200, op: 50 });
      C('TIC-706', { desc: 'Superheat temperature (attemperator)', pv: 'TI-706', out: 'TV-706', sp: 510, hi: 600, kp: 1, ti: 40, dir: -1, op: 30 });
      F('utl-glass', { at: 'D-702', label: 'Check the drum level against the gauge glass', dur: 150, act: S => { const u = S.u.utl; const real = u.inv; if (Math.abs(u.ltOff) > 3) { const o = u.ltOff; u.ltOff = 0; return `Gauge glass shows ${real.toFixed(0)} %, transmitter showed ${(real + o).toFixed(0)} %. The transmitter impulse line had a gas pocket. Vented it; reading true again.`; } return `Gauge glass ${real.toFixed(0)} %, matches the transmitter.`; } });
      F('utl-bfw', { at: 'P-707', label: 'Check the feedwater pumps', dur: 120, act: S => { const p = S.pmp['P-707A']; return p.trip ? `P-707A turbine tripped: ${p.tripWhy}. Reset is possible.` : 'Both feedwater pumps healthy.'; } });
      reg(S, UTL);
    },
    step(S, dt) {
      const u = S.u.utl, r = S.u.ref;
      const whb = (r.whb + r.conv * 0.6) * 3600 / (X.hv(118, 510) - X.hl(105)); // t/h... (kW→kJ/h / kJ/kg = kg/h)
      st('FI-703', lag(g('FI-703'), whb / 1000, 8, dt));
      PL.hold('PIC-701', S.vlv['FV-704'].force === 0 ? (u.auxP > 0 ? 'B-704 is purging, the fuel valve is shut' : 'B-704 is tripped, the fuel valve is shut') : null, true);
      const auxOn = vf('FV-704');
      if (u.auxP > 0) { u.auxP -= dt; if (u.auxP <= 0) { S.vlv['FV-704'].force = null; S.ctl['PIC-701'].mode = 'MAN'; S.ctl['PIC-701'].op = 15; PL.clearAlm('B-704.TRIP'); PL.log('sys', 'B-704 purge complete, burners lit at low fire. PIC-701 is in MAN: raise it.'); } }
      st('FI-704', lag(g('FI-704'), 160 * auxOn, 25, dt));
      const demand = g('FI-105') + g('FI-408') + 32 + 10 * nrun(S, 'P-707A');
      const supply = g('FI-703') + g('FI-704');
      const dP = (supply - demand) / 60 * dt;
      st('PI-701', clamp(g('PI-701') + dP, 0, 140));
      // drum: real inventory and the level the transmitter sees (swell when pressure falls or steaming rises)
      const nb = nrun(S, 'P-707A', 'P-707B');
      if (!nb && S.pmp['P-707B'].auto && !S.pmp['P-707B'].trip) { PL.startPump('P-707B'); PL.log('sys', 'P-707B auto-started on trip of P-707A.'); }
      st('FI-708', lag(g('FI-708'), nb ? 420 * vf('FV-708') * Math.min(nb, 1.1) / 0.73 * 0.55 : 0, 3, dt));
      u.inv = clamp(u.inv + (g('FI-708') - g('FI-703')) / 3600 * dt * 4, 0, 100);
      const swell = -dP / dt * 6 + (g('FI-703') - (u.fPrev ?? g('FI-703'))) * 0.6; u.fPrev = g('FI-703');
      u.sw = lag(u.sw || 0, clamp(swell, -15, 15), 20, dt);
      st('LI-702', clamp(u.inv + u.sw + u.ltOff, 0, 100));
      if (!r.trip && u.inv + u.sw < 15) frontTrip(S, 'steam drum level low-low');
      st('TI-706', lag(g('TI-706'), 540 - 60 * pos(S, 'TV-706') + (r.T2 - 1000) * 0.05, 30, dt));
      st('JI-710', lag(g('JI-710'), 7 + nb * 1.2 + nrun(S, 'P-307A', 'P-307B') * 0.6 + (S.pmp['K-512'].run ? 0 : -3), 5, dt));
      PL.bal('utl', 'in', 'WHB + coils (from reformers)', g('FI-703') * 1000, (r.whb + r.conv * 0.6)); PL.bal('utl', 'in', 'Aux boiler FI-704', g('FI-704') * 1000, g('FI-704') * 1000 * (X.hv(118, 510) - X.hl(105)) / 3600);
      PL.bal('utl', 'out', 'Process steam FI-105', g('FI-105') * 1000, 0); PL.bal('utl', 'out', 'Compressor turbine FI-408', g('FI-408') * 1000, 0); PL.bal('utl', 'out', 'Other users', (demand - g('FI-105') - g('FI-408')) * 1000, 0);
      PL.balAcc('utl', (supply - demand) * 1000, 0);
    },
    faults: [
      { id: 'utl-bfw', label: 'Feedwater pump A trips', apply: S => { S.pmp['P-707B'].auto = false; PL.tripPump('P-707A', 'turbine overspeed'); } },
      { id: 'utl-lt', label: 'Drum level transmitter reads high', apply: S => { S.u.utl.ltOff = 12; } },
      { id: 'utl-aux', label: 'Auxiliary boiler flame failure', apply: S => { const v = S.vlv['FV-704']; v.force = 0; PL.raise('B-704.TRIP', 'Auxiliary boiler B-704 flame failure trip', 1, { unit: 'utl', trip: true }); setTimeout(() => {}, 0); } },
    ],
    eqActions: {
      'B-704': [{ label: 'Purge and relight auxiliary boiler', fn: S => { const v = S.vlv['FV-704']; if (v.force == null) return 'The boiler is firing.'; if (S.u.utl.auxP > 0) return 'Purge already running.'; S.u.utl.auxP = 60; PL.ack('B-704.TRIP'); S.ctl['PIC-701'].mode = 'MAN'; S.ctl['PIC-701'].op = 0; return 'Purge started: one minute of air through the furnace, then the burners light at low fire. PIC-701 stays in MAN: raise it once they are lit.'; } }],
    },
    g: [
      ['t', 20, 40, 'From reformer WHB and coils', 12], ['L', '20,70 200,70 200,120', 's', 'FI-703'], ['v', 20, 90, 'FI-703'],
      ['drum', 160, 120, 200, 70, 'LI-702', 'D-702'], ['v', 380, 120, 'LI-702'], ['c', 380, 170, 'LIC-702'],
      ['L', '260,120 260,40 640,40 640,120', 's', 'FI-703'], ['v', 660, 40, 'PI-701'], ['c', 660, 82, 'PIC-701'], ['v', 660, 143, 'TI-706'], ['cv', 560, 40, 'TV-706'], ['c', 500, 60, 'TIC-706'],
      ['L', '640,120 640,200 940,200', 's', 'FI-705'], ['t', 820, 190, 'HP steam to users', 12], ['ar', 942, 200, 'r'],
      ['boiler', 700, 280, 160, 180, 'B-704'], ['L', '780,280 780,240 640,240 640,200', 's', 'FI-704'], ['cv', 620, 420, 'FV-704', 'c'], ['L', '560,420 700,420', 'f'], ['t', 540, 415, 'Fuel', 11], ['v', 880, 300, 'FI-704'],
      ['L', '40,420 300,420 300,190', 'w', 'FI-708'], ['pump', 120, 420, 'P-707A'], ['pump', 120, 500, 'P-707B'], ['L', '90,420 90,500 105,500', 'w'], ['L', '135,500 170,500 170,420', 'w'],
      ['cv', 230, 420, 'FV-708'], ['c', 200, 300, 'FIC-708'], ['v', 330, 440, 'FI-708'], ['t', 20, 400, 'Feedwater', 12], ['t', 360, 520, 'Three-element: feedwater follows steam flow, level trims it', 12],
    ],
    m: [
      { id: 'D-702', t: 'drum', x: -200, z: -96, r: 2.6, len: 16, lvl: 'LI-702', label: 'Steam drum D-702', tags: ['LI-702', 'PI-701'], sel: { k: 'ctl', id: 'LIC-702' } },
      { id: 'B-704', t: 'boiler', x: -175, z: -60, w: 20, d: 16, h: 22, label: 'Auxiliary boiler B-704', tags: ['FI-704', 'PI-701'], sel: { k: 'ctl', id: 'PIC-701' } },
      { id: 'STK-704', t: 'stack', x: -190, z: -40, r: 2.2, h: 42, label: 'Aux boiler stack', tags: ['FI-704'] },
      { id: 'P-707', t: 'pump', x: -225, z: -60, p: 'P-707A', p2: 'P-707B', label: 'Feedwater pumps P-707A/B', tags: ['FI-708'] },
      { id: 'FLARE', t: 'flare', x: -215, z: -235, h: 90, label: 'Flare stack', tags: ['FI-508'] },
    ],
  };

  PL.UNITS.push(FDS, REF, SHF, SGC, SYN, STO, UTL);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -20, z: -150, w: 30, d: 18, h: 9, col: 0xe8e2d4, label: 'Control room' };
  PL.MAP = {
    id: 'nh3', name: 'Northgate Ammonia', allUnit: 'utl',
    history: {
      steps: [{ bump: ['TIC-201', -6] }, { bump: ['FIC-508', 80], wait: 300 }, { bump: ['TIC-509', 2], wait: 240 }, { undo: true, wait: 400 }],
      log: [[-1100, 'op', 'Night shift: TIC-201 reformer outlet SP down 6 °C after a tube-wall alarm on row 4'], [-950, 'radio', 'Field: reformer peephole round done, tubes even'], [-840, 'op', 'Night shift: FIC-508 purge raised 80 kmol/h, inerts creeping'], [-700, 'op', 'Night shift: TIC-509 chiller SP up 2 °C during a refrigeration compressor check'], [-500, 'op', 'Night shift: setpoints back to normal']],
    },
    bms: S => S.u.ref.trip ? ['TRIPPED', false] : ['FIRING', true],
    ovsum: [['FI-511', 'Ammonia made'], ['PI-501', 'Loop pressure'], ['XI-106', 'Steam / carbon'], ['AI-507', 'Loop inerts']],
    ovpens: ['FI-101', 'TI-201', 'AI-209', 'TI-311', 'AI-407', 'PI-501', 'FI-511'],
    ovlabel: { 'LC-SHIP': 'Gas carrier cargo', 'FI-101': 'Natural gas feed', 'XI-106': 'Steam to carbon', 'FI-105': 'Process steam', 'TI-201': 'Primary outlet', 'AI-203': 'Methane slip, primary', 'TI-202': 'Hottest tube wall', 'AI-303': 'CO after HT shift', 'AI-305': 'CO after LT shift', 'TI-311': 'Methanator outlet', 'SI-401': 'String speed', 'FI-402': 'Make-up gas', 'AI-506': 'NH₃ at converter out', 'AI-507': 'Inerts in loop gas', 'LI-601': 'NH₃ tank T-601', 'FI-703': 'Waste heat steam' },
    cargo: { tag: 'LC-SHIP', flow: 'FI-605', cap: 38000, unit: 't' },
    tdef: { charts: [['TI-201', 'TI-202', 'AI-203', 'TI-208', 'AI-209'], ['AI-305', 'AI-308', 'TI-311', 'AI-312', 'AI-407'], ['PI-501', 'TI-503', 'TI-504', 'AI-506', 'AI-507'], ['PI-701', 'LI-702', 'FI-703', 'FI-708', 'FI-511']], stars: ['FI-511', 'PI-501', 'XI-106', 'TI-202', 'AI-209', 'TI-311', 'AI-407', 'AI-507', 'LI-702', 'PI-701', 'LI-601', 'XI-405'] },
  };
})();
