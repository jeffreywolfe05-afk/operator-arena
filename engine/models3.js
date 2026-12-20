/* Portline equipment explorer, part 3: dedicated models for column services and the overhead system,
   so every piece of equipment on the site has a model of its own. All procedural. */
window.PortlineExtra2 = H => {
  const { T, PI, m, C, mesh, cyl, box, sph, tor, head, pipe, flange, nozzle, make } = H;
  const steel = () => m(C.steel, { metalness: 0.8, roughness: 0.28 });
  const lathe = (pts, mt, seg = 48) => mesh(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), seg), mt);
  // random packing: small rings scattered through a cylinder, as one instanced mesh
  const packing = (r, y0, y1, n, mt, size = 0.16) => {
    const g = new T.TorusGeometry(size, size * 0.32, 6, 12), im = new T.InstancedMesh(g, mt, n), d = new T.Object3D();
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const a = rnd() * 2 * PI, rr = Math.sqrt(rnd()) * (r - size * 1.4); d.position.set(Math.cos(a) * rr, y0 + rnd() * (y1 - y0), Math.sin(a) * rr); d.rotation.set(rnd() * PI, rnd() * PI, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
    im.castShadow = true; return im;
  };
  const trays = (p, r, ys, mt) => { for (let i = 0; i < ys.length; i++) { const g = new T.Group(), sd = i % 2 ? 1 : -1; g.add(cyl('y', r - 0.05, r - 0.05, 0.07, mt, 0, 0, 0, { tl: 1.6 * PI, ts: (i % 2 ? 0.2 : 1.2) * PI })); for (let v = 0; v < 10; v++) { const a = (i % 2 ? 0.3 : 1.3) * PI + v / 10 * 1.4 * PI, rr = r * (0.3 + (v % 3) * 0.2); g.add(cyl('y', 0.11, 0.11, 0.07, m(C.dark), Math.sin(a) * rr, 0.07, Math.cos(a) * rr, { seg: 8 })); } g.add(box(0.06, 0.9, r * 1.3, m(C.grey), sd * r * 0.58, -0.4, 0)); g.position.y = ys[i]; p.add(g); } };
  const ladder = (p, x, z, y0, y1) => { p.add(box(0.08, y1 - y0, 0.08, m(C.yellow), x, (y0 + y1) / 2, z - 0.3)); p.add(box(0.08, y1 - y0, 0.08, m(C.yellow), x, (y0 + y1) / 2, z + 0.3)); for (let y = y0 + 0.4; y < y1; y += 0.5) p.add(box(0.05, 0.05, 0.6, m(C.yellow), x, y, z)); };
  const pumpSkid = (p, x, z, col = C.red) => { p.add(box(2.6, 0.25, 1, m(C.dark), x, 0.13, z)); p.add(cyl('x', 0.38, 0.38, 1.1, m(C.blue), x - 0.6, 0.65, z)); p.add(cyl('z', 0.5, 0.5, 0.5, m(col), x + 0.6, 0.7, z)); p.add(cyl('y', 0.16, 0.16, 0.7, m(col), x + 0.6, 1.3, z)); };
  const X = {};

  // ===== Amine absorber (packed) =====
  X.absorber = () => {
    const k = make(), { part } = k, R = 1.5, H = 17; k.cutDefault = true;
    let p = part('Absorber shell', 'A tall, slim pressure vessel. Sour gas enters at the bottom, lean amine at the top, and they meet counter-current over the packing. It runs at high pressure, because H2S dissolves better under pressure.', [-6, 0, 0], { cut: true });
    p.add(cyl('y', R, R, H, m(C.white), 0, H / 2 + 2, 0, { open: true })); p.add(head('y', 1, R, m(C.white), 0, H + 2, 0)); p.add(head('y', -1, R, m(C.white), 0, 2, 0)); p.add(cyl('y', R, R, 2, m(C.dark), 0, 1, 0, { open: true })); ladder(p, R + 0.5, -0.9, 2, 18);
    p = part('Packed beds', 'Two beds of metal rings give a huge wetted surface. Gas and liquid contact on the film flowing over every ring. A rising pressure drop across a bed is the first sign of foaming or fouling.', [5, 0, 0]);
    const pm = m(C.steel, { metalness: 0.7, roughness: 0.35 });
    p.add(packing(R, 4.2, 8.6, 520, pm)); p.add(packing(R, 10, 14.4, 520, pm));
    for (const y of [4.1, 9.9]) { const g = cyl('y', R - 0.04, R - 0.04, 0.08, m(C.dark), 0, y, 0); p.add(g); }
    p = part('Liquid distributors', 'Troughs above each bed spread the amine evenly. A bed that is wet on one side and dry on the other lets gas slip through untreated.', [5, 2, 0]);
    for (const y of [9.2, 15.1]) { p.add(cyl('y', R - 0.1, R - 0.1, 0.06, m(C.grey), 0, y, 0)); for (let i = -2; i <= 2; i++) p.add(box(0.32, 0.4, 2 * Math.sqrt(R * R - (i * 0.5) ** 2) - 0.3, m(C.grey), i * 0.5, y + 0.2, 0)); }
    p = part('Water wash and demister', 'A few trays of water at the very top catch amine droplets, and a mesh pad stops the rest. Amine lost overhead is money and can upset the plant downstream.', [0, 5, 0]);
    p.add(cyl('y', R - 0.06, R - 0.06, 0.4, m(C.grey, { wireframe: true }), 0, 17.9, 0)); trays(p, R, [16.2, 16.9], m(C.steel));
    p = part('Inlet and outlet nozzles', 'Sour gas in near the bottom through a vapour horn, sweet gas out of the top, lean amine in above the top bed, rich amine out on level control from the sump.', [-6, 0, 5]);
    p.add(nozzle('x', 0.4, 1.6, m(C.steel), R, 3, 0)); p.add(pipe([[0, H + 2.7, 0], [0, H + 3.6, 0], [-3, H + 3.6, 0]], 0.3, m(C.steel))); p.add(nozzle('x', 0.25, 1.4, m(C.yellow), R, 15.6, 0)); p.add(pipe([[0, 1.3, 0], [0, 0.4, 0], [3.2, 0.4, 0]], 0.25, m(C.oil)));
    p = part('Level and DP instruments', 'The sump level controller holds a liquid seal so high-pressure gas can never blow through to the low-pressure regenerator. DP cells across each bed watch for foaming.', [0, 0, -6]);
    p.add(cyl('y', 0.12, 0.12, 2, m(C.blue), -R - 0.4, 2.6, 0)); p.add(box(0.5, 0.5, 0.4, m(C.blue), -R - 0.4, 3.8, 0)); for (const y of [4, 8.8, 9.8, 14.6]) p.add(box(0.35, 0.3, 0.3, m(C.blue), -R - 0.25, y, 0.9));
    k.flow([[R + 1.4, 15.6, 0.3], [0, 15.4, 0.3], [0.3, 12, 0.5], [-0.4, 9, 0.4], [0.2, 6, 0.5], [0, 2.4, 0.4]], C.yellow, 34, 0.1, 0.1);
    k.flow([[R + 1.6, 3, -0.3], [0, 3.4, -0.3], [-0.3, 7, -0.5], [0.4, 11, -0.4], [-0.2, 15, -0.5], [0, H + 3.6, 0], [-3, H + 3.6, 0]], 0xdfe7ef, 34, 0.12, 0.12);
    return k;
  };

  // ===== Amine regenerator (stripper with reboiler) =====
  X.regen = () => {
    const k = make(), { part } = k, R = 1.7, H = 13; k.cutDefault = true;
    let p = part('Regenerator shell', 'Runs at low pressure and hot (about 120 °C at the bottom), the opposite of the absorber, so the H2S and CO2 come back out of the amine.', [-7, 0, 0], { cut: true });
    p.add(cyl('y', R, R, H, m(C.white), 0, H / 2 + 2.5, 0, { open: true })); p.add(head('y', 1, R, m(C.white), 0, H + 2.5, 0)); p.add(head('y', -1, R, m(C.white), 0, 2.5, 0)); p.add(cyl('y', R, R, 2.5, m(C.dark), 0, 1.25, 0, { open: true }));
    p = part('Stripping trays', 'Rich amine trickles down over the trays while steam from the reboiler rises through it and strips out the acid gas.', [0, 0, 4.5]);
    trays(p, R, [4, 5.3, 6.6, 7.9, 9.2, 10.5, 11.8, 13.1], m(C.steel));
    p = part('Kettle reboiler', 'LP steam in the tube bundle boils the amine. Steam rate is the main handle: too little leaves acid gas in the lean amine, too much wastes energy and corrodes. The amine temperature here must stay under about 127 °C or it degrades.', [-6, -1, 5]);
    p.add(cyl('x', 1.3, 1.3, 5, m(C.blue), -5.2, 2.2, 0)); p.add(cyl('x', 0.9, 0.9, 1.5, m(C.blue), -8.4, 1.8, 0)); p.add(head('x', -1, 0.9, m(C.blue), -9.15, 1.8, 0)); p.add(head('x', 1, 1.3, m(C.blue), -2.7, 2.2, 0));
    p.add(pipe([[-4.2, 3.5, 0], [-4.2, 4.2, 0], [-R, 4.2, 0]], 0.32, m(C.blue))); p.add(pipe([[-R, 2.3, 0.6], [-3, 2.3, 0.6]], 0.22, m(C.blue))); p.add(box(4.8, 0.3, 2, m(C.dark), -5.2, 0.6, 0));
    p = part('Overhead condenser', 'Cools the overhead vapour. Water condenses out and is returned as reflux; the acid gas goes on to the sulphur recovery unit.', [4, 6, 0]);
    p.add(pipe([[0, H + 3.4, 0], [0, H + 4.3, 0], [4.5, H + 4.3, 0], [4.5, H + 2.6, 0]], 0.32, m(C.steel))); p.add(cyl('x', 0.9, 0.9, 3.4, m(C.steel), 4.5, H + 1.8, 0)); for (const x of [3, 6]) p.add(flange('x', 1.15, m(C.steel), x, H + 1.8, 0));
    p.add(box(0.2, H + 1.2, 0.2, m(C.dark), 3.2, (H + 1.2) / 2, 0.8)); p.add(box(0.2, H + 1.2, 0.2, m(C.dark), 5.8, (H + 1.2) / 2, 0.8));
    p = part('Reflux accumulator', 'Collects the condensed water. Its level controls the reflux pump; the gas from the top goes to SRU on pressure control.', [6, 0, 0]);
    p.add(cyl('x', 0.8, 0.8, 3, m(C.white), 4.5, 5, 0)); p.add(head('x', 1, 0.8, m(C.white), 6, 5, 0)); p.add(head('x', -1, 0.8, m(C.white), 3, 5, 0)); p.add(pipe([[4.5, H + 0.9, 0], [4.5, 5.8, 0]], 0.18, m(C.steel))); p.add(pipe([[6.2, 5.6, 0], [7.4, 5.6, 0], [7.4, 9, 0]], 0.16, m(C.yellow)));
    p = part('Reflux pump', 'Returns the water to the top tray, which keeps amine from going overhead and holds the water balance of the amine system.', [6, -2, 3]);
    pumpSkid(p, 4.6, 2.2); p.add(pipe([[4.5, 4.2, 0], [4.5, 1.2, 0], [5.2, 1.2, 2.2]], 0.12, m(C.steel))); p.add(pipe([[5.2, 1.4, 2.2], [2.3, 1.4, 2.2], [2.3, 14.2, 2.2], [R, 14.2, 0]], 0.1, m(C.steel)));
    k.flow([[R + 0.5, 13.6, 0.4], [0.3, 12.6, 0.4], [-0.3, 8, 0.5], [0.3, 4, 0.4], [-R, 2.3, 0.6], [-3, 2.3, 0.6]], C.yellow, 30, 0.1, 0.1);
    k.flow([[-3.8, 3.4, 0], [-3.8, 4.2, 0], [-R, 4.2, 0], [0, 6, -0.4], [0, 12, -0.4], [0, H + 4.3, 0], [4.5, H + 4.3, 0], [4.5, H + 2.6, 0]], 0xdfe7ef, 30, 0.12, 0.12);
    k.flow([[6.2, 5.6, 0], [7.4, 5.6, 0], [7.4, 9, 0]], 0xf2d36b, 10, 0.2, 0.09);
    return k;
  };

  // ===== Sour water stripper =====
  X.sws = () => {
    const k = make(), { part } = k, R = 1.3, H = 12; k.cutDefault = true;
    let p = part('Stripper shell', 'A trayed column with no reboiler: steam is injected straight into the bottom. Sour water from all over the refinery goes in at the top.', [-6, 0, 0], { cut: true });
    p.add(cyl('y', R, R, H, m(C.white), 0, H / 2 + 2, 0, { open: true })); p.add(head('y', 1, R, m(C.white), 0, H + 2, 0)); p.add(head('y', -1, R, m(C.white), 0, 2, 0)); p.add(cyl('y', R, R, 2, m(C.dark), 0, 1, 0, { open: true }));
    p = part('Trays', 'Each tray contacts the falling water with rising steam. H2S strips easily; ammonia needs more trays and more steam.', [0, 0, 4.5]);
    trays(p, R, [3.8, 5, 6.2, 7.4, 8.6, 9.8, 11, 12.2], m(C.steel));
    p = part('Live steam sparger', 'A perforated ring below the bottom tray. The steam heats the water and carries the gases up. Steam per litre of feed is the number the operator sets.', [0, -2, 5]);
    p.add(tor(0.8, 0.07, m(C.red), 0, 2.8, 0)); p.add(pipe([[0.8, 2.8, 0], [R + 1.4, 2.8, 0], [R + 1.4, 0.8, 0]], 0.12, m(C.red)));
    p = part('Feed / bottoms exchanger', 'Hot stripped water leaving the bottom preheats the cold sour feed. It saves steam, but fouls with salts, so its approach temperature is watched.', [-6, -1, 5]);
    p.add(cyl('x', 0.7, 0.7, 4, m(C.steel), -4.2, 1.4, 1.6)); for (const x of [-6.2, -2.2]) p.add(flange('x', 0.95, m(C.steel), x, 1.4, 1.6)); p.add(box(3.6, 0.3, 1.2, m(C.dark), -4.2, 0.4, 1.6));
    p.add(pipe([[-2.6, 2.1, 1.6], [-2.6, 13.2, 1.6], [-R, 13.2, 0]], 0.13, m(C.green))); p.add(pipe([[0, 1.2, 0], [0, 0.6, 0], [-1.4, 0.6, 1.6], [-2.2, 1.0, 1.6]], 0.14, m(C.water)));
    p = part('Overhead to SRU', 'The acid gas, H2S and ammonia, goes to the sulphur recovery unit. The overhead line is kept hot so ammonium salts cannot freeze in it.', [3, 5, 0]);
    p.add(pipe([[0, H + 2.6, 0], [0, H + 3.4, 0], [3.4, H + 3.4, 0], [3.4, H + 1.2, 0]], 0.25, m(C.orange))); p.add(sph(0.4, m(C.orange), 3.4, H + 1, 0));
    p = part('Feed surge tank', 'Sour water is collected and settled first, so oil is skimmed off before it can foam in the stripper.', [6, 0, 4]);
    p.add(cyl('y', 1.5, 1.5, 3.4, m(C.white), 4.6, 1.7, 2.6)); p.add(cyl('y', 1.55, 1.55, 0.12, m(C.dark), 4.6, 3.45, 2.6)); p.add(pipe([[3.2, 0.5, 2.6], [-6.4, 0.5, 1.6], [-6.4, 1.4, 1.6]], 0.11, m(C.green)));
    ladder(p, R + 0.5, -0.8, 2, 14);
    k.flow([[-R, 13.2, 0], [0, 12.6, 0.3], [0.2, 9, 0.4], [-0.2, 5, 0.4], [0, 2.2, 0.3]], C.water, 26, 0.12, 0.1);
    k.flow([[0, 2.8, 0], [0.3, 6, -0.3], [-0.3, 10, -0.3], [0, H + 3.4, 0], [3.4, H + 3.4, 0]], 0xf0c060, 24, 0.14, 0.11);
    return k;
  };

  // ===== Vacuum column with ejectors =====
  X.vac = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Vacuum column shell', 'Wide in the middle, narrow at the top and bottom. Under vacuum the vapour takes up a huge volume, so the flash zone needs a big diameter; the boot at the bottom keeps residue hold-up, and the time it spends hot, short.', [-7, 0, 0], { cut: true });
    p.add(lathe([[0.001, 0], [1.1, 0], [1.1, 3.2], [2.6, 5.2], [2.6, 12.5], [1.4, 14.8], [1.4, 17], [0.001, 17.6]], m(C.insul, { side: T.DoubleSide })).translateY(0.4));
    p.add(cyl('y', 1.1, 1.1, 0.4, m(C.dark), 0, 0.2, 0));
    p = part('Packed beds and grids', 'Low-pressure-drop structured packing instead of trays: every millibar of pressure drop raises the temperature at the bottom. Beds for the wash zone and the heavy and light base oil cuts.', [6, 0, 0]);
    const pm = m(C.steel, { metalness: 0.7, roughness: 0.35 });
    for (const [y0, y1, r] of [[6.4, 8.2, 2.5], [9.4, 11.6, 2.5], [13.8, 15.6, 1.3]]) { const b = cyl('y', r - 0.05, r - 0.05, y1 - y0, m(C.steel, { metalness: 0.6, roughness: 0.5 }), 0, (y0 + y1) / 2, 0); p.add(b); for (let i = -4; i <= 4; i++) p.add(box(0.03, y1 - y0, 2 * r * Math.sqrt(Math.max(0.05, 1 - (i / 4.6) ** 2)) - 0.1, m(C.dark), i * r / 4.6, (y0 + y1) / 2, 0)); }
    p = part('Spray headers and draw trays', 'Spray nozzles wet each bed with pumparound liquid; chimney trays under the beds collect the gas oil products that are pumped out.', [6, 2, 0]);
    for (const y of [8.6, 12, 16]) { p.add(tor(y > 15 ? 0.8 : 1.6, 0.06, m(C.red), 0, y, 0)); p.add(cyl('x', 0.06, 0.06, y > 15 ? 1.6 : 3.2, m(C.red), 0, y, 0)); }
    for (const y of [6.1, 9.1, 13.5]) { const r = y > 13 ? 1.35 : 2.55; p.add(cyl('y', r, r, 0.08, m(C.grey), 0, y, 0)); for (const a of [0, 1, 2]) p.add(cyl('y', 0.25, 0.25, 0.6, m(C.grey), Math.cos(a * 2.1) * r * 0.5, y + 0.3, Math.sin(a * 2.1) * r * 0.5)); }
    p = part('Transfer line', 'Dried used oil from the vacuum heater enters the flash zone at about 320 °C. At 20 mbar most of it flashes to vapour immediately, without being hot enough to crack.', [-5, -1, 5]);
    p.add(pipe([[-7, 4.6, 0], [-4, 4.6, 0], [-2.6, 4.6, 0]], 0.55, m(C.insul))); p.add(cyl('y', 0.8, 0.8, 1.4, m(C.red), -7, 5.2, 0));
    p = part('Steam ejectors', 'Two stages of steam jets pull the vacuum (down to about 20 mbar absolute). Motive steam pressure is critical: if it falls, the ejectors break back and the column pressure jumps.', [4, 6, 0]);
    const ej = (x, y, z, l) => { const g = new T.Group(); g.add(cyl('x', 0.14, 0.42, l * 0.45, steel(), -l * 0.27, 0, 0)); g.add(cyl('x', 0.42, 0.42, l * 0.12, steel(), 0, 0, 0)); g.add(cyl('x', 0.42, 0.2, l * 0.43, steel(), l * 0.27, 0, 0)); g.add(cyl('y', 0.08, 0.08, 0.8, m(C.red), -l * 0.5, 0.4, 0)); g.position.set(x, y, z); return g; };
    p.add(pipe([[0, 18, 0], [0, 19, 0], [3, 19, 0]], 0.5, m(C.insul))); p.add(ej(4.8, 19, 0, 3.6)); p.add(ej(7.6, 15.8, 0, 2.6));
    p = part('Inter-condensers and hotwell', 'Shell-and-tube condensers after each ejector stage condense the steam and light oil. The condensate runs down a barometric leg into a sealed hotwell, which also skims off slop oil.', [6, 0, 0]);
    p.add(cyl('y', 0.9, 0.9, 3, m(C.steel), 7, 17.4, 0)); p.add(head('y', 1, 0.9, m(C.steel), 7, 18.9, 0)); p.add(cyl('y', 0.7, 0.7, 2.4, m(C.steel), 9.6, 14.4, 0)); p.add(head('y', 1, 0.7, m(C.steel), 9.6, 15.6, 0));
    p.add(pipe([[7, 15.9, 0], [7, 2, 0]], 0.14, m(C.water))); p.add(pipe([[9.6, 13.2, 0], [9.6, 2, 0]], 0.12, m(C.water))); p.add(box(4.4, 1.8, 2.2, m(C.dark), 8.3, 0.9, 0));
    p = part('Residue pumps and quench', 'The residue (spent additives, metals and soot) leaves the boot, quenched with cooled residue so it does not crack. The pumps work on a hot, viscous liquid with very little NPSH, so the boot level is watched closely.', [-4, -2, 4]);
    p.add(pipe([[0, 0.6, 0], [0, 0.4, 1.2], [-3, 0.4, 2.6]], 0.3, m(C.oil))); pumpSkid(p, -4, 2.6, C.oil);
    k.flow([[-7, 4.6, 0], [-2.6, 4.6, 0], [0, 5, 0], [0.3, 9, -0.6], [-0.3, 13, -0.4], [0, 17.6, 0], [0, 19, 0], [4.8, 19, 0]], 0xdfe7ef, 30, 0.14, 0.13);
    k.flow([[0, 16, 0.6], [0.6, 14, 0.6], [1.2, 12, 0.6], [1.6, 9, 0.6], [1.2, 6, 0.6], [0.4, 3, 0.5], [0, 0.6, 0]], C.oil, 30, 0.08, 0.1);
    return k;
  };

  // ===== Clay contactor and leaf filter =====
  X.clay = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Clay contactor', 'A heated, stirred tank where bleaching clay is mixed into the oil. The clay adsorbs colour bodies, acids and leftover additives. Contact time and temperature (about 120 °C) decide the final colour.', [-5, 0, 0], { cut: true });
    p.add(cyl('y', 2, 2, 4.4, m(C.white), -4, 3.6, 0, { open: true })); p.add(head('y', -1, 2, m(C.white), -4, 1.4, 0)); p.add(head('y', 1, 2, m(C.white), -4, 5.8, 0)); for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI; p.add(box(0.26, 1.6, 0.26, m(C.dark), -4 + Math.cos(a) * 1.8, 0.8, Math.sin(a) * 1.8)); }
    p = part('Oil and clay slurry', 'The oil turns a muddy grey while the clay is in it. It is the filter that brings it back clear and bright.', [-5, -3, 4]);
    p.add(cyl('y', 1.92, 1.92, 3.3, m(0x7d6a4c, { transparent: true, opacity: 0.6 }), -4, 3.1, 0));
    p = part('Agitator', 'Keeps the clay suspended. If it stops the clay settles into a solid layer that is very hard to restart.', [-5, 4, 0]);
    const ag = new T.Group(); ag.add(cyl('y', 0.12, 0.12, 5.4, steel(), 0, 0, 0)); for (let b = 0; b < 3; b++) { const bl = box(1.4, 0.4, 0.05, steel(), 0.75, -2.2, 0); bl.rotation.x = 0.6; const g = new T.Group(); g.add(bl); g.rotation.y = b * 2 * PI / 3; ag.add(g); } ag.position.set(-4, 4.4, 0); p.add(ag); k.spin(ag, 'y', 3);
    p.add(box(0.9, 0.8, 0.9, m(C.blue), -4, 7.4, 0));
    p = part('Clay hopper and screw feeder', 'Clay is dosed by weight, typically 1 to 4 percent of the oil. Too little and the colour is off-spec; too much and the filters blind early.', [-3, 5, -4]);
    p.add(cyl('y', 1.2, 0.3, 1.8, m(C.grey), -1.6, 7.8, -1.4)); p.add(cyl('y', 1.2, 1.2, 0.8, m(C.grey), -1.6, 9.1, -1.4)); p.add(pipe([[-1.6, 6.8, -1.4], [-2.8, 6.2, -0.8]], 0.2, m(C.grey)));
    p = part('Leaf filter', 'A horizontal pressure vessel full of vertical mesh leaves. The clay builds up as a cake on the leaves and the bright oil passes through. Rising differential pressure tells you when the cake is full.', [5, 0, 0], { cut: true });
    p.add(cyl('x', 1.8, 1.8, 5.6, m(C.steel), 3.6, 2.6, 0, { open: true })); p.add(head('x', 1, 1.8, m(C.steel), 6.4, 2.6, 0)); p.add(flange('x', 2.1, m(C.steel), 0.8, 2.6, 0)); p.add(head('x', -1, 1.8, m(C.steel), 0.8, 2.6, 0)); for (const x of [1.8, 5.4]) p.add(box(0.5, 0.9, 2.6, m(C.dark), x, 0.45, 0));
    p = part('Filter leaves and cake', 'Each leaf is a wire mesh on a frame, draining into a common header. After the cycle the cake is blown dry with steam and dropped out through the bottom.', [5, 4, 4]);
    for (let i = 0; i < 9; i++) { const x = 1.4 + i * 0.55; p.add(box(0.05, 2.6, 2.8, m(C.grey, { wireframe: false, transparent: true, opacity: 0.85 }), x, 2.7, 0)); p.add(box(0.12, 2.5, 2.7, m(0x8a7656), x + 0.09, 2.7, 0)); }
    p.add(cyl('x', 0.12, 0.12, 5, steel(), 3.6, 1.2, 0));
    p = part('Filter feed pump', 'Moves the slurry from contactor to filter. Its discharge pressure climbs through the cycle as the cake gets thicker.', [0, -2, 5]);
    pumpSkid(p, -0.6, 2.8); p.add(pipe([[-4, 0.6, 0], [-4, 0.4, 2.8], [0, 0.7, 2.8]], 0.16, m(0x7d6a4c))); p.add(pipe([[0, 1.3, 2.8], [0, 4.6, 2.8], [2.4, 4.6, 0.6], [2.4, 4, 0.4]], 0.14, m(0x7d6a4c)));
    p.add(pipe([[6.4, 1.2, 0], [7.8, 1.2, 0], [7.8, 3.6, 0]], 0.14, m(C.yellow)));
    k.flow([[-4, 0.6, 0], [-4, 0.4, 2.8], [0, 0.7, 2.8], [0, 4.6, 2.8], [2.4, 4.6, 0.6], [2.4, 3.2, 0], [5.5, 2.6, 0]], 0x9a8460, 22, 0.18, 0.11);
    k.flow([[3.6, 1.2, 0.4], [6.4, 1.2, 0], [7.8, 1.2, 0], [7.8, 3.6, 0]], 0xf2d36b, 12, 0.22, 0.1);
    return k;
  };

  // ===== Overhead condenser, reflux drum and pump =====
  X.ovhd = () => {
    const k = make(), { part } = k; k.cutDefault = true;
    let p = part('Overhead vapour line', 'Carries the top vapour from the column. Wash water and corrosion inhibitor are injected here, because the first water to condense is the most acidic.', [-2, 0, 0]);
    p.add(pipe([[-7, 2, 0], [-7, 10.5, 0], [-3.4, 10.5, 0]], 0.5, m(C.insul))); p.add(cyl('y', 1.6, 1.6, 1, m(C.white), -7, 1.5, 0)); p.add(cyl('y', 0.08, 0.08, 0.9, m(C.blue), -6.4, 10.9, 0));
    p = part('Condenser shell', 'A shell-and-tube exchanger: vapour condenses on the outside of tubes carrying cooling water. Cooling water outlet temperature and the drum temperature tell you how hard it is working.', [0, 3.5, 0], { cut: true });
    p.add(cyl('x', 1.2, 1.2, 6, m(C.steel), 0, 9.6, 0, { open: true })); p.add(head('x', -1, 1.2, m(C.blue), -3.4, 9.6, 0)); p.add(head('x', 1, 1.2, m(C.blue), 3.4, 9.6, 0)); for (const x of [-3, 3]) p.add(flange('x', 1.5, m(C.steel), x, 9.6, 0));
    p = part('Tube bundle', 'Hundreds of tubes. Fouling on the water side shows as the drum temperature creeping up over weeks at the same cooling water flow.', [0, 0, 0]);
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI, r = i % 2 ? 0.55 : 0.85; p.add(cyl('x', 0.07, 0.07, 6, m(C.copper, { metalness: 0.7, roughness: 0.3 }), 0, 9.6 + Math.sin(a) * r, Math.cos(a) * r, { seg: 8 })); }
    p.add(pipe([[3.6, 9.2, 0.5], [4.6, 9.2, 0.5], [4.6, 7.6, 0.5]], 0.2, m(C.water))); p.add(pipe([[3.6, 10, -0.5], [4.6, 10, -0.5], [4.6, 11.6, -0.5]], 0.2, m(C.water)));
    p = part('Structure', 'The condenser sits high so the condensate drains into the drum by gravity.', [0, 0, 0]);
    for (const x of [-2.5, 2.5]) for (const z of [-1, 1]) p.add(box(0.22, 8.4, 0.22, m(C.dark), x, 4.2, z)); p.add(box(5.6, 0.2, 2.4, m(C.dark), 0, 8.3, 0));
    p = part('Reflux drum', 'Collects the condensed liquid, gives the reflux pump a few minutes of surge time, and lets gas and water separate. Its level is one of the busiest controllers on the column.', [0, 0, -3], { cut: true });
    p.add(cyl('x', 1.1, 1.1, 5, m(C.white), 4.2, 4, 0, { open: true })); p.add(head('x', -1, 1.1, m(C.white), 1.7, 4, 0)); p.add(head('x', 1, 1.1, m(C.white), 6.7, 4, 0)); for (const x of [2.6, 5.8]) p.add(box(0.5, 2.6, 1.6, m(C.dark), x, 1.4, 0));
    p.add(cyl('x', 1.05, 1.05, 4.9, m(C.orange, { transparent: true, opacity: 0.55 }), 4.2, 3.6, 0, { tl: PI, ts: 0.5 * PI })); p.add(pipe([[1.6, 8.4, 0], [1.6, 5.4, 0], [2.4, 4.9, 0]], 0.2, m(C.steel)));
    p = part('Water boot', 'A small pot under the drum where heavier water settles out. Its interface level is drained to sour water; water carried into the reflux upsets the column.', [0, -1.5, 0]);
    p.add(cyl('y', 0.4, 0.4, 1.4, m(C.white), 5.6, 2.5, 0)); p.add(cyl('y', 0.38, 0.38, 0.8, m(C.water, { transparent: true, opacity: 0.7 }), 5.6, 2.3, 0)); p.add(pipe([[5.6, 1.8, 0], [5.6, 1.1, 0], [7.6, 1.1, 0]], 0.08, m(C.water)));
    p = part('Reflux and product pumps', 'Pump the liquid back to the top tray as reflux (on flow control) and away as distillate product (on drum level control).', [0, 0, 3]);
    pumpSkid(p, 3.2, 3.2, C.orange); p.add(pipe([[3, 2.9, 0], [3, 0.9, 0], [3.8, 0.9, 3.2]], 0.12, m(C.steel))); p.add(pipe([[3.8, 1.6, 3.2], [3.8, 2.4, 3.2], [-6.2, 2.4, 3.2], [-6.2, 9, 0.4]], 0.11, m(C.orange)));
    p = part('Off-gas and pressure control', 'Uncondensed gas leaves the top of the drum through the pressure control valve. Drum pressure sets the column top pressure.', [2, 2, 0]);
    p.add(pipe([[6, 5, 0], [6, 6.6, 0], [8.2, 6.6, 0]], 0.12, m(C.steel))); p.add(box(0.5, 0.5, 0.5, m(C.yellow), 7.4, 6.6, 0)); p.add(cyl('y', 0.3, 0.3, 0.6, m(C.yellow), 7.4, 7.2, 0));
    k.flow([[-7, 2.4, 0], [-7, 10.5, 0], [-3.2, 10.5, 0], [0, 10.2, 0.6], [3, 9.4, 0.6]], 0xdfe7ef, 18, 0.18, 0.12);
    k.flow([[2.4, 8.6, 0.4], [1.6, 8.4, 0], [1.6, 5.4, 0], [2.6, 4.2, 0.4], [4, 3.7, 0.5]], C.orange, 12, 0.18, 0.1);
    k.flow([[3.8, 1.6, 3.2], [3.8, 2.4, 3.2], [-6.2, 2.4, 3.2], [-6.2, 9, 0.4]], C.orange, 18, 0.18, 0.09);
    k.flow([[3.6, 9.2, 0.5], [4.6, 9.2, 0.5], [4.6, 7.6, 0.5]], C.water, 6, 0.25, 0.08);
    return k;
  };

  return X;
};
