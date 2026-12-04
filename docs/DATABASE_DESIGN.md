# Database design

The migrations create application tables, storage configuration, service-only access and transactional functions. Amounts use numeric with two decimal places. Orders preserve snapshots of purchased device details and prices.

```mermaid
erDiagram
  profiles ||--o| terms_acceptances : accepts
  orders ||--o{ order_status_history : records
  profiles ||--o{ addresses : saves
  products ||--o{ product_variants : has
  product_variants ||--o{ inventory : represents
  products ||--o{ product_images : displays
  profiles ||--o{ orders : owns
  orders ||--|{ order_items : contains
  inventory ||--o{ order_items : appears_in
  orders ||--o{ payments : records
  orders ||--o{ payment_events : receives
  order_items ||--o| returns : may_request
  order_items ||--o| reviews : may_review
  payments ||--o{ refunds : reconciles
  promotions ||--o{ promotion_redemptions : tracks
```

An expired reservation is treated as available for listing and reallocation. A late verified payment enters payment review if the original reservation is missing or expired. It cannot claim a device already sold or reserved for another order.
