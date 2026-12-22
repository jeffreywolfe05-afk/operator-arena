/* Instrument Shop physics: transmitters, 4-20 mA loops and control valves. No DOM in here, so it can be tested on its own.
   Transmitter  a sensor with real error shapes, sensor trims, range and an output stage
   Circuit      nodal solution of a two-wire loop, with the multimeter loading the circuit like a real one
   Valve        actuator force balance with friction, a positioner, an I/P and the air supply */
window.INST = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- signals ----------
  const pctOfMa = ma => (ma - 4) / 16 * 100, maOfPct = p => 4 + p * 0.16;
  // NAMUR NE 43: 3.8 to 20.5 mA carries a measurement, 3.6 mA or less and 21 mA or more signal a failure
  const ne43 = ma => ma < 3.6 ? ['Failure, low', 'bad'] : ma < 3.8 ? ['Between bands', 'warn'] : ma < 4 ? ['Just under range', 'warn'] : ma <= 20 ? ['Valid measurement', 'ok'] : ma <= 20.5 ? ['Just over range', 'warn'] : ma < 21 ? ['Between bands', 'warn'] : ['Failure, high', 'bad'];

  // ---------- transmitter ----------
  // Errors are in % of the sensor span. zero: offset. span: gain error. lin: mid-scale bow. hyst: width between up and down.
  function transmitter(o = {}) {
    const t = Object.assign({ lrv: 0, urv: 100, zero: 0, span: 0, lin: 0, hyst: 0, dacZero: 0, dacSpan: 0, z: 0, g: 1, zRef: 0, sqrt: false, dead: false, high: false, forced: null }, o);
    const S = t.sensorSpan || (t.urv - t.lrv); t.sensorSpan = S; let last = 0, dir = 0;
    // raw sensor value in process units for a true input x
    t.raw = x => {
      const f = clamp((x - (t.base ?? t.lrv)) / S, -0.2, 1.3); if (Math.abs(f - last) > 0.002) { dir = f > last ? 1 : -1; last = f; }
      const mid = clamp(4 * f * (1 - f), 0, 1);
      return x + S / 100 * (t.zero + t.span * f + t.lin * mid + t.hyst / 2 * -dir * mid);
    };
    t.pv = x => (t.raw(x) - t.zRef) * t.g + t.zRef + t.z;           // what HART reports after the sensor trims
    t.pct = x => { const p = (t.pv(x) - t.lrv) / (t.urv - t.lrv) * 100; return t.sqrt ? 10 * Math.sqrt(Math.max(0, p)) : p; };
    t.ao = x => t.forced != null ? t.forced : t.high ? 22 : clamp(maOfPct(t.pct(x)), 3.8, 20.5); // the current it means to send
    t.ma = x => { if (t.dead) return 0; const a = t.ao(x); return a + t.dacZero + (a - 4) / 16 * t.dacSpan; };
    // trims: the lower trim shifts the whole line, the upper trim turns it about the lower trim point
    t.lowerTrim = (x, ref) => { t.z += ref - t.pv(x); t.lo = ref; };
    t.upperTrim = (x, ref) => { const piv = t.lo ?? t.lrv, now = t.pv(x); if (Math.abs(now - piv) < S * 0.2) return false; const k = (ref - piv) / (now - piv); const z0 = t.zRef; const off = t.z; t.g *= k; t.z = piv + ((z0 + off) - piv) * k - z0; return true; };
    // output trim: match the current to the meter at 4 and 20 mA
    t.trim4 = () => { t.dacZero = 0; }; t.trim20 = () => { t.dacSpan = 0; };
    return t;
  }

  // ---------- two-wire loop ----------
  /* 24 V supply, fuse F1, knife-disconnect terminal, field cable to the junction box, junction-box terminals, flying lead
     to the transmitter and back to the 250 ohm resistor on the input card.
     P -F1- A -knife- B ==cable== C -JB+- D --lead-- X(+) transmitter Y(-) --lead-- E -JB-- F ==cable== G -250R- N(0 V) */
  const NODES = ['P', 'A', 'B', 'C', 'D', 'X', 'Y', 'E', 'F', 'G', 'N'];
  const OPEN = 1e9;
  function loop(o = {}) {
    return Object.assign({ vs: 24, rs: 2, power: true, fuse: 0.3, knife: 0.05, cabP: 9, jbP: 0.05, leadP: 0.4, leadN: 0.4, jbN: 0.05, cabN: 9, sense: 250, leakJB: OPEN, earthN: OPEN, reversed: false, tx: 12, vmin: 12 }, o);
  }
  function gauss(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (p !== i) { [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; }
      const d = A[i][i] || 1e-15; for (let r = i + 1; r < n; r++) { const f = A[r][i] / d; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
    }
    const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / (A[i][i] || 1e-15); } return x;
  }
  // meter: { a, b, r } puts a resistance between two test points (10 Mohm on volts, a few ohms on mA)
  function solve(L, meter) {
    const ix = Object.fromEntries(NODES.map((n, i) => [n, i])), n = NODES.length - 1; // N is the 0 V reference
    const run = tx => {
      const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
      const G = (p, q, r) => { const g = 1 / Math.max(r, 1e-3), i = ix[p], j = ix[q]; if (i < n) A[i][i] += g; if (j < n) A[j][j] += g; if (i < n && j < n) { A[i][j] -= g; A[j][i] -= g; } };
      const I = (p, q, amps) => { if (ix[p] < n) b[ix[p]] -= amps; if (ix[q] < n) b[ix[q]] += amps; }; // current drawn from p, delivered to q
      for (let i = 0; i < n; i++) A[i][i] += 1e-11;
      if (L.power) { G('P', 'N', L.rs); I('N', 'P', L.vs / L.rs); } else G('P', 'N', 1e7);
      G('P', 'A', L.fuse); G('A', 'B', L.knife); G('B', 'C', L.cabP); G('C', 'D', L.jbP); G('D', 'X', L.leadP); G('Y', 'E', L.leadN); G('E', 'F', L.jbN); G('F', 'G', L.cabN); G('G', 'N', L.sense);
      G('D', 'E', L.leakJB); G('F', 'N', L.earthN);
      if (meter && meter.a !== meter.b) G(meter.a, meter.b, meter.r);
      if (tx.k === 'i') { I('X', 'Y', tx.i); G('X', 'Y', 5e6); } else if (tx.k === 'v') { G('X', 'Y', 60); I('Y', 'X', tx.v / 60); } else G('X', 'Y', 4e5);
      const V = gauss(A, b); V.push(0); const o = {}; NODES.forEach((q, i) => o[q] = V[i]); return o;
    };
    const want = L.tx / 1000; let V, itx;
    if (L.reversed || want <= 0 || !L.power) { V = run({ k: 'off' }); itx = (V.X - V.Y) / 4e5; }
    else {
      V = run({ k: 'i', i: want }); itx = want;
      if (V.X - V.Y < L.vmin) { // not enough voltage: the transmitter sits at its lift-off voltage and the wiring sets the current
        V = run({ k: 'v', v: L.vmin - 0.4 }); itx = (V.X - V.Y - (L.vmin - 0.4)) / 60;
        if (itx < 0.0034) { V = run({ k: 'off' }); itx = (V.X - V.Y) / 4e5; }
      }
    }
    const r = { V, tx: itx * 1000, card: V.G / L.sense * 1000, knife: (V.A - V.B) / Math.max(L.knife, 1e-3) * 1000, supply: L.power ? (L.vs - V.P) / L.rs * 1000 : 0 };
    if (L.sense > 1e6) r.card = 0;
    if (meter) r.meter = { v: V[meter.a] - V[meter.b], ma: (V[meter.a] - V[meter.b]) / meter.r * 1000 };
    return r;
  }
  // resistance between two points with the loop powered down
  function ohms(L, a, b) {
    const T = 1e-4; // the meter's test current, in amps
    const ix = Object.fromEntries(NODES.map((n, i) => [n, i])), n = NODES.length, A = Array.from({ length: n }, () => new Array(n).fill(0)), B = new Array(n).fill(0);
    const G = (p, q, r) => { const g = 1 / Math.max(r, 1e-3), i = ix[p], j = ix[q]; A[i][i] += g; A[j][j] += g; A[i][j] -= g; A[j][i] -= g; };
    G('P', 'A', L.fuse); G('A', 'B', L.knife); G('B', 'C', L.cabP); G('C', 'D', L.jbP); G('D', 'X', L.leadP); G('Y', 'E', L.leadN); G('E', 'F', L.jbN); G('F', 'G', L.cabN); G('G', 'N', L.sense); G('D', 'E', L.leakJB); G('F', 'N', L.earthN); G('X', 'Y', 4e5); G('P', 'N', 1e7);
    for (let i = 0; i < n; i++) A[i][i] += 1e-12; B[ix[a]] += T; B[ix[b]] -= T; const V = gauss(A, B); return Math.abs(V[ix[a]] - V[ix[b]]) / T;
  }

  // ---------- control valve ----------
  /* Air-to-open globe valve. Pressures in bar. The bench set is 0.2 to 1.0 bar: the spring balances 0.2 bar shut and 1.0 bar open.
     fric is the packing friction, as actuator pressure. The stem only moves when the force beats the friction, then slips. */
  function valve(o = {}) {
    const v = Object.assign({ cmd: 0, supply: 1.6, pSet: 0, p: 0, x: 0, ind: 0, fric: 0.02, spring: 1, leak: 0, posZero: 0, posSpan: 0, slack: 0, block: 0, ip: 0, vel: 0, integ: 0 }, o);
    v.bal = x => 0.2 + 0.8 * v.spring * x / 100;             // pressure that balances the spring at travel x
    v.step = dt => {
      const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      for (let i = 0; i < n; i++) {
        const tgt = v.cmd <= 0.5 ? -4 : v.cmd >= 99.5 ? 108 : v.cmd * (1 + v.posSpan / 100) + v.posZero; // tight shut-off and full-open cut-offs
        // what the positioner believes: linkage slack hides the first part of any movement
        if (v.slack) { if (v.x - v.ind > v.slack / 2) v.ind = v.x - v.slack / 2; else if (v.ind - v.x > v.slack / 2) v.ind = v.x + v.slack / 2; } else v.ind = v.x;
        const e = tgt - v.ind; v.integ = clamp(v.integ + e * h * 0.012, -0.6, 1.4);
        const want = clamp(v.integ + e * 0.012 + 0.2 + 0.008 * clamp(tgt, 0, 100), 0, v.supply); v.pSet = want;
        if (want >= v.supply && e > 0) v.integ -= e * h * 0.012; if (want <= 0 && e < 0) v.integ -= e * h * 0.012;
        v.p += (want - v.p) * Math.min(1, h * 6) - v.leak * v.p * h; v.p = clamp(v.p, 0, v.supply);
        const f = v.p - v.bal(v.x), stat = v.fric, dyn = v.fric * 0.45;
        if (v.slip || Math.abs(f) > stat) { const drive = Math.abs(f) - dyn; if (drive > 0) { v.slip = true; v.x += Math.sign(f) * Math.min(drive * 125 * Math.min(1, h * 14), 60 * h); } if (drive <= 0.002) v.slip = false; }
        v.x = clamp(v.x, v.block, 100);
      }
      return v;
    };
    v.run = (cmd, s) => { v.cmd = cmd; v.step(s); return v.x; };
    // friction band read from a signature: half the pressure gap between the opening and closing lines
    v.signature = (pts = 60) => { const save = Object.assign({}, v), up = [], dn = []; v.run(0, 25); for (let i = 0; i <= pts; i++) { v.run(i / pts * 100, 0.9); up.push([v.p, v.x]); } v.run(100, 6); for (let i = pts; i >= 0; i--) { v.run(i / pts * 100, 0.9); dn.push([v.p, v.x]); } v.run(0, 12); dn.push([v.p, v.x]); Object.assign(v, { cmd: save.cmd }); return { up, dn }; };
    return v;
  }

  // ---------- random but repeatable ----------
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let s = hash(seed); return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  // ---------- thermometers, for the lesson ----------
  const pt100 = t => 100 * (1 + 3.9083e-3 * t - 5.775e-7 * t * t);             // IEC 60751, above 0 degC
  return { clamp, pctOfMa, maOfPct, ne43, transmitter, loop, solve, ohms, valve, rng, hash, pt100, NODES, OPEN };
})();
