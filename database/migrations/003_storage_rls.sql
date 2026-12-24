-- 003: Supabase Storage buckets (library-files <= 5 MB PDF, library-covers <= 1 MB images) & Storage RLS
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'library-files',
  'library-files',
  true,
  5242880,
  array['application/pdf']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'library-covers',
  'library-covers',
  true,
  1048576,
  array['image/webp', 'image/png', 'image/jpeg', 'image/svg+xml']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Public read access for published files and covers
drop policy if exists library_storage_public_read on storage.objects;
create policy library_storage_public_read
  on storage.objects for select to anon, authenticated
  using (bucket_id in ('library-files', 'library-covers'));

-- Staff upload: must be active staff, and non-admins must upload inside their own uid/ prefix
drop policy if exists library_storage_staff_insert on storage.objects;
create policy library_storage_staff_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('library-files', 'library-covers')
    and (
      public.app_is_admin()
      or (
        public.app_is_active_staff()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

-- Staff update/delete: admin can manage any object; subadmin can only manage own uid/ prefix
drop policy if exists library_storage_staff_update on storage.objects;
create policy library_storage_staff_update
  on storage.objects for update to authenticated
  using (
    bucket_id in ('library-files', 'library-covers')
    and (
      public.app_is_admin()
      or (
        public.app_is_active_staff()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

drop policy if exists library_storage_staff_delete on storage.objects;
create policy library_storage_staff_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('library-files', 'library-covers')
    and (
      public.app_is_admin()
      or (
        public.app_is_active_staff()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

commit;
