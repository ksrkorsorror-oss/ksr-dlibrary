import { FILE_LIMITS, STORAGE_BUCKETS } from './config.js';
import { supabase } from './supabase-client.js';

function randomUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function validatePdfFile(file) {
  if (!file) return 'กรุณาเลือกไฟล์ PDF';
  const isPdfType = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdfType) {
    return 'อนุญาตเฉพาะไฟล์ PDF เท่านั้น (ไฟล์ HTML แบบโต้ตอบสงวนให้ผู้ดูแลระบบนำเข้าทางโฟลเดอร์ระบบ)';
  }
  if (file.size > FILE_LIMITS.PDF_MAX_BYTES) {
    return 'ไฟล์ PDF มีขนาดเกิน 5 MB กรุณาอัปโหลดขึ้น Google Drive แล้วเลือกโหมดแนบลิงก์คลาวด์แทน';
  }
  return null;
}

export async function uploadPdfToStorage(file, userId) {
  const validationError = validatePdfFile(file);
  if (validationError) throw new Error(validationError);
  if (!userId) throw new Error('ไม่พบรหัสผู้ใช้งานสำหรับอัปโหลดไฟล์');

  const storagePath = `${userId}/${randomUuid()}.pdf`;
  const { error } = await supabase.storage
    .from(STORAGE_BUCKETS.FILES)
    .upload(storagePath, file, {
      contentType: 'application/pdf',
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(`อัปโหลดไฟล์ PDF ไม่สำเร็จ: ${error.message}`);
  }

  const { data } = supabase.storage.from(STORAGE_BUCKETS.FILES).getPublicUrl(storagePath);
  return {
    publicUrl: data.publicUrl,
    storagePath,
    sizeBytes: file.size,
  };
}

export async function uploadCoverToStorage(file, userId) {
  if (!file) throw new Error('ไม่พบไฟล์รูปปก');
  if (!userId) throw new Error('ไม่พบรหัสผู้ใช้งานสำหรับอัปโหลดรูปปก');

  const isSvg = file.type === 'image/svg+xml';
  const ext = isSvg ? 'svg' : 'webp';
  const contentType = isSvg ? 'image/svg+xml' : 'image/webp';
  const storagePath = `${userId}/${randomUuid()}.${ext}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKETS.COVERS)
    .upload(storagePath, file, {
      contentType,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(`อัปโหลดรูปปกไม่สำเร็จ: ${error.message}`);
  }

  const { data } = supabase.storage.from(STORAGE_BUCKETS.COVERS).getPublicUrl(storagePath);
  return {
    publicUrl: data.publicUrl,
    storagePath,
  };
}

export async function removeStorageObject(bucket, storagePath) {
  if (!bucket || !storagePath) return;
  const { error } = await supabase.storage.from(bucket).remove([storagePath]);
  if (error) {
    console.warn(`removeStorageObject(${bucket}/${storagePath}) warning:`, error.message);
  }
}
