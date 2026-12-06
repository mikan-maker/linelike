import {
  areApplicationServerKeysEqual,
  classifyVapidResponse,
  resolvePushApiUrl,
  type SwBadgeMode,
  urlBase64ToUint8Array,
  type VapidBackendStatus,
} from './pushHelpers';

export type BrowserNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export interface ChatOsNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  roomId?: string;
  roomName?: string;
  roomType?: 'passphrase' | 'dm' | 'group';
}

export interface NotificationDispatchResult {
  ok: boolean;
  method: 'sw' | 'window' | 'none';
  reason?: string;
}

export interface BadgeUpdateResult {
  badgeApiSupported: boolean;
  clientUpdated: boolean;
  swPosted: boolean;
}

export interface StoredPushSubscriptionPayload {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface NotificationDiagnostics {
  isIOS: boolean;
  isStandalone: boolean;
  isInIframe: boolean;
  origin: string;
  notificationSupported: boolean;
  permission: BrowserNotificationPermission;
  serviceWorkerSupported: boolean;
  serviceWorkerReady: boolean;
  pushManagerSupported: boolean;
  pushSubscribed: boolean;
  vapidAvailable: boolean;
  vapidStatus: VapidBackendStatus;
  vapidKeyMatches: boolean;
  badgeApiSupported: boolean;
}

export function detectIsIOSOrIPadOS(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  // Modern iPadOS Safari reports Macintosh UA with touch points > 1
  const isIPadOSDesktopUA =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isClassicIOS || isIPadOSDesktopUA;
}

export function detectIsStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return displayModeStandalone || navigatorStandalone;
}

export function detectIsInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isNotificationApiSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermissionState(): BrowserNotificationPermission {
  if (!isNotificationApiSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (!isNotificationApiSupported()) return 'unsupported';
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return getNotificationPermissionState();
  }
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) {
      if (existing.active && navigator.serviceWorker.controller === null) {
        try {
          existing.active.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // Ignore skipWaiting failure
        }
      }
      if (existing.active) return existing;
    }
    const ready = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
    ]);
    return ready ?? existing ?? null;
  } catch {
    return null;
  }
}

export async function showChatOsNotification(
  payload: ChatOsNotificationPayload
): Promise<NotificationDispatchResult> {
  const permission = getNotificationPermissionState();
  if (permission !== 'granted') {
    return { ok: false, method: 'none', reason: `permission:${permission}` };
  }

  const targetUrl =
    payload.roomType === 'passphrase' && payload.roomName
      ? `/?room=${encodeURIComponent(payload.roomName)}`
      : '/';

  const baseTag = payload.tag || (payload.roomId ? `room_${payload.roomId}` : 'chat-message');
  const options: NotificationOptions & { renotify?: boolean } = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `${baseTag}_${Date.now()}`,
    renotify: true,
    data: {
      roomId: payload.roomId || '',
      roomName: payload.roomName || '',
      roomType: payload.roomType || 'dm',
      url: targetUrl,
    },
  };

  // Service Worker showNotification is mandatory on iOS/iPadOS 16.4+ Home Screen PWAs
  const reg = await getActiveServiceWorkerRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(payload.title, options);
      return { ok: true, method: 'sw' };
    } catch {
      // Fall through to Notification constructor
    }
  }

  try {
    const notif = new window.Notification(payload.title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return { ok: true, method: 'window' };
  } catch (err) {
    return {
      ok: false,
      method: 'none',
      reason: err instanceof Error ? err.message : 'notification_failed',
    };
  }
}

const BASE_DOC_TITLE = 'トークルーム - LINE風Webチャット';

