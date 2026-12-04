# System design

The Next.js server loads the catalogue using a server-only Supabase client. The public response receives a projection with sale information and no IMEI, serial number or purchase cost. The browser stores guest selections locally and submits device IDs to the server.

```mermaid
flowchart LR
  B[Customer browser] --> N[Next.js storefront and APIs]
  A[Admin browser] --> N
  N --> S[Supabase Auth and Storage]
  N --> P[PostgreSQL]
  B --> F[Hosted Payfast checkout]
  F --> I[Instant Transaction Notification endpoint]
  I --> F
  I --> P
```

Checkout calculates prices and promotions in PostgreSQL, locks selected inventory, and generates an order reference and tracking credential. Verified notifications allocate reserved stock or flag a late payment for review. Admin status changes and refund records use database functions. Provider handoffs remain disabled without the necessary configuration.
