# iNova Mobile

A Next.js storefront and administration portal for a South African electronics retailer selling iPhones, Apple Watches, PlayStation consoles and accessories. The project uses React, TypeScript, Tailwind CSS, Supabase and Payfast.

## Run locally

Use Node.js 22 LTS with npm. On Windows you can install the LTS release from [Node.js](https://nodejs.org/en/download) or use the project-local runtime if present.

```powershell
npm.cmd ci
npm.cmd run dev
```

If you are using the workspace-local Node.js runtime on Windows, add it to the current terminal before running npm.

```powershell
$inovaNode = Get-ChildItem .runtime -Directory -Filter 'node-v*-win-x64' | Select-Object -First 1
$env:Path = $inovaNode.FullName + ';' + $env:Path
npm.cmd run dev -- --webpack --hostname 127.0.0.1
```

Open http://localhost:3000. Without Supabase in `.env.local`, development mode shows a sample catalogue for browsing. The sample catalogue has proposed prices and illustrative artwork. With the database configured, verified customers place unpaid orders. Checkout checks and reserves published stock, then opens Payfast. Administrators process verified paid orders. The configured Payfast merchant handles payment details.

Copy `.env.example` to `.env.local`, then add your Supabase project URL, anon key and server-only service-role key. Apply all files in `supabase/migrations` in filename order and optionally apply `supabase/seed.sql`. The seed uses the brief’s demonstration prices for new entries and preserves existing variant prices. Before publishing, use the admin dashboard to review pricing, add actual inventory and configure delivery or collection.

Open http://localhost:3000/admin. Follow the [admin setup instructions](docs/SETUP_GUIDE.md) to configure a verified administrator account. For sandbox payments, deploy the app to a public HTTPS address and configure the Payfast settings in `.env.local` using the example file. Confirm that the verified Payfast notification updates the order before enabling live payments.

## Verification

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run audit:images
npm.cmd run build
```

See [setup](docs/SETUP_GUIDE.md), [administration](docs/ADMIN_GUIDE.md), [deployment](docs/DEPLOYMENT.md), [testing](docs/TESTING.md), and the [implementation checklist](docs/CHECKLIST.md).

Keep `.env.local` out of source control.
