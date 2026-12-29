/* The first five minutes. For a player with no saved score on this device: an opening screen that says what went wrong and what to do,
   a coach that points at the real control during the first shift, an offer to speed the clock through quiet stretches, and a short ending.
   It never touches the plant or the marking. After the first graded pass nothing in here runs again.
   Loaded after board.js and before app.js; needs only APP.focusTag from the page.

   What an assignment can say here (FIRST[id], all optional; without it the texts come from the assignment itself):
     what   what just went wrong         you   what the player will do, up to three lines      mins  real minutes for a first try
     saved / lost   headline of the ending    peak  [tag, 'max' | 'min', text with {v}]   a number from the player's own shift
     steps  the coach, one line at a time. Each step has say (text, or a function of the plant and the run) and one of
            see: tag        a reading to look at; "Got it" moves on             trend: tag   the same, on the trend
            do:  command    one move in the form of a model run ('start P-602', 'sp FIC-407 52'); moves on when it is done
            open: id        a faceplate to have open
            until: S,r=>    moves on when the plant gets there; offers to speed the clock up (x: how fast)
            skip: S,r=>     no longer worth saying */
(() => {
  const g = id => PL.get(id), ev = r => r.evT.length, up = id => { const L = PL.series(PL.S.tags[id].h, 12).filter(x => !isNaN(x)); return L[L.length - 1] > L[0] - 0.05; };
  const FIRST = {
    'oil-slug': {
      what: 'Oil is on its way down the sewer to the harbour. The pump that skims it off was left out of auto-start after a test.',
      you: ['Watch the oil layer climb', 'Start the skimmer pump in time', 'Hold the plant until the oil has passed'], mins: 3,
      saved: 'You kept the oil out of the harbour.', lost: 'Oil got too close to the harbour.', peak: ['LI-602', 'max', 'The oil layer peaked at {v} of the 32 cm allowed.'],
      steps: [
        { see: 'LI-602', say: '**LI-602** is the oil layer in the separator, {LI-602} cm now. It has to stay below 32.', skip: () => g('LI-602') > 17 },
        { trend: 'LI-602', until: (S, r) => ev(r) && g('LI-602') > 15.2, x: 15, say: 'Speed up the clock and watch the **LI-602** line. The layer grows before anything leaves the plant.' },
        { do: 'start P-602', say: 'The oil is here. **P-602** pumps it off.' },
        { do: 'autostart P-602', say: 'It runs. Its auto-start was left off after the test: put it back.' },
        { trend: 'LI-602', say: 'The layer still grows, but slower: the pump takes oil off while more comes in.' },
        { until: () => 0, x: 60, say: 'Your moves are made. The layer turns when the oil has passed. Keep **LI-602** below 32 and the shift ends by itself.' },
      ],
    },
    'charge-pump': {
      what: 'Pump A, which feeds the crude furnace, is about to fail. The spare will not start by itself: its auto-start is off for testing.',
      you: ['Find the spare pump', 'Start it at the first warning', 'Bring the furnace back to steady'], mins: 3,
      saved: 'You kept the furnace running.', lost: 'The furnace tripped.', peak: ['FI-201', 'min', 'The furnace flow never fell below {v} m³/h. Normal is 300.'],
      steps: [
        { see: 'FI-201', say: '**FI-201** is the oil flow through the furnace. If it stops, the furnace trips in under half a minute.', skip: (S, r) => ev(r) },
        { open: 'P-201B', until: (S, r) => ev(r), x: 5, say: '**P-201B** is the spare pump. Open it now, so that you are ready.', then: 'Good. Keep it open and wait for the first sign of trouble. Do not start it yet.' },
        { do: 'start P-201B', say: () => g('FI-201') < 240 ? 'The flow is falling. Start **P-201B** now.' : 'Shift lead: pump A is vibrating badly. Start **P-201B** now.' },
        { do: 'autostart P-201B', say: 'Pump B runs. Put its auto-start back on, so it can start itself next time.' },
        { until: (S, r) => ev(r) > 1, x: 5, say: 'Pump A may go at any moment. Watch **FI-201**: pump B has to carry the flow.', at: 'FI-201' },
        { trend: 'FI-201', say: () => PL.S.alarms['H-201.TRIP'] ? 'The furnace has tripped. On the trend you see the flow fall first.' : g('FI-201') > 280 ? 'Pump A is gone and the flow holds. That is what the spare is for.' : 'Pump B brings the flow back. Watch it climb to 300.' },
        { until: () => 0, x: 15, say: 'Hold it steady. The shift ends by itself when the furnace has been calm for three minutes.' },
      ],
    },
    'foaming': {
      what: 'Hydrocarbon has got into the amine that washes the gas. The amine starts to foam, and poisonous H₂S slips through.',
      you: ['Watch the H₂S climb', 'Run less crude, so less gas passes through the foam', 'Go back to full feed when the foam is gone'], mins: 5,
      saved: 'You kept the fuel gas clean.', lost: 'Too much H₂S got into the fuel gas.', peak: ['AI-408', 'max', 'H₂S peaked at {v} of the 14 ppm allowed.'],
      steps: [
        { see: 'AI-408', say: '**AI-408** is the H₂S left in the cleaned gas, {AI-408} ppm now. It has to stay below 14.', skip: () => g('AI-408') > 8 },
        { trend: 'AI-408', until: () => g('AI-408') > 8.2, x: 15, say: 'Speed up the clock and watch the **AI-408** line. Foam lets H₂S slip through.' },
        { do: 'sp FIC-201 270', say: 'Gas blows the foam up. Less crude makes less gas, so slow the furnace feed a little.' },
        { do: 'sp FIC-120 270', say: 'Send less crude from the tanks too, so the two flows match.' },
        { until: (S, r) => S.t > r.moves[r.moves.length - 1].t + 65, x: 5, say: 'Small steps keep the furnace calm. Give this one a minute to settle.' },
        { do: 'sp FIC-201 240', say: 'Now one more step down.' },
        { do: 'sp FIC-120 240', say: 'And the same from the tanks.' },
        { trend: 'AI-408', say: () => up('AI-408') ? 'Give it a minute. **AI-408** answers your move with a delay.' : 'There it goes: **AI-408** comes down. That is your move working.', skip: (S, r) => r.crew.every(c => c.done) },
        { until: (S, r) => r.crew.every(c => c.done) && g('PDI-409') < 0.35, x: 30, say: S => S.done['agt-foam'] ? 'The antifoam is in. Wait for the pressure drop **PDI-409** to fall.' : 'The outside crew is bringing antifoam. Until then you hold the plant with what you have set.' },
        { do: 'sp FIC-120 270', say: 'The foam is gone, so the plant can take its crude back. Up in steps: the tanks first.' },
        { do: 'sp FIC-201 270', say: 'Now the furnace feed.' },
        { until: (S, r) => S.t > r.moves[r.moves.length - 1].t + 65, x: 5, say: 'Give this step a minute too.' },
        { do: 'sp FIC-120 300', say: 'Last step: full flow from the tanks.' },
        { do: 'sp FIC-201 300', say: 'And full feed to the furnace.' },
        { until: () => 0, x: 60, say: 'Back to normal. Hold it steady and the shift ends by itself.' },
      ],
    },
    // guided shifts: the coach reads the steps the assignment already has
    'first-tanker': { what: 'A crude tanker is waiting at the jetty, and the tanks ashore are ready for its oil.', you: ['Line up the tank and the jetty', 'Ask the ship to pump', 'Swap tanks before the first one is full'], saved: 'The oil is ashore, and nothing overflowed.' },
  };
  Object.assign(FIRST, window.FIRST_TEXT || {});

  if (window.Mirror && Mirror.on || !window.Board || !window.CONTENT) return;
  const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAP = (window.MAPKEY || 'arena-lng').replace('arena-', ''), KEY = 'arena.first', TAG = /\b[A-Z]{1,4}-\d{3}[A-Z]?\b/g;
  const rd = (s, k) => { try { return JSON.parse(s.getItem(k)) || {}; } catch { return {}; } }, wr = (s, k, v) => { try { v ? s.setItem(k, JSON.stringify(v)) : s.removeItem(k); } catch { } };
  const PH = () => innerWidth <= 700 || innerHeight <= 520 && innerWidth <= 1000, TOUCH = matchMedia('(pointer:coarse)').matches, Tap = TOUCH ? 'Tap' : 'Click', S = () => PL.S;
  const played = () => { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(portline|arena-[a-z0-9]+)\.best$/.test(k) && !/^(\{\}|null|)$/.test(localStorage.getItem(k) || '')) return true; } } catch { } return false; }; // any plant or the Instrument Shop counts
  const isFirst = d => !d.custom && !(window.CREW && CREW.role) && (!played() || rd(sessionStorage, KEY).again === d.id);

  // ---------- the opening screen ----------
  const brief0 = Board.briefHtml, debrief0 = Board.debriefHtml, two = t => (String(t).match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]+/g) || [t]).slice(0, 2).join('').trim();
  let C = null; // the shift the coach is on: { r, i, seen, ... }
  Board.briefHtml = d => {
    if (!isFirst(d)) return brief0(d);
    const T = FIRST[d.id] || {}, you = T.you || d.obj.slice(0, 3).map(o => o.t);
    return `<div class="f1a"><div class="f1pic"><img src="../assets/asg/${MAP}-${encodeURIComponent(d.id)}.jpg" alt="" draggable="false"><h2>${esc(d.title)}</h2></div>
      <p class="f1w">${esc(T.what || two(d.brief))}</p><h3>${T.you ? 'You will' : 'Your goals'}</h3><ol class="f1y">${you.map(o => `<li>${esc(o)}</li>`).join('')}</ol>
      <p class="f1n">${T.mins ? `About ${T.mins} minutes.` : `${Math.round(d.limit / 60)} minutes of plant time, and you can speed up the clock.`} You run it from the control room of a simulated plant, so you cannot break anything real. A coach line shows you where to ${Tap.toLowerCase()}.</p>
      <div class="mbtns stick f1b"><button class="pri" data-m="bd-go">Start the shift</button><button class="mlink" type="button" data-f1="brief">Read the full brief</button></div></div>`;
  };

  // ---------- the ending ----------
  const line = t => t.charAt(0).toUpperCase() + t.slice(1);
  Board.debriefHtml = (r, G, next, replay) => {
    const full = debrief0(r, G, next, replay); if (!C || C.r !== r) return full;
    const d = r.def, T = FIRST[d.id] || {}, pass = G.score >= 65, top = G.flat[0], col = G.score >= 75 ? '#3ecf6e' : pass ? '#f2c200' : '#ff9a5c'; let num = '';
    if (T.peak) { const [id, how, tx] = T.peak, t = S().tags[id], v = PL.series(t.h, Math.min(PL.HN - 10, Math.ceil(S().t))).filter(x => !isNaN(x)); if (v.length) num = tx.replace('{v}', Math[how](...v).toFixed(t.dec)); }
    wr(sessionStorage, KEY, pass ? null : { again: d.id }); if (pass) wr(localStorage, KEY, null);
    const better = !top ? 'Nothing. No points were lost.' : line(top[0]) + '.';
    return `<div class="f1e"><p class="note bc-k">${esc(d.title)} · shift over</p><h2>${esc(G.mainFail ? T.lost || `Missed: ${d.obj[0].t}` : T.saved || `Main goal met: ${d.obj[0].t}.`)}</h2>${num ? `<p class="f1w">${esc(num)}</p>` : ''}
      <div class="f1s"><b style="color:${col}">${G.score}</b><div><span>${G.score >= 90 ? 'Clean shift' : G.score >= 75 ? 'Good shift' : pass ? 'Pass' : `${65 - G.score} short of a pass`}</span><i><u style="width:${G.score}%;background:${col}"></u><s></s></i><small>Out of 100. A pass is 65.</small></div></div>
      <h3>One thing to do better</h3><p>${esc(better)}${G.mainFail ? ' ' + esc(d.obj[0].why || '') : ''}</p>
      <div class="mbtns">${pass && next ? `<button class="pri" data-m="bd-next" data-id="${esc(next.id)}">Next shift<small>${esc(next.title)}</small></button>` : `<button class="pri" data-m="retry">${pass ? 'Play it again' : 'Try again'}</button>`}</div>
      <div class="f1l">${pass && next ? '<button class="mlink" data-m="retry">Play it again</button>' : ''}<a class="mlink" href="../index.html">Other plants</a></div></div>
      <details class="f1d"><summary>See the full debrief</summary>${full}</details>`;
  };
  document.addEventListener('click', e => { if (!e.target.closest('[data-f1=brief]')) return; const r = window.APP && APP.run; if (r) APP.modal(brief0(r.src || r.def), 'brief'); });

  // ---------- the coach: its steps ----------
  const cmdOf = c => { const [v, id, x] = c.trim().split(/\s+/); return { v, id, x: +x, raw: x }; };
  function plan(d) {
    const T = FIRST[d.id]; if (T && T.steps) return T.steps; if (d.steps) return null; // null: the assignment brings its own steps
    const L = []; for (const [t, cmds, why] of d.run || []) { const list = String(cmds || '').split(';').map(c => c.trim()).filter(c => /^(start|stop|open|close|sp|op|auto|man|cas|autostart|reset|act) /.test(c)); if (!list.length) continue;
      L.push({ until: (S, r) => S.t >= t - r.early, x: 15, say: 'Nothing to do yet. Watch the readings in the bar above.' }); list.forEach((c, i) => L.push({ do: c, say: i ? '' : why || '' })); }
    return L.concat({ until: () => 0, x: 30, say: 'Your moves are made. Hold it steady and the shift ends by itself.' });
  }
  function done(c, st) { // has this move been made?
    const s = S(), q = s.ctl[c.id], p = s.pmp[c.id], v = s.vlv[c.id];
    if (c.v === 'sp' || c.v === 'op') { const now = q ? q[c.v] : c.x; if (st.from == null) st.from = now; return !q || q.mode === (c.v === 'op' ? 'MAN' : 'AUTO') && Math.abs(now - c.x) <= Math.max(1e-6, Math.abs(c.x - st.from) * 0.1); }
    if (/^(auto|man|cas)$/.test(c.v)) return !q || q.mode === c.v.toUpperCase();
    if (c.v === 'start') return !p || p.run; if (c.v === 'stop') return !p || !p.run; if (c.v === 'reset') return !p || !p.trip; if (c.v === 'autostart') return !p || !!p.auto;
    if (c.v === 'open') return !v || v.cmd > 95; if (c.v === 'close') return !v || v.cmd < 5;
    return C.r.moves.length > (st.m0 ??= C.r.moves.length);
  }

  // ---------- where things are on the page ----------
  const seen = e => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width > 3 && b.height > 3 && getComputedStyle(e).visibility !== 'hidden' ? e : null; };
  const pane = () => PH() ? document.body.dataset.cpane || 'board' : 'all', cb = k => seen(document.querySelector(`#cbar [data-cb="${k}"]`)), wide = () => !PH();
  const tile = id => seen(document.querySelector(`#scnBar .bw[data-id="${id}"]`));
  const unitOf = id => { const s = S(), own = (s.ctl[id] || s.tags[id] || s.pmp[id] || s.vlv[id] || s.eq[id] || {}).unit, has = u => u && u.g && u.g.some(e => e[3] === id); return has(PL.U[APP.unit]) ? APP.unit : (PL.UNITS.find(has) || {}).id || own; };
  function drawn(id) { // the way to a thing on the drawing: the pane, the unit, then the thing itself
    if (location.hash !== '#control') return { el: seen(document.querySelector('.resbar [data-r=go]')), say: 'Go back to the board.' };
    if (!/^(board|all)$/.test(pane()) || APP.view === '3d') return { el: cb('board') || document.querySelector('#vmode [data-v="sch"]'), say: `${Tap} **${wide() ? 'Schematic' : 'Board'}** to go back to the drawing.` };
    if (document.body.classList.contains('fpopen') && PH()) return shut(); // the open controller covers the tabs and the drawing
    const u = unitOf(id); if (u && PL.U[u] && u !== APP.unit) return { el: document.querySelector(`#tabs [data-u="${u}"]`), say: `${Tap} **${PH() ? PL.U[u].short : PL.U[u].name}** at the top to open that unit.` };
    const sc = $('screen'), L = [...sc.querySelectorAll(`.ulist [data-id="${id}"],svg.sch [data-id="${id}"],svg.sch [data-c="${id}"]`)].map(e => [e, e.getBoundingClientRect()]).filter(x => x[1].width > 3).sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height); if (!L.length) return { el: null };
    const [el, b] = L[0], w = sc.getBoundingClientRect();
    if (b.left < w.left - 4 || b.right > w.right + 4 || b.top < w.top - 4 || b.bottom > w.bottom - 40) { const k = id + APP.unit + innerWidth; if (C.pan !== k && window.APP.focusTag) { C.pan = k; APP.focusTag(id, true, true); } }
    return { el };
  }
  function move(c) { // the next thing to press for a move, and the words for it
    const s = S(), sel = APP.sel, fp = $('fp'), q = s.ctl[c.id], act = (a, x = '') => fp.querySelector(`[data-act="${a}"]${x}`), T = TOUCH ? 'tap' : 'click', on = wide() || document.body.classList.contains('fpopen');
    if (!sel || sel.id !== c.id || !on) { const l = sel && on && fp.querySelector(`[data-act="sel"][data-id="${c.id}"]`); if (l) return { el: l, say: `${Tap} **${c.id}**.` }; const w = drawn(c.id); return w.say ? w : { el: w.el, say: `${Tap} **${c.id}** on the drawing.` }; }
    if (q && q.lock) return { el: null, say: `**${c.id}** is held for now: ${q.why || 'its interlock has to clear first'}.` };
    if (c.v === 'sp' || c.v === 'op') { const m = c.v === 'op' ? 'MAN' : 'AUTO', eu = c.v === 'op' ? '%' : s.tags[q.pv].eu; if (q.mode !== m) return { el: act('mode', `[data-m="${m}"]`), say: `${Tap} **${m}** first.` }; const i = $(c.v === 'op' ? 'fpOp' : 'fpSp'), ok = i && Math.abs(parseFloat(String(i.value).replace(',', '.')) - c.x) < 1e-6; return ok ? { el: act(c.v), say: `Now ${T} **Set**.` } : { el: i, say: `${Tap} the ${c.v === 'op' ? 'output (OP)' : 'setpoint (SP)'}, type **${c.x}** and ${T} **Set**. (${eu})` }; }
    if (/^(auto|man|cas)$/.test(c.v)) return { el: act('mode', `[data-m="${c.v.toUpperCase()}"]`), say: `${Tap} **${c.v.toUpperCase()}**.` };
    if (c.v === 'autostart') return { el: act('auto'), say: `${Tap} **Auto-start standby**.` };
    if (c.v === 'act') return { el: act('eqa'), say: `${Tap} the orange button.` };
    return { el: act(c.v), say: `${Tap} **${{ start: 'Start', stop: 'Stop', open: 'Open', close: 'Close', reset: 'Reset trip' }[c.v]}**.` };
  }
  function lane(id) { // the strip of the trend that belongs to a reading: the same division as drawTrend in app.js
    const all = [...document.querySelectorAll('#pens [data-pen]')], i = all.findIndex(p => p.textContent.trim().startsWith(id + ' ')), cv = $('trend'); if (i < 0 || !seen(cv)) return seen($('trendPanel'));
    return { isConnected: true, closest: () => null, getBoundingClientRect() { const b = cv.getBoundingClientRect(), h = (b.height - 34) / all.length; return { left: b.left + 8, right: b.right - 5, top: b.top + 10 + h * i + 4, bottom: b.top + 10 + h * (i + 1) - 4 }; } };
  }
  const shut = () => document.body.classList.contains('fpopen') && PH() ? { el: $('fpClose'), say: `${Tap} **Done** to close this.`, go: 1 } : null;
  const onTrend = id => shut() || (wide() ? { el: lane(id) } : pane() === 'trend' ? { el: lane(id) } : { el: cb('trend'), say: `${Tap} **Trend** at the bottom to see **${id}** over time.`, go: 1 });

  // ---------- the coach: what to say now ----------
  const text = (t, r) => typeof t === 'function' ? t(S(), r) : t || '';
  function now() { // { say, el, btn } or null
    const r = C.r, s = S(), st = C.steps && C.steps[C.i], c = st && st.do && cmdOf(st.do), un = Object.values(s.alarms).filter(a => !a.acked), call = Board.openCall(r);
    if (location.hash !== '#control') return null;
    if (c) { const m = move(c); return { k: st, say: `${text(st.say, r)} ${m.say || ''}`.trim(), el: m.el }; } // a move that is under way comes before the alarm and the question
    if (un.length) { const a = un.sort((x, y) => x.prio - y.prio)[0], list = wide() || pane() === 'alm', z = shut(); if (z) return { k: 'almz', say: `An alarm is in: ${esc(a.desc)}. ${z.say}`, el: z.el }; return { k: 'alm' + list, say: list ? `Alarm: ${esc(a.desc)}. ${Tap} **Acknowledge all**: it says you have seen it.` : `An alarm is in: ${esc(a.desc)}. ${Tap} **Alarms** at the bottom.`, el: list ? seen($('ackAll')) : cb('alm') }; }
    if (call >= 0) return { k: 'call' + call, say: `The shift has a question for you. ${Tap} **Decide**. A right first answer is worth points.`, el: seen(document.querySelector('#scnBar [data-sc="call"]')) };
    if (!C.steps) { const d = r.def, t = d.steps && d.steps[r.step]; if (!t) return { k: 'end', say: 'All steps are done. Hold it steady and the shift ends by itself.', x: 30 };
      const w = TOUCH ? t.t.replace(/\bclick/g, 'tap').replace(/\bClick/g, 'Tap') : t.t, press = w.match(/\b(?:[Tt]ap|[Cc]lick|[Oo]pen|[Pp]ress|[Pp]ut|[Ss]tart|[Rr]aise|[Ss]et) (?:[a-z]+ ){0,4}([A-Z]{1,4}-\d{3}[A-Z]?)\b/), id = press ? press[1] : (w.match(TAG) || [])[0], sel = APP.sel; let el = null, say = '';
      if (id && !(sel && sel.id === id)) { const q = drawn(id); el = q.el; if (q.say && !document.body.classList.contains('fpopen')) say = ' ' + q.say; else if (q.say) el = null; }
      return { k: t, say: esc(w) + say, el, x: performance.now() - C.at > 12e3 && r.moves.length > C.m0 ? 15 : 0 }; }
    if (!st) return null;
    if (st.see) return { k: st, say: text(st.say, r), el: tile(st.see) || drawn(st.see).el, got: 1 };
    if (st.trend) { const t = onTrend(st.trend); return { k: st, say: t.say || text(st.say, r), el: t.el, got: !t.go && !st.until, x: t.go ? 0 : st.until && (st.x || 15) }; }
    if (st.open) { const sel = APP.sel, on = sel && sel.id === st.open && (wide() || document.body.classList.contains('fpopen')); if (on) return { k: st, say: st.then || '', el: null, x: st.x }; const w = drawn(st.open); return { k: st, say: w.say || text(st.say, r), el: w.el }; }
    return { k: st, say: text(st.say, r), el: st.at ? tile(st.at) : null, x: st.x || 15 };
  }

  // ---------- the clock: the player asks for speed, the coach gives it back at the next event ----------
  const speed = x => { const b = document.querySelector(`#speed [data-s="${x}"]`); if (b) b.click(); };
  const stamp = () => Object.values(S().alarms).filter(a => !a.acked).length + ':' + C.r.evT.length + ':' + C.r.crew.filter(c => c.done).length;
  function calm() { if (C.fast && (S().speed !== 1)) speed(1); C.fast = 0; }

  function advance() { // as far as the plant has come, whatever the player did or did not do
    const r = C.r; if (!C.steps) { if (r.step !== C.i) { C.i = r.step; enter(); } return; }
    for (let n = 0; n < 30; n++) {
      const st = C.steps[C.i]; if (!st) return; let ok = st.skip && st.skip(S(), r); if (st.do) ok = ok || done(cmdOf(st.do), C.st); else if (st.until) ok = ok || st.until(S(), r); else ok = ok || C.got;
      if (!ok) return; C.i++; enter();
    }
  }
  function enter() { C.got = 0; C.st = {}; C.pan = ''; C.at = performance.now(); C.m0 = C.r.moves.length; calm(); const st = C.steps && C.steps[C.i]; if (st && st.do && S().speed > 1) speed(1); if (C.r.src) wr(localStorage, KEY, { id: C.r.src.id, i: C.i }); }

  // ---------- on the page ----------
  const card = document.createElement('div'), ring = document.createElement('div'); card.id = 'f1c'; card.hidden = true; card.setAttribute('role', 'status'); ring.id = 'f1r'; ring.hidden = true; ring.setAttribute('aria-hidden', 'true');
  card.innerHTML = '<p></p><div class="f1x"><button class="pri" data-c="act" hidden></button><small></small><button class="ghost" data-c="off">Turn coach off</button></div>';
  let tgt = null, sig = '', raf = 0;
  const rich = t => t.replace(/\{([A-Z]+-\d+[A-Z]?)\}/g, (m, k) => { const q = S().tags[k]; return q ? q.v.toFixed(q.dec) : m; }).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  function show(on) { if (card.hidden === on) { card.hidden = !on; document.body.classList.toggle('f1on', on); } if (!on) { tgt = null; ring.hidden = true; sig = ''; } }
  function place() { raf = 0; const e = tgt; if (!e || !e.isConnected || card.hidden || $('modal').classList.contains('on')) { ring.hidden = true; if (tgt) raf = requestAnimationFrame(place); return; }
    const b = e.getBoundingClientRect(), sc = e.closest('#screen'), w = sc ? sc.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, x0 = Math.max(b.left - 5, w.left + 2, 2), y0 = Math.max(b.top - 5, w.top + 2, 2), x1 = Math.min(b.right + 5, w.right - 2, innerWidth - 2), y1 = Math.min(b.bottom + 5, w.bottom - 2, innerHeight - 2);
    ring.hidden = x1 - x0 < 12 || y1 - y0 < 12; if (!ring.hidden) { const k = [x0, y0, x1 - x0, y1 - y0].map(Math.round).join(); if (k !== ring._k) { ring._k = k; ring.style.cssText = `left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px`; } }
    raf = requestAnimationFrame(place); }
  function tick() {
    if (!window.APP) return; const r = APP.run;
    if (!r || r.done && (!C || C.r !== r)) { if (C && !r) C = null; show(false); return; }
    if (!C || C.r !== r) { if (C && C.no === r) return; if (!isFirst(r.src || r.def)) { C = { no: r, r: null }; show(false); return; } const k = rd(localStorage, KEY); C = { r, steps: plan(r.def), i: 0, off: !!k.off }; if (!C.off) { const i = k.id === (r.src || r.def).id ? k.i | 0 : 0; if (S().t > 5 && i) C.i = C.steps ? Math.min(i, C.steps.length - 1) : i; enter(); } }
    if (C.off || r.done) { show(false); return; } if ($('modal').classList.contains('on')) { ring.hidden = true; C.ev = stamp(); return; }
    advance(); const n = now(); if (!n) { show(false); return; }
    show(true); const e = stamp(); if (e !== C.ev) { C.ev = e; calm(); }
    const fast = S().speed > 1, act = n.got ? 'Got it' : n.x && !fast ? 'Speed up to the next event' : n.x && fast ? `Running at ${S().speed}×. Back to 1×` : '', p = card.firstChild, b = card.querySelector('[data-c=act]'), html = rich((r.practice ? '**Practice, does not count.** ' : '') + n.say), step = C.steps ? `Coach · ${Math.min(C.i + 1, C.steps.length)} of ${C.steps.length}` : `Coach · step ${Math.min(r.step + 1, r.def.steps.length)} of ${r.def.steps.length}`;
    C.x = n.got ? 'got' : fast ? 'slow' : n.x; if (p._h !== html) p.innerHTML = p._h = html; b.hidden = !act; if (b.textContent !== act) b.textContent = act; b.classList.toggle('pri', !(n.x && fast)); const sm = card.querySelector('small'); if (sm.textContent !== step) sm.textContent = step;
    { const q = $('scnBar'), y = getComputedStyle(q), t = PH() && y.position === 'sticky' ? q.offsetHeight + (parseFloat(y.top) || 0) + 'px' : ''; card.classList.toggle('st', !!t); if (card.style.top !== t) card.style.top = t; } // a tall faceplate scrolls the page: the line stays under the bar
    tgt = n.el; if (tgt && !raf) raf = requestAnimationFrame(place); if (!tgt) ring.hidden = true;
  }
  card.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b || !C) return;
    if (b.dataset.c === 'off') { C.off = 1; calm(); wr(localStorage, KEY, { off: 1 }); show(false); APP.toast('Coach off. The board is yours.', true); return; }
    if (C.x === 'got') C.got = 1; else if (C.x === 'slow') { speed(1); C.fast = 0; } else if (C.x) { if (S().paused) $('pause').click(); speed(C.x); C.fast = 1; C.ev = stamp(); } tick(); });
  document.addEventListener('focusin', e => { if (!card.hidden && /^fp(Sp|Op)$/.test(e.target.id)) setTimeout(() => { try { e.target.setSelectionRange(0, 99); } catch { } }, 0); }); // typing replaces the old number
  document.addEventListener('input', e => { if (!card.hidden && /^fp(Sp|Op)$/.test(e.target.id)) tick(); });
  document.addEventListener('click', () => { if (!card.hidden) setTimeout(tick, 30); });
  const go = () => { const b = $('scnBar'); if (!b) return; b.after(card); document.body.append(ring); setInterval(tick, 250); PL.on('sec', () => { if (C && C.r && C.fast && !C.off) { const i = C.i; advance(); if (C.i === i && stamp() !== C.ev) calm(); } }); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
  window.First = { get at() { return C && C.r && !C.off ? { i: C.i, step: C.steps && C.steps[C.i], target: tgt } : null; } };
})();
