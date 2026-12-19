/* Operator Arena · Kestrel Bay LNG: LNG equipment models for the 3D explorer.
   Procedural, built from named parts with an explode direction, like models.js. Our own teaching models. */
window.PortlineExtra3 = H => {
  const { T, PI, m, C, mesh, at, cyl, box, sph, tor, head, pipe, helix, flange, nozzle, make } = H;
  const steel = () => m(C.steel, { metalness: 0.8, roughness: 0.28 });
  const alu = () => m(0xd5dbe1, { metalness: 0.75, roughness: 0.32 });
  const frost = () => m(0xeef4fa, { roughness: 0.9, metalness: 0 });
  const conc = () => m(0xb7b2a8, { roughness: 0.95, metalness: 0 });
  const lng = () => m(0x6fd3ff, { transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0 });
  const lathe = (pts, mt, seg = 48) => mesh(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg), mt);
  const X = {};

  // ===== Spiral-wound main cryogenic heat exchanger =====
  X.mche = () => {
    const k = make(), { part } = k;
    let p = part('Pressure shell', 'An aluminium or stainless pressure shell up to 60 m tall and 5 m across. Mixed refrigerant boils on the shell side, falling as a film over the tube bundles and pulling heat out of everything inside the tubes.', [-6, 0, 0], { cut: true });
    p.add(cyl('y', 2.6, 2.6, 15, alu(), 0, 9, 0)); p.add(head('y', 1, 2.6, alu(), 0, 16.5, 0)); p.add(head('y', -1, 2.6, alu(), 0, 1.5, 0));
    p = part('Warm bundle', 'The lower tube bundle. Dried natural gas at about -35 °C (after propane precooling) and the warm part of the refrigerant are cooled to about -120 °C here. Thousands of small aluminium tubes are wound in helical layers around a central mandrel.', [5, -1, 0]);
    p.add(helix(1.6, 5.5, 9, 0.12, m(0x9aa6b2, { metalness: 0.8, roughness: 0.3 }), 0, 5.2, 0)); p.add(helix(1.2, 5.5, 9, 0.12, m(0x8c98a4, { metalness: 0.8, roughness: 0.3 }), 0, 5.2, 0)); p.add(helix(2.0, 5.5, 9, 0.12, m(0xa8b3bd, { metalness: 0.8, roughness: 0.3 }), 0, 5.2, 0));
    p = part('Cold bundle', 'The upper bundle takes the gas from about -120 °C down to -150 to -160 °C, where it is fully liquid. This is where temperature differences are tightest and where frozen water or CO₂ first blocks tubes.', [5, 2, 0]);
    p.add(helix(1.6, 5, 9, 0.11, m(0xc5ddf0, { metalness: 0.7, roughness: 0.3 }), 0, 11.6, 0)); p.add(helix(1.2, 5, 9, 0.11, m(0xb8d2e8, { metalness: 0.7, roughness: 0.3 }), 0, 11.6, 0)); p.add(helix(2.0, 5, 9, 0.11, m(0xd5e6f3, { metalness: 0.7, roughness: 0.3 }), 0, 11.6, 0));
    p = part('Central mandrel', 'The core pipe the tubes are wound around. It carries the weight of the bundles and keeps the winding pattern even, so every tube has the same length and the same pressure drop.', [0, 0, 5]);
    p.add(cyl('y', 0.45, 0.45, 13, steel(), 0, 8.4, 0));
    p = part('Refrigerant distributors', 'Spray headers above each bundle. The JT valve flashes the high-pressure refrigerant, and the distributor spreads the cold two-phase mixture evenly over the bundle. A bad distribution leaves part of the bundle warm.', [-4, 2, 4]);
    for (const y of [8.4, 14.6]) { p.add(tor(1.9, 0.14, steel(), 0, y, 0)); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; p.add(cyl('y', 0.05, 0.05, 0.4, steel(), Math.cos(a) * 1.9, y - 0.25, Math.sin(a) * 1.9)); } }
    p = part('Gas feed and LNG outlet nozzles', 'Feed gas enters the bottom of the tube side; LNG leaves from the top of the cold bundle to the JT or expander and the flash drum. Temperature here (TI-305 on the board) is the number the whole train is run to.', [0, 0, -5]);
    p.add(nozzle('x', 0.4, 2, steel(), 2.6, 3, 0)); p.add(nozzle('x', 0.4, 2, m(0x6fd3ff), 2.6, 15.8, 0)); p.add(nozzle('x', 0.5, 2, steel(), -2.6, 2.2, 0, -1));
    p = part('Cold box insulation and frost', 'In real plants the exchanger sits inside an insulated casing. Frost on the outside means the insulation has failed or a flange is leaking cold.', [-7, 0, -4]);
    for (let i = 0; i < 5; i++) p.add(tor(2.61, 0.05, frost(), 0, 3 + i * 3.2, 0));
    p.add(box(6.6, 0.6, 6.6, conc(), 0, 0.3, 0));
    k.flow([[4.6, 3, 0], [1.6, 3, 0], [1.6, 15.8, 0], [4.6, 15.8, 0]], 0x6fd3ff, 26, 0.12);
    k.flow([[0, 15, 1.9], [0, 9, 1.9], [0, 2.2, 1.9], [-4.6, 2.2, 0]], 0xb48cff, 22, 0.15);
    k.yaw = 0.8; return k;
  };

  // ===== Full-containment LNG storage tank =====
  X.lngt = () => {
    const k = make(), { part } = k, R = 7, Hh = 7.5;
    let p = part('Outer concrete wall', 'Pre-stressed concrete, about 80 cm thick. If the inner tank ever leaks, this wall holds the full volume of LNG and its vapour. That is what makes the tank "full containment".', [0, 0, -9], { cut: true });
    p.add(cyl('y', R + 0.5, R + 0.5, Hh, conc(), 0, Hh / 2 + 0.5, 0, { open: true }));
    p = part('Concrete dome roof', 'A concrete dome on a steel liner closes the outer tank. The pumps, valves and every nozzle come through the roof: an LNG tank has no openings below the liquid, so a broken pipe can never drain it.', [0, 6, 0], { cut: true });
    p.add(sph(R + 0.5, conc(), 0, Hh + 0.5 - (R + 0.5) * Math.cos(0.8), 0, { tl: 0.8 }));
    p = part('9 % nickel inner tank', 'The inner tank that actually holds the LNG at -162 °C. Ordinary steel would turn brittle as glass at that temperature; 9 % nickel steel stays tough.', [0, 0, 6], { cut: true });
    p.add(cyl('y', R - 0.7, R - 0.7, Hh - 1.2, m(0x8f969d, { metalness: 0.8, roughness: 0.35 }), 0, (Hh - 1.2) / 2 + 1.1, 0, { open: true }));
    p = part('Perlite insulation and suspended deck', 'The gap between the walls is filled with expanded perlite; an aluminium deck hung from the roof carries glass-wool on top. Heat still leaks in, boiling off about 0.05 % of the tank per day. That vapour is the boil-off gas.', [0, 3, 6]);
    p.add(cyl('y', R - 0.7, R - 0.7, 0.2, m(0xe9e3d0), 0, Hh - 0.05, 0)); p.add(cyl('y', R + 0.3, R - 0.5, Hh - 1, m(0xe8e2cd, { transparent: true, opacity: 0.35 }), 0, (Hh - 1) / 2 + 1, 0, { open: true }));
    p = part('LNG inventory', 'The liquid. Its density depends on composition, which is why rundown of a heavier LNG into a lighter one can form layers. If the layers suddenly mix, the tank can produce many times its normal boil-off: a rollover.', [0, 0, 0]);
    const liq = cyl('y', R - 0.8, R - 0.8, 1, lng(), 0, 0, 0); p.add(liq);
    const layer = cyl('y', R - 0.8, R - 0.8, 1, m(0x2e8fd0, { transparent: true, opacity: 0.6 }), 0, 0, 0); p.add(layer);
    p = part('Base slab and heating', 'The tank stands on an insulated base slab with heating cables. Without heat, the ground under the tank would freeze, swell and lift the foundation.', [0, -3, 0]);
    p.add(cyl('y', R + 1, R + 1, 1, conc(), 0, 0.5, 0)); for (let i = 0; i < 6; i++) p.add(tor(1 + i * 1.2, 0.05, m(C.red), 0, 1.02, 0));
    p = part('In-tank pumps and columns', 'Submerged pumps sit at the bottom of steel pump columns. They are lowered and lifted out through the roof on cables while the tank stays in service.', [5, 4, 0]);
    for (const x of [-2, 2]) { p.add(cyl('y', 0.35, 0.35, Hh + 1, steel(), x, (Hh + 1) / 2 + 1, -2)); p.add(cyl('y', 0.6, 0.6, 1, m(C.blue), x, 1.8, -2)); }
    p = part('Roof platform and relief valves', 'Pressure and vacuum relief valves, the BOG outlet and the level gauges live on the roof platform. Tank pressure is held a little above atmospheric (PI-503, in mbarg).', [0, 8, 4]);
    p.add(box(6, 0.2, 3, m(C.dark), 0, Hh + 3.2, 2)); for (const x of [-2, 0, 2]) p.add(cyl('y', 0.3, 0.3, 1.2, m(C.yellow), x, Hh + 3.9, 2.5)); p.add(box(1.2, Hh + 3.2, 1.2, m(C.dark), R + 1.4, (Hh + 3.2) / 2, 0));
    k.anims.push(t => { const lv = 0.55 + 0.15 * Math.sin(t * 0.2), h = lv * (Hh - 1.5); liq.scale.y = h * 0.6; liq.position.y = 1.1 + h * 0.6 / 2 + h * 0.4; layer.scale.y = h * 0.4; layer.position.y = 1.1 + h * 0.2; });
    k.flow([[0, Hh + 3, 0], [0, Hh + 4.8, 0], [6, Hh + 4.8, 0]], 0xd0e6ff, 14, 0.2);
    return k;
  };

  // ===== Moss-type LNG carrier =====
  X.carrier = () => {
    const k = make(), { part } = k;
    let p = part('Hull', 'A double hull about 290 m long. The space between the hulls is ballast; it protects the cargo tanks in a collision or grounding.', [0, -3, 0], { cut: true });
    const hull = box(30, 4, 5, m(0x2a3138), 0, 2, 0); p.add(hull); p.add(box(30.02, 1.3, 5.04, m(0x8c2a22), 0, 0.65, 0)); p.add(box(30, 0.18, 5.1, m(0x6f7a72), 0, 4.05, 0)); for (const z of [2.5, -2.5]) p.add(box(26, 0.5, 0.08, m(0xd9dcdf), -1, 4.4, z)); p.add(box(30.04, 0.08, 5.06, m(0xf2f2ee), 0, 3.4, 0));
    const sh = new T.Shape(); sh.moveTo(0, -2.5); sh.quadraticCurveTo(3.2, -2.2, 4.5, 0); sh.quadraticCurveTo(3.2, 2.2, 0, 2.5); sh.lineTo(0, -2.5); const bow = mesh(new T.ExtrudeGeometry(sh, { depth: 4.1, bevelEnabled: false }), m(0x2a3138)); bow.rotation.x = -PI / 2; at(bow, 15, 0, 0); p.add(bow);
    p = part('Moss spherical tanks', 'Four or five aluminium spheres sit in skirts, half above deck under weather covers. A sphere has no corners where sloshing LNG can hit, so it can sail part-full.', [0, 5, 0]);
    for (const x of [-9, -3, 3, 9]) { p.add(sph(2.4, m(0xe9ecef, { roughness: 0.6 }), x, 5.2, 0, { tl: PI / 2 })); p.add(cyl('y', 2.4, 2.4, 1.1, m(0xe9ecef), x, 4.65, 0)); p.add(cyl('y', 0.35, 0.35, 0.8, m(0xb9c1c9), x, 7.9, 0)); p.add(tor(2.42, 0.06, m(0x9aa3ab), x, 5.2, 0)); }
    p.add(pipe([[-11, 4.4, 1.6], [11, 4.4, 1.6]], 0.12, m(0xb9c1c9))); p.add(pipe([[-11, 4.6, 1.9], [11, 4.6, 1.9]], 0.09, m(0xb9c1c9)));
    p = part('Cargo inside a sphere', 'Cut open, the sphere holds LNG at about -160 °C and slightly above atmospheric pressure. The ship\'s cargo level (LC-SHIP on the jetty screen) is measured here.', [0, 9, 4]);
    const cg = sph(2.2, lng(), 3, 5.2, 0); p.add(cg);
    p = part('Cargo manifold', 'Midships, on both sides: three liquid connections and one vapour return in the middle. The shore loading arms couple here.', [0, 3, 5]);
    for (let i = 0; i < 4; i++) p.add(cyl('y', 0.22, 0.22, 1.2, i === 1 ? m(C.yellow) : steel(), -1 + i * 0.7, 4.8, 2.3)); p.add(box(3.2, 0.15, 0.9, m(C.dark), 0, 4.25, 2.1));
    p = part('Accommodation and bridge', 'Crew quarters, the bridge and the cargo control room, at the stern. From here the cargo officer runs the ship side of the loading: pumps, tank pressure, ballast.', [-4, 2, 0]);
    p.add(box(3.5, 4.5, 4.4, m(0xf2f2ee), -13, 6.3, 0)); p.add(box(4, 0.8, 5.6, m(0xf2f2ee), -12.8, 8.9, 0)); for (let i = 0; i < 5; i++) p.add(box(0.05, 0.4, 4.42, m(0x1d2833), -11.24, 5 + i * 0.8, 0)); p.add(box(1.2, 0.5, 5.6, m(0x1d2833), -11.3, 8.9, 0)); p.add(cyl('y', 0.6, 0.7, 2.5, m(0x2a3138), -14.2, 10, 0));
    p = part('Steam turbine or dual-fuel engines', 'Older carriers burn their own boil-off in boilers for a steam turbine. Newer ones use dual-fuel engines or reliquefy the boil-off and sail on fuel oil.', [-6, -2, -5]);
    p.add(box(4, 1.6, 2.5, m(C.blue), -12, 1.8, 0));
    k.anims.push(t => { k.root.position.y = Math.sin(t * 0.5) * 0.08; k.root.rotation.x = Math.sin(t * 0.4) * 0.008; });
    k.yaw = 0.5; return k;
  };

  // ===== Cryogenic marine loading arm with ERS =====
  X.arms = () => {
    const k = make(), { part } = k, yel = () => m(0xe0b43a, { roughness: 0.5, metalness: 0.4 });
    let p = part('Riser, turntable and base', 'A vertical steel riser bolted to the jetty head carries the LNG line up from the trestle. A slewing bearing on top lets the whole arm turn left and right to follow the ship along the berth.', [0, -2, -4]);
    p.add(box(4, 0.5, 4, conc(), 0, 0.25, 0)); p.add(cyl('y', 0.75, 0.9, 8, m(0xe0b43a), 0, 4.5, 0)); p.add(cyl('y', 1.3, 1.3, 0.5, m(C.dark), 0, 8.6, 0)); p.add(nozzle('x', 0.45, 2, steel(), 0.8, 1.6, 0));
    const inner = new T.Group(); at(inner, 0, 9.2, 0);
    p = part('Inner arm and counterweight', 'The long inner boom. Behind the pivot a concrete counterweight balances the arm so the ship\'s manifold carries almost none of its weight, which matters because the ship rises several metres as it loads.', [0, 3, 4]);
    inner.add(cyl('x', 0.38, 0.38, 8, yel(), 3.8, 0, 0)); inner.add(cyl('x', 0.15, 0.15, 8, steel(), 3.8, 0.6, 0)); inner.add(box(1.2, 1.2, 0.3, m(C.dark), 0, 0, 0.6)); inner.add(cyl('x', 0.2, 0.2, 3, m(C.dark), -1.6, 0, 0)); inner.add(box(1.8, 1.8, 1.6, conc(), -3.2, 0, 0)); p.add(inner);
    p = part('Apex swivel and outer arm', 'At the apex a cryogenic swivel joint lets the outer arm hang and pivot. The outer arm is kept vertical-ish by a pantograph cable so the coupler stays level.', [5, 1, 0]);
    const outer = new T.Group(); outer.add(sph(0.6, steel(), 0, 0, 0)); outer.add(cyl('y', 0.35, 0.35, 6, yel(), 0, -3.2, 0)); outer.add(tor(0.45, 0.12, steel(), 0, -6.3, 0, 'z', PI)); p.add(outer);
    p = part('Triple swivel (style 80)', 'Three swivel joints at right angles give the coupler full freedom: the ship can roll, surge and sway within the operating envelope without bending the pipe.', [6, -1, 3]);
    const sw = new T.Group(); sw.add(sph(0.42, steel(), 0, 0, 0)); sw.add(cyl('x', 0.3, 0.3, 0.8, steel(), 0.4, 0, 0)); sw.add(sph(0.42, steel(), 0.8, 0, 0)); sw.add(cyl('y', 0.3, 0.3, 0.8, steel(), 0.8, -0.4, 0)); sw.add(sph(0.42, steel(), 0.8, -0.8, 0)); p.add(sw);
    p = part('Emergency release system (ERS)', 'Two ball valves with a powered emergency release coupling (PERC) between them. If the ship drifts past the release limit, both valves snap shut and the collar opens: arm and ship separate in seconds with only a cupful of LNG spilled.', [7, -2, 5]);
    const ers = new T.Group(); ers.add(cyl('y', 0.5, 0.5, 0.5, m(C.red), 0, 0, 0)); ers.add(sph(0.34, steel(), 0, 0, 0.45)); ers.add(cyl('y', 0.58, 0.58, 0.18, m(C.dark), 0, -0.38, 0)); ers.add(cyl('y', 0.5, 0.5, 0.5, m(C.red), 0, -0.75, 0)); ers.add(sph(0.34, steel(), 0, -0.75, 0.45)); ers.add(box(0.3, 0.6, 0.3, yel(), 0.6, -0.38, 0)); p.add(ers);
    p = part('Quick connect / disconnect coupler (QCDC)', 'Hydraulic jaws clamp the arm flange to the ship\'s manifold without bolts. Before loading, nitrogen purges the air out and the connection is leak-tested.', [7, -4, 0]);
    const qc = new T.Group(); qc.add(cyl('y', 0.45, 0.6, 0.6, m(C.dark), 0, 0, 0)); for (let i = 0; i < 4; i++) { const a = i / 4 * 2 * PI; qc.add(box(0.15, 0.5, 0.15, yel(), Math.cos(a) * 0.62, -0.1, Math.sin(a) * 0.62)); } p.add(qc);
    p = part('Ship manifold and drip tray', 'The ship\'s cargo manifold flange, with a stainless drip tray and water curtain below it. Cold LNG drips would crack ordinary deck steel.', [3, -3, -4]);
    p.add(box(4, 0.2, 3, m(0x7f8a95, { metalness: 0.6 }), 8.6, 0.6, 0)); p.add(cyl('y', 0.45, 0.45, 1.6, steel(), 8.6, 1.5, 0)); p.add(box(4.4, 0.5, 3.4, m(0x2a3138), 8.6, 0.25, 0));
    k.anims.push(t => { const a = 0.22 + Math.sin(t * 0.45) * 0.06; inner.rotation.z = a; const ex = Math.cos(a) * 7.8, ey = 9.2 + Math.sin(a) * 7.8; outer.position.set(ex, ey, 0); sw.position.set(ex + 0.05, ey - 6.7, 0); ers.position.set(ex + 0.85, ey - 8.3, 0); qc.position.set(ex + 0.85, ey - 9.6, 0); });
    k.flow([[0.8, 1.6, 0], [0, 1.6, 0], [0, 9.2, 0], [7.5, 11, 0], [7.5, 3.5, 0], [8.6, 2.3, 0]], 0x6fd3ff, 26, 0.16);
    k.yaw = 0.9; return k;
  };

  // ===== Gas turbine driven refrigerant compressor =====
  X.gt = () => {
    const k = make(), { part } = k;
    let p = part('Air intake and filter house', 'A big filter house cleans tonnes of air a second. On hot or dusty days the filters load up and the turbine loses power, which directly cuts LNG production.', [-4, 4, 0], { cut: true });
    p.add(box(3.5, 5, 4.5, m(0xcfd5da), -11, 5, 0));
    p = part('Axial air compressor', 'Rows of blades squeeze the air about 15 to 1. Hot ambient air is less dense, so the same machine moves less mass: the main reason LNG plants produce less in summer.', [0, 3, 3]);
    p.add(cyl('x', 1.2, 0.8, 4, m(0x9aa3ab, { metalness: 0.8, roughness: 0.3 }), -7, 2.6, 0)); const rot1 = new T.Group(); for (let i = 0; i < 6; i++) rot1.add(tor(1.05 - i * 0.05, 0.06, steel(), -8.6 + i * 0.6, 0, 0, 'x')); at(rot1, 0, 2.6, 0); p.add(rot1); k.spin(rot1, 'x', 10);
    p = part('Combustors', 'Fuel gas (boil-off and end flash gas) burns in the compressed air. Low fuel gas pressure trips the turbine: watch PI-704 on the utilities screen.', [0, 4, -3]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; p.add(cyl('x', 0.3, 0.3, 1.5, m(C.brass), -4.4, 2.6 + Math.cos(a) * 1.3, Math.sin(a) * 1.3)); }
    p = part('Power turbine and exhaust', 'Hot gas expands through the turbine and turns the shaft. Exhaust temperature (TI-402) is the limit the control system protects: too hot and the blades creep.', [2, 2, 0], { cut: true });
    p.add(cyl('x', 1.0, 1.5, 3, m(0x7f6a5a, { metalness: 0.7 }), -2, 2.6, 0)); p.add(box(2, 6, 2.5, m(0x7a7f85), 0, 6, 0));
    p = part('Load coupling and gearbox', 'A flexible coupling connects the turbine to the compressor. The shaft runs at several thousand rpm; vibration and axial position probes guard the bearings.', [0, -2, 3]);
    p.add(cyl('x', 0.4, 0.4, 2.2, m(C.yellow), 1.6, 2.6, 0));
    p = part('Centrifugal refrigerant compressor', 'A barrel compressor with several impellers. It pulls refrigerant vapour back from the cold box and pushes it to the air coolers. Too little flow and it surges: the anti-surge valve (FV-404) recycles gas to prevent it.', [5, 0, 0], { cut: true });
    p.add(cyl('x', 1.6, 1.6, 4.5, m(C.blue), 5, 2.6, 0)); p.add(nozzle('y', 0.7, 2, steel(), 4, 4.2, 0)); p.add(nozzle('y', 0.6, 2, steel(), 6.4, 4.2, 0));
    const imp = new T.Group(); for (let i = 0; i < 4; i++) imp.add(cyl('x', 1.2, 0.6, 0.4, m(C.brass), 3.4 + i * 1.1, 0, 0)); at(imp, 0, 2.6, 0); p.add(imp); k.spin(imp, 'x', 8);
    p = part('Lube oil console', 'Pumps, coolers and filters supply oil to every bearing. The auxiliary pump (P-407B) starts automatically if header pressure falls; without it the string trips in seconds.', [0, -2, -4]);
    p.add(box(4, 1.4, 2, m(C.oil), 2, 0.7, -3)); p.add(box(16, 0.4, 4, m(C.dark), -2, 0.2, 0));
    k.flow([[4, 6.5, 0], [4, 3.2, 0], [6.4, 3.2, 0], [6.4, 6.5, 0]], 0xb48cff, 16, 0.2);
    return k;
  };

  // ===== Finger-type slug catcher =====
  X.slug = () => {
    const k = make(), { part } = k;
    let p = part('Inlet manifold', 'The pipeline splits here into several identical fingers. Splitting slows the flow so liquid drops out of the gas.', [-4, 0, 0]);
    p.add(cyl('z', 0.6, 0.6, 9, steel(), -8, 1.4, 0)); p.add(nozzle('x', 0.7, 3, steel(), -8, 1.4, 0, -1));
    p = part('Fingers', 'Long, slightly sloped pipes, often more than a metre across and a hundred metres long. The slope lets liquid run downhill while gas leaves from the high end. A slug of liquid pushed in by pigging fills them like a buffer.', [0, 3, 0]);
    for (let i = 0; i < 5; i++) { const f = cyl('x', 0.55, 0.55, 15, steel(), 0, 1.4, -3.6 + i * 1.8); f.rotation.z = PI / 2 - 0.03; p.add(f); }
    p = part('Gas risers', 'Small risers at the high end take the gas off each finger to the gas header. Gas goes on to the plant at pipeline pressure (PI-104).', [0, 5, 0]);
    for (let i = 0; i < 5; i++) p.add(cyl('y', 0.25, 0.25, 2.5, steel(), -6, 2.8, -3.6 + i * 1.8)); p.add(cyl('z', 0.45, 0.45, 9, steel(), -6, 4, 0));
    p = part('Liquid storage section', 'The low end of every finger. Level here (LI-102) is held by draining condensate to the stabiliser and condensate tank. If a slug arrives faster than you drain it, the high-high level shuts the inlet ESD valve.', [5, -1, 0]);
    const liq = new T.Group(); for (let i = 0; i < 5; i++) liq.add(cyl('x', 0.5, 0.5, 5, m(0xc2a35a, { transparent: true, opacity: 0.8 }), 5, 1.1, -3.6 + i * 1.8)); p.add(liq);
    p = part('Supports and sleepers', 'Concrete sleepers carry the fingers. Each finger can slide on its supports as it expands with temperature.', [0, -3, 0]);
    for (let x = -6; x <= 7; x += 3.2) p.add(box(0.8, 0.6, 10, conc(), x, 0.3, 0));
    k.anims.push(t => { const s = 0.6 + 0.4 * Math.sin(t * 0.35); liq.scale.set(s, 1, 1); liq.position.x = (1 - s) * 5; });
    k.flow([[-11, 1.4, 0], [-8, 1.4, 0], [-8, 1.4, 1.8], [6, 1.2, 1.8]], 0xc2a35a, 18, 0.15);
    k.flow([[-6, 1.6, -3.6], [-6, 4, -3.6], [-6, 4, 4.5]], 0xd0e6ff, 14, 0.2);
    return k;
  };

  // ===== Molecular sieve dryers =====
  X.sieve = () => {
    const k = make(), { part } = k;
    let p = part('Adsorber vessels', 'Two (or three) tall vessels. One dries the gas while the other is regenerated. Gas going to the cold box must hold less than 1 ppm water, or ice blocks the exchanger within hours.', [0, 0, -5], { cut: true });
    for (const x of [-2.5, 2.5]) { p.add(cyl('y', 1.6, 1.6, 7, steel(), x, 4.8, 0)); p.add(head('y', 1, 1.6, steel(), x, 8.3, 0)); p.add(head('y', -1, 1.6, steel(), x, 1.3, 0)); }
    p = part('Molecular sieve beads', 'Beads of synthetic zeolite with pores of 4 ångström. Water molecules fit in the pores and stick; methane is too big. A mass-transfer zone moves down the bed as it loads up (XI-209 on the board).', [0, 0, 5]);
    const b1 = cyl('y', 1.5, 1.5, 1, m(0xd9c9a0), -2.5, 0, 0), b2 = cyl('y', 1.5, 1.5, 1, m(0xd9c9a0), 2.5, 0, 0); p.add(b1, b2);
    const wet = cyl('y', 1.52, 1.52, 1, m(0x7fa6c8), -2.5, 0, 0); p.add(wet);
    p = part('Support grid and ceramic balls', 'Layers of ceramic balls hold the beads up and spread the flow. If beads break up into dust, the bed pressure drop climbs and dust is carried downstream.', [0, -2, 4]);
    for (const x of [-2.5, 2.5]) p.add(cyl('y', 1.5, 1.5, 0.4, m(0xeeeeee), x, 1.6, 0));
    p = part('Switching valves', 'Large automatic valves swap the beds on a timed sequence. A valve that sticks stops the sequence: then the online bed saturates and water breaks through.', [0, 2, 5]);
    for (const x of [-2.5, 2.5]) for (const y of [9.6, 0.6]) p.add(box(0.9, 0.7, 0.9, m(C.yellow), x, y, 1.8));
    p = part('Regeneration gas heater', 'Dry gas is heated to about 280 °C (by hot oil) and blown up through the off-line bed, driving the water out. It is then cooled, the water knocked out, and recycled.', [5, 0, 0]);
    p.add(box(1.6, 3, 1.6, m(C.red), 6, 2.5, 0));
    k.anims.push(t => { const q = (t * 0.08) % 1, H = 6.4 * q; wet.scale.y = Math.max(0.01, H); wet.position.y = 8 - H / 2; b1.scale.y = 6.4; b1.position.y = 4.8; b2.scale.y = 6.4; b2.position.y = 4.8; });
    k.flow([[-2.5, 10.5, 0], [-2.5, 0.5, 0], [-5, 0.5, 0]], 0xd0e6ff, 18, 0.15);
    k.flow([[6, 4, 0], [2.5, 0.5, 0], [2.5, 10.5, 0]], C.red, 16, 0.15);
    return k;
  };

  // ===== BOG compressor =====
  X.bogc = () => {
    const k = make(), { part } = k;
    let p = part('Suction knock-out drum', 'Catches any LNG droplets in the boil-off gas. Liquid entering a compressor wrecks it, so a high level here trips the machine.', [-4, 0, 0], { cut: true });
    p.add(cyl('y', 1, 1, 4, steel(), -6, 3, 0)); p.add(head('y', 1, 1, steel(), -6, 5, 0)); p.add(head('y', -1, 1, steel(), -6, 1, 0));
    p = part('Cryogenic compressor casing', 'Boil-off gas arrives at about -150 °C and slightly above atmospheric pressure. The casing and impellers are made for those temperatures; the machine compresses the gas to fuel-gas pressure for the turbines.', [0, 3, 0], { cut: true });
    p.add(cyl('x', 1.4, 1.4, 4, m(0xd9e2ea, { metalness: 0.6 }), 0, 2.6, 0));
    const imp = new T.Group(); for (let i = 0; i < 2; i++) imp.add(cyl('x', 1.1, 0.5, 0.5, m(C.brass), -0.8 + i * 1.6, 0, 0)); at(imp, 0, 2.6, 0); p.add(imp); k.spin(imp, 'x', 8);
    p = part('Electric motor', 'A large motor drives the compressor. When tank pressure (PI-503) rises, the controller opens the compressor inlet (FV-505) or starts the second machine.', [5, 0, 0]);
    p.add(cyl('x', 1.3, 1.3, 3.5, m(C.blue), 4.6, 2.6, 0));
    p = part('Discharge cooler and recycle', 'Gas leaves warm. Some is cooled and recycled to keep the compressor out of surge when boil-off is low.', [0, 2, -4]);
    p.add(pipe([[1.6, 4.2, 0], [1.6, 5.4, 0], [-3, 5.4, 0], [-3, 3, 0], [-1.6, 3, 0]], 0.2, steel())); p.add(box(1.6, 0.8, 1.2, m(C.dark), -1, 5.4, 0));
    p = part('Skid', 'The whole package sits on one steel skid with its own lube oil and controls.', [0, -2, 0]);
    p.add(box(14, 0.4, 3.5, m(C.dark), -0.5, 0.2, 0));
    k.flow([[-6, 6.5, 0], [-6, 6.5, 0.1], [-2, 2.6, 0], [2, 2.6, 0], [2, 6, 0]], 0xd0e6ff, 16, 0.2);
    return k;
  };

  // ===== Mercury guard bed =====
  X.hgbed = () => {
    const k = make(), { part } = k;
    let p = part('Vessel', 'A fixed-bed vessel right after the inlet. Natural gas can carry micrograms of mercury; that is enough to attack the aluminium of the cold box and crack it.', [-4, 0, 0], { cut: true });
    p.add(cyl('y', 1.8, 1.8, 6, steel(), 0, 4.2, 0)); p.add(head('y', 1, 1.8, steel(), 0, 7.2, 0)); p.add(head('y', -1, 1.8, steel(), 0, 1.2, 0));
    p = part('Sulphided sorbent', 'Metal sulphide on alumina binds mercury chemically and keeps it. The bed is not regenerated: when the outlet analyser (AI-107) shows breakthrough, the bed is replaced at the next shutdown.', [4, 0, 0]);
    const bed = cyl('y', 1.7, 1.7, 4.5, m(0x3c3a36), 0, 4, 0); p.add(bed);
    p = part('Outlet analyser', 'A mercury analyser samples the outlet. It should read close to zero; a rising value means the bed is saturating or channelling.', [0, 3, 4]);
    p.add(box(0.8, 1.2, 0.6, m(C.yellow), 2.2, 5.5, 0));
    p = part('Inlet distributor and support', 'Spreads the gas over the bed so it does not channel through one side.', [0, 3, 0]);
    p.add(tor(1.2, 0.1, steel(), 0, 6.6, 0)); p.add(cyl('y', 1.75, 1.75, 0.3, m(0xeeeeee), 0, 1.6, 0));
    k.flow([[0, 9, 0], [0, 1, 0], [3, 1, 0]], 0xd0e6ff, 16, 0.15);
    return k;
  };

  // ===== Plate-fin (brazed aluminium) heat exchanger =====
  X.pfhe = () => {
    const k = make(), { part } = k;
    let p = part('Brazed core', 'Aluminium plates and corrugated fins brazed into one block. Several streams flow through alternate layers, so one block can exchange heat between five or six streams at once. Used in many LNG processes in place of a spiral-wound exchanger.', [0, 0, 0], { cut: true });
    for (let i = 0; i < 12; i++) p.add(box(3, 8, 0.3, m(i % 2 ? 0xd5dbe1 : 0xb5c0ca, { metalness: 0.7, roughness: 0.35 }), 0, 4.5, -1.8 + i * 0.33));
    p = part('Headers', 'Half-pipe headers welded on the core collect each stream from its layers.', [3, 0, 0]);
    for (const [y, z] of [[8, 1.2], [1, 1.2], [8, -1.2], [1, -1.2], [4.5, 2.2]]) p.add(cyl('z', 0.45, 0.45, 1.2, alu(), 1.4, y, z));
    p = part('Cold box casing', 'The core sits inside a steel box filled with perlite. A small nitrogen purge keeps moisture out of the insulation.', [-5, 0, 0], { cut: true });
    p.add(box(6, 10, 6, m(0x9aa3ab, { transparent: true, opacity: 0.3 }), 0, 5, 0));
    p = part('Thermal stress risk', 'Fast temperature changes crack the brazed joints. Cool-down and warm-up rates are limited to a few degrees a minute (TI-308 on the liquefaction screen shows the rate).', [0, 0, 5]);
    p.add(box(3.1, 0.2, 4.1, m(C.red), 0, 8.6, 0));
    k.flow([[0, 9, 0.5], [0, 0.4, 0.5]], 0x6fd3ff, 14, 0.2); k.flow([[0, 0.4, -0.5], [0, 9, -0.5]], C.red, 14, 0.2);
    return k;
  };

  // ===== Submerged in-tank LNG pump =====
  X.itp = () => {
    const k = make(), { part } = k;
    let p = part('Pump column', 'A steel pipe from the tank roof to the tank floor. The pump hangs at the bottom on its cable and the column is also the discharge pipe.', [-3, 0, 0], { cut: true });
    p.add(cyl('y', 0.9, 0.9, 7, m(0x9aa3ab, { transparent: true, opacity: 0.45 }), 0, 4.5, 0, { open: true })); p.add(flange('y', 1.2, steel(), 0, 8.1, 0));
    p = part('Submerged motor', 'The motor runs inside the LNG, which cools it. No shaft seal is needed, which is why an LNG pump can run for years without leaking.', [3, 0, 0], { cut: true });
    p.add(cyl('y', 0.7, 0.7, 1.8, m(C.blue), 0, 2.2, 0));
    p = part('Impeller stages', 'Several stages build pressure to send LNG to the jetty. Pump cooldown and minimum flow protection matter: dry running destroys it in seconds.', [3, 2, 0]);
    const imp = new T.Group(); for (let i = 0; i < 3; i++) imp.add(cyl('y', 0.6, 0.3, 0.3, m(C.brass), 0, i * 0.45, 0)); at(imp, 0, 3.4, 0); p.add(imp); k.spin(imp, 'y', 10);
    p = part('Foot valve', 'A spring-loaded valve at the bottom of the column. It opens when the pump sits on it and closes when the pump is lifted, sealing the tank.', [0, -2, 0]);
    p.add(cyl('y', 0.85, 0.85, 0.4, m(C.yellow), 0, 1, 0));
    p = part('Power cable and lifting', 'The pump hangs from a cable. Maintenance lifts it out through the roof with the tank full; the column is purged with nitrogen first.', [0, 4, 0]);
    p.add(cyl('y', 0.05, 0.05, 5, m(0x222222), 0.3, 6, 0)); p.add(box(1.6, 0.5, 1.2, m(C.yellow), 0, 9, 0));
    p.add(box(4, 0.4, 4, conc(), 0, 0.2, 0));
    k.flow([[0.5, 1.4, 0], [0.5, 4.5, 0], [0.6, 8, 0], [3, 8, 0]], 0x6fd3ff, 20, 0.25); p.add(pipe([[0.9, 8, 0], [3, 8, 0]], 0.3, steel()));
    return k;
  };

  // ===== Propane kettle chiller =====
  X.kettle = () => {
    const k = make(), { part } = k;
    let p = part('Kettle shell', 'A shell larger than the tube bundle, so liquid propane pools around the tubes and boils. The vapour space above lets propane vapour separate before going back to the compressor.', [0, 0, -5], { cut: true });
    p.add(cyl('x', 2.2, 2.2, 10, steel(), 0, 3, 0)); p.add(head('x', 1, 2.2, steel(), 5, 3, 0)); p.add(head('x', -1, 2.2, steel(), -5, 3, 0));
    p = part('Boiling propane pool', 'Propane boils at a temperature set by its pressure. Lower the compressor suction pressure (PI-409) and the propane boils colder. That is how precooling temperature is controlled.', [0, 0, 4]);
    const pool = cyl('x', 2.1, 2.1, 9.6, m(0xb8a0ff, { transparent: true, opacity: 0.4 }), 0, 2.6, 0, { tl: PI * 0.55, ts: PI * 0.725 }); p.add(pool);
    p = part('Tube bundle', 'The feed gas or mixed refrigerant flows through the tubes and is cooled to about -35 °C.', [0, -2, 4]);
    for (let i = 0; i < 9; i++) p.add(cyl('x', 0.12, 0.12, 9.4, m(0xc8d0d8, { metalness: 0.7 }), 0, 1.9 + (i % 3) * 0.4, -0.5 + Math.floor(i / 3) * 0.5));
    p = part('Vapour outlet and level control', 'Vapour goes back to the propane compressor. A level controller keeps the bundle covered; too high a level and liquid is carried to the compressor.', [0, 3, 0]);
    p.add(nozzle('y', 0.6, 1.5, steel(), 0, 5.2, 0)); p.add(box(0.6, 0.8, 0.5, m(C.yellow), 3, 5.4, 0));
    const bub = []; for (let i = 0; i < 12; i++) { const b = sph(0.12, m(0xffffff, { transparent: true, opacity: 0.7 }), 0, 0, 0); bub.push(b); p.add(b); }
    k.anims.push(t => bub.forEach((b, i) => { const q = (t * 0.6 + i / 12) % 1; b.position.set(-4 + (i * 0.73) % 8, 2.2 + q * 1.7, ((i * 0.37) % 1.4) - 0.7); }));
    p.add(box(10, 0.4, 3, m(C.dark), 0, 0.3, 0));
    return k;
  };

  // ===== Open rack vaporiser (receiving terminals) =====
  X.orv = () => {
    const k = make(), { part } = k;
    let p = part('Finned aluminium panels', 'At import terminals LNG is turned back into gas. LNG flows up inside finned aluminium tubes while seawater runs down the outside and warms it.', [0, 0, 4]);
    for (let i = 0; i < 10; i++) p.add(box(0.2, 7, 1.2, m(0xd5dbe1, { metalness: 0.6 }), -4.5 + i, 4.5, 0));
    p = part('Seawater troughs', 'Troughs at the top spill seawater evenly over both faces of the panels. The water cools a few degrees and returns to the sea.', [0, 3, 0]);
    p.add(box(10.5, 0.5, 2.4, m(C.dark), 0, 8.3, 0));
    p = part('LNG inlet and gas outlet headers', 'LNG enters the bottom header at -160 °C and leaves the top as gas above 0 °C, ready for the grid.', [0, -2, -4]);
    p.add(cyl('x', 0.35, 0.35, 11, m(0x6fd3ff), 0, 1, 0)); p.add(cyl('x', 0.35, 0.35, 11, steel(), 0, 8, -0.9));
    p.add(box(12, 0.6, 3, conc(), 0, 0.3, 0));
    const drops = []; for (let i = 0; i < 20; i++) { const d = sph(0.08, m(C.water, { transparent: true, opacity: 0.7 }), 0, 0, 0); drops.push(d); p.add(d); }
    k.anims.push(t => drops.forEach((d, i) => { const q = (t * 0.5 + i / 20) % 1; d.position.set(-4.5 + (i % 10), 8 - q * 7, i < 10 ? 0.7 : -0.7); }));
    return k;
  };

  // ===== Concept: the C3MR liquefaction cycle =====
  X.c3mr = () => {
    const k = make(), { part } = k;
    let p = part('Propane precooling', 'Step one: boiling propane at several pressure levels cools the gas and the mixed refrigerant to about -35 °C.', [-4, 0, 0]);
    p.add(cyl('x', 1, 1, 4, m(0xb8a0ff), -6, 2, 0));
    p = part('Main cryogenic exchanger', 'Step two: the mixed refrigerant (nitrogen, methane, ethane, propane) boils over a range of temperatures, matching the cooling curve of natural gas. That close match is why C3MR is efficient.', [0, 3, 0]);
    p.add(cyl('y', 1.2, 1.2, 8, alu(), 0, 5, 0));
    p = part('MR compressor', 'Step three: the warm refrigerant vapour is compressed and cooled by air, then sent back through the exchanger and expanded across the JT valve to boil again.', [4, 0, 0]);
    p.add(cyl('x', 1, 1, 3, m(C.blue), 5, 2, 0)); p.add(box(1.2, 1.2, 1.2, m(C.yellow), 2.2, 8.4, 0));
    p = part('LNG product', 'The gas leaves at about -160 °C as a liquid with 1/600 of its volume as gas.', [0, 0, 4]);
    p.add(cyl('y', 0.9, 0.9, 1.6, lng(), 0, 0.8, 3));
    k.flow([[-9, 2, 0], [-4, 2, 0], [0, 1.5, 0], [0, 9, 0], [0, 9, 3], [0, 1.6, 3]], 0x6fd3ff, 26, 0.12);
    k.flow([[5, 3.5, 0], [5, 9.5, 0], [2.2, 8.4, 0], [1.2, 8.4, 0], [0.5, 1.5, 0], [5, 0.6, 0], [5, 1.5, 0]], 0xb48cff, 22, 0.12);
    p.add(box(16, 0.3, 7, m(C.dark), 0, 0, 1));
    return k;
  };

  // ===== Concept: rollover =====
  X.rollover = () => {
    const k = make(), { part } = k;
    let p = part('Tank shell', 'A see-through LNG tank, so you can watch the layers inside.', [0, 0, -6], { cut: false });
    p.add(cyl('y', 5, 5, 8, m(0xb7b2a8, { transparent: true, opacity: 0.18, roughness: 0.9 }), 0, 4, 0, { open: true }));
    p = part('Light upper layer', 'Lighter, colder LNG on top. It boils at the surface and keeps the tank pressure steady.', [0, 3, 0]);
    const up = cyl('y', 4.8, 4.8, 2, m(0x9fe4ff, { transparent: true, opacity: 0.55 }), 0, 5, 0); p.add(up);
    p = part('Heavy lower layer', 'Denser LNG, for example from a heavier cargo or from bottom filling. Heat leaking in warms it, but it cannot boil because of the weight of liquid above. Its density slowly falls toward that of the top layer (XI-507 tracks the difference).', [0, -3, 0]);
    const lo = cyl('y', 4.8, 4.8, 3, m(0x1f6fb0, { transparent: true, opacity: 0.7 }), 0, 2.5, 0); p.add(lo);
    p = part('Rollover', 'When the densities match, the layers suddenly mix. The superheated bottom liquid reaches the surface and flashes: boil-off can jump to ten or twenty times normal and lift the relief valves. Prevent it by top-filling heavy LNG, recirculating and watching the density profile.', [0, 6, 4]);
    const bub = []; for (let i = 0; i < 18; i++) { const b = sph(0.2, m(0xffffff, { transparent: true, opacity: 0.6 }), 0, 0, 0); bub.push(b); p.add(b); }
    k.anims.push(t => { const ph = (t * 0.08) % 1, mix = ph > 0.7 ? (ph - 0.7) / 0.3 : 0; lo.material.color.setRGB(0.12 + mix * 0.5, 0.43 + mix * 0.4, 0.69 + mix * 0.3); bub.forEach((b, i) => { const q = (t * 0.9 + i / 18) % 1; b.visible = mix > 0; b.position.set(Math.cos(i * 2.1) * 3 * ((i % 5) / 5 + 0.2), 1.5 + q * 5, Math.sin(i * 2.1) * 3 * ((i % 5) / 5 + 0.2)); }); });
    p.add(cyl('y', 5.5, 5.5, 0.4, conc(), 0, 0.2, 0));
    return k;
  };

  return X;
};
