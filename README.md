# Trends WD Size Chart System

**Version 1.1.0** · Released 2026-12-22

Internal operations platform for **Trends WD** — garment size charts, product catalog, POS stock, and Shopify-ready exports. Built with **Next.js 14**, **Supabase (PostgreSQL)**, and **Tailwind CSS**.

![Dashboard](Documentation/images/02-dashboard.png)

---

## Screenshots

### Login & navigation

| Login | Sidebar |
|-------|---------|
| ![Login](Documentation/images/01-login.png) | ![Sidebar](Documentation/images/14-sidebar-open.png) |

### Core pages

| Dashboard | Products Details |
|-----------|------------------|
| ![Dashboard](Documentation/images/02-dashboard.png) | ![Products](Documentation/images/03-products-details.png) |

| Women Size Chart | Kids Size Chart |
|------------------|-----------------|
| ![Women](Documentation/images/05-women-size-chart.png) | ![Kids](Documentation/images/06-kids-size-chart.png) |

| POS Stock | Add stock |
|-----------|-----------|
| ![POS Stock](Documentation/images/07-pos-stock.png) | ![Add POS](Documentation/images/08-pos-stock-add.png) |

### Settings & profile

| Variants | Measurements |
|----------|--------------|
| ![Variants](Documentation/images/09-settings-variants.png) | ![Measurements](Documentation/images/10-settings-measurements.png) |

| Shopify Stores | Users & Access |
|----------------|----------------|
| ![Shopify Stores](Documentation/images/11-settings-shopify-stores.png) | ![Users](Documentation/images/12-settings-users-access.png) |

| Profile | |
|---------|-|
| ![Profile](Documentation/images/13-profile.png) | |

### Mobile

| Dashboard | Navigation | Products |
|-----------|------------|----------|
| ![Mobile dashboard](Documentation/images/15-mobile-dashboard.png) | ![Mobile nav](Documentation/images/16-mobile-nav.png) | ![Mobile products](Documentation/images/17-mobile-products.png) |

Full index: [`Documentation/images/SCREENSHOT-INDEX.md`](Documentation/images/SCREENSHOT-INDEX.md) · Client guides: [`Documentation/`](Documentation/)

---

## Features

### Dashboard
- Operations overview — products, size charts, POS stock, STR stock, and Shopify stores
- Header business name and logo return to the Dashboard from any page
- Product workflow and Women / Kids size chart readiness, shown side by side when the screen is wide enough
- Needs attention list, recent products, brand stock, and pending charts
- Cards and rows open the matching list

### Products Details
- Catalog: item code, title, stuff, category, type, prices, discount %, variant grams
- **Details** and **Variants** tabs (colors, sizes, SKU, per-variant pricing)
- Status workflow: **Pending → Processing → Updated**
- Search, advanced filters, pagination
- Shopify CSV export and product create / push

### Size charts (Women & Kids)
- Search, status filter, pagination
- Multi-garment entries (shirt, trouser, shalwar, dupatta, or custom types)
- **Pending → Updated** workflow and **PNG export**

### POS Stock
- Search, column filters, sorting, column visibility
- Add / edit / delete; bulk import; CSV export
- Shopify SKU verify, net qty push, variant details sync

### Settings
- **Variants** — sizes and garment types
- **Measurements** — shirt / bottom / dupatta fields
- **Shopify Stores** — connect store domains; same server app credentials
- **Users & Access** — per-page permissions (admin)
- **Profile** — business name, logo, password

### Platform
- Email + password login (HTTP-only JWT cookie)
- Roles: **Admin**, **Editor**, **Viewer**
- Dark / light theme, responsive layout
- Vercel Cron endpoint at `/api/cron` (secured with `CRON_SECRET`)

---

## Repo layout

| Path | Purpose |
|------|---------|
| `/` (root) | Production app (Supabase + Shopify) |
| [`demo-mode/`](demo-mode/) | Offline portfolio demo (localStorage, no `.env`) |
| [`Documentation/`](Documentation/) | Client-facing docs + screenshots |
| [`database/schema.sql`](database/schema.sql) | Full Supabase setup |

---

## Tech stack

