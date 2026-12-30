/* Operator Arena on Cloudflare: serves the site, sells passes through Stripe Checkout and keeps the paid plants for people who paid.
   Nobody has an account or a password. A purchase makes an access key; the key opens the paid parts on the buyer's devices.
   A second, private billing code opens the Stripe page where a subscription is cancelled, so sharing a class key never shares the billing.

   Selling is open only when all three are set in Cloudflare (Settings > Variables and Secrets):
     STRIPE_KEY      a Stripe key with only the permissions listed in README.md (rk_test_... to try it out, rk_live_... to charge real cards)
     SELLER          the name of the person or company that sells
     SUPPORT_EMAIL   where customers can write
   Until then every buy button says "Not on sale yet" and every plant stays free. A test key never opens the public address. */

const DAY = 86400, STRIPE_VERSION = '2026-12-16.endive';
const PUBLIC_HOSTS = ['operatorarena.com', 'www.operatorarena.com'];
// tax: Stripe's category, online software for personal or business use; Stripe adds and files the sales tax. cents, US dollars. every: how often it renews; days: a single payment that runs out; devices: how many can use one key
export const CATALOG = {
  jobs: { of: 'arena_pass', tax: 'txcd_10103000', name: 'Operator Arena 30-day pass', text: 'All seven plants and the Instrument Shop for 30 days. Does not renew.', cents: 2900, days: 30, devices: 5 },
  proMonth: { of: 'arena_pro', tax: 'txcd_10103000', name: 'Operator Arena Pro', text: 'All seven plants and the Instrument Shop. Renews until you cancel.', cents: 999, every: 'month', devices: 5 },
  proYear: { of: 'arena_pro', tax: 'txcd_10103000', name: 'Operator Arena Pro', text: 'All seven plants and the Instrument Shop. Renews until you cancel.', cents: 7900, every: 'year', devices: 5 },
  colleges: { of: 'arena_college', tax: 'txcd_10103001', name: 'Operator Arena for one college program', text: 'Every student and instructor of one program, for one year.', cents: 490000, founding: { cents: 290000, first: 5 }, every: 'year', devices: 2000 }
};
const PAID = /^\/(lng|nh3|chem|h2|off|nuc)(\/.*)?$/;
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'customer.subscription.updated', 'customer.subscription.deleted', 'charge.refunded', 'charge.dispute.created', 'invoice.paid'];
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS passes (key TEXT PRIMARY KEY, billing TEXT NOT NULL UNIQUE, product TEXT NOT NULL, cents INTEGER NOT NULL, session TEXT UNIQUE, sub TEXT, pi TEXT, customer TEXT, live INTEGER NOT NULL, status TEXT NOT NULL, until INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS passes_sub ON passes (sub)`, `CREATE INDEX IF NOT EXISTS passes_pi ON passes (pi)`, `CREATE INDEX IF NOT EXISTS passes_customer ON passes (customer)`,
  `CREATE TABLE IF NOT EXISTS devices (key TEXT NOT NULL, id TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (key, id))`,
  `CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)`
];

const now = () => Math.floor(Date.now() / 1000);
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
class Oops extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // 30 letters that are hard to confuse
const word = n => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 240 && s.length < n) s += LETTERS[b % 30]; return s; };
const groups = s => s.match(/.{4}/g).join('-'), tidy = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const keyOf = s => { const t = tidy(s).replace(/^OA/, ''); return /^[A-Z0-9]{16}$/.test(t) ? 'OA-' + groups(t) : null; };
const billingOf = s => { const t = tidy(s).replace(/^BILL/, ''); return /^[A-Z0-9]{24}$/.test(t) ? 'BILL-' + groups(t) : null; };
const cookies = r => Object.fromEntries((r.headers.get('cookie') || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const cookie = (name, value, days) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${days * DAY}`;

let ready; const db = async env => { ready = ready || env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))).catch(e => { ready = null; throw e; }); await ready; return env.DB; };
const one = async (env, sql, ...v) => (await db(env)).prepare(sql).bind(...v).first();
const run = async (env, sql, ...v) => (await db(env)).prepare(sql).bind(...v).run();

