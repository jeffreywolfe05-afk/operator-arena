/* Skerry Deep: the drilling, the well control and the power and marine drawings, with the symbols only they need. The other units' drawings are in units.js. */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, { hot, lbl, ves, under, q, set } = Schem.kit;
  const GR = 0.0981, SHOE = 3200, FRAC = 1.78; // as in units.js: bar per metre per sg, casing shoe (m), fracture gradient (sg)

  /* ---- the well from the drill floor to the bit: well x y. Drawn on a 200 x 580 sheet; the pipe stands at x = 100.
     Sea surface 44, sea bed 330, casing shoe 470, bit 556. Gas position 0 % is the bit, 100 % the drill floor. */
  const TOP = 20, BIT = 552, BUB = Array.from({ length: 44 }, (_, k) => [k % 2, (k * 37 % 100) / 100, (k * 61 % 97) / 97, 1.5 + (k % 4) * 0.55]);
  K.well = ves(([, x, y], { N, i }) => {
    const g = N + 'w' + i, X = v => f1(x + v), Y = v => f1(y + v), ann = `M${X(82)} ${Y(20)}V${Y(330)}H${X(79)}V${Y(470)}H${X(81)}l-3 14 4 16 -5 17 4 15 -2 24H${X(121)}l-3 -20 4 -18 -4 -15 4 -17 -3 -16H${X(121)}V${Y(330)}H${X(118)}V${Y(20)}Z`;
    let wav = `M${X(0)} ${Y(44)}`; for (let k = 0; k < 8; k++) wav += 'q12.5 -5 25 0'; let st = ''; for (const [a, b] of [[352, 4], [384, -5], [420, 5], [452, -3]]) st += `M${X(0)} ${Y(a)}q50 ${b} 74 0M${X(126)} ${Y(a)}q40 ${-b} 74 0`;
    let sand = ''; for (let k = 0; k < 54; k++) { const s = k % 2; sand += `<circle cx="${X(s ? 130 + (k * 29 % 66) : 5 + (k * 31 % 64))}" cy="${Y(512 + (k * 17 % 62))}" r="1.5"/>`; }
    return `<defs><linearGradient id="${g}s" x2="0" y2="1"><stop offset="0" stop-color="#2f7fb8" stop-opacity=".75"/><stop offset="1" stop-color="#123a5e" stop-opacity=".85"/></linearGradient><linearGradient id="${g}r" x2="0" y2="1"><stop offset="0" stop-color="#4a4236"/><stop offset="1" stop-color="#2c2824"/></linearGradient><clipPath id="${g}a"><path d="${ann}"/></clipPath></defs>
      <g class="wsea"><rect x="${X(0)}" y="${Y(44)}" width="200" height="286" fill="url(#${g}s)"/><path class="wav" d="${wav}"/></g><rect x="${X(0)}" y="${Y(330)}" width="200" height="250" fill="url(#${g}r)"/><path class="wst" d="${st}"/><rect class="wsd" x="${X(0)}" y="${Y(505)}" width="200" height="75"/><g class="wdt">${sand}</g><path class="wbed" d="M${X(0)} ${Y(330)}H${X(200)}"/>
      <text class="sm" x="${X(6)}" y="${Y(100)}">Sea, 140 m</text><text class="sm" x="${X(134)}" y="${Y(533)}">Gas sand</text>
      ${hot('BOP', `<path class="wst2" d="M${X(66)} ${Y(330)}V${Y(470)}H${X(79)}V${Y(330)}ZM${X(134)} ${Y(330)}V${Y(470)}H${X(121)}V${Y(330)}Z"/><path class="wris" d="M${X(78)} ${Y(20)}V${Y(160)}H${X(122)}V${Y(20)}Z"/><path class="wmud" d="${ann}"/>
      <g clip-path="url(#${g}a)"><rect class="wgz" data-n="gz" x="${X(76)}" y="${Y(BIT)}" width="48" height="0"/><g class="wgb" data-n="gas">${BUB.map(b => `<circle r="${b[3]}" cx="${X(b[0] ? 109 + b[1] * 11 : 80 + b[1] * 11)}" cy="0"/>`).join('')}</g></g>
      <path class="wcas" d="M${X(78)} ${Y(330)}V${Y(470)}M${X(122)} ${Y(330)}V${Y(470)}"/><path class="wsho" d="M${X(78)} ${Y(458)}V${Y(471)}H${X(67)}ZM${X(122)} ${Y(458)}V${Y(471)}H${X(133)}Z"/>
      <path class="wpak" data-n="pak" style="display:none" d="M${X(81)} ${Y(362)}H${X(119)}l-4 6 4 6H${X(81)}l4 -6Z"/><path class="wpip" d="M${X(94)} ${Y(0)}V${Y(544)}H${X(106)}V${Y(0)}Z"/><rect class="wkil" data-n="kil" x="${X(96.5)}" y="${Y(2)}" width="7" height="0"/><path class="wbit" d="M${X(90)} ${Y(540)}H${X(110)}L${X(113)} ${Y(552)}L${X(106)} ${Y(560)}H${X(94)}L${X(87)} ${Y(552)}Z"/>
      <path class="fl p" data-flow="FI-201" d="M${X(100)} ${Y(2)}V${Y(540)}"/><path class="fl o" data-flow="FI-207" d="M${X(88)} ${Y(548)}V${Y(24)}"/><path class="fl o" data-flow="FI-207" d="M${X(112)} ${Y(548)}V${Y(24)}"/>
      <rect class="wdk" x="${X(26)}" y="${Y(10)}" width="148" height="9" rx="2"/><path class="wleg" d="M${X(38)} ${Y(19)}V${Y(72)}M${X(162)} ${Y(19)}V${Y(72)}"/>`)}
      <g class="winf" data-n="inf"><path d="M${X(42)} ${Y(546)}H${X(72)}m-8 -6l8 6 -8 6M${X(158)} ${Y(546)}H${X(128)}m8 -6l-8 6 8 6"/></g><g class="winf out" data-n="los"><path d="M${X(74)} ${Y(486)}H${X(44)}m8 -6l-8 6 8 6M${X(126)} ${Y(486)}H${X(156)}m-8 -6l8 6 -8 6"/></g>`; });

  // ---- a blowout preventer closing round the pipe: bop x y valve type(a annular, p pipe rams, s shear rams) name. x is the pipe.
  K.bop = ([, x, y, id, t, nm], { G }) => { const h = t === 'a' ? 44 : 36, ram = s => { const X = v => f1(x + s * v), m = y + h / 2; return t === 'a' ? `<path d="M${X(52)} ${y + 8}Q${X(50)} ${y + 5} ${X(42)} ${y + 5}L${X(24)} ${y + 11}V${y + h - 7}H${X(52)}Z"/>` : t === 'p' ? `<path d="M${X(74)} ${m - 3}H${X(44)}V${y + 6}H${X(20)}V${y + h - 6}H${X(44)}V${m + 3}H${X(74)}Z"/>` : `<path d="M${X(74)} ${m - 3}H${X(44)}V${y + 6}H${X(26)}L${X(18)} ${s > 0 ? y + 9 : y + h - 9}L${X(26)} ${y + h - 6}H${X(44)}V${m + 3}H${X(74)}Z"/>`; };
    return hot(id, `<path class="eqp" ${G('h')} d="${t === 'a' ? `M${x - 58} ${y + h}V${y + 14}Q${x - 58} ${y} ${x - 40} ${y}H${x - 19}V${y + h}ZM${x + 58} ${y + h}V${y + 14}Q${x + 58} ${y} ${x + 40} ${y}H${x + 19}V${y + h}Z` : `M${x - 19} ${y}H${x - 46}V${y + 4}H${x - 80}V${y + h - 4}H${x - 46}V${y + h}H${x - 19}ZM${x + 19} ${y}H${x + 46}V${y + 4}H${x + 80}V${y + h - 4}H${x + 46}V${y + h}H${x + 19}Z`}"/>
      <g class="ram" data-ram="${id}" data-t="${t}"><g>${ram(-1)}</g><g>${ram(1)}</g></g><text class="sm" x="${x - 88}" y="${y + h / 2 - 3}" text-anchor="end">${id}</text><text class="sm wbn" x="${x - 88}" y="${y + h / 2 + 13}" text-anchor="end">${nm} <tspan data-bst="${id}"></tspan></text>`, 'vlv'); };
  K.bop.vlv = 1;

  // ---- the pressure window: the pressure at every depth of the open hole as the mud weight that would give it. Left of the window gas comes in, right of it the rock breaks. pdm x y w h
  const D0 = 2850, W0 = 1.2, W1 = 2.05;
  K.pdm = ([, x, y, w, h]) => { const X = m => f1(x + 14 + (m - W0) / (W1 - W0) * (w - 28)); let tk = '', tx = ''; for (const m of [1.3, 1.5, 1.7, 1.9]) { tk += `M${X(m)} ${y + h - 26}v5`; tx += lbl(X(m), y + h - 7, m.toFixed(1), 'sm'); }
    return `<g class="hot pdm" data-k="tag" data-id="PI-311" data-pd="${x},${y},${w},${h}"><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 10}" y="${y + 18}">Pressure in the well, as mud weight (sg)</text>
      <path class="bad" data-n="por"/><path class="bad brk" data-n="fra"/><path class="stl" data-n="stl"/><path class="lim" data-n="pol"/><path class="lim" data-n="frl"/><path class="ax" d="M${x + 14} ${y + h - 26}H${x + w - 14}${tk}"/><path class="mud" data-n="mud"/>${tx}
      <text class="sm" data-n="tg" x="${x + 24}">Gas comes in</text><text class="sm" data-n="tr" x="${x + w - 22}" text-anchor="end">Rock breaks</text><text class="sm" data-n="ts" x="${x + 24}">Steel casing</text><circle class="pth" data-n="ps" r="3.5"/><circle class="pth" data-n="pb" r="5"/></g>`; };

  // ---- a flare boom with its flame: boom x1 y1 x2 y2 tag
  K.boom = ([, x1, y1, x2, y2]) => { const n = 7, L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, wd = k => 11 - 7 * k / n, P = (k, s) => `${f1(x1 + ux * L * k / n - uy * s * wd(k))} ${f1(y1 + uy * L * k / n + ux * s * wd(k))}`; let d = `M${P(0, 1)}L${P(n, 1)}M${P(0, -1)}L${P(n, -1)}`; for (let k = 0; k < n; k++) d += `M${P(k, k % 2 ? 1 : -1)}L${P(k + 1, k % 2 ? -1 : 1)}M${P(k + 1, 1)}L${P(k + 1, -1)}`;
    return `<path class="lat bm" d="${d}"/><g class="flm" data-flm="1" transform="translate(${x2} ${y2})"><path class="o" d="M-4 2C-14 -14 2 -20 0 -36C12 -24 18 -10 6 2Z"/><path class="i" d="M-1 1C-6 -8 2 -12 2 -21C8 -12 9 -5 4 1Z"/></g>`; };

  /* ---- the platform at sea: sea x y w h, water line at y + 96. It rides on the waves; sky and sea follow the weather. */
  // the water, and the rain over it. Above 6.5 m the crests grow higher and longer and the rain flies with the wind
  const seaD = (x, y, w, h, a, o, wh = 0) => { const f = cl((wh - 6.5) / 7, 0, 1), sw = w / (72 - 44 * f), A = 6 + 17 * f, W = y + 96; let d = `M${x} ${W + a}`; for (let k = 0; k < 36 - 22 * f; k++) d += `q${f1(sw / 2)} ${f1((k + o) % 2 ? A : -A)} ${f1(sw)} 0t${f1(sw)} 0`; return d + `V${y + h}H${x}Z`; };
  const rnD = (x, y, w, wi) => { const f = cl((wi - 50) / 60, 0, 1), dx = f1(-7 - 19 * f), dy = f1(13 - 5 * f); return Array.from({ length: 60 + Math.round(90 * f) }, (_, k) => `M${x + (k * 53 % w)} ${y + (k * 29 % 86)}l${dx} ${dy}`).join(''); };
  K.sea = under(([, x, y, w, h], { N, i }) => { const g = N + 'q' + i, W = y + 96, wv = (a, o) => seaD(x, y, w, h, a, o);
    return `<defs><linearGradient id="${g}s" x2="0" y2="1"><stop offset="0" stop-color="#16263f"/><stop offset="1" stop-color="#31557c"/></linearGradient><linearGradient id="${g}w" x2="0" y2="1"><stop offset="0" stop-color="#2f7fb8" stop-opacity=".9"/><stop offset="1" stop-color="#0f2f4e"/></linearGradient><clipPath id="${g}c"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></clipPath></defs>
      <g clip-path="url(#${g}c)" class="wx" data-wx="${x},${y},${w},${h}"><rect x="${x}" y="${y}" width="${w}" height="110" fill="url(#${g}s)"/><rect class="gloom" data-n="gl" x="${x}" y="${y}" width="${w}" height="110"/><path class="rn" data-n="rn" d="${rnD(x, y, w, 0)}"/>
      <g class="hv b" data-hv=".6"><path class="wv2" data-n="w2" d="${wv(-4, 1)}"/></g>
      <g class="hv rig" data-hv=".8"><g transform="translate(${x + w - 330} ${W})">
        <path class="rc" d="M20 -22h22v66h-22zM168 -22h22v66h-22z"/><rect class="rc" x="4" y="40" width="202" height="17" rx="8"/><path class="rd" d="M-6 -40H216V-22H-6Z"/><path class="rd" d="M10 -58H78V-40H10ZM150 -54H206V-40H150Z"/><path class="rl" d="M88 -40L101 -92H113L126 -40M92 -56H122M95 -68H119M98 -80H116M88 -40L122 -56M126 -40L92 -56L119 -68M122 -56L95 -68L116 -80M95 -68"/><path class="rl" d="M206 -44L262 -78M206 -36L262 -74"/><path class="rl" d="M20 -58V-74L52 -86M20 -74L4 -66"/><path class="rf" d="M262 -76q-7 -8 1 -17q8 9 1 17z"/><path class="wsk" data-n="sock" d="M178 -54V-74"/><g transform="translate(178 -74)"><path class="sk" data-n="sk" d="M0 -4L26 -2V3L0 5Z"/></g><path class="rl" d="M107 -40V${h - 96}" opacity=".55"/></g></g>
      <g class="hv" data-hv="1"><path data-n="wf" d="${wv(0, 0)}" fill="url(#${g}w)" fill-opacity=".72"/><path class="wv1" data-n="w1" d="${wv(0, 0).replace(/V.*$/, '')}"/></g></g><rect class="wxf" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>`; });
  // the wave height on a staff, with the height at which drilling stops: staff x y h. The scale runs to 8 m, and to 16 m in a hurricane
  const stx = (x, y, h, top) => { const Y = m => f1(y + h - m / top * h); let d = `M${x} ${y}V${y + h}`; for (let k = 0; k <= 8; k++) d += `M${x} ${Y(k * top / 8)}h${k % 2 ? 6 : 11}`; return [d, `M${x - 9} ${Y(4.5)}h24`, f1(+Y(4.5) + 4.5)]; };
  K.staff = ([, x, y, h]) => `<g class="hot stf" data-k="tag" data-id="XI-706" data-st="${y},${h},${x}"><rect x="${x - 10}" y="${y - 6}" width="92" height="${h + 12}" fill="#000" fill-opacity="0"/><path class="ax" data-n="ax" d="${stx(x, y, h, 8)[0]}"/><path class="lm" data-n="lm" d="${stx(x, y, h, 8)[1]}"/><text class="sm" data-n="la" x="${x + 19}" y="${stx(x, y, h, 8)[2]}">4.5 m: alarm</text><text class="sm" data-n="lt" x="${x + 16}" y="${y + 5}">8 m</text><text class="sm" x="${x + 16}" y="${y + h + 4}">0</text><rect class="col" data-n="col" x="${x - 7}" y="${y + h}" width="5" height="0"/></g>`;

  K.sea.map = 1; // shown on the small map
  Schem.gens = { mw: () => 14, low: 3 }; Object.assign(Schem.on, { drl: S => Schem.on.hv(S) && !S.u.utl.tdShed });

  Schem.live.push((sc, S) => {
    if (!S.u.wct) return; const g = PL.get, u = S.u.wct;
    sc.querySelectorAll('[data-ram]').forEach(n => { const p = S.vlv[n.dataset.ram].pos, t = n.dataset.t, m = (1 - p / 100) * (t === 'a' ? 17 : t === 'p' ? 14 : 23), [a, b] = n.children; set(a, 'transform', `translate(${f1(m)} 0)`); set(b, 'transform', `translate(${f1(-m)} 0)`); n.classList.toggle('shut', p < 3); });
    sc.querySelectorAll('[data-bst]').forEach(n => { const p = S.vlv[n.dataset.bst].pos, s = p > 98 ? 'open' : p < 3 ? 'CLOSED' : 'moving'; if (n.textContent !== s) { n.textContent = s; n.setAttribute('class', p < 3 ? 'shut' : ''); } });
    sc.querySelectorAll('[data-n="gas"]').forEach(n => { const y0 = +n.closest('[data-id="BOP"]').querySelector('.wdk').getAttribute('y') - 10, w = n.closest('[data-id="BOP"]'), v = u.vg || 0, hh = cl(12 + v * 9, 12, 260), end = u.shut ? 250 : TOP, bot = BIT - u.gp * (BIT - end - 12), top = Math.max(end, bot - hh), m = v < 0.02 ? 0 : Math.round(cl(6 + v * 7, 6, BUB.length)), t = S.t || 0;
      [...n.children].forEach((c, k) => { const on = k < m; if (c._o !== on) { c._o = on; c.style.display = on ? '' : 'none'; } if (on) set(c, 'cy', f1(y0 + bot - ((BUB[k][2] + t * 0.04) % 1) * (bot - top))); }); const z = w.querySelector('[data-n="gz"]'); set(z, 'y', f1(y0 + top)); set(z, 'height', m ? f1(bot - top) : 0);
      set(w.querySelector('[data-n="kil"]'), 'height', f1(540 * cl(g('XI-314') / 100, 0, 1))); });
    sc.querySelectorAll('.wpip').forEach(n => { const h = S.u.utl.hur, p = !!(h && h.pk); if (n._p === p) return; n._p = p; n._d ??= n.getAttribute('d'); const m = /M([\d.]+) ([\d.]+)V/.exec(n._d), y = +m[2]; n.setAttribute('d', p ? `M${m[1]} ${y + 374}V${y + 544}h12V${y + 374}Z` : n._d); n.parentNode.querySelector('.wpak').style.display = p ? '' : 'none'; }); // hung off below the storm packer
    sc.querySelectorAll('[data-n="inf"]').forEach(n => n.classList.toggle('on', u.qinf > 2)); sc.querySelectorAll('[data-n="los"]').forEach(n => n.classList.toggle('on', u.qloss > 10));
    sc.querySelectorAll('[data-flm]').forEach(n => { const f = g('FI-310'); n.classList.toggle('on', f > 0.02); n.style.setProperty('--s', cl(0.6 + f / 5, 0.6, 1.5).toFixed(2)); });
    sc.querySelectorAll('.pdm').forEach(n => { const [x, y, w, h] = n.dataset.pd.split(',').map(Number), T = u.tvd, X = m => f1(x + 14 + (cl(m, W0, W1) - W0) / (W1 - W0) * (w - 28)), Y = d => f1(y + 28 + cl((d - D0) / (T * 1.02 - D0), 0, 1) * (h - 54)), fa = Math.max(0, u.ecd - u.mwWell) * GR * SHOE, sh = u.pc + GR * u.mwWell * SHOE + fa, at = d => (d < SHOE ? u.pc + (sh - u.pc) * d / SHOE : sh + (u.bhp - sh) * (d - SHOE) / Math.max(1, T - SHOE)) / GR / d, ms = at(SHOE), mb = u.bhp / GR / T;
      set(q(n, 'por'), 'd', `M${X(W0)} ${Y(SHOE)}H${X(u.pore)}V${Y(T)}H${X(W0)}Z`); set(q(n, 'fra'), 'd', `M${X(W1)} ${Y(SHOE)}H${X(FRAC)}V${Y(T)}H${X(W1)}Z`); set(q(n, 'pol'), 'd', `M${X(u.pore)} ${Y(SHOE)}V${Y(T)}`); set(q(n, 'frl'), 'd', `M${X(FRAC)} ${Y(SHOE)}V${Y(T)}`); set(q(n, 'stl'), 'd', `M${X(W0)} ${Y(SHOE)}H${X(W1)}`);
      let d = ''; for (let k = 0; k <= 12; k++) { const e = D0 + (T - D0) * k / 12; d += `${k ? 'L' : 'M'}${X(at(e))} ${Y(e)}`; } set(q(n, 'mud'), 'd', d);
      set(q(n, 'ps'), 'cx', X(ms)); set(q(n, 'ps'), 'cy', Y(SHOE)); set(q(n, 'pb'), 'cx', X(mb)); set(q(n, 'pb'), 'cy', Y(T)); q(n, 'ps').classList.toggle('al', ms - fa / GR / SHOE > FRAC); q(n, 'pb').classList.toggle('al', mb < u.pore || mb > FRAC);
      const m = (+Y(SHOE) + +Y(T)) / 2 + 5; set(q(n, 'tg'), 'y', f1(m)); set(q(n, 'tr'), 'y', f1(m)); set(q(n, 'ts'), 'y', f1(+Y(SHOE) - 7)); });
    // power and sea
    sc.querySelectorAll('.wx').forEach(n => { const a = g('XI-706'), wi = g('WI-707'), st = cl((wi - 24) / 24, 0, 1), k = Math.round(Math.max(a, 6.5) * 4) / 4 + '/' + Math.round(Math.max(wi, 50) / 5) * 5; if (k !== (n._wk || '6.5/50')) { n._wk = k; const [x, y, w, h] = n.dataset.wx.split(',').map(Number), [m, v] = k.split('/').map(Number), d = seaD(x, y, w, h, 0, 0, m); set(q(n, 'wf'), 'd', d); set(q(n, 'w1'), 'd', d.replace(/V.*$/, '')); set(q(n, 'w2'), 'd', seaD(x, y, w, h, -4, 1, m)); set(q(n, 'rn'), 'd', rnD(x, y, w, v)); } n.style.setProperty('--hv', f1(1 + Math.min(a, 6.5) * 1.9 + Math.max(0, a - 6.5) * 0.5) + 'px'); set(q(n, 'gl'), 'opacity', f1(st * 0.8)); set(q(n, 'rn'), 'opacity', f1(st * 0.7)); set(q(n, 'sk'), 'transform', `rotate(${f1(80 - cl(wi / 40, 0, 1) * 78)})`); });
    sc.querySelectorAll('.stf').forEach(n => { const [y, h, x] = n.dataset.st.split(',').map(Number), a = g('XI-706'), top = a > (n._top > 8 ? 7 : 7.6) ? 16 : 8, v = cl(a / top, 0, 1) * h; if ((n._top || 8) !== top) { const [d, l, t] = stx(x, y, h, top); set(q(n, 'ax'), 'd', d); set(q(n, 'lm'), 'd', l); set(q(n, 'la'), 'y', t); q(n, 'lt').textContent = top + ' m'; } n._top = top; set(q(n, 'col'), 'y', f1(y + h - v)); set(q(n, 'col'), 'height', f1(v)); q(n, 'col').classList.toggle('al', a > 4.5); }); // a hurricane does not fit on 8 m, so the scale doubles
  });

  /* ---- the rig from the crown block to the bit: rig x y, on a 270 x 590 sheet with the string at x = 130.
     The block comes down as the hole gets deeper (one 28 m stand from top to bottom); the last 130 units show the bit in the rock, enlarged. */
  const RC = 130, FLR = 312, SEA = 372, BED = 436, CUT = 452;
  K.rig = under(([, x, y], { G, N, i }) => {
    const g = N + 'r' + i, X = v => f1(x + v), Y = v => f1(y + v), c = RC, n = 7, hw = k => 88 - 68 * k / n, ly = k => FLR - (FLR - 26) * k / n;
    let lat = '', leg = `M${X(c - 88)} ${Y(FLR)}L${X(c - 20)} ${Y(26)}M${X(c + 88)} ${Y(FLR)}L${X(c + 20)} ${Y(26)}`;
    for (let k = 0; k < n; k++) { if (k) lat += `M${X(c - hw(k + 1))} ${Y(ly(k + 1))}L${X(c + hw(k))} ${Y(ly(k))}M${X(c + hw(k + 1))} ${Y(ly(k + 1))}L${X(c - hw(k))} ${Y(ly(k))}`; lat += `M${X(c - hw(k + 1))} ${Y(ly(k + 1))}H${X(c + hw(k + 1))}`; }
    let wav = `M${X(0)} ${Y(SEA)}`; for (let k = 0; k < 10; k++) wav += 'q13 -5 26 0'; let std = ''; for (let k = 0; k < 9; k++) std += `M${X(c - 74 + k * 4.4)} ${Y(FLR - 1)}L${X(c - 58 + k * 4)} ${Y(116)}`;
    let str = ''; for (let k = -1; k < 9; k++) str += `M${X(0)} ${Y(CUT + k * 22)}q34 ${k % 2 ? 7 : -5} 70 2t64 -3 64 4 62 -2`; let tw = ''; for (let k = -2; k < 26; k++) tw += `M${X(c - 5)} ${Y(50 + k * 12)}l10 -7`; let tw2 = ''; for (let k = -1; k < 10; k++) tw2 += `M${X(c - 13)} ${Y(CUT + k * 14)}l26 -11`;
    const zig = (n, s) => Array.from({ length: n }, (_, k) => `l${5 * s} ${k % 2 ? 6 : -6}l${5 * s} 0`).join('');
    return `<defs><linearGradient id="${g}s" x2="0" y2="1"><stop offset="0" stop-color="#2f7fb8" stop-opacity=".75"/><stop offset="1" stop-color="#123a5e" stop-opacity=".9"/></linearGradient><linearGradient id="${g}k" x2="0" y2="1"><stop offset="0" stop-color="#4d463c"/><stop offset="1" stop-color="#2d2a27"/></linearGradient><clipPath id="${g}p"><rect x="${X(c - 5)}" y="${Y(40)}" width="10" height="${FLR - 30}"/></clipPath><clipPath id="${g}q"><rect x="${X(c - 13)}" y="${Y(CUT + 8)}" width="26" height="86"/></clipPath><clipPath id="${g}r"><rect x="${X(0)}" y="${Y(CUT)}" width="260" height="${590 - CUT}"/></clipPath></defs>
      <rect x="${X(0)}" y="${Y(SEA)}" width="260" height="${BED - SEA}" fill="url(#${g}s)"/><path class="wav" d="${wav}"/><rect x="${X(0)}" y="${Y(BED)}" width="260" height="${590 - BED}" fill="url(#${g}k)"/><path class="wbed" d="M${X(0)} ${Y(BED)}H${X(260)}"/>
      <g clip-path="url(#${g}r)"><path class="wst rst" data-n="str" d="${str}"/></g>
      <path class="wleg" d="M${X(c - 70)} ${Y(FLR + 8)}V${Y(BED)}M${X(c + 70)} ${Y(FLR + 8)}V${Y(BED)}"/><path class="rbr" d="M${X(c - 70)} ${Y(FLR + 12)}L${X(c + 70)} ${Y(SEA - 6)}M${X(c + 70)} ${Y(FLR + 12)}L${X(c - 70)} ${Y(SEA - 6)}M${X(c - 70)} ${Y(SEA - 4)}H${X(c + 70)}"/>
      ${hot('DF', `<rect x="${X(c - 88)}" y="${Y(6)}" width="176" height="${BED - 6}" fill="#000" fill-opacity="0"/><path class="rsb" d="M${X(c - 88)} ${Y(FLR)}L${X(c - 20)} ${Y(26)}H${X(c + 20)}L${X(c + 88)} ${Y(FLR)}Z"/><path class="std" d="${std}"/><path class="rmb" d="M${X(c - 66)} ${Y(118)}H${X(c - 18)}"/><path class="lat" d="${lat}"/><path class="rlg" d="${leg}"/>
      <path class="wris" d="M${X(c - 11)} ${Y(FLR + 8)}V${Y(BED - 22)}H${X(c + 11)}V${Y(FLR + 8)}Z"/><path class="eqp" ${G('h')} d="M${X(c - 26)} ${Y(BED - 26)}H${X(c + 26)}V${Y(BED - 18)}H${X(c + 17)}V${Y(BED - 11)}H${X(c + 26)}V${Y(BED)}H${X(c - 26)}V${Y(BED - 11)}H${X(c - 17)}V${Y(BED - 18)}H${X(c - 26)}Z"/>
      <path class="rdl" data-n="dl" d=""/><path class="rfl" d="M${X(c + 16)} ${Y(20)}L${X(c + 105)} ${Y(FLR - 33)}M${X(c - 16)} ${Y(20)}L${X(c - 80)} ${Y(FLR - 4)}"/><path class="rgr" d="M${X(c - 20)} ${Y(30)}V${Y(FLR - 8)}M${X(c + 20)} ${Y(30)}V${Y(FLR - 8)}"/>
      <rect class="eqp" ${G('h')} x="${X(c - 26)}" y="${Y(24)}" width="52" height="8" rx="2"/><circle class="rsh" cx="${X(c - 13)}" cy="${Y(17)}" r="8"/><circle class="rsh" cx="${X(c)}" cy="${Y(15)}" r="9"/><circle class="rsh" cx="${X(c + 13)}" cy="${Y(17)}" r="8"/>
      <g clip-path="url(#${g}p)"><g data-n="stp"><rect class="rpp" x="${X(c - 4.5)}" y="${Y(60)}" width="9" height="${FLR - 40}"/><path class="rtw" data-n="tw" d="${tw}"/></g></g>
      <path class="hose" data-n="hs" d=""/>
      <g data-n="tb"><path class="rbk" d="M${X(c - 12)} ${Y(0)}H${X(c + 12)}L${X(c + 15)} ${Y(8)}V${Y(20)}L${X(c + 7)} ${Y(28)}H${X(c - 7)}L${X(c - 15)} ${Y(20)}V${Y(8)}Z"/><circle class="rsh" cx="${X(c)}" cy="${Y(11)}" r="7"/><path class="rlg" d="M${X(c - 6)} ${Y(28)}V${Y(36)}M${X(c + 6)} ${Y(28)}V${Y(36)}"/>
        <path class="eqp" ${G('h')} d="M${X(c - 21)} ${Y(38)}h6v26h-6zM${X(c + 21)} ${Y(38)}h-6v26h6z"/><rect class="rtd" x="${X(c - 15)}" y="${Y(36)}" width="30" height="32" rx="4"/><path class="rtl" d="M${X(c - 10)} ${Y(42)}V${Y(56)}M${X(c - 5)} ${Y(42)}V${Y(56)}M${X(c)} ${Y(42)}V${Y(56)}M${X(c + 5)} ${Y(42)}V${Y(56)}M${X(c + 10)} ${Y(42)}V${Y(56)}"/><path class="eqp" ${G('h')} d="M${X(c - 9)} ${Y(68)}H${X(c + 9)}L${X(c + 6)} ${Y(80)}H${X(c - 6)}Z"/></g>
      <rect class="wdk" x="${X(6)}" y="${Y(FLR)}" width="252" height="10" rx="2"/><path class="eqp" ${G('h')} d="M${X(c - 17)} ${Y(FLR - 5)}H${X(c + 17)}V${Y(FLR)}H${X(c - 17)}Z"/><path class="eqp" ${G('v')} d="M${X(10)} ${Y(FLR)}V${Y(FLR - 32)}L${X(17)} ${Y(FLR - 38)}H${X(38)}V${Y(FLR)}Z"/><path class="rwn" d="M${X(16)} ${Y(FLR - 28)}H${X(33)}V${Y(FLR - 14)}H${X(16)}Z"/>`)}
      ${hot('SI-101', `<rect x="${X(c - 24)}" y="${Y(FLR - 34)}" width="48" height="26" fill="#000" fill-opacity="0"/><path class="rar" data-n="ar" d="M${X(c - 15)} ${Y(FLR - 24)}c0 10 30 10 30 0m-5 3l5 -4 4 5"/>`, 'tag')}
      ${hot('WIC-102', `<rect x="${X(c + 84)}" y="${Y(FLR - 42)}" width="48" height="42" fill="#000" fill-opacity="0"/><path class="eqp" ${G('h')} d="M${X(c + 86)} ${Y(FLR)}V${Y(FLR - 9)}H${X(c + 128)}V${Y(FLR)}Z"/><circle class="rdr" cx="${X(c + 107)}" cy="${Y(FLR - 21)}" r="16"/><circle class="rdr i" cx="${X(c + 107)}" cy="${Y(FLR - 21)}" r="10"/><path class="rsp" d="M${X(c + 107)} ${Y(FLR - 31)}v20M${X(c + 97)} ${Y(FLR - 21)}h20"/><path class="rbp" data-n="bp" d="M${X(c + 124)} ${Y(FLR - 30)}a19 19 0 0 1 0 18"/><text class="sm" data-cvp="BV-102" x="${X(c + 107)}" y="${Y(FLR + 26)}" text-anchor="middle"></text>`, 'ctl')}
      <path class="rzg" d="M${X(0)} ${Y(CUT - 3)}${zig(26, 1)}v8${zig(26, -1)}Z"/><text class="sm" x="${X(8)}" y="${Y(BED - 44)}">Sea</text>
      ${hot('XI-107', `<path class="wmud" d="M${X(c - 34)} ${Y(CUT + 8)}V${Y(560)}l3 12 8 9H${X(c + 23)}l8 -9 3 -12V${Y(CUT + 8)}Z"/><path class="fl o" data-flow="FI-207" d="M${X(c - 24)} ${Y(566)}V${Y(CUT + 10)}"/><path class="fl o" data-flow="FI-207" d="M${X(c + 24)} ${Y(566)}V${Y(CUT + 10)}"/>
      <rect class="rpp" x="${X(c - 13)}" y="${Y(CUT + 8)}" width="26" height="86"/><g clip-path="url(#${g}q)"><path class="rtw b" data-n="tw2" d="${tw2}"/></g><g class="rsb2">${[-1, 1].map(s => `<path d="M${X(c + s * 13)} ${Y(478)}L${X(c + s * 31)} ${Y(484)}V${Y(506)}L${X(c + s * 13)} ${Y(512)}Z"/>`).join('')}</g>
      <path class="rfl2" data-flow="FI-201" d="M${X(c - 9)} ${Y(570)}l-13 12M${X(c + 9)} ${Y(570)}l13 12"/><path class="wbit" d="M${X(c - 14)} ${Y(544)}H${X(c + 14)}L${X(c + 31)} ${Y(556)}V${Y(568)}L${X(c + 20)} ${Y(580)}H${X(c - 20)}L${X(c - 31)} ${Y(568)}V${Y(556)}Z"/><g class="rbl" data-n="bl">${[0, 1, 2, 3].map(k => `<path data-b="${k}" d=""/>`).join('')}</g>`, 'tag')}`; });

  K.rig.map = 1;

  // ---- a round dial with two pointers: dial x y r kind(w: hook load and weight on bit, s: speed of the top drive and of the bit)
  const DA = v => (-225 + 270 * cl(v, 0, 1)) * Math.PI / 180;
  K.dial = ([, x, y, r, t]) => { const mx = t === 'w' ? 250 : 300, st = 50, red = t === 'w' ? 215 : null, P = (v, a) => `${f1(x + Math.cos(DA(v)) * a)} ${f1(y + Math.sin(DA(v)) * a)}`; let d = '', d2 = '', tx = '';
    for (let v = 0; v <= mx; v += 10) { const m = v % st === 0; (m ? d += `M${P(v / mx, r - 4)}L${P(v / mx, r - 14)}` : d2 += `M${P(v / mx, r - 4)}L${P(v / mx, r - 9)}`); if (m) { const a = DA(v / mx), q = r - 25; tx += lbl(x + Math.cos(a) * q, y + Math.sin(a) * q + 4.5, v, 'dtx'); } }
    let in2 = ''; if (t === 'w') { for (let v = 0; v <= 40; v += 5) in2 += `M${P(v / 40, r - 38)}L${P(v / 40, r - (v % 10 ? 42 : 45))}`; for (let v = 0; v <= 40; v += 10) { const a = DA(v / 40), q = r - 55; tx += lbl(x + Math.cos(a) * q, y + Math.sin(a) * q + 4.5, v, 'dtx o'); } } // the weight on the bit has a scale of its own, on the inner ring
    return hot(t === 'w' ? 'HI-103' : 'SI-101', `<g class="dial" data-dial="${t}" data-dc="${x},${y}"><circle class="rim" cx="${x}" cy="${y}" r="${r}"/><circle class="fc" cx="${x}" cy="${y}" r="${r - 4}"/>${red ? `<path class="rd" d="M${P(red / mx, r - 7)}A${r - 7} ${r - 7} 0 0 1 ${P(1, r - 7)}"/>` : ''}<path class="tk2" d="${d2}"/><path class="tk" d="${d}"/>${tx}<path class="tk2 o" d="${in2}"/>
      <path class="nd b" data-n="b" d="M${x - 3} ${y}L${x} ${y - r + (t === 'w' ? 46 : 14)}L${x + 3} ${y}Z"/><path class="nd a" data-n="a" d="M${x - 4} ${y + 12}L${x} ${y - r + 16}L${x + 4} ${y + 12}Z"/><circle class="hub" cx="${x}" cy="${y}" r="6"/>${lbl(x, y + r * 0.59, t === 'w' ? 'Hook load' : 'Top drive', 'dl a')}${lbl(x, y + r * 0.59 + 13.5, t === 'w' ? 'On the bit' : 'Bit', 'dl b')}${lbl(x, y + r * 0.59 + 26.5, t === 'w' ? 'tonnes' : 'rpm', 'dtx u')}</g>`, 'tag'); };

  // ---- weight against speed: where the bit drills smoothly, how fast, and where the string starts to stick and slip. dmap x y w h
  const R0 = 40, R1 = 220, WM = 40;
  K.dmap = ([, x, y, w, h], { N, i }) => { const X = r => f1(x + 44 + (r - R0) / (R1 - R0) * (w - 60)), Y = v => f1(y + h - 44 - v / WM * (h - 78)), g = N + 'm' + i; let gr = '', tx = ''; for (const r of [60, 100, 140, 180, 220]) { gr += `M${X(r)} ${Y(0)}V${Y(WM)}`; tx += lbl(X(r), +Y(0) + 17, r, 'sm'); } for (const v of [10, 20, 30, 40]) { gr += `M${X(R0)} ${Y(v)}H${X(R1)}`; tx += `<text class="sm" x="${+X(R0) - 7}" y="${+Y(v) + 4.5}" text-anchor="end">${v}</text>`; }
    return `<g class="hot dmap" data-k="tag" data-id="XI-108" data-dm="${x},${y},${w},${h}"><defs><clipPath id="${g}"><rect x="${X(R0)}" y="${Y(WM)}" width="${f1(w - 60)}" height="${f1(h - 78)}"/></clipPath></defs><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 10}" y="${y + 19}">Weight on the bit (t) against top drive speed (rpm)</text><path class="gr" d="${gr}"/>${tx}
      <g clip-path="url(#${g})"><path class="bad" data-n="ss"/><rect class="hvy" x="${X(R0)}" y="${Y(WM)}" width="${f1(w - 60)}" height="${f1(+Y(32) - +Y(WM))}"/><path class="lim" data-n="sl"/><path class="lim o" d="M${X(R0)} ${Y(32)}H${X(R1)}"/>${[10, 20, 30, 40].map(v => `<path class="iso" data-iso="${v}"/>`).join('')}<path class="trl" data-n="tr"/></g>
      ${[10, 20, 30, 40].map(v => `<text class="sm ist" data-ist="${v}" text-anchor="end">${v} m/h</text>`).join('')}<text class="sm" data-n="st" x="${+X(R0) + 9}">Stick-slip</text><text class="sm" x="${+X(R1) - 6}" y="${+Y(36) + 5}" text-anchor="end">Too heavy for the bit</text><path class="ax" d="M${X(R0)} ${Y(WM)}V${Y(0)}H${X(R1)}"/>
      <circle class="spr" data-n="sp" r="10"/><circle class="pth" data-n="pt" r="6"/><circle class="spr" cx="${x + 54}" cy="${y + h - 11}" r="6"/><text class="sm" x="${x + 66}" y="${y + h - 6.5}">Setpoints</text><circle class="pth" cx="${x + 148}" cy="${y + h - 11}" r="4.5"/><text class="sm" x="${x + 158}" y="${y + h - 6.5}">Now</text><path class="iso" d="M${x + 204} ${y + h - 11}h20"/><text class="sm" x="${x + 230}" y="${y + h - 6.5}">Same drilling rate</text></g>`; };

  K.dmap.map = 1;

  Schem.live.push((sc, S) => {
    if (!S.u.drl) return; const g = PL.get, u = S.u.drl, rpm = g('SI-101'), wob = g('WI-102'), on = wob > 1, t = S.t || 0;
    // how far the bit runs ahead of or behind the top drive while the string winds up
    const ph = Math.sin(t * 1.7), bitR = Math.max(0, rpm * (1 + Math.min(1.25, u.ss * 1.4) * ph));
    sc.querySelectorAll('[data-n="tb"]').forEach(n => { const p = n.closest('[data-id="DF"]'), yb = 48 + (u.depth % 28) / 28 * 150 - (on ? 0 : 9), r = p.querySelector('.rsh'), x = +r.getAttribute('cx') + 13, y = +r.getAttribute('cy') - 17; set(n, 'transform', `translate(0 ${f1(yb)})`);
      let d = ''; for (const k of [-9, -5, -1.5, 1.5, 5, 9]) d += `M${f1(x + k * 1.6)} ${f1(y + 22)}L${f1(x + k)} ${f1(y + yb + 4)}`; set(p.querySelector('[data-n="dl"]'), 'd', d); set(p.querySelector('[data-n="hs"]'), 'd', `M${f1(x - 96)} ${f1(y + 150)}C${f1(x - 90)} ${f1(y + yb + 118)} ${f1(x - 34)} ${f1(y + yb + 104)} ${f1(x - 15)} ${f1(y + yb + 46)}`); });
    { const h = S.u.utl && S.u.utl.hur, off = !!(h && h.pk); sc.querySelectorAll('[data-n="stp"],[data-n="ar"]').forEach(n => { if (n._off !== off) { n._off = off; n.style.display = off ? 'none' : ''; } }); } // the string hangs in the well, nothing under the top drive
    const spin = (n, v) => { const q = v < 3 ? 0 : cl(Math.round(v / 10) * 10, 10, 260); if (n._v === q) return; n._v = q; n.classList.toggle('on', q > 0); if (q) n.style.setProperty('--d', (60 / q * 1.6).toFixed(2) + 's'); };
    sc.querySelectorAll('[data-n="tw"],[data-n="ar"]').forEach(n => spin(n, rpm)); sc.querySelectorAll('[data-n="tw2"]').forEach(n => { spin(n, rpm); n.classList.toggle('stk', u.ss > 0.85); });
    sc.querySelectorAll('[data-n="bl"]').forEach(n => { const w = n.parentNode.querySelector('.wbit'); if (!n._x) { const m = /M([\d.]+) ([\d.]+)/.exec(w.getAttribute('d')); n._x = [+m[1] + 14, +m[2]]; } const a = t * 1.3 + u.ss * 1.6 * ph; [...n.children].forEach((c, k) => { const z = a * (rpm > 3 ? 1 : 0) + k * Math.PI / 2, s = Math.sin(z), f = Math.cos(z) > -0.05, [x, y] = n._x, X = m => f1(x + s * m); c.style.display = f ? '' : 'none'; if (f) set(c, 'd', `M${X(13)} ${y + 2}Q${X(33)} ${y + 12} ${X(30)} ${y + 24}Q${X(24)} ${y + 35} ${X(8)} ${y + 37}`); }); });
    sc.querySelectorAll('[data-n="str"]').forEach(n => set(n, 'transform', `translate(0 ${f1(-(u.depth * 14 % 44))})`));
    sc.querySelectorAll('[data-n="bp"]').forEach(n => n.classList.toggle('on', S.vlv['BV-102'].pos < 5));
    sc.querySelectorAll('[data-dial]').forEach(n => { const [x, y] = n.dataset.dc.split(','), w = n.dataset.dial === 'w', a = w ? g('HI-103') / 250 : rpm / 300, b = w ? wob / 40 : bitR / 300, D = v => f1(-135 + 270 * cl(v, 0, 1)); set(q(n, 'a'), 'transform', `rotate(${D(a)} ${x} ${y})`); set(q(n, 'b'), 'transform', `rotate(${D(b)} ${x} ${y})`); });
    sc.querySelectorAll('.dmap').forEach(n => { const [x, y, w, h] = n.dataset.dm.split(',').map(Number), X = r => f1(x + 44 + (cl(r, R0, R1) - R0) / (R1 - R0) * (w - 60)), Y = v => f1(y + h - 44 - cl(v, 0, WM) / WM * (h - 78)), sl = r => 18 * (0.9 + 0.857 - u.stick) * r / 110, W = S.u.wct, M = S.u.mud;
      const r9 = Math.min(R1, WM * 110 / 18 / (1.757 - u.stick)); set(q(n, 'ss'), 'd', `M${X(R0)} ${Y(WM)}V${Y(sl(R0))}L${X(r9)} ${Y(sl(r9))}V${Y(WM)}Z`); set(q(n, 'sl'), 'd', `M${X(R0)} ${Y(sl(R0))}L${X(r9)} ${Y(sl(r9))}`); set(q(n, 'st'), 'y', f1((+Y(sl(60)) + +Y(32)) / 2 + 2));
      const k0 = 45 * (0.25 + 0.75 * u.bit) * Math.exp(-6 * Math.max(-0.05, (W.ecd || 1.6) - W.pore)) * (0.35 + 0.65 * cl(M.q / 2400, 0, 1)) * (W.pore > 1.5 ? 1.6 : 1); n._k = n._k ? n._k + (k0 - n._k) * 0.05 : k0; const at = (v, r) => 18 * Math.pow(v / n._k / Math.pow(r / 140, 0.65), 1 / 1.05);
      n.querySelectorAll('[data-iso]').forEach(c => { const v = +c.dataset.iso; let d = ''; for (let r = R0; r <= R1; r += 12) d += `${d ? 'L' : 'M'}${X(r)} ${f1(y + h - 44 - Math.min(at(v, r), WM + 6) / WM * (h - 78))}`; set(c, 'd', d); });
      let last = -9; n.querySelectorAll('[data-ist]').forEach(c => { const v = at(+c.dataset.ist, 210), ok = v < 30.5 && v > 2 && v - last > 3; if (ok) last = v; c.style.display = ok ? '' : 'none'; if (ok) { set(c, 'x', +X(R1) - 6); set(c, 'y', f1(+Y(v) - 6)); } });
      const c = S.ctl, rs = c['SIC-101'].mode === 'MAN' ? 220 * c['SIC-101'].op / 100 : c['SIC-101'].sp, ws = c['WIC-102'].mode === 'MAN' ? 40 * c['WIC-102'].op / 100 : c['WIC-102'].sp; set(q(n, 'sp'), 'cx', X(rs)); set(q(n, 'sp'), 'cy', Y(ws)); set(q(n, 'pt'), 'cx', X(rpm)); set(q(n, 'pt'), 'cy', Y(wob)); q(n, 'pt').classList.toggle('al', g('XI-108') > 60 || wob > 32);
      const T = n._t ||= []; if (T.length && t < T[T.length - 1][0]) T.length = 0; if (!T.length || t - T[T.length - 1][0] > 4) { T.push([t, rpm, wob]); if (T.length > 30) T.shift(); set(q(n, 'tr'), 'd', T.map((e, k) => `${k ? 'L' : 'M'}${X(e[1])} ${Y(e[2])}`).join('')); } });
  });
  // ---- drilling: the rig on the left from the crown block to the bit, the driller's console on the right
  PL.U.drl.main = [64, 4, 366, 340, 220, -36];
  PL.U.drl.graph = [498, 306, 494, 286];
  PL.U.drl.g = [
    ['rig', 176, 4, 260, 590],
    ['c', 8, 150, 'SIC-101'], ['sg', 156, 178, 284, 178], ['v', 8, 216, 'TI-106'], ['ld', 134, 236, 220, 236, 284, 226],
    ['go', 76, 292, 'mud', 'Mud system'], ['L', '131,292 210,292 210,154', 'g', 'FI-201'], ['L', '295,344 76,344 76,308', 'o', 'FI-207'], ['ar', 76, 310, 'u'], ['t', 84, 364, 'Mud and cuttings', 13],
    ['go', 76, 420, 'wct', 'Well control'], ['ld', 136, 420, 280, 420],
    ['v', 8, 456, 'ZI-104'], ['v', 8, 502, 'RI-105'], ['v', 8, 548, 'XI-107'], ['ld', 134, 568, 272, 568],
    ['dial', 566, 100, 92, 'w'], ['v', 668, 26, 'HI-103', 'n'], ['v', 668, 76, 'WI-102', 'n'], ['dial', 896, 100, 92, 's'],
    ['c', 498, 226, 'WIC-102'], ['sg', 520, 283, 520, 295, 442, 295],
    ['v', 668, 236, 'XI-108', 'n'], ['t', 804, 252, 'How hard the string', 13], ['t', 804, 269, 'sticks and slips', 13],
    ['dmap', 498, 306, 494, 286],
  ];

  // ---- well control: the well on the left, the way out through the choke on the right, and what the pressures mean
  PL.U.wct.main = [8, 146, 384, 230, 220, 70];
  PL.U.wct.graph = [580, 408, 412, 190];
  PL.U.wct.g = [
    ['well', 190, 10, 200, 580], ['bop', 290, 170, 'XV-301', 'a', 'Annular'], ['bop', 290, 220, 'XV-302', 'p', 'Pipe rams'], ['bop', 290, 276, 'XV-303', 's', 'Shear rams'], ['eqb', 20, 122, 'BOP', 'BOP controls', 132],
    ['v', 20, 14, 'PI-202'], ['ld', 146, 34, 284, 34], ['t', 24, 72, 'Drill pipe pressure', 13], ['go', 446, 34, 'drl', 'Drill string'],
    ['grp', 8, 344, 154, 163, 'Gas in the well'], ['v', 22, 372, 'XI-312', 'n'], ['v', 22, 417, 'XI-313', 'n'], ['v', 22, 462, 'XI-314', 'n'], ['ld', 162, 420, 268, 420],
    ['v', 22, 536, 'PI-311'], ['ld', 148, 556, 276, 556], ['t', 24, 594, 'Bottom-hole pressure', 13],
    ['L', '309,266 470,266', 'r', 'PI-307'], ['L', '470,266 470,140 596,140', 'r', 'PI-307'], ['xv', 418, 266, 'XV-304', 'b'], ['v', 486, 176, 'PI-307'], ['ld', 486, 196, 472, 196], ['t', 402, 316, 'Choke line', 13],
    ['c', 522, 30, 'PIC-202'], ['cv', 596, 140, 'CV-305', 'b'], ['L', '596,140 672,140 672,236 716,236', 'r', 'FI-310'], ['ar', 712, 236, 'r'],
    ['col', 716, 186, 56, 160, 'MGS', null], ['t', 784, 262, 'Mud-gas', 13], ['t', 784, 279, 'separator', 13], ['L', '744,186 744,120 836,120', 'f', 'FI-310'], ['boom', 836, 120, 954, 58], ['v', 768, 142, 'FI-310'], ['ld', 780, 142, 780, 122],
    ['L', '744,346 744,374 812,374', 'o', 'FI-310'], ['go', 872, 374, 'mud', 'To pits'],
    ['v', 404, 456, 'XI-309'], ['ld', 404, 476, 326, 476], ['t', 404, 446, 'Most the shoe can take', 13], ['pdm', 580, 408, 412, 190],
  ];

  // ---- power and marine: three gas turbines on one switchboard, the seawater lift, and the weather that rocks it all
  PL.U.utl.main = [24, 20, 390, 250, 60];
  PL.U.utl.graph = [684, 8, 308, 282];
  PL.U.utl.g = [
    ['L', '560,22 82,22 82,74', 'f', 'GTG-701A'], ['L', '282,22 282,74', 'f', 'GTG-701B'], ['L', '482,22 482,74', 'f', 'GTG-701C'], ['go', 612, 22, 'gas', 'Fuel gas'],
    ['gtg', 20, 94, 'GTG-701A'], ['gtg', 220, 94, 'GTG-701B'], ['gtg', 420, 94, 'GTG-701C'],
    ['ele', '180,115 180,206', 'ga'], ['brk', 180, 168, 'ga', 'GTG-701'], ['ele', '380,115 380,206', 'gb'], ['brk', 380, 168, 'gb', 'GTG-701'], ['ele', '580,115 580,206', 'gc'], ['brk', 580, 168, 'gc', 'GTG-701'],
    ['bus', 20, 206, 640, 'hv', 'GTG-701'], ['t', 24, 196, '11 kV switchboard', 13],
    ['ele', '90,206 90,262', 'drl'], ['brk', 90, 236, 'drl', 'GTG-701'], ['go', 96, 278, 'drl', 'Drilling package'], ['ele', '270,206 270,262', 'hv'], ['brk', 270, 236, 'hv', 'GTG-701'], ['go', 270, 278, 'exp', 'Oil export'], ['ele', '430,206 430,262', 'hv'], ['brk', 430, 236, 'hv', 'GTG-701'], ['t', 384, 282, 'Living quarters', 13], ['ele', '580,206 580,262', 'hv'], ['brk', 580, 236, 'hv', 'GTG-701'], ['t', 538, 282, 'Seawater lift', 13],
    ['grp', 684, 8, 308, 282, 'Power balance'], ['pbal', 698, 38, 280], ['v', 698, 100, 'JI-701', 'n'], ['t', 834, 125, 'Power asked for', 13], ['v', 698, 148, 'JI-702', 'n'], ['t', 834, 173, 'Power made', 13], ['v', 698, 196, 'XI-709', 'n'], ['t', 834, 221, 'Spare on the machines', 13], ['t', 698, 260, 'Below 3 MW spare, one trip sheds the drill', 13], ['t', 698, 277, 'floor. Keep a third machine ready.', 13],
    ['sea', 8, 312, 984, 286],
    ['L', '80,540 80,356 170,356', 'w', 'P-703A'], ['L', '170,540 170,356', 'w', 'P-703B'], ['L', '260,540 260,356', 'w', 'P-703C'], ['pump', 80, 540, 'P-703A'], ['pump', 170, 540, 'P-703B'], ['pump', 260, 540, 'P-703C'], ['t', 24, 338, 'Seawater, taken 40 m below the surface', 13],
    ['L', '170,356 520,356', 'w', 'FI-703'], ['ar', 524, 356, 'r'], ['v', 352, 372, 'FI-703'], ['ld', 415, 372, 415, 358], ['t', 404, 346, 'Cooling, fire water', 13],
    ['staff', 472, 462, 120],
    ['eqb', 592, 478, 'HELI', 'Helideck and crew', 390], ['spl', 790, 478, '', 192], ['v', 592, 532, 'XI-710', 'n'], ['v', 724, 532, 'WI-707', 'n'], ['v', 856, 532, 'XI-706', 'n'],
  ];

  // in a hurricane the storm plan stands next to the helideck button, and in no other assignment
  { const wet = () => !!(window.StormUI && StormUI.on()), heli = PL.U.utl.g.find(e => e[3] === 'HELI');
    Object.defineProperty(heli, 5, { enumerable: true, get: () => wet() ? 190 : 390 });
    K.spl = ([, x, y, , w]) => !wet() ? '' : `<g class="eqb hot" data-storm="open" tabindex="0" role="button" aria-label="Storm plan" transform="translate(${x},${y})"><rect class="frame" width="${w}" height="28" rx="6"/><text x="${w / 2}" y="18" text-anchor="middle">Storm plan <tspan data-storm-n=""></tspan></text></g>`; }

  // ---- the export compressor on its gas turbine, the surge map, and where the gas goes
  Schem.smap['K-501'] = { tag: 'XI-503', t: 'K-501: head (%) against flow (%)', m0: 0.17, rpm: [[0.8, '7,200'], [0.9, '8,200'], [1, '9,100']], now: S => ({ run: S.pmp['K-501'].run, n: PL.get('SI-501') / 9060, m: PL.get('XI-503') / 100, set: S.ctl['FIC-502'].mode === 'MAN' ? 0 : S.ctl['FIC-502'].sp / 100, lo: 0.08 }) };
  // three bars: export, own fuel, flare: gwt x y w h
  const GW = [['To shore', '#e07a2e', () => PL.get('FI-505')], ['Own turbines', '#e5b84c', S => S.u.utl ? S.u.utl.fuel : 0], ['Flare', '#e2574c', () => PL.get('FI-FLR')]], GM = 0.8;
  K.gwt = ([, x, y, w, h]) => `<g class="hot egr" data-k="tag" data-id="FI-505" data-gw="${w - 24}"><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 12}" y="${y + 19}">Where the gas goes (MSm³/d)</text>${GW.map(([t, c], k) => { const Y = y + 36 + k * 36; return `<text class="sm" x="${x + 12}" y="${Y + 12}">${t}</text><text class="sm" data-n="v${k}" x="${x + w - 12}" y="${Y + 12}" text-anchor="end"></text><rect class="lgb" x="${x + 12}" y="${Y + 17}" width="${w - 24}" height="8" rx="3"/><rect data-n="r${k}" x="${x + 12}" y="${Y + 17}" height="8" rx="3" width="0" fill="${c}"/>`; }).join('')}<text class="sm" x="${x + 12}" y="${y + 160}">Gas that cannot go to shore is burnt</text><text class="sm" x="${x + 12}" y="${y + 177}">at the flare boom.</text></g>`;
  K.gwt.map = 1;
  Schem.live.push((sc, S) => sc.querySelectorAll('[data-gw]').forEach(n => GW.forEach(([, , f], k) => { const v = f(S) || 0, t = v.toFixed(2), e = q(n, 'v' + k); set(q(n, 'r' + k), 'width', f1(+n.dataset.gw * cl(v / GM, 0.003, 1))); if (e._t !== t) { e._t = t; e.textContent = t; } })));

  PL.U.gas.main = [222, 20, 394, 330, 260]; PL.U.gas.graph = [6, 410, 430, 188];
  PL.U.gas.g = [
    ['go', 76, 180, 'sep', 'From separator'], ['L', '146,180 200,180', 'f', 'FI-505'], ['col', 200, 104, 52, 166, 'D-508', 'LI-508'], ['t', 196, 92, 'Scrubber', 13], ['L', '252,130 532,130 532,196', 'f', 'FI-505'],
    ['L', '226,270 226,300 308,300', 'w'], ['cv', 270, 300, 'LV-508', 'b'], ['ar', 312, 300, 'r'], ['t', 322, 305, 'Closed drain', 13], ['c', 6, 226, 'LIC-508'],
    ['trn', 300, 246, 'K-501', 'gt', ''], ['L', '411,350 411,284', 'f', 'SI-501'], ['cv', 411, 322, 'SV-501'], ['t', 330, 350, 'Fuel gas', 13], ['c', 440, 314, 'PIC-401'], ['v', 330, 146, 'SI-501'], ['ld', 392, 186, 392, 206],
    ['L', '612,196 612,130 764,130', 'f', 'FI-505'], ['go', 876, 130, 'gas', 'Export pipeline to shore'], ['L', '612,130 612,60 532,60 532,130', 'f', 'FV-502&K-501'], ['cv', 572, 60, 'FV-502', 'b'], ['c', 364, 4, 'FIC-502'],
    ['v', 642, 150, 'TI-509'], ['ld', 660, 150, 660, 132], ['v', 780, 158, 'PI-504'], ['ld', 800, 158, 800, 146], ['v', 780, 204, 'FI-505'],
    ['L', '172,180 172,380 640,380', 'f', 'FI-FLR'], ['cv', 230, 380, 'PV-406'], ['c', 6, 326, 'PIC-406'], ['go', 698, 380, 'utl', 'Flare boom'], ['v', 780, 352, 'FI-FLR'], ['ld', 780, 380, 753, 380],
    ['smap', 6, 410, 430, 188, 'K-501'], ['gwt', 446, 410, 270, 188],
    ['grp', 726, 410, 272, 188, 'The machine'], ['v', 734, 440, 'XI-503', 'n'], ['t', 736, 508, 'PIC-401 holds the separator pressure', 13], ['t', 736, 525, 'with the speed of the turbine.', 13], ['t', 736, 554, 'Liquid in the scrubber wrecks the', 13], ['t', 736, 571, 'wheels, so a high level trips it.', 13],
  ];
})();
