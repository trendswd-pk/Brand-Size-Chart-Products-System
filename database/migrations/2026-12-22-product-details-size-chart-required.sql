-- Products Details: persist the Size Chart required checkbox. Safe to re-run.
-- Run this once in the Supabase SQL editor so edit restores the last saved checkbox.

ALTER TABLE public.product_details
  ADD COLUMN IF NOT EXISTS size_chart_required boolean NOT NULL DEFAULT true;

-- Existing products saved without a linked chart were stored with the box unchecked.
UPDATE public.product_details
SET size_chart_required = false
WHERE size_chart_id IS NULL
  AND size_chart_required = true;
