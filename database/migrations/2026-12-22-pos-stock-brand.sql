-- POS Stock Brand column. Safe to re-run.

ALTER TABLE public.pos_stock
  ADD COLUMN IF NOT EXISTS brand text;

CREATE INDEX IF NOT EXISTS idx_pos_stock_brand ON public.pos_stock (brand);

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
