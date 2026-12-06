import type * as WebPushNamespace from 'web-push';

export interface ValidPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushExecutionResponse<T = Record<string, unknown>> {
  statusCode: number;
  payload: T;
}

export type PushRouteAction = 'vapid-public-key' | 'send' | 'test' | 'health';

export function resolvePushRouteAction(
  pathname: string,
  queryAction?: string
): PushRouteAction | null {
  const cleanQuery = (queryAction || '').trim().toLowerCase();
  if (
    cleanQuery === 'vapid-public-key' ||
    cleanQuery === 'send' ||
    cleanQuery === 'test' ||
    cleanQuery === 'health'
  ) {
    return cleanQuery;
  }

  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  if (normalized.endsWith('/vapid-public-key')) return 'vapid-public-key';
  if (normalized.endsWith('/send')) return 'send';
  if (normalized.endsWith('/test')) return 'test';
  if (normalized.endsWith('/health')) return 'health';
  return null;
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '[::1]' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // Reject raw IPv4 literals (private/loopback/link-local/etc.)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return true;
  }
  return false;
}

export function sanitizePushSubscription(raw: unknown): ValidPushSubscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
    p256dh?: unknown;
    auth?: unknown;
  };
  if (typeof candidate.endpoint !== 'string') return null;
  const endpoint = candidate.endpoint.trim();
  if (endpoint.length < 12 || endpoint.length > 2048) return null;

  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
  } catch {
    return null;
  }

  const rawP256dh = candidate.keys?.p256dh ?? candidate.p256dh;
  const rawAuth = candidate.keys?.auth ?? candidate.auth;
  if (typeof rawP256dh !== 'string' || typeof rawAuth !== 'string') return null;

  const p256dh = rawP256dh.trim();
  const auth = rawAuth.trim();
  if (p256dh.length < 16 || p256dh.length > 512) return null;
  if (auth.length < 8 || auth.length > 256) return null;

  return {
    endpoint,
    keys: { p256dh, auth },
  };
}

export function safeClip(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export async function executePushSend(
  webpushClient: typeof WebPushNamespace,
  rawBody: unknown
): Promise<PushExecutionResponse> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    subscriptions?: unknown;
    title?: unknown;
    body?: unknown;
    roomId?: unknown;
    roomName?: unknown;
    roomType?: unknown;
    badgeCount?: unknown;
    badgeMode?: unknown;
  };

  if (!Array.isArray(body.subscriptions) || body.subscriptions.length === 0) {
    return {
      statusCode: 400,
      payload: { error: 'subscriptions must be a non-empty array' },
    };
  }

  const targets = body.subscriptions
    .slice(0, 25)
    .map(sanitizePushSubscription)
    .filter((s): s is ValidPushSubscription => s !== null);

  if (targets.length === 0) {
    return {
      statusCode: 400,
      payload: { error: 'No valid push subscriptions provided' },
    };
  }

  const title = safeClip(body.title, '新着メッセージ', 80);
  const messageBody = safeClip(body.body, '新しいメッセージが届きました', 160);
  const roomId = safeClip(body.roomId, '', 64);
  const roomName = safeClip(body.roomName, '', 80);
  const roomType =
    body.roomType === 'group' || body.roomType === 'passphrase' ? body.roomType : 'dm';
  const badgeMode: 'increment' | 'set' =
    body.badgeMode === 'set' ? 'set' : 'increment';
  const badgeCount =
    typeof body.badgeCount === 'number' && Number.isFinite(body.badgeCount)
      ? Math.max(1, Math.min(999, Math.floor(body.badgeCount)))
      : 1;

  const payloadJson = JSON.stringify({
    title,
    body: messageBody,
    tag: roomId ? `room_${roomId}` : 'chat-message',
    roomId,
    roomName,
    roomType,
    badgeMode,
    badgeCount,
    url:
      roomType === 'passphrase' && roomName
        ? `/?room=${encodeURIComponent(roomName)}`
        : '/',
  });

  const expiredEndpoints: string[] = [];
  let sent = 0;
  let failed = 0;
  let keyMismatchCount = 0;

  await Promise.allSettled(
    targets.map(async (sub) => {
      try {
        await webpushClient.sendNotification(sub, payloadJson, {
          TTL: 3600,
          urgency: 'high',
        });
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        } else if (statusCode === 403) {
          keyMismatchCount += 1;
        }
      }
    })
  );

  return {
    statusCode: 200,
    payload: { sent, failed, expiredEndpoints, keyMismatchCount },
  };
}

export async function executePushTest(
  webpushClient: typeof WebPushNamespace,
  rawBody: unknown
): Promise<PushExecutionResponse> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    subscription?: unknown;
    badgeCount?: unknown;
    title?: unknown;
    body?: unknown;
  };

  const sub = sanitizePushSubscription(body.subscription);
  if (!sub) {
    return {
      statusCode: 400,
      payload: { ok: false, error: '有効なPush購読情報がありません' },
    };
  }

  const badgeCount =
    typeof body.badgeCount === 'number' && Number.isFinite(body.badgeCount)
      ? Math.max(0, Math.min(999, Math.floor(body.badgeCount)))
      : 3;

  const payloadJson = JSON.stringify({
    title: safeClip(body.title, 'トークルーム（Push通知テスト）', 80),
    body: safeClip(
      body.body,
      `アプリを閉じていても届くWeb Push＆赤バッジ(${badgeCount})テストです`,
      160
    ),
    tag: 'test-push-notification',
    roomId: '',
    roomName: '',
    roomType: 'dm',
    badgeMode: 'set',
    badgeCount,
    url: '/',
  });

  try {
    await webpushClient.sendNotification(sub, payloadJson, {
      TTL: 300,
      urgency: 'high',
    });
    return {
      statusCode: 200,
      payload: { ok: true },
    };
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 500;
    const msg = err instanceof Error ? err.message : 'Push送信に失敗しました';
    const httpStatus =
      statusCode === 404 || statusCode === 410
        ? 410
        : statusCode === 403
          ? 403
          : 502;
    return {
      statusCode: httpStatus,
      payload: {
        ok: false,
        statusCode,
        keyMismatch: statusCode === 403,
        error: msg,
      },
    };
  }
}

export function resolveCorsOriginHeader(
  requestOrigin: string | undefined,
  allowedOriginsEnv: string | undefined
): string | null {
  if (!requestOrigin || !allowedOriginsEnv) return null;
  const allowedList = allowedOriginsEnv
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (allowedList.length === 0) return null;
  if (allowedList.includes(requestOrigin)) {
    return requestOrigin;
  }
  return null;
}
