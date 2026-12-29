/* Ripple Map: one fault, nobody acts, and the plant's units light up in the order the simulator produced.
   data-<map>.js holds the recordings (tools/ripple/build.js), logic.js reads them, this file is the page.
   Addresses: #lng = the faults of a plant, #lng/rank = its ranking, #lng/agr-tv213 = one fault */
(() => {
  const X = window.RIPPLE_INDEX || {}, Q = window.RIPLOGIC, $ = i => document.getElementById(i), app = $('app'), KEY = 'arena.ripple', MAPS = Object.keys(X), still = matchMedia('(prefers-reduced-motion:reduce)');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return { r: +(o && o.r) || 0, n: +(o && o.n) || 0 }; } catch { return { r: 0, n: 0 }; } }, save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };
  const mss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, long = t => t < 60 ? `${t} s` : t % 60 && t < 600 ? `${Math.floor(t / 60)} min ${t % 60} s` : `${Math.round(t / 60)} min`;
  const num = (v, d) => { const s = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return (/^-0(\.0*)?$/.test(s) ? s.slice(1) : s).replace('-', '−'); };
  const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
  const ST = ['calm', 'moving', 'alarm', 'tripped'], FL = { p: '#cf9f36', w: '#3f8fd8', s: '#c9d2de', g: '#45b5a6', a: '#9a83d6', f: '#e07a2e', n: '#5fc4ef', r: '#b07ee0', o: '#b0663a' };
  const MIN = LEN => Math.round(LEN / 60);
  let D = null, F = null, P = null, fromList = false, by = 'hurt', raf = 0, W0 = 0;

  // ---------- recordings ----------
  const load = m => window.RIPPLE && RIPPLE[m] ? Promise.resolve(RIPPLE[m]) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = `data-${m}.js`; s.onload = () => window.RIPPLE && RIPPLE[m] ? ok(RIPPLE[m]) : no(); s.onerror = () => { s.remove(); no(); }; document.head.append(s); });
  const unit = u => D.units.find(x => x.id === u), sum = f => Q.sum(D, f), base = id => (D.b ||= {})[id] ||= Q.dec(D.tags[id][7], D.tags[id]), ser = (f, id) => f.tg[id] ? (f.c ||= {})[id] ||= Q.dec(f.tg[id], D.tags[id]) : base(id);
  const val = (f, id, t) => Q.at(D.ts, ser(f, id), t);

  // ---------- first screen ----------
  function start() {
    const me = read(), n = MAPS.reduce((a, m) => a + X[m].f.length, 0);
    document.title = 'Ripple Map'; back(null);
    app.innerHTML = `<div class="w"><div class="top"><h1 tabindex="-1">What does this break, and how long do you have?</h1><p>Pick a fault. Nobody touches the board. Watch the trouble spread from unit to unit, exactly as the simulator played it out.</p><button type="button" class="btn" data-any>Surprise me</button>${me.n ? `<p class="tot">You have called ${me.r} of ${me.n} right.</p>` : ''}</div>
      <h2>${n} faults on ${MAPS.length} plants</h2><div class="plants" style="margin-top:14px">${MAPS.map(m => { const x = X[m]; return `<a href="#${m}"><img src="../assets/${m}.jpg" alt=""><b>${esc(x.n)}</b><span>${x.f.length} faults. ${x.trips} end in a trip if nobody acts.</span>${x.q ? `<span class="q">Quickest: ${esc(x.q[1])}, ${long(x.q[2])}.</span>` : ''}</a>`; }).join('')}</div></div>`;
  }
  function back(to, txt) { const b = $('back'); b.hidden = !to; if (to) { b.href = to; b.textContent = txt; } }

  // ---------- the faults of a plant ----------
  const bar = s => `<span class="bar" role="img" aria-label="${s.reach} of ${D.units.length} units reached">${[3, 2, 1].flatMap(k => Object.values(s.worst).filter(w => w === k).map(() => `<i class="w${k}"></i>`)).join('')}${'<i></i>'.repeat(D.units.length - s.reach)}</span>`;
  function fate(s) {
    if (s.kind === 'silent') return 'Silent until you need it'; if (s.kind === 'slow') return `Nothing in ${MIN(D.len)} min`; if (s.kind === 'spare') return 'The spare takes over'; if (s.kind === 'alone') return 'One alarm, nothing moves';
    const own = s.own ? 'Next' : 'First';
    return s.trip != null ? `<em>${s.trip === 0 ? 'Trips at once' : `Trips in ${long(s.trip)}`}</em>` : s.alarm != null ? `<em class="a">${s.alarm === 0 ? 'Alarm at once' : `${own} alarm in ${long(s.alarm)}`}</em>` : 'No alarm at all';
  }
  const HOW = { hurt: 'Each unit counts 3 if something trips there, 2 for an alarm, 1 for a reading that moves.', soon: 'Soonest trip first, then the soonest alarm.', wide: 'The faults that reach the most units first.' };
  function plant() {
    const m = D.id; document.title = `${D.name} · Ripple Map`; back('#', 'All plants');
    app.innerHTML = `<div class="w"><div class="ph"><div><h1 tabindex="-1">${esc(D.name)}</h1><p>${D.faults.length} faults, each left alone for ${MIN(D.len)} minutes.</p></div><div class="acts"><button type="button" class="btn" data-any="${m}">Surprise me</button><a class="btn alt" href="#${m}/rank">See the ranking</a></div></div>
      <div class="tools"><input id="q" type="search" placeholder="Search a fault or a unit" aria-label="Search a fault or a unit" autocomplete="off"><div class="seg" role="group" aria-label="Sort the faults">${[['hurt', 'Hurts most'], ['soon', 'Least time'], ['wide', 'Widest']].map(([k, t]) => `<button type="button" data-by="${k}" aria-pressed="${k === by}">${t}</button>`).join('')}</div></div><p class="how" id="how"></p><ul class="fl" id="fl"></ul></div>`;
    rows(); $('q').addEventListener('input', rows);
  }
  function rows() {
    const q = $('q').value.trim().toLowerCase().split(/\s+/).filter(Boolean), L = Q.sorted(D, by).filter(f => { const u = unit(f.u), t = `${f.n} ${u.n} ${u.l} ${u.s}`.toLowerCase(); return q.every(w => t.includes(w)); });
    $('how').textContent = HOW[by]; app.querySelectorAll('[data-by]').forEach(b => b.setAttribute('aria-pressed', b.dataset.by === by));
    $('fl').innerHTML = L.length ? L.map(f => { const u = unit(f.u), s = sum(f); return `<li><a href="#${D.id}/${f.id}" data-row style="--h:${u.h}"><span class="un">${esc(u.l)}</span><b>${esc(f.n)}</b><span class="ft"><span>${fate(s)}</span>${bar(s)}</span></a></li>`; }).join('') : '<li class="none">No fault with those words. Try a machine, such as pump or valve.</li>';
  }

  // ---------- ranking ----------
  function rank() {
    const m = D.id; document.title = `${D.name} ranking · Ripple Map`; back('#' + m, 'All faults'); const S = Q.sorted(D, 'soon'), tr = S.filter(f => sum(f).trip != null).slice(0, 8), al = S.filter(f => sum(f).trip == null && sum(f).alarm != null).slice(0, Math.max(0, 8 - tr.length)), wd = Q.sorted(D, 'wide').filter(f => sum(f).reach > 1).slice(0, 8), si = D.faults.filter(f => ['silent', 'slow'].includes(sum(f).kind)), sp = D.faults.filter(f => ['spare', 'alone'].includes(sum(f).kind));
    const row = (f, v, p, c) => `<li><a href="#${m}/${f.id}" data-row style="--p:${Math.max(1, p).toFixed(1)}%;--c:${c}"><span>${esc(f.n)}</span><b>${v}</b></a></li>`, mx = Math.max(60, ...tr.map(f => sum(f).trip)), ma = Math.max(60, ...al.map(f => sum(f).alarm)), t = x => x === 0 ? 'at once' : mss(x);
    app.innerHTML = `<div class="w"><div class="ph"><div><h1 tabindex="-1">${esc(D.name)}: the ranking</h1><p>Counted from the recordings, with nobody at the board.</p></div></div><div class="rk">
      <section><h2>Least time</h2><p class="sub">Minutes and seconds until something trips.</p><ol>${tr.map(f => row(f, t(sum(f).trip), sum(f).trip / mx * 100, 'var(--s3)')).join('')}</ol>${al.length ? `<p class="sub" style="margin-top:14px">No trip, but an alarm after:</p><ol>${al.map(f => row(f, t(sum(f).alarm), sum(f).alarm / ma * 100, 'var(--s2)')).join('')}</ol>` : ''}</section>
      <section><h2>Widest spread</h2><p class="sub">Units reached out of ${D.units.length}.</p><ol>${wd.map(f => row(f, `${sum(f).reach} of ${D.units.length}`, sum(f).reach / D.units.length * 100, 'var(--s1)')).join('')}</ol></section>
      ${sp.length ? `<section class="sil"><h2>One alarm, then quiet</h2><p class="sub">A machine trips and nothing else moves in ${MIN(D.len)} minutes.</p><ol>${sp.map(f => row(f, sum(f).kind === 'spare' ? 'spare runs' : '', 0, 'none')).join('')}</ol></section>` : ''}
      ${si.length ? `<section class="sil"><h2>Silent faults</h2><p class="sub">Nothing on the board tells you about these.</p><ol>${si.map(f => row(f, '', 0, 'none')).join('')}</ol></section>` : ''}</div></div>`;
  }

  // ---------- the map ----------
  function geo(w) {
    const nar = w < 620, k = nar ? 'p' : 'w', low = innerHeight < 520, pad = nar ? 10 : 16, cols = nar ? 3 : D.cols, gx = nar ? 17 : Math.max(24, w * .038), bw = nar ? (w - pad * 2 - gx * 2) / 3 : Math.min(190, (w - pad * 2 - gx * (cols - 1)) / cols), bh = nar ? 100 : low ? 88 : Math.min(170, bw * 1.16), gy = nar ? 25 : low ? 26 : innerWidth >= 1000 ? 88 : 56, off = nar ? pad : (w - cols * bw - (cols - 1) * gx) / 2;
    const rows = 1 + Math.max(...D.units.map(u => u[k][1])), top = nar ? 12 : low ? 12 : 24, at = id => { const [c, r] = unit(id)[k]; return { x: off + bw / 2 + c * (bw + gx), y: top + bh / 2 + r * (bh + gy), r }; };
    return { nar, bw, bh, gx, gy, at, h: top * 2 + rows * bh + (rows - 1) * gy + (D.links.some(l => l[nar ? 5 : 4] === 'u') ? 8 : 0) };
  }
  function path(g, a, b, route) { // the same routes as the Site overview (engine/siteflow.js), in screen pixels
    const o = /\+$/.test(route) ? 1 : /-$/.test(route) ? -1 : 0, k = route.replace(/[+-]$/, ''), hx = g.bw / 2, hy = g.bh / 2, sx = Math.sign(b.x - a.x) || 1, sy = Math.sign(b.y - a.y) || 1, my = Math.max(a.y, b.y) + (k === 'u' ? hy + 10 : -(g.bh + g.gy) / 2);
    if (k === 's') return a.r === b.r ? [[a.x + sx * hx, a.y + o * 10], [b.x - sx * hx, b.y + o * 10]] : [[a.x + o * 16, a.y + sy * hy], [b.x + o * 16, b.y - sy * hy]];
    if (k === 'vh') return [[a.x + o * 14, a.y + sy * hy], [a.x + o * 14, b.y], [b.x - sx * hx, b.y]];
    if (k === 'hv') return [[a.x + sx * hx, a.y], [b.x, a.y], [b.x, b.y - sy * hy]];
    if (k === 'gut') { const x = (a.x + b.x) / 2 + o * (g.nar ? 4 : 8); return [[a.x + sx * hx, a.y + 12 * sy], [x, a.y + 12 * sy], [x, b.y - 12 * sy], [b.x - sx * hx, b.y - 12 * sy]]; }
    if (k === 'u') return [[a.x, a.y + hy], [a.x, my], [b.x, my], [b.x, b.y + hy]];
    return [[a.x + sx * 22, a.y + sy * hy], [a.x + sx * 22, my], [b.x - sx * 22, my], [b.x - sx * 22, b.y - sy * hy]];
  }
  function draw() {
    const box = $('map'), w = box.clientWidth, g = geo(w); W0 = innerWidth; box.style.height = g.h + 'px';
    const L = D.links.map(([a, b, f, , rw, rn]) => { const r = g.nar ? rn : rw; if (!r) return ''; const p = path(g, g.at(a), g.at(b), r), e = p[p.length - 1], q = p[p.length - 2], an = Math.atan2(e[1] - q[1], e[0] - q[0]) * 180 / Math.PI, s = p.map(z => z.map(v => v.toFixed(1)).join()).join(' '); return `<g class="lk" data-a="${a}" data-b="${b}" style="--f:${FL[f] || '#8f9bb0'}"><polyline class="ln" points="${s}"/><polyline class="lf" points="${s}"/><path class="ah" d="M0 0L-9 -5.5L-9 5.5Z" transform="translate(${e[0].toFixed(1)} ${e[1].toFixed(1)}) rotate(${an})"/></g>`; }).join('');
    box.innerHTML = `<svg aria-hidden="true">${L}</svg>${D.units.map(u => { const c = g.at(u.id); return `<button type="button" class="nd${u.id === F.u ? ' src' : ''}" data-u="${u.id}" style="--h:${u.h};left:${(c.x - g.bw / 2).toFixed(1)}px;top:${(c.y - g.bh / 2).toFixed(1)}px;width:${g.bw.toFixed(1)}px;height:${g.bh.toFixed(1)}px"><span class="im"><img src="../assets/units/${D.id}-${u.id}.jpg" alt=""></span><b>${esc(u.l)}</b><output></output><em></em></button>`; }).join('')}`;
    P.chars = Math.floor((g.bw - 19) / 8.5); P.ids = g.bw >= 122; P.last = {}; paint();
  }

  const LIM = { HH: 'very high', H: 'high', L: 'low', LL: 'very low' }, words = a => a[2].replace(/ (HH|H|L|LL) (−?[\d.,]+)\s*(.*)$/, (m, k, v, u) => `: ${LIM[k]} alarm at ${v}${u ? '\u00a0' + u : ''}`); // the alarm list writes H 50 ppmv; here it is a sentence
  // ---------- what happened, in order ----------
  function story(f) {
    const E = [], s = sum(f), u0 = unit(f.u); E.push({ t: 0, k: 9, u: f.u, x: f.n + '.' });
    const al = new Set();
    for (const a of f.al) { const [t, key, , prio, u, trip] = a, x = words(a) + '.'; if (al.has(key)) continue; al.add(key); if (s.own && key === s.own[1]) { E[0].x = x; E[0].k = 1; continue; } E.push({ t, k: trip || prio === 1 ? 1 : 2, trip, u, x }); }
    for (const [u, m] of Object.entries(f.mv)) {
      const t = m.iv[0][0], g = D.tags[m.a], i = Math.min(D.ts.length - 1, D.ts.findIndex(x => x >= t + 4)), d = i > 0 ? ser(f, m.a)[i] - base(m.a)[i] : 0;
      if (!f.al.some(a => a[4] === u && a[7] === m.a && a[0] <= t + 4)) E.push({ t, k: 0, u, x: `${g[0]} goes ${d < 0 ? 'below' : 'above'} normal.` });
      const e = m.iv[m.iv.length - 1][1]; if (e != null && Q.state(f, u, D.len) === 0) E.push({ t: e, k: 9, u, x: 'Its readings are back to normal.' });
    }
    for (const [t, x, radio] of f.log) E.push({ t, k: 9, x: radio ? `On the radio: “${x}”` : x + (/[.!?]$/.test(x) ? '' : '.') });
    const first = E.shift(); E.sort((a, b) => a.t - b.t || (b.u === u0.id) - (a.u === u0.id)); E.unshift(first); return E;
  }

  // ---------- one fault ----------
  function play(f, know) {
    F = f; const u = unit(f.u), s = sum(f), E = story(f), quiet = s.kind !== 'live', last = E[E.length - 1].t, T = quiet ? D.len : Math.min(D.len, Math.max(180, Math.ceil((last + Math.max(20, last * .06)) / 60) * 60));
    // the playback slows down where things happen and runs through the empty stretches
    const at = [...new Set(E.map(e => e.t))].sort((a, b) => a - b), pt = [0], pp = [0]; if (!quiet) for (const t of at) if (t > 0) { pt.push(t); pp.push(pp[pp.length - 1] + Math.max(.45, Math.min(2.6, (t - pt[pt.length - 2]) / 50))); } const tail = pp[pp.length - 1] + (quiet ? 5 : 1.4); pt.push(T); pp.push(tail);
    P = { t: 0, T, E, at, pt, pp, on: false, done: false, know, ask: 1, g1: undefined, g2: undefined, last: {}, shown: -1, quiet };
    document.title = `${f.n} · Ripple Map`; back('#' + D.id, D.name);
    const tk = quiet ? '' : D.units.flatMap(x => { let v = 0; const o = []; for (const t of at) { const n = Q.state(f, x.id, t); if (n > v) { o.push([t, n]); v = n; } } return o; }).sort((a, b) => a[1] - b[1]).map(([t, k]) => `<i class="k${k}" style="left:${(t / T * 100).toFixed(2)}%"></i>`).join('');
    app.innerHTML = `<div class="w"><div class="ti" style="--h:${u.h}"><h1 tabindex="-1">${esc(f.n)}</h1><p><b>${esc(u.l)}</b>, ${esc(D.name)}. Nobody acts.</p></div><div class="pl"><div class="hero"><div class="map ask" id="map"></div><p class="leg"><span><i class="d"></i>The fault is here</span><span><i></i>Calm</span><span><i style="background:var(--s1)"></i>A reading moved</span><span><i style="background:var(--s2)"></i>Alarm</span><span><i style="background:var(--s3)"></i>Tripped</span></p></div>
      <div class="side"><div class="panel" id="gq"></div><div class="panel" id="tp" hidden><div class="cnt"><div class="ck"><span>Nobody acts</span><b id="ck">0:00</b></div><div id="c1"><span>${s.own ? 'Alarm after' : 'First alarm'}</span><b></b></div><div id="c2"><span>${s.own ? 'Trip after' : 'First trip'}</span><b></b></div></div>
        <div class="tl"><div class="tk" id="tk" aria-hidden="true">${tk}</div><input id="sl" type="range" min="0" max="${T}" step="1" value="0" aria-label="Time since the fault"></div><div class="ax"><span>0:00</span><span>${mss(T)}</span></div><div class="go"><button type="button" class="btn alt" data-go="-1">Back</button><button type="button" class="btn" id="pb" data-go="0">Play</button><button type="button" class="btn alt" data-go="1">Next</button></div><div class="call" id="call" hidden></div></div>
        <section class="ev" id="evs" hidden><h2>What happened</h2><ol id="ev"></ol></section></div><section class="end" id="end" hidden></section></div></div>`;
    draw(); question(); $('sl').addEventListener('input', e => { stop(); seek(+e.target.value); label(); });
  }
  const GT = [['Under 2 min', 0, 120], ['2 to 10 min', 120, 600], ['10 to 55 min', 600, 1e9]];
  function question() {
    const s = sum(F), g = $('gq'), n1 = unit(F.u).l; app.querySelector('.map').classList.toggle('ask', P.ask === 1); g.hidden = !P.ask; g.className = 'panel gq'; if (!P.ask) return;
    g.innerHTML = P.ask === 1 ? `<h2>Where does it spread first?</h2><p class="sub">Tap the unit on the map.</p><div class="ch"><button type="button" class="one" data-g1="">It stays in ${esc(n1)}</button></div><button type="button" class="lnk" data-skip>Skip the guess and play</button>`
      : `<h2>How long until ${s.own ? 'something else' : 'something'} trips?</h2><div class="ch">${GT.map((q, i) => `<button type="button" data-g2="${i}">${q[0]}</button>`).join('')}<button type="button" data-g2="-1">It does not trip</button></div><button type="button" class="lnk" data-skip>Skip the guess and play</button>`;
  }
  function guess(q, v) { if (q === 1) { P.g1 = v; P.ask = P.know ? 0 : 2; } else { P.g2 = v; P.ask = 0; } if (P.ask) question(); else begin(); }
  function begin() { P.ask = 0; question(); $('tp').hidden = $('evs').hidden = false; $('call').hidden = P.g1 === undefined && P.g2 === undefined; seek(0); const r = $('tp').getBoundingClientRect(); if (r.bottom > innerHeight && innerWidth < 1000) $('map').scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }); go(); }

  // the guess and the answer
  function first() { const s = sum(F); if (!s.others.length) return { ok: [''], t: D.len }; const t = s.others[0][1]; return { ok: s.others.filter(o => o[1] <= t + 2).map(o => o[0]), t }; }
  function verdict(t) {
    const s = sum(F), o = [], f = first(); let r = 0, n = 0;
    if (P.g1 !== undefined) { n++; const y = f.ok.includes(P.g1), w = P.g1 ? unit(P.g1).l : `it stays in ${unit(F.u).l}`; if (t < Math.min(f.t, P.T)) o.push(`<p>Your call: ${esc(P.g1 ? w + ' is hit first' : w)}.</p>`); else { if (y) r++; const a = f.ok[0] ? `${f.ok.map(x => unit(x).l).join(' and ')}, ${f.t === 0 ? 'at once' : 'after ' + mss(f.t)}` : `it stays in ${unit(F.u).l}`; o.push(`<p class="${y ? 'y' : 'n'}">${y ? 'Right' : 'Not this time'}: ${esc(a)}.</p>`); } }
    if (P.g2 !== undefined) { n++; const q = GT[P.g2], y = q ? s.trip != null && s.trip >= q[1] && s.trip < q[2] : s.trip == null, due = s.trip == null ? P.T : s.trip; if (t < due) o.push(`<p>Your call: ${q ? 'a trip in ' + q[0].toLowerCase() : 'no trip'}.</p>`); else { if (y) r++; o.push(`<p class="${y ? 'y' : 'n'}">${y ? 'Right' : 'Not this time'}: ${s.trip == null ? `no trip in ${MIN(D.len)} minutes` : s.trip === 0 ? 'the trip comes at once' : `the trip comes after ${mss(s.trip)}`}.</p>`); } }
    return { html: o.join(''), r, n };
  }

  function paint() { // everything that depends on the time
    const t = P.t, s = sum(F), live = !P.ask;
    for (const n of app.querySelectorAll('.nd')) {
      const u = n.dataset.u, k = live ? Q.state(F, u, t) : 0, kp = unit(u).k, al = k > 1 ? F.al.filter(a => a[4] === u && a[0] <= t && (a[6] == null || a[6] > t) && F.tg[a[7]]).pop() : null, m = F.mv[u], id = al ? al[7] : live && m && m.iv[0][0] <= t && !(F.tg[kp] && Math.abs(val(F, kp, t) - Q.at(D.ts, base(kp), t)) > .03 * (D.tags[kp][3] - D.tags[kp][2])) ? m.a : kp, g = D.tags[id], v = num(live ? val(F, id, t) : base(id)[0], g[4]), full = `${v} ${g[1]}`;
      const h = full.length <= P.chars ? `${v} <small>${esc(g[1])}</small>` : v; if (n._h !== h) { n._h = h; n.querySelector('output').innerHTML = h; }
      if (P.last[u] !== k || n._l !== live) { const src = u === F.u; n._l = live; n.classList.remove('s0', 's1', 's2', 's3', 'pop'); n.classList.add('s' + k); if (k > (P.last[u] || 0) && live) { void n.offsetWidth; n.classList.add('pop'); }  n.setAttribute('aria-label', `${unit(u).l}: ${k ? ST[k] : src ? 'the fault is here' : 'calm'}`); P.last[u] = k; }
      const w = k ? (P.ids ? id + ' · ' : '') + ST[k] : u === F.u ? 'fault here' : ST[0]; if (n._w !== w) { n._w = w; n.querySelector('em').textContent = w; }
    }
    for (const l of app.querySelectorAll('.lk')) l.classList.toggle('on', live && P.last[l.dataset.a] > 0 && P.last[l.dataset.b] > 0);
    if (!live) return;
    $('ck').textContent = mss(t); const sl = $('sl'); if (+sl.value !== Math.round(t)) sl.value = t; sl.style.setProperty('--p', `${(t / P.T * 100).toFixed(2)}%`); sl.setAttribute('aria-valuetext', `${mss(t)} after the fault`);
    const c = (id, at, cls) => { const e = $(id), hit = at != null && t >= at, over = t >= P.T; e.className = hit ? cls : over ? 'off' : ''; e.querySelector('b').textContent = hit ? at === 0 ? 'at once' : mss(at) : over ? 'none' : '…'; }; c('c1', s.alarm, 'warm'); c('c2', s.trip, 'hot');
    const n = P.E.filter(e => e.t <= t).length; if (n !== P.shown) { const grow = n > P.shown; P.shown = n; $('ev').innerHTML = P.E.slice(0, n).map(e => { const u = e.u && unit(e.u); return `<li class="p${e.k}"${u ? ` style="--h:${u.h}"` : ''}><button type="button" data-t="${e.t}"><time>${mss(e.t)}</time><span>${u ? `<em>${esc(u.l)}</em>` : ''}${esc(e.x)}</span></button></li>`; }).join(''); if (grow && P.on) $('evs').scrollTop = 1e6; }
    if (!$('call').hidden) { const h = verdict(t).html; if (P.vh !== h) { P.vh = h; $('call').innerHTML = h; } }
    if (t >= P.T && !P.done) finish();
  }
  function seek(t) { P.t = Math.max(0, Math.min(P.T, t)); paint(); }
  const lin = (a, b, x) => { let i = 1; while (i < a.length - 1 && a[i] < x) i++; const w = a[i] - a[i - 1]; return b[i - 1] + (b[i] - b[i - 1]) * (w ? Math.max(0, Math.min(1, (x - a[i - 1]) / w)) : 1); };
  function go() { if (P.t >= P.T) { P.t = 0; P.last = {}; } P.on = true; label(); let p = lin(P.pt, P.pp, P.t), was = 0; const me = P; const f = now => { if (P !== me || !P.on || !$('ck')) return; if (was) p += Math.min(.1, (now - was) / 1000); was = now; const end = P.pp[P.pp.length - 1]; seek(p >= end ? P.T : lin(P.pp, P.pt, p)); if (P.t >= P.T) return stop(); raf = requestAnimationFrame(f); }; cancelAnimationFrame(raf); raf = requestAnimationFrame(f); }
  function stop() { cancelAnimationFrame(raf); if (P) { P.on = false; label(); } }
  const label = () => { const b = $('pb'); if (b) b.textContent = P.on ? 'Pause' : P.t >= P.T ? 'Play again' : 'Play'; };
  function jump(d) { stop(); const t = d > 0 ? P.at.find(x => x > P.t + .5) ?? P.T : [...P.at].reverse().find(x => x < P.t - .5) ?? 0; seek(t); label(); }

  function finish() {
    P.done = true; const s = sum(F), u = unit(F.u), v = verdict(P.T), N = D.units.length, A = D.asg[F.id] || [], q = /transmitter|gauge|monitor|reads/i.test(F.n);
    if (v.n) { const o = read(); o.r += v.r; o.n += v.n; save(o); }
    const say = s.kind === 'silent' ? ['Nothing moves until you need it.', q ? 'The instrument is wrong and the board looks normal. No alarm tells you.' : 'The fault is there, but no reading and no alarm shows it. You find out when the plant calls on this equipment.'] : s.kind === 'slow' ? [`Nothing leaves normal in ${MIN(D.len)} minutes.`, `The largest shift is ${F.most[1]} % of the scale, on ${D.tags[F.most[0]][0].toLowerCase()} (${F.most[0]}). This one needs longer than the recording.`] : s.kind === 'spare' ? ['The spare takes over.', 'One alarm, then nothing else moves. The plant runs on without a second spare until this one is repaired.'] : s.kind === 'alone' ? ['One alarm, then quiet.', `No reading moves in ${MIN(D.len)} minutes.`]
      : [s.trip != null ? s.trip === 0 ? 'It trips at once.' : `You had ${long(s.trip)}.` : s.alarm != null ? `No trip in ${MIN(D.len)} minutes.` : 'No alarm ever came.', `${s.trip > 0 ? `${s.own ? 'The next' : 'The first'} trip: ${s.tripA[2]}. ` : ''}${s.reach === 1 ? `It stays in ${unit(s.hits[0][0]).l}.` : s.reach === N ? 'It reaches every unit.' : `It reaches ${s.reach} of ${N} units.`}${F.fz && !F.al.length ? ` ${F.fz[0]} is stuck, so the board looks normal.` : ''}`];
    const e = $('end'); e.hidden = false;
    e.innerHTML = `<h2>${esc(say[0])}</h2><p>${esc(say[1])}</p>${v.n ? `<p class="cal">You called ${v.r} of ${v.n} right.</p>` : ''}<h2>Can you stop it?</h2><p>${A.length ? `${A.length > 1 ? 'These assignments put' : 'This assignment puts'} the same fault in front of you, with the board in your hands.` : `No assignment uses this fault yet. In crew mode a second person can set it off while you run the board.`}</p><div class="acts">${A.map(a => `<a class="btn" href="../${D.id}/index.html#assignments/${encodeURIComponent(a[0])}">Play “${esc(a[1])}”</a>`).join('') || `<a class="btn" href="../${D.id}/index.html#crew">Open crew mode</a>`}<button type="button" class="btn alt" data-any="${D.id}">Another fault</button><button type="button" class="btn alt" data-share>Share this fault</button></div>`;
  }

  // ---------- a unit ----------
  function sheet(u) {
    const U = unit(u), t = P.t, all = P.done, box = $('sheet'), m = F.mv[u], ids = Object.keys(F.tg).filter(id => D.tags[id][5] === u), k = Q.state(F, u, t), al = [...new Map(F.al.filter(a => a[4] === u && (all || a[0] <= t)).map(a => [a[1], a])).values()];
    const off = id => { const g = D.tags[id], a = ser(F, id), b = base(id); let d = 0; for (let i = 0; i < a.length; i++) if (all || D.ts[i] <= t) d = Math.max(d, Math.abs(a[i] - b[i]) / (g[3] - g[2])); return d; }, L = ids.map(id => [id, off(id)]).filter(x => x[1] >= .03 || al.some(a => a[7] === x[0])).sort((a, b) => (b[0] === (m && m.a)) - (a[0] === (m && m.a)) || b[1] - a[1]).map(x => x[0]);
    const wires = D.links.filter(l => l[0] === u || l[1] === u).map(([a, b, , w]) => `<li>${a === u ? `Sends ${esc((w || 'its product').toLowerCase())} to` : `Takes ${esc((w || 'its supply').toLowerCase())} from`} <b>${esc(unit(a === u ? b : a).l)}</b></li>`).join('');
    box.innerHTML = `<div class="sh"><h2 id="shT" tabindex="-1">${esc(U.n)}</h2><button type="button" data-x>Close</button></div><div class="sb"><p>${k ? `At ${mss(t)}: ${ST[k] === 'moving' ? 'a reading has moved' : ST[k] === 'alarm' ? 'in alarm' : 'tripped'}.` : `At ${mss(t)}: calm.`} ${m || al.length ? '' : all ? 'This fault never reaches it.' : ''}</p>${L.length ? `<p class="key"><span><i></i>With the fault</span><span><i class="b"></i>Without it</span><span><i class="l"></i>Alarm limit</span></p>${L.map(id => trend(id, t, all)).join('')}` : all ? '' : '<p>No reading here has moved so far.</p>'}${al.length ? `<h3>Alarms</h3><ul class="wires">${al.map(a => `<li><b>${mss(a[0])}</b> ${esc(words(a))}</li>`).join('')}</ul>` : ''}${wires ? `<h3>How it is connected</h3><ul class="wires">${wires}</ul>` : ''}</div>`;
    if (!box.open) box.showModal(); box.scrollTop = 0; $('shT').focus();
  }
  function trend(id, t, all) {
    const g = D.tags[id], a = ser(F, id), b = base(id), T = all ? P.T : Math.max(120, t), n = Math.max(2, D.ts.findIndex(x => x >= T) + 1 || D.ts.length), W = 300, H = 84, al = Object.entries(g[6] || {}).filter(x => x[1] != null), A = a.slice(0, n), B = b.slice(0, n);
    let lo = Math.min(...A, ...B), hi = Math.max(...A, ...B); const sp = Math.max(hi - lo, (g[3] - g[2]) * .08); for (const [, x] of al) if (x > hi && x - hi < sp * .8) hi = x; else if (x < lo && lo - x < sp * .8) lo = x;
    const mid = (lo + hi) / 2, h = Math.max(hi - lo, (g[3] - g[2]) * .08) * .56, y = v => (H - (v - mid + h) / (2 * h) * H).toFixed(1), x = i => Math.min(W, D.ts[i] / T * W).toFixed(1), p = v => v.map((q, i) => `${i ? 'L' : 'M'}${x(i)} ${y(q)}`).join('');
    const now = val(F, id, t), nb = Q.at(D.ts, b, t);
    return `<div class="tr"><div class="h"><span>${esc(g[0])}<small>${id}</small></span><output>${num(now, g[4])} <small>${esc(g[1])}</small></output></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(g[0])}: ${num(now, g[4])} ${esc(g[1])} with the fault, ${num(nb, g[4])} without it"><rect width="${W}" height="${H}" fill="#070d1a"/>${al.filter(q => Math.abs(q[1] - mid) < h).map(q => `<line x1="0" x2="${W}" y1="${y(q[1])}" y2="${y(q[1])}" stroke="${q[0].length > 1 ? '#ff5b4d' : '#f5b82e'}" stroke-width="1.5" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>`).join('')}<path d="${p(B)}" fill="none" stroke="#93a3bd" stroke-width="1.6" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/><path d="${p(A)}" fill="none" stroke="#6cc8f5" stroke-width="2.6" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${all && t < T ? `<line x1="${t / T * W}" x2="${t / T * W}" y1="0" y2="${H}" stroke="#fff" stroke-width="1.4" vector-effect="non-scaling-stroke"/>` : ''}</svg><p class="nl"><span>0:00</span><span>${num(nb, g[4])} without the fault</span><span>${mss(T)}</span></p></div>`;
  }

  // ---------- addresses ----------
  let tok = 0;
  async function route() {
    stop(); const my = ++tok, know = fromList; fromList = false; if ($('sheet').open) $('sheet').close(); const [m, id] = location.hash.slice(1).split('/'); F = P = null;
    const has = Object.prototype.hasOwnProperty.call(X, m); if (!has) { start(); return top(); }
    if (!(window.RIPPLE && RIPPLE[m])) app.innerHTML = `<div class="w"><p class="none">Getting the ${esc(X[m].n)} recordings.</p></div>`;
    try { D = await load(m); } catch { if (my !== tok) return; back('#', 'All plants'); app.innerHTML = `<div class="w"><div class="ph"><div><h1 tabindex="-1">The recordings did not load</h1><p>Check your connection, then try again.</p></div><div class="acts"><button type="button" class="btn" data-again>Try again</button></div></div></div>`; return; }
    if (my !== tok) return;
    const f = id && D.faults.find(q => q.id === id); if (f) play(f, know); else if (id === 'rank') rank(); else { plant(); if (id) toast('That fault is not in the list any more.'); }
    top();
  }
  const top = () => { scrollTo(0, 0); const h = app.querySelector('h1'); if (h && route.n) h.focus({ preventScroll: true }); route.n = 1; };
  function any(m) { const M = m || MAPS[Math.floor(Math.random() * MAPS.length)], L = X[M].f.filter(i => !F || i !== F.id || D.id !== M); location.hash = `${M}/${L[Math.floor(Math.random() * L.length)]}`; }
  async function share() { const u = location.href, t = `${F.n} on ${D.name}: how long do you have?`; if (navigator.share) { try { await navigator.share({ title: 'Ripple Map', text: t, url: u }); } catch {} return; } try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch { toast('Copy the address from the bar above'); } }

  document.addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if (b = q('[data-any]')) return any(b.dataset.any); if (q('[data-row]')) { fromList = true; return; } if (b = q('[data-by]')) { by = b.dataset.by; return rows(); } if (q('[data-again]')) return route(); if (q('[data-share]')) return share();
    if (e.target === $('sheet') || q('[data-x]')) return $('sheet').close(); if (!P) return;
    if (b = q('[data-u]')) { const u = b.dataset.u; if (P.ask === 1) { if (u === F.u) toast('The fault starts here. Pick where it goes next.'); else guess(1, u); return; } stop(); return sheet(u); }
    if (b = q('[data-g1]')) return guess(1, ''); if (b = q('[data-g2]')) return guess(2, +b.dataset.g2); if (q('[data-skip]')) return begin();
    if (b = q('[data-go]')) { const d = +b.dataset.go; if (d) return jump(d); if (P.on) { stop(); } else go(); return; }
    if (b = q('[data-t]')) { stop(); seek(+b.dataset.t); label(); if (innerWidth < 1000) $('map').scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }); }
  });
  addEventListener('hashchange', route); addEventListener('resize', () => { if (P && $('map') && innerWidth !== W0) draw(); });
  route();
})();
