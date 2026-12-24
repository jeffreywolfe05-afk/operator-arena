/* Operator Arena · Kestrel Bay LNG content: scored assignments and the equipment library */
window.CONTENT = (() => {
  const g = id => PL.get(id);
  const pos = id => PL.S.vlv[id].pos;
  const tripped = id => PL.S.pmp[id].trip;
  const running = id => PL.S.pmp[id].run;
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const alm = k => !!PL.S.alarms[k];
  const auto = id => PL.S.ctl[id].mode === 'AUTO';

  const SCN = [
    // ---------- LIQUEFACTION ----------
    {
      id: 'ramp-up', unit: 'liq', level: 1, guided: true, limit: 50 * 60, title: 'Ramp the train up to full rate',
      brief: 'Offshore has finished a well test and the train is running at 600 kNm³/h. Bring it back to 800 kNm³/h without warming the LNG. The cold box should never change temperature faster than 3 °C a minute.',
      setup: S => { const c = S.ctl['FIC-301']; c.sp = 600; c.op = 42.9; S.vlv['FV-301'].pos = S.vlv['FV-301'].cmd = 42.9; S.tags['FI-301'].v = 600; S.ctl['TIC-305'].op = 52; S.vlv['FV-309'].pos = S.vlv['FV-309'].cmd = 52; S.tags['FI-309'].v = 1352; S.tags['FI-306'].v = 420; },
      opts: { settle: 400 },
      steps: [
        { t: 'Open the Liquefaction train screen. Click the cold box E-305 and look at TI-305 (LNG out) and TI-308 (rate of change).', d: () => PL.S.t > 5 },
        { t: 'Click FIC-301 and raise the setpoint to 650. Small steps: the refrigerant needs time to catch up.', d: () => PL.S.ctl['FIC-301'].sp >= 645 },
        { t: 'Watch TIC-305 open the MR JT valve FV-309 to hold −157 °C. When TI-305 is steady again, go to 700.', d: () => PL.S.ctl['FIC-301'].sp >= 695 && g('TI-305') < -155 },
        { t: 'Then 750, then 800. Keep an eye on the K-401 surge margin and the GT-401 power on the compressor screen.', d: () => PL.S.ctl['FIC-301'].sp >= 795 },
        { t: 'Hold it there until FI-301 settles near 800 kNm³/h and LNG is back at −157 °C.', d: () => g('FI-301') > 780 && g('TI-305') < -155 },
      ],
      obj: [
        { k: 'reach', t: 'Feed at 780 kNm³/h or more', f: () => g('FI-301') >= 780, why: 'Every hour at reduced rate is roughly 10 % of a day\'s cargo lost.' },
        { k: 'keep', t: 'LNG colder than −150 °C', f: () => g('TI-305') < -150, why: 'Warm LNG flashes in the tanks: more boil-off and less product.' },
        { k: 'keep', t: 'No thermal stress on the cold box', f: () => !alm('E-305.STRESS'), why: 'The spiral-wound bundle is aluminium and steel; fast temperature swings crack tube joints.' },
        { k: 'keep', t: 'No train trip', f: () => !alm('LIQ.TRIP'), why: 'A trip costs at least six hours of production and a cold restart.' },
      ],
    },
    {
      id: 'restart', unit: 'liq', level: 3, guided: true, limit: 90 * 60, title: 'Restart after a train trip',
      brief: 'The train tripped on warm LNG when a refrigerant valve stuck. The valve is fixed and the cold box has been kept cold with refrigerant. Reset the trip and bring feed back to at least 600 kNm³/h without tripping again.',
      opts: { settle: 300 },
      setup: S => { const u = S.u.liq; u.trip = true; S.vlv['XV-301'].pos = S.vlv['XV-301'].cmd = 0; const c = S.ctl['FIC-301']; c.mode = 'MAN'; c.op = 0; c.sp = 0; S.vlv['FV-301'].pos = S.vlv['FV-301'].cmd = 0; S.tags['FI-301'].v = 0; S.tags['FI-306'].v = 0; S.tags['FI-201'].v = 0; S.tags['TI-305'].v = -153; S.ctl['TIC-305'].mode = 'MAN'; S.ctl['TIC-305'].op = 40; S.vlv['FV-309'].pos = S.vlv['FV-309'].cmd = 40; S.ctl['PIC-104'].sp = 62; PL.raise('LIQ.TRIP', 'Liquefaction train tripped: warm LNG out of the cold box', 1, { unit: 'liq' }); },
      steps: [
        { t: 'Check the cold box: TI-305 must be below −150 °C before a reset. It is cooling with refrigerant only.', d: () => g('TI-305') < -150 },
        { t: 'FIC-301 is in MAN at 0 %. Leave it there. Click the cold box E-305 and press "Reset train trip".', d: () => !PL.S.u.liq.trip },
        { t: 'In MAN, open FIC-301 to about 15 % and watch FI-301 and TI-305. Put TIC-305 in AUTO at −157 °C.', d: () => g('FI-301') > 150 && auto('TIC-305') },
        { t: 'Put FIC-301 in AUTO and step the setpoint up by about 50 kNm³/h a minute to 600.', d: () => auto('FIC-301') && PL.S.ctl['FIC-301'].sp >= 590 },
        { t: 'Hold at 600 until LNG is back at −157 °C and the K-402 surge margin is healthy.', d: () => g('FI-301') > 580 && g('TI-305') < -155 },
      ],
      obj: [
        { k: 'reach', t: 'Train feed back above 580 kNm³/h', f: () => g('FI-301') > 580, why: 'The terminal earns nothing while the train is down.' },
        { k: 'keep', t: 'No second trip', f: () => PL.S.stats.trips === 0, why: 'A repeat trip on restart usually means the feed went in too fast.' },
        { k: 'keep', t: 'No thermal stress on the cold box', f: () => !alm('E-305.STRESS'), why: 'Restarts are when exchangers crack: ramp slowly.' },
        { k: 'end', t: 'Both controllers in AUTO at the end', f: () => auto('FIC-301') && auto('TIC-305'), why: 'Hand over a plant that runs itself.' },
      ],
    },
    {
      id: 'rich-gas', unit: 'liq', level: 2, limit: 50 * 60, title: 'Rich gas from a new well',
      brief: 'Offshore is bringing a new well online. Rich gas carries more heavy hydrocarbons, which freeze in the cold box if the scrub column does not catch them.',
      opts: { settle: 400 },
      setup: S => { S.pmp['P-303B'].auto = false; },
      events: [[60, () => fault('liq', 'liq-rich')]],
      hint: 'AI-304 measures C5+ going to the cold box. One reflux pump is not enough for rich gas: start P-303B as well.',
      obj: [
        { k: 'keep', t: 'Heavies to the cold box below 2 ppm', f: () => g('AI-304') < 2, why: 'Benzene and heavier freeze out at cold box temperatures and block the tube passes.' },
        { k: 'keep', t: 'Cold box pressure drop below 1.4 bar', f: () => g('PDI-307') < 1.4, why: 'A rising dP is ice building up. Deriming means a train shutdown.' },
        { k: 'reach', t: 'Both reflux pumps running', f: () => running('P-303A') && running('P-303B'), why: 'More reflux washes more heavies down the scrub column.' },
      ],
    },
    // ---------- ACID GAS REMOVAL ----------
    {
      id: 'dryer-stuck', unit: 'agr', level: 3, limit: 50 * 60, title: 'The dryer bed that would not switch',
      brief: 'The mol sieve bed in service is nearly saturated. The automatic switch to the fresh bed is due in a few minutes. Watch it happen.',
      opts: { settle: 300, bed: 0.7 },
      events: [[20, () => fault('agr', 'agr-seq')]],
      hint: 'If the sequence holds, water breaks through about ten minutes later. Request the field to free the valve, cut feed to buy time, then switch beds.',
      obj: [
        { k: 'keep', t: 'Water to the cold box below 1 ppm', f: () => g('AI-208') < 1, why: 'Water freezes to ice and hydrates in the cold box. Even 1 ppm adds up fast at 800 kNm³/h.' },
        { k: 'keep', t: 'No train trip', f: () => !alm('LIQ.TRIP'), why: 'A frozen cold box means a derime: a day of lost production.' },
        { k: 'reach', t: 'Switching valve freed by the field', f: () => !!PL.S.done['agr-xv'], why: 'Only a person at the valve can find a frozen regulator.' },
        { k: 'reach', t: 'Fresh dryer bed on line', f: () => g('XI-209') < 30, why: 'The wet bed has to go to regeneration.' },
      ],
    },
    {
      id: 'foaming', unit: 'agr', level: 2, limit: 45 * 60, title: 'Amine foaming',
      brief: 'The amine absorber has been running steadily. Hydrocarbon carry-over from offshore is on the way.',
      opts: { settle: 400 },
      events: [[60, () => fault('agr', 'agr-foam')]],
      hint: 'Foam shows as rising absorber dP and falling bottoms level, then CO₂ slips through. Inject antifoam; more amine flow helps meanwhile.',
      obj: [
        { k: 'keep', t: 'CO₂ in treated gas below 80 ppm', f: () => g('AI-202') < 80, why: 'CO₂ freezes solid at cold box temperatures.' },
        { k: 'reach', t: 'Antifoam injected', f: () => !!PL.S.done['agr-foam'], why: 'Antifoam breaks the foam within minutes; the cause still needs finding.' },
        { k: 'keep', t: 'No train trip', f: () => !alm('LIQ.TRIP'), why: 'Treating upsets end at the cold box.' },
      ],
    },
    {
      id: 'amine-pump', unit: 'agr', level: 2, limit: 15 * 60, title: 'Lean amine pump trip',
      brief: 'Auto-start on the standby lean amine pump is off for a relay test. Stay at 1× speed: you will have a couple of minutes when something happens.',
      opts: { settle: 400 },
      setup: S => { S.pmp['P-203B'].auto = false; },
      events: [[60, () => fault('agr', 'agr-p203')]],
      hint: 'No amine flow means CO₂ goes straight through. Start P-203B.',
      obj: [
        { k: 'keep', t: 'CO₂ below 80 ppm', f: () => g('AI-202') < 80, why: 'Two minutes of off-spec gas can start freezing in the cold box.' },
        { k: 'reach', t: 'Amine circulation back above 450 m³/h', f: () => PL.S.t > 70 && g('FI-203') > 450, why: 'The standby is the first line of defence.' },
      ],
    },
    // ---------- INLET ----------
    {
      id: 'slug', unit: 'inl', level: 2, limit: 50 * 60, title: 'Liquid slug from the pipeline',
      brief: 'Offshore is about to pig the pipeline. A large liquid slug will arrive at the slug catcher. Its job is to swallow it; yours is to empty it fast enough.',
      opts: { settle: 400 },
      setup: S => { S.pmp['P-103B'].auto = true; },
      events: [[60, () => fault('inl', 'inl-slug')]],
      hint: 'One condensate pump moves 140 m³/h. The slug arrives at 1,300 m³/h. Start the second pump and let LIC-102 open up early.',
      obj: [
        { k: 'keep', t: 'Slug catcher never reached high-high', f: () => !alm('SC-102.LAHH'), why: 'At high-high the inlet ESD closes and the whole terminal loses its feed.' },
        { k: 'reach', t: 'Slug catcher back below 50 %', f: () => PL.S.u.inl.slug === 0 && g('LI-102') < 50, why: 'Be ready for the next one.' },
        { k: 'keep', t: 'Condensate tank below 92 %', f: () => g('LI-106') < 92, why: 'All that liquid has to go somewhere.' },
      ],
    },
    {
      id: 'supply-drop', unit: 'inl', level: 3, limit: 40 * 60, title: 'Offshore loses a compressor',
      brief: 'The offshore export compressor is about to trip. Feed supply will halve for about 25 minutes, and the pipeline pressure will fall as long as you take more than arrives.',
      opts: { settle: 400 },
      events: [[60, () => fault('inl', 'inl-supply')]],
      hint: 'Watch PI-101. Cut train feed (FIC-301) to roughly what arrives, so the pipeline pressure stays above 58 barg and the header holds.',
      obj: [
        { k: 'keep', t: 'Pipeline pressure above 58 barg', f: () => g('PI-101') > 58, why: 'Below that the inlet header cannot be held and the train trips on low feed pressure.' },
        { k: 'keep', t: 'No train trip', f: () => !alm('LIQ.TRIP'), why: 'Turning down is always better than tripping.' },
        { k: 'keep', t: 'K-402 never surged', f: () => !alm('K-402.SURGE'), why: 'At low feed the propane compressor runs closer to surge.' },
      ],
    },
    {
      id: 'mercury', unit: 'inl', level: 1, limit: 45 * 60, title: 'Mercury breakthrough',
      brief: 'The mercury guard bed has been in service for four years. Mercury attacks the aluminium in the cold box, so even a trace is serious.',
      opts: { settle: 400 },
      events: [[30, () => fault('inl', 'inl-hg')]],
      hint: 'AI-107 measures mercury after the bed. When it starts rising, line up the spare bed.',
      obj: [
        { k: 'keep', t: 'Mercury below 20 ng/Nm³', f: () => g('AI-107') < 20, why: 'Liquid metal embrittlement of aluminium caused the Skikda exchanger failure in 2004.' },
        { k: 'reach', t: 'Spare guard bed lined up', f: () => !!PL.S.done['inl-hg'], why: 'The spent bed goes for a carbon change-out.' },
      ],
    },
    // ---------- COMPRESSORS ----------
    {
      id: 'hot-day', unit: 'mrc', level: 2, limit: 60 * 60, title: 'Hot afternoon',
      brief: 'It is 22 °C now and the forecast says 38 °C this afternoon. Gas turbines lose power as the air gets hotter and thinner. The MR compressor is already near its limit.',
      opts: { settle: 400 },
      events: [[30, () => fault('mrc', 'mrc-heat')]],
      hint: 'When GT-401 cannot deliver the power, speed drops, refrigerant flow falls and LNG warms. Reduce train feed until SI-401 stays at 100 %.',
      obj: [
        { k: 'keep', t: 'LNG colder than −150 °C', f: () => g('TI-305') < -150, why: 'Turning down a little is much cheaper than warm LNG in the tanks.' },
        { k: 'keep', t: 'GT-401 exhaust below 600 °C', f: () => g('TI-402') < 600, why: 'The turbine protects itself by tripping, taking the whole train with it.' },
        { k: 'keep', t: 'No train trip', f: () => !alm('LIQ.TRIP'), why: 'Hot days are predictable: plan the turndown.' },
      ],
    },
    {
      id: 'k401-surge', unit: 'mrc', level: 3, limit: 20 * 60, title: 'Anti-surge left in manual',
      brief: 'After a calibration the K-401 anti-surge controller FIC-404 was left in MAN at 0 %. Liquefaction is about to cut refrigerant demand.',
      opts: { settle: 400 },
      setup: S => { const c = S.ctl['FIC-404']; c.mode = 'MAN'; c.op = 0; },
      events: [[120, S => { S.ctl['TIC-305'].mode = 'MAN'; S.ctl['TIC-305'].op = 50; PL.log('radio', 'Control, field here: we are stroking the MR JT valve FV-309 for a check, it will go to 50 % for a while.', 'Field'); }]],
      hint: 'When less refrigerant goes to the cold box, compressor flow falls towards surge. Put FIC-404 in AUTO or open the recycle by hand.',
      obj: [
        { k: 'keep', t: 'No surge cycles on K-401', f: () => !alm('K-401.SURGE'), why: 'Each surge cycle reverses flow through a 80 MW machine.' },
        { k: 'keep', t: 'K-401 never tripped', f: () => !tripped('K-401'), why: 'Losing the MR compressor trips the whole train.' },
        { k: 'reach', t: 'Anti-surge back in AUTO', f: () => auto('FIC-404'), why: 'Anti-surge should never be left in manual.' },
      ],
    },
    {
      id: 'dust-storm', unit: 'mrc', level: 2, limit: 40 * 60, title: 'Dust storm',
      brief: 'Security warns of a dust storm coming in from inland. Gas turbines breathe enormous amounts of air through filter houses.',
      opts: { settle: 400 },
      events: [[30, () => fault('mrc', 'mrc-gtf')]],
      hint: 'Rising inlet filter dP shows as lower available power and higher exhaust temperature. Request a pulse-clean of the filters.',
      obj: [
        { k: 'keep', t: 'GT-401 exhaust below 600 °C', f: () => g('TI-402') < 600, why: 'The turbine trips on high exhaust temperature.' },
        { k: 'reach', t: 'Inlet filters pulse-cleaned', f: () => !!PL.S.done['mrc-gtf'], why: 'Pulse cleaning restores power without stopping the turbine.' },
        { k: 'keep', t: 'No train trip', f: () => !alm('LIQ.TRIP'), why: '' },
      ],
    },
    // ---------- TANKS ----------
    {
      id: 'bog-trip', unit: 'tnk', level: 1, limit: 30 * 60, title: 'Boil-off compressor trip',
      brief: 'The tanks are boiling off about 12 t/h. BOG compressor A is running; B is on standby with auto-start off for maintenance testing.',
      opts: { settle: 400 },
      setup: S => { S.pmp['K-503B'].auto = false; },
      events: [[60, () => fault('tnk', 'tnk-k503')]],
      hint: 'Without a BOG compressor the tank pressure rises until boil-off goes to the flare. Start K-503B.',
      obj: [
        { k: 'keep', t: 'Tank pressure below 210 mbarg', f: () => g('PI-503') < 210, why: 'Above that, boil-off is flared: lost product and a visible flame the neighbours notice.' },
        { k: 'reach', t: 'K-503B running', f: () => running('K-503B'), why: 'The standby exists for exactly this.' },
        { k: 'reach', t: 'Field check on K-503A', f: () => !!PL.S.done['tnk-k503'], why: 'Find out why A tripped before it is restarted.' },
      ],
    },
    {
      id: 'rollover', unit: 'tnk', level: 3, limit: 60 * 60, title: 'Rollover risk',
      brief: 'Rich gas has been coming in all night and the night shift kept bottom-filling T-501. Denser LNG is now forming a layer at the bottom of the tank.',
      opts: { settle: 300, heavy: 1.6, fill: 'bottom', strat: 2.1 },
      hint: 'Denser LNG should go in at the top so it sinks and mixes. Check with an LTD density profile, then switch T-501 to top fill.',
      obj: [
        { k: 'keep', t: 'No rollover', f: () => !alm('T-501.ROLL'), why: 'A rollover releases days of boil-off in minutes. La Spezia (1971) lifted the tank roof relief valves.' },
        { k: 'keep', t: 'Stratification below 4 kg/m³', f: () => g('XI-507') < 4, why: 'The bigger the density difference, the more violent the rollover.' },
        { k: 'reach', t: 'Density profile taken', f: () => !!PL.S.done['tnk-ltd'], why: 'An LTD gauge measures level, temperature and density at every height.' },
        { k: 'reach', t: 'T-501 switched to top fill', f: () => PL.S.u.tnk.fill === 'top', why: 'Top fill sprays the dense LNG on top so it sinks and mixes.' },
      ],
    },
    {
      id: 'tank-swing', unit: 'tnk', level: 2, limit: 50 * 60, title: 'Swing the rundown to the other tank',
      brief: 'T-501 is almost full. Swing the LNG rundown to T-502 before the high-high level closes the inlet, without ever leaving the rundown with nowhere to go.',
      opts: { settle: 300, l501: 94.75, l502: 30 },
      hint: 'Open XV-502 first, wait until it is fully open, then close XV-501. Never the other way round.',
      obj: [
        { k: 'keep', t: 'T-501 never reached high-high', f: () => !alm('T-501.LAHH'), why: 'The independent high-high level is a safety trip, not a level switch to work against.' },
        { k: 'keep', t: 'Rundown never blocked', f: () => !alm('TNK.BLOCK'), why: 'With both inlets closed the train trips within seconds.' },
        { k: 'reach', t: 'Rundown going to T-502 only', f: () => pos('XV-502') > 95 && pos('XV-501') < 5, why: '' },
      ],
    },
    // ---------- JETTY ----------
    {
      id: 'first-cargo', unit: 'jty', level: 1, guided: true, limit: 3 * 3600, title: 'Load your first LNG cargo',
      brief: 'A 174,000 m³ carrier is moored, arms connected, and the loading line has been kept cold. Start loading from T-502, ramp up to 10,000 m³/h and keep the ship\'s tank pressure in check.',
      opts: { settle: 300, cargo: 22 },
      steps: [
        { t: 'On the tanks screen, check T-502\'s send-out valve XV-512 is open. Then on the jetty screen open the shore ESD valve XV-601.', d: () => pos('XV-601') > 95 },
        { t: 'Start in-tank pump P-501A (click it on the tanks screen, or in the 3D view on T-502).', d: () => running('P-501A') },
        { t: 'Click FIC-601, set 3,000 m³/h and switch to AUTO. Watch the loading arm pressure PI-602 and line temperature TI-605.', d: () => auto('FIC-601') && g('FI-601') > 2000 },
        { t: 'Put PIC-603 (ship tank pressure through vapour return) in AUTO at 110 mbarg.', d: () => auto('PIC-603') },
        { t: 'Start P-501B and raise FIC-601 to 10,000 m³/h in steps of about 2,000.', d: () => running('P-501B') && PL.S.ctl['FIC-601'].sp >= 9500 },
        { t: 'Speed up time and watch the carrier fill. Keep PI-603 below 170 mbarg.', d: () => g('LC-SHIP') > 30 },
      ],
      obj: [
        { k: 'reach', t: 'Loading at 9,500 m³/h or more', f: () => g('FI-601') >= 9500, why: 'The ship\'s charter sets the laytime: slow loading costs demurrage.' },
        { k: 'keep', t: 'Ship tank pressure below 170 mbarg', f: () => g('PI-603') < 170, why: 'Ship tanks are low-pressure vessels; their relief valves vent methane to air.' },
        { k: 'keep', t: 'Arm pressure below 9 barg', f: () => g('PI-602') < 9, why: 'High arm pressure means a restriction or a valve closing on the flow.' },
        { k: 'keep', t: 'No trips', f: () => PL.S.stats.trips === 0, why: '' },
      ],
    },
    {
      id: 'warm-line', unit: 'jty', level: 2, limit: 90 * 60, title: 'Cool down a warm loading line',
      brief: 'The loading line has been idle for days and has warmed up to about −25 °C. A carrier is waiting. Cool the line down, then ramp up to full rate.',
      opts: { settle: 300, lineT: -25, cargo: 10 },
      setup: S => { S.vlv['XV-601'].pos = S.vlv['XV-601'].cmd = 100; },
      hint: 'Pumping LNG fast into a warm line makes it flash and shock the steel. Load at 1,500 m³/h or less until TI-605 is below −140 °C, then ramp up.',
      obj: [
        { k: 'keep', t: 'No flashing or thermal shock in the arms', f: () => !alm('JTY.COLD'), why: 'Cold shock and two-phase hammer crack swivel joints and flanges.' },
        { k: 'reach', t: 'Line below −140 °C', f: () => g('TI-605') < -140, why: '' },
        { k: 'reach', t: 'Loading above 8,000 m³/h', f: () => g('FI-601') > 8000, why: 'Cool-down is done when the line can take full rate.' },
      ],
    },
    {
      id: 'squall', unit: 'jty', level: 3, limit: 40 * 60, title: 'Squall at the berth',
      brief: 'Loading is going well at 10,000 m³/h. Port control is on the radio.',
      opts: { settle: 300, loading: true, from501: false, cargo: 55 },
      events: [[45, () => fault('jty', 'jty-wind')]],
      hint: 'The loading procedure says stop at 30 knots sustained. Stop loading yourself before the ship moves far enough to trigger ESD-1, and get the moorings tightened.',
      obj: [
        { k: 'keep', t: 'Loading stopped before the automatic ESD-1', f: () => !alm('JTY.ESD1'), why: 'Letting the safety system stop you means a hard, fast shutdown under flow.' },
        { k: 'keep', t: 'No release of the arms under flow', f: () => !(PL.S.alarms['JTY.ERS'] && PL.S.alarms['JTY.ERS'].crit), why: 'An ERS release with LNG flowing spills cryogenic liquid on the deck.' },
        { k: 'reach', t: 'Moorings tightened', f: () => !!PL.S.done['jty-moor'], why: 'Tight lines keep the ship inside the arm envelope.' },
        { k: 'keep', t: 'Arm pressure below 11 barg', f: () => g('PI-602') < 11, why: 'Stopping too fast surges the line.' },
      ],
    },
    {
      id: 'topping-off', unit: 'jty', level: 2, limit: 90 * 60, title: 'Top off the carrier',
      brief: 'The carrier is 94 % full and loading at 10,000 m³/h. Finish the cargo at 98 % without tripping on the ship\'s high-high level.',
      opts: { settle: 300, loading: true, cargo: 94 },
      hint: 'Above 96 % slow to a topping-off rate of about 3,000 m³/h, stop one pump, and stop loading at 98 %.',
      obj: [
        { k: 'keep', t: 'No ship high-high level trip', f: () => !alm('SHIP.LAHH'), why: 'A high-high trip slams the loading shut and can surge the arms.' },
        { k: 'reach', t: 'Carrier at 98 % and loading stopped', f: () => g('LC-SHIP') >= 97.8 && g('FI-601') < 50, why: 'Every cubic metre counts on a 174,000 m³ cargo.' },
        { k: 'keep', t: 'Arm pressure below 11 barg', f: () => g('PI-602') < 11, why: '' },
      ],
    },
    // ---------- UTILITIES ----------
    {
      id: 'gtg-trip', unit: 'utl', level: 2, limit: 20 * 60, title: 'Generator trip',
      brief: 'Two of the three generators carry the site. Auto-start on GTG-701C is off for a protection test. Stay at 1× speed.',
      opts: { settle: 400, gtgAuto: false },
      events: [[60, () => fault('utl', 'utl-gtg')]],
      hint: 'One generator cannot carry the site. Non-essential loads shed first. Start GTG-701C: it takes 90 seconds to synchronise.',
      obj: [
        { k: 'keep', t: 'No essential equipment shed', f: () => !PL.S.trips.some(t => /load shedding/.test(t.desc)) && !alm('UTL.BLACK'), why: 'Stage 2 load shedding stops process pumps: the next step is a site blackout.' },
        { k: 'reach', t: 'GTG-701C running and synchronised', f: () => running('GTG-701C') && g('XI-709') > 15, why: 'Spinning reserve should cover the largest single generator.' },
        { k: 'reach', t: 'Field check on GTG-701A', f: () => !!PL.S.done['utl-gtg'], why: '' },
      ],
    },
    {
      id: 'hot-oil', unit: 'utl', level: 2, limit: 15 * 60, title: 'Hot oil pump trip',
      brief: 'Hot oil heats the amine regenerator and the dryer regeneration gas. Auto-start on P-706B is off. Stay at 1× speed.',
      opts: { settle: 400 },
      events: [[60, () => fault('utl', 'utl-p706')]],
      hint: 'Low hot oil flow trips the fired heater H-705 in seconds. Start P-706B straight away.',
      obj: [
        { k: 'keep', t: 'Hot oil heater never tripped', f: () => !alm('H-705.TRIP'), why: 'A heater trip means a purge and relight, and a cold regenerator meanwhile.' },
        { k: 'keep', t: 'CO₂ in treated gas below 50 ppm', f: () => g('AI-202') < 50, why: 'A cooling regenerator lets CO₂ through within minutes.' },
        { k: 'reach', t: 'Hot oil circulation above 800 m³/h', f: () => PL.S.t > 70 && g('FI-706') > 800, why: '' },
      ],
    },
    // ---------- WHOLE SITE ----------
    {
      id: 'mr-trip', unit: 'ov', level: 3, limit: 90 * 60, title: 'Emergency: MR compressor trip',
      brief: 'A full-site emergency drill. Within a minute the mixed refrigerant compressor will trip. The cold box will warm and the train will trip; gas keeps arriving from offshore and the tanks keep boiling off. Keep everything inside its safe limits, then get the train back.',
      opts: { settle: 400 },
      events: [[50, S => { PL.tripPump('K-401', 'high axial displacement'); PL.log('radio', 'Field: K-401 just tripped, loud bang from the enclosure. Checking now.', 'Field'); }], [400, S => { PL.log('radio', 'Field: K-401 axial probe was faulty, the machine is fine. Maintenance cleared it: you can reset and restart.', 'Field'); }]],
      hint: 'The train will trip on warm LNG. Then: watch the inlet header (flare), restart K-401 (aux lube oil first, reset, start), keep refrigerant circulating until the cold box is below −150 °C, reset the train and ramp feed slowly.',
      obj: [
        { k: 'keep', t: 'No relief valves lifting', f: () => !alm('INL.PSV') && !alm('TNK.PSV'), why: 'Relief valves are the last layer of protection; good control keeps them shut.' },
        { k: 'keep', t: 'Flare below 60 t/h', f: () => g('FI-FLR') < 60, why: 'Heavy flaring is lost money, emissions and a report to the regulator.' },
        { k: 'reach', t: 'K-401 restarted', f: () => running('K-401'), why: '' },
        { k: 'reach', t: 'Train feed back above 400 kNm³/h', f: () => !PL.S.u.liq.trip && g('FI-301') > 400, why: 'Get the money machine running again.' },
        { k: 'keep', t: 'No cold box thermal stress', f: () => !alm('E-305.STRESS'), why: '' },
      ],
    },
    {
      id: 'night-shift', unit: 'ov', level: 3, limit: 2 * 3600, title: 'Night shift',
      brief: 'Two hours, the whole terminal, four faults at random times. Use the overview and the alarm list. Speed up when it is quiet.',
      setup: S => { const all = PL.UNITS.flatMap(u => u.faults.map(f => [u.id, f])); S._plan = []; for (let i = 0; i < 4; i++) { const k = Math.floor(Math.random() * all.length); S._plan.push([600 + i * 1500 + Math.random() * 600, all.splice(k, 1)[0]]); } },
      track: S => { for (const p of S._plan) if (!p.done && S.t >= p[0]) { p.done = 1; p[1][1].apply(S); } },
      obj: [
        { k: 'keep', t: 'No equipment trips', f: () => PL.S.stats.trips === 0, why: 'Trips are what turn a fault into an incident.' },
        { k: 'keep', t: 'LNG on spec and cold', f: () => g('TI-305') < -150 || PL.S.u.liq.trip, why: 'Warm LNG is lost cargo.' },
        { k: 'keep', t: 'Tank pressure below 210 mbarg', f: () => g('PI-503') < 210, why: 'Above that you are flaring boil-off.' },
        { k: 'end', t: 'All alarms acknowledged at the end', f: () => Object.values(PL.S.alarms).every(a => a.acked), why: 'Hand over a clean board.' },
      ],
    },
  ];
  // ---------- equipment library ----------
  const LIB = [
   {
    "n": "Spiral-wound main cryogenic heat exchanger",
    "c": "LNG process",
    "s": "mche",
    "sum": "The heart of the LNG train: a 50 m tall exchanger where natural gas becomes a liquid at about -160 °C.",
    "how": "Feed gas flows up through thousands of small tubes wound in helical layers. Mixed refrigerant, flashed across a JT valve, rains down the shell side and boils, taking heat out of the gas. A warm bundle and a cold bundle split the job in two temperature ranges.",
    "watch": "LNG outlet temperature TI-305, the cool-down rate TI-308 (keep it under about 6 °C/min), and the pressure drop PDI-307, which rises when ice or heavy hydrocarbons freeze in the tubes.",
    "wrong": "Wet or CO₂-rich gas freezes and blocks tubes. Cooling down or warming up too fast cracks the aluminium. Losing refrigerant flow sends warm LNG to the tanks, which flashes and floods the boil-off system.",
    "at": [
     [
      "liq",
      "eq",
      "E-305"
     ],
     [
      "liq",
      "ctl",
      "TIC-305"
     ]
    ]
   },
   {
    "n": "Full-containment LNG tank",
    "c": "LNG storage and shipping",
    "s": "lngt",
    "sum": "A steel tank inside a concrete tank: it keeps LNG at -162 °C and just above atmospheric pressure.",
    "how": "A 9 % nickel steel inner tank holds the liquid; a pre-stressed concrete outer tank would hold it all if the inner one leaked. Perlite insulation fills the gap. Every connection comes through the roof, so there is no nozzle below the liquid.",
    "watch": "Tank pressure PI-503 (mbarg), level LI-501/502, and the density difference XI-507 that warns of layering.",
    "wrong": "Pressure too high lifts the relief valves; too low risks vacuum and air ingress. Overfilling past the high-high level closes the rundown valve and trips the train. Layering leads to rollover.",
    "at": [
     [
      "tnk",
      "eq",
      "T-501"
     ],
     [
      "tnk",
      "eq",
      "T-502"
     ],
     [
      "tnk",
      "ctl",
      "PIC-503"
     ]
    ]
   },
   {
    "n": "Boil-off gas compressor",
    "c": "LNG storage and shipping",
    "s": "bogc",
    "sum": "Takes the gas that evaporates in the tanks and turns it into fuel for the plant.",
    "how": "Heat leaking into the tank boils a small amount of LNG. The cold vapour is compressed from about 100 mbarg to fuel-gas pressure. During ship loading, vapour pushed back from the ship adds to the load.",
    "watch": "Tank pressure PI-503 against compressor flow FI-505, and the flare flow FI-506 if the compressors cannot keep up.",
    "wrong": "A compressor trip makes tank pressure climb until the flare opens. Liquid carried over from the knock-out drum damages the machine.",
    "at": [
     [
      "tnk",
      "eq",
      "K-503"
     ],
     [
      "tnk",
      "pmp",
      "K-503B"
     ]
    ]
   },
   {
    "n": "Submerged in-tank LNG pump",
    "c": "LNG storage and shipping",
    "s": "itp",
    "sum": "A pump and motor that sit inside the LNG at the bottom of the tank.",
    "how": "The motor is cooled by the LNG itself, so there is no shaft seal to leak. The pump hangs in a column from the roof and can be lifted out with the tank in service.",
    "watch": "Loading rate FI-601, pump running status, and tank level: the pump trips at low-low level to protect it from running dry.",
    "wrong": "Starting without cooling down the column, or running dry at low level, destroys the bearings within seconds.",
    "at": [
     [
      "tnk",
      "pmp",
      "P-501A"
     ],
     [
      "tnk",
      "pmp",
      "P-501B"
     ]
    ]
   },
   {
    "n": "LNG carrier (Moss type)",
    "c": "LNG storage and shipping",
    "s": "carrier",
    "sum": "A ship that carries 140 000 to 180 000 m³ of LNG in insulated spherical tanks.",
    "how": "Each sphere is free-standing in the hull. Cargo boils off slowly at sea and is burned as fuel or reliquefied. While loading, the displaced vapour returns to shore through the vapour arm.",
    "watch": "Cargo level LC-SHIP, ship tank pressure PI-603, vapour return FI-604, and the mooring drift XI-606.",
    "wrong": "Loading faster than the vapour return can handle raises ship tank pressure. Wind pushing the ship off the berth trips ESD-1 and can release the arms.",
    "at": [
     [
      "jty",
      "eq",
      "SHIP"
     ]
    ]
   },
   {
    "n": "Cryogenic loading arm and ERS",
    "c": "LNG storage and shipping",
    "s": "arms",
    "sum": "Articulated steel arms with cryogenic swivels that join shore and ship, with a quick-release system for emergencies.",
    "how": "Liquid arms carry LNG to the ship; the vapour arm brings displaced gas back. The emergency release system (ERS) closes two valves and opens a coupling between them, separating arm and ship in seconds.",
    "watch": "Arm pressure PI-602, line temperature TI-605 during cool-down, drift XI-606 and wind XI-607.",
    "wrong": "Starting full flow into a warm line causes violent flashing and pressure surges. A drift past the release limit with the arms still full spills LNG on the deck.",
    "at": [
     [
      "jty",
      "eq",
      "ARMS"
     ],
     [
      "jty",
      "vlv",
      "XV-601"
     ]
    ]
   },
   {
    "n": "Gas turbine compressor string",
    "c": "LNG process",
    "s": "gt",
    "sum": "An industrial gas turbine driving the big refrigerant compressors: the power behind liquefaction.",
    "how": "The turbine burns fuel gas and drives a centrifugal compressor through a coupling. Hot or dusty air reduces its power, so LNG output falls on hot afternoons.",
    "watch": "Speed SI-401, exhaust temperature TI-402, available power JI-411, surge margin XI-405 and lube oil pressure PI-407.",
    "wrong": "Exhaust over-temperature, low lube oil or low fuel gas pressure trips the string, and the whole train trips with it.",
    "at": [
     [
      "mrc",
      "eq",
      "K-401"
     ],
     [
      "mrc",
      "eq",
      "K-402"
     ]
    ]
   },
   {
    "n": "Finger-type slug catcher",
    "c": "LNG process",
    "s": "slug",
    "sum": "A bank of long sloping pipes at the plant inlet that catches liquid slugs from the pipeline.",
    "how": "The pipeline splits into several fingers. Gas leaves at the high end; liquid runs down and is drained to the condensate system. The fingers buffer slugs when the pipeline is pigged.",
    "watch": "Slug catcher level LI-102 and inlet pressure PI-101.",
    "wrong": "A big slug arriving faster than you drain it fills the fingers; at high-high level the inlet ESD valve XV-101 closes and the plant loses feed.",
    "at": [
     [
      "inl",
      "eq",
      "SC-102"
     ],
     [
      "inl",
      "ctl",
      "LIC-102"
     ]
    ]
   },
   {
    "n": "Mercury guard bed",
    "c": "LNG process",
    "s": "hgbed",
    "sum": "A fixed bed that strips mercury out of the feed gas to protect the aluminium cold box.",
    "how": "Metal sulphide sorbent binds mercury chemically. The bed is not regenerated; it is replaced when the outlet analyser shows breakthrough.",
    "watch": "Outlet mercury AI-107.",
    "wrong": "Breakthrough lets mercury reach the aluminium exchanger, where it can cause sudden cracking (liquid metal embrittlement).",
    "at": [
     [
      "inl",
      "eq",
      "V-107"
     ],
     [
      "inl",
      "tag",
      "AI-107"
     ]
    ]
   },
   {
    "n": "Molecular sieve dehydration",
    "c": "LNG process",
    "s": "sieve",
    "sum": "Twin beds of zeolite beads that dry the gas to less than 1 ppm water before it goes cold.",
    "how": "One bed adsorbs water while the other is heated with hot regeneration gas to drive the water out. A timed sequence swaps them.",
    "watch": "Bed loading XI-209, regeneration XI-210, outlet water AI-208 and regeneration gas temperature TI-211.",
    "wrong": "A stuck switching valve stops the sequence; the online bed saturates, water breaks through and ice blocks the cold box within an hour or so.",
    "at": [
     [
      "agr",
      "eq",
      "D-209"
     ],
     [
      "agr",
      "tag",
      "AI-208"
     ]
    ]
   },
   {
    "n": "Propane kettle chiller",
    "c": "LNG process",
    "s": "kettle",
    "sum": "Boiling propane in a kettle-type shell precools the gas and the mixed refrigerant.",
    "how": "Liquid propane pools around a tube bundle and boils at a temperature set by its pressure. The propane compressor suction pressure therefore sets the precooling temperature.",
    "watch": "Precool temperature TI-302 and propane suction pressure PI-409.",
    "wrong": "Hot ambient air limits the propane condenser, suction pressure rises, precooling gets warmer and heavy hydrocarbons slip into the cold box.",
    "at": [
     [
      "liq",
      "eq",
      "E-302"
     ],
     [
      "mrc",
      "ctl",
      "PIC-409"
     ]
    ]
   },
   {
    "n": "Refrigerant air coolers",
    "c": "LNG process",
    "s": "aircool",
    "sum": "Banks of fin-fan coolers that reject the heat from the refrigerant compressors to the air.",
    "how": "Compressed refrigerant flows through finned tubes while large fans push air across them. There is no cooling water at many LNG plants: the air is the heat sink.",
    "watch": "Ambient temperature TI-410 and compressor discharge pressures.",
    "wrong": "Hot days, a fan trip or hot exhaust recirculating into the fan intake all raise condensing pressure and cut production.",
    "at": [
     [
      "mrc",
      "eq",
      "E-404"
     ]
    ]
   },
   {
    "n": "LNG flash drum and end flash",
    "c": "LNG process",
    "s": "drum",
    "sum": "Where LNG is let down to near atmospheric pressure, and the lightest gas (mostly nitrogen) flashes off.",
    "how": "The flash gas is too light to keep in the LNG, so it is compressed and used as fuel. The colder the LNG leaves the exchanger, the less flashes.",
    "watch": "Rundown flow FI-306 and LNG temperature TI-305.",
    "wrong": "Warm LNG flashes heavily, floods the fuel system and goes to flare.",
    "at": [
     [
      "liq",
      "eq",
      "D-306"
     ]
    ]
   },
   {
    "n": "Scrub column (heavies removal)",
    "c": "LNG process",
    "s": "col",
    "sum": "A small distillation column that takes benzene and heavy hydrocarbons out before they can freeze.",
    "how": "Precooled gas enters the column; heavy components condense and are refluxed, then removed as bottoms to the condensate system.",
    "watch": "Heavies analyser AI-304, column level LI-303 and reflux pumps P-303A/B.",
    "wrong": "Rich feed or warm precooling lets heavies through to the cold box, where they freeze and raise the pressure drop.",
    "at": [
     [
      "liq",
      "eq",
      "C-303"
     ],
     [
      "liq",
      "ctl",
      "LIC-303"
     ]
    ]
   },
   {
    "n": "Plate-fin cold box",
    "c": "LNG process",
    "s": "pfhe",
    "sum": "A brazed aluminium block exchanger: compact, multi-stream, and sensitive to thermal shock.",
    "how": "Corrugated fins between parting sheets form channels for several streams at once. Many mid-size LNG plants and nitrogen rejection units use them instead of a spiral-wound exchanger.",
    "watch": "The rate of temperature change and the temperature difference between streams.",
    "wrong": "Sudden temperature swings crack the brazed joints, and leaks inside the block are very hard to repair."
   },
   {
    "n": "Open rack vaporiser",
    "c": "LNG storage and shipping",
    "s": "orv",
    "sum": "At an import terminal, seawater flowing down aluminium panels turns LNG back into gas.",
    "how": "LNG flows up inside finned tubes; seawater runs down the outside. Not on this site: Kestrel Bay exports, but every cargo it loads ends at a terminal like this.",
    "watch": "Seawater flow and temperature, and gas outlet temperature.",
    "wrong": "Cold seawater in winter freezes on the panels and cuts capacity."
   },
   {
    "n": "Concept: the C3MR liquefaction cycle",
    "c": "Concepts",
    "s": "c3mr",
    "sum": "How propane and a mixed refrigerant together turn gas into liquid.",
    "how": "Propane boiling at several pressures precools everything to about -35 °C. A mixed refrigerant of nitrogen, methane, ethane and propane then boils over a wide temperature range inside the main exchanger, closely matching the cooling curve of the gas. A close match means little wasted work.",
    "watch": "Precool temperature TI-302, MR flow FI-309 and LNG temperature TI-305.",
    "wrong": "The wrong MR composition (too light or too heavy) shifts the cooling curve: the warm end pinches or the cold end runs warm.",
    "at": [
     [
      "liq",
      "u",
      ""
     ],
     [
      "mrc",
      "u",
      ""
     ]
    ]
   },
   {
    "n": "Concept: stratification and rollover",
    "c": "Concepts",
    "s": "rollover",
    "sum": "Why an LNG tank can suddenly produce ten times its normal boil-off.",
    "how": "If heavier LNG sits under lighter LNG, heat leaking into the bottom layer cannot escape as boil-off. When the densities equalise, the layers mix and the stored heat flashes at once.",
    "watch": "The density difference XI-507 and the boil-off rate FI-504.",
    "wrong": "Bottom-filling heavy LNG into a tank of light LNG builds the layering. Top-filling and recirculation prevent it.",
    "at": [
     [
      "tnk",
      "tag",
      "XI-507"
     ]
    ]
   },
   {
    "n": "Concept: boil-off gas balance",
    "c": "Concepts",
    "s": "tank",
    "sum": "Every LNG site lives with a constant stream of gas that evaporates from its tanks.",
    "how": "Boil-off comes from heat leaking in, from warm rundown, from pump work, and from vapour displaced during ship loading. The BOG compressors send it to fuel; the flare takes what they cannot.",
    "watch": "Generated BOG FI-504 against compressed BOG FI-505, and tank pressure PI-503.",
    "wrong": "Warm LNG plus a loading at full rate plus a compressor trip at the same time is how tank pressure runs away.",
    "at": [
     [
      "tnk",
      "tag",
      "FI-504"
     ]
    ]
   },
   {
    "n": "Concept: Joule-Thomson expansion",
    "c": "Concepts",
    "s": "cv",
    "sum": "Why throttling a high-pressure refrigerant across a valve makes it very cold.",
    "how": "Real gases cool as they expand through a restriction without doing work. The JT valve on the mixed refrigerant drops the pressure, the refrigerant partly flashes, and the mixture falls to the temperature that cools the LNG.",
    "watch": "TIC-305 output to the JT valve FV-309 and the LNG temperature it controls.",
    "wrong": "Opening the JT valve too far starves the warm end; closing it lets the LNG warm up.",
    "at": [
     [
      "liq",
      "vlv",
      "FV-309"
     ]
    ]
   },
   {
    "n": "Concept: cooling down a cryogenic line",
    "c": "Concepts",
    "s": "arms",
    "sum": "Why you never put full-rate LNG into a warm pipe.",
    "how": "A warm pipe boils the first LNG violently. The vapour slugs and pressure spikes can damage the line and the arms. Cool down slowly with a small flow until the line temperature is near -130 °C, then ramp up.",
    "watch": "Line temperature TI-605 and arm pressure PI-602.",
    "wrong": "Rushing the cool-down causes pressure surges, flange leaks from uneven contraction, and on the jetty screen the JTY.COLD alarm.",
    "at": [
     [
      "jty",
      "tag",
      "TI-605"
     ]
    ]
   },
   {
    "n": "Floating-roof storage tank",
    "c": "Storage and transfer",
    "s": "tank",
    "sum": "A large vertical tank whose roof floats on the liquid, so there is almost no vapour space and much less evaporation.",
    "how": "The roof rides up and down on pontoons with a seal against the shell. Level is measured by radar from the top, with an independent high-high switch as a separate layer of protection.",
    "watch": "Level versus flows in and out, rate of rise, which valves are lined up, and the independent high-high.",
    "wrong": "Overfill when a gauge sticks; a roof that tilts or sinks after heavy rain; leaks into the bund.",
    "at": [
     [
      "inl",
      "eq",
      "T-106"
     ]
    ]
   },
   {
    "n": "Jetty and loading arm",
    "c": "Storage and transfer",
    "s": "ship",
    "sum": "An articulated steel arm that connects the ship's manifold to the shore pipeline.",
    "how": "Counterweighted swivel joints follow the ship as it rises with the tide and with unloading. An emergency release coupling separates if the ship drifts off.",
    "watch": "Arm pressure, the ship's pumping rate, and the envelope the arm is allowed to move in.",
    "wrong": "Surge pressure when a valve closes against a pumping ship; swivel leaks; the ship drifting off its berth.",
    "at": [
     [
      "jty",
      "eq",
      "ARMS"
     ]
    ]
   },
   {
    "n": "Emergency shutdown valve",
    "c": "Valves",
    "s": "xv",
    "sum": "An on/off valve that closes automatically on a trip signal, independent of the normal control system.",
    "how": "A spring-return actuator is held open by instrument air. Losing the air or the signal closes it. Closing time is a compromise between isolating quickly and causing surge.",
    "watch": "Open/closed position, whether it's been tripped, and what tripped it.",
    "wrong": "Closing too fast against flow (surge), failing to close (stuck stem), spurious trips.",
    "at": [
     [
      "liq",
      "vlv",
      "XV-301"
     ],
     [
      "inl",
      "vlv",
      "XV-101"
     ],
     [
      "jty",
      "vlv",
      "XV-601"
     ]
    ]
   },
   {
    "n": "Control valve",
    "c": "Valves",
    "s": "cv",
    "sum": "A valve whose opening is set continuously by a controller to throttle a flow.",
    "how": "A pneumatic actuator moves the stem; a positioner makes the stem match the controller output. Fail position (open or closed on air loss) is chosen for safety.",
    "watch": "Output versus actual position, and whether it's saturated at 0 or 100 %, because then the controller has lost control.",
    "wrong": "Sticking, a positioner fault, a valve that's too big to control at low flow.",
    "at": [
     [
      "liq",
      "vlv",
      "FV-309"
     ]
    ]
   },
   {
    "n": "Centrifugal pump",
    "c": "Rotating equipment",
    "s": "pump",
    "sum": "The workhorse of a process plant: an impeller spins liquid outward and turns speed into pressure.",
    "how": "A motor drives the impeller; a mechanical seal keeps the liquid in where the shaft leaves the casing. Flow depends on the system the pump discharges into.",
    "watch": "Motor amps, discharge pressure, suction level, seal leaks and bearing noise.",
    "wrong": "Running dry (low suction level), seal failure, cavitation, motor overload.",
    "at": [
     [
      "agr",
      "eq",
      "P-203"
     ],
     [
      "inl",
      "eq",
      "P-103"
     ]
    ]
   },
   {
    "n": "Standby pump and auto-start",
    "c": "Rotating equipment",
    "s": "pump",
    "sum": "Critical services have an A and a B pump. The standby starts by itself when the running one trips.",
    "how": "The control system watches the running pump. On a trip it starts the standby if that one is in AUTO. Operators swap pumps routinely so both stay healthy.",
    "watch": "That the standby really is in AUTO and not tripped or isolated.",
    "wrong": "Standby left in manual after maintenance, or not primed, so it fails when it's needed.",
    "at": [
     [
      "utl",
      "pmp",
      "P-706B"
     ],
     [
      "mrc",
      "pmp",
      "P-407B"
     ]
    ]
   },
   {
    "n": "Fired heater",
    "c": "Heat transfer",
    "s": "furn",
    "sum": "A furnace that heats a process fluid in tubes. In a refinery that is crude at about 355 °C; at Kestrel Bay H-705 heats the hot oil that regenerates the amine and the dryers.",
    "how": "Burners on the floor fire into the radiant box; the process fluid flows through coils along the walls, then through a convection section that recovers heat from the flue gas.",
    "watch": "Coil outlet temperature, tube skin temperature, coil flow, fuel pressure and flame appearance.",
    "wrong": "Low coil flow with the fire on overheats the tubes; flame impingement; coking inside the tubes.",
    "at": [
     [
      "utl",
      "eq",
      "H-705"
     ]
    ]
   },
   {
    "n": "Burner management system",
    "c": "Control and safety",
    "s": "furn",
    "sum": "The safety logic that decides when a furnace may be lit and shuts off the fuel when anything is wrong.",
    "how": "Before lighting it purges the firebox with air so no gas pocket can explode, then requires proven pilots before the main fuel opens. Low flow, low fuel pressure or a flame failure trips it.",
    "watch": "The BMS state (off, purge, ready, pilot, fire) and the first-out trip cause.",
    "wrong": "Bypassing a permissive is how furnace explosions happen.",
    "at": [
     [
      "utl",
      "eq",
      "H-705"
     ]
    ]
   },
   {
    "n": "Distillation column",
    "c": "Separation",
    "s": "col",
    "sum": "A tall vessel full of trays where vapour rises and liquid falls, separating a mixture by boiling point. Here the scrub column takes heavy hydrocarbons out of the gas before it is liquefied.",
    "how": "Hot feed enters near the bottom. Lighter components rise to the top; reflux returned at the top washes heavy material back down. Side draws take off kerosene and diesel.",
    "watch": "Top temperature (it sets the product cut), pressure, levels and the analyser on the top product.",
    "wrong": "Flooding at high load, pressure rising when cooling is lost, off-spec products.",
    "at": [
     [
      "liq",
      "eq",
      "C-303"
     ]
    ]
   },
   {
    "n": "Overhead condenser and reflux drum",
    "c": "Separation",
    "s": "drum",
    "sum": "Condenses the column's top vapour and holds it so some can go back as reflux and the rest leave as product.",
    "how": "Air or water cools the vapour. The drum level controller sends excess liquid out as naphtha; a pressure controller vents gas.",
    "watch": "Drum level, column pressure, cooling water or fan status.",
    "wrong": "Loss of cooling makes the pressure climb towards the relief valve.",
    "at": [
     [
      "liq",
      "pmp",
      "P-303A"
     ]
    ]
   },
   {
    "n": "Surge drum",
    "c": "Separation",
    "s": "drum",
    "sum": "A buffer vessel between two parts of a plant so a short mismatch in flows doesn't starve the pumps.",
    "how": "Its level rises and falls as inflow and outflow differ. The operator balances the two flows to keep it in range.",
    "watch": "Level trend: a steady slope means the flows don't match.",
    "wrong": "Running empty and tripping the pumps, or overflowing.",
    "at": [
     [
      "mrc",
      "eq",
      "D-408"
     ]
    ]
   },
   {
    "n": "Shell-and-tube heat exchanger",
    "c": "Heat transfer",
    "s": "hx",
    "sum": "One fluid flows through a bundle of tubes, the other around them in the shell, and heat passes through the tube walls.",
    "how": "Crude preheat exchangers recover heat from hot products, which saves furnace fuel.",
    "watch": "Inlet and outlet temperatures on both sides; falling duty over months means fouling.",
    "wrong": "Fouling, tube leaks that mix the two fluids.",
    "at": [
     [
      "liq",
      "eq",
      "E-302"
     ]
    ]
   },
   {
    "n": "Reboiler and steam trap",
    "c": "Heat transfer",
    "s": "hx",
    "sum": "Supplies heat at the bottom of a column with steam. The trap lets condensate out without letting steam escape.",
    "how": "Steam condenses on the tubes and gives up its heat. If the condensate can't leave, it floods the bundle and the heat transfer collapses.",
    "watch": "Bottom temperature against steam flow. If steam looks normal but temperature falls, suspect the trap.",
    "wrong": "Stuck traps, waterhammer, fouled tubes.",
    "at": [
     [
      "agr",
      "ctl",
      "TIC-206"
     ]
    ]
   },
   {
    "n": "Sour water stripper",
    "c": "Separation",
    "s": "col",
    "sum": "Uses steam to strip H₂S and ammonia out of process water so it can be treated.",
    "how": "Sour water enters at the top, steam rises from the reboiler and carries the gases off the top to the sulphur plant.",
    "watch": "Steam-to-feed ratio, bottom temperature, and the H₂S in the stripped water.",
    "wrong": "Too little steam: H₂S in the water. Too much: wasted energy and high overhead pressure."
   },
   {
    "n": "Centrifugal compressor",
    "c": "Rotating equipment",
    "s": "comp",
    "sum": "A high-speed machine that raises gas pressure, here pushing sour gas through the amine absorber.",
    "how": "Impellers on a shaft spinning at around 9,000 rpm. Pressurised oil lubricates the bearings and the seals keep gas in.",
    "watch": "Surge margin, vibration, lube oil pressure and bearing temperatures.",
    "wrong": "Surge, lube oil loss, high vibration, seal gas failure.",
    "at": [
     [
      "mrc",
      "eq",
      "K-401"
     ],
     [
      "tnk",
      "eq",
      "K-503"
     ]
    ]
   },
   {
    "n": "Anti-surge control",
    "c": "Control and safety",
    "s": "cv",
    "sum": "Recycles gas from discharge back to suction so flow through the compressor never falls below the surge line.",
    "how": "A fast controller watches flow against a minimum and opens the recycle valve within a second or two when flow drops.",
    "watch": "Surge margin and that the controller is in AUTO.",
    "wrong": "Left in manual, or a slow valve, and the compressor surges: flow reverses, vibration spikes.",
    "at": [
     [
      "mrc",
      "ctl",
      "FIC-404"
     ]
    ]
   },
   {
    "n": "Lube oil system",
    "c": "Rotating equipment",
    "s": "pump",
    "sum": "Pumps, filters and coolers that keep oil flowing to a machine's bearings.",
    "how": "A main pump runs with the machine; an auxiliary pump starts on low pressure. Duplex filters can be switched with the machine running.",
    "watch": "Oil pressure, filter differential pressure, oil temperature and tank level.",
    "wrong": "Clogged filters, aux pump not in auto, water in the oil.",
    "at": [
     [
      "mrc",
      "pmp",
      "P-407B"
     ]
    ]
   },
   {
    "n": "Amine absorber",
    "c": "Separation",
    "s": "col",
    "sum": "A column where gas rises against falling amine solution, which absorbs the H₂S.",
    "how": "Lean amine enters at the top and leaves the bottom rich in H₂S. The ratio of amine to gas and the leanness of the amine set how clean the gas gets.",
    "watch": "Sweet gas H₂S, pressure drop across the column, amine flow.",
    "wrong": "Foaming from hydrocarbons, which raises pressure drop and carries amine over.",
    "at": [
     [
      "agr",
      "eq",
      "C-201"
     ]
    ]
   },
   {
    "n": "Amine regenerator",
    "c": "Separation",
    "s": "col",
    "sum": "Boils the H₂S back out of the rich amine so it can be reused.",
    "how": "Steam in the reboiler heats the amine; the H₂S leaves overhead. Lean loading falls as steam goes up.",
    "watch": "Lean loading, reboiler steam, top temperature.",
    "wrong": "Too little steam leaves the amine loaded, so the absorber can't clean the gas.",
    "at": [
     [
      "agr",
      "eq",
      "C-202"
     ]
    ]
   },
   {
    "n": "Water-tube boiler and steam drum",
    "c": "Utilities",
    "s": "boiler",
    "sum": "Burns fuel to boil water in tubes. A steam drum on top separates steam from water.",
    "how": "The drum level must stay in a narrow band: too low and the tubes overheat, too high and water carries into the steam.",
    "watch": "Drum level, steam pressure, feedwater flow, flue gas oxygen.",
    "wrong": "Shrink and swell fool the level controller; feedwater pump trips; tube leaks."
   },
   {
    "n": "Deaerator and feedwater pumps",
    "c": "Utilities",
    "s": "tank",
    "sum": "Heats boiler water to drive out oxygen, then high-pressure pumps push it into the drum.",
    "how": "Oxygen corrodes boiler tubes, so the deaerator strips it with steam. The feedwater pumps are among the most critical on site.",
    "watch": "Deaerator level, pump status, feedwater flow.",
    "wrong": "Losing a feedwater pump empties the drum in about a minute."
   },
   {
    "n": "Vacuum column and ejectors",
    "c": "Separation",
    "s": "col",
    "sum": "Distils heavy oil at a fraction of atmospheric pressure so it boils without cracking.",
    "how": "Steam ejectors pull the column down to about 20 mbar. At that pressure lube oil boils around 320 °C instead of well over 400 °C, where it would break down and darken.",
    "watch": "Column pressure, ejector steam, heater outlet temperature.",
    "wrong": "Air leaks at flanges, low motive steam pressure, fouled ejector condensers."
   },
   {
    "n": "Clay bleaching and leaf filters",
    "c": "Separation",
    "s": "col",
    "sum": "Fine clay adsorbs the colour bodies and leftover additives from the oil, then pressure leaf filters catch the clay.",
    "how": "Clay is dosed in proportion to flow. The spent clay builds a cake on the filter leaves, so pressure drop rises steadily until you swap to the standby filter.",
    "watch": "Clay dose, filter pressure drop, product colour.",
    "wrong": "Fine clay blinds the leaves fast; underdosing leaves the oil dark."
   },
   {
    "n": "Steam turbine generator",
    "c": "Utilities",
    "s": "gen",
    "sum": "Expands high-pressure steam through a turbine to make electricity for the site.",
    "how": "Here it is a back-pressure turbine: exhaust steam goes on to process users. Less site generation means more imported from the grid.",
    "watch": "Megawatts, steam flow, inlet pressure, grid import.",
    "wrong": "Low steam pressure or water carry-over trips it."
   },
   {
    "n": "Flare stack",
    "c": "Control and safety",
    "s": "stack",
    "sum": "The site's safety valve: gas that can't be kept in the plant is burned at height.",
    "how": "Relief valves and emergency vents all lead to the flare header. A pilot burns continuously so anything arriving is lit.",
    "watch": "Flare flow. Any flaring is a sign something upstream is wrong.",
    "wrong": "Large or smoky flaring, liquid carry-over to the flare.",
    "at": [
     [
      "utl",
      "eq",
      "FLARE"
     ],
     [
      "tnk",
      "ctl",
      "PIC-506"
     ]
    ]
   },
   {
    "n": "API oil separator",
    "c": "Water treatment",
    "s": "basin",
    "sum": "A long slow basin where oil floats to the top of the water and is skimmed off.",
    "how": "Named after the American Petroleum Institute design. Slow flow gives droplets time to rise; a skimmer removes the oil layer.",
    "watch": "Oil layer thickness, skimmer status.",
    "wrong": "Oil slugs overwhelm it and oil carries over to the biology and the harbour."
   },
   {
    "n": "pH neutralisation",
    "c": "Water treatment",
    "s": "basin",
    "sum": "Doses acid or caustic to bring water to near-neutral pH before discharge.",
    "how": "pH is logarithmic, so the dose needed is wildly non-linear: near pH 7 a drop moves it a lot, at pH 10 a bucket barely does.",
    "watch": "Inlet and outlet pH, dosing pump output.",
    "wrong": "Overshoot, a saturated dosing pump, fouled pH probes."
   },
   {
    "n": "Aeration basin and blower",
    "c": "Water treatment",
    "s": "blower",
    "sum": "Bacteria eat the dissolved hydrocarbons; blowers supply the oxygen they need.",
    "how": "A dissolved oxygen controller sets blower speed. Higher load or warmer water needs more air.",
    "watch": "Dissolved oxygen, blower output, sludge health.",
    "wrong": "Toxic shocks (H₂S, pH extremes, oil) kill the biology, which takes weeks to recover."
   },
   {
    "n": "Clarifier",
    "c": "Water treatment",
    "s": "clar",
    "sum": "A round settling tank where sludge sinks and clean water overflows the rim.",
    "how": "A slowly rotating bridge scrapes sludge to the centre, where a pump returns it to the aeration basin.",
    "watch": "Sludge blanket depth and effluent solids.",
    "wrong": "A rising blanket washes solids out with the effluent."
   },
   {
    "n": "Pressure transmitter",
    "c": "Instruments",
    "s": "val",
    "sum": "Turns a pressure, a level or a flow into the number on your screen.",
    "how": "The process pushes on a thin diaphragm, a sealed capsule measures the push, and the electronics send it on as a 4 to 20 mA signal with digital data on top. The same instrument measures level as the weight of the liquid, and flow as the pressure drop over an orifice.",
    "watch": "A value that is flat to the last digit, or stuck at 0 or 100 %. A live process always moves a little.",
    "wrong": "Plugged or frozen impulse lines, a manifold valve left closed, the wrong range, water in the housing.",
    "at": [
     [
      "inl",
      "tag",
      "LI-102"
     ],
     [
      "utl",
      "tag",
      "PI-704"
     ]
    ]
   },
   {
    "n": "Online analyser",
    "c": "Instruments",
    "s": "val",
    "sum": "An instrument that measures composition or quality, not just pressure or temperature.",
    "how": "Distillation analysers, H₂S meters and pH probes sample the process every few minutes. They lag, so act on temperature and flow and confirm with the analyser.",
    "watch": "The trend more than the number, and whether it agrees with the lab.",
    "wrong": "Drift, plugged sample lines, long dead time that tempts operators to over-correct.",
    "at": [
     [
      "agr",
      "tag",
      "AI-202"
     ],
     [
      "inl",
      "tag",
      "AI-107"
     ]
    ]
   },
   {
    "n": "PID controller",
    "c": "Control and safety",
    "s": "ctl",
    "sum": "The loop that holds a measurement (PV) at a target (SP) by moving an output (OP).",
    "how": "Proportional action reacts to the size of the error; integral action keeps pushing until the error is gone; derivative (rarely used) reacts to its rate. In Operator Arena you can tune Kp and Ti on every loop.",
    "watch": "PV against SP on the trend. Slow drift means integral too weak; oscillation means too much gain.",
    "wrong": "Wind-up at a saturated valve, bad tuning, a direct/reverse action mix-up.",
    "at": [
     [
      "liq",
      "ctl",
      "TIC-305"
     ]
    ]
   },
   {
    "n": "Controller modes",
    "c": "Control and safety",
    "s": "ctl",
    "sum": "MAN, AUTO and CAS decide who sets the output.",
    "how": "In MAN you set the output directly; the setpoint tracks the measurement so switching to AUTO is bumpless. In AUTO the controller moves the output to hold your setpoint. In CAS another controller writes the setpoint.",
    "watch": "Loops left in MAN are a top cause of upsets.",
    "wrong": "Switching to AUTO with a stale setpoint; leaving a protection loop in MAN.",
    "at": [
     [
      "liq",
      "ctl",
      "FIC-301"
     ]
    ]
   },
   {
    "n": "Three-element drum level",
    "c": "Control and safety",
    "s": "ctl",
    "sum": "Drum level control that uses steam flow and feedwater flow as well as level.",
    "how": "The level controller trims a feedwater flow controller whose setpoint starts from the steam flow. Feedwater follows a demand change before the level reacts.",
    "watch": "Whether FIC-504 is in CAS. In MAN the level controller drives the valve alone.",
    "wrong": "Single-element control fighting shrink and swell."
   },
   {
    "n": "Shrink and swell",
    "c": "Control and safety",
    "s": "boiler",
    "sum": "Why a boiler drum level goes the wrong way first.",
    "how": "When steam demand rises, drum pressure falls and the water boils harder; the bubbles make the level swell up even though water is being lost. A pressure rise does the opposite.",
    "watch": "Steam pressure and level together on one trend.",
    "wrong": "A level controller that cuts feedwater on swell, then the level crashes."
   },
   {
    "n": "Compressor surge",
    "c": "Control and safety",
    "s": "comp",
    "sum": "A violent flow reversal when a compressor can't make enough pressure at low flow.",
    "how": "Below the surge line the impeller can't hold the discharge pressure; gas flows backward, pressure drops, flow resumes, and it repeats every second or two.",
    "watch": "Surge margin. Keep it above about 10 %.",
    "wrong": "Damage to bearings and seals, trips, in bad cases a wrecked rotor.",
    "at": [
     [
      "mrc",
      "tag",
      "XI-405"
     ]
    ]
   },
   {
    "n": "Alarm priorities",
    "c": "Control and safety",
    "s": "val",
    "sum": "Alarms tell you what needs action, in order.",
    "how": "Red is high priority (trips, high-high and low-low), amber is medium (high and low). Flashing means unacknowledged. Acknowledging doesn't fix anything; it says you've seen it.",
    "watch": "The first alarm in a flood is usually the cause; the rest are effects.",
    "wrong": "Alarm floods, nuisance alarms people stop reading, acknowledging without acting.",
    "at": [
     [
      "ov",
      "ov",
      ""
     ]
    ]
   },
   {
    "n": "Trips and interlocks",
    "c": "Control and safety",
    "s": "xv",
    "sum": "Automatic actions that shut equipment down when a safe limit is crossed.",
    "how": "A trip acts on its own instruments, separately from control. After a trip, find the cause, fix it, then reset. A reset is refused while the fault is still there.",
    "watch": "Trip causes in the alarm list.",
    "wrong": "Resetting and restarting without knowing why it tripped.",
    "at": [
     [
      "ov",
      "ov",
      ""
     ]
    ]
   },
   {
    "n": "High-performance HMI",
    "c": "Control and safety",
    "s": "val",
    "sum": "Why the control screens are grey.",
    "how": "When everything normal is grey, colour only appears for abnormal states, so your eye goes straight to the problem. Filled shapes are running equipment; values turn amber or red only in alarm.",
    "watch": "Colour. If you see it, there's a reason.",
    "wrong": "Bright, busy screens hide the one value that matters.",
    "at": [
     [
      "ov",
      "ov",
      ""
     ]
    ]
   },
   {
    "n": "Site cause-and-effect matrix",
    "c": "Procedures",
    "s": "xv",
    "sum": "Every automatic trip at Kestrel Bay in one table: what starts it, at what value, and what it does.",
    "how": "A cause-and-effect (C&E) chart is how a plant documents its safety logic. Each row is an initiator (a measurement crossing a trip value), each effect is what the safety system does on its own. Read it before you bypass anything.",
    "watch": "Which trips share an effect: several different causes all end in a train trip.",
    "wrong": "Bypassing a trip to keep running without understanding what it protects.",
    "ce": [
     [
      "INL",
      "Slug catcher level LI-102",
      "High-high",
      "Close inlet ESD valve XV-101"
     ],
     [
      "LIQ",
      "LNG outlet temperature TI-305",
      "Warmer than -146 °C",
      "Train trip: close XV-301, feed FIC-301 to MAN 0"
     ],
     [
      "LIQ",
      "Cold box pressure drop PDI-307",
      "> 1.9 bar",
      "Train trip (ice or heavies blockage)"
     ],
     [
      "LIQ",
      "Rundown to storage",
      "Both tank inlets closed",
      "Train trip"
     ],
     [
      "UTL",
      "Hot oil outlet temperature TI-705",
      "> 275 °C",
      "Trip hot oil heater H-705"
     ],
     [
      "MRC",
      "K-401 or K-402 stopped",
      "Any cause",
      "Recycle valve FV-404 or FV-408 opens fully and stays open for the next start"
     ],
     [
      "MRC",
      "GT-401 exhaust temperature TI-402",
      "> 600 °C",
      "Trip MR string K-401, then train trip"
     ],
     [
      "MRC",
      "Lube oil pressure PI-407",
      "Low-low (aux pump fails)",
      "Trip MR string K-401"
     ],
     [
      "MRC",
      "Compressor surge XI-405 / XI-408",
      "Deep surge",
      "Trip that compressor string"
     ],
     ["MRC", "K-402 discharge pressure PI-413", "> 20 barg", "Trip propane compressor K-402"],
     ["MRC", "K-402 discharge temperature TI-414", "> 175 °C", "Trip propane compressor K-402"],
     ["MRC", "K-402 suction drum level LI-415", "> 80 %", "Trip propane compressor K-402 (liquid carry-over)"],
     [
      "UTL",
      "Fuel gas header PI-704",
      "< 18 barg for 5 s",
      "Trip both refrigerant strings"
     ],
     [
      "TNK",
      "Tank level LI-501 / LI-502",
      "High-high 95 %",
      "Close that tank's rundown valve XV-501 / XV-502"
     ],
     [
      "TNK",
      "Tank level LI-501 / LI-502",
      "Low-low",
      "Trip in-tank pumps on that tank"
     ],
     [
      "JTY",
      "Ship drift XI-606",
      "> 3 m",
      "ESD-1: stop loading pumps, close XV-601"
     ],
     [
      "JTY",
      "Ship drift XI-606",
      "> 4.2 m",
      "ESD-2: emergency release of the loading arms"
     ],
     [
      "JTY",
      "Ship cargo level LC-SHIP",
      "High-high 98.5 %",
      "ESD-1: stop loading"
     ],
     [
      "UTL",
      "Grid frequency / power reserve",
      "Under-frequency stage 1",
      "Shed 12 MW non-essential load"
     ],
     [
      "UTL",
      "Grid frequency / power reserve",
      "Under-frequency stage 2",
      "Trip pumps, blackout risk"
     ]
    ],
    "at": [
     [
      "ov",
      "ov",
      ""
     ]
    ]
   },
   {
    "n": "Procedure: start a centrifugal pump",
    "c": "Procedures",
    "s": "pump",
    "sum": "The safe start-up sequence for any centrifugal pump on the site, for example lean amine pump P-203B.",
    "how": "Pumps are started against a nearly closed discharge so the motor does not see a huge inrush load, and only once the casing is full of liquid. Cryogenic pumps also need cooling down first.",
    "watch": "Discharge pressure rising to the shut-off head, then motor amps settling as you open up.",
    "wrong": "Starting a dry or gas-filled pump, or a warm cryogenic pump, wrecks the seal and bearings.",
    "steps": [
     "Check the field: the pump is released from maintenance, guards fitted, seal support and bearing oil OK.",
     "Open the suction valve fully and vent the casing until liquid comes out with no gas. For an LNG pump, cool the casing down first.",
     "Set the discharge control valve low (10 to 20 %) or crack the discharge block valve.",
     "Start the motor. Watch discharge pressure rise to about shut-off head within a few seconds.",
     "Open the discharge slowly to the required flow. Check amps, vibration and seal.",
     "Put the controller back in AUTO and log the start."
    ],
    "at": [
     [
      "agr",
      "pmp",
      "P-203B"
     ]
    ]
   },
   {
    "n": "Procedure: cool down the loading line",
    "c": "Procedures",
    "s": "arms",
    "sum": "Bringing the jetty line and arms from warm to -150 °C before a cargo.",
    "how": "A trickle of LNG flows through the line and boils. The vapour goes back to the tank BOG system. Only when the line is cold does the loading rate ramp up.",
    "watch": "Line temperature TI-605, arm pressure PI-602, and tank pressure PI-503 because the cool-down vapour all goes to the BOG compressors.",
    "wrong": "Full flow into a warm line: JTY.COLD alarm, pressure surges, flange leaks.",
    "steps": [
     "Confirm the arms are connected, purged and leak-tested, and ESD-1 is reset.",
     "Start one in-tank pump on minimum flow (recycle).",
     "Open XV-601 and set FIC-601 to a low flow, under 2 500 m³/h.",
     "Watch TI-605 fall. Hold the low rate until it is colder than about -130 °C.",
     "Check BOG compressor capacity: start the second BOG compressor if PI-503 is climbing.",
     "Ramp FIC-601 up in steps while watching arm pressure and ship tank pressure."
    ],
    "at": [
     [
      "jty",
      "ctl",
      "FIC-601"
     ],
     [
      "jty",
      "tag",
      "TI-605"
     ]
    ]
   },
   {
    "n": "Procedure: top off a carrier",
    "c": "Procedures",
    "s": "carrier",
    "sum": "Finishing a cargo without hitting the ship's high-high level.",
    "how": "The last few percent are loaded at a reduced rate so the ship's cargo officer can hold each tank on target. Stopping too late trips ESD-1 at 98.5 %.",
    "watch": "Cargo level LC-SHIP, the loading rate FI-601 and ship tank pressure PI-603.",
    "wrong": "Running at full rate to the end: the high-high level trips ESD-1, a fault that is logged against the terminal.",
    "steps": [
     "At about 90 % agree the topping-off rate with the ship.",
     "Reduce FIC-601 to about 3 000 m³/h, then to 1 500 m³/h from 96 %.",
     "Stop the second in-tank pump.",
     "At 98 % stop loading: FIC-601 to 0, close XV-601.",
     "Drain and purge the arms with nitrogen, then disconnect."
    ],
    "at": [
     [
      "jty",
      "ctl",
      "FIC-601"
     ]
    ]
   },
   {
    "n": "Procedure: restart the train after a trip",
    "c": "Procedures",
    "s": "mche",
    "sum": "Getting the liquefaction train back after an automatic trip, without thermal shock.",
    "how": "After a trip the cold box starts to warm and the refrigerant settles. You restart from the cause outward: fix the cause, restore refrigeration, then bring feed back slowly.",
    "watch": "The trip cause in the alarm list, TI-305, the cool-down rate TI-308, and refrigerant compressor surge margin.",
    "wrong": "Resetting with the cause still active, or ramping feed so fast that TI-308 goes above 6 °C/min.",
    "steps": [
     "Read the first-out alarm and fix the cause (for example derime if PDI-307 tripped it).",
     "Check both refrigerant strings are running and out of surge. Restart them if they tripped.",
     "Reset the train trip on E-305.",
     "Put FIC-301 in MAN and open feed slowly, about 100 t/h per minute.",
     "Watch TI-305 come down and keep TI-308 under 6 °C/min.",
     "When TI-305 is below -155 °C, put TIC-305 and FIC-301 back in AUTO and ramp to target."
    ],
    "at": [
     [
      "liq",
      "eq",
      "E-305"
     ],
     [
      "liq",
      "ctl",
      "FIC-301"
     ]
    ]
   },
   {
    "n": "Procedure: swing rundown between tanks",
    "c": "Procedures",
    "s": "lngt",
    "sum": "Switching LNG rundown from a full tank to the other without blocking the train.",
    "how": "The second tank's inlet is opened before the first is closed, so the rundown always has a path. Closing first blocks the rundown and trips the train.",
    "watch": "Both tank levels, tank pressure, and the rundown flow FI-306.",
    "wrong": "Closing the old inlet first, or letting the full tank reach high-high and closing itself.",
    "steps": [
     "Check the receiving tank has room and its fill mode suits the LNG (top fill if the rundown is heavier).",
     "Open the receiving tank inlet XV-501 or XV-502.",
     "Confirm flow into the new tank: its level starts to rise.",
     "Close the full tank inlet.",
     "Log the swap time and both levels."
    ],
    "at": [
     [
      "tnk",
      "vlv",
      "XV-501"
     ],
     [
      "tnk",
      "vlv",
      "XV-502"
     ]
    ]
   },
   {
    "n": "Procedure: changeover to the standby pump",
    "c": "Procedures",
    "s": "pump",
    "sum": "Swapping the duty from pump A to pump B without a flow dip, for maintenance or to share running hours.",
    "how": "Both pumps run in parallel for a short time, then the old one is stopped. The process never sees a gap in flow.",
    "watch": "Total flow and discharge pressure while both run, and the amps of each pump.",
    "wrong": "Stopping A before B has taken load: a flow dip that can trip downstream equipment.",
    "steps": [
     "Line up pump B: suction open, vented, discharge closed or minimum flow line open.",
     "Start pump B and confirm it builds pressure.",
     "Slowly open B's discharge while the flow controller holds total flow steady.",
     "With both pumps sharing, check flow, pressure and amps are stable.",
     "Close A's discharge slowly, then stop pump A.",
     "Set A to standby AUTO (or isolate it for maintenance) and log it."
    ],
    "at": [
     [
      "utl",
      "pmp",
      "P-706A"
     ],
     [
      "utl",
      "pmp",
      "P-706B"
     ]
    ]
   },
   {
    "n": "Procedure: bumpless MAN to AUTO",
    "c": "Procedures",
    "s": "cv",
    "sum": "Handing a loop back to the controller without kicking the process.",
    "how": "In MAN you set the valve directly. When you switch to AUTO the controller starts from the current output, so the process only moves if the set point is far from the measurement.",
    "watch": "The gap between PV and SP at the moment you switch, and the output for the first minute.",
    "wrong": "Switching to AUTO with a big gap between SP and PV: the valve jumps and the process upsets.",
    "steps": [
     "In MAN, move the output until the measurement (PV) is steady near where you want it.",
     "Put the set point equal to the current PV.",
     "Switch to AUTO and watch the output for a minute: it should barely move.",
     "Now move the set point to the target in small steps.",
     "If the loop oscillates, return to MAN, note it and ask for the loop to be retuned."
    ],
    "at": [
     [
      "liq",
      "ctl",
      "FIC-301"
     ]
    ]
   }
  ];
  return { SCN, LIB };
})();

