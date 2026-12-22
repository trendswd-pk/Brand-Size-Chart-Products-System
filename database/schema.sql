-- =============================================================================
-- Trends WD Size Chart System — complete database setup (single file)
-- =============================================================================
-- Run once in Supabase → SQL Editor on a new project (paste all → Run).
-- Safe to re-run: uses IF NOT EXISTS, ON CONFLICT, CREATE OR REPLACE.
--
-- Creates everything the app needs:
--   • Auth (app_users, user_permissions) + default admin
--   • Business profile + logo storage bucket
--   • Settings (sizes, garment types, measurements)
--   • Size charts (women / kids)
--   • Product details (Shopify-style products)
--   • Row Level Security for anon client + service_role access
--
-- After this script:
--   • Log in with admin@admin.com / admin123 (change password in production)
--   • Set .env.local: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
--     SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Authentication & permissions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  page_key text NOT NULL,
  can_view boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  UNIQUE (user_id, page_key)
);

CREATE INDEX IF NOT EXISTS idx_user_permissions_user_id ON public.user_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_app_users_email ON public.app_users (lower(email));

-- bcrypt hash for password "admin123" (matches bcryptjs in API routes)
INSERT INTO public.app_users (name, email, password_hash, role)
VALUES (
  'Admin',
  'admin@admin.com',
  '$2b$10$S6ON5HNQWWs6fUmmoxKLquuVjRCcBAChEZqQYfhCUiYXNwQhRuqrG',
  'admin'
)
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.user_permissions (user_id, page_key, can_view, can_edit, can_delete)
SELECT u.id, p.page_key, true, true, true
FROM public.app_users u
CROSS JOIN (
  VALUES
    ('dashboard'),
    ('products-details'),
    ('women-size-chart'),
    ('kids-size-chart'),
    ('pos-stock'),
    ('str-stock'),
    ('settings'),
    ('settings-variants'),
    ('settings-measurements'),
    ('settings-shopify-stores'),
    ('settings-users-access')
) AS p(page_key)
WHERE u.email = 'admin@admin.com'
ON CONFLICT (user_id, page_key) DO UPDATE SET
  can_view = EXCLUDED.can_view,
  can_edit = EXCLUDED.can_edit,
  can_delete = EXCLUDED.can_delete;

CREATE OR REPLACE FUNCTION public.set_app_users_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_app_users_updated_at ON public.app_users;
CREATE TRIGGER trg_app_users_updated_at
  BEFORE UPDATE ON public.app_users
  FOR EACH ROW EXECUTE FUNCTION public.set_app_users_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Business branding (sidebar, login, exports)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_business_profile (
  id integer PRIMARY KEY CHECK (id = 1),
  business_name text NOT NULL DEFAULT 'Trends WD',
  logo_url text NOT NULL DEFAULT '',
  updated_by uuid NULL REFERENCES public.app_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_business_profile (id, business_name, logo_url)
VALUES (1, 'Trends WD', '')
ON CONFLICT (id) DO NOTHING;

-- Rename legacy default brand if still present
UPDATE public.app_business_profile
SET business_name = 'Trends WD'
WHERE id = 1 AND business_name IN ('ShaPosh', 'Sha Posh');

CREATE OR REPLACE FUNCTION public.set_app_business_profile_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_app_business_profile_updated_at ON public.app_business_profile;
CREATE TRIGGER trg_set_app_business_profile_updated_at
  BEFORE UPDATE ON public.app_business_profile
  FOR EACH ROW EXECUTE FUNCTION public.set_app_business_profile_updated_at();

ALTER TABLE public.app_business_profile ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon read app_business_profile" ON public.app_business_profile;
CREATE POLICY "Allow anon read app_business_profile"
  ON public.app_business_profile FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow service role all app_business_profile" ON public.app_business_profile;
CREATE POLICY "Allow service role all app_business_profile"
  ON public.app_business_profile FOR ALL TO service_role USING (true) WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 3. Size variants (Settings → Variants)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.women_sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  auto_select boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT women_sizes_label_unique UNIQUE (label)
);

