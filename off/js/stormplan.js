/* Skerry Deep: the screen of the storm plan (assignment of-hurricane). window.StormPlan in units.js holds the rules; this file only shows them.
   The sheet covers the phone and stands at the right edge of a wide screen. The plant keeps running behind it, so every number is written in place:
   nothing is rebuilt under a finger, and what the player looks at stays where it is.
   Hooks: renderScn() in engine/app.js asks StormUI.bar() for the button in the assignment bar and calls StormUI.tick(); act() asks StormUI.cuts() before a valve closes on the drill pipe. */
(() => {
  const $ = i => document.getElementById(i), P = () => window.StormPlan, on = () => !!(P() && PL.S && P().on(PL.S)), PH = () => innerWidth <= 700 || innerHeight <= 520 && innerWidth <= 1000;
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const ST = { todo: ['', 'To do'], doing: ['', 'Under way'], done: ['✓', 'Done'], late: ['!', 'Too late'], risk: ['!', 'Risk accepted'] }, OVER = s => s === 'done' || s === 'risk';
  const SPEEDS = [1, 5, 15, 30, 60], NEAR = 10, SOON = 5; // minutes left of a weather window that turn it amber, then red
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const txt = (n, v) => { v = String(v ?? ''); if (n._t !== v) { n._t = v; n.textContent = v; } }, cls = (n, v) => { if (n._c !== v) { n._c = v; n.className = v; } }, hide = (n, v) => { if (n.hidden !== !!v) n.hidden = !!v; }, att = (n, k, v) => { if (n.getAttribute(k) !== String(v)) n.setAttribute(k, v); };
  const wide = (n, f) => { const v = Math.round(PL.clamp(f, 0, 1) * 1000) / 10 + '%'; if (n._w !== v) { n._w = v; n.style.width = v; } };

  // ---------- the sheet, made once ----------
  const box = el('section', 'spl'); box.id = 'stormPlan'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'splT');
  box.innerHTML = `<div class="spl-top"><div class="spl-r1"><h2 id="splT" tabindex="-1">Storm plan <b data-n="n"></b></h2><span class="spl-left"><b data-n="left"></b> left</span><button class="spl-x" data-storm="close">Close</button></div>
      <div class="spl-r2"><div class="seg" role="group" aria-label="Simulation speed">${SPEEDS.map(s => `<button data-storm="speed" data-s="${s}" aria-pressed="false">${s}×</button>`).join('')}</div><button data-storm="pause" data-n="pause"></button></div>
      <button class="spl-ask" data-storm="call" data-n="ask" hidden><b>Decide</b><span data-n="askq"></span></button><button class="spl-alm" data-storm="alm" data-n="alm" hidden></button></div>
    <div class="spl-sc" data-n="sc"><dl class="spl-w"><div data-n="wc"><dt>Wind</dt><dd><b data-n="wind"></b> <small>of 50 kn</small></dd><i class="spl-b"><i data-n="wb"></i></i></div><div><dt>Waves</dt><dd><b data-n="waves"></b> <small>m</small></dd></div><div data-n="fc"><dt>Flights stop</dt><dd><b data-n="fl"></b> <small data-n="flu"></small></dd></div><div><dt>On board</dt><dd><b data-n="pob"></b></dd></div></dl>
      <p class="spl-next"><b>Next:</b> <span data-n="next"></span></p><h3 class="spl-h">Deck teams</h3><div class="spl-tm" data-n="tm"></div><h3 class="spl-h">The list</h3><div data-n="ph"></div></div><p class="spl-sr" role="status" data-n="say"></p>`;
  $('v-control').append(box);
  const N = {}; box.querySelectorAll('[data-n]').forEach(n => N[n.dataset.n] = n);
  let phs = [], sig = '', held = 0, last = 0, hit = 0, acted = 0, near = null, nDone = null, back = null;

  // ---------- one item, one phase, one team ----------
  function item(q) {
    const n = el('li', 'spl-i', '<span class="spl-m" aria-hidden="true"></span><div class="spl-c"><div class="spl-t"><b tabindex="-1"></b><em></em></div><p class="spl-n"></p><i class="spl-b"><i></i></i><p class="spl-win"></p><div class="spl-a"></div><p class="spl-y"></p></div>');
    const f = s => n.querySelector(s); n.dataset.id = q.id;
    return { n, m: f('.spl-m'), t: f('.spl-t b'), s: f('.spl-t em'), note: f('.spl-n'), b: f('.spl-b'), bi: f('.spl-b i'), win: f('.spl-win'), a: f('.spl-a'), y: f('.spl-y'), acts: new Map(), go: null };
  }
  function drawItem(o, q) {
    const [ic, st] = ST[q.s] || ST.todo, open = !OVER(q.s), A = q.acts || [];
    cls(o.n, 'spl-i s-' + q.s); txt(o.m, ic); txt(o.t, q.t); txt(o.s, st); txt(o.note, q.note); hide(o.note, !q.note);
    const run = q.s === 'doing' && q.frac != null; hide(o.b, !run); if (run) wide(o.bi, q.frac);
    const w = open && q.s !== 'late' && q.win != null && isFinite(q.win) ? Math.max(0, q.win) : null; hide(o.win, w == null); if (w != null) { cls(o.win, 'spl-win' + (w <= SOON ? ' red' : w <= NEAR ? ' amb' : '')); txt(o.win, w < 1 ? 'Weather window shuts within a minute' : `Weather window shuts in ${Math.floor(w)} min`); }
    const ids = new Set(A.map(a => a.id)); for (const [id, b] of o.acts) if (!ids.has(id)) { if (b === document.activeElement) o.t.focus({ preventScroll: true }); b.remove(); o.acts.delete(id); }
    A.forEach((a, i) => { let b = o.acts.get(a.id); if (!b) { b = el('button', 'spl-go'); b.dataset.storm = 'act'; b.dataset.id = a.id; o.acts.set(a.id, b); } if (o.a.children[i] !== b) o.a.insertBefore(b, o.a.children[i] || null); txt(b, b._arm > performance.now() ? 'Sure? Press again to sign' : a.t); b.classList.toggle('low', /\.risk$/.test(a.id)); att(b, 'aria-disabled', !a.ok); b._why = a.ok ? '' : a.why || q.note || ''; });
    if (q.go && !o.go) { o.go = el('button', 'spl-show', 'Show me <span aria-hidden="true">›</span>'); o.go.dataset.storm = 'show'; o.a.append(o.go); } if (o.go) { o.go._go = q.go; hide(o.go, !q.go || !open); att(o.go, 'aria-label', 'Show me: ' + q.t); }
    hide(o.a, !A.length && !(q.go && open)); o.a.classList.toggle('two', A.length > 1); const s1 = t => String(t || '').split('. ')[0], seen = new Set([s1(q.note)]), why = A.filter(a => !a.ok && a.why).map(a => a.why).filter(t => !seen.has(s1(t)) && seen.add(s1(t))); // a reason that says what the note says already is not repeated
    txt(o.y, why.join(' ')); hide(o.y, !why.length);
  }
  function build(L) { // only when another assignment brings other items
    N.ph.textContent = ''; phs = L.map((p, i) => { const n = el('section', 'spl-p', `<h4><button data-storm="fold" data-i="${i}" aria-controls="splP${i}"><i class="spl-pn" aria-hidden="true">${i + 1}</i><div><span></span><em></em></div><u aria-hidden="true"></u></button></h4><ul id="splP${i}"></ul>`), ul = n.querySelector('ul'), its = p.items.map(q => { const o = item(q); ul.append(o.n); return o; }); N.ph.append(n); return { n, ul, its, h: n.querySelector('button'), t: n.querySelector('h4 span'), s: n.querySelector('h4 em'), no: n.querySelector('.spl-pn'), open: null, own: false }; });
  }
  const fin = p => p.items.every(q => OVER(q.s)), live = p => p.items.some(q => q.s === 'doing' || q.s === 'late' || !OVER(q.s) && q.win != null && q.win <= NEAR && (q.acts || []).some(a => a.ok));
  function folds(L, fresh) { // the phase in hand is open, and any other where something is going on; a finished one closes when nobody is busy in the sheet
    const cur = L.findIndex(p => !fin(p)), quiet = performance.now() - last > 6000;
    L.forEach((p, i) => { const o = phs[i], want = i === cur || !fin(p) && live(p); if (fresh) { o.own = false; o.open = want; } else if (!o.own) { if (want) o.open = true; else if (fin(p) && quiet && !o.n.contains(document.activeElement)) o.open = false; } });
  }
  function drawPhase(o, p, i) {
    const d = p.items.filter(q => OVER(q.s)).length, late = p.items.some(q => q.s === 'late'), all = d === p.items.length, run = p.items.some(q => q.s === 'doing');
    cls(o.n, 'spl-p' + (all ? ' ok' : late ? ' late' : run ? ' run' : '') + (o.open ? ' open' : '')); txt(o.t, p.t.replace(/^\d+[.):]?\s*/, '')); txt(o.no, all ? '✓' : i + 1); txt(o.s, all ? 'Done' : `${late ? 'Too late · ' : run ? 'Under way · ' : ''}${d} of ${p.items.length}`); att(o.h, 'aria-expanded', !!o.open); hide(o.ul, !o.open); if (o.open) p.items.forEach((q, k) => drawItem(o.its[k], q));
  }
  let list = []; const mine = k => { const w = new RegExp('\\.' + k + 's?$'); for (let i = 0; i < list.length; i++) for (const q of list[i].items) if ((q.acts || []).some(a => a.ok && w.test(a.id))) return { i, id: q.id }; return null; }, can = k => !!mine(k); // the first job on the list that this team could start now
  function drawTeams(T) {
    while (N.tm.children.length < T.length) N.tm.append(el('div', 'spl-te', '<b></b><span></span><em></em><i class="spl-b"><i></i></i><small></small><button data-storm="job">Give them a job</button>')); while (N.tm.children.length > T.length) N.tm.lastChild.remove();
    T.forEach((t, i) => { const n = N.tm.children[i], [a, b, c, d, e, f] = n.children, busy = !!(t.item || t.job); cls(n, 'spl-te' + (busy ? ' on' : '')); txt(a, t.name); txt(b, busy ? t.job : 'Free'); txt(c, busy ? mmss(t.left) + ' left' : ''); wide(d.firstChild, busy ? t.frac || 0 : 0); f.dataset.id = t.id; att(f, 'aria-label', 'Give ' + t.name + ' a job'); hide(d, !busy); hide(f, busy || !can(t.id)); hide(e, !busy); txt(e, t.next ? 'Then: ' + t.next : 'No next job yet'); });
  }

  // ---------- live ----------
  const ready = () => { const h = P().head(PL.S); return h; };
  function tick() { // the button in the assignment bar, once a second at most
    const o = on(), r = window.APP && APP.run, live = o && !!r && !r.done; document.body.classList.toggle('stormy', o); if (!live) { if (!box.hidden) close(true); return; }
    const h = ready(), n = `${h.done}/${h.total}`; document.querySelectorAll('[data-storm-n]').forEach(e => txt(e, n)); document.querySelectorAll('[data-storm-next]').forEach(e => txt(e, h.next || ''));
  }
  function draw(fresh) {
    if (box.hidden || !on() || held && !fresh && performance.now() - held < 4000) return; held = 0;
    const S = PL.S, h = ready(), L = P().phases(S), r = window.APP && APP.run, sg = L.map(p => p.items.map(q => q.id).join()).join('|'); if (sg !== sig) { sig = sg; build(L); fresh = true; }
    const sc = N.sc, top = sc.getBoundingClientRect().top, vis = e => { const b = e && e.isConnected && e.getBoundingClientRect(); return b && b.height && b.bottom > top + 4 && b.top < innerHeight; }, keep = !fresh && sc.scrollTop > 2 && (performance.now() - hit < 3000 && vis(near) ? near : [...sc.querySelectorAll('.spl-i,.spl-p h4')].find(vis)), y0 = keep && keep.getBoundingClientRect().top;
    txt(N.n, `${h.done}/${h.total}`); if (r) txt(N.left, PL.clock(Math.max(0, r.def.limit - S.t)).replace(/^00:/, ''));
    box.querySelectorAll('[data-storm="speed"]').forEach(b => att(b, 'aria-pressed', +b.dataset.s === S.speed)); txt(N.pause, S.paused ? 'Resume' : 'Pause'); N.pause.classList.toggle('wait', !!S.paused);
    const q = r && !r.done ? Board.openCall(r) : -1; hide(N.ask, !(q >= 0)); if (q >= 0) txt(N.askq, r.calls[q].c.q.replace(/\{([\w-]+)\}/g, (m, t) => S.tags[t] ? APP.fmtv(t) : m));
    const al = Object.values(S.alarms).filter(a => !a.acked), a1 = al.sort((a, b) => a.prio - b.prio || b.t - a.t)[0]; hide(N.alm, !a1); if (a1) txt(N.alm, `${al.length} new alarm${al.length > 1 ? 's' : ''}: ${a1.desc || a1.tag || ''}`);
    txt(N.wind, Math.round(h.wind)); wide(N.wb, h.wind / 50); cls(N.wc, h.wind >= 50 ? 'red' : h.wind >= 40 ? 'amb' : ''); txt(N.waves, (+h.waves).toFixed(1)); { const f = Math.floor(h.flights), dead = !(h.flights > 0); txt(N.fl, dead ? 'now' : f < 1 ? '<1' : f); txt(N.flu, dead ? '' : 'min'); cls(N.fc, dead || f < 5 ? 'red' : f < 12 ? 'amb' : ''); } txt(N.pob, Math.round(h.pob)); txt(N.next, h.next || '');
    list = L; drawTeams(P().teams(S)); folds(L, fresh); L.forEach((p, i) => drawPhase(phs[i], p, i));
    if (nDone != null && h.done !== nDone) txt(N.say, `${h.done} of ${h.total} done.`); nDone = h.done;
    if (keep) { const d = keep.getBoundingClientRect().top - y0; if (Math.abs(d) >= 1) sc.scrollTop += d; }
  }
  const place = () => { if (box.hidden) return; const ph = PH(), s = $('scnBar'), t = ph ? 0 : Math.max(0, Math.round(s.getBoundingClientRect().bottom)), own = ph || $('pause').getBoundingClientRect().top < 0; box.style.setProperty('--splt', t + 'px'); box.classList.toggle('own', own); att(box, 'aria-modal', ph); };

  // ---------- open, close, go there ----------
  function open(from) {
    if (!on() || !box.hidden) return; back = from && from.closest && from.closest('#screen') ? 'screen' : 'bar'; if (document.body.classList.contains('fpopen')) $('fpClose').click(); $('toast').classList.remove('on');
    box.hidden = false; document.body.classList.add('splopen'); near = null; nDone = null; held = 0; last = 0; place(); draw(true); N.sc.scrollTop = 0; $('splT').focus({ preventScroll: true });
  }
  function close(quiet) {
    if (box.hidden) return; box.hidden = true; document.body.classList.remove('splopen'); if (quiet) return; const b = document.querySelector(back === 'screen' ? '#screen [data-storm="open"]' : '#scnBar [data-storm="open"]') || document.querySelector('#scnBar [data-storm="open"]'); if (b) b.focus({ preventScroll: true });
  }
  function show(go) {
    const S = PL.S, id = go.eq, k = id && [['ctl', S.ctl], ['pmp', S.pmp], ['vlv', S.vlv], ['eq', S.eq], ['tag', S.tags]].find(([, o]) => o[id]); close(true);
    const cb = document.querySelector('#cbar [data-cb="board"]'); if (document.body.dataset.cpane && document.body.dataset.cpane !== 'board' || APP.view !== 'sch') { if (APP.view === '3d' || !APP.view) APP.setView('sch'); if (PH()) cb.click(); }
    scrollTo({ top: 0 }); if (PL.U[go.unit] && (APP.unit !== go.unit)) APP.setUnit(go.unit); if (k) setTimeout(() => { APP.select({ k: k[0], id }); if (!PH()) $('fpClose').focus({ preventScroll: true }); }, 60);
  }

  // ---------- one tap on the shear rams must not cut the pipe ----------
  const cuts = (id, cmd) => { const h = PL.S.u.utl && PL.S.u.utl.hur; return id === 'XV-303' && cmd < 50 && on() && h && !h.pk && !h.cut && PL.S.vlv[id].cmd >= 50; };
  const askCut = () => APP.modal('<h2>Cut the drill pipe?</h2><p>There is still drill pipe across the BOP. XV-303 is the blind shear ram: closing it now cuts the string, and four kilometres of pipe stay in the hole.</p><p>For a planned departure, hang the string off below the storm packer first. Then the rams close on an empty bore.</p><div class="mbtns"><button class="pri" data-m="bd-back">Keep it open</button><button data-storm="cut">Cut the pipe</button></div>', 'cut');

  // ---------- presses ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-storm]'); if (!b) return; const w = b.dataset.storm, now = performance.now(); last = now;
    if (w === 'open') { open(b); return; } if (w === 'cut') { APP.closeModal(); const v = PL.S.vlv['XV-303']; v.cmd = 0; PL.log('op', 'XV-303 close command'); return; }
    if (box.hidden) return; near = b.closest('.spl-i,.spl-p h4'); hit = now;
    if (w === 'close') close(); else if (w === 'speed') { PL.S.speed = +b.dataset.s; APP.updSpeed(); } else if (w === 'pause') $('pause').click();
    else if (w === 'call') { const c = document.querySelector('#scnBar [data-sc="call"]'); if (c) c.click(); } else if (w === 'alm') { close(true); $('abGo').click(); }
    else if (w === 'fold') { const o = phs[+b.dataset.i]; o.open = !o.open; o.own = true; } else if (w === 'job') { const j = mine(b.dataset.id); if (j) { const o = phs[j.i]; o.open = o.own = true; held = 0; draw(); const n = o.its.find(x => x.n.dataset.id === j.id); near = n.n; N.sc.scrollTop += near.getBoundingClientRect().top - N.sc.getBoundingClientRect().top - 60; const g = near.querySelector('.spl-go'); if (g) g.focus({ preventScroll: true }); } } else if (w === 'show') { if (b._go) show(b._go); return; }
    else if (w === 'act') { if (now - acted < 400) return; acted = now; if (/\.risk$/.test(b.dataset.id) && !b._why && !(b._arm > now)) { b._arm = now + 4000; held = 0; draw(); return; } b._arm = 0; // an accepted risk costs points: two presses
      const m = b._why || (b.getAttribute('aria-disabled') === 'true' ? 'Not possible now.' : P().act(PL.S, b.dataset.id)); if (m) APP.toast(m); tick(); }
    held = 0; draw();
  });
  document.addEventListener('keydown', e => {
    const t = e.target.closest && e.target.closest('svg [data-storm]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t); return; }
    if (box.hidden || $('modal').classList.contains('on')) return; if (e.key === 'Escape') { e.preventDefault(); close(); return; } last = performance.now();
    if (e.key === 'Tab' && PH()) { const F = [...box.querySelectorAll('button')].filter(n => n.getClientRects().length), a = document.activeElement, i = F.indexOf(a); if (e.shiftKey ? i <= 0 : i === F.length - 1) { e.preventDefault(); F[e.shiftKey ? F.length - 1 : 0].focus(); } }
  });
  box.addEventListener('pointerdown', () => { held = last = performance.now(); }); for (const v of ['pointerup', 'pointercancel']) addEventListener(v, () => { if (held) setTimeout(() => { held = 0; }, 150); }); N.sc.addEventListener('scroll', () => { last = performance.now(); if (near) { const b = near.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) near = null; } }, { passive: true });
  addEventListener('resize', place); addEventListener('scroll', place, { passive: true }); addEventListener('hashchange', () => close(true)); document.addEventListener('arena:end', () => close(true));
  setInterval(() => { if (!box.hidden) { place(); draw(); } }, 300);

  window.StormUI = {
    bar: () => on() && !(APP.run && APP.run.done) ? '<button class="spl-open" data-storm="open" aria-haspopup="dialog"><b>Storm plan <u data-storm-n></u></b><span data-storm-next></span><i aria-hidden="true">›</i></button>' : '',
    tick, open, close, on, cuts, askCut, get shown() { return !box.hidden; },
  };
})();
