insert into public.library_documents (
  library_id, library_title, library_category, library_file_path,
  library_cover_path, library_sort_order, library_is_published
) values (
  'b7e2c4d1-9a8f-4b3e-8c1d-5f6a7b8c9d0e',
  'คู่มือการใช้งานระบบรายงานผลการดำเนินงาน — ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  'manual', 'manuals/umd.html', 'covers/umd.svg', 3, true
)
on conflict (library_id) do nothing;

select library_title, library_is_published
from public.library_documents
where library_id = 'b7e2c4d1-9a8f-4b3e-8c1d-5f6a7b8c9d0e';