// ---------- is selling open? ----------
const mode = env => /^[sr]k_live_/.test(env.STRIPE_KEY || '') ? 'live' : /^[sr]k_test_/.test(env.STRIPE_KEY || '') ? 'test' : null;
export const open = (env, url) => !!(mode(env) && env.SELLER && env.SUPPORT_EMAIL && !(mode(env) === 'test' && PUBLIC_HOSTS.includes(url.hostname)));

// ---------- Stripe ----------
const form = (o, pre, out = new URLSearchParams()) => { for (const k in o) { const v = o[k], n = pre ? `${pre}[${k}]` : k; if (v == null) continue; typeof v === 'object' ? form(v, n, out) : out.append(n, String(v)); } return out; };
async function stripe(env, method, path, body, idem) {
  const get = method === 'GET', q = body ? form(body) : null;
  const r = await fetch((env.STRIPE_API || 'https://api.stripe.com') + '/v1/' + path + (get && q ? '?' + q : ''), {
    method, body: get ? undefined : q, headers: { authorization: 'Bearer ' + env.STRIPE_KEY, 'stripe-version': STRIPE_VERSION, ...(get ? {} : { 'content-type': 'application/x-www-form-urlencoded' }), ...(idem ? { 'idempotency-key': idem } : {}) }
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(`Stripe ${method} ${path.split('/')[0]}: ${r.status} ${j.error?.code || j.error?.type || ''} ${j.error?.message || ''}`); e.code = r.status; throw e; }
  return j;
}
const live = env => +(mode(env) === 'live');
const founding = async env => (await one(env, `SELECT COUNT(*) AS n FROM passes WHERE product = 'colleges' AND customer IS NOT NULL AND cents = ? AND live = ?`, CATALOG.colleges.founding.cents, live(env))).n < CATALOG.colleges.founding.first;
const centsNow = async (env, id) => id === 'colleges' && await founding(env) ? CATALOG.colleges.founding.cents : CATALOG[id].cents;

// What is set up in Stripe is remembered per key, so a new sandbox or the live account starts clean.
let print; const account = async env => { if (print?.[0] !== env.STRIPE_KEY) print = [env.STRIPE_KEY, [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.STRIPE_KEY)))].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('')]; return print[1]; };
async function once(env, what, make) {
  const name = `${await account(env)} ${what}`, had = await one(env, 'SELECT value FROM settings WHERE name = ?', name); if (had) return had.value;
  const value = await make(name); await run(env, 'INSERT OR IGNORE INTO settings (name, value) VALUES (?, ?)', name, value); return value;
}
const product = (env, id) => once(env, `product ${CATALOG[id].of} ${CATALOG[id].tax}`, async () => {
  const c = CATALOG[id]; try { return (await stripe(env, 'POST', 'products/' + c.of, { tax_code: c.tax })).id; } catch (e) { if (e.code !== 404) throw e; }
  return (await stripe(env, 'POST', 'products', { id: c.of, name: c.name, description: c.text, tax_code: c.tax })).id;
});
const price = (env, id, cents) => once(env, `price ${id} ${cents}`, async () => {
  const c = CATALOG[id], key = `arena_${id}_${cents}`, had = await stripe(env, 'GET', 'prices', { lookup_keys: [key], active: true }); if (had.data?.length) return had.data[0].id;
  return (await stripe(env, 'POST', 'prices', { product: await product(env, id), currency: 'usd', unit_amount: cents, tax_behavior: 'exclusive', lookup_key: key, ...(c.every ? { recurring: { interval: c.every } } : {}) })).id;
});
// Stripe tells this address about payments, renewals, refunds, disputes and paid invoices. The site registers itself.
const hook = (env, origin) => origin.startsWith('http://') && !env.STRIPE_API ? null : // on a developer's machine Stripe has no way in
  once(env, 'hook ' + origin, async name => (await stripe(env, 'POST', 'webhook_endpoints', { url: origin + '/api/stripe', enabled_events: EVENTS, api_version: STRIPE_VERSION, description: 'Operator Arena access' }, name)).secret);

