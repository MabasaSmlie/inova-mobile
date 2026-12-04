# Deployment and Payfast

## GitHub and Render

1. Push the project to a GitHub repository. Keep local environment files out of Git.
2. In Render, create a Blueprint and connect the GitHub repository. The root `render.yaml` defines a Node web service and its build and start commands.
3. Enter the Supabase connection settings and the verified owner email in Render. Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS origin assigned to the service, then use that same origin for the Supabase Auth site URL and callback allowlist.
4. Apply the Supabase migrations before using the storefront. After the first deploy, check the catalogue and sign in at `/admin`.

The Blueprint uses a free Render web service. Keep Payfast credentials in Render environment settings. Use separate services and databases for sandbox and live payments.

## Payfast sandbox

1. Configure the sandbox merchant ID, merchant key and passphrase. Set `PAYFAST_MODE=sandbox`.
2. Configure `PAYFAST_TRUSTED_IP_HEADER` for the single client IP header that your trusted ingress overwrites. Verify the hosting platform's documented handling of that header and the actual Payfast notification source in staging.
3. Configure at least one fulfilment method and add staging stock. Open checkout, review the total, and pay on the official Payfast sandbox page. The notification endpoint is `/api/payfast/notify`.
4. Verify amount, merchant, signature, IP validation, the provider's server validation response, order status, and allocation. Replaying the verified event must leave the original result unchanged. Test cancellation, out-of-stock, and an expired reservation.

## Live checkout

Switch to the verified live merchant account and corresponding passphrase, set `PAYFAST_MODE=live`, and set `PAYFAST_LIVE_ENABLED=true` only after verifying the production business settings, payment notification flow, and reconciliation. The application requires both the credentials and explicit live enablement. [Payfast custom integration documentation](https://developers.payfast.co.za/docs/itn-instant-transaction-notification/)

Live customer payments go to the Payfast merchant account configured for the storefront. In the admin portal, check Payments for the order?s verified transaction and use the Payfast Dashboard for bank payouts and payout schedules. [Payfast merchant payout guide](https://payfast.io/faq/merchant-faqs/)

## Order emails

Set the Resend API key, verified sender, optional merchant notification address and a strong independent dispatch secret using the email variables in `.env.example`. Configure a scheduler to call `POST /api/notifications/dispatch` every few minutes with `Authorization: Bearer <dispatch secret>`. Live order and payment events are queued in the same database transaction as the update. Pending mail retries for up to 23 hours. Review unsent records in the email outbox. Supabase Auth manages its own verification and reset email configuration. [Resend idempotency documentation](https://resend.com/docs/dashboard/emails/idempotency-keys)
