# Implementation checklist

- [x] Inspect workspace and install local runtime and dependencies.
- [x] Implement storefront, development catalogue, navigation, search and filters.
- [x] Implement product pages, comparison, local wishlist and shopping bag.
- [x] Implement signed-in checkout with Payfast hosted payment. Remove all simulated checkout routes.
- [x] Provide a development inventory preview and keep stock management in Admin Inventory.
- [x] Implement Supabase schema, account endpoints and secure guest tracking.
- [x] Implement administrator views, product and stock changes, uploads, orders, promotions, reviews, refund records and reporting.
- [x] Implement Payfast hosted checkout initiation and notification verification.
- [ ] Verify deployed Supabase authentication, storage and Payfast sandbox from a public test URL.
- [ ] Provide approved prices, product assets, stock, fulfilment settings and business policies.
- [x] Implement email dispatch and signed-in shopping list sync.
- [ ] Supply transactional email credentials and a scheduler, then verify delivery.
- [x] Add delivery address management, verified-sales popularity sorting, and admin-controlled new arrivals.
- [x] Allow image uploads for specific variants and inventory devices.
- [x] Add a promotion editor for product-specific eligibility.
- [x] Require verified accounts for order creation and payment initiation, and add terms acceptance, an address book and order status history.
- [ ] Add automated low-stock alerts. The admin dashboard already shows low-stock counts.
- [ ] Connect a GitHub repository and configure hosting.
- [ ] Complete staging acceptance tests with live-shaped traffic, licensed product photos and test merchant credentials.

## Final specification updates

- [x] Implement automatic reservation and immediate hosted payment for new orders.
- [x] Add proposed iPhone, Apple Watch and accessory prices, departments, category administration and accessory compatibility.
- [x] Support mixed orders, batch accessory stock, pre-packed combo stock and restock alerts.
- [ ] Provision approved images, commercial prices, real inventory, business policies, and delivery or collection settings.
- [ ] Apply migrations through 014 on the hosted project and run a Payfast sandbox purchase from public HTTPS.
- [ ] Exercise email verification and delivery, concurrent sessions, refund reconciliation and fulfilment on staging.
- [ ] Build a self-contained end-to-end demo for registration and simulated payments.
