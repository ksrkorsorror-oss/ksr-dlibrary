import { ADMIN_DOC_COLUMNS, FILE_LIMITS, PUBLIC_DOC_COLUMNS, STORAGE_BUCKETS } from './config.js';
import { supabase } from './supabase-client.js';
import { removeStorageObject } from './storage-service.js';

const publicCache = new Map();

export function invalidateDocumentCache() {
  publicCache.clear();
}

export async function fetchPublicDocuments({ category = 'all', search = '', page = 0 } = {}) {
  const from = page * FILE_LIMITS.PAGE_SIZE;
  const to = from + FILE_LIMITS.PAGE_SIZE - 1;
  const cacheKey = `${category}|${search.trim().toLowerCase()}|${page}`;
  const cached = publicCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 30000) return cached.value;

  let query = supabase
    .from('library_documents')
    .select(PUBLIC_DOC_COLUMNS, { count: 'exact' })
    .eq('library_is_published', true)
    .is('library_deleted_at', null);

  if (category && category !== 'all') {
    query = query.eq('library_category', category);
  }

  const term = search.trim().replace(/[,%()]/g, ' ');
  if (term) {
    query = query.or(
      `library_title.ilike.%${term}%,library_code.ilike.%${term}%,library_keywords.ilike.%${term}%,library_description.ilike.%${term}%`
    );
  }

  const { data, count, error } = await query
    .order('library_sort_order', { ascending: true })
    .order('library_created_at', { ascending: false })
    .range(from, to);

  if (error) throw new Error(error.message);

  const value = { items: data || [], total: count || 0 };
  publicCache.set(cacheKey, { ts: Date.now(), value });
  return value;
}

export async function fetchPublicDocumentById(id) {
  const { data, error } = await supabase
    .from('library_documents')
    .select(PUBLIC_DOC_COLUMNS)
    .eq('library_id', id)
    .eq('library_is_published', true)
    .is('library_deleted_at', null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchAdminDocuments({ status = 'all', category = 'all', includeTrash = false } = {}) {
  let query = supabase.from('library_documents').select(ADMIN_DOC_COLUMNS);

  if (includeTrash) {
    query = query.not('library_deleted_at', 'is', null);
  } else {
    query = query.is('library_deleted_at', null);
    if (status && status !== 'all') query = query.eq('library_status', status);
  }

  if (category && category !== 'all') {
    query = query.eq('library_category', category);
  }

  const { data, error } = await query
    .order('library_sort_order', { ascending: true })
    .order('library_created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

export async function createDocumentRecord(payload) {
  const { data, error } = await supabase
    .from('library_documents')
    .insert([payload])
    .select(ADMIN_DOC_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  invalidateDocumentCache();
  return data;
}

export async function updateDocumentRecord(id, payload) {
  const { data, error } = await supabase
    .from('library_documents')
    .update(payload)
    .eq('library_id', id)
    .select(ADMIN_DOC_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  invalidateDocumentCache();
  return data;
}

export async function softDeleteDocument(id) {
  return updateDocumentRecord(id, {
    library_deleted_at: new Date().toISOString(),
    library_status: 'archived',
  });
}

export async function restoreDocument(id) {
  return updateDocumentRecord(id, {
    library_deleted_at: null,
    library_status: 'draft',
  });
}

export async function hardDeleteDocument(doc) {
  const { error } = await supabase
    .from('library_documents')
    .delete()
    .eq('library_id', doc.library_id);

  if (error) throw new Error(error.message);

  if (doc.library_storage_path) {
    await removeStorageObject(STORAGE_BUCKETS.FILES, doc.library_storage_path);
  }
  if (doc.library_cover_storage_path) {
    await removeStorageObject(STORAGE_BUCKETS.COVERS, doc.library_cover_storage_path);
  }
  invalidateDocumentCache();
}

export async function updateDocumentSortOrder(id, sortOrder) {
  return updateDocumentRecord(id, { library_sort_order: Number(sortOrder) || 0 });
}

export async function fetchStaffUsers() {
  const { data, error } = await supabase
    .from('app_library_users')
    .select('app_user_id,app_email,app_full_name,app_department,app_role,app_can_publish,app_is_active,app_updated_at')
    .order('app_role', { ascending: true })
    .order('app_full_name', { ascending: true });

  if (error) throw new Error(error.message);
  return data || [];
}

export async function updateStaffPermissions(userId, updates) {
  const { data, error } = await supabase
    .from('app_library_users')
    .update({ ...updates, app_updated_at: new Date().toISOString() })
    .eq('app_user_id', userId)
    .select('app_user_id,app_email,app_full_name,app_department,app_role,app_can_publish,app_is_active,app_updated_at')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchAuditLogs(limit = 60) {
  const { data, error } = await supabase
    .from('app_library_audit_logs')
    .select('app_log_id,app_actor_name,app_action,app_target_table,app_target_id,app_detail,app_created_at')
    .order('app_created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data || [];
}
