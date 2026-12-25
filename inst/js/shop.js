/* Instrument Shop: job list, job frame, scoring and debrief. Shares callsign, leaderboards, certificates and career codes
   with the maps through net.js, platform.js and analytics.js. */
window.CONTENT = (() => {
  const S = (id, unit, level, title, lab, cfg, limit, brief, guided) => ({ id, unit, level, title, lab, cfg, limit: limit * 60, brief, guided: !!guided, obj: [] });
  const EASY = ['fuse', 'knife', 'open', 'rev', 'dead', 'high'], MID = ['corr', 'weak', 'water', 'plug', 'sense', 'none'], HARD = ['earth', 'eq', 'drng', 'zero', 'water', 'corr'];
  const SCN = [
    S('sig-open', 'sig', 1, 'Range a level transmitter', 'range', { kind: 'open' }, 60, 'A new transmitter on an open tank still has its factory range. Work out what 0% and 100% weigh, send the range and prove it against the sight glass.', true),
    S('sig-wet', 'sig', 2, 'The tank with a wet leg', 'range', { kind: 'wet' }, 70, 'A closed tank with a filled reference leg on the low side. The numbers come out negative, and that is right.'),
    S('sig-below', 'sig', 3, 'Mounted a floor below', 'range', { kind: 'below' }, 70, 'The transmitter sits well under the bottom tapping, so it reads pressure even when the tank is empty. Take that out of the range.'),
    S('cal-five', 'cal', 1, 'Nine-point calibration', 'cal', { kinds: ['both'] }, 90, 'Take a flow transmitter out of service safely, run it up and down with a hand pump, trim it and put it back.', true),
    S('cal-round', 'cal', 2, 'Quarterly round', 'cal', { kinds: ['ok', 'zero', 'span', 'ok', 'both'] }, 90, 'A routine calibration with no complaint against it. It may need a trim. It may need nothing. The record decides.'),
    S('cal-audit', 'cal', 3, 'Audit transmitter', 'cal', { kinds: ['lin', 'hyst', 'dac'] }, 130, 'This one feeds the sales figures and it has failed twice. A simple trim did not hold. Find out what kind of error it is.'),
    S('lp-pair', 'lp', 1, 'First loop folder', 'loops', { n: 2, kinds: ['range'] }, 60, 'Two loops to check before start-up. Inject at the field end, read the DCS, and accept or punch each one.', true),
    S('lp-four', 'lp', 2, 'Four loops before start-up', 'loops', { n: 4, kinds: ['sqrt', 'alarm'] }, 90, 'Four loops, one folder, and operations want it back today. Some are good.'),
    S('lp-six', 'lp', 3, 'Commissioning day', 'loops', { n: 6, kinds: ['swap', 'pol', 'rev', 'aook'] }, 120, 'Six loops with inputs and valve outputs, fresh from the electricians. Nothing here has ever worked before.'),
    S('vlv-hunt', 'vlv', 1, 'The valve that hunts', 'valve', { kinds: ['pack'] }, 110, 'The loop swings up and down in AUTO and sits still in MAN. Stroke the valve, read its signature and find out why.', true),
    S('vlv-short', 'vlv', 2, 'Will not go where it is told', 'valve', { kinds: ['supply', 'zero', 'leak'] }, 130, 'The operator says the valve does not match the output. Find the one repair that fixes it.'),
    S('vlv-sig', 'vlv', 3, 'Turnaround survey', 'valve', { kinds: ['slack', 'block', 'spring', 'ok', 'pack'] }, 180, 'The shutdown list says "overhaul". Prove what this valve really needs before anybody opens it.'),
    S('trb-dead', 'trb', 1, 'No signal', 'trouble', { kinds: ['open'] }, 90, 'A reading has gone to BAD PV. Take a multimeter, split the loop in half and keep halving until there is only one place left.', true),
    S('trb-night', 'trb', 1, 'Night call-out', 'trouble', { kinds: EASY }, 90, 'A dead signal at 3 am, and a control room that wants it back. Six things could cause it.'),
    S('trb-lies', 'trb', 2, 'It reads, but it is wrong', 'trouble', { kinds: MID }, 110, 'The signal is alive and nobody believes it. The fault may be electrical, on the process side, or not there at all.'),
    S('trb-ghost', 'trb', 3, 'The one nobody could find', 'trouble', { kinds: HARD }, 120, 'Two people have already looked at this and changed parts. Be the third, and do it with measurements.'),
  ];
  const CERT = [
    { level: 1, name: 'Instrument technician I', ids: ['sig-open', 'cal-five', 'trb-night'], min: 50, avg: 65, blurb: 'Range it, calibrate it and find a dead loop.' },
    { level: 2, name: 'Instrument technician II', ids: ['sig-wet', 'cal-round', 'lp-four', 'vlv-short'], min: 60, avg: 72, blurb: 'Decide from the record, commission loops and diagnose a valve.' },
    { level: 3, name: 'Instrument technician III', ids: ['cal-audit', 'lp-six', 'vlv-sig', 'trb-ghost'], min: 65, avg: 80, blurb: 'The errors that trims cannot fix and the faults that hide.' },
  ];
  return { SCN, LIB: [], CERT };
})();

