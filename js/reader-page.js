import { CATEGORY_LABELS, SOURCE_TYPE_LABELS } from './config.js';
import { fetchPublicDocumentById } from './document-service.js';
import {
  escapeHtml,
  isGoogleDriveFolderUrl,
  isSafeDocumentHref,
  toGoogleDrivePreviewUrl,
} from './sanitize.js';
import { formatBytes } from './supabase-client.js';

const rootEl = document.getElementById('reader-root');
const toastEl = document.getElementById('toast');
let toastTimer = null;

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function resolveEmbedUrl(doc) {
  const url = String(doc.library_file_path || '').trim();
  if (!isSafeDocumentHref(url)) return null;

  if (doc.library_source_type === 'external_gdrive') {
    if (isGoogleDriveFolderUrl(url)) return null;
    return toGoogleDrivePreviewUrl(url);
  }
  if (doc.library_source_type === 'storage_pdf') {
    return url;
  }
  if (doc.library_source_type === 'static') {
    return url;
  }
  return null;
}

function renderDocument(doc) {
  document.title = `${doc.library_title} · KSR-DLibrary`;

  const safeTitle = escapeHtml(doc.library_title);
  const safeCode = doc.library_code ? `<span class="book-source">${escapeHtml(doc.library_code)}</span>` : '';
  const safeCategory = escapeHtml(CATEGORY_LABELS[doc.library_category] || doc.library_category);
  const safeSource = escapeHtml(SOURCE_TYPE_LABELS[doc.library_source_type] || 'เอกสาร');
  const sizeText = formatBytes(doc.library_file_size_bytes);
  const safeDesc = doc.library_description ? `<p class="reader-desc">${escapeHtml(doc.library_description)}</p>` : '';
  const safeOriginalUrl = isSafeDocumentHref(doc.library_file_path) ? escapeHtml(doc.library_file_path) : '';
  const embedUrl = resolveEmbedUrl(doc);

  const frameMarkup = embedUrl
    ? `<div class="reader-frame-wrap">
         <iframe class="reader-frame" src="${escapeHtml(embedUrl)}" title="${safeTitle}" loading="eager" referrerpolicy="no-referrer"></iframe>
       </div>`
    : `<div class="empty-state reader-external-box">
         <p>เอกสารฉบับนี้จัดเก็บอยู่ที่แหล่งภายนอกหรือโฟลเดอร์คลาวด์</p>
         ${safeOriginalUrl ? `<a class="btn-primary" href="${safeOriginalUrl}" target="_blank" rel="noopener noreferrer">เปิดเอกสารในหน้าต่างใหม่ ↗</a>` : ''}
       </div>`;

  rootEl.innerHTML = `
    <div class="reader-header">
      <div class="reader-meta">
        <div class="book-badges">
          <span class="book-badge">${safeCategory}</span>
          ${safeCode}
          <span class="book-source">${safeSource}${sizeText ? ` • ${sizeText}` : ''}</span>
        </div>
        <h1 class="reader-title">${safeTitle}</h1>
        ${safeDesc}
      </div>
      <div class="reader-actions">
        <button type="button" id="copy-doc-link" class="btn-secondary">คัดลอกลิงก์</button>
        ${safeOriginalUrl ? `<a class="btn-primary" href="${safeOriginalUrl}" target="_blank" rel="noopener noreferrer">เปิดเต็มจอ / ดาวน์โหลด ↗</a>` : ''}
      </div>
    </div>
    ${frameMarkup}
  `;

  document.getElementById('copy-doc-link')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('คัดลอกลิงก์หน้าเอกสารเรียบร้อยแล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกลิงก์อัตโนมัติได้');
    }
  });
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id')?.trim();
  if (!id) {
    rootEl.innerHTML = '<div class="empty-state">ไม่พบรหัสเอกสารที่ต้องการเปิดอ่าน</div>';
    return;
  }

  try {
    const doc = await fetchPublicDocumentById(id);
    if (!doc) {
      rootEl.innerHTML = '<div class="empty-state">ไม่พบเอกสารนี้ หรือเอกสารยังไม่ได้เผยแพร่</div>';
      return;
    }
    renderDocument(doc);
  } catch (err) {
    rootEl.innerHTML = `<div class="empty-state">ไม่สามารถโหลดเอกสารได้ (${escapeHtml(err.message)})</div>`;
  }
}

init();