const newKey = () => 'OA-' + groups(word(16)), newBilling = () => 'BILL-' + groups(word(24));
// A college that pays an invoice for the college product gets a key for a year. The key goes on the customer in Stripe, where the seller reads it.
async function invoiced(env, id) {
  const v = await stripe(env, 'GET', 'invoices/' + encodeURIComponent(id)); if (v.status !== 'paid' || !v.amount_paid || v.parent?.subscription_details) return;
  if (!(v.lines?.data || []).some(l => (l.pricing?.price_details?.product ?? l.price?.product) === CATALOG.colleges.of)) return;
  const from = v.status_transitions?.paid_at || now();
  await run(env, `INSERT OR IGNORE INTO passes (key, billing, product, cents, session, customer, live, status, until, checked, created) VALUES (?, ?, 'colleges', ?, ?, ?, ?, 'active', ?, ?, ?)`, newKey(), newBilling(), v.amount_paid, v.id, v.customer, live(env), from + 368 * DAY, now(), now());
  const p = await one(env, 'SELECT * FROM passes WHERE session = ?', v.id);
  await stripe(env, 'POST', 'customers/' + encodeURIComponent(p.customer), { metadata: { access_key: p.key, access_until: new Date(p.until * 1000).toISOString().slice(0, 10) } });
}
// Money that went back ends what it paid for. For a subscription that also stops the next charge.
async function returned(env, charge) {
  const c = await stripe(env, 'GET', 'charges/' + encodeURIComponent(charge)); if (!c.refunded && !c.disputed) return;
  const p = c.payment_intent && await one(env, 'SELECT * FROM passes WHERE pi = ?', c.payment_intent); if (p) return sync(env, p);
  if (!c.customer) return; const { results } = await (await db(env)).prepare(`SELECT * FROM passes WHERE customer = ? AND status = 'active'`).bind(c.customer).all();
  for (const q of results) {
    if (q.session.startsWith('in_')) { if (c.amount === q.cents && c.created > q.until - 372 * DAY) await run(env, `UPDATE passes SET status = 'ended', until = ? WHERE key = ?`, now(), q.key); continue; }
    if (!q.sub) continue; const sub = await stripe(env, 'GET', 'subscriptions/' + q.sub), from = sub.items?.data?.[0]?.current_period_start ?? sub.current_period_start;
    if (sub.status !== 'canceled' && c.created > from - DAY) await stripe(env, 'DELETE', 'subscriptions/' + q.sub); // an older payment that is given back leaves the subscription alone
    await sync(env, q);
  }
}

// The one place that decides whether a purchase gives access. Stripe is always asked; the browser and the event are never believed.
async function sync(env, p) {
  if (!p.session || p.session.startsWith('in_')) return p; // a paid invoice runs for its year
  const s = await stripe(env, 'GET', 'checkout/sessions/' + encodeURIComponent(p.session), { expand: ['subscription', 'payment_intent.latest_charge'] }), t = now();
  let status = 'pending', until = 0; const sub = s.subscription, pi = s.payment_intent;
  if (s.status === 'expired') status = 'ended';
  else if (s.status === 'complete' && s.payment_status !== 'unpaid') {
    if (sub) {
      const it = sub.items?.data?.[0] || {}, from = it.current_period_start ?? sub.current_period_start, to = it.current_period_end ?? sub.current_period_end;
      // three days of slack for a renewal that arrives late, a week to fix a card that was refused
      if (sub.status === 'active' || sub.status === 'trialing') { status = 'active'; until = to + 3 * DAY; }
      else if (sub.status === 'past_due') { status = 'active'; until = from + 7 * DAY; }
      else { status = 'ended'; until = t; }
    } else {
      const ch = pi?.latest_charge; until = (ch?.created || s.created) + CATALOG[p.product].days * DAY;
      status = ch && (ch.refunded || ch.disputed) ? 'ended' : 'active'; if (status === 'ended') until = t;
    }
  }
  const n = { ...p, status, until, checked: t, sub: sub?.id || p.sub, pi: pi?.id || p.pi, customer: typeof s.customer === 'string' ? s.customer : s.customer?.id || p.customer };
  await run(env, 'UPDATE passes SET status = ?, until = ?, checked = ?, sub = ?, pi = ?, customer = ? WHERE key = ?', n.status, n.until, n.checked, n.sub ?? null, n.pi ?? null, n.customer ?? null, n.key);
  return n;
}
const good = p => !!p && p.status === 'active' && p.until > now();
async function fresh(env, p) { // events normally keep this right; asking again twice a day covers a lost one
  if (p && p.live !== live(env)) return { ...p, status: 'ended' }; // a pass from Stripe's test mode opens nothing on the live site
  if (!p || (p.status === 'ended') || p.checked > now() - (good(p) ? DAY / 2 : 60)) return p;
  try { return await sync(env, p); } catch (e) { console.error(e.message); return p; }
}

