-- STR Stock table (SKU / barcode / received quantity + Shopify status).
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

ALTER TABLE public.str_stock ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon read str_stock" ON public.str_stock;
CREATE POLICY "Allow anon read str_stock" ON public.str_stock FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert str_stock" ON public.str_stock;
CREATE POLICY "Allow anon insert str_stock" ON public.str_stock FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update str_stock" ON public.str_stock;
CREATE POLICY "Allow anon update str_stock" ON public.str_stock FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete str_stock" ON public.str_stock;
CREATE POLICY "Allow anon delete str_stock" ON public.str_stock FOR DELETE TO anon USING (true);

GRANT ALL ON public.str_stock TO anon, service_role;
