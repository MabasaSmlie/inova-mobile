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

PostgreSQL verifies stock, snapshots the price, and reserves published inventory atomically.


Checkout returns a signed Payfast handoff after stock reservation. The server validates the account and the database checks ownership, reservation and deadline. Verified provider notifications sell the reserved device or flag the transaction for reconciliation. The deadline job releases expired reservations and queues reminders. In-app notifications work independently of the email sender.

## Final checkout and mixed catalogue

Migrations 013 and 014 replace manual review for new purchases, add departments and accessory compatibility, and preserve historical decisions and payments. Customers must verify their email before placing an order. Checkout locks and reserves published stock using the configured fee and price. It sends the customer to hosted Payfast and releases unpaid stock when the reservation expires. Staff process the verified paid order.

Configure delivery fees and a real collection location as applicable. Proposed prices are seeded on hidden products. Publish only owner-approved prices and verified stock.
