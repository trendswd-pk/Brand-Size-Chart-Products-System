# Database setup

This project uses a **single SQL file** for fresh Supabase projects.

## Quick setup

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**.
3. Paste the full contents of [`schema.sql`](./schema.sql).
4. Click **Run** (single execution — no extra steps).

That creates:

| Area | Tables / assets |
|------|-----------------|
| Auth | `app_users`, `user_permissions` |
| Branding | `app_business_profile`, Storage bucket `branding-assets` |
| Settings | `women_sizes`, `kids_sizes`, `garment_types`, `style_sets`, `shirt_measurements`, `bottom_measurements`, `dupatta_measurements` |
| Size charts | `size_charts` |
| Products | `product_details` |
| POS stock | `pos_stock` |
| STR stock | `str_stock` |
| Shopify stores | `shopify_stores` |

Default admin account (change after first login):

- **Email:** `admin@admin.com`
- **Password:** `admin123`

## Re-running the script

The file is idempotent (`IF NOT EXISTS`, `ON CONFLICT`, `CREATE OR REPLACE`). Re-running will not wipe existing chart or product data. It ensures missing tables, columns, policies, bucket, and default seed rows exist.

## Environment variables

After the database is ready, configure `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
JWT_SECRET=
```

See the root [README.md](../README.md) for details.
