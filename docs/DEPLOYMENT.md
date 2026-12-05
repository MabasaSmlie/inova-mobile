# Deployment and Payfast

## GitHub and Render

1. Apply pending files in `supabase/migrations` in filename order to the target Supabase project. Back up the production database and check the migrations in staging first. Optionally load `supabase/seed.sql` for initial pricing. The seed creates no stock and preserves existing variant prices.
2. Push the source to GitHub and connect the repository as a Blueprint in Render. The Next.js service serves pages and API routes on one HTTPS origin. Supabase supplies persistent PostgreSQL, Auth and the public `product-images` storage bucket.
3. Set `NEXT_PUBLIC_SITE_URL` to the canonical Render HTTPS origin. In Supabase Auth set the same Site URL and allow `https://<your-render-host>/auth/callback`.
4. Deploy and check `/api/health` for HTTP 200. Confirm database access by signing in at `/admin` and checking the catalogue. Use the service logs in Render to investigate deployment errors.

| Render setting | Value |
| --- | --- |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start -- --hostname 0.0.0.0` |
| Port | Render injects `PORT`, which Next.js reads at startup |
| Health check | `/api/health` |

[Render web services](https://render.com/docs/web-services) · [Render health checks](https://render.com/docs/health-checks)

| Environment variable | Value |
| --- | --- |
| `NODE_VERSION` | Set by the Blueprint |
| `NEXT_PUBLIC_SITE_URL` | Public HTTPS origin |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role secret, server only |
| `INOVA_ADMIN_EMAIL` | Verified owner’s Supabase Auth email |
| `INOVA_ADMIN_USERNAME` | Optional owner sign-in alias |
| `PAYFAST_MODE`, `PAYFAST_LIVE_ENABLED` | Start with `sandbox` and `false` |
| `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE` | Sandbox merchant settings |
| `PAYFAST_TRUSTED_IP_HEADER` | Trusted ingress header for provider IP verification |
| `INOVA_TRUSTED_IP_HEADER` | Optional verified ingress header for IP rate limits |
| `INOVA_EMAIL_DISPATCH_SECRET`, `INOVA_RESEND_API_KEY`, `INOVA_EMAIL_FROM`, `INOVA_ORDER_EMAIL` | Optional transactional email and scheduled dispatch settings |

Keep secrets in Render’s environment settings and Supabase Auth configuration. The application uses Supabase API credentials and Supabase-managed JWT signing. Frontend calls use relative URLs.

## Product photography

Run `npm run audit:images` before deployment. It scans the bundled catalogue’s image assignments by content hash. Check model and colour match, viewing angles and usage rights separately. Uploaded stock photos live in Supabase Storage and can be managed under Administration → Products → Product pictures. New uploads are resized to WebP and checked against the fingerprints of previous uploads. Verify each published variant with approved photographs in production and upload device-specific photos for pre-owned stock when available.

The Blueprint uses a free Render web service. Keep Payfast credentials in Render environment settings. Use separate services and databases for sandbox and live payments.

## Payfast sandbox

1. Configure the sandbox merchant ID, merchant key and passphrase. Set `PAYFAST_MODE=sandbox`.
2. Configure `PAYFAST_TRUSTED_IP_HEADER` for the single client IP header that your trusted ingress overwrites. Verify the hosting platform's documented handling of that header and the actual Payfast notification source in staging.
3. Apply migration `022_direct_payments.sql` after all earlier migrations. Configure at least one fulfilment method and publish staging stock. Add products as a guest, select **Proceed to Payment**, and sign in or register. Confirm the bag is restored, then choose fulfilment and select **Pay Now**. The app reserves stock, saves the order, and opens Payfast. My Orders offers payment retry until the reservation expires. The Payfast notification endpoint is `/api/payfast/notify`.
4. Verify amount, merchant, signature, IP validation, the provider's server validation response, order status, and allocation. Replaying the verified event must leave the original result unchanged. Test cancellation, out-of-stock, and an expired reservation.

## Live checkout

Switch to the verified live merchant account and corresponding passphrase, set `PAYFAST_MODE=live`, and set `PAYFAST_LIVE_ENABLED=true` only after verifying the production business settings, payment notification flow, and reconciliation. The application requires both the credentials and explicit live enablement. [Payfast custom integration documentation](https://developers.payfast.co.za/docs/itn-instant-transaction-notification/)

Live customer payments go to the Payfast merchant account configured for the storefront. In the admin portal, check Payments for the order?s verified transaction and use the Payfast Dashboard for bank payouts and payout schedules. [Payfast merchant payout guide](https://payfast.io/faq/merchant-faqs/)

## Order emails

Set a strong independent dispatch secret and schedule `POST /api/notifications/dispatch` every five minutes with `Authorization: Bearer <dispatch secret>`. This runs deadline maintenance even when email delivery is disabled. Migration 012 also registers a five-minute database job when Supabase Cron is enabled. If you enable Supabase Cron after applying the migration, schedule `select public.maintain_order_deadlines()` for every five minutes in Supabase Cron.

Set the Resend API key, verified sender, and optional merchant notification address to send the queued order emails. Order and payment events are queued in the same transaction as the status update. Review unsent records in the email outbox. Transactional order email and Supabase Auth verification use separate configuration. [Resend idempotency documentation](https://resend.com/docs/dashboard/emails/idempotency-keys)

## Vercel deployment

Import the GitHub repository as a Next.js project and use the same Supabase and Payfast variables as the local application. Set the public site URL to the deployed HTTPS domain and allow its Auth callback in Supabase. Configure the payment notification endpoint at /api/payfast/notify. Use Supabase Cron or an authenticated external scheduler for deadline maintenance and order emails. Test with a sandbox merchant before enabling live payments.

Under Website Settings, enter the real delivery or collection estimate alongside the fee or address.
