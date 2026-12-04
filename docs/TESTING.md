# Testing

Run lint, TypeScript, the Node.js test suite, and a production build. The automated unit suite covers seed catalogue counts, the mandated iPhone 13 price, WhatsApp URLs, guest address validation, duplicate devices, submitted-price stripping, signature validation and tracking hashes.

Run the optional local integration scripts with `node tests/database.integration.mjs` and `node tests/browser.integration.mjs`. The database script reads `INOVA_PGLITE_MODULE` and applies the migrations in an embedded PostgreSQL instance with Supabase schema fixtures. The browser script reads `INOVA_PLAYWRIGHT_MODULE` and `INOVA_BROWSER_PATH`. Start development mode first and set `INOVA_TEST_ORIGIN` if it runs on a port other than 3000. The same-session allocation test verifies duplicate allocation protection. It does not replace a concurrent multi-connection staging test.

The staging acceptance run needs a Supabase project and a public HTTPS Payfast sandbox callback. Cover registration and reset, admin access, account isolation, product upload and publication, deliveries and collection, promotion limits, signed-in website checkout and token-based assisted payment, duplicate notifications, concurrent purchases of one device, expired and late reservations, order tracking, review moderation and refund reconciliation. Check desktop and mobile layout and keyboard access.

## Mandatory account acceptance

- Signed-out requests to quote, checkout, payment initiation and tracking must return 401.
- An account with an unverified email must be refused by the checkout API and the checkout database function.
- Check that registration stores both policy acceptances, sends an email, and returns the customer to checkout after verification.
- Use two verified staging accounts to verify that address changes, orders, payment initiation, receipts, returns and reviews are isolated.
- Check that only paid and completed orders can produce verified reviews and that the shipping timeline only includes recorded events.
- Verify the configured Payfast sandbox flow and duplicate notifications before enabling live payments.
