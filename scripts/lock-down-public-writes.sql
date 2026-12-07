-- Make the public (anon) key read-only.
--
-- Run this in the Supabase SQL editor ONLY AFTER the version of the site that
-- sends admin writes through /api/admin/supabase is deployed. Admin writes then
-- use the service-role key on the server, which bypasses RLS, so the admin
-- panel keeps working while the public key can no longer change anything.

-- 1. Tables: keep RLS on, allow public SELECT, drop every other policy.
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY['products', 'categories', 'subcategories'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

    FOR p IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t AND cmd <> 'SELECT'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Public read ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (true)',
      'Public read ' || t, t
    );
  END LOOP;
END $$;

-- 2. Storage: drop insert/update/delete policies on the admin buckets.
--    Public file URLs keep working (they do not depend on these policies).
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND cmd <> 'SELECT'
      AND (
        coalesce(qual, '') ~ '(product-images|catalogs)'
        OR coalesce(with_check, '') ~ '(product-images|catalogs)'
        OR (coalesce(qual, 'true') = 'true' AND coalesce(with_check, 'true') = 'true')
      )
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
  END LOOP;
END $$;

-- 3. Check the result: only SELECT policies should remain for these.
SELECT schemaname, tablename, policyname, cmd
FROM pg_policies
WHERE (schemaname = 'public' AND tablename IN ('products', 'categories', 'subcategories'))
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY 1, 2, 3;
