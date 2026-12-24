-- 002: Extend library_documents for Hybrid Storage, workflow, soft delete, audit triggers, and strict RLS
begin;

alter table public.library_documents
  add column if not exists library_code text,
  add column if not exists library_description text,
  add column if not exists library_keywords text,
  add column if not exists library_source_type text not null default 'static',
  add column if not exists library_storage_path text,
  add column if not exists library_cover_storage_path text,
  add column if not exists library_file_size_bytes bigint,
  add column if not exists library_status text not null default 'draft',
  add column if not exists library_review_note text,
  add column if not exists library_uploaded_by uuid references auth.users(id) on delete set null,
  add column if not exists library_uploaded_by_name text,
  add column if not exists library_approved_by uuid references auth.users(id) on delete set null,
  add column if not exists library_published_at timestamptz,
  add column if not exists library_updated_at timestamptz not null default now(),
  add column if not exists library_deleted_at timestamptz;

alter table public.library_documents
  drop constraint if exists chk_library_source_type,
  add constraint chk_library_source_type
    check (library_source_type in ('static', 'storage_pdf', 'external_gdrive', 'external_url'));

alter table public.library_documents
  drop constraint if exists chk_library_status,
  add constraint chk_library_status
    check (library_status in ('draft', 'pending_review', 'published', 'archived'));

-- Backfill existing published documents
update public.library_documents
set library_status = 'published',
    library_published_at = coalesce(library_published_at, library_created_at)
where library_is_published = true
  and library_status = 'draft';

-- Trigger: enforce workflow integrity, sync library_is_published, stamp uploader
create or replace function public.library_documents_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff_name text;
begin
  new.library_updated_at := now();

  if tg_op = 'INSERT' and auth.uid() is not null then
    new.library_uploaded_by := auth.uid();
    if new.library_uploaded_by_name is null or btrim(new.library_uploaded_by_name) = '' then
      select app_full_name into v_staff_name
      from public.app_library_users
      where app_user_id = auth.uid();
      new.library_uploaded_by_name := coalesce(v_staff_name, 'เจ้าหน้าที่ กสร.');
    end if;
  end if;

  if auth.uid() is not null and not public.app_is_admin() then
    if new.library_source_type = 'static' then
      raise exception 'อนุญาตให้เฉพาะผู้ดูแลระบบจัดการไฟล์ HTML ภายในระบบ';
    end if;
    if new.library_status = 'published' and not public.app_can_publish_directly() then
      raise exception 'บัญชีของท่านต้องส่งเอกสารให้ผู้ดูแลระบบตรวจสอบก่อนเผยแพร่';
    end if;
  end if;

  new.library_is_published := (new.library_status = 'published' and new.library_deleted_at is null);

  if new.library_status = 'published' and (tg_op = 'INSERT' or old.library_status <> 'published') then
    new.library_published_at := coalesce(new.library_published_at, now());
    if auth.uid() is not null then
      new.library_approved_by := auth.uid();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_library_documents_before_write on public.library_documents;
create trigger trg_library_documents_before_write
  before insert or update on public.library_documents
  for each row execute function public.library_documents_before_write();

-- Trigger: write audit trail automatically
create or replace function public.library_documents_after_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_detail jsonb;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  if tg_op = 'INSERT' then
    v_action := 'create';
    v_detail := jsonb_build_object(
      'title', new.library_title,
      'category', new.library_category,
      'status', new.library_status
    );
    perform public.app_write_audit_log(v_action, 'library_documents', new.library_id, v_detail);
  elsif tg_op = 'UPDATE' then
    if old.library_deleted_at is null and new.library_deleted_at is not null then
      v_action := 'soft_delete';
    elsif old.library_deleted_at is not null and new.library_deleted_at is null then
      v_action := 'restore';
    elsif old.library_status <> new.library_status then
      v_action := case new.library_status
        when 'published' then 'publish'
        when 'pending_review' then 'submit_review'
        when 'archived' then 'unpublish'
        else 'update'
      end;
    elsif old.library_sort_order <> new.library_sort_order and old.library_title = new.library_title then
      v_action := 'reorder';
    else
      v_action := 'update';
    end if;

    v_detail := jsonb_build_object(
      'title', new.library_title,
      'from_status', old.library_status,
      'to_status', new.library_status,
      'sort_order', new.library_sort_order
    );
    perform public.app_write_audit_log(v_action, 'library_documents', new.library_id, v_detail);
  elsif tg_op = 'DELETE' then
    perform public.app_write_audit_log(
      'hard_delete',
      'library_documents',
      old.library_id,
      jsonb_build_object('title', old.library_title)
    );
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_library_documents_after_audit on public.library_documents;
create trigger trg_library_documents_after_audit
  after insert or update or delete on public.library_documents
  for each row execute function public.library_documents_after_audit();

-- Strict RLS policies on library_documents
alter table public.library_documents enable row level security;
revoke all on public.library_documents from public, anon, authenticated;
grant select on public.library_documents to anon;
grant select, insert, update, delete on public.library_documents to authenticated;

drop policy if exists library_read_published on public.library_documents;
drop policy if exists library_anon_read_published on public.library_documents;
create policy library_anon_read_published
  on public.library_documents for select to anon
  using (library_is_published = true and library_deleted_at is null);

drop policy if exists library_auth_read on public.library_documents;
create policy library_auth_read
  on public.library_documents for select to authenticated
  using (
    (library_is_published = true and library_deleted_at is null)
    or public.app_is_admin()
    or (public.app_is_active_staff() and library_uploaded_by = auth.uid() and library_deleted_at is null)
  );

drop policy if exists library_auth_insert on public.library_documents;
create policy library_auth_insert
  on public.library_documents for insert to authenticated
  with check (
    public.app_is_admin()
    or (
      public.app_is_active_staff()
      and library_source_type <> 'static'
      and (library_status in ('draft', 'pending_review') or public.app_can_publish_directly())
    )
  );

drop policy if exists library_auth_update on public.library_documents;
create policy library_auth_update
  on public.library_documents for update to authenticated
  using (
    public.app_is_admin()
    or (
      public.app_is_active_staff()
      and library_uploaded_by = auth.uid()
      and library_deleted_at is null
      and library_source_type <> 'static'
    )
  )
  with check (
    public.app_is_admin()
    or (
      public.app_is_active_staff()
      and library_uploaded_by = auth.uid()
      and library_source_type <> 'static'
      and (library_status in ('draft', 'pending_review', 'archived') or public.app_can_publish_directly())
    )
  );

drop policy if exists library_auth_delete_admin on public.library_documents;
create policy library_auth_delete_admin
  on public.library_documents for delete to authenticated
  using (public.app_is_admin());

-- Refresh indexes
drop index if exists public.library_documents_published_order;
create index library_documents_published_order
  on public.library_documents (library_sort_order asc, library_created_at desc, library_id)
  where library_is_published = true and library_deleted_at is null;

create index if not exists library_documents_admin_status
  on public.library_documents (library_status, library_deleted_at, library_sort_order asc);

commit;
