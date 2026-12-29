/* One command for the whole Incident Room:  node tools/incident/build.js
   Records every case in written.js again (one process per case, in parallel), tests every written claim against the recording and writes incident/cases.js.
   If a sentence no longer fits, it says which one and what the plant does now, writes nothing and ends with an error.
     --only a,b      check just these cases (writes nothing)       --keep     use the recordings from last time (for work on the words)
     --review FILE   also write every case in full, with its numbers, for a reader       JOBS=2   how many at once
   SEED=2 node tools/incident/build.js --only ...   the same cases on another evening's noise */
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const root = path.join(__dirname, '..', '..'), C = require('./written'), arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || ''; };
const only = arg('--only')?.split(','), keep = process.argv.includes('--keep'), tmp = path.join(os.tmpdir(), 'incident-rec' + (process.env.SEED || '')), todo = C.filter(c => !only || only.includes(c.id)), bad = [];
const mmss = s => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');

const record = c => new Promise(ok => { const f = path.join(tmp, c.id + '.json'); if (keep && fs.existsSync(f)) return ok(); fs.rmSync(f, { force: true });
  const p = spawn(process.execPath, [path.join(__dirname, 'record.js'), c.id, f]); let e = ''; p.stderr.on('data', d => e += d); p.on('close', n => { if (n || !fs.existsSync(f)) bad.push(`${c.id}: not recorded. ${(e.match(/Error: .*/) || [e.slice(-300)])[0]}`); ok(); }); });

// ---------- the checks ----------
function proof(c, r) {
  const E = r.end, al = r.al, at = re => { const a = al.find(a => re.test(a[1])); return a ? a[0] : null; };
  const V = t => { const x = r.all[t]; if (!x) throw Error(`${c.id}: no reading ${t}`); return x; }, seg = (t, to = E - 1) => V(t).v.slice(-r.t0, -r.t0 + Math.max(1, to)), T0 = t => V(t).v[-r.t0 - 1];
  const say = k => k.map(x => x instanceof RegExp ? '/' + x.source + '/' : x).join(' ');
  return k => { // -> [fits?, what the recording says, numbers it backs]
    const [op, a, b, d, e] = k, band = (v, lo, hi) => v >= lo && v <= hi, f = v => +v.toFixed(2);
    if (op === 'fact') return [true, '', [a]];
    if (op === 'lim') { const v = V(a).alm[b]; return [v === d, `limit ${v}`, [d]]; }
    if (op === 'alarm') return [at(a) != null, at(a) == null ? 'no such alarm' : `at ${at(a)} s`, (al.find(x => a.test(x[1])) || ['', ''])[1].match(/\d+(\.\d+)?/g)?.map(Number) || []];
    if (op === 'noalarm') return [at(a) == null, at(a) == null ? 'none' : `there is one at ${at(a)} s`, []];
    if (op === 'order') return [at(a) != null && at(b) != null && at(a) < at(b), `${at(a)} s, then ${at(b)} s`, []];
    if (op === 'gap') { const g = at(b) - at(a); return [at(a) != null && at(b) != null && band(g, d, e), `${g} s apart`, [g, Math.round(g / 60), Math.round(g / 5) * 5]]; }
    if (op === 'at') { const v = at(a); return [v != null && band(v, b, d), `at ${v} s`, [v, Math.round(v / 60)]]; }
    if (op === 'dur') return [band(E, a, b), `${E} s`, [E, Math.floor(E / 60), Math.round(E / 60)]];
    if (op === 'count') { const n = al.length - 1; return [n === a, `${n} alarms`, [a]]; }
    const avg = s => s.reduce((q, x) => q + x, 0) / s.length;
    const s = seg(a), lo = Math.min(...s), hi = Math.max(...s), x0 = T0(a), x1 = s[s.length - 1];
    if (op === 'above') return [lo >= b, `lowest ${f(lo)}`, [b]];
    if (op === 'below') return [hi <= b, `highest ${f(hi)}`, [b]];
    if (op === 'stay') return [lo >= b && hi <= d, `${f(lo)} to ${f(hi)}`, [lo, hi, x0, x1, avg(s)], 1];
    if (op === 'until') { const q = seg(a, E - b), l = Math.min(...q), h = Math.max(...q); return [l >= d && h <= e, `${f(l)} to ${f(h)} until ${b} s before`, [l, h, avg(q), b / 60], 1]; }
    if (op === 'start') return [band(x0, b, d), `${f(x0)}`, [x0], 1];
    if (op === 'end') return [band(x1, b, d), `${f(x1)}`, [x1], 1];
    if (op === 'min') return [band(lo, b, d), `${f(lo)}`, [lo], 1];
    if (op === 'max') return [band(hi, b, d), `${f(hi)}`, [hi], 1];
    if (op === 'rise') return [band(hi - x0, b, d), `up ${f(hi - x0)}`, [hi - x0, hi], 1];
    if (op === 'drop') return [band(x0 - lo, b, d), `down ${f(x0 - lo)}`, [x0 - lo, lo, Math.floor((x0 - lo) / 10) * 10], 1];
    throw Error(`${c.id}: unknown check ${say(k)}`);
  };
}
// a number in a sentence is backed when a check produced it: exactly for limits, to within rounding for readings
const numbers = s => [...s.replace(/[A-Z]{1,4}-\d+[A-Z]?/g, ' ').matchAll(/((?:near|about) )?([−-]?\d[\d,]*(?:\.\d+)?)/g)].map(m => [m[2], +m[2].replace(/,/g, '').replace('−', '-'), (m[2].split('.')[1] || '').length, !!m[1]]);
const backed = ([, n, dec, loose], pool) => pool.some(([v, soft]) => { const d = Math.abs(v - n); return d <= .5001 * 10 ** -dec + 1e-9 || (soft && d <= Math.abs(n) * (loose ? .06 : .015)); }); // “near” and “about” may be 6 % off

