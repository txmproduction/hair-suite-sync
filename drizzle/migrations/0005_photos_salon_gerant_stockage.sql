CREATE POLICY "Gerant lit les photos de son salon" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'photos-salons' AND (storage.foldername(name))[1] IN (SELECT s.id::text FROM public.salons s WHERE s.gerant_user_id = auth.uid()));

CREATE POLICY "Gerant ajoute les photos de son salon" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'photos-salons' AND (storage.foldername(name))[1] IN (SELECT s.id::text FROM public.salons s WHERE s.gerant_user_id = auth.uid()));

CREATE POLICY "Gerant supprime les photos de son salon" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'photos-salons' AND (storage.foldername(name))[1] IN (SELECT s.id::text FROM public.salons s WHERE s.gerant_user_id = auth.uid()));