begin;

alter table public.library_documents
  add column if not exists library_sort_order integer not null default 0;

drop index if exists public.library_documents_published_order;

create index library_documents_published_order
  on public.library_documents (library_sort_order asc, library_created_at desc, library_id)
  where library_is_published;

commit;
