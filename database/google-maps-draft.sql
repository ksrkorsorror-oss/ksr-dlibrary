insert into public.library_documents (
  library_id, library_title, library_category, library_file_path,
  library_cover_path, library_is_published
) values (
  'a1c4e9b2-3d7f-4a8e-9b1c-2d3e4f5a6b7c',
  'คู่มือวิธีปักหมุด Google Maps — ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  'manual', 'manuals/google-maps.html', 'covers/maps.svg', false
)
on conflict (library_id) do nothing;

select library_title, library_is_published
from public.library_documents
where library_id = 'a1c4e9b2-3d7f-4a8e-9b1c-2d3e4f5a6b7c';
