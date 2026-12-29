// node tools/ripple/build.js            all seven plants
// node tools/ripple/build.js lng nh3    only these
// Records every fault of a plant once, with nobody at the board, and writes ripple/data-<map>.js for the Ripple Map page.
// Run it again after any change to a plant's limits, fault strengths, labels or site overview. The same code always gives the same files.
//
// How a fault is measured: the plant is started twice from the same seed, once with the fault and once without. A reading counts as moved
// when the two runs differ by MOVE of its span, so normal swings and planned ramps are not blamed on the fault.
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), { execFile } = require('child_process');
const ROOT = path.join(__dirname, '..', '..') + '/', MAPS = ['portline', 'lng', 'nh3', 'chem', 'h2', 'off', 'nuc'];
const LEAD = 60, LEN = 3300, MOVE = 0.04, BACK = 0.025, FAINT = 0.008, PER_UNIT = 5; // seconds before the fault, seconds after it, share of span
const TIMES = []; for (let t = 0; t < 300; t += 10) TIMES.push(t); for (let t = 300; t <= LEN; t += 30) TIMES.push(t);
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', enc = (v, lo, hi) => { const n = Math.max(0, Math.min(4095, Math.round((v - lo) / (hi - lo) * 4095))); return AZ[n >> 6] + AZ[n & 63]; };

