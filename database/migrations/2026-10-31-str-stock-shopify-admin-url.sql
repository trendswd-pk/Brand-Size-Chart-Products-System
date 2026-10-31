-- STR Stock: Shopify Admin variant URL synced on Verify Shopify.
ALTER TABLE public.str_stock
  ADD COLUMN IF NOT EXISTS shopify_admin_url text;
