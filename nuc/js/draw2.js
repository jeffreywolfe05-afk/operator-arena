/* Cape Harrow: the drawings of the condenser with its cooling towers, the condensate and feedwater system, and the emergency cooling.
   The graphs use the same equations as the units (plant.js, core.js). */
(() => {
  const cl = PL.clamp, g = id => PL.get(id), on = (S, k) => S.pmp[k].run, r = (v, k = 1) => Math.round(v * k), pos = (S, k) => S.vlv[k].pos / 100, W0 = 6430, X = Phys;
  const hrs = h => h >= 1 ? `${Math.floor(h)} h ${String(Math.round(h % 1 * 60)).padStart(2, '0')} min` : `${Math.max(1, Math.round(h * 60))} min`;

  // ================= condenser and cooling towers
  const heat = S => Math.max(0, g('FI-403')) / 3.6 * 4.19 * Math.max(0, S.u.cnd.tout - S.u.cnd.tin); // kW the cooling water takes away
  const vac = (S, F, clean, air) => { // condenser pressure in mbar once cooling water flow F (m³/h) has carried this heat for a while
    const u = S.u.cnd, W = F / 3.6 * 4.19, dt = heat(S) / W, UA = 3.85e5 * (clean / 0.88) * Math.sqrt(F / 170000) / (1 + 0.02 * Math.max(0, air - 4)) * ((PL.jobOf('cnd-tube') || u.half) && u.tube ? 0.17 : 1), ex = Math.exp(-Math.min(20, UA / W));
    return X.psat(cl(u.tin + dt + dt * ex / Math.max(0.02, 1 - ex), 15, 160)) * 1000 + air; };
  Schem.crv['cn-vac'] = { tag: 'PI-401', t: 'Pressure (mbar) against cooling water (1000 m³/h)', x: [40, 200, [80, 120, 160]], y: [0, 300, [0, 100, 200]], bad: [[40, 250, 200, 300]], lim: [[40, 110, 200, 110, 'o']], txt: [[44, 274, 'The turbine trips']],
    cur: [['cu f', S => `${r(heat(S), 1e-4)}/${r(S.u.cnd.tin, 4)}`, (x, S) => vac(S, x * 1000, 0.88, 4)], ['cu', S => { const u = S.u.cnd; return `${r(heat(S), 1e-4)}/${r(u.tin, 4)}/${r(u.clean, 100)}/${r(u.air, 0.5)}/${!!PL.jobOf('cnd-tube')}`; }, (x, S) => vac(S, x * 1000, S.u.cnd.clean, S.u.cnd.air)]],
    now: () => [g('FI-403') / 1000, g('PI-401')], al: () => g('PI-401') > 110, off: () => g('FI-403') < 30000 ? 'No cooling water pump runs' : '', leg: [['cu', 'As it is'], ['cu f', 'Clean and airtight']] };
  const air = S => { const u = S.u.cnd, ok = g('PI-201') > 10 && !S.u.vsl.iso; return { in: (40 + u.leakN + (ok || S.u.pwr.norm ? 0 : 3000)) * cl((1013 - u.p) / 963, 0, 1), ej: ok ? Math.min(pos(S, 'FV-408') * 16.67 * u.air, 420 * pos(S, 'FV-408')) : 0, vp: on(S, 'P-408') ? 12 * u.air * cl(u.air / 5, 0, 1) : 0 }; };
  Schem.brs['cn-air'] = { tag: 'FI-408', t: 'Air in and out of the condenser (m³/h)', max: 420, rows: [['Leaks in', '#ff9a5c', S => air(S).in, S => `${r(air(S).in)}`], ['The ejector takes out', '#c08adf', S => air(S).ej, S => `${r(air(S).ej)}`], ['The vacuum pump takes out', '#7fd0ff', S => air(S).vp, S => `${r(air(S).vp)}`], ['Air left inside', '#d99a4a', S => S.u.cnd.air * 4.2, S => `${S.u.cnd.air.toFixed(S.u.cnd.air < 20 ? 1 : 0)} mbar`]],
    foot: S => { const a = air(S), d = (a.in - a.ej - a.vp) / 90; return d > 0.3 ? [`Air builds up: +${d.toFixed(1)} mbar a minute`, 'al'] : d < -0.3 ? ['The air is on its way out', ''] : S.u.cnd.air > 25 ? ['Air blankets the tubes', 'al'] : ['All the air that leaks in goes out', '']; } };
  Schem.brs['cn-twr'] = { tag: 'LI-411', t: 'Cooling towers', max: 100, rows: [['Heat they give away', '#ff9a5c', S => heat(S) / 24000, S => `${r(heat(S) / 1000)} MW`], ['Water that evaporates', '#7fd0ff', S => (S.u.cnd.ev || 0) / 78, S => `${r(Math.max(0, S.u.cnd.ev || 0))} t/h`], ['Water let out with the salt', '#8f8f8f', S => bd() / 78, () => `${r(bd())} t/h`], ['River water that comes in', '#4a9ae0', S => (S.u.cnd.mu || 0) / 78, S => `${r(S.u.cnd.mu || 0)} t/h`]],
    foot: S => { const u = S.u.cnd, L = g('LI-411'), d = ((u.mu || 0) - Math.max(0, u.ev || 0) - bd()) / 400; return L < 40 ? [`Basin at ${L.toFixed(0)} %: pumps stop at 8 %`, 'al'] : d < -0.6 ? [`Basin falls: alarm in ${hrs((L - 40) / -d)}`, 'al'] : d > 0.6 && L < 99 ? ['The basin fills', ''] : [`Basin steady at ${L.toFixed(0)} %`, '']; } };
  const bd = () => g('FI-403') > 5000 && g('LI-411') > 30 ? 900 * cl(g('FI-403') / 170000, 0, 1) : 0;
  PL.U.cnd.main = [252, 6, 372, 390, 220]; PL.U.cnd.graph = [6, 410, 330, 188];
  PL.U.cnd.g = [
    ['go', 385, 22, 'tg', 'Turbine exhaust'], ['L', '385,36 385,62', 's', 'FI-303'], ['cndr', 260, 60, 250, 226, 'Condenser', 'COND', 60], ['v', 524, 40, 'PI-401'], ['ld', 524, 70, 456, 70],
    ['L', '660,205 510,205', 'n', 'FI-403'], ['L', '510,150 864,150', 'n', 'FI-403'], ['v', 524, 98, 'TI-405'], ['ld', 586, 138, 586, 148], ['v', 524, 218, 'TI-404'], ['ld', 586, 218, 586, 207],
    ['twr', 692, 54, 128, 160, 'Tower A', 'CT-404A'], ['twr', 854, 54, 128, 160, 'Tower B', 'CT-404B'], ['nbs', 686, 218, 302, 26, 'LI-411', 'CT-404A'],
    ['L', '786,244 786,366', 'n', 'FI-403'], ['L', '786,262 730,262', 'n', 'P-403A'], ['L', '786,314 730,314', 'n', 'P-403B'], ['L', '786,366 730,366', 'n', 'P-403C'], ['L', '730,262 660,262', 'n', 'P-403A'], ['L', '730,314 660,314', 'n', 'P-403B'], ['L', '730,366 660,366 660,205', 'n', 'P-403C'],
    ['pump', 730, 262, 'P-403A'], ['pump', 730, 314, 'P-403B'], ['pump', 730, 366, 'P-403C'], ['v', 524, 342, 'FI-403'], ['ld', 650, 356, 658, 356],
    ['L', '866,364 976,364 976,244', 'w', 'LV-411'], ['cv', 922, 364, 'LV-411', 'b'], ['c', 812, 262, 'LIC-411'], ['t', 822, 369, 'River', 13],
    ['L', '261,140 212,140', 'a', 'FI-408'], ['ejct', 190, 140, 'OFFG'], ['L', '168,140 132,140 132,192 104,192', 'a', 'FI-408'], ['L', '190,14 190,134', 's', 'FV-408'], ['cv', 190, 68, 'FV-408', 'r'], ['c', 18, 39, 'FIC-408'], ['t', 200, 24, 'Steam', 13],
    ['L', '236,140 236,216 168,216', 'a', 'P-408'], ['L', '168,216 104,216', 'a', 'P-408'], ['pump', 168, 216, 'P-408'], ['bldg', 12, 174, 92, 62, 'Off-gas', 'OFFG', 'filters'], ['v', 8, 246, 'RI-409'],
    ['v', 8, 296, 'XI-406'], ['ld', 134, 298, 250, 298, 250, 222, 261, 222],
    ['L', '430,286 430,366', 'w', 'FI-502'], ['go', 440, 380, 'fw', 'Condensate pumps'], ['v', 442, 294, 'AI-407'], ['t', 442, 351, 'Clean: 0.07', 13],
    ['L', '132,380 320,380 320,286', 'w', 'LV-402'], ['cv', 320, 334, 'LV-402'], ['c', 148, 306, 'LIC-402'], ['go', 70, 380, 'saf', 'Storage tank'],
    ['crv', 6, 410, 330, 188, 'cn-vac'], ['brs', 346, 410, 330, 188, 'cn-air'], ['brs', 686, 410, 306, 188, 'cn-twr'],
  ];

  // ================= condensate and feedwater: out along the top, back along the bottom
  const run = S => (on(S, 'P-505A') ? 1 : 0) + (on(S, 'P-505B') ? 1 : 0), spd = S => { const u = S.u.fw; return Math.max(on(S, 'P-505A') ? u.sA : 0, on(S, 'P-505B') ? u.sB : 0); };
  Schem.crv['fw-pmp'] = { tag: 'PI-511', t: 'Feed pump pressure (bar) against flow (1000 t/h)', x: [0, 9, [2, 4, 6, 8]], y: [0, 130, [0, 30, 60, 90, 120]], bad: [],
    cur: [['cu f', () => r(g('PI-201'), 2), x => g('PI-201') + 12 * (x * 1000 / W0) ** 2], ['cu', S => `${run(S)}/${r(spd(S), 0.05)}/${r(g('PI-503'), 2)}`, (x, S) => { const n = run(S); if (!n) return null; const f = x * 1000 / (n * 3215), y = f < 0.5 ? Math.sqrt(0.5 * f) : f; return y > 1.42 ? null : g('PI-503') + 75 * (spd(S) / 5000) ** 2 - 21 * y * y; }]],
    now: () => [g('FI-205') / 1000, g('PI-511')], al: S => S.u.fw.suc < 18 && run(S) > 0, off: S => run(S) ? '' : on(S, 'P-506') ? 'Only the start-up pump runs' : 'No feed pump runs', leg: [['cu', 'Pumps at this speed'], ['cu f', 'Reactor']] };
  const cond = S => ['P-501A', 'P-501B', 'P-501C'].filter(k => on(S, k)).length, Q = S => (S.u.fw.cond / W0) ** 2;
  Schem.brs['fw-suc'] = { tag: 'PI-503', t: 'Pressure on its way to the feed pumps (bar)', max: 50, rows: [['The condensate pumps give', '#7fd0ff', () => g('PI-501'), () => g('PI-501').toFixed(1)], ['The filters take', '#d99a4a', () => g('PDI-509'), () => `${g('PDI-509').toFixed(1)}, alarm 4`, 4], ['Heaters and pipes take', '#8f8f8f', S => 7.8 * Q(S), S => (7.8 * Q(S)).toFixed(1)], ['Left at the feed pumps', '#3ecf9e', () => g('PI-503'), () => `${g('PI-503').toFixed(1)}, trip at 13`, 13]],
    foot: S => { const p = g('PI-503'); return !cond(S) ? ['No condensate pump runs', 'al'] : p < 13 ? ['Too low: the feed pumps trip', 'al'] : p < 18 ? [`Only ${(p - 13).toFixed(1)} bar above the trip`, 'al'] : [`${(p - 13).toFixed(0)} bar above the trip`, '']; } };
  const tfw = (x, hf) => 33 + 182 * Math.pow(cl(x / 100, 0, 1.15), 0.32) * hf, ld = S => Math.max(0, S.u.vsl.wTurb || 0) / W0 * 100;
  Schem.crv['fw-tmp'] = { tag: 'TI-504', t: 'Feedwater (°C) against turbine steam (%)', x: [0, 115, [25, 50, 75, 100]], y: [0, 260, [0, 60, 120, 180, 240]], bad: [], lim: [[0, 185, 115, 185, 'o']], txt: [[111, 26, 'Colder water: more reactor power', 'end']],
    cur: [['cu f', null, x => tfw(x, 1)], ['cu', S => r(S.u.fw.hf ?? 1, 100), (x, S) => tfw(x, S.u.fw.hf ?? 1)]], now: S => [ld(S), g('TI-504')], al: S => S.u.tg.brk && ld(S) > 55 && g('TI-504') < 185, leg: [['cu', 'Heaters now'], ['cu f', 'All heaters']] };
  PL.U.fw.main = [562, 8, 384, 388, 220]; PL.U.fw.graph = [6, 410, 330, 188];
  PL.U.fw.g = [
    ['go', 61, 18, 'cnd', 'Hotwell'], ['L', '30,32 30,156', 'w', 'FI-502'], ['L', '30,52 88,52', 'w', 'P-501A'], ['L', '30,104 88,104', 'w', 'P-501B'], ['L', '30,156 88,156', 'w', 'P-501C'], ['L', '88,52 148,52 148,104', 'w', 'P-501A'], ['L', '88,156 148,156 148,104', 'w', 'P-501C'], ['L', '88,104 300,104', 'w', 'FI-502'],
    ['pump', 88, 52, 'P-501A'], ['pump', 88, 104, 'P-501B'], ['pump', 88, 156, 'P-501C'], ['v', 160, 54, 'PI-501'], ['v', 160, 112, 'FI-502'], ['v', 160, 158, 'TI-502', 'n'],
    ['filt', 300, 66, 96, 78, 'DEM', 'Condensate filters'], ['v', 285, 8, 'PDI-509'], ['ld', 348, 48, 348, 65],
    ['L', '396,104 442,104', 'w', 'FI-502'], ['L', '512,104 526,104', 'w', 'FI-502'], ['L', '596,104 610,104', 'w', 'FI-502'], ['L', '680,104 984,104 984,394 462,394', 'w', 'FI-502'],
    ['fwh', 442, 83, 70, 42, 'HTR'], ['fwh', 526, 83, 70, 42, 'HTR'], ['fwh', 610, 83, 70, 42, 'HTR'], ['L', '706,40 477,40 477,83', 's', 'FI-303'], ['L', '561,40 561,83', 's', 'FI-303'], ['L', '645,40 645,83', 's', 'FI-303'], ['t', 442, 146, 'Three low-pressure heaters', 13], ['go', 805, 40, 'tg', 'Steam from the turbine'],
    ['v', 672, 130, 'PI-503'],
    ['L', '462,394 462,340', 'w', 'P-506'], ['L', '666,394 666,322', 'w', 'P-505B'], ['L', '842,394 842,322', 'w', 'P-505A'], ['L', '842,322 842,244 666,244', 'w', 'P-505A'], ['L', '666,244 338,244', 'w', 'FI-205'], ['L', '666,322 666,244', 'w', 'P-505B'], ['L', '462,340 462,244', 'w', 'LV-512'],
    ['tdr', 606, 322, 'P-505B'], ['tdr', 782, 322, 'P-505A'], ['pump', 462, 340, 'P-506'], ['pump', 666, 322, 'P-505B', 'r'], ['pump', 842, 322, 'P-505A', 'r'], ['L', '960,204 782,204', 's', 'SV-505'], ['L', '782,204 606,204 606,304', 's', 'SV-505&P-505B'], ['L', '782,204 782,304', 's', 'SV-505&P-505A'], ['cv', 886, 204, 'SV-505', 'b'], ['c', 808, 112, 'FIC-505'], ['t', 906, 196, 'Steam', 13],
    ['v', 515, 350, 'SI-506', 'n'], ['ld', 606, 350, 606, 342], ['v', 692, 350, 'SI-505', 'n'], ['ld', 782, 350, 782, 342], ['v', 850, 252, 'PI-511', 'n'],
    ['cv', 462, 298, 'LV-512', 'r'], ['c', 290, 270, 'LIC-512'], ['v', 440, 198, 'FI-205'],
    ['fwh', 262, 222, 76, 44, 'HTR', 'LI-508'], ['fwh', 168, 222, 76, 44, 'HTR', 'LI-508'], ['L', '262,244 244,244', 'w', 'FI-205'], ['L', '168,244 145,244', 'w', 'FI-205'], ['go', 76, 244, 'vsl', 'To the reactor'], ['L', '344,206 206,206 206,222', 's', 'FI-303'], ['L', '300,206 300,222', 's', 'FI-303'], ['t', 350, 211, 'Steam', 13],
    ['v', 6, 260, 'TI-504'], ['ld', 132, 276, 154, 276, 154, 246], ['L', '280,266 280,366', 'w', 'LV-508'], ['cv', 280, 338, 'LV-508', 'r'], ['c', 108, 306, 'LIC-508'], ['go', 240, 380, 'cnd', 'Drains to the condenser'],
    ['crv', 6, 410, 330, 188, 'fw-pmp'], ['brs', 346, 410, 330, 188, 'fw-suc'], ['crv', 686, 410, 306, 188, 'fw-tmp'],
  ];

  // ================= containment and emergency cooling
  const bus = S => { const p = S.u.pwr || {}; return { a: p.busA !== false, b: p.busB !== false, dc: p.dc !== false }; }, okp = (S, k) => !S.pmp[k].trip && !S.pmp[k].fault;
  const can = (S, p) => { const u = S.u.saf, b = bus(S), k = Math.min(1.05, Math.sqrt((p + 1) / 50)); // t/h every healthy pump together can push in at reactor pressure p
    return (b.dc && okp(S, 'P-606') && u.rcicBad !== 2 && p >= 5 ? 170 * k : 0) + (b.dc && okp(S, 'P-607') && !u.hpciBad && p >= 7 ? 1300 * k : 0) + (p < 20 ? ((b.a && okp(S, 'P-608A') ? 1 : 0) + (b.b && okp(S, 'P-608B') ? 1 : 0)) * 4500 * Math.sqrt(1 - p / 20) : 0); };
  const boils = S => S.u.rx.qc * 1000 / 2650 * 3.6, atPower = S => !S.u.rx.scram && S.u.rx.qc > 165;
  Schem.crv['sf-inj'] = { tag: 'FI-607', t: 'Water into the reactor (t/h) against its pressure (bar)', x: [0, 80, [20, 40, 60]], y: [0, 2000, [0, 500, 1000, 1500]], bad: [], txt: [[21, 1860, 'Electric pumps: only below 20 bar']],
    cur: [['cu f', S => atPower(S) ? 0 : r(boils(S), 0.2), (x, S) => atPower(S) ? null : boils(S)], ['cu', S => { const b = bus(S), u = S.u.saf; return [b.a, b.b, b.dc, u.rcicBad, u.hpciBad, ...['P-606', 'P-607', 'P-608A', 'P-608B'].map(k => okp(S, k))].join(); }, (x, S) => Math.min(2000, can(S, x))]],
    now: S => [g('PI-201'), S.u.saf.inj || 0], al: S => S.u.vsl.L < -130 && (S.u.saf.inj || 0) < boils(S), off: S => atPower(S) && !(S.u.saf.inj > 5) ? 'Feedwater does this job now' : '', offAt: [48, 330], leg: [['cu', 'Pumps can give'], ['cu f', 'Boils away']] };
  const heatIn = S => { const u = S.u.saf, v = S.u.vsl; return ((v.wSrv || 0) / 3.6 + (u.wsR || 0) + (u.wsH || 0)) * (2770 - 4.19 * g('TI-602')) / 1000 + ((u.lkS || 0) * 2.4 + (u.lkL || 0) * 0.7); }; // MW that reach the pool
  const cool = (S, t, k) => { const n = S.u.saf.mode === 'inj' ? 0 : (on(S, 'P-608A') ? 1 : 0) + (on(S, 'P-608B') ? 1 : 0); return 0.75 * n * (k ?? pos(S, 'TV-609')) * Math.min(1, cl(g('FI-709') / 5200, 0, 1.2) * 1.2) * Math.max(0, t - 20); };
  Schem.crv['sf-pool'] = { tag: 'JI-609', t: 'Pool: heat (MW) against temperature (°C)', x: [20, 120, [40, 60, 80, 100]], y: [0, 120, [0, 30, 60, 90]], bad: [], lim: [[49, 0, 49, 120, 'o']], txt: [[51, 111, 'Alarm at 49 °C']],
    cur: [['cu f', S => r(heatIn(S), 2), (x, S) => heatIn(S)], ['cu', S => r(cool(S, 100), 1), (x, S) => cool(S, x)]], now: () => [g('TI-602'), g('JI-609')], al: () => g('TI-602') > 49, leg: [['cu', 'Coolers'], ['cu f', 'Heat coming in']] };
  Schem.brs['sf-lim'] = { tag: 'PI-603', t: 'Containment: how close to the limit', max: 112, rows: [['Pressure', '#7fd0ff', () => g('PI-603') / 1.2, () => `${g('PI-603').toFixed(0)} of 120 mbar`, 100], ['Pool temperature', '#ff9a5c', () => g('TI-602') / 0.49, () => `${g('TI-602').toFixed(0)} of 49 °C`, 100], ['Hydrogen', '#c08adf', () => g('AI-610') / 0.04, () => `${g('AI-610').toFixed(1)} of 4 %`, 100], ['Storage tank used', '#4a9ae0', () => (100 - g('LI-605')) / 0.9, () => `${(100 - g('LI-605')).toFixed(0)} of 90 %`, 100]],
    foot: S => { const t = g('TI-602'), d = (heatIn(S) - g('JI-609')) * 1000 / (S.u.saf.mp * 4.19) * 3600; return g('AI-610') > 4 ? ['Hydrogen can burn: vent it', 'al'] : g('PI-603') > 120 ? ['Pressure is above the scram limit', 'al'] : t > 49 ? [d < -0.5 ? 'Pool too hot, but it cools' : 'Pool too hot: cool it', 'al'] : d > 2 ? [`Pool warms: 49 °C in ${hrs((49 - t) / d)}`, 'al'] : d < -0.5 && t > 29 ? ['The pool cools down', ''] : ['Quiet: nothing heats the pool', '']; } };
  PL.U.saf.main = [326, 4, 372, 394, 220]; PL.U.saf.graph = [6, 410, 330, 188];
  PL.U.saf.g = [
    ['wall', 330, 6, 260, 392, 'Containment', 350], ['pool', 342, 334, 236, 52], ['t', 480, 372, 'Pool', 13], ['rpv', 410, 40, 96, 237], ['go', 110, 22, 'vsl', 'Vessel and steam lines'],
    ['L', '410,70 202,70 202,146', 's', 'FI-606'], ['L', '202,70 12,70 12,204 202,204 202,286', 's', 'FI-607'], ['cv', 202, 104, 'FV-606', 'r'], ['c', 20, 76, 'FIC-606'], ['cv', 202, 242, 'FV-607', 'r'], ['c', 20, 214, 'FIC-607'], ['t', 14, 60, 'Reactor steam drives both pumps', 13],
    ['tdr', 202, 150, 'P-606'], ['pump', 262, 150, 'P-606', 'u'], ['L', '262,150 410,150', 'w', 'FI-606'], ['ar', 398, 150, 'r'], ['tdr', 202, 290, 'P-607'], ['pump', 262, 290, 'P-607', 'u'], ['L', '262,290 319,290 319,172 410,172', 'w', 'FI-607'], ['ar', 398, 172, 'r'],
    ['L', '110,328 306,328 306,196 262,196 262,150', 'w', 'FI-606'], ['L', '262,328 262,290', 'w', 'FI-607'], ['ntk', 14, 284, 96, 108, 'LI-605', 'CST', 'Storage', 'tank'], ['v', 124, 344, 'LI-605'], ['ld', 124, 364, 112, 364],
    ['L', '378,70 378,354', 's', 'FI-207'], ['ar', 378, 358, 'd'], ['v', 440, 288, 'LI-601', 'n'],
    ['L', '590,30 716,30', 'g', 'XV-613'], ['xv', 640, 30, 'XV-613', 'b'], ['stack', 728, 36], ['t', 748, 26, 'Filtered vent', 13],
    ['grp', 850, 6, 142, 259, 'Containment air'], ...['PI-603', 'TI-604', 'AI-610', 'RI-611', 'FI-612'].map((id, k) => ['v', 858, 34 + k * 45, id, 'n']),
    ['ntk', 764, 84, 72, 66, null, 'SLC', 'Boron', 'tank'], ['L', '764,122 680,122', 'a', 'P-614'], ['L', '680,122 506,122', 'a', 'P-614'], ['ar', 518, 122, 'l'], ['pump', 680, 122, 'P-614'], ['v', 720, 158, 'AI-116', 'n'],
    ['L', '578,346 628,346 628,292 672,292', 'w', 'P-608A'], ['L', '628,346 672,346', 'w', 'P-608B'], ['L', '672,292 716,292', 'w', 'P-608A'], ['L', '672,346 716,346 716,292', 'w', 'P-608B'], ['pump', 672, 292, 'P-608A'], ['pump', 672, 346, 'P-608B'],
    ['L', '716,292 834,292 834,214 506,214', 'w', 'FI-608'], ['ar', 518, 214, 'l'], ['cv', 680, 214, 'FV-608', 't'], ['v', 702, 222, 'FI-608'],
    ['L', '834,292 834,360 851,360', 'w', 'JI-609'], ['L', '868,360 868,394 606,394 606,372 578,372', 'w', 'JI-609'], ['ar', 594, 372, 'l'], ['hx', 868, 360, 'E-609', 'bl'], ['t', 742, 344, 'Pool cooler', 13], ['L', '992,360 885,360', 'n', 'TV-609'], ['cv', 944, 360, 'TV-609', 'b'], ['c', 844, 272, 'TIC-602'],
    ['crv', 6, 410, 330, 188, 'sf-inj'], ['crv', 346, 410, 330, 188, 'sf-pool'], ['brs', 686, 410, 306, 188, 'sf-lim'],
  ];
})();
