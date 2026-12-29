/* Portline UI: routing, control room screens, faceplates, trends, alarms, field tasks, assignments, library */
{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  { const nb = s => typeof s === 'string' ? s.replace(/(\d) (?=°C|%|bar|MW|t\/h|rpm|ppm)/g, '$1\u00a0') : s; for (const d of CONTENT.SCN) { d.brief = nb(d.brief); d.hint = nb(d.hint); for (const o of d.obj || []) o.t = nb(o.t); for (const c of d.calls || []) c.q = nb(c.q); } } // a number stays on the line of its unit
  const TOUCH = matchMedia('(pointer:coarse)').matches;
  const PH = () => innerWidth <= 700 || innerHeight <= 520 && innerWidth <= 1000; // phone layout, upright or on its side: the same limits as in the style sheets
  const LS = () => PH() && innerHeight <= 520 && innerWidth > innerHeight; // on its side
  const SHORT = {}; // names short enough for the site overview come from PL.MAP.ovlabel
  const shortName = k => SHORT[k] || (PL.MAP && PL.MAP.ovlabel || {})[k];
  const pic = (id, dir = 'units') => `../assets/${dir}/${(window.MAPKEY || 'arena-lng').replace('arena-', '')}-${id}.jpg`;
  const MIR = !!(window.Mirror && Mirror.on), HERE = k => MIR && /^(unit|view|trends|dock)$/.test(k); // a second screen keeps its own unit, view, charts and pins
  const MEM = {}, store = { get(k, d) { const K = (window.MAPKEY || 'arena-lng') + '.' + k; if (K in MEM) return JSON.parse(MEM[K]); try { const v = HERE(k) && sessionStorage.getItem(K) || (HERE(k) && k === 'dock' ? null : localStorage.getItem(K)); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { const K = (window.MAPKEY || 'arena-lng') + '.' + k, j = JSON.stringify(v); try { (HERE(k) ? sessionStorage : localStorage).setItem(K, j); delete MEM[K]; } catch { MEM[K] = j; } } }; // storage off or full: kept in memory for this visit
  const { SCN, LIB } = window.CONTENT;
  const S = () => PL.S;
  const UI = { unit: store.get('unit', 'ov'), view: store.get('view', 'sch'), sel: null, pens: [], twin: 600, focusPen: 0, cursor: null, horn: false, run: null, random: false, nextFault: 0 };
  const PEN = ['#5b9cff', '#ff8a3d', '#3ecf6e', '#d27cff', '#ff5c8a', '#2fd0e0', '#e8d14a', '#c9d2de']; // the Trends page starts with the same set
  const OVPENS = (PL.MAP && PL.MAP.ovpens) || ['FI-120', 'TI-201', 'AI-305', 'AI-408', 'PI-502', 'AI-604', 'AI-706'];

  PL.reset({});

  // ---------- helpers ----------
  function toast(msg, soft) { const t = $('toast'), sb = $('scnBar'), put = () => t.style.setProperty('--tt', (document.body.dataset.view === 'control' ? Math.max(sb ? sb.getBoundingClientRect().bottom : 0, $('pause').getBoundingClientRect().bottom) : 0) + 10 + 'px'); t.textContent = msg; t.classList.toggle('soft', !!soft); put(); setTimeout(put, 150); t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), soft ? 2400 : 3200); }
  function almState(tagId) { let p = 0; for (const a of Object.values(S().alarms)) if (a.tag === tagId && a.active) p = p === 1 ? 1 : a.prio; return p; }
  function unitAlarms(u) { let n1 = 0, n2 = 0; for (const a of Object.values(S().alarms)) if ((a.unit === u || (u === ((PL.MAP && PL.MAP.allUnit) || 'cdu') && a.unit === 'all')) && (a.active || !a.acked)) a.prio === 1 ? n1++ : n2++; return [n1, n2]; }
  const ctlFor = vid => Object.values(S().ctl).find(c => c.out === vid || (vid === 'FV-503' && c.id === 'LIC-503'));
  const ctlOfPv = tid => Object.values(S().ctl).find(c => c.pv === tid);
  const tagUnit = id => S().tags[id]?.unit;

  // ---------- routing ----------
  const VIEWS = ['home', 'control', 'trends', 'assignments', 'library', 'profile', ...Object.keys((window.ArenaX && ArenaX.views) || {}).filter(k => $('v-' + k))];
  Scene3D.setNight(!!store.get('night', false));
  if (matchMedia('(pointer:coarse)').matches) { const c = document.querySelector('#heroGl .cap'); if (c) c.textContent = 'Drag to orbit · tap a machine or a name'; }
  if (store.get('night', false)) document.querySelectorAll('[data-night]').forEach(b => b.innerHTML = '☀<span> Day</span>');
  document.addEventListener('click', e => { if (!e.target.closest('[data-night]')) return; const on = !Scene3D.isNight(); Scene3D.setNight(on); store.set('night', on); document.querySelectorAll('[data-night]').forEach(b => b.innerHTML = on ? '☀<span> Day</span>' : '☾<span> Night</span>'); });
  document.querySelector('.site nav').addEventListener('click', () => { $('modal').classList.remove('on'); document.body.classList.remove('fpopen'); });
  const dec = s => { try { return decodeURIComponent(s); } catch { return s; } }; // a link cut in the middle of a character still opens its page
  function route() {
    const [h, sub] = location.hash.slice(1).split('/'); const v = VIEWS.includes(h) ? h : 'home';
    if (h === 'watch') { if (window.Watch) Watch.open(sub); else { const s = document.createElement('script'); s.src = '../engine/watch.js'; s.onload = () => Watch.open(sub); s.onerror = () => { location.hash = 'home'; }; document.head.append(s); } return; } if (window.Watch) Watch.leave(); // #watch/<case>: an accident as a short film in 3D
    if (route.last && route.last !== v) $('toast').classList.remove('on');
    if (route.last && route.last !== v && !(v === 'control' && UI.mk === 'brief')) { $('modal').classList.remove('on'); document.body.classList.remove('fpopen'); } route.last = v;
    if (v !== 'library' && !$('mv').hidden) { stopTour(); $('mv').hidden = true; document.body.style.overflow = ''; Models.close(); }
    VIEWS.forEach(x => $('v-' + x).classList.toggle('on', x === v)); document.body.dataset.view = v;
    document.querySelectorAll('.site nav a').forEach(a => a.getAttribute('href') === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (v === 'home') Scene3D.mount($('heroGl'), { spin: true, pitch: 0.4, tour: u => { const c = $('heroGl').querySelector('.cap'); if (c) c.innerHTML = u ? `<b style="color:${u.hue}">●</b> ${esc(u.name)}: ${esc(u.blurb.split('. ')[0])}` : 'The whole site: ' + PL.UNITS.length + ' units, ' + esc((PL.MAP && PL.MAP.name) || 'one plant') + '. Drag to take over the camera.'; }, onUnit: u => about(u), onPick: id => about(S().eq[id].unit, id) });
    if (v === 'control') { // #control/TIC-201 opens that controller, reading, pump, valve or machine
      let k, id; const q = sub && dec(sub).toUpperCase(); if (q) for (const [a, o] of [['ctl', S().ctl], ['tag', S().tags], ['pmp', S().pmp], ['vlv', S().vlv], ['eq', S().eq]]) if ((id = Object.keys(o).find(x => x.toUpperCase() === q))) { k = a; break; }
      if (q) history.replaceState(null, '', '#control'); if (!k) { renderScreen(); if (q) toast(`${q.slice(0, 24)} is not on this plant.`); }
      else { const D = (PL.UNITS.find(u => u.g && u.g.some(e => e[3] === id && (k === 'ctl' ? e[0] === 'c' : k === 'tag' ? e[0] === 'v' : true))) || {}).id, own = S()[{ ctl: 'ctl', tag: 'tags', pmp: 'pmp', vlv: 'vlv', eq: 'eq' }[k]][id].unit; setUnit(D || (PL.U[own] ? own : 'ov')); setTimeout(() => select({ k, id }), 60); }
    }
    if (v === 'trends') renderTrends();
    if (v === 'assignments') { renderAssign(); const q = sub && SCN.find(x => x.id === dec(sub)); if (q) setTimeout(() => { history.replaceState(null, '', '#assignments'); startScn(q); }, 0); }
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
    const gl = $('heroGl'), best = store.get('best') || {}, s = Board.nextOf(SCN, best); if (window.ArenaX && ArenaX.homeNow) ArenaX.homeNow(s); let b = gl.querySelector('.herofs'); if (!s) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'herocta herofs'; gl.appendChild(b); }
    b.textContent = Object.keys(best).length ? 'Next shift' : 'Start first shift'; b.setAttribute('aria-label', `${b.textContent}: ${s.title}`); b.onclick = () => startScn(s);
  }
  function renderHome() {
    const c = counts();
    $('heroStats').hidden = true; // all counts stand together under "What's modelled"
    $('homeMods').innerHTML = c.map(([n, l]) => `<div><b>${n}</b>${l}</div>`).join('');
    $('homeUnits').innerHTML = PL.UNITS.map(u => `<article class="ucard" style="--h:${u.hue}"><div class="top"><img src="${pic(u.id)}" alt="" loading="lazy" draggable="false"><h3><i></i>${u.name}</h3></div><div class="body"><p>${u.blurb}</p><div class="chips lv">${u.kpis.slice(0, 4).map(k => `<span class="chip" title="${esc((S().tags[k] || {}).desc || '')}"><small>${k}</small><b data-hk="${k}">${fmtv(k)}</b></span>`).join('')}</div><a class="go" href="#control" data-unit="${u.id}"><button class="blue" tabindex="-1">Open ${esc(u.name)} ›</button></a></div></article>`).join('') + `<article class="ucard uall" style="--h:#ff8a3d"><div class="top"><img src="${pic('siten')}" alt="" loading="lazy" draggable="false"><h3><i></i>The whole site at once</h3></div><div class="body"><p>All seven units on one overview board: key values, alarms and trips side by side, with field tasks and the radio log. Switch to 3D to walk the live site model.</p><div class="chips"><span class="chip">7 units</span><span class="chip">${Object.keys(S().tags).length} tags</span><span class="chip">3D model</span></div><a class="go" href="#control"><button class="pri" tabindex="-1">Open the site overview ›</button></a></div></article>`;
    heroShift();
    $('homeUnits').querySelectorAll('[data-mv]').forEach(n => { const tv = n.querySelector('.tv'); if (tv) tv.textContent = fmtv(n.dataset.mv); });
    $('homeUnits').querySelectorAll('[data-mc]').forEach(n => { const c = S().ctl[n.dataset.mc], t = S().tags[c.pv]; const q = k => n.querySelector(k); if (q('.cm')) q('.cm').textContent = c.mode; if (q('.cpv')) q('.cpv').textContent = `PV ${fixd(t.v, t.dec)} ${t.eu}`; if (q('.csp')) q('.csp').textContent = `SP ${c.sp.toFixed(t.dec)}  OP ${c.op.toFixed(0)}%`; });
    $('homeUnits').querySelectorAll('[data-mlvl]').forEach(n => { const v = PL.clamp(PL.get(n.dataset.mlvl), 0, 100), h = +n.dataset.h, y = +n.dataset.y; const hh = (h - 4) * v / 100; n.setAttribute('height', hh); n.setAttribute('y', y + h - 2 - hh); });
  }
  $('homeUnits').addEventListener('click', e => { const a = e.target.closest('[data-unit]'); if (a) setUnit(a.dataset.unit); });

  setInterval(() => { if (!document.hidden && document.body.dataset.view === 'home') $('homeUnits').querySelectorAll('[data-hk]').forEach(n => n.textContent = fmtv(n.dataset.hk)); }, 2000); // the unit cards show the plant as it is now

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
  $('vmode').querySelector('[data-v="sch"]').insertAdjacentHTML('afterend', '<button data-v="list" aria-pressed="false">List</button>');
  const setView = v => { UI.view = v; if (v !== '3d') UI.flat = v; store.set('view', v); renderScreen(); };
  $('vmode').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); });
  $('horn').onclick = () => { UI.horn = !UI.horn; $('horn').textContent = UI.horn ? 'Sound on' : 'Sound off'; $('horn').setAttribute('aria-pressed', UI.horn); if (UI.horn) beep(660, 0.08); };
  let actx;
  function beep(f = 880, d = 0.25) { try { actx ||= new AudioContext(); const o = actx.createOscillator(), gn = actx.createGain(); o.frequency.value = f; o.type = 'square'; gn.gain.value = 0.05; o.connect(gn).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch { } }
  PL.on('alarm', a => { if (a && a.prio === 1 && UI.horn) { beep(880); setTimeout(() => beep(660), 300); } });
  const ackEm = () => { const n = Object.values(S().alarms).filter(a => !a.acked).length; PL.ackAll(); renderAlarms(); if (!n) toast('Nothing to acknowledge'); return n; };
  $('ackAll').onclick = ackEm;

  const heldMsg = c => toast(c.calm ? `${c.id} is not in use: ${c.why}.` : `The interlock holds ${c.id}: ${c.why}.`); // one line on what holds a control and what frees it
  // a press on the 3D model: what the unit is and how hard it is to run. The readings and controls are one button further.
  function about(u, id) {
    const home = document.body.dataset.view === 'home', host = home ? $('heroGl') : $('screen'), q = id && S().eq[id]; if (!PL.U[u]) return;
    About.show(host, u, { picked: q && q.label, go: home ? ['Go to its controls', () => { setUnit(u); location.hash = 'control'; }] : q ? ['Open the controls of this machine', () => select({ k: 'eq', id })] : null, onClose: () => { if (!home) mark3(); } });
  }
  function setUnit(u) {
    if (window.About) About.hide();
    UI.unit = u; store.set('unit', u);
    UI.pens = (u === 'ov' ? OVPENS : PL.U[u].pens).slice(); UI.focusPen = 0;
    if (u !== 'ov' && innerWidth > 1000 && !UI.run) { const cs = PL.U[u].g.filter(e => e[0] === 'c'), g = cs.find(e => !S().ctl[e[3]]?.lock), pm = !g && cs[0] && PL.U[u].g.find(e => e[0] === 'pump' && S().pmp[e[3]]); if (g || pm || cs[0]) UI.sel = pm ? { k: 'pmp', id: pm[3] } : { k: 'ctl', id: (g || cs[0])[3] }; /* a loop that works now; if every loop waits for its pump, the pump */ else { const q = Object.values(S().eq).find(e => e.unit === u); UI.sel = q ? { k: 'eq', id: q.id } : null; } } // a unit without controllers shows its first machine
    if ($('v-control').classList.contains('on')) renderScreen();
    renderPens(); renderCrew(); renderFP(true); updTabs();
  }

  // ---------- schematic ----------
  const SK = Schem.make({ S, esc, ctlFor, fixd: (v, d) => fixd(v, d), alm: id => almState(id) }), unitSvg = SK.svg; // engine/schem.js draws the unit
  function renderScreen() {
    { const cp = document.body.dataset.cpane || 'board'; if (cp === 'board') $('cbar').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.cb === (UI.view === '3d' ? '3d' : 'board'))); }
    const sc = $('screen'); sc.parentNode.dataset.nm = UI.unit === 'ov' ? '' : PL.U[UI.unit].name; // the name of the unit on the frame, for a phone, where the tabs only have three letters
    sc.classList.toggle('auto', UI.view !== '3d' && UI.unit === 'ov'); document.body.classList.toggle('uov', UI.unit === 'ov'); sc.classList.toggle('schm', UI.view !== '3d' && UI.view !== 'list' && UI.unit !== 'ov'); sc.classList.toggle('lst', UI.view === 'list' && UI.unit !== 'ov');
    $('vmode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === UI.view));
    if (UI.view === '3d') {
      if (!sc.querySelector('.gl')) { sc.innerHTML = `<div class="tip3d" hidden></div><button class="nightbtn" data-night>${Scene3D.isNight() ? '☀<span> Day</span>' : '☾<span> Night</span>'}</button><button class="nightbtn rst3" data-r3 hidden>Reset view</button><div class="mvhint hint3">${matchMedia('(pointer: coarse)').matches ? 'Drag to turn · pinch to zoom · tap a machine or a name' : 'Drag to turn · scroll to zoom · click a machine or a name'}</div>`; sc.querySelector('[data-r3]').onclick = e => { e.stopPropagation(); Scene3D.reset(); }; }
      Scene3D.mount(sc, { free: true, onUnit: u => { setUnit(u); about(u); }, unit: UI.unit === 'ov' ? null : UI.unit, onPick: id => { const q = S().eq[id]; if (q.unit && q.unit !== UI.unit) { UI.unit = q.unit; store.set('unit', q.unit); UI.pens = PL.U[q.unit].pens.slice(); renderPens(); renderCrew(); updTabs(); Scene3D.flyTo(q.unit); } Scene3D.mark(id); about(q.unit, id); } });
    } else if (UI.unit === 'ov') {
      const SUM = (PL.MAP && PL.MAP.ovsum) || [['FI-120', 'Crude to refinery'], ['PI-502', 'Steam header'], ['JI-510', 'Grid import'], ['FI-FLR', 'Flare flow']];
      sc.innerHTML = `<div class="ov2"><div class="ovsum">${SUM.filter(([k]) => S().tags[k]).map(([k, l]) => `<div data-sum="${k}"><small>${l}</small><b><span></span><em>${S().tags[k].eu}</em></b></div>`).join('')}<div data-sum="alm"><small>Alarms</small><b><span></span><em></em></b></div><div data-sum="trip"><small>Trips this shift</small><b><span></span></b></div></div>${window.SiteFlow ? SiteFlow.html() : ''}
      <div class="ovgrid">${PL.UNITS.map(u => { const k0 = u.kpis[0], t0 = S().tags[k0]; return `<div class="ovc" role="button" tabindex="0" data-u="${u.id}" style="--h:${u.hue}" aria-label="Open ${esc(u.name)}"><header><span class="code">${esc(u.short)}</span><h5>${esc(u.name)}</h5><span class="st" data-oa="${u.id}">Normal</span></header>
        <div class="ovh"><div><small><i class="ovk">${k0.replace(/-/g, '\u2011')} · </i>${esc(shortName(k0) || t0.desc).replace(/-/g, '\u2011')}</small><b><span data-ovh="${k0}"></span><em>${t0.eu}</em></b></div><div data-ovs="${k0}"></div></div>
        <div class="ind-list">${u.kpis.slice(1).map(k => { const t = S().tags[k]; return `<div class="ind" data-ind="${k}"><span title="${esc(t.desc)}"><code>${k}</code>${esc(shortName(k) || t.desc)}</span><span class="v" data-ov="${k}"></span><div class="mai" data-mai="${k}">${t.alm && t.alm.l != null && t.alm.h != null ? `<span class="nb" style="left:${(t.alm.l - t.lo) / (t.hi - t.lo) * 100}%;width:${(t.alm.h - t.alm.l) / (t.hi - t.lo) * 100}%"></span>` : ''}<span class="pt"></span></div></div>`; }).join('')}</div></div>`; }).join('')}<button class="ov3d" data-ov3d><img src="${pic('site')}" alt=""><span>Walk the site in 3D ›</span></button></div></div>`;
    } else if (UI.view === 'list') {
      sc.innerHTML = `<div class="zctl lstb"><button data-vw="sch">Drawing</button><button data-vw="list" class="on" aria-pressed="true">List</button></div>` + UList.html(UI.unit);
    } else {
      const ph = PH(); Z.s = 1; Z.cx = 500; Z.cy = 280;
      sc.innerHTML = `<div class="zctl"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="fit">Fit</button>${ph && PL.U[UI.unit].graph ? '<button data-z="graph" aria-label="Show the graph on this drawing">Graph</button>' : ''}<button data-vw="list" class="zl">List</button></div>${ph && !store.get('panHint') && !UI.hintShown && (UI.hintShown = true) ? '<div class="panhint">Drag to move</div>' : ''}${unitSvg(UI.unit)}`;
    }
    $('screen').querySelectorAll('svg.sch:not(.mini) [data-k],svg.sch:not(.mini) [data-go]').forEach(n => { n.setAttribute('tabindex', '0'); n.setAttribute('role', 'button'); const id = n.dataset.id || n.dataset.go, d = S().tags[id] || S().ctl[id] || S().pmp[id] || S().vlv[id]; n.setAttribute('aria-label', n.dataset.go ? n.textContent.trim() : `${id}${d && d.desc ? ', ' + d.desc : ''}`); });
    updScreen(); markSel(); if (PH() && $('screen').querySelector('svg.sch')) { const zc = $('screen').querySelector('.zctl'); zc.insertAdjacentHTML('afterbegin', miniMap($('screen').querySelector('svg.sch'))); const mm = zc.querySelector('.mmap'), go = e => { const r = mm.getBoundingClientRect(), v = drawBox($('screen').querySelector('svg.sch')); if (Z.s <= 1.01) Z.s = 1.8; Z.cx = v.x - 14 + (e.clientX - r.left) / r.width * (v.width + 28); Z.cy = v.y - 14 + (e.clientY - r.top) / r.height * (v.height + 28); applyZ(); }; mm.addEventListener('pointerdown', e => { mm.setPointerCapture(e.pointerId); go(e); }); mm.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') go(e); }); }
    updScreen(); markSel(); if ($('screen').querySelector('svg.sch')) { const pz = () => { const sv = $('screen').querySelector('svg.sch'); if (!sv) return true; const bb = sv.getBoundingClientRect(); if (!bb.width) return false; Z.cover = 0; Z.keep = null; if (UI.sel) setTimeout(fpView, 0); const ar = bb.height / bb.width; const v = drawBox(sv), sT = LS() ? 0 : 11.4 / (13 * bb.width / 1000), wide = LS() ? 0 : PL.U[UI.unit].main?.[6] /* the width to show, picked by hand */, s0 = LS() ? PL.clamp(890 / bb.width, 1.1, 2.6) : wide ? 1000 / wide : PL.clamp(1000 * ar / (v.height + 24), window.Screens && Screens.height && Screens.height() > 60 ? 1.75 : Math.min(2.45, sT), 2.45); mb = mainBox(), need = mb && mb[2] < 920 / s0 ? { x: mb[0], y: mb[1], width: mb[2], height: mb[3] } : null; Z.cy = (LS() || 1000 * ar / s0 < v.height * 0.8) && mb ? mb[1] + mb[3] / 2 : v.y + v.height / 2; { const lo = LS() ? s0 * 0.9 : wide ? s0 : Math.max(s0 * 0.86, Math.min(s0, sT * 0.92)), k = bestView(sv, s0, lo, need, PL.U[UI.unit].main?.[4] || 34, LS() ? null : PL.U[UI.unit].main?.[5]); if (k) { Z.s = k.s; Z.cx = k.cx; Z.cy = k.cy; } } applyZ(); if (UI.run && UI.scnFocus) focusTag(UI.scnFocus); else if (UI.run && !UI.run.done && UI.run.def.unit === UI.unit) { if (!goalView()) focusTag(UI.run.def.look || shiftEq() || UI.run.tags.filter(k => S().tags[k].unit === UI.unit).join(' '), true); } else if (!UI.run) { const id = tripAt(); if (id) upsetView(id); } zCorner(); Z.au = { cx: Z.cx, cy: Z.cy, s: Z.s, f: pz }; return true; }; if (PH()) { if (!pz()) { let n = 0; const rt = () => { if (!pz() && n++ < 20) setTimeout(rt, 100); }; setTimeout(rt, 50); } } else { applyZ(); zCorner(); applyZ(); if (UI.run && UI.scnFocus) focusTag(UI.scnFocus); } }
  }
  $('screen').addEventListener('click', e => {
    const vw = e.target.closest("[data-vw]"); if (vw) { setView(vw.dataset.vw); return; }
    const go = e.target.closest('[data-go]'); if (go) { setUnit(go.dataset.go); return; }
    const ch = e.target.closest('[data-chip]'); if (ch) { const id = ch.dataset.chip; focusTag(id, true, true); glow(id); return; } // the chip of an alarm outside the picture
    const ov = e.target.closest('.ovc'); if (ov) { setUnit(ov.dataset.u); return; } if (e.target.closest('[data-ov3d]')) { document.querySelector('#vmode [data-v="3d"]')?.click(); return; }
    const h = e.target.closest('[data-k]'); if (h) { let k = h.dataset.k, id = h.dataset.id; if (k === 'eq' && !S().eq[id]) { const e = (PL.U[UI.unit].g || []).find(q => q.includes(id)), l = Schem.tap[id] || e && e.find(v => typeof v === 'string' && S().tags[v]); if (!l || !S().tags[l]) return; k = 'tag'; id = l; } /* a vessel without a page of its own opens its level */ select({ k, id }); }
  });
  $('screen').addEventListener('keydown', e => { const h = e.target.closest('svg.sch [data-k],svg.sch [data-go],svg.sch [data-chip]'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); h.dispatchEvent(new MouseEvent('click', { bubbles: true })); if (h.dataset.k) setTimeout(() => $('fp').querySelector('button,input')?.focus(), 30); return; } const ov = e.target.closest('.ovc'); if (ov && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setUnit(ov.dataset.u); } });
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
      sc.querySelectorAll('[data-sum]').forEach(n => { const k = n.dataset.sum, sp = n.querySelector('span'); if (k === 'alm') { const all = Object.values(X.alarms).filter(a => a.active || !a.acked), act = all.filter(a => a.active), p1 = act.some(a => a.prio === 1); sp.textContent = all.length; n.querySelector('small').textContent = all.length > act.length ? `Alarms, ${act.length} active` : 'Alarms'; n.className = act.length ? (p1 ? 'a1' : 'a2') : ''; } else if (k === 'trip') { sp.textContent = X.trips.length; n.className = X.trips.length ? 'a1' : ''; } else { const t = X.tags[k]; sp.textContent = fixd(t.v, t.dec); const a = almState(k); n.className = a ? 'a' + a : ''; } });
      const now = performance.now();
      if (now - ovSparkT > 2000 || !sc.querySelector('[data-ovs] svg')) { ovSparkT = now; sc.querySelectorAll('[data-ovs]').forEach(n => { n.innerHTML = n.dataset.ovs === ((PL.MAP && PL.MAP.cargo && PL.MAP.cargo.tag) || 'TT-SHIP') ? cargoBar(n.closest('.ovc').style.getPropertyValue('--h')) : ovSpark(n.dataset.ovs, n.closest('.ovc').style.getPropertyValue('--h')); }); }
      return;
    }
    if (sc.querySelector('.ulist')) { UList.upd(sc, almState); return; }
    SK.upd(sc);
    sc.querySelectorAll('[data-lvl]').forEach(n => { const v = PL.clamp(PL.get(n.dataset.lvl), 0, 100), h = +n.dataset.h, y = +n.dataset.y; const hh = (h - 4) * v / 100; n.setAttribute('height', hh); n.setAttribute('y', y + h - 2 - hh); });
    sc.querySelectorAll('[data-fig]').forEach(n => { n.innerHTML = PL.MAP.figs[n.dataset.fig](S()); });
    sc.querySelectorAll('[data-pmp]').forEach(n => { const p = S().pmp[n.dataset.pmp]; n.classList.toggle('run', p.run); n.classList.toggle('trip', p.trip); });
    sc.querySelectorAll('[data-xv]').forEach(n => { const v = S().vlv[n.dataset.xv]; n.classList.toggle('run', v.pos > 98); n.style.opacity = v.pos > 2 && v.pos < 98 ? 0.55 : 1; });
    sc.querySelectorAll('[data-cv]').forEach(n => { const v = S().vlv[n.dataset.cv]; n.classList.toggle('run', v.pos > 1); });
    const flows = id => { const t = S().tags[id], p = S().pmp[id]; return p ? p.run : t ? t.v > (t.hi - t.lo) * 0.02 : S().vlv[id] ? S().vlv[id].pos > 2 : false; }; sc.querySelectorAll('[data-flow]').forEach(n => n.classList.toggle('on', n.dataset.flow.split('&').every(flows))); // 'FV-402&K-401': the valve is open and the machine runs
    const bb = sc.querySelector('[data-bubbles]'); if (bb) bb.style.display = S().pmp['B-606'].run ? '' : 'none';
    sc.querySelectorAll('[data-cvp]').forEach(n => { const v = S().vlv[n.dataset.cvp]; n.textContent = `${n.dataset.cvp} ${v.pos.toFixed(0)}%`; });
    const b = sc.querySelector('[data-bms]'); if (b && unit === 'oru') { const on = S().u.oru.heat; b.textContent = on ? 'Heater: FIRING' : 'Heater: TRIPPED'; sc.querySelector('[data-flame]').setAttribute('fill', on ? '#ff8a2a' : 'var(--hmi2)'); } else if (b && PL.MAP && PL.MAP.bms) { const r = PL.MAP.bms(S()); b.textContent = r[0]; sc.querySelector('[data-flame]').setAttribute('fill', r[1] ? '#ff8a2a' : 'var(--hmi2)'); } else if (b && S().u.utl && S().u.utl.heater != null && !S().u.cdu) { const h = S().u.utl, st = h.heater; b.textContent = (st === 'run' ? 'FIRING' : st === 'purge' ? `PURGE ${Math.ceil(h.purge || 0)} s` : 'TRIPPED'); sc.querySelector('[data-flame]').setAttribute('fill', st === 'run' ? '#ff8a2a' : 'var(--hmi2)'); } else if (b) { const st = S().u.cdu.bms; b.textContent = 'BMS: ' + st.toUpperCase() + (st === 'purge' ? ` ${Math.ceil(S().u.cdu.purge)} s` : ''); sc.querySelector('[data-flame]').setAttribute('fill', st === 'fire' ? '#ff8a2a' : st === 'pilot' ? '#ffd28a' : 'var(--hmi2)'); }
    const bo = sc.querySelector('[data-boiler]'); if (bo && S().u.utl && S().u.utl.boiler) bo.textContent = S().u.utl.boiler === 'trip' ? '' : 'Boiler: ' + S().u.utl.boiler.toUpperCase(); // tripped: the plate on the boiler says it
  }
  const mark3 = () => { if (UI.view === '3d' && $('v-control').classList.contains('on')) Scene3D.mark(UI.sel ? UI.sel.id : null); };
  function markSel() { clearTimeout(UI.m3); UI.m3 = setTimeout(mark3, 120); $('screen').querySelectorAll('.sel').forEach(n => n.classList.remove('sel')); if (UI.sel) $('screen').querySelectorAll(`[data-k="${UI.sel.k}"][data-id="${UI.sel.id}"]`).forEach(n => n.classList.add('sel')); }

  // ---------- faceplates ----------
  function lsView() { if (!LS()) return; const sv = $('screen').querySelector('svg.sch'), W = sv && sv.getBoundingClientRect().width; if (!W) return; const q = UI.sel && UI.sel.id && sv.querySelector(`[data-id="${UI.sel.id}"],[data-c="${UI.sel.id}"]`), b = q && (q.closest('g') || q); Z.s = PL.clamp(820 / W, 1.1, 2.6); if (b && b !== sv) try { const r = b.getBoundingClientRect(), v = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal, k = Math.max(vb.width / v.width, vb.height / v.height); Z.cx = vb.x + vb.width / 2 + (r.left + r.width / 2 - v.left - v.width / 2) * k; Z.cy = vb.y + vb.height / 2 + (r.top + r.height / 2 - v.top - v.height / 2) * k; } catch {} applyZ(); } // on its side: the drawing keeps its size when the faceplate takes the right side
  // phone: the faceplate covers the lower part (upright) or takes the right side (sideways), so the drawing moves the loop you opened, and its valve, into the part you can still see, and goes back on Done
  function fpView() {
    const sv = $('screen').querySelector('svg.sch'); if (!sv || !PH()) { Z.cover = 0; Z.keep = null; return; }
    if (!UI.sel) { Z.cover = 0; if (Z.keep) { Object.assign(Z, Z.keep); Z.keep = null; } applyZ(); return; }
    const r = sv.getBoundingClientRect(), sheet = $('fpPanel').offsetHeight; if (!r.width || !sheet) return; Schem.trim(sv, false); if (!Z.keep) Z.keep = { s: Z.s, cx: Z.cx, cy: Z.cy };
    Z.cover = LS() ? 0 : PL.clamp(r.bottom - (innerHeight - sheet), 0, r.height - 60); const see = r.height - Z.cover, vb = sv.viewBox.baseVal, k = Math.max(vb.width / r.width, vb.height / r.height);
    const boxOf = q => { const b = q && (q.closest('g') || q).getBoundingClientRect(); if (!b || !b.width) return null; const x = vb.x + vb.width / 2 + (b.left - r.left - r.width / 2) * k, y = vb.y + vb.height / 2 + (b.top - r.top - r.height / 2) * k; return [x, y, x + b.width * k, y + b.height * k]; };
    const all = [...sv.querySelectorAll(`[data-k="${UI.sel.k}"][data-id="${UI.sel.id}"]`)].map(boxOf).filter(Boolean), area = b => (b[2] - b[0]) * (b[3] - b[1]), a = all.slice().sort((p, q) => area(q) - area(p))[0]; if (!a) { applyZ(); return; } // a controller is drawn twice: its values and its valve
    const both = all.length > 1 && all.reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]);
    const s0 = LS() ? PL.clamp(820 / r.width, 1.1, 2.6) : Math.max(Z.keep.s, 1.7), fits = (b, s) => { const u = 1000 / s / r.width; return b[2] - b[0] + 24 * u <= r.width * u && b[3] - b[1] + 30 * u <= see * u; }; let b = a, s = s0;
    if (both) for (let q = s0; q >= Math.max(1.35, s0 * 0.75); q -= 0.05) if (fits(both, q)) { b = both; s = q; break; }
    if (both && b === a) { const v = all.find(q => q !== a), W = 500 / s, H = see * 500 / s / r.width, m = 12 * 1000 / s / r.width, cx = PL.clamp((both[0] + both[2]) / 2, v[2] + m - W, v[0] - m + W), cy = v[1] < a[1] ? v[1] - 1.6 * m + H : v[3] + m - H; b = [cx, cy, cx, cy]; } // drawn far apart: the valve in the picture, and the values slide to the edge next to it
    Z.s = s; Z.cx = (b[0] + b[2]) / 2; Z.cy = (b[1] + b[3]) / 2 + (Z.cover - (LS() ? 0 : 9)) * 500 / s / r.width; applyZ(); // the unit's name stands on the top edge
  }
  function select(sel) { UI.sel = sel; setTimeout(fpView, 0); renderFP(true); markSel(); const ph = !!sel && PH(); document.body.classList.toggle('fpopen', !!sel && innerWidth <= 1000); if (ph && UI.run && !LS()) { UI.statAt = -1e5; $('scnBar').classList.add('slim'); } if (ph && $('v-control').classList.contains('on')) { const r = $('screen').getBoundingClientRect(), sb = $('scnBar'), off = sb.classList.contains('on') ? sb.offsetHeight : 0; if (r.top > innerHeight * 0.42) scrollBy({ top: r.top - off - 4, behavior: 'smooth' }); } }
  $('fpClose').onclick = () => { if (!Z.keep) setTimeout(lsView, 0); UI.sel = null; document.body.classList.remove('fpopen'); renderFP(true); markSel(); if (Z.keep) fpView(); else if (PH() && Z.s > 1.01) { const sv = $('screen').querySelector('svg.sch'); if (sv) { const r = bestCx(sv, Z.s); if (r.n > 0) { for (let s2 = Z.s; s2 >= 1.35; s2 -= 0.05) { const q = bestCx(sv, s2); if (q.n === 0) { Z.s = s2; Z.cx = q.cx; break; } } } else Z.cx = r.cx; Z.cy = 280; applyZ(); } } };
  const fpKeys = () => { const s = UI.sel; $('fpClose').click(); const e = s && $('screen').querySelector(`[data-k="${s.k}"][data-id="${s.id}"][tabindex]`); if (e) e.focus({ preventScroll: true }); }; // by keyboard: back to the place on the drawing it was opened from
  $('fpPanel').addEventListener('keydown', e => { if (!UI.sel || !(e.key === 'Escape' || e.key === 'Enter' && e.target.id === 'fpClose')) return; e.preventDefault(); e.stopPropagation(); fpKeys(); });
  // ---------- schematic zoom and pan ----------
  const Z = { s: 1, cx: 500, cy: 280 };
  function schBoxes(sv) { const gs = [...sv.querySelectorAll('g.val, g.hot')]; const bx = gs.map(g => { try { const b = g.getBBox(), t = g.transform && g.transform.baseVal && g.transform.baseVal.consolidate(); return { x: b.x + (t ? t.matrix.e : 0), y: b.y + (t ? t.matrix.f : 0), width: b.width, height: b.height }; } catch (e) { return null; } }); const tx = [...sv.querySelectorAll('text')].filter(t => !t.closest('g.val, g.hot, .nz')).map(t => { try { return t.getBBox(); } catch (e) { return null; } }); return bx.concat(tx).filter(b => b && b.width > 4); }
  // the machine this unit is about: the phone view opens on it
  function mainBox() { const u = PL.U[UI.unit], g = u && u.g; if (!g) return null; if (u.main) return u.main; let b = null; for (const e of g) { const [k, x, y, w, h] = e, r = ['col', 'furn', 'boiler', 'tank', 'basin', 'drum', 'mche', 'lngt', 'derrick', 'slug'].includes(k) ? [x, y, w, h, w * h] : k === 'comp' ? [x - 40, y - 40, 90, 80, 24000] : k === 'gt' ? [x - 130, y - 40, 180, 80, 40000] : k === 'gen' ? [x + 6, y, 130, 90, 9000] : k === 'carrier' ? [x, y, 300, 100, 90000] : null; if (r && (!b || r[4] > b[4])) b = r; } return b; }
  function mainX() { const b = mainBox(); return b ? b[0] + b[2] / 2 : 500; }
  // phone: a small map of the whole drawing with a frame round the part in view
  function miniMap(svg) { const v = drawBox(svg), g = PL.U[UI.unit].g, box = { col: 1, furn: 1, boiler: 1, tank: 1, basin: 1, drum: 1, mche: 1, lngt: 1, derrick: 1, slug: 1 }; return `<svg class="mmap" viewBox="${v.x - 14} ${v.y - 14} ${v.width + 28} ${v.height + 28}" preserveAspectRatio="none" role="img" aria-label="Where you are on the drawing">${g.map(e => ['L', 'pfl', 'ele'].includes(e[0]) ? `<polyline points="${e[1]}"/>` : box[e[0]] || Schem.kinds[e[0]]?.ves || Schem.kinds[e[0]]?.map ? `<rect class="m" x="${e[1]}" y="${e[2]}" width="${Schem.kinds[e[0]]?.map?.[0] || e[3]}" height="${Schem.kinds[e[0]]?.map?.[1] || e[4]}" rx="12"/>` : e[0] === 'turb' ? `<rect class="m" x="${e[1] - e[3]}" y="${e[2] - e[5]}" width="${2 * e[3]}" height="${2 * e[5]}" rx="12"/>` : e[0] === 'trn' ? `<rect class="m" x="${e[1]}" y="${e[2] - 40}" width="330" height="80" rx="12"/>` : e[0] === 'carrier' ? `<path class="m" d="M${e[1]} ${e[2]}h560l-30 60h-500z"/>` : ['pump', 'comp', 'blower', 'gen', 'gt'].includes(e[0]) ? `<circle class="m" cx="${e[1]}" cy="${e[2]}" r="18"/>` : '').join('')}<rect class="w"/></svg>`; }
  // phone: the crop that shows the machine with whole tags round it. Controllers count most, then readings, then the rest.
  function bestView(sv, s0, s1, need, pull = 40, row) { // pull: how much the machine itself weighs; row: the drawing row the view starts at, picked by hand (main[5])
    const bb = sv.getBoundingClientRect(), ar = bb.height / bb.width, D = drawBox(sv), B = [...sv.querySelectorAll('g.val, g.hot')].map(g => { try { const b = g.getBBox(), t = g.transform && g.transform.baseVal && g.transform.baseVal.consolidate(), x = b.x + (t ? t.matrix.e : 0), y = b.y + (t ? t.matrix.f : 0), c = !!g.dataset.c, v = !!g.dataset.v; return b.width > 4 && b.width < 320 ? [x, y, x + b.width, y + b.height, c ? 3 : v ? 1.4 : 0.8, c ? 60 : v ? 7 : 4, b.height < 76 ? 7 : 0] : null; } catch (e) { return null; } }).filter(Boolean), M = B.filter(b => b[3] - b[1] >= 76 && b[4] === 0.8).concat([...sv.querySelectorAll('g.hot:not(.val):not(.egr)')].map(g => { const b = svBox(sv, g); return [b.x, b.y, b.x + b.width, b.y + b.height]; }).filter(b => b[2] - b[0] >= 320 && b[3] - b[1] >= 76)), P = [...sv.querySelectorAll('g.egr')].map(g => { const b = svBox(sv, g); return [b.x, b.y, b.x + b.width, b.y + b.height]; }); let best = null;
    for (const t of sv.querySelectorAll('text')) if (!t.closest('g.val, g.hot')) try { const b = t.getBBox(); if (b.width > 8 && b.width < 320) B.push([b.x, b.y, b.x + b.width, b.y + b.height, 0.2, 2, 9]); } catch (e) {}
    const rng = (lo, len, w, st, m = 76) => { if (len + 24 <= w) return [lo + len / 2]; const a = lo - m + w / 2, z = lo + len + m - w / 2, o = []; for (let q = a; q < z; q += st) o.push(q); o.push(z); return o; };
    for (let s = s0; s >= s1 - 0.001; s -= 0.04) { const w = 1000 / s, h = w * ar, ix = w * 0.022, hd = LS() ? 2 : 11 * w / bb.width /* the unit's name stands on the top edge */, X = rng(D.x, D.width, w, 6), Y = row != null && h > (row[1] || 380) ? [(row[0] ?? row) + h / 2] : rng(D.y, D.height, h, 7, h < D.height * 0.6 ? 14 : 80);
      for (const cx of X) { const L = cx - w / 2, R = cx + w / 2, nx = !need || (need.width < w - 2 * ix ? need.x >= L + ix && need.x + need.width <= R - ix : need.x < cx && need.x + need.width > cx);
        for (const cy of Y) { const T = cy - h / 2, U = cy + h / 2; const ny = !need || (need.height < h * 0.9 ? need.y >= T + 2 && need.y + need.height <= U - 2 : Math.min(U, need.y + need.height) - Math.max(T, need.y) >= h * 0.85);
          let q = (need && nx && ny ? pull : 0) - M.reduce((a, b) => b[2] > L + 30 && b[0] < R - 30 && b[1] < T + hd * 1.6 && b[3] > T + 24 ? a + (b[1] > T - 70 ? 14 : 7) : a, 0) /* the unit's name does not cut the head off a vessel */ - (Math.max(0, D.x - 12 - L, R - D.x - D.width - 12) + Math.max(0, D.y - 12 - T, U - D.y - D.height - 12)) * 0.03 + (s - s0) * 24 - (need ? (Math.abs(cx - need.x - need.width / 2) + Math.abs(cy - need.y - need.height / 2)) * 0.012 : 0); let l = 1e4, r = -1e4, t = 1e4, u = -1e4; for (const b of B) { if (b[2] <= L || b[0] >= R || b[3] <= T || b[1] >= U) continue; if (b[0] >= L + ix && b[2] <= R - ix && b[1] >= T + hd && b[3] <= U - 2) q += b[4]; else q -= b[5] + (b[1] < T + hd ? b[6] * 4 : b[3] > U - 2 ? b[6] : 0); if (b[0] < l) l = b[0]; if (b[2] > r) r = b[2]; if (b[1] < t) t = b[1]; if (b[3] > u) u = b[3]; }
          for (const [x0, y0, x1, y1] of P) if (x0 < R - 20 && x1 > L + 20) { const v = Math.min(U, y1) - Math.max(T, y0); if (v > (T > y0 ? 9 : 3) && v < y1 - y0 - 3) q -= v < 36 || T > y0 ? 16 : 9; } // a graph is in the picture or it is not: no strips, no title cut through
          if (r > l) q -= Math.abs((l + r) / 2 - cx) * 0.02 + Math.abs((t + u) / 2 - cy) * 0.09; // and what is in view sits in the middle
          if (!best || q > best.q) best = { s, cx, cy, q }; } } }
    return best;
  }
  function bestCx(sv, s, need) { const w = 1000 / s, boxes = schBoxes(sv); let best = 500, bs = 1e9, bn = 1e9; for (let cx = w / 2; cx <= 1000 - w / 2 + 0.1; cx += 5) { const L = cx - w / 2, Rr = cx + w / 2; if (need && (need.x < L + 4 || need.x + need.width > Rr - 4)) continue; let n = 0; for (const b of boxes) if ((L > 2 && b.x < L + 2 && b.x + b.width > L - 2) || (Rr < 998 && b.x < Rr + 2 && b.x + b.width > Rr - 2)) n += b.width > 60 ? 3 : 1; const sc = n * 100 + Math.abs(cx - (need ? need.x + need.width / 2 : mainX())) * 0.2; if (sc < bs) { bs = sc; best = cx; bn = n; } } return { cx: best, n: bn }; }
  function drawBox(svg) { if (svg._db) return svg._db; try { const b = svg.getBBox(); if (b.width) return svg._db = b; } catch {} return { x: 0, y: 0, width: 1000, height: 560 }; }
  // the whole drawing, trimmed to what is actually drawn so it fills the screen
  function fitBox(svg) { if (svg._fit) return svg._fit; let b; try { b = svg.getBBox(); } catch {} if (!b || !b.width) return '-30 -16 1060 616'; const p = PH() ? 8 : 16, w = Math.max(b.width + 2 * p, 720), h = Math.max(b.height + 2 * p, 400); return svg._fit = [b.x + b.width / 2 - w / 2, b.y + b.height / 2 - h / 2, w, h].map(v => v.toFixed(0)).join(' '); }
  function applyZ() { const svg = $('screen').querySelector('svg.sch'); if (!svg) return; Z.s = PL.clamp(Z.s, 1, 4); const bb = svg.getBoundingClientRect(), ar = bb.width ? bb.height / bb.width : 0.56; const w = 1000 / Z.s, h = Z.s > 1.01 ? w * ar : 560, v = drawBox(svg), mid = (c, lo, len, w, m = 76) => len + 24 <= w ? lo + len / 2 : PL.clamp(c, lo - (PH() ? m : 12) + w / 2, lo + len + (PH() ? m : 12) - w / 2); Z.cx = mid(Z.cx, v.x, v.width, w); { const hc = Z.s > 1.01 && Z.cover && bb.width ? Z.cover * w / bb.width : 0; Z.cy = mid(Z.cy - hc / 2, v.y, v.height, h - hc, 140) + hc / 2; } if (Z.s <= 1.01) svg.setAttribute('viewBox', fitBox(svg)); else svg.setAttribute('viewBox', `${(Z.cx - w / 2).toFixed(1)} ${(Z.cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`); $('screen').classList.toggle('zoomed', Z.s > 1.01); Schem.trim && Schem.trim(svg, PH() && Z.s > 1.01, Z.cover); if (bb.width) { const q = svg.viewBox.baseVal; $('screen').classList.toggle('tsm', Math.min(bb.width / q.width, bb.height / q.height) < 0.98); } /* a small drawing gets larger lettering */ const mw = $('screen').querySelector('.mmap .w'); if (mw) { const v = drawBox(svg), f = Z.s <= 1.01 ? [v.x, v.y, v.width, v.height] : [Z.cx - w / 2, Z.cy - h / 2, w, h], x0 = Math.max(f[0], v.x - 10), y0 = Math.max(f[1], v.y - 10); mw.setAttribute('x', x0); mw.setAttribute('y', y0); mw.setAttribute('width', Math.min(f[0] + f[2], v.x + v.width + 10) - x0); mw.setAttribute('height', Math.min(f[1] + f[3], v.y + v.height + 10) - y0); }  { const zb = $('screen').querySelector('[data-z="graph"]'), gb = PL.U[UI.unit]?.graph; if (zb && gb && bb.width) { const on = onGraph(gb, bb); if (zb._on !== on) { zb._on = on; zb.classList.toggle('on', on); zb.textContent = on ? 'Plant' : 'Graph'; zb.setAttribute('aria-label', on ? 'Back to the machine on this drawing' : 'Show the graph on this drawing'); } } } }
  $('screen').addEventListener('click', e => { const z = e.target.closest('[data-z]'); if (!z) return; e.stopPropagation(); if (z.dataset.z === 'graph') { graphView(); return; } if (z.dataset.z === 'fit') Z.s = 1; else Z.s *= z.dataset.z === 'in' ? 1.5 : 1 / 1.5; applyZ(); }, true);
  { let t0 = null, moved = 0;
    const svgPt = (x, y) => { const r = $('screen').querySelector('svg.sch').getBoundingClientRect(); return [x - r.left, y - r.top, r.width, r.height]; };
    $('screen').addEventListener('touchstart', e => { if (!$('screen').querySelector('svg.sch')) return; moved = 0; if (e.touches.length === 2) { const [a, b] = e.touches; t0 = { pinch: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), s: Z.s }; } else if (e.touches.length === 1 && Z.s > 1.01) t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, cx: Z.cx, cy: Z.cy }; else t0 = null; }, { passive: true });
    $('screen').addEventListener('touchmove', e => { if (!t0) return; e.preventDefault(); const [, , W] = svgPt(0, 0); if (t0.pinch && e.touches.length === 2) { const [a, b] = e.touches; Z.s = t0.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / t0.pinch; } else if (t0.x != null) { const k = 1000 / Z.s / W; Z.cx = t0.cx - (e.touches[0].clientX - t0.x) * k; Z.cy = t0.cy - (e.touches[0].clientY - t0.y) * k; moved += 1; } if (!store.get('panHint')) { store.set('panHint', 1); $('screen').querySelector('.panhint')?.remove(); } applyZ(); }, { passive: false });
    $('screen').addEventListener('touchend', e => { if (!e.touches.length) t0 = null; if (moved > 4 && UI.run) { UI.statAt = 0; slimScn(); } });
    $('screen').addEventListener('wheel', e => { if (!e.ctrlKey || !$('screen').querySelector('svg.sch')) return; e.preventDefault(); Z.s *= e.deltaY < 0 ? 1.15 : 1 / 1.15; applyZ(); }, { passive: false });
  }
  // ---------- phone section bar ----------
  $('cbar').addEventListener('click', e => { const b = e.target.closest('[data-cb]'); if (!b) return; const k = b.dataset.cb; const go = id => { const el = $(id); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 60, behavior: 'smooth' }); };
    document.body.dataset.cpane = k === '3d' ? 'board' : k; updBanner(); if (k === 'crew') renderCrew();
    if (k === 'board' || k === '3d') { const v = k === '3d' ? '3d' : UI.flat || 'sch'; if (UI.view !== v) setView(v); scrollTo({ top: 0 }); }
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
  const actRow = q => { const l = ((PL.U[q.unit] || {}).eqActions || {})[q.id] || []; return l.length ? `<div class="row">${l.map((a, i) => a.when && !a.when(S()) ? '' : `<button data-act="eqa" data-eq="${q.id}" data-i="${i}" class="pri">${esc(a.label)}</button>`).join('')}</div>` : ''; };
  function renderFP(force) {
    const fp = $('fp');
    const sg = fpSig();
    if (!force && (sg === UI.fpSig || (fp.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') || fp.querySelector('details[open]'))) { updFPLive(); return; }
    UI.fpSig = sg;
    const s = UI.sel; let h = '';
    $('fpPanel').classList.toggle('empty', !s); if (!s) { document.body.classList.remove('fpopen'); $('fpTitle').textContent = 'Faceplate'; fp.innerHTML = `<p class="note">${TOUCH ? 'Tap' : 'Click'} any value, controller, pump, valve or vessel on the screen to open its faceplate. In 3D, ${TOUCH ? 'tap' : 'click'} equipment.</p>${UI.unit && UI.unit !== 'ov' ? balPanel(UI.unit) : ''}`; return; }
    if (s.k === 'ctl') {
      const c = S().ctl[s.id], t = S().tags[c.pv], d = t.dec, man = c.mode === 'MAN';
      $('fpTitle').innerHTML = `<span class="fpid">${c.id}</span> <span class="fpds">${esc(c.desc)}</span>`;
      const pc = v => PL.clamp((v - t.lo) / (t.hi - t.lo) * 100, 0, 100);
      h = `<div class="row mrow">${['MAN', 'AUTO', ...(c.cas ? ['CAS'] : [])].map(m => `<button data-act="mode" data-m="${m}" class="${c.mode === m ? 'on' : ''}" aria-pressed="${c.mode === m}"${c.lock ? ' aria-disabled="true"' : ''}>${m}</button>`).join('')}<div class="big"><span data-live="pv">${t.v.toFixed(d)}</span><small>${t.eu}</small></div></div>
      <div class="vbars"><div><b>PV</b><span data-hi="${kfm(t.hi)}" data-lo="${kfm(t.lo)}"><i data-live="vpv" style="height:${pc(t.v)}%;background:#5b9cff"></i>${almMarks(t, pc)}<em class="spm" data-live="vspm" style="bottom:${pc(c.sp)}%"></em></span><code data-live="pv2">${t.v.toFixed(d)}</code></div><div class="spb"><b>SP</b><span data-hi="${kfm(t.hi)}" data-lo="${kfm(t.lo)}"><i data-live="vsp" class="sph" style="height:${pc(c.sp)}%"></i></span><code>${c.sp.toFixed(d)}</code></div><div><b>OP</b><span data-hi="100" data-lo="0"><i data-live="vop" style="height:${c.op}%;background:#ff8a3d"></i></span><code data-live="op2">${c.op.toFixed(0)}%</code></div><div class="fpt"><b>PV and SP, last 10 min</b><canvas aria-label="Trend of ${c.pv} against its setpoint"></canvas></div></div>
      <div class="row"><span>SP</span>${spHeld(c) ? `<code class="opro" data-live="sp4">${c.sp.toFixed(d)} ${t.eu}</code><span class="opnote">${c.mode === 'CAS' ? `Set by ${c.from || 'the loop above it'} in CAS` : 'Follows the PV in MAN'}</span>` : `<input id="fpSp" inputmode="decimal" value="${c.sp.toFixed(d)}" aria-label="Setpoint"><button data-act="sp">Set</button><button data-act="nud" data-w="sp" data-d="-1" aria-label="Lower setpoint">−</button><button data-act="nud" data-w="sp" data-d="1" aria-label="Raise setpoint">+</button>`}</div>
      <div class="row"><span>OP</span>${man && !c.lock && !c.pin ? `<input id="fpOp" inputmode="decimal" value="${c.op.toFixed(1)}" aria-label="Output">` : `<code class="opro" data-live="op4">${c.op.toFixed(1)} %</code>`}${man && !c.lock && !c.pin ? `<button data-act="op">Set</button><button data-act="nud" data-w="op" data-d="-1" aria-label="Lower output">−</button><button data-act="nud" data-w="op" data-d="1" aria-label="Raise output">+</button>` : `<span class="opnote">${c.lock || c.pin ? c.calm ? 'Not in use' : 'The interlock holds it' : c.mode + ' sets it'}${c.out ? ` · ${c.out} at <span data-live="vp">${S().vlv[c.out].pos.toFixed(1)}</span>\u00a0%` : ''}</span>`}</div>
      ${man && !c.lock && !c.pin ? `<div class="note">Output <span data-live="op">${c.op.toFixed(1)}</span> %${c.out ? ` to ${c.out} (actual <span data-live="vp">${S().vlv[c.out].pos.toFixed(1)}</span> %)` : ''}</div><div class="bar" title="Controller output"><i data-live="opbar" style="width:${c.op}%"></i></div>` : ''}${c.why ? `<div class="note">${c.calm ? `Not in use: ${esc(c.why)}.` : `<span class="warn">${c.lock || c.pin ? 'Held by the interlock' : 'Limited by an interlock'}: ${esc(c.why)}</span>`}</div>` : ''}${c.pin ? '<div class="note">The mode and the setpoint you choose here are the ones it starts with.</div>' : c.back ? `<div class="note">It goes back to ${c.back.m} by itself when the machine runs again. You can set the setpoint now.</div>` : man && !c.lock ? `<div class="note">In MAN you set the output.${c.track ? '' : ' The setpoint waits here for the switch to AUTO.'}</div>` : ''}${c.from ? `<div class="note">In CAS the setpoint comes from <button class="lnk" data-act="sel" data-k="${S().ctl[c.from] ? 'ctl' : 'tag'}" data-id="${c.from}">${c.from}</button>.</div>` : ''}${slavesOf(c.id).map(k => `<div class="note">Its output sets <button class="lnk" data-act="sel" data-k="ctl" data-id="${k.id}">${k.id}</button> while that one is in CAS (now ${k.lock ? 'HELD' : k.mode}).</div>`).join('')}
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
      <div class="big" data-live="pst">${p.trip ? '<span class="warn">TRIPPED</span>' : p.run ? '<span class="runs">RUNNING</span>' : 'STOPPED'}</div>
      <div class="note" data-live="pwhy">${p.trip ? 'Trip cause: ' + esc(p.tripWhy) : ''}</div>
      <table>${p.drv ? `<tr><td>Driven by</td><td>${p.drv}</td></tr>` : ''}${duty(p)[0] ? `<tr><td>${duty(p)[0]}</td><td data-live="amps">${duty(p)[1]}</td></tr>` : ''}${p.partner ? `<tr><td>${p.kind === 'comp' || /^(K|GTG)-/.test(p.id) ? 'Partner machine' : 'Partner pump'}</td><td>${p.partner}</td></tr>` : ''}</table>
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
    const ae = document.activeElement, held = ae !== fp && fp.contains(ae) && !(TOUCH && ae.tagName === 'INPUT') && (ae.id ? { fpSp: '[data-act="sp"]', fpOp: '[data-act="op"]' }[ae.id] || '[data-act="tune"]' : ae.dataset.act ? ['act', 'm', 'w', 'd', 'r', 'c', 'k', 'id', 'i', 'f'].map(k => ae.dataset[k] != null ? `[data-${k}="${ae.dataset[k]}"]` : '').join('') : 'button');
    fp.innerHTML = h; if (held) (fp.querySelector(held + ':not(:disabled)') || fp.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true }); fpTrend(); if (wasOpen) fp.querySelectorAll("details.tune").forEach(d => d.open = true);
  }
  function fpSig() {
    const s = UI.sel; if (!s) return '';
    const X = S();
    if (s.k === 'ctl') { const c = X.ctl[s.id]; return [s.id, c.mode, c.sp, c.why, c.lock, slavesOf(c.id).map(k => k.mode), almState(c.pv)].join(); }
    if (s.k === 'tag') return s.id;
    if (s.k === 'pmp') { const p = X.pmp[s.id]; return [s.id, p.run, p.trip, p.auto].join(); }
    if (s.k === 'vlv') { const v = X.vlv[s.id]; return [s.id, v.cmd, v.why, Math.round(v.pos)].join(); }
    if (s.k === 'eq') return [s.id, X.eq[s.id].st ? X.eq[s.id].st(X) : '', X.u.cdu?.bms, X.u.utl?.boiler, X.jobs.map(j => j.f.id + Math.ceil(j.left)).join(), (X.eq[s.id].tags || []).map(almState).join()].join();
    return '';
  }
  // the alarm limits on a faceplate bar: a line each, and its letter beside it. Letters that would overlap move apart.
  function almMarks(t, pc) {
    const H = (LS() ? 35 : PH() ? 75 : 87) / 100, A = ['hh', 'h', 'l', 'll'].filter(k => t.alm?.[k] != null).map(k => ({ k, p: pc(t.alm[k]) })), Y = A.map(a => a.p * H);
    for (let n = 0; n < 30; n++) for (let i = 1; i < Y.length; i++) { const m = (9.5 - (Y[i - 1] - Y[i])) / 2; if (m > 0.05) { Y[i - 1] += m; Y[i] -= m; } }
    return A.map((a, i) => `<u class="${a.k.length > 1 ? 'c' : ''}" data-l="${a.k.toUpperCase()}" style="bottom:${a.p}%;--ly:${(Y[i] - a.p * H - 3).toFixed(1)}px"></u>`).join('');
  }
  const kfm = v => Math.abs(v) >= 1e4 ? +(v / 1e3).toFixed(1) + 'k' : v; // a narrow scale has room for four digits
  function fpTrend() {
    const cv = $('fp').querySelector('.fpt canvas'), c = UI.sel && UI.sel.k === 'ctl' && S().ctl[UI.sel.id]; if (!cv || !c || !cv.clientWidth) return;
    const t = S().tags[c.pv], W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio), n = 600, pv = PL.series(t.h, n), sp = PL.series(c.sph, n), x = cv.getContext('2d'); if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = '#0a111e'; x.fillRect(0, 0, W, H); const gh = window.Duel ? Duel.ghost(t.id, n) : [], all = [...pv, ...sp, ...gh].filter(q => !isNaN(q)); if (!all.length) return; let lo = Math.min(...all), hi = Math.max(...all); const m = (t.hi - t.lo) * 0.03; if (hi - lo < m) { const q = (hi + lo) / 2; lo = q - m / 2; hi = q + m / 2; }
    x.strokeStyle = 'rgba(140,160,190,.2)'; x.lineWidth = 1; for (const f of [0.25, 0.5, 0.75]) { x.beginPath(); x.moveTo(W * f, 0); x.lineTo(W * f, H); x.stroke(); }
    const line = (ys, col, dash, lw) => { x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash); x.beginPath(); let on = false; ys.forEach((q, i) => { if (isNaN(q)) { on = false; return; } const px = 2 + (W - 4) * i / (n - 1), py = H - 5 - (H - 10) * (q - lo) / (hi - lo); on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; }); x.stroke(); x.setLineDash([]); };
    line(sp, '#fff', [5, 4], 1.2); line(gh, 'rgba(255,179,107,.75)', [], 1.5); line(pv, '#5b9cff', [], 1.8); x.font = '10px IBM Plex Mono, monospace'; x.fillStyle = 'rgba(10,17,30,.75)'; const w1 = x.measureText(hi.toFixed(t.dec)).width; x.fillRect(2, 2, w1 + 5, 12); x.fillRect(2, H - 14, x.measureText(lo.toFixed(t.dec)).width + 5, 12); x.fillStyle = '#9fb0c8'; x.textAlign = 'left'; x.fillText(hi.toFixed(t.dec), 4, 11); x.fillText(lo.toFixed(t.dec), 4, H - 4);
  }
  function updFPLive() { fpTrend();
    const s = UI.sel, fp = $('fp'); if (!s) { const bp = fp.querySelector('.balp'); if (bp && UI.unit && S().bal[UI.unit]) bp.outerHTML = balPanel(UI.unit); return; }
    const set = (k, v) => { const n = fp.querySelector(`[data-live="${k}"]`); if (n) n.textContent = v; };
    if (s.k === 'ctl') { const c = S().ctl[s.id], t = S().tags[c.pv]; set('pv', fixd(t.v, t.dec)); set('op', c.op.toFixed(1)); set('op4', c.op.toFixed(1) + ' %'); set('sp4', c.sp.toFixed(t.dec) + ' ' + t.eu); if (c.out) set('vp', S().vlv[c.out].pos.toFixed(1)); const b = fp.querySelector('[data-live="opbar"]'); if (b) b.style.width = c.op + '%'; const pc = v => PL.clamp((v - t.lo) / (t.hi - t.lo) * 100, 0, 100); const h = (k, v) => { const n = fp.querySelector(`[data-live="${k}"]`); if (n) n.style.height = v + '%'; }; h('vpv', pc(t.v)); h('vsp', pc(c.sp)); h('vop', c.op); { const mk = fp.querySelector('[data-live="vspm"]'); if (mk) mk.style.bottom = pc(c.sp) + '%'; } set('pv2', fixd(t.v, t.dec)); set('op2', c.op.toFixed(0) + '%'); }
    if (s.k === 'tag') { const t = S().tags[s.id]; set('pv', fixd(t.v, t.dec)); }
    if (s.k === 'ctl') { const c = S().ctl[s.id]; set('atst', atText(c)); set('iae', (c.iae / 60).toFixed(1) + ' %·min'); set('stp', stepText(c)); if (c.atRes && !c.atDone && !c.at) { c.atDone = true; renderFP(true); } if (c.at) c.atDone = false; }
    if (s.k === 'pmp') set('amps', duty(S().pmp[s.id])[1]);
    if (s.k === 'vlv') { const v = S().vlv[s.id]; set('vfl', (PL.vchar(v, v.pos) * 100).toFixed(0)); }
    fp.querySelectorAll('[data-livet]').forEach(n => { const a = almState(n.dataset.livet); n.textContent = fmtv(n.dataset.livet); n.classList.toggle('alm', !!a); n.classList.toggle('p2', a > 1); });
  }
  const handSet = v => v.kind !== 'xv' && !/^XV/.test(v.id) && !Object.values(S().ctl).some(c => c.out === v.id), vcmdText = v => handSet(v) ? v.cmd.toFixed(0) + ' %' : v.cmd > 50 ? 'OPEN' : 'CLOSED';
  function jobRow(f) {
    const j = PL.jobOf(f.id), d = S().done[f.id];
    return `<div class="job${j ? ' run' : ''}"><span>${esc(f.label)}${d != null && !j ? ' <small class="ok">✓ done ' + PL.clock(d) + '</small>' : ''}</span>${j ? `<span class="jprog"><i style="width:${(1 - j.left / j.tot) * 100}%"></i><b>${PL.clock(Math.ceil(j.left)).slice(3)}</b></span>` : `<button data-act="send" data-f="${f.id}"${d != null ? ' class="again"' : ''}>${d != null ? 'Repeat' : 'Request'}</button>`}</div>`;
  }
  function num(id) { const s = String($(id)?.value ?? '').replace(/\s/g, '').replace('\u2212', '-').replace(',', '.'), m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:[%°a-z].*)?$/i.exec(s), v = m ? +(+m[1]).toFixed(4) : NaN; return isFinite(v) ? v : null; } // 12,5 is 12.5; what is not a number changes nothing
  function act(b) {
    const a = b.dataset.act, s = UI.sel;
    if (a === 'sel') return select({ k: b.dataset.k, id: b.dataset.id });
    if (a === 'trend') { addPen(b.dataset.id); return; }
    if (a === 'send') { const r = PL.dispatch(b.dataset.f); if (r) toast(r); renderCrew(); renderFP(true); return; }
    if (!s) return;
    if (s.k === 'ctl') {
      const c = S().ctl[s.id], t = S().tags[c.pv];
      if (a === 'mode') { if (c.lock) { heldMsg(c); return; } PL.setMode(c.id, b.dataset.m); if (b.dataset.m !== 'MAN' && c.id === 'FIC-504') c.op = S().vlv['FV-503'].pos; }
      if (a === 'sp') { const v = num('fpSp'); if (v == null) toast(`Type a number for the setpoint, from ${t.lo} to ${t.hi} ${t.eu}.`); if (v != null && !spHeld(c)) { c.sp = PL.clamp(v, t.lo, t.hi); PL.log('op', `${c.id} setpoint ${c.sp}`); if (c.sp !== v) toast(`${c.id} setpoint limited to ${c.sp} ${t.eu}. Its range is ${t.lo} to ${t.hi}.`); } }
      if (a === 'op') { const v = num('fpOp'); if (v == null) toast('Type a number for the output, from 0 to 100 %.'); if (v != null) { c.op = PL.clamp(v, 0, 100); PL.log('op', `${c.id} output ${c.op} %`); if (c.lock) heldMsg(c); else if (c.op !== v) toast(`${c.id} output limited to ${c.op} %.`); } }
      if (a === 'nud') { const d = +b.dataset.d; if (b.dataset.w === 'sp' && !spHeld(c)) c.sp = PL.clamp(nextSp(c.sp, d, t), t.lo, t.hi); if (b.dataset.w === 'op') { c.op = PL.clamp(c.op + d, 0, 100); if (c.lock) heldMsg(c); } clearTimeout(UI.opT); const w = b.dataset.w, now = S(); UI.opT = setTimeout(() => { if (S() === now) PL.log('op', w === 'op' ? `${c.id} output ${c.op.toFixed(0)} %` : `${c.id} setpoint ${c.sp.toFixed(t.dec)}`); }, 900); }
      if (a === 'tune') { const kp = num('fpKp'), ti = num('fpTi'), td = num('fpTd'); if (!(kp > 0 && ti > 0 && td != null && td >= 0)) { toast('Kp and Ti must be numbers above 0, and Td 0 or more. The tuning is unchanged.'); renderFP(true); return; } if (kp > 0) c.kp = kp; if (ti > 0) c.ti = ti; if (td != null && td >= 0) c.td = td; c.e1 = null; PL.log('op', `${c.id} tuning Kp ${c.kp} Ti ${c.ti} Td ${c.td}`); toast(`${c.id} tuning: Kp ${c.kp}, Ti ${c.ti} s, Td ${c.td} s`); }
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
    if (s.k === 'vlv' && window.StormUI && StormUI.cuts(s.id, a === 'close' ? 0 : a === 'vset' ? S().vlv[s.id].cmd + +b.dataset.d : 100)) { StormUI.askCut(); return; } // drill pipe in the bore: ask first
    if (s.k === 'vlv' && a === 'vset') { const v = S().vlv[s.id]; v.cmd = PL.clamp(Math.round(v.cmd) + +b.dataset.d, 0, 100); clearTimeout(UI.opT); const now = S(); UI.opT = setTimeout(() => { if (S() === now) PL.log('op', `${v.id} set to ${v.cmd} %`); }, 900); }
    if (s.k === 'vlv') { const v = S().vlv[s.id]; if (a === 'open' && v.why) { toast(`${v.id} is held shut: ${v.why}`); return; } if (a === 'open') { v.cmd = 100; PL.log('op', `${v.id} open command`); } if (a === 'close') { v.cmd = 0; PL.log('op', `${v.id} close command`); } }
    if (a === 'eqa') { const q = S().eq[b.dataset.eq || s.id]; const x = PL.U[q.unit].eqActions[q.id][+b.dataset.i], n = S().log.length, r = x.fn(S()); if (S().log.length === n) PL.log('op', x.label); toast(r); }
    renderFP(true); updScreen();
  }
  $('fp').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b); });
  $('fp').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const m = { fpSp: 'sp', fpOp: 'op', fpKp: 'tune', fpTi: 'tune', fpTd: 'tune' }[e.target.id]; const b = $('fp').querySelector(`[data-act="${m}"]`); if (b) act(b); } });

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
  $('trAck').onclick = ackEm;
  $('alist').addEventListener('click', e => {
    const b = e.target.closest('[data-ack]'); if (b) { PL.ack(b.dataset.ack); renderAlarms(); return; }
    const r = e.target.closest('[data-key]'); if (!r) return; const a = S().alarms[r.dataset.key]; if (!a) return;
    const ids = Schem.almIds(a, r.dataset.key); // a trip of a machine has no reading of its own: the machine stands in a list or in the text
    if (PH()) { // phone: to the drawing, with the reading or the machine that alarms in the picture and glowing
      $('cbar').querySelector('[data-cb="board"]').click(); { const to = PL.U[a.unit] ? a.unit : 'ov'; if (to !== UI.unit) setUnit(to); } // an alarm of the whole site belongs to the site screen
      if (ids.length) setTimeout(() => { const id = ids.find(tagEl) || ids[0]; focusTag(id, true, true); glow(id); }, 120); return;
    }
    if (a.unit && PL.U[a.unit] && a.unit !== UI.unit) setUnit(a.unit);
    if (a.tag) select({ k: 'tag', id: a.tag }); else if (a.pump) select({ k: 'pmp', id: a.pump }); else { const id = ids.find(k => S().eq[k]); if (id) select({ k: 'eq', id }); }
  });
  // phone: the machine of the last trip on this screen, and the drawing goes there unless the player has moved it
  function tripAt() { for (const a of Object.values(S().alarms).filter(a => a.active && !a.acked && a.prio === 1 && !a.tag && a.unit === UI.unit).sort((a, b) => a.t - b.t)) { const id = Schem.almIds(a, a.key).find(tagEl); if (id) return id; } return null; } // the trip it began with
  function inView(sv, id, low) { const v = sv.viewBox.baseVal; return [...sv.querySelectorAll(`.hot[data-id="${id}"]:not(.egr)`)].every(e => { const b = svBox(sv, e); return b.x > v.x && b.x + b.width < v.x + v.width && b.y > v.y && b.y + b.height < v.y + v.height * low; }); } // low: the button row stands over the lowest part
  const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], edges = b => [b.x, b.y, b.x + b.width, b.y + b.height];
  const zoomFor = (b, s, q) => Math.min(s, 950 / (b[2] - b[0] + 6), 890 * q.height / q.width / (b[3] - b[1] + 4)); // the closest zoom that still holds this box
  function loopBox(sv, el) { // a reading; or a controller with the valve it moves, when the two stand near each other
    const a = edges(svBox(sv, el)); if (!el.dataset.c) return a; let b = a; sv.querySelectorAll(`.hot[data-id="${el.dataset.id}"]:not(.val):not(.egr)`).forEach(e => { b = join(b, edges(svBox(sv, e))); }); return b[2] - b[0] < 280 && b[3] - b[1] < 220 ? b : a;
  }
  function upsetView(id, now) { // phone: after a trip the picture holds the machine, the readings in alarm near it and the loops that work on it, as far as they fit. The view that is up stays when it shows all that
    const sv = $('screen').querySelector('svg.sch'), q = sv.getBoundingClientRect(); if (!q.width) return false; const m = sv.querySelector(`.hot[data-id="${id}"]:not(.egr):not(.val)`) || tagEl(id); if (!m) return false; if (now && inView(sv, id, 1)) return false; Schem.trim(sv, false);
    const s = LS() ? PL.clamp(890 / q.width, 1.1, 2.6) : Math.min(2.45, 11.4 / (13 * q.width / 1000)), lo = s * 0.88, w = 1000 / (lo + 0.02) * 0.956 - 8, h = 1000 / (lo + 0.02) * q.height / q.width * 0.9, M = edges(svBox(sv, m)); if (M[3] - M[1] > h) M[3] = M[1] + Math.min(h, 170);
    const gap = b => Math.max(0, b[0] - M[2], M[0] - b[2]) + Math.max(0, b[1] - M[3], M[1] - b[3]); let n = M;
    [...sv.querySelectorAll('.val')].map(e => { const b = loopBox(sv, e), al = /\ba[123]\b/.test(e.getAttribute('class')); return { b, d: gap(b) * (al ? 0.5 : 1), al, c: !!e.dataset.c }; }).filter(k => k.al ? k.d < 170 : k.c && k.d < 190).sort((a, b) => b.al - a.al || a.d - b.d).forEach(k => { const u = join(n, k.b); if (u[2] - u[0] <= w && u[3] - u[1] <= h) n = u; });
    const v = sv.viewBox.baseVal, H = v.width * q.height / q.width, y = v.y + v.height / 2 - H / 2; if (!now && n[0] > v.x + 6 && n[2] < v.x + v.width - 6 && n[1] > y + 8 && n[3] < y + H - 6) { applyZ(); return true; }
    const k = bestView(sv, zoomFor(n, s, q), lo, { x: n[0], y: n[1], width: n[2] - n[0], height: n[3] - n[1] }, 400); if (!k) { focusTag(id, true, true); return true; } Z.s = k.s; Z.cx = k.cx; Z.cy = k.cy; applyZ(); return true;
  }
  function follow(id) { const sv = $('screen').querySelector('svg.sch'), A = Z.au; if (!PH() || !sv || UI.sel || !A || Math.abs(A.cx - Z.cx) + Math.abs(A.cy - Z.cy) > 2 || Math.abs(A.s - Z.s) > 0.01) return; if (!upsetView(id, 1)) return; Z.au = { cx: Z.cx, cy: Z.cy, s: Z.s, f: A.f }; }
  function glow(id) { const n = tagEl(id); if (n) { const L = n.matches('.val') ? [n] : n.closest('svg').querySelectorAll(`.hot[data-id="${id}"]:not(.val):not(.egr)`); L.forEach(e => e.classList.add('gfl')); setTimeout(() => L.forEach(e => e.classList.remove('gfl')), 6000); } }
  PL.on('alarm', a => { almDirty = true; if (a && a.prio === 1 && !a.tag && a.unit === UI.unit && UI.view !== 'list') setTimeout(() => { const id = Schem.almIds(a, a.key).find(tagEl); if (id) { follow(tripAt() || id); glow(id); } }, 60); }); // a machine that trips on the screen in view glows for a moment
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
  function timeAxis(x, L, w, T, h, H, n, maxT, nowLab, at) {
    const steps = [30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200]; const st = steps.find(q => n / q <= maxT) || 7200;
    for (let a = 0; a <= n + 0.01; a += st) { const xx = L + w * (1 - a / n); x.beginPath(); x.moveTo(xx, T); x.lineTo(xx, T + h); x.stroke(); x.textAlign = a === 0 ? 'right' : xx - L < 30 ? 'left' : 'center'; const lab = a === 0 ? nowLab : a % 60 ? `−${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}` : `−${a / 60} min`; if (at != null && Math.abs(xx + (a === 0 ? -16 : xx - L < 30 ? 24 : 0) - at) < 66) continue; x.fillText(lab, xx, H - 6); }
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
      if (window.Duel) { x.globalAlpha = 0.45; draw(Duel.ghost(id, n, null, rl, rh), []); x.globalAlpha = 1; } // the run you race
      if (window.Rewind) Rewind.ghost(x, id, n, sc, L, w);
      draw(ys, []);
      if (CL) { x.font = '600 11px IBM Plex Mono, monospace'; x.textAlign = 'left'; const lb = id + ' ' + t.eu, tw = x.measureText(lb).width; x.fillStyle = 'rgba(10,18,36,.88)'; x.fillRect(L + 4, bT + 1, tw + 8, 15); x.fillStyle = PEN[i]; x.fillText(lb, L + 8, bT + 12); x.font = '11px IBM Plex Mono, monospace'; }
      const lab = $('pens').querySelector(`[data-pv="${i}"]`); if (lab) { const v = ci != null ? ys[ci] : t.v; lab.textContent = isNaN(v) ? '--' : `${v.toFixed(t.dec)} ${t.eu}`; }
    });
    if (ci != null) { const xx = L + w * ci / (n - 1); x.strokeStyle = ink; x.lineWidth = 1; x.beginPath(); x.moveTo(xx, T); x.lineTo(xx, T + h); x.stroke(); x.textAlign = 'left'; x.fillStyle = ink; x.fillText(PL.clock(S().t - n + 1 + ci), Math.min(xx + 4, W - 70), T + 12); }
  }
  new ResizeObserver(drawTrend).observe(cv);

  // ---------- assignments ----------
  let afl = 'all';
  const short = t => { const L = t.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*\s*/g) || [t]; let a = L[0], i = 1, z = ''; for (; i < L.length && (a + z + L[i]).length <= 170; i++) z += L[i]; return `${esc(a.trim())}${z ? `<span class="b2"> ${esc(z.trim())}</span>` : ''}`; }; // whole sentences only: the full brief opens with the shift
  function renderAssign() {
    const best = store.get('best', {}), weak = store.get('weak', {});
    { const played = SCN.filter(x => best[x.id] != null), pts = played.reduce((a, x) => a + best[x.id], 0), pc = pts / (SCN.length * 100), clean = played.filter(x => best[x.id] >= 90).length;
      const ranks = [[0, 1, 'Trainee operator'], [0.15, 2, 'Console operator'], [0.35, 3, 'Panel operator'], [0.6, 4, 'Senior panel operator'], [0.85, 5, 'Shift supervisor']]; const rk = ranks.filter(r => pc >= r[0]).pop(), nx = ranks.find(r => r[0] > pc);
      $('aprog').innerHTML = `<span class="rank" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M24 3 42 10v13c0 11-8 19-18 22C14 42 6 34 6 23V10z" fill="#1b2a44" stroke="#ff8a3d" stroke-width="2.5"/>${[...Array(5)].map((_, i) => `<rect x="${12 + i * 5}" y="${30 - i * 3.5}" width="3.4" height="${6 + i * 3.5}" rx="1" fill="${i < rk[1] ? '#ff8a3d' : '#34476a'}"/>`).join('')}</svg></span><h3>${rk[2]}</h3><div class="bar" role="progressbar" aria-valuenow="${Math.round(pc * 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${(pc * 100).toFixed(1)}%"></i></div><p class="rstats"><span><b>${played.length}/${SCN.length}</b> played</span><span><b>${clean}</b> clean shifts</span><span><b>${Math.round(pts)}/${SCN.length * 100}</b> points</span></p><p class="rnext">${nx ? `${Math.ceil(nx[0] * SCN.length * 100 - pts)} points to ${nx[2]}` : 'Top rank reached'}</p>`; }
    const todo = SCN.filter(x => !(best[x.id] >= 65)).length; if (afl === 'todo' && !todo) afl = 'all';
    const cats = [['all', 'All'], ...(todo && todo < SCN.length ? [['todo', `Not passed yet (${todo})`]] : []), ['board', 'Board scenarios'], ...PL.UNITS.map(u => [u.id, u.tab || u.name]), ['ov', 'Whole site']];
    $('afilter').innerHTML = `<div class="fpr"><button class="blue" data-free="0">▶ Free play</button><button class="blue" data-free="1">▶ <span class="dl">Free play with random faults</span><span class="pl">Random faults</span></button></div><span class="fsep" aria-hidden="true"></span><div class="fch">` + cats.map(([k, n]) => `<button data-f="${k}" aria-pressed="${afl === k}">${n}</button>`).join('') + '</div>';
    $('acards').innerHTML = SCN.filter(s => afl === 'all' || (afl === 'todo' ? !(best[s.id] >= 65) : afl === 'board' ? s.board : s.unit === afl)).map(s => { const u = PL.U[s.unit]; const b = best[s.id]; return `<article class="acard pc" style="--c:${u ? u.hue : '#ff8a3d'}"><div class="apic"><img src="${pic(s.id, 'asg')}" alt="" loading="lazy" draggable="false"><span>${u ? u.name : 'Whole site'}</span>${b != null ? `<b title="Best score" class="${b >= 90 ? 'cl' : b >= 65 ? 'ok' : 'no'}">${b}</b>` : ''}</div><div class="abody"><small class="aun">${u ? u.name : 'Whole site'}</small><div class="meta"><span class="dots" aria-label="Difficulty ${s.level} of 3">${'●'.repeat(s.level)}${'○'.repeat(3 - s.level)}</span><span>${s.board ? '<b class="kbd">Board scenario</b>' : s.guided ? 'Guided' : 'Control room'}</span><span>${Math.round(s.limit / 60)} min</span></div><h3>${esc(s.title)}</h3><p>${short(s.brief)}</p><div class="row arow"><span class="meta">${b != null ? `<span class="best ${b >= 90 ? 'cl' : b >= 65 ? 'ok' : 'no'}">${b >= 90 ? 'Clean shift' : b >= 65 ? 'Passed' : `${65 - b} short of a pass`}</span>${weak[s.id] ? `<span>Work on: ${weak[s.id].toLowerCase()}</span>` : ''}` : '<span>Not played yet</span>'}</span><button class="blue" data-start="${s.id}">${b == null ? 'Start' : b >= 65 ? 'Play again' : 'Try again'}</button></div></div></article>`; }).join('');
    document.dispatchEvent(new CustomEvent('arena:assign', { detail: { filter: afl } }));
  }
  $('afilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { afl = b.dataset.f; renderAssign(); return; } const f = e.target.closest('[data-free]'); if (f) freePlay(f.dataset.free === '1'); });
  $('acards').addEventListener('click', e => { const b = e.target.closest('[data-start]'); if (b) startScn(SCN.find(s => s.id === b.dataset.start)); });

  function afterReset(unit) { logN = -1; UI.sel = null; S().speed = 1; updSpeed(); renderTabs(); setUnit(unit); renderFP(true); renderAlarms(); location.hash = 'control'; renderScreen(); }
  function freePlay(random) {
    if (MIR) { Screens.start(null, random); return; } if (watching()) return;
    document.dispatchEvent(new CustomEvent('arena:end'));
    UI.run = null; UI.scnFocus = null; UI.random = random; PL.reset({}); UI.nextFault = 900 + Math.random() * 900; renderScn(); afterReset('ov');
    toast(random ? 'Free play: faults will strike at random. Nobody will tell you where.' : 'Free play: the site is lined out and steady.');
  }
  const watching = () => window.CREW && CREW.role === 'instructor' && !toast('This window watches the operator. Start a shift in the operator window.');
  function startScn(def, early, sure) { if (MIR) { Screens.start(def); return; } if (watching()) return; // early: only when a saved shift is brought back; sure: the player has agreed to end the shift that is open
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
    if (r.practice && window.Rewind) { Rewind.finish(r); return; } // engine/rewind.js: practice is never stored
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
  function zDesk(sc, z, sv) { // wide screen: the drawing gets the full width and the zoom buttons stand in a free corner; only without one they take a strip on the left
    sc.classList.remove('zside'); delete z.dataset.at; if (innerWidth <= 1000) return; const S0 = sc.getBoundingClientRect(), b = z.getBoundingClientRect(), M = sv.getScreenCTM(); if (!S0.width || !M) return;
    const T = [...sv.querySelectorAll('[data-id],text,.ngrp rect,.go rect')].map(e => e.getBoundingClientRect()).filter(q => q.width > 4 && q.width < S0.width * 0.6), on = (x0, y0, x1, y1) => T.some(q => q.right > x0 - 5 && q.left < x1 + 5 && q.bottom > y0 - 5 && q.top < y1 + 5) || PL.U[UI.unit].g.some(e => e[0] === 'L' && Schem.P2(e[1]).some((p, i, a) => { if (!i) return false; const [q, r] = [a[i - 1], p].map(k => [k[0] * M.a + M.e, k[1] * M.d + M.f]); return Math.max(q[0], r[0]) > x0 && Math.min(q[0], r[0]) < x1 && Math.max(q[1], r[1]) > y0 && Math.min(q[1], r[1]) < y1; }));
    for (const c of ['bl', 'br', 'tl', 'tr']) { const x = c[1] === 'l' ? S0.left + 8 : S0.right - 8 - b.width, y = c[0] === 'b' ? S0.bottom - 8 - b.height : S0.top + 8; if (!on(x, y, x + b.width, y + b.height)) { if (c !== 'bl') z.dataset.at = c; return; } }
    sc.classList.add('zside');
  }
  function zCorner() { const sc = $('screen'), z = sc.querySelector('.zctl'), sv = sc.querySelector('svg.sch'); if (z && sv && !PH()) zDesk(sc, z, sv); } // on a phone on its side they have a strip of their own at the right edge (polish.css)
  // phone: straight to the graph of this screen (the map of weight against speed, the power-flow map); a second press goes back to the machine
  const graphScale = (b, q) => PL.clamp(Math.min(1000 / (b[2] + 20), 1000 * q.height / q.width / (b[3] + 20)), 1.05, 2.45), onGraph = (b, q) => Math.abs(Z.cx - b[0] - b[2] / 2) < 30 && Math.abs(Z.cy - b[1] - b[3] / 2) < 160 && Math.abs(Z.s - graphScale(b, q)) < 0.05;
  function graphView(stay) { const b = PL.U[UI.unit]?.graph, sv = $('screen').querySelector('svg.sch'); if (!b || !sv) return false; const q = sv.getBoundingClientRect(); if (!q.width) return false; const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2, gs = graphScale(b, q); if (!stay && onGraph(b, q)) { const m = mainBox(); if (m) { Z.cx = m[0] + m[2] / 2; Z.cy = m[1] + m[3] / 2; applyZ(); } return true; } Z.s = gs; Z.cx = cx; { const v = drawBox(sv), H = 1000 * q.height / q.width / Z.s; Z.cy = PL.clamp(cy, v.y - 14 + H / 2, Math.max(v.y - 14 + H / 2, v.y + v.height + 14 - H / 2)); } applyZ(); return true; }
  function svBox(sv, e) { const b = e.getBBox(), A = sv.getScreenCTM(), B = e.getScreenCTM(), m = A && B ? A.inverse().multiply(B) : { a: 1, d: 1, e: 0, f: 0 }; return { x: b.x * m.a + m.e, y: b.y * m.d + m.f, width: b.width * m.a, height: b.height * m.d }; } // the box of a part in the units of the drawing, whatever group it stands in
  function tagEl(id) { // where a tag stands on the drawing: its own reading, the controller that shows it, or the machine
    const sv = $('screen').querySelector('svg.sch'); if (!sv) return null;
    return sv.querySelector(`.val[data-id="${id}"]`) || sv.querySelector(`.val[data-c="${id}"]`) || [...sv.querySelectorAll('.val[data-c]')].find(n => S().ctl[n.dataset.c]?.pv === id) || sv.querySelector(`.hot[data-id="${id}"]`);
  }
  function goalView() { // phone: a shift opens with the reading of its first goal in the picture, and the machine next to it if both fit
    const d = UI.run.def, sv = $('screen').querySelector('svg.sch'), q = sv.getBoundingClientRect(); if (!q.width) return false;
    const el = tagEl;
    let g = null; for (const o of d.obj || []) { for (const id of `${o.f} ${o.t}`.match(/\b[A-Z]{1,4}-\d{3}[A-Z]?\b/g) || []) if ((g = el(id))) break; if (g) break; }
    // what the player has to work first, if it is on this drawing. The goal's reading also stands in the bar above, so this one wins when they do not fit together
    let act = null; if (!d.look) for (const c of (d.run || []).flatMap(r => String(r[1] || '').split(';'))) { const id = c.trim().split(/\s+/)[1]; if (id && (act = el(id))) break; } if (!g && !act) return false;
    Schem.trim(sv, false); const box = e => loopBox(sv, e);
    const s = LS() ? PL.clamp(890 / q.width, 1.1, 2.6) : Math.min(2.45, 11.4 / (13 * q.width / 1000)), lo = s * (LS() ? 0.9 : 0.94), w = 1000 / (lo + 0.04) * 0.956 - 8, h = 1000 / (lo + 0.04) * q.height / q.width * 0.9, fits = b => b[2] - b[0] <= (d.look ? w : w * 0.82) && b[3] - b[1] <= h; // a machine at the far edge would push out what stands round the reading
    const id = d.look || shiftEq(), m = id && el(String(id).split(' ')[0]), a = box(g || act); let n = a;
    const A = act && act !== g ? box(act) : null; if (A && A[3] - A[1] > h) { const c = (A[1] + A[3]) / 2; A[1] = c - h / 2; A[3] = c + h / 2; }
    if (A) n = fits(join(a, A)) ? join(a, A) : A; else if (g && m && m !== g) { const M = box(m), y = PL.clamp((a[1] + a[3]) / 2 - 85, M[1], Math.max(M[1], M[3] - 170)), near = [M[0], y, M[2], Math.min(M[3], y + 170)]; if (fits(join(a, M))) n = join(a, M); else if (d.look) return false; else if (fits(join(a, near))) n = join(a, near); }
    const view = b => bestView(sv, zoomFor(b, LS() ? s : s + 0.1, q), lo, { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1] }, 400), P = A || a, whole = v => { const W = 500 / v.s, H = W * q.height / q.width; return P[0] >= v.cx - W && P[2] <= v.cx + W && P[1] >= v.cy - H && P[3] <= v.cy + H; };
    let k = view(n); if (k && !whole(k) && n !== P) { const v = view(P); if (v && whole(v)) k = v; } if (!k) return false; // the machine to work is never cut by the edge
    Z.s = k.s; Z.cx = k.cx; Z.cy = k.cy; applyZ(); zCorner();
    if (!UI.run.shown && g && n[0] <= a[0] && n[2] >= a[2] && n[1] <= a[1] && n[3] >= a[3]) { UI.run.shown = 1; g.classList.add('gfl'); setTimeout(() => g.classList.remove('gfl'), 4200); } return true;
  }
  function focusTag(txt, quiet, one) { // one: txt is the name of one instrument or machine, not a sentence
    { const d = UI.run && UI.run.def.steps, st = d && d[UI.run.step]; if (st && st.key && st.t === txt && UI.view !== 'list') { const n = $('screen').querySelector('svg.sch ' + st.key); if (n) { $('screen').querySelectorAll('.tgt').forEach(e => e.classList.remove('tgt')); n.classList.add('tgt'); if (PH()) { graphView(true); zCorner(); } return; } } } // a step about a graph, not about one instrument
    if (UI.view === 'list' && UI.unit !== 'ov') { const r = String(txt || '').split(/\s+/).map(k => $('screen').querySelector(`.ulist [data-id="${k}"]`)).find(Boolean); if (r) { if (!quiet) r.classList.add('tgt'); const sc = $('screen'), a = r.getBoundingClientRect(), b = sc.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom - 44) sc.scrollTop += a.top - b.top - b.height / 3; } return; } // quiet: bring it into view without pointing at it
    const svg = $('screen').querySelector('svg.sch'); if (!svg) return; if (Schem.trim) Schem.trim(svg, false); svg.querySelectorAll('.tgt').forEach(e => e.classList.remove('tgt'));
    const press = txt.match(/\b(?:[Tt]ap|[Cc]lick|[Oo]pen|[Pp]ress) ([A-Z]{1,4}-\d{3}[A-Z]?)\b/); // the one to press comes before the ones the step only talks about
    for (const id of one ? [txt] : (press ? [press[1]] : []).concat(txt.match(/\b[A-Z]{1,4}-\d{3}[A-Z]?\b/g) || [])) {
      const e = svg.querySelector(`.val[data-c="${id}"]`) || tagEl(id) || svg.querySelector(`[data-id="${id}"],[data-k="${id}"]`) || [...svg.querySelectorAll('text')].find(t => t.textContent.trim() === id);
      if (e && e.getBBox) { const g = e.closest('[data-id],[data-k]') || e; if (!quiet) g.classList.add('tgt'); if (PH()) { const sv = $('screen').querySelector('svg.sch'), lb = loopBox(sv, g), bb = { x: lb[0], y: lb[1], width: lb[2] - lb[0], height: lb[3] - lb[1] }; if (LS()) { const s = PL.clamp(890 / sv.getBoundingClientRect().width, 1.1, 2.6), k = bestView(sv, s, s * 0.9, bb, 400); Z.s = k ? k.s : s; Z.cx = k ? k.cx : bb.x + bb.width / 2; Z.cy = k ? k.cy : bb.y + bb.height / 2; applyZ(); zCorner(); return; } let pick = null; const sT = Math.min(2.45, 11.4 / (13 * sv.getBoundingClientRect().width / 1000)); const nb = bb.width < 200 ? { x: Math.max(6, bb.x - 34), y: bb.y, width: bb.width + 68, height: bb.height } : bb; { const top = bb.height > 150 ? { x: nb.x, y: Math.max(bb.y - 26, 0), width: nb.width, height: 170 } : nb; pick = bestView(sv, sT + 0.1, sT * 0.94, top, 400); } if (!pick) pick = { s: sT, cx: bestCx(sv, sT, nb).cx }; Z.s = pick.s; Z.cx = pick.cx; { const q = sv.getBoundingClientRect(), h = 1000 / Z.s * q.height / q.width; Z.cy = pick.cy || Math.min((bb.y + bb.height / 2) * 0.5 + 280 * 0.5, bb.y - 44 + h / 2); } applyZ(); /* the top of the machine stays in the picture */ } else if (Z.s > 1.01) { const bb = g.getBBox(), w = 1000 / Z.s, tx = bb.x + bb.width / 2; Z.cx = Math.max(w / 2, Math.min(tx, tx - w * 0.3)); if (tx + 60 > Z.cx + w / 2) Z.cx = tx + 60 - w / 2; Z.cy = (bb.y + bb.height / 2) * 0.5 + 280 * 0.5; applyZ(); } return; }
    }
  }
  function fitScreen() { // phone: the unit screen takes all the height between the bars and the bottom menu
    if (!PH()) return; const dk = window.Screens && Screens.height ? Screens.height() : 0, e = $('screen'), y = Math.round(e.getBoundingClientRect().top + scrollY); if (!e.offsetParent || y === UI.fitY && innerHeight - dk === UI.fitH) return;
    const sv = e.querySelector('svg.sch'), gb = sv && PL.U[UI.unit]?.graph, gr = gb && onGraph(gb, sv.getBoundingClientRect()); // the graph stays in the picture when the bars above it grow or shrink
    UI.fitY = y; UI.fitH = innerHeight - dk; document.body.style.setProperty('--sch', (LS() ? Math.max(150, innerHeight - y) : Math.max(dk ? 200 : 270, innerHeight - y - $('cbar').offsetHeight - 6 - dk)) + 'px'); if (sv) { const A = Z.au; if (gr) graphView(true); else if (A && !UI.sel && Math.abs(A.cx - Z.cx) + Math.abs(A.cy - Z.cy) < 2 && Math.abs(A.s - Z.s) < 0.01) A.f(); /* nobody moved the picture: frame it again for the new height */ else if (UI.sel) fpView(); /* an alarm strip came or went: the open loop stays in the part you see */ else applyZ(); }
  }
  { const m = document.createElement('button'); m.id = 'hdrBtn'; m.textContent = '☰'; m.setAttribute('aria-label', 'Show or hide the site menu'); m.onclick = () => { document.body.classList.toggle('hdr'); fitScreen(); }; $('clock').before(m); let shape = `${PH()}${LS()}`; addEventListener('resize', () => { fitScreen(); const k = `${PH()}${LS()}`; if (k === shape) { if (!PH() && $('screen').querySelector('svg.sch')) { applyZ(); zCorner(); applyZ(); } return; } shape = k; setTimeout(() => { UI.fitY = -1; fitScreen(); if (document.body.dataset.view === 'control' && UI.view !== '3d') renderScreen(); lsView(); }, 80); }); /* the phone was turned: draw the board for its new shape */ setInterval(fitScreen, 1000); addEventListener('hashchange', () => { document.body.classList.remove('hdr'); setTimeout(fitScreen, 60); }); }
  { let was = 0, tm; addEventListener('dock:size', () => { if (!PH()) return; clearTimeout(tm); tm = setTimeout(() => { const h = Screens.height ? Screens.height() : 0; if (h === was) return; was = h; UI.fitY = -1; fitScreen(); if ($('v-control').classList.contains('on') && UI.view !== '3d') renderScreen(); }, 160); }); } // the pinned strip was opened, hidden or resized
  function slimScn() { $('scnBar').classList.add('slim'); fitScreen(); } // phone: a question that has been read folds to one line, so that the drawing gets the room
  function renderScn() {
    const b = $('scnBar'), r = UI.run; document.body.classList.toggle('scnrun', !!r);
    { const p = $('almPanel'), side = document.querySelector('#v-control .side'), up = r && innerWidth > 1000; if (up !== (p.parentNode === side)) up ? side.prepend(p) : document.querySelector('#v-control .bot').append(p); } // wide screen: the alarm list stands next to the board during an assignment
    if (!r) { UI.statTx = ''; b.classList.toggle('on', UI.random); b.innerHTML = UI.random ? '<h5>Free play with random faults</h5><span class="note">Faults strike every 15 to 30 simulated minutes.</span>' : ''; return; }
    const d = r.def;
    const step = d.steps && r.step < d.steps.length ? d.steps[r.step].t : null;
    b.classList.add('on'); b.classList.toggle('busy', !!Board.statusHtml(r) && !d.steps);
    if (Math.floor(S().t / 30) !== UI.crewT) { UI.crewT = Math.floor(S().t / 30); renderCrew(); }
    const nBad = r.st.filter(x => x === 'bad').length, toGo = d.obj.filter((o, i) => o.k === 'reach' ? r.st[i] !== 'ok' : o.k === 'end' && !o.f(S())).length, stat = Board.statusHtml(r), al = UI.top;
    b.classList.toggle('al', !!al); b.classList.toggle('gd', !!d.steps); b.classList.toggle('ask', !!stat);
    const left = PL.clock(Math.max(0, d.limit - S().t)).replace(/^00:/, '');
    const html = `<div class="sco"><div class="sct"><h5>${esc(d.title)}</h5>${al ? `<button class="sca${al.un ? ' un' : ''}${al.prio === 1 ? '' : ' p2'}" data-sc="alm"><b>${al.n}</b><span>${esc(al.desc)}</span></button>` : ''}<button class="scx" data-sc="tog" aria-expanded="${b.classList.contains('open')}"><i class="gdots" aria-hidden="true">${d.obj.map((o, i) => `<u class="${r.st[i] === 'bad' ? 'bad' : r.st[i] === 'ok' || o.k === 'keep' || o.k === 'end' && o.f(S()) ? 'ok' : ''}"></u>`).join('')}</i>${nBad ? `${nBad} goal${nBad > 1 ? 's' : ''} lost` : toGo ? `${toGo} goal${toGo > 1 ? 's' : ''} to go` : d.obj.some(o => o.k !== 'keep') ? 'On target' : 'Limits holding'}</button><span class="tm tmp" title="Time left">${left}</span></div><div class="scdd"><ul>${d.obj.map((o, i) => `<li class="${r.st[i] === 'ok' ? 'ok' : r.st[i] === 'bad' ? 'bad' : o.k === 'keep' || o.k === 'end' && o.f(S()) ? 'hold' : ''}">${esc(o.t)}${o.k === 'end' && !/at the end/i.test(o.t) ? ' (at the end)' : ''}</li>`).join('')}</ul><p class="scbr">${esc(d.brief)}</p></div></div>
      ${window.StormUI ? StormUI.bar() : ''}<div class="hint${step ? ' stp' : ''}">${step ? `<b>Step ${r.step + 1} of ${d.steps.length}:</b> ${esc(TOUCH ? step.replace(/\bclick/g, 'tap').replace(/\bClick/g, 'Tap') : step)}` : d.steps ? '<b>All steps done.</b>' : r.hint ? `<b>Hint:</b> ${esc(d.hint)}` : `<b>Brief:</b> ${esc(d.brief)}`}</div>
      ${stat ? `<div class="bst">${stat}</div>` : ''}<div class="bwr">${r.done ? '' : Board.watchHtml(r).replace(/(<span data-bw="[^"]+">)[^<]*/g, '$1')}</div>
      <div class="scr"><span class="tm">${left}</span><span class="note">time left</span><div style="display:flex;gap:6px">${!d.steps && d.hint && !r.hint ? '<button data-sc="hint">Hint (−5)</button>' : ''}<button data-sc="end" class="${r.done ? 'pri' : 'ghost'}">${r.done ? 'Show result' : 'Finish now'}</button></div></div>`;
    const tm = left;
    const key = html.split(tm).join('');
    if ((step || null) !== (UI.scnFocus || null)) { const adv = UI.scnFocus != null; UI.scnFocus = step; if (adv && PH()) document.body.classList.remove('fpopen'); if (step) setTimeout(() => focusTag(step), 50); else $('screen').querySelectorAll('.tgt').forEach(e => e.classList.remove('tgt')); }
    if (key !== UI.scnKey) { UI.scnKey = key; b.innerHTML = html; } else b.querySelectorAll('.tm').forEach(t => t.textContent = tm);
    if (stat !== UI.statTx) { UI.statTx = stat; UI.statAt = performance.now(); } b.classList.toggle('slim', performance.now() - UI.statAt > 9000);
    b.querySelectorAll('[data-bw]').forEach(e => { const t = S().tags[e.dataset.bw]; if (t) e.textContent = fixd(t.v, t.dec); });
    { let m = ''; if (PH() && !LS() && !b.classList.contains('open')) { const h = b.offsetHeight; if (!b.classList.contains('ask')) { if (!b.classList.contains('slim')) UI.barH = h; } else if (UI.barH && h > UI.barH && h - UI.barH < 34) m = `${UI.barH - h}px`; } if (b.style.marginBottom !== m) b.style.marginBottom = m; document.body.classList.toggle('scnover', !!m); } // a longer question lies over the edge of the drawing instead of pushing it down under a finger
    if (window.StormUI) StormUI.tick(); fitScreen();
  }
  document.addEventListener('click', e => { const b = $('scnBar'); if (innerWidth > 700 && !LS() && b.classList.contains('open') && !e.target.closest('.sco')) { b.classList.remove('open'); UI.scnKey = null; renderScn(); } }); // on a computer the goals hang under the title until the next click
  $('scnBar').addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (!b) return; if (b.dataset.sc === 'call') { openDecision(+b.dataset.i); return; } if (b.dataset.sc === 'tag') { const t = S().tags[b.dataset.id], c = Object.values(S().ctl).find(q => q.pv === t.id); if (t.unit && t.unit !== UI.unit && PL.U[t.unit]) setUnit(t.unit); select(c ? { k: 'ctl', id: c.id } : { k: 'tag', id: t.id }); return; } if (b.dataset.sc === 'alm') { $('abGo').click(); return; } if (b.dataset.sc === 'tog') { $('scnBar').classList.toggle('open'); UI.scnKey = null; renderScn(); return; } if (b.dataset.sc === 'hint') { UI.run.hint = true; renderScn(); } if (b.dataset.sc === 'end') { if (!UI.run.done && !b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Yes, finish'; b.classList.add('arm'); setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = 'Finish now'; b.classList.remove('arm'); } }, 3000); return; } if (UI.run.done) { UI.run.done = false; } finishScn(); } });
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
  const trSave = () => store.set('trends', { charts: TR.charts, stars: TR.stars, meta: TR.meta, win: TR.win, preset: TR.preset, lanes: TR.lanes, v3: 1 });
  TR.solo = {}; TR.hold = null; // a pen shown on its own, for each chart; the moment the reading line is held at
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
  // two pens on one chart never share a colour, unless the operator picked them
  const HUE = { '#7aa8ff': '#5b9cff', '#f0a6ff': '#d27cff', '#ff6b4a': '#ff8a3d', '#9bdc5a': '#3ecf6e' };
  function trHues(c) { const used = new Set(); for (const id of c) { const m = pm(id); let k = HUE[m.color] || m.color; if (used.has(k) && !m.own) { const n = TPAL.slice(0, 8).find(q => !used.has(q)); if (n) m.color = k = n; } used.add(k); } }
  function renderTrends() {
    const P = presets(); TR.charts.forEach(trHues);
    $('trPreset').innerHTML = Object.keys(P).map(k => `<option ${k === TR.preset ? 'selected' : ''}>${esc(k)}</option>`).join('');
    $('trWin').innerHTML = [[300, '5 min'], [900, '15 min'], [1800, '30 min'], [3600, '60 min']].map(([w, l]) => `<button data-w="${w}" aria-pressed="${TR.win === w}">${l}</button>`).join('');
    $('trSpeed').innerHTML = SPEEDS.map(v => `<button data-s="${v}" aria-pressed="${S().speed === v}">${v}×</button>`).join('');
    $('trFreeze').textContent = TR.frozen != null ? 'Back to live' : 'Freeze'; $('trFreeze').setAttribute('aria-pressed', TR.frozen != null);
    const total = TR.charts.reduce((a, c) => a + c.length, 0);
    if (!(UI.trTab < TR.charts.length)) UI.trTab = 0;
    $('trCharts').innerHTML = (TR.charts.length > 1 ? `<div class="trtabs" role="tablist">${TR.charts.map((c, ci) => `<button role="tab" data-tct="${ci}" aria-selected="${ci === UI.trTab}">Chart ${ci + 1}<small>${c.length}</small></button>`).join('')}</div>` : '') + TR.charts.map((c, ci) => `<div class="panel tr-c${ci === UI.trTab ? ' on' : ''}" data-ci="${ci}"><h4><span>Chart ${ci + 1}<small>${c.length} pen${c.length === 1 ? '' : 's'}${ci === 0 ? `<i class="nph"> · ${total} in all</i>` : ''}</small></span><span style="display:flex;gap:6px"><button data-tlane="${ci}" aria-pressed="${laneOn(ci)}" title="One band per pen, each with its own scale">Lanes</button>${c.length ? `<button data-scr="pin" data-p="trend:${c.join(',')}" title="Keep this chart at the bottom of every page"><span>Pin</span></button><button class="ib onlymain" data-scr="win" data-p="chart:${c.join(',')}" title="Second screen" aria-label="Chart ${ci + 1} on a second screen"><svg viewBox="0 0 20 20" class="sic" aria-hidden="true"><path d="M2 3.5h11v8H2zM5.5 14.5h4M7.5 11.5v3M15 7.5h3v8.5H8.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg></button>` : ''}${c.length ? `<button class="nph" data-tcsv="${ci}" title="Save the numbers in view as a table (CSV)">CSV</button>` : ''}<button data-tdel="${ci}" aria-label="Remove chart ${ci + 1}">Remove</button></span></h4>${c.length ? `<div class="trrd" data-rd="${ci}"></div>` : ''}<canvas data-cv="${ci}"></canvas><div class="trev" data-ev="${ci}" hidden></div><div class="flegend"><span><b style="background:#4f9dff">O</b>operator</span><span><b style="background:#7fe0a8">F</b>field</span><span><b style="background:#c3cbd8">S</b>auto</span><span><b style="background:#f2a000">A</b>alarm</span><span><b style="background:#e0201b">T</b>trip</span><em>Tap a flag to see what happened</em></div>
      <div class="pchips">${c.map(id => { const t = S().tags[id], m = pm(id); return `<button class="pen${m.hide ? ' off' : ''}" data-pen="${id}" data-ci="${ci}" aria-pressed="false" aria-label="Show ${id} on its own"><i style="background:${m.color}"></i><code><span class="st${TR.stars.includes(id) ? ' on' : ''}" data-star="${id}" role="button" aria-label="${TR.stars.includes(id) ? 'Unpin' : 'Pin'} ${id}">${TR.stars.includes(id) ? '★' : '☆'}</span>${id}</code><b data-tv="${id}">--</b><span>${esc(t.desc)}</span><small data-tmm="${id}">--</small></button>`; }).join('')}<button class="addpen" data-tadd="${ci}">+ Add pens</button></div></div>`).join('') || '<div class="empty">No charts yet. Press New chart to start.</div>';
    updTrends(true); if (window.Screens && Screens.marks) Screens.marks();
  }
  function laneOn(ci) { if (TR.lanes && TR.lanes[ci] != null) return TR.lanes[ci]; const ids = (TR.charts[ci] || []).filter(id => !pm(id).hide && S().tags[id]); return ids.length > 2; } // three pens or more: one band each, so no line hides another
  function trDraw(cv, ids, opt) { // opt: a pinned chart, live, with its own window and height
    const fz = opt ? null : TR.frozen, cur = opt ? opt.cur : TR.cursor, lanes = opt ? opt.lanes : laneOn(+cv.dataset.cv), vis = ids.filter(id => !pm(id).hide), NL = Math.max(1, vis.length), solo = !opt && vis.includes(TR.solo[cv.dataset.cv]) ? TR.solo[cv.dataset.cv] : null;
    if (!opt) { const low = PH() && innerHeight <= 520, want = low && solo ? Math.max(210, innerHeight - 146) : low && lanes ? 50 + NL * 46 : lanes ? Math.max(solo ? 300 : 260, Math.min(solo ? 420 : 900, 50 + NL * (PH() ? 64 : 66))) : solo ? 320 : 0; const was = cv.style.height ? parseInt(cv.style.height) : 0; if (want && was !== want) cv.style.height = want + 'px'; else if (!want && was) cv.style.height = ''; }
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    const dpr = Math.min(2, devicePixelRatio); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = '#0a111e'; x.fillRect(0, 0, W, H);
    const L = 56, Rr = 52, T = 10, B = 40, w = W - L - Rr, h = H - T - B, n = opt ? opt.win : TR.win, end = fz ?? S().hi, tEnd = fz != null ? TR.frozenT : S().t;
    x.strokeStyle = 'rgba(140,160,190,.22)'; x.lineWidth = 1; x.font = '11px IBM Plex Mono, monospace';
    for (let i = 0; i <= 4; i += lanes || solo ? 4 : 1) { const y = T + h * i / 4; x.beginPath(); x.moveTo(L, y); x.lineTo(L + w, y); x.stroke(); } // in lanes only the frame: other lines would cut through the bands
    x.fillStyle = '#9fb0c8';
    const hd = !opt && TR.hold != null ? Math.round(n - 1 - (tEnd - TR.hold)) : null, ci = hd != null ? (hd >= 0 && hd < n ? hd : null) : cur != null ? Math.round(PL.clamp((cur * W - L) / w, 0, 1) * (n - 1)) : null;
    timeAxis(x, L, w, T, h, H, n, W < 560 ? 3 : 6, fz != null ? 'freeze' : 'now', ci != null ? L + w * ci / (n - 1) : null);
    cv._at = ci != null ? tEnd - (n - 1 - ci) : null; cv._g = { L, w, n, tEnd }; if (solo) return trLoop(cv, x, { W, H, L, T, w, h, n, end, tEnd, ci, fz }, ids, solo);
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
      if (window.Duel) { x.globalAlpha = 0.45; line(Duel.ghost(id, n, tEnd, lo, hi), [], 1.6); x.globalAlpha = 1; } // the run you race
      line(ys, [], 2);
      if (lanes) { x.font = '600 11.5px IBM Plex Mono, monospace'; x.textAlign = 'left'; const lb = id + ' ' + (t.eu || ''), tw = x.measureText(lb).width; x.fillStyle = 'rgba(10,18,36,.88)'; x.fillRect(L + 4, bT, tw + 8, 15); x.fillStyle = m.color; x.fillText(lb, L + 8, bT + 11.5); x.font = '11px IBM Plex Mono, monospace'; }
      { let lv = ci != null ? ys[ci] : NaN; if (ci == null) for (let k = ys.length - 1; k >= 0 && isNaN(lv); k--) lv = ys[k]; if (!isNaN(lv)) { const py = PL.clamp(sc(lv), bT + 6, bT + bH - 2), txt = fxv(fz == null && ci == null ? t.v : lv, t.dec); used.push({ py, txt, c: m.color, dot: ci != null ? sc(lv) : null }); } }
    }
    // the last value of each pen, moved apart where they would cover each other
    used.sort((p, q) => p.py - q.py); for (let i = 1; i < used.length; i++) used[i].py = Math.max(used[i].py, used[i - 1].py + 14); for (let i = used.length - 1, lim = T + h - 2; i >= 0; i--, lim -= 14) used[i].py = Math.min(used[i].py, lim);
    trFlags(x, L, w, T, h, n, tEnd, cv);
    if (ci != null) trLine(x, L + w * ci / (n - 1), T, h, H, tEnd - cv._at, L, w, used.map(u => [u.dot, u.c]));
    used.forEach(u => trTag(x, u.txt, lanes ? L + w + 3 : null, u.py, u.c, ci != null, L + w - 3));
    if (TR._ax) { x.font = '600 10.5px IBM Plex Mono, monospace'; const [la, ra] = TR._ax; const lab = (txt, col, al, px) => { x.textAlign = al; const tw = x.measureText(txt).width; x.fillStyle = 'rgba(10,18,36,.78)'; x.fillRect(al === 'left' ? px - 3 : px - tw - 3, T + 3, tw + 6, 14); x.fillStyle = col; x.fillText(txt, px, T + 14); }; if (la) lab('◂ ' + la[0] + ' scale', la[1], 'left', L + 6); if (ra) lab(ra[0] + ' scale ▸', ra[1], 'right', L + w - 6); TR._ax = null; x.font = '11px IBM Plex Mono, monospace'; }
    if (fz != null && !opt) trFrozen(x, L + w, lanes ? T : T + 18);
  }
  const trFrozen = (x, r, T) => { x.font = '600 11px IBM Plex Mono, monospace'; x.textAlign = 'right'; x.fillStyle = '#ff8a3d'; x.fillRect(r - 52, T + 2, 50, 15); x.fillStyle = '#0a111e'; x.fillText('FROZEN', r - 7, T + 13); x.font = '11px IBM Plex Mono, monospace'; };
  const trOp = id => /^#(ff8a3d|e8d14a|ff6b4a)$/.test(pm(id).color) ? '#2fd0e0' : '#ffb13d'; // the output never wears the colour of its pen
  const trAgo = s => { s = Math.max(0, Math.round(s)); return s < 1 ? 'now' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} ago`; };
  // a value beside the chart: filled = now, outlined = read at the line
  function trTag(x, txt, left, y, col, read, right) { x.font = '600 11px IBM Plex Mono, monospace'; x.textAlign = 'left'; const tw = x.measureText(txt).width, px = left != null ? left : right - tw - 6; x.fillStyle = read ? '#0a111e' : col; x.fillRect(px, y - 7, tw + 6, 14); if (read) { x.strokeStyle = col; x.lineWidth = 1.2; x.strokeRect(px + .6, y - 6.4, tw + 4.8, 12.8); } x.fillStyle = read ? '#fff' : '#0a111e'; x.fillText(txt, px + 3, y + 4); x.font = '11px IBM Plex Mono, monospace'; }
  // the reading line: a dot on every pen, and how long ago it is on the time axis
  function trLine(x, xx, T, h, H, ago, L, w, dots) { x.strokeStyle = '#dbe4f2'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(xx, T); x.lineTo(xx, T + h); x.stroke(); for (const [y, c] of dots) { if (y == null || isNaN(y)) continue; x.beginPath(); x.arc(xx, y, 4, 0, 7); x.fillStyle = c; x.fill(); x.strokeStyle = '#0a111e'; x.lineWidth = 1.6; x.stroke(); } const s = trAgo(ago); x.font = '600 11.5px IBM Plex Mono, monospace'; const tw = x.measureText(s).width + 12, bx = PL.clamp(xx - tw / 2, 2, L + w + 50 - tw); x.fillStyle = '#dbe4f2'; x.fillRect(bx, H - 19, tw, 17); x.fillStyle = '#0a111e'; x.textAlign = 'left'; x.fillText(s, bx + 6, H - 6.5); x.font = '11px IBM Plex Mono, monospace'; }
  // one pen on its own, the way a loop is judged: PV against SP, and the controller output under it
  function trLoop(cv, x, g, ids, id) {
    const { W, H, L, T, w, h, n, end, tEnd, ci, fz } = g, t = S().tags[id], m = pm(id), c = ctlOfPv(id), oc = trOp(id), at = a => { const q = PL.series(a, n, end); return [q, ci != null ? q[ci] : q[q.length - 1]]; };
    for (const q of ids) { const [y, v] = at(S().tags[q].h), z = y.filter(k => !isNaN(k)), p = pm(q); p._s = z.length ? [Math.min(...z), Math.max(...z)] : null; p._c = ci != null || fz != null ? v : S().tags[q].v; }
    const [ys] = at(t.h), [sp, spv] = c ? at(c.sph) : [[], NaN], [op, opv] = c ? at(c.oph) : [[], NaN], hO = c ? Math.round(h * .26) : 0, hP = c ? h - hO - 8 : h, oT = T + hP + 8;
    let lo = m.lo, hi = m.hi; if (m.auto && m._s) { const z = sp.filter(k => !isNaN(k)); lo = Math.min(m._s[0], ...z); hi = Math.max(m._s[1], ...z); const ms = (t.hi - t.lo) * .02; if (hi - lo < ms) { const k = (hi + lo) / 2; lo = k - ms / 2; hi = k + ms / 2; } const s = hi - lo; for (const k of ['h', 'l']) { const v = t.alm && t.alm[k]; if (v != null && v > lo - s && v < hi + s) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } const pad = (hi - lo) * .1; lo -= pad; hi += pad; }
    const sc = v => T + hP * (1 - PL.clamp((v - lo) / (hi - lo || 1), 0, 1)), so = v => oT + hO * (1 - PL.clamp(v / 100, 0, 1)); const X = k => L + w * k / (n - 1);
    x.font = '11px IBM Plex Mono, monospace'; x.lineWidth = 1; { const p = (hi - lo) / 4 || 1, e = 10 ** Math.floor(Math.log10(p)), st = [1, 2, 5, 10].find(q => q * e >= p * .99) * e, nd = Math.max(0, -Math.floor(Math.log10(st) + 1e-9)); for (let v = Math.ceil(lo / st) * st; v <= hi + st * 1e-6; v += st) { const y = sc(v); x.strokeStyle = 'rgba(140,160,190,.22)'; x.beginPath(); x.moveTo(L, y); x.lineTo(L + w, y); x.stroke(); x.textAlign = 'right'; x.fillStyle = m.color; x.fillText(v.toFixed(nd).replace(/^-(0\.?0*)$/, '$1'), L - 6, PL.clamp(y + 4, T + 9, T + hP)); } }
    x.fillStyle = m.color; x.fillRect(L - 3, T, 2, hP);
    const A = t.alm || {}; x.fillStyle = 'rgba(242,160,0,.09)'; if (A.h != null && A.h < hi) x.fillRect(L, T, w, sc(A.h) - T); if (A.l != null && A.l > lo) x.fillRect(L, sc(A.l), w, T + hP - sc(A.l));
    for (const k of ['hh', 'h', 'l', 'll']) if (A[k] != null && A[k] > lo && A[k] < hi) { const y = sc(A[k]); x.strokeStyle = x.fillStyle = k.length > 1 ? '#ff6b62' : '#f2b13a'; x.setLineDash([2, 5]); x.beginPath(); x.moveTo(L, y); x.lineTo(L + w, y); x.stroke(); x.setLineDash([]); }
    const line = (a, f, col, lw, dash) => { x.strokeStyle = col; x.lineWidth = lw; x.setLineDash(dash); x.beginPath(); let on = false; a.forEach((v, k) => { if (isNaN(v)) { on = false; return; } on ? x.lineTo(X(k), f(v)) : x.moveTo(X(k), f(v)); on = true; }); x.stroke(); x.setLineDash([]); };
    if (c) { line(sp, sc, '#e6ecf7', 1.5, [6, 4]);
      x.fillStyle = 'rgba(160,180,215,.06)'; x.fillRect(L, oT, w, hO); x.strokeStyle = 'rgba(140,160,190,.3)'; x.lineWidth = 1; x.strokeRect(L, oT, w, hO); x.fillStyle = oc; x.textAlign = 'right'; x.fillText('100%', L - 6, oT + 9); x.fillText('0%', L - 6, oT + hO); x.fillRect(L - 3, oT, 2, hO); line(op, so, oc, 1.8, []); }
    line(ys, sc, m.color, 2.4, []);
    const lab = (s, col, y) => { x.font = '600 11.5px IBM Plex Mono, monospace'; x.textAlign = 'left'; const tw = x.measureText(s).width; x.fillStyle = 'rgba(10,18,36,.86)'; x.fillRect(L + 3, y, tw + 8, 15); x.fillStyle = col; x.fillText(s, L + 7, y + 11.5); x.font = '11px IBM Plex Mono, monospace'; }; lab(`${id} ${t.eu}`, m.color, T + 2); if (c) lab(`${c.id} output`, oc, oT + 2); for (const k of ['hh', 'h', 'l', 'll']) if (A[k] != null && A[k] > lo && A[k] < hi) { const tx = `${{ hh: 'High high', h: 'High', l: 'Low', ll: 'Low low' }[k]} ${A[k]}`, y = sc(A[k]), tw = x.measureText(tx).width; x.fillStyle = 'rgba(10,18,36,.86)'; x.fillRect(L + w - tw - 9, y - 7, tw + 8, 14); x.textAlign = 'right'; x.fillStyle = k.length > 1 ? '#ff8b82' : '#f2b13a'; x.fillText(tx, L + w - 5, y + 4); }
    trFlags(x, L, w, T, h, n, tEnd, cv);
    const pv = m._c, last = ci != null || fz != null, dots = [[sc(pv), m.color]]; if (ci != null) { if (c) dots.push([sc(spv), '#e6ecf7'], [so(opv), oc]); trLine(x, X(ci), T, h, H, tEnd - cv._at, L, w, dots.reverse()); }
    if (pv != null && !isNaN(pv)) { let y = PL.clamp(sc(pv), T + 7, T + hP - 7); const sv = last ? spv : c && c.sp; if (c && !isNaN(sv)) { let y2 = PL.clamp(sc(sv), T + 7, T + hP - 7); if (Math.abs(y2 - y) < 16) { const up = sv > pv; y2 = y + (up ? -16 : 16); if (y2 < T + 7) { y2 = T + 7; y = T + 23; } else if (y2 > T + hP - 7) { y2 = T + hP - 7; y = y2 - 16; } } trTag(x, sv.toFixed(t.dec), L + w + 3, y2, '#e6ecf7', true); } trTag(x, fxv(pv, t.dec), L + w + 3, y, m.color, ci != null); }
    if (c) { const o = last ? opv : c.op; if (!isNaN(o)) trTag(x, o.toFixed(0) + '%', L + w + 3, PL.clamp(so(o), oT + 7, oT + hO - 7), oc, ci != null); cv._lp = [last ? spv : c.sp, last ? opv : c.op]; }
    if (fz != null) trFrozen(x, L + w, T);
  }
  function trFlags(x, L, w, T, h, n, tEnd, cv) {
    const ev = []; for (const tr of S().trips) ev.push({ t: tr.t, c: '#e0201b', k: 'T', txt: 'Trip: ' + tr.desc }); for (const a of Object.values(S().alarms)) if (!S().trips.some(q => q.key === a.key && Math.abs(q.t - a.t) < 2)) ev.push({ t: a.t, c: '#f2a000', k: 'A', txt: 'Alarm: ' + a.desc }); for (const g of S().log) if (g.kind === 'op' || g.kind === 'radio' || g.kind === 'sys') ev.push({ t: g.t, c: g.kind === 'op' ? '#4f9dff' : g.kind === 'sys' ? '#c3cbd8' : '#7fe0a8', k: g.kind === 'op' ? 'O' : g.kind === 'sys' ? 'S' : 'F', txt: g.text });
    cv._flags = []; x.font = '800 11px Inter, system-ui, sans-serif'; x.textAlign = 'center';
    ev.sort((a, b) => a.t - b.t); { const PR = { T: 5, A: 4, S: 3, F: 2, O: 1 }, g = []; for (const e of ev) { const p = g.find(q => Math.abs(q.t - e.t) <= n / 60); if (p) { p.ks[e.k] = (p.ks[e.k] || 0) + 1; p.li.push(e); if (PR[e.k] > PR[p.k]) { p.k = e.k; p.c = e.c; } } else g.push(Object.assign({}, e, { ks: { [e.k]: 1 }, li: [e] })); } for (const q of g) { const lab = Object.entries(q.ks).sort((a, b) => PR[b[0]] - PR[a[0]]).map(([k, c]) => c > 1 ? k + '×' + c : k).join(''); const tot = Object.values(q.ks).reduce((x, y) => x + y, 0), nk = Object.keys(q.ks).length; q.lab = nk > 1 ? q.k + '+' + (tot - 1) : lab; q.cnt = q.lab.length > 1 ? q.lab.length : 0; } ev.length = 0; ev.push(...g); } const placed = []; for (const e of ev) { const k = n - 1 - (tEnd - e.t); if (k < 0 || k > n - 1) continue; const px = L + w * k / (n - 1); const hw = e.cnt ? 4 + e.lab.length * 3.8 : 7.5; let fx = px; for (const d of [1, -1]) { fx = px; for (let q; (q = placed.find(q => Math.abs(q[0] - fx) < hw + q[1] + 1));) fx = q[0] + d * (hw + q[1] + 1.5); if (fx + hw < L + w + 48) break; } placed.push([fx, hw]); const T0 = T + 18; x.strokeStyle = e.c; x.globalAlpha = 0.45; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(px, T); x.lineTo(px, T + h); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.fillStyle = e.c; x.beginPath(); x.moveTo(fx - hw, T0 + h); x.lineTo(fx + hw, T0 + h); x.lineTo(fx + hw, T0 + h - 11); x.lineTo(fx, T0 + h - 16); x.lineTo(fx - hw, T0 + h - 11); x.closePath(); x.fill(); x.fillStyle = '#0a111e'; x.fillText(e.lab, fx, T0 + h - 2.5); cv._flags.push([fx, e.li, e.t, px]); }
    x.textAlign = 'left'; x.font = '11px IBM Plex Mono, monospace';
  }
  let trTripN = -1, trKvT = 0;
  // a press holds the reading line at that moment; on a flag, at the moment it happened
  const trT = (cv, e) => { const g = cv._g, r = cv.getBoundingClientRect(); return g ? Math.round(g.tEnd - (1 - PL.clamp((e.clientX - r.left - g.L) / g.w, 0, 1)) * (g.n - 1)) : null; };
  $('trCharts').addEventListener('click', e => { const cv = e.target.closest('canvas'); if (!cv || !cv._g) return; if (TR._drag) { TR._drag = false; return; } const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; let best = null; if (py > r.height - 48) for (const f of cv._flags || []) if (Math.abs(f[0] - px) < 24 && (!best || Math.abs(f[0] - px) < Math.abs(best[0] - px))) best = f; TR.hold = best ? Math.round(best[2]) : trT(cv, e); TR.cursor = null; updTrends(); if (best) { const v = $('trCharts').querySelector(`[data-ev="${cv.dataset.cv}"]`), o = v.getBoundingClientRect().bottom + 8 - innerHeight + (parseFloat(document.body.style.getPropertyValue('--dock')) || 0); if (o > 0) scrollBy({ top: o, behavior: 'smooth' }); } });
  { let p = null; const C = $('trCharts'); // a finger slides the line sideways; up and down still scrolls the page
    C.addEventListener('pointerdown', e => { const cv = e.target.closest('canvas'); TR._drag = false; p = cv && e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY, was: TR.hold, on: false } : null; });
    C.addEventListener('pointermove', e => { const cv = e.target.closest('canvas'); if (!p || !cv) return; const dx = Math.abs(e.clientX - p.x), dy = Math.abs(e.clientY - p.y); if (!p.on && dx > 8 && dx > dy) p.on = TR._drag = true; if (p.on) { TR.hold = trT(cv, e); updTrends(); } });
    C.addEventListener('pointercancel', () => { if (p && p.on) { TR.hold = p.was; TR._drag = false; updTrends(); } p = null; });
    C.addEventListener('pointerup', () => { p = null; }); }
  addEventListener('keydown', e => { if (!$('v-trends').classList.contains('on') || $('modal').classList.contains('on') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'Escape' && (TR.hold != null || Object.values(TR.solo).some(Boolean))) { if (TR.hold != null) TR.hold = null; else TR.solo = {}; updTrends(true); } else if (/^Arrow(Left|Right)$/.test(e.key) && TR.hold != null) { e.preventDefault(); trStep(e.key === 'ArrowLeft' ? -1 : 1); } });
  function trStep(d) { const end = TR.frozen != null ? TR.frozenT : S().t; TR.hold = PL.clamp(TR.hold + d * Math.max(1, Math.round(TR.win / 180)), end - TR.win + 2, end); updTrends(); }
  // the line above a chart: what is read, at what moment, and the loop behind a pen shown on its own
  const fxv = (v, d) => v == null || isNaN(v) ? '--' : v.toFixed(d).replace(/^-(0\.?0*)$/, '$1');
  function trRead(ci) {
    const el = $('trCharts').querySelector(`[data-rd="${ci}"]`), cv = $('trCharts').querySelector(`[data-cv="${ci}"]`); if (!el || !cv.clientWidth) return;
    const ids = TR.charts[ci], id = ids.includes(TR.solo[ci]) && !pm(TR.solo[ci]).hide ? TR.solo[ci] : null, c = id && ctlOfPv(id), held = TR.hold != null && cv._at != null, at = cv._at, end = TR.frozen != null ? TR.frozenT : S().t, sig = [id, held, at != null, TR.frozen != null, c && c.mode, id && pm(id).color].join('|');
    if (el._s !== sig) { el._s = sig; const one = id ? `<div class="rd-l"><b class="rd-n" style="color:${pm(id).color}">${esc(c ? c.id : id)}</b>${c ? `<em>${{ MAN: 'manual', AUTO: 'auto', CAS: 'cascade' }[c.mode] || esc(c.mode)}</em>` : ''}<span><i style="background:${pm(id).color}"></i>PV <b data-r="pv"></b></span>${c ? `<span><i class="sp"></i>SP <b data-r="sp"></b></span><span><i style="background:${trOp(id)}"></i>OP <b data-r="op"></b></span>` : '<span class="rd-q">no controller on this one</span>'}<span class="rd-b">${c ? `<button data-rb="loop" title="Open the faceplate of ${esc(c.id)} on its drawing">Faceplate</button>` : ''}<button data-rb="pen" title="Colour, scale, chart, remove">Settings</button><button data-rb="all">All pens</button></span></div>` : '';
      el.innerHTML = one + `<div class="rd-t">${at != null ? `<span class="rd-w"><b data-r="ago"></b><time data-r="clk"></time></span>` : `<span class="rd-q">${id ? 'Tap the chart to read a moment.' : 'Tap the chart to read a moment, or a pen below to see it with its setpoint and output.'}</span>`}<span class="rd-b">${held ? `<button data-rb="-1" aria-label="A little earlier">‹</button><button data-rb="1" aria-label="A little later">›</button><button data-rb="live">Clear</button>` : ''}<button class="rd-f" data-rb="fz" aria-pressed="${TR.frozen != null}">${TR.frozen != null ? 'Back to live' : 'Freeze'}</button></span></div>`; }
    const put = (k, v) => { const q = el.querySelector(`[data-r=${k}]`); if (q && q.textContent !== v) q.textContent = v; };
    if (id) { const t = S().tags[id]; put('pv', `${fxv(pm(id)._c, t.dec)} ${t.eu}`); if (c && cv._lp) { put('sp', fxv(cv._lp[0], t.dec)); put('op', fxv(cv._lp[1], 0) + '%'); } }
    if (at != null) { put('ago', trAgo(end - at)); put('clk', (at < 0 ? 'before the shift' : 'at ' + PL.clock(at))); }
    const ev = $('trCharts').querySelector(`[data-ev="${ci}"]`), g = cv._g, xh = held ? g.L + g.w * (1 - (g.tEnd - at) / (g.n - 1)) : null, L = held ? (cv._flags || []).filter(f => Math.abs(f[3] - xh) < 9).flatMap(f => f[1]).sort((a, b) => a.t - b.t) : [], es = L.map(q => q.t + q.txt).join(); if (ev._s !== es) { ev._s = es; ev.hidden = !L.length; ev.innerHTML = L.slice(0, 6).map(q => `<div><b style="background:${q.c}">${q.k}</b><time>${PL.clock(q.t)}</time><span>${esc(q.txt)}</span></div>`).join('') + (L.length > 6 ? `<a href="#alarms">and ${L.length - 6} more on the alarm page</a>` : ''); }
    $('trCharts').querySelectorAll(`.pen[data-ci="${ci}"]`).forEach(b => { const on = b.dataset.pen === id; if (b.classList.contains('solo') !== on) { b.classList.toggle('solo', on); b.setAttribute('aria-pressed', on); } });
  }
  function trCsv(ci) { // every second in view: value, and setpoint and output where the pen has a controller
    const fz = TR.frozen, end = fz ?? S().hi, tEnd = fz != null ? TR.frozenT : S().t, n = TR.win, col = []; for (const id of TR.charts[ci]) { const t = S().tags[id], c = ctlOfPv(id); col.push([`${id} (${t.eu})`, PL.series(t.h, n, end), t.dec + 1]); if (c) col.push([`${c.id} SP (${t.eu})`, PL.series(c.sph, n, end), t.dec + 1], [`${c.id} OP (%)`, PL.series(c.oph, n, end), 1]); }
    const q = v => /[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v, rows = [['Plant time', ...col.map(k => k[0])].map(q).join(',')]; for (let i = 0; i < n; i++) if (col.some(k => !isNaN(k[1][i]))) rows.push([PL.clock(tEnd - (n - 1 - i)).replace('−', '-'), ...col.map(k => isNaN(k[1][i]) ? '' : k[1][i].toFixed(k[2]))].join(','));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' })); a.download = `trend-chart-${ci + 1}-${PL.clock(Math.max(0, tEnd)).replace(/:/g, '')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(`Saved ${rows.length - 1} seconds of ${TR.charts[ci].length} pen${TR.charts[ci].length > 1 ? 's' : ''} as a table`);
  }
  // from an alarm to its curve: the pen on its own, with the line at the moment the alarm came in
  function trShow(id, t) {
    if (!S().tags[id]) return; let ci = TR.charts.findIndex(c => c.includes(id)); if (ci < 0) { ci = TR.charts.findIndex(c => c.length < 8); if (ci < 0) ci = TR.charts.push([]) - 1; TR.charts[ci].push(id); pm(id); trSave(); }
    pm(id).hide = false; UI.trTab = ci; TR.solo = { [ci]: id }; TR.frozen = null; TR.hold = t != null ? Math.round(t) : null; const ago = S().t - (t ?? S().t); if (ago > TR.win * .9) TR.win = [300, 900, 1800, 3600].find(w => w * .9 > ago) || 3600;
    location.hash = 'trends'; setTimeout(() => { renderTrends(); trTop(ci, true); }, 60);
  }
  function trTop(ci, must) { const p = $('trCharts').querySelector(`[data-ci="${ci}"].tr-c`); if (!p) return; const low = PH() && innerHeight <= 520, y = (low ? p.querySelector('.trrd') || p : p).getBoundingClientRect().top; if (must || low || y < 60) scrollTo({ top: Math.max(0, y + scrollY - (low ? 44 : 118)), behavior: 'smooth' }); }
  function spark(id) { const t = S().tags[id], ys = PL.series(t.h, TR.win || 1800).filter(v => !isNaN(v)); if (ys.length < 2) return '<svg></svg>'; let lo = Math.min(...ys), hi = Math.max(...ys); const mr = (t.hi - t.lo) * 0.03; if (hi - lo < mr) { const c = (hi + lo) / 2; lo = c - mr / 2; hi = c + mr / 2; } const r = hi - lo || 1; return `<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${pm(id).color}" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${ys.map((v, i) => `${(i / (ys.length - 1) * 100).toFixed(1)},${(22 - (v - lo) / r * 20).toFixed(1)}`).join(' ')}"/></svg>`; }
  function updTrends(force) {
    $('trClock').textContent = PL.clock(S().t);
    { const end = TR.frozen != null ? TR.frozenT : S().t; if (TR.frozen != null && S().t < TR.frozenT) { TR.frozen = null; TR.hold = null; renderTrends(); return; } if (TR.hold != null && (TR.hold > end || TR.hold < end - TR.win + 1)) TR.hold = null; }
    $('trCharts').querySelectorAll('[data-cv]').forEach(cv => { trDraw(cv, TR.charts[+cv.dataset.cv] || []); trRead(+cv.dataset.cv); });
    $('trCharts').querySelectorAll('[data-tv]').forEach(n => { const id = n.dataset.tv, m = pm(id), t = S().tags[id], a = almState(id); n.textContent = m._c == null || isNaN(m._c) ? '--' : `${fxv(m._c, t.dec)} ${t.eu}`; n.parentNode.classList.toggle('a1', a === 1); n.parentNode.classList.toggle('a2', a === 2); });
    $('trCharts').querySelectorAll('[data-tmm]').forEach(n => { const m = pm(n.dataset.tmm), d = S().tags[n.dataset.tmm].dec; n.textContent = m._s ? `${fxv(m._s[0], d)} – ${fxv(m._s[1], d)}` : '--'; });
    const now = performance.now();
    if (force || now - trKvT > 1000) {
      trKvT = now;
      $('trKV').innerHTML = TR.stars.filter(id => S().tags[id]).map(id => { const t = S().tags[id], a = almState(id); return `<button class="${a ? 'a' + a : ''}" data-kv="${id}" title="Open ${id} in the control room"><small>${id} · ${esc(PL.U[t.unit]?.short || 'SITE')}</small><b>${fixd(t.v, t.dec)} <small>${t.eu}</small></b><small>${esc(t.desc)}</small>${spark(id)}</button>`; }).join('') || '<p class="note">Star any pen to pin it here.</p>';
      const X = S(), act = Object.values(X.alarms).filter(a => a.active).length, un = Object.values(X.alarms).filter(a => !a.acked).length;
      $('trSum').innerHTML = `<div><b style="color:${X.trips.length ? 'var(--p1)' : 'inherit'}">${X.trips.length}</b>trips this shift</div><div><b>${act}</b>active alarms</div><div><b style="color:${un ? 'var(--p2)' : 'inherit'}">${un}</b>not acked</div>`;
      if (force || X.trips.length !== trTripN || now % 5000 < 1000) { trTripN = X.trips.length; $('trTrips').innerHTML = X.trips.length ? `<table>${X.trips.slice().reverse().map(tp => { const live = X.alarms[tp.key]?.active; return `<tr><td><time style="font-family:var(--mono)">${PL.clock(tp.t)}</time></td><td>${esc(PL.U[tp.unit]?.short || '')}</td><td>${esc(tp.desc)} <span class="${live ? 'act' : 'note'}">${live ? 'still tripped' : 'reset'}</span></td></tr>`; }).join('')}</table>` : '<div class="empty">No trips this shift.</div>'; }
    }
  }
  $('trCharts').addEventListener('pointermove', e => { const cv = e.target.closest('canvas'); if (!cv || e.pointerType !== 'mouse' || TR.hold != null) return; const r = cv.getBoundingClientRect(); TR.cursor = (e.clientX - r.left) / r.width; updTrends(); });
  $('trCharts').addEventListener('pointerout', e => { if (e.target.tagName !== 'CANVAS' || TR.cursor == null) return; TR.cursor = null; updTrends(); });
  $('trCharts').addEventListener('click', e => {
    const tb = e.target.closest('[data-tct]'); if (tb) { UI.trTab = +tb.dataset.tct; renderTrends(); return; }
    const sr = e.target.closest('[data-star]'); if (sr) { e.stopPropagation(); const id = sr.dataset.star, i = TR.stars.indexOf(id); if (i >= 0) TR.stars.splice(i, 1); else TR.stars.push(id); trSave(); renderTrends(); return; }
    const d = e.target.closest('button'); if (!d) return; const ds = d.dataset;
    if (ds.tadd != null) return openPicker(+ds.tadd);
    if (ds.pen) { const i = +ds.ci; if (pm(ds.pen).hide) return openPen(ds.pen, i); TR.solo[i] = TR.solo[i] === ds.pen ? null : ds.pen; updTrends(true); trTop(i); return; }
    if (ds.rb) { const i = +d.closest('[data-rd]').dataset.rd, id = TR.solo[i]; if (ds.rb === 'fz') $('trFreeze').onclick(); else if (ds.rb === 'live') TR.hold = null; else if (ds.rb === 'all') TR.solo[i] = null; else if (ds.rb === 'pen') return openPen(id, i); else if (ds.rb === 'loop') { const c = ctlOfPv(id); UI.view = 'sch'; setUnit(c.unit); location.hash = 'control'; setTimeout(() => select({ k: 'ctl', id: c.id }), 60); return; } else return trStep(+ds.rb); updTrends(true); return; }
    if (ds.tcsv != null) return trCsv(+ds.tcsv);
    if (ds.tlane != null) { const i = +ds.tlane; TR.lanes = TR.lanes || {}; TR.lanes[i] = !laneOn(i); trSave(); renderTrends(); return; }
    if (ds.tdel != null) { TR.charts.splice(+ds.tdel, 1); TR.lanes = null; TR.solo = {}; trSave(); renderTrends(); }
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
      if (m.color !== $('peC').value) { m.color = $('peC').value; m.own = true; } if (isFinite(lo) && isFinite(hi) && hi > lo) { m.lo = lo; m.hi = hi; }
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
  $('trPreset').onchange = e => { const p = presets()[e.target.value]; if (!p) return; TR.preset = e.target.value; TR.charts = p.charts.map(c => c.filter(id => S().tags[id])); TR.stars = p.stars.slice(); TR.lanes = null; TR.solo = {}; trSave(); renderTrends(); };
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
    return SK.part(SYM[s] || [], s === 'ship' ? '0 0 190 120' : s === 'carrier' ? '0 0 580 140' : s === 'gen' ? '0 0 140 120' : '0 0 96 96');
  }
  let lwhere = 'all';
  const onSite = l => !!(l.at && l.at.some(([u]) => PL.U[u]));
  const siteUnits = l => [...new Set((l.at || []).map(([u]) => PL.U[u]?.short).filter(Boolean))].join(' · ');
  const isModel = l => { if (!Models.has(l) || l.steps || l.ce) return false; const k = Models.keyFor(l); return LIB.findIndex(x => !x.steps && !x.ce && Models.keyFor(x) === k) === LIB.indexOf(l); };
  const inText = (l, q) => [l.n, l.c, l.sum, l.how, l.watch, l.wrong].join(' ').toLowerCase().includes(q);
  function libItems() { const q = $('libq').value.trim().toLowerCase(); return LIB.filter(l => (lcat === 'All' || l.c === lcat) && (lwhere === 'all' || (lwhere === 'site') === onSite(l)) && (!q || inText(l, q))); }
  function renderLib() {
    const own = PL.MAP.libFirst || [], lead = c => own.includes(c) ? own.indexOf(c) - 9 : c === 'Concepts' ? 1 : 0, here = c => LIB.filter(l => l.c === c && onSite(l)).length, cats = ['All', ...[...new Set(LIB.map(l => l.c))].sort((a, b) => lead(a) - lead(b) || here(b) - here(a))]; // the machines only this plant has, then what it has most of; ideas come after machines
    const sq = $('libq').value.trim().toLowerCase(), scoped = LIB.filter(l => (lwhere === 'all' || (lwhere === 'site') === onSite(l)) && (!sq || inText(l, sq)));
    $('libcat').innerHTML = cats.map(c => { const n = c === 'All' ? scoped.length : scoped.filter(l => l.c === c).length; return sq && !n && lcat !== c ? '' : `<button data-c="${c}" aria-pressed="${lcat === c}"${n ? '' : ' class="zero"'}>${c}<i>${n}</i></button>`; }).join('');
    requestAnimationFrame(() => { const c = $('libcat'); c.classList.toggle('fits', c.scrollWidth <= c.clientWidth + 2); });
    { const ab = $('libcat').querySelector('[aria-pressed=true]'); if (ab && lcat !== 'All') requestAnimationFrame(() => { const c = $('libcat'); c.scrollLeft = ab.offsetLeft - c.offsetLeft - 20; }); }
    $('libwhere').querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === lwhere));
    const lq = $('libq').value.trim().toLowerCase(), hit = l => { const n = l.n.toLowerCase(), i = lq ? n.search(new RegExp('\\b' + lq.replace(/[^\w ]/g, '.'))) : -1; return i < 0 ? 9 : 3 - (n.endsWith(lq) || n.endsWith(lq + 's') ? 2 : 0) - (i === 0 ? 1 : 0); };
    const items = libItems().sort((a, b) => !!(lq && onSite(b) && hit(b) < 9) - !!(lq && onSite(a) && hit(a) < 9) || hit(a) - hit(b) || !!onSite(b) - !!onSite(a) || cats.indexOf(a.c) - cats.indexOf(b.c)), mod = items.filter(isModel), ref = items.filter(l => !isModel(l));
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
  function mvSelect(i) { MV.sel = i; const p = MV.parts[i]; $('mvCap').hidden = !p; requestAnimationFrame(() => { const t = $('mvCap').querySelector('span'); $('mvCap').classList.remove('full'); $('mvCap').classList.toggle('more', !!p && !!t && t.scrollHeight > t.clientHeight + 2); mvInset(); }); $('mvPart').classList.toggle('has', !!p); if (p) { $('mvCap').innerHTML = `<b>${esc(p.name)}</b><span>${esc(p.desc)}</span>`; $('mvStage').classList.add('used'); } $('mvPart').innerHTML = p ? `<b>${esc(p.name)}</b>${esc(p.desc)}` : `<span class="note">${esc(Models.hint() || 'Tap a part on the model or in the list below to see what it does.' + (!MV.concept ? ' Slide Explode to take the machine apart' + ($('mvCut').hidden ? '.' : ', or press Cut open to see inside.') : $('mvCut').hidden ? '' : ' Press Cut open to see inside.'))}</span>`; $('mvParts').querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', j === i)); }
  function openMV(li) {
    const l = LIB[li]; $('mv').hidden = false; document.body.style.overflow = 'hidden';
    $('mvCat').textContent = l.c; $('mvName').textContent = l.n; $('mvHow').textContent = l.how; { let st = $('mvSteps'); if (!st) { st = document.createElement('ol'); st.id = 'mvSteps'; st.className = 'sop'; $('mvPart').before(st); } st.hidden = !l.steps; st.innerHTML = (l.steps || []).map(x => `<li>${esc(x)}</li>`).join(''); } $('mvWatch').textContent = l.watch; $('mvWrong').textContent = l.wrong;
    MV.parts = Models.open($('mvStage'), Models.keyFor(l), { onSelect: i => mvSelect(i) });
    $('mvCount').textContent = `(${MV.parts.length})`;
    if (!MV.list.includes(li)) MV.list = LIB.map((x, j) => j).filter(j => isModel(LIB[j])); MV.cur = li; const pos = MV.list.indexOf(li); $('mvPos').textContent = pos < 0 ? '' : `${pos + 1} / ${MV.list.length}`; $('mv').classList.toggle('concept', l.c === 'Concepts'); $('mvCut').hidden = !MV.parts.some(q => q.cut); MV.concept = l.c === 'Concepts';  $('mvStage').classList.remove('used');
    $('mvWhere').innerHTML = onSite(l) ? `<h4 class="mvh">Find it on the site</h4><div class="mvwl">${l.at.map(([u, k, id]) => `<button data-lu="${u}" data-lk="${k}" data-li="${id}">${k === 'ov' ? 'Site overview' : k === 'u' ? (PL.U[u]?.short || u) + ' unit' : (PL.U[u]?.short || '') + ' ' + (S().eq[id]?.label || id)} ›</button>`).join('')}</div>` : `<p class="mvref">Not on this site's units. A reference model from the wider process industry.</p>`;
    $('mvParts').innerHTML = MV.parts.map((p, i) => `<button data-mp="${i}" aria-pressed="false"><i>${i + 1}</i>${esc(p.name)}</button>`).join('');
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
  setInterval(() => { if ($('mv').hidden) return; const h = Models.hud(), e = $('mvHud'), was = e.offsetHeight; e.hidden = !h; if (h) { e.innerHTML = h; e.querySelectorAll(':scope > b').forEach(b => { const v = b.nextElementSibling; if (v && v.tagName !== 'EM' && v.tagName !== 'B') { const s = document.createElement('span'); s.className = 'hp'; b.before(s); s.append(b, v); } }); } if (was !== e.offsetHeight) mvInset(); }, 250);
  $('mvCap').addEventListener('click', () => { if ($('mvCap').matches('.more')) { $('mvCap').classList.toggle('full'); mvInset(); } });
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
  // how hard a machine works: a motor by its current, a turbine or generator by its speed, its power or its load
  const duty = p => { const t = p.meter && S().tags[p.meter]; return t ? [t.eu === 'rpm' ? 'Speed' : 'Power', `${t.v.toFixed(t.dec)} ${t.eu}`] : p.drv ? p.load ? ['Load', `${p.run ? Math.round(p.load * 100) : 0} %`] : [] : ['Motor current', `${p.amps.toFixed(0)} A`]; };
  // the − and + buttons move a setpoint in round steps of about a hundredth of its range: 1, 2 or 5 times a power of ten
  const nextSp = (v, d, t) => { const r = (t.hi - t.lo) / 100, p = 10 ** Math.floor(Math.log10(r)), m = r / p, s = Math.max((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p, 10 ** -t.dec), e = s * 1e-6; return +(d > 0 ? Math.floor((v + e) / s + 1) * s : Math.ceil((v - e) / s - 1) * s).toFixed(6); };
  const spHeld = c => c.mode === 'CAS' || (c.mode === 'MAN' && c.track); // the setpoint is not the operator's to move
  function updBanner() {
    const A = Object.values(S().alarms).filter(a => a.active || !a.acked), un = A.filter(a => !a.acked).length;
    const newest = A.slice().sort((a, b) => !!b.active - !!a.active || a.prio - b.prio || (b.t || 0) - (a.t || 0))[0], first = A.filter(a => a.trip && a.active && !a.acked).sort((a, b) => a.t - b.t)[0]; // one trip brings the next: the strip names the one it began with
    const top = first || newest, lead = first && A.length > 1 ? 'First: ' : '';
    const sig = A.length + ':' + un + ':' + (top ? (top.key || top.desc) + top.active : '') + location.hash + (document.body.dataset.cpane || '');
    if (sig === abSig) return; abSig = sig; UI.top = top ? { n: A.length, un, prio: top.prio, act: top.active, desc: (top.active ? lead : 'Cleared: ') + top.desc } : null; if (UI.run) renderScn();
    const ban = $('aban'), hid = ban.hidden; ban.hidden = !A.length || location.hash === '#alarms' || (location.hash === '#control' && (innerWidth > 1000 || (PH() && document.body.dataset.cpane === 'alm')));
    if (top) { ban.className = 'aban' + (top.prio === 1 ? '' : ' p2') + (un ? ' un' : ''); $('abN').textContent = A.length + (A.length > 1 ? ' alarms' : ' alarm'); ban.classList.toggle('clr', !top.active); $('abTxt').textContent = PH() ? (top.active ? lead : 'Cleared: ') + top.desc : `${lead}${PL.U[top.unit]?.short || 'SITE'} · ${top.desc}`; }
    if (hid !== ban.hidden) fitScreen(); // the strip takes its room at once
    const nav = document.querySelector('.site nav a[href="#control"]'); let nb = nav.querySelector('.nb'); if (un) { if (!nb) { nb = document.createElement('span'); nb.className = 'nb'; nav.appendChild(nb); } nb.textContent = un; nb.classList.toggle('p2', !A.some(a => a.prio === 1 && !a.acked)); } else if (nb) nb.remove();
  }
  $('abGo').onclick = () => { location.hash = 'control'; setTimeout(() => { if (PH()) { $('cbar').querySelector('[data-cb="alm"]').click(); return; } const el = $('almPanel'); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); }, 50); };
  $('abAck').onclick = () => { ackEm(); almDirty = true; };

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
  window.APP = { focusTag, get random() { return UI.random; }, get sel() { return UI.sel; }, get unit() { return UI.unit; }, set random(v) { UI.random = v; UI.nextFault = S().t + 900 + Math.random() * 900; renderScn(); }, updSpeed, unitSvg, updScreen, fitBox, almState, fmtv, pm, trendChart: trDraw, trendAt: trShow, get trends() { return TR; }, get unit() { return UI.unit; }, get view() { return UI.view; }, setView(v) { UI.view = v; store.set('view', v); if ($('v-control').classList.contains('on')) renderScreen(); }, select, renderTrends, startScn, freePlay, store, toast, modal, esc, renderAssign, setUnit, beep, get run() { return UI.run; }, endRun() { UI.run = null; renderScn(); }, refresh() { logN = -1; almDirty = true; UI.sel = null; updSpeed(); renderTabs(); setUnit(UI.unit); renderFP(true); renderAlarms(); renderScn(); }, almDirty() { almDirty = true; }, closeModal() { $('modal').classList.remove('on'); } };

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