// ---------- who is asking ----------
async function device(env, p) {
  const id = word(12), t = now();
  await run(env, 'INSERT INTO devices (key, id, seen) VALUES (?, ?, ?)', p.key, id, t);
  await run(env, 'DELETE FROM devices WHERE key = ?1 AND id NOT IN (SELECT id FROM devices WHERE key = ?1 ORDER BY seen DESC, rowid DESC LIMIT ?2)', p.key, CATALOG[p.product].devices);
  return cookie('oa_pass', p.key + '.' + id, 400);
}
async function who(request, env) {
  const [k, id] = (cookies(request).oa_pass || '').split('.'), key = keyOf(k); if (!key || !id) return null;
  const p = await one(env, 'SELECT p.*, d.seen FROM passes p JOIN devices d ON d.key = p.key WHERE p.key = ? AND d.id = ?', key, id); if (!p) return null;
  if (p.seen < now() - DAY) await run(env, 'UPDATE devices SET seen = ? WHERE key = ? AND id = ?', now(), key, id);
  return fresh(env, p);
}
const show = p => ({ product: p.product, active: good(p), until: p.until, renews: !!CATALOG[p.product].every });

// ---------- requests ----------
const sameSite = (request, url) => { if (request.headers.get('origin') !== url.origin) throw new Oops('This request did not come from the site.', 403); };
async function slow(request, env, what) { if (env.LIMIT) { const { success } = await env.LIMIT.limit({ key: what + ':' + (request.headers.get('cf-connecting-ip') || '') }); if (!success) throw new Oops('Too many tries. Wait a minute and try again.', 429); } }
const mustOpen = (env, url) => { if (!open(env, url)) throw new Oops('This is not on sale yet.', 503); };

