# Administrator guide

Create and verify the owner in Supabase Auth using the intended administrator password. Set `INOVA_ADMIN_EMAIL` to the owner's email and `INOVA_ADMIN_USERNAME` to their sign-in username. In the Supabase SQL editor, promote the owner using their verified Auth user ID. Then sign in at `/admin` with the username and password.

```sql
update public.profiles
set role = 'admin'
where user_id = 'replace-with-the-verified-owner-uuid';
```

- Add a product, then create its physical storage, colour and condition variants. Inventory records represent individual devices. Use unique SKUs. Set active visibility only after prices and actual stock are approved.
- In Inventory, use Stock status to view in-stock, unavailable, reserved or sold devices. Open a device to update its availability.
- To display a Daily Deal, activate a promotion, give it an expiry date and enable **Show in Daily Deals**. Use Website settings to add a promotional banner.
- Save a promotion, then use **Save eligible products** to restrict its discount code to the listed product IDs. Leave the field blank for a storewide promotion.
- Manage variant prices and optional discounts from Products. Device-level price overrides are managed from Inventory. Hide a product to archive it from the storefront.
- Upload a JPEG, PNG or WebP image under 4.5 MB using the product ID. Enter a variant ID or inventory device ID to attach a photo to a specific option or device. Use your own approved product images in production.
- Use WhatsApp Orders to quote and reserve stock for an assisted order. Share the private Payfast link with the customer through WhatsApp. It is valid for 30 minutes.
- Configure delivery fees, collection and policies under Website Settings. Blank fulfilment options are unavailable at checkout.
- Move verified orders through processing and the appropriate delivery or collection statuses. Reconcile payment-review orders manually before fulfilment.
- Review return eligibility, record receipt after physical inspection, then submit an approved refund through Payfast and record its provider reference. Customer refunds recorded here do not send money through Payfast.
- Filter daily revenue and export CSV from Sales Reports. Reports use verified live Payfast payments and recorded refunds.
