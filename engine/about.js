// What a plant or a unit is and how hard it is to run. Shown when a 3D model is pressed, in place of live readings.
// ORDER lists the units of a plant from the easiest to the hardest: [unit, level 1 to 3, what makes it easy or hard].
(() => {
  const LEVEL = ['', 'Easy', 'Medium', 'Hard'];
  const PLANTS = { // easiest to hardest: name, level, about, why
    portline: ['Portline', 1, 'A harbour refinery with seven connected units. Crude oil comes off a tanker, is distilled into naphtha, kerosene, diesel and residue, and the units around it clean the gas and water, make steam and power, and turn used oil back into clean oil.', 'Most things move slowly and one fault usually stays in one unit long enough to fix it. The best place to start.'],
    h2: ['Saltmarsh Hydrogen', 2, 'Makes hydrogen by splitting water with electricity from a wind farm and a solar farm. The hydrogen is cleaned, dried, compressed, stored and sent out by pipeline or by trailer.', 'The process itself is simple, but the power swings with the weather and you follow it all shift.'],
    lng: ['Kestrel Bay LNG', 2, 'Takes natural gas from a pipeline, cleans and dries it, and chills it to −162 °C until it turns liquid. The liquid is stored in two large tanks and loaded onto ships.', 'Everything is very cold, the big compressors trip fast, and a warm-up costs you hours of production.'],
    nh3: ['Northgate Ammonia', 2, 'Makes 1,500 tonnes of ammonia a day from natural gas, steam and air. The gas is turned into hydrogen, mixed with nitrogen and passed over a catalyst at high pressure.', 'It is one long chain. A mistake at the front shows up at the back later, as a problem somewhere else.'],
    off: ['Skerry Deep Alpha', 3, 'An offshore platform that drills new wells and produces oil and gas at the same time. The oil and gas are separated on board and sent ashore through pipelines.', 'If gas gets into the well you have minutes to shut it in, and production keeps running meanwhile.'],
    nuc: ['Cape Harrow Nuclear', 3, 'A boiling water reactor that makes 1,100 MW of electricity. Water boils in the reactor, the steam drives a turbine, then it is condensed and pumped back.', 'Power, water level and pressure all push on each other, and the fuel still needs cooling after you shut down.'],
    chem: ['Halden Chemicals', 3, 'Reacts ethylene with pure oxygen to make ethylene oxide, then turns that into glycol for polyester and antifreeze.', 'You work close to the point where the gas can burn, and a reactor that gets too hot runs away quickly.'] };
  const ORDER = {
    portline: [
      ['tt', 1, 'Slow and easy to follow. The main trap is letting a tank overfill.'],
      ['wwt', 1, 'Large basins react slowly, so you have time. Bringing the pH back without overshooting takes patience.'],
      ['oru', 1, 'A small unit with few loops. Vacuum and heater temperature do most of the work.'],
      ['sws', 2, 'One column and one main balance, but the result shows up late in the water analysis.'],
      ['agt', 2, 'Two jobs at once: keep the compressor out of surge and keep the amine clean and hot.'],
      ['utl', 3, 'Drum level moves the wrong way first, and every other unit loses steam if you trip.'],
      ['cdu', 3, 'The most loops of any unit here. Heater, column pressure and four products all affect each other.']],
    lng: [
      ['inl', 1, 'Mostly pressure control and catching liquid before it goes downstream.'],
      ['tnk', 2, 'Pressure moves slowly, but the safe band is narrow and boil-off never stops.'],
      ['utl', 2, 'You keep spare power ready at all times. One generator trip can darken the site.'],
      ['agr', 2, 'Hot amine, a cold absorber and dryer beds that must switch on time. Slips freeze the next unit.'],
      ['jty', 2, 'A strict order of steps: cool down, ramp up, top off, stop. Ship and weather can cut in at any point.'],
      ['mrc', 3, 'Surge happens in seconds, and a trip starts warming the whole plant.'],
      ['liq', 3, 'Feed and refrigerant must move together, and slowly. Go too fast and you damage the cold box.']],
    nh3: [
      ['sto', 1, 'A cold tank with simple pressure control and a loading arm.'],
      ['fds', 2, 'Few loops, but the steam and gas ratio has to stay right or you ruin catalyst.'],
      ['utl', 2, 'A fast steam drum whose level swells before it falls. Lose it and the front end trips.'],
      ['shf', 2, 'A small slip in CO₂ removal overheats the next catalyst within minutes.'],
      ['syn', 3, 'The loop finds its own pressure. You steer it with temperature, ratio and purge, all indirectly.'],
      ['ref', 3, 'Too cold and gas slips through, too hot and the tubes fail. Your air flow sets the whole loop.'],
      ['sgc', 3, 'One machine links the front and the back of the plant. Speed, surge and gas ratio all meet here.']],
    chem: [
      ['utl', 1, 'Steam, cooling water and nitrogen. The boiler must be ready when the reactor trips.'],
      ['dst', 2, 'Slow columns under vacuum. Quality is easy to lose and slow to win back.'],
      ['gly', 2, 'One ratio decides the product, and the pressure must stay high enough to keep it liquid.'],
      ['cyc', 2, 'Small changes in purge build up over time and end up squeezing the reactor.'],
      ['eor', 3, 'Ethylene oxide is dangerous when warm, and whatever you miss goes back to the reactor.'],
      ['mix', 3, 'You run beside the flammable limit, and that limit moves with temperature, pressure and mix.'],
      ['rx', 3, 'More heat makes more reaction, which makes more heat. Reacting late is what causes a runaway.']],
    h2: [
      ['utl', 1, 'Water treatment, cooling and nitrogen. Steady work with clear limits.'],
      ['sto', 1, 'Mostly pressure and filling rate. Fill a trailer too fast and it overheats.'],
      ['gtu', 2, 'A bed that heats up with oxygen and two dryers that must swap on time.'],
      ['cmp', 2, 'Several stages to watch. Finding which valve has failed is the real skill.'],
      ['awe', 2, 'Slow to respond, and two liquid levels must stay balanced or the gases mix.'],
      ['pem', 3, 'It follows power swings quickly, and running too low makes a gas mix that can burn.'],
      ['pwr', 3, 'Wind, sun, battery and grid contract all move at once, and everything else depends on it.']],
    off: [
      ['exp', 1, 'Pump the oil ashore and keep the water clean. Clear limits and slow changes.'],
      ['sep', 2, 'Three things to hold in one vessel: pressure, oil level and water level.'],
      ['utl', 2, 'Drilling can suddenly ask for a lot of power, and losing a generator hits every unit.'],
      ['gas', 2, 'One compressor and nowhere else for the gas to go but the flare.'],
      ['drl', 2, 'Weight, speed and mud decide how fast you drill. The rock changes without warning.'],
      ['mud', 3, 'Your first barrier. A few cubic metres of extra mud in the pits may be your only warning.'],
      ['wct', 3, 'Shut in fast, then hold one pressure steady for a long time while the gas comes up.']],
    nuc: [
      ['cnd', 1, 'Vacuum and cooling water. Problems build slowly and are easy to see.'],
      ['tg', 2, 'Runs steadily, until it trips and the steam needs a new route within a second.'],
      ['fw', 2, 'Many pumps and heaters in a row, and colder water pushes the reactor power up.'],
      ['pwr', 2, 'Quiet until the grid is lost. Then the order you do things in matters.'],
      ['vsl', 3, 'The level shrinks and swells with pressure, so it can mislead you at the worst time.'],
      ['saf', 3, 'Used only when something has already gone wrong, with little time and several systems to choose from.'],
      ['rx', 3, 'Rods, flow and steam bubbles all change the power, and it keeps making heat after shutdown.']] };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const map = (location.pathname.match(/\/(portline|lng|nh3|chem|h2|off|nuc)\/[^/]*$/) || [])[1] || 'portline';
  const CSS = `.abt{--h:#5b9cff;box-sizing:border-box;color:#e8effa;font:400 15px/1.45 Archivo,Inter,system-ui,sans-serif;text-align:left}.abt *{box-sizing:border-box}
.abt h3{margin:0;font:700 21px/1.15 Archivo,Inter,sans-serif;color:#fff;letter-spacing:0;text-transform:none}.abt p{margin:10px 0 0;font-size:15px;line-height:1.45;color:#d3ddec}.abt p b{color:#fff}
.abt .adf{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin-top:10px}.abt .alv{font-weight:700;font-size:14px;line-height:1;padding:7px 10px;border-radius:7px;color:#08111f}.abt .l1{background:#6fd39a}.abt .l2{background:#ffc45c}.abt .l3{background:#ff8d7a}
.abt .ark{font-size:14px;color:#d3ddec}.abt .asc{display:flex;gap:4px;margin-top:10px}.abt .asc i{flex:1;height:7px;border-radius:4px;background:#2b3a5a}.abt .asc i.f{background:var(--h)}.abt .aen{display:flex;justify-content:space-between;margin-top:5px;font-size:12.5px;line-height:1.2;color:#a9b7cd}
.abtc{position:absolute;z-index:6;left:12px;top:12px;width:360px;max-width:calc(100% - 24px);max-height:calc(100% - 24px);overflow:auto;padding:16px;border-radius:14px;border:1px solid #34476a;background:#0b1322;box-shadow:0 24px 60px -20px #000;overscroll-behavior:contain}
.abtc:focus{outline:0}.abtc h3{padding-right:46px}.abtc .awh{margin:4px 0 0;font-size:13.5px;color:#a9b7cd}.abtc .abx{all:unset;box-sizing:border-box;position:absolute;right:6px;top:6px;width:44px;height:44px;text-align:center;font:400 28px/42px Archivo,sans-serif;color:#fff;cursor:pointer;border-radius:10px}.abtc .abg{all:unset;box-sizing:border-box;display:block;width:100%;min-height:44px;margin-top:14px;padding:11px 14px;border-radius:10px;border:1px solid #4a6090;color:#fff;font-weight:700;font-size:15px;line-height:1.3;text-align:center;cursor:pointer}.abtc .abg:hover,.abtc .abx:hover{background:#1f2d4d}.abtc button:focus-visible{outline:2px solid #7db1ff;outline-offset:1px}
@media(max-width:700px),(max-height:520px) and (max-width:1000px){.abtc{position:fixed;z-index:95;left:8px;right:8px;top:auto;bottom:calc(8px + env(safe-area-inset-bottom,0px));width:auto;max-width:none;max-height:min(66vh,520px)}}
@media(prefers-reduced-motion:no-preference){.abtc{animation:abtin .18s ease-out}@keyframes abtin{from{opacity:0;transform:translateY(10px)}}}`;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const place = (n, all, what) => n === 1 ? `Easiest of the ${all} ${what}` : n === all ? `Hardest of the ${all} ${what}` : `Number ${n} of ${all}, where ${all} is hardest`;
  const rating = (lv, n, all, what) => `<div class="adf"><span class="alv l${lv}">${LEVEL[lv]}</span><span class="ark">${place(n, all, what)}</span></div><div class="asc" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</div><div class="aen" aria-hidden="true"><span>Easiest</span><span>Hardest</span></div>`;
  const unit = id => { const o = ORDER[map], i = o.findIndex(q => q[0] === id); return i < 0 ? null : { level: o[i][1], label: LEVEL[o[i][1]], rank: i + 1, of: o.length, why: o[i][2] }; };
  let card = null, back = null;
  function hide() { if (!card) return; card.remove(); card = null; const b = back; back = null; if (b) b(); }
  // the card over the 3D view. o: picked = name of the machine that was pressed, go = [text, function], onClose
  function show(host, id, o = {}) {
    const u = window.PL && PL.U[id], r = u && unit(id); if (!r) return; back = null; hide();
    const c = card = document.createElement('div'); c.className = 'abt abtc'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', u.name); c.style.setProperty('--h', u.hue);
    c.innerHTML = `<h3>${esc(u.name)}</h3>${o.picked ? `<p class="awh">You pressed: ${esc(o.picked)}</p>` : ''}${rating(r.level, r.rank, r.of, 'units')}<p>${esc(u.blurb)}</p><p><b>Why ${r.label.toLowerCase()}:</b> ${esc(r.why)}</p>${o.go ? `<button type="button" class="abg">${esc(o.go[0])}</button>` : ''}<button type="button" class="abx" aria-label="Close">×</button>`;
    (matchMedia('(max-width:700px),(max-height:520px) and (max-width:1000px)').matches ? document.body : host).append(c); back = o.onClose || null;
    c.querySelector('.abx').onclick = hide; if (o.go) c.querySelector('.abg').onclick = () => { hide(); o.go[1](); }; const t = host.querySelector('.tip3d'); if (t) t.hidden = true; c.tabIndex = -1; c.focus({ preventScroll: true });
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && card) { e.stopPropagation(); hide(); } }, true); addEventListener('hashchange', hide);
  // the panel on the front page
  function plant(id) {
    const ids = Object.keys(PLANTS), p = PLANTS[id]; if (!p) return '';
    return `<div><h3>How hard is ${esc(p[0])}?</h3>${rating(p[1], ids.indexOf(id) + 1, ids.length, 'plants')}</div><div><p>${esc(p[2])}</p><p><b>Why ${LEVEL[p[1]].toLowerCase()}:</b> ${esc(p[3])}</p></div>`;
  }
  window.About = { unit, show, hide, plant, get open() { return !!card; } };
})();
