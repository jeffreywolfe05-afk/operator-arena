/* Two panels any unit drawing can use, so an operator sees where the unit stands and how far it is from trouble.
   crv x y w h key   a graph with live curves and a dot. Schem.crv[key] = { tag, t: title, x: [from, to, ticks], y: [from, to, ticks],
     bad: [[x0, y0, x1, y1]] red areas, lim: [[x0, y0, x1, y1, 'o' for an alarm]], txt: [[x, y, text, anchor]],
     cur: [[class, S => key, (x, S) => y or null, x0, x1]] redrawn when the key changes, now: S => [x, y], al: S => alarm?, off: S => text when there is no dot (offAt: [x, y] where it stands), leg: [[class, text]] }
   brs x y w h key   bars that belong together. Schem.brs[key] = { tag, t: title, max, rows: [[text, colour, S => value, S => shown text, limit]], foot: S => [text, 'al' for alarm] } */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { lbl, q, set, frame, axes, spot, row } = Schem.kit;
  Schem.crv = {}; Schem.brs = {};
  Schem.tap = { 'D-707': 'FI-707', 'F-708A': 'PDI-708', 'F-708B': 'PDI-708', 'E-602': 'XI-602', 'E-603': 'AI-603', WHB: 'FI-703', EDI: 'AI-704' }; // machines without a page of their own: the reading a tap opens
  const mk = (D, x, y, w, h) => { const F = frame(x, y, w, h); return [F, v => f1(F.x0 + cl((v - D.x[0]) / (D.x[1] - D.x[0]), 0, 1) * (F.x1 - F.x0)), v => f1(F.y1 - cl((v - D.y[0]) / (D.y[1] - D.y[0]), 0, 1) * (F.y1 - F.y0))]; };
  const path = (D, f, X, Y, a = D.x[0], b = D.x[1]) => { let d = '', up = true; for (let k = 0; k <= 60; k++) { const v = a + (b - a) * k / 60, H = f(v); if (H == null || H < D.y[0] || H > D.y[1]) { up = true; continue; } d += `${up ? 'M' : 'L'}${X(v)} ${Y(H)}`; up = false; } return d; };

  const wide = t => [...t].reduce((a, c) => a + (/[mwMW]/.test(c) ? 10.5 : /[iljtfrI ,.]/.test(c) ? 4 : 7), 0); // about how long a text is
  K.crv = ([, x, y, w, h, id]) => { const D = Schem.crv[id], [F, X, Y] = mk(D, x, y, w, h); let s = '', lg = '', lx = x + 68;
    for (const [a, b, c, d] of D.bad || []) s += `<rect class="bd2" x="${X(a)}" y="${Y(d)}" width="${f1(X(c) - X(a))}" height="${f1(Y(b) - Y(d))}"/>`;
    for (const [a, b, c, d, o] of D.lim || []) s += `<path class="lim ${o || ''}" d="M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}"/>`;
    (D.cur || []).map(([c], k) => [c, k]).sort((a, b) => / f/.test(b[0]) - / f/.test(a[0])).forEach(([c, k]) => { s += `<path class="${c}" data-n="c${k}"/>`; }); // the curve to compare with lies underneath
    for (const [a, b, t, g] of D.txt || []) s += `<text class="sm" x="${X(a)}" y="${+Y(b) + 4.5}" text-anchor="${g || 'start'}">${t}</text>`;
    for (const [c, t] of D.leg || []) { const k = (D.cur || []).findIndex(q => q[0] === c); lg += `<g class="lgi" data-w="${44 + wide(t)}"${k < 0 ? '' : ` data-n="l${k}"`}><path class="${c}" d="M${lx} ${y + h - 14}h20"/><text class="sm" x="${lx + 26}" y="${y + h - 9.5}">${t}</text></g>`; lx += 44 + wide(t); }
    return `<g class="hot egr" data-k="tag" data-id="${D.tag}" data-crv="${id}" data-at="${x},${y},${w},${h}">${axes(x, y, w, h, D.t, F, X, Y, D.x[2], D.y[2])}${s}<path class="trl" data-n="tr"/><path class="ax" d="M${F.x0} ${F.y0}V${F.y1}H${F.x1}"/><circle class="pth" data-n="pt" r="6"/><text class="sm" data-n="st" x="${D.offAt ? X(D.offAt[0]) : (F.x0 + F.x1) / 2}" y="${D.offAt ? Y(D.offAt[1]) : (F.y0 + F.y1) / 2}" text-anchor="middle"></text>
      <g class="lgi" data-w="56" data-n="nw"><path class="trl" d="M${x + 5} ${y + h - 11}Q${x + 10} ${y + h - 11} ${x + 15} ${y + h - 14}"/><circle class="pth" cx="${x + 18}" cy="${y + h - 14}" r="4.5"/><text class="sm" x="${x + 28}" y="${y + h - 9.5}">Now</text></g>${lg}</g>`; };
  K.crv.map = 1;
  K.brs = ([, x, y, w, h, id]) => { const D = Schem.brs[id], st = Math.min(38, (h - 30 - (D.foot ? 24 : 4)) / D.rows.length); return `<g class="hot egr" data-k="tag" data-id="${D.tag}" data-brs="${id}" data-w="${w - 24}"><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 12}" y="${y + 19}">${D.t}</text>${D.rows.map(([t, c, , , lim], k) => { const Y = y + 30 + k * st, m = lim == null ? '' : `<path class="lim o" style="stroke-dasharray:none;stroke-width:2.4" d="M${f1(x + 12 + (w - 24) * lim / D.max)} ${f1(Y + st - 15)}v12"/>`; return `<text class="sm" x="${x + 12}" y="${f1(Y + st - 19)}">${t}</text><text class="sm" data-n="v${k}" x="${x + w - 12}" y="${f1(Y + st - 19)}" text-anchor="end"></text><rect class="lgb" x="${x + 12}" y="${f1(Y + st - 14)}" width="${w - 24}" height="8" rx="3"/><rect data-n="r${k}" x="${x + 12}" y="${f1(Y + st - 14)}" height="8" rx="3" fill="${c}"/>${m}`; }).join('')}${D.foot ? `<text class="sm bft" data-n="ft" x="${x + 12}" y="${y + h - 11}"></text>` : ''}</g>`; };
  K.brs.map = 1;

  // ---- a gas turbine generator: gtg x y machine; y is the shaft. Schem.gens = { mw: S => what one machine can make, low: least spare }
  K.gtg = ([, x, y, id], { G, trip }) => `<g class="hot" data-k="pmp" data-id="${id}"><path class="eqp" ${G('v')} d="M${x} ${y - 46}H${x + 34}V${y - 20}H${x}Z"/><path class="det" d="M${x + 5} ${y - 40}H${x + 29}M${x + 5} ${y - 34}H${x + 29}M${x + 5} ${y - 28}H${x + 29}"/><path class="eqp" ${G('v')} d="M${x + 106} ${y - 18}V${y - 52}H${x + 122}V${y - 18}Z"/>
      <path class="eqp mch" data-pmp="${id}" d="M${x + 4} ${y - 24}L${x + 48} ${y - 13}V${y - 19}H${x + 74}V${y - 12}L${x + 124} ${y - 25}V${y + 25}L${x + 74} ${y + 12}V${y + 19}H${x + 48}V${y + 13}L${x + 4} ${y + 24}Z"/><path class="imp2" d="M${x + 14} ${y - 19}V${y + 19}M${x + 23} ${y - 17}V${y + 17}M${x + 32} ${y - 15}V${y + 15}M${x + 41} ${y - 13}V${y + 13}M${x + 88} ${y - 14}V${y + 14}M${x + 100} ${y - 17}V${y + 17}M${x + 112} ${y - 20}V${y + 20}"/>${trip(x + 61, y)}
      <path class="nsh" d="M${x + 124} ${y}H${x + 136}"/><rect class="eqp" ${G('h')} x="${x + 136}" y="${y - 21}" width="48" height="42" rx="7"/>${lbl(x + 160, y + 5, 'G')}<text class="sm" x="${x + 58}" y="${y + 43}" text-anchor="middle">${id}</text><text class="sm gst" x="${x + 58}" y="${y + 59}" text-anchor="middle" data-gst="${id}"></text></g>`;
  K.gtg.pmp = 1;

  // ---- running capacity against demand: pbal x y w; reads JI-701 (demand) and XI-709 (spare)
  K.pbal = ([, x, y, w]) => { const s = (w - 8) / 3; let c = ''; for (let k = 0; k < 3; k++) c += `<rect class="cap" data-cap="${k}" x="${f1(x + k * (s + 4))}" y="${y}" width="${f1(s)}" height="26" rx="4"/>`; return `<g class="hot pbal" data-k="tag" data-id="XI-709" data-pb="${x},${w}">${c}<rect class="dem" data-n="dem" x="${x}" y="${y + 7}" width="0" height="12" rx="3"/><text class="sm" data-n="t" x="${x}" y="${y + 43}"></text></g>`; };
  Object.assign(Schem.on, Object.fromEntries(['A', 'B', 'C'].map(k => ['g' + k.toLowerCase(), S => { const id = 'GTG-701' + k; return S.pmp[id].run && S.u.utl.rt[id] >= 90; }])), { hv: S => ['A', 'B', 'C'].some(k => S.pmp['GTG-701' + k].run) });
  Schem.fire = {}; // how hard a boiler fires, 0 to 1: Schem.fire['B-704'] = S => share

  const txt = (n, t) => { if (n && n._t !== t) { n._t = t; n.textContent = t; } };
  Schem.live.push((sc, S) => {
    sc.querySelectorAll('[data-crv]').forEach(n => { const D = Schem.crv[n.dataset.crv], [F, X, Y] = n._m || (n._m = mk(D, ...n.dataset.at.split(',').map(Number)));
      let gap = false; (D.cur || []).forEach(([, key, f, a, b], k) => { const v = key ? key(S) : 1, c = q(n, 'c' + k); if (c._key !== v) { c._key = v; const d = path(D, u => f(u, S), X, Y, a, b), l = q(n, 'l' + k); c.setAttribute('d', d); if (l) { l.style.display = d ? '' : 'none'; gap = true; } } }); // a curve that is not there has no name in the legend either
      const off = D.off ? D.off(S) : '', p = D.now(S), pt = q(n, 'pt'); txt(q(n, 'st'), off || ''); if (pt._o !== !!off) { pt._o = !!off; pt.style.display = q(n, 'nw').style.display = off ? 'none' : ''; gap = true; } if (gap) row(n);
      const u = (p[0] - D.x[0]) / (D.x[1] - D.x[0]), v = (p[1] - D.y[0]) / (D.y[1] - D.y[0]); spot(pt, F, u, v); n.classList.toggle('alx', !off && !!(D.al && D.al(S)));
      const T = n._tr ||= []; if (T.length && (off || S.t < T[T.length - 1][0])) { T.length = 0; set(q(n, 'tr'), 'd', ''); } if (!off && (!T.length || S.t - T[T.length - 1][0] >= 4)) { T.push([S.t, X(p[0]), Y(p[1])]); if (T.length > 60) T.shift(); set(q(n, 'tr'), 'd', T.map((e, j) => `${j ? 'L' : 'M'}${e[1]} ${e[2]}`).join('')); } });
    sc.querySelectorAll('[data-brs]').forEach(n => { const D = Schem.brs[n.dataset.brs]; D.rows.forEach(([, , f, sh], k) => { const v = f(S); set(q(n, 'r' + k), 'width', f1(+n.dataset.w * cl(v / D.max, 0.003, 1))); txt(q(n, 'v' + k), sh ? sh(S) : String(Math.round(v))); }); if (D.foot) { const [t, c] = D.foot(S), e = q(n, 'ft'); txt(e, t); if (e._c !== c) { e._c = c; e.setAttribute('class', 'sm bft ' + (c || '')); } } });
    if (S.pmp['GTG-701A'] && Schem.gens) { const D = Schem.gens, one = D.mw(S), L = u2 => S.u.utl.rt[u2] || 0;
      sc.querySelectorAll('[data-gst]').forEach(n => { const id = n.dataset.gst, p = S.pmp[id]; txt(n, p.trip ? 'tripped' : !p.run ? 'standby' : L(id) < 90 ? `synchronising, ${Math.ceil(90 - L(id))} s` : `${(p.load * one).toFixed(1)} of ${Math.round(one)} MW`); });
      sc.querySelectorAll('.pbal').forEach(n => { const [, w] = n.dataset.pb.split(',').map(Number), up = ['ga', 'gb', 'gc'].filter(k => Schem.on[k](S)).length, d = PL.get('JI-701'); n.querySelectorAll('[data-cap]').forEach((c, k) => c.classList.toggle('on', k < up)); set(q(n, 'dem'), 'width', f1(cl(d / (3 * one), 0, 1) * w)); q(n, 'dem').classList.toggle('al', d > up * one - D.low); txt(q(n, 't'), `Demand ${d.toFixed(1)} of ${Math.round(up * one)} MW running`); }); }
    sc.querySelectorAll('[data-fire]').forEach(n => { const f = Schem.fire[n.dataset.fire], v = f ? cl(f(S), 0, 1) : 0, k = Math.round(v * 40); if (n._f !== k) { n._f = k; n.classList.toggle('on', v > 0.01); n.style.setProperty('--s', f1(0.45 + 0.6 * v)); } });
  });
})();
