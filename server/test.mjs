/* Buys, renews, cancels and refunds against a stand-in for Stripe, on the real Worker with a local database.
   Run: npm i --no-save wrangler && node server/test.mjs
   With STRIPE_MOCK=http://localhost:12111 every call is also checked by Stripe's own stripe-mock. KEEP=1 leaves it running to click through. */
import http from 'node:http'; import { spawn } from 'node:child_process'; import { createHmac } from 'node:crypto'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import assert from 'node:assert/strict';
const PORT = 8787, SP = 8788, SITE = `http://localhost:${PORT}`, STRIPE = `http://localhost:${SP}`, SECRET = 'whsec_test', DAY = 86400, t = () => Math.floor(Date.now() / 1000);
const S = {}, P = {}, calls = []; let n = 0, I, C, M, down = false;
const stripe = http.createServer(async (q, r) => {
  let b = ''; for await (const c of q) b += c; const u = new URL(q.url, STRIPE), send = (o, s = 200) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (u.pathname === '/pay') { pay(u.searchParams.get('s')); r.writeHead(302, { location: S[u.searchParams.get('s')].success.replace('{CHECKOUT_SESSION_ID}', u.searchParams.get('s')) }); return r.end(); }
  if (down) return send({ error: { message: 'down' } }, 500);
  assert.equal(q.headers.authorization, 'Bearer sk_test_x'); const f = new URLSearchParams(b); calls.push([q.method, u.pathname, f]);
  if (process.env.STRIPE_MOCK) { const m = await fetch(process.env.STRIPE_MOCK + u.pathname + u.search, { method: q.method, body: q.method === 'GET' || !b ? undefined : b, headers: { authorization: 'Bearer sk_test_123', 'content-type': 'application/x-www-form-urlencoded' } }); if (!m.ok) { const e = await m.text(); console.error('stripe-mock refused', q.method, u.pathname, e); process.exitCode = 1; } }
  if (u.pathname === '/v1/webhook_endpoints') return send({ id: 'we_1', secret: SECRET });
  if (u.pathname === '/v1/products') { P[f.get('id')] = 1; return send({ id: f.get('id') }); }
  if (u.pathname.startsWith('/v1/products/')) return P[u.pathname.slice(13)] ? assert.match(f.get('tax_code'), /^txcd_/) ?? send({ id: u.pathname.slice(13) }) : send({ error: { message: 'no such product' } }, 404);
  if (u.pathname === '/v1/prices') { if (q.method === 'GET') return send({ data: [] }); const id = 'price_' + ++n; P[id] = f; return send({ id }); }
  if (u.pathname.startsWith('/v1/invoices/')) return send(I); if (u.pathname.startsWith('/v1/charges/')) return send(C); if (u.pathname.startsWith('/v1/customers/')) { M = f; return send({}); }
  if (u.pathname.startsWith('/v1/subscriptions/')) { const x = S[u.pathname.slice(22)].subscription; if (q.method === 'DELETE') x.status = 'canceled'; return send(x); }
  if (u.pathname === '/v1/billing_portal/configurations') return send({ id: 'bpc_1' });
  if (u.pathname === '/v1/billing_portal/sessions') return send({ url: STRIPE + '/portal/' + f.get('customer') });
  if (u.pathname === '/v1/checkout/sessions') { if (f.get('managed_payments[enabled]') !== 'true' || f.has('custom_text[submit][message]')) return send({ error: { message: 'not a Managed Payments checkout' } }, 400); const id = 'cs_test_' + ++n; S[id] = { id, created: t(), status: 'open', payment_status: 'unpaid', kind: f.get('mode'), success: f.get('success_url'), every: P[f.get('line_items[0][price]')].get('recurring[interval]'), cents: +P[f.get('line_items[0][price]')].get('unit_amount'), url: `${STRIPE}/pay?s=${id}` }; return send(S[id]); }
  const id = u.pathname.match(/^\/v1\/checkout\/sessions\/(.+)$/); if (id && S[id[1]]) return send(S[id[1]]); send({ error: { message: 'no such thing' } }, 404);
});
const pay = id => { const s = S[id]; Object.assign(s, { status: 'complete', payment_status: 'paid', customer: 'cus_' + id }); if (s.kind === 'subscription') s.subscription = { id: 'sub_' + id, status: 'active', items: { data: [{ current_period_start: t(), current_period_end: t() + (s.every === 'year' ? 365 : 30) * DAY }] } }; else s.payment_intent = { id: 'pi_' + id, latest_charge: { created: t(), refunded: false, disputed: false } }; };
const event = (type, object, o = {}) => { const raw = JSON.stringify({ type, data: { object } }), at = o.at || t(); return fetch(SITE + '/api/stripe', { method: 'POST', body: raw, headers: { 'stripe-signature': `t=${at},v1=${createHmac('sha256', o.secret || SECRET).update(at + '.' + raw).digest('hex')}` } }); };
class Browser { jar = {}; async go(p, body, o = {}) { const r = await fetch(SITE + p, { method: body ? 'POST' : 'GET', redirect: 'manual', body: body && JSON.stringify(body), headers: { cookie: Object.entries(this.jar).map(c => c.join('=')).join('; '), ...(body ? { origin: o.origin || SITE } : {}) } }); for (const c of r.headers.getSetCookie()) { assert.match(c, /HttpOnly; Secure; SameSite=Lax/); const [k, v] = c.split(';')[0].split('='); if (v) this.jar[k] = v; else delete this.jar[k]; } const x = await r.text(); try { return { s: r.status, l: r.headers.get('location'), ...JSON.parse(x) }; } catch { return { s: r.status, l: r.headers.get('location'), x }; } }
  async buy(product) { const r = await this.go('/api/buy', { product }); assert.equal(r.s, 200, r.error); return r.url.split('s=')[1]; } plant = async () => (await this.go('/lng/')).s; }
