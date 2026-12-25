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
  const reg = (S, u) => (u.m || []).forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));

  // ================= 3. TURBINE AND GENERATOR =================
  const TG = {
    id: 'tg', tab: 'Turbine', name: 'Turbine and generator', short: 'TG', hue: '#ff9a4d', pad: [35, 0, 90, 44],
    blurb: 'One shaft, 60 metres long, at 1,800 revolutions a minute. A high-pressure turbine, dryers that take the water out of the steam, and two low-pressure turbines turn a generator that feeds 1,100 MW into the grid. When it trips, the steam has to go somewhere else within a second.',
    kpis: ['JI-301', 'SI-302', 'FI-303', 'XI-306', 'PI-307', 'XI-308'],
    pens: ['JI-301', 'FI-303', 'SI-302', 'XI-306', 'TI-311', 'PI-201'],
    init(S, o) {
      const { T, V, P, C, F } = mk('tg');
      S.u.tg = { trip: false, brk: true, mw: 1100, w: 6430 };
      T('JI-301', { desc: 'Generator output', eu: 'MW', hi: 1300, dec: 0, v: 1100 });
      T('SI-302', { desc: 'Turbine speed', eu: 'rpm', hi: 2200, dec: 0, v: 1800, alm: { h: 1870, hh: 1980 } });
      T('FI-303', { desc: 'Steam to the turbine', eu: 't/h', hi: 8000, dec: 0, v: 6430 });
      T('PI-304', { desc: 'Steam pressure after the high-pressure turbine', eu: 'bar', hi: 20, dec: 1, v: 12 });
      T('TI-305', { desc: 'Steam temperature after the dryers', eu: '°C', hi: 350, dec: 0, v: 255 });
      T('XI-306', { desc: 'Bearing vibration', eu: 'mm/s', hi: 20, dec: 1, v: 2.6, alm: { h: 7, hh: 11 } });
      T('PI-307', { desc: 'Bearing oil pressure', eu: 'bar', hi: 4, dec: 2, v: 1.8, alm: { l: 1.2, ll: 0.8 } });
      T('XI-308', { desc: 'Grid frequency', eu: 'Hz', lo: 58, hi: 62, dec: 2, v: 60, alm: { l: 59.4, h: 60.6 } });
      T('TI-311', { desc: 'Generator cooling gas temperature', eu: '°C', hi: 100, dec: 1, v: 40, alm: { h: 48, hh: 58 } });
      T('PI-312', { desc: 'Generator hydrogen pressure', eu: 'bar', hi: 8, dec: 2, v: 5.2, alm: { l: 4.6 } });
      V('SV-301', { desc: 'Turbine governor valves', pos: 88, stroke: 6 });
      V('XV-302', { desc: 'Turbine stop valves', kind: 'xv', pos: 100, stroke: 0.4 });
      V('TV-311', { desc: 'Hydrogen cooler water valve', pos: 50, stroke: 15 });
      P('P-307A', { desc: 'Shaft oil pump', rated: 80, run: true, partner: 'P-307B' });
      P('P-307B', { desc: 'Standby oil pump', rated: 80, run: false, auto: true });
      C('JIC-301', { desc: 'Generator load target (sets the reactor power)', pv: 'JI-301', sp: 1100, hi: 1300, kp: 0.2, ti: 60, op: 50 });
      C('SIC-302', { desc: 'Turbine speed before the generator is on the grid', pv: 'SI-302', sp: 1800, hi: 2200, kp: 2, ti: 15, op: 0, mode: 'MAN' });
      C('TIC-311', { desc: 'Generator cooling gas temperature', pv: 'TI-311', out: 'TV-311', sp: 40, kp: 2, ti: 40, dir: -1, op: 50 });
      F('tg-oil', { at: 'TG-301', label: 'Change the oil filter', dur: 300, act: S => 'Oil filter changed over.' });
      F('tg-vib', { at: 'TG-301', label: 'Listen to the turbine bearings', dur: 180, act: S => `Bearings: ${g('XI-306').toFixed(1)} mm/s.` });
      reg(S, TG);
    },
    step(S, dt) { },
    eqActions: {
      'TG-301': [
        { label: 'Trip the turbine', fn: S => { NUC.turbineTrip('tripped by the operator'); return 'Turbine tripped.'; } },
        { label: 'Reset the turbine trip and open the stop valves', fn: S => 'Turbine latched.' },
      ],
      GEN: [
        { label: 'Close the generator breaker (synchronize)', fn: S => 'Generator is already on the grid.' },
        { label: 'Open the generator breaker', fn: S => 'Breaker opened.' },
      ],
    },
    faults: [
      { id: 'tg-vib', label: 'Turbine vibration rises', apply: S => { S.u.tg.vib = 1; } },
      { id: 'tg-oil', label: 'Turbine oil filter blocks', apply: S => { S.u.tg.oilF = 1; } },
      { id: 'tg-gov', label: 'A turbine governor valve sticks', apply: S => { S.vlv['SV-301'].stuck = true; } },
      { id: 'tg-grid', label: 'The grid rejects the load', apply: S => { S.u.tg.reject = 1; } },
      { id: 'tg-h2', label: 'Hydrogen cooler valve sticks', apply: S => { S.vlv['TV-311'].stuck = true; } },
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
      S.u.cnd = { p: 50, air: 1, ok: true };
      T('PI-401', { desc: 'Condenser pressure (absolute)', eu: 'mbar', hi: 1000, dec: 0, v: 50, alm: { h: 110, hh: 250 } });
      T('LI-402', { desc: 'Hotwell level', eu: '%', dec: 1, v: 50, alm: { ll: 10, l: 25, h: 75 } });
      T('FI-403', { desc: 'Cooling water flow', eu: 'm³/h', hi: 220000, dec: 0, v: 170000, alm: { l: 90000 } });
      T('TI-404', { desc: 'Cooling water to the condenser', eu: '°C', hi: 60, dec: 1, v: 19 });
      T('TI-405', { desc: 'Cooling water from the condenser', eu: '°C', hi: 60, dec: 1, v: 30, alm: { h: 42 } });
      T('XI-406', { desc: 'Condenser tube cleanliness', eu: '%', dec: 0, v: 88, alm: { l: 65 } });
      T('AI-407', { desc: 'Condensate conductivity', eu: 'µS/cm', hi: 5, dec: 2, v: 0.07, alm: { h: 0.3, hh: 1 } });
      T('FI-408', { desc: 'Off-gas flow (air drawn out of the condenser)', eu: 'm³/h', hi: 400, dec: 0, v: 40, alm: { h: 120 } });
      T('RI-409', { desc: 'Off-gas radiation after the filters', eu: '% of limit', hi: 200, dec: 1, v: 2, alm: { h: 30, hh: 100 } });
      T('LI-411', { desc: 'Cooling tower basin level', eu: '%', dec: 1, v: 70, alm: { l: 40, ll: 20 } });
      V('LV-402', { desc: 'Condensate make-up valve', pos: 10, stroke: 15 });
      V('FV-408', { desc: 'Steam to the air ejectors', pos: 60, stroke: 10 });
      V('LV-411', { desc: 'Tower make-up valve from the river', pos: 45, stroke: 30 });
      P('P-403A', { desc: 'Cooling water pump A', rated: 520, run: true });
      P('P-403B', { desc: 'Cooling water pump B', rated: 520, run: true });
      P('P-403C', { desc: 'Cooling water pump C', rated: 520, run: true });
      P('P-408', { desc: 'Vacuum pump (start-up and standby)', rated: 90, run: false });
      C('LIC-402', { desc: 'Hotwell level', pv: 'LI-402', out: 'LV-402', sp: 50, kp: 1.5, ti: 80, op: 10 });
      C('FIC-408', { desc: 'Air ejector steam', pv: 'FI-408', out: 'FV-408', sp: 40, hi: 400, kp: 0.3, ti: 30, op: 60, mode: 'MAN' });
      C('LIC-411', { desc: 'Tower basin level', pv: 'LI-411', out: 'LV-411', sp: 70, kp: 1.5, ti: 200, op: 45 });
      F('cnd-leak', { at: 'COND', label: 'Find the air leak with helium', dur: 420, act: S => 'Helium test: no leak found.' });
      F('cnd-tube', { at: 'COND', label: 'Isolate the leaking condenser half', dur: 480, act: S => 'No tube leak found.' });
      F('cnd-clean', { at: 'COND', label: 'Run the sponge balls through the tubes', dur: 600, act: S => 'Tubes cleaned.' });
      reg(S, CND);
    },
    step(S, dt) { },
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
      S.u.fw = { w: 6430, t: 215, ok: true };
      T('PI-501', { desc: 'Condensate pump pressure', eu: 'bar', hi: 60, dec: 1, v: 38 });
      T('FI-502', { desc: 'Condensate flow', eu: 't/h', hi: 8000, dec: 0, v: 6430 });
      T('PI-503', { desc: 'Feed pump suction pressure', eu: 'bar', hi: 60, dec: 1, v: 28, alm: { l: 18, ll: 13 } });
      T('TI-504', { desc: 'Feedwater temperature to the reactor', eu: '°C', hi: 250, dec: 0, v: 215, alm: { l: 185 } });
      T('SI-505', { desc: 'Feed pump A speed', eu: 'rpm', hi: 6000, dec: 0, v: 5000, alm: { h: 5700 } });
      T('SI-506', { desc: 'Feed pump B speed', eu: 'rpm', hi: 6000, dec: 0, v: 5000, alm: { h: 5700 } });
      T('LI-508', { desc: 'High-pressure heater level', eu: '%', dec: 1, v: 50, alm: { h: 70, hh: 90 } });
      T('PDI-509', { desc: 'Pressure drop over the condensate filters', eu: 'bar', hi: 8, dec: 2, v: 2.2, alm: { h: 4 } });
      T('PI-511', { desc: 'Feed pump discharge pressure', eu: 'bar', hi: 120, dec: 1, v: 82 });
      V('SV-505', { desc: 'Feed pump turbine speed demand', pos: 72, stroke: 10 });
      V('LV-508', { desc: 'High-pressure heater drain valve', pos: 50, stroke: 10 });
      V('LV-512', { desc: 'Start-up feedwater valve', pos: 0, stroke: 15 });
      P('P-501A', { desc: 'Condensate pump A', rated: 300, run: true, partner: 'P-501C' });
      P('P-501B', { desc: 'Condensate pump B', rated: 300, run: true, partner: 'P-501C' });
      P('P-501C', { desc: 'Condensate pump C (standby)', rated: 300, run: false, auto: true });
      P('P-505A', { desc: 'Steam-driven feed pump A', rated: 0, run: true });
      P('P-505B', { desc: 'Steam-driven feed pump B', rated: 0, run: true });
      P('P-506', { desc: 'Motor-driven start-up feed pump', rated: 420, run: false });
      C('FIC-505', { desc: 'Feedwater flow', pv: 'FI-205', out: 'SV-505', sp: 6430, hi: 8000, kp: 0.5, ti: 12, op: 72, mode: 'CAS', from: 'LIC-202', cas: () => S.u.vsl.dem });
      C('LIC-508', { desc: 'High-pressure heater level', pv: 'LI-508', out: 'LV-508', sp: 50, kp: 1.2, ti: 40, dir: -1, op: 50 });
      C('LIC-512', { desc: 'Reactor level with the start-up valve (low power)', pv: 'LI-202', out: 'LV-512', sp: 0, lo: -450, hi: 200, kp: 2, ti: 60, op: 0, mode: 'MAN' });
      F('fw-filter', { at: 'DEM', label: 'Change over the condensate filters', dur: 360, act: S => 'Fresh filters in service.' });
      F('fw-pump', { at: 'FWP', label: 'Repair the feed pump oil line', dur: 480, act: S => 'Feed pumps checked.' });
      F('fw-heater', { at: 'HTR', label: 'Put the high-pressure heater back in service', dur: 360, act: S => 'Heaters are in service.' });
      reg(S, FW);
    },
    step(S, dt) { },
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
    id: 'pwr', tab: 'Power and service', name: 'Power supply and service water', short: 'PWR', hue: '#e8c547', pad: [120, 50, 80, 60],
    blurb: 'A power plant that cannot do without power. Normally the grid or its own generator feeds the pumps. If both are gone, two diesels start within ten seconds and carry what the reactor needs to stay cool. If those fail too, the batteries keep the instruments alive for a few hours.',
    kpis: ['XI-702', 'JI-701', 'XI-703', 'XI-704', 'TI-710', 'TI-711'],
    pens: ['XI-702', 'JI-701', 'JI-705', 'JI-706', 'TI-710', 'XI-708'],
    init(S, o) {
      const { T, V, P, C, F } = mk('pwr');
      S.u.pwr = { grid: true, busA: true, busB: true, norm: true, dc: true };
      T('JI-701', { desc: 'Power the plant uses itself', eu: 'MW', hi: 100, dec: 1, v: 45 });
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
      P('G-705A', { desc: 'Diesel generator A', rated: 700, run: false, auto: true, kind: 'gen' });
      P('G-705B', { desc: 'Diesel generator B', rated: 700, run: false, auto: true, kind: 'gen' });
      P('P-709A', { desc: 'Service water pump A', rated: 110, run: true, partner: 'P-709B' });
      P('P-709B', { desc: 'Service water pump B', rated: 110, run: false, auto: true });
      P('P-710A', { desc: 'Closed cooling water pump A', rated: 60, run: true, partner: 'P-710B' });
      P('P-710B', { desc: 'Closed cooling water pump B', rated: 60, run: false, auto: true });
      P('P-711', { desc: 'Fuel pool cooling pump', rated: 30, run: true });
      C('TIC-710', { desc: 'Closed cooling water temperature', pv: 'TI-710', out: 'TV-710', sp: 30, hi: 80, kp: 2, ti: 60, dir: -1, op: 50 });
      C('TIC-711', { desc: 'Fuel pool temperature', pv: 'TI-711', out: 'TV-711', sp: 34, kp: 2, ti: 200, dir: -1, op: 50 });
      F('pwr-dga', { at: 'DG-A', label: 'Repair diesel generator A', dur: 600, act: S => 'Diesel A checked.' });
      F('pwr-dgb', { at: 'DG-B', label: 'Repair diesel generator B', dur: 720, act: S => 'Diesel B checked.' });
      F('pwr-shed', { at: 'BAT', label: 'Switch off the loads the batteries do not need', dur: 300, act: S => { S.u.pwr.shed = true; return 'Battery load cut by half.'; } });
      reg(S, PWR);
    },
    step(S, dt) { },
    eqActions: {
      SWYD: [{ label: 'Connect the plant to the grid again', fn: S => 'The plant is on the grid.' }],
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

  NUC.turbineTrip = why => { const t = PL.S.u.tg; if (t.trip) return; t.trip = true; PL.raise('TG.TRIP', `Turbine trip: ${why}`, 1, { unit: 'tg', trip: true }); PL.S.vlv['XV-302'].cmd = 0; };
  PL.UNITS.push(TG, CND, FW, PL.SAF, PWR);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
})();
