/* Operator Arena · Skerry Deep Alpha: the platform itself. Jacket legs and bracing standing in the sea, cellar and main decks,
   the drilling derrick with a travelling top drive, living quarters with a helideck, pedestal cranes, flare boom, lifeboats,
   a supply vessel alongside and a sister platform on the horizon. Static steel is merged per material to keep draw calls low. */
window.SceneKit = K => {
  const T = THREE, { scene, anim, M, MET, NT } = K, PI = Math.PI, WY = NT.WY ?? -26;
  const B = new Map(), O = new T.Object3D();
  const G = { box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 14), cyl6: new T.CylinderGeometry(1, 1, 1, 6), sph: new T.SphereGeometry(1, 16, 10) };
  function putM(geo, mat, m4) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m4); (B.get(mat) || B.set(mat, []).get(mat)).push(g); }
  function put(geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); putM(geo, mat, O.matrix); }
  const box = (w, h, d, mt, x, y, z, ry = 0) => put(G.box, mt, x, y, z, w, h, d, 0, ry, 0);
  const cyl = (r, h, mt, x, y, z) => put(G.cyl, mt, x, y, z, r, h, r);
  const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), Q = new T.Quaternion();
  function seg(a, b, r, mt, geo = G.cyl6) { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 0.01) return; Q.setFromUnitVectors(UP, d.clone().normalize()); O.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); O.quaternion.copy(Q); O.scale.set(r, L, r); O.updateMatrix(); putM(geo, mt, O.matrix); O.quaternion.identity(); }
  function flush() { for (const [mat, gs] of B) { let n = 0; for (const g of gs) n += g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0; for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); } const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(P, 3)); mg.setAttribute('normal', new T.BufferAttribute(N, 3)); mg.computeBoundingSphere(); const me = new T.Mesh(mg, mat); me.castShadow = true; me.receiveShadow = true; scene.add(me); } B.clear(); }
  const C = {
    jacket: M(0xc9b46a, { roughness: 0.75, metalness: 0.2 }), splash: M(0x2f3a33, { roughness: 0.9 }), yel: M(0xe3b22b, { roughness: 0.6 }), steel: MET(0x8e979e, { roughness: 0.5 }), grey: M(0x6c757d, { roughness: 0.7 }),
    deck: M(0x5b6167, { roughness: 0.9 }), white: M(0xe8e6df, { roughness: 0.7 }), red: M(0xb0392c, { roughness: 0.6 }), orange: M(0xe0661f, { roughness: 0.5 }), blue: M(0x2d557a, { roughness: 0.6 }), derrick: M(0xdedbd2, { roughness: 0.6 }),
    dark: M(0x262b31, { roughness: 0.8 }), glass: M(0x2a4660, { roughness: 0.2, metalness: 0.5 }), green: M(0x3f5a4a, { roughness: 0.8 }), hull: M(0x24323f, { roughness: 0.6 }), hullR: M(0x8a2e26, { roughness: 0.7 }),
  };
  // ---------- jacket: eight battered legs, bracing, splash zone ----------
  const legs = [];
  for (const x of [-120, -40, 40, 120]) for (const z of [-56, 56]) legs.push([x, z]);
  const bat = (x, z, y) => [x * (1 + (-y) / 900), z * (1 + (-y) / 500)];
  const yb = WY - 60;
  for (const [x, z] of legs) {
    const [bx, bz] = bat(x, z, yb);
    seg([bx, yb, bz], [x, -14, z], 2.1, C.jacket, G.cyl);
    put(G.cyl, C.splash, ...(() => { const [sx, sz] = bat(x, z, WY); return [sx, WY + 1, sz]; })(), 2.35, 7, 2.35);
  }
  // horizontal frames and X bracing on each face above and just below the waterline
  const lv = [-14, WY + 6, WY - 22];
  const faces = [];
  for (let i = 0; i < 3; i++) for (const z of [-56, 56]) faces.push([[[-120, -40, 40, 120][i], z], [[-120, -40, 40, 120][i + 1], z]]);
  for (const x of [-120, -40, 40, 120]) faces.push([[x, -56], [x, 56]]);
  for (const [[x1, z1], [x2, z2]] of faces) {
    for (const y of lv) { const [a, b] = bat(x1, z1, y), [c, d] = bat(x2, z2, y); seg([a, y, b], [c, y, d], 0.9, C.jacket); }
    for (let k = 0; k < lv.length - 1; k++) { const y1 = lv[k], y2 = lv[k + 1]; const [a, b] = bat(x1, z1, y1), [c, d] = bat(x2, z2, y2), [e, f] = bat(x2, z2, y1), [gx, gz] = bat(x1, z1, y2); seg([a, y1, b], [c, y2, d], 0.7, C.jacket); seg([e, y1, f], [gx, y2, gz], 0.7, C.jacket); }
  }
  // risers and caissons down the south face
  for (let i = 0; i < 6; i++) { const x = -60 + i * 6; seg([x, -12, 60], [x * 1.05, yb, 70], 0.55, C.steel, G.cyl); }
  seg([-90, -12, 60], [-95, WY - 6, 66], 1.2, C.grey, G.cyl); seg([100, -12, -60], [104, WY - 6, -66], 1.2, C.grey, G.cyl);
  // ---------- decks: cellar deck, main deck, module sides ----------
  box(280, 1.2, 132, C.deck, 2, -0.7, 0);
  box(270, 1, 124, C.deck, 0, -12, 0);
  for (let x = -130; x <= 130; x += 10) for (const z of [-62, 62]) box(0.6, 11, 0.6, C.yel, x, -6.5, z);
  for (const x of [-130, 130]) for (let z = -60; z <= 60; z += 10) box(0.6, 11, 0.6, C.yel, x, -6.5, z);
  for (const z of [-62, 62]) { box(262, 0.3, 0.3, C.yel, 0, 1.6, z); box(262, 0.3, 0.3, C.yel, 0, -10.8, z); box(262, 1.2, 0.3, C.grey, 0, -1.6, z); }
  for (const x of [-131, 131]) { box(0.3, 0.3, 124, C.yel, x, 1.6, 0); box(0.3, 0.3, 124, C.yel, x, -10.8, 0); }
  // deck trusses between the decks
  for (let x = -120; x <= 120; x += 20) for (const z of [-62, 62]) { seg([x, -11.5, z], [x + 10, -1.3, z], 0.35, C.grey); seg([x + 10, -11.5, z], [x + 20, -1.3, z], 0.35, C.grey); }
  // walkway across the gap between module rows and a laydown area
  box(260, 0.2, 8, M(0x7d756a, { roughness: 0.95 }), 0, 0.1, 0);
  // ---------- derrick ----------
  const dx = 25, dz = -34, d0 = 12, dh = 62;
  const dl = (t, s) => [dx + s[0] * (6.5 - 4 * t), d0 + dh * t, dz + s[1] * (6.5 - 4 * t)];
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const c of cs) seg(dl(0, c), dl(1, c), 0.45, C.derrick);
  for (let i = 0; i < 10; i++) { const t1 = i / 10, t2 = (i + 1) / 10; for (let k = 0; k < 4; k++) { const a = cs[k], b = cs[(k + 1) % 4]; seg(dl(t1, a), dl(t1, b), 0.22, C.derrick); seg(dl(t1, a), dl(t2, b), 0.16, C.derrick); } }
  box(6, 3, 6, C.red, dx, d0 + dh + 1.5, dz); box(9, 0.5, 9, C.derrick, dx, d0 + dh, dz);
  box(26, 1, 26, C.grey, dx, d0, dz); // drill floor
  box(7, 9, 7, C.blue, dx + 13, d0 + 4.5, dz + 6); // doghouse
  box(16, 0.4, 3, C.yel, dx - 16, 6, dz + 4); seg([dx - 8, d0, dz + 4], [dx - 24, 1, dz + 4], 0.5, C.yel); // catwalk / V-door ramp
  // ---------- living quarters, helideck, lifeboats ----------
  for (let f = 0; f < 4; f++) for (let i = 0; i < 8; i++) for (const s of [-1, 1]) box(2.2, 1.4, 0.2, C.glass, -176 + i * 3.2, 3 + f * 5.6, s * 20.15);
  box(3, 30, 3, C.white, -158, 15, -16); // stair tower
  const hx = -188, hy = 26.5;
  for (const [a, b] of [[-178, -6], [-178, 6], [-160, 0]]) seg([a, 18, b], [hx, hy - 1, b * 1.6], 0.5, C.steel);
  { const g = new T.CylinderGeometry(15, 15, 0.8, 8); const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#3e5b4c'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#f2c53d'; x.lineWidth = 12; x.beginPath(); x.arc(128, 128, 86, 0, 7); x.stroke(); x.fillStyle = '#f4f2ea'; x.font = 'bold 120px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 128, 134); x.strokeStyle = '#f4f2ea'; x.lineWidth = 6; x.strokeRect(10, 10, 236, 236);
    const tx = new T.CanvasTexture(c); const top = new T.MeshStandardMaterial({ map: tx, roughness: 0.8 }); const hd = new T.Mesh(g, [C.grey, top, C.grey]); hd.position.set(hx, hy, 0); hd.rotation.y = PI / 8; hd.receiveShadow = true; scene.add(hd);
    const net = new T.Mesh(new T.TorusGeometry(15.4, 0.25, 4, 8), C.yel); net.rotation.x = PI / 2; net.rotation.z = PI / 8; net.position.set(hx, hy + 0.5, 0); scene.add(net); }
  for (let i = 0; i < 4; i++) { const lb = new T.Mesh(T.CapsuleGeometry ? new T.CapsuleGeometry(1.6, 6, 4, 10) : new T.CylinderGeometry(1.6, 1.6, 8, 10), C.orange); lb.rotation.z = PI / 2; lb.position.set(-178 + i * 8, 6, -24.5); scene.add(lb); box(0.4, 6, 0.4, C.steel, -178 + i * 8, 8, -22.5); }
  // ---------- pedestal cranes (slewing) ----------
  const cranes = [];
  for (const [x, z, a0] of [[-60, 60, 0.6], [118, -58, 3.6]]) {
    cyl(2.2, 18, C.yel, x, 9, z);
    const grp = new T.Group(); grp.position.set(x, 18, z);
    const cab = new T.Mesh(new T.BoxGeometry(6, 4, 5), C.yel); cab.position.set(0, 2, 0); grp.add(cab);
    const win = new T.Mesh(new T.BoxGeometry(0.2, 1.6, 3.6), C.glass); win.position.set(3.05, 2.6, 0); grp.add(win);
    const boom = new T.Group(); boom.position.set(2, 2, 0); boom.rotation.z = 0.55;
    for (const s of [-1, 1]) for (const yy of [-0.8, 0.8]) { const r = new T.Mesh(new T.BoxGeometry(34, 0.35, 0.35), C.yel); r.position.set(17, yy, s * 0.9); boom.add(r); }
    for (let i = 0; i < 12; i++) { const r = new T.Mesh(new T.BoxGeometry(0.2, 1.9, 0.2), C.yel); r.position.set(1.5 + i * 2.8, 0, 0.9); r.rotation.z = 0.6; boom.add(r); const r2 = r.clone(); r2.position.z = -0.9; boom.add(r2); }
    grp.add(boom); const hook = new T.Mesh(new T.BoxGeometry(0.4, 10, 0.4), C.dark); hook.position.set(2 + 34 * Math.cos(0.55), 2 + 34 * Math.sin(0.55) - 5, 0); grp.add(hook);
    grp.rotation.y = a0; scene.add(grp); cranes.push([grp, a0]);
  }
  anim.push(t => cranes.forEach(([g, a], i) => { g.rotation.y = a + Math.sin(t * 0.05 + i * 2) * 0.6; }));
  // ---------- flare boom ----------
  const fb0 = [134, 2, 0], fb1 = [230, 0.5, 0];
  for (const o of [[0, 0, -2.2], [0, 0, 2.2], [0, 3.2, 0]]) seg([fb0[0], fb0[1] + o[1], o[2]], [fb1[0], fb1[1] + o[1], o[2] * 0.5], 0.4, C.white);
  for (let i = 0; i < 14; i++) { const x = fb0[0] + (fb1[0] - fb0[0]) * i / 14, x2 = fb0[0] + (fb1[0] - fb0[0]) * (i + 1) / 14, s = 1 - i / 28; seg([x, 2, -2.2 * s], [x2, 5.2, 0], 0.2, C.white); seg([x, 2, 2.2 * s], [x2, 5.2, 0], 0.2, C.white); seg([x, 2, -2.2 * s], [x, 2, 2.2 * s], 0.2, C.white); }
  seg([134, -11, 0], [170, 1.5, 0], 0.6, C.white);
  // ---------- top drive and travelling block (moves with the drilling) ----------
  const td = new T.Group(); const tdb = new T.Mesh(new T.BoxGeometry(2.6, 4, 2.6), C.yel); td.add(tdb); const bl = new T.Mesh(new T.BoxGeometry(1.8, 2, 1.8), C.red); bl.position.y = 3; td.add(bl);
  const pipe = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 1, 8), C.steel); td.add(pipe); td.position.set(dx, 40, dz); scene.add(td);
  const lines = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1, 4), C.dark); scene.add(lines);
  anim.push(() => { const S = PL.S; if (!S || !S.u.drl) return; const z = S.u.drl.depth % 27, y = d0 + 3 + 40 * (1 - z / 27); td.position.y = y; pipe.scale.y = y - d0 - 2; pipe.position.y = -(y - d0 - 2) / 2 - 2; tdb.rotation.y += PL.get('SI-101') / 60 * 0.1; lines.scale.y = d0 + dh - y - 4; lines.position.set(dx + 0.6, (d0 + dh + y + 4) / 2, dz); });
  // ---------- supply vessel alongside ----------
  const sv = new T.Group();
  const hullG = new T.BoxGeometry(72, 7, 16); const hull = new T.Mesh(hullG, C.hull); hull.position.y = 1.5; sv.add(hull);
  const boot = new T.Mesh(new T.BoxGeometry(72.2, 1.6, 16.2), C.hullR); boot.position.y = -1.2; sv.add(boot);
  const bow = new T.Mesh(new T.CylinderGeometry(8, 8, 7, 3, 1, false, 0, PI), C.hull); bow.rotation.y = -PI / 2; bow.position.set(36, 1.5, 0); bow.scale.set(1, 1, 1.2); sv.add(bow);
  const brg = new T.Mesh(new T.BoxGeometry(14, 9, 15), C.white); brg.position.set(26, 9.5, 0); sv.add(brg);
  const bw = new T.Mesh(new T.BoxGeometry(14.2, 1.6, 15.2), C.glass); bw.position.set(26, 12.4, 0); sv.add(bw);
  const deckC = [0x7a4034, 0x44617a, 0x4f6150, 0xb3b0a8, 0x8e5d3c];
  for (let i = 0; i < 8; i++) { const c = new T.Mesh(new T.BoxGeometry(6, 2.6, 2.6), M(deckC[i % 5], { roughness: 0.8 })); c.position.set(-28 + (i % 4) * 7, 6.3, i < 4 ? -3.5 : 3.5); sv.add(c); }
  for (let i = 0; i < 3; i++) { const p = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 12, 8), C.steel); p.rotation.z = PI / 2; p.position.set(-4, 5.6 + i * 1.0, -1 + i); sv.add(p); }
  sv.position.set(40, WY + 1, 104); scene.add(sv);
  const wake = new T.Mesh(new T.PlaneGeometry(30, 18), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false })); wake.rotation.x = -PI / 2; wake.position.set(-12, WY + 0.4, 104); scene.add(wake);
  anim.push(t => { sv.position.y = WY + 1 + Math.sin(t * 0.8) * 0.45 * (PL.S && PL.S.u.utl ? PL.S.u.utl.wave / 1.6 : 1); sv.rotation.x = Math.sin(t * 0.6) * 0.02; sv.rotation.z = Math.sin(t * 0.5) * 0.01; });
  // ---------- sister platform on the horizon and a standby vessel ----------
  const far = (x, z, s) => { for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(1.6 * s, 30 * s, 1.6 * s, C.jacket, x + lx * 22 * s, WY + 15 * s, z + lz * 14 * s); box(60 * s, 10 * s, 40 * s, C.grey, x, WY + 34 * s, z); box(20 * s, 16 * s, 16 * s, C.white, x - 16 * s, WY + 47 * s, z); for (let i = 0; i < 4; i++) box(1 * s, 28 * s, 1 * s, C.derrick, x + 14 * s + (i % 2) * 6 * s, WY + 53 * s, z + (i < 2 ? -3 : 3) * s); };
  far(-1100, -1600, 1.6); far(1500, -2100, 1.4);
  box(30, 5, 8, C.red, -420, WY + 2, 380); box(8, 6, 7, C.white, -410, WY + 6, 380);
  flush();
  // ---------- flare flame from the boom tip already handled by the flare model; add sea spray rings at the legs ----------
  const foam = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false });
  for (const [x, z] of legs) { const [sx, sz] = bat(x, z, WY); const r = new T.Mesh(new T.RingGeometry(2.6, 4.2, 20), foam); r.rotation.x = -PI / 2; r.position.set(sx, WY + 0.3, sz); scene.add(r); anim.push(t => { const s = 1 + 0.15 * Math.sin(t * 1.3 + x); r.scale.set(s, s, s); }); }
};
