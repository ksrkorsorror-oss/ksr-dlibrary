-- Initial catalog for KSR_DLibrary. Apply once in the target project's SQL Editor.
begin;

create table public.library_documents (
  library_id uuid primary key default gen_random_uuid(),
  library_title text not null check (btrim(library_title) <> ''),
  library_category text not null check (
    library_category in ('manual', 'form', 'law', 'document')
  ),
  library_file_path text not null check (btrim(library_file_path) <> ''),
  library_cover_path text,
  library_sort_order integer not null default 0,
  library_is_published boolean not null default false,
  library_created_at timestamptz not null default now()
);

alter table public.library_documents enable row level security;
revoke all on public.library_documents from public, anon, authenticated;
grant select on public.library_documents to anon, authenticated;

create policy library_read_published
  on public.library_documents for select to anon, authenticated
  using (library_is_published);

create index library_documents_published_order
  on public.library_documents (library_sort_order asc, library_created_at desc, library_id)
  where library_is_published;

commit;
