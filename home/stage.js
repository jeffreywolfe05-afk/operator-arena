/* Operator Arena home models: lighting, water, fire, steam and the one shared renderer that draws every card. */
(() => {
  const T = THREE, K = window.HomeKit, { Geo, PI, TAU } = K, HMAX = 64;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let R, env, quadCam, blurScene;

  // ---------- shared material ----------
  const HEAD = 'attribute vec3 aCol; attribute vec3 aMR; varying vec3 vCol; varying vec3 vMR;';
  function patch(m, S, vc) {
    m.onBeforeCompile = s => {
      s.uniforms.uH = S.uH; s.uniforms.uB = S.uB;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;' + (vc ? HEAD : '')).replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (vc ? 'vCol = aCol; vMR = aMR;' : ''));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; uniform sampler2D uH; uniform vec4 uB; ${vc ? 'varying vec3 vCol; varying vec3 vMR;' : ''}
        float hh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
        // ambient occlusion from a top-down height map of the whole model
        float occ(vec3 p, vec3 n){ float o = 0.; vec3 q = p + n * .7; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996, d = .7 + float(i) * float(i) * .055; vec2 u = q.xz + vec2(cos(a), sin(a)) * d; float h = texture2D(uH, (u - uB.xy) * uB.zw).r * ${HMAX.toFixed(1)}; o += clamp((h - q.y - .15) / (d * 1.1 + .5), 0., 1.) * (1. - float(i) / 20.); } return clamp(1. - o / 9.2 * 1.25 * smoothstep(-7., -3., q.y), .12, 1.); }`)
        .replace('#include <color_fragment>', vc ? `vec3 wN = inverseTransformDirection(normalize(vNormal), viewMatrix); float gA = vn(vWP * .5), gB = vn(vWP * vec3(1.7, .22, 1.7));
          diffuseColor.rgb *= pow(vCol, vec3(2.2)) * (.86 + .13 * gA + .07 * gB); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .13, .1), (1. - smoothstep(0., 2.2, vWP.y)) * step(-.5, vWP.y) * .16 * gB * step(vMR.z, .1));` : 'vec3 wN = inverseTransformDirection(normalize(vNormal), viewMatrix); diffuseColor.rgb *= .42 + .17 * vn(vWP * .35) + .1 * vn(vWP * 2.6) + .08 * vn(vWP * 9.);')
        .replace('#include <roughnessmap_fragment>', vc ? 'float roughnessFactor = clamp(vMR.y + (gB - .5) * .16 * (1. - abs(wN.y) * .85) + abs(wN.y) * .08, .06, 1.);' : '#include <roughnessmap_fragment>')
        .replace('#include <metalnessmap_fragment>', vc ? 'float metalnessFactor = vMR.x;' : '#include <metalnessmap_fragment>')
        .replace('#include <emissivemap_fragment>', vc ? 'totalEmissiveRadiance += pow(vCol, vec3(2.2)) * vMR.z * 2.4;' : '')
        .replace('#include <aomap_fragment>', 'float ao = occ(vWP, wN); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= mix(1., ao, .85); reflectedLight.directDiffuse *= mix(.72, 1., ao);');
    };
    m.customProgramCacheKey = () => vc ? 'kit' : 'gnd'; return m;
  }
  const FLAT_V = 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

  // ---------- sprites ----------
  let glowTx, puffTx; const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const tex = c => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; };
  const glowT = () => glowTx = glowTx || new T.CanvasTexture(cv(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.12, 'rgba(255,255,255,.55)'); g.addColorStop(.4, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }));
  const puffT = () => puffTx = puffTx || new T.CanvasTexture(cv(128, 128, x => { let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 34, R = 12 + r() * 16, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } }));

  class Stage {
    constructor(o) { // o: {w, d, cx, cz, accent}
      this.o = o; this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, 5, 900); this.up = []; this.g = new Geo(); this.uH = { value: null }; this.uB = { value: new T.Vector4(-o.w / 2, -o.d / 2, 1 / o.w, 1 / o.d) };
      this.km = patch(new T.MeshStandardMaterial({ envMapIntensity: 1 }), this, true);
    }
    mesh(g) { const m = new T.Mesh(g.build(), this.km); m.castShadow = m.receiveShadow = true; return m; }
    // moving part: fn(geo) draws it round its own origin
    part(x, y, z, fn, up) { const g = new Geo(); fn(g); const m = this.mesh(g); m.position.set(x, y, z); this.scene.add(m); if (up) this.up.push(t => up(m, t)); return m; }
    fans(list, sp = 5, c = 'steel') { if (!list.length) return; list.forEach(([x, y, z, r], i) => this.part(x, y, z, g => { g.cyl(0, -.15, 0, r * .16, .4, 'dark', { seg: 8 }); for (let b = 0; b < 5; b++) g.at(0, 0, 0, b * TAU / 5, q => q.at(r * .52, 0, 0, 0, w => w.box(0, 0, 0, r * .9, .07, r * .3, c), .3)); }, (m, t) => { m.rotation.y = t * sp + i; })); }
    // a vehicle that drives along x and shrinks away at the edge of the model; a dark patch stands in for its shadow
    drive(z, x0, x1, sp, off, fn) { const L = Math.abs(x1 - x0), m = this.part(x0, .06, z, q => { fn(q); q.box(0, 0, 0, 5, .03, 2.6, [0x17181a, 0, 1]); }, (m, t) => { const k = ((t * sp + off * L) % L) / L; m.position.x = x0 + (x1 - x0) * k; m.scale.setScalar(Math.max(.01, Math.min(1, Math.min(k, 1 - k) * L / 4))); }); m.rotation.y = x1 > x0 ? 0 : PI; m.castShadow = false; }
    gulls(x, y, z, n = 4, R = 20) { for (let i = 0; i < n; i++) this.part(x, y, z, q => { for (const s of [-1, 1]) { q.quad([0, 0, -.25], [0, 0, .3], [s * 1.4, .5, .1], [s * 1.4, .5, 0], 'white'); q.quad([0, 0, .3], [0, 0, -.25], [s * 1.4, .5, 0], [s * 1.4, .5, .1], 'white'); } q.box(0, -.12, 0, .22, .22, .9, 'white'); }, (m, t) => { const a = t * .2 + i * 1.5, k = R + i * 4; m.position.set(x + Math.cos(a) * k, y + i * 2.4 + Math.sin(t * .7 + i), z + Math.sin(a) * k * .7); m.rotation.y = -a; }).castShadow = false; }
    ground(draw, o = {}) { // draw(ctx) in model units, origin at the centre
      const { w, d } = this.o, W = o.w || w, D = o.d || d, k = Math.min(2048 / W, 16), z = o.z || 0, x0 = o.x || 0; const c = cv(Math.round(W * k), Math.round(D * k), x => { x.setTransform(k, 0, 0, k, W / 2 * k - x0 * k, D / 2 * k - z * k); draw(x); });
      const t = tex(c); t.anisotropy = 8; const m = patch(new T.MeshStandardMaterial({ map: t, roughness: .92 }), this, false), p = new T.Mesh(new T.PlaneGeometry(W, D), m); p.rotation.x = -PI / 2; p.position.set(x0, .02, z); p.receiveShadow = true; this.scene.add(p); return p; }
    // cut block of ground under the site
    block(x, z, w, d, h, kind = 'soil') { const pal = { soil: [['#8f8b82', .07], ['#5d4f40', .2], ['#735f48', .38], ['#5b4a3b', .6], ['#474039', 1]], sand: [['#b9a77f', .12], ['#8d7a5a', .4], ['#6a5a47', .7], ['#4c443c', 1]], grass: [['#5f7a3c', .08], ['#5c4732', .22], ['#7a6246', .45], ['#55483c', 1]] }[kind];
      const mk = L => tex(cv(1024, 128, (x, W, H) => { let y = 0, q = 11; const r = () => (q = q * 16807 % 2147483647) / 2147483647; pal.forEach(([c, e], i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, H); x.lineTo(0, y); for (let k = 0; k <= 64; k++) x.lineTo(k * W / 64, y + (i > 1 ? Math.sin(k * .7 + i * 2) * 4 + r() * 4 : 0)); x.lineTo(W, H); x.fill(); y = e * H; }); for (let i = 0; i < 900; i++) { const Y = 12 + r() * (H - 12); x.fillStyle = r() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,240,215,.13)'; x.beginPath(); x.ellipse(r() * W, Y, 1 + r() * 5, 1 + r() * 2.4, 0, 0, 7); x.fill(); } }));
      const sm = patch(new T.MeshStandardMaterial({ map: mk(w), roughness: 1 }), this, false), b = new T.Mesh(new T.BoxGeometry(w, h, d), sm); b.position.set(x, -h / 2, z); b.castShadow = b.receiveShadow = true; this.scene.add(b); return b; }
    base(y, h = 2.4) { const { w, d, accent } = this.o, g = new Geo(); g.box(0, y - h, 0, w + 3, h, d + 3, [0x161c26, .7, .34]); g.box(0, y - h - .8, 0, w + 1, .8, d + 1, 'black'); const a = [new T.Color(accent).multiplyScalar(.62).getHex(), 0, 1, .42], Y = y - h * .55; for (const s of [-1, 1]) { g.box(0, Y, s * (d / 2 + 1.5), w + 3.08, .5, .08, a); g.box(s * (w / 2 + 1.5), Y, 0, .08, .5, d + 3.08, a); } this.scene.add(this.mesh(g)); }
    // block of see-through water with a moving surface
    water(x, z, w, d, y, h, o = {}) {
      const u = { t: { value: 0 }, deep: { value: new T.Color(o.deep || 0x0b3a56) }, shal: { value: new T.Color(o.shal || 0x2f8fa6) }, L: { value: new T.Vector3(-.55, .62, .5).normalize() }, amp: { value: o.amp ?? 1 }, a: { value: o.a ?? .8 }, sm: { value: null }, uH: this.uH, uB: this.uB, wk: { value: new T.Vector4(...(o.hull || [0, 0, 0, 0])) } };
      const f = `uniform float t, amp, a; uniform vec3 deep, shal, L; uniform vec4 wk; uniform sampler2D uH; uniform vec4 uB; varying vec2 vU; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        float wv(vec2 p){ return n(p * .28 + vec2(t * .22, t * .1)) * 1.5 + n(p * .7 - vec2(t * .3, -t * .22)) * .7 + n(p * 1.7 + vec2(-t * .5, t * .4)) * .3; }`;
      const top = new T.Mesh(new T.PlaneGeometry(w, d), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: FLAT_V, fragmentShader: f + `void main(){ vec2 p = vW.xz; float e = .12, c = wv(p); vec3 N = normalize(vec3((c - wv(p + vec2(e, 0.))) / e * .16 * amp, 1., (c - wv(p + vec2(0., e))) / e * .16 * amp)); vec3 V = normalize(cameraPosition - vW); float F = .03 + .97 * pow(1. - max(dot(N, V), 0.), 4.); vec3 r = reflect(-V, N); vec3 sky = mix(vec3(.62, .56, .5), vec3(.16, .3, .5), clamp(r.y * 1.5, 0., 1.)); float sp = pow(max(dot(r, L), 0.), 220.) * 3.5 + pow(max(dot(r, L), 0.), 24.) * .18;
          float tall = 0.; for (int i = 1; i < 7; i++) { vec2 q = p + vec2(r.x, r.z) * float(i) * 2.2; float hq = texture2D(uH, (q - uB.xy) * uB.zw).r * ${HMAX.toFixed(1)}; tall = max(tall, step(vW.y + r.y * float(i) * 2.2 + .5, hq) * (1. - float(i) / 8.)); }
          vec3 b = mix(deep, shal, clamp(c * .42 + .05, 0., 1.) * .55); vec3 col = mix(b, sky * (1. - tall * .75), F * .9) + sp * vec3(1., .88, .7) * (1. - tall);
          float fo = 0.; if (wk.z > 0.) { vec2 q = (p - wk.xy) / wk.zw; float hw = wk.w * (q.x > .5 ? 1. - pow(clamp((q.x - .5) / .5, 0., 1.), 1.9) : 1. - .5 * pow(clamp((-q.x - .72) / .28, 0., 1.), 2.)); float dz = max(abs(p.y - wk.y) - hw, (abs(q.x) - 1.) * wk.z); fo = (1. - smoothstep(0., 1.5, dz)) * (.3 + .9 * n(p * 1.3 + t * .5)); } float cr = smoothstep(1.98, 2.35, c) * .4 * amp; col += (fo * .55 + cr * .5) * vec3(.9, .96, 1.);
          gl_FragColor = vec4(pow(col, vec3(1. / 2.2)), clamp(a + F * .3 + fo, 0., 1.)); }` }));
      top.rotation.x = -PI / 2; top.position.set(x, y, z); top.renderOrder = 3; this.scene.add(top);
      const side = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: Object.assign({ y0: { value: y }, hh: { value: h } }, u), vertexShader: FLAT_V, fragmentShader: f + `uniform float y0, hh; void main(){ float k = clamp((y0 - vW.y) / hh, 0., 1.); vec2 p = vec2(vW.x + vW.z, vW.y); float ray = n(vec2(p.x * .22 + p.y * .1 + t * .06, 1.)) * (1. - k); vec3 col = mix(shal * 1.05, deep * .55, pow(k, .7)) + ray * .13 * vec3(.6, .95, 1.); float edge = 1. - smoothstep(0., .22, y0 - vW.y - (n(vec2(p.x * .5 + t * .4, 3.)) - .5) * .25 * amp); col += edge * .45; gl_FragColor = vec4(pow(col, vec3(1. / 2.2)), mix(${(o.sa ?? .5).toFixed(2)}, ${(o.sb ?? .82).toFixed(2)}, k) + edge * .3); }` });
      const mk = (W, X, Z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(W, h), side); m.position.set(X, y - h / 2, Z); m.rotation.y = ry; m.renderOrder = 4; this.scene.add(m); };
      (o.sides || 'fblr').split('').forEach(s => s === 'f' ? mk(w, x, z + d / 2, 0) : s === 'b' ? mk(w, x, z - d / 2, PI) : s === 'l' ? mk(d, x - w / 2, z, -PI / 2) : mk(d, x + w / 2, z, PI / 2));
      this.up.push(t => { u.t.value = t; }); return top; }
    flame(x, y, z, s = 5, lean = .35) { const u = { t: { value: 0 } }; const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: u, vertexShader: FLAT_V, fragmentShader: `uniform float t; varying vec2 vU; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        void main(){ vec2 p = vU; float w = n(vec2(p.x * 3., p.y * 3. - t * 3.2)) * .6 + n(vec2(p.x * 7., p.y * 6. - t * 5.5)) * .4; float cx = .5 + ${lean.toFixed(2)} * p.y * p.y + (w - .5) * .34 * p.y; float wd = .17 * pow(p.y + .02, .35) * (1. - p.y) * 1.9 + .012; float d = abs(p.x - cx) / wd; float f = (1. - smoothstep(.2, 1., d)) * (1. - smoothstep(.55, .98, p.y + (w - .5) * .5)); vec3 c = mix(vec3(1., .28, .04), vec3(1., .86, .5), smoothstep(.25, .95, f * (1.1 - p.y * .7))); gl_FragColor = vec4(c * f * 1.5, f); }` })); m.scale.set(s, s * 1.5, 1); m.renderOrder = 8; m.position.set(x, y + s * .74, z); this.scene.add(m); this.up.push((t, c) => { u.t.value = t; m.rotation.y = Math.atan2(c.position.x - x, c.position.z - z); }); this.g.lamps.push([x, y + s * .4, z, s * 4.4, 0xff8a3a]); }
    steam(x, y, z, o = {}) { const n = o.n || 9, S = []; for (let i = 0; i < n; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puffT(), color: o.c || 0xe9eef5, transparent: true, depthWrite: false, opacity: 0, rotation: i * 1.7 })); s.renderOrder = 7; this.scene.add(s); S.push(s); } const r = o.r || 5, H = o.h || 26, D = o.drift || [9, -3]; this.up.push(t => S.forEach((s, i) => { const k = (t * (o.sp || .045) + i / n) % 1; s.position.set(x + D[0] * k * k + Math.sin(i * 5) * r * .2, y + H * Math.pow(k, .85), z + D[1] * k * k); s.scale.setScalar(r * (1.1 + 2.1 * k)); s.material.opacity = (o.a || .6) * Math.min(1, k * 7) * Math.pow(1 - k, 1.3); s.material.rotation = i * 1.7 + t * .05; })); }
    finish(v) { // v: view {yaw, pitch, dist, t:[x,y,z]}
      this.v = v; const { w, d, accent } = this.o, L = this.g.lamps; this.scene.add(this.mesh(this.g)); this.g = null;
      const key = new T.DirectionalLight(0xffd6a2, 3.4); key.position.set(-78, 84, 62); key.target.position.set(0, 0, 0); key.castShadow = true; key.shadow.mapSize.setScalar(2048); const s = Math.hypot(w, d) / 2 + 3; Object.assign(key.shadow.camera, { left: -s, right: s, top: s * .86, bottom: -s * .86, near: 10, far: 300 }); key.shadow.bias = -.0005; key.shadow.normalBias = .12; key.shadow.radius = 2.2; this.key = key;
      const rim = new T.DirectionalLight(new T.Color(accent).lerp(new T.Color(0x9cc4ff), .6), 1.5); rim.position.set(70, 40, -90); const fill = new T.DirectionalLight(0xa9c8ff, .42); fill.position.set(80, 50, 80); this.scene.add(key, key.target, rim, fill, new T.HemisphereLight(0xa9c6ee, 0x6b5a48, .3)); this.scene.environment = env;
      if (L.length) { const g = new T.BufferGeometry(), p = [], c = [], z = []; L.forEach(l => { p.push(l[0], l[1], l[2]); const k = new T.Color(l[4]); c.push(k.r, k.g, k.b); z.push(l[3]); }); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('col', new T.Float32BufferAttribute(c, 3)); g.setAttribute('sz', new T.Float32BufferAttribute(z, 1)); this.pu = { m: { value: glowT() }, k: { value: 1 } }; const q = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: this.pu, vertexShader: 'attribute vec3 col; attribute float sz; varying vec3 vC; uniform float k; void main(){ vC = col; vec4 m = modelViewMatrix * vec4(position, 1.); m.z += 1.; gl_Position = projectionMatrix * m; gl_PointSize = sz * k / -m.z; }', fragmentShader: 'uniform sampler2D m; varying vec3 vC; void main(){ gl_FragColor = vec4(vC, texture2D(m, gl_PointCoord).a * .75); }' })); q.renderOrder = 9; q.frustumCulled = false; this.scene.add(q); }
      this.heightMap(); this.dirty = true; return this; }
    heightMap() { const { w, d } = this.o, rt = new T.WebGLRenderTarget(1024, Math.round(1024 * d / w), { minFilter: T.LinearFilter, magFilter: T.LinearFilter }), c = new T.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, 200); c.position.set(0, 120, 0); c.up.set(0, 0, 1); c.lookAt(0, 0, 0);
      const m = new T.ShaderMaterial({ vertexShader: 'varying float y; void main(){ vec4 w = modelMatrix * vec4(position, 1.); y = w.y; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying float y; void main(){ gl_FragColor = vec4(vec3(clamp(y / ${HMAX.toFixed(1)}, 0., 1.)), 1.); }` });
      // the camera looks down with +z up on its screen, so flip x to keep texture axes equal to world axes
      c.projectionMatrix.elements[0] *= -1; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); m.side = T.DoubleSide; const hid = []; this.scene.traverse(o => { if ((o.isMesh && o.material !== this.km) || o.isSprite || o.isPoints) { if (o.visible) { o.visible = false; hid.push(o); } } }); const e = this.scene.environment; this.scene.overrideMaterial = m; this.scene.environment = null; const cc = new T.Color(); R.getClearColor(cc); const ca = R.getClearAlpha(); R.setClearColor(0, 1); R.setRenderTarget(rt); R.clear(); R.render(this.scene, c); R.setRenderTarget(null); R.setClearColor(cc, ca); this.scene.overrideMaterial = null; this.scene.environment = e; hid.forEach(o => { o.visible = true; }); this.uH.value = rt.texture; m.dispose(); }
    place(asp) { const v = this.v, c = this.cam; c.aspect = asp; const P = Math.min(1.25, Math.max(.1, v.pitch + this.dp)), Y = v.yaw + this.dy, D = v.dist * Math.max(1, 1.62 / asp); c.position.set(v.t[0] + D * Math.cos(P) * Math.sin(Y), v.t[1] + D * Math.sin(P), v.t[2] + D * Math.cos(P) * Math.cos(Y)); c.lookAt(...v.t); c.near = Math.max(5, D - 130); c.far = D + 170; c.updateProjectionMatrix(); }
    draw(t, w, h) { this.place(w / h); this.up.forEach(f => f(t, this.cam)); if (this.pu) this.pu.k.value = h / (2 * Math.tan(this.cam.fov * PI / 360)); if (this.dirty) { R.shadowMap.needsUpdate = true; this.dirty = false; } R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.setScissorTest(true); R.clear(); R.render(this.scene, this.cam); }
    sleep() { if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; this.dirty = true; } }
  }
  Stage.prototype.dy = 0; Stage.prototype.dp = 0;

  function initR() {
    R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); R.setPixelRatio(1); R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = .74; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.setClearColor(0, 0); R.autoClear = false;
    const s = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.MeshBasicMaterial({ side: T.BackSide, map: tex(cv(8, 256, x => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#4d78ad'); g.addColorStop(.36, '#a8c0d6'); g.addColorStop(.49, '#f3dcc0'); g.addColorStop(.52, '#6b6058'); g.addColorStop(1, '#2b2826'); x.fillStyle = g; x.fillRect(0, 0, 8, 256); })) })); s.add(m);
    const pl = (x, y, z, w, h, c) => { const q = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide })); q.position.set(x, y, z); q.lookAt(0, 0, 0); s.add(q); }; pl(-30, 26, 22, 20, 12, [5, 4.2, 3.2]); pl(34, 14, -24, 26, 5, [1.6, 2.2, 3]); pl(20, 30, 26, 10, 10, [1.6, 1.8, 2.1]);
    const pm = new T.PMREMGenerator(R); env = pm.fromScene(s, .015).texture; pm.dispose();
  }

  // ---------- cards ----------
  const cards = []; let lost = false, building = false;
  function setup(el, i) {
    if (el.id !== 'heroPic' && matchMedia('(max-width:700px)').matches) return; // on a phone the cards are short rows with a still
    const hero = el.id === 'heroPic', id = hero ? el.dataset.id || 'portline' : el.closest('[data-map]').dataset.map, c = document.createElement('canvas'); c.className = 'live3d'; c.setAttribute('aria-hidden', 'true'); el.appendChild(c); const hint = document.createElement('span'); hint.className = 'turn'; hint.textContent = 'Drag to turn'; el.appendChild(hint);
    const k = { id, el, c, hero, x: c.getContext('2d'), st: null, near: false, vis: false, vy: 0, dy: 0, dp: 0, i, t0: null }; cards.push(k);
    let d = null; const link = el.closest('a'); if (link) link.draggable = false;
    if (hero) el.addEventListener('plant', e => { if (e.detail === k.id) return; k.id = e.detail; el.classList.remove('on'); const im = el.querySelector('img'); k.swap = performance.now() + 330; setTimeout(() => { im.src = `assets/${k.id}.jpg`; }, 300); });
    el.addEventListener('pointerdown', e => { if (!k.st || e.button) return; d = { x: e.clientX, y: e.clientY, m: 0, id: e.pointerId }; });
    addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.m += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY; if (d.m > 5) { k.touched = true; el.classList.add('used'); k.dy -= dx * .009; k.vy = -dx * .009; if (e.pointerType === 'mouse') k.dp = Math.max(-.35, Math.min(.7, k.dp + dy * .005)); k.need = true; } });
    const end = e => { if (d && e.pointerId === d.id) { k.drag = d.m > 5; d = null; setTimeout(() => { k.drag = false; }, 60); } }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
    if (link) { link.addEventListener('click', e => { if (k.drag) e.preventDefault(); }); link.addEventListener('dragstart', e => e.preventDefault()); }
  }
  const io = window.IntersectionObserver && new IntersectionObserver(es => es.forEach(e => { const k = cards.find(q => q.el === e.target); k.near = e.isIntersecting; if (!k.near && k.st && !cards.some(q => q !== k && q.near && q.st === k.st)) k.st.sleep(); }), { rootMargin: '260px' });
  const stages = {}; // one model per plant, shared by the top of the page and its card
  const nextBuild = () => { if (building || lost) return; const now = performance.now(); for (const k of cards) if (k.hero && k.swap && now > k.swap) { k.swap = 0; k.st = null; k.on = false; k.bad = false; k.t0 = null; k.touched = false; k.vy = 0; k.dp = 0; } const k = cards.filter(q => q.near && !q.st && !q.bad).sort((a, b) => a.i - b.i)[0]; if (!k) return; building = true; setTimeout(() => { try { if (!R) { initR(); R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; cards.forEach(q => q.el.classList.remove('on')); }); } k.st = stages[k.id] = stages[k.id] || window.HomeScenes[k.id](Stage); } catch (e) { console.error('home model', k.id, e); k.bad = true; } building = false; }, 30); };
  // slow devices: first draw fewer pixels, then stop the idle motion and only redraw while someone turns a model
  let last = 0, slow = 0, level = 0;
  function loop(now) {
    requestAnimationFrame(loop); if (lost || document.hidden || now - last < 30) return; const gap = now - last; last = now; nextBuild(); const t = now / 1000;
    if (!building && gap < 2000) { slow = slow * .94 + (gap > 75 ? 1 : 0) * .06; if (slow > .7 && level < 2) { level++; slow = 0; } }
    for (const k of cards) { if (!k.st || !k.near || k.swap) continue; const r = k.el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || !r.width) continue;
      if ((still || level > 1) && k.t0 && !k.need) continue; k.need = false;
      const pr = level ? 1 : Math.min(2, Math.max(1.5, devicePixelRatio || 1)), w = Math.round(r.width * pr), h = Math.round(r.height * pr); if (k.c.width !== w || k.c.height !== h) { k.c.width = w; k.c.height = h; }
      if (!k.t0) k.t0 = t; if (!still && level < 2) { if (k.touched) { k.dy += k.vy; k.vy *= .93; } else k.dy = Math.sin((t - k.t0) * .16) * .42 - (k.hero ? .5 * Math.pow(1 - Math.min(1, (t - k.t0) / 1.4), 3) : 0); }
      k.st.dy = k.dy; k.st.dp = k.dp;
      paint(k.st, t, w, h, k.x); if (!k.on) { k.on = true; k.el.classList.add('on'); } }
  }
  function paint(st, t, w, h, x) { const e = R.domElement; if (e.width < w || e.height < h) R.setSize(Math.max(e.width, w), Math.max(e.height, h), false); st.draw(t, w, h); x.clearRect(0, 0, w, h); x.drawImage(e, 0, e.height - h, w, h, 0, 0, w, h); }
  window.HomeStage = { Stage, cards, shot(id, w, h, t = 3, o = {}) { // used to make the still pictures
    if (!R) initR(); const st = this[id] = this[id] || window.HomeScenes[id](Stage); st.dy = o.dy || 0; st.dp = o.dp || 0; const v = st.v; if (o.v) st.v = Object.assign({}, v, o.v); const c = document.createElement('canvas'); c.width = w; c.height = h; paint(st, t, w, h, c.getContext('2d')); st.v = v; return c; }, info: () => R.info.render };
  if (!window.HOME_NO_AUTO && window.THREE) { document.querySelectorAll('[data-map] .pic').forEach(setup); if (io) cards.forEach(k => io.observe(k.el)); else cards.forEach(k => { k.near = true; }); requestAnimationFrame(loop); }
})();