// Where the generic equipment types are used at Kestrel Bay LNG.
window.MAP_LIB_AT = LIB => {
  const AT = {
    'Pressure safety valve': ['tnk', 'inl', 'liq'], 'Gate valve': ['inl', 'jty'], 'Check valve': ['agr', 'utl'],
    'Butterfly valve': ['mrc'], 'Orifice flow meter': ['inl', 'liq'], 'Knock-out drum': ['utl', 'tnk'], 'Gas turbine': ['utl', 'mrc'], 'Pig launcher': ['inl'], 'Three-phase separator': ['inl']
  };
  const TAGS = { 'Air-cooled exchanger (fin-fan)': [['mrc', 'eq', 'E-404']], 'Knock-out drum': [['utl', 'eq', 'D-708']], 'Gas turbine': [['utl', 'eq', 'GTG-701'], ['mrc', 'eq', 'K-401']], 'Concept: inside a distillation tray': [['liq', 'eq', 'C-303'], ['agr', 'eq', 'C-201']], 'Concept: the feedback control loop': [['liq', 'ctl', 'TIC-305'], ['tnk', 'ctl', 'PIC-503']], 'Concept: pump cavitation': [['tnk', 'pmp', 'P-501A'], ['agr', 'pmp', 'P-203A']] };
  for (const l of LIB) if (TAGS[l.n]) l.at = TAGS[l.n];
  for (const l of LIB) if (AT[l.n] && !(l.at && l.at.length)) l.at = AT[l.n].map(u => [u, 'u', '']);
};
