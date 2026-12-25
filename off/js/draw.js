/* Skerry Deep: the well control and the power and marine drawings, with the symbols only they need. The other units' drawings are in units.js. */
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
      <path class="wpip" d="M${X(94)} ${Y(0)}V${Y(544)}H${X(106)}V${Y(0)}Z"/><rect class="wkil" data-n="kil" x="${X(96.5)}" y="${Y(2)}" width="7" height="0"/><path class="wbit" d="M${X(90)} ${Y(540)}H${X(110)}L${X(113)} ${Y(552)}L${X(106)} ${Y(560)}H${X(94)}L${X(87)} ${Y(552)}Z"/>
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

  // ---- a gas turbine generator: gtg x y machine; y is the shaft
  K.gtg = ([, x, y, id], { G, trip }) => `<g class="hot" data-k="pmp" data-id="${id}"><path class="eqp" ${G('v')} d="M${x} ${y - 46}H${x + 34}V${y - 20}H${x}Z"/><path class="det" d="M${x + 5} ${y - 40}H${x + 29}M${x + 5} ${y - 34}H${x + 29}M${x + 5} ${y - 28}H${x + 29}"/><path class="eqp" ${G('v')} d="M${x + 106} ${y - 18}V${y - 52}H${x + 122}V${y - 18}Z"/>
      <path class="eqp mch" data-pmp="${id}" d="M${x + 4} ${y - 24}L${x + 48} ${y - 13}V${y - 19}H${x + 74}V${y - 12}L${x + 124} ${y - 25}V${y + 25}L${x + 74} ${y + 12}V${y + 19}H${x + 48}V${y + 13}L${x + 4} ${y + 24}Z"/><path class="imp2" d="M${x + 14} ${y - 19}V${y + 19}M${x + 23} ${y - 17}V${y + 17}M${x + 32} ${y - 15}V${y + 15}M${x + 41} ${y - 13}V${y + 13}M${x + 88} ${y - 14}V${y + 14}M${x + 100} ${y - 17}V${y + 17}M${x + 112} ${y - 20}V${y + 20}"/>${trip(x + 61, y)}
      <path class="nsh" d="M${x + 124} ${y}H${x + 136}"/><rect class="eqp" ${G('h')} x="${x + 136}" y="${y - 21}" width="48" height="42" rx="7"/>${lbl(x + 160, y + 5, 'G')}<text class="sm" x="${x + 58}" y="${y + 43}" text-anchor="middle">${id}</text><text class="sm gst" x="${x + 58}" y="${y + 59}" text-anchor="middle" data-gst="${id}"></text></g>`;
  K.gtg.pmp = 1;

  // ---- running capacity against demand: pbal x y w
  K.pbal = ([, x, y, w]) => { const s = (w - 8) / 3; let c = ''; for (let k = 0; k < 3; k++) c += `<rect class="cap" data-cap="${k}" x="${f1(x + k * (s + 4))}" y="${y}" width="${f1(s)}" height="26" rx="4"/>`; return `<g class="hot pbal" data-k="tag" data-id="XI-709" data-pb="${x},${w}">${c}<rect class="dem" data-n="dem" x="${x}" y="${y + 7}" width="0" height="12" rx="3"/><text class="sm" data-n="t" x="${x}" y="${y + 43}"></text></g>`; };

  /* ---- the platform at sea: sea x y w h, water line at y + 96. It rides on the waves; sky and sea follow the weather. */
  K.sea = under(([, x, y, w, h], { N, i }) => { const g = N + 'q' + i, W = y + 96, sw = w / 72, wv = (a, o) => { let d = `M${x} ${W + a}`; for (let k = 0; k < 36; k++) d += `q${f1(sw / 2)} ${(k + o) % 2 ? 6 : -6} ${f1(sw)} 0t${f1(sw)} 0`; return d + `V${y + h}H${x}Z`; };
    return `<defs><linearGradient id="${g}s" x2="0" y2="1"><stop offset="0" stop-color="#16263f"/><stop offset="1" stop-color="#31557c"/></linearGradient><linearGradient id="${g}w" x2="0" y2="1"><stop offset="0" stop-color="#2f7fb8" stop-opacity=".9"/><stop offset="1" stop-color="#0f2f4e"/></linearGradient><clipPath id="${g}c"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></clipPath></defs>
      <g clip-path="url(#${g}c)" class="wx"><rect x="${x}" y="${y}" width="${w}" height="110" fill="url(#${g}s)"/><rect class="gloom" data-n="gl" x="${x}" y="${y}" width="${w}" height="110"/><path class="rn" data-n="rn" d="${Array.from({ length: 60 }, (_, k) => `M${x + (k * 53 % w)} ${y + (k * 29 % 86)}l-7 13`).join('')}"/>
      <g class="hv b" data-hv=".6"><path class="wv2" d="${wv(-4, 1)}"/></g>
      <g class="hv rig" data-hv=".8"><g transform="translate(${x + w - 330} ${W})">
        <path class="rc" d="M20 -22h22v66h-22zM168 -22h22v66h-22z"/><rect class="rc" x="4" y="40" width="202" height="17" rx="8"/><path class="rd" d="M-6 -40H216V-22H-6Z"/><path class="rd" d="M10 -58H78V-40H10ZM150 -54H206V-40H150Z"/><path class="rl" d="M88 -40L101 -92H113L126 -40M92 -56H122M95 -68H119M98 -80H116M88 -40L122 -56M126 -40L92 -56L119 -68M122 -56L95 -68L116 -80M95 -68"/><path class="rl" d="M206 -44L262 -78M206 -36L262 -74"/><path class="rl" d="M20 -58V-74L52 -86M20 -74L4 -66"/><path class="rf" d="M262 -76q-7 -8 1 -17q8 9 1 17z"/><path class="wsk" data-n="sock" d="M178 -54V-74"/><g transform="translate(178 -74)"><path class="sk" data-n="sk" d="M0 -4L26 -2V3L0 5Z"/></g><path class="rl" d="M107 -40V${h - 96}" opacity=".55"/></g></g>
      <g class="hv" data-hv="1"><path d="${wv(0, 0)}" fill="url(#${g}w)" fill-opacity=".72"/><path class="wv1" d="${wv(0, 0).replace(/V.*$/, '')}"/></g></g><rect class="wxf" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>`; });
  // the wave height on a staff, with the height at which drilling stops: staff x y h
  K.staff = ([, x, y, h]) => { const Y = m => f1(y + h - m / 8 * h); let d = ''; for (let m = 0; m <= 8; m += 1) d += `M${x} ${Y(m)}h${m % 2 ? 6 : 11}`; return `<g class="hot stf" data-k="tag" data-id="XI-706" data-st="${y},${h}"><rect x="${x - 10}" y="${y - 6}" width="92" height="${h + 12}" fill="#000" fill-opacity="0"/><path class="ax" d="M${x} ${y}V${y + h}${d}"/><rect class="col" data-n="col" x="${x - 7}" y="${y + h}" width="5" height="0"/><path class="lm" d="M${x - 9} ${Y(4.5)}h24"/><text class="sm" x="${x + 19}" y="${+Y(4.5) + 4.5}">4.5 m: alarm</text><text class="sm" x="${x + 16}" y="${+Y(8) + 5}">8 m</text><text class="sm" x="${x + 16}" y="${+Y(0) + 4}">0</text></g>`; };

  K.sea.map = 1; // shown on the small map
  Object.assign(Schem.on, { ga: S => S.pmp['GTG-701A'].run && S.u.utl.rt['GTG-701A'] >= 90, gb: S => S.pmp['GTG-701B'].run && S.u.utl.rt['GTG-701B'] >= 90, gc: S => S.pmp['GTG-701C'].run && S.u.utl.rt['GTG-701C'] >= 90, hv: S => ['A', 'B', 'C'].some(k => S.pmp['GTG-701' + k].run), drl: S => Schem.on.hv(S) && !S.u.utl.tdShed });

  Schem.live.push((sc, S) => {
    if (!S.u.wct) return; const g = PL.get, u = S.u.wct;
    sc.querySelectorAll('[data-ram]').forEach(n => { const p = S.vlv[n.dataset.ram].pos, t = n.dataset.t, m = (1 - p / 100) * (t === 'a' ? 17 : t === 'p' ? 14 : 23), [a, b] = n.children; set(a, 'transform', `translate(${f1(m)} 0)`); set(b, 'transform', `translate(${f1(-m)} 0)`); n.classList.toggle('shut', p < 3); });
    sc.querySelectorAll('[data-bst]').forEach(n => { const p = S.vlv[n.dataset.bst].pos, s = p > 98 ? 'open' : p < 3 ? 'CLOSED' : 'moving'; if (n.textContent !== s) { n.textContent = s; n.setAttribute('class', p < 3 ? 'shut' : ''); } });
    sc.querySelectorAll('[data-n="gas"]').forEach(n => { const y0 = +n.closest('[data-id="BOP"]').querySelector('.wdk').getAttribute('y') - 10, w = n.closest('[data-id="BOP"]'), v = u.vg || 0, hh = cl(12 + v * 9, 12, 260), end = u.shut ? 250 : TOP, bot = BIT - u.gp * (BIT - end - 12), top = Math.max(end, bot - hh), m = v < 0.02 ? 0 : Math.round(cl(6 + v * 7, 6, BUB.length)), t = S.t || 0;
      [...n.children].forEach((c, k) => { const on = k < m; if (c._o !== on) { c._o = on; c.style.display = on ? '' : 'none'; } if (on) set(c, 'cy', f1(y0 + bot - ((BUB[k][2] + t * 0.04) % 1) * (bot - top))); }); const z = w.querySelector('[data-n="gz"]'); set(z, 'y', f1(y0 + top)); set(z, 'height', m ? f1(bot - top) : 0);
      set(w.querySelector('[data-n="kil"]'), 'height', f1(540 * cl(g('XI-314') / 100, 0, 1))); });
    sc.querySelectorAll('[data-n="inf"]').forEach(n => n.classList.toggle('on', u.qinf > 2)); sc.querySelectorAll('[data-n="los"]').forEach(n => n.classList.toggle('on', u.qloss > 10));
    sc.querySelectorAll('[data-flm]').forEach(n => { const f = g('FI-310'); n.classList.toggle('on', f > 0.02); n.style.setProperty('--s', cl(0.6 + f / 5, 0.6, 1.5).toFixed(2)); });
    sc.querySelectorAll('.pdm').forEach(n => { const [x, y, w, h] = n.dataset.pd.split(',').map(Number), T = u.tvd, X = m => f1(x + 14 + (cl(m, W0, W1) - W0) / (W1 - W0) * (w - 28)), Y = d => f1(y + 28 + cl((d - D0) / (T * 1.02 - D0), 0, 1) * (h - 54)), fa = Math.max(0, u.ecd - u.mwWell) * GR * SHOE, sh = u.pc + GR * u.mwWell * SHOE + fa, at = d => (d < SHOE ? u.pc + (sh - u.pc) * d / SHOE : sh + (u.bhp - sh) * (d - SHOE) / Math.max(1, T - SHOE)) / GR / d, ms = at(SHOE), mb = u.bhp / GR / T;
      set(q(n, 'por'), 'd', `M${X(W0)} ${Y(SHOE)}H${X(u.pore)}V${Y(T)}H${X(W0)}Z`); set(q(n, 'fra'), 'd', `M${X(W1)} ${Y(SHOE)}H${X(FRAC)}V${Y(T)}H${X(W1)}Z`); set(q(n, 'pol'), 'd', `M${X(u.pore)} ${Y(SHOE)}V${Y(T)}`); set(q(n, 'frl'), 'd', `M${X(FRAC)} ${Y(SHOE)}V${Y(T)}`); set(q(n, 'stl'), 'd', `M${X(W0)} ${Y(SHOE)}H${X(W1)}`);
      let d = ''; for (let k = 0; k <= 12; k++) { const e = D0 + (T - D0) * k / 12; d += `${k ? 'L' : 'M'}${X(at(e))} ${Y(e)}`; } set(q(n, 'mud'), 'd', d);
      set(q(n, 'ps'), 'cx', X(ms)); set(q(n, 'ps'), 'cy', Y(SHOE)); set(q(n, 'pb'), 'cx', X(mb)); set(q(n, 'pb'), 'cy', Y(T)); q(n, 'ps').classList.toggle('al', ms - fa / GR / SHOE > FRAC); q(n, 'pb').classList.toggle('al', mb < u.pore || mb > FRAC);
      const m = (+Y(SHOE) + +Y(T)) / 2 + 5; set(q(n, 'tg'), 'y', f1(m)); set(q(n, 'tr'), 'y', f1(m)); set(q(n, 'ts'), 'y', f1(+Y(SHOE) - 7)); });
    // power and sea
    const L = u2 => S.u.utl.rt[u2] || 0;
    sc.querySelectorAll('[data-gst]').forEach(n => { const id = n.dataset.gst, p = S.pmp[id], s = p.trip ? 'tripped' : !p.run ? 'standby' : L(id) < 90 ? `synchronising, ${Math.ceil(90 - L(id))} s` : `${(p.load * 14).toFixed(1)} of 14 MW`; if (n.textContent !== s) n.textContent = s; });
    sc.querySelectorAll('.pbal').forEach(n => { const [x, w] = n.dataset.pb.split(',').map(Number), up = ['ga', 'gb', 'gc'].filter(k => Schem.on[k](S)).length, d = g('JI-701'); n.querySelectorAll('[data-cap]').forEach((c, k) => c.classList.toggle('on', k < up)); set(q(n, 'dem'), 'width', f1(cl(d / 42, 0, 1) * w)); q(n, 'dem').classList.toggle('al', d > up * 14 - 3); const s = `Demand ${d.toFixed(1)} of ${up * 14} MW running`; if (q(n, 't').textContent !== s) q(n, 't').textContent = s; });
    sc.querySelectorAll('.wx').forEach(n => { const a = g('XI-706'), wi = g('WI-707'), st = cl((wi - 24) / 24, 0, 1); n.style.setProperty('--hv', f1(1 + a * 1.9) + 'px'); set(q(n, 'gl'), 'opacity', f1(st * 0.8)); set(q(n, 'rn'), 'opacity', f1(st * 0.7)); set(q(n, 'sk'), 'transform', `rotate(${f1(80 - cl(wi / 40, 0, 1) * 78)})`); });
    sc.querySelectorAll('.stf').forEach(n => { const [y, h] = n.dataset.st.split(',').map(Number), v = cl(g('XI-706') / 8, 0, 1) * h; set(q(n, 'col'), 'y', f1(y + h - v)); set(q(n, 'col'), 'height', f1(v)); q(n, 'col').classList.toggle('al', g('XI-706') > 4.5); });
  });

  // ---- well control: the well on the left, the way out through the choke on the right, and what the pressures mean
  PL.U.wct.main = [100, 130, 376, 230, 130];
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
    ['v', 352, 454, 'XI-706', 'n'], ['v', 352, 502, 'WI-707', 'n'], ['t', 352, 562, 'Wave height and wind', 13], ['staff', 528, 456, 120],
  ];
})();
