/* Skerry Deep: the mud system, the separator and the export drawings, with the symbols only they need. The rest is in draw.js. */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { hot, lbl, ves, under, q, set } = Schem.kit, get = PL.get;
  const oval = (x, y, w, h) => { const r = Math.min(h * 0.36, w * 0.3); return `M${f1(x + r)} ${y}H${f1(x + w - r)}C${f1(x + w + r * 0.33)} ${y} ${f1(x + w + r * 0.33)} ${y + h} ${f1(x + w - r)} ${y + h}H${f1(x + r)}C${f1(x - r * 0.33)} ${y + h} ${f1(x - r * 0.33)} ${y} ${f1(x + r)} ${y}Z`; };

  // ---- a wellhead: xmt x y name. Tubing comes up from below, the wing valve sends the flow up into the header
  K.xmt = ([, x, y, n]) => `<g class="xmt"><path class="xtb" d="M${x} ${y + 62}V${y}"/><path class="fl o" data-flow="FI-400" d="M${x} ${y + 62}V${y}"/><path class="xbd" d="M${x - 9} ${y + 44}h18v7h-18ZM${x - 6.5} ${y + 22}h13v6h-13ZM${x - 6.5} ${y + 34}h13v6h-13ZM${x - 5} ${y + 8}h10v8h-10Z"/><path class="xhw" d="M${x + 6.5} ${y + 25}h5M${x + 11.5} ${y + 21}v8M${x + 6.5} ${y + 37}h5M${x + 11.5} ${y + 33}v8"/>${lbl(x, y + 78, n, 'sm')}</g>`;

  // ---- the three-phase separator cut open: sep3 x y w h id. Water settles in front of the weir, oil spills over it, gas leaves through the mist mat
  const WEIR = 0.6;
  K.sep3 = ves(([, x, y, w, h, id], { N, i, G }) => { const d = oval(x, y, w, h), c = N + 's' + i, xw = x + w * 0.72, yw = y + h * (1 - WEIR), gx = x + w * 0.81; let mist = ''; for (let k = 0; k < 9; k++) mist += `M${f1(gx - 26 + k * 6)} ${y + 16}l5 -11M${f1(gx - 26 + k * 6)} ${y + 5}l5 11`;
    let drop = ''; for (let k = 0; k < 6; k++) drop += `M${f1(x + 62 + k * 13)} ${f1(y + 38 + (k % 3) * 7)}V${f1(yw - 6)}`; let bf = ''; for (let k = 0; k < 7; k++) bf += `M${f1(x + w * 0.36)} ${f1(yw - 8 + k * 14)}v8`;
    return hot(id, `<path class="eqp" ${G('h')} d="${d}"/><clipPath id="${c}"><path d="${d}"/></clipPath><g clip-path="url(#${c})" data-sep="${x},${y},${w},${h}"><rect class="soil" data-n="ol" x="${x - 6}" width="${f1(xw - x + 6)}"/><rect class="soil" data-n="or" x="${f1(xw)}" width="${f1(x + w - xw + 8)}"/><rect class="swat" data-n="wl" x="${x - 6}" width="${f1(xw - x + 6)}"/><path class="semu" data-n="em"/><path class="fal" data-flow="FI-400" d="${drop}"/><path class="fal over" data-n="ov" data-flow="FI-404"/>
      <path class="sbf" d="${bf}"/><path class="swr" d="M${f1(xw)} ${y + h}V${f1(yw)}"/><path class="sdv" d="M${x + 42} ${y + 20}q22 2 22 22"/><path class="vap" data-flow="FI-400" d="M${x + 76} ${y + 26}H${f1(gx - 34)}"/><path class="vap" data-flow="FI-400" d="M${x + 96} ${y + 44}H${f1(gx - 50)}"/></g>
      <path class="smm" d="${mist}"/><path class="edge" d="${d}"/><text class="lbl" x="${f1(x + w * 0.52)}" y="${y + 22}" text-anchor="middle">${id}</text><text class="sm" data-n="tg" x="${f1(x + w * 0.5)}" y="${y + 58}" text-anchor="middle">Gas</text><text class="sm" x="${f1(x + w * 0.5)}" y="0" data-n="to" text-anchor="middle">Oil</text><text class="sm" x="${f1(x + w * 0.5)}" y="0" data-n="tw" text-anchor="middle">Water</text><text class="sm" x="${f1(xw + 6)}" y="${f1(yw - 5)}">Weir</text>`); });
  Schem.live.push(sc => sc.querySelectorAll('[data-sep]').forEach(n => { const [x, y, w, h] = n._d || (n._d = n.dataset.sep.split(',').map(Number)), P = n.parentNode, L = get('LI-402') / 100, W = Math.min(get('LI-403') / 100, 0.97), top = Math.max(WEIR + (get('FI-400') > 20 ? 0.025 : 0), L, W), Y = v => f1(y + h * (1 - v)), xw = x + w * 0.72;
    const box = (e, a, b) => { set(e, 'y', Y(a)); set(e, 'height', f1(Math.max(0, (a - b) * h) + (b <= 0 ? 4 : 0))); }; box(q(n, 'ol'), top, W); box(q(n, 'wl'), W, 0); box(q(n, 'or'), L, 0); set(q(n, 'em'), 'd', `M${x} ${Y(W)}H${f1(xw)}`); set(q(n, 'ov'), 'd', L < WEIR - 0.03 ? `M${f1(xw + 5)} ${Y(WEIR)}V${Y(L)}M${f1(xw + 11)} ${Y(WEIR - 0.03)}V${Y(L)}` : '');
    set(q(P, 'to'), 'y', f1(+Y((top + W) / 2) + 5)); set(q(P, 'tw'), 'y', f1(+Y(W / 2) + 5)); }));

  // ---- an oil surge drum: odr x y w h tag id
  K.odr = ves(([, x, y, w, h, lvl, id], { G, clip }) => { const d = oval(x, y, w, h); return hot(id, `<path class="eqp" ${G('h')} d="${d}"/>${clip(d, `<rect class="soil" data-odr="${lvl}" data-y="${y}" data-h="${h}" x="${x - 6}" width="${w + 12}"/>`)}<path class="edge" d="${d}"/>${lbl(x + w / 2, y + h / 2 + 5, id)}`); });
  // ---- the hydrocyclones: hcy x y w h id. Dirty water spins in the cones; clean water goes on to the right, the oil core turns back to the left
  K.hcy = ves(([, x, y, w, h, id], { G }) => { const a = x + 56, b = a + 56, e = x + w - 52, d = `M${x + 16} ${y}H${x + w - 16}Q${x + w} ${y} ${x + w} ${y + 16}V${y + h - 16}Q${x + w} ${y + h} ${x + w - 16} ${y + h}H${x + 16}Q${x} ${y + h} ${x} ${y + h - 16}V${y + 16}Q${x} ${y} ${x + 16} ${y}Z`; let s = '';
    for (let k = 0; k < 3; k++) { const Y = y + h * (0.2 + k * 0.3), L = b - 26; let sp = ''; for (let j = 0; j < 9; j++) { const p = L + 12 + j * ((e - L - 14) / 9), r = 8.4 - j * 0.62; sp += `M${f1(p)} ${f1(Y - r)}q5 ${f1(r)} 0 ${f1(2 * r)}`; }
      s += `<path class="hcl" d="M${L} ${f1(Y - 10)}H${b}L${e + 6} ${f1(Y - 3.6)}V${f1(Y + 3.6)}L${b} ${f1(Y + 10)}H${L}Z"/><path class="hsp" d="${sp}"/><path class="hco" data-n="co" d="M${a - 6} ${f1(Y)}H${f1(e - 24)}"/><path class="fal hbk" data-flow="XI-606" d="M${e - 24} ${f1(Y)}H${a - 14}"/><path class="fal hfw" data-flow="FI-605" d="M${e + 4} ${f1(Y)}H${x + w - 8}"/>`; }
    return hot(id, `<path class="eqp" ${G('h')} d="${d}"/><path class="hoi" d="M${x + 3} ${y + 15}Q${x + 3} ${y + 3} ${x + 16} ${y + 3}H${a}V${y + h - 3}H${x + 16}Q${x + 3} ${y + h - 3} ${x + 3} ${y + h - 15}Z"/><rect class="hwi" x="${a}" y="${y + 3}" width="${b - a + 60}" height="${h - 6}"/><path class="hwc" d="M${e} ${y + 3}H${x + w - 16}Q${x + w - 3} ${y + 3} ${x + w - 3} ${y + 15}V${y + h - 15}Q${x + w - 3} ${y + h - 3} ${x + w - 16} ${y + h - 3}H${e}Z"/><rect class="hwm" x="${b + 60}" y="${y + 3}" width="${e - b - 60}" height="${h - 6}"/><path class="dck" d="M${a} ${y + 2}V${y + h - 2}M${e} ${y + 2}V${y + h - 2}"/>${s}<path class="edge" d="${d}"/>`); });
  // ---- the water going overboard through its pipe, with the oil you would see: ovb x y w h
  K.ovb = under(([, x, y, w, h], { N, i }) => { const c = N + 'o' + i, W = y + 26; let wv = `M${x - 20} ${W}`; for (let k = 0; k < w / 25 + 2; k++) wv += 'q6 -5 12.5 0t12.5 0'; let dot = ''; for (let k = 0; k < 26; k++) dot += `<circle cx="${f1(x + 46 + (k * 37 % 90))}" cy="${f1(W + 26 + (k * 23 % (h - 66)))}" r="${1.4 + k % 3 * 0.5}"/>`;
    return `<clipPath id="${c}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/></clipPath><g clip-path="url(#${c})" class="ovb"><rect class="oai" x="${x}" y="${y}" width="${w}" height="${h}"/><path class="ose" d="${wv}V${y + h}H${x - 20}Z"/><path class="osh" data-n="sh" d="M${x + 36} ${W + 1}h120"/><g class="odt" data-n="dt">${dot}</g><path class="osf" d="${wv}"/><path class="oca" d="M${x + 24} ${y}V${W + 34}h14V${y}"/><path class="fal" data-flow="FI-605" d="M${x + 31} ${y + 2}V${W + 46}"/></g><rect class="wxf" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>`; });
  // ---- the fiscal meter: mtr x y tag
  K.mtr = ([, x, y, id]) => hot(id, `<rect class="eqp" x="${x - 24}" y="${y - 12}" width="48" height="24" rx="4"/><path class="det" d="M${x - 17} ${y}l8 -8v16ZM${x + 17} ${y}l-8 -8v16Z"/><g transform="translate(${x} ${y})"><path class="mvn" data-n="vn" d="M0 -8Q4 -4 0 0Q-4 4 0 8M-8 0Q-4 -4 0 0Q4 4 8 0"/></g>`, 'tag');

  // ---- mud: open pits with stirrers: pit x y w h tag id
  K.pit = ves(([, x, y, w, h, lvl, id], { N, i }) => { const n = 3, s = (w - 8) / n; let ag = ''; for (let k = 0; k < n; k++) { const cx = f1(x + 4 + s * (k + 0.5)); ag += `<path class="psh" d="M${cx} ${y - 6}V${y + h - 34}"/><rect class="pmo" x="${+cx - 9}" y="${y - 20}" width="18" height="16" rx="3"/><g transform="translate(${cx} ${y + h - 32})"><path class="pad" d="M-22 -5L-3 -2V2L-22 5ZM22 -5L3 -2V2L22 5Z"/></g>`; }
    return hot(id, `<path class="eqp" d="M${x} ${y}V${y + h}H${x + w}V${y}"/><rect class="pmd" data-pit="${lvl}" data-y="${y}" data-h="${h}" x="${x + 3}" width="${w - 6}"/><path class="psf" data-n="sf"/><path class="pdv" d="M${f1(x + 4 + s)} ${y + 26}V${y + h}M${f1(x + 4 + s * 2)} ${y + 26}V${y + h}"/>${ag}<path class="edge" d="M${x} ${y}V${y + h}H${x + w}V${y}"/><path class="lim o" data-n="p0"/><text class="sm" data-n="t0" x="${x + 10}"></text>${lbl(x + w / 2, y + h - 10, 'Active mud pits')}`); });
  // ---- a shale shaker: shk x y id. Mud falls through the screens, the cuttings walk off the end
  K.shk = ([, x, y, id], { G }) => { let c = ''; for (let k = 0; k < 9; k++) c += `<circle class="cut" style="animation-delay:${f1(-k * 0.55)}s" cx="0" cy="0" r="${2.2 + (k % 3) * 0.7}"/>`; let dr = ''; for (let k = 0; k < 9; k++) dr += `M${x + 34 + k * 14} ${f1(y + 26 + k * 0.9)}V${y + 62}`;
    return hot(id, `<path class="eqp" ${G('h')} d="M${x} ${y + 16}H${x + 176}V${y + 62}H${x + 20}Z"/><g class="shv" data-shk="1"><path class="scr" d="M${x + 6} ${y + 12}L${x + 166} ${y + 22}M${x + 6} ${y + 20}L${x + 166} ${y + 30}"/><g transform="translate(${x + 150} ${y + 15})">${c}</g><path class="spr" d="M${x + 24} ${y + 40}v14M${x + 152} ${y + 46}v10"/></g><rect class="eqp" x="${x + 146}" y="${y - 14}" width="34" height="26" rx="3"/><path class="fal mdr" data-flow="FI-207" d="${dr}"/><path class="cpl2" d="M${x - 34} ${y + 62}q14 -20 26 -8q8 -4 14 8Z"/>`); };
  // ---- a triplex mud pump: tpx x y id. Three plungers, driven by the crank on the right
  K.tpx = ([, x, y, id], { G, trip }) => { let s = ''; for (let k = 0; k < 3; k++) { const Y = y - 17 + k * 17; s += `<rect class="tcy" x="${x - 40}" y="${Y - 6}" width="34" height="12" rx="2"/><path class="tpl2" style="animation-delay:${f1(-k / 3)}s" d="M${x - 24} ${Y - 4}h22v8h-22ZM${x - 2} ${Y - 1.5}h16v3h-16Z"/>`; }
    return `<g class="hot tpx" data-k="pmp" data-id="${id}" data-tpx="${id}"><rect class="eqp mch" data-pmp="${id}" x="${x - 46}" y="${y - 28}" width="92" height="56" rx="7"/>${s}<rect class="tcr" x="${x + 12}" y="${y - 24}" width="28" height="48" rx="5"/>${trip(x, y)}<text class="sm" x="${x}" y="${y + 45}" text-anchor="middle">${id}</text></g>`; };
  K.tpx.pmp = 1;
  // ---- the barite silo: bin x y id
  K.bin = ([, x, y, id], { G }) => hot(id, `<path class="eqp" ${G('v')} d="M${x} ${y + 8}Q${x + 26} ${y - 8} ${x + 52} ${y + 8}V${y + 66}L${x + 32} ${y + 98}H${x + 20}L${x} ${y + 66}Z"/><path class="det" d="M${x} ${y + 8}H${x + 52}M${x} ${y + 66}H${x + 52}"/>`);

  let wv = 0;
  Schem.live.push((sc, S) => {
    sc.querySelectorAll('[data-odr]').forEach(n => { const v = cl(get(n.dataset.odr) / 100, 0, 1), h = +n.dataset.h; set(n, 'y', f1(+n.dataset.y + h * (1 - v))); set(n, 'height', f1(h * v)); });
    sc.querySelectorAll('[data-pit]').forEach(n => { const y = +n.dataset.y, h = +n.dataset.h, u = S.u.mud, Y = v => f1(y + 18 + (h - 18) * (1 - cl(v / 200, 0, 1))), P = n.parentNode, x = +n.getAttribute('x'), w = +n.getAttribute('width'), t = Y(get('LI-206')); set(n, 'y', t); set(n, 'height', f1(y + h - t)); set(q(P, 'sf'), 'd', `M${x} ${t}h${w}`); set(q(P, 'p0'), 'd', `M${x} ${Y(u.pit0)}h${w}`); const e = q(P, 't0'); set(e, 'y', f1(+Y(u.pit0) - 6)); const s = `Start of the shift, ${Math.round(u.pit0)} m³`; if (e._t !== s) { e._t = s; e.textContent = s; } });
    sc.querySelectorAll('[data-shk]').forEach(n => { const on = get('FI-207') > 150; if (n._o !== on) { n._o = on; n.classList.toggle('on', on); } });
    sc.querySelectorAll('[data-tpx]').forEach(n => { const p = S.pmp[n.dataset.tpx], v = p.run ? S.vlv['SV-201'].pos / 100 : 0, k = v > 0.03 ? 'on' : ''; if (n._k !== k) { n._k = k; n.classList.toggle('on', !!k); } const d = f1(0.9 / Math.max(v, 0.15)) + 's'; if (n._d !== d) { n._d = d; n.style.setProperty('--d', d); } });
    sc.querySelectorAll('.ovb').forEach(n => { const v = get('AI-604'); set(q(n, 'dt'), 'style', `opacity:${f1(cl(v / 40, 0.06, 1))}`); set(q(n, 'sh'), 'style', `opacity:${f1(cl((v - 18) / 20, 0, 1))}`); });
    sc.querySelectorAll('.hco').forEach(n => set(n, 'style', `stroke-width:${f1(cl(2 + (get('AI-604') - 8) / 9, 2, 7))}px`));
    sc.querySelectorAll('.mvn').forEach(n => { wv += get('FI-602') / 14; n.style.transform = `rotate(${Math.round(wv) % 360}deg)`; });
  });

  // ================= the graphs
  const sep = S => S.u.sep, op = id => PL.vf ? PL.vf(id) : PL.S.vlv[id].pos / 100;
  const fill = S => { const f = get('FI-400'); return (f - get('FI-404') - get('FI-405')) / 3600 / 0.3 * 60; }; // % a minute
  Schem.crv['sep-p'] = { tag: 'PI-401', t: 'Well flow (m³/h) against separator pressure (barg)', x: [20, 72, [30, 40, 50, 60]], y: [0, 750, [0, 200, 400, 600]], bad: [[62, 0, 72, 750]], lim: [[55, 0, 55, 750, 'o'], [38, 0, 38, 750, 'o']], txt: [[63, 690, 'Shut in']],
    cur: [['cu', () => Math.round(op('HV-400') * 200), x => 1890 * op('HV-400') * cl((70 - x) / 25, 0, 1.3)]], now: () => [get('PI-401'), get('FI-400')], al: () => get('PI-401') > 55 || get('PI-401') < 38, leg: [['cu', 'This choke opening'], ['lim o', 'Alarm']] };
  const wc = S => sep(S).wc;
  Schem.brs['sep-b'] = { tag: 'FI-404', t: 'Into and out of the drum (m³/h)', max: 420, rows: [['Oil in', '#d08a3c', S => get('FI-400') * (1 - wc(S))], ['Oil out', '#8a5a28', () => get('FI-404')], ['Water in', '#4f9ee6', S => get('FI-400') * wc(S)], ['Water out', '#2f67a5', () => get('FI-405')]],
    foot: S => { if (sep(S).trip) return ['The wells are shut in', 'al']; const r = fill(S), L = get('LI-402'); if (Math.abs(r) < 0.5) return ['In balance, the level stands still', '']; const m = r > 0 ? (92 - L) / r : L / -r; return [r > 0 ? `Filling ${r.toFixed(1)} % a minute${m < 40 ? `, shut in after ${Math.max(1, Math.round(m))} min` : ''}` : `Emptying ${(-r).toFixed(1)} % a minute${m < 40 ? `, empty after ${Math.max(1, Math.round(m))} min` : ''}`, m < 8 ? 'al' : '']; } };
  const nP = S => ['P-601A', 'P-601B'].filter(k => S.pmp[k].run).length;
  Schem.crv['exp-p'] = { tag: 'PI-603', t: 'Export pressure (barg) against flow (m³/h)', x: [0, 420, [100, 200, 300, 400]], y: [40, 170, [60, 90, 120, 150]], bad: [[0, 135, 420, 170]], txt: [[8, 162, 'Pump trips']],
    cur: [['cn', () => 1, x => 60 + 32 * Math.pow(x / 247, 2)], ['cu', S => nP(S) * 1000 + Math.round(op('FV-602') * 100), (x, S) => { const n = nP(S); return n ? 190 - 98 * x / Math.max(1, 470 * op('FV-602') * (n === 2 ? 1.15 : 1)) : null; }]],
    now: () => [get('FI-602'), get('PI-603')], al: () => get('PI-603') > 125, off: S => nP(S) ? '' : 'Both pumps stopped', leg: [['cu', 'Pump, valve now'], ['cn', 'Clean pipeline']] };
  Schem.crv['exp-w'] = { tag: 'AI-604', t: 'Oil in the water (mg/L) against reject (%)', x: [0, 4, [1, 2, 3]], y: [0, 80, [0, 20, 40, 60]], bad: [[0, 30, 4, 80]], txt: [[3.92, 72, 'Over the legal limit', 'end']],
    cur: [['cu', () => Math.round(get('FI-405') / 4), x => { const f = get('FI-405') / 133; return 8 + 60 * Math.max(0, 1.6 * cl(f, 0.35, 1) - x) + 32 * Math.max(0, f - 1); }]], now: () => [get('XI-606'), get('AI-604')], al: () => get('AI-604') > 25, leg: [['cu', 'Where it settles at this flow']] };
  Schem.crv['mud-p'] = { tag: 'PI-202', t: 'Pump pressure (bar) against mud flow (L/min)', x: [0, 4600, [1000, 2000, 3000, 4000]], y: [0, 400, [0, 100, 200, 300]], bad: [[0, 330, 4600, 400]], txt: [[120, 366, 'High pressure']],
    cur: [['cu', S => Math.round(S.u.wct.mwWell * 100) + '/' + Math.round(S.u.wct.tvd / 20), (x, S) => { const w = S.u.wct, r = Math.pow(x / 3000, 1.86); return 165 * r * (w.mwWell / 1.55) + 0.0981 * w.tvd * 0.045 * Math.pow(x / 3000, 1.8) * (w.mwWell / 1.55); }]], now: () => [get('FI-201'), get('PI-202')], al: () => get('PI-202') > 330, leg: [['cu', 'Sound pipe, open well, this mud']] };
  Schem.crv['mud-g'] = { tag: 'XI-211', t: 'Pit gain (m³) against flow out minus in (L/min)', x: [-900, 900, [-600, 0, 600]], y: [-6, 6, [-3, 0, 3]], bad: [[250, 1.5, 900, 6]], lim: [[250, 1.5, 250, 6], [250, 1.5, 900, 1.5], [-300, -6, -300, -3, 'o'], [-900, -3, -300, -3, 'o']], txt: [[870, 5.1, 'Kick', 'end'], [-870, -5.2, 'Losses'], [-40, 0.9, 'Steady', 'end']], cur: [['cn', () => 1, () => 0], ['cn', () => 1, () => null]],
    now: () => [get('XI-210'), get('XI-211')], al: () => get('XI-210') > 250 || get('XI-211') > 1.5 || get('XI-211') < -3 || get('XI-210') < -300, leg: [['lim', 'Shut the well in']] };

  // ================= the drawings
  PL.U.sep.main = [330, 96, 345, 250, 220]; PL.U.sep.graph = [6, 410, 340, 188];
  PL.U.sep.g = [
    ...[0, 1, 2, 3, 4, 5].flatMap(k => [['xmt', 26 + k * 34, 92, 'A-' + (k + 1)], ['L', `${26 + k * 34},92 ${26 + k * 34},60`, 'o', 'FI-400']]), ['L', '26,60 364,60 364,136', 'o', 'FI-400'], ['cv', 290, 60, 'HV-400', 'b'], ['v', 24, 6, 'FI-400'], ['ld', 87, 46, 87, 58], ['t', 24, 194, 'Six producing wells', 13],
    ['sep3', 318, 136, 400, 160, 'V-401'], ['L', '642,136 642,60 800,60', 'f', 'FI-400'], ['go', 872, 60, 'gas', 'Gas to compression'], ['v', 470, 72, 'PI-401'], ['ld', 533, 112, 533, 136],
    ['v', 176, 206, 'LI-402'], ['ld', 302, 226, 318, 226], ['v', 176, 252, 'LI-403'], ['ld', 302, 272, 324, 262],
    ['L', '420,296 420,384 560,384', 'w', 'FI-405'], ['cv', 470, 384, 'LV-403'], ['c', 258, 322, 'LIC-403'], ['go', 640, 384, 'exp', 'Water treatment'], ['v', 440, 308, 'FI-405'], ['ld', 560, 348, 560, 384],
    ['L', '664,296 664,336 850,336', 'o', 'FI-404'], ['cv', 760, 336, 'LV-402'], ['c', 734, 246, 'LIC-402'], ['go', 924, 336, 'exp', 'Oil to export'], ['v', 734, 362, 'FI-404'], ['ld', 746, 362, 746, 338],
    ['v', 868, 176, 'XI-407', 'n'], ['t', 868, 168, 'Oil production', 13],
    ['crv', 6, 410, 340, 188, 'sep-p'], ['brs', 356, 410, 330, 188, 'sep-b'],
    ['grp', 696, 410, 296, 188, 'Two levels in one drum'], ['t', 706, 450, 'Oil and water need a few minutes to', 13], ['t', 706, 467, 'part. Then the oil spills over the weir.', 13], ['t', 706, 496, 'Water line too high: water goes to', 13], ['t', 706, 513, 'export. Too low: oil goes to sea.', 13], ['t', 706, 542, 'Oil side empty: gas blows through', 13], ['t', 706, 559, 'to the surge drum on the oil line.', 13],
  ];
  PL.U.exp.main = [186, 222, 345, 170, 220, 119]; PL.U.exp.graph = [6, 410, 340, 188];
  PL.U.exp.g = [
    ['go', 74, 66, 'sep', 'Oil from V-401'], ['L', '138,66 196,66', 'o', 'FI-404'], ['odr', 196, 22, 200, 88, 'LI-601', 'V-601'], ['t', 196, 14, 'Surge drum, the last gas leaves here', 13], ['v', 56, 96, 'LI-601'], ['ld', 182, 104, 200, 92],
    ['L', '296,110 296,166 425,166', 'o', 'FI-602'], ['L', '370,166 370,222 425,222', 'o', 'P-601B'], ['pump', 440, 166, 'P-601A', 'u'], ['pump', 440, 222, 'P-601B', 'u'], ['L', '455,222 510,222 510,166', 'o', 'P-601B'], ['L', '455,166 806,166', 'o', 'FI-602'],
    ['cv', 580, 166, 'FV-602'], ['c', 506, 78, 'LIC-601'], ['mtr', 700, 166, 'FI-602'], ['v', 664, 92, 'FI-602'], ['ld', 700, 132, 700, 154], ['go', 884, 166, 'exp', 'Pipeline to shore'], ['v', 760, 196, 'PI-603'], ['ld', 780, 196, 780, 168],
    ['go', 84, 300, 'sep', 'Water from V-401'], ['L', '163,300 176,300 176,234 316,234 316,250', 'w', 'FI-405'], ['hcy', 196, 250, 330, 100, 'HC'], ['t', 470, 243, 'Hydrocyclones', 13],
    ['L', '526,300 731,300 731,306', 'w', 'FI-605'], ['v', 546, 250, 'AI-604'], ['ld', 600, 290, 600, 298], ['v', 546, 316, 'FI-605'], ['ld', 600, 316, 600, 302], ['ovb', 700, 306, 292, 92], ['t', 868, 298, 'Overboard', 13],
    ['L', '242,350 242,386 70,386', 'o', 'XI-606'], ['cv', 130, 386, 'PDV-606'], ['ar', 66, 386, 'l'], ['t', 6, 376, 'To V-601', 13], ['c', 256, 353, 'PDIC-606'], ['v', 414, 362, 'XI-606', 'n'],
    ['crv', 6, 410, 340, 188, 'exp-p'], ['crv', 356, 410, 330, 188, 'exp-w'],
    ['grp', 696, 410, 296, 188, 'Reading the two graphs'], ['t', 706, 450, 'Dot above the clean pipeline: something', 13], ['t', 706, 467, 'in the line pushes back, often wax.', 13], ['t', 706, 496, 'Reject too low: the oil core has no way', 13], ['t', 706, 513, 'out and leaves with the water.', 13], ['t', 706, 542, 'Valve open but no reject: the small', 13], ['t', 706, 559, 'openings are blocked. Flush them.', 13],
  ];
  PL.U.mud.main = [18, 92, 345, 310, 220]; PL.U.mud.graph = [356, 410, 330, 188];
  PL.U.mud.g = [
    ['L', '795,40 198,40 198,92', 'g', 'FI-207'], ['go', 868, 40, 'wct', 'Annulus returns'], ['shk', 36, 106, 'SHK'], ['t', 34, 84, 'Shale shakers', 13], ['L', '134,168 134,206', 'g', 'FI-207'],
    ['pit', 18, 210, 400, 184, 'LI-206', 'PITS'], ['bin', 274, 46, 'SILO'], ['t', 332, 66, 'Barite', 13], ['L', '300,144 300,232', 'o', 'FV-205'], ['cv', 300, 168, 'FV-205'], ['c', 380, 84, 'DIC-204'], ['v', 430, 196, 'DI-204'], ['ld', 430, 236, 418, 246],
    ['L', '418,374 772,374 772,324', 'g', 'MP-201C'], ['L', '492,374 492,324', 'g', 'MP-201A'], ['L', '632,374 632,324', 'g', 'MP-201B'], ['tpx', 492, 296, 'MP-201A'], ['tpx', 632, 296, 'MP-201B'], ['tpx', 772, 296, 'MP-201C'],
    ['L', '492,268 492,250 868,250 868,144', 'g', 'FI-201'], ['L', '632,268 632,250', 'g', 'MP-201B'], ['L', '772,268 772,250', 'g', 'MP-201C'], ['cv', 806, 250, 'SV-201', 'l'], ['c', 704, 156, 'FIC-201'], ['go', 868, 130, 'drl', 'Down the string'],
    ['v', 868, 268, 'FI-201'], ['ld', 876, 268, 868, 256], ['v', 868, 314, 'PI-202'], ['v', 868, 360, 'XI-203'], ['v', 560, 58, 'FI-207'], ['ld', 580, 58, 580, 42], ['v', 560, 104, 'XI-210'],
    ['crv', 6, 410, 340, 188, 'mud-p'], ['crv', 356, 410, 330, 188, 'mud-g'],
    ['grp', 696, 410, 296, 188, 'The first sign of a kick'], ['v', 706, 438, 'XI-211', 'n'], ['v', 846, 438, 'LI-206', 'n'], ['t', 706, 504, 'More mud comes back than goes down,', 13], ['t', 706, 521, 'and the pits rise: gas is in the well.', 13], ['t', 706, 550, 'Less comes back: the rock drinks mud.', 13], ['t', 706, 567, 'Pressure falls at the same flow: a hole', 13], ['t', 706, 584, 'in the pipe or a worn pump.', 13],
  ];
})();
