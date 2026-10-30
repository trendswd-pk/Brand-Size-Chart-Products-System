-- Generated Net Qty for server-side POS Stock filters/sort (Courier-style list queries).
-- Safe to re-run.

ALTER TABLE public.pos_stock
  ADD COLUMN IF NOT EXISTS net_qty integer
  GENERATED ALWAYS AS (
    CASE
      WHEN shopify_committed_quantity IS NULL THEN NULL
      ELSE quantity - shopify_committed_quantity
    END
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_pos_stock_net_qty ON public.pos_stock (net_qty);
