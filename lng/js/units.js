/* Operator Arena · Kestrel Bay LNG: plant models for a one-train LNG export terminal.
   Each unit: init (tags, valves, pumps/compressors, controllers, equipment, field jobs), step (physics),
   g (control-screen schematic, 1000x560), m (3D layout in metres), faults. Same format as the Portline map. */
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
  const nrun = (S, ...ids) => ids.filter(i => S.pmp[i] && S.pmp[i].run).length;
  const reg = (S, u) => u.m.forEach(m => PL.eq(m.id, Object.assign({ unit: u.id }, m)));

  // ================= 1. INLET RECEPTION =================
  const INL = {
    id: 'inl', main: [600, 40, 290, 240], tab: 'Inlet', name: 'Inlet reception', short: 'INL', hue: '#3f86d6', pad: [250, -65, 140, 90],
    blurb: 'Feed gas arrives from the offshore field through a 30-inch subsea pipeline. A finger-type slug catcher knocks out the liquids, a pressure control valve holds the plant header, and a mercury guard bed protects the aluminium cold box downstream. Condensate is pumped to storage for export.',
    kpis: ['FI-101', 'PI-101', 'PI-104', 'LI-102', 'AI-107', 'LI-106'],
    pens: ['PI-101', 'PI-104', 'FI-101', 'LI-102', 'FI-103', 'AI-107'],
    init(S, o) {
      const { T, V, P, C, F } = mk('inl');
      S.u.inl = { sup: o.supply ?? 840, supT: 0, slug: 0, hg: 0, hgRate: 0, flare: 0 };
      T('PI-101', { desc: 'Pipeline arrival pressure', eu: 'barg', hi: 100, v: o.pipeP ?? 74, alm: { l: 58, h: 88, hh: 92 } });
      T('FI-101', { desc: 'Feed gas into the plant', eu: 'kNm³/h', hi: 1100, dec: 0, v: 800, alm: { l: 300 } });
      T('LI-102', { desc: 'Slug catcher liquid level', eu: '%', v: o.slugL ?? 30, alm: { h: 65, hh: 85, l: 8 } });
      T('FI-103', { desc: 'Condensate to storage', eu: 'm³/h', hi: 250, dec: 0, v: 40 });
      T('PI-104', { desc: 'Plant inlet header pressure', eu: 'barg', hi: 90, v: 62, alm: { l: 54, h: 68, hh: 72 } });
      T('TI-105', { desc: 'Feed gas temperature', eu: '°C', hi: 60, v: 26, alm: { h: 42 } });
      T('LI-106', { desc: 'Condensate tank T-106 level', eu: '%', v: o.condL ?? 48, alm: { h: 85, hh: 92, l: 8 } });
      T('AI-107', { desc: 'Mercury after the guard bed', eu: 'ng/Nm³', hi: 50, v: 2, alm: { h: 10, hh: 20 } });
      V('XV-101', { desc: 'Pipeline inlet ESD valve', kind: 'xv', stroke: 30, pos: 100 });
      V('PV-104', { desc: 'Inlet pressure control valve', pos: 55 });
      V('LV-102', { desc: 'Slug catcher level valve', pos: 17 });
      V('PV-105', { desc: 'Inlet header relief to flare', pos: 0, stroke: 4 });
      P('P-103A', { desc: 'Condensate pump A', rated: 55, run: true, partner: 'P-103B' });
      P('P-103B', { desc: 'Condensate pump B', rated: 55, partner: 'P-103A', auto: true });
      C('PIC-104', { desc: 'Plant inlet header pressure', pv: 'PI-104', out: 'PV-104', sp: 62, hi: 90, kp: 1.2, ti: 20, op: 55 });
      C('LIC-102', { desc: 'Slug catcher level', pv: 'LI-102', out: 'LV-102', sp: 30, kp: 10, ti: 6000, dir: -1, op: 17 });
      C('PIC-105', { desc: 'Inlet header relief to flare', pv: 'PI-104', out: 'PV-105', sp: 70, hi: 90, kp: 3, ti: 10, dir: -1, op: 0 });
      F('inl-glass', { at: 'SC-102', label: 'Walk the slug catcher and read the level glass', dur: 90, act: S => `Slug catcher sight glass reads about ${g('LI-102').toFixed(0)} %. ${S.u.inl.slug > 0 ? 'You can hear liquid surging in the fingers: a slug is still arriving.' : 'Fingers quiet, no hammering.'}` });
      F('inl-hg', { at: 'V-107', label: 'Line up the spare mercury guard bed', dur: 300, act: S => { const was = S.u.inl.hg > 0.05; S.u.inl.hg = 0; S.u.inl.hgRate = 0; return was ? 'Spare guard bed lined up and the spent one isolated for a sulphur-impregnated carbon change-out. Mercury reading should fall back to background.' : 'Swapped guard beds. The old bed was not yet saturated.'; } });
      F('inl-p103', { at: 'P-103', label: 'Check condensate pumps P-103A/B', dur: 75, act: S => S.pmp['P-103A'].fault ? 'P-103A coupling guard is hot and the motor tripped on overload. Isolated it; B is your pump.' : 'Both condensate pumps sound normal, seals dry.' });
      reg(S, INL);
    },
    step(S, dt) {
      const u = S.u.inl;
      if (u.supT > 0) { u.supT -= dt; if (u.supT <= 0) { u.sup = 840; PL.log('radio', 'Offshore: export compressor back online, ramping supply back to normal.', 'Offshore'); } }
      const supEff = u.sup * clamp(1 + 0.05 * (74 - g('PI-101')), 0, 1.25) * clamp((92 - g('PI-101')) / 4, 0, 1);
      const xv = pos(S, 'XV-101'), dp = Math.max(0, g('PI-101') - g('PI-104'));
      const Fin = 1450 * xv * pos(S, 'PV-104') * Math.sqrt(dp / 12);
      st('FI-101', lag(g('FI-101'), Fin, 2, dt));
      u.flare = 320 * pos(S, 'PV-105') * clamp(g('PI-104') / 62, 0, 1.3);
      if (g('PI-104') > 76) { PL.raise('INL.PSV', 'Inlet header relief valves lifting to flare', 1, { live: true, unit: 'inl', crit: true }); u.flare += 200; }
      const Fout = g('FI-301') + (S.u.utl ? S.u.utl.mk : 0) + u.flare;
      st('PI-104', clamp(g('PI-104') + (g('FI-101') - Fout) / 2000 * dt, 0, 95));
      st('PI-101', clamp(g('PI-101') + (supEff - g('FI-101')) / 12000 * dt, 0, 99));
      // liquids
      let slugIn = 0; if (u.slug > 0) { slugIn = 1300; u.slug = Math.max(0, u.slug - slugIn / 3600 * dt); }
      const Lin = g('FI-101') * 0.05 + slugIn;
      const np = nrun(S, 'P-103A', 'P-103B');
      const Lout = g('LI-102') > 2 ? Math.min(np === 0 ? 0 : np === 1 ? 140 : 235, 240 * pos(S, 'LV-102')) : 0;
      st('FI-103', lag(g('FI-103'), Lout, 3, dt));
      S.pmp['P-103A'].load = S.pmp['P-103B'].load = np ? Lout / (np * 120) : 0;
      st('LI-102', clamp(g('LI-102') + (Lin - g('FI-103')) / 1500 * 100 / 3600 * dt, 0, 100));
      if (g('LI-102') < 78) { if (S.vlv['XV-101'].why) S.vlv['XV-101'].why = null; PL.clearAlm('SC-102.LAHH'); } else if (S.vlv['XV-101'].why) S.vlv['XV-101'].cmd = 0;
      if (g('LI-102') >= 85 && S.vlv['XV-101'].cmd > 0) { S.vlv['XV-101'].why = 'slug catcher level high-high, bring it below 78 % first'; S.vlv['XV-101'].cmd = 0; PL.raise('SC-102.LAHH', 'Slug catcher high-high level: pipeline inlet ESD closed', 1, { unit: 'inl', trip: true }); PL.log('sys', 'XV-101 closed on slug catcher high-high level to stop liquid carry-over into the plant.'); }
      if (g('LI-102') <= 1.5 && np) ['P-103A', 'P-103B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'low suction level in the slug catcher'));
      st('LI-106', clamp(g('LI-106') + (g('FI-103') - (g('LI-106') > 3 ? 40 : 0)) / 6000 * 100 / 3600 * dt, 0, 100));
      st('TI-105', lag(g('TI-105'), 17 + 0.42 * g('TI-410'), 300, dt));
      u.hg = Math.min(1.5, u.hg + u.hgRate * dt);
      st('AI-107', lag(g('AI-107'), 2 + 28 * u.hg * (g('FI-101') > 50 ? 1 : 0), 30, dt));
    },
    faults: [
      { id: 'inl-slug', label: 'Liquid slug arrives from the pipeline', apply: S => { S.u.inl.slug = 720; PL.log('radio', 'Offshore: we just pigged the line. Expect a big liquid slug at your end over the next half hour.', 'Offshore'); } },
      { id: 'inl-p103', label: 'Condensate pump A trips', apply: S => { S.pmp['P-103A'].fault = true; PL.tripPump('P-103A', 'motor overload'); } },
      { id: 'inl-hg', label: 'Mercury breaks through the guard bed', apply: S => { S.u.inl.hgRate = 1 / 1500; } },
      { id: 'inl-supply', label: 'Offshore export compressor trips', apply: S => { S.u.inl.sup = 430; S.u.inl.supT = 1500; PL.log('radio', 'Offshore: our export compressor just tripped. Supply is about half for the next 25 minutes.', 'Offshore'); } },
    ],
    g: [
      ['t', 20, 98, 'From offshore field', 13], ['L', '20,150 150,150', 'g', 'FI-101'], ['xv', 95, 150, 'XV-101'], ['v', 18, 168, 'PI-101'], ['v', 18, 213, 'FI-101'],
      ['slug', 150, 110, 320, 150, 'LI-102', 'SC-102'],
      ['L', '470,130 560,130 560,90 700,90 700,110', 'g', 'FI-101'], ['cv', 610, 90, 'PV-104'], ['c', 430, 18, 'PIC-104'],
      ['L', '660,90 660,40 850,40', 'g'], ['cv', 720, 40, 'PV-105'], ['ar', 852, 40, 'r'], ['t', 862, 45, 'To flare', 12], ['c', 820, 60, 'PIC-105'],
      ['col', 690, 110, 60, 170, 'V-107'], ['t', 670, 300, 'Mercury guard bed', 11], ['v', 775, 130, 'PI-104'], ['v', 775, 175, 'AI-107'], ['v', 775, 220, 'TI-105'],
      ['L', '720,280 720,330 935,330 935,360', 'g', 'FI-101'], ['go', 935, 376, 'agr', 'Acid gas removal'],
      ['L', '300,260 300,360 380,360', 'p', 'FI-103'], ['cv', 300, 325, 'LV-102'], ['c', 130, 290, 'LIC-102'],
      ['L', '380,360 380,440 385,440', 'p'], ['pump', 400, 360, 'P-103A'], ['pump', 400, 440, 'P-103B'],
      ['L', '415,345 455,345 455,425 415,425', 'p'], ['L', '455,385 520,385 520,345 560,345', 'p', 'FI-103'],
      ['tank', 560, 330, 100, 150, 'LI-106', 'T-106'], ['v', 560, 492, 'LI-106'], ['v', 418, 492, 'FI-103'],
      ['L', '660,460 730,460', 'p', 'LI-106'], ['ar', 732, 460, 'r'], ['t', 742, 465, 'Condensate to export', 12],
    ],
    m: [
      { id: 'SC-102', t: 'slug', x: 232, z: -78, w: 72, d: 34, label: 'Slug catcher SC-102', tags: ['LI-102', 'FI-101'], sel: { k: 'ctl', id: 'LIC-102' } },
      { id: 'V-107', t: 'col', x: 292, z: -40, r: 2.6, h: 16, label: 'Mercury guard bed V-107', tags: ['AI-107', 'PI-104'], sel: { k: 'ctl', id: 'PIC-104' } },
      { id: 'T-106', t: 'tank', x: 298, z: -88, r: 10, h: 13, lvl: 'LI-106', label: 'Condensate tank T-106', tags: ['LI-106'] },
      { id: 'P-103', t: 'pump', x: 262, z: -42, p: 'P-103A', p2: 'P-103B', label: 'Condensate pumps P-103A/B', tags: ['FI-103'] },
    ],
  };

  // ================= 2. ACID GAS REMOVAL + DRYERS =================
  const AGR = {
    id: 'agr', tab: 'Acid gas & drying', name: 'Acid gas removal and drying', short: 'AGR', hue: '#8e6bd6', pad: [-40, -70, 170, 90],
    blurb: 'Before gas can be liquefied at −160 °C, anything that would freeze has to come out. An activated amine wash takes CO₂ below 50 ppm, then molecular-sieve dryers take water below 1 ppm. You keep the amine circulating, the regenerator hot, and the dryer beds switching on time.',
    kpis: ['FI-201', 'AI-202', 'AI-208', 'XI-209', 'FI-203', 'TI-206'],
    pens: ['AI-202', 'AI-208', 'XI-209', 'FI-203', 'TI-206', 'PDI-204'],
    init(S, o) {
      const { T, V, P, C, F } = mk('agr');
      S.u.agr = { bed: 'A', b: o.bed ?? 0.35, r: 1, seq: true, hold: false, foam: 0, foamOn: false };
      T('FI-201', { desc: 'Gas through acid gas removal', eu: 'kNm³/h', hi: 1100, dec: 0, v: 795 });
      T('AI-202', { desc: 'CO₂ in treated gas', eu: 'ppmv', hi: 200, dec: 0, v: 22, alm: { h: 50, hh: 80 } });
      T('FI-203', { desc: 'Lean amine circulation', eu: 'm³/h', hi: 900, dec: 0, v: 560, alm: { l: 380 } });
      T('PDI-204', { desc: 'Absorber pressure drop', eu: 'bar', hi: 1.5, dec: 2, v: 0.32, alm: { h: 0.55, hh: 0.8 } });
      T('LI-205', { desc: 'Absorber bottoms level', eu: '%', v: 50, alm: { h: 80, l: 20, ll: 8 } });
      T('TI-206', { desc: 'Regenerator reboiler temperature', eu: '°C', hi: 160, v: 121, alm: { l: 115 } });
      T('FI-207', { desc: 'Hot oil to the reboiler', eu: 'm³/h', hi: 600, dec: 0, v: 330 });
      T('AI-208', { desc: 'Water after the mol sieve dryers', eu: 'ppmv', hi: 5, dec: 2, v: 0.08, alm: { h: 0.5, hh: 1 } });
      T('XI-209', { desc: 'Dryer bed in service: water loading', eu: '%', dec: 0, v: (o.bed ?? 0.35) * 100, alm: { h: 88, hh: 96 } });
      T('XI-210', { desc: 'Standby dryer bed regeneration', eu: '%', dec: 0, v: 100 });
      T('TI-211', { desc: 'Regeneration gas temperature', eu: '°C', hi: 340, dec: 0, v: 280, alm: { l: 240 } });
      T('TI-213', { desc: 'Lean amine temperature to the absorber', eu: '°C', hi: 90, v: 35.5 });
      T('TDI-213', { desc: 'Lean amine above feed gas temperature', eu: '°C', lo: -10, hi: 30, v: 5.5, alm: { l: 2 } });
      T('AI-212', { desc: 'Lean amine CO₂ loading', eu: 'mol/mol', hi: 0.1, dec: 3, v: 0.012, alm: { h: 0.025 } });
      V('FV-203', { desc: 'Lean amine flow valve', pos: 62 });
      V('LV-205', { desc: 'Rich amine level valve', pos: 62 });
      V('FV-207', { desc: 'Reboiler hot oil valve', pos: 55 });
      V('TV-213', { desc: 'Lean amine cooler bypass valve', pos: 35 });
      C('TDIC-213', { desc: 'Lean amine kept above gas temperature', pv: 'TDI-213', out: 'TV-213', sp: 5.5, lo: -10, hi: 30, kp: 0.8, ti: 60, op: 35 });
      P('P-203A', { desc: 'Lean amine pump A', rated: 140, run: true, partner: 'P-203B' });
      P('P-203B', { desc: 'Lean amine pump B', rated: 140, partner: 'P-203A', auto: true });
      C('FIC-203', { drv: ['P-203A', 'P-203B'], desc: 'Lean amine circulation', pv: 'FI-203', out: 'FV-203', sp: 560, hi: 900, kp: 0.5, ti: 8, op: 62 });
      C('LIC-205', { desc: 'Absorber bottoms level', pv: 'LI-205', out: 'LV-205', sp: 50, kp: 2, ti: 60, dir: -1, op: 62 });
      C('TIC-206', { drv: ['P-706A', 'P-706B'], desc: 'Reboiler temperature', pv: 'TI-206', out: 'FV-207', sp: 121, hi: 160, kp: 1.2, ti: 90, op: 55 });
      F('agr-tv213', { at: 'C-201', label: 'Free the lean amine cooler bypass TV-213', dur: 180, act: S => { const v = S.vlv['TV-213'], was = v.stuck; v.stuck = false; return was ? 'TV-213 was stuck shut on a dry stem. Greased and stroked it: it follows the board again.' : 'TV-213 strokes freely.'; } });
      F('agr-foam', { at: 'C-201', label: 'Inject antifoam into the absorber', dur: 120, act: S => { S.u.agr.foamOn = false; return 'Injected antifoam at the absorber lean amine inlet. The sight glass foam is collapsing. Ask the lab to check the amine for hydrocarbons and solids.'; } });
      F('agr-xv', { at: 'D-209', label: 'Free the dryer switching valves', dur: 240, act: S => { const u = S.u.agr; if (u.hold) { u.hold = false; u.seq = false; PL.clearAlm('D-209.SEQ'); return 'XV-209C was stuck on its seat: the actuator air regulator had iced. Replaced the regulator and stroked the valve. The automatic sequence is off after the fault: switch the beds from the board, then turn it back on.'; } return 'All dryer switching valves stroke cleanly, limit switches OK.'; } });
      F('agr-sample', { at: 'C-201', label: 'Take a treated gas sample', dur: 200, act: S => `Lab on treated gas: CO₂ ${g('AI-202').toFixed(0)} ppm, water ${g('AI-208').toFixed(2)} ppm. Lean amine loading ${g('AI-212').toFixed(3)} mol/mol.` });
      reg(S, AGR);
    },
    step(S, dt) {
      const u = S.u.agr;
      st('FI-201', lag(g('FI-201'), g('FI-301'), 2, dt));
      const np = nrun(S, 'P-203A', 'P-203B');
      const A = np ? 900 * pos(S, 'FV-203') * (np === 2 ? 1.08 : 1) : 0;
      S.pmp['P-203A'].load = S.pmp['P-203B'].load = np ? A / (np * 620) : 0;
      st('FI-203', lag(g('FI-203'), A, 2, dt));
      // lean amine must enter warmer than the gas, or hydrocarbons condense in the absorber and the amine foams
      st('TI-213', lag(g('TI-213'), 25 + 30 * pos(S, 'TV-213') * (np ? 1 : 0) + 0.003 * (g('FI-203') - 560), 40, dt)); st('TDI-213', g('TI-213') - 30);
      const ft = Math.max(u.foamOn ? 1 : 0, np && g('FI-201') > 50 ? clamp((2 - g('TDI-213')) / 6, 0, 1) : 0);
      u.foam = lag(u.foam, ft, ft > u.foam ? 360 : 200, dt);
      // regenerator heated by hot oil from utilities
      const hot = S.u.utl ? clamp(g('FI-706') / 900, 0, 1.1) : 1;
      st('FI-207', lag(g('FI-207'), 600 * pos(S, 'FV-207') * hot, 3, dt));
      const q = g('FI-207') * clamp((g('TI-705') - 140) / 90, 0, 1.6) / 330 / Math.max(g('FI-203') / 560, 0.25);
      st('TI-206', lag(g('TI-206'), 95 + 26 * Math.min(q, 1.3), 120, dt));
      st('AI-212', lag(g('AI-212'), 0.012 + 0.004 * Math.max(0, 121 - g('TI-206')), 400, dt));
      const ratio = g('FI-203') / Math.max(g('FI-201') * 0.7, 1), L = g('AI-212');
      const co2 = g('FI-201') > 30 ? clamp(6 + 900 * Math.exp(-4 * ratio) * (L / 0.012) ** 1.5 * (1 + 4 * u.foam), 0, 200) : g('AI-202');
      st('AI-202', lag(g('AI-202'), co2, 50, dt));
      st('PDI-204', lag(g('PDI-204'), 0.32 * (g('FI-201') / 800) ** 2 + 0.55 * u.foam, 20, dt));
      st('LI-205', clamp(g('LI-205') + (g('FI-203') * (1 - 0.15 * u.foam) - 900 * pos(S, 'LV-205')) / 45 * 100 / 3600 * dt, 0, 100));
      if (g('LI-205') <= 2 && np) ['P-203A', 'P-203B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'absorber level low-low (gas blow-by protection)'));
      // mol sieve dryers
      u.b = Math.min(1.25, u.b + dt * (g('FI-201') / 800) / 3000);
      st('TI-211', lag(g('TI-211'), 60 + (g('TI-705') - 50) * 1.22 * clamp(hot, 0, 1), 120, dt));
      const tr = g('TI-211'); u.r = Math.min(1, u.r + dt * (tr >= 240 ? 1 : tr >= 200 ? 0.3 : 0) / 1500);
      if (u.seq && !u.hold && u.b >= 0.8 && u.r >= 1) AGR.switchBed(S, 'auto');
      if (u.seq && u.hold && u.b >= 0.8) PL.raise('D-209.SEQ', 'Dryer sequence on hold: switching valve did not move', 2, { unit: 'agr' });
      st('XI-209', Math.min(u.b * 100, 100)); st('XI-210', u.r * 100);
      st('AI-208', lag(g('AI-208'), 0.05 + Math.max(0, u.b - 0.9) * 10, 30, dt));
    },
    switchBed(S, who) {
      const u = S.u.agr; u.bed = u.bed === 'A' ? 'B' : 'A'; u.b = 0.02; u.r = 0;
      PL.log('sys', `${who === 'auto' ? 'Dryer sequence' : 'Operator'}: bed D-209${u.bed} now on adsorption, D-209${u.bed === 'A' ? 'B' : 'A'} to regeneration.`);
    },
    eqActions: {
      'D-209': [
        { label: 'Switch dryer beds now', fn: S => { const u = S.u.agr; if (u.hold) return 'The switching valve does not move. Request the field to free it.'; if (u.r < 1) return `Standby bed is only ${Math.round(u.r * 100)} % regenerated. Switching to a wet bed would send water to the cold box.`; AGR.switchBed(S, 'op'); return 'Beds switched. Fresh bed on line.'; } },
        { label: 'Auto sequence on / off', fn: S => { const u = S.u.agr; u.seq = !u.seq; return `Dryer auto sequence ${u.seq ? 'ON' : 'OFF'}.`; } },
      ],
    },
    faults: [
      { id: 'agr-tv213', label: 'Lean amine runs too cold (bypass valve sticks shut)', apply: S => { S.vlv['TV-213'].stuck = true; S.vlv['TV-213'].pos = 0; } },
      { id: 'agr-foam', label: 'Amine foaming in the absorber', apply: S => { S.u.agr.foamOn = true; } },
      { id: 'agr-p203', label: 'Lean amine pump A trips', apply: S => { S.pmp['P-203A'].fault = true; PL.tripPump('P-203A', 'motor protection relay'); } },
      { id: 'agr-seq', label: 'Dryer switching valve sticks', apply: S => { S.u.agr.hold = true; S.u.agr.b = Math.max(S.u.agr.b, 0.76); } },
    ],
    g: [
      ['go', 75, 40, 'inl', 'From inlet'], ['L', '75,54 75,430 130,430', 'g', 'FI-201'], ['v', 20, 452, 'FI-201'],
      ['col', 130, 90, 80, 380, 'C-201', 'LI-205'], ['v', 222, 410, 'PDI-204'], ['t', 120, 82, 'Amine absorber', 12],
      ['L', '170,90 170,58 400,58 400,80', 'g', 'FI-201'], ['v', 210, 66, 'AI-202'],
      ['col', 380, 80, 44, 150, 'D-209A', null, 'D-209'], ['col', 440, 80, 44, 150, 'D-209B', null, 'D-209'], ['t', 432, 74, 'Mol sieve dryers', 12], ['L', '402,230 402,262 462,262 462,230', 'g'],
      ['v', 500, 100, 'XI-209'], ['v', 500, 145, 'XI-210'], ['v', 500, 190, 'AI-208'],
      ['L', '432,262 432,300 985,300 985,280', 'g', 'FI-201'], ['go', 940, 266, 'liq', 'To liquefaction'],
      ['L', '640,250 474,250 474,232', 'o'], ['ar', 474, 232, 'u'], ['t', 646, 254, 'Hot regeneration gas', 11], ['v', 640, 190, 'TI-211'],
      ['L', '170,470 170,530 560,530', 'a', 'FI-203'], ['cv', 300, 530, 'LV-205', 'b'], ['c', 348, 447, 'LIC-205'],
      ['hx', 577, 530, 'E-204'], ['L', '594,530 650,530 650,362 700,362', 'a', 'FI-203'], ['ar', 698, 362, 'r'], ['t', 446, 516, 'Lean / rich exchanger', 11],
      ['col', 700, 330, 70, 200, 'C-202'], ['t', 700, 322, 'Regenerator', 12], ['v', 790, 360, 'TI-206'], ['v', 778, 401, 'AI-212'],
      ['L', '960,470 770,470', 'o', 'FI-207'], ['ar', 774, 470, 'l'], ['t', 940, 456, 'Hot oil', 11], ['cv', 840, 470, 'FV-207'], ['c', 800, 488, 'TIC-206'],
      ['L', '735,530 735,550 930,550 930,90 860,90', 'a'], ['pump', 845, 90, 'P-203A'], ['pump', 845, 170, 'P-203B'], ['L', '930,170 860,170', 'a'],
      ['L', '830,90 800,90 800,30 300,30 300,130 210,130', 'a', 'FI-203'], ['L', '830,170 800,170 800,90', 'a'], ['cv', 350, 30, 'FV-203'], ['hx', 574, 30, 'Cooler'], ['L', '630,30 630,66 510,66 510,30', 'a'], ['cv', 534, 66, 'TV-213', 'b'], ['c', 240, 140, 'FIC-203'], ['c', 660, 44, 'TDIC-213'], ['v', 660, 104, 'TI-213'], ['v', 240, 200, 'FI-203'],
    ],
    m: [
      { id: 'C-201', t: 'col', x: -98, z: -78, r: 3.2, h: 40, label: 'Amine absorber C-201', tags: ['AI-202', 'PDI-204', 'LI-205'], sel: { k: 'ctl', id: 'FIC-203' } },
      { id: 'C-202', t: 'col', x: -62, z: -92, r: 3.6, h: 34, label: 'Amine regenerator C-202', tags: ['TI-206', 'AI-212', 'FI-207'], sel: { k: 'ctl', id: 'TIC-206' } },
      { id: 'P-203', t: 'pump', x: -78, z: -48, p: 'P-203A', p2: 'P-203B', label: 'Lean amine pumps P-203A/B', tags: ['FI-203'] },
      { id: 'D-209', t: 'col', x: -12, z: -88, r: 2.8, h: 15, twin: 9, label: 'Mol sieve dryers D-209A/B', tags: ['AI-208', 'XI-209', 'XI-210', 'TI-211'] },
    ],
  };

  // ================= 3. LIQUEFACTION =================
  // where the LNG temperature settles for a ratio of refrigerant to feed, with this precooling and this much ice in the cold box (the drawing shows it as a curve)
  PL.COLD = { lng: (R, pre, ice) => clamp(-157 + 48 * (2.26 - R) / 2.26 + 0.35 * (pre + 33) + 7 * ice, -164, -95) };
  const LIQ = {
    id: 'liq', tab: 'Liquefaction', name: 'Liquefaction train', short: 'LIQ', hue: '#21a6c4', pad: [-40, 60, 170, 90],
    blurb: 'The heart of the plant. Dry gas is precooled to about −33 °C with propane, heavies are stripped out in a scrub column, then a spiral-wound main cryogenic heat exchanger (the cold box) uses mixed refrigerant to take it to −157 °C. You balance feed against refrigerant, change temperatures slowly, and keep anything that freezes out of the exchanger.',
    kpis: ['FI-306', 'FI-301', 'TI-305', 'TI-302', 'PDI-307', 'AI-304'],
    pens: ['TI-305', 'FI-301', 'FI-309', 'TI-302', 'PDI-307', 'TI-308'],
    init(S, o) {
      const { T, V, P, C, F } = mk('liq');
      S.u.liq = { ice: o.ice ?? 0, trip: false, T0: -157, rate: 0, stress: 0, heavy: o.heavy ?? 1, derime: 0 };
      T('FI-301', { desc: 'Train feed gas', eu: 'kNm³/h', hi: 1100, dec: 0, v: 795, alm: { l: 400 } });
      T('TI-302', { desc: 'Feed after propane precooling', eu: '°C', lo: -50, hi: 40, v: -33, alm: { h: -25 } });
      T('LI-303', { desc: 'Scrub column bottoms level', eu: '%', v: 50, alm: { h: 80, l: 15 } });
      T('AI-304', { desc: 'Heavies (C5+) to the cold box', eu: 'ppmv', hi: 10, dec: 2, v: 0.3, alm: { h: 1, hh: 2 } });
      T('TI-305', { desc: 'LNG temperature out of the cold box', eu: '°C', lo: -170, hi: -90, v: -157, alm: { h: -150, hh: -146 } });
      T('FI-306', { desc: 'LNG rundown to storage', eu: 't/h', hi: 800, dec: 0, v: 556 });
      T('PDI-307', { desc: 'Cold box (MCHE) pressure drop', eu: 'bar', hi: 3, dec: 2, v: 0.9, alm: { h: 1.4, hh: 1.9 } });
      T('TI-308', { desc: 'Cold box temperature change rate', eu: '°C/min', hi: 15, dec: 1, v: 0, alm: { h: 3, hh: 6 } });
      T('FI-309', { desc: 'Mixed refrigerant to the cold box', eu: 't/h', hi: 2800, dec: 0, v: 1800 });
      T('XI-310', { desc: 'MR to feed ratio', eu: 't/kNm³', hi: 4, dec: 2, v: 2.26 });
      V('FV-301', { desc: 'Train feed valve', pos: 56.8 });
      V('XV-301', { desc: 'Train feed ESD valve', kind: 'xv', stroke: 15, pos: 100 });
      V('FV-309', { desc: 'MR Joule-Thomson valve', pos: 69 });
      V('LV-303', { desc: 'Scrub column level valve', pos: 32 });
      P('P-303A', { desc: 'Scrub column reflux pump A', rated: 45, run: true, partner: 'P-303B' });
      P('P-303B', { desc: 'Scrub column reflux pump B', rated: 45, partner: 'P-303A', auto: true });
      C('FIC-301', { desc: 'Train feed rate', pv: 'FI-301', out: 'FV-301', sp: 795, hi: 1100, kp: 0.4, ti: 10, op: 56.8, from: 'TIC-306', cas: () => S.ctl['TIC-306'].op * 11 });
      C('TIC-306', { desc: 'LNG temperature (sets the feed when FIC-301 is in CAS)', pv: 'TI-305', sp: -157, lo: -170, hi: -90, kp: 0.6, ti: 400, op: 72.3 });
      C('TIC-305', { drv: ['K-401'], desc: 'LNG temperature (MR JT valve)', pv: 'TI-305', out: 'FV-309', sp: -157, lo: -170, hi: -90, kp: 1.4, ti: 70, dir: -1, op: 69 });
      C('LIC-303', { desc: 'Scrub column level', pv: 'LI-303', out: 'LV-303', sp: 50, kp: 12, ti: 400, dir: -1, op: 32 });
      F('liq-cb', { at: 'E-305', label: 'Walk the cold box and look for cold spots', dur: 150, act: S => { const i = S.u.liq.ice; return i > 0.25 ? `Frost patches on the cold box shell around the middle bundle, and the dP gauge reads ${g('PDI-307').toFixed(2)} bar. Something is freezing inside: check CO₂, water and heavies upstream.` : i > 0.08 ? 'A faint frost line on one side of the shell. Worth watching.' : 'Cold box casing even, no cold spots, nitrogen purge flowing.'; } });
      F('liq-p303', { at: 'P-303', label: 'Check reflux pumps P-303A/B', dur: 75, act: S => S.pmp['P-303A'].fault ? 'P-303A has iced up at the seal and tripped. Isolated; B is your pump.' : 'Both reflux pumps fine, seal pots topped up.' });
      F('liq-sample', { at: 'D-306', label: 'Take an LNG rundown sample', dur: 200, act: S => `LNG sample: ${g('TI-305').toFixed(1)} °C, ${S.u.liq.heavy > 1.25 ? 'rich: high ethane and propane, density up' : S.u.liq.heavy < 0.85 ? 'lean: mostly methane, density down' : 'on spec'}. C5+ ${g('AI-304').toFixed(2)} ppm.` });
      reg(S, LIQ);
    },
    step(S, dt) {
      const u = S.u.liq;
      const xv = pos(S, 'XV-301');
      const F = u.derime > 0 ? 0 : 1400 * pos(S, 'FV-301') * xv * Math.sqrt(Math.max(0, g('PI-104') - 50) / 12) / Math.sqrt(1 + 2.2 * u.ice);
      st('FI-301', lag(g('FI-301'), F, 2, dt));
      const Fd = g('FI-301');
      if (S.ctl['FIC-301'].mode !== 'CAS') S.ctl['TIC-306'].op = clamp((S.ctl['FIC-301'].mode === 'MAN' ? Fd : S.ctl['FIC-301'].sp) / 11, 0, 100); // the master follows, so going to CAS is bumpless
      const cap = S.u.mrc ? S.u.mrc.mr : 2600;
      st('FI-309', lag(g('FI-309'), cap * pos(S, 'FV-309'), 3, dt));
      const c3 = S.u.mrc ? S.u.mrc.c3 : 1;
      const d = c3 * 800 / Math.max(Fd, 100);
      st('TI-302', lag(g('TI-302'), clamp(22 - 55 * d, -40, 25), 120, dt));
      // scrub column
      const nr = nrun(S, 'P-303A', 'P-303B');
      st('AI-304', lag(g('AI-304'), Fd > 30 ? Math.max(0.05, 0.25 + (nr === 0 ? 2.6 : (u.heavy - 1) * 1.6 / nr) + (nr === 2 ? -0.1 : 0)) + Math.max(0, g('TI-302') + 28) * 0.2 : g('AI-304'), 90, dt));
      st('LI-303', clamp(g('LI-303') + (Fd * 0.006 * u.heavy - 15 * pos(S, 'LV-303')) / 10 * 100 / 3600 * dt, 0, 100));
      S.pmp['P-303A'].load = S.pmp['P-303B'].load = Fd / 800;
      // cold box
      const R = g('FI-309') / Math.max(Fd, 50);
      // a feed step brings its heat at once, the bundle and the boiling refrigerant need minutes to follow: until then the box sees more load than FI-301 shows
      u.Fcold = Fd > (u.Fcold ?? Fd) ? lag(u.Fcold ?? Fd, Fd, 180, dt) : Fd; const Rq = g('FI-309') / Math.max(Fd + 2.5 * (Fd - u.Fcold), 50);
      st('XI-310', Fd > 30 ? Math.min(R, 4) : 0);
      const Tss = Fd > 50 ? PL.COLD.lng(Rq, g('TI-302'), u.ice) : g('FI-309') > 300 ? -162 : -100;
      const T = lag(g('TI-305'), Tss, Fd > 50 ? 90 : 1200, dt);
      st('TI-305', T);
      u.rate = lag(u.rate, (T - u.T0) / dt * 60, 20, dt); u.T0 = T;
      st('TI-308', Math.min(Math.abs(u.rate), 15));
      if (!u.trip && Math.abs(u.rate) > 6) { u.stress += dt; if (u.stress > 60) PL.raise('E-305.STRESS', 'Cold box thermal stress: temperature changed too fast for too long', 1, { live: true, unit: 'liq', crit: true }); } else u.stress = Math.max(0, u.stress - dt * 0.5);
      st('FI-306', lag(g('FI-306'), Fd * 0.7 * clamp(1 - Math.max(0, T + 157) / 40, 0.4, 1.02), 10, dt));
      // freezing contaminants build ice in the exchanger
      if (u.derime > 0) { u.derime -= dt; u.ice = Math.max(0, u.ice - dt / 500); if (u.derime <= 0) PL.log('sys', 'Cold box derime complete. Cool down again before feeding gas.'); }
      else u.ice = clamp(u.ice + dt * (Fd / 800) * (Math.max(0, g('AI-208') - 0.5) * 0.0009 + Math.max(0, g('AI-202') - 50) / 50 * 0.0009 + Math.max(0, g('AI-304') - 1) * 0.0007) - 0.00003 * dt, 0, 1.5);
      st('PDI-307', lag(g('PDI-307'), Fd > 10 ? 0.9 * (Fd / 800) ** 2 + 1.4 * u.ice : 0.05, 15, dt));
      // trips
      if (u.trip) S.vlv['XV-301'].cmd = 0; S.vlv['XV-301'].why = u.trip ? 'the train is tripped, reset it on E-305' : null; PL.hold('FIC-301', u.trip ? 'the train is tripped and XV-301 is shut' : null, true);
      if (!u.trip) {
        let why = '';
        if (T > -146 && Fd > 50) why = 'warm LNG out of the cold box';
        else if (g('PDI-307') > 1.9) why = 'cold box pressure drop high-high (freezing)';
        else if (S.u.tnk && S.u.tnk.blocked > 8 && Fd > 50) why = 'LNG rundown blocked: no tank inlet open';
        if (why) {
          u.trip = true; u.tripWhy = why; S.vlv['XV-301'].cmd = 0; const c = S.ctl['FIC-301']; c.mode = 'MAN'; c.op = 0;
          PL.raise('LIQ.TRIP', `Liquefaction train tripped: ${why}`, 1, { unit: 'liq', trip: true }); PL.log('sys', `Train trip: ${why}. Feed ESD XV-301 closed, FIC-301 to MAN at 0 %.`);
        }
      }
    },
    eqActions: {
      'E-305': [
        { label: 'Reset train trip', fn: S => { const u = S.u.liq; if (!u.trip) return 'Train is not tripped.'; if (g('TI-305') > -150) return `Cold box still too warm (${g('TI-305').toFixed(0)} °C). Keep the refrigerant circulating until it is below −150 °C.`; if (g('PDI-307') > 1.4) return 'Cold box pressure drop still high: derime it first.'; if (S.ctl['FIC-301'].op > 1) return 'Put FIC-301 in MAN at 0 % before resetting, so the feed does not slam in.'; u.trip = false; S.vlv['XV-301'].cmd = 100; S.vlv['XV-301'].why = null; PL.hold('FIC-301', null); PL.clearAlm('LIQ.TRIP'); PL.ack('LIQ.TRIP'); return 'Trip reset, feed ESD opening. Ramp FIC-301 up slowly: about 50 kNm³/h per minute.'; } },
        { label: 'Derime the cold box (10 min)', fn: S => { const u = S.u.liq; if (g('FI-301') > 20) return 'Feed must be stopped before you derime.'; if (u.ice < 0.05) return 'Nothing to derime: pressure drop is normal.'; u.derime = 600; return 'Deriming: warm dry gas is flowing through the cold box to sublime the ice. Ten minutes.'; } },
      ],
    },
    faults: [
      { id: 'liq-p303', label: 'Scrub column reflux pump A trips', apply: S => { S.pmp['P-303A'].fault = true; S.pmp['P-303B'].auto = false; PL.tripPump('P-303A', 'seal icing, motor overload'); } },
      { id: 'liq-rich', label: 'Richer feed gas arrives', apply: S => { S.u.liq.heavy = 1.6; PL.log('radio', 'Offshore: we brought a new well online. Your feed will be richer in ethane, propane and heavier.', 'Offshore'); } },
      { id: 'liq-lean', label: 'Leaner feed gas arrives', apply: S => { S.u.liq.heavy = 0.7; PL.log('radio', 'Offshore: we have shut in the rich wells for testing. Expect much leaner gas.', 'Offshore'); } },
    ],
    g: [
      ['go', 75, 40, 'agr', 'From dryers'], ['L', '75,54 75,130 227,130', 'g', 'FI-301'], ['xv', 98, 130, 'XV-301'], ['cv', 158, 130, 'FV-301', 'b'], ['c', 10, 172, 'FIC-301'], ['v', 10, 232, 'FI-301'], ['c', 380, 30, 'TIC-306'],
      ['hx', 246, 130, 'E-302'], ['t', 176, 182, 'Propane chillers', 11], ['L', '263,130 280,130 280,300 300,300', 'g', 'FI-301'], ['v', 148, 250, 'TI-302'], ['L', '246,113 246,80 260,80', 'r'], ['go', 320, 80, 'mrc', 'Propane loop'],
      ['col', 300, 200, 60, 260, 'C-303', 'LI-303'], ['t', 290, 192, 'Scrub column', 11], ['v', 160, 300, 'AI-304'],
      ['L', '330,460 330,520 450,520', 'p', 'LI-303'], ['cv', 390, 520, 'LV-303'], ['ar', 452, 520, 'r'], ['t', 380, 550, 'NGL to fractionation', 11], ['c', 160, 450, 'LIC-303'],
      ['pump', 420, 420, 'P-303A'], ['pump', 480, 420, 'P-303B'], ['L', '360,420 405,420', 'p'], ['L', '392,420 392,448 456,448 456,420 465,420', 'p'], ['L', '435,405 435,360', 'p'], ['L', '495,405 495,360 435,360', 'p'], ['L', '435,360 435,240 360,240', 'p'], ['t', 372, 232, 'Reflux', 11],
      ['L', '330,200 330,170 560,170 560,520 600,520', 'g', 'FI-301'],
      ['mche', 600, 60, 120, 470, 'E-305'], ['v', 735, 300, 'PDI-307'], ['v', 735, 345, 'TI-308'],
      ['L', '660,60 660,30 860,30 860,70', 'n', 'FI-306'], ['drum', 820, 70, 90, 46, null, 'D-306'], ['v', 722, 38, 'TI-305'], ['L', '910,93 960,93 960,250', 'n', 'FI-306'], ['go', 935, 278, 'tnk', 'LNG to tanks'], ['v', 836, 164, 'FI-306'], ['c', 802, 205, 'TIC-305'],
      ['go', 935, 450, 'mrc', 'MR compressor'], ['L', '960,456 960,420 740,420 740,380 720,380', 'r', 'FI-309'], ['cv', 820, 420, 'FV-309'], ['v', 760, 470, 'FI-309'], ['L', '720,520 780,520 780,540 960,540 960,484', 'r'], ['v', 735, 120, 'XI-310'],
    ],
    m: [
      { id: 'C-303', t: 'col', x: -102, z: 42, r: 2.8, h: 40, label: 'Scrub column C-303', tags: ['AI-304'], sel: { k: 'ctl', id: 'LIC-303' } },
      { id: 'E-302', t: 'drum', x: -70, z: 84, r: 2.8, len: 15, label: 'Propane chillers E-302', tags: ['TI-302'] },
      { id: 'E-305', t: 'mche', x: -28, z: 58, r: 4.8, h: 56, label: 'Main cryogenic heat exchanger E-305', st: S => S.u.liq.trip ? `TRIPPED: ${S.u.liq.tripWhy || 'train trip'}` : S.u.liq.derime > 0 ? `Deriming, ${Math.ceil(S.u.liq.derime / 60)} min to go` : '', tags: ['TI-305', 'PDI-307', 'TI-308', 'FI-309'], sel: { k: 'ctl', id: 'TIC-305' } },
      { id: 'D-306', t: 'drum', x: 14, z: 86, r: 2.2, len: 9, label: 'LNG flash drum D-306', tags: ['FI-306'], sel: { k: 'ctl', id: 'FIC-301' } },
      { id: 'P-303', t: 'pump', x: -86, z: 26, p: 'P-303A', p2: 'P-303B', label: 'Reflux pumps P-303A/B', tags: ['LI-303'] },
    ],
  };

  // ================= 4. REFRIGERANT COMPRESSORS =================
  const MRC = {
    id: 'mrc', tab: 'Compressors', name: 'Refrigerant compressors', short: 'MRC', hue: '#d9622b', pad: [115, 75, 100, 110],
    blurb: 'Two gas-turbine-driven compressor strings make the cold: the mixed refrigerant compressor K-401 and the propane compressor K-402. Hot afternoons cost power, low flow means surge, and a turbine trip warms the whole train within minutes. You protect the machines and match the refrigeration to the feed.',
    kpis: ['JI-403', 'TI-402', 'XI-405', 'XI-408', 'PI-409', 'TI-410'],
    pens: ['FI-404', 'XI-405', 'TI-402', 'SI-401', 'XI-408', 'PI-409'],
    init(S, o) {
      const { T, V, P, C, F } = mk('mrc');
      S.u.mrc = { filt: 0, filtRate: 0, gtf: 0, gtfRate: 0, surge: [], surge2: [], ambTgt: o.amb ?? 22, spd: 1, mr: 2600, c3: 1, lowFuel: 0, vac: 0 };
      T('SI-401', { desc: 'GT-401 speed', eu: '%', hi: 110, v: 100, alm: { l: 96 } });
      T('TI-402', { desc: 'GT-401 exhaust temperature', eu: '°C', hi: 700, dec: 0, v: 546, alm: { h: 585, hh: 600 } });
      T('JI-403', { desc: 'GT-401 power output', eu: 'MW', hi: 110, v: 78 });
      T('FI-404', { desc: 'MR compressor K-401 flow', eu: 't/h', hi: 3000, dec: 0, v: 1800 });
      T('XI-405', { desc: 'K-401 surge margin', eu: '%', lo: -20, hi: 100, v: 30, alm: { l: 10, ll: 4 } });
      T('VI-406', { desc: 'K-401 vibration', eu: 'mm/s', hi: 20, v: 2.4, alm: { h: 7, hh: 11 } });
      T('PI-407', { desc: 'K-401 lube oil pressure', eu: 'bar', hi: 4, dec: 2, v: 2.4, alm: { l: 1.7, ll: 1.2 } });
      T('XI-408', { desc: 'K-402 propane surge margin', eu: '%', lo: -20, hi: 100, v: 28, alm: { l: 10, ll: 4 } });
      T('PI-409', { desc: 'Propane compressor suction pressure', eu: 'barg', lo: -0.5, hi: 3, dec: 2, v: 0.35, alm: { l: 0.1, ll: 0.03, h: 1.1 } });
      T('TI-410', { desc: 'Ambient air temperature', eu: '°C', lo: -10, hi: 50, v: o.amb ?? 22 });
      T('JI-411', { desc: 'GT-401 available power', eu: 'MW', hi: 110, v: 87 });
      T('FI-412', { desc: 'Fuel gas to the gas turbines', eu: 't/h', hi: 60, v: 30 });
      T('PI-413', { desc: 'Propane compressor discharge pressure', eu: 'barg', hi: 25, v: 14.9, alm: { h: 18.5, hh: 20 } });
      T('TI-414', { desc: 'Propane compressor discharge temperature', eu: '°C', hi: 200, v: 64, alm: { h: 130, hh: 175 } });
      T('LI-415', { desc: 'Propane suction drum level', eu: '%', v: 6, alm: { h: 50, hh: 80 } });
      V('FV-404', { desc: 'K-401 anti-surge recycle valve', pos: 0, stroke: 2 });
      V('FV-408', { desc: 'K-402 hot gas bypass / anti-surge valve', pos: 0, stroke: 2 });
      P('K-401', { drv: 'Gas turbine GT-401', desc: 'MR compressor string (GT-401)', rated: 900, run: true, kind: 'comp' });
      P('K-402', { drv: 'Gas turbine GT-402', desc: 'Propane compressor string (GT-402)', rated: 600, run: true, kind: 'comp' });
      P('P-407B', { desc: 'K-401 auxiliary lube oil pump', rated: 12, auto: true });
      C('FIC-404', { track: false, desc: 'K-401 anti-surge', pv: 'FI-404', out: 'FV-404', sp: 1500, hi: 3000, kp: 1.2, ti: 4, op: 0 });
      C('PIC-409', { desc: 'Propane suction pressure (hot gas bypass)', pv: 'PI-409', out: 'FV-408', sp: 0.2, lo: -0.5, hi: 3, kp: 1.2, ti: 8, op: 0 });
      S.pmp['K-401'].permit = () => g('PI-407') < 1.5 ? 'Start permissive: lube oil pressure must be above 1.5 bar (start the aux oil pump).' : S.u.utl && g('PI-704') < 20 ? 'Start permissive: fuel gas header must be above 20 barg.' : null;
      S.pmp['K-402'].permit = () => g('LI-415') > 50 ? 'Start permissive: suction drum level must be below 50 %.' : S.u.utl && g('PI-704') < 20 ? 'Start permissive: fuel gas header must be above 20 barg.' : null;
      F('mrc-gtf', { at: 'K-401', label: 'Pulse-clean the GT-401 inlet air filters', dur: 240, act: S => { const u = S.u.mrc, was = u.gtf > 0.2; u.gtf = 0; u.gtfRate = 0; return was ? 'Ran the pulse-jet cleaning on the inlet filter house. Dust came off in clouds; filter dP is back near clean. GT-401 can breathe again.' : 'Pulse-cleaned the inlet filters. dP was already low.'; } });
      F('mrc-lube', { at: 'K-401', label: 'Switch the K-401 duplex lube oil filter', dur: 150, act: S => { const u = S.u.mrc, was = u.filt > 0.3; u.filt = 0; u.filtRate = 0; return was ? 'Switched to the clean filter. The dirty element is full of varnish. Oil pressure recovering.' : 'Switched filters; old element was fairly clean.'; } });
      F('mrc-walk', { at: 'K-401', label: 'Walk-around check on the K-401 string', dur: 90, act: S => `K-401 local panel: vibration ${g('VI-406').toFixed(1)} mm/s, oil ${g('PI-407').toFixed(2)} bar, exhaust ${g('TI-402').toFixed(0)} °C. ${S.u.mrc.gtf > 0.2 ? 'Inlet filter dP gauge is well into the yellow.' : 'Inlet filter dP normal.'} ${S.u.mrc.filt > 0.3 ? 'Lube filter dP gauge is in the red.' : ''}` });
      reg(S, MRC);
    },
    step(S, dt) {
      const u = S.u.mrc, K = S.pmp['K-401'], K2 = S.pmp['K-402'];
      st('TI-410', lag(g('TI-410'), u.ambTgt, 240, dt));
      const amb = g('TI-410');
      u.gtf = Math.min(1, u.gtf + u.gtfRate * dt);
      const avail = 92 * (1 - 0.0075 * (amb - 15)) * (1 - 0.16 * u.gtf);
      st('JI-411', avail);
      const fuelOK = !S.u.utl || g('PI-704') >= 18;
      if (!fuelOK && (K.run || K2.run)) { u.lowFuel += dt; if (u.lowFuel > 5) ['K-401', 'K-402'].forEach(k => S.pmp[k].run && PL.tripPump(k, 'gas turbine low fuel gas pressure (flame-out)')); } else u.lowFuel = 0;
      // lube oil
      u.filt = Math.min(1.6, u.filt + u.filtRate * dt);
      const aux = S.pmp['P-407B'];
      if (aux.auto && !aux.run && g('PI-407') < 1.6) { aux.run = true; PL.log('sys', 'P-407B auxiliary lube oil pump auto-started on low oil pressure.'); }
      st('PI-407', lag(g('PI-407'), Math.max(0, (K.run ? 2.4 - u.filt : 0.1) + (aux.run ? (K.run ? 0.75 : 1.8) : 0)), 5, dt));
      if (K.run && g('PI-407') < 1.2) PL.tripPump('K-401', 'lube oil pressure low-low');
      // MR compressor: flow, power, speed
      if (!K.run) S.vlv['FV-404'].force = 100; else if (S.vlv['FV-404'].force === 100) S.vlv['FV-404'].force = null; // recycle stands open whenever the machine is down, so every start is on full recycle
      const Q = K.run ? g('FI-309') + 1100 * pos(S, 'FV-404') : 0;
      st('FI-404', lag(g('FI-404'), Q, 1.5, dt));
      const req = 0.04 * g('FI-404') + 6;
      { const up = lag(u.spd, K.run ? Math.min(1, Math.cbrt(avail / Math.max(req, 1))) : 0, K.run ? 8 : 20, dt); u.spd = u.spd < 0.9 ? Math.min(up, u.spd + dt / 75) : up; } // a gas turbine string needs over a minute to run up
      st('SI-401', 100 * u.spd);
      u.mr = K.run ? 2600 * u.spd : 0;
      st('JI-403', lag(g('JI-403'), K.run ? Math.min(req, avail) : 0, 3, dt));
      st('TI-402', lag(g('TI-402'), K.run ? 470 + 85 * Math.min(req / avail, 1.1) + 40 * u.gtf : 120, K.run ? 20 : 200, dt));
      if (K.run && g('TI-402') > 600) PL.tripPump('K-401', 'GT-401 exhaust temperature high-high');
      const sm = K.run ? (g('FI-404') - 1350) / 1500 * 100 : 0;
      st('XI-405', clamp(sm, -20, 100)); S.tags['XI-405'].mute = !K.run || u.spd < 0.85; // the margin means nothing on a stopped machine or during run-up
      PL.needs('FIC-404', K.run, 'K-401 is stopped, the recycle valve is held open for the next start', 100, true); PL.needs('PIC-409', K2.run, 'K-402 is stopped, the bypass is held open for the next start', 100, true);
      u.kOn = K.run ? (u.kOn || 0) + dt : 0; // the first seconds of a start run on recycle, below the surge line
      if (K.run && u.kOn > 90 && sm < 0 && !(u.surge.length && S.t - u.surge[u.surge.length - 1] < 4)) {
        u.surge.push(S.t); u.surge = u.surge.filter(x => S.t - x < 120);
        PL.raise('K-401.SURGE', 'K-401 surge cycle detected', 1, { live: true, unit: 'mrc' }); st('VI-406', 14);
        if (u.surge.length >= 3) PL.tripPump('K-401', 'repeated surge');
      }
      st('VI-406', lag(g('VI-406'), K.run ? 2.4 + (u.kOn > 90 ? Math.max(0, 8 - sm) * 0.35 : 0) : 0, 6, dt));
      if (K.run && g('VI-406') > 11) PL.tripPump('K-401', 'vibration high-high');
      K.load = g('FI-404') / 2000;
      // propane string
      const fr = g('FI-301') / 800;
      u.c3 = K2.run ? clamp(1 - 0.012 * (amb - 22), 0.6, 1.1) : 0;
      st('PI-409', lag(g('PI-409'), K2.run ? 0.35 + 0.5 * (fr - 1) + 0.9 * pos(S, 'FV-408') + 0.01 * (amb - 22) : 2.2, 10, dt));
      const need = K2.run ? clamp((12 - (28 + 45 * (fr - 1))) / 70, 0, 1) * 100 : 0, v408 = S.vlv['FV-408'];
      v408.force = !K2.run ? 100 : need > S.ctl['PIC-409'].op + 1 ? need : null; if (need > S.ctl['PIC-409'].op + 1) v408.stroke = 3;
      const sm2 = K2.run ? 28 + 45 * (fr - 1) + 70 * pos(S, 'FV-408') : 0;
      st('XI-408', clamp(sm2, -20, 100)); S.tags['XI-408'].mute = !K2.run;
      if (K2.run && sm2 < 0 && !(u.surge2.length && S.t - u.surge2[u.surge2.length - 1] < 4)) {
        u.surge2.push(S.t); u.surge2 = u.surge2.filter(x => S.t - x < 120);
        PL.raise('K-402.SURGE', 'K-402 surge cycle detected', 1, { live: true, unit: 'mrc' });
        if (u.surge2.length >= 3) PL.tripPump('K-402', 'repeated surge');
      }
      if (K2.run && g('PI-409') < 0) { u.vac += dt; if (u.vac > 30) PL.raise('K-402.VAC', 'Propane suction below atmospheric: air can leak into the refrigerant', 1, { live: true, unit: 'mrc', crit: true }); } else u.vac = 0;
      K2.load = 0.6 + 0.4 * fr;
      // propane condenses against the ambient air, so a hot afternoon lifts the discharge pressure; hot gas bypass warms the discharge
      const Tc = amb + 24 * K2.load * clamp(u.c3, 0, 1), psat = Math.pow(10, 3.98292 - 819.296 / (Tc + 273.15 - 24.417)) - 1.013;
      st('PI-413', lag(g('PI-413'), K2.run ? psat : 5, K2.run ? 45 : 90, dt));
      st('TI-414', lag(g('TI-414'), K2.run ? 64 + 2.2 * (g('PI-413') - 15) + 45 * pos(S, 'FV-408') : amb + 5, 60, dt));
      u.fdp = u.fdp ?? g('FI-301'); u.sd = clamp((u.sd ?? 6) + Math.max(0, u.fdp - g('FI-301')) * 0.05 - 0.03 * dt, 5, 100); u.fdp = g('FI-301'); // chillers swell and throw liquid over when the load drops suddenly
      st('LI-415', lag(g('LI-415'), u.sd, 5, dt));
      if (K2.run && g('PI-413') > 20) PL.tripPump('K-402', 'discharge pressure high-high');
      if (K2.run && g('TI-414') > 175) PL.tripPump('K-402', 'discharge temperature high-high');
      if (K2.run && g('LI-415') > 80) PL.tripPump('K-402', 'suction drum level high-high');
      st('FI-412', lag(g('FI-412'), (K.run ? 0.25 * g('JI-403') : 0) + (K2.run ? 0.22 * 45 * (0.6 + 0.4 * fr) : 0), 5, dt));
    },
    faults: [
      { id: 'mrc-gtf', label: 'GT-401 inlet air filters blocking (dust storm)', apply: S => { S.u.mrc.gtfRate = 1 / 700; PL.log('radio', 'Security: a dust storm is coming in from the desert side. Visibility dropping.', 'Security'); } },
      { id: 'mrc-lube', label: 'Lube oil filter clogging on K-401', apply: S => { S.u.mrc.filtRate = 1 / 900; } },
      { id: 'mrc-heat', label: 'Hot afternoon: ambient climbs to 38 °C', apply: S => { S.u.mrc.ambTgt = 38; } },
      { id: 'mrc-k402', label: 'Propane compressor K-402 trips', apply: S => PL.tripPump('K-402', 'dry gas seal primary vent high') },
    ],
    g: [
      ['t', 20, 40, 'Mixed refrigerant string', 14], ['gt', 260, 140, 'K-401'], ['t', 140, 184, 'GT-401', 12],
      ['go', 75, 280, 'liq', 'From cold box'], ['L', '75,266 75,95 250,95 250,121', 'r', 'FI-404'], ['L', '284,140 420,140', 'r', 'FI-404'],
      ['fan', 420, 120, 140, 'E-404'], ['L', '560,140 640,140 640,240', 'r', 'FI-404'], ['go', 640, 256, 'liq', 'MR to cold box'],
      ['L', '330,140 330,70 250,70 250,95', 'r'], ['cv', 272, 70, 'FV-404'], ['c', 352, 18, 'FIC-404'],
      ['v', 700, 40, 'SI-401'], ['v', 700, 85, 'TI-402'], ['v', 700, 130, 'JI-403'], ['v', 700, 175, 'JI-411'], ['v', 840, 40, 'XI-405'], ['v', 840, 85, 'VI-406'], ['v', 840, 130, 'PI-407'], ['v', 840, 175, 'FI-404'],
      ['pump', 520, 250, 'P-407B'], ['t', 490, 222, 'Aux lube oil', 12], ['ld', 520, 235, 520, 200, 290, 200, 290, 166],
      ['t', 20, 330, 'Propane precooling string', 14], ['gt', 260, 430, 'K-402'], ['t', 120, 490, 'GT-402', 12],
      ['go', 75, 520, 'liq', 'From chillers'], ['L', '75,506 75,385 250,385 250,411', 'r'], ['L', '284,430 420,430', 'r'],
      ['fan', 420, 410, 140, 'E-408'], ['L', '560,430 600,430 600,470', 'r'], ['drum', 560, 470, 110, 44, null, 'D-408'], ['L', '670,492 720,492 720,545 110,545', 'r'], ['ar', 108, 545, 'l'],
      ['L', '330,430 330,360 250,360 250,385', 'r'], ['cv', 290, 360, 'FV-408', 'l'], ['c', 360, 310, 'PIC-409'],
      ['v', 890, 330, 'PI-413'], ['v', 890, 375, 'TI-414'], ['v', 890, 420, 'LI-415'], ['v', 760, 330, 'XI-408'], ['v', 760, 375, 'PI-409'], ['v', 760, 420, 'TI-410'], ['v', 760, 465, 'FI-412'],
    ],
    m: [
      { id: 'K-401', t: 'gt', x: 112, z: 46, w: 40, d: 13, p: 'K-401', label: 'MR compressor string K-401 / GT-401', tags: ['JI-403', 'TI-402', 'XI-405', 'VI-406', 'PI-407'], sel: { k: 'pmp', id: 'K-401' } },
      { id: 'K-402', t: 'gt', x: 112, z: 92, w: 36, d: 12, p: 'K-402', label: 'Propane compressor string K-402 / GT-402', tags: ['XI-408', 'PI-409', 'PI-413', 'TI-414', 'LI-415'], sel: { k: 'pmp', id: 'K-402' } },
      { id: 'E-404', t: 'cooler', x: 148, z: 120, w: 30, d: 14, label: 'Refrigerant air coolers E-404/E-408', tags: ['TI-410'] },
      { id: 'D-408', t: 'drum', x: 84, z: 120, r: 3, len: 16, label: 'Propane accumulator D-408', tags: ['PI-409'], sel: { k: 'ctl', id: 'PIC-409' } },
    ],
  };

  // ================= 5. LNG STORAGE + BOIL-OFF =================
  const TNK = {
    id: 'tnk', tab: 'LNG storage', name: 'LNG storage and boil-off', short: 'TNK', hue: '#4f8fd9', pad: [-300, 65, 230, 90],
    blurb: 'Two 180,000 m³ full-containment tanks hold the LNG at −162 °C, just above atmospheric pressure. Heat leaks in all the time, so LNG boils off and the BOG compressors send that gas to fuel. You keep tank pressure in a narrow band, choose top or bottom filling so the tank never stratifies, and swing tanks before they fill.',
    kpis: ['PI-503', 'LI-501', 'LI-502', 'FI-504', 'FI-505', 'XI-507'],
    pens: ['PI-503', 'FI-504', 'FI-505', 'LI-501', 'LI-502', 'XI-507'],
    init(S, o) {
      const { T, V, P, C, F } = mk('tnk');
      S.u.tnk = { fill: o.fill ?? 'top', strat: o.strat ?? 0.4, roll: 0, blocked: 0, dens: 0, dead: 0 };
      T('LI-501', { desc: 'LNG tank T-501 level', eu: '%', dec: 2, v: o.l501 ?? 62, alm: { h: 90, hh: 95, l: 8, ll: 4 } });
      T('LI-502', { desc: 'LNG tank T-502 level', eu: '%', dec: 2, v: o.l502 ?? 45, alm: { h: 90, hh: 95, l: 8, ll: 4 } });
      T('PI-503', { desc: 'Tank vapour pressure', eu: 'mbarg', hi: 320, dec: 0, v: 120, alm: { h: 210, hh: 250, l: 50, ll: 25 } });
      T('FI-504', { desc: 'Boil-off gas generated', eu: 't/h', hi: 100, v: 10 });
      T('FI-505', { desc: 'BOG compressors to fuel gas', eu: 't/h', hi: 60, v: 10 });
      T('FI-506', { desc: 'Boil-off to flare', eu: 't/h', hi: 100, v: 0 });
      T('XI-507', { desc: 'T-501 stratification (layer density difference)', eu: 'kg/m³', hi: 10, dec: 1, v: o.strat ?? 0.4, alm: { h: 2.5, hh: 4 } });
      T('FI-508', { desc: 'In-tank pump send-out', eu: 'm³/h', hi: 14000, dec: 0, v: 0 });
      V('XV-501', { desc: 'T-501 rundown inlet valve', kind: 'xv', stroke: 30, pos: o.into502 ? 0 : 100 });
      V('XV-502', { desc: 'T-502 rundown inlet valve', kind: 'xv', stroke: 30, pos: o.into502 ? 100 : 0 });
      V('XV-511', { desc: 'T-501 send-out valve', kind: 'xv', stroke: 30, pos: o.from501 ? 100 : 0 });
      V('XV-512', { desc: 'T-502 send-out valve', kind: 'xv', stroke: 30, pos: o.from501 ? 0 : 100 });
      V('FV-505', { desc: 'BOG compressor load (inlet guide vanes)', pos: 55 });
      V('PV-506', { desc: 'Tank pressure relief to flare', pos: 0, stroke: 4 });
      P('P-501A', { desc: 'In-tank loading pump A', rated: 180, run: !!o.loading, partner: 'P-501B' });
      P('P-501B', { desc: 'In-tank loading pump B', rated: 180, run: !!o.loading, partner: 'P-501A' });
      P('K-503A', { desc: 'BOG compressor A', rated: 160, run: true, kind: 'comp', partner: 'K-503B' });
      P('K-503B', { desc: 'BOG compressor B', rated: 160, run: !!o.loading, kind: 'comp', partner: 'K-503A', auto: !o.loading });
      C('PIC-503', { desc: 'Tank pressure (BOG compressor load)', pv: 'PI-503', out: 'FV-505', sp: 120, hi: 320, kp: 6, ti: 300, dir: -1, op: 55 });
      C('PIC-506', { desc: 'Tank pressure relief to flare', pv: 'PI-503', out: 'PV-506', sp: 230, hi: 320, kp: 3, ti: 10, dir: -1, op: 0 });
      F('tnk-ltd', { at: 'T-501', label: 'Run an LTD density profile on T-501', dur: 240, act: S => { const s = S.u.tnk.strat; return `LTD profile done: density difference top to bottom is ${s.toFixed(1)} kg/m³. ${s > 2.5 ? 'Clear layering: a heavy layer is sitting on the bottom. Change the filling mode to mix it.' : 'Tank is well mixed.'}`; } });
      F('tnk-k503', { at: 'K-503', label: 'Check BOG compressors K-503A/B', dur: 90, act: S => { const p = S.pmp['K-503A']; if (p.fault) { p.fault = false; return 'K-503A tripped on high discharge temperature: the cylinder cooling water valve was shut. Opened it; you can reset and restart it.'; } return 'Both BOG compressors look healthy, frost on the suction lines as normal.'; } });
      F('tnk-roof', { at: 'T-502', label: 'Inspect tank roof relief valves and gauges', dur: 180, act: S => { const f = S.tags['LI-502'].frozen; if (f) { S.tags['LI-502'].frozen = false; return 'Found the T-502 servo level gauge stuck: the displacer wire had iced. Freed it and cross-checked against the radar: reading live again.'; } return g('PI-503') > 240 ? 'Relief valve pilots on the roof are humming, close to lifting. Get the pressure down.' : 'Roof PSVs and vacuum breakers seated and dry. Level gauges agree.'; } });
      reg(S, TNK);
    },
    step(S, dt) {
      const u = S.u.tnk;
      const rd = g('FI-306') / 0.45; // m³/h of LNG
      const o1 = pos(S, 'XV-501'), o2 = pos(S, 'XV-502'), ot = o1 + o2;
      if (ot < 0.05 && rd > 50) u.blocked += dt; else u.blocked = 0;
      if (u.blocked > 3) PL.raise('TNK.BLOCK', 'LNG rundown has no tank inlet open', 1, { live: true, unit: 'tnk' });
      const s1 = pos(S, 'XV-511'), s2 = pos(S, 'XV-512'), stot = s1 + s2;
      const so = g('FI-601');
      st('FI-508', so);
      const ev = Math.max(0, g('FI-504') - g('FI-604')) / 0.45 / 2; // liquid boiled off, m³/h per tank
      const dL = (oin, sout) => (rd * (ot > 0 ? oin / ot : 0) - so * (stot > 0 ? sout / stot : 0) - ev) / 180000 * 100 / 3600 * dt;
      const L1 = clamp(u.L1 ?? g('LI-501'), 0, 100) + dL(o1, s1), L2 = clamp(u.L2 ?? g('LI-502'), 0, 100) + dL(o2, s2);
      u.L1 = L1; u.L2 = L2; st('LI-501', L1); st('LI-502', L2);
      { // balance as the board sees it: accumulation is worked out from the level gauges, so a stuck gauge shows up as a balance gap
        const Ls = g('LI-501') + g('LI-502'), dInv = u.Lprev == null ? 0 : (Ls - u.Lprev) / 100 * 180000 * 450 / dt * 3600; u.Lprev = Ls; u.accF = (u.accF ?? dInv) + (dInv - (u.accF ?? dInv)) * Math.min(1, dt / 60);
        PL.bal('tnk', 'in', 'LNG rundown FI-306', g('FI-306') * 1000, 0); PL.bal('tnk', 'in', 'Heat leak into tanks', 0, 2400); PL.bal('tnk', 'in', 'Vapour return from ship FI-604', g('FI-604') * 1000);
        PL.bal('tnk', 'out', 'Send-out to jetty FI-508', so * 450, 0); PL.bal('tnk', 'out', 'Boil-off to compressors FI-505', g('FI-505') * 1000, g('FI-505') * 1000 * 510 / 3600); PL.bal('tnk', 'out', 'Boil-off to flare FI-506', g('FI-506') * 1000, g('FI-506') * 1000 * 510 / 3600);
        PL.balAcc('tnk', u.accF, 2400 - (g('FI-505') + g('FI-506')) * 1000 * 510 / 3600);
      }
      [[L1, 'XV-501', 'T-501'], [L2, 'XV-502', 'T-502']].forEach(([l, xv, t]) => { S.vlv[xv].why = l >= 95 ? `${t} level is high-high` : null; if (l < 93) PL.clearAlm(t + '.LAHH'); if (l >= 95 && S.vlv[xv].cmd > 0) { S.vlv[xv].cmd = 0; PL.raise(t + '.LAHH', `${t} independent high-high level: rundown inlet closed`, 1, { unit: 'tnk', trip: true }); } if (l >= 99.5) PL.raise(t + '.OVF', `${t} overfilled into the outer tank`, 1, { live: true, unit: 'tnk', crit: true }); });
      const np = nrun(S, 'P-501A', 'P-501B');
      if (np && ((s1 > 0.5 && L1 < 4) || (s2 > 0.5 && L2 < 4))) ['P-501A', 'P-501B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'tank level low-low (pump suction)'));
      if (np && stot < 0.05) { u.dead += dt; if (u.dead > 20) ['P-501A', 'P-501B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'minimum flow: no send-out valve open')); } else u.dead = 0;
      S.pmp['P-501A'].load = S.pmp['P-501B'].load = np ? so / (np * 7000) : 0;
      // stratification in T-501
      if (S.u.liq) u.dens = lag(u.dens, (S.u.liq.heavy - 1) * 8, 600, dt);
      const fillT1 = o1 > 0.5 && rd > 100, k = rd / 1235;
      if (fillT1 && ((u.dens > 0.5 && u.fill === 'bottom') || (u.dens < -0.5 && u.fill === 'top'))) u.strat += Math.abs(u.dens) * 0.0012 * k * dt;
      else u.strat = lag(u.strat, 0.3, fillT1 ? 500 : 2500, dt);
      if (u.strat > 5) { u.strat = 0.6; u.roll = 70; PL.raise('T-501.ROLL', 'Rollover in T-501: stratified layers mixed suddenly, massive boil-off', 1, { unit: 'tnk', crit: true }); PL.log('sys', 'T-501 rollover. Boil-off is many times normal.'); }
      u.roll = lag(u.roll, 0, 300, dt); if (u.roll < 5) PL.clearAlm('T-501.ROLL');
      st('XI-507', u.strat);
      // boil-off and tank pressure
      const amb = S.u.mrc ? g('TI-410') : 22;
      const flash = g('FI-306') * Math.max(0, g('TI-305') + 160) / 100 * 0.25;
      const bog = 6 * (1 + 0.3 * (amb - 22) / 20) + flash + (S.u.jty ? g('FI-604') : 0) + u.roll + so * 0.0004;
      st('FI-504', lag(g('FI-504'), bog, 10, dt));
      const nk = nrun(S, 'K-503A', 'K-503B');
      st('FI-505', lag(g('FI-505'), nk * 18 * pos(S, 'FV-505'), 4, dt));
      S.pmp['K-503A'].load = S.pmp['K-503B'].load = pos(S, 'FV-505');
      st('FI-506', lag(g('FI-506'), 70 * pos(S, 'PV-506'), 3, dt));
      const vs = (200 - L1 - L2) / 200;
      let P = g('PI-503') + (g('FI-504') - g('FI-505') - g('FI-506')) / (100 * (0.2 + vs)) * dt;
      if (P > 290) { PL.raise('TNK.PSV', 'Tank relief valves lifting: boil-off venting to atmosphere', 1, { live: true, unit: 'tnk', crit: true }); P = 290; }
      if (P < 15) { PL.raise('TNK.VAC', 'Tank vacuum breakers open: air entering the tank vapour space', 1, { live: true, unit: 'tnk', crit: true }); P = 15; }
      st('PI-503', P);
    },
    eqActions: {
      'T-501': [
        { label: 'Fill T-501 from the top', fn: S => { S.u.tnk.fill = 'top'; return 'Rundown into T-501 switched to the top fill line. Use it for LNG denser than what is in the tank: it sinks and mixes.'; } },
        { label: 'Fill T-501 from the bottom', fn: S => { S.u.tnk.fill = 'bottom'; return 'Rundown into T-501 switched to the bottom fill line. Use it for LNG lighter than what is in the tank: it rises and mixes.'; } },
      ],
    },
    faults: [
      { id: 'tnk-k503', label: 'BOG compressor A trips', apply: S => { S.pmp['K-503A'].fault = true; S.pmp['K-503B'].auto = false; PL.tripPump('K-503A', 'high discharge temperature'); } },
      { id: 'tnk-lt', label: 'T-502 level gauge freezes', apply: S => { S.tags['LI-502'].frozen = true; } },
    ],
    g: [
      ['go', 75, 40, 'liq', 'LNG rundown'], ['L', '75,54 75,90 520,90', 'n', 'FI-306'],
      ['L', '180,90 180,130', 'n'], ['xv', 180, 112, 'XV-501'], ['L', '440,90 440,130', 'n'], ['xv', 440, 112, 'XV-502'],
      ['lngt', 90, 130, 180, 260, 'LI-501', 'T-501'], ['lngt', 350, 130, 180, 260, 'LI-502', 'T-502'],
      ['v', 90, 400, 'LI-501'], ['v', 350, 400, 'LI-502'], ['v', 90, 445, 'XI-507'],
      ['L', '180,390 180,500 620,500', 'n', 'FI-508'], ['xv', 230, 500, 'XV-511'], ['L', '440,390 440,500', 'n'], ['xv', 490, 500, 'XV-512'], ['pump', 140, 334, 'P-501A'], ['pump', 400, 334, 'P-501B'],
      ['L', '620,500 940,500 940,480', 'n', 'FI-508'], ['go', 940, 466, 'jty', 'To the jetty'], ['v', 720, 512, 'FI-508'],
      ['L', '230,130 230,60 640,60', 'g', 'FI-504'], ['L', '490,130 490,60', 'g'], ['v', 300, 18, 'PI-503'], ['v', 440, 18, 'FI-504'],
      ['L', '640,60 640,200 680,200', 'g', 'FI-505'], ['comp', 700, 200, 'K-503A'], ['comp', 700, 300, 'K-503B'], ['L', '640,200 640,300 676,300', 'g'],
      ['L', '724,200 800,200 800,300 724,300', 'g'], ['L', '800,250 940,250 940,230', 'g', 'FI-505'], ['go', 940, 216, 'utl', 'Fuel gas'], ['cv', 866, 250, 'FV-505'], ['c', 820, 280, 'PIC-503'], ['v', 820, 340, 'FI-505'],
      ['L', '640,60 860,60 860,30', 'g', 'FI-506'], ['cv', 760, 60, 'PV-506'], ['ar', 860, 28, 'u'], ['t', 872, 34, 'To flare', 12], ['c', 820, 80, 'PIC-506'], ['v', 640, 400, 'FI-506'],
    ],
    m: [
      { id: 'T-501', t: 'lngtank', x: -362, z: 66, r: 31, h: 38, lvl: 'LI-501', label: 'LNG tank T-501', tags: ['LI-501', 'PI-503', 'XI-507'], sel: { k: 'ctl', id: 'PIC-503' } },
      { id: 'T-502', t: 'lngtank', x: -282, z: 66, r: 31, h: 38, lvl: 'LI-502', label: 'LNG tank T-502', tags: ['LI-502', 'PI-503'], sel: { k: 'pmp', id: 'P-501A' } },
      { id: 'K-503', t: 'comp', x: -212, z: 44, p: 'K-503A', label: 'BOG compressors K-503A/B', tags: ['FI-505', 'FI-504'], sel: { k: 'pmp', id: 'K-503A' } },
    ],
  };

  // ================= 6. JETTY AND SHIP LOADING =================
  const JTY = {
    id: 'jty', main: [370, 110, 350, 260], tab: 'Jetty', name: 'Jetty and ship loading', short: 'JTY', hue: '#c9a227', pad: [-280, 150, 190, 60],
    blurb: 'An LNG carrier is moored alongside with four loading arms: three for liquid and one for vapour return. You cool the line down before you ramp up, load at up to 12,000 m³/h, keep the ship\'s tank pressure in check through the vapour return, slow down to top off, and stop before the wind or the ship\'s movement does it for you.',
    kpis: ['LC-SHIP', 'FI-601', 'PI-602', 'PI-603', 'TI-605', 'XI-607'],
    pens: ['FI-601', 'PI-602', 'PI-603', 'TI-605', 'XI-606', 'XI-607'],
    init(S, o) {
      const { T, V, C, F } = mk('jty');
      S.u.jty = { gust: 0, windTgt: o.wind ?? 14, moor: 1, ers: false, esd: false, flash: 0, surge: 0, xv0: null };
      T('LC-SHIP', { desc: 'Carrier cargo tanks filled', eu: '%', dec: 1, v: o.cargo ?? 22, alm: { h: 97, hh: 98.5 } });
      T('FI-601', { desc: 'LNG loading rate', eu: 'm³/h', hi: 14000, dec: 0, v: 0 });
      T('PI-602', { desc: 'Loading arm pressure', eu: 'barg', hi: 16, v: 1, alm: { h: 9, hh: 11 } });
      T('PI-603', { desc: 'Carrier cargo tank pressure', eu: 'mbarg', hi: 300, dec: 0, v: 110, alm: { h: 170, hh: 210 } });
      T('FI-604', { desc: 'Vapour return to shore', eu: 't/h', hi: 40, v: 1.5 });
      T('TI-605', { desc: 'Loading line temperature', eu: '°C', lo: -170, hi: 40, dec: 0, v: o.lineT ?? -152 });
      T('XI-606', { desc: 'Carrier drift from its berth position', eu: 'm', hi: 6, dec: 1, v: 0.3, alm: { h: 2, hh: 3 } });
      T('XI-607', { desc: 'Wind speed at the berth', eu: 'kn', hi: 60, dec: 0, v: o.wind ?? 14, alm: { h: 30, hh: 38 } });
      V('XV-601', { desc: 'Shore loading ESD valve', kind: 'xv', stroke: 30, pos: o.loading ? 100 : 0 });
      V('FV-601', { desc: 'Loading flow control valve', pos: o.loading ? 72 : 0 });
      V('XV-604', { desc: 'Vapour return ESD valve', kind: 'xv', stroke: 20, pos: 100 });
      V('FV-603', { desc: 'Vapour return control valve', pos: o.loading ? 50 : 6 });
      C('FIC-601', { desc: 'LNG loading rate', pv: 'FI-601', out: 'FV-601', sp: o.loading ? 10000 : 2000, hi: 14000, kp: 0.3, ti: 10, op: o.loading ? 72 : 0, mode: o.loading ? 'AUTO' : 'MAN', track: false });
      C('PIC-603', { desc: 'Carrier tank pressure (vapour return)', pv: 'PI-603', out: 'FV-603', sp: 110, hi: 300, kp: 1.5, ti: 60, dir: -1, op: o.loading ? 50 : 6 });
      F('jty-moor', { at: 'ARMS', label: 'Tighten mooring lines and check the hooks', dur: 300, act: S => { S.u.jty.moor = 0.55; return 'Mooring crew re-tensioned all lines with the ship\'s winches. Hook load monitors even. The ship will hold position much better now.'; } });
      F('jty-arm', { at: 'ARMS', label: 'Inspect loading arms and the ERS couplings', dur: 120, act: S => `Arms ${S.u.jty.ers ? 'are released: the ERS couplings parted. They need re-connecting by the arm crew.' : 'connected, swivels frosted evenly, no drips.'} Position monitor shows ${g('XI-606').toFixed(1)} m drift.` });
      F('jty-vr', { at: 'ARMS', label: 'Free the vapour return valve XV-604', dur: 180, act: S => { const v = S.vlv['XV-604']; if (v.stuck) { v.stuck = false; v.cmd = 100; return 'XV-604 actuator had lost its air supply after a hose split. Replaced the hose; the valve is open again.'; } return 'XV-604 strokes fine.'; } });
      reg(S, JTY);
    },
    step(S, dt) {
      const u = S.u.jty;
      // weather and drift
      u.gust = lag(u.gust, (Math.random() - 0.5) * Math.max(4, g('XI-607') * 0.25), 6, dt);
      st('XI-607', Math.max(0, lag(g('XI-607'), u.windTgt, 180, dt) + u.gust * dt * 0.2));
      const w = g('XI-607');
      st('XI-606', lag(g('XI-606'), 0.3 + Math.max(0, w - 20) * 0.13 * u.moor + Math.max(0, u.gust) * 0.05, 25, dt));
      // loading flow
      const np = nrun(S, 'P-501A', 'P-501B');
      const src = Math.min(1, pos(S, 'XV-511') + pos(S, 'XV-512'));
      const xv = pos(S, 'XV-601');
      let F = np && !u.ers ? Math.min(np * 7000, 14000 * pos(S, 'FV-601')) * xv * src : 0;
      if (g('TI-605') > -130) F *= 0.6;
      st('FI-601', lag(g('FI-601'), F, 4, dt));
      const Fl = g('FI-601');
      st('TI-605', lag(g('TI-605'), Fl > 150 ? -160 : 15, Fl > 150 ? Math.max(30, 3e5 / Fl) : 7200, dt));
      if (Fl > 2500 && g('TI-605') > -120) { PL.raise('JTY.COLD', 'Loading line not cooled down: flashing and thermal shock in the arms', 1, { live: true, unit: 'jty', crit: true }); u.flash = 3; u.shock = (u.shock || 0) + dt; } else { u.flash = lag(u.flash, 0, 20, dt); u.shock = 0; }
      if (u.shock > 15 && !u.esd) { u.esd = true; u.shock = 0; S.vlv['XV-601'].cmd = 0; ['P-501A', 'P-501B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'ESD-1 from the jetty')); PL.raise('JTY.ESD1', 'ESD-1: gas detected at the loading arms, a swivel joint leaks after the cold shock', 1, { unit: 'jty', trip: true }); }
      const dx = (xv - (u.xv0 ?? xv)) / dt; u.xv0 = xv;
      u.surge = lag(u.surge, Math.max(0, -dx) * (Fl / 12000) * 160, 4, dt);
      st('PI-602', lag(g('PI-602'), 1 + 6 * (Fl / 12000) ** 2 + u.surge + u.flash, 2, dt));
      if (g('PI-602') >= 11 && np) { ['P-501A', 'P-501B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'loading arm pressure high-high')); S.vlv['XV-601'].cmd = 0; }
      if (Fl > 50) st('LC-SHIP', Math.min(100, g('LC-SHIP') + Fl / 174000 * 100 / 3600 * dt));
      if (g('LC-SHIP') >= 98.5 && S.vlv['XV-601'].cmd > 0) { S.vlv['XV-601'].cmd = 0; S.vlv['XV-601'].stroke = 12; PL.raise('SHIP.LAHH', 'Carrier cargo tank high-high level: ship ESD stopped loading', 1, { unit: 'jty', trip: true }); PL.log('radio', 'Ship: high-high level alarm in cargo tank 3, our ESD has tripped the loading!', 'Ship'); }
      // ship tank pressure and vapour return
      const vd = 1.5 + Fl * 0.0012;
      const ret = 30 * pos(S, 'FV-603') * pos(S, 'XV-604') * clamp((g('PI-603') - 40) / 70, 0, 1.6);
      st('FI-604', lag(g('FI-604'), ret, 3, dt));
      let P = g('PI-603') + (vd - g('FI-604')) / 40 * dt;
      if (P > 230) { PL.raise('SHIP.VENT', 'Carrier cargo tank relief valves venting to the mast riser', 1, { live: true, unit: 'jty', crit: true }); P = 230; }
      st('PI-603', Math.max(20, P));
      // emergency shutdown and release
      const d = g('XI-606');
      if (!u.esd && d > 3 && (Fl > 50 || np)) { u.esd = true; S.vlv['XV-601'].cmd = 0; ['P-501A', 'P-501B'].forEach(p => S.pmp[p].run && PL.tripPump(p, 'ESD-1 from the jetty')); PL.raise('JTY.ESD1', 'ESD-1: carrier outside the arm envelope, loading stopped', 1, { unit: 'jty', trip: true }); }
      if (!u.ers && d > 4.2) { u.ers = true; const wet = g('FI-601') > 300; PL.raise('JTY.ERS', wet ? 'ERS release with LNG still flowing: spill at the manifold' : 'ESD-2: loading arms released at the ERS (dry break)', 1, { unit: 'jty', trip: true, crit: wet }); PL.log('sys', wet ? 'Arms released under flow. LNG spilled onto the ship\'s manifold drip tray and water curtain.' : 'Arms released cleanly. The ship can move off the berth safely.'); }
    },
    eqActions: {
      'ARMS': [
        { label: 'ESD-1: stop loading now', fn: S => { S.vlv['XV-601'].cmd = 0; ['P-501A', 'P-501B'].forEach(p => S.pmp[p].run && PL.stopPump(p)); PL.log('op', 'Operator ESD-1: loading stopped.'); return 'ESD-1 activated: loading pumps stopped, shore ESD valve closing over 30 s. Arms stay connected.'; } },
        { label: 'Reset ESD-1', fn: S => { const u = S.u.jty; if (!u.esd) return 'ESD-1 is not active.'; if (g('XI-606') > 2) return 'Ship is still outside the safe envelope.'; u.esd = false; PL.clearAlm('JTY.ESD1'); PL.ack('JTY.ESD1'); return 'ESD-1 reset. Restart the pumps and ramp up again when ready.'; } },
      ],
    },
    faults: [
      { id: 'jty-wind', label: 'A squall approaches the berth', apply: S => { S.u.jty.windTgt = 44; PL.log('radio', 'Port control: squall line approaching, gusts of 40 knots plus expected within 15 minutes.', 'Port control'); } },
      { id: 'jty-warm', label: 'Loading line has warmed up', apply: S => { S.tags['TI-605'].v = -25; } },
      { id: 'jty-vr', label: 'Vapour return valve fails closed', apply: S => { const v = S.vlv['XV-604']; v.cmd = 0; v.pos = 0; v.stuck = true; } },
      { id: 'jty-p501', label: 'In-tank loading pump A trips', apply: S => PL.tripPump('P-501A', 'motor current high') },
    ],
    g: [
      ['go', 75, 40, 'tnk', 'From LNG tanks'], ['L', '75,54 75,200 360,200', 'n', 'FI-601'], ['xv', 160, 200, 'XV-601'], ['cv', 250, 200, 'FV-601'], ['c', 150, 92, 'FIC-601'], ['v', 20, 230, 'FI-601'], ['v', 20, 275, 'TI-605'], ['v', 20, 320, 'PI-602'],
      ['L', '360,200 500,200', 'n', 'FI-601'], ['arm', 380, 200], ['arm', 430, 200], ['arm', 480, 200], ['arm', 560, 200], ['t', 380, 120, 'Loading arms: 3 liquid, 1 vapour return', 12], ['eqb', 380, 66, 'ARMS', 'ESD-1 and loading arms', 172],
      ['L', '560,200 560,150 760,150 760,100 810,100', 'g', 'FI-604'], ['cv', 690, 150, 'FV-603'], ['xv', 620, 150, 'XV-604'], ['c', 690, 26, 'PIC-603'], ['go', 870, 100, 'tnk', 'Vapour to tanks'],
      ['carrier', 260, 300], ['v', 560, 470, 'LC-SHIP'], ['v', 700, 470, 'PI-603'], ['v', 840, 470, 'FI-604'], ['v', 840, 260, 'XI-606'], ['v', 840, 305, 'XI-607'],
    ],
    m: [
      { id: 'ARMS', t: 'arms', x: -252, z: 192, label: 'Loading arms and ERS', tags: ['FI-601', 'PI-602', 'TI-605', 'XI-606'], sel: { k: 'ctl', id: 'FIC-601' } },
      { id: 'SHIP', t: 'carrier', x: -250, z: 228, label: 'LNG carrier', tags: ['LC-SHIP', 'PI-603', 'FI-604'], sel: { k: 'ctl', id: 'PIC-603' } },
      { id: 'JCR', t: 'bld', x: -196, z: 160, w: 16, d: 10, h: 7, col: 0xe8e2d4, label: 'Jetty control building', tags: ['XI-607'] },
    ],
  };

  // ================= 7. UTILITIES: POWER, HOT OIL, FUEL GAS, FLARE =================
  const UTL = {
    id: 'utl', tab: 'Utilities', name: 'Power, fuel and flare', short: 'UTL', hue: '#3aa17e', pad: [-205, -70, 110, 90],
    blurb: 'The terminal makes its own electricity with gas turbine generators, heats the amine regenerator and the dryers with a fired hot-oil system, and runs a fuel gas header fed by boil-off and topped up from the feed. Anything with nowhere else to go goes to the flare. You keep enough spinning reserve that one generator trip does not black out the site.',
    kpis: ['JI-702', 'XI-709', 'PI-704', 'TI-705', 'FI-FLR', 'LI-708'],
    pens: ['JI-701', 'JI-702', 'PI-704', 'TI-705', 'FI-706', 'FI-FLR'],
    init(S, o) {
      const { T, V, P, C, F } = mk('utl');
      S.u.utl = { mk: 44, heater: 'run', purge: 0, shed: 0, rt: {}, neShed: false };
      T('JI-701', { desc: 'Site power demand', eu: 'MW', hi: 120, v: 54 });
      T('JI-702', { desc: 'Power generated', eu: 'MW', hi: 120, v: 54 });
      T('FI-FLR', { desc: 'Flow to flare', eu: 't/h', hi: 300, dec: 1, unit: 'all', v: 0.4, alm: { h: 10, hh: 60 } });
      T('PI-704', { desc: 'Fuel gas header pressure', eu: 'barg', hi: 40, v: 25, alm: { h: 33, l: 21, ll: 18 } });
      T('TI-705', { desc: 'Hot oil supply temperature', eu: '°C', hi: 300, dec: 0, v: 230, alm: { l: 205, h: 260, hh: 275 } });
      T('FI-706', { desc: 'Hot oil circulation', eu: 'm³/h', hi: 1200, dec: 0, v: 900, alm: { l: 650 } });
      T('LI-708', { desc: 'Flare knock-out drum level', eu: '%', v: 12, alm: { h: 50, hh: 75 } });
      T('XI-709', { desc: 'Spinning reserve', eu: 'MW', hi: 100, v: 24, alm: { l: 8 } });
      V('FV-704', { desc: 'Fuel gas make-up from feed', pos: 58 });
      V('FV-705', { desc: 'Hot oil heater fuel valve', pos: 55 });
      P('GTG-701A', { drv: 'Gas turbine', desc: 'Gas turbine generator A', rated: 400, run: true, kind: 'gen', partner: 'GTG-701C' });
      P('GTG-701B', { drv: 'Gas turbine', desc: 'Gas turbine generator B', rated: 400, run: true, kind: 'gen', partner: 'GTG-701C' });
      P('GTG-701C', { drv: 'Gas turbine', desc: 'Gas turbine generator C (standby)', rated: 400, kind: 'gen', auto: o.gtgAuto ?? true });
      P('P-706A', { desc: 'Hot oil pump A', rated: 90, run: true, partner: 'P-706B' });
      P('P-706B', { desc: 'Hot oil pump B', rated: 90, partner: 'P-706A', auto: true });
      P('P-708', { desc: 'Flare KO drum pump', rated: 20, auto: true });
      C('PIC-704', { desc: 'Fuel gas header pressure (make-up)', pv: 'PI-704', out: 'FV-704', sp: 25, hi: 40, kp: 1.5, ti: 20, op: 58 });
      C('TIC-705', { desc: 'Hot oil supply temperature', pv: 'TI-705', out: 'FV-705', sp: 230, hi: 300, kp: 1.2, ti: 90, op: 55 });
      F('utl-gtg', { at: 'GTG-701', label: 'Inspect GTG-701A and clear the fault', dur: 240, act: S => { const p = S.pmp['GTG-701A']; if (p.fault) { p.fault = false; return 'GTG-701A tripped on a flame detector fault: a dirty UV scanner lens. Cleaned and tested it. Reset the trip and restart the unit; it takes 90 s to synchronise.'; } return 'GTG-701A enclosure, fuel skid and exhaust look normal.'; } });
      F('utl-ko', { at: 'D-708', label: 'Drain the flare KO drum to the closed drain', dur: 180, act: S => { st('LI-708', Math.max(0, g('LI-708') - 30)); return 'Drained about 30 % of the KO drum to the closed drain system. Mostly condensate with some water.'; } });
      F('utl-oil', { at: 'H-705', label: 'Look at the hot oil heater burners', dur: 90, act: S => S.u.utl.heater === 'run' ? `Burners even and blue, hot oil outlet ${g('TI-705').toFixed(0)} °C locally.` : 'Heater is dark: it tripped. It needs a purge and relight from the DCS.' });
      reg(S, UTL);
    },
    step(S, dt) {
      const u = S.u.utl;
      const amb = S.u.mrc ? g('TI-410') : 22;
      // power balance: a generator counts once it has synchronised, 90 s after starting
      const gens = ['GTG-701A', 'GTG-701B', 'GTG-701C'];
      gens.forEach(id => { const p = S.pmp[id], was = u.rt[id] ?? (p.run ? 200 : 0); u.rt[id] = p.run ? was + dt : 0; if (p.run && was < 90 && u.rt[id] >= 90) PL.log('sys', `${id} synchronised to the site grid.`); });
      const capOne = 44 * (1 - 0.006 * (amb - 15));
      const nGen = gens.filter(id => S.pmp[id].run && u.rt[id] >= 90).length, capBase = nGen * capOne;
      // peak rating: the running machines can carry 20 % extra for up to 10 minutes, giving the operator time to start the standby
      const wantPeak = nGen > 0 && g('JI-701') > capBase + 0.3 && u.neShed;
      u.peakT = wantPeak ? (u.peakT || 0) + dt : Math.max(0, (u.peakT || 0) - dt * 0.5);
      const onPeak = wantPeak && u.peakT < 600;
      if (!onPeak) PL.clearAlm('UTL.PEAK');
      if (onPeak && !S.alarms['UTL.PEAK']) PL.raise('UTL.PEAK', 'Generators on peak rating: start the standby generator within 10 minutes', 2, { unit: 'utl' });
      const cap = capBase * (onPeak ? 1.2 : 1);
      const pw = { 'P-203A': 3.5, 'P-203B': 3.5, 'P-501A': 2.4, 'P-501B': 2.4, 'K-503A': 3, 'K-503B': 3, 'P-706A': 1.5, 'P-706B': 1.5, 'P-103A': 0.4, 'P-103B': 0.4, 'P-303A': 0.6, 'P-303B': 0.6, 'P-708': 0.2 };
      let dem = 18 + 14 * clamp(g('FI-301') / 800, 0, 1.3) + (u.neShed ? 0 : 12); for (const k in pw) if (S.pmp[k] && S.pmp[k].run) dem += pw[k];
      st('JI-701', lag(g('JI-701'), dem, 3, dt));
      st('JI-702', lag(g('JI-702'), Math.min(g('JI-701'), cap), 2, dt));
      st('XI-709', Math.max(0, cap - g('JI-701')));
      if (u.neShed && cap - g('JI-701') > 16) { u.neT = (u.neT || 0) + dt; if (u.neT > 60) { u.neShed = false; u.neT = 0; PL.log('sys', 'Non-essential loads restored: spinning reserve is healthy again.'); PL.clearAlm('UTL.SHED1'); } } else u.neT = 0;
      if (g('JI-701') > cap + 0.5 && !u.neShed) { u.neShed = true; PL.raise('UTL.SHED1', 'Under-frequency: non-essential loads shed (building HVAC, spare cooler fans)', 2, { unit: 'utl' }); PL.log('sys', 'Under-frequency stage 1: 12 MW of non-essential load shed.'); }
      else if (g('JI-701') > cap + 0.5) { u.shed += dt; if (u.shed > 3) { const k = ['P-501B', 'P-501A', 'K-503B', 'P-203B', 'P-303B', 'P-103B'].find(k => S.pmp[k].run); if (k) { PL.tripPump(k, 'under-frequency load shedding'); PL.log('sys', `Load shedding: ${k} tripped to protect the site grid.`); } else PL.raise('UTL.BLACK', 'Site power shortfall: essential loads at risk', 1, { unit: 'utl', crit: true }); u.shed = 0; } } else u.shed = 0;
      if (g('JI-701') <= cap) PL.clearAlm('UTL.BLACK');
      gens.forEach(id => { S.pmp[id].load = cap ? g('JI-702') / cap : 0; });
      // fuel gas header
      u.mk = 60 * pos(S, 'FV-704') * clamp(g('PI-104') / 62, 0, 1.3) / 0.8;
      const sup = g('FI-505') + u.mk * 0.8;
      const use = g('FI-412') + 0.22 * g('JI-702') + (u.heater === 'run' ? 2.5 * pos(S, 'FV-705') : 0);
      u.spill = 6 * Math.max(0, g('PI-704') - 33); // too much gas in the header leaves through its relief valve to the flare
      st('PI-704', clamp(g('PI-704') + (sup - use - u.spill) / 40 * dt, 0, 40));
      // hot oil
      const nh = nrun(S, 'P-706A', 'P-706B');
      st('FI-706', lag(g('FI-706'), nh ? 900 + (nh === 2 ? 80 : 0) : 0, 4, dt));
      S.pmp['P-706A'].load = S.pmp['P-706B'].load = nh ? 1 / nh : 0;
      if (u.heater === 'run' && g('FI-706') < 450) { u.heater = 'trip'; PL.raise('H-705.TRIP', 'Hot oil heater H-705 tripped: low hot oil flow', 1, { unit: 'utl', trip: true }); }
      if (u.heater === 'run' && g('TI-705') > 275) { u.heater = 'trip'; PL.raise('H-705.TRIP', 'Hot oil heater H-705 tripped: outlet temperature high-high', 1, { unit: 'utl', trip: true }); }
      if (u.heater === 'run' && g('PI-704') < 15) { u.heater = 'trip'; PL.raise('H-705.TRIP', 'Hot oil heater H-705 tripped: low fuel gas pressure', 1, { unit: 'utl', trip: true }); }
      if (u.heater === 'purge' && g('FI-706') < 450) { u.heater = 'trip'; PL.log('sys', 'H-705 purge stopped: hot oil flow lost. Start it again from zero.'); }
      if (u.heater === 'purge') { u.purge -= dt; if (u.purge <= 0) { u.heater = 'run'; PL.log('sys', 'H-705 purge complete, burners relit at low fire.'); S.ctl['TIC-705'].op = 15; } }
      PL.hold('TIC-705', u.heater === 'run' ? null : `H-705 is ${u.heater === 'purge' ? 'purging' : 'tripped'}, the fuel valve is shut`, true);
      if (u.heater !== 'run') { S.vlv['FV-705'].force = 0; S.ctl['TIC-705'].mode = 'MAN'; S.ctl['TIC-705'].op = 0; } else S.vlv['FV-705'].force = null;
      const load = (g('FI-207') - 330) / 330 * 15;
      st('TI-705', lag(g('TI-705'), (g('FI-706') > 100 ? 120 : 60) + (u.heater === 'run' ? 200 * pos(S, 'FV-705') : 0) - load, 180, dt));
      // flare
      const fl = (S.u.inl ? S.u.inl.flare * 0.8 : 0) + g('FI-506') + u.spill;
      st('FI-FLR', lag(g('FI-FLR'), 0.4 + fl, 3, dt));
      const ko = S.pmp['P-708']; // level switches: start at 30 %, stop at 10 %
      if (ko.auto && !ko.run && !ko.trip && !ko.fault && g('LI-708') > 30) { PL.startPump('P-708'); u.koA = true; PL.log('sys', 'P-708 auto-started: flare KO drum level above 30 %.'); }
      if (ko.auto && ko.run && u.koA && g('LI-708') < 10) { PL.stopPump('P-708'); u.koA = false; PL.log('sys', 'P-708 stopped: flare KO drum pumped down.'); }
      st('LI-708', clamp(g('LI-708') + (g('FI-FLR') * 0.0015 - (S.pmp['P-708'].run && g('LI-708') > 2 ? 0.06 : 0)) * dt, 0, 100));
      if (g('LI-708') > 80) PL.raise('D-708.CARRY', 'Liquid carry-over to the flare tip (burning rain)', 1, { live: true, unit: 'utl', crit: true });
      S.pmp['P-708'].load = 0.8;
    },
    eqActions: {
      'H-705': [
        { label: 'Purge and relight heater', fn: S => { const u = S.u.utl; if (u.heater === 'run') return 'Heater is already firing.'; if (g('FI-706') < 650) return 'Permissive: hot oil circulation must be above 650 m³/h first.'; if (g('PI-704') < 20) return 'Permissive: fuel gas header must be above 20 barg.'; u.heater = 'purge'; u.purge = 120; PL.clearAlm('H-705.TRIP'); PL.ack('H-705.TRIP'); return 'Purge started: two minutes of air through the firebox, then pilots and main burners at low fire. TIC-705 stays in MAN: ramp it up yourself.'; } },
      ],
    },
    faults: [
      { id: 'utl-gtg', label: 'Generator GTG-701A trips', apply: S => { S.pmp['GTG-701A'].fault = true; PL.tripPump('GTG-701A', 'flame detector fault'); } },
      { id: 'utl-p706', label: 'Hot oil pump A trips', apply: S => { S.pmp['P-706B'].auto = false; S.pmp['P-706A'].fault = true; PL.tripPump('P-706A', 'motor protection relay'); } },
      { id: 'utl-fv704', label: 'Fuel gas make-up valve sticks', apply: S => { const v = S.vlv['FV-704']; v.stuck = true; v.pos = Math.max(0, v.pos - 0.7); } },
    ],
    g: [
      ['t', 20, 30, 'Site power: three gas turbine generators', 13],
      ['gen', 40, 60, 'GTG-701A'], ['gen', 240, 60, 'GTG-701B'], ['gen', 440, 60, 'GTG-701C'], ['L', '40,170 620,170', 's'], ['t', 40, 190, '33 kV site switchboard', 11],
      ['v', 660, 40, 'JI-701'], ['v', 660, 85, 'JI-702'], ['v', 660, 130, 'XI-709'],
      ['go', 75, 250, 'tnk', 'BOG fuel'], ['L', '75,264 75,300 420,300', 'f', 'PI-704'], ['go', 75, 380, 'inl', 'Make-up gas'], ['L', '75,366 75,340 300,340 300,300', 'f'], ['cv', 200, 340, 'FV-704'], ['c', 110, 400, 'PIC-704'],
      ['L', '420,300 420,230 620,230', 'f', 'PI-704'], ['ar', 622, 230, 'r'], ['t', 632, 235, 'To gas turbines', 11], ['v', 440, 310, 'PI-704'],
      ['furn', 600, 300, 120, 160, 'H-705'], ['L', '520,420 600,420', 'f'], ['cv', 545, 420, 'FV-705', 'l'], ['c', 440, 440, 'TIC-705'],
      ['L', '660,300 660,270 860,270 860,330', 'o', 'FI-706'], ['ar', 860, 334, 'd'], ['t', 870, 300, 'To regenerator and dryers', 11], ['v', 740, 220, 'TI-705'],
      ['L', '970,440 835,440', 'o', 'FI-706'], ['L', '885,440 885,515 835,515', 'o'], ['L', '805,440 720,440', 'o', 'FI-706'], ['L', '805,515 765,515 765,440', 'o'], ['ar', 724, 440, 'l'], ['t', 892, 430, 'Return', 11], ['pump', 820, 440, 'P-706A'], ['pump', 820, 515, 'P-706B'], ['v', 740, 384, 'FI-706'],
      ['drum', 80, 470, 140, 50, 'LI-708', 'D-708'], ['L', '150,470 150,430', 'g'], ['v', 240, 470, 'LI-708'], ['L', '150,520 150,540 265,540', 'p'], ['pump', 280, 540, 'P-708'], ['L', '295,525 330,525', 'p'], ['ar', 332, 525, 'r'], ['t', 342, 529, 'To condensate', 11], ['v', 262, 372, 'FI-FLR'],
    ],
    m: [
      { id: 'GTG-701', t: 'gt', x: -230, z: -52, w: 28, d: 10, p: 'GTG-701A', gen: true, label: 'Gas turbine generators GTG-701A/B/C', tags: ['JI-702', 'XI-709', 'JI-701'], sel: { k: 'pmp', id: 'GTG-701A' } },
      { id: 'H-705', t: 'furn', x: -172, z: -52, w: 12, d: 9, h: 13, glow: 'TI-705', gmax: 240, label: 'Hot oil heater H-705', st: S => S.u.utl.heater === 'trip' ? 'TRIPPED' : S.u.utl.heater === 'purge' ? 'PURGE running' : '', tags: ['TI-705', 'FI-706'], sel: { k: 'ctl', id: 'TIC-705' } },
      { id: 'P-706', t: 'pump', x: -176, z: -86, p: 'P-706A', p2: 'P-706B', label: 'Hot oil pumps P-706A/B', tags: ['FI-706'] },
      { id: 'D-708', t: 'drum', x: -222, z: -98, r: 2.6, len: 11, lvl: 'LI-708', label: 'Flare KO drum D-708', tags: ['LI-708', 'FI-FLR'] },
      { id: 'FLARE', t: 'flare', x: -215, z: -235, h: 110, label: 'Flare stack', tags: ['FI-FLR'] },
    ],
  };

  PL.UNITS.push(INL, AGR, LIQ, MRC, TNK, JTY, UTL);
  PL.U = Object.fromEntries(PL.UNITS.map(u => [u.id, u]));
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -20, z: -150, w: 30, d: 18, h: 9, col: 0xe8e2d4, label: 'Control room' };
  // map-specific settings read by the shared app
  PL.MAP = {
    history: {
      steps: [{ bump: ['FIC-301', -40] }, { bump: ['TIC-305', 1.5], wait: 260 }, { bump: ['PIC-503', 10], wait: 240 }, { undo: true, wait: 400 }],
      log: [[-1100, 'op', 'Night shift: FIC-301 train feed SP lowered 40 kNm³/h (offshore well test)'], [-1100, 'op', 'Night shift: TIC-305 LNG temperature SP raised 1.5 °C while feed was reduced'], [-950, 'radio', 'Field: cold box walk-round done, casing even, no cold spots'], [-840, 'op', 'Night shift: PIC-503 tank pressure SP raised 10 mbar to save BOG compressor load'], [-600, 'op', 'Night shift: setpoints back to normal']],
    },
    id: 'lng', name: 'Kestrel Bay LNG', allUnit: 'utl',
    ovsum: [['FI-306', 'LNG production'], ['PI-503', 'Tank pressure'], ['FI-601', 'Loading rate'], ['FI-FLR', 'Flare flow']],
    ovpens: ['FI-101', 'AI-202', 'TI-305', 'XI-405', 'PI-503', 'FI-601', 'JI-702'],
    ovlabel: { 'LC-SHIP': 'Carrier cargo loaded', 'FI-101': 'Feed gas in', 'PI-104': 'Plant inlet pressure', 'FI-201': 'Gas to treating', 'AI-208': 'Water after dryers', 'XI-209': 'Dryer bed loading', 'FI-306': 'LNG to storage', 'TI-305': 'LNG out of cold box', 'TI-302': 'Feed after precooling', 'PI-603': 'Cargo tank pressure', 'PI-409': 'C3 suction pressure', 'XI-507': 'T-501 stratification' },
    cargo: { tag: 'LC-SHIP', flow: 'FI-601', cap: 174000 },
    tdef: { charts: [['FI-301', 'TI-305', 'FI-309', 'TI-302', 'PDI-307'], ['PI-503', 'FI-504', 'FI-505', 'LI-501', 'LI-502'], ['AI-202', 'AI-208', 'XI-209', 'AI-304', 'AI-107'], ['FI-601', 'PI-602', 'PI-603', 'TI-605', 'XI-607']], stars: ['FI-306', 'TI-305', 'PI-503', 'AI-202', 'AI-208', 'XI-405', 'TI-402', 'FI-601', 'PI-603', 'JI-702', 'PI-704', 'FI-FLR'] },
  };
})();
