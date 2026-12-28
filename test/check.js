// node test/check.js <map> [shard count]   one plant, or: node test/check.js   all of them
// 1. every assignment still scores 96 or more when its own model solution is played
// 2. every reading stays finite and no alarm comes up in an hour hands off
//    and the moves in WRONG, which an assignment teaches against, score low
// 3. every level controller settles after a 5 % setpoint step instead of swinging
const { execFile } = require('child_process'), os = require('os');
const MAPS = ['portline', 'lng', 'nh3', 'chem', 'h2', 'off', 'nuc'];
const HOUR = 3600, PASS = 96, MAX_SWING = 3; // % of span, from minute 30 to minute 60
// loops that cannot follow a step up because nothing the valve does can raise the level faster
const SLOW = { lng: ['LIC-102'] };
// moves an assignment itself calls wrong: they must not earn a pass-plus score
const WRONG = { portline: [['foaming', 'more amine without more steam', [[230, 'sp FIC-407 55'], [1300, 'sp FIC-407 40']], 65]] };
const LINKS = { portline: ['oil-slug', 'charge-pump', 'foaming'] }; // opened by links in e-mails already sent: never rename

function check(map, part, parts) {
  const w = require('./load')(map), play = require('./play'), { PL } = w, bad = [];
  const fresh = settle => { PL.reset(settle ? { settle } : {}); PL.S.speed = 1; PL.S.paused = false; return PL.S; };
  let played = 0, loops = 0;

  w.CONTENT.SCN.forEach((def, i) => {
    if (i % parts !== part) return;
    const moves = (def.run || []).filter(m => m[1]);
    if (!moves.length) return bad.push(`${def.id}: no model solution`);
    try { const { score } = play(w, def, moves); played++; if (!(score >= PASS)) bad.push(`${def.id}: model solution scores ${score}`); } catch (e) { bad.push(e.message); }
  });

  if (part === 0) {
    for (const id of LINKS[map] || []) if (!w.CONTENT.SCN.some(d => d.id === id)) bad.push(`${id}: linked from outside, but gone`);
    for (const [id, what, moves, most] of WRONG[map] || []) { const { score } = play(w, w.CONTENT.SCN.find(d => d.id === id), moves); if (score > most) bad.push(`${id}: ${what} still scores ${score}`); }
    const S = fresh(); const alarms = new Set();
    for (let i = 0; i < HOUR; i++) { PL.advance(1); Object.keys(S.alarms).forEach(k => alarms.add(k)); }
    if (alarms.size) bad.push(`alarms with hands off: ${[...alarms].join(', ')}`);
    const nan = Object.values(S.tags).filter(t => !Number.isFinite(t.v)).map(t => t.id);
    if (nan.length) bad.push(`not a number: ${nan.join(', ')}`);
  }

  const levels = Object.keys(fresh(10).ctl).filter(id => /^L/.test(id) && !(SLOW[map] || []).includes(id));
  levels.forEach((id, i) => {
    if (i % parts !== part) return;
    const S = fresh(300), c = S.ctl[id];
    if (c.lock || c.mode === 'MAN') return;
    if (c.mode === 'CAS') PL.setMode(id, 'AUTO');
    const tag = S.tags[c.pv], span = c.hi - c.lo; c.sp += 0.05 * span; loops++;
    let lo = Infinity, hi = -Infinity;
    for (let s = 0; s < HOUR; s++) { PL.advance(1); if (s > HOUR / 2) { lo = Math.min(lo, tag.v); hi = Math.max(hi, tag.v); } }
    const swing = (hi - lo) / span * 100;
    if (!(swing <= MAX_SWING)) bad.push(`${id}: still swings ${swing.toFixed(1)} % half an hour after a setpoint change`);
  });
  console.log(`${map} ${part + 1}/${parts}: ${played} assignments, ${loops} level loops, ${bad.length} problem${bad.length === 1 ? '' : 's'}${bad.map(b => '\n  ' + b).join('')}`);
  process.exitCode = bad.length ? 1 : 0;
}

const [map, part, parts] = process.argv.slice(2);
if (part != null) check(map, +part, +parts);
else {
  const jobs = (map ? [map] : MAPS).flatMap(m => [0, 1, 2].map(k => [m, k, 3])); let failed = 0;
  const next = () => { const j = jobs.shift(); if (!j) return; execFile(process.execPath, [__filename, ...j.map(String)], (e, out, err) => { process.stdout.write(out + err); if (e) { failed++; process.exitCode = 1; } next(); }); };
  for (let i = 0; i < Math.max(2, os.cpus().length); i++) next();
  process.on('exit', () => console.log(failed ? `${failed} parts failed` : 'All good'));
}