function join(c) {
  const r = JSON.parse(fs.readFileSync(path.join(tmp, c.id + '.json'))), ck = proof(c, r), err = (w, m) => bad.push(`${c.id}, ${w}: ${m}`), rv = [];
  const run = (where, list = [], extra = []) => { const pool = [...extra]; for (const k of list) { const [ok, got, nums, soft] = ck(k); if (!ok) err(where, `"${k.map(x => x instanceof RegExp ? x.source : x).join(' ')}" is not true any more: ${got}`); nums.forEach(v => pool.push([v, soft])); } return pool; };
  const text = (where, s, list, extra) => { const pool = run(where, list, extra); for (const n of numbers(s)) if (!backed(n, pool)) err(where, `nothing backs the number ${n[0]} in “${s}”`); if (/—|–/.test(s)) err(where, 'dash in the text'); };
  const base = run('intro', c.ck); text('intro', c.what, [], base); text('advice', c.tell, [], base); text('field report', c.field[1], [], [...base, ...run('field report', (c.ev.field || {}).c)]);
  // suspects: each wrong one is ruled out by evidence that can be bought in this case
  const keys = new Set([...Object.keys(c.tags), 'log', 'field']), out = {}; for (const k of keys) out[k] = new Set((c.ev[k] || {}).out || []);
  for (const k in c.ev) { if (!keys.has(k)) err('evidence', k + ' cannot be bought'); text('evidence ' + k, c.ev[k].say, c.ev[k].c, base); }
  if (c.sus.length !== 4 || c.sus[0].length !== 1) err('suspects', 'one cause and three wrong ones');
  c.sus.forEach((s, i) => { if (!i) return; const w = `suspect “${s[0]}”`; if (!(s[2] || []).length) return err(w, 'has no check'); text(w, s[1], s[2]);
    for (const m of s[1].matchAll(/[A-Z]{2,3}-\d+/g)) { if (!c.tags[m[0]]) err(w, `${m[0]} cannot be bought`); }
    for (const k of s[2]) if (r.all[k[1]] && !c.tags[k[1]]) err(w, `the check uses ${k[1]}, which cannot be bought`);
    if (![...keys].some(k => out[k].has(i))) err(w, 'no evidence rules it out'); });
  // the chain, in order
  const when = w => { if (w === 0) return 0; if (w === 'end') return r.end; if (w instanceof RegExp) { const a = r.al.find(a => w.test(a[1])); if (!a) { err('chain', `the alarm ${w} never comes`); return r.end; } return a[0]; }
    const v = r.all[w[0]].v.slice(-r.t0), i = v.findIndex(x => w[1] === '<' ? x < w[2] : x > w[2]); if (i < 0) { err('chain', `${w.join(' ')} never happens`); return r.end; } return i; };
  const chain = c.chain.map(x => { const w = x[0]; if (!Array.isArray(x[2]) && !(w instanceof RegExp || Array.isArray(w)) && !(w === 'end')) err('chain', 'step without a check: ' + x[1]); const auto = Array.isArray(w) ? [[Math.abs(w[2])]] : []; text('chain', x[1], x[2], auto); return [when(w), x[1]]; });
  for (let i = 1; i < chain.length; i++) if (chain[i][0] < chain[i - 1][0]) err('chain', `“${chain[i][1]}” now comes before “${chain[i - 1][1]}” (${chain[i][0]} s, ${chain[i - 1][0]} s)`);
  // the two pieces that would have been enough: together they rule out all three, and one points at the cause. Closest to the cause first.
  const K = [...keys].filter(k => c.ev[k]), pairs = []; for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { const a = K[i], b = K[j], n = new Set([...out[a], ...out[b]]), p = (c.ev[a].p || 0) + (c.ev[b].p || 0); if (n.size === 3 && p) { const trends = !!c.tags[a] + !!c.tags[b]; pairs.push([a, b, (c.lines.includes(a) + c.lines.includes(b)) + trends + p]); } }
  if (!pairs.length) err('evidence', 'no two pieces settle this case'); pairs.sort((a, b) => b[2] - a[2]);
  const pl = r.plays.find(p => p[0] === c.play); if (!pl) err('link', `there is no assignment ${c.play} on ${c.m}`);
  for (const k of ['assets/' + c.img]) if (!fs.existsSync(path.join(root, k))) err('picture', k + ' is missing');
  for (const l of c.lines) if (!r.tg[l]) err('film', l + ' is not among the evidence');
  const cut = Math.floor((r.end - r.t0) / r.st), tr = Object.entries(c.tags).map(([k, s]) => ({ k, s, u: r.tg[k].u, d: r.tg[k].d, sp: r.tg[k].sp, alm: r.tg[k].alm, v: r.tg[k].v.slice(0, cut) }));
  const o = { id: c.id, m: c.m, f: c.f, lv: c.lv, plant: c.plant, where: c.where, title: c.title, img: c.img, play: [c.play, pl && pl[1]], stop: c.stop || 'trip', what: c.what, field: c.field, sus: c.sus.map((s, i) => i ? [s[0], 0, s[1]] : [s[0], 1]), tell: c.tell, lines: c.lines, t0: r.t0, st: r.st, trip: r.end, chain, al: r.al, tr,
    ev: Object.fromEntries(Object.entries(c.ev).map(([k, e]) => [k, e.say])), out: Object.fromEntries(K.map(k => [k, [...out[k]]])), pairs: pairs.map(p => [p[0], p[1]]) };
  if (c.three) o.three = true;
  // the reader's copy
  const L = ['Easy', 'Medium', 'Hard'][c.lv - 1], g = (k, i) => r.tg[k].v[Math.min(cut - 1, i)], fi = -r.t0 / r.st | 0;
  rv.push(`## ${c.title}  (\`${c.id}\`)`, `${c.plant}, ${c.where}. ${L}. Fault put in: **${r.fault}** (\`${c.f}\`). Ends with the ${o.stop} ${mmss(r.end)} after the fault. Practice link: ${o.play[1]} (\`${c.play}\`).`, '', `**Intro.** ${c.what}`, '', '**Evidence**', '', '| Reading | Told as | Before | Lowest | Highest | Last | Alarm limits |', '|---|---|---|---|---|---|---|',
    ...tr.map(t => { const v = t.v.slice(fi); return `| ${t.k} | ${t.s} | ${t.v[fi]} | ${Math.min(...v)} | ${Math.max(...v)} | ${t.v[t.v.length - 1]} ${t.u} | ${Object.entries(t.alm).filter(x => x[1] != null).map(x => x[0].toUpperCase() + ' ' + x[1]).join(', ')} |`; }), '',
    `Alarm printout: ${r.al.map(a => `${mmss(a[0])} ${a[1]}`).join('; ')}.`, '', `Field report, “${c.field[0]}”: ${c.field[1]}`, '', '**Suspects**', '', `- CAUSE: ${c.sus[0][0]}`, ...c.sus.slice(1).map((s, i) => `- ${s[0]}. *${s[1]}* (also ruled out by: ${K.filter(k => out[k].has(i + 1)).join(', ')})`), '',
    `**What each piece settles.** ${K.map(k => `${k}: ${c.ev[k].say}`).join(' ')}`, '', `**Two pieces that are enough (${pairs.length} pairs):** ${o.pairs.slice(0, 4).map(p => p.join(' + ')).join('; ')}`, '', '**Chain**', '', ...chain.map(x => `1. ${mmss(x[0])} ${x[1]}`), '', `**Lesson.** ${c.tell}`, '');
  return [o, rv.join('\n')];
}

