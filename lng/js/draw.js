/* Kestrel Bay: the drawing of the liquefaction train, with the symbols only it needs. The other units' drawings are in units.js. */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { under, hot, lbl, ves, q, set, frame, axes, spot } = Schem.kit, g = id => PL.get(id);
  // the colour of the gas on its way to -160 °C: green, blue, pale ice
  const COLD = [[-165, 205, 236, 255], [-140, 140, 200, 245], [-100, 62, 134, 208], [-60, 44, 140, 178], [-30, 58, 178, 150], [20, 120, 170, 110]];
  const tint = t => { let i = 0; while (i < COLD.length - 2 && t > COLD[i + 1][0]) i++; const a = COLD[i], b = COLD[i + 1], k = cl((t - a[0]) / (b[0] - a[0]), 0, 1); return `rgb(${[1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k)).join(',')})`; };
  // the temperatures up the exchanger, u from 0 (bottom, the gas comes in) to 1 (top, LNG leaves): the ends are TI-302 and TI-305
  const gas = u => { const a = g('TI-302'), b = g('TI-305'); return a + (b - a) * (u + 0.055 * Math.sin(2 * Math.PI * u)); };
  const mr = u => { const top = Math.min(-161.5, g('TI-305') - 4), G = gas(u), k = Math.max(0, (u - 0.45) / 0.55); return G - 5 - (g('TI-305') - 4.5 - top) * k * k - 2.5 * Math.sin(Math.PI * u); };
  // how much of the pressure drop is more than a clean exchanger would have at this feed
  const clean = () => 0.9 * (g('FI-301') / 800) ** 2, extra = () => g('FI-301') > 60 ? Math.max(0, g('PDI-307') - clean()) : 0;

  // ---- the spiral-wound exchanger, cut open: two bundles of tube wound round a core, refrigerant raining over them: swe x y w h; the bundles fill y + 60 to y + h - 72
  const STOP = [0, 0.2, 0.4, 0.6, 0.8, 1], CUT = [0.41, 0.55]; // the gap between the bundles, as shares of that height
  K.swe = ves(([, x, y, w, h], { N, i, G }) => { const n = N + 'w' + i, T = y + 60, H = h - 132, c = x + w / 2, r = 32, d = `M${x} ${y + r}Q${x} ${y} ${c} ${y}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${c} ${y + h}Q${x} ${y + h} ${x} ${y + h - r}Z`, a = x + 13, W = w - 26, S = [0, 0.19, 0.38, 0.62, 0.81, 1].map(k => a + W * k); let s = '', dr = '', df = '', tx = '';
    [[T, T + H * CUT[0]], [T + H * CUT[1], T + H]].forEach(([t, b], m) => { df += `<clipPath id="${n}k${m}"><rect x="${a}" y="${f1(t)}" width="${W}" height="${f1(b - t)}"/></clipPath>`; let p = ''; for (const [l, z] of [[0, 1], [1, -1], [3, -1], [4, 1]]) for (let v = t - 14; v < b + 14; v += 5.6) p += `M${f1(S[l])} ${f1(v + z * 5)}L${f1(S[l + 1])} ${f1(v - z * 5)}`;
      s += `<rect class="cb" x="${a}" y="${f1(t)}" width="${W}" height="${f1(b - t)}"/><path class="cl" clip-path="url(#${n}k${m})" stroke="url(#${n})" d="${p}"/><rect class="mnd" fill="#55657f" x="${f1(S[2])}" y="${f1(t - 7)}" width="${f1(S[3] - S[2])}" height="${f1(b - t + 14)}" rx="3"/><path class="lay" d="M${f1(S[1])} ${f1(t)}V${f1(b)}M${f1(S[4])} ${f1(t)}V${f1(b)}"/><rect class="rm" x="${a}" y="${f1(t)}" width="${W}" height="${f1(b - t)}" rx="2"/><path class="spb" d="M${a + 6} ${f1(t - 13)}H${a + W - 6}"/>`; tx += `<text class="lbl" x="${c}" y="${f1((t + b) / 2)}" text-anchor="middle">${m ? 'Warm' : 'Cold'}</text><text class="lbl" x="${c}" y="${f1((t + b) / 2 + 16)}" text-anchor="middle">bundle</text>`;
      for (let k = 0; k < 26; k++) dr += `<path style="--k:${(k * 0.7549 % 1).toFixed(2)}" d="M${f1(a + 6 + (W - 12) * ((k * 0.381 + m * 0.2) % 1))} ${f1(t - 10)}v7"/>`; });
    let fr = ''; for (let k = 0; k < 22; k++) { const u = (k * 0.618) % 1, side = k % 2, R = 5 + (k * 0.37 % 1) * 8, fx = side ? S[5] - 4 - (k * 0.29 % 1) * W * 0.26 : S[0] + 4 + (k * 0.29 % 1) * W * 0.26, fy = T + H * (0.22 + 0.5 * u); fr += `M${f1(fx - R)} ${f1(fy)}l${f1(R * 0.5)} ${f1(-R * 0.62)}l${f1(R * 0.6)} ${f1(R * 0.12)}l${f1(R * 0.7)} ${f1(R * 0.55)}l${f1(-R * 0.45)} ${f1(R * 0.6)}l${f1(-R * 0.85)} ${f1(-R * 0.08)}Z`; }
    let up = ''; for (const p of [0.3, 0.5, 0.7]) up += `M${f1(x + w * p - 5)} ${y + h - 38}l5 -6l5 6M${f1(x + w * p - 5)} ${y + 26}l5 -6l5 6`;
    return `<defs><linearGradient id="${n}" gradientUnits="userSpaceOnUse" x1="0" y1="${T}" x2="0" y2="${T + H}">${STOP.map((o, k) => `<stop data-gs="${k}" offset="${o}"/>`).join('')}</linearGradient>${df}</defs>${hot('E-305', `<g class="swe"><path class="eqp" ${G('v')} d="${d}"/><rect class="sh" x="${x + 7}" y="${y + 36}" width="${w - 14}" height="${h - 84}" rx="4"/>${s}<g class="drp" data-n="dr">${dr}</g><path class="frs" data-n="fr" d="${fr}"/>${tx}<path class="upf" d="${up}"/><path class="edge" d="${d}"/><text class="lbl" x="${c}" y="${y + h - 14}" text-anchor="middle">E-305</text>
      <g data-n="off" class="rof"><rect x="${c - 48}" y="${f1(T + H * 0.48 - 15)}" width="96" height="30" rx="6"/><text data-n="oft" x="${c}" y="${f1(T + H * 0.48 + 5)}" text-anchor="middle"></text></g></g>`)}`; });

  // ---- the same exchanger as a graph beside it: gas in the tubes, refrigerant outside: cprf x y w h; its plot has the height of the bundles
  const PA = -170, PB = -20, pf = (x, y, w, h) => ({ x0: x + 14, x1: x + w - 14, y0: y + 30, y1: y + h - 24 });
  K.cprf = ([, x, y, w, h]) => { const F = pf(x, y, w, h), X_ = v => f1(F.x0 + (v - PA) / (PB - PA) * (F.x1 - F.x0));
    return `<g class="hot egr" data-k="tag" data-id="TI-305" data-cp="${x},${y},${w},${h}">${axes(x, y, w, h, 'Up the cold box (°C)', F, X_, String, [-150, -100, -50], [])}<path class="cr" data-n="cr"/><path class="cg" data-n="cg"/><path class="ax" d="M${F.x0} ${F.y0}V${F.y1}H${F.x1}"/><circle class="pth" data-n="pt" r="6"/><text class="sm cgt" data-n="gt">Gas</text><text class="sm crt" data-n="rt" text-anchor="end">Refrigerant</text></g>`; };

  // ---- how cold the LNG gets for the refrigerant it is given: mrf x y w h
  const RA = 1.4, RB = 3, LA = -170, LB = -120;
  K.mrf = ([, x, y, w, h]) => { const F = frame(x, y, w, h), X_ = v => f1(F.x0 + (v - RA) / (RB - RA) * (F.x1 - F.x0)), Y_ = v => f1(F.y1 - (v - LA) / (LB - LA) * (F.y1 - F.y0));
    return `<g class="hot egr" data-k="tag" data-id="XI-310" data-mr="${x},${y},${w},${h}">${axes(x, y, w, h, 'LNG (°C) against refrigerant per feed (t/kNm³)', F, X_, Y_, [1.5, 2, 2.5, 3], [-160, -140, -120])}<rect class="bd2" x="${F.x0}" y="${F.y0}" width="${F.x1 - F.x0}" height="${f1(Y_(-146) - F.y0)}"/><path class="lim" d="M${F.x0} ${Y_(-146)}H${F.x1}"/><path class="lim o" d="M${F.x0} ${Y_(-150)}H${F.x1}"/><text class="sm" x="${F.x1 - 6}" y="${+Y_(-146) - 5}" text-anchor="end">Trip, train stops</text><text class="sm" x="${F.x1 - 6}" y="${+Y_(-150) + 15}" text-anchor="end">Alarm</text><path class="cn" data-n="cn"/><path class="cu" data-n="cu"/><path class="ax" d="M${F.x0} ${F.y0}V${F.y1}H${F.x1}"/><circle class="pth" data-n="pt" r="6"/>
      <circle class="pth" cx="${x + 18}" cy="${y + h - 14}" r="4.5"/><text class="sm" x="${x + 28}" y="${y + h - 9.5}">Now</text><path class="cu" d="M${x + 68} ${y + h - 14}h20"/><text class="sm" x="${x + 94}" y="${y + h - 9.5}">Where it settles</text><path class="cn" d="M${x + 204} ${y + h - 14}h20"/><text class="sm" x="${x + 230}" y="${y + h - 9.5}">Clean, precooled</text></g>`; };

  // ---- what freezes out in the exchanger: frz x y w h; every bar ends at twice its limit
  const FZ = [['Carbon dioxide', 'AI-202', 50, 0], ['Water', 'AI-208', 0.5, 2], ['Heavies, C5 and up', 'AI-304', 1, 2]];
  K.frz = ([, x, y, w, h]) => `<g class="hot egr" data-k="tag" data-id="PDI-307" data-fz="${x},${w}"><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 12}" y="${y + 19}">What can freeze on the tubes (ppm)</text>${FZ.map(([t], k) => { const Y = y + 34 + k * 34, m = x + 12 + (w - 24) / 2; return `<text class="sm" x="${x + 12}" y="${Y + 12}">${t}</text><text class="sm" data-n="v${k}" x="${x + w - 12}" y="${Y + 12}" text-anchor="end"></text><rect class="lgb" x="${x + 12}" y="${Y + 17}" width="${w - 24}" height="8" rx="3"/><rect class="fzb" data-n="r${k}" x="${x + 12}" y="${Y + 17}" height="8" rx="3" width="0"/><path class="fzl" d="M${m} ${Y + 13}v16"/>`; }).join('')}<text class="sm" x="${x + 12}" y="${y + 155}">Pressure drop, clean</text><text class="sm" data-n="dc" x="${x + w - 12}" y="${y + 155}" text-anchor="end"></text><text class="sm" x="${x + 12}" y="${y + 175}">Ice adds</text><text class="sm" data-n="di" x="${x + w - 12}" y="${y + 175}" text-anchor="end"></text></g>`;
  for (const k of ['cprf', 'mrf', 'frz']) K[k].map = 1;

  Schem.live.push((sc, S) => {
    const L = S.u.liq; if (!L || !PL.COLD) return; const now = performance.now(), show = (n, on) => { const v = on ? '' : 'none'; if (n._v !== v) { n._v = v; n.style.display = v; } }, text = (n, t) => { if (n._t !== t) { n._t = t; n.textContent = t; } }, mrOn = g('FI-309') > 100;
    sc.querySelectorAll('.swe').forEach(n => { const d = n.parentNode.previousElementSibling; STOP.forEach((z, k) => { const s = d.querySelector(`[data-gs="${k}"]`), v = tint(gas(1 - z)); if (s._c !== v) { s._c = v; s.style.stopColor = v; } });
      if (n._on !== mrOn) { n._on = mrOn; n.classList.toggle('on', mrOn); } const nd = Math.round(cl(g('FI-309') / 1800, 0.15, 1) * 26); if (n._nd !== nd) { n._nd = nd; [...q(n, 'dr').children].forEach((e, k) => { e.style.display = k % 26 < nd ? '' : 'none'; }); }
      const f = q(n, 'fr'), o = cl(extra() / 0.7, 0, 0.92); set(f, 'opacity', o < 0.12 ? '0' : o.toFixed(2)); const t = L.trip ? 'TRIPPED' : L.derime > 0 ? 'DERIMING' : ''; show(q(n, 'off'), !!t); text(q(n, 'oft'), t); });
    sc.querySelectorAll('[data-cp]').forEach(n => { const F = pf(...n.dataset.cp.split(',').map(Number)), X_ = v => f1(F.x0 + (cl(v, PA, PB) - PA) / (PB - PA) * (F.x1 - F.x0)), Y_ = u => f1(F.y1 - u * (F.y1 - F.y0)); let a = '', b = ''; for (let k = 0; k <= 24; k++) { const u = k / 24; a += `${k ? 'L' : 'M'}${X_(gas(u))} ${Y_(u)}`; b += `${k ? 'L' : 'M'}${X_(mr(u))} ${Y_(u)}`; }
      set(q(n, 'cg'), 'd', a); set(q(n, 'cr'), 'd', mrOn ? b : ''); show(q(n, 'rt'), mrOn); spot(q(n, 'pt'), F, (gas(1) - PA) / (PB - PA), 1); set(q(n, 'gt'), 'x', +X_(gas(0.6)) + 10); set(q(n, 'gt'), 'y', Y_(0.6)); set(q(n, 'rt'), 'x', cl(+X_(mr(0.22)) - 10, F.x0 + 72, F.x1)); set(q(n, 'rt'), 'y', Y_(0.2)); n.classList.toggle('alx', g('TI-305') > -150); });
    sc.querySelectorAll('[data-mr]').forEach(n => { const F = frame(...n.dataset.mr.split(',').map(Number)), X_ = v => f1(F.x0 + (cl(v, RA, RB) - RA) / (RB - RA) * (F.x1 - F.x0)), Y_ = v => f1(F.y1 - (cl(v, LA, LB) - LA) / (LB - LA) * (F.y1 - F.y0)), on = g('FI-301') > 60;
      if (!(now - n._t < 700)) { n._t = now; const D = (p, i) => { let d = ''; for (let k = 0; k <= 32; k++) { const r = RA + (RB - RA) * k / 32; d += `${k ? 'L' : 'M'}${X_(r)} ${Y_(PL.COLD.lng(r, p, i))}`; } return d; }; set(q(n, 'cn'), 'd', D(-33, 0)); set(q(n, 'cu'), 'd', D(g('TI-302'), extra() / 1.4)); }
      const p = q(n, 'pt'); show(p, on); spot(p, F, (g('XI-310') - RA) / (RB - RA), (g('TI-305') - LA) / (LB - LA)); n.classList.toggle('alx', on && g('TI-305') > -150); });
    sc.querySelectorAll('[data-fz]').forEach(n => { const w = +n.dataset.fz.split(',')[1] - 24; FZ.forEach(([, id, lim, dec], k) => { const v = g(id), r = q(n, 'r' + k); set(r, 'width', f1(w * cl(v / lim / 2, 0.004, 1))); r.classList.toggle('al', v > lim); text(q(n, 'v' + k), `${v.toFixed(dec)}, limit ${lim}`); }); text(q(n, 'dc'), clean().toFixed(2) + ' bar'); const e = extra(); text(q(n, 'di'), e < 0.05 ? 'nothing' : e.toFixed(2) + ' bar'); });
  });

  PL.U.liq.main = [498, 20, 335, 370, 220]; PL.U.liq.graph = [6, 410, 360, 188];
  PL.U.liq.g = [
    ['go', 64, 40, 'agr', 'From dryers'], ['L', '122,40 262,40 262,280 286,280', 'g', 'FI-301'], ['xv', 146, 40, 'XV-301', 'b'], ['cv', 217, 40, 'FV-301', 'b'], ['c', 6, 84, 'FIC-301'], ['c', 6, 156, 'TIC-306'], ['v', 6, 219, 'FI-301', 'n'], ['v', 6, 263, 'TI-302'], ['ld', 132, 283, 260, 283],
    ['hx', 262, 130, 'E-302'], ['t', 170, 166, 'Propane', 13], ['t', 170, 183, 'chillers', 13], ['L', '279,130 292,130 292,100 306,100', 'r'], ['go', 368, 100, 'mrc', 'Propane loop'],
    ['col', 286, 158, 56, 214, 'C-303', 'LI-303'], ['L', '314,372 314,392 104,392', 'p', 'LI-303'], ['cv', 212, 392, 'LV-303', 'q'], ['ar', 100, 392, 'l'], ['t', 8, 374, 'To NGL', 13], ['t', 8, 391, 'fractionation', 13], ['c', 96, 306, 'LIC-303'],
    ['L', '342,300 387,300', 'p'], ['L', '364,300 364,360 387,360', 'p'], ['L', '421,300 446,300 446,200 342,200', 'p'], ['L', '421,360 446,360 446,300', 'p'], ['pump', 404, 300, 'P-303A'], ['pump', 404, 360, 'P-303B'], ['t', 380, 218, 'Reflux', 13],
    ['L', '314,158 314,136 480,136 480,398 573,398 573,388', 'g', 'FI-301'], ['v', 348, 146, 'AI-304'], ['ld', 460, 146, 460, 138],
    ['swe', 506, 44, 134, 344], ['v', 372, 40, 'TI-305'], ['ld', 435, 40, 435, 30, 571, 30],
    ['L', '573,44 573,22 868,22', 'n', 'FI-306'], ['drum', 612, 4, 96, 36, null, 'D-306'], ['go', 930, 22, 'tnk', 'LNG to tanks'],
    ['cprf', 652, 74, 176, 266], ['L', '868,336 840,336 840,62 640,62', 'r', 'FI-309'], ['cv', 790, 62, 'FV-309', 'q'], ['c', 848, 40, 'TIC-305'], ['v', 860, 108, 'FI-309'], ['ld', 860, 128, 842, 128],
    ['t', 852, 184, 'Refrigerant turns cold', 13], ['t', 852, 201, 'in FV-309 and rains', 13], ['t', 852, 218, 'over the tubes. The gas', 13], ['t', 852, 235, 'inside them condenses', 13], ['t', 852, 252, 'on its way up.', 13],
    ['L', '640,352 868,352', 'r', 'FI-309'], ['go', 932, 344, 'mrc', 'MR compressor'],
    ['mrf', 6, 410, 360, 188], ['frz', 376, 410, 300, 188],
    ['grp', 686, 410, 312, 188, 'Health of the cold box'], ['v', 700, 436, 'PDI-307', 'n'], ['v', 846, 436, 'TI-308', 'n'], ['v', 700, 482, 'XI-310', 'n'], ['v', 846, 482, 'FI-306', 'n'], ['t', 700, 547, 'Aluminium tubes do not like haste. Above', 13], ['t', 700, 564, '3 °C a minute slow down. Above 6 for a', 13], ['t', 700, 581, 'minute, they are stressed.', 13],
  ];

  // ---- the two refrigerant strings: turbine, compressor, coolers, and for each the map that shows how far it is from surge
  const TS = [[0.8, '80%'], [0.9, '90%'], [1, '100%']];
  Schem.smap['K-401'] = { tag: 'XI-405', t: 'K-401: head (%) against flow (%)', m0: 0.33, rpm: TS, now: S => ({ run: S.pmp['K-401'].run, n: g('SI-401') / 100, m: g('FI-404') / 1350 - 1, set: S.ctl['FIC-404'].mode === 'MAN' ? 0 : S.ctl['FIC-404'].sp / 1350 - 1, lo: 0.09 }) };
  Schem.smap['K-402'] = { tag: 'XI-408', t: 'K-402: head (%) against flow (%)', m0: 0.28, rpm: TS, now: S => ({ run: S.pmp['K-402'].run, n: S.pmp['K-402'].run ? 1 : 0, m: g('XI-408') / 100, set: 0.12, lo: 0.1 }) };
  PL.U.mrc.main = [54, 40, 345, 250, 260]; PL.U.mrc.graph = [668, 14, 330, 188];
  PL.U.mrc.g = [
    ['t', 8, 22, 'Mixed refrigerant string', 13], ['go', 76, 54, 'liq', 'From cold box'], ['L', '146,54 292,54 292,140', 'r', 'FI-404'], ['trn', 60, 190, 'K-401', 'gt', 'GT-401'], ['L', '372,140 372,100 430,100', 'r', 'FI-404'], ['fan', 430, 86, 120, 'E-404'],
    ['L', '372,100 372,54 292,54', 'r', 'FV-404&K-401'], ['cv', 332, 54, 'FV-404', 'b'], ['c', 404, 14, 'FIC-404'], ['L', '550,100 590,100 590,158', 'r', 'FI-404'], ['go', 576, 172, 'liq', 'MR to cold box'],
    ['v', 6, 92, 'TI-410'], ['ld', 70, 132, 70, 150], ['v', 142, 82, 'TI-402'], ['ld', 239, 122, 239, 140], ['pump', 436, 208, 'P-407B'], ['ld', 419, 208, 392, 208], ['t', 402, 182, 'Aux lube oil', 13], ['v', 474, 196, 'PI-407'], ['ld', 474, 208, 453, 208],
    ['v', 6, 262, 'SI-401', 'n'], ['v', 136, 262, 'JI-403', 'n'], ['v', 266, 262, 'JI-411', 'n'], ['v', 396, 262, 'FI-412', 'n'], ['v', 526, 262, 'VI-406', 'n'],
    ['smap', 668, 14, 330, 188, 'K-401'], ['v', 668, 210, 'XI-405', 'n'], ['v', 800, 210, 'FI-404', 'n'],
    ['t', 8, 330, 'Propane string for precooling', 13], ['go', 70, 362, 'liq', 'From chillers'], ['L', '134,362 292,362 292,448', 'r'], ['trn', 60, 498, 'K-402', 'gt', 'GT-402'], ['L', '372,448 372,408 430,408', 'r'], ['fan', 430, 394, 120, 'E-408'],
    ['L', '372,408 372,362 292,362', 'r', 'FV-408&K-402'], ['cv', 332, 362, 'FV-408', 'b'], ['c', 404, 322, 'PIC-409'], ['L', '550,408 590,408 590,462', 'r'], ['drum', 536, 462, 108, 40, null, 'D-408'], ['L', '590,502 590,520', 'r'], ['go', 590, 534, 'liq', 'To chillers'],
    ['v', 142, 390, 'PI-409'], ['ld', 268, 410, 290, 410], ['v', 6, 400, 'LI-415', 'n'], ['v', 402, 474, 'PI-413', 'n'], ['v', 402, 520, 'TI-414', 'n'],
    ['smap', 668, 322, 330, 188, 'K-402'], ['v', 668, 518, 'XI-408', 'n'], ['t', 668, 578, 'Less feed means less flow. Left of the red', 13], ['t', 668, 595, 'line the gas runs backwards: surge.', 13],
  ];

  // ---- power, fuel gas, hot oil and flare
  Schem.gens = { mw: () => 44 * (1 - 0.006 * (PL.get('TI-410') - 15)), low: 8 };
  Object.assign(Schem.on, { ness: S => Schem.on.hv(S) && !S.u.utl.neShed });
  PL.U.agr.main = [112, 90, 385, 440, 220, 51];
  PL.U.utl.main = [24, 20, 390, 250, 60]; PL.U.utl.graph = [684, 8, 308, 282];
  PL.U.utl.g = [
    ['L', '134,340 664,340 664,22 82,22 82,74', 'f', 'PI-704'], ['L', '282,22 282,74', 'f', 'GTG-701B'], ['L', '482,22 482,74', 'f', 'GTG-701C'],
    ['gtg', 20, 94, 'GTG-701A'], ['gtg', 220, 94, 'GTG-701B'], ['gtg', 420, 94, 'GTG-701C'],
    ['ele', '180,115 180,206', 'ga'], ['brk', 180, 168, 'ga', 'GTG-701'], ['ele', '380,115 380,206', 'gb'], ['brk', 380, 168, 'gb', 'GTG-701'], ['ele', '580,115 580,206', 'gc'], ['brk', 580, 168, 'gc', 'GTG-701'],
    ['bus', 20, 206, 620, 'hv', 'GTG-701'], ['t', 24, 196, '33 kV switchboard', 13],
    ['ele', '90,206 90,262', 'hv'], ['brk', 90, 236, 'hv', 'GTG-701'], ['go', 90, 278, 'liq', 'Process train'], ['ele', '250,206 250,262', 'hv'], ['brk', 250, 236, 'hv', 'GTG-701'], ['go', 250, 278, 'tnk', 'Boil-off, loading'], ['ele', '400,206 400,262', 'hv'], ['brk', 400, 236, 'hv', 'GTG-701'], ['t', 364, 282, 'Site pumps', 13], ['ele', '550,206 550,262', 'ness'], ['brk', 550, 236, 'ness', 'GTG-701'], ['t', 490, 282, 'Buildings, spare fans', 13],
    ['grp', 684, 8, 308, 282, 'Power balance'], ['pbal', 698, 38, 280], ['v', 698, 100, 'JI-701', 'n'], ['t', 834, 125, 'Power asked for', 13], ['v', 698, 148, 'JI-702', 'n'], ['t', 834, 173, 'Power made', 13], ['v', 698, 196, 'XI-709', 'n'], ['t', 834, 221, 'Spare on the machines', 13], ['t', 698, 260, 'With less spare than one machine makes, a', 13], ['t', 698, 277, 'trip sheds load. The third one takes 90 s.', 13],
    ['go', 74, 340, 'tnk', 'BOG fuel'], ['go', 74, 396, 'inl', 'Make-up gas'], ['L', '133,396 330,396 330,340', 'f', 'FV-704'], ['cv', 176, 396, 'FV-704'], ['c', 180, 416, 'PIC-704'], ['v', 346, 354, 'PI-704'], ['ld', 366, 354, 366, 342],
    ['L', '500,340 500,506 580,506', 'f', 'FV-705'], ['cv', 540, 506, 'FV-705', 'b'], ['c', 340, 446, 'TIC-705'], ['furn', 580, 384, 118, 156, 'H-705'],
    ['L', '639,384 639,364 780,364', 'o', 'FI-706'], ['go', 872, 364, 'agr', 'Regenerator, dryers'], ['t', 756, 344, 'Hot oil out', 13], ['v', 720, 382, 'TI-705'], ['ld', 740, 382, 740, 366],
    ['L', '990,500 845,500', 'o', 'FI-706'], ['L', '815,500 698,500', 'o', 'FI-706'], ['L', '900,500 900,564 845,564', 'o', 'P-706B'], ['L', '815,564 760,564 760,500', 'o', 'P-706B'], ['pump', 830, 500, 'P-706A'], ['pump', 830, 564, 'P-706B'], ['t', 908, 490, 'Cool oil back', 13], ['v', 720, 440, 'FI-706'], ['ld', 740, 480, 740, 498],
    ['L', '6,472 72,472 72,502', 'g', 'FI-FLR'], ['t', 84, 484, 'Flare header', 13], ['drum', 24, 502, 150, 52, 'LI-708', 'D-708'], ['v', 24, 418, 'FI-FLR'], ['ld', 72, 458, 72, 472], ['v', 190, 494, 'LI-708'], ['ld', 190, 524, 174, 528],
    ['L', '99,554 99,578 225,578', 'p', 'P-708'], ['pump', 240, 578, 'P-708', 'u'], ['L', '255,578 330,578', 'p', 'P-708'], ['ar', 334, 578, 'r'], ['t', 344, 583, 'To condensate', 13],
  ];

  // ================= the jetty
  // a loading arm: lam x y drop flow. It swings down to the manifold of the ship and hangs up when the arms are released
  K.lam = ([, x, y, y2, tag, id]) => `<g class="lam" data-lam="1"><path class="lar" d="M${x} ${y}V${y - 30}L${x + 18} ${y - 58}L${x + 38} ${y - 8}V${y2}"/><path class="fl n" data-flow="${tag}" d="${id === 'v' ? `M${x + 38} ${y2}V${y - 8}L${x + 18} ${y - 58}L${x} ${y - 30}V${y}` : `M${x} ${y}V${y - 30}L${x + 18} ${y - 58}L${x + 38} ${y - 8}V${y2}`}"/><circle class="laj" cx="${x + 18}" cy="${y - 58}" r="5"/><circle class="laj" cx="${x}" cy="${y - 30}" r="4"/><circle class="laj" cx="${x + 38}" cy="${y - 8}" r="4"/></g>`;
  // the carrier cut open at the berth: lcr x y. Four insulated tanks; it moves with the drift from the berth
  K.lcr = under(([, x, y], { N, i }) => { const W = y + 104; let t = '', wv = `M${x - 30} ${W}`; for (let k = 0; k < 40; k++) wv += 'q5 -4 10 0t10 0'; for (let k = 0; k < 4; k++) { const a = x + 112 + k * 128, b = y + 18, w = 114, h = 104, d = v => `M${a + 14 + v} ${b + v}H${a + w - 14 - v}L${a + w - v} ${b + 14 + v}V${b + h - 14 - v}L${a + w - 14 - v} ${b + h - v}H${a + 14 + v}L${a + v} ${b + h - 14 - v}V${b + 14 + v}Z`, c = N + 'l' + i + k; t += `<path class="lci" d="${d(0)}"/><path class="lct" d="${d(6)}"/><clipPath id="${c}"><path d="${d(6)}"/></clipPath><g clip-path="url(#${c})"><rect class="lcl" data-lcl="${b + h - 6}" data-h="${h - 12}" x="${a}" width="${w}"/></g><path class="lcp" d="M${a + w / 2} ${b - 10}V${b + h - 12}"/>`; }
    return hot('SHIP', `<g data-lcr="1"><path class="lch" d="M${x} ${y + 10}H${x + 640}L${x + 700} ${y - 4}L${x + 672} ${y + 134}H${x + 22}Q${x + 2} ${y + 120} ${x} ${y + 10}Z"/><path class="lck" d="M${x + 100} ${y + 10}V${y}H${x + 632}V${y + 10}Z"/><path class="tsp" d="M${x + 14} ${y + 10}V${y - 44}H${x + 72}V${y + 10}ZM${x + 26} ${y - 44}V${y - 58}H${x + 46}V${y - 44}Z"/><path class="twn" d="M${x + 20} ${y - 34}h46M${x + 20} ${y - 22}h46M${x + 20} ${y - 10}h46"/>${t}</g><path class="twt" d="${wv}V${y + 150}H${x - 30}Z"/><path class="osf" d="${wv}"/>`); });
  K.lcr.map = [690, 124]; // its size on the small map
  Schem.live.push((sc, S) => { const L = cl(PL.get('LC-SHIP') / 100, 0, 1), d = PL.get('XI-606');
    sc.querySelectorAll('[data-lcl]').forEach(n => { const h = +n.dataset.h * L; set(n, 'y', f1(+n.dataset.lcl - h)); set(n, 'height', f1(h)); });
    sc.querySelectorAll('[data-lcr]').forEach(n => set(n, 'transform', `translate(${f1(Math.max(0, d - 0.3) * 5)} ${f1(5 * L)})`));
    sc.querySelectorAll('[data-lam]').forEach(n => { const o = !!(S.u.jty && S.u.jty.ers); if (n._o !== o) { n._o = o; n.classList.toggle('off', o); } }); });
  const J = () => PL.get('FI-601'), hr = h => h >= 1 ? `${Math.floor(h)} h ${String(Math.floor(h % 1 * 60)).padStart(2, '0')} min` : `${Math.max(1, Math.round(h * 60))} min`;
  Schem.crv['jt-arm'] = { tag: 'PI-602', t: 'Arm pressure (barg) against loading rate (m³/h)', x: [0, 14500, [4000, 8000, 12000]], y: [0, 14, [0, 4, 8, 12]], bad: [[0, 11, 14500, 14]], lim: [[0, 9, 14500, 9, 'o']], txt: [[300, 12.5, 'Pumps trip']], cur: [['cu', () => 1, x => 1 + 6 * (x / 12000) ** 2]], now: () => [J(), PL.get('PI-602')], al: () => PL.get('PI-602') > 9, leg: [['cu', 'Cold line, valves still'], ['lim o', 'Alarm']] };
  const vd = () => 1.5 + J() * 0.0012;
  Schem.brs['jt-vap'] = { tag: 'PI-603', t: 'Vapour in the ship’s tanks (t/h)', max: 20, rows: [['Made while loading', '#7fd1ff', vd, () => vd().toFixed(1)], ['Taken back to shore', '#3ecfa0', () => PL.get('FI-604'), () => PL.get('FI-604').toFixed(1)]], foot: () => { const r = (vd() - PL.get('FI-604')) / 40 * 60, P = PL.get('PI-603'); return Math.abs(r) < 0.4 ? ['In balance, the pressure holds', ''] : r > 0 ? [`Pressure up ${r.toFixed(1)} mbar a minute, vents in ${hr(Math.max(0, 230 - P) / r / 60)}`, (230 - P) / r < 10 ? 'al' : ''] : [`Pressure down ${(-r).toFixed(1)} mbar a minute`, '']; } };
  Schem.brs['jt-lim'] = { tag: 'LC-SHIP', t: 'How close to a shutdown', max: 125, rows: [['Cargo tanks', '#63b3ee', () => PL.get('LC-SHIP') / 98.5 * 100, () => `${PL.get('LC-SHIP').toFixed(1)} of 98.5 %`, 100], ['Drift from the berth', '#ffb454', () => PL.get('XI-606') / 3 * 100, () => `${PL.get('XI-606').toFixed(1)} of 3 m`, 100], ['Wind', '#9fb3d2', () => PL.get('XI-607') / 38 * 100, () => `${PL.get('XI-607').toFixed(0)} of 38 kn`, 100]],
    foot: S => S.u.jty.ers ? ['The arms have let go', 'al'] : J() > 100 ? [`Full in ${hr(Math.max(0, 98 - PL.get('LC-SHIP')) / 100 * 174000 / J())} at this rate`, PL.get('LC-SHIP') > 97 ? 'al' : ''] : ['Not loading', ''] };
  PL.U.jty.main = [296, 20, 345, 360, 220]; PL.U.jty.graph = [6, 410, 330, 188];
  PL.U.jty.g = [
    ['lcr', 130, 236], ['go', 80, 28, 'tnk', 'From LNG tanks'], ['L', '56,42 56,130 424,130', 'n', 'FI-601'], ['xv', 118, 130, 'XV-601', 't'], ['cv', 216, 130, 'FV-601', 'b'], ['c', 160, 20, 'FIC-601'], ['v', 6, 150, 'FI-601'], ['ld', 74, 150, 74, 132], ['v', 6, 196, 'TI-605'], ['v', 212, 162, 'PI-602'], ['ld', 292, 162, 292, 132],
    ['lam', 320, 130, 238, 'FI-601'], ['lam', 372, 130, 238, 'FI-601'], ['lam', 424, 130, 238, 'FI-601'], ['lam', 500, 130, 238, 'FI-604', 'v'], ['eqb', 330, 16, 'ARMS', 'ESD-1 and loading arms', 186], ['t', 560, 206, 'Three arms carry liquid, the fourth', 13], ['t', 560, 223, 'brings the vapour back to shore', 13],
    ['L', '500,130 830,130', 'g', 'FI-604'], ['xv', 572, 130, 'XV-604'], ['cv', 656, 130, 'FV-603', 'b'], ['c', 676, 36, 'PIC-603'], ['go', 903, 130, 'tnk', 'Vapour to tanks'], ['v', 700, 146, 'FI-604'], ['ld', 720, 146, 720, 132],
    ['v', 868, 176, 'PI-603', 'n'], ['v', 868, 222, 'LC-SHIP', 'n'], ['v', 868, 292, 'XI-606', 'n'], ['v', 868, 338, 'XI-607', 'n'], ['t', 868, 284, 'At the berth', 13],
    ['crv', 6, 410, 330, 188, 'jt-arm'], ['brs', 346, 410, 330, 188, 'jt-vap'], ['brs', 686, 410, 306, 188, 'jt-lim'],
  ];
})();
