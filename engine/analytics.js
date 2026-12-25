/* Operator Arena certification ladder (#cert) and analytics dashboard (#analytics).
 * Exams are fixed sets of the map's assignments with pass thresholds; a map can override with CONTENT.CERT =
 * [{ level, name, ids:[...], min, avg }]. Certificates are drawn on a canvas and downloaded as PNG. */
(() => {
  const X = window.ArenaX, esc = X.esc, MAP = X.MAP, $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const ROMAN = ['', 'I', 'II', 'III'];

  // ---------- certification ladder ----------
  function ladder() {
    const S = X.scns().filter(s => s.obj && s.obj.length);
    if (window.CONTENT && CONTENT.CERT) return CONTENT.CERT.map(c => Object.assign({ name: 'Panel operator ' + ROMAN[c.level] }, c));
    const by = l => S.filter(s => (s.level || 1) === l), used = new Set();
    const take = (pool, n) => { const out = []; for (const s of pool) { if (out.length >= n) break; if (!used.has(s.id)) { out.push(s.id); used.add(s.id); } } return out; };
    const l1 = take(by(1).concat(by(2)), 3);
    const l2 = take(by(2).concat(by(1), by(3)), 4);
    const emer = S.filter(s => /trip|emergenc|esd|fire|drill|blackout|black start|leak|surge|shutdown|loss of/i.test(s.title + ' ' + s.id));
    const l3 = take(by(3).filter(s => !emer.includes(s)), 3); l3.push(...take(emer.concat(by(3), by(2)), 4 - l3.length));
    return [
      { level: 1, name: 'Panel operator I', ids: l1, min: 50, avg: 65, blurb: 'Routine moves on a steady plant: setpoints, modes, standby equipment.' },
      { level: 2, name: 'Panel operator II', ids: l2, min: 60, avg: 72, blurb: 'Disturbances and equipment faults handled without losing the unit.' },
      { level: 3, name: 'Panel operator III', ids: l3, min: 65, avg: 80, blurb: 'Hard upsets, restarts and an emergency drill, run cleanly.' },
    ];
  }
  const getHist = async () => (await NET.kvGet('cert.' + MAP)) || [];
  const getExam = async () => NET.kvGet('exam.' + MAP);
  const setExam = v => NET.kvPut('exam.' + MAP, v);
  const scn = id => X.scns().find(s => s.id === id);
  const passedLevel = (hist, l) => hist.find(h => h.level === l && h.pass);

  async function startExam(level) {
    const L = ladder().find(q => q.level === level); if (!L || !L.ids.length) return;
    await setExam({ level, ids: L.ids, idx: 0, res: [], at: Date.now() });
    APP.startScn(scn(L.ids[0])); APP.toast(`${L.name} exam: ${X.SHOP ? 'job' : 'assignment'} 1 of ${L.ids.length}`);
  }
  async function nextExam() { const e = await getExam(); if (!e) return; const s = scn(e.ids[e.idx]), h = window.Resume && Resume.held(); if (!s) return; if (h && h.id === s.id) { if (h.live) location.hash = 'control'; else Resume.resume(h); } else APP.startScn(s); } // an exam shift that is open goes on, it is not started again
  X.modals['x-exnext'] = () => nextExam();
  X.modals['x-cert'] = () => { APP.endRun(); location.hash = 'cert'; };

  X.on('result', async ({ entry }) => {
    const e = await getExam(); if (!e || entry.custom || entry.scn !== e.ids[e.idx]) return;
    e.res.push({ id: entry.scn, score: entry.score, safety: entry.safety, hint: entry.x.h }); e.idx++;
    const L = ladder().find(q => q.level === e.level) || { name: 'Exam', min: 60, avg: 70 };
    let html;
    if (e.idx >= e.ids.length) {
      const avg = Math.round(e.res.reduce((a, r) => a + r.score, 0) / e.res.length), low = Math.min(...e.res.map(r => r.score)), pass = low >= L.min && avg >= L.avg;
      const hist = await getHist(); hist.unshift({ level: e.level, name: L.name, at: Date.now(), pass, avg, low, scores: e.res.map(r => r.score), cs: NET.me.callsign, id: Math.random().toString(36).slice(2, 8).toUpperCase() });
      await NET.kvPut('cert.' + MAP, hist.slice(0, 30)); await setExam(null);
      html = pass ? `<b>${esc(L.name)}: passed</b> with an average of ${avg}. <button class="pri" data-m="x-cert">Get your certificate ›</button>` : `<b>${esc(L.name)}: not passed</b> (average ${avg}, lowest ${low}; needed ${L.avg} average and ${L.min} on every assignment). <button data-m="x-cert">Back to certification</button>`;
    } else {
      await setExam(e);
      html = `<b>${esc(L.name)} exam:</b> ${e.idx} of ${e.ids.length} done (scored ${entry.score}). Only the first run of each exam ${X.SHOP ? 'job' : 'assignment'} counts. <button class="pri" data-m="x-exnext">Next: ${esc((scn(e.ids[e.idx]) || {}).title || '')} ›</button>`;
    }
    const mb = $('modalBody'); if (mb && $('modal').classList.contains('on')) { const d = document.createElement('div'); d.className = 'xexam'; d.innerHTML = html; (mb.querySelector('.xres') || mb.querySelector('.grade') || mb.firstChild).after(d); }
  });

  async function renderCert() {
    const root = $('certRoot'); if (!root) return; await NET.ready;
    const L = ladder(), hist = await getHist(), ex = await getExam(), pb = await NET.personalBests(MAP);
    const none = !L.some(q => passedLevel(hist, q.level));
    root.innerHTML = `${none ? `<section class="pcard xcsam"><div><h3>What you earn</h3><p class="note">A certificate for every level you pass, with your callsign, your scores and the date.</p><ol class="xsteps"><li><b>Run the exam</b><span>${L[0].ids.length} ${X.SHOP ? 'jobs' : 'assignments'} in a fixed order. Only the first run of each counts.</span></li><li><b>Reach the pass mark</b><span>An average of ${L[0].avg} for the first level, and no score below ${L[0].min}.</span></li><li><b>Take the certificate with you</b><span>Download it as a picture and add it to your training file.</span></li></ol></div><img class="xcimg" id="xCertSam" width="1600" height="1130" alt="A sample certificate for ${esc(L[0].name)}"></section>` : ''}${ex ? `<div class="xnote xexam"><p>Exam in progress: <b>${esc((L.find(q => q.level === ex.level) || {}).name)}</b>, ${ex.idx} of ${ex.ids.length} done.</p><div><button class="pri" data-cx="resume">Continue exam</button><button data-cx="abandon">Abandon</button></div></div>` : ''}
    <div class="xladder">${L.map(c => {
      const got = passedLevel(hist, c.level), open = c.level === 1 || passedLevel(hist, c.level - 1), att = hist.filter(h => h.level === c.level);
      return `<section class="pcard xlv ${got ? 'got' : open ? 'open' : 'lock'}"><div class="xlvh"><span class="xseal">${ROMAN[c.level]}</span><div><h3>${esc(c.name)}</h3><p class="note">${esc(c.blurb || '')}</p></div></div>
        <p class="xst">${got ? `Certified ${X.fmtD(got.at)} · average ${got.avg}` : open ? 'Exam available' : `Locked: pass ${esc(L[c.level - 2].name)} first`}</p>
        <ol class="xexl">${c.ids.map(id => { const s = scn(id); return s ? `<li><span>${esc(s.title)}</span><small>${esc(X.unitName(s.unit))}${pb[id] ? ` · your best ${pb[id].score}` : ''}</small></li>` : ''; }).join('')}</ol>
        <p class="note">Pass: at least <b>${c.min}</b> on every ${X.SHOP ? 'job' : 'assignment'} and an average of <b>${c.avg}</b>. Run in order; the first run of each counts.</p>
        <div class="ebtns">${open && !ex ? `<button class="${got ? '' : 'pri'}" data-cx="start" data-l="${c.level}">${got ? 'Retake exam' : 'Start exam'}</button>` : ''}${got ? `<button class="blue" data-cx="png" data-l="${c.level}">Download certificate</button>` : ''}</div>
        ${att.length ? `<details class="xdet"><summary>History (${att.length})</summary><ul class="xhist">${att.map(h => `<li><b class="${h.pass ? 'ok' : 'bad'}">${h.pass ? 'Pass' : 'Fail'}</b><span>${X.fmtD(h.at)} · avg ${h.avg} · ${h.scores.join(' / ')}</span></li>`).join('')}</ul></details>` : ''}</section>`;
    }).join('')}</div><div id="xCertPrev"></div>`;
    const sam = $('xCertSam'); if (sam) sam.src = drawCert({ cs: NET.me.callsign, name: L[0].name, level: 1, at: Date.now() }, true).toDataURL('image/png');
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-cx]'); if (!b) return; const a = b.dataset.cx;
    if (a === 'start') startExam(+b.dataset.l);
    if (a === 'resume') nextExam();
    if (a === 'abandon') { await setExam(null); renderCert(); }
    if (a === 'png') { const h = passedLevel(await getHist(), +b.dataset.l); if (h) certificate(h); }
  });

  function drawCert(h, sample) {
    const W = 1600, H = 1130, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const F = (w, s, f = 'Archivo, "Helvetica Neue", Arial, sans-serif') => `${w} ${s}px ${f}`;
    x.fillStyle = '#0b1326'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(120,150,200,.07)'; x.lineWidth = 1; for (let i = 0; i < W; i += 40) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } for (let j = 0; j < H; j += 40) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
    x.strokeStyle = '#ff6a13'; x.lineWidth = 6; x.strokeRect(40, 40, W - 80, H - 80); x.strokeStyle = '#34476a'; x.lineWidth = 2; x.strokeRect(62, 62, W - 124, H - 124);
    x.fillStyle = '#fff'; x.fillRect(120, 140, 26, 56); x.fillStyle = '#ff6a13'; x.fillRect(152, 114, 20, 82); x.fillStyle = '#fff'; x.fillRect(178, 154, 26, 42);
    x.textAlign = 'left'; x.fillStyle = '#e8ecf4'; x.font = F(800, 40); x.fillText('Operator Arena', 224, 170); x.fillStyle = '#a3adc2'; x.font = F(600, 22, '"IBM Plex Mono", monospace'); x.fillText(X.mapName().toUpperCase(), 226, 200);
    x.textAlign = 'center'; x.fillStyle = '#a3adc2'; x.font = F(600, 24, '"IBM Plex Mono", monospace'); x.fillText('CERTIFICATE OF COMPETENCE', W / 2, 330);
    x.fillStyle = '#e8ecf4'; x.font = F(400, 32); x.fillText('This certifies that the operator with callsign', W / 2, 400);
    x.fillStyle = '#ffb36b'; x.font = F(850, 96); x.fillText(h.cs || NET.me.callsign, W / 2, 510);
    x.fillStyle = '#e8ecf4'; x.font = F(400, 32); x.fillText('passed the simulator examination for', W / 2, 580);
    x.fillStyle = '#fff'; x.font = F(800, 64); x.fillText(h.name, W / 2, 665);
    x.fillStyle = '#c3cfe2'; x.font = F(400, 30); x.fillText(`${X.SHOP ? PL.MAP.certLine : `on the ${X.mapName()} plant`}${sample ? '' : `, average score ${h.avg} / 100`}`, W / 2, 720);
    const cx = W - 250, cy = H - 260; x.beginPath(); x.arc(cx, cy, 110, 0, 7); x.fillStyle = '#1b2a44'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#ff8a3d'; x.stroke(); x.beginPath(); x.arc(cx, cy, 90, 0, 7); x.lineWidth = 2; x.stroke();
    x.fillStyle = '#ff8a3d'; x.font = F(850, 72); x.fillText(ROMAN[h.level], cx, cy + 26); x.font = F(600, 16, '"IBM Plex Mono", monospace'); x.fillText(X.SHOP ? PL.MAP.seal : 'PANEL OPERATOR', cx, cy + 58);
    x.textAlign = 'left'; x.fillStyle = '#a3adc2'; x.font = F(600, 22, '"IBM Plex Mono", monospace');
    x.fillText(`DATE   ${new Date(h.at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`, 130, H - 300);
    x.fillText(sample ? 'SCORES yours, exam by exam' : `SCORES ${h.scores.join(' · ')}`, 130, H - 262); if (!sample) x.fillText(`CERT   ${MAP.replace(/^arena-/, '').toUpperCase()}-${ROMAN[h.level]}-${h.id || '000000'}`, 130, H - 224);
    x.fillStyle = '#6f7c96'; x.font = F(400, 20); x.fillText('A simulator training record. Not a licence or qualification to operate a real plant.', 130, H - 130);
    if (sample) { x.save(); x.translate(W - 210, 170); x.rotate(0.12); x.strokeStyle = x.fillStyle = '#ffb36b'; x.lineWidth = 4; x.strokeRect(-112, -40, 224, 76); x.textAlign = 'center'; x.font = F(800, 46); x.fillText('SAMPLE', 0, 15); x.restore(); }
    return c;
  }
  function certificate(h) {
    const c = drawCert(h), prev = $('xCertPrev'); if (prev) { prev.innerHTML = `<section class="pcard"><h3>Your certificate</h3><img class="xcimg" alt="Certificate: ${esc(h.name)} for ${esc(h.cs)}" src="${c.toDataURL('image/png')}">${matchMedia('(pointer:coarse)').matches ? '<p class="note">No download? Press and hold the picture to save it.</p>' : ''}</section>`; const im = prev.querySelector('img'); im.decode().catch(() => {}).then(() => prev.scrollIntoView({ block: 'center' })); }
    c.toBlob(bl => { if (!bl) return; const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = `operator-arena-${MAP.replace(/^arena-/, '')}-${X.SHOP ? 'technician' : 'panel-operator'}-${h.level}.png`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }, 'image/png');
  }

  // ---------- analytics ----------
  function skills(A) {
    const last = A.slice(-12), D = (window.Profile && Profile.data && Profile.data()) || { acks: [] };
    const acks = A.flatMap(a => (a.x && a.x.a) || []).concat(D.acks || []).slice(-200);
    const sum = (f) => last.reduce((s, a) => s + f(a), 0);
    const kp = last.reduce((s, a) => [s[0] + ((a.x && a.x.kp) || [0, 0])[0], s[1] + ((a.x && a.x.kp) || [0, 0])[1]], [0, 0]);
    const fast = last.filter(a => a.x && a.x.rc && a.x.rc[1] && a.x.rc[0] === a.x.rc[1] && a.limit);
    const rog = A.flatMap(a => (a.x && a.x.rg) || []), crit = sum(a => (a.x && a.x.cr) || 0);
    const med = median(acks);
    const comm = [], dN = sum(a => ((a.x && a.x.dc) || [0, 0])[1]), d1 = sum(a => ((a.x && a.x.dc) || [0, 0])[0]);
    if (dN >= 3) comm.push(d1 / dN * 100);
    if (rog.length) comm.push(clamp(100 - (median(rog) - 5) * 3, 0, 100));
    return {
      acks, med, rog, crit,
      M: [
        { k: 'safety', n: 'Safety', v: last.length ? sum(a => a.safety) / last.length : null, d: last.length ? `Average safety ${Math.round(sum(a => a.safety) / last.length)} over the last ${last.length} shifts (trips, HH/LL alarms, alarm floods)` : 'Finish a shift to score this' },
        { k: 'stab', n: 'Stability', v: kp[1] ? kp[0] / kp[1] * 100 : null, d: kp[1] ? `${kp[0]} of ${kp[1]} "keep it within limits" objectives held` : 'No hold-type objectives yet' },
        { k: 'speed', n: 'Speed', v: fast.length ? clamp(fast.reduce((s, a) => s + (1 - a.time / a.limit), 0) / fast.length * 140, 0, 100) : null, d: fast.length ? `Targets reached with ${Math.round(fast.reduce((s, a) => s + (1 - a.time / a.limit), 0) / fast.length * 100)} % of the time limit to spare on average` : 'Reach every target in a shift to score this' },
        { k: 'alarm', n: 'Alarm handling', v: acks.length >= 3 ? clamp(100 - Math.log(Math.max(10, med) / 10) / Math.log(18) * 100 - crit * 2, 0, 100) : null, d: acks.length >= 3 ? `Median ${Math.round(med)} s to acknowledge over ${acks.length} alarms${crit ? `, ${crit} HH/LL recently` : ''}` : `${acks.length} of 3 acknowledged alarms needed` },
        { k: 'comm', n: 'Decisions', v: comm.length ? comm.reduce((a, b) => a + b, 0) / comm.length : null, d: comm.length ? `${dN ? `${d1} of ${dN} decisions right the first time` : ''}${rog.length ? `${dN ? ', ' : ''}crew radio answered in a median ${Math.round(median(rog))} s` : ''}` : 'Answer three decisions in the assignments to score this' },
      ],
    };
  }
  // the first thing to do, with a picture, for pages that are still empty
  X.firstCard = why => { const L = X.scns(), s = L.find(q => q.guided || q.steps) || L[0]; if (!s) return ''; const m = MAP.replace('arena-', ''); return `<section class="pfirst"><img src="../assets/${X.SHOP ? 'inst' : `asg/${m}-${s.id}`}.jpg" alt=""><div><small>Start here · ${Math.round(s.limit / 60)} min of ${X.SHOP ? 'job' : 'plant'} time</small><h3>${esc(s.title)}</h3><p>${esc(why)} ${s.guided || s.steps ? 'This one walks you through step by step.' : ''}</p><button class="pri" data-first="${s.id}">Start ${X.SHOP ? 'the first job' : 'the first shift'}</button></div></section>`; };
  // ---------- the next shift, the same one on every page, and what a finished shift is worth ----------
  const pic = s => `../assets/asg/${MAP.replace('arena-', '')}-${s.id}.jpg`, best = () => APP.store.get('best', {}) || {}, kind = s => s.guided || s.steps ? 'Guided' : s.board ? 'Board scenario' : 'Control room';
  const nextUp = not => Board.nextOf(X.scns(), best(), not) || X.scns().filter(s => s.id !== not && best()[s.id] < 90).sort((a, b) => best()[a.id] - best()[b.id])[0] || null;
  const dots = s => `<span class="dots" aria-label="Difficulty ${s.level} of 3">${'●'.repeat(s.level)}${'○'.repeat(3 - s.level)}</span>`;
  X.nextCard = (not, head) => {
    if (X.SHOP) return ''; const s = nextUp(not), B = best(), fresh = !Object.keys(B).length; if (!s) return ''; const b = B[s.id];
    return `<section class="xnext" style="--c:${(PL.U[s.unit] || {}).hue || '#ff8a3d'}"><img src="${pic(s)}" alt=""><div><small>${head || (fresh ? 'Start here' : b == null ? 'Your next shift' : b >= 75 ? 'Go for a clean shift' : 'Worth another go')}</small><h3>${esc(s.title)}</h3><p>${esc(s.brief)}</p><div class="xn-m">${dots(s)}<span>${kind(s)}</span><span>${Math.round(s.limit / 60)} min of plant time</span>${b != null ? `<span>Best ${b}</span>` : ''}</div><button class="pri" ${not ? 'data-m="bd-next" data-id' : 'data-first'}="${esc(s.id)}">${fresh ? 'Start the first shift' : 'Start this shift'}</button></div></section>`;
  };
  const STEP = [0, 0.15, 0.35, 0.6, 0.85, 1];
  const rankBar = (M, was) => { // from the rank you hold to the next one; the light part is what this shift added
    const k = STEP.filter(v => v <= M.rankPc && v < 1).length - 1, at = v => clamp((v - STEP[k]) / (STEP[k + 1] - STEP[k]) * 100, 0, 100), a = at(M.rankPc), lo = was == null ? a : at(was);
    return `<div class="xrk" role="img" aria-label="${Math.round(a)} % of the way to ${esc(M.next ? M.next.n : 'full marks')}"><i style="width:${lo.toFixed(2)}%"></i>${a > lo ? `<u style="left:${lo.toFixed(2)}%;width:${(a - lo).toFixed(2)}%"></u>` : ''}</div>`; };
  X.homeNow = s => { // the opening page: what to do first, or how far you are
    const cta = document.querySelector('#v-home .hero .cta'), hs = $('heroStats'); if (!cta || !hs || X.SHOP) return; const M = Profile.metrics(), fresh = !M.played.length; s = s || nextUp();
    if (s) cta.innerHTML = `<button class="pri xcta" data-first="${esc(s.id)}"><b>${fresh ? 'Start your first shift' : 'Start the next shift'}</b><small>${esc(s.title)}${s.guided || s.steps ? ' · guided' : ''}</small></button><a class="ghost" href="#control">Take the control room</a><a class="ghost" href="#assignments">All ${M.SCN.length} assignments</a>`;
    let w = $('xhome'); if (!w) { w = document.createElement('div'); w.id = 'xhome'; hs.before(w); } w.className = 'xhome' + (fresh ? ' new' : '');
    const ok = M.played.filter(q => M.B[q.id] >= 65).length, cl = M.played.filter(q => M.B[q.id] >= 90).length;
    w.innerHTML = fresh ? `<ol>${[['Read the brief', 'What is wrong, your goals and the readings to watch.'], ['Hold the plant', 'Work the controllers, answer the decisions, speed the clock up when it is quiet.'], ['Get your score', 'Out of 100. 65 passes, and every lost point comes with its reason.']].map(([a, b], i) => `<li><i aria-hidden="true">${i + 1}</i><div><b>${a}</b><span>${b}</span></div></li>`).join('')}</ol>`
      : `<div class="xh-r"><small>Your rank here</small><b>${esc(M.rank)}</b></div><div class="xh-b">${rankBar(M)}<span>${M.next ? `${M.next.need} points to ${esc(M.next.n)}` : 'Top rank reached'}</span></div><div class="xh-n"><span><b>${ok}</b> of ${M.SCN.length} passed</span><span><b>${cl}</b> clean</span></div><a href="#profile">Your profile ›</a>`;
  };
  document.addEventListener('arena:assign', () => { const ap = $('aprog'); if (!ap || X.SHOP) return; let w = $('xnow'); if (!w) { w = document.createElement('div'); w.id = 'xnow'; ap.before(w); } const h = X.nextCard(); if (w._h !== h) w.innerHTML = w._h = h; });
  // after a shift: where the score stands, what it did for the rank, and a report to hand over
  let worth = null;
  document.addEventListener('arena:result', ev => {
    const d = ev.detail, mb = $('modalBody'), sc = mb && mb.querySelector('.score'); if (!sc || X.SHOP) return; if (d.repeat) { if (worth) { const g = mb.querySelector('.mbtns'); if (g) g.before(worth.cloneNode(true)); } return; }
    const w = document.createElement('div'); w.className = 'xworth'; worth = null;
    if (!d.def.custom) {
      const M = Profile.metrics(), gain = Math.max(0, d.score - (d.prevBest || 0)), was = (M.pts - gain) / (M.SCN.length * 100), R = [[0, 'Trainee operator'], [0.15, 'Console operator'], [0.35, 'Panel operator'], [0.6, 'Senior panel operator'], [0.85, 'Shift supervisor']], old = R.filter(r => was >= r[0]).pop()[1], up = old !== M.rank;
      const firsts = [d.score >= 65 && !(d.prevBest >= 65) ? `${M.played.filter(q => M.B[q.id] >= 65).length} of ${M.SCN.length} shifts passed` : '', d.score >= 90 && !(d.prevBest >= 90) ? `Clean shift number ${M.played.filter(q => M.B[q.id] >= 90).length}` : ''].filter(Boolean);
      w.innerHTML = `<div class="xw-t"><b>${up ? `New rank: ${esc(M.rank)}` : gain ? `+${gain} point${gain === 1 ? '' : 's'} for your rank` : `Your best here stays ${d.prevBest}`}</b><span>${M.next ? `${M.next.need} more to ${esc(M.next.n)}` : 'Top rank reached'}</span></div>${rankBar(M, was)}${firsts.length ? `<p>${firsts.join(' · ')}</p>` : ''}`; w.classList.toggle('up', up);
    }
    if (w.innerHTML) { mb.querySelector('.mbtns').before(w); worth = w.cloneNode(true); }
  });
  const report = () => { const r = Board.run, mb = $('modalBody'), q = s => (mb.querySelector(s) || {}).innerText || ''; if (!r) return ''; return [`Shift report: ${r.def.title}`, `${X.mapName()}, ${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}, ${NET.me ? NET.me.callsign : ''}`, `Score ${q('.score').replace(/\s+/g, ' ')} (${q('.grade').toLowerCase()})`, '', ...[...mb.querySelectorAll('.bd-c>li')].flatMap(li => [li.querySelector('div').innerText.replace(/\s*\n\s*/g, ': '), ...[...li.querySelectorAll('small')].map(x => '  ' + x.innerText.replace(/\s+/g, ' ').replace(/^(−\d+) ?/, '$1 '))]), '', 'Goals', ...r.def.obj.map((o, i) => `  ${r.st[i] === 'ok' ? '[x]' : '[ ]'} ${o.t}`)].join('\n'); };
  document.addEventListener('click', async e => { const b = e.target.closest('[data-report]'); if (!b) return; const t = report(); try { await navigator.clipboard.writeText(t); b.textContent = 'Report copied'; } catch { const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.className = 'xrep'; a.rows = 8; b.replaceWith(a); a.select(); } });
  document.addEventListener('click', e => { const b = e.target.closest('[data-first]'); if (b) { const s = X.scns().find(q => q.id === b.dataset.first); if (s) APP.startScn(s); } });
  function radar(M) {
    const n = M.length, R = 88, cx = 130, cy = 118, pt = (i, r) => [cx + r * Math.sin(i / n * 6.283), cy - r * Math.cos(i / n * 6.283)];
    const ring = f => M.map((_, i) => pt(i, R * f).join(',')).join(' '), val = m => R * (m.v == null ? 0.04 : Math.max(0.04, m.v / 100));
    return `<svg viewBox="-42 8 344 212" class="radar xradar" role="img" aria-label="Skill radar: ${M.map(m => `${m.n} ${m.v == null ? 'no data' : Math.round(m.v)}`).join(', ')}">${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${ring(f)}" fill="none" stroke="#2a3a57"/>`).join('')}${M.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, R)[0]}" y2="${pt(i, R)[1]}" stroke="#2a3a57"/>`).join('')}<polygon points="${M.map((m, i) => pt(i, val(m)).join(',')).join(' ')}" fill="rgba(255,138,61,.25)" stroke="#ff8a3d" stroke-width="2" stroke-linejoin="round"/>${M.map((m, i) => { const [px, py] = pt(i, val(m)), [lx, ly] = pt(i, R + 16); return `<circle cx="${px}" cy="${py}" r="4" fill="${m.v == null ? '#4b5b78' : '#ffb36b'}"><title>${m.n}: ${m.v == null ? 'no data yet' : Math.round(m.v)}</title></circle><text x="${lx}" y="${ly + 4}" font-size="12.5" fill="#c3cfe2" text-anchor="${Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end'}">${m.n}</text>`; }).join('')}</svg>`;
  }
  function trend(A) {
    const a = A.slice(-30); if (a.length < 2) return '<p class="note">Play two or more shifts to see a trend.</p>';
    const W = innerWidth < 700 ? 330 : 600, H = 190, L = 34, B = 24, x = i => L + i / (a.length - 1) * (W - L - 10), y = v => 8 + (1 - v / 100) * (H - B - 8);
    const ma = a.map((_, i) => { const w = a.slice(Math.max(0, i - 4), i + 1); return w.reduce((s, q) => s + q.score, 0) / w.length; });
    return `<svg viewBox="0 0 ${W} ${H}" class="xtrend" role="img" aria-label="Score per attempt, last ${a.length}">${[0, 50, 75, 100].map(v => `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#1e2a40"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" fill="#8f9bb3" text-anchor="end">${v}</text>`).join('')}
      <polyline fill="none" stroke="#5b6b88" stroke-width="2" stroke-dasharray="5 4" points="${ma.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>
      <polyline fill="none" stroke="#ff8a3d" stroke-width="2" points="${a.map((q, i) => `${x(i)},${y(q.score)}`).join(' ')}"/>
      ${a.map((q, i) => `<circle cx="${x(i)}" cy="${y(q.score)}" r="4.5" fill="#ff8a3d" stroke="#131d36" stroke-width="2"><title>${esc(q.title)}: ${q.score} (${X.fmtD(q.at)})</title></circle><rect x="${x(i) - 9}" y="0" width="18" height="${H - B}" fill="transparent"><title>${esc(q.title)}: ${q.score} · safety ${q.safety} · ${X.fmtD(q.at)}</title></rect>`).join('')}
      <text x="${L}" y="${H - 6}" font-size="11" fill="#8f9bb3">attempt 1</text><text x="${W - 10}" y="${H - 6}" font-size="11" fill="#8f9bb3" text-anchor="end">latest</text></svg>
      <p class="note xlg"><i class="sw o"></i>score per attempt <i class="sw g"></i>5-run average</p>`;
  }
  function ackHist(acks) {
    if (!acks.length) return '<p class="note">No acknowledged alarms recorded yet.</p>';
    const bins = [['< 15 s', 0, 15], ['15-30 s', 15, 30], ['30-60 s', 30, 60], ['1-2 min', 60, 120], ['> 2 min', 120, 1e9]].map(([l, a, b]) => [l, acks.filter(v => v >= a && v < b).length]);
    const mx = Math.max(...bins.map(b => b[1]), 1);
    return `<ul class="xhbars">${bins.map(([l, n]) => `<li title="${n} alarm${n === 1 ? '' : 's'} acknowledged in ${l}"><span>${l}</span><i><u style="width:${(n / mx * 100).toFixed(1)}%"></u></i><b>${n}</b></li>`).join('')}</ul><p class="note">Median ${Math.round(median(acks))} s · slowest 10 % above ${Math.round(acks.slice().sort((a, b) => a - b)[Math.floor(acks.length * 0.9)] || 0)} s · ${acks.length} alarms</p>`;
  }
  function tips(A, K, fails) {
    const out = [], by = Object.fromEntries(K.M.map(m => [m.k, m]));
    if (!A.length) return [['Run your first graded shift', 'Every chart on this page starts from a scored assignment.', '#assignments', 'Pick an assignment']];
    if (by.safety.v != null && by.safety.v < 75) out.push([by.safety.v, 'Protect the plant first', 'Trips and HH/LL alarms cost the most. Before starting standby machines or ramping, check suction levels, surge margin and amps.', '#control', 'Open the control room']);
    if (by.stab.v != null && by.stab.v < 80) out.push([by.stab.v, 'Hold limits through the upset', 'Most lost "keep" objectives drift out slowly. Put the key tags on a trend and act on the slope, not the alarm.', '#trends', 'Open trends']);
    if (by.alarm.v != null && by.alarm.v < 70) out.push([by.alarm.v, 'Acknowledge sooner', `${by.alarm.d}. Acknowledge from the banner first so the horn stops, then work the cause. Aim for under 30 s.`, '#control', 'Practise with random faults']);
    if (by.speed.v != null && by.speed.v < 50) out.push([by.speed.v + 10, 'Make bigger moves earlier', 'You get there, but late. Once the plant is stable, take larger setpoint steps and let the controllers work.', '#assignments', 'Replay a ramp-up']);
    if (by.comm.v == null || by.comm.v < 50) out.push([60, 'Look twice before you decide', 'Check the trend and the controller output before you answer a decision. The clue is always on the board.', '#assignments', 'Pick a board scenario']);
    if (fails[0]) out.push([30, `Most missed: "${fails[0][0]}"`, `Missed ${fails[0][1]} time${fails[0][1] > 1 ? 's' : ''} in "${fails[0][2]}". The debrief says why it matters.`, (q => q ? '!' + q.id : '#assignments')(X.scns().find(s => s.title === fails[0][2])), 'Play it again']);
    const lowest = A.slice().sort((a, b) => a.score - b.score)[0];
    if (lowest && lowest.score < 60 && !lowest.custom && !(fails[0] && fails[0][2] === lowest.title)) out.push([40, `Replay "${lowest.title}"`, `Your lowest recent score (${lowest.score}). A second run usually adds 20+ points.`, '!' + lowest.scn, 'Play it again']);
    return out.sort((a, b) => a[0] - b[0]).slice(0, 4).map(t => t.slice(1));
  }
  async function renderAn() {
    const root = $('analyticsRoot'); if (!root) return; await NET.ready;
    const A = await NET.attempts(MAP), K = skills(A);
    const fc = {}; for (const a of A) for (const f of (a.x && a.x.f) || []) { const k = f; (fc[k] ||= [k, 0, a.title])[1]++; }
    const fails = Object.values(fc).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const n = A.length, avg = n ? Math.round(A.reduce((s, a) => s + a.score, 0) / n) : 0, pass = n ? Math.round(A.filter(a => a.score >= (X.SHOP ? 50 : 65)).length / n * 100) : 0;
    const tip = tips(A, K, fails);
    if (!n) { // nothing graded yet: where to start, and what the page looks like after a few shifts
      const ex = '<small class="extag">Example</small>', day = i => Date.now() - (7 - i) * 864e5;
      root.innerHTML = X.firstCard('Every chart on this page starts with one graded ' + (X.SHOP ? 'job.' : 'shift.')) + `<div class="pgrid isex" aria-label="Example charts"><section class="pcard"><h3>Skill radar ${ex}</h3>${radar(K.M.map((m, i) => Object.assign({}, m, { v: [84, 66, 52, 73, 61][i] || 60 })))}</section><section class="pcard"><h3>Score trend ${ex}</h3>${trend([48, 57, 55, 68, 74, 71, 86].map((score, i) => ({ score, title: 'Example', at: day(i), safety: 80, x: {} })))}</section></div>`; return;
    }
    root.innerHTML = `<div class="xtiles"><div><small>Graded shifts</small><b>${n}</b></div><div><small>Average score</small><b>${n ? avg : '--'}</b></div><div><small>Pass rate</small><b>${n ? pass + '%' : '--'}</b></div><div><small>Median acknowledge</small><b>${K.med == null ? '--' : Math.round(K.med) + ' s'}</b></div></div>
    <div class="pgrid">
      <section class="pcard"><h3>Skill radar</h3><div class="xrw">${radar(K.M)}<ul class="pbars">${K.M.map(m => `<li><div><b>${m.n}</b><span>${m.v == null ? '--' : Math.round(m.v)}</span></div><i><u style="width:${m.v == null ? 0 : m.v}%;background:#ff8a3d"></u></i><small>${esc(m.d)}</small></li>`).join('')}</ul></div></section>
      <section class="pcard pins"><h3>What to improve</h3><ol>${tip.map(t => `<li><b>${esc(t[0])}</b><p>${esc(t[1])}</p>${t[2][0] === '!' ? `<button class="mlink" data-first="${esc(t[2].slice(1))}">${esc(t[3])} ›</button>` : `<a href="${t[2]}">${esc(t[3])} ›</a>`}</li>`).join('')}</ol></section>
      <section class="pcard"><h3>Score trend</h3>${trend(A)}</section>
      <section class="pcard"><h3>Alarm acknowledge times</h3>${ackHist(K.acks)}</section>
      <section class="pcard"><h3>Most-failed objectives</h3>${fails.length ? `<ol class="xfails">${fails.map(f => `<li><span>${esc(f[0])}<small>${esc(f[2])}</small></span><b>${f[1]}×</b></li>`).join('')}</ol>` : '<p class="note">Nothing missed yet' + (n ? '. Clean work.' : ': play a shift first.') + '</p>'}</section>
      <section class="pcard"><h3>Recent attempts</h3>${n ? `<div class="scroll"><table class="xtab"><thead><tr><th>Assignment</th><th>Score</th><th>Safety</th><th>Time</th><th>Date</th></tr></thead><tbody>${A.slice(-10).reverse().map(a => `<tr><td>${esc(a.title)}</td><td><b>${a.score}</b></td><td>${a.safety}</td><td>${X.fmtT(a.time)}</td><td>${X.fmtD(a.at)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">No attempts yet.</p>'}</section>
    </div>`;
  }
  if (!X.SHOP) X.view('analytics', 'Analytics', 'How you run the plant, measured over your graded shifts on this map: five skills, your score trend, the objectives you miss most and how fast you answer alarms.', renderAn, ['Analytics', '▥']);
  X.view('cert', 'Certification', X.SHOP ? 'Three levels of instrument technician. Each exam is a fixed set of jobs with a pass mark. Pass one to unlock the next and download a certificate with your callsign.' : 'Three levels of panel operator. Each exam is a fixed set of this map\'s assignments with a pass mark. Pass one to unlock the next and download a certificate with your callsign.', renderCert, ['Certification', '✪']);
  X.ladder = ladder;
})();
