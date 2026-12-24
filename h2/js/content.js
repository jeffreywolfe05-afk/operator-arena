/* Operator Arena · Saltmarsh Hydrogen Hub content: scored assignments and library links.
   The generic equipment library is shared with the other maps (loaded from ../lng/js/content.js first). */
window.CONTENT = (() => {
  const g = id => PL.get(id);
  const running = id => PL.S.pmp[id] && PL.S.pmp[id].run;
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const alm = k => !!PL.S.alarms[k];
  const done = k => !!PL.S.done[k];
  const noPem = { k: 'keep', t: 'No PEM electrolyser trip', f: () => !alm('PEM.TRIP'), why: 'A stack trip costs a cold restart and stresses the membranes.' };
  const noAwe = { k: 'keep', t: 'No alkaline electrolyser trip', f: () => !alm('AWE.TRIP'), why: 'Alkaline stacks take an hour to come back to temperature.' };
  const hio = { k: 'keep', t: 'Hydrogen in oxygen below 1.6 %', f: () => g('AI-206') < 1.6 && g('AI-307') < 1.6, why: 'The lower flammable limit of hydrogen in oxygen is 4 %: the trip at 2 % leaves a margin for analyser lag.' };
  const SCN = [
    {
      id: 'h2-tour', unit: 'pwr', level: 1, guided: true, limit: 30 * 60, title: 'Your first shift: follow the sun',
      brief: 'Saltmarsh turns wind and solar power into hydrogen. Learn how power, current and hydrogen production are linked, and keep the grid connection close to zero.',
      opts: { settle: 400 },
      steps: [
        { t: 'Open the Renewables and grid screen. JI-103 is the renewable power available, JI-108 the site load and JI-106 the grid exchange.', d: () => PL.S.t > 5 },
        { t: 'Go to the PEM electrolyser screen. FI-204 is hydrogen made; EI-202 the average cell voltage. Higher current means more hydrogen but more voltage and heat.', d: () => PL.S.t > 60 },
        { t: 'Check XI-214, the specific energy: kWh used per kg of hydrogen. About 50–55 is good for a stack.', d: () => PL.S.t > 120 },
        { t: 'Watch the stack temperature TI-205: TIC-205 opens the cooling water as the load changes.', d: () => PL.S.t > 300 },
      ],
      obj: [noPem, { k: 'keep', t: 'Grid import below 30 MW', f: () => g('JI-106') < 30, why: 'Grid power is grey power: it makes the hydrogen less green and costs money.' }, { k: 'reach', t: 'Shift observed for 5 minutes', f: () => PL.S.t > 300, why: 'Reading the board is the first skill.' }],
    },
    {
      id: 'h2-calm', unit: 'pwr', level: 2, limit: 40 * 60, title: 'The wind dies away',
      brief: 'A weather front is passing. The forecast says the wind farm will lose most of its output in the next half hour.',
      opts: { settle: 400 }, events: [[60, () => fault('pwr', 'pwr-calm')]],
      hint: 'Ramp the electrolysers down with the wind rather than importing from the grid. The battery buys you minutes, not hours.',
      obj: [noPem, noAwe, { k: 'keep', t: 'Grid import below 42 MW', f: () => g('JI-106') < 42, why: 'The connection agreement caps import.' }, { k: 'keep', t: 'Battery above 6 %', f: () => g('XI-105') > 6, why: 'An empty battery cannot ride through the next gust.' }],
    },
    {
      id: 'h2-cloud', unit: 'pwr', level: 2, limit: 30 * 60, title: 'Clouds over the solar farm',
      brief: 'Broken cumulus is drifting in from the sea. Solar output will swing hard for a while.',
      opts: { settle: 400 }, events: [[60, () => fault('pwr', 'pwr-cloud')]],
      hint: 'Let the battery absorb the fast swings; only move the electrolyser setpoints for the slow trend.',
      obj: [noPem, noAwe, { k: 'keep', t: 'Grid frequency between 49.6 and 50.4 Hz', f: () => g('SI-107') > 49.6 && g('SI-107') < 50.4, why: 'Large swings at the connection point upset the local grid.' }],
    },
    {
      id: 'h2-freq', unit: 'pwr', level: 3, limit: 20 * 60, title: 'Emergency: grid frequency event',
      brief: 'Saltmarsh is contracted to help the grid when frequency drops. A large power station is known to be unstable tonight.',
      opts: { settle: 400 }, events: [[60, () => fault('pwr', 'pwr-freq')]],
      hint: 'When frequency falls, shed electrolyser load fast and discharge the battery: that is the service you are paid for.',
      obj: [{ k: 'keep', t: 'Frequency above 49.6 Hz', f: () => g('SI-107') > 49.6, why: 'Below this, under-frequency load shedding starts on the grid.' }, noPem],
    },
    {
      id: 'h2-pinhole', unit: 'pem', level: 3, limit: 25 * 60, title: 'Emergency: hydrogen in the oxygen',
      brief: 'Stack S-207 is the oldest in the hall. Its membrane is thin.',
      opts: { settle: 400 }, events: [[60, () => fault('pem', 'pem-pin')]],
      hint: 'Hydrogen crossing a pinhole raises AI-206. Read the cell voltage monitors to find the stack, then reduce PEM load before the 2 % trip.',
      obj: [hio, noPem, { k: 'reach', t: 'Cell voltages read', f: () => done('pem-cvm'), why: 'The cell voltage monitors pinpoint the damaged stack.' }],
    },
    {
      id: 'h2-p208', unit: 'pem', level: 2, limit: 20 * 60, title: 'Anode water pump trip',
      brief: 'Water circulation cools the PEM stacks and feeds the reaction. The standby pump failed its last auto-start test.',
      opts: { settle: 400 }, events: [[60, () => fault('pem', 'pem-p208')]],
      hint: 'Start P-208B by hand and reduce load until it runs.',
      obj: [noPem, { k: 'keep', t: 'Stack temperature below 75 °C', f: () => g('TI-205') < 75, why: 'Above 80 °C the membrane dries and degrades.' }, { k: 'reach', t: 'Pump B running', f: () => running('P-208B'), why: 'Circulation first.' }],
    },
    {
      id: 'h2-tv205', unit: 'pem', level: 2, limit: 35 * 60, title: 'Sticky cooling valve',
      brief: 'The PEM cooling water valve has been noisy since the last turnaround.',
      opts: { settle: 400 }, events: [[60, () => fault('pem', 'pem-tv205')]],
      hint: 'If TV-205 will not open, reduce load to cut the heat, and use the faceplate to see the valve position against its command.',
      obj: [noPem, { k: 'keep', t: 'Stack temperature below 68 °C', f: () => g('TI-205') < 68, why: 'Hot stacks age fast.' }],
    },
    {
      id: 'h2-level', unit: 'awe', level: 3, limit: 30 * 60, title: 'Separator levels out of balance',
      brief: 'In an alkaline electrolyser the hydrogen and oxygen separators share one lye. If their levels drift apart, gas can cross over. A transmitter has been reading oddly.',
      opts: { settle: 400 }, events: [[60, () => fault('awe', 'awe-lt')]],
      hint: 'Compare the levels with the local gauges in the field before trusting the control system.',
      obj: [noAwe, hio, { k: 'keep', t: 'Level difference within ±20 %', f: () => Math.abs(g('LDI-312')) < 20, why: 'A big difference pushes gas under the separator baffle into the other side.' }, { k: 'reach', t: 'Local gauges checked', f: () => done('awe-lt'), why: 'A second, independent reading.' }],
    },
    {
      id: 'h2-koh', unit: 'awe', level: 1, limit: 45 * 60, title: 'Lye getting weaker',
      brief: 'Lye carry-over has been slowly diluting the KOH. Keep it between 27 and 33 %.',
      opts: { settle: 400 }, events: [[30, () => fault('awe', 'awe-koh')]],
      hint: 'Dose KOH from the make-up tank. Weak lye conducts less: cell voltage rises.',
      obj: [noAwe, { k: 'keep', t: 'KOH above 27 %', f: () => g('XI-315') > 27, why: 'Weak lye means more power per kg of hydrogen.' }, { k: 'reach', t: 'KOH dosed', f: () => done('awe-koh'), why: 'Make-up is the only cure.' }],
    },
    {
      id: 'h2-deoxo', unit: 'gtu', level: 2, limit: 40 * 60, title: 'Deoxo catalyst losing activity',
      brief: 'The deoxo reactor burns the last traces of oxygen out of the hydrogen. Fuel-cell customers need under 5 ppm.',
      opts: { settle: 400 }, events: [[60, () => fault('gtu', 'gtu-cat')]],
      hint: 'Sample before and after the deoxo; raise the inlet temperature TIC-403 to win back activity.',
      obj: [{ k: 'keep', t: 'Oxygen after the deoxo below 10 ppm', f: () => g('AI-405') < 10, why: 'Oxygen poisons fuel cells and corrodes pipelines.' }, { k: 'reach', t: 'Deoxo sampled', f: () => done('gtu-cat'), why: 'Confirm the analyser before acting.' }],
    },
    {
      id: 'h2-dryer', unit: 'gtu', level: 2, limit: 45 * 60, title: 'Dryer regeneration heater fails',
      brief: 'Two dryer beds take turns: one dries the hydrogen while the other is regenerated hot. The regeneration heater has been tripping.',
      opts: { settle: 400 }, events: [[60, () => fault('gtu', 'gtu-heat')]],
      hint: 'If the standby bed is not regenerated, the bed in service will saturate. Request the heater repair early.',
      obj: [{ k: 'keep', t: 'Water in product below 10 ppm', f: () => g('AI-407') < 10, why: 'Wet hydrogen freezes in regulators and corrodes.' }, { k: 'reach', t: 'Heater repaired', f: () => done('gtu-heater'), why: 'Regeneration must resume.' }],
    },
    {
      id: 'h2-valve', unit: 'cmp', level: 2, limit: 30 * 60, title: 'Compressor valve failure',
      brief: 'The reciprocating compressors have been running hard. A broken suction valve shows as heat and rod load.',
      opts: { settle: 400 }, events: [[60, () => fault('cmp', 'cmp-valve')]],
      hint: 'Watch TI-512 and XI-514; unload K-501A and request the valve change.',
      obj: [{ k: 'keep', t: 'Discharge temperature below 148 °C', f: () => g('TI-512') < 148, why: 'Hot hydrogen at high pressure attacks seals and lube oil.' }, { k: 'keep', t: 'Rod load below 96 %', f: () => g('XI-514') < 96, why: 'An overloaded rod breaks.' }, { k: 'reach', t: 'Valves replaced', f: () => done('cmp-valve'), why: 'Running on a broken valve wrecks the machine.' }],
    },
    {
      id: 'h2-k501b', unit: 'cmp', level: 3, limit: 25 * 60, title: 'Emergency: main compressor trip',
      brief: 'Both main compressors are needed at full production. One of them is about to trip.',
      opts: { settle: 400 }, events: [[60, () => fault('cmp', 'cmp-k501b')]],
      hint: 'Suction pressure rises fast: cut electrolyser production to what one machine can take before the relief valves lift.',
      obj: [{ k: 'keep', t: 'Suction header below 30.5 barg', f: () => g('PI-501') < 30.5, why: 'Above this the relief valves vent hydrogen.' }, noPem],
    },
    {
      id: 'h2-trailer', unit: 'sto', level: 1, limit: 60 * 60, title: 'Fill a tube trailer',
      brief: 'A tube trailer is at the filling bay for a bus depot. Fill it to at least 80 % and keep the gas below 80 °C: hydrogen heats up as it is compressed, and the tubes are rated to 85 °C.',
      opts: { settle: 400 },
      hint: 'Open FIC-605 in AUTO with a moderate rate. Filling fast heats the gas; slow down near the end.',
      obj: [{ k: 'reach', t: 'Trailer at least 80 % full', f: () => g('XI-607') >= 80, why: 'The bus depot needs the hydrogen.' }, { k: 'keep', t: 'Trailer gas below 85 °C', f: () => g('TI-606') < 85, why: 'Composite tubes are rated to 85 °C.' }],
    },
    {
      id: 'h2-edi', unit: 'utl', level: 2, limit: 30 * 60, title: 'Water quality excursion',
      brief: 'Electrolysers need ultra-pure water. The EDI polishing unit is old and the diversion valve sticks.',
      opts: { settle: 400 }, events: [[60, () => fault('utl', 'utl-edi')]],
      hint: 'Off-spec water must not reach the demin tank. Reset the EDI and diversion valve from the field.',
      obj: [{ k: 'keep', t: 'Demin tank conductivity below 1 µS/cm', f: () => g('AI-706') < 1, why: 'Ions poison PEM membranes and catalyst.' }, { k: 'reach', t: 'EDI reset', f: () => done('utl-edi'), why: 'The polisher must be back in service.' }],
    },
    {
      id: 'h2-night', unit: 'ov', level: 3, limit: 90 * 60, title: 'Stormy night at Saltmarsh',
      brief: 'A full night on the hub with gusty wind and an ageing plant. Keep it safe and keep the hydrogen flowing.',
      opts: { settle: 400 }, events: [[120, () => fault('pwr', 'pwr-calm')], [1500, () => fault('awe', 'awe-p309')], [3000, () => fault('cmp', 'cmp-k502')]],
      hint: 'The wind will drop, a lye pump will trip and a booster compressor will fail.',
      obj: [noPem, noAwe, hio, { k: 'keep', t: 'Grid import below 42 MW', f: () => g('JI-106') < 42, why: 'The connection cap.' }],
    },
  ];
  return { SCN, LIB: (window.CONTENT && window.CONTENT.LIB || []).map(l => Object.assign({}, l, { at: [] })) };
})();
// The trips and procedures of this site, for the reference section of the library (engine/content2.js puts them in place of the generic ones).
window.MAP_REF = {
  name: "Saltmarsh", pump: "lye circulation pump P-309B", share: "seven or eight different causes all end in the same block trip",
  ce: [
    ["PWR", "Grid import JI-106", "> 50 MW for 8 s", "Open the main breaker: both electrolysers lose supply"],
    ["PWR", "Rectifier transformer winding temperature", "≥ 135 °C", "Trip transformer TR-111"],
    ["PEM", "Hydrogen in oxygen AI-206", "≥ 2 %", "PEM trip: rectifiers blocked, IV-201 shut, JIC-201 to MAN 0 %"],
    ["PEM", "Stack temperature TI-205", "≥ 80 °C", "PEM trip"],
    ["PEM", "Cathode pressure PI-209", "≥ 34 barg", "PEM trip"],
    ["PEM", "Anode water flow FI-208", "< 1,500 m³/h for 20 s", "PEM trip"],
    ["PEM", "Oxygen separator level LI-210", "≤ 15 %", "PEM trip"],
    ["PEM", "Anode water conductivity AI-212", "≥ 3 µS/cm", "PEM trip"],
    ["AWE", "Hydrogen in oxygen AI-307 / oxygen in hydrogen AI-308", "≥ 2 % / ≥ 1 %", "Alkaline trip: IV-301 shut, JIC-301 to MAN 0 %"],
    ["AWE", "Lye temperature TI-305", "≥ 95 °C", "Alkaline trip"],
    ["AWE", "Separator level difference LDI-312", "≥ 25 %", "Alkaline trip"],
    ["AWE", "Lye flow FI-309", "< 500 m³/h for 30 s", "Alkaline trip"],
    ["CMP", "Suction pressure PI-501", "< 17 barg for 5 s", "Trip the running compressors"],
    ["CMP", "Discharge temperature / rod load", "≥ 160 °C / ≥ 100 %", "Trip that compressor"],
    ["STO", "Trailer gas temperature TI-606", "≥ 85 °C", "Close filling valve XV-605"],
    ["STO", "Storage pressure PI-601", "< 25 barg", "Trip fuel cell FC-610"],
    ["UTL", "Demin tank level LI-705", "< 10 %", "Trip demin pumps P-702A/B"],
    ["UTL", "Hydrogen in oxygen AI-719", "≥ 1 %", "Trip oxygen compressor K-720"],
  ],
  sop: [
    { n: "Procedure: bring the hub back after losing the grid", s: "ctl", u: "pwr", sum: "Load down, breaker, then one block at a time.", how: "Both halls trip when the supply is lost. The breaker may only close on a small load, and each block has its own permissives.", watch: "Grid import JI-106, battery XI-105.", wrong: "Ramping both blocks at once: nobody can tell which one goes wrong.", steps: ["JIC-201 and JIC-301 in MAN at 0 %.", "On SUB-1 reclose the main breaker.", "Reset the PEM block first: it is ready soonest.", "Ramp it in three steps and look at JI-106 after each one.", "Wait for the alkaline separator levels to come within 10 % of each other, then reset that block.", "Give both back to the load master: JIC-201 and JIC-301 in CAS."] },
    { n: "Procedure: start the PEM block", s: "ctl", u: "pem", sum: "From standby to a clean hydrogen stream.", how: "At very low current hydrogen still leaks through the membrane while almost no oxygen is made. The gas on the oxygen side turns flammable, so the way up is quick at first.", watch: "Hydrogen in oxygen AI-206, stack temperature TI-205.", wrong: "Staying below 20 % load.", steps: ["Grid breaker closed and transformer healthy.", "An anode water pump running, FI-208 above 1,500 m³/h.", "Oxygen separator LI-210 above 25 %, stacks below 70 °C, conductivity AI-212 below 2 µS/cm.", "JIC-201 at 0 %, then “Reset PEM trip” on S-PEM.", "Straight to 20 % or more, then in steps.", "JIC-201 back in CAS."] },
    { n: "Procedure: start the alkaline block", s: "ctl", u: "awe", sum: "Balanced levels first, then straight to a third of the load.", how: "Hydrogen and oxygen share one lye circuit. If the two separator levels drift apart, gas can cross over.", watch: "Level difference LDI-312, gas purity AI-307 and AI-308.", wrong: "Running for long below 20 % load: the gas gets dirty.", steps: ["A lye pump running, FI-309 above 500 m³/h.", "LDI-312 within 10 %, both separator levels above 20 %, lye below 90 °C.", "JIC-301 at 0 %, then “Reset alkaline trip” on S-AWE.", "Go straight to about a third of the load.", "Raise it in steps and watch AI-307 fall.", "JIC-301 back in CAS."] },
    { n: "Procedure: fill a tube trailer", s: "ctl", u: "sto", sum: "Packing hydrogen into composite tubes without overheating them.", how: "Hydrogen warms up as it is packed in. A precooler and a moderate rate keep the tubes below their limit.", watch: "Trailer gas TI-606, fill XI-607.", wrong: "Speeding up when it gets warm.", steps: ["Connect the trailer and check that XV-605 is open.", "Start the precooler K-609.", "FIC-605 to AUTO at about 1,200 kg/h.", "Ease the rate off when TI-606 passes 70 °C. The valve XV-605 shuts at 85 °C.", "Stop at the ordered fill: FIC-605 to MAN at 0 %, then dispatch."] },
  ],
};
window.MAP_LIB_AT = LIB => {
  const AT = { 'Pressure safety valve': ['cmp', 'sto'], 'Check valve': ['cmp'], 'Knock-out drum': ['gtu'], 'Reciprocating compressor': ['cmp'], 'Centrifugal pump': ['pem', 'awe'], 'Shell-and-tube heat exchanger': ['awe'], 'Cooling tower': ['utl'], 'Reverse osmosis': ['utl'], 'Transformer': ['pwr'] };
  for (const l of LIB) { const k = Object.keys(AT).find(n => l.n && l.n.toLowerCase().includes(n.toLowerCase())); l.at = k ? AT[k].map(u => [u, 'u', '']) : []; }
};
