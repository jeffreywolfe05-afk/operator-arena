/* Portline equipment explorer: detailed procedural 3D models you can take apart, cut open and run.
   Every model is built from named parts. Each part has a description and an explode direction. */
window.Models = (() => {
  const T = THREE, PI = Math.PI;
  // ---------- materials and shape helpers ----------
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const m = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ roughness: 0.55, metalness: 0.25, side: T.DoubleSide }, o, { color: lin(c) }));
  const C = { steel: 0xb9c1c9, dark: 0x4a525b, blue: 0x2f6fb5, red: 0xc8452c, brass: 0xc9a24a, refr: 0xd8b48c, insul: 0xd6dadd, rubber: 0x26292c, green: 0x3f8f5a, yellow: 0xf2b632, oil: 0x6b4a2b, water: 0x3b8bd6, white: 0xeef1f3, copper: 0xc47a45, grey: 0x8a939b, orange: 0xe8792e };
  const mesh = (g, mt) => { const o = new T.Mesh(g, mt); o.castShadow = true; o.receiveShadow = true; return o; };
  const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
  const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
  // cylinders along an axis, centred at (x,y,z)
  const cyl = (ax, r1, r2, len, mt, x, y, z, o = {}) => { const g = new T.CylinderGeometry(r1, r2, len, o.seg || 36, 1, !!o.open, o.ts || 0, o.tl || 2 * PI); const k = mesh(g, mt); at(k, x, y, z); if (ax === 'x') k.rotation.z = -PI / 2; if (ax === 'z') k.rotation.x = PI / 2; return k; };
  const box = (w, h, d, mt, x, y, z) => at(mesh(new T.BoxGeometry(w, h, d), mt), x, y, z);
  const sph = (r, mt, x, y, z, o = {}) => at(mesh(new T.SphereGeometry(r, o.seg || 32, o.seg2 || 20, 0, 2 * PI, 0, o.tl || PI), mt), x, y, z);
  const tor = (r, t, mt, x, y, z, ax = 'y', arc = 2 * PI) => { const k = at(mesh(new T.TorusGeometry(r, t, 12, 48, arc), mt), x, y, z); if (ax === 'y') k.rotation.x = PI / 2; if (ax === 'x') k.rotation.y = PI / 2; return k; };
  // elliptical head: a half sphere squashed to 2:1, facing along +/- axis
  const head = (ax, sign, r, mt, x, y, z) => { const k = at(mesh(new T.SphereGeometry(r, 36, 14, 0, 2 * PI, 0, PI / 2), mt), x, y, z); k.scale.set(1, 0.5, 1); if (ax === 'x') k.rotation.z = -sign * PI / 2; if (ax === 'y' && sign < 0) k.rotation.x = PI; if (ax === 'z') k.rotation.x = sign * PI / 2; return k; };
  const pipe = (pts, r, mt) => { const path = new T.CurvePath(); for (let i = 1; i < pts.length; i++) path.add(new T.LineCurve3(new T.Vector3(...pts[i - 1]), new T.Vector3(...pts[i]))); return mesh(new T.TubeGeometry(path, Math.max(8, pts.length * 10), r, 14, false), mt); };
  const helix = (r, h, turns, t, mt, x, y, z) => { const pts = []; for (let i = 0; i <= turns * 24; i++) { const a = i / 24 * 2 * PI; pts.push(new T.Vector3(Math.cos(a) * r, i / (turns * 24) * h - h / 2, Math.sin(a) * r)); } return at(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), turns * 24, t, 8, false), mt), x, y, z); };
  const flange = (ax, r, mt, x, y, z) => { const g = new T.Group(); g.add(cyl(ax, r, r, r * 0.35, mt, 0, 0, 0, { seg: 24 })); const bm = new T.MeshStandardMaterial({ color: lin(0x9aa3ab), metalness: 0.85, roughness: 0.35 }), n = r > 1 ? 12 : 8; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * PI, u = Math.cos(a) * r * 0.8, v = Math.sin(a) * r * 0.8; g.add(cyl(ax, r * 0.075, r * 0.075, r * 0.6, bm, ...(ax === 'x' ? [0, u, v] : ax === 'y' ? [u, 0, v] : [u, v, 0]), { seg: 6 })); } g.position.set(x, y, z); return g; };
  const nozzle = (ax, r, len, mt, x, y, z, sg = 1) => { const g = new T.Group(); const d = (ax === 'x' ? [1, 0, 0] : ax === 'y' ? [0, 1, 0] : [0, 0, 1]).map(v => v * sg); g.add(cyl(ax, r, r, len, mt, x + d[0] * len / 2, y + d[1] * len / 2, z + d[2] * len / 2, { seg: 20 })); g.add(flange(ax, r * 1.7, mt, x + d[0] * len, y + d[1] * len, z + d[2] * len)); return g; };

  // ---------- model builder ----------
  const SHELL = /shell|casing|cover|body|bonnet|head$|radiant box|convection|drum$|stator|wall|channel$|housing|actuator$|furnace and burner/i;
  function make() {
    const root = new T.Group(), parts = [], spins = [], flows = [], anims = [];
    const part = (name, desc, ex = [0, 0, 0], o = {}) => { const g = new T.Group(); g.userData = { name, desc, ex: new T.Vector3(...ex), cut: o.cut != null ? o.cut : SHELL.test(name) }; root.add(g); parts.push(g); return g; };
    const spin = (obj, ax = 'x', speed = 6) => spins.push({ obj, ax, speed });
    // flow particles moving along a polyline, in model coordinates
    const flow = (pts, color, n = 18, speed = 0.25, size = 0.11) => { const path = new T.CurvePath(); for (let i = 1; i < pts.length; i++) path.add(new T.LineCurve3(new T.Vector3(...pts[i - 1]), new T.Vector3(...pts[i]))); const mt = new T.MeshBasicMaterial({ color: lin(color), transparent: true, opacity: 0.9 }); const geo = new T.SphereGeometry(size, 10, 8); const ps = []; for (let i = 0; i < n; i++) { const p = new T.Mesh(geo, mt); p.userData.flow = true; root.add(p); ps.push(p); } flows.push({ path, ps, speed, on: () => true }); return flows[flows.length - 1]; };
    return { root, parts, spins, flows, anims, part, spin, flow };
  }

  const B = {};
  // ===== Centrifugal pump =====
  B.pump = () => {
    const k = make(), { part } = k;
    let p = part('Baseplate', 'A rigid steel frame grouted to the concrete foundation. It holds pump and motor in exact alignment, because a few hundredths of a millimetre of misalignment wrecks bearings and seals.', [0, -2.2, 0]);
    p.add(box(15, 0.45, 4.2, m(C.dark), -1, 0.22, 0)); p.add(box(15, 0.2, 0.3, m(C.dark), -1, 0.55, 1.95)); p.add(box(15, 0.2, 0.3, m(C.dark), -1, 0.55, -1.95));
    p = part('Electric motor', 'A totally enclosed fan-cooled induction motor. The stator windings make a rotating magnetic field that drags the rotor round at just under synchronous speed, about 2950 rpm on 50 Hz.', [-4.5, 0, 0]);
    p.add(cyl('x', 1.75, 1.75, 5.2, m(C.blue), -5.2, 2.6, 0));
    for (let i = 0; i < 10; i++) p.add(box(4.8, 0.12, 0.12, m(C.blue), -5.2, 2.6 + Math.cos(i / 10 * PI) * 1.85, Math.sin(i / 10 * PI) * 1.85));
    p.add(cyl('x', 1.6, 1.75, 1.1, m(C.dark), -8.3, 2.6, 0)); p.add(box(1.4, 0.9, 1.4, m(C.blue), -4.6, 4.7, 0));
    p.add(box(4, 0.9, 0.4, m(C.blue), -5.2, 1.05, 1.3)); p.add(box(4, 0.9, 0.4, m(C.blue), -5.2, 1.05, -1.3));
    p = part('Flexible coupling', 'Joins the motor shaft to the pump shaft. The flexible element absorbs small misalignment and lets the two shafts be separated for maintenance without moving the motor.', [0, 3, 0]);
    const cpl = new T.Group(); cpl.add(cyl('x', 0.75, 0.75, 0.6, m(C.yellow), -0.1, 0, 0)); cpl.add(cyl('x', 0.75, 0.75, 0.6, m(C.yellow), -1.4, 0, 0)); cpl.add(cyl('x', 0.55, 0.55, 0.7, m(C.rubber), -0.75, 0, 0)); cpl.position.y = 2.6; p.add(cpl); k.spin(cpl);
    p = part('Shaft', 'A hardened steel shaft that carries the impeller. It must stay stiff: if it deflects, the impeller rubs the wear rings and the seal faces open up.', [0, -1.6, 0]);
    const sh = cyl('x', 0.28, 0.28, 7, m(C.steel, { metalness: 0.7, roughness: 0.3 }), 1.8, 2.6, 0); p.add(sh); k.spin(sh);
    p = part('Bearing housing', 'Holds two rolling-element bearings in an oil bath. The radial bearing carries the weight and hydraulic load, the thrust bearing takes the axial push from the impeller. The sight glass shows the oil level.', [0, 3.2, 0]);
    p.add(cyl('x', 1.05, 1.05, 3.2, m(C.red), 1.7, 2.6, 0)); p.add(box(2.6, 1.6, 0.5, m(C.red), 1.7, 1.4, 0)); p.add(cyl('z', 0.25, 0.25, 0.2, m(0x9ad1ff, { transparent: true, opacity: 0.8 }), 1.7, 2.3, 1.1));
    p = part('Mechanical seal', 'Stops the pumped liquid leaking out along the shaft. A rotating carbon face is pressed by springs against a stationary silicon-carbide face; a liquid film a micron thick lubricates the gap.', [0.6, 2.6, 2.2]);
    p.add(cyl('x', 0.62, 0.62, 0.35, m(0x333333), 3.65, 2.6, 0)); p.add(cyl('x', 0.62, 0.62, 0.25, m(C.white), 3.95, 2.6, 0)); p.add(helix(0.5, 0.5, 4, 0.05, m(C.steel), 3.35, 2.6, 0)); p.children[2].rotation.z = PI / 2;
    p = part('Casing cover', 'Bolts to the volute and closes the back of the pump. The seal chamber is machined into it.', [1.6, 0, 0]);
    p.add(cyl('x', 2.35, 2.35, 0.3, m(C.red), 4.2, 2.6, 0));
    p = part('Impeller', 'The heart of the pump. Liquid enters at the eye, the spinning vanes fling it outward and give it velocity. Head rises with the square of tip speed, which is why a bigger impeller or a faster motor gives more pressure.', [3.2, 0, 0]);
    const imp = new T.Group(); imp.add(cyl('x', 1.75, 1.75, 0.12, m(C.brass, { metalness: 0.7, roughness: 0.3 }), -0.35, 0, 0));
    imp.add(mesh(new T.LatheGeometry([new T.Vector2(0.75, 0.3), new T.Vector2(1.0, 0.25), new T.Vector2(1.75, 0.1)], 36), m(C.brass, { metalness: 0.7, roughness: 0.3 }))); imp.children[1].rotation.z = -PI / 2;
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; const v = box(0.55, 1.05, 0.1, m(C.brass, { metalness: 0.7, roughness: 0.3 }), 0, Math.cos(a) * 1.15, Math.sin(a) * 1.15); v.rotation.x = -a + 0.55; imp.add(v); }
    imp.add(cyl('x', 0.4, 0.4, 0.7, m(C.brass), 0, 0, 0)); imp.position.set(4.75, 2.6, 0); p.add(imp); k.spin(imp, 'x', 6);
    p = part('Volute casing', 'The spiral casing collects the fast liquid off the impeller and slows it gradually, turning velocity into pressure (Bernoulli). The discharge nozzle points up, the suction nozzle faces the impeller eye.', [6, 0, 0]);
    for (let i = 0; i < 12; i++) { const vs = mesh(new T.TorusGeometry(1.85 + i * 0.035, 0.42 + i * 0.04, 14, 8, 2 * PI / 12 + 0.04), m(C.red)); vs.rotation.set(0, PI / 2, PI / 2 + i * 2 * PI / 12); at(vs, 4.85, 2.6, 0); p.add(vs); } p.add(cyl('x', 2.0, 2.0, 1.3, m(C.red), 4.85, 2.6, 0, { open: true }));
    p.add(cyl('y', 0.7, 0.7, 2.4, m(C.red), 4.85, 4.9, 2.0)); p.add(flange('y', 1.15, m(C.red), 4.85, 6.1, 2.0));
    p.add(cyl('x', 0.85, 1.0, 2.2, m(C.red), 6.6, 2.6, 0)); p.add(flange('x', 1.4, m(C.red), 7.75, 2.6, 0)); p.add(box(1.6, 1.6, 2, m(C.red), 4.85, 1.0, 0));
    k.flow([[10, 2.6, 0], [5.2, 2.6, 0], [4.9, 2.6, 0], [4.85, 0.8, 0], [4.85, 2.6, -2.05], [4.85, 4.4, 0], [4.85, 3.6, 2.0], [4.85, 7.5, 2.0]], C.water, 26, 0.2);
    return k;
  };
  // ===== Control valve (globe) =====
  B.cv = () => {
    const k = make(), { part } = k;
    let p = part('Valve body', 'A cast globe body. Flow enters, turns up through the seat and leaves the other side. The S-shaped path is what lets a small plug movement throttle the flow precisely.', [0, -2.6, 0]);
    const bd = sph(1.7, m(C.grey), 0, 0, 0); bd.scale.set(1.25, 1, 1); p.add(bd); p.add(cyl('x', 0.8, 0.8, 5.6, m(C.grey), 0, 0, 0, { open: true })); p.add(flange('x', 1.35, m(C.grey), -2.8, 0, 0)); p.add(flange('x', 1.35, m(C.grey), 2.8, 0, 0)); p.add(box(0.2, 1.6, 2.4, m(C.grey), 0, -0.55, 0));
    p = part('Seat ring', 'A hardened ring screwed into the body. The plug closes against it; the seat class (for example Class IV or VI) says how tight it seals when shut.', [0, -1.1, 2.4]);
    p.add(tor(0.62, 0.12, m(C.steel, { metalness: 0.8, roughness: 0.25 }), 0, 0.25, 0));
    p = part('Plug and stem', 'The contoured plug sets the flow area. Its profile gives the valve its characteristic: equal-percentage plugs add the same percentage of flow for each step of travel, which suits most process loops.', [0, 1.6, 0]);
    const plug = new T.Group(); plug.add(mesh(new T.LatheGeometry([new T.Vector2(0.05, -0.55), new T.Vector2(0.45, -0.35), new T.Vector2(0.62, 0.05), new T.Vector2(0.62, 0.35), new T.Vector2(0.2, 0.45)], 32), m(C.steel, { metalness: 0.8, roughness: 0.25 }))); plug.add(cyl('y', 0.13, 0.13, 6.2, m(C.steel, { metalness: 0.8, roughness: 0.25 }), 0, 3.4, 0)); plug.position.y = 0.75; p.add(plug);
    k.anims.push(t => { plug.position.y = 0.75 + 0.35 + 0.35 * Math.sin(t * 0.8); });
    p = part('Bonnet', 'Bolted to the top of the body. It guides the stem and holds the packing box.', [0, 3.2, 0]);
    p.add(cyl('y', 0.75, 0.9, 1.6, m(C.grey), 0, 2.2, 0)); p.add(flange('y', 1.35, m(C.grey), 0, 1.5, 0));
    p = part('Packing', 'Rings of graphite or PTFE squeezed around the stem by the packing follower. They stop process fluid escaping along the moving stem. Over-tightened packing causes stick-slip and a loop that hunts.', [1.8, 3.2, 0]);
    for (let i = 0; i < 4; i++) p.add(tor(0.22, 0.07, m(0x333333), 0, 2.5 + i * 0.16, 0));
    p = part('Yoke', 'The frame that ties the actuator to the bonnet and carries the travel indicator.', [0, 4.6, -1.8]);
    p.add(box(0.25, 2.6, 0.5, m(C.yellow), 0.75, 4.2, 0)); p.add(box(0.25, 2.6, 0.5, m(C.yellow), -0.75, 4.2, 0)); p.add(box(1.8, 0.3, 0.8, m(C.yellow), 0, 3.0, 0));
    p = part('Diaphragm actuator', 'Air from the positioner pushes on a rubber diaphragm, which moves the stem against the spring. Most are air-to-open, spring-to-close, so on loss of air the valve fails safe.', [0, 6.6, 0]);
    const lc = mesh(new T.LatheGeometry([new T.Vector2(0.3, 0), new T.Vector2(2.3, 0.15), new T.Vector2(2.4, 0.45)], 40), m(C.yellow)); at(lc, 0, 5.6, 0); p.add(lc);
    const uc = mesh(new T.LatheGeometry([new T.Vector2(2.4, 0), new T.Vector2(2.3, 0.35), new T.Vector2(0.5, 1.0), new T.Vector2(0.01, 1.05)], 40), m(C.yellow)); at(uc, 0, 6.05, 0); p.add(uc); p.add(tor(2.42, 0.08, m(C.dark), 0, 6.05, 0));
    p = part('Diaphragm and spring', 'The fabric-reinforced diaphragm converts air pressure into force; the range spring sets how much pressure gives full travel (typically 0.2 to 1.0 bar).', [0, 9.2, 2]);
    p.add(cyl('y', 2.25, 2.25, 0.06, m(C.rubber), 0, 6.05, 0)); p.add(helix(0.9, 0.75, 5, 0.08, m(C.steel), 0, 6.5, 0));
    p = part('Positioner', 'A smart positioner compares the controller output (4–20 mA) with the measured stem position and adjusts the air to the diaphragm until they match. It overcomes friction and gives diagnostics.', [2.6, 4.2, 0]);
    p.add(box(1.1, 1.3, 0.9, m(C.blue), 1.6, 4.4, 0)); p.add(cyl('z', 0.3, 0.3, 0.1, m(C.white), 1.6, 4.6, 0.5)); p.add(pipe([[1.6, 5.05, 0], [1.6, 5.8, 0], [0.5, 7.0, 0]], 0.05, m(C.copper)));
    k.flow([[-5, 0, 0], [-1.2, 0, 0], [-0.3, -0.6, 0], [0, 0.2, 0], [0.3, 0.9, 0], [1.2, 0, 0], [5, 0, 0]], C.water, 22, 0.22);
    return k;
  };
  // ===== ESD ball valve =====
  B.xv = () => {
    const k = make(), { part } = k;
    let p = part('Valve body', 'A full-bore trunnion body. When open, the ball bore lines up with the pipe and the valve is almost invisible to the flow.', [0, -2.4, 0]);
    const bd = sph(1.8, m(C.grey), 0, 0, 0); p.add(bd); p.add(cyl('x', 1.0, 1.0, 6, m(C.grey), 0, 0, 0, { open: true })); p.add(flange('x', 1.6, m(C.grey), -3, 0, 0)); p.add(flange('x', 1.6, m(C.grey), 3, 0, 0));
    p = part('Ball', 'A polished ball with a hole through it. A quarter turn takes it from fully open to fully shut. Trunnion mounting stops line pressure pushing it hard against the downstream seat.', [0, 0, 3.6]);
    const ball = new T.Group(); ball.add(sph(1.3, m(C.steel, { metalness: 0.9, roughness: 0.15 }), 0, 0, 0)); ball.add(cyl('x', 0.85, 0.85, 2.7, m(0x1c1f22), 0, 0, 0)); p.add(ball);
    p = part('Seats', 'Spring-loaded seat rings press on the ball from both sides, giving a tight shut-off that is tested at every proof test.', [0, -1.2, 2.4]);
    p.add(tor(1.05, 0.14, m(C.rubber), -1.2, 0, 0, 'x')); p.add(tor(1.05, 0.14, m(C.rubber), 1.2, 0, 0, 'x'));
    p = part('Stem', 'Transmits the actuator torque to the ball. Anti-blowout design means pressure can never push it out of the body.', [0, 2.2, 0]);
    const st = cyl('y', 0.25, 0.25, 3, m(C.steel), 0, 2.4, 0); p.add(st);
    p = part('Spring-return actuator', 'A scotch-yoke actuator. Instrument air compresses the spring pack to open the valve. When the safety system dumps the air, the spring slams it shut in a few seconds: fail-closed, the safe state.', [0, 5.2, 0]);
    p.add(box(2, 1.6, 1.6, m(C.yellow), 0, 4.6, 0)); p.add(cyl('x', 0.8, 0.8, 3.6, m(C.yellow), -2.8, 4.6, 0)); p.add(cyl('x', 0.65, 0.65, 2, m(C.yellow), 1.9, 4.6, 0));
    p = part('Solenoid and limit switches', 'The solenoid valve holds air on the actuator while it is energised by the safety system (de-energise to trip). Limit switches tell the control room OPEN or CLOSED.', [2.6, 5.4, 1.8]);
    p.add(box(0.7, 0.9, 0.7, m(C.blue), 2.2, 5.9, 0)); p.add(cyl('y', 0.45, 0.45, 0.45, m(C.dark), 0, 5.7, 0)); p.add(box(0.15, 0.5, 0.15, m(C.red), 0, 6.15, 0));
    const f = k.flow([[-6, 0, 0], [6, 0, 0]], C.oil, 24, 0.25);
    k.anims.push(t => { const ph = t % 10, a = ph < 4 ? 0 : ph < 5 ? (ph - 4) * PI / 2 : ph < 8 ? PI / 2 : (9 - Math.min(9, ph)) * PI / 2; ball.rotation.y = a; f.open = a < 0.4; });
    f.on = () => f.open !== false;
    return k;
  };
  // ===== Shell-and-tube heat exchanger =====
  B.hx = () => {
    const k = make(), { part } = k, L = 12; k.cutDefault = true;
    let p = part('Shell', 'The outer pressure vessel. The shell-side fluid (here hot crude residue) flows around the outside of the tubes, steered back and forth by the baffles.', [0, 0, -5]);
    p.add(cyl('x', 2, 2, L, m(C.steel), 0, 2.6, 0, { open: true })); p.add(flange('x', 2.5, m(C.steel), -L / 2, 2.6, 0)); p.add(flange('x', 2.5, m(C.steel), L / 2, 2.6, 0));
    p.add(nozzle('y', 0.55, 1.4, m(C.steel), 4, 4.5, 0)); p.add(nozzle('y', 0.55, 1.4, m(C.steel), -4, 0.7, 0, -1));
    [-3.5, 3.5].forEach(x => p.add(box(1, 1.4, 3, m(C.dark), x, 0.7, 0)));
    p = part('Tube bundle', 'Dozens of small tubes carry the tube-side fluid (cold crude). Heat passes through the thin tube walls. The bundle slides out of the shell for cleaning, because fouling inside the tubes is what kills heat transfer.', [-13, 0, 0]);
    const bun = new T.Group(); const tm = m(C.copper, { metalness: 0.6, roughness: 0.35 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6 + r * 4; i++) { const a = i / (6 + r * 4) * 2 * PI, rr = 0.35 + r * 0.38; bun.add(cyl('x', 0.09, 0.09, L - 0.2, tm, 0, Math.cos(a) * rr, Math.sin(a) * rr, { seg: 8 })); }
    bun.add(cyl('x', 1.95, 1.95, 0.25, m(C.grey), -L / 2 + 0.15, 0, 0)); bun.add(cyl('x', 1.95, 1.95, 0.25, m(C.grey), L / 2 - 0.15, 0, 0));
    for (let i = 1; i < 6; i++) { const b = cyl('x', 1.92, 1.92, 0.08, m(C.dark), -L / 2 + i * L / 6, 0, 0, { tl: 1.45 * PI, ts: i % 2 ? 0.27 * PI : 1.27 * PI }); bun.add(b); }
    for (const z of [-0.9, 0.9]) bun.add(cyl('x', 0.06, 0.06, L, m(C.steel), 0, -1.6, z, { seg: 6 }));
    bun.position.y = 2.6; p.add(bun);
    p = part('Baffles', 'Segmental baffles (shown as part of the bundle) hold the tubes and force the shell-side fluid to cross the tubes several times. Crossflow gives much better heat transfer than flow along the tubes.', [0, 0, 0]);
    p = part('Channel head', 'The front end. A pass partition plate splits it so tube-side fluid goes in through the lower half of the tubes and comes back through the upper half: a two-pass exchanger.', [-18, 0, 0]);
    p.add(cyl('x', 2, 2, 1.8, m(C.blue), -L / 2 - 1.1, 2.6, 0, { open: true })); p.add(head('x', -1, 2, m(C.blue), -L / 2 - 2, 2.6, 0)); p.add(box(1.8, 0.12, 3.9, m(C.dark), -L / 2 - 1.1, 2.6, 0));
    p.add(nozzle('y', 0.5, 1.3, m(C.blue), -L / 2 - 1.1, 4.5, 0)); p.add(nozzle('y', 0.5, 1.3, m(C.blue), -L / 2 - 1.1, 0.7, 0, -1));
    p = part('Rear head', 'A floating head closes the far end of the tubes and is free to move, so the tubes can grow with heat without cracking the tubesheet.', [8, 0, 0]);
    p.add(head('x', 1, 2, m(C.steel), L / 2 + 0.2, 2.6, 0));
    k.flow([[-L / 2 - 1.1, -0.5, 0], [-L / 2 - 1.1, 1.8, 0], [L / 2 - 0.2, 1.8, 0.2], [L / 2 + 0.6, 2.6, 0], [L / 2 - 0.2, 3.4, -0.2], [-L / 2 - 1.1, 3.4, 0], [-L / 2 - 1.1, 6, 0]], C.water, 34, 0.12, 0.1);
    const sp = [[4, 6.2, 0], [4, 3.8, 0.6]]; for (let i = 5; i >= 0; i--) { const x = -L / 2 + i * L / 6 + 1; sp.push([x, i % 2 ? 1.0 : 4.2, 0.6]); } sp.push([-4, 1.0, 0.6], [-4, -0.6, 0]);
    k.flow(sp, C.orange, 34, 0.12, 0.1);
    return k;
  };
  // ===== Distillation column =====
  B.col = () => {
    const k = make(), { part } = k, H = 16, R = 2; k.cutDefault = true;
    let p = part('Column shell', 'A tall pressure vessel. Vapour rises and liquid falls through it; at every tray they meet and swap components, so light ends concentrate at the top and heavy ends at the bottom.', [-6, 0, 0]);
    p.add(cyl('y', R, R, H, m(C.insul), 0, H / 2 + 2, 0, { open: true })); p.add(head('y', 1, R, m(C.insul), 0, H + 2, 0)); p.add(head('y', -1, R, m(C.insul), 0, 2, 0));
    p.add(cyl('y', R, R, 2, m(C.dark), 0, 1, 0, { open: true }));
    p = part('Trays', 'Each valve tray holds a few centimetres of liquid. Vapour bubbles up through the valves and is washed by the liquid: one equilibrium stage. Real columns have 20 to 60 trays.', [4, 0, 0]);
    const ty = []; for (let i = 0; i < 8; i++) { const y = 4 + i * 1.6, g = new T.Group(); g.add(cyl('y', R - 0.05, R - 0.05, 0.08, m(C.steel), 0, 0, 0, { tl: 1.6 * PI, ts: (i % 2 ? 0.2 : 1.2) * PI })); for (let v = 0; v < 14; v++) { const a = (i % 2 ? 0.3 : 1.3) * PI + v / 14 * 1.4 * PI, rr = 0.6 + (v % 3) * 0.4; g.add(cyl('y', 0.13, 0.13, 0.08, m(C.dark), Math.sin(a) * rr, 0.08, Math.cos(a) * rr, { seg: 10 })); } g.position.y = y; ty.push(g); p.add(g); }
    p = part('Downcomers', 'Liquid spills over the outlet weir and runs down the downcomer to the tray below, alternating sides. If vapour flow is too high the downcomers back up and the column floods.', [4, 0, 0]);
    for (let i = 0; i < 8; i++) { const y = 4 + i * 1.6, s = i % 2 ? -1 : 1; const d = box(0.08, 1.3, 2.8, m(C.grey), s * 1.15, y - 0.6, 0); p.add(d); p.add(box(0.06, 0.3, 2.8, m(C.grey), s * 1.15, y + 0.15, 0)); }
    p = part('Nozzles and piping', 'Feed enters mid-column. Reflux comes back to the top tray, vapour leaves through the overhead line to the condenser, and bottoms are pumped away from the sump.', [-6, 0, 4]);
    p.add(nozzle('x', 0.4, 1.4, m(C.steel), R, 9.5, 0)); p.add(nozzle('x', 0.25, 1.4, m(C.steel), -R, 16.5, 0, -1));
    p.add(pipe([[0, H + 2.9, 0], [0, H + 4, 0], [3.5, H + 4, 0], [3.5, H + 1, 0]], 0.35, m(C.steel))); p.add(pipe([[0, 1.5, 0], [0, 0.6, 0], [-3.5, 0.6, 0]], 0.3, m(C.steel)));
    p = part('Platforms and ladder', 'Access platforms at every manway and instrument, with caged ladders. Operators climb these to read local gauges, check for leaks and take samples.', [0, 0, -7]);
    for (const y of [6.5, 11.5, 16.5]) { p.add(cyl('y', R + 1.3, R + 1.3, 0.12, m(C.yellow), 0, y, 0, { tl: PI, ts: 0.5 * PI })); p.add(cyl('y', R + 1.3, R + 1.3, 0.07, m(C.yellow), 0, y + 1, 0, { tl: PI, ts: 0.5 * PI, open: true })); p.add(cyl('y', R + 1.3, R + 1.3, 0.05, m(C.yellow), 0, y + 0.5, 0, { tl: PI, ts: 0.5 * PI, open: true })); for (let i = 0; i <= 6; i++) { const a = 0.5 * PI + i / 6 * PI; p.add(cyl('y', 0.04, 0.04, 1, m(C.yellow), Math.sin(a) * (R + 1.3), y + 0.5, Math.cos(a) * (R + 1.3), { seg: 6 })); } }
    p.add(box(0.1, 16, 0.1, m(C.yellow), R + 0.6, 10, -0.35)); p.add(box(0.1, 16, 0.1, m(C.yellow), R + 0.6, 10, 0.35)); for (let y = 2.5; y < 18; y += 0.5) p.add(box(0.06, 0.06, 0.7, m(C.yellow), R + 0.6, y, 0));
    p = part('Reboiler', 'A kettle or thermosyphon reboiler at the bottom boils some of the bottoms liquid with steam to make the vapour that drives the separation.', [-11, -1, 0]);
    p.add(cyl('x', 0.9, 0.9, 4, m(C.blue), -4.5, 1.8, 0)); p.add(pipe([[-2.6, 1.8, 0], [-R, 2.6, 0]], 0.3, m(C.blue)));
    // liquid down, vapour up
    const liq = [[1.8, 17.2, 0.5]]; for (let i = 7; i >= 0; i--) { const s = i % 2 ? 1 : -1; liq.push([s * 1.1, 4 + i * 1.6 + 0.1, 0.5], [-s * 1.1, 4 + i * 1.6 + 0.1, 0.5], [-s * 1.25, 4 + i * 1.6 - 1.4, 0.5]); } liq.push([0, 2.4, 0.5]);
    k.flow(liq, C.orange, 40, 0.06, 0.1);
    k.flow([[0, 2.6, -0.3], [0.4, 8, -0.4], [-0.3, 14, -0.3], [0, 18.6, 0], [0, H + 4, 0], [3.5, H + 4, 0]], 0xdfe7ef, 30, 0.08, 0.13);
    return k;
  };
  // ===== Floating-roof tank =====
  B.tank = () => {
    const k = make(), { part } = k, R = 6, H = 7; k.cutDefault = true;
    let p = part('Shell', 'Welded steel courses, thicker at the bottom where the liquid pressure is highest. The bund wall around the tank (not shown) holds a full tank if the shell ever fails.', [0, 0, -9]);
    p.add(cyl('y', R, R, H, m(C.white), 0, H / 2, 0, { open: true, seg: 64 })); p.add(cyl('y', R + 0.2, R + 0.2, 0.3, m(C.dark), 0, 0.15, 0, { seg: 64 }));
    p = part('Wind girder', 'A stiffening ring near the top of an open-top tank. Without a roof to brace it, the shell would buckle in a storm.', [0, 3, 0]);
    p.add(cyl('y', R + 0.7, R + 0.7, 0.12, m(C.grey), 0, H - 0.6, 0, { seg: 64 }));
    p = part('Stored product', 'Crude oil. The level is measured by a radar gauge on the roof and checked by hand-dipping, because a mis-reading gauge can overfill the tank.', [0, 0, 0], { cut: false });
    const liq = cyl('y', R - 0.05, R - 0.05, 1, m(C.oil, { transparent: true, opacity: 0.85, roughness: 0.2 }), 0, 0, 0, { seg: 64 }); p.add(liq);
    p = part('Floating roof', 'A steel deck with pontoons that floats on the oil. With no vapour space above the liquid, there is almost nothing to evaporate: much lower emissions and fire risk than a fixed-roof tank.', [0, 7, 0]);
    const roof = new T.Group(); roof.add(cyl('y', R - 0.35, R - 0.35, 0.15, m(C.grey), 0, 0, 0, { seg: 64 })); roof.add(tor(R - 0.8, 0.4, m(C.grey), 0, 0.15, 0)); for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; roof.add(cyl('y', 0.15, 0.15, 1.6, m(C.dark), Math.cos(a) * 3, -0.7, Math.sin(a) * 3, { seg: 8 })); } p.add(roof);
    p = part('Rim seal', 'A flexible seal closes the gap between the moving roof and the shell. Damaged seals are the main source of emissions and of rim fires.', [0, 9.5, 0]);
    const seal = tor(R - 0.2, 0.16, m(C.rubber), 0, 0, 0); p.add(seal);
    p = part('Rolling ladder', 'Hinged at the top of the shell, its wheels run on a track on the roof, so operators can reach the roof deck at any level.', [5, 5, 0]);
    const lad = new T.Group(); lad.add(box(0.12, 0.12, 7, m(C.yellow), 0.4, 0, 0)); lad.add(box(0.12, 0.12, 7, m(C.yellow), -0.4, 0, 0)); for (let i = -3; i <= 3; i += 0.6) lad.add(box(0.8, 0.06, 0.1, m(C.yellow), 0, 0, i)); p.add(lad);
    p = part('Stairway', 'A spiral stair up the shell to the gauger platform at the top.', [6, 0, 6]);
    for (let i = 0; i < 22; i++) { const a = 2.4 + i * 0.12, y = 0.3 + i * 0.31; p.add(rot(box(1.1, 0.08, 0.45, m(C.yellow), Math.cos(a) * (R + 0.6), y, Math.sin(a) * (R + 0.6)), 0, -a, 0)); if (i % 3 === 0) { p.add(cyl('y', 0.04, 0.04, 1, m(C.yellow), Math.cos(a) * (R + 1.12), y + 0.5, Math.sin(a) * (R + 1.12), { seg: 6 })); p.add(cyl('y', 0.07, 0.07, y, m(C.dark), Math.cos(a) * (R + 1.15), y / 2 - 0.1, Math.sin(a) * (R + 1.15), { seg: 6 })); } }
    { const st = [], hr = []; for (let i = 0; i <= 21; i++) { const a = 2.4 + i * 0.12, y = 0.3 + i * 0.31; st.push([Math.cos(a) * (R + 1.15), y - 0.12, Math.sin(a) * (R + 1.15)]); hr.push([Math.cos(a) * (R + 1.12), y + 1.0, Math.sin(a) * (R + 1.12)]); } p.add(pipe(st, 0.07, m(C.yellow))); p.add(pipe(hr, 0.05, m(C.yellow))); }
    p = part('Side-entry mixer', 'A propeller through the shell keeps the crude blended and stops sludge settling on the floor.', [4, -1, 4]);
    p.add(cyl('x', 0.45, 0.45, 1.6, m(C.blue), R + 0.9, 0.9, -2)); p.add(cyl('x', 0.6, 0.6, 0.15, m(C.grey), R - 0.2, 0.9, -2));
    p = part('Inlet and outlet nozzles', 'Fill and draw-off lines at the bottom course, each with a motor-operated isolation valve that can be shut remotely.', [0, -1.5, 5]);
    p.add(nozzle('z', 0.45, 2, m(C.steel), 2, 0.8, R - 0.2)); p.add(nozzle('z', 0.45, 2, m(C.steel), -2, 0.8, R - 0.2));
    k.anims.push(t => { const lv = 0.35 + 0.25 * Math.sin(t * 0.25), h = lv * H; liq.scale.y = h; liq.position.y = h / 2; roof.position.y = h + 0.12; seal.position.y = h + 0.15; lad.position.set(0, (H + h) / 2, R - 3.5 - (1 - lv) * 0.8); lad.rotation.x = Math.atan2(H - h, 6.5) * 0.9; });
    k.flow([[2, 0.8, R + 2.2], [2, 0.8, R - 1], [1, 0.8, 2]], C.oil, 10, 0.2);
    return k;
  };
  // ===== Fired heater =====
  B.furn = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Radiant box', 'A steel box lined with refractory. Burner flames radiate heat to the tubes on the walls: about two-thirds of the heat duty is picked up here, by radiation.', [0, 0, -7]);
    p.add(box(8, 8, 0.1, m(C.grey), 0, 4.5, -2.5)); p.add(box(0.1, 8, 5, m(C.grey), -4, 4.5, 0)); p.add(box(0.1, 8, 5, m(C.grey), 4, 4.5, 0)); p.add(box(8, 8, 0.1, m(C.grey), 0, 4.5, 2.5)); p.add(box(8, 0.1, 5, m(C.grey), 0, 0.5, 0));
    p.add(box(7.6, 7.6, 0.35, m(C.refr, { roughness: 0.95, metalness: 0 }), 0, 4.5, -2.3)); p.add(box(0.35, 7.6, 4.6, m(C.refr, { roughness: 0.95, metalness: 0 }), -3.8, 4.5, 0)); p.add(box(0.35, 7.6, 4.6, m(C.refr, { roughness: 0.95, metalness: 0 }), 3.8, 4.5, 0));
    [[-3, 0], [3, 0]].forEach(([x]) => { for (let y of [-1, 1]) p.add(box(0.4, 0.5, 0.4, m(C.dark), x, 0.25, y * 2)); });
    p = part('Radiant coil', 'The process fluid (crude) flows through these vertical tubes. Tube-skin temperature is the critical limit: too hot and the coke inside insulates the tube until it bulges and ruptures.', [0, 0, 5]);
    const tm = m(0x8b5a3c, { metalness: 0.5, roughness: 0.5 }); for (let i = 0; i < 12; i++) { const x = -3.3 + i * 0.6; p.add(cyl('y', 0.14, 0.14, 7, tm, x, 4.5, -1.9, { seg: 10 })); if (i % 2 === 0) p.add(tor(0.3, 0.14, tm, x + 0.3, 8, -1.9, 'z', PI)); else p.add(rot(tor(0.3, 0.14, tm, x + 0.3, 1, -1.9, 'z', PI), 0, 0, PI)); }
    p = part('Burners', 'Gas burners in the floor. A pilot flame proves first, then the main fuel valve opens. The burner management system trips the fuel instantly on flame failure, because unburnt gas in a hot box explodes.', [0, -3, 0]);
    const fl = []; for (const x of [-2, 0, 2]) { p.add(cyl('y', 0.45, 0.6, 0.8, m(C.dark), x, 0.9, 0)); const f = mesh(new T.ConeGeometry(0.45, 3, 16, 1, true), new T.MeshBasicMaterial({ color: lin(0xff8a2a), transparent: true, opacity: 0.75, side: T.DoubleSide })); at(f, x, 2.8, 0); f.castShadow = false; p.add(f); fl.push(f); const f2 = mesh(new T.ConeGeometry(0.25, 2, 12, 1, true), new T.MeshBasicMaterial({ color: lin(0x6fb6ff), transparent: true, opacity: 0.6, side: T.DoubleSide })); at(f2, x, 2.1, 0); p.add(f2); }
    k.anims.push(t => fl.forEach((f, i) => { const s = 1 + 0.12 * Math.sin(t * 11 + i * 2); f.scale.set(1 / s, s, 1 / s); }));
    p = part('Convection section', 'Flue gas leaves the radiant box at around 800 °C and passes over rows of finned tubes that preheat the incoming crude. This recovers heat that would otherwise go up the stack.', [0, 5, 0]);
    p.add(box(5, 3, 3.4, m(C.grey), 0, 10.3, 0)); for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) p.add(cyl('z', 0.17, 0.17, 3.5, m(0x8b5a3c), -1.6 + i * 0.8 + (r % 2) * 0.4, 9.3 + r * 0.6, 0, { seg: 10 }));
    p = part('Stack and damper', 'The stack creates draught: hot flue gas is lighter than air, so it pulls air in through the burners. The damper sets the draught; too little and the box goes positive and flames lick out of the peepholes.', [0, 10, 0]);
    p.add(cyl('y', 0.9, 1.2, 9, m(C.dark), 0, 16.3, 0)); const dmp = cyl('x', 0.85, 0.85, 0.06, m(C.red), 0, 13, 0); p.add(dmp); k.anims.push(t => dmp.rotation.x = 0.6 + 0.3 * Math.sin(t * 0.4));
    k.flow([[-2, 2, 0], [-1, 6, 0.5], [0, 8.5, 0], [0, 11, 0.6], [0, 20, 0]], 0x9aa3ab, 26, 0.1, 0.16);
    k.flow([[-3.3, 0.6, -1.6], [-3.3, 8.2, -1.6], [-2.7, 8.2, -1.6], [-2.7, 0.8, -1.6], [-2.1, 0.8, -1.6], [-2.1, 8.2, -1.6], [-1.5, 8.2, -1.6], [-1.5, 0.8, -1.6], [-0.9, 0.8, -1.6], [-0.9, 8.2, -1.6]], C.oil, 26, 0.06);
    return k;
  };
  // ===== Centrifugal compressor =====
  B.comp = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Lower casing', 'Horizontally split casing. Suction and discharge nozzles are on the lower half, so the top half can be lifted off for maintenance without disturbing the piping.', [0, -1, 0]);
    p.add(cyl('x', 2.6, 2.6, 8, m(C.blue), 0, 3, 0, { ts: PI, tl: PI, open: true })); p.add(cyl('x', 2.6, 2.6, 0.2, m(C.blue), -4, 3, 0, { ts: PI, tl: PI })); p.add(cyl('x', 2.6, 2.6, 0.2, m(C.blue), 4, 3, 0, { ts: PI, tl: PI })); for (const z of [-2.85, 2.85]) { p.add(box(8.4, 0.28, 0.7, m(C.blue), 0, 2.86, z)); for (let i = 0; i < 9; i++) p.add(cyl('y', 0.09, 0.09, 0.5, m(0x9aa3ab, { metalness: 0.85, roughness: 0.35 }), -3.8 + i * 0.95, 3.05, z, { seg: 10 })); } p.add(box(9, 0.5, 0.8, m(C.dark), 0, -0.25, 1.9)); p.add(box(9, 0.5, 0.8, m(C.dark), 0, -0.25, -1.9)); for (const x of [-3.6, 3.6]) for (const z of [-1.9, 1.9]) p.add(box(0.6, 3.2, 0.6, m(C.dark), x, 1.3, z));
    p.add(nozzle('y', 0.9, 1.4, m(C.blue), -2.5, 0.9, 0, -1)); p.add(nozzle('y', 0.7, 1.4, m(C.blue), 2.5, 0.9, 0, -1));
    p = part('Upper casing', 'The top half, bolted along the split line. Lifting it off exposes the whole rotor, as you see when you explode the model.', [0, 10, 0]);
    p.add(cyl('x', 2.6, 2.6, 8, m(C.blue), 0, 3, 0, { ts: 0, tl: PI, open: true })); for (const z of [-2.85, 2.85]) p.add(box(8.4, 0.28, 0.7, m(C.blue), 0, 3.14, z)); p.add(box(1.2, 0.5, 0.5, m(C.dark), 0, 5.75, 0)); p.add(cyl('z', 0.35, 0.35, 0.25, m(C.dark), 0, 6.1, 0, { seg: 16 })); p.add(cyl('x', 2.6, 2.6, 0.2, m(C.blue), -4, 3, 0, { tl: PI })); p.add(cyl('x', 2.6, 2.6, 0.2, m(C.blue), 4, 3, 0, { tl: PI }));
    p = part('Rotor and impellers', 'Four closed impellers on one shaft, each adding pressure. Gas leaves one impeller, is slowed in a diffuser and led back by return channels to the eye of the next.', [0, 3.6, 0]);
    const rotor = new T.Group(); rotor.add(cyl('x', 0.3, 0.3, 11, m(C.steel, { metalness: 0.8, roughness: 0.25 }), 0, 0, 0));
    for (let i = 0; i < 4; i++) { const x = -2.4 + i * 1.6, g = new T.Group(); g.add(cyl('x', 1.9, 1.9, 0.1, m(C.steel, { metalness: 0.8, roughness: 0.25 }), -0.25, 0, 0)); g.add(cyl('x', 1.9, 1.9, 0.08, m(C.steel, { metalness: 0.8, roughness: 0.25 }), 0.25, 0, 0, { open: true })); for (let v = 0; v < 12; v++) { const a = v / 12 * 2 * PI, b = box(0.45, 1.2, 0.06, m(C.steel, { metalness: 0.8 }), 0, Math.cos(a) * 1.25, Math.sin(a) * 1.25); b.rotation.x = -a + 0.5; g.add(b); } g.position.x = x; rotor.add(g); }
    rotor.add(cyl('x', 1.0, 1.0, 0.35, m(C.steel), 2.8, 0, 0)); rotor.position.y = 3; p.add(rotor); k.spin(rotor, 'x', 9);
    p = part('Diaphragms', 'Stationary rings between impellers that form the diffusers and return channels. Labyrinth seals on them limit leakage back from high to low pressure.', [0, 3.6, -7], { cut: true });
    const ann = (ri, ro, t, mt) => { const g = mesh(new T.LatheGeometry([[ri, -t], [ro, -t], [ro, t], [ri, t], [ri, -t]].map(([a, b]) => new T.Vector2(a, b)), 48), mt); g.rotation.z = -PI / 2; return g; };
    for (let i = 0; i < 5; i++) { const x = -3.2 + i * 1.6; const d1 = ann(1.95, 2.5, 0.05, m(0x6c7783, { side: T.DoubleSide, metalness: 0.5 })); d1.position.set(x, 3, 0); p.add(d1); const d2 = ann(0.34, 0.7, 0.06, m(C.dark, { side: T.DoubleSide })); d2.position.set(x, 3, 0); p.add(d2); }
    p = part('Dry gas seals', 'Where the shaft leaves the casing, tandem dry gas seals ride on a thin film of filtered gas. A rise in primary vent flow is the early warning of seal failure.', [0, 3.6, 5]);
    p.add(cyl('x', 0.7, 0.7, 0.6, m(C.dark), -4.6, 3, 0)); p.add(cyl('x', 0.7, 0.7, 0.6, m(C.dark), 4.6, 3, 0));
    p = part('Bearings', 'Tilting-pad journal bearings carry the rotor on an oil wedge; a thrust bearing holds it axially. Proximity probes watch vibration and axial position and trip the machine if they go out of limits.', [0, 0, 6]);
    for (const x of [-5.3, 5.3]) { p.add(cyl('x', 0.9, 0.9, 0.8, m(C.brass, { metalness: 0.6 }), x, 3, 0)); p.add(box(1.2, 2.6, 2, m(C.blue), x, 1.6, 0)); }
    p = part('Suction and discharge piping', 'Gas comes in through the larger suction nozzle and leaves at higher pressure through the smaller discharge nozzle. Both point down, so the piping never has to be removed to lift the upper casing. A check valve on the discharge stops reverse flow when the machine trips.', [0, 0, 4]);
    for (const [x, r, c] of [[-2.5, 0.62, C.blue], [2.5, 0.5, C.red]]) { p.add(pipe([[x, -0.2, 0], [x, -0.2, 3.6], [x, 6.2, 3.6]], r, m(c))); p.add(flange('y', r * 1.6, m(c), x, 6.2, 3.6)); }
    p = part('Coupling and guard', 'A flexible disc coupling joins the compressor shaft to the driver. It soaks up small misalignment and thermal growth; the guard keeps hands and loose clothing away from the spinning shaft.', [-4.5, 0, 0]);
    p.add(cyl('x', 0.7, 0.7, 1.2, m(C.dark), -6.4, 3, 0)); p.add(cyl('x', 1.15, 1.15, 2.2, m(C.orange), -6.6, 3, 0, { open: true })); p.add(box(2.4, 2.1, 0.12, m(C.orange), -6.6, 1.95, 0)); p.add(box(1.4, 1.6, 2, m(C.dark), -6.6, 0.8, 0));
    k.flow([[-2.5, -1.2, 0], [-2.5, 3, 0], [-1.6, 3, 1.9], [0, 3, -1.9], [1.6, 3, 1.9], [2.5, 3, 0], [2.5, -1.2, 0]], 0xdfe7ef, 30, 0.15, 0.12);
    return k;
  };
  // ===== Water-tube boiler =====
  B.boiler = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Casing', 'The insulated, gas-tight enclosure. Inside, the furnace is walled with water-cooled tubes, which is why a water-tube boiler can take high pressures safely.', [0, 0, -8]);
    p.add(box(10, 9, 0.1, m(C.grey), 0, 4.5, -3)); p.add(box(10, 9, 0.1, m(C.grey), 0, 4.5, 3)); p.add(box(0.1, 9, 6, m(C.grey), 5, 4.5, 0)); p.add(box(10, 0.1, 6, m(C.grey), 0, 9, 0));
    p = part('Steam drum', 'Steam and water separate here. Cyclones and a demister dry the steam before it leaves. Its level is the most critical measurement on a boiler: low risks the tubes, high carries water into the turbine.', [0, 5, 0]);
    p.add(cyl('x', 1.2, 1.2, 9, m(C.steel), 0, 8, 1.2)); p.add(head('x', 1, 1.2, m(C.steel), 4.5, 8, 1.2)); p.add(head('x', -1, 1.2, m(C.steel), -4.5, 8, 1.2));
    p.add(nozzle('y', 0.25, 1, m(C.red), 2, 9.2, 1.2)); p.add(nozzle('y', 0.25, 1, m(C.red), -2, 9.2, 1.2)); p.add(cyl('y', 0.12, 0.12, 1.6, m(0x9ad1ff, { transparent: true, opacity: 0.7 }), -4.9, 8, 1.2));
    p = part('Mud drum', 'The lower drum. Cooler water flows down to it and sludge settles in it, removed by the intermittent blowdown.', [0, -3, 0]);
    p.add(cyl('x', 0.75, 0.75, 9, m(C.steel), 0, 1.6, 1.2)); p.add(head('x', 1, 0.75, m(C.steel), 4.5, 1.6, 1.2)); p.add(head('x', -1, 0.75, m(C.steel), -4.5, 1.6, 1.2));
    p = part('Generating tubes', 'The bank of tubes between the drums. Hot flue gas boils water in them; the steam-water mix is lighter and rises to the steam drum, while cooler water falls back down: natural circulation, no pump needed.', [0, 0, 6]);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) p.add(cyl('y', 0.08, 0.08, 6.4, m(0x8b5a3c, { metalness: 0.5 }), -4 + i * 0.53, 4.8, 0.6 + j * 0.5, { seg: 8 }));
    p = part('Furnace and burner', 'The burner fires into the D-shaped furnace. Water-wall tubes line the furnace, so the walls are cooled by boiling water.', [-6, 0, 0]);
    p.add(cyl('x', 0.8, 1.1, 1.5, m(C.dark), -5.6, 4.2, -1.5)); const fl = mesh(new T.ConeGeometry(0.9, 6, 18, 1, true), new T.MeshBasicMaterial({ color: lin(0xff8a2a), transparent: true, opacity: 0.7, side: T.DoubleSide })); fl.rotation.z = PI / 2; at(fl, -1.8, 4.2, -1.5); p.add(fl); k.anims.push(t => fl.scale.set(1 + 0.1 * Math.sin(t * 9), 1 + 0.08 * Math.sin(t * 13), 1));
    for (let i = 0; i < 18; i++) p.add(cyl('y', 0.07, 0.07, 7, m(0x8b5a3c), -4.5 + i * 0.5, 4.6, -2.8, { seg: 6 }));
    p = part('Economiser', 'A finned-tube heat exchanger in the flue gas outlet that preheats the feedwater. Every 20 °C of flue-gas cooling saves about 1 % of fuel.', [6, 4, 0]);
    p.add(box(2, 3.5, 4, m(C.grey), 6.2, 7, 0)); for (let i = 0; i < 6; i++) p.add(cyl('z', 0.1, 0.1, 3.8, m(0x8b5a3c), 6.2, 5.6 + i * 0.55, 0, { seg: 8 }));
    k.flow([[-4, 2, 0.6], [-4, 7.6, 0.6], [-2, 8.2, 1.2], [4, 8.2, 1.2], [4.5, 9.8, 1.2]], 0xffffff, 26, 0.1, 0.1);
    k.flow([[3.5, 7.8, 1.6], [3.5, 2, 1.6], [0, 1.6, 1.4], [-3.5, 2, 1.0]], C.water, 18, 0.1, 0.1);
    return k;
  };
  // ===== Steam turbine generator =====
  // ===== Clarifier =====
  B.clar = () => {
    const k = make(), { part } = k, R = 7; k.cutDefault = true;
    let p = part('Tank wall and floor', 'A round concrete tank with a sloping floor. Water flows slowly outward; solids settle and slide toward the centre hopper.', [0, 0, -10]);
    p.add(cyl('y', R, R, 3, m(0xb7b3aa, { roughness: 0.9 }), 0, 1.5, 0, { open: true, seg: 64 })); p.add(mesh(new T.ConeGeometry(R, 1.2, 64, 1, true), m(0xa7a39a, { roughness: 0.9 }))); p.children[1].rotation.x = PI; p.children[1].position.y = 0.6;
    p = part('Water', 'Clear water rises to the surface and spills over the weir. The sludge blanket below must stay well under the surface or solids carry over.', [0, 0, 0], { cut: false });
    p.add(cyl('y', R - 0.05, R - 0.05, 2.4, m(C.water, { transparent: true, opacity: 0.35, roughness: 0.1 }), 0, 1.6, 0, { seg: 64 })); p.add(cyl('y', R - 0.05, 1, 0.9, m(0x6b5a3a, { transparent: true, opacity: 0.8 }), 0, 0.8, 0, { seg: 48 }));
    p = part('Centre feed well', 'Incoming water enters here, slows down and is spread gently outward so it does not stir up the settled sludge.', [0, 4, 0]);
    p.add(cyl('y', 1.4, 1.4, 1.8, m(C.grey), 0, 2.3, 0, { open: true }));
    p = part('Bridge and drive', 'A walkway bridge to the centre, carrying the slow drive motor that turns the rake arms about once every 20 minutes.', [0, 6, 0]);
    p.add(box(R + 0.6, 0.4, 1.2, m(C.yellow), R / 2, 3.6, 0)); p.add(cyl('y', 0.8, 0.8, 1, m(C.blue), 0, 4.3, 0));
    p = part('Rake arms', 'Scraper blades on the rotating arms push settled sludge to the central hopper, from where it is pumped to dewatering.', [0, -2, 0]);
    const rk = new T.Group(); rk.add(cyl('y', 0.2, 0.2, 3.6, m(C.dark), 0, 1.8, 0)); for (const s of [-1, 1]) { rk.add(box(R - 0.4, 0.2, 0.2, m(C.dark), s * (R - 0.4) / 2, 0.75, 0)); for (let i = 1; i < 6; i++) { const b = box(0.9, 0.35, 0.06, m(C.dark), s * i * 1.15, 0.65 - i * 0.07, 0); b.rotation.y = 0.6 * s; rk.add(b); } } p.add(rk); k.spin(rk, 'y', 0.35);
    p = part('Effluent weir and launder', 'A V-notch weir ring round the rim. Even flow over every notch means even flow through the tank; the launder channel collects the clear water.', [0, 3, 3]);
    p.add(tor(R - 0.4, 0.18, m(C.grey), 0, 2.95, 0)); p.add(cyl('y', R - 0.6, R - 0.6, 0.5, m(C.grey), 0, 2.85, 0, { open: true, seg: 64 }));
    k.flow([[0, 3.2, 0], [0, 1.8, 0], [3, 2.2, 0.5], [6.4, 2.8, 0.5]], 0x9fd3ff, 16, 0.12, 0.1);
    k.flow([[4.5, 2.5, -1], [4.0, 0.8, -1], [1.5, 0.4, -0.6], [0.2, 0.1, 0]], 0x6b5a3a, 16, 0.06, 0.12);
    return k;
  };
  // ===== Flare =====
  B.stack = () => {
    const k = make(), { part } = k;
    let p = part('Knock-out drum', 'Relief gases from the whole site arrive here first. Liquid droplets drop out so that no burning rain falls from the flare tip.', [-5, 0, 0]);
    p.add(cyl('x', 1.4, 1.4, 6, m(C.steel), -6, 2, 0)); p.add(head('x', -1, 1.4, m(C.steel), -9, 2, 0)); p.add(head('x', 1, 1.4, m(C.steel), -3, 2, 0)); for (const x of [-8, -4]) p.add(box(0.4, 1.2, 2, m(C.dark), x, 0.3, 0));
    p = part('Liquid seal drum', 'A water seal at the base of the stack. Gas bubbles through it, but air can never be sucked back into the flare system, which could make an explosive mixture.', [0, -2, 4]);
    p.add(cyl('y', 1, 1, 2.6, m(C.steel), 0, 1.3, 0)); p.add(pipe([[-3, 2, 0], [-1, 2, 0]], 0.4, m(C.steel)));
    p = part('Stack', 'A tall steel riser that lifts the flame far above people and plant, so radiated heat at ground level stays safe.', [3, 0, 0]);
    p.add(cyl('y', 0.45, 0.6, 18, m(0xb33a2b), 0, 11.6, 0)); for (let i = 0; i < 4; i++) p.add(cyl('y', 0.62, 0.62, 0.5, m(C.white), 0, 5 + i * 4, 0));
    p = part('Flare tip and pilots', 'The tip mixes gas with air and steam for smokeless burning. Three pilot flames burn day and night, so any release ignites at once.', [0, 4, 0]);
    p.add(cyl('y', 0.55, 0.5, 1.4, m(C.dark), 0, 21.3, 0)); for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI; p.add(cyl('y', 0.08, 0.08, 1.4, m(C.steel), Math.cos(a) * 0.75, 21.4, Math.sin(a) * 0.75, { seg: 6 })); }
    p.add(tor(0.7, 0.07, m(C.steel), 0, 20.8, 0));
    const fl = mesh(new T.ConeGeometry(0.9, 5, 18, 1, true), new T.MeshBasicMaterial({ color: lin(0xffa02a), transparent: true, opacity: 0.8, side: T.DoubleSide })); at(fl, 0, 24.5, 0); p.add(fl); k.anims.push(t => { fl.scale.set(1 + 0.15 * Math.sin(t * 7), 1 + 0.25 * Math.sin(t * 3) + 0.1 * Math.sin(t * 17), 1); fl.rotation.z = 0.1 * Math.sin(t * 2); });
    k.flow([[-10, 2, 0], [-1, 2, 0], [0, 1.2, 0], [0, 2.6, 0], [0, 22, 0]], 0xdfe7ef, 30, 0.12, 0.14);
    return k;
  };
  // ===== Rotary lobe blower =====
  B.blower = () => {
    const k = make(), { part } = k;
    const lobeShape = () => { const s = new T.Shape(); for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * PI, r = 1.0 + 0.55 * Math.cos(2 * a); const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.62; i ? s.lineTo(x, y) : s.moveTo(x, y); } return s; };
    let p = part('Casing', 'A machined casing with a figure-of-eight bore. The lobes run inside it with a clearance of a fraction of a millimetre and never touch.', [0, 0, -5]);
    p.add(cyl('z', 1.75, 1.75, 2.4, m(C.blue), -1.3, 3, 0, { open: true, ts: PI, tl: PI })); p.add(cyl('z', 1.75, 1.75, 2.4, m(C.blue), 1.3, 3, 0, { open: true, ts: 0, tl: PI })); p.add(box(2.6, 0.1, 2.4, m(C.blue), 0, 4.7, 0)); p.add(box(2.6, 0.1, 2.4, m(C.blue), 0, 1.3, 0));
    p = part('Lobes', 'Two counter-rotating lobes trap pockets of air at the inlet and carry them round to the outlet. It is positive displacement: the same volume per turn, whatever the back-pressure, so it needs a relief valve.', [0, 0, 4]);
    const l1 = mesh(new T.ExtrudeGeometry(lobeShape(), { depth: 2.2, bevelEnabled: false }), m(C.steel, { metalness: 0.7 })); l1.geometry.translate(0, 0, -1.1); at(l1, -1.3, 3, 0);
    const l2 = l1.clone(); at(l2, 1.3, 3, 0); p.add(l1, l2); k.anims.push(t => { l1.rotation.z = t * 2; l2.rotation.z = -t * 2 + PI / 2; });
    p = part('Timing gears', 'Gears outside the casing keep the two lobes in step, so they never touch each other.', [0, 0, 6]);
    p.add(cyl('z', 1.25, 1.25, 0.5, m(C.brass, { metalness: 0.6 }), -1.3, 3, -1.8)); p.add(cyl('z', 1.25, 1.25, 0.5, m(C.brass, { metalness: 0.6 }), 1.3, 3, -1.8));
    p = part('Inlet and outlet silencers', 'Lobe blowers are loud. Silencers on both sides absorb the pulsations.', [0, 4, 0]);
    p.add(cyl('y', 0.8, 0.8, 2.5, m(C.grey), 0, 6.3, 0)); p.add(cyl('y', 0.8, 0.8, 1.2, m(C.grey), 0, 0.6, 0));
    k.flow([[0, 8, 0.6], [0, 4.6, 0.6], [-1.3, 4.3, 0.9], [-2.6, 3, 0.9], [-1.3, 1.6, 0.9], [0, 1.2, 0.6], [0, -1, 0.6]], 0xdfe7ef, 20, 0.2, 0.12);
    k.flow([[0, 8, -0.6], [0, 4.6, -0.6], [1.3, 4.3, -0.9], [2.6, 3, -0.9], [1.3, 1.6, -0.9], [0, 1.2, -0.6], [0, -1, -0.6]], 0xdfe7ef, 20, 0.2, 0.12);
    return k;
  };
  // ===== Horizontal drum =====
  B.drum = () => {
    const k = make(), { part } = k, L = 9, R = 1.8; k.cutDefault = true;
    let p = part('Vessel shell and heads', 'A horizontal pressure vessel with 2:1 elliptical heads. Its size is set by residence time: long enough for vapour and liquid to separate and for the level controller to ride out upsets.', [0, 0, -6]);
    p.add(cyl('x', R, R, L, m(C.steel), 0, 3, 0, { open: true })); p.add(head('x', 1, R, m(C.steel), L / 2, 3, 0)); p.add(head('x', -1, R, m(C.steel), -L / 2, 3, 0));
    p = part('Saddles', 'Two steel saddles carry the vessel. One is slotted so the vessel can grow with temperature.', [0, -2, 0]);
    for (const x of [-2.8, 2.8]) { p.add(box(0.4, 1.6, 3, m(C.dark), x, 0.8, 0)); p.add(cyl('x', R + 0.1, R + 0.1, 0.4, m(C.dark), x, 3, 0, { ts: 0.65 * PI, tl: 0.7 * PI, open: true })); }
    p = part('Liquid', 'The liquid level is held by the level controller near the middle of the drum, giving surge volume both ways.', [0, 0, 0], { cut: false });
    const lq = cyl('x', R - 0.05, R - 0.05, L, m(C.water, { transparent: true, opacity: 0.55 }), 0, 3, 0, { ts: 0.5 * PI + 0.9, tl: 2 * PI - 1.8 }); lq.rotation.y = 0; p.add(lq); lq.rotation.x = PI;
    p = part('Inlet diverter', 'A baffle in front of the inlet nozzle knocks down the momentum of the feed so it does not churn the liquid or carry droplets.', [0, 3, 3]);
    p.add(box(0.12, 2, 2.4, m(C.grey), -3.6, 3.5, 0)); p.add(nozzle('y', 0.4, 1, m(C.steel), -4, 4.7, 0));
    p = part('Mist eliminator', 'A pad of knitted wire mesh at the vapour outlet. Fine droplets hit the wires, coalesce and drain back, so the vapour leaves dry.', [0, 4, 0]);
    p.add(box(1.6, 0.4, 2.6, m(0xc0c6cc, { roughness: 0.95 }), 3.3, 4.3, 0)); p.add(nozzle('y', 0.45, 1, m(C.steel), 3.3, 4.75, 0));
    p = part('Boot and vortex breaker', 'A small boot under the vessel collects free water. The vortex breaker plate over the outlet stops a whirlpool sucking vapour into the pump.', [0, -3, 3]);
    p.add(cyl('y', 0.6, 0.6, 1.5, m(C.steel), 2, 0.75, 0)); p.add(box(1.2, 0.08, 1.2, m(C.dark), -2, 1.35, 0)); p.add(cyl('y', 0.3, 0.3, 1, m(C.steel), -2, 0.8, 0));
    p = part('Level gauge and transmitter', 'A gauge glass for the operator and a guided-wave radar transmitter on a bridle for the control system. Comparing the two is a standard round check.', [2, 0, 4]);
    p.add(cyl('y', 0.15, 0.15, 3.2, m(0x9ad1ff, { transparent: true, opacity: 0.7 }), -L / 2 + 1, 3, R + 0.6)); p.add(pipe([[-L / 2 + 1, 4.5, R + 0.6], [-L / 2 + 1, 4.5, 0.8]], 0.08, m(C.steel))); p.add(pipe([[-L / 2 + 1, 1.5, R + 0.6], [-L / 2 + 1, 1.5, 0.8]], 0.08, m(C.steel))); p.add(box(0.5, 0.5, 0.5, m(C.blue), -L / 2 + 1, 5, R + 0.6));
    p = part('Relief valve', 'The last line of defence. If the pressure ever reaches the design limit, it lifts and vents to the flare.', [0, 5, 0]);
    p.add(nozzle('y', 0.3, 0.6, m(C.steel), 0, 4.75, 0)); p.add(cyl('y', 0.35, 0.35, 1.2, m(C.red), 0, 6.2, 0));
    k.flow([[-4, 6.5, 0], [-4, 4.4, 0], [-3.7, 3.2, 0.5], [0, 4.2, 0.5], [3.3, 4.6, 0], [3.3, 7, 0]], 0xdfe7ef, 22, 0.14, 0.11);
    return k;
  };
  // ===== Loading arm =====
  // ===== API separator =====
  B.basin = () => {
    const k = make(), { part } = k, co = () => m(0xb7b3aa, { roughness: 0.9 }), L = 5.6; k.cutDefault = true;
    let p = part('Concrete channel', 'A long rectangular basin. Oily water flows slowly along it; oil droplets bigger than about 150 microns float to the top before the water reaches the outlet (Stokes’ law).', [0, 0, -7], { cut: true });
    p.add(box(16.4, 0.4, 5.4, co(), 0, 0.2, 0)); p.add(box(16.4, 3.4, 0.4, co(), 0, 1.9, -2.5)); p.add(box(16.4, 3.4, 0.4, co(), 0, 1.9, 2.5)); p.add(box(0.4, 3.4, 5, co(), -8, 1.9, 0)); p.add(box(0.4, 3.4, 5, co(), 8, 1.9, 0)); for (let x = -6; x <= 6; x += 3) p.add(box(0.35, 3.1, 0.3, co(), x, 1.75, -2.82));
    p = part('Water and oil layer', 'Water below, a floating oil layer on top, and sludge on the floor. The oil layer thickness is what the operator watches.', [0, 0, 0], { cut: false });
    p.add(box(15.5, 2.1, 4.5, m(0x4fa8ee, { transparent: true, opacity: 0.6, roughness: 0.15 }), 0, 1.6, 0)); p.add(box(12.9, 0.34, 4.5, m(0x9a5f22, { roughness: 0.35 }), 0.55, 2.78, 0)); p.add(box(13.6, 0.22, 4.4, m(0x4a3a2a, { roughness: 1 }), 0.3, 0.5, 0)); p.add(box(1.2, 0.6, 4.4, m(0x4a3a2a, { roughness: 1 }), -5.9, 0.68, 0));
    p = part('Inlet baffle', 'Spreads the inflow across the full width so it slows down evenly.', [0, 3, 0]);
    for (let i = 0; i < 7; i++) p.add(box(0.14, 2.7, 0.44, m(C.orange), -6.7, 1.85, -1.95 + i * 0.65)); p.add(box(0.2, 0.2, 4.6, m(C.dark), -6.7, 3.25, 0)); p.add(cyl('x', 0.55, 0.55, 1.8, m(C.blue), -8.9, 1.7, 0)); p.add(flange('x', 0.9, m(C.blue), -9.8, 1.7, 0));
    p = part('Slotted pipe skimmer', 'A pipe with a slot along it. Rotate it so the slot dips just into the oil layer and oil runs off to the slop tank.', [0, 4, 3]);
    p.add(cyl('z', 0.36, 0.36, 4.7, m(C.yellow, { side: T.DoubleSide }), 6.45, 2.95, 0, { open: true, ts: PI * 0.72, tl: PI * 1.55 })); p.add(cyl('z', 0.3, 0.3, 1.5, m(C.yellow), 6.45, 2.95, 3.1)); p.add(flange('z', 0.55, m(C.yellow), 6.45, 2.95, 3.9)); { const w = tor(0.55, 0.06, m(C.red), 6.45, 3.95, 2.5, 'y'); p.add(w); p.add(cyl('y', 0.06, 0.06, 0.9, m(C.dark), 6.45, 3.55, 2.5)); for (const a of [0, PI / 3, 2 * PI / 3]) { const s = box(1.05, 0.05, 0.05, m(C.red), 6.45, 3.95, 2.5); s.rotation.y = a; p.add(s); } }
    p = part('Flight scraper', 'A chain-driven scraper moves slowly along the bottom pushing sludge to the hopper, then returns along the surface pushing oil to the skimmer.', [0, -3, 0]);
    const lo = 0.86, hi = 2.6, H = hi - lo, per = 4 * L + 2 * H, at2 = d => { d %= per; return d < 2 * L ? [L - d, lo, 0] : d < 2 * L + H ? [-L, lo + d - 2 * L, 1] : d < 4 * L + H ? [-L + d - 2 * L - H, hi, 2] : [L, hi - (d - 4 * L - H), 3]; }, fl = [], sp = [];
    for (const z of [-1.95, 1.95]) { for (const y of [lo, hi]) p.add(box(2 * L, 0.07, 0.07, m(C.dark), 0, y, z)); for (const x of [-L, L]) { p.add(box(0.07, H, 0.07, m(C.dark), x, (lo + hi) / 2, z)); for (const y of [lo, hi]) { const s = cyl('z', 0.26, 0.26, 0.12, m(C.dark), x, y, z, { seg: 10 }); p.add(s); sp.push(s); } } } for (const x of [-L, L]) for (const y of [lo, hi]) p.add(cyl('z', 0.09, 0.09, 4, m(C.steel), x, y, 0, { seg: 12 }));
    for (let i = 0; i < 12; i++) { const f = box(0.12, 0.42, 4.1, m(0xc08a48, { roughness: 0.85, metalness: 0 }), 0, 0, 0); p.add(f); fl.push(f); } p.add(box(0.9, 0.7, 0.8, m(C.blue), L, 3.95, -2.5)); p.add(cyl('z', 0.3, 0.3, 0.9, m(C.blue), L, 3.95, -3.2)); p.add(box(0.1, 1.3, 0.12, m(C.dark), L, 3.3, -2.15));
    const run = t => { fl.forEach((f, i) => { const [x, y, s] = at2(t * 0.35 + i * per / 12); f.position.set(x, y, 0); f.rotation.z = s === 1 || s === 3 ? PI / 2 : 0; }); sp.forEach(s => s.rotation.y = -t * 1.3); }; run(0); k.anims.push(run);
    p = part('Outlet weir', 'An underflow baffle then a weir. Water leaves from below the oil layer, so floating oil is held back.', [3, 0, 0]);
    p.add(box(0.15, 2.3, 4.6, m(C.green), 7.05, 2.15, 0)); p.add(box(0.15, 2.1, 4.6, m(C.green), 7.5, 1.4, 0)); p.add(cyl('x', 0.5, 0.5, 1.6, m(C.blue), 8.9, 1.5, 0)); p.add(flange('x', 0.85, m(C.blue), 9.7, 1.5, 0));
    k.flow([[-9.8, 1.7, 0], [-6.7, 1.5, 0.5], [6.6, 1.2, 0.5], [7.05, 0.8, 0], [7.28, 1.6, 0], [7.4, 2.55, 0], [7.8, 1.6, 0], [9.8, 1.5, 0]], 0x9fd3ff, 28, 0.1, 0.1);
    k.flow([[-5, 1.2, -1], [-2, 2.0, -1], [2, 2.7, -1], [6.3, 2.98, -1], [6.45, 2.95, 1], [6.45, 2.95, 3.9]], 0xd08a3a, 16, 0.1, 0.12);
    return k;
  };
  // ===== Pressure transmitter (instruments) =====

  // map library entries to models

  B.dea = () => {
    const k = make(), { part } = k, L = 10, R = 1.9, hx = -2.6;
    let p = part('Storage section', 'The horizontal tank under the deaerating head holds about ten minutes of boiler feedwater, so the boiler keeps running through upsets on the make-up side. It is kept at a slight steam pressure, about 0.2 barg and 105 °C.', [0, 0, 0]);
    p.add(cyl('x', R, R, L, m(C.white), 0, 3.2, 0, { open: true })); p.add(head('x', 1, R, m(C.white), L / 2, 3.2, 0)); p.add(head('x', -1, R, m(C.white), -L / 2, 3.2, 0));
    for (const x of [-3, 3]) { p.add(box(0.5, 1.4, 3.2, m(C.dark), x, 0.7, 0)); }
    p = part('Deaerating head', 'A vertical column on top of the tank. Water sprays in at the top and falls over trays while steam rises through it. Hot water cannot hold dissolved oxygen, so the steam strips it out: oxygen left in feedwater would pit the boiler tubes.', [0, 1.5, 4.5]);
    p.add(cyl('y', 1.05, 1.05, 4.4, m(C.white), hx, 7.3, 0, { open: true })); p.add(head('y', 1, 1.05, m(C.white), hx, 9.5, 0)); p.add(flange('y', 1.35, m(C.white), hx, 5.2, 0));
    p = part('Spray valves and trays', 'Spring-loaded spray valves break the incoming condensate and make-up water into a fine mist. Below them, stacked trays give a large surface for the steam to scrub. Inside the head, so it is shown separately.', [0, 1.5, 8.5], { cut: false });
    for (let i = 0; i < 6; i++) p.add(cyl('y', 0.95, 0.95, 0.07, m(C.steel, { metalness: 0.7, roughness: 0.35 }), hx, 5.7 + i * 0.5, 0, { tl: 1.6 * PI, ts: i % 2 ? 0.2 : 1.2 }));
    for (let i = 0; i < 4; i++) p.add(cyl('y', 0.08, 0.16, 0.3, m(C.brass), hx + Math.cos(i * 1.57) * 0.5, 8.9, Math.sin(i * 1.57) * 0.5, { seg: 10 }));
    p = part('Water inlet', 'Condensate returning from the turbine condenser and treated make-up water enter at the top of the head.', [-2.5, 1.5, 4.5]);
    p.add(pipe([[hx - 4, 9, 0], [hx - 1.05, 9, 0]], 0.25, m(C.blue))); p.add(flange('x', 0.45, m(C.blue), hx - 4, 9, 0));
    p = part('Steam inlet', 'Low-pressure steam enters near the bottom of the head and rises against the falling water. A pressure controller holds the deaerator pressure, which also sets its temperature.', [2.5, 1.5, 4.5]);
    p.add(pipe([[hx + 4, 6, 1.4], [hx + 1.1, 6, 0.3]], 0.3, m(C.insul))); p.add(flange('x', 0.5, m(C.insul), hx + 4, 6, 1.4));
    p = part('Vent', 'A small continuous vent at the top carries the stripped oxygen and some steam to atmosphere. The plume above the deaerator is normal: no plume means the vent is shut and oxygen is building up.', [0, 4, 4.5]);
    p.add(pipe([[hx, 10, 0], [hx, 11.6, 0], [hx + 0.8, 11.6, 0]], 0.12, m(C.steel)));
    const puffs = []; for (let i = 0; i < 6; i++) { const pf = mesh(new T.SphereGeometry(0.3, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })); p.add(pf); puffs.push(pf); }
    k.anims.push(t => puffs.forEach((pf, i) => { const q = (t * 0.35 + i / 6) % 1; pf.position.set(hx + 0.9 + q * 1.6, 11.6 + q * 2.4, 0); pf.scale.setScalar(0.6 + q * 2.4); pf.material.opacity = 0.4 * (1 - q); }));
    p = part('Feedwater pumps', 'Two multistage pumps, one running and one on auto-start standby, lift the water from 0.2 barg to above boiler drum pressure. They sit well below the tank because hot water near its boiling point flashes in the pump eye unless there is plenty of suction head.', [0, 0, -4]);
    for (const z of [-3.6, 3.6]) { p.add(box(4.8, 0.4, 1.4, m(C.dark), 2.2, 0.2, z)); p.add(cyl('x', 0.6, 0.6, 1.8, m(C.blue), 0.6, 0.95, z)); for (let i = 0; i < 4; i++) p.add(cyl('x', 0.55, 0.55, 0.35, m(C.red), 2.2 + i * 0.42, 0.95, z)); p.add(pipe([[1.5, 3.2 - R, 0], [1.5, 1.3, 0], [1.5, 1.3, z], [2.0, 0.95, z]], 0.18, m(C.steel))); p.add(pipe([[3.7, 0.95, z], [4.4, 0.95, z], [4.4, 2.4, z]], 0.15, m(C.steel))); }
    p = part('Level gauge and controls', 'Level is held by the make-up water valve. Low level trips the feedwater pumps before they run dry; high level means condensate is backing up.', [3, 0, 0]);
    p.add(cyl('y', 0.12, 0.12, 3, m(0x9ad1ff, { transparent: true, opacity: 0.7 }), L / 2 - 1.2, 3.2, R + 0.4)); p.add(pipe([[L / 2 - 1.2, 4.6, R + 0.4], [L / 2 - 1.2, 4.6, 0.6]], 0.07, m(C.steel))); p.add(pipe([[L / 2 - 1.2, 1.8, R + 0.4], [L / 2 - 1.2, 1.8, 0.6]], 0.07, m(C.steel)));
    k.flow([[hx - 4, 9, 0], [hx, 9, 0], [hx, 6.5, 0.3], [hx, 5, 0], [0, 2.4, 0], [1.5, 1.6, 0], [1.5, 1.3, 3.6], [2.4, 0.95, 3.6], [4.4, 0.95, 3.6], [4.4, 2.4, 3.6]], C.water, 30, 0.16, 0.12);
    k.flow([[hx + 4, 6, 1.4], [hx + 0.6, 6, 0.3], [hx, 8, 0], [hx, 11.6, 0]], 0xf2f2f2, 14, 0.2, 0.11);
    return k;
  };
  B.reb = () => {
    const k = B.hx(), { part } = k;
    k.parts.forEach(q => { if (q.userData.name === 'Tube bundle') q.userData.desc = 'In a reboiler the column bottoms liquid flows through the tubes and is partly boiled; the vapour goes back to the column. The bundle slides out for cleaning, because fouling on the tubes is what kills the duty.'; if (q.userData.name === 'Shell') q.userData.desc = 'Low-pressure steam fills the shell and condenses on the outside of the tubes, giving up its latent heat. The shell runs at steam pressure, so it is a pressure vessel in its own right.'; });
    let p = part('Steam control valve', 'Sets the steam flow into the shell, and so the boil-up and the bottom temperature of the column. It is usually cascaded from the bottom temperature controller.', [0, 3, 3]);
    p.add(pipe([[4, 9.5, 0], [4, 6.2, 0]], 0.3, m(C.insul))); p.add(box(0.9, 0.7, 0.7, m(C.green), 4, 8.2, 0)); p.add(cyl('y', 0.08, 0.08, 0.8, m(C.steel), 4, 8.9, 0)); p.add(cyl('y', 0.7, 0.7, 0.35, m(C.green), 4, 9.4, 0));
    p = part('Condensate pot and steam trap', 'Steam gives up its latent heat and condenses on the tubes. The trap lets condensate out but holds steam in. If the trap sticks shut, condensate floods the shell, covers the tubes and the reboiler loses duty even though the steam valve is wide open.', [0, -3, 4]);
    p.add(pipe([[-4, -0.7, 0], [-4, -1.2, 0], [-4, -1.2, 2.6]], 0.18, m(C.steel))); p.add(cyl('y', 0.45, 0.45, 1.4, m(C.steel), -4, -0.9, 2.6)); p.add(box(0.7, 0.6, 0.6, m(C.dark), -4, -1.95, 3.5)); p.add(pipe([[-4, -1.6, 2.6], [-4, -1.95, 2.6], [-4, -1.95, 4.6]], 0.12, m(C.steel)));
    k.root.position.y = 2.2;
    k.flow([[4, 9.5, 0], [4, 6.2, 0], [4, 3.6, 0.6]], 0xf2f2f2, 10, 0.18, 0.12);
    return k;
  };

  B.lube = () => {
    const k = make(), { part } = k;
    let p = part('Oil reservoir', 'A stainless tank holding several minutes of oil flow. Return oil drops in at one end and is drawn off the other, so air and water have time to separate. A heater keeps the oil warm enough to pump on a cold start.', [0, -2, -5]);
    p.add(box(9, 3.4, 4.6, m(C.steel, { metalness: 0.6, roughness: 0.35 }), 0, 1.9, 0)); p.add(cyl('y', 0.25, 0.25, 0.8, m(C.dark), 3.6, 4, 1.4)); p.add(cyl('y', 0.12, 0.12, 2.6, m(0x9ad1ff, { transparent: true, opacity: 0.7 }), -4.6, 2, 2.35));
    p = part('Main and standby oil pumps', 'Two motor-driven pumps on top of the reservoir. If the running pump loses pressure the standby starts automatically: bearings without oil wreck a compressor in seconds.', [0, 4, 0]);
    for (const x of [-2.4, 0.4]) { p.add(cyl('y', 0.55, 0.55, 1.8, m(C.blue), x, 4.5, -1)); p.add(cyl('y', 0.4, 0.4, 0.8, m(C.red), x, 3.4, -1)); }
    const sp = new T.Group(); sp.add(box(0.15, 0.6, 0.15, m(C.dark), 0, 0, 0)); sp.position.set(-2.4, 5.6, -1); p.add(sp); k.spin(sp, 'y', 4);
    p = part('Duplex filters', 'Two filters with a changeover valve between them. When the differential pressure rises the operator switches to the clean side and changes the elements on the other, without stopping the oil.', [0, 2, 5]);
    for (const x of [2.4, 3.9]) { p.add(cyl('y', 0.55, 0.55, 2.2, m(C.white), x, 4.9, 1)); p.add(head('y', 1, 0.55, m(C.white), x, 6, 1)); }
    p.add(box(1.8, 0.4, 0.5, m(C.yellow), 3.15, 4.2, 1)); p.add(cyl('y', 0.08, 0.08, 0.9, m(C.dark), 3.15, 4.8, 1)); p.add(box(1, 0.1, 0.1, m(C.red), 3.15, 5.3, 1));
    p = part('Oil cooler', 'A small shell-and-tube exchanger cooled by water. A temperature valve bypasses part of the oil round it to hold the supply at about 45 °C.', [6, 0, 0]);
    p.add(cyl('x', 0.75, 0.75, 4.5, m(C.steel), 6.8, 1.4, -1)); p.add(flange('x', 0.95, m(C.blue), 4.5, 1.4, -1)); p.add(flange('x', 0.95, m(C.blue), 9.1, 1.4, -1)); for (const x of [5.4, 8.2]) p.add(box(0.3, 0.7, 1.2, m(C.dark), x, 0.35, -1));
    p = part('Accumulator and rundown tank', 'The bladder accumulator holds oil under pressure to bridge the seconds while the standby pump starts. The overhead rundown tank feeds the bearings by gravity if both pumps are lost, so the machine can coast down safely.', [0, 5, 0]);
    p.add(cyl('y', 0.6, 0.6, 2.4, m(C.red), -6.4, 1.6, 1.2)); p.add(head('y', 1, 0.6, m(C.red), -6.4, 2.8, 1.2)); p.add(head('y', -1, 0.6, m(C.red), -6.4, 0.4, 1.2));
    p.add(cyl('x', 0.9, 0.9, 3.2, m(C.white), -2, 9.5, 0)); p.add(head('x', 1, 0.9, m(C.white), -0.4, 9.5, 0)); p.add(head('x', -1, 0.9, m(C.white), -3.6, 9.5, 0)); for (const x of [-3, -1]) p.add(cyl('y', 0.08, 0.08, 4.2, m(C.dark), x, 6.9, 0));
    p = part('Supply and return headers', 'Pressurised oil goes out to the compressor bearings, seals and gearbox; drain oil comes back by gravity in larger pipes. The supply pressure is the trip that matters: low-low oil pressure stops the machine.', [0, 0, 6]);
    p.add(pipe([[3.15, 6.4, 1], [3.15, 7.4, 1], [10, 7.4, 1]], 0.16, m(C.yellow))); p.add(pipe([[10, 3, 2], [5, 3, 2], [4, 3.7, 2]], 0.26, m(C.green)));
    k.flow([[-2.4, 3.6, -1], [-2.4, 6.4, -1], [2.4, 6.4, 1], [3.15, 7.4, 1], [10, 7.4, 1]], 0xe8b54a, 18, 0.16, 0.1);
    return k;
  };
  if (window.PortlineExtra) Object.assign(B, window.PortlineExtra({ T, PI, m, C, lin, mesh, at, rot, cyl, box, sph, tor, head, pipe, helix, flange, nozzle, make }));
