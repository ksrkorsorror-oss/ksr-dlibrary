import { createClient } from '@supabase/supabase-js';

const DEFAULT_GDRIVE_FOLDER_ID = '1olFb9SoEkejp-NfJPw0rVEFazdB4NaJW';
const DLIBRARY_PROD_URL = 'https://vfqlwrkmbuosfrjwtnvg.supabase.co';
const DLIBRARY_TRAIN_URL = 'https://afjhwpukehmlcklvzkfa.supabase.co';
const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB (ปลอดภัยใต้เพดาน 4.5 MB ของ Vercel Function หลังแปลง Base64)

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function detectTraining(req) {
  if (String(process.env.APP_ENV || '').trim().toLowerCase() === 'training') return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  return host.includes('training');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  }

  const isTraining = detectTraining(req);
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const dlibUrl = String(process.env.SUPABASE_URL || (isTraining ? DLIBRARY_TRAIN_URL : DLIBRARY_PROD_URL)).trim();

  if (!serviceRoleKey) {
    return sendJson(res, 500, { ok: false, error: 'ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY บนเซิร์ฟเวอร์' });
  }
  if (isTraining && dlibUrl.includes('vfqlwrkmbuosfrjwtnvg')) {
    return sendJson(res, 500, { ok: false, error: 'โหมดฝึกอบรมห้ามเชื่อมต่อฐานข้อมูลใช้งานจริง' });
  }

  try {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return sendJson(res, 401, { ok: false, error: 'กรุณาเข้าสู่ระบบผ่าน All KSR ก่อนอัปโหลดไฟล์' });
    }

    const adminClient = createClient(dlibUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: authErr } = await adminClient.auth.getUser(token);
    if (authErr || !userData?.user?.id) {
      return sendJson(res, 401, { ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าห้องสมุดผ่าน All KSR ใหม่อีกครั้ง' });
    }

    const { data: staffRow } = await adminClient
      .from('app_library_users')
      .select('app_is_active')
      .eq('app_user_id', userData.user.id)
      .maybeSingle();

    if (!staffRow?.app_is_active) {
      return sendJson(res, 403, { ok: false, error: 'บัญชีของท่านไม่มีสิทธิ์อัปโหลดเอกสาร' });
    }

    const bridgeUrl = process.env.GAS_DRIVE_BRIDGE_URL?.trim();
    const bridgeSecret = process.env.GAS_DRIVE_SECRET?.trim();
    if (!bridgeUrl || !bridgeSecret) {
      return sendJson(res, 503, {
        ok: false,
        error: 'ยังไม่ได้ตั้งค่า GAS_DRIVE_BRIDGE_URL และ GAS_DRIVE_SECRET บนเซิร์ฟเวอร์ กรุณาเพิ่มค่าเดียวกับระบบ UMD หรือวางไฟล์ลงโฟลเดอร์ Google Drive แล้วแนบลิงก์แทน',
      });
    }

    const body = await readJsonBody(req);
    const fileName = String(body.fileName || '').trim();
    const mimeType = String(body.mimeType || '').trim();
    const base64 = String(body.base64 || '').trim();
    const category = String(body.category || 'general').replace(/[^a-zA-Z0-9_-]/g, '');

    if (!fileName || !base64 || mimeType !== 'application/pdf') {
      return sendJson(res, 400, { ok: false, error: 'อนุญาตเฉพาะไฟล์ PDF ที่สมบูรณ์เท่านั้น' });
    }

    const estimatedBytes = Math.floor((base64.length * 3) / 4);
    if (estimatedBytes > MAX_PDF_BYTES) {
      return sendJson(res, 413, {
        ok: false,
        error: 'ไฟล์ PDF มีขนาดเกิน 3 MB กรุณากดเปิดโฟลเดอร์กลาง Google Drive เพื่อวางไฟล์แล้วคัดลอกลิงก์มาแปะแทน',
      });
    }

    const targetFolderId = process.env.GAS_DRIVE_FOLDER_ID?.trim() || DEFAULT_GDRIVE_FOLDER_ID;
    const subFolder = isTraining ? `training-${category}` : category;

    const bridgeRes = await fetch(bridgeUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: bridgeSecret,
        folderId: targetFolderId,
        subFolder,
        fileName,
        mimeType,
        base64,
      }),
    });

    const result = await bridgeRes.json().catch(() => ({}));
    if (!bridgeRes.ok || !result?.ok || !result?.url) {
      return sendJson(res, 502, {
        ok: false,
        error: result?.error || 'ส่งไฟล์เข้า Google Drive ไม่สำเร็จ กรุณาลองใหม่หรือวางไฟล์ในโฟลเดอร์กลางโดยตรง',
      });
    }

    return sendJson(res, 200, {
      ok: true,
      url: result.url,
      provider: 'gdrive',
      folderId: targetFolderId,
    });
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งไฟล์เข้า Google Drive',
    });
  }
}
