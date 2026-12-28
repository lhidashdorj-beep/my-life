-- =====================================================================
-- MY LIFE — 4. Storage buckets (private) and per-user folder policies
--
-- Files are stored as  <bucket>/<auth.uid()>/<random-name>.<ext>
-- Buckets are PRIVATE: files are shown through short-lived signed URLs.
-- Size and MIME type are enforced by the bucket itself, not only the UI.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('attachments', 'attachments', false, 5242880,
     array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('savings-images', 'savings-images', false, 3145728,
     array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "myLife own files: select" on storage.objects
  for select to authenticated
  using (bucket_id in ('attachments', 'savings-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "myLife own files: insert" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('attachments', 'savings-images')
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "myLife own files: update" on storage.objects
  for update to authenticated
  using (bucket_id in ('attachments', 'savings-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('attachments', 'savings-images')
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "myLife own files: delete" on storage.objects
  for delete to authenticated
  using (bucket_id in ('attachments', 'savings-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
