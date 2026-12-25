/* Halden: the drawings of the cycle gas loop, the ethylene oxide recovery, the glycol distillation and the utilities.
   The graphs use the same equations as the units (units.js). */
(() => {
  const cl = PL.clamp, g = id => PL.get(id), D = CHEM.D, on = (S, k) => S.pmp[k].run, r = (v, k = 1) => Math.round(v * k), CO2 = 44.01, EO = 44.05;
  const hrs = h => h >= 1 ? `${Math.floor(h)} h ${String(Math.round(h % 1 * 60)).padStart(2, '0')} min` : h * 60 >= 2 ? `${Math.round(h * 60)} min` : `${Math.max(1, Math.round(h * 3600))} s`;
  const two = (x, y1, y2, a, b, m, k) => [['L', `${x - 28},${y1} ${x - 28},${y2} ${x - 15},${y2}`, m, k], ['L', `${x + 15},${y2} ${x + 28},${y2} ${x + 28},${y1}`, m, k], ['pump', x, y1, a], ['pump', x, y2, b]]; // a pump in the line at y1 and its spare at y2

  // ================= cycle gas: recycle compressor and carbon dioxide removal
  Schem.smap['K-301'] = { tag: 'XI-302', t: 'K-301: head (%) against flow (%)', m0: 0.25, rpm: [[0.8, '76 %'], [0.9, '86 %'], [1, '95 %']], now: S => ({ run: on(S, 'K-301'), n: S.u.cyc.spd / 0.95, m: g('XI-302') / 100, set: S.ctl['UIC-302'].mode === 'MAN' ? 0 : S.ctl['UIC-302'].sp / 100, lo: 0.1 }) };
  const made = S => 2 * (S.u.rx.r2 + S.u.rx.r3) * CO2 / 1000;
  const rem = (S, st) => { const u = S.u.cyc, G = S.u.gas, L = g('FI-312'), nG = g('FI-310') * 1000 / G.MW; if (L < 50 || nG < 100) return 0; const psi = cl(0.25 + 0.3 * (1 - Math.min(st / 20 / (L / 1100), 1.6)), 0.1, 0.65); return nG * G.y.C * (1 - Math.exp(-u.NTU0 * Math.sqrt(L / 1100) * Math.exp(-3.5 * (psi - 0.25)) * (1 - 0.65 * u.foam) * (nG / D.slip) ** -0.3)) * CO2 / 1000; };
  Schem.crv['cy-reg'] = { tag: 'FI-316', t: 'CO₂ removed (t/h) against steam (t/h)', x: [0, 40, [10, 20, 30]], y: [0, 30, [0, 10, 20]], bad: [],
    cur: [['cu', S => `${r(g('FI-312'), 0.05)}/${r(g('FI-310'), 0.1)}/${r(S.u.gas.y.C, 2000)}/${r(S.u.cyc.foam, 20)}`, (x, S) => rem(S, x)], ['cu f', S => r(made(S), 5), (x, S) => made(S)]], now: () => [g('FI-313'), g('FI-316')], al: S => g('AI-308') > 3.5, off: S => on(S, 'P-312A') || on(S, 'P-312B') ? '' : 'No carbonate pump runs', leg: [['cu', 'Removed'], ['cu f', 'Made']] };
  Schem.brs['cy-gas'] = { tag: 'AI-308', t: 'What builds up in the loop gas', max: 112, rows: [['CO₂', '#c08adf', () => g('AI-308') / 3.5 * 100, () => `${g('AI-308').toFixed(2)}, alarm 3.5 %`, 100], ['Argon', '#7fd0ff', () => g('AI-306') / 6.5 * 100, () => `${g('AI-306').toFixed(2)}, alarm 6.5 %`, 100], ['Ethane', '#3ecf9e', () => g('AI-307') / 0.9 * 100, () => `${g('AI-307').toFixed(2)}, alarm 0.9 %`, 100], ['CO₂ left in the carbonate', '#d99a4a', () => g('XI-319') / 0.36 * 100, () => `${g('XI-319').toFixed(3)}, alarm 0.36`, 100]],
    foot: S => { const d = made(S) - g('FI-316'); return g('AI-308') > 3.5 ? ['CO₂ is too high: the catalyst suffers', 'al'] : d > 1.5 ? [`CO₂ builds up by ${d.toFixed(1)} t/h`, 'al'] : d < -1.5 ? ['CO₂ is coming down', ''] : ['As much CO₂ goes out as is made', '']; } };
  PL.U.cyc.main = [480, 60, 372, 340, 220]; PL.U.cyc.graph = [6, 410, 330, 188];
  PL.U.cyc.g = [
    ['go', 86, 24, 'eor', 'From EO absorber'], ['L', '163,24 362,24 362,100', 'g', 'FI-301'], ['trn', 130, 150, 'K-301', 'st', 'Steam turbine'], ['L', '442,100 442,68 870,68', 'g', 'FI-301'], ['go', 925, 68, 'mix', 'To mixing'],
    ['L', '442,68 362,68', 'g', 'FV-302&K-301'], ['cv', 402, 68, 'FV-302', 'b'], ['c', 470, 4, 'UIC-302'], ['t', 8, 76, 'Steam', 13], ['L', '6,84 174,84 174,116', 's', 'JI-304'], ['cv', 100, 84, 'SV-301'],
    ['c', 200, 40, 'FIC-301'], ['v', 144, 218, 'SI-301'], ['v', 6, 130, 'JI-304'], ['v', 276, 218, 'XI-302'], ['v', 6, 218, 'PDI-303'],
    ['L', '800,68 800,24 876,24', 'f', 'FI-305'], ['cv', 838, 24, 'FV-305', 'b'], ['ar', 880, 24, 'r'], ['t', 890, 29, 'To boiler fuel', 13], ['c', 640, 4, 'FIC-305'],
    ['L', '500,68 500,310 524,310', 'g', 'FI-310'], ['cv', 500, 244, 'FV-310', 'r', 's'], ['col', 524, 130, 60, 210, 'C-310', 'LI-317'], ['L', '554,130 554,68', 'g', 'FI-310'], ['t', 564, 112, 'Absorber', 13], ['c', 344, 268, 'FIC-310'], ['c', 344, 334, 'LIC-317'], ['v', 212, 268, 'PDI-318'], ['v', 212, 312, 'AI-314'],
    ['col', 786, 130, 60, 210, 'C-311'], ['t', 852, 158, 'Regenerator', 13], ['L', '816,340 816,366 606,366 606,170 584,170', 'a', 'FI-312'], ...two(706, 366, 312, 'P-312A', 'P-312B', 'a', 'P-312B'), ['cv', 606, 214, 'FV-312', 'l', 's'], ['c', 634, 86, 'FIC-312'],
    ['L', '584,262 762,262 762,180 786,180', 'a', 'FI-312'], ['cv', 690, 262, 'LV-317', 'b'], ['L', '816,130 816,110 880,110', 'a', 'FI-316'], ['ar', 884, 110, 'r'], ['t', 894, 115, 'CO₂ vent', 13],
    ['v', 866, 176, 'FI-316'], ['v', 866, 220, 'XI-319'], ['L', '992,304 846,304', 's', 'FI-313'], ['cv', 926, 304, 'FV-313', 'b'], ['c', 844, 336, 'FIC-313'], ['t', 966, 296, 'Steam', 13],
    ['v', 6, 268, 'AI-308'], ['v', 6, 312, 'AI-306'], ['v', 6, 356, 'AI-307'], ['t', 138, 293, 'CO₂', 13], ['t', 138, 337, 'argon', 13], ['t', 138, 381, 'ethane', 13],
    ['smap', 6, 410, 330, 188, 'K-301'], ['brs', 346, 410, 330, 188, 'cy-gas'], ['crv', 686, 410, 306, 188, 'cy-reg'],
  ];

  // ================= ethylene oxide recovery
  Schem.crv['eo-abs'] = { tag: 'AI-403', t: 'EO lost (ppm) against wash water (m³/h)', x: [600, 1800, [900, 1200, 1500]], y: [0, 400, [0, 100, 200, 300]], bad: [[600, 300, 1800, 400]], lim: [[600, 100, 1800, 100, 'o']],
    cur: [['cu', S => `${r(S.u.gas.FC / D.FC, 50)}/${r(g('TI-402'), 4)}/${r(S.u.eor.res, 0.1)}/${r(S.u.rx.r1, 0.2)}`, (x, S) => { const u = S.u.eor, F = S.u.gas.FC; if (F < 5000) return null; const N = 7.6 * (x / 1400) / (F / D.FC) / Math.exp(0.045 * (g('TI-402') - 32)) * cl(1 - 0.0012 * (u.res - 30), 0.2, 1.2); return ((S.u.rx.r1 + 0.5 * u.slip) * Math.exp(-N) + 0.0003 * x * u.res / EO) / F * 1e6; }]],
    now: () => [g('FI-401'), g('AI-403')], al: () => g('AI-403') > 100, off: S => on(S, 'P-401A') || on(S, 'P-401B') ? '' : 'No wash water pump runs', leg: [['cu', 'This gas and water'], ['lim o', 'Alarm']] };
  Schem.crv['eo-str'] = { tag: 'AI-405', t: 'EO left in the water (ppm) against steam (t/h)', x: [20, 100, [40, 60, 80]], y: [0, 240, [0, 60, 120, 180]], bad: [], lim: [[20, 120, 100, 120, 'o']],
    cur: [['cu', () => r(g('FI-401'), 0.05), x => cl(30 * Math.exp(-4 * (x / 60 / (Math.max(g('FI-401'), 50) / 1400) - 1)), 2, 3000)]], now: () => [g('FI-404'), g('AI-405')], al: () => g('AI-405') > 120, leg: [['cu', 'This much water'], ['lim o', 'Alarm']] };
  Schem.brs['eo-prd'] = { tag: 'XI-415', t: 'Where the ethylene oxide goes', max: 112, rows: [['Out of the stripper', '#ffd35c', () => g('FI-408') / 0.6, () => `${g('FI-408').toFixed(1)} t/h`], ['Pure EO to storage', '#3ecf9e', () => g('FI-412') / 0.6, () => `${g('FI-412').toFixed(1)} t/h`], ['To the glycol reactor', '#7fd0ff', () => g('FI-413') / 0.6, () => `${g('FI-413').toFixed(1)} t/h`], ['C-403 vapour load', '#c08adf', () => g('XI-415') / 0.88, () => `${g('XI-415').toFixed(0)}, floods above 88 %`, 100]],
    foot: () => g('XI-415') > 88 ? ['C-403 floods: ease the steam', 'al'] : g('AI-410') < 99.95 ? [`Pure EO is off spec: ${g('AI-410').toFixed(3)} %`, 'al'] : [`Pure EO on spec: ${g('AI-410').toFixed(3)} %`, ''] };
  PL.U.eor.main = [196, 24, 380, 370, 220]; PL.U.eor.graph = [6, 410, 330, 188];
  PL.U.eor.g = [
    ['go', 100, 24, 'rx', 'From reactor'], ['L', '100,38 100,310 200,310', 'g', 'FI-408'], ['hx', 100, 180, 'E-401'], ['t', 122, 184, 'Gas cooler', 13], ['col', 200, 60, 72, 290, 'C-401', 'LI-407'], ['t', 112, 72, 'EO absorber', 13],
    ['L', '236,60 236,22 330,22', 'g', 'K-301'], ['go', 380, 22, 'cyc', 'To K-301'], ['v', 288, 44, 'AI-403'], ['ld', 296, 44, 296, 24],
    ['L', '470,362 470,100 272,100', 'w', 'FI-401'], ['hx', 470, 160, 'E-402'], ['L', '566,160 487,160', 'w', 'FI-401'], ['cv', 526, 160, 'TV-402', 't'], ['t', 540, 178, 'CW', 13], ['cv', 470, 240, 'FV-401', 'r'], ['c', 286, 112, 'TIC-402'], ['c', 286, 176, 'FIC-401'],
    ['L', '236,350 236,384 446,384 446,56 556,56 556,100 580,100', 'w', 'LV-407'], ['cv', 350, 384, 'LV-407'], ['c', 286, 288, 'LIC-407'], ['t', 252, 378, 'Rich water', 13],
    ['col', 580, 70, 56, 264, 'C-402'], ['t', 516, 48, 'EO stripper', 13], ['L', '608,334 608,362 470,362', 'w', 'FI-401'], ...two(538, 362, 306, 'P-401A', 'P-401B', 'w', 'P-401B'),
    ['L', '764,308 636,308', 's', 'FI-404'], ['cv', 706, 308, 'FV-404', 'b'], ['c', 642, 338, 'FIC-404'], ['t', 728, 300, 'Steam', 13],
    ['L', '608,70 608,26 778,26 778,150 792,150', 'p', 'FI-408'], ['v', 644, 40, 'FI-408'], ['ld', 700, 40, 700, 28], ['v', 644, 96, 'PDI-411'], ['v', 644, 140, 'XI-415'], ['v', 644, 188, 'TI-406'], ['v', 644, 232, 'AI-405'],
    ['col', 792, 44, 52, 286, 'C-403'], ['L', '844,72 924,72 924,34', 'p', 'FI-412'], ['cv', 886, 72, 'FV-412', 'b'], ['go', 906, 20, 'utl', 'Pure EO to storage'], ['c', 850, 102, 'FIC-412'], ['v', 868, 164, 'AI-410'],
    ['L', '996,240 844,240', 's', 'FI-414'], ['cv', 916, 240, 'FV-414', 'b'], ['c', 850, 270, 'FIC-414'], ['v', 868, 332, 'FI-413'], ['L', '818,330 818,386 852,386', 'p', 'FI-413'], ['go', 902, 386, 'gly', 'To glycol'],
    ['crv', 6, 410, 330, 188, 'eo-abs'], ['crv', 346, 410, 330, 188, 'eo-str'], ['brs', 686, 410, 306, 188, 'eo-prd'],
  ];

  // ================= glycol distillation
  const Wf = S => Math.max(0, g('FI-502') - S.u.gly.wc), Gf = S => S.u.gly.gm + S.u.gly.gd + S.u.gly.gt + S.u.gly.eoLeft;
  Schem.crv['ds-evp'] = { tag: 'AI-603', t: 'Glycol out (%) against steam (t/h)', x: [40, 120, [60, 80, 100]], y: [40, 100, [50, 60, 70, 80, 90]], bad: [], lim: [[40, 75, 120, 75, 'o'], [40, 93, 120, 93, 'o']],
    cur: [['cu', S => `${r(Wf(S))}/${r(Gf(S), 2)}/${r(S.u.dst.econ, 50)}`, (x, S) => { const w = Wf(S), G = Gf(S); return G < 0.5 ? null : 100 * G / (G + Math.max(0.3, w - Math.min(x * S.u.dst.econ, Math.max(0, w - 0.1 * G)))); }]], now: () => [g('FI-601'), g('AI-603')], al: () => g('AI-603') < 75 || g('AI-603') > 93, leg: [['cu', 'This feed'], ['lim o', 'Alarms']] };
  Schem.crv['ds-btm'] = { tag: 'TI-609', t: 'Column bottom (°C) against vacuum (mbar)', x: [40, 260, [100, 150, 200]], y: [140, 210, [150, 165, 180, 195]], bad: [[40, 192, 260, 210]], lim: [[40, 175, 260, 175, 'o']], txt: [[46, 201, 'Steam is shut off']],
    cur: [['cu', () => r(g('FI-606'), 2), x => 128 + 0.33 * x + 0.4 * (g('FI-606') - 25)]], now: () => [g('PI-605'), g('TI-609')], al: () => g('TI-609') > 175, leg: [['cu', 'This much steam'], ['lim o', 'Alarm']] };
  const ppm = () => (100 - g('AI-607')) * 1e4;
  Schem.brs['ds-prd'] = { tag: 'AI-607', t: 'Is the product fibre grade?', max: 112, rows: [['Impurities in the MEG', '#c08adf', () => ppm() / 10, () => `${r(ppm())} of 1000 ppm`, 100], ['UV light it holds back', '#7fd0ff', () => (100 - g('XI-608')) / 0.2, () => `${(100 - g('XI-608')).toFixed(1)} of 20 %`, 100], ['Water in the crude glycol', '#4a9ae0', () => g('AI-604') / 0.003, () => `${g('AI-604').toFixed(2)} of 0.3 %`, 100], ['Heat lost to fouling', '#d99a4a', () => (2.65 - g('XI-618')) / 0.0065, () => `economy ${g('XI-618').toFixed(2)}, alarm 2.0`, 100]],
    foot: () => ppm() > 1000 ? ['Off spec: too many impurities', 'al'] : g('XI-608') < 80 ? ['Off spec: too yellow for polyester', 'al'] : g('TI-609') > 175 ? ['The bottom is so hot that MEG cracks', 'al'] : ['On spec', ''] };
  PL.U.dst.main = [470, 10, 372, 350, 220]; PL.U.dst.graph = [6, 410, 330, 188];
  PL.U.dst.g = [
    ['t', 8, 32, 'Steam', 13], ['L', '6,40 160,40 160,160 172,160', 's', 'FI-601'], ['cv', 86, 40, 'FV-601'], ['c', 6, 62, 'FIC-601'], ['c', 6, 126, 'AIC-603'], ['v', 6, 190, 'XI-618'], ['v', 6, 236, 'XI-602'], ['v', 6, 284, 'FI-614'],
    ['go', 98, 380, 'gly', 'From glycol reactor'], ['L', '146,366 146,264 158,264 158,226 172,226', 'o', 'AI-603'],
    ['col', 172, 70, 46, 180, 'E-601'], ['col', 254, 70, 46, 180, 'E-602'], ['col', 336, 70, 46, 180, 'E-603'], ['t', 184, 34, 'Three effects: steam works three times', 13],
    ['L', '195,70 195,50 236,50 236,160 254,160', 's', 'XI-602'], ['L', '277,70 277,50 318,50 318,160 336,160', 's', 'XI-602'], ['L', '359,70 359,50 432,50 432,93', 's', 'XI-602'],
    ['L', '195,250 195,270 238,270 238,226 254,226', 'o', 'AI-603'], ['L', '277,250 277,270 320,270 320,226 336,226', 'o', 'AI-603'], ['L', '359,250 359,274 488,274 488,120 506,120', 'o', 'AI-603'],
    ['hx', 432, 110, 'E-607'], ['L', '432,127 432,296', 'w', 'XI-602'], ['ntk', 394, 296, 78, 94, 'LI-613', 'T-613', 'T-613'], ['c', 240, 284, 'LIC-613'], ['L', '196,376 394,376', 'w', 'FI-614'], ['cv', 346, 376, 'LV-613', 'b'], ['t', 200, 368, 'Pure water', 13],
    ['L', '472,376 500,376', 'w'], ['go', 573, 376, 'gly', 'Water to glycol'],
    ['col', 506, 70, 46, 160, 'C-604'], ['t', 482, 28, 'Drying', 13], ['L', '529,70 529,50 432,50', 's', 'AI-603'], ['L', '529,230 529,258 640,258 640,240 654,240', 'o', 'AI-604'], ['v', 506, 268, 'AI-604'], ['v', 506, 312, 'TI-609'], ['ld', 632, 332, 664, 332, 664, 322],
    ['col', 654, 72, 60, 262, 'C-605'], ['L', '684,72 684,40 621,40', 'g', 'PI-605'], ['hx', 604, 40, 'E-605', 'u'], ['L', '684,40 836,40', 'g', 'PI-605'], ['cv', 748, 40, 'PV-605'], ['ar', 840, 40, 'r'], ['t', 850, 45, 'Steam ejectors', 13], ['c', 738, 62, 'PIC-605'],
    ['L', '604,57 604,82 588,82 588,120 654,120', 'o', 'FI-616'], ...two(616, 120, 176, 'P-606A', 'P-606B', 'o', 'P-606B'),
    ['L', '714,140 980,140', 'p', 'FI-616'], ['ar', 984, 140, 'r'], ['t', 896, 131, 'Pure glycol', 13], ['v', 724, 150, 'FI-616'], ['v', 860, 150, 'AI-607'], ['v', 860, 194, 'XI-608'], ['t', 726, 212, 'Vacuum lets it boil', 13], ['t', 726, 229, 'far below 197 °C', 13],
    ['L', '990,274 714,274', 's', 'FI-606'], ['cv', 800, 274, 'FV-606', 'b'], ['t', 950, 266, 'Steam', 13], ['c', 728, 304, 'FIC-606'], ['L', '684,334 684,382 770,382', 'o', 'FI-617'], ['ar', 774, 382, 'r'], ['t', 784, 387, 'Heavier glycols', 13], ['v', 884, 330, 'FI-617'],
    ['crv', 6, 410, 330, 188, 'ds-evp'], ['crv', 346, 410, 330, 188, 'ds-btm'], ['brs', 686, 410, 306, 188, 'ds-prd'],
  ];

  // ================= utilities: steam, cooling water and the ethylene oxide tank
  const users = () => g('FI-703'), net = () => g('FI-704') + g('FI-702') - g('FI-703');
  Schem.brs['cu-stm'] = { tag: 'PI-701', t: 'Steam header (t/h)', max: 300, rows: [['The reactor makes', '#ff9a5c', () => g('FI-704')], ['The boiler makes', '#ffd35c', () => g('FI-702')], ['The boiler could make', '#8a7a3a', S => S.u.utl.boiler === 'run' ? 260 : 0], ['Users take', '#7fd0ff', users]].map(([t, c, f]) => [t, c, f, S => `${r(f(S))}`]),
    foot: S => { const P = g('PI-701'), n = net(); if (P < 10) return [`Header at ${P.toFixed(1)} barg: too low`, 'al']; if (P > 13.6) return [`Header at ${P.toFixed(1)} barg: too high`, 'al']; if (Math.abs(n) < 4) return [`Header steady at ${P.toFixed(1)} barg`, '']; const t = (n > 0 ? 13.6 - P : P - 10) * 300 / Math.abs(n) / 3600; return [`Pressure ${n > 0 ? 'rises' : 'falls'}: alarm in ${hrs(t)}`, 'al']; } };
  const heat = (S, T) => { const u = S.u.utl, hp = S.u.eor ? g('FI-412') : 15, M = Math.max(1, g('LI-720') * 0.8); return Math.max(0, hp / 3.6 * 1.95 * (g('TI-711') + 5 - T)) + (u.deluge ? -1.5 * (T - 8) - 12 : 1.2 * (15 - T)) + 0.5 * (1 + u.cont) * 2 ** ((T - 6) / 9) * M / 40; };
  const cool = S => ((on(S, 'K-723A') ? 1 : 0) + (on(S, 'K-723B') ? 1 : 0)) * 300 * (0.6 + 0.4 * Math.min(S.u.utl.cwf, 1));
  Schem.crv['cu-eo'] = { tag: 'TI-722', t: 'EO tank: heat (kW) against temperature (°C)', x: [-5, 60, [0, 15, 30, 45]], y: [0, 600, [0, 150, 300, 450]], bad: [],
    cur: [['cu', S => `${r(g('FI-412'), 2)}/${r(g('LI-720'), 0.5)}/${r(S.u.utl.cont, 5)}/${S.u.utl.deluge}/${r(g('TI-711'))}`, (x, S) => Math.max(0, heat(S, x))], ['cu f', S => r(cool(S), 0.2), (x, S) => cool(S)]], now: S => [g('TI-722'), Math.max(0, heat(S, g('TI-722')))], al: S => g('TI-722') > 12 || heat(S, g('TI-722')) > cool(S), leg: [['cu', 'Heat coming in'], ['cu f', 'Chillers']] };
  Schem.crv['cu-vap'] = { tag: 'XI-725', t: 'EO in the tank vapour (%) against °C', x: [-5, 40, [0, 10, 20, 30]], y: [0, 80, [0, 20, 40, 60]], bad: [[-5, 55, 40, 80]], lim: [[-5, 45, 40, 45, 'o']], txt: [[-4, 71, 'Can explode without air']],
    cur: [['cu', S => r(S.u.utl.pN2, 50), (x, S) => { const v = CHEM.evp(x); return 100 * v / (S.u.utl.pN2 + v); }]], now: () => [g('TI-722'), g('XI-725')], al: () => g('XI-725') > 45, leg: [['cu', 'This nitrogen'], ['lim o', 'Alarm']] };
  Schem.fan['CT-710'] = () => cl(g('FI-710') / 19000, 0, 1);
  PL.U.utl.main = [642, 20, 372, 374, 220]; PL.U.utl.graph = [346, 410, 330, 188];
  const cwp = (x, k) => [['L', `${x - 26},386 ${x - 26},340 ${x - 15},340`, 'w', k], ['L', `${x + 15},340 ${x + 26},340 ${x + 26},296`, 'w', k], ['pump', x, 340, k]];
  PL.U.utl.g = [
    ['v', 14, 26, 'FI-704'], ['go', 78, 84, 'rx', 'Reactor steam'], ['L', '144,84 470,84 470,120', 's', 'PI-701'], ['ar', 470, 124, 'd'], ['t', 410, 116, 'To users', 13], ['L', '330,84 330,40 420,40', 's', 'PV-703'], ['cv', 376, 40, 'PV-703', 'b'], ['ar', 424, 40, 'r'], ['t', 434, 45, 'Vent', 13],
    ['boiler', 164, 136, 146, 80, 'B-701'], ['L', '237,136 237,84', 's', 'FI-702'], ['v', 180, 14, 'FI-702'], ['ld', 237, 54, 237, 84], ['c', 324, 134, 'PIC-703'], ['v', 324, 198, 'FI-703'],
    ['t', 8, 184, 'Fuel gas', 13], ['L', '6,192 164,192', 'f', 'FI-705'], ['cv', 110, 192, 'FV-701', 'b'], ['c', 6, 106, 'PIC-701'], ['v', 6, 222, 'FI-705'],
    ['cct', 18, 302, 140, 60, 'CT-710', 'CT-710', 3], ['L', '162,354 182,354 182,386 356,386', 'w', 'FI-710'], ...cwp(232, 'P-710A'), ...cwp(307, 'P-710B'), ...cwp(382, 'P-710C'), ['L', '258,296 470,296', 'w', 'FI-710'], ['ar', 474, 296, 'r'], ['t', 424, 288, 'To users', 13],
    ['L', '474,264 178,264 178,318 158,318', 'o', 'FI-710'], ['t', 340, 257, 'Back from the users', 13], ['v', 416, 306, 'TI-711'], ['v', 416, 350, 'FI-710'],
    ['go', 790, 20, 'eor', 'Pure EO from C-403'], ['L', '740,34 740,90', 'p', 'FI-412'], ['ntk', 640, 90, 140, 140, 'LI-720', 'T-720', 'T-720', 'Ethylene oxide'],
    ['L', '660,90 660,52 570,52', 'f', 'FI-728'], ['cv', 620, 52, 'PV-727', 'b'], ['ar', 566, 52, 'l'], ['t', 500, 57, 'Scrubber', 13], ['c', 486, 86, 'PIC-727'], ['v', 474, 4, 'FI-728'],
    ['t', 490, 220, 'N₂', 13], ['L', '486,202 640,202', 'n', 'FV-726'], ['cv', 590, 202, 'FV-726', 'b'], ['v', 486, 148, 'PI-712'], ['c', 486, 234, 'PIC-726'],
    ['L', '780,120 962,120', 'p', 'FI-721'], ['cv', 822, 120, 'FV-721', 'b'], ['ar', 966, 120, 'r'], ['t', 880, 112, 'To derivatives', 13], ['c', 848, 40, 'LIC-720'], ['v', 868, 128, 'FI-721'],
    ['L', '780,200 860,200', 'a', 'JI-727'], ['cv', 822, 200, 'TV-722', 't'], ['comp', 884, 200, 'K-723A'], ['L', '848,200 848,274 860,274', 'a', 'K-723B'], ['comp', 884, 274, 'K-723B'], ['L', '908,274 936,274 936,200', 'a', 'K-723B'], ['L', '908,200 972,200', 'a', 'JI-727'], ['ar', 976, 200, 'r'], ['t', 946, 192, 'Heat', 13],
    ['c', 672, 242, 'TIC-722'], ['v', 672, 306, 'JI-727'], ['v', 672, 350, 'XI-726'], ['v', 804, 325, 'XI-725', 'n'], ['v', 804, 368, 'FI-FLR', 'n'], ['stack', 962, 338], ['t', 946, 404, 'Flare', 13],
    ['brs', 6, 410, 330, 188, 'cu-stm'], ['crv', 346, 410, 330, 188, 'cu-eo'], ['crv', 686, 410, 306, 188, 'cu-vap'],
  ];
})();
