/* Operator Arena: shape helpers for the plants' own library models (nuc, h2, off, nh3, chem).
   Many small shapes become one mesh, vessel walls show their cut face when Cut open is on. */
window.ModelTools = H => {
  const { T, PI, m, C, lin, at, cyl, box, sph, tor, head, pipe, helix, make } = H;
  const _ = m(0xffffff);
  const ST = () => m(C.steel, { metalness: 0.8, roughness: 0.28 }), SS = () => m(0xd3dae0, { metalness: 0.7, roughness: 0.3 }), DK = () => m(C.dark, { metalness: 0.5, roughness: 0.5 });
  const PT = (c, o = {}) => m(c, Object.assign({ metalness: 0.35, roughness: 0.45 }, o)), CONC = () => m(0xb7b2a8, { roughness: 0.95, metalness: 0 }), BOLT = () => m(0x9aa3ab, { metalness: 0.85, roughness: 0.35 });
  const CUT = () => m(0xd9925e, { roughness: 0.6, metalness: 0.1 }), CUTC = () => m(0xd8d2c4, { roughness: 1, metalness: 0 }), WAT = (o = 0.3) => m(0x4aa3ff, { transparent: true, opacity: o, roughness: 0.15, metalness: 0, depthWrite: false });
  // the outermost points of a fused mesh, not drawn: they give the frame, the label and the selection box their size
  const DIR = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) DIR.push([x, y, z]);
  const hull = pts => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); const h = new T.Mesh(g, new T.MeshBasicMaterial({ visible: false })); h.raycast = () => {}; return h; };
  const reach = (x0, y0, z0, x1, y1, z1) => hull([x0, y0, z0, x1, y1, z1, x0, y1, z1, x1, y0, z0, x0, y0, z1, x1, y1, z0]);
  // many small shapes in one material become one mesh, which keeps a phone fast
  const fuse = (list, mt) => {
    const gs = []; let n = 0; list.forEach(o => { o.updateMatrixWorld(true); o.traverse(q => { if (!q.isMesh) return; const g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone(); g.applyMatrix4(q.matrixWorld); gs.push(g); n += g.attributes.position.count; }); });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let k = 0; gs.forEach(g => { P.set(g.attributes.position.array, k); N.set(g.attributes.normal.array, k); k += g.attributes.position.count * 3; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); const o = new T.Mesh(g, mt); o.castShadow = o.receiveShadow = true;
    const best = DIR.map(() => -1e9), idx = DIR.map(() => 0); for (let i = 0; i < P.length; i += 3) for (let d = 0; d < DIR.length; d++) { const v = P[i] * DIR[d][0] + P[i + 1] * DIR[d][1] + P[i + 2] * DIR[d][2]; if (v > best[d]) { best[d] = v; idx[d] = i; } }
    const hp = []; idx.forEach(i => hp.push(P[i], P[i + 1], P[i + 2])); while (hp.length % 9) hp.push(P[idx[0]], P[idx[0] + 1], P[idx[0] + 2]); o.add(hull(hp)); return o; };
  const put = (q, mt, ...o) => { const f = fuse(o.flat(9), mt); q.add(f); return f; };
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat().filter(Boolean);
  const arc = (rx, ry, cy, a0, a1, n = 14) => rep(n + 1, i => { const a = a0 + (a1 - a0) * i / n; return [[Math.abs(Math.cos(a) * rx) < 1e-6 ? 0 : Math.cos(a) * rx, cy + Math.sin(a) * ry]]; });
  // a turned shape from a closed outline [radius, height]; sharp corners stay sharp
  const turn = (pts, seg = 56, ts = 0, tl = 2 * PI) => { const q = [...pts, pts[0]], v = []; q.forEach((p, i) => { const a = q[i - 1] || q[q.length - 2], b = q[i + 1] || q[1], d = Math.abs(Math.atan2(p[1] - a[1], p[0] - a[0]) - Math.atan2(b[1] - p[1], b[0] - p[0])); v.push(new T.Vector2(p[0], p[1])); if (Math.min(d, 2 * PI - d) > 0.5) v.push(new T.Vector2(p[0], p[1])); }); return new T.Mesh(new T.LatheGeometry(v, seg, ts, tl), _); };
  const flat = (pts, z = -0.006) => at(new T.Mesh(new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])))), _), 0, 0, z);
  // a wall with thickness: turned, with its cut face drawn inside the metal, where only Cut open brings it to light
  const wall = (q, pts, mt, o = {}) => { const ax = o.ax || 'y', x = o.x || 0, y = o.y || 0, g = [turn(pts, o.seg)], f = o.face === 0 ? [] : [flat(pts), flat(pts.map(p => [-p[0], p[1]]))]; for (const s of [...g, ...f]) { if (ax === 'x') s.rotation.z = -PI / 2; s.position.x += x; s.position.y += y; } put(q, mt, g); if (f.length) put(q, o.cf || CUT(), f); };
  const bolts = (ax, R, n, r, len, x, y, z, seg = 6) => rep(n, i => { const a = (i + 0.5) / n * 2 * PI, u = Math.cos(a) * R, v = Math.sin(a) * R; return cyl(ax, r, r, len, _, ...(ax === 'x' ? [x, y + u, z + v] : ax === 'y' ? [x + u, y, z + v] : [x + u, y + v, z]), { seg }); });
  const ring = (n, R, f, a0 = 0) => rep(n, i => { const a = a0 + i / n * 2 * PI; return f(Math.cos(a) * R, Math.sin(a) * R, a, i); });
  const c = (ax, r, len, x, y, z, seg = 20, o = {}) => cyl(ax, r, o.r2 == null ? r : o.r2, len, _, x, y, z, Object.assign({ seg }, o));
  const b = (w, h, d, x, y, z, ry = 0, rz = 0, rx = 0) => { const o = box(w, h, d, _, x, y, z); o.rotation.set(rx, ry, rz); return o; };
  const fl = (ax, r, x, y, z, t = 0.2) => c(ax, r, t, x, y, z, 32);
  const pp = (pts, r) => pipe(pts, r, _);
  const grid = (p, R, f, off = 0.5) => { const o = [], n = Math.ceil(R / p) + 1; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const x = (i + off) * p, z = (j + off) * p; if (Math.hypot(x, z) <= R) { const v = f(x, z, i, j); if (v) o.push(v); } } return o.flat(); };
  // bubbles that grow on their way, clouds that spread
  const grow = (k, fw, f) => k.anims.push(() => { for (const q of fw.ps) q.scale.setScalar(f(q.position)); });
  return { _, ST, SS, DK, PT, CONC, BOLT, CUT, CUTC, WAT, hull, reach, fuse, put, rep, arc, turn, flat, wall, bolts, ring, c, b, fl, pp, grid, grow };
};
