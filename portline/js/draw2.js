/* Portline: the crude distillation, sour water, gas treating and oil regeneration drawings. The graphs use the same equations as the units (units.js). */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { ves, hot, lbl } = Schem.kit, get = PL.get, pos = (S, id) => S.vlv[id].pos / 100;
  const hrs = h => h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${Math.floor(h)} h ${String(Math.round(h % 1 * 60)).padStart(2, '0')} min` : `${Math.max(1, Math.round(h * 60))} min`;

  // ================= crude distillation
  Schem.crv['cd-skn'] = { tag: 'TI-202', t: 'Tube skin (°C) against firing (%)', x: [0, 100, [25, 50, 75]], y: [350, 650, [400, 500, 600]], bad: [[0, 580, 100, 650]], lim: [[0, 540, 100, 540, 'o']], txt: [[3, 618, 'Furnace trips']],
    cur: [['cu', () => `${Math.round(get('TI-201') / 3)}/${Math.round(get('FI-201') / 6)}`, x => get('TI-201') + 30 + 1.58 * x * Math.sqrt(300 / Math.max(get('FI-201'), 10))]],
    now: S => [S.vlv['FV-202'].pos * S.u.cdu.fuel, get('TI-202')], al: () => get('TI-202') > 540, off: S => S.u.cdu.bms === 'fire' ? '' : 'Furnace is not firing', leg: [['cu', 'At this coil flow']] };
  Schem.crv['cd-nap'] = { tag: 'AI-205', t: 'Naphtha end point against top (°C)', x: [115, 155, [125, 135, 145]], y: [130, 190, [140, 160, 180]], bad: [[115, 172, 155, 190], [115, 130, 155, 148]], txt: [[117, 181, 'Too heavy'], [153, 139, 'Too light', 'end']],
    cur: [['cu', S => S.u.cdu.light || 0, (x, S) => 160 + 1.4 * (x - 135) + 6 * (S.u.cdu.light || 0)]], now: () => [get('TI-204'), get('AI-205')], al: () => get('AI-205') > 172 || get('AI-205') < 148, off: () => get('TI-204') < 115 ? 'Column is not up to heat' : '', leg: [['cu', 'This crude']] };
  PL.U.cdu.main = [574, 30, 380, 340, 220, -12]; PL.U.cdu.graph = [6, 410, 264, 188];
  PL.U.cdu.g = [
    ['go', 72, 20, 'tt', 'Tank terminal'], ['L', '66,34 66,66', 'p', 'FI-120'], ['drum', 12, 66, 108, 50, 'LI-200', 'D-200'], ['v', 128, 64, 'LI-200'],
    ['L', '44,116 44,212 85,212', 'p', 'FI-201'], ['L', '44,212 44,290 85,290', 'p', 'P-201B'], ['pump', 100, 212, 'P-201A'], ['pump', 100, 290, 'P-201B'], ['L', '115,290 140,290', 'p', 'P-201B'], ['L', '115,212 140,212 140,376 360,376 360,298', 'p', 'FI-201'],
    ['cv', 240, 376, 'FV-201', 'b'], ['c', 170, 286, 'FIC-201'],
    ['furn', 330, 148, 140, 150, 'H-201'], ['v', 276, 58, 'TI-202'], ['L', '172,204 330,204', 'f', 'PI-203'], ['cv', 270, 204, 'FV-202', 'b'], ['t', 172, 196, 'Fuel gas', 13], ['v', 150, 236, 'PI-203'], ['ld', 182, 236, 182, 206], ['c', 166, 114, 'TIC-201'],
    ['blower', 448, 338, 'K-201'], ['L', '448,320 448,298', 'fg'], ['t', 474, 343, 'Air fan', 13],
    ['L', '440,148 440,112 540,112 540,400 574,400', 'p', 'FI-201'], ['v', 408, 62, 'TI-201'], ['v', 632, 34, 'TI-204'],
    ['col', 574, 60, 60, 440, 'C-201', 'LI-208'], ['L', '604,60 604,30 760,30 760,73', 'p', 'FI-204'], ['hx', 760, 90, 'E-202'], ['L', '760,107 760,150', 'p', 'FI-204'], ['drum', 720, 150, 110, 50, 'LI-206', 'D-201'],
    ['v', 838, 80, 'PI-207'], ['cv', 845, 60, 'FV-207'], ['L', '820,60 930,60 930,34', 'g', 'FI-212'], ['c', 838, 125, 'PIC-207'], ['L', '800,150 800,60 820,60', 'g', 'FI-212'],
    ['L', '758,200 758,250 720,250', 'p', 'FI-204'], ['pump', 705, 250, 'P-203'], ['L', '690,250 664,250 664,110 634,110', 'p', 'FI-204'], ['cv', 664, 190, 'FV-204', 'b', 's'], ['c', 650, 356, 'FIC-204'], ['c', 650, 292, 'TIC-204'],
    ['L', '800,200 800,240 900,240', 'p', 'FI-206'], ['ar', 904, 240, 'r'], ['cv', 830, 240, 'FV-206'], ['c', 838, 254, 'LIC-206'], ['t', 912, 244, 'Naphtha', 13], ['v', 838, 318, 'AI-205'],
    ['L', '634,430 650,430', 'p', 'FI-209'], ['v', 650, 420, 'FI-209'], ['L', '776,440 800,440', 'p', 'FI-209'], ['ar', 802, 440, 'r'], ['t', 808, 445, 'Kero', 13], ['L', '634,480 650,480', 'p', 'FI-210'], ['v', 650, 466, 'FI-210'], ['L', '776,486 800,486', 'p', 'FI-210'], ['ar', 802, 486, 'r'], ['t', 808, 491, 'Diesel', 13],
    ['L', '604,500 604,548 690,548', 'p', 'FI-208'], ['pump', 705, 548, 'P-208', 'u'], ['L', '720,548 900,548', 'p', 'FI-208'], ['ar', 902, 548, 'r'], ['cv', 880, 548, 'FV-208', 'l'], ['c', 856, 452, 'LIC-208'], ['t', 790, 580, 'Residue to storage', 13],
    ['L', '828,190 1008,190 1008,382 990,382', 'w', 'FI-211'], ['go', 930, 382, 'sws', 'Sour water'], ['go', 930, 20, 'agt', 'Off-gas'],
    ['crv', 6, 410, 264, 188, 'cd-skn'], ['crv', 278, 410, 264, 188, 'cd-nap'],
  ];

  // ================= the sour water stripper
  // ---- a kettle reboiler cut open: ktl x y w h id tag. Steam in the tubes boils the water around them, the vapour goes back to the column
  K.ktl = ves(([, x, y, w, h, id, tag], { G, N, i }) => { const a = x + w - 26, d = `M${x + 10} ${y}H${a - 16}L${a} ${y + h * 0.3}V${y + h}H${x + 10}Q${x} ${y + h} ${x} ${y + h - 10}V${y + 10}Q${x} ${y} ${x + 10} ${y}Z`, c = N + 'k' + i; let t = '', b = ''; for (let k = 0; k < 3; k++) t += `M${a} ${f1(y + h * 0.5 + k * h * 0.17)}H${x + 16}`; for (let k = 0; k < 12; k++) b += `<circle class="bub" cx="${f1(x + 18 + (k * 37) % (w - 62))}" cy="${y + h - 6}" r="${1.6 + k % 3 * 0.6}" style="animation-delay:${f1((k * 0.41) % 2.4)}s"/>`;
    return `<clipPath id="${c}"><path d="${d}"/></clipPath>` + hot(id, `<path class="eqp" ${G('h')} d="${d}"/><g clip-path="url(#${c})"><rect class="wtr" x="${x}" y="${f1(y + h * 0.36)}" width="${w}" height="${h}"/><g class="ktb" data-ktb="${tag}">${b}</g><path class="ktt" d="${t}"/><path class="fl s" data-flow="${tag}" d="${t}"/></g><rect class="eqp" x="${a}" y="${f1(y + h * 0.34)}" width="22" height="${f1(h * 0.62)}" rx="4"/><path class="edge" d="${d}"/>${lbl(x + (w - 26) / 2, y + h + 17, id)}`); });
  Schem.live.push((sc, S) => { sc.querySelectorAll('[data-ktb]').forEach(n => { const on = get(n.dataset.ktb) > 0.15; if (n._o !== on) { n._o = on; n.style.display = on ? '' : 'none'; } }); });
  Schem.crv['sw-h2s'] = { tag: 'AI-305', t: 'H₂S left (ppm) against bottom temperature (°C)', x: [100, 135, [110, 120, 130]], y: [0, 100, [0, 25, 50, 75]], bad: [[100, 30, 135, 100]], lim: [[100, 10, 135, 10, 'o']], txt: [[134, 88, 'Off spec', 'end']],
    cur: [['cu', () => 1, x => 2 + 400 * Math.exp(-(x - 100) / 4.5)]], now: () => [get('TI-304'), get('AI-305')], al: () => get('AI-305') > 10, leg: [['cu', 'Where it settles'], ['lim o', 'Alarm']] };
  Schem.crv['sw-tmp'] = { tag: 'TI-304', t: 'Bottom temperature (°C) against steam (kg per m³)', x: [0, 240, [60, 120, 180]], y: [80, 140, [90, 110, 130]], bad: [[0, 80, 240, 116]], txt: [[236, 87, 'Too cold to strip', 'end']],
    cur: [['cu', () => 1, x => 40 + 82 * cl(x / 160, 0, 1.25) ** 0.6]], now: () => [1000 * get('FI-303') / Math.max(get('FI-302'), 0.5), get('TI-304')], al: () => get('TI-304') < 116, off: () => get('FI-302') < 1 ? 'No feed to the column' : '', leg: [['cu', 'Reboiler in good order']] };
  const inT = () => get('FI-211') + 6, rate = f => () => `${f().toFixed(1)} m³/h`;
  Schem.brs['sw-bal'] = { tag: 'LI-301', t: 'Where the water goes', max: 30, rows: [['Into tank T-301', '#4f8fd6', inT, rate(inT)], ['To the stripper', '#7fb3e6', () => get('FI-302'), rate(() => get('FI-302'))], ['Clean water out', '#3ecf6e', () => get('FI-307'), rate(() => get('FI-307'))]],
    foot: () => { const n = inT() - get('FI-302'), L = get('LI-301'), h = n > 0 ? (80 - L) * 8 / n : (L - 10) * 8 / -n; return L > 80 ? ['T-301 is above its alarm', 'al'] : L < 10 ? ['T-301 is nearly empty', 'al'] : Math.abs(n) < 0.4 ? ['T-301 holds its level', ''] : [`T-301 is too ${n > 0 ? 'full' : 'low'} in ${hrs(h)}`, h < 2 ? 'al' : '']; } };
  PL.U.sws.main = [372, 8, 372, 390, 220]; PL.U.sws.graph = [6, 410, 330, 188];
  PL.U.sws.g = [
    ['go', 92, 22, 'cdu', 'From crude unit'], ['L', '92,36 92,72', 'w', 'FI-211'], ['tank', 18, 66, 126, 134, 'LI-301', 'T-301'], ['v', 152, 90, 'LI-301'],
    ['L', '56,200 56,262 95,262', 'w', 'FI-302'], ['L', '56,262 56,336 95,336', 'w', 'P-301B'], ['pump', 110, 262, 'P-301A'], ['pump', 110, 336, 'P-301B'], ['L', '125,336 158,336 158,262', 'w', 'P-301B'], ['L', '125,262 318,262 318,122 380,122', 'w', 'FI-302'],
    ['cv', 244, 262, 'FV-302', 't'], ['c', 170, 150, 'FIC-302'],
    ['col', 380, 44, 86, 306, 'C-301', 'LI-307'], ['L', '423,44 423,22 790,22', 'g', 'PI-306'], ['ar', 794, 22, 'r'], ['t', 804, 27, 'Acid gas to sulphur plant', 13], ['cv', 668, 22, 'PV-306', 'b'], ['v', 482, 34, 'PI-306'], ['c', 592, 82, 'PIC-306'],
    ['L', '466,210 566,210 566,240', 's', 'FI-303'], ['ar', 470, 210, 'l'], ['t', 482, 201, 'Vapour back', 13], ['v', 482, 139, 'TI-304'], ['ld', 482, 166, 474, 166, 474, 324, 466, 324],
    ['ktl', 502, 240, 156, 66, 'E-302', 'FI-303'], ['L', '466,292 502,292', 'w', 'FI-302'], ['L', '658,282 806,282', 's', 'FI-303'], ['ar', 664, 282, 'l'], ['cv', 708, 282, 'FV-303', 'b'], ['c', 592, 181, 'FIC-303'], ['t', 814, 287, 'Steam from the boiler', 13],
    ['L', '423,350 423,396 854,396', 'w', 'FI-307'], ['cv', 684, 396, 'FV-307', 't'], ['c', 482, 330, 'LIC-307'], ['v', 738, 332, 'FI-307'], ['ld', 760, 372, 760, 394], ['v', 868, 332, 'AI-305'], ['ld', 888, 372, 888, 382], ['go', 924, 396, 'wwt', 'Water treatment'],
    ['crv', 6, 410, 330, 188, 'sw-h2s'], ['crv', 346, 410, 330, 188, 'sw-tmp'], ['brs', 686, 410, 306, 188, 'sw-bal'],
  ];

  // ================= amine gas treating
  Schem.crv['ag-h2s'] = { tag: 'AI-408', t: 'H₂S left (ppm) against amine flow (m³/h)', x: [20, 70, [30, 40, 50, 60]], y: [0, 60, [0, 20, 40]], bad: [[20, 50, 70, 60]], lim: [[20, 10, 70, 10, 'o']],
    cur: [['cu', () => `${Math.round(get('FI-401') * 4)}/${Math.round(get('AI-412') * 1000)}`, x => 1 + 2e4 * Math.exp(-3.3 * x / Math.max(get('FI-401'), 1)) * (get('AI-412') / 0.04) ** 1.5]], now: () => [get('FI-407'), get('AI-408')], al: () => get('AI-408') > 10, off: S => S.pmp['K-401'].run ? '' : 'No gas, K-401 is stopped', leg: [['cu', 'This gas, no foam'], ['lim o', 'Alarm']] };
  { const rows = [['Low flow, surge', () => 12 / Math.max(get('FI-402'), 0.1), () => `${get('FI-402').toFixed(1)}, trips at 12`], ['Vibration', () => get('VI-403') / 11, () => `${get('VI-403').toFixed(1)}, trips at 11 mm/s`], ['Gas outlet', () => get('TI-406') / 121, () => `${get('TI-406').toFixed(0)}, trips at 121 °C`], ['Bearing', () => get('TI-405') / 105, () => `${get('TI-405').toFixed(0)}, trips at 105 °C`], ['Low oil pressure', () => 1.2 / Math.max(get('PI-404'), 0.1), () => `${get('PI-404').toFixed(2)}, trips at 1.2 bar`]], on = S => S.pmp['K-401'].run;
    Schem.brs['ag-trp'] = { tag: 'XI-402', t: 'K-401: how close to each trip', max: 112, rows: rows.map(([t, f, s]) => [t, '#5f9fe0', S => on(S) ? cl(f(), 0, 1.12) * 100 : 0, S => on(S) ? s() : 'stopped', 100]), foot: S => { if (!on(S)) return ['K-401 is stopped', 'al']; const m = rows.map(r => [r[0], r[1]()]).sort((a, b) => b[1] - a[1])[0]; return [`Closest: ${m[0].toLowerCase()}, ${Math.round(Math.min(m[1], 1) * 100)} %`, m[1] > 0.92 ? 'al' : '']; } }; }
  Schem.crv['ag-reg'] = { tag: 'AI-412', t: 'Acid left in the amine (mol/mol) against steam (t/h)', x: [0, 12, [3, 6, 9]], y: [0, 0.16, [0, 0.05, 0.1, 0.15]], bad: [[0, 0.06, 12, 0.16]], txt: [[11.8, 0.145, 'Too rich to treat gas', 'end']],
    cur: [['cu', () => Math.round(get('FI-407')), x => 0.015 + 0.25 * Math.exp(-2.4 * x / Math.max(get('FI-407') * 0.15, 0.5))]], now: () => [get('FI-411'), get('AI-412')], al: () => get('AI-412') > 0.06, leg: [['cu', 'At this amine flow']] };
  PL.U.agt.main = [352, 6, 330, 392, 220]; PL.U.agt.graph = [6, 410, 330, 188];
  PL.U.agt.g = [
    ['go', 88, 22, 'cdu', 'From crude unit'], ['L', '88,36 88,110 146,110', 'g', 'FI-401'], ['comp', 170, 110, 'K-401'], ['L', '194,110 322,110 322,320 352,320', 'g', 'FI-402'], ['L', '250,110 250,66 120,66 120,110', 'g', 'FV-402&K-401'], ['cv', 178, 66, 'FV-402', 'l'], ['c', 194, 2, 'FIC-402'],
    ['v', 6, 134, 'FI-401'], ['v', 6, 178, 'XI-402'], ['v', 6, 222, 'VI-403'], ['v', 6, 266, 'PI-404'], ['v', 6, 310, 'TI-405'], ['v', 6, 354, 'TI-406'], ['ld', 172, 136, 172, 374, 132, 374], ['ld', 132, 198, 172, 198], ['ld', 132, 242, 172, 242], ['ld', 132, 286, 172, 286], ['ld', 132, 330, 172, 330], ['pump', 214, 242, 'P-404B'], ['t', 194, 216, 'Aux oil', 13], ['ld', 199, 242, 172, 242],
    ['v', 188, 296, 'PDI-409'], ['ld', 314, 306, 352, 306],
    ['col', 352, 44, 76, 306, 'C-402', 'LI-410'], ['L', '390,44 390,20 434,20', 'g', 'FI-402'], ['ar', 438, 20, 'r'], ['v', 448, 2, 'AI-408'], ['t', 448, 58, 'Sweet gas', 13],
    ['cv', 558, 88, 'FV-407', 't'], ['c', 436, 106, 'FIC-407'], ['v', 436, 167, 'FI-407'], ['c', 436, 211, 'TDIC-414'], ['v', 436, 272, 'TI-414'], ['c', 436, 316, 'LIC-410'],
    ['L', '390,350 390,396 644,396 644,307', 'a', 'FI-407'], ['cv', 536, 396, 'FV-410', 'r'], ['hx', 644, 290, 'E-403', 'l'], ['L', '644,273 644,150 700,150', 'a', 'FI-407'],
    ['L', '920,150 920,34 604,34 604,88 428,88', 'a', 'FI-407'], ['hx', 670, 34, 'Cooler', 'u'], ['L', '706,34 706,68 634,68 634,34', 'a', 'TV-414&FI-407'], ['cv', 670, 68, 'TV-414', 'b'],
    ['col', 700, 108, 76, 246, 'C-403'], ['L', '738,108 738,84 880,84', 'g', 'FI-411'], ['ar', 884, 84, 'r'], ['t', 748, 77, 'Acid gas to sulphur', 13], ['v', 786, 98, 'TI-413'], ['v', 786, 168, 'AI-412'], ['ld', 776, 344, 782, 344, 782, 190, 786, 190],
    ['L', '776,322 884,322', 's', 'FI-411'], ['ar', 782, 322, 'l'], ['cv', 832, 322, 'FV-411', 'b'], ['c', 786, 230, 'FIC-411'], ['t', 892, 327, 'LP steam', 13],
    ['L', '738,354 738,392 985,392 985,150 966,150', 'a', 'FI-407'], ['L', '985,214 966,214', 'a', 'P-407B'], ['pump', 951, 150, 'P-407A', 'u'], ['pump', 951, 214, 'P-407B', 'u'], ['L', '936,150 920,150', 'a', 'FI-407'], ['L', '936,214 920,214 920,150', 'a', 'P-407B'],
    ['crv', 6, 410, 330, 188, 'ag-h2s'], ['brs', 346, 410, 310, 188, 'ag-trp'], ['crv', 666, 410, 326, 188, 'ag-reg'],
  ];

  // ================= used oil regeneration
  const clay = () => 0.4 + 0.6 * Math.exp(-get('FI-707') / (Math.max(get('FI-702'), 2) * 10));
  Schem.crv['or-col'] = { tag: 'AI-706', t: 'Base oil colour (ASTM) against vacuum (mbar)', x: [0, 100, [20, 40, 60, 80]], y: [0, 4, [0, 1, 2, 3]], bad: [[0, 3, 100, 4]], lim: [[0, 2, 100, 2, 'o']], txt: [[3, 3.5, 'Too dark to sell']],
    cur: [['cu', () => `${Math.round(clay() * 100)}/${Math.round(Math.min(get('TI-703'), 320) / 2)}`, x => (1.6 + Math.max(0, x - 20) * 0.04 + Math.max(0, 320 - get('TI-703')) * 0.03) * clay()]], now: () => [get('PI-704'), get('AI-706')], al: () => get('AI-706') > 2, leg: [['cu', 'With this much clay'], ['lim o', 'Alarm']] };
  Schem.crv['or-htr'] = { tag: 'TI-703', t: 'Heater outlet (°C) against fuel (%)', x: [0, 100, [25, 50, 75]], y: [200, 400, [250, 300, 350]], bad: [[0, 360, 100, 400]], lim: [[0, 340, 100, 340, 'o']], txt: [[3, 378, 'Oil cracks, heater trips']],
    cur: [['cu', () => Math.round(get('FI-702') * 8), x => 40 + 3.6 * x * Math.sqrt(8 / Math.max(get('FI-702'), 2))]], now: S => [S.vlv['FV-703'].pos, get('TI-703')], al: () => get('TI-703') > 340, off: S => S.u.oru.heat ? '' : S.u.oru.pg > 0 ? 'Heater is purging' : 'Heater is not firing', leg: [['cu', 'At this feed flow']] };
  const res = () => Math.max(0, get('FI-702') - get('FI-709') - get('FI-710')), m3 = f => () => `${f().toFixed(1)} m³/h`;
  Schem.brs['or-out'] = { tag: 'FI-709', t: 'What the used oil becomes', max: 8, rows: [['Base oil', '#e0a94a', () => get('FI-709'), m3(() => get('FI-709'))], ['Gasoil', '#b98a4a', () => get('FI-710'), m3(() => get('FI-710'))], ['Residue for fuel oil', '#7a5a34', res, m3(res)]],
    foot: S => { const p = get('PDI-708'), r = 0.36 * S.u.oru.frate * (get('FI-707') / 80) * (get('FI-702') / 8); return p > 2 ? ['Swap the leaf filter now', 'al'] : r < 0.02 ? ['No cake builds on the filter', ''] : [`Leaf filter is full in ${hrs((2 - p) / r)}`, (2 - p) / r < 1 ? 'al' : '']; } };
  PL.U.oru.main = [532, 20, 440, 372, 220, -50, 490]; PL.U.oru.graph = [6, 410, 330, 188];
  PL.U.oru.g = [
    ['t', 6, 40, 'Used oil from trucks', 13], ['L', '10,48 10,84 24,84', 'p', 'LI-701'], ['tank', 24, 66, 116, 112, 'LI-701', 'T-701'], ['v', 48, 184, 'LI-701'],
    ['L', '36,178 36,262 75,262', 'p', 'FI-702'], ['L', '36,262 36,336 75,336', 'p', 'P-702B'], ['pump', 90, 262, 'P-702A'], ['pump', 90, 336, 'P-702B'], ['L', '105,336 132,336', 'p', 'P-702B'], ['L', '105,262 132,262 132,388 372,388 372,270', 'p', 'FI-702'], ['cv', 214, 388, 'FV-702', 't'], ['c', 150, 280, 'FIC-702'],
    ['furn', 336, 120, 116, 150, 'H-703'], ['L', '186,214 336,214', 'f', 'FV-703'], ['cv', 240, 214, 'FV-703', 'b'], ['t', 184, 206, 'Fuel', 13], ['c', 150, 122, 'TIC-703'],
    ['L', '424,120 424,90 500,90 500,300 520,300', 'p', 'FI-702'], ['v', 376, 42, 'TI-703'],
    ['col', 520, 56, 70, 304, 'C-704', 'LI-711'], ['v', 384, 314, 'TI-705'],
    ['L', '555,56 555,34 700,34', 'g', 'XV-704'], ['hx', 717, 34, 'Ejectors', 'u'], ['L', '734,34 930,34', 's', 'XV-704'], ['cv', 850, 34, 'XV-704'], ['t', 906, 60, 'Motive steam', 13], ['L', '717,51 717,86 602,86 602,34', 'g', 'FV-704&XV-704'], ['cv', 662, 86, 'FV-704', 'b'], ['c', 732, 64, 'PIC-704'],
    ['L', '590,142 644,142', 'p', 'FI-710'], ['ar', 648, 142, 'r'], ['v', 660, 124, 'FI-710'], ['t', 794, 149, 'Gasoil', 13],
    ['L', '590,230 650,230', 'p', 'FI-709'], ['col', 650, 170, 50, 116, 'D-707'], ['c', 716, 166, 'FIC-707'], ['ld', 716, 198, 700, 198], ['t', 716, 242, 'Bleaching clay', 13],
    ['L', '700,268 758,268', 'p', 'FI-709'], ['col', 758, 256, 34, 92, 'F-708A'], ['col', 806, 256, 34, 92, 'F-708B'], ['L', '792,300 806,300', 'p', 'FI-709'], ['L', '823,348 823,372 972,372', 'p', 'FI-709'], ['ar', 976, 372, 'r'], ['t', 884, 391, 'Base oil to storage', 13],
    ['v', 868, 236, 'PDI-708'], ['v', 868, 280, 'AI-706'], ['v', 868, 324, 'FI-709'],
    ['L', '555,360 555,394 638,394', 'p', 'P-711&FV-711'], ['pump', 653, 394, 'P-711', 'u'], ['L', '668,394 812,394', 'p', 'P-711'], ['ar', 816, 394, 'r'], ['t', 824, 399, 'Fuel oil', 13], ['cv', 776, 394, 'FV-711', 't'], ['c', 593, 294, 'LIC-711'],
    ['crv', 6, 410, 330, 188, 'or-col'], ['crv', 346, 410, 330, 188, 'or-htr'], ['brs', 686, 410, 306, 188, 'or-out'],
  ];
})();
