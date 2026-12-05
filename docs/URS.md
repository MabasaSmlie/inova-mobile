# User requirements

- Guests can browse and filter brand-new and pre-owned devices, compare up to three, save favourites, and sign in to purchase an available device through hosted Payfast.
- Website checkout and payment initiation require a verified customer account. Visitors can build a shopping bag before signing in.
- Checkout verifies stock, reserves the items and directs the customer to hosted payment.
- My Orders shows the payment deadline, receipts and fulfilment updates. Customers can retry payment for a reserved unpaid order, cancel eligible unpaid orders, and request eligible returns or reviews.
- The default payment deadline is 30 minutes after checkout. Expiry releases reservations and prevents payment initiation. Verified late payments go to reconciliation.
- Administrators manage device records, variant prices, photos, orders, promotions, policies, review moderation and refund records.
- Stock operations must be transactional, payments must be verified at the server, and sensitive stock identifiers and customer information must remain private.
- The store uses South African rand and works with keyboard navigation and mobile layouts. The original brief contains the complete requirements. See the implementation checklist for remaining work.

The current workflow is verified account, mixed cart, automatic stock check, immediate hosted payment, server verification, and administrator fulfilment. Products include iPhones, Apple Watches, compatible accessories and pre-packed combos. The configurable reservation defaults to 30 minutes.

The storefront supports verified-review rating filters and quantity controls for accessories and combos. Checkout displays the store's configured delivery or collection estimate. Verified customers can submit general or order-related support requests and view replies in Help Centre. Administrators resolve requests in **Customer support**, with in-app notification and audit logging.

iNova Mobile currently runs as a single retailer with one configured collection address. Marketplace sellers, multi-warehouse stock, memberships and native apps are outside the current rollout. SMS verification and additional payment options depend on approved providers and business configuration.
