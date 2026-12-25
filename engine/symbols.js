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
  const spot = (c, F, u, v) => { if (!c) return; const X = F.x0 + cl(u, 0, 1) * (F.x1 - F.x0), Y = F.y1 - cl(v, 0, 1) * (F.y1 - F.y0), dx = u > 1.01 ? 1 : u < -0.01 ? -1 : 0, dy = v > 1.01 ? -1 : v < -0.01 ? 1 : 0, off = !!(dx || dy); set(c, 'cx', f1(X)); set(c, 'cy', f1(Y)); if (!!c._off !== off) { c._off = off; c.classList.toggle('offc', off); }
    if (off && !c._ar) { c._ar = document.createElementNS('http://www.w3.org/2000/svg', 'path'); c._ar.setAttribute('class', 'ptar'); c.after(c._ar); } if (c._ar) { const L = Math.hypot(dx, dy) || 1, a = dx / L, b = dy / L, p = (m, k) => `${f1(X + a * m - b * k)} ${f1(Y + b * m + a * k)}`; set(c._ar, 'd', off && c.style.display !== 'none' ? `M${p(15, 0)}L${p(8.5, 5)}L${p(8.5, -5)}Z` : ''); } };
  Schem.kit = { hot, lbl, ves, under, q, set, frame, axes, spot }; Schem.on = {}; Schem.mw = {};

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

  Schem.live.push((sc, S) => {
    const on = k => { const f = Schem.on[k]; return !!(f && f(S)); };
    sc.querySelectorAll('[data-brk]').forEach(n => n.classList.toggle('on', on(n.dataset.brk)));
    sc.querySelectorAll('[data-bus],[data-ele]').forEach(n => n.classList.toggle('on', on(n.dataset.bus || n.dataset.ele)));
    sc.querySelectorAll('[data-chg]').forEach(n => { const t = S.tags[n.dataset.soc]; if (!t) return; const c = t.v / 100; set(n, 'width', f1(n.dataset.chg * cl(c, 0, 1))); n.classList.toggle('lo', c < (t.alm?.l ?? 60) / 100); });
    sc.querySelectorAll('[data-mw]').forEach(n => { const f = Schem.mw[n.dataset.mw], v = f ? f(S) : 0, a = Math.abs(v), k = a > 0.3 ? v > 0 ? 'on' : 'on rv' : ''; if (n._k !== k) { n._k = k; n.setAttribute('class', 'pfl ' + k); } set(n, 'style', `--w:${a > 0.3 ? f1(2.4 + 5.6 * Math.sqrt(Math.min(1, a / 220))) : 2.4}`); });
  });
})();
