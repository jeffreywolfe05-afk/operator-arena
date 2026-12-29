/* Operator Arena · Halden Chemicals content: scored assignments (EO/MEG) and the library links.
   The generic equipment library is shared with the other maps (loaded from ../lng/js/content.js first). */
window.CONTENT = (() => {
  const g = id => PL.get(id);
  const running = id => PL.S.pmp[id] && PL.S.pmp[id].run;
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const alm = k => !!PL.S.alarms[k];
  const done = k => !!PL.S.done[k];
  const noTrip = { k: 'keep', t: 'No reactor trip', f: () => !alm('RX.TRIP'), why: 'An EO reactor trip dumps the cycle gas to flare and costs a day of catalyst conditioning.' };
  const noFlash = { k: 'keep', t: 'Feed never enters the flammable region', f: () => g('XI-109') > 0 && !alm('MX-101.FLASH'), why: 'A flash at the mixing nozzle is the accident every EO plant is designed around.' };
  const SCN = [
    {
      id: 'ch-tour', unit: 'mix', level: 1, guided: true, limit: 30 * 60, title: 'Your first shift: the oxygen margin',
      brief: 'EO plants live and die by one number: how far the oxygen in the reactor feed is from the flammable limit. Learn where it is shown and raise production a little without eating the margin.',
      opts: { settle: 400 },
      steps: [
        { t: 'Open the Feed and oxygen mixing screen. Find AI-105 (oxygen in the reactor feed) and XI-108 (the computed flammable limit).', d: () => PL.S.t > 5 },
        { t: 'XI-109 is the margin between them. Click AIC-105 and raise the oxygen setpoint to 8.2 %.', d: () => PL.S.ctl['AIC-105'].sp >= 8.15 },
        { t: 'Watch FI-102 (oxygen) rise and AI-105 follow. The margin XI-109 should stay above 0.8 %.', d: () => g('AI-105') > 8.1 },
        { t: 'Now look at the EO reactor screen: FI-213 EO made rises, and so does the hot spot TI-202.', d: () => g('AI-105') > 8.15 && PL.S.t > 400 },
      ],
      obj: [
        { k: 'reach', t: 'Oxygen in the feed at 8.15 % or more', f: () => g('AI-105') >= 8.15, why: 'More oxygen means more EO per pass.' },
        { k: 'keep', t: 'Flammability margin above 0.8 %', f: () => g('XI-109') > 0.8, why: 'The margin covers analyser error and mixing imperfections.' },
        noTrip,
      ],
    },
    {
      id: 'ch-asu', unit: 'mix', level: 3, limit: 25 * 60, title: 'Emergency: oxygen supply collapses',
      brief: 'The air separation unit next door is running on one cold box. Stay alert: oxygen pressure can fall fast and the ratio controls will chase it.',
      opts: { settle: 400 }, events: [[60, () => fault('mix', 'mix-asu')]],
      hint: 'Losing oxygen is safe for flammability but the reactor cools and selectivity swings. Cut ethylene make-up and hold cycle pressure; keep the reactor out of a trip.',
      obj: [noTrip, noFlash, { k: 'keep', t: 'Cycle gas pressure above 17 barg', f: () => g('PI-120') > 17, why: 'Low pressure starves the recycle compressor.' }],
    },
    {
      id: 'ch-ftx', unit: 'mix', level: 2, limit: 40 * 60, title: 'The oxygen meter that lied',
      brief: 'Instrument techs report the oxygen flow transmitter FT-102 has been drifting on its sister plant. Keep an eye on the oxygen balance.',
      opts: { settle: 400 }, events: [[90, () => fault('mix', 'mix-ftx')]],
      hint: 'If FI-102 reads low, FIC-102 opens the valve and real oxygen rises: AI-105 and AI-104 tell the truth. Put the controller in manual, request a calibration.',
      obj: [noFlash, noTrip, { k: 'reach', t: 'FT-102 calibrated by the field', f: () => done('mix-ftx'), why: 'Only a calibration fixes the cause.' }],
    },
    {
      id: 'ch-runaway', unit: 'rx', level: 3, limit: 25 * 60, title: 'Emergency: steam drum valve drives shut',
      brief: 'The reactor is at full rate. The boiling water on the shell side is the only thing holding the catalyst temperature. Something is about to go wrong with it.',
      opts: { settle: 400 }, events: [[60, () => fault('rx', 'rx-pv')]],
      hint: 'If PV-205 shuts, drum pressure and coolant temperature climb, the catalyst heats up and the reaction accelerates. Take PIC-205 to manual and open the valve, cut oxygen, request the positioner fix.',
      obj: [noTrip, { k: 'keep', t: 'Hot spot below 285 °C', f: () => g('TI-202') < 285, why: 'Above this the reaction runs away: combustion takes over and the catalyst sinters.' }, { k: 'keep', t: 'Thermal stability margin above 1.15', f: () => g('XI-217') > 1.15, why: 'Below 1, heat generation rises faster than heat removal: a runaway.' }],
    },
    {
      id: 'ch-bfw', unit: 'rx', level: 2, limit: 20 * 60, title: 'Boiler feed water pump trip',
      brief: 'The standby boiler feed water pump failed its last auto-start test. Watch the steam drum.',
      opts: { settle: 400 }, events: [[60, () => fault('rx', 'rx-bfw')]],
      hint: 'Start P-207B by hand from its faceplate before LI-206 reaches low-low.',
      obj: [noTrip, { k: 'keep', t: 'Steam drum level above 15 %', f: () => g('LI-206') > 15, why: 'A dry drum means no cooling for 12,000 reactor tubes.' }, { k: 'reach', t: 'Feed water pump B running', f: () => running('P-207B'), why: 'The standby is the first line of defence.' }],
    },
    {
      id: 'ch-mod', unit: 'rx', level: 2, limit: 50 * 60, title: 'Moderator dosing failure',
      brief: 'The ethyl chloride moderator keeps the silver catalyst selective. Its dosing pump has a history of seizing.',
      opts: { settle: 400 }, events: [[60, () => fault('rx', 'rx-mod')]],
      hint: 'Without chloride the catalyst burns more ethylene to CO₂: selectivity falls, the hot spot rises. Request the pump repair and trim oxygen meanwhile.',
      obj: [noTrip, { k: 'keep', t: 'Selectivity above 80 %', f: () => g('XI-211') > 80, why: 'Each point of selectivity is roughly 3,000 t of ethylene a year.' }, { k: 'reach', t: 'Dosing pump repaired', f: () => done('rx-mod'), why: 'The moderator has to come back before the catalyst reconditions itself.' }],
    },
    {
      id: 'ch-k301', unit: 'cyc', level: 3, limit: 25 * 60, title: 'Emergency: recycle compressor trip',
      brief: 'The recycle compressor K-301 has been vibrating. If it trips, the cycle gas stops and the reactor must be protected.',
      opts: { settle: 400 }, events: [[60, () => fault('cyc', 'cyc-k301')]],
      hint: 'No cycle gas flow means no heat removal from the gas side and oxygen can concentrate. Cut oxygen immediately, then request the compressor inspection.',
      obj: [noFlash, { k: 'keep', t: 'Hot spot below 285 °C', f: () => g('TI-202') < 285, why: 'Stagnant gas over hot catalyst is the runaway case.' }, { k: 'reach', t: 'Compressor inspected', f: () => done('cyc-k301'), why: 'The cause must be known before a restart.' }],
    },
    {
      id: 'ch-co2', unit: 'cyc', level: 2, limit: 45 * 60, title: 'Carbonate foaming',
      brief: 'The hot potassium carbonate system removes the CO₂ the reactor makes. Hydrocarbons have been creeping into it.',
      opts: { settle: 400 }, events: [[60, () => fault('cyc', 'cyc-foam')]],
      hint: 'Foam lowers CO₂ removal, CO₂ builds up in the cycle gas and the catalyst slows down. Inject antifoam from the field.',
      obj: [noTrip, { k: 'keep', t: 'CO₂ in reactor feed below 4.5 %', f: () => g('AI-308') < 4.5, why: 'CO₂ is a catalyst inhibitor: rate falls and the operators chase it with temperature.' }, { k: 'reach', t: 'Antifoam injected', f: () => done('cyc-foam'), why: 'Antifoam breaks the foam within minutes.' }],
    },
    {
      id: 'ch-argon', unit: 'cyc', level: 2, limit: 60 * 60, title: 'The purge valve that stuck',
      brief: 'Argon comes in with the oxygen and only leaves through the purge. The purge valve has been sluggish.',
      opts: { settle: 400 }, events: [[60, () => fault('cyc', 'cyc-purge')]],
      hint: 'Argon builds slowly. Watch AI-306 and free the purge valve before it reaches 8 %.',
      obj: [noTrip, { k: 'keep', t: 'Argon below 8 %', f: () => g('AI-306') < 8, why: 'Inerts dilute the reactants and shift the flammable limit.' }, { k: 'reach', t: 'Purge valve freed', f: () => done('cyc-purge'), why: 'Venting by hand wastes ethylene.' }],
    },
    {
      id: 'ch-eo-slip', unit: 'eor', level: 2, limit: 20 * 60, title: 'Lean water pump trip',
      brief: 'The EO absorber washes the EO out of the cycle gas with cold water. The standby lean water pump is on its test week.',
      opts: { settle: 400 }, events: [[60, () => fault('eor', 'eor-p401')]],
      hint: 'Without lean water EO slips back to the reactor, where it burns. Start P-401B by hand.',
      obj: [noTrip, { k: 'keep', t: 'EO slip below 300 ppm', f: () => g('AI-403') < 300, why: 'EO recycled to the reactor burns to CO₂ and heat.' }, { k: 'reach', t: 'Lean water pump B running', f: () => running('P-401B'), why: 'Restore absorption first, investigate after.' }],
    },
    {
      id: 'ch-flood', unit: 'eor', level: 3, limit: 50 * 60, title: 'Column flooding',
      brief: 'The EO purification column has polymer on its trays. Purity is fine at the moment.',
      opts: { settle: 400 }, events: [[60, () => fault('eor', 'eor-flood')]],
      hint: 'Rising dP and falling purity mean flooding. Cut the boil-up and reflux a little, then request a hot-water tray wash.',
      obj: [{ k: 'keep', t: 'EO purity above 99.95 %', f: () => g('AI-410') > 99.95, why: 'Off-spec EO cannot go to the high-purity customers.' }, { k: 'keep', t: 'Column below 88 % of flood', f: () => g('XI-415') < 88, why: 'At flood the column stops separating.' }, { k: 'reach', t: 'Trays washed', f: () => done('eor-wash'), why: 'Washing restores capacity.' }],
    },
    {
      id: 'ch-glycol', unit: 'gly', level: 1, limit: 40 * 60, title: 'More DEG for a customer',
      brief: 'Sales has a diethylene glycol order. Lowering the water-to-EO ratio makes more DEG and TEG. Bring the ratio from 20 down to 15 without overheating the glycol reactor.',
      opts: { settle: 400 },
      hint: 'Less water means less heat sink: the outlet temperature rises. Move FFIC-502 in steps and watch TI-505 and the bubble-point margin XI-508.',
      obj: [{ k: 'reach', t: 'Water/EO ratio at 15.5 or lower', f: () => g('XI-503') <= 15.5, why: 'The customer needs the DEG.' }, { k: 'keep', t: 'Reactor outlet below 205 °C', f: () => g('TI-505') < 205, why: 'Hot glycol degrades and colours the product.' }, { k: 'keep', t: 'No flashing in the reactor (margin above 1.5 bar)', f: () => g('XI-508') > 1.5, why: 'Flashing EO in a plug-flow reactor is a runaway risk.' }],
    },
    {
      id: 'ch-pv506', unit: 'gly', level: 3, limit: 20 * 60, title: 'Back-pressure valve fails open',
      brief: 'The glycol reactor is held liquid by pressure. That pressure depends on one valve.',
      opts: { settle: 400 }, events: [[60, () => fault('gly', 'gly-pv')]],
      hint: 'If PV-506 opens, pressure falls and EO boils in the reactor. Cut EO feed and request the hand-wheel.',
      obj: [{ k: 'keep', t: 'Bubble-point margin above 1.5 bar', f: () => g('XI-508') > 1.5, why: 'Boiling EO is a decomposition hazard.' }, { k: 'reach', t: 'PV-506 on its hand-wheel', f: () => done('gly-pv'), why: 'The field restores pressure control.' }],
    },
    {
      id: 'ch-vac', unit: 'dst', level: 2, limit: 50 * 60, title: 'Losing vacuum on the MEG column',
      brief: 'The MEG column runs under vacuum so glycol boils below the temperature where it breaks down. The steam ejectors are old.',
      opts: { settle: 400 }, events: [[60, () => fault('dst', 'dst-ej')]],
      hint: 'Rising top pressure lifts the bottom temperature: UV quality falls. Reduce the boil-up and request the ejector overhaul.',
      obj: [{ k: 'keep', t: 'Bottom temperature below 185 °C', f: () => g('TI-609') < 185, why: 'Hot MEG forms aldehydes that kill the UV transmittance.' }, { k: 'keep', t: 'UV transmittance above 76 %', f: () => g('XI-608') > 76, why: 'Fibre-grade MEG needs high UV.' }, { k: 'reach', t: 'Ejectors overhauled', f: () => done('dst-ej'), why: 'Vacuum must come back.' }],
    },
    {
      id: 'ch-eo-tank', unit: 'utl', level: 3, limit: 30 * 60, title: 'Emergency: EO storage warming up',
      brief: 'EO storage is kept cold by refrigeration. The chillers have both been in maintenance this month.',
      opts: { settle: 400 }, events: [[60, () => fault('utl', 'utl-chill')]],
      hint: 'Warm EO raises the vapour concentration towards the decomposition limit. Request the chiller check and raise nitrogen blanket pressure.',
      obj: [{ k: 'keep', t: 'EO tank below 18 °C', f: () => g('TI-722') < 18, why: 'Warm EO polymerises and can decompose violently.' }, { k: 'keep', t: 'EO in tank vapour below 55 %', f: () => g('XI-725') < 55, why: 'Above this the vapour can decompose without air.' }, { k: 'reach', t: 'Chillers checked', f: () => done('utl-chill'), why: 'Cooling must come back.' }],
    },
    {
      id: 'ch-boiler', unit: 'utl', level: 2, limit: 25 * 60, title: 'Package boiler flame failure',
      brief: 'The package boiler covers the steam the reactor does not make. It has been tripping on a flame scanner.',
      opts: { settle: 400 }, events: [[60, () => fault('utl', 'utl-boil')]],
      hint: 'Steam header pressure falls: shed the glycol evaporators first, then inspect the boiler.',
      obj: [{ k: 'keep', t: 'MP steam above 8 barg', f: () => g('PI-701') > 8, why: 'Below this the ejectors and strippers stop working.' }, { k: 'reach', t: 'Boiler inspected', f: () => done('utl-boil'), why: 'The flame scanner must be cleaned before a relight.' }],
    },
    {
      id: 'ch-night', unit: 'ov', level: 3, limit: 90 * 60, title: 'Night shift at Halden',
      brief: 'A full night on the whole complex. Things will go wrong one after another. Keep it safe first, on spec second, at rate third.',
      opts: { settle: 400 }, events: [[120, () => fault('mix', 'mix-c2h6')], [1500, () => fault('cyc', 'cyc-p312')], [3000, () => fault('dst', 'dst-p606')]],
      hint: 'Ethane-rich ethylene shifts the flammable limit; a carbonate pump and a reflux pump will fail later.',
      obj: [noTrip, noFlash, { k: 'keep', t: 'MEG purity above 99.9 %', f: () => g('AI-607') > 99.9, why: 'Off-spec MEG goes back for reprocessing.' }],
    },
  ];
  return { SCN, LIB: (window.CONTENT && window.CONTENT.LIB || []).map(l => Object.assign({}, l, { at: [] })) };
})();
// The trips and procedures of this site, for the reference section of the library (engine/content2.js puts them in place of the generic ones).
window.MAP_REF = {
  name: "Halden", pump: "boiler feedwater pump P-207B", share: "eight different causes all end in the same action, oxygen shut",
  ce: [
    ["MIX", "Flammability margin XI-109 (2 out of 3 analysers)", "≤ 0.3 %", "Reactor trip: close oxygen valve XV-102, FIC-102 to MAN 0 %"],
    ["MIX", "Local oxygen AI-104 above the limit XI-108", "4 s", "Flashback alarm and reactor trip"],
    ["RX", "Catalyst hot spot TI-202", "≥ 290 °C", "Reactor trip"],
    ["RX", "Steam drum level LI-206", "≤ 12 %", "Reactor trip (loss of cooling)"],
    ["CYC", "Cycle gas flow FI-301 (K-301 lost)", "< 700 t/h", "Reactor trip"],
    ["CYC", "K-301 surge margin XI-302", "< 12 %", "Anti-surge valve FV-302 opens (UIC-302)"],
    ["CYC", "K-301 start", "Oxygen not isolated, or loop below 12 barg", "Start refused"],
    ["GLY", "Reactor feed flow FI-501", "< 5 t/h", "Recycle water valve FV-502 held at 35 %"],
    ["DST", "MEG column pressure PI-605", "> 300 mbar", "Shut reboiler steam FV-606, FIC-606 to MAN 0 %"],
    ["DST", "MEG column bottom TI-609", "> 192 °C", "Shut reboiler steam FV-606, FIC-606 to MAN 0 %"],
    ["UTL", "Package boiler B-701 flame failure", "Flame lost", "Fuel shut, PIC-701 to MAN 0 %; two-minute purge before relight"],
    ["All", "Duty pump trips (standby in AUTO)", "Trip", "Standby pump auto-starts"],
  ],
  sop: [
    { n: "Procedure: restart the EO reactor after a trip", s: "reactor", u: "rx", sum: "Letting the oxygen back in without a hot spot or a flammable loop.", how: "The loop keeps circulating after a trip, because the cycle gas and the steam drum are what cool the catalyst. The oxygen comes back last and slowly.", watch: "Hot spot TI-202, flammability margin XI-109.", wrong: "Opening the oxygen in one big step.", steps: ["Recycle compressor K-301 running and cycle gas FI-301 above 800 t/h.", "Hot spot TI-202 below 270 °C, steam drum LI-206 above 25 %.", "Flammability margin XI-109 above 1 %.", "FIC-102 in MAN at 0 %, then “Reset reactor trip” on MX-101 or R-201.", "Raise the oxygen by about 2 t/h a minute and wait for TI-202 after every step.", "FIC-102 to AUTO, and set its target again."] },
    { n: "Procedure: relight the package boiler", s: "boiler", u: "utl", sum: "Getting half of the site steam back after a flame failure.", how: "The purge blows unburnt gas out of the furnace. After that the boiler lights at low fire and the board brings it up by hand.", watch: "MP steam header PI-701.", wrong: "AUTO at once: the controller sees a large error and goes to full fire on a cold furnace.", steps: ["Shed the big, patient steam users first: the evaporators on FIC-601.", "Have the flame scanner checked.", "On B-701 press “Purge and relight boiler”. The purge takes two minutes.", "Raise PIC-701 in MAN in steps until PI-701 turns.", "AUTO near the setpoint. Then give the users their steam back one by one."] },
    { n: "Procedure: unload a column that floods", s: "col", u: "eor", sum: "Bringing vapour and product down together.", how: "Vapour rate sets the flooding. The product draw has to follow it, or the purity goes.", watch: "Percent of flood XI-415, pressure drop PDI-411, purity AI-410.", wrong: "More steam to push the liquid down. More vapour is what floods it.", steps: ["Compare XI-415 and PDI-411 with the loads. Rising at a constant load means the trays are losing capacity.", "Lower the steam FIC-414 by about 1 t/h.", "Lower the product FIC-412 by about 1.5 t/h with it.", "Wait five minutes and look at AI-410 before the next step.", "Once the trays are clean, load back in the same steps, steam first."] },
    { n: "Procedure: bring the MEG column back after losing vacuum", s: "vac", u: "dst", sum: "Restoring the vacuum before the heat.", how: "The interlock shuts the reboiler steam when the vacuum is lost or the bottom gets too hot. It releases by itself below 180 mbar and 180 °C, but the steam stays off until you bring it back.", watch: "Pressure PI-605, bottom temperature TI-609.", wrong: "Hot glycol breaks down into aldehydes, and the UV quality is gone for hours.", steps: ["Find out why the vacuum went: ejector steam, cooling water or a leak.", "Wait for PI-605 below 180 mbar. The interlock clears.", "Bring the steam back on FIC-606 in MAN, a third at first.", "Check that a reflux pump is running before the next step.", "AUTO near the normal rate, and watch the UV XI-608."] },
  ],
};
window.MAP_LIB_AT = LIB => {
  const AT = { 'Pressure safety valve': ['rx', 'utl'], 'Gate valve': ['mix'], 'Check valve': ['rx', 'gly'], 'Orifice flow meter': ['mix'], 'Knock-out drum': ['cyc'], 'Centrifugal compressor': ['cyc'], 'Shell-and-tube heat exchanger': ['gly', 'eor'], 'Distillation column': ['eor', 'dst'], 'Centrifugal pump': ['eor', 'rx'], 'Steam ejector': ['dst'], 'Flare': ['utl'], 'Package boiler': ['utl'] };
  for (const l of LIB) { const k = Object.keys(AT).find(n => l.n && l.n.toLowerCase().includes(n.toLowerCase())); l.at = k ? AT[k].map(u => [u, 'u', '']) : []; }
};
