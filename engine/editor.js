/* Operator Arena scenario editor (#editor): build a custom assignment from a form, save it locally,
 * play it through the normal assignment runner and share it as a compact URL code (#editor/<code>). */
(() => {
  const X = window.ArenaX, esc = X.esc, MAP = X.MAP, $ = id => document.getElementById(id);
  const KEY = 'custom.' + MAP;
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const OBJT = { band: 'Keep a value within a band', reach: 'Reach a value', noalm: 'No alarm on a tag', notrip: 'No equipment trip' };
  // a new one starts as a small shift that can be played as it stands
  const blank = () => { const u = PL.UNITS[0], c = Object.values(PL.S.ctl).find(q => q.unit === u.id && PL.S.tags[q.pv] && PL.S.tags[q.pv].alm) || {}, t = c.pv || (Object.values(PL.S.tags).find(q => q.unit === u.id && q.alm) || {}).id;
    return { v: 1, m: MAP, ti: 'Trouble at the ' + u.name.toLowerCase().replace(/\b(lng|bop|pem|eo|meg|psa|h2)\b/g, x => x.toUpperCase()), b: 'The unit is lined out and quiet. Something goes wrong in the first minutes. Find it, keep the unit inside its limits and hand it over steady.', h: '', u: u.id, l: 2, lim: 30, pre: '', cs: [], f: u.faults.length ? [[4, u.id, u.faults[0].id]] : [], o: t ? [suggest(['band', t]), ['notrip']] : [['notrip']] }; };
  let E = null, shared = null, editingId = null;

  // a link, or a list from a career code, can hold anything: keep what this plant knows, as numbers and plain text
  function clean(sp) {
    const n = (v, d) => v === '' || v == null || !isFinite(+v) ? d : +v, s = (v, m) => String(v == null ? '' : v).slice(0, m), A = v => (Array.isArray(v) ? v : []).filter(Array.isArray).slice(0, 30), T = id => PL.S.tags[id] ? id : '';
    const o = { v: 1, m: /^[\w-]+$/.test(sp.m || '') ? sp.m : MAP, ti: s(sp.ti, 60), b: s(sp.b, 600), h: s(sp.h, 200), u: sp.u === 'ov' || PL.U[sp.u] ? sp.u : PL.UNITS[0].id, l: Math.max(1, Math.min(3, Math.round(n(sp.l, 2)))), lim: n(sp.lim, 30), pre: X.scns().some(q => q.id === sp.pre) ? sp.pre : '',
      cs: A(sp.cs).filter(c => PL.S.ctl[c[0]]).map(c => [c[0], n(c[1], ''), /^(AUTO|MAN)$/.test(c[2]) ? c[2] : '']), f: A(sp.f).filter(f => PL.U[f[1]] && PL.U[f[1]].faults.some(q => q.id === f[2])).map(f => [n(f[0], 0), f[1], f[2]]),
      o: A(sp.o).filter(q => OBJT[q[0]]).map(q => q[0] === 'notrip' ? ['notrip'] : q[0] === 'noalm' ? ['noalm', T(q[1])] : q[0] === 'band' ? ['band', T(q[1]), n(q[2], null), n(q[3], null)] : ['reach', T(q[1]), q[2] === '<=' ? '<=' : '>=', n(q[3], null)]) };
    if (sp.id) o.id = s(sp.id, 40).replace(/[^\w-]/g, ''); return o;
  }

  // ---------- compile a spec into an assignment definition the runner understands ----------
  const tagTxt = id => { const t = PL.S.tags[id]; return t ? `${id} (${t.desc})` : id; };
  const eu = id => (PL.S.tags[id] || {}).eu || '';
  function objOf(o) {
    const g = id => PL.get(id);
    switch (o[0]) {
      case 'band': return { k: 'keep', t: `Keep ${o[1]} between ${o[2]} and ${o[3]} ${eu(o[1])}`, f: () => g(o[1]) >= o[2] && g(o[1]) <= o[3], why: `${tagTxt(o[1])} has to stay inside the band for the whole shift.` };
      case 'reach': return { k: 'reach', t: `Get ${o[1]} ${o[2] === '<=' ? 'down to' : 'up to'} ${o[3]} ${eu(o[1])}`, f: () => o[2] === '<=' ? g(o[1]) <= o[3] : g(o[1]) >= o[3], why: `${tagTxt(o[1])} must reach the target before time runs out.` };
      case 'noalm': return { k: 'keep', t: `No alarm on ${o[1]}`, f: () => !Object.values(PL.S.alarms).some(a => a.active && (a.tag === o[1] || String(a.key).startsWith(o[1] + '.'))), why: `An alarm on ${tagTxt(o[1])} means the upset went too far.` };
      default: return { k: 'keep', t: 'No equipment trip', f: () => PL.S.stats.trips === 0, why: 'A trip costs production and a restart.' };
    }
  }
  function idOf(sp) { const c = Object.assign({}, sp); delete c.id; return 'c-' + hash(JSON.stringify(c)); }
  function compile(sp) {
    const base = sp.pre && X.scns().find(s => s.id === sp.pre);
    const obj = sp.o.map(objOf);
    const def = {
      id: sp.id || idOf(sp), custom: true, spec: sp, unit: sp.u, level: sp.l, limit: Math.round(sp.lim * 60), title: sp.ti, brief: sp.b, hint: sp.h || undefined,
      opts: Object.assign({ settle: 400 }, base ? base.opts : {}),
      setup: S => { if (base && base.setup) base.setup(S); for (const [id, v, m] of sp.cs) { const c = S.ctl[id]; if (!c) continue; if (m) c.mode = m; if (v !== '' && v != null && !isNaN(v)) c.sp = +v; } },
      events: sp.f.map(([min, u, fid]) => [Math.max(1, min * 60), S => { const f = PL.U[u] && PL.U[u].faults.find(q => q.id === fid); if (f) f.apply(S); }]),
      obj,
    };
    if (!obj.some(o => o.k === 'reach')) def.steps = [{ t: 'Hold the plant inside its limits until the shift ends. ' + sp.b, d: () => false }];
    return def;
  }
  function validate(sp) {
    const err = [];
    if (!sp.ti.trim()) err.push('Give it a title.');
    const lim = sp.lim >= 3 && sp.lim <= 180, no = v => v == null || isNaN(v); if (!lim) err.push('Time limit must be 3 to 180 minutes.');
    if (!sp.o.length) err.push('Add at least one objective.');
    sp.o.forEach((o, i) => { if (o[0] !== 'notrip' && !PL.S.tags[o[1]]) err.push(`Objective ${i + 1}: pick a tag.`); if (o[0] === 'band' && (no(o[2]) || no(o[3]))) err.push(`Objective ${i + 1}: enter a low and a high limit.`); else if (o[0] === 'band' && !(o[2] < o[3])) err.push(`Objective ${i + 1}: the low limit must be below the high limit.`); if (o[0] === 'reach' && no(o[3])) err.push(`Objective ${i + 1}: enter a target value.`); });
    if (lim) sp.f.forEach((f, i) => { if (!(f[0] >= 0 && f[0] < sp.lim)) err.push(`Fault ${i + 1}: time must be inside the time limit.`); });
    return err;
  }

  // ---------- form ----------
  const unitTags = u => Object.values(PL.S.tags).filter(t => u === 'ov' || t.unit === u || !t.unit).sort((a, b) => a.id.localeCompare(b.id));
  const unitCtls = u => Object.values(PL.S.ctl).filter(c => u === 'ov' || c.unit === u || (PL.S.tags[c.pv] || {}).unit === u);
  const allFaults = () => PL.UNITS.flatMap(u => u.faults.map(f => [u.id, f.id, `${u.short}: ${(f.label || f.name || f.id)}`]));
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`;
  const tagSel = (cur, cls = 'e-tag') => `<select class="${cls}" aria-label="Tag">${opt('', 'Pick a tag…', cur)}${unitTags(E.u).map(t => opt(t.id, `${t.id} · ${t.desc}${t.eu ? ' (' + t.eu + ')' : ''}`, cur)).join('')}</select>`;
  function objRow(o, i) {
    const t = PL.S.tags[o[1]], u = t ? t.eu : '';
    return `<div class="erow" data-i="${i}"><span class="en">${i === 0 ? 'Main' : i + 1}</span><select class="e-ot" aria-label="Objective type">${Object.entries(OBJT).map(([k, l]) => opt(k, l, o[0])).join('')}</select>
      ${o[0] === 'notrip' ? '' : tagSel(o[1])}
      ${o[0] === 'band' ? `<label class="enum"><span>low</span><input type="number" step="any" class="e-a" value="${o[2] ?? ''}"></label><label class="enum"><span>high</span><input type="number" step="any" class="e-b" value="${o[3] ?? ''}"></label><em>${esc(u)}</em>` : ''}
      ${o[0] === 'reach' ? `<select class="e-op" aria-label="Direction">${opt('>=', 'at or above', o[2])}${opt('<=', 'at or below', o[2])}</select><label class="enum"><span>target</span><input type="number" step="any" class="e-b" value="${o[3] ?? ''}"></label><em>${esc(u)}</em>` : ''}
      <button class="ex" data-ed="rm-o" aria-label="Remove objective">✕</button></div>`;
  }
  async function render(sub) {
    const root = $('editorRoot'); if (!root) return; await NET.ready;
    if (sub && sub.length > 8) {
      try { const sp = await NET.unpack(sub); if (!sp || sp.v !== 1) throw 0; shared = clean(sp); shared._code = sub; E = clean(sp); delete E.id; editingId = null; } catch { shared = { bad: true }; }
      history.replaceState(null, '', '#editor');
    }
    if (!E) E = blank();
    const saved = await X.customList();
    const other = shared && shared.m && shared.m !== MAP;
    root.innerHTML = `${shared ? shared.bad ? '<div class="xnote warn">That share link is damaged or incomplete.</div>' : `<div class="xnote">${other ? `This assignment was made for another map (${esc(shared.m.replace(/^arena-/, ''))}). <a href="../${esc(shared.m.replace(/^arena-/, ''))}/index.html#editor/${esc(shared._code || '')}">Open it there</a> or adapt it below.` : `Shared assignment loaded: <b>${esc(shared.ti)}</b>. Play it, or save it to your list.`}</div>` : ''}
    <div class="egrid">
      <form class="pcard eform" id="eForm" autocomplete="off" onsubmit="return false">
        <h3>${editingId ? 'Edit assignment' : 'New assignment'}</h3>
        <label class="ef"><span>Title</span><input id="eTi" maxlength="60" value="${esc(E.ti)}"></label>
        <div class="ef3"><label class="ef"><span>Unit</span><select id="eU">${PL.UNITS.map(u => opt(u.id, u.name, E.u)).join('')}${opt('ov', 'Whole site', E.u)}</select></label>
          <label class="ef"><span>Difficulty</span><select id="eL">${[1, 2, 3].map(l => opt(l, ['', 'Easy', 'Medium', 'Hard'][l], E.l)).join('')}</select></label>
          <label class="ef"><span>Time limit (min)</span><input id="eLim" type="number" min="3" max="180" value="${E.lim}"></label></div>
        <label class="ef"><span>Brief</span><textarea id="eB" rows="4" maxlength="600">${esc(E.b)}</textarea></label>
        <label class="ef"><span>Hint (optional, costs 5 points to read)</span><input id="eH" maxlength="200" value="${esc(E.h || '')}"></label>
        <h4>Start state</h4>
        <label class="ef"><span>Preset</span><select id="ePre">${opt('', 'Normal: lined out and steady', E.pre)}${X.scns().map(s => opt(s.id, 'Same start as: ' + s.title, E.pre)).join('')}</select></label>
        <div id="eCs">${E.cs.map((c, i) => `<div class="erow" data-i="${i}"><select class="e-c" aria-label="Controller">${unitCtls(E.u).map(q => opt(q.id, `${q.id} · ${q.desc}`, c[0])).join('')}</select><label class="enum"><span>SP</span><input type="number" step="any" class="e-sp" value="${c[1] ?? ''}"></label><select class="e-md" aria-label="Mode">${opt('', 'keep mode', c[2])}${opt('AUTO', 'AUTO', c[2])}${opt('MAN', 'MAN', c[2])}</select><button class="ex" data-ed="rm-c" aria-label="Remove">✕</button></div>`).join('')}</div>
        <button type="button" class="eadd" data-ed="add-c">+ Controller setpoint or mode</button>
        <h4>Timed faults</h4>
        <div id="eF">${E.f.map((f, i) => `<div class="erow" data-i="${i}"><label class="enum"><span>at min</span><input type="number" min="0" step="0.5" class="e-ft" value="${f[0]}"></label><select class="e-f" aria-label="Fault">${allFaults().map(([u, id, l]) => opt(u + '|' + id, l, f[1] + '|' + f[2])).join('')}</select><button class="ex" data-ed="rm-f" aria-label="Remove">✕</button></div>`).join('') || '<p class="note">No faults: the shift runs on whatever the start state gives.</p>'}</div>
        <button type="button" class="eadd" data-ed="add-f">+ Fault</button>
        <h4>Objectives</h4><p class="note">The first objective is the main job: miss it and the score is capped at 45.</p>
        <div id="eO">${E.o.map(objRow).join('')}</div>
        <button type="button" class="eadd" data-ed="add-o">+ Objective</button>
        <p class="note xerr" id="eErr" role="alert"></p>
        <div class="ebtns"><button type="button" class="pri" data-ed="play">▶ Play now</button><button type="button" class="blue" data-ed="save">${editingId ? 'Save changes' : 'Save'}</button><button type="button" data-ed="share">Share link</button><button type="button" data-ed="new">New</button></div>
        <textarea id="eLink" rows="2" readonly hidden aria-label="Share link"></textarea>
      </form>
      <div class="eside"><section class="pcard epv" id="ePv" aria-label="Preview"></section><section class="pcard elist"><h3>Your assignments <small>${saved.length}</small></h3>${saved.length ? `<ul>${saved.map(s => `<li><div><b>${esc(s.ti)}</b><small>${esc(X.unitName(s.u))} · ${s.lim} min · ${s.f.length} fault${s.f.length === 1 ? '' : 's'} · ${s.o.length} objective${s.o.length === 1 ? '' : 's'}</small></div><span><button class="pri" data-ed="lplay" data-id="${s.id}">▶</button><button data-ed="ledit" data-id="${s.id}">Edit</button><button data-ed="ldel" data-id="${s.id}" aria-label="Delete">✕</button></span></li>`).join('')}</ul>` : '<p class="note">Nothing saved yet. Build one on the left, or open a link someone shared with you.</p>'}
        <h4>How it works</h4><p class="note">Custom assignments run through the same runner as the built-in ones: same scoring, debrief and replay. Each one gets its own leaderboard. A share link carries the whole assignment in the address, so it works on any copy of the site.</p></section></div>
    </div>`;
    preview();
  }
  // what the shift will look like, drawn while the form is filled in
  function preview() {
    const el = $('ePv'); if (!el || !E) return; const lim = Math.max(3, +E.lim || 30), at = m => Math.max(0, Math.min(100, m / lim * 100)), u = PL.U[E.u], step = [5, 10, 15, 30, 60].find(s => lim / s <= 6) || 60, ticks = []; for (let m = 0; m <= lim; m += step) ticks.push(m);
    const f = E.f.map(([m, q, id]) => [+m || 0, ((PL.U[q] || { faults: [] }).faults.find(x => x.id === id) || {}), PL.U[q]]).sort((a, b) => a[0] - b[0]), src = `../assets/units/${MAP.replace('arena-', '')}-${u ? u.id : 'site'}.jpg`, h = '<div class="epv-h"><img alt=""><div><small></small><b></b></div></div>';
    if (!el.firstChild) el.innerHTML = h + '<div class="epv-b"></div>'; const im = el.querySelector('img'); if (im.getAttribute('src') !== src) im.src = src; im.onerror = () => { im.style.visibility = 'hidden'; }; im.onload = () => { im.style.visibility = ''; };
    el.querySelector('.epv-h small').textContent = `${u ? u.name : 'Whole site'} · ${['', 'Easy', 'Medium', 'Hard'][E.l]} · ${lim} min`; el.querySelector('.epv-h b').textContent = E.ti || 'No title yet';
    el.querySelector('.epv-b').innerHTML = `<div class="epv-t" role="img" aria-label="Timeline of ${lim} minutes with ${f.length} faults"><i class="ax"></i>${ticks.map(m => `<span style="left:${at(m)}%">${m}</span>`).join('')}${f.map(([m, q]) => `<em style="left:${at(m)}%" title="${esc(q.label || q.id || '')}"></em>`).join('')}</div>
      <ul class="epv-l">${f.map(([m, q, x]) => `<li class="f"><b>${m} min</b>${esc(q.label || q.name || q.id || 'Pick a fault')}${x ? ` <small>${esc(x.short)}</small>` : ''}</li>`).join('') || '<li class="n">No faults: the start state is the challenge.</li>'}${E.o.map((o, i) => { let t = 'Pick a tag'; try { if (o[0] === 'notrip' || o[1]) t = objOf(o).t; } catch {} return `<li class="o"><b>${i ? 'Goal' : 'Main goal'}</b>${esc(t.replace(/NaN|undefined/g, '…'))}</li>`; }).join('')}</ul>`;
  }
  document.addEventListener('input', e => { if (e.target.closest('#eForm')) { collect(); preview(); } });
  function collect() {
    const f = $('eForm'); if (!f) return E;
    const sp = Object.assign({}, E, { ti: $('eTi').value.trim(), u: $('eU').value, l: +$('eL').value, lim: +$('eLim').value, b: $('eB').value.trim(), h: $('eH').value.trim(), pre: $('ePre').value });
    sp.cs = [...f.querySelectorAll('#eCs .erow')].map(r => [r.querySelector('.e-c').value, r.querySelector('.e-sp').value === '' ? '' : +r.querySelector('.e-sp').value, r.querySelector('.e-md').value]);
    sp.f = [...f.querySelectorAll('#eF .erow')].map(r => { const [u, id] = r.querySelector('.e-f').value.split('|'); return [+r.querySelector('.e-ft').value, u, id]; });
    sp.o = [...f.querySelectorAll('#eO .erow')].map(r => { const t = r.querySelector('.e-ot').value, tag = r.querySelector('.e-tag')?.value || '', a = r.querySelector('.e-a'), b = r.querySelector('.e-b'); return t === 'notrip' ? ['notrip'] : t === 'noalm' ? ['noalm', tag] : t === 'band' ? ['band', tag, a && a.value !== '' ? +a.value : NaN, b && b.value !== '' ? +b.value : NaN] : ['reach', tag, r.querySelector('.e-op')?.value || '>=', b && b.value !== '' ? +b.value : NaN]; });
    delete sp.id; return (E = sp);
  }
  function suggest(o) { const t = PL.S.tags[o[1]]; if (!t) return o; const v = t.v, span = (t.hi - t.lo) || 1, r = x => +x.toFixed(Math.max(0, t.dec)); if (o[0] === 'band') { o[2] = r(t.alm && t.alm.l != null ? t.alm.l : Math.max(t.lo, v - span * 0.08)); o[3] = r(t.alm && t.alm.h != null ? t.alm.h : Math.min(t.hi, v + span * 0.08)); } if (o[0] === 'reach') { o[2] = '>='; o[3] = r(v + span * 0.05); } return o; }
  const err = m => { const e = $('eErr'); if (e) e.textContent = m; };
  async function saveSpec(sp) { const list = await X.customList(); sp.id = editingId || idOf(sp); const i = list.findIndex(s => s.id === sp.id || s.id === editingId); if (i >= 0) list[i] = sp; else list.unshift(sp); await NET.kvPut(KEY, list.slice(0, 40)); editingId = sp.id; return sp; }
  function play(sp) { const def = compile(sp); APP.startScn(def); }

  document.addEventListener('change', e => {
    if (!e.target.closest('#eForm')) return;
    const row = e.target.closest('.erow');
    if (e.target.id === 'eU') { collect(); E.cs = []; E.o = E.o.map(o => o[0] === 'notrip' ? o : [o[0], '']); render(); return; }
    if (e.target.classList.contains('e-ot') || e.target.classList.contains('e-tag')) { collect(); const i = +row.dataset.i, o = E.o[i]; if (e.target.classList.contains('e-ot')) { E.o[i] = o[0] === 'notrip' ? [o[0]] : [o[0], o[1] || '']; } suggest(E.o[i]); render(); return; }
    collect(); preview();
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-ed]'); if (!b) return;
    const a = b.dataset.ed;
    if (a.startsWith('l')) {
      const list = await X.customList(), sp = list.find(s => s.id === b.dataset.id); if (!sp) return;
      if (a === 'lplay') return play(sp);
      if (a === 'ledit') { E = JSON.parse(JSON.stringify(sp)); editingId = sp.id; shared = null; if (location.hash !== '#editor') location.hash = 'editor'; else render(); scrollTo(0, 0); return; }
      if (a === 'ldel') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure?'; return; } await NET.kvPut(KEY, list.filter(s => s.id !== sp.id)); if (editingId === sp.id) editingId = null; render(); document.dispatchEvent(new CustomEvent('arena:customs')); return; }
      if (a === 'lshare') { const t = location.href.split('#')[0] + '#editor/' + await NET.pack(Object.assign({}, sp, { id: undefined })); try { await navigator.clipboard.writeText(t); APP.toast('Share link copied'); } catch { prompt('Copy this link', t); } return; }
    }
    if (!$('eForm')) return;
    collect();
    if (a === 'add-c') { const c = unitCtls(E.u)[0]; if (!c) return err('This unit has no controllers.'); E.cs.push([c.id, +c.sp.toFixed(2), '']); }
    if (a === 'rm-c') E.cs.splice(+b.closest('.erow').dataset.i, 1);
    if (a === 'add-f') { const f = allFaults().find(q => q[0] === E.u) || allFaults()[0]; if (!f) return err('This map has no faults.'); E.f.push([Math.min((E.lim >= 3 ? E.lim : 30) - 1, 2 + E.f.length * 5), f[0], f[1]]); }
    if (a === 'rm-f') E.f.splice(+b.closest('.erow').dataset.i, 1);
    if (a === 'add-o') { const t = unitTags(E.u).find(q => q.alm) || unitTags(E.u)[0]; E.o.push(suggest(['band', t ? t.id : ''])); }
    if (a === 'rm-o') E.o.splice(+b.closest('.erow').dataset.i, 1);
    if (a === 'new') { E = blank(); editingId = null; shared = null; }
    if (['play', 'save', 'share'].includes(a)) {
      const v = validate(E); if (v.length) return err(v.join(' '));
      if (a === 'play') { const sp = editingId ? await saveSpec(E) : Object.assign({}, E, { id: idOf(E) }); return play(sp); }
      if (a === 'save') { await saveSpec(E); APP.toast(NET.kept ? 'Saved to your assignments' : 'Saved for this visit only: this browser does not let the site keep anything. A share link keeps it.'); document.dispatchEvent(new CustomEvent('arena:customs')); }
      if (a === 'share') { const code = await NET.pack(Object.assign({}, E, { id: undefined })), t = location.href.split('#')[0] + '#editor/' + code, ta = $('eLink'); ta.hidden = false; ta.value = t; ta.select(); try { await navigator.clipboard.writeText(t); err('Link copied. Anyone opening it gets this assignment.'); } catch { err('Copy the link below.'); } return; }
    }
    render();
  });

  // custom assignments on the assignments page
  async function assignBlock() {
    const host = $('acards'); if (!host) return;
    const list = await X.customList(); let blk = $('xcust');
    if (!blk) { blk = document.createElement('div'); blk.id = 'xcust'; blk.className = 'xcust'; host.after(blk); }
    const pb = await NET.personalBests(MAP);
    blk.innerHTML = `<h3>Your custom assignments</h3>${list.length ? `<div class="alistc">${list.map(s => `<article class="acard" style="--c:${(PL.U[s.u] || {}).hue || '#1546c8'}"><div class="meta"><span>${esc(X.unitName(s.u))}</span><span class="dots">${'●'.repeat(s.l)}${'○'.repeat(3 - s.l)}</span><span>Custom</span><span>${s.lim} min</span></div><h3>${esc(s.ti)}</h3><p>${esc(s.b)}</p><div class="row arow"><span class="meta">${pb[s.id] ? `<span class="best">Best score ${pb[s.id].score}</span>` : '<span>Not played yet</span>'}<button class="mlink" data-ed="lshare" data-id="${s.id}">Share</button><button class="mlink" data-ed="ledit" data-id="${s.id}">Edit</button></span><button class="pri" data-ed="lplay" data-id="${s.id}">Start</button></div></article>`).join('')}</div>` : ''}<p class="note">${list.length ? '' : 'None yet. '}<a class="edl" href="#editor">Open the scenario editor ›</a> to build your own: pick the unit, the start state, faults on a timer and what counts as success.</p>`;
  }
  X.on('assign', assignBlock);
  document.addEventListener('arena:customs', () => { if (location.hash === '#assignments') assignBlock(); });
  X.view('editor', 'Scenario editor', 'Build your own assignment: choose a unit and start state, schedule faults, set the objectives and a time limit. Save it, play it, or send it to someone as a link.', render, ['Scenario editor', '✎']);
  X.compile = compile; X.clean = clean;
})();
