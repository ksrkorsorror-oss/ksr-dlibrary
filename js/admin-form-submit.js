import { STORAGE_BUCKETS } from './config.js';
import { createAutoCoverFile } from './auto-cover.js';
import { createDocumentRecord, updateDocumentRecord } from './document-service.js';
import { normalizeUrlInput } from './sanitize.js';
import {
  removeStorageObject,
  uploadCoverToStorage,
  uploadPdfToStorage,
} from './storage-service.js';

export async function saveDocumentFromForm({
  staff,
  editingDoc,
  values,
  pendingPdfFile,
  pendingCoverFile,
}) {
  if (!staff) throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');

  const title = values.title.trim();
  if (!title) throw new Error('กรุณากรอกชื่อเอกสาร');

  const sourceType = values.sourceType;
  let filePath = editingDoc?.library_file_path || '';
  let storagePath = editingDoc?.library_storage_path || null;
  let fileSizeBytes = editingDoc?.library_file_size_bytes || null;
  const oldStoragePath = editingDoc?.library_storage_path || null;
  const oldCoverStoragePath = editingDoc?.library_cover_storage_path || null;

  if (sourceType === 'storage_pdf' && !pendingPdfFile && !editingDoc?.library_storage_path) {
    throw new Error('กรุณาเลือกไฟล์ PDF ที่ต้องการอัปโหลด');
  }

  if (sourceType !== 'storage_pdf') {
    filePath = normalizeUrlInput(values.fileUrl);
    if (!filePath) {
      throw new Error('กรุณากรอกลิงก์เอกสารให้ถูกต้อง (ขึ้นต้นด้วย https:// หรือ manuals/)');
    }
    storagePath = null;
    fileSizeBytes = null;
  }

  if (sourceType === 'storage_pdf' && pendingPdfFile) {
    const uploadedPdf = await uploadPdfToStorage(pendingPdfFile, staff.userId);
    filePath = uploadedPdf.publicUrl;
    storagePath = uploadedPdf.storagePath;
    fileSizeBytes = uploadedPdf.sizeBytes;
  }

  let coverPath = editingDoc?.library_cover_path || null;
  let coverStoragePath = editingDoc?.library_cover_storage_path || null;
  const coverToUpload =
    pendingCoverFile ||
    (!coverPath
      ? createAutoCoverFile({ code: values.code, title, category: values.category })
      : null);

  if (coverToUpload) {
    const uploadedCover = await uploadCoverToStorage(coverToUpload, staff.userId);
    coverPath = uploadedCover.publicUrl;
    coverStoragePath = uploadedCover.storagePath;
  }

  const payload = {
    library_title: title,
    library_category: values.category,
    library_code: values.code.trim() || null,
    library_description: values.description.trim() || null,
    library_keywords: values.keywords.trim() || null,
    library_source_type: sourceType,
    library_file_path: filePath,
    library_storage_path: storagePath,
    library_cover_path: coverPath,
    library_cover_storage_path: coverStoragePath,
    library_file_size_bytes: fileSizeBytes,
    library_sort_order: Math.max(0, Number.parseInt(values.sortOrder, 10) || 0),
    library_status: values.status,
    library_review_note: staff.isAdmin
      ? values.reviewNote.trim() || null
      : editingDoc?.library_review_note || null,
  };

  if (editingDoc) await updateDocumentRecord(editingDoc.library_id, payload);
  else await createDocumentRecord(payload);

  if (oldStoragePath && oldStoragePath !== storagePath) {
    await removeStorageObject(STORAGE_BUCKETS.FILES, oldStoragePath);
  }
  if (oldCoverStoragePath && oldCoverStoragePath !== coverStoragePath) {
    await removeStorageObject(STORAGE_BUCKETS.COVERS, oldCoverStoragePath);
  }
}
