// Plays an assignment in steps, so that a run can be continued after going back. The commands are those of test/play.js.
const fs = require('fs'), path = require('path');
module.exports = w => {
  const { PL, Board } = w, src = fs.readFileSync(path.join(__dirname, '../test/play.js'), 'utf8'), a = src.indexOf('const command ='), b = src.indexOf('PL.reset(');
  const command = new Function('PL', 'def', src.slice(a, b) + '; return command;')(PL, { id: 'rewind' });
  let run = null; PL.on('sec', () => { if (run && !run.done && !PL.S.settling && Board.tick(run)) run.done = true; }); // the marking runs on the second, as on the page
  const start = def => { run = null; PL.reset(Object.assign({}, def.opts)); const S = PL.S; if (def.id === 'stuck-gauge') S.u.tt.L[1] = 70; if (def.setup) def.setup(S); S.speed = 1; S.paused = false; return run = Board.start(def); };
  function drive(r, moves, { wrong = 0, ack = 20, until = 1e9 } = {}) { // from where the plant stands now to the end
    const S = PL.S; S.paused = false; let i = moves.findIndex(m => m[0] >= S.t); if (i < 0) i = moves.length;
    while (!r.done && S.t < until) {
      for (; i < moves.length && S.t >= moves[i][0]; i++) moves[i][1].split(';').filter(c => c.trim()).forEach(c => { try { command(c); } catch (e) { if (!/CAS/.test(e.message)) throw e; } });
      for (const a of Object.values(S.alarms)) if (!a.acked && S.t - a.t >= ack) PL.ack(a.key);
      r.calls.forEach((c, k) => { if (c.at != null && c.t == null && S.t - c.at > 40) { if (wrong) Board.answer(r, k, wrong); Board.answer(r, k, 0); } });
      PL.advance(1);
    }
    return r.done;
  }
  return { start, drive };
};
