import { CATEGORY_LABELS, SOURCE_TYPE_LABELS } from './config.js';
import { createAutoCoverDataUrl } from './auto-cover.js';
import { escapeHtml, isSafeImageSrc } from './sanitize.js';
import { formatBytes } from './supabase-client.js';
import { bindFormMediaControls } from './admin-form-media.js';
import { saveDocumentFromForm } from './admin-form-submit.js';

export function setupDocumentFormModal({ getStaff, onSaved, showToast }) {
  const modal = document.getElementById('doc-modal');
  const titleHeading = document.getElementById('doc-modal-title');
  const form = document.getElementById('doc-form');
  const errorBox = document.getElementById('doc-form-error');
  const saveBtn = document.getElementById('doc-save-btn');
  const previewEl = document.getElementById('live-preview-card');

  const els = {
    title: document.getElementById('doc-title'),
    category: document.getElementById('doc-category'),
    code: document.getElementById('doc-code'),
    description: document.getElementById('doc-description'),
    keywords: document.getElementById('doc-keywords'),
    sourceType: document.getElementById('doc-source-type'),
    optStatic: document.getElementById('opt-static-source'),
    pdfGroup: document.getElementById('pdf-upload-group'),
    pdfDropzone: document.getElementById('pdf-dropzone'),
    pdfInput: document.getElementById('doc-pdf-file'),
    pdfStatus: document.getElementById('pdf-file-status'),
    urlGroup: document.getElementById('external-url-group'),
    urlLabel: document.getElementById('doc-file-url-label'),
    urlInput: document.getElementById('doc-file-url'),
    testUrlBtn: document.getElementById('test-url-btn'),
    gdriveWarn: document.getElementById('gdrive-warning'),
    coverInput: document.getElementById('doc-cover-file'),
    extractPdfBtn: document.getElementById('extract-pdf-cover-btn'),
    autoCoverBtn: document.getElementById('auto-cover-btn'),
    coverStatus: document.getElementById('cover-status'),
    sortOrder: document.getElementById('doc-sort-order'),
    status: document.getElementById('doc-status'),
    optPublished: document.getElementById('opt-status-published'),
    reviewGroup: document.getElementById('review-note-group'),
    reviewNote: document.getElementById('doc-review-note'),
  };

  const state = {
    editingDoc: null,
    pendingPdfFile: null,
    pendingCoverFile: null,
    previewCoverUrl: '',
    previewBlobUrl: '',
    revokeBlob() {
      if (this.previewBlobUrl) {
        URL.revokeObjectURL(this.previewBlobUrl);
        this.previewBlobUrl = '';
      }
    },
  };

  const showError = (msg) => {
    errorBox.textContent = msg || '';
    errorBox.hidden = !msg;
  };

  const renderPreview = () => {
    const title = els.title.value.trim() || 'ชื่อเอกสารตัวอย่าง';
    const cat = els.category.value;
    const src = els.sourceType.value === 'upload_gdrive' ? 'external_gdrive' : els.sourceType.value;
    const desc = els.description.value.trim();
    const coverSrc =
      state.previewCoverUrl ||
      createAutoCoverDataUrl({ code: els.code.value, title, category: cat });
    const safeCover = isSafeImageSrc(coverSrc) ? escapeHtml(coverSrc) : 'covers/gmail.svg';

    previewEl.innerHTML = `
      <div class="book-card">
        <div class="book-cover"><img src="${safeCover}" alt="ตัวอย่างปก"></div>
        <div class="book-body">
          <div class="book-badges">
            <span class="book-badge">${escapeHtml(CATEGORY_LABELS[cat] || cat)}</span>
            <span class="book-source">${escapeHtml(SOURCE_TYPE_LABELS[src] || src)}</span>
          </div>
          <h3 class="book-title">${escapeHtml(title)}</h3>
          ${desc ? `<p class="book-desc">${escapeHtml(desc)}</p>` : ''}
        </div>
      </div>`;
  };

  const syncSourceUI = () => {
    const src = els.sourceType.value;
    const isPdfUpload = src === 'upload_gdrive';
    els.pdfGroup.hidden = !isPdfUpload;
    els.urlGroup.hidden = isPdfUpload;
    els.extractPdfBtn.hidden = !isPdfUpload;
    els.gdriveWarn.hidden = src !== 'external_gdrive' && src !== 'external_url';
    els.urlLabel.textContent =
      src === 'static'
        ? 'พาธไฟล์ HTML ภายในระบบ (เช่น manuals/file.html) *'
        : src === 'external_gdrive'
          ? 'ลิงก์แชร์จาก Google Drive *'
          : 'ลิงก์เอกสารภายนอก (https://...) *';
    renderPreview();
  };

  const closeModal = () => {
    state.revokeBlob();
    modal.close();
  };

  els.sortOrder.addEventListener('focus', (e) => e.target.select());
  ['title', 'category', 'code', 'description'].forEach((k) => els[k].addEventListener('input', renderPreview));
  els.sourceType.addEventListener('change', syncSourceUI);
  document.getElementById('doc-modal-close').addEventListener('click', closeModal);
  document.getElementById('doc-cancel-btn').addEventListener('click', closeModal);

  bindFormMediaControls({ els, state, showError, renderPreview });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    saveBtn.disabled = true;
    saveBtn.textContent = 'กำลังบันทึก…';
    try {
      await saveDocumentFromForm({
        staff: getStaff(),
        editingDoc: state.editingDoc,
        pendingPdfFile: state.pendingPdfFile,
        pendingCoverFile: state.pendingCoverFile,
        values: {
          title: els.title.value,
          category: els.category.value,
          code: els.code.value,
          description: els.description.value,
          keywords: els.keywords.value,
          sourceType: els.sourceType.value,
          fileUrl: els.urlInput.value,
          sortOrder: els.sortOrder.value,
          status: els.status.value,
          reviewNote: els.reviewNote.value,
        },
      });
      const wasEdit = Boolean(state.editingDoc);
      closeModal();
      showToast(wasEdit ? 'บันทึกการแก้ไขเอกสารเรียบร้อยแล้ว' : 'เพิ่มเอกสารใหม่เรียบร้อยแล้ว');
      await onSaved();
    } catch (err) {
      showError(err.message || 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'บันทึกเอกสาร';
    }
  });

  return {
    open(doc = null, defaultSortOrder = 10) {
      const staff = getStaff();
      state.editingDoc = doc;
      state.pendingPdfFile = null;
      state.pendingCoverFile = null;
      state.revokeBlob();
      showError('');
      form.reset();

      els.optStatic.hidden = !staff?.isAdmin;
      els.optPublished.hidden = !staff?.canPublish;
      els.reviewGroup.hidden = !staff?.isAdmin;

      titleHeading.textContent = doc ? 'แก้ไขเอกสาร' : 'เพิ่มเอกสารใหม่';
      els.title.value = doc?.library_title || '';
      els.category.value = doc?.library_category || 'manual';
      els.code.value = doc?.library_code || '';
      els.description.value = doc?.library_description || '';
      els.keywords.value = doc?.library_keywords || '';
      els.sourceType.value = doc
        ? doc.library_source_type === 'storage_pdf'
          ? 'upload_gdrive'
          : doc.library_source_type
        : 'upload_gdrive';
      els.urlInput.value = doc ? doc.library_file_path || '' : '';
      els.pdfStatus.textContent = doc?.library_file_path
        ? 'มีไฟล์เอกสารเดิมอยู่แล้ว — เลือกไฟล์ PDF ใหม่หากต้องการอัปโหลดทับเข้า Google Drive'
        : 'ลากวางไฟล์ PDF ที่นี่ ระบบจะอัปโหลดเข้าโฟลเดอร์ Google Drive กลางของ กสร. อัตโนมัติ (ไม่เปลืองโควต้า Supabase)';
      els.sortOrder.value = String(doc ? Number(doc.library_sort_order || 0) : defaultSortOrder);
      els.status.value = doc?.library_status || (staff?.canPublish ? 'published' : 'pending_review');
      els.reviewNote.value = doc?.library_review_note || '';
      state.previewCoverUrl = doc?.library_cover_path || '';
      els.coverStatus.textContent = doc?.library_cover_path
        ? 'ใช้ภาพปกปัจจุบัน (สามารถอัปโหลดใหม่หรือสร้างปกอัตโนมัติแทนได้)'
        : 'หากไม่เลือกรูปปก ระบบจะสร้างปกมาตรฐาน กสร. ให้อัตโนมัติ';

      syncSourceUI();
      modal.showModal();
    },
  };
}
