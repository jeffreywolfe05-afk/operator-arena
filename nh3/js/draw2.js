/* Northgate: the ammonia storage drawing and the graph on the shift and CO2 removal page. The graphs use the same equations as the units (units.js). */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { ves, hot, lbl } = Schem.kit, g = id => PL.get(id), run = (S, ...a) => a.filter(p => S.pmp[p].run).length;
  const hrs = h => h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${Math.floor(h)} h ${String(Math.round(h % 1 * 60)).padStart(2, '0')} min` : `${Math.max(1, Math.round(h * 60))} min`;

  // ================= ammonia storage and loading
  // a gas carrier with its three cargo tanks cut open: acr x y w
  K.acr = ves(([, x, y, w, h], { G, clip, liq }) => { const n = 3, a = (w - 66) / n; let t = ''; for (let k = 0; k < n; k++) { const X = f1(x + 52 + k * a), d = `M${X} ${y - 12}h${f1(a - 8)}v${h - 6}h${f1(8 - a)}z`; t += `<path class="eqp" d="${d}"/>${clip(d.replace('z', `v0z`), k ? '' : '')}<g>${liq('LC-SHIP', +X, y - 12, a - 8, h - 6)}</g><path class="edge" d="${d}"/>`; }
    let v = `M${x - 18} ${y + h - 6}q10 -5 20 0`; for (let k = 0; k < Math.floor((w + 16) / 20); k++) v += 't20 0'; return hot('SHIP', `<path class="eqp" ${G('h')} d="M${x} ${y}H${x + w}L${x + w - 16} ${y + h}H${x + 14}Z"/>${t}<rect class="eqp" x="${x + 8}" y="${y - 32}" width="32" height="32"/><path class="det" d="M${x + 13} ${y - 22}h22"/><path d="${v}" fill="none" stroke="#2f77ff" stroke-width="2"/>`); });
  K.acr.map = [240, 60];
  const flash = () => Math.max(0, g('FI-511') * cl((g('TI-607') + 33) * 0.0042 / 1.37, 0, 0.2)), bog = () => 2.6 + flash() + g('FI-605') * 0.004;
  Schem.crv['st-prs'] = { tag: 'PI-602', t: 'Tank pressure (mbarg) against vapour left over (t/h)', x: [-6, 10, [-3, 0, 3, 6]], y: [0, 200, [0, 50, 100, 150]], bad: [[-6, 150, 10, 200]], lim: [[-6, 120, 10, 120, 'o'], [-6, 20, 10, 20, 'o']], txt: [[-5.7, 172, 'Relief valves lift']],
    cur: [], now: S => [bog() - g('FI-603') - 0.3 * S.vlv['PV-608'].pos, g('PI-602')], al: () => g('PI-602') > 120 || g('PI-602') < 20, leg: [['lim o', 'Alarm']] };
  const R = [['Heat through the walls', '#ff9a6a', () => 2.6], ['Warm product flashing', '#cfe6ff', flash], ['Loading a ship', '#7fb3e6', () => g('FI-605') * 0.004], ['Compressors take', '#3ecf6e', () => g('FI-603')]];
  Schem.brs['st-bog'] = { tag: 'FI-603', t: 'Vapour in the tank (t/h)', max: 14, rows: R.map(([t, c, f]) => [t, c, f, () => f().toFixed(1)]),
    foot: S => { const n = run(S, 'K-604A', 'K-604B'), r = bog() - g('FI-603') - 0.3 * S.vlv['PV-608'].pos; return !n ? ['No compressor runs', 'al'] : r > 0.15 && g('PI-602') > 84 ? [`Alarm in ${hrs(Math.max(0, 120 - g('PI-602')) / (r * 0.25) / 3600)}`, 'al'] : Math.abs(r) < 0.15 ? ['In balance, the pressure holds', ''] : [`Pressure ${r > 0 ? 'rises' : 'falls'} slowly`, '']; } };
  Schem.crv['st-fls'] = { tag: 'TI-607', t: 'Vapour (t/h) against product temperature (°C)', x: [-33, 17, [-30, -15, 0, 15]], y: [0, 16, [0, 5, 10, 15]], bad: [], lim: [[-33, 9.8, 17, 9.8, 'o']],
    cur: [['cu', () => Math.round(g('FI-511')), x => Math.max(0, g('FI-511')) * cl((x + 33) * 0.0042 / 1.37, 0, 0.2) + 2.6 + g('FI-605') * 0.004]], now: () => [g('TI-607'), bog()], al: () => bog() > 9.8, leg: [['cu', 'At this rate'], ['lim o', 'One machine']] };
  PL.U.sto.main = [150, 90, 300, 300, 220]; PL.U.sto.graph = [6, 410, 330, 188];
  PL.U.sto.g = [
    ['go', 75, 22, 'syn', 'From loop'], ['L', '75,36 75,68 190,68 190,112', 'p', 'FI-511'], ['v', 8, 88, 'TI-607'], ['ld', 75, 88, 75, 70],
    ['lngt', 150, 96, 250, 232, 'LI-601', 'T-601', 'Low-temperature steel'], ['v', 8, 180, 'LI-601'], ['ld', 134, 200, 150, 200], ['v', 8, 134, 'PI-602'], ['ld', 134, 154, 150, 154], ['t', 24, 246, 'Kept at −33 °C,', 13], ['t', 24, 264, 'just above the', 13], ['t', 24, 282, 'pressure of air', 13],
    ['L', '300,98 300,48 580,48 580,98 596,98', 'g', 'FI-603'], ['L', '580,98 580,180 596,180', 'g', 'K-604B'], ['comp', 620, 98, 'K-604A'], ['comp', 620, 180, 'K-604B'], ['L', '644,180 706,180 706,98', 'g', 'K-604B'], ['L', '644,98 706,98 706,138 760,138', 'g', 'FI-603'], ['hx', 777, 138, 'Condenser', 'u'], ['L', '794,138 850,138 850,246 400,246', 'p', 'FI-603'], ['ar', 406, 246, 'l'], ['t', 706, 238, 'Liquid back to the tank', 13], ['v', 650, 24, 'FI-603'], ['ld', 650, 46, 582, 46],
    ['L', '400,48 400,18 500,18', 'g', 'PV-608'], ['cv', 452, 18, 'PV-608', 'b'], ['ar', 504, 18, 'r'], ['t', 514, 23, 'To flare', 13], ['c', 412, 72, 'PIC-608'],
    ['L', '400,302 465,302', 'p', 'FI-605'], ['L', '436,302 436,364 465,364', 'p', 'P-606B'], ['pump', 480, 302, 'P-606A', 'u'], ['pump', 480, 364, 'P-606B'], ['L', '495,364 528,364 528,302', 'p', 'P-606B'], ['L', '495,302 770,302 770,334', 'p', 'FI-605'],
    ['cv', 590, 302, 'FV-605', 't'], ['c', 548, 334, 'FIC-605'], ['v', 720, 252, 'FI-605'], ['ld', 750, 292, 750, 300], ['xv', 676, 302, 'XV-606', 'b'], ['acr', 738, 348, 246, 44], ['v', 866, 272, 'LC-SHIP'],
    ['crv', 6, 410, 330, 188, 'st-prs'], ['brs', 346, 410, 330, 188, 'st-bog'], ['crv', 686, 410, 306, 188, 'st-fls'],
  ];

  // ================= shift and CO2 removal: why a little CO after the shift can trip the methanator
  Schem.crv['sh-met'] = { tag: 'TI-311', t: 'Methanator outlet (°C) against CO slip (%)', x: [0, 1.6, [0.4, 0.8, 1.2]], y: [260, 460, [300, 350, 400]], bad: [[0, 400, 1.6, 460]], lim: [[0, 370, 1.6, 370, 'o']], txt: [[0.04, 432, 'Methanator trips']],
    cur: [['cu', () => `${Math.round(g('TI-310'))}/${Math.round(g('AI-308') / 100)}`, x => g('TI-310') + 74 * x + 60 * g('AI-308') / 10000]], now: () => [g('AI-305'), g('TI-311')], al: () => g('TI-311') > 370, off: S => S.vlv['XV-313'].pos < 5 ? 'XV-313 is shut' : '', offAt: [0.8, 330], leg: [['cu', 'At this inlet'], ['lim o', 'Alarm']] };
  PL.U.shf.main = [16, 10, 390, 330, 220, -14]; PL.U.shf.graph = [690, 4, 304, 158];
  { const q = PL.U.shf.g.find(e => e[0] === 'c' && e[3] === 'PIC-314'); q[1] = 532; q[2] = 20; }
  PL.U.shf.g.push(['crv', 690, 4, 304, 158, 'sh-met'], ['L', '605,310 605,250 640,250', 'g', 'FI-101']);
})();
