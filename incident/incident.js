/* Incident Room: a trip has already happened, the player buys evidence and names the cause. The recordings and the words are in cases.js. */
(() => {
  const C = window.CASES, $ = i => document.getElementById(i), app = $('app'), KEY = 'arena.incident', COST = 8, MISS = 20;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };
  const FILM = ['scrubber', 'boiler', 'vacuum', 'pinhole', 'icebox', 'oxygen']; // the cases with a film: engine/watch-shots.js
  const LV = ['', 'Easy', 'Medium', 'Hard'], COL = ['#ffb27f', '#6cc8f5', '#8fe3a8'];
  const num = (v, d) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
  const before = s => s <= 0 ? 'the trip' : s < 60 ? `${Math.round(s)} s before` : `${Math.round(s / 60)} min before`;
  const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); };
  let R = null, raf = 0;

  // ---------- the list ----------
  const card = c => { const p = read()[c.id]; return `<a href="#${c.id}"${p ? ' class="dn"' : ''}><img src="../assets/${c.img}" alt="" loading="lazy">${p ? `<i>${p}</i>` : ''}<b>${esc(c.title)}</b><span>${esc(c.plant)}</span></a>`; };
  function list() {
    const d = read(), n = C.filter(c => d[c.id]).length;
    document.title = 'Incident Room'; $('all').hidden = true;
    app.innerHTML = `<div class="w"><div class="top"><h1 tabindex="-1">The plant went down. Find out why.</h1><p>The trip has already happened. Pull the trends you need, read the alarms, talk to the field, and name what failed first. A case takes about three minutes.</p>${n ? `<p class="tot">${n} of ${C.length} cases closed, ${Math.round(C.reduce((a, c) => a + (d[c.id] || 0), 0) / n)} points on average</p>` : ''}</div>
      ${[1, 2, 3].map(l => { const L = C.filter(c => c.lv === l), k = L.filter(c => d[c.id]).length; return `<h2 class="lv">${LV[l]}<small>${k ? `${k} of ${L.length} closed` : `${L.length} cases`}</small></h2><div class="cases">${L.map(card).join('')}</div>`; }).join('')}</div>`;
  }

  // ---------- a trend ----------
  const W = 600, H = 112;
  function scale(t) { // a reading that hardly moves has to look flat, so the axis never zooms in on noise
    let a = Math.min(...t.v), b = Math.max(...t.v); const al = Object.values(t.alm || {}).filter(x => x != null), sp = Math.max(b - a, t.sp * .1);
    for (const x of al) if (x > b && x - b < sp * .9) b = x; else if (x < a && a - x < sp * .9) a = x;
    const m = (a + b) / 2, h = Math.max(b - a, t.sp * .1) * .58; return [m - h, m + h];
  }
  const X = (i, n) => i / (n - 1) * W;
  const path = (v, y, to = v.length) => v.slice(0, to).map((q, i) => `${i ? 'L' : 'M'}${X(i, v.length).toFixed(1)} ${y(q).toFixed(1)}`).join('');
  function trend(t) {
    const [lo, hi] = scale(t), y = v => H - (v - lo) / (hi - lo) * H;
    const al = Object.entries(t.alm || {}).filter(([, x]) => x != null && x > lo && x < hi).map(([k, x]) => `<line x1="0" x2="${W}" y1="${y(x)}" y2="${y(x)}" stroke="${k.length > 1 ? '#ff5b4d' : '#e8b83a'}" stroke-width="1.5" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>`).join('');
    return `<li class="tr" data-tr="${t.k}"><div class="h"><span>${esc(t.s)}<small>${t.k}</small></span><output></output></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(t.s)}: starts at ${num(t.v[0], t.d)}, ends at ${num(t.v[t.v.length - 1], t.d)} ${esc(t.u)}"><rect width="${W}" height="${H}" fill="#0a1222"/>${al}<path d="${path(t.v, y)}" fill="none" stroke="#6cc8f5" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><line class="cur" y1="0" y2="${H}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg><div class="ax"><span>${Math.round((R.c.trip - R.c.t0) / 60)} min before</span><b></b><span>trip</span></div></li>`;
  }
  function cursor(i) { // one cursor for every trend that is open
    const n = R.c.tr[0].v.length; R.at = i = Math.max(0, Math.min(n - 1, Math.round(i)));
    const s = R.c.trip - (R.c.t0 + i * R.c.st), when = i > n - 2 || i < 2 ? '' : before(s);
    app.querySelectorAll('[data-tr]').forEach(el => { const t = R.c.tr.find(q => q.k === el.dataset.tr), x = X(i, n), c = el.querySelector('.cur'); c.setAttribute('x1', x); c.setAttribute('x2', x); el.querySelector('output').innerHTML = `${num(t.v[i], t.d)} <small>${esc(t.u)}</small>`; el.querySelector('.ax b').textContent = when; });
  }

  // ---------- a case ----------
  const score = () => Math.max(10, 100 - COST * R.got.size - MISS * R.miss.size);
  function open(c) {
    R = { c, got: new Set(), miss: new Set(), at: c.tr[0].v.length - 1, order: c.sus.map((_, i) => i).sort((a, b) => (a * 7 + c.id.length * 3) % 5 - (b * 7 + c.id.length * 3) % 5) };
    document.title = c.title + ' · Incident Room'; $('all').hidden = false;
    app.innerHTML = `<section class="hd"><img src="../assets/${c.img}" alt=""><div class="w"><p class="pl">${esc(c.plant)} · ${esc(c.where)}</p><h1 tabindex="-1">${esc(c.title)}</h1><p>${esc(c.what)}</p></div></section>
      <div class="w grid" id="work"><section><h2>Evidence</h2><p class="sub">Each piece costs ${COST} points. Slide a finger along any trend to read it.</p><ul class="ev">${c.tr.map(t => `<li data-ev="${t.k}">${pull(t.s, 'trend')}</li>`).join('')}<li data-ev="log">${pull('Alarm printout', 'list')}</li><li data-ev="field">${pull(c.field[0], 'field')}</li></ul></section>
      <section class="side"><h2>What failed first?</h2><p class="sub">A wrong answer costs ${MISS} points.</p><div class="sus" id="sus"></div><p class="pts"><b data-pts></b> points left</p></section><div class="nm"><span><b data-pts></b>points left</span><button type="button" class="btn" data-name>Name the cause</button></div></div>`;
    suspects();
  }
  const pull = (s, k) => `<button type="button" class="pull"><span>${esc(s)}</span><em>${k}</em></button>`;
  function suspects() {
    $('sus').innerHTML = R.order.map(i => { const s = R.c.sus[i], no = R.miss.has(i); return `<button type="button" data-s="${i}" class="${no ? 'no' : ''}"${no ? ' disabled' : ''}><span>${esc(s[0])}</span>${no ? `<p>${esc(s[2])}</p>` : ''}</button>`; }).join('');
    app.querySelectorAll('[data-pts]').forEach(b => { b.textContent = score(); });
  }
  function evidence(li) {
    const k = li.dataset.ev, c = R.c; if (R.got.has(k)) return; R.got.add(k);
    if (k === 'field') li.innerHTML = `<div class="txt"><b>${esc(c.field[0])}</b><p>${esc(c.field[1])}</p></div>`;
    else if (k === 'log') li.innerHTML = `<div class="txt"><b>Alarm printout</b><ol class="log">${c.al.map(a => `<li class="p${a[2]}"><time>${a[0] >= c.trip ? 'trip' : '−' + Math.floor((c.trip - a[0]) / 60) + ':' + String((c.trip - a[0]) % 60).padStart(2, '0')}</time><span>${esc(a[1])}</span></li>`).join('')}</ol></div>`;
    else { li.outerHTML = trend(c.tr.find(t => t.k === k)); cursor(R.at); }
    app.querySelectorAll('[data-pts]').forEach(b => { b.textContent = score(); });
  }
  function accuse(i) {
    if (!R.c.sus[i][1]) { R.miss.add(i); suspects(); return; }
    const p = score(), d = read(); d[R.c.id] = Math.max(p, d[R.c.id] || 0); save(d); answer(p);
  }

  // ---------- the answer: the recording runs again and the chain of events lights up ----------
  function answer(p) {
    const c = R.c, todo = C.filter(x => !read()[x.id]), nx = todo.find(x => x.lv === c.lv) || todo.sort((a, b) => a.lv - b.lv)[0] || C[(C.indexOf(c) + 1) % C.length], n = R.got.size, tot = c.tr.length + 2;
    const L = c.lines.map(k => c.tr.find(t => t.k === k)), FH = 300;
    app.innerHTML = `<div class="w ans"><h1 tabindex="-1">${esc(c.sus.find(s => s[1])[0])}</h1><div class="res"><b>${p}</b><p>You used ${n} of ${tot} pieces of evidence${R.miss.size ? ` and accused ${R.miss.size === 1 ? 'one wrong suspect' : R.miss.size + ' wrong suspects'}` : ''}.</p></div>
      <div class="run"><div class="film"><div class="ck"><span id="ck"></span><button type="button" id="again">Play again</button></div><svg viewBox="0 0 ${W} ${FH}" role="img" aria-label="The main readings from before the fault to the trip"><rect width="${W}" height="${FH}" fill="#0a1222"/>${L.map((t, i) => `<path data-l="${i}" fill="none" stroke="${COL[i]}" stroke-width="4" stroke-linejoin="round"/>`).join('')}<line id="now" y1="0" y2="${FH}" stroke="#fff" stroke-width="2"/></svg><ul class="leg">${L.map((t, i) => `<li><i style="background:${COL[i]}"></i>${esc(t.s)}<output data-o="${i}"></output></li>`).join('')}</ul></div>
      <ol class="chain">${c.chain.map(e => `<li><time>${e[0] >= c.trip ? 'Trip' : before(c.trip - e[0])}</time>${esc(e[1])}</li>`).join('')}</ol></div>
      <p class="tell">${esc(c.tell)}</p>
      <div class="acts">${FILM.includes(c.id) ? `<a class="btn alt" href="../${c.m}/index.html#watch/${c.id}">Watch it happen in 3D</a>` : ''}<a class="btn" href="../${c.m}/index.html#assignments/${c.play[0]}">Now run the board: ${esc(c.play[1])}</a><button type="button" class="btn alt" id="share">Copy my result</button><a class="btn alt" href="#${nx.id}">Next case: ${esc(nx.title)}</a></div></div>`;
    const N = L[0].v.length, band = FH / L.length, Y = L.map((t, i) => { const [lo, hi] = scale(t); return v => (i + 1) * band - 8 - (v - lo) / (hi - lo) * (band - 16); });
    const P = [...app.querySelectorAll('[data-l]')], O = [...app.querySelectorAll('[data-o]')], E = [...app.querySelectorAll('.chain li')];
    const frame = f => { const i = Math.max(1, Math.round(f * (N - 1))), t = f >= 1 ? c.trip : c.t0 + i * c.st; L.forEach((l, k) => { P[k].setAttribute('d', path(l.v, Y[k], i + 1)); O[k].textContent = `${num(l.v[i], l.d)} ${l.u}`; }); $('now').setAttribute('x1', X(i, N)); $('now').setAttribute('x2', X(i, N)); $('ck').textContent = f >= 1 ? 'Trip' : before(c.trip - t); E.forEach((e, k) => e.classList.toggle('on', c.chain[k][0] <= t)); };
    const play = () => { cancelAnimationFrame(raf); if (matchMedia('(prefers-reduced-motion: reduce)').matches) return frame(1); let s = 0; const go = q => { if (!P[0].isConnected) return; s ||= q; const f = Math.min(1, (q - s) / 11000); frame(f); if (f < 1) raf = requestAnimationFrame(go); }; frame(0); raf = requestAnimationFrame(go); };
    $('again').onclick = play; play();
    $('share').onclick = async () => { const s = `Incident Room: “${c.title}”. I found the cause with ${n} of ${tot} pieces of evidence and scored ${p}. Can you? https://operatorarena.com/incident/#${c.id}`; try { await navigator.clipboard.writeText(s); toast('Copied. Paste it anywhere.'); } catch { toast('Copying is blocked in this browser.'); } };
    scrollTo(0, 0); app.querySelector('h1').focus({ preventScroll: true });
  }

  // ---------- events ----------
  app.addEventListener('click', e => { if (e.target.closest('[data-name]')) { app.querySelector('.side').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; } const p = e.target.closest('.pull'), s = e.target.closest('[data-s]'); if (p) evidence(p.closest('[data-ev]')); else if (s && !s.disabled) accuse(+s.dataset.s); });
  const drag = e => { const v = e.target.closest('.tr svg'); if (!v || (e.pointerType === 'mouse' && e.type === 'pointermove' && !e.buttons)) return; const r = v.getBoundingClientRect(); cursor((e.clientX - r.left) / r.width * (R.c.tr[0].v.length - 1)); };
  app.addEventListener('pointerdown', drag); app.addEventListener('pointermove', drag);
  function route(first) { cancelAnimationFrame(raf); const c = C.find(x => '#' + x.id === location.hash); c ? open(c) : list(); if (first !== true) { scrollTo(0, 0); app.querySelector('h1').focus({ preventScroll: true }); } }
  addEventListener('hashchange', route); route(true);
})();