function load(map) { // the plant's own scripts, in the order of its page, without anything that draws
  const w = globalThis, el = () => new Proxy(function () {}, { get: (o, k) => k === Symbol.toPrimitive ? () => '' : el(), apply: () => el(), set: () => true });
  Object.assign(w, { window: w, location: { pathname: `/${map}/`, hash: '', search: '' }, localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), head: el() }, addEventListener() {} });
  w.MAPKEY = map === 'portline' ? 'portline' : 'arena-' + map;
  for (const [, src] of fs.readFileSync(ROOT + map + '/index.html', 'utf8').matchAll(/<script src="([^"]+)"/g)) if (/(^|\/)(core|phys|units|plant|site|content|calls|board)\.js$/.test(src)) { const f = path.join(ROOT, map, src); vm.runInThisContext(fs.readFileSync(f, 'utf8'), { filename: f }); }
  return w;
}
function seed(n) { let x = n >>> 0; Math.random = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const span = t => (t.hi - t.lo) || 1, home = (w, u) => w.PL.U[u] ? u : (w.PL.MAP && w.PL.MAP.allUnit) || 'cdu';
function run(w, fault) { // every reading once a second, every alarm with its start and end
  seed(20261229); w.PL.reset({}); const S = w.PL.S, ids = Object.keys(S.tags), rows = [], al = [], open = {}; S.speed = 1;
  while (S.t < LEAD) w.PL.advance(0.25);
  const had = new Set(Object.keys(S.alarms).filter(k => S.alarms[k].active)), n0 = S.log.length, tl = S.log[n0 - 1], froz = new Set(ids.filter(i => S.tags[i].frozen)), t0 = S.t; if (fault) fault.apply(S);
  const look = t => { for (const a of Object.values(S.alarms)) if (a.active && !open[a.key] && !had.has(a.key)) { open[a.key] = { key: a.key, t: Math.max(0, Math.round(a.t - t0)), end: null, desc: a.desc, prio: a.prio, unit: home(w, a.unit), trip: !!a.trip, tag: a.tag || '' }; al.push(open[a.key]); }
    for (const k in open) if (open[k] && !(S.alarms[k] && S.alarms[k].active)) { open[k].end = t; open[k] = null; } };
  look(0);
  for (let t = 0; t <= LEN; t++) { rows.push(Float64Array.from(ids, i => S.tags[i].v)); if (t < LEN) { for (let k = 0; k < 4; k++) w.PL.advance(0.25); look(t + 1); } }
  const log = S.log.slice(tl ? S.log.lastIndexOf(tl) + 1 : 0).filter(l => l.t >= t0 && (l.kind === 'sys' || l.kind === 'radio')).map(l => [Math.round(l.t - t0), l.text.replace(/^Control, /, '').trim(), l.kind === 'radio' ? 1 : 0]);
  return { ids, rows, al, log, frozen: ids.filter(i => S.tags[i].frozen && !froz.has(i)) };
}
function measure(w, f, unit, B) {
  const key = Object.fromEntries(Object.entries(flow(w.MAPKEY.replace('arena-', '')).u).map(([u, a]) => [u, a[1]])), R = run(w, f), T = w.PL.S.tags, n = R.ids.length, moves = [], big = [];
  const baseOn = (k, t) => B.al.some(a => a.key === k && a.t <= t + 60 && (a.end == null || a.end >= t - 60));
  const al = R.al.filter(a => !baseOn(a.key, a.t));
  for (let i = 0; i < n; i++) {
    const id = R.ids[i], s = span(T[id]), u = home(w, T[id].unit); let on = -1, cnt = 0, mx = 0, start = null; const iv = [];
    for (let t = 0; t <= LEN; t++) { const d = Math.abs(R.rows[t][i] - B.rows[t][i]) / s; if (d > mx) mx = d; if (on < 0) { cnt = d >= MOVE ? cnt + 1 : 0; if (cnt >= 3) { on = t - 2; } } else if (d < BACK) { if (t - on > 5) iv.push([on, t]); on = -1; cnt = 0; } }
    if (on >= 0) iv.push([on, null]);
    big.push([mx, i]); if (iv.length || al.some(a => a.tag === id)) moves.push({ id, u, iv, mx, i });
  }
  // the readings kept for a unit: the first to move, every one with an alarm, then the largest moves
  const keep = {}, mv = {};
  for (const u of Object.keys(w.PL.U)) {
    const L = moves.filter(m => m.u === u); if (!L.length) continue;
    const first = L.filter(m => m.iv.length).sort((a, b) => a.iv[0][0] - b.iv[0][0] || b.mx - a.mx)[0], alm = L.filter(m => al.some(a => a.tag === m.id));
    const order = [...new Set([first, L.find(m => m.id === key[u] && m.iv.length), ...alm, ...L.slice().sort((a, b) => b.mx - a.mx)].filter(Boolean))].slice(0, Math.max(PER_UNIT, alm.length + 2));
    for (const m of order) keep[m.id] = TIMES.map(t => enc(R.rows[t][m.i], T[m.id].lo, T[m.id].hi)).join('');
    const all = L.flatMap(m => m.iv).sort((a, b) => a[0] - b[0]), out = []; for (const [a, b] of all) { const l = out[out.length - 1]; if (l && (l[1] == null || a <= l[1] + 180)) { if (l[1] != null) l[1] = b == null ? null : Math.max(l[1], b); } else out.push([a, b]); }
    if (out.length) mv[u] = { a: first.id, iv: out };
  }
  big.sort((a, b) => b[0] - a[0]); const top = big[0], hits = new Set([...Object.keys(mv), ...al.map(a => a.unit)]);
  const o = { id: f.id, u: unit, n: f.label, tg: keep, mv, al: al.map(a => [a.t, a.key, a.desc, a.prio, a.unit, a.trip ? 1 : 0, a.end, a.tag]), log: R.log.filter(l => !B.log.some(b => b[1] === l[1] && Math.abs(b[0] - l[0]) < 90)) };
  if (R.frozen.length) o.fz = R.frozen;
  if (!hits.size) { o.quiet = top[0] >= FAINT ? 'slow' : 'silent'; if (top[0] >= FAINT) o.most = [R.ids[top[1]], +(top[0] * 100).toFixed(1)]; }
  return o;
}
function flow(map) { return vm.runInNewContext('(' + fs.readFileSync(ROOT + 'engine/siteflow.js', 'utf8').match(/const M = (\{[\s\S]*?\n  \});/)[1] + ')')[map]; } // the site overview: where each unit stands and what joins them

if (process.argv[2] === '--part') { // one share of the faults of a plant, in a process of its own
  const [, , , map, k, of, out] = process.argv, w = load(map), all = w.PL.UNITS.flatMap(u => (u.faults || []).map(f => [f, u.id])), B = run(w, null), T = w.PL.S.tags;
  const res = { f: {} }; all.forEach(([f, u], i) => { if (i % of === +k) res.f[f.id] = measure(w, f, u, B); });
  if (+k === 0) {
    res.base = B.al.map(a => `${a.t}:${a.key}`); res.order = all.map(a => a[0].id); const M = flow(map);
    res.units = w.PL.UNITS.map(u => ({ id: u.id, s: u.short, n: u.name, l: M.u[u.id][0], h: u.hue, k: M.u[u.id][1], w: M.u[u.id][2], p: M.u[u.id][3], b: String(u.blurb || '').replace(/<[^>]+>/g, '') })); res.links = M.l.map(l => [l[0], l[1], l[2], l[3], l[5] || 's', l[6] == null ? 's' : l[6]]); res.cols = M.cols;
    res.name = (w.PL.MAP && w.PL.MAP.name) || 'Portline';
    res.tags = {}; B.ids.forEach((id, i) => { const t = T[id]; res.tags[id] = [t.desc, t.eu, t.lo, t.hi, t.dec, home(w, t.unit), t.alm || 0, TIMES.map(x => enc(B.rows[x][i], t.lo, t.hi)).join('')]; });
    res.asg = {}; for (const d of (w.CONTENT ? w.CONTENT.SCN : [])) { const src = [...(d.events || []).map(e => String(e[1])), String(d.setup || '')].join('\n'); for (const m of src.matchAll(/fault\('\w+',\s*'([\w-]+)'\)/g)) { const L = res.asg[m[1]] ||= []; if (!L.some(x => x[0] === d.id)) L.push([d.id, d.title]); } }
  }
  fs.writeFileSync(out, JSON.stringify(res)); process.exit(0);
}

const maps = process.argv.slice(2).length ? process.argv.slice(2) : MAPS, bad = maps.filter(m => !MAPS.includes(m)); if (bad.length) { console.error('Unknown plant: ' + bad.join(', ')); process.exit(1); }
const N = +process.env.JOBS || Math.max(2, os.cpus().length - 1), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ripple-')), t0 = Date.now(), left = {}, jobs = maps.sort((a, b) => (b === 'nh3') - (a === 'nh3')).flatMap(m => { const p = m === 'nh3' ? 11 : 3; left[m] = p; return Array.from({ length: p }, (_, k) => [m, k, p]); });
function finish(map, parts) {
  const P = Array.from({ length: parts }, (_, k) => JSON.parse(fs.readFileSync(`${tmp}/${map}-${k}.json`))), H = P[0], F = Object.assign({}, ...P.map(p => p.f)), used = new Set(Object.values(F).flatMap(f => [...Object.keys(f.tg), ...(f.most ? [f.most[0]] : []), ...(f.fz || [])])); H.units.forEach(u => used.add(u.k));
  const d = { id: map, name: H.name, len: LEN, ts: TIMES, cols: H.cols, units: H.units, links: H.links, tags: Object.fromEntries(Object.entries(H.tags).filter(([k]) => used.has(k))), faults: H.order.map(id => F[id]), asg: H.asg };
  fs.writeFileSync(`${ROOT}ripple/data-${map}.js`, `/* Written by tools/ripple/build.js. Do not edit: run it again. */\n(window.RIPPLE ||= {}).${map} = ${JSON.stringify(d)};\n`);
  console.log(`${map}: ${d.faults.length} faults, ${Math.round(fs.statSync(`${ROOT}ripple/data-${map}.js`).size / 1024)} KB, ${Math.round((Date.now() - t0) / 1000)} s${H.base.length ? ', alarms without any fault: ' + H.base.join(' ') : ''}`);
}
function next() { const j = jobs.shift(); if (!j) return; const [m, k, of] = j; execFile(process.execPath, [__filename, '--part', m, k, of, `${tmp}/${m}-${k}.json`], { maxBuffer: 1e8 }, (e, so, se) => { if (e) { console.error(m, se || e.message); process.exitCode = 1; } else if (!--left[m]) finish(m, of); next(); }); }
for (let i = 0; i < N; i++) next();
function index() { // the plant cards on the first screen, so they need none of the recordings
  const w = globalThis; w.window = w; require(ROOT + 'ripple/logic.js'); const o = {};
  for (const m of MAPS) { const f = `${ROOT}ripple/data-${m}.js`; if (!fs.existsSync(f)) continue; vm.runInThisContext(fs.readFileSync(f, 'utf8')); const d = w.RIPPLE[m], S = d.faults.map(q => w.RIPLOGIC.sum(d, q)), q = w.RIPLOGIC.sorted(d, 'soon').find(x => w.RIPLOGIC.sum(d, x).trip > 0);
    o[m] = { n: d.name, f: d.faults.map(x => x.id), units: d.units.length, trips: S.filter(s => s.trip != null).length, quiet: S.filter(s => s.kind === 'silent').length, wide: S.filter(s => s.reach >= d.units.length - 1).length, q: q ? [q.id, q.n, w.RIPLOGIC.sum(d, q).trip] : null }; }
  fs.writeFileSync(ROOT + 'ripple/index.js', `/* Written by tools/ripple/build.js. Do not edit: run it again. */\nwindow.RIPPLE_INDEX = ${JSON.stringify(o)};\n`);
}
process.on('exit', () => { fs.rmSync(tmp, { recursive: true, force: true }); if (!process.exitCode) index(); console.log(process.exitCode ? 'Failed: see above' : `Done in ${Math.round((Date.now() - t0) / 1000)} s`); });
