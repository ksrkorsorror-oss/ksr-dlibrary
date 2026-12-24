export const DEFAULT_PROD_SUPABASE_URL = 'https://vfqlwrkmbuosfrjwtnvg.supabase.co';
export const DEFAULT_PROD_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmcWx3cmttYnVvc2Zyand0bnZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NTQ5NjIsImV4cCI6MjExMjAzMDk2Mn0.3_ARI5-064OJ8OBaLpd5UwlCC7gZvU5V8kK2g-OrsZE';

export const DEFAULT_TRAIN_SUPABASE_URL = 'https://afjhwpukehmlcklvzkfa.supabase.co';
export const DEFAULT_TRAIN_SUPABASE_ANON_KEY = 'sb_publishable_56om9BD_dHXABuzGG2ZvFQ_SBSWFsIZ';

export const CENTRAL_GDRIVE_FOLDER_ID = '1olFb9SoEkejp-NfJPw0rVEFazdB4NaJW';
export const CENTRAL_GDRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${CENTRAL_GDRIVE_FOLDER_ID}`;

export const STORAGE_BUCKETS = {
  FILES: 'library-files',
  COVERS: 'library-covers',
};

export const FILE_LIMITS = {
  PDF_DIRECT_MAX_BYTES: 3 * 1024 * 1024, // 3 MB สำหรับส่งตรงเข้า Google Drive ผ่านเซิร์ฟเวอร์
  COVER_MAX_WIDTH: 1280,
  COVER_WEBP_QUALITY: 0.8,
  PAGE_SIZE: 12,
};

export const CATEGORY_LABELS = {
  manual: 'คู่มือ',
  form: 'แบบฟอร์ม',
  law: 'กฎหมาย',
  document: 'เอกสาร',
};

export const SOURCE_TYPE_LABELS = {
  static: 'คู่มือโต้ตอบ',
  storage_pdf: 'PDF',
  external_gdrive: 'Google Drive',
  external_url: 'ลิงก์ภายนอก',
};

export const STATUS_LABELS = {
  draft: 'ฉบับร่าง',
  pending_review: 'รอตรวจสอบ',
  published: 'เผยแพร่แล้ว',
  archived: 'ซ่อนไว้',
};

export const PUBLIC_DOC_COLUMNS = [
  'library_id',
  'library_code',
  'library_title',
  'library_description',
  'library_keywords',
  'library_category',
  'library_source_type',
  'library_file_path',
  'library_cover_path',
  'library_file_size_bytes',
  'library_sort_order',
].join(',');

export const ADMIN_DOC_COLUMNS = [
  PUBLIC_DOC_COLUMNS,
  'library_storage_path',
  'library_cover_storage_path',
  'library_status',
  'library_is_published',
  'library_review_note',
  'library_uploaded_by',
  'library_uploaded_by_name',
  'library_published_at',
  'library_created_at',
  'library_updated_at',
  'library_deleted_at',
].join(',');
