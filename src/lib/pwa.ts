import { isSupabaseConfigured, supabase } from './supabase';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() ?? '';

export const isPushConfigured = Boolean(VAPID_PUBLIC_KEY && isSupabaseConfigured);

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' &&
      window.navigator.maxTouchPoints > 1)
  );
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) {
    await navigator.serviceWorker.ready;
    return existing;
  }
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDevicePush(
  memberId: string | null,
): Promise<{ ok: boolean; reason?: string }> {
  if (isIosDevice() && !isStandaloneMode()) {
    return {
      ok: false,
      reason: 'Di iPhone, install aplikasi ke Layar Utama dulu agar notifikasi bisa aktif.',
    };
  }

  if (!isPushSupported()) {
    return {
      ok: false,
      reason: 'Browser ini belum mendukung notifikasi push.',
    };
  }

  if (!VAPID_PUBLIC_KEY || !supabase) {
    return {
      ok: false,
      reason: 'Notifikasi belum dikonfigurasi (VAPID key belum diisi).',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'Izin notifikasi ditolak. Aktifkan lewat pengaturan browser.',
    };
  }

  const reg = await getSwRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }

  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;

  if (!sub.endpoint || !p256dh || !auth) {
    return { ok: false, reason: 'Gagal membaca kunci notifikasi perangkat.' };
  }

  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint: sub.endpoint,
    member_id: memberId,
    p256dh,
    auth,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    return { ok: false, reason: 'Gagal menyimpan langganan notifikasi.' };
  }

  return { ok: true };
}

export async function syncPushSubscriptionMember(
  memberId: string,
): Promise<void> {
  if (!supabase || !isPushSupported()) return;
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  const json = sub.toJSON();
  if (!json.keys?.p256dh || !json.keys?.auth) return;

  await supabase.from('push_subscriptions').upsert({
    endpoint: sub.endpoint,
    member_id: memberId,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    updated_at: new Date().toISOString(),
  });
}

export async function unsubscribeDevicePush(): Promise<void> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;

  const endpoint = sub.endpoint;
  await sub.unsubscribe();

  if (supabase) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  }
}

export async function triggerPushNotification(params: {
  performerName: string;
  nextMemberId: string;
  nextMemberName: string;
}): Promise<void> {
  try {
    await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    // Non-blocking: queue update already succeeded
  }
}
