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
      brief: 'A tube trailer is at the filling bay for a bus depot. Fill it to at least 80 % without the gas getting hotter than 85 °C: hydrogen heats up as it is compressed into the tubes.',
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
window.MAP_LIB_AT = LIB => {
  const AT = { 'Pressure safety valve': ['cmp', 'sto'], 'Check valve': ['cmp'], 'Knock-out drum': ['gtu'], 'Reciprocating compressor': ['cmp'], 'Centrifugal pump': ['pem', 'awe'], 'Shell-and-tube heat exchanger': ['awe'], 'Cooling tower': ['utl'], 'Reverse osmosis': ['utl'], 'Transformer': ['pwr'] };
  for (const l of LIB) { const k = Object.keys(AT).find(n => l.n && l.n.toLowerCase().includes(n.toLowerCase())); l.at = k ? AT[k].map(u => [u, 'u', '']) : []; }
};
