insert into public.library_documents (
  library_id, library_title, library_category, library_file_path,
  library_cover_path, library_is_published
) values (
  'f8be8fe7-8768-4920-b3e2-dacf465c5d80',
  'คู่มือวิธีสมัครบัญชี Gmail — ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  'manual', 'manuals/gmail.html', 'covers/gmail.svg', false
)
on conflict (library_id) do nothing;

select library_title, library_is_published
from public.library_documents
where library_id = 'f8be8fe7-8768-4920-b3e2-dacf465c5d80';
