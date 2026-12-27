/* My pass: the thank-you page after paying, the wall in front of a paid plant, and the place to enter a key or cancel. */
{
  const $ = i => document.getElementById(i), root = $('root'), Q = new URLSearchParams(location.search), PLANT = { lng: 'Kestrel Bay LNG', nh3: 'Northgate Ammonia', chem: 'Halden Chemicals', h2: 'Saltmarsh Hydrogen', off: 'Skerry Deep', nuc: 'Cape Harrow Nuclear', inst: 'the Instrument Shop' };
  const NAME = { jobs: '30-day pass', proMonth: 'Pro, monthly', proYear: 'Pro, yearly', colleges: 'College program' }, want = Object.hasOwn(PLANT, Q.get('for') || '') ? Q.get('for') : '';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), day = t => new Date(t * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  let tt; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2600); };
  const get = p => fetch('../api/' + p).then(r => r.ok ? r.json() : null).catch(() => null);
  const post = async (p, body) => { let r, o; try { r = await fetch('../api/' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); o = await r.json(); } catch { throw new Error('No answer from the site. Check your connection and try again.'); } if (!r.ok) throw new Error(o.error); return o; };
  const plants = `<div class="row"><a class="btn" href="${want ? `../${want}/index.html` : '../index.html#maps'}">${want ? 'Open ' + PLANT[want] : 'Choose a plant'}</a></div>`;
  const keyBox = v => `<form class="box" id="kf"><h2 style="font-size:24px">I have an access key</h2><label class="f">Access key<input type="text" id="k" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="OA-" value="${esc(v || '')}"></label><p class="err" id="ke" role="alert" hidden></p><button class="btn" type="submit">Use this key</button></form>`;
  const billBox = `<form class="box" id="bf"><h2 style="font-size:24px">Cancel or change billing</h2><p>Enter your private billing code. Stripe opens, where you can cancel, change the card or get a receipt.</p><label class="f">Billing code<input type="text" id="b" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="BILL-"></label><p class="err" id="be" role="alert" hidden></p><button class="btn alt" type="submit">Open billing</button></form>`;
  const saved = () => { try { return localStorage.getItem('arena.billing') || ''; } catch { return ''; } };
  function wire() {
    if ($('kf')) $('kf').onsubmit = async e => { e.preventDefault(); $('ke').hidden = true; try { await post('unlock', { key: $('k').value }); if (want) location.href = `../${want}/index.html`; else { history.replaceState(null, '', '.'); start(); } } catch (x) { $('ke').textContent = x.message; $('ke').hidden = false; } };
    if ($('bf')) { $('b').value = saved(); $('bf').onsubmit = async e => { e.preventDefault(); $('be').hidden = true; try { location.href = (await post('billing', { code: $('b').value })).url; } catch (x) { $('be').textContent = x.message; $('be').hidden = false; } }; }
    root.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); } catch { toast('Press and hold the code to copy it.'); } });
    if ($('out')) $('out').onclick = async () => { try { await post('signout'); start(); } catch (x) { toast(x.message); } };
  }
  function thanks(p, session) {
    if (p.billing) try { localStorage.setItem('arena.billing', p.billing); } catch { }
    const team = p.product === 'colleges', link = `${location.origin}/pass/#key=${p.key}`;
    root.innerHTML = `<h1>You're in</h1><p class="lead">${NAME[p.product]}. Every plant and the whole Instrument Shop are open on this device${p.renews ? '' : ` until ${day(p.until)}`}.</p>${plants}
      <div class="box"><h2 style="font-size:24px">${team ? 'Your class key' : 'Your access key'}</h2><p>${team ? 'Give this to your students and instructors. Each person enters it once.' : `This opens your pass on your other devices, up to ${p.devices} at a time. Save it now.`}</p><p class="key">${esc(p.key)}</p><div class="row"><button class="btn" type="button" data-copy="${esc(p.key)}">Copy the key</button><button class="btn alt" type="button" data-copy="${esc(link)}">Copy a link that fills it in</button></div></div>
      ${p.billing ? `<div class="box"><h2 style="font-size:24px">Your private billing code</h2><p>${p.renews ? 'You need this to cancel or change your card.' : 'You need this to see your receipt again.'} ${team ? 'Do not give it to students.' : 'Do not share it.'}</p><p class="key">${esc(p.billing)}</p><div class="row"><button class="btn alt" type="button" data-copy="${esc(p.billing)}">Copy the billing code</button></div></div>` : ''}`;
    history.replaceState(null, '', '?paid=' + encodeURIComponent(session)); wire();
  }
  async function claim(session, n = 0) {
    try { const p = await post('claim', { session }); if (!p.pending) return thanks(p, session); }
    catch (x) { root.innerHTML = `<h1>My pass</h1><p class="lead err">${esc(x.message)}</p>${keyBox()}`; return wire(); }
    root.innerHTML = `<h1>Your payment is on its way</h1><p class="lead">${n < 8 ? 'This usually takes a few seconds. Keep this page open.' : 'Your bank is taking longer. Open this page again later on this device and your key will be here.'}</p>`;
    if (n < 8) setTimeout(() => claim(session, n + 1), 3000);
  }
  async function start() {
    const h = location.hash.match(/^#key=([\w-]+)/); if (Q.get('paid') && !h && location.search.includes('paid=')) return claim(Q.get('paid'));
    const [me, shop] = await Promise.all([get('me'), get('config')]);
    if (!me || !me.locks) { root.innerHTML = `<h1>Everything is free right now</h1><p class="lead">Passes are not on sale yet, so you do not need one. Every plant is open.</p>${plants}${billBox}`; return wire(); }
    if (me.waiting) return claim(me.waiting);
    const p = me.pass, mail = shop && shop.email ? `<p class="sm">Lost your key? Write to <a href="mailto:${esc(shop.email)}">${esc(shop.email)}</a> from the address you paid with.</p>` : '';
    if (p && p.active) root.innerHTML = `<h1>My pass</h1><p class="lead">${NAME[p.product]}. ${p.renews ? 'Active on this device.' : `Open until ${day(p.until)}.`}</p>${plants}${billBox}${mail}<button class="lk" type="button" id="out">Remove the pass from this device</button>`;
    else root.innerHTML = `<h1>${want ? `${PLANT[want].replace(/^the /, 'The ')} needs a pass` : p ? 'Your pass has ended' : 'My pass'}</h1><p class="lead">${want === 'inst' ? 'The first lesson and the first job are free. A pass opens the rest, and all seven plants.' : 'Portline and its 20 assignments are always free. A pass opens all seven plants and the whole Instrument Shop.'}</p>
      <div class="plans"><a class="btn" href="../programs/index.html#jobs">30 days for $29, does not renew</a><a class="btn alt" href="../programs/index.html#pro">Pro, $9.99 a month or $79 a year</a><a class="btn alt" href="../programs/index.html#classes">For a college program</a><a class="btn alt" href="../portline/index.html">Play Portline free</a></div>${keyBox(h && h[1])}${billBox}${mail}`;
    wire();
  }
  start();
}
