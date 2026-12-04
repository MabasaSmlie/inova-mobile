# Setup guide

1. Install Node.js 22 LTS from [Node.js](https://nodejs.org/en/download), reopen the terminal, and check `node -v` and `npm.cmd -v`.
2. Run `npm.cmd ci`, then copy `.env.example` to `.env.local`.
3. To enable real data, create the `inova_mobile` Supabase project. Apply the migrations in filename order using the SQL editor or Supabase CLI. Optionally run `supabase/seed.sql` to insert proposed prices. It inserts hidden products and no inventory.
4. Set the Supabase URL, public anon key and server-only service role key. Add your exact site and `/auth/callback` to Supabase Auth URL configuration, including callbacks with `?next=checkout`, `?next=pay-order` and `?next=reset-password`.
5. Register and verify your owner account, then use the Supabase SQL editor to set its profile role to admin by verified UUID. Set `INOVA_ADMIN_EMAIL` in `.env.local` to that verified email. Sign in at `/admin` using `INOVA_ADMIN_USERNAME` and the password assigned to the Supabase account. See the admin guide.
6. Run `npm.cmd run dev` and check the terminal for the local address.

If PowerShell rejects `npm.ps1`, use `npm.cmd`. If a configured catalogue fails to load, check migration order and service-role configuration. Hosted payment checkout requires HTTPS and intentionally does not operate on localhost.

Keep Confirm email enabled in Supabase Auth and configure SMTP for customer verification and password reset. Storefront checkout requires a verified account. Assisted payment links require a verified account with the matching customer email. Configure the approved Terms and Privacy Policy before enabling public registration.