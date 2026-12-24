import { createAutoCoverDataUrl, createAutoCoverFile } from './auto-cover.js';
import { compressCoverImage, extractPdfFirstPageCover } from './image-compress.js';
import { normalizeUrlInput } from './sanitize.js';
import { validatePdfFile } from './storage-service.js';
import { formatBytes } from './supabase-client.js';

export function bindFormMediaControls({ els, state, showError, renderPreview }) {
  const applyPdfSelection = (file) => {
    showError('');
    const err = validatePdfFile(file);
    if (err) {
      state.pendingPdfFile = null;
      els.pdfInput.value = '';
      showError(err);
      return;
    }
    state.pendingPdfFile = file;
    els.pdfStatus.textContent = `เลือกไฟล์แล้ว: ${file.name} (${formatBytes(file.size)})`;
  };

  els.pdfInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) applyPdfSelection(e.target.files[0]);
  });

  els.pdfDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.pdfDropzone.classList.add('dragover');
  });
  els.pdfDropzone.addEventListener('dragleave', () => {
    els.pdfDropzone.classList.remove('dragover');
  });
  els.pdfDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.pdfDropzone.classList.remove('dragover');
    if (e.dataTransfer?.files?.[0]) applyPdfSelection(e.dataTransfer.files[0]);
  });

  els.testUrlBtn.addEventListener('click', () => {
    const safeUrl = normalizeUrlInput(els.urlInput.value);
    if (!safeUrl) {
      showError('กรุณากรอกลิงก์ที่ขึ้นต้นด้วย https:// ให้ถูกต้องก่อนทดลองเปิด');
      return;
    }
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
  });

  els.coverInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showError('');
    try {
      const compressed = await compressCoverImage(file);
      state.revokeBlob();
      state.pendingCoverFile = compressed;
      state.previewBlobUrl = URL.createObjectURL(compressed);
      state.previewCoverUrl = state.previewBlobUrl;
      els.coverStatus.textContent = `บีบอัดภาพปกเรียบร้อย (${formatBytes(compressed.size)})`;
      renderPreview();
    } catch (err) {
      showError(err.message);
    }
  });

  els.extractPdfBtn.addEventListener('click', async () => {
    if (!state.pendingPdfFile) {
      showError('กรุณาเลือกไฟล์ PDF ก่อนดึงภาพหน้าแรกมาทำปก');
      return;
    }
    showError('');
    els.extractPdfBtn.disabled = true;
    els.extractPdfBtn.textContent = 'กำลังสร้างภาพปกจาก PDF…';
    try {
      const coverFile = await extractPdfFirstPageCover(state.pendingPdfFile);
      state.revokeBlob();
      state.pendingCoverFile = coverFile;
      state.previewBlobUrl = URL.createObjectURL(coverFile);
      state.previewCoverUrl = state.previewBlobUrl;
      els.coverStatus.textContent = `ดึงหน้าแรกของ PDF สำเร็จ (${formatBytes(coverFile.size)})`;
      renderPreview();
    } catch (err) {
      showError(`ไม่สามารถดึงภาพหน้าแรกจาก PDF ได้: ${err.message}`);
    } finally {
      els.extractPdfBtn.disabled = false;
      els.extractPdfBtn.textContent = 'ดึงหน้าแรกของ PDF';
    }
  });

  els.autoCoverBtn.addEventListener('click', () => {
    showError('');
    state.revokeBlob();
    const opts = { code: els.code.value, title: els.title.value, category: els.category.value };
    state.pendingCoverFile = createAutoCoverFile(opts);
    state.previewCoverUrl = createAutoCoverDataUrl(opts);
    els.coverStatus.textContent = 'ใช้ปกมาตรฐาน กสร. อัตโนมัติ';
    renderPreview();
  });
}
