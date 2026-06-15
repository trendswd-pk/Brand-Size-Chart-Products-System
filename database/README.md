# Database setup

This project uses a **single SQL file** for fresh Supabase projects.

## Quick setup

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**.
3. Paste the full contents of [`schema.sql`](./schema.sql).
4. Click **Run**.

That creates:

| Area | Tables |
|------|--------|
| Auth | `app_users`, `user_permissions` |
| Branding | `app_business_profile` |
| Settings | `women_sizes`, `kids_sizes`, `garment_types`, `shirt_measurements`, `bottom_measurements` |
| Size charts | `size_charts` |

Default admin account (change after first login):

- **Email:** `admin@admin.com`
- **Password:** `admin123`

## Re-running the script

The file is idempotent (`IF NOT EXISTS`, `ON CONFLICT`). Re-running it will not wipe existing size chart data. It will ensure missing tables, policies, and default seed rows exist.

## Logo uploads

Business logos are stored in Supabase Storage. The app creates a public `branding-assets` bucket automatically on first logo upload (admin only). No extra SQL is required.

## Environment variables

After the database is ready, configure `.env.local` as described in the root [README.md](../README.md).
