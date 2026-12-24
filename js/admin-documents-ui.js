import { CATEGORY_LABELS, SOURCE_TYPE_LABELS, STATUS_LABELS } from './config.js';
import { escapeHtml, isSafeDocumentHref, isSafeImageSrc } from './sanitize.js';
import { formatBytes, formatCount, formatThaiDateTime } from './supabase-client.js';

export function renderAdminStats(container, docs) {
  const activeDocs = docs.filter((d) => !d.library_deleted_at);
  const published = activeDocs.filter((d) => d.library_status === 'published').length;
  const pending = activeDocs.filter((d) => d.library_status === 'pending_review').length;
  const draft = activeDocs.filter((d) => d.library_status === 'draft').length;

  container.innerHTML = [
    { label: 'เผยแพร่แล้ว', value: published },
    { label: 'รอตรวจสอบ', value: pending },
    { label: 'ฉบับร่าง', value: draft },
    { label: 'เอกสารทั้งหมด', value: activeDocs.length },
  ]
    .map(
      (s) => `
      <div class="stat-card">
        <div class="stat-label">${s.label}</div>
        <div class="stat-value">${formatCount(s.value)}</div>
      </div>`
    )
    .join('');
}

function getPreviewHref(doc) {
  if (doc.library_source_type === 'static' && isSafeDocumentHref(doc.library_file_path)) {
    return doc.library_file_path;
  }
  if (doc.library_status === 'published' && !doc.library_deleted_at) {
    return `reader.html?id=${encodeURIComponent(doc.library_id)}`;
  }
  return isSafeDocumentHref(doc.library_file_path) ? doc.library_file_path : '#';
}

export function renderAdminDocumentList(container, docs, { staff, isTrash = false }) {
  if (!docs.length) {
    container.innerHTML = `<div class="empty-state">${isTrash ? 'ยังไม่มีรายการในถังขยะ' : 'ยังไม่มีรายการ'}</div>`;
    return;
  }

  container.innerHTML = docs
    .map((doc) => {
      const safeId = escapeHtml(doc.library_id);
      const safeTitle = escapeHtml(doc.library_title);
      const safeCover = isSafeImageSrc(doc.library_cover_path) ? escapeHtml(doc.library_cover_path) : 'covers/gmail.svg';
      const catLabel = escapeHtml(CATEGORY_LABELS[doc.library_category] || doc.library_category);
      const srcLabel = escapeHtml(SOURCE_TYPE_LABELS[doc.library_source_type] || 'เอกสาร');
      const status = doc.library_status || 'draft';
      const statusLabel = escapeHtml(STATUS_LABELS[status] || status);
      const sizeText = formatBytes(doc.library_file_size_bytes);
      const uploader = escapeHtml(doc.library_uploaded_by_name || 'ผู้ดูแลระบบ');
      const codePart = doc.library_code ? `รหัส ${escapeHtml(doc.library_code)} • ` : '';
      const openHref = escapeHtml(getPreviewHref(doc));

      const canModify =
        staff.isAdmin ||
        (doc.library_uploaded_by === staff.userId && doc.library_source_type !== 'static');

      const actionButtons = isTrash
        ? `
          <button type="button" class="btn-secondary btn-sm" data-action="restore" data-id="${safeId}">กู้คืน</button>
          <button type="button" class="btn-danger btn-sm" data-action="hard-delete" data-id="${safeId}">ลบถาวร</button>
        `
        : `
          ${
            staff.isAdmin
              ? `<div class="sort-box">
                   <label class="doc-sub" for="sort-${safeId}">ลำดับ</label>
                   <input type="number" id="sort-${safeId}" class="sort-input" min="0" step="1" inputmode="numeric" value="${Number(doc.library_sort_order || 0)}" data-sort-id="${safeId}">
                 </div>`
              : ''
          }
          <a class="btn-secondary btn-sm" href="${openHref}" target="_blank" rel="noopener noreferrer">เปิดดู ↗</a>
          ${
            staff.isAdmin && status !== 'published'
              ? `<button type="button" class="btn-primary btn-sm" data-action="publish" data-id="${safeId}">อนุมัติเผยแพร่</button>`
              : ''
          }
          ${
            staff.isAdmin && status === 'published'
              ? `<button type="button" class="btn-secondary btn-sm" data-action="archive" data-id="${safeId}">ซ่อน</button>`
              : ''
          }
          ${
            canModify
              ? `<button type="button" class="btn-secondary btn-sm" data-action="edit" data-id="${safeId}">แก้ไข</button>
                 <button type="button" class="btn-danger btn-sm" data-action="soft-delete" data-id="${safeId}">ลบ</button>`
              : ''
          }
        `;

      const reviewBanner =
        doc.library_review_note && status !== 'published'
          ? `<div class="doc-sub" style="color:#92400e;margin-top:4px;">หมายเหตุตรวจทาน: ${escapeHtml(doc.library_review_note)}</div>`
          : '';

      return `
        <article class="doc-row">
          <img class="doc-thumb" src="${safeCover}" alt="ปก ${safeTitle}" loading="lazy">
          <div class="doc-info">
            <div class="book-badges">
              <span class="status-pill status-${escapeHtml(status)}">${statusLabel}</span>
              <span class="book-badge">${catLabel}</span>
              <span class="book-source">${srcLabel}${sizeText ? ` • ${sizeText}` : ''}</span>
            </div>
            <h3>${safeTitle}</h3>
            <div class="doc-sub">${codePart}ผู้รับผิดชอบ: ${uploader} • อัปเดต ${formatThaiDateTime(doc.library_updated_at || doc.library_created_at)}</div>
            ${reviewBanner}
          </div>
          <div class="doc-row-actions">${actionButtons}</div>
        </article>`;
    })
    .join('');

  container.querySelectorAll('.sort-input').forEach((input) => {
    input.addEventListener('focus', (e) => e.target.select());
  });
}
