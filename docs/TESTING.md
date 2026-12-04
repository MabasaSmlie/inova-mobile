# Testing

Run lint, TypeScript, the Node.js test suite, and a production build. The automated unit suite covers seed catalogue counts, the mandated iPhone 13 price, WhatsApp URLs, guest address validation, duplicate devices, submitted-price stripping, signature validation and tracking hashes.

Run the optional local integration scripts with `node tests/database.integration.mjs` and `node tests/browser.integration.mjs`. The database script reads `INOVA_PGLITE_MODULE` and applies the migrations in an embedded PostgreSQL instance with Supabase schema fixtures. The browser script reads `INOVA_PLAYWRIGHT_MODULE` and `INOVA_BROWSER_PATH`. Start development mode first and set `INOVA_TEST_ORIGIN` if it runs on a port other than 3000. The same-session allocation test verifies duplicate allocation protection. It does not replace a concurrent multi-connection staging test.

The staging acceptance run needs a Supabase project and a public HTTPS Payfast sandbox callback. Cover registration and reset, admin access, account isolation, product upload and publication, deliveries and collection, promotion limits, signed-in website checkout and token-based assisted payment, duplicate notifications, concurrent purchases of one device, expired and late reservations, order tracking, review moderation and refund reconciliation. Check desktop and mobile layout and keyboard access.
