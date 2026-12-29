/* Portline plant models. Each unit: init (registers tags, valves, pumps, controllers, equipment, field jobs), step (physics),
   g (schematic for the control screen, 1000x560), m (3D layout in metres), faults. */
(() => {
  const { clamp, lag } = PL;
  const mk = u => ({
    T: (id, o) => PL.tag(id, Object.assign({ unit: u }, o)),
    V: (id, o) => PL.valve(id, Object.assign({ unit: u }, o)),
    P: (id, o) => PL.pump(id, Object.assign({ unit: u }, o)),
    C: (id, o) => PL.ctl(id, Object.assign({ unit: u }, o)),
    F: (id, o) => PL.field(id, Object.assign({ unit: u }, o)),
  });
  const g = id => PL.get(id), st = (id, v) => PL.set(id, v);
  const pos = (S, id) => S.vlv[id].pos / 100;
  const run = (S, ...ids) => ids.some(i => S.pmp[i].run);
  const reg = (S, u) => u.m.forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));

  // ================= 1. TANK TERMINAL =================
  const TT = {
    id: 'tt', name: 'Tank terminal', short: 'TT', hue: '#2f7fd1',
    blurb: 'A crude tanker sits at the jetty. You unload it through a loading arm into three floating-roof tanks while transfer pumps feed the refinery. Overfill protection, line surge and switching tanks mid-transfer are the hazards.',
    kpis: ['TT-SHIP', 'FI-101', 'LI-111', 'LI-112', 'LI-113', 'FI-120'],
    pens: ['FI-101', 'PI-101', 'LI-111', 'LI-112', 'LI-113', 'FI-120'],
    init(S, o) {
      const { T, V, P, C, F } = mk('tt');
      const u = S.u.tt = { L: [o.ttL1 ?? 40, o.ttL2 ?? 70, o.ttL3 ?? 25], spill: 0 };
      T('TT-SHIP', { desc: 'Tanker cargo remaining', eu: 'm³', hi: 12000, v: o.cargo ?? 9000, dec: 0 });
      T('FI-101', { desc: 'Jetty unloading flow', eu: 'm³/h', hi: 3000, dec: 0 });
      T('PI-101', { desc: 'Loading arm pressure', eu: 'barg', hi: 16, v: 0.3, alm: { h: 10, hh: 12 } });
      [1, 2, 3].forEach(i => T('LI-11' + i, { desc: `Tank T-10${i} level`, eu: '%', v: u.L[i - 1], alm: { h: 85, hh: 92, l: 8 } }));
      T('FI-120', { desc: 'Crude transfer to crude unit', eu: 'm³/h', hi: 600, dec: 0, v: 300, alm: { l: 150 } });
      V('FV-101', { desc: 'Unloading flow control valve', stroke: 20 });
      V('XV-101', { desc: 'Jetty emergency shutdown valve', kind: 'xv', stroke: 25 });
      [1, 2, 3].forEach(i => V('XV-11' + i, { desc: `T-10${i} inlet valve`, kind: 'xv', stroke: 40 }));
      [1, 2, 3].forEach(i => V('XV-12' + i, { desc: `T-10${i} outlet valve`, kind: 'xv', stroke: 40, pos: i === (o.ttSuction ?? 2) ? 100 : 0 }));
      V('FV-120', { desc: 'Crude transfer flow valve', pos: o.cduCold ? 0 : 66 });
      P('SP-1', { desc: 'Tanker cargo pumps', rated: 420, kind: 'ship' });
      P('P-120A', { desc: 'Crude transfer pump A', rated: 95, run: true, partner: 'P-120B' });
      P('P-120B', { desc: 'Crude transfer pump B', rated: 95, partner: 'P-120A', auto: true });
      C('FIC-101', { desc: 'Unloading flow', pv: 'FI-101', out: 'FV-101', sp: 1800, hi: 3000, kp: 0.25, ti: 12, mode: 'MAN', op: 0, track: false });
      C('FIC-120', { drv: ['P-120A', 'P-120B'], desc: 'Crude transfer flow', pv: 'FI-120', out: 'FV-120', sp: 300, hi: 600, kp: 0.4, ti: 8, op: o.cduCold ? 0 : 66, mode: o.cduCold ? 'MAN' : 'AUTO', track: false });
      [1, 2, 3].forEach(i => F('tt-dip' + i, { at: 'T-10' + i, label: `Hand-dip tank T-10${i}`, dur: 90, act: S => `T-10${i} hand dip reads ${S.u.tt.L[i - 1].toFixed(1)} %. Transmitter shows ${g('LI-11' + i).toFixed(1)} %.` }));
      F('tt-arm', { at: 'JETTY', label: 'Inspect the loading arm', dur: 60, act: S => `Loading arm checked. Swivels dry, no drips. Local gauge ${g('PI-101').toFixed(1)} bar.` });
      F('tt-lt', { at: 'T-102', label: 'Inspect and reset level transmitters', dur: 180, act: S => { const f = ['LI-111', 'LI-112', 'LI-113'].filter(i => S.tags[i].frozen); f.forEach(i => S.tags[i].frozen = false); return f.length ? `Found ${f.join(', ')} frozen: the radar head was iced over. Cleaned and reset, reading live again.` : 'All three radar transmitters look healthy.'; } });
      reg(S, TT);
    },
    step(S, dt) {
      const u = S.u.tt;
      const xv = pos(S, 'XV-101'), fv = pos(S, 'FV-101');
      const op = [1, 2, 3].map(i => pos(S, 'XV-11' + i)); const path = Math.min(1, op[0] + op[1] + op[2]);
      const sp = S.pmp['SP-1']; const pumping = sp.run && g('TT-SHIP') > 0;
      const k = xv * path * fv;
      u.spd = lag(u.spd || 0, pumping ? 1 : 0, 40, dt);
      const F = 2600 * k * u.spd;
      sp.load = F / 2600;
      st('FI-101', lag(g('FI-101'), F, 3, dt));
      const way = xv * path, dx = (way - (u.way0 ?? way)) / dt; u.way0 = way; // any valve that shuts the way to the tanks gives the surge, also a tank valve
      u.surge = lag(u.surge || 0, Math.max(0, -dx) * (g('FI-101') / 2600) * 150, 4, dt);
      st('PI-101', lag(g('PI-101'), 0.3 + u.spd * (1.5 + 9 * (1 - k) ** 2) + u.surge, 2, dt));
      if (pumping && g('PI-101') >= 12) { PL.tripPump('SP-1', 'high loading-arm pressure (blocked line)'); }
      const so = op[0] + op[1] + op[2];
      const sx = [1, 2, 3].map(i => pos(S, 'XV-12' + i)), ss = sx[0] + sx[1] + sx[2];
      const pr = run(S, 'P-120A', 'P-120B');
      let F120 = pr && ss > 0.05 ? 450 * pos(S, 'FV-120') * Math.min(1, ss) : 0;
      S.pmp['P-120A'].load = S.pmp['P-120B'].load = F120 / 450;
      st('FI-120', lag(g('FI-120'), F120, 2, dt));
      for (let i = 0; i < 3; i++) {
        const fin = so > 0 ? g('FI-101') * op[i] / so : 0;
        const fout = ss > 0 ? g('FI-120') * sx[i] / ss : 0;
        u.L[i] = clamp(u.L[i] + (fin - fout) / 6000 * 100 / 3600 * dt, 0, 101);
        st('LI-11' + (i + 1), u.L[i]);
        if (u.L[i] >= 95 && pos(S, 'XV-101') > 0) { S.vlv['XV-101'].cmd = 0; if (S.pmp['SP-1'].run) { PL.stopPump('SP-1'); PL.log('radio', 'Ship: your ESD signal reached us, cargo pumps are stopped.', 'Ship'); } PL.raise('LSHH-11' + (i + 1), `T-10${i + 1} independent high-high level: jetty ESD closed`, 1, { unit: 'tt', trip: true, crit: true }); }
        if (u.L[i] < 93) PL.clearAlm('LSHH-11' + (i + 1));
        if (u.L[i] >= 100 && fin > 0) { u.spill += fin / 3600 * dt; PL.raise('T-10' + (i + 1) + '.SPILL', `T-10${i + 1} overfilled: crude in the bund`, 1, { live: true, unit: 'tt', crit: true }); }
        if (sx[i] > 0.5 && u.L[i] < 3 && pr) ['P-120A', 'P-120B'].forEach(p => S.pmp[p].run && PL.tripPump(p, `low suction level in T-10${i + 1}`));
      }
      if (pumping) st('TT-SHIP', Math.max(0, g('TT-SHIP') - g('FI-101') / 3600 * dt));
      if (sp.run && g('TT-SHIP') <= 0) { sp.run = false; PL.log('radio', 'Cargo pumps stopped, tanks stripped. Tanker is empty.', 'Tanker'); }
    },
    faults: [
      { id: 'tt-lt', label: 'T-102 level transmitter freezes', apply: S => { S.tags['LI-112'].frozen = true; } },
      { id: 'tt-p120', label: 'Crude transfer pump A trips', apply: S => PL.tripPump('P-120A', 'motor overload') },
    ],
    g: [
      ['ship', 20, 380], ['t', 100, 470, 'Tanker at jetty'], ['v', 20, 250, 'TT-SHIP'],
      ['pump', 150, 360, 'SP-1'],
      ['L', '150,345 150,300 380,300 380,70 760,70', 'p', 'FI-101'],
      ['v', 180, 200, 'PI-101'],
      ['cv', 240, 300, 'FV-101', 'l'], ['xv', 320, 300, 'XV-101'], ['c', 200, 315, 'FIC-101'],
      ...[0, 1, 2].flatMap(i => {
        const x = 430 + i * 140;
        return [['L', `${x + 50},70 ${x + 50},120`, 'p'], ['xv', x + 50, 92, 'XV-11' + (i + 1)], ['tank', x, 120, 100, 170, 'LI-11' + (i + 1), 'T-10' + (i + 1)],
          ['L', `${x + 50},290 ${x + 50},380`, 'p'], ['xv', x + 50, 330, 'XV-12' + (i + 1)], ['v', x + 2, 395, 'LI-11' + (i + 1)]];
      }),
      ['L', '480,380 860,380', 'p', 'FI-120'], ['L', '860,380 860,350', 'p'], ['L', '840,380 840,460 860,460', 'p'],
      ['pump', 880, 350, 'P-120A'], ['pump', 880, 460, 'P-120B'],
      ['L', '895,335 935,335 935,164', 'p', 'FI-120'], ['L', '895,445 935,445 935,335', 'p'],
      ['cv', 935, 260, 'FV-120'], ['c', 700, 470, 'FIC-120'], ['go', 922, 150, 'cdu', 'Crude unit'],
    ],
    m: [
      { id: 'JETTY', t: 'jetty', x: -250, z: 200, label: 'Jetty and loading arm', tags: ['PI-101', 'FI-101'], sel: { k: 'ctl', id: 'FIC-101' } },
      { id: 'SHIP', t: 'ship', x: -250, z: 228, label: 'Crude tanker', tags: ['TT-SHIP', 'FI-101'], sel: { k: 'pmp', id: 'SP-1' } },
      { id: 'T-101', t: 'tank', x: -330, z: 80, r: 20, h: 22, lvl: 'LI-111', label: 'Tank T-101', tags: ['LI-111'] },
      { id: 'T-102', t: 'tank', x: -270, z: 80, r: 20, h: 22, lvl: 'LI-112', label: 'Tank T-102', tags: ['LI-112'] },
      { id: 'T-103', t: 'tank', x: -210, z: 80, r: 20, h: 22, lvl: 'LI-113', label: 'Tank T-103', tags: ['LI-113'] },
      { id: 'P-120', t: 'pump', x: -170, z: 30, p: 'P-120A', p2: 'P-120B', label: 'Transfer pumps P-120A/B', tags: ['FI-120'] },
    ],
  };

  // ================= 2. CRUDE DISTILLATION =================
  const CDU = {
    id: 'cdu', name: 'Crude distillation', short: 'CDU', hue: '#d9622b',
    blurb: 'Crude is heated to about 355 °C in a fired heater and flashed into a 45 m column that splits it into naphtha, kerosene, diesel and residue. You run the burner management system, column pressure, reflux and product quality.',
    kpis: ['FI-201', 'TI-201', 'TI-202', 'TI-204', 'AI-205', 'PI-207'],
    pens: ['TI-201', 'TI-202', 'FI-201', 'TI-204', 'AI-205', 'PI-207'],
    init(S, o) {
      const { T, V, P, C, F } = mk('cdu');
      const cold = !!o.cduCold;
      const u = S.u.cdu = { bms: cold ? 'off' : 'fire', purge: 0, light: 0, cw: 0, fuel: 1, Tbot: cold ? 20 : 340, lowT: 0, seal: false };
      T('LI-200', { desc: 'Feed surge drum D-200 level', eu: '%', v: 50, alm: { h: 85, l: 20, ll: 8 } });
      T('FI-201', { desc: 'Furnace coil flow', eu: 'm³/h', hi: 600, dec: 0, v: cold ? 0 : 300, alm: { l: 180, ll: 120 } });
      T('TI-201', { desc: 'Furnace coil outlet temperature', eu: '°C', hi: 450, dec: 0, v: cold ? 20 : 355, alm: { h: 372, hh: 390 } });
      T('TI-202', { desc: 'Furnace tube skin temperature', eu: '°C', hi: 700, dec: 0, v: cold ? 20 : 480, alm: { h: 540, hh: 580 } });
      T('PI-203', { desc: 'Burner fuel gas pressure', eu: 'barg', hi: 4, dec: 2, v: cold ? 0 : 1.8 });
      T('TI-204', { desc: 'Column top temperature', eu: '°C', hi: 250, dec: 1, v: cold ? 20 : 135, alm: cold ? null : { h: 150, l: 118 } });
      T('FI-204', { desc: 'Reflux flow', eu: 'm³/h', hi: 200, dec: 0, v: 90 });
      T('AI-205', { desc: 'Naphtha end point (analyser)', eu: '°C', hi: 250, dec: 1, v: 160, alm: cold ? null : { h: 172, l: 148 } });
      T('LI-206', { desc: 'Overhead drum D-201 level', eu: '%', v: 50, alm: { h: 80, hh: 92, l: 20, ll: 8 } });
      T('FI-206', { desc: 'Naphtha product flow', eu: 'm³/h', hi: 120, dec: 0, v: 54 });
      T('PI-207', { desc: 'Column top pressure', eu: 'barg', hi: 4, dec: 2, v: 1, alm: { h: 1.8, hh: 2.3 } });
      T('LI-208', { desc: 'Column bottoms level', eu: '%', v: 50, alm: { h: 85, l: 15, ll: 5 } });
      T('FI-208', { desc: 'Residue flow', eu: 'm³/h', hi: 260, dec: 0, v: 126 });
      T('FI-209', { desc: 'Kerosene draw', eu: 'm³/h', hi: 120, dec: 0, v: 45 });
      T('FI-210', { desc: 'Diesel draw', eu: 'm³/h', hi: 160, dec: 0, v: 75 });
      T('FI-211', { desc: 'Sour water to stripper', eu: 'm³/h', hi: 30, dec: 1, v: 9 });
      T('FI-212', { desc: 'Off-gas to amine unit', eu: 'kNm³/h', hi: 15, dec: 1, v: 6 });
      T('FI-FLR', { desc: 'Flow to flare', eu: 't/h', hi: 40, dec: 1, unit: 'all', alm: { h: 5, hh: 15 } });
      P('P-201A', { desc: 'Furnace charge pump A', rated: 160, run: !cold, partner: 'P-201B' });
      P('P-201B', { desc: 'Furnace charge pump B', rated: 160, partner: 'P-201A', auto: !o.noAuto201 });
      P('P-203', { desc: 'Reflux pump', rated: 45, run: !cold });
      P('K-201', { desc: 'Furnace combustion air fan', rated: 55, run: !cold, kind: 'blower' });
      P('P-208', { desc: 'Residue pump', rated: 70, run: !cold });
      V('FV-201', { desc: 'Coil flow valve', pos: cold ? 0 : 60 });
      V('FV-202', { desc: 'Fuel gas valve', pos: cold ? 0 : 60, stroke: 8 });
      V('FV-204', { desc: 'Reflux valve', pos: 50 });
      V('FV-206', { desc: 'Naphtha draw valve', pos: 45 });
      V('FV-207', { desc: 'Column pressure valve', pos: 52 });
      V('FV-208', { desc: 'Residue valve', pos: 48 });
      C('FIC-201', { drv: ['P-201A', 'P-201B'], desc: 'Furnace coil flow', pv: 'FI-201', out: 'FV-201', sp: 300, hi: 600, kp: 0.4, ti: 8, op: cold ? 0 : 60, mode: cold ? 'MAN' : 'AUTO', track: false });
      C('TIC-201', { desc: 'Coil outlet temperature', pv: 'TI-201', out: 'FV-202', sp: 355, hi: 450, kp: 1.2, ti: 90, op: cold ? 0 : 60, mode: cold ? 'MAN' : 'AUTO' });
      C('FIC-204', { drv: ['P-203'], desc: 'Reflux flow (set by TIC-204 in CAS)', pv: 'FI-204', out: 'FV-204', sp: 90, hi: 200, kp: 0.4, ti: 8, op: 50, mode: 'CAS', from: 'TIC-204', cas: () => S.ctl['TIC-204'].op * 1.8 });
      C('TIC-204', { desc: 'Column top temperature (master of FIC-204)', pv: 'TI-204', sp: 135, hi: 250, kp: 1.2, ti: 80, dir: -1, op: 50, mode: cold ? 'MAN' : 'AUTO' });
      C('LIC-206', { desc: 'Overhead drum level', pv: 'LI-206', out: 'FV-206', sp: 50, kp: 5, ti: 400, dir: -1, op: 45 });
      C('PIC-207', { desc: 'Column pressure', pv: 'PI-207', out: 'FV-207', sp: 1, hi: 4, kp: 2, ti: 30, dir: -1, op: 52 });
      C('LIC-208', { desc: 'Bottoms level', pv: 'LI-208', out: 'FV-208', sp: 50, kp: 5, ti: 400, dir: -1, op: 48 });
      F('cdu-pilot', { at: 'H-201', label: 'Light pilot burners on H-201', dur: 120, act: S => { const u = S.u.cdu; if (u.bms !== 'ready') return `Can't light pilots: burner management says ${u.bms.toUpperCase()}. Purge has to finish first.`; u.bms = 'pilot'; PL.log('sys', 'H-201 pilots proven. Main burners can be lit from the DCS.'); return 'All 8 pilots lit, flame scanners see them. You can light the mains.'; } });
      F('cdu-peep', { at: 'H-201', label: 'Look through the furnace peepholes', dur: 60, act: S => { const sk = g('TI-202'); if (S.u.cdu.bms !== 'fire') return 'Firebox is dark. Tubes look normal.'; return sk > 540 ? `Tubes glowing bright cherry red low in the radiant section, flames licking the tubes. Skin is about ${sk.toFixed(0)} °C. Get flow in or fire down.` : `Flames short and blue, tubes dull red, no impingement. Looks healthy.`; } });
      F('cdu-p201', { at: 'P-201', label: 'Check charge pumps P-201A/B', dur: 75, act: S => S.pmp['P-201A'].fault ? 'P-201A has a smoking mechanical seal and the motor tripped on overload. Isolated it and called maintenance; B is your pump now.' : 'Both charge pumps fine: no leaks, normal noise, bearings warm not hot.' });
      F('cdu-cw', { at: 'C-201', label: 'Check overhead condenser cooling water', dur: 120, act: S => { if (S.u.cdu.cw) { S.u.cdu.cw = 0; return 'Found the cooling water return valve on the overhead condensers half shut after maintenance. Opened it fully. Pressure should come down.'; } return 'Cooling water supply 4.1 bar, return warm but normal. Fans running.'; } });
      reg(S, CDU);
    },
    step(S, dt) {
      const u = S.u.cdu;
      // feed surge drum
      const pr = run(S, 'P-201A', 'P-201B');
      const F = pr && g('LI-200') > 2 ? 500 * pos(S, 'FV-201') : 0;
      st('FI-201', lag(g('FI-201'), F, F < g('FI-201') ? 6 : 2, dt));
      S.pmp['P-201A'].load = S.pmp['P-201B'].load = F / 500;
      st('LI-200', clamp(g('LI-200') + (g('FI-120') - g('FI-201')) / 150 * 100 / 3600 * dt, 0, 100));
      if (g('LI-200') <= 1 && pr) ['P-201A', 'P-201B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'feed drum empty'));
      // burner management
      const tic = S.ctl['TIC-201'];
      const air = S.pmp['K-201'].run;
      if (u.bms === 'purge' && (!air || g('FI-201') < 120)) { u.bms = 'off'; PL.log('sys', `H-201 purge stopped: ${air ? 'coil flow lost' : 'combustion air fan stopped'}. Start it again from zero.`); }
      if ((u.bms === 'ready' || u.bms === 'pilot') && !air) { u.bms = 'off'; PL.log('sys', 'H-201 light-off cancelled: combustion air fan stopped. Purge again.'); }
      if (u.bms === 'purge') { u.purge -= dt; if (u.purge <= 0) { u.bms = 'ready'; PL.log('sys', 'H-201 purge complete. The pilots can be lit now.'); } }
      PL.hold('TIC-201', u.bms === 'fire' ? null : `H-201 is not firing (BMS: ${u.bms.toUpperCase()}), the fuel valve is shut`, true);
      if (u.bms !== 'fire') { tic.mode = 'MAN'; tic.op = 0; S.vlv['FV-202'].force = 0; } else S.vlv['FV-202'].force = null;
      const fv = pos(S, 'FV-202');
      st('PI-203', lag(g('PI-203'), u.bms === 'fire' ? (0.25 + 2.6 * fv) * u.fuel : 0, 3, dt));
      const fire = u.bms === 'fire' ? fv * 100 * u.fuel : u.bms === 'pilot' ? 2 : 0;
      const Ff = Math.max(g('FI-201'), 12);
      u.Tbot = lag(u.Tbot, g('TI-201') - 12, 300, dt);
      const Tpre = 20 + 210 * clamp((u.Tbot - 100) / 230, 0, 1);
      const Tss = Math.min(760, (g('FI-201') > 5 ? Tpre : g('TI-201') * 0.999) + 625 * fire / Ff);
      st('TI-201', lag(g('TI-201'), fire > 0 || g('FI-201') > 5 ? Tss : 20, 90, dt));
      st('TI-202', lag(g('TI-202'), g('TI-201') + 30 + 1.58 * fire * Math.sqrt(300 / Math.max(g('FI-201'), 10)), 30, dt));
      if (u.bms === 'fire') {
        let why = '';
        if (g('FI-201') < 120) { u.lowT += dt; if (u.lowT > 30) why = 'low coil flow'; } else u.lowT = 0;
        if (g('TI-202') > 580) why = 'tube skin temperature high-high';
        if (!air) why = 'combustion air fan stopped';
        u.fireT = (u.fireT || 0) + dt; // the header needs a few seconds to fill at light-off
        if (u.fireT > 20 && g('PI-203') < 0.3) why = 'low fuel gas pressure (flame failure)';
        if (why) { u.bms = 'off'; PL.raise('H-201.TRIP', `Furnace H-201 tripped: ${why}`, 1, { unit: 'cdu', trip: true }); PL.log('sys', `H-201 master fuel trip: ${why}.`); }
      }
      if (u.bms !== 'fire') u.fireT = 0;
      // column
      const light = u.light || 0;
      const R = run(S, 'P-203') && g('LI-206') > 3 ? 180 * pos(S, 'FV-204') : 0;
      st('FI-204', lag(g('FI-204'), R, 2, dt));
      if (!S.pmp['P-203'].run) { const c = S.ctl['FIC-204']; if (c.mode !== 'MAN') { c.op = clamp(c.sp / 1.8, 0, 100); c.e1 = null; } } // no wind-up while the pump is down
      const heat = clamp((g('TI-201') - 150) / 205, 0, 1.15);
      const Ttss = 20 + (115 + 0.45 * (g('TI-201') - 355) - 0.55 * (g('FI-204') - 90) + 12 * light) * heat;
      st('TI-204', lag(g('TI-204'), Math.max(20, Ttss), 90, dt));
      const Tt = g('TI-204');
      const hot = clamp((Tt - 60) / 75, 0, 1);
      const yN = clamp(0.18 + 0.004 * (Tt - 135) + 0.04 * light, 0, 0.35) * hot;
      const Fc = g('FI-201');
      const N = 120 * pos(S, 'FV-206');
      st('FI-206', lag(g('FI-206'), g('LI-206') > 1 ? N : 0, 2, dt));
      st('LI-206', clamp(g('LI-206') + (Fc * yN + g('FI-204') - g('FI-204') - g('FI-206')) / 40 * 100 / 3600 * dt + (hot > 0 ? 0 : 0), 0, 100));
      if (hot > 0.2) st('AI-205', lag(g('AI-205'), 160 + 1.4 * (Tt - 135) + 6 * light, 240, dt));
      const Pss = 0.5 + 0.015 * Math.max(0, Tt - 60) * (1 + 1.5 * u.cw) - 1.2 * pos(S, 'FV-207');
      st('PI-207', lag(g('PI-207'), Math.max(0, Pss), 20, dt));
      u.relief = g('PI-207') > 2.3 ? (g('PI-207') - 2.2) * 30 : 0;
      const kero = 0.15 * Fc * hot, dsl = 0.25 * Fc * hot;
      st('FI-209', lag(g('FI-209'), kero, 5, dt)); st('FI-210', lag(g('FI-210'), dsl, 5, dt));
      const res = run(S, 'P-208') && g('LI-208') > 1 ? 260 * pos(S, 'FV-208') : 0;
      st('FI-208', lag(g('FI-208'), res, 2, dt));
      S.pmp['P-208'].load = res / 260;
      st('LI-208', clamp(g('LI-208') + (Fc * (1 - yN) - kero - dsl - g('FI-208')) / 60 * 100 / 3600 * dt, 0, 100));
      if (g('LI-208') <= 1 && S.pmp['P-208'].run) PL.tripPump('P-208', 'lost suction');
      st('FI-211', lag(g('FI-211'), 0.03 * Fc * hot, 30, dt));
      st('FI-212', lag(g('FI-212'), 0.02 * Fc * hot, 30, dt));
      // flare total (CDU relief + SWS relief + AGT bypass)
      st('FI-FLR', lag(g('FI-FLR'), (u.relief || 0) + (S.u.sws?.relief || 0) + (S.u.agt?.flare || 0), 3, dt));
    },
    eqActions: {
      'H-201': [
        { label: 'Start purge', fn: S => { const u = S.u.cdu; if (u.bms !== 'off') return 'Purge only from OFF.'; if (!S.pmp['K-201'].run) return 'Purge permissive: the combustion air fan K-201 must be running.'; if (g('FI-201') < 150) return 'Purge permissive: coil flow must be above 150 m³/h.'; if (pos(S, 'FV-202') > 0.01) return 'Fuel valve not proven closed.'; u.bms = 'purge'; u.purge = 120; PL.clearAlm('H-201.TRIP'); PL.ack('H-201.TRIP'); return 'Purge started: two minutes of air through the firebox. It only counts while the fan runs and the coil flow is proven.'; } },
        { label: 'Light main burners', fn: S => { const u = S.u.cdu; if (u.bms !== 'pilot') return 'Pilots must be proven first.'; u.bms = 'fire'; S.vlv['FV-202'].force = null; S.ctl['TIC-201'].op = 4; return 'Main burners lit at low fire. TIC-201 is in MAN: ramp the fuel yourself, then go to AUTO.'; } },
        { label: 'Emergency stop furnace', fn: S => { S.u.cdu.bms = 'off'; return 'Fuel cut. H-201 shut down.'; } },
      ],
    },
    faults: [
      { id: 'cdu-p201', label: 'Charge pump P-201A seal failure', apply: S => { S.pmp['P-201A'].fault = true; PL.tripPump('P-201A', 'motor overload / seal failure'); } },
      { id: 'cdu-fan', label: 'Combustion air fan K-201 trips', apply: S => PL.tripPump('K-201', 'motor overload') },
      { id: 'cdu-light', label: 'Lighter crude arrives', apply: S => { S.u.cdu.light = 1.6; PL.log('sys', 'Lab: new tank lined up has a much lighter crude.'); } },
      { id: 'cdu-cw', label: 'Overhead cooling water restricted', apply: S => { S.u.cdu.cw = 1; } },
      { id: 'cdu-fuel', label: 'Fuel gas header pressure falls', apply: S => { S.u.cdu.fuel = 0.55; } },
    ],
    main: [552, 50, 330, 340, 200],
    g: [
      ['go', 75, 120, 'tt', 'Tank terminal'], ['L', '75,134 75,300 90,300', 'p', 'FI-120'],
      ['drum', 90, 270, 120, 60, 'LI-200', 'D-200'], ['v', 20, 350, 'LI-200'],
      ['L', '150,330 150,420 180,420', 'p'],
      ['pump', 195, 420, 'P-201A'], ['pump', 195, 500, 'P-201B'], ['L', '150,420 150,500 180,500', 'p'],
      ['L', '210,405 260,405 260,485 210,485', 'p'], ['L', '260,440 300,440', 'p', 'FI-201'], ['cv', 300, 440, 'FV-201'],
      ['c', 300, 470, 'FIC-201'],
      ['L', '315,440 360,440 360,380', 'p', 'FI-201'],
      ['furn', 330, 200, 140, 180, 'H-201'], ['v', 284, 96, 'TI-202'],
      ['L', '230,330 330,330', 'f', 'PI-203'], ['cv', 258, 330, 'FV-202'], ['t', 232, 356, 'Fuel gas', 12], ['v', 200, 205, 'PI-203'], ['c', 180, 140, 'TIC-201'], ['blower', 480, 500, 'K-201'], ['L', '462,500 448,500 448,380', 'fg'], ['t', 444, 470, 'Combustion air', 11],
      ['L', '440,200 440,160 540,160 540,400 560,400', 'p', 'FI-201'], ['v', 426, 108, 'TI-201'],
      ['col', 560, 60, 70, 440, 'C-201', 'LI-208'],
      ['L', '595,60 595,30 760,30 760,73', 'p'], ['hx', 760, 90, 'E-202'], ['L', '760,107 760,150', 'p'],
      ['drum', 720, 150, 110, 50, 'LI-206', 'D-201'], ['v', 858, 80, 'PI-207'], ['cv', 845, 60, 'FV-207'], ['L', '820,60 930,60 930,34', 'g'], ['c', 858, 125, 'PIC-207'], ['L', '800,150 800,60 820,60', 'g'],
      ['L', '740,200 740,250 720,250', 'p'], ['pump', 705, 250, 'P-203'], ['L', '690,250 664,250 664,110 630,110', 'p', 'FI-204'], ['cv', 664, 190, 'FV-204'],
      ['c', 650, 356, 'FIC-204'], ['c', 650, 292, 'TIC-204'], ['v', 420, 55, 'TI-204'],
      ['L', '800,200 800,240 962,240', 'p', 'FI-206'], ['ar', 964, 240, 'r'], ['cv', 830, 240, 'FV-206'], ['c', 858, 250, 'LIC-206'], ['t', 920, 232, 'Naphtha', 12], ['v', 868, 312, 'AI-205'],
      ['t', 798, 456, 'Side draws', 12], ['v', 650, 420, 'FI-209'], ['v', 654, 462, 'FI-210'], ['L', '600,430 650,430', 'p'], ['L', '600,476 650,476', 'p'], ['L', '772,430 800,430', 'p'], ['ar', 802, 430, 'r'], ['L', '772,476 800,476', 'p'], ['ar', 802, 476, 'r'],
      ['L', '595,500 595,540 690,540', 'p'], ['pump', 705, 540, 'P-208', 'u'], ['L', '720,540 900,540', 'p', 'FI-208'], ['ar', 902, 540, 'r'], ['cv', 800, 540, 'FV-208'], ['c', 862, 440, 'LIC-208'], ['t', 790, 566, 'Residue to storage', 11],
      ['L', '828,190 1008,190 1008,382 990,382', 'w'], ['go', 930, 382, 'sws', 'Sour water'], ['go', 930, 20, 'agt', 'Off-gas'],
    ],
    m: [
      { id: 'D-200', t: 'drum', x: -110, z: 20, r: 3, len: 12, lvl: 'LI-200', label: 'Feed drum D-200', tags: ['LI-200'] },
      { id: 'P-201', t: 'pump', x: -95, z: 40, p: 'P-201A', p2: 'P-201B', label: 'Charge pumps P-201A/B', tags: ['FI-201'] },
      { id: 'H-201', t: 'furn', x: -60, z: 40, w: 22, d: 14, h: 18, label: 'Crude furnace H-201', tags: ['TI-201', 'TI-202', 'PI-203', 'FI-201'], sel: { k: 'ctl', id: 'TIC-201' } },
      { id: 'C-201', t: 'col', x: -20, z: 28, r: 4.5, h: 46, label: 'Crude column C-201', tags: ['TI-204', 'PI-207', 'LI-208', 'AI-205'], sel: { k: 'ctl', id: 'TIC-204' } },
      { id: 'D-201', t: 'drum', x: 5, z: 40, r: 2.2, len: 10, lvl: 'LI-206', label: 'Overhead drum D-201', tags: ['LI-206', 'FI-206'] },
      { id: 'FLARE', t: 'flare', x: 40, z: -110, h: 100, label: 'Flare stack', tags: ['FI-FLR'] },
    ],
  };

  // ================= 3. SOUR WATER STRIPPER =================
  const SWS = {
    id: 'sws', name: 'Sour water stripper', short: 'SWS', hue: '#c9a227',
    blurb: 'Water from the refinery carries dissolved H₂S and ammonia. Steam strips it out in a tray column so the water is clean enough for treatment. The balance is steam against feed: too little and the water is off spec, too much and you waste energy.',
    kpis: ['LI-301', 'FI-302', 'FI-303', 'TI-304', 'AI-305', 'PI-306'],
    pens: ['FI-302', 'FI-303', 'TI-304', 'AI-305', 'LI-301', 'PI-306'],
    init(S, o) {
      const { T, V, P, C, F } = mk('sws');
      S.u.sws = { trap: 1, relief: 0 };
      T('LI-301', { desc: 'Sour water tank T-301 level', eu: '%', v: 45, alm: { h: 80, hh: 90, l: 10 } });
      T('FI-302', { desc: 'Stripper feed flow', eu: 'm³/h', hi: 30, v: 15 });
      T('FI-303', { desc: 'Reboiler steam flow', eu: 't/h', hi: 5, dec: 2, v: 2.4 });
      T('TI-304', { desc: 'Stripper bottom temperature', eu: '°C', hi: 150, v: 122, alm: { l: 116 } });
      T('AI-305', { desc: 'Stripped water H₂S', eu: 'ppm', hi: 100, v: 5, alm: { h: 10, hh: 30 } });
      T('PI-306', { desc: 'Acid gas pressure', eu: 'barg', hi: 3, dec: 2, v: 0.9, alm: { h: 1.4, hh: 1.8 } });
      T('LI-307', { desc: 'Stripper bottoms level', eu: '%', v: 50, alm: { h: 80, l: 20, ll: 8 } });
      T('FI-307', { desc: 'Stripped water to treatment', eu: 'm³/h', hi: 40, v: 15 });
      P('P-301A', { desc: 'Stripper feed pump A', rated: 30, run: true, partner: 'P-301B' });
      P('P-301B', { desc: 'Stripper feed pump B', rated: 30, partner: 'P-301A', auto: false });
      V('FV-302', { desc: 'Feed flow valve', pos: 50 });
      V('FV-303', { desc: 'Reboiler steam valve', pos: 48 });
      V('PV-306', { desc: 'Acid gas pressure valve', pos: 22 });
      V('FV-307', { desc: 'Bottoms valve', pos: 50 });
      C('FIC-302', { drv: ['P-301A', 'P-301B'], desc: 'Stripper feed', pv: 'FI-302', out: 'FV-302', sp: 15, hi: 30, kp: 0.5, ti: 8, op: 50 });
      C('FIC-303', { desc: 'Reboiler steam', pv: 'FI-303', out: 'FV-303', sp: 2.4, hi: 5, kp: 0.5, ti: 8, op: 48 });
      C('PIC-306', { desc: 'Acid gas pressure', pv: 'PI-306', out: 'PV-306', sp: 0.9, hi: 3, kp: 2, ti: 20, dir: -1, op: 22 });
      C('LIC-307', { desc: 'Stripper bottoms level', pv: 'LI-307', out: 'FV-307', sp: 50, kp: 5, ti: 400, dir: -1, op: 50 });
      F('sws-trap', { at: 'C-301', label: 'Check the reboiler steam trap', dur: 120, act: S => { if (S.u.sws.trap < 1) { S.u.sws.trap = 1; return 'The reboiler steam trap was stuck open, live steam was blowing straight through into the condensate line. Swapped to the spare trap. The reboiler should pick up.'; } return 'Steam trap cycling normally, condensate hot and clear.'; } });
      F('sws-sample', { at: 'C-301', label: 'Take a stripped water sample', dur: 240, act: S => `Lab result on stripped water: H₂S ${g('AI-305').toFixed(1)} ppm, NH₃ ${(g('AI-305') * 3.2 + 12).toFixed(0)} ppm.` });
      reg(S, SWS);
    },
    step(S, dt) {
      const u = S.u.sws;
      st('LI-301', clamp(g('LI-301') + (g('FI-211') + 6 - g('FI-302')) / 800 * 100 / 3600 * dt, 0, 100));
      const F = run(S, 'P-301A', 'P-301B') && g('LI-301') > 2 ? 30 * pos(S, 'FV-302') : 0;
      S.pmp['P-301A'].load = S.pmp['P-301B'].load = F / 30;
      st('FI-302', lag(g('FI-302'), F, 2, dt));
      const steam = 5 * pos(S, 'FV-303') * Math.sqrt(clamp(g('PI-502') / 40, 0, 1.2));
      st('FI-303', lag(g('FI-303'), steam, 2, dt));
      const ratio = g('FI-303') * u.trap / Math.max(g('FI-302'), 0.5);
      st('TI-304', lag(g('TI-304'), 40 + 82 * clamp(ratio / 0.16, 0, 1.25) ** 0.6, 200, dt));
      st('AI-305', lag(g('AI-305'), clamp(2 + 400 * Math.exp(-(g('TI-304') - 100) / 4.5), 0, 99), 240, dt));
      st('PI-306', lag(g('PI-306'), Math.max(0, 0.2 + 0.4 * g('FI-303') - 1.2 * pos(S, 'PV-306')), 20, dt));
      u.relief = g('PI-306') > 1.8 ? (g('PI-306') - 1.7) * 6 : 0;
      st('FI-307', lag(g('FI-307'), g('LI-307') > 1 ? 30 * pos(S, 'FV-307') : 0, 2, dt));
      st('LI-307', clamp(g('LI-307') + (g('FI-302') - g('FI-307')) / 20 * 100 / 3600 * dt, 0, 100));
    },
    faults: [
      { id: 'sws-trap', label: 'Reboiler steam trap sticks open', apply: S => { S.u.sws.trap = 0.62; } },
      { id: 'sws-p301', label: 'Feed pump P-301A trips', apply: S => PL.tripPump('P-301A', 'thermal overload') },
    ],
    g: [
      ['go', 75, 80, 'cdu', 'From crude unit'], ['L', '75,94 75,170 80,170', 'w'],
      ['tank', 80, 150, 130, 160, 'LI-301', 'T-301'], ['v', 85, 330, 'LI-301'],
      ['L', '145,310 145,400 230,400', 'w'], ['pump', 245, 400, 'P-301A'], ['pump', 245, 480, 'P-301B'], ['L', '190,400 190,480 230,480', 'w'],
      ['L', '260,385 300,385 300,465 260,465', 'w'], ['L', '300,420 380,420', 'w', 'FI-302'], ['cv', 340, 420, 'FV-302'], ['c', 310, 445, 'FIC-302'],
      ['L', '380,420 380,200 470,200', 'w', 'FI-302'],
      ['col', 470, 70, 80, 420, 'C-301', 'LI-307'], ['v', 330, 110, 'TI-304'],
      ['L', '603,420 550,420', 's'], ['hx', 620, 420, 'E-302'], ['L', '637,420 790,420', 's', 'FI-303'], ['cv', 700, 420, 'FV-303', 'b'], ['c', 722, 341, 'FIC-303'], ['t', 800, 412, 'LP steam from boiler', 12],
      ['L', '510,70 510,40 780,40', 'g'], ['cv', 720, 40, 'PV-306'], ['c', 700, 60, 'PIC-306'], ['t', 800, 45, 'Acid gas to sulphur plant', 12],
      ['L', '510,490 510,545 840,545', 'w', 'FI-307'], ['cv', 610, 545, 'FV-307'], ['c', 560, 461, 'LIC-307'], ['go', 900, 545, 'wwt', 'Water treatment'],
      ['v', 560, 62, 'PI-306'], ['v', 712, 472, 'FI-307'], ['v', 852, 478, 'AI-305'], ['ld', 913, 516, 913, 545], ['ld', 773, 510, 773, 545],
    ],
    m: [
      { id: 'T-301', t: 'tank', x: 95, z: 110, r: 9, h: 12, lvl: 'LI-301', label: 'Sour water tank T-301', tags: ['LI-301'] },
      { id: 'C-301', t: 'col', x: 125, z: 80, r: 2.2, h: 30, label: 'Sour water stripper C-301', tags: ['TI-304', 'AI-305', 'FI-303'], sel: { k: 'ctl', id: 'FIC-303' } },
      { id: 'P-301', t: 'pump', x: 110, z: 95, p: 'P-301A', p2: 'P-301B', label: 'Feed pumps P-301A/B', tags: ['FI-302'] },
    ],
  };

  // ================= 4. AMINE GAS TREATING =================
  const AGT = {
    id: 'agt', name: 'Gas treating', short: 'AGT', hue: '#7e57c2',
    blurb: 'Sour fuel gas is compressed and washed with amine in an absorber, which pulls out the H₂S. The rich amine is regenerated with steam and pumped back. You protect the compressor from surge and lube oil loss, and keep the sweet gas on spec.',
    kpis: ['FI-401', 'XI-402', 'PI-404', 'FI-407', 'AI-408', 'AI-412'],
    pens: ['FI-402', 'XI-402', 'PI-404', 'VI-403', 'AI-408', 'PDI-409'],
    init(S, o) {
      const { T, V, P, C, F } = mk('agt');
      S.u.agt = { filt: 0, filtRate: 0, foam: 0, foamOn: false, surge: [], flare: 0 };
      T('FI-401', { desc: 'Sour gas to compressor', eu: 'kNm³/h', hi: 30, v: 16 });
      T('FI-402', { desc: 'Compressor flow', eu: 'kNm³/h', hi: 30, v: 16 });
      T('XI-402', { desc: 'Surge margin', eu: '%', lo: -20, hi: 100, v: 33, alm: { l: 10, ll: 4 } });
      T('VI-403', { desc: 'Compressor vibration', eu: 'mm/s', hi: 20, v: 2.2, alm: { h: 7, hh: 11 } });
      T('PI-404', { desc: 'Lube oil pressure', eu: 'bar', hi: 4, dec: 2, v: 2.5, alm: { l: 1.8, ll: 1.2 } });
      T('TI-405', { desc: 'Compressor bearing temperature', eu: '°C', hi: 130, v: 72, alm: { h: 95, hh: 105 } });
      T('TI-406', { desc: 'Compressor discharge temperature', eu: '°C', hi: 160, v: 84, alm: { h: 110, hh: 121 } });
      T('TI-414', { desc: 'Lean amine temperature to absorber', eu: '°C', hi: 90, v: 43.5 });
      T('TDI-414', { desc: 'Lean amine above feed gas temperature', eu: '°C', lo: -10, hi: 30, v: 5.5, alm: { l: 2 } });
      T('PI-406', { desc: 'Compressor discharge pressure', eu: 'barg', hi: 12, v: 7.5 });
      T('FI-407', { desc: 'Lean amine flow', eu: 'm³/h', hi: 80, v: 40, alm: { l: 25 } });
      T('AI-408', { desc: 'Sweet gas H₂S', eu: 'ppm', hi: 200, v: 6, alm: { h: 10, hh: 50 } });
      T('PDI-409', { desc: 'Absorber pressure drop', eu: 'bar', hi: 1, dec: 2, v: 0.15, alm: { h: 0.35, hh: 0.55 } });
      T('LI-410', { desc: 'Absorber bottoms level', eu: '%', v: 50, alm: { h: 80, l: 20, ll: 8 } });
      T('FI-411', { desc: 'Regenerator reboiler steam', eu: 't/h', hi: 12, dec: 1, v: 6 });
      T('AI-412', { desc: 'Lean amine loading', eu: 'mol/mol', hi: 0.2, dec: 3, v: 0.038, alm: { h: 0.06 } });
      T('TI-413', { desc: 'Regenerator top temperature', eu: '°C', hi: 140, v: 109 });
      P('K-401', { desc: 'Sour gas compressor', rated: 310, run: true, kind: 'comp' });
      P('P-404B', { desc: 'Auxiliary lube oil pump', rated: 12, auto: true });
      P('P-407A', { desc: 'Lean amine pump A', rated: 75, run: true, partner: 'P-407B' });
      P('P-407B', { desc: 'Lean amine pump B', rated: 75, partner: 'P-407A', auto: true });
      V('FV-402', { desc: 'Anti-surge recycle valve', pos: 0, stroke: 2 });
      V('FV-407', { desc: 'Lean amine valve', pos: 50 });
      V('FV-410', { desc: 'Rich amine valve', pos: 44 });
      V('FV-411', { desc: 'Regenerator steam valve', pos: 50 });
      C('FIC-402', { track: false, desc: 'Anti-surge flow', pv: 'FI-402', out: 'FV-402', sp: 14.5, hi: 30, kp: 1.2, ti: 4, op: 0 });
      C('FIC-407', { drv: ['P-407A', 'P-407B'], rest: null, desc: 'Lean amine flow', pv: 'FI-407', out: 'FV-407', sp: 40, hi: 80, kp: 0.5, ti: 8, op: 50 });
      C('LIC-410', { desc: 'Absorber bottoms level', pv: 'LI-410', out: 'FV-410', sp: 50, kp: 2, ti: 60, dir: -1, op: 44 });
      V('TV-414', { desc: 'Lean amine cooler bypass valve', pos: 35 });
      C('TDIC-414', { desc: 'Lean amine kept above gas temperature', pv: 'TDI-414', out: 'TV-414', sp: 5.5, lo: -10, hi: 30, kp: 0.8, ti: 60, op: 35 });
      C('FIC-411', { desc: 'Regenerator steam', pv: 'FI-411', out: 'FV-411', sp: 6, hi: 12, kp: 0.5, ti: 8, op: 50 });
      S.pmp['K-401'].permit = () => g('LI-206') > 90 ? 'Start permissive: overhead drum D-201 must be below 90 % (liquid would reach the compressor).' : g('PI-404') < 1.5 ? 'Start permissive: lube oil pressure must be above 1.5 bar (start the aux oil pump).' : null;
      F('agt-filter', { at: 'K-401', label: 'Switch the duplex lube oil filter', dur: 150, act: S => { const u = S.u.agt; const was = u.filt > 0.3; u.filt = 0; u.filtRate = 0; return was ? 'Swapped to the clean filter on the duplex set. Dirty element is black with varnish. Oil pressure coming back.' : 'Switched filters. Old element looked fairly clean.'; } });
      F('agt-tv414', { at: 'C-402', label: 'Free the lean amine cooler bypass TV-414', dur: 180, act: S => { const v = S.vlv['TV-414'], was = v.stuck; v.stuck = false; return was ? 'TV-414 was stuck shut on a dry stem. Greased and stroked it: it follows the board again.' : 'TV-414 strokes freely.'; } });
      F('agt-foam', { at: 'C-402', label: 'Inject antifoam into the absorber', dur: 120, act: S => { S.u.agt.foamOn = false; return 'Injected 20 litres of silicone antifoam at the absorber inlet. Sight glass foam is collapsing.'; } });
      F('agt-k401', { at: 'K-401', label: 'Walk-around check on K-401', dur: 90, act: S => `K-401 local panel: vibration ${g('VI-403').toFixed(1)} mm/s, oil ${g('PI-404').toFixed(2)} bar, bearing ${g('TI-405').toFixed(0)} °C. Oil tank level fine. ${S.u.agt.filt > 0.3 ? 'Lube oil filter dP gauge is in the red.' : 'Filter dP gauge green.'}` });
      reg(S, AGT);
    },
    step(S, dt) {
      const u = S.u.agt, K = S.pmp['K-401'];
      st('FI-401', lag(g('FI-401'), Math.max(0, g('FI-212') + 10 - (u.cut || 0)), 10, dt));
      u.filt = Math.min(1.6, u.filt + u.filtRate * dt);
      const aux = S.pmp['P-404B'];
      if (aux.auto && !aux.run && g('PI-404') < 1.6) { aux.run = true; PL.log('sys', 'P-404B auxiliary lube oil pump auto-started on low oil pressure.'); }
      st('PI-404', lag(g('PI-404'), Math.max(0, (K.run ? 2.5 - u.filt : 0.1) + (aux.run ? (K.run ? 0.75 : 1.8) : 0)), 5, dt));
      st('TI-405', lag(g('TI-405'), K.run ? 72 + Math.max(0, 2.2 - g('PI-404')) * 28 : 30, 60, dt));
      if (K.run && g('PI-404') < 1.2) PL.tripPump('K-401', 'lube oil pressure low-low');
      if (K.run && g('LI-206') >= 95) PL.tripPump('K-401', 'overhead drum D-201 level high-high (liquid carry-over)');
      if (K.run && g('TI-406') > 121) PL.tripPump('K-401', 'discharge temperature high-high');
      if (K.run && g('TI-405') > 105) PL.tripPump('K-401', 'bearing temperature high-high');
      if (!K.run) S.vlv['FV-402'].force = 100; else if (S.vlv['FV-402'].force === 100) S.vlv['FV-402'].force = null; // recycle stands open whenever the machine is down, so every start is on full recycle
      const Q = K.run ? g('FI-401') + 20 * pos(S, 'FV-402') : 0;
      st('FI-402', lag(g('FI-402'), Q, 1.5, dt));
      const sm = K.run ? (g('FI-402') - 12) / 12 * 100 : 0;
      st('XI-402', sm); S.tags['XI-402'].mute = !K.run; // no margin to show on a stopped machine
      PL.needs('FIC-402', K.run, 'K-401 is stopped, the recycle valve is held open for the next start', 100, true);
      if (K.run && sm < 0 && !(u.surge.length && S.t - u.surge[u.surge.length - 1] < 4)) {
        u.surge.push(S.t); u.surge = u.surge.filter(x => S.t - x < 120);
        PL.raise('K-401.SURGE', 'K-401 surge cycle detected', 1, { live: true, unit: 'agt' });
        st('VI-403', 14);
        if (u.surge.length >= 3) PL.tripPump('K-401', 'repeated surge');
      }
      st('VI-403', lag(g('VI-403'), K.run ? 2.2 + Math.max(0, 8 - sm) * 0.35 : 0, 6, dt));
      if (K.run && g('VI-403') > 11) PL.tripPump('K-401', 'vibration high-high');
      st('TI-406', lag(g('TI-406'), K.run ? 84 + 45 * clamp(20 * pos(S, 'FV-402') / Math.max(Q, 1), 0, 1) : 35, 90, dt)); // recycled gas comes back warm
      st('PI-406', lag(g('PI-406'), K.run ? 7.5 : 1, 5, dt));
      K.load = Q / 20;
      u.flare = K.run ? 0 : g('FI-401') * 0.9;
      // absorber
      const G = K.run ? g('FI-401') : 0;
      const A = run(S, 'P-407A', 'P-407B') ? 80 * pos(S, 'FV-407') : 0;
      S.pmp['P-407A'].load = S.pmp['P-407B'].load = A / 80;
      st('FI-407', lag(g('FI-407'), A, 2, dt));
      // lean amine must enter warmer than the gas, or hydrocarbons condense in the absorber and the amine foams
      st('TI-414', lag(g('TI-414'), 33 + 30 * pos(S, 'TV-414') * (g('FI-407') > 5 ? 1 : 0) + 0.05 * (g('FI-407') - 40), 40, dt));
      st('TDI-414', g('TI-414') - 38);
      // foam grows with the load of the trays: less gas calms it, a little more amine hardly matters, a lot more floods the column
      const al = g('FI-407') / 40 - 1, load = clamp(1 + 2.5 * (G / 16 - 1) + 0.5 * al + 7 * Math.max(0, al) ** 2, 0.3, 2.5);
      const ft = load * Math.max(u.foamOn ? 1 : 0, clamp((2 - g('TDI-414')) / 6, 0, 1) * (g('FI-407') > 5 ? 1 : 0));
      u.foam = lag(u.foam, ft, ft > u.foam ? 400 : 200, dt);
      const ratio = g('FI-407') / Math.max(G, 1);
      const L = g('AI-412');
      const ppm = G > 0.5 ? clamp(1 + 2e4 * Math.exp(-3.3 * ratio) * (L / 0.04) ** 1.5 * (1 + 4 * u.foam) + 40 * Math.max(0, u.foam - 1.3), 0, 200) : 0;
      st('AI-408', lag(g('AI-408'), ppm, 60, dt));
      st('PDI-409', lag(g('PDI-409'), Math.min(1, 0.15 * (G / 16) ** 2 + 0.5 * u.foam), 20, dt));
      st('LI-410', clamp(g('LI-410') + (g('FI-407') * (1 - 0.15 * u.foam) - 90 * pos(S, 'FV-410')) / 15 * 100 / 3600 * dt, 0, 100));
      // regenerator
      st('FI-411', lag(g('FI-411'), 12 * pos(S, 'FV-411') * Math.sqrt(clamp(g('PI-502') / 40, 0, 1.2)), 2, dt));
      const s = g('FI-411') / Math.max(g('FI-407') * 0.15, 0.5);
      st('AI-412', lag(g('AI-412'), Math.min(0.45, 0.015 + 0.75 * Math.exp(-3.5 * s)), 600, dt)); // same 0.038 at the design steam, but amine without steam to match is over 0.06 in about ten minutes
      st('TI-413', lag(g('TI-413'), 95 + 14 * Math.min(s, 1.5), 120, dt));
    },
    faults: [
      { id: 'agt-filter', label: 'Lube oil filter clogging on K-401', apply: S => { S.u.agt.filtRate = 1 / 900; } },
      { id: 'agt-tv414', label: 'Lean amine runs too cold (bypass valve sticks shut)', apply: S => { S.vlv['TV-414'].stuck = true; S.vlv['TV-414'].pos = 0; } },
      { id: 'agt-foam', label: 'Amine foaming in the absorber', apply: S => { S.u.agt.foamOn = true; } },
      { id: 'agt-p407', label: 'Lean amine pump A trips', apply: S => PL.tripPump('P-407A', 'motor protection relay') },
    ],
    g: [
      ['go', 75, 50, 'cdu', 'From crude unit'], ['L', '75,64 75,150 146,150', 'g', 'FI-401'], ['v', 20, 200, 'FI-401'],
      ['comp', 170, 150, 'K-401'], ['L', '194,150 300,150 300,400 340,400', 'g', 'FI-401'],
      ['L', '250,150 250,80 120,80 120,150', 'g'], ['cv', 185, 80, 'FV-402', 'b'], ['c', 200, 4, 'FIC-402'],
      ['v', 20, 245, 'XI-402'], ['v', 20, 290, 'VI-403'], ['v', 20, 335, 'PI-404'], ['v', 20, 380, 'TI-405'], ['pump', 190, 345, 'P-404B'], ['t', 172, 318, 'Aux oil', 12], ['ld', 205, 338, 205, 300, 172, 300, 172, 172],
      ['col', 340, 80, 80, 380, 'C-402', 'LI-410'], ['v', 430, 376, 'PDI-409'],
      ['L', '380,80 380,40 520,40', 'g'], ['ar', 522, 40, 'r'], ['v', 400, 52, 'AI-408'], ['t', 392, 30, 'Sweet fuel gas', 12],
      ['L', '380,460 380,525 573,525', 'a', 'FI-407'], ['cv', 470, 525, 'FV-410'], ['c', 440, 438, 'LIC-410'],
      ['hx', 590, 525, 'E-403'], ['L', '607,525 625,525 625,170 650,170', 'a'], ['L', '690,120 690,72 840,72', 'g'], ['ar', 842, 72, 'r'], ['t', 742, 64, 'Acid gas to SRU', 11], ['ld', 760, 110, 745, 110, 745, 140, 730, 140],
      ['col', 650, 120, 80, 340, 'C-403'], ['v', 760, 90, 'TI-413'],
      ['L', '720,440 840,440', 's'], ['ar', 724, 440, 'l'], ['t', 848, 444, 'LP steam', 11], ['cv', 760, 440, 'FV-411'], ['c', 740, 470, 'FIC-411'],
      ['L', '690,460 690,548 985,548 985,300 943,300', 'a'], ['L', '985,380 943,380', 'a'], ['v', 735, 300, 'AI-412'],
      ['pump', 928, 300, 'P-407A'], ['pump', 928, 380, 'P-407B'],
      ['L', '913,300 888,300 888,20 540,20 540,120 420,120', 'a', 'FI-407'], ['L', '913,380 888,380 888,300', 'a'], ['hx', 640, 20, 'Cooler'], ['L', '700,20 700,60 580,60 580,20', 'a'], ['cv', 606, 60, 'TV-414', 'b'],
      ['cv', 480, 120, 'FV-407'], ['c', 480, 262, 'TDIC-414'], ['v', 480, 322, 'TI-414'], ['v', 20, 425, 'TI-406'], ['c', 440, 150, 'FIC-407'], ['v', 440, 210, 'FI-407'],
    ],
    m: [
      { id: 'K-401', t: 'comp', x: 110, z: -60, p: 'K-401', label: 'Compressor K-401', tags: ['XI-402', 'VI-403', 'PI-404', 'TI-405'], sel: { k: 'pmp', id: 'K-401' } },
      { id: 'C-402', t: 'col', x: 140, z: -40, r: 2.5, h: 26, label: 'Amine absorber C-402', tags: ['AI-408', 'PDI-409', 'LI-410'] },
      { id: 'C-403', t: 'col', x: 160, z: -70, r: 2.8, h: 30, label: 'Amine regenerator C-403', tags: ['AI-412', 'TI-413', 'FI-411'] },
      { id: 'P-407', t: 'pump', x: 150, z: -25, p: 'P-407A', p2: 'P-407B', label: 'Lean amine pumps P-407A/B', tags: ['FI-407'] },
    ],
  };

  // ================= 5. STEAM AND POWER =================
  const UTL = {
    id: 'utl', name: 'Steam and power', short: 'UTL', hue: '#3aa17e',
    blurb: 'A water-tube boiler makes 40 bar steam for the whole site and a condensing turbine turns some of it into electricity. Drum level is the classic trap: when steam demand jumps, the level swells up before it falls.',
    kpis: ['PI-502', 'FI-505', 'LI-503', 'FI-504', 'JI-508', 'JI-510'],
    pens: ['PI-502', 'LI-503', 'FI-505', 'FI-504', 'JI-508', 'LI-506'],
    init(S, o) {
      const { T, V, P, C, F } = mk('utl');
      S.u.utl = { inv: 50, sw: 0, P0: 40, G: 70, extra: 0, boiler: 'run', restart: 0 };
      T('PI-502', { desc: 'Steam header pressure', eu: 'barg', hi: 60, v: 40, alm: { h: 46, hh: 48.5, l: 34, ll: 30 } });
      T('LI-503', { desc: 'Boiler drum level', eu: '%', v: 50, alm: { h: 65, hh: 80, l: 35, ll: 10 } });
      T('FI-504', { desc: 'Feedwater flow', eu: 't/h', hi: 150, dec: 0, v: 70 });
      T('FI-505', { desc: 'Boiler steam flow', eu: 't/h', hi: 150, dec: 0, v: 70 });
      T('LI-506', { desc: 'Deaerator level', eu: '%', v: 55, alm: { l: 25, ll: 10 } });
      T('FI-507', { desc: 'Turbine steam flow', eu: 't/h', hi: 60, dec: 0, v: 40 });
      T('JI-508', { desc: 'Generator output', eu: 'MW', hi: 10, dec: 2, v: 6 });
      T('JI-510', { desc: 'Grid import', eu: 'MW', hi: 15, dec: 2, v: 3, alm: { h: 7 } });
      T('PI-512', { desc: 'Boiler furnace draught', eu: 'mbar', lo: -10, hi: 10, dec: 2, v: -0.5, alm: { h: 2.5, hh: 5, l: -3.5, ll: -5 } });
      T('AI-511', { desc: 'Flue gas oxygen', eu: '%', hi: 10, dec: 1, v: 3 });
      P('P-504A', { desc: 'Feedwater pump A', rated: 180, run: true, partner: 'P-504B' });
      P('P-504B', { desc: 'Feedwater pump B', rated: 180, partner: 'P-504A', auto: !o.noAuto504 });
      P('K-501', { desc: 'Boiler forced draught fan', rated: 140, run: true, kind: 'blower' });
      P('K-502', { desc: 'Boiler induced draught fan', rated: 160, run: true, kind: 'blower' });
      P('TG-501', { drv: 'Steam turbine', meter: 'JI-508', desc: 'Turbine generator', rated: 400, run: true, kind: 'tg' });
      V('FV-502', { desc: 'Boiler firing valve', pos: 58, stroke: 15 });
      V('FV-503', { desc: 'Feedwater valve', pos: 47 });
      V('FV-506', { desc: 'Deaerator make-up valve', pos: 44 });
      C('PIC-502', { desc: 'Steam header pressure (master)', pv: 'PI-502', out: 'FV-502', sp: 40, hi: 60, kp: 2.5, ti: 50, op: 58 });
      const fic = C('FIC-504', { desc: 'Feedwater flow (3-element)', pv: 'FI-504', sp: 70, hi: 150, kp: 0.4, ti: 6, op: 47, mode: o.threeEl ? 'CAS' : 'MAN', track: true, manBy: 'LIC-503',
        from: 'LIC-503', cas: () => g('FI-505') + (S.ctl['LIC-503'].op - 50) * 0.8,
        outFn: op => { if (S.ctl['FIC-504'].mode !== 'MAN') S.vlv['FV-503'].cmd = op; } });
      C('LIC-503', { desc: 'Drum level', pv: 'LI-503', sp: 50, kp: o.threeEl ? 1 : 2.2, ti: o.threeEl ? 200 : 90, op: o.threeEl ? 50 : 47,
        outFn: op => { if (S.ctl['FIC-504'].mode === 'MAN') S.vlv['FV-503'].cmd = op; } });
      V('FV-512', { desc: 'Induced draught fan vane', pos: 63, stroke: 6 });
      C('PIC-512', { desc: 'Furnace draught (induced draught fan)', pv: 'PI-512', out: 'FV-512', sp: -0.5, lo: -10, hi: 10, kp: 0.6, ti: 6, dir: -1, op: 63 });
      S.pmp['P-504A'].permit = S.pmp['P-504B'].permit = () => g('LI-506') < 10 ? 'Start permissive: deaerator level must be above 10 %.' : null;
      C('LIC-506', { desc: 'Deaerator level', pv: 'LI-506', out: 'FV-506', sp: 55, kp: 5, ti: 400, op: 44 });
      F('utl-glass', { at: 'B-501', label: 'Read the drum gauge glass', dur: 60, act: S => `Gauge glass on the drum shows ${S.u.utl.inv.toFixed(0)} % water, the level is ${Math.abs(S.u.utl.sw) > 3 ? 'boiling and bouncing a lot' : 'steady'}. Transmitter says ${g('LI-503').toFixed(0)} %.` });
      F('utl-blow', { at: 'B-501', label: 'Open the intermittent blowdown for 30 s', dur: 70, act: S => { S.u.utl.inv -= 7; return 'Blew down the drum bottom for 30 seconds. Level should drop a few percent.'; } });
      F('utl-vane', { at: 'B-501', label: 'Free the forced draught fan vanes', dur: 240, act: S => { const u = S.u.utl, was = u.vane; u.vane = false; return was ? 'The inlet vanes on K-501 had seized. Freed and greased the ring: they follow the fuel again.' : 'K-501 inlet vanes move freely.'; } });
      F('utl-p504', { at: 'P-504', label: 'Check feedwater pumps P-504A/B', dur: 75, act: S => S.pmp['P-504A'].fault ? 'P-504A tripped on low lube oil, its oil reservoir is nearly empty. Topped it up. You can reset and restart it.' : 'Both feedwater pumps look and sound normal.' });
      reg(S, UTL);
    },
    step(S, dt) {
      const u = S.u.utl;
      const bTrip = why => { if (u.boiler === 'trip') return; u.boiler = 'trip'; PL.raise('B-501.TRIP', 'Boiler B-501 tripped: ' + why, 1, { unit: 'utl', trip: true }); };
      // furnace draught: the forced draught fan pushes air in proportion to the firing, the induced draught fan pulls it out
      const fd = S.pmp['K-501'].run, idf = S.pmp['K-502'].run, want = 0.35 + 0.5 * pos(S, 'FV-502'), air = u.air = u.vane ? Math.min(u.air ?? want, want + 0.1) : want; // stuck vanes no longer follow the fuel
      st('PI-512', lag(g('PI-512'), clamp(12 * (fd ? air : 0.02) - 12 * (idf ? 1.09 * pos(S, 'FV-512') : 0), -10, 10), 3, dt));
      if (u.boiler !== 'trip') {
        if (!fd) bTrip('forced draught fan stopped'); else if (!idf) bTrip('induced draught fan stopped');
        u.dr = Math.abs(g('PI-512')) > 5 ? (u.dr || 0) + dt : 0;
        if (u.dr > 30) bTrip(`furnace draught ${g('PI-512') > 0 ? 'high' : 'low'} for 30 s`);
      }
      PL.hold('PIC-502', u.boiler === 'trip' ? 'boiler B-501 tripped, the fuel valve is shut' : u.boiler === 'restart' ? 'boiler B-501 is purging, the fuel valve is shut' : u.o2 ? 'flue gas oxygen low: the fuel is being cut back' : null, true);
      if (u.boiler === 'trip') { S.vlv['FV-502'].force = 0; S.ctl['PIC-502'].mode = 'MAN'; S.ctl['PIC-502'].op = 0; }
      else if (u.boiler === 'restart') { u.restart -= dt; S.vlv['FV-502'].force = 0; if (u.restart <= 0) { u.boiler = 'run'; S.vlv['FV-502'].force = null; PL.log('sys', 'Boiler B-501 relit. PIC-502 in MAN at low fire.'); S.ctl['PIC-502'].op = 15; } }
      else S.vlv['FV-502'].force = null;
      u.G = lag(u.G, u.boiler === 'run' ? 125 * pos(S, 'FV-502') : 0, 45, dt);
      const TG = S.pmp['TG-501'];
      u.tgL = TG.run ? Math.min(1, (u.tgL ?? 1) + dt / 240) : 0; // the turbine takes its load over four minutes
      st('FI-507', lag(g('FI-507'), TG.run ? u.tgL * 40 * clamp(g('PI-502') / 38, 0, 1.1) : 0, 8, dt));
      const D = (22 + u.extra) * clamp(g('PI-502') / 40, 0.2, 1.2) + g('FI-303') + g('FI-411') + g('FI-507');
      const P0 = g('PI-502');
      const P = clamp(P0 + (u.G - D) * 0.01 * dt, 0, 60);
      st('PI-502', P);
      const dPdt = (P - P0) / dt;
      if (P > 50) st('PI-502', 49.5); // safety valves lift
      st('FI-505', lag(g('FI-505'), u.G, 3, dt));
      const lam = (1.154 + 0.09 * clamp(0.55 - pos(S, 'FV-502'), 0, 1)) * air / want;
      st('AI-511', lag(g('AI-511'), u.boiler === 'run' ? clamp(21 * (lam - 1) / lam, 0, 21) : 21, 30, dt));
      // low oxygen: the firing controller is taken to MAN and the fuel is ramped down until the oxygen is back
      if (u.boiler === 'run' && g('AI-511') < 1 && !u.o2) { u.o2 = true; PL.raise('B-501.O2', 'Flue gas oxygen below 1 %: boiler fuel cut back automatically', 1, { unit: 'utl' }); PL.log('sys', 'B-501 low oxygen cutback: PIC-502 taken to MAN, fuel ramping down until AI-511 is above 2 %.'); }
      if (u.o2) { const c = S.ctl['PIC-502']; c.op = Math.max(20, c.op - 0.5 * dt); if (g('AI-511') > 2 || u.boiler !== 'run') { u.o2 = false; PL.clearAlm('B-501.O2'); PL.log('sys', 'B-501 oxygen is back above 2 %. PIC-502 stays in MAN at the reduced fuel.'); } }
      const fw = run(S, 'P-504A', 'P-504B') && g('LI-506') > 1 ? 150 * pos(S, 'FV-503') : 0;
      S.pmp['P-504A'].load = S.pmp['P-504B'].load = fw / 150;
      st('FI-504', lag(g('FI-504'), fw, 2, dt)); if (S.ctl['FIC-504'].mode === 'MAN') S.ctl['FIC-504'].op = S.vlv['FV-503'].cmd; // single-element control: the level controller has the valve
      u.inv = clamp(u.inv + (g('FI-504') - u.G) * 0.006 * dt, 0, 100);
      u.sw = lag(u.sw, clamp(-dPdt * 50, -20, 20), 15, dt);
      st('LI-503', clamp(u.inv + u.sw, 0, 100));
      st('LI-506', clamp(g('LI-506') + (160 * pos(S, 'FV-506') - g('FI-504')) / 60 * 100 / 3600 * dt, 0, 100));
      if (g('LI-506') < 10) ['P-504A', 'P-504B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'deaerator level low-low'));
      if (u.boiler === 'run' && g('LI-503') < 10) bTrip('drum level low-low');
      if (TG.run && g('LI-503') > 80) PL.tripPump('TG-501', 'drum level high-high (water carry-over)');
      if (TG.run && g('PI-502') < 30) PL.tripPump('TG-501', 'steam pressure low-low');
      st('JI-508', lag(g('JI-508'), 0.15 * g('FI-507'), 3, dt));
      const load = 7.4 + Object.values(S.pmp).reduce((a, p) => a + p.amps, 0) * 0.0006;
      st('JI-510', load - g('JI-508'));
    },
    eqActions: {
      'B-501': [{ label: 'Restart boiler (purge and relight)', fn: S => { const u = S.u.utl; if (u.boiler !== 'trip') return 'Boiler is not tripped.'; if (!S.pmp['K-501'].run || !S.pmp['K-502'].run) return 'Relight permissive: both draught fans must be running for the purge.'; if (g('LI-503') < 35) return 'Relight permissive: drum level must be above 35 %.'; u.boiler = 'restart'; u.restart = 150; PL.clearAlm('B-501.TRIP'); PL.ack('B-501.TRIP'); return 'Purge and relight sequence started, about 2.5 minutes.'; } }],
    },
    faults: [
      { id: 'utl-vane', label: 'Forced draught vanes seize while steam demand climbs', apply: S => { S.u.utl.vane = true; S.u.utl.extra = 18; } },
      { id: 'utl-step', label: 'Big steam user comes online (+25 t/h)', apply: S => { S.u.utl.extra = 25; PL.log('radio', 'Heads up control, we are opening the steam to the new tank heaters now. It is a big draw.', 'Shift lead'); } },
      { id: 'utl-fan', label: 'Boiler induced draught fan trips', apply: S => PL.tripPump('K-502', 'high bearing vibration') },
      { id: 'utl-p504', label: 'Feedwater pump A trips', apply: S => { S.pmp['P-504A'].fault = true; PL.tripPump('P-504A', 'low lube oil level'); } },
    ],
    g: [
      ['boiler', 300, 90, 200, 300, 'B-501'], ['drum', 320, 60, 160, 50, 'LI-503', 'Steam drum'], ['v', 614, 150, 'LI-503'], ['c', 614, 200, 'LIC-503'], ['ld', 482, 96, 560, 96, 560, 168, 614, 168],
      ['stack', 250, 40, 'Stack'], ['fl', 'M250 88 L250 205 L300 205'], ['L', '330,402 330,390', 'fg'], ['t', 262, 140, 'Flue', 11], ['v', 276, 6, 'AI-511'], ['blower', 330, 420, 'K-501'], ['t', 252, 424, 'FD fan', 11], ['blower', 270, 205, 'K-502'], ['t', 190, 232, 'ID fan', 11], ['c', 76, 14, 'PIC-512'], ['sg', 206, 71, 206, 205, 252, 205], ['ld', 276, 26, 260, 26],
      ['L', '150,360 300,360', 'f', 'FI-505'], ['cv', 214, 360, 'FV-502'], ['c', 158, 262, 'PIC-502'], ['t', 150, 352, 'Fuel', 12],
      ['L', '480,60 480,30 900,30', 's', 'FI-505'], ['ar', 902, 30, 'r'], ['v', 590, 40, 'PI-502'], ['v', 786, 40, 'FI-505'],
      ['L', '760,78 760,200 780,200', 's', 'FI-507'], ['gen', 780, 170, 'TG-501'], ['v', 840, 262, 'JI-508'], ['v', 840, 310, 'JI-510'], ['L', '785,228 785,400 985,400 985,554 18,554 18,300 30,300', 'w', 'FI-507'], ['t', 560, 546, 'TG-501 exhaust → condenser → condensate back to the deaerator', 12], ['v', 800, 100, 'FI-507'],
      ['t', 776, 20, 'To SWS, AGT, process', 12],
      ['tank', 30, 230, 130, 90, 'LI-506', 'Deaerator'], ['v', 100, 380, 'LI-506'], ['L', '10,180 95,180 95,230', 'w'], ['t', 8, 202, 'Demin water', 11], ['ar', 34, 180, 'r'], ['cv', 55, 180, 'FV-506'], ['c', 14, 96, 'LIC-506'],
      ['L', '95,320 95,440 170,440', 'w'], ['pump', 185, 440, 'P-504A'], ['pump', 185, 505, 'P-504B'], ['L', '135,440 135,505 170,505', 'w'],
      ['L', '200,425 250,425 250,490 200,490', 'w'], ['L', '250,460 600,460 600,85 480,85', 'w', 'FI-504'], ['cv', 420, 460, 'FV-503', 'b'], ['v', 472, 398, 'FI-504'], ['c', 620, 430, 'FIC-504'],
    ],
    m: [
      { id: 'B-501', t: 'boiler', x: -170, z: -90, w: 20, d: 16, h: 22, label: 'Boiler B-501', tags: ['PI-502', 'LI-503', 'FI-505', 'AI-511'], sel: { k: 'ctl', id: 'LIC-503' } },
      { id: 'STK', t: 'stack', x: -190, z: -110, r: 2.5, h: 55, label: 'Boiler stack', tags: ['AI-511'] },
      { id: 'TG-501', t: 'bld', x: -130, z: -95, w: 24, d: 14, h: 12, col: 0x8fa3ad, label: 'Turbine hall TG-501', tags: ['JI-508', 'JI-510', 'FI-507'], sel: { k: 'pmp', id: 'TG-501' } },
      { id: 'P-504', t: 'pump', x: -150, z: -70, p: 'P-504A', p2: 'P-504B', label: 'Feedwater pumps P-504A/B', tags: ['FI-504', 'LI-506'] },
    ],
  };

  // ================= 6. WATER TREATMENT =================
  const WWT = {
    id: 'wwt', name: 'Water treatment', short: 'WWT', hue: '#1fa3b8',
    blurb: 'Every drop of process water leaves the site through here. Oil is skimmed in a separator, pH is corrected with acid, bacteria eat the rest in an aerated basin and a clarifier settles the sludge. The permit sets the limits: pH 6 to 9, oil below 20 ppm.',
    kpis: ['FI-601', 'LI-602', 'AI-604', 'AI-606', 'AI-605', 'LI-607'],
    pens: ['AI-603', 'AI-604', 'FV-604p', 'AI-606', 'LI-602', 'AI-605'],
    init(S, o) {
      const { T, V, P, C, F } = mk('wwt');
      S.u.wwt = { oil: 0.004, pH0: 8, mix: 7.5, divert: 0, spillT: 0 };
      T('FI-601', { desc: 'Water inflow', eu: 'm³/h', hi: 150, dec: 0, v: 61 });
      T('LI-602', { desc: 'Separator oil layer', eu: 'cm', hi: 60, v: 12, alm: { h: 30, hh: 45 } });
      T('AI-603', { desc: 'Inlet pH', eu: 'pH', lo: 0, hi: 14, dec: 2, v: 8 });
      T('AI-604', { desc: 'Neutralised pH', eu: 'pH', lo: 0, hi: 14, dec: 2, v: 7.5, alm: { hh: 9, h: 8.5, l: 6.5, ll: 6 } });
      T('FV-604p', { desc: 'Acid dosing pump stroke', eu: '%', v: 5 });
      T('AI-605', { desc: 'Effluent oil in water', eu: 'ppm', hi: 60, v: 5, alm: { h: 15, hh: 20 } });
      T('AI-606', { desc: 'Aeration dissolved oxygen', eu: 'mg/L', hi: 8, dec: 2, v: 2, alm: { l: 1, ll: 0.5 } });
      T('LI-607', { desc: 'Clarifier sludge blanket', eu: 'm', hi: 4, dec: 2, v: 1.2, alm: { h: 2.2, hh: 2.8 } });
      T('AI-608', { desc: 'Effluent suspended solids', eu: 'mg/L', hi: 120, v: 10, alm: { h: 30 } });
      P('P-602', { desc: 'Oil skimmer pump', rated: 8, auto: true });
      P('B-606', { desc: 'Aeration blower', rated: 120, run: true, kind: 'blower' });
      P('P-607', { desc: 'Sludge return pump', rated: 20, run: true });
      V('FV-604', { desc: 'Acid dosing pump', pos: 5, stroke: 3 });
      C('AIC-604', { desc: 'Effluent pH', pv: 'AI-604', out: 'FV-604', sp: 7.5, lo: 0, hi: 14, kp: 0.8, ti: 90, dir: -1, op: 5 });
      C('AIC-606', { drv: ['B-606'], desc: 'Dissolved oxygen', pv: 'AI-606', sp: 2, hi: 8, kp: 4, ti: 90, op: 55, outFn: op => { S.u.wwt.bl = op / 100; } });
      F('wwt-skim', { at: 'API', label: 'Hand-skim the separator', dur: 300, act: S => { st('LI-602', Math.max(0, g('LI-602') - 15)); return 'Rolled the slotted skimmer pipe down and drained 15 cm of oil to the slop tank.'; } });
      F('wwt-divert', { at: 'API', label: 'Divert inflow to the emergency basin', dur: 90, act: S => { S.u.wwt.divert = 1800; return 'Inlet gate turned to the emergency basin. We have about 30 minutes of holding capacity.'; } });
      F('wwt-sample', { at: 'CLR', label: 'Take an effluent sample', dur: 200, act: S => `Effluent grab sample: pH ${g('AI-604').toFixed(2)}, oil ${g('AI-605').toFixed(0)} ppm, TSS ${g('AI-608').toFixed(0)} mg/L.` });
      reg(S, WWT);
    },
    step(S, dt) {
      const u = S.u.wwt;
      if (u.spillT > 0) { u.spillT -= dt; if (u.spillT <= 0) { u.pH0 = 8; u.oil = 0.004; } }
      if (u.divert > 0) u.divert -= dt;
      const div = u.divert > 0;
      const Fin = div ? 8 : g('FI-307') + 45;
      st('FI-601', lag(g('FI-601'), Fin, 10, dt));
      st('AI-603', lag(g('AI-603'), div ? 8 : u.pH0, 60, dt));
      const sk = S.pmp['P-602']; // level start and stop at 80 % and 20 % of the 35 cm baffle
      if (sk.auto && !sk.trip) { if (!sk.run && g('LI-602') >= 28) { sk.run = true; u.skA = true; PL.log('sys', 'P-602 oil skimmer pump auto-started on high oil layer.'); } else if (sk.run && u.skA && g('LI-602') <= 7) { sk.run = false; u.skA = false; PL.log('sys', 'P-602 oil skimmer pump auto-stopped on low oil layer.'); } }
      if (!sk.run) u.skA = false;
      const c604 = S.ctl['AIC-604'], lo604 = g('FI-601') < 10; // no acid into a line without water
      if (lo604) { if (!u.acid) PL.raise('AIC-604.LOCK', 'Acid dosing locked out: water flow low', 2, { unit: 'wwt' }); u.acid = true; c604.mode = 'MAN'; c604.op = 0; S.vlv['FV-604'].cmd = 0; } else if (u.acid) { u.acid = false; PL.clearAlm('AIC-604.LOCK'); PL.log('sys', 'Water flow is back: acid dosing released. AIC-604 is still in MAN at 0 %.'); }
      const skim = S.pmp['P-602'].run && g('LI-602') > 1 ? 2 : 0;
      S.pmp['P-602'].load = skim / 2;
      st('LI-602', clamp(g('LI-602') + (g('FI-601') * (div ? 0.004 : u.oil) - skim) * 16.7 / 3600 * dt, 0, 60));
      const x0 = Math.sinh((g('AI-603') - 7) / 1.2);
      const A = 600 * pos(S, 'FV-604') / Math.max(g('FI-601'), 5);
      u.mix = lag(u.mix, 7 + 1.2 * Math.asinh(x0 - A), 90, dt);
      st('AI-604', lag(g('AI-604'), clamp(u.mix, 1, 13), 20, dt));
      st('FV-604p', S.vlv['FV-604'].pos);
      st('AI-605', lag(g('AI-605'), 4 + Math.max(0, g('LI-602') - 35) * 2.2, 120, dt));
      const bl = S.pmp['B-606'].run ? (u.bl ?? 0.55) : 0;
      S.pmp['B-606'].load = bl;
      const OUR = 1.2 * (g('FI-601') / 61) * (1 + Math.max(0, g('AI-605') - 5) * 0.05) * (Math.abs(g('AI-604') - 7.5) > 2 ? 0.4 : 1);
      st('AI-606', clamp(g('AI-606') + (0.31 * bl * (9 - g('AI-606')) - OUR) / 60 * dt, 0, 9));
      const sp = S.pmp['P-607'].run;
      st('LI-607', clamp(g('LI-607') + (0.6 - (sp ? 0.75 * Math.min(1, g('LI-607') / 1.2) : 0)) / 3600 * dt, 0.2, 4));
      st('AI-608', lag(g('AI-608'), 10 + Math.max(0, g('LI-607') - 2.2) * 80, 120, dt));
    },
    faults: [
      { id: 'wwt-caustic', label: 'Caustic spill reaches the sewer', apply: S => { S.u.wwt.pH0 = 10.4; S.u.wwt.spillT = 2400; PL.log('radio', 'Control, we spilled caustic soda at the truck bay. It is going down the drain, sorry.', 'Contractor'); } },
      { id: 'wwt-oil', label: 'Oil slug in the sewer', apply: S => { S.u.wwt.oil = 0.035; S.u.wwt.spillT = 2400; } },
    ],
    g: [
      ['go', 180, 40, 'sws', 'Process water'], ['L', '180,54 180,110', 'w', 'FI-601'], ['v', 14, 120, 'FI-601'], ['v', 14, 170, 'AI-603'],
      ['basin', 150, 110, 170, 90, 'API separator'], ['v', 14, 220, 'LI-602'], ['pump', 330, 260, 'P-602'], ['L', '200,200 200,260 315,260', 'p', 'P-602'], ['t', 350, 265, 'Slop oil', 12],
      ['L', '320,155 420,155', 'w', 'FI-601'], ['basin', 420, 110, 150, 90, 'pH tank'], ['v', 430, 215, 'AI-604'], ['c', 440, 265, 'AIC-604'],
      ['L', '495,40 495,110', 'p'], ['cv', 495, 70, 'FV-604', 'l'], ['t', 515, 45, 'Sulphuric acid', 12],
      ['L', '570,155 640,155 640,330 100,330 100,370', 'w', 'FI-601'], ['basin', 100, 370, 380, 130, 'Aeration basin'], ['v', 500, 340, 'AI-606'], ['ld', 500, 359, 480, 380], ['c', 234, 512, 'AIC-606'],
      ['blower', 540, 470, 'B-606'], ['L', '522,470 480,470', 'g'],
      ['L', '480,420 630,420', 'w', 'FI-601'], ['clar', 700, 420, 70, 'Clarifier'], ['v', 700, 470, 'LI-607'], ['v', 830, 470, 'AI-608'],
      ['L', '770,420 940,420', 'w', 'FI-601'], ['v', 820, 356, 'AI-605'], ['t', 850, 412, 'To the harbour', 12],
      ['L', '680,450 680,520 615,520', 'w'], ['pump', 600, 520, 'P-607'], ['L', '585,520 500,520 500,490 480,490', 'w'], ['ar', 482, 490, 'l'], ['t', 380, 552, 'Return sludge to basin', 11],
    ],
    m: [
      { id: 'API', t: 'basin', x: 200, z: 70, w: 30, d: 14, label: 'API oil separator', tags: ['LI-602', 'FI-601'] },
      { id: 'NEU', t: 'basin', x: 200, z: 95, w: 14, d: 14, label: 'pH neutralisation tank', tags: ['AI-603', 'AI-604'], sel: { k: 'ctl', id: 'AIC-604' } },
      { id: 'AER', t: 'basin', x: 240, z: 110, w: 40, d: 24, label: 'Aeration basin', tags: ['AI-606'], sel: { k: 'ctl', id: 'AIC-606' }, aer: true },
      { id: 'CLR', t: 'clar', x: 260, z: 150, r: 14, label: 'Clarifier', tags: ['LI-607', 'AI-608', 'AI-605'] },
    ],
  };


  // ================= 7. OIL REGENERATION =================
  const ORU = {
    id: 'oru', name: 'Oil regeneration', short: 'ORU', hue: '#a8743f',
    blurb: 'Used lubricating oil from trucks is heated and distilled under deep vacuum, then bleached with clay and filtered through leaf filters to make clean base oil again. Vacuum, heater temperature and filter cake decide the colour of what you sell.',
    kpis: ['LI-701', 'FI-702', 'TI-703', 'PI-704', 'AI-706', 'PDI-708'],
    pens: ['FI-702', 'TI-703', 'PI-704', 'AI-706', 'PDI-708', 'FI-709'],
    init(S, o) {
      const { T, V, P, C, F } = mk('oru');
      S.u.oru = { leak: 0, frate: 1, heat: true, low: 0 };
      T('LI-701', { desc: 'Used oil tank T-701 level', eu: '%', v: 55, alm: { h: 85, l: 10 } });
      T('FI-702', { desc: 'Vacuum unit feed', eu: 'm³/h', hi: 15, v: 8, alm: { l: 4 } });
      T('TI-703', { desc: 'Heater H-703 outlet temperature', eu: '°C', hi: 450, dec: 0, v: 320, alm: { h: 340, hh: 360 } });
      T('PI-704', { desc: 'Vacuum column top pressure', eu: 'mbar(a)', hi: 200, v: 20, alm: { h: 40, hh: 80 } });
      T('TI-705', { desc: 'Vacuum column bottom temperature', eu: '°C', hi: 450, dec: 0, v: 305 });
      T('AI-706', { desc: 'Base oil colour (ASTM)', eu: 'ASTM', hi: 8, dec: 2, v: 1, alm: { h: 2, hh: 3 } });
      T('FI-707', { desc: 'Bleaching clay dosing', eu: 'kg/h', hi: 200, dec: 0, v: 80 });
      T('PDI-708', { desc: 'Leaf filter pressure drop', eu: 'bar', hi: 4, dec: 2, v: 0.6, alm: { h: 2, hh: 2.8 } });
      T('FI-709', { desc: 'Base oil to storage', eu: 'm³/h', hi: 15, dec: 1, v: 6 });
      T('FI-710', { desc: 'Gasoil side draw', eu: 'm³/h', hi: 5, dec: 2, v: 1.2 });
      T('LI-711', { desc: 'Vacuum column bottoms level', eu: '%', v: 50, alm: { h: 85, l: 15 } });
      P('P-702A', { desc: 'Vacuum unit feed pump A', rated: 22, run: true, partner: 'P-702B' });
      P('P-702B', { desc: 'Vacuum unit feed pump B', rated: 22, partner: 'P-702A', auto: true });
      P('P-711', { desc: 'Residue pump', rated: 15, run: true });
      V('FV-702', { desc: 'Feed flow valve', pos: 53 });
      V('FV-703', { desc: 'Heater fuel valve', pos: 78, stroke: 10 });
      V('FV-704', { desc: 'Vapour recycle to the ejector suction', pos: 22 });
      V('XV-704', { desc: 'Ejector motive steam valve', kind: 'xv', stroke: 15, pos: 100 });
      V('FV-707', { desc: 'Clay dosing screw', pos: 40 });
      V('FV-711', { desc: 'Residue valve', pos: 20 });
      C('FIC-702', { drv: ['P-702A', 'P-702B'], desc: 'Vacuum unit feed', pv: 'FI-702', out: 'FV-702', sp: 8, hi: 15, kp: 0.5, ti: 8, op: 53 });
      C('TIC-703', { desc: 'Heater outlet temperature', pv: 'TI-703', out: 'FV-703', sp: 320, hi: 450, kp: 1.2, ti: 100, op: 78 });
      C('PIC-704', { desc: 'Column vacuum', pv: 'PI-704', out: 'FV-704', sp: 20, hi: 200, kp: 0.6, ti: 30, op: 22 });
      C('FIC-707', { desc: 'Bleaching clay dosing', pv: 'FI-707', out: 'FV-707', sp: 80, hi: 200, kp: 0.5, ti: 8, op: 40 });
      C('LIC-711', { desc: 'Column bottoms level', pv: 'LI-711', out: 'FV-711', sp: 50, kp: 8, ti: 800, dir: -1, op: 20 });
      F('oru-leak', { at: 'C-704', label: 'Hunt for a vacuum air leak', dur: 240, act: S => { if (S.u.oru.leak) { S.u.oru.leak = 0; return 'Found it: a gasket on the column overhead flange was sucking air, you could hear it whistle. Tightened the bolts, the hiss is gone.'; } return 'Walked the whole vacuum system with the ultrasonic detector. No leaks found.'; } });
      F('oru-filter', { at: 'F-708', label: 'Swap leaf filters and sluice the cake', dur: 300, act: S => { st('PDI-708', 0.3); S.u.oru.frate = 1; return 'Swapped to the clean leaf filter and sluiced the spent clay cake from the other one. It is ready as standby.'; } });
      F('oru-sample', { at: 'F-708', label: 'Take a base oil sample', dur: 200, act: S => `Lab: base oil colour ${g('AI-706').toFixed(1)} ASTM, ${g('AI-706') < 2 ? 'clear and bright, on spec' : 'too dark, off spec'}.` });
      reg(S, ORU);
    },
    step(S, dt) {
      const u = S.u.oru;
      const filt = g('PDI-708') > 2.6 ? clamp(1 - (g('PDI-708') - 2.6) / 0.6, 0.1, 1) : 1;
      const F = run(S, 'P-702A', 'P-702B') && g('LI-701') > 2 ? 15 * pos(S, 'FV-702') * filt : 0;
      S.pmp['P-702A'].load = S.pmp['P-702B'].load = F / 15;
      st('FI-702', lag(g('FI-702'), F, 3, dt));
      st('LI-701', clamp(g('LI-701') + (7.5 - g('FI-702')) / 400 * 100 / 3600 * dt, 0, 100));
      const tic = S.ctl['TIC-703'];
      if (u.heat) {
        if (g('FI-702') < 3) { u.low += dt; if (u.low > 20) { u.heat = false; PL.raise('H-703.TRIP', 'Heater H-703 tripped: low feed flow', 1, { unit: 'oru', trip: true }); } } else u.low = 0;
        if (g('TI-703') > 360) { u.heat = false; PL.raise('H-703.TRIP', 'Heater H-703 tripped: outlet temperature high-high', 1, { unit: 'oru', trip: true }); }
      }
      if (u.pg > 0) { u.pg -= dt; if (g('FI-702') < 3) { u.pg = 0; PL.log('sys', 'H-703 purge stopped: feed flow lost.'); } else if (u.pg <= 0) { u.heat = true; u.low = 0; tic.op = 10; S.vlv['FV-703'].force = null; PL.log('sys', 'H-703 purged and relit at low fire. TIC-703 is in MAN.'); } }
      PL.hold('TIC-703', u.heat ? null : 'H-703 is not firing, the fuel valve is shut', true);
      if (!u.heat) { tic.mode = 'MAN'; tic.op = 0; S.vlv['FV-703'].force = 0; } else S.vlv['FV-703'].force = null;
      const Fe = Math.max(g('FI-702'), 2);
      const fire = u.heat ? pos(S, 'FV-703') : 0;
      st('TI-703', lag(g('TI-703'), g('FI-702') > 0.5 ? Math.min(450, 40 + 360 * fire * Math.sqrt(8 / Fe)) : g('TI-703') * (fire ? 1.0005 : 0.998), 120, dt));
      st('TI-705', lag(g('TI-705'), g('TI-703') - 15, 200, dt));
      const steam = Math.sqrt(clamp(g('PI-502') / 40, 0, 1.2));
      u.P = lag(u.P ?? 20, clamp(200 - 230 * pos(S, 'XV-704') * (1 - pos(S, 'FV-704')) * steam + u.leak * 140, 5, 1013), 30, dt); st('PI-704', Math.min(200, u.P)); // the gauge stops at 200
      st('FI-707', lag(g('FI-707'), 200 * pos(S, 'FV-707'), 3, dt));
      st('PDI-708', Math.min(4, g('PDI-708') + 0.0001 * u.frate * (g('FI-707') / 80) * (g('FI-702') / 8) * dt));
      const hot = clamp((g('TI-703') - 200) / 100, 0, 1);
      const raw = 1.6 + Math.max(0, u.P - 20) * 0.04 + Math.max(0, 320 - g('TI-703')) * 0.03;
      st('AI-706', lag(g('AI-706'), clamp(raw * (0.4 + 0.6 * Math.exp(-g('FI-707') / (Fe * 10))), 0.5, 8), 300, dt));
      st('FI-709', lag(g('FI-709'), g('FI-702') * 0.75 * hot, 10, dt));
      st('FI-710', lag(g('FI-710'), g('FI-702') * 0.15 * hot, 10, dt));
      st('LI-711', clamp(g('LI-711') + (g('FI-702') * (1 - 0.9 * hot) - (run(S, 'P-711') ? 4 * pos(S, 'FV-711') : 0)) / 8 * 100 / 3600 * dt, 0, 100));
    },
    eqActions: {
      'H-703': [{ label: 'Purge and relight heater', fn: S => { const u = S.u.oru; if (u.heat) return 'Heater is already firing.'; if (g('FI-702') < 5) return 'Relight permissive: feed flow must be above 5 m³/h.'; if (u.pg > 0) return 'Purge already running.'; if (g('TI-703') > 350) return 'Relight permissive: outlet temperature must be below 350 °C.'; u.pg = 120; PL.clearAlm('H-703.TRIP'); PL.ack('H-703.TRIP'); return 'Purge started: two minutes of air, then the burners light at low fire. TIC-703 stays in MAN.'; } }],
    },
    faults: [
      { id: 'oru-leak', label: 'Air leak into the vacuum column', apply: S => { S.u.oru.leak = 1; } },
      { id: 'oru-filter', label: 'Leaf filter blinding fast', apply: S => { S.u.oru.frate = 7; } },
      { id: 'oru-p702', label: 'Vacuum feed pump A trips', apply: S => PL.tripPump('P-702A', 'motor overload') },
    ],
    g: [
      ['t', 40, 120, 'Used oil from trucks', 12], ['L', '40,128 40,150 60,150', 'p', 'LI-701'], ['ar', 58, 150, 'r'],
      ['tank', 60, 140, 120, 150, 'LI-701', 'T-701'], ['v', 60, 305, 'LI-701'],
      ['L', '120,290 120,400 170,400', 'p', 'FI-702'], ['pump', 185, 400, 'P-702A'], ['pump', 185, 480, 'P-702B'], ['L', '140,400 140,480 170,480', 'p'],
      ['L', '200,385 240,385 240,465 200,465', 'p', 'FI-702'], ['L', '240,425 390,425 390,370', 'p', 'FI-702'], ['cv', 290, 425, 'FV-702'], ['c', 250, 450, 'FIC-702'],
      ['furn', 330, 210, 120, 160, 'H-703'], ['L', '230,300 330,300', 'f'], ['t', 232, 322, 'Fuel gas', 11], ['cv', 255, 300, 'FV-703'], ['c', 196, 212, 'TIC-703'], ['v', 400, 120, 'TI-703'],
      ['L', '390,210 390,170 520,170 520,330 540,330', 'p', 'FI-702'],
      ['col', 540, 70, 70, 420, 'C-704', 'LI-711'], ['v', 410, 450, 'TI-705'],
      ['L', '575,70 575,46 740,46', 'g'], ['hx', 757, 46, 'Ejectors'], ['L', '774,46 960,46', 's'], ['cv', 880, 46, 'XV-704'], ['t', 906, 72, 'Motive steam', 11], ['L', '757,63 757,102 620,102 620,46', 'g'], ['cv', 690, 102, 'FV-704', 'b'], ['c', 790, 90, 'PIC-704'],
      ['L', '610,130 668,130', 'p', 'FI-710'], ['ar', 670, 130, 'r'], ['v', 620, 136, 'FI-710'],
      ['L', '610,280 650,280', 'p', 'FI-709'], ['col', 650, 230, 50, 130, 'D-707'], ['c', 748, 176, 'FIC-707'], ['ld', 712, 206, 675, 206, 675, 230], ['t', 715, 248, 'Bleaching clay', 12],
      ['L', '700,330 760,330', 'p', 'FI-709'], ['col', 760, 290, 36, 100, 'F-708A'], ['col', 806, 290, 36, 100, 'F-708B'], ['L', '824,388 824,410 860,410 860,470 975,470', 'p', 'FI-709'], ['ar', 977, 470, 'r'], ['L', '796,340 806,340', 'p'],
      ['v', 868, 280, 'PDI-708'], ['v', 868, 325, 'AI-706'], ['v', 868, 370, 'FI-709'], ['t', 870, 490, 'Base oil to storage', 12],
      ['L', '575,490 575,530 680,530', 'p', 'LI-711'], ['pump', 695, 520, 'P-711'], ['L', '710,520 790,520', 'p'], ['ar', 792, 520, 'r'], ['t', 800, 544, 'To fuel oil', 11], ['cv', 760, 520, 'FV-711'], ['c', 405, 496, 'LIC-711'],
    ],
    m: [
      { id: 'T-701', t: 'tank', x: 215, z: -85, r: 9, h: 12, lvl: 'LI-701', label: 'Used oil tank T-701', tags: ['LI-701'] },
      { id: 'P-702', t: 'pump', x: 232, z: -60, p: 'P-702A', p2: 'P-702B', label: 'Feed pumps P-702A/B', tags: ['FI-702'] },
      { id: 'H-703', t: 'furn', x: 250, z: -40, w: 12, d: 9, h: 12, glow: 'TI-703', gmax: 330, label: 'Heater H-703', tags: ['TI-703', 'FI-702'], sel: { k: 'ctl', id: 'TIC-703' } },
      { id: 'C-704', t: 'col', x: 265, z: -75, r: 3, h: 28, label: 'Vacuum column C-704', tags: ['PI-704', 'TI-705', 'LI-711'], sel: { k: 'ctl', id: 'PIC-704' } },
      { id: 'F-708', t: 'col', x: 280, z: -45, r: 1.6, h: 8, label: 'Bleacher and leaf filters F-708', tags: ['FI-707', 'PDI-708', 'AI-706', 'FI-709'] },
    ],
  };

  PL.UNITS.push(TT, CDU, SWS, AGT, UTL, WWT, ORU);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -20, z: -150, w: 30, d: 18, h: 9, col: 0xe8e2d4, label: 'Control room' };
})();