// the small part of the plant engine that the shared leaderboard and certificate code talks to
window.PL = (() => {
  const UNITS = [{ id: 'sig', name: 'Transmitters', hue: '#5fc4ef', d: 'Signals, head and range' }, { id: 'cal', name: 'Calibration', hue: '#f2c200', d: 'Hand pump, manifold and trims' }, { id: 'lp', name: 'Loop checks', hue: '#7bd88f', d: 'Field to screen, every scale and alarm' }, { id: 'vlv', name: 'Control valves', hue: '#ff8a3d', d: 'Stroke tests and signatures' }, { id: 'trb', name: 'Troubleshooting', hue: '#c79bff', d: 'A multimeter and a live loop' }];
  const clock = s => { s = Math.max(0, Math.round(s)); return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
  return { UNITS, U: Object.fromEntries(UNITS.map(u => [u.id, u])), S: { t: 0, alarms: {}, done: {}, log: [], trips: [], stats: {} }, on() { }, clock, clamp: INST.clamp, MAP: { name: 'Instrument Shop', shop: true, seal: 'TECHNICIAN', certLine: 'in the Operator Arena Instrument Shop' } };
})();

window.APP = (() => {
  const $ = id => document.getElementById(id), esc = LABS.esc, MK = 'arena-inst', { SCN } = CONTENT;
  const store = { get(k, d) { try { const v = localStorage.getItem(MK + '.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(MK + '.' + k, JSON.stringify(v)); } catch { } } };
  const EMBED = /[?&]embed=1/.test(location.search) && window.parent !== window;
  let J = null, exam = false;
  const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4200); };
  const modal = h => { $('modalBody').innerHTML = h; $('modal').classList.add('on'); $('modalBody').scrollTop = 0; };
  const closeModal = () => $('modal').classList.remove('on');

  // ---------- the job frame ----------
  // A job that is left, or a reload in the middle of one: every step is written down with the seed, so the same job can be opened again and played back to where it was.
  let pend = null, askNext = null;
  const keep = () => { if (!EMBED) store.set('job', { h: J.hash, title: J.def.title, tag: J.w.id || '', min: J.min, seed: J.seed, log: J.log, at: Date.now() }); };
  const kept = () => { const k = store.get('job', null); return k && !EMBED && Date.now() - k.at < 7 * 864e5 ? k : null; };
  // true when another job is open and the question is on the screen
  function ask(h, title) { const k = kept(); if (!k || k.h === h) return false; askNext = h; modal(`<h2>${esc(k.title)} is still open</h2><p>You are ${Math.max(1, Math.round(k.min))} min into that job. Starting ${esc(title)} ends it without a score.</p><div class="mbtns"><button class="pri" data-m="sw-back">Back to ${esc(k.title)}</button><button data-m="sw-go">Start ${esc(title)}</button></div>`); return true; }
  const bar = document.createElement('div'); bar.className = 'resbar'; bar.setAttribute('role', 'status'); bar.hidden = true; bar.innerHTML = '<div><small></small><b></b></div><button class="pri" data-r="go">Resume</button><button data-r="no">Drop</button>'; document.querySelector('header.site').after(bar);
  bar.onclick = e => { const q = e.target.closest('[data-r]'); if (!q) return; if (q.dataset.r === 'no') { store.set('job', null); jobBar(); } else { const k = kept(); if (k) location.hash = k.h; } };
  function jobBar() { const k = kept(); bar.hidden = !k || !!J; if (k) { bar.querySelector('small').textContent = `Job open · ${tm(k.min)}`; bar.querySelector('b').textContent = k.title + (k.tag ? ' ' + k.tag : ''); } }
  function record(lab) { let deep = 0; for (const f of ['act', 'input']) { const g = lab[f]; if (g) lab[f] = function (a, v) { if (!deep) { J.log.push([f, a, v, +J.since.toFixed(1)]); J.since = 0; } deep++; try { return g.call(this, a, v); } finally { deep--; if (!deep && J && J.lab === lab && !J.over) keep(); } }; } }
  function replay(log) { for (const [f, a, v, dt] of log) { if (J.over) return; for (let t = 0; t < Math.min(dt, 30); t += .1) J.lab.tick(.1); J.since = dt; if (f === 'hint') hint(); else J.lab[f](a, v); } J.show = false; }
  function hint() { J.show = true; J.hints++; J.log.push(['hint', 0, 0, +J.since.toFixed(1)]); J.since = 0; keep(); coach(); }
  function openJob(def, seed) {
    if (J && J.rig) J.rig.stop && J.rig.stop();
    const old = pend; pend = null; seed = old ? old.seed : seed || Math.random().toString(36).slice(2, 9); const el = $('job');
    J = {
      def, seed, cfg: def.cfg, R: INST.rng(seed), d: {}, min: 0, el, guided: def.guided && !exam, hints: 0, t0: Date.now(), msg: null, lab: null, rig: null, w: null, over: false, log: [], since: 0, hash: location.hash,
      time(m) { J.min += m; const n = el.querySelector('[data-jt]'); if (n) n.textContent = tm(); },
      // a deduction, written down once per kind
      ding(k, t, pts, why) { if (J.d[k]) return; J.d[k] = { t, pts, why }; if (!J.closing) { J.say(why, 1); } },
      say(t, bad) { J.msg = [t, bad]; const n = el.querySelector('.jmsg'); if (n) { n.innerHTML = msgHtml(); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); } },
      redraw() { draw(); }, doAct(a, v) { J.lab.act(a, v); }, finish() { debrief(); }, top() { const p = el.querySelector('.jpanel'); if (p) p.scrollTop = 0; },
    };
    J.lab = LABS[def.lab](J); record(J.lab); const u = PL.U[def.unit], w = J.w;
    el.innerHTML = `<div class="jhead" style="--c:${u.hue}"><button class="jx" data-j="leave" aria-label="Leave the job">‹</button><div class="jt"><small>${esc(u.name)} · ${esc(w.plant)}${w.unit ? '<span class="jun"> · ' + esc(w.unit) + '</span>' : ''}</small><b>${esc(def.title)}${w.id ? ` <code>${esc(w.id)}</code>` : ''}</b></div><div class="jclk"><small>Job time</small><b data-jt>${tm()}</b></div>${J.guided ? '' : '<button class="jhint" data-j="hint">Hint</button>'}</div>
      <div class="jgrid lab-${def.lab}"><div class="jstagew"><div class="jstage" id="jstage"></div></div><div class="jside"><div class="jcoach" id="jcoach"></div><div class="jmsg" role="status">${msgHtml()}</div><div class="jpanel" id="jpanel"></div></div></div>`;
    document.body.classList.add('injob'); J.panelEl = $('jpanel'); J.lab.stage($('jstage')); draw(); if (old) { try { replay(old.log); } catch (e) { console.error('job', e); } if (J && !J.over) { draw(); toast('Your job is back where you left it.'); } } else { if (!J.guided) J.say(J.lab.brief ? J.lab.brief() : def.brief); keep(); } loop(); scrollTo(0, 0);
  }
  const tm = x => { const m = Math.round(x == null ? J.min : x); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`; };
  const msgHtml = () => J && J.msg ? `<p class="${J.msg[1] ? 'bad' : ''}">${esc(J.msg[0])}</p>` : '';
  function draw() {
    if (!J || J.over) return; const p = J.panelEl, a = document.activeElement, keep = a && p.contains(a) && a.dataset.i ? [a.dataset.i, a.selectionStart] : null, top = p.scrollTop, oldTab = p.dataset.tab;
    p.innerHTML = J.lab.panel(); const nt = (p.querySelector('.jtabs .on') || {}).dataset?.v || ''; p.dataset.tab = nt; p.scrollTop = nt === oldTab ? top : 0; if (keep) { const n = p.querySelector(`[data-i="${keep[0]}"]`); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(keep[1], keep[1]); } catch { } } }
    J.lab.tick(0); coach();
  }
  function coach() {
    const c = $('jcoach'), n = J.guided || J.show ? J.lab.next() : null; J.el.querySelectorAll('.cue').forEach(x => x.classList.remove('cue')); if (J.rig) J.rig.mark(null);
    if (!n) { c.hidden = true; return; } c.hidden = false; c.innerHTML = `<b>${J.guided ? 'Next' : 'Hint'}</b><span>${n[0].replace(/^([^<]*)$/, (_, t) => esc(t))}</span>`;
    if (n[1] != null) { const [a, v] = n[1].split(/:(.*)/s), t = J.el.querySelector(`[data-a="${a}"]${v ? `[data-v="${v}"]` : v === '' ? '[data-v=""]' : ''}`); if (t) { t.classList.add('cue'); if (J.guided && t.closest('.jpanel')) { const p = J.panelEl, r = t.getBoundingClientRect(), q = p.getBoundingClientRect(); if (getComputedStyle(p).overflowY !== 'visible' && (r.bottom > q.bottom - 6 || r.top < q.top)) p.scrollTop += r.top - q.top - q.height / 2; } } }
    if (n[2] && J.rig) J.rig.mark(n[2]);
  }
  let raf = 0, lt = 0;
  function loop() { cancelAnimationFrame(raf); lt = performance.now(); const f = n => { if (!J || J.over) return; raf = requestAnimationFrame(f); const dt = Math.min(.1, (n - lt) / 1000); lt = n; J.since += dt; try { J.lab.tick(dt); } catch (e) { console.error(e); } }; raf = requestAnimationFrame(f); }
  function leave() { if (J) { if (!J.over && !J.log.length && !EMBED) store.set('job', null); J.over = true; J.rig && J.rig.stop(); } J = null; document.body.classList.remove('injob'); $('job').innerHTML = ''; }

  document.addEventListener('click', e => {
    const j = e.target.closest('[data-j]'); if (j && J) { if (j.dataset.j === 'leave') { if (EMBED) return tell('close'); if (J.log.length && !J.over) toast('Your job is kept. Pick it up from the bar at the top.'); location.hash = 'assignments'; } if (j.dataset.j === 'hint') { hint(); setTimeout(() => $('jcoach').scrollIntoView({ block: 'nearest' }), 30); } return; }
    const b = e.target.closest('#job [data-a]'); if (b && J && !J.over && !b.disabled) { if (J.show) J.show = false; J.lab.act(b.dataset.a, b.dataset.v); if (J && !J.over) coach(); return; }
    const m = e.target.closest('#modal [data-m]'); if (m) { const k = m.dataset.m; if (k === 'again') { closeModal(); openJob(J ? J.def : last.def); } else if (k === 'next') { closeModal(); const n = nextJob(); n ? go(n.id) : location.hash = 'assignments'; } else if (k === 'list') { closeModal(); location.hash = 'assignments'; } else if (k === 'call') { closeModal(); callout(); } else if (k === 'sw-back') { closeModal(); const h = kept().h; if (location.hash === h) route(); else location.hash = h; } else if (k === 'sw-go') { closeModal(); store.set('job', null); if (location.hash === askNext) route(); else location.hash = askNext; } else if (k === 'back') tell('close'); else ArenaX.modal(k, m); return; }
    const s = e.target.closest('[data-start]'); if (s) { exam = false; go(s.dataset.start); return; } const c = e.target.closest('[data-call]'); if (c) { callout(c.dataset.call || undefined); return; }
  });
  document.addEventListener('input', e => { const i = e.target.closest('#job [data-i]'); if (i && J) J.lab.input(i.dataset.i, i.value); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('#job input[data-i^="in"]')) { const b = J.panelEl.querySelector('[data-a=send]'); b && b.click(); } if (e.key === 'Escape' && $('modal').classList.contains('on') && !J) closeModal(); });

  // ---------- debrief ----------
  let last = null;
  function debrief() {
    if (J.over) return; J.closing = true; const D = J.def, F = J.lab.finish(), over = J.min - D.limit / 60; if (over > 0) J.ding('late', `${Math.round(over)} minutes over the job time`, Math.min(15, Math.ceil(over / 4)), 'Walks and repairs cost the most. Decide from a reading before you move.'); if (J.hints) J.ding('hint', `${J.hints} hint${J.hints > 1 ? 's' : ''}`, Math.min(20, J.hints * 4), 'Fine while you learn. Try the next one without.');
    const pen = Object.values(J.d); let score = Math.max(0, 100 - pen.reduce((a, p) => a + p.pts, 0)); if (!F.main) score = Math.min(score, 40); score = Math.round(score); J.over = true; store.set('job', null); J.rig && J.rig.mark(null);
    const col = score >= 75 ? '#3ecf6e' : score >= 50 ? '#f2c200' : '#ff6a5a', best = store.get('best', {}), prev = best[D.id], custom = !!D.call;
    if (!custom && (prev == null || score > prev)) { best[D.id] = score; store.set('best', best); }
    const lg = store.get('log', []); lg.unshift({ at: Date.now(), id: D.id, t: D.title, unit: D.unit, tag: J.w.id, site: J.w.site, score, min: Math.round(J.min), f: F.title, ok: F.main }); store.set('log', lg.slice(0, 60)); if (custom) { const st = store.get('streak', { n: 0, best: 0, tot: 0 }); st.tot++; st.n = score >= 75 ? st.n + 1 : 0; st.best = Math.max(st.best, st.n); store.set('streak', st); }
    last = { def: D, F }; const nx = nextJob(), st = custom && store.get('streak');
    modal(`<p class="note">${esc(D.title)}${J.w.id ? ' · ' + esc(J.w.id) : ''} · ${esc(J.w.plant)} · job time ${tm()}</p><div class="score" style="color:${col}">${score}<small> / 100</small></div><p class="grade" style="color:${col}">${score >= 90 ? 'Clean job' : score >= 75 ? 'Good job' : score >= 50 ? 'Pass' : 'Not yet'}${st && st.n > 1 ? ` · ${st.n} good call-outs in a row` : ''}</p>
      <div class="truth"><h4>${esc(F.title)}</h4><div class="tr1">${F.truth}</div><p>${F.why}</p>${F.chart || ''}</div>
      <ul class="deb">${F.objs.map(o => `<li><b class="${o[1] ? 'ok' : 'bad'}">${o[1] ? '✓' : '✗'}</b> ${esc(o[0])}</li>`).join('')}</ul>${pen.length ? `<h4>What cost you points</h4><ul class="deb pens">${pen.map(p => `<li><b>−${p.pts}</b><div>${esc(p.t)}<small>${esc(p.why)}</small></div></li>`).join('')}</ul>` : '<p class="note">Nothing to take points for.</p>'}
      <div class="mbtns">${EMBED ? '<button class="pri" data-m="back">Back to the plant</button>' : custom ? '<button class="pri" data-m="call">Next call-out</button><button data-m="list">All jobs</button>' : `${nx && !exam ? `<button class="pri" data-m="next">Next: ${esc(nx.title)}</button>` : ''}<button class="${nx && !exam ? '' : 'pri'}" data-m="again">Do it again, new numbers</button><button data-m="list">All jobs</button>`}</div>`);
    if (EMBED) tell('done', { tag: J.w.id, fixed: F.main, fault: J.fault, text: F.main ? (J.fault === 'none' ? 'checked, the instrument is healthy and the reading is true' : `found and fixed: ${F.title.toLowerCase()}`) : 'checked, but the fault was not found', score });
    if (!custom) { const def = Object.assign({}, D, { obj: F.objs.map(o => ({ t: o[0], k: o[2] })) }); PL.S.t = J.min * 60; document.dispatchEvent(new CustomEvent('arena:result', { detail: { def, score, pen: pen.map(p => [p.t, p.pts]), st: F.objs.map(o => o[1] ? 'ok' : 'bad'), t: J.min * 60, stats: { trips: J.d.auto || J.d.permit || J.d.live ? 1 : 0, crit: ['ventlive', 'three', 'trap', 'short', 'side'].filter(k => J.d[k]).length, alarms: 0 }, hint: !!J.hints, prevBest: prev, mainFail: !F.main } })); }
    updNav();
  }
  const nextJob = () => { const b = store.get('best', {}); return SCN.find(s => b[s.id] == null); };
  const tell = (k, o) => { try { parent.postMessage(Object.assign({ inst: k }, o), location.origin === 'null' ? '*' : location.origin); } catch { } };

  // ---------- call-outs: any transmitter on any map, any fault ----------
  function callout(site) { const h = 'callout/' + (site || Math.random().toString(36).slice(2, 7)) + (site ? '//' + Math.random().toString(36).slice(2, 6) : ''); if (!ask('#' + h, 'the call-out')) location.hash = h; }
  function startCall(parts) {
    const q = new URLSearchParams(location.search), site = SITES[parts[0]] ? parts[0] : null, tag = site && parts[1] ? decodeURIComponent(parts[1]) : null, f = q.get('f'); exam = false;
    const easy = store.get('streak', { tot: 0 }).tot < 2 ? ['fuse', 'open', 'rev', 'dead', 'knife', 'high'] : Object.keys(LABS.TF), kinds = f && LABS.TF[f] ? [f] : easy;
    openJob({ id: 'callout', unit: 'trb', level: 2, title: tag ? 'Instrument check' : 'Call-out', lab: 'trouble', cfg: { kinds, site, tag: tag ? [site, tag] : null, v: q.has('v') ? +q.get('v') : null, z: q.has('z') ? +q.get('z') : null }, limit: 7200, brief: '', call: true });
  }

  // ---------- views ----------
  const go = id => { if (ask('#job/' + id, SCN.find(s => s.id === id).title)) return; if (location.hash === '#job/' + id) route(); else location.hash = 'job/' + id; };
  const dots = l => '●'.repeat(l) + '○'.repeat(3 - l);
  let afl = 'all'; const ORD = ['portline', 'lng', 'nh3', 'chem', 'h2', 'off', 'nuc']; // the plants in the home page's order
  function renderJobs() {
    const best = store.get('best', {}), pts = SCN.reduce((a, s) => a + (best[s.id] || 0), 0), n = SCN.filter(s => best[s.id] != null).length, st = store.get('streak', { n: 0, best: 0, tot: 0 });
    $('aprog').innerHTML = `<div class="iprog"><div><small>Jobs done</small><b>${n}<em>/${SCN.length}</em></b></div><div><small>Points</small><b>${pts}<em>/${SCN.length * 100}</em></b></div><div><small>Call-outs</small><b>${st.tot}</b></div><div><small>Best run</small><b>${st.best}</b></div></div>`;
    $('afilter').innerHTML = [['all', 'All'], ...PL.UNITS.map(u => [u.id, u.name])].map(([k, t]) => `<button data-af="${k}" aria-pressed="${afl === k}">${t}</button>`).join(''); $('afilter').querySelectorAll('button').forEach(b => b.onclick = () => { const x = $('afilter').scrollLeft; afl = b.dataset.af; renderJobs(); $('afilter').scrollLeft = x; });
    $('acards').innerHTML = SCN.filter(s => afl === 'all' || s.unit === afl).map(s => { const u = PL.U[s.unit], b = best[s.id]; return `<article class="acard" style="--c:${u.hue}"><div class="meta"><span>${u.name}</span><span class="dots" aria-label="Difficulty ${s.level} of 3">${dots(s.level)}</span><span>${s.guided ? 'Guided' : 'Unguided'}</span></div><h3>${esc(s.title)}</h3><p>${esc(s.brief)}</p><div class="row arow"><span class="meta">${b != null ? `<span class="best">Best score ${b}</span>` : '<span>Not done yet</span>'}</span><button class="pri" data-start="${s.id}">Start</button></div></article>`; }).join('');
    $('callb').innerHTML = `<div><h3>Call-outs from the plants</h3><p>Any of ${Object.values(SITES).reduce((a, s) => a + s.tags.length, 0)} real transmitters on the seven maps, with one of ${Object.keys(LABS.TF).length - 1} faults or none at all. New every time. Good for keeping your hand in.</p></div><div class="cbs"><button class="pri" data-call="">Take the next call</button>${Object.entries(SITES).sort((a, b) => ORD.indexOf(a[0]) - ORD.indexOf(b[0])).map(([k, s]) => `<button data-call="${k}" style="--c:${s.hue}">${s.name}</button>`).join('')}</div>`;
    document.dispatchEvent(new CustomEvent('arena:assign', { detail: { filter: afl } }));
  }
  function renderLog() {
    const lg = store.get('log', []), best = store.get('best', {}), qz = store.get('quiz', {}); const sk = PL.UNITS.map(u => { const s = SCN.filter(q => q.unit === u.id), p = s.filter(q => best[q.id] != null), avg = s.reduce((a, q) => a + (best[q.id] || 0), 0) / s.length; return { u, p: p.length, n: s.length, v: avg * .85 + (qz[u.id] ? 15 : 0) }; });
    const ov = Math.round(sk.reduce((a, r) => a + r.v, 0) / sk.length), weak = sk.slice().sort((a, b) => a.v - b.v)[0], nx = SCN.find(s => s.unit === weak.u.id && (best[s.id] == null || best[s.id] < 80)) || nextJob();
    $('logRoot').innerHTML = `<div class="phead"><div class="pid"><div class="pav" aria-hidden="true">${ov}</div><div><b class="ilv">${ov >= 85 ? 'Lead technician' : ov >= 60 ? 'Senior technician' : ov >= 35 ? 'Technician' : ov >= 10 ? 'Junior technician' : 'New starter'}</b><p class="note">Skill ${ov} of 100, from your best score on every job and the lesson checks.</p></div></div>${nx ? `<div class="inx"><p class="note">Work on <b>${weak.u.name.toLowerCase()}</b> next.</p><button class="pri" data-start="${nx.id}">${esc(nx.title)}</button></div>` : ''}</div>
      <div class="pgrid"><section class="pcard"><h3>Skills</h3><ul class="punits">${sk.map(r => `<li><span><i style="background:${r.u.hue}"></i>${r.u.name}</span><em>${r.p}/${r.n}</em><i class="pb"><u style="width:${r.v.toFixed(0)}%;background:${r.u.hue}"></u></i><b>${Math.round(r.v)}</b></li>`).join('')}</ul><p class="note">Jobs count for 85 points, the lesson check for 15.</p></section>
      <section class="pcard"><h3>Job cards</h3>${lg.length ? `<ul class="jlog">${lg.slice(0, 14).map(r => `<li><b style="color:${r.score >= 75 ? '#3ecf6e' : r.score >= 50 ? '#f2c200' : '#ff6a5a'}">${r.score}</b><div><span>${esc(r.t)}${r.tag ? ` <code>${esc(r.tag)}</code>` : ''}</span><small>${new Date(r.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${r.site && SITES[r.site] ? ' · ' + SITES[r.site].name : ''} · ${esc(r.f)}</small></div></li>`).join('')}</ul>` : '<p class="note">Every job you close is filed here with the tag, the fault and your score.</p>'}</section></div>`;
  }
  let heroRig = null;
  function home() {
    const el = $('heroGl'); if (!el || !Rig3D.ok) { el && el.classList.add('no3d'); return; } heroRig = Rig3D.mount(el, 'valve', () => { }); if (!heroRig) return; const v = INST.valve(); v.run(50, 10); const t0 = performance.now(); const f = () => { if (!heroRig || !$('v-home').classList.contains('on')) return; requestAnimationFrame(f); const t = (performance.now() - t0) / 1000; v.cmd = 50 + 42 * Math.sin(t * .55); v.step(.034); heroRig.set({ x: v.x, ind: v.ind, cmd: v.cmd, out: v.p, supply: 1.6 }); }; f();
    const b = store.get('best', {}), n = nextJob(); $('homeUnits').innerHTML = PL.UNITS.map((u, i) => { const s = SCN.filter(q => q.unit === u.id), d = s.filter(q => b[q.id] != null).length; return `<article class="mcard" style="--c:${u.hue}"><span class="mnum">${i + 1}</span><h3>${u.name}</h3><p>${LEARN[u.id].sum}</p><div class="mfoot"><small>${d}/${s.length} jobs</small><a href="#learn/${u.id}">Lesson</a><button data-start="${(s.find(q => b[q.id] == null) || s[0]).id}">${d ? 'Next job' : 'First job'}</button></div></article>`; }).join(''); if (n) $('hcta').textContent = Object.keys(b).length ? 'Next job: ' + n.title : 'Start the first job';
    if (n) $('hcta').onclick = () => go(n.id);
  }
  function updNav() { const b = store.get('best', {}), n = SCN.filter(s => b[s.id] != null).length; document.querySelectorAll('[data-jn]').forEach(e => e.textContent = n ? `${n}/${SCN.length}` : ''); }

  async function route() {
    const h = location.hash.slice(1) || 'home', parts = h.split('/'), v = parts[0]; closeModal(); if (heroRig) { heroRig.stop(); heroRig = null; } leave(); { const k = kept(); pend = k && k.h === location.hash ? k : null; } setTimeout(jobBar, 0);
    const x = ArenaX.views[v], id = v === 'job' || v === 'callout' ? 'job' : x || $('v-' + v) ? v : 'home'; document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + id)); document.body.dataset.view = id;
    const nv = id === 'job' ? 'assignments' : id; document.querySelectorAll('.site nav a').forEach(a => a.getAttribute('href') === '#' + nv ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); scrollTo(0, 0);
    if (v === 'job') { const d = SCN.find(s => s.id === parts[1]); if (!d) return location.replace('#assignments'); const ex = await NET.kvGet('exam.' + MK); exam = !!(ex && ex.ids[ex.idx] === d.id); openJob(d); } else if (v === 'callout') startCall(parts.slice(1)); else if (x) x(parts[1]); else if (id === 'assignments') renderJobs(); else if (id === 'log') renderLog(); else if (id === 'learn') LEARN.render(parts[1], store); else if (id === 'home') home();
    updNav();
  }
  addEventListener('hashchange', route);
  // scores brought in with a career code count as bests here too
  async function start() { if (EMBED) document.body.classList.add('embed'); await NET.ready; const b = store.get('best', {}); for (const [k, p] of Object.entries(await NET.personalBests(MK))) if (SCN.some(s => s.id === k) && (b[k] == null || p.score > b[k])) b[k] = p.score; store.set('best', b); route(); tell('ready'); }
  return { start, startScn: d => { closeModal(); go(d.id); }, endRun: closeModal, toast, store, go, job: () => J, openJob };
})();
