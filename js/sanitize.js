const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function isSafeDocumentHref(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (/^https?:\/\//i.test(url)) return true;
  if (/^(manuals|covers)\/[a-zA-Z0-9._/-]+$/.test(url)) return true;
  return false;
}

export function isSafeImageSrc(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (/^https?:\/\//i.test(url)) return true;
  if (/^blob:/i.test(url)) return true;
  if (/^data:image\/(webp|png|jpeg|svg\+xml);/i.test(url)) return true;
  if (/^(covers|branding)\/[a-zA-Z0-9._/-]+$/.test(url)) return true;
  return false;
}

export function parseGoogleDriveFileId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?[^#]*id=([a-zA-Z0-9_-]+)/i,
    /docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i,
  ];
  for (const re of patterns) {
    const match = url.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function toGoogleDrivePreviewUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i.test(url)) {
    const [, docType, id] = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i);
    return `https://docs.google.com/${docType}/d/${id}/preview`;
  }
  const id = parseGoogleDriveFileId(url);
  if (id) return `https://drive.google.com/file/d/${id}/preview`;
  return null;
}

export function isGoogleDriveFolderUrl(rawUrl) {
  return /drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/[a-zA-Z0-9_-]+/i.test(String(rawUrl || '').trim());
}

export function normalizeUrlInput(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || /^manuals\//.test(trimmed)) return trimmed;
  return '';
}
