/* Operator Arena · Saltmarsh Hydrogen Hub: a 200 MW green hydrogen plant fed by wind, solar, a battery and the grid.
   The electrochemistry is solved every step: PEM cell voltage from Nernst + Butler-Volmer activation + membrane ohmic
   (Springer conductivity) + mass-transport losses, Faraday efficiency and hydrogen crossover from Fick permeation,
   the alkaline cells from Ulleberg's empirical model with KOH concentration and shunt-current losses, stack heat from
   the thermoneutral voltage, deoxo temperature rise from the oxygen it burns, reciprocating compressor stages with
   Phys.compPower/compTout, real-gas storage (Z = 1 + bP) and tube-trailer filling with heat of compression. */
(() => {
  const { clamp, lag } = PL;
  const X = window.Phys;
  const FD = 96485, RG = 8.314, HHV = 39.38, LHV = 33.33; // C/mol, J/mol K, kWh/kg (1.481 V x 26.59 kAh/kg), kWh/kg
  const mk = u => ({
    T: (id, o) => PL.tag(id, Object.assign({ unit: u }, o)),
    V: (id, o) => PL.valve(id, Object.assign({ unit: u }, o)),
    P: (id, o) => PL.pump(id, Object.assign({ unit: u }, o)),
    C: (id, o) => PL.ctl(id, Object.assign({ unit: u }, o)),
    F: (id, o) => PL.field(id, Object.assign({ unit: u }, o)),
  });
  const g = id => PL.get(id), st = (id, v) => PL.set(id, v);
  const pos = (S, id) => S.vlv[id].pos / 100, vf = id => PL.vf(id);
  const nrun = (S, ...ids) => ids.filter(i => S.pmp[i] && S.pmp[i].run).length;
  const reg = (S, u) => u.m.forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));
  const rnd = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2; // ~N(0,1)
  const ou = (x, tau, sig, dt) => x - x / tau * dt + sig * Math.sqrt(2 * dt / tau) * rnd();
  const ramp = (cur, tgt, rate, dt) => cur + clamp(tgt - cur, -rate * dt, rate * dt);
  const ctlMan = (S, id, op) => { const c = S.ctl[id]; c.mode = 'MAN'; c.op = op; };
  const gasFlow = (kv, f, p1, p2) => (p1 > p2 ? kv * f * Math.sqrt((p1 - p2) * (p1 + 1.013)) : 0); // kg/h, barg

  // ---------- electrochemistry ----------
  // PEM cell voltage (V): i A/cm², T K, cathode bar a, degradation mV
  function vPEM(i, TK, Pc, deg) {
    const erev = 1.229 - 0.00085 * (TK - 298.15) + RG * TK / (2 * FD) * Math.log(Math.max(1, Pc) * Math.sqrt(2.0));
    if (i <= 1e-5) return erev;
    const i0 = 1e-3 * Math.exp(-52000 / RG * (1 / TK - 1 / 333.15));
    const act = RG * TK / (0.7 * FD) * Math.asinh(i / (2 * i0));
    const sig = (0.005139 * 22 - 0.00326) * Math.exp(1268 * (1 / 303 - 1 / TK)); // Springer, lambda 22 (liquid-fed)
    const ohm = i * (0.0127 / sig + 0.06); // 127 um membrane + contact/PTL resistance
    const conc = 0.06 * Math.log(1 / Math.max(0.05, 1 - i / 3.3));
    return erev + act + ohm + conc + deg / 1000 * (0.4 + 0.3 * i);
  }
  // alkaline cell voltage (Ulleberg 2003): i A/cm², T °C, P bar a, KOH mass fraction, degradation mV, fouling factor
  function vAWE(i, T, P, w, deg) {
    const TK = T + 273.15, aw = 0.6;
    const urev = 1.229 - 0.00085 * (TK - 298.15) + RG * TK / (2 * FD) * Math.log(Math.pow(Math.max(1, P), 1.5) / aw);
    const iA = i * 1e4, kohF = 1 + 0.6 * Math.pow((w - 0.30) / 0.10, 2);
    if (iA <= 0.1) return urev;
    const r = (8.05e-5 - 2.5e-7 * T) * 0.85 * kohF, t = -0.1002 + 8.424 / T + 247.3 / (T * T);
    return urev + r * iA + 0.185 * Math.log10(Math.max(1e-6, t * iA + 1)) + deg / 1000 * (0.4 + 1.2 * i);
  }
  // alkaline Faraday efficiency (Ulleberg): shunt currents dominate at low current density
  const etaAWE = (i, T) => { const im = i * 1000, f1 = 50 + 2.5 * T, f2 = 1 - 0.00025 * T; return im > 0.5 ? im * im / (f1 + im * im) * f2 : 0; };

  // ================= 1. RENEWABLE POWER AND GRID =================
  // sun on the panels, W/m2: the height comes from the clock (u.hour0 is the hour the shift starts)
  const sunAt = (u, t) => { const hr = (((u.hour0 + t / 3600) % 24) + 24) % 24, el = hr > 6 && hr < 18 ? Math.sin(Math.PI * (hr - 6) / 12) : 0; return 1000 * Math.pow(el, 1.2) * (1 - 0.8 * u.cloud); };
  const PWR = {
    id: 'pwr', main: [30, 60, 370, 440], tab: 'Power', name: 'Renewables and grid', short: 'PWR', hue: '#e0a526', pad: [250, -65, 140, 90],
    blurb: 'A 216 MW wind farm and a 150 MWp solar farm feed the 132 kV site substation, backed by a 50 MW / 100 MWh battery and a grid connection that may import 30 MW. The battery holds grid import on its setpoint second by second; the electrolyser load master slowly moves the electrolysers so the battery drifts back to zero. You keep the import inside the contract, the power factor above 0.95 and the rectifier transformers cool.',
    kpis: ['JI-103', 'JI-108', 'JI-106', 'XI-105', 'SI-107', 'XI-110'],
    pens: ['JI-101', 'JI-102', 'JI-104', 'JI-106', 'JI-108', 'XI-105'],
    init(S, o) {
      const { T, V, P, C, F } = mk('pwr');
      const w = o.wind ?? 9.5;
      S.u.pwr = { hour0: o.hour ?? 11, windTgt: w, wind: w, gust: 0, wRamp: null, cloudTgt: o.cloud ?? 0.1, cloud: o.cloud ?? 0.1, cloudOsc: o.cloudOsc ?? 0, nT: 36, frArm: o.frArm ?? false, frOff: 0, fev: -1, fdip: 0, fnz: 0, statcom: true, caps: o.caps ?? 4, capT: 0, fan: true, bess: true, brk: true, brkT: 0, lim: 1, xtrip: false, imT: 0, pfT: 0, bop: 0.3, curt: 0, ren: 0 };
      T('XI-101', { desc: 'Wind speed at hub height', eu: 'm/s', hi: 35, v: w, alm: { h: 23 } });
      T('JI-101', { desc: 'Wind farm output', eu: 'MW', hi: 250, v: 90 });
      const sun0 = sunAt(S.u.pwr, -S.lead);
      T('XI-102', { desc: 'Solar irradiance (plane of array)', eu: 'W/m²', hi: 1200, dec: 0, v: sun0 });
      T('JI-102', { desc: 'Solar farm output', eu: 'MW', hi: 160, v: 0.126 * sun0 });
      T('JI-103', { desc: 'Renewable power available', eu: 'MW', hi: 400, v: 200 });
      T('JI-104', { desc: 'Battery power (+ discharge, − charge)', eu: 'MW', lo: -60, hi: 60, v: 0 });
      T('XI-105', { desc: 'Battery state of charge', eu: '%', dec: 1, v: o.soc ?? 55, alm: { l: 12, ll: 6, h: 94 } });
      T('JI-106', { desc: 'Grid import (+) / export (−)', eu: 'MW', lo: -60, hi: 80, v: 0, alm: { h: 30, hh: 42 } });
      T('SI-107', { desc: 'Grid frequency', eu: 'Hz', lo: 49, hi: 51, dec: 3, v: 50, alm: { l: 49.8, ll: 49.6, h: 50.2 } });
      T('JI-108', { desc: 'Total site load', eu: 'MW', hi: 260, v: 200 });
      T('JI-109', { desc: 'Renewable power curtailed', eu: 'MW', hi: 300, v: 0 });
      T('XI-110', { desc: 'Power factor at the 132 kV connection', eu: '', lo: 0.6, hi: 1, dec: 3, v: 0.99, alm: { l: 0.95, ll: 0.92 } });
      T('TI-111', { desc: 'Rectifier transformer winding temperature', eu: '°C', hi: 160, dec: 0, v: 88, alm: { h: 110, hh: 122 } });
      T('XI-112', { desc: 'Renewable share of site power', eu: '%', dec: 0, v: 100 });
      T('QI-113', { desc: 'STATCOM reactive output', eu: 'Mvar', hi: 80, v: 30 });
      T('QI-114', { desc: 'Net reactive import at the connection', eu: 'Mvar', lo: -60, hi: 100, v: 0 });
      V('BV-104', { desc: 'Battery inverter power demand', pos: 50, stroke: 1 });
      V('QV-113', { desc: 'STATCOM reactive demand', pos: 50, stroke: 2 });
      C('JIC-104', { desc: 'Battery holds grid import', pv: 'JI-106', out: 'BV-104', sp: o.impSp ?? 0, lo: -60, hi: 80, kp: 0.7, ti: 3, dir: -1, op: 50 });
      C('JIC-101', { desc: 'Electrolyser load master (keeps the battery near zero)', pv: 'JI-104', sp: 0, lo: -60, hi: 60, kp: 0.18, ti: 25, dir: 1, op: o.load ?? 90, mode: o.loadMode ?? 'CAS', from: 'XI-105', cas: () => clamp((g('XI-105') - 50) * 0.35, -8, 8) });
      C('QIC-114', { desc: 'Reactive power (STATCOM)', pv: 'QI-114', out: 'QV-113', sp: 0, lo: -60, hi: 100, kp: 0.6, ti: 5, dir: -1, op: 50 });
      F('pwr-fan', { at: 'TR-111', label: 'Repair the transformer cooling fans', dur: 360, act: S => { const u = S.u.pwr; if (!u.fan) { u.fan = true; PL.clearAlm('TR-111.FAN'); return 'Found the cooler fan group contactor burnt out. Fitted a spare and all eight fans are running. Winding temperature will come down over the next quarter of an hour.'; } return 'Transformer cooler fans all running, oil level and Buchholz relay normal.'; } });
      F('pwr-statcom', { at: 'SVC-113', label: 'Inspect and reset the STATCOM', dur: 300, act: S => { const u = S.u.pwr; if (!u.statcom) { u.statcom = true; PL.clearAlm('SVC.TRIP'); return 'STATCOM tripped on a valve-cooling flow alarm: a filter was blocked. Cleaned it, flow restored, converter reset and back in voltage control.'; } return 'STATCOM healthy, cooling flow normal.'; } });
      F('pwr-bess', { at: 'BESS', label: 'Reset the battery inverter', dur: 240, act: S => { const u = S.u.pwr; if (!u.bess) { u.bess = true; PL.clearAlm('BESS.TRIP'); return 'Battery inverter block 3 had an IGBT over-temperature trip after a cooling fan stopped. Fan replaced, inverters reset: the battery is available again.'; } return 'Battery containers fine: cell temperatures balanced, HVAC running.'; } });
      F('pwr-wtg', { at: 'SUB-1', label: 'Ask the wind farm control centre for a status', dur: 60, act: S => { const u = S.u.pwr; return `Wind control: ${u.nT} of 36 turbines available, hub wind ${g('XI-101').toFixed(1)} m/s. ${u.wRamp ? 'Our forecast shows the wind still changing over the next minutes.' : 'No change forecast for the next hour.'}`; } });
      reg(S, PWR);
    },
    step(S, dt) {
      const u = S.u.pwr;
      // ---- wind: slow front + gusts, turbine power curve (cut-in 3, rated 12.5, storm cut-out 25 m/s)
      if (u.wRamp) { u.windTgt = ramp(u.windTgt, u.wRamp.to, u.wRamp.rate, dt); if (u.windTgt === u.wRamp.to) u.wRamp = null; }
      u.wind = lag(u.wind, u.windTgt, u.wRamp ? 30 : 240, dt);
      u.gust = ou(u.gust, 25, 0.03 * Math.max(4, u.wind), dt);
      const v = Math.max(0, u.wind + u.gust);
      st('XI-101', v);
      const pc = v < 3 ? 0 : v < 12.5 ? (v ** 3 - 27) / (12.5 ** 3 - 27) : 1, share = 1 - clamp((v - 24) / 3, 0, 1);
      st('JI-101', lag(g('JI-101'), 216 * u.nT / 36 * pc * share, 6, dt));
      // ---- sun: elevation from the clock, clouds pass in tens of seconds
      if (u.cloudOsc) u.cloudTgt = 0.15 + 0.7 * (Math.sin(S.t / u.cloudOsc * Math.PI * 2) > 0.2 ? 1 : 0);
      u.cloud = lag(u.cloud, u.cloudTgt, 35, dt);
      st('XI-102', lag(g('XI-102'), sunAt(u, S.settling ? S.t - S.lead : S.t), 3, dt));
      st('JI-102', lag(g('JI-102'), 150 * g('XI-102') / 1000 * 0.84, 3, dt));
      const ren = g('JI-101') + g('JI-102'); st('JI-103', ren);
      // ---- battery inverter: +/- 50 MW, tapers near empty and full
      const soc = g('XI-105');
      PL.needs('JIC-104', u.bess, 'the battery inverter is tripped. JIC-101 works to its setpoint with the electrolysers now', 50);
      let pb = u.bess ? (pos(S, 'BV-104') - 0.5) * 100 : 0;
      if (pb > 0) pb *= clamp((soc - 3) / 5, 0, 1); else pb *= clamp((97 - soc) / 5, 0, 1);
      pb = clamp(pb, -50, 50);
      st('JI-104', lag(g('JI-104'), pb, 0.5, dt)); pb = g('JI-104');
      st('XI-105', clamp(soc - (pb > 0 ? pb / 0.95 : pb * 0.95) / 100 * 100 / 3600 * dt, 0, 100));
      { const c1 = S.ctl['JIC-101'], wantImp = !u.bess;
        if (wantImp && c1.pv !== 'JI-106') { c1.pv = 'JI-106'; c1.cas = () => S.ctl['JIC-104'].sp; c1.e1 = null; PL.log('sys', 'Battery unavailable: JIC-101 now holds grid import directly (slower, expect bigger swings).'); }
        if (!wantImp && c1.pv !== 'JI-104') { c1.pv = 'JI-104'; c1.cas = () => clamp((g('XI-105') - 50) * 0.35, -8, 8); c1.e1 = null; PL.log('sys', 'Battery available: JIC-101 back to keeping the battery near zero.'); } }
      // ---- loads: electrolyser DC through 12-pulse rectifiers (96.5 % incl. transformers) plus balance of plant
      const dc = g('JI-203') + g('JI-303'), elec = dc / 0.965;
      const bop = ['pwr', 'pem', 'awe', 'gtu', 'cmp', 'sto', 'utl'].reduce((a, k) => a + (S.u[k] ? S.u[k].bop || 0 : 0), 0);
      const load = elec + bop; st('JI-108', load);
      const fc = g('JI-610');
      // ---- grid takes the slack; export is limited to 30 MW, anything beyond is curtailed at the wind and solar farms
      let grid = load - ren - pb - fc, curt = 0;
      if (!u.brk) { curt = Math.max(0, -grid); grid = 0; }
      else if (grid < -30) { curt = -30 - grid; grid = -30; }
      st('JI-106', grid); st('JI-109', lag(g('JI-109'), curt, 2, dt)); u.ren = ren - curt;
      // contract and protection: sustained import above 50 MW opens the main breaker
      if (u.brk && grid > 50) { u.brkT += dt; if (u.brkT > 8) { u.brk = false; PL.raise('SUB.BRK', 'Main 132 kV breaker opened on overcurrent: grid connection lost', 1, { unit: 'pwr', trip: true }); PL.log('sys', 'Grid import above 50 MW for 8 s: the main breaker opened. Electrolysers trip on loss of supply.'); } } else u.brkT = 0;
      if (grid > 30) { u.imT += dt; if (u.imT > 300 && !S.alarms['GRID.PEN']) PL.raise('GRID.PEN', 'Import above the 30 MW contract for 5 minutes: capacity penalty', 2, { unit: 'pwr' }); } else { u.imT = 0; PL.clearAlm('GRID.PEN'); }
      // ---- grid frequency: noise plus scripted events; armed frequency response lowers import by up to 40 MW (droop to 49.5 Hz)
      u.fnz = ou(u.fnz, 30, 0.012, dt);
      if (u.fev >= 0) { u.fev += dt; const k = u.fev < 4 ? u.fev / 4 : u.fev < 30 ? 1 : Math.exp(-(u.fev - 30) / 110); u.fdip = 0.47 * k; if (u.fev > 900) u.fev = -1; } else u.fdip = 0;
      const f = 50 + u.fnz - u.fdip; st('SI-107', f);
      const fr = u.frArm ? clamp((49.985 - f) / 0.485, 0, 1) * 40 : 0, c4 = S.ctl['JIC-104'];
      if (c4.mode !== 'MAN') c4.sp += -fr - u.frOff; u.frOff = -fr;
      // ---- reactive power: thyristor rectifier power factor falls at part load; 20 Mvar harmonic filters, capacitor banks, STATCOM
      const L = clamp(dc / 200, 0, 1.2), pfr = 0.55 + 0.35 * Math.sqrt(Math.max(L, 0.01));
      const qst = u.statcom ? pos(S, 'QV-113') * 60 : 0; st('QI-113', lag(g('QI-113'), qst, 1, dt));
      const qn = (elec > 1 ? elec * Math.tan(Math.acos(pfr)) : 0) + bop * 0.5 - 20 * (elec > 5 ? 1 : 0) - u.caps * 10 - g('QI-113');
      st('QI-114', qn);
      // capacitor banks follow the STATCOM: when it nears its limit for half a minute, a bank is switched to give it room
      { const c = S.ctl['QIC-114'], up = c.op > 92 && u.caps < 4, dn = c.op < 8 && u.caps > 0; u.capT = c.mode !== 'MAN' && u.statcom && (up || dn) ? u.capT + dt : 0; if (u.capT > 30) { u.capT = 0; u.caps += up ? 1 : -1; PL.log('sys', `Capacitor bank switched ${up ? 'in' : 'out'} automatically, ${u.caps} of 4 connected.`); } }
      st('XI-110', load > 2 ? Math.max(0.6, load / Math.hypot(load, qn)) : 1);
      if (g('XI-110') < 0.95 && load > 20) { u.pfT += dt; if (u.pfT > 600 && !S.alarms['GRID.PF']) PL.raise('GRID.PF', 'Power factor below 0.95 for 10 minutes: grid code breach reported', 2, { unit: 'pwr' }); } else { u.pfT = 0; PL.clearAlm('GRID.PF'); }
      // ---- rectifier transformers: copper losses ~ load², oil/winding time constant, fan cooling
      const Lt = elec / 207;
      st('TI-111', lag(g('TI-111'), 20 + 75 * Math.pow(0.8 * Lt * Lt + 0.2, 0.8) * (u.fan ? 1 : 1.6), 420, dt));
      const tw = g('TI-111');
      if (tw >= 125) { u.lim = Math.max(0.3, u.lim - 0.004 * dt); if (!S.alarms['TR-111.RUN']) PL.raise('TR-111.RUN', 'Transformer overtemperature: rectifier current run-back active', 1, { unit: 'pwr' }); } else if (tw < 115) { u.lim = Math.min(1, u.lim + 0.002 * dt); if (u.lim >= 1) PL.clearAlm('TR-111.RUN'); }
      if (tw >= 135 && !u.xtrip) { u.xtrip = true; PL.raise('TR-111.TRIP', 'Rectifier transformer winding temperature trip', 1, { unit: 'pwr', trip: true }); }
      if (u.xtrip && tw < 100) u.xtrip = false;
      st('XI-112', load > 1 ? 100 * clamp((load - Math.max(0, grid)) / load, 0, 1) : 100);
      u.bop = 0.25 + (u.fan ? 0.08 : 0) + (u.statcom ? 0.15 : 0);
      PL.bal('pwr', 'in', 'Wind farm used', 0, u.ren * 1000 * (ren > 0 ? g('JI-101') / ren : 0)); PL.bal('pwr', 'in', 'Solar farm used', 0, u.ren * 1000 * (ren > 0 ? g('JI-102') / ren : 0));
      PL.bal('pwr', 'in', 'Grid import JI-106', 0, Math.max(0, grid) * 1000); PL.bal('pwr', 'in', 'Battery discharge', 0, Math.max(0, pb) * 1000); PL.bal('pwr', 'in', 'Fuel cell JI-610', 0, fc * 1000);
      PL.bal('pwr', 'out', 'Electrolyser DC (PEM + alkaline)', 0, dc * 1000); PL.bal('pwr', 'out', 'Rectifier and transformer losses', 0, (elec - dc) * 1000); PL.bal('pwr', 'out', 'Balance of plant', 0, bop * 1000);
      PL.bal('pwr', 'out', 'Grid export', 0, Math.max(0, -grid) * 1000); PL.bal('pwr', 'out', 'Battery charge', 0, Math.max(0, -pb) * 1000); PL.balAcc('pwr', 0, 0);
    },
    eqActions: {
      'SUB-1': [
        { label: 'Frequency response: arm / disarm', fn: S => { const u = S.u.pwr; u.frArm = !u.frArm; return u.frArm ? 'Frequency response ARMED: below 49.985 Hz the plant cuts grid import along a droop, 40 MW at 49.5 Hz.' : 'Frequency response disarmed. The grid operator expects it armed under the balancing contract.'; } },
        { label: 'Reclose the main breaker', fn: S => { const u = S.u.pwr; if (u.brk) return 'The breaker is closed.'; if (g('JI-108') - g('JI-103') - g('JI-610') > 25) return 'Permissive: site load must be within 25 MW of renewable supply before reclosing (put the electrolysers to minimum).'; u.brk = true; PL.clearAlm('SUB.BRK'); PL.ack('SUB.BRK'); return 'Main breaker closed: grid connection back. Reset the electrolyser trips and ramp up.'; } },
      ],
      'SVC-113': [
        { label: 'Switch in a capacitor bank (+10 Mvar)', fn: S => { const u = S.u.pwr; if (u.caps >= 4) return 'All four capacitor banks are already in.'; u.caps++; return `Capacitor bank ${u.caps} closed: ${u.caps * 10} Mvar of fixed compensation.`; } },
        { label: 'Switch out a capacitor bank (−10 Mvar)', fn: S => { const u = S.u.pwr; if (u.caps <= 0) return 'No capacitor banks are in.'; u.caps--; return `Capacitor bank opened: ${u.caps * 10} Mvar of fixed compensation left.`; } },
      ],
    },
    faults: [
      { id: 'pwr-calm', label: 'Wind dies away (weather front passes)', apply: S => { S.u.pwr.wRamp = { to: 4, rate: 0.02 }; PL.log('radio', 'Wind control: a ridge of high pressure is arriving. Expect the wind to fall to about 4 m/s over the next ten minutes.', 'Wind control'); } },
      { id: 'pwr-cloud', label: 'Broken cloud over the solar farm', apply: S => { S.u.pwr.cloudOsc = 240; PL.log('radio', 'Met office: a band of broken cumulus is crossing the coast. Expect rapid swings in solar output.', 'Met office'); } },
      { id: 'pwr-freq', label: 'Grid frequency event (large generator trips)', apply: S => { S.u.pwr.fev = 0; PL.log('radio', 'Grid control: a 1.3 GW unit has tripped. Frequency is falling. All balancing providers respond now.', 'Grid control'); } },
      { id: 'pwr-statcom', label: 'STATCOM trips', apply: S => { S.u.pwr.statcom = false; PL.raise('SVC.TRIP', 'STATCOM SVC-113 tripped: valve cooling flow low', 2, { unit: 'pwr' }); } },
      { id: 'pwr-fan', label: 'Rectifier transformer cooling fans fail', apply: S => { S.u.pwr.fan = false; PL.raise('TR-111.FAN', 'Rectifier transformer cooler fans stopped', 2, { unit: 'pwr' }); } },
      { id: 'pwr-bess', label: 'Battery inverter trips', apply: S => { S.u.pwr.bess = false; PL.raise('BESS.TRIP', 'Battery inverter trip: BESS unavailable', 1, { unit: 'pwr' }); } },
    ],
    g: [
      ['t', 20, 24, 'Wind farm · 36 × 6 MW', 13],
      ['L', '50,150 50,78', 's'], ['L', '50,78 28,58', 's'], ['L', '50,78 78,70', 's'], ['L', '50,78 46,104', 's'],
      ['L', '110,150 110,84', 's'], ['L', '110,84 90,62', 's'], ['L', '110,84 136,78', 's'], ['L', '110,84 104,108', 's'],
      ['L', '40,150 400,150', 'p', 'JI-101'], ['v', 170, 50, 'XI-101'], ['v', 170, 96, 'JI-101'],
      ['t', 20, 190, 'Solar farm · 150 MWp, single-axis trackers', 13],
      ['L', '24,240 64,222', 's'], ['L', '74,240 114,222', 's'], ['L', '124,240 164,222', 's'], ['L', '30,250 170,250', 's'],
      ['L', '100,250 100,262 400,262', 'p', 'JI-102'], ['v', 190, 200, 'XI-102'], ['v', 190, 272, 'JI-102'],
      ['t', 20, 330, 'Grid 132 kV', 13], ['eqb', 230, 330, 'SUB-1', 'SUB-1 main breaker', 150], ['L', '20,370 400,370', 'p', 'JI-106'], ['v', 20, 382, 'JI-106'], ['v', 150, 382, 'SI-107'], ['ar', 30, 370, 'r'],
      ['t', 20, 448, 'Battery 50 MW / 100 MWh', 13], ['L', '200,488 400,488', 'p', 'JI-104'], ['v', 20, 460, 'XI-105'], ['v', 20, 506, 'JI-104'], ['c', 220, 494, 'JIC-104'],
      ['L', '400,40 400,540', 'p', 'JI-108'], ['t', 410, 32, '132/33 kV site bus', 12], ['v', 410, 432, 'JI-103'], ['v', 410, 478, 'JI-109'],
      ['c', 430, 44, 'JIC-101'], ['v', 430, 106, 'JI-108'],
      ['L', '400,170 600,170', 'p', 'JI-203'], ['hx', 620, 170, 'TR-111'], ['L', '637,170 790,170', 'p', 'JI-203'], ['go', 860, 170, 'pem', 'PEM stacks'],
      ['L', '600,170 600,230 790,230', 'p', 'JI-303'], ['go', 860, 230, 'awe', 'Alkaline'], ['v', 680, 106, 'TI-111'], ['t', 650, 206, 'Rectifier transformers + 12-pulse rectifiers', 11],
      ['L', '400,300 790,300', 'p', 'JI-108'], ['t', 440, 290, 'Balance of plant: compressors, cooling, water, O₂', 11], ['ar', 792, 300, 'r'],
      ['L', '400,400 560,400 560,440', 'p', 'QI-113'], ['hx', 560, 457, 'SVC-113'], ['t', 590, 392, 'STATCOM, 20 Mvar filters, 4 × 10 Mvar capacitor banks', 11],
      ['v', 590, 470, 'QI-113'], ['v', 720, 470, 'QI-114'], ['c', 716, 400, 'QIC-114'], ['v', 860, 400, 'XI-110'], ['v', 860, 470, 'XI-112'],
    ],
    m: [
      { id: 'SUB-1', t: 'bld', x: 212, z: -44, w: 26, d: 14, h: 10, col: 0xd9dcd6, label: '132 kV gas-insulated substation SUB-1', tags: ['JI-106', 'SI-107', 'JI-108'], sel: { k: 'ctl', id: 'JIC-101' } },
      { id: 'TR-111', t: 'bld', x: 218, z: -92, w: 34, d: 14, h: 9, col: 0x6f8a78, label: 'Rectifier transformers and rectifier hall TR-111', tags: ['TI-111', 'JI-108'] },
      { id: 'BESS', t: 'bld', x: 288, z: -92, w: 44, d: 14, h: 4, col: 0xeeeeea, label: 'Battery energy storage BESS (50 MW / 100 MWh)', tags: ['XI-105', 'JI-104'], sel: { k: 'ctl', id: 'JIC-104' } },
      { id: 'SVC-113', t: 'bld', x: 292, z: -42, w: 22, d: 12, h: 7, col: 0xc9cfd6, label: 'STATCOM and capacitor banks SVC-113', tags: ['XI-110', 'QI-113', 'QI-114'], sel: { k: 'ctl', id: 'QIC-114' } },
    ],
  };

  // ================= 2. PEM ELECTROLYSER =================
  const PEM_CELLS = 400, PEM_ACELL = 3200, PEM_IMAX = 2.3; // cells per stack, cm² per cell, A/cm² at 100 % current command
  const PEM = {
    id: 'pem', tab: 'PEM stacks', name: 'PEM electrolyser (120 MW)', short: 'PEM', hue: '#3f86d6', pad: [-40, -70, 170, 90],
    blurb: 'Twenty-four 5 MW proton-exchange-membrane stacks split ultra-pure water at 2 A/cm² and 60 °C, delivering hydrogen at 30 barg straight off the cathode. Every millivolt of cell voltage is energy: the voltage rises with current, falls with temperature and creeps up as the stacks age. The thin membrane lets a little hydrogen leak into the oxygen; at low load that leak becomes a flammable mixture, so you never run them too slowly.',
    kpis: ['FI-204', 'JI-203', 'EI-202', 'AI-206', 'TI-205', 'XI-214'],
    pens: ['II-201', 'EI-202', 'AI-206', 'TI-205', 'PI-209', 'XI-214'],
    init(S, o) {
      const { T, V, P, C, F } = mk('pem');
      S.u.pem = { nS: o.pemStacks ?? 24, iso: false, deg: o.pemDeg ?? 45, pin: 0, pinRate: 0, polish: o.polish ?? 1, kappa: 0.07, i: 1.8, trip: '', flowT: 0, h2: 2100, out: 2100, o2: 16700, h2w: 120, bop: 0.6, Q: 24000, qc: 24000, o2ppm: 25, lvlPrev: null, qcool: 24000 };
      T('II-201', { desc: 'Stack current density', eu: 'A/cm²', hi: 2.5, dec: 3, v: 1.8 });
      T('EI-202', { desc: 'Average cell voltage', eu: 'V', lo: 1.2, hi: 2.4, dec: 3, v: 1.9, alm: { h: 2.15 } });
      T('JI-203', { desc: 'PEM DC power', eu: 'MW', hi: 145, v: 108 });
      T('FI-204', { desc: 'PEM hydrogen production', eu: 'kg/h', hi: 3000, dec: 0, v: 2100 });
      T('TI-205', { desc: 'Stack outlet temperature', eu: '°C', hi: 100, v: 60, alm: { h: 68, hh: 75 } });
      T('AI-206', { desc: 'Hydrogen in oxygen (anode separator)', eu: '%', hi: 4, dec: 2, v: 0.15, alm: { h: 1.0, hh: 1.6 } });
      T('XI-207', { desc: 'Stack degradation (voltage rise since new)', eu: 'mV', hi: 300, dec: 0, v: o.pemDeg ?? 45, alm: { h: 150 } });
      T('FI-208', { desc: 'Anode water circulation', eu: 'm³/h', hi: 4000, dec: 0, v: 3000, alm: { l: 2200 } });
      T('PI-209', { desc: 'Cathode hydrogen pressure', eu: 'barg', hi: 40, v: 30, alm: { h: 32, hh: 33.5, l: 26 } });
      T('LI-210', { desc: 'Oxygen separator water level', eu: '%', v: 55, alm: { h: 80, l: 30, ll: 20 } });
      T('FI-211', { desc: 'Demineralised water make-up', eu: 'kg/h', hi: 40000, dec: 0, v: 19500 });
      T('AI-212', { desc: 'Anode water conductivity', eu: 'µS/cm', hi: 5, dec: 2, v: 0.07, alm: { h: 1.0, hh: 2.0 } });
      T('XI-213', { desc: 'Cell voltage monitor: largest deviation', eu: 'mV', hi: 200, dec: 0, v: 18, alm: { h: 45 } });
      T('XI-214', { desc: 'PEM stack specific energy', eu: 'kWh/kg', lo: 40, hi: 80, dec: 1, v: 51 });
      T('XI-215', { desc: 'PEM Faraday efficiency', eu: '%', lo: 80, hi: 100, dec: 2, v: 99.8 });
      T('NI-216', { desc: 'Stacks in service', eu: '', hi: 24, dec: 0, v: o.pemStacks ?? 24 });
      T('TI-217', { desc: 'Stack inlet water temperature', eu: '°C', hi: 100, v: 52 });
      V('IV-201', { desc: 'PEM rectifier current command', pos: 80, stroke: 10 });
      V('TV-205', { desc: 'Cooling water to PEM water cooler E-205', pos: 45, char: 'eq', R: 30 });
      V('PV-209', { desc: 'Cathode hydrogen back-pressure valve', pos: 45 });
      V('LV-210', { desc: 'Demin make-up to oxygen separator', pos: 60 });
      P('P-208A', { desc: 'Anode water circulation pump A', rated: 160, run: true, partner: 'P-208B' });
      P('P-208B', { desc: 'Anode water circulation pump B', rated: 160, partner: 'P-208A', auto: true });
      C('JIC-201', { desc: 'PEM DC power (rectifier current)', pv: 'JI-203', out: 'IV-201', sp: 108, hi: 145, kp: 0.6, ti: 3, op: 80, mode: o.pemMode ?? 'CAS', from: 'JIC-101', cas: () => S.u.split ? S.u.split.pem : g('JI-203') });
      C('TIC-205', { desc: 'Stack outlet temperature (cooling water)', pv: 'TI-205', out: 'TV-205', sp: o.pemT ?? 60, hi: 100, kp: 3, ti: 150, dir: -1, op: 45 });
      C('PIC-209', { desc: 'Cathode hydrogen pressure', pv: 'PI-209', out: 'PV-209', sp: 30, hi: 40, kp: 2, ti: 15, dir: -1, op: 45 });
      C('LIC-210', { drv: ['P-702A', 'P-702B'], desc: 'Oxygen separator level (make-up)', pv: 'LI-210', out: 'LV-210', sp: 55, kp: 16, ti: 1200, op: 60 });
      F('pem-cvm', { at: 'S-PEM', label: 'Read the cell voltage monitors on every stack', dur: 150, act: S => { const u = S.u.pem; return u.pin > 0.05 && !u.iso ? `CVM printout: stack S-207 has a group of cells reading ${Math.round(40 + 4 * u.pin)} mV low and its end plate is warmer than its neighbours. That is a membrane pinhole: hydrogen burning through to the anode. Isolate S-207.` : `CVM printout: all ${u.nS} stacks within ±${g('XI-213').toFixed(0)} mV, no hot cells.`; } });
      F('pem-polish', { at: 'D-210', label: 'Change the anode-loop polisher resin', dur: 420, act: S => { const u = S.u.pem; const was = u.polish < 0.8; u.polish = 1; return was ? 'Polisher resin was exhausted: brown and swollen. New mixed-bed resin loaded. Loop conductivity will fall over the next few minutes.' : 'Changed the polisher resin. The old bed still had some capacity.'; } });
      F('pem-p208', { at: 'P-208', label: 'Check circulation pumps P-208A/B', dur: 90, act: S => S.pmp['P-208A'].fault ? (S.pmp['P-208A'].fault = false, 'P-208A tripped on motor winding temperature. Cleaned the clogged cooling fins and meggered the motor: OK to reset and restart.') : 'Both circulation pumps sound normal, seals dry.' });
      reg(S, PEM);
    },
    step(S, dt) {
      const u = S.u.pem, pw = S.u.pwr, c = S.ctl['JIC-201'];
      // ---- load split: alkaline takes the slow base share, PEM follows the fast changes
      { const D = S.ctl['JIC-101'].op / 100 * 200, a = S.u.awe, sp = S.u.split || (S.u.split = { awe: g('JI-303'), pem: g('JI-203') });
        sp.Df = lag(sp.Df ?? D, D, 240, dt); const aOK = a && !a.trip && !a.stby, aMax = 84 * a.nS / 8, tgt = aOK ? clamp(sp.Df * 0.4, 16, aMax) : 0;
        sp.awe = aOK ? ramp(Math.max(sp.awe, 16), tgt, 8 / 60, dt) : 0;
        sp.pem = clamp(D - (aOK ? g('JI-303') : 0), 0, 141 * u.nS / 24); }
      const run = !u.trip && pw.brk && !pw.xtrip;
      const icmd = run ? pos(S, 'IV-201') * PEM_IMAX * pw.lim : 0;
      u.i = lag(u.i, icmd, 0.5, dt);
      const i = u.i, T = g('TI-205'), TK = T + 273.15, Pc = g('PI-209') + 1.013;
      // pinhole grows slowly once present
      if (u.pinRate && !u.iso) u.pin = Math.min(30, u.pin + u.pinRate * dt);
      const V = vPEM(i, TK, Pc, u.deg); st('EI-202', V);
      const area = u.nS * PEM_CELLS * PEM_ACELL; // cm²
      // hydrogen permeation through the membrane (Fick): ~ partial pressure, rises with temperature and membrane thinning
      const perm = 2.5e-10 * Pc * Math.exp(2400 * (1 / 333.15 - 1 / TK)) * (1 + u.deg / 400);
      const nx = perm * (1 + (u.iso ? 0 : u.pin) * 0.45 * 24 / Math.max(1, u.nS));
      const nH2i = i / (2 * FD); // mol/s/cm² from Faraday's law
      const h2i = nH2i * area * 2.016e-3 * 3600; // kg/h ideal (all current)
      const h2 = Math.max(0, nH2i - nx) * area * 2.016e-3 * 3600 * (i > 0.003 ? 1 : 0);
      const o2 = i / (4 * FD) * area * 32e-3 * 3600;
      const xh = h2i - h2; // crossover hydrogen leaving with the oxygen
      u.h2 = h2; u.o2 = o2 + xh;
      st('FI-204', lag(g('FI-204'), h2, 2, dt)); st('II-201', i);
      st('XI-215', i > 0.02 ? 100 * Math.max(0, 1 - nx / nH2i) : 0);
      const dcW = area * i * V; st('JI-203', dcW / 1e6);
      st('XI-214', h2 > 20 ? clamp(dcW / 1000 / h2, 40, 80) : g('XI-214'));
      st('AI-206', lag(g('AI-206'), i > 0.04 ? 100 * nx / (nx + i / (4 * FD)) : 0.3, 15, dt));
      // ---- heat: everything above the thermoneutral voltage (1.481 V) becomes heat in the stack
      const Qg = area * i * (V - 1.481) / 1000; u.Q = Qg; // kW
      const np = nrun(S, 'P-208A', 'P-208B');
      S.pmp['P-208A'].load = S.pmp['P-208B'].load = np ? 0.85 / np * 2 * (np === 2 ? 0.55 : 0.5) : 0;
      st('FI-208', lag(g('FI-208'), np ? 3000 + (np === 2 ? 450 : 0) : 0, 3, dt));
      const Ch = g('FI-208') * 1000 / 3600 * 4.18, cw = S.u.utl ? S.u.utl.cwF : 1, Tcw = S.u.utl ? g('TI-708') : 24;
      const Cc = 2900 * vf('TV-205') * cw;
      const Qc = X.hxDuty(Math.max(Ch, 1), Cc, T, Tcw, 2200);
      u.qcool = Qc;
      const loss = 25 * (T - 18);
      st('TI-205', T + (Qg - Qc - loss) / 180000 * dt);
      st('TI-217', Ch > 50 ? Math.max(Math.min(Tcw, T), g('TI-205') - Qg / Ch) : g('TI-205')); // the cooler cannot go below its own water
      // ---- cathode pressure: hydrogen leaves through the back-pressure valve to purification (header + 1 bar)
      const Ph = (S.u.cmp ? g('PI-501') : 27) + 1.0;
      u.out = gasFlow(477, vf('PV-209'), g('PI-209'), Ph);
      let P = g('PI-209') + (h2 - u.out) / 3600 / 4.4 * dt;
      if (P > 35) { P = 35; PL.raise('PEM.PSV', 'PEM cathode relief valve lifting to the vent stack', 1, { live: true, unit: 'pem', crit: true }); }
      st('PI-209', Math.max(0, P));
      // water vapour carried with the gases (saturated at stack temperature)
      const yH = Math.min(0.5, X.psat(T) / Pc); u.h2w = u.out * yH / (1 - yH) * 18.015 / 2.016;
      const yO = Math.min(0.5, X.psat(30) / 2.0), o2w = o2 * yO / (1 - yO) * 18.015 / 32;
      // ---- oxygen separator level and make-up
      const dm = S.u.utl ? S.u.utl.dmOK : 1;
      st('FI-211', lag(g('FI-211'), 26000 * pos(S, 'LV-210') * dm, 2, dt));
      const wcons = h2i * 18.015 / 2.016; // water electrolysed
      const wout = wcons + u.h2w + o2w;
      const dL = (g('FI-211') - wout) / 300 / 3600 * dt;
      st('LI-210', clamp(g('LI-210') + dL, 0, 100));
      // ---- water quality: the loop polisher holds conductivity down; contaminated make-up or a spent polisher lets it rise
      const kmk = S.u.utl ? g('AI-706') : 0.06;
      u.kappa = lag(u.kappa, 0.03 + 0.8 * kmk + (1 - u.polish) * 3.2, 400, dt); st('AI-212', u.kappa);
      // ---- degradation (µV/h at steady state, much faster with contaminated water or hot stacks)
      u.deg += dt * ((i / 2) * 0.004 / 3600 * (1 + Math.max(0, T - 62) / 8) + Math.max(0, u.kappa - 1) * 0.25 / 60);
      st('XI-207', u.deg);
      st('XI-213', lag(g('XI-213'), 10 + 4 * i + u.deg * 0.05 + (u.iso ? 0 : Math.min(180, u.pin * 4)), 10, dt));
      st('NI-216', u.nS);
      // ---- trips
      if (np === 0 || g('FI-208') < 1500) u.flowT += dt; else u.flowT = 0;
      if (!u.trip) {
        let why = '';
        if (!pw.brk || pw.xtrip) why = 'loss of rectifier supply';
        else if (i > 0.04 && g('AI-206') >= 2.0) why = 'hydrogen in oxygen high-high (50 % of the lower flammability limit)';
        else if (T >= 80) why = 'stack temperature high-high';
        else if (g('PI-209') >= 34) why = 'cathode pressure high-high';
        else if (i > 0.04 && u.flowT > 20) why = 'anode water circulation lost';
        else if (g('LI-210') <= 15) why = 'oxygen separator level low-low';
        else if (g('AI-212') >= 3) why = 'anode water conductivity high-high';
        if (why) { u.trip = why; ctlMan(S, 'JIC-201', 0); S.vlv['IV-201'].pos = S.vlv['IV-201'].cmd = 0; PL.raise('PEM.TRIP', 'PEM electrolyser tripped: ' + why, 1, { unit: 'pem', trip: true }); PL.log('sys', `PEM trip: ${why}. Rectifiers blocked, current to zero, JIC-201 to MAN.`); }
      }
      u.bop = 0.35 * np + 0.15;
      // ---- balances
      const acc = (dL / dt) * 300 * 3600;
      PL.bal('pem', 'in', 'Demin water FI-211', g('FI-211'), dcW / 1000);
      PL.bal('pem', 'out', 'Hydrogen to purification', h2, h2i * HHV); PL.bal('pem', 'out', 'Oxygen (+ crossover H₂) to O₂ system', o2 + xh, 0);
      PL.bal('pem', 'out', 'Water vapour in H₂ and O₂', u.h2w + o2w, 0); PL.bal('pem', 'out', 'Heat to cooling water', 0, Qc); PL.bal('pem', 'out', 'Heat loss to air', 0, loss);
      PL.balAcc('pem', acc + (h2 - u.out) * 0, Qg - Qc - loss);
    },
    eqActions: {
      'S-PEM': [
        { label: 'Reset PEM trip', fn: S => { const u = S.u.pem, pw = S.u.pwr; if (!u.trip) return 'The PEM block is not tripped.'; if (!pw.brk || pw.xtrip) return 'No rectifier supply: restore the grid breaker and transformer first.'; if (g('TI-205') > 70) return 'Stacks still above 70 °C: let them cool.'; if (g('PI-209') > 32) return 'Cathode pressure still high.'; if (u.flowT > 0) return 'Start an anode water circulation pump first.'; if (g('LI-210') < 25) return 'Raise the oxygen separator level above 25 % first.'; if (g('AI-212') > 2) return 'Anode water conductivity above 2 µS/cm: change the polisher resin first.'; if (S.ctl['JIC-201'].op > 1) return 'Put JIC-201 in MAN at 0 % before the reset.'; u.trip = ''; u.rstT = S.t; PL.clearAlm('PEM.TRIP'); PL.ack('PEM.TRIP'); return 'PEM trip reset. Raise JIC-201 to at least 20 % quickly: hydrogen-in-oxygen is high at very low current. Then put it back in CAS.'; } },
        { label: 'Take 6 stacks to hot standby', fn: S => { const u = S.u.pem; if (u.nS <= 6) return 'Only 6 stacks are left in service: that is the minimum.'; u.nS -= 6; PL.log('op', `PEM: 6 stacks to hot standby, ${u.nS} in service.`); return `${u.nS} stacks now carry the PEM load. Each one runs at a higher current density, which keeps hydrogen-in-oxygen down at low power.`; } },
        { label: 'Bring 6 stacks back on line', fn: S => { const u = S.u.pem, mx = u.iso ? 23 : 24; if (u.nS >= mx) return 'All available stacks are in service.'; u.nS = Math.min(mx, u.nS + 6); PL.log('op', `PEM: stacks returned, ${u.nS} in service.`); return `${u.nS} stacks in service. Current density per stack drops: lower cell voltage, better efficiency at high load.`; } },
        { label: 'Isolate stack S-207', fn: S => { const u = S.u.pem; if (u.iso) return 'S-207 is already isolated.'; u.iso = true; u.nS = Math.min(u.nS, 23); u.pinRate = 0; PL.log('op', 'PEM: stack S-207 isolated (DC isolators open, water and gas valves closed).'); return u.pin > 0.05 ? 'S-207 isolated: its rectifier isolator is open and its gas and water valves closed. Hydrogen-in-oxygen should fall within a minute.' : 'S-207 isolated, although its cell voltages looked normal. 23 stacks in service.'; } },
      ],
    },
    faults: [
      { id: 'pem-pin', label: 'Membrane pinhole in stack S-207', apply: S => { S.u.pem.pin = 1.5; S.u.pem.pinRate = 1 / 60; } },
      { id: 'pem-p208', label: 'Anode water pump A trips, standby fails to start', apply: S => { S.pmp['P-208A'].fault = true; S.pmp['P-208B'].auto = false; PL.tripPump('P-208A', 'motor winding temperature'); } },
      { id: 'pem-polish', label: 'Anode-loop polisher resin exhausted', apply: S => { S.u.pem.polish = 0.25; } },
      { id: 'pem-tv205', label: 'Cooling water valve TV-205 sticks nearly shut', apply: S => { const v = S.vlv['TV-205']; v.pos = v.cmd = 12; v.stuck = true; } },
    ],
    g: [
      ['go', 75, 30, 'pwr', 'From rectifiers'], ['L', '75,44 75,150 160,150', 'p', 'JI-203'], ['v', 20, 64, 'JI-203'], ['c', 20, 160, 'JIC-201'], ['v', 20, 222, 'II-201'],
      ['tank', 160, 90, 250, 250, null, 'S-PEM'], ['t', 176, 296, '24 stacks of 400 cells', 11], ['t', 176, 316, 'Iridium anode, platinum cathode', 11],
      ['v', 175, 52, 'EI-202'], ['v', 167, 160, 'XI-213'], ['v', 167, 204, 'NI-216'], ['v', 303, 52, 'XI-215'], ['v', 411, 160, 'XI-207'], ['v', 411, 204, 'TI-205'], ['v', 175, 248, 'XI-214'],
      ['L', '410,130 520,130 520,96', 'g', 'FI-204'], ['drum', 480, 50, 120, 46, null, 'D-209'], ['t', 485, 40, 'H₂ separator', 11],
      ['L', '600,73 700,73', 'g', 'FI-204'], ['cv', 660, 73, 'PV-209', 'b'], ['c', 672, 4, 'PIC-209'], ['L', '700,73 862,73', 'g', 'FI-204'], ['go', 932, 73, 'gtu', 'To purification'], ['v', 760, 84, 'PI-209'], ['v', 760, 128, 'FI-204'],
      ['L', '410,290 520,290 520,330', 'r', 'FI-204'], ['drum', 470, 330, 150, 60, 'LI-210', 'D-210'], ['t', 470, 410, 'O₂ / water separator', 11], ['v', 632, 330, 'AI-206'], ['v', 632, 374, 'LI-210'],
      ['L', '590,330 590,300 940,300 940,330', 'r'], ['go', 940, 344, 'utl', 'O₂ system'],
      ['L', '520,390 520,470 470,470', 'w', 'FI-208'], ['pump', 455, 470, 'P-208A'], ['pump', 395, 470, 'P-208B'], ['L', '520,470 520,520 410,520', 'w'], ['L', '440,470 380,470 380,520 410,520', 'w'],
      ['hx', 300, 470, 'E-205'], ['L', '380,470 317,470', 'w', 'FI-208'], ['L', '283,470 230,470 230,340', 'w', 'FI-208'], ['v', 20, 330, 'FI-208'], ['v', 20, 376, 'TI-217'], ['v', 230, 352, 'AI-212'],
      ['L', '300,453 300,420 360,420', 'w'], ['cv', 335, 420, 'TV-205', 'l'], ['t', 368, 415, 'Cooling water', 11], ['c', 140, 420, 'TIC-205'],
      ['go', 860, 478, 'utl', 'Demin water'], ['L', '800,470 680,470 680,390', 'w', 'FI-211'], ['cv', 740, 470, 'LV-210'], ['c', 760, 500, 'LIC-210'], ['v', 760, 400, 'FI-211'],
    ],
    m: [
      { id: 'S-PEM', t: 'bld', x: -68, z: -82, w: 74, d: 30, h: 14, col: 0xdfe6ee, label: 'PEM electrolyser hall: 24 stacks', tags: ['JI-203', 'EI-202', 'AI-206', 'TI-205', 'XI-213'], sel: { k: 'ctl', id: 'JIC-201' } },
      { id: 'D-209', t: 'drum', x: 10, z: -62, r: 1.8, len: 9, label: 'Hydrogen separator D-209', tags: ['PI-209', 'FI-204'], sel: { k: 'ctl', id: 'PIC-209' } },
      { id: 'D-210', t: 'drum', x: 12, z: -96, r: 2.4, len: 12, lvl: 'LI-210', label: 'Oxygen / water separator D-210', tags: ['LI-210', 'AI-206', 'AI-212'], sel: { k: 'ctl', id: 'LIC-210' } },
      { id: 'E-205', t: 'cooler', x: -66, z: -42, w: 34, d: 10, label: 'PEM water cooler E-205 (plate exchangers)', tags: ['TI-205', 'TI-217'], sel: { k: 'ctl', id: 'TIC-205' } },
      { id: 'P-208', t: 'pump', x: 24, z: -44, p: 'P-208A', p2: 'P-208B', label: 'Anode water pumps P-208A/B', tags: ['FI-208'] },
    ],
  };

  // ================= 3. ALKALINE ELECTROLYSER =================
  const AWE_AREA = 8 * 360 * 2.7, AWE_IMAX = 0.6; // m² of active cell area (8 stacks × 360 cells × 2.7 m²), A/cm² at 100 %
  const AWE = {
    id: 'awe', tab: 'Alkaline', name: 'Alkaline electrolyser (80 MW)', short: 'AWE', hue: '#7a5bd0', pad: [-40, 60, 170, 90],
    blurb: 'Eight pressurised alkaline stacks run in 30 % potassium hydroxide at 80 °C and 30 barg. Hydrogen and oxygen leave each cell with the lye into two separators that share the lye return, so their liquid levels must stay balanced: let one fall and gas blows through to the wrong side. The alkaline block is the slow, robust base load; it dislikes fast ramps and running below 20 %.',
    kpis: ['FI-304', 'JI-303', 'EI-302', 'AI-307', 'LDI-312', 'XI-315'],
    pens: ['II-301', 'AI-307', 'LDI-312', 'PDI-314', 'TI-305', 'XI-315'],
    init(S, o) {
      const { T, V, P, C, F } = mk('awe');
      const kg = 18000;
      S.u.awe = { nS: 8, deg: o.aweDeg ?? 30, koh: o.koh != null ? o.koh * 42000 / (1 - o.koh) : kg, kohLoss: 0, i: 0.47, trip: '', stby: !!o.aweStby, foul: 1, foulRate: 0, flowT: 0, minT: 0, h2: 1400, out: 1400, o2: 11100, h2w: 110, bop: 0.6, qcool: 17000, o2out: 11100 };
      T('II-301', { desc: 'Alkaline current density', eu: 'A/cm²', hi: 0.7, dec: 3, v: 0.47 });
      T('EI-302', { desc: 'Average cell voltage', eu: 'V', lo: 1.2, hi: 2.4, dec: 3, v: 1.95 });
      T('JI-303', { desc: 'Alkaline DC power', eu: 'MW', hi: 90, v: 72 });
      T('FI-304', { desc: 'Alkaline hydrogen production', eu: 'kg/h', hi: 2000, dec: 0, v: 1350 });
      T('TI-305', { desc: 'Lye temperature out of the stacks', eu: '°C', hi: 110, v: 85, alm: { h: 89, hh: 92 } });
      T('TI-306', { desc: 'Lye temperature into the stacks', eu: '°C', hi: 110, v: 72 });
      T('AI-307', { desc: 'Hydrogen in oxygen (O₂ separator)', eu: '%', hi: 4, dec: 2, v: 0.3, alm: { h: 1.0, hh: 1.6 } });
      T('AI-308', { desc: 'Oxygen in hydrogen (H₂ separator)', eu: '%', hi: 2, dec: 3, v: 0.1, alm: { h: 0.5, hh: 0.8 } });
      T('FI-309', { desc: 'Lye circulation', eu: 'm³/h', hi: 2000, dec: 0, v: 1200, alm: { l: 700 } });
      T('LI-310', { desc: 'Hydrogen separator lye level', eu: '%', v: 50, alm: { l: 25, ll: 12, h: 80 } });
      T('LI-311', { desc: 'Oxygen separator lye level', eu: '%', v: 50, alm: { l: 25, ll: 12, h: 80 } });
      T('LDI-312', { desc: 'Separator level difference (H₂ − O₂)', eu: '%', lo: -50, hi: 50, v: 0, alm: { l: -12, ll: -20, h: 12, hh: 20 } });
      T('PI-313', { desc: 'Hydrogen separator pressure', eu: 'barg', hi: 40, v: 30, alm: { h: 32, hh: 33.5, l: 26 } });
      T('PDI-314', { desc: 'Oxygen minus hydrogen separator pressure', eu: 'mbar', lo: -300, hi: 300, dec: 0, v: 0, alm: { l: -60, h: 60 } });
      T('XI-315', { desc: 'KOH concentration in the lye', eu: 'wt%', lo: 15, hi: 45, dec: 1, v: 30, alm: { l: 27, h: 33 } });
      T('FI-316', { desc: 'Demineralised water make-up', eu: 'kg/h', hi: 25000, dec: 0, v: 12400 });
      T('XI-317', { desc: 'Alkaline stack specific energy', eu: 'kWh/kg', lo: 40, hi: 80, dec: 1, v: 53 });
      T('XI-318', { desc: 'Alkaline Faraday efficiency', eu: '%', lo: 60, hi: 100, dec: 2, v: 97.9 });
      T('LI-319', { desc: 'Separator average level', eu: '%', v: 50, alm: { l: 30, h: 75 } });
      V('IV-301', { desc: 'Alkaline rectifier current command', pos: 78, stroke: 300 });
      V('TV-306', { desc: 'Cooling water to lye cooler E-306', pos: 30, char: 'eq', R: 30 });
      V('FV-309', { desc: 'Lye circulation control valve', pos: 80 });
      V('PV-313', { desc: 'Hydrogen back-pressure valve', pos: 45 });
      V('PV-314', { desc: 'Oxygen back-pressure valve', pos: 50 });
      V('LV-316', { desc: 'Demin make-up to the separators', pos: 55 });
      P('P-309A', { desc: 'Lye circulation pump A', rated: 220, run: true, partner: 'P-309B' });
      P('P-309B', { desc: 'Lye circulation pump B', rated: 220, partner: 'P-309A', auto: true });
      C('JIC-301', { desc: 'Alkaline DC power (rectifier current)', pv: 'JI-303', out: 'IV-301', sp: 72, hi: 90, kp: 0.4, ti: 6, op: 78, mode: o.aweMode ?? 'CAS', from: 'JIC-101', cas: () => S.u.split ? S.u.split.awe : g('JI-303') });
      C('TIC-305', { desc: 'Lye outlet temperature (lye cooler)', pv: 'TI-305', out: 'TV-306', sp: 85, hi: 110, kp: 2.5, ti: 200, dir: -1, op: 30 });
      C('FIC-309', { drv: ['P-309A', 'P-309B'], desc: 'Lye circulation flow', pv: 'FI-309', out: 'FV-309', sp: 1200, hi: 2000, kp: 0.4, ti: 6, op: 80 });
      C('PIC-313', { desc: 'Hydrogen separator pressure', pv: 'PI-313', out: 'PV-313', sp: 30, hi: 40, kp: 2, ti: 15, dir: -1, op: 45 });
      C('LDIC-312', { desc: 'Separator level balance (sets O₂ − H₂ pressure)', pv: 'LDI-312', sp: 0, lo: -50, hi: 50, kp: 1.2, ti: 120, dir: 1, op: 50 });
      C('PDIC-314', { desc: 'O₂ − H₂ separator pressure difference', pv: 'PDI-314', out: 'PV-314', sp: 0, lo: -300, hi: 300, kp: 0.8, ti: 12, dir: -1, op: 50, mode: 'CAS', from: 'LDIC-312', cas: () => (S.ctl['LDIC-312'].op - 50) * 3 });
      C('LIC-319', { desc: 'Separator average level (make-up)', pv: 'LI-319', out: 'LV-316', sp: 50, kp: 16, ti: 1200, op: 55 });
      F('awe-lt', { at: 'D-310', label: 'Compare separator levels with the local gauges', dur: 240, act: S => { const u = S.u.awe; if ((u.lt || 0) > 2) { const off = u.lt; u.lt = 0; u.ltRate = 0; return `Local magnetic gauge on D-310 reads ${u.L1.toFixed(0)} %, the transmitter said ${(u.L1 + off).toFixed(0)} %: LI-310 had drifted ${off.toFixed(0)} % high (crystallised KOH on the diaphragm seal). Flushed and re-zeroed it. Expect the level controllers to move.`; } return `Local gauges agree with the transmitters: D-310 ${u.L1.toFixed(0)} %, D-311 ${u.L2.toFixed(0)} %.`; } });
      F('awe-koh', { at: 'D-311', label: 'Dose KOH from the lye make-up tank', dur: 360, act: S => { const u = S.u.awe, w0 = g('XI-315'); if (w0 > 29.5) return `Lye is already at ${w0.toFixed(1)} wt% KOH: no dosing needed.`; const tgt = 30.2, water = 42000 + (g('LI-319') - 50) * 250; const add = tgt / 100 * water / (1 - tgt / 100) - u.koh; u.koh += Math.max(0, add); return `Dosed ${Math.max(0, add / 1000).toFixed(1)} t of KOH (as 50 % solution) into the lye return. Concentration back near 30 wt%.`; } });
      F('awe-lab', { at: 'D-310', label: 'Take a lye and gas sample to the lab', dur: 240, act: S => `Lab: lye ${g('XI-315').toFixed(1)} wt% KOH, carbonate low. H₂ in O₂ ${g('AI-307').toFixed(2)} %, O₂ in H₂ ${g('AI-308').toFixed(3)} %.${S.u.awe.kohLoss ? ' KOH is lower than last week: lye is being lost somewhere, check the gas coolers for carry-over.' : ''}` });
      F('awe-cooler', { at: 'E-306', label: 'Back-flush the lye cooler E-306', dur: 600, act: S => { const u = S.u.awe; const was = u.foul < 0.85; u.foul = 1; u.foulRate = 0; return was ? 'Back-flushed E-306 on the cooling water side: a lot of shell debris and slime came out. Heat transfer restored.' : 'Back-flushed E-306. It was fairly clean.'; } });
      reg(S, AWE);
    },
    step(S, dt) {
      const u = S.u.awe, pw = S.u.pwr;
      const run = !u.trip && !u.stby && pw.brk && !pw.xtrip;
      if (u.stby && S.ctl['JIC-301'].mode === 'CAS') S.vlv['IV-301'].cmd = 0;
      const icmd = run ? pos(S, 'IV-301') * AWE_IMAX * pw.lim : 0;
      u.i = u.stby && !u.trip && pw.brk && !pw.xtrip ? ramp(u.i, 0, AWE_IMAX / 60, dt) : lag(u.i, icmd, 1, dt); // to standby in a minute: a sudden stop would pull the separator levels apart
      const i = u.i, Tout = g('TI-305'), Tin = g('TI-306'), Tav = (Tout + Tin) / 2;
      const area = AWE_AREA * u.nS / 8, Ph = g('PI-313') + 1.013;
      u.koh = Math.max(4000, u.koh - u.kohLoss / 3600 * dt);
      const water = 42000 + ((u.avgT ?? 50) - 50) * 250, w = u.koh / (u.koh + water); st('XI-315', w * 100);
      const V = vAWE(i, Tav, Ph, w, u.deg); st('EI-302', V); st('II-301', i);
      const eF = etaAWE(i, Tav); st('XI-318', eF * 100);
      const iA = i * 1e4, h2i = iA * area / (2 * FD) * 2.016e-3 * 3600, h2 = h2i * eF;
      u.h2 = h2; u.o2 = h2 * 7.937;
      const dcW = area * iA * V; st('JI-303', dcW / 1e6);
      st('FI-304', lag(g('FI-304'), h2, 2, dt));
      st('XI-317', h2 > 20 ? clamp(dcW / 1000 / h2, 40, 80) : g('XI-317'));
      // ---- gas purity: dissolved gas in the mixed lye return plus diffusion through the diaphragm, both ~ pressure
      const np = nrun(S, 'P-309A', 'P-309B');
      const Fl = g('FI-309'), nO2 = iA * eF / (4 * FD), nH2 = 2 * nO2;
      const L1 = u.L1 ?? 50, L2 = u.L2 ?? 50;
      let xc = Ph * (0.35e-6 + 0.7e-6 * Fl / 1200) * (1 + 0.012 * (Tav - 78));
      if (L1 < 12) xc += (12 - L1) / 12 * 6e-4; // hydrogen blowing through the lye return to the oxygen side
      let xo = Ph * 0.8e-6 * (0.4 + 0.6 * Fl / 1200);
      if (L2 < 12) xo += (12 - L2) / 12 * 4e-4;
      u.xc = xc; st('AI-307', lag(g('AI-307'), i > 0.02 ? 100 * xc / (nO2 + xc) : 0.2, 25, dt));
      st('AI-308', lag(g('AI-308'), i > 0.02 ? 100 * xo / (nH2 + xo) : 0.05, 25, dt));
      // ---- lye loop: circulation, heat, cooler
      S.pmp['P-309A'].load = S.pmp['P-309B'].load = np ? Fl / (np * 1300) : 0;
      st('FI-309', lag(g('FI-309'), np ? 1500 * vf('FV-309') * (np === 2 ? 1.12 : 1) : 0, 3, dt));
      const Qg = dcW / 1000 - h2 * HHV; // kW: overvoltage and shunt-current losses
      const Cl = Math.max(5, g('FI-309') * 1280 / 3600 * 3.2), cw = S.u.utl ? S.u.utl.cwF : 1, Tcw = S.u.utl ? g('TI-708') : 24;
      if (u.foulRate) u.foul = Math.max(0.3, u.foul - u.foulRate * dt);
      const Qc = X.hxDuty(Cl, 2400 * vf('TV-306') * cw, Tout, Tcw, 1100 * u.foul); u.qcool = Qc;
      const loss = 30 * (Tav - 18);
      st('TI-305', Tout + (Qg - Qc - loss) / 300000 * dt);
      st('TI-306', lag(g('TI-306'), Math.max(Math.min(Tcw, Tout), g('TI-305') - Qg / Cl), 8, dt)); // the cooler cannot go below its own water
      // ---- separators: H2 pressure by PV-313, O2 pressure by PV-314; the pressure difference pushes lye between them
      const Pdn = (S.u.cmp ? g('PI-501') : 27) + 1.0;
      u.out = gasFlow(297, vf('PV-313'), g('PI-313'), Pdn);
      let P1 = g('PI-313') + (h2 - u.out) / 3600 / 3 * dt;
      if (P1 > 35) { P1 = 35; PL.raise('AWE.PSV', 'Alkaline hydrogen separator relief valve lifting', 1, { live: true, unit: 'awe', crit: true }); }
      st('PI-313', Math.max(0, P1));
      u.Po = u.Po ?? g('PI-313');
      u.o2out = gasFlow(758, vf('PV-314'), u.Po, 1.0);
      u.Po = Math.max(0, u.Po + (u.o2 - u.o2out) / 3600 / 4.4 * dt);
      const pdi = (u.Po - g('PI-313')) * 1000; st('PDI-314', clamp(pdi, -300, 300)); // the transmitter stops at its range, the lye does not
      u.ldi = clamp(lag(u.ldi ?? 0, pdi / 2.5, 45, dt), -60, 60); const ldi = u.ldi; // hydrostatic: 1 % of level = 2.5 mbar of lye head
      const yH = Math.min(0.5, 0.6 * X.psat(Tout) / Ph); u.h2w = u.out * yH / (1 - yH) * 18.015 / 2.016;
      const o2w = u.o2 * 0.012;
      const dm = S.u.utl ? S.u.utl.dmOK : 1;
      st('FI-316', lag(g('FI-316'), 22000 * pos(S, 'LV-316') * dm, 2, dt));
      const wout = h2 * 8.936 + u.h2w + o2w;
      const dL = (g('FI-316') - wout) / 250 / 3600 * dt;
      u.avgT = clamp((u.avgT ?? 50) + dL, 0, 100); st('LI-319', (g('LI-310') + g('LI-311')) / 2);
      if (u.ltRate) u.lt = Math.min(45, (u.lt || 0) + u.ltRate * dt);
      u.L1 = clamp(u.avgT + ldi / 2, 0, 100); u.L2 = clamp(u.avgT - ldi / 2, 0, 100); // true levels
      st('LI-310', clamp(u.L1 + (u.lt || 0), 0, 100)); st('LI-311', u.L2); st('LDI-312', g('LI-310') - g('LI-311'));
      // ---- protection
      if (np === 0 || g('FI-309') < 500) u.flowT += dt; else u.flowT = 0;
      if (run && i < 0.11) { u.minT += dt; if (u.minT > 300 && !S.alarms['AWE.MIN']) PL.raise('AWE.MIN', 'Alkaline block below 20 % load: gas purity deteriorating', 2, { unit: 'awe' }); } else { u.minT = 0; PL.clearAlm('AWE.MIN'); }
      if (!u.trip) {
        let why = '';
        if (!pw.brk || pw.xtrip) why = 'loss of rectifier supply';
        else if (i > 0.02 && g('AI-307') >= 2.0) why = 'hydrogen in oxygen high-high';
        else if (i > 0.02 && g('AI-308') >= 1.0) why = 'oxygen in hydrogen high-high';
        else if (Tout >= 95) why = 'lye temperature high-high';
        else if (Math.abs(g('LDI-312')) >= 25) why = 'separator level difference high-high';
        else if (L1 <= 5 || L2 <= 5) why = 'separator level low-low';
        else if (i > 0.02 && u.flowT > 30) why = 'lye circulation lost';
        else if (g('PI-313') >= 34) why = 'hydrogen pressure high-high';
        if (why) { u.trip = why; ctlMan(S, 'JIC-301', 0); S.vlv['IV-301'].pos = S.vlv['IV-301'].cmd = 0; PL.raise('AWE.TRIP', 'Alkaline electrolyser tripped: ' + why, 1, { unit: 'awe', trip: true }); PL.log('sys', `Alkaline trip: ${why}. Current to zero, JIC-301 to MAN.`); }
      }
      u.bop = 0.28 * np + 0.15;
      const acc = dL / dt * 250 * 3600;
      PL.bal('awe', 'in', 'Demin water FI-316', g('FI-316'), dcW / 1000);
      PL.bal('awe', 'out', 'Hydrogen to purification', h2, h2 * HHV); PL.bal('awe', 'out', 'Oxygen to O₂ system', u.o2, 0); PL.bal('awe', 'out', 'Water vapour in H₂ and O₂', u.h2w + o2w, 0);
      PL.bal('awe', 'out', 'Heat to cooling water', 0, Qc); PL.bal('awe', 'out', 'Heat loss to air', 0, loss); PL.balAcc('awe', acc, Qg - Qc - loss);
    },
    eqActions: {
      'S-AWE': [
        { label: 'Reset alkaline trip', fn: S => { const u = S.u.awe, pw = S.u.pwr; if (!u.trip) return 'The alkaline block is not tripped.'; if (!pw.brk || pw.xtrip) return 'No rectifier supply.'; if (Math.abs(g('LDI-312')) > 10) return 'Separator levels still more than 10 % apart: balance them first.'; if (g('LI-310') < 20 || g('LI-311') < 20) return 'Separator levels below 20 %.'; if (g('TI-305') > 90) return 'Lye still above 90 °C.'; if (u.flowT > 0) return 'Start a lye circulation pump first.'; if (S.ctl['JIC-301'].op > 1) return 'Put JIC-301 in MAN at 0 % before the reset.'; u.trip = ''; u.rstT = S.t; PL.clearAlm('AWE.TRIP'); PL.ack('AWE.TRIP'); return 'Alkaline trip reset. Ramp up gently to at least 25 % and return JIC-301 to CAS.'; } },
        { label: 'Hot standby / return to service', fn: S => { const u = S.u.awe; u.stby = !u.stby; if (u.stby) { PL.log('op', 'Alkaline block to hot standby: current off, lye circulating and kept warm.'); return 'Alkaline block in hot standby: no current, lye still circulating. The PEM block takes all the load.'; } PL.log('op', 'Alkaline block returned to service.'); return 'Alkaline block back in service: it will take its share at 8 MW per minute.'; } },
      ],
    },
    faults: [
      { id: 'awe-lt', label: 'Hydrogen separator level transmitter drifts high', apply: S => { S.u.awe.ltRate = 1.6 / 60; } },
      { id: 'awe-p309', label: 'Lye pump A trips, standby on manual', apply: S => { S.pmp['P-309B'].auto = false; PL.tripPump('P-309A', 'mechanical seal leak detector'); } },
      { id: 'awe-koh', label: 'Lye lost by carry-over (KOH concentration falls)', apply: S => { S.u.awe.kohLoss = 3000; } },
      { id: 'awe-foul', label: 'Lye cooler E-306 fouling on the water side', apply: S => { S.u.awe.foulRate = 1 / 900; } },
    ],
    g: [
      ['go', 75, 30, 'pwr', 'From rectifiers'], ['L', '148,44 148,150 160,150', 'p', 'JI-303'], ['v', 14, 64, 'JI-303'], ['c', 10, 160, 'JIC-301'], ['v', 20, 222, 'II-301'],
      ['tank', 160, 90, 230, 230, null, 'S-AWE'], ['t', 178, 142, '8 stacks · 30 wt% KOH · 30 barg', 11],
      ['v', 168, 52, 'EI-302'], ['v', 168, 160, 'XI-318'], ['v', 168, 204, 'XI-317'], ['v', 294, 52, 'TI-305'], ['v', 262, 248, 'TI-306'],
      ['L', '390,120 470,120 470,90', 'g', 'FI-304'], ['col', 450, 90, 56, 200, 'D-310', 'LI-310'], ['L', '390,250 560,250 560,90', 'r'], ['col', 540, 90, 56, 200, 'D-311', 'LI-311'],
      ['t', 438, 84, 'H₂ sep.', 11], ['t', 532, 84, 'O₂ sep.', 11],
      ['L', '478,90 478,40 700,40', 'g', 'FI-304'], ['cv', 640, 40, 'PV-313'], ['L', '700,40 870,40', 'g', 'FI-304'], ['go', 940, 40, 'gtu', 'To purification'], ['c', 700, 36, 'PIC-313'], ['v', 846, 56, 'PI-313'],
      ['L', '568,90 568,64 620,64 620,120 760,120', 'r'], ['cv', 690, 120, 'PV-314'], ['L', '760,120 940,120 940,160', 'r'], ['go', 940, 174, 'utl', 'O₂ system'], ['c', 690, 136, 'PDIC-314'], ['v', 846, 194, 'AI-307'], ['v', 846, 238, 'AI-308'],
      ['v', 572, 292, 'LI-310'], ['v', 620, 336, 'LI-311'], ['v', 700, 284, 'LDI-312'], ['c', 700, 200, 'LDIC-312'], ['v', 846, 284, 'PDI-314'],
      ['L', '478,290 478,330 568,330 568,290', 'a'], ['L', '520,330 520,440 470,440', 'a', 'FI-309'], ['pump', 455, 440, 'P-309A'], ['pump', 395, 440, 'P-309B'], ['L', '440,440 380,440 380,490 410,490', 'a'], ['L', '520,440 520,490 410,490', 'a'],
      ['L', '380,440 317,440', 'a', 'FI-309'], ['hx', 300, 440, 'E-306'], ['L', '283,440 230,440 230,320', 'a', 'FI-309'], ['cv', 230, 395, 'FV-309'], ['c', 20, 400, 'FIC-309'], ['v', 20, 460, 'FI-309'],
      ['L', '300,423 300,380 360,380', 'w'], ['cv', 335, 380, 'TV-306', 'l'], ['c', 74, 320, 'TIC-305'], ['t', 348, 370, 'CW', 11],
      ['go', 864, 470, 'utl', 'Demin water'], ['L', '800,470 620,470 620,330', 'w', 'FI-316'], ['cv', 720, 470, 'LV-316', 'l'], ['c', 690, 490, 'LIC-319'], ['v', 846, 400, 'XI-315'], ['v', 700, 400, 'FI-316'], ['v', 846, 330, 'LI-319'],
    ],
    m: [
      { id: 'S-AWE', t: 'bld', x: -72, z: 72, w: 64, d: 30, h: 14, col: 0xe6e1ef, label: 'Alkaline electrolyser hall: 8 pressurised stacks', tags: ['JI-303', 'EI-302', 'TI-305', 'XI-315'], sel: { k: 'ctl', id: 'JIC-301' } },
      { id: 'D-310', t: 'col', x: 0, z: 46, r: 2.2, h: 13, label: 'Hydrogen / lye separator D-310', tags: ['LI-310', 'PI-313', 'AI-308'], sel: { k: 'ctl', id: 'PIC-313' } },
      { id: 'D-311', t: 'col', x: 14, z: 46, r: 2.2, h: 13, label: 'Oxygen / lye separator D-311', tags: ['LI-311', 'AI-307', 'LDI-312', 'PDI-314'], sel: { k: 'ctl', id: 'LDIC-312' } },
      { id: 'E-306', t: 'cooler', x: -64, z: 100, w: 30, d: 10, label: 'Lye cooler E-306', tags: ['TI-306', 'TI-305'], sel: { k: 'ctl', id: 'TIC-305' } },
      { id: 'P-309', t: 'pump', x: 24, z: 82, p: 'P-309A', p2: 'P-309B', label: 'Lye circulation pumps P-309A/B', tags: ['FI-309'], sel: { k: 'ctl', id: 'FIC-309' } },
    ],
  };

  // ================= 4. GAS TREATMENT =================
  const GTU = {
    id: 'gtu', tab: 'Purification', name: 'Hydrogen purification', short: 'GTU', hue: '#2aa198', pad: [115, 75, 100, 110],
    blurb: 'Raw hydrogen from both electrolysers is wet and carries a little oxygen. A palladium deoxo reactor burns the oxygen with hydrogen (every 0.1 % of oxygen heats the gas about 17 °C), a cooler and knock-out drum drop the water, and twin temperature-swing dryers take the rest down to a few ppm. One dryer adsorbs while the other is heated to 250 °C and cooled. Off-spec gas is diverted to the vent automatically.',
    kpis: ['FI-411', 'AI-402', 'TI-404', 'AI-405', 'AI-407', 'AI-412'],
    pens: ['AI-402', 'TI-404', 'AI-405', 'AI-407', 'XI-408', 'XI-409'],
    init(S, o) {
      const { T, V, P, C, F } = mk('gtu');
      S.u.gtu = { bed: 'A', b: o.bed ?? 0.4, r: o.regen ?? 1, seq: true, hold: false, heat: true, cat: o.cat ?? 1, catRate: 0, div: false, divT: 0, hot: 0, koStuck: false, bop: 0.6, raw: 3500, prod: 3500, wbed: 40 };
      T('FI-401', { desc: 'Raw hydrogen to purification (dry basis)', eu: 'kg/h', hi: 5000, dec: 0, v: 3500 });
      T('AI-402', { desc: 'Oxygen in raw hydrogen', eu: 'ppm', hi: 10000, dec: 0, v: 400, alm: { h: 4000, hh: 6000 } });
      T('TI-403', { desc: 'Deoxo inlet temperature', eu: '°C', hi: 200, dec: 0, v: 70 });
      T('TI-404', { desc: 'Deoxo outlet temperature', eu: '°C', hi: 300, dec: 0, v: 76, alm: { h: 140, hh: 160 } });
      T('AI-405', { desc: 'Oxygen after the deoxo', eu: 'ppm', hi: 50, dec: 1, v: 0.2, alm: { h: 5, hh: 10 } });
      T('LI-406', { desc: 'Knock-out drum D-406 level', eu: '%', v: 40, alm: { h: 75, hh: 88 } });
      T('AI-407', { desc: 'Water in product hydrogen', eu: 'ppmv', hi: 100, dec: 1, v: 1.5, alm: { h: 5, hh: 10 } });
      T('XI-408', { desc: 'Dryer bed in service: water loading', eu: '%', dec: 0, v: (o.bed ?? 0.4) * 100, alm: { h: 88, hh: 96 } });
      T('XI-409', { desc: 'Standby dryer bed regeneration', eu: '%', dec: 0, v: (o.regen ?? 1) * 100 });
      T('TI-410', { desc: 'Regeneration gas temperature', eu: '°C', hi: 320, dec: 0, v: 30 });
      T('FI-411', { desc: 'Dry hydrogen product to compressors', eu: 'kg/h', hi: 5000, dec: 0, v: 3480, alm: { l: 300 } });
      T('AI-412', { desc: 'Product hydrogen purity', eu: '%', lo: 99, hi: 100, dec: 3, v: 99.999, alm: { l: 99.97 } });
      T('FI-413', { desc: 'Off-spec hydrogen to vent', eu: 'kg/h', hi: 5000, dec: 0, v: 0, alm: { h: 50 } });
      T('PDI-414', { desc: 'Dryer pressure drop', eu: 'bar', hi: 2, dec: 2, v: 0.25, alm: { h: 0.8 } });
      T('TI-415', { desc: 'Gas after the cooler (to dryers)', eu: '°C', hi: 80, v: 30, alm: { h: 40 } });
      V('EV-403', { desc: 'Deoxo preheater power', pos: 55 });
      V('EV-410', { desc: 'Regeneration heater power', pos: 0 });
      V('LV-406', { desc: 'Knock-out drum drain valve', pos: 35 });
      V('XV-410', { desc: 'Product valve to compressors', kind: 'xv', stroke: 5, pos: 100 });
      V('XV-409', { desc: 'Off-spec vent valve', kind: 'xv', stroke: 3, pos: 0 });
      C('TIC-403', { desc: 'Deoxo inlet temperature (preheater)', pv: 'TI-403', out: 'EV-403', sp: o.deoxoT ?? 70, hi: 200, kp: 1.5, ti: 40, op: 55 });
      C('TIC-410', { desc: 'Regeneration gas temperature (heater)', pv: 'TI-410', out: 'EV-410', sp: 250, hi: 320, kp: 1.2, ti: 60, op: 0, track: false });
      C('LIC-406', { desc: 'Knock-out drum level (drain)', pv: 'LI-406', out: 'LV-406', sp: 40, kp: 10, ti: 600, dir: -1, op: 35 });
      F('gtu-heater', { at: 'D-408', label: 'Repair the regeneration heater', dur: 360, act: S => { const u = S.u.gtu; if (!u.heat) { u.heat = true; PL.clearAlm('H-410.FAIL'); return 'Regeneration heater thyristor fuse had blown. Replaced the fuse and tested the elements: insulation OK, heater back in service.'; } return 'Regeneration heater healthy, all three element groups drawing current.'; } });
      F('gtu-ko', { at: 'D-406', label: 'Open the knock-out drum drain bypass', dur: 150, act: S => { const u = S.u.gtu; if (u.koStuck) { u.koStuck = false; S.vlv['LV-406'].stuck = false; return 'LV-406 was seized shut by scale. Drained the drum through the bypass, then freed and stroked the valve. Level control is back.'; } return 'KO drum drain working, sight glass at normal level.'; } });
      F('gtu-cat', { at: 'R-403', label: 'Sample before and after the deoxo', dur: 240, act: S => { const u = S.u.gtu; return `Lab: O₂ ${g('AI-402').toFixed(0)} ppm in, ${g('AI-405').toFixed(1)} ppm out; bed rise ${(g('TI-404') - g('TI-403')).toFixed(0)} °C. ${u.cat < 0.7 ? 'The catalyst is losing activity (likely poisoned by KOH aerosol from the alkaline block). Raising the inlet temperature buys activity until a catalyst change.' : 'Catalyst activity normal.'}`; } });
      reg(S, GTU);
    },
    step(S, dt) {
      const u = S.u.gtu, pem = S.u.pem, awe = S.u.awe;
      // ---- raw gas from both blocks (mol basis)
      const hp = pem ? pem.out : 0, ha = awe ? awe.out : 0, raw = hp + ha;
      const ip = pem ? pem.i : 0, ppmP = ip > 0.02 ? 1e6 * 2.4e-10 / (ip / (2 * FD)) : 0;
      const nH = raw / 2.016, nO = hp / 2.016 * ppmP * 1e-6 + ha / 2.016 * g('AI-308') / 100;
      const ppm = nH > 1 ? nO / nH * 1e6 : 0;
      st('FI-401', raw); st('AI-402', lag(g('AI-402'), ppm, 5, dt));
      const wIn = (pem ? pem.h2w : 0) + (awe ? awe.h2w : 0);
      // ---- deoxo: 2 H2 + O2 -> 2 H2O over palladium. Activity rises with temperature (Arrhenius), falls if poisoned
      if (u.catRate) u.cat = Math.max(u.catMin ?? 0.12, u.cat - u.catRate * dt);
      const Tin = g('TI-403'), Da = 14 * u.cat * Math.exp(-4000 * (1 / (Tin + 273.15) - 1 / 343.15)) * clamp(3500 / Math.max(500, raw), 0.5, 4);
      const conv = 1 - Math.exp(-Da), o2out = ppm * (1 - conv);
      if (raw > 50) u.o2x = lag(u.o2x ?? g('AI-405'), o2out, 20, dt); st('AI-405', Math.min(50, u.o2x ?? g('AI-405')));
      st('TI-404', lag(g('TI-404'), Tin + (raw > 50 ? 0.0167 * ppm * conv : 0) - 2, 50, dt));
      const preT = 25 + pos(S, 'EV-403') * 160 * clamp(3500 / Math.max(800, raw), 0.6, 2.5);
      st('TI-403', raw > 50 ? lag(Tin, preT, 30, dt) : lag(Tin, 25, 900, dt));
      const nOc = nO * conv, h2cons = 2 * nOc * 2.016, wForm = 2 * nOc * 18.015, o2slip = (nO - nOc) * 32;
      // ---- cooler and knock-out: gas leaves saturated at the cooler outlet temperature
      const cw = S.u.utl ? S.u.utl.cwF : 1, Tc = cw > 0.5 ? (S.u.utl ? g('TI-708') : 24) + 6 : lag(g('TI-415'), 60, 200, dt);
      st('TI-415', lag(g('TI-415'), Tc, 20, dt));
      const Pp = (S.u.cmp ? g('PI-501') : 27) + 1.3, yw = X.psat(g('TI-415')) / Pp;
      const wVap = (nH - 2 * nOc) * yw / (1 - yw) * 18.015;
      const cond = Math.max(0, wIn + wForm - wVap);
      const drain = u.koStuck ? 0 : 700 * pos(S, 'LV-406') * (g('LI-406') > 1 ? 1 : 0);
      const dLko = (cond - drain) / 3 / 3600 * dt; // 3 kg per %
      st('LI-406', clamp(g('LI-406') + dLko, 0, 100));
      const carry = g('LI-406') > 90 ? (g('LI-406') - 90) * 30 : 0; // liquid water carried to the dryers, kg/h
      // ---- TSA dryers
      const wBed = wVap + carry; u.wbed = wBed;
      u.b = Math.min(1.3, u.b + wBed / 100 / 3600 * dt);
      const heatOn = u.r < 0.7;
      { const c = S.ctl['TIC-410'], idle = !u.heat ? 'the regeneration heater H-410 has failed' : heatOn ? null : 'no bed needs heat now. It goes back to AUTO when the next bed is regenerated';
        S.vlv['EV-410'].force = idle ? 0 : null; if (idle) { PL.hold('TIC-410', idle, true, false, !!u.heat); c.op = 0; } else if (c.lock) { PL.hold('TIC-410', null); c.mode = 'AUTO'; } }
      st('TI-410', lag(g('TI-410'), 30 + (u.heat && heatOn ? pos(S, 'EV-410') * 260 : 0), heatOn ? 240 : 400, dt));
      const tr = g('TI-410');
      if (heatOn) u.r = Math.min(0.7, u.r + (tr >= 200 ? 1 : tr >= 150 ? 0.35 : 0) * 0.7 / 1800 * dt);
      else if (u.r < 1) u.r = Math.min(1, u.r + (tr < 80 ? 1 : 0.3) * 0.3 / 900 * dt);
      if (heatOn && !u.heat && raw > 50 && !S.alarms['H-410.FAIL']) PL.raise('H-410.FAIL', 'Regeneration heater H-410 failed: standby bed not heating', 2, { unit: 'gtu' });
      if (u.seq && !u.hold && u.b >= 0.85 && u.r >= 1) GTU.switchBed(S, 'auto');
      if (u.b >= 0.85 && u.r < 1) { if (!S.alarms['D-408.LATE']) PL.raise('D-408.LATE', 'Dryer switch overdue: standby bed not regenerated', 2, { unit: 'gtu' }); } else PL.clearAlm('D-408.LATE');
      st('XI-408', u.b * 100); st('XI-409', u.r * 100);
      u.hot = lag(u.hot, 0, 300, dt);
      st('AI-407', lag(g('AI-407'), raw > 50 ? 1.2 + Math.max(0, u.b - 0.9) * 400 + 18 * u.hot + carry * 0.05 : g('AI-407'), 30, dt));
      st('PDI-414', lag(g('PDI-414'), 0.25 * (raw / 3500) ** 2 + carry * 0.002, 5, dt));
      // ---- product and automatic off-spec diversion
      const bad = g('AI-405') > 10 || g('AI-407') > 10 || g('TI-404') >= 170;
      if (bad && raw > 50) u.divT += dt; else u.divT = 0;
      if (!u.div && u.divT > 20) { u.div = true; S.vlv['XV-410'].cmd = 0; S.vlv['XV-409'].cmd = 100; PL.raise('GTU.DIV', g('TI-404') >= 170 ? 'Deoxo temperature high-high: product diverted to vent' : 'Product hydrogen off-spec: diverted to vent', 1, { unit: 'gtu', crit: g('TI-404') >= 170 }); PL.log('sys', 'Off-spec hydrogen: XV-410 closed, XV-409 open to the vent stack.'); }
      const net = Math.max(0, raw - h2cons);
      const toVent = net * pos(S, 'XV-409') / Math.max(0.01, pos(S, 'XV-409') + pos(S, 'XV-410'));
      const prod = (pos(S, 'XV-410') + pos(S, 'XV-409') > 0.01) ? net - toVent : 0;
      u.prod = prod; u.vent = toVent;
      st('FI-411', prod); st('FI-413', toVent);
      st('AI-412', 100 - ((u.o2x ?? 0) + g('AI-407')) / 1e4 - (S.u.utl ? S.u.utl.n2ppm || 0 : 0) / 1e4);
      u.bop = (raw / 3600 * 14.3 * Math.max(0, g('TI-403') - Tc) + (u.heat && heatOn ? pos(S, 'EV-410') * 320 : 0)) / 1000 + 0.05;
      // ---- balance (closes by stoichiometry: H2 burnt + O2 burnt = water formed)
      PL.bal('gtu', 'in', 'Raw H₂ from PEM and alkaline', raw, raw * HHV); PL.bal('gtu', 'in', 'Oxygen in raw H₂', nO * 32, 0); PL.bal('gtu', 'in', 'Water vapour in raw H₂', wIn, 0);
      PL.bal('gtu', 'out', 'Dry H₂ to compressors FI-411', prod, prod * HHV); PL.bal('gtu', 'out', 'Off-spec H₂ to vent FI-413', toVent, toVent * HHV); PL.bal('gtu', 'out', 'Condensate drained', drain, 0); PL.bal('gtu', 'out', 'Oxygen slip', o2slip, 0);
      PL.balAcc('gtu', wBed + dLko / dt * 3 * 3600, h2cons * HHV);
    },
    switchBed(S, who) {
      const u = S.u.gtu; u.bed = u.bed === 'A' ? 'B' : 'A'; u.hot = Math.max(0, (1 - u.r) / 0.3); u.b = 0.02 + (1 - u.r) * 0.3; u.r = 0;
      PL.log('sys', `${who === 'auto' ? 'Dryer sequence' : 'Operator'}: dryer D-408${u.bed} on adsorption, D-408${u.bed === 'A' ? 'B' : 'A'} to regeneration.`);
    },
    eqActions: {
      'D-408': [
        { label: 'Switch dryer beds now', fn: S => { const u = S.u.gtu; if (u.r < 0.7) return `Standby bed only ${Math.round(u.r * 100)} % regenerated and still wet: it would put water straight into the product.`; const hot = u.r < 1; GTU.switchBed(S, 'op'); return hot ? 'Beds switched, but the fresh bed was still hot: expect a water spike in the product until it cools.' : 'Beds switched: cool, dry bed on line.'; } },
        { label: 'Auto sequence on / off', fn: S => { const u = S.u.gtu; u.seq = !u.seq; return `Dryer auto sequence ${u.seq ? 'ON' : 'OFF'}.`; } },
      ],
      'R-403': [
        { label: 'Return product to the compressors', fn: S => { const u = S.u.gtu; if (!u.div) return 'Product is already going to the compressors.'; if (g('AI-405') > 5 || g('AI-407') > 5) return 'Product still off-spec: oxygen and water must both be below 5 ppm.'; if (g('TI-404') > 140) return 'Deoxo still too hot.'; u.div = false; S.vlv['XV-410'].cmd = 100; S.vlv['XV-409'].cmd = 0; PL.clearAlm('GTU.DIV'); PL.ack('GTU.DIV'); return 'Product back on spec: XV-410 open to the compressors, vent closed.'; } },
      ],
    },
    faults: [
      { id: 'gtu-cat', label: 'Deoxo catalyst poisoned (activity falling)', apply: S => { S.u.gtu.catRate = 1 / 1400; } },
      { id: 'gtu-heat', label: 'Dryer regeneration heater fails', apply: S => { S.u.gtu.heat = false; } },
      { id: 'gtu-ko', label: 'Knock-out drum drain valve seizes shut', apply: S => { S.u.gtu.koStuck = true; S.vlv['LV-406'].stuck = true; } },
    ],
    g: [
      ['go', 75, 30, 'pem', 'From PEM'], ['go', 75, 80, 'awe', 'From alkaline'], ['L', '135,30 160,30 160,180 200,180', 'g', 'FI-401'], ['L', '135,80 160,80', 'g'], ['v', 20, 110, 'FI-401'], ['v', 20, 156, 'AI-402'],
      ['hx', 217, 180, 'H-403'], ['t', 186, 226, 'Preheater', 11], ['L', '234,180 280,180 280,90', 'g', 'FI-401'], ['c', 20, 230, 'TIC-403'], ['v', 20, 292, 'TI-403'],
      ['col', 260, 90, 60, 160, 'R-403'], ['t', 250, 84, 'Deoxo (Pd)', 11], ['v', 330, 100, 'TI-404'], ['v', 330, 144, 'AI-405'],
      ['L', '290,250 290,300 360,300', 'g', 'FI-401'], ['hx', 377, 300, 'E-405'], ['L', '394,300 440,300 440,250', 'g', 'FI-401'], ['v', 300, 338, 'TI-415'],
      ['col', 420, 190, 50, 110, 'D-406', 'LI-406'], ['L', '445,300 445,380 520,380', 'w'], ['cv', 480, 380, 'LV-406'], ['ar', 522, 380, 'r'], ['t', 530, 384, 'Condensate', 11], ['c', 400, 424, 'LIC-406'], ['v', 300, 380, 'LI-406'],
      ['L', '445,190 445,150 560,150 560,120', 'g', 'FI-401'], ['col', 540, 120, 48, 180, 'D-408A', null, 'D-408'], ['col', 610, 120, 48, 180, 'D-408B', null, 'D-408'], ['t', 540, 112, 'TSA dryers', 11], ['L', '564,300 564,330 634,330 634,300', 'g'],
      ['v', 680, 130, 'XI-408'], ['v', 680, 176, 'XI-409'], ['v', 680, 222, 'TI-410'], ['v', 680, 268, 'PDI-414'],
      ['L', '634,120 634,84 900,84', 'g', 'FI-411'], ['xv', 760, 84, 'XV-410'], ['L', '900,84 940,84 940,96', 'g', 'FI-411'], ['go', 936, 102, 'cmp', 'To compressors'],
      ['L', '700,84 700,40 870,40', 'g', 'FI-413'], ['xv', 760, 40, 'XV-409'], ['ar', 872, 40, 'r'], ['t', 880, 45, 'Vent', 11],
      ['v', 820, 120, 'AI-407'], ['v', 820, 166, 'AI-412'], ['v', 820, 212, 'FI-411'], ['v', 820, 258, 'FI-413'],
      ['L', '600,420 600,330', 'o', 'TI-410'], ['hx', 600, 437, 'H-410'], ['t', 620, 432, 'Regeneration heater', 11], ['c', 680, 440, 'TIC-410'],
    ],
    m: [
      { id: 'R-403', t: 'col', x: 82, z: 40, r: 1.8, h: 10, label: 'Deoxo reactor R-403', tags: ['TI-404', 'AI-405', 'AI-402'], sel: { k: 'ctl', id: 'TIC-403' } },
      { id: 'D-406', t: 'col', x: 98, z: 40, r: 1.4, h: 7, label: 'Knock-out drum D-406', tags: ['LI-406', 'TI-415'], sel: { k: 'ctl', id: 'LIC-406' } },
      { id: 'D-408', t: 'col', x: 124, z: 44, r: 2.0, h: 11, twin: 7, label: 'TSA dryers D-408A/B', tags: ['AI-407', 'XI-408', 'XI-409', 'TI-410'], sel: { k: 'ctl', id: 'TIC-410' } },
      { id: 'E-405', t: 'cooler', x: 104, z: 104, w: 22, d: 9, label: 'Gas cooler E-405', tags: ['TI-415'] },
    ],
  };

  // ================= 5. COMPRESSION =================
  const K1 = ['K-501A', 'K-501B', 'K-501C'], K2 = ['K-502A', 'K-502B'];
  const CMP = {
    id: 'cmp', tab: 'Compression', name: 'Hydrogen compression', short: 'CMP', hue: '#d9622b', pad: [250, 70, 140, 100],
    blurb: 'Three two-stage reciprocating compressors (two running, one standby) take the dry hydrogen from 27 barg to the 70 barg export header, holding the suction pressure that the electrolysers push against. Two boosters lift part of it to 300 barg storage. Hydrogen is light and heats fast: every stage is watched for discharge temperature, rod load and the tell-tale signs of a broken valve.',
    kpis: ['FI-503', 'PI-501', 'PI-502', 'JI-505', 'TI-512', 'XI-514'],
    pens: ['PI-501', 'PI-502', 'FI-503', 'TI-512', 'PI-513', 'XI-514'],
    init(S, o) {
      const { T, V, P, C, F } = mk('cmp');
      S.u.cmp = { v1: { 'K-501A': 1, 'K-501B': 1, 'K-501C': 1 }, vRate: 0, iso: false, dep: false, pg: 28, bst: 0.4, bop: 4, lowT: 0, m: {} };
      T('PI-501', { desc: 'Compressor suction header pressure', eu: 'barg', hi: 40, v: 27, alm: { l: 22, ll: 19, h: 29, hh: 30.5 } });
      T('PI-502', { desc: '70 barg export header pressure', eu: 'barg', hi: 90, v: 70, alm: { l: 62, h: 73, hh: 74.5 } });
      T('FI-503', { desc: 'Main compressor throughput', eu: 'kg/h', hi: 5000, dec: 0, v: 3480 });
      T('JI-505', { desc: 'Compression power (all machines)', eu: 'MW', hi: 12, dec: 2, v: 4 });
      T('TI-506', { desc: 'Intercooler gas outlet temperature', eu: '°C', hi: 120, v: 35, alm: { h: 50 } });
      T('FI-504', { desc: 'Export header relief to vent', eu: 'kg/h', hi: 5000, dec: 0, v: 0, alm: { h: 50 } });
      [['A', '1'], ['B', '2'], ['C', '3']].forEach(([k, n]) => {
        T(`TI-5${n}1`, { desc: `K-501${k} first stage discharge temperature`, eu: '°C', hi: 200, dec: 0, v: k === 'C' ? 30 : 88, alm: { h: 125, hh: 145 } });
        T(`TI-5${n}2`, { desc: `K-501${k} second stage discharge temperature`, eu: '°C', hi: 200, dec: 0, v: k === 'C' ? 30 : 100, alm: { h: 130, hh: 148 } });
        T(`PI-5${n}3`, { desc: `K-501${k} interstage pressure`, eu: 'barg', hi: 90, v: k === 'C' ? 27 : 44 });
        T(`XI-5${n}4`, { desc: `K-501${k} second stage rod load`, eu: '%', hi: 120, dec: 0, v: k === 'C' ? 0 : 69, alm: { h: 88, hh: 96 } });
      });
      T('FI-541', { desc: 'Booster throughput to storage', eu: 'kg/h', hi: 3000, dec: 0, v: 500 });
      T('TI-542', { desc: 'Booster second stage discharge temperature', eu: '°C', hi: 200, dec: 0, v: 115, alm: { h: 140, hh: 150 } });
      T('XI-543', { desc: 'Booster second stage rod load', eu: '%', hi: 120, dec: 0, v: 75, alm: { h: 90, hh: 97 } });
      V('PV-504', { desc: 'Export header relief to vent', pos: 0, stroke: 3 });
      V('FV-501', { desc: 'Main compressor spillback (recycle)', pos: 0, stroke: 4 });
      K1.forEach((id, k) => P(id, { desc: `Main hydrogen compressor ${id.slice(-1)}`, rated: 380, run: k < 2, kind: 'comp', partner: k < 2 ? 'K-501C' : null, auto: k === 2 }));
      P('K-502A', { desc: 'High-pressure booster A', rated: 260, run: true, kind: 'comp', partner: 'K-502B' });
      P('K-502B', { desc: 'High-pressure booster B', rated: 260, kind: 'comp', partner: 'K-502A', auto: true });
      S.pmp['K-501A'].permit = () => S.u.cmp.iso ? 'K-501A is isolated for maintenance: de-isolate it first.' : null;
      C('PIC-501', { desc: 'Suction header pressure (compressor load)', pv: 'PI-501', sp: 27, hi: 40, kp: 3, ti: 40, dir: -1, op: 82 });
      C('PIC-502', { desc: 'Export header pressure (split: storage letdown | booster)', pv: 'PI-502', sp: 70, hi: 90, kp: 2, ti: 60, dir: -1, op: 70 });
      C('PIC-504', { desc: 'Export header relief to vent', pv: 'PI-502', out: 'PV-504', sp: 74.5, hi: 90, kp: 4, ti: 10, dir: -1, op: 0 });
      S.ctl['PIC-502'].outFn = op => { S.vlv['PV-602'] && (S.vlv['PV-602'].cmd = clamp((40 - op) / 40 * 100, 0, 100)); S.u.cmp.bst = clamp((op - 50) / 50, 0, 1); };
      F('cmp-walk', { at: 'K-501', label: 'Walk round the main compressors with an IR camera', dur: 120, act: S => { const u = S.u.cmp; const bad = K1.find(k => u.v1[k] < 0.95 && S.pmp[k].run); return bad ? `${bad}: first stage head-end suction valve cover is about 30 °C hotter than the others and there is a metallic clatter on the suction side. That valve is broken. Swap to the standby machine.` : 'All valve covers within a few degrees of each other, no knocking, frame oil normal.'; } });
      F('cmp-valve', { at: 'K-501', label: 'Replace the K-501A suction valves', dur: 480, act: S => { const u = S.u.cmp, ut = S.u.utl; if (S.pmp['K-501A'].run) return 'The fitters will not touch K-501A while it is running. Stop it first.'; if (ut && ut.pgReq && !ut.permit) return 'The maintenance crew will not open K-501A without a permit: isolate, depressurise and purge it with nitrogen until H₂ is below 1 %, then issue the permit.'; u.v1['K-501A'] = 1; u.vRate = 0; return 'All four first-stage suction valves on K-501A replaced: one had a broken plate and two cracked springs. Box it up, re-pressurise and it is ready for service.'; } });
      reg(S, CMP);
    },
    step(S, dt) {
      const u = S.u.cmp;
      const Ps = g('PI-501') + 1.013, Pd = g('PI-502') + 1.013 + 0.5, cw = S.u.utl ? S.u.utl.cwF : 1, Tcw = S.u.utl ? g('TI-708') : 24;
      if (u.vRate) u.v1['K-501A'] = Math.max(0.42, u.v1['K-501A'] - u.vRate * dt);
      // intercooler outlet: cooling water + approach, or nearly no cooling if the water is lost
      const Tic = lag(g('TI-506'), cw > 0.5 ? Tcw + 9 : 95, cw > 0.5 ? 30 : 120, dt); st('TI-506', Tic);
      const run = K1.filter(k => S.pmp[k].run), d = S.ctl['PIC-501'].op / 100;
      const qmax = 2100 * Ps / 28;
      let thr = 0, pw = 0;
      K1.forEach((k, j) => {
        const p = S.pmp[k], n = j + 1, v1 = u.v1[k];
        if (!p.run) { st(`TI-5${n}1`, lag(g(`TI-5${n}1`), 30, 300, dt)); st(`TI-5${n}2`, lag(g(`TI-5${n}2`), 30, 300, dt)); st(`PI-5${n}3`, lag(g(`PI-5${n}3`), k === 'K-501A' && u.dep ? 0 : g('PI-501'), 30, dt)); st(`XI-5${n}4`, 0); p.load = 0; return; }
        // a broken first-stage suction valve passes gas back: less capacity, lower interstage pressure, hot valve, higher second-stage ratio
        const Pi = Math.sqrt(Ps * Pd) * (0.55 + 0.45 * v1), r1 = Pi / Ps, r2 = Pd / Pi;
        const ev = 1 - 0.08 * (Math.pow(r1, 1 / 1.41) - 1);
        const m = clamp(d, 0, 1) * qmax * ev * (0.4 + 0.6 * v1);
        const T1 = X.compTout(30, r1, 1.41, 0.78) + 90 * (1 - v1), T2 = X.compTout(Tic, r2, 1.41, 0.78) + 20 * (1 - v1);
        st(`TI-5${n}1`, lag(g(`TI-5${n}1`), T1, 25, dt)); st(`TI-5${n}2`, lag(g(`TI-5${n}2`), T2, 25, dt)); st(`PI-5${n}3`, lag(g(`PI-5${n}3`), Pi - 1.013, 8, dt));
        st(`XI-5${n}4`, (Pd - Pi) / 43 * 100 + 8);
        const mr = Math.max(m, 0.15 * qmax); // minimum load: the spillback recycles the rest
        pw += (X.compPower(mr / 3600, 30, r1, 2.016, 1.41, 0.78) + X.compPower(mr / 3600, Tic, r2, 2.016, 1.41, 0.78)) / 0.95;
        thr += m; p.load = clamp(d, 0.15, 1);
        let why = '';
        if (g(`TI-5${n}1`) >= 160 || g(`TI-5${n}2`) >= 160) why = 'discharge temperature high-high';
        else if (g(`XI-5${n}4`) >= 100) why = 'rod load high-high';
        if (why) PL.tripPump(k, why);
      });
      S.vlv['FV-501'].pos = run.length && d < 0.15 ? (0.15 - d) / 0.15 * 100 : 0;
      st('FI-503', lag(g('FI-503'), thr, 2, dt));
      // suction header: dry product in, compressors out (~6 kg/bar of gas inventory in the header and dryers)
      st('PI-501', clamp(g('PI-501') + ((S.u.gtu ? S.u.gtu.prod : 0) - g('FI-503')) / 3600 / 6 * dt, 0, 40));
      if (g('PI-501') < 17 && run.length) { u.lowT += dt; if (u.lowT > 5) run.forEach(k => PL.tripPump(k, 'suction pressure low-low')); } else u.lowT = 0;
      // ---- boosters to storage: split-range from PIC-502
      const Pst = (S.u.sto ? g('PI-601') : 250) + 1.013, b2 = K2.filter(k => S.pmp[k].run);
      const full = g('PI-601') >= 300;
      if (full && !S.alarms['STO.FULL']) PL.raise('STO.FULL', 'Storage at 300 barg: boosters unloaded', 2, { unit: 'cmp' }); else if (g('PI-601') < 296) PL.clearAlm('STO.FULL');
      const Pdb = Pd - 0.5, Pib = Math.sqrt(Pdb * Math.max(Pdb, Pst)), r21 = Pib / Pdb, r22 = Math.max(Pdb, Pst) / Pib;
      const mb = full ? 0 : u.bst * b2.length * 1400 * (Pdb / 71);
      st('FI-541', lag(g('FI-541'), mb, 2, dt));
      st('TI-542', lag(g('TI-542'), b2.length ? X.compTout(Tic, r22, 1.41, 0.78) : 30, 30, dt));
      st('XI-543', b2.length ? (Math.max(Pdb, Pst) - Pib) / 200 * 100 + 8 : 0);
      K2.forEach(k => { S.pmp[k].load = b2.length ? u.bst : 0; });
      if (b2.length) { const mr = Math.max(mb, 0.15 * 1400 * b2.length); pw += (X.compPower(mr / 3600, Tic, r21, 2.016, 1.41, 0.78) + X.compPower(mr / 3600, Tic, r22, 2.016, 1.41, 0.78)) / 0.95; if (g('TI-542') >= 160 || g('XI-543') >= 100) b2.forEach(k => PL.tripPump(k, g('TI-542') >= 160 ? 'discharge temperature high-high' : 'rod load high-high')); }
      st('JI-505', pw / 1000); u.bop = pw / 1000 + 0.15;
      // ---- export header: main compressors + storage letdown in, pipeline + boosters + relief out (~16 kg/bar)
      const let_ = S.u.sto ? S.u.sto.letdown : 0, pipe = g('FI-601');
      const vent = 4000 * pos(S, 'PV-504');
      st('FI-504', lag(g('FI-504'), vent, 2, dt));
      if (g('PI-502') > 76) PL.raise('CMP.PSV', 'Export header relief valve lifting to the vent stack', 1, { live: true, unit: 'cmp', crit: true });
      const dPmp = (g('FI-503') + let_ - pipe - g('FI-541') - g('FI-504') - (g('PI-502') > 76 ? 3000 : 0)) / 3600 / 16 * dt;
      st('PI-502', clamp(g('PI-502') + dPmp, 0, 90));
      const accS = ((S.u.gtu ? S.u.gtu.prod : 0) - g('FI-503'));
      PL.bal('cmp', 'in', 'Dry H₂ from purification', S.u.gtu ? S.u.gtu.prod : 0, pw); PL.bal('cmp', 'in', 'Letdown from storage FI-603', let_, 0);
      PL.bal('cmp', 'out', 'Pipeline injection FI-601', pipe, 0); PL.bal('cmp', 'out', 'Booster to storage FI-541', g('FI-541'), 0); PL.bal('cmp', 'out', 'Relief to vent FI-504', g('FI-504'), 0); PL.bal('cmp', 'out', 'Heat to intercoolers', 0, pw);
      PL.balAcc('cmp', accS + dPmp / dt * 16 * 3600, 0);
    },
    eqActions: {
      'K-501': [
        { label: 'Isolate K-501A for maintenance', fn: S => { const u = S.u.cmp; if (u.iso) return 'K-501A is already isolated.'; if (S.pmp['K-501A'].run) return 'Stop K-501A first.'; u.iso = true; PL.log('op', 'K-501A isolated: suction and discharge block valves closed and locked.'); return 'K-501A isolated: suction and discharge valves closed and locked. Next, depressurise it to the vent stack.'; } },
        { label: 'Depressurise K-501A to the vent', fn: S => { const u = S.u.cmp; if (!u.iso) return 'Isolate K-501A first, or you will vent the whole header.'; if (u.dep) return 'K-501A is already depressurised.'; u.dep = true; if (S.u.utl) S.u.utl.pgP = 28; PL.log('op', 'K-501A blown down to the vent stack.'); return 'K-501A blowing down to the vent stack. It still contains hydrogen at atmospheric pressure: purge it with nitrogen.'; } },
        { label: 'De-isolate K-501A (back to service)', fn: S => { const u = S.u.cmp, ut = S.u.utl; if (!u.iso) return 'K-501A is not isolated.'; if (ut && ut.pgReq && ut.h2pg < 50 && !S.done['cmp-valve']) return 'The valve change has not been done yet.'; u.iso = false; u.dep = false; if (ut) { ut.permit = false; ut.h2pg = 100; } PL.log('op', 'K-501A de-isolated and re-pressurised.'); return 'K-501A boxed up, pressure-tested with nitrogen and re-pressurised with hydrogen. It is available again.'; } },
      ],
    },
    faults: [
      { id: 'cmp-valve', label: 'K-501A first-stage suction valve breaks', apply: S => { S.u.cmp.v1['K-501A'] = 0.62; S.u.cmp.vRate = 1 / 4000; } },
      { id: 'cmp-k501b', label: 'Main compressor K-501B trips', apply: S => PL.tripPump('K-501B', 'frame lube oil pressure low') },
      { id: 'cmp-k502', label: 'Booster K-502A trips, standby on manual', apply: S => { S.pmp['K-502B'].auto = false; PL.tripPump('K-502A', 'packing vent hydrogen high'); } },
    ],
    g: [
      ['go', 75, 30, 'gtu', 'From purification'], ['L', '75,44 75,110 120,110', 'g', 'FI-411'], ['v', 4, 130, 'PI-501'], ['c', 4, 72, 'PIC-501'], ['L', '120,110 120,460', 'g', 'FI-503'],
      ['L', '120,140 176,140', 'g', 'K-501A'], ['comp', 200, 140, 'K-501A', ''], ['L', '224,140 330,140', 'g', 'K-501A'], ['hx', 270, 140, ''], ['t', 244, 112, 'K-501A', 13], ['comp', 354, 140, 'K-501A', ''], ['L', '378,140 520,140', 'g', 'K-501A'], ['v', 130, 172, 'TI-511'], ['v', 256, 172, 'PI-513'], ['v', 382, 172, 'XI-514'], ['v', 390, 96, 'TI-512'],
      ['L', '120,290 176,290', 'g', 'K-501B'], ['comp', 200, 290, 'K-501B', ''], ['L', '224,290 330,290', 'g', 'K-501B'], ['hx', 270, 290, ''], ['t', 244, 262, 'K-501B', 13], ['comp', 354, 290, 'K-501B', ''], ['L', '378,290 520,290', 'g', 'K-501B'], ['v', 130, 322, 'TI-521'], ['v', 256, 322, 'PI-523'], ['v', 382, 322, 'XI-524'], ['v', 390, 246, 'TI-522'],
      ['L', '120,440 176,440', 'g', 'K-501C'], ['comp', 200, 440, 'K-501C', ''], ['L', '224,440 330,440', 'g', 'K-501C'], ['hx', 270, 440, ''], ['t', 244, 412, 'K-501C', 13], ['comp', 354, 440, 'K-501C', ''], ['L', '378,440 520,440', 'g', 'K-501C'], ['v', 130, 472, 'TI-531'], ['v', 256, 472, 'PI-533'], ['v', 382, 472, 'XI-534'], ['v', 390, 396, 'TI-532'],
      ['t', 176, 100, 'stage 1', 11], ['t', 334, 100, 'stage 2', 11],
      ['L', '520,140 520,440', 'g', 'FI-503'], ['L', '520,250 600,250', 'g', 'FI-503'], ['v', 616, 262, 'FI-503'], ['v', 616, 306, 'TI-506'], ['v', 4, 238, 'JI-505'],
      ['L', '520,140 520,60 120,60 120,110', 'g', 'FV-501'], ['cv', 300, 60, 'FV-501'], ['t', 380, 52, 'Spillback', 11],
      ['L', '600,250 940,250 940,268', 'g', 'FI-601'], ['go', 923, 282, 'sto', 'Pipeline / storage'], ['v', 620, 200, 'PI-502'], ['c', 760, 190, 'PIC-502'],
      ['L', '600,250 600,40 860,40', 'g', 'FI-504'], ['cv', 700, 40, 'PV-504'], ['ar', 862, 40, 'r'], ['t', 870, 45, 'Vent', 11], ['c', 640, 66, 'PIC-504'], ['v', 790, 66, 'FI-504'],
      ['L', '600,250 600,380 660,380', 'g', 'FI-541'], ['comp', 684, 380, 'K-502A'], ['comp', 684, 480, 'K-502B'], ['L', '600,380 600,480 660,480', 'g', 'K-502B'], ['L', '708,380 800,380 800,480 708,480', 'g', 'FI-541'], ['L', '800,430 940,430 940,412', 'g', 'FI-541'], ['go', 923, 398, 'sto', 'To 300 bar storage'],
      ['v', 820, 444, 'FI-541'], ['v', 820, 490, 'TI-542'], ['v', 730, 536, 'XI-543'],
    ],
    m: [
      { id: 'K-501', t: 'comp', x: 206, z: 36, p: 'K-501A', label: 'Main compressor K-501A (B and C alongside)', tags: ['TI-511', 'TI-512', 'PI-513', 'XI-514'], sel: { k: 'pmp', id: 'K-501A' } },
      { id: 'K-501B', t: 'comp', x: 206, z: 64, p: 'K-501B', label: 'Main compressor K-501B', tags: ['TI-521', 'TI-522', 'PI-523', 'XI-524'], sel: { k: 'pmp', id: 'K-501B' } },
      { id: 'K-501C', t: 'comp', x: 206, z: 92, p: 'K-501C', label: 'Main compressor K-501C (standby)', tags: ['TI-531', 'TI-532', 'PI-533', 'XI-534'], sel: { k: 'pmp', id: 'K-501C' } },
      { id: 'K-502', t: 'comp', x: 262, z: 44, p: 'K-502A', label: 'High-pressure boosters K-502A/B', tags: ['FI-541', 'TI-542', 'XI-543'], sel: { k: 'pmp', id: 'K-502A' } },
      { id: 'D-502', t: 'drum', x: 268, z: 96, r: 2.2, len: 12, label: '70 barg export header buffer D-502', tags: ['PI-502', 'PI-501', 'FI-503'], sel: { k: 'ctl', id: 'PIC-502' } },
      { id: 'E-506', t: 'cooler', x: 300, z: 70, w: 18, d: 10, label: 'Compressor intercoolers and aftercoolers E-506', tags: ['TI-506'] },
      { id: 'ST-504', t: 'stack', x: 312, z: 112, r: 1.0, h: 30, label: 'Hydrogen vent stack ST-504', tags: ['FI-504', 'FI-413'] },
    ],
  };

  // ================= 6. STORAGE AND DISPATCH =================
  const STV = 600, TRV = 41, TRCAP = 880; // m³ storage water volume, m³ trailer, kg trailer at 300 bar 15 °C
  const zP = (m, V, TK) => { const a = 0.08314 / 2.016 * TK / V, b = 0.00062; return a * m / Math.max(0.05, 1 - a * b * m) - 1.013; }; // barg, Z = 1 + bP
  const STO = {
    id: 'sto', main: [30, 285, 350, 260], tab: 'Storage & dispatch', name: 'Storage and dispatch', short: 'STO', hue: '#3aa17e', pad: [-260, 65, 150, 90],
    blurb: 'Hydrogen leaves the hub three ways: into the regional hydrogen pipeline at the nominated rate, into 300 barg tube storage, and into road tube trailers. A 10 MW fuel cell turns stored hydrogen back into power when the wind drops. Storage is the shock absorber: the export header controller tops it up when production runs ahead of the pipeline, and lets it down to keep the pipeline whole when the wind fails. Filling a trailer fast heats the gas; the composite tubes must stay below 85 °C.',
    kpis: ['FI-601', 'PI-601', 'XI-602', 'TI-606', 'XI-607', 'JI-610'],
    pens: ['FI-601', 'PI-601', 'FI-603', 'FI-605', 'TI-606', 'PI-605'],
    init(S, o) {
      const { T, V, P, C, F } = mk('sto');
      const m0 = o.stoKg ?? 7600;
      S.u.sto = { m: m0, letdown: 0, tm: o.trlKg ?? 70, tT: 288, tOn: o.trlOn ?? true, sent: 0, short: 0, ppipe: o.ppipe ?? 50, esd: false, bop: 0.2, fcT: 0, fill: 0 };
      T('FI-601', { desc: 'Hydrogen into the pipeline', eu: 'kg/h', hi: 5000, dec: 0, v: o.nom ?? 3100 });
      T('PI-604', { desc: 'Regional pipeline pressure', eu: 'barg', hi: 80, v: o.ppipe ?? 50 });
      T('PI-601', { desc: 'Tube storage pressure', eu: 'barg', hi: 350, dec: 0, v: 160, alm: { h: 295, hh: 305, l: 70, ll: 50 } });
      T('XI-602', { desc: 'Hydrogen in storage', eu: 'kg', hi: 14000, dec: 0, v: m0 });
      T('FI-603', { desc: 'Storage letdown to the export header', eu: 'kg/h', hi: 5000, dec: 0, v: 0 });
      T('PI-605', { desc: 'Tube trailer pressure', eu: 'barg', hi: 350, dec: 0, v: 30, alm: { h: 302 } });
      T('TI-606', { desc: 'Tube trailer gas temperature', eu: '°C', lo: -40, hi: 120, dec: 1, v: 15, alm: { h: 80, hh: 85 } });
      T('XI-607', { desc: 'Tube trailer fill (of 880 kg at 15 °C)', eu: '%', dec: 1, v: 8 });
      T('FI-605', { desc: 'Trailer filling rate', eu: 'kg/h', hi: 2000, dec: 0, v: 0 });
      T('TI-608', { desc: 'Fill gas temperature after the precooler', eu: '°C', lo: -40, hi: 60, v: 18 });
      T('JI-610', { desc: 'Fuel cell power output', eu: 'MW', hi: 12, dec: 2, v: 0 });
      T('FI-611', { desc: 'Hydrogen to the fuel cell', eu: 'kg/h', hi: 1000, dec: 0, v: 0 });
      T('TI-612', { desc: 'Fuel cell stack temperature', eu: '°C', hi: 100, dec: 0, v: 20, alm: { h: 82 } });
      V('FV-601', { desc: 'Pipeline injection control valve', pos: 60 });
      V('PV-602', { desc: 'Storage letdown valve to the export header', pos: 0, stroke: 6 });
      V('FV-605', { desc: 'Trailer filling control valve', pos: 0, char: 'eq', R: 40 });
      V('XV-605', { desc: 'Trailer bay ESD valve', kind: 'xv', stroke: 2, pos: 100 });
      V('IV-610', { desc: 'Fuel cell power demand', pos: 0, stroke: 30 });
      P('K-609', { desc: 'Trailer fill precooler (chiller)', rated: 90, kind: 'comp', run: !!o.precool });
      P('FC-610', { drv: 'Fuel cell stacks', meter: 'JI-610', desc: 'Fuel cell peaker (10 MW PEMFC)', rated: 120, kind: 'gen', run: !!o.fc });
      S.pmp['FC-610'].permit = () => g('PI-601') < 30 ? 'Start permissive: storage must be above 30 barg.' : null;
      C('FIC-601', { desc: 'Pipeline injection (nomination)', pv: 'FI-601', out: 'FV-601', sp: o.nom ?? 3100, hi: 5000, kp: 0.3, ti: 8, op: 60 });
      C('FIC-605', { desc: 'Trailer filling rate', pv: 'FI-605', out: 'FV-605', sp: o.fillSp ?? 0, hi: 2000, kp: 0.25, ti: 6, op: 0, mode: o.fillSp ? 'AUTO' : 'MAN' });
      C('JIC-610', { desc: 'Fuel cell power', pv: 'JI-610', out: 'IV-610', sp: o.fcSp ?? 8, hi: 12, kp: 0.5, ti: 10, op: 0, track: false });
      F('sto-trl', { at: 'TRL', label: 'Check the trailer at the filling bay', dur: 90, act: S => { const u = S.u.sto; return u.tOn ? `Trailer earthed, couplings tight, no leaks on the sniffer. Local gauge ${g('PI-605').toFixed(0)} barg, tube skin warm to the touch at about ${Math.max(15, g('TI-606') - 8).toFixed(0)} °C.` : 'No trailer in the bay.'; } });
      F('sto-fc', { at: 'FC-610', label: 'Inspect the fuel cell enclosure', dur: 120, act: S => S.pmp['FC-610'].fault ? (S.pmp['FC-610'].fault = false, 'FC-610 tripped on a cell voltage alarm: the humidifier drain was blocked and one module flooded. Drained it; the fuel cell can be reset and restarted.') : 'Fuel cell enclosure ventilation normal, hydrogen detectors reading zero.' });
      reg(S, STO);
    },
    step(S, dt) {
      const u = S.u.sto, Tst = 288;
      st('PI-604', lag(g('PI-604'), u.ppipe, 60, dt));
      // ---- pipeline injection from the 70 barg header
      const Pmp = g('PI-502');
      st('FI-601', lag(g('FI-601'), gasFlow(106, vf('FV-601'), Pmp, g('PI-604')), 2, dt));
      const sp = S.ctl['FIC-601'].sp;
      if (g('FI-601') < sp * 0.9 - 30) { u.short += dt; if (u.short > 120 && !S.alarms['PIPE.SHORT']) PL.raise('PIPE.SHORT', 'Pipeline injection below nomination for 2 minutes', 2, { unit: 'sto' }); } else { u.short = 0; PL.clearAlm('PIPE.SHORT'); }
      // ---- storage: real-gas pressure from inventory
      const Pst = zP(u.m, STV, Tst);
      u.letdown = gasFlow(22, vf('PV-602'), Pst, Pmp + 2);
      st('FI-603', lag(g('FI-603'), u.letdown, 2, dt));
      // ---- trailer filling with heat of compression: (m cv + C_wall) dT = mdot (cp T_in - cv T) - hA (T - T_amb)
      if (!u.tOn) { S.vlv['XV-605'].cmd = 0; }
      const pre = S.pmp['K-609'].run; S.pmp['K-609'].load = pre ? 0.8 : 0;
      const Ptr = u.tOn ? zP(u.tm, TRV, u.tT) : 0;
      const t0 = 15 + 0.03 * Math.max(0, Pst - Ptr), tin = pre ? Math.max(-20, t0 - 160 / (14.3 * Math.max(1, g('FI-605')) / 3600)) : t0; // 200 kW of cooling: beyond about 1200 kg/h the gas leaves warmer
      st('TI-608', lag(g('TI-608'), tin, pre ? 120 : 20, dt));
      let fill = u.tOn ? gasFlow(16, vf('FV-605'), Pst, Ptr) * pos(S, 'XV-605') : 0;
      if (Ptr >= 300 && fill > 0) { fill = 0; S.vlv['XV-605'].cmd = 0; if (!u.full) { u.full = true; PL.log('sys', `Trailer reached 300 barg: filling stopped at ${(u.tm / TRCAP * 100).toFixed(0)} % of its 15 °C capacity.`); } }
      if (u.tOn && u.tT - 273.15 >= 85 && !u.esd) { u.esd = true; S.vlv['XV-605'].cmd = 0; PL.raise('TRL.HOT', 'Trailer gas above 85 °C: filling ESD closed XV-605', 1, { unit: 'sto', trip: true }); PL.log('sys', 'Trailer temperature 85 °C: the composite tube limit. Filling stopped.'); }
      u.fill = fill; st('FI-605', lag(g('FI-605'), fill, 1.5, dt));
      if (u.tOn) {
        const md = g('FI-605') / 3600, TinK = g('TI-608') + 273.15, cv = 10.2, cp = 14.3, Cw = 1400, hA = 1.6;
        u.tT += (md * (cp * TinK - cv * u.tT) - hA * (u.tT - 291)) / (u.tm * cv + Cw) * dt;
        u.tm += md * dt;
      }
      st('PI-605', u.tOn ? zP(u.tm, TRV, u.tT) : 0); st('TI-606', u.tOn ? u.tT - 273.15 : g('TI-606')); st('XI-607', u.tOn ? u.tm / TRCAP * 100 : 0);
      // ---- fuel cell peaker: LHV efficiency 58 % at part load falling to 48 % at full power
      const fc = S.pmp['FC-610'];
      if (fc.run && g('PI-601') < 25) PL.tripPump('FC-610', 'hydrogen supply pressure low');
      u.fcT = fc.run ? u.fcT + dt : 0;
      { const c = S.ctl['JIC-610']; if (!fc.run) { PL.hold('JIC-610', 'the fuel cell FC-610 is not running', true, false, !fc.trip); c.op = 0; } else if (c.lock) { PL.hold('JIC-610', null); c.mode = 'AUTO'; } }
      const fcP = fc.run && u.fcT > 60 ? 10 * pos(S, 'IV-610') : 0;
      st('JI-610', lag(g('JI-610'), fcP, 5, dt));
      const eta = 0.58 - 0.1 * g('JI-610') / 10, h2fc = g('JI-610') > 0.01 ? g('JI-610') * 1000 / (LHV * eta) : 0;
      st('FI-611', h2fc); fc.load = g('JI-610') / 10;
      st('TI-612', lag(g('TI-612'), fc.run ? 45 + 25 * g('JI-610') / 10 : 20, 120, dt));
      // ---- inventory
      const inB = g('FI-541'), psv = Pst > 315 ? 2000 : 0;
      if (psv) PL.raise('STO.PSV', 'Storage relief valves lifting', 1, { live: true, unit: 'sto', crit: true });
      const dm = (inB - g('FI-603') - g('FI-605') - h2fc - psv) / 3600 * dt;
      u.m = Math.max(50, u.m + dm);
      st('XI-602', u.m); st('PI-601', zP(u.m, STV, Tst));
      u.bop = 0.05 + (pre ? 0.45 : 0) + (fc.run ? 0.15 : 0);
      PL.bal('sto', 'in', 'From boosters FI-541', inB, inB * HHV);
      PL.bal('sto', 'out', 'Letdown to export header FI-603', g('FI-603'), g('FI-603') * HHV); PL.bal('sto', 'out', 'Trailer filling FI-605', g('FI-605'), g('FI-605') * HHV); PL.bal('sto', 'out', 'Fuel cell FI-611', h2fc, h2fc * HHV); PL.bal('sto', 'out', 'Relief', psv, 0);
      PL.balAcc('sto', dm / dt * 3600, dm / dt * 3600 * HHV);
    },
    eqActions: {
      'TRL': [
        { label: 'Dispatch the trailer and connect an empty one', fn: S => { const u = S.u.sto; if (g('FI-605') > 20) return 'Stop filling first (FIC-605 to MAN at 0 %).'; const was = u.tm; u.sent += u.tOn && was > 400 ? 1 : 0; u.tm = 70; u.tT = 288; u.tOn = true; u.esd = false; u.full = false; S.vlv['XV-605'].cmd = 100; PL.clearAlm('TRL.HOT'); PL.ack('TRL.HOT'); return was > 400 ? `Trailer with ${Math.round(was)} kg dispatched to the bus depot. An empty trailer (70 kg, 30 barg) is connected and leak-tested.` : 'Trailer swapped for an empty one (70 kg at 30 barg).'; } },
        { label: 'Reset the trailer bay ESD', fn: S => { const u = S.u.sto; if (!u.esd) return 'The trailer ESD is not active.'; if (u.tT - 273.15 > 75) return 'Trailer still above 75 °C: wait for it to cool.'; u.esd = false; S.vlv['XV-605'].cmd = 100; PL.clearAlm('TRL.HOT'); PL.ack('TRL.HOT'); return 'Trailer ESD reset, XV-605 open. Resume at a lower rate or with the precooler running.'; } },
      ],
    },
    faults: [
      { id: 'sto-pipe', label: 'Pipeline pressure rises (downstream customer trips)', apply: S => { S.u.sto.ppipe = 64; PL.log('radio', 'Pipeline control: the steelworks has tripped its hydrogen furnace. Line pressure will rise towards 64 barg; your injection capacity will fall.', 'Pipeline control'); } },
      { id: 'sto-fc', label: 'Fuel cell trips', apply: S => { S.pmp['FC-610'].fault = true; PL.tripPump('FC-610', 'cell voltage low on module 4'); } },
      { id: 'sto-k609', label: 'Trailer precooler trips', apply: S => PL.tripPump('K-609', 'refrigerant high pressure') },
    ],
    g: [
      ['go', 75, 30, 'cmp', '70 bar header'], ['L', '75,44 75,120 360,120', 'g', 'FI-601'], ['cv', 230, 120, 'FV-601'], ['c', 150, 140, 'FIC-601'], ['L', '360,120 360,40 840,40', 'g', 'FI-601'], ['ar', 842, 40, 'r'], ['t', 850, 45, 'Pipeline', 12], ['v', 600, 54, 'FI-601'], ['v', 740, 54, 'PI-604'],
      ['go', 75, 250, 'cmp', 'From boosters'], ['L', '75,236 75,210 160,210 160,280', 'g', 'FI-541'],
      ['drum', 120, 280, 330, 50, null, 'T-601', 'T-601 bank A'], ['drum', 120, 340, 330, 50, null, 'T-601', 'T-601 bank B'], ['t', 130, 412, '300 barg tube storage · 600 m³', 11], ['v', 470, 280, 'PI-601'], ['v', 470, 378, 'XI-602'],
      ['L', '300,280 300,180 400,180 400,40', 'g', 'FI-603'], ['cv', 340, 180, 'PV-602', 'b'], ['v', 420, 196, 'FI-603'], ['t', 410, 172, 'Letdown (PIC-502 split range)', 11],
      ['L', '450,365 620,365', 'g', 'FI-605'], ['xv', 484, 365, 'XV-605'], ['cv', 580, 365, 'FV-605', 'l'], ['hx', 637, 365, 'K-609'], ['t', 610, 412, 'Precooler', 11], ['L', '654,365 700,365', 'g', 'FI-605'], ['c', 460, 426, 'FIC-605'], ['v', 648, 510, 'TI-608'],
      ['drum', 700, 330, 250, 70, null, 'TRL'], ['t', 710, 320, 'Tube trailer · 41 m³ · Type IV', 11], ['v', 700, 420, 'PI-605'], ['v', 830, 420, 'TI-606'], ['v', 700, 466, 'XI-607'], ['v', 830, 466, 'FI-605'],
      ['L', '200,390 200,500 300,500', 'g', 'FI-611'], ['pump', 320, 500, 'FC-610'], ['t', 340, 470, 'Fuel cell 10 MW', 11], ['L', '335,500 380,500', 'p', 'JI-610'], ['go', 440, 500, 'pwr', 'Power to site'], ['c', 20, 440, 'JIC-610'], ['v', 20, 500, 'JI-610'], ['v', 520, 500, 'FI-611'],
    ],
    m: [
      { id: 'T-601', t: 'drum', x: -300, z: 36, r: 2.2, len: 36, label: '300 barg hydrogen tube storage T-601', tags: ['PI-601', 'XI-602', 'FI-603'], sel: { k: 'ctl', id: 'PIC-502' } },
      { id: 'TRL', t: 'drum', x: -222, z: 98, r: 1.4, len: 13, label: 'Tube trailer filling bay', tags: ['PI-605', 'TI-606', 'XI-607', 'FI-605'], sel: { k: 'ctl', id: 'FIC-605' } },
      { id: 'FC-610', t: 'bld', x: -228, z: 42, w: 18, d: 9, h: 5, col: 0xdbe3dc, label: 'Fuel cell peaker FC-610 (10 MW)', tags: ['JI-610', 'FI-611', 'TI-612'], sel: { k: 'ctl', id: 'JIC-610' } },
      { id: 'K-609', t: 'pump', x: -252, z: 96, p: 'K-609', label: 'Trailer fill precooler K-609', tags: ['TI-608'] },
      { id: 'PIG-601', t: 'drum', x: -318, z: 96, r: 1.0, len: 10, label: 'Pipeline export metering and pig launcher', tags: ['FI-601', 'PI-604'], sel: { k: 'ctl', id: 'FIC-601' } },
    ],
  };

  // ================= 7. UTILITIES =================
  const UTL = {
    id: 'utl', tab: 'Utilities', name: 'Water, cooling, nitrogen and oxygen', short: 'UTL', hue: '#5f8fa8', pad: [-205, -70, 110, 90],
    blurb: 'Electrolysis eats about 9 kg of ultra-pure water per kg of hydrogen: reverse osmosis and electro-deionisation turn river water into 0.06 µS/cm demin water. The cooling tower rejects the 20-25 % of input power that becomes heat. Nitrogen purges hydrogen out of equipment before anyone opens it, and the eight tonnes of oxygen made with every tonne of hydrogen are either vented or compressed and sold.',
    kpis: ['LI-705', 'AI-704', 'TI-708', 'JI-711', 'FI-718', 'XI-722'],
    pens: ['AI-704', 'AI-706', 'LI-705', 'TI-708', 'FI-710', 'AI-719'],
    init(S, o) {
      const { T, V, P, C, F } = mk('utl');
      S.u.utl = { edi: true, ro: o.roFoul ?? 0, roRate: 0, div: false, cwF: 1, dmOK: 1, wb: o.wb ?? 16, n2ppm: 0, pgReq: !!o.purge, h2pg: 100, pgP: 28, permit: false, kTank: 0.06, bop: 2, o2s: 0 };
      T('FI-701', { desc: 'RO/EDI demin production', eu: 'm³/h', hi: 80, v: 34 });
      T('AI-702', { desc: 'RO permeate conductivity', eu: 'µS/cm', hi: 50, dec: 1, v: 4.5, alm: { h: 15 } });
      T('PI-703', { desc: 'RO feed pressure', eu: 'bar', hi: 25, dec: 1, v: 11, alm: { h: 16 } });
      T('AI-704', { desc: 'EDI product conductivity', eu: 'µS/cm', hi: 10, dec: 3, v: 0.06, alm: { h: 0.2, hh: 1.0 } });
      T('LI-705', { desc: 'Demin water tank level (200 m³)', eu: '%', v: o.dmL ?? 62, alm: { l: 25, ll: 10, h: 85, hh: 90 } });
      T('AI-706', { desc: 'Demin tank conductivity', eu: 'µS/cm', hi: 5, dec: 3, v: 0.06, alm: { h: 0.3, hh: 1.0 } });
      T('FI-707', { desc: 'Demin water to the electrolysers', eu: 'm³/h', hi: 80, v: 32 });
      T('TI-708', { desc: 'Cooling water supply temperature', eu: '°C', hi: 50, v: 24, alm: { h: 29, hh: 32 } });
      T('TI-709', { desc: 'Cooling water return temperature', eu: '°C', hi: 60, v: 32 });
      T('FI-710', { desc: 'Cooling water circulation', eu: 'm³/h', hi: 9000, dec: 0, v: 6000, alm: { l: 4000 } });
      T('JI-711', { desc: 'Heat rejected to cooling water', eu: 'MW', hi: 100, v: 50 });
      T('XI-712', { desc: 'Ambient wet-bulb temperature', eu: '°C', lo: -10, hi: 35, v: o.wb ?? 16 });
      T('FI-713', { desc: 'Cooling tower make-up water', eu: 'm³/h', hi: 200, v: 100 });
      T('PI-714', { desc: 'Nitrogen header pressure', eu: 'barg', hi: 12, v: 8, alm: { l: 6 } });
      T('LI-715', { desc: 'Liquid nitrogen tank level', eu: '%', v: o.lin ?? 72, alm: { l: 20 } });
      T('AI-716', { desc: 'Hydrogen in K-501A (purge analyser)', eu: '%', hi: 100, dec: 2, v: 100 });
      T('FI-717', { desc: 'Nitrogen purge flow', eu: 'Nm³/h', hi: 500, dec: 0, v: 0 });
      T('FI-718', { desc: 'Oxygen produced', eu: 'kg/h', hi: 40000, dec: 0, v: 28000 });
      T('AI-719', { desc: 'Hydrogen in the oxygen header', eu: '%', hi: 3, dec: 2, v: 0.2, alm: { h: 0.4, hh: 1.0 } });
      T('FI-720', { desc: 'Oxygen compressed and sold', eu: 'kg/h', hi: 30000, dec: 0, v: 15000 });
      T('FI-721', { desc: 'Oxygen vented', eu: 'kg/h', hi: 40000, dec: 0, v: 13000 });
      T('XI-722', { desc: 'Site water use per kg of hydrogen', eu: 'L/kg', hi: 80, dec: 1, v: 40 });
      V('FV-701', { desc: 'RO/EDI production rate', pos: 55 });
      V('SV-708', { desc: 'Cooling tower fan speed', pos: 70, stroke: 20 });
      V('FV-717', { desc: 'Nitrogen purge valve', pos: 0 });
      V('FV-720', { desc: 'Oxygen compressor load', pos: 55 });
      P('P-701A', { desc: 'RO high-pressure pump A', rated: 120, run: true, partner: 'P-701B' });
      P('P-701B', { desc: 'RO high-pressure pump B', rated: 120, partner: 'P-701A', auto: true });
      P('P-702A', { desc: 'Demin supply pump A', rated: 40, run: true, partner: 'P-702B' });
      P('P-702B', { desc: 'Demin supply pump B', rated: 40, partner: 'P-702A', auto: true });
      P('P-710A', { desc: 'Cooling water pump A', rated: 420, run: true, partner: 'P-710B' });
      P('P-710B', { desc: 'Cooling water pump B', rated: 420, partner: 'P-710A', auto: true });
      P('K-720', { desc: 'Oxygen compressor', rated: 300, run: o.o2sale ?? true, kind: 'comp' });
      S.pmp['K-720'].permit = () => g('AI-719') > 0.4 ? 'Start permissive: hydrogen in oxygen must be below 0.4 %.' : null;
      S.pmp['P-701A'].permit = S.pmp['P-701B'].permit = () => g('LI-705') > 90 ? 'Start permissive: demin tank must be below 90 %.' : null;
      S.pmp['P-702A'].permit = S.pmp['P-702B'].permit = () => g('LI-705') < 10 ? 'Start permissive: demin tank must be above 10 %.' : null;
      C('LIC-705', { desc: 'Demin tank level (RO/EDI production)', pv: 'LI-705', out: 'FV-701', sp: 62, kp: 30, ti: 1800, op: 55 });
      C('TIC-708', { desc: 'Cooling water supply temperature (tower fans)', pv: 'TI-708', out: 'SV-708', sp: 24, hi: 50, kp: 4, ti: 120, dir: -1, op: 70 });
      C('FIC-717', { desc: 'Nitrogen purge flow', pv: 'FI-717', out: 'FV-717', sp: 0, hi: 500, kp: 0.3, ti: 5, op: 0, mode: 'MAN' });
      C('FIC-720', { drv: ['K-720'], desc: 'Oxygen sales flow', pv: 'FI-720', out: 'FV-720', sp: o.o2Sp ?? 15000, hi: 30000, kp: 0.3, ti: 8, op: 55 });
      F('utl-edi', { at: 'RO-701', label: 'Reset the EDI stacks and the diversion valve', dur: 300, act: S => { const u = S.u.utl; u.divFail = false; if (!u.edi) { u.edi = true; PL.clearAlm('EDI.TRIP'); return 'EDI rectifier had tripped on a low-flow interlock while the RO was cleaning. Flushed the concentrate loop and reset the power supply: product conductivity coming back to 0.06 µS/cm.'; } return 'EDI stacks all running, current and voltage normal.'; } });
      F('utl-ro', { at: 'RO-701', label: 'Clean the RO membranes (CIP)', dur: 540, act: S => { const u = S.u.utl; const was = u.ro > 0.3; u.ro = 0.05; u.roRate = 0; return was ? 'Clean-in-place done: acid then caustic wash. Feed pressure and permeate conductivity are back near new.' : 'CIP done; the membranes were only lightly fouled.'; } });
      F('utl-p710', { at: 'P-710', label: 'Check cooling water pumps P-710A/B', dur: 120, act: S => S.pmp['P-710A'].fault ? (S.pmp['P-710A'].fault = false, 'P-710A tripped on a motor earth fault: the terminal box had flooded in the rain. Dried and re-sealed it, insulation test OK: reset and restart.') : 'Both cooling water pumps sound fine.' });
      F('utl-o2', { at: 'K-720', label: 'Check the oxygen compressor', dur: 120, act: S => `K-720: ${S.pmp['K-720'].run ? 'running smoothly, oil-free labyrinth seals cool' : 'stopped'}. Header analyser reads ${g('AI-719').toFixed(2)} % hydrogen in oxygen; the customer accepts up to 0.4 %.` });
      reg(S, UTL);
    },
    step(S, dt) {
      const u = S.u.utl;
      // ---- RO + EDI
      if (u.roRate) u.ro = Math.min(1, u.ro + u.roRate * dt);
      if (g('LI-705') > 90) ['P-701A', 'P-701B'].forEach(k => { if (S.pmp[k].run) { S.pmp[k].run = false; PL.log('sys', `${k} stopped: demin tank above 90 %. Start it again by hand.`); } });
      if (g('LI-705') < 10) ['P-702A', 'P-702B'].forEach(k => S.pmp[k].run && PL.tripPump(k, 'demin tank level low-low'));
      const roRun = nrun(S, 'P-701A', 'P-701B') > 0;
      const prod = roRun ? 60 * pos(S, 'FV-701') * (1 - 0.35 * u.ro) : 0;
      st('FI-701', lag(g('FI-701'), prod, 5, dt));
      st('AI-702', lag(g('AI-702'), 4 + 9 * u.ro, 60, dt)); st('PI-703', lag(g('PI-703'), roRun ? 9 + 4 * pos(S, 'FV-701') + 6 * u.ro : 0, 10, dt));
      S.pmp['P-701A'].load = S.pmp['P-701B'].load = pos(S, 'FV-701');
      st('AI-704', lag(g('AI-704'), u.edi ? 0.055 + 0.002 * g('AI-702') : 0.9 * g('AI-702'), 30, dt));
      if (!u.div && !u.divFail && g('AI-704') > 0.5) { u.div = true; PL.log('sys', 'EDI product above 0.5 µS/cm: diverted to drain to protect the demin tank.'); }
      const toTank = u.div ? 0 : g('FI-701');
      // ---- demin tank (600 m³)
      const dpOK = nrun(S, 'P-702A', 'P-702B') > 0 && g('LI-705') > 3; u.dmOK = dpOK ? 1 : 0;
      const dem = ((S.u.pem ? g('FI-211') : 0) + (S.u.awe ? g('FI-316') : 0)) / 1000;
      st('FI-707', dem); S.pmp['P-702A'].load = S.pmp['P-702B'].load = dem / 40;
      const vol = Math.max(5, g('LI-705') * 2);
      st('LI-705', clamp(g('LI-705') + (toTank - dem) / 200 * 100 / 3600 * dt, 0, 100));
      u.kTank += (toTank * (g('AI-704') - u.kTank) / vol + 0.004 / 3600 * 0) * dt / 3600; st('AI-706', u.kTank);
      // ---- cooling water: tower effectiveness with fan speed (NTU ~ air flow), wet bulb sets the floor
      const np = nrun(S, 'P-710A', 'P-710B');
      st('FI-710', lag(g('FI-710'), np ? 6000 + (np === 2 ? 900 : 0) : 0, 4, dt)); u.cwF = g('FI-710') / 6000;
      S.pmp['P-710A'].load = S.pmp['P-710B'].load = np ? 0.9 / np * (np === 2 ? 1.1 : 1) : 0;
      st('XI-712', lag(g('XI-712'), u.wb, 600, dt));
      const Q = ((S.u.pem ? S.u.pem.qcool : 0) + (S.u.awe ? S.u.awe.qcool : 0)) / 1000 + g('JI-505') * 0.92 + (g('JI-203') + g('JI-303')) * 0.036 + 0.8 + g('JI-610') * 0.9;
      st('JI-711', Q);
      const Ccw = Math.max(50, g('FI-710') * 1000 / 3600 * 4.18), R = Q * 1000 / Ccw;
      const fan = pos(S, 'SV-708'), ntu = 0.9 * Math.pow(0.25 + 0.75 * fan, 0.7), eps = 1 - Math.exp(-ntu);
      st('TI-708', lag(g('TI-708'), np ? g('XI-712') + R * (1 - eps) / eps : g('TI-708') + 0.0, 150, dt));
      st('TI-709', g('TI-708') + (np ? R : 0));
      const evap = Q * 1.5; st('FI-713', evap * 4 / 3);
      // ---- nitrogen and the K-501A purge (continuous dilution: H2 = 100·exp(−V_N2 / V_equip))
      const cm = S.u.cmp, iso = cm && cm.iso, dep = cm && cm.dep;
      if (!iso) S.vlv['FV-717'].force = 0; else S.vlv['FV-717'].force = null;
      st('FI-717', lag(g('FI-717'), 450 * pos(S, 'FV-717'), 2, dt));
      if (iso && dep) { u.pgP = lag(u.pgP, 0.2, 15, dt); u.h2pg *= Math.exp(-g('FI-717') / 3600 * dt / 22); }
      st('AI-716', iso ? u.h2pg : 100);
      const lin = Math.max(0, g('FI-717') - 120) * 1.25 / 30000 * 100 / 3600 * dt; st('LI-715', Math.max(0, g('LI-715') - lin));
      st('PI-714', lag(g('PI-714'), g('LI-715') > 1 || g('FI-717') < 120 ? 8 - g('FI-717') / 450 * 0.6 : 4, 5, dt));
      // ---- oxygen: blend of both blocks; sold only when hydrogen-in-oxygen is safely low
      const op = S.u.pem ? S.u.pem.o2 : 0, oa = S.u.awe ? S.u.awe.o2out : 0, ot = op + oa;
      st('FI-718', ot);
      const xh = ot > 10 ? ((S.u.pem && S.u.pem.i > 0.04 ? g('AI-206') : 0) * op + (S.u.awe && S.u.awe.i > 0.02 ? g('AI-307') : 0) * oa) / ot : 0.05;
      st('AI-719', lag(g('AI-719'), xh, 10, dt));
      const K = S.pmp['K-720'];
      if (K.run && g('AI-719') >= 1.0) PL.tripPump('K-720', 'hydrogen in oxygen high-high');
      const sale = K.run ? Math.min(ot, 30000 * pos(S, 'FV-720')) : 0;
      st('FI-720', lag(g('FI-720'), sale, 3, dt)); st('FI-721', Math.max(0, ot - g('FI-720')));
      K.load = g('FI-720') / 30000;
      const pwO2 = 3 * X.compPower(g('FI-720') / 3600, 30, Math.pow(12.5, 1 / 3), 32, 1.4, 0.75) / 0.95;
      // ---- site KPIs
      const h2p = S.u.gtu ? S.u.gtu.prod : 0;
      st('FI-H2', lag(g('FI-H2'), h2p, 5, dt));
      const sec = h2p > 100 ? g('JI-108') * 1000 / h2p : 0;
      st('XI-SEC', h2p > 100 ? clamp(g('XI-SEC') > 1 ? lag(g('XI-SEC'), sec, 10, dt) : sec, 40, 90) : 0);
      st('XI-EFF', g('XI-SEC') > 1 ? LHV / g('XI-SEC') * 100 : 0);
      const hs = g('FI-204') + g('FI-304'); st('XI-STK', hs > 50 ? (g('JI-203') + g('JI-303')) * 1000 / hs : 0);
      st('XI-722', h2p > 100 ? Math.min(80, lag(g('XI-722'), (toTank / 0.75 + g('FI-713')) * 1000 / h2p, 30, dt)) : 0);
      u.bop = (roRun ? 0.2 * pos(S, 'FV-701') + 0.08 : 0) + 0.04 * nrun(S, 'P-702A', 'P-702B') + 0.55 * np + 0.75 * fan ** 3 + pwO2 / 1000 + 0.12 + 0.9;
      // ---- balance: water + oxygen (kg/h)
      const raw = toTank / 0.75 * 1000 + (u.div ? g('FI-701') / 0.75 * 1000 : 0);
      PL.bal('utl', 'in', 'Raw water to RO', raw, 0); PL.bal('utl', 'in', 'Cooling tower make-up FI-713', g('FI-713') * 1000, 0); PL.bal('utl', 'in', 'Oxygen from electrolysers', ot, 0); PL.bal('utl', 'in', 'Heat from users', 0, Q * 1000);
      PL.bal('utl', 'out', 'RO reject + EDI concentrate', raw - g('FI-701') * 1000 + (u.div ? g('FI-701') * 1000 : 0), 0); PL.bal('utl', 'out', 'Demin to electrolysers FI-707', dem * 1000, 0);
      PL.bal('utl', 'out', 'Tower evaporation + blowdown', g('FI-713') * 1000, Q * 1000); PL.bal('utl', 'out', 'Oxygen sold FI-720', g('FI-720'), 0); PL.bal('utl', 'out', 'Oxygen vented FI-721', g('FI-721'), 0);
      PL.balAcc('utl', (toTank - dem) * 1000 + (ot - g('FI-720') - g('FI-721')), 0);
    },
    eqActions: {
      'N2-714': [
        { label: 'Issue the K-501A maintenance permit', fn: S => { const u = S.u.utl, cm = S.u.cmp; if (u.permit) return 'The permit is already issued.'; if (!cm.iso) return 'K-501A is not isolated.'; if (!cm.dep) return 'K-501A is not depressurised.'; if (u.h2pg >= 1) return `Gas test fails: ${u.h2pg.toFixed(1)} % hydrogen in K-501A. Keep purging until below 1 %.`; if (g('FI-717') > 20) return 'Stop the nitrogen purge flow before handing over.'; u.permit = true; PL.log('op', 'Maintenance permit issued for K-501A: isolated, depressurised, purged, gas test < 1 % H₂.'); return `Gas test passed (${u.h2pg.toFixed(2)} % H₂). Permit issued: the fitters may open K-501A.`; } },
      ],
      'T-705': [
        { label: 'Divert EDI product to drain', fn: S => { const u = S.u.utl; if (u.div) return 'EDI product is already going to drain.'; u.div = true; PL.log('op', 'EDI product diverted to drain by the operator.'); return 'EDI product diverted to drain: no more water into T-705 until you return it. Watch the tank level.'; } },
        { label: 'Return EDI water to the tank (end diversion)', fn: S => { const u = S.u.utl; if (!u.div) return 'EDI water is going to the tank.'; if (g('AI-704') > 0.2) return 'EDI product still above 0.2 µS/cm.'; u.div = false; u.divFail = false; PL.log('op', 'EDI product back to the demin tank.'); return 'EDI product back to the demin tank.'; } },
      ],
    },
    faults: [
      { id: 'utl-edi', label: 'EDI trips and the off-spec diversion valve fails to move', apply: S => { S.u.utl.edi = false; S.u.utl.divFail = true; PL.raise('EDI.TRIP', 'EDI stacks tripped: product conductivity rising', 2, { unit: 'utl' }); } },
      { id: 'utl-cw', label: 'Cooling water pump A trips, standby fails to start', apply: S => { S.pmp['P-710A'].fault = true; S.pmp['P-710B'].auto = false; PL.tripPump('P-710A', 'motor earth fault'); } },
      { id: 'utl-ro', label: 'RO membranes fouling fast (algal bloom in the river)', apply: S => { S.u.utl.roRate = 1 / 1200; } },
      { id: 'utl-heat', label: 'Hot, humid afternoon (wet bulb 24 °C)', apply: S => { S.u.utl.wb = 24; } },
    ],
    g: [
      ['t', 20, 30, 'River water', 12], ['L', '20,60 120,60', 'w', 'FI-701'], ['pump', 140, 60, 'P-701A'], ['pump', 140, 130, 'P-701B'], ['L', '100,60 100,130 125,130', 'w'], ['L', '155,130 190,130 190,60', 'w'], ['L', '155,60 220,60', 'w', 'FI-701'],
      ['tank', 220, 30, 90, 70, null, 'RO-701'], ['L', '310,60 380,60', 'w', 'FI-701'], ['tank', 380, 30, 70, 70, null, 'EDI'], ['v', 220, 110, 'AI-702'], ['v', 220, 154, 'PI-703'], ['v', 360, 110, 'AI-704'], ['v', 20, 170, 'FI-701'],
      ['L', '450,60 520,60 520,90', 'w', 'FI-701'], ['cv', 480, 60, 'FV-701', 'b'], ['c', 560, 16, 'LIC-705'], ['tank', 490, 90, 90, 120, 'LI-705', 'T-705'], ['v', 600, 90, 'LI-705'], ['v', 600, 136, 'AI-706'],
      ['L', '535,210 535,240 700,240', 'w', 'FI-707'], ['pump', 620, 240, 'P-702A'], ['pump', 620, 310, 'P-702B'], ['L', '580,240 580,310 605,310', 'w', 'P-702B'], ['L', '635,310 660,310 660,240', 'w', 'P-702B'], ['L', '700,240 940,240 940,220', 'w', 'FI-707'], ['go', 940, 178, 'pem', 'To electrolysers'], ['v', 760, 196, 'FI-707'],
      ['t', 20, 290, 'Cooling water', 12], ['L', '40,320 340,320', 'n', 'FI-710'], ['pump', 120, 320, 'P-710A'], ['pump', 120, 390, 'P-710B'], ['L', '80,320 80,390 105,390', 'n'], ['L', '135,390 170,390 170,320', 'n'],
      ['tank', 40, 440, 200, 70, null, 'CT-708'], ['t', 60, 492, 'Cooling tower: 3 cells', 11], ['L', '340,320 340,480 240,480', 'n', 'FI-710'], ['t', 350, 312, 'to PEM, alkaline, compressor and gas coolers', 11],
      ['v', 200, 280, 'TI-708'], ['v', 360, 360, 'TI-709'], ['v', 360, 404, 'FI-710'], ['v', 360, 448, 'JI-711'], ['c', 200, 500, 'TIC-708'], ['v', 20, 512, 'XI-712'],
      ['t', 466, 330, 'Nitrogen', 12], ['col', 530, 320, 40, 120, 'N2-714'], ['L', '570,380 700,380', 's', 'FI-717'], ['cv', 630, 380, 'FV-717'], ['ar', 702, 380, 'r'], ['t', 646, 402, 'Purge K-501A', 11], ['c', 576, 410, 'FIC-717'], ['v', 580, 470, 'AI-716'], ['v', 720, 466, 'PI-714'], ['v', 720, 420, 'LI-715'],
      ['go', 860, 300, 'awe', 'O₂ from stacks'], ['L', '860,314 860,350 800,350', 'r', 'FI-718'], ['comp', 776, 350, 'K-720'], ['L', '752,350 700,350 700,300', 'r', 'FI-720'], ['t', 690, 292, 'O₂ sale', 11],
      ['L', '860,350 960,350 960,420', 'r', 'FI-721'], ['ar', 960, 422, 'd'], ['t', 900, 440, 'O₂ vent', 11], ['v', 860, 466, 'FI-718'], ['v', 864, 516, 'AI-719'], ['c', 720, 510, 'FIC-720'], ['v', 860, 380, 'FI-721'],
    ],
    m: [
      { id: 'RO-701', t: 'bld', x: -240, z: -98, w: 26, d: 12, h: 7, col: 0xdfe4e8, label: 'RO and EDI water treatment RO-701', tags: ['FI-701', 'AI-702', 'AI-704', 'PI-703'] },
      { id: 'T-705', t: 'tank', x: -176, z: -98, r: 7, h: 12, lvl: 'LI-705', label: 'Demin water tank T-705', tags: ['LI-705', 'AI-706'], sel: { k: 'ctl', id: 'LIC-705' } },
      { id: 'CT-708', t: 'cooler', x: -212, z: -44, w: 34, d: 14, label: 'Cooling tower CT-708 (3 cells)', tags: ['TI-708', 'TI-709', 'JI-711'], sel: { k: 'ctl', id: 'TIC-708' } },
      { id: 'P-710', t: 'pump', x: -252, z: -60, p: 'P-710A', p2: 'P-710B', label: 'Cooling water pumps P-710A/B', tags: ['FI-710'] },
      { id: 'N2-714', t: 'col', x: -160, z: -40, r: 1.8, h: 11, label: 'Nitrogen: PSA generator and liquid N₂ tank', tags: ['PI-714', 'LI-715', 'AI-716', 'FI-717'], sel: { k: 'ctl', id: 'FIC-717' } },
      { id: 'K-720', t: 'pump', x: -170, z: -70, p: 'K-720', label: 'Oxygen compressor K-720', tags: ['FI-720', 'AI-719', 'FI-718'], sel: { k: 'ctl', id: 'FIC-720' } },
      { id: 'ST-721', t: 'stack', x: -152, z: -112, r: 1.2, h: 26, label: 'Oxygen vent stack ST-721', tags: ['FI-721'] },
    ],
  };
  // site KPI tags (computed in the utilities step, shown on the overview)
  const siteTags = S => {
    PL.tag('FI-H2', { unit: 'all', desc: 'Hydrogen product (dry, to compressors)', eu: 'kg/h', hi: 5000, dec: 0, v: 3500 });
    PL.tag('XI-SEC', { unit: 'all', desc: 'System specific energy', eu: 'kWh/kg', lo: 40, hi: 90, dec: 1, v: 58 });
    PL.tag('XI-EFF', { unit: 'all', desc: 'System efficiency (LHV)', eu: '%', dec: 1, v: 57 });
    PL.tag('XI-STK', { unit: 'all', desc: 'Stack specific energy (both blocks)', eu: 'kWh/kg', lo: 40, hi: 80, dec: 1, v: 52 });
  };
  const utlInit = UTL.init; UTL.init = (S, o) => { utlInit(S, o); siteTags(S); };

  PL.UNITS.push(PWR, PEM, AWE, GTU, CMP, STO, UTL);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -20, z: -150, w: 30, d: 18, h: 9, col: 0xe8e2d4, label: 'Control room' };
  PL.H2 = { vPEM, vAWE, etaAWE, zP };
  PL.MAP = {
    id: 'h2', name: 'Saltmarsh Hydrogen Hub', allUnit: 'utl',
    history: {
      steps: [{ bump: ['TIC-205', -2] }, { bump: ['FIC-601', -300], wait: 260 }, { bump: ['TIC-708', 1], wait: 240 }, { undo: true, wait: 400 }],
      log: [[-1100, 'op', 'Night shift: TIC-205 PEM stack temperature SP lowered 2 °C during a cooling water check'], [-950, 'radio', 'Field: electrolyser hall walk-round done, no hydrogen detector alarms, CVM normal'], [-840, 'op', 'Night shift: FIC-601 pipeline nomination cut 300 kg/h at the pipeline operator\'s request'], [-700, 'op', 'Night shift: TIC-708 cooling water SP up 1 °C to save fan power'], [-500, 'op', 'Night shift: setpoints back to normal, battery at 55 %']],
    },
    ovsum: [['FI-H2', 'Hydrogen made'], ['XI-SEC', 'Specific energy'], ['XI-EFF', 'Efficiency (LHV)'], ['XI-112', 'Renewable share']],
    ovpens: ['JI-103', 'JI-108', 'JI-106', 'FI-H2', 'XI-SEC', 'AI-206', 'PI-501'],
    ovlabel: { 'JI-103': 'Renewable power', 'FI-204': 'PEM hydrogen', 'FI-304': 'Alkaline hydrogen', 'FI-411': 'Dry product', 'FI-503': 'Compressed H₂', 'FI-601': 'Pipeline injection', 'LI-705': 'Demin tank', 'AI-206': 'H₂ in oxygen', 'AI-307': 'H₂ in oxygen', 'PI-501': 'Suction header', 'PI-502': '70 barg header', 'JI-505': 'Compression power', 'AI-704': 'EDI conductivity', 'TI-708': 'Cooling water supply', 'JI-711': 'Heat to cooling water', 'TI-512': 'K-501A stage 2 outlet' },
    tdef: { charts: [['JI-101', 'JI-102', 'JI-104', 'JI-106', 'JI-108'], ['II-201', 'EI-202', 'AI-206', 'TI-205', 'XI-214'], ['AI-307', 'LDI-312', 'PDI-314', 'AI-402', 'TI-404'], ['PI-501', 'PI-502', 'FI-601', 'PI-601', 'TI-606']], stars: ['FI-H2', 'XI-SEC', 'XI-EFF', 'XI-112', 'JI-106', 'XI-105', 'AI-206', 'AI-307', 'LDI-312', 'AI-407', 'PI-501', 'PI-601'] },
  };
})();
