/* Links the running plant to the Instrument Shop (../inst/).
   - "Check this instrument" on the faceplate of any F, P, L or T transmitter, or of the controller that uses it. The shop opens
     over the plant with that tag on the bench, the plant is paused, and a stuck transmitter that you repair there comes back to life here.
   - "Learn it hands-on" on the library entries that have a lesson, and a shop link in the footer. */
(() => {
  const SITE = (location.pathname.match(/(portline|lng|nh3|chem|h2|off|nuc)\/[^/]*$/) || [])[1], ROOT = '../inst/index.html';
  if (!SITE || !window.PL) return;
  const $ = id => document.getElementById(id), S = () => PL.S;
  const LESSON = { 'Control valve': 'vlv', 'Orifice flow meter': 'cal', 'PID controller': 'lp', 'Concept: the feedback control loop': 'lp', 'Three-element drum level': 'sig' };
  const css = document.createElement('style');
  css.textContent = `.fp .instb{flex:1 1 100%;display:flex;align-items:center;justify-content:center;gap:8px;border-color:#ff8a3d88;color:#ffc48c}.instb svg{width:17px;height:17px;flex:none}
  .instw{position:fixed;inset:0;z-index:90;background:#0b1326;display:flex}.instw iframe{flex:1;width:100%;height:100%;border:0;opacity:0;transition:opacity .25s}.instw.on iframe{opacity:1}
  .instw p{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:14px;margin:0;padding:20px;text-align:center;color:#c3cfe2}.instw.on p{display:none}.instw p a{color:#9fd0ff}.instw p button{min-height:44px;padding:0 18px;border-radius:8px}
  .learnl{display:inline-block;margin:8px 0 0;color:#ffb36b;font-weight:650;font-size:15px}`;
  document.head.append(css);
  const ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="2.5" width="13" height="15" rx="2.5"/><path d="M6.5 6h7v3h-7zM10 12.2v2.6M7 13.5h.01M13 13.5h.01"/></svg>';

  // ---------- faceplate button ----------
  function tagOf() {
    const id = ($('fpTitle')?.querySelector('.fpid') || {}).textContent, st = S(); if (!id) return null;
    const t = st.tags[id] || (st.ctl[id] && st.tags[st.ctl[id].pv]); return t && /^[FPLT]I-\d/.test(t.id) && !(SITE === 'nuc' && /^TI-11[01]$/.test(t.id)) ? t : null; // fuel temperatures are calculated, there is nothing to put on a bench
  }
  function addButton() {
    const fp = $('fp'); if (!fp || fp.querySelector('.instb')) return; const t = tagOf(); if (!t) return;
    const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<button class="instb" type="button">${ICON}Check this instrument</button>`; r.firstChild.onclick = () => open(t.id); fp.append(r);
  }

  // ---------- the shop over the plant ----------
  let W = null;
  const drift = t => SITE === 'off' && t.id === 'LI-402' && S().u.sep ? S().u.sep.ltOff || 0 : 0;
  function fault(t) { if (drift(t)) return 'zero'; return t.frozen ? (t.id[0] === 'T' ? 'dead' : 'plug') : 'none'; }
  function open(id) {
    if (W) return; const st = S(), t = st.tags[id], f = fault(t), hash = `#callout/${SITE}/${encodeURIComponent(id)}`, d = drift(t), el = document.createElement('div');
    el.className = 'instw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Instrument check, ${id}`);
    el.innerHTML = `<iframe title="Instrument Shop, ${id}" src="${ROOT}?embed=1&f=${f}&v=${(+t.v - d).toFixed(3)}${d ? '&z=' + (d / (t.hi - t.lo) * 100).toFixed(1) : ''}${hash}"></iframe><p><span>Taking ${id} to the bench…</span></p>`;
    W = { el, id, was: st.paused, focus: document.activeElement }; st.paused = true; history.pushState({ inst: 1 }, '', location.href); /* Back closes the shop, not the board */ document.body.append(el); document.documentElement.style.overflow = 'hidden';
    W.tm = setTimeout(() => { if (!W || W.ok) return; const p = el.querySelector('p'); p.innerHTML = `<span>The bench is slow to open here.</span><a href="${ROOT}${hash}" target="_blank" rel="noopener">Open it in its own page</a><button type="button">Back to the plant</button>`; p.querySelector('button').onclick = () => close(); }, 7000);
  }
  function close(back) { if (!W) return; if (back !== true && history.state && history.state.inst) history.back(); clearTimeout(W.tm); W.el.remove(); S().paused = W.was; document.documentElement.style.overflow = ''; const f = W.focus && W.focus !== document.body && W.focus.isConnected ? W.focus : document.querySelector('#fp .instb'); W = null; if (f) f.focus({ preventScroll: true }); }
  addEventListener('popstate', () => { if (W) close(true); });
  addEventListener('message', e => {
    if (!W || e.source !== W.el.querySelector('iframe').contentWindow || !e.data || !e.data.inst) return; const d = e.data;
    if (d.inst === 'ready') { W.ok = 1; clearTimeout(W.tm); W.el.classList.add('on'); W.el.querySelector('iframe').focus(); }
    if (d.inst === 'close') close();
    if (d.inst === 'done') { const t = S().tags[W.id]; if (d.fixed && t) { t.frozen = false; if (SITE === 'off' && t.id === 'LI-402' && S().u.sep) S().u.sep.ltOff = 0; } S().log.push({ t: S().t, kind: 'field', text: `${W.id}: ${String(d.text).slice(0, 160)}.`, who: 'instrument shop' }); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && W && !W.ok) close(); });

  // ---------- library and footer ----------
  function lessons() { document.querySelectorAll('#lib .lcard h3').forEach(h => { const k = LESSON[h.textContent.trim()]; if (!k || h.parentNode.querySelector('.learnl')) return; const a = document.createElement('a'); a.className = 'learnl'; a.href = `${ROOT}#learn/${k}`; a.textContent = 'Learn it hands-on in the Instrument Shop ›'; h.parentNode.append(a); }); }
  function start() {
    const fp = $('fp'), lib = $('lib'); if (fp) { new MutationObserver(addButton).observe(fp, { childList: true }); addButton(); } if (lib) { new MutationObserver(lessons).observe(lib, { childList: true }); lessons(); }
    const f = document.querySelector('footer a[href="../index.html"]'); if (f) f.insertAdjacentHTML('afterend', ` · <a href="${ROOT}" style="color:#9fd0ff">Instrument Shop</a>`);
  }
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
