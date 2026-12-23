/* Operator Arena process engine: thermodynamics and equipment physics shared by every map.
   Simplified but real: published correlations for steam, reaction equilibria and heat transfer, solved every step. */
window.Phys = (() => {
  const R = 8.314; // kJ/kmol·K
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const K = c => c + 273.15;

  // ---------- water and steam ----------
  // saturation temperature from pressure (Antoine, valid 1 to 220 bar a), °C
  const tsat = pBar => 1810.94 / (8.14019 - Math.log10(Math.max(0.01, pBar) * 750.06)) - 244.485;
  const psat = tC => Math.pow(10, 8.14019 - 1810.94 / (244.485 + tC)) / 750.06;
  // latent heat of vaporisation, kJ/kg (Watson form fitted to steam tables)
  const hfg = tC => 2501 * Math.pow(Math.max(0, 1 - tC / 374), 0.38);
  // liquid and superheated steam enthalpy, kJ/kg (reference: liquid at 0 °C)
  const hl = tC => 4.19 * tC * (1 + 0.00055 * Math.max(0, tC - 100));
  const hv = (pBar, tC) => { const ts = tsat(pBar); return hl(ts) + hfg(ts) + 2.1 * Math.max(0, tC - ts); };

  // ---------- gases ----------
  const MW = { H2: 2.016, N2: 28.01, CH4: 16.04, H2O: 18.02, CO: 28.01, CO2: 44.01, NH3: 17.03, Ar: 39.95, O2: 32.0, C2H4: 28.05, EO: 44.05, AIR: 28.96 };
  const CP = { H2: 29.3, N2: 30.5, CH4: 52, H2O: 37, CO: 31, CO2: 47, NH3: 45, Ar: 20.8, O2: 32, C2H4: 60, EO: 70, AIR: 30.5 }; // kJ/kmol·K, rough average at process temperatures
  const mixMW = y => Object.entries(y).reduce((a, [k, v]) => a + v * MW[k], 0) / Object.values(y).reduce((a, v) => a + v, 0);
  const rho = (pBar, tC, mw) => pBar * 100 * mw / (R * K(tC)); // kg/m³, ideal gas
  // polytropic compressor power, kW: mass kg/s, inlet °C, pressure ratio, k, efficiency
  const compPower = (kgs, t1, pr, mw = 20, k = 1.35, eff = 0.78) => { const cp = k / (k - 1) * R / mw; return kgs * cp * K(t1) * (Math.pow(Math.max(1, pr), (k - 1) / (k * eff)) - 1); };
  const compTout = (t1, pr, k = 1.35, eff = 0.78) => K(t1) * Math.pow(Math.max(1, pr), (k - 1) / (k * eff)) - 273.15;

  // ---------- heat transfer ----------
  // effectiveness-NTU, counter-current. Returns duty kW. Capacity rates in kW/K.
  function hxDuty(Ch, Cc, thIn, tcIn, UA) { const Cmin = Math.min(Ch, Cc), Cmax = Math.max(Ch, Cc); if (Cmin <= 0) return 0; const cr = Cmin / Cmax, ntu = UA / Cmin; const e = cr > 0.999 ? ntu / (1 + ntu) : (1 - Math.exp(-ntu * (1 - cr))) / (1 - cr * Math.exp(-ntu * (1 - cr))); return e * Cmin * (thIn - tcIn); }
  const lmtd = (dt1, dt2) => (Math.abs(dt1 - dt2) < 0.01 ? dt1 : (dt1 - dt2) / Math.log(Math.max(1e-6, dt1) / Math.max(1e-6, dt2)));

  // ---------- reaction equilibria ----------
  // water-gas shift CO + H2O = CO2 + H2 (Moe): Kp = exp(4577.8/T − 4.33)
  const kShift = tC => Math.exp(4577.8 / K(tC) - 4.33);
  // steam methane reforming CH4 + H2O = CO + 3H2: Kp (bar²) = exp(−26830/T + 30.114)
  const kSMR = tC => Math.exp(-26830 / K(tC) + 30.114);
  function bisect(f, a, b, n = 60) { let fa = f(a); for (let i = 0; i < n; i++) { const m = (a + b) / 2, fm = f(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; }
  // equilibrium shift: feed kmol of CO, H2O, CO2, H2 (+ inerts), returns extent and outlet
  function shiftEq(n, tC) { const Kp = kShift(tC), co = n.CO || 0, w = n.H2O || 0; if (co <= 0 || w <= 0) return { x: 0, n: Object.assign({}, n) }; const f = x => (n.CO2 + x) * (n.H2 + x) - Kp * (co - x) * (w - x); const x = bisect(f, 0, Math.min(co, w) * 0.999999); const o = Object.assign({}, n); o.CO -= x; o.H2O -= x; o.CO2 += x; o.H2 += x; return { x, n: o }; }
  // reformer outlet at equilibrium (both reactions), pressure bar a. n: feed kmol/h with CH4, H2O and any CO, CO2, H2, N2, Ar
  function reformEq(n, tC, pBar) {
    const K1 = kSMR(tC), K2 = kShift(tC), c = n.CH4 || 0; if (c <= 0) return Object.assign({}, n);
    const out = (x, y) => ({ CH4: c - x, H2O: n.H2O - x - y, CO: (n.CO || 0) + x - y, CO2: (n.CO2 || 0) + y, H2: (n.H2 || 0) + 3 * x + y, N2: n.N2 || 0, Ar: n.Ar || 0 });
    const ySolve = x => { const b = out(x, 0); const hi = Math.min(b.CO, b.H2O) * 0.999999, lo = -Math.min(b.CO2, b.H2) * 0.999999; if (hi <= lo) return 0; /* below zero: hot gas shifts back, CO2 + H2 to CO */ return bisect(y => { const o = out(x, y); return o.CO2 * o.H2 - K2 * o.CO * o.H2O; }, lo, hi); };
    const f = x => { const y = ySolve(x), o = out(x, y), tot = Object.values(o).reduce((a, v) => a + v, 0); return o.CO * Math.pow(o.H2, 3) * pBar * pBar / (tot * tot) - K1 * o.CH4 * o.H2O; };
    if (f(0) >= 0) return out(0, ySolve(0)); // already past equilibrium: only the shift moves
    const x = bisect(f, 0, Math.min(c, n.H2O) * 0.999999, 50); return out(x, ySolve(x));
  }
  // ammonia synthesis N2 + 3H2 = 2NH3 (Gillespie-Beattie Ka), ideal gas. Returns equilibrium NH3 mole fraction
  const kNH3 = tC => { const T = K(tC); return Math.pow(10, 2001.6 / T - 2.691122 * Math.log10(T) - 5.519265e-5 * T + 1.848863e-7 * T * T + 2.6899); };
  function nh3Eq(tC, pBar, hn = 3, inert = 0) {
    const Ka = kNH3(tC); // per 1 kmol feed of (N2 + H2 + inert), NH3 free
    const n2 = (1 - inert) / (1 + hn), h2 = (1 - inert) * hn / (1 + hn);
    const f = x => { const tot = 1 - 2 * x, nh3 = 2 * x / tot, yn = (n2 - x) / tot, yh = (h2 - 3 * x) / tot; return nh3 / (Math.sqrt(yn) * Math.pow(yh, 1.5) * pBar) - Ka; };
    const x = bisect(f, 0, Math.min(n2, h2 / 3) * 0.9999); return 2 * x / (1 - 2 * x);
  }
  // methanation adiabatic rise rule (per mol% in the feed): 74 °C per % CO, 60 °C per % CO2
  const methRise = (coPct, co2Pct) => 74 * coPct + 60 * co2Pct;

  // ---------- rotating equipment ----------
  // centrifugal pump: head (m) at flow q and speed fraction s from a quadratic curve through shut-off head h0 and best point (qb, hb)
  const pumpHead = (q, s, h0, qmax) => Math.max(0, h0 * s * s * (1 - Math.pow(q / Math.max(1e-6, qmax * s), 2)));
  // operating point of a pump against a system curve h = hs + k q²: returns flow
  const pumpQ = (s, h0, qmax, hs, k) => { const a = h0 * s * s / Math.pow(qmax * s, 2) + k, b = h0 * s * s - hs; return b <= 0 ? 0 : Math.sqrt(b / a); };

  return { R, clamp, K, tsat, psat, hfg, hl, hv, MW, CP, mixMW, rho, compPower, compTout, hxDuty, lmtd, kShift, kSMR, shiftEq, reformEq, kNH3, nh3Eq, methRise, pumpHead, pumpQ, bisect };
})();
