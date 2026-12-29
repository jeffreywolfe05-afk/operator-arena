/* "Watch it happen in 3D": the content of the six films (engine/watch.js plays them). Words are those of incident/cases.js.
   Nothing here is timed. A scene starts when the simulator reports its event:
     on: 'fault'            the moment the fault is put in
     on: /words/            an alarm or a trip with these words in its description
     on: [tag, '<' or '>', value, 'trip']   a reading past a value; with 'trip', looked at only after the trip
   look: machines to frame (ids from PL.UNITS[].m), tag: the ones to name (default: all of look), read: live readings.
   A scene whose event never comes is left out. open: machines that fill the opening picture (default: all of the film). zoom above 1 stands closer; pitch, yaw: only where the automatic choice is not good enough. */
window.WATCH = {
  scrubber: { m: 'off', plant: 'Skerry Deep Alpha', title: 'The compressor that quit', fault: ['gas', 'gas-scrub'], trip: /compressor.*tripped/i, play: ['of-scrub', 'Twenty minutes to a compressor trip'], mark: 'D-508', open: ['DF', 'WH', 'K-501', 'LQ', 'V-601'],
    tell: 'A level that climbs in a straight line means something goes in and nothing comes out. Look at the drain first.',
    scenes: [
      { on: 'fault', look: ['D-508'], read: [['LI-508', 'Scrubber level']], cap: 'Sand jams drain valve LV-508 almost shut. No alarm watches the valve itself.' },
      { on: /Suction scrubber level H /, look: ['D-508'], read: [['LI-508', 'Scrubber level']], cap: 'The scrubber passes 60 %. First alarm.' },
      { on: /Suction scrubber level HH/, look: ['D-508', 'K-501'], zoom: .9, read: [['LI-508', 'Scrubber level'], ['SI-501', 'Compressor speed']], cap: '80 %. Liquid is getting close to the gas outlet.' },
      { on: 'trip', look: ['K-501'], read: [['SI-501', 'Compressor speed'], ['LI-508', 'Scrubber level']], cap: 'The trip fires before liquid can reach the spinning wheels.' },
      { on: ['FI-FLR', '>', .3, 'trip'], look: ['FLARE'], read: [['FI-FLR', 'Gas to the flare'], ['PI-401', 'Separator pressure']], cap: 'With no compressor, pressure builds until the gas goes to the flare and burns.' },
    ] },
  boiler: { m: 'portline', plant: 'Portline', title: 'Four minutes to a blackout', fault: ['utl', 'utl-vane'], trip: /generator tripped/i, play: ['pl-steam', 'Not enough steam for everyone'], mark: 'B-501',
    tell: 'When pressure falls, ask what the fire is doing. Low flue gas oxygen says the fuel arrived and the air did not.',
    scenes: [
      { on: 'fault', look: ['B-501'], read: [['PI-502', 'Steam pressure'], ['AI-511', 'Flue gas oxygen']], cap: 'Users ask for more steam just as the fan’s air vanes seize.' },
      { on: /oxygen below/, look: ['B-501', 'STK'], read: [['AI-511', 'Flue gas oxygen'], ['PI-502', 'Steam pressure']], cap: 'More fuel, same air. Flue gas oxygen drops under 1 % and the boiler cuts its own fuel back.' },
      { on: /header pressure L /, look: ['B-501', 'TG-501'], read: [['PI-502', 'Steam pressure'], ['FI-507', 'Steam to the turbine']], cap: 'Less fire, more demand. The steam header passes 34 barg.' },
      { on: 'trip', look: ['TG-501'], read: [['JI-508', 'Generator output'], ['PI-502', 'Steam pressure']], cap: 'Low-low steam pressure takes the turbine off line.' },
      { on: /Grid import H/, look: ['B-501', 'STK', 'TG-501', 'P-504'], tag: ['TG-501'], zoom: 1.25, read: [['JI-510', 'Power from the grid'], ['JI-508', 'Generator output']], cap: 'The turbine generator is out. The site buys all its power from the grid.' },
    ] },
  vacuum: { m: 'nuc', plant: 'Cape Harrow Nuclear', title: 'Full power to zero', fault: ['cnd', 'cnd-air'], trip: /Turbine trip/, play: ['nu-vac', 'The vacuum is slipping'], mark: 'COND',
    tell: 'Poor vacuum usually means less cooling, hotter cooling water or more air. Rule out two and look hard at the third.',
    scenes: [
      { on: 'fault', look: ['TG-301'], tag: ['COND'], yaw: 5.76, pitch: .36, zoom: 1.3, read: [['PI-401', 'Condenser pressure'], ['FI-408', 'Air pulled out']], cap: 'Air starts to leak in. The turbine exhausts into a vacuum, so nothing comes out for anyone to see.' },
      { on: /Off-gas flow H/, look: ['OFFG'], read: [['FI-408', 'Air pulled out'], ['PI-401', 'Condenser pressure']], cap: 'The ejectors pull three times the usual air. This is the first clue.' },
      { on: /Condenser pressure H 110/, look: ['TG-301'], tag: ['COND'], yaw: .15, pitch: .42, zoom: 1.3, read: [['PI-401', 'Condenser pressure'], ['JI-301', 'Generator output']], cap: 'They cannot keep up. Vacuum alarm, and megawatts slip away.' },
      { on: 'trip', look: ['TG-301', 'GEN'], read: [['PI-401', 'Condenser pressure'], ['JI-301', 'Generator output']], cap: 'At 250 mbar the turbine trips, and the reactor scrams with it.' },
      { on: ['JI-108', '<', 400, 'trip'], look: ['RPV'], read: [['NI-101', 'Reactor power'], ['ZI-104', 'Control rods out']], cap: 'The control rods are in and the power is gone. The reactor itself did nothing wrong.' },
    ] },
  pinhole: { m: 'h2', plant: 'Saltmarsh Hydrogen Hub', title: 'Hydrogen in the wrong pipe', fault: ['pem', 'pem-pin'], trip: /PEM electrolyser tripped/, play: ['h2-pinhole', 'Emergency: hydrogen in the oxygen'], mark: 'S-PEM', open: ['S-PEM', 'S-AWE', 'D-210'],
    tell: 'When two units share a header, compare them. The one that stays flat is telling you where not to look.',
    scenes: [
      { on: 'fault', look: ['S-PEM'], read: [['AI-206', 'H₂ in PEM oxygen'], ['XI-213', 'Cell voltage gap']], cap: 'One membrane opens a pinhole. Hydrogen crosses to the oxygen side.' },
      { on: /oxygen header H/, look: ['S-PEM', 'S-AWE'], read: [['AI-719', 'H₂ in the header'], ['AI-307', 'H₂ from alkaline']], cap: 'The shared oxygen header gets the first alarm, but two units feed it.' },
      { on: /Cell voltage/, look: ['S-PEM'], read: [['XI-213', 'Cell voltage gap'], ['AI-307', 'H₂ from alkaline']], cap: 'One cell drifts away from the rest. That points to the stack.' },
      { on: /Hydrogen in oxygen H /, look: ['D-210'], read: [['AI-206', 'H₂ in PEM oxygen']], cap: 'Hydrogen in the PEM oxygen passes 1 %.' },
      { on: /Oxygen compressor tripped/, look: ['K-720'], read: [['FI-720', 'O₂ compressed'], ['AI-719', 'H₂ in the header']], cap: 'The oxygen compressor quits to protect itself.' },
      { on: 'trip', look: ['TR-111'], read: [['AI-206', 'H₂ in PEM oxygen'], ['JI-203', 'PEM power']], cap: 'At 2 % the rectifiers block and the stack goes dark.' },
      { on: ['JI-203', '<', 1, 'trip'], look: ['S-PEM'], read: [['JI-203', 'PEM power'], ['AI-206', 'H₂ in PEM oxygen']], cap: 'At four percent that mixture can burn. It stopped at two.' },
    ] },
  icebox: { m: 'lng', plant: 'Kestrel Bay LNG', title: 'Ice in the cold box', fault: ['agr', 'agr-tv213'], trip: /Liquefaction train tripped/, play: ['foaming', 'Amine foaming'], mark: 'C-201',
    tell: 'Work upstream. The unit that trips is often the last one to hear about the problem.',
    scenes: [
      { on: 'fault', look: ['C-201', 'P-203'], read: [['TDI-213', 'Amine above gas']], cap: 'Bypass valve TV-213 sticks shut. All the amine goes through the cooler.' },
      { on: ['TDI-213', '<', 0], look: ['C-201'], read: [['TDI-213', 'Amine above gas']], cap: 'The amine is now colder than the gas, so heavy ends condense in it.' },
      { on: /Absorber pressure drop H 0/, look: ['C-201'], read: [['PDI-204', 'Absorber drop'], ['AI-202', 'CO₂ in the gas']], cap: 'Condensate makes the amine foam. The absorber’s pressure drop climbs.' },
      { on: /CO₂ in treated gas H 50/, look: ['D-209'], read: [['AI-202', 'CO₂ in the gas'], ['PDI-307', 'Cold box drop']], cap: 'Foam cleans gas badly. CO₂ slips through.' },
      { on: /Cold box pressure drop H 1/, look: ['E-305'], read: [['PDI-307', 'Cold box drop'], ['AI-202', 'CO₂ in the gas']], cap: 'CO₂ freezes in the cold box, layer by layer.' },
      { on: 'trip', look: ['E-305'], read: [['PDI-307', 'Cold box drop'], ['FI-306', 'LNG to the tanks']], cap: 'The box is blocked. The train trips, two units away from the valve that caused it.' },
      { on: ['FI-FLR', '>', 10, 'trip'], look: ['FLARE'], read: [['FI-FLR', 'Gas to the flare'], ['FI-306', 'LNG to the tanks']], cap: 'No LNG is made now. Gas goes to the flare instead.' },
    ] },
  oxygen: { m: 'chem', plant: 'Halden Chemicals', title: 'The flow that looked fine', fault: ['mix', 'mix-ftx'], trip: /EO reactor tripped/, play: ['ch-ftx', 'The oxygen meter that lied'], mark: 'MX-101',
    tell: 'A number on its setpoint is not proof. When one gauge disagrees with two others, check the one the controller believes.',
    scenes: [
      { on: 'fault', look: ['MX-101'], read: [['FI-102', 'Oxygen flow, as read'], ['PDI-113', 'Nozzle drop']], cap: 'The oxygen meter starts to read low. The controller sees too little flow, opens the valve and is happy again.' },
      { on: /Flammability margin.* L 0/, look: ['F-102'], read: [['FI-102', 'Oxygen flow, as read'], ['XI-109', 'Safety margin']], cap: 'More real oxygen, same number on the screen. The safety margin shrinks.' },
      { on: /Oxygen in the reactor feed H 8/, look: ['R-201'], read: [['AI-105', 'Oxygen in the feed'], ['FI-102', 'Oxygen flow, as read']], cap: 'An analyser disagrees with the flow meter.' },
      { on: /Oxygen in the reactor feed HH/, look: ['MX-101'], read: [['AI-105', 'Oxygen in the feed'], ['FI-102', 'Oxygen flow, as read']], cap: 'It is still climbing. The flow reading still sits on its setpoint.' },
      { on: 'trip', look: ['R-201'], read: [['AI-105', 'Oxygen in the feed'], ['FI-102', 'Oxygen flow, as read']], cap: 'Three independent analysers vote. Two agree, and the oxygen shuts off.' },
      { on: ['FI-102', '<', 1, 'trip'], look: ['MX-101'], read: [['FI-102', 'Oxygen flow, as read'], ['PDI-113', 'Nozzle drop']], cap: 'The oxygen is off. The mixture stayed just short of the flammable limit.' },
    ] },
};
