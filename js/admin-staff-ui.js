import { getAllKsrHrUrl } from './auth-gate.js';
import { fetchAuditLogs, fetchStaffUsers, updateStaffPermissions } from './document-service.js';
import { escapeHtml } from './sanitize.js';
import { formatThaiDateTime } from './supabase-client.js';

const ACTION_LABELS = {
  create: 'เพิ่มเอกสาร',
  update: 'แก้ไขเอกสาร',
  publish: 'อนุมัติเผยแพร่',
  submit_review: 'ส่งตรวจสอบ',
  unpublish: 'ซ่อนเอกสาร',
  reorder: 'จัดลำดับชั้นหนังสือ',
  soft_delete: 'ย้ายลงถังขยะ',
  restore: 'กู้คืนเอกสาร',
  hard_delete: 'ลบถาวร',
  staff_update: 'ปรับสิทธิ์เจ้าหน้าที่',
};

export async function renderStaffTab(container, { currentUserId, showToast }) {
  container.innerHTML = '<div class="empty-state">กำลังโหลดรายชื่อเจ้าหน้าที่…</div>';
  try {
    const users = await fetchStaffUsers();
    const banner = `
      <div class="alert-box alert-info" style="margin-bottom:14px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
        <span>การเพิ่มหรือถอดสิทธิ์เจ้าหน้าที่รายใหม่ให้กำหนดผ่านช่องติ๊ก <strong>ห้องสมุด</strong> ในระบบทำเนียบ All KSR (ระบบจะซิงก์สิทธิ์อัตโนมัติเมื่อเจ้าหน้าที่เข้าสู่ระบบ)</span>
        <a class="btn-secondary btn-sm" href="${getAllKsrHrUrl()}" target="_blank" rel="noopener noreferrer">เปิดระบบทำเนียบ All KSR ↗</a>
      </div>`;

    if (!users.length) {
      container.innerHTML = `${banner}<div class="empty-state">ยังไม่มีรายชื่อเจ้าหน้าที่ที่เชื่อมต่อเข้าสู่ห้องสมุด</div>`;
      return;
    }

    container.innerHTML = `
      ${banner}
      <div class="admin-list">
        ${users
          .map((u) => {
            const isAdminRow = u.app_role === 'admin';
            const isSelf = u.app_user_id === currentUserId;
            return `
              <div class="staff-card">
                <div>
                  <div class="book-badges">
                    <span class="book-badge">${isAdminRow ? 'ผู้ดูแลระบบ' : 'เจ้าหน้าที่ผู้รับผิดชอบ'}</span>
                    <span class="status-pill ${u.app_is_active ? 'status-published' : 'status-archived'}">${u.app_is_active ? 'เปิดใช้งาน' : 'ระงับสิทธิ์'}</span>
                  </div>
                  <h3 style="margin:6px 0 2px;font-size:16px;">${escapeHtml(u.app_full_name)}</h3>
                  <div class="doc-sub">${escapeHtml(u.app_email)}${u.app_department ? ` • ${escapeHtml(u.app_department)}` : ''}</div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;">
                  <label class="toggle-label">
                    <input type="checkbox" data-staff-id="${escapeHtml(u.app_user_id)}" data-field="app_can_publish" ${u.app_can_publish || isAdminRow ? 'checked' : ''} ${isAdminRow ? 'disabled' : ''}>
                    เผยแพร่ขึ้นชั้นได้ทันที
                  </label>
                  <label class="toggle-label">
                    <input type="checkbox" data-staff-id="${escapeHtml(u.app_user_id)}" data-field="app_is_active" ${u.app_is_active ? 'checked' : ''} ${isSelf ? 'disabled' : ''}>
                    เปิดใช้งานสิทธิ์
                  </label>
                </div>
              </div>`;
          })
          .join('')}
      </div>`;

    container.querySelectorAll('input[data-staff-id]').forEach((checkbox) => {
      checkbox.addEventListener('change', async (e) => {
        const el = e.target;
        const userId = el.dataset.staffId;
        const field = el.dataset.field;
        const checked = el.checked;
        el.disabled = true;
        try {
          await updateStaffPermissions(userId, { [field]: checked });
          showToast('อัปเดตสิทธิ์เจ้าหน้าที่เรียบร้อยแล้ว');
          await renderStaffTab(container, { currentUserId, showToast });
        } catch (err) {
          el.checked = !checked;
          showToast(`อัปเดตสิทธิ์ไม่สำเร็จ: ${err.message}`);
        } finally {
          el.disabled = false;
        }
      });
    });
  } catch (err) {
    container.innerHTML = `<div class="empty-state">ไม่สามารถโหลดรายชื่อเจ้าหน้าที่ได้ (${escapeHtml(err.message)})</div>`;
  }
}

export async function renderAuditTab(container) {
  container.innerHTML = '<div class="empty-state">กำลังโหลดประวัติการทำงาน…</div>';
  try {
    const logs = await fetchAuditLogs(80);
    if (!logs.length) {
      container.innerHTML = '<div class="empty-state">ยังไม่มีรายการประวัติการทำงาน</div>';
      return;
    }

    container.innerHTML = `
      <div class="admin-list">
        ${logs
          .map((log) => {
            const actionLabel = ACTION_LABELS[log.app_action] || log.app_action;
            const title = log.app_detail?.title ? ` — ${escapeHtml(log.app_detail.title)}` : '';
            const transition =
              log.app_detail?.from_status && log.app_detail?.to_status && log.app_detail.from_status !== log.app_detail.to_status
                ? ` (${escapeHtml(log.app_detail.from_status)} → ${escapeHtml(log.app_detail.to_status)})`
                : '';
            return `
              <div class="audit-row">
                <div>
                  <strong>${escapeHtml(actionLabel)}</strong>${title}${transition}
                  <div class="doc-sub">โดย ${escapeHtml(log.app_actor_name || 'ระบบ')}</div>
                </div>
                <div class="doc-sub">${formatThaiDateTime(log.app_created_at)}</div>
              </div>`;
          })
          .join('')}
      </div>`;
  } catch (err) {
    container.innerHTML = `<div class="empty-state">ไม่สามารถโหลดประวัติการทำงานได้ (${escapeHtml(err.message)})</div>`;
  }
}
