/* Operator Arena · Northgate Ammonia content: scored assignments and library links.
   The generic equipment library is shared with the other maps (loaded from ../lng/js/content.js first). */
window.CONTENT = (() => {
  const g = id => PL.get(id);
  const running = id => PL.S.pmp[id] && PL.S.pmp[id].run;
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const alm = k => !!PL.S.alarms[k];
  const done = k => !!PL.S.done[k];
  const noFront = { k: 'keep', t: 'No front-end trip', f: () => !alm('REF.TRIP'), why: 'A reformer trip stops the whole plant: 12 hours to get ammonia flowing again.' };
  const noK401 = { k: 'keep', t: 'Synthesis gas compressor stays on line', f: () => !PL.S.pmp['K-401'].trip, why: 'Without K-401 the loop goes cold and the front end flares all its gas.' };
  const SCN = [
    {
      id: 'nh-tour', unit: 'ref', level: 1, guided: true, limit: 30 * 60, title: 'Your first shift: from methane to ammonia',
      brief: 'Northgate makes 1,500 tonnes of ammonia a day from natural gas, steam and air. Follow the gas from the reformer to the synthesis loop and nudge the reformer a little hotter.',
      opts: { settle: 400 },
      steps: [
        { t: 'Open the Reformers screen. TI-201 is the primary reformer outlet; AI-203 the methane that slips through it.', d: () => PL.S.t > 5 },
        { t: 'Click TIC-201 and raise the setpoint to 805 °C. Hotter reforming converts more methane.', d: () => PL.S.ctl['TIC-201'].sp >= 804 },
        { t: 'Watch the tube wall TI-202: the hottest tube must stay below 925 °C.', d: () => g('TI-201') > 802 },
        { t: 'Now open the Synthesis loop screen and find FI-511, the ammonia made. That is what the whole plant is for.', d: () => PL.S.t > 400 },
      ],
      obj: [{ k: 'reach', t: 'Reformer outlet at 802 °C or more', f: () => g('TI-201') >= 802, why: 'Less methane slip means fewer inerts in the loop.' }, { k: 'keep', t: 'Tube wall below 925 °C', f: () => g('TI-202') < 925, why: 'Every 10 °C over design halves tube life.' }, noFront],
    },
    {
      id: 'nh-zno', unit: 'fds', level: 1, limit: 40 * 60, title: 'Sulphur breakthrough',
      brief: 'The lead zinc oxide bed is nearly spent. Sulphur poisons the nickel reformer catalyst for months.',
      opts: { settle: 400, zno: 0.8 }, events: [[30, () => fault('fds', 'fds-zno')]],
      hint: 'Sample the gas after the beds, then swing to the fresh bed from the D-103 faceplate.',
      obj: [{ k: 'keep', t: 'H₂S after the beds below 200 ppb', f: () => g('AI-103') < 200, why: 'Reformer catalyst is poisoned by parts per billion.' }, { k: 'reach', t: 'Gas sampled', f: () => done('fds-sample'), why: 'Confirm before swinging.' }],
    },
    {
      id: 'nh-supply', unit: 'fds', level: 3, limit: 30 * 60, title: 'Emergency: gas grid pressure falls',
      brief: 'Gas grid control warns of trouble at an upstream compressor station.',
      opts: { settle: 400 }, events: [[60, () => fault('fds', 'fds-supply')]],
      hint: 'Less gas through the same air means the secondary reformer overheats. Cut process air FIC-207 and the feed setpoint together.',
      obj: [noFront, { k: 'keep', t: 'Secondary reformer below 1040 °C', f: () => g('TI-208') < 1040, why: 'The refractory and catalyst are not designed for more.' }],
    },
    {
      id: 'nh-steam', unit: 'fds', level: 2, limit: 40 * 60, title: 'Sticky process steam valve',
      brief: 'The process steam valve sets the steam-to-carbon ratio. Too little steam and carbon forms on the catalyst.',
      opts: { settle: 400 }, events: [[60, () => fault('fds', 'fds-stick')]],
      hint: 'Watch XI-106 hunt. Request a stroke check; meanwhile keep the ratio above 2.8.',
      obj: [noFront, { k: 'keep', t: 'Steam/carbon above 2.5', f: () => g('XI-106') > 2.5, why: 'Below 2.5 carbon cracks onto the catalyst and blocks tubes.' }, { k: 'reach', t: 'Valve stroke-checked', f: () => done('fds-stick'), why: 'Find the cause.' }],
    },
    {
      id: 'nh-fan', unit: 'ref', level: 3, limit: 20 * 60, title: 'Emergency: ID fan trip',
      brief: 'The induced-draught fan holds the reformer firebox under a slight vacuum. Its bearings have been running warm.',
      opts: { settle: 400 }, events: [[60, () => fault('ref', 'ref-fan')]],
      hint: 'No draught means flames pushing out of the peepholes. The trip will act; your job is to make it safe and then restart in order: fan, then fuel, then feed.',
      obj: [{ k: 'keep', t: 'Tube wall below 945 °C', f: () => g('TI-202') < 945, why: 'Hot tubes can rupture.' }, { k: 'reach', t: 'ID fan checked', f: () => done('ref-fan'), why: 'Never relight without knowing why it tripped.' }],
    },
    {
      id: 'nh-air', unit: 'ref', level: 2, limit: 30 * 60, title: 'Process air compressor trip',
      brief: 'The process air compressor supplies the nitrogen for ammonia and the oxygen that heats the secondary reformer.',
      opts: { settle: 400 }, events: [[60, () => fault('ref', 'ref-air')]],
      hint: 'No air means methane slips and the H/N ratio runs away. Reduce feed and watch the loop inerts.',
      obj: [noK401, { k: 'keep', t: 'Loop inerts below 18 %', f: () => g('AI-507') < 18, why: 'High inerts stall the converter.' }],
    },
    {
      id: 'nh-solvent', unit: 'shf', level: 3, limit: 20 * 60, title: 'Emergency: lean solvent pump trip',
      brief: 'The CO₂ absorber keeps CO₂ out of the methanator. The standby lean solvent pump is on manual start.',
      opts: { settle: 400 }, events: [[60, () => fault('shf', 'shf-pump')]],
      hint: 'Without solvent, CO₂ slips; the methanator heats up 7 °C for every 0.1 % of CO₂. Start P-307B before TI-311 reaches 400 °C.',
      obj: [{ k: 'keep', t: 'Methanator below 400 °C', f: () => g('TI-311') < 400, why: 'Above 400 °C the methanator trips; above 450 °C the catalyst and vessel are damaged.' }, { k: 'reach', t: 'Pump B running', f: () => running('P-307B'), why: 'Restore solvent flow.' }],
    },
    {
      id: 'nh-foam', unit: 'shf', level: 2, limit: 40 * 60, title: 'CO₂ absorber foaming',
      brief: 'Antifoam stocks are low and the solvent has picked up some oil.',
      opts: { settle: 400 }, events: [[60, () => fault('shf', 'shf-foam')]],
      hint: 'Raise the solvent rate FIC-306, raise the regenerator temperature, and get the field to check the absorber.',
      obj: [{ k: 'keep', t: 'CO₂ slip below 2000 ppm', f: () => g('AI-308') < 2000, why: 'CO₂ that slips becomes methane: inerts in the loop.' }, { k: 'reach', t: 'Absorber checked', f: () => done('shf-foam'), why: 'Find and dose.' }],
    },
    {
      id: 'nh-lube', unit: 'sgc', level: 3, limit: 15 * 60, title: 'Emergency: main lube oil pump fails',
      brief: 'The synthesis gas compressor has a shaft-driven main oil pump and an electric standby. Stay at 1× speed.',
      opts: { settle: 400 }, setup: S => { S.pmp['P-409B'].auto = false; S.pmp['P-409B'].run = false; }, events: [[60, () => fault('sgc', 'sgc-lube')]],
      hint: 'Auto-start is off. Start P-409B by hand before the oil header reaches 1.2 bar.',
      obj: [noK401, { k: 'reach', t: 'Auxiliary oil pump running', f: () => running('P-409B'), why: 'Bearings run dry in seconds.' }],
    },
    {
      id: 'nh-surge', unit: 'sgc', level: 3, limit: 25 * 60, title: 'Anti-surge left in manual',
      brief: 'After maintenance someone left the anti-surge valve in manual, closed. Production planning wants the feed cut to 24 t/h.',
      opts: { settle: 400 }, setup: () => fault('sgc', 'sgc-asman'),
      hint: 'Less make-up gas moves the compressor towards surge. Put FIC-406 back in AUTO before you cut the feed.',
      obj: [noK401, { k: 'reach', t: 'Feed cut to 24.5 t/h or less', f: () => g('FI-101') <= 24.5, why: 'The gas is needed elsewhere.' }, { k: 'keep', t: 'Surge margin above 4 %', f: () => g('XI-405') > 4, why: 'Surge cycles destroy thrust bearings.' }],
    },
    {
      id: 'nh-quench', unit: 'syn', level: 2, limit: 40 * 60, title: 'Quench valve fails open',
      brief: 'The converter quench valves cool the gas between beds. One of them has a weak actuator spring.',
      opts: { settle: 400 }, events: [[60, () => fault('syn', 'syn-quench')]],
      hint: 'Too much quench cools bed 2 and production falls. Raise the bed 1 inlet temperature with TIC-502 and request the valve check.',
      obj: [{ k: 'keep', t: 'Bed 1 below 545 °C', f: () => g('TI-503') < 545, why: 'The iron catalyst sinters above this.' }, { k: 'keep', t: 'Ammonia production above 45 t/h', f: () => g('FI-511') > 45, why: 'Every tonne is revenue.' }, { k: 'reach', t: 'Quench valve checked', f: () => done('syn-quench'), why: 'Find the cause.' }],
    },
    {
      id: 'nh-chill', unit: 'syn', level: 2, limit: 30 * 60, title: 'Refrigeration compressor trip',
      brief: 'The refrigeration compressor chills the loop gas so ammonia condenses out. Without it, ammonia recycles.',
      opts: { settle: 400 }, events: [[60, () => fault('syn', 'syn-chill')]],
      hint: 'Loop pressure rises as the converter makes less. Request the compressor check, then restart K-512; cut feed if pressure approaches 168 bar.',
      obj: [{ k: 'keep', t: 'Loop pressure below 168 barg', f: () => g('PI-501') < 168, why: 'The relief valve lifts to flare at 168.' }, { k: 'reach', t: 'Refrigeration checked', f: () => done('syn-chill'), why: 'The chiller must come back.' }],
    },
    {
      id: 'nh-purge', unit: 'syn', level: 2, limit: 60 * 60, title: 'Purge valve stuck',
      brief: 'Methane and argon only leave the loop through the purge. The purge valve has been stiff.',
      opts: { settle: 400 }, events: [[60, () => fault('syn', 'syn-purge')]],
      hint: 'Inerts build slowly. Run a loop GC check and use the vent PIC-517 if you must.',
      obj: [{ k: 'keep', t: 'Inerts below 14 %', f: () => g('AI-507') < 14, why: 'Inerts dilute the hydrogen and nitrogen.' }, { k: 'reach', t: 'Loop gas analysed', f: () => done('syn-gc'), why: 'Confirm the analyser.' }],
    },
    {
      id: 'nh-ship', unit: 'sto', level: 1, guided: true, limit: 2 * 3600, title: 'Load an ammonia gas carrier',
      brief: 'A 38,000 t refrigerated gas carrier is at the jetty. Load it to 40 % on this shift without overpressuring the storage tank.',
      opts: { settle: 400 },
      steps: [
        { t: 'Open the Storage and loading screen. Start loading pump P-606A from its faceplate.', d: () => running('P-606A') },
        { t: 'Click FIC-605 and set it to AUTO with a setpoint of 600 t/h.', d: () => PL.S.ctl['FIC-605'].sp >= 590 && PL.S.ctl['FIC-605'].mode === 'AUTO' },
        { t: 'Loading displaces vapour: watch the tank pressure PI-602 and the boil-off compressors.', d: () => g('LC-SHIP') > 25 },
        { t: 'Keep going until the carrier reads 40 %.', d: () => g('LC-SHIP') >= 40 },
      ],
      obj: [{ k: 'reach', t: 'Carrier at 40 % or more', f: () => g('LC-SHIP') >= 40, why: 'The ship has a tide to catch.' }, { k: 'keep', t: 'Tank pressure below 150 mbarg', f: () => g('PI-602') < 150, why: 'Refrigerated tanks are built for very low pressure.' }],
    },
    {
      id: 'nh-bfw', unit: 'utl', level: 3, limit: 20 * 60, title: 'Emergency: feedwater pump trip',
      brief: 'The steam drum feeds the waste-heat boiler behind the reformer. The standby feedwater pump is on manual for a test.',
      opts: { settle: 400 }, setup: S => { S.pmp['P-707B'].auto = false; }, events: [[60, () => fault('utl', 'utl-bfw')]],
      hint: 'Start P-707B by hand before the drum reaches low-low.',
      obj: [noFront, { k: 'keep', t: 'Drum level above 15 %', f: () => g('LI-702') > 15, why: 'A dry waste-heat boiler fails in minutes at 1,000 °C.' }, { k: 'reach', t: 'Pump B running', f: () => running('P-707B'), why: 'Restore feedwater.' }],
    },
    {
      id: 'nh-lt', unit: 'utl', level: 2, limit: 40 * 60, title: 'Drum level transmitter reads high',
      brief: 'The drum level transmitter has an impulse line that blocks in cold weather.',
      opts: { settle: 400 }, events: [[60, () => fault('utl', 'utl-lt')]],
      hint: 'If LI-702 reads high, the controller lowers the feedwater and the real level falls. Compare with the gauge glass.',
      obj: [noFront, { k: 'reach', t: 'Gauge glass checked', f: () => done('utl-glass'), why: 'Two independent readings.' }],
    },
    {
      id: 'nh-night', unit: 'ov', level: 3, limit: 90 * 60, title: 'Night shift at Northgate',
      brief: 'A full night on the ammonia plant. Things will go wrong one after another.',
      opts: { settle: 400 }, events: [[120, () => fault('ref', 'ref-poison')], [1500, () => fault('syn', 'syn-chill')], [3000, () => fault('utl', 'utl-aux')]],
      hint: 'Sulphur in the reformer, a refrigeration trip, an auxiliary boiler flame-out.',
      obj: [noFront, noK401, { k: 'keep', t: 'Loop pressure below 168 barg', f: () => g('PI-501') < 168, why: 'Relief valves to flare.' }],
    },
  ];
  return { SCN, LIB: (window.CONTENT && window.CONTENT.LIB || []).map(l => Object.assign({}, l, { at: [] })) };
})();
// The trips and procedures of this site, for the reference section of the library (engine/content2.js puts them in place of the generic ones).
window.MAP_REF = {
  name: "Northgate", pump: "boiler feedwater pump P-707B", share: "several different causes all end in one front-end trip",
  ce: [
    ["FDS", "Steam-to-carbon ratio XI-106 (with gas flowing)", "< 2.5", "Front-end trip: gas, fuel and process air shut, steam to 60 %"],
    ["REF", "Primary reformer outlet TI-201", "> 870 °C", "Front-end trip"],
    ["REF", "Radiant box pressure PI-205 (ID fan K-206 lost)", "> +3 mm", "Front-end trip"],
    ["REF", "Secondary reformer outlet TI-208", "> 1,080 °C", "Front-end trip"],
    ["REF", "Flue gas oxygen AI-206", "< 1 %", "TIC-201 to MAN and fuel ramped down until the oxygen recovers"],
    ["UTL", "Steam drum level LI-702", "Low-low 15 %", "Front-end trip"],
    ["SHF", "Methanator outlet TI-311", "> 400 °C", "Close XV-313, vent the front end through PIC-314"],
    ["SGC", "K-401 lube oil header PI-409", "< 1.6 bar", "Auto-start P-409B"],
    ["SGC", "K-401 lube oil header PI-409", "< 1.2 bar", "Trip K-401"],
    ["SGC", "K-401 speed SI-401", "> 11,600 rpm", "Trip K-401 (overspeed)"],
    ["SGC", "K-401 surge margin XI-405", "Below 0 for 12 s", "Trip K-401"],
    ["SGC", "K-401 stopped", "Any cause", "Recycle valve FV-406 opens fully for the next start"],
    ["STO", "Storage tank level LI-601", "Low-low 4 %", "Trip loading pumps P-606A/B"],
    ["STO", "Ship cargo level LC-SHIP", "High-high 98.5 %", "Close jetty valve XV-606"],
    ["STO", "Boil-off compressor K-604A", "Trip", "Auto-start K-604B"],
    ["UTL", "Auxiliary boiler B-704 flame failure", "Flame lost", "Close fuel valve FV-704; one-minute purge before relight"],
    ["UTL", "Feedwater pump P-707A", "Trip", "Auto-start P-707B"],
  ],
  sop: [
    { n: "Procedure: restart the front end after a trip", s: "furn", u: "ref", sum: "Bringing the reformers back in the order that protects the tubes and the catalyst.", how: "Draught before fire, steam before gas, gas before air. The steam never stops: after a trip it sweeps the tubes and keeps carbon off the catalyst.", watch: "Tube wall TI-202, draught PI-205, steam flow FI-105.", wrong: "Firing empty tubes, or letting gas in without steam.", steps: ["Read the first alarm and fix that cause. Leave the steam on: XIC-106 waits in MAN at 60 %.", "Reset and start the ID fan K-206. It has to sweep the box for one minute.", "Check the steam drum LI-702 is above 25 % and steam FI-105 above 25 t/h.", "On H-201 press “Reset front-end trip”. TIC-201 to about 40 %.", "Bring the gas in on FIC-101 in steps, and raise the fuel with it.", "When the gas is steady, bring in the process air with FIC-207, slowly.", "Put the controllers back in AUTO and set the targets again: a controller in MAN lets its setpoint follow the measurement."] },
    { n: "Procedure: start the synthesis gas compressor", s: "comp", u: "sgc", sum: "Rolling K-401 on full recycle and loading it without a surge.", how: "A steam turbine drives the machine. It starts unloaded, with the recycle wide open, and only takes gas once it is up to speed.", watch: "Lube oil PI-409, speed SI-401, surge margin XI-405.", wrong: "Closing the recycle too fast: the margin goes and the machine surges.", steps: ["Lube oil header PI-409 above 1.8 bar: start P-409B if it is not.", "HP steam PI-701 above 100 barg.", "On K-401 press “Restart compressor”. The interlock keeps FIC-406 at 100 %: full recycle.", "Wait for the speed to come up on SI-401.", "At 8,000 rpm FIC-406 goes back to its own mode and closes the recycle. Watch that XI-405 stays well above zero.", "Check that FIC-406 is in AUTO with its target at 10 %."] },
    { n: "Procedure: swing the zinc oxide beds", s: "reactor", u: "fds", sum: "Putting the fresh sulphur guard bed in the lead position.", how: "Two beds stand in series. The lead bed takes the sulphur, the second one polishes. When the lead bed is spent they swap.", watch: "H₂S after the beds, AI-103.", wrong: "Waiting: a few parts per million of sulphur poison the reformer catalyst for months.", steps: ["Ask for a gas sample after the beds, so that you act on two readings.", "On D-103 press “Swing to the fresh zinc oxide bed”.", "Watch AI-103 fall back within a few minutes.", "Watch the reformer: a rising methane slip AI-203 means some sulphur got through."] },
    { n: "Procedure: load an ammonia carrier", s: "arms", u: "sto", sum: "Cooling the line, loading at full rate and topping off.", how: "The tank stands at −33 °C and almost no pressure. Loading fast makes vapour, and the boil-off compressors have to keep up with it.", watch: "Tank pressure PI-602, ship level LC-SHIP.", wrong: "A full ship: the high-high level closes the jetty valve against a running pump.", steps: ["Check that the jetty valve XV-606 is open and a boil-off compressor is running.", "Start one loading pump at a low rate and let the line cool.", "Go to full rate in steps and watch the tank pressure PI-602.", "Slow down from about 95 % on LC-SHIP.", "Stop before the high-high level at 98.5 %. Pumps first, then XV-606."] },
  ],
};
window.MAP_LIB_AT = LIB => {
  const AT = { 'Pressure safety valve': ['syn', 'sto'], 'Check valve': ['utl'], 'Knock-out drum': ['sgc'], 'Centrifugal compressor': ['sgc'], 'Anti-surge': ['sgc'], 'Lube oil': ['sgc'], 'Centrifugal pump': ['shf', 'utl'], 'Shell-and-tube heat exchanger': ['shf'], 'Fired heater': ['ref'], 'Burner management': ['ref'], 'Three-element': ['utl'], 'Shrink and swell': ['utl'], 'Steam turbine': ['sgc'], 'Amine absorber': ['shf'] };
  for (const l of LIB) { const k = Object.keys(AT).find(n => l.n && l.n.toLowerCase().includes(n.toLowerCase())); l.at = k ? AT[k].map(u => [u, 'u', '']) : []; }
};