CREATE TABLE IF NOT EXISTS public.kids_sizes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  auto_select boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kids_sizes_label_unique UNIQUE (label)
);

CREATE TABLE IF NOT EXISTS public.garment_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  slug text NOT NULL,
  measurement_profile text NOT NULL DEFAULT 'bottom'
    CHECK (measurement_profile IN ('shirt', 'bottom', 'dupatta')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT garment_types_label_unique UNIQUE (label),
  CONSTRAINT garment_types_slug_unique UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.style_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT style_sets_label_unique UNIQUE (label)
);

CREATE INDEX IF NOT EXISTS idx_women_sizes_sort ON public.women_sizes (sort_order, label);
CREATE INDEX IF NOT EXISTS idx_kids_sizes_sort ON public.kids_sizes (sort_order, label);
CREATE INDEX IF NOT EXISTS idx_garment_types_sort ON public.garment_types (sort_order, label);
CREATE INDEX IF NOT EXISTS idx_style_sets_sort ON public.style_sets (sort_order, label);

INSERT INTO public.style_sets (label, sort_order)
VALUES
  ('Maxi', 1),
  ('Frock', 2),
  ('Kurti', 3),
  ('Kaftan', 4)
ON CONFLICT (label) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Measurement fields (Settings → Measurements)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shirt_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  field_key text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  auto_select boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shirt_measurements_label_unique UNIQUE (label),
  CONSTRAINT shirt_measurements_field_key_unique UNIQUE (field_key)
);

CREATE TABLE IF NOT EXISTS public.bottom_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  field_key text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  auto_select boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bottom_measurements_label_unique UNIQUE (label),
  CONSTRAINT bottom_measurements_field_key_unique UNIQUE (field_key)
);

CREATE TABLE IF NOT EXISTS public.dupatta_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  field_key text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  auto_select boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dupatta_measurements_label_unique UNIQUE (label),
  CONSTRAINT dupatta_measurements_field_key_unique UNIQUE (field_key)
);

CREATE INDEX IF NOT EXISTS idx_shirt_measurements_sort ON public.shirt_measurements (sort_order, label);
CREATE INDEX IF NOT EXISTS idx_bottom_measurements_sort ON public.bottom_measurements (sort_order, label);
CREATE INDEX IF NOT EXISTS idx_dupatta_measurements_sort ON public.dupatta_measurements (sort_order, label);

-- -----------------------------------------------------------------------------
-- 5. Size charts (Women / Kids lists)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.size_charts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_code text NOT NULL,
  brand text NOT NULL DEFAULT 'SHAPOSH',
  category text NOT NULL CHECK (category IN ('women', 'kids')),
  garment_type text NOT NULL DEFAULT 'shirt',
  garment_types jsonb NOT NULL DEFAULT '[]'::jsonb,
  selected_sizes jsonb NOT NULL DEFAULT '{}'::jsonb,
  measurements jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Updated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT size_charts_category_article_unique UNIQUE (category, article_code)
);

CREATE INDEX IF NOT EXISTS idx_size_charts_category ON public.size_charts (category);
CREATE INDEX IF NOT EXISTS idx_size_charts_article_code ON public.size_charts (article_code);
CREATE INDEX IF NOT EXISTS idx_size_charts_brand ON public.size_charts (brand);
CREATE INDEX IF NOT EXISTS idx_size_charts_status ON public.size_charts (status);
CREATE INDEX IF NOT EXISTS idx_size_charts_updated ON public.size_charts (updated_at DESC);

-- -----------------------------------------------------------------------------
-- 6. Product details (Products Details page)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  item_code text,
  stuff text,
  product_type text,
  category text,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processing', 'Updated')),
  discount_percent numeric(5, 2),
  sale_price numeric(12, 2),
  retail_price numeric(12, 2),
  variant_grams numeric(10, 2),
  size_chart_id uuid REFERENCES public.size_charts (id) ON DELETE SET NULL,
  size_chart_required boolean NOT NULL DEFAULT true,
  collection_handles text NOT NULL DEFAULT '',
  body_html text NOT NULL DEFAULT '',
  description_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  variants_data jsonb NOT NULL DEFAULT '{"colors":[],"color_codes":{},"sizes":[],"rows":[],"price_adjustment":"","discount_percent":""}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_details_title ON public.product_details (title);
