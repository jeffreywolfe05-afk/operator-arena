/* Cape Harrow Nuclear: the symbols only this plant has (reactor vessel, turbine casings, cooling towers, breakers and so on).
   A symbol is Schem.kinds.<name>(e, tools) -> SVG text. Schem.live holds one function that moves the live parts. */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp, hot = (id, body, k = 'eq') => `<g class="hot" data-k="${k}" data-id="${id}">${body}</g>`;
  const lbl = (x, y, s, c = 'lbl') => `<text class="${c}" x="${f1(x)}" y="${f1(y)}" text-anchor="middle">${s}</text>`;
  const ves = f => { f.ves = 1; return f; }, under = f => { f.under = 1; return f; };

  // a panel that holds readings which belong together: grp x y w h title
  K.grp = under(([, x, y, w, h, t]) => `<g class="ngrp"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 9}" y="${y + 17}">${t}</text></g>`);
  // a thick concrete wall with a steel lining: wall x y w h title
  K.wall = under(([, x, y, w, h, t, tx]) => `<g class="nwall"><rect class="a" x="${x}" y="${y}" width="${w}" height="${h}" rx="26"/><rect class="b" x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" rx="18"/><text class="sm" x="${tx || x + 24}" y="${y + 30}">${t}</text></g>`);
  // the pool under the reactor: pool x y w h; the level follows LI-601
  K.pool = under(([, x, y, w, h], { N, i, G }) => `<g class="hot npool" data-k="eq" data-id="POOL"><rect class="t" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/><rect class="liq w" data-pool="${y},${h}" ${G('q')} x="${x + 2}" y="${y + 8}" width="${w - 4}" height="${h - 10}" rx="8"/><rect class="heat" x="${x + 2}" y="${y + 8}" width="${w - 4}" height="${h - 10}" rx="8"/></g>`);

  /* the reactor vessel, cut open: rpv x y scale full. Drawn on a 190 x 470 sheet.
     Level 0 cm lies at 125, the top of the fuel (-400 cm) at 215, so one centimetre is 0.225. */
  const CT = 215, CH = 110, CB = CT + CH, CELL = 14, CX = i => 46 + i * CELL, ly = cm => 125 - cm * 0.225;
  const SHELL = 'M0 62 C0 -14 190 -14 190 62 V398 C190 494 0 494 0 398 Z', INNER = 'M8 63 C8 -4 182 -4 182 63 V397 C182 483 8 483 8 397 Z';
  K.rpv = ves(([, x, y, w, h, full], { N, i }) => {
    const id = N + 'r' + i, s = w / 190; let fuel = '', rods = '', stick = '', guide = '', crd = '', sep = '', pipes = '', bub = '';
    for (let k = 0; k < 7; k++) { const c = CX(k); fuel += `M${c + 0.8} ${CT}h4.6v${CH}h-4.6zM${c + 8.6} ${CT}h4.6v${CH}h-4.6z`; rods += `<rect x="${c + 5.7}" y="${CT}" width="2.6" height="${CH + 6}" rx="1"/>`; stick += `M${c + 7} ${CB + 4}V478`; guide += `M${c + 3.6} ${CB + 8}V${440 - Math.abs(k - 3) ** 2 * 2.4}M${c + 10.4} ${CB + 8}V${440 - Math.abs(k - 3) ** 2 * 2.4}`; const cy = 466 - Math.abs(k - 3) ** 2 * 3; crd += `<rect x="${c + 3.2}" y="${f1(cy)}" width="7.6" height="${f1(510 - cy)}" rx="2"/>`; }
    for (let k = 0; k < 6; k++) { const c = 56 + k * 15.6; sep += `<path class="sep" d="M${c - 2.4} 200V168l-3 -5V132q5.4 -8 10.8 0V163l-3 5V200Z"/>`; }
    for (const m of [0, 1]) pipes += `<g${m ? ' transform="translate(190 0) scale(-1 1)"' : ''}><path class="jet" d="M20 252h11l-2 13v70l5 46h-17l5 -46v-70z"/><path class="ris" d="M8 300H15.5V246Q15.5 238 21 240L25.5 250"/></g>`;
    for (let k = 0; k < 46; k++) { const c = CX(k % 7) + 2 + (k * 37 % 11), yy = CT + 78 - (k * 53 % 100); bub += `<circle class="nb" cx="${f1(c)}" cy="${f1(yy)}" r="${1.3 + (k % 3) * 0.5}" style="animation-delay:${-(k * 0.37 % 2.6).toFixed(2)}s"/>`; }
    return `<g transform="translate(${x} ${y}) scale(${f1(s * 1000) / 1000})">${hot('RPV', `<defs><clipPath id="${id}"><path d="${INNER}"/></clipPath><clipPath id="${id}c"><path d="M0 0H190V478H0Z"/></clipPath>
      <linearGradient id="${id}s"><stop offset="0" stop-color="#24344f"/><stop offset=".12" stop-color="#6d82a5"/><stop offset=".3" stop-color="#3c4f70"/><stop offset=".8" stop-color="#2b3b58"/><stop offset="1" stop-color="#18243a"/></linearGradient>
      <linearGradient id="${id}w" x2="0" y2="1"><stop offset="0" stop-color="#4f97d6"/><stop offset=".25" stop-color="#2c66a3"/><stop offset="1" stop-color="#173f6b"/></linearGradient>
      <linearGradient id="${id}p" x2="0" y2="1"><stop offset="0" stop-color="#ffb35c" stop-opacity=".45"/><stop offset=".35" stop-color="#ff9a3d" stop-opacity=".85"/><stop offset=".68" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff8a3d" stop-opacity=".5"/></linearGradient>
      <radialGradient id="${id}g"><stop offset="0" stop-color="#7fe3ff" stop-opacity=".95"/><stop offset=".55" stop-color="#3aa6ff" stop-opacity=".45"/><stop offset="1" stop-color="#2b7bff" stop-opacity="0"/></radialGradient></defs>
      <path class="vs" d="${SHELL}" fill="url(#${id}s)"/><path class="vi" d="${INNER}"/>
      <g clip-path="url(#${id})"><rect data-n="lvl" x="0" y="125" width="190" height="345" fill="url(#${id}w)"/><path data-n="srf" class="srf" d="M0 0H190"/>
        <rect class="two" data-n="two" x="42" y="170" width="106" height="${CB - 168}"/><ellipse class="cher" data-n="cher" cx="95" cy="${CT + 58}" rx="86" ry="96" fill="url(#${id}g)"/>
        <path class="dry" d="M46 74H144V108H46Z"/><path class="drl" d="${Array.from({ length: 12 }, (_, k) => `M${52 + k * 8} 76l-4 8 4 8 -4 8 4 8`).join('')}"/>
        ${pipes}<path class="shr" d="M42 ${CB + 10}V206Q42 200 52 200H138Q148 200 148 206V${CB + 10}M30 ${CB + 58}Q42 ${CB + 42} 42 ${CB + 10}M160 ${CB + 58}Q148 ${CB + 42} 148 ${CB + 10}"/>${sep}
        <path class="gde" d="${guide}"/><path class="cold" d="${fuel}"/><path data-n="heat" d="${fuel}" fill="url(#${id}p)"/>
        <g data-n="bub">${bub}</g><path class="plt" d="M42 ${CB + 3}H148M42 ${CT - 3}H148"/></g>
      <g clip-path="url(#${id}c)"><path class="stk" d="${stick}"/><g class="rods" data-n="rods">${rods}</g></g><path class="vo" d="${SHELL}"/>`)}
      ${full ? hot('CRD', `<g class="crd">${crd}</g><path class="crp" d="M40 512H150"/>`) : ''}</g>`; });

  // a double-flow turbine casing on a shaft: turb xc y half h1 h2 label id cls
  K.turb = ([, x, y, a, h1, h2, t, id, c]) => { const d = `M${x - 9} ${y - h1}L${x - a} ${y - h2}V${y + h2}L${x - 9} ${y + h1}H${x + 9}L${x + a} ${y + h2}V${y - h2}L${x + 9} ${y - h1}Z`; let bl = ''; const n = Math.round((a - 14) / 11); for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const q = (k + 1) / (n + 0.6), hh = h1 + (h2 - h1) * q - 4, xx = x + s * (9 + (a - 9) * q); bl += `M${f1(xx)} ${f1(y - hh)}V${f1(y + hh)}`; }
    return hot(id, `<path class="eqp ntb ${c || ''}" d="${d}"/><path class="nbl" data-spin="1" d="${bl}"/><path class="nsh" d="M${x - a - 2} ${y}H${x + a + 2}"/><rect class="nlb" x="${x - t.length * 4.4 - 6}" y="${y - 11}" width="${t.length * 8.8 + 12}" height="22" rx="5"/>${lbl(x, y + 5, t)}`); };
  // the shaft with its bearings: shaft x1 x2 y [bearing x ...]
  K.shaft = under(([, x1, x2, y, ...b]) => `<path class="nsf" d="M${x1} ${y}H${x2}"/><path class="nsd" data-spin="1" d="M${x1} ${y}H${x2}"/>`);
  K.brg = ([, x, y]) => `<path class="nbr" d="M${x - 9} ${y - 13}H${x + 9}V${y + 13}L${x + 13} ${y + 26}H${x - 13}L${x - 9} ${y + 13}Z"/>`;
  // the generator: ngen x y w h
  K.ngen = ([, x, y, w, h, t, id], { G }) => { let d = ''; for (let k = x + 12; k < x + w - 8; k += 7) d += `M${k} ${y + 5}V${y + 17}M${k} ${y + h - 17}V${y + h - 5}`; return hot(id, `<rect class="eqp" ${G('h')} x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><path class="det" d="${d}"/><path class="nsh" d="M${x - 2} ${y + h / 2}H${x + w + 14}"/><rect class="eqp" ${G('h')} x="${x + w + 5}" y="${y + h / 2 - 13}" width="12" height="26" rx="2"/><rect class="nlb" x="${x + w / 2 - t.length * 4.2 - 6}" y="${y + h / 2 - 11}" width="${t.length * 8.4 + 12}" height="22" rx="5"/>${lbl(x + w / 2, y + h / 2 + 5, t)}`); };
  // a circuit breaker in an electric line, green when closed: brk x y key id label side
  K.brk = ([, x, y, key, id, t, s]) => hot(id, `<rect x="${x - 18}" y="${y - 18}" width="36" height="36" fill="#000" fill-opacity="0"/><rect class="nbk" data-brk="${key}" x="${x - 9}" y="${y - 9}" width="18" height="18" rx="2"/><path class="nbx" d="M${x} ${y - 9}V${y + 9}"/>${t ? `<text class="sm" x="${x + (s === 'l' ? -15 : 15)}" y="${y + 4.5}"${s === 'l' ? ' text-anchor="end"' : ''}>${t}</text>` : ''}`);
  K.xfm = ([, x, y, id, t, s]) => hot(id, `<circle class="nxf" cx="${x}" cy="${y - 8}" r="13"/><circle class="nxf" cx="${x}" cy="${y + 8}" r="13"/>${t ? `<text class="sm" x="${x + (s === 'l' ? -20 : 20)}" y="${y + 4.5}"${s === 'l' ? ' text-anchor="end"' : ''}>${t}</text>` : ''}`);
  // a busbar, bright when it is live: bus x y w key id
  K.bus = ([, x, y, w, key, id]) => hot(id, `<rect x="${x}" y="${y - 10}" width="${w}" height="20" fill="#000" fill-opacity="0"/><rect class="nbus" data-bus="${key}" x="${x}" y="${y - 4}" width="${w}" height="8" rx="2"/>`);
  // an electric line that lights up when it carries power: ele "points" key
  K.ele = under(([, p, key]) => `<path class="nel" data-ele="${key}" d="${Schem.pipe(Schem.P2(p), 4)}"/>`);
  // a diesel engine with its generator: dsl x y pump-id
  K.dsl = ([, x, y, id, eq], { trip }) => { let c = ''; for (let k = 0; k < 5; k++) c += `<rect class="cyl" x="${x + 5 + k * 13}" y="${y - 12}" width="9" height="13" rx="2"/>`; return `<g class="hot" data-k="pmp" data-id="${id}">${c}<path class="nsh" d="M${x + 70} ${y + 14}H${x + 84}"/><rect class="eqp mch" data-pmp="${id}" x="${x}" y="${y}" width="72" height="28" rx="4"/>${trip(x + 36, y + 14)}<circle class="eqp" style="fill:#1c2a43" cx="${x + 98}" cy="${y + 14}" r="16"/><text class="lbl" x="${x + 98}" y="${y + 19}" text-anchor="middle">G</text><text class="sm" x="${x + 36}" y="${y + 46}" text-anchor="middle">${id}</text></g>`; };
  // a battery: bat x y w h
  K.bat = ([, x, y, w, h]) => hot('BAT', `<rect class="eqp" style="fill:#111b2e" x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/><rect class="eqp" x="${x + w}" y="${y + h / 2 - 7}" width="5" height="14" rx="2"/><rect class="nch" data-chg="${w - 8}" x="${x + 4}" y="${y + 4}" width="0" height="${h - 8}" rx="3"/><path class="det" d="M${x + w * 0.33} ${y + 3}V${y + h - 3}M${x + w * 0.66} ${y + 3}V${y + h - 3}"/>`);
  // a cooling tower with its plume: twr x y w h label id
  K.twr = ves(([, x, y, w, h, t, id], { N, i }) => { const g = N + 't' + i, c = x + w / 2, a = w * 0.3, n = w * 0.255, y0 = y, y1 = y + h - 20, d = `M${c - a} ${y0}C${c - n} ${y0 + h * 0.2} ${c - n} ${y0 + h * 0.34} ${c - n * 1.12} ${y0 + h * 0.46}C${c - w * 0.36} ${y0 + h * 0.66} ${x + w * 0.05} ${y1 - 18} ${x + w * 0.03} ${y1}H${x + w * 0.97}C${x + w * 0.95} ${y1 - 18} ${c + w * 0.36} ${y0 + h * 0.66} ${c + n * 1.12} ${y0 + h * 0.46}C${c + n} ${y0 + h * 0.34} ${c + n} ${y0 + h * 0.2} ${c + a} ${y0}Z`; let legs = '', rain = ''; for (let k = 0; k < 8; k++) legs += `M${f1(x + w * (0.05 + k * 0.115))} ${y1}L${f1(x + w * (0.11 + k * 0.115))} ${y + h}L${f1(x + w * (0.165 + k * 0.115))} ${y1}`; for (let k = 0; k < 13; k++) rain += `M${f1(x + w * (0.1 + k * 0.066))} ${y1 - 34 + (k % 3) * 3}V${y1 - 4}`;
    return hot(id, `<defs><linearGradient id="${g}"><stop offset="0" stop-color="#46546d"/><stop offset=".3" stop-color="#8a9ab6"/><stop offset=".55" stop-color="#5f6f8d"/><stop offset="1" stop-color="#2b3953"/></linearGradient><radialGradient id="${g}p"><stop offset="0" stop-color="#e8f0fb" stop-opacity=".8"/><stop offset="1" stop-color="#e8f0fb" stop-opacity="0"/></radialGradient></defs>
      <g class="plm" data-n="plm">${[[0, -8, 30, 15], [9, -26, 37, 18], [24, -44, 44, 19]].map(([dx, dy, rx, ry], k) => `<ellipse cx="${f1(c + dx)}" cy="${y0 + dy}" rx="${f1(rx * w / 120)}" ry="${ry}" fill="url(#${g}p)" style="animation-delay:${-k * 1.3}s"/>`).join('')}</g>
      <path class="ntw" d="${d}" fill="url(#${g})"/><ellipse class="ntm" cx="${c}" cy="${y0}" rx="${f1(a)}" ry="4.5"/><path class="pck" d="M${f1(x + w * 0.1)} ${y1 - 36}H${f1(x + w * 0.9)}"/><path class="rain" data-spinw="1" d="${rain}"/><path class="leg" d="${legs}"/>${lbl(c, y + h * 0.6, t)}`); });
  // the condenser: cndr x y w h label id; the hotwell follows LI-402
  K.cndr = ves(([, x, y, w, h, t, id, nk], { N, i, G }) => { const c = x + w / 2, k = nk || w * 0.26, d = `M${c - k} ${y}H${c + k}L${x + w - 14} ${y + h * 0.2}V${y + h}H${x + 14}V${y + h * 0.2}Z`; let tb = ''; for (let r = 0; r < 7; r++) for (let q = 0; q < Math.floor((w - 60) / 13); q++) tb += `<circle cx="${f1(x + 34 + q * 13 + (r % 2) * 6.5)}" cy="${f1(y + h * 0.27 + r * (h * 0.075))}" r="2.6"/>`;
    return hot(id, `<path class="eqp" ${G('v')} d="${d}"/><g class="tbs">${tb}</g><rect class="wbx" x="${x}" y="${y + h * 0.21}" width="14" height="${h * 0.54}" rx="3"/><rect class="wbx" x="${x + w - 14}" y="${y + h * 0.21}" width="14" height="${h * 0.54}" rx="3"/><clipPath id="${N}c${i}"><rect x="${x + 15}" y="${y + h * 0.8}" width="${w - 30}" height="${h * 0.2 - 1}"/></clipPath><path class="det" d="M${x + 14} ${y + h * 0.8}H${x + w - 14}"/><g clip-path="url(#${N}c${i})"><rect class="liq" ${G('q')} data-lvl="LI-402" data-y="${y + h * 0.8}" data-h="${h * 0.2}" x="${x + 14}" y="${y + h * 0.8}" width="${w - 28}" height="0"/></g>${lbl(c, y + h * 0.17, t)}`); });
  // a feedwater heater lying down, with its tubes: fwh x y w h id tag label
  K.fwh = ves(([, x, y, w, h, id, lvl, t], { N, i, G }) => { const r = h / 2, d = `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`; return hot(id, `<path class="eqp" ${G('h')} d="${d}"/>${lvl ? `<clipPath id="${N}c${i}"><path d="${d}"/></clipPath><g clip-path="url(#${N}c${i})"><rect class="liq" ${G('q')} data-lvl="${lvl}" data-y="${y}" data-h="${h}" x="${x}" y="${y}" width="${w}" height="0"/></g>` : ''}<path class="utb" d="M${x + w - 3} ${y + h * 0.34}H${x + r}A${f1(h * 0.16)} ${f1(h * 0.16)} 0 0 0 ${x + r} ${y + h * 0.66}H${x + w - 3}"/>${t ? lbl(x + w / 2, y + h + 17, t, 'sm') : ''}`); });
  // a row of condensate filters: filt x y n id label
  K.filt = ves(([, x, y, w, h, id, t], { G }) => { let s = ''; const n = 4, b = (w - (n - 1) * 5) / n; for (let k = 0; k < n; k++) { const q = x + k * (b + 5); s += `<path class="eqp" ${G('v')} d="M${f1(q)} ${y + 9}Q${f1(q + b / 2)} ${y - 5} ${f1(q + b)} ${y + 9}V${y + h - 9}Q${f1(q + b / 2)} ${y + h + 5} ${f1(q)} ${y + h - 9}Z"/><path class="rsn" d="M${f1(q + 2)} ${y + h * 0.36}H${f1(q + b - 2)}V${y + h - 12}H${f1(q + 2)}Z"/>`; } return hot(id, s + lbl(x + w / 2, y + h + 17, t, 'sm')); });
  // a small steam turbine that drives a pump: tdr x y id
  K.tdr = ([, x, y, id]) => `<g class="hot" data-k="pmp" data-id="${id}"><path class="nsh" d="M${x + 15} ${y}H${x + 52}"/><path class="eqp mch" data-pmp="${id}" d="M${x - 15} ${y - 10}L${x + 17} ${y - 21}V${y + 21}L${x - 15} ${y + 10}Z"/><path class="imp2" d="M${x - 6} ${y - 11}V${y + 11}M${x + 3} ${y - 14}V${y + 14}M${x + 11} ${y - 17}V${y + 17}"/></g>`;
  // the pool with the spent fuel: sfp x y w h
  K.sfp = ves(([, x, y, w, h], { N, i, G }) => { const g = N + 'f' + i; let r = ''; for (let k = 0; k < 9; k++) r += `M${f1(x + 16 + k * (w - 32) / 9)} ${y + h - 62}h${f1((w - 32) / 9 - 3)}v50h${-f1((w - 32) / 9 - 3)}z`; return hot('SFP', `<defs><radialGradient id="${g}" cy=".8"><stop offset="0" stop-color="#8be9ff" stop-opacity=".85"/><stop offset=".6" stop-color="#2f8cff" stop-opacity=".3"/><stop offset="1" stop-color="#2f8cff" stop-opacity="0"/></radialGradient></defs><path class="nsp" d="M${x - 8} ${y}V${y + h + 8}H${x + w + 8}V${y}"/><rect class="liq" data-sfp="${y},${h}" ${G('q')} x="${x}" y="${y + 14}" width="${w}" height="${h - 14}"/><rect x="${x}" y="${y + 14}" width="${w}" height="${h - 14}" fill="url(#${g})"/><path class="rck" d="${r}"/>${lbl(x + w / 2, y + 78, 'Spent fuel pool')}`); });
  // a building with a stack, for the off-gas filters: bldg x y w h label id
  K.bldg = ves(([, x, y, w, h, t, id, t2], { G }) => hot(id, `<path class="eqp" ${G('v')} d="M${x + 10} ${y}V${y - 66}h12V${y}"/><rect class="eqp" ${G('v')} x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><path class="det" d="M${x} ${y + 12}H${x + w}"/>${lbl(x + w / 2, y + h / 2 + (t2 ? 0 : 6), t)}${t2 ? lbl(x + w / 2, y + h / 2 + 18, t2) : ''}`));
  // a steam jet ejector pointing left: ejct x y
  K.ejct = ([, x, y, id]) => hot(id, `<path class="eqp" d="M${x + 22} ${y - 13}L${x + 2} ${y - 5}L${x - 24} ${y - 11}V${y + 11}L${x + 2} ${y + 5}L${x + 22} ${y + 13}Z"/><path class="det" d="M${x + 22} ${y}H${x + 4}"/>`);
  // a plain tank with a level: ntk x y w h tag id label
  K.ntk = ves(([, x, y, w, h, lvl, id, t, t2], { G, clip, liq }) => { const d = `M${x} ${y + h}V${y + 9}Q${x + w / 2} ${y - 7} ${x + w} ${y + 9}V${y + h}Z`; return hot(id, `<path class="eqp" ${G('v')} d="${d}"/>${lvl ? clip(d, liq(lvl, x, y + 9, w, h - 9)) : ''}<path class="edge" d="${d}"/>${lbl(x + w / 2, y + h * 0.5 + (t2 ? -2 : 8), t)}${t2 ? lbl(x + w / 2, y + h * 0.5 + 15, t2) : ''}`); });
  // an open basin with a level: nbs x y w h tag id
  K.nbs = ves(([, x, y, w, h, lvl, id], { G }) => hot(id, `<rect class="eqp" style="fill:#111b2e" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/><rect class="liq" ${G('q')} data-lvl="${lvl}" data-y="${y}" data-h="${h}" x="${x + 2}" y="${y}" width="${w - 4}" height="0"/>`));

  /* the power and flow map: how much power the core may make at the flow it gets. pfm x y w h */
  const ROD = [[30, 36.4], [43.7, 51.6], [60.9, 68.2], [80, 84.7], [100, 100]];
  K.pfm = ([, x, y, w, h]) => { const X = f => f1(x + 30 + f / 110 * (w - 40)), Y = p => f1(y + h - 30 - p / 125 * (h - 58)), lim = Array.from({ length: 17 }, (_, k) => { const f = 30 + k * 5; return [f, Math.min(116 * Math.sqrt(f / 100), 108)]; });
    let gr = ''; for (const p of [25, 50, 75, 100]) gr += `M${X(0)} ${Y(p)}H${X(110)}`; for (const f of [25, 50, 75, 100]) gr += `M${X(f)} ${Y(0)}V${Y(125)}`;
    return `<g class="hot npf" data-k="tag" data-id="XI-112" data-pf="${x},${y},${w},${h}"><rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 9}" y="${y + 17}">Power and flow map</text><path class="gr" d="${gr}"/>
      <path class="bad" d="M${X(30)} ${Y(125)}V${Y(lim[0][1])}${lim.map(([f, p]) => `L${X(f)} ${Y(p)}`).join('')}V${Y(125)}Z"/><path class="lim" d="M${lim.map(([f, p]) => `${X(f)} ${Y(p)}`).join('L')}"/><path class="rod" d="M${ROD.map(([f, p]) => `${X(f)} ${Y(p)}`).join('L')}"/><path class="nat" d="M${X(30)} ${Y(0)}V${Y(36.4)}"/>
      <path class="ax" d="M${X(0)} ${Y(125)}V${Y(0)}H${X(110)}"/><text class="sm" x="${x + 26}" y="${+Y(100) + 4}" text-anchor="end">100</text><text class="sm" x="${x + 26}" y="${+Y(50) + 4}" text-anchor="end">50</text><text class="sm" x="${X(100)}" y="${+Y(0) + 16}" text-anchor="middle">100</text><text class="sm" x="${X(50)}" y="${+Y(0) + 16}" text-anchor="middle">Core flow %</text><text class="sm nz" x="${+X(110) - 3}" y="${+Y(125) + 15}" text-anchor="end">too hot</text>
      <path class="trl" data-n="trl"/><circle class="pth" data-n="pt" r="4.5"/></g>`; };

  // ---- the parts that move
  const q = (n, k) => n._q?.[k] || ((n._q ||= {})[k] = n.querySelector(`[data-n="${k}"]`)), set = (n, k, v) => { if (n && n['_' + k] !== v) { n['_' + k] = v; n.setAttribute(k, v); } };
  const PWR = { grid: S => S.u.pwr.line, line: S => S.u.pwr.norm, gen: S => S.u.tg.brk, norm: S => S.u.pwr.norm, busA: S => S.u.pwr.busA, busB: S => S.u.pwr.busB, tieA: S => S.u.pwr.norm, tieB: S => S.u.pwr.norm, dA: S => S.u.pwr.upA && !S.u.pwr.norm, dB: S => S.u.pwr.upB && !S.u.pwr.norm, runA: S => S.u.pwr.upA, runB: S => S.u.pwr.upB, dc: S => S.u.pwr.dc, chg: S => S.u.pwr.busB };
  Schem.live.push((sc, S) => {
    if (!S.u.rx) return; const g = PL.get, pw = g('NI-101') / 100;
    sc.querySelectorAll('[data-id="RPV"]').forEach(n => { if (!q(n, 'lvl')) return;
      const y = cl(125 - S.u.vsl.L * 0.225, 20, 460); set(q(n, 'lvl'), 'y', f1(y)); set(q(n, 'lvl'), 'height', f1(470 - y)); set(q(n, 'srf'), 'transform', `translate(0 ${f1(y)})`);
      set(q(n, 'rods'), 'transform', `translate(0 ${f1((CH + 2) * cl(g('ZI-104') / 100, 0, 1))})`);
      set(q(n, 'heat'), 'opacity', (pw < 0.002 ? 0.04 : cl(0.16 + 0.84 * Math.sqrt(pw), 0, 1)).toFixed(2)); set(q(n, 'cher'), 'opacity', cl(0.12 + 0.55 * Math.sqrt(Math.max(pw, 0)), 0, 0.7).toFixed(2));
      const v = g('XI-113') / 100, b = q(n, 'bub').children, m = Math.round(b.length * cl(v / 0.45, 0, 1)); if (n._m !== m) { n._m = m; for (let k = 0; k < b.length; k++) b[k].style.display = k < m ? '' : 'none'; } set(q(n, 'two'), 'opacity', cl(v * 0.9, 0, 0.5).toFixed(2)); });
    const spin = g('SI-302'); sc.querySelectorAll('[data-spin]').forEach(n => { n.classList.toggle('on', spin > 1); n.style.animationDuration = spin > 1200 ? '.5s' : spin > 100 ? '1.2s' : '5s'; });
    sc.querySelectorAll('[data-spinw]').forEach(n => n.classList.toggle('on', g('FI-403') > 4000));
    sc.querySelectorAll('[data-n="plm"]').forEach(n => { n.style.opacity = g('FI-403') > 4000 ? cl((g('TI-405') - 16) / 16, 0.05, 1).toFixed(2) : 0; });
    sc.querySelectorAll('[data-brk]').forEach(n => n.classList.toggle('on', !!PWR[n.dataset.brk](S)));
    sc.querySelectorAll('[data-bus],[data-ele]').forEach(n => n.classList.toggle('on', !!PWR[n.dataset.bus || n.dataset.ele](S)));
    sc.querySelectorAll('[data-chg]').forEach(n => { const c = g('XI-708') / 100; set(n, 'width', f1(n.dataset.chg * cl(c, 0, 1))); n.classList.toggle('lo', c < 0.6); });
    sc.querySelectorAll('[data-pool]').forEach(n => { const [y, h] = n.dataset.pool.split(',').map(Number), v = cl(g('LI-601') / 5.4, 0.05, 0.97) * h; set(n, 'y', f1(y + h - v)); set(n, 'height', f1(v - 2)); n.nextElementSibling.style.opacity = cl((g('TI-602') - 35) / 60, 0, 0.6).toFixed(2); });
    sc.querySelectorAll('[data-sfp]').forEach(n => { const [y, h] = n.dataset.sfp.split(',').map(Number), v = cl(g('LI-712') / 8, 0.05, 0.98) * (h - 60) + 50; set(n, 'y', f1(y + h - v)); set(n, 'height', f1(v)); });
    sc.querySelectorAll('.npf').forEach(n => { const [x, y, w, h] = n.dataset.pf.split(',').map(Number), X = f => f1(x + 30 + cl(f, 0, 110) / 110 * (w - 40)), Y = p => f1(y + h - 30 - cl(p, 0, 125) / 125 * (h - 58)), pt = q(n, 'pt'), hot = g('XI-112') < 1.25; set(pt, 'cx', X(g('FI-105'))); set(pt, 'cy', Y(g('NI-101'))); pt.classList.toggle('al', hot);
      const a = S.tags['FI-105'].h, b = S.tags['NI-101'].h, H = PL.HN, m = S.hi; if (a && b && n._hi !== m) { n._hi = m; let d = ''; for (let k = Math.min(1800, m); k > 0; k -= 30) { const i = ((m - k) % H + H) % H; if (Number.isFinite(a[i]) && Number.isFinite(b[i])) d += (d ? 'L' : 'M') + X(a[i]) + ' ' + Y(b[i]); } set(q(n, 'trl'), 'd', d); } });
  });
})();
