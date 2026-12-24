import {
  hardDeleteDocument,
  restoreDocument,
  softDeleteDocument,
  updateDocumentRecord,
  updateDocumentSortOrder,
} from './document-service.js';

export function setupConfirmDialog() {
  const modal = document.getElementById('confirm-modal');
  const messageEl = document.getElementById('confirm-message');

  // Fallback light-dismiss for Safari where closedby="any" is unsupported
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    modal.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, modal); });
    modal.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, modal)) modal.close('cancel');
    });
  }

  return function askConfirm(message) {
    return new Promise((resolve) => {
      messageEl.textContent = message;
      modal.addEventListener(
        'close',
        () => {
          const confirmed = modal.returnValue === 'confirm';
          modal.returnValue = '';
          resolve(confirmed);
        },
        { once: true }
      );
      modal.showModal();
    });
  };
}

export function bindDocumentListActions({ docListEl, getDocs, formModal, askConfirm, reloadDocuments, showToast }) {
  docListEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const doc = getDocs().find((d) => d.library_id === btn.dataset.id);
    if (!doc) return;

    const action = btn.dataset.action;
    try {
      if (action === 'edit') {
        formModal.open(doc);
      } else if (action === 'publish') {
        await updateDocumentRecord(doc.library_id, { library_status: 'published', library_review_note: null });
        showToast('อนุมัติเผยแพร่เอกสารขึ้นชั้นเรียบร้อยแล้ว');
        await reloadDocuments();
      } else if (action === 'archive') {
        await updateDocumentRecord(doc.library_id, { library_status: 'archived' });
        showToast('ซ่อนเอกสารออกจากชั้นหนังสือแล้ว');
        await reloadDocuments();
      } else if (action === 'soft-delete') {
        if (!(await askConfirm(`ต้องการย้าย "${doc.library_title}" ลงถังขยะหรือไม่?`))) return;
        await softDeleteDocument(doc.library_id);
        showToast('ย้ายเอกสารลงถังขยะเรียบร้อยแล้ว');
        await reloadDocuments();
      } else if (action === 'restore') {
        await restoreDocument(doc.library_id);
        showToast('กู้คืนเอกสารเป็นฉบับร่างเรียบร้อยแล้ว');
        await reloadDocuments();
      } else if (action === 'hard-delete') {
        if (!(await askConfirm(`ยืนยันลบถาวร "${doc.library_title}" พร้อมไฟล์แนบออกจากระบบ? การกระทำนี้ไม่สามารถกู้คืนได้`))) return;
        await hardDeleteDocument(doc);
        showToast('ลบเอกสารและไฟล์แนบถาวรเรียบร้อยแล้ว');
        await reloadDocuments();
      }
    } catch (err) {
      showToast(`ดำเนินการไม่สำเร็จ: ${err.message}`);
    }
  });

  docListEl.addEventListener('change', async (e) => {
    const input = e.target.closest('input[data-sort-id]');
    if (!input) return;
    try {
      await updateDocumentSortOrder(input.dataset.sortId, input.value);
      showToast('บันทึกลำดับชั้นหนังสือเรียบร้อยแล้ว');
      await reloadDocuments();
    } catch (err) {
      showToast(`บันทึกลำดับไม่สำเร็จ: ${err.message}`);
    }
  });
}