const API = {
  async 'GET config'(request, env, url, ctx) {
    const on = open(env, url), items = {};
    if (on) for (const id in CATALOG) items[id] = { cents: await centsNow(env, id), every: CATALOG[id].every || null };
    if (on) ctx.waitUntil(Promise.all([hook(env, url.origin), product(env, 'colleges')]).catch(e => console.error(e.message))); // ready before the first invoice
    return json({ open: on, test: on && mode(env) === 'test', seller: env.SELLER || null, email: env.SUPPORT_EMAIL || null, items });
  },
  async 'GET me'(request, env, url) {
    if (!open(env, url)) return json({ locks: false });
    const p = await who(request, env), out = { locks: true, pass: p ? show(p) : null };
    if (!good(p) && cookies(request).oa_new) { // paid, but the thank-you page never loaded
      const q = await fresh(env, await one(env, 'SELECT * FROM passes WHERE session = ?', cookies(request).oa_new)); if (good(q)) out.waiting = q.session;
    }
    return json(out);
  },
  async 'POST buy'(request, env, url) {
    sameSite(request, url); mustOpen(env, url); await slow(request, env, 'buy');
    const id = (await request.json().catch(() => ({}))).product, c = typeof id === 'string' && Object.hasOwn(CATALOG, id) ? CATALOG[id] : null; if (!c) throw new Oops('Pick something to buy first.');
    await hook(env, url.origin);
    await product(env, id); const cents = await centsNow(env, id), key = newKey(), billing = newBilling(), meta = { product: id, access_key: key };
    const s = await stripe(env, 'POST', 'checkout/sessions', {
      mode: c.every ? 'subscription' : 'payment', integration_identifier: 'hosted_web_0001', ui_mode: 'hosted_page', origin_context: 'web', // as in Stripe's integration plan
      managed_payments: { enabled: true }, // Stripe is the seller of record: it adds, files and pays the sales tax, for a fee
      client_reference_id: key, metadata: meta, allow_promotion_codes: true,
      line_items: [{ quantity: 1, price: await price(env, id, cents) }],
      ...(c.every ? { subscription_data: { metadata: meta, description: `${c.name}. Access key ${key}` } } : { customer_creation: 'always', payment_intent_data: { metadata: meta, description: `${c.name}. Access key ${key}` } }),
      success_url: url.origin + '/pass/?paid={CHECKOUT_SESSION_ID}', cancel_url: url.origin + '/programs/index.html'
    }, 'buy ' + key);
    await run(env, `INSERT INTO passes (key, billing, product, cents, session, live, status, created) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`, key, billing, id, cents, s.id, live(env), now());
    return json({ url: s.url }, 200, { 'set-cookie': cookie('oa_new', s.id, 7) });
  },
  // the buyer is back from Stripe. The session id is long, random and known only to them.
  async 'POST claim'(request, env, url) {
    sameSite(request, url);
    const { session } = await request.json().catch(() => ({})); let p = await one(env, 'SELECT * FROM passes WHERE session = ?', String(session || '')); if (!p) throw new Oops('We could not find that purchase.', 404);
    if (p.created < now() - 7 * DAY) throw new Oops('This page has expired. Use your access key instead.', 410);
    if (!good(p)) p = await sync(env, p);
    if (p.status === 'ended') throw new Oops('This purchase was refunded, cancelled or never paid.', 410);
    if (!good(p)) return json({ pending: true });
    const mine = await who(request, env), head = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
    if (mine?.key !== p.key) head.append('set-cookie', await device(env, p)); head.append('set-cookie', cookie('oa_new', '', 0));
    return new Response(JSON.stringify({ key: p.key, billing: p.customer ? p.billing : null, devices: CATALOG[p.product].devices, ...show(p) }), { headers: head });
  },
  async 'POST unlock'(request, env, url) {
    sameSite(request, url);
    const key = keyOf((await request.json().catch(() => ({}))).key); if (!key) throw new Oops('An access key looks like OA-ABCD-EFGH-JKMN-PQRS.');
    const p = await fresh(env, await one(env, 'SELECT * FROM passes WHERE key = ?', key)); if (!p || p.status === 'pending') throw new Oops('We do not know that key. Check every letter.', 404); if (!good(p)) throw new Oops('That key has ended.', 410);
    const mine = await who(request, env); return json(show(p), 200, mine?.key === key ? {} : { 'set-cookie': await device(env, p) });
  },
  async 'POST signout'(request, env, url) {
    sameSite(request, url); const [k, id] = (cookies(request).oa_pass || '').split('.'); if (id) await run(env, 'DELETE FROM devices WHERE key = ? AND id = ?', k, id);
    return json({ ok: true }, 200, { 'set-cookie': cookie('oa_pass', '', 0) });
  },
  // Stripe's own page: card, receipts, cancel
  async 'POST billing'(request, env, url) {
    sameSite(request, url); if (!mode(env)) throw new Oops('Billing is not switched on.', 503);
    const code = billingOf((await request.json().catch(() => ({}))).code), p = code && await one(env, 'SELECT * FROM passes WHERE billing = ?', code); if (!p || !p.customer) throw new Oops('We do not know that billing code.', 404);
    const ask = extra => stripe(env, 'POST', 'billing_portal/sessions', { customer: p.customer, return_url: url.origin + '/pass/', ...extra });
    const configuration = await once(env, 'portal ' + url.origin, async name => (await stripe(env, 'POST', 'billing_portal/configurations', { business_profile: { headline: 'Operator Arena', terms_of_service_url: url.origin + '/legal/#terms', privacy_policy_url: url.origin + '/legal/#privacy' }, features: { invoice_history: { enabled: true }, payment_method_update: { enabled: true }, customer_update: { enabled: true, allowed_updates: ['email', 'name', 'address'] }, subscription_cancel: { enabled: true, mode: 'at_period_end' } } }, name)).id);
    return json({ url: (await ask({ configuration })).url });
  },
  async 'POST stripe'(request, env, url) {
    const raw = await request.text(), sig = request.headers.get('stripe-signature') || '', t = +(sig.match(/(?:^|,)t=(\d+)/) || [])[1], sent = [...sig.matchAll(/(?:^|,)v1=([0-9a-f]{64})/g)].map(m => m[1]);
    const had = mode(env) && await one(env, 'SELECT value FROM settings WHERE name = ?', `${await account(env)} hook ${url.origin}`); if (!had) throw new Oops('Unknown', 400);
    const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(had.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']); let ok = false;
    for (const h of sent) if (await crypto.subtle.verify('HMAC', k, Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), enc.encode(t + '.' + raw))) ok = true;
    if (!ok || Math.abs(now() - t) > 300) throw new Oops('Bad signature', 400);
    const e = JSON.parse(raw), o = e.data.object, id = x => typeof x === 'string' ? x : x?.id;
    // a failure below answers 500 and Stripe sends the event again
    if (e.type === 'invoice.paid') await invoiced(env, o.id);
    else if (e.type.startsWith('charge.')) await returned(env, e.type === 'charge.refunded' ? o.id : id(o.charge));
    else { const p = await one(env, `SELECT * FROM passes WHERE ${e.type.startsWith('checkout.') ? 'session' : 'sub'} = ?`, o.id); if (p) await sync(env, p); else if (e.type.startsWith('checkout.') && o.metadata?.access_key) throw new Error('A paid session is not saved yet'); }
    return json({ ok: true });
  }
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), m = url.pathname.match(/^\/api\/([a-z]+)$/);
    if (PUBLIC_HOSTS.includes(url.hostname) && (url.protocol === 'http:' || url.hostname !== PUBLIC_HOSTS[0])) { url.protocol = 'https:'; url.hostname = PUBLIC_HOSTS[0]; return Response.redirect(url.href, 301); } // scores are kept per address, so there is one address
    if (url.pathname.startsWith('/api/')) {
      try { const f = m && API[request.method + ' ' + m[1]]; if (!f) throw new Oops('Not found', 404); return await f(request, env, url, ctx); }
      catch (e) { if (e instanceof Oops) return json({ error: e.message }, e.status); console.error(e.stack || e.message); return json({ error: 'Something went wrong on our side. You were not charged by this step. Try again in a minute.' }, 500); }
    }
    const paid = url.pathname.match(PAID);
    if (paid && open(env, url)) {
      let p = null; try { p = await who(request, env); } catch (e) { console.error(e.message); return new Response('We could not check your pass. Reload in a minute.', { status: 503, headers: { 'cache-control': 'no-store' } }); }
      if (!good(p)) return /\.(js|css|jpg|png|webp|json)$/.test(url.pathname) ? new Response('This plant needs a pass.', { status: 403, headers: { 'cache-control': 'no-store' } }) : new Response(null, { status: 302, headers: { location: '/pass/?for=' + paid[1], 'cache-control': 'no-store' } });
      const r = await env.ASSETS.fetch(request), h = new Headers(r.headers); h.set('cache-control', 'private, no-cache'); return new Response(r.body, { status: r.status, headers: h });
    }
    return env.ASSETS.fetch(request);
  }
};
