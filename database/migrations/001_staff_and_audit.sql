-- 001: Staff permissions allowlist & audit logs for KSR-DLibrary
begin;

create table if not exists public.app_library_users (
  app_user_id uuid primary key references auth.users(id) on delete cascade,
  app_email text not null unique check (btrim(app_email) <> ''),
  app_full_name text not null check (btrim(app_full_name) <> ''),
  app_department text,
  app_role text not null default 'subadmin' check (app_role in ('admin', 'subadmin')),
  app_can_publish boolean not null default true,
  app_is_active boolean not null default true,
  app_created_at timestamptz not null default now(),
  app_updated_at timestamptz not null default now()
);

create table if not exists public.app_library_audit_logs (
  app_log_id uuid primary key default gen_random_uuid(),
  app_actor_id uuid references auth.users(id) on delete set null,
  app_actor_name text,
  app_action text not null check (btrim(app_action) <> ''),
  app_target_table text not null check (btrim(app_target_table) <> ''),
  app_target_id uuid,
  app_detail jsonb not null default '{}'::jsonb,
  app_created_at timestamptz not null default now()
);

create index if not exists idx_app_library_audit_created
  on public.app_library_audit_logs (app_created_at desc);

-- Security-definer helper functions (prevent RLS recursion)
create or replace function public.app_is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.app_library_users
    where app_user_id = auth.uid()
      and app_is_active = true
      and app_role in ('admin', 'subadmin')
  );
$$;

create or replace function public.app_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.app_library_users
    where app_user_id = auth.uid()
      and app_is_active = true
      and app_role = 'admin'
  );
$$;

create or replace function public.app_can_publish_directly()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.app_library_users
    where app_user_id = auth.uid()
      and app_is_active = true
      and (app_role = 'admin' or app_can_publish = true)
  );
$$;

create or replace function public.app_write_audit_log(
  p_action text,
  p_target_table text,
  p_target_id uuid,
  p_detail jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
begin
  if auth.uid() is null then
    return;
  end if;

  select app_full_name
  into v_actor_name
  from public.app_library_users
  where app_user_id = auth.uid();

  insert into public.app_library_audit_logs (
    app_actor_id, app_actor_name, app_action, app_target_table, app_target_id, app_detail
  ) values (
    auth.uid(),
    coalesce(v_actor_name, 'ระบบ'),
    p_action,
    p_target_table,
    p_target_id,
    coalesce(p_detail, '{}'::jsonb)
  );
end;
$$;

-- RLS on app_library_users (PDPA: never readable by anon)
alter table public.app_library_users enable row level security;
revoke all on public.app_library_users from public, anon, authenticated;
grant select, update on public.app_library_users to authenticated;

drop policy if exists app_library_users_select_self_or_admin on public.app_library_users;
create policy app_library_users_select_self_or_admin
  on public.app_library_users for select to authenticated
  using (app_user_id = auth.uid() or public.app_is_admin());

drop policy if exists app_library_users_update_admin on public.app_library_users;
create policy app_library_users_update_admin
  on public.app_library_users for update to authenticated
  using (public.app_is_admin())
  with check (public.app_is_admin());

-- RLS on app_library_audit_logs (read-only for admin; written via triggers/RPC)
alter table public.app_library_audit_logs enable row level security;
revoke all on public.app_library_audit_logs from public, anon, authenticated;
grant select on public.app_library_audit_logs to authenticated;

drop policy if exists app_library_audit_select_admin on public.app_library_audit_logs;
create policy app_library_audit_select_admin
  on public.app_library_audit_logs for select to authenticated
  using (public.app_is_admin());

grant execute on function public.app_is_active_staff() to anon, authenticated;
grant execute on function public.app_is_admin() to anon, authenticated;
grant execute on function public.app_can_publish_directly() to anon, authenticated;
grant execute on function public.app_write_audit_log(text, text, uuid, jsonb) to authenticated;

commit;
