-- Women / Kids size chart Brand column. Safe to re-run.
-- Run this once in the Supabase SQL editor before using Brand on size charts.

ALTER TABLE public.size_charts
  ADD COLUMN IF NOT EXISTS brand text;

UPDATE public.size_charts
SET brand = 'SHAPOSH'
WHERE brand IS NULL
   OR btrim(brand) = '';

ALTER TABLE public.size_charts
  ALTER COLUMN brand SET DEFAULT 'SHAPOSH';

ALTER TABLE public.size_charts
  ALTER COLUMN brand SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_size_charts_brand ON public.size_charts (brand);
