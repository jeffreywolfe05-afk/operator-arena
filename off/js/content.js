/* Operator Arena · Skerry Deep Alpha content: scored assignments and library links.
   The generic equipment library is shared with the other maps (loaded from ../lng/js/content.js first). */
window.CONTENT = (() => {
  const g = id => PL.get(id);
  const running = id => PL.S.pmp[id] && PL.S.pmp[id].run;
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const alm = k => !!PL.S.alarms[k];
  const done = k => !!PL.S.done[k];
  const W = () => PL.S.u.wct;
  const noBlow = { k: 'keep', t: 'No uncontrolled flow', f: () => !alm('WCT.BLOWOUT') && !alm('WCT.FLOOR'), why: 'A blowout offshore can cost lives, the platform and the coastline.' };
  const noShoe = { k: 'keep', t: 'Casing shoe never broken down', f: () => !alm('WCT.SHOE'), why: 'Exceed MAASP and the formation at the shoe fractures: losses, and gas can find its way outside the casing.' };
  const noProd = { k: 'keep', t: 'No production shutdown', f: () => !alm('PROD.TRIP'), why: 'A platform shutdown stops 37,000 barrels a day.' };
  // a well that has already kicked and been shut in, ready to kill
  const shutInKick = S => {
    const d = S.u.drl, w = S.u.wct; d.sand = true; d.sandTop = d.depth - 1; w.pore = 1.62; w.kick = 3.2; w.gp = 0.04;
    ['XV-301'].forEach(i => { S.vlv[i].pos = S.vlv[i].cmd = 0; }); S.vlv['XV-304'].pos = S.vlv['XV-304'].cmd = 100;
    const f = S.ctl['FIC-201']; f.mode = 'MAN'; f.op = 0; S.vlv['SV-201'].pos = S.vlv['SV-201'].cmd = 0; S.u.mud.q = 0;
    ['WIC-102', 'SIC-101'].forEach(i => { S.ctl[i].mode = 'MAN'; S.ctl[i].op = 0; }); S.vlv['BV-102'].pos = S.vlv['BV-102'].cmd = 0; S.vlv['SV-101'].pos = S.vlv['SV-101'].cmd = 0; PL.set('SI-101', 0); PL.set('WI-102', 0); PL.set('FI-201', 0); PL.set('RI-105', 0);
    S.ctl['PIC-202'].mode = 'MAN'; S.ctl['PIC-202'].op = 0; w.pc = 0; S.u.mud.pit0 = S.u.mud.pit - 3.2;
  };
  const stay = (k, n) => { const m = Board.run.seen ||= {}; m[k] ??= PL.S.t; return PL.S.t - m[k] >= n; }; // a step that is there to be looked at stays for n seconds
  const SCN = [
    {
      id: 'of-tour', unit: 'drl', level: 1, guided: true, limit: 30 * 60, title: 'Your first shift: drill ahead',
      brief: 'Skerry Deep Alpha is drilling a new well at 3,850 m while six other wells produce. Learn how weight on bit and top drive speed set the drilling rate, and push the rate up without winding the string into stick-slip.',
      opts: { settle: 400 },
      steps: [
        { t: 'Open the Drilling screen. RI-105 is the rate of penetration, WI-102 the weight on bit, SI-101 the top drive speed.', d: () => PL.S.t > 5 },
        { t: 'Click WIC-102 (the autodriller) and raise the weight on bit setpoint in two steps: first 20 t, then 22 t.', d: () => PL.S.ctl['WIC-102'].sp >= 21.5 },
        { t: 'Click SIC-101 and raise the top drive speed in two steps: first 150 rpm, then 160 rpm. Higher speed with more weight keeps stick-slip XI-108 down.', d: () => PL.S.ctl['SIC-101'].sp >= 158 },
        { t: 'Look at the map of weight against speed. The green dot is where you are, the ring is what you asked for. Keep the dot out of the red corner, where the string sticks and slips.', key: '.dmap', d: () => g('WI-102') > 21 && g('SI-101') > 156 && stay('map', 25) },
        { t: 'Now open the Mud screen: XI-211 pit gain is the number every driller watches. It should stay near zero.', d: () => g('RI-105') > 22 && stay('mud', 25) },
      ],
      obj: [
        { k: 'reach', t: 'Drilling faster than 24 m/h', f: () => g('RI-105') > 24, why: 'Rig time costs about $15,000 an hour.' },
        { k: 'keep', t: 'Stick-slip below 60 %', f: () => g('XI-108') < 60, why: 'Stick-slip breaks bits and drill-string tools.' },
        { k: 'keep', t: 'Weight on bit below 32 t', f: () => g('WI-102') < 32, why: 'Too much weight buckles the string and wrecks the bit.' },
      ],
    },
    {
      id: 'of-kick', unit: 'wct', level: 3, limit: 25 * 60, title: 'Emergency: the well kicks',
      brief: 'You are drilling ahead. The geologists expect a sand somewhere below 3,850 m and nobody knows its pressure. Watch the pits.',
      opts: { settle: 400 }, events: [[90, () => fault('drl', 'drl-sand')]],
      hint: 'Kick signs: drilling break (ROP jumps), flow out higher than flow in, pit gain. Pick up off bottom and stop rotation (drill floor), stop the pumps, then press "BOP controls" on the Well control screen and choose the hard shut-in. Every minute you wait the kick grows.',
      obj: [
        { k: 'keep', t: 'Pit gain kept under 5 m³', f: () => g('XI-211') < 5, why: 'Small kicks are easy to kill; large ones can break the shoe when the gas comes up.' },
        { k: 'reach', t: 'Well shut in', f: () => W().shut, why: 'The BOP is the barrier when the mud is not.' },
        noBlow, noShoe,
      ],
    },
    {
      id: 'of-kill', unit: 'wct', level: 3, guided: true, limit: 90 * 60, title: "Kill the well: the driller's method",
      brief: 'The night crew shut the well in on a 3.2 m³ gas kick. The gas is at the bottom of the hole. First circulation: pump it out through the choke with the mud you have, holding bottom-hole pressure just above the formation. Then weight the mud up for the second circulation, which kills the well. Use 5× or 15× speed while the gas travels.',
      opts: { settle: 120 }, setup: shutInKick,
      steps: [
        { t: 'Open Well control. Read SIDPP on PI-202 and SICP on PI-307 once they stop rising. The formation pressure is SIDPP plus the mud column.', d: () => PL.S.t > 60 },
        { t: 'Bring a mud pump up to 900 L/min (FIC-201) while you open the choke CV-305 to hold casing pressure steady.', d: () => g('FI-201') > 850 },
        { t: 'Put PIC-202 in AUTO with a setpoint of SIDPP + 17 bar (the slow pump rate pressure): this is the initial circulating pressure.', d: () => PL.S.ctl['PIC-202'].mode === 'AUTO' },
        { t: 'On the Mud screen set DIC-204 to 1.66 sg in AUTO: barite goes in and kill mud starts down the string.', d: () => PL.S.ctl['DIC-204'].sp >= 1.64 && PL.S.ctl['DIC-204'].mode === 'AUTO' },
        { t: 'As kill mud reaches the bit (XI-314), lower the PIC-202 setpoint step by step toward about 18 bar. Watch casing pressure peak as the gas arrives at the choke.', d: () => W().kick < 0.3 && PL.S.t > 600 },
      ],
      obj: [
        { k: 'reach', t: 'Gas circulated out of the well', f: () => W().kick < 0.3 && PL.S.t > 600, why: 'Only then is the well safe to work on.' },
        { k: 'keep', t: 'No new influx while circulating', f: () => PL.S.t < 600 || W().qinf < 150, why: 'Bottom-hole pressure below the formation lets more gas in: the kill gets harder.' },
        noShoe, noBlow,
        { k: 'reach', t: 'Kill weight mud mixed (1.64 sg or more)', f: () => g('DI-204') >= 1.64, why: 'The well is only dead when the mud alone holds the formation back.' },
      ],
    },
    {
      id: 'of-loss', unit: 'mud', level: 2, limit: 40 * 60, title: 'Losing mud to the formation',
      brief: 'The bit is about to drill into a naturally fractured limestone. Mud costs $600 a cubic metre, and a falling mud column can let the well kick.',
      opts: { settle: 400 }, events: [[60, () => fault('mud', 'mud-loss')]],
      hint: 'Losses show as flow out below flow in and the pits falling. Slow the pumps to lower the ECD and pump a lost-circulation pill.',
      obj: [{ k: 'keep', t: 'Active pits above 80 m³', f: () => g('LI-206') > 80, why: 'Empty pits means no mud to keep the hole full.' }, { k: 'reach', t: 'Loss pill pumped', f: () => done('mud-lcm'), why: 'Bridge the fractures.' }, noBlow],
    },
    {
      id: 'of-stick', unit: 'drl', level: 2, limit: 30 * 60, title: 'Stick-slip in hard stringers',
      brief: 'The bit is entering interbedded hard limestone stringers. The downhole tools are expensive and fragile.',
      opts: { settle: 400 }, events: [[60, () => fault('drl', 'drl-stick')]],
      hint: 'Stick-slip shows as surging torque. Raise rpm and reduce weight on bit until XI-108 calms down.',
      obj: [{ k: 'keep', t: 'Stick-slip below 85 %', f: () => g('XI-108') < 85, why: 'Severe stick-slip twists off drill pipe.' }, { k: 'reach', t: 'Stick-slip brought under 40 %', f: () => PL.S.t > 120 && g('XI-108') < 40, why: 'Smooth drilling is fast drilling.' }, { k: 'keep', t: 'Still drilling (ROP above 5 m/h)', f: () => PL.S.t < 400 || g('RI-105') > 5, why: 'Stopping is easy; drilling smoothly is the skill.' }],
    },
    {
      id: 'of-gen', unit: 'utl', look: 'GTG-701B', level: 3, limit: 25 * 60, title: 'Emergency: generator trip while drilling',
      brief: 'One of the two running generators has a fuel filter alarm. The standby is not set to auto-start. If the platform loses power, the drilling package is shed first.',
      opts: { settle: 400 }, events: [[60, () => fault('utl', 'utl-gtg')]],
      hint: 'Start GTG-701C. Once it synchronises the drilling package comes back: restart circulation. A well without circulation is a well you cannot see.',
      obj: [{ k: 'reach', t: 'Standby generator running', f: () => running('GTG-701C'), why: 'Spinning reserve keeps the grid alive.' }, { k: 'reach', t: 'Circulation back above 2,500 L/min', f: () => PL.S.t > 200 && g('FI-201') > 2500, why: 'Hole cleaning and well monitoring depend on it.' }, noBlow],
    },
    {
      id: 'of-comp', unit: 'gas', level: 2, limit: 30 * 60, title: 'Export compressor trip',
      brief: 'The export gas compressor has shown rising vibration all week.',
      opts: { settle: 400 }, events: [[60, () => fault('gas', 'gas-trip')]],
      hint: 'Separator gas goes to flare. Cut the wells back on HV-400 to limit flaring, check the machine, restart it.',
      obj: [{ k: 'keep', t: 'Flare below 0.6 MSm³/d', f: () => g('FI-FLR') < 0.6, why: 'Flaring is wasted gas, CO₂ tax and a permit limit.' }, noProd, { k: 'reach', t: 'Compressor inspected', f: () => done('gas-walk'), why: 'Know why before restarting.' }],
    },
    {
      id: 'of-slug', unit: 'sep', level: 2, limit: 40 * 60, title: 'Slugging wells',
      brief: 'Two of the older wells have started to load up with water and surge.',
      opts: { settle: 400 }, events: [[60, () => fault('sep', 'sep-slug')]],
      hint: 'Slugs swing the separator level. Choke the wells back a little and let LIC-402 work.',
      obj: [{ k: 'keep', t: 'Oil level between 10 and 88 %', f: () => g('LI-402') > 10 && g('LI-402') < 88, why: 'High level carries oil into the gas; low level blows gas into the oil system.' }, noProd],
    },
    {
      id: 'of-lt', unit: 'sep', level: 2, limit: 40 * 60, title: 'The level that lied',
      brief: 'The separator oil level transmitter has an old impulse line.',
      opts: { settle: 400 }, events: [[60, () => fault('sep', 'sep-lt')]],
      hint: 'If the transmitter reads low, the controller closes the oil valve and the real level rises. Check the glasses.',
      obj: [noProd, { k: 'reach', t: 'Level glasses checked', f: () => done('sep-glass'), why: 'Two independent readings.' }],
    },
    {
      id: 'of-oiw', unit: 'exp', level: 1, limit: 45 * 60, title: 'Oil in the overboard water',
      brief: 'The produced water goes into the sea. The legal limit is 30 mg of oil per litre.',
      opts: { settle: 400 }, events: [[60, () => fault('exp', 'exp-hc')]],
      hint: 'A blocked reject orifice lets oil through. Back-flush the hydrocyclones and take a lab sample.',
      obj: [{ k: 'keep', t: 'Oil in water below 30 mg/L', f: () => g('AI-604') < 30, why: 'An exceedance has to be reported to the regulator.' }, { k: 'reach', t: 'Hydrocyclones flushed', f: () => done('exp-flush'), why: 'Remove the cause.' }],
    },
    {
      id: 'of-pump', unit: 'exp', level: 2, limit: 20 * 60, title: 'Export pump trip',
      brief: 'Oil export pump A has been running hot. The standby is on manual for maintenance checks.',
      opts: { settle: 400 }, events: [[60, () => fault('exp', 'exp-pump')]],
      hint: 'Start P-601B before the surge drum fills and backs up into the separator.',
      obj: [{ k: 'keep', t: 'Surge drum below 90 %', f: () => g('LI-601') < 90, why: 'A full drum backs the oil up into the separator.' }, noProd, { k: 'reach', t: 'Pump B running', f: () => running('P-601B'), why: 'Export keeps the platform producing.' }],
    },
    {
      id: 'of-storm', unit: 'utl', level: 2, limit: 60 * 60, title: 'Storm coming',
      brief: 'The radio room has a storm warning out. The heave compensator can handle about 4.5 m waves while drilling.',
      opts: { settle: 400, wave: 3.2 }, events: [[30, () => fault('utl', 'utl-storm')]],
      hint: 'Watch XI-706. Before the waves pass 4.5 m, stop drilling: pick up off bottom and stop rotation, keep circulating.',
      obj: [{ k: 'reach', t: 'Off bottom once waves pass 4.5 m', f: () => g('XI-706') > 4.5 && g('WI-102') < 2, why: 'Heave on bottom destroys bits and can damage the BOP.' }, { k: 'reach', t: 'Weather forecast checked', f: () => done('utl-wx'), why: 'Plan the shift around the weather.' }, noBlow],
    },
    {
      id: 'of-night', unit: 'ov', level: 3, limit: 90 * 60, title: 'Night shift on Skerry Deep',
      brief: 'A full night on drilling and production. Things will go wrong one after another. Keep the well under control first.',
      opts: { settle: 400 }, events: [[300, () => fault('gas', 'gas-trip')], [1500, () => fault('drl', 'drl-sand')], [3200, () => fault('utl', 'utl-sw')]],
      hint: 'A compressor trip, a gas sand and a seawater pump.',
      obj: [noBlow, noShoe, { k: 'keep', t: 'Pit gain kept under 5 m³', f: () => g('XI-211') < 5, why: 'Catch kicks early.' }, { k: 'keep', t: 'Flare below 0.8 MSm³/d', f: () => g('FI-FLR') < 0.8, why: 'Permit limit.' }],
    },
  ];
  return { SCN, LIB: (window.CONTENT && window.CONTENT.LIB || []).map(l => Object.assign({}, l, { at: [] })) };
})();
// The trips and procedures of this site, for the reference section of the library (engine/content2.js puts them in place of the generic ones).
window.MAP_REF = {
  name: "Skerry Deep", pump: "export pump P-601B", share: "different causes end in the same trip of the compressor K-501",
  ce: [
    ["SEP", "Separator pressure PI-401", "> 62 barg", "Production shutdown: wells closed on HV-400"],
    ["SEP", "Separator liquid level", "> 92 %", "Production shutdown: wells closed on HV-400"],
    ["GAS", "K-501 surge margin XI-503", "Below 0 for 15 s", "Trip K-501"],
    ["GAS", "K-501 discharge temperature TI-509", "> 175 °C", "Trip K-501"],
    ["GAS", "Export gas pressure PI-504", "> 162 barg", "Trip K-501"],
    ["GAS", "Suction scrubber level LI-508", "> 85 %", "Trip K-501"],
    ["GAS", "K-501 stopped", "Any cause", "Recycle FV-502 opens fully, PIC-401 parked at minimum speed"],
    ["EXP", "Oil surge drum level LI-601", "< 10 %", "Trip export pumps P-601A/B"],
    ["EXP", "Export oil pressure PI-603", "> 135 barg", "Trip the running export pump"],
    ["UTL", "Power demand JI-701 above the running generators", "Any time", "Shed the drilling package (top drive and mud pumps)"],
    ["All", "Duty pump trips (standby in AUTO)", "Trip", "Standby pump auto-starts"],
    ["WCT", "Well control", "No automatic trip", "Shutting in the well is the driller’s decision: BOP controls"],
  ],
  sop: [
    { n: "Procedure: shut in a kick", s: "ctl", u: "wct", sum: "From the first sign to a closed well in under two minutes.", how: "Formation fluid is flowing into the well. Every minute it flows the kick gets bigger and the casing pressure higher.", watch: "Flow out against flow in, pit gain XI-211, drilling rate.", wrong: "Waiting for proof. A false alarm costs ten minutes, a late one costs the well.", steps: ["Pick up off bottom and stop the rotation (drill floor DF).", "Stop the mud pumps: FIC-201 to 0 %. If the well still flows, the flow check is positive.", "Press “BOP controls” and choose the hard shut-in.", "Wait for PI-202 and PI-307 to settle and write them down.", "PI-202 tells you how much heavier the mud must be."] },
    { n: "Procedure: circulate a kick out", s: "ctl", u: "wct", sum: "The driller’s method, first circulation.", how: "The gas is pumped out through the choke while the pressure at the bottom of the hole stays just above the formation. The drill pipe pressure is the gauge for that.", watch: "Drill pipe pressure PI-202 constant, casing pressure PI-307 rising as the gas expands.", wrong: "Opening the choke because the casing pressure climbs: more gas flows in.", steps: ["Bring the pump up slowly with FIC-201 and open the choke PIC-202 with it.", "At the slow kill rate put PIC-202 in AUTO at the shut-in pressure plus the pump friction.", "Leave the mud weight alone and hold the drill pipe pressure while the casing pressure climbs. That is normal.", "When XI-312 is zero the first circulation is done. Now set the kill mud weight on DIC-204 and pump it round: the second circulation.", "Only open the BOP when XI-312 is zero and the well is dead."] },
    { n: "Procedure: restart the export compressor", s: "comp", u: "gas", sum: "Getting K-501 back without tripping it on high discharge pressure.", how: "While the machine is down the separator pressure climbs above its setpoint. A controller in AUTO would then drive the machine straight to high speed.", watch: "Export pressure PI-504, separator pressure PI-401.", wrong: "Pressing Start with PIC-401 in AUTO.", steps: ["Choke the wells back on HV-400 to limit the flaring.", "PIC-401 to MAN. The interlock holds it at minimum speed.", "Drain the scrubber LI-508 below 50 % and get the release from machinery.", "On K-501 press Restart. The turbine runs up in about a minute.", "PIC-401 to about 35 %, and wait for the pressure to fall.", "AUTO near 47 barg, setpoint back to 45. Then the wells, in steps."] },
    { n: "Procedure: reopen the wells after a production shutdown", s: "sep3", u: "sep", sum: "Bringing the wells back through one choke.", how: "The shutdown closes the wells on high pressure or high level. They come back one step at a time, or the slug closes them again.", watch: "Separator level LI-402 and pressure PI-401.", wrong: "Opening HV-400 fully at once.", steps: ["Find out what closed the wells and fix it.", "Separator level below 70 % and the compressor K-501 running.", "On V-401 press “Reset the production shutdown”.", "Open HV-400 to about 20 %, and wait until the level is steady.", "Open it in steps of 10 % back to the normal rate."] },
  ],
};
window.MAP_LIB_AT = LIB => {
  const AT = { 'Pressure safety valve': ['sep', 'gas'], 'Check valve': ['exp'], 'Centrifugal compressor': ['gas'], 'Anti-surge': ['gas'], 'Three-phase separator': ['sep'], 'Centrifugal pump': ['exp', 'utl'], 'Gas turbine': ['utl', 'gas'], 'Knock-out drum': ['gas'], 'Flare': ['utl'], 'Gate valve': ['wct'], 'Pig launcher': ['exp'], 'Reciprocating': ['mud'] };
  for (const l of LIB) { const k = Object.keys(AT).find(n => l.n && l.n.toLowerCase().includes(n.toLowerCase())); l.at = k ? AT[k].map(u => [u, 'u', '']) : []; }
};
