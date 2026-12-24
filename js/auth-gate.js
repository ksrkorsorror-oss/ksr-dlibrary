import { supabase } from './supabase-client.js';

// เก็บ SSO Token จาก URL Hash ทันทีตั้งแต่เริ่มโหลดโมดูล ก่อนมีการเรียก async ใดๆ
function captureInitialSsoToken() {
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash) return null;
  const params = new URLSearchParams(rawHash);
  const token = params.get('ksr_token') || params.get('access_token');
  if (!token) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return token;
}

let pendingSsoToken = captureInitialSsoToken();

async function exchangeWithKsrSso(ksrAccessToken) {
  const res = await fetch('/api/auth/ksr-sso', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ksrAccessToken }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.tokenHash) {
    throw new Error(json.error || `ไม่สามารถยืนยันสิทธิ์จากระบบ All KSR ได้ (HTTP ${res.status})`);
  }

  const { error: otpErr } = await supabase.auth.verifyOtp({
    token_hash: json.tokenHash,
    type: 'email',
  });
  if (otpErr) {
    throw new Error(otpErr.message || 'เปิดเซสชันไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
  }
  return json.profile;
}

export async function consumeSsoHashIfPresent() {
  const token = pendingSsoToken || captureInitialSsoToken();
  pendingSsoToken = null;
  if (!token) return null;
  return exchangeWithKsrSso(token);
}

export async function loadActiveStaffProfile({ throwOnError = false } = {}) {
  const { data: { session }, error: sessErr } = await supabase.auth.getSession();
  if (sessErr) {
    if (throwOnError) throw new Error(`อ่านเซสชันไม่สำเร็จ: ${sessErr.message}`);
    return null;
  }
  if (!session?.user?.id) {
    if (throwOnError) throw new Error('เปิดเซสชันไม่สำเร็จ (ไม่พบ session หลัง verifyOtp)');
    return null;
  }

  const { data, error } = await supabase
    .from('app_library_users')
    .select('app_user_id,app_email,app_full_name,app_department,app_role,app_can_publish,app_is_active')
    .eq('app_user_id', session.user.id)
    .maybeSingle();

  if (error || !data || !data.app_is_active) {
    await supabase.auth.signOut({ scope: 'local' });
    if (throwOnError) {
      const reason = error?.message || (!data ? 'ไม่พบข้อมูลสิทธิ์ใน app_library_users' : 'บัญชีถูกปิดใช้งาน');
      throw new Error(`ตรวจสอบสิทธิ์ในห้องสมุดไม่ผ่าน: ${reason}`);
    }
    return null;
  }

  return {
    userId: data.app_user_id,
    email: data.app_email,
    fullName: data.app_full_name,
    department: data.app_department,
    role: data.app_role,
    isAdmin: data.app_role === 'admin',
    canPublish: data.app_role === 'admin' || Boolean(data.app_can_publish),
  };
}

export async function signOutStaff() {
  await supabase.auth.signOut({ scope: 'local' });
}

export async function initSilentStaffHeaderBar({ container, pillEl, logoutBtn, onLogout, onError }) {
  logoutBtn?.addEventListener('click', async () => {
    await signOutStaff();
    if (container) container.hidden = true;
    onLogout?.();
  });

  const hadSsoToken = Boolean(pendingSsoToken);
  try {
    await consumeSsoHashIfPresent();
    const staff = await loadActiveStaffProfile({ throwOnError: hadSsoToken });
    if (!staff || !container || !pillEl) return;
    pillEl.textContent = `${staff.fullName} (${staff.isAdmin ? 'Admin' : 'เจ้าหน้าที่'})`;
    container.hidden = false;
  } catch (err) {
    console.error('[KSR-DLibrary SSO]', err);
    if (hadSsoToken) {
      onError?.(err instanceof Error ? err.message : 'ยืนยันสิทธิ์ไม่สำเร็จ');
    }
  }
}
