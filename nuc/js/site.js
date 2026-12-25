/* Cape Harrow Nuclear: what stands where in 3D (drawn by ../engine/plant3d-equip.js) and the map settings. */
(() => {
  const M = {
    rx: [{ id: 'RPV', t: 'bld', x: -60, z: -10, w: 44, d: 44, h: 46, col: 0xd9dde2, label: 'Reactor building', tags: ['NI-101', 'JI-108', 'TI-111'], sel: { k: 'ctl', id: 'JIC-101' } }, { id: 'CRD', t: 'bld', x: -92, z: -10, w: 12, d: 10, h: 6, label: 'Control rod drive water units', tags: ['ZI-104'] }],
    vsl: [{ id: 'MSL', t: 'bld', x: -30, z: 20, w: 10, d: 8, h: 6, label: 'Main steam lines', tags: ['PI-201', 'FI-204'] }, { id: 'SRV', t: 'bld', x: -40, z: 34, w: 8, d: 8, h: 5, label: 'Relief valves', tags: ['FI-207'] }],
    tg: [{ id: 'TG-301', t: 'bld', x: 30, z: 0, w: 80, d: 34, h: 24, col: 0xcfd6de, label: 'Turbine hall', tags: ['JI-301', 'SI-302'] }, { id: 'GEN', t: 'bld', x: 78, z: 0, w: 12, d: 12, h: 10, label: 'Generator', tags: ['JI-301', 'TI-311'] }],
    cnd: [{ id: 'COND', t: 'bld', x: 30, z: -26, w: 40, d: 10, h: 8, label: 'Condenser', tags: ['PI-401', 'LI-402'] }, { id: 'CT-404A', t: 'tank', x: 150, z: -80, r: 26, h: 60, label: 'Cooling tower A', tags: ['TI-404'] }, { id: 'CT-404B', t: 'tank', x: 215, z: -80, r: 26, h: 60, label: 'Cooling tower B', tags: ['TI-405'] }, { id: 'CWP', t: 'bld', x: 120, z: -40, w: 20, d: 10, h: 6, label: 'Cooling water pumps', tags: ['FI-403'] }, { id: 'OFFG', t: 'bld', x: -6, z: -40, w: 12, d: 10, h: 6, label: 'Off-gas building', tags: ['RI-409'] }],
    fw: [{ id: 'CP', t: 'pump', x: 60, z: -30, p: 'P-501A', p2: 'P-501B', label: 'Condensate pumps', tags: ['FI-502'] }, { id: 'DEM', t: 'bld', x: 74, z: -44, w: 16, d: 10, h: 8, label: 'Condensate filters', tags: ['PDI-509'] }, { id: 'HTR', t: 'bld', x: 44, z: -44, w: 18, d: 8, h: 6, label: 'Feedwater heaters', tags: ['TI-504'] }, { id: 'FWP', t: 'pump', x: 20, z: -44, p: 'P-505A', p2: 'P-505B', label: 'Feed pumps', tags: ['FI-205'] }],
    saf: [{ id: 'POOL', t: 'bld', x: -60, z: -40, w: 40, d: 8, h: 5, label: 'Suppression pool', tags: ['TI-602', 'LI-601'] }, { id: 'RCIC', t: 'pump', x: -88, z: -44, p: 'P-606', label: 'Small steam-driven pump (RCIC)', tags: ['FI-606'] }, { id: 'HPCI', t: 'pump', x: -88, z: -56, p: 'P-607', label: 'Large steam-driven pump (HPCI)', tags: ['FI-607'] }, { id: 'RHR', t: 'pump', x: -60, z: -58, p: 'P-608A', p2: 'P-608B', label: 'Low-pressure pumps and pool coolers', tags: ['FI-608', 'JI-609'] }, { id: 'SLC', t: 'tank', x: -108, z: -30, r: 3, h: 7, label: 'Boron tank', tags: ['AI-116'] }, { id: 'CST', t: 'tank', x: -120, z: -56, r: 9, h: 14, label: 'Condensate storage tank', tags: ['LI-605'] }],
    pwr: [{ id: 'SWYD', t: 'bld', x: 130, z: 60, w: 60, d: 40, h: 8, label: 'Switchyard', tags: ['XI-702', 'JI-701'] }, { id: 'DG-A', t: 'bld', x: -20, z: 60, w: 18, d: 12, h: 8, label: 'Diesel generator A', tags: ['JI-705'] }, { id: 'DG-B', t: 'bld', x: 4, z: 60, w: 18, d: 12, h: 8, label: 'Diesel generator B', tags: ['JI-706'] }, { id: 'BAT', t: 'bld', x: 26, z: 60, w: 12, d: 10, h: 6, label: 'Battery rooms', tags: ['XI-708'] }, { id: 'SWP', t: 'pump', x: 100, z: -90, p: 'P-709A', p2: 'P-709B', label: 'Service water pumps', tags: ['FI-709'] }, { id: 'CCW', t: 'pump', x: -44, z: 62, p: 'P-710A', p2: 'P-710B', label: 'Closed cooling water', tags: ['TI-710'] }, { id: 'SFP', t: 'bld', x: -96, z: 14, w: 22, d: 18, h: 16, label: 'Spent fuel pool building', tags: ['TI-711', 'LI-712'], sel: { k: 'ctl', id: 'TIC-711' } }],
  };
  for (const u of PL.UNITS) u.m = M[u.id] || [];
  PL.CTRL_ROOM = { id: 'CR', t: 'bld', x: -20, z: 34, w: 26, d: 16, h: 12, col: 0xe7e3d8, label: 'Control building' };
  PL.MAP = {
    id: 'nuc', name: 'Cape Harrow Nuclear', site: 'land', allUnit: 'pwr',
    cam: { tx: 20, tz: 0, ty: 14, dist: 420, pitch: 0.28, lift: 0.04, phone: { tx: 10, tz: 0, ty: 16, dist: 470, pitch: 0.3, lift: 0.03 } },
    history: {
      steps: [{ bump: ['LIC-402', 3] }, { bump: ['TIC-710', 1], wait: 260 }, { undo: true, wait: 400 }],
      log: [[-1100, 'op', 'Night shift: full power, 1,100 MW, day 212 of the run'], [-800, 'op', 'Night shift: monthly start test of diesel A passed, 9.1 seconds to full voltage'], [-300, 'radio', 'Grid control: expect a load change request this morning']],
    },
    ovsum: [['JI-301', 'Power to the grid'], ['NI-101', 'Reactor power'], ['LI-202', 'Reactor level'], ['PI-401', 'Condenser vacuum']],
    ovpens: ['NI-101', 'JI-301', 'PI-201', 'LI-202', 'FI-205', 'PI-401', 'TI-602'],
    ovlabel: { 'NI-101': 'Reactor power', 'JI-301': 'Power to the grid', 'PI-201': 'Reactor pressure', 'LI-202': 'Reactor level', 'FI-204': 'Main steam', 'FI-205': 'Feedwater', 'PI-401': 'Condenser pressure', 'TI-602': 'Pool temperature', 'XI-702': 'Grid voltage' },
    tdef: { charts: [['NI-101', 'FI-105', 'ZI-104', 'XI-113'], ['PI-201', 'LI-202', 'FI-204', 'FI-205'], ['JI-301', 'FI-303', 'PI-401', 'XI-306'], ['TI-504', 'FI-502', 'PI-503', 'SI-505'], ['TI-602', 'PI-603', 'FI-606', 'FI-607'], ['XI-702', 'JI-705', 'JI-706', 'TI-710']], stars: ['NI-101', 'LI-202', 'JI-301'] },
  };
})();
