import { runtimeConfig, supabase } from './supabase-client.js';

export function getAllKsrBridgeUrl() {
  return `${runtimeConfig.allKsrOrigin}/dlibrary-bridge`;
}

export function getAllKsrLoginUrl() {
  return `${runtimeConfig.allKsrOrigin}/login?next=/dlibrary-bridge`;
}

export function getAllKsrHrUrl() {
  return `${runtimeConfig.allKsrOrigin}/hr`;
}

async function exchangeWithKsrSso(ksrAccessToken) {
  const res = await fetch('/api/auth/ksr-sso', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ksrAccessToken }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.tokenHash) {
    throw new Error(json.error || 'ไม่สามารถยืนยันสิทธิ์จากระบบ All KSR ได้');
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
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash) return null;
  const params = new URLSearchParams(rawHash);
  const ksrAccessToken = params.get('access_token');
  if (!ksrAccessToken) return null;

  // ล้าง token ออกจากแถบ URL ทันทีเพื่อความปลอดภัย
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return exchangeWithKsrSso(ksrAccessToken);
}

export async function loadActiveStaffProfile() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user?.id) return null;

  const { data, error } = await supabase
    .from('app_library_users')
    .select('app_user_id,app_email,app_full_name,app_department,app_role,app_can_publish,app_is_active')
    .eq('app_user_id', session.user.id)
    .maybeSingle();

  if (error || !data || !data.app_is_active) {
    await supabase.auth.signOut({ scope: 'local' });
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
