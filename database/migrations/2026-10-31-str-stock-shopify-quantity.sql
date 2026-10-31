-- STR Stock: Shopify available quantity synced on Verify Shopify.
ALTER TABLE public.str_stock
  ADD COLUMN IF NOT EXISTS shopify_quantity integer;

CREATE INDEX IF NOT EXISTS idx_str_stock_shopify_quantity ON public.str_stock (shopify_quantity);
