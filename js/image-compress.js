import { FILE_LIMITS } from './config.js';

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    };
    img.src = url;
  });
}

function canvasToWebpBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('ไม่สามารถแปลงรูปภาพเป็น WebP ได้'));
      },
      'image/webp',
      quality
    );
  });
}

export async function compressCoverImage(file) {
  if (!file) throw new Error('ไม่พบไฟล์รูปภาพ');
  if (file.type === 'image/svg+xml') {
    if (file.size > 512 * 1024) {
      throw new Error('ไฟล์ SVG ปกต้องมีขนาดไม่เกิน 512 KB');
    }
    return file;
  }

  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('รองรับเฉพาะรูปภาพ JPG, PNG, WebP หรือ SVG เท่านั้น');
  }

  const img = await loadImageElement(file);
  const maxW = FILE_LIMITS.COVER_MAX_WIDTH;
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await canvasToWebpBlob(canvas, FILE_LIMITS.COVER_WEBP_QUALITY);
  return new File([blob], 'cover.webp', { type: 'image/webp' });
}

export async function extractPdfFirstPageCover(pdfFile) {
  if (!pdfFile || pdfFile.type !== 'application/pdf') {
    throw new Error('กรุณาเลือกไฟล์ PDF ก่อนดึงภาพหน้าแรก');
  }

  const pdfjs = await import(
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs'
  );
  pdfjs.GlobalWorkerOptions.workerSrc =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs';

  const buffer = await pdfFile.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buffer }).promise;
  const page = await pdf.getPage(1);

  const baseViewport = page.getViewport({ scale: 1 });
  const targetWidth = Math.min(720, FILE_LIMITS.COVER_MAX_WIDTH);
  const scale = targetWidth / baseViewport.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  const blob = await canvasToWebpBlob(canvas, FILE_LIMITS.COVER_WEBP_QUALITY);
  return new File([blob], 'pdf-cover.webp', { type: 'image/webp' });
}
