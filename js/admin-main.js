import {
  consumeSsoHashIfPresent,
  getAllKsrBridgeUrl,
  getAllKsrLoginUrl,
  loadActiveStaffProfile,
  signOutStaff,
} from './auth-gate.js';
import { fetchAdminDocuments } from './document-service.js';
import { bindDocumentListActions, setupConfirmDialog } from './admin-actions.js';
import { renderAdminDocumentList, renderAdminStats } from './admin-documents-ui.js';
import { setupDocumentFormModal } from './admin-form-ui.js';
import { renderAuditTab, renderStaffTab } from './admin-staff-ui.js';

const authLoading = document.getElementById('auth-loading');
const authGate = document.getElementById('auth-gate');
const authError = document.getElementById('auth-error');
const ssoBtn = document.getElementById('all-ksr-sso-btn');
const loginLink = document.getElementById('all-ksr-login-link');
const adminApp = document.getElementById('admin-app');
const staffPill = document.getElementById('staff-pill');
const logoutBtn = document.getElementById('logout-btn');
const statsGrid = document.getElementById('stats-grid');
const docListEl = document.getElementById('admin-doc-list');
const searchInput = document.getElementById('admin-search');
const catFilter = document.getElementById('admin-category-filter');
const statusFilter = document.getElementById('admin-status-filter');
const docsPanel = document.getElementById('tab-documents-panel');
const staffPanel = document.getElementById('tab-staff-panel');
const auditPanel = document.getElementById('tab-audit-panel');
const toastEl = document.getElementById('toast');

let currentStaff = null;
let allDocs = [];
let activeTab = 'documents';
let toastTimer = null;

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3000);
}

function showAuthError(msg) {
  authError.textContent = msg || '';
  authError.hidden = !msg;
}

function getFilteredDocs() {
  const term = searchInput.value.trim().toLowerCase();
  const cat = catFilter.value;
  const st = statusFilter.value;
  return allDocs.filter((d) => {
    const matchCat = cat === 'all' || d.library_category === cat;
    const matchStatus = activeTab === 'trash' || st === 'all' || d.library_status === st;
    const hay = `${d.library_title || ''} ${d.library_code || ''} ${d.library_keywords || ''} ${d.library_uploaded_by_name || ''}`.toLowerCase();
    return matchCat && matchStatus && (!term || hay.includes(term));
  });
}

async function reloadDocuments() {
  docListEl.innerHTML = '<div class="empty-state">กำลังโหลดรายการเอกสาร…</div>';
  try {
    const isTrash = activeTab === 'trash';
    allDocs = await fetchAdminDocuments({ includeTrash: isTrash });
    if (!isTrash) renderAdminStats(statsGrid, allDocs);
    renderAdminDocumentList(docListEl, getFilteredDocs(), { staff: currentStaff, isTrash });
  } catch (err) {
    docListEl.innerHTML = `<div class="empty-state">โหลดข้อมูลไม่สำเร็จ: ${err.message}</div>`;
  }
}

const askConfirm = setupConfirmDialog();
const formModal = setupDocumentFormModal({
  getStaff: () => currentStaff,
  onSaved: reloadDocuments,
  showToast,
});

bindDocumentListActions({
  docListEl,
  getDocs: () => allDocs,
  formModal,
  askConfirm,
  reloadDocuments,
  showToast,
});

function setTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
  });
  docsPanel.hidden = tab !== 'documents' && tab !== 'trash';
  statusFilter.parentElement.hidden = tab === 'trash';
  staffPanel.hidden = tab !== 'staff';
  auditPanel.hidden = tab !== 'audit';

  if (tab === 'documents' || tab === 'trash') reloadDocuments();
  else if (tab === 'staff') renderStaffTab(staffPanel, { currentUserId: currentStaff.userId, showToast });
  else if (tab === 'audit') renderAuditTab(auditPanel);
}

function enterAdminDashboard(staff) {
  currentStaff = staff;
  authLoading.hidden = true;
  authGate.hidden = true;
  adminApp.hidden = false;
  logoutBtn.hidden = false;
  staffPill.hidden = false;
  staffPill.textContent = `${staff.fullName} (${staff.isAdmin ? 'Admin' : 'เจ้าหน้าที่'})`;

  document.querySelectorAll('.tab-btn[data-tab="trash"], .tab-btn[data-tab="staff"], .tab-btn[data-tab="audit"]')
    .forEach((btn) => { btn.hidden = !staff.isAdmin; });

  setTab('documents');
}

function showLoginScreen(errorMessage = '') {
  currentStaff = null;
  authLoading.hidden = true;
  adminApp.hidden = true;
  logoutBtn.hidden = true;
  staffPill.hidden = true;
  authGate.hidden = false;
  showAuthError(errorMessage);
}

logoutBtn.addEventListener('click', async () => {
  await signOutStaff();
  showLoginScreen();
  showToast('ออกจากระบบเรียบร้อยแล้ว');
});

document.getElementById('add-doc-btn').addEventListener('click', () => {
  const maxOrder = allDocs.reduce((m, d) => Math.max(m, Number(d.library_sort_order || 0)), 0);
  formModal.open(null, maxOrder + 1);
});

document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => setTab(btn.dataset.tab));
});

[searchInput, catFilter, statusFilter].forEach((el) => {
  el.addEventListener('input', () => {
    renderAdminDocumentList(docListEl, getFilteredDocs(), { staff: currentStaff, isTrash: activeTab === 'trash' });
  });
});

ssoBtn.href = getAllKsrBridgeUrl();
loginLink.href = getAllKsrLoginUrl();

async function boot() {
  try {
    await consumeSsoHashIfPresent();
    const staff = await loadActiveStaffProfile();
    if (staff) enterAdminDashboard(staff);
    else showLoginScreen();
  } catch (err) {
    showLoginScreen(err.message);
  }
}

boot();
