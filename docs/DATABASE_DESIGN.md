# Database design

The migrations create application tables, storage configuration, service-only access and transactional functions. Amounts use numeric with two decimal places. Orders preserve snapshots of purchased device details and prices.

```mermaid
erDiagram
  profiles ||--o| terms_acceptances : accepts
  orders ||--o{ order_status_history : records
  orders ||--o{ order_approvals : reviews
  orders ||--o{ order_revision_offers : proposes
  profiles ||--o{ addresses : saves
  products ||--o{ product_variants : has
  product_variants ||--o{ inventory : represents
  products ||--o{ product_images : displays
  profiles ||--o{ orders : owns
  orders ||--|{ order_items : contains
  inventory o|--o{ order_items : allocated_to
  orders ||--o{ payments : records
  orders ||--o{ payment_events : receives
  order_items ||--o| returns : may_request
  order_items ||--o| reviews : may_review
  payments ||--o{ refunds : reconciles
  promotions ||--o{ promotion_redemptions : tracks
```

Migration 012 stores legacy review history. Migration 013 introduced automatic stock reservation and migration 022 retires the manual approval and offer functions. Payment status is derived from the order state. Order lines retain device and price snapshots, and the selected inventory units are assigned when the order is created.

Historical orders and status transitions preserve the original order details and attribution. Customer account queries select only customer-visible fields. The payment-order function checks an attempt key so a retry can retrieve the same awaiting-payment order. Expired reservations are released in batches, while a verified late payment is recorded for reconciliation.

Migration 013 preserves historical orders and replaces manual review with server-controlled stock reservation. Migration 014 adds categories, compatibility, restock subscriptions, and pre-packed product bundles. Accessory stock totals aggregate individually reservable units to reuse the atomic reservation and payment code for mixed orders.
