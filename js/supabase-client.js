import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
import {
  DEFAULT_PROD_SUPABASE_ANON_KEY,
  DEFAULT_PROD_SUPABASE_URL,
  DEFAULT_TRAIN_SUPABASE_ANON_KEY,
  DEFAULT_TRAIN_SUPABASE_URL,
} from './config.js';

async function resolveRuntimeConfig() {
  const host = window.location.hostname.toLowerCase();
  const hostIsTraining = host.includes('training');
  const isLocal = host === 'localhost' || host === '127.0.0.1';

  try {
    const res = await fetch('/api/public-config', { cache: 'no-store' });
    if (res.ok) {
      const cfg = await res.json();
      if (cfg?.supabaseUrl && cfg?.supabaseAnonKey) return cfg;
    }
  } catch {
    // Fallback เมื่อเปิดแบบไฟล์ Static ล้วน
  }

  return {
    appEnv: hostIsTraining ? 'training' : 'production',
    isTraining: hostIsTraining,
    supabaseUrl: hostIsTraining ? DEFAULT_TRAIN_SUPABASE_URL : DEFAULT_PROD_SUPABASE_URL,
    supabaseAnonKey: hostIsTraining ? DEFAULT_TRAIN_SUPABASE_ANON_KEY : DEFAULT_PROD_SUPABASE_ANON_KEY,
    allKsrOrigin: hostIsTraining
      ? 'https://all-ksr-training.vercel.app'
      : isLocal
        ? 'http://localhost:3000'
        : 'https://all-ksr.vercel.app',
  };
}

export const runtimeConfig = await resolveRuntimeConfig();

if (runtimeConfig.isTraining && document.body && !document.getElementById('training-banner')) {
  const banner = document.createElement('div');
  banner.id = 'training-banner';
  banner.className = 'training-banner';
  banner.textContent = 'โหมดฝึกอบรม (Training) — ข้อมูลและไฟล์ทั้งหมดแยกออกจากระบบใช้งานจริง';
  document.body.prepend(banner);
}

export const supabase = createClient(runtimeConfig.supabaseUrl, runtimeConfig.supabaseAnonKey, {
  auth: {
    storageKey: runtimeConfig.isTraining
      ? 'ksr-dlibrary-training-auth-token'
      : 'ksr-dlibrary-auth-token',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export function formatCount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('th-TH');
}

export function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num.toLocaleString('th-TH')} B`;
  const kb = num / 1024;
  if (kb < 1024) return `${Number.isInteger(kb) ? kb : kb.toFixed(2)} KB`;
  const mb = kb / 1024;
  return `${Number.isInteger(mb) ? mb : mb.toFixed(2)} MB`;
}

export function formatThaiDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
