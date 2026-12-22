-- Distinct POS Stock brands for Shopify Stores matching. Safe to re-run.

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
