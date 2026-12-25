/* The plant on one line: every unit as a block, joined by what flows between them. Top of the Site overview. */
window.SiteFlow = (() => {
  'use strict';
  // w: places on a wide screen, n: places on a phone, as [column, row]. t: the reading in the block.
  // link: [from, to, fluid, words, tag that shows it is flowing, route on a wide screen, route on a phone]
  // routes: s straight, vh down then across, hv across then down, gut through the gap between columns, jog through the gap between rows, u under both, '' none
  const M = {
    portline: { cols: 4, u: { tt: ['Tank terminal', 'FI-120', [0, 0], [0, 0]], cdu: ['Crude distillation', 'FI-201', [1, 0], [1, 0]], agt: ['Gas treating', 'FI-401', [2, 0], [2, 0]], utl: ['Steam and power', 'PI-502', [3, 0], [2, 1]], sws: ['Sour water stripper', 'FI-302', [1, 1], [1, 1]], wwt: ['Water treatment', 'FI-601', [2, 1], [0, 1]], oru: ['Oil regeneration', 'FI-702', [3, 1], [2, 2]] },
      l: [['tt', 'cdu', 'p', 'Crude', 'FI-120'], ['cdu', 'agt', 'g', 'Off-gas', 'FI-212'], ['agt', 'utl', 'f', 'Fuel gas', 'FI-402'], ['cdu', 'sws', 'w', 'Sour water', 'FI-211'], ['sws', 'wwt', 'w', 'Stripped water', 'FI-307'], ['utl', 'oru', 's', 'Steam', 'FI-505']] },
    lng: { cols: 5, u: { inl: ['Inlet reception', 'FI-101', [0, 0], [0, 0]], agr: ['Gas cleaning', 'FI-201', [1, 0], [1, 0]], liq: ['Liquefaction', 'FI-306', [2, 0], [2, 0]], tnk: ['LNG storage', 'PI-503', [3, 0], [1, 1]], jty: ['Jetty', 'FI-601', [4, 0], [1, 2]], mrc: ['Refrigerant', 'JI-403', [2, 1], [2, 1]], utl: ['Power and fuel', 'JI-702', [3, 1], [0, 1]] },
      l: [['inl', 'agr', 'g', 'Feed gas', 'FI-201'], ['agr', 'liq', 'g', 'Dry gas', 'FI-301'], ['liq', 'tnk', 'n', 'LNG', 'FI-306', 's', 'jog'], ['tnk', 'jty', 'n', 'Loading', 'FI-601'], ['mrc', 'liq', 'r', '', 'FI-404', 's-', 's-'], ['liq', 'mrc', 'r', 'Refrigerant', 'FI-404', 's+', 's+'], ['tnk', 'utl', 'f', 'Boil-off gas', 'FI-505'], ['utl', 'mrc', 'f', 'Fuel gas', 'FI-412', 's', '']] },
    nh3: { cols: 5, u: { fds: ['Feed gas', 'FI-101', [0, 0], [0, 0]], ref: ['Reformers', 'TI-201', [1, 0], [1, 0]], shf: ['Shift and CO₂', 'AI-303', [2, 0], [2, 0]], sgc: ['Compressor', 'SI-401', [3, 0], [2, 1]], syn: ['Ammonia loop', 'FI-511', [4, 0], [1, 1]], utl: ['Steam system', 'PI-701', [1, 1], [2, 2]], sto: ['Ammonia storage', 'LI-601', [4, 1], [0, 1]] },
      l: [['fds', 'ref', 'f', 'Mixed feed', 'FI-101'], ['ref', 'shf', 'g', 'Raw gas', 'FI-101'], ['shf', 'sgc', 'g', 'Syngas', 'FI-402'], ['sgc', 'syn', 'g', 'To loop', 'FI-402'], ['syn', 'sto', 'n', 'Ammonia', 'FI-511'], ['ref', 'utl', 's', 'Heat to steam', 'FI-703', 's', ''], ['utl', 'sgc', 's', 'Steam to the turbine', 'FI-408', 'hv', 's']] },
    chem: { cols: 5, u: { mix: ['Feed mixing', 'FI-101', [0, 0], [0, 0]], rx: ['EO reactor', 'FI-213', [1, 0], [1, 0]], eor: ['EO purification', 'FI-408', [2, 0], [2, 0]], gly: ['Glycol reactor', 'FI-501', [3, 0], [2, 1]], dst: ['MEG distillation', 'FI-616', [4, 0], [2, 2]], cyc: ['Cycle gas loop', 'FI-301', [1, 1], [1, 1]], utl: ['Utilities', 'PI-701', [3, 1], [1, 2]] },
      l: [['mix', 'rx', 'g', 'Feed gas', 'FI-301'], ['rx', 'eor', 'g', 'EO gas', 'FI-213'], ['eor', 'gly', 'w', 'EO-water', 'FI-413'], ['gly', 'dst', 'p', 'Glycols', 'FI-510'], ['eor', 'cyc', 'g', 'Cycle gas', 'FI-301', 'vh-', 'jog+'], ['cyc', 'mix', 'g', 'Back to the feed', 'FI-301', 'hv', 'jog-'], ['eor', 'utl', 'a', 'Pure EO', 'FI-412', 'vh+', ''], ['utl', 'dst', 's', 'Steam', 'FI-601', 'hv', 's']] },
    h2: { cols: 5, u: { pwr: ['Wind, solar, grid', 'JI-103', [0, 0], [0, 0]], pem: ['PEM stacks', 'FI-204', [1, 0], [1, 0]], awe: ['Alkaline stacks', 'FI-304', [1, 1], [1, 1]], gtu: ['Purification', 'FI-411', [2, 0], [2, 0]], cmp: ['Compression', 'FI-503', [3, 0], [2, 1]], sto: ['Storage and use', 'FI-601', [4, 0], [2, 2]], utl: ['Water, cooling', 'FI-707', [0, 1], [0, 1]] },
      l: [['pwr', 'pem', 'p', 'Power', 'JI-203', 's-', 's-'], ['pwr', 'awe', 'p', '', 'JI-303', 'gut-', 'gut-'], ['utl', 'awe', 'w', 'Water', 'FI-316', 's+', 's+'], ['utl', 'pem', 'w', '', 'FI-211', 'gut+', 'gut+'], ['pem', 'gtu', 'g', 'Hydrogen', 'FI-204'], ['awe', 'gtu', 'g', 'Hydrogen', 'FI-304', 'hv', 'gut'], ['gtu', 'cmp', 'g', 'Dry gas', 'FI-411'], ['cmp', 'sto', 'g', '70 bar', 'FI-503']] },
    off: { cols: 5, u: { mud: ['Mud pumps, pits', 'FI-201', [0, 0], [0, 0]], drl: ['Drill floor', 'ZI-104', [1, 0], [1, 0]], wct: ['Well control', 'PI-311', [1, 1], [2, 0]], sep: ['Separation', 'FI-400', [2, 0], [0, 1]], gas: ['Gas compression', 'FI-505', [3, 0], [1, 1]], exp: ['Oil and water', 'FI-602', [3, 1], [0, 2]], utl: ['Power', 'JI-702', [4, 0], [2, 1]] },
      l: [['mud', 'drl', 'o', 'Mud', 'FI-201'], ['drl', 'wct', 'o', 'Returns', 'FI-207'], ['wct', 'mud', 'o', 'Mud to pits', 'FI-207', 'hv', 'u'], ['sep', 'gas', 'g', 'Gas', 'FI-505'], ['sep', 'exp', 'p', 'Oil and water', 'FI-404', 'vh', 's'], ['gas', 'utl', 'f', 'Fuel gas', 'JI-702']] },
    // the steam loop runs round the outside: reactor, vessel, turbine, condenser, feedwater and back. A link with several tags flows when any of them does.
    nuc: { cols: 5, bw: 144, u: { rx: ['Reactor core', 'NI-101', [1, 0], [0, 0]], vsl: ['Vessel and steam', 'PI-201', [2, 0], [1, 0]], tg: ['Turbine', 'JI-301', [3, 0], [2, 0]], cnd: ['Condenser', 'PI-401', [4, 0], [2, 1]], fw: ['Feedwater', 'FI-205', [2.5, 1], [1, 1]], saf: ['Emergency cooling', 'TI-602', [0, 0], [0, 2]], pwr: ['Power supply', 'XI-702', [0, 1], [1, 2]] },
      l: [['rx', 'vsl', 's', 'Wet steam', 'FI-204'], ['vsl', 'tg', 's', 'Dry steam', 'FI-303'], ['tg', 'cnd', 's', 'Exhaust', 'FI-303'], ['cnd', 'fw', 'w', 'Condensate', 'FI-502', 'vh', 's'], ['fw', 'rx', 'w', 'Feedwater back to the reactor', 'FI-205', 'hv', 'hv'], ['saf', 'rx', 'a', 'If needed', 'FI-606 FI-607 FI-608', 's', 's-'], ['pwr', 'saf', 'p', 'Safety power', 'XI-703 XI-704']] }
  };
  const key = () => window.MAPKEY === 'portline' || !window.MAPKEY ? 'portline' : String(window.MAPKEY).replace('arena-', '');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function geo(m, small) {
    const cols = small ? 3 : m.cols, W = small ? 360 : 1000, bw = small ? 104 : m.bw || (cols === 4 ? 168 : 138), bh = small ? 56 : 58, py = small ? 80 : 92, top = small ? 6 : 8, rows = 1 + Math.max(...Object.values(m.u).map(q => q[small ? 3 : 2][1]));
    const at = id => { const [c, r] = m.u[id][small ? 3 : 2], cw = small ? 124 : W / cols; const x = small ? 4 + c * 124 + bw / 2 : (c + 0.5) * cw; return { x, y: top + bh / 2 + r * py, c, r }; };
    return { W, H: top * 2 + bh + (rows - 1) * py, bw, bh, py, at };
  }
  function path(g, a, b, route) { // the points of a line, and where its words go
    const o = /\+$/.test(route) ? 1 : /-$/.test(route) ? -1 : 0, k = route.replace(/[+-]$/, ''), hx = g.bw / 2, hy = g.bh / 2, sx = Math.sign(b.x - a.x) || 1, sy = Math.sign(b.y - a.y) || 1;
    if (k === 's') return a.r === b.r ? { p: [[a.x + sx * hx, a.y + o * 9], [b.x - sx * hx, b.y + o * 9]], l: [(a.x + b.x) / 2, o > 0 ? a.y + 24 : a.y + o * 9 - 7, 'middle'] } : { p: [[a.x + o * 16, a.y + sy * hy], [b.x + o * 16, b.y - sy * hy]], l: [a.x + (o > 0 ? 24 : 9), (a.y + b.y) / 2 + 4, 'start'] };
    if (k === 'vh') { const x = a.x + o * 14; return { p: [[x, a.y + sy * hy], [x, b.y], [b.x - sx * hx, b.y]], l: [(x + b.x - sx * hx) / 2, b.y - 7, 'middle'] }; }
    if (k === 'hv') return { p: [[a.x + sx * hx, a.y], [b.x, a.y], [b.x, b.y - sy * hy]], l: [(a.x + sx * hx + b.x) / 2, a.y - 7, 'middle'] };
    if (k === 'gut') { const gx = (a.x + b.x) / 2 + o * (g.W > 500 ? 9 : 4); return { p: [[a.x + sx * hx, a.y + 9 * sy], [gx, a.y + 9 * sy], [gx, b.y - 9 * sy], [b.x - sx * hx, b.y - 9 * sy]] }; }
    const my = Math.max(a.y, b.y) + (k === 'u' ? hy + 11 : -g.py / 2);
    if (k === 'u') return { p: [[a.x, a.y + hy], [a.x, my], [b.x, my], [b.x, b.y + hy]] };
    return { p: [[a.x - sx * -1 * 22, a.y + sy * hy], [a.x - sx * -1 * 22, my + o * 0], [b.x - sx * 22, my], [b.x - sx * 22, b.y - sy * hy]] };
  }
  function svg(m, small) {
    const g = geo(m, small);
    const L = m.l.map(([a, b, f, words, tag, rw, rn]) => {
      const r = small ? (rn == null ? 's' : rn) : rw || 's'; if (!r) return ''; const q = path(g, g.at(a), g.at(b), r), P = q.p, e = P[P.length - 1], d = P[P.length - 2], ang = Math.atan2(e[1] - d[1], e[0] - d[0]) * 180 / Math.PI, pts = P.map(z => z.map(v => +v.toFixed(1)).join()).join(' ');
      return `<polyline class="ln ${f}" points="${pts}"/><polyline class="fl ${f}" data-flow="${tag}" points="${pts}"/><path class="sfa ${f}" d="M0,0 L-8,-4.5 L-8,4.5 Z" transform="translate(${e[0]},${e[1]}) rotate(${ang})"/>${!small && words && q.l ? `<text class="sfw" x="${q.l[0]}" y="${q.l[1]}" text-anchor="${q.l[2]}">${esc(words)}</text>` : ''}`;
    }).join('');
    const U = Object.entries(m.u).filter(([id]) => PL.U[id]).map(([id, [name, tag]]) => {
      const { x, y } = g.at(id), u = PL.U[id], l = x - g.bw / 2, t = y - g.bh / 2, k = PL.S.tags[tag] ? tag : u.kpis[0];
      return `<g class="sfn" data-sf="${id}" tabindex="0" role="button" style="--h:${u.hue}" aria-label="Open ${esc(u.name)}"><rect class="sfb" x="${l}" y="${t}" width="${g.bw}" height="${g.bh}" rx="9"/><rect x="${l}" y="${t + 9}" width="4" height="${g.bh - 18}" rx="2" fill="var(--h)"/><text class="sfc" x="${l + 13}" y="${t + 18}">${esc(small ? u.short : name)}</text><circle class="sfd" cx="${x + g.bw / 2 - 13}" cy="${t + 14}" r="4.5"/><text class="sfv" x="${l + 13}" y="${t + 37}" data-sfv="${k}"></text><text class="sft" x="${l + 13}" y="${t + 51}">${esc(k)}</text></g>`;
    }).join('');
    return `<svg class="${small ? 'sfn-s' : 'sfn-w'}" viewBox="0 0 ${g.W} ${g.H.toFixed(0)}" role="group" aria-label="How the units feed each other">${L}${U}</svg>`;
  }
  const html = () => { const m = M[key()]; return m ? `<div class="sflow sch">${svg(m, false)}${svg(m, true)}</div>` : ''; };
  function upd(sc) {
    const X = PL.S; if (!sc.querySelector('.sflow')) return;
    sc.querySelectorAll('[data-sfv]').forEach(n => { const v = APP.fmtv(n.dataset.sfv), i = v.indexOf(' '); if (n._v === v) return; n._v = v; n.innerHTML = i < 0 ? esc(v) : `${esc(v.slice(0, i))}<tspan class="sfe" dx="4">${esc(v.slice(i + 1))}</tspan>`; });
    sc.querySelectorAll('.sflow [data-flow]').forEach(n => { n.classList.toggle('on', !X.paused && n.dataset.flow.split(' ').some(id => { const t = X.tags[id]; return !!t && t.v > (t.hi - t.lo) * 0.02; })); });
    sc.querySelectorAll('[data-sf]').forEach(n => { let a = 0; for (const q of Object.values(X.alarms)) if (q.active && q.unit === n.dataset.sf) a = a === 1 || q.prio === 1 ? 1 : 2; n.classList.toggle('a1', a === 1); n.classList.toggle('a2', a === 2); });
  }
  const go = e => { const n = e.target.closest && e.target.closest('[data-sf]'); if (n) { e.preventDefault(); APP.setUnit(n.dataset.sf); } };
  document.addEventListener('click', go); document.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); });
  return { html, upd };
})();
