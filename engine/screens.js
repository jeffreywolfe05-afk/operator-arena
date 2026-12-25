/* Second screen, part 2: what the player sees of it.
   - "Second screen": any page of the plant in its own window, live and usable (the link is engine/mirror.js).
   - Pins: a chart, the key values, the alarm list, the goals or a unit screen, kept at the bottom of every page of the plant.
   - The alarm summary, a full page of alarms and events made to stand on a second screen. */
window.Screens = {};
(() => {
  const $ = id => document.getElementById(id), X = window.ArenaX, esc = X.esc, S = () => PL.S, MIR = Mirror.on;
  const phone = () => innerWidth <= 700 || innerHeight <= 520 && innerWidth <= 1000, side = () => phone() && innerHeight <= 520;
  const run = () => { try { return (MIR ? Mirror.host().APP : APP).run; } catch { return null; } };
  const IC = {
    two: '<svg viewBox="0 0 20 20" class="sic" aria-hidden="true"><path d="M2 3.5h11v8H2zM5.5 14.5h4M7.5 11.5v3M15 7.5h3v8.5H8.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    pin: '<svg viewBox="0 0 20 20" class="sic" aria-hidden="true"><path d="M7 2.5h6l-.8 5.2 2.8 3.1H5l2.8-3.1zM10 10.8v6.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    x: '<svg viewBox="0 0 20 20" class="sic" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    full: '<svg viewBox="0 0 20 20" class="sic" aria-hidden="true"><path d="M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  const alarms = () => Object.values(S().alarms).sort((a, b) => (a.acked - b.acked) || (b.active - a.active) || (a.prio - b.prio) || (b.t - a.t));
  const unitOf = u => PL.U[u] ? PL.U[u].short : 'SITE', left = r => PL.clock(Math.max(0, r.def.limit - S().t)).replace(/^00:/, '');

  // ---------- alarm summary: a page of its own ----------
  const F = { show: 'all', unit: '' };
  X.view('alarms', 'Alarm summary', '', () => { drawAlarms(true); }, ['Alarm summary', '!']);
  const limitOf = a => { const t = a.tag && S().tags[a.tag], m = /\b(high-high|low-low|high|low)\b/i.exec(a.kind || ''), k = m && { 'high-high': 'hh', 'low-low': 'll', high: 'h', low: 'l' }[m[1].toLowerCase()]; const v = t && t.alm && (k ? t.alm[k] : t.alm[String(a.key).split('.').pop().toLowerCase()]); return v == null ? '' : v + ' ' + t.eu; };
  const tabName = u => u.tab || u.name;
  let aSig = '', eSig = '', nT = 0;
  // how fast alarms come in: the count of the shift, sampled as it goes, looked back ten minutes. More than ten in ten minutes is a flood.
  const rate = []; function pace() { const s = S(), n = s.stats.alarms, l = rate[rate.length - 1]; if (l && (s.t < l[0] || n < l[1])) rate.length = 0; if (!rate.length) rate.push([s.t, Math.min(n, Object.keys(s.alarms).length ? 0 : n)]); if (n !== rate[rate.length - 1][1]) rate.push([s.t, n]); }
  const last10 = () => { pace(); const t0 = S().t - 600; let b = rate[0][1]; for (const [t, n] of rate) if (t < t0) b = n; return S().stats.alarms - b; };
  const stood = a => { const s = Math.max(0, Math.round(S().t - a.t)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`; };
  // the readings with the least room left before their next limit, as rows
  function nearest(unit, n) { const N = [];
    for (const t of Object.values(S().tags)) { if (!t.alm || APP.almState(t.id) || unit && t.unit !== unit) continue; let b = null; for (const k of ['h', 'l']) { const v = t.alm[k]; if (v == null) continue; const o = t.alm[k === 'h' ? 'l' : 'h'], m = k === 'h' ? v - t.v : t.v - v, span = o != null ? Math.abs(v - o) / 2 : Math.min((t.hi - t.lo) / 4, k === 'h' ? v - t.lo : t.hi - v); if (m >= 0 && span > 0 && m / span < .9 && (!b || m / span < b.r)) b = { r: m / span, v, k, m }; } if (b) N.push([t, b]); }
    return N.sort((a, b) => a[1].r - b[1].r).slice(0, n).map(([t, b]) => `<button data-t="${t.id}"><code>${t.id}</code><span>${esc(t.desc)}</span><b>${APP.fmtv(t.id)}</b><small>${b.k === 'h' ? 'high' : 'low'} ${b.v}</small><i><em style="width:${Math.max(3, Math.min(100, (1 - Math.min(1, b.r)) * 100)).toFixed(0)}%" class="${b.r < .1 ? 'hot' : b.r < .25 ? 'warm' : ''}"></em></i></button>`).join(''); }
  let pressed = 0; addEventListener('pointerdown', () => { pressed = performance.now(); }, true);
  const fillNear = (el, unit, n) => { if (performance.now() - pressed < 500) return; const h = nearest(unit, n); if (el._h !== h) { el._h = h; el.innerHTML = h; } }; // not while a finger is on a row: it would lose the tap
  const nearTap = e => { const b = e.target.closest('[data-t]'); if (b) goto({ unit: S().tags[b.dataset.t].unit, tag: b.dataset.t }); };
  // phone: the alarm pane of the board has room below the list for what may come next
  let pT = 0; function paneNear() { const p = $('almPanel'); if (!p || document.body.dataset.cpane !== 'alm' || !phone() || performance.now() - pT < 1000) return; pT = performance.now();
    let d = $('apN'); if (!d) { d = document.createElement('div'); d.id = 'apN'; d.innerHTML = '<h4><span>Closest to an alarm</span><a href="#alarms">Alarm summary ›</a></h4><div class="asnr"></div>'; d.lastChild.onclick = nearTap; } if (d.parentNode !== p) p.append(d); fillNear(d.lastChild, '', 6); }
  function drawAlarms(force) {
    const root = $('alarmsRoot'); if (!root) return;
    if (!root.firstChild) {
      root.innerHTML = `<div class="asum" id="asTop"></div><div class="asbar"><div class="seg" id="asShow">${[['all', 'All'], ['un', 'Not acknowledged'], ['act', 'Active']].map(([k, l]) => `<button data-as="${k}">${l}</button>`).join('')}</div><select id="asUnit" aria-label="Unit"><option value="">All units</option>${PL.UNITS.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><button class="pri" id="asAck">Acknowledge all</button><span class="asgap"></span><button data-scr="pin" data-p="alm">${IC.pin}Pin</button><button data-scr="win" data-p="alarms" class="onlymain">${IC.two}Second screen</button></div><div class="asun" id="asUn"></div><div class="asgrid"><div class="ascol"><div class="panel"><h4><span>Alarms</span></h4><div class="astab" id="asList"></div></div><div class="panel"><h4><span>Closest to an alarm</span><span class="note">room left before the next limit</span></h4><div class="asnr" id="asNr"></div></div></div><div class="panel"><h4><span>Events</span><span class="note">newest first</span></h4><div class="asev" id="asEv"></div></div></div>`;
      $('asShow').onclick = e => { const b = e.target.closest('[data-as]'); if (b) { F.show = b.dataset.as; drawAlarms(true); } };
      $('asUnit').onchange = e => { F.unit = e.target.value; drawAlarms(true); };
      $('asUn').onclick = e => { const b = e.target.closest('[data-u]'); if (b) { F.unit = F.unit === b.dataset.u ? '' : b.dataset.u; $('asUnit').value = F.unit; drawAlarms(true); } };
      $('asNr').onclick = nearTap;
      $('asAck').onclick = () => { PL.ackAll(); APP.almDirty(); drawAlarms(true); };
      $('asList').onclick = e => { const q = e.target.closest('[data-trend]'), qa = q && S().alarms[q.dataset.trend]; if (qa) { APP.trendAt(qa.tag, qa.t); return; } const b = e.target.closest('[data-ack]'); if (b) { PL.ack(b.dataset.ack); APP.almDirty(); drawAlarms(true); return; } const r = e.target.closest('[data-key]'), a = r && S().alarms[r.dataset.key]; if (a) goto(a); };
    }
    const all = alarms(), A = all.filter(a => (F.show === 'all' || (F.show === 'un' ? !a.acked : a.active)) && (!F.unit || a.unit === F.unit)), L10 = last10(), sig = all.map(a => a.key + a.t + a.active + a.acked).join() + F.show + F.unit + L10;
    const act = all.filter(a => a.active), n1 = act.filter(a => a.prio === 1).length, un = all.filter(a => !a.acked).length;
    if (force || sig !== aSig) {
      aSig = sig;
      $('asTop').innerHTML = [[n1, 'critical<em>, active</em>', n1 ? 'a1' : ''], [act.length - n1, `warning${act.length - n1 === 1 ? '' : 's'}<em>, active</em>`, act.length - n1 ? 'a2' : ''], [un, 'not ack<em>nowledged</em>', un ? 'a2' : ''], [L10, `<em>new alarms </em>in 10 min${L10 > 10 ? '<em>: a flood</em>' : ''}`, L10 > 10 ? 'a1' : L10 > 5 ? 'a2' : '', 'New alarms in the last ten minutes. One is a calm board, more than ten is a flood.'], [S().trips.length, `trip${S().trips.length === 1 ? '' : 's'}<em> this shift</em>`, S().trips.length ? 'a1' : '']].map(([n, l, c, t]) => `<div class="${c}"${t ? ` title="${t}"` : ''}><b>${n}</b>${l}</div>`).join('');
      $('asAck').className = un ? 'pri' : ''; $('asShow').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.as === F.show));
      $('asList').innerHTML = A.length ? `<table><thead><tr><th>Time</th><th>Prio</th><th>Unit</th><th>Alarm</th><th>Now</th><th>Limit</th><th>State</th><th></th></tr></thead><tbody>${A.map(a => `<tr class="${a.acked ? '' : 'un'}${a.active ? '' : ' clr'}" data-key="${esc(a.key)}"><td><time>${PL.clock(a.t)}</time><span class="asph" data-age="${esc(a.key)}">${a.active ? 'for ' + stood(a) : 'cleared'}</span></td><td><span class="pr pr${a.prio}">${a.prio}</span></td><td>${esc(unitOf(a.unit))}</td><td class="asd">${esc(a.desc)}</td><td class="asv" data-asv="${a.tag || ''}">${a.tag ? APP.fmtv(a.tag) : ''}</td><td class="asl">${esc(limitOf(a))}</td><td>${a.active ? `Active<span class="asage" data-age="${esc(a.key)}">${stood(a)}</span>` : 'Cleared'}</td><td><div class="asb">${a.tag && S().tags[a.tag] ? `<button data-trend="${esc(a.key)}" title="The curve of ${esc(a.tag)}, at the moment of this alarm" aria-label="Trend of ${esc(a.tag)}"><svg viewBox="0 0 24 24" class="sic" aria-hidden="true"><path d="M3 3v18h18M7 15l4-5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Trend</span></button>` : ''}${a.acked ? '' : `<button data-ack="${esc(a.key)}">Ack</button>`}</div></td></tr>`).join('')}</tbody></table>` : `<div class="empty">${all.length ? 'No alarm matches this filter.' : '<b>No alarms</b>A quiet board is a good board.'}</div>`;
      $('asUn').innerHTML = PL.UNITS.map(u => { const n = act.filter(a => a.unit === u.id), c = n.some(a => a.prio === 1) ? 'a1' : n.length ? 'a2' : ''; return `<button data-u="${u.id}" class="${c}" aria-pressed="${F.unit === u.id}" title="${esc(u.name)}"><i style="background:${u.hue}"></i><b>${esc(tabName(u))}</b><span>${n.length ? n.length + (n.length > 1 ? ' alarms' : ' alarm') : 'OK'}</span></button>`; }).join('');
    } else { $('asList').querySelectorAll('[data-asv]').forEach(n => { if (n.dataset.asv) n.textContent = APP.fmtv(n.dataset.asv); }); $('asList').querySelectorAll('[data-age]').forEach(n => { const a = S().alarms[n.dataset.age]; if (a && a.active) n.textContent = (n.className === 'asph' ? 'for ' : '') + stood(a); }); }
    if (force || performance.now() - nT > 1000) { nT = performance.now(); fillNear($('asNr'), F.unit, 8); }
    const L = S().log, es = L.length + ':' + (L.length ? L[L.length - 1].t : 0) + S().trips.length;
    if (force || es !== eSig) { eSig = es; const ev = L.slice(-60).map(g => ({ t: g.t, k: g.kind, x: g.text })).concat(S().trips.map(t => ({ t: t.t, k: 'trip', x: 'Trip: ' + t.desc }))).sort((a, b) => b.t - a.t).slice(0, 60); $('asEv').innerHTML = ev.length ? ev.map(g => `<div class="ev-${g.k}"><time>${PL.clock(g.t)}</time><span>${esc(g.x)}</span></div>`).join('') : '<div class="empty">Nothing yet this shift.</div>'; }
  }
  function goto(a) { if (PL.U[a.unit]) APP.setUnit(a.unit); APP.setView('sch'); location.hash = 'control'; const s = a.tag ? { k: 'tag', id: a.tag } : a.pump ? { k: 'pmp', id: a.pump } : null; if (s) setTimeout(() => APP.select(s), 60); }

  // the rest waits for the plant page (app.js) to be ready
  addEventListener('DOMContentLoaded', () => { // on window, after platform.js has built its menu there
  // ---------- pins ----------
  const D = Object.assign({ items: [], h: 0, min: false, win: 900 }, APP.store.get('dock', {})), MAX = 4, WINS = [[300, '5 min'], [900, '15 min'], [1800, '30 min'], [3600, '60 min']];
  D.items = D.items.filter(valid);
  function valid(p) { const [k, a] = split(p); return k === 'trend' ? a.split(',').some(id => S().tags[id]) : k === 'unit' ? !!PL.U[a] : ['kv', 'alm', 'goals'].includes(k); }
  function split(p) { const i = p.indexOf(':'); return i < 0 ? [p, ''] : [p.slice(0, i), p.slice(i + 1)]; }
  const ids = p => split(p)[1].split(',').filter(id => S().tags[id]), save = () => APP.store.set('dock', D);
  const dock = document.createElement('section'); dock.className = 'dock'; dock.setAttribute('aria-label', 'Pinned'); dock.hidden = true; document.body.append(dock);
  const height = () => { const lim = Math.round(innerHeight * (phone() ? .5 : .62)); return Math.max(150, Math.min(lim, D.h || (phone() ? document.body.dataset.view === 'control' ? 204 : 236 : D.items.some(p => /^unit/.test(p)) ? 360 : 282))); };
  const nameOf = p => { const [k, a] = split(p); if (k === 'kv') return 'Key values'; if (k === 'alm') return 'Alarms'; if (k === 'goals') return 'Goals'; if (k === 'unit') return PL.U[a].name; const u = PL.UNITS.find(q => q.pens.join() === a); const l = ids(p); return u ? u.name + ' trend' : l.slice(0, 2).join(', ') + (l.length > 2 ? ` +${l.length - 2}` : ''); };
  function pin(p, on = !D.items.includes(p)) {
    if (!valid(p)) return; const has = D.items.includes(p); if (on === has) { if (on) { D.min = false; save(); drawDock(); } return; }
    if (on && D.items.length >= MAX) { APP.toast('Four pins is the most that fits. Remove one first.'); return; }
    if (on) { D.items.push(p); D.min = false; } else D.items = D.items.filter(x => x !== p);
    save(); drawDock(); marks(); if (on) { APP.toast(`Pinned: ${nameOf(p)}. It shows on every page of this plant.`); const e = dock.querySelector('.dk-w'); if (e) setTimeout(() => e.scrollTo({ left: e.scrollWidth, behavior: 'smooth' }), 60); }
  }
  function drawDock() {
    const n = D.items.length, b = document.body; dock.hidden = !n; dock.classList.toggle('min', D.min); b.classList.toggle('docked', !!n); b.classList.toggle('dockmin', !!n && D.min);
    if (!n) { dock.innerHTML = ''; size(); return; }
    dock.innerHTML = `<div class="dk-b"><button class="dk-g" data-dk="grip" aria-label="Drag to make the pinned strip taller or shorter" title="Drag to resize"><i></i></button><button class="dk-t" data-dk="min" aria-expanded="${!D.min}">${IC.pin}<b>Pinned</b><span>${D.items.map(nameOf).map(esc).join(' · ')}</span><em></em><u>${D.min ? 'Show' : 'Hide'}</u></button><button data-scr="ask" class="dk-a">+ Add</button></div>
      <div class="dk-w">${D.items.map((p, i) => { const [k, a] = split(p); return `<div class="dk-p k-${k}" data-i="${i}"><header>${k === 'trend' ? `<h5 class="lowt">${esc(nameOf(p))}</h5><div class="dk-l">${ids(p).map(id => `<span data-l="${id}" title="${esc(S().tags[id].desc)}"><i style="background:${APP.pm(id).color}"></i>${id} <b></b></span>`).join('')}</div>` : `<h5>${esc(nameOf(p))}</h5>${k === 'alm' ? '<button data-dk="ackall">Acknowledge all</button>' : k === 'unit' ? `<button data-dk="go" data-u="${a}">Open</button>` : ''}`}<span class="dk-r">${k === 'trend' ? `<button data-dk="win" title="Time in view">${(WINS.find(w => w[0] === D.win) || WINS[1])[1]}</button>` : ''}${k === 'goals' || k === 'kv' ? '' : `<button class="ib onlymain" data-scr="win" data-p="${esc(k === 'trend' ? 'chart:' + a : k === 'unit' ? 'unit:' + a : 'alarms')}" aria-label="Move to a second screen" title="Second screen">${IC.two}</button>`}<button class="ib" data-dk="rm" aria-label="Remove ${esc(nameOf(p))}" title="Remove">${IC.x}</button></span></header><div class="dk-c">${k === 'trend' ? '<canvas></canvas>' : k === 'unit' ? APP.unitSvg(a) : ''}</div></div>`; }).join('')}</div>`;
    dock.querySelectorAll('.k-unit .dk-c svg').forEach(s => { s.classList.add('mini'); requestAnimationFrame(() => s.setAttribute('viewBox', APP.fitBox(s))); });
    dock.querySelectorAll('canvas').forEach(c => { c._cur = null; c.onpointermove = e => { if (e.pointerType !== 'mouse') return; const r = c.getBoundingClientRect(); c._cur = (e.clientX - r.left) / r.width; tick(); }; c.onpointerleave = e => { if (e.pointerType !== 'mouse') return; c._cur = null; tick(); }; c.onclick = e => { if (matchMedia('(hover: hover)').matches) return; const r = c.getBoundingClientRect(), q = (e.clientX - r.left) / r.width; c._cur = c._cur != null && Math.abs(c._cur - q) < .06 ? null : q; tick(); }; });
    size(); tick(true);
  }
  function size() {
    const on = !!D.items.length, h = !on ? 0 : D.min ? 40 : side() ? 0 : height(); dock.style.setProperty('--dh', h + 'px');
    document.body.style.setProperty('--dock', h + 'px'); dispatchEvent(new Event('dock:size'));
  }
  addEventListener('resize', () => { size(); tick(true); }); addEventListener('hashchange', () => setTimeout(() => { size(); tick(true); }, 0));
  dock.addEventListener('click', e => {
    const b = e.target.closest('[data-dk]'); const P = e.target.closest('.dk-p'), p = P && D.items[+P.dataset.i];
    if (b) {
      const k = b.dataset.dk; if (k === 'min') { if (dock._drag) return; D.min = !D.min; save(); drawDock(); }
      else if (k === 'rm') pin(p, false); else if (k === 'ackall') { PL.ackAll(); APP.almDirty(); tick(true); } else if (k === 'ack') { PL.ack(b.dataset.key); APP.almDirty(); tick(true); }
      else if (k === 'win') { D.win = WINS[(WINS.findIndex(w => w[0] === D.win) + 1) % WINS.length][0]; save(); dock.querySelectorAll('[data-dk=win]').forEach(q => q.textContent = WINS.find(w => w[0] === D.win)[1]); tick(true); }
      else if (k === 'go') { APP.setUnit(b.dataset.u); APP.setView('sch'); location.hash = 'control'; }
      return;
    }
    const kv = e.target.closest('[data-kv]'); if (kv) { const t = S().tags[kv.dataset.kv]; goto({ unit: t.unit, tag: t.id }); return; }
    const al = e.target.closest('[data-key]'), a = al && S().alarms[al.dataset.key]; if (a) { goto(a); return; }
    const h = e.target.closest('svg.sch [data-k]'); if (h && p) { const u = split(p)[1]; APP.setUnit(u); APP.setView('sch'); location.hash = 'control'; setTimeout(() => APP.select({ k: h.dataset.k, id: h.dataset.id }), 60); }
  });
  dock.addEventListener('pointerdown', e => { const g = e.target.closest('.dk-g'); if (!g || side()) return; e.preventDefault(); g.setPointerCapture(e.pointerId); const y0 = e.clientY, h0 = D.min ? 40 : height(); D.min = false; dock.classList.remove('min'); g.onpointermove = m => { D.h = Math.round(Math.max(150, h0 + y0 - m.clientY)); size(); tick(); }; g.onpointerup = g.onpointercancel = () => { g.onpointermove = g.onpointerup = g.onpointercancel = null; D.h = height(); save(); drawDock(); }; });
  dock.addEventListener('keydown', e => { if (!e.target.closest('.dk-g') || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); D.min = false; D.h = height() + (e.key === 'ArrowUp' ? 30 : -30); D.h = height(); save(); dock.classList.remove('min'); size(); tick(true); });
  const goalRows = r => r.def.obj.map((o, i) => { let ok = false; try { ok = o.k === 'end' ? o.f(S()) : r.st[i] === 'ok'; } catch {} return [o.k === 'keep' ? (r.st[i] === 'bad' ? 'bad' : 'hold') : ok ? 'ok' : r.st[i] === 'bad' ? 'bad' : 'todo', o.t]; });
  // many pens in a low strip: one thin row each, with its name and value, instead of lines on top of each other
  function strips(cv, l) {
    const W = cv.clientWidth, H = cv.clientHeight, k = Math.min(2, devicePixelRatio), L = 70, R = 74, B = 18, w = W - L - R, h = (H - B - 2) / l.length, n = D.win, x = cv.getContext('2d'); if (w < 40) return;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); } x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = '#0a111e'; x.fillRect(0, 0, W, H);
    x.textBaseline = 'middle'; x.strokeStyle = 'rgba(140,160,190,.2)'; x.lineWidth = 1; x.fillStyle = '#9fb0c8'; x.font = '11px IBM Plex Mono, monospace';
    const nd = w < 330 ? 2 : 3; for (let i = 0; i <= nd; i++) { const px = L + w * i / nd; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H - B); x.stroke(); x.textAlign = i === nd ? 'right' : i ? 'center' : 'left'; x.fillText(i === nd ? 'now' : `−${Math.round(n / 60 * (nd - i) / nd * 10) / 10} min`, px, H - B / 2); }
    const ci = cv._cur != null ? Math.round(PL.clamp((cv._cur * W - L) / w, 0, 1) * (n - 1)) : null, rd = v => v == null || isNaN(v) ? '--' : v;
    l.forEach((id, r) => { const t = S().tags[id], m = APP.pm(id), ys = PL.series(t.h, n), v = ys.filter(q => !isNaN(q)), y0 = 1 + r * h, a = APP.almState(id); if (r) { x.strokeStyle = 'rgba(140,160,190,.28)'; x.beginPath(); x.moveTo(0, y0); x.lineTo(W, y0); x.stroke(); }
      x.textAlign = 'left'; x.font = '600 12px IBM Plex Mono, monospace'; x.fillStyle = m.color; x.fillText(id, 8, y0 + h / 2);
      if (a) { x.fillStyle = a === 1 ? '#c3211c' : '#8a5c05'; x.fillRect(W - R + 6, y0 + 1, R - 8, h - 2); } x.fillStyle = '#fff'; x.textAlign = 'right'; { const q = ci != null ? rd(ys[ci]) : t.v; x.fillText(q === '--' ? q : q.toFixed(t.dec).replace(/^-(0\.?0*)$/, '$1'), W - 8, y0 + h / 2); }
      if (!v.length) return; let lo = Math.min(...v), hi = Math.max(...v); const s = (t.hi - t.lo) * .015; if (hi - lo < s) { const c = (hi + lo) / 2; lo = c - s / 2; hi = c + s / 2; }
      x.strokeStyle = m.color; x.lineWidth = 1.7; x.beginPath(); let on = false; ys.forEach((q, i) => { if (isNaN(q)) { on = false; return; } const px = L + w * i / (n - 1), py = y0 + h - 3 - (h - 6) * (q - lo) / (hi - lo); on ? x.lineTo(px, py) : x.moveTo(px, py); on = true; }); x.stroke(); });
    if (ci != null) { const px = L + w * ci / (n - 1), s = n - 1 - ci, lb = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} ago` : 'now', tw = x.measureText(lb).width + 10, bx = PL.clamp(px - tw / 2, L, L + w - tw); x.strokeStyle = '#dbe4f2'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H - B); x.stroke(); x.fillStyle = '#dbe4f2'; x.fillRect(bx, H - B + 1, tw, B - 2); x.fillStyle = '#0a111e'; x.textAlign = 'left'; x.fillText(lb, bx + 5, H - B / 2); }
    x.textBaseline = 'alphabetic';
  }
  let kvT = 0;
  function tick(force) {
    if (!D.items.length) return; const al = alarms(), un = al.length, em = dock.querySelector('.dk-t em'); if (em) { em.textContent = un ? un + (un > 1 ? ' alarms' : ' alarm') : ''; }
    if (D.min || !dock.offsetHeight) return;
    dock.querySelectorAll('.dk-p').forEach(P => {
      const p = D.items[+P.dataset.i], k = split(p)[0], c = P.querySelector('.dk-c');
      if (k === 'trend') { const l = ids(p), cv = c.firstChild, vis = l.filter(id => !APP.pm(id).hide), eus = new Set(vis.map(id => S().tags[id].eu)).size; if (c.clientHeight < 40) return; const room = (c.clientHeight - 50) / vis.length, low = vis.length > 2 && room < 29; P.classList.toggle('low', low); if (low) strips(cv, vis); else APP.trendChart(cv, l, { win: D.win, cur: cv._cur, lanes: (vis.length > 2 || eus > 1) && room >= 29 });
        P.querySelectorAll('[data-l]').forEach(n => { const t = S().tags[n.dataset.l], a = APP.almState(t.id); n.lastChild.textContent = APP.fmtv(t.id); n.className = a ? 'a' + a : ''; }); }
      else if (k === 'unit') APP.updScreen(c, split(p)[1], 'sch');
      else if (k === 'kv') { if (!force && performance.now() - kvT < 900) return; kvT = performance.now(); c.innerHTML = `<div class="dk-kv">${APP.trends.stars.filter(id => S().tags[id]).map(id => { const a = APP.almState(id); return `<button class="${a ? 'a' + a : ''}" data-kv="${id}"><small>${id}</small><b>${APP.fmtv(id)}</b><small>${esc(S().tags[id].desc)}</small></button>`; }).join('') || '<div class="empty">Star a pen on the Trends page and it shows here.</div>'}</div>`; }
      else if (k === 'alm') { const sig = al.map(a => a.key + a.t + a.active + a.acked).join(); if (c._s !== sig) { c._s = sig; c.innerHTML = al.length ? `<div class="alist"><table>${al.map(a => `<tr class="${a.acked ? '' : 'un'} ${a.active ? '' : 'clr'}" data-key="${esc(a.key)}"><td class="pr pr${a.prio}">${a.prio}</td><td><time>${PL.clock(a.t)}</time></td><td>${esc(a.desc)}${a.active ? '' : ' (cleared)'}${a.tag ? ` <b data-avt="${a.tag}">${APP.fmtv(a.tag)}</b>` : ''}</td><td>${a.acked ? '' : `<button data-dk="ack" data-key="${esc(a.key)}">Ack</button>`}</td></tr>`).join('')}</table></div>` : '<div class="empty">No alarms. A quiet board is a good board.</div>'; } else c.querySelectorAll('[data-avt]').forEach(n => n.textContent = APP.fmtv(n.dataset.avt)); }
      else if (k === 'goals') { const r = run(), rows = r && !r.done ? goalRows(r) : null, sig = rows ? r.def.title + rows.map(x => x[0]).join() : ''; if (c._s !== sig) { c._s = sig; c.innerHTML = rows ? `<div class="dk-go"><h6>${esc(r.def.title)}<b></b></h6><ul>${rows.map(([s, t]) => `<li class="${s}">${esc(t)}</li>`).join('')}</ul></div>` : '<div class="empty">No assignment is running. Its goals show here once you start one.</div>'; } if (rows) c.querySelector('h6 b').textContent = left(r) + ' left'; }
    });
  }

  // ---------- a second window ----------
  let SD = null; // the other monitor, when the browser may tell us where it is
  const ext = () => !!(window.screen && screen.isExtended && window.getScreenDetails);
  if (ext() && navigator.permissions) navigator.permissions.query({ name: 'window-management' }).then(p => { if (p.state === 'granted') getScreenDetails().then(d => { SD = d; }).catch(() => {}); }).catch(() => {});
  const PAGES = { trends: 'Trends', alarms: 'Alarm summary', library: 'Equipment library', assignments: 'Assignments', profile: 'Operator profile', ov: 'Site overview', '3d': '3D site' };
  const here = () => { const h = location.hash.slice(1).split('/')[0]; return h === 'control' ? (APP.view === '3d' ? '3d' : APP.unit === 'ov' ? 'ov' : 'unit:' + APP.unit) : PAGES[h] ? h : h && X.views[h] ? h : 'ov'; };
  const label = p => { const [k, a] = split(p); return k === 'unit' ? PL.U[a].name : k === 'chart' ? 'Trend ' + a.split(',').slice(0, 2).join(', ') : PAGES[p] || ($('v-' + p) && $('v-' + p).querySelector('h1') ? $('v-' + p).querySelector('h1').textContent : p); };
  function open(p) {
    const [k, a] = split(p), q = ['screen=1']; let hash = k;
    if (k === 'unit' || k === 'ov' || k === '3d') { hash = 'control'; q.push('unit=' + (k === 'unit' ? a : k === '3d' && PL.U[APP.unit] ? APP.unit : 'ov')); if (k === '3d') q.push('view=3d'); } else if (k === 'chart') { hash = 'trends'; q.push('chart=' + encodeURIComponent(a)); }
    const o = SD && SD.screens.find(s => s !== SD.currentScreen), n = Mirror.live().length, touch = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;
    const f = touch ? '' : o ? `popup,left=${o.availLeft},top=${o.availTop},width=${o.availWidth},height=${o.availHeight}` : `popup,width=${Math.min(1360, screen.availWidth - 80)},height=${Math.min(860, screen.availHeight - 80)},left=${60 + n * 30},top=${50 + n * 30}`;
    let w = null; try { w = window.open(location.pathname + '?' + q.join('&') + '#' + hash, '', f); } catch {}
    if (!w) { no(p); return null; }
    const e = Mirror.expect(w); e.title = label(p); APP.closeModal(); marks(); if (!MIR) APP.toast(o ? `${label(p)} is on your other monitor.` : touch ? `${label(p)} opened in a new tab and follows this plant.` : `${label(p)} opened in its own window. Drag it to your other monitor.`);
    setTimeout(() => { let c = true; try { c = w.closed; } catch {} if (!e.ok && !MIR) { const i = Mirror.live().indexOf(e); if (i >= 0) Mirror.live().splice(i, 1); marks(); if (!c) no(p); } }, 12000);
    return w;
  }
  const canPin = p => { const [k, a] = split(p); return k === 'chart' ? 'trend:' + a : k === 'unit' ? p : p === 'alarms' ? 'alm' : p === 'trends' ? 'trend:' + (APP.trends.charts[0] || []).join(',') : null; };
  function no(p) { ask(`<div class="scr-no" role="alert"><b>This browser did not open a second window.</b> Allow pop-ups for this site and press Open again. Some apps that show the site inside their own window never allow it: there, pin it to the bottom of the page instead.${canPin(p) ? ` <button data-scr="pin1" data-p="${esc(canPin(p))}">${IC.pin}Pin ${esc(label(p))}</button>` : ''}</div>`); }

  // ---------- the panel where both are chosen ----------
  function ask(top = '') {
    const T = APP.trends.charts.filter(c => c.length), P = p => `<button data-scr="pin" data-p="${esc(p)}" aria-pressed="${D.items.includes(p)}">${IC.pin}<span>${D.items.includes(p) ? 'Pinned' : 'Pin'}</span></button>`, O = p => `<button data-scr="win" data-p="${esc(p)}">${IC.two}<span>Open</span></button>`, cur = here(), W = Mirror.live();
    const small = innerWidth <= 700, two = (o, p) => small ? p + o : o + p, row = (n, note, o, p) => small && !p && n !== 'Trends' && n !== 'The page you are on' && n !== 'Site overview' ? '' : `<tr><th scope="row">${esc(n)}${note ? `<small>${esc(note)}</small>` : ''}</th>${two(`<td>${o || ''}</td>`, `<td>${p || ''}</td>`)}</tr>`;
    const trendOf = c => 'trend:' + c.join(','), desc = c => c.map(id => id).join(', ');
    APP.modal(`<div class="scr-d"><h2>Second screen and pins</h2><p class="lead">${small ? 'Pin something and it stays at the bottom of every page. Or open a page in a second tab that follows the same plant.' : 'Open a page in its own window for your other monitor, or pin it so that it stays at the bottom of every page here. Both follow the plant that is running, and you can work from either.'}</p>${top}
      ${W.length ? `<div class="scr-w"><b>Open now</b>${W.map(w => `<span>Screen ${w.id}: ${esc(w.title || 'opening')}<button data-scr="focus" data-w="${w.id}">Show</button><button data-scr="shut" data-w="${w.id}">Close</button></span>`).join('')}</div>` : ''}
      ${ext() && !SD ? '<div class="scr-w"><b>Two monitors found</b><span>New windows can go straight to the other one.<button data-scr="mon">Allow</button></span></div>' : ''}
      <table class="scr-t"><thead><tr><th scope="col">Page</th>${two('<th scope="col">' + (small ? 'New tab' : 'Second screen') + '</th>', '<th scope="col">Pin here</th>')}</tr></thead><tbody>
      ${MIR ? '' : row('The page you are on', label(cur), O(cur), canPin(cur) ? P(canPin(cur)) : '')}
      ${row('Trends', 'the whole workspace', O('trends'))}
      ${T.map((c, i) => row('Chart ' + (APP.trends.charts.indexOf(c) + 1), desc(c), O('chart:' + c.join(',')), P(trendOf(c)))).join('')}
      ${row('Alarms', 'and what happened when', O('alarms'), P('alm'))}
      ${row('Key values', 'the starred tags', '', P('kv'))}
      ${row('Goals', 'of the running assignment', '', P('goals'))}
      ${row('Site overview', '', O('ov'))}${row('3D site', '', O('3d'))}
      ${PL.UNITS.map(u => row(u.name, 'unit screen', O('unit:' + u.id), P('unit:' + u.id))).join('')}
      ${row('Equipment library', '', O('library'))}
      </tbody></table><div class="mbtns stick"><button class="pri" data-m="bd-back">Done</button></div></div>`, 'screens');
  }
  function marks() { // buttons that show a state
    document.querySelectorAll('[data-scr=pin]').forEach(b => { const on = D.items.includes(b.dataset.p); b.setAttribute('aria-pressed', on); const s = b.querySelector('span'); if (s) s.textContent = on ? 'Pinned' : 'Pin'; });
    const n = Mirror.live().length; document.querySelectorAll('.navscr').forEach(b => { b.classList.toggle('has', !!n); b.querySelector('i').textContent = n || ''; });
  }
  document.addEventListener('click', e => {
    const m = e.target.closest('a[href="#screens"]'); if (m) { e.preventDefault(); $('xmenu').hidden = true; ask(); return; }
    const b = e.target.closest('[data-scr]'); if (!b) return; const k = b.dataset.scr, p = b.dataset.p;
    if (k === 'ask') ask(); else if (k === 'first') { try { Mirror.host().focus(); } catch {} APP.toast('The question is on the first window.'); } else if (k === 'win') open(p === 'here' ? here() : p); else if (k === 'pin') pin(p); else if (k === 'pin1') { APP.closeModal(); pin(p, true); }
    else if (k === 'mon') getScreenDetails().then(d => { SD = d; ask(); }).catch(() => { APP.toast('The browser did not allow it. Drag the window over yourself.'); });
    else { const w = Mirror.live().find(x => x.id === +b.dataset.w); if (w) try { k === 'shut' ? w.w.close() : w.w.focus(); } catch {} if (k === 'shut') setTimeout(() => { marks(); ask(); }, 150); }
  });

  // ---------- where the buttons sit ----------
  const btn = (p, w, h, c = '') => `<button data-scr="${w}" data-p="${p}" class="${c}">${h}</button>`;
  { const nav = document.querySelector('.site nav'), b = document.createElement('button'); b.type = 'button'; b.className = 'navscr'; b.dataset.scr = 'ask'; b.title = 'Second screen and pins'; b.setAttribute('aria-label', 'Second screen and pins'); b.innerHTML = IC.two + '<i></i>'; nav.insertBefore(b, nav.querySelector('.navprof'));
    const vm = $('vmode'); if (vm) vm.insertAdjacentHTML('afterend', btn('here', 'win', IC.two + '<span>Second screen</span>', 'onlymain tb2'));
    const fz = $('trFreeze'); if (fz) fz.insertAdjacentHTML('afterend', btn('trends', 'win', IC.two + '<span>Second screen</span>', 'onlymain'));
    const put = (h, x) => { if (h) { const old = h.querySelector(':scope > button, :scope > .note'), g = document.createElement('span'); g.className = 'hb'; g.innerHTML = x; if (old) { old.before(g); g.append(old); } else h.append(g); } };
    put($('trKV').parentNode.querySelector('h4'), btn('kv', 'pin', IC.pin + '<span>Pin</span>')); put($('talist').parentNode.querySelector('h4'), btn('alm', 'pin', IC.pin + '<span>Pin</span>')); put($('almPanel').querySelector('h4'), btn('alm', 'pin', IC.pin + '<span>Pin</span>') + btn('alarms', 'win', IC.two, 'ib onlymain'));
    document.querySelectorAll('.ib[data-p=alarms]').forEach(b => { b.title = 'Second screen'; b.setAttribute('aria-label', 'Alarms on a second screen'); });
    const xm = $('xmenu'); if (xm) { const a = document.createElement('a'); a.href = '#screens'; a.setAttribute('role', 'menuitem'); a.innerHTML = '<i aria-hidden="true">⧉</i>Second screen and pins'; xm.insertBefore(a, xm.querySelector('a[href="#alarms"]') ? xm.querySelector('a[href="#alarms"]').nextSibling : xm.firstChild); } }

  if (!MIR && !APP.store.get('scrHint', 0) && !D.items.length) { // said once, on the page where it helps most
    const g = document.querySelector('.tr-grid'), h = document.createElement('div'); h.className = 'scr-h'; h.innerHTML = `${IC.two}<p><b>Two monitors, or one small screen?</b> <span class="h1">Put any page in its own window with ${IC.two}, or pin a chart so that it stays at the bottom of every page.</span><span class="h2">Pin a chart and it stays in sight on every page.</span></p><button data-scr="ask">Show me</button><button class="ib" data-hx aria-label="Close this tip">${IC.x}</button>`;
    g.before(h); const off = () => { h.remove(); APP.store.set('scrHint', 1); }; h.onclick = e => { if (e.target.closest('button')) off(); }; document.addEventListener('click', e => { if (e.target.closest('[data-scr=pin],[data-scr=win]')) off(); }, true);
  }

  // ---------- the bar of a second window ----------
  let bar = null;
  if (MIR) {
    document.body.classList.add('mirror'); bar = document.createElement('div'); bar.className = 'scrbar';
    bar.innerHTML = `<label>${IC.two}<select aria-label="Page on this screen"><optgroup label="Board">${[['ov', PAGES.ov], ...PL.UNITS.map(u => ['unit:' + u.id, u.name]), ['3d', PAGES['3d']]].map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</optgroup><optgroup label="Pages">${['trends', 'alarms', 'library', 'assignments', 'profile'].map(v => `<option value="${v}">${PAGES[v]}</option>`).join('')}</optgroup></select></label><div class="sb-g"></div><a class="sb-a" href="#alarms" hidden></a><span class="sb-t"></span><span class="sb-l"><i></i><span></span></span><button data-scr="ask" class="sb-p">${IC.pin}<span>Pins</span></button>${document.documentElement.requestFullscreen ? `<button class="sb-f">${IC.full}<span>Full screen</span></button>` : ''}`;
    document.querySelector('header.site').before(bar);
    bar.querySelector('select').onchange = e => { const v = e.target.value, [k, a] = split(v); if (k === 'unit' || v === 'ov') { APP.setView('sch'); APP.setUnit(k === 'unit' ? a : 'ov'); location.hash = 'control'; } else if (v === '3d') { APP.setView('3d'); location.hash = 'control'; } else location.hash = v; };
    const f = bar.querySelector('.sb-f'); if (f) f.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => APP.toast('Full screen is not allowed here.'));
    document.addEventListener('fullscreenchange', () => { f.lastChild.textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
  } else if (Mirror.alone) setTimeout(() => APP.toast('This window is not linked to a running plant, so it runs its own.'), 1200);
  const asks = r => !r.done && (r.calls || []).some(c => c.at != null && c.t == null);
  function drawBar() {
    const v = here(), s = bar.querySelector('select'), r = run(), al = alarms(), act = al.length, un = al.filter(a => !a.acked).length, q = c => bar.querySelector(c);
    if (document.activeElement !== s && [...s.options].some(o => o.value === v)) s.value = v;
    const t = r && !r.done ? `<b>${esc(r.def.title)}</b><span>${left(r)} left</span><span>${(n => n ? n + (n > 1 ? ' goals to go' : ' goal to go') : 'goals met, hold it steady')(goalRows(r).filter(x => x[0] === 'todo' || x[0] === 'bad').length)}</span>${asks(r) ? '<button data-scr="first">Question waiting</button>' : ''}` : ''; if (q('.sb-g')._t !== t) q('.sb-g').innerHTML = q('.sb-g')._t = t;
    const A = q('.sb-a'); A.hidden = !act || v === 'alarms'; A.textContent = act + (act > 1 ? ' alarms' : ' alarm'); A.classList.toggle('un', !!un);
    q('.sb-t').textContent = PL.clock(S().t); const ok = Mirror.linked, paused = S().paused; q('.sb-l').className = 'sb-l' + (ok ? paused ? ' ps' : '' : ' no'); q('.sb-l span').textContent = ok ? paused ? 'Paused' : 'Live' : 'No link';
    q('.sb-l').title = ok ? 'This screen follows the plant in the first window' : '';
    const nm = `Screen ${Mirror.id()} · ${label(v)} · ${(PL.MAP && PL.MAP.name) || 'Portline'}`; if (document.title !== nm) document.title = nm;
    try { const me = Mirror.host().Mirror.live().find(x => x.w === window); if (me) me.title = label(v); } catch {}
    let c = $('scrLost'); if (!ok && !c) { c = document.createElement('div'); c.id = 'scrLost'; c.className = 'scrlost'; c.setAttribute('role', 'alert'); document.body.append(c); } if (!ok && c._w !== Mirror.why) { c._w = Mirror.why; c.innerHTML = Mirror.why === 'closed' ? `<b>The first window was closed.</b><span>This screen shows the last values. Open the plant here to go on.</span><a href="${location.pathname}#control">Open the plant in this window</a>` : '<b>The first window has left this plant.</b><span>This screen follows again as soon as it comes back.</span>'; } if (ok && c) c.remove();
  }
  function start(def, random) { // an assignment chosen here opens on the first window, where the plant runs
    const h = Mirror.host(); if (!Mirror.linked) { APP.toast('The first window is not there to start it.'); return; }
    if (!def) h.APP.freePlay(random); else h.APP.startScn(h.CONTENT.SCN.find(s => s.id === def.id) || (def.spec && h.ArenaX.compile ? h.ArenaX.compile(def.spec) : def));
    h.focus(); APP.closeModal(); APP.toast('It is open on the first window.');
  }

  // ---------- keep up ----------
  let pSig = '', lSig = '', nW = 0;
  setInterval(() => {
    pace(); if (document.hidden) return; tick();
    const s = S(), p = s.paused + ':' + s.speed; if (p !== pSig) { pSig = p; APP.updSpeed(); const sp = $('trSpeed'); if (sp) sp.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === s.speed)); }
    if ($('v-alarms').classList.contains('on')) drawAlarms(); paneNear();
    if (MIR) { const l = alarms().map(a => a.key + a.active + a.acked).join(); if (l !== lSig) { lSig = l; APP.almDirty(); } if (Mirror.back) { Mirror.back = false; APP.refresh(); if ($('v-trends').classList.contains('on')) APP.renderTrends(); } drawBar(); }
    else { const n = Mirror.live().length; if (n !== nW) { nW = n; marks(); } }
  }, 250);
  drawDock(); marks(); if (MIR) { drawBar(); APP.refresh(); }
  Object.assign(Screens, { open, ask, pin, start, marks, pins: () => D.items.slice(), height: () => D.items.length && !side() ? (D.min ? 40 : height()) : 0 });
  });
})();
