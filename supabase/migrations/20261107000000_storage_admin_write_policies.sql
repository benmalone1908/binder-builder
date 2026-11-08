-- Restrict set-covers writes to admins. The original MVP policies
-- (20260207180000_set_cover_image.sql) let anyone, including anon, upload,
-- overwrite or delete cover images. Public read stays as-is.

DROP POLICY IF EXISTS "Allow uploads to set covers" ON storage.objects;
DROP POLICY IF EXISTS "Allow updates to set covers" ON storage.objects;
DROP POLICY IF EXISTS "Allow deletes from set covers" ON storage.objects;

DROP POLICY IF EXISTS "Admins can upload set covers" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update set covers" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete set covers" ON storage.objects;

CREATE POLICY "Admins can upload set covers"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'set-covers'
  AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin = true)
);

CREATE POLICY "Admins can update set covers"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'set-covers'
  AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin = true)
)
WITH CHECK (
  bucket_id = 'set-covers'
  AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin = true)
);

CREATE POLICY "Admins can delete set covers"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'set-covers'
  AND EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin = true)
);
