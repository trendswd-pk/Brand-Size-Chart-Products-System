# ShaPosh Size Chart System

An internal operations platform for **ShaPosh** to manage garment size charts, product catalog data, and Shopify-ready exports. Built with **Next.js 14**, **Supabase (PostgreSQL)**, and **Tailwind CSS**.

The app supports role-based access for teams that measure garments, maintain product details, and export data for e-commerce workflows.

---

## Features

### Dashboard
- **Product overview** — total products with **Pending**, **Processing**, and **Updated** counts; cards link to the filtered Products Details list
- **Size chart overview** — Women and Kids counts by **Updated** vs **Not Updated**
- Status filter (all / updated / pending) with mobile-friendly filter panel

### Products Details
- Full product catalog: item code, title, stuff, category, type, retail/sale prices, discount %, variant grams
- Rich **Details** tab (description fields) and **Variants** tab (colors, sizes, SKU, per-variant pricing)
- Product status workflow: **Pending → Processing → Updated**
- Search across item code, title, stuff, category, type, and status
- Advanced filters (status, category, stuff, type, discount %)
- Pagination (25 / 50 records per page)
- **Shopify CSV export** — single product or bulk export of filtered results
- Mobile card layout; desktop table with sticky columns

### Size charts (Women & Kids)
- Separate list pages with search, status filter, and pagination
- Multi-garment entries (shirt, trouser, shalwar, dupatta, or custom types from Settings)
- **Pending → Updated** status workflow
- **PNG export** (women: sizes as columns; kids: sizes as rows)
- Article code detail modal and full-screen add/edit form
- Mobile card layout; desktop table view

### Settings
- **Variants** — women/kids size labels, garment types, and measurement profiles
- **Measurements** — shirt, bottom, and dupatta field definitions (with auto-select)
- **Users & Access** — per-page view / edit / delete permissions (admin)
- **Profile** — business name, logo upload, password change

### Platform
- Email + password login with HTTP-only JWT session cookie
- Roles: **Admin**, **Editor**, **Viewer**
- Route guards and sidebar driven by per-page permissions
- Dark / light theme with branded sidebar and login screen
- Responsive layout for mobile and desktop

---

## Tech stack

| Layer | Technology |
|--------|------------|
| Framework | [Next.js 14](https://nextjs.org/) (App Router), TypeScript |
| UI | [Tailwind CSS](https://tailwindcss.com/), [Lucide](https://lucide.dev/) |
| Database | [Supabase](https://supabase.com/) (PostgreSQL) |
| Auth | bcryptjs + [jose](https://github.com/panva/jose) (session cookie) |
| Analytics | [Vercel Analytics](https://vercel.com/docs/analytics) & Speed Insights |
| Hosting | [Vercel](https://vercel.com/) (recommended) |

---

## Quick start

### Prerequisites

- **Node.js** 18 or newer
- A **Supabase** project (free tier is sufficient)

### 1. Clone and install

```bash
git clone <your-repo-url>
cd ShaPosh-Size-Chart-System
npm install
```

### 2. Database (single SQL file)

1. In Supabase, open **SQL Editor → New query**.
2. Paste and run the entire file: [`database/schema.sql`](database/schema.sql).

This creates all tables, RLS policies, storage bucket for logos, default seed data (sizes, garment types, measurements), and a default admin account. See [`database/README.md`](database/README.md) for details.

### 3. Environment variables

```bash
cp .env.example .env.local
```

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API → `anon` public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → `service_role` key (**server only — never expose to the client**) |
| `JWT_SECRET` | Long random string (32+ characters) for signing session cookies |

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Default login** (change immediately after first sign-in):

| Field | Value |
|-------|--------|
| Email | `admin@admin.com` |
| Password | `admin123` |

### 5. Production build

```bash
npm run build
npm run start
```

---

## Application routes

| Page | Route |
|------|--------|
| Dashboard | `/` |
| Products Details | `/products-details` |
| Women Size Chart | `/women-size-chart` |
| Kids Size Chart | `/kids-size-chart` |
| Settings (hub) | `/settings` |
| Settings → Variants | `/settings/variants` |
| Settings → Measurements | `/settings/measurements` |
| Users & Access | `/settings/users-access` |
| Profile | `/profile` |
| Login | `/login` |

**URL filters**

- Dashboard product cards → `/products-details?status=Pending` (or `Processing`, `Updated`)
- Dashboard size chart cards → `/women-size-chart?status=Updated` or `?status=Pending` (same for kids)

---

## User roles & permissions

| Role | Typical access |
|------|----------------|
| **Admin** | Full access; manage users, branding, and all data |
| **Editor** | Create and edit data on permitted pages |
| **Viewer** | Read-only on permitted pages |

Permissions are configured per page key (`dashboard`, `products-details`, `women-size-chart`, `kids-size-chart`, `settings`, etc.) under **Settings → Users & Access**.

---

## Project structure

```
├── app/                          # Next.js App Router pages & API routes
│   ├── api/auth/                 # Login, logout, session, password
│   ├── api/users/                # User CRUD (admin)
│   ├── api/business-profile/     # Branding + logo upload
│   ├── products-details/
│   ├── women-size-chart/
│   ├── kids-size-chart/
│   ├── settings/
│   └── profile/
├── components/
│   ├── dashboard/                # Dashboard home & stat cards
│   ├── products-details/         # Product list, forms, modals, export
│   └── size-chart/               # Size chart list, detail, styles
├── context/                      # Auth, branding, variants, measurements
├── database/
│   ├── schema.sql                # Complete Supabase setup (run once)
│   └── README.md
├── lib/                          # Data access, export, permissions, Supabase
├── middleware.ts                 # Session protection for app routes
└── public/                       # Static assets
```

---

## Database tables

| Area | Tables |
|------|--------|
| Auth | `app_users`, `user_permissions` |
| Branding | `app_business_profile` + Storage bucket `branding-assets` |
| Settings | `women_sizes`, `kids_sizes`, `garment_types`, `shirt_measurements`, `bottom_measurements`, `dupatta_measurements` |
| Size charts | `size_charts` |
| Products | `product_details` |

---

## Deployment (Vercel)

1. Push the repository to GitHub.
2. Import the project in [Vercel](https://vercel.com).
3. Add all environment variables from `.env.local`.
4. Deploy.

**Pre-launch checklist**

- [ ] `database/schema.sql` applied on Supabase without errors
- [ ] Strong `JWT_SECRET` set in production
- [ ] Default admin password changed
- [ ] Business name and logo configured under **Profile**
- [ ] `npm run build` passes locally

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Create production build |
| `npm run start` | Run production server |
| `npm run lint` | Run ESLint |

---

## Troubleshooting

| Issue | What to check |
|-------|----------------|
| Login fails | `SUPABASE_SERVICE_ROLE_KEY` and `JWT_SECRET` in `.env.local`; `schema.sql` ran successfully |
| Empty lists | Supabase URL and anon key; RLS policies from `schema.sql` |
| Logo upload fails | `branding-assets` bucket exists (created by `schema.sql`) |
| Permission denied | User role and page permissions under **Users & Access** |

---

## License

Proprietary — © ShaPosh. All rights reserved.