export async function updateAppBadge(unreadCount: number): Promise<BadgeUpdateResult> {
  const safeCount = Math.max(0, Math.floor(unreadCount || 0));
  if (typeof document !== 'undefined') {
    document.title = safeCount > 0 ? `(${safeCount}) ${BASE_DOC_TITLE}` : BASE_DOC_TITLE;
  }
  if (typeof navigator === 'undefined') {
    return { badgeApiSupported: false, clientUpdated: false, swPosted: false };
  }
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
    webdriver?: boolean;
  };

  const badgeApiSupported =
    typeof nav.setAppBadge === 'function' || typeof nav.clearAppBadge === 'function';
  const isStandalone = detectIsStandalonePWA();
  const isInIframe = detectIsInIframe();
  const isAutomatedHeadless = Boolean(nav.webdriver);
  const allowNativeBadgeCall = isStandalone && !isInIframe && !isAutomatedHeadless;

  let clientUpdated = false;
  if (allowNativeBadgeCall) {
    try {
      if (safeCount > 0 && typeof nav.setAppBadge === 'function') {
        await nav.setAppBadge(safeCount);
        clientUpdated = true;
      } else if (safeCount <= 0 && typeof nav.clearAppBadge === 'function') {
        await nav.clearAppBadge();
        clientUpdated = true;
      }
    } catch {
      // Ignore unsupported badge environments
    }
  }

  let swPosted = false;
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const target = navigator.serviceWorker.controller || reg?.active || null;
      if (target) {
        // Keep SW badge cache aligned with true unread count even outside standalone mode,
        // while guarding native setAppBadge execution strictly via allowNativeBadgeCall.
        target.postMessage({
          type: 'UPDATE_APP_BADGE',
          count: safeCount,
          applyNativeBadge: allowNativeBadgeCall,
        });
        swPosted = allowNativeBadgeCall;
      }
    } catch {
      // Ignore SW postMessage failure
    }
  }

  return { badgeApiSupported, clientUpdated, swPosted };
}

function getPushEndpointUrl(path: string): string {
  const configuredBase =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_PUSH_API_BASE as string | undefined)
      : undefined;
  return resolvePushApiUrl(path, configuredBase);
}

export async function fetchVapidStatus(): Promise<{
  publicKey: string | null;
  status: VapidBackendStatus;
  statusCode?: number;
}> {
  try {
    const res = await fetch(getPushEndpointUrl('/api/push/vapid-public-key'), {
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.toLowerCase().includes('application/json')
      ? ((await res.json().catch(() => null)) as {
          publicKey?: unknown;
          code?: unknown;
        } | null)
      : null;
    const classified = classifyVapidResponse({
      ok: res.ok,
      status: res.status,
      contentType,
      data,
    });
    return {
      ...classified,
      statusCode: res.status,
    };
  } catch {
    return { publicKey: null, status: 'error' };
  }
}

export async function fetchVapidPublicKey(): Promise<string | null> {
  const result = await fetchVapidStatus();
  return result.publicKey;
}

function serializePushSubscription(sub: PushSubscription): StoredPushSubscriptionPayload | null {
  const json = sub.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth || !endpoint.startsWith('https://')) {
    return null;
  }
  return {
    endpoint,
    expirationTime: typeof json.expirationTime === 'number' ? json.expirationTime : null,
    keys: { p256dh, auth },
  };
}

export async function getExistingWebPushSubscription(): Promise<StoredPushSubscriptionPayload | null> {
  const reg = await getActiveServiceWorkerRegistration();
  if (!reg || !('pushManager' in reg)) return null;
  try {
    const sub = await reg.pushManager.getSubscription();
    return sub ? serializePushSubscription(sub) : null;
  } catch {
    return null;
  }
}

export async function subscribeDeviceToWebPush(options?: {
  forceRefresh?: boolean;
}): Promise<StoredPushSubscriptionPayload | null> {
  if (getNotificationPermissionState() !== 'granted') return null;
  const reg = await getActiveServiceWorkerRegistration();
  if (!reg || !('pushManager' in reg)) return null;

  const publicKey = await fetchVapidPublicKey();
  const existing = await reg.pushManager.getSubscription().catch(() => null);

  if (existing) {
    const serialized = serializePushSubscription(existing);
    const keyMatches = publicKey
      ? areApplicationServerKeysEqual(existing.options?.applicationServerKey, publicKey)
      : true;

    if (!options?.forceRefresh && serialized && keyMatches) {
      return serialized;
    }

    // Remove stale subscription when VAPID key rotated or forceRefresh was requested
    if (publicKey) {
      await existing.unsubscribe().catch(() => false);
    } else if (serialized) {
      return serialized;
    }
  }

  if (!publicKey) return null;

  try {
    const applicationServerKey = urlBase64ToUint8Array(publicKey);
    const created = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
    });
    return serializePushSubscription(created);
  } catch {
    return null;
  }
}