| Layer | Technology |
|--------|------------|
| Framework | [Next.js 14](https://nextjs.org/) (App Router), TypeScript |
| UI | [Tailwind CSS](https://tailwindcss.com/), [Lucide](https://lucide.dev/) |
| Database | [Supabase](https://supabase.com/) (PostgreSQL) |
| Auth | bcryptjs + [jose](https://github.com/panva/jose) |
| Integrations | Shopify Admin API |
| Cron | Vercel Cron → `/api/cron` |
| Hosting | [Vercel](https://vercel.com/) (recommended) |

---

## Quick start (production app)

### Prerequisites

- **Node.js** 18+
- A **Supabase** project
- Optional: Shopify custom app credentials

### 1. Clone and install

```bash
git clone <your-repo-url>
cd Brand-Size-Chart-Products-System
npm install
```

### 2. Database

1. Supabase → **SQL Editor → New query**
2. Run [`database/schema.sql`](database/schema.sql) in full

See [`database/README.md`](database/README.md).

### 3. Environment

```bash
cp .env.example .env.local
```

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` key (**server only**) |
| `JWT_SECRET` | 32+ character session signing secret |
| `CRON_SECRET` | Bearer token for `/api/cron` |
| `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET` | Shopify custom app credentials (same app for every store) |
| Shopify store domains | Connect in **Settings → Shopify Stores** (paste `*.myshopify.com`) |
| `SHOPIFY_STORE_DOMAIN` | Optional legacy fallback if no store is connected yet |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | Optional legacy Admin API token |

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Field | Default (change after first login) |
|-------|-------------------------------------|
| Email | `admin@admin.com` |
| Password | `admin123` |

```bash
npm run build && npm run start
```

---

## Demo Mode (offline)

No Supabase, Shopify, or `.env` required — ideal for portfolio / client walkthroughs.

```bash
cd demo-mode
npm install
npm run dev
```

Login screen shows **Admin / Editor / Viewer** account cards. Data is stored per user in the browser (`localStorage`).

After you deploy the demo, set `live_demo_url` in [`demo-mode/demo.json`](demo-mode/demo.json).

Recapture docs screenshots:

```bash
cd demo-mode
npm run screenshots   # writes to Documentation/images/
```

---

## Application routes

| Page | Route |
|------|--------|
| Dashboard | `/` |
| Products Details | `/products-details` |
| Women Size Chart | `/women-size-chart` |
| Kids Size Chart | `/kids-size-chart` |
| POS Stock | `/pos-stock` |
| Settings → Variants | `/settings/variants` |
| Settings → Measurements | `/settings/measurements` |
| Settings → Shopify Stores | `/settings/shopify-stores` |
| Users & Access | `/settings/users-access` |
| Profile | `/profile` |
| Login | `/login` |
| Cron (Vercel) | `/api/cron` |

**URL filters:** `/products-details?status=Pending` · `/women-size-chart?status=Updated` (same pattern for kids)

---

## User roles

| Role | Access |
|------|--------|
| **Admin** | Full access; users, branding, all data |
| **Editor** | Create / edit on permitted pages |
| **Viewer** | Read-only on permitted pages |

Permissions live under **Settings → Users & Access**.

---

## Project structure

```
├── app/                    # Production App Router + API routes
├── components/             # Dashboard, products, size charts, POS stock
├── context/                # Auth, branding, variants, measurements
├── database/schema.sql     # Supabase setup
├── demo-mode/              # Offline Demo Mode app
├── Documentation/          # Guides + images/
├── lib/                    # Data, export, permissions, Shopify
├── middleware.ts
└── vercel.json             # Function limits + cron schedule
```

---

## Database tables

| Area | Tables |
|------|--------|
| Auth | `app_users`, `user_permissions` |
| Branding | `app_business_profile` + `branding-assets` storage |
| Settings | sizes, garment types, measurement field tables |
| Size charts | `size_charts` |
| Products | `product_details` |
| POS stock | `pos_stock` |

---

## Deployment (Vercel)

1. Push to GitHub and import in [Vercel](https://vercel.com).
2. Add env vars from `.env.local` (including `CRON_SECRET`).
3. Deploy. Cron runs daily at `0 10 * * *` (UTC) against `/api/cron`.

**Checklist**

- [ ] `database/schema.sql` applied
- [ ] Strong `JWT_SECRET` and `CRON_SECRET`
- [ ] Default admin password changed
- [ ] Profile branding set (defaults to Trends WD)
- [ ] Shopify credentials if using POS sync
- [ ] `npm run build` passes

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Run production server |
| `npm run lint` | ESLint |
| `demo-mode` → `npm run screenshots` | Playwright → `Documentation/images/` |

---

## Documentation

- Guides: [`Documentation/index.md`](Documentation/index.md)
- Version: [`Documentation/APP-VERSION.md`](Documentation/APP-VERSION.md)
- Changelog: [`Documentation/CHANGELOG.md`](Documentation/CHANGELOG.md)

---

## Troubleshooting

| Issue | Check |
|-------|--------|
| Login fails | `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, schema applied |
| Empty lists | Supabase URL / anon key, RLS from `schema.sql` |
| Logo upload fails | `branding-assets` bucket exists |
| Permission denied | Role + page permissions under Users & Access |
| Shopify sync fails | Store domain + client credentials or Admin token |
| Cron 401 | `CRON_SECRET` set in Vercel; Authorization Bearer header |

---

## License

Proprietary — © Trends WD. All rights reserved.
