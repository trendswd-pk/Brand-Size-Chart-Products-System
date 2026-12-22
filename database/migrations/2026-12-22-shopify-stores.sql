-- Connected Shopify stores (domain pasted in Settings). App credentials stay in env.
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

ALTER TABLE public.shopify_stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon read shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon read shopify_stores" ON public.shopify_stores FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon insert shopify_stores" ON public.shopify_stores FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon update shopify_stores" ON public.shopify_stores FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete shopify_stores" ON public.shopify_stores;
CREATE POLICY "Allow anon delete shopify_stores" ON public.shopify_stores FOR DELETE TO anon USING (true);

GRANT ALL ON public.shopify_stores TO anon, service_role;

INSERT INTO public.user_permissions (user_id, page_key, can_view, can_edit, can_delete)
SELECT u.id, 'settings-shopify-stores', true, true, true
FROM public.app_users u
WHERE u.role = 'admin'
ON CONFLICT (user_id, page_key) DO UPDATE SET
  can_view = EXCLUDED.can_view,
  can_edit = EXCLUDED.can_edit,
  can_delete = EXCLUDED.can_delete;
