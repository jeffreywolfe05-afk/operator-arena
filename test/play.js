// Plays one assignment with a list of moves [[t, 'commands']] and returns its grade.
module.exports = function play(w, def, moves) {
  const { PL, Board } = w;
  const command = text => {
    const [verb, id, value, ...rest] = text.trim().split(/\s+/), S = PL.S, c = S.ctl[id], v = S.vlv[id];
    const need = (x, what) => { if (!x) throw Error(`${def.id}: no ${what} for "${text}"`); return x; };
    switch (verb) {
      case 'sp': {
        need(c, 'controller');
        if (c.mode === 'CAS') throw Error(`${def.id}: ${id} is in CAS, "${text}"`);
        if (c.mode === 'MAN') PL.setMode(id, 'AUTO');
        const t = S.tags[c.pv]; c.sp = PL.clamp(+value, t.lo, t.hi); PL.log('op', `${id} setpoint ${c.sp}`); break;
      }
      case 'op': need(c, 'controller'); if (c.mode !== 'MAN') PL.setMode(id, 'MAN'); c.op = +value; PL.log('op', `${id} output ${value} %`); break;
      case 'auto': case 'man': case 'cas': need(c, 'controller'); PL.setMode(id, verb.toUpperCase()); break;
      case 'start': need(S.pmp[id], 'machine'); PL.startPump(id); break;
      case 'stop': need(S.pmp[id], 'machine'); PL.stopPump(id); break;
      case 'reset': need(S.pmp[id], 'machine'); PL.resetPump(id); break;
      case 'autostart': need(S.pmp[id], 'machine').auto = true; PL.log('op', `${id} auto-start on`); break;
      case 'open': case 'close': need(v, 'valve').cmd = verb === 'open' ? 100 : 0; PL.log('op', `${id} ${verb} command`); break;
      case 'hv': need(v, 'valve').cmd = +value; PL.log('op', `${id} set to ${value} %`); break;
      case 'act': {
        const label = [value, ...rest].join(' ').toLowerCase();
        const a = need(PL.U[need(S.eq[id], 'equipment').unit].eqActions[id].find(x => x.label.toLowerCase().includes(label)), 'action');
        const n = S.log.length; a.fn(S); if (S.log.length === n) PL.log('op', a.label); break;
      }
      case 'call': PL.dispatch(id); break;
      default: throw Error(`${def.id}: unknown command "${text}"`);
    }
  };

  PL.reset(Object.assign({}, def.opts));
  const S = PL.S;
  if (def.id === 'stuck-gauge') S.u.tt.L[1] = 70; // app.js does the same when this shift starts
  if (def.setup) def.setup(S);
  S.speed = 1; S.paused = false;
  const run = Board.start(def);
  for (let i = 0; ;) {
    for (; i < moves.length && S.t >= moves[i][0]; i++) moves[i][1].split(';').filter(c => c.trim()).forEach(command);
    for (const a of Object.values(S.alarms)) if (!a.acked && S.t - a.t >= 20) PL.ack(a.key);
    run.calls.forEach((c, k) => { if (c.at != null && c.t == null && S.t - c.at > 40) Board.answer(run, k, 0); });
    if (Board.tick(run)) return Board.grade(run);
    PL.advance(1);
  }
};
