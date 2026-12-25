/* Cape Harrow Nuclear: decisions, model runs and board scenarios. The format is described at the top of ../engine/board.js. */
window.CALLS = (() => {
  const g = id => PL.get(id), run = id => PL.S.pmp[id].run, ctl = id => PL.S.ctl[id], T = () => PL.S.t, rx = () => PL.S.u.rx;
  const fault = (u, id) => PL.U[u].faults.find(f => f.id === id).apply(PL.S);
  const radio = (who, text) => PL.log('radio', text, who);
  const on = {
    'nu-tour': {
      setup: S => { S.u.rx.z0 = S.tags['ZI-104'].v; },
      calls: [
        { at: S => g('NI-101') > 92.5, q: 'You only pushed more water through the core, and the power went up. Why?', o: ['The flow sweeps steam bubbles out, and water keeps the reaction going', ['The colder water cools the fuel, so it can work harder', 'The fuel hardly notices. The change happens between the rods, in the water.'], ['The pumps add their own heat', 'About 12 MW, against 3,300 from the fuel.'], ['More flow lifts the control rods', 'Rods only move when ZIC-104 moves them.']], why: 'Water slows the neutrons down so that they can split uranium. Steam hardly does. Fewer bubbles, more power.' },
        { at: S => S.u.rx.z0 != null && g('ZI-104') > S.u.rx.z0 + 1.5, q: 'You pulled the rods 2 % and NI-101 is back where it was. What did you win?', o: ['Room on the pumps: the same power now needs less flow', ['Nothing, the rods were not moving', 'ZI-104 says they did.'], ['A lower fuel temperature', 'Same power, same heat in the fuel.'], ['More boiling margin', 'It is the other way round: less flow means a little less margin.']], why: 'Rods for the big steps, pumps for the fine ones. Each time the pumps run out of room, the rods give it back.' },
      ],
      run: [[20, 'sp JIC-101 94', 'Pumps first: 94 %.'], [180, 'sp ZIC-104 84', 'Rods out by 2 %. Power holds, flow drops: room for the pumps.'], [420, 'sp JIC-101 97', 'Next step with the pumps.'], [600, 'sp JIC-101 100', 'And the last one to full power.']],
    },
    'nu-start': {
      setup: S => { S.u.rx.z0 = S.tags['ZI-104'].v; },
      calls: [
        { at: S => T() > 90 && g('ZI-104') > 10, by: 600, q: 'You pull the rods a little. XI-103 jumps up, then sinks back to zero and the power stands still, a bit higher than before. What does that tell you?', o: ['Not critical yet: the reaction still lives on the neutron source', ['The reactor is critical', 'A critical reactor holds its level, but a rate that dies away after every step means it still leans on the source.'], ['The rods slipped back in', 'ZI-104 stands where you put it.'], ['XI-103 is faulty', 'This is what it should do below critical.']], why: 'Below critical each step gives a new, higher level. The closer you get, the longer it takes to settle. That is your warning.' },
        { at: S => g('NI-102') > -3.5 && g('XI-103') > 0.05, by: 400, q: 'XI-103 reads {XI-103} and stays there while the rods stand still. What do you do?', o: ['Leave the rods alone and watch the rate', ['Pull a bigger step to get on with it', 'Now every percent makes it faster for good, not for a moment.'], ['Scram the reactor', 'This is the point you came for.'], ['Push all rods back in', 'Then you start again. A steady rate below 1 is just right.']], why: 'The reactor is critical and climbing by itself. From here you only trim.' },
        { at: S => g('NI-101') > 0.5, by: 400, q: 'At about 1 % the rate falls although the rods have not moved. Why?', o: ['The fuel and the water warm up, and that slows the reaction', ['Xenon has built up', 'That takes hours, and more power than this.'], ['The neutron source is used up', 'It no longer matters: the reaction feeds itself.'], ['The rods are drifting in', 'ZI-104 has not moved.']], why: 'Warm fuel catches more neutrons without splitting. The reactor pushes back against its own power, and that keeps it stable.' },
      ],
      run: [[20, 'sp ZIC-104 20', 'First big step: far below critical.']],
    },
    'nu-heat': {
      calls: [
        { at: 60, by: 200, q: 'Why does the vessel have a limit of 55 °C per hour?', o: ['The inside of the thick wall warms first and pulls at the outside', ['Water would boil too early', 'It is boiling already. That is how the pressure rises.'], ['The fuel could melt', 'At a few percent power the fuel is far from any limit.'], ['The pumps cannot follow', 'They have nothing to do with it.']], why: 'Sixteen centimetres of steel need time. The difference between inside and outside is what loads the metal.' },
        { at: S => T() > 400 && g('PI-201') > 48, by: 400, q: 'The pressure climbs faster and faster at the same heating rate. Is something wrong?', o: ['No: near 70 bar each degree is worth more than a bar', ['Yes, the reactor power is running away', 'Look at NI-101. It has hardly moved.'], ['Yes, the bypass valves are stuck', 'They stay shut until their setpoint of 71 bar.'], ['Yes, the level is too high', 'The level swells a little. It does not make pressure.']], why: 'Steam pressure and water temperature are tied together on a curve that gets steeper. Steer on XI-210, not on the bar.' },
        { at: S => g('PI-201') > 66, by: 400, q: 'You are close to 70 bar. What stops the pressure there?', o: ['PIC-214 opens the bypass valves and sends the steam to the condenser', ['The relief valves', 'They open at 76 bar, into the pool. That is the wrong place for it.'], ['The reactor stops heating at 70 bar', 'It makes steam as long as the rods are out.'], ['You close the isolation valves', 'Then the steam has nowhere to go and the reactor scrams.']], why: 'From here the heat goes to the condenser, the pressure stands still and you can raise the power for the turbine.' },
      ],
      run: [[60, 'sp ZIC-104 40', 'x']],
    },
    'nu-roll': {
      man: ['SIC-302'],
      calls: [
        { at: 30, by: 200, q: 'All the steam goes through the bypass, and PIC-214 holds 70 bar. What happens to the bypass when the turbine starts to take steam?', o: ['It closes by just as much, so the pressure stays', ['It opens further', 'Then the reactor pressure would fall.'], ['Nothing, it is on fixed opening', 'It is on pressure control.'], ['It slams shut', 'Only if you let the turbine take everything at once.']], why: 'The reactor makes a fixed amount of steam. What the turbine takes, the bypass gives up.' },
        { at: S => g('SI-302') > 500, by: 300, q: 'The rotor turns at {SI-302} rpm and XI-306 rises a little. Between 900 and 1,500 rpm the shaft has its own swing speeds. How do you go through?', o: ['Without stopping: hold below or above, never in between', ['Hold at 1,200 rpm until the vibration is gone', 'That is the one place where it does not go away. It grows.'], ['As slowly as possible', 'Then you spend the longest time in the worst band.'], ['Trip the turbine and try again', 'You would have to pass the same band again.']], why: 'Every long shaft has speeds at which it likes to shake. You wait before them, then pass briskly.' },
        { at: S => g('SI-302') > 1750, by: 300, q: 'The turbine turns at 1,800 rpm. What has to be right before you close the breaker?', o: ['Speed, voltage and phase match the grid', ['Reactor at full power', 'At 100 % the bypass could not take the steam.'], ['The bypass fully closed', 'It closes when the generator takes load, not before.'], ['Vacuum pump stopped', 'It has nothing to do with the grid.']], why: 'The grid is stronger than you. Close out of step and it pulls 400 tonnes of rotor into step in an instant.' },
      ],
      run: [[60, 'act TG-301 reset', 'x']],
    },
    'nu-load': {
      calls: [
        { at: 45, by: 200, q: 'Grid control wants 770 MW. Which lever do you use?', o: ['The recirculation pumps, in steps: JIC-101', ['Insert the rods', 'It works, but it bends the power shape in the core, and you want it back in half an hour.'], ['Close the turbine valves', 'The reactor would go on making steam and the pressure would rise.'], ['Open the bypass', 'Then you make the power and throw it away.']], why: 'Flow moves the power up and down evenly, within minutes, without touching a rod.' },
        { at: S => T() > 900 && g('NI-101') < 80, by: 400, q: 'The power is steady at 70 %, but the core flow creeps up by itself. What is pushing against you?', o: ['Xenon: it builds up when the power drops', ['The pumps are wearing', 'JIC-101 asks for the flow. Something makes it ask.'], ['The feedwater gets colder', 'That would push the power up, and the flow down.'], ['A rod is drifting out', 'That would also bring the flow down.']], why: 'Iodine made at full power still turns into xenon, and at 70 % fewer neutrons are left to burn it away. The peak comes hours later.' },
        { at: S => T() > 1830, by: 300, q: 'You go back up and the pumps come close to their limit before you reach 100 %. What do you do?', o: ['Pull the rods 1 to 2 % and go on with the pumps', ['Raise the pump speed above its limit', 'The limit protects the pumps and the core internals.'], ['Wait until the xenon is gone', 'That takes most of a day, and the grid wants power now.'], ['Tell the grid you cannot', 'You can. You have a second lever.']], why: 'The rods pay for the xenon. When it burns away tomorrow you push them back in.' },
      ],
      run: [[60, 'sp JIC-101 90', 'First step down with the pumps.'], [180, 'sp JIC-101 80', 'Steam and feedwater follow: next step.'], [300, 'sp JIC-101 70', 'And down to 770 MW.'], [1830, 'sp JIC-101 80', 'Second call: up in the same steps.'], [2010, 'sp JIC-101 90', 'Next step.'], [2190, 'sp ZIC-104 84', 'Xenon costs flow: the rods give it back.'], [2310, 'sp JIC-101 100', 'Last step to full power.']],
    },
    'nu-fwp': {
      calls: [
        { at: 68, by: 90, q: 'Feed pump A is out and LI-202 is falling. What gets your first move?', o: ['The reactor power: down to what one pump can feed', ['Restart pump A', 'It tripped on low oil pressure and that is still so. You would lose the bearings and a minute.'], ['Raise the level setpoint', 'Pump B already gives all it has.'], ['Scram by hand', 'Not yet. A fast load drop saves the run.']], why: 'Steam out is twice the water in. You cannot make more water, so make less steam.' },
        { at: S => T() > 90 && g('NI-101') < 70, by: 300, q: 'The power is down at {NI-101} % and the level is turning. Why did LI-202 behave so oddly in the first minute?', o: ['Fewer bubbles take less room, so the level sinks before the water does', ['The transmitter was wrong', 'It showed the real thing: bubbles are part of the level.'], ['The relief valves opened', 'FI-207 is zero.'], ['Pump B stopped for a moment', 'SI-506 went up the whole time.']], why: 'When you cut the power, bubbles collapse and the water sinks together. That is called shrink. After a minute the balance of steam and water rules again.' },
        { at: S => T() > 240 && Math.abs(g('LI-202')) < 25, by: 400, q: 'Level is back and pump B turns at {SI-506} rpm. How high may the power go until pump A is repaired?', o: ['About 65 %, with a little left on pump B for level control', ['75 %, the pump has a margin', 'Then it runs at its limit and has nothing left when the level dips.'], ['50 %, to be safe', 'Safe already at 65. You would give away 160 MW for nothing.'], ['Back to 100 % if the level holds', 'It would hold for one minute.']], why: 'A pump at full speed cannot control anything. Leave it some room.' },
      ],
      run: [[64, 'sp JIC-101 62', 'One pump feeds 65 %: power down at once.']],
    },
    'nu-heater': {
      setup: S => { const c = S.ctl['JIC-101']; c.mode = 'MAN'; }, man: ['JIC-101'],
      calls: [
        { at: 130, by: 150, q: 'TI-504 is falling and NI-101 is rising. Nobody touched the reactor. What links the two?', o: ['Colder feedwater means fewer bubbles in the core', ['The turbine takes less steam', 'It gets a little more, because the heater no longer takes its share. The reactor still leads.'], ['The neutron monitors drift', 'JI-108, the heat output, rises as well.'], ['The rods are moving out', 'ZI-104 stands still.']], why: 'Water that arrives colder boils later. More water in the core, more reaction. The reactor answers cold water with power.' },
        { at: 200, by: 150, q: 'How do you keep the reactor inside its limit?', o: ['Lower the recirculation flow in steps, ahead of the temperature', ['Wait for the 108 % alarm, then act', 'The temperature is still falling. The power will pass the limit before you have moved.'], ['Raise the feedwater flow', 'More cold water makes it worse, and the level climbs.'], ['Close the turbine valves a little', 'Higher pressure squeezes the bubbles: more power still.']], why: 'Less flow, more bubbles, less power. And a margin of 10 to 15 % leaves room for the rest of the cold water.' },
        { at: S => T() > 500 && g('NI-101') < 95, by: 400, q: 'The power is down and TI-504 has settled at {TI-504} °C. The heater can come back in a while. What do you expect when it does?', o: ['The water gets warmer and the power sinks by itself', ['The power jumps up', 'That is what cold water does. This is the other way.'], ['Nothing, the flow holds the power', 'JIC-101 is in manual: nothing holds it.'], ['The level drops to the scram point', 'It moves a little. Three signals keep it in place.']], why: 'Know the direction before it happens. Then you only have to trim the flow.' },
      ],
      run: [[100, 'op JIC-101 80', 'x']],
    },
    'nu-ttrip': {
      grace: 90, man: ['FIC-505', 'LIC-512', 'LIC-202', 'PIC-214'],
      calls: [
        { at: 70, by: 90, q: 'Turbine trip, and {alarms} standing. What do you check first?', o: ['Rods in and power falling: ZI-104 and NI-101', ['Why the turbine tripped', 'Interesting for the report. The reactor comes first.'], ['The generator breaker', 'It opened with the trip. It cannot hurt the fuel.'], ['The off-gas radiation', 'Later. First know that the reactor is off.']], why: 'Power, pressure, level, in that order. Read each one yourself, do not assume it.' },
        { at: 105, by: 120, q: 'All rods are in and JI-108 still shows {JI-108} MW. Is the reactor off?', o: ['Yes: this is decay heat, and it falls by itself', ['No, some rods must be out', 'ZI-104 reads zero.'], ['No, start the boron pump', 'Boron is for rods that do not move.'], ['Yes, so you can stop the feedwater', 'Decay heat boils off more than 200 tonnes of water in the first hour. It needs feeding.']], why: 'The chain reaction stops in seconds. The fission products go on: 6 % at first, about 1 % after some hours.' },
        { at: S => T() > 90 && g('LI-202') > -45 && !(T() < 110), by: 150, q: 'LI-202 fell after the scram, and now it is climbing fast. Why?', o: ['The feed pumps still push for a big reactor that is gone', ['The bubbles come back', 'With the rods in there are few bubbles left. This is real water.'], ['Steam condenses in the vessel', 'Not in that amount.'], ['The transmitter swings', 'FI-205 against FI-204 tells you it is real.']], why: 'The controller saw a low level and opened up. By the time the level is back, the pumps are far too fast. Slow them down before zero, not at +40.' },
      ],
      run: [[80, 'sp LIC-202 -20', 'x']],
    },
    'nu-vac': {
      crew: [['cnd-leak', 1500]],
      calls: [
        { at: 150, by: 200, q: 'PI-401 rises and FI-408, the air drawn out of the condenser, rises with it. What is it?', o: ['Air is leaking in', ['Too little cooling water', 'Then FI-403 would be low and the off-gas flow normal.'], ['Dirty condenser tubes', 'XI-406 has not moved, and dirt does not make air.'], ['A hot day', 'TI-404 is as before.']], why: 'Two numbers, one cause. Warm water gives a poor vacuum with normal air flow. A leak shows in both.' },
        { at: 330, by: 200, q: 'PI-401 is at {PI-401} mbar. How do you decide how far to lower the load?', o: ['Step down until the pressure stops rising, and stay there', ['Straight down to 30 %', 'You would give away 700 MW without knowing whether you had to.'], ['Not at all, the trip is at 250', 'The last 100 mbar go fastest. A trip from full power is what you want to avoid.'], ['By the clock: 10 % every hour', 'The leak does not know your clock.']], why: 'Less steam needs less condenser, and what is left over fights the air. The pressure tells you when it is enough.' },
        { at: S => T() > 1510 && g('PI-401') < 110, by: 300, q: 'The leak is closed and the vacuum comes back. How do you go up?', o: ['In steps, with an eye on PI-401', ['At once to 100 %', 'The air that is still inside has to be drawn out first.'], ['Stay low until morning', 'The hole is closed. There is no reason to wait.'], ['Stop the vacuum pump first, then go up', 'Let it help you until the pressure is back to normal.']], why: 'The way back is the test of the repair. If the pressure follows the load and then settles, it is fixed.' },
      ],
      run: [[120, 'start P-408', 'x']],
    },
    'nu-msiv': {
      grace: 120, man: ['FIC-606', 'TIC-602', 'FIC-505', 'LIC-202', 'PIC-213'],
      calls: [
        { at: 72, by: 90, q: 'The isolation valves are shut and the reactor has scrammed. Where does the heat go now?', o: ['Through the relief valves into the pool', ['Through the bypass to the condenser', 'The bypass sits behind the closed valves.'], ['Nowhere, the reactor is off', 'Decay heat is still about 200 MW in the first minutes.'], ['Into the feedwater heaters', 'They got their steam from the turbine.']], why: 'New heat sink, new worry: the pool. Keep it in view from now on.' },
        { at: 110, by: 120, q: 'The feed pumps ran on main steam and are coasting down. How does water get in at 70 bar?', o: ['With RCIC: its own steam turbine, 140 tonnes an hour', ['With the low-pressure pumps', 'They push only below 20 bar.'], ['It can wait, the level is still high', 'The relief valves take {FI-207} tonnes an hour right now.'], ['Open the isolation valves again', 'They closed because the control air is gone.']], why: 'RCIC would start by itself at −130 cm. Start it now and you never see that level.' },
        { at: S => T() > 400 && g('TI-602') > 29, by: 300, q: 'The pool is at {TI-602} °C and rising. When do you start pool cooling?', o: ['Now: the pumps are free and the heat keeps coming for hours', ['At the 49 °C alarm', 'By then you have used up the room you may need.'], ['When the level is back to zero', 'Two different pumps, two different jobs. Do both.'], ['Not at all, a million litres is enough', 'Three and a half million, and it still warms up.']], why: 'Cooling takes out about as much as the decay heat puts in, but only after a while. So start early.' },
      ],
      run: [[75, 'start P-606', 'x']],
    },
    'nu-srv': {
      grace: 60, man: ['JIC-101', 'TIC-602', 'LIC-202', 'FIC-505'],
      calls: [
        { at: 80, by: 120, q: 'FI-207 shows {FI-207} t/h and stays there, while the reactor pressure is normal. What does that mean?', o: ['A relief valve is open and does not close', ['The pressure is too high and the valve does its job', 'PI-201 is below every relief setpoint.'], ['The flow meter is wrong', 'TI-602 rises with it. Two instruments, one story.'], ['The bypass valves leak', 'They lead to the condenser, not to the pool.']], why: 'A relief valve that is open at normal pressure is stuck. Compare the valve with the pressure that should have opened it.' },
        { at: 170, by: 150, q: 'What do you do first?', o: ['Both pool pumps on and full cooling', ['Close the isolation valves', 'Then all of the steam goes to the pool, not just a part.'], ['Lower the pressure setpoint', 'The valve is stuck. It does not listen to pressure any more.'], ['Wait for the repair', 'The pool warms up by about a degree every few minutes.']], why: 'Cooling does not win against an open valve at full power. It buys the time to decide.' },
        { at: S => T() > 300 && g('TI-602') > 34, by: 200, q: 'Cooling runs at full and the pool still climbs, now {TI-602} °C. What is your decision?', o: ['Power down, then scram by hand well before 49 °C', ['Hold on until 49 °C', 'You need the cold pool after the scram, when it takes the decay heat.'], ['Raise the power, so the turbine takes more', 'The valve takes its share at any power.'], ['Pump the pool out', 'It is your heat sink and your water supply.']], why: 'Set your own limit while the plant is quiet: at this temperature, I scram. Then keep to it.' },
      ],
      run: [[90, 'start P-608A; start P-608B', 'x']],
    },
    'nu-leak': {
      setup: S => { S.u.rx.p0ok = false; }, track: S => { const r = S.u.rx; if (!r.scram) r.p0ok = g('NI-101') < 60; },
      man: ['JIC-101', 'LIC-202', 'FIC-505', 'PIC-214', 'LIC-512', 'JIC-301'],
      calls: [
        { at: S => g('FI-612') > 0.7 && T() > 200, by: 400, q: 'FI-612, the water that collects in the containment sump, reads {FI-612} m³/h instead of 0.4. What do you look at next?', o: ['Containment pressure and air temperature: PI-603 and TI-604', ['The condenser vacuum', 'Outside the containment. It cannot leak into this sump.'], ['The river level', 'The sump is inside a steel shell.'], ['Nothing, it is below the alarm', 'The alarm tells you when it is too late to be early.']], why: 'One number can be a pump that ran twice. Three that move together are a leak.' },
        { at: S => T() > 400 && g('PI-603') > 25, by: 400, q: 'Sump flow, pressure and air temperature all rise slowly. Power, level and steam flow look normal. What is it?', o: ['A small steam leak inside the containment', ['The containment coolers failed', 'Then the sump would stay at 0.4.'], ['A relief valve leaks', 'Then the pool would warm up, and FI-207 would show it.'], ['A condenser tube leaks', 'You would see it in AI-407, outside.']], why: 'Water in the sump, heat in the air, pressure on the shell: only hot water or steam does all three.' },
        { at: S => T() > 450 && g('PI-603') > 30, by: 300, q: 'PI-603 gains about a millibar at a time and the scram is at 120. How do you shut down?', o: ['Power down in steps, then a manual scram at low power', ['Scram now from full power', 'You have the time to do better. Keep the scram for when you do not.'], ['Keep running, the leak is small', 'Leaks in hot pipes do not get smaller.'], ['Wait for the automatic scram', 'It starts the emergency pumps too, all in the same second.']], why: 'Time is the one thing a small leak gives you. Use it for a shutdown in good order.' },
      ],
      run: [[600, 'sp JIC-101 80', 'x']],
    },
    'nu-loop': {
      grace: 150, man: ['FIC-606', 'TIC-602', 'FIC-505', 'LIC-202', 'PIC-213', 'LIC-512'],
      calls: [
        { at: 80, by: 90, q: 'The lights flicker and {alarms} standing. What do you check first?', o: ['Rods in, then both safety buses: ZI-104, XI-703, XI-704', ['The cooling towers', 'They stopped with their pumps. Nothing you can do for them now.'], ['The generator', 'It tripped. It cannot help you.'], ['The call from grid control', 'They will call again. The first minute is for the reactor.']], why: 'Is the reaction off, and is there power for the pumps? Everything else can wait for these two answers.' },
        { at: 130, by: 120, q: 'Both diesels carry their buses. Feedwater is dead. Who feeds the reactor?', o: ['RCIC, on steam from the reactor itself', ['The start-up feed pump on diesel power', 'It is too big for a diesel: 420 amps on top of everything else.'], ['The low-pressure pumps', 'They push only below 20 bar.'], ['Nobody has to, it is shut down', 'The decay heat boils off hundreds of tonnes in the first hours.']], why: 'The one pump that needs nothing from outside. That is why it is there.' },
        { at: 300, by: 300, q: 'The diesels have room for a few more loads. In which order do you take them on?', o: ['Cooling water for the diesels, then the pool, one at a time', ['All at once, to save time', 'Every motor draws many times its normal current when it starts. The diesel would stall.'], ['Recirculation pumps first', 'Far too big, and the core does not need them now.'], ['Pool cooling first, the diesels can wait', 'A diesel without cooling water lasts a few minutes.']], why: 'First what keeps the power alive, then what the power is for. And one start at a time.' },
      ],
      run: [[72, 'start P-606', 'x']],
    },
    'nu-sbo': {
      grace: 300, crew: [['pwr-shed', 660]], man: ['FIC-606', 'TIC-602', 'FIC-505', 'LIC-202', 'PIC-213', 'LIC-512'],
      calls: [
        { at: 85, by: 90, q: 'Both buses read zero and neither diesel has started. What do you still have?', o: ['Steam, batteries and water: enough for RCIC', ['Nothing: without power you can only wait', 'The fuel stands under metres of water, and RCIC can replace what boils off.'], ['The feed pumps, they run on steam', 'Their steam is cut off and their suction pumps have no power.'], ['The low-pressure pumps', 'Electric, and the pressure is far too high for them.']], why: 'Take stock before you act. The plant is built to stand an hour of this and more.' },
        { at: 200, by: 200, q: 'RCIC runs. How long it can go on depends on one thing. Which?', o: ['The batteries: without them its control is gone', ['The steam', 'Decay heat makes more than enough of it for days.'], ['The storage tank', 'It holds enough for many hours: LI-605 is at {LI-605} %.'], ['The diesel fuel', 'The diesels do not run.']], why: 'So stretch the batteries: switch off everything that does not keep the fuel wet.' },
        { at: 1500, by: 300, q: 'The level is back at {LI-202} cm and RCIC still pumps 140 t/h. What do you do?', o: ['Lower the flow until the level stands still', ['Stop RCIC and restart it when needed', 'Every start costs a lot of battery, and it may not start again.'], ['Let it run: more water is better', 'At +60 water reaches the steam line that drives it, and RCIC trips.'], ['Open the relief valves to make room', 'You would throw away water that you need.']], why: 'A steady machine is a safe machine. Trim it, do not switch it.' },
      ],
      run: [[70, 'start P-606', 'x']],
    },
    'nu-rods': {
      grace: 300, par: { crit: 4, p1: 0.9 }, man: ['LIC-202', 'FIC-505', 'TIC-602', 'JIC-101', 'PIC-213', 'PIC-214', 'FIC-607', 'FIC-606', 'JIC-301', 'ZIC-104'],
      calls: [
        { at: 68, by: 45, q: 'The scram alarm is on, but NI-101 reads {NI-101} % and ZI-104 {ZI-104} %. What do you do in the next few seconds?', o: ['Stop both recirculation pumps', ['Press the scram button again and wait', 'Try it, but do not wait for it. The pressure is climbing now.'], ['Close the isolation valves', 'Then the last way out for the steam is gone.'], ['Raise the feedwater flow', 'More water in the core, more power.']], why: 'Without the pumps the core fills with bubbles, and bubbles stop neutrons from being slowed down. The power falls to about half in seconds.' },
        { at: 105, by: 60, q: 'The power hangs at about {NI-101} %. How do you bring it to zero without the rods?', o: ['Pump boron into the reactor: P-614', ['Lower the pressure setpoint', 'Less pressure means more bubbles for a moment, not a shutdown.'], ['Wait for the xenon', 'It builds up over hours. The pool has minutes.'], ['Trip the feed pumps for good', 'A lower level helps, no water at all does not.']], why: 'Boron swallows neutrons. It takes some minutes to mix in, so start it now and not when everything else has failed.' },
        { at: 210, by: 200, q: 'The boron is on its way. Which number decides how much time you have?', o: ['Pool temperature TI-602', ['Turbine speed', 'It is coasting down and has no part in this.'], ['Condenser conductivity', 'Tomorrow it may matter.'], ['Fuel pool temperature', 'Another pool. It has no part in this either.']], why: 'Power times minutes ends up in the pool. That is why all of these steps are about speed.' },
      ],
      run: [[66, 'stop P-105A; stop P-105B', 'x']],
    },
    'nu-lt': {
      crew: [['vsl-lt', 1200]], man: ['LIC-202'],
      calls: [
        { at: S => T() > 150 && g('FI-204') - g('FI-205') > 120, by: 300, q: 'LI-202 stands at {LI-202} cm. Steam flow is {FI-204} t/h, feedwater {FI-205} t/h. What is wrong with this picture?', o: ['More goes out than comes in, so the level has to fall, but the screen says it does not', ['Nothing, the level is on setpoint', 'A level can only stand still when in and out are equal.'], ['The steam meter always reads a bit high', 'They were equal when you took the board.'], ['A feed pump is failing', 'It gives what it is asked for. Look at who does the asking.']], why: 'Mass does not lie. If the sum does not fit the level, one of the instruments is wrong.' },
        { at: S => T() > 210 && g('FI-204') - g('FI-205') > 140, by: 240, q: 'You suspect the level transmitter. How do you hold the reactor until it is calibrated?', o: ['FIC-505 in AUTO, setpoint equal to the steam flow or a little above', ['Raise the level setpoint', 'Then the controller chases the same wrong number, only higher.'], ['Scram the reactor', 'With flows in balance the level stands still. You have the time.'], ['Leave it, the crew is on the way', 'The true level sinks all the time, and the scram is on the true level.']], why: 'Take the bad instrument out of the loop and steer by the two good ones.' },
        { at: S => T() > 1205, by: 300, q: 'The transmitter is calibrated. When do you put FIC-505 back in CAS?', o: ['When level, steam and feedwater agree', ['At once', 'Look first: if the level is off, the controller makes a jump.'], ['Never, manual is safer', 'A person cannot hold a level for a whole shift. The loop can.'], ['Only after the next shutdown', 'The loop is healthy again. Use it.']], why: 'Hand a loop back when it has nothing to correct. Then nobody notices the change.' },
      ],
      run: [[260, 'sp FIC-505 6500', 'x']],
    },
    'nu-tube': {
      crew: [['cnd-tube', 1500]],
      calls: [
        { at: S => g('AI-407') > 0.12 && T() > 90, by: 240, q: 'AI-407 climbs: {AI-407} µS/cm. The vacuum and the off-gas flow are normal. What has happened?', o: ['River water leaks into the condensate', ['Air leaks into the condenser', 'Then FI-408 and PI-401 would rise.'], ['The filters let resin through', 'AI-407 sits in front of the filters.'], ['A fuel rod leaks', 'That shows as radiation, not as salt.']], why: 'Pure water hardly conducts. Salt does. Conductivity in the hotwell means that the river is coming in.' },
        { at: 360, by: 240, q: 'The crew can close off the half with the bad tube. What do they need from you?', o: ['Load down to 60 %, so that one half can carry it', ['The turbine off the grid', 'The other half works at reduced load. You can stay on.'], ['More cooling water', 'The other side of the leak. More pressure there means more river water in.'], ['The filters out of service', 'They are the only thing that protects the reactor now.']], why: 'Half the tubes condense half the steam. Do it before they close the valves, or the vacuum goes.' },
        { at: S => T() > 1510, by: 300, q: 'The bad half is closed and AI-407 falls. Why not back to 100 %?', o: ['One half of the condenser cannot hold the vacuum at full load', ['The filters are used up', 'They were loaded a little, and fresh ones can be put in at any load.'], ['The reactor water is spoiled for good', 'The clean-up system takes the rest out in hours.'], ['The licence forbids it', 'It is a matter of steam and cold tubes.']], why: 'The tube gets plugged tomorrow. Tonight 60 % is a good result.' },
      ],
      run: [[200, 'sp JIC-101 80', 'x']],
    },
  };
  const add = [
    {
      id: 'nu-night', unit: 'ov', level: 3, limit: 90 * 60, title: 'Night shift: three things in a row',
      brief: 'A cold night at full power, and the grid needs every megawatt. The plant is about to give you three problems, one after the other, and each one makes the next a little harder. Nothing here needs a scram. Hold the plant together and hand it over at the end.',
      opts: { settle: 400 }, crew: [['cnd-clean', 2400]], man: [],
      events: [[60, () => fault('cnd', 'cnd-cw')], [900, () => fault('fw', 'fw-heater')], [1800, () => fault('fw', 'fw-pumpa')]],
      obj: [
        { k: 'keep', t: 'No reactor scram', f: () => !rx().scram, why: 'Each of the three can be handled on the run. A scram on the coldest night leaves 1,100 MW missing.' },
        { k: 'keep', t: 'Condenser pressure below 180 mbar', f: () => g('PI-401') < 180, why: 'The turbine trips at 250.' },
        { k: 'keep', t: 'Reactor power below 104 %', f: () => g('NI-101') < 104, why: 'Cold feedwater pushes the power up when you are busy elsewhere.' },
        { k: 'keep', t: 'Reactor level above −50 cm', f: () => g('LI-202') > -50, why: 'The scram waits at −60.' },
        { k: 'end', t: 'Output above 600 MW and level within ±15 cm', f: () => g('JI-301') > 600 && Math.abs(g('LI-202')) < 15, why: 'Three machines down, and the plant still delivers.' },
      ],
      calls: [
        { at: 75, by: 150, q: 'One of three cooling water pumps is out. What will you see on the board, and when?', o: ['PI-401 rises within a few minutes, so lower the load a little now', ['The reactor level falls at once', 'The water balance has not changed.'], ['Nothing, two pumps are enough', 'They move about 70 % of the water. That is enough for about 85 % load.'], ['The reactor scrams', 'Only if you let the vacuum go to 250 mbar.']], why: 'Less cold water, warmer condenser, poorer vacuum. It is slow, so your move can be small and early.' },
        { at: 1000, by: 200, q: 'Now TI-504 falls: a feedwater heater is lost. JIC-101 holds the power by taking flow away. What do you do?', o: ['Lower the power setpoint, so flow and power come down together', ['Nothing, the controller has it', 'It holds the power by giving up flow. Same power on less flow costs boiling margin.'], ['Pull the rods', 'Cold water already adds power.'], ['Raise the level setpoint', 'More cold water in, more power.']], why: 'A controller that hides a problem still pays for it somewhere. Look at XI-112 and FI-105.' },
        { at: 1812, by: 75, q: 'Feed pump A trips while you run at {NI-101} %. What now?', o: ['Power to about 62 % at once: one pump cannot feed more', ['Restart it', 'The trip has a cause, and it is not gone.'], ['Start the motor-driven start-up pump and stay where you are', 'It gives a tenth of what is missing.'], ['Scram, three problems are too many', 'You came down for the first two. This one is easier now.']], why: 'Because you were already lower, the level falls more slowly. That is what the early moves were for.' },
        { at: 2500, by: 400, q: 'All three are stable. What do you write first in the handover?', o: ['What limits the plant now: one feed pump, so 65 %', ['The time of every alarm', 'The log has that. The next shift needs to know what it may do.'], ['Who was on shift', 'True, and no help at three in the morning.'], ['That all went well', 'It tells them nothing about the plant.']], why: 'The next operator needs three things: what is out, what the limit is, and what will come next.' },
      ],
      hint: 'JIC-101 is your lever for all three: about 88 % for the vacuum, 80 % for the cold water, 62 % for the feed pump.',
      run: [[110, 'sp JIC-101 90', 'Two pumps cool less: ease the load before the vacuum shows it.'], [980, 'sp JIC-101 80', 'Cold feedwater: power and flow down together.'], [1804, 'sp JIC-101 62', 'One feed pump: down to what it can feed.']],
    },
  ];
  return { on, add };
})();
