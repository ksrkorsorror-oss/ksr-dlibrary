import { CATEGORY_LABELS, SOURCE_TYPE_LABELS } from './config.js';
import { initSilentStaffHeaderBar } from './auth-gate.js';
import { fetchPublicDocuments } from './document-service.js';
import { escapeHtml, isSafeDocumentHref, isSafeImageSrc } from './sanitize.js';
import { formatBytes, formatCount } from './supabase-client.js';

const queryInput = document.getElementById('query');
const categoriesEl = document.getElementById('categories');
const resultsEl = document.getElementById('results');
const headingEl = document.getElementById('heading');
const resultMetaEl = document.getElementById('result-meta');
const tilesBtn = document.getElementById('tiles');
const rowsBtn = document.getElementById('rows');
const loadMoreWrap = document.getElementById('load-more-wrap');
const loadMoreBtn = document.getElementById('load-more-btn');
const toastEl = document.getElementById('toast');
const staffHeaderActions = document.getElementById('staff-header-actions');
const staffHeaderPill = document.getElementById('staff-header-pill');
const homeLogoutBtn = document.getElementById('home-logout-btn');

let items = [];
let totalCount = 0;
let activeCategory = 'all';
let searchTerm = '';
let currentPage = 0;
let debounceTimer = null;
let toastTimer = null;

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function getDocumentOpenHref(doc) {
  if (doc.library_source_type === 'static' && isSafeDocumentHref(doc.library_file_path)) {
    return doc.library_file_path;
  }
  return `reader.html?id=${encodeURIComponent(doc.library_id)}`;
}

function renderCard(doc) {
  const safeTitle = escapeHtml(doc.library_title);
  const safeCategory = escapeHtml(CATEGORY_LABELS[doc.library_category] || doc.library_category);
  const safeSource = escapeHtml(SOURCE_TYPE_LABELS[doc.library_source_type] || 'เอกสาร');
  const safeCover = isSafeImageSrc(doc.library_cover_path) ? escapeHtml(doc.library_cover_path) : 'covers/gmail.svg';
  const openHref = escapeHtml(getDocumentOpenHref(doc));
  const sizeText = formatBytes(doc.library_file_size_bytes);
  const metaParts = [safeSource, sizeText].filter(Boolean).join(' • ');
  const safeDesc = doc.library_description ? `<p class="book-desc">${escapeHtml(doc.library_description)}</p>` : '';

  return `
    <article class="book-card">
      <a class="book-card-link" href="${openHref}">
        <div class="book-cover">
          <img src="${safeCover}" alt="ปก ${safeTitle}" loading="lazy">
        </div>
        <div class="book-body">
          <div class="book-badges">
            <span class="book-badge">${safeCategory}</span>
            <span class="book-source">${metaParts}</span>
          </div>
          <h3 class="book-title">${safeTitle}</h3>
          ${safeDesc}
        </div>
      </a>
      <div class="book-actions">
        <a class="book-cta" href="${openHref}">เปิดอ่าน →</a>
        <button type="button" class="book-share-btn" data-share-id="${escapeHtml(doc.library_id)}" data-share-href="${openHref}" aria-label="คัดลอกลิงก์ ${safeTitle}">
          คัดลอกลิงก์
        </button>
      </div>
    </article>`;
}

function renderList() {
  headingEl.textContent =
    activeCategory === 'all' ? 'คู่มือแนะนำ' : CATEGORY_LABELS[activeCategory] || activeCategory;

  if (items.length === 0) {
    resultMetaEl.textContent = '';
    const msg = searchTerm.trim()
      ? 'ยังไม่มีรายการที่ตรงกับการค้นหา'
      : 'ยังไม่มีรายการ';
    resultsEl.innerHTML = `<div class="empty-state">${msg}</div>`;
    loadMoreWrap.hidden = true;
    return;
  }

  resultMetaEl.textContent = `แสดง ${formatCount(items.length)} จาก ${formatCount(totalCount)} รายการ`;
  resultsEl.innerHTML = items.map(renderCard).join('');
  loadMoreWrap.hidden = items.length >= totalCount;
}

async function loadPage(page, append = false) {
  if (!append) {
    resultsEl.innerHTML = '<div class="empty-state">กำลังโหลดรายการเอกสาร…</div>';
    loadMoreWrap.hidden = true;
  } else {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'กำลังโหลด…';
  }

  try {
    const res = await fetchPublicDocuments({
      category: activeCategory,
      search: searchTerm,
      page,
    });
    currentPage = page;
    totalCount = res.total;
    items = append ? [...items, ...res.items] : res.items;
    renderList();
  } catch (err) {
    if (!append) {
      resultsEl.innerHTML = `<div class="empty-state">ไม่สามารถเชื่อมต่อคลังเอกสารได้ (${escapeHtml(err.message)})</div>`;
    } else {
      showToast('โหลดเอกสารเพิ่มเติมไม่สำเร็จ กรุณาลองใหม่');
    }
  } finally {
    loadMoreBtn.disabled = false;
    loadMoreBtn.textContent = 'โหลดเอกสารเพิ่มเติม';
  }
}

queryInput.addEventListener('input', (e) => {
  searchTerm = e.target.value;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => loadPage(0, false), 260);
});

categoriesEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-category]');
  if (!btn) return;
  activeCategory = btn.dataset.category;
  categoriesEl.querySelectorAll('button[data-category]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b === btn));
  });
  loadPage(0, false);
});

tilesBtn.addEventListener('click', () => {
  resultsEl.classList.remove('list-view');
  tilesBtn.setAttribute('aria-pressed', 'true');
  rowsBtn.setAttribute('aria-pressed', 'false');
});

rowsBtn.addEventListener('click', () => {
  resultsEl.classList.add('list-view');
  rowsBtn.setAttribute('aria-pressed', 'true');
  tilesBtn.setAttribute('aria-pressed', 'false');
});

loadMoreBtn.addEventListener('click', () => {
  loadPage(currentPage + 1, true);
});

resultsEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-share-href]');
  if (!btn) return;
  const href = btn.dataset.shareHref;
  const fullUrl = new URL(href, window.location.href).href;
  try {
    await navigator.clipboard.writeText(fullUrl);
    showToast('คัดลอกลิงก์เอกสารเรียบร้อยแล้ว');
  } catch {
    showToast('ไม่สามารถคัดลอกลิงก์อัตโนมัติได้');
  }
});

function showSsoErrorBanner(message) {
  let el = document.getElementById('sso-error-banner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sso-error-banner';
    el.className = 'sso-error-banner';
    el.setAttribute('role', 'alert');
    document.querySelector('header')?.after(el);
  }
  el.innerHTML = `<div class="wrap sso-error-inner"><span>เชื่อมต่อสิทธิ์เจ้าหน้าที่ไม่สำเร็จ: ${escapeHtml(message)}</span><button type="button" class="btn-secondary btn-compact" id="close-sso-err">ปิด</button></div>`;
  document.getElementById('close-sso-err')?.addEventListener('click', () => el.remove());
}

initSilentStaffHeaderBar({
  container: staffHeaderActions,
  pillEl: staffHeaderPill,
  logoutBtn: homeLogoutBtn,
  onLogout: () => showToast('ออกจากโหมดเจ้าหน้าที่เรียบร้อยแล้ว'),
  onError: showSsoErrorBanner,
});
loadPage(0, false);
