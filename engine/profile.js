/* Portline operator profile: tracks how the player runs the plant, scores it on several metrics, and turns that into insights */
window.Profile = (() => {
  const MK = window.MAPKEY || 'arena-lng', KEY = MK + '.profile';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const best = () => { if (window.APP && APP.store) return APP.store.get('best', {}) || {}; try { return JSON.parse(localStorage.getItem(MK + '.best')) || {}; } catch { return {}; } };
  const fresh = () => ({ name: 'Operator', since: Date.now(), simSec: 0, sessions: 0, alarms: 0, acks: [], trips: 0, crit: 0, sp: 0, mode: 0, ops: 0, fieldReq: 0, fieldDone: 0, decN: 0, dec1: 0, models: {}, lib: {}, explode: 0, cut: 0, night: 0, history: [], days: {} }), D = Object.assign(fresh(), load());
  let dirty = false, kept = null; const MIR = !!(window.Mirror && Mirror.on), save = () => { if (!MIR && !kept) dirty = true; }; // a second screen only shows the record, the first window keeps it
  setInterval(() => { if (dirty) { dirty = false; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch { } } }, 2000);
  addEventListener('pagehide', () => { if (!MIR && dirty) try { localStorage.setItem(KEY, JSON.stringify(D)); } catch { } });
  // two windows of one plant keep one record: what the other one wrote is added to what this one knows, nothing is lost
  const merge = d => { for (const k in d) { const a = D[k], b = d[k]; if (k === 'history') { const s = new Set(a.map(h => h.at + h.id)); D.history = a.concat(b.filter(h => !s.has(h.at + h.id))).sort((x, y) => y.at - x.at).slice(0, 40); } else if (typeof b === 'number') D[k] = k === 'since' ? Math.min(a || b, b) : Math.max(a || 0, b); else if (Array.isArray(b)) { if (b.length > a.length) D[k] = b; } else D[k] = b && typeof b === 'object' ? Object.assign({}, a, b) : b; } };
  const flush = () => { if (!MIR) { dirty = false; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch { } } };
  addEventListener('storage', e => { if (e.key !== KEY) return; if (!e.newValue) Object.assign(D, fresh()); else MIR ? Object.assign(D, load()) : merge(load()); });
  if (!MIR) D.sessions++; D.days[new Date().toISOString().slice(0, 10)] = 1; save();

  // ---------- tracking ----------
  const seen = new Map(); let lastT = null, lastDone = 0;
  function poll() {
    const S = window.PL && PL.S; if (!S || window.CREW && CREW.role === 'instructor') return;
    if (lastT != null && S.t > lastT && S.t - lastT < 3600) { D.simSec += S.t - lastT; save(); }
    lastT = S.t;
    { const nd = Object.keys(S.done || {}).length; if (nd > lastDone) { D.fieldDone += nd - lastDone; save(); } lastDone = nd; }
    for (const [k, a] of Object.entries(S.alarms)) {
      const id = k + '@' + Math.round(a.t || 0); let r = seen.get(id);
      if (!r) { r = { acked: !!a.acked }; seen.set(id, r); if (!a.acked && S.t > 1) { D.alarms++; if (a.crit) D.crit++; save(); } }
      if (!r.acked && a.acked) { r.acked = true; if (S.t > 1) { D.acks.push(Math.max(0, Math.round(S.t - (a.t || S.t)))); if (D.acks.length > 200) D.acks.shift(); save(); } }
    }
    if (seen.size > 600) { const it = seen.keys(); for (let i = 0; i < 200; i++) seen.delete(it.next().value); }
  }
  let tripsSeen = 0;
  function hook() {
    if (!window.PL || !PL.on || !PL.S) return setTimeout(hook, 200);
    tripsSeen = PL.S.trips.length;
    PL.on('reset', () => { lastT = PL.S.t; lastDone = Object.keys(PL.S.done || {}).length; tripsSeen = PL.S.trips.length; seen.clear(); for (const [k, a] of Object.entries(PL.S.alarms)) seen.set(k + '@' + Math.round(a.t || 0), { acked: true }); });
    PL.on('alarm', () => { if (PL.S.trips.length > tripsSeen) { D.trips += PL.S.trips.length - tripsSeen; tripsSeen = PL.S.trips.length; save(); } });
    PL.on('log', () => { const g = PL.S.log[PL.S.log.length - 1]; if (!g || g.t < 0) return; if (g.kind === 'op') { D.ops++; if (/\bSP\b|setpoint/i.test(g.text)) D.sp++; if (/\b(AUTO|MAN|CAS)\b/.test(g.text)) D.mode++; save(); } });
    if (PL.dispatch) { const o = PL.dispatch; PL.dispatch = function () { const r = o.apply(this, arguments); if (!r || r === true || typeof r === 'object') { D.fieldReq++; save(); } return r; }; }
    if (window.Models && Models.open) { const o = Models.open; Models.open = function (st, key) { if (key) { D.models[key] = 1; save(); } return o.apply(this, arguments); }; }
    setInterval(poll, 1000);
  }
  hook();
  addEventListener('hashchange', () => { const m = location.hash.match(/^#library\/(\d+)/); if (m) { D.lib[m[1]] = 1; save(); } });
  document.addEventListener('input', e => { if (e.target.id === 'mvEx' && +e.target.value > 0.3 && !e.target._pc) { e.target._pc = 1; D.explode++; save(); } });
  document.addEventListener('click', e => { if (e.target.closest('#mvCut')) { D.cut++; save(); } if (e.target.closest('[data-night]')) { D.night++; save(); } });

  function shift(def, score, pen, G) {
    if (G) { D.decN += G.nCalls; D.dec1 += G.first; }
    D.history.unshift({ id: def.id, title: def.title, unit: def.unit, score, at: Date.now(), sim: Math.round(PL.S.t), pen: (pen || []).map(p => p[0]).slice(0, 4) });
    D.history = D.history.slice(0, 40); flush(); updNav();
  }

  // practice after a rewind (engine/rewind.js) leaves no trace: the record is put aside and comes back as it was
  const hold = on => { if (on && !kept) { flush(); kept = JSON.stringify(D); } else if (!on && kept) { Object.assign(D, JSON.parse(kept)); kept = null; merge(load()); } };

  // ---------- scoring ----------
  const RANKS = [[0, 'Trainee operator'], [0.15, 'Console operator'], [0.35, 'Panel operator'], [0.6, 'Senior panel operator'], [0.85, 'Shift supervisor']];
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function metrics() {
    const { SCN, LIB } = window.CONTENT, B = best(), played = SCN.filter(s => B[s.id] != null), pts = played.reduce((a, s) => a + B[s.id], 0);
    const hrs = D.simSec / 3600, modelKeys = new Set(LIB.filter(l => window.Models && Models.has(l) && !l.steps && !l.ce).map(l => Models.keyFor(l)));
    const seenModels = Object.keys(D.models).filter(k => modelKeys.has(k)).length, refs = LIB.map((l, i) => [l, i]).filter(([l]) => l.steps || l.ce || /^(Concept|Procedure)/.test(l.n)), seenRefs = refs.filter(([, i]) => D.lib[i]).length;
    const med = median(D.acks);
    const M = [
      { k: 'perf', n: 'Shift performance', w: 0.24, v: played.length ? pts / played.length : null, d: played.length ? `Average best score ${Math.round(pts / played.length)} across ${played.length} assignment${played.length > 1 ? 's' : ''}` : 'No graded shifts yet' },
      { k: 'prog', n: 'Progress', w: 0.14, v: played.length ? pts / (SCN.length * 100) * 100 : null, d: `${Math.round(pts)} of ${SCN.length * 100} points · ${played.length}/${SCN.length} played` },
      { k: 'alarm', n: 'Alarm response', w: 0.15, v: D.acks.length >= 3 ? clamp(100 - (Math.log(Math.max(15, med) / 15) / Math.log(20)) * 100, 0, 100) : null, d: D.acks.length >= 3 ? `Median ${fmtS(med)} to acknowledge over ${D.acks.length} alarms` : `${D.acks.length} of 3 acknowledged alarms needed` },
      { k: 'stab', n: 'Plant stability', w: 0.15, v: hrs >= 0.25 ? clamp(100 - (D.trips / hrs) * 22 - (D.crit / hrs) * 5, 0, 100) : null, d: hrs >= 0.25 ? `${D.trips} trip${D.trips === 1 ? '' : 's'} and ${D.crit} critical alarm${D.crit === 1 ? '' : 's'} in ${hrs.toFixed(1)} h of plant time` : `${Math.round(D.simSec / 60)} of 15 plant minutes needed` },
      { k: 'fin', n: 'Control finesse', w: 0.12, v: played.length ? played.filter(s => B[s.id] >= 90).length / played.length * 70 + clamp(D.sp / 25, 0, 1) * 30 : null, d: played.length ? `${played.filter(s => B[s.id] >= 90).length} clean shifts (90+) · ${D.sp} setpoint moves` : 'Play a shift to score this' },
      { k: 'know', n: 'Equipment knowledge', w: 0.12, v: seenModels + seenRefs ? seenModels / Math.max(1, modelKeys.size) * 75 + seenRefs / Math.max(1, refs.length) * 25 : null, d: `${seenModels} of ${modelKeys.size} 3D models explored · ${seenRefs}/${refs.length} concepts and procedures` },
      { k: 'dec', n: 'Decisions', w: 0.08, v: D.decN >= 3 ? D.dec1 / D.decN * 100 : null, d: D.decN >= 3 ? `${D.dec1} of ${D.decN} decisions right the first time` : `${D.decN} of 3 decisions needed` },
    ];
    const av = M.filter(m => m.v != null), wsum = av.reduce((a, m) => a + m.w, 0), coverage = wsum;
    let overall = wsum ? av.reduce((a, m) => a + m.v * m.w, 0) / wsum : 0; overall *= 0.55 + 0.45 * coverage; // unproven metrics hold the rating back
    const pc = pts / (SCN.length * 100), rk = RANKS.filter(r => pc >= r[0]).pop(), nx = RANKS.find(r => r[0] > pc);
    return { M, overall: Math.round(overall), coverage, played, pts, SCN, LIB, B, rank: rk[1], next: nx ? { n: nx[1], need: Math.ceil(nx[0] * SCN.length * 100 - pts) } : null, rankPc: pc, seenModels, modelKeys };
  }
  const fmtS = s => s == null ? '--' : s < 90 ? Math.round(s) + ' s' : (s / 60).toFixed(1) + ' min';
  const tier = v => v >= 90 ? ['Elite', '#3ecf6e'] : v >= 75 ? ['Strong', '#7bd88f'] : v >= 55 ? ['Solid', '#f2c200'] : v >= 35 ? ['Developing', '#ffa24a'] : ['Getting started', '#ff7a5c'];

  function insights(X) {
    const out = [], { SCN, LIB, B } = X, by = Object.fromEntries(X.M.map(m => [m.k, m]));
    const unplayed = SCN.filter(s => B[s.id] == null).sort((a, b) => a.level - b.level), weakest = SCN.filter(s => B[s.id] != null).sort((a, b) => B[a.id] - B[b.id])[0];
    if (!X.played.length) out.push({ p: 100, t: 'Run your first graded shift', d: `Every metric starts with a scored assignment. "${unplayed[0].title}" is a guided one that walks you through it.`, a: ['Start it', '!' + unplayed[0].id] });
    if (weakest && B[weakest.id] < 75) out.push({ p: 90 - B[weakest.id] / 2, t: `Replay "${weakest.title}"`, d: `Your best there is ${B[weakest.id]}. The debrief lists every deduction, so a second run usually adds 20+ points.`, a: ['Play it again', '!' + weakest.id] });
    if (unplayed.length && X.played.length) out.push({ p: 55 + unplayed.length, t: `${unplayed.length} assignment${unplayed.length > 1 ? 's' : ''} not tried yet`, d: `${X.next ? `${X.next.need} more points make you ${X.next.n}. ` : ''}Every new assignment counts from its first run, and your best score stays.`, a: ['See the list', '#assignments'] });
    const al = by.alarm; if (al.v != null && al.v < 70) out.push({ p: 85 - al.v / 2, t: 'Acknowledge alarms faster', d: `${al.d}. Aim for under 30 s: acknowledge from the banner first so the horn stops, then work the cause.`, a: ['Open the control room', '#control'] });
    if (al.v == null) out.push({ p: 30, t: 'Build an alarm record', d: 'Run a shift with random faults and acknowledge what comes up. Three acknowledged alarms unlock your alarm response score.', a: ['Free play with faults', '#assignments'] });
    const st = by.stab; if (st.v != null && st.v < 75) out.push({ p: 80 - st.v / 2, t: 'Fewer trips', d: `${st.d}. Most trips come from running a pump dry or overloading it: watch suction level and amps before starting standby pumps.`, a: ['Read: start a centrifugal pump', '#library/' + LIB.findIndex(l => /start a centrifugal pump/i.test(l.n))] });
    const kn = by.know; if (kn.v < 60) { const nxt = LIB.findIndex(l => window.Models && Models.has(l) && !l.steps && !l.ce && !D.models[Models.keyFor(l)]); out.push({ p: 50 - kn.v / 3, t: 'Explore more of the equipment library', d: `${kn.d}. ${nxt >= 0 ? `Try the ${LIB[nxt].n.toLowerCase()}: cut it open and explode it to see how it works.` : ''}`, a: ['Open the library', nxt >= 0 ? '#library/' + nxt : '#library'] }); }
    const fi = by.fin; if (fi.v != null && fi.v < 60) out.push({ p: 60 - fi.v / 2, t: 'Go for clean shifts', d: 'A clean shift (90+) means no hints, no trips and no critical alarms. Use trends to catch a drift before it becomes an alarm.', a: ['Open trends', '#trends'] });
    const dc = by.dec; if (dc.v == null) out.push({ p: 20, t: 'Make the calls', d: 'Most assignments ask you two or three decisions while the plant runs. Look at the board first, then answer.', a: ['Pick a board scenario', '#assignments'] }); else if (dc.v < 70) out.push({ p: 75 - dc.v / 2, t: 'Look twice before you decide', d: `${dc.d}. Check the trend and the controller output before you answer: the clue is always on the board.`, a: ['Open trends', '#trends'] });
    return out.sort((a, b) => b.p - a.p).slice(0, 4);
  }

  const BADGES = [
    ['First shift', 'Finish a graded assignment', X => X.played.length >= 1],
    ['Clean shift', 'Score 90 or more', X => X.played.some(s => X.B[s.id] >= 90)],
    ['Five down', 'Play five different assignments', X => X.played.length >= 5],
    ['Every unit', 'Play an assignment on all seven units', X => new Set(X.played.map(s => s.unit)).size >= 7],
    ['Quick hands', 'Median alarm acknowledge under 30 s (10+ alarms)', () => D.acks.length >= 10 && median(D.acks) < 30],
    ['Steady hand', '2 h of plant time with no trips', () => D.simSec >= 7200 && D.trips === 0],
    ['Engineer', 'Explore 25 different 3D models', X => X.seenModels >= 25],
    ['Night shift', 'Run the site in night mode', () => D.night > 0],
    ['Good call', 'Get 20 decisions right the first time', () => D.dec1 >= 20],
    ['Supervisor', 'Reach the top rank', X => !X.next],
  ];

  // ---------- view ----------
  function radar(M) {
    const n = M.length, R = 80, cx = 120, cy = 112, pt = (i, r) => [cx + r * Math.sin(i / n * 6.283), cy - r * Math.cos(i / n * 6.283)];
    const ring = f => M.map((_, i) => pt(i, R * f).join(',')).join(' ');
    const poly = M.map((m, i) => pt(i, R * (m.v == null ? 0.04 : Math.max(0.04, m.v / 100))).join(',')).join(' ');
    return `<svg viewBox="-42 12 324 200" class="radar" role="img" aria-label="Metric radar">${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${ring(f)}" fill="none" stroke="#2a3a57" stroke-width="1"/>`).join('')}${M.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, R)[0]}" y2="${pt(i, R)[1]}" stroke="#2a3a57"/>`).join('')}<polygon points="${poly}" fill="rgba(255,138,61,.28)" stroke="#ff8a3d" stroke-width="2" stroke-linejoin="round"/>${M.map((m, i) => { const [x, y] = pt(i, R + 14), [px, py] = pt(i, R * (m.v == null ? 0.04 : Math.max(0.04, m.v / 100))); return `<circle cx="${px}" cy="${py}" r="3" fill="${m.v == null ? '#4b5b78' : '#ffb36b'}"/><text x="${x}" y="${y + 3}" text-anchor="${Math.abs(x - cx) < 8 ? 'middle' : x > cx ? 'start' : 'end'}" font-size="12.5" fill="#b4c2d8">${({ perf: 'Performance', prog: 'Progress', alarm: 'Alarms', stab: 'Stability', fin: 'Finesse', know: 'Knowledge', dec: 'Decisions' })[m.k]}</text>`; }).join('')}</svg>`;
  }
  function ring(v, col) { const c = 2 * Math.PI * 52; return `<svg viewBox="0 0 128 128" class="pring"><circle cx="64" cy="64" r="52" fill="none" stroke="#1d2a42" stroke-width="12"/><circle cx="64" cy="64" r="52" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" ${v ? '' : 'opacity="0" '}stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 64 64)"/><text x="64" y="70" text-anchor="middle" font-size="34" font-weight="800" fill="#fff" font-family="Archivo,sans-serif">${v}</text><text x="64" y="90" text-anchor="middle" font-size="14" fill="#9fb0c8">of 100</text></svg>`; }

  function render() {
    const root = document.getElementById('profRoot'); if (!root) return;
    const X = metrics(), [tn, tc] = tier(X.overall), ins = insights(X), strengths = X.M.filter(m => m.v != null && m.v >= 70).sort((a, b) => b.v - a.v).slice(0, 2);
    const units = PL.UNITS.map(u => { const s = X.SCN.filter(q => q.unit === u.id), p = s.filter(q => X.B[q.id] != null); return { u, n: s.length, p: p.length, avg: p.length ? p.reduce((a, q) => a + X.B[q.id], 0) / p.length : 0 }; }).filter(r => r.n);
    const med = median(D.acks);
    root.innerHTML = `
    <div class="phead">
      <div class="pid"><div class="pav" aria-hidden="true">${esc(initials(D.name))}</div><div><label class="pname"><span class="sr">Operator name</span><input id="profName" value="${esc(D.name)}" maxlength="28" aria-label="Operator name"></label><p class="note">${esc(X.rank)} · on shift since ${new Date(D.since).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · ${Object.keys(D.days).length} day${Object.keys(D.days).length > 1 ? 's' : ''} active</p>${window.NET && NET.me && NET.me.callsign ? `<p class="note">Leaderboards and certificates show your callsign, <b>${esc(NET.me.callsign)}</b>. <a href="#ranks">Change it</a></p>` : ''}</div></div>
      <div class="pscore">${ring(X.overall, tc)}<div><small>Operator rating</small><b style="color:${tc}">${tn}</b><p class="note">${X.coverage ? `${Math.round(X.coverage * 100)}% of metrics proven. ${X.coverage < 0.99 ? 'Unproven metrics hold the rating back until you build a record.' : 'Every metric has data.'}` : 'Play one assignment and the rating starts to build.'}</p></div></div>
    </div>${window.ArenaX && ArenaX.nextCard ? ArenaX.nextCard() : ''}
    <div class="pgrid${D.history.length || X.played.length ? '' : ' fresh'}">${D.history.length || X.played.length ? '' : `
      <section class="pcard pwhat"><h3>What this page will show</h3><p class="note">Seven sides of running a plant, each scored out of 100 as soon as there is something to measure.</p><ul>${[['Shift performance', 'Your best scores'], ['Progress', 'How much of the plant you have played'], ['Alarm response', 'How fast you acknowledge'], ['Plant stability', 'Trips and critical alarms per hour'], ['Control finesse', 'Clean shifts of 90 or more'], ['Equipment knowledge', 'Machines and procedures you have studied'], ['Decisions', 'Right answers the first time']].map(q => `<li><b>${q[0]}</b><span>${q[1]}</span></li>`).join('')}</ul></section>`}
      <section class="pcard pmet"><h3>Metrics</h3><div class="pmetw">${radar(X.M)}<ul class="pbars">${X.M.map(m => { const [, c] = m.v == null ? ['', '#4b5b78'] : tier(m.v); return `<li><div><b>${m.n}</b><span style="color:${c}">${m.v == null ? '--' : Math.round(m.v)}</span></div><i><u style="width:${m.v == null ? 0 : m.v}%;background:${c}"></u></i><small>${esc(m.d)}</small></li>`; }).join('')}</ul></div></section>
      <section class="pcard pins"><h3>What to work on</h3><ol>${ins.map(i => `<li><b>${esc(i.t)}</b><p>${esc(i.d)}</p>${i.a[1][0] === '!' ? `<button class="mlink" data-first="${esc(i.a[1].slice(1))}">${esc(i.a[0])} ›</button>` : `<a href="${i.a[1]}">${esc(i.a[0])} ›</a>`}</li>`).join('')}</ol>${strengths.length ? `<h4>Strengths</h4><ul class="pstr">${strengths.map(m => `<li><b>${m.n}</b> ${Math.round(m.v)}: ${esc(m.d)}</li>`).join('')}</ul>` : ''}</section>
      <section class="pcard pran"><h3>Rank progress</h3><div class="prank"><b>${esc(X.rank)}</b><span>${X.next ? `${X.next.need} points to ${esc(X.next.n)}` : 'Top rank reached'}</span></div><div class="pladder">${RANKS.map(r => `<span class="${X.rankPc >= r[0] ? 'on' : ''}" style="left:${r[0] * 100}%" title="${esc(r[1])}"><i></i></span>`).join('')}<u style="width:${(X.rankPc * 100).toFixed(1)}%"></u></div><p class="note pladl">${RANKS.map((r, i) => `<span class="${X.rank === r[1] ? 'cur' : ''}">${i + 1}. ${esc(r[1])}</span>`).join('')}</p>
        <h4>Plant mastery</h4><ul class="punits">${units.map(r => `<li><span><i style="background:${r.u.hue}"></i>${esc(r.u.tab || r.u.name)}</span><em>${r.p}/${r.n}</em><i class="pb"><u style="width:${r.avg.toFixed(0)}%;background:${r.u.hue}"></u></i><b>${r.p ? Math.round(r.avg) : '--'}</b></li>`).join('')}</ul></section>
      <section class="pcard pacty"><h3>Activity</h3><dl class="pact">
        <div><dt>Plant time run</dt><dd>${(D.simSec / 3600).toFixed(1)} h</dd></div><div><dt>Sessions</dt><dd>${D.sessions}</dd></div>
        <div><dt>Alarms faced</dt><dd>${D.alarms}</dd></div><div><dt>Median acknowledge</dt><dd>${fmtS(med)}</dd></div>
        <div><dt>Trips</dt><dd>${D.trips}</dd></div><div><dt>Critical alarms</dt><dd>${D.crit}</dd></div>
        <div><dt>Operator actions</dt><dd>${D.ops}</dd></div><div><dt>Setpoint moves</dt><dd>${D.sp}</dd></div>
        <div><dt>Right first time</dt><dd>${D.dec1}/${D.decN}</dd></div><div><dt>Models explored</dt><dd>${X.seenModels}/${X.modelKeys.size}</dd></div></dl></section>
      <section class="pcard phist"><h3>Recent shifts</h3>${D.history.length ? `<ul>${D.history.slice(0, 8).map(h => { const c = h.score >= 75 ? '#3ecf6e' : h.score >= 65 ? '#f2c200' : '#ff9a5c'; return `<li><b style="color:${c}">${h.score}</b><div><span>${esc(h.title)}</span><small>${new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${esc(PL.U[h.unit]?.name || 'Whole site')}${h.pen.length ? ' · ' + esc(h.pen[0]) : ''}</small></div></li>`; }).join('')}</ul>${sparkHist()}` : '<p class="note">No graded shifts yet. Your scores, and what cost you points, will show here.</p>'}</section>
      <section class="pcard pbad"><h3>Milestones <small>${BADGES.filter(b => b[2](X)).length}/${BADGES.length}</small></h3><ul>${BADGES.map(b => { const on = b[2](X); return `<li class="${on ? 'on' : ''}"><i aria-hidden="true">${on ? '★' : '☆'}</i><b>${b[0]}</b><small>${b[1]}</small></li>`; }).join('')}</ul></section>
    </div>
    <p class="note pfoot">Progress is kept in this browser. <button class="mlink" id="profReset">Reset profile</button></p>`;
    const inp = document.getElementById('profName'); inp.onchange = () => { D.name = inp.value.trim() || 'Operator'; flush(); updNav(); root.querySelector('.pav').textContent = initials(D.name); };
    document.getElementById('profReset').onclick = e => { if (e.target.dataset.sure) { dirty = false; try { localStorage.removeItem(KEY); localStorage.removeItem(MK + '.best'); } catch { } location.reload(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to erase all progress'; } };
  }
  function sparkHist() { const h = D.history.slice(0, 12).reverse(); if (h.length < 3) return ''; const W = 300, H = 60, pts = h.map((q, i) => `${(i / (h.length - 1) * W).toFixed(1)},${(H - 6 - q.score / 100 * (H - 12)).toFixed(1)}`).join(' '); return `<svg viewBox="0 0 ${W} ${H}" class="phspark" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#ff8a3d" stroke-width="2"/></svg><p class="note">Score trend, last ${h.length} shifts</p>`; }
  const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'OP';
  function updNav() { try { const X = metrics(); document.querySelectorAll('[data-prof-av]').forEach(e => e.textContent = initials(D.name)); document.querySelectorAll('[data-prof-score]').forEach(e => e.textContent = X.overall); } catch { } }
  setTimeout(updNav, 300); setInterval(updNav, 15000);
  return { hold, render, shift, metrics, updNav, data: () => D, median };
})();
