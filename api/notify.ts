import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';

interface NotifyBody {
  performerName?: string;
  nextMemberId?: string;
  nextMemberName?: string;
}

interface PushSubRow {
  endpoint: string;
  member_id: string | null;
  p256dh: string;
  auth: string;
}

function normalizeUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = normalizeUrl(
    process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
  );
  const supabaseKey = (
    process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  )?.trim();
  const vapidPublicKey = (
    process.env.VAPID_PUBLIC_KEY ?? process.env.VITE_VAPID_PUBLIC_KEY
  )?.trim();
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim();

  if (!supabaseUrl || !supabaseKey || !vapidPublicKey || !vapidPrivateKey) {
    return res.status(200).json({
      skipped: true,
      reason: 'Push notification environment variables are not configured.',
    });
  }

  const body = (req.body ?? {}) as NotifyBody;
  const performerName = body.performerName?.trim();
  const nextMemberId = body.nextMemberId?.trim() ?? '';
  const nextMemberName = body.nextMemberName?.trim();

  if (!performerName) {
    return res.status(400).json({ error: 'performerName is required' });
  }

  webpush.setVapidDetails(
    'mailto:piket-sampah@example.com',
    vapidPublicKey,
    vapidPrivateKey,
  );

  const supabase = createClient(supabaseUrl, supabaseKey);
  const { data: subs, error } = await supabase
    .from('push_subscriptions')
    .select('endpoint, member_id, p256dh, auth');

  if (error) {
    return res.status(500).json({ error: 'Failed to load subscriptions' });
  }

  const rows = (subs ?? []) as PushSubRow[];
  if (rows.length === 0) {
    return res.status(200).json({ sent: 0 });
  }

  const staleEndpoints: string[] = [];
  let sent = 0;

  await Promise.allSettled(
    rows.map(async (sub) => {
      const isNextTurn = Boolean(nextMemberId && sub.member_id === nextMemberId);
      const messageBody = isNextTurn
        ? `Giliran kamu sekarang · ${performerName} baru saja buang sampah.`
        : nextMemberName
          ? `${performerName} sudah buang sampah · Giliran ${nextMemberName}.`
          : `${performerName} sudah buang sampah.`;

      const payload = JSON.stringify({
        title: 'Piket Sampah',
        body: messageBody,
        url: '/',
      });

      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          staleEndpoints.push(sub.endpoint);
        }
      }
    }),
  );

  if (staleEndpoints.length > 0) {
    await supabase
      .from('push_subscriptions')
      .delete()
      .in('endpoint', staleEndpoints);
  }

  return res.status(200).json({ sent, cleaned: staleEndpoints.length });
}