const start = vars => new Promise((ok, no) => { const p = spawn('npx', ['wrangler', 'dev', '--local', '--port', PORT, '--persist-to', dir, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; const see = d => { log += d; if (/Ready on/.test(log)) ok(p); }; p.stdout.on('data', see); p.stderr.on('data', see); p.on('exit', () => no(new Error(log))); setTimeout(() => no(new Error(log)), 60000).unref(); });
const stop = p => new Promise(ok => { p.removeAllListeners('exit'); p.on('exit', () => setTimeout(ok, 500)); process.kill(-p.pid, 'SIGTERM'); });
const dir = mkdtempSync(join(tmpdir(), 'arena-')), ON = { STRIPE_KEY: 'sk_test_x', SELLER: 'Test Seller', SUPPORT_EMAIL: 'help@example.com', STRIPE_API: STRIPE }; let ok = 0; const is = (what, a, b) => { assert.deepEqual(a, b, what); ok++; console.log('ok  ' + what); };
await new Promise(r => stripe.listen(SP, r)); let w;
try {
  w = await start({ STRIPE_API: STRIPE }); let a = new Browser();
  is('nothing on sale without a key', (await a.go('/api/config')).open, false); is('plants stay free then', await a.plant(), 200); is('buying is refused then', (await a.go('/api/buy', { product: 'jobs' })).s, 503);
  const { default: worker } = await import('./worker.js'), at = async u => { const r = await worker.fetch(new Request(u), { ASSETS: { fetch: async () => new Response('page') } }, {}); return r.headers.get('location') || r.status; };
  is('www and http lead to the one address', [await at('http://www.operatorarena.com/programs/'), await at('http://operatorarena.com/'), await at('https://operatorarena.com/')], ['https://operatorarena.com/programs/', 'https://operatorarena.com/', 200]);
  is('source is not served', [(await a.go('/server/worker.js')).s, (await a.go('/wrangler.jsonc')).s, (await a.go('/.git/config')).s], [404, 404, 404]); await stop(w);

  w = await start(ON); a = new Browser(); const c = await a.go('/api/config');
  is('on sale, in test mode', [c.open, c.test, c.items.jobs.cents, c.items.proMonth.cents, c.items.proYear.cents, c.items.colleges.cents], [true, true, 2900, 999, 7900, 290000]);
  is('a paid plant sends you to the pass page', [(await a.go('/lng/')).l, (await a.go('/lng/js/units.js')).s], ['/pass/?for=lng', 403]); is('Portline is free', (await a.go('/portline/')).s, 200);
  is('another site cannot start a purchase', (await a.go('/api/buy', { product: 'jobs' }, { origin: 'https://evil.example' })).s, 403); is('unknown product', (await a.go('/api/buy', { product: 'toString' })).s, 400);

  let s = await a.buy('jobs'); is('not open before paying', [(await a.go('/api/claim', { session: s })).pending, await a.plant()], [true, 302]);
  pay(s); let p = await a.go('/api/claim', { session: s }); is('30-day pass opens the plants', [p.active, p.renews, await a.plant(), Math.round((p.until - t()) / DAY)], [true, false, 200, 30]);
  const b = new Browser(); is('wrong key', (await b.go('/api/unlock', { key: 'OA-AAAA-AAAA-AAAA-AAAA' })).s, 404); is('key works elsewhere, typed badly', [(await b.go('/api/unlock', { key: ' ' + p.key.toLowerCase().replace(/-/g, ' ') })).s, await b.plant()], [200, 200]);
  const more = []; for (let i = 0; i < 4; i++) { const x = new Browser(); await x.go('/api/unlock', { key: p.key }); more.push(x); } is('a sixth device pushes out the first', [await a.plant(), await b.plant(), await more[3].plant()], [302, 200, 200]);
  is('forged event is refused', [(await event('charge.refunded', { id: 'ch_1' }, { secret: 'x' })).status, (await event('charge.refunded', { id: 'ch_1' }, { at: t() - 900 })).status], [400, 400]);
  C = { payment_intent: 'pi_' + s, customer: 'cus_' + s, created: t() }; is('an event alone changes nothing: Stripe is asked', [(await event('charge.refunded', { id: 'ch_1', refunded: true })).status, await b.plant()], [200, 200]);
  S[s].payment_intent.latest_charge.refunded = C.refunded = true; await event('charge.refunded', { id: 'ch_1' }); is('refund ends the pass', [await b.plant(), (await b.go('/api/unlock', { key: p.key })).s], [302, 410]);

  const m = new Browser(); s = await m.buy('proMonth'); pay(s); is('closed the tab after paying: event arrives, purchase is found again', [(await event('checkout.session.completed', { id: s })).status, (await m.go('/api/me')).waiting], [200, s]);
  p = await m.go('/api/claim', { session: s }); is('monthly Pro', [p.active, p.renews, await m.plant()], [true, true, 200]);
  is('billing code opens Stripe, access key does not', [(await m.go('/api/billing', { code: p.billing })).url, (await m.go('/api/billing', { code: p.key })).s], [STRIPE + '/portal/cus_' + s, 404]);
  const sub = S[s].subscription, it = sub.items.data[0]; sub.cancel_at_period_end = true; await event('customer.subscription.updated', { id: sub.id }); is('cancelled: open until the paid time ends', await m.plant(), 200);
  sub.status = 'past_due'; it.current_period_start = t() - 2 * DAY; await event('customer.subscription.updated', { id: sub.id }); is('card refused: a week to fix it', await m.plant(), 200);
  it.current_period_start = t() - 8 * DAY; await event('customer.subscription.updated', { id: sub.id }); is('then it closes', await m.plant(), 302);
  sub.status = 'active'; it.current_period_start = t(); it.current_period_end = t() + 30 * DAY; await event('customer.subscription.updated', { id: sub.id }); is('card fixed: open again', await m.plant(), 200);
  down = true; is('Stripe down: event is asked for again, access holds', [(await event('customer.subscription.updated', { id: sub.id })).status, await m.plant()], [500, 200]); is('Stripe down: buying says so', (await m.go('/api/buy', { product: 'jobs' })).s, 500); down = false;
  C = { customer: 'cus_' + s, created: t() - 40 * DAY, refunded: true }; await event('charge.refunded', { id: 'ch_2' }); is('refunding an old payment leaves the subscription alone', [sub.status, await m.plant()], ['active', 200]);
  C.created = t(); await event('charge.refunded', { id: 'ch_2' }); is('refunding the current payment cancels it', [sub.status, await m.plant()], ['canceled', 302]);
  is('payment for a purchase that is not saved yet is asked for again', [(await event('checkout.session.completed', { id: 'cs_test_x', metadata: { access_key: 'k' } })).status, (await event('checkout.session.completed', { id: 'cs_test_y' })).status], [500, 200]);
  I = { id: 'in_1', status: 'open', amount_paid: 0, customer: 'cus_col', lines: { data: [{ pricing: { price_details: { product: 'arena_college' } } }] } }; await event('invoice.paid', { id: 'in_1' }); is('unpaid invoice makes no key', M, undefined);
  Object.assign(I, { status: 'paid', amount_paid: 290000, status_transitions: { paid_at: t() } }); await event('invoice.paid', { id: 'in_1' }); const ck = M.get('metadata[access_key]'); await event('invoice.paid', { id: 'in_1' }); const st = new Browser();
  is('paid college invoice: one key, on the customer in Stripe', [M.get('metadata[access_key]') === ck, (await st.go('/api/unlock', { key: ck })).product, await st.plant()], [true, 'colleges', 200]);
  C = { customer: 'cus_col', created: t(), amount: 290000, disputed: true }; await event('charge.dispute.created', { id: 'dp_1', charge: 'ch_3' }); is('disputed invoice ends the key', await st.plant(), 302);
  await m.go('/api/signout', {}); is('signing out forgets the device', m.jar.oa_pass, undefined);

  if (process.env.KEEP) { console.log('Running at ' + SITE); await new Promise(() => { }); }
  await stop(w); w = await start(ON); const k = new Browser(); for (let i = 0; i < 4; i++) { s = await k.buy('colleges'); pay(s); await k.go('/api/claim', { session: s }); }
  is('sixth college pays the standard price', [(await k.go('/api/config')).items.colleges.cents, S[s].cents, S[await k.buy('colleges')].cents], [490000, 290000, 490000]);
  is('Pro is one product with two prices', calls.filter(x => x[0] === 'POST' && x[1] === '/v1/products').map(x => x[2].get('id')).sort(), ['arena_college', 'arena_pass', 'arena_pro']);
  is('one webhook was registered', calls.filter(x => x[1] === '/v1/webhook_endpoints').length, 1); console.log(`${ok} checks passed`);
} catch (e) { console.error(e); process.exitCode = 1; } finally { if (w) await stop(w).catch(() => { }); process.exit(); }
