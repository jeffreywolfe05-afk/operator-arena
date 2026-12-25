/* Drawing symbols shared by the plants that draw more than pipes and vessels: panels, electric lines, breakers, busbars.
   A symbol is Schem.kinds.<name>(e, tools) -> SVG text. A plant adds its own in its js/draw.js or js/symbols.js.
   Schem.on.<key> says whether a line, busbar or breaker is live; Schem.mw.<key> gives the megawatts a power-flow line carries. */
(() => {
  const K = Schem.kinds, f1 = Schem.f1, cl = PL.clamp;
  const hot = (id, body, k = 'eq') => `<g class="hot" data-k="${k}" data-id="${id}">${body}</g>`;
  const lbl = (x, y, s, c = 'lbl') => `<text class="${c}" x="${f1(x)}" y="${f1(y)}" text-anchor="middle">${s}</text>`;
  const ves = f => { f.ves = 1; return f; }, under = f => { f.under = 1; return f; };
  const q = (n, k) => n._q?.[k] || ((n._q ||= {})[k] = n.querySelector(`[data-n="${k}"]`)), set = (n, k, v) => { if (n && n['_' + k] !== v) { n['_' + k] = v; n.setAttribute(k, v); } };
  // the plot area inside a panel, and a panel with axes: axes(x y w h, title, plot area, X, Y, x ticks, y ticks); X and Y turn a value into a place
  const frame = (x, y, w, h) => ({ x0: x + 40, x1: x + w - 14, y0: y + 32, y1: y + h - 46 });
  const axes = (x, y, w, h, title, F, X_, Y_, xt, yt) => { let gr = '', tx = ''; for (const v of xt) { gr += `M${X_(v)} ${F.y0}V${F.y1}`; tx += lbl(+X_(v), F.y1 + 16, v, 'sm'); } for (const v of yt) { gr += `M${F.x0} ${Y_(v)}H${F.x1}`; tx += `<text class="sm" x="${F.x0 - 6}" y="${+Y_(v) + 4.5}" text-anchor="end">${v}</text>`; } return `<rect class="bg" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 10}" y="${y + 19}">${title}</text><path class="gr" d="${gr}"/>${tx}`; };
  // the dot of a graph: spot(dot, plot area, how far along, how far up), 0 to 1. When the plant has left the chart the dot waits at the edge, hollow, with an arrow that points the way it went.
  const spot = (c, F, u, v) => { if (!c) return; let X = F.x0 + cl(u, 0, 1) * (F.x1 - F.x0), Y = F.y1 - cl(v, 0, 1) * (F.y1 - F.y0); const dx = u > 1.01 ? 1 : u < -0.01 ? -1 : 0, dy = v > 1.01 ? -1 : v < -0.01 ? 1 : 0, off = !!(dx || dy); X -= dx * 16; Y -= dy * 16; set(c, 'cx', f1(X)); set(c, 'cy', f1(Y)); if (!!c._off !== off) { c._off = off; c.classList.toggle('offc', off); }
    if (off && !c._ar) { c._ar = document.createElementNS('http://www.w3.org/2000/svg', 'path'); c._ar.setAttribute('class', 'ptar'); c.after(c._ar); } if (c._ar) { const L = Math.hypot(dx, dy) || 1, a = dx / L, b = dy / L, p = (m, k) => `${f1(X + a * m - b * k)} ${f1(Y + b * m + a * k)}`; set(c._ar, 'd', off && c.style.display !== 'none' ? `M${p(15, 0)}L${p(8.5, 5)}L${p(8.5, -5)}Z` : ''); } };
  // the legend under a graph: every entry is <g class="lgi" data-w="width">. row(graph) closes the gap an entry leaves when its curve is not there.
  const row = n => { let x = 0; for (const e of n.querySelectorAll('.lgi')) { if (e._x !== x) { e._x = x; e.setAttribute('transform', `translate(${x},0)`); } if (e.style.display === 'none') x -= +e.dataset.w; } };
  Schem.kit = { hot, lbl, ves, under, q, set, frame, axes, spot, row }; Schem.on = {}; Schem.mw = {};

  // a panel that holds readings which belong together: grp x y w h title
  K.grp = under(([, x, y, w, h, t]) => `<g class="ngrp"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="sm" x="${x + 9}" y="${y + 17}">${t}</text></g>`);
  // a circuit breaker in an electric line, green when closed: brk x y key id label side
  K.brk = ([, x, y, key, id, t, s]) => hot(id, `<rect x="${x - 18}" y="${y - 18}" width="36" height="36" fill="#000" fill-opacity="0"/><rect class="nbk" data-brk="${key}" x="${x - 9}" y="${y - 9}" width="18" height="18" rx="2"/><path class="nbx" d="M${x} ${y - 9}V${y + 9}"/>${t ? `<text class="sm" x="${x + (s === 'l' ? -15 : 15)}" y="${y + 4.5}"${s === 'l' ? ' text-anchor="end"' : ''}>${t}</text>` : ''}`);
  // a transformer: xfm x y id label side; h: lying in a line that runs from left to right
  K.xfm = ([, x, y, id, t, s]) => s === 'h' ? hot(id, `<rect x="${x - 22}" y="${y - 16}" width="44" height="32" fill="#000" fill-opacity="0"/><circle class="nxf" cx="${x - 8}" cy="${y}" r="13"/><circle class="nxf" cx="${x + 8}" cy="${y}" r="13"/>${t ? lbl(x, y + 31, t, 'sm') : ''}`)
    : hot(id, `<circle class="nxf" cx="${x}" cy="${y - 8}" r="13"/><circle class="nxf" cx="${x}" cy="${y + 8}" r="13"/>${t ? `<text class="sm" x="${x + (s === 'l' ? -20 : 20)}" y="${y + 4.5}"${s === 'l' ? ' text-anchor="end"' : ''}>${t}</text>` : ''}`);
  // a busbar, bright when it is live: bus x y length key id v (v: upright)
  K.bus = ([, x, y, w, key, id, v]) => hot(id, v ? `<rect x="${x - 10}" y="${y}" width="20" height="${w}" fill="#000" fill-opacity="0"/><rect class="nbus" data-bus="${key}" x="${x - 4}" y="${y}" width="8" height="${w}" rx="2"/>` : `<rect x="${x}" y="${y - 10}" width="${w}" height="20" fill="#000" fill-opacity="0"/><rect class="nbus" data-bus="${key}" x="${x}" y="${y - 4}" width="${w}" height="8" rx="2"/>`);
  // an electric line that lights up when it carries power: ele "points" key
  K.ele = under(([, p, key]) => `<path class="nel" data-ele="${key}" d="${Schem.pipe(Schem.P2(p), 4)}"/>`);
  // an electric line as wide as the power in it; the dashes run the way the power goes: pfl "points" key
  K.pfl = under(([, p, key]) => { const d = Schem.pipe(Schem.P2(p), 6); return `<g class="pfl" data-mw="${key}"><path class="nel" d="${d}"/><path class="npd" d="${d}"/></g>`; });
  // a battery: bat x y w h id tag (percent)
  K.bat = ([, x, y, w, h, id = 'BAT', tag = 'XI-708']) => hot(id, `<rect class="eqp" style="fill:#111b2e" x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/><rect class="eqp" x="${x + w}" y="${y + h / 2 - 7}" width="5" height="14" rx="2"/><rect class="nch" data-chg="${w - 8}" data-soc="${tag}" x="${x + 4}" y="${y + 4}" width="0" height="${h - 8}" rx="3"/><path class="det" d="M${x + w * 0.33} ${y + 3}V${y + h - 3}M${x + w * 0.66} ${y + 3}V${y + h - 3}"/>`);
  // a plain tank with a level: ntk x y w h tag id label
  K.ntk = ves(([, x, y, w, h, lvl, id, t, t2], { G, clip, liq }) => { const d = `M${x} ${y + h}V${y + 9}Q${x + w / 2} ${y - 7} ${x + w} ${y + 9}V${y + h}Z`; return hot(id, `<path class="eqp" ${G('v')} d="${d}"/>${lvl ? clip(d, liq(lvl, x, y + 9, w, h - 9)) : ''}<path class="edge" d="${d}"/>${lbl(x + w / 2, y + h * 0.5 + (t2 ? -2 : 8), t)}${t2 ? lbl(x + w / 2, y + h * 0.5 + 15, t2) : ''}`); });

  // a cooling tower with fans on top, its cells side by side over one basin: cct x y w h id fan cells; fan is a valve (its opening is the fan speed), a pump, or a key of Schem.fan = S => 0 to 1
  Schem.fan = {};
  K.cct = ves(([, x, y, w, h, id, fan, n = 3], { G }) => { const c = w / n; let s = ''; for (let k = 0; k < n; k++) { const X = x + k * c, m = X + c / 2, r = Math.min(20, c * 0.32); s += `<path class="eqp" ${G('v')} d="M${f1(m - r)} ${y}L${f1(m - r + 3)} ${y - 13}H${f1(m + r - 3)}L${f1(m + r)} ${y}Z"/><path class="fbl" data-n="f${k}" d="M${f1(m - r + 5)} ${y - 8}H${f1(m + r - 5)}"/><rect class="eqp" ${G('v')} x="${f1(X)}" y="${y}" width="${f1(c)}" height="${h - 13}"/><path class="lvr" d="${[0, 1, 2, 3].map(j => `M${f1(X + 7)} ${f1(y + h * 0.42 + j * h * 0.1)}h${f1(c - 14)}`).join('')}"/><path class="rnq" d="${[0.25, 0.5, 0.75].map(j => `M${f1(X + c * j)} ${y + 5}v${f1(h * 0.3)}`).join('')}"/>`; }
    return hot(id, `<g class="cct" data-fans="${fan}" data-nf="${n}">${s}<rect class="bsn" x="${x - 4}" y="${y + h - 13}" width="${w + 8}" height="13" rx="2"/>${lbl(x + w / 2, y + h * 0.62, id)}</g>`); });
  // reverse osmosis: long membrane tubes on a rack, brown when they are fouled: rom x y w h id; Schem.foul[id] = S => 0 to 1
  Schem.foul = {};
  K.rom = ves(([, x, y, w, h, id], { G }) => { const n = Math.round(h / 19); let s = ''; for (let k = 0; k < n; k++) { const Y = y + k * 19; s += `<rect class="eqp" ${G('h')} x="${x}" y="${Y}" width="${w}" height="14" rx="6"/><rect class="mbr" x="${x + 9}" y="${Y + 4}" width="${w - 18}" height="6" rx="2"/>`; } return hot(id, `<g data-foul="${id}"><path class="stem" d="M${x + 5} ${y - 4}V${y + n * 19}M${x + w - 5} ${y - 4}V${y + n * 19}"/>${s}</g>${lbl(x + w / 2, y + n * 19 + 14, id, 'sm')}`); });
  // a stack of thin plates between two end plates: plt x y w h id
  K.plt = ves(([, x, y, w, h, id], { G }) => { let d = '', b = ''; for (let k = x + 11; k < x + w - 9; k += 5) (d += `M${k} ${y + 5}V${y + h - 5}`); return hot(id, `<rect class="eqp" ${G('v')} x="${x + 5}" y="${y + 2}" width="${w - 10}" height="${h - 4}"/><path class="plq" d="${d}"/><rect class="eqp" ${G('h')} x="${x}" y="${y - 3}" width="8" height="${h + 6}" rx="2"/><rect class="eqp" ${G('h')} x="${x + w - 8}" y="${y - 3}" width="8" height="${h + 6}" rx="2"/>${lbl(x + w / 2, y + h + 17, id, 'sm')}`); });

  Schem.live.push((sc, S) => {
    const on = k => { const f = Schem.on[k]; return !!(f && f(S)); };
    sc.querySelectorAll('[data-brk]').forEach(n => n.classList.toggle('on', on(n.dataset.brk)));
    sc.querySelectorAll('[data-bus],[data-ele]').forEach(n => n.classList.toggle('on', on(n.dataset.bus || n.dataset.ele)));
    sc.querySelectorAll('[data-fans]').forEach(n => { const v = S.vlv[n.dataset.fans], p = S.pmp[n.dataset.fans], h = Schem.fan[n.dataset.fans], u = h ? h(S) : v ? v.pos / 100 : p && p.run ? 1 : 0, k = Math.round(u * 20); if (n._f !== k) { n._f = k; n.classList.toggle('on', u > 0.02); n.style.setProperty('--d', `${f1(1.6 - 1.2 * u)}s`); } });
    sc.querySelectorAll('[data-foul]').forEach(n => { const f = Schem.foul[n.dataset.foul], k = f ? Math.round(cl(f(S), 0, 1) * 20) : 0; if (n._f !== k) { n._f = k; n.style.setProperty('--f', `${k * 5}%`); } });
    sc.querySelectorAll('[data-chg]').forEach(n => { const t = S.tags[n.dataset.soc]; if (!t) return; const c = t.v / 100; set(n, 'width', f1(n.dataset.chg * cl(c, 0, 1))); n.classList.toggle('lo', c < (t.alm?.l ?? 60) / 100); });
    sc.querySelectorAll('[data-mw]').forEach(n => { const f = Schem.mw[n.dataset.mw], v = f ? f(S) : 0, a = Math.abs(v), k = a > 0.3 ? v > 0 ? 'on' : 'on rv' : ''; if (n._k !== k) { n._k = k; n.setAttribute('class', 'pfl ' + k); } set(n, 'style', `--w:${a > 0.3 ? f1(2.4 + 5.6 * Math.sqrt(Math.min(1, a / 220))) : 2.4}`); });
  });
})();
