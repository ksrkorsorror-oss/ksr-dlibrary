import { FILE_LIMITS, STORAGE_BUCKETS } from './config.js';
import { supabase } from './supabase-client.js';

function randomUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ PDF ได้'));
    reader.readAsDataURL(file);
  });
}

export function validatePdfFile(file) {
  if (!file) return 'กรุณาเลือกไฟล์ PDF';
  const isPdfType = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdfType) {
    return 'อนุญาตเฉพาะไฟล์ PDF เท่านั้น (ไฟล์ HTML แบบโต้ตอบสงวนให้ผู้ดูแลระบบนำเข้าทางโฟลเดอร์ระบบ)';
  }
  if (file.size > FILE_LIMITS.PDF_DIRECT_MAX_BYTES) {
    return 'ไฟล์ PDF มีขนาดเกิน 3 MB กรุณาสลับไปโหมด "แนบลิงก์ Google Drive" แล้วกดเปิดโฟลเดอร์กลางเพื่อวางไฟล์และคัดลอกลิงก์มาแปะแทน';
  }
  return null;
}

export async function uploadPdfToGoogleDrive(file, category = 'manual') {
  const validationError = validatePdfFile(file);
  if (validationError) throw new Error(validationError);

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('เซสชันหมดอายุ กรุณาเข้าห้องสมุดผ่าน All KSR ใหม่อีกครั้ง');
  }

  const base64 = await fileToBase64(file);
  const safeName = `${Date.now()}_${file.name.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9._-]/g, '_')}`;

  const res = await fetch('/api/storage/upload-gdrive', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      fileName: safeName,
      mimeType: 'application/pdf',
      category,
      base64,
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok || !json.url) {
    throw new Error(json.error || 'อัปโหลดไฟล์ PDF เข้า Google Drive ไม่สำเร็จ');
  }

  return {
    publicUrl: json.url,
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
