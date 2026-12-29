// node engine/duel.test.js   the challenge link (engine/duel.js): every assignment there and back, cut, changed and hostile codes, length of the link
const path = require('path'), { execFileSync } = require('child_process'), MAPS = ['portline', 'lng', 'nh3', 'chem', 'h2', 'off', 'nuc'], ORIGIN = 'https://operatorarena.com/';
if (!process.argv[2]) { let bad = 0; for (const m of MAPS) try { process.stdout.write(execFileSync(process.execPath, [__filename, m])); } catch (e) { bad = 1; process.stdout.write(String(e.stdout) + String(e.stderr)); } process.exit(bad); }
const map = process.argv[2], w = require('../test/load')(map), assert = require('assert'); require(path.join(__dirname, 'duel.js'));
const { PL, Board, CONTENT, DuelCode: C } = w, T = id => PL.S.tags[id]; let max = 0, at = '', none = [], n = 0, slips = 0;
const R = Math.random, int = m => Math.floor(R() * m), A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', junk = k => Array.from({ length: k }, () => A[int(62)]).join('');
const sane = (d, tags, o) => { // whatever comes out has to be safe to show
  assert(/^[A-Za-z0-9_\-. ]{1,20}$/.test(o.name)); assert(o.score >= 0 && o.score <= 100 && o.early >= 0 && o.early <= 25 && o.end >= 60 && o.end <= Math.max(60, d.limit) + 5); o.cats.forEach((c, i) => assert(c >= 0 && c <= [45, 20, 15, 10, 10][i]));
  for (const L of [o.moves, o.alarms, o.tripsAt, o.flips]) { assert(L.length <= 16); L.forEach(t => assert(t >= 0 && t <= o.end)); } assert(o.lines.length <= 2); for (const l of o.lines) { assert(tags.includes(l.id) && l.v.length === 90); l.v.forEach(v => assert(Number.isFinite(v))); } };
for (const d of CONTENT.SCN) {
  PL.reset(Object.assign({}, d.opts)); d.setup?.(PL.S); const r = Board.start(d), tags = r.tags; if (!tags.length) none.push(d.id);
  const wave = id => { const t = T(id), z = t.lo || 0; return Array.from({ length: 200 }, (_, i) => z + (t.hi - z) * (0.5 + 0.4 * Math.sin(i / 9) * R())); }, times = m => Array.from({ length: m }, () => int(d.limit)).sort((a, b) => a - b);
  const run = { score: 97, cats: [45, 20, 13, 9, 10], early: 17, end: d.limit, hint: true, on0: true, trips: 2, crit: 3, name: 'Harbor-Kestrel-Long99', moves: times(16), alarms: times(12), tripsAt: times(6), flips: times(16), lines: [0, 1].filter(k => tags[k]).map(k => ({ k, v: wave(tags[k]) })) };
  const code = C.encode(map, d, tags, T, run), { run: o, err } = C.decode(map, d, tags, T, code); assert(!err, `${d.id}: ${err}`); sane(d, tags, o);
  assert.deepStrictEqual([o.score, o.cats, o.end, o.hint, o.on0, o.trips, o.crit, o.name, o.moves, o.alarms, o.tripsAt, o.flips], [97, run.cats, d.limit, true, true, 2, 3, 'Harbor-Kestrel-Long', run.moves, run.alarms, run.tripsAt, run.flips].map((x, i) => i === 7 ? C.name(run.name) : x)); assert.strictEqual(o.early, C.early(d, 17));
  run.lines.forEach((l, j) => { const t = T(tags[l.k]), e = (t.hi - (t.lo || 0)) * 0.005; assert(Math.abs(o.lines[j].v[0] - l.v[0]) <= e && Math.abs(o.lines[j].v[89] - l.v[199]) <= e); });
  const link = `${ORIGIN}${map}/#assignments/${d.id}/${code}`; assert(/^[A-Za-z0-9:/.#-]+$/.test(link)); if (link.length > max) { max = link.length; at = d.id; }
  const other = CONTENT.SCN.find(x => x.id !== d.id); assert(C.decode(map, other, tags, T, code).err); assert(C.decode(map, d, tags.concat('X-1'), T, code).run.lines.length === 0);
  for (let k = 0; k < 30; k++) { assert(C.decode(map, d, tags, T, code.slice(0, int(code.length))).err, 'cut'); const i = 1 + int(code.length - 1), c = code.slice(0, i) + junk(1) + code.slice(i + 1); if (c !== code) assert(C.decode(map, d, tags, T, c).err, 'changed'); const f = C.decode(map, d, tags, T, '1' + junk(1 + int(500))); if (f.run) { slips++; sane(d, tags, f.run); } }
  n++;
}
// a code that passes the check but whose bytes are nonsense: what a hostile sender would write
const d = CONTENT.SCN[0]; PL.reset(Object.assign({}, d.opts)); d.setup?.(PL.S); const tags = Board.start(d).tags; let shown = 0;
const src = require('fs').readFileSync(path.join(__dirname, 'duel.js'), 'utf8').split('window.Duel = ')[0].replace('return { V,', 'return { hash, to62, V,').replace('window.DuelCode', 'globalThis.RAW'); (0, eval)(src);
const seal = b => { const c = RAW.hash(b, RAW.hash(map + '/' + d.id)); return '1' + RAW.to62([c & 255, c >> 8 & 255, c >> 16 & 255, ...b]); };
for (let k = 0; k < 4000; k++) { const b = Array.from({ length: 22 + int(260) }, () => int(256)); if (k % 2) { b[13] = 6; '<img> '.split('').forEach((c, i) => { b[14 + i] = c.charCodeAt(0); }); b[20] = 0; b[21] = 0; b[22] = 0; b[23] = 0; b[24] = 0; b.length = 25; } const o = C.decode(map, d, tags, T, seal(b)); if (o.run) { shown++; sane(d, tags, o.run); assert(!/[<>]/.test(o.run.name)); } }
for (const s of [null, undefined, '', '1', '0', '<script>', '2abc', '1' + 'z'.repeat(5000), '1%00', '1_-', {}, 5]) assert(C.decode(map, d, tags, T, s).err); assert.strictEqual(C.decode(map, d, tags, T, '2abc').err, 'new');
assert(max < 900); console.log(`${map}: ${n} assignments there and back, longest link ${max} (${at}), hostile codes shown safely ${shown}${slips ? `, random codes that passed ${slips}` : ''}${none.length ? `, no reading to race: ${none.join(', ')}` : ''}`);
