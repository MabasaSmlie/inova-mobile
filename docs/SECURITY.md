# Security design

- The Supabase service-role key is server-only. Application tables have row-level security enabled and exclude browser roles. Server endpoints return scoped fields and check ownership or admin membership.
- The checkout uses product IDs and measures price, promotion eligibility, availability and fulfilment on the server. Users must review the quoted total before hosted payment. An expected-total mismatch prevents reservation.
- Tracking keys use 32 random bytes and are stored as SHA-256 hashes. Treat the plaintext tracking key as a secret.
- Payfast notifications require a configured trusted ingress header, matching merchant, signature, source address, provider validation, amount and transaction reference. Notifications are idempotent. Payment returns only display status guidance.
- Set INOVA_TRUSTED_IP_HEADER to a single client IP header overwritten by trusted ingress. The PostgreSQL rate limiter also groups email-based requests by a keyed hash. Periodically delete rate-limit rows outside your retention window.
- Take regular encrypted database and Storage backups and test restoration in staging.
- Keep auth signup limits, hosting throttles, transactional email, and alerting configured when preparing for launch. Admin audit writes have their own error reporting. Use isolated credentials and stock for sandbox testing.
