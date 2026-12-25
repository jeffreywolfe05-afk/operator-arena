/* Operator Arena home models: Cape Harrow Nuclear. The reactor building and its basement are sliced by the front edge of the model,
   the turbine hall has its roof rolled back, and the river feeds the cooling towers. */
(() => {
  const { PI, TAU, Geo } = HomeKit, GP = HomePaint;

  // ================= CAPE HARROW NUCLEAR =================
  HomeScenes.nuc = Stage => {
    const S = new Stage({ w: 128, d: 84, accent: 0x8c97ff }), g = S.g, WY = -2.2, BD = 9.6;
    // colours of the cut-away rooms: a little light of their own, because the sun only reaches the first metres
    const CUT = [0xc9c2b6, 0, .85, .04], ROOM = [0xc6ccd4, 0, .85, .07], CONT = [0xa9adba, 0, .8, .05], FLR = [0x8d949e, 0, .8, .05], PER = [0x7e8aec, .05, .5, .03], PERL = [0xb4bcf4, .05, .5], STL = [0xcdd4dc, .25, .4, .05], STM = [0xf0a23c, .1, .45, .08], FWT = [0x4bb584, .1, .45, .07], CWP = [0x3f8a74, .1, .5], RCW = [0x5f9be0, .1, .45, .08], YL = [0xf0b323, .05, .48, .08], RD = [0xd0432f, .05, .5, .1], BLK = [0x2a3038, .2, .6];

    // ---------- ground: land round the reactor building and the river bend ----------
    const paint = x => {
      GP.grass(x, 0, 0, 128, 84, '#6c8746'); GP.slabs(x, -20, 4, 88, 40, 5, '#aea99e'); GP.slabs(x, -43, -26, 38, 26, 4, '#a39f96'); GP.slabs(x, 35, -25, 57, 28, 5, '#b2ada1'); GP.slabs(x, 41, 7, 45, 29, 5, '#b0aba0');
      GP.road(x, -64, 9.4, -17, 9.4, 4.6); GP.road(x, -17, -42, -17, 24.6, 4.6); GP.road(x, -17, 22.6, 64, 22.6, 4.4); GP.road(x, -17, -9.4, 64, -9.4, 4.4); GP.road(x, -58, 9.4, -58, 42, 4);
      GP.hatch(x, -17, 18.6, 4.2, .9);
    };
    for (const [w, d, x, z] of [[128, 54.2, 0, -14.9], [14, 29.8, -57, 27.1], [7.8, 29.8, -16.1, 27.1], [76.2, 13, 25.9, 18.7]]) S.ground(paint, { w, d, x, z });
    { const slab = (x, z, w, d, k) => { const b = S.block(x, z, w, d, BD, 'grass'); b.material.map.repeat.set(k, 1); return b; };
      slab(0, -14.9, 128, 54.2, 1); slab(-57, 27.1, 14, 29.8, .2); slab(-16.1, 27.1, 7.8, 29.8, .12); slab(25.9, 18.7, 76.2, 13, .6); const b = S.block(25.9, 33.6, 76.2, 16.8, 1.8, 'sand'); b.position.y = -BD + .9; }
    S.base(-BD); S.water(25.9, 33.6, 76.2, 16.8, WY, BD - 1.8 + WY, { sides: 'fr', deep: 0x0b3a56, shal: 0x2f93a8, amp: .8 });

    // ---------- reactor building, cut along the middle of the vessel ----------
    const X = -35, ZC = 41.95, W = 30, BZ = 14, ZW = 30.4, TOP = 32, OP = 23.4;
    // half of a round shell, seen from the cut side. pts: [outer r, outer y, inner r, inner y] from the bottom up
    const shell = (pts, mo, mi, mc, seg = 44) => { g.lathe(X, 0, ZC, pts.map(p => [p[0], p[1]]), mo, seg, PI, TAU); g.lathe(X, 0, ZC, pts.slice().reverse().map(p => [p[2], p[3]]), mi, seg, PI, TAU);
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; g.quad([X + a[2], a[3], ZC], [X + a[0], a[1], ZC], [X + b[0], b[1], ZC], [X + b[2], b[3], ZC], mc); g.quad([X - a[0], a[1], ZC], [X - a[2], a[3], ZC], [X - b[2], b[3], ZC], [X - b[0], b[1], ZC], mc); } };
    const roC = y => y < 1 ? 10.2 : y < 16.5 ? 9.8 - (y - 1) / 15.5 * 3.6 : 6.2; // outer radius of the containment
    g.box(X, -BD, (BZ + 42) / 2, W, 1.5, 42 - BZ - .06, CUT); // base mat
    g.box(X, -8.1, ZW - .4, W - 1.4, OP + 8.1, .8, ROOM); // back wall of the rooms
    for (const s of [-1, 1]) { // side walls: heavy concrete below, cladding above
      g.box(X + s * (W / 2 - .55), -8.1, (BZ + 42) / 2, 1.1, OP + 8.1, 42 - BZ - .06, CUT); g.box(X + s * (W / 2 - .3), OP, (BZ + 42) / 2, .6, TOP - OP, 42 - BZ - .06, 'insW');
      g.box(X + s * (W / 2 + .06), OP + 5.6, (BZ + 42) / 2, .1, 1.7, 42 - BZ, PER); g.box(X + s * (W / 2 + .06), OP + 3.7, (BZ + 42) / 2, .1, 1, 42 - BZ, PERL); g.box(X + s * (W / 2 + .05), OP - .4, (BZ + 42) / 2, .4, .6, 42 - BZ, 'steel');
      for (let i = 0; i <= 18; i++) g.box(X + s * (W / 2 + .03), OP, BZ + .2 + i * 1.535, .12, TOP - OP, .14, 'cream');
      for (let y = 3.9; y < OP - 1; y += 3.9) g.box(X + s * (W / 2 + .02), y, (BZ + 42) / 2, .08, .14, 42 - BZ, 'concD'); for (let z = 20; z < 42; z += 5.6) g.box(X + s * (W / 2 + .02), .1, z, .08, OP - .5, .14, 'concD');
    }
    g.box(X, 0, BZ + .5, W, OP, 1, 'concL'); g.box(X, OP, BZ + .3, W, TOP - OP, .6, 'insW'); g.box(X, OP + 5.6, BZ - .06, W, 1.7, .1, PER); g.box(X, OP + 3.7, BZ - .06, W, 1, .1, PERL); for (let i = 0; i <= 20; i++) g.box(X - W / 2 + i * 1.5, OP, BZ - .03, .14, TOP - OP, .12, 'cream'); for (let y = 3.9; y < OP; y += 3.9) g.box(X, y, BZ - .02, W, .14, .08, 'concD');
    // roof: solid at the back, open steel in front
    g.box(X, TOP, BZ + 6.4, W + .8, .5, 13.4, 'roof'); for (let i = 0; i < 10; i++) g.box(X - 13.5 + i * 3, TOP + .5, BZ + 6.4, .16, .14, 13, 'steel'); for (const q of [-8, 1, 9]) { g.box(X + q, TOP + .5, BZ + 6, 3.4, 1.5, 3, 'steel'); g.cyl(X + q, TOP + 2, BZ + 6, 1, .3, 'black'); }
    for (const z of [BZ + 13.2, 34.6, 41.6]) { g.truss([X - W / 2 + .3, TOP - .5, z], [X + W / 2 - .3, TOP - .5, z], .5, 1.3, 12, 'white', .24); for (const s of [-1, 1]) g.box(X + s * (W / 2 - .9), OP, z, .5, TOP - OP, .5, 'white'); } for (const q of [-7.4, 0, 7.4]) g.box(X + q, TOP - .1, 35, .3, .3, 14, 'white'); for (const s of [-1, 1]) g.box(X + s * (W / 2 - .3), TOP, 35, .6, .3, 14, 'steel');
    // containment and pool chamber
    { const p = [[10.2, -8.1, 9, -8.1], [10.2, 0, 9, 0]]; shell(p, CONT, [0x6f86c9, 0, .5, .12], CUT); shell([[9.8, 1, 8.6, 1], [6.2, 16.5, 5, 16.5], [6.2, OP - 1.2, 5, OP - 1.2]], CONT, CONT, CUT); for (let y = 3; y < 16; y += 2.6) { const r = roC(y) - 1.2; g.lathe(X, y, ZC, [[r, .12], [r - .08, .12], [r - .08, 0]], 'steel', 40, PI, TAU); } }
    { const n = 9, R = 10.2; for (let i = 0; i < n; i++) { const a = i / n * R, b = (i + 1) / n * R, w = Math.sqrt(R * R - a * a); g.box(X, 0, ZC - (a + b) / 2, w * 2, 1, b - a + .001, i ? FLR : CUT); } } // floor between dry space and pool
    // drywell head
    { const p = []; for (let i = 0; i <= 7; i++) { const a = i / 7 * PI / 2; p.push([Math.max(.01, 5 * Math.cos(a)), 18.6 + 2.9 * Math.sin(a), Math.max(0, 4.75 * Math.cos(a)), 18.6 + 2.65 * Math.sin(a)]); } shell(p, YL, [0xd8a93a, .1, .5, .08], [0xffc83a, 0, .5, .16]); g.lathe(X, 18.2, ZC, [[5, 0], [5.5, 0], [5.5, .5], [5, .5]], 'dark', 40, PI, TAU); for (const s of [-1, 1]) g.box(X + s * 5.2, 18.2, ZC, .6, .5, .1, 'dark'); }
    // pool with vent pipes
    S.water(X, ZC - 4.5, 17.9, 9, -3.3, 4.8, { sides: 'f', deep: 0x16329c, shal: 0x4d8dff, amp: .35, a: .82, sa: .62, sb: .86 });
    for (let i = 0; i < 9; i++) { const a = PI + (i + .5) / 9 * PI, r = 6.9; g.cyl(X + Math.cos(a) * r, -6.2, ZC + Math.sin(a) * r, .34, 6.3, STL); } for (const s of [-1, 1]) for (const q of [3.1, 6.1]) g.cyl(X + s * q, -6.2, ZC - .7, .36, 6.3, STL);
    for (const s of [-1, 1]) g.lamp(X + s * 5, -4.6, ZC + 1, 12, 0x2348b8); g.box(X, -.9, ZC - 3, 3, .14, .5, 'lamp');
    // vessel on its pedestal
    const V0 = 5.6, V1 = 16.4, VR = 3.15; shell([[3.4, 1, 2.6, 1], [3.4, 4.6, 2.6, 4.6]], CONT, CONT, CUT, 30);
    { const p = [], n = 7; for (let i = 0; i <= n; i++) { const a = i / n * PI / 2; p.push([VR * Math.sin(a), V0 - 1.9 * Math.cos(a), Math.max(0, (VR - .38) * Math.sin(a)), V0 - 1.5 * Math.cos(a)]); } for (const y of [V1]) p.push([VR, y, VR - .38, y]); p.push([VR + .35, V1 + .1, VR - .38, V1 + .1], [VR + .35, V1 + .7, VR - .38, V1 + .7], [VR, V1 + .75, VR - .38, V1 + .75]); for (let i = 1; i <= n; i++) { const a = i / n * PI / 2; p.push([VR * Math.cos(a), V1 + .75 + 1.9 * Math.sin(a), Math.max(0, (VR - .38) * Math.cos(a)), V1 + .75 + 1.55 * Math.sin(a)]); } shell(p, STL, [0x7f8fc4, .1, .5, .1], [0xf4f6fa, .1, .4, .2], 36); }
    // core: fuel in a blue glow, shroud, separators and dryer
    { const F0 = 7.1, FH = 4.5, B1 = [0x3f5cf2, 0, .4, .62], B2 = [0x6d8bff, 0, .4, .7], B3 = [0x2b44d8, 0, .4, .5], st = .5; for (let k = 0; k < 4; k++) for (let i = -4; i <= 4; i++) { const x = i * st, z = .3 + k * st; if (x * x + z * z > 5.1) continue; g.box(X + x, F0, ZC - z, .38, FH, .38, k ? B3 : i % 2 ? B1 : B2); if (!k) for (let q = 1; q < 6; q++) g.box(X + x, F0 + q * FH / 6, ZC - z + .2, .4, .07, .05, [0xc2d0ff, 0, .4, .6]); }
      g.lathe(X, F0 - 1, ZC, [[2.42, FH + 2.6], [2.42, 0]], [0x5f74c8, .1, .5, .16], 28, PI, TAU); for (const s of [-1, 1]) g.box(X + s * 2.45, F0 - 1, ZC - .06, .12, FH + 2.6, .12, 'white'); g.box(X, F0 - .3, ZC - 1.1, 4.7, .24, 2.1, STL); g.box(X, F0 + FH + .08, ZC - 1.1, 4.7, .2, 2.1, STL);
      for (let k = 0; k < 3; k++) for (let i = -3; i <= 3; i++) g.cyl(X + i * .66 + (k % 2) * .2, F0 + FH + 1.5, ZC - .5 - k * .66, .2, 2.1, STL, { seg: 8 }); for (let i = -4; i <= 4; i++) g.box(X + i * .56, 15.5, ZC - 1.1, .22, 1.3, 1.9, STL); g.box(X, 16.8, ZC - 1.1, 5, .16, 1.9, STL);
      for (let i = -3; i <= 3; i++) g.cyl(X + i * .62, 1.2, ZC - .5, .1, 3.4, 'steel', { seg: 6 });
      S.part(X, 0, ZC - .02, q => { for (let i = -2; i <= 2; i++) { q.box(i * 1, 4.2, -.02, .1, 4.4, .1, BLK); q.box(i * 1, 4.2, -.3, .26, .3, .3, BLK); } }, (m, t) => { m.position.y = Math.sin(t * .22) * .7; });
      S.water(X, ZC - 1.35, 5.5, 2.7, 13.2, 7.6, { sides: 'f', deep: 0x1c37c4, shal: 0x4f78f4, amp: .5, a: .6, sa: .22, sb: .4 }); S.steam(X, 13.3, ZC - .8, { r: .8, h: 4.2, n: 7, a: .3, sp: .16, drift: [0, 0], c: 0xdfe8ff });
      g.lamp(X, F0 + 2.2, ZC + 1.2, 19, 0x2f49d8); g.lamp(X, F0 + 2.4, ZC + 1.4, 9, 0x3a4fb0); }
    // pipes in the dry space: steam out, feedwater in, recirculation loops
    for (const s of [-1, 1]) { g.pipe([[X + s * 3, 15.2, ZC - 1], [X + s * 4.1, 15.2, ZC - 1], [X + s * 4.1, 11.4, ZC - 1], [X + s * 12.4, 11.4, ZC - 1], [X + s * 12.4, 11.4, 30.6]].slice(0, s > 0 ? 5 : 3), .42, STM); g.pipe([[X + s * 3, 5.6, ZC - .7], [X + s * 5, 5.6, ZC - .7], [X + s * 5, 3.6, ZC - .7]], .36, RCW); g.pipe([[X + s * 6.4, 2.6, ZC - .9], [X + s * 7.2, 2.6, ZC - .9], [X + s * 7.2, 5, ZC - .9], [X + s * 5.6, 8, ZC - .9], [X + s * 3, 8, ZC - .9]], .3, RCW); g.cyl(X + s * 5.4, 1, ZC - .8, 1, 2.6, STL); g.cyl(X + s * 5.4, 3.6, ZC - .8, .74, 1.7, [0x3a62c8, .1, .45, .08]); g.cyl(X + s * 5.4, 5.3, ZC - .8, .86, .2, 'dark'); }
    g.pipe([[X + 3, 13.4, ZC - .7], [X + 5, 13.4, ZC - .7], [X + 5, 9.2, ZC - .7], [X + 11, 9.2, ZC - .7], [X + 11, 9.2, 30.6]], .34, FWT); g.pipe([[X - 4.1, 11.6, ZC - 1.1], [X - 4.1, 9, ZC - 2.4]], .42, STM);
    g.valve(X + 6.4, 11.4, ZC - 1, .42, 'x', RD); g.valve(X + 9.2, 11.4, ZC - 1, .42, 'x', RD); g.valve(X + 9.2, 9.2, ZC - .7, .34, 'x', RCW);
    // floors of the side rooms follow the curve of the containment
    const slab = (s, y, m = CUT, t = .7) => { const n = 8, D = ZC - ZW, R = roC(y); for (let i = 0; i < n; i++) { const a = i / n * D, b = (i + 1) / n * D, e = a < R ? Math.sqrt(R * R - a * a) - .2 : 0, x0 = X + s * e, x1 = X + s * (W / 2 - 1); g.box((x0 + x1) / 2, y - t, ZC - (a + b) / 2, Math.abs(x1 - x0), t, b - a + .001, i ? FLR : m); } };
    for (const s of [-1, 1]) { slab(s, 0); slab(s, 7.6); slab(s, s > 0 ? 15 : 14.6); }
    // refuelling floor with the storage pool on the left
    g.box(X, OP - 1.2, ZC - .9, 10, 1.2, 1.8, CUT); g.box(X + 9.6, OP - 1, (BZ + 42) / 2, 9.4, 1, 27.8, CUT); g.box(X, OP - 1, BZ + 13, 11, 1, 25.8, FLR); g.box(X, OP, ZC - 4.6, 9.4, .3, 8.4, 'concD'); g.box(X - 9.6, OP - 1, BZ + 8.4, 9.4, 1, 16.8, FLR);
    { const P0 = X - 13.8, P1 = X - 7, z0 = 32.6; g.box(P1 + .4, 14.6, (z0 + ZC) / 2, .8, OP - 14.6, ZC - z0, CUT); g.box((P0 + P1) / 2, 14.6, z0 - .4, P1 - P0 + 1.6, OP - 14.6, .8, CUT); g.box((P0 + P1) / 2, 14.6, (z0 + ZC) / 2, P1 - P0, .3, ZC - z0, [0x5f79d8, 0, .5, .3]); g.box((P0 + P1) / 2, 14.9, z0 + .06, P1 - P0, OP - 15, .1, [0x6d8cf0, 0, .5, .3]);
      for (let i = 0; i < 7; i++) for (let k = 0; k < 6; k++) { g.box(P0 + .7 + i * .92, 14.9, ZC - .8 - k * 1.2, .74, 2.9, .9, [0x5b76e6, 0, .5, .55]); g.box(P0 + .7 + i * .92, 17.8, ZC - .8 - k * 1.2, .5, .1, .6, [0xaec0ff, 0, .5, .9]); }
      S.water((P0 + P1) / 2, (z0 + ZC) / 2, P1 - P0, ZC - z0, OP - .8, 7.9, { sides: 'f', deep: 0x2340c8, shal: 0x6ea6ff, amp: .3, a: .5, sa: .3, sb: .5 }); g.lamp((P0 + P1) / 2, 17.4, ZC + 1, 13, 0x2a48b4);
      g.rail([[P1 + .5, OP, ZC - .4], [P1 + .5, OP, z0 - .4], [P0 - .4, OP, z0 - .4]], YL); g.box((P0 + P1) / 2 - .1, OP + .3, 36.4, P1 - P0 + 1.6, .5, 1.5, YL); g.box(P1 - 2, OP + .8, 36.4, 1.2, 2, 1.1, 'white'); g.cyl(P1 - 3.6, 18.6, 36.8, .13, 6, STL); }
    g.cyl(X + 9, OP, 36, 2.3, 1.1, YL); g.sph(X + 9, OP + 1.1, 36, 2.3, YL, { half: 1, sy: .45, n: 6, seg: 24 }); // drywell head parked during the last refuelling: spare
    for (const s of [-1, 1]) g.box(X + s * (W / 2 - 1.1), OP + 5.2, 28.6, .5, .5, 26, 'dark'); S.part(X, OP + 5.9, 30, q => { q.box(0, 0, -1, W - 2.2, 1.1, .5, YL); q.box(0, 0, 1, W - 2.2, 1.1, .5, YL); q.box(3, 1.1, 0, 2.6, 1, 2.8, 'dark'); q.box(3, .2, 0, 1.6, .9, 1.4, RD); for (const s of [-.3, .3]) q.beam([3 + s, .2, 0], [3 + s, -2.6, 0], .1, 'black'); q.box(3, -3.2, 0, .9, .7, .5, RD); }, (m, t) => { m.position.z = 30 + Math.sin(t * .1) * 4; });
    for (const q of [-10, 0, 10]) { g.box(X + q, TOP - 1.4, 34.6, 1.8, .16, .5, 'lamp'); g.lamp(X + q, TOP - 1.6, 35, 6); }
    // what stands in the side rooms
    for (const s of [-1, 1]) { const q = X + s * 12.2; g.cyl(q, -8.1, 39.6, 1.05, 2.4, STL); g.cyl(q, -5.7, 39.6, .8, 2.6, [0x3a62c8, .1, .45, .1]); g.cyl(q, -3.1, 39.6, .9, .25, 'dark'); g.pipe([[q - s * .8, -7.2, 39.4], [X + s * 8, -7.2, 39.4]], .38, RCW); g.box(q, -1, 38.4, 2, .14, .4, 'lamp'); g.lamp(q, -1.4, 40, 6); }
    { const q = X - 12.4; g.cyl(q, 0, 39.4, .95, 5, STL); g.sph(q, 5, 39.4, .95, STL, { half: 1, n: 5, seg: 16 }); for (const y of [1.2, 3.6]) g.cyl(q, y, 39.4, 1.03, .2, RCW); g.pipe([[q + .9, 1.6, 39.8], [q + 2, 1.6, 39.8], [q + 2, 6.4, 39.8]], .22, RCW); g.box(q, 6.6, 38.6, 2.4, .14, .4, 'lamp'); g.lamp(q, 6, 40, 6);
      for (let i = 0; i < 5; i++) { g.box(X - 13.2 + i * 1.12, 7.6, 37.6, 1, 3.2, 1.2, [0xd4d9e6, 0, .6, .1]); g.box(X - 13.2 + i * 1.12, 9.8, 38.22, .7, .55, .06, i % 2 ? 'cyanL' : 'grnL'); g.box(X - 13.2 + i * 1.12, 8.2, 38.22, .7, 1.2, .05, [0xb6bed2, 0, .6, .08]); } g.box(X - 11, 13.6, 38.6, 3.4, .14, .4, 'lamp'); g.lamp(X - 11, 13, 40, 7); }
    { const q = X + 12; g.drum(q - .2, .6, 39.4, .95, 4, 'x', STL, { sm: 'dark' }); g.pump(q - .4, 36.4, 0, 'green', .6); g.pipe([[q + .8, 2.6, 39.4], [q + .8, 5.6, 39.4], [q - 3, 5.6, 39.4]], .2, FWT); g.box(q, 6.6, 38.6, 2.4, .14, .4, 'lamp'); g.lamp(q, 6, 40, 6); g.box(q, 13.9, 38.6, 3, .14, .4, 'lamp'); g.lamp(q, 13.2, 40, 6);
      for (let i = 0; i < 3; i++) { g.box(X + 8 + i * 2.2, 15, 38.8, 1.9, 3.6, 2.4, [0xa9b8c9, .1, .5, .07]); for (let k = 0; k < 4; k++) g.box(X + 8 + i * 2.2, 15.5 + k * .8, 40.02, 1.5, .4, .05, [0x73849c, 0, .6, .05]); } g.hcyl(X + 10.4, 20.2, 39, .62, 7, 'x', STL); for (let i = 0; i < 3; i++) g.cyl(X + 8 + i * 2.2, 18.6, 39, .4, 1.4, STL); g.box(X + 10, 21.8, 38, 3, .14, .4, 'lamp'); g.lamp(X + 10, 21.4, 40, 6); }
    // outside: door, ladder, lamps
    g.box(X - W / 2 - .06, 0, 18, .16, 4.4, 4, 'navy'); g.box(X - W / 2 - .1, 4.8, 18, .3, .3, 3, 'lamp'); g.lamp(X - W / 2 - .8, 4.6, 18, 7); g.ladder(X - W / 2 - .5, 0, 25, TOP, -PI / 2);

    // ---------- steam tunnel to the turbine hall ----------
    const DK = 6, SH = 8.9, HX0 = -13.4, HX1 = 45, HZ0 = 0, HZ1 = 19.6, HH = 14.6, HX = (HX0 + HX1) / 2, HW = HX1 - HX0, HZ = (HZ0 + HZ1) / 2, HD = HZ1 - HZ0, AX = 10.6;
    g.box(-16.7, 5.6, 17, 6.7, .5, 5, 'concL'); g.box(-16.7, 5.6, 14.6, 6.7, 5, .4, 'concL'); g.box(-16.7, 10.4, 16, 6.7, .4, 3, 'concL'); for (const q of [-18.6, -14.4]) g.box(q, 0, 17, .7, 5.6, 4, 'concL'); for (let i = 0; i < 4; i++) g.hcyl(-16.4, 7 + (i > 1 ? 1.6 : 0), 16 + (i % 2) * 1.6, .5, 8, 'x', STM); g.hcyl(-16.4, 6.6, 18.8, .36, 8, 'x', FWT);

    // ---------- turbine hall, roof rolled back ----------
    g.box(HX, 0, HZ, HW, .5, HD, 'concL'); g.box(HX, .5, HZ0, HW, HH, .4, 'insW'); g.box(HX, HH * .86, HZ0 - .24, HW, 1.5, .1, PER); g.box(HX, HH * .74, HZ0 - .24, HW, .8, .1, PERL); g.box(HX0, .5, 4, .4, HH, 8, 'insW'); g.box(HX0, .5, HZ, .4, 1.2, HD, 'insW'); g.box(HX1, .5, HZ, .4, HH * .5, HD, 'insW'); g.box(HX1, .5, 4, .4, HH, 8, 'insW'); g.box(HX, .5, HZ1, HW, .9, .4, 'concL'); g.box(HX, 1.4, HZ1, HW, .2, .5, PER);
    for (let i = 0; i <= 38; i++) g.box(HX0 + i * HW / 38, .5, HZ0 + .27, .12, HH, .12, 'cream'); for (const y of [9.6]) for (let i = 0; i < 8; i++) g.box(HX0 + 3.8 + i * 7.28, y, HZ0 + .24, 5.6, 2, .08, 'win');
    { const n = 8; for (let i = 0; i <= n; i++) { const q = HX0 + i * HW / n; g.box(q, .5, HZ1, .55, 1.5, .55, 'white'); g.box(q, .5, HZ0 + .5, .45, HH, .45, 'white'); g.truss([q, HH + 1, HZ0], [q, HH + 1, 8.6], .4, 1, 5, 'white', .2); g.beam([q, HH - 2.4, HZ0 + .5], [q, HH + .5, 4], .28, 'white'); } }
    g.box(HX, HH + 1.6, 3, HW + 1, .4, 6.6, 'roof'); for (let i = 0; i <= 26; i++) g.box(HX0 + i * HW / 26, HH + 2, 3, .14, .12, 6.4, 'steel'); for (let i = 0; i < 6; i++) { g.box(HX0 + 5 + i * 9.7, HH + 2, 3, 3, .9, 2.4, 'steel'); g.cyl(HX0 + 5 + i * 9.7, HH + 2.9, 3, .8, .25, 'black'); }
    // turbine floor on columns, condensers and cooling water below
    g.box(HX, DK - .6, 10, HW - 2.4, .6, 14.6, [0xa7adb8, .1, .6]); g.box(HX, DK - .7, 17.3, HW - 2.4, .8, .3, YL); g.rail([[HX0 + 1.4, DK, 17.2], [HX1 - 1.4, DK, 17.2]]); for (let i = 0; i <= 9; i++) for (const z of [16.8, 4]) g.box(HX0 + 2.4 + i * 5.95, .5, z, .7, DK - 1, .7, 'concL'); g.stair([HX1 - 9, .5, 18.6], [HX1 - 1.8, DK, 18.6]);
    const LP = [4.4, 15.2, 26]; for (const q of LP) { g.box(q, .5, 11.4, 6.8, 4.6, 8.4, [0x6f86b8, .15, .5]); for (let i = 0; i < 5; i++) g.box(q - 2.8 + i * 1.4, .5, 15.66, .2, 4.6, .16, [0x566a99, .15, .5]); for (const s of [-1.7, 1.7]) { g.hcyl(q + s, 2.6, 15.9, 1.25, .9, 'z', [0x8ea2d2, .15, .5]); g.pipe([[q + s, 2.6, 16.2], [q + s, 2.6, 18], [q + s, .4, 18]], .8, CWP, { bend: 1.6 }); } }
    g.drum(-7.4, .8, 13.6, 1.1, 6.4, 'x', 'insW', { sm: 'dark' }); g.drum(36.6, .8, 14, 1.1, 7, 'x', FWT, { sm: 'dark' }); for (let i = 0; i < 2; i++) g.pump(-7 + i * 41.6, 17, 0, i ? 'green' : 'blue', .7);
    // casings: high pressure, three low pressure (the middle one opened), generator
    const half = (x, r, L, a0, a1, m, dir = 1) => g.at(x - L / 2, SH, AX, 0, q => q.lathe(0, 0, 0, dir > 0 ? [[0, 0], [r * .82, 0], [r, .5], [r, L - .5], [r * .82, L], [0, L]] : [[r, L], [r, 0]], m, 28, a0, a1), 0, -PI / 2);
    { const q = -7; g.box(q, DK, AX, 6.4, 1.6, 4.2, 'concL'); half(q, 1.9, 6.4, 0, TAU, [0xd9622f, .1, .45]); for (const s of [-2.4, -.8, .8, 2.4]) g.hcyl(q + s, SH, AX, 2.05, .22, 'x', [0xb04a20, .1, .5], { seg: 28 }); for (const s of [-1, 1]) { g.pipe([[-13, 7.6, AX + s * 1.6 + 4.4], [q - 1.4, 7.6, AX + s * 1.6 + 4.4], [q - 1.4, 7.6, AX + s * 1.5]], .45, STM); g.pipe([[q + s * 1.4, SH + 1.2, AX], [q + s * 1.4, SH + 3.6, AX - .6], [q + s * 1.4, SH + 3.6, 3.4]], .46, 'insW'); } }
    LP.forEach((q, i) => { const open = i === 1, m = [0x95a2ee, .12, .42], b = 'steel'; g.box(q, DK, AX, 8.6, 1.9, 7.4, 'insW'); g.box(q, DK + 1.9, AX, 8.9, .3, 7.8, 'steel'); if (!open) { half(q, 3.3, 8.2, PI / 2, 1.5 * PI, m); for (const s of [-3.2, -1.6, 0, 1.6, 3.2]) g.at(q + s - .1, SH, AX, 0, w => w.lathe(0, 0, 0, [[3.3, 0], [3.45, 0], [3.45, .2], [3.3, .2]], 'white', 28, PI / 2, 1.5 * PI), 0, -PI / 2); for (const s of [-2.2, 2.2]) { g.cyl(q + s, SH + 2.9, AX, .7, .7, b); g.cyl(q + s, SH + 3.5, AX, .9, .16, 'dark'); } }
      else { half(q, 3.3, 8.2, PI, 1.5 * PI, m); half(q, 3.1, 8.2, PI, 1.5 * PI, [0xaeb6d2, .15, .45, .05], -1); g.box(q, DK + 2.2, AX, 8, .06, 7, BLK); } });
    { const q = 37; g.box(q, DK, AX, 8.6, 1.3, 4.8, 'concL'); half(q, 2.35, 8.8, 0, TAU, [0x3d4fae, .15, .42]); for (let i = 0; i < 9; i++) g.hcyl(q - 3.6 + i * .9, SH, AX, 2.42, .12, 'x', [0x5f70cc, .15, .45], { seg: 28 }); g.box(q, SH + 1.9, AX, 6, 1, 2.2, [0x3d4fae, .15, .42]); g.box(q + 5.7, DK, AX, 2.4, 3.6, 2.6, 'white'); g.box(q, SH + .3, AX + 2.4, 3, .7, .1, 'white'); }
    // one shaft through all of them
    S.part(0, SH, AX, r => { r.hcyl(15.4, 0, 0, .55, 53, 'x', [0xd8dee6, .7, .28], { seg: 16 }); for (const c of [-2.4, 9.8, 20.6, 31.4]) { for (const s of [-.22, .22]) r.hcyl(c + s, 0, 0, 1.15, .3, 'x', 'steel', { seg: 20 }); for (let k = 0; k < 8; k++) r.at(c, 0, 0, 0, w => w.box(0, .8, 0, 1, .22, .22, k % 4 ? 'dark' : YL), k * PI / 4); }
      for (const s of [-1, 1]) for (let j = 0; j < 5; j++) { const x = 15.2 + s * (.7 + j * .74), R = 1.5 + j * .36, n = 30; r.hcyl(x, 0, 0, 1 + j * .05, .5, 'x', 'steel', { seg: 18 }); for (let k = 0; k < n; k++) r.at(x, 0, 0, 0, w => w.at(0, .9, 0, .55 * s, u => u.box(0, 0, 0, .09, R - .85, .2 + j * .02, [0xb9c3d6, .5, .34, .03])), k / n * TAU); r.at(x - .06, 0, 0, 0, w => w.lathe(0, 0, 0, [[R - .02, 0], [R + .08, 0], [R + .08, .12], [R - .02, .12], [R - .02, 0]], [0xdfe5f0, .6, .3], 32), 0, -PI / 2); r.hcyl(x, 0, 0, .98 + j * .05, .56, 'x', 'dark', { seg: 18 }); } r.hcyl(15.2, 0, 0, 1.2, .5, 'x', PER, { seg: 20 }); }, (m, t) => { m.rotation.x = t * 2.6; });
    // reheaters and cross-over pipes behind the machine
    for (const q of [2.4, 24]) { g.drum(q + 1.2, DK, 3.4, 1.35, 15, 'x', 'insW', { sm: 'dark' }); } for (const q of LP) for (const s of [-2.2, 2.2]) if (q !== 15.2) g.pipe([[q + s, SH + 3.6, AX], [q + s, SH + 4.7, AX - 1.2], [q + s, SH + 4.7, 4.4], [q + s, DK + 2.4, 3.6]], .5, STL);
    // overhead crane
    g.box(HX, HH - 1.9, 1, HW - 1, .5, .4, 'dark'); g.box(HX, DK, 16.4, HW - 3, .14, .3, 'dark'); S.part(31, HH - 1.4, 9, q => { for (const s of [-1, 1]) { q.box(s * 1, 0, 0, .5, 1, 16, YL); q.beam([s * 1, 0, 7.4], [s * 1.7, DK - HH + 1.8, 7.4], .4, YL); q.box(s * 1.7, DK - HH + 1.4, 7.4, .9, .5, .5, 'dark'); } q.box(0, -4, 7.4, 2.8, .3, .3, YL); q.box(0, 1, 2, 2.8, .9, 2.4, RD); for (const s of [-.3, .3]) q.beam([s, 1, 2], [s, -2, 2], .1, 'black'); q.box(0, -2.5, 2, .6, .6, .9, RD); }, (m, t) => { m.position.x = 31.4 + Math.sin(t * .09) * 1.6; });
    for (let i = 0; i < 6; i++) { const q = HX0 + 4.9 + i * 9.7; g.box(q, HH + .2, 7.6, 2, .2, .5, 'lamp'); g.lamp(q, HH, 8, 8); } for (let i = 0; i < 5; i++) g.lamp(-8 + i * 11, 4.6, 18.4, 5);

    // ---------- cooling towers ----------
    const TW = [[21, -27.4, 11.8, 33], [49.6, -25, 11.8, 33]]; for (const [x, z, r, h] of TW) { g.coolTower(x, z, r, h); S.steam(x, h - 1, z, { r: 8, h: 23, n: 15, a: .8, drift: [15, -4], sp: .034 }); g.ladder(x - r * .8, 0, z + r * .62, h * .5, -.9); }
    for (const [i, z] of [[0, -4.6], [1, -3]]) { const [x, tz, r] = TW[i]; g.pipe([[8 + i * 22, .9, HZ0 - .2], [8 + i * 22, .9, z], [x - 4 + i * 3, .9, z], [x - 4 + i * 3, .9, tz + r * 1.1]], .85, CWP, { bend: 2 }); }

    // ---------- main transformers, line gantries, switchyard and pylons ----------
    const isol = (x, y, z, n = 5) => { for (let q = 0; q < n; q++) g.cyl(x, y + q * .36, z, .24, .15, 'rust', { seg: 8, r2: .15 }); };
    const trafo = (x, z) => { g.box(x, 0, z, 5.4, .4, 4, 'conc'); g.box(x, .4, z, 2.8, 2.8, 2.2, [0x8d99a8, .2, .5]); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.box(x + s * 1.8, .8, z - 1 + k * .4, .8, 2.1, .16, 'steel'); g.hcyl(x, 3.9, z - .6, .42, 2.4, 'x', 'steel'); for (let k = -1; k < 2; k++) isol(x + k * .85, 3.2, z + .6); }; for (let i = 0; i < 3; i++) trafo(33 + i * 6 - 6, -5); for (let i = 0; i < 4; i++) g.box(24 + i * 6, 0, -5, .4, 4.6, 4.6, 'concL');
    const wire = (a, b, sag = 1.6) => g.pipe([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2], b], .07, 'dark', { bend: 9, seg: 4 });
    const gantry = (x, z, h = 8.4) => { for (const s of [-3.4, 3.4]) g.lattice(x, 0, z + s, 1.1, .6, h, 6, 'galv', .16); g.truss([x, h, z - 3.6], [x, h, z + 3.6], .6, .6, 7, 'galv', .15); }; const GN = [[24.6, -5], [4, -5.2], [-11.4, -13], [-26, -17]]; GN.forEach(([x, z]) => gantry(x, z)); for (let i = 0; i < 3; i++) for (let k = -1; k < 2; k++) wire([GN[i][0], 8.2, GN[i][1] + k * 2.6], [GN[i + 1][0], 8.2, GN[i + 1][1] + k * 2.6]);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const x = -30.4 - i * 5.6, z = -14 - r * 6.2; g.box(x, 0, z, 1.6, 1, 1.2, 'conc'); g.box(x, 1, z, 1.3, 1.1, .9, 'steel'); for (const s of [-.45, .45]) { isol(x + s, 2.1, z, 6); } g.hcyl(x, 4.5, z, .2, 1.6, 'x', 'steel'); g.box(x + 2.8, 0, z, .3, 3, .3, 'galv'); isol(x + 2.8, 3, z, 4); }
    for (let r = 0; r < 3; r++) g.hcyl(-39, 4.7, -14 - r * 6.2, .15, 25, 'x', 'steel', { seg: 6 }); for (const x of [-27.4, -39, -51]) g.frame(x, 0, -20.2, .7, 7.6, 17, 1, 1, 3, 'galv', .26, false);
    trafo(-55.4, -14); trafo(-55.4, -20.4);
    const pyl = (x, z, h) => { g.lattice(x, 0, z, 4.8, 1.1, h, 7, 'galv', .27); const L = []; for (const [k, w] of [[.7, 5.4], [.84, 4.3], [.97, 3.2]]) { const y = h * k; g.truss([x, y, z - w], [x, y, z + w], .7, .6, 6, 'galv', .16); for (const s of [-1, 1]) { g.cyl(x, y - 1.7, z + s * w, .14, 1.5, 'rust', { seg: 6 }); L.push([x, y - 1.7, z + s * w]); } } g.box(x, h + .2, z, .3, .4, .3, 'redL'); g.lamp(x, h + .7, z, 4, 0xff4030); return L; };
    { const a = pyl(-38, -35.4, 27), b = pyl(-57.6, -35.4, 27); a.forEach((p, i) => { wire(p, b[i], 1.4); const q = b[i]; g.pipe([q, [q[0] - 3, q[1] - .5, q[2]], [-64, q[1] - .9, q[2]]], .07, 'dark', { bend: 1, seg: 4 }); wire([-39 + (i >> 1) * 1.6, 7.6, -28.6 + (i % 2)], p, .6); }); }
    g.fence([[-62.6, -9.6], [-22, -9.6], [-22, -40.6]]);

    // ---------- vent stack, diesel house, tanks, offices ----------
    g.stack(-56.6, 1, 1.5, 47, { pl: [.5, .8], m: 'concL' }); g.box(-56.6, 47, 1, .3, .4, .3, 'redL'); g.lamp(-56.6, 47.6, 1, 6, 0xff4030); g.pipe([[X - 11, 20, BZ], [X - 11, 20, 11.4], [X - 11, 13, 11.4], [-51, 13, 4], [-55.6, 13, 1.6]], 1, 'insW', { bend: 2.4 }); g.box(-46, 0, 11.4, .5, 12.4, .5, 'galv');
    g.building(-42, 1, 20, 5.4, 8, { fl: 1, win: 0, m: 'concL', stripe: PER }); for (let i = 0; i < 3; i++) { g.box(-48.6 + i * 6.4, 0, 5.1, 3.6, 3.8, .2, 'navy'); g.cyl(-47.2 + i * 6.4, 5.9, -.6, .5, 3.6, 'steel'); g.cyl(-47.2 + i * 6.4, 9.4, -.6, .62, .4, 'dark'); g.box(-49.4 + i * 6.4, 5.9, 1.4, 2.6, 1.3, 3, 'steel'); }
    g.building(-3.6, -20, 13, 8.4, 9, { fl: 2, lit: 1, stripe: PER }); g.building(-4.6, -35, 15, 5, 7, { fl: 1, lit: 1, stripe: PER }); { const c = ['red', 'white', 'blue', 'dark', 'white', 'steel', 'navy', 'white']; for (let i = 0; i < 8; i++) g.car(-11.2 + i * 2.3, -28, PI / 2, c[i]); }
    g.tank(54, 1.6, 5, 8, { band: 'blue', na: 2.4, sa: 2.2 }); g.tank(55.6, 13, 3.6, 6.4, { na: 2.4, sa: 2.2 }); g.pipe([[50, 1, 1.6], [47, 1, 1.6], [47, 1, 8], [45, 1, 8]], .34, FWT);

    // ---------- river bank, water intake, boat ----------
    { const r = GP.rnd(17), rk = (x, z, y) => g.at(x, y, z, r() * 6, q => q.sph(0, 0, 0, (.45 + r() * .7), r() < .5 ? 'rock' : [0x8a857b, 0, 1], { n: 3, seg: 6, sy: .7 })); for (let x = -11; x < 63.4; x += 1.15) if (x < 3 || x > 26) for (let k = 0; k < 3; k++) rk(x + r(), 25.4 + k * .8 + r() * .4, -.5 - k * .85); for (let z = 26; z < 41.6; z += 1.15) for (let k = 0; k < 3; k++) rk(-11.8 + k * .8 + r() * .4, z + r() * .6, -.5 - k * .85); }
    { const x0 = 4, x1 = 25, C = 14.5; g.box(C, -6, 26.6, 21, 6.6, 3.8, 'concL'); g.box(C, .6, 26.6, 21.4, .3, 4.2, 'conc'); for (let i = 0; i < 5; i++) { const q = x0 + 2.1 + i * 4.2; g.box(q, -4.6, 28.52, 2.9, 4.6, .1, BLK); for (let k = 0; k < 8; k++) g.box(q - 1.3 + k * .37, -4.6, 28.6, .08, 4.8, .1, 'steel'); g.box(q, .9, 26.4, 2.8, 2.2, 2, i % 2 ? 'cream' : 'white'); g.box(q, 2.7, 26.4, 2.86, .24, 2.06, PER); g.box(q, 3.1, 26.4, 1.2, .8, 1, 'steel'); }
      g.rail([[x0, .9, 28.5], [x1, .9, 28.5]]); S.part(C, .9, 26.6, q => { for (const a of [-1.8, 1.8]) for (const s of [-1.9, 1.9]) q.box(a, 0, s, .3, 5.2, .3, YL); q.box(0, 5.2, -1.9, 4.2, .4, .4, YL); q.box(0, 5.2, 1.9, 4.2, .4, .4, YL); q.box(0, 5.6, 0, 1.6, .8, 4.4, 'dark'); q.beam([0, 5.4, 1.2], [0, 3.6, 1.2], .1, 'black'); }, (m, t) => { m.position.x = C + Math.sin(t * .13) * 6; });
      g.building(-2, 26.9 - 8.6 + 9.4, 7, 3.2, 1, { win: 0, fl: 1 }); }
    g.hcyl(34, -1.4, 26, .95, 5, 'z', 'concD'); g.hcyl(37, -1.4, 26, .95, 5, 'z', 'concD'); g.box(35.5, -4, 25.6, 6.4, 4.4, 1, 'concL');
    { const q = new Geo(); q.hull(15, 4.6, 3, { boot: .45, top: 'navy', bot: 'hullR' }); q.box(-1.6, 2.4, 0, 4.8, 1.9, 3, 'white'); q.box(-1.2, 2.9, 0, 4.9, .8, 3.08, 'glass'); q.box(-1.2, 4.3, 0, 3.4, 1.5, 2.6, 'white'); q.box(-1.1, 4.7, 0, 3.5, .8, 2.7, 'win'); q.cyl(-2.2, 5.8, 0, .08, 2.2, 'steel'); q.box(3.4, 2.4, 0, 2.4, .5, 1.6, 'yel'); const m = S.mesh(q); m.position.set(46, WY - 1.3, 34.6); S.scene.add(m); S.up.push(t => { m.position.set(44 + Math.sin(t * .06) * 9, WY - 1.3 + Math.sin(t * 1.1) * .08, 35); m.rotation.y = .05 + Math.sin(t * .2) * .04; m.rotation.x = Math.sin(t * .8) * .02; }); }

    // ---------- traffic, lamps, trees, birds ----------
    S.drive(21.5, -14, 62, 4.6, .1, q => q.truck(0, 0, 0, { kind: 'box', c: 'blue', b: 'white' })); S.drive(23.7, 62, -14, 5.2, .55, q => q.car(0, 0, 0, 'red')); S.drive(-8.4, -14, 62, 5, .4, q => q.car(0, 0, 0, 'white')); S.drive(10.5, -62, -20, 4.4, .3, q => q.car(0, 0, 0, 'blue')); g.car(-18, -30, PI / 2, 'white'); g.car(-16, 36, PI / 2, 'dark');
    for (let x = -8; x < 62; x += 14) g.pole(x, 24.7, 6.6, PI / 2); for (const x of [-60, -48, -30]) g.pole(x, 12.1, 6.6, PI / 2); for (let x = -4; x < 62; x += 22) g.pole(x, -12, 6.6, -PI / 2);
    { const r = GP.rnd(23), T = (x, z, s) => g.tree(x, z, s, r() * 6 | 0); for (let x = -20; x < 63; x += 2.9) { if (Math.hypot(x - 21, -40.4 + 27.4) > 13.4 && Math.hypot(x - 49.6, -40.4 + 25) > 13.4 && Math.abs(x + 17) > 3) T(x + r(), -40.6 + r() * 1.6, .8 + r() * .7); } for (let z = -12; z < 21; z += 2.8) T(61.6 + r() * 1.4, z + r(), .8 + r() * .7); for (let z = 13; z < 41; z += 2.7) { T(-62.6 + r() * 1.2, z + r(), .9 + r() * .8); T(-53.4 + r() * 1, z + 3 + r(), .7 + r() * .5); } for (let z = 27; z < 40; z += 2.7) T(-14.4 + r() * 1, z + r(), .7 + r() * .5); for (let x = 29; x < 62; x += 3.1) if (Math.abs(x - 35.5) > 4) T(x + r(), 25 + r() * .3, .55 + r() * .35); for (let i = 0; i < 12; i++) T(-9 + r() * 16, -38.6 + r() * 1.2, .7 + r() * .6); for (let i = 0; i < 7; i++) T(-61.8 + r() * 2.4, -7 + i * 2.2, .7 + r() * .6); }
    S.gulls(22, 24, 33, 4, 15);
    return S.finish({ yaw: -.4, pitch: .44, dist: 247, t: [0, 8.2, 0] });
  };
})();
