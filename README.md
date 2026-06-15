# ShaPosh Size Chart System

A production-ready web app for managing **Women** and **Kids** garment size charts — measurements, workflow status, PNG export, and role-based access. Built with **Next.js 14**, **Supabase**, and **Tailwind CSS**.

---

## Features

### Size charts
- Separate **Women** and **Kids** lists with search, status filter, and pagination
- Multi-garment entries (shirt, trouser, shalwar, or custom types from Settings)
- **Pending → Updated** status workflow
- **PNG export** (women: sizes as columns; kids: sizes as rows)
- Article code detail modal and full-screen add/edit form

### Dashboard
- Live counts: Updated vs Not Updated per category
- Status filter and clickable cards that open the matching list page

### Settings
- **Variants** — women/kids size labels and garment types
- **Measurements** — shirt and bottom measurement field definitions
- **Users & Access** — per-page view / edit / delete (admin)
- **Profile** — business name, logo, password change

### Platform
- Email + password login with JWT session cookie
- Dark / light theme
- Branded sidebar and login screen

---

## Tech stack

| Layer | Technology |
|--------|------------|
| Framework | [Next.js 14](https://nextjs.org/) App Router, TypeScript |
| UI | [Tailwind CSS](https://tailwindcss.com/), [Lucide](https://lucide.dev/) |
| Database | [Supabase](https://supabase.com/) (PostgreSQL) |
| Auth | bcrypt + [jose](https://github.com/panva/jose) (HTTP-only session cookie) |
| Hosting | [Vercel](https://vercel.com/) (recommended) |

---

## Quick start

### Prerequisites

- **Node.js** 18 or newer
- A **Supabase** project (free tier is fine)

### 1. Clone and install

```bash
git clone <your-repo-url>
cd ShaPosh-Size-Chart-System
npm install
```

### 2. Database (one SQL file)

1. In Supabase, open **SQL Editor**.
2. Paste and run the entire file: [`database/schema.sql`](database/schema.sql).

This creates all tables, RLS policies, default sizes/measurements, and an admin user.

### 3. Environment

```bash
cp .env.example .env.local
```

Edit `.env.local`:

| Variable | Where to find it |
|----------|------------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API (service_role, **server only**) |
| `JWT_SECRET` | Any long random string (32+ characters) |

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Default login**

| Field | Value |
|-------|--------|
| Email | `admin@admin.com` |
| Password | `admin123` |

Change this password immediately after first login (Profile or Users & Access).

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
| Women Size Chart | `/women-size-chart` |
| Kids Size Chart | `/kids-size-chart` |
| Settings → Variants | `/settings/variants` |
| Settings → Measurements | `/settings/measurements` |
| Users & Access | `/settings/users-access` |
| Profile | `/profile` |
| Login | `/login` |

Dashboard cards link to list pages with `?status=Updated` or `?status=Pending`.

---

## Project structure

```
├── app/                    # Next.js pages and API routes
│   ├── api/auth/           # Login, session, password
│   ├── api/users/          # Admin user CRUD
│   ├── api/business-profile/
│   ├── women-size-chart/
│   ├── kids-size-chart/
│   ├── settings/
│   └── profile/
├── components/
│   ├── dashboard/          # Dashboard home
│   └── size-chart/         # List, detail, styles
├── context/                # Auth, branding, variants, measurements
├── database/
│   └── schema.sql          # ← Single setup file for Supabase
├── lib/                    # Size charts, export, permissions, Supabase
└── public/images/          # Default branding assets
```

---

## Deployment (Vercel)

1. Push the repository to GitHub.
2. Import the project in [Vercel](https://vercel.com).
3. Add the same environment variables as `.env.local`.
4. Deploy.

**Checklist before go-live**

- [ ] `database/schema.sql` applied on Supabase
- [ ] Strong `JWT_SECRET` set in production
- [ ] Default admin password changed
- [ ] Business name and logo set under Profile
- [ ] `npm run build` passes locally

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Run production build |
| `npm run lint` | ESLint |

---

## License

Proprietary — © ShaPosh / your organization. All rights reserved.

---

## Support

For setup issues, verify Supabase credentials, that `schema.sql` ran without errors, and that the service role key is set (required for login and user management).
