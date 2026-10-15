-- Style Set options for Products Details shirt description dropdown.
-- Safe to re-run on an existing Supabase project.

CREATE TABLE IF NOT EXISTS public.style_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT style_sets_label_unique UNIQUE (label)
);

CREATE INDEX IF NOT EXISTS idx_style_sets_sort ON public.style_sets (sort_order, label);

INSERT INTO public.style_sets (label, sort_order)
VALUES
  ('Maxi', 1),
  ('Frock', 2),
  ('Kurti', 3),
  ('Kaftan', 4)
ON CONFLICT (label) DO NOTHING;

ALTER TABLE public.style_sets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon read style_sets" ON public.style_sets;
CREATE POLICY "Allow anon read style_sets" ON public.style_sets FOR SELECT TO anon USING (true);
DROP POLICY IF EXISTS "Allow anon insert style_sets" ON public.style_sets;
CREATE POLICY "Allow anon insert style_sets" ON public.style_sets FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon update style_sets" ON public.style_sets;
CREATE POLICY "Allow anon update style_sets" ON public.style_sets FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow anon delete style_sets" ON public.style_sets;
CREATE POLICY "Allow anon delete style_sets" ON public.style_sets FOR DELETE TO anon USING (true);

GRANT ALL ON public.style_sets TO anon, service_role;
