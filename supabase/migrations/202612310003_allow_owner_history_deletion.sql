-- Allow authenticated users to permanently delete only their own saved deconstructions.
-- Child rows in deconstruction_additional_views are removed by its ON DELETE CASCADE FK.
grant delete on public.deconstructions to authenticated;

drop policy if exists "Tailors can delete their own deconstructions" on public.deconstructions;
create policy "Tailors can delete their own deconstructions"
  on public.deconstructions for delete to authenticated
  using (auth.uid() = user_id);

-- Permit deleting only objects stored under the authenticated user's own folder.
drop policy if exists "Tailors can delete files from their own garment folder" on storage.objects;
create policy "Tailors can delete files from their own garment folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'garment-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
