import { createClient } from '@supabase/supabase-js';

const KSR_PROD_URL = 'https://kqwrszghsuqgoqxjieqf.supabase.co';
const KSR_PROD_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtxd3Jzemdoc3VxZ29xeGppZXFmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5Nzk0MDMsImV4cCI6MjA5ODU1NTQwM30.cDkzwBwS_A1BSyneqg2nKlTJYlRvzmztyNU5tmGRkYQ';
const KSR_TRAIN_URL = 'https://afjhwpukehmlcklvzkfa.supabase.co';
const KSR_TRAIN_ANON = 'sb_publishable_56om9BD_dHXABuzGG2ZvFQ_SBSWFsIZ';
const DLIBRARY_PROD_URL = 'https://vfqlwrkmbuosfrjwtnvg.supabase.co';
const SUPER_ADMIN_EMAILS = new Set(['rlpd888rlpd@gmail.com', 'admin@rlpd.go.th']);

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

async function ensureAuthUserId(adminClient, email) {
  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (!createErr && created?.user?.id) return created.user.id;

  let page = 1;
  while (page <= 10) {
    const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (listErr) throw new Error(listErr.message);
    const match = listData?.users?.find((u) => u.email?.toLowerCase() === email);
    if (match) return match.id;
    if (!listData?.users?.length || listData.users.length < 200) break;
    page += 1;
  }
  throw new Error(createErr?.message || 'ไม่สามารถเชื่อมบัญชีเข้าสู่ระบบได้');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const isTraining = detectTraining(req);
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const dlibUrl = String(process.env.SUPABASE_URL || (isTraining ? KSR_TRAIN_URL : DLIBRARY_PROD_URL)).trim();

  if (!serviceRoleKey) {
    return sendJson(res, 500, {
      error: 'ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY บนเซิร์ฟเวอร์',
    });
  }

  if (isTraining && dlibUrl.includes('vfqlwrkmbuosfrjwtnvg')) {
    return sendJson(res, 500, {
      error: 'โหมดฝึกอบรมห้ามเชื่อมต่อฐานข้อมูลใช้งานจริง กรุณาตั้งค่า SUPABASE_URL เป็นโปรเจกต์ฝึกอบรม',
    });
  }

  try {
    const { ksrAccessToken } = await readJsonBody(req);
    if (!ksrAccessToken) {
      return sendJson(res, 400, {
        error: 'กรุณาเข้าสู่ระบบผ่านพอร์ทัล All KSR เพื่อยืนยันสิทธิ์เจ้าหน้าที่',
      });
    }

    const ksrUrl = process.env.KSR_SSO_SUPABASE_URL || (isTraining ? KSR_TRAIN_URL : KSR_PROD_URL);
    const ksrAnon = process.env.KSR_SSO_SUPABASE_ANON_KEY || (isTraining ? KSR_TRAIN_ANON : KSR_PROD_ANON);

    const ksrClient = createClient(ksrUrl, ksrAnon, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${ksrAccessToken}` } },
    });

    const { data: authData, error: authErr } = await ksrClient.auth.getUser(ksrAccessToken);
    if (authErr || !authData?.user?.email) {
      return sendJson(res, 401, { error: 'เซสชันจากระบบ All KSR หมดอายุ กรุณาเข้าสู่ระบบผ่าน All KSR ใหม่' });
    }

    const verifiedEmail = authData.user.email.toLowerCase();
    const verifiedMetaName = authData.user.user_metadata?.full_name || '';

    let { data: ksrRole, error: roleErr } = await ksrClient
      .from('app_user_roles')
      .select('full_name, role, department, status, can_dlibrary')
      .ilike('email', verifiedEmail)
      .maybeSingle();

    if (roleErr && /can_dlibrary/i.test(roleErr.message || '')) {
      const fallback = await ksrClient
        .from('app_user_roles')
        .select('full_name, role, department, status')
        .ilike('email', verifiedEmail)
        .maybeSingle();
      ksrRole = fallback.data;
      roleErr = fallback.error;
    }

    if (roleErr) {
      return sendJson(res, 500, {
        error: `ตรวจสอบสิทธิ์จาก All KSR ไม่สำเร็จ (${roleErr.message})`,
      });
    }

    const isSuperAdmin = ksrRole?.role === 'admin' || SUPER_ADMIN_EMAILS.has(verifiedEmail);
    const isBlockedStatus = ksrRole?.status === 'suspended' || ksrRole?.status === 'unregistered';
    const hasDlibraryAccess = !isBlockedStatus && (isSuperAdmin || Boolean(ksrRole?.can_dlibrary));

    const dlibAdmin = createClient(dlibUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (!hasDlibraryAccess) {
      await dlibAdmin
        .from('app_library_users')
        .update({ app_is_active: false, app_updated_at: new Date().toISOString() })
        .ilike('app_email', verifiedEmail);

      return sendJson(res, 403, {
        error: isBlockedStatus
          ? 'บัญชีของท่านในระบบ All KSR ยังไม่อนุมัติหรือถูกระงับการใช้งาน'
          : 'บัญชีของท่านยังไม่ได้รับสิทธิ์ห้องสมุดดิจิทัล กรุณาติดต่อผู้ดูแลระบบเพื่อติ๊กเปิดสิทธิ์ในระบบทำเนียบ All KSR',
      });
    }

    const { data: existingStaff } = await dlibAdmin
      .from('app_library_users')
      .select('app_user_id, app_can_publish')
      .ilike('app_email', verifiedEmail)
      .maybeSingle();

    const ensuredUserId = existingStaff?.app_user_id || (await ensureAuthUserId(dlibAdmin, verifiedEmail));
    const { data: magic, error: linkErr } = await dlibAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: verifiedEmail,
    });
    if (linkErr || !magic?.properties?.hashed_token) {
      throw new Error(linkErr?.message || 'สร้างเซสชันไม่สำเร็จ');
    }

    const userId = magic.user?.id || ensuredUserId;
    const displayName = (ksrRole?.full_name || verifiedMetaName || verifiedEmail.split('@')[0])
      .replace(/\[.*?\]|\{.*?\}|\(.*?\)/g, '')
      .trim();
    const role = isSuperAdmin ? 'admin' : 'subadmin';
    const canPublish = isSuperAdmin
      ? true
      : existingStaff
        ? Boolean(existingStaff.app_can_publish)
        : true;

    if (existingStaff && existingStaff.app_user_id !== userId) {
      await dlibAdmin.from('app_library_users').delete().eq('app_user_id', existingStaff.app_user_id);
    }

    const { error: upsertErr } = await dlibAdmin.from('app_library_users').upsert(
      [
        {
          app_user_id: userId,
          app_email: verifiedEmail,
          app_full_name: displayName || verifiedEmail,
          app_department: ksrRole?.department || null,
          app_role: role,
          app_can_publish: canPublish,
          app_is_active: true,
          app_updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'app_user_id' }
    );
    if (upsertErr) throw new Error(upsertErr.message);

    return sendJson(res, 200, {
      ok: true,
      tokenHash: magic.properties.hashed_token,
      profile: {
        userId,
        email: verifiedEmail,
        fullName: displayName || verifiedEmail,
        department: ksrRole?.department || null,
        role,
        canPublish,
      },
    });
  } catch (err) {
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'เชื่อมต่อสิทธิ์ไม่สำเร็จ',
    });
  }
}
