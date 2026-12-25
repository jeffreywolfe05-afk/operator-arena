/* Portline equipment explorer, part 2: more process equipment and concept models.
   All procedural, built from named parts with an explode direction, like models.js. */
window.PortlineExtra = H => {
  const { T, PI, m, C, mesh, at, cyl, box, sph, tor, head, pipe, helix, flange, nozzle, make } = H;
  const steel = () => m(C.steel, { metalness: 0.8, roughness: 0.28 });
  const glass = c => m(c, { transparent: true, opacity: 0.35, roughness: 0.1 });
  const lathe = (pts, mt, seg = 40) => mesh(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg), mt);
  const ann = (ri, ro, t, mt) => { const g = mesh(new T.LatheGeometry([[ri, -t], [ro, -t], [ro, t], [ri, t], [ri, -t]].map(([a, b]) => new T.Vector2(a, b)), 48), mt); g.rotation.z = -PI / 2; return g; };
  const ring = (ri, ro, t, mt, x, y, z, ax = 'y') => { const g = mesh(new T.LatheGeometry([[ri, -t / 2], [ro, -t / 2], [ro, t / 2], [ri, t / 2], [ri, -t / 2]].map(([a, b]) => new T.Vector2(a, b)), 40), mt); at(g, x, y, z); if (ax === 'x') g.rotation.z = -PI / 2; if (ax === 'z') g.rotation.x = PI / 2; return g; };
  const bladeRow = (rh, rt, n, chord, twist, mt, hubMt) => { const g = new T.Group(); g.add(cyl('x', rh, rh, chord * 1.05, hubMt || mt, 0, 0, 0)); for (let b = 0; b < n; b++) { const a = b / n * 2 * PI, bl = box(chord, rt - rh + 0.04, 0.035, mt, 0, Math.cos(a) * (rt + rh) / 2, Math.sin(a) * (rt + rh) / 2); bl.rotation.x = -a; bl.rotation.y = twist; g.add(bl); } return g; };
  const X = {};

  // ===== Plate heat exchanger =====
  X.phe = () => {
    const k = make(), { part } = k;
    let p = part('Fixed frame plate', 'The heavy front plate. All four nozzles are on it, so the pipework never has to be touched to open the pack.', [-3.5, 0, 0]);
    p.add(box(0.5, 6, 3.4, m(C.blue), -3.2, 3.4, 0)); for (const [y, z] of [[5.3, 1], [5.3, -1], [1.5, 1], [1.5, -1]]) p.add(nozzle('x', 0.38, 1.2, m(C.steel), -3.45, y, z, -1));
    p = part('Plate pack', 'Dozens of thin corrugated stainless plates. Hot and cold fluids flow in alternate gaps, so each plate has hot on one side and cold on the other. The corrugations make the flow turbulent, which is why a plate exchanger is three to five times more efficient than a shell-and-tube of the same size.', [0, 0, 4.5]);
    for (let i = 0; i < 24; i++) { const pl = box(0.06, 5.2, 3, m(i % 2 ? 0xc9d2da : 0xaab6c2, { metalness: 0.7, roughness: 0.3 }), -2.6 + i * 0.22, 3.4, 0); p.add(pl); }
    p = part('Gaskets', 'Each plate carries a moulded gasket that steers one fluid into the gap and seals the other out. Gasket ageing is the usual cause of leaks and of the two fluids mixing.', [0, 3.2, 4.5]);
    for (let i = 0; i < 24; i += 3) { const g = tor(1.4, 0.04, m(0x1d1f22), -2.55 + i * 0.22, 3.4, 0, 'x'); g.scale.set(1, 1.8, 1); p.add(g); }
    p = part('Pressure plate', 'The movable plate. Tightening the tie bolts presses the pack between the two frame plates; the tightening length is measured, not guessed.', [3.5, 0, 0]);
    p.add(box(0.5, 6, 3.4, m(C.blue), 3, 3.4, 0));
    p = part('Tie bolts and carrying bars', 'Long bolts hold the pack together. The top carrying bar and bottom guide bar hang and align the plates so they can be slid apart for cleaning.', [0, 4, -4]);
    for (const [y, z] of [[6.2, 1.9], [6.2, -1.9], [0.6, 1.9], [0.6, -1.9]]) p.add(cyl('x', 0.1, 0.1, 7.6, steel(), 0.3, y, z)); p.add(box(9, 0.25, 0.4, steel(), 1.2, 6.55, 0)); p.add(box(0.4, 6.7, 0.5, m(C.blue), 5.6, 3.3, 0));
    k.flow([[-4.6, 5.3, 1], [-2.4, 5.3, 1], [-2.4, 1.5, 1], [2.2, 1.5, 1], [2.2, 5.3, 1]], C.red, 24, 0.18);
    k.flow([[-4.6, 1.5, -1], [-2.2, 1.5, -1], [-2.2, 5.3, -1], [2.4, 5.3, -1], [2.4, 1.5, -1]], C.water, 24, 0.18);
    return k;
  };

  // ===== Air-cooled exchanger (fin-fan) =====
  X.aircool = () => {
    const k = make(), { part } = k;
    let p = part('Steel structure', 'Air coolers sit high on the pipe rack so the fans can draw in clean air from below.', [0, -2.5, 0]);
    for (const x of [-4.6, 4.6]) for (const z of [-2.6, 2.6]) p.add(box(0.3, 5, 0.3, m(C.dark), x, 2.5, z)); p.add(box(9.6, 0.3, 5.6, m(C.dark), 0, 5, 0));
    p = part('Fans and drives', 'Large low-speed fans push air up through the bundle. Some have variable pitch blades or speed control: that, not a valve, is how the outlet temperature is controlled.', [0, -4.5, 0]);
    for (const x of [-2.3, 2.3]) { const f = new T.Group(); f.add(cyl('y', 0.3, 0.3, 0.4, m(C.dark), 0, 0, 0)); for (let b = 0; b < 4; b++) { const bl = box(2, 0.06, 0.45, m(C.grey), 1, 0, 0); const g = new T.Group(); g.add(bl); g.rotation.y = b * PI / 2; bl.rotation.x = 0.25; f.add(g); } f.position.set(x, 5.9, 0); p.add(f); k.spin(f, 'y', 5); p.add(cyl('y', 0.35, 0.35, 1.2, m(C.blue), x, 5.0, 0)); }
    p = part('Plenum', 'The sheet-metal box between fans and bundle that spreads the air evenly across the tubes.', [0, 0, 5]);
    for (const x of [-2.3, 2.3]) p.add(cyl('y', 2.2, 2.2, 0.8, m(C.grey, { side: T.DoubleSide }), x, 6.3, 0, { open: true })); p.add(box(9.6, 0.8, 0.08, m(C.grey), 0, 7.1, 2.6)); p.add(box(9.6, 0.8, 0.08, m(C.grey), 0, 7.1, -2.6));
    p = part('Finned tube bundle', 'Rows of tubes wrapped in aluminium fins. The fins multiply the outside surface, because air is a poor heat-transfer medium. Dirty or bent fins cost a lot of capacity in summer.', [0, 4, 0]);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) p.add(cyl('x', 0.16, 0.16, 9, m(C.copper), 0, 7.8 + r * 0.38, -2.2 + i * 0.4, { seg: 10 }));
    for (let i = 0; i < 28; i++) p.add(box(0.03, 1.6, 4.8, m(0xd8dde2, { metalness: 0.6 }), -4.2 + i * 0.31, 8.35, 0));
    p = part('Header boxes', 'Plug-type headers at each end distribute the process fluid into the tube passes. The plugs opposite each tube let each tube be cleaned or plugged.', [0, 4, -5]);
    p.add(box(0.8, 1.8, 5.2, m(C.grey), -4.9, 8.35, 0)); p.add(box(0.8, 1.8, 5.2, m(C.grey), 4.9, 8.35, 0)); p.add(nozzle('y', 0.4, 1, m(C.grey), -4.9, 9.25, 1.5)); p.add(nozzle('y', 0.4, 1, m(C.grey), -4.9, 9.25, -1.5));
    k.flow([[-3.6, 4.6, 0.6], [-3, 7.5, 0.4], [-2.6, 10, 0.2], [-2.2, 12, 0]], 0xcfe8ff, 16, 0.35, 0.09);
    k.flow([[1.8, 4.6, -0.6], [2.2, 7.5, -0.4], [2.5, 10, -0.2], [2.8, 12, 0]], 0xcfe8ff, 16, 0.35, 0.09);
    return k;
  };

  // ===== Cooling tower =====
  X.ctower = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Cold water basin', 'The concrete pond under the tower. Cooled water collects here and the circulation pumps take suction from it. Make-up water replaces what evaporates and what is blown down.', [0, -2, 0]);
    p.add(box(10, 1, 8, m(C.grey), 0, 0.5, 0)); p.add(box(9.4, 0.1, 7.4, m(C.water, { transparent: true, opacity: 0.8 }), 0, 0.95, 0));
    p = part('Casing', 'Fibreglass or concrete walls. Air enters through louvres at the bottom and leaves through the fan stack at the top.', [0, 0, -7]);
    p.add(box(10, 7, 0.12, m(0x8aa1b4), 0, 5, -4)); p.add(box(10, 7, 0.12, m(0x8aa1b4), 0, 5, 4)); p.add(box(0.12, 7, 8, m(0x8aa1b4), -5, 5, 0)); p.add(box(0.12, 7, 8, m(0x8aa1b4), 5, 5, 0));
    p = part('Air inlet louvres', 'Angled blades that let air in but keep water splashing out and sunlight off the basin (sunlight grows algae).', [0, 0, 6]);
    for (let i = 0; i < 6; i++) { const l = box(9.8, 0.06, 0.6, m(C.grey), 0, 1.4 + i * 0.32, 4.1); l.rotation.x = 0.6; p.add(l); }
    p = part('Fill', 'Corrugated plastic sheets that spread the hot water into thin films, so it meets as much air as possible. Most of the cooling is evaporation: about 1 % of the flow evaporates for every 6 °C of cooling.', [0, 0.5, 0]);
    for (let i = 0; i < 18; i++) p.add(box(9.6, 2.6, 0.05, m(0xe6edf2), 0, 4.2, -3.6 + i * 0.42));
    p = part('Water distribution', 'Hot return water is sprayed evenly over the fill from nozzles on a header. Blocked nozzles leave dry patches and the tower loses capacity.', [0, 3, 0]);
    p.add(cyl('x', 0.3, 0.3, 9.6, m(C.water), 0, 6.3, 0)); for (let i = 0; i < 5; i++) p.add(cyl('z', 0.14, 0.14, 7.4, m(C.water), -3.8 + i * 1.9, 6.3, 0));
    p = part('Drift eliminators', 'Wavy blades above the sprays that catch droplets before the air leaves, so the tower does not rain treated water on the plant.', [0, 5.5, 0]);
    for (let i = 0; i < 10; i++) { const d = box(9.6, 0.5, 0.05, m(0x9db3c4), 0, 7.3, -3.6 + i * 0.8); d.rotation.x = 0.4; p.add(d); }
    p = part('Fan and stack', 'An induced-draught fan pulls air up through the fill. The velocity-recovery stack lets the plume rise clear of the tower.', [0, 8.5, 0]);
    p.add(cyl('y', 3.2, 3.6, 2.2, m(0x8aa1b4, { side: T.DoubleSide, transparent: true, opacity: 0.45 }), 0, 9.6, 0, { open: true })); p.add(box(10, 0.15, 8, m(0x8aa1b4), 0, 8.5, 0));
    const fan = new T.Group(); for (let b = 0; b < 6; b++) { const g = new T.Group(); const bl = box(3, 0.08, 0.6, m(C.yellow), 1.5, 0, 0); bl.rotation.x = 0.3; g.add(bl); g.rotation.y = b * PI / 3; fan.add(g); } fan.add(cyl('y', 0.4, 0.4, 0.5, m(C.dark), 0, 0, 0)); fan.position.y = 9.2; p.add(fan); k.spin(fan, 'y', 4);
    for (let i = 0; i < 8; i++) for (const z of [-2.8, -1.2, 0.4, 2]) k.flow([[-4 + i * 1.15, 6.1, z], [-4 + i * 1.15, 1, z]], C.water, 5, 0.55, 0.07);
    k.flow([[0, 1.5, 4.6], [0, 3, 2], [0, 8, 0], [0, 12, 0]], 0xe8f2fa, 18, 0.3, 0.14);
    return k;
  };

  // ===== Fixed-bed reactor =====
  X.reactor = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    const inst = (geo, mt, n, fn) => { const im = new T.InstancedMesh(geo, mt, n), d = new T.Object3D(); for (let i = 0; i < n; i++) { fn(d, i); d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.castShadow = true; return im; };
    let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    let p = part('Reactor shell', 'A thick-walled pressure vessel, often with a stainless cladding inside. Hydroprocessing reactors run at 30 to 180 bar and 350 to 420 °C.', [0, 0, -6]);
    p.add(cyl('y', 2.2, 2.2, 12, m(C.grey), 0, 7, 0, { open: true })); p.add(head('y', 1, 2.2, m(C.grey), 0, 13, 0)); p.add(head('y', -1, 2.2, m(C.grey), 0, 1, 0)); p.add(cyl('y', 2.25, 2.25, 1.2, m(C.dark), 0, 0.2, 0, { open: true }));
    p.add(nozzle('y', 0.45, 1.2, m(C.grey), 0, 14.1, 0)); p.add(nozzle('y', 0.45, 1, m(C.grey), 0, -0.1, 0, -1));
    p = part('Inlet distributor tray', 'Spreads the gas and liquid evenly over the whole top bed. Bad distribution leaves part of the bed unused and creates hot spots.', [0, 4, 3]);
    p.add(cyl('y', 2.1, 2.1, 0.12, m(C.steel), 0, 12.2, 0)); for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI, r = i % 2 ? 1.4 : 0.7; p.add(cyl('y', 0.08, 0.08, 0.5, m(C.steel), Math.cos(a) * r, 12.45, Math.sin(a) * r, { seg: 8 })); }
    p = part('Catalyst beds', 'Two beds of extrudates (nickel-molybdenum or cobalt-molybdenum on alumina, the size of rice grains). Sulphur and nitrogen are stripped from the oil as it trickles down with hydrogen. The bed slowly loses activity, so operators raise the inlet temperature over the run.', [0, 0, 6]);
    const pel = new T.CylinderGeometry(0.06, 0.06, 0.26, 6);
    for (const [y0, y1] of [[8.3, 11.4], [3.7, 6.6]]) { p.add(cyl('y', 2.08, 2.08, y1 - y0, m(0x334238, { roughness: 0.95 }), 0, (y0 + y1) / 2, 0)); p.add(inst(pel, m(0x5d7a63, { roughness: 0.8 }), 700, d => { const a = rnd() * 2 * PI, r = Math.sqrt(rnd()) * 2.02; d.position.set(Math.cos(a) * r, y0 + rnd() * (y1 - y0), Math.sin(a) * r); d.rotation.set(rnd() * 3, rnd() * 3, 0); })); }
    p = part('Quench ring and mixing tray', 'Between the beds, cold hydrogen is sprayed in through a ring to absorb the heat of reaction. A mixing tray below evens out the temperature before the second bed. The quench valve is the operator\'s main handle on bed temperature.', [5, 0, 0]);
    p.add(tor(1.4, 0.1, m(C.blue), 0, 7.6, 0)); p.add(pipe([[1.4, 7.6, 0], [3.2, 7.6, 0], [3.2, 9.6, 0]], 0.13, m(C.blue))); p.add(cyl('y', 2.1, 2.1, 0.1, m(C.steel), 0, 7.05, 0)); p.add(cyl('y', 0.5, 0.5, 0.4, m(C.steel), 0, 7.25, 0));
    p = part('Inert ceramic balls', 'Layers of ceramic balls above and below each bed. They hold the catalyst in place, trap scale and help spread the flow.', [0, -3, 5]);
    const ball = new T.SphereGeometry(0.17, 8, 6);
    for (const [y0, n] of [[11.4, 160], [3.2, 180]]) p.add(inst(ball, m(0xe8e0d0), n, d => { const a = rnd() * 2 * PI, r = Math.sqrt(rnd()) * 1.95; d.position.set(Math.cos(a) * r, y0 + rnd() * 0.45, Math.sin(a) * r); }));
    p = part('Outlet collector', 'A screened basket over the outlet that lets product through and keeps the catalyst and balls in.', [0, -4, 0]);
    p.add(cyl('y', 0.8, 0.8, 1.6, m(C.steel, { transparent: true, opacity: 0.8 }), 0, 2.3, 0)); for (let i = 0; i < 6; i++) p.add(tor(0.8, 0.04, m(C.dark), 0, 1.7 + i * 0.25, 0));
    p = part('Multipoint thermocouples', 'Thermocouples at many depths in each bed. The reaction releases heat; a fast-rising bed temperature is the start of a runaway, and the answer is more quench or depressuring.', [4, 0, 4]);
    for (let i = 0; i < 6; i++) { const y = [4.2, 5.4, 6.3, 8.8, 10, 11][i]; p.add(cyl('x', 0.06, 0.06, 3.6, m(C.yellow), 0.6, y, 0.3)); p.add(box(0.4, 0.4, 0.4, m(C.blue), 2.6, y, 0.3)); }
    k.flow([[0, 15, 0], [0, 12.4, 0], [0.8, 10, 0.5], [-0.5, 8, -0.4], [0.4, 5, 0.3], [0, 2.3, 0], [0, -1, 0]], 0xffcf6a, 30, 0.12);
    k.flow([[3.2, 9.6, 0], [3.2, 7.6, 0], [1.4, 7.6, 0], [0, 7.4, 0]], 0x9fd0ff, 8, 0.25, 0.09);
    return k;
  };

  // ===== Reciprocating compressor =====
  X.recip = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Frame and crankcase', 'The cast frame holds the crankshaft bearings and the oil sump. Recips run slowly (300 to 1000 rpm) and push gas to very high pressure in steps.', [0, -2.5, 0], { cut: true });
    p.add(box(4, 3, 3.6, m(0x4f6f5a, { roughness: 0.6 }), 0, 1.5, 0)); p.add(box(4.6, 0.4, 4.2, m(C.dark), 0, 0.2, 0)); for (const z of [-1.81, 1.81]) { p.add(box(2.4, 1.4, 0.06, m(0x5d8169), 0, 1.8, z)); for (const [bx, by] of [[-1.1, 1.2], [1.1, 1.2], [-1.1, 2.4], [1.1, 2.4]]) p.add(cyl('z', 0.07, 0.07, 0.1, steel(), bx, by, z)); } p.add(cyl('y', 0.25, 0.25, 0.6, m(C.yellow), -1.4, 3.3, 1)); p.add(cyl('z', 1.3, 1.3, 0.35, m(C.dark), 0, 1.8, -2.4)); p.add(cyl('x', 0.9, 0.9, 2.2, m(C.blue), -3.4, 1.8, -2.4));
    p = part('Crankshaft', 'Turns the motor rotation into the to-and-fro stroke of the piston.', [0, 0, 5]);
    const crank = new T.Group(); crank.add(cyl('z', 0.3, 0.3, 4.4, steel(), 0, 0, 0)); crank.add(box(0.5, 1.4, 0.3, steel(), 0, 0.5, 0.4)); crank.add(cyl('z', 0.2, 0.2, 0.8, steel(), 0, 0.9, 0.4)); crank.position.y = 1.8; p.add(crank);
    p = part('Connecting rod and crosshead', 'The rod links crank to crosshead. The crosshead slides in a guide so the piston rod only moves in a straight line, which keeps the rod packing tight.', [0, 3, 4], { cut: false });
    const rod = box(3, 0.25, 0.25, steel(), 0, 0, 0); p.add(rod); const xh = box(0.8, 0.8, 0.8, m(C.grey), 0, 0, 0); p.add(xh); p.add(box(2.6, 0.12, 1.2, m(C.dark), 3.2, 1.3, 0)); p.add(box(2.6, 0.12, 1.2, m(C.dark), 3.2, 2.3, 0)); for (const z of [-0.6, 0.6]) p.add(box(2.6, 1.1, 0.08, m(C.grey, { transparent: true, opacity: 0.35 }), 3.2, 1.8, z));
    p = part('Distance piece and packing', 'The space between frame and cylinder. Rod packing rings seal the piston rod; vent and purge connections stop process gas reaching the crankcase.', [0, 4.5, 0]);
    p.add(box(2.4, 1.6, 1.6, m(C.grey, { transparent: true, opacity: 0.5 }), 4.2, 1.8, 0));
    p = part('Cylinder', 'Double-acting: the piston compresses gas on both strokes. Cylinders are cooled by water jackets because compression heats the gas strongly.', [3, 0, -5], { cut: true });
    p.add(cyl('x', 1.6, 1.6, 3.6, m(C.blue), 7.2, 1.8, 0, { open: true })); p.add(cyl('x', 1.7, 1.7, 0.3, m(C.blue), 5.4, 1.8, 0)); p.add(cyl('x', 1.7, 1.7, 0.3, m(C.blue), 9, 1.8, 0));
    p = part('Piston and rings', 'Piston rings seal against the cylinder wall. Wear lets gas slip back and the stage loses capacity; discharge temperature creeping up is the clue.', [3, 3, 3]);
    const pis = new T.Group(); pis.add(cyl('x', 1.45, 1.45, 0.7, m(0xd9a441, { metalness: 0.7, roughness: 0.3 }), 0, 0, 0)); pis.add(tor(1.45, 0.05, m(C.dark), 0.15, 0, 0, 'x')); pis.add(tor(1.45, 0.05, m(C.dark), -0.15, 0, 0, 'x')); pis.add(cyl('x', 0.14, 0.14, 3, steel(), -1.8, 0, 0)); pis.position.y = 1.8; p.add(pis);
    p = part('Suction and discharge valves', 'Spring-loaded plate valves that open by pressure difference, letting gas in on the suction stroke and out on the discharge stroke. A broken valve plate is the most common recip failure.', [0, 5, -3]);
    for (const x of [6.1, 8.3]) for (const z of [-1.1, 1.1]) { const vc = new T.Group(); vc.add(cyl('z', 0.42, 0.42, 0.7, m(C.blue), 0, 0, 0)); vc.add(flange('z', 0.6, m(C.dark), 0, 0, z > 0 ? 0.4 : -0.4)); vc.position.set(x, 1.8 + (x < 7 ? 0.55 : -0.55), z * 1.25); p.add(vc); }
    p.add(nozzle('y', 0.5, 1.2, m(C.blue), 7.2, 3.4, 0)); p.add(nozzle('y', 0.45, 1, m(C.blue), 7.2, 0.2, 0, -1));
    k.anims.push(t => { const a = t * 4, r = 0.9, L = 3, cx = Math.cos(a) * r, cy = Math.sin(a) * r; crank.rotation.z = a; const xs = cx + Math.sqrt(L * L - cy * cy); xh.position.set(xs + 0.5, 1.8, 0); rod.position.set((cx + xs) / 2, 1.8 + cy / 2, 0); rod.rotation.z = Math.atan2(-cy, xs - cx); pis.position.x = 5.6 + (xs - 2.1) * 1.0; });
    return k;
  };

  // ===== Steam turbine =====
  X.sturb = () => {
    const k = make(), { part } = k; k.cutDefault = true; k.yaw = 0.28;
    let p = part('Turbine casing', 'Horizontally split like a compressor. Steam enters at one end at high pressure and leaves at the other at low pressure, having given up its energy to the rotor.', [0, 0, -6]);
    { const cs = lathe([[1.6, -4], [1.7, -1], [2.4, 2], [2.6, 4]], m(C.grey, { side: T.DoubleSide })); cs.rotation.z = -PI / 2; cs.position.set(0, 3, 0); p.add(cs); }
    p = part('Rotor and blade rows', 'Each row of moving blades follows a row of fixed nozzles. The blades get longer toward the exhaust because the steam expands as its pressure falls. Wet steam at the last rows erodes the blade tips.', [0, 0, 6]);
    const rot = new T.Group(); rot.add(cyl('x', 0.35, 0.35, 11, steel(), 0, 0, 0));
    const gold = m(0xd9c27a, { metalness: 0.75, roughness: 0.32, side: T.DoubleSide });
    for (let i = 0; i < 7; i++) { const rt = 1.0 + i * 0.2, g = bladeRow(0.72, rt, 52, 0.3, 0.3, gold, steel()); g.add(cyl('x', 0.72, 0.72, 0.16, m(0x8e99a5, { metalness: 0.7 }), 0, 0, 0)); g.add(ann(rt, rt + 0.1, 0.17, m(0xbfa75e, { metalness: 0.7, side: T.DoubleSide }))); g.position.x = -3 + i * 1; rot.add(g); }
    rot.position.y = 3; p.add(rot); k.spin(rot, 'x', 8);
    p = part('Fixed nozzle rows (diaphragms)', 'Rows of fixed blades held in the casing, one in front of each moving row. They turn and speed up the steam so it hits the moving blades at the right angle. They do not turn: watch them stay still while the rotor spins.', [0, 5, 0], { cut: true });
    const rc = x => (x < -1 ? 1.6 + (x + 4) / 3 * 0.1 : x < 2 ? 1.7 + (x + 1) / 3 * 0.7 : 2.4 + (x - 2) / 2 * 0.2) - 0.05;
    for (let i = 0; i < 7; i++) { const x = -3.5 + i * 1, r = 1.0 + i * 0.2, gm = m(0x5f6a76, { metalness: 0.6, roughness: 0.4, side: T.DoubleSide }); const g = new T.Group(); const o = ann(r + 0.02, Math.max(r + 0.12, rc(x)), 0.09, gm); g.add(o); const inr = ann(0.4, 0.66, 0.09, gm); g.add(inr); for (let b = 0; b < 30; b++) { const a = b / 30 * 2 * PI, bl = box(0.26, r - 0.62, 0.035, gm, 0, Math.cos(a) * (r + 0.66) / 2, Math.sin(a) * (r + 0.66) / 2); bl.rotation.x = -a; bl.rotation.y = -0.6; g.add(bl); } g.position.set(x, 3, 0); p.add(g); }
    p = part('Governor and trip valves', 'The emergency trip valve slams shut on overspeed or a trip signal. The governor valves then throttle the steam to hold speed or power.', [-4, 3, 0]);
    p.add(cyl('y', 0.6, 0.6, 1.6, m(C.red), -4.8, 5.4, 0)); p.add(cyl('y', 0.35, 0.35, 1.4, m(C.dark), -4.8, 6.8, 0)); p.add(pipe([[-4.8, 4.6, 0], [-4.8, 4.2, 0], [-4, 4.2, 0]], 0.35, m(C.red)));
    p = part('Bearings and overspeed trip', 'Journal bearings at each end, a thrust bearing to hold the rotor axially, and an overspeed trip: if the rotor reaches about 110 % speed the steam is cut off.', [4, 0, 4]);
    for (const x of [-5.4, 5.4]) { p.add(box(1.1, 2.4, 1.8, m(C.blue), x, 1.8, 0)); p.add(cyl('x', 0.7, 0.7, 0.6, m(C.brass), x, 3, 0)); }
    p = part('Exhaust', 'Low-pressure steam leaves to a condenser (under vacuum, for most power) or to a site steam header (a back-pressure turbine).', [3, -3, 0]);
    p.add(box(2.4, 2, 3, m(C.grey), 3, 0.6, 0));
    k.flow([[-4.8, 7, 0], [-4.8, 4.2, 0], [-3.4, 3.8, 0], [3, 3.6, 0.5], [3, 0.4, 0]], 0xeaf2ff, 26, 0.3);
    return k;
  };

  // ===== Gas turbine =====
  X.gturb = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Air intake', 'Filtered air enters here. Dirty filters raise the pressure drop and cut power, so their differential pressure is trended.', [-6, 0, 0]);
    p.add(lathe([[1.75, -0.6], [1.5, 0.6], [1.45, 1.2]], m(C.grey, { side: T.DoubleSide }))); p.children[0].rotation.z = -PI / 2; p.children[0].position.set(-5, 3, 0);
    p = part('Axial compressor', 'Many stages of small blades compress the air about 15 to 20 times. Two thirds of the turbine power is used just to drive this compressor.', [-2.5, 0, 0]);
    const comp = new T.Group(); for (let i = 0; i < 9; i++) { const g = bladeRow(0.62, 1.4 - i * 0.07, 22, 0.24, 0.35, m(0xc8d3de, { metalness: 0.8, roughness: 0.3, side: T.DoubleSide }), steel()); g.position.x = -3.6 + i * 0.42; comp.add(g); } comp.add(cyl('x', 0.45, 0.45, 4.4, steel(), -1.8, 0, 0)); comp.position.y = 3; p.add(comp); k.spin(comp, 'x', 10);
    p = part('Combustors', 'A ring of combustion cans, each fed by a fuel nozzle from the yellow fuel manifold. Fuel gas burns in the compressed air at about 1300 °C, and a transition piece leads the hot gas into the turbine. Flame detectors and fuel valves are tied into the burner management and trip system.', [1, 4.5, 5.5]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI, y = 3 + Math.cos(a) * 1.25, z = Math.sin(a) * 1.25; p.add(cyl('x', 0.36, 0.36, 1.5, m(0xb9c1c9, { metalness: 0.6 }), 0.4, y, z)); p.add(cyl('x', 0.37, 0.37, 0.12, m(C.dark), -0.15, y, z)); p.add(cyl('x', 0.37, 0.37, 0.12, m(C.dark), 0.7, y, z)); p.add(cyl('x', 0.36, 0.26, 0.6, m(0xb08a5a), 1.45, y * 0.96 + 0.12, z * 0.92)); p.add(cyl('x', 0.2, 0.2, 1.3, m(0xff8a2a, { emissive: 0xff5a00, emissiveIntensity: 0.9 }), 0.45, y, z)); p.add(cyl('x', 0.06, 0.06, 0.5, steel(), -0.45, y, z)); }
    p.add(tor(1.25, 0.07, m(C.yellow), -0.7, 3, 0, 'x'));
    p = part('Turbine section', 'Hot gas expands through a few large stages that drive both the compressor and the load. Exhaust temperature spread between thermocouples warns of a damaged combustor.', [3, 0, 0]);
    const tur = new T.Group(); tur.add(cyl('x', 0.45, 0.45, 3.4, steel(), 2.6, 0, 0)); for (let i = 0; i < 3; i++) { const g = bladeRow(0.95, 1.55 + i * 0.18, 16, 0.4, -0.35, m(0xc08848, { metalness: 0.6, roughness: 0.4, side: T.DoubleSide }), m(0x6b5a4a, { metalness: 0.6 })); g.add(ann(1.55 + i * 0.18, 1.62 + i * 0.18, 0.22, m(0x9a6a3a, { side: T.DoubleSide }))); g.position.x = 2 + i * 0.65; tur.add(g); } tur.position.y = 3; p.add(tur); k.spin(tur, 'x', 10);
    p = part('Engine casing', 'The outer casing. Most of the length is compressor; the hot section is short.', [0, 5, 0]);
    p.add(cyl('x', 1.8, 2.1, 9, m(C.grey, { side: T.DoubleSide }), 0, 3, 0, { open: true })); for (let i = 0; i < 8; i++) { const x = -3.39 + i * 0.42, r = 1.45 - i * 0.07, g = new T.Group(); g.add(ann(r + 0.02, 1.62, 0.03, m(0x6c7783, { side: T.DoubleSide }))); for (let b = 0; b < 26; b++) { const a = b / 26 * 2 * PI, bl = box(0.16, r - 0.62, 0.03, m(0x8d98a4, { side: T.DoubleSide }), 0, Math.cos(a) * (r + 0.62) / 2, Math.sin(a) * (r + 0.62) / 2); bl.rotation.x = -a; bl.rotation.y = -0.6; g.add(bl); } g.position.set(x, 3, 0); p.add(g); }
    p = part('Exhaust diffuser', 'Exhaust leaves at about 500 °C, hot enough to make steam in a waste-heat boiler (combined cycle).', [7, 0, 0], { cut: true });
    p.add(lathe([[2.1, 0], [2.4, 1.9]], m(C.grey, { side: T.DoubleSide }))); p.children[0].rotation.z = -PI / 2; p.children[0].position.set(4.5, 3, 0);
    k.flow([[-6, 3, 0.4], [-3.6, 3, 0.9], [0.4, 3, 1.1], [3.5, 3, 1.4], [7, 3, 1.6]], 0x9fd0ff, 26, 0.4);
    return k;
  };

  // ===== Pressure safety valve =====
  X.psv = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Valve body', 'An angle body: the inlet comes up from the protected vessel, the outlet goes sideways to the flare header.', [0, -2.5, -3]);
    p.add(sph(1.3, m(C.red), 0, 1.5, 0)); p.add(nozzle('y', 0.6, 1.4, m(C.red), 0, 0.6, 0, -1)); p.add(nozzle('x', 0.9, 1.6, m(C.red), 0.8, 1.5, 0));
    p = part('Nozzle and disc', 'The spring holds the disc down on the nozzle. When vessel pressure reaches the set pressure the force on the disc beats the spring and the valve pops open, then reseats a few percent lower (blowdown).', [0, 2, 3]);
    p.add(cyl('y', 0.45, 0.5, 0.9, steel(), 0, 1.4, 0, { open: true })); const disc = cyl('y', 0.62, 0.62, 0.22, steel(), 0, 1.95, 0); p.add(disc);
    p = part('Spring', 'Chosen and preset for one set pressure. The test-bench certificate and the tag on the valve must match the vessel design pressure.', [3, 3, 0]);
    const spr = helix(0.55, 2.4, 7, 0.09, m(C.yellow), 0, 3.6, 0); p.add(spr);
    p = part('Bonnet', 'Encloses the spring. On a balanced-bellows valve it is vented so back pressure from the flare does not change the set point.', [0, 5, -3]);
    p.add(cyl('y', 0.9, 0.75, 3, m(C.red), 0, 3.6, 0, { open: true })); p.add(cyl('y', 0.25, 0.25, 1.2, m(C.dark), 0, 5.6, 0));
    p = part('Lifting lever', 'Lets the valve be lifted by hand to prove it is not stuck. Many sites forbid this in service because it can leave the valve weeping.', [-3, 3, 0]);
    p.add(box(2.2, 0.15, 0.2, m(C.dark), -1, 6.1, 0));
    k.anims.push(t => { const ph = (t % 6) / 6, lift = ph > 0.5 && ph < 0.75 ? 0.35 : 0; disc.position.y = 1.95 + lift; spr.scale.y = 1 - lift * 0.25; spr.position.y = 3.6 + lift * 0.3; });
    const f = k.flow([[0, -1, 0], [0, 2.1, 0], [1.2, 1.5, 0], [3, 1.5, 0]], 0xeaeaea, 18, 0.5); f.on = () => { const t = performance.now() / 1000, ph = (t % 6) / 6; return ph > 0.5 && ph < 0.75; };
    return k;
  };

  // ===== Three-phase separator =====
  X.sep3 = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Vessel shell', 'A horizontal vessel sized to give gas, oil and water a few minutes to part company by gravity.', [0, 0, -5.5]);
    p.add(cyl('x', 2.2, 2.2, 11, m(C.grey), 0, 3, 0, { open: true })); p.add(head('x', 1, 2.2, m(C.grey), 5.5, 3, 0)); p.add(head('x', -1, 2.2, m(C.grey), -5.5, 3, 0)); for (const x of [-3.5, 3.5]) p.add(box(0.6, 1.2, 3, m(C.dark), x, 0.6, 0));
    p.add(nozzle('y', 0.45, 0.9, m(C.grey), -4.6, 5.1, 0)); p.add(nozzle('y', 0.35, 0.9, m(C.grey), 4.4, 5.1, 0)); p.add(nozzle('y', 0.3, 0.8, m(C.grey), 1, 0.9, 0, -1)); p.add(nozzle('y', 0.3, 0.8, m(C.grey), 4.6, 0.9, 0, -1));
    p = part('Inlet diverter', 'Knocks the momentum out of the incoming stream so the bulk of the liquid drops out at once.', [0, 2.4, 0]);
    p.add(box(0.15, 2.2, 2.6, m(C.steel), -4.2, 4, 0));
    p = part('Liquid phases', 'Water (heavier) settles to the bottom, oil floats on it. The interface level is controlled by draining water; the oil level by draining oil over the weir.', [0, 0, 0]);
    const seg = (r, y0, y1, len, mt, x, cy) => { const sh = new T.Shape(), N = 24; for (let i = 0; i <= N; i++) { const y = y0 + (y1 - y0) * i / N; sh[i ? 'lineTo' : 'moveTo'](0, y); } for (let i = N; i >= 0; i--) { const y = y0 + (y1 - y0) * i / N; sh.lineTo(Math.sqrt(Math.max(0, r * r - y * y)), y); } const g = new T.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); const me = mesh(g, mt); me.rotation.y = PI / 2; me.position.set(x, cy, 0); return me; };
    p.add(seg(2.14, -2.14, -0.7, 8.6, m(C.water, { transparent: true, opacity: 0.85 }), -0.6, 3)); p.add(seg(2.14, -0.7, -0.05, 8.6, m(0xb7802e, { transparent: true, opacity: 0.85 }), -0.6, 3)); p.add(box(8.6, 0.04, 2.05, m(0xffffff, { emissive: 0x666666 }), -0.6, 2.3, -1.02)); p.add(box(8.6, 0.06, 0.04, m(0x3fe0ff, { emissive: 0x3fe0ff }), -0.6, 2.3, 0.02)); p.add(seg(2.14, -2.14, -1.2, 1.5, m(0xb7802e, { transparent: true, opacity: 0.85 }), 4.55, 3));
    p = part('Oil weir', 'A plate across the vessel. Only oil spills over it into the oil bucket, so water cannot leave with the oil as long as the interface stays below the weir.', [0, 2.4, 0]);
    p.add(box(0.12, 2.6, 3.8, m(C.steel), 3.7, 2.1, 0));
    p = part('Mist eliminator', 'A wire-mesh pad at the gas outlet that catches fine droplets. A flooded or plugged pad sends liquid carry-over to the compressor downstream.', [0, 3.4, 0]);
    p.add(box(1.4, 0.4, 3, m(0xb7c0c9, { roughness: 0.95 }), 4.4, 4.6, 0));
    k.flow([[-6.5, 5.6, 0], [-4.6, 5.6, 0], [-4.4, 4, 0], [0, 4.5, 0], [4.4, 4.6, 0], [4.4, 6.4, 0]], 0xdfe7ef, 22, 0.25, 0.1);
    k.flow([[-4, 2.5, 0.8], [3.5, 3.3, 0.8], [4.5, 2, 0.8], [4.6, -0.3, 0.8]], C.oil, 16, 0.12);
    k.flow([[-4, 1.4, -0.8], [1, 1.2, -0.8], [1, -0.3, -0.8]], C.water, 14, 0.1);
    return k;
  };

  // ===== Agitated reactor (CSTR) =====
  X.cstr = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Vessel and heating jacket', 'A stirred tank with an outer jacket. Steam or cooling water in the jacket adds or removes the heat of reaction. Batch chemical and pharmaceutical plants are full of these.', [0, 0, -6], { cut: true });
    p.add(cyl('y', 2.6, 2.6, 5, m(C.white), 0, 4, 0, { open: true })); p.add(head('y', -1, 2.6, m(C.white), 0, 1.5, 0)); p.add(head('y', 1, 2.6, m(C.white), 0, 6.5, 0)); p.add(cyl('y', 2.85, 2.85, 4, m(C.grey, { transparent: true, opacity: 0.5 }), 0, 3.6, 0, { open: true }));
    for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI; p.add(box(0.3, 3, 0.3, m(C.dark), Math.cos(a) * 3, 1.2, Math.sin(a) * 3)); }
    p = part('Liquid contents', 'The reacting mixture. The agitator keeps it uniform in temperature and composition, which is what "continuously stirred" means.', [0, -3, 5]);
    p.add(cyl('y', 2.5, 2.5, 3.8, m(0x7fb26a, { transparent: true, opacity: 0.55 }), 0, 3.3, 0));
    p = part('Agitator', 'A shaft with two impellers: a pitched-blade turbine pumps liquid down, a Rushton turbine near the bottom disperses gas. Power draw on the motor tells you about viscosity changes as the reaction proceeds.', [0, 4, 5]);
    const ag = new T.Group(); ag.add(cyl('y', 0.15, 0.15, 6.4, steel(), 0, 0, 0)); const imb = m(0x5b8fd6, { metalness: 0.6, roughness: 0.35 }); ag.add(cyl('y', 1.0, 1.0, 0.07, imb, 0, -2.4, 0)); for (let b = 0; b < 6; b++) { const g = new T.Group(); g.add(box(0.7, 0.65, 0.07, imb, 1.0, 0, 0)); g.rotation.y = b * PI / 3; g.position.y = -2.4; ag.add(g); }
    for (const [y, pitch] of [[-0.6, 0.7]]) for (let b = 0; b < 4; b++) { const g = new T.Group(); const bl = box(1.5, 0.55, 0.07, m(0x5b8fd6, { metalness: 0.6, roughness: 0.35 }), 0.9, 0, 0); bl.rotation.x = pitch; g.add(bl); g.rotation.y = b * PI / 2; g.position.y = y; ag.add(g); } ag.position.y = 4.6; p.add(ag); k.spin(ag, 'y', 4);
    p = part('Baffles', 'Four vertical strips on the wall stop the whole liquid just swirling round with the impeller, which would give poor mixing and a deep vortex.', [0, 0, 6]);
    for (let i = 0; i < 4; i++) { const a = i / 4 * 2 * PI + PI / 4; p.add(box(0.12, 4, 0.4, m(C.steel), Math.cos(a) * 2.3, 3.8, Math.sin(a) * 2.3)); }
    p = part('Motor and gearbox', 'Drives the agitator through a reducer at 50 to 200 rpm. A mechanical seal where the shaft enters the vessel keeps the contents in.', [0, 8, 0]);
    p.add(box(1.2, 1, 1.2, m(C.blue), 0, 8.2, 0)); p.add(cyl('y', 0.6, 0.6, 1.6, m(C.blue), 0, 9.5, 0));
    p = part('Cooling coil', 'An internal coil adds cooling surface when the jacket alone cannot remove the heat of reaction. Cooling water flow to the coil is the main handle on reactor temperature; losing it is the classic start of a runaway.', [5, 0, 0]);
    { const hc = helix(1.85, 3.2, 5, 0.07, m(C.copper, { metalness: 0.7, roughness: 0.3 }), 0, 3.4, 0); p.add(hc); p.add(pipe([[1.85, 5, 0], [1.85, 7.4, 0], [2.6, 7.4, 0]], 0.08, m(C.copper))); p.add(pipe([[1.85, 1.8, 0.2], [2.5, 1.8, 0.2], [3.2, 1.8, 0.2]], 0.08, m(C.copper))); }
    p = part('Nozzles and bottom valve', 'Feed and catalyst nozzles on the top head, a manway, a rupture disc for emergency relief, jacket steam/water connections, and a flush-bottom valve to empty the batch.', [0, 0, -5]);
    p.add(nozzle('y', 0.25, 0.8, m(C.white), -1.4, 7.3, 0.6)); p.add(nozzle('y', 0.25, 0.8, m(C.white), 1.3, 7.2, -0.8)); p.add(cyl('y', 0.55, 0.55, 0.5, m(C.white), -0.9, 7.4, -1.2)); p.add(cyl('y', 0.3, 0.3, 0.6, m(C.red), 1.5, 7.3, 0.7));
    p.add(nozzle('x', 0.2, 0.7, m(C.grey), 2.85, 5.2, 0.4)); p.add(nozzle('x', 0.2, 0.7, m(C.grey), -2.85, 2, 0.4, -1)); p.add(cyl('y', 0.25, 0.25, 0.9, m(C.dark), 0, 0.5, 0)); p.add(sph(0.35, m(C.steel), 0, 0.1, 0));
    k.flow([[0, 5, 1.6], [0, 2, 1.6], [0, 1.6, 0.4], [0, 4.8, -1.8], [0, 5, 1.6]], 0xd8ffd0, 16, 0.25, 0.1);
    return k;
  };

  // ===== Gear pump =====
  X.gear = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    const gearG = (r, n, mt) => { const g = new T.Group(); g.add(cyl('z', r * 0.82, r * 0.82, 1, mt, 0, 0, 0)); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; const t = box(r * 0.3, r * 0.25, 1, mt, Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, 0); t.rotation.z = a; g.add(t); } return g; };
    let p = part('Pump casing', 'A close-fitting casing round two meshing gears. Positive displacement: every turn moves the same volume, whatever the pressure. That is why these pumps always need a relief valve.', [0, 0, -4]);
    p.add(box(5, 3.4, 0.25, m(C.grey, { transparent: true, opacity: 0.6 }), 0, 2.5, 0.65)); p.add(box(5, 3.4, 0.25, m(C.grey), 0, 2.5, -0.65)); p.add(nozzle('y', 0.4, 1, m(C.grey), 0, 4.2, 0)); p.add(nozzle('y', 0.4, 1, m(C.grey), 0, 0.8, 0, -1));
    p = part('Drive gear', 'Driven by the motor shaft. Liquid is carried round the outside in the spaces between the teeth, not through the middle.', [-2, 0, 3]);
    const g1 = gearG(1.1, 12, steel()); g1.position.set(-1.05, 2.5, 0); p.add(g1); k.spin(g1, 'z', 3);
    p = part('Idler gear', 'Turned by the drive gear. Where the teeth mesh in the middle, liquid is squeezed out toward the discharge and cannot get back.', [2, 0, 3]);
    const g2 = gearG(1.1, 12, m(C.brass, { metalness: 0.7 })); g2.position.set(1.05, 2.5, 0); g2.rotation.z = PI / 12; p.add(g2); k.spin(g2, 'z', -3);
    p = part('Relief valve', 'Built into the cover. If the discharge is blocked, pressure would rise until something broke; the relief valve recirculates the flow instead.', [0, 3, 0]);
    p.add(cyl('x', 0.3, 0.3, 1.6, m(C.red), 3.2, 3.8, 0)); { const hz = helix(0.2, 0.9, 5, 0.04, m(C.yellow), 3.4, 3.8, 0); hz.rotation.z = PI / 2; p.add(hz); }
    k.flow([[0, -0.4, 0], [0, 1.2, 0], [-2.1, 1.6, 0], [-2.3, 2.5, 0], [-2, 3.5, 0], [0, 3.8, 0], [0, 5.4, 0]], C.oil, 16, 0.25);
    k.flow([[0, -0.4, 0.2], [0, 1.2, 0.2], [2.1, 1.6, 0.2], [2.3, 2.5, 0.2], [2, 3.5, 0.2], [0, 3.8, 0.2], [0, 5.4, 0.2]], C.oil, 16, 0.25);
    return k;
  };

  // ===== Cyclone =====
  X.cyclone = () => {
    const k = make(), { part } = k; k.cutDefault = true; const sh = () => m(0x3f7f9c, { metalness: 0.35, roughness: 0.45 }), li = () => m(C.refr, { roughness: 1, metalness: 0 });
    let p = part('Cylinder and tangential inlet', 'Gas laden with dust or catalyst enters sideways at high speed and is forced into a spinning vortex.', [0, 0, -5], { cut: true });
    p.add(cyl('y', 1.8, 1.8, 3.4, sh(), 0, 7, 0, { open: true })); p.add(cyl('y', 1.66, 1.66, 3.36, li(), 0, 7, 0, { open: true })); p.add(ring(1.66, 1.8, 0.02, li(), 0, 5.31, 0)); p.add(ring(0.72, 1.8, 0.14, sh(), 0, 8.72, 0)); for (const y of [5.45, 7, 8.5]) p.add(tor(1.83, 0.06, sh(), 0, y, 0, 'y'));
    p.add(box(3.4, 1.5, 0.12, sh(), -2.2, 7.85, -1.74)); p.add(box(3.1, 1.5, 0.12, sh(), -2.6, 7.85, -0.72)); p.add(box(3.3, 0.12, 1.1, sh(), -2.4, 8.6, -1.23)); p.add(box(3.3, 0.12, 1.1, sh(), -2.4, 7.1, -1.23)); p.add(box(0.16, 1.95, 1.55, sh(), -4.05, 7.85, -1.23)); p.add(box(0.05, 1.3, 0.9, m(0x1a1f26), -4.15, 7.85, -1.23));
    p = part('Cone', 'The vortex spirals down the cone. Particles are flung to the wall by centrifugal force and slide down; FCC units use cyclones like this to keep catalyst in the reactor.', [0, -3, -4], { cut: true });
    p.add(cyl('y', 1.8, 0.45, 4.6, sh(), 0, 3, 0, { open: true })); p.add(cyl('y', 1.66, 0.33, 4.6, li(), 0, 3, 0, { open: true })); p.add(tor(1.05, 0.05, sh(), 0, 2.72, 0, 'y')); p.add(tor(0.5, 0.06, sh(), 0, 0.75, 0, 'y'));
    p = part('Vortex finder', 'The central outlet tube. Clean gas turns and rises up the middle in an inner vortex and leaves through it.', [0, 4, 0]);
    p.add(cyl('y', 0.7, 0.7, 4.6, m(C.orange, { side: T.DoubleSide }), 0, 8.4, 0, { open: true })); p.add(tor(0.7, 0.05, m(C.orange), 0, 6.1, 0, 'y')); p.add(flange('y', 1.05, m(C.orange), 0, 10.7, 0));
    p = part('Dipleg and flapper valve', 'Collected solids drop down the dipleg. A flapper at the bottom stops gas short-circuiting up it.', [0, -5, 0]);
    p.add(cyl('y', 0.4, 0.4, 2.6, glass(0xbfe0ee), 0, -0.6, 0, { open: true })); p.add(cyl('y', 0.34, 0.34, 1.1, m(0xc8a060, { roughness: 1, metalness: 0 }), 0, -1.3, 0)); p.add(flange('y', 0.62, m(C.steel), 0, 0.5, 0)); const fp = new T.Group(); fp.add(box(0.95, 0.09, 0.9, m(C.red), 0.42, 0, 0)); fp.add(cyl('z', 0.07, 0.07, 1, m(C.dark), 0, 0, 0)); fp.add(box(0.2, 0.3, 0.3, m(C.dark), -0.25, 0.05, 0)); fp.position.set(-0.45, -1.95, 0); p.add(fp);
    p.add(cyl('y', 1.5, 1.1, 0.5, m(0xc8a060, { roughness: 1, metalness: 0 }), 0, -3.3, 0)); p.add(cyl('y', 1.55, 1.55, 0.7, m(C.dark), 0, -3.35, 0, { open: true }));
    k.anims.push(t => { const q = t % 6; fp.rotation.z = q > 4.6 ? -0.9 * Math.sin((q - 4.6) / 1.4 * PI) : 0; });
    const pts = []; for (let i = 0; i <= 64; i++) { const f = i / 64, r = f < 0.35 ? 1.52 : 1.52 - (f - 0.35) / 0.65 * 1.2, a = -PI / 2 - f * 11 * PI; pts.push([Math.cos(a) * r, 8.1 - f * 7.4, Math.sin(a) * r]); }
    k.flow([[-4.6, 7.9, -1.23], [-1.6, 7.9, -1.3], ...pts, [0, 0.4, 0], [0, -1.8, 0], [0.2, -3, 0]], 0xf0b860, 54, 0.12, 0.09);
    const up = []; for (let i = 0; i <= 48; i++) { const f = i / 48, a = -f * 9 * PI; up.push([Math.cos(a) * 0.36, 1.6 + f * 9.4, Math.sin(a) * 0.36]); }
    k.flow(up, 0x9fdcff, 26, 0.16, 0.08);
    return k;
  };

  // ===== Desalter =====
  X.desalter = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Vessel', 'A large horizontal drum at the front of the crude unit. Crude is mixed with wash water, and the salty water is separated out before the salt can corrode the column overhead.', [0, 0, -6], { cut: true });
    p.add(cyl('x', 2.4, 2.4, 12, m(C.grey), 0, 3.2, 0, { open: true })); p.add(head('x', 1, 2.4, m(C.grey), 6, 3.2, 0)); p.add(head('x', -1, 2.4, m(C.grey), -6, 3.2, 0)); for (const x of [-4, 4]) p.add(box(0.6, 1.2, 3, m(C.dark), x, 0.6, 0));
    p = part('Electrode grids', 'Two grids energised at 15 to 30 kV. The electric field makes tiny water droplets merge into bigger ones that fall out quickly. A short (too much water) shows as high transformer current.', [0, 4, 4]);
    for (const y of [3.8, 4.6]) { p.add(box(10.4, 0.06, 3.8, m(C.yellow, { transparent: true, opacity: 0.7 }), 0, y, 0)); for (let i = 0; i < 12; i++) p.add(box(0.05, 0.08, 3.8, m(C.yellow), -5 + i * 0.9, y, 0)); }
    p = part('Transformer', 'Mounted on top, feeding the grids through entrance bushings.', [0, 6, 0]);
    p.add(box(2, 1.4, 1.6, m(C.green), 0, 6.3, 0)); p.add(cyl('y', 0.15, 0.15, 1, m(C.white), 0, 5.4, 0));
    p = part('Water layer and mud wash', 'Brine collects in the bottom and leaves on interface level control. Mud wash nozzles stir up settled solids during operation.', [0, -3, 4]);
    p.add(box(11, 1.2, 3.6, m(C.water, { transparent: true, opacity: 0.7 }), 0, 1.6, 0)); p.add(cyl('x', 0.12, 0.12, 10, m(C.steel), 0, 1.1, 0.8));
    p = part('Mixing valve', 'Upstream of the vessel, a pressure drop of about 1 bar mixes the wash water into the crude. Too little mixing leaves salt behind; too much makes an emulsion that will not separate.', [-4, 3, 0]);
    p.add(cyl('x', 0.4, 0.4, 2, m(C.grey), -8, 3.2, 0)); p.add(cyl('y', 0.5, 0.5, 0.6, m(C.yellow), -8, 4, 0));
    k.flow([[-9, 3.2, 0], [-6, 3.2, 0], [-3, 3, 0.5], [3, 5, 0.5], [5.5, 5.4, 0]], C.oil, 22, 0.18);
    for (let i = 0; i < 4; i++) k.flow([[-3 + i * 2, 4.2, -0.6], [-2.8 + i * 2, 1.4, -0.6]], C.water, 4, 0.2, 0.08);
    return k;
  };

  // ===== Orifice plate and DP flow transmitter =====
  X.orifice = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Pipe run', 'A straight run of pipe upstream and downstream keeps the flow profile smooth, otherwise the meter reads wrong.', [0, -3, 0]);
    p.add(cyl('x', 1, 1, 12, m(C.grey, { transparent: true, opacity: 0.45 }), 0, 2, 0, { open: true }));
    p = part('Orifice plate', 'A thin plate with a sharp-edged hole. The fluid speeds up through the hole and its pressure drops; flow is proportional to the square root of that pressure drop.', [0, 0, 4]);
    const op = new T.Group(); const ring = mesh(new T.RingGeometry(0.45, 1.4, 40), m(C.steel, { side: T.DoubleSide })); ring.rotation.y = PI / 2; op.add(ring); op.add(box(0.06, 1.2, 0.3, m(C.steel), 0, 1.9, 0)); op.position.set(0, 2, 0); p.add(op);
    p = part('Flanges and taps', 'The plate is clamped between orifice flanges that carry the upstream and downstream pressure tappings.', [0, 3, -3]);
    p.add(flange('x', 1.5, m(C.grey), -0.2, 2, 0)); p.add(flange('x', 1.5, m(C.grey), 0.2, 2, 0)); p.add(cyl('y', 0.08, 0.08, 1.4, steel(), -0.5, 3.4, 0)); p.add(cyl('y', 0.08, 0.08, 1.4, steel(), 0.5, 3.4, 0));
    p = part('DP transmitter', 'Measures the pressure difference across the plate and sends 4–20 mA (or a digital signal). The control system takes the square root. A plugged impulse line freezes or shifts the reading.', [0, 5, 0]);
    p.add(box(1.4, 1, 0.9, m(C.blue), 0, 5, 0)); p.add(cyl('z', 0.45, 0.45, 0.3, m(C.blue), 0, 5.8, 0)); p.add(pipe([[-0.5, 4.1, 0], [-0.5, 4.5, 0]], 0.06, steel())); p.add(pipe([[0.5, 4.1, 0], [0.5, 4.5, 0]], 0.06, steel()));
    p = part('Three-valve manifold', 'Lets the technician isolate and equalise the transmitter to zero it without taking the line out of service.', [3, 3, 0]);
    p.add(box(1.6, 0.4, 0.5, m(C.steel), 0, 4.2, 0));
    for (let i = 0; i < 3; i++) { const pts = []; for (let j = 0; j <= 20; j++) { const x = -6 + j * 0.6, y = 2 + (i - 1) * 0.5 * (Math.abs(x) < 1.2 ? 0.45 : 1); pts.push([x, y, 0]); } k.flow(pts, C.water, 10, 0.25, 0.09); }
    return k;
  };

  // ===== Valve types =====
  X.gatev = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Body', 'A straight-through body. A gate valve is for isolation only: fully open or fully closed. Throttling with it wears the wedge and seats.', [0, -2.5, 0]);
    p.add(cyl('x', 1, 1, 5, m(C.grey), 0, 0, 0, { open: true })); p.add(box(1.4, 3, 2.6, m(C.grey), 0, 0.6, 0)); p.add(flange('x', 1.6, m(C.grey), -2.5, 0, 0)); p.add(flange('x', 1.6, m(C.grey), 2.5, 0, 0));
    p = part('Wedge', 'Slides down between two seats to stop the flow. When open it is pulled clear up into the bonnet, leaving a full bore.', [0, 0, 3.5]);
    const w = box(0.4, 2.2, 2.1, steel(), 0, 0, 0); p.add(w);
    p = part('Bonnet and stem', 'A rising stem: you can see from the stem height whether the valve is open. Many turns of the handwheel are needed, which protects the line from sudden closure.', [0, 3, 0]);
    p.add(cyl('y', 0.7, 0.7, 2.4, m(C.grey), 0, 3.2, 0)); const stem = cyl('y', 0.12, 0.12, 4, steel(), 0, 4, 0); p.add(stem);
    p = part('Handwheel', 'Turning it raises or lowers the stem through a threaded yoke nut.', [0, 5, 0]);
    const hw = tor(1.2, 0.1, m(C.red), 0, 5.6, 0); p.add(hw); for (let i = 0; i < 4; i++) { const s = box(2.4, 0.08, 0.08, m(C.red), 0, 5.6, 0); s.rotation.y = i * PI / 4; p.add(s); }
    const f = k.flow([[-4, 0, 0], [4, 0, 0]], C.water, 16, 0.3);
    k.anims.push(t => { const o = 0.5 + 0.5 * Math.sin(t * 0.6); w.position.y = -0.3 + o * 2.4; stem.position.y = 4 + o * 2.4; hw.rotation.z = t; f.open = o > 0.25; }); f.on = () => f.open !== false;
    return k;
  };
  X.bfv = () => {
    const k = make(), { part } = k;
    let p = part('Body', 'A short wafer body clamped between pipe flanges. Light and cheap for large lines such as cooling water.', [0, -2.5, 0]);
    p.add(cyl('x', 2, 2, 1.2, m(C.blue), 0, 2.5, 0, { open: true }));
    p = part('Disc', 'Rotates a quarter turn on its shaft. Even fully open the disc stays in the flow, so there is always some pressure drop.', [0, 0, 3.5]);
    const d = cyl('x', 1.85, 1.85, 0.14, steel(), 0, 2.5, 0); p.add(d);
    p = part('Shaft and seat', 'The shaft passes through the disc; a rubber or metal seat around the bore gives the seal.', [0, 3, -3]);
    p.add(cyl('y', 0.14, 0.14, 5, steel(), 0, 2.5, 0)); p.add(tor(1.95, 0.08, m(C.rubber), 0, 2.5, 0, 'x'));
    p = part('Gear operator', 'A worm gearbox so the operator can hold the disc at any angle against the flow forces.', [0, 4, 0]);
    p.add(box(1.2, 1, 1, m(C.dark), 0, 5.6, 0)); p.add(tor(0.7, 0.07, m(C.red), 0.9, 5.6, 0, 'x'));
    const f = k.flow([[-4, 2.5, 0.9], [4, 2.5, 0.9]], C.water, 14, 0.3); const f2 = k.flow([[-4, 2.5, -0.9], [4, 2.5, -0.9]], C.water, 14, 0.3);
    k.anims.push(t => { const a = (0.5 + 0.5 * Math.sin(t * 0.7)) * PI / 2; d.rotation.set(0, 0, 0); d.rotation.y = 0; d.rotation.z = -PI / 2; d.rotateOnWorldAxis(new T.Vector3(0, 1, 0), a); f.open = f2.open = a > 0.3; }); f.on = () => f.open !== false; f2.on = () => f2.open !== false;
    return k;
  };
  X.checkv = () => {
    const k = make(), { part } = k; k.cutDefault = true; const bd = () => m(0x2f7f8f, { metalness: 0.4, roughness: 0.42 });
    let p = part('Body', 'A swing check body. Check valves need no operator: flow opens them and reverse flow shuts them.', [0, -2.5, 0], { cut: true });
    for (const s of [-1, 1]) { p.add(cyl('x', 1.12, 1.12, 1.9, bd(), s * 1.75, 2, 0, { open: true })); p.add(cyl('x', 0.95, 0.95, 1.9, m(0xc9d2da, { metalness: 0.6 }), s * 1.75, 2, 0, { open: true })); p.add(ring(0.95, 1.12, 0.02, bd(), s * 2.7, 2, 0, 'x')); p.add(flange('x', 1.7, bd(), s * 2.62, 2, 0)); }
    p.add(cyl('x', 1.62, 1.12, 0.7, bd(), -0.72, 2, 0, { open: true })); p.add(cyl('x', 1.12, 1.62, 0.7, bd(), 0.72, 2, 0, { open: true })); { const b = cyl('x', 1.62, 1.62, 0.8, bd(), 0, 2, 0, { open: true }); p.add(b); } p.add(cyl('y', 1.12, 1.2, 1.1, bd(), 0, 3.75, 0, { open: true })); p.add(flange('y', 1.55, bd(), 0, 4.3, 0));
    p.add(tor(0.93, 0.13, m(C.brass, { metalness: 0.75, roughness: 0.3 }), -0.86, 2, 0, 'x')); p.add(cyl('x', 0.93, 0.93, 5.2, m(C.water, { transparent: true, opacity: 0.32, roughness: 0.1 }), 0, 2, 0));
    p = part('Clapper', 'Hinged at the top. Forward flow swings it open; when the pump stops it falls shut so the line does not drain back and the pump does not spin backwards. A slamming check valve causes water hammer.', [0, 0, 3.5]);
    const cl = new T.Group(); cl.add(cyl('x', 1.02, 1.02, 0.16, m(C.orange, { metalness: 0.45 }), 0, -1.3, 0)); cl.add(tor(0.93, 0.06, m(C.rubber), -0.08, -1.3, 0, 'x')); cl.add(box(0.14, 1.35, 0.34, m(C.orange), 0.16, -0.65, 0)); cl.add(cyl('x', 0.16, 0.16, 0.42, m(C.brass), 0.22, -1.3, 0, { seg: 6 })); cl.add(cyl('z', 0.2, 0.2, 0.6, m(C.orange), 0.05, 0, 0)); cl.position.set(-0.66, 3.3, 0); p.add(cl);
    p = part('Hinge pin and cover', 'The cover bolts on top so the clapper can be inspected. Worn hinge pins let it flutter and wear.', [0, 3, 0]);
    p.add(cyl('z', 0.1, 0.1, 2.1, steel(), -0.62, 3.3, 0)); p.add(cyl('y', 1.5, 1.5, 0.3, bd(), 0, 4.78, 0)); p.add(cyl('y', 0.7, 0.8, 0.18, bd(), 0, 5, 0)); p.add(tor(0.3, 0.07, m(C.yellow), 0, 5.28, 0, 'z')); for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * 2 * PI; p.add(cyl('y', 0.1, 0.1, 0.22, steel(), Math.cos(a) * 1.27, 5, Math.sin(a) * 1.27, { seg: 6 })); }
    const f = k.flow([[-4, 2, 0], [-0.9, 2, 0], [0, 1.7, 0], [4, 2, 0]], 0x8fd0ff, 18, 0.3);
    k.anims.push(t => { const on = (t % 8) < 5; cl.rotation.z += ((on ? 1.12 : 0) - cl.rotation.z) * 0.08; f.open = on; }); cl.rotation.z = 0.55; f.on = () => f.open !== false;
    return k;
  };

  // ===== Steam trap (inverted bucket) =====
  X.trap = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Trap body', 'Fitted at the low points of steam lines and heaters. It lets condensate out and keeps steam in. A trap stuck open wastes steam; stuck shut it floods the heater.', [0, 0, -4]);
    p.add(cyl('y', 1.6, 1.6, 4, m(C.grey), 0, 2.5, 0, { open: true })); p.add(head('y', -1, 1.6, m(C.grey), 0, 0.5, 0)); p.add(cyl('y', 1.7, 1.7, 0.4, m(C.grey), 0, 4.6, 0)); p.add(nozzle('x', 0.3, 1.2, m(C.grey), -1.6, 1.2, 0, -1)); p.add(nozzle('x', 0.3, 1.2, m(C.grey), 1.6, 4.1, 0));
    p = part('Inverted bucket', 'Steam trapped under the bucket makes it float, closing the outlet valve. When condensate fills it the bucket sinks and opens the valve; a small vent hole lets air and steam bleed through.', [0, 0, 4]);
    const bk = new T.Group(); bk.add(cyl('y', 1.1, 1.1, 2.4, m(C.steel, { side: T.DoubleSide }), 0, 0, 0, { open: true })); bk.add(cyl('y', 1.1, 1.1, 0.06, m(C.steel), 0, 1.2, 0)); bk.position.y = 2.2; p.add(bk);
    p = part('Lever and valve', 'The lever links the bucket to a small valve at the outlet orifice.', [3, 2, 0]);
    const lv = box(0.1, 1.6, 0.1, m(C.dark), 0, 3.7, 0); p.add(lv); p.add(cyl('x', 0.2, 0.2, 0.4, m(C.brass), 0.9, 4.1, 0));
    p = part('Condensate', 'Water that formed as the steam gave up its heat. Traps discharge it in pulses.', [0, -3, 3]);
    const w = cyl('y', 1.55, 1.55, 2, m(C.water, { transparent: true, opacity: 0.6 }), 0, 1.4, 0); p.add(w);
    k.anims.push(t => { const ph = (t % 5) / 5, up = ph < 0.6; bk.position.y += ((up ? 2.6 : 2.0) - bk.position.y) * 0.06; lv.position.y = 3.7 + (bk.position.y - 2.2) * 0.5; w.scale.y = up ? 0.6 + ph : 1.2 - (ph - 0.6); });
    return k;
  };

  // ===== Knock-out drum with demister =====
  X.kod = () => {
    const k = make(), { part } = k; k.cutDefault = true; const sh = () => m(0xd9dee3, { metalness: 0.35, roughness: 0.45 }), gas = () => m(0x2f9e86, { metalness: 0.3 }), oil = () => m(C.yellow);
    let p = part('Vessel', 'A vertical drum in front of every compressor and at the foot of every flare. Liquid in a compressor wrecks it in seconds, so the drum has a high-high level trip.', [0, 0, -5], { cut: true });
    p.add(cyl('y', 1.8, 1.8, 7, sh(), 0, 5, 0, { open: true })); p.add(head('y', 1, 1.8, sh(), 0, 8.5, 0)); p.add(head('y', -1, 1.8, sh(), 0, 1.5, 0)); p.add(cyl('y', 1.85, 1.85, 1.4, m(C.dark), 0, 0.4, 0, { open: true })); p.add(ring(1.85, 2.2, 0.12, m(C.dark), 0, -0.25, 0)); for (const y of [1.6, 5, 8.4]) p.add(tor(1.82, 0.05, sh(), 0, y, 0, 'y'));
    p.add(nozzle('x', 0.45, 1, gas(), 1.8, 5.2, 0)); p.add(nozzle('y', 0.4, 1, gas(), 0, 9.3, 0)); p.add(pipe([[0, 0.75, 0], [0, 0.25, 0], [2.9, 0.25, 0]], 0.24, oil())); p.add(flange('x', 0.45, oil(), 2.95, 0.25, 0));
    p = part('Inlet vane device', 'Spreads the incoming gas and drops the bulk liquid out before it reaches the mesh.', [3, 0, 0]);
    for (let i = 0; i < 6; i++) { const v = cyl('y', 0.62, 0.62, 1.05, m(C.orange, { side: T.DoubleSide }), 1.25 - i * 0.38, 5.2, -0.62, { open: true, ts: -0.2, tl: 1.25, seg: 10 }); p.add(v); } for (const y of [4.66, 5.74]) p.add(box(2.5, 0.06, 1.2, m(C.orange), 0.45, y, -0.3));
    p = part('Wire-mesh demister', 'Fine droplets hit the wires, merge and drain back. Pressure drop across the pad rises if it fouls or floods.', [0, 4, 0]);
    p.add(cyl('y', 1.74, 1.74, 0.5, m(0x7fb3c8, { roughness: 0.95, transparent: true, opacity: 0.75 }), 0, 7.4, 0)); for (let i = 0; i < 9; i++) for (const y of [7.13, 7.67]) { const x = -1.6 + i * 0.4, h = 2 * Math.sqrt(Math.max(0.05, 3.02 - x * x)); p.add(box(0.05, 0.05, h, m(C.dark), x, y, 0)); } p.add(tor(1.72, 0.06, m(C.dark), 0, 7.1, 0, 'y'));
    p = part('Liquid level and boot', 'Collected liquid is drained on level control. The level bridle carries a gauge, a transmitter and the independent high-high switch.', [-3, 0, 0]);
    p.add(cyl('y', 1.74, 1.74, 1.6, m(0xa8672a, { transparent: true, opacity: 0.85, roughness: 0.25 }), 0, 2.55, 0)); p.add(cyl('y', 0.14, 0.14, 4, m(C.steel), -2.5, 3.6, 0)); for (const y of [1.9, 5.3]) p.add(pipe([[-1.75, y, 0], [-2.5, y, 0]], 0.09, m(C.steel))); p.add(cyl('y', 0.1, 0.1, 2.4, glass(0xffffff), -2.95, 3.6, 0)); p.add(cyl('y', 0.08, 0.08, 1.3, m(0xa8672a), -2.95, 3.05, 0)); for (const y of [2.35, 4.85]) p.add(pipe([[-2.5, y, 0], [-2.95, y, 0]], 0.06, m(C.steel))); p.add(cyl('y', 0.32, 0.32, 0.6, m(C.blue), -2.5, 5.9, 0)); p.add(box(0.42, 0.5, 0.42, m(C.red), -2.5, 4.6, 0.42));
    k.flow([[3.2, 5.2, 0], [1, 5.2, 0], [0, 6, 0], [0, 7.6, 0], [0, 10.4, 0]], 0x8ff0d8, 20, 0.3, 0.1);
    for (let i = 0; i < 3; i++) k.flow([[0.8 - i * 0.6, 5, 0.4], [0.8 - i * 0.6, 3.4, 0.4]], 0xd08a3a, 4, 0.3, 0.08); k.flow([[0, 1.6, 0], [0, 0.25, 0], [3, 0.25, 0]], 0xd08a3a, 6, 0.25, 0.09);
    return k;
  };

  // ===== Screw compressor =====
  X.screw = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Rotor casing', 'Holds two helical rotors with tiny clearances. Oil-flooded screws inject oil to seal, cool and lubricate; it is separated from the gas afterwards.', [0, 0, -5]);
    p.add(box(8, 3.6, 4.6, m(C.green, { transparent: true, opacity: 0.55 }), 0, 2.6, 0)); p.add(nozzle('y', 0.7, 1, m(C.green), -2.6, 4.4, 0)); p.add(nozzle('y', 0.5, 1, m(C.green), 2.8, 0.8, 0, -1));
    p = part('Male rotor', 'Lobes on the male rotor mesh into flutes on the female rotor. Gas trapped between them is carried along and squeezed toward the discharge end: a smooth, pulse-free positive-displacement machine.', [0, 3, 3]);
    const r1 = helix(0.9, 7, 3, 0.35, m(C.steel, { metalness: 0.85, roughness: 0.25 }), 0, 0, 0); r1.rotation.z = PI / 2; const g1 = new T.Group(); g1.add(r1); g1.add(cyl('x', 0.55, 0.55, 8.4, steel(), 0, 0, 0)); g1.position.set(0, 2.6, 1); p.add(g1); k.spin(g1, 'x', 5);
    p = part('Female rotor', 'Turns more slowly than the male rotor. The built-in volume ratio fixes how much the gas is compressed.', [0, -3, 3]);
    const r2 = helix(0.9, 7, 4, 0.25, m(C.brass, { metalness: 0.7 }), 0, 0, 0); r2.rotation.z = PI / 2; const g2 = new T.Group(); g2.add(r2); g2.add(cyl('x', 0.65, 0.65, 8.4, steel(), 0, 0, 0)); g2.position.set(0, 2.6, -1.1); p.add(g2); k.spin(g2, 'x', -3.75);
    p = part('Slide valve', 'Moves along under the rotors to bypass part of the gas back to suction. It turns capacity down from 100 % to about 10 % without stopping the machine.', [0, -4, 0]);
    p.add(box(3, 0.4, 1, m(C.red), 1.5, 0.9, 0));
    k.flow([[-2.6, 5.6, 0], [-2.6, 2.6, 0], [2.8, 2.6, 0], [2.8, -0.4, 0]], 0xdfe7ef, 20, 0.25);
    return k;
  };

  // ===== Concept: feedback control loop =====
  X.loop = () => {
    const k = make(), { part } = k;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; const cx = cv.getContext('2d'); const tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding;
    let p = part('Process (tank)', 'The thing being controlled: here the level in a tank. Water flows in at the top and out through the control valve. Every so often the inflow steps up or down, a disturbance the loop has to reject.', [0, 0, -4]);
    p.add(cyl('y', 1.8, 1.8, 5, m(C.grey, { transparent: true, opacity: 0.4 }), -3, 3, 0, { open: true })); const lvl = cyl('y', 1.7, 1.7, 1, m(C.water, { transparent: true, opacity: 0.8 }), -3, 1, 0); lvl.userData.keep = true; p.add(lvl); p.add(pipe([[-6, 6, 0], [-3, 6, 0], [-3, 5.4, 0]], 0.2, m(C.water))); p.add(pipe([[-3, 0.5, 0], [-3, 0, 0], [3, 0, 0], [6, 0, 0]], 0.25, m(C.water)));
    const spMark = tor(1.84, 0.035, m(0xffffff, { emissive: 0x888888 }), -3, 3, 0); spMark.userData.keep = true; p.add(spMark);
    p = part('Measurement (transmitter)', 'A level transmitter (LT) measures the process value, PV, and sends it as a 4–20 mA signal.', [-3, 3, 0]);
    p.add(box(0.7, 0.9, 0.7, m(C.blue), -0.9, 3, 0)); p.add(pipe([[-1.2, 1, 0], [-1.2, 5, 0]], 0.06, m(C.steel)));
    p = part('Controller', 'Compares PV with the setpoint, SP, and calculates an output, OP. Its screen shows the live values and a trend: watch the PV dip after a disturbance and the OP move to bring it back. Proportional action reacts to the size of the error, integral action removes the lasting offset.', [0, 4, 0]);
    p.add(box(3.4, 2.6, 0.5, m(C.dark), 1.5, 6.9, 0)); const scr = mesh(new T.PlaneGeometry(3.1, 2.3), new T.MeshBasicMaterial({ map: tex })); scr.position.set(1.5, 6.9, 0.26); p.add(scr);
    p = part('Final element (valve)', 'The controller output moves the control valve. More opening drains the tank faster; the loop closes because the new level is measured again.', [3, -2, 0]);
    p.add(sph(0.6, m(C.grey), 3, 0, 0)); const stem = cyl('y', 0.08, 0.08, 1, steel(), 3, 0.9, 0); p.add(stem); p.add(cyl('y', 0.8, 0.8, 0.5, m(C.yellow), 3, 1.6, 0));
    p = part('Signal wires', 'Dashed lines on a P&ID are signals, not process. PV travels to the controller, OP travels to the valve. Every loop has this same four-part shape.', [0, 2, 3]);
    p.add(pipe([[-0.55, 3, 0], [0.2, 3, 0], [0.2, 5.6, 0]], 0.04, m(0x5fd38a))); p.add(pipe([[2.8, 5.6, 0], [3, 5.6, 0], [3, 1.85, 0]], 0.04, m(0xff8a3d)));
    k.flow([[-0.55, 3, 0], [0.2, 3, 0], [0.2, 5.6, 0]], 0x5fd38a, 6, 0.4, 0.09); k.flow([[2.8, 5.6, 0], [3, 5.6, 0], [3, 1.85, 0]], 0xff8a3d, 6, 0.4, 0.09);
    k.flow([[-6, 6, 0], [-3, 6, 0], [-3, 2, 0]], C.water, 10, 0.3, 0.09); k.flow([[-3, 0.4, 0], [-3, 0, 0], [6, 0, 0]], C.water, 14, 0.3, 0.09);
    const st = { pv: 50, op: 50, i: 50, fin: 50, last: 0, draw: 0, hist: [], msg: '' }; const SP = 50;
    { const pre = (fin, sec) => { for (let q = 0; q < sec / 0.05; q++) { const e = st.pv - SP; st.i = Math.max(0, Math.min(100, st.i + e * 0.35 * 0.05)); st.op = Math.max(0, Math.min(100, st.i + e * 1.6)); st.pv = Math.max(2, Math.min(98, st.pv + (fin - st.op) * 0.9 * 0.05)); if (q % 4 === 0) { st.hist.push([st.pv, st.op]); if (st.hist.length > 90) st.hist.shift(); } } }; pre(50, 2); pre(32, 9); pre(50, 7); } // the screen opens with the last disturbance already on it
    k.hint = 'A disturbance hits every 14 seconds. Watch the level (PV, green) move away from the setpoint (SP, white line), and the controller swing the valve (OP, orange) to bring it back.';
    k.hud = () => `<b>LIC-100</b><span>SP <i>${SP.toFixed(1)}</i></span><span class="pv">PV <i>${st.pv.toFixed(1)}</i></span><span class="op">OP <i>${st.op.toFixed(0)}%</i></span><em class="${st.msg === 'Steady' ? 'ok' : 'warn'}">${st.msg}</em>`;
    k.anims.push(t => {
      const dt = Math.min(0.1, Math.max(0, t - st.last)); st.last = t; if (!dt) return;
      const cyc = Math.floor(t / 14) % 4; const fin = [50, 72, 50, 32][cyc]; st.msg = ['Steady', 'Inflow up', 'Steady', 'Inflow down'][cyc]; st.fin = fin;
      const e = st.pv - SP; st.i = Math.max(0, Math.min(100, st.i + e * 0.35 * dt)); st.op = Math.max(0, Math.min(100, st.i + e * 1.6));
      st.pv = Math.max(2, Math.min(98, st.pv + (st.fin - st.op) * 0.9 * dt));
      const h = 0.3 + st.pv / 100 * 4.4; lvl.scale.y = h; lvl.position.y = 0.5 + h / 2; spMark.position.y = 0.5 + 0.3 + SP / 100 * 4.4; stem.position.y = 0.9 + st.op / 100 * 0.3;
      if (t - st.draw > 0.2) { st.draw = t; st.hist.push([st.pv, st.op]); if (st.hist.length > 90) st.hist.shift();
        cx.fillStyle = '#0b1424'; cx.fillRect(0, 0, 256, 192); cx.font = '600 17px monospace'; cx.fillStyle = '#9fb6dc'; cx.fillText('LIC-100', 10, 22); cx.fillStyle = st.msg === 'Steady' ? '#7fe0a8' : '#ffb35c'; cx.textAlign = 'right'; cx.fillText(st.msg, 246, 22); cx.textAlign = 'left';
        cx.font = '600 15px monospace'; cx.fillStyle = '#fff'; cx.fillText('SP ' + SP.toFixed(1), 10, 46); cx.fillStyle = '#5fd38a'; cx.fillText('PV ' + st.pv.toFixed(1), 96, 46); cx.fillStyle = '#ff8a3d'; cx.fillText('OP ' + st.op.toFixed(0) + '%', 182, 46);
        cx.strokeStyle = '#25344f'; cx.strokeRect(10, 58, 236, 124); const yv = v => 180 - v / 100 * 120; cx.strokeStyle = '#ffffff'; cx.setLineDash([4, 4]); cx.beginPath(); cx.moveTo(10, yv(SP)); cx.lineTo(246, yv(SP)); cx.stroke(); cx.setLineDash([]);
        for (const [j, col] of [[1, '#ff8a3d'], [0, '#5fd38a']]) { cx.strokeStyle = col; cx.lineWidth = 2; cx.beginPath(); st.hist.forEach((hp, x) => { const X_ = 10 + x / 89 * 236; x ? cx.lineTo(X_, yv(hp[j])) : cx.moveTo(X_, yv(hp[j])); }); cx.stroke(); } cx.lineWidth = 1; tex.needsUpdate = true; }
    });
    return k;
  };

  // ===== Concept: distillation tray =====
  X.tray = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    k.hint = 'Vapour bubbles up through the froth on the middle tray while liquid zig-zags down through the downcomers. Tap a part to see what goes wrong with it.';
    const deckAt = (p, y, flip) => { const ts = flip ? 0.7 * PI : -0.3 * PI; p.add(cyl('y', 2.95, 2.95, 0.1, m(C.steel), 0, y, 0, { tl: 1.6 * PI, ts })); for (let i = 0; i < 46; i++) { const a = ts + 0.1 + rnd() * 1.4 * PI, r = 0.5 + rnd() * 2.2; p.add(cyl('y', 0.16, 0.16, 0.06, m(C.dark), Math.sin(a) * r, y + 0.1, Math.cos(a) * r, { seg: 10 })); } };
    let p = part('Column wall', 'One slice of a distillation column showing three trays. A column is a stack of these, each one a small step of separation.', [0, 0, -5]);
    p.add(cyl('y', 3, 3, 8.4, m(C.grey, { transparent: true, opacity: 0.3 }), 0, 4.2, 0, { open: true }));
    p = part('Tray deck and valves', 'Vapour rises through valves in the deck and bubbles through the liquid on it. That contact is where light components move into the vapour and heavy ones into the liquid.', [0, 0, 5]);
    deckAt(p, 3.6, false);
    p = part('Froth on the tray', 'Not calm liquid but a boiling froth held up by the outlet weir. Too much vapour blows it up to the tray above (jet flooding); too little lets liquid rain through the valves (weeping). Both show up as a change in column differential pressure.', [0, 2, 5]);
    p.add(cyl('y', 2.9, 2.9, 0.7, m(0x8fc4ef, { transparent: true, opacity: 0.45 }), 0, 4.05, 0, { tl: 1.6 * PI, ts: -0.3 * PI }));
    const bub = [], bm = m(0xf3f8ff, { transparent: true, opacity: 0.85 }); for (let i = 0; i < 70; i++) { const s = sph(0.1, bm, 0, 0, 0, { seg: 8, seg2: 6 }); s.userData.flow = true; k.root.add(s); const a = -0.3 * PI + 0.1 + rnd() * 1.4 * PI, r = 0.5 + rnd() * 2.2; bub.push({ s, x: Math.sin(a) * r, z: Math.cos(a) * r, ph: rnd() }); }
    p = part('Tray above and tray below', 'Liquid arrives from the tray above through its downcomer and leaves for the tray below through this one, so the liquid zig-zags down while the vapour goes straight up.', [0, 0, -3]);
    deckAt(p, 6.6, true); deckAt(p, 0.6, true);
    p = part('Downcomers and weirs', 'Liquid spills over the weir and down the downcomer to the next tray. The downcomer must keep a liquid seal at the bottom, or vapour short-circuits up it. If it backs up, the column floods.', [4, 0, 0]);
    p.add(box(0.1, 3, 3.6, m(C.steel), 2.2, 2.1, 0)); p.add(box(0.1, 0.7, 3.6, m(C.steel), 2.0, 4.0, 0)); p.add(box(0.1, 3, 3.6, m(C.steel), -2.2, 5.1, 0)); p.add(box(0.1, 0.7, 3.6, m(C.steel), -2.0, 7.0, 0));
    k.anims.push(t => { for (const b of bub) { const f = (t * 0.7 + b.ph) % 1; b.s.position.set(b.x + Math.sin(f * 9 + b.ph * 7) * 0.08, 3.75 + f * 2.6, b.z); b.s.scale.setScalar(f < 0.25 ? 0.6 + f * 2 : f < 0.3 ? 1.1 : Math.max(0.15, 1.1 - (f - 0.3) * 1.4)); } });
    k.flow([[-2.4, 6.8, 0.4], [-2.6, 6.6, 0.4], [-2.6, 3.9, 0.4], [-1.5, 4.1, 0.4], [1.9, 4.1, 0.4], [2.5, 3.9, 0.4], [2.6, 0.8, 0.4]], C.water, 24, 0.22, 0.1);
    return k;
  };

  // ===== Concept: cavitation =====
  X.cav = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Suction pipe', 'Cavitation starts here: if the pressure at the impeller eye falls below the liquid\'s vapour pressure, the liquid boils locally. The margin is called NPSH: available must stay above required.', [-4, 0, 0]);
    p.add(cyl('x', 0.8, 0.8, 5, m(C.grey, { transparent: true, opacity: 0.4 }), -4, 3, 0, { open: true }));
    p = part('Impeller', 'Vapour bubbles form at the low-pressure eye, then collapse violently as pressure rises along the vanes. The collapse pits the metal like it was shot-blasted.', [0, 0, 4]);
    const imp = new T.Group(); imp.add(cyl('x', 2, 2, 0.15, steel(), 0, 0, 0)); for (let i = 0; i < 6; i++) { const b = box(0.15, 1.5, 0.12, m(0x9aa3ab, { metalness: 0.8 }), 0.2, 0, 0); const g = new T.Group(); b.position.y = 1.1; b.rotation.x = 0.5; g.add(b); g.rotation.x = i * PI / 3; imp.add(g); } imp.position.set(-1.2, 3, 0); p.add(imp); k.spin(imp, 'x', 6);
    p = part('Volute casing', 'Collects the liquid and turns speed into pressure. Cavitation sounds like gravel in the pump; flow and discharge pressure become erratic.', [0, 0, -5]);
    p.add(tor(2.3, 0.6, m(C.blue, { transparent: true, opacity: 0.5 }), -1.2, 3, 0, 'x')); p.add(nozzle('y', 0.6, 2, m(C.blue), -1.2, 5, 0));
    p = part('What the operator does', 'Raise suction pressure: check the suction valve is fully open and the strainer clean, raise the suction vessel level, or cut the flow. Never throttle a pump on the suction side.', [0, 4, 0]);
    p.add(box(1.2, 0.8, 0.1, m(C.yellow), -5, 5, 0));
    const bub = []; const bm = m(0xffffff, { transparent: true, opacity: 0.8 }); for (let i = 0; i < 30; i++) { const s = sph(0.12, bm, 0, 0, 0, { seg: 8, seg2: 6 }); s.userData.flow = true; k.root.add(s); bub.push({ s, ph: Math.random() }); }
    k.anims.push(t => { for (const b of bub) { const f = (t * 0.4 + b.ph) % 1, a = b.ph * 20 + f * 6; const r = 0.3 + f * 1.6; b.s.position.set(-1.2, 3 + Math.cos(a) * r, Math.sin(a) * r); b.s.scale.setScalar(f < 0.5 ? 0.4 + f * 2 : Math.max(0.05, 2.4 - f * 3)); } });
    const cvs = document.createElement('canvas'); cvs.width = 256; cvs.height = 96; const g2 = cvs.getContext('2d'), tx = new T.CanvasTexture(cvs); tx.encoding = T.sRGBEncoding;
    const pan = mesh(new T.PlaneGeometry(3.4, 1.28), new T.MeshBasicMaterial({ map: tx })); pan.position.set(-4, 6.4, 0); p.add(pan);
    let lastD = -1, nNow = 6;
    k.hint = 'Watch the gauge: as the suction pressure falls, NPSH available drops below what the pump needs and vapour bubbles start to form and collapse on the impeller.';
    k.hud = () => `<b>NPSH available</b><span class="${nNow > 3.6 ? 'pv' : 'bad'}"><i>${nNow.toFixed(1)} m</i></span><span>required <i>3.0 m</i></span><em class="${nNow > 3.6 ? 'ok' : 'warn'}">${nNow > 3.6 ? 'OK' : 'Cavitating'}</em>`;
    k.anims.push(t => { const ph = (t % 18) / 18, npsh = ph < 0.5 ? 6 - ph * 2 * 5 : 1 + (ph - 0.5) * 2 * 5, req = 3; nNow = npsh; k.cavLevel = Math.max(0, Math.min(1, (req + 0.6 - npsh) / 2.2)); for (const b of bub) b.s.visible = b.ph < k.cavLevel + 0.02; if (t - lastD < 0.25) return; lastD = t;
      g2.fillStyle = '#0b1424'; g2.fillRect(0, 0, 256, 96); g2.font = '600 16px monospace'; g2.fillStyle = '#9fb6dc'; g2.fillText('NPSH available', 10, 22); const ok = npsh > req + 0.6; g2.fillStyle = ok ? '#7fe0a8' : '#ff6a5c'; g2.textAlign = 'right'; g2.fillText(npsh.toFixed(1) + ' m', 246, 22); g2.textAlign = 'left';
      g2.fillStyle = '#1b2a44'; g2.fillRect(10, 36, 236, 18); g2.fillStyle = ok ? '#2fae6f' : '#d9473a'; g2.fillRect(10, 36, 236 * npsh / 7, 18); g2.fillStyle = '#fff'; g2.fillRect(10 + 236 * req / 7, 32, 2, 26);
      g2.font = '600 14px monospace'; g2.fillStyle = ok ? '#7fe0a8' : '#ff8a7a'; g2.fillText(ok ? 'Required 3.0 m: OK' : 'Below required: CAVITATING', 10, 80); tx.needsUpdate = true; });
    k.flow([[-6.5, 3, 0.3], [-1.4, 3, 0.3]], C.water, 12, 0.3, 0.09);
    return k;
  };

  // ===== Pig launcher =====
  X.pig = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Launcher barrel', 'An oversized pipe section with a quick-opening closure. The pig is loaded here, then pushed into the pipeline by the product flow.', [0, 0, -4], { cut: true });
    p.add(cyl('x', 1.3, 1.3, 5, m(C.grey, { transparent: true, opacity: 0.55 }), -2.5, 2.2, 0, { open: true })); p.add(cyl('x', 0.8, 0.9, 1.4, m(C.grey), 0.6, 2, 0, { open: true })); p.add(cyl('x', 0.75, 0.75, 6, m(C.grey), 4.3, 2, 0, { open: true }));
    p = part('Quick-opening closure', 'The door. An interlock stops it opening while the barrel is under pressure; most pigging accidents happen when this is bypassed.', [-4, 0, 0]);
    p.add(cyl('x', 1.5, 1.5, 0.4, m(C.red), -5.1, 2.2, 0)); p.add(box(0.2, 1.6, 0.3, m(C.dark), -5.4, 2.2, 0));
    p = part('Pig', 'A cleaning or inspection tool that travels with the flow, scraping wax and water from the line. Intelligent pigs carry sensors that map corrosion along the whole pipeline.', [0, 3, 3]);
    const pig = new T.Group(); pig.add(cyl('x', 0.55, 0.55, 1.6, m(C.dark), 0, 0, 0)); for (const x of [-0.6, 0, 0.6]) pig.add(cyl('x', 0.72, 0.72, 0.12, m(C.orange), x, 0, 0)); pig.position.set(-2.5, 2.1, 0); p.add(pig);
    p = part('Kicker line and valves', 'Product is diverted behind the pig through the kicker line to launch it; the main valve and kicker valve sequence is a written procedure.', [0, 3, -3]);
    p.add(pipe([[-3.8, 3.4, 0], [-3.8, 4.4, 0], [3, 4.4, 0], [3, 2.7, 0]], 0.25, m(C.grey))); p.add(cyl('y', 0.4, 0.4, 0.6, m(C.yellow), 0, 4.4, 0));
    p = part('Pig signaller', 'A flag or magnetic sensor that trips when the pig passes, so you know it has left.', [3, 3, 0]);
    p.add(box(0.4, 0.6, 0.4, m(C.blue), 2.2, 2.9, 0));
    k.anims.push(t => { const f = (t % 8) / 8; pig.position.x = f < 0.3 ? -2.5 : -2.5 + (f - 0.3) / 0.7 * 9.5; pig.position.y = pig.position.x > 0 ? 2 : 2.1; });
    return k;
  };

  // ===== Sand filter / ion exchange vessel =====
  X.filter = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Vessel', 'A vertical pressure filter. Water enters at the top and passes down through layered media. The same vessel shape is used for ion exchange in demin plants.', [0, 0, -5], { cut: true });
    p.add(cyl('y', 2, 2, 6, m(C.blue), 0, 4.5, 0, { open: true })); p.add(head('y', 1, 2, m(C.blue), 0, 7.5, 0)); p.add(head('y', -1, 2, m(C.blue), 0, 1.5, 0)); for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI; p.add(box(0.3, 1.6, 0.3, m(C.dark), Math.cos(a) * 1.8, 0.6, Math.sin(a) * 1.8)); }
    p = part('Media layers', 'Fine sand or anthracite on top, coarser gravel below. Solids are trapped in the top layers, so the pressure drop climbs as the filter loads.', [0, 0, 5]);
    for (const [y, h, c] of [[5, 1.4, 0xd9c58e], [3.9, 0.8, 0xa99772], [3.2, 0.6, 0x7d7262]]) p.add(cyl('y', 1.95, 1.95, h, m(c, { roughness: 1 }), 0, y, 0));
    p = part('Underdrain nozzles', 'Slotted strainers in the bottom plate collect filtered water and hold the media in. During backwash they spread the reverse flow evenly.', [0, -3, 3]);
    p.add(cyl('y', 1.95, 1.95, 0.12, m(C.steel), 0, 2.8, 0)); for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; p.add(cyl('y', 0.08, 0.1, 0.4, m(C.dark), Math.cos(a) * 1.2, 2.6, Math.sin(a) * 1.2, { seg: 8 })); }
    p = part('Backwash valves', 'When the pressure drop is high, the flow is reversed upward to lift and clean the bed, and the dirty water goes to drain. The sequence is usually automatic.', [3, 0, 0]);
    p.add(pipe([[0, 9, 0], [0, 9.6, 0], [3, 9.6, 0]], 0.3, m(C.grey))); p.add(pipe([[0, 0.5, 0], [0, -0.2, 0], [3, -0.2, 0]], 0.3, m(C.grey))); p.add(cyl('y', 0.4, 0.4, 0.5, m(C.yellow), 2, 10, 0)); p.add(cyl('y', 0.4, 0.4, 0.5, m(C.yellow), 2, 0.2, 0));
    k.flow([[3, 9.6, 0], [0, 9.6, 0], [0, 6.2, 0.3], [0, 2.6, 0.3], [0, -0.2, 0], [3, -0.2, 0]], C.water, 22, 0.15);
    return k;
  };

  return X;
};
