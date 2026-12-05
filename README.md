# iNova Mobile

A Next.js App Router storefront and administration portal for a South African iPhone retailer. The project uses React, TypeScript, Tailwind CSS, Lucide, Framer Motion, Supabase, Zod, Recharts and Payfast.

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

The administrator portal is at http://localhost:3000/admin. Without Supabase, the page links to a development inventory preview. Real administration requires a configured Supabase owner account. The brief did not supply delivery fees, a collection address, business email or final policies. Configure those before launch.

## Verification

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

See [setup](docs/SETUP_GUIDE.md), [administration](docs/ADMIN_GUIDE.md), [deployment](docs/DEPLOYMENT.md), [testing](docs/TESTING.md), and the [implementation checklist](docs/CHECKLIST.md).

The project has no GitHub remote or production deployment. Keep `.env.local` out of source control.