(async () => {
  fs.mkdirSync(tmp, { recursive: true }); if (new Set(C.map(c => c.id)).size !== C.length) throw Error('two cases share an id');
  const q = [...todo].sort((a, b) => (b.m === 'nh3') - (a.m === 'nh3')), n = Math.max(1, Math.min(+process.env.JOBS || os.cpus().length, q.length)), t = Date.now(); // the ammonia plant runs slowest, so it goes first
  await Promise.all([...Array(n)].map(async () => { for (let c; c = q.shift();) await record(c); }));
  const done = todo.filter(c => fs.existsSync(path.join(tmp, c.id + '.json'))).map(c => { try { return join(c); } catch (e) { bad.push(`${c.id}: ${e.message}`); } }).filter(Boolean);
  const rf = arg('--review'); if (rf) { fs.mkdirSync(path.dirname(rf), { recursive: true }); fs.writeFileSync(rf, `# Incident Room: ${done.length} cases for review\n\nMade by tools/incident/build.js from the plants' own recordings. Times are minutes:seconds after the fault.\n\n${done.map(d => d[1]).join('\n')}`); }
  if (bad.length) { console.error(`\n${bad.length} claims do not fit the recordings. Nothing was written.\n\n- ${bad.join('\n- ')}\n`); process.exit(1); }
  if (!only) fs.writeFileSync(path.join(root, 'incident', 'cases.js'), "// Recorded from the plants' own simulators with one fault put in and nobody at the board. Times are seconds after the fault. Made by tools/incident/build.js; the words are in tools/incident/written.js.\nwindow.CASES=" + JSON.stringify(done.map(d => d[0])) + ';\n');
  console.log(`${done.length} cases on ${new Set(done.map(d => d[0].m)).size} plants fit their recordings (${Math.round((Date.now() - t) / 1000)} s).${only ? ' Nothing written: --only is a check.' : ' incident/cases.js is written.'}`);
})();
