const PROD_SUPABASE_URL = 'https://vfqlwrkmbuosfrjwtnvg.supabase.co';
const PROD_SUPABASE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmcWx3cmttYnVvc2Zyand0bnZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NTQ5NjIsImV4cCI6MjExMjAzMDk2Mn0.3_ARI5-064OJ8OBaLpd5UwlCC7gZvU5V8kK2g-OrsZE';
const TRAIN_SUPABASE_URL = 'https://afjhwpukehmlcklvzkfa.supabase.co';
const TRAIN_SUPABASE_ANON = 'sb_publishable_56om9BD_dHXABuzGG2ZvFQ_SBSWFsIZ';

function detectTraining(req) {
  if (String(process.env.APP_ENV || '').trim().toLowerCase() === 'training') return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  return host.includes('training');
}

export default function handler(req, res) {
  const isTraining = detectTraining(req);
  const envUrl = String(process.env.SUPABASE_URL || '').trim();
  const envAnon = String(process.env.SUPABASE_ANON_KEY || '').trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const hostname = host.split(':')[0];
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  const isPrivateLan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname);

  // โหมดฝึกอบรมห้ามใช้ฐานข้อมูล Production (vfqlwrkmbuosfrjwtnvg) เด็ดขาด
  const supabaseUrl = isTraining
    ? envUrl && !envUrl.includes('vfqlwrkmbuosfrjwtnvg')
      ? envUrl
      : TRAIN_SUPABASE_URL
    : envUrl || PROD_SUPABASE_URL;

  const supabaseAnonKey = isTraining
    ? envAnon && envUrl && !envUrl.includes('vfqlwrkmbuosfrjwtnvg')
      ? envAnon
      : TRAIN_SUPABASE_ANON
    : envAnon || PROD_SUPABASE_ANON;

  const allKsrOrigin =
    String(process.env.ALL_KSR_URL || '').trim() ||
    (isTraining
      ? 'https://all-ksr-training.vercel.app'
      : isLocal
        ? 'http://localhost:3000'
        : isPrivateLan
          ? `http://${hostname}:3000`
          : 'https://all-ksr.vercel.app');

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      appEnv: isTraining ? 'training' : 'production',
      isTraining,
      supabaseUrl,
      supabaseAnonKey,
      allKsrOrigin,
    })
  );
}