CREATE INDEX IF NOT EXISTS idx_product_details_item_code ON public.product_details (item_code);
CREATE INDEX IF NOT EXISTS idx_product_details_status ON public.product_details (status);
CREATE INDEX IF NOT EXISTS idx_product_details_category ON public.product_details (category);
CREATE INDEX IF NOT EXISTS idx_product_details_size_chart_id ON public.product_details (size_chart_id);
CREATE INDEX IF NOT EXISTS idx_product_details_updated ON public.product_details (updated_at DESC);

-- -----------------------------------------------------------------------------
-- 6b. POS stock (POS Stock page)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pos_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text,
  barcode text,
  brand text,
  category text,
  product_type text,
  size text,
  color text,
  stuff text,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  base_price numeric(12, 2),
  discount_percent numeric(5, 2),
  sale_price numeric(12, 2),
  shopify_status text,
  shopify_quantity integer,
  shopify_available_quantity integer,
  shopify_committed_quantity integer,
  shopify_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_stock_name ON public.pos_stock (name);
CREATE INDEX IF NOT EXISTS idx_pos_stock_sku ON public.pos_stock (sku);
CREATE INDEX IF NOT EXISTS idx_pos_stock_barcode ON public.pos_stock (barcode);
CREATE INDEX IF NOT EXISTS idx_pos_stock_brand ON public.pos_stock (brand);
CREATE INDEX IF NOT EXISTS idx_pos_stock_category ON public.pos_stock (category);
CREATE INDEX IF NOT EXISTS idx_pos_stock_updated ON public.pos_stock (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_stock_shopify_status ON public.pos_stock (shopify_status);

-- -----------------------------------------------------------------------------
-- 6c. STR stock (STR Stock page)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.str_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL DEFAULT '',
  barcode text NOT NULL DEFAULT '',
  received_quantity integer NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  shopify_quantity integer,
  shopify_admin_url text,
  shopify_status text,
  shopify_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_str_stock_sku ON public.str_stock (sku);
CREATE INDEX IF NOT EXISTS idx_str_stock_barcode ON public.str_stock (barcode);
CREATE INDEX IF NOT EXISTS idx_str_stock_updated ON public.str_stock (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_str_stock_shopify_status ON public.str_stock (shopify_status);

ALTER TABLE public.str_stock ADD COLUMN IF NOT EXISTS shopify_quantity integer;
ALTER TABLE public.str_stock ADD COLUMN IF NOT EXISTS shopify_admin_url text;
CREATE INDEX IF NOT EXISTS idx_str_stock_shopify_quantity ON public.str_stock (shopify_quantity);

-- -----------------------------------------------------------------------------
-- 6d. Connected Shopify stores (Settings → Shopify Stores)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shopify_stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain text NOT NULL,
  shop_name text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shopify_stores_domain_unique UNIQUE (domain)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_shopify_stores_one_default
  ON public.shopify_stores (is_default)
  WHERE is_default = true;
CREATE INDEX IF NOT EXISTS idx_shopify_stores_domain ON public.shopify_stores (domain);

-- -----------------------------------------------------------------------------
-- 7. Updated-at triggers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_product_details_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_product_details_updated_at ON public.product_details;
CREATE TRIGGER trg_product_details_updated_at
  BEFORE UPDATE ON public.product_details
  FOR EACH ROW EXECUTE FUNCTION public.set_product_details_updated_at();

CREATE OR REPLACE FUNCTION public.set_size_charts_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_size_charts_updated_at ON public.size_charts;
CREATE TRIGGER trg_size_charts_updated_at
  BEFORE UPDATE ON public.size_charts
  FOR EACH ROW EXECUTE FUNCTION public.set_size_charts_updated_at();

CREATE OR REPLACE FUNCTION public.set_pos_stock_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pos_stock_updated_at ON public.pos_stock;
CREATE TRIGGER trg_pos_stock_updated_at
  BEFORE UPDATE ON public.pos_stock
  FOR EACH ROW EXECUTE FUNCTION public.set_pos_stock_updated_at();

CREATE OR REPLACE FUNCTION public.set_str_stock_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_str_stock_updated_at ON public.str_stock;
CREATE TRIGGER trg_str_stock_updated_at
  BEFORE UPDATE ON public.str_stock
  FOR EACH ROW EXECUTE FUNCTION public.set_str_stock_updated_at();

CREATE OR REPLACE FUNCTION public.set_shopify_stores_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_shopify_stores_updated_at ON public.shopify_stores;
CREATE TRIGGER trg_shopify_stores_updated_at
  BEFORE UPDATE ON public.shopify_stores
  FOR EACH ROW EXECUTE FUNCTION public.set_shopify_stores_updated_at();

CREATE OR REPLACE FUNCTION public.distinct_pos_stock_brands()
RETURNS TABLE (brand text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT btrim(p.brand) AS brand
  FROM public.pos_stock p
  WHERE p.brand IS NOT NULL
    AND btrim(p.brand) <> ''
  ORDER BY 1;
$$;

GRANT EXECUTE ON FUNCTION public.distinct_pos_stock_brands() TO service_role;

-- Bulk update helper for POS Stock CSV import (large batches).
CREATE OR REPLACE FUNCTION public.bulk_update_pos_stock(rows jsonb)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  n integer := 0;
BEGIN
  IF rows IS NULL OR jsonb_typeof(rows) <> 'array' OR jsonb_array_length(rows) = 0 THEN
    RETURN 0;
  END IF;

  UPDATE public.pos_stock AS p SET
    name = COALESCE(NULLIF(r->>'name', ''), p.name),
    sku = COALESCE(r->>'sku', ''),
    barcode = COALESCE(r->>'barcode', ''),
    brand = COALESCE(r->>'brand', ''),
    category = COALESCE(r->>'category', ''),
    product_type = COALESCE(r->>'product_type', ''),
    size = COALESCE(r->>'size', ''),
    color = COALESCE(r->>'color', ''),
    stuff = COALESCE(r->>'stuff', ''),
    quantity = COALESCE((r->>'quantity')::integer, p.quantity),
    base_price = CASE
      WHEN r ? 'base_price' AND (r->>'base_price') IS NOT NULL AND (r->>'base_price') <> '' THEN (r->>'base_price')::numeric
      WHEN r ? 'base_price' THEN NULL
      ELSE p.base_price
    END,
    discount_percent = CASE
      WHEN r ? 'discount_percent' AND (r->>'discount_percent') IS NOT NULL AND (r->>'discount_percent') <> '' THEN (r->>'discount_percent')::numeric
      WHEN r ? 'discount_percent' THEN NULL
      ELSE p.discount_percent
    END,
    sale_price = CASE
      WHEN r ? 'sale_price' AND (r->>'sale_price') IS NOT NULL AND (r->>'sale_price') <> '' THEN (r->>'sale_price')::numeric
      WHEN r ? 'sale_price' THEN NULL
      ELSE p.sale_price
    END,
    updated_at = now()
  FROM jsonb_array_elements(rows) AS r
  WHERE p.id = (r->>'id')::uuid;

  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

GRANT EXECUTE ON FUNCTION public.bulk_update_pos_stock(jsonb) TO anon, service_role;

-- -----------------------------------------------------------------------------
-- 8. Schema upgrades (safe when re-running on older databases)
-- -----------------------------------------------------------------------------
ALTER TABLE public.women_sizes ADD COLUMN IF NOT EXISTS auto_select boolean NOT NULL DEFAULT false;
ALTER TABLE public.kids_sizes ADD COLUMN IF NOT EXISTS auto_select boolean NOT NULL DEFAULT false;
ALTER TABLE public.shirt_measurements ADD COLUMN IF NOT EXISTS auto_select boolean NOT NULL DEFAULT false;
ALTER TABLE public.bottom_measurements ADD COLUMN IF NOT EXISTS auto_select boolean NOT NULL DEFAULT false;
ALTER TABLE public.dupatta_measurements ADD COLUMN IF NOT EXISTS auto_select boolean NOT NULL DEFAULT false;

ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS item_code text;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS stuff text;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS product_type text;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS discount_percent numeric(5, 2);
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS sale_price numeric(12, 2);
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS retail_price numeric(12, 2);
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS variant_grams numeric(10, 2);
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS size_chart_id uuid;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS size_chart_required boolean NOT NULL DEFAULT true;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS collection_handles text NOT NULL DEFAULT '';
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS body_html text NOT NULL DEFAULT '';
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS description_data jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.product_details ADD COLUMN IF NOT EXISTS variants_data jsonb NOT NULL DEFAULT '{"colors":[],"color_codes":{},"sizes":[],"rows":[],"price_adjustment":"","discount_percent":""}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'product_details_size_chart_id_fkey'
  ) THEN
    ALTER TABLE public.product_details
      ADD CONSTRAINT product_details_size_chart_id_fkey
      FOREIGN KEY (size_chart_id) REFERENCES public.size_charts (id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_product_details_size_chart_id ON public.product_details (size_chart_id);

ALTER TABLE public.size_charts ADD COLUMN IF NOT EXISTS brand text;
UPDATE public.size_charts SET brand = 'SHAPOSH' WHERE brand IS NULL OR btrim(brand) = '';
ALTER TABLE public.size_charts ALTER COLUMN brand SET DEFAULT 'SHAPOSH';
ALTER TABLE public.size_charts ALTER COLUMN brand SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_size_charts_brand ON public.size_charts (brand);

ALTER TABLE public.pos_stock ADD COLUMN IF NOT EXISTS brand text;
CREATE INDEX IF NOT EXISTS idx_pos_stock_brand ON public.pos_stock (brand);

ALTER TABLE public.pos_stock ADD COLUMN IF NOT EXISTS shopify_status text;
ALTER TABLE public.pos_stock ADD COLUMN IF NOT EXISTS shopify_quantity integer;
ALTER TABLE public.pos_stock ADD COLUMN IF NOT EXISTS shopify_available_quantity integer;
ALTER TABLE public.pos_stock ADD COLUMN IF NOT EXISTS shopify_committed_quantity integer;
ALTER TABLE public.pos_stock ADD COLUMN IF NOT EXISTS shopify_checked_at timestamptz;

-- Generated Net Qty for server-side list filters/sort (safe if already present).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pos_stock' AND column_name = 'net_qty'
  ) THEN
    ALTER TABLE public.pos_stock
      ADD COLUMN net_qty integer
      GENERATED ALWAYS AS (
        CASE
          WHEN shopify_committed_quantity IS NULL THEN NULL
          ELSE quantity - shopify_committed_quantity
        END
      ) STORED;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_pos_stock_net_qty ON public.pos_stock (net_qty);

CREATE TABLE IF NOT EXISTS public.pos_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text,
  barcode text,
  brand text,
  category text,
  product_type text,
  size text,
  color text,
  stuff text,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  base_price numeric(12, 2),
  discount_percent numeric(5, 2),
  sale_price numeric(12, 2),
  shopify_status text,
  shopify_quantity integer,
  shopify_available_quantity integer,
  shopify_committed_quantity integer,
  shopify_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_details DROP CONSTRAINT IF EXISTS product_details_status_check;
ALTER TABLE public.product_details ADD CONSTRAINT product_details_status_check
  CHECK (status IN ('Pending', 'Processing', 'Updated'));

ALTER TABLE public.garment_types DROP CONSTRAINT IF EXISTS garment_types_measurement_profile_check;
ALTER TABLE public.garment_types ADD CONSTRAINT garment_types_measurement_profile_check
  CHECK (measurement_profile IN ('shirt', 'bottom', 'dupatta'));

DROP INDEX IF EXISTS idx_product_details_sku_unique;

-- -----------------------------------------------------------------------------
-- 9. Row Level Security (anon client — app enforces auth in API/middleware)
-- -----------------------------------------------------------------------------
ALTER TABLE public.style_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.women_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.garment_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shirt_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bottom_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dupatta_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.size_charts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon read women_sizes" ON public.women_sizes;
CREATE POLICY "Allow anon read women_sizes" ON public.women_sizes FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert women_sizes" ON public.women_sizes;
CREATE POLICY "Allow anon insert women_sizes" ON public.women_sizes FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update women_sizes" ON public.women_sizes;
CREATE POLICY "Allow anon update women_sizes" ON public.women_sizes FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete women_sizes" ON public.women_sizes;
CREATE POLICY "Allow anon delete women_sizes" ON public.women_sizes FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read kids_sizes" ON public.kids_sizes;
CREATE POLICY "Allow anon read kids_sizes" ON public.kids_sizes FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert kids_sizes" ON public.kids_sizes;
CREATE POLICY "Allow anon insert kids_sizes" ON public.kids_sizes FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update kids_sizes" ON public.kids_sizes;
CREATE POLICY "Allow anon update kids_sizes" ON public.kids_sizes FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete kids_sizes" ON public.kids_sizes;
CREATE POLICY "Allow anon delete kids_sizes" ON public.kids_sizes FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read garment_types" ON public.garment_types;
CREATE POLICY "Allow anon read garment_types" ON public.garment_types FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert garment_types" ON public.garment_types;
CREATE POLICY "Allow anon insert garment_types" ON public.garment_types FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update garment_types" ON public.garment_types;
CREATE POLICY "Allow anon update garment_types" ON public.garment_types FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete garment_types" ON public.garment_types;
CREATE POLICY "Allow anon delete garment_types" ON public.garment_types FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read style_sets" ON public.style_sets;
CREATE POLICY "Allow anon read style_sets" ON public.style_sets FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert style_sets" ON public.style_sets;
CREATE POLICY "Allow anon insert style_sets" ON public.style_sets FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update style_sets" ON public.style_sets;
CREATE POLICY "Allow anon update style_sets" ON public.style_sets FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete style_sets" ON public.style_sets;
CREATE POLICY "Allow anon delete style_sets" ON public.style_sets FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read shirt_measurements" ON public.shirt_measurements;
CREATE POLICY "Allow anon read shirt_measurements" ON public.shirt_measurements FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert shirt_measurements" ON public.shirt_measurements;
CREATE POLICY "Allow anon insert shirt_measurements" ON public.shirt_measurements FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update shirt_measurements" ON public.shirt_measurements;
CREATE POLICY "Allow anon update shirt_measurements" ON public.shirt_measurements FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete shirt_measurements" ON public.shirt_measurements;
CREATE POLICY "Allow anon delete shirt_measurements" ON public.shirt_measurements FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read bottom_measurements" ON public.bottom_measurements;
CREATE POLICY "Allow anon read bottom_measurements" ON public.bottom_measurements FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert bottom_measurements" ON public.bottom_measurements;
CREATE POLICY "Allow anon insert bottom_measurements" ON public.bottom_measurements FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update bottom_measurements" ON public.bottom_measurements;
CREATE POLICY "Allow anon update bottom_measurements" ON public.bottom_measurements FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete bottom_measurements" ON public.bottom_measurements;
CREATE POLICY "Allow anon delete bottom_measurements" ON public.bottom_measurements FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read dupatta_measurements" ON public.dupatta_measurements;
CREATE POLICY "Allow anon read dupatta_measurements" ON public.dupatta_measurements FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert dupatta_measurements" ON public.dupatta_measurements;
CREATE POLICY "Allow anon insert dupatta_measurements" ON public.dupatta_measurements FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update dupatta_measurements" ON public.dupatta_measurements;
CREATE POLICY "Allow anon update dupatta_measurements" ON public.dupatta_measurements FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete dupatta_measurements" ON public.dupatta_measurements;
CREATE POLICY "Allow anon delete dupatta_measurements" ON public.dupatta_measurements FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read product_details" ON public.product_details;
CREATE POLICY "Allow anon read product_details" ON public.product_details FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert product_details" ON public.product_details;
CREATE POLICY "Allow anon insert product_details" ON public.product_details FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update product_details" ON public.product_details;
CREATE POLICY "Allow anon update product_details" ON public.product_details FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete product_details" ON public.product_details;
CREATE POLICY "Allow anon delete product_details" ON public.product_details FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read pos_stock" ON public.pos_stock;
CREATE POLICY "Allow anon read pos_stock" ON public.pos_stock FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert pos_stock" ON public.pos_stock;
CREATE POLICY "Allow anon insert pos_stock" ON public.pos_stock FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update pos_stock" ON public.pos_stock;
CREATE POLICY "Allow anon update pos_stock" ON public.pos_stock FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete pos_stock" ON public.pos_stock;
CREATE POLICY "Allow anon delete pos_stock" ON public.pos_stock FOR DELETE TO anon USING (true);

ALTER TABLE public.str_stock ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anon read str_stock" ON public.str_stock;
CREATE POLICY "Allow anon read str_stock" ON public.str_stock FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert str_stock" ON public.str_stock;
CREATE POLICY "Allow anon insert str_stock" ON public.str_stock FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update str_stock" ON public.str_stock;
CREATE POLICY "Allow anon update str_stock" ON public.str_stock FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete str_stock" ON public.str_stock;
CREATE POLICY "Allow anon delete str_stock" ON public.str_stock FOR DELETE TO anon USING (true);

ALTER TABLE public.shopify_stores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anon read shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon read shopify_stores" ON public.shopify_stores FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon insert shopify_stores" ON public.shopify_stores FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon update shopify_stores" ON public.shopify_stores FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon delete shopify_stores" ON public.shopify_stores FOR DELETE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon read size_charts" ON public.size_charts;
CREATE POLICY "Allow anon read size_charts" ON public.size_charts FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert size_charts" ON public.size_charts;
CREATE POLICY "Allow anon insert size_charts" ON public.size_charts FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update size_charts" ON public.size_charts;
CREATE POLICY "Allow anon update size_charts" ON public.size_charts FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete size_charts" ON public.size_charts;
CREATE POLICY "Allow anon delete size_charts" ON public.size_charts FOR DELETE TO anon USING (true);

-- -----------------------------------------------------------------------------
-- 10. Table grants
-- -----------------------------------------------------------------------------
GRANT SELECT ON public.app_business_profile TO anon;
GRANT ALL ON public.app_business_profile TO service_role;

GRANT ALL ON public.app_users TO service_role;
GRANT ALL ON public.user_permissions TO service_role;

GRANT ALL ON public.women_sizes TO anon, service_role;
GRANT ALL ON public.kids_sizes TO anon, service_role;
GRANT ALL ON public.garment_types TO anon, service_role;
GRANT ALL ON public.style_sets TO anon, service_role;
GRANT ALL ON public.shirt_measurements TO anon, service_role;
GRANT ALL ON public.bottom_measurements TO anon, service_role;
GRANT ALL ON public.dupatta_measurements TO anon, service_role;
GRANT ALL ON public.product_details TO anon, service_role;
GRANT ALL ON public.pos_stock TO anon, service_role;
GRANT ALL ON public.str_stock TO anon, service_role;
GRANT ALL ON public.shopify_stores TO anon, service_role;
GRANT ALL ON public.size_charts TO anon, service_role;

-- -----------------------------------------------------------------------------
-- 11. Storage — business logo uploads (Settings → Business profile)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'branding-assets',
  'branding-assets',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read branding assets" ON storage.objects;
CREATE POLICY "Public read branding assets"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'branding-assets');

DROP POLICY IF EXISTS "Service role manage branding assets" ON storage.objects;
CREATE POLICY "Service role manage branding assets"
  ON storage.objects FOR ALL
  TO service_role
  USING (bucket_id = 'branding-assets')
  WITH CHECK (bucket_id = 'branding-assets');

-- -----------------------------------------------------------------------------
-- 12. Default seed data (only when tables are empty)
-- -----------------------------------------------------------------------------
INSERT INTO public.women_sizes (label, sort_order, auto_select)
SELECT v.label, v.sort_order, v.auto_select
FROM (VALUES
  ('XS', 1, true), ('S', 2, true), ('M', 3, true), ('L', 4, true), ('XL', 5, true), ('XXL', 6, true)
) AS v(label, sort_order, auto_select)
WHERE NOT EXISTS (SELECT 1 FROM public.women_sizes LIMIT 1)
ON CONFLICT (label) DO NOTHING;

INSERT INTO public.kids_sizes (label, sort_order, auto_select)
SELECT v.label, v.sort_order, v.auto_select
FROM (VALUES
  ('20', 1, true), ('22', 2, true), ('24', 3, true), ('26', 4, true), ('28', 5, true),
  ('30', 6, true), ('32', 7, true), ('34', 8, true), ('36', 9, true), ('38', 10, true), ('40', 11, true)
) AS v(label, sort_order, auto_select)
WHERE NOT EXISTS (SELECT 1 FROM public.kids_sizes LIMIT 1)
ON CONFLICT (label) DO NOTHING;

INSERT INTO public.garment_types (label, slug, measurement_profile, sort_order)
SELECT v.label, v.slug, v.measurement_profile, v.sort_order
FROM (VALUES
  ('Shirt', 'shirt', 'shirt', 1),
  ('Trouser', 'trouser', 'bottom', 2),
  ('Shalwar', 'shalwar', 'bottom', 3),
  ('Dupatta', 'dupatta', 'dupatta', 4)
) AS v(label, slug, measurement_profile, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.garment_types LIMIT 1)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.shirt_measurements (label, field_key, sort_order, auto_select)
SELECT v.label, v.field_key, v.sort_order, v.auto_select
FROM (VALUES
  ('LENGTH', 'length', 1, true),
  ('SHOULDER', 'shoulder', 2, true),
  ('CHEST', 'chest', 3, true),
  ('FRONT BORDER', 'front_border', 4, true),
  ('ARM HOLE', 'arm_hole', 5, true),
  ('SLEEVE LENGTH', 'sleeve_length', 6, true),
  ('SLEEVE OPENING', 'sleeve_opening', 7, true)
) AS v(label, field_key, sort_order, auto_select)
WHERE NOT EXISTS (SELECT 1 FROM public.shirt_measurements LIMIT 1)
ON CONFLICT (field_key) DO NOTHING;

INSERT INTO public.bottom_measurements (label, field_key, sort_order, auto_select)
SELECT v.label, v.field_key, v.sort_order, v.auto_select
FROM (VALUES
  ('WAIST', 'waist', 1, true),
  ('LENGTH', 'length', 2, true),
  ('THIGH', 'thigh', 3, true),
  ('BOTTOM', 'bottom', 4, true),
  ('HIP', 'hip', 5, true)
) AS v(label, field_key, sort_order, auto_select)
WHERE NOT EXISTS (SELECT 1 FROM public.bottom_measurements LIMIT 1)
ON CONFLICT (field_key) DO NOTHING;

INSERT INTO public.dupatta_measurements (label, field_key, sort_order, auto_select)
SELECT v.label, v.field_key, v.sort_order, v.auto_select
FROM (VALUES
  ('LENGTH', 'length', 1, true),
  ('WIDTH', 'width', 2, true)
) AS v(label, field_key, sort_order, auto_select)
WHERE NOT EXISTS (SELECT 1 FROM public.dupatta_measurements LIMIT 1)
ON CONFLICT (field_key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Done.
-- Default login: admin@admin.com / admin123
-- =============================================================================
