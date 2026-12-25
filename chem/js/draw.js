/* Halden: the drawing of the ethylene oxide reactor, with the symbols only it needs. The other units' drawings are in units.js. */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { hot, lbl, ves, q, set, frame, axes } = Schem.kit, g = id => PL.get(id);
  // the colour of the catalyst: the whole scale lies between the boiling water and the trip, so that a few degrees can be seen
  const HOT = [[190, 58, 68, 92], [232, 86, 62, 80], [246, 126, 52, 54], [258, 172, 58, 38], [270, 216, 88, 36], [282, 248, 146, 56], [292, 255, 226, 160]];
  const heat = t => { let i = 0; while (i < HOT.length - 2 && t > HOT[i + 1][0]) i++; const a = HOT[i], b = HOT[i + 1], k = cl((t - a[0]) / (b[0] - a[0]), 0, 1); return `rgb(${[1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k)).join(',')})`; };
  // the temperature down a tube, z from 0 (top) to 1: the hot spot sits near the inlet, where the gas is richest. Average and top agree with TI-201 and TI-202.
  const ZP = 0.172, bed = z => { const Tc = g('TI-209'), hs = g('TI-202'); return Tc + (hs - Tc) * (z / ZP) * Math.exp(1 - z / ZP); };

  // ---- the reactor cut open: gas goes down through the tubes, water boils round them: mtr x y w h; the tubes run from y + 48 to y + h - 48
  const NT = 7, STOP = [0, 0.06, 0.12, 0.172, 0.26, 0.4, 0.6, 1];
  K.mtr = ves(([, x, y, w, h], { N, i, G }) => { const n = N + 'm' + i, T = y + 48, B = y + h - 48, c = x + w / 2, st = (w - 16) / NT, d = `M${x} ${T - 4}Q${x} ${y} ${c} ${y}Q${x + w} ${y} ${x + w} ${T - 4}V${B + 4}Q${x + w} ${y + h} ${c} ${y + h}Q${x} ${y + h} ${x} ${B + 4}Z`; let tb = '', cat = '', bub = '', dn = '', bf = '';
    for (let k = 0; k < NT; k++) { const a = x + 8 + st * (k + 0.5); tb += `M${f1(a - 5.5)} ${T}h11V${B}h-11Z`; for (let m = 0; m < 38; m++) cat += `M${f1(a - 2.8 + (m * 7 % 3) * 2.8)} ${f1(T + 4 + m * (B - T - 8) / 37)}h.1`; dn += `M${f1(a - 4)} ${T - 17}l4 5 4 -5M${f1(a - 4)} ${B + 12}l4 5 4 -5`; }
    for (let k = 0; k < 40; k++) { const a = x + 8 + st * (k % (NT + 1)) + (k % 3 - 1) * 1.6, z = (k * 0.618) % 1, b = T + 84 + z * z * (B - T - 92); bub += `<circle cx="${f1(cl(a, x + 6, x + w - 6))}" cy="${f1(b)}" r="${(1.5 + (k * 0.37 % 1) * 1.5).toFixed(1)}" style="--k:${(k * 0.29 % 1).toFixed(2)}"/>`; }
    for (const z of [0.33, 0.66]) bf += `M${x + 4} ${f1(T + (B - T) * z)}H${x + w - 4}`;
    return `<defs><linearGradient id="${n}" x2="0" y2="1">${STOP.map((o, k) => `<stop data-ts="${k}" offset="${o}"/>`).join('')}</linearGradient><clipPath id="${n}c"><path d="${d}"/></clipPath></defs>${hot('R-201', `<g class="mtr"><path class="eqp" ${G('v')} d="${d}"/><g clip-path="url(#${n}c)"><rect class="hd" x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}"/><rect x="${x + 5}" y="${T}" width="${w - 10}" height="${B - T}" fill="#101a2c"/><rect class="wat" data-n="wt" data-y="${T}" data-h="${B - T}" x="${x + 5}" y="${T}" width="${w - 10}" height="${B - T}"/></g>
      <path class="bfl" d="${bf}"/><g class="bub" data-n="bb">${bub}</g><path class="tbs" fill="url(#${n})" d="${tb}"/><path class="cat" d="${cat}"/><rect class="tsh" x="${x + 2}" y="${T - 5}" width="${w - 4}" height="7"/><rect class="tsh" x="${x + 2}" y="${B - 2}" width="${w - 4}" height="7"/><path class="dnf" d="${dn}"/><path class="edge" d="${d}"/>
      <text class="lbl" x="${c}" y="${B - 18}" text-anchor="middle">R-201</text><g data-n="off" class="rof"><rect x="${c - 48}" y="${(T + B) / 2 - 15}" width="96" height="30" rx="6"/><text x="${c}" y="${(T + B) / 2 + 5}" text-anchor="middle">TRIPPED</text></g></g>`)}`; });

  // ---- the same tubes as a graph beside them, top to bottom: tprf x y w h; its plot has the height of the tubes
  const PA = 190, PB = 310, pf = (x, y, w, h) => ({ x0: x + 14, x1: x + w - 14, y0: y + 32, y1: y + h - 24 });
  K.tprf = ([, x, y, w, h]) => { const F = pf(x, y, w, h), X_ = v => f1(F.x0 + (v - PA) / (PB - PA) * (F.x1 - F.x0));
    return `<g class="hot egr" data-k="tag" data-id="TI-202" data-tp="${x},${y},${w},${h}">${axes(x, y, w, h, 'Down the tubes (°C)', F, X_, String, [200, 250, 300], [])}<rect class="bd2" x="${X_(290)}" y="${F.y0}" width="${f1(F.x1 - X_(290))}" height="${F.y1 - F.y0}"/><path class="lim" d="M${X_(290)} ${F.y0}V${F.y1}"/><path class="wl" data-n="wl"/><path class="mk" data-n="cu"/><path class="ax" d="M${F.x0} ${F.y0}V${F.y1}H${F.x1}"/><circle class="pth" data-n="pt" r="6"/>
      <text class="sm w" data-n="wt" x="0" y="${F.y1 - 22}" text-anchor="end">Water</text><text class="sm k" data-n="ct" x="0" y="${f1(F.y0 + (F.y1 - F.y0) * 0.56)}">Catalyst</text><text class="sm" data-n="hs" x="0" y="${f1(F.y0 + (F.y1 - F.y0) * ZP + 24)}" text-anchor="middle">Hot spot</text></g>`; };

  // ---- why it can run away: heat made rises faster with every degree, heat carried away rises evenly: hbal x y w h
  const TA = 230, TB = 285, MW = 260;
  K.hbal = ([, x, y, w, h]) => { const F = frame(x, y, w, h), X_ = v => f1(F.x0 + (v - TA) / (TB - TA) * (F.x1 - F.x0)), Y_ = v => f1(F.y1 - v / MW * (F.y1 - F.y0));
    return `<g class="hot egr" data-k="tag" data-id="XI-217" data-hb="${x},${y},${w},${h}">${axes(x, y, w, h, 'Heat (MW) against catalyst temperature (°C)', F, X_, Y_, [240, 250, 260, 270, 280], [0, 100, 200])}<rect class="bd2" data-n="tz" y="${F.y0}" height="${F.y1 - F.y0}"/><path class="lim" data-n="tl"/><text class="sm" data-n="tt" y="${F.y1 - 8}">Trip</text><path class="cu" data-n="co"/><path class="mk" data-n="mk"/><path class="ax" d="M${F.x0} ${F.y0}V${F.y1}H${F.x1}"/><circle class="pth" data-n="pt" r="6"/>
      <circle class="pth" cx="${x + 18}" cy="${y + h - 14}" r="4.5"/><text class="sm" x="${x + 28}" y="${y + h - 9.5}">Now</text><path class="mk" d="M${x + 68} ${y + h - 14}h20"/><text class="sm" x="${x + 94}" y="${y + h - 9.5}">Made</text><path class="cu" d="M${x + 142} ${y + h - 14}h20"/><text class="sm" x="${x + 168}" y="${y + h - 9.5}">Taken away by water, gas</text></g>`; };

  // ---- what the two reactions do with the ethylene and how much heat each gives: spl x y w h
  K.spl = ([, x, y, w, h]) => { const row = (k, Y, t) => `<text class="sm" x="${x + 12}" y="${Y}">${t}</text><rect class="seg g" data-n="g${k}" x="${x + 12}" y="${Y + 8}" height="26"/><rect class="seg r" data-n="r${k}" y="${Y + 8}" height="26"/><text class="sm in" data-n="a${k}" x="${x + 20}" y="${Y + 26}"></text><text class="sm in" data-n="b${k}" x="${x + w - 20}" y="${Y + 26}" text-anchor="end"></text>`;
    return `<g class="hot egr" data-k="tag" data-id="XI-211" data-sp="${x},${w}"><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 12}" y="${y + 19}">Two reactions share the ethylene</text>${row(0, y + 46, 'Where the ethylene goes')}${row(1, y + 104, 'Where the heat comes from')}<text class="sm" x="${x + 12}" y="${y + 160}">Burning gives 12 times the heat.</text><text class="sm" x="${x + 12}" y="${y + 177}">A hotter catalyst burns more.</text></g>`; };
  for (const k of ['tprf', 'hbal', 'spl']) K[k].map = 1;

  Schem.live.push((sc, S) => {
    const R = S.u.rx, M = S.u.mix, G = S.u.gas; if (!R || !M || !G || !PL.EO) return; const now = performance.now(), show = (n, on) => { const v = on ? '' : 'none'; if (n._v !== v) { n._v = v; n.style.display = v; } };
    sc.querySelectorAll('.mtr').forEach(n => { const d = n.parentNode.previousElementSibling; STOP.forEach((z, k) => { const s = d.querySelector(`[data-ts="${k}"]`), v = heat(z ? bed(z) : Math.min(g('TI-204'), bed(0))); if (s._c !== v) { s._c = v; s.style.stopColor = v; } }); show(q(n, 'off'), !!M.trip);
      const w = q(n, 'wt'), f = cl(g('LI-206') / 18, 0, 1), H = +w.dataset.h; set(w, 'y', f1(+w.dataset.y + H * (1 - f))); set(w, 'height', f1(H * f)); const on = R.Qc > 3000; if (n._on !== on) { n._on = on; n.classList.toggle('on', on); } const s = cl(2.6 * 70000 / Math.max(R.Qc, 9000), 1.5, 6).toFixed(1) + 's'; if (n._d !== s) { n._d = s; n.style.setProperty('--d', s); } });
    sc.querySelectorAll('[data-tp]').forEach(n => { const F = pf(...n.dataset.tp.split(',').map(Number)), X_ = v => f1(F.x0 + (cl(v, PA, PB) - PA) / (PB - PA) * (F.x1 - F.x0)), Y_ = z => f1(F.y0 + z * (F.y1 - F.y0)); let d = ''; for (let k = 0; k <= 40; k++) d += `${k ? 'L' : 'M'}${X_(bed(k / 40))} ${Y_(k / 40)}`; const Tc = g('TI-209'), hs = g('TI-202');
      set(q(n, 'cu'), 'd', d); set(q(n, 'wl'), 'd', `M${X_(Tc)} ${F.y0}V${F.y1}`); set(q(n, 'pt'), 'cx', X_(hs)); set(q(n, 'pt'), 'cy', Y_(ZP)); set(q(n, 'wt'), 'x', cl(+X_(Tc) - 6, F.x0 + 42, F.x1)); set(q(n, 'ct'), 'x', Math.min(+X_(bed(0.55)) + 9, F.x1 - 54)); set(q(n, 'hs'), 'x', cl(+X_(hs) + 6, F.x0 + 30, F.x1 - 28)); n.classList.toggle('alx', hs > 275); });
    sc.querySelectorAll('[data-hb]').forEach(n => { const F = frame(...n.dataset.hb.split(',').map(Number)), X_ = v => f1(F.x0 + (cl(v, TA, TB) - TA) / (TB - TA) * (F.x1 - F.x0)), Y_ = v => f1(F.y1 - cl(v, 0, MW) / MW * (F.y1 - F.y0)), T = g('TI-201'), Tc = g('TI-209');
      if (!(now - n._t < 700)) { n._t = now; let a = '', b = ''; for (let k = 0; k <= 44; k++) { const t = TA + (TB - TA) * k / 44, [m, c] = PL.EO.heat(S, t); if (m <= MW) a += `${a ? 'L' : 'M'}${X_(t)} ${Y_(m)}`; if (c >= 0 && c <= MW) b += `${b ? 'L' : 'M'}${X_(t)} ${Y_(c)}`; } set(q(n, 'mk'), 'd', a); set(q(n, 'co'), 'd', b); }
      const tr = Tc + (290 - Tc) / 2.2, x = +X_(tr), on = !M.trip && tr < TB - 1; show(q(n, 'tz'), on); show(q(n, 'tl'), on); show(q(n, 'tt'), on && x < F.x1 - 34); set(q(n, 'tz'), 'x', x); set(q(n, 'tz'), 'width', f1(Math.max(0, F.x1 - x))); set(q(n, 'tl'), 'd', `M${x} ${F.y0}V${F.y1}`); set(q(n, 'tt'), 'x', x + 6);
      set(q(n, 'pt'), 'cx', X_(T)); set(q(n, 'pt'), 'cy', Y_(PL.EO.heat(S, T)[0])); n.classList.toggle('alx', !M.trip && (g('XI-217') < 1.35 || g('TI-202') > 275)); });
    sc.querySelectorAll('[data-sp]').forEach(n => { const [x, w] = n.dataset.sp.split(',').map(Number), W = w - 24, on = R.r1 + R.r2 > 1, e = on ? R.r1 / (R.r1 + R.r2) : 0, h = on ? R.r1 * 105 / (R.r1 * 105 + R.r2 * 1323) : 0;
      [[e, 'To product'], [h, 'Product']].forEach(([v, t], k) => { show(q(n, 'g' + k), on); show(q(n, 'r' + k), on); set(q(n, 'g' + k), 'width', f1(W * v)); set(q(n, 'r' + k), 'x', f1(x + 12 + W * v)); set(q(n, 'r' + k), 'width', f1(W * (1 - v))); const a = q(n, 'a' + k), b = q(n, 'b' + k), s1 = on ? `${t} ${(100 * v).toFixed(0)} %` : 'No reaction', s2 = on ? `${k || v < 0.7 ? 'Burnt ' : ''}${(100 * (1 - v)).toFixed(0)} %` : ''; if (a._t !== s1) { a._t = s1; a.textContent = s1; } if (b._t !== s2) { b._t = s2; b.textContent = s2; } }); });
  });

  PL.U.rx.main = [2, 40, 384, 340]; PL.U.rx.graph = [6, 410, 360, 188];
  PL.U.rx.g = [
    ['go', 84, 22, 'mix', 'From mixing'], ['L', '144,22 437,22 437,44', 'g', 'FI-213'], ['v', 468, 4, 'TI-204'], ['ld', 468, 30, 439, 30],
    ['L', '28,84 158,84 158,22', 'a', 'AI-215'], ['pump', 28, 84, 'P-215'], ['cv', 112, 84, 'FV-215', 'b'], ['t', 6, 60, 'Ethyl chloride', 13], ['c', 6, 128, 'AIC-215'], ['v', 6, 191, 'AI-215', 'n'], ['c', 6, 262, 'TIC-201'], ['t', 8, 337, 'In CAS it sets the drum', 13], ['t', 8, 354, 'pressure on PIC-205', 13],
    ['tprf', 166, 60, 184, 288], ['mtr', 362, 44, 150, 328], ['v', 524, 146, 'TI-202'], ['ld', 524, 156, 498, 132], ['v', 524, 192, 'TI-201'], ['ld', 524, 212, 514, 212], ['v', 524, 238, 'TI-209'], ['ld', 524, 258, 514, 258],
    ['L', '512,112 622,112 622,104', 's', 'FI-208'], ['L', '662,104 662,306 512,306', 'w', 'FI-208'], ['t', 524, 134, 'Water and steam', 13], ['t', 524, 326, 'Water back down', 13], ['drum', 600, 44, 140, 60, 'LI-206', 'D-206'],
    ['L', '670,44 670,16 760,16', 's', 'HV-219'], ['xv', 716, 16, 'HV-219', 'b'], ['ar', 764, 16, 'r'], ['t', 774, 21, 'Vent', 13],
    ['L', '740,74 884,74', 's', 'FI-208'], ['cv', 850, 74, 'PV-205', 'q'], ['go', 940, 74, 'utl', 'MP steam'], ['c', 722, 98, 'PIC-205'], ['v', 876, 98, 'PI-205'], ['v', 876, 144, 'FI-208'],
    ['L', '990,250 716,250 716,104', 'w', 'FI-207'], ['L', '950,250 950,320 892,320 892,250', 'w', 'P-207B'], ['pump', 921, 250, 'P-207A'], ['pump', 921, 320, 'P-207B'], ['cv', 774, 250, 'LV-206'], ['c', 728, 272, 'LIC-206'], ['v', 730, 164, 'LI-206'], ['v', 876, 190, 'FI-207'], ['t', 730, 220, 'Boiler feed water', 13],
    ['L', '437,372 437,394 860,394', 'g', 'FI-213'], ['go', 926, 394, 'eor', 'To EO absorber'], ['v', 226, 354, 'TI-203'], ['ld', 352, 384, 436, 384], ['v', 530, 342, 'AI-218'], ['v', 664, 342, 'AI-210'],
    ['hbal', 6, 410, 360, 188], ['spl', 376, 410, 348, 188],
    ['grp', 734, 410, 264, 188, 'Catalyst and yield'], ['v', 740, 436, 'XI-211', 'n'], ['v', 870, 436, 'FI-213', 'n'], ['v', 740, 482, 'XI-214', 'n'], ['v', 870, 482, 'XI-216', 'n'], ['v', 740, 528, 'XI-217', 'n'], ['v', 870, 528, 'XI-212', 'n'], ['t', 746, 588, 'XI-217 near 1: about to run away', 13],
  ];
})();
