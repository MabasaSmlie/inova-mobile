# Setup guide

1. Install Node.js 22 LTS from [Node.js](https://nodejs.org/en/download), reopen the terminal, and check `node -v` and `npm.cmd -v`.
2. Run `npm.cmd ci`, then copy `.env.example` to `.env.local`.
3. To enable real data, create the `inova_mobile` Supabase project. Apply the migrations in filename order using the SQL editor or Supabase CLI. Optionally run `supabase/seed.sql` to insert proposed prices. It inserts hidden products and no inventory.
4. Set the Supabase URL, public anon key and server-only service role key. Add your exact site and `/auth/callback` to Supabase Auth URL configuration, including callbacks with `?next=checkout`, `?next=pay-order` and `?next=reset-password`.
5. Register and verify your owner account, then use the Supabase SQL editor to set its profile role to admin by verified UUID. Set `INOVA_ADMIN_EMAIL` in `.env.local` to that verified email. Sign in at `/admin` using `INOVA_ADMIN_USERNAME` and the password assigned to the Supabase account. See the admin guide.
6. Run `npm.cmd run dev` and check the terminal for the local address.

If PowerShell rejects `npm.ps1`, use `npm.cmd`. If a configured catalogue fails to load, check migration order and service-role configuration. Hosted payment checkout requires HTTPS and intentionally does not operate on localhost.

In Supabase Auth, allow new users to sign up, keep Confirm email enabled, and configure a custom SMTP provider for customer verification and password reset. Supabase's built-in sender only sends to project team members. Verify registration with an address outside the project team before opening the store.

For payments, deploy the app at a public HTTPS address and set `NEXT_PUBLIC_SITE_URL` to that address. Set the Payfast mode, merchant ID, merchant key, passphrase, and a trusted client IP header supplied by your hosting proxy. Start with sandbox mode. After completing a sandbox order, sign in at `/admin/payments` and match the Payfast transaction to its order reference and customer. Set `PAYFAST_LIVE_ENABLED=true` when switching to live merchant credentials.

Apply every migration in filename order. Load the seed SQL for the proposed catalogue, including PlayStation and charging products. The seed preserves existing variant prices. Review prices and enter actual stock before publishing. Configure a delivery fee or collection address before accepting orders.

Storefront checkout requires a verified account. Customers pay immediately on Payfast and can retry in My Orders while their reservation is active. Configure the approved Terms and Privacy Policy before enabling public registration.
