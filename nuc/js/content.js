/* Cape Harrow Nuclear: scored assignments. The board side (decisions, model runs) is in calls.js. */
window.CONTENT = (() => {
  const g = id => PL.get(id), run = id => PL.S.pmp[id].run, alm = k => !!PL.S.alarms[k], ctl = id => PL.S.ctl[id];
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const radio = (who, text) => PL.log('radio', text, who);
  const T = () => PL.S.t, rx = () => PL.S.u.rx;
  // limits that come back in several assignments
  const noScram = { k: 'keep', t: 'No reactor scram', f: () => !rx().scram, why: 'A scram you could have avoided costs about a day, and it puts a hard temperature swing on the vessel.' };
  const noTrip = { k: 'keep', t: 'No turbine trip', f: () => !PL.S.u.tg.trip, why: 'Above 30 % power a turbine trip scrams the reactor as well.' };
  const SCN = [
    {
      id: 'nu-tour', unit: 'rx', level: 1, guided: true, limit: 30 * 60, title: 'Your first shift: from 90 to 100\u00a0%',
      brief: 'The reactor runs at 90 % and grid control wants full power. You have two levers. The recirculation pumps push more water through the core, and the control rods hold the reaction down or let it rise. Use both once and see how they work together.',
      opts: { settle: 400, power: 90 },
      steps: [
        { t: 'Open the Reactor screen. NI-101 is the reactor power, FI-105 the water flow through the core and ZI-104 how far the control rods are out.', d: () => T() > 5 },
        { t: 'Tap JIC-101 and set 94 %. The recirculation pumps speed up: core flow FI-105 rises, steam bubbles XI-113 fall, and the power follows.', d: () => ctl('JIC-101').sp >= 93.5 && g('NI-101') > 93 },
        { t: 'Now the rods. Tap ZIC-104 and pull them 2 % further out. The power wants to rise, so JIC-101 takes some flow away.', d: () => rx().z0 != null ? g('ZI-104') > rx().z0 + 1.5 : g('ZI-104') > 80 },
        { t: 'Set JIC-101 to 97 %. Wait until NI-101 stands still, then go to 100 %.', d: () => ctl('JIC-101').sp >= 99.5 && g('NI-101') > 99 },
        { t: 'Open the Turbine screen. JI-301 has followed to about 1,100 MW, because the turbine valves hold the reactor pressure and take all the steam there is.', d: () => g('JI-301') > 1070 },
      ],
      hint: 'JIC-101 sets the power through the recirculation pumps. ZIC-104 moves the rods. Small steps, and wait for NI-101 to settle after each one.',
      obj: [
        { k: 'reach', t: 'Reactor at 100 %', f: () => g('NI-101') > 99, why: 'Full power is what the grid asked for. Every percent is 11 MW.' },
        { k: 'reach', t: 'Rods 2 % further out, so the pumps keep some room', f: () => rx().z0 != null && g('ZI-104') > rx().z0 + 1.5, why: 'The pumps do the fine work. With the rods further out the same power needs less flow, and the pumps can still move both ways.' },
        { k: 'keep', t: 'Reactor power never above 102.5 %', f: () => g('NI-101') < 102.5, why: 'The licence says 100 %. A little overshoot is noise, more is a report.' },
        { k: 'keep', t: 'Boiling margin above 1.30', f: () => g('XI-112') > 1.3, why: 'At 1.00 the hottest fuel rod starts to dry out. The margin is what keeps the fuel wet.' },
        { k: 'keep', t: 'Reactor level within ±30 cm', f: () => Math.abs(g('LI-202')) < 30, why: 'More power is more steam, and the feedwater has to keep up.' },
      ],
    },
    {
      id: 'nu-start', unit: 'rx', level: 1, guided: true, limit: 60 * 60, title: 'Take the reactor critical',
      brief: 'The plant is hot, but all rods are in and the chain reaction is asleep. Pull the rods in small steps until the reaction keeps itself going. That point is called critical. The power is still thousands of times too small to feel, so you steer by the start-up rate XI-103: how fast the power multiplies.',
      opts: { settle: 200, hot: true, xenon: 60 },
      steps: [
        { t: 'Open the Reactor screen. NI-102 shows the power on a log scale: one step up is ten times more power. XI-103 shows how fast it climbs, in decades per minute.', d: () => T() > 5 },
        { t: 'Tap ZIC-104 and pull the rods in steps of a few percent. After each step XI-103 jumps up and then sinks back to zero: not critical yet.', d: () => g('NI-102') > -5 },
        { t: 'Make the steps smaller, and only half a percent at the end. When XI-103 stays above zero while the rods stand still, the reactor is critical.', d: () => g('NI-102') > -3.5 && g('XI-103') > 0.05 },
        { t: 'Let the power climb at 0.2 to 0.8 decades per minute. Push the rods in by half a percent when it goes faster.', d: () => g('NI-102') > -1 },
        { t: 'At about 1 % the fuel begins to warm the water and the rate sinks by itself. Trim the rods until XI-103 is close to zero.', d: () => g('NI-101') > 1 },
      ],
      hint: 'Rods only: ZIC-104. Big steps while XI-103 falls back to zero, steps of half a percent when it hardly falls back.',
      obj: [
        { k: 'keep', t: 'Start-up rate below 1 decade per minute', f: () => g('XI-103') < 1, why: 'At 1 the power is ten times higher every minute. At 1.5 a rod block stops you, at 2 the reactor scrams.' },
        { k: 'reach', t: 'Reactor critical and at 1 % power', f: () => g('NI-101') >= 1, why: 'From here the fuel heats the water and the heat-up can begin.' },
        noScram,
      ],
    },
    {
      id: 'nu-heat', unit: 'vsl', level: 2, limit: 75 * 60, title: 'Heat up to 70 bar, slowly',
      brief: 'The reactor is critical and the night shift has warmed the vessel to about 45 bar. Bring it to 70 bar. The vessel wall is 16 cm of steel, and it may warm up by no more than 55 °C per hour. Small rod steps, then patience.',
      opts: { settle: 200, heat: 45 },
      hint: 'XI-210 is the speed limit. It follows the power by a few minutes, so move ZIC-104 by half a percent, then wait. Close to 70 bar the bypass valves take over.',
      obj: [
        { k: 'reach', t: 'Reactor pressure at 69 bar', f: () => T() > 60 && g('PI-201') > 69, why: 'The turbine is built for steam at 70 bar.' },
        { k: 'keep', t: 'Heating rate below 55 °C per hour', f: () => g('XI-210') < 55, why: 'The inside of the wall warms first. Too fast, and the steel pulls itself apart a little more with every start.' },
        { k: 'keep', t: 'Reactor level within ±40 cm', f: () => Math.abs(g('LI-202')) < 40, why: 'Water swells as it warms up. The level climbs without a drop of feedwater.' },
        noScram,
      ],
    },
    {
      id: 'nu-roll', unit: 'tg', level: 2, limit: 60 * 60, title: 'Roll the turbine and go on the grid',
      brief: 'The reactor makes steam at 70 bar and all of it goes past the turbine into the condenser. Put it to work: latch the turbine, bring 400 tonnes of rotor up to 1,800 rpm, close the generator breaker and take the first load.',
      opts: { settle: 300, power: 12 },
      hint: 'On the Turbine screen: “Reset the turbine trip”, then SIC-302 in AUTO: about eight minutes at 800 rpm to warm the rotor, then straight on to 1,800 rpm at the fast rate. The breaker is on the generator. After that JIC-301 and JIC-101 raise the load.',
      obj: [
        { k: 'reach', t: 'Generator on the grid with more than 80 MW', f: () => PL.S.u.tg.brk && g('JI-301') > 80, why: 'The first megawatts of the run.' },
        { k: 'keep', t: 'Turbine speed below 1,870 rpm', f: () => g('SI-302') < 1870, why: 'The blades feel the square of the speed. The overspeed trip is at 1,980.' },
        { k: 'keep', t: 'Bearing vibration below 7 mm/s', f: () => g('XI-306') < 7, why: 'A rotor that has stood still is slightly bent. It needs time to straighten.' },
        { k: 'keep', t: 'Reactor pressure between 62 and 73 bar', f: () => g('PI-201') > 62 && g('PI-201') < 73, why: 'Bypass and turbine valves share the steam. Move one, and the other has to follow.' },
        noScram,
      ],
    },
    {
      id: 'nu-load', unit: 'rx', level: 1, limit: 70 * 60, title: 'Down to 70\u00a0% and back',
      brief: 'A windy night: grid control has more power than it can sell and asks for 770 MW for half an hour, then full power again. You can do that with the recirculation pumps alone. But xenon, a by-product that eats neutrons, builds up as soon as the power drops.',
      opts: { settle: 400 },
      events: [[30, () => radio('Grid control', 'Please come down to 770 MW. We need you back at full power in about half an hour.'), 'Grid control asks for 770 MW'], [1800, () => radio('Grid control', 'The wind is dying down. Please come back to full power.'), 'Grid control asks for full power']],
      hint: 'JIC-101 in steps of 5 to 10 %. If the pumps reach their limit on the way up, pull ZIC-104 by a percent or two.',
      obj: [
        { k: 'reach', t: 'Output below 790 MW before minute 15, with the reactor below 80 %', f: () => T() < 900 && g('JI-301') < 790 && g('NI-101') < 80, why: 'The grid balances every minute. Late is as bad as wrong.' },
        { k: 'reach', t: 'Back above 1,080 MW after the second call', f: () => T() > 1810 && g('JI-301') > 1080, why: 'The way back is harder than the way down: xenon is in your way.' },
        { k: 'keep', t: 'Rods moved by less than 5 %', f: () => rx().z0 == null || Math.abs(g('ZI-104') - rx().z0) < 5, why: 'Big rod moves bend the power shape in the core. The pumps move the power evenly.' },
        { k: 'end', t: 'Core flow below 100 % at the end', f: () => g('FI-105') < 100, why: 'The xenon goes on building up for hours. The pumps need room to answer it.' },
        { k: 'keep', t: 'Boiling margin above 1.30', f: () => g('XI-112') > 1.3, why: 'Less flow cools the hottest fuel less. Power has to come down with the flow.' },
        { k: 'keep', t: 'Reactor level within ±30 cm', f: () => Math.abs(g('LI-202')) < 30, why: 'Every change in power moves the bubbles, and the bubbles move the level.' },
        noScram,
      ],
    },
    {
      id: 'nu-fwp', unit: 'fw', level: 2, limit: 40 * 60, title: 'One feed pump left',
      brief: 'Two steam-driven pumps push 6,430 tonnes of water an hour into the reactor. One of them is losing oil pressure and will trip within minutes. The other can feed a reactor at 65 % and no more, and at full power the water in the vessel lasts less than half a minute. The automatic run-back is blocked for a test tonight, so the load is in your hands.',
      opts: { settle: 400 }, events: [[30, () => radio('Pump house', 'Feed pump A is losing oil pressure. It will trip in about five minutes.'), 'Feed pump A loses oil pressure'], [330, () => fault('fw', 'fw-pumpa')]],
      hint: 'JIC-101 down in steps to about 62 % before the pump trips. After that, look at the level and not at the pump.',
      obj: [
        noScram,
        { k: 'keep', t: 'Reactor level above −50 cm', f: () => g('LI-202') > -50, why: 'The scram waits at −60 cm.' },
        { k: 'keep', t: 'Reactor power above 50 % throughout', f: () => g('NI-101') > 50, why: 'One pump can feed 65 %. Do not give away more than you must.' },
        { k: 'end', t: 'Level back within ±10 cm at the end', f: () => Math.abs(g('LI-202')) < 10, why: 'Steam out and water in are balanced again.' },
      ],
    },
    {
      id: 'nu-heater', unit: 'fw', level: 2, limit: 45 * 60, title: 'Cold water, more power',
      brief: 'Six heaters warm the feedwater to 215 °C before it reaches the reactor. One of the big ones is about to be lost. Colder water means fewer bubbles in the core, and that means more power. Flow control is in manual tonight because the controller is being tested, so nobody corrects it but you.',
      opts: { settle: 400 }, events: [[60, () => fault('fw', 'fw-heater')]],
      hint: 'Lower the recirculation speed: JIC-101 is in MAN, so move its output down in steps. Aim for about 85 % power until the heater is back.',
      obj: [
        { k: 'keep', t: 'Reactor power below 104 %', f: () => g('NI-101') < 104, why: 'You run on the licence limit, and the cold water keeps coming for minutes.' },
        { k: 'keep', t: 'Boiling margin above 1.25', f: () => g('XI-112') > 1.25, why: 'More power through the same fuel eats the margin.' },
        noScram,
        { k: 'end', t: 'Reactor power between 78 and 92 % at the end', f: () => g('NI-101') > 78 && g('NI-101') < 92, why: 'With a heater out, there is room to spare and still 900 MW for the grid.' },
      ],
    },
    {
      id: 'nu-ttrip', unit: 'rx', level: 2, limit: 35 * 60, title: 'Turbine trip from full power',
      brief: 'The turbine is about to trip, and the reactor scrams with it. That is how it should be. But the level controller is out for repair and the feedwater stands on a fixed flow, so the level shoots up until both feed pumps trip at +60 cm. From then on the reactor boils its water away. You have about ten minutes to check the scram, watch the pressure and bring small, steady feedwater back.',
      opts: { settle: 400 }, events: [[60, () => NUC.turbineTrip('low bearing oil pressure'), 'The turbine trips and the reactor scrams']],
      hint: 'Wait until LI-202 is below +40 cm. Then start the start-up pump P-506 and put LIC-512 in AUTO: it holds the level with a small valve.',
      obj: [
        { k: 'keep', t: 'Level above −130 cm', f: () => g('LI-202') > -130, why: 'At −130 the emergency pumps start by themselves and push cold water in. With good feedwater you do not need them.' },
        { k: 'reach', t: 'Feedwater back in service', f: () => T() > 120 && (run('P-506') || run('P-505A') || run('P-505B')) && g('FI-205') > 20, why: 'Decay heat boils off about 200 tonnes an hour now. That is all you have to replace.' },
        { k: 'keep', t: 'Relief valves closed again within a minute', f: () => T() < 125 || g('FI-207') < 50, why: 'The bypass sends the steam to the condenser. The relief valves send it to the pool, which then has to be cooled.' },
        { k: 'keep', t: 'No boron in the reactor water', f: () => g('AI-116') < 1, why: 'The rods are in. Boron takes days to clean out again.' },
        { k: 'end', t: 'Level within ±25 cm and pressure between 55 and 72 bar', f: () => Math.abs(g('LI-202')) < 25 && g('PI-201') > 55 && g('PI-201') < 72, why: 'A quiet reactor: rods in, water in, heat going to the condenser.' },
      ],
    },
    {
      id: 'nu-vac', unit: 'cnd', level: 2, limit: 60 * 60, title: 'The vacuum is slipping',
      brief: 'The condenser runs at 50 mbar, almost a perfect vacuum. Somewhere air is getting in. Air does not condense, so the pressure creeps up, the turbine loses power and at 250 mbar it trips. Find out how far the load has to come down while the crew looks for the hole.',
      opts: { settle: 400 }, events: [[60, () => fault('cnd', 'cnd-air')]],
      hint: 'Start the vacuum pump P-408 first. Then lower JIC-101 until PI-401 stops rising. Come back up when the leak is closed.',
      obj: [
        { k: 'keep', t: 'Condenser pressure below 170 mbar', f: () => g('PI-401') < 170, why: 'At 250 the turbine trips, and the reactor with it.' },
        noScram,
        { k: 'keep', t: 'Output above 650 MW', f: () => g('JI-301') > 650, why: 'The leak is a reason to slow down. It is no reason to stop.' },
        { k: 'keep', hard: true, t: 'Never more than 950 MW above 120 mbar', f: () => g('JI-301') < 950 || g('PI-401') < 120, why: 'A condenser full of air cannot take full load. First the vacuum, then the megawatts.' },
        { k: 'end', t: 'Back above 1,000 MW with the vacuum below 80 mbar', f: () => g('JI-301') > 1000 && g('PI-401') < 80, why: 'The hole is closed, so use the machine.' },
      ],
    },
    {
      id: 'nu-msiv', unit: 'vsl', level: 2, limit: 45 * 60, title: 'Cut off from the turbine',
      brief: 'The control air to the steam line isolation valves is failing. When they close, the reactor scrams and stands alone: no turbine, no condenser, no steam for the feed pumps. The heat goes through the relief valves into the pool, and the small steam-driven pump (RCIC) has to replace the water.',
      opts: { settle: 400 }, events: [[60, () => fault('vsl', 'vsl-msiv')]],
      hint: 'Start P-606 (RCIC) yourself, before the level asks for it. Then cool the pool: P-608A on, TIC-602 in AUTO.',
      obj: [
        { k: 'keep', t: 'Reactor level above −120 cm', f: () => g('LI-202') > -120, why: 'At −130 the big emergency pump starts too. It pushes in cold water far too fast, and the vessel overfills.' },
        { k: 'keep', t: 'Reactor pressure below 82 bar', f: () => g('PI-201') < 82, why: 'The relief valves can carry it, as long as nothing holds them back.' },
        { k: 'keep', t: 'Pool temperature below 49 °C', f: () => g('TI-602') < 49, why: 'A hot pool cannot swallow steam quietly, and the pumps that draw from it lose suction.' },
        { k: 'reach', t: 'Pool cooling in service', f: () => T() > 60 && g('JI-609') > 5, why: 'Everything the reactor gives off ends up in this pool.' },
        { k: 'end', t: 'Level between −60 and +50 cm at the end', f: () => g('LI-202') > -60 && g('LI-202') < 50, why: 'Back in the normal band, on a pump that needs no power from outside.' },
      ],
    },
    {
      id: 'nu-srv', unit: 'saf', level: 3, look: 'TIC-602', limit: 50 * 60, title: 'A relief valve sticks open',
      brief: 'At full power a relief valve is about to open by itself and stay open. A few hundred tonnes of steam an hour go into the pool instead of the turbine. The reactor hardly notices. The pool does: it gets warmer every minute, and at some point you have to give up the run to save it.',
      opts: { settle: 400 }, events: [[60, () => fault('vsl', 'vsl-srv')]],
      hint: 'Pool cooling at once with both pumps. If the pool still climbs, bring the power down in steps and scram by hand before 43 °C.',
      obj: [
        { k: 'keep', t: 'Pool temperature below 49 °C', f: () => g('TI-602') < 49, why: 'The pool is your last heat sink. It has to stay cold enough to take the whole reactor.' },
        { k: 'reach', t: 'Pool cooling in service', f: () => T() > 60 && g('JI-609') > 10, why: 'First stop the pool from filling up with heat.' },
        { k: 'reach', t: 'Reactor shut down with the rods in', f: () => T() > 60 && rx().scram && g('ZI-104') < 2, why: 'A valve that does not close ends the run. Decide it yourself, before the pool decides it.' },
        { k: 'keep', t: 'Reactor level above −130 cm', f: () => g('LI-202') > -130, why: 'After the scram the open valve keeps taking steam, so the water keeps leaving.' },
      ],
    },
    {
      id: 'nu-leak', unit: 'saf', level: 2, look: 'FI-612', limit: 70 * 60, title: 'Small leak, slow trend',
      brief: 'All is quiet at full power, and that is the danger. Somewhere inside the containment a small steam leak is about to start. No alarm says “leak”. You get four slow trends, and the reactor will scram by itself when the containment reaches 120 mbar. Find it, and take the plant down in good order before that.',
      opts: { settle: 400 }, events: [[90, () => fault('saf', 'saf-leak'), 'A small steam leak starts inside the containment']],
      hint: 'Sump leakage FI-612, containment pressure PI-603 and air temperature TI-604 rise together. Lower the power with JIC-101 and then with the rods, and scram by hand at low power.',
      obj: [
        { k: 'reach', t: 'Reactor shut down by you, from below 60 % power', f: () => rx().scram && /manual/.test(rx().why || '') && rx().p0ok, why: 'A scram from low power is easy on the vessel, the turbine and the grid.' },
        { k: 'keep', t: 'Containment pressure below 120 mbar', f: () => g('PI-603') < 120, why: 'At 120 the protection takes the plant from you: scram and emergency pumps, all at once.' },
        { k: 'keep', t: 'Reactor level above −130 cm', f: () => g('LI-202') > -130, why: 'The leak takes water too.' },
        { k: 'end', t: 'Reactor pressure below 60 bar and falling', f: () => g('PI-201') < 60, why: 'Less pressure, smaller leak. Cooling down is part of the repair.' },
      ],
    },
    {
      id: 'nu-loop', unit: 'pwr', level: 2, limit: 50 * 60, title: 'The grid is gone',
      brief: 'A storm is moving along the coast and two of the three lines are already down. If the last one goes, everything with a plug stops: feedwater, cooling water, recirculation. The reactor scrams, two diesels start and carry what the fuel needs. You have to bring back the rest, one load at a time.',
      opts: { settle: 400 }, events: [[60, () => fault('pwr', 'pwr-loop')]],
      hint: 'First the two buses XI-703 and XI-704, then the water: P-606 (RCIC). Then service water, closed cooling water and pool cooling. Leave the big loads off.',
      obj: [
        { k: 'keep', t: 'Reactor level above −120 cm', f: () => g('LI-202') > -120, why: 'Feedwater is gone with the grid, but RCIC runs on steam. At −130 the big emergency pump starts too and overfills the vessel with cold water.' },
        { k: 'keep', hard: true, t: 'Big motors started one at a time', f: () => !PL.S.u.pwr.sags, why: 'A motor draws many times its normal current when it starts. Too many at once pull the diesel voltage down, and they all drop out.' },
        { k: 'reach', t: 'Pool cooling in service', f: () => T() > 60 && g('JI-609') > 5, why: 'The condenser is lost, so the pool takes all the heat.' },
        { k: 'reach', t: 'Service water and closed cooling water running', f: () => T() > 75 && (run('P-709A') || run('P-709B')) && (run('P-710A') || run('P-710B')) && g('FI-709') > 1000, why: 'The diesels themselves need cooling water.' },
        { k: 'keep', t: 'Pool temperature below 49 °C', f: () => g('TI-602') < 49, why: 'The heat of a whole reactor goes into this water.' },
        { k: 'end', t: 'Both buses above 90 % and level between −60 and +50 cm', f: () => g('XI-703') > 90 && g('XI-704') > 90 && g('LI-202') > -60 && g('LI-202') < 50, why: 'Power, water, heat sink: the plant can wait like this for days.' },
      ],
    },
    {
      id: 'nu-sbo', unit: 'pwr', level: 3, look: 'BAT', limit: 80 * 60, title: 'One hour without power',
      brief: 'The grid is gone and both diesels refuse to start. What is left is steam, batteries and water. RCIC runs on steam, and its controls run on the batteries, which are only half charged after a test. Grid control needs about an hour to bring the line back. Make the batteries and the water last until then, and then connect the plant again.',
      opts: { settle: 400 }, events: [[60, () => { fault('pwr', 'pwr-dga'); fault('pwr', 'pwr-dgb'); fault('pwr', 'pwr-loop'); }, 'The grid is lost and neither diesel starts']],
      hint: 'Start P-606 (RCIC), then hold the level with FIC-606. When the line is live again, connect the plant at the switchyard on the Power screen and start the pool pumps.',
      obj: [
        { k: 'keep', t: 'Reactor level above −120 cm', f: () => g('LI-202') > -120, why: 'As long as the fuel stands in water, it stays whole. At −130 the big steam-driven pump starts by itself and overfills the vessel.' },
        { k: 'keep', t: 'RCIC keeps running until the grid is back', f: () => T() < 180 || PL.S.u.pwr.norm || run('P-606'), why: 'It is the only pump you have that you can trim. Every new start is a chance to lose it.' },
        { k: 'keep', t: 'Battery charge above 25 %', f: () => g('XI-708') > 25, why: 'Without batteries you lose the instruments and the control of RCIC in the same minute.' },
        { k: 'keep', t: 'Cladding temperature below 400 °C', f: () => g('TI-111') < 400, why: 'The proof that the fuel is covered and cooled.' },
        { k: 'reach', t: 'Both safety buses back above 90 %', f: () => T() > 600 && g('XI-703') > 90 && g('XI-704') > 90, why: 'The hour is over when the pumps have power again.' },
        { k: 'end', t: 'Pool cooling in service at the end', f: () => g('JI-609') > 5, why: 'The pool has taken an hour of heat. It is the first thing to cool.' },
      ],
    },
    {
      id: 'nu-rods', unit: 'rx', level: 3, limit: 45 * 60, title: 'The rods do not go in',
      brief: 'A rare one that every reactor operator trains twice a year. The turbine trips, the reactor should scram, and most of the control rods stay where they are. The reaction goes on without a turbine to take the steam. You have two other ways to stop it: fewer pumps and boron.',
      opts: { settle: 400 }, events: [[60, () => { fault('rx', 'rx-atws'); NUC.turbineTrip('generator protection'); }, 'The turbine trips and most rods stay out']],
      hint: 'Stop P-105A and P-105B at once: the core fills with bubbles and the power falls. Then start P-614 to pump boron in, and cool the pool.',
      obj: [
        { k: 'reach', t: 'Reactor below 1 % power', f: () => T() > 90 && g('NI-101') < 1, why: 'Boron swallows neutrons like the rods do. It only takes longer.' },
        { k: 'keep', t: 'Reactor pressure below 88 bar', f: () => g('PI-201') < 88, why: 'The vessel is built for 86 bar, with margin on top.' },
        { k: 'reach', t: 'Boron pump running', f: () => T() > 60 && run('P-614'), why: 'If the rods do not move, the only way down is in the water.' },
        { k: 'keep', hard: true, t: 'Core flow below 40 % after 40 seconds', f: () => T() < 100 || T() > 105 || g('FI-105') < 40, why: 'The protection stops the pumps too, but only when the level has fallen to −130 cm. Until then the reactor makes twice as much steam as it has to.' },
        { k: 'reach', t: 'Pool cooling in service', f: () => T() > 60 && g('JI-609') > 5, why: 'The pool swallowed the first burst of steam. Take that heat out again.' },
        { k: 'keep', t: 'Pool temperature below 49 °C', f: () => g('TI-602') < 49, why: 'All the steam the turbine does not take can end up here.' },
        { k: 'keep', t: 'Reactor level above −250 cm', f: () => g('LI-202') > -250, why: 'Low is allowed here, dry is not.' },
      ],
    },
    {
      id: 'nu-lt', unit: 'vsl', level: 3, look: 'LIC-202', limit: 45 * 60, title: 'Feedwater follows a lie',
      brief: 'The level control of the reactor trusts one transmitter. Tonight it starts to drift, slowly, and always in the same direction. The controller believes it and the number on the screen stays perfect. Find out what is really going on before the protection does.',
      opts: { settle: 400 }, events: [[60, () => fault('vsl', 'vsl-lt')]],
      hint: 'Steam out, water in: FI-204 and FI-205 have to be equal. If the level does not move while they differ, one of the three is wrong. Put FIC-505 in AUTO on the steam flow.',
      obj: [
        noScram,
        { k: 'keep', t: 'True level above −50 cm', tile: { 'LI-202': 'may drift' }, f: () => PL.S.u.vsl.L > -50 && g('LI-202') > -400, why: 'The protection has its own transmitters. It scrams at −60 on the true level.' },
        { k: 'reach', t: 'Feedwater taken off the level control by you', f: () => T() > 60 && ctl('FIC-505').mode !== 'CAS', why: 'A controller can only be as good as what it reads.' },
        { k: 'end', t: 'FIC-505 back in CAS and level within ±15 cm', f: () => ctl('FIC-505').mode === 'CAS' && Math.abs(PL.S.u.vsl.L) < 15 && Math.abs(g('LI-202')) < 15, why: 'Transmitter calibrated: give the loop back.' },
      ],
    },
    {
      id: 'nu-tube', unit: 'cnd', level: 2, look: 'AI-407', limit: 60 * 60, title: 'River water in the condensate',
      brief: 'One of the 60,000 condenser tubes is about to crack. Behind it is river water, and it is sucked into the vacuum. A few litres a minute are enough to spoil water that must be cleaner than a laboratory needs. The filters can hold it for a while.',
      opts: { settle: 400 }, events: [[60, () => fault('cnd', 'cnd-tube')], [660, () => { PL.S.u.cnd.half = true; radio('Outside crew', 'We are closing the water to the leaking half of the condenser now. It will be shut for about a quarter of an hour.'); }, 'The leaking half of the condenser is closed off']],
      hint: 'AI-407 shows the leak. In about ten minutes the crew closes the leaking half of the condenser. The other half can carry about 60 % load, so be there before they are.',
      obj: [
        { k: 'keep', t: 'Condenser pressure below 120 mbar', f: () => g('PI-401') < 120, why: 'Half a condenser at too much load loses its vacuum.' },
        { k: 'keep', t: 'Condensate conductivity below 1 µS/cm', f: () => g('AI-407') < 1, why: 'Salt in the reactor water attacks the steel for years after the leak is closed.' },
        noScram,
        { k: 'end', t: 'Conductivity below 0.3 µS/cm and more than 550 MW', f: () => g('AI-407') < 0.3 && g('JI-301') > 550, why: 'Clean water and still on the grid.' },
      ],
    },
  ];
  return { SCN, LIB: (window.CONTENT && window.CONTENT.LIB || []).map(l => Object.assign({}, l, { at: [] })) };
})();