export async function getNotificationDiagnostics(): Promise<NotificationDiagnostics> {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { setAppBadge?: unknown; clearAppBadge?: unknown })
      : undefined;
  const serviceWorkerSupported = Boolean(nav && 'serviceWorker' in nav);
  const reg = await getActiveServiceWorkerRegistration();
  const pushManagerSupported = Boolean(reg && 'pushManager' in reg);

  let rawSub: PushSubscription | null = null;
  if (reg && 'pushManager' in reg) {
    rawSub = await reg.pushManager.getSubscription().catch(() => null);
  }
  const existingSub = rawSub ? serializePushSubscription(rawSub) : null;
  const vapidResult = await fetchVapidStatus();
  const publicKey = vapidResult.publicKey;
  const vapidKeyMatches =
    existingSub && publicKey
      ? areApplicationServerKeysEqual(rawSub?.options?.applicationServerKey, publicKey)
      : Boolean(existingSub && !publicKey);

  return {
    isIOS: detectIsIOSOrIPadOS(),
    isStandalone: detectIsStandalonePWA(),
    isInIframe: detectIsInIframe(),
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    notificationSupported: isNotificationApiSupported(),
    permission: getNotificationPermissionState(),
    serviceWorkerSupported,
    serviceWorkerReady: Boolean(reg && reg.active),
    pushManagerSupported,
    pushSubscribed: Boolean(existingSub),
    vapidAvailable: Boolean(publicKey),
    vapidStatus: vapidResult.status,
    vapidKeyMatches,
    badgeApiSupported: Boolean(
      nav && (typeof nav.setAppBadge === 'function' || typeof nav.clearAppBadge === 'function')
    ),
  };
}

export async function sendPushToSubscriptions(params: {
  subscriptions: StoredPushSubscriptionPayload[];
  title: string;
  body: string;
  roomId?: string;
  roomName?: string;
  roomType?: 'passphrase' | 'dm' | 'group';
  badgeMode?: SwBadgeMode;
  badgeCount?: number;
  tag?: string;
}): Promise<{
  sent: number;
  failed: number;
  expiredEndpoints: string[];
  keyMismatchCount: number;
}> {
  if (!params.subscriptions.length) {
    return { sent: 0, failed: 0, expiredEndpoints: [], keyMismatchCount: 0 };
  }
  try {
    const res = await fetch(getPushEndpointUrl('/api/push/send'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('application/json')) {
      return {
        sent: 0,
        failed: params.subscriptions.length,
        expiredEndpoints: [],
        keyMismatchCount: 0,
      };
    }
    const data = (await res.json()) as {
      sent?: number;
      failed?: number;
      expiredEndpoints?: string[];
      keyMismatchCount?: number;
    };
    return {
      sent: typeof data.sent === 'number' ? data.sent : 0,
      failed: typeof data.failed === 'number' ? data.failed : 0,
      expiredEndpoints: Array.isArray(data.expiredEndpoints) ? data.expiredEndpoints : [],
      keyMismatchCount: typeof data.keyMismatchCount === 'number' ? data.keyMismatchCount : 0,
    };
  } catch {
    return {
      sent: 0,
      failed: params.subscriptions.length,
      expiredEndpoints: [],
      keyMismatchCount: 0,
    };
  }
}

export async function sendTestWebPush(
  subscription: StoredPushSubscriptionPayload,
  badgeCount: number = 1
): Promise<{
  ok: boolean;
  statusCode?: number;
  keyMismatch?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(getPushEndpointUrl('/api/push/test'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription,
        title: 'トークルーム（Pushテスト）',
        body: 'アプリを閉じていてもこの通知と赤いバッジが届きます！',
        badgeCount,
      }),
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || res.status === 405 || contentType.includes('text/html')) {
      return {
        ok: false,
        statusCode: res.status === 200 ? 404 : res.status,
        error:
          'ホスティング環境（Netlify静的公開等）に /api/push サーバーが存在しないため送信できません',
      };
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      statusCode?: number;
      keyMismatch?: boolean;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      statusCode: data.statusCode ?? res.status,
      keyMismatch: Boolean(data.keyMismatch || res.status === 403),
      error: data.error,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'network_error',
    };
  }
}

