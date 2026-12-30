# Selling passes

`worker.js` runs on Cloudflare in front of the site. It opens Stripe's checkout, makes an access key for each purchase, and keeps the six paid plants for people who paid. Prices are in `CATALOG` at the top of it.

## Switch it on

1. Cloudflare > Workers & Pages > Create application > GitHub > `operator-arena`. Leave the commands as they are and deploy. The site appears at a `workers.dev` address.
2. That Worker > Settings > Variables and Secrets. Add `STRIPE_KEY` (type Secret), `SELLER` and `SUPPORT_EMAIL` (type Text). Start with a key from a Stripe sandbox. Give the key only these permissions: write for Checkout Sessions, Products, Prices, Customers, Subscriptions, Customer portal and Webhook Endpoints; read for Charges, PaymentIntents and Invoices.
3. Buy something at the `workers.dev` address with card 4242 4242 4242 4242.
4. In the live Stripe account, turn on [Managed Payments](https://dashboard.stripe.com/settings/managed-payments) and set the support email. Without it checkout is refused.
5. Move `operatorarena.com` to the Worker (Settings > Domains & Routes), then replace the test key with a live one that has the same permissions.

Selling opens only when all three values are set. A test key never opens the public address. When selling opens, Kestrel Bay, Northgate, Halden, Saltmarsh, Skerry Deep and Cape Harrow need a pass, and so does the Instrument Shop after its first lesson and job. Remove `STRIPE_KEY` to stop selling and make everything free again; people with a running subscription must then be cancelled in Stripe.

Stripe is the seller of record (Managed Payments, 3.5% on top of its usual fees). It adds sales tax to the price, files it, and emails the receipts. Its support may refund a buyer without asking.

The site makes its own products, prices and webhook in Stripe.

## Day to day, all in Stripe

- **Refund:** refund the whole payment. The access ends by itself, and refunding the current payment of a subscription also cancels it. A partial refund changes nothing.
- **College that pays by invoice:** make a one-time (not recurring) invoice for the product "Operator Arena for one college program". Type the price yourself, because Stripe starts it at $0. If they pay by check, use More actions > Mark as paid. Managed Payments does not cover these invoices, so sales tax on them is yours to sort out. When it is paid, the customer in Stripe gets an `access_key` under Metadata, good for a year. Send it to them.
- **Lost key:** open the payment or subscription. The access key is in its description and metadata.
- **Discount:** make a promotion code. Checkout has a box for it.

## Test

`npm i --no-save wrangler && node server/test.mjs`
