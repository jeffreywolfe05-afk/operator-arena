# Selling passes

`worker.js` runs on Cloudflare in front of the site. It opens Stripe's checkout, makes an access key for each purchase, and keeps the six paid plants for people who paid. Prices are in `CATALOG` at the top of it.

## Switch it on

1. Cloudflare > Workers & Pages > Create application > GitHub > `operator-arena`. Leave the commands as they are and deploy. The site appears at a `workers.dev` address.
2. That Worker > Settings > Variables and Secrets. Add `STRIPE_KEY` (type Secret), `SELLER` and `SUPPORT_EMAIL` (type Text). Start with Stripe's test key, `sk_test_...`.
3. Buy something at the `workers.dev` address with card 4242 4242 4242 4242.
4. Move `operatorarena.com` to the Worker (Settings > Domains & Routes), then replace the test key with the live one.

Selling opens only when all three values are set. A test key never opens the public address. When selling opens, Kestrel Bay, Northgate, Halden, Saltmarsh, Skerry Deep and Cape Harrow need a pass, and so does the Instrument Shop after its first lesson and job. Remove `STRIPE_KEY` to stop selling and make everything free again; people with a running subscription must then be cancelled in Stripe.

The site registers its own Stripe webhook at the first purchase on each address.

## Day to day, all in Stripe

- **Refund:** refund the payment. A 30-day pass ends by itself. For Pro or a college, also cancel the subscription immediately.
- **Lost key:** open the payment or subscription. The access key is in its description and metadata.
- **Discount:** make a promotion code. Checkout has a box for it.

## Test

`npm i --no-save wrangler && node server/test.mjs`
