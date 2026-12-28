/* Operator Arena · Skerry Deep Alpha: an offshore drilling and production platform in 140 m of water.
   One rig drills a new well while six producing wells feed the topsides process. The well-control model is the heart of it:
   bottom-hole pressure from mud weight, friction and choke back-pressure against a hidden formation pressure, gas influx,
   gas migration and expansion, shut-in pressures, kill-weight mud displacement and the casing shoe limit. */
(() => {
  const { clamp, lag } = PL;
  const mk = u => ({
    T: (id, o) => PL.tag(id, Object.assign({ unit: u }, o)),
    V: (id, o) => PL.valve(id, Object.assign({ unit: u }, o)),
    P: (id, o) => PL.pump(id, Object.assign({ unit: u }, o)),
    C: (id, o) => PL.ctl(id, Object.assign({ unit: u }, o)),
    F: (id, o) => PL.field(id, Object.assign({ unit: u }, o)),
  });
  const g = id => PL.get(id), st = (id, v) => PL.set(id, v);
  const pos = (S, id) => S.vlv[id].pos / 100;
  const vf = id => (PL.vf ? PL.vf(id) : PL.S.vlv[id].pos / 100);
  const nrun = (S, ...ids) => ids.filter(i => S.pmp[i] && S.pmp[i].run).length;
  const reg = (S, u) => u.m.forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));
  const GR = 0.0981; // bar per metre per sg
  const SHOE = 3200, FRAC = 1.78, CA = 0.032; // casing shoe TVD (m), fracture gradient at the shoe (sg), annular capacity (m³/m)

  /* The hurricane plan. S.u.utl.hur exists only in the assignment that uses it (startHurricane): the weather follows a fixed curve,
     and the drill floor, the BOP and the helideck get the jobs that belong to it. All plain data, so a shift survives a reload (the save skips the names c and h, so no key is called that). */
  const HUR = {
    LIMIT: 50, CIRC: 300, HANG: 240, FLY: 240, LASH: 1400, // knots, and seconds of plant time (LASH: when the deck crew is done, see crew in calls.js)
    GRP: { a: ['non-essential crew', 52, 'three flights'], b: ['drill crew', 26, 'two flights'], z: ['last crew', 18, 'one flight'] },
    CURVE: [[0, 24, 2.4], [900, 33, 3.4], [1500, 40, 4.3], [1700, 42.5, 4.7], [2550, 50, 6.2], [3000, 60, 8], [3500, 100, 12]], // time, wind, waves
    at(t) { const C = HUR.CURVE; let k = 1; while (k < C.length - 1 && t > C[k][0]) k++; const a = C[k - 1], b = C[k], f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; },
    min: s => { const m = Math.max(1, Math.ceil(s / 60)); return m + (m > 1 ? ' minutes' : ' minute'); },
    left: t => Math.max(0, Math.round((2550 - t) / 60)), // minutes until the wind stops the flights
    no(text) { PL.log('sys', text); return text; },
    open(S) { // what still stands in the way of the last flight, in the order of the work
      const h = S.u.utl.hur, out = [];
      if (h.left.a) out.push('the non-essential crew is still on board'); if (h.left.b) out.push('the drill crew is still on board');
      const lvl = g('LI-402') - S.u.sep.ltOff, shut = S.vlv['HV-400'].pos < 1;
      if (!shut) out.push('the wells are still open. Close HV-400 in steps, down to 0 %');
      if (S.pmp['K-501'].run) out.push('the gas compressor K-501 is still running. Stop it, the wells are the only thing that feeds it');
      if (lvl >= 20) out.push(`the separator V-401 still holds ${lvl.toFixed(0)} % oil. ${shut && g('PI-401') < 20 ? 'There is not enough pressure left to push it out. Open HV-400 to 15 % until PI-401 is above 30 barg, then close it again and drain' : 'Open LV-402 with LIC-402 in MAN at about 35 % until LI-402 is below 20 %'}`);
      if (g('LI-601') >= 20) out.push(`the surge drum V-601 still holds ${g('LI-601').toFixed(0)} %. ${['P-601A', 'P-601B'].some(k => S.pmp[k].run) ? 'Put LIC-601 in MAN at about 35 % and pump it below 20 %' : 'Start P-601A, put LIC-601 in MAN at about 35 % and pump it below 20 %'}`);
      if (['P-601A', 'P-601B'].some(k => S.pmp[k].run)) out.push('an oil export pump is still running. Stop it, the drum is empty enough');
      if (!h.lash) out.push(`the deck crew is still tying down loose gear, about ${HUR.min(HUR.LASH - S.t)} to go`); return out;
    },
    fly(S, k) {
      const h = S.u.utl.hur, [who, n, by] = HUR.GRP[k];
      if (h.wind >= HUR.LIMIT) return HUR.no(`Flight refused: ${h.wind.toFixed(0)} knots on the deck, the limit is ${HUR.LIMIT}. Nobody can leave any more.`);
      if (h.f) return HUR.no(`Flight refused: the helicopter is busy with the ${HUR.GRP[h.f.k][0]}. About ${HUR.min(h.f.t0 + HUR.FLY - S.t)} to go.`);
      if (k === 'b' && !((h.pk || h.cut) && S.vlv['XV-303'].pos < 5)) return HUR.no(`Flight refused: the well is not secured. ${h.pk ? 'Close the blind rams over the storm packer first, under BOP controls on the Well control drawing.' : h.hang != null ? `The storm packer is set in about ${HUR.min(h.hang + HUR.HANG - S.t)}, then close the blind rams.` : 'On the Drilling drawing: pick up, circulate clean, stop the mud pumps and set the storm packer. Then close the blind rams.'}`);
      if (k === 'z') { const o = HUR.open(S); if (o.length) return HUR.no(`Flight refused: ${o[0]}.${o.length > 1 ? ` After that ${o.length - 1} more on the list.` : ''}`); }
      h.f = { k, t0: S.t, come: h.away }; h.away = false; PL.log('op', `Helicopter called for the ${who}: ${n} people, ${by}.`); return `The ${who} is on the way to the helideck: ${n} people, ${by}, gone in about four minutes.`;
    },
    step(S, dt) {
      const u = S.u.utl, h = u.hur; let [w, wv] = HUR.at(S.t);
      if (h.gone != null) { const k = clamp((S.t - h.gone - 20) / 130, 0, 1); w += (112 - w) * k; wv += (13.5 - wv) * k; } // nobody left: the clock runs on to the storm itself
      h.wind = lag(h.wind, w, 5, dt); u.wave = lag(u.wave, wv, 10, dt); u.wind = h.wind + Math.sin(S.t * 0.07) * 0.6;
      // the well: cuttings out, string hung off, packer set
      if (g('WI-102') < 2 && g('SI-101') < 10 && g('FI-201') > 500 && !h.hang && !h.pk) h.circ = Math.min(HUR.CIRC, h.circ + dt * Math.min(1, g('FI-201') / 2000));
      if (h.hang != null && !h.pk && S.t >= h.hang + HUR.HANG) { h.pk = true; PL.log('radio', 'String hung off below the wellhead, storm packer set above it and pressure tested. The pipe above it is out of the BOP, so the blind rams can close.', 'Driller'); }
      { const q = g('FI-201') < 100 && g('WI-102') < 2; if (!q) h.q0 = null; else h.q0 ??= S.t; if (q && !h.fc && !h.pk && !h.cut && S.t > h.q0 + 45 && g('XI-210') < 60 && g('XI-312') < 0.1) { h.fc = true; PL.log('radio', 'Flow check: the last mud from the lines has run back and the well is standing still. No kick.', 'Driller'); } }
      if (S.vlv['XV-303'].pos < 50 && !h.pk && !h.cut) { h.cut = true; PL.log('sys', 'The shear rams closed on the drill string and cut it. The well is shut, but four kilometres of pipe now have to be fished out.'); }
      HUR.plant(S, h);
      // people
      if (h.f) { const q = S.t - h.f.t0, [who, n] = HUR.GRP[h.f.k]; h.left[h.f.k] = Math.round(n * (1 - clamp((q - 50) / 100, 0, 1)));
        if (q >= HUR.FLY) { PL.log('radio', `The ${who} is in the air: ${n} people on their way to shore.`, 'Helideck'); if (h.f.k === 'z') { h.gone = S.t; PL.log('sys', 'Skerry Deep is empty. You now watch it from the control room on shore, over the emergency link. The evacuation and the shut-in are reported to the regulator.'); } h.away = true; h.f = null; } }
      const pob = h.left.a + h.left.b + h.left.z; st('XI-710', pob);
      if (h.gone == null) for (const [k, w0] of [[1, 40], [2, 46]]) if (h.news < k && h.wind >= w0) { h.news = k; PL.log('radio', `The track has not changed. ${h.wind.toFixed(0)} knots now, and about ${HUR.left(S.t)} minutes until the flights stop. ${pob} people still on board.`, 'Radio room'); }
      if (!h.gr && h.wind >= HUR.LIMIT && h.gone == null && !h.f) { h.gr = true; PL.log('radio', `${HUR.LIMIT} knots on the helideck: flights are stopped. ${pob} people have to ride it out in the living quarters.`, 'Helideck'); }
      if (!h.eye && (h.gone != null ? S.t > h.gone + 150 : S.t > 3480)) { h.eye = true; const o = [];
        if (!((h.pk || h.cut) && S.vlv['XV-303'].pos < 5)) o.push('The well has no closed barrier above it but the mud.'); if (S.vlv['HV-400'].pos > 1) o.push('The wells are still open on HV-400.');
        if (g('LI-402') - S.u.sep.ltOff >= 20 || g('LI-601') >= 20) o.push('There is still oil in the vessels that a broken line would spill.'); if (!h.lash) o.push('Loose gear is flying off the deck.');
        PL.log('radio', `The eye wall passes over Skerry Deep: ${g('WI-707').toFixed(0)} knots and ${g('XI-706').toFixed(1)} m waves. ${h.gone == null ? `${pob} people are sitting it out in the living quarters, and nobody can come for them. ` : 'Nobody is on board. '}${o.join(' ') || 'The well is tight, the vessels are drained and nothing is loose on deck.'}`, 'Shore'); }
    },
    plant(S, h) { // the shutdown side: low levels are the aim now, so their alarms are bypassed and the low-level switches end each job by themselves
      const hv = S.vlv['HV-400'], lv = S.vlv['LV-402'], lvl = g('LI-402') - S.u.sep.ltOff, shut = hv.pos < 1;
      h.hv = h.hv.filter(x => x[0] > S.t - 45); const hard = !S.u.sep.trip && Math.max(0, ...h.hv.map(x => x[1])) - hv.cmd > 30; if (!h.hv.length || S.t - h.hv[h.hv.length - 1][0] >= 3) h.hv.push([S.t, hv.cmd]); if (hard) { h.slam = S.t; h.hv = []; PL.log('radio', 'That was a hard stop on the wells. The flow lines jumped, and sand came loose. Next time in steps.', 'Wellhead watch'); }
      if (shut && !h.byp) { h.byp = true; PL.log('sys', 'Wells shut in. The low-level alarms on V-401 and V-601 are bypassed while you drain them.'); }
      S.tags['LI-402'].mute = h.byp && lvl < 40; S.tags['LI-601'].mute = h.byp && g('LI-601') < 40;
      if (shut && lvl < 6 && lv.force !== 0) { lv.force = 0; PL.log('sys', 'LV-402 closed by itself on low level, so no gas can follow the oil.'); } else if (lv.force === 0 && lvl > 12) lv.force = null;
      if (h.byp && g('LI-601') < 12) for (const k of ['P-601A', 'P-601B']) if (S.pmp[k].run) { S.pmp[k].run = false; PL.log('sys', `${k} stopped by itself on low level. V-601 is as empty as the pump can make it.`); }
      if (!h.sv && shut && lvl < 20) { h.sv = true; PL.log('radio', 'V-401 is drained. The safety valves in all six wells, deep below the sea bed, are closed and tested.', 'Wellhead watch'); }
    },
    stDF(S) { const h = S.u.utl && S.u.utl.hur; if (!h) return ''; return h.pk ? 'String hung off, storm packer set' : h.hang != null ? `Hanging off the string: ${HUR.min(h.hang + HUR.HANG - S.t)} to go` : g('WI-102') > 2 ? 'On bottom' : h.circ >= HUR.CIRC ? 'Hole clean, ready to hang off' : g('FI-201') > 500 ? `Circulating clean: ${HUR.min(HUR.CIRC - h.circ)} to go` : 'Off bottom, cuttings still in the hole'; },
    stBOP(S) { const h = S.u.utl && S.u.utl.hur; return !h ? '' : S.vlv['XV-303'].pos < 5 ? (h.cut ? 'Shear rams closed on cut pipe' : 'Blind rams closed over the packer') : h.pk ? 'Bore clear, ready for the blind rams' : 'Drill pipe across the BOP'; },
    stHELI(S) { const h = S.u.utl.hur, w = g('WI-707'); return !h ? (w >= HUR.LIMIT ? 'Too much wind to fly' : 'Flights on schedule') : h.gone != null ? 'Everybody is off' : h.f ? `Loading the ${HUR.GRP[h.f.k][0]}: ${HUR.min(h.f.t0 + HUR.FLY - S.t)} to go` : h.wind >= HUR.LIMIT ? 'Flights stopped: too much wind' : 'Helicopter ready'; },
  };
  const hur = S => S.u.utl && S.u.utl.hur;
  window.startHurricane = S => { S.u.utl.hur = { wind: 24, circ: 0, hang: null, pk: false, cut: false, lash: false, f: null, away: false, gone: null, gr: false, eye: false, news: 0, q0: null, fc: false, byp: false, sv: false, slam: null, hv: [], left: { a: 52, b: 26, z: 18 } }; S.tags['WI-707'].hi = 140; S.tags['XI-706'].hi = 16; };

  // ================= 1. DRILLING =================
  const DRL = {
    id: 'drl', tab: 'Drilling', name: 'Drill floor and derrick', short: 'DRL', hue: '#e0a526', pad: [25, -34, 60, 56],
    blurb: 'The derrick holds 185 tonnes of drill string. The top drive turns it, the autodriller lets it down onto the bit to set the weight on bit, and the bit cuts rock four kilometres below the sea floor. How fast you drill depends on weight, speed, the bit and how hard the mud presses on the rock.',
    kpis: ['ZI-104', 'RI-105', 'WI-102', 'SI-101', 'TI-106', 'HI-103'],
    pens: ['RI-105', 'WI-102', 'SI-101', 'TI-106', 'HI-103', 'ZI-104'],
    init(S, o) {
      const { T, V, C, F } = mk('drl');
      S.u.drl = { depth: o.depth ?? 3850, bit: o.bit ?? 1, sand: false, sandTop: 1e9, stick: 0, ss: 0, wash: 0 };
      T('ZI-104', { desc: 'Bit depth (measured)', eu: 'm', lo: 0, hi: 5000, dec: 1, v: S.u.drl.depth });
      T('RI-105', { desc: 'Rate of penetration', eu: 'm/h', hi: 60, dec: 1, v: 18 });
      T('WI-102', { desc: 'Weight on bit', eu: 't', hi: 40, dec: 1, v: 18, alm: { h: 32 } });
      T('HI-103', { desc: 'Hook load', eu: 't', hi: 250, dec: 0, v: 167, alm: { h: 215 } });
      T('SI-101', { desc: 'Top drive speed', eu: 'rpm', hi: 220, dec: 0, v: 140 });
      T('TI-106', { desc: 'Top drive torque', eu: 'kNm', hi: 60, dec: 1, v: 18, alm: { h: 38, hh: 46 } });
      T('XI-107', { desc: 'Bit condition (100 = new)', eu: '%', dec: 0, v: 100, alm: { l: 30 } });
      T('XI-108', { desc: 'Stick-slip severity', eu: '%', dec: 0, v: 5, alm: { h: 60 } });
      V('BV-102', { desc: 'Autodriller brake release', pos: 45, stroke: 3 });
      V('SV-101', { desc: 'Top drive speed command', pos: 64, stroke: 4 });
      C('WIC-102', { desc: 'Autodriller: weight on bit', pv: 'WI-102', out: 'BV-102', sp: 18, hi: 40, kp: 1.2, ti: 12, op: 45 });
      C('SIC-101', { desc: 'Top drive speed', pv: 'SI-101', out: 'SV-101', sp: 140, hi: 220, kp: 0.5, ti: 4, op: 64 });
      F('drl-floor', { at: 'DF', label: 'Ask the driller for a floor report', dur: 60, act: S => { const u = S.u.drl; return `Driller: on bottom at ${g('ZI-104').toFixed(0)} m, ${g('RI-105').toFixed(1)} m/h. ${u.stick > 0.3 ? 'Torque is surging and the string is winding up: classic stick-slip.' : 'Torque steady.'} ${u.sand ? 'Cuttings on the shaker changed to clean sand in the last stand.' : 'Cuttings are grey shale.'}`; } });
      F('drl-check', { at: 'DF', label: 'Flow check: stop and watch the well', dur: 120, act: S => { const q = S.u.wct; return q.qinf > 30 ? `Flow check POSITIVE: the well keeps flowing with the pumps off, about ${(q.qinf / 1000 * 60).toFixed(1)} m³/h. Shut it in now.` : 'Flow check negative: the well is static.'; } });
      reg(S, DRL);
    },
    step(S, dt) {
      const u = S.u.drl, w = S.u.wct, m = S.u.mud;
      const shut = w.shut;
      const pwr = S.u.utl ? !S.u.utl.tdShed : true;
      // top drive: speed follows the command, stops if power is shed or the pipe rams are closed on a rotating string
      const rpmT = pwr ? 220 * pos(S, 'SV-101') : 0; PL.needs('SIC-101', pwr, 'the generators dropped the top drive to save the platform');
      st('SI-101', lag(g('SI-101'), rpmT, 2, dt));
      if (shut && g('SI-101') > 10) PL.raise('BOP.ROT', 'Rotating with the BOP closed: element damage', 1, { unit: 'wct', crit: true }); else PL.clearAlm('BOP.ROT');
      // weight on bit: the brake lets the string down; off bottom when the brake is shut or the well is shut in
      const onB = !shut && pos(S, 'BV-102') > 0.03;
      const heave = S.u.utl ? S.u.utl.wave : 1.2;
      const wobT = onB ? 40 * pos(S, 'BV-102') + Math.sin(S.t * 0.9) * Math.max(0, heave - 2.5) * 1.6 : 0;
      st('WI-102', clamp(lag(g('WI-102'), wobT, 3, dt), 0, 45));
      // formation: normal pressured shale; the overpressured sand once the bit enters it
      w.pore = u.sand && u.depth > u.sandTop ? 1.62 : 1.45;
      // rate of penetration (a Bourgoyne-Young style relation): weight, speed, bit wear and differential pressure
      const wob = g('WI-102'), rpm = g('SI-101'), q = m.q;
      const clean = clamp(q / 2400, 0, 1);
      const dpEff = Math.exp(-6 * Math.max(-0.05, (w.ecd || 1.6) - w.pore));
      const rop = rpm > 20 && wob > 1 ? 45 * Math.pow(wob / 18, 1.05) * Math.pow(rpm / 140, 0.65) * (0.25 + 0.75 * u.bit) * dpEff * (0.35 + 0.65 * clean) * (w.pore > 1.5 ? 1.6 : 1) : 0;
      st('RI-105', lag(g('RI-105'), rop, 6, dt));
      u.depth += g('RI-105') / 3600 * dt; st('ZI-104', u.depth);
      u.bit = clamp(u.bit - (g('RI-105') / 3600 * dt) * (0.00045 + u.wash * 0.002) * (wob / 18), 0, 1); st('XI-107', u.bit * 100);
      // torque and stick-slip: high weight with low speed winds up the string
      const ssT = clamp((wob / 18) * (110 / Math.max(rpm, 20)) - 0.9 + u.stick, 0, 1.5);
      u.ss = lag(u.ss, ssT, 20, dt); st('XI-108', clamp(u.ss * 70, 0, 100));
      st('TI-106', lag(g('TI-106'), rpm > 5 ? 5 + 0.7 * wob * (1.2 - 0.2 * u.bit) + u.ss * 14 * Math.sin(S.t * 1.7) : 0, 1, dt));
      st('HI-103', lag(g('HI-103'), (hur(S) && hur(S).pk ? 52 : 185) - wob + (S.u.utl ? Math.sin(S.t * 0.5) * S.u.utl.wave * 0.6 : 0), 2, dt));
      const kw = rpm * g('TI-106') * 2 * Math.PI / 60; u.kw = kw;
    },
    eqActions: {
      DF: [{ label: 'Pick up off bottom and stop rotation (space out for shut-in)', fn: S => { S.ctl['WIC-102'].mode = 'MAN'; S.ctl['WIC-102'].op = 0; S.ctl['SIC-101'].mode = 'MAN'; S.ctl['SIC-101'].op = 0; PL.log('op', 'Driller picked up off bottom, top drive stopped, tool joint spaced out clear of the rams.'); return hur(S) ? 'Off bottom, rotation stopped. Keep the pumps on until the hole is clean.' : 'Off bottom, rotation stopped, tool joint spaced out. Now stop the pumps and close the BOP.'; } },
        { label: 'Hang off the drill string and set the storm packer', when: S => hur(S) && !hur(S).pk && hur(S).hang == null, fn: S => { const h = hur(S);
          if (h.cut) return HUR.no('Not possible: the shear rams have cut the string. The well is shut, so go on with the wells and the vessels.');
          if (g('WI-102') > 2 || g('SI-101') > 10) return HUR.no('Not possible: the bit is still on bottom. Pick up and stop the rotation first.');
          if (h.circ < HUR.CIRC) return HUR.no(`Not possible: there are still cuttings in the hole. ${g('FI-201') > 500 ? 'Keep pumping' : 'Bring FIC-201 back, in MAN at 79 %, and pump'} off bottom for another ${HUR.min(HUR.CIRC - h.circ)}.`);
          if (g('FI-201') > 100) return HUR.no('Not possible: the mud pumps are still running. Bring FIC-201 to 0 % first.');
          if (S.u.wct.shut) return HUR.no('Not possible: the BOP is closed, the packer cannot pass. Open the well first, under BOP controls.');
          h.hang = S.t; PL.log('op', 'Hanging off the drill string and running the storm packer.'); return 'The string is being hung off below the wellhead. The storm packer is set and tested in about four minutes.'; } }],
    },
    faults: [
      { id: 'drl-sand', label: 'Bit drills into an overpressured gas sand', apply: S => { const u = S.u.drl; u.sand = true; u.sandTop = u.depth + 0.5; } },
      { id: 'drl-stick', label: 'Hard stringers: stick-slip builds up', apply: S => { S.u.drl.stick = 0.6; } },
      { id: 'drl-wash', label: 'Washout in the drill string', apply: S => { S.u.drl.wash = 1; } },
    ],
    g: [
      ['t', 20, 30, 'Derrick, top drive and autodriller', 13],
      ['derrick', 370, 40, 130, 340, 'DF'], ['t', 450, 460, 'Drill string to 4 km', 11],
      ['v', 540, 40, 'HI-103'], ['v', 540, 85, 'SI-101'], ['v', 540, 130, 'TI-106'], ['v', 540, 175, 'WI-102'],
      ['c', 700, 70, 'SIC-101'], ['c', 700, 150, 'WIC-102'], ['cv', 770, 264, 'BV-102'], ['L', '890,264 482,264', 'n'], ['t', 800, 284, 'Drawworks brake', 11],
      ['v', 540, 330, 'RI-105'], ['v', 540, 375, 'ZI-104'], ['v', 700, 330, 'XI-107'], ['v', 700, 375, 'XI-108'],
      ['go', 140, 300, 'mud', 'Mud pumps'], ['L', '140,286 140,230 398,230', 'g', 'FI-201'], ['go', 140, 420, 'wct', 'Well control'],
      ['t', 60, 520, 'Weight on bit and speed drive the bit; mud weight against formation pressure slows it down.', 12],
    ],
    m: [
      { id: 'DF', t: 'bld', x: 25, z: -34, w: 22, d: 22, h: 12, col: 0x8d969e, st: HUR.stDF, label: 'Drill floor, derrick and top drive', tags: ['ZI-104', 'RI-105', 'WI-102', 'SI-101', 'TI-106', 'HI-103'], sel: { k: 'ctl', id: 'WIC-102' } },
      { id: 'PIPE', t: 'bld', x: 4, z: -52, w: 20, d: 10, h: 3, col: 0x6d5a48, label: 'Pipe deck (drill pipe stands)', tags: ['ZI-104'] },
      { id: 'DH', t: 'bld', x: 46, z: -50, w: 10, d: 8, h: 5, col: 0xd9a63a, label: "Driller's cabin", tags: ['XI-108'] },
    ],
  };

  // ================= 2. MUD SYSTEM =================
  const MUD = {
    id: 'mud', tab: 'Mud', name: 'Mud pumps and pits', short: 'MUD', hue: '#b0663a', pad: [-40, -34, 60, 56],
    blurb: 'Drilling mud is the first barrier. Three triplex pumps push it down the drill string at up to 300 bar, it jets out of the bit, carries the cuttings up the annulus and over the shale shakers back to the pits. Its weight holds the formation fluids back. The pit level is how you see a kick first.',
    kpis: ['FI-201', 'PI-202', 'DI-204', 'XI-203', 'LI-206', 'FI-207'],
    pens: ['FI-201', 'FI-207', 'LI-206', 'PI-202', 'DI-204', 'XI-203'],
    init(S, o) {
      const { T, V, P, C, F } = mk('mud');
      S.u.mud = { q: 3000, pit: o.pit ?? 120, pit0: o.pit ?? 120, shaker: 0, loss: 0 };
      T('FI-201', { desc: 'Mud flow in (pumps)', eu: 'L/min', hi: 5000, dec: 0, v: 3000 });
      T('FI-207', { desc: 'Mud flow out (return paddle)', eu: 'L/min', hi: 5000, dec: 0, v: 3000 });
      T('XI-210', { desc: 'Flow out minus flow in', eu: 'L/min', lo: -1000, hi: 1000, dec: 0, v: 0, alm: { h: 250, hh: 500, l: -300 } });
      T('PI-202', { desc: 'Standpipe / drill pipe pressure', eu: 'bar', hi: 400, dec: 1, v: 182, alm: { h: 330 } });
      T('XI-203', { desc: 'Equivalent circulating density', eu: 'sg', lo: 1, hi: 2, dec: 3, v: 1.595, alm: { h: 1.7 } });
      T('DI-204', { desc: 'Mud weight in the active pits', eu: 'sg', lo: 1, hi: 2.2, dec: 3, v: o.mw ?? 1.55 });
      T('LI-206', { desc: 'Active pit volume', eu: 'm³', hi: 200, dec: 1, v: S.u.mud.pit });
      T('XI-211', { desc: 'Pit gain since the shift started', eu: 'm³', lo: -30, hi: 30, dec: 1, v: 0, alm: { h: 1.5, hh: 3, l: -3 } });
      V('SV-201', { desc: 'Mud pump speed command', pos: 79, stroke: 5 });
      V('FV-205', { desc: 'Barite feeder (weight-up)', pos: 0, stroke: 6 });
      P('MP-201A', { desc: 'Mud pump A (triplex, 1,600 kW)', rated: 1900, run: true, partner: 'MP-201C' });
      P('MP-201B', { desc: 'Mud pump B (triplex, 1,600 kW)', rated: 1900, run: true, partner: 'MP-201C' });
      P('MP-201C', { desc: 'Mud pump C (standby)', rated: 1900 });
      C('FIC-201', { desc: 'Mud flow in', pv: 'FI-201', out: 'SV-201', sp: 3000, hi: 5000, kp: 0.02, ti: 3, op: 79 });
      C('DIC-204', { desc: 'Active mud weight (barite feeder)', pv: 'DI-204', out: 'FV-205', sp: o.mw ?? 1.55, lo: 1, hi: 2.2, kp: 300, ti: 200, op: 0, mode: 'MAN' });
      F('mud-shaker', { at: 'SHK', label: 'Change the shale shaker screens', dur: 240, act: S => { const was = S.u.mud.shaker > 0; S.u.mud.shaker = 0; return was ? 'Two blinded screens replaced. Mud is going through the shakers again instead of over the top.' : 'Screens fine, only routine wear.'; } });
      F('mud-lcm', { at: 'PITS', label: 'Mix and pump a lost-circulation pill', dur: 420, act: S => { const was = S.u.mud.loss > 0; S.u.mud.loss = 0; return was ? 'LCM pill (fibres and calcium carbonate) spotted across the loss zone. Returns are back to normal.' : 'Pill mixed and held in the slug pit as a precaution.'; } });
      F('mud-weigh', { at: 'PITS', label: 'Mud engineer: check the mud weight with a balance', dur: 90, act: S => `Mud balance: ${g('DI-204').toFixed(2)} sg in the active pit, ${S.u.wct.mwWell.toFixed(2)} sg coming back over the shakers.` });
      reg(S, MUD);
    },
    step(S, dt) {
      const u = S.u.mud, w = S.u.wct;
      const shed = S.u.utl ? S.u.utl.tdShed : false;
      const n = shed ? 0 : nrun(S, 'MP-201A', 'MP-201B', 'MP-201C'); PL.needs('FIC-201', n > 0, shed ? 'the generators dropped the mud pumps to save the platform' : 'all three mud pumps are stopped');
      ['MP-201A', 'MP-201B', 'MP-201C'].forEach(id => { S.pmp[id].load = S.pmp[id].run ? pos(S, 'SV-201') : 0; });
      u.q = lag(u.q, 1900 * n * pos(S, 'SV-201'), 2, dt); st('FI-201', u.q);
      // mud weight: barite raises it; the well side follows in wct (displacement)
      st('DI-204', clamp(g('DI-204') + (pos(S, 'FV-205') * 0.00025) * dt, 1, 2.2));
      // returns: whatever the well gives back (open well: to the shakers; shut in: through choke and mud-gas separator)
      const ret = w.qret;
      st('FI-207', lag(g('FI-207'), ret, 2, dt));
      st('XI-210', g('FI-207') - g('FI-201'));
      // pits: returns minus suction, shaker overflow and downhole losses
      const over = u.shaker * Math.max(0, ret - 2000) * 0.15;
      u.pit += (ret - u.q - over - w.qloss) / 60000 * dt;
      st('LI-206', clamp(u.pit, 0, 200)); st('XI-211', u.pit - u.pit0);
      if (u.pit < 25) PL.raise('PITS.LOW', 'Active pits nearly empty: pump suction at risk', 1, { live: true, unit: 'mud', crit: true });
      // standpipe pressure: string and bit friction plus whatever the well holds at surface
      const fr = 165 * Math.pow(u.q / 3000, 1.86) * (w.mwWell / 1.55) * (1 - 0.35 * S.u.drl.wash);
      st('PI-202', lag(g('PI-202'), Math.max(0, w.bhp - GR * w.mwWell * w.tvd + fr), 1.5, dt));
      PL.bal('mud', 'in', 'Returns from the well', ret * 0.06 * w.mwWell * 1000, 0);
      PL.bal('mud', 'out', 'Pump suction to the well', u.q * 0.06 * g('DI-204') * 1000, u.q / 60000 * g('PI-202') * 1e5 / 1000 / 0.85);
      PL.bal('mud', 'out', 'Shaker overflow and downhole losses', (over + w.qloss) * 0.06 * w.mwWell * 1000, 0);
      PL.balAcc('mud', (ret - u.q - over - w.qloss) * 0.06 * w.mwWell * 1000, u.q / 60000 * g('PI-202') * 1e5 / 1000 / 0.85);
    },
    eqActions: {},
    faults: [
      { id: 'mud-shaker', label: 'Shale shaker screens blind', apply: S => { S.u.mud.shaker = 1; } },
      { id: 'mud-loss', label: 'Bit enters a fractured, weak zone (losses)', apply: S => { S.u.mud.loss = 1; } },
      { id: 'mud-pump', label: 'Mud pump A trips', apply: S => { PL.tripPump('MP-201A', 'fluid end valve failure'); } },
    ],
    g: [
      ['t', 20, 30, 'Mud circulation system', 13],
      ['tank', 60, 330, 220, 150, 'LI-206', 'PITS'], ['t', 110, 500, 'Active pits', 12],
      ['pump', 360, 410, 'MP-201A'], ['pump', 440, 410, 'MP-201B'], ['pump', 520, 410, 'MP-201C'], ['L', '280,466 492,466 492,410 505,410', 'g', 'FI-201'], ['L', '412,466 412,410 425,410', 'g', 'MP-201B'], ['L', '332,466 332,410 345,410', 'g', 'MP-201A'],
      ['L', '360,395 360,366 620,366 620,120 880,120', 'g', 'FI-201'], ['L', '440,395 440,366', 'g', 'MP-201B'], ['L', '520,395 520,366', 'g', 'MP-201C'], ['cv', 620, 260, 'SV-201'], ['c', 650, 342, 'FIC-201'], ['v', 634, 160, 'FI-201'], ['v', 760, 160, 'PI-202'],
      ['go', 900, 120, 'drl', 'Down the string'], ['go', 900, 220, 'wct', 'Annulus returns'],
      ['L', '840,220 340,220', 'g', 'FI-207'], ['drum', 220, 190, 120, 50, null, 'SHK'], ['t', 222, 180, 'Shale shakers', 11], ['v', 352, 240, 'FI-207'], ['v', 480, 240, 'XI-210'],
      ['L', '270,240 270,330', 'g', 'FI-207'], ['v', 30, 126, 'DI-204'], ['c', 30, 62, 'DIC-204'], ['L', '290,88 190,88 190,330', 'o', 'FV-205'], ['cv', 236, 88, 'FV-205'], ['t', 296, 92, 'Barite silo', 11],
      ['v', 300, 330, 'XI-211'], ['v', 760, 300, 'XI-203'],
    ],
    m: [
      { id: 'PITS', t: 'bld', x: -55, z: -50, w: 26, d: 14, h: 5, col: 0x6f7a86, label: 'Active mud pits', tags: ['LI-206', 'XI-211', 'DI-204'], sel: { k: 'ctl', id: 'DIC-204' } },
      { id: 'MP', t: 'pump', x: -22, z: -48, p: 'MP-201A', p2: 'MP-201B', label: 'Mud pumps MP-201A/B/C', tags: ['FI-201', 'PI-202'], sel: { k: 'ctl', id: 'FIC-201' } },
      { id: 'SHK', t: 'bld', x: -30, z: -20, w: 14, d: 8, h: 6, col: 0x9a8b6a, label: 'Shale shakers', tags: ['FI-207', 'XI-210'] },
      { id: 'SILO', t: 'col', x: -62, z: -18, r: 2.4, h: 14, label: 'Barite silos', tags: ['DI-204'], sel: { k: 'ctl', id: 'DIC-204' } },
    ],
  };

  // ================= 3. WELL CONTROL =================
  const WCT = {
    id: 'wct', main: [190, 30, 350, 330], tab: 'Well control', name: 'BOP and choke manifold', short: 'WCT', hue: '#d9463a', pad: [90, -34, 60, 56],
    blurb: 'The blowout preventer on the sea bed is the last barrier. If formation pressure beats the mud, gas flows into the well: a kick. Shut in fast, read the shut-in pressures, then circulate the gas out through the choke while holding bottom-hole pressure just above the formation, and weight the mud up to kill the well.',
    kpis: ['PI-311', 'PI-307', 'PI-202', 'XI-309', 'FI-310', 'XI-211'],
    pens: ['PI-311', 'PI-307', 'PI-202', 'XI-211', 'FI-310', 'XI-312'],
    init(S, o) {
      const { T, V, C, F } = mk('wct');
      const d = S.u.drl.depth, tvd = d * 0.93, mw = o.mw ?? 1.55;
      S.u.wct = { tvd, pore: 1.45, mwWell: mw, bhp: GR * mw * tvd, ecd: 1.595, kick: 0, vg: 0, vgPrev: 0, gp: 0, qinf: 0, qret: 3000, qloss: 0, pc: 0, shut: false, blow: false, vent: 0 };
      T('PI-311', { desc: 'Bottom-hole pressure (downhole PWD)', eu: 'bar', hi: 800, dec: 1, v: GR * 1.595 * tvd });
      T('PI-307', { desc: 'Casing / choke pressure', eu: 'bar', hi: 250, dec: 1, v: 0, alm: { h: 80 } });
      T('XI-309', { desc: 'MAASP: max casing pressure before the shoe breaks', eu: 'bar', hi: 200, dec: 1, v: GR * (FRAC - mw) * SHOE });
      T('FI-310', { desc: 'Gas to the mud-gas separator', eu: 'm³/min', hi: 30, dec: 2, v: 0, alm: { h: 6 } });
      T('XI-312', { desc: 'Gas volume in the well', eu: 'm³', hi: 80, dec: 2, v: 0, alm: { h: 2, hh: 12 } });
      T('XI-313', { desc: 'Gas position (0 bit, 100 surface)', eu: '%', dec: 0, v: 0 });
      T('XI-314', { desc: 'Kill mud displaced to the bit', eu: '%', dec: 0, v: 0 });
      V('XV-301', { desc: 'Annular preventer (100 = bore open)', kind: 'xv', stroke: 25, pos: 100 });
      V('XV-302', { desc: 'Upper pipe rams (100 = open)', kind: 'xv', stroke: 10, pos: 100 });
      V('XV-303', { desc: 'Blind shear rams (100 = open; closing cuts the pipe)', kind: 'xv', stroke: 15, pos: 100 });
      V('XV-304', { desc: 'Choke line HCR valve', kind: 'xv', stroke: 6, pos: 0 });
      V('CV-305', { desc: 'Drilling choke', char: 'eq', stroke: 8, pos: 0 });
      C('PIC-202', { desc: 'Choke: drill pipe pressure (kill)', pv: 'PI-202', out: 'CV-305', sp: 45, hi: 300, kp: 0.5, ti: 25, dir: -1, op: 0, mode: 'MAN' });
      F('wct-sub', { at: 'BOP', label: 'Subsea engineer: check BOP status and accumulator', dur: 120, act: S => { const c = id => (S.vlv[id].pos < 5 ? 'CLOSED' : 'open'); return `BOP: annular ${c('XV-301')}, pipe rams ${c('XV-302')}, shear rams ${c('XV-303')}. Accumulator 207 bar, all pods healthy.`; } });
      reg(S, WCT);
    },
    step(S, dt) {
      const u = S.u.wct, m = S.u.mud, d = S.u.drl;
      u.tvd = d.depth * 0.93;
      const shear = pos(S, 'XV-303') < 0.05;
      u.shut = pos(S, 'XV-301') < 0.05 || pos(S, 'XV-302') < 0.05 || shear;
      const choke = pos(S, 'XV-304') > 0.9 ? vf('CV-305') : 0;
      const q = shear ? 0 : m.q; // shear rams cut the pipe: no more circulation
      // kill mud displacement: the well side follows the pit weight as the active system is circulated round
      const tau = 2400 * 1000 / Math.max(q, 60);
      u.mwWell = lag(u.mwWell, g('DI-204'), tau, dt); st('XI-314', clamp((u.mwWell - 1.55) / Math.max(0.01, g('DI-204') - 1.55) * 100, 0, 100));
      // gas in the well: volume expands as it rises (Boyle), reducing the hydrostatic column
      const pform = GR * u.pore * u.tvd;
      const pg = Math.max(5, u.bhp * (1 - u.gp) + (u.pc + 1) * u.gp);
      u.vg = u.kick > 0 ? Math.min(60, u.kick * u.bhp / pg) : 0;
      u.qx = lag(u.qx || 0, clamp((u.vg - u.vgPrev) / dt * 60000, 0, 2500), 20, dt); const qexp = u.qx; u.vgPrev = u.vg;
      const h = u.vg / CA;
      const hydro = GR * u.mwWell * u.tvd - GR * (u.mwWell - 0.2) * Math.min(h, u.tvd) * 0.93;
      const fa = GR * u.tvd * 0.045 * Math.pow(q / 3000, 1.8) * (u.mwWell / 1.55);
      // surface back-pressure: zero with an open well, otherwise set by what the choke passes
      const qin = q + u.qinf + qexp;
      if (!u.shut) u.pc = 0;
      else { const gasF = u.gp > 0.85 ? Math.min(1, u.vg / 8) * (u.gp - 0.85) / 0.15 : 0; const qch = 420 * choke * Math.sqrt(Math.max(u.pc, 0)) * (1 + 12 * gasF); u.pc = clamp(u.pc + (qin - qch - u.qloss) / 60 / 40 * dt, 0, 400); u.qch = qch; }
      u.bhp = hydro + fa + u.pc;
      u.ecd = (hydro + fa) / (GR * u.tvd);
      // influx from the formation when bottom-hole pressure falls below it (gas sand productivity ~40 L/min per bar)
      u.qinf = d.sand && d.depth > d.sandTop ? 40 * Math.max(0, pform - u.bhp) : 0;
      u.kick += u.qinf / 60000 * dt;
      // losses: casing shoe or a weak zone gives way
      const gasTop = u.tvd * (1 - u.gp) - h * 0.93; const pshoe = u.vg > 0.2 && gasTop < SHOE ? u.bhp - GR * u.mwWell * (u.tvd - SHOE) : u.pc + GR * u.mwWell * SHOE;
      const frac = GR * FRAC * SHOE;
      u.qloss = Math.max(0, pshoe - frac) * 60 + (m.loss ? 900 * clamp((u.ecd - 1.50) / 0.1, 0, 1.2) : 0);
      if (pshoe > frac) PL.raise('WCT.SHOE', 'Casing shoe pressure above fracture gradient: losses, risk of underground blowout', 1, { unit: 'wct', crit: true }); else PL.clearAlm('WCT.SHOE');
      // gas travels up with the returns (and migrates when the well is static)
      if (u.kick > 0.0005) {
        const va = (q / 60000) / CA * 2.5 + (q < 100 ? 0.12 : 0.03);
        u.gp = clamp(u.gp + va * dt / u.tvd, 0, 1);
        if (u.gp >= 0.98) { const vent = Math.min(u.kick, u.kick * dt / 150 + 0.0004 * dt); u.kick -= vent; u.vent = Math.min(40, vent / dt * 60 * u.bhp / Math.max(u.pc + 1, 5)); } else u.vent = 0;
      } else if (u.qinf <= 0) { u.kick = 0; u.gp = 0; u.vent = 0; }
      st('FI-310', lag(g('FI-310'), u.shut ? u.vent : 0, 3, dt));
      // returns to the pits
      u.qret = u.shut ? clamp(u.qch || 0, 0, q + u.qinf + qexp) : Math.max(0, qin - u.qloss);
      st('PI-311', lag(g('PI-311'), u.bhp, 2, dt)); st('PI-307', lag(g('PI-307'), u.pc, 1, dt));
      st('XI-309', GR * (FRAC - u.mwWell) * SHOE); st('XI-312', u.vg); st('XI-313', u.gp * 100);
      if (u.vg > 1.5 && !u.shut) PL.raise('WCT.KICK', 'Kick: the well is flowing (pit gain and flow out up)', 1, { unit: 'wct', crit: true });
      if (u.vg < 0.3) PL.clearAlm('WCT.KICK');
      if (!u.shut && u.gp > 0.85 && u.vg > 3) PL.raise('WCT.FLOOR', 'Gas at the rig floor: well not shut in', 1, { live: true, unit: 'wct', crit: true });
      if (!u.blow && !u.shut && u.vg > 25) { u.blow = true; PL.raise('WCT.BLOWOUT', 'Uncontrolled flow: the diverter is lined up, all personnel to muster', 1, { unit: 'wct', trip: true }); PL.log('sys', 'Well flowing uncontrolled. Diverter activated. General alarm.'); }
      PL.bal('wct', 'in', 'Mud pumped down the string', q * 0.06 * u.mwWell * 1000, 0); PL.bal('wct', 'in', 'Formation influx', u.qinf * 0.06 * 0.25 * 1000, 0);
      PL.bal('wct', 'out', 'Returns to surface', u.qret * 0.06 * u.mwWell * 1000, 0); PL.bal('wct', 'out', 'Losses to the formation', u.qloss * 0.06 * u.mwWell * 1000, 0);
      PL.balAcc('wct', (q + u.qinf * 0.25 - u.qret - u.qloss) * 0.06 * u.mwWell * 1000 * (u.shut ? 1 : 0) + (u.shut ? 0 : (q + u.qinf * 0.25 - u.qret - u.qloss) * 0.06 * u.mwWell * 1000), 0);
    },
    eqActions: {
      BOP: [
        { label: 'Hard shut-in: close annular, open choke line HCR (choke closed)', fn: S => { S.vlv['XV-301'].cmd = 0; S.vlv['XV-304'].cmd = 100; S.ctl['PIC-202'].mode = 'MAN'; S.ctl['PIC-202'].op = 0; PL.log('op', 'Well shut in: annular closed, HCR open, choke closed.'); return 'Annular closing (about 25 s), choke line open, choke closed. Watch casing and drill pipe pressure stabilise: those are SICP and SIDPP.'; } },
        { label: 'Open the well (after it is dead)', fn: S => { const u = S.u.wct; if (u.kick > 0.1) return 'Refused: there is still gas in the well.'; if (g('PI-202') > 2 && S.u.mud.q < 100) return 'Refused: the well still shows shut-in drill pipe pressure. It is not dead.'; ['XV-301', 'XV-302'].forEach(i => S.vlv[i].cmd = 100); S.vlv['XV-304'].cmd = 0; PL.log('op', 'Well confirmed dead, BOP opened.'); return 'BOP opened and choke line isolated. Flow check before you drill on.'; } },
        { label: 'Close the blind rams over the storm packer', when: S => hur(S) && S.vlv['XV-303'].cmd > 0, fn: S => { if (!hur(S).pk) return HUR.no('Refused: there is still drill pipe across the BOP. Closing now would cut it. Set the storm packer first.'); S.vlv['XV-303'].cmd = 0; PL.log('op', 'Blind rams closed over the storm packer.'); return 'Blind rams closing. The well now has two barriers: the packer and the BOP.'; } },
      ],
    },
    faults: [
      { id: 'wct-choke', label: 'Drilling choke erodes (washes out)', apply: S => { S.vlv['CV-305'].leak = 0.12; } },
      { id: 'wct-ann', label: 'Annular element leaks', apply: S => { S.vlv['XV-301'].stuck = true; } },
    ],
    g: [
      ['t', 20, 30, 'Subsea BOP stack and choke manifold', 13],
      ['eqb', 24, 60, 'BOP', 'BOP controls', 132], ['xv', 200, 120, 'XV-301'], ['t', 230, 125, 'Annular', 11], ['xv', 200, 200, 'XV-302'], ['t', 230, 205, 'Pipe rams', 11], ['xv', 200, 280, 'XV-303'], ['t', 230, 285, 'Shear rams', 11],
      ['L', '200,60 200,420', 'p'], ['t', 168, 450, 'Sea bed wellhead, 140 m below', 11], ['go', 200, 500, 'drl', 'Drill string'],
      ['L', '200,240 330,240 330,120 520,120', 'r', 'PI-307'], ['xv', 330, 180, 'XV-304'], ['cv', 520, 120, 'CV-305'], ['c', 420, 30, 'PIC-202'],
      ['L', '520,120 700,120 700,170', 'r', 'FI-310'], ['col', 680, 170, 50, 150, 'MGS', null], ['t', 650, 356, 'Mud-gas separator', 11], ['L', '705,170 705,80 900,80', 'f', 'FI-310'], ['t', 820, 70, 'Gas to flare', 11],
      ['L', '705,320 705,380 900,380', 'g'], ['go', 900, 380, 'mud', 'To pits'],
      ['v', 560, 170, 'PI-307'], ['v', 560, 215, 'PI-202'], ['v', 560, 260, 'PI-311'], ['v', 556, 305, 'XI-309'], ['v', 780, 200, 'FI-310'],
      ['v', 40, 340, 'XI-312'], ['v', 40, 385, 'XI-313'], ['v', 40, 430, 'XI-314'],
      ['t', 300, 520, 'Keep bottom-hole pressure above the formation and casing pressure below MAASP.', 12],
    ],
    m: [
      { id: 'BOP', t: 'col', x: 80, z: -45, r: 3, h: 9, st: HUR.stBOP, label: 'BOP control unit and accumulators', tags: ['PI-311', 'XI-312', 'PI-307'], sel: { k: 'ctl', id: 'PIC-202' } },
      { id: 'CHK', t: 'bld', x: 100, z: -22, w: 12, d: 8, h: 4, col: 0xb94a3a, label: 'Choke and kill manifold', tags: ['PI-307', 'PI-202'], sel: { k: 'ctl', id: 'PIC-202' } },
      { id: 'MGS', t: 'col', x: 108, z: -48, r: 1.8, h: 16, label: 'Mud-gas separator (poor boy degasser)', tags: ['FI-310'] },
    ],
  };

  // ================= 4. PRODUCTION SEPARATION =================
  const SEP = {
    id: 'sep', main: [358, 180, 330, 250, 90], tab: 'Separation', name: 'Wells and separation', short: 'SEP', hue: '#3f86d6', pad: [-75, 34, 80, 56],
    blurb: 'Six platform wells produce oil, gas and water through a production manifold into a three-phase separator. Gas leaves from the top, oil spills over a weir, water settles to the bottom. Hold the pressure, the oil level and the water interface and everything downstream stays happy.',
    kpis: ['FI-400', 'PI-401', 'LI-402', 'LI-403', 'FI-404', 'XI-407'],
    pens: ['FI-400', 'PI-401', 'LI-402', 'LI-403', 'FI-404', 'FI-405'],
    init(S, o) {
      const { T, V, C, F } = mk('sep');
      S.u.sep = { slug: 0, sand: 0, wc: 0.35, ltOff: 0, trip: false };
      T('FI-400', { desc: 'Well fluids into the separator', eu: 'm³/h', hi: 700, dec: 0, v: 380 });
      T('PI-401', { desc: 'HP separator pressure', eu: 'barg', hi: 90, dec: 1, v: 45, alm: { l: 38, h: 55, hh: 62 } });
      T('LI-402', { desc: 'Separator oil level', eu: '%', dec: 1, v: 50, alm: { l: 20, ll: 10, h: 75, hh: 88 } });
      T('LI-403', { desc: 'Separator water interface', eu: '%', dec: 1, v: 35, alm: { l: 15, h: 60 } });
      T('FI-404', { desc: 'Oil to the export system', eu: 'm³/h', hi: 500, dec: 0, v: 247 });
      T('FI-405', { desc: 'Produced water to treatment', eu: 'm³/h', hi: 300, dec: 0, v: 133 });
      T('XI-407', { desc: 'Oil production', eu: 'bbl/d', hi: 60000, dec: 0, v: 37300 });
      V('HV-400', { desc: 'Production manifold choke (all wells)', char: 'eq', stroke: 20, pos: 60 });
      V('LV-402', { desc: 'Oil level valve', pos: 50 });
      V('LV-403', { desc: 'Water interface valve', pos: 50 });
      C('LIC-402', { desc: 'Separator oil level', pv: 'LI-402', out: 'LV-402', sp: 50, kp: 2, ti: 60, dir: -1, op: 50 });
      C('LIC-403', { desc: 'Separator water interface', pv: 'LI-403', out: 'LV-403', sp: 35, kp: 2, ti: 80, dir: -1, op: 50 });
      F('sep-glass', { at: 'V-401', label: 'Read the separator level glasses', dur: 90, act: S => `Sight glasses: oil ${(g('LI-402') - S.u.sep.ltOff).toFixed(0)} %, interface ${g('LI-403').toFixed(0)} %. ${S.u.sep.ltOff ? 'The transmitter reads ' + Math.abs(S.u.sep.ltOff).toFixed(0) + (S.u.sep.ltOff > 0 ? ' % high.' : ' % low.') : 'Transmitters agree.'}` });
      F('sep-jet', { at: 'V-401', label: 'Sand jet the separator', dur: 600, act: S => { const was = S.u.sep.sand > 0; S.u.sep.sand = 0; return was ? 'Sand jetting done: about 2 m³ of sand flushed to the sand cleaning package. Interface reads normally again.' : 'Little sand found.'; } });
      reg(S, SEP);
    },
    step(S, dt) {
      const u = S.u.sep;
      if (u.trip) S.vlv['HV-400'].force = 0; else S.vlv['HV-400'].force = null;
      const sl = u.slug ? 1 + 0.6 * Math.sin(S.t * 2 * Math.PI / 240) * u.slug : 1;
      const fin = (hur(S) && hur(S).sv ? 0 : 1890) * vf('HV-400') * sl * clamp((70 - g('PI-401')) / 25, 0, 1.3);
      st('FI-400', lag(g('FI-400'), fin, 8, dt));
      const oilIn = g('FI-400') * (1 - u.wc), watIn = g('FI-400') * u.wc;
      const oilOut = 494 * vf('LV-402') * clamp((g('PI-401') - 8) / 37, 0, 1.4) * (S.u.exp && S.u.exp.lpFull ? 0.2 : 1);
      const watOut = 266 * vf('LV-403') * clamp((g('PI-401') - 5) / 40, 0, 1.4);
      const lvl = g('LI-402') - u.ltOff;
      const L = clamp(lvl + (oilIn + watIn - oilOut - watOut) / 3600 / 0.3 * dt, 0, 100);
      st('LI-402', L + u.ltOff);
      st('LI-403', clamp(g('LI-403') + (watIn - watOut) / 3600 / 0.45 * dt + u.sand * 0.002 * dt, 0, 100));
      st('FI-404', lag(g('FI-404'), oilOut, 3, dt)); st('FI-405', lag(g('FI-405'), watOut, 3, dt));
      st('XI-407', g('FI-404') * 24 * 6.29);
      u.gas = g('FI-400') * (1 - u.wc) * 120 * 24 / 1e6; // MSm³/d, GOR 120
      if (g('PI-401') > 62 && !u.trip) { u.trip = true; PL.raise('PROD.TRIP', 'Production shutdown: separator pressure high-high, wells closed', 1, { unit: 'sep', trip: true }); }
      if (L > 92 && !u.trip) { u.trip = true; PL.raise('PROD.TRIP', 'Production shutdown: separator level high-high, wells closed', 1, { unit: 'sep', trip: true }); }
      PL.bal('sep', 'in', 'Well fluids (oil + water)', g('FI-400') * 900, 0);
      PL.bal('sep', 'out', 'Oil', oilOut * 850, 0); PL.bal('sep', 'out', 'Water', watOut * 1020, 0);
      PL.balAcc('sep', (oilIn * 850 + watIn * 1020 - oilOut * 850 - watOut * 1020) + (g('FI-400') * 900 - oilIn * 850 - watIn * 1020), 0);
    },
    eqActions: {
      'V-401': [{ label: 'Reset the production shutdown', fn: S => { const u = S.u.sep; if (!u.trip) return 'Production is not shut down.'; if (g('LI-402') - u.ltOff > 70) return 'Permissive: oil level must be below 70 % first.'; if (S.u.gas && S.u.gas.trip) return 'Permissive: restart the gas compressor first, or the gas will all go to flare.'; u.trip = false; PL.clearAlm('PROD.TRIP'); PL.log('op', 'Production shutdown reset; wells reopening on the manifold choke.'); return 'Reset. Open the manifold choke HV-400 slowly.'; } }],
    },
    faults: [
      { id: 'sep-slug', label: 'Wells start slugging', apply: S => { S.u.sep.slug = 1; } },
      { id: 'sep-sand', label: 'Sand production fills the separator', apply: S => { S.u.sep.sand = 1; } },
      { id: 'sep-lt', label: 'Oil level transmitter drifts low', apply: S => { S.u.sep.ltOff = -18; } },
    ],
    g: [
      ['t', 20, 30, 'Six producing wells and the HP separator', 13],
      ...[0, 1, 2, 3, 4, 5].map(i => ['L', `${40 + i * 30},70 ${40 + i * 30},110 220,110`, 'o']), ['t', 30, 60, 'Wells A-1 to A-6', 11],
      ['L', '220,110 300,110 300,240 360,240', 'o', 'FI-400'], ['cv', 300, 170, 'HV-400'], ['v', 120, 150, 'FI-400'],
      ['drum', 360, 200, 330, 120, 'LI-402', 'V-401'], ['t', 460, 190, 'HP separator V-401', 12],
      ['L', '520,200 520,120 900,120', 'f', 'FI-400'], ['go', 900, 120, 'gas', 'Gas to compression'], ['v', 600, 150, 'PI-401'],
      ['L', '640,320 640,400 870,400', 'o', 'FI-404'], ['cv', 730, 400, 'LV-402'], ['c', 720, 290, 'LIC-402'], ['go', 930, 400, 'exp', 'Oil to export'], ['v', 800, 422, 'FI-404'],
      ['L', '420,320 420,480 870,480', 'w', 'FI-405'], ['cv', 560, 480, 'LV-403', 'l'], ['c', 380, 360, 'LIC-403'], ['go', 930, 480, 'exp', 'Water treatment'], ['v', 640, 430, 'FI-405'],
      ['v', 220, 300, 'LI-402'], ['v', 220, 345, 'LI-403'], ['v', 40, 470, 'XI-407'],
    ],
    m: [
      { id: 'V-401', t: 'drum', x: -78, z: 30, r: 3.4, len: 22, lvl: 'LI-402', label: 'HP separator V-401', tags: ['PI-401', 'LI-402', 'LI-403'], sel: { k: 'ctl', id: 'LIC-402' } },
      { id: 'WH', t: 'bld', x: -100, z: 52, w: 26, d: 10, h: 6, col: 0x7d8a96, label: 'Wellhead area and production manifold', tags: ['FI-400'], sel: { k: 'vlv', id: 'HV-400' } },
      { id: 'V-402', t: 'drum', x: -50, z: 48, r: 2.4, len: 12, label: 'Test separator V-402', tags: ['FI-400'] },
    ],
  };

  // ================= 5. GAS COMPRESSION AND FLARE =================
  const GAS = {
    id: 'gas', tab: 'Gas', name: 'Gas compression and flare', short: 'GAS', hue: '#9b7bd6', pad: [10, 34, 80, 56],
    blurb: 'Separator gas is compressed from 45 to 140 bar by a gas-turbine-driven centrifugal compressor and sent to shore through a subsea pipeline. Part of it fuels the generators. If the compressor stops, the gas has nowhere to go but the flare boom.',
    kpis: ['FI-505', 'PI-504', 'SI-501', 'XI-503', 'FI-FLR', 'LI-508'],
    pens: ['SI-501', 'PI-401', 'PI-504', 'XI-503', 'FI-505', 'FI-FLR'],
    init(S, o) {
      const { T, V, P, C, F } = mk('gas');
      S.u.gas = { trip: false };
      T('SI-501', { desc: 'Compressor speed', eu: 'rpm', hi: 12000, dec: 0, v: 9300, alm: { h: 11000 } });
      T('PI-504', { desc: 'Export gas pressure', eu: 'barg', hi: 180, dec: 1, v: 140, alm: { h: 155, hh: 162 } });
      T('TI-509', { desc: 'K-501 discharge temperature', eu: '°C', hi: 220, dec: 0, v: 128, alm: { h: 155, hh: 175 } });
      T('FI-505', { desc: 'Gas exported to shore', eu: 'MSm³/d', hi: 4, dec: 2, v: 0.68 });
      T('XI-503', { desc: 'Compressor surge margin', eu: '%', lo: -20, hi: 60, dec: 1, v: 18, alm: { l: 8, ll: 4 } });
      T('LI-508', { desc: 'Suction scrubber level', eu: '%', dec: 0, v: 20, alm: { h: 60, hh: 80 } });
      T('FI-FLR', { desc: 'Gas to the flare', eu: 'MSm³/d', hi: 4, dec: 2, unit: 'all', v: 0.01, alm: { h: 0.2, hh: 0.6 } });
      V('SV-501', { desc: 'Gas turbine fuel / speed governor', pos: 62, stroke: 6 });
      V('FV-502', { desc: 'Anti-surge recycle valve', pos: 8, stroke: 2 });
      V('PV-406', { desc: 'Separator pressure relief to flare', pos: 0, stroke: 3 });
      V('LV-508', { desc: 'Scrubber drain valve', pos: 20 });
      P('K-501', { drv: 'Gas turbine', meter: 'SI-501', desc: 'Export gas compressor (GT drive)', rated: 0, run: true, kind: 'comp' });
      C('PIC-401', { desc: 'Separator pressure (compressor speed)', pv: 'PI-401', out: 'SV-501', sp: 45, hi: 90, kp: 2.5, ti: 30, dir: -1, op: 62 });
      C('FIC-502', { track: false, desc: 'Anti-surge controller', pv: 'XI-503', out: 'FV-502', sp: 12, lo: -20, hi: 60, kp: 3, ti: 6, op: 8 });
      C('PIC-406', { desc: 'Separator relief to flare', pv: 'PI-401', out: 'PV-406', sp: 52, hi: 90, kp: 4, ti: 8, dir: -1, op: 0 });
      C('LIC-508', { desc: 'Scrubber level', pv: 'LI-508', out: 'LV-508', sp: 20, kp: 2, ti: 40, dir: -1, op: 20 });
      F('gas-walk', { at: 'K-501', label: 'Walk round the compressor and its gas turbine', dur: 150, act: S => S.pmp['K-501'].trip ? `K-501 tripped: ${S.pmp['K-501'].tripWhy}. Turbine coasting down, lube oil running.` : `Running at ${g('SI-501').toFixed(0)} rpm, dry gas seals normal.` });
      reg(S, GAS);
    },
    step(S, dt) {
      const u = S.u.gas, sp = S.u.sep;
      const run = S.pmp['K-501'].run; u.trip = !run;
      { const up = lag(g('SI-501'), run ? 6000 + 6000 * pos(S, 'SV-501') : 0, 5, dt); st('SI-501', run && g('SI-501') < 6000 ? Math.min(up, g('SI-501') + 90 * dt) : up); } // the gas turbine runs up in about a minute
      { const v = S.vlv['SV-501']; if (!run) v.force = 0; else if (v.force === 0) v.force = null; } if (!run) { const c = S.ctl['PIC-401']; c.op = 15; c.e1 = null; } PL.hold('PIC-401', run ? null : 'K-501 is stopped, the speed demand waits at minimum', false, true);
      S.tags['XI-503'].mute = !run || g('SI-501') < 6000; PL.needs('FIC-502', run, 'K-501 is stopped, the recycle valve is held open for the next start', 100, true);
      const s = g('SI-501') / 9300;
      const gin = sp.gas || 0; // MSm³/d
      const draw = run ? 0.75 * s * s * clamp(g('PI-401') / 45, 0.5, 1.5) : 0;
      const recyc = 0.6 * pos(S, 'FV-502');
      const flare = 2.2 * pos(S, 'PV-406') * clamp(g('PI-401') / 45, 0, 1.5);
      st('PI-401', clamp(g('PI-401') + (gin - draw - flare) / 0.2 * dt / 60, 2, 90));
      const qs = 0.64 * s * s;
      st('XI-503', lag(g('XI-503'), run ? clamp(((draw + recyc) - qs) / Math.max(qs, 0.05) * 100, -20, 60) : 0, 1.5, dt));
      if (run && g('XI-503') < 0 && g('SI-501') > 6000) { u.sT = (u.sT || 0) + dt; if (u.sT > 3) PL.raise('K-501.SURGE', 'K-501 in surge', 1, { live: true, unit: 'gas' }); if (u.sT > 15) PL.tripPump('K-501', 'surge protection'); } else u.sT = 0;
      const fuel = S.u.utl ? S.u.utl.fuel : 0.12;
      st('FI-505', lag(g('FI-505'), Math.max(0, draw - fuel), 4, dt));
      st('PI-504', lag(g('PI-504'), run ? 60 + 80 * clamp(draw / 0.75, 0, 1.5) * (S.u.exp ? S.u.exp.pipeF : 1) : 60, 20, dt));
      st('TI-509', lag(g('TI-509'), run ? 30 + 98 * Math.pow(clamp((g('PI-504') + 1) / (g('PI-401') + 1) / 3.07, 0.5, 2), 0.6) + 25 * recyc / Math.max(draw + recyc, 0.05) : 30, 40, dt));
      if (run && g('TI-509') > 175) PL.tripPump('K-501', 'discharge temperature high-high');
      if (!run) S.vlv['FV-502'].force = 100; else if (S.vlv['FV-502'].force === 100) S.vlv['FV-502'].force = null; // recycle stands open whenever the machine is down, so every start is on full recycle
      if (g('PI-504') > 162) PL.tripPump('K-501', 'export pressure high-high');
      st('LI-508', clamp(g('LI-508') + (gin * 2 - 12 * pos(S, 'LV-508')) * 0.05 * dt, 0, 100));
      if (g('LI-508') > 85) PL.tripPump('K-501', 'scrubber level high-high');
      const mgs = S.u.wct ? g('FI-310') * 1440 / 1e6 : 0;
      st('FI-FLR', lag(g('FI-FLR'), 0.01 + flare + mgs + (run ? 0 : 0), 3, dt));
      PL.bal('gas', 'in', 'Separator gas', gin * 1e6 / 24 * 0.85, 0);
      PL.bal('gas', 'out', 'Export + fuel', draw * 1e6 / 24 * 0.85, 0); PL.bal('gas', 'out', 'Flare', flare * 1e6 / 24 * 0.85, 0);
      PL.balAcc('gas', (gin - draw - flare) * 1e6 / 24 * 0.85, 0);
    },
    eqActions: {
      'K-501': [{ label: 'Restart K-501', fn: S => { const p = S.pmp['K-501']; if (p.run) return 'K-501 is running.'; if (g('LI-508') > 50) return 'Permissive: drain the scrubber below 50 % first.'; p.trip = false; p.run = true; p.tripWhy = null; { const c = S.ctl['FIC-502']; if (c.back) c.back.m = 'AUTO'; else c.mode = 'AUTO'; } PL.clearAlm('K-501.TRIP'); PL.log('op', 'K-501 restarted.'); return 'K-501 accelerating. Anti-surge in AUTO.'; } }],
    },
    faults: [
      { id: 'gas-trip', label: 'Export compressor trips (vibration)', apply: S => PL.tripPump('K-501', 'high vibration') },
      { id: 'gas-asman', label: 'Anti-surge valve left in manual, closed', apply: S => { const c = S.ctl['FIC-502']; c.mode = 'MAN'; c.op = 0; } },
      { id: 'gas-scrub', label: 'Scrubber drain valve sticks shut', apply: S => { S.vlv['LV-508'].stuck = true; S.vlv['LV-508'].pos = 2; } },
    ],
    g: [
      ['t', 20, 30, 'Export gas compression and flare', 13],
      ['go', 80, 140, 'sep', 'From separator'], ['L', '80,154 80,200 200,200', 'f', 'FI-505'], ['col', 200, 170, 60, 170, 'D-508', 'LI-508'], ['t', 268, 182, 'Scrubber', 11], ['c', 24, 330, 'LIC-508'], ['L', '230,340 230,392 300,392', 'w'], ['cv', 262, 392, 'LV-508', 'b'], ['ar', 304, 392, 'r'], ['t', 312, 396, 'Closed drain', 11],
      ['L', '260,200 396,200', 'f'], ['comp', 420, 200, 'K-501'], ['L', '444,200 720,200 720,120 900,120', 'f', 'FI-505'], ['go', 900, 120, 'gas', 'Export pipeline to shore'],
      ['v', 480, 104, 'SI-501'], ['c', 230, 80, 'PIC-401'], ['L', '420,76 420,187', 'f', 'SI-501'], ['cv', 420, 130, 'SV-501', 'b'], ['t', 380, 70, 'Turbine fuel gas', 11], ['v', 760, 150, 'PI-504'], ['v', 760, 240, 'FI-505'], ['v', 620, 150, 'TI-509'],
      ['L', '600,200 600,300 320,300 320,200', 'f'], ['cv', 460, 300, 'FV-502'], ['c', 496, 330, 'FIC-502'], ['v', 640, 330, 'XI-503'],
      ['L', '140,200 140,450 600,450', 'f', 'FI-FLR'], ['cv', 300, 450, 'PV-406'], ['c', 180, 470, 'PIC-406'], ['go', 640, 450, 'utl', 'Flare boom'], ['v', 760, 440, 'FI-FLR'],
    ],
    m: [
      { id: 'K-501', t: 'gt', x: 12, z: 30, w: 34, d: 11, p: 'K-501', label: 'Export gas compressor K-501 / GT-501', tags: ['SI-501', 'XI-503', 'PI-504'], sel: { k: 'pmp', id: 'K-501' } },
      { id: 'D-508', t: 'col', x: -16, z: 46, r: 2.2, h: 11, lvl: 'LI-508', label: 'Suction scrubber D-508', tags: ['LI-508'], sel: { k: 'ctl', id: 'LIC-508' } },
      { id: 'E-509', t: 'cooler', x: 36, z: 50, w: 22, d: 10, label: 'Gas aftercooler E-509 (seawater)', tags: ['PI-504'] },
    ],
  };

  // ================= 6. OIL EXPORT AND PRODUCED WATER =================
  const EXP = {
    id: 'exp', tab: 'Export', name: 'Oil export and water treatment', short: 'EXP', hue: '#2aa198', pad: [95, 34, 80, 56],
    blurb: 'Stabilised oil goes through fiscal metering and is pumped to shore. Produced water goes through hydrocyclones and a flotation unit before it goes overboard: the legal limit is 30 mg of oil per litre.',
    kpis: ['FI-602', 'PI-603', 'LI-601', 'AI-604', 'FI-605', 'XI-606'],
    pens: ['LI-601', 'FI-602', 'PI-603', 'AI-604', 'FI-605', 'XI-606'],
    init(S, o) {
      const { T, V, P, C, F } = mk('exp');
      S.u.exp = { hc: 0, pipeF: 1, lpFull: false };
      T('LI-601', { desc: 'Degasser / surge drum level', eu: '%', dec: 1, v: 50, alm: { l: 15, ll: 10, h: 80, hh: 90 } });
      T('FI-602', { desc: 'Oil export (fiscal meter)', eu: 'm³/h', hi: 500, dec: 0, v: 247 });
      T('PI-603', { desc: 'Export pump discharge pressure', eu: 'barg', hi: 160, dec: 1, v: 92, alm: { h: 125, hh: 135 } });
      T('AI-604', { desc: 'Oil in overboard water', eu: 'mg/L', hi: 100, dec: 1, v: 12, alm: { h: 25, hh: 30 } });
      T('FI-605', { desc: 'Produced water overboard', eu: 'm³/h', hi: 300, dec: 0, v: 133 });
      T('XI-606', { desc: 'Hydrocyclone reject ratio', eu: '%', hi: 5, dec: 1, v: 2 });
      V('FV-602', { desc: 'Export flow control valve', pos: 55 });
      V('PDV-606', { desc: 'Hydrocyclone reject valve', pos: 50 });
      P('P-601A', { desc: 'Oil export pump A', rated: 300, run: true, partner: 'P-601B' });
      P('P-601B', { desc: 'Oil export pump B', rated: 300, partner: 'P-601A', auto: true });
      C('LIC-601', { drv: ['P-601A', 'P-601B'], desc: 'Surge drum level (export flow)', pv: 'LI-601', out: 'FV-602', sp: 50, kp: 2, ti: 90, dir: -1, op: 55 });
      C('PDIC-606', { desc: 'Hydrocyclone reject ratio', pv: 'XI-606', out: 'PDV-606', sp: 2, hi: 5, kp: 10, ti: 15, op: 50 });
      F('exp-flush', { at: 'HC', label: 'Back-flush the hydrocyclone reject orifices', dur: 300, act: S => { const was = S.u.exp.hc > 0; S.u.exp.hc = 0; return was ? 'Reject orifices were half blocked with scale and sand. Flushed clear.' : 'Orifices clean.'; } });
      F('exp-sample', { at: 'HC', label: 'Take an oil-in-water lab sample', dur: 240, act: S => `Lab (infrared): ${g('AI-604').toFixed(1)} mg/L oil in water. ${g('AI-604') > 30 ? 'Over the 30 mg/L limit: this must be reported.' : 'Within the 30 mg/L limit.'}` });
      reg(S, EXP);
    },
    step(S, dt) {
      const u = S.u.exp;
      const n = nrun(S, 'P-601A', 'P-601B');
      ['P-601A', 'P-601B'].forEach(id => S.pmp[id].load = S.pmp[id].run ? 0.8 : 0);
      const qo = n ? 470 * vf('FV-602') * (n === 2 ? 1.15 : 1) * clamp((150 - g('PI-603') + 40) / 98, 0, 1.3) : 0;
      st('FI-602', lag(g('FI-602'), qo, 3, dt));
      st('LI-601', clamp(g('LI-601') + (g('FI-404') - g('FI-602')) / 3600 / 0.25 * dt, 0, 100));
      u.lpFull = g('LI-601') > 95;
      if (g('LI-601') < 10) ['P-601A', 'P-601B'].forEach(k => S.pmp[k].run && PL.tripPump(k, 'surge drum level low-low'));
      st('PI-603', lag(g('PI-603'), n ? (60 + 32 * Math.pow(g('FI-602') / 247, 2)) * u.pipeF : 4, 5, dt));
      if (g('PI-603') > 135 && n) { PL.tripPump(S.pmp['P-601A'].run ? 'P-601A' : 'P-601B', 'discharge pressure high-high'); }
      const rej = 4 * pos(S, 'PDV-606') * (1 - u.hc * 0.8);
      st('XI-606', lag(g('XI-606'), rej, 5, dt));
      st('AI-604', lag(g('AI-604'), 8 + 60 * Math.max(0, 1.6 * clamp(g('FI-405') / 133, 0.35, 1) - g('XI-606')) + 8 * Math.max(0, g('FI-405') / 133 - 1) * 4, 60, dt));
      st('FI-605', lag(g('FI-605'), g('FI-405') * (1 - g('XI-606') / 100), 3, dt));
      PL.bal('exp', 'in', 'Oil from separator', g('FI-404') * 850, 0); PL.bal('exp', 'out', 'Oil export', g('FI-602') * 850, 0);
      PL.balAcc('exp', (g('FI-404') - g('FI-602')) * 850, 0);
    },
    eqActions: {},
    faults: [
      { id: 'exp-pump', label: 'Export pump A trips, standby on manual', apply: S => { S.pmp['P-601B'].auto = false; PL.tripPump('P-601A', 'motor overload'); } },
      { id: 'exp-hc', label: 'Hydrocyclone reject orifices block', apply: S => { S.u.exp.hc = 1; } },
      { id: 'exp-pipe', label: 'Export pipeline pressure rises (wax)', apply: S => { S.u.exp.pipeF = 1.3; } },
    ],
    g: [
      ['t', 20, 30, 'Oil export and produced water treatment', 13],
      ['go', 80, 140, 'sep', 'Oil from V-401'], ['L', '80,154 80,200 180,200', 'o', 'FI-404'], ['drum', 180, 170, 220, 90, 'LI-601', 'V-601'], ['t', 220, 160, 'Degasser / surge drum', 11],
      ['L', '300,260 300,320 385,320', 'o', 'FI-602'], ['L', '340,320 340,392 385,392', 'o', 'P-601B'], ['pump', 400, 320, 'P-601A'], ['pump', 400, 392, 'P-601B'], ['L', '415,320 620,320 620,200 900,200', 'o', 'FI-602'], ['L', '415,392 460,392 460,320', 'o', 'P-601B'], ['cv', 520, 320, 'FV-602'], ['c', 480, 220, 'LIC-601'],
      ['go', 900, 200, 'exp', 'Pipeline to shore'], ['v', 700, 150, 'FI-602'], ['v', 700, 240, 'PI-603'], ['v', 40, 300, 'LI-601'],
      ['go', 80, 470, 'sep', 'Water from V-401'], ['L', '140,470 300,470', 'w', 'FI-405'], ['drum', 300, 445, 120, 50, null, 'HC'], ['t', 300, 435, 'Hydrocyclones', 11],
      ['L', '420,470 700,470 700,520', 'w', 'FI-605'], ['t', 640, 552, 'Overboard caisson', 11], ['L', '360,495 360,540 150,540', 'o', 'XI-606'], ['ar', 152, 540, 'l'], ['t', 40, 544, 'Rejects to V-601', 11], ['cv', 230, 540, 'PDV-606'], ['c', 410, 500, 'PDIC-606'], ['v', 760, 420, 'AI-604'], ['v', 760, 470, 'FI-605'], ['v', 560, 500, 'XI-606'],
    ],
    m: [
      { id: 'V-601', t: 'drum', x: 80, z: 30, r: 2.8, len: 16, lvl: 'LI-601', label: 'Degasser / surge drum V-601', tags: ['LI-601'], sel: { k: 'ctl', id: 'LIC-601' } },
      { id: 'P-601', t: 'pump', x: 108, z: 50, p: 'P-601A', p2: 'P-601B', label: 'Oil export pumps P-601A/B', tags: ['FI-602', 'PI-603'] },
      { id: 'HC', t: 'drum', x: 118, z: 22, r: 1.4, len: 10, label: 'Hydrocyclones and flotation', tags: ['AI-604', 'XI-606'], sel: { k: 'ctl', id: 'PDIC-606' } },
      { id: 'MET', t: 'bld', x: 70, z: 52, w: 12, d: 7, h: 4, col: 0x8a95a6, label: 'Fiscal metering skid', tags: ['FI-602'] },
    ],
  };

  // ================= 7. POWER AND MARINE =================
  const UTL = {
    id: 'utl', tab: 'Power & marine', name: 'Power, seawater and weather', short: 'UTL', hue: '#5f8fa8', pad: [-105, -34, 60, 56],
    blurb: 'Three gas turbine generators power the platform: the drilling package alone can pull 9 MW. Seawater lift pumps feed cooling and firewater. Out here the weather decides a lot: waves move the rig floor, wind grounds the helicopter.',
    kpis: ['JI-702', 'XI-709', 'JI-701', 'XI-706', 'WI-707', 'FI-703'],
    pens: ['JI-701', 'JI-702', 'XI-709', 'XI-706', 'WI-707', 'FI-703'],
    init(S, o) {
      const { T, P, F } = mk('utl');
      S.u.utl = { rt: {}, tdShed: false, wave: o.wave ?? 1.6, wind: o.wind ?? 18, storm: 0, fuel: 0.12 };
      T('JI-701', { desc: 'Platform power demand', eu: 'MW', hi: 50, dec: 1, v: 21 });
      T('JI-702', { desc: 'Power generated', eu: 'MW', hi: 50, dec: 1, v: 21 });
      T('XI-709', { desc: 'Spinning reserve', eu: 'MW', hi: 40, dec: 1, v: 7, alm: { l: 3 } });
      T('XI-706', { desc: 'Significant wave height', eu: 'm', hi: 12, dec: 1, v: S.u.utl.wave, alm: { h: 4.5 } });
      T('WI-707', { desc: 'Wind speed', eu: 'kn', hi: 80, dec: 0, v: S.u.utl.wind, alm: { h: 45 } });
      T('FI-703', { desc: 'Seawater lift', eu: 'm³/h', hi: 6000, dec: 0, v: 3200, alm: { l: 2000 } });
      T('XI-710', { desc: 'People on board', eu: 'people', hi: 120, dec: 0, v: 96 });
      P('GTG-701A', { drv: 'Gas turbine', desc: 'Gas turbine generator A', rated: 14, run: true, kind: 'gen', partner: 'GTG-701C' });
      P('GTG-701B', { drv: 'Gas turbine', desc: 'Gas turbine generator B', rated: 14, run: true, kind: 'gen', partner: 'GTG-701C' });
      P('GTG-701C', { drv: 'Gas turbine', desc: 'Gas turbine generator C (standby)', rated: 14, kind: 'gen', auto: o.gtgAuto ?? false });
      P('P-703A', { desc: 'Seawater lift pump A', rated: 1800, run: true, partner: 'P-703B' });
      P('P-703B', { desc: 'Seawater lift pump B', rated: 1800, run: true, partner: 'P-703C' });
      P('P-703C', { desc: 'Seawater lift pump C (standby)', rated: 1800, auto: true });
      F('utl-gtg', { at: 'GTG-701', label: 'Inspect the tripped generator', dur: 200, act: S => { const p = S.pmp['GTG-701A']; if (p.fault) { p.fault = false; return 'GTG-701A tripped on a fuel gas filter differential alarm. Filter changed over. Reset and restart it.'; } return 'Generators running normally.'; } });
      F('utl-wx', { at: 'HELI', label: 'Ask the radio room for the weather forecast', dur: 60, act: S => hur(S) ? `Forecast: a direct hit. Waves ${g('XI-706').toFixed(1)} m and wind ${g('WI-707').toFixed(0)} knots now, both rising all shift. The helicopter stops at ${HUR.LIMIT} knots, about ${HUR.left(S.t)} minutes from now.` : `Forecast: waves ${g('XI-706').toFixed(1)} m ${S.u.utl.storm ? 'and building to 6 m tonight' : 'steady'}, wind ${g('WI-707').toFixed(0)} kn. ${S.u.utl.storm ? 'Helicopter flights cancelled.' : 'Flights on schedule.'}` });
      F('utl-lash', { at: 'HELI', label: 'Tie down the deck, the cranes and the containers', dur: 900, act: S => { if (hur(S)) hur(S).lash = true; return 'Deck is tied down: containers lashed, cranes in their rests, loose gear inside.'; } });
      reg(S, UTL);
      PL.eq('HELI', { unit: 'utl', label: 'Helideck and crew', tags: ['XI-710', 'WI-707', 'XI-706'], st: HUR.stHELI });
    },
    step(S, dt) {
      const u = S.u.utl;
      // weather
      const wT = u.storm ? 6.2 : 1.6, kT = u.storm ? 52 : 18;
      if (u.hur) HUR.step(S, dt); else u.wave = lag(u.wave, wT, 900, dt), u.wind = lag(u.wind, kT + Math.sin(S.t * 0.07) * 4, 300, dt);
      st('XI-706', u.wave); st('WI-707', u.wind);
      // generators: count once synchronised (90 s after start)
      const gens = ['GTG-701A', 'GTG-701B', 'GTG-701C'];
      gens.forEach(id => { const p = S.pmp[id], was = u.rt[id] ?? (p.run ? 200 : 0); u.rt[id] = p.run ? was + dt : 0; if (p.run && was < 90 && u.rt[id] >= 90) PL.log('sys', `${id} synchronised.`); });
      const cap = gens.filter(id => S.pmp[id].run && u.rt[id] >= 90).length * 14;
      const dr = S.u.drl ? S.u.drl.kw / 1000 : 0.4;
      const mp = S.u.mud ? S.u.mud.q / 60000 * g('PI-202') * 1e5 / 1e6 / 0.85 : 1;
      const pw = { 'P-601A': 2.2, 'P-601B': 2.2, 'P-703A': 1.4, 'P-703B': 1.4, 'P-703C': 1.4 };
      let dem = 8.5 + (u.tdShed ? 0 : dr + mp + 1.2); for (const k in pw) if (S.pmp[k] && S.pmp[k].run) dem += pw[k];
      st('JI-701', lag(g('JI-701'), dem, 3, dt)); st('JI-702', lag(g('JI-702'), Math.min(dem, cap), 2, dt)); st('XI-709', cap - g('JI-701'));
      gens.forEach(id => { S.pmp[id].load = cap ? g('JI-702') / cap : 0; });
      if (!u.tdShed && g('JI-701') > cap + 0.3) { u.tdShed = true; PL.raise('UTL.SHED', 'Load shedding: drilling package (top drive and mud pumps) shed', 1, { unit: 'utl' }); PL.log('sys', 'Under-frequency: the drilling package was shed to save the platform grid. Top drive and mud pumps stopped.'); }
      if (u.tdShed && cap - (8.5 + 6.8) > 3) { u.tdShed = false; PL.clearAlm('UTL.SHED'); PL.log('sys', 'Drilling package power restored. Restart the mud pumps.'); }
      u.fuel = 0.03 * nrun(S, ...gens) + (S.pmp['K-501'] && S.pmp['K-501'].run ? 0.06 : 0);
      const ns = nrun(S, 'P-703A', 'P-703B', 'P-703C');
      ['P-703A', 'P-703B', 'P-703C'].forEach(id => S.pmp[id].load = S.pmp[id].run ? 0.9 : 0);
      st('FI-703', lag(g('FI-703'), ns * 1600, 3, dt));
      PL.bal('utl', 'in', 'Fuel gas (LHV)', u.fuel * 1e6 / 24 * 0.8, u.fuel * 1e6 / 24 * 0.8 * 47000 / 3600);
      PL.bal('utl', 'out', 'Electricity', 0, g('JI-702') * 1000); PL.bal('utl', 'out', 'Exhaust and losses', u.fuel * 1e6 / 24 * 0.8, u.fuel * 1e6 / 24 * 0.8 * 47000 / 3600 - g('JI-702') * 1000);
    },
    eqActions: {
      HELI: [
        { label: 'Fly out the non-essential crew (52 people)', when: S => hur(S) && hur(S).left.a === 52, fn: S => HUR.fly(S, 'a') },
        { label: 'Fly out the drill crew (26 people)', when: S => hur(S) && hur(S).left.b === 26, fn: S => HUR.fly(S, 'b') },
        { label: 'Fly out the last crew (18 people)', when: S => hur(S) && hur(S).left.z === 18, fn: S => HUR.fly(S, 'z') },
      ],
    },
    faults: [
      { id: 'utl-gtg', label: 'Generator GTG-701A trips', apply: S => { S.pmp['GTG-701A'].fault = true; PL.tripPump('GTG-701A', 'fuel gas filter differential'); } },
      { id: 'utl-storm', label: 'A North Atlantic storm arrives', apply: S => { S.u.utl.storm = 1; PL.log('radio', 'Radio room: storm warning. Waves building to 6 m, wind to 50 knots over the next hours.'); } },
      { id: 'utl-sw', label: 'Seawater lift pump A trips', apply: S => { S.pmp['P-703C'].auto = false; PL.tripPump('P-703A', 'motor earth fault'); } },
    ],
    g: [
      ['t', 20, 30, 'Platform power, seawater and weather', 13],
      ['gen', 40, 60, 'GTG-701A'], ['gen', 240, 60, 'GTG-701B'], ['gen', 440, 60, 'GTG-701C'], ['L', '40,170 620,170', 's'], ['t', 40, 190, '11 kV main switchboard', 11],
      ['v', 680, 40, 'JI-701'], ['v', 680, 85, 'JI-702'], ['v', 680, 130, 'XI-709'],
      ['t', 40, 270, 'Seawater lift (from 40 m below sea level)', 12], ['pump', 80, 340, 'P-703A'], ['pump', 160, 340, 'P-703B'], ['pump', 240, 340, 'P-703C'], ['L', '212,410 212,340 225,340', 'w', 'P-703C'], ['L', '132,410 132,340 145,340', 'w', 'P-703B'], ['L', '20,410 212,410', 'w', 'FI-703'], ['L', '52,410 52,340 65,340', 'w', 'P-703A'], ['L', '80,325 80,300 300,300 300,340 600,340', 'w', 'FI-703'], ['L', '160,325 160,300', 'w', 'P-703B'], ['L', '240,325 240,300', 'w', 'P-703C'], ['v', 420, 360, 'FI-703'], ['t', 460, 330, 'Cooling, firewater, utilities', 11],
      ['v', 680, 300, 'XI-706'], ['v', 680, 345, 'WI-707'], ['t', 660, 410, 'Waves move the drill floor; the heave compensator only takes so much.', 11],
      ['go', 120, 470, 'drl', 'Drilling package'], ['go', 320, 470, 'gas', 'Fuel gas'],
    ],
    m: [
      { id: 'GTG-701', t: 'gt', x: -105, z: -44, w: 30, d: 10, p: 'GTG-701A', gen: true, label: 'Gas turbine generators GTG-701A/B/C', tags: ['JI-702', 'XI-709', 'JI-701'], p2: 'GTG-701B', sel: { k: 'pmp', id: 'GTG-701C' } },
      { id: 'SWL', t: 'pump', x: -122, z: -18, p: 'P-703A', p2: 'P-703B', label: 'Seawater lift pumps P-703A/B/C', tags: ['FI-703'] },
      { id: 'FLARE', t: 'flare', x: 232, z: 0, h: 22, label: 'Flare boom tip', tags: ['FI-FLR'] },
    ],
  };

  PL.UNITS.push(DRL, MUD, WCT, SEP, GAS, EXP, UTL);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.CTRL_ROOM = { id: 'LQ', t: 'bld', x: -170, z: 0, w: 26, d: 40, h: 24, col: 0xe7e3d8, label: 'Living quarters, control room and helideck' };
  PL.MAP = {
    id: 'off', name: 'Skerry Deep Alpha', site: 'sea', allUnit: 'utl', gale: S => clamp(((S.u.utl ? S.u.utl.wind : 18) - 26) / 70, 0, 1), // how hard it blows, for the 3D picture
    cam: { tx: -35, tz: 5, ty: 10, dist: 410, pitch: 0.28, lift: 0.04, phone: { tx: -30, tz: 5, ty: 10, dist: 470, pitch: 0.3, lift: 0.03 } },
    history: {
      steps: [{ bump: ['WIC-102', 1] }, { bump: ['LIC-402', 2], wait: 260 }, { undo: true, wait: 400 }],
      log: [[-1100, 'op', 'Night shift: drilled from 3,790 m to 3,850 m in 12 1/4" hole, mud 1.55 sg'], [-900, 'radio', 'Mud logger: background gas 0.4 %, connection gas 0.9 %, nothing unusual'], [-600, 'op', 'Night shift: slow circulating rate pressures taken at 900 L/min: 17 bar'], [-300, 'radio', 'Radio room: supply vessel alongside at 14:00 with barite and drill pipe']],
    },
    ovsum: [['RI-105', 'Drilling rate'], ['XI-407', 'Oil production'], ['FI-505', 'Gas export'], ['XI-211', 'Pit gain']],
    ovpens: ['ZI-104', 'RI-105', 'XI-211', 'PI-311', 'PI-401', 'FI-505', 'JI-701'],
    ovlabel: { 'XI-211': 'Pit gain', 'XI-407': 'Oil production', 'PI-202': 'Standpipe pressure', 'DI-204': 'Mud weight in pits', 'XI-203': 'Circulating density', 'PI-311': 'Bottom-hole pressure', 'XI-309': 'MAASP at the shoe', 'FI-400': 'Well fluids in', 'FI-505': 'Gas export', 'FI-602': 'Oil export', 'PI-603': 'Export pressure' },
    tdef: { charts: [['RI-105', 'WI-102', 'SI-101', 'TI-106'], ['FI-201', 'FI-207', 'XI-210', 'XI-211', 'PI-202'], ['PI-311', 'PI-307', 'XI-312', 'XI-313', 'FI-310'], ['FI-400', 'PI-401', 'LI-402', 'LI-403'], ['SI-501', 'XI-503', 'FI-505', 'FI-FLR'], ['JI-701', 'JI-702', 'XI-706', 'WI-707']], stars: ['XI-211', 'PI-311', 'RI-105'] },
  };
})();
