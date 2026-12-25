/* Operator Arena, home page: one live control loop per plant, right under the model.
   A small teaching model of the real loop on that plant's board (same tag, setpoint and valve), with a PI controller, a valve that
   takes time to move, an upset, an alarm and a trip. The visitor can move the setpoint, or take the loop in manual and beat the controller. */
(() => {
  const box = document.getElementById('loop'); if (!box) return;
  // dir: what opening the valve does to the reading. a: distance from setpoint to the alarm, t: to the trip, on the side the upset pushes to (+ always up)
  const L = {
    portline: { u: 'cdu', tag: 'TIC-201', name: 'Crude heater outlet', eu: '°C', sp: 355, dec: 1, step: 1, a: 9, t: 16, op: 60, dir: 1, tau: 5, kp: 3.2, ti: 4.2, valve: 'FV-202', what: 'fuel valve', up: 'Crude feed drops', up2: 'Feed returns', hit2: 'The feed is back to normal, so the coil runs cooler.', hit: 'Less crude through the coil, so it runs hotter.', trip: 'The heater tripped on high outlet temperature.' },
    lng: { u: 'liq', tag: 'TIC-305', name: 'LNG leaving the cold box', eu: '°C', sp: -157, dec: 1, step: 0.5, a: 4, t: 7, op: 69, dir: -1, tau: 6, kp: 3, ti: 4.6, valve: 'FV-309', what: 'refrigerant valve', up: 'Warm feed gas', up2: 'Feed gas cools off', hit2: 'The feed gas is cold again. Now the LNG is getting too cold.', hit: 'Warm gas from the dryers. The LNG is warming up.', trip: 'Too warm for the tanks. The rundown is shut in.' },
    nh3: { u: 'ref', tag: 'TIC-201', name: 'Primary reformer outlet', eu: '°C', sp: 800, dec: 1, step: 2, a: 18, t: 32, op: 72, dir: 1, tau: 6.5, kp: 3, ti: 5, valve: 'FV-204', what: 'fuel valve', up: 'Richer fuel gas', up2: 'Fuel back to normal', hit2: 'The fuel is back to normal. The tubes are cooling off.', hit: 'The fuel burns hotter. The tubes feel it first.', trip: 'The reformer tripped to protect the tubes.' },
    chem: { u: 'rx', tag: 'PIC-205', name: 'Reactor steam drum', eu: 'barg', sp: 30, dec: 2, step: 0.2, a: 2, t: 3.4, op: 63, dir: -1, tau: 4.2, kp: 3.6, ti: 3.6, valve: 'PV-205', what: 'steam valve', up: 'More reaction heat', up2: 'Heat back to normal', hit2: 'The reactor settles, and the drum pressure drops with it.', hit: 'More heat into the drum. Hold the pressure or lose the cooling.', trip: 'The reactor tripped. Oxygen is shut off.' },
    h2: { u: 'pem', tag: 'PIC-209', name: 'Hydrogen off the stacks', eu: 'barg', sp: 30, dec: 1, step: 0.2, a: 2, t: 3.5, op: 55, dir: -1, tau: 3.4, kp: 3.4, ti: 3, valve: 'PV-209', what: 'outlet valve', up: 'Gust of wind', up2: 'Wind drops', hit2: 'The wind drops. The stacks make less hydrogen.', hit: 'A gust at the wind farm. The stacks make more hydrogen.', trip: 'The stacks tripped on high pressure.' },
    off: { u: 'sep', tag: 'LIC-402', name: 'Separator oil level', eu: '%', sp: 50, dec: 1, step: 1, a: 18, t: 32, op: 50, dir: -1, tau: 6, kp: 2.4, ti: 6, lvl: true, valve: 'LV-402', what: 'oil valve', up: 'Slug from a well', up2: 'Slug has passed', hit2: 'The slug has passed and the level is falling.', hit: 'A slug of oil lands in the separator.', trip: 'High level. The wells are shut in.' },
    // power follows the pump speed: more flow sweeps the bubbles out of the core, and water without bubbles speeds the reaction up
    nuc: { u: 'rx', tag: 'JIC-101', name: 'Reactor power', eu: '%', sp: 100, dec: 1, step: 1, a: 8, t: 18, op: 88, dir: 1, tau: 5, kp: 3, ti: 4.4, valve: 'SV-105', what: 'pump speed', lab: 'Speed', pos: 'speed', turn: ['Raise', 'Lower'], up: 'Feed heater lost', up2: 'Heater back on', hit2: 'Warmer feedwater, more bubbles in the core. The power sags.', hit: 'Colder feedwater, fewer bubbles in the core, more power.', trip: 'The reactor scrammed at 118 %. All control rods are in.' }
  };
  const N = 600, DT = 0.1, KV = 0.075, DIST = 2.1; // 60 seconds on the chart; one second here is about twenty on the board
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
  let k, s, near = true, used = false, last = 0, acc = 0;
  const q = c => box.querySelector(c), fx = v => (Math.abs(v) < 0.5 * 10 ** -k.dec ? 0 : v).toFixed(k.dec).replace('-', '−');

  function fresh(id) {
    k = L[id]; s = { id, x: 0, y: 0, sp: 0, op: k.op, pos: k.op, I: k.op, d: 0, dt: 0, man: false, trip: false, t: 0, n: 0, ev: null, best: null, pv: [], svl: [], opl: [], msg: '', al: false };
    for (let i = 0; i < 900; i++) step(true); s.t = 0; s.opl.length && s.opl.fill(s.op, 0, 0);
    box.style.setProperty('--c', getComputedStyle(document.getElementById('hero')).getPropertyValue('--c'));
    q('.lt').textContent = k.tag; q('.ln').textContent = k.name; q('.leu').textContent = k.eu; q('.lup b').textContent = k.up;
    q('.lgo').href = `${id}/index.html#control/${k.tag}`; q('.lgo b').textContent = k.tag;
    say(`Live: the ${k.what} holds ${fx(k.sp)} ${k.eu}.`); paint(); draw();
  }
  function step(quiet) { // x: distance from the normal setpoint in alarm distances (1 = alarm)
    s.t += DT; s.n += 1; s.dt += (s.d - s.dt) * DT / 0.9;
    const e = s.sp - s.x;
    if (!s.man && !s.trip) { s.I = Math.max(0, Math.min(100, s.I + k.dir * k.kp * 3.4 * e * DT / k.ti)); s.op = Math.max(0, Math.min(100, s.I + k.dir * k.kp * 3.4 * e)); }
    if (s.trip) s.op += (0 - s.op) * DT;
    s.pos += (s.op - s.pos) * DT / 0.7;
    const f = k.dir * (s.pos - k.op) * KV + s.dt - (s.trip ? 1.6 : 0);
    s.y += k.lvl ? f * DT / 7 : (f - s.y) * DT / k.tau; if (k.lvl) s.y -= s.y * DT / 40;
    s.x += (s.y - s.x) * DT / 0.5 + (Math.random() - 0.5) * 0.012;
    s.x = Math.max(-2.2, Math.min(2.4, s.x));
    for (const [l, v] of [[s.pv, s.x], [s.svl, s.sp], [s.opl, s.op]]) { l.push(v); if (l.length > N) l.shift(); }
    if (quiet) return;
    const lim = 1, tl = k.t / k.a;
    if (!s.trip && s.x >= tl) { s.trip = true; s.man = false; s.ev = null; s.d = 0; say(k.trip + ' Reset and try again.', 'bad'); paint(); return; }
    const al = Math.abs(s.x) >= lim; if (al !== s.al) { s.al = al; box.classList.toggle('al', al && !s.trip); if (al && s.ev && !s.trip) { const w = s.x > 0 ? 'High' : 'Low'; say(s.man ? `${w} alarm. ${turn()}` : `${w} alarm. The controller is still working on it.`, 'warn'); } }
    if (s.ev) { const v = s.ev; if (Math.abs(s.x) > Math.abs(v.peak)) v.peak = s.x; v.ok = Math.abs(s.x - s.sp) < 0.12 ? v.ok + DT : 0;
      if (s.t - v.at > 3 && v.ok > 2) { const sec = Math.round((s.t - v.at - 2) * 20 / 60 * 10) / 10, top = fx(k.sp + v.peak * k.a); s.ev = null; s.done = true; s.rest = s.t;
        if (v.hand) say(s.best && sec > s.best ? `Back on setpoint in ${sec} min, peak ${top} ${k.eu}. The controller took ${s.best}.` : s.best ? `Back in ${sec} min, peak ${top} ${k.eu}. You beat the controller.` : `Back on setpoint in ${sec} min, peak ${top} ${k.eu}. That is board work.`, 'ok');
        else { s.best = sec; say(`Back on setpoint in ${sec} min, peak ${top} ${k.eu}. Can you do it by hand?`, 'ok'); } paint(); } }
  }
  const turn = () => `${(k.turn || ['Open', 'Close'])[(s.x > s.sp) === (k.dir > 0) ? 1 : 0]} the ${k.what} a little.`; // which way brings the reading back
  function upset(hand) { if (s.trip) return; const on = !s.d; s.d = on ? DIST : 0; s.ev = { at: s.t, peak: s.sp, ok: 0, hand }; s.done = false;
    say((hand || used ? '' : 'Demo: ') + (on ? k.hit : k.hit2) + (hand ? ` You have the ${k.what}.` : ''), hand ? 'warn' : ''); paint(); }
  function say(t, c) { const m = q('.lmsg'); m.textContent = t; m.className = 'lmsg ' + (c || ''); }
  function paint() {
    box.classList.toggle('man', s.man); box.classList.toggle('trip', s.trip);
    q('.lpv').textContent = fx(k.sp + s.x * k.a); q('.lm').textContent = s.trip ? 'TRIP' : s.man ? 'MAN' : 'AUTO';
    q('.lk').textContent = s.man ? `${k.lab || 'Valve'} ${k.valve}` : 'Setpoint'; q('.lv').textContent = s.man ? `${Math.round(s.op)} %` : fx(k.sp + s.sp * k.a);
    q('.lop').textContent = `${k.valve} ${Math.round(s.trip ? s.op : s.pos)} % ${k.pos || 'open'}`; q('.lop').style.setProperty('--p', s.pos.toFixed(0) + '%');
    q('.lman').textContent = s.trip ? 'Reset' : s.man ? 'Back to AUTO' : 'Take it in manual'; q('.lup').disabled = s.trip; q('.lup b').textContent = s.d ? k.up2 : k.up;
    box.querySelectorAll('.lst button').forEach(b => { b.disabled = s.trip; b.setAttribute('aria-label', `${b.dataset.d > 0 ? 'Raise' : 'Lower'} the ${s.man ? k.lab ? k.what : 'valve opening' : 'setpoint'}`); });
  }
  const cv = q('canvas'), g = cv.getContext('2d');
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (!W || !H) return; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
    const tl = k.t / k.a, hi = Math.max(1.25, ...s.pv.filter((v, i) => !(i % 5))) + 0.12, lo = Math.min(-0.55, ...s.pv.filter((v, i) => !(i % 5))) - 0.1, Y = v => H - 4 - (v - lo) / (hi - lo) * (H - 8), R = W - 52, X = i => R - (s.pv.length - 1 - i) * R / (N - 1);
    g.lineWidth = 1; g.strokeStyle = '#1b2843'; g.beginPath(); for (let i = 0; i < 4; i++) { const x = R - ((s.t % 15) + i * 15) / 60 * R; if (x > 0) { g.moveTo(x, 0); g.lineTo(x, H); } } g.stroke();
    g.font = '600 12px "IBM Plex Mono", ui-monospace, monospace'; g.textBaseline = 'middle';
    const line = (v, c, t, dash) => { if (v > hi || v < lo) return; g.strokeStyle = c; g.setLineDash(dash); g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(R, Y(v)); g.stroke(); g.setLineDash([]); g.fillStyle = c; g.fillText(t, R + 6, Y(v)); };
    line(1, '#f0b23c', fx(k.sp + k.a), [5, 4]); line(-1, '#f0b23c', fx(k.sp - k.a), [5, 4]); line(tl, '#ff6b5e', fx(k.sp + k.t), [5, 4]);
    const path = (l, c, w, m) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); l.forEach((v, i) => { const x = X(i), y = m(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    path(s.opl, '#ff8a3d66', 1.5, v => H - 3 - v / 100 * (H - 6));
    path(s.svl, '#8fa3c4', 1.2, Y);
    const n = s.pv.length - 1, gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#5aa6ff2e'); gr.addColorStop(1, '#5aa6ff00'); g.fillStyle = gr; g.beginPath(); g.moveTo(X(0), H); s.pv.forEach((v, i) => g.lineTo(X(i), Y(v))); g.lineTo(R, H); g.fill();
    path(s.pv, '#6fb4ff', 2.2, Y); for (const [y0, h] of [[-9, Y(1) + 9], [Y(-1), H]]) { g.save(); g.beginPath(); g.rect(0, y0, R + 9, Math.max(0, h)); g.clip(); path(s.pv, '#ffc15a', 2.4, Y); g.restore(); } g.fillStyle = s.x >= tl ? '#ff6b5e' : Math.abs(s.x) >= 1 ? '#ffc15a' : '#dcebff'; g.beginPath(); g.arc(R, Y(s.pv[n]), 3.6, 0, 7); g.fill();
  }
  function tick(now) {
    requestAnimationFrame(tick); if (!near || document.hidden || !k) { last = now; return; }
    acc += Math.min(0.25, (now - last) / 1000); last = now; if (acc < (still ? 0.5 : 0.0999)) return;
    while (acc >= DT) { step(); acc -= DT; }
    if (!used) { if (!s.ev && !s.done && s.t > 4) upset(false); if (s.done && !s.ev && s.t - s.rest > 9) upset(false); }
    q('.lpv').textContent = fx(k.sp + s.x * k.a); q('.lop').textContent = `${k.valve} ${Math.round(s.pos)} % ${k.pos || 'open'}`; q('.lop').style.setProperty('--p', s.pos.toFixed(0) + '%'); if (s.man) q('.lv').textContent = `${Math.round(s.op)} %`;
    draw();
  }
  // ---------- the visitor's hands ----------
  const take = () => { used = true; box.classList.add('used'); };
  const move = d => { take(); if (s.trip) return; if (s.man) s.op = Math.max(0, Math.min(100, s.op + d)); else { s.sp = Math.max(-0.9, Math.min(0.9, s.sp + d * k.step / k.a)); if (!s.ev) say(`New setpoint ${fx(k.sp + s.sp * k.a)} ${k.eu}. Watch the ${k.what} move first, then the reading.`); } paint(); };
  box.querySelectorAll('.lst button').forEach(b => { let h = 0, r = 0; const d = +b.dataset.d, stop = () => { clearTimeout(h); clearInterval(r); };
    b.addEventListener('pointerdown', e => { if (e.button) return; b.setPointerCapture && b.setPointerCapture(e.pointerId); move(d); h = setTimeout(() => { r = setInterval(() => move(d), 90); }, 380); });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(t => b.addEventListener(t, stop)); b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => { if (!e.detail) move(d); }); }); // keyboard
  q('.lup').addEventListener('click', () => { take(); upset(s.man); });
  q('.lman').addEventListener('click', () => { take(); if (s.trip) { const b = s.best; fresh(s.id); s.best = b; return; } s.man = !s.man; if (!s.man) { s.I = s.op; if (s.ev) s.ev.hand = false; if (Math.abs(s.x - s.sp) < 0.15) say(`In AUTO again. The controller has the ${k.what}.`); } else { s.op = Math.round(s.op); say(`In manual. The ${k.what} only moves when you move it. Now press “${s.d ? k.up2 : k.up}”.`, 'warn'); if (s.ev) { s.ev.hand = true; say(`You have the ${k.what}. ${turn()}`, 'warn'); } } paint(); });
  if (window.IntersectionObserver) new IntersectionObserver(e => { near = e[0].isIntersecting; }).observe(box);
  const pic = document.getElementById('heroPic'); pic.addEventListener('plant', e => { used = false; fresh(e.detail); });
  fresh(pic.dataset.id || 'portline'); box.hidden = false; requestAnimationFrame(t => { last = t; tick(t); });
  window.HomeLoop = { get s() { return s; }, L, fresh, step, upset, set man(v) { s.man = v; }, use: take };
})();
