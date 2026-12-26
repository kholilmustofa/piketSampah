import type { LogAction, Member, QueueLog } from '../types';
import type { CompressedPhoto } from './image';
import { isSupabaseConfigured, supabase } from './supabase';

const LOCAL_MEMBERS_KEY = 'piket_sampah_members_v1';
const LOCAL_LOGS_KEY = 'piket_sampah_logs_v1';
const LOCAL_IDENTITY_KEY = 'piket_sampah_identity_v1';
const STORAGE_BUCKET = 'proofs';

export const DEFAULT_MEMBERS: Member[] = Array.from({ length: 10 }, (_, i) => ({
  id: `member-${i + 1}`,
  name: `Anggota ${i + 1}`,
}));

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadSavedIdentityId(): string | null {
  try {
    return localStorage.getItem(LOCAL_IDENTITY_KEY);
  } catch {
    return null;
  }
}

export function saveIdentityId(memberId: string): void {
  try {
    localStorage.setItem(LOCAL_IDENTITY_KEY, memberId);
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalMembers(): Member[] {
  try {
    const raw = localStorage.getItem(LOCAL_MEMBERS_KEY);
    if (!raw) return DEFAULT_MEMBERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to defaults if storage is corrupted
  }
  return DEFAULT_MEMBERS;
}

function writeLocalMembers(members: Member[]): void {
  localStorage.setItem(LOCAL_MEMBERS_KEY, JSON.stringify(members));
}

function readLocalLogs(): QueueLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Ignore
  }
  return [];
}

function writeLocalLogs(logs: QueueLog[]): void {
  // Keep recent entries compact in localStorage (especially with local base64 previews)
  const trimmed = logs.slice(0, 30);
  try {
    localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(trimmed));
  } catch {
    // If localStorage is full due to base64 photos, drop oldest photos gracefully
    const lighter = trimmed.map((item, idx) =>
      idx > 8 ? { ...item, photo_url: null } : item,
    );
    localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(lighter));
  }
}

export async function uploadProofPhoto(photo: CompressedPhoto): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    return photo.dataUrl;
  }

  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(fileName, photo.blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(fileName);
  return data.publicUrl;
}

export async function loadQueueData(): Promise<{
  members: Member[];
  logs: QueueLog[];
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      members: readLocalMembers(),
      logs: readLocalLogs(),
    };
  }

  const [{ data: stateRow, error: stateError }, { data: logRows, error: logError }] =
    await Promise.all([
      supabase.from('queue_state').select('members').eq('id', 1).maybeSingle(),
      supabase
        .from('queue_logs')
        .select('id, member_name, actor_name, action, photo_url, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  if (stateError) throw stateError;
  if (logError) throw logError;

  let members: Member[] = DEFAULT_MEMBERS;
  if (stateRow?.members && Array.isArray(stateRow.members) && stateRow.members.length > 0) {
    members = stateRow.members as Member[];
  } else {
    await supabase.from('queue_state').upsert({
      id: 1,
      members: DEFAULT_MEMBERS,
      updated_at: new Date().toISOString(),
    });
  }

  return {
    members,
    logs: (logRows ?? []) as QueueLog[],
  };
}

export async function saveMembers(members: Member[]): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    writeLocalMembers(members);
    return;
  }

  const { error } = await supabase.from('queue_state').upsert({
    id: 1,
    members,
    updated_at: new Date().toISOString(),
  });

  if (error) throw error;
}

export async function appendLog(params: {
  memberName: string;
  actorName: string | null;
  action: LogAction;
  photoUrl?: string | null;
}): Promise<QueueLog> {
  const entry: QueueLog = {
    id: makeId(),
    member_name: params.memberName,
    actor_name: params.actorName,
    action: params.action,
    photo_url: params.photoUrl ?? null,
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured || !supabase) {
    const existing = readLocalLogs();
    writeLocalLogs([entry, ...existing]);
    return entry;
  }

  const { data, error } = await supabase
    .from('queue_logs')
    .insert({
      member_name: params.memberName,
      actor_name: params.actorName,
      action: params.action,
      photo_url: params.photoUrl ?? null,
    })
    .select('id, member_name, actor_name, action, photo_url, created_at')
    .single();

  if (error) throw error;
  return data as QueueLog;
}

export async function deleteLog(logId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const existing = readLocalLogs().filter((item) => item.id !== logId);
    writeLocalLogs(existing);
    return;
  }

  const { error } = await supabase.from('queue_logs').delete().eq('id', logId);
  if (error) throw error;
}

export function subscribeQueueChanges(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_MEMBERS_KEY || event.key === LOCAL_LOGS_KEY) {
        onChange();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }

  const client = supabase;
  const channel = client
    .channel('piket-sampah-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'queue_state' },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'queue_logs' },
      onChange,
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
