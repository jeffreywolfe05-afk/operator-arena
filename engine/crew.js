/* Operator Arena crew mode (light): an instructor tab and an operator tab share one plant.
 * The operator tab runs the simulation and streams snapshots; the instructor tab mirrors them (view only),
 * injects faults live, sends radio messages and can pause the plant.
 * Transport is pluggable: CREW.Transport is any constructor (room, onMessage) -> { send(obj), close() }.
 * The default uses BroadcastChannel (two tabs on one device); a networked transport can replace it. */
window.CREW = (() => {
  const X = window.ArenaX, esc = X.esc, MAP = X.MAP, $ = id => document.getElementById(id);
  function BroadcastTransport(room, onMessage) {
    if (!('BroadcastChannel' in window)) throw new Error('This browser has no BroadcastChannel');
    const ch = new BroadcastChannel('arena-crew.' + MAP + '.' + room);
    ch.onmessage = e => onMessage(e.data);
    return { kind: 'Same device (two tabs)', send: m => ch.postMessage(m), close: () => ch.close() };
  }
  const C = { role: null, room: '', tx: null, peer: null, msgs: [], sent: [], lastSnap: 0, snap: null, Transport: BroadcastTransport };
  const ss = { get: k => { try { return JSON.parse(sessionStorage.getItem('arena.crew.' + k)); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem('arena.crew.' + k, JSON.stringify(v)); } catch { } } };
  const code = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(4))) s += a[b % a.length]; return s; };
  const send = m => { if (C.tx) try { C.tx.send(Object.assign({ from: C.role, cs: NET.me && NET.me.callsign, ts: Date.now() }, m)); } catch (e) { console.error(e); } };

  function join(role, room) {
    if (window.Mirror && Mirror.on) { APP.toast('Crew mode runs from the first window of this plant.'); return; }
    leave(true);
    room = String(room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || code();
    try { C.tx = new C.Transport(room, onMsg); } catch (e) { APP.toast(e.message); return; }
    C.role = role; C.room = room; C.peer = null; C.msgs = []; C.sent = [];
    ss.set('s', { role, room });
    send({ type: 'hello' });
    document.body.dataset.crew = role;
    if (role === 'instructor') { PL.S.paused = true; }
    ui();
  }
  function leave(quiet) {
    if (C.tx) { send({ type: 'bye' }); C.tx.close(); }
    C.tx = null; if (C.role === 'instructor' && PL.S) PL.S.paused = false;
    C.role = null; C.peer = null; delete document.body.dataset.crew; ss.set('s', null);
    if (!quiet) ui();
  }

  // ---------- operator: stream snapshots ----------
  function snapshot() {
    const S = PL.S, tags = {}, ctl = {}, pmp = {}, vlv = {};
    for (const t of Object.values(S.tags)) tags[t.id] = +t.v.toFixed(4);
    for (const c of Object.values(S.ctl)) ctl[c.id] = [c.sp, c.op, c.mode];
    for (const p of Object.values(S.pmp)) pmp[p.id] = [p.run ? 1 : 0, p.trip ? 1 : 0];
    for (const v of Object.values(S.vlv)) vlv[v.id] = v.pos;
    let u = null; try { const j = JSON.stringify(S.u); if (j.length < 40000) u = JSON.parse(j); } catch { }
    const r = APP.run;
    return { type: 'snap', t: S.t, speed: S.speed, paused: S.paused, tags, ctl, pmp, vlv, u, alarms: S.alarms, stats: S.stats, trips: S.trips.slice(-10), run: r ? { title: r.def.title, left: Math.max(0, r.def.limit - S.t), done: r.done } : null };
  }
  function tick() {
    if (C.role !== 'operator' || !C.peer) return;
    const now = performance.now(); if (now - C.lastSnap < 600) return; C.lastSnap = now;
    send(snapshot());
  }
  // ---------- instructor: mirror ----------
  function applySnap(m) {
    const S = PL.S; if (!S) return; C.snap = m;
    S.paused = true; S.t = m.t;
    const i = S.hi % PL.HN;
    for (const [id, v] of Object.entries(m.tags)) { const t = S.tags[id]; if (t) { t.v = v; t.h[i] = v; } }
    for (const [id, [sp, op, mode]] of Object.entries(m.ctl)) { const c = S.ctl[id]; if (c) { c.sp = sp; c.op = op; c.mode = mode; c.sph[i] = sp; c.oph[i] = op; } }
    for (const [id, [run, trip]] of Object.entries(m.pmp)) { const p = S.pmp[id]; if (p) { p.run = !!run; p.trip = !!trip; } }
    for (const [id, pos] of Object.entries(m.vlv)) { const v = S.vlv[id]; if (v) { v.pos = v.cmd = pos; } }
    if (m.u) for (const [k, o] of Object.entries(m.u)) if (S.u[k] && o && typeof o === 'object') Object.assign(S.u[k], o);
    S.alarms = m.alarms || {}; S.stats = m.stats || S.stats; S.trips = m.trips || [];
    S.hi++; APP.almDirty();
    if (location.hash.startsWith('#crew')) status();
  }

  function onMsg(m) {
    if (!m || m.from === C.role) return;
    const was = C.peer; C.peer = { role: m.from, cs: m.cs, seen: Date.now() };
    if (m.type === 'hello') { send({ type: 'here' }); if (!was) APP.toast(`${m.from === 'instructor' ? 'Instructor' : 'Operator'} ${m.cs || ''} joined crew room ${C.room}`); }
    if (m.type === 'here' && !was) APP.toast(`Connected to ${m.from} ${m.cs || ''}`);
    if (m.type === 'ping' && C.role === 'operator') tick(); // also when this window is covered and its own timers are slowed down
    if (m.type === 'bye') { C.peer = null; APP.toast('Your crew partner left the room'); }
    if (C.role === 'operator') {
      if (m.type === 'fault') { const u = PL.U[m.unit], f = u && u.faults.find(q => q.id === m.id); if (f) { f.apply(PL.S); PL.log('sys', 'Instructor scenario event'); } }
      if (m.type === 'msg') { const it = { id: m.id, text: m.text, at: Date.now(), st: PL.S.t, roger: null }; C.msgs.unshift(it); PL.log('radio', m.text, 'Instructor'); banner(); APP.beep && APP.beep(740, 0.12); }
      if (m.type === 'pause') { PL.S.paused = !!m.v; APP.toast(m.v ? 'The instructor paused the plant' : 'The instructor resumed the plant'); }
      if (m.type === 'speed') PL.S.speed = m.v;
    }
    if (C.role === 'instructor') {
      if (m.type === 'snap') applySnap(m);
      if (m.type === 'roger') { const s = C.sent.find(q => q.id === m.id); if (s) { s.roger = m.secs; } if (location.hash.startsWith('#crew')) status(); APP.toast(`Operator: roger (${m.secs} s)`); }
    }
    if (location.hash.startsWith('#crew') && (!was || !/^(snap|ping)$/.test(m.type))) ui();
  }

  // ---------- operator message banner ----------
  function banner() {
    let b = $('xcrewmsg'); const it = C.msgs.find(q => q.roger == null);
    if (!it) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'xcrewmsg'; b.className = 'xcrewmsg'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.innerHTML = `<small>Instructor radio</small><span>${esc(it.text)}</span><button class="pri" id="xRoger">Roger</button>`;
    $('xRoger').onclick = () => { it.roger = Math.round((Date.now() - it.at) / 1000); send({ type: 'roger', id: it.id, secs: it.roger }); try { X.RT.roger.push(it.roger); } catch { } PL.log('op', 'Roger to instructor'); banner(); if (location.hash.startsWith('#crew')) ui(); };
  }

  // ---------- view ----------
  const QUICK = ['Field reports a strange noise near the compressors. Check it out.', 'Give me a status report on the plant.', 'Shift supervisor: we need full rate within the hour.', 'Watch your trends, something is drifting.'];
  function status() {
    const el = $('xCrewStat'); if (!el) return; const m = C.snap;
    el.innerHTML = m ? `<div><small>Plant clock</small><b>${PL.clock(m.t)}</b></div><div><small>Speed</small><b>${m.paused ? 'Paused' : m.speed + '×'}</b></div><div><small>Alarms</small><b>${Object.values(m.alarms || {}).filter(a => a.active).length}</b></div><div><small>Trips</small><b>${(m.stats || {}).trips || 0}</b></div><div class="w"><small>Operator is running</small><b>${m.run ? esc(m.run.title) + ' · ' + PL.clock(m.run.left) + ' left' : 'Free play'}</b></div>` : '<p class="note">Waiting for the operator tab to stream the plant…</p>';
    const sl = $('xCrewSent'); if (sl) sl.innerHTML = C.sent.slice(0, 8).map(s => `<li><span>${esc(s.text)}</span><em>${s.kind === 'msg' ? (s.roger != null ? `roger ${s.roger} s` : 'waiting for roger') : 'injected'}</em></li>`).join('');
  }
  function ui() { // drawn again when the other side comes, goes or answers: what is typed, open and in focus stays
    const root = $('crewRoot'); if (!root) return; const msg = $('xMsg'), text = msg && msg.value, at = msg && document.activeElement === msg, open = [...root.querySelectorAll('.xfg')].map(d => d.open);
    paint(root); if ($('xMsg')) { if (text) $('xMsg').value = text; if (at) $('xMsg').focus(); } root.querySelectorAll('.xfg').forEach((d, i) => { d.open = !!open[i]; });
  }
  function paint(root) {
    const linked = !!C.peer, peerTxt = linked ? `${C.peer.role === 'instructor' ? 'Instructor' : 'Operator'} <b>${esc(C.peer.cs || '')}</b> connected` : 'Waiting for the other tab to join…';
    if (!C.role) {
      root.innerHTML = `<section class="pfirst crewh"><img src="../assets/units/${MAP.replace('arena-', '')}-site.jpg" alt=""><div><small>Two people, one plant</small><h3>One runs the board, the other makes trouble</h3><p>This window stays with the operator. A second one opens for the instructor, who watches the same board, sets off faults without a word and calls in on the radio. Both run on this device, so ${innerWidth > 700 ? 'put the second window on another monitor' : 'it works best on a computer with two monitors. On a phone you swap between two tabs'}.</p><button class="pri" data-crew="both">Open the instructor window</button><p class="note" id="xBoth"></p></div></section>
      <div class="pgrid"><section class="pcard"><h3>What the instructor can do</h3><ul class="xsteps"><li>Set off any of the ${PL.UNITS.reduce((a, u) => a + u.faults.length, 0)} faults of this plant, at the worst moment.</li><li>Send radio calls and see how long the answer takes.</li><li>Pause the plant to talk it through, or speed it up.</li><li>Follow the alarms, the trips and the clock of the running assignment.</li></ul></section>
        <section class="pcard"><h3>Join with a room code</h3><label class="ef"><span>Room code</span><input id="xRoom" maxlength="8" value="${esc(ss.get('room') || code())}" autocapitalize="characters"></label><div class="ebtns"><button class="pri" data-crew="operator">Join as operator</button><button class="blue" data-crew="instructor">Join as instructor</button></div><p class="note">For two browser tabs you opened yourself: use the same code in both. Nothing leaves this device.</p></section></div>`;
      return;
    }
    if (C.role === 'operator') {
      root.innerHTML = `<div class="pgrid"><section class="pcard"><h3>Operator · room ${esc(C.room)}</h3><p class="xlive ${linked ? 'on' : ''}"><i></i>${peerTxt}</p><p class="note">Run the plant as usual from the control room or start an assignment. The instructor sees your board live and may throw faults at you. Answer radio calls with Roger.</p><div class="ebtns"><a class="btnl pri" href="#control">Go to the control room</a><button data-crew="leave">Leave room</button></div></section>
        <section class="pcard"><h3>Radio from the instructor</h3>${C.msgs.length ? `<ul class="xsent">${C.msgs.map(q => `<li><span>${esc(q.text)}</span><em>${q.roger != null ? `roger after ${q.roger} s` : 'not answered'}</em></li>`).join('')}</ul>` : '<p class="note">No calls yet.</p>'}</section></div>`;
      return;
    }
    const groups = PL.UNITS.map(u => `<details class="xfg"><summary><i style="background:${u.hue}"></i>${esc(u.name)} <small>${u.faults.length}</small></summary><ul>${u.faults.map(f => `<li><span>${esc((f.label || f.name || f.id))}</span><button data-crew="fault" data-u="${u.id}" data-f="${f.id}">Inject</button></li>`).join('')}</ul></details>`).join('');
    root.innerHTML = `<div class="pgrid"><section class="pcard"><h3>Instructor · room ${esc(C.room)}</h3><p class="xlive ${linked ? 'on' : ''}"><i></i>${peerTxt}</p><div class="xstat" id="xCrewStat"></div>
        <div class="ebtns"><button data-crew="pause">Pause plant</button><button data-crew="resume">Resume</button><button data-crew="speed" data-v="1">1×</button><button data-crew="speed" data-v="5">5×</button><a class="btnl blue" href="#control">Watch the board</a><button data-crew="leave">Leave</button></div><p class="note">This tab mirrors the operator's plant: it is view only.</p></section>
      <section class="pcard"><h3>Radio call</h3><div class="xcs"><input id="xMsg" maxlength="160" placeholder="Message to the operator" aria-label="Message to the operator"><button class="pri" data-crew="msg">Send</button></div><div class="xquick">${QUICK.map((q, i) => `<button data-crew="quick" data-i="${i}">${esc(q)}</button>`).join('')}</div><h4>Sent</h4><ul class="xsent" id="xCrewSent"></ul></section>
      <section class="pcard xfaults"><h3>Inject a fault</h3><p class="note">Faults start in the operator's plant immediately. Nobody tells them where.</p>${groups}</section></div>`;
    status();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-crew]'); if (!b) return; /* not the page itself, which carries the role in the same attribute */ const a = b.dataset.crew;
    if (a === 'operator' || a === 'instructor') { const r = $('xRoom') ? $('xRoom').value : C.room; if (!r) return; ss.set('room', r); return join(a, r); }
    if (a === 'both') { const rc = code(), w = window.open(location.pathname + '#crew/instructor-' + rc, '', matchMedia('(pointer:coarse)').matches ? '' : `popup,width=${Math.min(1280, screen.availWidth - 80)},height=${Math.min(820, screen.availHeight - 80)}`); if (!w) { $('xBoth').textContent = 'The browser did not open a second window. Allow pop-ups for this site, or open the page in a second tab yourself and use the room code.'; return; } return join('operator', rc); }
    if (a === 'leave') return leave();
    if (!C.peer && C.role === 'instructor' && a !== 'leave') { APP.toast('No operator connected yet'); }
    if (a === 'fault') { send({ type: 'fault', unit: b.dataset.u, id: b.dataset.f }); const f = PL.U[b.dataset.u].faults.find(q => q.id === b.dataset.f); C.sent.unshift({ kind: 'fault', text: 'Fault: ' + (f ? (f.label || f.name || f.id) : b.dataset.f) }); b.textContent = 'Sent'; setTimeout(() => { if (b.isConnected) b.textContent = 'Inject'; }, 1500); status(); }
    if (a === 'msg' || a === 'quick') { const text = a === 'quick' ? QUICK[+b.dataset.i] : $('xMsg').value.trim(); if (!text) { $('xMsg').focus(); return; } const id = Math.random().toString(36).slice(2, 8); send({ type: 'msg', id, text }); C.sent.unshift({ kind: 'msg', id, text, roger: null }); if (a === 'msg') $('xMsg').value = ''; status(); }
    if (a === 'pause' || a === 'resume') send({ type: 'pause', v: a === 'pause' });
    if (a === 'speed') send({ type: 'speed', v: +b.dataset.v });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'xMsg') document.querySelector('[data-crew=msg]').click(); });
  function boot() {
    if (!window.PL || !PL.S || !window.APP) return setTimeout(boot, 200);
    PL.on('sec', tick);
    setInterval(() => { if (C.role === 'operator' && C.peer) tick(); if (C.peer && Date.now() - C.peer.seen > (C.role === 'instructor' ? 8000 : 70000)) { C.peer = null; if (location.hash.startsWith('#crew')) ui(); } if (C.role === 'instructor' && C.peer) send({ type: 'ping' }); }, 1000);
    PL.on('reset', () => { if (C.role === 'instructor') PL.S.paused = true; });
    const s = ss.get('s'); if (s && s.role && !(window.Mirror && Mirror.on)) join(s.role, s.room);
  }
  boot();
  addEventListener('pagehide', () => { if (C.tx) send({ type: 'bye' }); });
  X.view('crew', 'Crew mode', 'Two windows, one plant: an instructor injects faults and sends radio calls while the operator runs the board.', sub => { if (/^instructor-/.test(sub || '')) { history.replaceState(null, '', '#crew'); join('instructor', sub.slice(11)); } ui(); }, ['Crew mode', '⇄']);
  return C;
})();
