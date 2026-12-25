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

  // ================= 1. REACTOR CORE =================
  const RX = {
    id: 'rx', tab: 'Reactor', name: 'Reactor core and recirculation', short: 'RX', hue: '#7f8dff', pad: [-60, -20, 60, 50],
    blurb: '764 fuel assemblies stand in water at 286 °C and split uranium atoms at a steady rate. Rods pull the power down or let it rise, and the recirculation pumps trim it: more flow sweeps the steam bubbles out of the core, and water without bubbles makes the reaction go faster.',
    kpis: ['NI-101', 'ZI-104', 'FI-105', 'JI-108', 'XI-112', 'TI-111'],
    pens: ['NI-101', 'FI-105', 'ZI-104', 'XI-113', 'XI-114', 'JI-108'],
    init(S, o) {
      const { T, V, P, C, F } = mk('rx');
      S.u.rx = { n: 1, qth: 3300, decay: 0, scram: false, why: '', tScram: -1, boron: 0 };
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
      V('ZV-104', { desc: 'Rod drive demand (position)', pos: 82, stroke: 200 });
      V('SV-105', { desc: 'Recirculation speed demand', pos: 90, stroke: 40 });
      P('P-105A', { desc: 'Recirculation pump A', rated: 6000, run: true });
      P('P-105B', { desc: 'Recirculation pump B', rated: 6000, run: true });
      C('ZIC-104', { desc: 'Control rod bank position', pv: 'ZI-104', out: 'ZV-104', sp: 82, op: 82, kp: 1, ti: 40 });
      C('JIC-101', { desc: 'Reactor power, by recirculation flow', pv: 'NI-101', out: 'SV-105', sp: 100, hi: 125, kp: 0.4, ti: 40, op: 90, from: 'JIC-301', cas: () => S.ctl['JIC-301'] ? S.ctl['JIC-301'].sp / 11 : 100 });
      F('rx-map', { at: 'RPV', label: 'Reactor engineer: run a core power map', dur: 180, act: S => `Core map: hottest assembly at ${g('XI-112').toFixed(2)} boiling margin, power shape normal.` });
      F('rx-rod', { at: 'CRD', label: 'Repair the control rod drive', dur: 420, act: S => 'Rod drive water unit checked. No fault found.' });
      F('rx-ni', { at: 'RPV', label: 'Calibrate the neutron monitors against the heat balance', dur: 240, act: S => 'Neutron monitors agree with the heat balance.' });
      reg(S, RX);
    },
    step(S, dt) { },
    eqActions: {
      RPV: [
        { label: 'Manual scram: all control rods in', fn: S => { NUC.scram('manual scram'); return 'Scram: all rods are driving in. Check that they read zero, then watch pressure and level.'; } },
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
      S.u.vsl = { p: 70, L: 0, steam: 6430, wTurb: 6430, wByp: 0, wSrv: 0, iso: false, dem: 6430 };
      T('PI-201', { desc: 'Reactor pressure', eu: 'bar', hi: 100, dec: 1, v: 70, alm: { l: 62, h: 72.5, hh: 75 } });
      T('LI-202', { desc: 'Reactor water level (0 = normal, fuel starts at −400)', eu: 'cm', lo: -450, hi: 200, dec: 0, v: 0, alm: { ll: -130, l: -40, h: 40, hh: 60 } });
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
      C('LIC-202', { desc: 'Reactor water level (sets the feedwater flow)', pv: 'LI-202', sp: 0, lo: -450, hi: 200, kp: 1.2, ti: 60, op: 50 });
      F('vsl-srv', { at: 'SRV', label: 'Free the relief valve pilot', dur: 420, act: S => 'Relief valves checked, all closed.' });
      F('vsl-lt', { at: 'MSL', label: 'Calibrate the level transmitters', dur: 300, act: S => 'Level transmitters checked, no drift found.' });
      F('vsl-chem', { at: 'MSL', label: 'Take a reactor water sample', dur: 240, act: S => 'Reactor water sample: normal.' });
      reg(S, VSL);
    },
    step(S, dt) { },
    eqActions: {
      MSL: [
        { label: 'Close the steam line isolation valves', fn: S => { NUC.isolate('closed by the operator'); return 'Isolation valves closing. The reactor scrams and the relief valves take the pressure.'; } },
        { label: 'Open the steam line isolation valves', fn: S => NUC.unisolate() },
      ],
      SRV: [{ label: 'Depressurize the reactor through the relief valves', fn: S => { S.u.vsl.ads = true; return 'Relief valves open. Pressure falls fast: the low-pressure pumps take over below 20 bar.'; } }, { label: 'Close the relief valves', fn: S => { S.u.vsl.ads = false; return 'Relief valves told to close.'; } }],
    },
    faults: [
      { id: 'vsl-srv', label: 'A relief valve sticks open', apply: S => { S.u.vsl.srvStuck = 1; } },
      { id: 'vsl-msiv', label: 'Steam line isolation valves close', apply: S => { NUC.isolate('loss of control air'); } },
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
      S.u.saf = { inj: 0, sig: false, iso: false };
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
      P('P-606', { desc: 'RCIC steam-driven pump', rated: 0, run: false, auto: true });
      P('P-607', { desc: 'HPCI steam-driven pump', rated: 0, run: false, auto: true });
      P('P-608A', { desc: 'Low-pressure injection and pool cooling pump A', rated: 180, run: false, auto: true });
      P('P-608B', { desc: 'Low-pressure injection and pool cooling pump B', rated: 180, run: false, auto: true });
      P('P-614', { desc: 'Boron injection pump', rated: 60, run: false });
      C('FIC-606', { desc: 'RCIC flow', pv: 'FI-606', out: 'FV-606', sp: 140, hi: 200, kp: 0.6, ti: 8, op: 0 });
      C('FIC-607', { desc: 'HPCI flow', pv: 'FI-607', out: 'FV-607', sp: 1100, hi: 1500, kp: 0.6, ti: 8, op: 0 });
      C('TIC-602', { desc: 'Pool cooling', pv: 'TI-602', out: 'TV-609', sp: 27, hi: 140, kp: 5, ti: 60, dir: -1, op: 0 });
      F('saf-rcic', { at: 'RCIC', label: 'Latch the RCIC trip valve by hand', dur: 300, act: S => 'RCIC trip valve is latched.' });
      F('saf-walk', { at: 'POOL', label: 'Check the pool and the pump rooms', dur: 240, act: S => `Pump rooms dry, pool at ${g('TI-602').toFixed(0)} °C.` });
      F('saf-cst', { at: 'CST', label: 'Refill the condensate storage tank from the fire main', dur: 600, act: S => { st('LI-605', Math.min(100, g('LI-605') + 25)); return 'Storage tank refilled.'; } });
      reg(S, SAF);
    },
    step(S, dt) { },
    eqActions: {
      RHR: [{ label: 'Switch the electric pumps to reactor injection', fn: S => { S.u.saf.mode = 'inj'; return 'Lined up to the reactor. Flow starts below 20 bar.'; } }, { label: 'Switch the electric pumps to pool cooling', fn: S => { S.u.saf.mode = 'pool'; return 'Lined up to cool the pool.'; } }],
    },
    faults: [
      { id: 'saf-leak', label: 'Small steam leak inside the containment', apply: S => { S.u.saf.leak = 1; } },
      { id: 'saf-loca', label: 'A recirculation pipe breaks', apply: S => { S.u.saf.leak = 12; } },
      { id: 'saf-rcic', label: 'RCIC trips when it starts', apply: S => { S.u.saf.rcicBad = 1; } },
      { id: 'saf-hpci', label: 'HPCI does not start', apply: S => { S.u.saf.hpciBad = 1; } },
    ],
    g: [], m: [],
  };

  // actions other units use: protection system
  window.NUC = {
    scram(why) { const r = PL.S.u.rx; if (r.scram) return; r.scram = true; r.why = why; r.tScram = PL.S.t; PL.raise('RX.SCRAM', `Reactor scram: ${why}`, 1, { unit: 'rx', trip: true, crit: true }); PL.log('sys', `Reactor scram: ${why}. All rods in.`); },
    resetScram() { const r = PL.S.u.rx; r.scram = false; PL.clearAlm('RX.SCRAM'); return 'Scram reset.'; },
    isolate(why) { const v = PL.S.u.vsl; v.iso = true; v.isoWhy = why; ['XV-211', 'XV-212'].forEach(i => { PL.S.vlv[i].cmd = 0; }); },
    unisolate() { PL.S.u.vsl.iso = false; ['XV-211', 'XV-212'].forEach(i => { PL.S.vlv[i].cmd = 100; }); return 'Isolation valves opening.'; },
    turbineTrip(why) { }, // filled in by plant.js
  };
  PL.UNITS.push(RX, VSL);
  PL.SAF = SAF; // plant.js puts the units in order
})();
