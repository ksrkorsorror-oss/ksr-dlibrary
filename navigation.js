const SUPABASE_URL = 'https://vfqlwrkmbuosfrjwtnvg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmcWx3cmttYnVvc2Zyand0bnZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NTQ5NjIsImV4cCI6MjExMjAzMDk2Mn0.3_ARI5-064OJ8OBaLpd5UwlCC7gZvU5V8kK2g-OrsZE';

const CATEGORY_LABELS = {
  manual: 'คู่มือ',
  form: 'แบบฟอร์ม',
  law: 'กฎหมาย',
  document: 'เอกสาร'
};

const queryInput = document.getElementById('query');
const categoriesEl = document.getElementById('categories');
const resultsEl = document.getElementById('results');
const headingEl = document.getElementById('heading');
const tilesBtn = document.getElementById('tiles');
const rowsBtn = document.getElementById('rows');

let documents = [];
let activeCategory = 'all';
let searchTerm = '';

async function loadDocuments() {
  resultsEl.innerHTML = '<div class="empty-state">กำลังโหลดรายการเอกสาร…</div>';
  try {
    const url = `${SUPABASE_URL}/rest/v1/library_documents?select=library_id,library_title,library_category,library_file_path,library_cover_path,library_sort_order&library_is_published=eq.true&order=library_sort_order.asc,library_created_at.desc`;
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    documents = rows.map((row) => ({
      id: row.library_id,
      title: row.library_title,
      category: CATEGORY_LABELS[row.library_category] || row.library_category,
      cover: row.library_cover_path || 'covers/gmail.svg',
      href: row.library_file_path
    }));
    renderDocuments();
  } catch (err) {
    resultsEl.innerHTML = '<div class="empty-state">ไม่สามารถเชื่อมต่อคลังเอกสารได้ กรุณาตรวจสอบตารางใน Supabase</div>';
  }
}

function renderDocuments() {
  const term = searchTerm.trim().toLowerCase();
  const filtered = documents.filter((doc) => {
    const matchCategory = activeCategory === 'all' || doc.category === activeCategory;
    const matchText =
      !term ||
      doc.title.toLowerCase().includes(term) ||
      doc.category.toLowerCase().includes(term);
    return matchCategory && matchText;
  });

  headingEl.textContent = activeCategory === 'all' ? 'คู่มือแนะนำ' : activeCategory;

  if (filtered.length === 0) {
    const msg = documents.length === 0 ? 'ยังไม่มีรายการ' : 'ยังไม่มีรายการที่ตรงกับการค้นหา';
    resultsEl.innerHTML = `<div class="empty-state">${msg}</div>`;
    return;
  }

  resultsEl.innerHTML = filtered
    .map(
      (doc) => `
      <a class="book-card" href="${doc.href}">
        <div class="book-cover">
          <img src="${doc.cover}" alt="ปก ${doc.title}" loading="lazy">
        </div>
        <div class="book-body">
          <span class="book-badge">${doc.category}</span>
          <h3 class="book-title">${doc.title}</h3>
          <span class="book-cta">เปิดอ่านคู่มือ →</span>
        </div>
      </a>`
    )
    .join('');
}

queryInput.addEventListener('input', (e) => {
  searchTerm = e.target.value;
  renderDocuments();
});

categoriesEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-category]');
  if (!btn) return;
  activeCategory = btn.dataset.category;
  categoriesEl.querySelectorAll('button[data-category]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b === btn));
  });
  renderDocuments();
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

loadDocuments();
