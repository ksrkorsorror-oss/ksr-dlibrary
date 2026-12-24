import { CATEGORY_LABELS } from './config.js';
import { escapeHtml } from './sanitize.js';

const CATEGORY_ICONS = {
  manual: '<rect x="50" y="56" width="50" height="44" rx="4" fill="none" stroke="#29303D" stroke-width="4"/><path d="M62 68 H88 M62 78 H88 M62 88 H78" stroke="#A68A55" stroke-width="4" stroke-linecap="round"/>',
  form: '<rect x="52" y="54" width="46" height="48" rx="4" fill="none" stroke="#29303D" stroke-width="4"/><path d="M62 68 H86 M62 79 H86 M62 90 H76" stroke="#A68A55" stroke-width="4" stroke-linecap="round"/>',
  law: '<path d="M75 54 V98 M54 64 H96 M58 98 H92" stroke="#29303D" stroke-width="4" stroke-linecap="round"/><path d="M54 64 L46 82 H62 Z M96 64 L88 82 H104 Z" fill="#E8CA65" stroke="#A68A55" stroke-width="2.5"/>',
  document: '<path d="M54 54 H82 L96 68 V100 H54 Z" fill="none" stroke="#29303D" stroke-width="4" stroke-linejoin="round"/><path d="M64 78 H86 M64 88 H80" stroke="#A68A55" stroke-width="4" stroke-linecap="round"/>',
};

function wrapThaiTitle(title, maxChars = 16, maxLines = 3) {
  const clean = String(title || 'เอกสาร กสร.').trim().replace(/\s+/g, ' ');
  const lines = [];
  let remaining = clean;

  while (remaining.length > 0 && lines.length < maxLines) {
    if (remaining.length <= maxChars) {
      lines.push(remaining);
      remaining = '';
      break;
    }
    let splitAt = remaining.lastIndexOf(' ', maxChars);
    if (splitAt < Math.floor(maxChars * 0.5)) splitAt = maxChars;
    lines.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining.length > 0 && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.slice(0, Math.max(1, maxChars - 1))}…`;
  }

  return lines;
}

export function buildAutoCoverSvg({ code, title, category }) {
  const headerText = escapeHtml(code?.trim() || 'KSR-DLibrary');
  const badgeText = escapeHtml(CATEGORY_LABELS[category] || 'เอกสาร');
  const iconMarkup = CATEGORY_ICONS[category] || CATEGORY_ICONS.document;
  const lines = wrapThaiTitle(title, 15, 3);

  const titleMarkup = lines
    .map((line, i) => {
      const y = 128 + i * 16;
      return `<text x="20" y="${y}" font-size="11.5" font-weight="bold" font-family="system-ui,sans-serif" fill="#29303D">${escapeHtml(line)}</text>`;
    })
    .join('');

  return [
    '<svg viewBox="0 0 150 200" width="150" height="200" xmlns="http://www.w3.org/2000/svg">',
    '<rect x="8" y="3" width="138" height="194" rx="3" fill="#d9d4c9"/>',
    '<rect x="2" y="0" width="138" height="194" rx="3" fill="#ffffff"/>',
    '<rect x="2" y="0" width="8" height="194" fill="#C9AE73"/>',
    '<rect x="10" y="0" width="130" height="32" fill="#F4E8B8"/>',
    `<text x="20" y="20" font-size="8" font-family="system-ui,sans-serif" fill="#80662F">${headerText}</text>`,
    iconMarkup,
    titleMarkup,
    `<text x="20" y="182" font-size="8.5" font-family="system-ui,sans-serif" fill="#80662F">${badgeText} • กสร.</text>`,
    '</svg>',
  ].join('');
}

export function createAutoCoverFile(options) {
  const svg = buildAutoCoverSvg(options);
  return new File([svg], 'auto-cover.svg', { type: 'image/svg+xml' });
}

export function createAutoCoverDataUrl(options) {
  const svg = buildAutoCoverSvg(options);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
