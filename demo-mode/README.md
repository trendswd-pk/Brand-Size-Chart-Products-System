# Trends WD Size Chart System — Demo Mode

Standalone offline demo of the Trends WD Size Chart System. No `.env`, Supabase, Shopify, or JWT secrets required.

## Run

```bash
cd demo-mode
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build   # production build
npm start       # serve production build
```

## Demo accounts

| Role   | Email             | Password |
|--------|-------------------|----------|
| Admin  | admin@admin.com   | admin123 |
| Editor | editor@demo.com   | demo123  |
| Viewer | viewer@demo.com   | view123  |

Login page includes clickable account cards that fill credentials and sign in.

## Storage keys

Per-browser localStorage (isolated per demo user):

- Session: `demo:trends-wd-size-chart:session`
- Password overrides: `demo:trends-wd-size-chart:password-overrides`
- Data: `demo:trends-wd-size-chart:user:{userId}:{resource}`

Resources: `products`, `sizeCharts`, `posStock`, `sizeVariants`, `measurementFields`, `businessProfile`, `users`, `seeded`

## Live demo URL

After you deploy this demo, set `live_demo_url` in `demo.json`.

## What is mocked

- Auth (localStorage session)
- All CRUD data (per-user sandboxes + professional seed on first login)
- Shopify create product / verify POS / push net qty / push variant details
- Business logo upload (stored as data URL)
- Users & Access (admin sandbox list only)

## Notes

- Demo Mode banner includes **Reset demo data** (clears current user sandbox and re-seeds).
- Favicon: `/favicon.png`
- Version: 1.0.1 · Release: 2026-10-08
