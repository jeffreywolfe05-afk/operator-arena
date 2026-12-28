/* Operator Arena platform shell: extra views, "More" menu, run tracking, leaderboards (#ranks), score submission.
 * Map-agnostic: needs window.MAPKEY, PL, CONTENT, Profile, NET. Load after net.js and before app.js. */
window.ArenaX = (() => {
  let X = null;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAP = window.MAPKEY || 'arena-lng';
  // the Instrument Shop is not a plant: it has jobs instead of assignments, and no trends, editor or crew
  const SHOP = !!(window.PL && PL.MAP && PL.MAP.shop), W1 = SHOP ? 'job' : 'assignment', PLACE = SHOP ? 'in the shop' : 'on this map';
  const mapName = () => (window.PL && PL.MAP && PL.MAP.name) || (document.title.split('·')[1] || 'Operator Arena').trim();
  const subs = {}, views = {}, modals = {}, more = [];
  const on = (ev, fn) => (subs[ev] ||= []).push(fn);
  const emit = (ev, a) => (subs[ev] || []).forEach(f => { try { f(a); } catch (e) { console.error(e); } });
  const fmtT = s => s == null ? '--' : PL.clock(s).replace(/^00:/, '');
  const fmtD = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const scns = () => (window.CONTENT && CONTENT.SCN) || [];
  const unitName = u => (window.PL && PL.U && PL.U[u] && PL.U[u].name) || 'Whole site';

  // ---------- view sections + More menu ----------
  function section(id, title, lead) {
    const main = document.querySelector('main'); if (!main || $('v-' + id)) return $('v-' + id);
    const s = document.createElement('section'); s.id = 'v-' + id; s.className = 'view xview';
    s.innerHTML = `<div class="band"><div class="wrap"><h1 class="ph1">${esc(title)}</h1>${lead ? `<p class="lead xlead">${lead}</p>` : ''}<div id="${id}Root"></div></div></div>`;
    main.appendChild(s); return s;
  }
  function view(id, title, lead, render, menu) { section(id, title, lead); views[id] = render; if (menu) more.push([id, menu[0], menu[1]]); }

  function buildMenu() {
    const nav = document.querySelector('.site nav'); if (!nav || nav.querySelector('.navmore')) return;
    const btn = document.createElement('button'); btn.className = 'navmore'; btn.type = 'button'; btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'More: ranks, analytics, certification, editor, crew');
    btn.innerHTML = '<span class="nm-l">More</span><i aria-hidden="true">▾</i>';
    const prof = nav.querySelector('.navprof'); nav.insertBefore(btn, prof || null);
    const m = document.createElement('div'); m.className = 'xmenu'; m.id = 'xmenu'; m.hidden = true; m.setAttribute('role', 'menu');
    const ORD = ['ranks', 'cert', 'analytics', 'editor', 'crew']; more.sort((a, b) => ORD.indexOf(a[0]) - ORD.indexOf(b[0]));
    m.innerHTML = (SHOP ? '' : '<a role="menuitem" class="xm-ph" href="#trends"><i aria-hidden="true">〜</i>Trends</a>') + more.map(([id, lbl, ic]) => `<a role="menuitem" href="#${id}"><i aria-hidden="true">${ic}</i>${esc(lbl)}</a>`).join('') + (SHOP ? '' : '<a role="menuitem" href="../inst/index.html"><i aria-hidden="true">⚒</i>Instrument Shop</a>') + `<div class="xm-me"><span data-x-cs>${esc(NET.me ? NET.me.callsign : '')}</span><small>${esc(NET.backend.label)}</small></div>`;
    document.body.appendChild(m);
    const place = () => { const r = btn.getBoundingClientRect(); m.style.top = Math.round(r.bottom + 6) + 'px'; m.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px'; };
    const close = () => { m.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', e => { e.stopPropagation(); if (m.hidden) { place(); m.hidden = false; btn.setAttribute('aria-expanded', 'true'); [...m.querySelectorAll('a')].find(a => a.offsetParent)?.focus({ preventScroll: true }); } else close(); });
    document.addEventListener('click', e => { if (!m.hidden && !e.target.closest('#xmenu')) close(); }); ['hashchange', 'popstate'].forEach(k => addEventListener(k, () => { if (!m.hidden) close(); }));
    m.addEventListener('click', e => { if (e.target.closest('a')) close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { close(); btn.focus(); } });
    addEventListener('resize', close); addEventListener('scroll', () => { if (!m.hidden) place(); }, { passive: true });
    const mark = () => { const v = location.hash.slice(1).split('/')[0]; const inMore = more.some(x => x[0] === v) || (v === 'trends' && innerWidth <= 440); btn.classList.toggle('cur', inMore); m.querySelectorAll('a').forEach(a => a.getAttribute('href') === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); };
    addEventListener('hashchange', mark); mark();
    NET.onChange(me => document.querySelectorAll('[data-x-cs]').forEach(e => e.textContent = me.callsign));
    NET.ready.then(me => document.querySelectorAll('[data-x-cs]').forEach(e => e.textContent = me.callsign));
  }

  // ---------- per-run tracking (alarm acknowledge times, field requests, crew radio) ----------
  const RT = { acks: [], seen: new Map(), fr: 0, fd0: 0, roger: [], t0: 0 };
  function hook() {
    if (!window.PL || !PL.on || !PL.S) return setTimeout(hook, 150);
    PL.on('reset', () => { RT.acks = []; RT.seen.clear(); RT.fr = 0; RT.roger = []; RT.fd0 = Object.keys(PL.S.done || {}).length; for (const [k, a] of Object.entries(PL.S.alarms)) RT.seen.set(k + '@' + Math.round(a.t || 0), true); });
    PL.on('log', () => { const g = PL.S.log[PL.S.log.length - 1]; if (g && g.kind === 'radio' && /^Request sent/.test(g.text)) RT.fr++; });
    PL.on('sec', () => {
      for (const [k, a] of Object.entries(PL.S.alarms)) { const id = k + '@' + Math.round(a.t || 0); const r = RT.seen.get(id); if (r == null) RT.seen.set(id, !!a.acked); else if (r === false && a.acked) { RT.seen.set(id, true); RT.acks.push(Math.max(0, Math.round(PL.S.t - (a.t || PL.S.t)))); } }
      if (RT.seen.size > 500) { const it = RT.seen.keys(); for (let i = 0; i < 150; i++) RT.seen.delete(it.next().value); }
    });
  }
  hook();
  const safetyOf = st => Math.round(Math.max(0, Math.min(100, 100 - 25 * (st.trips || 0) - 6 * (st.crit || 0) - 1.5 * Math.max(0, (st.alarms || 0) - 3))));

  document.addEventListener('arena:result', async ev => {
    const d = ev.detail, def = d.def, objs = def.obj || [];
    if (d.repeat) { const mb = $('modalBody'), c = RT.lastBox; if (mb && c) { const sc = mb.querySelector('.bd-s + p') || mb.querySelector('.grade') || mb.querySelector('.score'); const n = c.cloneNode(true); if (sc) sc.after(n); else mb.prepend(n); } return; }
    RT.lastBox = null;
    const kind = k => objs.map((o, i) => [o, d.st[i]]).filter(([o]) => o.k === k);
    const keep = kind('keep'), reach = kind('reach');
    const x = { f: objs.filter((o, i) => d.st[i] === 'bad').map(o => o.t).slice(0, 6), a: RT.acks.slice(0, 40), fr: RT.fr, fd: Object.keys(PL.S.done || {}).length - RT.fd0, rg: RT.roger.slice(0, 20), al: d.stats.alarms || 0, tr: d.stats.trips || 0, cr: d.stats.crit || 0, h: d.hint ? 1 : 0, kp: [keep.filter(q => q[1] === 'ok').length, keep.length], rc: [reach.filter(q => q[1] === 'ok').length, reach.length], mf: d.mainFail ? 1 : 0, dc: d.calls || [0, 0] };
    const entry = { map: MAP, scn: def.id, title: def.title, unit: def.unit, score: d.score, time: Math.round(d.t), limit: def.limit, safety: Math.max(0, safetyOf(d.stats) - (def.unsafe ? def.unsafe() : 0)), level: def.level || 1, x, meta: { level: def.level, limit: def.limit, title: def.title } };
    if (def.custom) entry.custom = 1;
    emit('pre-submit', entry);
    const res = await NET.submit(Object.assign({}, entry, { meta: undefined })).catch(e => (console.error(e), null));
    const mb = $('modalBody'); if (!res || !mb || !$('modal').classList.contains('on')) { emit('result', { entry, res }); return; }
    const box = document.createElement('div'); box.className = 'xres';
    box.innerHTML = `<div title="100 minus trips, critical alarms and alarm floods"><small>${SHOP ? 'Safe work' : 'Safety score'}</small><b>${entry.safety}<em>/100</em></b></div><div><small>Time</small><b>${fmtT(entry.time)}</b></div>${entry.score >= 65 || (res.prevBest || 0) >= 65 ? `<div><small>Board rank</small><b>${res.rank ? '#' + res.rank : '--'}<em>/${res.of}</em></b></div>` : mb.querySelector('.bd-s') ? '' : '<div><small>To pass</small><b>65</b></div>'}${res.pb && entry.score >= 65 ? '<span class="xpb">Personal best</span>' : res.prevBest != null ? `<span class="xpb2">Best ${res.prevBest}</span>` : ''}<a href="#ranks/${encodeURIComponent(def.id)}" class="xlink" data-m="x-goto">Leaderboard ›</a>`;
    const sc = mb.querySelector('.bd-s + p') || mb.querySelector('.grade') || mb.querySelector('.score'); if (sc) (sc.className === 'grade' && sc.nextElementSibling && sc.nextElementSibling.tagName === 'P' ? sc.nextElementSibling : sc).after(box); else mb.prepend(box);
    RT.lastBox = box.cloneNode(true);
    emit('result', { entry, res });
  });
  modals['x-goto'] = b => { APP.endRun(); location.hash = b.getAttribute('href').slice(1); };

  // ---------- leaderboards view ----------
  const RS = { tab: 'map', period: 'all', metric: 'score', scn: null };
  const botChip = '<span class="xbot" title="Practice bot crew, not a real player">BOT</span>';
  function rowsHtml(rows, kind) {
    if (!rows.length) return `<p class="note">No entries yet. Finish ${SHOP ? 'a job' : 'an assignment'} to post a score.</p>`;
    return `<ol class="xboard">${rows.map(r => `<li class="${r.me ? 'me' : ''}${r.bot ? ' bot' : ''}"><span class="rk">${r.rank}</span><span class="cs">${esc(r.me ? NET.me.callsign : r.cs)}${r.bot ? botChip : ''}${r.me ? '<span class="xyou">you</span>' : ''}</span>${kind === 'map' ? `<span class="v"><b>${r.points}</b><small>${r.played} played · safety ${r.safety}</small></span>` : `<span class="v"><b>${RS.metric === 'time' ? fmtT(r.time) : RS.metric === 'safety' ? r.safety : r.score}</b><small>${RS.metric === 'score' ? `safety ${r.safety} · ${fmtT(r.time)}` : `score ${r.score}`} · ${fmtD(r.at)}</small></span>`}</li>`).join('')}</ol>`;
  }
  async function customList() { const l = await NET.kvGet('custom.' + MAP); return Array.isArray(l) ? l.filter(s => s && typeof s === 'object').map(s => X && X.clean ? X.clean(s) : s) : []; }
  async function renderRanks(sub) {
    const root = $('ranksRoot'); if (!root) return; await NET.ready;
    if (sub) { RS.tab = 'scn'; try { RS.scn = decodeURIComponent(sub); } catch { RS.scn = sub; } }
    const all = scns(), cust = (await customList()).map(c => ({ id: c.id, title: c.ti + ' (custom)', level: c.l, limit: c.lim * 60 }));
    const list = all.concat(cust); if (!RS.scn || !list.some(s => s.id === RS.scn)) RS.scn = (list[0] || {}).id;
    const meta = list.find(s => s.id === RS.scn) || {};
    const B = RS.tab === 'map' ? await NET.mapBoard({ map: MAP, scns: all, period: RS.period }) : await NET.board({ map: MAP, scn: RS.scn, meta, period: RS.period, metric: RS.metric });
    const pb = await NET.personalBests(MAP);
    const seg = (k, opts) => `<div class="seg xseg" role="group">${opts.map(([v, l]) => `<button data-rs="${k}" data-v="${v}" aria-pressed="${RS[k] === v}">${l}</button>`).join('')}</div>`;
    root.innerHTML = `<div class="pgrid xranks">
      <section class="pcard xme"><h3>Your callsign</h3><p class="note">A pseudonym is all the leaderboards use: no sign-up, no email, no password. Keep your progress with a career code.</p>
        <div class="xcs"><input id="xCs" maxlength="20" value="${esc(NET.me.callsign)}" aria-label="Callsign"><button id="xCsSave" class="pri">Save</button><button id="xCsNew" title="Random callsign">Random</button></div>
        <p class="note xerr" id="xCsErr" role="status"></p>
        <p class="note">Leaderboard: <b>${esc(NET.backend.label)}</b>. ${NET.backend.shared ? '' : 'Scores are stored in this browser; practice bot crews (marked BOT) keep the boards company.'}</p>
        <label class="xchk"><input type="checkbox" id="xBots" ${NET.showBots ? 'checked' : ''}> Show practice bot crews</label></section>
      <section class="pcard xcar"><h3>Career code</h3><p class="note">Copy this code to move your callsign, scores, certificates and custom assignments to another browser or device.</p>
        <div class="xcs"><button id="xExp" class="blue">Create career code</button></div><textarea id="xCode" rows="3" readonly hidden aria-label="Your career code"></textarea>
        <details class="xdet"><summary>Import a career code</summary><textarea id="xImp" rows="3" placeholder="OA1-..." aria-label="Paste a career code"></textarea><button id="xImpGo">Import</button><p class="note xerr" id="xImpMsg" role="status"></p></details></section>
      <section class="pcard xbcard"><div class="xbh"><h3>${RS.tab === 'map' ? `${esc(mapName())} board` : SHOP ? 'Job board' : 'Assignment board'}</h3>${seg('tab', [['map', SHOP ? 'Shop' : 'Plant'], ['scn', SHOP ? 'Job' : 'Assignment']])}</div>
        <div class="xctl">${seg('period', [['all', 'All time'], ['week', 'This week']])}${RS.tab === 'scn' ? seg('metric', [['score', 'Score'], ['time', 'Time'], ['safety', 'Safety']]) : ''}</div>
        ${RS.tab === 'scn' ? `<select id="xScn" aria-label="Assignment">${list.map(s => `<option value="${esc(s.id)}" ${s.id === RS.scn ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}</select>` : ''}
        <p class="note">${RS.tab === 'map' ? `Sum of each crew's best score over the ${all.length} ${W1}s (max ${B.max}).` : esc(B.label)}${RS.period === 'week' ? ` Since ${fmtD(NET.weekStart())}.` : ''}${B.mine ? ` You are <b>#${B.mine.rank}</b> of ${B.total}.` : ''}</p>
        ${rowsHtml(B.rows, RS.tab)}${B.mine && !B.rows.some(r => r.me) ? `<p class="note">…</p>${rowsHtml([B.mine], RS.tab)}` : ''}</section>
      <section class="pcard xpbs"><h3>Personal bests</h3>${Object.keys(pb).length ? `<div class="scroll"><table class="xtab"><thead><tr><th>${SHOP ? 'Job' : 'Assignment'}</th><th>Best</th><th>Fastest pass</th><th>Safest</th><th>Runs</th></tr></thead><tbody>${list.filter(s => pb[s.id]).map(s => { const p = pb[s.id]; return `<tr><td><a href="#ranks/${encodeURIComponent(s.id)}">${esc(s.title)}</a></td><td><b>${p.score}</b></td><td>${fmtT(p.time)}</td><td>${p.safety}</td><td>${p.n}</td></tr>`; }).join('')}</tbody></table></div>` : `<p class="note">Finish any ${W1} and your bests show up here.</p>`}</section>
    </div>`;
    root.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => { RS[b.dataset.rs] = b.dataset.v; if (b.dataset.rs === 'tab' && b.dataset.v === 'map' && location.hash !== '#ranks') { history.replaceState(null, '', '#ranks'); } renderRanks(); });
    const sel = $('xScn'); if (sel) sel.onchange = () => { RS.scn = sel.value; history.replaceState(null, '', '#ranks/' + encodeURIComponent(sel.value)); renderRanks(); };
    $('xBots').onchange = e => { NET.showBots = e.target.checked; renderRanks(); };
    $('xCsNew').onclick = () => { $('xCs').value = NET.newCallsign(); };
    $('xCsSave').onclick = async () => { try { await NET.setCallsign($('xCs').value); $('xCsErr').textContent = NET.kept ? 'Saved.' : 'Used for this visit only: this browser does not let the site keep anything.'; } catch (e) { $('xCsErr').textContent = e.message; } };
    $('xExp').onclick = async () => { const t = $('xCode'); t.hidden = false; t.value = 'Packing…'; t.value = await NET.exportCode(); t.select(); try { await navigator.clipboard.writeText(t.value); $('xExp').textContent = 'Copied to clipboard'; } catch { $('xExp').textContent = 'Select and copy the code'; } };
    $('xImpGo').onclick = async () => { const m = $('xImpMsg'); try { const r = await NET.importCode($('xImp').value); const t = `Welcome back, ${r.callsign}. ${r.scores} score${r.scores === 1 ? '' : 's'} imported.`; await renderRanks(); if ($('xImpMsg')) { $('xImpMsg').textContent = t; $('xImpMsg').closest('details')?.setAttribute('open', ''); $('xImpMsg').scrollIntoView({ block: 'center' }); } } catch (e) { m.textContent = e.message || 'Could not read that code'; } };
  }
  view('ranks', 'Leaderboards', SHOP ? 'Best score, fastest pass and safest work for every job, a board for the whole shop, and a weekly board that starts fresh every Monday.' : 'Best score, fastest pass and safest shift for every assignment, a board for the whole map, and a weekly board that starts fresh every Monday.', renderRanks, ['Leaderboards', '♛']);

  // ---------- assignments page: leaderboard strip + per-card rank ----------
  document.addEventListener('arena:assign', async () => {
    const ap = $('aprog'); if (!ap) return; await NET.ready;
    let strip = $('xstrip'); if (!strip) { strip = document.createElement('div'); strip.id = 'xstrip'; strip.className = 'xstrip'; ap.after(strip); }
    const [A, W] = await Promise.all([NET.mapBoard({ map: MAP, scns: scns() }), NET.mapBoard({ map: MAP, scns: scns(), period: 'week', limit: 3 })]);
    strip.innerHTML = `<div class="xs-me"><small>Signed on as</small><b data-x-cs>${esc(NET.me.callsign)}</b><span>${A.mine ? `#${A.mine.rank} of ${A.total} ${PLACE}` : 'Not on the board yet'}</span></div>
      <div class="xs-wk"><small>This week</small><ol>${W.rows.map(r => `<li class="${r.me ? 'me' : ''}"><span>${esc(r.me ? NET.me.callsign : r.cs)}${r.bot ? botChip : ''}</span><b>${r.points}</b></li>`).join('')}</ol></div>
      <div class="xs-go"><a href="#ranks">Leaderboards ›</a><a href="#cert">Certification ›</a>${SHOP ? '' : '<a href="#editor">Build an assignment ›</a>'}</div>`;
    const cards = document.querySelectorAll('#acards [data-start]');
    for (const b of cards) {
      const id = b.dataset.start, s = scns().find(q => q.id === id); if (!s) continue;
      const r = await NET.board({ map: MAP, scn: id, meta: s, limit: 1 }); const meta = b.closest('.arow')?.querySelector('.meta'); if (!meta || !r.mine || meta.querySelector('.xbrd')) continue; // no score of your own yet: nothing to compare
      const sp = document.createElement('a'); sp.className = 'xbrd'; sp.href = '#ranks/' + encodeURIComponent(id); sp.textContent = `Board #${r.mine.rank}/${r.total}`; meta.appendChild(sp);
    }
    emit('assign');
  });

  // ---------- dialogs: while one is open the page behind is out of reach of Tab, and focus goes back where it came from ----------
  function trap() {
    const D = [$('modal'), $('mv')].filter(Boolean), open = e => e.id === 'mv' ? !e.hidden : e.classList.contains('on'); let last = null, was = null;
    addEventListener('focusin', e => { if (!D.some(d => d.contains(e.target))) last = e.target; });
    const sync = () => {
      const top = D.find(open) || null; if (top === was) return; const from = was; was = top;
      for (const e of document.body.children) if (e !== top && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName) && e.id !== 'toast') e.inert = !!top;
      if (top) { top.inert = false; if (!top.contains(document.activeElement)) { const b = top.firstElementChild; if (b) { if (!b.hasAttribute('tabindex')) b.setAttribute('tabindex', '-1'); b.focus({ preventScroll: true }); } } }
      else if (from) { const p = $('pause'), b = last && last.isConnected && last.getClientRects().length ? last : document.body.dataset.view === 'control' && p; if (b) b.focus({ preventScroll: true }); } // a brief opens the board: go on from its Pause button
    };
    const ob = new MutationObserver(sync); for (const d of D) ob.observe(d, { attributes: true, attributeFilter: ['class', 'hidden'] }); sync();
  }
  addEventListener('DOMContentLoaded', trap);
  if (document.readyState !== 'loading') setTimeout(trap, 0);
  addEventListener('DOMContentLoaded', buildMenu);
  if (document.readyState !== 'loading') setTimeout(buildMenu, 0);
  return X = { views, modal: (m, b) => { if (modals[m]) modals[m](b); }, modals, on, emit, view, esc, MAP, mapName, SHOP, scns, unitName, fmtT, fmtD, RT, safetyOf, customList };
})();
