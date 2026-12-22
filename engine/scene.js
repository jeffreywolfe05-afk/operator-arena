/* Operator Arena 3D (LNG map): Three.js r128 scene built from each unit's 3D layout, animated from live tags */
window.Scene3D = (() => {
  let R, scene, cam, host, ray, mouse, clickables = [], anim = [], beacons = [], opsMesh = {}, tip, onPick, autoSpin = false;
  const view = Object.assign({ tx: -175, ty: 0, tz: 135, dist: 470, yaw: -0.5, pitch: 0.31, lift: 0.06 }, (window.PL && PL.MAP && PL.MAP.cam) || {});
  let goal = null, tour = null; const ULAB = []; const NT = { win: [], on: false };
  const lin = c => (c && c.isColor ? c.clone() : new THREE.Color(c)).convertSRGBToLinear();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.78, metalness: 0.05 }, o, { color: lin(c) }));
  const MET = (c, o = {}) => M(c, Object.assign({ roughness: 0.38, metalness: 0.55 }, o));
  const g = id => PL.get(id);

  function label(text, opts = {}) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const fs = opts.fs || 44; x.font = `700 ${fs}px Archivo, sans-serif`;
    const w = Math.ceil(x.measureText(text).width) + (opts.dot ? 36 + fs * 0.75 : 36); c.width = w; c.height = fs + 26;
    x.font = `700 ${fs}px Archivo, sans-serif`;
    x.fillStyle = opts.bg || 'rgba(12,20,40,.82)'; const r = c.height / 2;
    x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, c.height, r); x.arcTo(w, c.height, 0, c.height, r); x.arcTo(0, c.height, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.fill();
    if (opts.dot) { x.fillStyle = opts.dot; x.beginPath(); x.arc(r, c.height / 2, fs * 0.22, 0, 7); x.fill(); }
    x.fillStyle = opts.fg || '#fff'; x.textBaseline = 'middle'; x.fillText(text, opts.dot ? r + fs * 0.45 : 18, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.encoding = THREE.sRGBEncoding;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: !opts.px }));
    const k = opts.px ? opts.px / 1000 : opts.scale || 0.22; s.scale.set(w * k, c.height * k, 1); s.renderOrder = 10;
    return s;
  }
  const add = (o, eqid) => { if (eqid) { o.userData.eq = eqid; clickables.push(o); } scene.add(o); return o; };
  const cyl = (r1, r2, h, mat, seg = 28) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

  let glowTex = null; const mkGlowTex = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
    const glow = (x, y, z, size, col, op = 0.8) => { glowTex = glowTex || mkGlowTex(); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.position.set(x, y, z); sp.scale.set(size, size, 1); sp.visible = false; scene.add(sp); NT.glows.push(sp); return sp; };
  function build() {
    scene = new THREE.Scene(); NT.glows = []; NT.chips = [];
    { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#3d6ea8'); gr.addColorStop(0.55, '#9cc0e0'); gr.addColorStop(1, '#e8eef2'); x.fillStyle = gr; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; scene.background = null; NT.day = null; const c2 = document.createElement('canvas'); c2.width = 4; c2.height = 256; const x2 = c2.getContext('2d'), g2 = x2.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, '#0a1230'); g2.addColorStop(0.55, '#16264c'); g2.addColorStop(1, '#2b3c60'); x2.fillStyle = g2; x2.fillRect(0, 0, 4, 256); NT.night = new THREE.CanvasTexture(c2); NT.night.encoding = THREE.sRGBEncoding; }
    scene.fog = new THREE.FogExp2(0xd6d4cc, 0.00042);
    { const sm = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color(0x4d7fb8) }, mid: { value: new THREE.Color(0x9cbcd8) }, hor: { value: new THREE.Color(0xe3dccf) }, sun: { value: new THREE.Vector3(-0.74, 0.3, -0.5).normalize() }, sunC: { value: new THREE.Color(0xfff1d6) }, stars: { value: 0 }, moon: { value: new THREE.Vector3(0.6, 0.1, -0.8) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sun; uniform vec3 sunC; uniform float stars; uniform vec3 moon; varying vec3 vP; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); } void main(){ float y = max(vP.y, 0.0); vec3 c = mix(hor, mid, smoothstep(0.0, 0.12, y)); c = mix(c, top, smoothstep(0.12, 0.6, y)); float sd = max(dot(normalize(vP), sun), 0.0); c += sunC * (pow(sd, 400.0) * 1.2 + pow(sd, 8.0) * 0.25) * (1.0 - stars); if (stars > 0.5) { vec3 q = floor(vP * 140.0); vec3 f = fract(vP * 140.0) - 0.5; float r = h(q); float big = step(0.996, r); float st = step(0.955, r) * smoothstep(0.005, 0.05, y) * (1.0 - smoothstep(0.05 + big * 0.12, 0.22 + big * 0.2, length(f))); c += vec3(0.85, 0.9, 1.0) * st * (0.7 + 0.6 * fract(r * 97.0)); } vec3 md = normalize(moon); float mo = max(dot(normalize(vP), md), 0.0); c += stars * (vec3(0.95, 0.93, 0.85) * smoothstep(0.99994, 0.99997, mo) + vec3(0.35, 0.42, 0.6) * (pow(mo, 900.0) * 0.4 + pow(mo, 2000.0) * 0.8)); gl_FragColor = vec4(c, 1.0); }' });
      const sky = new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16), sm); sky.renderOrder = -1; scene.add(sky); NT.sky = sm; anim.push(() => { sky.position.copy(cam.position); if (NT.on) { const f = new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize(); const a = 0.2, c = Math.cos(a), s2 = Math.sin(a); sm.uniforms.moon.value.set(f.x * c - f.z * s2, 0.036, f.x * s2 + f.z * c); } }); }
    { NT.mtn = []; [[3200, 0xa3b1bf, 0.55, 190, 11], [3000, 0x7d8b80, 0.35, 120, 23]].forEach(([rad, col, amp, hh, seed], li) => {
        const g = new THREE.CylinderGeometry(rad, rad, 1, 180, 1, true), pa = g.attributes.position;
        for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), a = Math.atan2(z, x), top = pa.getY(i) > 0; const n = Math.sin(a * 3 + seed) * 0.5 + Math.sin(a * 7.3 + seed * 2) * 0.3 + Math.sin(a * 17 + seed) * 0.15 + Math.sin(a * 41) * 0.05; pa.setY(i, top ? hh * (0.45 + amp * n) : -900); }
        const mm = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { c: { value: new THREE.Color(col) }, h: { value: new THREE.Color(0xd6d4cc) } }, vertexShader: 'varying float vy; void main(){ vy = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform vec3 c; uniform vec3 h; varying float vy; void main(){ gl_FragColor = vec4(mix(h, c, smoothstep(-120.0, 160.0, vy)), 1.0); }' });
        const m = new THREE.Mesh(g, mm); m.renderOrder = -1 + li * 0.01; m.frustumCulled = false; scene.add(m); NT.mtn.push(mm); anim.push(() => { m.position.set(cam.position.x, cam.position.y - 120, cam.position.z); });
      }); }
    const noise = (rep, a = 22) => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256); for (let i = 0; i < im.data.length; i += 4) { const v = 255 - Math.random() * a - (Math.random() < 0.02 ? 30 : 0); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); for (let k = 0; k < 0; k++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 30, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
    const slabs = (rx, rz, n, a) => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), im = x.createImageData(512, 512); for (let i = 0; i < im.data.length; i += 4) { const v = 255 - Math.random() * a * 0.6; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); const s = 512 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = Math.random(); x.fillStyle = k < 0.5 ? `rgba(0,0,0,${k * 0.09})` : `rgba(255,255,255,${(k - 0.5) * 0.08})`; x.fillRect(i * s, j * s, s, s); if (Math.random() < 0.12) { const g = x.createRadialGradient(i * s + s / 2, j * s + s / 2, 2, i * s + s / 2, j * s + s / 2, s * 0.6); g.addColorStop(0, 'rgba(40,34,26,.16)'); g.addColorStop(1, 'rgba(40,34,26,0)'); x.fillStyle = g; x.fillRect(i * s, j * s, s, s); } } x.strokeStyle = 'rgba(40,40,40,.32)'; x.lineWidth = 2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, rz); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
    { const es = new THREE.Scene(), ec = document.createElement('canvas'); ec.width = 8; ec.height = 256; const ex = ec.getContext('2d'), g2 = ex.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, '#6f9fd6'); g2.addColorStop(0.48, '#e9f1f8'); g2.addColorStop(0.52, '#8a8678'); g2.addColorStop(1, '#3d3a34'); ex.fillStyle = g2; ex.fillRect(0, 0, 8, 256);
      es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ec), side: THREE.BackSide })));
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.7, 2.2), side: THREE.DoubleSide })); sp.position.set(-30, 24, 24); sp.lookAt(0, 0, 0); es.add(sp);
      NT.envBuild = () => { const pm = new THREE.PMREMGenerator(R); const tx = pm.fromScene(es, 0.02).texture; pm.dispose(); return tx; }; }
    const hemi = new THREE.HemisphereLight(0xa8c4e6, 0x4a4238, 0.3); scene.add(hemi); NT.hemi = hemi;
    const sun = new THREE.DirectionalLight(0xffe2b8, 2.6); sun.position.set(-480, 230, -300); sun.target.position.set(-20, 0, -20); scene.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -470, right: 470, top: 380, bottom: -380, near: 50, far: 1200 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6; scene.add(sun); NT.sun = sun;
    // land, water, roads
    const SEA = !!(PL.MAP && PL.MAP.site === 'sea'), WY = SEA ? -26 : -2.5; NT.WY = WY; NT.cont = [];
    if (!SEA) { const grass = box(6000, 1, 2600, M(0x5c7d45, { roughness: 1, map: noise(60, 50) })); grass.position.set(-20, -2.2, -1100); const g2 = box(6000, 1, 420, grass.material); g2.position.set(-20, -2.2, -10); scene.add(g2); g2.userData.rs = 1;
    [[-900, -2000, 520, 60], [-150, -2200, 700, 85], [750, -2050, 560, 70], [1500, -1800, 450, 50], [-1650, -1800, 520, 55]].forEach(([x, z, r, h]) => { const hg = new THREE.IcosahedronGeometry(1, 2), pa = hg.attributes.position; for (let i = 0; i < pa.count; i++) { const yy = pa.getY(i); pa.setY(i, yy + (Math.sin(pa.getX(i) * 7 + pa.getZ(i) * 5) * 0.08)); } hg.computeVertexNormals(); const hl = new THREE.Mesh(hg, M(0x6a7560, { roughness: 1 })); hl.scale.set(r, h * 1.6, r * 0.6); hl.position.set(x, -h * 0.6, z); scene.add(hl); }); scene.add(grass); grass.userData.rs = 1; NT.grass = [grass, g2];
    const land = box(900, 2, 520, M(0x7f7c75, { roughness: 0.95, map: slabs(18, 11, 6, 34) })); land.position.set(-20, -1, -60); scene.add(land); land.userData.rs = 1; NT.land = land; }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(SEA ? 14000 : 7000, SEA ? 14000 : 3200), M(0x1d5a80, { roughness: 0.18, metalness: 0.45, bumpMap: (NT.wb = noise(260, 90)), bumpScale: 0.35 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, WY, SEA ? 0 : 1800); scene.add(water); NT.water = water; water.userData.rs = 1; anim.push(t => { water.position.y = WY + Math.sin(t * 0.6) * 0.15; NT.wb.offset.set(t * 0.004, t * 0.006); });
    if (!SEA) { const quay = box(900, 4, 8, M(0x8f8c84)); quay.position.set(-20, 0, 202); scene.add(quay);
    for (let x = -460; x <= 420; x += 24) { const b = cyl(0.9, 1.1, 2, M(0x2a2f36), 10); b.position.set(x, 2.6, 204); scene.add(b); }
    const roadMat = M(0x3a3e44, { roughness: 0.9 }), lineMat = M(0xf1f1ea);
    [[-20, -10, 900, 9], [-20, -130, 900, 9], [-140, -60, 9, 260], [60, -60, 9, 260], [170, -60, 9, 260]].forEach(([x, z, w, d]) => {
      const r = box(w, 0.4, d, roadMat); r.position.set(x, 0.2, z); scene.add(r); r.userData.rs = 1;
      const horiz = w > d, len = Math.max(w, d);
      for (let k = -len / 2 + 6; k < len / 2 - 6; k += 14) { const ln = box(horiz ? 6 : 0.5, 0.1, horiz ? 0.5 : 6, lineMat); ln.position.set(horiz ? x + k : x, 0.45, horiz ? z : z + k); scene.add(ln); }
    });
    // street lights
    const poleMat = MET(0x7d8790), lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    for (let x = -440; x <= 400; x += 60) for (const z of [-4, -124]) { const p = cyl(0.3, 0.4, 14, poleMat, 8); p.position.set(x, 7, z); scene.add(p); const a = box(4, 0.4, 0.5, poleMat); a.position.set(x + 1.8, 14, z); scene.add(a); const l = box(1.6, 0.5, 1, lampMat); l.position.set(x + 3.4, 13.7, z); scene.add(l); glow(x + 3.4, 13.4, z, 16, 0xffc982, 0.85); const pool = new THREE.Mesh(new THREE.CircleGeometry(24, 24), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb35c, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(x + 3.4, 0.55, z); pool.visible = false; scene.add(pool); NT.glows.push(pool); }
    // trees on the perimeter
    const leaf = [M(0x34482c, { roughness: 1 }), M(0x3d5030, { roughness: 1 }), M(0x2c3e2a, { roughness: 1 })], trunk = M(0x6b4f3a);
    const tree = (x, z, s) => { s *= 0.72; const kind = Math.abs(Math.round(x * 3 + z)) % 3, lm = leaf[Math.abs(Math.round(x * 7 + z * 3)) % 3]; const t = cyl(0.45 * s, 0.7 * s, 4 * s, trunk, 6); t.position.set(x, 2 * s, z); scene.add(t); if (kind === 0) { for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry((4.2 - i * 1.1) * s, 5 * s, 9), lm); c.position.set(x, (5 + i * 3) * s, z); c.rotation.y = x + i; scene.add(c); } } else { const g = new THREE.IcosahedronGeometry(3.6 * s, 1); const c = new THREE.Mesh(g, lm); c.scale.set(1, 1.15, 1); c.position.set(x, 7.2 * s, z); c.rotation.y = x; scene.add(c); const c2 = new THREE.Mesh(g, lm); c2.scale.setScalar(0.7); c2.position.set(x + 2 * s, 6 * s, z + 1.2 * s); scene.add(c2); } };
    for (let x = -520; x <= 480; x += 26) { tree(x + Math.sin(x) * 6, -392 + Math.cos(x) * 7, 1 + (Math.abs(Math.sin(x * 3)) * 0.5)); }
    for (let z = -380; z <= 170; z += 28) { tree(-548 + Math.sin(z) * 6, z, 1.1); tree(508 + Math.cos(z) * 6, z, 1.0 + Math.abs(Math.sin(z)) * 0.4); }
    { const rnd = (() => { let q = 7; return () => (q = (q * 16807) % 2147483647) / 2147483647; })(); const pts = [];
      for (let c = 0; c < 44; c++) { const cx = -1600 + rnd() * 3200, cz = -400 - rnd() * 1500, n = 24 + (rnd() * 40 | 0), rr = 50 + rnd() * 120; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * rr; pts.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.7, 0.9 + rnd() * 0.9, rnd()]); } }
      const cone = new THREE.ConeGeometry(4.2, 13, 12); cone.translate(0, 8, 0); const ball = new THREE.IcosahedronGeometry(5, 2); ball.translate(0, 8, 0);
      const ic = new THREE.InstancedMesh(cone, M(0x30442f, { roughness: 1 }), pts.length), ib = new THREE.InstancedMesh(ball, M(0x45573a, { roughness: 1 }), pts.length); const mx = new THREE.Matrix4(), e = new THREE.Object3D(); let nc = 0, nb = 0;
      for (const [x, z, sc, k] of pts) { e.position.set(x, -1.6, z); e.scale.setScalar(sc * (Math.abs(z) < 700 ? 0.85 : 1.15)); e.rotation.y = k * 6; e.updateMatrix(); if (k < 0.55) ic.setMatrixAt(nc++, e.matrix); else ib.setMatrixAt(nb++, e.matrix); }
      ic.count = nc; ib.count = nb; scene.add(ic, ib); } }
    // unit pads + labels
    const pads = Object.fromEntries(PL.UNITS.filter(u => u.pad).map(u => [u.id, u.pad]));
    const padMats = [0x9d9a92, 0xa6a298, 0x93948f].map(c => M(c, { roughness: 0.85, map: slabs(2, 2, 8, 22) })); let padI = 0; NT.padMats = padMats;
    for (const [id, [x, z, w, d]] of Object.entries(pads)) {
      const u = PL.U[id]; const p = box(w, 0.8, d, padMats[padI++ % 3]); p.position.set(x, 0.4, z); scene.add(p); p.userData.rs = 1;
      const km = M(new THREE.Color(0x8e8b84).lerp(new THREE.Color(u.hue), 0.18), { roughness: 0.8 });
      [[w, 1.6, 0, -d / 2], [w, 1.6, 0, d / 2], [1.6, d, -w / 2, 0], [1.6, d, w / 2, 0]].forEach(([kw, kd, ox, oz]) => { const k = box(kw, 1.0, kd, km); k.position.set(x + ox, 0.5, z + oz); scene.add(k); });
      const l = label(u.name, { fs: 46, bg: 'rgba(14,20,30,.62)', dot: u.hue, px: 0.32 }); l.position.set(x, 34, z); scene.add(l); ULAB.push({ s: l, id }); { const hm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe8edf2).lerp(new THREE.Color(u.hue), 0.35), transparent: true, opacity: 0.55, depthWrite: false }); const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 30, 6), hm); stem.position.set(x, 17, z); scene.add(stem); const rg = new THREE.Mesh(new THREE.RingGeometry(3, 4.4, 28), hm); rg.rotation.x = -Math.PI / 2; rg.position.set(x, 1.1, z); scene.add(rg); ULAB[ULAB.length - 1].stem = [stem, rg]; }
      PL.U[id].pad = { x, z, w, d };
    }
    // container stacks and sheds along the quay
    if (!SEA) { NT.cont = []; { const cc = [0x7a4034, 0x44617a, 0x4f6150, 0x74787c, 0xb3b0a8, 0x34465c, 0x8e5d3c, 0x8a7449].map(c => M(c, { roughness: 0.8, metalness: 0.15 }));
      let k = 0; for (let x = -95; x <= -96; x += 15) for (let r = 0; r < 3; r++) { const hgt = 1 + ((x * 13 + r * 7) & 3) % 3; for (let y = 0; y < hgt; y++) { const c = box(12.2, 5.4, 5, cc[(k++ * 5 + r) % cc.length]); c.position.set(x, 3 + y * 5.6, 160 + r * 6); scene.add(c); NT.cont.push(c); } }
      anim.push(() => { for (const c of NT.cont) c.visible = c.position.distanceTo(cam.position) > 130; });
      const crane = MET(0xf2b632); const cr = new THREE.Group(); [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([a, b]) => { const l = box(1.4, 34, 1.4, crane); l.position.set(a, 17, b); cr.add(l); }); const bm = box(2, 2.4, 70, crane); bm.position.set(0, 35, 14); cr.add(bm); const cab = box(5, 4, 5, M(0x34495e)); cab.position.set(0, 31, 4); cr.add(cab); cr.position.set(178, 0, 188);
      [].forEach(([x, z, w, h, d]) => { const b = box(w, h, d, M(0xa9aaa6)); b.position.set(x, h / 2, z); scene.add(b); const r = box(w + 1, 1, d + 1, M(0x4f5b66)); r.position.set(x, h + 0.5, z); scene.add(r); }); } }
    // decorative storage tanks and a cooling tower
    const tkMat = M(0xe9ecee, { roughness: 0.55, metalness: 0.15 }), tkRoof = M(0xc9cfd3);
    [].forEach(([x, z, r, h]) => { const t = cyl(r, r, h, tkMat, 36); t.position.set(x, h / 2, z); scene.add(t); const rf = new THREE.Mesh(new THREE.ConeGeometry(r * 1.02, r * 0.25, 36), tkRoof); rf.position.set(x, h + r * 0.125, z); scene.add(rf); const st = box(1, h, 1, MET(0x55606a)); st.position.set(x + r, h / 2, z); st.rotation.y = 0.3; scene.add(st); });
    // (no cooling tower on the LNG site: everything is air-cooled)
    // pipe rack
    if (!SEA) { const rackMat = MET(0x6b7680), pipeMat = MET(0xa9b2b8);
    for (let x = -320; x <= 250; x += 18) { const c = box(0.8, 9, 0.8, rackMat); c.position.set(x, 4.5, 6); scene.add(c); const c2 = c.clone(); c2.position.z = 14; scene.add(c2); const b = box(0.8, 0.8, 9, rackMat); b.position.set(x, 9, 10); scene.add(b); }
    if (!SEA) [0xb7bfc5, 0x9a8b6a, 0xdedede, 0x5f8aa8, 0xc9a54a].forEach((col, i) => { const p = cyl(0.7, 0.7, 580, MET(col), 12); p.rotation.z = Math.PI / 2; p.position.set(-35, 10, 6.4 + i * 1.9); scene.add(p); }); }
    // equipment
    for (const u of PL.UNITS) for (const m of u.m) buildEq(m, u);
    buildEq(PL.CTRL_ROOM, { hue: '#888' });
    if (window.SceneKit) try { SceneKit({ scene, anim, M, MET, NT, cam }); } catch (e) { console.error('SceneKit', e); }
    // plant filler: pumps, exchangers, small vessels, skids and piping in the free space of every pad
    { let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const steel = MET(0xb9c1c9), dk = M(0x4a525b), ins = M(0xd8dcdf, { roughness: 0.7 }), pmpM = M(0x50667a, { roughness: 0.7 }), red = M(0x8e3a2f, { roughness: 0.7 }), yel = MET(0xc9a227), pipeC = [MET(0xa9b2b8), MET(0x9a8b6a), M(0xd8dcdf), MET(0x6f8fa8)];
      const tube = (pts, r, mt) => { const path = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i - 1]), new THREE.Vector3(...pts[i]))); const g = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 6, r, 8, false), mt); scene.add(g); return g; };
      for (const u of PL.UNITS) {
        const pd = u.pad; if (!pd) continue;
        const occ = u.m.map(m => [m.x, m.z, (m.r || Math.max(m.w || 0, m.d || 0) / 2 || 7) + 7]);
        const free = (x, z, r) => occ.every(([ox, oz, or]) => Math.hypot(x - ox, z - oz) > or + r) && Math.abs(Math.abs(z - 10) - 0) > 0 && !(z > 2 && z < 18);
        const rackZ = pd.z + (pd.d / 2 - 9) * (pd.z > 10 ? 1 : -1), rx0 = pd.x - pd.w / 2 + 8, rx1 = pd.x + pd.w / 2 - 8;
        // in-unit pipe rack along the far edge
        if (pd.w > 70) { for (let x = rx0; x <= rx1; x += 12) { const c = box(0.5, 7, 0.5, MET(0x6b7680)); c.position.set(x, 3.5, rackZ - 2); scene.add(c); const c2 = c.clone(); c2.position.z = rackZ + 2; scene.add(c2); const b = box(0.5, 0.5, 4.6, MET(0x6b7680)); b.position.set(x, 7, rackZ); scene.add(b); }
          pipeC.forEach((mt, i) => { const p = cyl(0.35, 0.35, rx1 - rx0, mt, 10); p.rotation.z = Math.PI / 2; p.position.set((rx0 + rx1) / 2, 7.6, rackZ - 1.5 + i); scene.add(p); }); occ.push([(rx0 + rx1) / 2, rackZ, 0]); }
        const step = 13;
        for (let x = pd.x - pd.w / 2 + 10; x <= pd.x + pd.w / 2 - 10; x += step) for (let z = pd.z - pd.d / 2 + 10; z <= pd.z + pd.d / 2 - 10; z += step) {
          if (Math.abs(z - rackZ) < 6 || !free(x, z, 5) || rnd() < 0.3) continue;
          const k = rnd(), jx = x + (rnd() - 0.5) * 3, jz = z + (rnd() - 0.5) * 3; occ.push([jx, jz, 5]);
          if (k < 0.34) { // pump pair
            for (const o of [-1.8, 1.8]) { const pl = box(5.2, 0.6, 2, M(0x9b978e)); pl.position.set(jx, 1.1, jz + o); scene.add(pl); const mo = cyl(0.8, 0.8, 2.2, pmpM, 14); mo.rotation.z = Math.PI / 2; mo.position.set(jx - 1.2, 2.2, jz + o); scene.add(mo); const pc = cyl(0.75, 0.75, 0.9, red, 16); pc.rotation.x = Math.PI / 2; pc.position.set(jx + 1.4, 2.3, jz + o); scene.add(pc); }
            tube([[jx + 1.4, 3.2, jz - 1.8], [jx + 1.4, 7.6, jz - 1.8], [jx + 1.4, 7.6, rackZ]], 0.28, pipeC[(x | 0) % 4]);
          } else if (k < 0.58) { // shell-and-tube exchanger on saddles
            const sh = cyl(1.3, 1.3, 8, steel, 18); sh.rotation.z = Math.PI / 2; sh.position.set(jx, 2.8, jz); scene.add(sh); const ch = cyl(1.4, 1.4, 1.4, M(0x5a6e80), 18); ch.rotation.z = Math.PI / 2; ch.position.set(jx - 4.6, 2.8, jz); scene.add(ch);
            for (const o of [-2.5, 2.5]) { const sd = box(0.6, 1.6, 2.2, dk); sd.position.set(jx + o, 1.4, jz); scene.add(sd); }
            tube([[jx + 2.5, 4, jz], [jx + 2.5, 7.6, jz], [jx + 2.5, 7.6, rackZ]], 0.3, ins);
          } else if (k < 0.78) { // small vertical vessel with platform and ladder
            const h = 8 + rnd() * 6, r = 1.4 + rnd() * 0.8; const v = cyl(r, r, h, ins, 20); v.position.set(jx, h / 2 + 0.8, jz); scene.add(v); const hd = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), ins); hd.scale.y = 0.5; hd.position.set(jx, h + 0.8, jz); scene.add(hd);
            const pf = new THREE.Mesh(new THREE.TorusGeometry(r + 0.9, 0.08, 4, 24), yel); pf.rotation.x = Math.PI / 2; pf.position.set(jx, h - 0.2, jz); scene.add(pf); const fl = cyl(r + 0.9, r + 0.9, 0.15, MET(0x6b7680), 20); fl.position.set(jx, h - 1.2, jz); scene.add(fl);
            const ld = box(0.6, h - 1, 0.15, yel); ld.position.set(jx + r + 0.5, (h - 1) / 2 + 0.8, jz); scene.add(ld);
            tube([[jx, 2, jz + r], [jx, 2, jz + r + 1.5], [jx, 7.6, jz + r + 1.5], [jx, 7.6, rackZ]], 0.25, pipeC[1]);
          } else { // instrument / electrical skid
            const sk = box(6, 0.5, 4, M(0x5d6670)); sk.position.set(jx, 1, jz); scene.add(sk); const cb = box(2.2, 2.6, 1.2, M(0x9aa6ae)); cb.position.set(jx - 1.4, 2.5, jz); scene.add(cb); const tk = cyl(0.9, 0.9, 2.2, M(0xe9ecee), 14); tk.position.set(jx + 1.6, 2.4, jz); scene.add(tk);
          }
        }
        // light masts at two corners
        for (const [cx, cz] of [[pd.x - pd.w / 2 + 3, pd.z - pd.d / 2 + 3], [pd.x + pd.w / 2 - 3, pd.z + pd.d / 2 - 3]]) { const ms = cyl(0.3, 0.4, 18, MET(0x7d8790), 8); ms.position.set(cx, 9, cz); scene.add(ms); const hd = box(2.4, 0.6, 1.2, new THREE.MeshBasicMaterial({ color: 0xfff3c4 })); hd.position.set(cx, 18, cz); scene.add(hd); }
      }
      // red obstruction lights on tall equipment
      const obs = new THREE.MeshBasicMaterial({ color: 0xff2a1a }); NT.obs = [];
      for (const u of PL.UNITS) for (const m of u.m) if (['col', 'stack', 'flare', 'mche'].includes(m.t) || (m.t === 'furn')) { const h = m.t === 'furn' ? m.h + 38 : m.t === 'col' ? m.h + m.r * 0.5 + 1 : m.t === 'mche' ? m.h + 1 : m.h + 1; const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), obs); b.position.set(m.x, h, m.z); scene.add(b); NT.obs.push(b); }
      anim.push(t => { const on = Math.sin(t * 2.2) > 0.2; NT.obs.forEach(b => b.visible = on); });
      // product flowing along the main rack (scrolling stripes)
      if (!NT.WY || NT.WY > -10) { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d'); x.fillStyle = '#c9a54a'; x.fillRect(0, 0, 64, 8); x.fillStyle = '#f6dc8e'; x.fillRect(0, 0, 18, 8); const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(1, 60); tx.encoding = THREE.sRGBEncoding;
        const fp = cyl(0.72, 0.72, 580, new THREE.MeshStandardMaterial({ map: tx, metalness: 0.3, roughness: 0.4, emissive: new THREE.Color(0x3a2a08), emissiveMap: tx }), 12); fp.rotation.z = Math.PI / 2; fp.position.set(-35, 10, 6.4 + 4 * 1.9); scene.add(fp);
        anim.push(t => { tx.offset.y = -(t * 0.35 * Math.max(0.2, PL.S.speed || 1) % 1); }); }
    }
    // crew
    for (const o of PL.S.ops) {
      const grp = new THREE.Group();
      const body = cyl(1.1, 1.1, 3.2, M(0xff7a00), 10); body.position.y = 2.2; grp.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), M(o.color)); head.position.y = 4.6; grp.add(head);
      const l = label(o.name, { fs: 40, bg: 'rgba(10,18,34,.86)', dot: '#' + o.color.toString(16).padStart(6, '0'), px: 0.3 }); l.position.y = 9; grp.add(l); grp.userData.l = l;
      grp.scale.setScalar(1.6);
      scene.add(grp); opsMesh[o.id] = grp;
    }
  }

  function buildEq(m, u) {
    const steel = MET(0xe3e7ea, { roughness: 0.42, metalness: 0.4 }), dark = MET(0x4a5560);
    let top = 10;
    if (m.t === 'tank') {
      if (!NT.tkTex) { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#efede7'); gr.addColorStop(0.55, '#e2e0da'); gr.addColorStop(0.9, '#c4c6c6'); gr.addColorStop(1, '#a9aaa8'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); x.fillStyle = 'rgba(70,70,70,.08)'; for (let k = 1; k < 7; k++) x.fillRect(0, k * 256 / 7, 256, 1.5);  x.fillStyle = 'rgba(90,70,50,.08)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 256, 200 + Math.random() * 50, 2, 10 + Math.random() * 30); NT.tkTex = new THREE.CanvasTexture(c); NT.tkTex.encoding = THREE.sRGBEncoding; NT.tkTex.wrapS = THREE.RepeatWrapping; NT.tkTex.repeat.set(3, 1); NT.tkBand = M(0x2f5677, { roughness: 0.6 }); NT.tkGir = M(0x9aa2aa, { roughness: 0.5, metalness: 0.4 }); }
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(m.r, m.r, m.h, 40, 1, true), M(0xffffff, { map: NT.tkTex, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide })); { const bd = cyl(m.r + 0.08, m.r + 0.08, 1.8, NT.tkBand, 40); bd.position.set(m.x, m.h - 2.4, m.z); scene.add(bd); const gi = cyl(m.r + 0.9, m.r + 0.9, 0.5, NT.tkGir, 40); gi.position.set(m.x, m.h - 0.9, m.z); scene.add(gi); } shell.position.set(m.x, m.h / 2, m.z); add(shell, m.id); for (let yy = m.h * 0.33; yy < m.h; yy += m.h * 0.33) { const gr = cyl(m.r + 0.25, m.r + 0.25, 0.35, M(0xc9cfd3), 40); gr.position.set(m.x, yy, m.z); scene.add(gr); } { const n = Math.round(m.h / 0.9); for (let i = 0; i < n; i++) { const a = 2.2 + i / n * 1.4; const st = box(1.6, 0.18, 0.9, M(0x56606b)); st.position.set(m.x + Math.cos(a) * (m.r + 0.9), 0.4 + i / n * m.h, m.z + Math.sin(a) * (m.r + 0.9)); st.rotation.y = -a; scene.add(st); } }
      const liq = cyl(m.r * 0.97, m.r * 0.97, 1, M(m.lvl?.startsWith('LI-3') ? 0x7f8c5a : 0x3b2f25)); liq.position.set(m.x, 0.5, m.z); add(liq, m.id);
      const roof = cyl(m.r - 0.3, m.r - 0.3, 0.8, M(0xa4aaae, { metalness: 0.35, roughness: 0.45 })); for (let q = 0; q < 3; q++) { const vt = cyl(0.6, 0.6, 1.4, M(0x6f777e), 8); vt.position.set(Math.cos(q * 2.1) * m.r * 0.5, 0.9, Math.sin(q * 2.1) * m.r * 0.5); roof.add(vt); } { const hr = new THREE.Mesh(new THREE.TorusGeometry(m.r * 0.3, 0.12, 4, 24), M(0xe8b22c)); hr.rotation.x = Math.PI / 2; hr.position.y = 0.6; roof.add(hr); } add(roof, m.id);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(m.r + 0.15, 0.3, 6, 40), M(0xc9cfd3)); ring.rotation.x = Math.PI / 2; ring.position.set(m.x, m.h, m.z); scene.add(ring);
      anim.push(() => { const l = PL.S.u.tt && m.lvl.startsWith('LI-11') ? PL.S.u.tt.L[+m.lvl.slice(-1) - 1] : g(m.lvl); const h = Math.max(0.2, m.h * Math.min(l, 100) / 100); liq.scale.y = h; liq.position.y = h / 2; roof.position.set(m.x, h + 0.4, m.z); });
      top = m.h;
    } else if (m.t === 'col') {
      const c = cyl(m.r, m.r, m.h, steel); c.position.set(m.x, m.h / 2, m.z); add(c, m.id);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(m.r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel); cap.position.set(m.x, m.h, m.z); add(cap, m.id);
      for (let y = 6; y < m.h; y += 7) { const pl = new THREE.Mesh(new THREE.TorusGeometry(m.r + 0.6, 0.18, 4, 24), M(0xc9a227, { roughness: 0.8 })); pl.rotation.x = Math.PI / 2; pl.position.set(m.x, y, m.z); scene.add(pl); }
      const lad = box(0.5, m.h, 0.5, dark); lad.position.set(m.x + m.r + 0.7, m.h / 2, m.z); scene.add(lad);
      for (const y of [m.h * 0.35, m.h * 0.7, m.h - 1]) { const pl = cyl(m.r + 2.4, m.r + 2.4, 0.35, M(0x8a96a0), 24); pl.position.set(m.x, y, m.z); scene.add(pl); const rail = new THREE.Mesh(new THREE.TorusGeometry(m.r + 2.4, 0.12, 4, 28), M(0xc9a227, { roughness: 0.8 })); rail.rotation.x = Math.PI / 2; rail.position.set(m.x, y + 1.6, m.z); scene.add(rail); }
      { const ov = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(m.x, m.h + m.r, m.z), new THREE.Vector3(m.x, m.h + m.r + 4, m.z), new THREE.Vector3(m.x + 6, m.h + m.r + 4, m.z), new THREE.Vector3(m.x + 8, m.h * 0.6, m.z)], false, 'catmullrom', 0.1), 24, 0.7, 8, false), MET(0xb7bfc5)); scene.add(ov); }
      if (m.twin) { const x2 = m.x + m.twin; const c2 = cyl(m.r, m.r, m.h, steel); c2.position.set(x2, m.h / 2, m.z); add(c2, m.id); const cp2 = new THREE.Mesh(new THREE.SphereGeometry(m.r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel); cp2.position.set(x2, m.h, m.z); add(cp2, m.id); for (const y of [m.h * 0.5, m.h - 1]) { const pl = box(m.twin + m.r * 2 + 3, 0.35, m.r * 2 + 3, M(0x8a96a0)); pl.position.set(m.x + m.twin / 2, y, m.z); scene.add(pl); } const lad2 = box(0.5, m.h, 0.5, dark); lad2.position.set(x2 + m.r + 0.7, m.h / 2, m.z); scene.add(lad2); }
      top = m.h + m.r;
    } else if (m.t === 'drum') {
      const c = cyl(m.r, m.r, m.len, steel); c.rotation.z = Math.PI / 2; c.position.set(m.x, m.r + 3, m.z); add(c, m.id);
      [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(m.r, 16, 10), steel); e.position.set(m.x + s * m.len / 2, m.r + 3, m.z); add(e, m.id); const leg = box(0.8, 3, 0.8, dark); leg.position.set(m.x + s * m.len / 3, 1.5, m.z); scene.add(leg); });
      top = 2 * m.r + 3;
    } else if (m.t === 'pump') {
      [m.p, m.p2].forEach((pid, i) => {
        if (!pid) return;
        const grp = new THREE.Group();
        const base = box(5, 0.6, 2.4, dark); base.position.y = 0.3; grp.add(base);
        const mot = cyl(0.9, 0.9, 2.6, M(0x4c6478), 14); mot.rotation.z = Math.PI / 2; mot.position.set(-1, 1.4, 0); grp.add(mot);
        const vol = cyl(1.1, 1.1, 1, M(0x9aa5ad), 14); vol.rotation.x = Math.PI / 2; vol.position.set(1.4, 1.4, 0); grp.add(vol);
        grp.position.set(m.x, 0.6, m.z + i * 5);
        grp.children.forEach(c => { c.userData.eq = m.id; clickables.push(c); });
        scene.add(grp);
        anim.push(() => { const p = PL.S.pmp[pid]; mot.material.color.setHex(p.trip ? 0x9a3a30 : p.run ? 0x56705c : 0x6d767c).convertSRGBToLinear(); if (p.run) vol.rotation.y += 0.3; });
      });
      top = 4;
    } else if (m.t === 'furn') {
      const b = box(m.w, m.h, m.d, M(0xa29b90)); b.position.set(m.x, m.h / 2, m.z); add(b, m.id);
      const glow = box(m.w * 0.42, m.h * 0.12, 0.4, new THREE.MeshBasicMaterial({ color: 0x220800 })); glow.position.set(m.x, m.h * 0.2, m.z + m.d / 2 + 0.25); add(glow, m.id); for (let bi = 0; bi < 5; bi++) { const bu = box(1.4, 1.4, 0.5, glow.material); bu.position.set(m.x - m.w * 0.36 + bi * m.w * 0.18, 1.6, m.z + m.d / 2 + 0.3); scene.add(bu); const bu2 = bu.clone(); bu2.position.z = m.z - m.d / 2 - 0.3; scene.add(bu2); }
      const conv = box(m.w * 0.6, 8, m.d * 0.6, M(0x9c968c)); conv.position.set(m.x, m.h + 4, m.z); add(conv, m.id);
      const st = cyl(1.6, 2, 30, M(0x8d8a84)); st.position.set(m.x, m.h + 23, m.z); scene.add(st);
      { const stl = M(0x2a2e34, { metalness: 0.4, roughness: 0.6 }), rail = M(0xe0b23a);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = box(0.9, m.h + 0.6, 0.9, stl); c.position.set(m.x + sx * (m.w / 2 + 0.2), m.h / 2, m.z + sz * (m.d / 2 + 0.2)); scene.add(c); }
        for (let yb = 3; yb < m.h; yb += 4) { const bnd = box(m.w + 0.5, 0.35, m.d + 0.5, stl); bnd.position.set(m.x, yb, m.z); scene.add(bnd); }
        const hop = cyl(m.w * 0.3 * 1.414, m.w * 0.5 * 1.414, 3, M(0xa9a397), 4); hop.rotation.y = Math.PI / 4; hop.scale.z = m.d / m.w; hop.position.set(m.x, m.h + 1.5, m.z); scene.add(hop);
        const plat = box(m.w * 0.6 + 3, 0.3, m.d * 0.6 + 3, M(0x6a6f76)); plat.position.set(m.x, m.h + 8.2, m.z); scene.add(plat);
        for (const [rw, rd, ox, oz] of [[m.w * 0.6 + 3, 0.15, 0, (m.d * 0.6 + 3) / 2], [m.w * 0.6 + 3, 0.15, 0, -(m.d * 0.6 + 3) / 2], [0.15, m.d * 0.6 + 3, (m.w * 0.6 + 3) / 2, 0], [0.15, m.d * 0.6 + 3, -(m.w * 0.6 + 3) / 2, 0]]) { const r = box(rw, 0.15, rd, rail); r.position.set(m.x + ox, m.h + 9.3, m.z + oz); scene.add(r); }
        const dmp = cyl(2.3, 2.3, 1, stl); dmp.position.set(m.x, m.h + 14, m.z); scene.add(dmp);
        const pd = new THREE.MeshBasicMaterial({ color: 0x1a0c06 }); for (const yy of [m.h * 0.25, m.h * 0.6]) for (const sx of [-1, 1]) { const d = box(0.3, 1.2, 1.2, pd); d.position.set(m.x + sx * (m.w / 2 + 0.1), yy, m.z); scene.add(d); NT.win && NT.win.length >= 0 && (d.userData.peep = 1); }
        const pl = box(m.w + 4, 0.6, m.d + 4, M(0x8a8680)); pl.position.set(m.x, 0.6, m.z); scene.add(pl); }
      anim.push(t => { const f = m.glow ? ((m.on ? m.on(PL.S) : PL.S.u.oru ? PL.S.u.oru.heat : PL.S.u.utl?.heater === 'run') ? PL.clamp(g(m.glow) / m.gmax, 0, 1.2) : 0) : PL.S.u.cdu?.bms === 'fire' ? PL.clamp(g('TI-201') / 360, 0, 1.2) : PL.S.u.cdu?.bms === 'pilot' ? 0.15 : 0; glow.material.color.setRGB(0.12 + 0.5 * f * (0.92 + 0.08 * Math.sin(t * 9)), 0.06 + 0.2 * f, 0.03).convertSRGBToLinear(); });
      top = m.h + 38;
    } else if (m.t === 'flare') {
      const st = cyl(1, 1.6, m.h, M(0x8a9096, { roughness: 0.5, metalness: 0.4 })); st.position.set(m.x, m.h / 2, m.z); add(st, m.id); for (let b = 0; b < 4; b++) { const bd = cyl(1.12, 1.12, 3, M(b % 2 ? 0xf2f0ea : 0xc0392b), 14); bd.position.set(m.x, m.h - 1.5 - b * 3, m.z); scene.add(bd); }
      { const fc = document.createElement('canvas'); fc.width = 64; fc.height = 128; const fx = fc.getContext('2d'), fgd = fx.createRadialGradient(32, 92, 2, 32, 74, 60); fgd.addColorStop(0, 'rgba(255,250,225,1)'); fgd.addColorStop(0.25, 'rgba(255,214,110,.95)'); fgd.addColorStop(0.6, 'rgba(255,122,26,.6)'); fgd.addColorStop(1, 'rgba(255,90,10,0)'); fx.fillStyle = fgd; fx.beginPath(); fx.ellipse(32, 70, 22, 58, 0, 0, 6.3); fx.fill(); const ft = new THREE.CanvasTexture(fc); const fls = []; for (let q = 0; q < 3; q++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: q ? 0.6 : 1 })); sp.position.set(m.x + q * 0.6, m.h + 7, m.z); scene.add(sp); fls.push(sp); } anim.push(t => fls.forEach((sp, q) => { const k = 1 + 0.1 * Math.sin(t * (8 + q * 3) + q); sp.scale.set(7 * k, 16 * k * (1 - q * 0.15), 1); sp.position.x = m.x + 1.2 * Math.sin(t * 2 + q) + q; })); }
      const fl = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 12), new THREE.MeshBasicMaterial({ color: 0xffa02a, transparent: true, opacity: 0.9 }));
      fl.position.set(m.x, m.h + 3, m.z); scene.add(fl); fl.material.blending = THREE.AdditiveBlending; fl.material.depthWrite = false; const core = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4, 10), new THREE.MeshBasicMaterial({ color: 0xfff1b0 })); fl.add(core); core.position.y = -0.6; core.scale.set(0.5, 0.6, 0.5); const fl2 = new THREE.PointLight(0xff8a30, 0, 420, 1.3); fl2.position.set(m.x, m.h + 10, m.z); scene.add(fl2); anim.push(t => { fl2.intensity = NT.on ? 5 + 1.2 * Math.sin(t * 9) : 0; }); const fg = glow(m.x, m.h + 8, m.z, 22, 0xff7a1a, 1); NT.glows.splice(NT.glows.indexOf(fg), 1); fg.visible = true; const fg2 = glow(m.x, m.h + 6, m.z, 34, 0xffd27a, 0.9); NT.glows.splice(NT.glows.indexOf(fg2), 1); fg2.visible = true; anim.push(t => { fg2.scale.setScalar(14 + 3 * Math.sin(t * 11)); fg.material.opacity = (NT.on ? 0.7 : 0.3) + 0.2 * Math.sin(t * 9); }); 
      anim.push(t => { const s = 0.6 + Math.min(g('FI-FLR'), 30) * 0.35; fl.scale.set(s * (0.9 + 0.1 * Math.sin(t * 13)), s * (1 + 0.15 * Math.sin(t * 7)), s); fl.position.y = m.h + 3 * s; });
      top = m.h + 8;
    } else if (m.t === 'comp') {
      const sk = box(14, 1, 6, dark); sk.position.set(m.x, 0.5, m.z); add(sk, m.id);
      const cs = cyl(2.2, 2.2, 7, M(0x5f7f95), 18); cs.rotation.z = Math.PI / 2; cs.position.set(m.x + 3, 3.4, m.z); add(cs, m.id);
      const mo = cyl(1.8, 1.8, 5, M(0x4c6478), 18); mo.rotation.z = Math.PI / 2; mo.position.set(m.x - 4, 3, m.z); add(mo, m.id);
      const sh = box(20, 12, 12, M(0xd9dde0, { transparent: true, opacity: 0.25 })); sh.position.set(m.x, 6, m.z); scene.add(sh);
      anim.push(() => { const p = PL.S.pmp[m.p]; mo.material.color.setHex(p.trip ? 0x9a3a30 : p.run ? 0x56705c : 0x6d767c).convertSRGBToLinear(); });
      top = 14;
    } else if (m.t === 'bld') {
      const b = box(m.w, m.h, m.d, M(m.col || 0xcfd4d6)); b.position.set(m.x, m.h / 2, m.z); add(b, m.id);
      const r = box(m.w + 1, 0.8, m.d + 1, M(0x5d6870)); r.position.set(m.x, m.h + 0.4, m.z); scene.add(r);
      for (let i = -m.w / 2 + 3; i < m.w / 2 - 1; i += 4) { const w = box(2.2, 1.6, 0.2, M(0x2b4a66)); NT.win.push(w.material); w.position.set(m.x + i, m.h * 0.6, m.z + m.d / 2 + 0.1); scene.add(w); }
      top = m.h + 4;
    } else if (m.t === 'boiler') {
      const b = box(m.w, m.h, m.d, M(0xd6d0c4)); b.position.set(m.x, m.h / 2, m.z); add(b, m.id);
      const dr = cyl(1.8, 1.8, m.w * 0.8, steel); dr.rotation.z = Math.PI / 2; dr.position.set(m.x, m.h + 2, m.z); add(dr, m.id);
      top = m.h + 6;
    } else if (m.t === 'stack') {
      const s = cyl(m.r * 0.7, m.r, m.h, M(0xc8c4bc)); s.position.set(m.x, m.h / 2, m.z); add(s, m.id);
      for (let i = 0; i < 3; i++) { const b = cyl(m.r * 0.72, m.r * 0.72, 1.2, M(0xc23b2b)); b.position.set(m.x, m.h - 3 - i * 6, m.z); scene.add(b); }
      const puffs = [];
      for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), new THREE.MeshLambertMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.5 })); puffs.push(p); }
      anim.push(t => { const on = PL.S.u.utl?.boiler === 'run'; puffs.forEach((p, i) => { const k = ((t * 0.12 + i / 8) % 1); p.visible = on; p.position.set(m.x + k * 30, m.h + k * 26, m.z - k * 8); p.scale.setScalar(0.6 + k * 2.2); p.material.opacity = 0.5 * (1 - k); }); });
      top = m.h + 4;
    } else if (m.t === 'basin') {
      const wall = box(m.w, 3, m.d, M(0xa7a59c)); wall.position.set(m.x, 1.5, m.z); add(wall, m.id);
      const w = box(m.w - 1.4, 0.2, m.d - 1.4, M(m.aer ? 0x8a7d4e : 0x4f7d86)); w.position.set(m.x, 2.9, m.z); add(w, m.id);
      if (m.aer) anim.push(t => { const on = PL.S.pmp['B-606']?.run; w.material.color.setHex(on ? (Math.sin(t * 8) > 0 ? 0x9a8c58 : 0x8a7d4e) : 0x6f6545).convertSRGBToLinear(); });
      if (m.id === 'API') anim.push(() => { const o = g('LI-602'); w.material.color.setRGB(0.31 - o * 0.004, 0.49 - o * 0.007, 0.53 - o * 0.008).convertSRGBToLinear(); });
      if (m.id === 'NEU') anim.push(() => { const p = g('AI-604'); const c = new THREE.Color().setHSL(PL.clamp((p - 4) / 8, 0, 1) * 0.75, 0.5, 0.42); w.material.color.copy(c).convertSRGBToLinear(); });
      top = 6;
    } else if (m.t === 'clar') {
      const c = cyl(m.r, m.r, 3, M(0xa7a59c), 36); c.position.set(m.x, 1.5, m.z); add(c, m.id);
      const w = cyl(m.r - 0.7, m.r - 0.7, 0.2, M(0x56818a), 36); w.position.set(m.x, 2.9, m.z); add(w, m.id);
      const br = box(m.r * 2, 0.8, 1.4, dark); br.position.set(m.x, 3.6, m.z); scene.add(br);
      anim.push(t => br.rotation.y = t * 0.08);
      top = 6;
    } else if (m.t === 'ship') {
      const grp = new THREE.Group();
      { const sh = new THREE.Shape(); sh.moveTo(-85, -14); sh.lineTo(55, -14); sh.quadraticCurveTo(80, -13, 95, 0); sh.quadraticCurveTo(80, 13, 55, 14); sh.lineTo(-85, 14); sh.quadraticCurveTo(-92, 14, -92, 0); sh.quadraticCurveTo(-92, -14, -85, -14);
        const hullG = (d, mt, y) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 16 }); g.rotateX(-Math.PI / 2); const me = new THREE.Mesh(g, mt); me.position.y = y; grp.add(me); return me; };
        hullG(7, M(0x7a2e26, { roughness: 0.8 }), -3); hullG(10, M(0x1e2124, { roughness: 0.7 }), 4); const dk = hullG(0.6, M(0x5e6b5a, { roughness: 0.9 }), 13.6);
        const wl = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false, curveSegments: 16 }), M(0xe8e6df)); wl.geometry.rotateX(-Math.PI / 2); wl.scale.set(1.005, 1, 1.02); wl.position.y = 3.6; grp.add(wl); }
      { const W = M(0xf2f1ec, { roughness: 0.6 }), win = M(0x24384f, { roughness: 0.2, metalness: 0.4 }); NT.win.push(win);
        [[22, 8, 24, 0], [18, 5, 20, 8], [14, 4.5, 26, 13]].forEach(([w, h, d, y], i) => { const b = box(w, h, d, W); b.position.set(-74, 14 + y + h / 2, 0); grp.add(b); const wb = box(w + 0.2, 1.1, d + 0.2, win); wb.position.set(-74, 14 + y + h * 0.62, 0); grp.add(wb); });
        const fun = cyl(2.8, 3.2, 10, M(0x2a2f36)); fun.position.set(-82, 36, 0); grp.add(fun); const band = cyl(2.95, 2.95, 2.2, M(0xd9622b)); band.position.set(-82, 38, 0); grp.add(band);
        const mast = cyl(0.3, 0.3, 14, MET(0xd8d8d0), 8); mast.position.set(-70, 38, 0); grp.add(mast);
        const fm = cyl(0.4, 0.4, 16, MET(0xd8d8d0), 8); fm.position.set(78, 21, 0); grp.add(fm);
        const pp = MET(0xb0b6ba); for (const z of [-4, 0, 4]) { const p = cyl(0.55, 0.55, 140, pp, 8); p.rotation.z = Math.PI / 2; p.position.set(-2, 15, z); grp.add(p); }
        for (let x = -50; x <= 60; x += 22) { const c = cyl(1.6, 1.6, 2.4, M(0xd8d4c8), 14); c.position.set(x, 15.3, 8); grp.add(c); const c2 = c.clone(); c2.position.z = -8; grp.add(c2); }
        const mf = box(6, 3, 18, MET(0x8f979c)); mf.position.set(0, 16, 0); grp.add(mf); const cr = cyl(0.6, 0.6, 12, MET(0xf2b632), 8); cr.position.set(4, 21, 10); grp.add(cr); const jb = box(1, 1, 16, MET(0xf2b632)); jb.position.set(4, 27, 4); jb.rotation.x = 0.4; grp.add(jb); }
      grp.position.set(m.x, 0, m.z);
      grp.children.forEach(c => { c.userData.eq = m.id; clickables.push(c); });
      scene.add(grp);
      anim.push(t => { const cargo = g(m.cargo || 'TT-SHIP'); grp.position.y = -6 + (1 - cargo / (m.cap || 12000)) * 7 + Math.sin(t * 0.7) * 0.3; grp.rotation.x = Math.sin(t * 0.5) * 0.004; });
      top = 40;
    } else if (m.t === 'jetty') {
      const j = box(14, 2, 60, M(0x8a8a84)); j.position.set(m.x, 1, m.z + 5); add(j, m.id);
      const arm = box(1.2, 16, 1.2, M(0xc9a227, { roughness: 0.8 })); arm.position.set(m.x + 3, 9, m.z + 24); add(arm, m.id);
      const boom = box(1, 1, 14, M(0xc9a227, { roughness: 0.8 })); boom.position.set(m.x + 3, 17, m.z + 30); add(boom, m.id);
      top = 22;
    } else if (m.t === 'mche') {
      const cl = M(0xdfe3e4, { roughness: 0.55, metalness: 0.25 }), stl = MET(0x5d6873), yel = M(0xc9a227, { roughness: 0.8 }), r = m.r, h = m.h;
      const base = box(16, 1.2, 16, M(0xb6b1a7)); base.position.set(m.x, 0.6, m.z); scene.add(base);
      const sk = cyl(r * 0.92, r * 0.98, 8, stl, 32); sk.position.set(m.x, 5.2, m.z); add(sk, m.id);
      const sh = cyl(r, r, h - 16, cl, 40); sh.position.set(m.x, 9.2 + (h - 16) / 2, m.z); add(sh, m.id);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), cl); hd.scale.y = 0.55; hd.position.set(m.x, h - 6.8, m.z); add(hd, m.id);
      const hb = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), cl); hb.scale.y = 0.4; hb.position.set(m.x, 9.2, m.z); scene.add(hb);
      for (let y = 14; y < h - 8; y += 5.5) { const b = new THREE.Mesh(new THREE.TorusGeometry(r + 0.04, 0.07, 4, 40), M(0x9aa1a6)); b.rotation.x = Math.PI / 2; b.position.set(m.x, y, m.z); scene.add(b); }
      const R2 = r + 3.2; for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = box(0.9, h * 0.92, 0.9, stl); c.position.set(m.x + sx * R2, h * 0.46, m.z + sz * R2); scene.add(c); }
      for (const y of [h * 0.3, h * 0.55, h * 0.78, h - 2]) { const pl = new THREE.Mesh(new THREE.RingGeometry(r + 0.3, R2 * 1.3, 4, 1, Math.PI / 4), M(0x7d878f, { side: THREE.DoubleSide })); pl.rotation.x = -Math.PI / 2; pl.position.set(m.x, y, m.z); scene.add(pl); const rl = new THREE.Mesh(new THREE.TorusGeometry(R2 * 1.3, 0.1, 4, 4, Math.PI * 2), yel); rl.rotation.set(Math.PI / 2, 0, Math.PI / 4); rl.position.set(m.x, y + 1.1, m.z); scene.add(rl); }
      for (let i = 0; i < 5; i++) { const p = cyl(0.55, 0.55, h - 2, M(i % 2 ? 0xe6e8e8 : 0xcfd4d7, { roughness: 0.6 }), 10); p.position.set(m.x + r + 1.3, (h - 2) / 2 + 1, m.z - 2.4 + i * 1.2); scene.add(p); }
      { const pts = [[m.x, h - 1, m.z], [m.x, h + 3, m.z], [m.x + r + 1.3, h + 3, m.z], [m.x + r + 1.3, h - 4, m.z]].map(p => new THREE.Vector3(...p)); const tb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.7, 8, false), M(0xe6e8e8)); scene.add(tb); }
      for (let l = 0; l < 8; l++) { const y0 = l * h / 8, s = box(1.2, 0.25, h / 8 * 1.25, yel); s.position.set(m.x - R2 - 1.6, y0 + h / 16, m.z); s.rotation.x = (l % 2 ? 1 : -1) * 0.9; scene.add(s); }
      const frost = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.12, 9, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0 })); frost.position.set(m.x, h * 0.45, m.z); scene.add(frost);
      anim.push(() => { const i = PL.S.u.liq ? PL.S.u.liq.ice : 0; frost.material.opacity = PL.clamp(i * 1.4, 0, 0.85); frost.visible = i > 0.04; });
      top = h + 4;
    } else if (m.t === 'lngtank') {
      const r = m.r, h = m.h, conc = M(0xd8d3c8, { roughness: 0.95 }), conc2 = M(0xc9c3b6, { roughness: 0.95 }), stl = MET(0x6b7680), yel = M(0xc9a227, { roughness: 0.8 }), ins = M(0xe4e6e6, { roughness: 0.6 });
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, p = cyl(0.7, 0.7, 2.4, conc2, 8); p.position.set(m.x + Math.cos(a) * (r - 3), 1.2, m.z + Math.sin(a) * (r - 3)); scene.add(p); }
      const slab = cyl(r + 1.6, r + 1.6, 1.4, conc2, 48); slab.position.set(m.x, 3.1, m.z); scene.add(slab);
      if (!NT.lngTex) { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#ddd8cd'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${90 + Math.random() * 60},${90 + Math.random() * 50},80,${Math.random() * 0.05})`; x.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 6, 2 + Math.random() * 6); } x.fillStyle = 'rgba(80,80,80,.12)'; for (let k = 1; k < 8; k++) x.fillRect(0, k * 32, 512, 1.5); for (let k = 0; k < 16; k++) x.fillRect(k * 32, 0, 1, 256); const gr = x.createLinearGradient(0, 200, 0, 256); gr.addColorStop(0, 'rgba(70,60,50,0)'); gr.addColorStop(1, 'rgba(70,60,50,.22)'); x.fillStyle = gr; x.fillRect(0, 200, 512, 56); NT.lngTex = new THREE.CanvasTexture(c); NT.lngTex.wrapS = THREE.RepeatWrapping; NT.lngTex.repeat.set(3, 1); NT.lngTex.encoding = THREE.sRGBEncoding; }
      const wall = cyl(r, r, h, M(0xffffff, { map: NT.lngTex, roughness: 0.92 }), 64); wall.position.set(m.x, 3.8 + h / 2, m.z); add(wall, m.id);
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, b = box(3, h, 2, conc); b.position.set(m.x + Math.cos(a) * (r + 0.6), 3.8 + h / 2, m.z + Math.sin(a) * (r + 0.6)); b.rotation.y = -a; scene.add(b); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.2, 0.5, 6, 64), conc2); ring.rotation.x = Math.PI / 2; ring.position.set(m.x, 3.8 + h, m.z); scene.add(ring);
      const hd = r * 0.2, Rs = (r * r + hd * hd) / (2 * hd), th = Math.asin(r / Rs);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(Rs, 64, 10, 0, Math.PI * 2, 0, th), M(0xd2cdc1, { roughness: 0.95 })); dome.position.set(m.x, 3.8 + h + hd - Rs, m.z); add(dome, m.id);
      const ty = 3.8 + h + hd; const pf = box(14, 0.6, 10, stl); pf.position.set(m.x, ty + 0.3, m.z); scene.add(pf);
      for (const [dx, dz] of [[-4, -2], [0, -2], [4, -2]]) { const pc = cyl(0.9, 0.9, 3.6, ins, 14); pc.position.set(m.x + dx, ty + 2.2, m.z + dz); scene.add(pc); const mo = cyl(0.7, 0.7, 1.2, M(0x50667a), 12); mo.position.set(m.x + dx, ty + 4.6, m.z + dz); scene.add(mo); }
      const dav = box(0.6, 7, 0.6, yel); dav.position.set(m.x + 5.5, ty + 3.5, m.z + 3); scene.add(dav); const jib = box(6, 0.5, 0.5, yel); jib.position.set(m.x + 3, ty + 7, m.z + 3); scene.add(jib);
      for (const [dx, dz] of [[-5, 3.5], [5, 3.5]]) { const ps = cyl(0.5, 0.5, 3, MET(0xc0392b), 10); ps.position.set(m.x + dx, ty + 1.8, m.z + dz); scene.add(ps); }
      const sa = Math.PI * 0.62, sx = m.x + Math.cos(sa) * (r + 4), sz = m.z + Math.sin(sa) * (r + 4);
      const tw = box(5, h + 4, 5, M(0x8a96a0, { transparent: true, opacity: 0.55 })); tw.position.set(sx, (h + 4) / 2, sz); scene.add(tw);
      for (let l = 0; l < 10; l++) { const s = box(4.4, 0.25, 5.5, yel); s.position.set(sx, l * (h + 4) / 10 + 2, sz); s.rotation.x = (l % 2 ? 1 : -1) * 0.6; scene.add(s); }
      for (let i = 0; i < 4; i++) { const a = sa + 0.05 + i * 0.022, px = m.x + Math.cos(a) * (r + 1.6), pz = m.z + Math.sin(a) * (r + 1.6); const p = cyl(0.55 + (i === 0 ? 0.3 : 0), 0.55 + (i === 0 ? 0.3 : 0), h + 3, ins, 10); p.position.set(px, (h + 3) / 2 + 1, pz); scene.add(p);
        const pts = [[px, h + 4.5, pz], [m.x + Math.cos(a) * (r - 4), ty - 0.6, m.z + Math.sin(a) * (r - 4)], [m.x + Math.cos(a) * 6, ty + 0.6, m.z + Math.sin(a) * 6]].map(q => new THREE.Vector3(...q)); const tb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.55, 8, false), ins); scene.add(tb); }
      const lvl = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.15, r + 0.15, 0.5, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.35, depthWrite: false })); scene.add(lvl);
      anim.push(() => { const l = PL.clamp(g(m.lvl), 0, 100); lvl.position.set(m.x, 3.8 + h * l / 100, m.z); lvl.visible = !!NT.focus || NT.on; });
      top = ty + 8;
    } else if (m.t === 'slug') {
      const stl = MET(0x9aa4ad, { roughness: 0.45 }), conc = M(0x9b978e), n = 8;
      for (let i = 0; i < n; i++) { const z = m.z - m.d / 2 + (i + 0.5) * m.d / n; const p = cyl(1, 1, m.w * 0.62, stl, 16); p.rotation.z = Math.PI / 2 - 0.02; p.position.set(m.x - m.w * 0.12, 2.2, z); add(p, m.id); const q = cyl(1.4, 1.4, m.w * 0.36, stl, 16); q.rotation.z = Math.PI / 2 - 0.02; q.position.set(m.x + m.w * 0.33, 1.9, z); add(q, m.id); const cap = new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 8), stl); cap.position.set(m.x + m.w * 0.51, 1.9, z); scene.add(cap); }
      for (let x = m.x - m.w / 2 + 4; x < m.x + m.w / 2; x += 8) { const s = box(1.2, 1, m.d + 2, conc); s.position.set(x, 0.5, m.z); scene.add(s); }
      const hdr = cyl(1.5, 1.5, m.d + 4, stl, 16); hdr.rotation.x = Math.PI / 2; hdr.position.set(m.x - m.w / 2 + 1, 3, m.z); add(hdr, m.id);
      const gh = cyl(1.1, 1.1, m.d + 2, stl, 14); gh.rotation.x = Math.PI / 2; gh.position.set(m.x + m.w * 0.18, 5.4, m.z); scene.add(gh);
      for (let i = 0; i < n; i++) { const z = m.z - m.d / 2 + (i + 0.5) * m.d / n; const r = cyl(0.5, 0.5, 2.6, stl, 8); r.position.set(m.x + m.w * 0.18, 4, z); scene.add(r); }
      const inl = cyl(1.3, 1.3, 40, M(0x6c7a5e, { roughness: 0.8 }), 14); inl.rotation.z = Math.PI / 2; inl.position.set(m.x - m.w / 2 - 20, 1.5, m.z); scene.add(inl);
      const pig = cyl(1.6, 1.6, 10, M(0xc9a227, { roughness: 0.7 }), 14); pig.rotation.z = Math.PI / 2; pig.position.set(m.x - m.w / 2 - 8, 2.6, m.z + m.d / 2 + 6); scene.add(pig);
      top = 8;
    } else if (m.t === 'gt') {
      const encl = M(0xc9ccc8, { roughness: 0.7 }), dk = M(0x4a525b), stl = MET(0x8f9aa3), ids = m.gen ? [m.p, m.p.replace(/A$/, 'B'), m.p.replace(/A$/, 'C')] : [m.p];
      ids.forEach((pid, k) => {
        const z = m.z - k * 14, x0 = m.x - m.w / 2;
        const sk = box(m.w + 6, 1, m.d + 3, M(0x8a867e)); sk.position.set(m.x, 0.5, z); scene.add(sk);
        const en = box(m.w * 0.62, 8, m.d, encl); en.position.set(x0 + m.w * 0.31, 5, z); add(en, m.id);
        for (let i = 1; i < 6; i++) { const rb = box(0.25, 8.2, m.d + 0.2, M(0xa9aca8)); rb.position.set(x0 + i * m.w * 0.62 / 6, 5, z); scene.add(rb); }
        const rf = box(m.w * 0.62 + 0.8, 0.5, m.d + 0.8, M(0x6d757c)); rf.position.set(x0 + m.w * 0.31, 9.2, z); scene.add(rf);
        const fh = box(7, 7, m.d + 4, M(0xb7bcbf)); fh.position.set(x0 - 2, 13, z); scene.add(fh); for (let i = 0; i < 4; i++) { const lv = box(0.2, 0.9, m.d + 3.6, dk); lv.position.set(x0 - 5.6, 10.5 + i * 1.6, z); scene.add(lv); }
        const duct = box(3, 4, 3, M(0xb7bcbf)); duct.position.set(x0 + 1, 8.5, z); scene.add(duct);
        const sx = x0 + m.w * 0.5, st = cyl(2.2, 2.6, 26, M(0x8d8a84), 18); st.position.set(sx, 13 + 9, z); scene.add(st); const sd = box(5, 5, 5, M(0x9c968c)); sd.position.set(sx, 11, z); scene.add(sd);
        if (m.gen) { const gn = box(m.w * 0.28, 6, m.d * 0.8, M(0x4c6478)); gn.position.set(x0 + m.w * 0.82, 4, z); add(gn, m.id); }
        else { const cs = cyl(2.6, 2.6, 7, M(0x5f7f95), 20); cs.rotation.z = Math.PI / 2; cs.position.set(x0 + m.w * 0.76, 4, z); add(cs, m.id); const cs2 = cyl(2.1, 2.1, 5, M(0x5f7f95), 20); cs2.rotation.z = Math.PI / 2; cs2.position.set(x0 + m.w * 0.93, 3.6, z); add(cs2, m.id);
          for (const [dx, rr] of [[0.76, 1.6], [0.93, 1.3]]) { const sp = cyl(rr, rr, 9, stl, 14); sp.position.set(x0 + m.w * dx, 9.5, z); scene.add(sp); } }
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3ad16b })); lamp.position.set(x0 + 2, 9.8, z + m.d / 2); scene.add(lamp);
        const puffs = []; for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshLambertMaterial({ color: 0xd8d8d8, transparent: true, opacity: 0.25, depthWrite: false })); scene.add(p); puffs.push(p); }
        anim.push(t => { const p = PL.S.pmp[pid]; if (!p) return; lamp.material.color.setHex(p.trip ? 0xff3322 : p.run ? 0x3ad16b : 0x7b858c); puffs.forEach((q, i) => { const k = ((t * 0.18 + i / 6) % 1); q.visible = p.run; q.position.set(sx + k * 16, 36 + k * 20, z - k * 6); q.scale.setScalar(0.6 + k * 2); q.material.opacity = 0.28 * (1 - k); }); });
      });
      top = 38;
    } else if (m.t === 'cooler') {
      const stl = MET(0x56606b), H = 12, nx = Math.max(2, Math.round(m.w / 7.5));
      for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) { const c = box(0.7, H, 0.7, stl); c.position.set(m.x - m.w / 2 + i * m.w / nx, H / 2, m.z + sz * m.d / 2); scene.add(c); }
      const dk = box(m.w, 0.5, m.d, M(0x3a4048)); dk.position.set(m.x, H, m.z); add(dk, m.id); const bn = box(m.w, 1.8, m.d - 1, MET(0xa9b2b8)); bn.position.set(m.x, H + 1.3, m.z); add(bn, m.id);
      const blades = []; for (let i = 0; i < nx; i++) for (const sz of [-1, 1]) { const fx = m.x - m.w / 2 + (i + 0.5) * m.w / nx, fz = m.z + sz * m.d / 4; const ring = cyl(2.8, 2.8, 1.4, M(0x2e343b), 20); ring.position.set(fx, H + 2.9, fz); scene.add(ring); const bl = new THREE.Group(); for (let b = 0; b < 4; b++) { const s = box(4.6, 0.12, 0.6, MET(0x8d969e)); s.rotation.y = b * Math.PI / 4; bl.add(s); } bl.position.set(fx, H + 3.7, fz); scene.add(bl); blades.push(bl); }
      anim.push(t => blades.forEach((b, i) => b.rotation.y = t * 3 + i));
      top = H + 6;
    } else if (m.t === 'arms') {
      const wh = M(0xe9e9e4, { roughness: 0.6 }), yel = M(0xc9a227, { roughness: 0.7 }), conc = M(0x8a8a84);
      const pf = box(80, 1.4, 18, conc); pf.position.set(m.x, 1.2, m.z); add(pf, m.id);
      const S3 = (a, b, r, mt) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 10), mt); c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); scene.add(c); return c; };
      const V3 = (x, y, z) => new THREE.Vector3(x, y, z); NT.armsOn = []; NT.armsOff = [];
      for (let i = 0; i < 4; i++) { const x0 = m.x - 27 + i * 17, z0 = m.z - 2, vap = i === 3;
        const rs = box(1.8, 16, 1.8, wh); rs.position.set(x0, 9, z0); add(rs, m.id); const bs = box(3.6, 1, 3.6, yel); bs.position.set(x0, 1.9, z0); scene.add(bs);
        const pv = V3(x0, 17, z0), el = V3(x0, 29, z0 + 9); S3(pv, el, vap ? 0.5 : 0.7, wh); const cw = box(2.4, 2.4, 2.4, M(0x4a525b)); cw.position.set(x0, 14, z0 - 5); scene.add(cw); S3(pv, V3(x0, 14, z0 - 5), 0.3, wh);
        const on = S3(el, V3(x0, 18.5, z0 + 21), vap ? 0.45 : 0.65, vap ? yel : wh), off = S3(el, V3(x0, 21, z0 + 6), vap ? 0.45 : 0.65, vap ? yel : wh); off.visible = false; NT.armsOn.push(on); NT.armsOff.push(off);
        const sw = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), M(0x9aa4ad)); sw.position.copy(el); scene.add(sw); }
      for (let k = 0; k < 5; k++) { const p = cyl(0.7, 0.7, 80, MET([0xb7bfc5, 0xdedede, 0xb7bfc5, 0xc9a54a, 0xdedede][k]), 10); p.rotation.z = Math.PI / 2; p.position.set(m.x, 2.6, m.z - 6 - k * 1.5); scene.add(p); }
      const hut = box(8, 5, 6, M(0xf2f1ec)); hut.position.set(m.x + 36, 4.4, m.z - 3); scene.add(hut);
      for (let k = 0; k < 6; k++) { const mon = cyl(0.3, 0.4, 8, MET(0xc0392b), 8); mon.position.set(m.x - 36 + k * 14, 5.5, m.z + 7); scene.add(mon); }
      anim.push(() => { const r = !!(PL.S.u.jty && PL.S.u.jty.ers); NT.armsOn.forEach(a => a.visible = !r); NT.armsOff.forEach(a => a.visible = r); });
      top = 32;
    } else if (m.t === 'carrier') {
      const grp = new THREE.Group();
      { const sh = new THREE.Shape(); sh.moveTo(-95, -16); sh.lineTo(62, -16); sh.quadraticCurveTo(90, -15, 106, 0); sh.quadraticCurveTo(90, 15, 62, 16); sh.lineTo(-95, 16); sh.quadraticCurveTo(-103, 16, -103, 0); sh.quadraticCurveTo(-103, -16, -95, -16);
        const hullG = (d, mt, y) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 16 }); g.rotateX(-Math.PI / 2); const me = new THREE.Mesh(g, mt); me.position.y = y; grp.add(me); return me; };
        hullG(7, M(0x7a2e26, { roughness: 0.8 }), -3); hullG(11, M(0x22303f, { roughness: 0.6 }), 4); hullG(0.6, M(0x5e6b5a, { roughness: 0.9 }), 14.6);
        const wl = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false, curveSegments: 16 }), M(0xe8e6df)); wl.geometry.rotateX(-Math.PI / 2); wl.scale.set(1.004, 1, 1.02); wl.position.y = 3.6; grp.add(wl); }
      { const W = M(0xf2f1ec, { roughness: 0.6 }), win = M(0x24384f, { roughness: 0.2, metalness: 0.4 }); NT.win.push(win); const dome = M(0xd9d6cd, { roughness: 0.55 }), skirt = M(0x9a9e9f, { roughness: 0.6 });
        for (const x of [-52, -18, 16, 50]) { const d = new THREE.Mesh(new THREE.SphereGeometry(14.5, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.scale.y = 0.78; d.position.set(x, 15, 0); grp.add(d); const sk = cyl(14.6, 14.6, 2.4, skirt, 36); sk.position.set(x, 15.6, 0); grp.add(sk); const tp = cyl(2.2, 2.2, 2.2, M(0xbfbcb2), 14); tp.position.set(x, 27, 0); grp.add(tp); }
        const tr = box(118, 1.2, 2.2, MET(0xb0b6ba)); tr.position.set(-1, 27.8, 0); grp.add(tr);
        [[22, 8, 26, 0], [18, 5, 22, 8], [14, 4.5, 28, 13]].forEach(([w, h, d, y]) => { const b = box(w, h, d, W); b.position.set(-86, 15 + y + h / 2, 0); grp.add(b); const wb = box(w + 0.2, 1.1, d + 0.2, win); wb.position.set(-86, 15 + y + h * 0.62, 0); grp.add(wb); });
        const fun = cyl(2.8, 3.2, 10, M(0x2a2f36)); fun.position.set(-95, 38, 0); grp.add(fun); const band = cyl(2.95, 2.95, 2.2, M(0x2f6da8)); band.position.set(-95, 40, 0); grp.add(band);
        const mast = cyl(0.3, 0.3, 14, MET(0xd8d8d0), 8); mast.position.set(-82, 40, 0); grp.add(mast); const fm = cyl(0.4, 0.4, 16, MET(0xd8d8d0), 8); fm.position.set(88, 22, 0); grp.add(fm);
        const mf = box(8, 3, 30, MET(0x8f979c)); mf.position.set(-1, 17, 0); grp.add(mf); for (let k = 0; k < 4; k++) { const pp = cyl(0.6, 0.6, 30, MET(0xb0b6ba), 8); pp.rotation.x = Math.PI / 2; pp.position.set(-4 + k * 2, 18.8, 0); grp.add(pp); } }
      grp.position.set(m.x, 0, m.z);
      grp.children.forEach(c => { c.userData.eq = m.id; clickables.push(c); });
      scene.add(grp);
      anim.push(t => { const cg = g('LC-SHIP'); grp.position.y = (NT.WY ?? -2.5) - cg / 100 * 4.5 + Math.sin(t * 0.7) * 0.3; grp.position.z = m.z + Math.max(0, g('XI-606') - 0.3) * 1.5; grp.rotation.x = Math.sin(t * 0.5) * 0.004; });
      top = 34;
    }
    // process line from the equipment to the main pipe rack
    if (['col', 'drum', 'furn', 'comp', 'boiler', 'pump', 'mche'].includes(m.t) && Math.abs(m.z - 10) > 6) {
      const y0 = m.t === 'pump' ? 2.2 : 5, ry = 9 + (Math.abs(m.x) % 3) * 0.6, zr = m.z > 10 ? 14 : 6;
      const path = new THREE.CurvePath(); const P = (x, y, z) => new THREE.Vector3(x, y, z);
      [[P(m.x + 3, y0, m.z), P(m.x + 3, ry, m.z)], [P(m.x + 3, ry, m.z), P(m.x + 3, ry, zr)]].forEach(([a, b]) => path.add(new THREE.LineCurve3(a, b)));
      const pp = new THREE.Mesh(new THREE.TubeGeometry(path, 16, 0.45, 8, false), MET(m.t === 'boiler' ? 0xdedede : m.t === 'furn' ? 0x9a8b6a : 0xb7bfc5)); scene.add(pp);
      for (let k = 1; k < Math.abs(zr - m.z) / 12; k++) { const sp = box(0.5, ry, 0.5, MET(0x6b7680)); sp.position.set(m.x + 3, ry / 2, m.z + Math.sign(zr - m.z) * k * 12); scene.add(sp); }
    }
    // alarm beacon
    const bc = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    bc.position.set(m.x, top + 5, m.z); bc.visible = false; scene.add(bc);
    beacons.push({ m, bc });
    if (m.tags && m.tags.length && PL.S.tags[m.tags[0]]) { const c = document.createElement('canvas'); c.width = 300; c.height = 64; const x = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.minFilter = THREE.LinearFilter;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false })); sp.scale.set(300 * 0.00058, 64 * 0.00058, 1); sp.center.set(0.5, 0); sp.renderOrder = 11; sp.position.set(m.x, top + 9, m.z); sp.visible = false; scene.add(sp);
      NT.chips.push({ sp, x, tex, tag: m.tags[0], unit: u?.id || m.unit, hue: u?.hue || '#5b9cff', last: '' }); }
  }

  // ---------- camera ----------
  function applyCam() {
    const asp = cam.aspect || 1.45, P = Math.min(1.42, view.pitch + (asp < 1 ? 0.2 * (1 - asp) + 0.06 : 0)), cp = Math.cos(P), D = view.dist * Math.max(1, (asp < 1 ? 1.0 : 1.45) / asp);
    cam.position.set(view.tx + D * cp * Math.sin(view.yaw), view.ty + D * Math.sin(P), view.tz + D * cp * Math.cos(view.yaw));
    cam.lookAt(view.tx, view.ty, view.tz); if (view.lift) cam.rotateX(view.lift * (asp < 1.4 ? 1.7 : 0.8));
  }
  function flyTo(unitId, k = 1) {
    NT.focus = unitId && PL.U[unitId]?.pad ? unitId : null;
    if (unitId && PL.U[unitId]?.pad) { const p = PL.U[unitId].pad; goal = { tx: p.x, tz: p.z, ty: 0, dist: (Math.max(p.w, p.d) * 1.15 + 30) * k, lift: 0.08, pitch: Math.min(view.pitch, 0.36) }; }
    else if (PL.MAP && PL.MAP.cam) { const ph = host && host.clientWidth < host.clientHeight * 1.05, c = PL.MAP.cam; goal = Object.assign({ ty: 0, lift: 0.06, pitch: 0.3 }, ph ? c.phone || c : c); }
    else { const ph = host && host.clientWidth < host.clientHeight * 1.05; goal = { tx: ph ? -190 : -175, tz: ph ? 128 : 135, ty: 0, dist: ph ? 400 : 470, lift: ph ? 0.035 : 0.06, pitch: ph ? 0.35 : 0.31 }; }
  }
  function bindControls(el) {
    let drag = null;
    el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, b: e.button, moved: 0 }; el.setPointerCapture(e.pointerId); autoSpin = false; });
    el.addEventListener('pointermove', e => {
      if (!drag) { hover(e); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      goal = null;
      if (drag.b === 2 || e.shiftKey) { const s = view.dist / 600; view.tx -= (dx * Math.cos(view.yaw) + dy * Math.sin(view.yaw)) * s; view.tz -= (-dx * Math.sin(view.yaw) + dy * Math.cos(view.yaw)) * s; }
      else { view.yaw -= dx * 0.006; view.pitch = PL.clamp(view.pitch + dy * 0.005, 0.12, 1.45); }
    });
    el.addEventListener('pointerup', e => { if (drag && drag.moved < 5) pick(e); drag = null; });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); goal = null; view.dist = PL.clamp(view.dist * (1 + Math.sign(e.deltaY) * 0.1), 40, 1100); }, { passive: false });
  }
  function hit(e) {
    const r = R.domElement.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(mouse, cam);
    const h = ray.intersectObjects(clickables, false)[0];
    return h && h.object.userData.eq;
  }
  function hover(e) {
    const id = hit(e); R.domElement.style.cursor = id ? 'pointer' : 'grab';
    if (!tip) return;
    if (id) { const q = PL.S.eq[id]; tip.hidden = false; tip.textContent = q.label + (q.tags?.length ? ': ' + q.tags.slice(0, 2).map(t => `${PL.fmt(t)} ${PL.S.tags[t].eu}`).join(' · ') : ''); const r = host.getBoundingClientRect(); tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 10) + 'px'; }
    else tip.hidden = true;
  }
  function pick(e) { const id = hit(e); if (id && onPick) onPick(id); }

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!host || !host.isConnected || !host.offsetWidth) return;
    const t = now / 1000;
    if (autoSpin) { view.yaw += dt * 0.05; if (tour) { tour.t += dt; if (tour.t > (tour.i === 0 ? 11 : 6.5)) { tour.t = 0; tour.i = (tour.i + 1) % (PL.UNITS.length + 1); const u = tour.i ? PL.UNITS[tour.i - 1] : null; tour.cur = u?.id; flyTo(u?.id, 1.25); tour.cb && tour.cb(u); } } }
    if (goal) { for (const k in goal) view[k] += (goal[k] - view[k]) * Math.min(1, dt * 3); }
    anim.forEach(f => f(t));
    const act = new Set();
    for (const a of Object.values(PL.S.alarms)) if (a.active || !a.acked) { if (a.tag) act.add(a.tag); if (a.pump) act.add('P:' + a.pump); act.add('U:' + a.unit); }
    const blink = Math.sin(t * 8) > 0;
    beacons.forEach(({ m, bc }) => { bc.visible = blink && ((m.tags || []).some(x => act.has(x)) || [m.p, m.p2].some(p => p && act.has('P:' + p))); });
    for (const o of PL.S.ops) { const gm = opsMesh[o.id]; if (!gm) continue; gm.position.set(o.x, o.state === 'walking' ? Math.abs(Math.sin(t * 8)) * 0.8 : 0, o.z); gm.userData.l.visible = o.state !== 'idle'; }
    applyCam();
    if (NT.chips) { const now = performance.now(), upd = now - (NT.chipT || 0) > 900; if (upd) NT.chipT = now; for (const ch of NT.chips) { const on = !!NT.focus && !tour && ch.unit === NT.focus; ch.sp.visible = on; if (on && upd) { const t = PL.S.tags[ch.tag], al = Object.values(PL.S.alarms || {}).some(a => a.active && a.tag === ch.tag), txt = `${ch.tag}  ${PL.fmt(ch.tag)} ${t.eu}`; if (txt + al !== ch.last) { ch.last = txt + al; const x = ch.x; x.clearRect(0, 0, 300, 64); x.font = '600 26px IBM Plex Mono, monospace'; const w = Math.min(296, x.measureText(txt).width + 34); x.fillStyle = al ? 'rgba(160,20,20,.92)' : 'rgba(8,14,28,.88)'; x.beginPath(); x.roundRect ? x.roundRect((300 - w) / 2, 6, w, 44, 10) : x.rect((300 - w) / 2, 6, w, 44); x.fill(); x.fillStyle = ch.hue; x.fillRect((300 - w) / 2 + 8, 18, 6, 20); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(txt, (300 - w) / 2 + 22, 29); x.fillStyle = 'rgba(8,14,28,.88)'; x.beginPath(); x.moveTo(140, 50); x.lineTo(160, 50); x.lineTo(150, 60); x.fill(); ch.tex.needsUpdate = true; } } } }
    { cam.updateMatrixWorld(); const pe = cam.projectionMatrix.elements, v = new THREE.Vector3(), HW = host.clientWidth || 1, HH = host.clientHeight || 1, placed = [{ x: 1 - 140 / HW, y: 1 - 54 / HH, w: 250 / HW, h: 104 / HH, k: 0 }];
      const L = ULAB.map(o => { v.copy(o.s.position).project(cam); return { o, x: v.x, y: v.y, z: v.z, w: o.s.scale.x * pe[0], h: o.s.scale.y * pe[5] }; }).sort((a, b) => (b.o.id === tour?.cur) - (a.o.id === tour?.cur) || a.z - b.z);
      for (const q of L) { let k = 0; const cx0 = 0.5 + Math.max(0, q.x + q.w / 2 - 0.93) / q.w - Math.max(0, -0.93 - (q.x - q.w / 2)) / q.w; q.x -= (cx0 - 0.5) * q.w; const hit = () => placed.some(p => Math.abs(p.x - q.x) < (p.w + q.w) / 2 + 0.03 && Math.abs(p.y + p.k * p.h * 1.15 - (q.y + k * q.h * 1.15)) < (p.h + q.h) / 2 + 0.005); while (k < 4 && hit()) k++; q.k = k; q.o.s.visible = k < 4 && q.z < 1 && !(tour && tour.cur && host.clientWidth < 560 && q.o.id !== tour.cur); q.o.s.center.set(cx0, 0.5 - k * 1.15); if (q.o.stem) q.o.stem.forEach(m => m.visible = q.o.s.visible && k === 0); if (k < 4) placed.push(q); }
      if (NT.chips) for (const ch of NT.chips) { if (!ch.sp.visible) continue; v.copy(ch.sp.position).project(cam); const q = { x: v.x, y: v.y, w: ch.sp.scale.x * pe[0], h: ch.sp.scale.y * pe[5] }; if (v.z > 1 || Math.abs(v.x) > 1.05 || v.y > 0.97 || v.y < -1) { ch.sp.visible = false; continue; } let k = 0; const yc = kk => q.y + q.h * (0.5 + kk * 1.05); const hit = () => placed.some(p => Math.abs(p.x - q.x) < (p.w + q.w) / 2 && Math.abs((p.yc ?? (p.y + p.k * p.h * 1.15)) - yc(k)) < (p.h + q.h) / 2); while (k < 5 && hit()) k++; if (k >= 5 || yc(k) + q.h / 2 > 1) { ch.sp.visible = false; continue; } const cx = 0.5 + Math.max(0, q.x + q.w / 2 - 0.99) / q.w - Math.max(0, -0.99 - (q.x - q.w / 2)) / q.w; ch.sp.center.set(cx, -k * 1.05); placed.push({ x: q.x - (cx - 0.5) * q.w, yc: yc(k), w: q.w, h: q.h, k: 0, y: 0 }); } }
    R.render(scene, cam);
  }

  function resize() { if (!host) return; const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize);

  function init() {
    R = new THREE.WebGLRenderer({ antialias: true });
    R.setPixelRatio(Math.min(2, devicePixelRatio));
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.84;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.domElement.className = 'gl';
    cam = new THREE.PerspectiveCamera(36, 1, 1, 4000);
    ray = new THREE.Raycaster(); mouse = new THREE.Vector2();
    build(); NT.env = NT.envBuild(); scene.environment = NT.env; bindControls(R.domElement);
    scene.traverse(o => { if (!o.isMesh) return; const tr = o.material.transparent || o.material.isMeshBasicMaterial; if (o.userData.rs) { o.receiveShadow = true; return; } if (!tr) { o.castShadow = true; o.receiveShadow = true; } }); scene.traverse(o => { const m = o.material; if (o.isMesh && m && m.isMeshStandardMaterial && o !== NT.water && m.metalness < 0.3) m.envMapIntensity = 0.55; });
    requestAnimationFrame(frame);
  }
  function mount(el, opts = {}) {
    if (!R) { try { init(); } catch (e) { console.error(e); el.innerHTML = '<p class="glfail">3D view needs WebGL, which this browser has turned off.</p>'; return; } }
    if (host) ro.unobserve(host);
    host = el; el.appendChild(R.domElement);
    tip = el.querySelector('.tip3d');
    onPick = opts.onPick; autoSpin = !!opts.spin; view.pitch = opts.pitch || 0.62; tour = opts.tour ? { t: 0, i: 0, cb: opts.tour } : null;
    ro.observe(el); resize(); if (NT.on !== !!NT.applied) { NT.applied = NT.on; setNight(NT.on); }
    flyTo(opts.unit);
  }
  function setNight(on) {
    NT.on = on; if (!scene) return; NT.applied = on;
    scene.background = null; scene.environment = on ? null : NT.env; const u = NT.sky.uniforms; u.top.value.setHex(on ? 0x01030c : 0x4d7fb8); u.mid.value.setHex(on ? 0x060d22 : 0x9cbcd8); u.hor.value.setHex(on ? 0x1b2648 : 0xe3dccf); if (NT.mtn) NT.mtn.forEach((m, i) => { m.uniforms.c.value.setHex(on ? [0x0d1630, 0x121d3a][i] : [0xa3b1bf, 0x7d8b80][i]); m.uniforms.h.value.setHex(on ? 0x1a2440 : 0xd6d4cc); }); u.stars.value = on ? 1 : 0; scene.fog.color.setHex(on ? 0x1a2440 : 0xd6d4cc); scene.fog.density = on ? 0.0008 : 0.00042;
    NT.sun.intensity = on ? 0.3 : 2.6; NT.sun.color.setHex(on ? 0x8ea6ff : 0xffe2b8); NT.hemi.intensity = on ? 0.17 : 0.3; NT.hemi.color.setHex(on ? 0x5a70b0 : 0xa8c4e6); NT.glows.forEach(g => g.visible = on);
    if (on && !NT.lamps) { NT.lamps = []; [[-300, 70], [-60, 40], [120, 80], [-160, -80], [190, -60], [240, 130], [-120, 185]].forEach(([x, z]) => { const l = new THREE.PointLight(0xffc27a, 0, 260, 1.4); l.position.set(x, 26, z); scene.add(l); NT.lamps.push(l); }); }
    (NT.lamps || []).forEach(l => l.intensity = on ? 1.6 : 0); NT.win.forEach(m => { m.emissive.setHex(on ? 0xffcf7a : 0x000000).convertSRGBToLinear(); m.emissiveIntensity = on ? 0.9 : 0; });
    R.toneMappingExposure = on ? 1.0 : 0.84; if (NT.land && NT.land.material.color) NT.land.material.color.setHex(on ? 0x5d6a88 : 0xffffff); (NT.padMats || []).forEach((pm, i) => pm.color.setHex(on ? 0x56607c : [0x9d9a92, 0xa6a298, 0x93948f][i]));
  }
  return { mount, flyTo, setNight, isNight: () => NT.on, _v: view, _stop: () => { autoSpin = false; tour = null; goal = null; } };
})();
