/* Portline harbour detail kit: dense refinery skyline, tank farms, spheres, steel structures, air coolers,
   rail, traffic, steam and smoke, better water. Static parts are merged per material to keep draw calls low. */
window.SceneKit = K => {
  const T = THREE, { scene, anim, M, MET, NT } = K, PI = Math.PI;
  // ---------- batching ----------
  const B = new Map(), O = new T.Object3D();
  const G = { box: new T.BoxGeometry(1, 1, 1), sph: new T.SphereGeometry(1, 24, 14), hemi: new T.SphereGeometry(1, 24, 8, 0, PI * 2, 0, PI / 2), cyl: {}, cone: {}, tor: {} };
  const cylG = s => G.cyl[s] || (G.cyl[s] = new T.CylinderGeometry(1, 1, 1, s));
  const coneG = s => G.cone[s] || (G.cone[s] = new T.ConeGeometry(1, 1, s));
  const torG = (r, t, s) => { const k = r + ':' + t + ':' + s; return G.tor[k] || (G.tor[k] = new T.TorusGeometry(r, t, 5, s)); };
  function putM(geo, mat, m4) { const g = (geo.index ? geo.toNonIndexed() : geo.clone()); g.applyMatrix4(m4); if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); (B.get(mat) || B.set(mat, []).get(mat)).push(g); }
  function put(geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); putM(geo, mat, O.matrix); }
  const box = (w, h, d, mt, x, y, z, ry = 0) => put(G.box, mt, x, y, z, w, h, d, 0, ry, 0);
  const cyl = (r, h, mt, x, y, z, s = 20) => put(cylG(s), mt, x, y, z, r, h, r);
  const cylX = (r, len, mt, x, y, z, s = 14) => put(cylG(s), mt, x, y, z, r, len, r, 0, 0, PI / 2);
  const cylZ = (r, len, mt, x, y, z, s = 14) => put(cylG(s), mt, x, y, z, r, len, r, PI / 2, 0, 0);
  const sph = (r, mt, x, y, z, sy = 1) => put(G.sph, mt, x, y, z, r, r * sy, r);
  const dome = (r, mt, x, y, z, sy = 0.35) => put(G.hemi, mt, x, y, z, r, r * sy, r);
  const cone = (r, h, mt, x, y, z, s = 24) => put(coneG(s), mt, x, y, z, r, h, r);
  const ring = (r, t, mt, x, y, z, s = 32) => put(torG(r, t, s), mt, x, y, z, 1, 1, 1, PI / 2, 0, 0);
  const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), Q = new T.Quaternion();
  function seg(a, b, r, mt, s = 8) { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 0.01) return; Q.setFromUnitVectors(UP, d.clone().normalize()); O.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); O.quaternion.copy(Q); O.scale.set(r, L, r); O.updateMatrix(); putM(cylG(s), mt, O.matrix); O.quaternion.identity(); }
  const line = (pts, r, mt) => { for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], r, mt); };
  function flush() { for (const [mat, gs] of B) { let n = 0; for (const g of gs) n += g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0; for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); } const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(P, 3)); mg.setAttribute('normal', new T.BufferAttribute(N, 3)); mg.setAttribute('uv', new T.BufferAttribute(U, 2)); mg.computeBoundingSphere(); const me = new T.Mesh(mg, mat); me.castShadow = !mat.transparent; me.receiveShadow = true; scene.add(me); } B.clear(); }

  // ---------- materials ----------
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const C = {
    alu: MET(0xd4d9dd, { roughness: 0.34, metalness: 0.7 }), steel: MET(0x9aa4ad, { roughness: 0.45, metalness: 0.6 }), dark: M(0x3b434c, { roughness: 0.7 }), str: M(0x56606b, { roughness: 0.6, metalness: 0.3 }),
    yel: M(0xc9a227, { roughness: 0.8 }), grate: M(0x2f353c, { roughness: 0.9 }), conc: M(0xb9b4aa, { roughness: 0.95 }), concD: M(0x8f8a80, { roughness: 0.95 }),
    tank: M(0xe4e2dc, { roughness: 0.5, metalness: 0.12 }), tank2: M(0xdcd6ca, { roughness: 0.55, metalness: 0.1 }), tank3: M(0xd6dadb, { roughness: 0.5, metalness: 0.15 }), roof: M(0xa9afb3, { roughness: 0.5, metalness: 0.3 }), sph: M(0xebe7de, { roughness: 0.35, metalness: 0.15 }),
    red: M(0x9a3f33, { roughness: 0.6 }), band2: M(0xa8803e, { roughness: 0.6 }), blue: M(0x355f88, { roughness: 0.5 }), green: M(0x46665a, { roughness: 0.7 }), rust: M(0x8a4b32, { roughness: 0.8 }), white: M(0xe9e9e4, { roughness: 0.7 }),
    brick: M(0x9a5a45, { roughness: 0.9 }), glass: M(0x27435e, { roughness: 0.15, metalness: 0.5 }), black: M(0x1d2127, { roughness: 0.8 }), gravel: M(0x9c958a, { roughness: 1 }), grass: M(0x6f7a4e, { roughness: 1 }),
    pipes: [MET(0xb3bcc3, { roughness: 0.4 }), M(0xd9ddde, { roughness: 0.5 }), MET(0x9a8b6a, { roughness: 0.5 }), M(0x60788c, { roughness: 0.5 }), M(0xa8925a, { roughness: 0.5 }), M(0x7d4a3a, { roughness: 0.6 }), M(0x4f7a5a, { roughness: 0.6 })],
  };
  NT.win = NT.win || []; const winM = M(0x2a4660, { roughness: 0.2, metalness: 0.4 }); NT.win.push(winM);

  // ---------- builders ----------
  function bund(x0, z0, x1, z1) { box(x1 - x0, 0.15, z1 - z0, C.gravel, (x0 + x1) / 2, 0.12, (z0 + z1) / 2); const h = 2.2, t = 1; box(x1 - x0, h, t, C.conc, (x0 + x1) / 2, h / 2, z0); box(x1 - x0, h, t, C.conc, (x0 + x1) / 2, h / 2, z1); box(t, h, z1 - z0, C.conc, x0, h / 2, (z0 + z1) / 2); box(t, h, z1 - z0, C.conc, x1, h / 2, (z0 + z1) / 2); }
  function tank(x, z, r, h, opt = {}) {
    AO.push([x, z, r]); cyl(r + 0.6, 0.6, C.concD, x, 0.3, z, 36); cyl(r, h, opt.mat || [C.tank, C.tank2, C.tank3][(Math.abs(x * 7 + z) | 0) % 3], x, h / 2 + 0.6, z, 40);
    for (let y = h * 0.33; y < h; y += h * 0.33) cyl(r + 0.25, 0.35, C.roof, x, y + 0.6, z, 40);
    if (!opt.noband) cyl(r + 0.12, 0.8, [C.blue, C.green, C.band2, C.red][(Math.abs(x * 3 + z * 5) | 0) % 4], x, h - 1.4, z, 40);
    if (opt.float) { cyl(r + 0.5, 1.1, C.roof, x, h + 0.9, z, 40); cyl(r - 0.6, 0.4, C.dark, x, h - 1.2, z, 32); box(r * 1.7, 0.4, 1.2, C.str, x, h - 0.4, z, 0.4); }
    else { cone(r * 1.01, r * 0.18, C.roof, x, h + 0.6 + r * 0.09, z, 40); cyl(r + 0.3, 1, C.roof, x, h + 0.4, z, 40); }
    // spiral stair
    const n = Math.round(h / 0.9), a0 = opt.a0 ?? rnd() * PI * 2;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 1.4, y = 0.8 + i / n * h; box(1.6, 0.18, 0.9, C.str, x + Math.cos(a) * (r + 0.9), y, z + Math.sin(a) * (r + 0.9), -a); }
    const pts = []; for (let i = 0; i <= 10; i++) { const a = a0 + i / 10 * 1.4, y = 0.8 + i / 10 * h + 1.1; pts.push([x + Math.cos(a) * (r + 1.6), y, z + Math.sin(a) * (r + 1.6)]); } line(pts, 0.08, C.yel);
    ring(r + 0.15, 0.12, C.yel, x, h + 1.8, z, 40);
    // nozzle + valve at the foot
    const a = a0 + PI * 0.9; cylX(0.7, 6, C.pipes[2], x + Math.cos(a) * (r + 2.5), 1.6, z + Math.sin(a) * (r + 2.5));
  }
  function horton(x, z, r) {
    AO.push([x, z, r]); sph(r, C.sph, x, r + 5, z);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; const lx = x + Math.cos(a) * r * 0.9, lz = z + Math.sin(a) * r * 0.9; seg([lx, 0, lz], [lx, r + 5, lz], 0.55, C.steel); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, b = (i + 1) / 8 * PI * 2; seg([x + Math.cos(a) * r * 0.9, 1, z + Math.sin(a) * r * 0.9], [x + Math.cos(b) * r * 0.9, r * 0.7, z + Math.sin(b) * r * 0.9], 0.18, C.steel); }
    ring(r * 1.0, 0.25, C.yel, x, r + 5, z, 40); cyl(r * 0.6, 0.3, C.str, x, 2 * r + 5.2, z, 24); ring(r * 0.6, 0.08, C.yel, x, 2 * r + 6.2, z, 24);
    const pts = []; for (let i = 0; i <= 16; i++) { const k = i / 16, a = -0.6 + k * 1.8, rr = r * Math.sin(Math.max(0.15, k) * PI * 0.5 + 0.0) + 1.2; pts.push([x + Math.cos(a) * (r + 1.2), 0.5 + k * (2 * r + 5), z + Math.sin(a) * (r + 1.2)]); } line(pts, 0.35, C.yel);
  }
  function column(x, z, r, h, opt = {}) {
    AO.push([x, z, r + 2]); cyl(r + 0.4, 4, C.concD, x, 2, z, 24); cyl(r, h, opt.mat || C.alu, x, h / 2 + 4, z, 28); dome(r, opt.mat || C.alu, x, h + 4, z, 0.5);
    for (let y = 12; y < h; y += 9) { cyl(r + 2.2, 0.3, C.grate, x, y + 4, z, 24); ring(r + 2.2, 0.1, C.yel, x, y + 5.3, z, 28); }
    box(0.9, h, 0.25, C.yel, x + r + 1.1, h / 2 + 4, z); ring(r + 0.2, 0.12, C.steel, x, h + 2, z, 28);
    // davit + overhead line
    seg([x, h + 4 + r * 0.5, z], [x, h + 8 + r * 0.5, z], 0.35, C.steel); seg([x, h + 8 + r * 0.5, z], [x + 4, h + 8 + r * 0.5, z], 0.25, C.steel);
    line([[x + r * 0.6, h + 3 + r * 0.4, z], [x + r * 0.6, h + 7, z + 0.1], [x + r + 5, h + 7, z], [x + r + 5, 9, z]], opt.ovr || 0.8, C.pipes[1]);
    for (let i = 0; i < 3; i++) { const y = 10 + i * h * 0.25; line([[x - r, y, z], [x - r - 3, y, z], [x - r - 3, 9, z]], 0.5, C.pipes[i % 3]); }
  }
  function frame(x, z, w, d, lv, lh, opt = {}) {
    const nx = Math.max(1, Math.round(w / 8)), nz = Math.max(1, Math.round(d / 8)), H = lv * lh;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) box(0.7, H, 0.7, C.str, x - w / 2 + i * w / nx, H / 2, z - d / 2 + j * d / nz);
    for (let l = 1; l <= lv; l++) { const y = l * lh; box(w, 0.35, d, C.grate, x, y, z); for (let i = 0; i <= nx; i++) box(0.5, 0.6, d, C.str, x - w / 2 + i * w / nx, y - 0.4, z); for (const s of [-1, 1]) { box(w, 0.1, 0.1, C.yel, x, y + 1.1, z + s * d / 2); } box(0.1, 0.1, d, C.yel, x - w / 2, y + 1.1, z); box(0.1, 0.1, d, C.yel, x + w / 2, y + 1.1, z); }
    for (let l = 0; l < lv; l++) { const y0 = l * lh, y1 = y0 + lh; seg([x - w / 2, y0, z - d / 2], [x - w / 2 + w / nx, y1, z - d / 2], 0.22, C.str); seg([x + w / 2, y0, z + d / 2], [x + w / 2 - w / nx, y1, z + d / 2], 0.22, C.str); }
    // stair tower
    const sx = x + w / 2 + 2.5; for (let l = 0; l < lv; l++) { seg([sx - 1, l * lh, z - d / 2 + 1], [sx - 1, (l + 1) * lh, z - d / 2 + 6], 0.5, C.yel); box(3, 0.25, 3, C.grate, sx, (l + 1) * lh, z - d / 2 + 6); }
    box(0.5, H, 0.5, C.str, sx + 1.5, H / 2, z - d / 2 + 7.5);
    // equipment on decks
    if (opt.drums) for (let l = 1; l <= Math.min(lv, 3); l++) { cylX(1.6, w * 0.45, C.alu, x - w * 0.15, l * lh + 2, z + (l % 2 ? -d * 0.2 : d * 0.2), 18); sph(1.6, C.alu, x - w * 0.15 - w * 0.225, l * lh + 2, z + (l % 2 ? -d * 0.2 : d * 0.2)); sph(1.6, C.alu, x - w * 0.15 + w * 0.225, l * lh + 2, z + (l % 2 ? -d * 0.2 : d * 0.2)); }
    if (opt.hx) for (let i = 0; i < 3; i++) { cylX(1.1, 7, C.steel, x + w * 0.2, 1.8, z - d / 2 + 4 + i * 4, 14); cyl(1.2, 1.4, C.blue, x + w * 0.2 - 4, 1.8, z - d / 2 + 4 + i * 4, 14); }
    return H;
  }
  const AO = [];
  const fans = []; let fanGeo = null, fanMat = null;
  function coolers(x0, x1, z, y, w = 12) {
    const n = Math.floor((x1 - x0) / 7);
    for (let x = x0; x <= x1; x += 12) { box(0.6, y, 0.6, C.str, x, y / 2, z - w / 2); box(0.6, y, 0.6, C.str, x, y / 2, z + w / 2); }
    box(x1 - x0, 0.5, w, C.grate, (x0 + x1) / 2, y, z); box(x1 - x0, 2.2, w, C.steel, (x0 + x1) / 2, y + 1.6, z);
    box(x1 - x0, 0.15, w + 1, C.str, (x0 + x1) / 2, y + 2.9, z);
    for (let i = 0; i < n; i++) { const fx = x0 + 3.5 + i * (x1 - x0 - 7) / Math.max(1, n - 1); for (const fz of [-w / 4, w / 4]) { cyl(2.6, 1.2, C.dark, fx, y + 3.5, z + fz, 20); fans.push([fx, y + 4.2, z + fz]); } }
    box(x1 - x0 + 2, 0.1, 0.1, C.yel, (x0 + x1) / 2, y + 4.2, z - w / 2 - 0.2); box(x1 - x0 + 2, 0.1, 0.1, C.yel, (x0 + x1) / 2, y + 4.2, z + w / 2 + 0.2);
  }
  function building(x, z, w, d, h, mt, opt = {}) {
    box(w, h, d, mt, x, h / 2, z); box(w + 0.8, 0.7, d + 0.8, C.dark, x, h + 0.35, z);
    for (let yy = 2.5; yy < h - 1; yy += 3.6) for (let i = -w / 2 + 2.5; i < w / 2 - 1.5; i += 3.4) { box(2.2, 1.5, 0.15, winM, x + i, yy, z + d / 2 + 0.05); box(2.2, 1.5, 0.15, winM, x + i, yy, z - d / 2 - 0.05); }
    box(w + 0.8, 1.2, 0.5, C.concD, x, h + 0.9, z + d / 2 + 0.2); box(w + 0.8, 1.2, 0.5, C.concD, x, h + 0.9, z - d / 2 - 0.2); box(w * 0.3, 0.3, 3, C.dark, x, 3.6, z + d / 2 + 1.5);
    if (opt.hvac !== false) for (let i = 0; i < 3; i++) box(3, 1.6, 2.4, C.steel, x - w / 3 + i * w / 3, h + 1.5, z);
  }
  function transformer(x, z) { box(5, 4, 3.4, C.green, x, 2.4, z); for (let i = 0; i < 6; i++) box(0.15, 3, 4.4, C.green, x - 2 + i * 0.8, 2.4, z); for (const dx of [-1.4, 0, 1.4]) { cyl(0.25, 2.4, C.white, x + dx, 5.4, z, 10); } box(5.4, 0.5, 3.8, C.concD, x, 0.25, z); }
  function car(x, z, ry, col) { const m = C[col] || C.white; box(4.2, 1.2, 1.9, m, x, 0.8, z, ry); box(2.4, 0.9, 1.7, C.glass, x - Math.sin(ry) * 0.2, 1.8, z, ry); }

  // ---------- ground detail: verges and parking ----------
  box(880, 0.12, 6, C.grass, -20, 0.3, -142); box(880, 0.12, 6, C.grass, -20, 0.3, -2);
  // ---------- pipes on sleepers along the roads (fills the ground like a real site) ----------
  for (const [z0, x0, x1] of [[-22, -440, 400], [-118, -440, 400], [-146, -440, 400]]) { for (let x = x0; x <= x1; x += 9) box(0.8, 0.9, 6.4, C.concD, x, 0.45, z0); [2, 0, 5, 1, 3].forEach((pi, i) => cylX(0.42 + (i === 1 ? 0.25 : 0), x1 - x0, C.pipes[pi], (x0 + x1) / 2, 1.4 + (i === 1 ? 0.25 : 0), z0 - 2.4 + i * 1.2, 10)); }
  // ---------- ground texture: worn concrete with stains instead of a tile grid ----------
  if (NT.land) { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#77736b'; x.fillRect(0, 0, 512, 512); const im = x.getImageData(0, 0, 512, 512); for (let i = 0; i < im.data.length; i += 4) { const v = (Math.random() - 0.5) * 22; im.data[i] += v; im.data[i + 1] += v; im.data[i + 2] += v; } x.putImageData(im, 0, 0);
    for (let i = 0; i < 90; i++) { const px = Math.random() * 512, py = Math.random() * 512, r = 8 + Math.random() * 50, g = x.createRadialGradient(px, py, 0, px, py, r), dark = Math.random() < 0.6; g.addColorStop(0, dark ? 'rgba(40,36,30,.16)' : 'rgba(255,250,240,.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
    x.strokeStyle = 'rgba(40,40,40,.18)'; x.lineWidth = 1.5; for (let k = 0; k <= 512; k += 128) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 512); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(512, k); x.stroke(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(9, 5); t.anisotropy = 8; t.encoding = T.sRGBEncoding; NT.land.material = M(0xffffff, { map: t, roughness: 0.95 }); }
  // ---------- patchwork fields beyond the fence ----------
  if (NT.grass) { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); const cols = ['#646e50', '#6c7656', '#7b8160', '#5e674e', '#9f9468', '#59624d', '#968a68', '#68724f', '#766a55', '#a89c72']; x.fillStyle = '#66704f'; x.fillRect(0, 0, 512, 512); { let y = 0; while (y < 512) { const hh = 60 + Math.random() * 80 | 0; let xx = 0; while (xx < 512) { const ww = 70 + Math.random() * 150 | 0; x.fillStyle = cols[Math.random() * cols.length | 0]; x.globalAlpha = 0.75; x.fillRect(xx, y, ww, hh); x.globalAlpha = 1; x.fillStyle = 'rgba(40,58,32,.55)'; for (let t = 0; t < hh; t += 5) x.fillRect(xx + ww - 2 + Math.random() * 2, y + t, 3, 4); xx += ww; } x.fillStyle = 'rgba(40,58,32,.55)'; for (let t = 0; t < 512; t += 5) x.fillRect(t, y + hh - 2 + Math.random() * 2, 4, 3); y += hh; } } x.strokeStyle = 'rgba(170,160,120,.55)'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 300); x.bezierCurveTo(150, 260, 330, 380, 512, 320); x.stroke();
    const im = x.getImageData(0, 0, 512, 512); for (let i = 0; i < im.data.length; i += 4) { const v = (Math.random() - 0.5) * 18; im.data[i] += v; im.data[i + 1] += v; im.data[i + 2] += v; } x.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(6, 3); t.anisotropy = 8; t.encoding = T.sRGBEncoding; const gm = M(0xffffff, { map: t, roughness: 1 }); NT.grass.forEach(g => g.material = gm); }
  // ---------- north-west tank farm ----------
  bund(-458, -280, -302, -178); bund(-458, -312, -302, -284);
  for (const [x, z] of [[-430, -205], [-380, -205], [-330, -205], [-430, -252], [-380, -252], [-330, -252]]) tank(x, z, 19, 20, { float: (x / 50 | 0) % 2 === 0 });
  for (const [x, z] of [[-440, -298], [-405, -298], [-370, -298], [-335, -298]]) tank(x, z, 9, 12, { mat: C.white });
  line([[-458, 2, -228], [-260, 2, -228], [-260, 2, -150]], 0.9, C.pipes[2]); line([[-458, 3.6, -230], [-255, 3.6, -230], [-255, 3.6, -150]], 0.7, C.pipes[0]);
  for (let x = -450; x < -260; x += 14) box(0.5, 4, 3, C.concD, x, 1.6, -229);
  // ---------- LPG spheres ----------
  bund(-280, -250, -150, -180); for (const x of [-255, -215, -175]) horton(x, -215, 13);
  box(60, 3, 8, C.steel, -215, 1.5, -242);
  // ---------- hydrotreater / reformer block (the skyline) ----------
  { const fx = -55, fz = -230; box(150, 0.4, 92, C.conc, fx, 0.25, fz);
    const H = frame(fx, fz, 48, 24, 4, 7.5, { drums: true });
    coolers(fx - 24, fx + 24, fz, H + 1, 14);
    column(-112, -205, 4.2, 62, { ovr: 1 }); column(-100, -262, 3.2, 48); column(12, -200, 3.6, 54); column(28, -258, 2.6, 40);
    for (const [x, z] of [[-6, -262], [8, -275]]) { cyl(4.4, 20, C.steel, x, 14, z, 28); dome(4.4, C.steel, x, 24, z, 0.6); dome(4.4, C.steel, x, 4, z, -0.6); cyl(5, 3, C.concD, x, 1.5, z, 24); ring(6, 0.12, C.yel, x, 26, z, 28); cyl(6, 0.3, C.grate, x, 25, z, 24); }
    // fired heater with stacks
    { const hx = -88, hz = -235; box(24, 16, 12, C.rust, hx, 8, hz); box(14, 6, 8, C.concD, hx, 19, hz); cyl(1.8, 34, C.white, hx - 4, 39, hz, 16); cyl(1.8, 34, C.white, hx + 4, 39, hz, 16); for (const sx of [-4, 4]) for (let k = 0; k < 2; k++) cyl(1.85, 1.2, C.red, hx + sx, 50 + k * 4, hz, 16); for (let k = 0; k < 5; k++) box(1.6, 1.6, 0.4, M(0x1a0c06), hx - 9 + k * 4.5, 2, hz + 6.2); box(28, 0.4, 16, C.grate, hx, 16.2, hz); }
    // block pipe rack
    for (let x = -120; x <= 40; x += 10) { box(0.6, 9, 0.6, C.str, x, 4.5, -186); box(0.6, 9, 0.6, C.str, x, 4.5, -180); box(0.6, 0.6, 6.6, C.str, x, 9, -183); box(0.5, 0.5, 6.6, C.str, x, 5.5, -183); }
    C.pipes.forEach((mt, i) => cylX(0.45, 160, mt, -40, 9.8, -185.6 + i * 0.95, 10)); for (let i = 0; i < 4; i++) cylX(0.4, 160, C.pipes[(i + 2) % 7], -40, 6.3, -185.4 + i * 1.5, 10);
    // pumps under the rack
    for (let x = -110; x < 30; x += 16) for (const dz of [-174, -192]) { box(5, 0.6, 2, C.concD, x, 0.5, dz); cylX(0.8, 2.2, C.blue, x - 1.2, 1.6, dz, 12); cyl(1, 1, C.red, x + 1.4, 1.7, dz, 14); line([[x + 1.4, 2.2, dz], [x + 1.4, 9.8, dz], [x + 1.4, 9.8, -183]], 0.25, C.pipes[x / 16 & 3]); }
  }
  // ---------- second process block east of the control room ----------
  { const fx = 105, fz = -228; box(90, 0.4, 70, C.conc, fx, 0.25, fz); const H = frame(fx - 10, fz + 6, 32, 20, 3, 7, { drums: true, hx: true }); coolers(fx - 26, fx + 6, fz + 6, H + 1, 12); column(fx + 22, fz - 12, 3, 44); column(fx + 30, fz + 14, 2.4, 34); }
  // ---------- substation, workshop, offices, parking ----------
  { box(46, 0.3, 30, C.gravel, 190, 0.25, -200); for (let i = 0; i < 4; i++) transformer(176 + i * 10, -205); for (let x = 168; x <= 212; x += 4) box(0.15, 2.4, 0.15, C.steel, x, 1.2, -186); box(46, 0.1, 0.1, C.steel, 190, 2.4, -186); box(14, 5, 8, C.white, 205, 2.5, -194);
    for (let i = 0; i < 6; i++) seg([170 + i * 8, 9, -214], [170 + i * 8, 0, -214], 0.3, C.steel); line([[170, 9, -214], [210, 9, -214]], 0.15, C.dark);
    building(170, -265, 46, 22, 11, M(0xb8bec4), { hvac: true }); building(232, -272, 26, 16, 14, M(0xd8d2c4)); box(60, 0.15, 26, C.dark, 250, 0.3, -238);
    const cc = ['white', 'red', 'blue', 'dark', 'white', 'green', 'steel', 'white']; for (let i = 0; i < 12; i++) car(226 + (i % 6) * 8, -232 - (i / 6 | 0) * 10, PI / 2, cc[i % cc.length]); }
  // ---------- mechanical draft cooling tower + NE tanks ----------
  { const cx = 330, cz = -180; box(70, 14, 22, C.concD, cx, 7, cz); box(72, 1, 24, C.dark, cx, 14.5, cz); for (let i = 0; i < 5; i++) { cyl(5, 4, C.conc, cx - 28 + i * 14, 16.5, cz, 24); fans.push([cx - 28 + i * 14, 17.5, cz]); }
    for (let i = 0; i < 7; i++) box(8, 9, 0.3, C.dark, cx - 30 + i * 10, 6, cz + 11.2);
    bund(270, -320, 420, -215); for (const [x, z] of [[295, -240], [335, -240], [375, -240], [295, -290], [335, -290], [375, -290]]) tank(x, z, 15, 16, { float: x === 335 }); }
  // ---------- west tank terminal storage and day tanks ----------
  bund(-440, -25, -385, 125); for (const [z, r, h, f] of [[0, 17, 20, 1], [50, 17, 20, 0], [100, 15, 18, 1]]) tank(-412, z, r, h, { float: !!f });
  bund(-395, -82, -310, -40); tank(-375, -61, 12, 15, {}); tank(-332, -61, 12, 15, { float: true });
  bund(-80, -112, -5, -80); tank(-60, -96, 10, 13, { mat: C.white }); tank(-25, -96, 10, 13, { mat: C.white });
  // ---------- rail siding with tank cars ----------
  { box(760, 0.5, 6, C.gravel, -40, 0.25, -318); for (const dz of [-1.5, 1.5]) box(760, 0.35, 0.3, C.steel, -40, 0.7, -318 + dz);
    for (let x = -400; x < 340; x += 2.5) box(0.6, 0.2, 4, C.rust, x, 0.5, -318);
    for (let i = 0; i < 18; i++) { const x = -250 + i * 15; cylX(1.9, 12, i % 4 === 0 ? C.black : C.white, x, 3.6, -318, 16); box(13, 0.6, 2.6, C.black, x, 1.6, -318); box(1, 0.6, 2.2, C.dark, x, 5.6, -318); } }
  // ---------- main pipe rack: second tier, more pipes, road bridges ----------
  { for (let x = -320; x <= 250; x += 18) { box(0.7, 6, 0.7, C.str, x, 12, 6); box(0.7, 6, 0.7, C.str, x, 12, 14); box(0.7, 0.7, 9, C.str, x, 15, 10); }
    [3, 0, 5, 6, 1, 4].forEach((pi, i) => cylX(0.55, 572, C.pipes[pi], -35, 15.8, 6.6 + i * 1.5, 12));
    cylX(1.2, 572, C.pipes[1], -35, 10.6, 13.2, 14);
    coolers(-112, -22, 10, 17.5, 11); coolers(80, 150, 10, 17.5, 11);
    for (const bx of [-140, 60, 170]) { for (const dz of [-16, -4]) { box(0.8, 12, 0.8, C.str, bx - 4, 6, dz); box(0.8, 12, 0.8, C.str, bx + 4, 6, dz); } box(9, 0.6, 14, C.str, bx, 12, -10); for (let i = 0; i < 4; i++) cylZ(0.5, 14, C.pipes[i], bx - 3 + i * 2, 12.8, -10, 10); } }
  // ---------- foreground: jetty, warehouse, laydown yard, pipe run to the berth ----------
  { const band = M(0x2f5f8a, { roughness: 0.5 }), clad = M(0xc8c2b6, { roughness: 0.8 }), roofM = M(0x6d757c, { roughness: 0.6, metalness: 0.3 }), orange = M(0xd9622b, { roughness: 0.6 });
    // jetty platform + marine loading arms
    box(70, 1.2, 14, C.concD, -250, 1.2, 192); for (let i = 0; i < 4; i++) { const ax = -274 + i * 16; box(1.6, 14, 1.6, C.yel, ax, 8, 194); seg([ax, 15, 194], [ax + 5, 21, 199], 0.55, C.yel); seg([ax + 5, 21, 199], [ax + 8, 17, 212], 0.45, C.yel); cyl(0.5, 3, C.dark, ax + 8, 15.5, 212, 8); cyl(0.9, 1.4, C.red, ax, 15, 194, 10); box(3, 2.2, 3, C.steel, ax, 2.9, 190); }
    for (let k = 0; k < 5; k++) { cylX(0.7, 70, C.pipes[k % C.pipes.length], -250, 2.6 + k * 0.05, 186 - k * 1.6); }
    box(8, 5, 6, C.white, -212, 3.7, 189); box(8.6, 0.5, 6.6, band, -212, 6.4, 189);   // jetty control hut
    // pipe run from the tank terminal and the CDU to the berth (on sleepers)
    for (let z = 168; z <= 186; z += 6) box(1, 1, 14, C.concD, -250, 1, z);
    for (let x = -190; x <= -120; x += 8) box(1, 1, 10, C.concD, x, 1, 176);
    for (let k = 0; k < 4; k++) { const m = C.pipes[(k + 2) % C.pipes.length], zz = 172 + k * 2; cylX(0.6, 140, m, -190, 1.9, zz); }
    for (let z = 84; z <= 170; z += 10) { box(0.8, 9, 0.8, C.str, -126, 4.5, z); box(0.8, 9, 0.8, C.str, -116, 4.5, z); box(11, 0.6, 1, C.str, -121, 9, z); }
    for (let k = 0; k < 4; k++) cylZ(0.55, 90, C.pipes[k], -125 + k * 2.6, 9.8, 128);
    // maintenance warehouse with blue cladding band and roller doors
    box(46, 14, 26, clad, -160, 7, 128); box(47, 2.2, 27, band, -160, 12.6, 128); box(47.5, 1, 27.5, roofM, -160, 14.5, 128);
    for (let i = 0; i < 3; i++) box(8, 9, 0.3, C.steel, -175 + i * 15, 4.5, 141.2); for (let i = 0; i < 4; i++) box(2, 1.5, 0.3, winM, -179 + i * 12, 11, 114.8);
    box(18, 6, 10, C.white, -150, 3, 100); box(18.6, 0.6, 10.6, C.dark, -150, 6.3, 100);
    // parked trucks and tankers at the loading bay
    for (let i = 0; i < 3; i++) { const x = -182 + i * 15, z = 152; box(3, 3.4, 2.6, [C.red, C.blue, C.white][i], x, 2.3, z, PI / 2); cylX(1.6, 9, C.alu, x, 3.1, z + 6.6, 14); box(2.4, 0.5, 10, C.dark, x, 1, z + 6.2); }
    car(-134, 152, 0.1, 'blue'); car(-134, 158, 0.05, 'white'); car(-134, 164, -0.1, 'red');
    // laydown yard: pipe spools, pallets, a mobile crane
    box(60, 0.2, 36, C.gravel, -15, 0.15, 122);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) cylX(0.7, 14, C.pipes[(i + r) % 3], -36 + r * 18, 0.9 + (i % 3) * 1.3, 110 + Math.floor(i / 3) * 1.6 + (i % 3) * 0.2);
    for (let i = 0; i < 8; i++) box(3, 1.2 + (i % 3) * 0.8, 3, i % 2 ? C.rust : C.green, -38 + i * 6.5, 1 + (i % 3) * 0.4, 132);
    box(6, 3, 12, orange, 10, 2.4, 126); box(3.6, 3, 3.6, C.glass, 8, 5, 121); seg([10, 4, 130], [16, 30, 112], 0.7, orange); seg([16, 30, 112], [16, 12, 112], 0.08, C.black);
    // small fire station by the gate
    box(16, 7, 12, C.red, 30, 3.5, 100); box(16.6, 0.6, 12.6, C.white, 30, 7.3, 100); for (let i = 0; i < 2; i++) box(5, 5, 0.3, C.white, 26 + i * 8, 2.5, 106.2);
    AO.push([-160, 128, 18], [-150, 100, 7]);
  }
  // ---------- countryside: villages and a winding road into the hills ----------
  { const wall = M(0xe6e0d2, { roughness: 0.9 }), roofR = M(0xa04a32, { roughness: 0.8 }), roofG = M(0x5c5f63, { roughness: 0.8 }), rd = M(0x5f5d58, { roughness: 1 });
    for (const [vx, vz, n] of [[-760, -820, 26], [520, -1050, 34], [1150, -640, 18], [-1300, -1250, 22]]) for (let i = 0; i < n; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 90, x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d * 0.7, w = 8 + rnd() * 6, dd = 6 + rnd() * 4, ry = (rnd() < 0.5 ? 0 : PI / 2) + rnd() * 0.2; box(w, 5, dd, wall, x, 0.8, z, ry); put(G.prism || (G.prism = (() => { const g = new T.CylinderGeometry(0, 0.75, 1, 4, 1); g.rotateY(PI / 4); return g; })()), rnd() < 0.7 ? roofR : roofG, x, 4.9, z, w * 0.95, 3.4, dd * 0.95, 0, ry, 0); }
    cyl(2.5, 26, wall, 520, 11.3, -1050, 8); cone(3, 9, roofG, 520, 28.8, -1050, 8);
    let px = 60, pz = -330; for (let i = 0; i < 46; i++) { const nx = 60 + Math.sin(i * 0.22) * 160 + i * 9, nz = -330 - i * 30; box(10, 0.3, Math.hypot(nx - px, nz - pz) + 2, rd, (px + nx) / 2, -1.45, (pz + nz) / 2, Math.atan2(nx - px, nz - pz)); px = nx; pz = nz; } }
  // ---------- tanker dressing: mooring lines, catwalk, bridge wings, masts ----------
  { const rope = M(0x2b2b2b, { roughness: 1 }), sx = -250, sz = 228; for (const [a, b] of [[[sx + 88, 15, sz - 10], [sx + 120, 3, 204]], [[sx + 80, 15, sz - 13], [sx + 104, 3, 204]], [[sx + 30, 15, sz - 14], [sx + 8, 3, 204]], [[sx - 40, 15, sz - 14], [sx - 18, 3, 204]], [[sx - 86, 15, sz - 11], [sx - 116, 3, 204]], [[sx - 80, 15, sz - 13], [sx - 104, 3, 204]]]) seg(a, b, 0.18, rope);
    box(140, 0.4, 1.6, C.str, sx + 4, 18.5, sz); for (let x = -64; x <= 72; x += 8) box(0.3, 4, 0.3, C.str, sx + x, 16.5, sz);
    box(3, 1.2, 34, C.white, sx - 66, 31.6, sz); box(3.1, 0.6, 34.2, C.glass, sx - 66, 31.2, sz);
    for (const x of [-20, 40]) { cyl(0.35, 12, C.white, sx + x, 20, sz, 8); box(4, 0.3, 0.3, C.white, sx + x, 24, sz); }
    box(6, 2.4, 8, C.steel, sx + 2, 15.6, sz - 6); for (let k = 0; k < 4; k++) cylZ(0.45, 8, C.red, sx - 3 + k * 3, 17.2, sz - 6); }
  // ---------- grass verges between plots, oil stains on the slab ----------
  { const gv = M(0x77765e, { roughness: 1 }); for (const [x, z, w, d] of [[-178, 60, 8, 110], [30, 30, 8, 100], [-50, 95, 130, 6], [-270, 8, 160, 6], [80, 95, 8, 50], [175, 110, 8, 110], [-160, -55, 100, 6], [190, -55, 8, 70]]) box(w, 0.25, d, gv, x, 0.55, z);
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 6; i++) { const px = 30 + Math.random() * 68, py = 30 + Math.random() * 68, r = 10 + Math.random() * 30, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(30,26,20,.35)'); g.addColorStop(1, 'rgba(30,26,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    const sm = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); const pg = new T.PlaneGeometry(1, 1).rotateX(-PI / 2); const pts = []; for (let i = 0; i < 70; i++) pts.push([-420 + rnd() * 800, -300 + rnd() * 480, 8 + rnd() * 22]);
    const im = new T.InstancedMesh(pg, sm, pts.length), e = new T.Object3D(); pts.forEach(([px, pz, r], i) => { e.position.set(px, 0.5, pz); e.rotation.y = rnd() * 6; e.scale.set(r, 1, r * (0.6 + rnd() * 0.8)); e.updateMatrix(); im.setMatrixAt(i, e.matrix); }); im.renderOrder = 1; scene.add(im); }
  // ---------- quay: gantry crane, bollards, tug ----------
  { const yel = C.yel; for (const [gx, gz] of [[30, 188], [-40, 188]]) { for (const dx of [-7, 7]) for (const dz of [-6, 6]) box(1.6, 40, 1.6, yel, gx + dx, 20, gz + dz); box(16, 2, 2, yel, gx, 40, gz - 6); box(16, 2, 2, yel, gx, 40, gz + 6); box(3, 3, 70, yel, gx, 42, gz + 12); box(5, 4, 5, C.blue, gx, 38, gz + 14); for (const dz of [-6, 6]) seg([gx, 42, gz + 44], [gx, 52, gz + dz], 0.3, C.steel); } }
  try { for (const u of PL.UNITS) for (const m of u.m || []) { if (m.x == null || m.t === 'ship' || m.t === 'pipe') continue; const r = m.r ? m.r * 1.05 : (m.w ? Math.max(m.w, m.d || m.w) * 0.55 : 3.5); if (r > 0.8 && r < 40) AO.push([m.x, m.z, r]); } } catch (e) { }
  // contact shadows (fake AO) under big round things
  { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 8, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const m = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); const pl = new T.PlaneGeometry(1, 1).rotateX(-PI / 2);
    const im = new T.InstancedMesh(pl, m, AO.length); const e = new T.Object3D(); AO.forEach(([x, z, r], i) => { e.position.set(x, 0.45, z); e.scale.set(r * 2.6, 1, r * 2.6); e.updateMatrix(); im.setMatrixAt(i, e.matrix); }); im.renderOrder = 1; scene.add(im); }
  // clouds
  { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 40; i++) { const px = 40 + Math.random() * 176, py = 50 + Math.random() * 40 - Math.abs(px - 128) * 0.15, r = 14 + Math.random() * 28, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 128); } const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    NT.clouds = []; for (let i = 0; i < 22; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.75 })); const a = -2.9 + i / 22 * 3.6; s.position.set(Math.cos(a) * 2300, 170 + rnd() * 150, Math.sin(a) * 2300 - 200); const w = 500 + rnd() * 500; s.scale.set(w, w * 0.32, 1); s.renderOrder = -0.5; scene.add(s); NT.clouds.push(s); }
    anim.push(t => { NT.clouds.forEach((s, i) => { s.material.opacity = NT.on ? 0.06 : 0.7; }); }); }
  flush();

  // ---------- animated: air-cooler fans ----------
  { const bl = new T.BoxGeometry(4.4, 0.12, 0.6); const g = new T.BufferGeometry(); const b2 = bl.clone().rotateY(PI / 2); const parts = [bl.toNonIndexed(), b2.toNonIndexed()]; let n = 0; parts.forEach(p => n += p.attributes.position.count); const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0; parts.forEach(p => { P.set(p.attributes.position.array, o * 3); N.set(p.attributes.normal.array, o * 3); o += p.attributes.position.count; }); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3));
    const im = new T.InstancedMesh(g, M(0x8d969e, { roughness: 0.5, metalness: 0.4 }), fans.length); im.castShadow = false; scene.add(im); const e = new T.Object3D();
    anim.push(t => { fans.forEach(([x, y, z], i) => { e.position.set(x, y, z); e.rotation.set(0, t * 3 + i, 0); e.updateMatrix(); im.setMatrixAt(i, e.matrix); }); im.instanceMatrix.needsUpdate = true; }); }

  // ---------- traffic ----------
  { const trucks = []; const mk = (col, tanker) => { const g = new T.Group(); const cab = new T.Mesh(new T.BoxGeometry(3.4, 3.4, 2.6), M(col)); cab.position.set(4.6, 2.3, 0); g.add(cab); const ws = new T.Mesh(new T.BoxGeometry(0.2, 1.3, 2.2), C.glass); ws.position.set(6.35, 3, 0); g.add(ws); const ch = new T.Mesh(new T.BoxGeometry(12, 0.6, 2.4), C.black); ch.position.set(0, 1, 0); g.add(ch); const body = tanker ? new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 8.4, 16), C.alu) : new T.Mesh(new T.BoxGeometry(8.4, 3, 2.5), M(0xe9e7e0)); if (tanker) body.rotation.z = PI / 2; body.position.set(-1.4, tanker ? 2.7 : 2.9, 0); g.add(body); g.traverse(o => { o.castShadow = true; }); scene.add(g); return g; };
    const lanes = [[-127, 1, -460, 420], [-133, -1, -460, 420], [-7, 1, -460, 420], [-13, -1, -460, 420]];
    for (let i = 0; i < 9; i++) { const ln = lanes[i % 4]; trucks.push({ g: mk([0xd9622b, 0x2a64a8, 0xf2f2f2, 0x41715a, 0xb8392b][i % 5], i % 3 !== 1), ln, s: rnd(), v: 0.012 + rnd() * 0.01 }); }
    anim.push((t) => { for (const k of trucks) { const [z, dir, x0, x1] = k.ln, f = ((k.s + t * k.v * (PL.S?.paused ? 0 : 1)) % 1 + 1) % 1, x = dir > 0 ? x0 + f * (x1 - x0) : x1 - f * (x1 - x0); k.g.position.set(x, 0.4, z); k.g.rotation.y = dir > 0 ? 0 : PI; } });
    // tug in the harbour
    const tug = new T.Group(); const h = new T.Mesh(new T.BoxGeometry(16, 3, 6), M(0x1f2a3a)); h.position.y = 0.5; tug.add(h); const hb = new T.Mesh(new T.BoxGeometry(16.2, 1, 6.2), C.red); hb.position.y = -0.6; tug.add(hb); const wh = new T.Mesh(new T.BoxGeometry(5, 4, 4.4), C.white); wh.position.set(-1, 4, 0); tug.add(wh); const fn = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 3, 10), M(0xd9622b)); fn.position.set(-4, 4.5, 0); tug.add(fn); scene.add(tug);
    { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.filter = 'blur(2px)'; const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.75)'); x.strokeStyle = g; x.lineWidth = 4; x.beginPath(); x.moveTo(250, 32); x.lineTo(0, 4); x.moveTo(250, 32); x.lineTo(0, 60); x.stroke(); x.fillStyle = g; x.globalAlpha = 0.5; x.fillRect(0, 26, 250, 12);
      const wt = new T.CanvasTexture(c), wk = () => { const m = new T.Mesh(new T.PlaneGeometry(70, 18), new T.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false, opacity: 0.35, color: 0xdde5e6 })); m.rotation.x = -PI / 2; m.position.set(-40, -0.6, 0); m.renderOrder = 2; return m; };
      tug.add(wk()); const tug2 = tug.clone(); scene.add(tug2); NT.tug2 = tug2;
      anim.push(t => { const k = t * 0.02, x = -175 + Math.sin(k) * 60, dir = Math.cos(k) >= 0 ? 0 : PI; tug2.position.set(x, -1.2, 300 + Math.sin(k * 0.7) * 8); tug2.rotation.y = dir; }); }
    anim.push(t => { const a = t * 0.05; tug.position.set(60 + Math.cos(a) * 160, -1.2, 330 + Math.sin(a) * 60); tug.rotation.y = -a - PI / 2; }); }

  // ---------- steam and smoke ----------
  { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 18; i++) { const an = Math.random() * 6.28, dd = Math.random() * 30, px = 64 + Math.cos(an) * dd, py = 64 + Math.sin(an) * dd * 0.8, r = 14 + Math.random() * 20, g = x.createRadialGradient(px - r * 0.25, py - r * 0.3, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(0.55, 'rgba(240,240,240,0.32)'); g.addColorStop(1, 'rgba(210,214,220,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    const plumes = [];
    const emit = (x, y, z, o) => { const n = o.n || 14, ps = []; for (let i = 0; i < n; i++) { const m = new T.SpriteMaterial({ map: tex, color: o.col || 0xffffff, transparent: true, depthWrite: false, opacity: 0, rotation: Math.random() * 6 }); const s = new T.Sprite(m); s.renderOrder = 2; scene.add(s); ps.push(s); } plumes.push({ x, y, z, o, ps, on: o.on || (() => true) }); };
    emit(-230, 58, -145, { n: 30, size: [18, 85], rise: 150, drift: 70, life: 0.03, op: 0.92 });                       // natural draft tower
    for (let i = 0; i < 5; i++) emit(302 + i * 14, 20, -180, { n: 12, size: [9, 36], rise: 80, drift: 40, life: 0.05, op: 0.5 });  // mechanical tower cells
    emit(-190, 56, -110, { n: 12, size: [6, 34], rise: 90, drift: 55, life: 0.045, op: 0.5, on: () => PL.S?.u?.utl?.boiler === 'run' }); // boiler stack
    emit(-92, 56, -235, { n: 9, size: [4, 22], rise: 30, drift: 30, life: 0.09, op: 0.35, col: 0xd6d6d6 }); emit(-84, 56, -235, { n: 9, size: [4, 22], rise: 30, drift: 30, life: 0.1, op: 0.35, col: 0xd6d6d6 });
    emit(-60, 57, 40, { n: 10, size: [4, 24], rise: 34, drift: 30, life: 0.09, op: 0.4, col: 0xdadada, on: () => PL.S?.u?.cdu?.bms === 'fire' });
    emit(40, 110, -110, { n: 10, size: [4, 20], rise: 36, drift: 34, life: 0.11, op: 0.28, col: 0xa8a29c });          // flare tip smoke
    anim.push(t => { for (const p of plumes) { const on = p.on(), o = p.o; p.ps.forEach((s, i) => { const k = ((t * o.life + i / p.ps.length) % 1); const w = 0.6 + 0.4 * Math.sin(i * 7.1); s.position.set(p.x + k * o.drift * w + Math.sin(t * 0.3 + i) * 2, p.y + k * o.rise, p.z - k * o.drift * 0.35); const sz = o.size[0] + (o.size[1] - o.size[0]) * Math.sqrt(k); s.scale.set(sz, sz, 1); s.material.color.setHex(NT.on ? 0x59647a : (o.col || 0xffffff)); s.material.opacity = on ? o.op * Math.min(1, k * 6) * (1 - k) * Math.min(1, Math.max(0, (s.position.distanceTo(K.cam ? K.cam.position : s.position) - 40) / 60 + (K.cam ? 0 : 1))) : Math.max(0, s.material.opacity - 0.02); }); } }); }

  // ---------- water: normal-mapped, reflective ----------
  if (NT.water) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256), hgt = new Float32Array(256 * 256);
    { const N = 256, oct = [[8, 0.55], [16, 0.28], [32, 0.13], [64, 0.06]]; for (const [f, a] of oct) { const g = []; for (let j = 0; j < f; j++) { g.push([]); for (let i = 0; i < f; i++) g[j].push(Math.random()); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N * f, v = j / N * f, i0 = u | 0, j0 = v | 0, fu = u - i0, fv = v - j0, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv), A = g[j0 % f][i0 % f], Bq = g[j0 % f][(i0 + 1) % f], Cq = g[(j0 + 1) % f][i0 % f], Dq = g[(j0 + 1) % f][(i0 + 1) % f]; hgt[j * N + i] += a * (A + (Bq - A) * su + (Cq - A) * sv + (A - Bq - Cq + Dq) * su * sv); } } }
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const hx = hgt[j * 256 + ((i + 1) & 255)] - hgt[j * 256 + ((i + 255) & 255)], hy = hgt[((j + 1) & 255) * 256 + i] - hgt[((j + 255) & 255) * 256 + i], k = (j * 256 + i) * 4; const nx = -hx * 6, ny = -hy * 6, nz = 1, l = Math.hypot(nx, ny, nz); im.data[k] = (nx / l * 0.5 + 0.5) * 255; im.data[k + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[k + 2] = (nz / l * 0.5 + 0.5) * 255; im.data[k + 3] = 255; }
    x.putImageData(im, 0, 0); const nt = new T.CanvasTexture(c); nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.repeat.set(70, 32); nt.anisotropy = 8;
    const wg = new T.PlaneGeometry(7000, 3200, 1, 48), cols = [], pa = wg.attributes.position; for (let i = 0; i < pa.count; i++) { const yy = pa.getY(i), k = T.MathUtils.clamp((1600 - yy) / 900, 0, 1); const cA = new T.Color(0x47706f), cB = new T.Color(0x263f4e); const cc = cA.lerp(cB, Math.pow(k, 0.6)).convertSRGBToLinear(); cols.push(cc.r, cc.g, cc.b); } wg.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); NT.water.geometry.dispose(); NT.water.geometry = wg;
    nt.repeat.set(1, 1); { const cl = wg.attributes.color; for (let i = 0; i < cl.count; i++) { const cc = new T.Color(cl.getX(i), cl.getY(i), cl.getZ(i)).convertLinearToSRGB(); cl.setXYZ(i, cc.r, cc.g, cc.b); } }
    const SU = NT.sky.uniforms, wu = { nMap: { value: nt }, t: { value: 0 }, hor: SU.hor, top: SU.mid, sun: { value: new T.Vector3().copy(SU.sun.value).normalize() }, sunC: { value: new T.Color(0xfff0d0) }, spk: { value: 1 }, bk: { value: 1 }, fogC: { value: scene.fog.color }, fogD: { value: 0.00034 } };
    const wm = new T.ShaderMaterial({ uniforms: wu, vertexColors: true, transparent: false,
      vertexShader: 'varying vec3 vW; varying vec3 vC; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = color; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D nMap; uniform float t; uniform vec3 hor; uniform vec3 top; uniform vec3 sun; uniform vec3 sunC; uniform float spk; uniform float bk; uniform vec3 fogC; uniform float fogD; varying vec3 vW; varying vec3 vC; varying float vD; void main(){ vec3 a = texture2D(nMap, vW.xz / 95.0 + t * vec2(0.004, 0.007)).xyz * 2.0 - 1.0; vec3 b = texture2D(nMap, vW.xz / 41.0 + t * vec2(-0.006, 0.003)).xyz * 2.0 - 1.0; float fade = clamp(1.0 - vD / 2600.0, 0.15, 1.0); vec3 n = normalize(vec3((a.x + b.x) * 0.32 * fade, 1.0, (a.y + b.y) * 0.32 * fade)); vec3 V = normalize(cameraPosition - vW); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0); vec3 R = reflect(-V, n); vec3 sky = mix(hor, top, smoothstep(0.0, 0.35, R.y)); vec3 c = mix(vC * bk, sky, clamp(fr * 1.15, 0.0, 0.85)); float sp = pow(max(dot(R, sun), 0.0), 260.0) * 3.0 + pow(max(dot(R, sun), 0.0), 24.0) * 0.18; c += sunC * sp * spk; float f = 1.0 - exp(-fogD * fogD * vD * vD); c = mix(c, fogC, f); gl_FragColor = vec4(c, 1.0); }' });
    NT.water.material = wm; NT.wu = wu; anim.push(t => { wu.t.value = t; wu.spk.value = NT.on ? 0.5 : 1; wu.bk.value = NT.on ? 0.22 : 1; wu.fogD.value = scene.fog.density; if (NT.on && SU.moon) wu.sun.value.copy(SU.moon.value).normalize(); else wu.sun.value.copy(SU.sun.value).normalize(); wu.sunC.value.setHex(NT.on ? 0xc8d4ff : 0xfff0d0); });
    // foam line along the quay
    const fm = new T.Mesh(new T.PlaneGeometry(900, 3), new T.MeshBasicMaterial({ color: 0xdfeef5, transparent: true, opacity: 0.35, depthWrite: false })); fm.rotation.x = -PI / 2; fm.position.set(-20, -1.9, 207.5); scene.add(fm); anim.push(t => fm.material.opacity = 0.25 + 0.12 * Math.sin(t * 1.3));
    // wet dark band on the quay face
    box(900, 2.6, 0.4, M(0x34424c, { roughness: 0.6 }), -20, -1.2, 206.3);
    // tanker: contact shadow, waterline foam, bow wave
    { const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); return t; };
      const sh = mk(256, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,10,20,.7)'); g.addColorStop(0.7, 'rgba(0,10,20,.4)'); g.addColorStop(1, 'rgba(0,10,20,0)'); x.setTransform(1, 0, 0, 0.25, 0, h * 0.375); x.fillStyle = g; x.fillRect(0, 0, w, w); });
      const sm = new T.Mesh(new T.PlaneGeometry(225, 52), new T.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false })); sm.rotation.x = -PI / 2; sm.position.set(-246, -2.0, 232); sm.renderOrder = 1; scene.add(sm);
      const fo = mk(512, 96, (x, w, h) => { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 7; x.filter = 'blur(3px)'; x.beginPath(); x.moveTo(30, 18); x.lineTo(380, 18); x.quadraticCurveTo(470, 20, 500, 48); x.quadraticCurveTo(470, 76, 380, 78); x.lineTo(30, 78); x.quadraticCurveTo(10, 78, 10, 48); x.quadraticCurveTo(10, 18, 30, 18); x.stroke(); x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.moveTo(500, 48); x.lineTo(380, 6); x.moveTo(500, 48); x.lineTo(380, 90); x.stroke(); });
      const rf = mk(256, 64, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(10,16,24,.55)'); g.addColorStop(1, 'rgba(10,16,24,0)'); x.fillStyle = g; x.fillRect(8, 0, w - 16, h); }); const rfm = new T.Mesh(new T.PlaneGeometry(180, 16), new T.MeshBasicMaterial({ map: rf, transparent: true, depthWrite: false })); rfm.rotation.x = -PI / 2; rfm.position.set(-252, -1.95, 250); rfm.renderOrder = 1; scene.add(rfm);
      const fmm = new T.Mesh(new T.PlaneGeometry(202, 48), new T.MeshBasicMaterial({ map: fo, transparent: true, depthWrite: false, opacity: 0.8 })); fmm.rotation.x = -PI / 2; fmm.position.set(-248.5, -1.85, 228); fmm.renderOrder = 2; scene.add(fmm); anim.push(t => { fmm.material.opacity = 0.65 + 0.15 * Math.sin(t * 1.7); }); }
  }
};
