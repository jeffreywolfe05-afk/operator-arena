/* Operator Arena · Halden Chemicals: an ethylene oxide / mono-ethylene glycol (EO/MEG) complex.
   Seven units in the shared Operator Arena format: init (tags, valves, pumps, controllers, field jobs), step (physics),
   g (schematic 1000x560), m (3D layout in metres), faults, eqActions.
   The process engine is component based: the cycle gas loop carries an inventory (kmol) of ethylene, oxygen, methane,
   CO2, argon, nitrogen and ethane that is integrated every step from the make-ups, the reactor kinetics, CO2 removal,
   purge and losses. The EO reactor uses Arrhenius kinetics for EO formation (-105 kJ/mol) and ethylene combustion
   (-1323 kJ/mol) with oxygen depletion, a chloride moderator, catalyst ageing and a boiling-water shell; the
   flammability limit of the reactor feed is recomputed every step from the gas composition, temperature and pressure. */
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
  const pos = (S, id) => S.vlv[id].pos / 100;
  const vf = id => PL.vf(id);
  const nrun = (S, ...ids) => ids.filter(i => S.pmp[i] && S.pmp[i].run).length;
  const reg = (S, u) => u.m.forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));
  const R = 8.314;

  // ---------- design point (the plant is calibrated to settle here) ----------
  const D = {
    FC: 44500,            // cycle gas through the reactor, kmol/h
    P: 21.0,              // loop pressure at the reactor inlet, bar a
    V: 2500, TL: 393,     // effective loop volume m³ and mean loop temperature K (sets the inventory, ~1600 kmol)
    y: { E: 0.30, O: 0.08, C: 0.025, A: 0.041, N: 0.0303, H: 0.0052 }, // methane (M) is the balance
    r1: 1021.6, r2: 180.4, // EO formation and ethylene combustion, kmol/h
    T: 248, Tin: 200, Pd: 30, // catalyst average °C, gas inlet °C, steam drum barg
    E1: 65000, E2: 105000, // activation energies, kJ/kmol
    slip: 16900,          // cycle gas through the CO2 absorber, kmol/h
    purge: 64.8,          // purge, kmol/h
    age: 14,              // catalyst age at the design point, months
  };
  const MW = { E: 28.05, O: 32.0, M: 16.04, C: 44.01, A: 39.95, N: 28.01, H: 30.07, W: 18.02, EO: 44.05 };
  const CPG = { E: 58, O: 31, M: 46, C: 45, A: 20.8, N: 29.6, H: 78 };        // gas heat capacity near 220 °C, kJ/kmol·K
  const CPF = { E: 75, M: 58, H: 100, C: 50, A: 20.8, N: 31.5 };              // mean heat capacity up to flame temperature
  const KEYS = ['E', 'O', 'M', 'C', 'A', 'N', 'H'];
  const FEED = { // make-up compositions (mole fraction)
    E: { E: 0.99980, H: 0.00015, M: 0.00005 },      // polymer-grade ethylene
    O: { O: 0.996, A: 0.0025, N: 0.0015 },         // pipeline oxygen from the air separation unit
    M: { M: 0.986, H: 0.004, N: 0.010 },           // methane ballast (pipeline natural gas)
  };
  const mixMW = y => KEYS.reduce((a, k) => a + (y[k] || 0) * MW[k], 0);
  const mixCp = y => KEYS.reduce((a, k) => a + (y[k] || 0) * CPG[k], 0);
  // Flammable oxygen limit of the reactor feed (mole fraction). On the fuel-rich side every mole of O2 that burns releases
  // about 441 kJ; the mixture can only carry a flame if that heat lifts it above a limiting flame temperature. Ethylene
  // widens the flammable range (lower limiting temperature), methane, CO2 and ethylene add heat capacity, argon has very
  // little, and higher pressure and inlet temperature both lower the limit.
  function flamLim(y, TinC, Pbara) {
    const yo = clamp(y.O || 0, 0, 0.5), rest = 1 - yo;
    let cp = 0; for (const k of ['E', 'M', 'H', 'C', 'A', 'N']) cp += (y[k] || 0) * CPF[k]; cp /= Math.max(rest, 1e-6);
    const Tlim = 1173 - 900 * ((y.E || 0) - 0.30) - 45 * Math.log(Math.max(Pbara, 1) / 21);
    const dT = Math.max(50, Tlim - (TinC + 273.15));
    return dT * cp / (441000 + dT * (cp - 34));
  }
  const CHEM = { D, MW, KEYS, FEED, flamLim, mixMW, mixCp };
  window.CHEM = CHEM;

  // reactor trip: oxygen is the only thing that is cut; the loop keeps circulating
  function rxTrip(S, why) {
    const u = S.u.mix; if (u.trip) return;
    u.trip = true; u.tripWhy = why; S.vlv['XV-102'].cmd = 0; const c = S.ctl['FIC-102']; c.mode = 'MAN'; c.op = 0;
    PL.raise('RX.TRIP', `EO reactor tripped: ${why}. Oxygen isolated.`, 1, { unit: 'rx', trip: true });
    PL.log('sys', `Reactor trip: ${why}. XV-102 oxygen ESD closed, FIC-102 to MAN at 0 %.`);
  }
  CHEM.rxTrip = rxTrip;

  // ================= 1. FEED AND OXYGEN MIXING =================
  const MIX = {
    id: 'mix', tab: 'Feed & mixing', name: 'Feed and oxygen mixing', short: 'MIX', hue: '#2f8fd8', pad: [-187, -65, 84, 90],
    blurb: 'Ethylene, oxygen and methane ballast join the cycle gas here. Oxygen enters through a high-velocity mixing nozzle so that no pocket of gas is ever flammable. Every second the board recomputes the flammable oxygen limit of the reactor feed from its composition, temperature and pressure. You run the plant as close to that line as you dare, and never across it.',
    kpis: ['XI-109', 'AI-105', 'XI-108', 'FI-102', 'FI-101', 'PI-120'],
    pens: ['AI-105', 'XI-108', 'XI-109', 'FI-102', 'AI-104', 'PI-120'],
    init(S, o) {
      const { T, V, P, C, F } = mk('mix');
      const y = Object.assign({}, D.y, o.y || {}); y.M = 1 - KEYS.filter(k => k !== 'M').reduce((a, k) => a + (y[k] || 0), 0);
      const n0 = D.P * 100 * D.V / (R * D.TL);
      S.u.gas = { n: Object.fromEntries(KEYS.map(k => [k, y[k] * n0])), y, P: D.P, FC: D.FC, MW: mixMW(y), Cp: mixCp(y), mass0: null };
      S.u.mix = { trip: !!o.tripped, tripWhy: '', mixq: 1, foul: o.foul ?? 0, foulRate: 0, drift: 0, asu: 0, asuT: 0, ethE: 0, flash: 0, lim: 0.093, hiO2: 0 };
      T('FI-101', { desc: 'Ethylene make-up', eu: 't/h', hi: 60, v: 34.4 });
      T('FI-102', { desc: 'Oxygen feed to the mixing nozzle', eu: 't/h', hi: 50, v: 34.0 });
      T('FI-103', { desc: 'Methane ballast make-up', eu: 't/h', hi: 2, dec: 2, v: 0.59 });
      T('PI-110', { desc: 'Oxygen supply header pressure', eu: 'barg', hi: 45, v: 32, alm: { l: 27, ll: 24 } });
      T('PI-120', { desc: 'Cycle gas pressure at the reactor inlet', eu: 'barg', hi: 30, dec: 2, v: D.P - 1.013, alm: { l: 17, h: 21.5, hh: 22.5 } });
      T('AI-104', { desc: 'Oxygen just downstream of the mixing nozzle (local maximum)', eu: '%', hi: 15, dec: 2, v: 8, alm: { h: 8.9 } });
      T('AI-105', { desc: 'Oxygen in the reactor feed', eu: '%', hi: 12, dec: 2, v: 8, alm: { h: 8.6, hh: 9.0 } });
      T('AI-106', { desc: 'Ethylene in the reactor feed', eu: '%', hi: 50, dec: 1, v: 30, alm: { l: 24, h: 36 } });
      T('AI-107', { desc: 'Methane ballast in the reactor feed', eu: '%', hi: 80, dec: 1, v: 52, alm: { l: 40 } });
      T('XI-108', { desc: 'Flammable oxygen limit of the reactor feed (computed)', eu: '%', hi: 15, dec: 2, v: 9.3 });
      T('XI-109', { desc: 'Flammability margin: O₂ limit minus O₂ in the feed', eu: '%', lo: -2, hi: 5, dec: 2, v: 1.3, alm: { l: 0.8, ll: 0.5 } });
      T('PDI-113', { desc: 'Oxygen mixing nozzle pressure drop', eu: 'bar', hi: 4, dec: 2, v: 1.2, alm: { h: 1.9 } });
      T('PDI-114', { desc: 'Oxygen filter F-102 pressure drop', eu: 'bar', hi: 1.2, dec: 2, v: 0.12, alm: { h: 0.45 } });
      V('XV-101', { desc: 'Ethylene make-up ESD valve', kind: 'xv', stroke: 10, pos: 100 });
      V('XV-102', { desc: 'Oxygen ESD valve (double block and bleed)', kind: 'xv', stroke: 2, pos: o.tripped ? 0 : 100 });
      V('FV-101', { desc: 'Ethylene make-up valve', pos: 57, char: 'lin' });
      V('FV-102', { desc: 'Oxygen flow control valve', pos: 68, char: 'lin', stroke: 8 });
      V('FV-103', { desc: 'Methane ballast valve', pos: 30 });
      C('PIC-120', { desc: 'Loop pressure (ethylene make-up)', pv: 'PI-120', out: 'FV-101', sp: +(D.P - 1.013).toFixed(2), hi: 30, kp: 3, ti: 60, op: 57 });
      C('FIC-102', { desc: 'Oxygen feed rate', pv: 'FI-102', out: 'FV-102', sp: 34.0, hi: 50, kp: 0.5, ti: 6, op: 68, mode: o.tripped ? 'MAN' : 'AUTO', from: 'AIC-105', cas: () => S.ctl['AIC-105'].op * 0.5 });
      C('AIC-105', { desc: 'Oxygen in the reactor feed (master of FIC-102 in CAS)', pv: 'AI-105', out: '', sp: 8.0, hi: 12, kp: 0.4, ti: 240, op: 68 });
      C('AIC-107', { desc: 'Methane ballast concentration', pv: 'AI-107', out: 'FV-103', sp: 51.85, hi: 80, kp: 1.5, ti: 400, op: 30 });
      if (o.tripped) { S.ctl['FIC-102'].op = 0; S.vlv['FV-102'].pos = S.vlv['FV-102'].cmd = 0; }
      F('mix-filter', { at: 'F-102', label: 'Switch oxygen filter F-102 to the clean element', dur: 240, act: S => { const u = S.u.mix, was = u.foulRate > 0 || u.foul > 0.1; u.foulRate = 0; u.foul = Math.max(0, u.foul * 0.25); return was ? 'Changed over to the clean F-102 element. The old one was packed with rust and scale flakes from the oxygen line. With the source gone, the blowdown is clearing the nozzle holes and mixing will recover over the next minutes.' : 'Filters changed over; the old element was clean.'; } });
      F('mix-walk', { at: 'MX-101', label: 'Walk the oxygen mixing station', dur: 120, act: S => { const u = S.u.mix; return `Mixing station: nozzle dP ${g('PDI-113').toFixed(2)} bar, filter dP ${g('PDI-114').toFixed(2)} bar. ${u.foul > 0.15 ? 'The traverse probe downstream of the nozzle shows uneven oxygen across the pipe: some nozzle holes are blocked.' : 'Oxygen profile downstream of the nozzle is flat.'} No hot spots on the pipe wall, area clear of oil and grease.`; } });
      F('mix-ftx', { at: 'MX-101', label: 'Calibrate oxygen flow transmitter FT-102', dur: 300, act: S => { const u = S.u.mix, was = Math.abs(u.drift) > 0.01; u.drift = 0; return was ? 'FT-102 had drifted: the impulse line was partly blocked and the meter read about 10 % low. Re-zeroed and back-flushed it. FIC-102 now sees the true oxygen flow.' : 'FT-102 checked against the ultrasonic clamp-on meter: within 0.5 %.'; } });
      reg(S, MIX);
    },
    step(S, dt) {
      const u = S.u.mix, G = S.u.gas, y = G.y;
      const Pl = G.P, Pg = Pl - 1.013;
      // oxygen supply from the air separation unit
      if (u.asuT > 0) { u.asuT -= dt; if (u.asuT <= 0) { u.asu = 0; PL.log('radio', 'Air separation: main air compressor back on line, oxygen pressure recovering.', 'ASU'); } }
      const hdr = lag(g('PI-110'), u.asu ? 21.5 : 32, u.asu ? 40 : 120, dt); st('PI-110', hdr);
      // fouling of the mixing nozzle by particles from the oxygen line
      u.foul = clamp(u.foul + u.foulRate * dt, 0, 0.85);
      const area = 1 - 0.75 * u.foul;
      if (u.trip) S.vlv['XV-102'].cmd = 0; S.vlv['XV-102'].why = u.trip ? 'the reactor is tripped, reset it on R-201' : null; PL.hold('FIC-102', u.trip ? 'the reactor is tripped and oxygen is isolated' : null, true);
      const xo = pos(S, 'XV-102');
      const FO = 50 * vf('FV-102') * xo * Math.sqrt(Math.max(0, hdr - Pg - 1.2 * (g('FI-102') / 34) ** 2 / area ** 2 + 1.2) / 12);
      u.FO = lag(u.FO ?? 34, FO, 1.5, dt);
      st('FI-102', u.FO * (1 - u.drift));
      st('PDI-113', 1.2 * (u.FO / 34) ** 2 / (area * area));
      st('PDI-114', lag(g('PDI-114'), 0.12 + 1.2 * u.foul * (u.FO / 34) ** 2, 20, dt));
      u.mixq = clamp(1 - 1.15 * u.foul, 0.05, 1);
      // ethylene make-up on loop pressure; methane ballast on concentration
      const FE = 60 * vf('FV-101') * pos(S, 'XV-101') * Math.sqrt(Math.max(0, 40 - Pg) / 20);
      st('FI-101', lag(g('FI-101'), FE, 2, dt));
      const FM = 2 * vf('FV-103') * Math.sqrt(Math.max(0, 35 - Pg) / 15);
      st('FI-103', lag(g('FI-103'), FM, 3, dt));
      // make-up molar flows for the loop balance (kmol/h)
      u.nE = g('FI-101') * 1000 / (MW.E * FEED.E.E + MW.H * FEED.E.H + MW.M * FEED.E.M);
      u.nO = u.FO * 1000 / (MW.O * FEED.O.O + MW.A * FEED.O.A + MW.N * FEED.O.N);
      u.nM = g('FI-103') * 1000 / (MW.M * FEED.M.M + MW.H * FEED.M.H + MW.N * FEED.M.N);
      u.hE = u.ethE; // extra ethane in the ethylene (cracker upset), mole fraction
      if (S.ctl['FIC-102'].mode !== 'CAS') S.ctl['AIC-105'].op = clamp(S.ctl['FIC-102'].sp / 0.5, 0, 100);
      // analysers on the reactor feed
      st('AI-105', lag(g('AI-105'), y.O * 100, 8, dt));
      st('AI-106', lag(g('AI-106'), y.E * 100, 8, dt));
      st('AI-107', lag(g('AI-107'), y.M * 100, 8, dt));
      const Tin = S.u.rx ? g('TI-204') : 200;
      u.lim = flamLim(y, Tin, Pl);
      u.feed = { y, Tin, Pl };
      st('XI-108', u.lim * 100);
      st('XI-109', g('XI-108') - g('AI-105'));
      const jet = G.FC > 1000 ? u.nO / G.FC : 0;
      const local = y.O * 100 + (1 - u.mixq) * 120 * jet;
      st('AI-104', lag(g('AI-104'), local, 4, dt));
      // interlocks
      if (!u.trip && xo > 0.5) {
        if (g('XI-109') <= 0.3) rxTrip(S, 'oxygen within 0.3 % of the flammable limit (2oo3 analysers)');
        if (g('AI-104') > g('XI-108')) { u.flash += dt; if (u.flash > 4) { PL.raise('MX-101.FLASH', 'Flashback in the oxygen mixing station: local oxygen above the flammable limit', 1, { unit: 'mix', crit: true }); rxTrip(S, 'flame detected downstream of the oxygen mixing nozzle'); } } else u.flash = Math.max(0, u.flash - dt);
      }
      // balance: a mixing point
      const FCm = G.FC * G.MW;
      const mk = (g('FI-101') + u.FO + g('FI-103')) * 1000;
      PL.bal('mix', 'in', 'Ethylene make-up FI-101', g('FI-101') * 1000, 0); PL.bal('mix', 'in', 'Oxygen FI-102 (true flow)', u.FO * 1000, 0); PL.bal('mix', 'in', 'Methane ballast FI-103', g('FI-103') * 1000, 0);
      PL.bal('mix', 'in', 'Cycle gas from K-301', Math.max(0, FCm - mk), G.FC * G.Cp * (Tin - 25) / 3600);
      PL.bal('mix', 'out', 'Mixed feed to the reactor', FCm, G.FC * G.Cp * (Tin - 25) / 3600); PL.balAcc('mix', 0, 0);
    },
    eqActions: {
      'MX-101': [
        { label: 'Reset reactor trip (open O₂ ESD)', fn: S => RX.reset(S) },
        { label: 'Emergency: cut oxygen now', fn: S => { if (S.u.mix.trip) return 'Oxygen is already isolated.'; rxTrip(S, 'manual emergency trip from the board'); return 'Oxygen ESD XV-102 closing in 2 seconds. The loop keeps circulating; the catalyst cools to the coolant temperature as the oxygen is used up.'; } },
      ],
    },
    faults: [
      { id: 'mix-foul', label: 'Rust from the oxygen line fouls the mixing nozzle', apply: S => { S.u.mix.foulRate = 1 / 4000; } },
      { id: 'mix-ftx', label: 'Oxygen flow transmitter FT-102 drifts low', apply: S => { S.u.mix.drift = 0.10; } },
      { id: 'mix-asu', label: 'Air separation unit trips: oxygen pressure collapses', apply: S => { S.u.mix.asu = 1; S.u.mix.asuT = 1200; PL.log('radio', 'Air separation: our main air compressor just tripped. Oxygen pipeline pressure is falling; we are on liquid oxygen back-up for about 20 minutes at reduced pressure.', 'ASU'); } },
      { id: 'mix-c2h6', label: 'Cracker upset: ethane-rich ethylene', apply: S => { S.u.mix.ethE = 0.015; PL.log('radio', 'Cracker: our C2 splitter is upset. Ethylene to you will carry about 1.5 % ethane for the next hours.', 'Cracker'); } },
    ],
    graph: [600, 316, 360, 212],
    g: [
      ['t', 20, 70, 'Ethylene from the cracker', 12],
      ['L', '20,46 520,46 520,196', 'g', 'FI-101'], ['xv', 64, 46, 'XV-101'], ['cv', 128, 46, 'FV-101'], ['c', 170, 60, 'PIC-120'], ['v', 330, 64, 'FI-101'],
      ['t', 20, 146, 'Oxygen from the air plant', 12],
      ['L', '20,170 410,170 410,230 470,230', 'n', 'FI-102'], ['v', 20, 186, 'PI-110'], ['drum', 150, 154, 64, 32, null, 'F-102'], ['xv', 252, 170, 'XV-102'], ['cv', 320, 170, 'FV-102'], ['c', 230, 196, 'FIC-102'],
      ['v', 20, 232, 'PDI-114'], ['v', 380, 252, 'PDI-113'],
      ['t', 20, 318, 'Methane ballast (natural gas)', 12],
      ['L', '20,350 560,350 560,262', 'f', 'FI-103'], ['cv', 120, 350, 'FV-103'], ['c', 170, 364, 'AIC-107'], ['v', 330, 364, 'FI-103'],
      ['go', 87, 470, 'cyc', 'Cycle gas from K-301'], ['L', '75,456 75,430 470,430 470,262', 'g', 'PI-120'], ['v', 330, 440, 'PI-120'],
      ['drum', 460, 196, 150, 66, null, 'MX-101'], ['t', 458, 186, 'Oxygen mixing station', 11],
      ['L', '610,230 960,230 960,256', 'g', 'PI-120'], ['go', 935, 270, 'rx', 'To EO reactor'],
      ['c', 632, 36, 'AIC-105'], ['v', 632, 100, 'AI-104'], ['v', 632, 150, 'AI-105'],
      ['v', 792, 36, 'XI-108'], ['v', 792, 82, 'XI-109'], ['v', 792, 128, 'AI-106'], ['v', 792, 174, 'AI-107'],
      ['t', 610, 322, 'Live flammability diagram (reactor feed)', 12], ['fig', 610, 332, 'flam'],
    ],
    m: [
      { id: 'MX-101', t: 'drum', x: -180, z: -52, r: 1.8, len: 16, label: 'Oxygen mixing station MX-101', tags: ['AI-105', 'AI-104', 'XI-108', 'XI-109', 'PDI-113'], sel: { k: 'ctl', id: 'FIC-102' } },
      { id: 'F-102', t: 'col', x: -212, z: -88, r: 1.5, h: 7, label: 'Oxygen filters F-102A/B', tags: ['PDI-114', 'PI-110'] },
      { id: 'MSK-103', t: 'bld', x: -160, z: -92, w: 12, d: 8, h: 5, col: 0xd6dde4, label: 'Ethylene and methane metering skid', tags: ['FI-101', 'FI-103', 'PI-120'], sel: { k: 'ctl', id: 'PIC-120' } },
    ],
  };

  // ================= 2. EO REACTOR AND STEAM DRUM =================
  // the two reactions at a catalyst temperature: r1 makes EO, r2 burns ethylene, kmol/h. dlog: how strongly the rate follows the kinetics (1 = not limited by oxygen)
  function rates(u, G, T) {
    const y = G.y, P = G.P, FC = G.FC, TK = T + 273.15, pE = y.E * P, pO = y.O * P, pC = y.C * P;
    if (!(FC > 2000 && y.O > 1e-4)) return { r1: 0, r2: 0, dlog: 1 };
    const f1 = Math.exp(-0.45 * u.Z * u.Z), f2 = Math.exp(-1.2 * u.Z) * (1 + 0.008 * (u.age - D.age));
    const r1k = u.A1 * Math.exp(-D.E1 / (R * TK)) * pE ** 0.6 * pO ** 0.5 * f1 * u.act / (1 + 1.2 * pC);
    const r2k = u.A2 * Math.exp(-D.E2 / (R * TK)) * pE ** 0.4 * pO ** 0.8 * f2 * u.act / (1 + 0.6 * pC);
    const Dk = 0.5 * r1k + 3 * r2k, Ain = FC * y.O, Xo = 1 - Math.exp(-Dk / Ain), s = Dk > 0 ? Xo * Ain / Dk : 0;
    let r1 = r1k * s, r2 = r2k * s;
    const eMax = 0.9 * FC * y.E; if (r1 + r2 > eMax) { const k = eMax / (r1 + r2); r1 *= k; r2 *= k; }
    return { r1, r2, dlog: (Dk / Ain) * Math.exp(-Dk / Ain) / Math.max(Xo, 1e-6) };
  }
  const wetTubes = L => L > 18 ? 1 : 0.3 + 0.7 * Math.max(0, L) / 18; // the tubes start to dry out when the steam drum is empty
  // the heat balance of the reactor at a catalyst temperature, in MW: what the reactions make, what boiling water and gas carry away (for the drawing)
  PL.EO = { heat(S, T) { const u = S.u.rx, G = S.u.gas, k = rates(u, G, T); return [(k.r1 * 105 + k.r2 * 1323 + u.r3 * 1306) / 3600, (u.UA * wetTubes(g('LI-206')) * (T - g('TI-209')) + G.FC / 3600 * G.Cp * (T - 3 - g('TI-204'))) / 1000, k]; } };

  const RX = {
    id: 'rx', tab: 'EO reactor', name: 'EO reactor and steam drum', short: 'RX', hue: '#d9622b', pad: [-88, -65, 96, 90],
    blurb: 'Twelve thousand tubes packed with silver catalyst turn ethylene and oxygen into ethylene oxide at about 250 °C. Some ethylene always burns to CO₂ and water, releasing twelve times as much heat. Boiling water on the shell side carries the heat away as 30-bar steam. Hotter means faster but less selective; too hot and the reaction runs away. A few ppm of ethyl chloride moderator keeps it selective.',
    kpis: ['XI-211', 'FI-213', 'TI-202', 'TI-201', 'PI-205', 'XI-217'],
    pens: ['TI-201', 'TI-202', 'XI-211', 'FI-213', 'PI-205', 'LI-206'],
    reset(S) {
      const u = S.u.mix; if (!u.trip) return 'The reactor is not tripped.';
      if (S.u.cyc && (!S.pmp['K-301'].run || g('FI-301') < 800)) return 'Reset permissive: the recycle compressor must be running with cycle gas above 800 t/h.';
      if (g('TI-202') > 270) return `Reset permissive: hot spot still ${g('TI-202').toFixed(0)} °C. Wait until it is below 270 °C.`;
      if (g('LI-206') < 25) return 'Reset permissive: steam drum level must be above 25 %.';
      if (S.ctl['FIC-102'].op > 1 || S.ctl['FIC-102'].mode !== 'MAN') return 'Put FIC-102 in MAN at 0 % before resetting, so the oxygen does not slam in.';
      if (g('XI-109') < 1.0) return 'Reset permissive: flammability margin must be above 1.0 %.';
      u.trip = false; S.vlv['XV-102'].cmd = 100; PL.clearAlm('RX.TRIP'); PL.ack('RX.TRIP'); PL.clearAlm('MX-101.FLASH'); PL.ack('MX-101.FLASH');
      return 'Trip reset, oxygen ESD opening. Ramp FIC-102 up slowly in MAN (about 2 t/h a minute), then put it in AUTO. Watch the hot spot and the flammability margin.';
    },
    init(S, o) {
      const { T, V, P, C, F } = mk('rx');
      const age = o.age ?? D.age;
      S.u.rx = { T: D.T, Z: o.Z ?? 1, ecl: o.ecl ?? 2.0, age, act: Math.exp(-0.015 * (age - D.age)), modOK: true, r1: D.r1, r2: D.r2, r3: 0.4, Fs: 113.5, Qc: 70000, Qg: 96000, run: 0, mods: o.mods };
      // calibrate the kinetics so that the design point is a steady state
      const TK = D.T + 273.15, pE = D.y.E * D.P, pO = D.y.O * D.P, pC = D.y.C * D.P;
      const Dact = 0.5 * D.r1 + 3 * D.r2, Ain = D.FC * D.y.O, Xo = Dact / Ain, Dkin = -Math.log(1 - Xo) * Ain, s0 = Dact / Dkin;
      const f1 = Math.exp(-0.45), f2 = Math.exp(-1.2);
      S.u.rx.A1 = D.r1 / s0 / (Math.exp(-D.E1 / (R * TK)) * pE ** 0.6 * pO ** 0.5 * f1 / (1 + 1.2 * pC));
      S.u.rx.A2 = D.r2 / s0 / (Math.exp(-D.E2 / (R * TK)) * pE ** 0.4 * pO ** 0.8 * f2 / (1 + 0.6 * pC));
      const yb = Object.assign({}, D.y); yb.M = 1 - Object.values(D.y).reduce((a, v) => a + v, 0);
      const FCp = D.FC / 3600 * mixCp(yb), Tc0 = X.tsat(D.Pd + 1.013);
      const Qg0 = (D.r1 * 105 + D.r2 * 1323 + 0.4 * 1306) * 1000 / 3600;
      S.u.rx.UA = (Qg0 - FCp * (D.T - 3 - D.Tin)) / (D.T - Tc0);
      S.u.rx.Ccat = 250000; // catalyst + tubes, kJ/K
      T('TI-201', { desc: 'Catalyst bed average temperature', eu: '°C', lo: 150, hi: 350, v: D.T, alm: { h: 262 } });
      T('TI-202', { desc: 'Catalyst hot spot temperature', eu: '°C', lo: 150, hi: 350, v: 263, alm: { h: 275, hh: 285 } });
      T('TI-203', { desc: 'Reactor outlet gas temperature', eu: '°C', lo: 100, hi: 350, v: 245 });
      T('TI-204', { desc: 'Reactor inlet gas temperature (after feed/effluent exchanger)', eu: '°C', lo: 100, hi: 300, v: D.Tin });
      T('PI-205', { desc: 'Steam drum pressure (sets the coolant temperature)', eu: 'barg', hi: 45, dec: 2, v: D.Pd, alm: { h: 36, hh: 38 } });
      T('LI-206', { desc: 'Steam drum level', eu: '%', v: 50, alm: { h: 75, l: 30, ll: 15 } });
      T('FI-207', { desc: 'Boiler feed water to the steam drum', eu: 't/h', hi: 250, dec: 0, v: 115.5 });
      T('FI-208', { desc: 'Steam raised by the reactor', eu: 't/h', hi: 250, dec: 0, v: 113.5 });
      T('TI-209', { desc: 'Shell-side coolant temperature (boiling water)', eu: '°C', lo: 150, hi: 300, v: Tc0 });
      T('AI-210', { desc: 'Oxygen at the reactor outlet', eu: '%', hi: 12, dec: 2, v: 5.6 });
      T('XI-211', { desc: 'Selectivity: ethylene to EO', eu: '%', lo: 60, hi: 95, dec: 2, v: 85, alm: { l: 82 } });
      T('XI-212', { desc: 'Ethylene conversion per pass', eu: '%', hi: 20, dec: 2, v: 9 });
      T('FI-213', { desc: 'EO produced in the reactor', eu: 't/h', hi: 70, dec: 1, v: 45 });
      T('XI-214', { desc: 'Catalyst activity (fresh = 100)', eu: '%', dec: 1, v: 100 * Math.exp(-0.015 * age) });
      T('AI-215', { desc: 'Ethyl chloride moderator in the cycle gas', eu: 'ppmv', hi: 6, dec: 2, v: o.ecl ?? 2.0 });
      T('XI-216', { desc: 'Moderator effectiveness Z (chloride on the silver; 1.0 = design)', eu: '', hi: 2.5, dec: 2, v: o.Z ?? 1 });
      T('XI-217', { desc: 'Thermal stability margin (heat removal slope ÷ heat generation slope)', eu: '', hi: 4, dec: 2, v: 1.9, alm: { l: 1.35, ll: 1.15 } });
      T('AI-218', { desc: 'EO at the reactor outlet', eu: '%', hi: 5, dec: 2, v: 2.3 });
      T('XI-219', { desc: 'Ethylene used per tonne of EO', eu: 't/t', lo: 0.6, hi: 1.2, dec: 3, v: 0.764 });
      V('PV-205', { desc: 'Steam drum pressure valve (steam to the MP header)', pos: 65, stroke: 10 });
      V('LV-206', { desc: 'Boiler feed water valve', pos: 58 });
      V('FV-215', { desc: 'Ethyl chloride dosing valve', pos: 50 });
      V('HV-219', { desc: 'Steam drum atmospheric vent (emergency)', kind: 'xv', stroke: 15, pos: 0 });
      P('P-207A', { desc: 'Boiler feed water pump A', rated: 160, run: true, partner: 'P-207B' });
      P('P-207B', { desc: 'Boiler feed water pump B', rated: 160, partner: 'P-207A', auto: o.bfwAuto ?? true });
      P('P-215', { desc: 'Ethyl chloride dosing pump', rated: 4, run: true });
      C('PIC-205', { desc: 'Steam drum pressure (coolant temperature)', pv: 'PI-205', out: 'PV-205', sp: D.Pd, hi: 45, kp: 3, ti: 200, dir: -1, op: 65, from: 'TIC-201', cas: () => 15 + S.ctl['TIC-201'].op * 0.3 });
      C('TIC-201', { desc: 'Catalyst temperature (master of PIC-205 in CAS)', pv: 'TI-201', out: '', sp: D.T, lo: 150, hi: 350, kp: 1.2, ti: 300, op: 50, mode: 'MAN' });
      C('LIC-206', { desc: 'Steam drum level', pv: 'LI-206', out: 'LV-206', sp: 50, kp: 2.5, ti: 120, op: 58 });
      C('AIC-215', { desc: 'Ethyl chloride moderator', pv: 'AI-215', out: 'FV-215', sp: o.ecl ?? 2.0, hi: 6, kp: 0.8, ti: 150, op: 50 * (o.ecl ?? 2.0) / 2 });
      S.vlv['FV-215'].pos = S.vlv['FV-215'].cmd = S.ctl['AIC-215'].op;
      F('rx-bfw', { at: 'P-207', label: 'Check boiler feed water pumps P-207A/B', dur: 90, act: S => { const p = S.pmp['P-207A']; if (p.fault) { p.fault = false; return 'P-207A tripped on motor overload: the thrust bearing is hot. Electricians found a failed contactor and replaced it; the pump can be reset and restarted. Leave B running for now.'; } return 'Both BFW pumps sound normal, balance line pressure OK.'; } });
      F('rx-mod', { at: 'R-201', label: 'Repair the ethyl chloride dosing pump P-215', dur: 420, act: S => { const p = S.pmp['P-215']; if (p.fault) { p.fault = false; p.trip = false; p.run = true; PL.clearAlm('P-215.TRIP'); return 'P-215 diaphragm had ruptured. Fitted the spare head and primed it: dosing again. AIC-215 will bring the ppm back; the catalyst takes half an hour to re-chloride.'; } return 'Dosing pump stroking normally, ethyl chloride cylinder 60 % full.'; } });
      F('rx-pv', { at: 'D-206', label: 'Free steam valve PV-205 (positioner)', dur: 300, act: S => { const v = S.vlv['PV-205']; if (v.stuck || v.force != null) { v.stuck = false; v.force = null; return 'PV-205 positioner had lost its feedback arm: the valve drove almost shut. Refitted the arm and stroked it: control is back with PIC-205.'; } return 'PV-205 strokes cleanly; positioner and air supply fine.'; } });
      reg(S, RX);
    },
    step(S, dt) {
      const u = S.u.rx, G = S.u.gas, y = G.y, M = S.u.mix;
      const P = G.P, FC = G.FC;
      // coolant: boiling water at drum pressure; tubes start to dry out when the drum level is lost
      const Pd = g('PI-205'), Tc = X.tsat(Pd + 1.013); st('TI-209', Tc);
      const L = g('LI-206'), wet = wetTubes(L);
      const UA = u.UA * wet;
      // moderator: ethyl chloride in the gas, then chloride on the silver (Z). Ethane strips chloride off the surface
      const dose = S.pmp['P-215'].run ? 4.0 * vf('FV-215') : 0;
      u.ecl = lag(u.ecl, dose, 300, dt); st('AI-215', u.ecl);
      u.Z = lag(u.Z, u.ecl / (1 + 2 * (y.H * 100)) / (2.0 / (1 + 2 * 0.52)), 1500, dt); st('XI-216', u.Z);
      // kinetics (Arrhenius, power law, CO2 inhibition, chloride moderation) with oxygen depletion along the tubes
      const TK = u.T + 273.15, run = FC > 2000 && y.O > 1e-4, k = rates(u, G, u.T), { r1, r2 } = k; u.dlog = k.dlog;
      const slip = S.u.eor ? S.u.eor.slip : 0.8, r3 = run ? 0.5 * slip : 0; // returning EO partly burns
      u.r1 = r1; u.r2 = r2; u.r3 = r3;
      u.O2c = 0.5 * r1 + 3 * r2 + 2.5 * r3; u.Ec = r1 + r2;
      // energy: catalyst heat balance (heat of reaction vs boiling water vs gas sensible heat)
      const Qgen = (r1 * 105 + r2 * 1323 + r3 * 1306) * 1000 / 3600; // kW
      const FCp = FC / 3600 * G.Cp;
      const Tin = lag(g('TI-204'), 200 + 0.3 * (g('TI-203') - 245) - (FC < 2000 ? 60 : 0), 60, dt); st('TI-204', Tin);
      const Qc = UA * (u.T - Tc), Qgas = FCp * (u.T - 3 - Tin);
      u.T = clamp(u.T + (Qgen - Qc - Qgas) / u.Ccat * dt, 20, 600);
      u.Qc = Qc; u.Qg = Qgen;
      st('TI-201', u.T); st('TI-202', Tc + 2.2 * (u.T - Tc)); st('TI-203', lag(g('TI-203'), u.T - 3, 20, dt));
      // Semenov-type stability: slope of heat removal over slope of heat generation
      const Ew = Qgen > 1 ? ((r1 * 105 * D.E1 + r2 * 1323 * D.E2) / (r1 * 105 + r2 * 1323)) : D.E2;
      const dQg = Qgen * Ew / (R * TK * TK) * u.dlog;
      st('XI-217', lag(g('XI-217'), clamp((UA + FCp) / Math.max(dQg, 1), 0, 4), 10, dt));
      // KPIs
      st('FI-213', lag(g('FI-213'), r1 * MW.EO / 1000, 10, dt));
      const sel = r1 + r2 > 1 ? 100 * r1 / (r1 + r2) : g('XI-211');
      st('XI-211', lag(g('XI-211'), sel, 20, dt));
      st('XI-212', FC > 100 ? 100 * (r1 + r2) / (FC * y.E) : 0);
      st('AI-218', FC > 100 ? 100 * r1 / FC : 0); st('AI-210', FC > 100 ? 100 * Math.max(0, FC * y.O - u.O2c) / FC : 0);
      st('XI-219', g('FI-213') > 1 ? g('FI-101') / g('FI-213') : g('XI-219'));
      // steam drum
      const hbfw = X.hl(130), hfg = X.hfg(Tc), hs = X.hl(Tc) + hfg;
      const gen = Math.max(0, Qc) / (hs - hbfw) * 3.6; // t/h
      const Ph = S.u.utl ? g('PI-701') : 12;
      const Fs = 41 * vf('PV-205') * Math.sqrt(Math.max(0, Pd - Ph));
      const vent = 60 * pos(S, 'HV-219') * Math.sqrt(Math.max(0, Pd) / 30);
      u.Fs = Fs; u.vent = vent;
      let Pn = Pd + (gen - Fs - vent) / 2000 * dt;
      if (Pn > 40) { PL.raise('D-206.PSV', 'Steam drum safety valves lifting', 1, { live: true, unit: 'rx', crit: true }); Pn = 40; }
      st('PI-205', clamp(Pn, 0, 45));
      st('FI-208', lag(g('FI-208'), gen, 5, dt));
      const nb = nrun(S, 'P-207A', 'P-207B');
      const bfw = nb ? 200 * vf('LV-206') * (nb === 2 ? 1.05 : 1) : 0;
      st('FI-207', lag(g('FI-207'), bfw, 3, dt));
      S.pmp['P-207A'].load = S.pmp['P-207B'].load = nb ? bfw / (nb * 130) : 0;
      st('LI-206', clamp(L + (g('FI-207') - gen - 2) / 3600 / 0.8 * dt, 0, 100));
      if (S.ctl['PIC-205'].mode !== 'CAS') S.ctl['TIC-201'].op = clamp((S.ctl['PIC-205'].sp - 15) / 0.3, 0, 100);
      // trips
      if (!M.trip) {
        if (g('TI-202') >= 290) rxTrip(S, 'catalyst hot spot high-high (runaway protection)');
        else if (g('LI-206') <= 12) rxTrip(S, 'steam drum level low-low (loss of cooling)');
        else if (S.u.cyc && g('FI-301') < 700) rxTrip(S, 'cycle gas flow low-low');
      }
      // balance
      const Fm = FC * G.MW, hin = FC * G.Cp * (Tin - 25) / 3600, hout = FC * G.Cp * (u.T - 3 - 25) / 3600;
      PL.bal('rx', 'in', 'Mixed feed', Fm, hin); PL.bal('rx', 'in', 'Boiler feed water FI-207', g('FI-207') * 1000, g('FI-207') * 1000 * hbfw / 3600); PL.bal('rx', 'in', 'Heat of reaction', 0, Qgen);
      PL.bal('rx', 'out', 'Reactor effluent', Fm, hout); PL.bal('rx', 'out', 'Steam to header FI-208', gen * 1000, gen * 1000 * hs / 3600); PL.bal('rx', 'out', 'Blowdown', 2000, 2000 * X.hl(Tc) / 3600);
      PL.balAcc('rx', (g('FI-207') - gen - 2) * 1000, (Qgen - Qc - Qgas) + ((g('FI-207') - gen) * hbfw - 2 * X.hl(Tc)) * 1000 / 3600);
    },
    eqActions: {
      'R-201': [
        { label: 'Reset reactor trip', fn: S => RX.reset(S) },
        { label: 'Emergency: cut oxygen now', fn: S => { if (S.u.mix.trip) return 'Oxygen is already isolated.'; rxTrip(S, 'manual emergency trip from the board'); return 'Oxygen ESD closing. Keep the cycle gas and the steam drum going: they are what cools the catalyst now.'; } },
      ],
      'D-206': [
        { label: 'Open / close drum vent HV-219', fn: S => { const v = S.vlv['HV-219']; v.cmd = v.cmd > 50 ? 0 : 100; PL.log('op', `HV-219 ${v.cmd ? 'open' : 'close'} command`); return v.cmd ? 'Drum vent HV-219 opening: steam to atmosphere, drum pressure and coolant temperature will fall. Watch the level: the drum will swell, then fall.' : 'Drum vent closing.'; } },
      ],
    },
    faults: [
      { id: 'rx-pv', label: 'Steam drum pressure valve PV-205 drives shut', apply: S => { const v = S.vlv['PV-205']; v.force = 35; } },
      { id: 'rx-bfw', label: 'BFW pump A trips and B fails to auto-start', apply: S => { S.pmp['P-207A'].fault = true; S.pmp['P-207B'].auto = false; PL.tripPump('P-207A', 'motor overload'); } },
      { id: 'rx-mod', label: 'Ethyl chloride dosing pump fails', apply: S => { S.pmp['P-215'].fault = true; PL.tripPump('P-215', 'diaphragm rupture detected'); } },
    ],
    g: [
      ['go', 75, 40, 'mix', 'From mixing'], ['L', '75,54 75,90 280,90', 'g', 'FI-213'], ['v', 20, 100, 'TI-204'],
      ['L', '355,90 355,76', 'g'], ['col', 280, 76, 150, 380, 'R-201'], ['t', 282, 68, 'Multitubular EO reactor', 12],
      ['L', '355,456 355,500 600,500 600,530 960,530 960,510', 'g', 'FI-213'], ['go', 935, 496, 'eor', 'To EO absorber'], ['v', 440, 510, 'TI-203'],
      ['v', 140, 210, 'TI-201'], ['v', 140, 256, 'TI-202'], ['c', 120, 304, 'TIC-201'], ['v', 140, 402, 'TI-209'],
      ['drum', 560, 70, 180, 60, 'LI-206', 'D-206'], ['t', 560, 62, 'Steam drum', 12],
      ['L', '600,130 600,200 430,200', 'w'], ['L', '430,380 676,380 676,130', 's'], ['t', 450, 196, 'Water down', 11], ['t', 450, 376, 'Steam / water up', 11],
      ['L', '740,90 960,90 960,250', 's', 'FI-208'], ['cv', 840, 90, 'PV-205'], ['ar', 960, 254, 'd'], ['t', 900, 290, 'To MP steam header', 11], ['c', 800, 110, 'PIC-205'],
      ['L', '700,70 700,30 780,30', 's'], ['xv', 740, 30, 'HV-219'], ['ar', 782, 30, 'r'], ['t', 790, 34, 'Vent', 11],
      ['L', '990,350 650,350 650,130', 'w', 'FI-207'], ['L', '848,350 848,420 865,420', 'w', 'P-207B'], ['L', '895,420 912,420 912,350', 'w', 'P-207B'], ['cv', 760, 350, 'LV-206'], ['c', 690, 380, 'LIC-206'], ['pump', 880, 350, 'P-207A'], ['pump', 880, 420, 'P-207B'], ['t', 918, 338, 'Boiler feed water', 11],
      ['v', 820, 236, 'PI-205'], ['v', 688, 236, 'FI-208'], ['v', 644, 282, 'FI-207'], ['v', 576, 192, 'LI-206'],
      ['L', '14,400 170,400 170,440 280,440', 'a', 'AI-215'], ['cv', 124, 400, 'FV-215'], ['pump', 50, 400, 'P-215'], ['c', 20, 470, 'AIC-215'], ['t', 20, 378, 'Ethyl chloride', 11],
      ['v', 456, 140, 'XI-211'], ['v', 456, 236, 'FI-213'], ['v', 456, 282, 'XI-217'], ['v', 456, 420, 'XI-216'], ['v', 170, 510, 'AI-215'], ['v', 20, 146, 'XI-214'],
    ],
    m: [
      { id: 'R-201', t: 'col', x: -100, z: -72, r: 4.4, h: 15, label: 'Multitubular EO reactor R-201', st: S => S.u.mix.trip ? `TRIPPED: ${S.u.mix.tripWhy || 'oxygen isolated'}` : '', tags: ['TI-201', 'TI-202', 'XI-211', 'FI-213', 'XI-217'], sel: { k: 'ctl', id: 'PIC-205' } },
      { id: 'D-206', t: 'drum', x: -66, z: -96, r: 2.2, len: 15, lvl: 'LI-206', label: 'Steam drum D-206', tags: ['PI-205', 'LI-206', 'FI-208', 'FI-207'], sel: { k: 'ctl', id: 'LIC-206' } },
      { id: 'P-207', t: 'pump', x: -58, z: -48, p: 'P-207A', p2: 'P-207B', label: 'Boiler feed water pumps P-207A/B', tags: ['FI-207'] },
      { id: 'E-202', t: 'drum', x: -122, z: -40, r: 1.8, len: 12, label: 'Feed/effluent exchanger E-202', tags: ['TI-204', 'TI-203'] },
    ],
  };

  // header steam availability for steam users (1 at 12 barg)
  const hdrF = S => S.u.utl ? Math.sqrt(clamp((g('PI-701') - 3) / 9, 0, 1.3)) : 1;
  CHEM.hdrF = hdrF;

  // ================= 3. CYCLE GAS LOOP: RECYCLE COMPRESSOR, CO2 REMOVAL, PURGE =================
  const CYC = {
    id: 'cyc', main: [450, 180, 200, 300], tab: 'Cycle gas', name: 'Cycle gas loop and CO₂ removal', short: 'CYC', hue: '#3aa17e', pad: [115, -65, 96, 90],
    blurb: 'Only one ethylene molecule in eleven reacts per pass, so the gas goes round and round. The recycle compressor drives a thousand tonnes an hour through the loop. A hot potassium carbonate wash takes out the CO₂ the reactor makes, and a small purge bleeds off the argon and nitrogen that come in with the oxygen. Too little purge and argon builds up and squeezes the flammable limit.',
    kpis: ['AI-308', 'FI-301', 'AI-306', 'FI-316', 'XI-302', 'FI-305'],
    pens: ['FI-301', 'AI-308', 'AI-306', 'AI-314', 'FI-316', 'XI-302'],
    init(S, o) {
      const { T, V, P, C, F } = mk('cyc');
      const Gb = D.slip, yC = D.y.C, rem = 2 * D.r2 + 2 * 0.4 - D.purge * yC, eta0 = rem / (Gb * yC);
      S.u.cyc = { spd: 0.95, psi: 0.25, foam: 0, foamOn: false, NTU0: -Math.log(1 - eta0), rem, psv: 0, mass0: null, accF: 0, Ftot: D.FC };
      T('FI-301', { desc: 'Cycle gas flow to the reactor', eu: 't/h', hi: 1400, dec: 0, v: 1025, alm: { l: 820 } });
      T('SI-301', { desc: 'Recycle compressor K-301 speed', eu: '%', hi: 110, v: 95, alm: { l: 80 } });
      T('XI-302', { desc: 'K-301 surge margin', eu: '%', lo: -20, hi: 80, v: 25, alm: { l: 10, ll: 5 } });
      T('PDI-303', { desc: 'K-301 pressure rise (loop pressure drop)', eu: 'bar', hi: 5, dec: 2, v: 2.6 });
      T('JI-304', { desc: 'K-301 shaft power', eu: 'MW', hi: 10, dec: 2, v: 4.8 });
      T('FI-305', { desc: 'Purge to boiler fuel', eu: 't/h', hi: 5, dec: 2, v: 1.49 });
      T('AI-306', { desc: 'Argon in the cycle gas', eu: '%', hi: 20, dec: 2, v: 4.1, alm: { h: 6.5, hh: 8 } });
      T('AI-307', { desc: 'Ethane in the cycle gas', eu: '%', hi: 3, dec: 2, v: 0.52, alm: { h: 0.9 } });
      T('AI-308', { desc: 'CO₂ in the reactor feed', eu: '%', hi: 8, dec: 2, v: 2.5, alm: { h: 3.5, hh: 4.5 } });
      T('FI-310', { desc: 'Cycle gas through the CO₂ absorber', eu: 't/h', hi: 800, dec: 0, v: 389 });
      T('FI-312', { desc: 'Lean carbonate circulation', eu: 'm³/h', hi: 1800, dec: 0, v: 1100, alm: { l: 750 } });
      T('FI-313', { desc: 'Steam to the carbonate regenerator', eu: 't/h', hi: 45, dec: 1, v: 20 });
      T('AI-314', { desc: 'CO₂ leaving the carbonate absorber', eu: '%', hi: 5, dec: 2, v: 0.37 });
      T('FI-316', { desc: 'CO₂ removed', eu: 't/h', hi: 40, dec: 1, v: 15.8 });
      T('LI-317', { desc: 'Carbonate absorber bottoms level', eu: '%', v: 50, alm: { h: 80, l: 20, ll: 8 } });
      T('PDI-318', { desc: 'Carbonate absorber pressure drop', eu: 'bar', hi: 2, dec: 2, v: 0.32, alm: { h: 0.6 } });
      T('XI-319', { desc: 'Lean carbonate loading (bicarbonate fraction)', eu: '', hi: 1, dec: 3, v: 0.25, alm: { h: 0.36 } });
      V('SV-301', { desc: 'K-301 steam turbine governor', pos: 90.5, stroke: 10 });
      V('FV-302', { desc: 'K-301 anti-surge recycle valve', pos: 0, stroke: 2 });
      V('FV-305', { desc: 'Purge valve', pos: 50 });
      V('FV-310', { desc: 'CO₂ absorber gas valve', pos: 48.6 });
      V('FV-312', { desc: 'Lean carbonate valve', pos: 68.75 });
      V('FV-313', { desc: 'Regenerator steam valve', pos: 50 });
      V('LV-317', { desc: 'Rich carbonate level valve', pos: 61 });
      P('K-301', { drv: 'Steam turbine', desc: 'Recycle compressor (steam turbine drive)', rated: 600, run: true, kind: 'comp' });
      P('P-312A', { desc: 'Lean carbonate pump A', rated: 220, run: true, partner: 'P-312B' });
      P('P-312B', { desc: 'Lean carbonate pump B', rated: 220, partner: 'P-312A', auto: o.p312Auto ?? true });
      C('FIC-301', { desc: 'Cycle gas flow (K-301 speed)', pv: 'FI-301', out: 'SV-301', sp: 1025, hi: 1400, kp: 0.3, ti: 8, op: 90.5 });
      C('UIC-302', { desc: 'K-301 anti-surge (surge margin)', pv: 'XI-302', out: 'FV-302', sp: 12, lo: -20, hi: 80, kp: 2, ti: 6, op: 0 });
      C('FIC-305', { desc: 'Purge flow', pv: 'FI-305', out: 'FV-305', sp: 1.49, hi: 5, kp: 0.6, ti: 10, op: 50 });
      C('FIC-310', { desc: 'Gas through the CO₂ absorber', pv: 'FI-310', out: 'FV-310', sp: 389, hi: 800, kp: 0.4, ti: 8, op: 48.6 });
      C('FIC-312', { desc: 'Lean carbonate circulation', pv: 'FI-312', out: 'FV-312', sp: 1100, hi: 1800, kp: 0.4, ti: 8, op: 68.75 });
      C('FIC-313', { desc: 'Regenerator steam', pv: 'FI-313', out: 'FV-313', sp: 20, hi: 45, kp: 0.5, ti: 10, op: 50 });
      C('LIC-317', { desc: 'Carbonate absorber level', pv: 'LI-317', out: 'LV-317', sp: 50, kp: 2, ti: 90, dir: -1, op: 61 });
      S.pmp['K-301'].permit = () => !S.u.mix.trip ? 'Start permissive: oxygen must be isolated (reactor tripped) before the recycle compressor is started.' : g('PI-120') < 12 ? 'Start permissive: loop pressure must be above 12 barg.' : null;
      F('cyc-k301', { at: 'K-301', label: 'Inspect recycle compressor K-301', dur: 240, act: S => { const p = S.pmp['K-301']; if (p.fault) { p.fault = false; return 'K-301 turbine tripped on overspeed: the governor oil relay had sticky spool from varnish. Flushed and stroked the relay, overspeed bolt reset. You can reset the trip and restart K-301.'; } return `K-301 running smoothly at ${g('SI-301').toFixed(0)} % speed, seal gas and lube oil normal.`; } });
      F('cyc-foam', { at: 'C-310', label: 'Inject antifoam into the carbonate system', dur: 150, act: S => { S.u.cyc.foamOn = false; return 'Injected silicone antifoam at the lean carbonate pump suction. The absorber sight glass is clearing. Lab will check the carbonate for degraded EO and oil.'; } });
      F('cyc-purge', { at: 'K-301', label: 'Free the purge valve FV-305', dur: 240, act: S => { const v = S.vlv['FV-305']; if (v.stuck) { v.stuck = false; return 'FV-305 was frozen on its seat by polymer from EO slip. Freed the stem and stroked it. Purge is under control again.'; } return 'FV-305 strokes freely.'; } });
      F('cyc-sample', { at: 'C-310', label: 'Take a cycle gas sample for the lab GC', dur: 300, act: S => { const y = S.u.gas.y; return `Lab GC on cycle gas: C₂H₄ ${(y.E * 100).toFixed(1)} %, O₂ ${(y.O * 100).toFixed(2)} %, CH₄ ${(y.M * 100).toFixed(1)} %, CO₂ ${(y.C * 100).toFixed(2)} %, Ar ${(y.A * 100).toFixed(2)} %, N₂ ${(y.N * 100).toFixed(2)} %, C₂H₆ ${(y.H * 100).toFixed(2)} %. Online analysers agree.`; } });
      reg(S, CYC);
    },
    step(S, dt) {
      const u = S.u.cyc, G = S.u.gas, M = S.u.mix, RXu = S.u.rx, E = S.u.eor;
      const y = G.y, P = G.P;
      // recycle compressor
      const K = S.pmp['K-301'];
      u.spd = lag(u.spd, K.run ? clamp(1.05 * vf('SV-301'), 0.5, 1.05) : 0, K.run ? (u.spd < 0.5 ? 30 : 6) : 12, dt); // the steam turbine takes about a minute to run up
      st('SI-301', u.spd * 100);
      if (!S.pmp['K-301'].run) S.ctl['UIC-302'].op = 100; // recycle valve stands open while the machine is stopped
      const k = u.spd / 0.95, rec = vf('FV-302');
      const Ftot = D.FC * k * (1 + 0.3 * rec), Frec = 0.3 * D.FC * k * rec, Floop = Math.max(0, Ftot - Frec);
      u.Ftot = Ftot; G.FC = lag(G.FC, Floop, 2, dt);
      st('FI-301', G.FC * G.MW / 1000);
      const sm = K.run && u.spd > 0.3 ? (Ftot / (0.8 * D.FC * k * (0.6 + 0.4 * (P / D.P))) - 1) * 100 : 0;
      st('XI-302', sm); S.tags['XI-302'].mute = !K.run || u.spd < 0.5; PL.hold('UIC-302', K.run ? null : 'K-301 is stopped, the recycle valve is held open for the next start');
      st('PDI-303', 2.6 * (G.FC / D.FC) ** 2);
      st('JI-304', K.run ? X.compPower(Ftot * G.MW / 3600, 40, (P + g('PDI-303')) / P, G.MW, 1.3, 0.8) / 1000 : 0);
      K.load = Ftot / D.FC;
      // purge
      const Fp = 3.0 * vf('FV-305') * Math.sqrt(Math.max(0, P - 1.013 - 3) / 17);
      st('FI-305', lag(g('FI-305'), Fp, 3, dt));
      const nP = g('FI-305') * 1000 / G.MW;
      // hot potassium carbonate CO2 removal
      const Gs = 800 * vf('FV-310') * (G.FC / D.FC); st('FI-310', lag(g('FI-310'), Gs, 3, dt));
      const nG = g('FI-310') * 1000 / G.MW;
      const np = nrun(S, 'P-312A', 'P-312B'), hf = hdrF(S);
      const L = np ? 1600 * vf('FV-312') * (np === 2 ? 1.05 : 1) : 0; st('FI-312', lag(g('FI-312'), L, 3, dt));
      S.pmp['P-312A'].load = S.pmp['P-312B'].load = np ? L / (np * 1300) : 0;
      st('FI-313', lag(g('FI-313'), 40 * vf('FV-313') * hf, 4, dt));
      const sr = g('FI-312') > 50 ? (g('FI-313') / 20) / (g('FI-312') / 1100) : 0;
      u.psi = lag(u.psi, clamp(0.25 + 0.30 * (1 - Math.min(sr, 1.6)), 0.1, 0.65), 600, dt); st('XI-319', u.psi);
      u.foam = lag(u.foam, u.foamOn ? 1 : 0, u.foamOn ? 400 : 240, dt);
      const NTU = g('FI-312') > 20 ? u.NTU0 * Math.sqrt(g('FI-312') / 1100) * Math.exp(-3.5 * (u.psi - 0.25)) * (1 - 0.65 * u.foam) * Math.pow(Math.max(nG, 1) / D.slip, -0.3) : 0;
      const eta = 1 - Math.exp(-NTU);
      const remC = nG * y.C * eta, lossE = 0.0008 * nG * y.E, lossM = 0.0003 * nG * y.M;
      st('FI-316', lag(g('FI-316'), remC * MW.C / 1000, 20, dt));
      st('AI-314', lag(g('AI-314'), y.C * (1 - eta) * 100, 15, dt));
      st('PDI-318', lag(g('PDI-318'), 0.32 * (g('FI-310') / 389) ** 2 + 0.5 * u.foam, 15, dt));
      st('LI-317', clamp(g('LI-317') + (g('FI-312') * (1 - 0.12 * u.foam) - 1800 * vf('LV-317')) / 40 * 100 / 3600 * dt, 0, 100));
      if (g('LI-317') <= 2 && np) ['P-312A', 'P-312B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'absorber level low-low'));
      // ---- loop inventory: make-ups in, reactions, CO2 removal, purge and losses out ----
      const hE = M.hE || 0, inN = {};
      for (const kk of KEYS) inN[kk] = M.nE * (FEED.E[kk] || 0) + M.nO * (FEED.O[kk] || 0) + M.nM * (FEED.M[kk] || 0);
      inN.E -= M.nE * hE; inN.H += M.nE * hE;
      const gen = { E: -RXu.Ec, O: -RXu.O2c, C: 2 * RXu.r2 + 2 * RXu.r3 };
      const out = { C: remC, E: lossE, M: lossM };
      // relief: loop safety valves to flare above 23.5 barg
      u.psv = P - 1.013 > 23.5 ? 1500 * (P - 1.013 - 23.5 + 0.2) : 0;
      if (u.psv > 0) PL.raise('CYC.PSV', 'Cycle gas loop safety valves lifting to flare', 1, { live: true, unit: 'cyc', crit: true });
      let ntot = 0; const n = G.n;
      for (const kk of KEYS) { n[kk] = Math.max(0, n[kk] + (inN[kk] + (gen[kk] || 0) - (out[kk] || 0) - (nP + u.psv) * y[kk]) / 3600 * dt); ntot += n[kk]; }
      for (const kk of KEYS) y[kk] = n[kk] / Math.max(ntot, 1e-6);
      G.P = ntot * R * D.TL / D.V / 100; G.MW = mixMW(y); G.Cp = mixCp(y);
      st('PI-120', G.P - 1.013);
      st('AI-306', lag(g('AI-306'), y.A * 100, 10, dt)); st('AI-307', lag(g('AI-307'), y.H * 100, 10, dt)); st('AI-308', lag(g('AI-308'), y.C * 100, 10, dt));
      // balance over the whole loop
      const mass = KEYS.reduce((a, kk) => a + n[kk] * MW[kk], 0);
      const dm = u.mass0 == null ? 0 : (mass - u.mass0) / dt * 3600; u.mass0 = mass; u.accF += (dm - u.accF) * Math.min(1, dt / 30);
      const mIn = (g('FI-101') + M.FO + g('FI-103')) * 1000;
      PL.bal('cyc', 'in', 'Make-ups: ethylene, O₂, methane', mIn, 0); PL.bal('cyc', 'in', 'Returning EO burnt in the reactor', RXu.r3 * MW.EO, 0);
      PL.bal('cyc', 'out', 'EO to the EO absorber', RXu.r1 * MW.EO, 0); PL.bal('cyc', 'out', 'Reaction water to the EO absorber', (2 * RXu.r2 + 2 * RXu.r3) * MW.W, 0);
      PL.bal('cyc', 'out', 'CO₂ removed FI-316', remC * MW.C, 0); PL.bal('cyc', 'out', 'Hydrocarbons lost with the CO₂ vent', lossE * MW.E + lossM * MW.M, 0);
      PL.bal('cyc', 'out', 'Purge FI-305 and relief', (nP + u.psv) * G.MW, 0); PL.balAcc('cyc', u.accF, 0);
      PL.bal('cyc', 'in', 'Compressor shaft power', 0, g('JI-304') * 1000); PL.bal('cyc', 'out', 'Heat of compression to the gas', 0, g('JI-304') * 1000);
    },
    faults: [
      { id: 'cyc-k301', label: 'Recycle compressor K-301 trips (turbine overspeed)', apply: S => { S.pmp['K-301'].fault = true; PL.tripPump('K-301', 'steam turbine overspeed trip'); } },
      { id: 'cyc-p312', label: 'Lean carbonate pump A trips, B fails to start', apply: S => { S.pmp['P-312B'].auto = false; PL.tripPump('P-312A', 'motor protection relay'); } },
      { id: 'cyc-foam', label: 'Carbonate foaming in the CO₂ absorber', apply: S => { S.u.cyc.foamOn = true; } },
      { id: 'cyc-purge', label: 'Purge valve FV-305 sticks nearly shut', apply: S => { const v = S.vlv['FV-305']; v.pos = 8; v.cmd = 8; v.stuck = true; } },
    ],
    g: [
      ['go', 75, 40, 'eor', 'From EO absorber'], ['L', '75,54 75,120 276,120', 'g', 'FI-301'],
      ['comp', 300, 120, 'K-301'], ['t', 232, 210, 'Steam turbine drive', 11],
      ['L', '324,120 870,120', 'g', 'FI-301'], ['go', 930, 120, 'mix', 'To mixing'],
      ['L', '352,120 352,70 250,70 250,120', 'g'], ['cv', 300, 70, 'FV-302'], ['c', 380, 18, 'UIC-302'], ['c', 112, 140, 'FIC-301'],
      ['L', '810,120 810,54 990,54', 'f', 'FI-305'], ['cv', 900, 54, 'FV-305', 'b'], ['t', 830, 20, 'Purge to boiler fuel', 11], ['c', 654, 18, 'FIC-305'], ['v', 528, 34, 'FI-305'],
      ['col', 500, 200, 70, 280, 'C-310', 'LI-317'], ['t', 480, 194, 'Carbonate absorber', 11],
      ['L', '460,120 460,460 500,460', 'g', 'FI-310'], ['cv', 460, 300, 'FV-310', 'l'], ['c', 300, 222, 'FIC-310'], ['v', 250, 282, 'FI-310'],
      ['L', '535,200 535,160 640,160 640,120', 'g'],
      ['col', 760, 200, 70, 280, 'C-311'], ['t', 728, 194, 'Carbonate regenerator', 11],
      ['L', '795,480 795,512 600,512 600,215 570,215', 'a', 'FI-312'], ['pump', 730, 512, 'P-312A'], ['pump', 670, 512, 'P-312B'], ['cv', 600, 380, 'FV-312'], ['c', 300, 334, 'FIC-312'],
      ['L', '570,440 726,440 726,230 760,230', 'a'], ['cv', 650, 440, 'LV-317'], ['c', 300, 394, 'LIC-317'],
      ['L', '960,470 830,470', 's', 'FI-313'], ['cv', 908, 470, 'FV-313'], ['c', 846, 490, 'FIC-313'], ['v', 846, 400, 'FI-313'],
      ['L', '795,200 795,168 750,168', 'a', 'FI-316'], ['ar', 748, 168, 'l'], ['t', 680, 172, 'CO₂ vent', 11],
      ['v', 846, 160, 'AI-306'], ['v', 846, 206, 'AI-307'], ['v', 846, 252, 'AI-308'], ['v', 846, 298, 'FI-316'], ['v', 846, 344, 'XI-319'],
      ['v', 20, 210, 'SI-301'], ['v', 20, 256, 'XI-302'], ['v', 20, 302, 'PDI-303'], ['v', 20, 348, 'JI-304'], ['v', 20, 394, 'FI-312'], ['v', 20, 440, 'AI-314'], ['v', 20, 486, 'FI-301'],
      ['v', 300, 456, 'LI-317'], ['v', 300, 502, 'PDI-318'],
    ],
    m: [
      { id: 'K-301', t: 'comp', x: 92, z: -42, p: 'K-301', label: 'Recycle compressor K-301', tags: ['FI-301', 'SI-301', 'XI-302', 'JI-304'], sel: { k: 'pmp', id: 'K-301' } },
      { id: 'C-310', t: 'col', x: 112, z: -88, r: 3.0, h: 30, label: 'Carbonate absorber C-310', tags: ['AI-308', 'AI-314', 'PDI-318', 'LI-317'], sel: { k: 'ctl', id: 'FIC-312' } },
      { id: 'C-311', t: 'col', x: 140, z: -88, r: 3.2, h: 32, label: 'Carbonate regenerator C-311', tags: ['FI-313', 'XI-319', 'FI-316'], sel: { k: 'ctl', id: 'FIC-313' } },
      { id: 'P-312', t: 'pump', x: 140, z: -50, p: 'P-312A', p2: 'P-312B', label: 'Lean carbonate pumps P-312A/B', tags: ['FI-312'] },
    ],
  };

  // ================= 4. EO RECOVERY AND PURIFICATION =================
  const EOR = {
    id: 'eor', tab: 'EO recovery', name: 'EO absorption and purification', short: 'EOR', hue: '#c9a227', pad: [10, -65, 90, 90],
    blurb: 'The reactor gas carries only about 2 % EO. A tall absorber washes it out with cold water, a steam stripper boils it back out, and a purification column makes high-purity EO for sale. EO that slips through the absorber goes back to the reactor and burns. Cold water and enough of it is everything here.',
    kpis: ['AI-403', 'FI-412', 'AI-410', 'FI-401', 'TI-402', 'XI-415'],
    pens: ['AI-403', 'FI-401', 'TI-402', 'AI-410', 'PDI-411', 'FI-412'],
    init(S, o) {
      const { T, V, P, C, F } = mk('eor');
      S.u.eor = { slip: 0.8, res: 30, H1: 1021.6 * 240 / 3600, cwk: 1, cap: 1, hp: 15 };
      T('FI-401', { desc: 'Lean water to the EO absorber', eu: 'm³/h', hi: 2000, dec: 0, v: 1400, alm: { l: 1000 } });
      T('TI-402', { desc: 'Lean water temperature to the absorber', eu: '°C', hi: 70, v: 32, alm: { h: 36 } });
      T('AI-403', { desc: 'EO slip in the cycle gas leaving the absorber', eu: 'ppmv', hi: 1000, dec: 0, v: 18, alm: { h: 100, hh: 300 } });
      T('FI-404', { desc: 'Stripping steam to the EO stripper', eu: 't/h', hi: 120, dec: 1, v: 60 });
      T('AI-405', { desc: 'EO left in the lean water', eu: 'ppmw', hi: 500, dec: 0, v: 30, alm: { h: 120 } });
      T('TI-406', { desc: 'EO stripper bottoms temperature', eu: '°C', hi: 150, v: 115 });
      T('LI-407', { desc: 'EO absorber bottoms level', eu: '%', v: 50, alm: { h: 80, l: 20 } });
      T('FI-408', { desc: 'EO stripped to purification', eu: 't/h', hi: 80, dec: 1, v: 45 });
      T('AI-410', { desc: 'High-purity EO product purity', eu: 'wt%', lo: 99.5, hi: 100, dec: 3, v: 99.996, alm: { l: 99.95 } });
      T('PDI-411', { desc: 'EO purification column C-403 pressure drop', eu: 'bar', hi: 1, dec: 2, v: 0.31, alm: { h: 0.55 } });
      T('FI-412', { desc: 'High-purity EO product to storage', eu: 't/h', hi: 30, dec: 1, v: 15 });
      T('FI-413', { desc: 'EO (as EO-water) to the glycol reactor', eu: 't/h', hi: 70, dec: 1, v: 30 });
      T('FI-414', { desc: 'C-403 reboiler steam', eu: 't/h', hi: 30, dec: 1, v: 12 });
      T('XI-415', { desc: 'C-403 flooding (% of flood vapour rate)', eu: '%', hi: 130, dec: 0, v: 70, alm: { h: 88 } });
      V('FV-401', { desc: 'Lean water valve', pos: 77.8 });
      V('TV-402', { desc: 'Lean water cooler cooling-water valve', pos: 67.6 });
      V('FV-404', { desc: 'Stripping steam valve', pos: 50 });
      V('LV-407', { desc: 'Rich water to stripper (absorber level)', pos: 70 });
      V('FV-412', { desc: 'High-purity EO product valve', pos: 50 });
      V('FV-414', { desc: 'C-403 reboiler steam valve', pos: 48 });
      P('P-401A', { desc: 'Lean water pump A', rated: 260, run: true, partner: 'P-401B' });
      P('P-401B', { desc: 'Lean water pump B', rated: 260, partner: 'P-401A', auto: o.p401Auto ?? true });
      C('FIC-401', { desc: 'Lean water to the absorber', pv: 'FI-401', out: 'FV-401', sp: 1400, hi: 2000, kp: 0.4, ti: 8, op: 77.8 });
      C('TIC-402', { desc: 'Lean water temperature', pv: 'TI-402', out: 'TV-402', sp: 32, hi: 70, kp: 3, ti: 60, dir: -1, op: 67.6 });
      C('FIC-404', { desc: 'Stripping steam', pv: 'FI-404', out: 'FV-404', sp: 60, hi: 120, kp: 0.5, ti: 10, op: 50 });
      C('LIC-407', { desc: 'EO absorber bottoms level', pv: 'LI-407', out: 'LV-407', sp: 50, kp: 2, ti: 90, dir: -1, op: 70 });
      C('FIC-412', { desc: 'High-purity EO to storage', pv: 'FI-412', out: 'FV-412', sp: o.hpEO ?? 15, hi: 30, kp: 0.5, ti: 10, op: 50 });
      C('FIC-414', { desc: 'C-403 reboiler steam', pv: 'FI-414', out: 'FV-414', sp: 12, hi: 30, kp: 0.5, ti: 10, op: 48 });
      F('eor-p401', { at: 'P-401', label: 'Check lean water pumps P-401A/B', dur: 90, act: S => { const p = S.pmp['P-401A']; if (p.fault) { p.fault = false; return 'P-401A tripped on high motor winding temperature: the cooling fan cowl was blocked by insulation debris. Cleared it; the pump can be reset and restarted.'; } return `Lean water pumps normal. ${S.pmp['P-401B'].auto ? '' : 'Note: P-401B auto-start is switched OFF on the DCS.'}`; } });
      F('eor-cool', { at: 'C-401', label: 'Back-flush the lean water cooler', dur: 420, act: S => { const u = S.u.eor, was = u.cwk < 0.9; u.cwk = 1; return was ? 'Back-flushed the cooling-water side of the lean water cooler: lots of shell and silt came out. Approach temperature back to normal.' : 'Back-flushed the cooler; it was fairly clean.'; } });
      F('eor-wash', { at: 'C-403', label: 'Hot-water wash the C-403 trays (at reduced boil-up)', dur: 900, act: S => { const u = S.u.eor, was = u.cap < 0.95; u.cap = Math.min(1, u.cap + 0.2); return was ? 'Washed C-403 with hot condensate: polymer and glycol deposits came off the tray valves. Flooding capacity mostly recovered.' : 'Tray wash done; the trays were clean.'; } });
      F('eor-fv404', { at: 'C-402', label: 'Free stripping steam valve FV-404', dur: 240, act: S => { const v = S.vlv['FV-404']; if (v.stuck || v.force != null) { v.stuck = false; v.force = null; return 'FV-404 had seized: the gland packing was over-tightened. Backed it off and stroked the valve: free again.'; } return 'FV-404 moves freely.'; } });
      reg(S, EOR);
    },
    step(S, dt) {
      const u = S.u.eor, G = S.u.gas, RXu = S.u.rx;
      const hf = hdrF(S), cwf = S.u.utl ? S.u.utl.cwf : 1, Tcw = S.u.utl ? g('TI-711') : 25;
      // lean water circulation and cooling
      const np = nrun(S, 'P-401A', 'P-401B');
      const L = np ? 1800 * vf('FV-401') * (np === 2 ? 1.06 : 1) : 0; st('FI-401', lag(g('FI-401'), L, 3, dt));
      S.pmp['P-401A'].load = S.pmp['P-401B'].load = np ? L / (np * 1500) : 0;
      const ntu = 2.2 * Math.pow(Math.max(vf('TV-402'), 0.001), 0.8) * u.cwk * Math.pow(cwf, 0.8), eps = 1 - Math.exp(-ntu);
      st('TI-402', lag(g('TI-402'), 60 - eps * (60 - Tcw), 60, dt));
      // stripper: steam to water ratio sets the EO left in the lean water
      st('FI-404', lag(g('FI-404'), 120 * vf('FV-404') * hf, 4, dt));
      const sr = g('FI-401') > 50 ? (g('FI-404') / 60) / (g('FI-401') / 1400) : 2;
      u.res = lag(u.res, clamp(30 * Math.exp(-4 * (sr - 1)), 2, 3000), 300, dt); st('AI-405', u.res);
      st('TI-406', lag(g('TI-406'), 98 + 17 * clamp(sr, 0, 1.4), 120, dt));
      // absorber
      const EOin = RXu.r1 + 0.5 * u.slip, Gn = Math.max(G.FC, 1);
      const m = Math.exp(0.045 * (g('TI-402') - 32));
      const N = g('FI-401') > 5 ? 7.6 * (g('FI-401') / 1400) / (Gn / D.FC) / m * clamp(1 - 0.0012 * (u.res - 30), 0.2, 1.2) : 0;
      const eta = 1 - Math.exp(-N);
      const slip = EOin * (1 - eta) + 0.3 * g('FI-401') * u.res * 1e-6 * 1000 / MW.EO;
      u.slip = lag(u.slip, slip, 20, dt);
      st('AI-403', lag(g('AI-403'), G.FC > 5000 ? u.slip / G.FC * 1e6 : 0, 30, dt));
      const absd = Math.max(0, EOin - EOin * (1 - eta));
      // absorber level (rich water)
      st('LI-407', clamp(g('LI-407') + (g('FI-401') - 2000 * vf('LV-407')) / 30 * 100 / 3600 * dt, 0, 100));
      if (g('LI-407') > 95) PL.raise('C-401.LAHH', 'EO absorber level high-high: water carry-over toward the recycle compressor', 1, { live: true, unit: 'eor', crit: true });
      // stripper holdup
      const strip = u.H1 / 240 * 3600;
      u.H1 = Math.max(0, u.H1 + (absd - strip) / 3600 * dt);
      const Fs = strip * MW.EO / 1000; st('FI-408', lag(g('FI-408'), Fs, 10, dt));
      // purification column: high-purity EO draw, rest to glycol as EO-water
      const hp = Math.min(30 * vf('FV-412'), 0.75 * g('FI-408')); u.hp = lag(u.hp, hp, 5, dt); st('FI-412', u.hp);
      st('FI-413', Math.max(0, g('FI-408') - u.hp));
      st('FI-414', lag(g('FI-414'), 25 * vf('FV-414') * hf, 4, dt));
      const ff = 0.70 * (g('FI-414') / 12) * (0.6 + 0.4 * u.hp / 15) / u.cap; st('XI-415', ff * 100);
      const imp = (u.hp > 0.5 ? 40 * Math.exp(-2.0 * (g('FI-414') / 12 - 1)) * Math.sqrt(Math.max(u.hp, 1) / 15) : 40) + (ff > 0.85 ? 30000 * (ff - 0.85) ** 2 : 0);
      st('AI-410', lag(g('AI-410'), 100 - imp / 1e4, 120, dt));
      st('PDI-411', lag(g('PDI-411'), 0.22 + 0.18 * ff * ff + (ff > 0.85 ? 3 * Math.pow(ff - 0.85, 1.5) : 0), 20, dt));
      // balance
      const eoIn = EOin * MW.EO;
      PL.bal('eor', 'in', 'EO in reactor gas', eoIn, 0); PL.bal('eor', 'in', 'Stripping + reboiler steam', (g('FI-404') + g('FI-414')) * 1000, (g('FI-404') + g('FI-414')) * 1000 * 2780 / 3600);
      PL.bal('eor', 'out', 'High-purity EO FI-412', u.hp * 1000, 0); PL.bal('eor', 'out', 'EO to glycol FI-413', g('FI-413') * 1000, 0); PL.bal('eor', 'out', 'EO slip back to the loop', slip * MW.EO, 0);
      PL.bal('eor', 'out', 'Steam condensed (heat to lean water, CW)', (g('FI-404') + g('FI-414')) * 1000, (g('FI-404') + g('FI-414')) * 1000 * 2780 / 3600);
      PL.balAcc('eor', (absd - strip) * MW.EO + (strip * MW.EO - g('FI-408') * 1000) + 0, 0);
    },
    faults: [
      { id: 'eor-p401', label: 'Lean water pump A trips and B fails to auto-start', apply: S => { S.pmp['P-401A'].fault = true; S.pmp['P-401B'].auto = false; PL.tripPump('P-401A', 'motor winding temperature high'); } },
      { id: 'eor-cool', label: 'Lean water cooler fouls on the cooling-water side', apply: S => { S.u.eor.cwk = 0.42; } },
      { id: 'eor-flood', label: 'C-403 tray valves fouled with polymer (lower flood limit)', apply: S => { S.u.eor.cap = 0.76; } },
      { id: 'eor-fv404', label: 'Stripping steam valve FV-404 seizes almost shut', apply: S => { const v = S.vlv['FV-404']; v.force = 22; } },
    ],
    g: [
      ['go', 75, 40, 'rx', 'From reactor'], ['L', '75,54 75,440 150,440', 'g', 'FI-408'], ['hx', 75, 300, 'E-401'], ['t', 100, 304, 'Gas cooler', 11],
      ['L', '150,440 200,440', 'g'], ['col', 200, 110, 80, 380, 'C-401', 'LI-407'], ['t', 176, 102, 'EO absorber', 12],
      ['L', '240,110 240,60 420,60 420,26 470,26', 'g', 'AI-403'], ['go', 530, 26, 'cyc', 'To K-301'], ['v', 296, 72, 'AI-403'],
      ['L', '500,474 500,160 280,160', 'w', 'FI-401'], ['cv', 500, 330, 'FV-401'], ['hx', 500, 220, 'E-402'], ['c', 300, 176, 'FIC-401'], ['c', 300, 238, 'TIC-402'], ['v', 300, 300, 'FI-401'], ['v', 300, 346, 'TI-402'],
      ['L', '517,220 544,220 544,202 564,202', 'w'], ['cv', 570, 202, 'TV-402', 'l'], ['t', 558, 226, 'CW', 11],
      ['L', '240,490 240,530 457,530 457,140 600,140', 'w', 'LI-407'], ['cv', 356, 530, 'LV-407'], ['c', 300, 420, 'LIC-407'],
      ['col', 600, 120, 60, 330, 'C-402'], ['t', 580, 112, 'EO stripper', 12],
      ['L', '630,450 630,474 605,474', 'w', 'FI-401'], ['L', '575,474 500,474', 'w', 'FI-401'], ['L', '630,474 630,540 605,540', 'w', 'P-401B'], ['L', '575,540 560,540 560,474', 'w', 'P-401B'], ['pump', 590, 474, 'P-401A'], ['pump', 590, 540, 'P-401B'],
      ['L', '800,400 660,400', 's', 'FI-404'], ['ar', 664, 400, 'l'], ['cv', 726, 400, 'FV-404'], ['c', 676, 466, 'FIC-404'], ['v', 676, 420, 'FI-404'],
      ['L', '630,120 630,80 812,80', 'p', 'FI-408'], ['v', 640, 30, 'FI-408'],
      ['col', 812, 70, 52, 330, 'C-403'], ['t', 784, 62, 'EO purification', 12],
      ['L', '864,120 980,120 980,200', 'p', 'FI-412'], ['cv', 936, 120, 'FV-412'], ['go', 950, 214, 'utl', 'HP EO to storage'], ['c', 880, 136, 'FIC-412'],
      ['L', '838,400 838,520 850,520', 'p', 'FI-413'], ['go', 930, 520, 'gly', 'EO-water to glycol'], ['v', 880, 470, 'FI-413'],
      ['L', '1010,340 864,340', 's', 'FI-414'], ['cv', 960, 340, 'FV-414'], ['c', 880, 356, 'FIC-414'],
      ['v', 880, 238, 'AI-410'], ['v', 676, 172, 'PDI-411'], ['v', 676, 250, 'XI-415'], ['v', 676, 296, 'AI-405'], ['v', 442, 400, 'TI-406'], ['v', 880, 422, 'FI-412'],
    ],
    m: [
      { id: 'C-401', t: 'col', x: -12, z: -86, r: 3.0, h: 36, label: 'EO absorber C-401', tags: ['AI-403', 'FI-401', 'TI-402', 'LI-407'], sel: { k: 'ctl', id: 'FIC-401' } },
      { id: 'C-402', t: 'col', x: 14, z: -88, r: 2.6, h: 28, label: 'EO stripper C-402', tags: ['FI-404', 'AI-405', 'TI-406'], sel: { k: 'ctl', id: 'FIC-404' } },
      { id: 'C-403', t: 'col', x: 36, z: -50, r: 2.2, h: 42, label: 'EO purification column C-403', tags: ['AI-410', 'PDI-411', 'XI-415', 'FI-412'], sel: { k: 'ctl', id: 'FIC-414' } },
      { id: 'P-401', t: 'pump', x: -14, z: -42, p: 'P-401A', p2: 'P-401B', label: 'Lean water pumps P-401A/B', tags: ['FI-401'] },
    ],
  };

  // ================= 5. GLYCOL REACTOR =================
  // product split from EO + water in a plug-flow reactor: EO reacts with water to MEG, MEG with EO to DEG, DEG to TEG.
  // Relative rate constants per mole (water 1 : MEG 2.1 : DEG 2.2) are integrated over the EO consumed.
  const splitCache = {};
  function glySplit(Rw, Xc) {
    const key = Rw.toFixed(1) + ':' + Xc.toFixed(4); if (splitCache[key]) return splitCache[key];
    let W = Rw, Mg = 0, Dg = 0, Tg = 0; const n = 400, dx = Xc / n;
    for (let i = 0; i < n; i++) { const a = W, b = 2.1 * Mg, c = 2.2 * Dg, s = a + b + c; if (s <= 0) break; W -= dx * a / s; Mg += dx * (a - b) / s; Dg += dx * (b - c) / s; Tg += dx * c / s; }
    const r = { M: Mg, D: Dg, T: Tg, Wc: Rw - W }; splitCache[key] = r; return r;
  }
  CHEM.glySplit = glySplit;
  const GLY = {
    id: 'gly', tab: 'Glycol reactor', name: 'Glycol reactor', short: 'GLY', hue: '#8e6bd6', pad: [115, 60, 96, 90],
    blurb: 'EO and a big excess of water react without a catalyst at 150 to 200 °C in a long pipe reactor held under pressure so it stays liquid. Water to EO ratio decides the product: plenty of water makes mono-ethylene glycol (MEG) for polyester; less water makes more di- and tri-ethylene glycol. Every bit of water you add has to be boiled off again downstream.',
    kpis: ['XI-503', 'XI-509', 'FI-510', 'TI-505', 'AI-507', 'XI-508'],
    pens: ['XI-503', 'TI-504', 'TI-505', 'XI-508', 'AI-507', 'XI-509'],
    init(S, o) {
      const { T, V, P, C, F } = mk('gly');
      const Rw = o.ratio ?? 20;
      S.u.gly = { X: 0.9995, Tout: 188.6, flash: 0, ratio: Rw, sp: glySplit(Rw, 0.9995), kt0: 7.6 };
      T('FI-501', { desc: 'EO feed to the glycol reactor', eu: 't/h', hi: 70, dec: 1, v: 30 });
      T('FI-502', { desc: 'Recycle water to the glycol reactor', eu: 't/h', hi: 500, dec: 0, v: 245 });
      T('XI-503', { desc: 'Water to EO molar ratio', eu: 'mol/mol', hi: 40, dec: 1, v: Rw, alm: { l: 10 } });
      T('TI-504', { desc: 'Glycol reactor inlet temperature', eu: '°C', hi: 250, v: 130, alm: { l: 118 } });
      T('TI-505', { desc: 'Glycol reactor outlet temperature', eu: '°C', hi: 300, v: 188.6, alm: { h: 205, hh: 215 } });
      T('PI-506', { desc: 'Glycol reactor pressure', eu: 'barg', hi: 40, dec: 1, v: 18, alm: { l: 14 } });
      T('AI-507', { desc: 'Unreacted EO at the reactor outlet', eu: 'ppmw', hi: 5000, dec: 0, v: 55, alm: { h: 300, hh: 1000 } });
      T('XI-508', { desc: 'Margin above the bubble point (no flashing)', eu: 'bar', lo: -10, hi: 20, dec: 1, v: 6.6, alm: { l: 3, ll: 1.5 } });
      T('XI-509', { desc: 'MEG share of the glycols made', eu: 'wt%', lo: 50, hi: 100, dec: 1, v: 90 });
      T('FI-510', { desc: 'MEG made', eu: 't/h', hi: 80, dec: 1, v: 38 });
      T('FI-511', { desc: 'DEG made', eu: 't/h', hi: 20, dec: 2, v: 3.8 });
      T('FI-512', { desc: 'TEG made', eu: 't/h', hi: 10, dec: 2, v: 0.25 });
      T('FI-513', { desc: 'Preheater steam', eu: 't/h', hi: 40, dec: 1, v: 15.8 });
      V('FV-502', { desc: 'Recycle water valve', pos: 58.4 });
      V('FV-504', { desc: 'Preheater steam valve', pos: 52.7 });
      V('PV-506', { desc: 'Glycol reactor back-pressure valve', pos: 50 });
      P('P-502A', { desc: 'Recycle water pump A', rated: 180, run: true, partner: 'P-502B' });
      P('P-502B', { desc: 'Recycle water pump B', rated: 180, partner: 'P-502A', auto: o.p502Auto ?? true });
      C('FFIC-502', { desc: 'Water to EO ratio', pv: 'XI-503', out: 'FV-502', sp: Rw, hi: 40, kp: 0.6, ti: 12, op: 58.4 });
      C('TIC-504', { desc: 'Reactor inlet temperature', pv: 'TI-504', out: 'FV-504', sp: 130, hi: 250, kp: 1.5, ti: 60, op: 52.7 });
      C('PIC-506', { desc: 'Reactor pressure', pv: 'PI-506', out: 'PV-506', sp: 18, hi: 40, kp: 1.2, ti: 20, dir: -1, op: 50 });
      F('gly-p502', { at: 'P-502', label: 'Check recycle water pumps P-502A/B', dur: 90, act: S => { const p = S.pmp['P-502A']; if (p.fault) { p.fault = false; return 'P-502A tripped on low suction pressure: its strainer is blocked with scale. Cleaned the strainer; the pump can be reset and restarted.'; } return 'Recycle water pumps normal, strainer dP low.'; } });
      F('gly-stm', { at: 'E-504', label: 'Free preheater steam valve FV-504', dur: 300, act: S => { const v = S.vlv['FV-504']; if (v.stuck || v.force != null) { v.stuck = false; v.force = null; return 'FV-504 positioner air line had parted. Reconnected it; TIC-504 has the valve again.'; } return 'FV-504 strokes fine.'; } });
      F('gly-pv', { at: 'R-501', label: 'Put PV-506 on its hand-wheel and close the bypass', dur: 360, act: S => { const v = S.vlv['PV-506']; if (v.force != null || v.stuck) { v.force = null; v.stuck = false; return 'PV-506 actuator diaphragm had split and the bypass was cracked open by mistake. Bypass closed, new diaphragm fitted: PIC-506 controls the pressure again.'; } return 'PV-506 and its bypass are fine.'; } });
      reg(S, GLY);
    },
    step(S, dt) {
      const u = S.u.gly, hf = hdrF(S);
      const eo = S.u.eor ? g('FI-413') : 30;
      st('FI-501', lag(g('FI-501'), eo, 20, dt));
      S.vlv['FV-502'].force = g('FI-501') < 5 && !S.vlv['FV-502'].stuck ? 35 : (S.vlv['FV-502'].force === 35 ? null : S.vlv['FV-502'].force);
      const np = nrun(S, 'P-502A', 'P-502B');
      const Fw = np ? 420 * vf('FV-502') * (np === 2 ? 1.05 : 1) : 0; st('FI-502', lag(g('FI-502'), Fw, 3, dt));
      S.pmp['P-502A'].load = S.pmp['P-502B'].load = np ? Fw / (np * 300) : 0;
      const nEO = g('FI-501') * 1000 / MW.EO, nW = g('FI-502') * 1000 / MW.W;
      st('XI-503', nEO > 1 ? Math.min(40, nW / nEO) : 40);
      const Ft = g('FI-501') + g('FI-502');
      // preheater
      st('FI-513', lag(g('FI-513'), 30 * vf('FV-504') * hf, 4, dt));
      const Tmix = Ft > 1 ? (g('FI-502') * 110 + g('FI-501') * 30) / Ft : 100;
      st('TI-504', lag(g('TI-504'), Tmix + (Ft > 1 ? g('FI-513') * 500 / Ft : 0), 40, dt));
      // conversion in the adiabatic pipe reactor (first order in EO, Arrhenius)
      const w = Ft > 1 ? g('FI-501') / Ft : 0, dTad = w * (95000 / MW.EO) / 4.0;
      const Tavg = g('TI-504') + 0.5 * dTad, k = Math.exp(-80000 / R * (1 / (Tavg + 273.15) - 1 / (130 + 0.5 * 58.7 + 273.15)));
      const tau = Ft > 1 ? 275.4 / Ft : 5;
      const flashing = g('XI-508') < 0;
      const X0 = 1 - Math.exp(-u.kt0 * k * tau * (flashing ? 0.45 : 1));
      u.X = lag(u.X, X0, 60, dt);
      u.Tout = lag(u.Tout, g('TI-504') + u.X * dTad, 120, dt); st('TI-505', u.Tout);
      // pressure and bubble point
      const Pss = Math.min(40, 1 + 17 * (Ft / 275.4) ** 2 * (0.5 / Math.max(vf('PV-506'), 0.02)) ** 2);
      st('PI-506', lag(g('PI-506'), Pss, 5, dt));
      st('XI-508', g('PI-506') - (X.psat(u.Tout) - 1.013));
      if (flashing && Ft > 40) { u.flash += dt; if (u.flash > 5) PL.raise('R-501.FLASH', 'Glycol reactor flashing: vapour in the pipe reactor, hammering and poor conversion', 1, { live: true, unit: 'gly', crit: true }); } else u.flash = 0;
      st('AI-507', lag(g('AI-507'), w * (1 - u.X) * 1e6, 30, dt));
      // product distribution
      u.ratio = g('XI-503'); u.sp = glySplit(clamp(u.ratio, 1, 40), clamp(u.X, 0, 1));
      const gm = nEO * u.sp.M * 62.07 / 1000, gd = nEO * u.sp.D * 106.12 / 1000, gt = nEO * u.sp.T * 150.17 / 1000;
      u.gm = gm; u.gd = gd; u.gt = gt; u.wc = nEO * u.sp.Wc * MW.W / 1000; u.eoLeft = g('FI-501') * (1 - u.X);
      st('FI-510', lag(g('FI-510'), gm, 30, dt)); st('FI-511', lag(g('FI-511'), gd, 30, dt)); st('FI-512', lag(g('FI-512'), gt, 30, dt));
      st('XI-509', gm + gd + gt > 0.5 ? 100 * gm / (gm + gd + gt) : g('XI-509'));
      // balance
      PL.bal('gly', 'in', 'EO feed FI-501', g('FI-501') * 1000, g('FI-501') * 1000 * 4.0 * 5 / 3600); PL.bal('gly', 'in', 'Recycle water FI-502', g('FI-502') * 1000, g('FI-502') * 1000 * 4.0 * 85 / 3600);
      PL.bal('gly', 'in', 'Preheater steam (condensing)', 0, g('FI-513') * 1000 * 2000 / 3600); PL.bal('gly', 'in', 'Heat of hydration (-95 kJ/mol)', 0, nEO * u.X * 95000 / 3600);
      PL.bal('gly', 'out', 'Glycols + water to evaporators', Ft * 1000, Ft * 1000 * 4.0 * (u.Tout - 25) / 3600);
      PL.balAcc('gly', 0, 0);
    },
    faults: [
      { id: 'gly-p502', label: 'Recycle water pump A trips, B fails to start', apply: S => { S.pmp['P-502A'].fault = true; S.pmp['P-502B'].auto = false; PL.tripPump('P-502A', 'low suction pressure'); } },
      { id: 'gly-stm', label: 'Preheater steam valve FV-504 fails shut', apply: S => { S.vlv['FV-504'].force = 3; } },
      { id: 'gly-pv', label: 'Back-pressure valve PV-506 fails open', apply: S => { S.vlv['PV-506'].force = 92; } },
    ],
    g: [
      ['go', 75, 40, 'eor', 'EO-water from EOR'], ['L', '75,54 75,200 260,200', 'p', 'FI-501'], ['v', 20, 100, 'FI-501'],
      ['go', 75, 520, 'dst', 'Recycle water'], ['L', '75,506 75,320 160,320', 'w', 'FI-502'], ['pump', 180, 320, 'P-502A'], ['pump', 180, 400, 'P-502B'], ['L', '160,320 160,400 165,400', 'w'],
      ['L', '195,305 230,305 230,385 195,385', 'w'], ['L', '230,320 260,320 260,200', 'w', 'FI-502'], ['cv', 260, 262, 'FV-502'], ['v', 20, 380, 'FI-502'],
      ['c', 290, 300, 'FFIC-502'], ['v', 290, 366, 'XI-503'],
      ['L', '260,200 360,200', 'p'], ['hx', 380, 200, 'E-504'], ['t', 350, 248, 'Preheater', 11], ['L', '380,120 380,183', 's', 'FI-513'], ['cv', 380, 150, 'FV-504', 'l'], ['t', 364, 112, 'MP steam', 11], ['c', 420, 36, 'TIC-504'], ['v', 420, 96, 'FI-513'],
      ['L', '397,200 470,200', 'p', 'TI-504'], ['v', 440, 250, 'TI-504'],
      ['drum', 470, 170, 300, 60, null, 'R-501'], ['t', 470, 160, 'Pipe reactor: 13 minutes residence, adiabatic', 11],
      ['L', '770,200 960,200 960,400', 'p', 'TI-505'], ['cv', 880, 200, 'PV-506'], ['c', 800, 230, 'PIC-506'], ['go', 935, 414, 'dst', 'To evaporators'],
      ['v', 620, 260, 'TI-505'], ['v', 620, 306, 'PI-506'], ['v', 620, 352, 'XI-508'], ['v', 440, 296, 'AI-507'],
      ['v', 470, 430, 'XI-509'], ['v', 620, 430, 'FI-510'], ['v', 470, 476, 'FI-511'], ['v', 620, 476, 'FI-512'],
      ['t', 470, 418, 'Product split', 12],
    ],
    m: [
      { id: 'R-501', t: 'drum', x: 110, z: 52, r: 2.0, len: 30, label: 'Glycol pipe reactor R-501', tags: ['TI-505', 'PI-506', 'AI-507', 'XI-508', 'XI-509'], sel: { k: 'ctl', id: 'FFIC-502' } },
      { id: 'E-504', t: 'drum', x: 96, z: 84, r: 1.4, len: 9, label: 'Glycol feed preheater E-504', tags: ['TI-504', 'FI-513'], sel: { k: 'ctl', id: 'TIC-504' } },
      { id: 'P-502', t: 'pump', x: 140, z: 78, p: 'P-502A', p2: 'P-502B', label: 'Recycle water pumps P-502A/B', tags: ['FI-502'] },
    ],
  };

  // ================= 6. GLYCOL EVAPORATION AND DISTILLATION =================
  const DST = {
    id: 'dst', tab: 'Evaporation & MEG', name: 'Glycol evaporation and MEG distillation', short: 'DST', hue: '#b0663a', pad: [-40, 62, 180, 90],
    blurb: 'Two hundred and thirty tonnes of water an hour have to be boiled out of the glycol. Three evaporator effects each reuse the steam of the one before, a vacuum drying column takes the last water, and a vacuum MEG column makes fibre-grade product. Polyester makers check one number above all: UV transmittance. Heat, air and aldehydes kill it.',
    kpis: ['XI-608', 'AI-607', 'FI-616', 'TI-609', 'PI-605', 'AI-603'],
    pens: ['XI-608', 'AI-607', 'TI-609', 'PI-605', 'AI-603', 'FI-601'],
    init(S, o) {
      const { T, V, P, C, F } = mk('dst');
      S.u.dst = { foul: 0, foulRate: 0, econ: 2.65, ej: 1, uv: 88, wl: 7.9 };
      T('FI-601', { desc: 'Steam to the first evaporator effect', eu: 't/h', hi: 160, dec: 1, v: 85 });
      T('XI-602', { desc: 'Water evaporated', eu: 't/h', hi: 400, dec: 0, v: 225 });
      T('AI-603', { desc: 'Glycol concentration leaving the evaporators', eu: 'wt%', hi: 100, dec: 1, v: 84.3, alm: { l: 75, h: 93 } });
      T('AI-604', { desc: 'Water in the crude glycol to the MEG column', eu: 'wt%', hi: 5, dec: 2, v: 0.03, alm: { h: 0.3 } });
      T('PI-605', { desc: 'MEG column top pressure', eu: 'mbar a', hi: 400, dec: 0, v: 110, alm: { h: 150, hh: 200 } });
      T('FI-606', { desc: 'MEG column reboiler steam', eu: 't/h', hi: 50, dec: 1, v: 25 });
      T('AI-607', { desc: 'MEG product purity', eu: 'wt%', lo: 99, hi: 100, dec: 3, v: 99.975, alm: { l: 99.9 } });
      T('XI-608', { desc: 'MEG UV transmittance at 220 nm', eu: '%', hi: 100, dec: 1, v: 88, alm: { l: 80, ll: 76 } });
      T('TI-609', { desc: 'MEG column bottom temperature', eu: '°C', hi: 250, v: 164, alm: { h: 175, hh: 185 } });
      T('LI-613', { desc: 'Recycle water tank T-613 level', eu: '%', v: 50, alm: { h: 85, l: 20, ll: 8 } });
      T('FI-614', { desc: 'Demineralised water make-up', eu: 't/h', hi: 50, dec: 1, v: 12.3 });
      T('FI-616', { desc: 'MEG product to storage', eu: 't/h', hi: 80, dec: 1, v: 38 });
      T('FI-617', { desc: 'DEG + TEG to the heavies columns', eu: 't/h', hi: 20, dec: 2, v: 4.1 });
      T('XI-618', { desc: 'Evaporator steam economy', eu: 't/t', hi: 4, dec: 2, v: 2.65, alm: { l: 2.0 } });
      V('FV-601', { desc: 'First effect steam valve', pos: 60.7 });
      V('PV-605', { desc: 'MEG column vacuum air bleed valve', pos: 33.3 });
      V('FV-606', { desc: 'MEG column reboiler steam valve', pos: 50 });
      V('LV-613', { desc: 'Demin water make-up valve', pos: 30.8 });
      P('P-606A', { desc: 'MEG column reflux pump A', rated: 45, run: true, partner: 'P-606B' });
      P('P-606B', { desc: 'MEG column reflux pump B', rated: 45, partner: 'P-606A', auto: o.p606Auto ?? true });
      C('FIC-601', { desc: 'Evaporator steam (slave of AIC-603 in CAS)', pv: 'FI-601', out: 'FV-601', sp: 85, hi: 160, kp: 0.4, ti: 10, op: 60.7, mode: 'CAS', from: 'AIC-603', cas: () => S.ctl['AIC-603'].op * 1.5 });
      C('AIC-603', { desc: 'Glycol concentration out of the evaporators', pv: 'AI-603', out: '', sp: 84, hi: 100, kp: 0.3, ti: 90, op: 85 / 1.5 });
      C('PIC-605', { desc: 'MEG column vacuum', pv: 'PI-605', out: 'PV-605', sp: 110, hi: 400, kp: 0.8, ti: 30, op: 33.3 });
      C('FIC-606', { desc: 'MEG column reboiler steam', pv: 'FI-606', out: 'FV-606', sp: 25, hi: 50, kp: 0.5, ti: 10, op: 50 });
      C('LIC-613', { desc: 'Recycle water tank level', pv: 'LI-613', out: 'LV-613', sp: 50, kp: 3, ti: 300, op: 30.8 });
      F('dst-ej', { at: 'C-605', label: 'Overhaul the MEG column steam ejectors', dur: 480, act: S => { const u = S.u.dst, was = u.ej < 0.9; u.ej = 1; return was ? 'The first-stage ejector motive nozzle was eroded and a flange on the inter-condenser was sucking air. Swapped in the spare ejector set and re-made the flange. Vacuum should recover now.' : 'Ejectors checked: motive steam pressure fine, no air leaks found.'; } });
      F('dst-clean', { at: 'E-601', label: 'Chemically clean the first evaporator effect (online rinse)', dur: 900, act: S => { const u = S.u.dst, was = u.foul > 0.1; u.foulRate = 0; u.foul *= 0.2; return was ? 'Online rinse done: polymer and oligomer scale dissolved off the first-effect tubes. Steam economy recovering.' : 'Rinse done; the tubes were clean.'; } });
      F('dst-p606', { at: 'C-605', label: 'Check MEG reflux pumps P-606A/B', dur: 90, act: S => { const p = S.pmp['P-606A']; if (p.fault) { p.fault = false; return 'P-606A tripped on seal leak detection: the mechanical seal is weeping glycol. Seal pot topped up and flush restored; it can be reset, but plan a seal change.'; } return 'Reflux pumps normal.'; } });
      F('dst-uv', { at: 'C-605', label: 'Take an MEG product sample for the lab', dur: 300, act: S => `Lab on MEG: purity ${g('AI-607').toFixed(3)} wt%, UV transmittance ${g('XI-608').toFixed(1)} % at 220 nm, water ${(g('AI-604') * 0.1 + 0.005).toFixed(3)} wt%, aldehydes ${Math.max(1, (92 - g('XI-608')) * 1.5).toFixed(0)} ppm. ${g('XI-608') < 80 ? 'Off spec for fibre grade: divert to the off-spec tank.' : 'Fibre grade.'}` });
      reg(S, DST);
    },
    step(S, dt) {
      const u = S.u.dst, Gu = S.u.gly, hf = hdrF(S), cwf = S.u.utl ? S.u.utl.cwf : 1, Tcw = S.u.utl ? g('TI-711') : 25;
      const Wf = Math.max(0, g('FI-502') - (Gu ? Gu.wc : 12.3)), Gf = Gu ? Gu.gm + Gu.gd + Gu.gt + Gu.eoLeft : 42.3;
      // multiple-effect evaporators
      st('FI-601', lag(g('FI-601'), 140 * vf('FV-601') * hf, 4, dt));
      if (S.ctl['FIC-601'].mode !== 'CAS') S.ctl['AIC-603'].op = clamp(S.ctl['FIC-601'].sp / 1.5, 0, 100);
      u.foul = clamp(u.foul + u.foulRate * dt, 0, 0.6);
      u.econ = lag(u.econ, 2.65 * (1 - 0.6 * u.foul), 120, dt); st('XI-618', u.econ);
      const evap = Math.min(g('FI-601') * u.econ, Math.max(0, Wf - 0.1 * Gf)); st('XI-602', lag(g('XI-602'), evap, 30, dt));
      u.wl = lag(u.wl, Math.max(0.3, Wf - evap), 60, dt);
      st('AI-603', Gf > 0.5 ? 100 * Gf / (Gf + u.wl) : g('AI-603'));
      // vacuum drying column: takes the rest of the water up to its capacity
      st('AI-604', lag(g('AI-604'), 0.03 + 5 * Math.max(0, u.wl - 10) / Math.max(Gf, 1), 120, dt));
      // MEG column under vacuum
      const Pss = 70 / Math.max(u.ej, 0.05) + 120 * vf('PV-605') + 30 * (1 - cwf) + 2 * (Tcw - 25);
      st('PI-605', lag(g('PI-605'), clamp(Pss, 20, 1013), 30, dt));
      st('FI-606', lag(g('FI-606'), 50 * vf('FV-606') * hf, 4, dt));
      st('TI-609', lag(g('TI-609'), 128 + 0.33 * g('PI-605') + 0.4 * (g('FI-606') - 25), 120, dt));
      // column interlock: vacuum lost or bottom too hot locks the reboiler steam shut until the operator opens it again
      if ((g('PI-605') > 300 || g('TI-609') > 192) && !u.colTrip) { u.colTrip = true; PL.raise('C-605.TRIP', 'MEG column interlock: ' + (g('PI-605') > 300 ? 'vacuum lost' : 'bottom temperature high-high') + ', reboiler steam FV-606 shut', 1, { unit: 'dst', trip: true }); }
      if (u.colTrip) { const c = S.ctl['FIC-606']; if (g('PI-605') < 180 && g('TI-609') < 180) { u.colTrip = false; PL.clearAlm('C-605.TRIP'); PL.log('sys', 'MEG column interlock is clear. FIC-606 stays in MAN at 0 %: bring the steam back by hand.'); } else { c.mode = 'MAN'; c.op = 0; } }
      const nr = nrun(S, 'P-606A', 'P-606B');
      S.pmp['P-606A'].load = S.pmp['P-606B'].load = nr ? 0.8 / nr : 0;
      const ff = 0.72 * (g('FI-606') / 25) * Math.sqrt(110 / Math.max(g('PI-605'), 20));
      const deg = nr ? 250 * Math.exp(-2.2 * (g('FI-606') / 25 - 1)) + (ff > 0.9 ? 40000 * (ff - 0.9) ** 2 : 0) : 6000;
      const imp = deg + 100 * g('AI-604');
      st('AI-607', lag(g('AI-607'), clamp(100 - imp / 1e4, 98, 100), 180, dt));
      const uvss = 88 - 1.2 * Math.max(0, g('TI-609') - 168) - Math.max(0, g('AI-507') - 100) / 60 - 2.5 * Math.max(0, g('AI-603') - 92) - (nr ? 0 : 8);
      u.uv = lag(u.uv, clamp(uvss, 30, 92), 600, dt); st('XI-608', u.uv);
      const meg = Gu ? Gu.gm : 38, hv = Gu ? Gu.gd + Gu.gt : 4.1;
      st('FI-616', lag(g('FI-616'), meg, 300, dt)); st('FI-617', lag(g('FI-617'), hv, 300, dt));
      // recycle water tank: condensate in, glycol reactor feed out, demin make-up on level
      st('FI-614', lag(g('FI-614'), 40 * vf('LV-613'), 4, dt));
      st('LI-613', clamp(g('LI-613') + (Wf + g('FI-614') - g('FI-502')) / 3 / 3600 * dt, 0, 100));
      if (g('LI-613') <= 3) ['P-502A', 'P-502B'].forEach(p => S.pmp[p] && S.pmp[p].run && PL.tripPump(p, 'recycle water tank low-low level'));
      // balance
      const steam = (g('FI-601') + g('FI-606') + 9) * 1000;
      PL.bal('dst', 'in', 'Glycols + water from the reactor', (Wf + Gf) * 1000, 0); PL.bal('dst', 'in', 'Demin make-up FI-614', g('FI-614') * 1000, 0); PL.bal('dst', 'in', 'Steam (evaporators, columns, ejectors)', steam, steam * 2000 / 3600);
      PL.bal('dst', 'out', 'MEG product', meg * 1000, 0); PL.bal('dst', 'out', 'DEG + TEG', hv * 1000, 0); PL.bal('dst', 'out', 'Recycle water to the glycol reactor', g('FI-502') * 1000, 0);
      PL.bal('dst', 'out', 'Steam condensate (returned)', steam, steam * 2000 / 3600 * 0.15); PL.bal('dst', 'out', 'Heat to cooling water', 0, steam * 2000 / 3600 * 0.85);
      PL.balAcc('dst', (Wf + g('FI-614') - g('FI-502')) * 1000 + (Gf - meg - hv) * 1000, 0);
    },
    faults: [
      { id: 'dst-ej', label: 'MEG column ejector loses capacity (eroded nozzle, air leak)', apply: S => { S.u.dst.ej = 0.38; } },
      { id: 'dst-foul', label: 'First evaporator effect fouls', apply: S => { S.u.dst.foulRate = 1 / 2400; } },
      { id: 'dst-p606', label: 'MEG reflux pump A trips, B fails to start', apply: S => { S.pmp['P-606A'].fault = true; S.pmp['P-606B'].auto = false; PL.tripPump('P-606A', 'seal leak detection'); } },
    ],
    g: [
      ['L', '20,40 198,40 198,100', 's', 'FI-601'], ['cv', 96, 40, 'FV-601'], ['t', 20, 30, 'MP steam', 11], ['c', 20, 56, 'FIC-601'], ['c', 20, 118, 'AIC-603'], ['v', 20, 180, 'FI-601'], ['v', 20, 226, 'XI-618'], ['v', 160, 330, 'XI-602'],
      ['go', 75, 520, 'gly', 'From glycol reactor'], ['L', '75,506 75,272 170,272', 'o', 'AI-603'],
      ['col', 170, 100, 56, 190, 'E-601'], ['col', 280, 100, 56, 190, 'E-602'], ['col', 390, 100, 56, 190, 'E-603'], ['t', 172, 92, 'Three-effect evaporators', 11],
      ['L', '198,100 198,76 250,76 250,180 280,180', 's'], ['L', '308,100 308,76 360,76 360,180 390,180', 's'],
      ['L', '198,290 198,312 418,312 418,290', 'o'], ['L', '418,312 418,332 520,332 520,250 560,250', 'o', 'AI-603'],
      ['L', '418,100 418,60 486,60 486,400', 'w', 'XI-602'], ['hx', 486, 200, 'E-607'], ['t', 506, 240, 'Condenser', 11],
      ['tank', 440, 400, 110, 120, 'LI-613', 'T-613'], ['L', '300,500 440,500', 'w', 'FI-614'], ['cv', 360, 500, 'LV-613'], ['t', 292, 522, 'Demin make-up', 11], ['c', 290, 416, 'LIC-613'], ['v', 160, 452, 'FI-614'], ['v', 310, 346, 'LI-613'],
      ['L', '495,520 495,545 560,545', 'w'], ['go', 620, 545, 'gly', 'Water to glycol'],
      ['col', 560, 100, 50, 200, 'C-604'], ['t', 544, 92, 'Drying column', 11], ['v', 556, 22, 'AI-603'],
      ['L', '585,300 585,330 720,330', 'o', 'AI-604'], ['v', 596, 372, 'AI-604'],
      ['col', 720, 80, 70, 390, 'C-605'], ['t', 708, 72, 'MEG column', 12],
      ['L', '755,80 755,24 830,24', 'g', 'PI-605'], ['ar', 832, 24, 'r'], ['t', 838, 28, 'Steam ejectors', 11], ['cv', 790, 24, 'PV-605'], ['c', 846, 40, 'PIC-605'], ['v', 860, 100, 'PI-605'],
      ['L', '790,160 990,160', 'p', 'FI-616'], ['ar', 990, 160, 'r'], ['t', 860, 180, 'MEG product (fibre grade)', 11], ['v', 860, 196, 'AI-607'], ['v', 860, 242, 'XI-608'], ['v', 860, 288, 'FI-616'],
      ['L', '990,420 790,420', 's', 'FI-606'], ['cv', 900, 420, 'FV-606'], ['c', 846, 436, 'FIC-606'], ['v', 860, 334, 'FI-606'],
      ['L', '755,470 755,520 840,520', 'o', 'FI-617'], ['ar', 842, 520, 'r'], ['t', 848, 524, 'DEG / TEG', 11],
      ['pump', 650, 250, 'P-606A'], ['pump', 650, 190, 'P-606B'], ['L', '665,190 720,190', 'o'], ['L', '665,250 720,250', 'o'], ['t', 628, 156, 'Reflux', 11],
      ['v', 596, 420, 'TI-609'], ['v', 596, 466, 'FI-617'],
    ],
    m: [
      { id: 'E-601', t: 'col', x: -112, z: 52, r: 3.0, h: 17, twin: 9, label: 'Evaporator effects E-601/602/603', tags: ['FI-601', 'XI-602', 'XI-618', 'AI-603'], sel: { k: 'ctl', id: 'FIC-601' } },
      { id: 'C-604', t: 'col', x: -66, z: 80, r: 2.4, h: 24, label: 'Drying column C-604', tags: ['AI-604', 'AI-603'] },
      { id: 'C-605', t: 'col', x: -30, z: 50, r: 3.4, h: 38, label: 'MEG column C-605 (vacuum)', tags: ['XI-608', 'AI-607', 'TI-609', 'PI-605', 'FI-616'], sel: { k: 'ctl', id: 'PIC-605' } },
      { id: 'T-613', t: 'tank', x: 14, z: 84, r: 7, h: 10, lvl: 'LI-613', label: 'Recycle water tank T-613', tags: ['LI-613', 'FI-614'], sel: { k: 'ctl', id: 'LIC-613' } },
      { id: 'P-606', t: 'pump', x: 4, z: 46, p: 'P-606A', p2: 'P-606B', label: 'MEG reflux pumps P-606A/B', tags: ['AI-607'] },
    ],
  };

  // ================= 7. UTILITIES AND SAFETY =================
  const evp = T => Math.pow(10, 7.12843 - 1054.54 / (T + 237.76)) / 750.06; // EO vapour pressure, bar a
  CHEM.evp = evp;
  const UTL = {
    id: 'utl', tab: 'Utilities & EO storage', name: 'Utilities, flare and EO storage', short: 'UTL', hue: '#4f8fd9', pad: [300, -67, 220, 100],
    blurb: 'The reactor raises half the site steam; a package boiler makes the rest and must pick up the slack the moment the reactor trips. Cooling water, nitrogen and the flare serve everyone. High-purity EO is stored refrigerated under a nitrogen blanket, because warm EO polymerises, and EO vapour without enough nitrogen can decompose explosively.',
    kpis: ['PI-701', 'TI-722', 'XI-725', 'FI-702', 'TI-711', 'FI-FLR'],
    pens: ['PI-701', 'FI-702', 'TI-722', 'XI-725', 'PI-724', 'TI-711'],
    init(S, o) {
      const { T, V, P, C, F } = mk('utl');
      S.u.utl = { boiler: 'run', purge: 0, cwf: 1, cwT0: o.cwT ?? 25, Tt: o.eoT ?? 6, pN2: 3.81 - evp(o.eoT ?? 6), cont: 0, cSrc: 0, deluge: false, dump: false, flare: 0, B: 118 };
      T('PI-701', { desc: 'MP steam header pressure', eu: 'barg', hi: 16, dec: 2, v: 12, alm: { l: 10, ll: 8, h: 13.6 } });
      T('FI-702', { desc: 'Package boiler B-701 steam', eu: 't/h', hi: 300, dec: 0, v: 118 });
      T('FI-703', { desc: 'Total MP steam demand', eu: 't/h', hi: 400, dec: 0, v: 232 });
      T('FI-704', { desc: 'Reactor steam into the header', eu: 't/h', hi: 250, dec: 0, v: 113.5 });
      T('FI-705', { desc: 'Boiler fuel (purge gas + natural gas)', eu: 't/h', hi: 25, dec: 1, v: 8.5 });
      T('FI-710', { desc: 'Cooling water circulation', eu: 'm³/h', hi: 32000, dec: 0, v: 19000, alm: { l: 15000 } });
      T('TI-711', { desc: 'Cooling water supply temperature', eu: '°C', hi: 45, v: o.cwT ?? 25, alm: { h: 30 } });
      T('FI-FLR', { desc: 'Flow to flare', eu: 't/h', hi: 200, dec: 1, unit: 'all', v: 0.3, alm: { h: 10, hh: 50 } });
      T('PI-712', { desc: 'Nitrogen header pressure', eu: 'barg', hi: 12, dec: 1, v: 8, alm: { l: 5 } });
      T('LI-720', { desc: 'EO storage tank T-720 level', eu: '%', v: o.eoL ?? 50, alm: { h: 85, hh: 92, l: 10 } });
      T('TI-722', { desc: 'EO storage temperature', eu: '°C', lo: -10, hi: 60, v: o.eoT ?? 6, alm: { h: 12, hh: 18 } });
      T('PI-724', { desc: 'EO tank pressure (nitrogen blanket + EO vapour)', eu: 'barg', hi: 6, dec: 2, v: 2.8, alm: { h: 3.6, hh: 4.2 } });
      T('XI-725', { desc: 'EO in the tank vapour space (decomposition limit ~55 %)', eu: 'mol%', hi: 100, dec: 1, v: 22, alm: { h: 45, hh: 55 } });
      T('XI-726', { desc: 'Polymerisation heat in the EO tank', eu: 'kW', hi: 500, dec: 1, v: 0.5, alm: { h: 30 } });
      T('FI-721', { desc: 'EO send-out to the derivatives plant', eu: 't/h', hi: 40, dec: 1, v: 15 });
      T('JI-727', { desc: 'Refrigeration duty on the EO tank', eu: 'kW', hi: 700, dec: 0, v: 206 });
      T('FI-728', { desc: 'EO tank vent to the scrubber', eu: 't/h', hi: 5, dec: 2, v: 0 });
      V('FV-701', { desc: 'Boiler firing (fuel) valve', pos: 45.4 });
      V('PV-703', { desc: 'MP header vent valve', pos: 0, stroke: 5 });
      V('FV-721', { desc: 'EO send-out valve', pos: 50 });
      V('TV-722', { desc: 'EO chiller duty (brine) valve', pos: 69 });
      V('FV-726', { desc: 'Nitrogen make-up valve', pos: 3 });
      V('PV-727', { desc: 'EO tank vent valve to the scrubber', pos: 0 });
      P('P-710A', { desc: 'Cooling water pump A', rated: 400, run: true, partner: 'P-710C' });
      P('P-710B', { desc: 'Cooling water pump B', rated: 400, run: true, partner: 'P-710C' });
      P('P-710C', { desc: 'Cooling water pump C (standby)', rated: 400, auto: o.cwAuto ?? true });
      P('K-723A', { desc: 'EO refrigeration chiller A', rated: 120, run: true, kind: 'comp', partner: 'K-723B' });
      P('K-723B', { desc: 'EO refrigeration chiller B (standby)', rated: 120, kind: 'comp', partner: 'K-723A', auto: o.chillAuto ?? true });
      C('PIC-701', { desc: 'MP steam header (boiler firing)', pv: 'PI-701', out: 'FV-701', sp: 12, hi: 16, kp: 4, ti: 40, op: 45.4 });
      C('PIC-703', { desc: 'MP header vent', pv: 'PI-701', out: 'PV-703', sp: 13.8, hi: 16, kp: 5, ti: 10, dir: -1, op: 0 });
      C('TIC-722', { desc: 'EO storage temperature (chiller duty)', pv: 'TI-722', out: 'TV-722', sp: 6, lo: -10, hi: 60, kp: 4, ti: 300, dir: -1, op: 69 });
      C('LIC-720', { desc: 'EO tank level (send-out)', pv: 'LI-720', out: 'FV-721', sp: o.eoL ?? 50, kp: 2, ti: 600, dir: -1, op: 50 });
      C('PIC-726', { desc: 'EO tank nitrogen blanket', pv: 'PI-724', out: 'FV-726', sp: 2.8, hi: 6, kp: 2, ti: 60, op: 3 });
      C('PIC-727', { desc: 'EO tank vent to scrubber', pv: 'PI-724', out: 'PV-727', sp: 3.5, hi: 6, kp: 3, ti: 30, dir: -1, op: 0 });
      F('utl-boil', { at: 'B-701', label: 'Inspect package boiler B-701', dur: 180, act: S => { const u = S.u.utl; if (u.bFault) { u.bFault = false; return 'B-701 tripped on flame failure: the UV scanner lens was sooted. Cleaned and tested it. The boiler can be purged and relit from the DCS.'; } return `B-701 firing steadily, ${g('FI-702').toFixed(0)} t/h, drum level and feedwater normal.`; } });
      F('utl-cw', { at: 'P-710', label: 'Check cooling water pumps P-710A/B/C', dur: 120, act: S => { const p = S.pmp['P-710A']; if (p.fault) { p.fault = false; return 'P-710A motor tripped on earth fault: water got into the terminal box. Dried and megger-tested it; it can be reset and started.'; } return 'CW pumps normal, basin level good.'; } });
      F('utl-chill', { at: 'K-723', label: 'Check EO refrigeration chillers K-723A/B', dur: 150, act: S => { const p = S.pmp['K-723A']; if (p.fault) { p.fault = false; return 'K-723A tripped on high condensing pressure: the condenser CW valve had been left throttled after maintenance. Opened it; the chiller can be reset and restarted.'; } return 'Chillers healthy, brine at -8 °C.'; } });
      F('utl-sample', { at: 'T-720', label: 'Sample EO tank T-720 for contamination', dur: 300, act: S => { const u = S.u.utl; if (u.cSrc > 0 || u.cont > 5) { u.cSrc = 0; return `Lab: EO in T-720 contains ${Math.round(40 + u.cont * 3)} ppm water and traces of caustic. Traced to a leaking tube in the rundown cooler: it is now isolated. Contaminated EO must be cooled hard and sent out or dumped to the hydrolysis tank.`; } return 'EO in T-720 on spec: water below 50 ppm, no alkali, aldehydes low.'; } });
      reg(S, UTL);
    },
    step(S, dt) {
      const u = S.u.utl;
      // cooling water
      const ncw = nrun(S, 'P-710A', 'P-710B', 'P-710C');
      st('FI-710', lag(g('FI-710'), 9500 * ncw, 4, dt));
      u.cwf = clamp(g('FI-710') / 19000, 0, 1.2);
      ['P-710A', 'P-710B', 'P-710C'].forEach(p => S.pmp[p].load = ncw ? 1 / Math.max(ncw, 1) * 2 * 0.5 : 0);
      st('TI-711', lag(g('TI-711'), (u.cwT0 ?? 25) + 4 * Math.max(0, 1 - u.cwf), 300, dt));
      // package boiler
      if (u.boiler === 'purge') { u.purge -= dt; if (u.purge <= 0) { u.boiler = 'run'; PL.log('sys', 'B-701 purge complete, burners lit at low fire. PIC-701 is in MAN: ramp it up.'); S.ctl['PIC-701'].op = 15; } }
      PL.hold('PIC-701', u.boiler === 'run' ? null : `B-701 is ${u.boiler === 'purge' ? 'purging' : 'tripped'}, the fuel valve is shut`, true);
      if (u.boiler !== 'run') { S.vlv['FV-701'].force = 0; S.ctl['PIC-701'].mode = 'MAN'; S.ctl['PIC-701'].op = 0; } else S.vlv['FV-701'].force = null;
      u.B = lag(u.B, u.boiler === 'run' ? 260 * vf('FV-701') : 0, u.boiler === 'run' ? 60 : 8, dt);
      st('FI-702', u.B); st('FI-705', u.B * 0.072);
      // MP steam header
      const rxs = S.u.rx ? S.u.rx.Fs : 113.5; st('FI-704', rxs);
      const hf = hdrF(S);
      const dem = g('FI-313') + g('FI-404') + g('FI-414') + g('FI-513') + g('FI-601') + g('FI-606') + 14 * hf + 120 * vf('PV-703');
      st('FI-703', dem);
      let P = g('PI-701') + (rxs + u.B - dem) / 300 * dt;
      if (P > 15) { PL.raise('UTL.PSV', 'MP steam header safety valves lifting', 1, { live: true, unit: 'utl', crit: true }); P = 15; }
      st('PI-701', clamp(P, 0, 16));
      // flare
      const G = S.u.gas, purgeFl = u.boiler !== 'run' ? g('FI-305') : 0, psv = S.u.cyc ? S.u.cyc.psv * G.MW / 1000 : 0;
      st('FI-FLR', lag(g('FI-FLR'), 0.3 + purgeFl + psv + g('FI-728') + (u.dump ? 0.4 : 0), 3, dt));
      // EO storage: level, temperature (rundown, heat leak, polymerisation, refrigeration), nitrogen blanket
      const Mt = Math.max(1, g('LI-720') * 0.8), so = 30 * vf('FV-721'), dump = u.dump && g('LI-720') > 10 ? 40 : 0;
      if (u.dump && g('LI-720') <= 10) { u.dump = false; PL.log('sys', 'EO dump to the hydrolysis tank stopped at low level.'); }
      st('FI-721', lag(g('FI-721'), so, 4, dt));
      const hp = S.u.eor ? g('FI-412') : 15;
      st('LI-720', clamp(g('LI-720') + (hp - g('FI-721') - dump) / 0.8 / 3600 * dt, 0, 100));
      u.cont = Math.max(0, u.cont + u.cSrc * dt - u.cont * (g('FI-721') + dump) / Mt / 3600 * dt);
      const Tt = u.Tt, Trun = g('TI-711') + 5;
      const Qrun = hp / 3.6 * 1.95 * (Trun - Tt), Qleak = u.deluge ? -1.5 * (Tt - 8) - 12 : 1.2 * (15 - Tt);
      const Qpoly = 0.5 * (1 + u.cont) * Math.pow(2, (Tt - 6) / 9) * (Mt / 40);
      const nch = nrun(S, 'K-723A', 'K-723B'), Qcap = nch * 300 * (0.6 + 0.4 * Math.min(u.cwf, 1));
      const Qref = Qcap * vf('TV-722');
      ['K-723A', 'K-723B'].forEach(p => S.pmp[p].load = nch ? vf('TV-722') : 0);
      u.Tt = clamp(Tt + (Qrun + Qleak + Qpoly - Qref) / (Mt * 1000 * 1.95) * dt, -20, 120);
      st('TI-722', u.Tt); st('XI-726', Qpoly); st('JI-727', Qref);
      const vp = evp(u.Tt);
      const n2ok = g('PI-712') > 4;
      u.pN2 = Math.max(0.05, u.pN2 + (0.02 * vf('FV-726') * (n2ok ? 1 : 0) - 0.0002 * u.pN2 - 0.06 * vf('PV-727') * u.pN2 / (u.pN2 + vp) - (hp - g('FI-721') - dump) / 0.8 / 3600 * 0.004 * (u.pN2)) * dt);
      const Pt = u.pN2 + vp; st('PI-724', Pt - 1.013);
      st('FI-728', 4 * vf('PV-727'));
      st('XI-725', 100 * vp / Pt);
      if (u.Tt > 30) PL.raise('T-720.RUNAWAY', 'EO storage temperature runaway: polymerisation heat exceeds cooling', 1, { live: true, unit: 'utl', crit: true });
      if (g('PI-724') > 4.8) PL.raise('T-720.PSV', 'EO tank relief valve lifting to the scrubber', 1, { live: true, unit: 'utl', crit: true });
      // balance (steam header)
      PL.bal('utl', 'in', 'Reactor steam FI-704', rxs * 1000, 0); PL.bal('utl', 'in', 'Boiler steam FI-702', u.B * 1000, 0);
      PL.bal('utl', 'out', 'Steam users FI-703', (dem - 120 * vf('PV-703')) * 1000, 0); PL.bal('utl', 'out', 'Header vent PV-703', 120 * vf('PV-703') * 1000, 0);
      PL.balAcc('utl', (rxs + u.B - dem) * 1000, 0);
      PL.bal('utl', 'in', 'Heat into the EO tank (rundown, leak, polymer)', 0, Math.max(0, Qrun + Qleak + Qpoly)); PL.bal('utl', 'out', 'Refrigeration JI-727', 0, Qref);
      const b = S.bal.utl; b.accE = Math.max(0, Qrun + Qleak + Qpoly) - Qref;
    },
    eqActions: {
      'B-701': [
        { label: 'Purge and relight boiler', fn: S => { const u = S.u.utl; if (u.boiler === 'run') return 'Boiler is already firing.'; if (u.boiler === 'purge') return 'Purge already running.'; if (u.bFault) return 'The flame scanner fault is still present: request the field to inspect the boiler first.'; u.boiler = 'purge'; u.purge = 120; PL.clearAlm('B-701.TRIP'); PL.ack('B-701.TRIP'); return 'Purge started: two minutes of air through the furnace, then pilots and main burners at low fire. PIC-701 stays in MAN until you ramp it.'; } },
      ],
      'T-720': [
        { label: 'Deluge on / off', fn: S => { const u = S.u.utl; u.deluge = !u.deluge; PL.log('op', `T-720 deluge ${u.deluge ? 'ON' : 'OFF'}`); return u.deluge ? 'Deluge water is spraying the tank shell: heat leak reversed, about 20 to 30 kW of extra cooling.' : 'Deluge off.'; } },
        { label: 'Emergency dump to the hydrolysis tank', fn: S => { const u = S.u.utl; u.dump = !u.dump; PL.log('op', `T-720 emergency dump ${u.dump ? 'started' : 'stopped'}`); return u.dump ? 'Dumping EO at about 40 t/h into the water-filled hydrolysis tank, where it is diluted and turns slowly to glycol. Stops by itself at 10 % level.' : 'Dump stopped.'; } },
      ],
    },
    faults: [
      { id: 'utl-boil', label: 'Package boiler B-701 trips on flame failure', apply: S => { const u = S.u.utl; u.boiler = 'trip'; u.bFault = true; PL.raise('B-701.TRIP', 'Package boiler B-701 tripped: flame failure', 1, { unit: 'utl', trip: true }); } },
      { id: 'utl-cw', label: 'Cooling water pump A trips, C fails to start', apply: S => { S.pmp['P-710A'].fault = true; S.pmp['P-710C'].auto = false; PL.tripPump('P-710A', 'motor earth fault'); } },
      { id: 'utl-chill', label: 'EO chiller K-723A trips, B fails to start', apply: S => { S.pmp['K-723A'].fault = true; S.pmp['K-723B'].auto = false; PL.tripPump('K-723A', 'high condensing pressure'); } },
      { id: 'utl-cont', label: 'Water and caustic leak into the EO storage tank', apply: S => { S.u.utl.cSrc = 0.35; } },
    ],
    g: [
      ['go', 75, 40, 'rx', 'Reactor steam'], ['L', '135,40 470,40 470,92', 's', 'PI-701'], ['ar', 470, 96, 'd'], ['t', 410, 114, 'To users', 11],
      ['boiler', 180, 90, 150, 100, 'B-701'], ['L', '255,90 255,40', 's', 'FI-702'],
      ['L', '20,170 180,170', 'f', 'FI-705'], ['cv', 100, 170, 'FV-701'], ['t', 24, 136, 'Purge gas + natural gas', 11], ['c', 20, 64, 'PIC-701'], ['v', 20, 184, 'FI-705'],
      ['c', 340, 126, 'PIC-703'], ['v', 340, 186, 'PI-701'], ['v', 20, 232, 'FI-702'], ['v', 160, 232, 'FI-703'], ['v', 340, 232, 'FI-704'],
      ['t', 20, 296, 'Cooling water', 12], ['tank', 20, 316, 150, 90, null, 'CT-710'], ['L', '170,380 470,380', 'w', 'FI-710'], ['pump', 230, 380, 'P-710A'], ['pump', 300, 380, 'P-710B'], ['pump', 370, 380, 'P-710C'], ['ar', 472, 380, 'r'], ['t', 410, 368, 'CW supply', 11],
      ['L', '470,436 95,436 95,406', 'w'], ['t', 300, 452, 'CW return', 11], ['v', 20, 470, 'TI-711'], ['v', 160, 470, 'FI-710'],
      ['go', 560, 40, 'eor', 'HP EO from C-403'], ['L', '560,54 560,110 620,110', 'p', 'FI-412'],
      ['tank', 620, 80, 140, 170, 'LI-720', 'T-720'], ['t', 622, 72, 'Refrigerated EO storage', 11],
      ['L', '760,110 980,110 980,150', 'p', 'FI-721'], ['cv', 870, 110, 'FV-721', 'b'], ['ar', 980, 154, 'd'], ['t', 900, 172, 'EO to derivatives', 11], ['c', 790, 24, 'LIC-720'],
      ['L', '690,250 690,290 980,290', 'a', 'JI-727'], ['cv', 740, 290, 'TV-722', 'l'], ['comp', 820, 290, 'K-723A'], ['comp', 910, 290, 'K-723B'], ['c', 790, 186, 'TIC-722'],
      ['L', '500,200 620,200', 'n', 'PI-724'], ['cv', 560, 200, 'FV-726'], ['t', 504, 190, 'N₂', 11],
      ['v', 496, 62, 'LI-720'], ['v', 496, 214, 'PI-724'], ['v', 496, 260, 'JI-727'],
      ['c', 500, 350, 'PIC-726'], ['c', 650, 350, 'PIC-727'], ['v', 820, 350, 'TI-722'], ['v', 820, 396, 'XI-725'], ['v', 812, 442, 'XI-726'],
      ['v', 500, 420, 'PI-712'], ['v', 650, 420, 'FI-721'], ['v', 500, 466, 'FI-FLR'], ['v', 650, 466, 'FI-728'],
      ['stack', 950, 470], ['t', 916, 540, 'Flare', 11],
    ],
    m: [
      { id: 'B-701', t: 'boiler', x: 222, z: -90, w: 22, d: 14, h: 14, label: 'Package boiler B-701', tags: ['FI-702', 'PI-701', 'FI-705'], sel: { k: 'ctl', id: 'PIC-701' } },
      { id: 'STK-701', t: 'stack', x: 240, z: -100, r: 2.2, h: 36, label: 'Boiler stack', tags: ['FI-705'] },
      { id: 'P-710', t: 'pump', x: 250, z: -40, p: 'P-710A', p2: 'P-710B', label: 'Cooling water pumps P-710A/B/C', tags: ['FI-710', 'TI-711'] },
      { id: 'CT-710', t: 'cooler', x: 290, z: -96, w: 44, d: 16, label: 'Cooling tower CT-710', tags: ['TI-711', 'FI-710'] },
      { id: 'T-720', t: 'tank', x: 352, z: -88, r: 7, h: 12, lvl: 'LI-720', label: 'Refrigerated EO storage T-720', tags: ['TI-722', 'XI-725', 'PI-724', 'LI-720', 'XI-726'], sel: { k: 'ctl', id: 'TIC-722' } },
      { id: 'K-723', t: 'comp', x: 352, z: -40, p: 'K-723A', label: 'EO chillers K-723A/B', tags: ['JI-727', 'TI-722'], sel: { k: 'pmp', id: 'K-723A' } },
      { id: 'FLARE', t: 'flare', x: 330, z: -250, h: 90, label: 'Flare stack', tags: ['FI-FLR'] },
    ],
  };

  PL.UNITS.push(MIX, RX, CYC, EOR, GLY, DST, UTL);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -20, z: -150, w: 30, d: 18, h: 9, col: 0xe8e2d4, label: 'Control room' };
  PL.MAP = {
    history: {
      steps: [{ bump: ['PIC-205', 0.4] }, { bump: ['FFIC-502', 1], wait: 260 }, { bump: ['FIC-606', 1], wait: 240 }, { undo: true, wait: 500 }],
      log: [[-1100, 'op', 'Night shift: PIC-205 drum pressure SP raised 0.4 bar to hold rate after the catalyst sample'], [-1100, 'op', 'Night shift: FFIC-502 water ratio SP raised to 21 for an evaporator test'], [-950, 'radio', 'Field: oxygen mixing station walk-round done, nozzle dP normal, no grease in the area'], [-840, 'op', 'Night shift: FIC-606 MEG reboiler steam +1 t/h for a UV test run'], [-600, 'op', 'Night shift: setpoints back to normal']],
    },
    // oxygen against methane: everything above the curve can burn, the dot is the gas going to the reactor now
    figs: { flam(S) {
      const f = S.u.mix.feed; if (!f) return ''; const W = 330, H = 150, x0 = 30, x = m => x0 + (m - 30) / 40 * (W - x0), yy = o => H - o / 14 * H, y = f.y, m0 = y.M * 100, o0 = S.tags['AI-105'].v, rest = 1 - y.O - y.M, near = S.tags['XI-109'].v < 0.8;
      let c = ''; for (let m = 30; m <= 70; m += 4) { const k = Math.max(0, 1 - y.O - m / 100 - y.E) / Math.max(1e-6, rest - y.E), q = { E: y.E, M: m / 100, O: y.O }; for (const g of ['H', 'C', 'A', 'N']) q[g] = (y[g] || 0) * k; c += `${c ? 'L' : 'M'}${x(m).toFixed(1)} ${yy(clamp(flamLim(q, f.Tin, f.Pl) * 100, 0, 14)).toFixed(1)}`; }
      const X = clamp(x(m0), x0, W), Y = clamp(yy(o0), 0, H), col = near ? '#ff5a52' : '#7be3a2';
      return `<rect x="${x0}" y="0" width="${W - x0}" height="${H}" rx="4" fill="#0a111e" stroke="#33486b"/><path d="${c}V0H${x0}Z" fill="#ff5a52" opacity=".16"/><path d="${c}" fill="none" stroke="#ff8a84" stroke-width="2"/>`
        + [4, 8, 12].map(v => `<path d="M${x0} ${yy(v)}H${W}" stroke="#1d2a44"/><text class="sm" x="${x0 - 6}" y="${yy(v) + 4}" text-anchor="end" style="font-size:11px">${v}</text>`).join('')
        + `<text class="sm" x="${x0 + 10}" y="18" style="font-size:12px;fill:#ff9c96">Can burn</text><text class="sm" x="${W - 8}" y="${H - 8}" text-anchor="end" style="font-size:12px">Safe: ${S.tags['XI-109'].v.toFixed(2)} % below the limit</text><path d="M${X} ${H}V${Y}M${x0} ${Y}H${X}" stroke="${col}" stroke-dasharray="3 4" opacity=".7"/><circle cx="${X}" cy="${Y}" r="6" fill="${col}" stroke="#0a111e" stroke-width="2"/>`
        + `<text class="sm" x="${x0}" y="${H + 15}" style="font-size:11px">Oxygen % against methane 30 to 70 %</text>`;
    } },
    id: 'chem', name: 'Halden Chemicals', allUnit: 'utl',
    ovsum: [['FI-213', 'EO made'], ['XI-211', 'Selectivity'], ['FI-616', 'MEG product'], ['XI-109', 'Flammability margin']],
    ovpens: ['AI-105', 'XI-108', 'TI-202', 'XI-211', 'AI-308', 'AI-403', 'XI-608'],
    ovlabel: { 'XI-109': 'Flammability margin', 'XI-211': 'Selectivity to EO', 'XI-108': 'Flammable O₂ limit', 'FI-102': 'Oxygen feed', 'TI-202': 'Catalyst hot spot', 'TI-201': 'Catalyst bed average', 'AI-308': 'CO₂ in feed gas', 'FI-301': 'Cycle gas flow', 'AI-403': 'EO slip, absorber', 'FI-412': 'HP EO to storage', 'AI-410': 'HP EO purity', 'FI-401': 'Lean water', 'XI-503': 'Water to EO ratio', 'XI-509': 'MEG share', 'TI-505': 'Reactor outlet temp', 'XI-608': 'MEG UV at 220 nm', 'TI-609': 'MEG column bottom', 'PI-701': 'MP steam header', 'XI-725': 'EO in tank vapour', 'PI-120': 'Reactor inlet pressure', 'PI-205': 'Steam drum pressure', 'XI-217': 'Thermal stability', 'XI-508': 'Bubble point margin', 'AI-603': 'Glycol after evaporators' },
    tdef: { charts: [['AI-105', 'XI-108', 'XI-109', 'FI-102', 'AI-104'], ['TI-201', 'TI-202', 'XI-211', 'PI-205', 'FI-213'], ['AI-308', 'AI-306', 'AI-403', 'FI-316', 'AI-410'], ['XI-503', 'TI-505', 'XI-509', 'XI-608', 'TI-722']], stars: ['FI-213', 'XI-211', 'XI-109', 'AI-105', 'TI-202', 'PI-205', 'AI-308', 'AI-306', 'AI-403', 'XI-608', 'PI-701', 'TI-722'] },
  };
})();