if (window.PortlineExtra2) Object.assign(B, window.PortlineExtra2({ T, PI, m, C, lin, mesh, at, rot, cyl, box, sph, tor, head, pipe, helix, flange, nozzle, make }));
  if (window.PortlineExtra3) Object.assign(B, window.PortlineExtra3({ T, PI, m, C, lin, mesh, at, rot, cyl, box, sph, tor, head, pipe, helix, flange, nozzle, make }));
  for (let i = 4; i <= 9; i++) if (window["PortlineExtra" + i]) Object.assign(B, window["PortlineExtra" + i]({ T, PI, m, C, lin, mesh, at, rot, cyl, box, sph, tor, head, pipe, helix, flange, nozzle, make }));
  const ALIAS = { 'Sour water stripper': 'sws', 'Amine absorber': 'absorber', 'Amine regenerator': 'regen', 'Vacuum column and ejectors': 'vac', 'Clay bleaching and leaf filters': 'clay', 'Standby pump and auto-start': 'pump', 'Lube oil system': 'lube', 'Burner management system': 'furn', 'Overhead condenser and reflux drum': 'ovhd', 'Surge drum': 'drum', 'Reboiler and steam trap': 'reb', 'Anti-surge control': 'comp', 'Compressor surge': 'comp', 'Deaerator and feedwater pumps': 'dea', 'Three-element drum level': 'boiler', 'Shrink and swell': 'boiler', 'pH neutralisation': 'basin', 'Aeration basin and blower': 'blower', 'Online analyser': 'anl', 'PID controller': 'cv', 'Controller modes': 'cv', 'Trips and interlocks': 'xv', 'Alarm priorities': null, 'Site cause-and-effect matrix': null, 'High-performance HMI': null };
  const keyFor = l => (l.n in ALIAS ? ALIAS[l.n] : B[l.s] ? l.s : null);

  // ---------- viewer ----------
  let R, scene, cam, host, cur, sel = null, raf = 0, explode = 0, exTarget = 0, cut = false, animOn = true, view, drag, pinch, onSel;
  const clip = new T.Plane(new T.Vector3(0, 0, -1), 0); let cutZ = 0;
  function init() {
    R = new T.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.localClippingEnabled = true;
    R.domElement.className = 'mvgl';
    scene = new T.Scene();
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#24324c'); gr.addColorStop(1, '#0b111d'); x.fillStyle = gr; x.fillRect(0, 0, 4, 256); const bg = new T.CanvasTexture(c); bg.encoding = T.sRGBEncoding; scene.background = bg;
    scene.add(new T.HemisphereLight(0xe8f0ff, 0x30343a, 0.5));
    const s = new T.DirectionalLight(0xffffff, 1.6); s.position.set(12, 22, 16); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 }); s.shadow.bias = -0.0005; scene.add(s);
    const f = new T.DirectionalLight(0x9fc2ff, 0.5); f.position.set(-14, 8, -10); scene.add(f);
    const hl = new T.PointLight(0xffffff, 0.45, 0, 0); scene.userData.hl = hl; scene.add(hl);
    const fl = new T.Mesh(new T.CircleGeometry(30, 64), new T.MeshStandardMaterial({ color: lin(0x111a2a), roughness: 0.95, transparent: true, alphaMap: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 10, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })() })); fl.rotation.x = -PI / 2; fl.receiveShadow = true; fl.renderOrder = -2; scene.add(fl); scene.userData.floor = fl;
    const grid = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c1: { value: new T.Color(0x3a4f78) }, c2: { value: new T.Color(0x22304d) } }, vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform vec3 c1; uniform vec3 c2; varying vec2 vU; float ln(vec2 p, float s){ vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s); return 1.0 - min(min(g.x, g.y), 1.0); } void main(){ float r = length(vU) / 30.0; float fade = 1.0 - smoothstep(0.45, 1.0, r); float a = ln(vU, 2.0) * 0.5; float b = ln(vU, 10.0); vec3 col = mix(c2, c1, b); gl_FragColor = vec4(col, max(a, b) * fade * 0.9); }', extensions: { derivatives: true } })); grid.rotation.x = -PI / 2; grid.position.y = 0.01; grid.renderOrder = -1; scene.add(grid); scene.userData.grid = grid;
    { const es = new T.Scene(), ec = document.createElement('canvas'); ec.width = 8; ec.height = 256; const ex = ec.getContext('2d'), g2 = ex.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, '#dfe9ff'); g2.addColorStop(0.45, '#7d8ea8'); g2.addColorStop(0.55, '#3a4252'); g2.addColorStop(1, '#14181f'); ex.fillStyle = g2; ex.fillRect(0, 0, 8, 256);
      es.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.MeshBasicMaterial({ map: new T.CanvasTexture(ec), side: T.BackSide })));
      [[30, 25, 10, 2.4], [-28, 18, -20, 1.4], [0, 40, 0, 1.8]].forEach(([x, y, z, k]) => { const pn = new T.Mesh(new T.PlaneGeometry(16, 10), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide })); pn.position.set(x, y, z); pn.lookAt(0, 0, 0); es.add(pn); });
      const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose(); }
    cam = new T.PerspectiveCamera(38, 1, 0.1, 400);
    const el = R.domElement;
    el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, b: e.button }; });
    el.addEventListener('pointermove', e => { if (!drag || pinch) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.b === 2 || e.shiftKey) { view.ty += dy * view.f.d0 * view.dist * 0.0012; } else { view.yaw -= dx * 0.008; view.pitch = Math.max(-0.2, Math.min(1.45, view.pitch + dy * 0.006)); } });
    el.addEventListener('pointerup', e => { if (drag && drag.moved < 6) pick(e); drag = null; });
    el.addEventListener('wheel', e => { e.preventDefault(); view.dist = Math.max(view.min, Math.min(view.max, view.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });
    el.addEventListener('touchstart', e => { if (e.touches.length === 2) { pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), dist: view.dist }; drag = null; } }, { passive: true });
    el.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { e.preventDefault(); const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); view.dist = Math.max(view.min, Math.min(view.max, pinch.dist * pinch.d / d)); } }, { passive: false });
    el.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });
    el.addEventListener('contextmenu', e => e.preventDefault());
    new ResizeObserver(resize).observe(el);
  }
  let inset = 0, insetTop = 0, fr = null, last = 0;
  // ---------- framing ----------
  // the machine fills the free part of the stage: points of every mesh, seen from the opening angle, give the closest distance at which all of them fit, whole and taken apart
  const TV = Math.tan(19 * PI / 180);
  const points = k => { const v = new T.Vector3(); k.root.updateMatrixWorld(true); return k.parts.map(q => { const a = []; q.traverse(o => { if (!o.isMesh || !o.geometry || o.userData.flow) return; const p = o.geometry.attributes.position, st = Math.max(1, p.count / 48); for (let i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i | 0).applyMatrix4(o.matrixWorld); a.push(v.x, v.y, v.z); } }); return a; }); };
  const solve = (pts, parts, e, lift, yaw, pitch, kx, kt, kb) => { // kx, kt, kb: room to the side, above and below, per metre of distance
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch); let A = -1e9, U = -1e9, L = -1e9; pts.forEach((a, i) => { const x = parts[i].userData.ex, X = x.x * e, Y = x.y * e + lift * e, Z = x.z * e; for (let j = 0; j < a.length; j += 3) { const px = a[j] + X, py = a[j + 1] + Y, pz = a[j + 2] + Z, r = Math.abs(px * cy - pz * sy), u = -sp * sy * px + cp * py - sp * cy * pz, d = sy * cp * px + sp * py + cy * cp * pz; A = Math.max(A, r / kx + d); U = Math.max(U, u / kt + d); L = Math.max(L, d - u / kb); } });
    const ty = (U - L) / (cp * (1 / kt + 1 / kb)); return { d: Math.max(A - ty * sp, U - ty * (cp / kt + sp)), ty }; };
  function frameIt(snap) { // again for every size of the stage and every caption over it
    if (!cur || !host || !view) return; const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; const H = h + inset + insetTop, vis = Math.max(80, h - inset - insetTop), f = H / 2 / TV, kx = (w / 2 - Math.max(16, w * 0.05)) / f, kt = (vis / 2 - Math.max(14, vis * 0.055)) / f, kb = (vis / 2 - (inset ? 10 : Math.max(30, vis * 0.07))) / f;
    const a = solve(cur.all, cur.allP, 0, 0, view.yaw0, view.pitch0, kx, kt, kb), b = solve(cur.pts, cur.parts, 1, cur.lift, view.yaw0 + view.turn, view.pitch0, (w / 2 - (w > 700 ? 60 : 20)) / f, (vis / 2 - 40) / f, kb); fr = { d0: a.d, t0: a.ty, d1: b.d, t1: b.ty }; if (snap || !view.f) view.f = Object.assign({}, fr); }
  function resize() { if (!host) return; const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / (h + inset + insetTop); if (inset + insetTop > 0) cam.setViewOffset(w, h + inset + insetTop, 0, inset, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); frameIt(); }
  // the camera glides to the chosen part: it stands in the middle of the free part of the stage, close enough to read, with its neighbours around it. On a wide stage it only leans that way.
  const aim = new T.Vector3(), FB = new T.Box3(), FV = new T.Vector3();
  function look(d, ease) { const L = view.look || (view.look = { k: 0, d, c: new T.Vector3() }); let k = 0;
    if (sel && selG) { FB.setFromObject(selG); if (!FB.isEmpty()) { const slim = host.clientWidth < 700, r = FB.getSize(FV).length() / 2, D = Math.max(d * (slim ? 0.3 : 0.6), Math.min(d * (slim ? 0.8 : 0.92), r / Math.min(TV * cam.aspect, TV) * 1.75 * view.dist)); FB.getCenter(FV); if (L.k < 0.02) { L.c.copy(FV); L.d = D; } else { L.c.lerp(FV, ease); L.d += (D - L.d) * ease; } k = slim ? 1 : 0.5; } }
    L.k += (k - L.k) * ease; return L; }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (!host || !host.isConnected) { cancelAnimationFrame(raf); raf = 0; return; }
    const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000 || 0.016), ease = 1 - Math.pow(0.88, dt * 60); last = now; explode += (exTarget - explode) * ease; // the same pace on every screen
    for (const p of cur.parts) p.position.copy(p.userData.ex).multiplyScalar(explode); cur.root.position.y = cur.y0 + explode * cur.lift; // taken apart, the machine rises so that nothing sinks into the floor
    { const ce = explode > 0.3; if (ce !== cur.ce) { cur.ce = ce; applyLook(); } }
    if (cur.guides) { const on = explode > 0.04; cur.guides.forEach(g => { g.line.visible = on; if (on) { const pa = g.line.geometry.attributes.position; pa.setXYZ(1, g.h.x + g.p.position.x, g.h.y + g.p.position.y, g.h.z + g.p.position.z); pa.needsUpdate = true; g.line.computeLineDistances(); } }); }
    if (animOn) { cur.spins.forEach(s => s.obj.rotation[s.ax] += s.speed * dt); cur.anims.forEach(f => f(t)); }
    cur.flows.forEach(fw => { const vis = animOn && explode < 0.04 && fw.on(); fw.ps.forEach((p, i) => { p.visible = vis; if (vis) p.position.copy(fw.path.getPointAt(((t * fw.speed) + i / fw.ps.length) % 1)); }); });
    for (const k in fr) view.f[k] += (fr[k] - view.f[k]) * ease;
    const F = view.f, yaw = view.yaw + view.turn * Math.max(0, Math.min(1, explode)), d = (F.d0 + (F.d1 - F.d0) * explode) * view.dist, cp = Math.cos(view.pitch);
    const ty = F.t0 + (F.t1 - F.t0) * explode + view.ty, L = look(d, ease), g = d + (L.d - d) * L.k; aim.set(L.c.x * L.k, ty + (L.c.y + view.ty - ty) * L.k, L.c.z * L.k); cam.position.set(aim.x + Math.sin(yaw) * cp * g, aim.y + Math.sin(view.pitch) * g, aim.z + Math.cos(yaw) * cp * g); cam.lookAt(aim); cam.updateMatrixWorld(); scene.userData.hl.position.copy(cam.position);
    if (!selBox) { selBox = new T.Box3Helper(new T.Box3(), new T.Color(0x3fe0ff)); selBox.material.transparent = true; selBox.material.opacity = 0.9; selBox.material.depthTest = false; selBox.renderOrder = 10; selBox.raycast = () => {}; scene.add(selBox); }
    tagR = null; selBox.visible = !!sel; if (sel) { selBox.box.setFromObject(selG); selBox.box.expandByScalar(0.08); }
    if (sel && tagEl) { const v = selBox.box.getCenter(new T.Vector3()).project(cam); const px = (v.x + 1) / 2 * host.clientWidth, py = (1 - v.y) / 2 * host.clientHeight, qx = Math.max(18, Math.min(host.clientWidth - tagEl.offsetWidth + 6, px)); const dn = py < insetTop + 52; tagEl.classList.toggle('dn', dn); tagR = { x: qx - 12 + tagEl.offsetWidth / 2, y: py + (dn ? 20 : -20), w: tagEl.offsetWidth, h: 54 }; tagEl.style.transform = `translate(${qx}px,${py}px)`; tagEl.style.setProperty('--px', Math.max(0, Math.min(tagEl.offsetWidth - 26, px - qx)) + 'px'); }
    names(ease);
    R.render(scene, cam);
  }
  let tagEl = null, tagR = null, selBox = null, selG = null, nbox = null, leads = null, balls = [], turn = 0;
  // taken apart, every part carries its number from the parts list, with its name where the stage is wide enough. Press one to read what the part does.
  function names(ease) {
    const on = explode > 0.4 && balls.length > 1; if (nbox.hidden === on) { nbox.hidden = !on; if (on) host.closest('.mvstage')?.classList.add('used'); } /* the hint would lie on the numbers */ if (!on) return; const W = host.clientWidth, H = host.clientHeight, slim = !!sel || W < 700; if (nbox.slim !== slim) { nbox.slim = slim; nbox.classList.toggle('slim', slim); for (const b of balls) b.w = 0; }
    { const b = balls[turn = (turn + 1) % balls.length], bb = bbox(b.p); if (!bb.isEmpty()) bb.getCenter(b.c).sub(cur.root.position).addScaledVector(b.p.userData.ex, -explode); } // one part a frame: some of them move
    const v = new T.Vector3(), o = Math.min(1, (explode - 0.4) * 6), top = insetTop + 8, bot = H - inset - 8, done = tagR ? [tagR] : []; nbox.style.opacity = o; let path = '';
    for (const b of balls) { if (!b.w) { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; } v.copy(b.c).addScaledVector(b.p.userData.ex, explode).add(cur.root.position).project(cam); b.x = (v.x + 1) / 2 * W; b.y = (1 - v.y) / 2 * H; }
    if (slim && !sel && W < 700) { column(W, H, top, bot, ease); return; }
    for (const b of balls.slice().sort((p, q) => p.y - q.y)) { let show = b.p !== sel && !(sel && W < 700) && b.x > 4 && b.x < W - 4 && b.y > top && b.y < bot; if (b.show !== show) { b.show = show; b.el.style.visibility = show ? '' : 'hidden'; } if (!show) continue; let x = Math.max(b.w / 2 + 6, Math.min(W - b.w / 2 - 6, b.x)); let y = Math.max(top + b.h / 2, b.y - 26); for (let n = 0; n < done.length; n++) for (const q of done) if (Math.abs(q.x - x) < (q.w + b.w) / 2 + 4 && Math.abs(q.y - y) < (q.h + b.h) / 2 + 3) y = q.y + (q.h + b.h) / 2 + 4; y = Math.min(y, bot - b.h / 2); for (let n = 0; n < 4 && done.some(q => Math.abs(q.x - x) < (q.w + b.w) / 2 + 2 && Math.abs(q.y - y) < (q.h + b.h) / 2 + 2); n++) x += (x < W / 2 ? 1 : -1) * (b.w * 0.6 + 4);
      done.push({ x, y, w: b.w, h: b.h }); b.oy = b.oy == null ? y - b.y : b.oy + (y - b.y - b.oy) * ease * 1.6; b.el.style.transform = `translate(${(x - b.w / 2).toFixed(1)}px,${(b.y + b.oy - b.h / 2).toFixed(1)}px)`; path += `M${b.x.toFixed(1)} ${b.y.toFixed(1)}L${x.toFixed(1)} ${(b.y + b.oy).toFixed(1)}M${(b.x - 2.5).toFixed(1)} ${b.y.toFixed(1)}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`; }
    leads.setAttribute('d', path);
  }
  // narrow stage: a tall, slim machine keeps its numbers beside it, left and right in two columns, with a thin line to each part
  let ext = null, extN = 0;
  function column(W, H, top, bot, ease) {
    if (!ext || ++extN % 12 === 0) { const v = new T.Vector3(); let l = 1e9, r = -1e9; for (const b of balls) { const a = cur.pts[cur.parts.indexOf(b.p)], e = b.p.userData.ex; if (a) for (let j = 0; j < a.length; j += 9) { v.set(a[j] + e.x * explode, a[j + 1] + e.y * explode + explode * cur.lift, a[j + 2] + e.z * explode).project(cam); const x = (v.x + 1) / 2 * W; if (x < l) l = x; if (x > r) r = x; } } ext = [l, r]; }
    const on = balls.filter(b => { const s = b.x > 4 && b.x < W - 4 && b.y > top - 0.14 * H && b.y < bot + 0.14 * H; if (s) b.y = Math.max(top + 5, Math.min(bot - 5, b.y)); /* a part just outside the stage keeps its number */ if (b.show !== s) { b.show = s; b.el.style.visibility = s ? '' : 'hidden'; } return s; }).sort((p, q) => p.y - q.y), mid = (ext[0] + ext[1]) / 2, far = W * 0.05; let path = '', n = 0;
    for (const b of on) { if (b.side == null || Math.abs(b.x - mid) > far && Math.sign(b.x - mid) !== b.side) b.side = Math.abs(b.x - mid) > far ? Math.sign(b.x - mid) : n % 2 ? 1 : -1; n++; }
    const room = Math.max(2, Math.floor((bot - top - 26) / 28) + 1), part = s => on.filter(b => b.side === s); // a full column hands the parts nearest the middle to the other side
    for (const s of [-1, 1]) for (let k = part(s).length - room; k > 0 && part(-s).length < room; k--) part(s).sort((p, q) => Math.abs(p.x - mid) - Math.abs(q.x - mid))[0].side = -s;
    for (const s of [-1, 1]) { const L = part(s), g = Math.min(30, (bot - top - 26) / Math.max(1, L.length - 1)), x = s < 0 ? Math.max(20, ext[0] - 24) : Math.min(W - 20, ext[1] + 24); let y = top + 13; for (const b of L) { b.ty = Math.max(y, b.y); y = b.ty + g; } y = bot - 13; for (const b of L.slice().reverse()) { b.ty = Math.min(y, b.ty); y = b.ty - g; }
      for (const b of L) { b.bx = b.bx == null ? x : b.bx + (x - b.bx) * ease; b.oy = b.oy == null ? b.ty - b.y : b.oy + (b.ty - b.y - b.oy) * ease * 1.6; const Y = b.y + b.oy; b.el.style.transform = `translate(${(b.bx - b.w / 2).toFixed(1)}px,${(Y - b.h / 2).toFixed(1)}px)`; path += `M${b.x.toFixed(1)} ${b.y.toFixed(1)}L${b.bx.toFixed(1)} ${Y.toFixed(1)}M${(b.x - 2.5).toFixed(1)} ${b.y.toFixed(1)}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`; } }
    leads.setAttribute('d', path);
  }
  function setNames() { ext = null; if (!nbox) { nbox = document.createElement('div'); nbox.className = 'mvballs'; nbox.innerHTML = '<svg aria-hidden="true"><path/></svg><div></div>'; nbox.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) select(+b.dataset.n); }); leads = nbox.querySelector('path'); } host.insertBefore(nbox, tagEl); nbox.hidden = true; nbox.slim = null; const l = nbox.lastChild; l.textContent = '';
    balls = []; cur.parts.forEach((p, i) => { const bb = bbox(p); if (bb.isEmpty()) return; const el = document.createElement('button'); el.dataset.n = i; el.tabIndex = -1; el.innerHTML = `<i>${i + 1}</i><span></span>`; el.lastChild.textContent = p.userData.name; l.appendChild(el); balls.push({ el, p, w: 0, c: bb.getCenter(new T.Vector3()).sub(cur.root.position) }); }); }
  function pick(e) {
    const r = R.domElement.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
    const hits = ray.intersectObjects(cur.root.children, true).filter(h => !h.object.userData.flow && (!cut || h.point.z <= cutZ + 0.01 || !partOf(h.object).userData.cut));
    const p = hits.length ? partOf(hits[0].object) : null; select(p ? cur.parts.indexOf(p) : -1);
  }
  const partOf = o => { while (o && !cur.parts.includes(o)) o = o.parent; return o; };
  function applyLook() {
    for (const f of cur.flows) if (f.ps[0]) f.ps[0].material.opacity = sel ? 0.22 : 0.9;
    for (const p of cur.parts) p.traverse(o => { if (!o.isMesh || o.userData.flow) return; const mt = o.material; if (!mt.userData.base) mt.userData.base = { dw: mt.depthWrite, op: mt.opacity, tr: mt.transparent, col: mt.color ? mt.color.clone() : null }; const cp_ = cut && p.userData.cut && !(explode > 0.3 && p.userData.ex.z > 0.5); mt.clippingPlanes = cp_ ? [clip] : []; if (mt.userData.side == null) mt.userData.side = mt.side; mt.side = cp_ ? T.DoubleSide : mt.userData.side; const dim = sel && selG !== p && !o.userData.keep; mt.transparent = dim || mt.userData.base.tr; mt.opacity = dim ? 0.3 : mt.userData.base.op; if (mt.color && mt.userData.base.col) { if (dim) mt.color.copy(mt.userData.base.col).lerp(new T.Color(0x7d8aa0).convertSRGBToLinear(), 0.35); else mt.color.copy(mt.userData.base.col); } mt.depthWrite = !dim && mt.userData.base.dw; o.castShadow = !dim; if (mt.emissive) { if (!mt.userData.baseEm) mt.userData.baseEm = mt.emissive.clone(); mt.emissive.copy(mt.userData.baseEm); } mt.needsUpdate = true; });
  }
  function select(i) { sel = i >= 0 ? cur.parts[i] : null; selG = sel; if (sel && bbox(sel).isEmpty()) for (let j = i - 1; j >= 0; j--) if (!bbox(cur.parts[j]).isEmpty()) { selG = cur.parts[j]; break; } /* a part that is drawn inside another one shows that one */ applyLook(); if (tagEl) { tagEl.hidden = !sel; if (sel) tagEl.textContent = sel.userData.name; } onSel && onSel(i); }
  const bbox = root => { const b = new T.Box3(), tb = new T.Box3(); root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh || !o.geometry) return; for (let q = o; q; q = q.parent) if (q.userData && q.userData.flow) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); tb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); b.union(tb); }); return b; };
  function open(el, key, opts = {}) {
    if (!R) init();
    if (cur) scene.remove(cur.root);
    cur = B[key](); scene.add(cur.root); cur.anims.forEach(f => f(performance.now() / 1000)); // moving parts take their places before the picture is framed
    const bb = bbox(cur.root), sz = bb.getSize(new T.Vector3()), ctr = bb.getCenter(new T.Vector3());
    cur.root.position.set(-ctr.x, -bb.min.y + 0.02, -ctr.z);
    { cur.root.updateMatrixWorld(true); const cb = new T.Box3(); for (const q of cur.parts) if (q.userData.cut) cb.union(bbox(q)); cutZ = cb.isEmpty() ? 0 : cb.getCenter(new T.Vector3()).z; clip.constant = cutZ; }
    const r = Math.max(sz.x, sz.y, sz.z);
    view = { yaw: cur.yaw != null ? cur.yaw : 0.6, pitch: 0.32, dist: 1, ty: 0, min: 0.35, max: 2.6 }; // dist: the zoom set by hand, 1 is the whole machine
    cur.y0 = cur.root.position.y; cur.pts = points(cur); const jet = [], o0 = cur.root.position; cur.flows.forEach(f => { for (let i = 0; i <= 20; i++) { const v = f.path.getPointAt(i / 20); jet.push(v.x + o0.x, v.y + o0.y, v.z + o0.z); } }); cur.all = [...cur.pts, jet]; cur.allP = [...cur.parts, { userData: { ex: new T.Vector3() } }]; /* with the flow drawn through it */ { let low = 1e9; cur.pts.forEach((a, i) => { for (let j = 1; j < a.length; j += 3) low = Math.min(low, a[j] + cur.parts[i].userData.ex.y); }); cur.lift = Math.max(0, 0.02 + r * 0.015 - low); }
    { const asp = (el.clientWidth && el.clientHeight) ? el.clientWidth / el.clientHeight : 1; if (asp < 1.35 && sz.x > sz.y * 1.2) { const y0 = view.yaw; let best = 1e9; for (const dy of [0, 0.15, 0.3, 0.45, 0.6]) { const q = solve(cur.pts, cur.parts, 0, 0, y0 + dy, view.pitch, TV * asp * 0.92, TV * 0.92, TV * 0.8).d * (1 + dy * 0.12); if (q < best) { best = q; view.yaw = y0 + dy; } } } } // long machines on a narrow screen: turn them a little so that they fill it
    view.yaw0 = view.yaw; view.pitch0 = view.pitch; view.turn = ((cur.yaw != null ? cur.yaw : 0.6) - view.yaw) * (el.clientWidth > el.clientHeight * 1.05 ? 1 : 0.75); // it turns side-on again as it is taken apart, so that the parts do not hide each other
    { cur.guides = []; const gm = new T.LineDashedMaterial({ color: 0xd2e3ff, dashSize: r * 0.03, gapSize: r * 0.015, transparent: true, opacity: 0.95, depthWrite: false }); cur.root.updateMatrixWorld(true);
      for (const q of cur.parts) { if (q.userData.ex.lengthSq() < 1e-6) continue; const h = cur.root.worldToLocal(new T.Box3().setFromObject(q).getCenter(new T.Vector3())); const g = new T.BufferGeometry().setFromPoints([h.clone(), h.clone()]); const line = new T.Line(g, gm); line.visible = false; line.userData.flow = 1; line.raycast = () => {}; cur.root.add(line); cur.guides.push({ line, h, p: q }); } }
    { const fr = Math.max(6, r * 1.6); scene.userData.floor.scale.setScalar(fr / 30); scene.userData.grid.scale.setScalar(fr / 30); }
    explode = 0; exTarget = 0; cut = !!cur.cutDefault; sel = null; animOn = true;
    host = el; el.appendChild(R.domElement); tagEl = el.querySelector('.mvtag'); tagEl.hidden = true; onSel = opts.onSelect; resize(); frameIt(true); setNames(); applyLook();
    if (!raf) raf = requestAnimationFrame(frame);
    return cur.parts.map(p => ({ name: p.userData.name, desc: p.userData.desc, cut: !!p.userData.cut }));
  }
  const thumbs = {};
  function thumb(key, W = 320, H = 240) {
    if (!key || !B[key]) return null; if (thumbs[key]) return thumbs[key];
    if (!R) init(); if (host) return null; if (selBox) selBox.visible = false;
    const k = B[key](); scene.add(k.root); k.anims.forEach(f => f(0)); k.flows.forEach(f => f.ps.forEach(p => p.visible = false));
    const bb = new T.Box3().setFromObject(k.root), sz = bb.getSize(new T.Vector3()), ctr = bb.getCenter(new T.Vector3()); k.root.position.set(-ctr.x, -bb.min.y + 0.02, -ctr.z);
    R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); k.root.updateMatrixWorld(true);
    const slim = sz.y > 1.8 * Math.max(sz.x, sz.z), yaw = slim ? 0.75 : 0.6, pit = slim ? 0.22 : 0.34, { d, ty } = solve(points(k), k.parts, 0, 0, yaw, pit, TV * W / H * 0.9, TV * 0.88, TV * 0.88); cam.clearViewOffset(); cam.position.set(Math.sin(yaw) * Math.cos(pit) * d, ty + Math.sin(pit) * d, Math.cos(yaw) * Math.cos(pit) * d); cam.lookAt(0, ty, 0); cam.updateMatrixWorld();
    if (k.cutDefault || k.thumbCut) { k.root.updateMatrixWorld(true); const cb = new T.Box3(); for (const q of k.parts) if (q.userData.cut) cb.union(new T.Box3().setFromObject(q)); if (!cb.isEmpty()) { const pl = new T.Plane(new T.Vector3(0, 0, -1), cb.getCenter(new T.Vector3()).z); for (const q of k.parts) if (q.userData.cut) q.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.clippingPlanes = [pl]; o.material.side = T.DoubleSide; } }); } }
    scene.userData.floor.visible = scene.userData.grid.visible = false; R.render(scene, cam); thumbs[key] = R.domElement.toDataURL('image/png'); scene.userData.floor.visible = scene.userData.grid.visible = true; scene.remove(k.root);
    return thumbs[key];
  }
  return {
    thumb,
    keyFor, has: l => !!keyFor(l), open, select, hud: () => (cur && cur.hud ? cur.hud() : ''), setInset: (v, top = 0) => { if (v === inset && top === insetTop) return; inset = v; insetTop = top; resize(); }, hint: () => (cur && cur.hint) || '',
    setExplode: v => { exTarget = v; }, setCut: v => { cut = v; applyLook(); }, setAnim: v => { animOn = v; },
    reset: () => { if (!cur) return; view.yaw = view.yaw0; view.pitch = view.pitch0; view.dist = 1; view.ty = 0; exTarget = 0; select(-1); },
    close: () => { host = null; if (cur) { scene.remove(cur.root); cur = null; } }, // nothing stays behind in the pictures that are drawn next
    count: () => cur ? cur.parts.length : 0,
    isCut: () => cut,
  };
})();
