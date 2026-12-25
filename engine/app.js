/* Portline UI: routing, control room screens, faceplates, trends, alarms, field tasks, assignments, library */
{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TOUCH = matchMedia('(pointer:coarse)').matches;
  const PH = () => innerWidth <= 700 || innerHeight <= 520 && innerWidth <= 1000; // phone layout, upright or on its side: the same limits as in the style sheets
  const LS = () => PH() && innerHeight <= 520 && innerWidth > innerHeight; // on its side
  const SHORT = {}; // names short enough for the site overview come from PL.MAP.ovlabel
  const shortName = k => SHORT[k] || (PL.MAP && PL.MAP.ovlabel || {})[k];
  const pic = (id, dir = 'units') => `../assets/${dir}/${(window.MAPKEY || 'arena-lng').replace('arena-', '')}-${id}.jpg`;
  const MIR = !!(window.Mirror && Mirror.on), HERE = k => MIR && /^(unit|view|trends|dock)$/.test(k); // a second screen keeps its own unit, view, charts and pins
  const store = { get(k, d) { const K = (window.MAPKEY || 'arena-lng') + '.' + k; try { const v = HERE(k) && sessionStorage.getItem(K) || (HERE(k) && k === 'dock' ? null : localStorage.getItem(K)); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { (HERE(k) ? sessionStorage : localStorage).setItem((window.MAPKEY || 'arena-lng') + '.' + k, JSON.stringify(v)); } catch { } } };
  const { SCN, LIB } = window.CONTENT;
  const S = () => PL.S;
  const UI = { unit: store.get('unit', 'ov'), view: store.get('view', 'sch'), sel: null, pens: [], twin: 600, focusPen: 0, cursor: null, horn: false, run: null, random: false, nextFault: 0 };
  const PEN = ['#5b9cff', '#ff8a3d', '#3ecf6e', '#d27cff', '#ff5c8a', '#2fd0e0', '#e8d14a', '#c9d2de']; // the Trends page starts with the same set
  const OVPENS = (PL.MAP && PL.MAP.ovpens) || ['FI-120', 'TI-201', 'AI-305', 'AI-408', 'PI-502', 'AI-604', 'AI-706'];

  PL.reset({});

  // ---------- helpers ----------
  function toast(msg) { const t = $('toast'), sb = $('scnBar'), put = () => t.style.setProperty('--tt', (document.body.dataset.view === 'control' ? Math.max(sb ? sb.getBoundingClientRect().bottom : 0, $('pause').getBoundingClientRect().bottom) : 0) + 10 + 'px'); t.textContent = msg; put(); setTimeout(put, 150); t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }
  function almState(tagId) { let p = 0; for (const a of Object.values(S().alarms)) if (a.tag === tagId && a.active) p = p === 1 ? 1 : a.prio; return p; }
  function unitAlarms(u) { let n1 = 0, n2 = 0; for (const a of Object.values(S().alarms)) if ((a.unit === u || (u === ((PL.MAP && PL.MAP.allUnit) || 'cdu') && a.unit === 'all')) && (a.active || !a.acked)) a.prio === 1 ? n1++ : n2++; return [n1, n2]; }
  const ctlFor = vid => Object.values(S().ctl).find(c => c.out === vid || (vid === 'FV-503' && c.id === 'LIC-503'));
  const ctlOfPv = tid => Object.values(S().ctl).find(c => c.pv === tid);
  const tagUnit = id => S().tags[id]?.unit;

  // ---------- routing ----------
  const VIEWS = ['home', 'control', 'trends', 'assignments', 'library', 'profile', ...Object.keys((window.ArenaX && ArenaX.views) || {}).filter(k => $('v-' + k))];
  Scene3D.setNight(!!store.get('night', false));
  if (matchMedia('(pointer:coarse)').matches) { const c = document.querySelector('#heroGl .cap'); if (c) c.textContent = 'Drag to orbit · tap a plant'; }
  if (store.get('night', false)) document.querySelectorAll('[data-night]').forEach(b => b.innerHTML = '☀<span> Day</span>');
  document.addEventListener('click', e => { if (!e.target.closest('[data-night]')) return; const on = !Scene3D.isNight(); Scene3D.setNight(on); store.set('night', on); document.querySelectorAll('[data-night]').forEach(b => b.innerHTML = on ? '☀<span> Day</span>' : '☾<span> Night</span>'); });
  document.querySelector('.site nav').addEventListener('click', () => { $('modal').classList.remove('on'); document.body.classList.remove('fpopen'); });
  function route() {
    const [h, sub] = location.hash.slice(1).split('/'); const v = VIEWS.includes(h) ? h : 'home';
    if (route.last && route.last !== v) $('toast').classList.remove('on');
    if (route.last && route.last !== v && !(v === 'control' && UI.mk === 'brief')) { $('modal').classList.remove('on'); document.body.classList.remove('fpopen'); } route.last = v;
    if (v !== 'library' && !$('mv').hidden) { stopTour(); $('mv').hidden = true; document.body.style.overflow = ''; Models.close(); }
    VIEWS.forEach(x => $('v-' + x).classList.toggle('on', x === v)); document.body.dataset.view = v;
    document.querySelectorAll('.site nav a').forEach(a => a.getAttribute('href') === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (v === 'home') Scene3D.mount($('heroGl'), { spin: true, pitch: 0.4, tour: u => { const c = $('heroGl').querySelector('.cap'); if (c) c.innerHTML = u ? `<b style="color:${u.hue}">●</b> ${esc(u.name)}: ${esc(u.blurb.split('. ')[0])}` : 'The whole site: ' + PL.UNITS.length + ' units, ' + esc((PL.MAP && PL.MAP.name) || 'one plant') + '. Drag to take over the camera.'; }, onPick: id => { const q = S().eq[id]; setUnit(q.unit || 'ov'); select({ k: 'eq', id }); location.hash = 'control'; } });
    if (v === 'control') { renderScreen(); }
    if (v === 'trends') renderTrends();
    if (v === 'assignments') { renderAssign(); const q = sub && SCN.find(x => x.id === decodeURIComponent(sub)); if (q) setTimeout(() => { history.replaceState(null, '', '#assignments'); startScn(q); }, 0); }
    if (v === 'profile') { scrollTo(0, 0); Profile.render(); }
    if (window.ArenaX && ArenaX.views[v]) { try { ArenaX.views[v](sub); } catch (e) { console.error(e); } }
    if (v === 'library') { renderLib(); if (sub != null && LIB[+sub] && Models.has(LIB[+sub])) setTimeout(() => openMV(+sub), 0); }
    window.scrollTo(0, 0);
  }
  addEventListener('hashchange', () => { if (UI.mvBack) { UI.mvBack = false; return; } route(); }); // closing a model keeps the place in the library list

  // ---------- home ----------
  function counts() {
    const s = S();
    return [[PL.UNITS.length, 'connected units'], [Object.keys(s.tags).length, 'live process tags'], [Object.keys(s.ctl).length, 'PID control loops'], [Object.keys(s.pmp).length, 'pumps, compressors and drives'], [Object.keys(s.vlv).length, 'valves'], [Object.keys(s.field).length, 'field jobs for the crew'], [PL.UNITS.reduce((a, u) => a + u.faults.length, 0), 'faults that can strike'], [SCN.length, 'scored assignments'], [LIB.length, 'library entries']];
  }
  function heroShift() { // the phone's opening picture also starts the next shift
    const gl = $('heroGl'), best = store.get('best') || {}, ok = s => (best[s.id] || 0) >= 65, s = SCN.find(q => q.steps && !ok(q)) || SCN.find(q => !ok(q)); let b = gl.querySelector('.herofs'); if (!s) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'herocta herofs'; gl.appendChild(b); }
    b.textContent = SCN.some(ok) ? 'Next shift' : 'Start first shift'; b.setAttribute('aria-label', `${b.textContent}: ${s.title}`); b.onclick = () => startScn(s);
  }
  function renderHome() {
    const c = counts();
    $('heroStats').innerHTML = [c[0], c[1], c[2], [c[7][0], 'assignments']].map(([n, l]) => `<div><b>${n}</b>${l}</div>`).join('');
    $('homeMods').innerHTML = c.filter((_, i) => i > 2 && i !== 7).map(([n, l]) => `<div><b>${n}</b>${l}</div>`).join('');
    $('homeUnits').innerHTML = PL.UNITS.map(u => `<article class="ucard" style="--h:${u.hue}"><div class="top"><img src="${pic(u.id)}" alt="" loading="lazy" draggable="false"><h3><i></i>${u.name}</h3></div><div class="body"><p>${u.blurb}</p><div class="chips">${u.kpis.slice(0, 4).map(k => `<span class="chip">${k}</span>`).join('')}</div><a class="go" href="#control" data-unit="${u.id}"><button class="blue" tabindex="-1">Open ${esc(u.name)} ›</button></a></div></article>`).join('') + `<article class="ucard uall" style="--h:#ff8a3d"><div class="top"><img src="${pic('siten')}" alt="" loading="lazy" draggable="false"><h3><i></i>The whole site at once</h3></div><div class="body"><p>All seven units on one overview board: key values, alarms and trips side by side, with field tasks and the radio log. Switch to 3D to walk the live site model.</p><div class="chips"><span class="chip">7 units</span><span class="chip">${Object.keys(S().tags).length} tags</span><span class="chip">3D model</span></div><a class="go" href="#control"><button class="pri" tabindex="-1">Open the site overview ›</button></a></div></article>`;
    heroShift();
    $('homeUnits').querySelectorAll('[data-mv]').forEach(n => { const tv = n.querySelector('.tv'); if (tv) tv.textContent = fmtv(n.dataset.mv); });
    $('homeUnits').querySelectorAll('[data-mc]').forEach(n => { const c = S().ctl[n.dataset.mc], t = S().tags[c.pv]; const q = k => n.querySelector(k); if (q('.cm')) q('.cm').textContent = c.mode; if (q('.cpv')) q('.cpv').textContent = `PV ${fixd(t.v, t.dec)} ${t.eu}`; if (q('.csp')) q('.csp').textContent = `SP ${c.sp.toFixed(t.dec)}  OP ${c.op.toFixed(0)}%`; });
    $('homeUnits').querySelectorAll('[data-mlvl]').forEach(n => { const v = PL.clamp(PL.get(n.dataset.mlvl), 0, 100), h = +n.dataset.h, y = +n.dataset.y; const hh = (h - 4) * v / 100; n.setAttribute('height', hh); n.setAttribute('y', y + h - 2 - hh); });
  }
  $('homeUnits').addEventListener('click', e => { const a = e.target.closest('[data-unit]'); if (a) setUnit(a.dataset.unit); });

  // ---------- control room: toolbar ----------
  function renderTabs() {
    $('tabs').innerHTML = [['ov', 'Site overview', 'Site'], ...PL.UNITS.map(u => [u.id, u.name, u.short, u.tab])].map(([id, n, sh, tb]) => `<button data-u="${id}" aria-pressed="${UI.unit === id}" title="${esc(n)}"><span class="tln">${tb || n}</span><span class="tsh">${sh}</span><span class="n" hidden></span></button>`).join('');
  }
  function updTabs() {
    $('tabs').querySelectorAll('button').forEach(b => {
      const u = b.dataset.u; let n1 = 0, n2 = 0;
      if (u === 'ov') { for (const a of Object.values(S().alarms)) if (a.active || !a.acked) a.prio === 1 ? n1++ : n2++; } else [n1, n2] = unitAlarms(u);
      const sp = b.querySelector('.n'); sp.hidden = !(n1 + n2); sp.textContent = n1 + n2; sp.classList.toggle('p2', !n1);
      b.setAttribute('aria-pressed', UI.unit === u);
    });
  }
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) setUnit(b.dataset.u); });
  const SPEEDS = [1, 5, 15, 30, 60];
  document.addEventListener('click', e => { if (e.target.closest('#speedCycle')) { const i = SPEEDS.indexOf(S().speed); S().speed = SPEEDS[(i + 1) % SPEEDS.length]; updSpeed(); } });
  $('speed').innerHTML = SPEEDS.map(s => `<button data-s="${s}" aria-pressed="${s === 1}">${s}×</button>`).join('');
  $('speed').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; S().speed = +b.dataset.s; updSpeed(); });
  function updSpeed() { $('speed').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === S().speed)); if ($('speedCycle')) $('speedCycle').textContent = S().speed + '× ▸'; const ph = PH(); $('pause').textContent = ph ? (S().paused ? '▶' : '❚❚') : S().paused ? 'Resume' : 'Pause'; $('pause').setAttribute('aria-label', S().paused ? 'Resume' : 'Pause'); $('pause').classList.toggle('wait', !!(S().paused && UI.run && !UI.run.done)); }
  $('pause').onclick = () => { S().paused = !S().paused; updSpeed(); };
  setTimeout(() => { try { updSpeed(); } catch (e) {} }, 0);
  $('vmode').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; UI.view = b.dataset.v; store.set('view', UI.view); renderScreen(); });
  $('horn').onclick = () => { UI.horn = !UI.horn; $('horn').textContent = UI.horn ? 'Sound on' : 'Sound off'; $('horn').setAttribute('aria-pressed', UI.horn); if (UI.horn) beep(660, 0.08); };
  let actx;
  function beep(f = 880, d = 0.25) { try { actx ||= new AudioContext(); const o = actx.createOscillator(), gn = actx.createGain(); o.frequency.value = f; o.type = 'square'; gn.gain.value = 0.05; o.connect(gn).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch { } }
  PL.on('alarm', a => { if (a && a.prio === 1 && UI.horn) { beep(880); setTimeout(() => beep(660), 300); } });
  $('ackAll').onclick = () => { PL.ackAll(); renderAlarms(); };

  function setUnit(u) {
    UI.unit = u; store.set('unit', u);
    UI.pens = (u === 'ov' ? OVPENS : PL.U[u].pens).slice(); UI.focusPen = 0;
    if (u !== 'ov' && innerWidth > 1000 && !UI.run) { const g = PL.U[u].g.find(e => e[0] === 'c'); if (g) UI.sel = { k: 'ctl', id: g[3] }; }
    if ($('v-control').classList.contains('on')) renderScreen();
    renderPens(); renderCrew(); renderFP(true); updTabs();
  }

  // ---------- schematic ----------
  const BASIN = { 'API separator': 'API', 'pH tank': 'NEU', 'Aeration basin': 'AER', Clarifier: 'CLR' };
  const linesFirst = g => { const k = ['ld', 'L', 'sg', 'sa']; return [...k.flatMap(t => g.filter(e => e[0] === t)), ...g.filter(e => !k.includes(e[0]))]; };
  const autoLd = g => { const segs = [], shapes = [], out = [];
    for (const e of g) { if (e[0] === 'L') { const pts = e[1].split(' ').map(q => q.split(',').map(Number)); for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i], e[3]]); }
      else if (['tank', 'col', 'drum', 'basin', 'furn', 'boiler', 'derrick'].includes(e[0])) shapes.push([e[1], e[2], e[3], e[4], e[5]]);
      else if (['pump', 'hx', 'comp', 'gen'].includes(e[0])) shapes.push([e[1] - 14, e[2] - 14, 28, 28, e[3]]);
      else if (e[0] === 'clar') shapes.push([e[1] - e[3], e[2] - e[3] * 0.4, e[3] * 2, e[3] * 0.8, null]); }
    const boxes = g.filter(e => e[0] === 'v' || e[0] === 'c').map(e => [e[1], e[2], e[0] === 'v' ? 122 : 128, e[0] === 'v' ? 38 : 52]);
    const inBox = (x, y, sk) => boxes.some(b => b !== sk && x > b[0] - 2 && x < b[0] + b[2] + 2 && y > b[1] - 2 && y < b[1] + b[3] + 2);
    const manual = g.filter(e => e[0] === 'ld').flatMap(e => { const r = []; for (let i = 1; i < e.length; i += 2) r.push([e[i], e[i + 1]]); return r; });
    for (const e of g) { if (e[0] !== 'v') continue; const B = [e[1], e[2], 122, 38], sk = boxes.find(b => b[0] === e[1] && b[1] === e[2]); if (manual.some(([x, y]) => x >= B[0] - 3 && x <= B[0] + B[2] + 3 && y >= B[1] - 3 && y <= B[1] + B[3] + 3)) continue;
      const near = (px, py) => { const cx = Math.max(B[0], Math.min(px, B[0] + B[2])), cy = Math.max(B[1], Math.min(py, B[1] + B[3])); return [Math.hypot(px - cx, py - cy), cx, cy]; };
      let best = null; const consider = (px, py, tagged) => { const [d, cx, cy] = near(px, py); const sc = d - (tagged ? 60 : 0); if (!best || sc < best.sc) best = { sc, d, px, py, cx, cy }; };
      for (const [a, b, tg] of segs) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i <= n; i++) consider(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, tg === e[3]); }
      for (const sh of shapes) { const [x, y, w, h, tg] = sh; for (let i = 0; i <= 8; i++) { consider(x + w * i / 8, y, tg === e[3]); consider(x + w * i / 8, y + h, tg === e[3]); consider(x, y + h * i / 8, tg === e[3]); consider(x + w, y + h * i / 8, tg === e[3]); } }
      if (!best || best.d < 7 || best.d > 110) continue;
      const mx = (best.cx + best.px) / 2, my = (best.cy + best.py) / 2; if (inBox(mx, my, sk)) continue;
      out.push(['ld', +best.cx.toFixed(1), +best.cy.toFixed(1), +best.px.toFixed(1), +best.py.toFixed(1)]); }
    return out; };
  // signal lines: controller to its valve, and master controller to slave (thin dashed, drawn under everything else)
  const autoSig = g => { const out = [], cb = {}; for (const e of g) if (e[0] === 'c') cb[e[3]] = [e[1], e[2], e[1] + 140, e[2] + 54];
    const vert = (B, vx, ty) => { const X = PL.clamp(vx, B[0] + 10, B[2] - 10), up = ty < B[1]; return [X, up ? B[1] : B[3]]; };
    for (const e of g) { if (e[0] !== 'cv') continue; const c = ctlFor(e[3]), B = c && cb[c.id]; if (!B) continue; const vx = e[1], ay = e[2] - 20;
      if (Math.hypot(vx - (B[0] + B[2]) / 2, ay - (B[1] + B[3]) / 2) > 380) continue;
      if (ay > B[1] && ay < B[3]) { if (vx < B[0] || vx > B[2]) out.push(['sg', vx < B[0] ? B[0] : B[2], ay, vx < B[0] ? vx + 10 : vx - 10, ay]); continue; }
      const [X, y0] = vert(B, vx, ay); if (Math.abs(X - vx) < 10) { if (ay > B[3]) out.push(['sg', vx, y0, vx, e[2] - 27]); else out.push(['sg', vx > X ? X : X, y0, X, e[2] + 9]); } else out.push(['sg', X, y0, X, ay, X < vx ? vx - 10 : vx + 10, ay]); }
    for (const id in cb) { const c = S().ctl[id], M = c && c.from && cb[c.from], B = cb[id]; if (!M) continue; const ox = [Math.max(M[0], B[0]), Math.min(M[2], B[2])], oy = [Math.max(M[1], B[1]), Math.min(M[3], B[3])];
      if (ox[1] - ox[0] > 12) { const x = (ox[0] + ox[1]) / 2, dn = B[1] > M[1]; out.push(['sg', x, dn ? M[3] : M[1], x, dn ? B[1] : B[3]], ['sa', x, dn ? B[1] : B[3], dn ? 'd' : 'u']); }
      else if (oy[1] - oy[0] > 12) { const y = (oy[0] + oy[1]) / 2, rt = B[0] > M[0]; out.push(['sg', rt ? M[2] : M[0], y, rt ? B[0] : B[2], y], ['sa', rt ? B[0] : B[2], y, rt ? 'r' : 'l']); }
      else { const y = (M[1] + M[3]) / 2, x = (B[0] + B[2]) / 2, rt = x > M[0], dn = B[1] > y; out.push(['sg', rt ? M[2] : M[0], y, x, y, x, dn ? B[1] : B[3]], ['sa', x, dn ? B[1] : B[3], dn ? 'd' : 'u']); } }
    return out; };
  function el(e) {
    const [t, x, y] = e;
    switch (t) {
      case 'L': return `<polyline class="ln ${e[2]}" points="${e[1]}"/>${e[3] ? `<polyline class="fl ${e[2]}" data-flow="${e[3]}" points="${e[1]}"/>` : ''}`;
      case 'tank': { const [, , , w, h, lvl, lb] = e; return `<g class="hot" data-k="eq" data-id="${lb}"><rect class="eqp" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><rect class="liq" data-lvl="${lvl}" data-y="${y}" data-h="${h}" x="${x + 2}" y="${y}" width="${w - 4}" height="0"/><text class="lbl" x="${x + w / 2}" y="${y + 22}" text-anchor="middle">${lb}</text></g>`; }
      case 'col': { const [, , , w, h, lb, lvl, id] = e; let tr = ''; for (let k = y + 50; k < y + h - 60; k += 22) tr += `<line x1="${x + 6}" x2="${x + w - 6}" y1="${k}" y2="${k}" stroke="var(--hmiline)" stroke-width="1.5"/>`; const bh = h * 0.16; return `<g class="hot" data-k="eq" data-id="${id || lb}"><rect class="eqp" x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2}"/>${tr}${lvl ? `<rect class="liq" data-lvl="${lvl}" data-y="${y + h - bh - 8}" data-h="${bh}" x="${x + 4}" y="${y}" width="${w - 8}" height="0"/>` : ''}<text class="lbl" x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" transform="rotate(-90 ${x + w / 2} ${y + h / 2})">${lb}</text></g>`; }
      case 'drum': { const [, , , w, h, lvl, lb] = e; return `<g class="hot" data-k="eq" data-id="${lb}"><rect class="eqp" x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/><rect class="liq" data-lvl="${lvl}" data-y="${y}" data-h="${h}" x="${x + h / 3}" y="${y}" width="${w - h / 1.5}" height="0"/><text class="lbl" x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle">${lb}</text></g>`; }
      case 'pump': return `<g class="hot" data-k="pmp" data-id="${e[3]}"><rect x="${x - 18}" y="${y - 18}" width="36" height="42" fill="#000" fill-opacity="0"/><circle class="eqp" data-pmp="${e[3]}" cx="${x}" cy="${y}" r="15"/><path d="M${x - 9} ${y + 13} L${x - 15} ${y + 22} L${x + 15} ${y + 22} L${x + 9} ${y + 13}" fill="none" stroke="var(--hmiink)" stroke-width="2"/><text class="sm" x="${x}" y="${y + 36}" text-anchor="middle">${e[3]}</text></g>`;
      case 'cv': { const c = ctlFor(e[3]); return `<g class="hot" data-k="${c ? 'ctl' : 'vlv'}" data-id="${c ? c.id : e[3]}"><rect x="${x - 18}" y="${y - 26}" width="36" height="44" fill="#000" fill-opacity="0"/><path class="eqp" data-cv="${e[3]}" d="M${x - 11} ${y - 8} L${x + 11} ${y + 8} L${x + 11} ${y - 8} L${x - 11} ${y + 8} Z"/><path d="M${x} ${y} V${y - 18} M${x - 10} ${y - 18} A10 8 0 0 1 ${x + 10} ${y - 18} Z" fill="var(--hmi2)" stroke="var(--hmiink)" stroke-width="2"/><text class="sm" data-cvp="${e[3]}" x="${e[4] === 'c' ? x : x > 880 || e[4] === 'l' ? x - 14 : x + 14}" y="${e[4] === 'b' || e[4] === 'c' ? y + 24 : y - 12}" style="font-size:11px${e[4] === 'c' ? ';text-anchor:middle' : x > 880 || e[4] === 'l' ? ';text-anchor:end' : ''}">${e[3]}</text></g>`; }
      case 'xv': return `<g class="hot" data-k="vlv" data-id="${e[3]}"><rect x="${x - 18}" y="${y - 26}" width="36" height="44" fill="#000" fill-opacity="0"/><path class="eqp" data-xv="${e[3]}" d="M${x - 11} ${y - 8} L${x + 11} ${y + 8} L${x + 11} ${y - 8} L${x - 11} ${y + 8} Z"/><rect x="${x - 7}" y="${y - 24}" width="14" height="12" fill="var(--hmi2)" stroke="var(--hmiink)" stroke-width="2"/><line x1="${x}" x2="${x}" y1="${y - 12}" y2="${y}" stroke="var(--hmiink)" stroke-width="2"/><text class="sm" x="${x + 13}" y="${y - 27}">${e[3]}</text></g>`;
      case 'hx': return `<g${S().eq[e[3]] ? ` class="hot" data-k="eq" data-id="${e[3]}"` : ''}><circle class="eqp" cx="${x}" cy="${y}" r="17"/><path d="M${x - 17} ${y} l6 -8 l6 16 l6 -16 l6 16 l6 -8" fill="none" stroke="var(--hmiink)" stroke-width="2"/><text class="sm" x="${x}" y="${y + 32}" text-anchor="middle">${e[3]}</text></g>`;
      case 'furn': { const [, , , w, h, lb] = e; return `<g class="hot" data-k="eq" data-id="${lb}"><path class="eqp" d="M${x} ${y + h} V${y + 40} L${x + w * 0.3} ${y} H${x + w * 0.7} L${x + w} ${y + 40} V${y + h} Z"/><path d="M${x + 20} ${y + 60} V${y + h - 20} M${x + w - 20} ${y + 60} V${y + h - 20}" stroke="var(--hmiink)" stroke-width="2" stroke-dasharray="6 4"/><path data-flame="1" d="M${x + w / 2 - 25} ${y + h - 6} q8 -40 12 -10 q6 -50 13 -4 q6 -40 13 4 q4 -28 12 10 Z" fill="var(--hmi2)" stroke="var(--hmiink)"/><text class="lbl" x="${x + w / 2}" y="${y + 80}" text-anchor="middle">${lb}</text><text class="sm" data-bms="1" x="${x + w / 2}" y="${y + 100}" text-anchor="middle"></text></g>`; }
      case 'comp': return `<g class="hot" data-k="pmp" data-id="${e[3]}"><path class="eqp" data-pmp="${e[3]}" d="M${x - 24} ${y - 26} L${x + 24} ${y - 12} V${y + 12} L${x - 24} ${y + 26} Z"/><text class="lbl" x="${x}" y="${y + 46}" text-anchor="middle">${e[4] ?? e[3]}</text></g>`;
      case 'ld': { const q = e.slice(1); let d = ''; for (let i = 0; i < q.length; i += 2) d += (i ? ' L' : 'M') + q[i] + ' ' + q[i + 1]; return `<path class="ldr" d="${d}" fill="none"/>`; }
      case 'sg': { const q = e.slice(1); let d = ''; for (let i = 0; i < q.length; i += 2) d += (i ? ' L' : 'M') + q[i] + ' ' + q[i + 1]; return `<path class="sig" d="${d}" fill="none"/>`; }
      case 'sa': { const d = { r: [-7, -4, -7, 4], l: [7, -4, 7, 4], u: [-4, 7, 4, 7], d: [-4, -7, 4, -7] }[e[3]]; return `<path class="siga" d="M${x} ${y} L${x + d[0]} ${y + d[1]} L${x + d[2]} ${y + d[3]} Z"/>`; }
      case 'eqb': return `<g class="eqb hot" data-k="eq" data-id="${e[3]}" transform="translate(${x},${y})"><rect class="frame" width="${e[5] || 128}" height="28" rx="4"/><text x="${(e[5] || 128) / 2}" y="18" text-anchor="middle">${esc(e[4] || e[3])}</text></g>`;
      case 'ar': { const d = { r: [-9, -5, 0, 0, -9, 5], l: [9, -5, 0, 0, 9, 5], u: [-5, 9, 0, 0, 5, 9], d: [-5, -9, 0, 0, 5, -9] }[e[3] || 'r']; return `<path class="arw" d="M${x + d[0]} ${y + d[1]} L${x + d[2]} ${y + d[3]} L${x + d[4]} ${y + d[5]}" fill="none"/>`; }
      case 'fl': return `<path class="flue" d="${e[1]}" fill="none"/>`;
      case 'v': return `<g class="val hot" data-k="tag" data-id="${e[3]}" data-v="${e[3]}" transform="translate(${x},${y})"><rect class="frame" width="122" height="38" rx="3"/><text class="tid" x="6" y="15" style="font-size:11px">${e[3]}</text><text x="6" y="32" class="tv"></text></g>`;
      case 'c': return `<g class="val hot" data-k="ctl" data-id="${e[3]}" data-c="${e[3]}" transform="translate(${x},${y})"><rect class="frame" width="140" height="54" rx="3" stroke-width="2"/><text x="6" y="15" style="font-size:12px;font-weight:600">${e[3]}</text><text x="134" y="15" text-anchor="end" class="cm" style="font-size:12px;font-weight:600"></text><text x="6" y="31" class="cpv"></text><text x="6" y="47" class="csp" style="font-size:12px"></text></g>`;
      case 'fig': return `<g data-fig="${e[3]}" transform="translate(${x} ${y})"></g>`; // a live drawing from PL.MAP.figs
      case 't': return `<text class="sm${y <= 30 && e[4] === 13 || e[3].length > 48 ? ' nz' : ''}" x="${x}" y="${y}" style="font-size:${e[4] || 14}px">${esc(e[3])}</text>`;
      case 'go': { const gw = Math.max(120, Math.round(e[4].length * 6.9) + 30); return `<g class="go hot" data-go="${e[3]}"><rect x="${x - gw / 2}" y="${y - 14}" width="${gw}" height="28" rx="14"/><text x="${x}" y="${y + 5}" text-anchor="middle">${esc(e[4])} ›</text></g>`; }
      case 'ship': return `<g class="hot" data-k="eq" data-id="SHIP"><path class="eqp" d="M${x} ${y} H${x + 170} L${x + 150} ${y + 50} H${x + 15} Z"/><rect class="eqp" x="${x + 10}" y="${y - 30}" width="34" height="30"/><path d="M0 ${y + 62} q20 -8 40 0 t40 0 t40 0 t40 0 t40 0" transform="translate(${x - 20},0)" fill="none" stroke="#2f77ff" stroke-width="2"/></g>`;
      case 'basin': { const [, , , w, h, lb] = e; return `<g class="hot" data-k="eq" data-id="${BASIN[lb] || lb}"><path class="eqp" d="M${x} ${y} V${y + h} H${x + w} V${y}"/><rect class="liq" x="${x + 2}" y="${y + 14}" width="${w - 4}" height="${h - 16}" opacity=".45"/>${lb === 'Aeration basin' ? `<g data-bubbles="1">${Array.from({ length: 18 }, (_, i) => `<circle class="bub" cx="${x + 15 + (i * 53) % (w - 30)}" cy="${y + h - 6}" r="${2 + i % 3}" style="animation-delay:${(i * 0.37) % 2.4}s"/>`).join('')}</g>` : ''}<text class="lbl" x="${x + w / 2}" y="${y + h / 2 + 8}" text-anchor="middle">${lb}</text></g>`; }
      case 'clar': return `<g class="hot" data-k="eq" data-id="CLR"><ellipse class="eqp" cx="${x}" cy="${y}" rx="${e[3]}" ry="${e[3] * 0.45}"/><text class="lbl" x="${x}" y="${y + 5}" text-anchor="middle">${e[4]}</text></g>`;
      case 'boiler': { const [, , , w, h, lb] = e; return `<g class="hot" data-k="eq" data-id="${lb}"><rect class="eqp" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/><path d="M${x + 30} ${y + 60} V${y + h - 30} M${x + 60} ${y + 60} V${y + h - 30} M${x + 90} ${y + 60} V${y + h - 30} M${x + 120} ${y + 60} V${y + h - 30} M${x + 150} ${y + 60} V${y + h - 30}" stroke="var(--hmiline)" stroke-width="3"/><text class="lbl" x="${x + w / 2}" y="${y + h - 10}" text-anchor="middle">${lb}</text><text class="sm" data-boiler="1" x="${x + w / 2}" y="${y + h + 18}" text-anchor="middle"></text></g>`; }
      case 'stack': return `<g><path class="eqp" d="M${x - 12} ${y + 50} L${x - 8} ${y - 30} H${x + 8} L${x + 12} ${y + 50}"/></g>`;
      case 'gen': return `<g class="hot" data-k="pmp" data-id="${e[3]}"><path class="eqp" data-pmp="${e[3]}" d="M${x} ${y} L${x + 60} ${y - 20} V${y + 60} L${x} ${y + 40} Z"/><circle class="eqp" cx="${x + 100}" cy="${y + 20}" r="28"/><text class="lbl" x="${x + 100}" y="${y + 26}" text-anchor="middle">G</text><text class="sm" x="${x + 30}" y="${y + 80}" text-anchor="middle">${e[3]}</text></g>`;
      case 'slug': { const [, , , w, h, lvl, lb] = e; let f = ''; for (let i = 0; i < 4; i++) { const yy = y + 12 + i * (h - 24) / 3; f += `<rect x="${x + 18}" y="${yy - 9}" width="${w - 30}" height="18" rx="9" fill="none" stroke="var(--hmiink)" stroke-width="2"/>`; } return `<g class="hot" data-k="eq" data-id="${lb}"><rect class="eqp" x="${x + w * 0.52}" y="${y}" width="${w * 0.48}" height="${h}" rx="8"/><rect class="liq" data-lvl="${lvl}" data-y="${y}" data-h="${h}" x="${x + w * 0.52 + 2}" y="${y}" width="${w * 0.48 - 4}" height="0" opacity=".8"/><rect class="eqp" x="${x}" y="${y}" width="22" height="${h}" rx="6"/>${f}<text class="lbl" x="${x + w * 0.26}" y="${y + h / 2 + 5}" text-anchor="middle">${lb}</text><text class="sm" x="${x + w * 0.76}" y="${y + h + 16}" text-anchor="middle">liquid storage fingers</text></g>`; }
      case 'mche': { const [, , , w, h, lb] = e; let hx = ''; for (let k = y + 70; k < y + h - 70; k += 18) hx += `<path d="M${x + 8} ${k} L${x + w - 8} ${k + 12}" stroke="var(--hmiline)" stroke-width="1.5" fill="none"/>`; return `<g class="hot" data-k="eq" data-id="${lb}"><rect class="eqp" x="${x}" y="${y + 30}" width="${w}" height="${h - 60}"/><path class="eqp" d="M${x} ${y + 31} Q${x + w / 2} ${y - 20} ${x + w} ${y + 31} Z"/><path class="eqp" d="M${x} ${y + h - 31} Q${x + w / 2} ${y + h + 20} ${x + w} ${y + h - 31} Z"/>${hx}<line x1="${x}" x2="${x + w}" y1="${y + h * 0.45}" y2="${y + h * 0.45}" stroke="var(--hmiink)" stroke-width="2" stroke-dasharray="6 4"/><text class="lbl" x="${x + w / 2}" y="${y + h / 2 + 30}" text-anchor="middle">${lb}</text><text class="sm" x="${x + w / 2}" y="${y + h * 0.45 - 8}" text-anchor="middle">cold bundle</text><text class="sm" x="${x + w / 2}" y="${y + h * 0.82}" text-anchor="middle">warm bundle</text></g>`; }
      case 'lngt': { const [, , , w, h, lvl, lb] = e; return `<g class="hot" data-k="eq" data-id="${lb}"><path class="eqp" d="M${x} ${y + h} V${y + 26} Q${x + w / 2} ${y - 14} ${x + w} ${y + 26} V${y + h} Z"/><rect x="${x + 10}" y="${y + 30}" width="${w - 20}" height="${h - 38}" fill="var(--hmi)" stroke="var(--hmiink)" stroke-width="1.5" rx="2"/><rect class="liq lngl" data-lvl="${lvl}" data-y="${y + 30}" data-h="${h - 38}" x="${x + 12}" y="${y + 30}" width="${w - 24}" height="0"/><text class="lbl" x="${x + w / 2}" y="${y + 60}" text-anchor="middle">${lb}</text><text class="sm" x="${x + w / 2}" y="${y + 78}" text-anchor="middle">9% Ni inner tank</text></g>`; }
      case 'gt': return `<g class="hot" data-k="pmp" data-id="${e[3]}"><path class="eqp" d="M${x - 150} ${y - 16} L${x - 110} ${y - 26} H${x - 70} L${x - 40} ${y - 18} V${y + 18} L${x - 70} ${y + 26} H${x - 110} L${x - 150} ${y + 16} Z"/><line x1="${x - 40}" x2="${x - 24}" y1="${y}" y2="${y}" stroke="var(--hmiink)" stroke-width="4"/><path class="eqp" data-pmp="${e[3]}" d="M${x - 24} ${y - 26} L${x + 24} ${y - 12} V${y + 12} L${x - 24} ${y + 26} Z"/><text class="sm" x="${x - 95}" y="${y + 4}" text-anchor="middle">${e[4] || 'gas turbine'}</text><text class="lbl" x="${x}" y="${y + 46}" text-anchor="middle">${e[3]}</text></g>`;
      case 'derrick': { const [, , , w, h, lb] = e, cx = x + w / 2, bx = i => w / 2 - (w / 2 - 14) * i / 6; let br = ''; for (let i = 0; i < 6; i++) { const a = bx(i), b = bx(i + 1), ya = y + h - i * h / 6, yb = ya - h / 6; br += `<path d="M${cx - a} ${ya} L${cx + b} ${yb} M${cx + a} ${ya} L${cx - b} ${yb} M${cx - b} ${yb} H${cx + b}" fill="none" stroke="var(--hmiline)" stroke-width="1.5"/>`; } return `<g class="hot" data-k="eq" data-id="${lb}"><path class="eqp" d="M${x} ${y + h} L${cx - 14} ${y} H${cx + 14} L${x + w} ${y + h} Z"/>${br}<path d="M${cx} ${y} V${y + h * 0.34}" stroke="var(--hmiink)" stroke-width="1.5" stroke-dasharray="3 3"/><rect class="eqp" x="${cx - 13}" y="${y + h * 0.34}" width="26" height="30" rx="4"/><path d="M${cx} ${y + h * 0.34 + 30} V${y + h + 60}" stroke="var(--hmiink)" stroke-width="5"/><rect class="eqp" x="${x - 16}" y="${y + h}" width="${w + 32}" height="12" rx="2"/><path class="eqp" d="M${cx - 13} ${y + h + 60} H${cx + 13} L${cx} ${y + h + 80} Z"/><text class="lbl" x="${cx}" y="${y + h - 12}" text-anchor="middle">Derrick</text></g>`; }
      case 'fan': { const [, , , w, lb] = e; let f = ''; for (let i = 0; i < 3; i++) { const cx = x + w * (i + 0.5) / 3; f += `<circle cx="${cx}" cy="${y + 32}" r="12" fill="none" stroke="var(--hmiink)" stroke-width="2"/><path d="M${cx - 10} ${y + 32} H${cx + 10} M${cx} ${y + 22} V${y + 42}" stroke="var(--hmiink)" stroke-width="2"/>`; } return `<g${S().eq[lb] ? ` class="hot" data-k="eq" data-id="${lb}"` : ''}><rect class="eqp" x="${x}" y="${y + 10}" width="${w}" height="12" rx="2"/>${f}<text class="sm" x="${x + w / 2}" y="${y + 60}" text-anchor="middle">${lb} air coolers</text></g>`; }
      case 'arm': return `<g><path d="M${x} ${y} V${y - 50} L${x + 18} ${y - 66} L${x + 30} ${y - 30}" fill="none" stroke="var(--hmiink)" stroke-width="3"/><circle cx="${x + 18}" cy="${y - 66}" r="4" fill="var(--hmiink)"/><rect x="${x - 8}" y="${y - 2}" width="16" height="8" fill="var(--hmiline)"/><path d="M${x + 30} ${y - 30} V${y + 96}" stroke="var(--hmiline)" stroke-width="2" stroke-dasharray="4 4"/></g>`;
      case 'carrier': { let d = ''; for (let i = 0; i < 4; i++) { const cx = x + 120 + i * 105; d += `<path class="eqp" d="M${cx - 42} ${y} A42 38 0 0 1 ${cx + 42} ${y}" />`; } return `<g class="hot" data-k="eq" data-id="SHIP"><path class="eqp" d="M${x} ${y} H${x + 560} L${x + 530} ${y + 60} H${x + 20} Z"/>${d}<rect class="eqp" x="${x + 14}" y="${y - 44}" width="46" height="44"/><text class="lbl" x="${x + 36}" y="${y + 38}">LNG carrier · 174 000 m³</text><path d="M${x - 40} ${y + 74} q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" fill="none" stroke="var(--hmiline)" stroke-width="2"/></g>`; }
      case 'blower': return `<g class="hot" data-k="pmp" data-id="${e[3]}"><circle class="eqp" data-pmp="${e[3]}" cx="${x}" cy="${y}" r="18"/><path d="M${x - 10} ${y - 10} L${x + 10} ${y + 10} M${x + 10} ${y - 10} L${x - 10} ${y + 10}" stroke="var(--hmi)" stroke-width="3"/><text class="sm" x="${x}" y="${y + 36}" text-anchor="middle">${e[3]}</text></g>`;
    }
    return '';
  }
  const unitSvg = u => { const g = PL.U[u].g; return `<svg class="sch" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(PL.U[u].name)} schematic">${linesFirst(g.concat(autoLd(g), autoSig(g))).map(el).join('')}</svg>`; };
  function renderScreen() {
    { const cp = document.body.dataset.cpane || 'board'; if (cp === 'board') $('cbar').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.cb === (UI.view === '3d' ? '3d' : 'board'))); }
    const sc = $('screen');
    sc.classList.toggle('auto', UI.view !== '3d' && UI.unit === 'ov'); document.body.classList.toggle('uov', UI.unit === 'ov'); sc.classList.toggle('schm', UI.view !== '3d' && UI.unit !== 'ov');
    $('vmode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === UI.view));
    if (UI.view === '3d') {
      if (!sc.querySelector('.gl')) { sc.innerHTML = `<div class="tip3d" hidden></div><button class="nightbtn" data-night>${Scene3D.isNight() ? '☀<span> Day</span>' : '☾<span> Night</span>'}</button>`; }
      Scene3D.mount(sc, { unit: UI.unit === 'ov' ? null : UI.unit, onPick: id => { const q = S().eq[id]; if (q.unit && q.unit !== UI.unit) { UI.unit = q.unit; store.set('unit', q.unit); UI.pens = PL.U[q.unit].pens.slice(); renderPens(); renderCrew(); updTabs(); Scene3D.flyTo(q.unit); } select({ k: 'eq', id }); } });
    } else if (UI.unit === 'ov') {
      const SUM = (PL.MAP && PL.MAP.ovsum) || [['FI-120', 'Crude to refinery'], ['PI-502', 'Steam header'], ['JI-510', 'Grid import'], ['FI-FLR', 'Flare flow']];
      sc.innerHTML = `<div class="ov2"><div class="ovsum">${SUM.filter(([k]) => S().tags[k]).map(([k, l]) => `<div data-sum="${k}"><small>${l}</small><b><span></span><em>${S().tags[k].eu}</em></b></div>`).join('')}<div data-sum="alm"><small>Active alarms</small><b><span></span></b></div><div data-sum="trip"><small>Trips this shift</small><b><span></span></b></div></div>${window.SiteFlow ? SiteFlow.html() : ''}
      <div class="ovgrid">${PL.UNITS.map(u => { const k0 = u.kpis[0], t0 = S().tags[k0]; return `<div class="ovc" role="button" tabindex="0" data-u="${u.id}" style="--h:${u.hue}" aria-label="Open ${esc(u.name)}"><header><span class="code">${esc(u.short)}</span><h5>${esc(u.name)}</h5><span class="st" data-oa="${u.id}">Normal</span></header>
        <div class="ovh"><div><small><i class="ovk">${k0.replace(/-/g, '\u2011')} · </i>${esc(shortName(k0) || t0.desc).replace(/-/g, '\u2011')}</small><b><span data-ovh="${k0}"></span><em>${t0.eu}</em></b></div><div data-ovs="${k0}"></div></div>
        <div class="ind-list">${u.kpis.slice(1).map(k => { const t = S().tags[k]; return `<div class="ind" data-ind="${k}"><span title="${esc(t.desc)}"><code>${k}</code>${esc(shortName(k) || t.desc)}</span><span class="v" data-ov="${k}"></span><div class="mai" data-mai="${k}">${t.alm && t.alm.l != null && t.alm.h != null ? `<span class="nb" style="left:${(t.alm.l - t.lo) / (t.hi - t.lo) * 100}%;width:${(t.alm.h - t.alm.l) / (t.hi - t.lo) * 100}%"></span>` : ''}<span class="pt"></span></div></div>`; }).join('')}</div></div>`; }).join('')}<button class="ov3d" data-ov3d><img src="${pic('site')}" alt=""><span>Walk the site in 3D ›</span></button></div></div>`;
    } else {
      const ph = PH(); Z.s = 1; Z.cx = 500; Z.cy = 280;
      sc.innerHTML = `<div class="zctl"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="fit">Fit</button></div>${ph && !store.get('panHint') && !UI.hintShown && (UI.hintShown = true) ? '<div class="panhint">Drag to move</div>' : ''}${unitSvg(UI.unit)}`;
    }
    $('screen').querySelectorAll('svg.sch:not(.mini) [data-k],svg.sch:not(.mini) [data-go]').forEach(n => { n.setAttribute('tabindex', '0'); n.setAttribute('role', 'button'); const id = n.dataset.id || n.dataset.go, d = S().tags[id] || S().ctl[id] || S().pmp[id] || S().vlv[id]; n.setAttribute('aria-label', n.dataset.go ? n.textContent.trim() : `${id}${d && d.desc ? ', ' + d.desc : ''}`); });
    updScreen(); markSel(); if (PH() && $('screen').querySelector('svg.sch')) { const zc = $('screen').querySelector('.zctl'); zc.insertAdjacentHTML('afterbegin', miniMap($('screen').querySelector('svg.sch'))); const mm = zc.querySelector('.mmap'), go = e => { const r = mm.getBoundingClientRect(), v = drawBox($('screen').querySelector('svg.sch')); if (Z.s <= 1.01) Z.s = 1.8; Z.cx = v.x - 14 + (e.clientX - r.left) / r.width * (v.width + 28); Z.cy = v.y - 14 + (e.clientY - r.top) / r.height * (v.height + 28); applyZ(); }; mm.addEventListener('pointerdown', e => { mm.setPointerCapture(e.pointerId); go(e); }); mm.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') go(e); }); }
    updScreen(); markSel(); if ($('screen').querySelector('svg.sch')) { const pz = () => { const sv = $('screen').querySelector('svg.sch'); if (!sv) return true; const bb = sv.getBoundingClientRect(); if (!bb.width) return false; Z.cover = 0; Z.keep = null; if (UI.sel) setTimeout(fpView, 0); const ar = bb.height / bb.width; const v = drawBox(sv), sT = LS() ? 0 : 8.6 / (11.1 * bb.width / 1000), s0 = LS() ? PL.clamp(890 / bb.width, 1.1, 2.6) : PL.clamp(1000 * ar / (v.height + 24), window.Screens && Screens.height && Screens.height() > 60 ? 1.75 : Math.min(2.3, sT), 2.3); mb = mainBox(), need = mb && mb[2] < 920 / s0 ? { x: mb[0], y: mb[1], width: mb[2], height: mb[3] } : null; Z.cy = (LS() || 1000 * ar / s0 < v.height * 0.8) && mb ? mb[1] + mb[3] / 2 : v.y + v.height / 2; { const lo = LS() ? s0 * 0.9 : Math.max(s0 * 0.86, Math.min(s0, sT * 0.94)), k = bestView(sv, s0, lo, need, 24); if (k) { Z.s = k.s; Z.cx = k.cx; Z.cy = k.cy; } } applyZ(); if (UI.run && UI.scnFocus) focusTag(UI.scnFocus); else if (UI.run && !UI.run.done && UI.run.def.unit === UI.unit) focusTag(UI.run.def.look || shiftEq() || UI.run.tags.filter(k => S().tags[k].unit === UI.unit).join(' '), true); zCorner(); return true; }; if (PH()) { if (!pz()) { let n = 0; const rt = () => { if (!pz() && n++ < 20) setTimeout(rt, 100); }; setTimeout(rt, 50); } } else { applyZ(); if (UI.run && UI.scnFocus) focusTag(UI.scnFocus); } }
  }
  $('screen').addEventListener('click', e => {
    const go = e.target.closest('[data-go]'); if (go) { setUnit(go.dataset.go); return; }
    const ov = e.target.closest('.ovc'); if (ov) { setUnit(ov.dataset.u); return; } if (e.target.closest('[data-ov3d]')) { document.querySelector('#vmode [data-v="3d"]')?.click(); return; }
    const h = e.target.closest('[data-k]'); if (h) { let k = h.dataset.k, id = h.dataset.id; if (k === 'eq' && !S().eq[id]) return; select({ k, id }); }
  });
  $('screen').addEventListener('keydown', e => { const h = e.target.closest('svg.sch [data-k],svg.sch [data-go]'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); h.dispatchEvent(new MouseEvent('click', { bubbles: true })); if (h.dataset.k) setTimeout(() => $('fp').querySelector('button,input')?.focus(), 30); return; } const ov = e.target.closest('.ovc'); if (ov && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setUnit(ov.dataset.u); } });
  let ovSparkT = 0;
  function ovSpark(id, hue) { const t = S().tags[id], ys = PL.series(t.h, 600).filter(v => !isNaN(v)); if (ys.length < 2) return ''; let lo = Math.min(...ys), hi = Math.max(...ys); const pad = Math.max((hi - lo) * 0.15, (t.hi - t.lo) * 0.015); lo -= pad; hi += pad; const pts = ys.filter((_, i) => i % 5 === 0).map((v, i, a) => `${(i / (a.length - 1) * 100).toFixed(1)},${(40 - (v - lo) / (hi - lo) * 36).toFixed(1)}`); return `<svg viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,42 ${pts.join(' ')} 100,42" fill="${hue}" opacity=".16"/><polyline points="${pts.join(' ')}" fill="none" stroke="${hue}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`; }
  function fixd(v, d) { const r = v.toFixed(d); return /^-0(\.0*)?$/.test(r) ? r.slice(1) : r; } // never "-0.0"
  function fmtv(id) { const t = S().tags[id]; return t ? `${fixd(t.v, t.dec)} ${t.eu}` : '--'; }
  function updScreen(sc = $('screen'), unit = UI.unit, view = UI.view) { // also draws the small unit screens that are pinned to the bottom
    if (!sc || view === '3d') return;
    if (unit === 'ov') {
      const X = S(); if (window.SiteFlow) SiteFlow.upd(sc);
      sc.querySelectorAll('[data-ov]').forEach(n => n.textContent = fmtv(n.dataset.ov));
      sc.querySelectorAll('[data-ovh]').forEach(n => { const t = X.tags[n.dataset.ovh]; n.textContent = fixd(t.v, t.dec); });
      sc.querySelectorAll('[data-mai]').forEach(n => { const t = X.tags[n.dataset.mai]; n.querySelector('.pt').style.left = PL.clamp((t.v - t.lo) / (t.hi - t.lo) * 100, 0, 100) + '%'; const a = almState(t.id); n.className = 'mai' + (a ? ' a' + a : ''); n.parentNode.className = 'ind' + (a ? ' a' + a : ''); });
      sc.querySelectorAll('[data-oa]').forEach(n => { const [a, b] = unitAlarms(n.dataset.oa); n.textContent = a + b ? `${a + b} alarm${a + b > 1 ? 's' : ''}` : 'Normal'; n.className = 'st' + (a ? ' a1' : b ? ' a2' : ''); });
      sc.querySelectorAll('[data-sum]').forEach(n => { const k = n.dataset.sum, sp = n.querySelector('span'); if (k === 'alm') { const act = Object.values(X.alarms).filter(a => a.active), p1 = act.some(a => a.prio === 1); sp.textContent = act.length; n.className = act.length ? (p1 ? 'a1' : 'a2') : ''; } else if (k === 'trip') { sp.textContent = X.trips.length; n.className = X.trips.length ? 'a1' : ''; } else { const t = X.tags[k]; sp.textContent = fixd(t.v, t.dec); const a = almState(k); n.className = a ? 'a' + a : ''; } });
      const now = performance.now();
      if (now - ovSparkT > 2000 || !sc.querySelector('[data-ovs] svg')) { ovSparkT = now; sc.querySelectorAll('[data-ovs]').forEach(n => { n.innerHTML = n.dataset.ovs === ((PL.MAP && PL.MAP.cargo && PL.MAP.cargo.tag) || 'TT-SHIP') ? cargoBar(n.closest('.ovc').style.getPropertyValue('--h')) : ovSpark(n.dataset.ovs, n.closest('.ovc').style.getPropertyValue('--h')); }); }
      return;
    }
    sc.querySelectorAll('[data-v]').forEach(n => { n.querySelector('.tv').textContent = fmtv(n.dataset.v); const a = almState(n.dataset.v); n.classList.toggle('a1', a === 1); n.classList.toggle('a2', a === 2); });
    sc.querySelectorAll('[data-c]').forEach(n => { const c = S().ctl[n.dataset.c], t = S().tags[c.pv]; n.querySelector('.cm').textContent = c.mode; n.querySelector('.cpv').textContent = `PV ${fixd(t.v, t.dec)} ${t.eu}`; n.querySelector('.csp').textContent = `SP ${c.sp.toFixed(t.dec)}  OP ${c.op.toFixed(0)}%`; const a = almState(c.pv); n.classList.toggle('a1', a === 1); n.classList.toggle('a2', a === 2); });
    sc.querySelectorAll('[data-lvl]').forEach(n => { const v = PL.clamp(PL.get(n.dataset.lvl), 0, 100), h = +n.dataset.h, y = +n.dataset.y; const hh = (h - 4) * v / 100; n.setAttribute('height', hh); n.setAttribute('y', y + h - 2 - hh); });
    sc.querySelectorAll('[data-fig]').forEach(n => { n.innerHTML = PL.MAP.figs[n.dataset.fig](S()); });
    sc.querySelectorAll('[data-pmp]').forEach(n => { const p = S().pmp[n.dataset.pmp]; n.classList.toggle('run', p.run); n.classList.toggle('trip', p.trip); });
    sc.querySelectorAll('[data-xv]').forEach(n => { const v = S().vlv[n.dataset.xv]; n.classList.toggle('run', v.pos > 98); n.style.opacity = v.pos > 2 && v.pos < 98 ? 0.55 : 1; });
    sc.querySelectorAll('[data-cv]').forEach(n => { const v = S().vlv[n.dataset.cv]; n.classList.toggle('run', v.pos > 1); });
    sc.querySelectorAll('[data-flow]').forEach(n => { const id = n.dataset.flow, t = S().tags[id], p = S().pmp[id]; n.classList.toggle('on', p ? p.run : t ? t.v > (t.hi - t.lo) * 0.02 : S().vlv[id] ? S().vlv[id].pos > 2 : false); });
    const bb = sc.querySelector('[data-bubbles]'); if (bb) bb.style.display = S().pmp['B-606'].run ? '' : 'none';
    sc.querySelectorAll('[data-cvp]').forEach(n => { const v = S().vlv[n.dataset.cvp]; n.textContent = `${n.dataset.cvp} ${v.pos.toFixed(0)}%`; });
    const b = sc.querySelector('[data-bms]'); if (b && unit === 'oru') { const on = S().u.oru.heat; b.textContent = on ? 'Heater: FIRING' : 'Heater: TRIPPED'; sc.querySelector('[data-flame]').setAttribute('fill', on ? '#ff8a2a' : 'var(--hmi2)'); } else if (b && PL.MAP && PL.MAP.bms) { const r = PL.MAP.bms(S()); b.textContent = r[0]; sc.querySelector('[data-flame]').setAttribute('fill', r[1] ? '#ff8a2a' : 'var(--hmi2)'); } else if (b && S().u.utl && S().u.utl.heater != null && !S().u.cdu) { const h = S().u.utl, st = h.heater; b.textContent = (st === 'run' ? 'FIRING' : st === 'purge' ? `PURGE ${Math.ceil(h.purge || 0)} s` : 'TRIPPED'); sc.querySelector('[data-flame]').setAttribute('fill', st === 'run' ? '#ff8a2a' : 'var(--hmi2)'); } else if (b) { const st = S().u.cdu.bms; b.textContent = 'BMS: ' + st.toUpperCase() + (st === 'purge' ? ` ${Math.ceil(S().u.cdu.purge)} s` : ''); sc.querySelector('[data-flame]').setAttribute('fill', st === 'fire' ? '#ff8a2a' : st === 'pilot' ? '#ffd28a' : 'var(--hmi2)'); }
    const bo = sc.querySelector('[data-boiler]'); if (bo && S().u.utl && S().u.utl.boiler) bo.textContent = 'Boiler: ' + S().u.utl.boiler.toUpperCase();
  }
  function markSel() { $('screen').querySelectorAll('.sel').forEach(n => n.classList.remove('sel')); if (UI.sel) $('screen').querySelectorAll(`[data-k="${UI.sel.k}"][data-id="${UI.sel.id}"]`).forEach(n => n.classList.add('sel')); }

  // ---------- faceplates ----------
  function lsView() { if (!LS()) return; const sv = $('screen').querySelector('svg.sch'), W = sv && sv.getBoundingClientRect().width; if (!W) return; const q = UI.sel && UI.sel.id && sv.querySelector(`[data-id="${UI.sel.id}"],[data-c="${UI.sel.id}"]`), b = q && (q.closest('g') || q); Z.s = PL.clamp(820 / W, 1.1, 2.6); if (b && b !== sv) try { const r = b.getBoundingClientRect(), v = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal, k = Math.max(vb.width / v.width, vb.height / v.height); Z.cx = vb.x + vb.width / 2 + (r.left + r.width / 2 - v.left - v.width / 2) * k; Z.cy = vb.y + vb.height / 2 + (r.top + r.height / 2 - v.top - v.height / 2) * k; } catch {} applyZ(); } // on its side: the drawing keeps its size when the faceplate takes the right side
  // phone: the faceplate covers the lower part (upright) or takes the right side (sideways), so the drawing moves the loop you opened, and its valve, into the part you can still see, and goes back on Done
  function fpView() {
    const sv = $('screen').querySelector('svg.sch'); if (!sv || !PH()) { Z.cover = 0; Z.keep = null; return; }
    if (!UI.sel) { Z.cover = 0; if (Z.keep) { Object.assign(Z, Z.keep); Z.keep = null; } applyZ(); return; }
    const r = sv.getBoundingClientRect(), sheet = $('fpPanel').offsetHeight; if (!r.width || !sheet) return; if (!Z.keep) Z.keep = { s: Z.s, cx: Z.cx, cy: Z.cy };
    Z.cover = LS() ? 0 : PL.clamp(r.bottom - (innerHeight - sheet), 0, r.height - 60); const see = r.height - Z.cover, vb = sv.viewBox.baseVal, k = Math.max(vb.width / r.width, vb.height / r.height);
    const boxOf = q => { const b = q && (q.closest('g') || q).getBoundingClientRect(); if (!b || !b.width) return null; const x = vb.x + vb.width / 2 + (b.left - r.left - r.width / 2) * k, y = vb.y + vb.height / 2 + (b.top - r.top - r.height / 2) * k; return [x, y, x + b.width * k, y + b.height * k]; };
    const all = [...sv.querySelectorAll(`[data-k="${UI.sel.k}"][data-id="${UI.sel.id}"]`)].map(boxOf).filter(Boolean), area = b => (b[2] - b[0]) * (b[3] - b[1]), a = all.slice().sort((p, q) => area(q) - area(p))[0]; if (!a) { applyZ(); return; } // a controller is drawn twice: its values and its valve
    const both = all.length > 1 && all.reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]);
    const s0 = LS() ? PL.clamp(820 / r.width, 1.1, 2.6) : Math.max(Z.keep.s, 1.7), fits = (b, s) => { const u = 1000 / s / r.width; return b[2] - b[0] + 24 * u <= r.width * u && b[3] - b[1] + 20 * u <= see * u; }; let b = a, s = s0;
    if (both) for (let q = s0; q >= Math.max(1.35, s0 * 0.75); q -= 0.05) if (fits(both, q)) { b = both; s = q; break; }
    Z.s = s; Z.cx = (b[0] + b[2]) / 2; Z.cy = (b[1] + b[3]) / 2 + Z.cover * 500 / s / r.width; applyZ();
  }
  function select(sel) { UI.sel = sel; setTimeout(fpView, 0); renderFP(true); markSel(); const ph = !!sel && PH(); document.body.classList.toggle('fpopen', !!sel && innerWidth <= 1000); if (ph && $('v-control').classList.contains('on')) { const r = $('screen').getBoundingClientRect(), sb = $('scnBar'), off = sb.classList.contains('on') ? sb.offsetHeight : 0; if (r.top > innerHeight * 0.42) scrollBy({ top: r.top - off - 4, behavior: 'smooth' }); } }
  $('fpClose').onclick = () => { if (!Z.keep) setTimeout(lsView, 0); UI.sel = null; document.body.classList.remove('fpopen'); renderFP(true); markSel(); if (Z.keep) fpView(); else if (PH() && Z.s > 1.01) { const sv = $('screen').querySelector('svg.sch'); if (sv) { const r = bestCx(sv, Z.s); if (r.n > 0) { for (let s2 = Z.s; s2 >= 1.35; s2 -= 0.05) { const q = bestCx(sv, s2); if (q.n === 0) { Z.s = s2; Z.cx = q.cx; break; } } } else Z.cx = r.cx; Z.cy = 280; applyZ(); } } };
  // ---------- schematic zoom and pan ----------
  const Z = { s: 1, cx: 500, cy: 280 };
  function schBoxes(sv) { const gs = [...sv.querySelectorAll('g.val, g.hot')]; const bx = gs.map(g => { try { const b = g.getBBox(), t = g.transform && g.transform.baseVal && g.transform.baseVal.consolidate(); return { x: b.x + (t ? t.matrix.e : 0), y: b.y + (t ? t.matrix.f : 0), width: b.width, height: b.height }; } catch (e) { return null; } }); const tx = [...sv.querySelectorAll('text')].filter(t => !t.closest('g.val, g.hot, .nz')).map(t => { try { return t.getBBox(); } catch (e) { return null; } }); return bx.concat(tx).filter(b => b && b.width > 4); }
  // the machine this unit is about: the phone view opens on it
  function mainBox() { const u = PL.U[UI.unit], g = u && u.g; if (!g) return null; if (u.main) return u.main; let b = null; for (const e of g) { const [k, x, y, w, h] = e, r = ['col', 'furn', 'boiler', 'tank', 'basin', 'drum', 'mche', 'lngt', 'derrick', 'slug'].includes(k) ? [x, y, w, h, w * h] : k === 'comp' ? [x - 40, y - 40, 90, 80, 24000] : k === 'gt' ? [x - 130, y - 40, 180, 80, 40000] : k === 'gen' ? [x + 6, y, 130, 90, 9000] : k === 'carrier' ? [x, y, 300, 100, 90000] : null; if (r && (!b || r[4] > b[4])) b = r; } return b; }
  function mainX() { const b = mainBox(); return b ? b[0] + b[2] / 2 : 500; }
  // phone: a small map of the whole drawing with a frame round the part in view
  function miniMap(svg) { const v = drawBox(svg), g = PL.U[UI.unit].g, box = { col: 1, furn: 1, boiler: 1, tank: 1, basin: 1, drum: 1, mche: 1, lngt: 1, derrick: 1, slug: 1 }; return `<svg class="mmap" viewBox="${v.x - 14} ${v.y - 14} ${v.width + 28} ${v.height + 28}" preserveAspectRatio="none" role="img" aria-label="Where you are on the drawing">${g.map(e => e[0] === 'L' ? `<polyline points="${e[1]}"/>` : box[e[0]] ? `<rect class="m" x="${e[1]}" y="${e[2]}" width="${e[3]}" height="${e[4]}" rx="12"/>` : e[0] === 'carrier' ? `<path class="m" d="M${e[1]} ${e[2]}h560l-30 60h-500z"/>` : ['pump', 'comp', 'blower', 'gen', 'gt'].includes(e[0]) ? `<circle class="m" cx="${e[1]}" cy="${e[2]}" r="18"/>` : '').join('')}<rect class="w"/></svg>`; }
  // phone: the crop that shows the machine with whole tags round it. Controllers count most, then readings, then the rest.
  function bestView(sv, s0, s1, need, pull = 40) { // pull: how much the machine itself weighs
    const bb = sv.getBoundingClientRect(), ar = bb.height / bb.width, D = drawBox(sv), B = [...sv.querySelectorAll('g.val, g.hot')].map(g => { try { const b = g.getBBox(), t = g.transform && g.transform.baseVal && g.transform.baseVal.consolidate(), x = b.x + (t ? t.matrix.e : 0), y = b.y + (t ? t.matrix.f : 0), c = !!g.dataset.c, v = !!g.dataset.v; return b.width > 4 && b.width < 320 ? [x, y, x + b.width, y + b.height, c ? 3 : v ? 1.4 : 0.8, c ? 24 : v ? 6 : 4] : null; } catch (e) { return null; } }).filter(Boolean); let best = null;
    for (const t of sv.querySelectorAll('text')) if (!t.closest('g.val, g.hot')) try { const b = t.getBBox(); if (b.width > 8 && b.width < 320) B.push([b.x, b.y, b.x + b.width, b.y + b.height, 0.2, 2]); } catch (e) {}
    const rng = (lo, len, w, st, m = 76) => { if (len + 24 <= w) return [lo + len / 2]; const a = lo - m + w / 2, z = lo + len + m - w / 2, o = []; for (let q = a; q < z; q += st) o.push(q); o.push(z); return o; };
    for (let s = s0; s >= s1 - 0.001; s -= 0.04) { const w = 1000 / s, h = w * ar, ix = w * 0.022, X = rng(D.x, D.width, w, 6), Y = rng(D.y, D.height, h, 7, 140);
      for (const cx of X) { const L = cx - w / 2, R = cx + w / 2, nx = !need || (need.width < w - 2 * ix ? need.x >= L + ix && need.x + need.width <= R - ix : need.x < cx && need.x + need.width > cx);
        for (const cy of Y) { const T = cy - h / 2, U = cy + h / 2; const ny = !need || (need.height < h * 0.9 ? need.y >= T + 2 && need.y + need.height <= U - 2 : Math.min(U, need.y + need.height) - Math.max(T, need.y) >= h * 0.85);
          let q = (need && nx && ny ? pull : 0) - (Math.max(0, D.x - 12 - L, R - D.x - D.width - 12) + Math.max(0, D.y - 12 - T, U - D.y - D.height - 12)) * 0.03 + (s - s0) * 24 - (need ? (Math.abs(cx - need.x - need.width / 2) + Math.abs(cy - need.y - need.height / 2)) * 0.012 : 0); let l = 1e4, r = -1e4, t = 1e4, u = -1e4; for (const b of B) { if (b[2] <= L || b[0] >= R || b[3] <= T || b[1] >= U) continue; if (b[0] >= L + ix && b[2] <= R - ix && b[1] >= T + 2 && b[3] <= U - 2) q += b[4]; else q -= b[5]; if (b[0] < l) l = b[0]; if (b[2] > r) r = b[2]; if (b[1] < t) t = b[1]; if (b[3] > u) u = b[3]; }
          if (r > l) q -= Math.abs((l + r) / 2 - cx) * 0.02 + Math.abs((t + u) / 2 - cy) * 0.09; // and what is in view sits in the middle
          if (!best || q > best.q) best = { s, cx, cy, q }; } } }
    return best;
  }
  function bestCx(sv, s, need) { const w = 1000 / s, boxes = schBoxes(sv); let best = 500, bs = 1e9, bn = 1e9; for (let cx = w / 2; cx <= 1000 - w / 2 + 0.1; cx += 5) { const L = cx - w / 2, Rr = cx + w / 2; if (need && (need.x < L + 4 || need.x + need.width > Rr - 4)) continue; let n = 0; for (const b of boxes) if ((L > 2 && b.x < L + 2 && b.x + b.width > L - 2) || (Rr < 998 && b.x < Rr + 2 && b.x + b.width > Rr - 2)) n += b.width > 60 ? 3 : 1; const sc = n * 100 + Math.abs(cx - (need ? need.x + need.width / 2 : mainX())) * 0.2; if (sc < bs) { bs = sc; best = cx; bn = n; } } return { cx: best, n: bn }; }
  function drawBox(svg) { try { const b = svg.getBBox(); if (b.width) return b; } catch {} return { x: 0, y: 0, width: 1000, height: 560 }; }
  // the whole drawing, trimmed to what is actually drawn so it fills the screen
  function fitBox(svg) { if (svg._fit) return svg._fit; let b; try { b = svg.getBBox(); } catch {} if (!b || !b.width) return '-30 -16 1060 616'; const p = PH() ? 8 : 16, w = Math.max(b.width + 2 * p, 720), h = Math.max(b.height + 2 * p, 400); return svg._fit = [b.x + b.width / 2 - w / 2, b.y + b.height / 2 - h / 2, w, h].map(v => v.toFixed(0)).join(' '); }
  function applyZ() { const svg = $('screen').querySelector('svg.sch'); if (!svg) return; Z.s = PL.clamp(Z.s, 1, 4); const bb = svg.getBoundingClientRect(), ar = bb.width ? bb.height / bb.width : 0.56; const w = 1000 / Z.s, h = Z.s > 1.01 ? w * ar : 560, v = drawBox(svg), mid = (c, lo, len, w, m = 76) => len + 24 <= w ? lo + len / 2 : PL.clamp(c, lo - (PH() ? m : 12) + w / 2, lo + len + (PH() ? m : 12) - w / 2); Z.cx = mid(Z.cx, v.x, v.width, w); { const hc = Z.s > 1.01 && Z.cover && bb.width ? Z.cover * w / bb.width : 0; Z.cy = mid(Z.cy - hc / 2, v.y, v.height, h - hc, 140) + hc / 2; } if (Z.s <= 1.01) svg.setAttribute('viewBox', fitBox(svg)); else svg.setAttribute('viewBox', `${(Z.cx - w / 2).toFixed(1)} ${(Z.cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`); $('screen').classList.toggle('zoomed', Z.s > 1.01); const mw = $('screen').querySelector('.mmap .w'); if (mw) { const v = drawBox(svg), f = Z.s <= 1.01 ? [v.x, v.y, v.width, v.height] : [Z.cx - w / 2, Z.cy - h / 2, w, h], x0 = Math.max(f[0], v.x - 10), y0 = Math.max(f[1], v.y - 10); mw.setAttribute('x', x0); mw.setAttribute('y', y0); mw.setAttribute('width', Math.min(f[0] + f[2], v.x + v.width + 10) - x0); mw.setAttribute('height', Math.min(f[1] + f[3], v.y + v.height + 10) - y0); } }
  $('screen').addEventListener('click', e => { const z = e.target.closest('[data-z]'); if (!z) return; e.stopPropagation(); if (z.dataset.z === 'fit') Z.s = 1; else Z.s *= z.dataset.z === 'in' ? 1.5 : 1 / 1.5; applyZ(); }, true);
  { let t0 = null, moved = 0;
    const svgPt = (x, y) => { const r = $('screen').querySelector('svg.sch').getBoundingClientRect(); return [x - r.left, y - r.top, r.width, r.height]; };
    $('screen').addEventListener('touchstart', e => { if (!$('screen').querySelector('svg.sch')) return; moved = 0; if (e.touches.length === 2) { const [a, b] = e.touches; t0 = { pinch: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: Z.s }; } else if (e.touches.length === 1 && Z.s > 1.01) t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, cx: Z.cx, cy: Z.cy }; else t0 = null; }, { passive: true });
    $('screen').addEventListener('touchmove', e => { if (!t0) return; e.preventDefault(); const [, , W] = svgPt(0, 0); if (t0.pinch && e.touches.length === 2) { const [a, b] = e.touches; Z.s = t0.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / t0.pinch; } else if (t0.x != null) { const k = 1000 / Z.s / W; Z.cx = t0.cx - (e.touches[0].clientX - t0.x) * k; Z.cy = t0.cy - (e.touches[0].clientY - t0.y) * k; moved += 1; } if (!store.get('panHint')) { store.set('panHint', 1); $('screen').querySelector('.panhint')?.remove(); } applyZ(); }, { passive: false });
    $('screen').addEventListener('touchend', e => { if (!e.touches.length) t0 = null; });
    $('screen').addEventListener('wheel', e => { if (!e.ctrlKey || !$('screen').querySelector('svg.sch')) return; e.preventDefault(); Z.s *= e.deltaY < 0 ? 1.15 : 1 / 1.15; applyZ(); }, { passive: false });
  }
  // ---------- phone section bar ----------
  $('cbar').addEventListener('click', e => { const b = e.target.closest('[data-cb]'); if (!b) return; const k = b.dataset.cb; const go = id => { const el = $(id); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 60, behavior: 'smooth' }); };
    document.body.dataset.cpane = k === '3d' ? 'board' : k; updBanner(); if (k === 'crew') renderCrew();
    if (k === 'board' || k === '3d') { const v = k === '3d' ? '3d' : 'sch'; if (UI.view !== v) { UI.view = v; store.set('view', v); renderScreen(); } scrollTo({ top: 0 }); }
    else { scrollTo({ top: 0 }); if (k === 'trend') requestAnimationFrame(() => { try { drawTrend(); } catch (er) { } }); }
    $('cbar').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  function bar(t, extra = '') {
    const pc = v => PL.clamp((v - t.lo) / (t.hi - t.lo) * 100, 0, 100);
    const a = t.alm || {};
    return `<div class="bar"><i style="width:${pc(t.v)}%"></i>${['h', 'l'].map(k => a[k] != null ? `<u style="left:${pc(a[k])}%"></u>` : '').join('')}${['hh', 'll'].map(k => a[k] != null ? `<u class="c" style="left:${pc(a[k])}%"></u>` : '').join('')}${extra}</div>`;
  }
  function atText(c) { if (c.at) { const n = c.at.sw.length; return `Relay test running: ${n} of 7 switches, ${Math.round(S().t - c.at.t0)} s. Keep the plant steady.`; } if (c.atRes?.fail) return 'Last auto-tune found no clean oscillation (the process is too slow or too noisy). Tune by hand.'; return c.atRes ? 'Auto-tune result below. Tyreus-Luyben is gentler than Ziegler-Nichols.' : 'Not tuned automatically yet.'; }
  function stepText(c) { const k = c.stepT; if (!k) return 'none yet'; return `overshoot ${Math.max(0, k.peak - 100).toFixed(0)} %, ${k.settled != null ? 'settled in ' + Math.round(k.settled) + ' s' : 'settling…'}`; }
  function vcurve(v) { const P = [], cur = PL.vchar(v, v.pos); for (const ch of ['lin', 'eq', 'qo']) { let d = ''; for (let x = 0; x <= 100; x += 4) d += (x ? 'L' : 'M') + (10 + x * 1.8) + ' ' + (110 - PL.vchar(Object.assign({}, v, { char: ch, leak: 0 }), x) * 100); P.push(`<path d="${d}" fill="none" stroke="${ch === v.char ? '#5fc4ef' : 'var(--hmiline)'}" stroke-width="${ch === v.char ? 2.5 : 1}"/>`); } return `<svg viewBox="0 0 200 124" class="vcv" aria-label="Valve characteristic"><rect x="10" y="10" width="180" height="100" fill="none" stroke="var(--hmiline)"/>${P.join('')}<circle cx="${10 + v.pos * 1.8}" cy="${110 - cur * 100}" r="4.5" fill="#ff8a3d"/><text x="12" y="121" style="font-size:9px" fill="var(--hmiink)">0 % open</text><text x="188" y="121" text-anchor="end" style="font-size:9px" fill="var(--hmiink)">100 %</text><text x="14" y="21" style="font-size:9px" fill="var(--hmiink)">flow</text></svg>`; }
  function balPanel(u) { const b = S().bal[u]; if (!b) return ''; const sum = o => Object.values(o).reduce((a, [m, e]) => [a[0] + m, a[1] + e], [0, 0]); const [mi, ei] = sum(b.in), [mo, eo] = sum(b.out); const cl = mi > 0 ? (mo + b.acc) / mi * 100 : 100; const row = ([n, [m, e]]) => `<tr><td>${esc(n)}</td><td>${(m / 1000).toFixed(1)}</td><td>${(e / 1000).toFixed(1)}</td></tr>`; return `<div class="balp"><h5>Mass and energy balance · ${esc(PL.U[u].name)}</h5><table><tr><th></th><th>t/h</th><th>MW</th></tr><tr class="bh"><td colspan="3">In</td></tr>${Object.entries(b.in).map(row).join('')}<tr class="bh"><td colspan="3">Out</td></tr>${Object.entries(b.out).map(row).join('')}<tr class="bh"><td>Accumulation</td><td>${(b.acc / 1000).toFixed(1)}</td><td>${(b.accE / 1000).toFixed(1)}</td></tr><tr class="bt"><td>Mass closure</td><td colspan="2">${cl.toFixed(1)} %</td></tr><tr class="bt"><td>Energy in − out</td><td colspan="2">${((ei - eo - b.accE) / 1000).toFixed(1)} MW</td></tr></table><p class="note">Out plus accumulation should equal in. A gap means a leak, a meter error, or a stream you are not seeing.</p></div>`; }
  const slavesOf = id => Object.values(S().ctl).filter(k => k.from === id);
  const eqOf = p => Object.values(S().eq).find(q => (q.id === p || q.p === p || q.p2 === p) && ((PL.U[q.unit] || {}).eqActions || {})[q.id]);
  const actRow = q => { const l = ((PL.U[q.unit] || {}).eqActions || {})[q.id] || []; return l.length ? `<div class="row">${l.map((a, i) => `<button data-act="eqa" data-eq="${q.id}" data-i="${i}" class="pri">${esc(a.label)}</button>`).join('')}</div>` : ''; };
  function renderFP(force) {
    const fp = $('fp');
    const sg = fpSig();
    if (!force && (sg === UI.fpSig || (fp.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') || fp.querySelector('details[open]'))) { updFPLive(); return; }
    UI.fpSig = sg;
    const s = UI.sel; let h = '';
    $('fpPanel').classList.toggle('empty', !s); if (!s) { $('fpTitle').textContent = 'Faceplate'; fp.innerHTML = `<p class="note">${TOUCH ? 'Tap' : 'Click'} any value, controller, pump, valve or vessel on the screen to open its faceplate. In 3D, ${TOUCH ? 'tap' : 'click'} equipment.</p>${UI.unit && UI.unit !== 'ov' ? balPanel(UI.unit) : ''}`; return; }
    if (s.k === 'ctl') {
      const c = S().ctl[s.id], t = S().tags[c.pv], d = t.dec, man = c.mode === 'MAN';
      $('fpTitle').innerHTML = `<span class="fpid">${c.id}</span> <span class="fpds">${esc(c.desc)}</span>`;
      const pc = v => PL.clamp((v - t.lo) / (t.hi - t.lo) * 100, 0, 100);
      h = `<div class="row mrow">${['MAN', 'AUTO', ...(c.cas ? ['CAS'] : [])].map(m => `<button data-act="mode" data-m="${m}" class="${c.mode === m ? 'on' : ''}" aria-pressed="${c.mode === m}">${m}</button>`).join('')}<div class="big"><span data-live="pv">${t.v.toFixed(d)}</span><small>${t.eu}</small></div></div>
      <div class="vbars"><div><b>PV</b><span data-hi="${kfm(t.hi)}" data-lo="${kfm(t.lo)}"><i data-live="vpv" style="height:${pc(t.v)}%;background:#5b9cff"></i>${['h', 'l', 'hh', 'll'].filter(k => t.alm?.[k] != null).map((k, i, A) => `<u class="${k.length > 1 ? 'c' : ''}" data-l="${A.slice(0, i).some(q => Math.abs(pc(t.alm[q]) - pc(t.alm[k])) < (LS() ? 26 : 17)) ? '' : k.toUpperCase()}" style="bottom:${pc(t.alm[k])}%"></u>`).join('')}<em class="spm" data-live="vspm" style="bottom:${pc(c.sp)}%"></em></span><code data-live="pv2">${t.v.toFixed(d)}</code></div><div class="spb"><b>SP</b><span data-hi="${kfm(t.hi)}" data-lo="${kfm(t.lo)}"><i data-live="vsp" class="sph" style="height:${pc(c.sp)}%"></i></span><code>${c.sp.toFixed(d)}</code></div><div><b>OP</b><span data-hi="100" data-lo="0"><i data-live="vop" style="height:${c.op}%;background:#ff8a3d"></i></span><code data-live="op2">${c.op.toFixed(0)}%</code></div><div class="fpt"><b>PV and SP, last 10 min</b><canvas aria-label="Trend of ${c.pv} against its setpoint"></canvas></div></div>
      <div class="row"><span>SP</span>${spHeld(c) ? `<code class="opro" data-live="sp4">${c.sp.toFixed(d)} ${t.eu}</code><span class="opnote">${c.mode === 'CAS' ? `Set by ${c.from || 'the loop above it'} in CAS` : 'Follows the PV in MAN'}</span>` : `<input id="fpSp" inputmode="decimal" value="${c.sp.toFixed(d)}" aria-label="Setpoint"><button data-act="sp">Set</button><button data-act="nud" data-w="sp" data-d="-1" aria-label="Lower setpoint">−</button><button data-act="nud" data-w="sp" data-d="1" aria-label="Raise setpoint">+</button>`}</div>
      <div class="row"><span>OP</span>${man ? `<input id="fpOp" inputmode="decimal" value="${c.op.toFixed(1)}" aria-label="Output">` : `<code class="opro" data-live="op4">${c.op.toFixed(1)} %</code>`}${man ? `<button data-act="op">Set</button><button data-act="nud" data-w="op" data-d="-1" aria-label="Lower output">−</button><button data-act="nud" data-w="op" data-d="1" aria-label="Raise output">+</button>` : `<span class="opnote">${c.mode} sets it${c.out ? ` · ${c.out} at <span data-live="vp">${S().vlv[c.out].pos.toFixed(1)}</span> %` : ''}</span>`}</div>
      ${man ? `<div class="note">Output <span data-live="op">${c.op.toFixed(1)}</span> %${c.out ? ` to ${c.out} (actual <span data-live="vp">${S().vlv[c.out].pos.toFixed(1)}</span> %)` : ''}</div><div class="bar" title="Controller output"><i data-live="opbar" style="width:${c.op}%"></i></div>` : ''}${c.why ? `<div class="note"><span class="warn">Held by the interlock: ${esc(c.why)}</span></div>` : ''}${man ? `<div class="note">In MAN you set the output.${c.track ? '' : ' The setpoint waits here for the switch to AUTO.'}</div>` : ''}${c.from ? `<div class="note">In CAS the setpoint comes from <button class="lnk" data-act="sel" data-k="${S().ctl[c.from] ? 'ctl' : 'tag'}" data-id="${c.from}">${c.from}</button>.</div>` : ''}${slavesOf(c.id).map(k => `<div class="note">Its output sets <button class="lnk" data-act="sel" data-k="ctl" data-id="${k.id}">${k.id}</button> while that one is in CAS (now ${k.mode}).</div>`).join('')}
      <details class="tune"><summary>Tuning and loop health <span class="note">Kp ${c.kp} · Ti ${c.ti} s${c.td ? ' · Td ' + c.td + ' s' : ''}</span></summary>
        <div class="row"><span>Kp</span><input id="fpKp" value="${c.kp}" inputmode="decimal" aria-label="Gain"><span style="width:auto">Ti s</span><input id="fpTi" value="${c.ti}" inputmode="decimal" aria-label="Integral time"><span style="width:auto">Td s</span><input id="fpTd" value="${c.td}" inputmode="decimal" aria-label="Derivative time"></div>
        <div class="row"><button data-act="tune">Apply tuning</button><button data-act="tune0">Restore design tuning</button></div>
        <div class="row"><button data-act="atune" class="${c.at ? 'on' : ''}">${c.at ? 'Cancel auto-tune' : 'Relay auto-tune'}</button></div>
        <div class="note" data-live="atst">${atText(c)}</div>
        ${c.atRes && !c.atRes.fail ? `<table class="atr"><tr><td>Ultimate gain Ku</td><td>${c.atRes.ku}</td></tr><tr><td>Ultimate period Pu</td><td>${c.atRes.pu} s</td></tr></table><div class="row"><button data-act="atap" data-r="tl">Use Tyreus-Luyben PI (Kp ${c.atRes.tl.kp}, Ti ${c.atRes.tl.ti})</button><button data-act="atap" data-r="zn">Use Ziegler-Nichols PI (Kp ${c.atRes.zn.kp}, Ti ${c.atRes.zn.ti})</button><button data-act="atap" data-r="pid">Use ZN PID (Td ${c.atRes.pid.td})</button></div>` : ''}
        <table class="lph"><tr><td>Error, last 10 min (IAE)</td><td data-live="iae">${(c.iae / 60).toFixed(1)} %·min</td></tr><tr><td>Last setpoint step</td><td data-live="stp">${stepText(c)}</td></tr></table>
        <div class="note">${c.dir > 0 ? 'Reverse acting: output rises when PV is below SP.' : 'Direct acting: output rises when PV is above SP.'} Range ${t.lo} to ${t.hi} ${t.eu}. Velocity-form PID, derivative on the measurement (filtered), output limits ${c.olo} to ${c.ohi} %. The relay test swings the output ±5 % around its current value and measures the oscillation it causes.</div></details>
      <div class="row"><button data-act="trend" data-id="${c.pv}" style="flex:1 1 100%">Trend ${c.id} (PV ${c.pv})</button></div>`;
    } else if (s.k === 'tag') {
      const t = S().tags[s.id]; const c = ctlOfPv(s.id); $('fpTitle').innerHTML = `<span class="fpid">${t.id}</span> <span class="fpds">${esc(t.desc)}</span>`;
      const a = t.alm || {};
      h = `<div class="big"><span data-live="pv">${fixd(t.v, t.dec)}</span><small>${t.eu}</small></div>${bar(t)}
      <table>${[['hh', 'High-high'], ['h', 'High'], ['l', 'Low'], ['ll', 'Low-low']].filter(([k]) => a[k] != null).map(([k, n]) => `<tr><td>${n} alarm</td><td>${a[k]} ${t.eu}</td></tr>`).join('') || '<tr><td>No alarm limits</td><td></td></tr>'}<tr><td>Range</td><td>${t.lo} to ${t.hi}</td></tr></table>
      <div class="row"><button data-act="trend" data-id="${t.id}">Add to trend</button>${c ? `<button data-act="sel" data-k="ctl" data-id="${c.id}">Open ${c.id}</button>` : ''}</div>`;
    } else if (s.k === 'pmp') {
      const p = S().pmp[s.id]; $('fpTitle').innerHTML = `<span class="fpid">${p.id}</span> <span class="fpds">${esc(p.desc)}</span>`;
      h = `
      <div class="big" data-live="pst">${p.trip ? '<span class="warn">TRIPPED</span>' : p.run ? 'RUNNING' : 'STOPPED'}</div>
      <div class="note" data-live="pwhy">${p.trip ? 'Trip cause: ' + esc(p.tripWhy) : ''}</div>
      <table><tr><td>Motor current</td><td data-live="amps">${p.amps.toFixed(0)} A</td></tr>${p.partner ? `<tr><td>${p.kind === 'comp' || /^(K|GTG)-/.test(p.id) ? 'Partner machine' : 'Partner pump'}</td><td>${p.partner}</td></tr>` : ''}</table>
      <div class="row"><button data-act="start">Start</button><button data-act="stop">Stop</button><button data-act="reset" ${p.trip ? '' : 'disabled'}>Reset trip</button></div>
      ${p.partner || ['P-404B', 'P-407B', 'GTG-701C', 'P-708'].includes(p.id) ? `<div class="row"><button data-act="auto" aria-pressed="${p.auto}" class="${p.auto ? 'on' : ''}">Auto-start standby: ${p.auto ? 'ON' : 'OFF'}</button></div>` : ''}
      ${eqOf(p.id) ? actRow(eqOf(p.id)) : ''}
      ${p.id === 'SP-1' ? '<p class="note">The ship\'s crew run these pumps on your request over the radio.</p>' : ''}`;
    } else if (s.k === 'vlv') {
      const v = S().vlv[s.id]; $('fpTitle').innerHTML = `<span class="fpid">${v.id}</span> <span class="fpds">${esc(v.desc)}</span>`;
      h = `<div class="big"><span data-live="vpos">${v.pos.toFixed(0)}</span><small>% open</small></div><div class="bar"><i data-live="vbar" style="width:${v.pos}%"></i></div><div class="note">Full stroke takes ${v.stroke} s.${v.cv ? ` Cv ${v.cv}.` : ''}${v.stic ? ` Sticks: needs a ${v.stic} % change before it moves.` : ''}</div>${v.kind === 'cv' || /^[FLPT]V-/.test(v.id) ? `<details class="tune"><summary>Valve trim and characteristic <span class="note">${{ lin: 'linear', eq: 'equal percentage', qo: 'quick opening' }[v.char]}</span></summary>${vcurve(v)}<div class="row">${[['lin', 'Linear'], ['eq', 'Equal %'], ['qo', 'Quick opening']].map(([k, n]) => `<button data-act="vchar" data-c="${k}" class="${v.char === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="note">Flow now <b data-live="vfl">${(PL.vchar(v, v.pos) * 100).toFixed(0)}</b> % of capacity. Equal-percentage trim gives about the same loop gain across the range when the valve takes most of the pressure drop; linear suits a valve that takes only a little of it. Changing trim changes the loop gain: retune after.</div></details>` : ''}
      <div class="row"><button data-act="open">Open</button><button data-act="close">Close</button></div>${handSet(v) ? `<div class="row">${[-10, -5, -1, 1, 5, 10].map(d => `<button data-act="vset" data-d="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>` : ''}<div class="note">Commanded: <b data-live="vcmd">${vcmdText(v)}</b></div>${v.why ? `<div class="note"><span class="warn">Held shut by the interlock: ${esc(v.why)}</span></div>` : ''}`;
    } else if (s.k === 'eq') {
      const q = S().eq[s.id]; $('fpTitle').textContent = 'Equipment';
      const u = PL.U[q.unit]; 
      const jobs = Object.values(S().field).filter(f => f.at === q.id);
      const pumps = [q.p, q.p2].filter(Boolean);
      h = `<div class="id">${esc(q.label)}</div>${q.st && q.st(S()) ? `<div class="big" style="font-size:15px"><span class="${/TRIP|SHUT|STOP|LOCK/.test(q.st(S())) ? 'warn' : ''}">${esc(q.st(S()))}</span></div>` : ''}<div class="note">${u ? u.name : 'Site'}${q.id === 'H-201' && S().u.cdu ? ` · burner management: <b data-live="bms">${S().u.cdu.bms.toUpperCase()}</b>` : ''}${q.id === 'B-501' ? ` · boiler: <b>${S().u.utl.boiler.toUpperCase()}</b>` : ''}</div>
      ${q.tags?.length ? `<table>${q.tags.map(t => `<tr data-act="sel" data-k="tag" data-id="${t}" style="cursor:pointer"><td>${t} ${esc(S().tags[t].desc)}</td><td data-livet="${t}" class="${almState(t) ? 'alm' + (almState(t) === 1 ? '' : ' p2') : ''}">${fmtv(t)}</td></tr>`).join('')}</table>` : ''}
      ${pumps.length || q.sel ? `<div class="row">${pumps.map(p => `<button data-act="sel" data-k="pmp" data-id="${p}">${p}</button>`).join('')}${q.sel ? `<button data-act="sel" data-k="${q.sel.k}" data-id="${q.sel.id}">${q.sel.id}</button>` : ''}</div>` : ''}
      ${actRow(q)}
      ${jobs.length ? `<div class="note" style="margin-top:4px">Field tasks:</div>${jobs.map(f => jobRow(f)).join('')}` : ''}`;
    }
    const wasOpen = UI.fpSigPrev === sg ? [...fp.querySelectorAll("details[open]")].length : 0; UI.fpSigPrev = sg;
    fp.innerHTML = h; fpTrend(); if (wasOpen) fp.querySelectorAll("details.tune").forEach(d => d.open = true);
  }
  function fpSig() {
    const s = UI.sel; if (!s) return '';
    const X = S();
    if (s.k === 'ctl') { const c = X.ctl[s.id]; return [s.id, c.mode, c.sp, c.why, slavesOf(c.id).map(k => k.mode), almState(c.pv)].join(); }
    if (s.k === 'tag') return s.id;
    if (s.k === 'pmp') { const p = X.pmp[s.id]; return [s.id, p.run, p.trip, p.auto].join(); }
    if (s.k === 'vlv') { const v = X.vlv[s.id]; return [s.id, v.cmd, v.why, Math.round(v.pos)].join(); }
    if (s.k === 'eq') return [s.id, X.eq[s.id].st ? X.eq[s.id].st(X) : '', X.u.cdu?.bms, X.u.utl?.boiler, X.jobs.map(j => j.f.id + Math.ceil(j.left)).join(), (X.eq[s.id].tags || []).map(almState).join()].join();
    return '';
  }
  const kfm = v => Math.abs(v) >= 1e4 ? +(v / 1e3).toFixed(1) + 'k' : v; // a narrow scale has room for four digits
  function fpTrend() {
    const cv = $('fp').querySelector('.fpt canvas'), c = UI.sel && UI.sel.k === 'ctl' && S().ctl[UI.sel.id]; if (!cv || !c || !cv.clientWidth) return;
    const t = S().tags[c.pv], W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio), n = 600, pv = PL.series(t.h, n), sp = PL.series(c.sph, n), x = cv.getContext('2d'); if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = '#0a111e'; x.fillRect(0, 0, W, H); const all = [...pv, ...sp].filter(q => !isNaN(q)); if (!all.length) return; let lo = Math.min(...all), hi = Math.max(...all); const m = (t.hi - t.lo) * 0.03; if (hi - lo < m) { const q = (hi + lo) / 2; lo = q - m / 2; hi = q + m / 2; }
    x.strokeStyle = 'rgba(140,160,190,.2)'; x.lineWidth = 1; for (const f of [0.25, 0.5, 0.75]) { x.beginPath(); x.moveTo(W * f, 0); x.lineTo(W * f, H); x.stroke(); }
    const line = (ys, col, dash, lw) => { x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash); x.beginPath(); let on = false; ys.forEach((q, i) => { if (isNaN(q)) { on = false; return; } const px = 2 + (W - 4) * i / (n - 1), py = H - 5 - (H - 10) * (q - lo) / (hi - lo); on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; }); x.stroke(); x.setLineDash([]); };
    line(sp, '#fff', [5, 4], 1.2); line(pv, '#5b9cff', [], 1.8); x.font = '10px IBM Plex Mono, monospace'; x.fillStyle = 'rgba(10,17,30,.75)'; const w1 = x.measureText(hi.toFixed(t.dec)).width; x.fillRect(2, 2, w1 + 5, 12); x.fillRect(2, H - 14, x.measureText(lo.toFixed(t.dec)).width + 5, 12); x.fillStyle = '#9fb0c8'; x.textAlign = 'left'; x.fillText(hi.toFixed(t.dec), 4, 11); x.fillText(lo.toFixed(t.dec), 4, H - 4);
  }
  function updFPLive() { fpTrend();
    const s = UI.sel, fp = $('fp'); if (!s) { const bp = fp.querySelector('.balp'); if (bp && UI.unit && S().bal[UI.unit]) bp.outerHTML = balPanel(UI.unit); return; }
    const set = (k, v) => { const n = fp.querySelector(`[data-live="${k}"]`); if (n) n.textContent = v; };
    if (s.k === 'ctl') { const c = S().ctl[s.id], t = S().tags[c.pv]; set('pv', fixd(t.v, t.dec)); set('op', c.op.toFixed(1)); set('op4', c.op.toFixed(1) + ' %'); set('sp4', c.sp.toFixed(t.dec) + ' ' + t.eu); if (c.out) set('vp', S().vlv[c.out].pos.toFixed(1)); const b = fp.querySelector('[data-live="opbar"]'); if (b) b.style.width = c.op + '%'; const pc = v => PL.clamp((v - t.lo) / (t.hi - t.lo) * 100, 0, 100); const h = (k, v) => { const n = fp.querySelector(`[data-live="${k}"]`); if (n) n.style.height = v + '%'; }; h('vpv', pc(t.v)); h('vsp', pc(c.sp)); h('vop', c.op); { const mk = fp.querySelector('[data-live="vspm"]'); if (mk) mk.style.bottom = pc(c.sp) + '%'; } set('pv2', fixd(t.v, t.dec)); set('op2', c.op.toFixed(0) + '%'); }
    if (s.k === 'tag') { const t = S().tags[s.id]; set('pv', fixd(t.v, t.dec)); }
    if (s.k === 'ctl') { const c = S().ctl[s.id]; set('atst', atText(c)); set('iae', (c.iae / 60).toFixed(1) + ' %·min'); set('stp', stepText(c)); if (c.atRes && !c.atDone && !c.at) { c.atDone = true; renderFP(true); } if (c.at) c.atDone = false; }
    if (s.k === 'pmp') set('amps', S().pmp[s.id].amps.toFixed(0) + ' A');
    if (s.k === 'vlv') { const v = S().vlv[s.id]; set('vfl', (PL.vchar(v, v.pos) * 100).toFixed(0)); }
    fp.querySelectorAll('[data-livet]').forEach(n => { const a = almState(n.dataset.livet); n.textContent = fmtv(n.dataset.livet); n.classList.toggle('alm', !!a); n.classList.toggle('p2', a > 1); });
  }
  const handSet = v => v.kind !== 'xv' && !/^XV/.test(v.id) && !Object.values(S().ctl).some(c => c.out === v.id), vcmdText = v => handSet(v) ? v.cmd.toFixed(0) + ' %' : v.cmd > 50 ? 'OPEN' : 'CLOSED';
  function jobRow(f) {
    const j = PL.jobOf(f.id), d = S().done[f.id];
    return `<div class="job${j ? ' run' : ''}"><span>${esc(f.label)}${d != null && !j ? ' <small class="ok">✓ done ' + PL.clock(d) + '</small>' : ''}</span>${j ? `<span class="jprog"><i style="width:${(1 - j.left / j.tot) * 100}%"></i><b>${PL.clock(Math.ceil(j.left)).slice(3)}</b></span>` : `<button data-act="send" data-f="${f.id}"${d != null ? ' class="again"' : ''}>${d != null ? 'Repeat' : 'Request'}</button>`}</div>`;
  }
  function num(id) { const v = parseFloat($(id)?.value); return isFinite(v) ? v : null; }
  function act(b) {
    const a = b.dataset.act, s = UI.sel;
    if (a === 'sel') return select({ k: b.dataset.k, id: b.dataset.id });
    if (a === 'trend') { addPen(b.dataset.id); return; }
    if (a === 'send') { const r = PL.dispatch(b.dataset.f); if (r) toast(r); renderCrew(); renderFP(true); return; }
    if (!s) return;
    if (s.k === 'ctl') {
      const c = S().ctl[s.id], t = S().tags[c.pv];
      if (a === 'mode') { if (c.lock && b.dataset.m !== 'MAN') { toast(`${c.id} is held by the interlock: ${c.why}`); return; } PL.setMode(c.id, b.dataset.m); if (b.dataset.m !== 'MAN' && c.id === 'FIC-504') c.op = S().vlv['FV-503'].pos; }
      if (a === 'sp') { const v = num('fpSp'); if (v != null && !spHeld(c)) { c.sp = PL.clamp(v, t.lo, t.hi); PL.log('op', `${c.id} setpoint ${c.sp}`); if (c.sp !== v) toast(`${c.id} setpoint limited to ${c.sp} ${t.eu}. Its range is ${t.lo} to ${t.hi}.`); } }
      if (a === 'op') { const v = num('fpOp'); if (v != null) { c.op = PL.clamp(v, 0, 100); PL.log('op', `${c.id} output ${c.op} %`); if (c.op !== v) toast(`${c.id} output limited to ${c.op} %.`); } }
      if (a === 'nud') { const d = +b.dataset.d; if (b.dataset.w === 'sp' && !spHeld(c)) c.sp = PL.clamp(c.sp + d * (t.hi - t.lo) / 100, t.lo, t.hi); if (b.dataset.w === 'op') c.op = PL.clamp(c.op + d, 0, 100); clearTimeout(UI.opT); const w = b.dataset.w, now = S(); UI.opT = setTimeout(() => { if (S() === now) PL.log('op', w === 'op' ? `${c.id} output ${c.op.toFixed(0)} %` : `${c.id} setpoint ${c.sp.toFixed(t.dec)}`); }, 900); }
      if (a === 'tune') { const kp = num('fpKp'), ti = num('fpTi'), td = num('fpTd'); if (kp > 0) c.kp = kp; if (ti > 0) c.ti = ti; if (td != null && td >= 0) c.td = td; c.e1 = null; PL.log('op', `${c.id} tuning Kp ${c.kp} Ti ${c.ti} Td ${c.td}`); toast(`${c.id} tuning: Kp ${c.kp}, Ti ${c.ti} s, Td ${c.td} s`); }
      if (a === 'tune0') { c.kp = c.kp0; c.ti = c.ti0; c.td = c.td0; c.e1 = null; toast(`${c.id} back to design tuning`); }
      if (a === 'atune') { const r = PL.autotune(c.id); if (r) toast(r); }
      if (a === 'atap') { const r = c.atRes[b.dataset.r]; c.kp = r.kp; c.ti = r.ti; c.td = r.td || 0; c.e1 = null; PL.log('op', `${c.id} auto-tune applied: Kp ${c.kp} Ti ${c.ti} Td ${c.td}`); toast(`${c.id}: Kp ${c.kp}, Ti ${c.ti} s${c.td ? ', Td ' + c.td + ' s' : ''}`); }
    }
    if (s.k === 'pmp') {
      const p = S().pmp[s.id];
      if (a === 'start') { const r = PL.startPump(p.id); if (r) toast(r); }
      if (a === 'stop') PL.stopPump(p.id);
      if (a === 'reset') { const r = PL.resetPump(p.id); if (r) toast(r); }
      if (a === 'auto') { p.auto = !p.auto; PL.log('op', `${p.id} auto-start ${p.auto ? 'on' : 'off'}`); }
    }
    if (s.k === 'vlv' && a === 'vchar') { const v = S().vlv[s.id]; v.char = b.dataset.c; PL.log('op', `${v.id} trim changed to ${b.dataset.c}`); }
    if (s.k === 'vlv' && a === 'vset') { const v = S().vlv[s.id]; v.cmd = PL.clamp(Math.round(v.cmd) + +b.dataset.d, 0, 100); clearTimeout(UI.opT); const now = S(); UI.opT = setTimeout(() => { if (S() === now) PL.log('op', `${v.id} set to ${v.cmd} %`); }, 900); }
    if (s.k === 'vlv') { const v = S().vlv[s.id]; if (a === 'open' && v.why) { toast(`${v.id} is held shut: ${v.why}`); return; } if (a === 'open') { v.cmd = 100; PL.log('op', `${v.id} open command`); } if (a === 'close') { v.cmd = 0; PL.log('op', `${v.id} close command`); } }
    if (a === 'eqa') { const q = S().eq[b.dataset.eq || s.id]; const x = PL.U[q.unit].eqActions[q.id][+b.dataset.i], n = S().log.length, r = x.fn(S()); if (S().log.length === n) PL.log('op', x.label); toast(r); }
    renderFP(true); updScreen();
  }
  $('fp').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b); });
  $('fp').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const m = { fpSp: 'sp', fpOp: 'op', fpKp: 'tune', fpTi: 'tune' }[e.target.id]; const b = $('fp').querySelector(`[data-act="${m}"]`); if (b) act(b); } });

  // ---------- crew ----------
  function renderCrew() {
    if (UI.run && UI.run.calls && !UI.allJobs) { // an assignment is played from the board: the outside crew works on its own clock
      const w = UI.run.crew.filter(c => !c.done), act = S().jobs || [];
      $('crew').innerHTML = `<div class="jdone">${w.length && UI.run.evT.length ? w.map(c => `<b>${esc(S().field[c.id]?.label || 'Repair')}</b>: about ${Math.max(1, Math.ceil((c.t - S().t) / 60))} min to go.`).join('<br>') : act.length ? act.map(j => `<b>${esc(j.f.label)}</b>: under way.`).join('<br>') : 'You can finish this assignment from the board. When a repair is needed, the outside crew goes by itself and reports on the radio log below.'}</div><button class="morejobs" data-alljobs="1">Show field tasks anyway</button>`;
      $('crewNote').textContent = 'on their own clock'; UI.jobSig = S().jobs.map(j => j.f.id).join(); return;
    }
    const js = Object.values(S().field).filter(f => UI.unit === 'ov' || f.unit === UI.unit), act = js.filter(f => PL.jobOf(f.id)), rest = js.filter(f => !PL.jobOf(f.id));
    const lim = PH() && !UI.allJobs && document.body.dataset.cpane !== 'crew' && rest.length > 6 ? 5 : 99; const nd = Object.keys(S().done || {}).length;
    $('crew').innerHTML = `<div class="jobs">${act.concat(rest.slice(0, lim)).map(jobRow).join('')}</div>${rest.length > lim ? `<button class="morejobs" data-alljobs="1">Show all ${js.length} field tasks</button>` : ''}<div class="jdone">${nd ? `<b>${nd}</b> field task${nd > 1 ? 's' : ''} done this shift. Results appear in the radio log below.` : 'Field tasks take a few minutes of plant time. Results come back on the radio log below.'}</div>`;
    $('crewNote').textContent = (UI.unit === 'ov' ? 'all units' : PL.U[UI.unit].short) + ` · ${js.filter(f => S().done?.[f.id] != null).length} of ${js.length} done` + (S().jobs.length ? ` · ${S().jobs.length} in progress` : '');
    UI.jobSig = S().jobs.map(j => j.f.id).join();
  }
  $('crew').addEventListener('click', e => { if (e.target.closest('[data-alljobs]')) { UI.allJobs = true; renderCrew(); return; } const b = e.target.closest('[data-act="send"]'); if (b && !b.disabled) act(b); });
  function updCrew() {
    if (S().jobs.map(j => j.f.id).join() !== UI.jobSig) return renderCrew();
    $('crew').querySelectorAll('.job.run').forEach((n, i) => { const j = S().jobs.find(q => n.textContent.startsWith(q.f.label)); if (!j) return; n.querySelector('i').style.width = (1 - j.left / j.tot) * 100 + '%'; n.querySelector('.jprog b').textContent = PL.clock(Math.ceil(j.left)).slice(3); });
  }
  let logN = -1;
  function renderRadio() {
    const L = S().log; if (L.length === logN && L.length < 300) return; logN = L.length;
    $('radio').innerHTML = L.filter(l => l.kind !== 'op').slice(-30).reverse().map(l => `<p class="${l.kind === 'sys' ? 'sys' : ''}"><time>${PL.clock(l.t)}</time>${l.who ? `<b>${esc(l.who)}:</b> ` : ''}${esc(l.text)}</p>`).join('') || '<p class="note">Radio is quiet.</p>';
  }

  // ---------- alarms ----------
  function renderAlarms() {
    const A = Object.values(S().alarms).sort((a, b) => (a.acked - b.acked) || (a.prio - b.prio) || (b.t - a.t));
    $('almCount').textContent = $('trAlmCount').textContent = A.length ? `(${A.length})` : '';
    $('cbAlm').hidden = !A.length; $('cbAlm').textContent = A.length; $('cbAlm').classList.toggle('p2', !A.some(a => a.prio === 1));
    $('alist').innerHTML = $('talist').innerHTML = A.length ? `<table>${A.map(a => `<tr class="${a.acked ? '' : 'un'} ${a.active ? '' : 'clr'}" data-key="${esc(a.key)}"><td class="pr pr${a.prio}">${a.prio}</td><td><time>${PL.clock(a.t)}</time></td><td>${esc(PL.U[a.unit]?.short || 'SITE')}</td><td>${esc(a.desc)}${a.active ? '' : ' (cleared)'}${a.tag ? ` <b data-avt="${a.tag}">${fmtv(a.tag)}</b>` : ''}</td><td>${a.acked ? '' : `<button data-ack="${esc(a.key)}" style="min-height:30px;padding:0 8px">Ack</button>`}</td></tr>`).join('')}</table>` : `<div class="empty">No alarms. A quiet board is a good board.</div><ul class="ustat">${PL.UNITS.map(u => `<li><i style="background:${u.hue}"></i>${esc(u.name)}<span>Normal</span></li>`).join('')}</ul>`;
  }
  $('talist').addEventListener('click', e => { const b = e.target.closest('[data-ack]'); if (b) { PL.ack(b.dataset.ack); renderAlarms(); return; } const r = e.target.closest('[data-key]'); const a = r && S().alarms[r.dataset.key]; if (a?.tag) trAddPen(a.tag); });
  $('trAck').onclick = () => { PL.ackAll(); renderAlarms(); };
  $('alist').addEventListener('click', e => {
    const b = e.target.closest('[data-ack]'); if (b) { PL.ack(b.dataset.ack); renderAlarms(); return; }
    const r = e.target.closest('[data-key]'); if (!r) return; const a = S().alarms[r.dataset.key]; if (!a) return;
    if (a.unit && PL.U[a.unit] && a.unit !== UI.unit) setUnit(a.unit);
    if (a.tag) select({ k: 'tag', id: a.tag }); else if (a.pump) select({ k: 'pmp', id: a.pump });
  });
  PL.on('alarm', () => { almDirty = true; });
  let almDirty = true;

  // ---------- trend ----------
  const TW = [[120, '2 min'], [600, '10 min'], [1800, '30 min'], [3600, '60 min']];
  $('twin').innerHTML = TW.map(([s, l]) => `<button data-w="${s}" aria-pressed="${s === UI.twin}" style="min-height:30px">${l}</button>`).join('');
  $('twin').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; UI.twin = +b.dataset.w; $('twin').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.w === UI.twin)); drawTrend(); });
  function addPen(id) { if (!UI.pens.includes(id)) { if (UI.pens.length >= 8) UI.pens.shift(); UI.pens.push(id); } UI.focusPen = UI.pens.indexOf(id); renderPens(); drawTrend(); toast(`${id} added to the trend`); }
  function renderPens() {
    $('pens').innerHTML = UI.pens.map((id, i) => `<span data-pen="${i}" title="${esc(S().tags[id].desc)}" style="${i === UI.focusPen ? 'font-weight:700;text-decoration:underline' : ''}"><i style="background:${PEN[i]}"></i>${id} <span data-pv="${i}"></span><span class="x" data-rm="${i}" role="button" aria-label="Remove ${id}">✕</span></span>`).join('');
  }
  $('pens').addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) { UI.pens.splice(+r.dataset.rm, 1); UI.focusPen = 0; renderPens(); drawTrend(); return; } const p = e.target.closest('[data-pen]'); if (p) { UI.focusPen = +p.dataset.pen; renderPens(); drawTrend(); } });
  const cv = $('trend');
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); UI.cursor = (e.clientX - r.left) / r.width; drawTrend(); });
  cv.addEventListener('pointerleave', () => { UI.cursor = null; drawTrend(); });
  function timeAxis(x, L, w, T, h, H, n, maxT, nowLab) {
    const steps = [30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200]; const st = steps.find(q => n / q <= maxT) || 7200;
    for (let a = 0; a <= n + 0.01; a += st) { const xx = L + w * (1 - a / n); x.beginPath(); x.moveTo(xx, T); x.lineTo(xx, T + h); x.stroke(); x.textAlign = a === 0 ? 'right' : xx - L < 30 ? 'left' : 'center'; const lab = a === 0 ? nowLab : a % 60 ? `−${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}` : `−${a / 60} min`; x.fillText(lab, xx, H - 6); }
  }
  function cargoBar(col) { const CG = (PL.MAP && PL.MAP.cargo) || null; if (CG) { const tg = id => S().tags[id]?.v ?? 0, v = tg(CG.tag), f = PL.clamp(v / 100, 0, 1), q = tg(CG.flow), left = (100 - v) / 100 * CG.cap, eta = q > 50 ? left / q : null; return `<div class="cargo"><div class="cbar2"><i style="width:${(f * 100).toFixed(1)}%;background:${col}"></i></div><small><span>${Math.round(f * 100)}% of ${CG.cap.toLocaleString('en-GB').replace(/,/g, ' ')} m³</span> <span>${eta != null ? 'full in ' + (eta >= 1 ? eta.toFixed(1) + ' h' : Math.round(eta * 60) + ' min') : 'not loading'}</span></small></div>`; } const tg = id => S().tags[id]?.v ?? 0, v = tg('TT-SHIP'), f = PL.clamp(v / 12000, 0, 1), q = tg('FI-101'), eta = q > 5 ? v / q : null; return `<div class="cargo"><div class="cbar2"><i style="width:${(f * 100).toFixed(1)}%;background:${col}"></i></div><small><span>${Math.round(f * 100)}% of 12 000 m³</span> <span>${eta != null ? 'empty in ' + (eta >= 1 ? eta.toFixed(1) + ' h' : Math.round(eta * 60) + ' min') : 'ship pumps stopped'}</span></small></div>`; }
  function drawTrend() {
    if (!$('v-control').classList.contains('on')) return;
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    const dpr = Math.min(2, devicePixelRatio); if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = getComputedStyle(document.body.parentElement);
    const ink = getComputedStyle($('v-control')).color, bg = getComputedStyle($('screen')).backgroundColor;
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const L = 56, R = 10, T = 10, B = 24, w = W - L - R, h = H - T - B, n = UI.twin;
    x.strokeStyle = 'rgba(128,128,128,.35)'; x.lineWidth = 1; x.font = '11px IBM Plex Mono, monospace'; x.fillStyle = ink;
    for (let i = 0; i <= 4; i++) { const y = T + h * i / 4; x.beginPath(); x.moveTo(L, y); x.lineTo(L + w, y); x.stroke(); }
    timeAxis(x, L, w, T, h, H, n, W < 560 ? 3 : 6, 'now');
    const RG = {}; UI.pens.forEach(id => { const t = S().tags[id]; if (!t) return; const v = PL.series(t.h, n).filter(q => !isNaN(q)); let lo = v.length ? Math.min(...v) : t.lo, hi = v.length ? Math.max(...v) : t.hi; const c = ctlOfPv(id); if (c) { lo = Math.min(lo, c.sp); hi = Math.max(hi, c.sp); } const ms = (t.hi - t.lo) * 0.06; if (hi - lo < ms) { const m = (hi + lo) / 2; lo = m - ms / 2; hi = m + ms / 2; } const pad = (hi - lo) * 0.12; RG[id] = [t.lo >= 0 ? Math.max(0, lo - pad) : lo - pad, hi + pad]; });
    const fid = UI.pens.length > 1 ? null : UI.pens[UI.focusPen], CL = UI.pens.length > 1, CN = Math.max(1, UI.pens.length);
    if (fid) { x.textAlign = 'left'; x.fillStyle = PEN[UI.focusPen]; x.font = '600 11px IBM Plex Mono, monospace'; { const st = `Scale: ${fid} ${S().tags[fid].eu}${UI.pens.length > 1 && W > 600 ? ' · tap a pen to show its scale' : ''}`, tw = x.measureText(st).width, fc = x.fillStyle; x.fillStyle = 'rgba(10,18,36,.8)'; x.fillRect(L + 3, T + 2, tw + 8, 15); x.fillStyle = fc; x.fillText(st, L + 7, T + 13); } x.font = '11px IBM Plex Mono, monospace'; }
    if (fid) { const t = S().tags[fid]; x.textAlign = 'right'; x.fillStyle = PEN[UI.focusPen]; for (let i = 0; i <= 4; i++) x.fillText((RG[fid][1] - (RG[fid][1] - RG[fid][0]) * i / 4).toFixed(RG[fid][1] - RG[fid][0] < 5 ? 2 : RG[fid][1] - RG[fid][0] < 50 ? 1 : 0), L - 6, T + h * i / 4 + 4); const a = t.alm || {}; for (const k of ['hh', 'h', 'l', 'll']) if (a[k] != null && a[k] > RG[fid][0] && a[k] < RG[fid][1]) { const y = T + h * (1 - (a[k] - RG[fid][0]) / (RG[fid][1] - RG[fid][0])); x.strokeStyle = k.length === 2 ? '#e0201b' : '#f2a000'; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(L, y); x.lineTo(L + w, y); x.stroke(); x.setLineDash([]); } }
    const ci = UI.cursor != null ? Math.round(PL.clamp((UI.cursor * W - L) / w, 0, 1) * (n - 1)) : null;
    UI.pens.forEach((id, i) => {
      const t = S().tags[id]; if (!t) return;
      const ys = PL.series(t.h, n), [rl, rh] = RG[id], bT = CL ? T + h * i / CN + 3 : T, bH = CL ? h / CN - 6 : h, sc = v => bT + bH * (1 - PL.clamp((v - rl) / (rh - rl), -0.02, 1.02));
      if (CL) { x.strokeStyle = 'rgba(128,128,128,.4)'; if (i) { x.beginPath(); x.moveTo(L, bT - 3); x.lineTo(L + w, bT - 3); x.stroke(); } const al = t.alm || {}; for (const k of ['hh', 'h', 'l', 'll']) if (al[k] != null && al[k] > rl && al[k] < rh) { x.strokeStyle = k.length > 1 ? 'rgba(224,32,27,.6)' : 'rgba(242,160,0,.5)'; x.setLineDash([2, 5]); x.beginPath(); x.moveTo(L, sc(al[k])); x.lineTo(L + w, sc(al[k])); x.stroke(); x.setLineDash([]); }
        x.font = '600 11px IBM Plex Mono, monospace'; x.textAlign = 'right'; x.fillStyle = PEN[i]; const f3 = v => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2); }; x.fillText(f3(rh), L - 6, bT + 10); if (bH > 30) x.fillText(f3(rl), L - 6, bT + bH - 2); x.fillRect(L - 3, bT, 2, bH); x.textAlign = 'left'; const lb = id + ' ' + t.eu, tw = x.measureText(lb).width; x.fillStyle = 'rgba(10,18,36,.85)'; x.fillRect(L + 4, bT + 1, tw + 8, 15); x.fillStyle = PEN[i]; x.fillText(lb, L + 8, bT + 12); x.font = '11px IBM Plex Mono, monospace'; }
      const draw = (arr, dash) => { x.strokeStyle = PEN[i]; x.lineWidth = i === UI.focusPen ? 2.4 : 1.6; x.setLineDash(dash); x.beginPath(); let m = false; arr.forEach((v, k) => { if (isNaN(v)) { m = false; return; } const px = L + w * k / (n - 1), py = sc(v); m ? x.lineTo(px, py) : x.moveTo(px, py); m = true; }); x.stroke(); x.setLineDash([]); };
      const c = ctlOfPv(id); if (c) draw(PL.series(c.sph, n), [6, 4]);
      draw(ys, []);
      if (CL) { x.font = '600 11px IBM Plex Mono, monospace'; x.textAlign = 'left'; const lb = id + ' ' + t.eu, tw = x.measureText(lb).width; x.fillStyle = 'rgba(10,18,36,.88)'; x.fillRect(L + 4, bT + 1, tw + 8, 15); x.fillStyle = PEN[i]; x.fillText(lb, L + 8, bT + 12); x.font = '11px IBM Plex Mono, monospace'; }
      const lab = $('pens').querySelector(`[data-pv="${i}"]`); if (lab) { const v = ci != null ? ys[ci] : t.v; lab.textContent = isNaN(v) ? '--' : `${v.toFixed(t.dec)} ${t.eu}`; }
    });
    if (ci != null) { const xx = L + w * ci / (n - 1); x.strokeStyle = ink; x.lineWidth = 1; x.beginPath(); x.moveTo(xx, T); x.lineTo(xx, T + h); x.stroke(); x.textAlign = 'left'; x.fillStyle = ink; x.fillText(PL.clock(S().t - n + 1 + ci), Math.min(xx + 4, W - 70), T + 12); }
  }
  new ResizeObserver(drawTrend).observe(cv);

  // ---------- assignments ----------
  let afl = 'all';
  function renderAssign() {
    const best = store.get('best', {}), weak = store.get('weak', {});
    { const played = SCN.filter(x => best[x.id] != null), pts = played.reduce((a, x) => a + best[x.id], 0), pc = pts / (SCN.length * 100), clean = played.filter(x => best[x.id] >= 90).length;
      const ranks = [[0, 1, 'Trainee operator'], [0.15, 2, 'Console operator'], [0.35, 3, 'Panel operator'], [0.6, 4, 'Senior panel operator'], [0.85, 5, 'Shift supervisor']]; const rk = ranks.filter(r => pc >= r[0]).pop(), nx = ranks.find(r => r[0] > pc);
      $('aprog').innerHTML = `<span class="rank" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M24 3 42 10v13c0 11-8 19-18 22C14 42 6 34 6 23V10z" fill="#1b2a44" stroke="#ff8a3d" stroke-width="2.5"/>${[...Array(5)].map((_, i) => `<rect x="${12 + i * 5}" y="${30 - i * 3.5}" width="3.4" height="${6 + i * 3.5}" rx="1" fill="${i < rk[1] ? '#ff8a3d' : '#34476a'}"/>`).join('')}</svg></span><h3>${rk[2]}</h3><div class="bar" role="progressbar" aria-valuenow="${Math.round(pc * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${(pc * 100).toFixed(1)}%"></i></div><p class="rstats"><span><b>${played.length}/${SCN.length}</b> played</span><span><b>${clean}</b> clean shifts</span><span><b>${Math.round(pts)}/${SCN.length * 100}</b> points</span></p><p class="rnext">${nx ? `${Math.ceil(nx[0] * SCN.length * 100 - pts)} points to ${nx[2]}` : 'Top rank reached'}</p>`; }
    const cats = [['all', 'All'], ['board', 'Board scenarios'], ...PL.UNITS.map(u => [u.id, u.name]), ['ov', 'Whole site']];
    $('afilter').innerHTML = `<div class="fpr"><button class="pri" data-free="0">▶ Free play</button><button class="blue" data-free="1">▶ <span class="dl">Free play with random faults</span><span class="pl">Random faults</span></button></div><span class="fsep" aria-hidden="true"></span><div class="fch">` + cats.map(([k, n]) => `<button data-f="${k}" aria-pressed="${afl === k}">${n}</button>`).join('') + '</div>';
    $('acards').innerHTML = SCN.filter(s => afl === 'all' || (afl === 'board' ? s.board : s.unit === afl)).map(s => { const u = PL.U[s.unit]; const b = best[s.id]; return `<article class="acard pc" style="--c:${u ? u.hue : '#ff8a3d'}"><div class="apic"><img src="${pic(s.id, 'asg')}" alt="" loading="lazy" draggable="false"><span>${u ? u.name : 'Whole site'}</span>${b != null ? `<b title="Best score">${b}</b>` : ''}</div><div class="abody"><small class="aun">${u ? u.name : 'Whole site'}</small><div class="meta"><span class="dots" aria-label="Difficulty ${s.level} of 3">${'●'.repeat(s.level)}${'○'.repeat(3 - s.level)}</span><span>${s.board ? '<b class="kbd">Board scenario</b>' : s.guided ? 'Guided' : 'Control room'}</span><span>${Math.round(s.limit / 60)} min</span></div><h3>${esc(s.title)}</h3><p>${esc(s.brief)}</p><div class="row arow"><span class="meta">${b != null ? `<span class="best">Best score ${b}</span>${weak[s.id] ? `<span>Work on: ${weak[s.id].toLowerCase()}</span>` : ''}` : '<span>Not played yet</span>'}</span><button class="pri" data-start="${s.id}">Start</button></div></div></article>`; }).join('');
    document.dispatchEvent(new CustomEvent('arena:assign', { detail: { filter: afl } }));
  }
  $('afilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { afl = b.dataset.f; renderAssign(); return; } const f = e.target.closest('[data-free]'); if (f) freePlay(f.dataset.free === '1'); });
  $('acards').addEventListener('click', e => { const b = e.target.closest('[data-start]'); if (b) startScn(SCN.find(s => s.id === b.dataset.start)); });

  function afterReset(unit) { logN = -1; UI.sel = null; S().speed = 1; updSpeed(); renderTabs(); setUnit(unit); renderFP(true); renderAlarms(); location.hash = 'control'; renderScreen(); }
  function freePlay(random) {
    if (MIR) { Screens.start(null, random); return; }
    document.dispatchEvent(new CustomEvent('arena:end'));
    UI.run = null; UI.scnFocus = null; UI.random = random; PL.reset({}); UI.nextFault = 900 + Math.random() * 900; renderScn(); afterReset('ov');
    toast(random ? 'Free play: faults will strike at random. Nobody will tell you where.' : 'Free play: the site is lined out and steady.');
  }
  function startScn(def, early, sure) { if (MIR) { Screens.start(def); return; } // early: only when a saved shift is brought back; sure: the player has agreed to end the shift that is open
    const h = !early && !sure && window.Resume && Resume.held();
    if (h) { Resume.save(); UI.next = def; modal(`<h2>${esc(h.title)} is still open</h2><p>You are ${Math.max(1, Math.round(h.t / 60))} min into that shift, with ${Math.max(1, Math.round(h.left / 60))} min left. Taking the board on “${esc(def.title)}” ends it without a score.</p><div class="mbtns"><button class="pri" data-m="sw-back">Back to my shift</button><button data-m="sw-go">Open the new one</button></div>`, 'switch'); return; }
    UI.random = false; clearTimeout(UI.opT);
    PL.reset(Object.assign({}, def.opts || {}));
    if (def.id === 'stuck-gauge') S().u.tt.L[1] = 70;
    def.setup?.(S());
    UI.scnFocus = null; UI.allJobs = false;
    PL.log('sys', 'Assignment started: ' + def.title);
    UI.run = Board.start(def, true, early); UI.run.src = def;
    afterReset(def.unit); renderScn();
    S().paused = true; updSpeed(); modal(Board.briefHtml(def), 'brief');
  }
  function tickScn() {
    const r = UI.run; if (!r || r.done) return;
    const was = Board.openCall(r), over = Board.tick(r), i = Board.openCall(r);
    if (i >= 0 && i !== was) { r.fast = S().speed; if (r.fast > 1) { S().speed = 1; updSpeed(); } beep(660, 0.2); }
    if (r.warn) { toast(r.warn); r.warn = ''; }
    if (over) finishScn();
    renderScn();
  }
  function openDecision(i, msg) { const r = UI.run; if (r && r.calls[i]) $('toast').classList.remove('on'), modal(Board.callHtml(r, i, msg), 'call'); }
  function finishScn() {
    const r = UI.run; if (!r || r.done) return; r.done = true;
    const d = r.def, s = S(); s.paused = true; updSpeed(); $('toast').classList.remove('on'); const wait = Board.pending(r);
    if (s.t < 60 || wait) { modal(`<p class="note">${esc(d.title)} · ${PL.clock(s.t)} of plant time</p><div class="score ug">Ungraded</div><p>${wait ? 'This shift is not over: more is still to come. Stay on the board until it has played out, and speed up the clock when it is quiet.' : 'Too short to grade. Run the shift for at least a minute of plant time before you finish, so there is something to score.'}</p><div class="mbtns"><button class="pri" data-m="resume">Continue shift</button><button data-m="retry">Start over</button></div><button class="mlink" data-m="list">All assignments</button>`, 'resume'); return; }
    document.dispatchEvent(new CustomEvent('arena:end'));
    const G = Board.grade(r), score = G.score, pen = G.flat.map(x => [x[0], x[1]]), prevBest = store.get('best', {})[d.id];
    if (!d.custom) { const best = store.get('best', {}); if (best[d.id] == null || score > best[d.id]) { best[d.id] = score; store.set('best', best); } const weak = store.get('weak', {}); const w = G.cats.slice().sort((a, b) => a.v / a.m - b.v / b.m)[0]; weak[d.id] = w.v / w.m < 0.8 ? w.n : ''; store.set('weak', weak); }
    if (!r.sent) try { Profile.shift(d, score, pen, G); } catch (e) { }
    modal(Board.debriefHtml(r, G, d.custom ? null : Board.nextOf(SCN, store.get('best', {}), d.id), replaySvg(d)), 'done');
    document.dispatchEvent(new CustomEvent('arena:result', { detail: { def: d, score, pen, st: r.st.slice(), t: s.t, stats: G.stats, hint: !!r.hint, prevBest, mainFail: G.mainFail, repeat: !!r.sent, cats: G.cats, calls: [G.first, G.nCalls] } })); r.sent = true;
  }
  const replaySvg = d => Board.replayHtml(d, d.unit && PL.U[d.unit] ? PL.U[d.unit].pens : OVPENS); // drawn in board.js
  function shiftEq() { // the machine a shift is about: the one its brief names, or the one with most of its readings
    const d = UI.run.def, sv = $('screen').querySelector('svg.sch'), T = UI.run.tags.filter(k => S().tags[k].unit === UI.unit), drawn = id => { const e = sv && sv.querySelector(`.hot[data-id="${id}"]`); return e && e.getBBox && e.getBBox().width > 20; };
    for (const id of `${d.title} ${d.brief}`.match(/\b[A-Z]{1,3}-\d{3}[A-Z]?\b/g) || []) if (!S().tags[id] && !S().ctl[id] && !S().vlv[id] && drawn(id)) return id;
    let b = null; for (const q of Object.values(S().eq)) { if (q.unit !== UI.unit || !q.tags) continue; const id = q.id, n = T.filter((t, i) => q.tags.includes(t) || (S().ctl[q.sel?.id] || {}).pv === t).length; if (n && (!b || n > b.n) && drawn(id)) b = { n, id }; } return b && b.id;
  }
  function zCorner(sm) { // sideways: the map and zoom buttons take the corner with the fewest readings under them
    const sc = $('screen'), z = sc.querySelector('.zctl'), sv = sc.querySelector('svg.sch'); if (!z || !sv || !LS()) return; delete z.dataset.at; z.classList.toggle('sm', !!sm);
    const S0 = sc.getBoundingClientRect(), b = z.getBoundingClientRect(), T = [...sv.querySelectorAll('[data-id]')].map(e => e.getBoundingClientRect()).filter(q => q.width > 8 && q.width < S0.width * 0.5); let best = null; if (UI.run && !sm) return zCorner(true);
    for (const c of ['bl', 'br', 'tl', 'tr']) { const x = c[1] === 'l' ? S0.left + 8 : S0.right - 8 - b.width, y = c[0] === 'b' ? S0.bottom - 8 - b.height : S0.top + 8, n = T.filter(q => q.right > x && q.left < x + b.width && q.bottom > y && q.top < y + b.height).length; if (!best || n < best.n) best = { c, n }; }
    if (best.n && !sm) return zCorner(true); // no free corner: without the small map it is half as wide
    if (best.c !== 'bl') z.dataset.at = best.c;
  }
  function focusTag(txt, quiet) { // quiet: bring it into view without pointing at it
    const svg = $('screen').querySelector('svg.sch'); if (!svg) return; svg.querySelectorAll('.tgt').forEach(e => e.classList.remove('tgt'));
    for (const id of txt.match(/\b[A-Z]{1,4}-\d{3}[A-Z]?\b/g) || []) {
      const e = svg.querySelector(`[data-id="${id}"],[data-k="${id}"]`) || [...svg.querySelectorAll('text')].find(t => t.textContent.trim() === id);
      if (e && e.getBBox) { const g = e.closest('[data-id],[data-k]') || e; if (!quiet) g.classList.add('tgt'); if (PH()) { const sv = $('screen').querySelector('svg.sch'), b0 = g.getBBox(), tm = g.transform && g.transform.baseVal && g.transform.baseVal.consolidate(), bb = { x: b0.x + (tm ? tm.matrix.e : 0), y: b0.y + (tm ? tm.matrix.f : 0), width: b0.width, height: b0.height }; if (LS()) { const s = PL.clamp(890 / sv.getBoundingClientRect().width, 1.1, 2.6), k = bestView(sv, s, s * 0.9, bb); Z.s = k ? k.s : s; Z.cx = k ? k.cx : bb.x + bb.width / 2; Z.cy = k ? k.cy : bb.y + bb.height / 2; applyZ(); zCorner(); return; } let pick = null; const sT = Math.min(2.3, 8.6 / (11.1 * sv.getBoundingClientRect().width / 1000)); const nb = bb.width < 200 ? { x: Math.max(6, bb.x - 34), y: bb.y, width: bb.width + 68, height: bb.height } : bb; { const top = bb.height > 150 ? { x: nb.x, y: Math.max(bb.y - 26, 0), width: nb.width, height: 170 } : nb; pick = bestView(sv, sT + 0.1, sT * 0.94, top); } if (!pick) pick = { s: sT, cx: bestCx(sv, sT, nb).cx }; Z.s = pick.s; Z.cx = pick.cx; { const q = sv.getBoundingClientRect(), h = 1000 / Z.s * q.height / q.width; Z.cy = pick.cy || Math.min((bb.y + bb.height / 2) * 0.5 + 280 * 0.5, bb.y - 44 + h / 2); } applyZ(); /* the top of the machine stays in the picture */ } else if (Z.s > 1.01) { const bb = g.getBBox(), w = 1000 / Z.s, tx = bb.x + bb.width / 2; Z.cx = Math.max(w / 2, Math.min(tx, tx - w * 0.3)); if (tx + 60 > Z.cx + w / 2) Z.cx = tx + 60 - w / 2; Z.cy = (bb.y + bb.height / 2) * 0.5 + 280 * 0.5; applyZ(); } return; }
    }
  }
  function fitScreen() { // phone: the unit screen takes all the height between the bars and the bottom menu
    if (!PH()) return; const dk = window.Screens && Screens.height ? Screens.height() : 0, e = $('screen'), y = Math.round(e.getBoundingClientRect().top + scrollY); if (!e.offsetParent || y === UI.fitY && innerHeight - dk === UI.fitH) return;
    UI.fitY = y; UI.fitH = innerHeight - dk; document.body.style.setProperty('--sch', (LS() ? Math.max(150, innerHeight - y) : Math.max(dk ? 200 : 270, innerHeight - y - $('cbar').offsetHeight - 6 - dk)) + 'px'); if (e.querySelector('svg.sch')) applyZ();
  }
  { const m = document.createElement('button'); m.id = 'hdrBtn'; m.textContent = '☰'; m.setAttribute('aria-label', 'Show or hide the site menu'); m.onclick = () => { document.body.classList.toggle('hdr'); fitScreen(); }; $('clock').before(m); let shape = `${PH()}${LS()}`; addEventListener('resize', () => { fitScreen(); const k = `${PH()}${LS()}`; if (k === shape) return; shape = k; setTimeout(() => { UI.fitY = -1; fitScreen(); if (document.body.dataset.view === 'control' && UI.view !== '3d') renderScreen(); lsView(); }, 80); }); /* the phone was turned: draw the board for its new shape */ setInterval(fitScreen, 1000); addEventListener('hashchange', () => { document.body.classList.remove('hdr'); setTimeout(fitScreen, 60); }); }
  { let was = 0, tm; addEventListener('dock:size', () => { if (!PH()) return; clearTimeout(tm); tm = setTimeout(() => { const h = Screens.height ? Screens.height() : 0; if (h === was) return; was = h; UI.fitY = -1; fitScreen(); if ($('v-control').classList.contains('on') && UI.view !== '3d') renderScreen(); }, 160); }); } // the pinned strip was opened, hidden or resized
  function renderScn() {
    const b = $('scnBar'), r = UI.run; document.body.classList.toggle('scnrun', !!r);
    { const p = $('almPanel'), side = document.querySelector('#v-control .side'), up = r && innerWidth > 1000; if (up !== (p.parentNode === side)) up ? side.prepend(p) : document.querySelector('#v-control .bot').append(p); } // wide screen: the alarm list stands next to the board during an assignment
    if (!r) { b.classList.toggle('on', UI.random); b.innerHTML = UI.random ? '<h5>Free play with random faults</h5><span class="note">Faults strike every 15 to 30 simulated minutes.</span>' : ''; return; }
    const d = r.def;
    const step = d.steps && r.step < d.steps.length ? d.steps[r.step].t : null;
    b.classList.add('on'); b.classList.toggle('busy', !!Board.statusHtml(r) && !d.steps);
    if (Math.floor(S().t / 30) !== UI.crewT) { UI.crewT = Math.floor(S().t / 30); renderCrew(); }
    const nBad = r.st.filter(x => x === 'bad').length, toGo = d.obj.filter((o, i) => o.k === 'reach' ? r.st[i] !== 'ok' : o.k === 'end' && !o.f(S())).length, stat = Board.statusHtml(r), al = UI.top;
    b.classList.toggle('al', !!al); b.classList.toggle('gd', !!d.steps); b.classList.toggle('ask', !!stat);
    const left = PL.clock(Math.max(0, d.limit - S().t)).replace(/^00:/, '');
    const html = `<div class="sco"><div class="sct"><h5>${esc(d.title)}</h5>${al ? `<button class="sca${al.un ? ' un' : ''}${al.prio === 1 ? '' : ' p2'}" data-sc="alm"><b>${al.n}</b><span>${esc(al.desc)}</span></button>` : ''}<button class="scx" data-sc="tog" aria-expanded="${b.classList.contains('open')}">${nBad ? `${nBad} goal${nBad > 1 ? 's' : ''} lost` : toGo ? `${toGo} goal${toGo > 1 ? 's' : ''} to go` : d.obj.some(o => o.k !== 'keep') ? 'On target' : 'Limits holding'}</button><span class="tm tmp" title="Time left">${left}</span></div><ul>${d.obj.map((o, i) => `<li class="${r.st[i] === 'ok' ? 'ok' : r.st[i] === 'bad' ? 'bad' : o.k === 'keep' || o.k === 'end' && o.f(S()) ? 'hold' : ''}">${esc(o.t)}${o.k === 'end' ? ' (at the end)' : ''}</li>`).join('')}</ul></div>
      <div class="hint${step ? ' stp' : ''}">${step ? `<b>Step ${r.step + 1} of ${d.steps.length}:</b> ${esc(TOUCH ? step.replace(/\bclick/g, 'tap').replace(/\bClick/g, 'Tap') : step)}` : d.steps ? '<b>All steps done.</b>' : r.hint ? `<b>Hint:</b> ${esc(d.hint)}` : `<b>Brief:</b> ${esc(d.brief)}`}</div>
      ${stat ? `<div class="bst">${stat}</div>` : ''}<div class="bwr">${r.done ? '' : Board.watchHtml(r).replace(/(<span data-bw="[^"]+">)[^<]*/g, '$1')}</div>
      <div class="scr"><span class="tm">${left}</span><span class="note">time left</span><div style="display:flex;gap:6px">${!d.steps && d.hint && !r.hint ? '<button data-sc="hint">Hint (−5)</button>' : ''}<button data-sc="end" class="${r.done ? 'pri' : 'ghost'}">${r.done ? 'Show result' : 'Finish now'}</button></div></div>`;
    const tm = left;
    const key = html.split(tm).join('');
    if ((step || null) !== (UI.scnFocus || null)) { const adv = UI.scnFocus != null; UI.scnFocus = step; if (adv && PH()) document.body.classList.remove('fpopen'); if (step) setTimeout(() => focusTag(step), 50); else $('screen').querySelectorAll('.tgt').forEach(e => e.classList.remove('tgt')); }
    if (key !== UI.scnKey) { UI.scnKey = key; b.innerHTML = html; } else b.querySelectorAll('.tm').forEach(t => t.textContent = tm);
    b.querySelectorAll('[data-bw]').forEach(e => { const t = S().tags[e.dataset.bw]; if (t) e.textContent = fixd(t.v, t.dec); });
    fitScreen();
  }
  $('scnBar').addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (!b) return; if (b.dataset.sc === 'call') { openDecision(+b.dataset.i); return; } if (b.dataset.sc === 'tag') { const t = S().tags[b.dataset.id], c = Object.values(S().ctl).find(q => q.pv === t.id); if (t.unit && t.unit !== UI.unit && PL.U[t.unit]) setUnit(t.unit); select(c ? { k: 'ctl', id: c.id } : { k: 'tag', id: t.id }); return; } if (b.dataset.sc === 'alm') { $('abGo').click(); return; } if (b.dataset.sc === 'tog') { $('scnBar').classList.toggle('open'); UI.scnKey = null; renderScn(); return; } if (b.dataset.sc === 'hint') { UI.run.hint = true; renderScn(); } if (b.dataset.sc === 'end') { if (!UI.run.done && !b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to finish'; b.classList.add('arm'); setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = 'Finish now'; b.classList.remove('arm'); } }, 3000); return; } if (UI.run.done) { UI.run.done = false; } finishScn(); } });
  function modal(html, kind) { $('toast').classList.remove('on'); UI.mk = kind || ''; $('modalBody').innerHTML = html; $('modal').classList.add('on'); const mb = $('modalBody'); mb.scrollTop = 0; mb.closest('.mbox, [role=dialog]')?.scrollTo?.(0, 0); if (!mb.hasAttribute('tabindex')) mb.setAttribute('tabindex', '-1'); mb.focus({ preventScroll: true }); }
  $('modal').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b && e.target !== $('modal')) return;
    const m = b?.dataset.m || (UI.mk === 'brief' ? 'bd-go' : UI.mk === 'call' || UI.mk === 'screens' ? 'bd-back' : UI.mk === 'resume' ? 'resume' : undefined), bd = b?.dataset;
    if (m === 'bd-ans') { const r = UI.run, i = +bd.i, k = +bd.k, c = r && r.calls[i]; if (!c) return; const ok = Board.answer(r, i, k); if (ok == null) return; if (ok && r.fast > 1) { S().speed = r.fast; r.fast = 0; updSpeed(); } openDecision(i, ok ? `<b>Right.</b> ${esc(c.c.why)}` : `<b>Not this one.</b> ${esc(c.c.o[k][1])}`); UI.scnKey = null; renderScn(); return; }
    if (m === 'bd-back') { $('modal').classList.remove('on'); return; }
    if (m === 'bd-go' || m === 'resume') { $('modal').classList.remove('on'); if (UI.run) UI.run.done = false; S().paused = false; updSpeed(); renderScn(); return; }
    if (m === 'bd-next') { $('modal').classList.remove('on'); startScn(SCN.find(q => q.id === bd.id), 0, true); return; }
    if (m === 'pick') { const ids = [...$('pkl').querySelectorAll('input:checked:not(:disabled)')].map(i => i.value); $('modal').classList.remove('on'); ids.forEach(id => trAddPen(id, Math.min(UI.pickCi, TR.charts.length - 1))); if (ids.length) { const i = TR.charts.findIndex(c => c.includes(ids[ids.length - 1])); if (i >= 0 && $('v-trends').classList.contains('on')) { UI.trTab = i; renderTrends(); toast(`${ids.length === 1 ? ids[0] + ' is' : ids.length + ' pens are'} on chart ${i + 1}`); } } return; }
    if (m === 'pe-save' || m === 'pe-rm') { penApply(m === 'pe-rm'); $('modal').classList.remove('on'); return; }
    if (m === 'ps-save') { saveLayout(); $('modal').classList.remove('on'); return; }
    if (m === 'cancel' || (!b && ($('pkl') || $('pedit') || $('psave')))) { $('modal').classList.remove('on'); return; }
    $('modal').classList.remove('on');
    if (m && m.startsWith('x-') && window.ArenaX && ArenaX.modal) { ArenaX.modal(m, b); return; }
    if (m === 'sw-back' || UI.mk === 'switch' && !m) { if (m) UI.run ? location.hash = 'control' : Resume.resume(Resume.read()); return; }
    if (m === 'sw-go') { startScn(UI.next, 0, true); return; }
    if (m === 'retry') startScn(UI.run.src, 0, true);
    else if (m === 'list') { UI.run = null; renderScn(); location.hash = 'assignments'; }
    else { UI.run = null; renderScn(); S().paused = false; updSpeed(); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('modal').classList.contains('on') && ($('pkl') || $('pedit') || $('psave'))) { $('modal').classList.remove('on'); return; } if (e.key === 'Escape' && $('modal').classList.contains('on')) { if (UI.mk === 'call' || UI.mk === 'switch' || UI.mk === 'screens') { $('modal').classList.remove('on'); return; } $('modal').classList.remove('on'); if (UI.mk === 'brief' || UI.mk === 'resume') { if (UI.run) UI.run.done = false; } else UI.run = null; renderScn(); S().paused = false; updSpeed(); } });


  // ---------- trends workspace ----------
  const TPAL = ['#5b9cff', '#ff8a3d', '#3ecf6e', '#d27cff', '#ff5c8a', '#2fd0e0', '#e8d14a', '#c9d2de', '#9bdc5a', '#ff6b4a', '#7aa8ff', '#f0a6ff'];
  const TDEF = (PL.MAP && PL.MAP.tdef) || { charts: [['FI-120', 'FI-201', 'TI-201', 'TI-204', 'PI-207'], ['PI-502', 'LI-503', 'FI-505', 'FI-504', 'JI-508'], ['AI-205', 'AI-305', 'AI-408', 'AI-604', 'AI-706'], ['LI-111', 'LI-112', 'LI-113', 'PI-704', 'PDI-708']], stars: ['FI-120', 'TI-201', 'AI-205', 'PI-502', 'LI-503', 'AI-408', 'AI-305', 'AI-604', 'AI-605', 'PI-704', 'AI-706', 'JI-510'] };
  const TR = Object.assign({ win: 1800, frozen: null, cursor: null, meta: {}, preset: 'Whole site' }, store.get('trends', {}));
  if (!TR.charts) { TR.charts = TDEF.charts.map(c => c.slice()); TR.stars = TDEF.stars.slice(); }
  TR.charts = TR.charts.map(c => c.filter(id => S().tags[id]));
  if (!TR.v3) { Object.values(TR.meta).forEach(m => m.auto = true); TR.v3 = 1; }
  const trSave = () => store.set('trends', { charts: TR.charts, stars: TR.stars, meta: TR.meta, win: TR.win, preset: TR.preset, v3: 1 });
  const presets = () => Object.assign({ 'Whole site': TDEF }, Object.fromEntries(PL.UNITS.map(u => [u.name, { charts: [u.pens.slice(0, 3), u.pens.slice(3)], stars: u.kpis }])), store.get('presets', {}));
  function pm(id) { const t = S().tags[id]; return TR.meta[id] ||= { color: TPAL[Object.keys(TR.meta).length % TPAL.length], lo: t.lo, hi: t.hi, auto: true, hide: false }; }
  function trAddPen(id, ci) {
    if (!S().tags[id]) return;
    if (TR.charts.some(c => c.includes(id))) { toast(`${id} is already on a chart`); return; }
    if (!TR.charts.length) TR.charts.push([]);
    const c = TR.charts[ci ?? TR.charts.length - 1];
    if (c.length >= 8) TR.charts.push([id]); else c.push(id);
    pm(id); trSave(); if ($('v-trends').classList.contains('on')) renderTrends(); else toast(`${id} added to the trend workspace`);
  }
  function renderTrends() {
    const P = presets();
    $('trPreset').innerHTML = Object.keys(P).map(k => `<option ${k === TR.preset ? 'selected' : ''}>${esc(k)}</option>`).join('');
    $('trWin').innerHTML = [[300, '5 min'], [900, '15 min'], [1800, '30 min'], [3600, '60 min']].map(([w, l]) => `<button data-w="${w}" aria-pressed="${TR.win === w}">${l}</button>`).join('');
    $('trSpeed').innerHTML = SPEEDS.map(v => `<button data-s="${v}" aria-pressed="${S().speed === v}">${v}×</button>`).join('');
    $('trFreeze').textContent = TR.frozen != null ? 'Back to live' : 'Freeze'; $('trFreeze').setAttribute('aria-pressed', TR.frozen != null);
    const total = TR.charts.reduce((a, c) => a + c.length, 0);
    if (!(UI.trTab < TR.charts.length)) UI.trTab = 0;
    $('trCharts').innerHTML = (TR.charts.length > 1 ? `<div class="trtabs" role="tablist">${TR.charts.map((c, ci) => `<button role="tab" data-tct="${ci}" aria-selected="${ci === UI.trTab}">Chart ${ci + 1}<small>${c.length}</small></button>`).join('')}</div>` : '') + TR.charts.map((c, ci) => `<div class="panel tr-c${ci === UI.trTab ? ' on' : ''}" data-ci="${ci}"><h4><span>Chart ${ci + 1}<small>${c.length} pen${c.length === 1 ? '' : 's'}${ci === 0 ? `<i class="nph"> · ${total} in all</i>` : ''}</small></span><span style="display:flex;gap:6px"><button data-tlane="${ci}" aria-pressed="${laneOn(ci)}" title="One band per pen, each with its own scale">Lanes</button>${c.length ? `<button data-scr="pin" data-p="trend:${c.join(',')}" title="Keep this chart at the bottom of every page"><span>Pin</span></button><button class="ib onlymain" data-scr="win" data-p="chart:${c.join(',')}" title="Second screen" aria-label="Chart ${ci + 1} on a second screen"><svg viewBox="0 0 20 20" class="sic" aria-hidden="true"><path d="M2 3.5h11v8H2zM5.5 14.5h4M7.5 11.5v3M15 7.5h3v8.5H8.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg></button>` : ''}<button data-tdel="${ci}" aria-label="Remove chart ${ci + 1}">Remove</button></span></h4><canvas data-cv="${ci}"></canvas><div class="flegend"><span><b style="background:#4f9dff">O</b>operator</span><span><b style="background:#7fe0a8">F</b>field</span><span><b style="background:#c3cbd8">S</b>auto</span><span><b style="background:#f2a000">A</b>alarm</span><span><b style="background:#e0201b">T</b>trip</span><em>Tap a flag for details</em></div>
      <div class="pchips">${c.map(id => { const t = S().tags[id], m = pm(id); return `<button class="pen${m.hide ? ' off' : ''}" data-pen="${id}" data-ci="${ci}" aria-label="Edit pen ${id}"><i style="background:${m.color}"></i><code><span class="st${TR.stars.includes(id) ? ' on' : ''}" data-star="${id}" role="button" aria-label="${TR.stars.includes(id) ? 'Unpin' : 'Pin'} ${id}">${TR.stars.includes(id) ? '★' : '☆'}</span>${id}</code><b data-tv="${id}">--</b><span>${esc(t.desc)}</span><small data-tmm="${id}">--</small></button>`; }).join('')}<button class="addpen" data-tadd="${ci}">+ Add pens</button></div></div>`).join('') || '<div class="empty">No charts yet. Press New chart to start.</div>';
    updTrends(true); if (window.Screens && Screens.marks) Screens.marks();
  }
  function laneOn(ci) { if (TR.lanes && TR.lanes[ci] != null) return TR.lanes[ci]; const ids = (TR.charts[ci] || []).filter(id => !pm(id).hide && S().tags[id]); return ids.length > 2; } // three pens or more: one band each, so no line hides another
  function trDraw(cv, ids, opt) { // opt: a pinned chart, live, with its own window and height
    const fz = opt ? null : TR.frozen, cur = opt ? opt.cur : TR.cursor, lanes = opt ? opt.lanes : laneOn(+cv.dataset.cv), vis = ids.filter(id => !pm(id).hide), NL = Math.max(1, vis.length);
    if (!opt) { const want = lanes ? Math.max(260, 50 + NL * (PH() ? 64 : 66)) : 0; const was = cv.style.height ? parseInt(cv.style.height) : 0; if (want && was !== want) cv.style.height = want + 'px'; else if (!want && was) cv.style.height = ''; }
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    const dpr = Math.min(2, devicePixelRatio); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = '#0a111e'; x.fillRect(0, 0, W, H);
    const L = 56, Rr = 52, T = 10, B = 40, w = W - L - Rr, h = H - T - B, n = opt ? opt.win : TR.win, end = fz ?? S().hi, tEnd = fz != null ? TR.frozenT : S().t;
    x.strokeStyle = 'rgba(140,160,190,.22)'; x.lineWidth = 1; x.font = '11px IBM Plex Mono, monospace';
    for (let i = 0; i <= 4; i++) { const y = T + h * i / 4; x.beginPath(); x.moveTo(L, y); x.lineTo(L + w, y); x.stroke(); }
    x.fillStyle = '#9fb0c8';
    timeAxis(x, L, w, T, h, H, n, W < 560 ? 3 : 6, fz != null ? 'freeze' : 'now');
    const ci = cur != null ? Math.round(PL.clamp((cur * W - L) / w, 0, 1) * (n - 1)) : null;
    let axis = 0, axis2 = false; const used = [];
    for (const id of ids) {
      const t = S().tags[id], m = pm(id);
      const ys = PL.series(t.h, n, end);
      const vals = ys.filter(v => !isNaN(v));
      m._s = vals.length ? [Math.min(...vals), Math.max(...vals)] : null; m._c = ci != null ? ys[ci] : fz != null ? vals[vals.length - 1] : t.v;
      if (m.hide) continue;
      let lo = m.lo, hi = m.hi;
      if (m.auto && m._s) { lo = m._s[0]; hi = m._s[1]; const ms = (t.hi - t.lo) * (lanes ? 0.015 : 0.06); if (hi - lo < ms) { const c = (hi + lo) / 2; lo = c - ms / 2; hi = c + ms / 2; } const pad = (hi - lo) * 0.12; lo -= pad; hi += pad; }
      if (lanes && m.auto && t.alm) { const sp = hi - lo; for (const k of ['h', 'l']) { const v = t.alm[k]; if (v != null && v > lo - sp * 1.6 && v < hi + sp * 1.6) { lo = Math.min(lo, v - sp * 0.08); hi = Math.max(hi, v + sp * 0.08); } } }
      const li = vis.indexOf(id), bT = lanes ? T + h * li / NL + 4 : T, bH = lanes ? h / NL - 8 : h;
      const dT = lanes ? bT + 16 : bT, dH = lanes ? bH - 16 : bH; const sc = v => dT + dH * (1 - PL.clamp((v - lo) / (hi - lo || 1), -0.02, 1.02));
      if (lanes) { x.strokeStyle = 'rgba(140,160,190,.35)'; if (li > 0) { x.beginPath(); x.moveTo(L, bT - 4); x.lineTo(L + w, bT - 4); x.stroke(); } x.font = '600 11.5px IBM Plex Mono, monospace'; x.textAlign = 'right'; x.fillStyle = m.color; const f3 = v => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2); }; x.fillText(f3(hi), L - 6, bT + 11); if (bH > 24) x.fillText(f3(lo), L - 6, bT + bH - 2); x.fillRect(L - 3, bT, 2, bH); x.textAlign = 'left'; const lb = id + ' ' + (t.eu || ''); const tw = x.measureText(lb).width; x.fillStyle = 'rgba(10,18,36,.8)'; x.fillRect(L + 4, bT, tw + 8, 14); x.fillStyle = m.color; x.fillText(lb, L + 8, bT + 11); x.font = '11px IBM Plex Mono, monospace'; axis = 2; }
      if (axis < 2) { const right = axis === 1; x.textAlign = right ? 'left' : 'right'; x.fillStyle = m.color; for (let i = 0; i <= 4; i++) { const v = hi - (hi - lo) * i / 4; x.fillText(v.toFixed(hi - lo < 5 ? 2 : hi - lo < 50 ? 1 : 0), right ? L + w + 6 : L - 6, T + h * i / 4 + 4); } x.fillRect(right ? L + w + 2 : L - 3, T, 2, h); (TR._ax = TR._ax || [])[axis] = [id, m.color]; axis++; }
      const a = (axis2 && !lanes) ? {} : (t.alm || {}); axis2 = true;
      if (lanes) { const sy = v => dT + dH * (1 - PL.clamp((v - lo) / (hi - lo || 1), 0, 1)); if (a.h != null && a.h < hi) { x.fillStyle = 'rgba(242,160,0,.10)'; x.fillRect(L, dT, w, sy(a.h) - dT); } if (a.l != null && a.l > lo) { x.fillStyle = 'rgba(242,160,0,.10)'; x.fillRect(L, sy(a.l), w, bT + bH - sy(a.l)); } }
      for (const k of ['hh', 'h', 'l', 'll']) if (a[k] != null && a[k] > lo && a[k] < hi) { x.strokeStyle = k.length > 1 ? 'rgba(224,32,27,.55)' : 'rgba(242,160,0,.45)'; x.setLineDash([2, 5]); x.beginPath(); x.moveTo(L, sc(a[k])); x.lineTo(L + w, sc(a[k])); x.stroke(); x.setLineDash([]); }
      const line = (arr, dash, lw) => { x.strokeStyle = m.color; x.lineWidth = lw; x.setLineDash(dash); x.beginPath(); let on = false; arr.forEach((v, k) => { if (isNaN(v)) { on = false; return; } const px = L + w * k / (n - 1), py = sc(v); on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; }); x.stroke(); x.setLineDash([]); };
      const c = ctlOfPv(id);
      if (c) line(PL.series(c.sph, n, end), [6, 5], 1.2);
      line(ys, [], 2);
      if (lanes) { x.font = '600 11.5px IBM Plex Mono, monospace'; x.textAlign = 'left'; const lb = id + ' ' + (t.eu || ''), tw = x.measureText(lb).width; x.fillStyle = 'rgba(10,18,36,.88)'; x.fillRect(L + 4, bT, tw + 8, 15); x.fillStyle = m.color; x.fillText(lb, L + 8, bT + 11.5); x.font = '11px IBM Plex Mono, monospace'; }
      { let lv = NaN; for (let k = ys.length - 1; k >= 0 && isNaN(lv); k--) lv = ys[k]; if (!isNaN(lv)) { const py = PL.clamp(sc(lv), bT + 6, bT + bH - 2), txt = (fz == null && ci == null ? t.v : lv).toFixed(t.dec); x.font = '600 10px IBM Plex Mono, monospace'; used.push({ py, txt, c: m.color }); x.font = '11px IBM Plex Mono, monospace'; } }
    }
    // the last value of each pen, moved apart where they would cover each other
    used.sort((p, q) => p.py - q.py); for (let i = 1; i < used.length; i++) used[i].py = Math.max(used[i].py, used[i - 1].py + 14); for (let i = used.length - 1, lim = T + h - 2; i >= 0; i--, lim -= 14) used[i].py = Math.min(used[i].py, lim);
    x.font = '600 10px IBM Plex Mono, monospace'; x.textAlign = 'left'; for (const u of used) { const tw = x.measureText(u.txt).width, tx = lanes ? L + w + 3 : L + w - tw - 9; x.fillStyle = u.c; x.fillRect(tx, u.py - 7, tw + 6, 13); x.fillStyle = '#0a111e'; x.fillText(u.txt, tx + 3, u.py + 3); } x.font = '11px IBM Plex Mono, monospace';
    trFlags(x, L, w, T, h, n, tEnd, cv);
    if (ci != null) { const xx = L + w * ci / (n - 1); x.strokeStyle = '#dbe4f2'; x.beginPath(); x.moveTo(xx, T); x.lineTo(xx, T + h); x.stroke(); x.fillStyle = '#dbe4f2'; x.textAlign = 'left'; x.fillText(PL.clock(Math.max(0, tEnd - n + 1 + ci)), Math.min(xx + 4, W - 70), T + 12); }
    if (TR._ax) { x.font = '600 10.5px IBM Plex Mono, monospace'; const [la, ra] = TR._ax; const lab = (txt, col, al, px) => { x.textAlign = al; const tw = x.measureText(txt).width; x.fillStyle = 'rgba(10,18,36,.78)'; x.fillRect(al === 'left' ? px - 3 : px - tw - 3, T + 3, tw + 6, 14); x.fillStyle = col; x.fillText(txt, px, T + 14); }; if (la) lab('◂ ' + la[0] + ' scale', la[1], 'left', L + 6); if (ra) lab(ra[0] + ' scale ▸', ra[1], 'right', L + w - 6); TR._ax = null; x.font = '11px IBM Plex Mono, monospace'; }
    if (fz != null) { x.fillStyle = '#ff8a3d'; x.textAlign = 'right'; x.fillText('FROZEN', W - 14, T + 30); }
  }
  function trFlags(x, L, w, T, h, n, tEnd, cv) {
    const ev = []; for (const tr of S().trips) ev.push({ t: tr.t, c: '#e0201b', k: 'T', txt: 'Trip: ' + tr.desc }); for (const a of Object.values(S().alarms)) ev.push({ t: a.t, c: '#f2a000', k: 'A', txt: 'Alarm: ' + a.desc }); for (const g of S().log) if (g.kind === 'op' || g.kind === 'radio' || g.kind === 'sys') ev.push({ t: g.t, c: g.kind === 'op' ? '#4f9dff' : g.kind === 'sys' ? '#c3cbd8' : '#7fe0a8', k: g.kind === 'op' ? 'O' : g.kind === 'sys' ? 'S' : 'F', txt: g.text });
    cv._flags = []; x.font = '800 9.5px Inter, system-ui, sans-serif'; x.textAlign = 'center';
    ev.sort((a, b) => a.t - b.t); { const PR = { T: 5, A: 4, S: 3, F: 2, O: 1 }, g = []; for (const e of ev) { const p = g.find(q => Math.abs(q.t - e.t) <= n / 60); if (p) { p.ks[e.k] = (p.ks[e.k] || 0) + 1; p.txt += '  ·  ' + e.txt; if (PR[e.k] > PR[p.k]) { p.k = e.k; p.c = e.c; } } else g.push(Object.assign({}, e, { ks: { [e.k]: 1 } })); } for (const q of g) { const lab = Object.entries(q.ks).sort((a, b) => PR[b[0]] - PR[a[0]]).map(([k, c]) => c > 1 ? k + '×' + c : k).join(''); const tot = Object.values(q.ks).reduce((x, y) => x + y, 0), nk = Object.keys(q.ks).length; q.lab = nk > 1 ? q.k + '+' + (tot - 1) : lab; q.cnt = q.lab.length > 1 ? q.lab.length : 0; } ev.length = 0; ev.push(...g); } const placed = []; for (const e of ev) { const k = n - 1 - (tEnd - e.t); if (k < 0 || k > n - 1) continue; const px = L + w * k / (n - 1); let fx = px; while (placed.some(q => Math.abs(q - fx) < 15 + (e.cnt ? e.lab.length * 4 : 0))) fx -= 15; placed.push(fx); const T0 = T + 18; x.strokeStyle = e.c; x.globalAlpha = 0.45; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(px, T); x.lineTo(px, T + h); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.fillStyle = e.c; x.beginPath(); const hw = e.cnt ? 3 + e.lab.length * 3.4 : 6; x.moveTo(fx - hw, T0 + h); x.lineTo(fx + hw, T0 + h); x.lineTo(fx + hw, T0 + h - 10); x.lineTo(fx, T0 + h - 15); x.lineTo(fx - hw, T0 + h - 10); x.closePath(); x.fill(); x.fillStyle = '#0a111e'; x.fillText(e.lab, fx, T0 + h - 2.5); cv._flags.push([fx, e.txt, e.t]); }
    x.textAlign = 'left'; x.font = '11px IBM Plex Mono, monospace';
  }
  let trTripN = -1, trKvT = 0;
  $('trCharts').addEventListener('click', e => { const cv = e.target.closest('canvas'); if (!cv || !cv._flags || !cv._flags.length) return; const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; if (py < r.height - 48 || py > r.height - 18) return; let best = null; for (const f of cv._flags) if (Math.abs(f[0] - px) < 24 && (!best || Math.abs(f[0] - px) < Math.abs(best[0] - px))) best = f; if (best) toast(PL.clock(best[2]) + '  ' + best[1]); });
  function spark(id) { const t = S().tags[id], ys = PL.series(t.h, TR.win || 1800).filter(v => !isNaN(v)); if (ys.length < 2) return '<svg></svg>'; let lo = Math.min(...ys), hi = Math.max(...ys); const mr = (t.hi - t.lo) * 0.03; if (hi - lo < mr) { const c = (hi + lo) / 2; lo = c - mr / 2; hi = c + mr / 2; } const r = hi - lo || 1; return `<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${pm(id).color}" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${ys.map((v, i) => `${(i / (ys.length - 1) * 100).toFixed(1)},${(22 - (v - lo) / r * 20).toFixed(1)}`).join(' ')}"/></svg>`; }
  function updTrends(force) {
    $('trClock').textContent = PL.clock(S().t);
    $('trCharts').querySelectorAll('[data-cv]').forEach(cv => trDraw(cv, TR.charts[+cv.dataset.cv] || []));
    $('trCharts').querySelectorAll('[data-tv]').forEach(n => { const id = n.dataset.tv, m = pm(id), t = S().tags[id], a = almState(id); n.textContent = m._c == null || isNaN(m._c) ? '--' : `${m._c.toFixed(t.dec)} ${t.eu}`; n.parentNode.classList.toggle('a1', a === 1); n.parentNode.classList.toggle('a2', a === 2); });
    $('trCharts').querySelectorAll('[data-tmm]').forEach(n => { const m = pm(n.dataset.tmm), d = S().tags[n.dataset.tmm].dec; n.textContent = m._s ? `${m._s[0].toFixed(d)} – ${m._s[1].toFixed(d)}` : '--'; });
    const now = performance.now();
    if (force || now - trKvT > 1000) {
      trKvT = now;
      $('trKV').innerHTML = TR.stars.filter(id => S().tags[id]).map(id => { const t = S().tags[id], a = almState(id); return `<button class="${a ? 'a' + a : ''}" data-kv="${id}" title="Open ${id} in the control room"><small>${id} · ${esc(PL.U[t.unit]?.short || 'SITE')}</small><b>${fixd(t.v, t.dec)} <small>${t.eu}</small></b><small>${esc(t.desc)}</small>${spark(id)}</button>`; }).join('') || '<p class="note">Star any pen to pin it here.</p>';
      const X = S(), act = Object.values(X.alarms).filter(a => a.active).length, un = Object.values(X.alarms).filter(a => !a.acked).length;
      $('trSum').innerHTML = `<div><b style="color:${X.trips.length ? 'var(--p1)' : 'inherit'}">${X.trips.length}</b>trips this shift</div><div><b>${act}</b>active alarms</div><div><b style="color:${un ? 'var(--p2)' : 'inherit'}">${un}</b>not acked</div>`;
      if (force || X.trips.length !== trTripN || now % 5000 < 1000) { trTripN = X.trips.length; $('trTrips').innerHTML = X.trips.length ? `<table>${X.trips.slice().reverse().map(tp => { const live = X.alarms[tp.key]?.active; return `<tr><td><time style="font-family:var(--mono)">${PL.clock(tp.t)}</time></td><td>${esc(PL.U[tp.unit]?.short || '')}</td><td>${esc(tp.desc)} <span class="${live ? 'act' : 'note'}">${live ? 'still tripped' : 'reset'}</span></td></tr>`; }).join('')}</table>` : '<div class="empty">No trips this shift.</div>'; }
    }
  }
  $('trCharts').addEventListener('pointermove', e => { const cv = e.target.closest('canvas'); if (!cv) return; const r = cv.getBoundingClientRect(); TR.cursor = (e.clientX - r.left) / r.width; updTrends(); });
  $('trCharts').addEventListener('pointerleave', () => { TR.cursor = null; updTrends(); });
  $('trCharts').addEventListener('click', e => {
    const tb = e.target.closest('[data-tct]'); if (tb) { UI.trTab = +tb.dataset.tct; renderTrends(); return; }
    const sr = e.target.closest('[data-star]'); if (sr) { e.stopPropagation(); const id = sr.dataset.star, i = TR.stars.indexOf(id); if (i >= 0) TR.stars.splice(i, 1); else TR.stars.push(id); trSave(); renderTrends(); return; }
    const d = e.target.closest('button'); if (!d) return; const ds = d.dataset;
    if (ds.tadd != null) return openPicker(+ds.tadd);
    if (ds.pen) return openPen(ds.pen, +ds.ci);
    if (ds.tlane != null) { const i = +ds.tlane; TR.lanes = TR.lanes || {}; TR.lanes[i] = !laneOn(i); trSave(); renderTrends(); return; }
    if (ds.tdel != null) { TR.charts.splice(+ds.tdel, 1); trSave(); renderTrends(); }
  });
  function openPen(id, ci) {
    const t = S().tags[id], m = pm(id), st = TR.stars.includes(id);
    modal(`<div class="pick" id="pedit" data-pe="${id}"><h3><code>${id}</code> ${esc(t.desc)}</h3><p class="note">${esc(PL.U[t.unit]?.name || 'Site')} · range ${t.lo} to ${t.hi} ${t.eu}${t.alm ? ' · alarms ' + Object.entries(t.alm).map(([k, v]) => k.toUpperCase() + ' ' + v).join(', ') : ''}</p>
      <div class="row"><label style="border:0;padding:0">Colour <input type="color" id="peC" value="${m.color}" style="width:56px;height:40px;border:0;background:none"></label></div>
      <div class="two"><label style="border:0;padding:0;flex-direction:column;align-items:stretch">Scale low<input class="sc" id="peLo" type="text" inputmode="decimal" value="${m.lo}" oninput="document.getElementById('peAuto').checked=false"></label><label style="border:0;padding:0;flex-direction:column;align-items:stretch">Scale high<input class="sc" id="peHi" type="text" inputmode="decimal" value="${m.hi}" oninput="document.getElementById('peAuto').checked=false"></label></div>
      <label><input type="checkbox" id="peAuto" ${m.auto ? 'checked' : ''}> Auto scale to the data in view</label>
      <label><input type="checkbox" id="peHide" ${m.hide ? 'checked' : ''}> Hide this pen on the chart</label>
      <label><input type="checkbox" id="peStar" ${st ? 'checked' : ''}> Pin to key values</label>
      <label style="border:0">Chart <select id="peCh" style="min-height:40px;border-radius:8px;padding:0 8px">${TR.charts.map((_, j) => `<option value="${j}" ${j === ci ? 'selected' : ''}>Chart ${j + 1}</option>`).join('')}</select></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pri" data-m="pe-save">Apply</button><button data-m="cancel">Cancel</button><button data-m="pe-rm" style="margin-left:auto;color:var(--p1)">Remove pen</button></div></div>`);
  }
  function penApply(rm) {
    const id = $('pedit').dataset.pe;
    if (rm) { TR.charts = TR.charts.map(c => c.filter(x => x !== id)); TR.stars = TR.stars.filter(x => x !== id); }
    else {
      const m = pm(id), lo = parseFloat($('peLo').value), hi = parseFloat($('peHi').value);
      m.color = $('peC').value; if (isFinite(lo) && isFinite(hi) && hi > lo) { m.lo = lo; m.hi = hi; }
      m.auto = $('peAuto').checked; m.hide = $('peHide').checked;
      const i = TR.stars.indexOf(id); if ($('peStar').checked && i < 0) TR.stars.push(id); if (!$('peStar').checked && i >= 0) TR.stars.splice(i, 1);
      const to = +$('peCh').value, from = TR.charts.findIndex(c => c.includes(id)); if (to !== from) { TR.charts[from].splice(TR.charts[from].indexOf(id), 1); TR.charts[to].push(id); }
    }
    trSave(); renderTrends();
  }
  $('trKV').addEventListener('click', e => { const b = e.target.closest('[data-kv]'); if (!b) return; const t = S().tags[b.dataset.kv]; if (PL.U[t.unit]) { UI.view = 'sch'; setUnit(t.unit); location.hash = 'control'; setTimeout(() => select({ k: 'tag', id: t.id }), 0); } });
  $('trWin').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) { if (PH() && b.getAttribute('aria-pressed') === 'true') { const ws = [300, 900, 1800, 3600]; TR.win = ws[(ws.indexOf(TR.win) + 1) % 4]; trSave(); renderTrends(); return; } TR.win = +b.dataset.w; trSave(); renderTrends(); } });
  $('trSpeed').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { S().speed = +b.dataset.s; updSpeed(); renderTrends(); } });
  $('trFreeze').onclick = () => { if (TR.frozen != null) TR.frozen = null; else { TR.frozen = S().hi; TR.frozenT = S().t; } renderTrends(); };
  $('trAddChart').onclick = () => { TR.charts.push([]); trSave(); renderTrends(); openPicker(TR.charts.length - 1); };
  $('trAdd').onclick = () => { if (PH()) return openPicker(Math.min(UI.trTab || 0, Math.max(0, TR.charts.length - 1))); const i = [...$('trCharts').querySelectorAll('.tr-c')].findIndex(c => c.getBoundingClientRect().bottom > 260); openPicker(Math.max(0, i)); }; // the chart that is in view
  $('trPreset').onchange = e => { const p = presets()[e.target.value]; if (!p) return; TR.preset = e.target.value; TR.charts = p.charts.map(c => c.filter(id => S().tags[id])); TR.stars = p.stars.slice(); trSave(); renderTrends(); };
  $('trSave').onclick = () => { modal(`<div class="pick" id="psave"><h3>Save this layout</h3><p class="note">Saves the charts, pens and pinned key values so you can pick them again from the layout list.</p><input type="text" id="psName" placeholder="Layout name, for example Night shift" value="My layout ${Object.keys(store.get('presets', {})).length + 1}"><div style="display:flex;gap:8px"><button class="pri" data-m="ps-save">Save layout</button><button data-m="cancel">Cancel</button></div></div>`); setTimeout(() => $('psName').select(), 0); };
  function saveLayout() { const nm = $('psName').value.trim() || `My layout ${Object.keys(store.get('presets', {})).length + 1}`; const ps = store.get('presets', {}); ps[nm] = { charts: TR.charts.map(c => c.slice()), stars: TR.stars.slice() }; store.set('presets', ps); TR.preset = nm; trSave(); renderTrends(); toast(`Saved layout "${nm}"`); }
  function openPicker(ci) {
    if (!TR.charts.length) TR.charts.push([]);
    const on = new Set(TR.charts.flat());
    modal(`<div class="pick"><h3>Add pens to chart ${ci + 1}</h3><p class="note">Tick as many as you like. A chart holds up to 8 pens; extra pens start a new chart.</p><input type="search" id="pkq" placeholder="Search: level, pH, K-401…" aria-label="Search tags"><div class="lst" id="pkl">${PL.UNITS.map(u => `<h4>${u.name}</h4>${Object.values(S().tags).filter(t => t.unit === u.id || (u.id === ((PL.MAP && PL.MAP.allUnit) || 'cdu') && t.unit === 'all')).map(t => `<label data-q="${esc((t.id + ' ' + t.desc + ' ' + u.name).toLowerCase())}"><input type="checkbox" value="${t.id}" ${on.has(t.id) ? 'checked disabled' : ''}><code>${t.id}</code>${esc(t.desc)} <span class="note">${t.eu}</span></label>`).join('')}`).join('')}<p class="note" id="pkno" hidden>No tag matches. Try a unit, a machine or a word like level or flow.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pri" data-m="pick">Add selected</button><button data-m="cancel">Cancel</button></div></div>`);
    UI.pickCi = ci;
    $('pkq').oninput = () => { const q = $('pkq').value.toLowerCase(); let h = null, any = 0; for (const e of $('pkl').children) { if (e.id === 'pkno') e.hidden = !q || any > 0; else if (e.tagName === 'H4') { h = e; h.hidden = true; } else { e.hidden = !!q && !e.dataset.q.includes(q); if (!e.hidden) { h.hidden = false; any++; } } } };
    setTimeout(() => $('pkq').focus(), 0);
  }

  // ---------- library ----------
  let lcat = 'All';
  const SYM = { tank: [['tank', 18, 14, 60, 66, null, '']], ship: [['ship', 6, 40]], xv: [['xv', 48, 56, 'XV']], cv: [['cv', 48, 58, 'CV']], pump: [['pump', 48, 44, 'P']], furn: [['furn', 14, 8, 68, 80, '']], col: [['col', 34, 6, 28, 84, '']], drum: [['drum', 10, 34, 76, 30, null, '']], hx: [['hx', 48, 44, '']], comp: [['comp', 48, 44, '']], boiler: [['boiler', 12, 10, 72, 70, '']], gen: [['gen', 4, 30, '']], stack: [['stack', 48, 40, '']], basin: [['basin', 10, 26, 76, 50, '']], blower: [['blower', 48, 44, '']], clar: [['clar', 48, 48, 38, '']], val: [['L', '20,60 76,60', 'p']], ctl: [], mche: [['mche', 24, 4, 48, 88, '']], lngt: [['lngt', 8, 14, 80, 76, null, '']], gt: [['gt', 86, 48, '']], slug: [['slug', 6, 22, 84, 54, null, '']], carrier: [['carrier', 4, 52]], arms: [['arm', 30, 80], ['arm', 60, 80]], cooler: [['fan', 8, 20, 80, '']], sieve: [['col', 22, 8, 22, 80, ''], ['col', 52, 8, 22, 80, '']] };
  function sym(s) {
    if (s === 'val') return `<svg viewBox="0 0 96 96" class="sch" aria-hidden="true"><rect x="12" y="30" width="72" height="36" rx="3" fill="var(--hmi)" stroke="var(--hmiline)"/><text x="18" y="44" style="font-size:10px;font-family:var(--mono)" fill="var(--hmiink)">AI-205</text><text x="18" y="60" style="font-size:13px;font-family:var(--mono)" fill="var(--hmiink)">160.2</text></svg>`;
    if (s === 'ctl') return `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="30" fill="var(--hmi2)" stroke="var(--hmiink)" stroke-width="2"/><line x1="18" x2="78" y1="48" y2="48" stroke="var(--hmiink)" stroke-width="2"/><text x="48" y="42" text-anchor="middle" style="font:700 13px Archivo" fill="var(--hmiink)">TIC</text><text x="48" y="64" text-anchor="middle" style="font:12px var(--mono)" fill="var(--hmiink)">201</text></svg>`;
    return `<svg viewBox="${s === 'ship' ? '0 0 190 120' : s === 'carrier' ? '0 0 580 140' : s === 'gen' ? '0 0 140 120' : '0 0 96 96'}" class="sch" aria-hidden="true">${(SYM[s] || []).map(e => el(e).replace(/class="hot"|data-k="[^"]*"|data-id="[^"]*"/g, '')).join('')}</svg>`;
  }
  let lwhere = 'all';
  const onSite = l => !!(l.at && l.at.length);
  const siteUnits = l => [...new Set((l.at || []).map(([u]) => PL.U[u]?.short).filter(Boolean))].join(' · ');
  const isModel = l => { if (!Models.has(l) || l.steps || l.ce) return false; const k = Models.keyFor(l); return LIB.findIndex(x => !x.steps && !x.ce && Models.keyFor(x) === k) === LIB.indexOf(l); };
  const inText = (l, q) => [l.n, l.c, l.sum, l.how, l.watch, l.wrong].join(' ').toLowerCase().includes(q);
  function libItems() { const q = $('libq').value.trim().toLowerCase(); return LIB.filter(l => (lcat === 'All' || l.c === lcat) && (lwhere === 'all' || (lwhere === 'site') === onSite(l)) && (!q || inText(l, q))); }
  function renderLib() {
    const here = c => LIB.filter(l => l.c === c && onSite(l)).length, cats = ['All', ...[...new Set(LIB.map(l => l.c))].sort((a, b) => here(b) - here(a))]; // what this plant has most of comes first
    const sq = $('libq').value.trim().toLowerCase(), scoped = LIB.filter(l => (lwhere === 'all' || (lwhere === 'site') === onSite(l)) && (!sq || inText(l, sq)));
    $('libcat').innerHTML = cats.map(c => { const n = c === 'All' ? scoped.length : scoped.filter(l => l.c === c).length; return sq && !n && lcat !== c ? '' : `<button data-c="${c}" aria-pressed="${lcat === c}"${n ? '' : ' class="zero"'}>${c}<i>${n}</i></button>`; }).join('');
    requestAnimationFrame(() => { const c = $('libcat'); c.classList.toggle('fits', c.scrollWidth <= c.clientWidth + 2); });
    { const ab = $('libcat').querySelector('[aria-pressed=true]'); if (ab && lcat !== 'All') requestAnimationFrame(() => { const c = $('libcat'); c.scrollLeft = ab.offsetLeft - c.offsetLeft - 20; }); }
    $('libwhere').querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === lwhere));
    const lq = $('libq').value.trim().toLowerCase(), hit = l => { const n = l.n.toLowerCase(), i = lq ? n.search(new RegExp('\\b' + lq.replace(/[^\w ]/g, '.'))) : -1; return i < 0 ? 9 : 3 - (n.endsWith(lq) || n.endsWith(lq + 's') ? 2 : 0) - (i === 0 ? 1 : 0); };
    const items = libItems().sort((a, b) => hit(a) - hit(b) || !!onSite(b) - !!onSite(a) || cats.indexOf(a.c) - cats.indexOf(b.c)), mod = items.filter(isModel), ref = items.filter(l => !isModel(l));
    MV.list = mod.map(l => LIB.indexOf(l));
    $('libsum').innerHTML = `Showing <b>${items.length}</b> of ${LIB.length} entries${items.length ? ' · ' : ''}${mod.length ? `<b>${mod.length}</b> interactive 3D model${mod.length === 1 ? '' : 's'}` : items.length ? `<b>${items.filter(l => Models.has(l)).length}</b> with a 3D model` : ''}`;
    const tile = l => { const i = LIB.indexOf(l); return `<button class="ltile" data-m3="${i}" aria-label="Explore ${esc(l.n)} in 3D"><span class="thumb3">${sym(l.s)}</span><span class="ltb"><small>${l.c}</small><b>${l.n}</b><span class="lts">${l.sum}</span><span class="ltf">${onSite(l) ? `<em class="on">On site · ${siteUnits(l)}</em>` : '<em>Wider industry</em>'}<i>Explore in 3D ›</i></span></span></button>`; };
    const card = l => `<article class="lcard${l.ce ? ' wide' : ''}">${Models.has(l) ? `<div class="thumb3" data-m3="${LIB.indexOf(l)}" title="Explore in 3D">${sym(l.s)}</div>` : sym(l.s)}<div><div class="cat">${l.c}</div><h3>${l.n}</h3><p>${l.sum}</p>${Models.has(l) ? `<button class="m3" data-m3="${LIB.indexOf(l)}">Open the 3D model ›</button>` : ''}</div>${l.steps ? `<ol class="sop">${l.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}${l.ce ? `<div class="scroll"><table class="ce"><tr><th>Unit</th><th>Cause (initiator)</th><th>Trip value</th><th>Effect</th></tr>${l.ce.map(r => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td><td class="n">${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('')}</table></div>` : ''}<details class="ldet"${!PH() ? ' open' : ''}><summary>How it works · what to watch · what goes wrong</summary><dl><dt>How it works</dt><dd>${l.how}</dd><dt>What the operator watches</dt><dd>${l.watch}</dd><dt>What goes wrong</dt><dd>${l.wrong}</dd></dl></details><div class="where">${!(l.at && l.at.length) ? '<span class="note">Not on this site\'s units: a reference item for the wider process industry.</span>' : ''}${(l.at || []).map(([u, k, id]) => `<button data-lu="${u}" data-lk="${k}" data-li="${id}">${k === 'ov' ? 'Site overview' : k === 'u' ? (PL.U[u]?.short || u) + ' unit' : (PL.U[u]?.short || '') + ' ' + (S().eq[id]?.label || id)}</button>`).join('')}</div></article>`;
    $('lib').innerHTML = (mod.length ? `<div class="lgrid">${mod.map(tile).join('')}</div>` : '') + (ref.length ? `<h3 class="lsec">Concepts, procedures and reference</h3><p class="note lsecn">Control ideas and procedures that live on one of the models above. Open one to see it on its machine.</p><div class="lib">${ref.map(card).join('')}</div>` : '') || '<p class="note">Nothing matches that search. Try a broader word' + (lcat !== 'All' || lwhere !== 'all' ? ', or pick All and Everything' : '') + '.</p>';
    const th = [...$('lib').querySelectorAll('.thumb3')]; let ti = 0; const nextThumb = () => { if (ti >= th.length || !$('v-library').classList.contains('on')) return; const el = th[ti++], li = +el.closest('[data-m3]').dataset.m3, url = Models.thumb(Models.keyFor(LIB[li])); if (url) el.innerHTML = `<img src="${url}" alt="" width="320" height="240">`; else if ($('mv').hidden === false) { ti--; setTimeout(nextThumb, 400); return; } setTimeout(nextThumb, 20); }; setTimeout(nextThumb, 60);
  }
  $('libwhere').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) { lwhere = b.dataset.w; renderLib(); } });
  $('libq').addEventListener('input', renderLib);
  $('libcat').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { lcat = b.dataset.c; renderLib(); } });
  // ---------- 3D equipment explorer ----------
  const MV = { parts: [], sel: -1, tour: 0, list: [] };
  function mvSelect(i) { MV.sel = i; const p = MV.parts[i]; $('mvCap').hidden = !p; requestAnimationFrame(mvInset); $('mvPart').classList.toggle('has', !!p); if (p) { $('mvCap').innerHTML = `<b>${esc(p.name)}</b><span>${esc(p.desc)}</span>`; $('mvStage').classList.add('used'); } $('mvPart').innerHTML = p ? `<b>${esc(p.name)}</b>${esc(p.desc)}` : `<span class="note">${esc(Models.hint() || 'Tap a part on the model or in the list below to see what it does. Slide Explode to take the machine apart' + ($('mvCut').hidden ? '.' : ', or press Cut open to see inside.'))}</span>`; $('mvParts').querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', j === i)); }
  function openMV(li) {
    const l = LIB[li]; $('mv').hidden = false; document.body.style.overflow = 'hidden';
    $('mvCat').textContent = l.c; $('mvName').textContent = l.n; $('mvHow').textContent = l.how; { let st = $('mvSteps'); if (!st) { st = document.createElement('ol'); st.id = 'mvSteps'; st.className = 'sop'; $('mvPart').before(st); } st.hidden = !l.steps; st.innerHTML = (l.steps || []).map(x => `<li>${esc(x)}</li>`).join(''); } $('mvWatch').textContent = l.watch; $('mvWrong').textContent = l.wrong;
    MV.parts = Models.open($('mvStage'), Models.keyFor(l), { onSelect: i => mvSelect(i) });
    $('mvCount').textContent = `(${MV.parts.length})`;
    if (!MV.list.includes(li)) MV.list = LIB.map((x, j) => j).filter(j => isModel(LIB[j])); MV.cur = li; const pos = MV.list.indexOf(li); $('mvPos').textContent = pos < 0 ? '' : `${pos + 1} / ${MV.list.length}`; $('mv').classList.toggle('concept', l.c === 'Concepts'); $('mvCut').hidden = !MV.parts.some(q => q.cut); MV.concept = l.c === 'Concepts';  $('mvStage').classList.remove('used');
    $('mvWhere').innerHTML = onSite(l) ? `<h4 class="mvh">Find it on the site</h4><div class="mvwl">${l.at.map(([u, k, id]) => `<button data-lu="${u}" data-lk="${k}" data-li="${id}">${k === 'ov' ? 'Site overview' : k === 'u' ? (PL.U[u]?.short || u) + ' unit' : (PL.U[u]?.short || '') + ' ' + (S().eq[id]?.label || id)} ›</button>`).join('')}</div>` : `<p class="mvref">Not on this site's units. A reference model from the wider process industry.</p>`;
    $('mvParts').innerHTML = MV.parts.map((p, i) => `<button data-mp="${i}" aria-pressed="false">${esc(p.name)}</button>`).join('');
    $('mvEx').value = 0; $('mvCut').setAttribute('aria-pressed', String(Models.isCut())); $('mvAnim').setAttribute('aria-pressed', 'true'); $('mvAnim').textContent = 'Running'; stopTour(); mvSelect(-1);
    if (/^#library\/\d/.test(location.hash)) history.replaceState(history.state, '', '#library/' + li); else history.pushState({ mv: 1 }, '', '#library/' + li); // Back closes the model and shows the list again
  }
  function closeMV(back) { stopTour(); $('mv').hidden = true; document.body.style.overflow = ''; Models.close(); if (back === true) return; if (history.state && history.state.mv) history.back(); else history.replaceState(null, '', '#library'); }
  addEventListener('popstate', () => { if (!$('mv').hidden && !/^#library\/\d/.test(location.hash)) { UI.mvBack = location.hash === '#library'; closeMV(true); } });
  function stopTour() { clearInterval(MV.tour); MV.tour = 0; $('mvTour').setAttribute('aria-pressed', 'false'); $('mvTour').textContent = 'Guided tour'; }
  $('mvClose').onclick = () => closeMV();
  $('mvStage').addEventListener('pointerdown', () => $('mvStage').classList.add('used'));
  const mvStep = d => { if (!MV.list.length) return; const p = MV.list.indexOf(MV.cur); Models.close(); openMV(MV.list[(p + d + MV.list.length) % MV.list.length]); };
  $('mvPrev').onclick = () => mvStep(-1); $('mvNext').onclick = () => mvStep(1);
  addEventListener('keydown', e => { if ($('mv').hidden || e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight') mvStep(1); if (e.key === 'ArrowLeft') mvStep(-1); });
  $('mvWhere').addEventListener('click', e => { const b = e.target.closest('[data-lu]'); if (!b) return; closeMV(true); UI.view = 'sch'; setUnit(b.dataset.lu); location.hash = 'control'; if (b.dataset.lk !== 'ov' && b.dataset.lk !== 'u') setTimeout(() => select({ k: b.dataset.lk, id: b.dataset.li }), 0); });
  $('mv').addEventListener('click', e => { if (e.target === $('mv')) closeMV(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('mv').hidden) closeMV(); });
  $('mvEx').oninput = () => { if (MV.concept) { $('mvEx').value = 0; return; } Models.setExplode($('mvEx').value / 100); };
  function mvInset() { const ph = innerWidth <= 800; Models.setInset(ph && !$('mvCap').hidden ? $('mvCap').offsetHeight + 14 : 0, !$('mvHud').hidden ? $('mvHud').offsetHeight + 12 : 0); }
  setInterval(() => { if ($('mv').hidden) return; const h = Models.hud(), was = $('mvHud').hidden; $('mvHud').hidden = !h; if (h) $('mvHud').innerHTML = h; if (was !== !h) mvInset(); }, 250);
  $('mvCap').addEventListener('click', () => $('mvCap').classList.toggle('full'));
  $('mvCut').onclick = () => { const on = $('mvCut').getAttribute('aria-pressed') !== 'true'; $('mvCut').setAttribute('aria-pressed', on); Models.setCut(on); };
  $('mvAnim').onclick = () => { const on = $('mvAnim').getAttribute('aria-pressed') !== 'true'; $('mvAnim').setAttribute('aria-pressed', on); $('mvAnim').textContent = on ? 'Running' : 'Stopped'; Models.setAnim(on); };
  $('mvReset').onclick = () => { stopTour(); Models.reset(); $('mvEx').value = 0; Models.setCut(false); $('mvCut').setAttribute('aria-pressed', 'false'); };
  $('mvTour').onclick = () => {
    if (MV.tour) { stopTour(); return; }
    $('mvTour').setAttribute('aria-pressed', 'true'); $('mvTour').textContent = 'Stop tour';
    let i = 0; if (!MV.concept) { $('mvEx').value = 55; Models.setExplode(0.55); } Models.select(0);
    MV.tour = setInterval(() => { i++; if (i >= MV.parts.length) { stopTour(); Models.select(-1); $('mvEx').value = 0; Models.setExplode(0); return; } Models.select(i); }, 4500);
  };
  $('mvParts').addEventListener('click', e => { const b = e.target.closest('[data-mp]'); if (!b) return; stopTour(); const i = +b.dataset.mp; Models.select(MV.sel === i ? -1 : i); });
  $('lib').addEventListener('click', e => { const t = e.target.closest('[data-m3]'); if (t) { openMV(+t.dataset.m3); return; } });
  $('lib').addEventListener('click', e => { const b = e.target.closest('[data-lu]'); if (!b) return; UI.view = 'sch'; setUnit(b.dataset.lu); location.hash = 'control'; if (b.dataset.lk !== 'ov' && b.dataset.lk !== 'u') setTimeout(() => select({ k: b.dataset.lk, id: b.dataset.li }), 0); });

  // ---------- random faults ----------
  PL.on('sec', () => {
    tickScn();
    if (UI.random && S().t >= UI.nextFault) { const all = PL.UNITS.flatMap(u => u.faults); all[Math.floor(Math.random() * all.length)].apply(S()); UI.nextFault = S().t + 900 + Math.random() * 900; }
  });
  PL.on('reset', () => { almDirty = true; });

  // ---------- global alarm banner ----------
  let abSig = '';
  const spHeld = c => c.mode === 'CAS' || (c.mode === 'MAN' && c.track); // the setpoint is not the operator's to move
  function updBanner() {
    const A = Object.values(S().alarms).filter(a => a.active || !a.acked), un = A.filter(a => !a.acked).length;
    const top = A.slice().sort((a, b) => !!b.active - !!a.active || a.prio - b.prio || (b.t || 0) - (a.t || 0))[0];
    const sig = A.length + ':' + un + ':' + (top ? (top.key || top.desc) + top.active : '') + location.hash + (document.body.dataset.cpane || '');
    if (sig === abSig) return; abSig = sig; UI.top = top ? { n: A.length, un, prio: top.prio, act: top.active, desc: (top.active ? '' : 'Cleared: ') + top.desc } : null; if (UI.run) renderScn();
    const ban = $('aban'); ban.hidden = !A.length || location.hash === '#alarms' || (location.hash === '#control' && (innerWidth > 1000 || (PH() && document.body.dataset.cpane === 'alm')));
    if (top) { ban.className = 'aban' + (top.prio === 1 ? '' : ' p2') + (un ? ' un' : ''); $('abN').textContent = A.length + (A.length > 1 ? ' alarms' : ' alarm'); ban.classList.toggle('clr', !top.active); $('abTxt').textContent = PH() ? (top.active ? '' : 'Cleared: ') + top.desc : `${PL.U[top.unit]?.short || 'SITE'} · ${top.desc}`; }
    const nav = document.querySelector('.site nav a[href="#control"]'); let nb = nav.querySelector('.nb'); if (un) { if (!nb) { nb = document.createElement('span'); nb.className = 'nb'; nav.appendChild(nb); } nb.textContent = un; nb.classList.toggle('p2', !A.some(a => a.prio === 1 && !a.acked)); } else if (nb) nb.remove();
  }
  $('abGo').onclick = () => { location.hash = 'control'; setTimeout(() => { if (PH()) { $('cbar').querySelector('[data-cb="alm"]').click(); return; } const el = $('almPanel'); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); }, 50); };
  $('abAck').onclick = () => { PL.ackAll(); almDirty = true; };

  // ---------- main loop ----------
  let last = performance.now(), acc = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    PL.advance(dt);
    acc += dt;
    if (acc < 0.25) return; acc = 0;
    updBanner();
    if ($('v-trends').classList.contains('on')) { updTrends(); if (almDirty) { renderAlarms(); almDirty = false; } return; }
    if (!$('v-control').classList.contains('on')) return;
    $('clock').textContent = PL.clock(S().t);
    updScreen(); renderFP(false); updCrew(); renderRadio(); updTabs(); drawTrend();
    if (almDirty) { renderAlarms(); almDirty = false; } else document.querySelectorAll('[data-avt]').forEach(n => n.textContent = fmtv(n.dataset.avt));
  }

  // ---------- platform hooks (engine/net.js, platform.js, editor.js, crew.js, analytics.js) ----------
  window.APP = { get random() { return UI.random; }, set random(v) { UI.random = v; UI.nextFault = S().t + 900 + Math.random() * 900; renderScn(); }, updSpeed, unitSvg, updScreen, fitBox, almState, fmtv, pm, trendChart: trDraw, get trends() { return TR; }, get unit() { return UI.unit; }, get view() { return UI.view; }, setView(v) { UI.view = v; store.set('view', v); if ($('v-control').classList.contains('on')) renderScreen(); }, select, renderTrends, startScn, freePlay, store, toast, modal, esc, renderAssign, setUnit, beep, get run() { return UI.run; }, endRun() { UI.run = null; renderScn(); }, refresh() { logN = -1; almDirty = true; UI.sel = null; updSpeed(); renderTabs(); setUnit(UI.unit); renderFP(true); renderAlarms(); renderScn(); }, almDirty() { almDirty = true; }, closeModal() { $('modal').classList.remove('on'); } };

  // ---------- boot ----------
  renderHome(); renderTabs(); setUnit(UI.unit); renderFP(true); renderCrew(); renderAlarms(); renderScn();
  addEventListener('hashchange', heroShift);
  route();
  requestAnimationFrame(loop);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-amore]');if(!b)return;const p=b.previousElementSibling;const o=p.classList.toggle('open');b.textContent=o?'Show less':'Read full brief';});
// On mouse-driven screens say "click", not "tap".
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let q = false; const fix = () => { q = false; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const v = n.nodeValue; if (v.length > 3 && /\b[Tt]ap(s|ping|ped)?\b/.test(v)) n.nodeValue = v.replace(/\bTap(s|ping|ped)?\b/g, (m, s) => 'Click' + (s === 'ping' ? 'ing' : s === 'ped' ? 'ed' : s || '')).replace(/\btap(s|ping|ped)?\b/g, (m, s) => 'click' + (s === 'ping' ? 'ing' : s === 'ped' ? 'ed' : s || '')); } };
  new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(fix); } }).observe(document.body, { childList: true, subtree: true }); fix();
}
