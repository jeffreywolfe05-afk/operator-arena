/* Cape Harrow Nuclear: what stands where in 3D (drawn by ../engine/plant3d-equip.js) and the map settings. */
(() => {
  const M = {
    rx: [{ id: 'RPV', t: 'bld', nk: 'rb', x: -107, z: -82, w: 46, d: 46, h: 58, label: 'Reactor building', tags: ['NI-101', 'JI-108', 'TI-111'], sel: { k: 'ctl', id: 'JIC-101' } },
      { id: 'CRD', t: 'bld', nk: 'crd', x: -122, z: -49, w: 14, d: 9, h: 5, label: 'Control rod drive water units', tags: ['ZI-104'], sel: { k: 'ctl', id: 'ZIC-104' } }],
    vsl: [{ id: 'MSL', t: 'bld', nk: 'msl', x: -76, z: -75.9, w: 16, d: 15.4, h: 13, label: 'Main steam lines and isolation valves', tags: ['PI-201', 'FI-204', 'RI-209'], sel: { k: 'ctl', id: 'PIC-201' } },
      { id: 'SRV', t: 'bld', nk: 'srv', x: -75, z: -59, w: 11, d: 8, h: 9, label: 'Relief valves', tags: ['FI-207'], sel: { k: 'ctl', id: 'PIC-213' } }],
    tg: [{ id: 'TG-301', t: 'bld', nk: 'hall', x: -20, z: -84, w: 96, d: 42, h: 33, sx: -42, label: 'Turbine hall', tags: ['JI-301', 'SI-302', 'FI-303'], sel: { k: 'ctl', id: 'JIC-301' } },
      { id: 'GEN', t: 'bld', nk: 'gen', x: 8, z: -83, w: 16, d: 9, h: 10, bus: 44, label: 'Generator', tags: ['TI-311', 'XI-308'], sel: { k: 'ctl', id: 'TIC-311' } }],
    cnd: [{ id: 'COND', t: 'bld', nk: 'cond', x: -20, z: -84, w: 32, d: 18, h: 11, out: 100, label: 'Condenser', tags: ['PI-401', 'LI-402'], sel: { k: 'ctl', id: 'LIC-402' } },
      { id: 'CT-404A', t: 'bld', nk: 'ct', x: 128, z: -196, r: 40, w: 84, d: 84, h: 122, sd: 1, label: 'Cooling tower A', tags: ['TI-404', 'TI-405'] },
      { id: 'CT-404B', t: 'bld', nk: 'ct', x: 226, z: -204, r: 40, w: 84, d: 84, h: 122, sd: 1, label: 'Cooling tower B', tags: ['TI-405', 'TI-404'] },
      { id: 'CWP', t: 'bld', nk: 'cwp', x: 100, z: -110, w: 36, d: 20, h: 9, label: 'Cooling water pumps', tags: ['FI-403', 'LI-411'], sel: { k: 'ctl', id: 'LIC-411' } },
      { id: 'OFFG', t: 'bld', nk: 'offg', x: -118, z: -117, w: 20, d: 12, h: 9, label: 'Off-gas building', tags: ['RI-409', 'FI-408'], sel: { k: 'ctl', id: 'FIC-408' } }],
    fw: [{ id: 'CP', t: 'bld', nk: 'cp', x: -42, z: -36, w: 18, d: 11, h: 8, label: 'Condensate pumps', tags: ['FI-502', 'PI-501'] },
      { id: 'DEM', t: 'bld', nk: 'dem', x: -16, z: -36, w: 20, d: 14, h: 9, label: 'Condensate filters', tags: ['PDI-509'] },
      { id: 'HTR', t: 'bld', nk: 'htr', x: 14, z: -36, w: 30, d: 15, h: 10, label: 'Feedwater heaters', tags: ['TI-504', 'LI-508'], sel: { k: 'ctl', id: 'LIC-508' } },
      { id: 'FWP', t: 'bld', nk: 'turbo', x: 44, z: -36, w: 16, d: 16, h: 8, p: 'P-505A', p2: 'P-505B', label: 'Feed pumps with their own turbines', tags: ['FI-205', 'SI-505', 'SI-506'], sel: { k: 'ctl', id: 'FIC-505' } }],
    saf: [{ id: 'POOL', t: 'bld', nk: 'wet', x: -111, z: -28, w: 38, d: 19, h: 5, label: 'Pool under the reactor (shown beside it)', tags: ['TI-602', 'LI-601'], sel: { k: 'ctl', id: 'TIC-602' } },
      { id: 'RCIC', t: 'bld', nk: 'turbo', x: -83, z: -46, w: 13, d: 8, h: 6, s: .8, p: 'P-606', label: 'Small steam-driven pump (RCIC)', tags: ['FI-606'], sel: { k: 'ctl', id: 'FIC-606' } },
      { id: 'HPCI', t: 'bld', nk: 'turbo', x: -66, z: -46, w: 15, d: 8, h: 7, s: .95, p: 'P-607', label: 'Large steam-driven pump (HPCI)', tags: ['FI-607'], sel: { k: 'ctl', id: 'FIC-607' } },
      { id: 'RHR', t: 'bld', nk: 'rhr', x: -76, z: -28, w: 20, d: 22, h: 9, p: 'P-608A', p2: 'P-608B', label: 'Low-pressure pumps and pool coolers', tags: ['FI-608', 'JI-609'] },
      { id: 'SLC', t: 'tank', x: -103, z: -48, r: 2.6, h: 6.5, label: 'Boron tank', tags: ['AI-116'] }, { id: 'CST', t: 'tank', x: -164, z: -34, r: 9, h: 14, label: 'Condensate storage tank', tags: ['LI-605'] }],
    pwr: [{ id: 'SWYD', t: 'bld', nk: 'yard', x: 116, z: -46, w: 84, d: 52, h: 18, label: 'Switchyard, 345 kV', tags: ['XI-702', 'JI-701'] },
      { id: 'DG-A', t: 'bld', nk: 'dg', x: 82, z: 24, w: 24, d: 15, h: 9, p: 'G-705A', label: 'Diesel generator A', tags: ['JI-705', 'XI-703'] }, { id: 'DG-B', t: 'bld', nk: 'dg', x: 116, z: 24, w: 24, d: 15, h: 9, p: 'G-705B', label: 'Diesel generator B', tags: ['JI-706', 'XI-704'] },
      { id: 'BAT', t: 'bld', nk: 'bat', x: 144, z: 24, w: 16, d: 12, h: 7, label: 'Battery rooms', tags: ['XI-708'] }, { id: 'CCW', t: 'pump', x: 144, z: 46, p: 'P-710A', p2: 'P-710B', label: 'Closed cooling water', tags: ['TI-710'], sel: { k: 'ctl', id: 'TIC-710' } },
      { id: 'SWP', t: 'bld', nk: 'swi', x: 116, z: 194, w: 34, d: 18, h: 9, p: 'P-709A', p2: 'P-709B', label: 'River water intake, service water pumps', tags: ['FI-709'] },
      { id: 'SFP', t: 'bld', nk: 'sfp', x: -172, z: -76, w: 34, d: 34, h: 26, label: 'Spent fuel pool building', tags: ['TI-711', 'LI-712'], sel: { k: 'ctl', id: 'TIC-711' } }],
  };
  const PADS = { rx: [-108, -78, 54, 74], vsl: [-76, -68, 18, 36], tg: [-12, -84, 116, 48], cnd: [172, -184, 210, 170], fw: [4, -36, 116, 34], saf: [-92, -36, 66, 42], pwr: [118, -8, 100, 132] };
  const VIEW = { tg: { yaw: -.12, phone: .1, fix: 1 }, vsl: { yaw: .1, phone: .1, fix: 1 }, fw: { phone: .5, fix: 1 }, rx: { phone: -.1, fix: 1 } }; // where to stand so that nothing is in the way
  for (const u of PL.UNITS) { u.m = M[u.id] || []; u.pad = PADS[u.id]; u.view3 = VIEW[u.id]; }
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -14, z: 24, w: 34, d: 18, h: 12, col: 0xe7e3d8, label: 'Control building' };
  PL.MAP = {
    still: ['Oil tank', 'Dryers'], // they belong to the turbine but do not trip with it
    libFirst: ['Reactor', 'Turbine and condenser', 'Emergency systems'],
    id: 'nuc', name: 'Cape Harrow Nuclear', site: 'land', allUnit: 'pwr',
    history: {
      steps: [{ bump: ['LIC-402', 3] }, { bump: ['TIC-710', 1], wait: 260 }, { undo: true, wait: 400 }],
      log: [[-1100, 'op', 'Night shift: full power, 1,100 MW, day 212 of the run'], [-800, 'op', 'Night shift: monthly start test of diesel A passed, 9.1 seconds to full voltage'], [-300, 'radio', 'Grid control: expect a load change request this morning']],
    },
    ovsum: [['JI-301', 'Power to the grid'], ['NI-101', 'Reactor power'], ['LI-202', 'Reactor level'], ['PI-401', 'Condenser vacuum']],
    ovpens: ['NI-101', 'JI-301', 'PI-201', 'LI-202', 'FI-205', 'PI-401', 'TI-602'],
    ovlabel: { 'NI-101': 'Reactor power', 'JI-301': 'Power to the grid', 'PI-201': 'Reactor pressure', 'LI-202': 'Reactor level', 'FI-204': 'Main steam', 'FI-205': 'Feedwater', 'PI-401': 'Condenser pressure', 'TI-602': 'Pool temperature', 'XI-702': 'Grid voltage', 'TI-404': 'Water to condenser', 'PI-503': 'Pump suction', 'TI-504': 'Water to reactor', 'PI-511': 'Pump discharge', 'PI-603': 'Containment', 'FI-606': 'Steam-driven pump', 'XI-112': 'Boiling margin', 'RI-409': 'Off-gas radiation', 'PDI-509': 'Condensate filters' },
    tdef: { charts: [['NI-101', 'FI-105', 'ZI-104', 'XI-113'], ['PI-201', 'LI-202', 'FI-204', 'FI-205'], ['JI-301', 'FI-303', 'PI-401', 'XI-306'], ['TI-504', 'FI-502', 'PI-503', 'SI-505'], ['TI-602', 'PI-603', 'FI-606', 'FI-607'], ['XI-702', 'JI-705', 'JI-706', 'TI-710']], stars: ['NI-101', 'LI-202', 'JI-301'] },
  };
})();
