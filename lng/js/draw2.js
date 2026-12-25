/* Kestrel Bay: the inlet, the gas treating and the LNG storage drawings. The graphs use the same equations as the units (units.js). */
(() => {
  const cl = PL.clamp, g = id => PL.get(id), pos = (S, id) => S.vlv[id].pos / 100, run = (S, ...a) => a.filter(p => S.pmp[p].run).length, n0 = (f, u) => () => `${Math.round(f())} ${u}`;
  const hrs = h => h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${Math.floor(h)} h ${String(Math.round(h % 1 * 60)).padStart(2, '0')} min` : `${Math.max(1, Math.round(h * 60))} min`;

  // ================= inlet reception
  const supply = S => S.u.inl.sup * cl(1 + 0.05 * (74 - g('PI-101')), 0, 1.25) * cl((92 - g('PI-101')) / 4, 0, 1);
  Schem.crv['in-gas'] = { tag: 'FI-101', t: 'Gas in (kNm³/h) against valve PV-104 (%)', x: [0, 100, [25, 50, 75]], y: [0, 1200, [0, 300, 600, 900]], bad: [], lim: [[0, 300, 100, 300, 'o']],
    cur: [['cu', () => Math.round(g('PI-101') * 2 - g('PI-104') * 2), x => 14.5 * x * Math.sqrt(Math.max(0, g('PI-101') - g('PI-104')) / 12)]], now: S => [S.vlv['PV-104'].pos, g('FI-101')], al: () => g('FI-101') < 300, off: S => S.vlv['XV-101'].pos < 5 ? 'XV-101 is shut' : '', leg: [['cu', 'At this pressure'], ['lim o', 'Alarm']] };
  Schem.brs['in-bal'] = { tag: 'PI-101', t: 'Gas balance (kNm³/h)', max: 1100, rows: [['Offshore sends', '#4f8fd6', supply, S => `${Math.round(supply(S))}`], ['Into the plant', '#3ecf9e', () => g('FI-101'), () => `${Math.round(g('FI-101'))}`], ['To the cold box', '#7fd0ff', () => g('FI-301'), () => `${Math.round(g('FI-301'))}`], ['To the flare', '#ff9a3c', S => S.u.inl.flare, S => `${Math.round(S.u.inl.flare)}`]],
    foot: S => { const d = (supply(S) - g('FI-101')) / 12000 * 60, P = g('PI-101'); if (Math.abs(d) < 0.02) return ['The pipeline holds its pressure', '']; const t = (d > 0 ? 88 - P : P - 58) / Math.abs(d); return t <= 0 ? [`The pipeline is ${d > 0 ? 'over' : 'under'}pressured`, 'al'] : [`Pipeline ${d > 0 ? 'fills' : 'empties'}: alarm in ${hrs(t / 60)}`, t < 30 ? 'al' : '']; } };
  const Lin = S => g('FI-101') * 0.05 + (S.u.inl.slug > 0 ? 1300 : 0);
  Schem.brs['in-liq'] = { tag: 'LI-102', t: 'Liquids: how close to a shutdown', max: 112, rows: [['Slug catcher', '#c9922e', () => g('LI-102') / 0.85, () => `${g('LI-102').toFixed(0)} of 85 %`, 100], ['Condensate pumps', '#5f9fe0', S => g('FI-103') / 2.35, () => `${g('FI-103').toFixed(0)} of 235 m³/h`, 100], ['Condensate tank', '#c9922e', () => g('LI-106') / 0.92, () => `${g('LI-106').toFixed(0)} of 92 %`, 100]],
    foot: S => { const n = Lin(S) - g('FI-103'), L = g('LI-102'); if (S.vlv['XV-101'].why) return ['Inlet shut on high level', 'al']; return Math.abs(n) < 12 ? ['Slug catcher holds its level', ''] : n > 0 ? [`Slug catcher full in ${hrs((85 - L) * 15 / n)}`, (85 - L) * 15 / n < 0.7 ? 'al' : ''] : [`Slug catcher is draining, ${Math.round(-n)} m³/h`, '']; } };
  PL.U.inl.main = [140, 6, 450, 380, 220, -70, 500]; PL.U.inl.graph = [6, 410, 330, 188];
  PL.U.inl.g = [
    ['t', 14, 66, 'From offshore field', 13], ['L', '14,110 150,110', 'g', 'FI-101'], ['xv', 66, 110, 'XV-101'], ['v', 14, 130, 'PI-101'], ['v', 14, 176, 'FI-101'],
    ['slug', 150, 70, 320, 150, 'LI-102', 'SC-102'],
    ['L', '470,96 556,96 556,72 700,72 700,96', 'g', 'FI-101'], ['cv', 606, 72, 'PV-104', 'b'], ['c', 472, 4, 'PIC-104'],
    ['L', '656,72 656,28 868,28', 'g', 'PV-105'], ['cv', 752, 28, 'PV-105', 'b'], ['ar', 872, 28, 'r'], ['t', 882, 33, 'To flare', 13], ['c', 844, 48, 'PIC-105'],
    ['col', 670, 96, 60, 170, 'V-107'], ['t', 646, 292, 'Mercury guard bed', 13], ['v', 750, 116, 'PI-104'], ['v', 750, 162, 'AI-107'], ['v', 750, 208, 'TI-105'],
    ['L', '700,266 700,276 938,276 938,300', 'g', 'FI-101'], ['go', 916, 314, 'agr', 'Acid gas removal'],
    ['L', '300,220 300,314 345,314', 'p', 'FI-103'], ['cv', 300, 262, 'LV-102'], ['c', 134, 246, 'LIC-102'], ['L', '316,314 316,374 345,374', 'p', 'P-103B'], ['pump', 360, 314, 'P-103A', 'u'], ['pump', 360, 374, 'P-103B', 'u'], ['L', '375,374 410,374 410,314', 'p', 'P-103B'],
    ['L', '375,314 500,314', 'p', 'FI-103'], ['v', 432, 240, 'FI-103'], ['ld', 486, 280, 486, 312], ['tank', 500, 290, 116, 110, 'LI-106', 'T-106'], ['v', 634, 312, 'LI-106'], ['L', '616,384 700,384', 'p', 'LI-106'], ['ar', 704, 384, 'r'], ['t', 714, 389, 'Condensate to export', 13],
    ['crv', 6, 410, 330, 188, 'in-gas'], ['brs', 346, 410, 330, 188, 'in-bal'], ['brs', 686, 410, 306, 188, 'in-liq'],
  ];

  // ================= acid gas removal and dryers
  const co2 = (x, F, L, foam) => cl(6 + 900 * Math.exp(-4 * x / Math.max(F * 0.7, 1)) * (L / 0.012) ** 1.5 * (1 + 4 * foam), 0, 200);
  Schem.crv['ag-co2'] = { tag: 'AI-202', t: 'CO₂ left in the gas (ppm) against amine (m³/h)', x: [250, 850, [400, 550, 700]], y: [0, 200, [0, 50, 100, 150]], bad: [[250, 80, 850, 200]], lim: [[250, 50, 850, 50, 'o']], txt: [[844, 184, 'Freezes in the cold box', 'end']],
    cur: [['cu f', () => Math.round(g('FI-201') / 5), x => co2(x, g('FI-201'), 0.012, 0)], ['cu', S => `${Math.round(g('FI-201') / 5)}/${Math.round(g('AI-212') * 2000)}/${Math.round(S.u.agr.foam * 50)}`, (x, S) => co2(x, g('FI-201'), g('AI-212'), S.u.agr.foam)]],
    now: () => [g('FI-203'), g('AI-202')], al: () => g('AI-202') > 50, off: S => !run(S, 'P-203A', 'P-203B') ? 'No amine pump runs' : g('FI-201') < 30 ? 'No gas flows' : '', leg: [['cu', 'This amine'], ['cu f', 'Clean, no foam']] };
  Schem.brs['ag-bed'] = { tag: 'XI-209', t: 'Dryer beds', max: 112, rows: [['Water in the bed on line', '#4a9ae0', () => g('XI-209'), () => `${g('XI-209').toFixed(0)} %, alarm 88`, 88], ['The other bed is dry again', '#ffd35c', () => g('XI-210'), () => `${g('XI-210').toFixed(0)} %`, 100], ['Heat to dry it', '#ff9a5c', () => g('TI-211') / 2.4 * 0.8, () => `${g('TI-211').toFixed(0)}, needs 240 °C`, 80], ['Water left in the gas', '#7fd0ff', () => g('AI-208') * 100, () => `${g('AI-208').toFixed(2)}, alarm 0.5 ppm`, 50]],
    foot: S => { const u = S.u.agr, T = g('TI-211'), F = g('FI-201') / 800, a = F > 0.05 ? Math.max(0, 0.8 - u.b) * 3000 / F / 3600 : 99, k = T >= 240 ? 1 : T >= 200 ? 0.3 : 0, b = u.r >= 1 ? 0 : k ? (1 - u.r) * 1500 / k / 3600 : 99; return u.hold && u.b > 0.7 ? ['The switching valve is stuck', 'al'] : !u.seq ? ['The sequence is off: switch the beds yourself', 'al'] : b > a + 0.02 ? ['The other bed will not be ready in time', 'al'] : a > 48 ? ['No gas flows', ''] : a <= 0 ? ['The beds switch now', ''] : [`The beds switch in ${hrs(a)}`, '']; } };
  Schem.crv['ag-reg'] = { tag: 'FI-207', t: 'Regenerator (°C) against hot oil (m³/h)', x: [0, 600, [150, 300, 450]], y: [90, 135, [100, 110, 120, 130]], bad: [], lim: [[0, 115, 600, 115, 'o']], txt: [[592, 93.5, 'Too cold: CO₂ stays in the amine', 'end']],
    cur: [['cu', () => `${Math.round(g('TI-705') / 2)}/${Math.round(g('FI-203') / 5)}`, x => 95 + 26 * Math.min(1.3, x * cl((g('TI-705') - 140) / 90, 0, 1.6) / 330 / Math.max(g('FI-203') / 560, 0.25))]], now: () => [g('FI-207'), g('TI-206')], al: () => g('TI-206') < 115, leg: [['cu', 'This much amine'], ['lim o', 'Alarm']] };
  PL.U.agr.main = [92, 6, 374, 390, 220]; PL.U.agr.graph = [6, 410, 330, 188];
  PL.U.agr.g = [
    ['go', 62, 22, 'inl', 'From inlet'], ['L', '58,36 58,290 110,290', 'g', 'FI-201'], ['v', 4, 354, 'FI-201'], ['ld', 58, 354, 58, 292],
    ['col', 110, 52, 72, 290, 'C-201', 'LI-205'], ['L', '146,52 146,18 762,18 762,56', 'g', 'FI-201'], ['v', 192, 28, 'AI-202'], ['t', 192, 232, 'Amine absorber', 13], ['v', 192, 172, 'PDI-204'],
    ['L', '146,342 146,386 620,386 620,337', 'a', 'FI-203'], ['cv', 400, 386, 'LV-205'], ['c', 192, 312, 'LIC-205'], ['L', '620,303 620,100 660,100', 'a', 'FI-203'], ['ar', 658, 100, 'r'], ['hx', 620, 320, 'E-204', 'n'], ['t', 652, 351, 'Heats the used amine', 13],
    ['col', 660, 60, 60, 240, 'C-202'], ['t', 590, 48, 'Regenerator', 13], ['L', '690,60 690,38 714,38', 'a', 'FI-203'], ['ar', 718, 38, 'r'], ['t', 726, 43, 'CO₂', 13],
    ['L', '690,300 690,320 637,320', 'a', 'FI-203'], ['L', '603,320 555,320', 'a', 'FI-203'], ['L', '555,320 570,320 570,262 555,262', 'a', 'P-203B'], ['L', '525,262 510,262 510,320 525,320', 'a', 'P-203B'], ['pump', 540, 320, 'P-203A'], ['pump', 540, 262, 'P-203B'],
    ['L', '525,320 457,320', 'a', 'FI-203'], ['hx', 440, 320, 'Cooler', 'n'], ['t', 418, 353, 'Cooler', 13], ['L', '423,320 352,320 352,80 182,80', 'a', 'FI-203'], ['L', '486,320 486,262 394,262 394,320', 'a', 'TV-213'], ['cv', 440, 262, 'TV-213', 'b'], ['c', 376, 173, 'TDIC-213'], ['v', 192, 88, 'TI-213'],
    ['cv', 352, 141, 'FV-203', 'l'], ['c', 376, 112, 'FIC-203'], ['v', 440, 34, 'AI-212', 'n'],
    ['col', 740, 56, 44, 130, 'D-209A', null, 'D-209'], ['col', 800, 56, 44, 130, 'D-209B', null, 'D-209'], ['L', '762,186 762,206 822,206 822,186', 'g', 'FI-201'], ['L', '792,206 792,236 836,236', 'g', 'FI-201'], ['go', 908, 236, 'liq', 'To liquefaction'], ['t', 786, 43, 'Dryers', 13],
    ['v', 862, 28, 'XI-209', 'n'], ['v', 862, 72, 'XI-210', 'n'], ['v', 862, 116, 'AI-208', 'n'], ['v', 862, 160, 'TI-211', 'n'], ['L', '900,212 834,212 834,190', 'o', 'TI-211'], ['ar', 834, 188, 'u'], ['t', 906, 217, 'Hot gas', 13],
    ['L', '992,280 720,280', 'o', 'FI-207'], ['ar', 726, 280, 'l'], ['cv', 780, 280, 'FV-207', 'b'], ['c', 826, 300, 'TIC-206'], ['t', 946, 274, 'Hot oil', 13],
    ['crv', 6, 410, 330, 188, 'ag-co2'], ['brs', 346, 410, 330, 188, 'ag-bed'], ['crv', 686, 410, 306, 188, 'ag-reg'],
  ];

  // ================= LNG storage
  const net = () => g('FI-504') - g('FI-505') - g('FI-506'), room = () => 100 * (0.2 + (200 - g('LI-501') - g('LI-502')) / 200);
  Schem.crv['tk-prs'] = { tag: 'PI-503', t: 'Tank pressure (mbarg) against vapour left over (t/h)', x: [-20, 40, [-10, 0, 10, 20, 30]], y: [0, 320, [0, 100, 200, 300]], bad: [[-20, 250, 40, 320], [-20, 0, 40, 25]], lim: [[-20, 210, 40, 210, 'o'], [-20, 50, 40, 50, 'o']], txt: [[-19, 288, 'Relief valves lift']],
    cur: [], now: () => [net(), g('PI-503')], al: () => g('PI-503') > 210 || g('PI-503') < 50, leg: [['lim o', 'Alarm']] };
  Schem.brs['tk-bog'] = { tag: 'FI-504', t: 'Boil-off (t/h)', max: 40, rows: [['Boils off the tanks', '#cfe6ff', () => g('FI-504')], ['Compressors take', '#3ecf6e', () => g('FI-505')], ['Compressors could take', '#2b7a49', S => 18 * run(S, 'K-503A', 'K-503B')], ['To the flare', '#ff9a3c', () => g('FI-506')]].map(([t, c, f]) => [t, c, f, S => f(S).toFixed(1)]),
    foot: () => { const d = net() / room() * 60, P = g('PI-503'); if (P > 210) return ['Pressure is above its alarm', 'al']; if (Math.abs(d) < 0.15) return ['In balance, the pressure holds', '']; const t = (d > 0 ? 210 - P : P - 50) / Math.abs(d); return [`Pressure ${d > 0 ? 'rises' : 'falls'}: alarm in ${hrs(Math.max(t, 0) / 60)}`, t < 20 ? 'al' : '']; } };
  const fill = (S, a) => { const o = pos(S, 'XV-501') + pos(S, 'XV-502'), s = pos(S, 'XV-511') + pos(S, 'XV-512'), k = a ? ['XV-502', 'XV-512'] : ['XV-501', 'XV-511']; return ((o ? g('FI-306') / 0.45 * pos(S, k[0]) / o : 0) - (s ? g('FI-508') * pos(S, k[1]) / s : 0)) / 1800; };
  Schem.brs['tk-lim'] = { tag: 'XI-507', t: 'The tanks: how close to the limit', max: 112, rows: [['Level T-501', '#5fb0ea', () => g('LI-501') / 0.95, () => `${g('LI-501').toFixed(1)} of 95 %`, 100], ['Level T-502', '#5fb0ea', () => g('LI-502') / 0.95, () => `${g('LI-502').toFixed(1)} of 95 %`, 100], ['Layers in T-501', '#c08adf', () => g('XI-507') * 20, () => `${g('XI-507').toFixed(1)} of 5 kg/m³`, 100]],
    foot: S => { if (g('XI-507') > 2.5) return ['T-501 is layered and can roll over', 'al']; const r = [fill(S, 0), fill(S, 1)], b = r.map((d, i) => { const L = g(i ? 'LI-502' : 'LI-501'); return d > 0.02 ? [(90 - L) / d, 'full', i] : d < -0.02 ? [(L - 8) / -d, 'empty', i] : null; }).filter(Boolean).sort((a, b) => a[0] - b[0])[0]; return !b ? ['Both levels hold', ''] : b[0] <= 0 ? [`T-50${b[2] + 1} is past its alarm`, 'al'] : [`T-50${b[2] + 1} is ${b[1]} in ${hrs(b[0])}`, b[0] < 1 ? 'al' : '']; } };
  PL.U.tnk.main = [330, 50, 300, 340, 220]; PL.U.tnk.graph = [6, 410, 330, 188];
  PL.U.tnk.g = [
    ['go', 77, 22, 'liq', 'LNG rundown'], ['L', '77,36 77,78 400,78', 'n', 'FI-306'], ['L', '110,78 110,122', 'n', 'XV-501'], ['xv', 110, 98, 'XV-501'], ['L', '400,78 400,122', 'n', 'XV-502'], ['xv', 400, 98, 'XV-502'],
    ['lngt', 40, 122, 230, 190, 'LI-501', 'T-501'], ['lngt', 330, 122, 230, 190, 'LI-502', 'T-502'], ['pump', 96, 264, 'P-501A', 'u'], ['pump', 386, 264, 'P-501B', 'u'],
    ['v', 40, 318, 'LI-501'], ['v', 200, 318, 'XI-507'], ['v', 338, 318, 'LI-502'], ['L', '183,312 183,390 690,390', 'n', 'FI-508'], ['xv', 252, 390, 'XV-511'], ['L', '500,312 500,390', 'n', 'XV-512'], ['xv', 500, 344, 'XV-512'], ['v', 604, 332, 'FI-508'], ['ld', 660, 372, 660, 388], ['go', 752, 390, 'jty', 'To the jetty'],
    ['L', '224,122 224,52 640,52', 'g', 'FI-504'], ['L', '514,122 514,52', 'g', 'FI-504'], ['v', 240, 4, 'PI-503'], ['v', 384, 4, 'FI-504'],
    ['L', '640,52 640,120 676,120', 'g', 'FI-505'], ['L', '640,120 640,204 676,204', 'g', 'K-503B'], ['comp', 700, 120, 'K-503A'], ['comp', 700, 204, 'K-503B'], ['L', '724,204 784,204 784,120', 'g', 'K-503B'], ['L', '724,120 784,120 784,162 884,162', 'g', 'FI-505'], ['cv', 832, 162, 'FV-505', 'b'], ['go', 940, 162, 'utl', 'Fuel gas'], ['c', 800, 200, 'PIC-503'], ['v', 800, 270, 'FI-505'],
    ['L', '640,52 640,24 880,24', 'g', 'PV-506'], ['cv', 716, 24, 'PV-506', 'b'], ['ar', 884, 24, 'r'], ['t', 894, 29, 'To flare', 13], ['c', 772, 44, 'PIC-506'], ['v', 926, 48, 'FI-506', 'n'],
    ['crv', 6, 410, 330, 188, 'tk-prs'], ['brs', 346, 410, 330, 188, 'tk-bog'], ['brs', 686, 410, 306, 188, 'tk-lim'],
  ];
})();
