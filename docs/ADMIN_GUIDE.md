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
- Configure delivery fees, collection, policies, and the reservation window under Website Settings. The default reservation window is 30 minutes. Blank fulfilment options are unavailable at checkout.
- Move verified orders through processing and the appropriate delivery or collection statuses. For a late or duplicate payment in review, issue the full refund in Payfast and record its reference under **Payments**. Reconciliation refunds stay outside verified sales totals.
- Review return eligibility, record receipt after physical inspection, then submit an approved refund through Payfast and record its provider reference. Customer refunds recorded here do not send money through Payfast.
- Filter daily revenue and export CSV from Sales Reports. Reports use verified live Payfast payments and recorded refunds.

## Automatic checkout and departments

- Add and archive categories in Categories. Assign the category ID and product type in Products.
- Enter watch case size, connectivity, and material on the variant. Record compatible device models in the compatibility editor.
- In Accessory and combo stock, receive physical stock by quantity. To sell a pre-packed combo, configure its components and price, then receive the assembled units separately.
- Customers go directly to Payfast after automatic stock reservation. Process only orders with verified payment in Orders.
