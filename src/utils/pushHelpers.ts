export const MAX_ROOM_MEMBER_COUNT = 30;
export const MAX_BADGE_COUNT = 999;

export type SwBadgeMode = 'increment' | 'set';

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const clean = base64String.trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  if (typeof atob === 'function') {
    const rawData = atob(base64);
    const output = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 1) {
      output[i] = rawData.charCodeAt(i);
    }
    return output;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

export function areApplicationServerKeysEqual(
  existingKey: ArrayBuffer | ArrayBufferView | null | undefined,
  expectedBase64Key: string
): boolean {
  if (!existingKey || !expectedBase64Key.trim()) return false;
  let expectedBytes: Uint8Array;
  try {
    expectedBytes = urlBase64ToUint8Array(expectedBase64Key);
  } catch {
    return false;
  }
  if (expectedBytes.length === 0) return false;

  const actualBytes =
    existingKey instanceof ArrayBuffer
      ? new Uint8Array(existingKey)
      : new Uint8Array(
          existingKey.buffer,
          existingKey.byteOffset,
          existingKey.byteLength
        );

  if (actualBytes.length !== expectedBytes.length) return false;
  for (let i = 0; i < actualBytes.length; i += 1) {
    if (actualBytes[i] !== expectedBytes[i]) return false;
  }
  return true;
}

export function mergeRoomParticipantIds(
  existingMemberIds: ReadonlyArray<string>,
  participantIdsToAdd: ReadonlyArray<string>,
  isValidIdFn: (id: string) => boolean,
  excludedIds: ReadonlyArray<string> = [],
  maxCount: number = MAX_ROOM_MEMBER_COUNT
): { nextMemberIds: string[]; changed: boolean } {
  const excluded = new Set(excludedIds);
  const base = existingMemberIds
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && isValidIdFn(id));
  const seen = new Set(base);
  const merged = [...base];
  let changed = false;

  for (const rawId of participantIdsToAdd) {
    if (merged.length >= maxCount) break;
    const id = rawId.trim();
    if (!id || excluded.has(id) || !isValidIdFn(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    merged.push(id);
    changed = true;
  }

  return {
    nextMemberIds: merged.slice(0, maxCount),
    changed,
  };
}

export function resolveNextSwBadgeCount(
  currentCount: number,
  mode: SwBadgeMode,
  explicitCount?: number
): number {
  const safeCurrent = Number.isFinite(currentCount)
    ? Math.max(0, Math.min(MAX_BADGE_COUNT, Math.floor(currentCount)))
    : 0;
  if (mode === 'increment') {
    return Math.min(MAX_BADGE_COUNT, safeCurrent + 1);
  }
  const nextExplicit =
    typeof explicitCount === 'number' && Number.isFinite(explicitCount)
      ? Math.floor(explicitCount)
      : 1;
  return Math.max(0, Math.min(MAX_BADGE_COUNT, nextExplicit));
}

export function shouldAutoResubscribePushStatus(
  statusCode: number | undefined,
  keyMismatch?: boolean
): boolean {
  return Boolean(
    keyMismatch || statusCode === 403 || statusCode === 404 || statusCode === 410
  );
}

export type VapidBackendStatus = 'ok' | 'not_configured' | 'no_backend' | 'error';

export function resolvePushApiUrl(path: string, apiBase?: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const rawBase = (apiBase || '').trim().replace(/\/+$/, '');
  if (!rawBase) return cleanPath;
  try {
    const parsed = new URL(rawBase);
    if (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    ) {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}${cleanPath}`;
    }
  } catch {
    // Ignore invalid base URL and fall back to same-origin path
  }
  return cleanPath;
}

export function classifyVapidResponse(params: {
  ok: boolean;
  status: number;
  contentType: string;
  data: { publicKey?: unknown; code?: unknown } | null;
}): { publicKey: string | null; status: VapidBackendStatus } {
  const contentType = (params.contentType || '').toLowerCase();
  if (
    params.status === 404 ||
    params.status === 405 ||
    contentType.includes('text/html')
  ) {
    return { publicKey: null, status: 'no_backend' };
  }
  if (
    params.status === 503 &&
    params.data &&
    params.data.code === 'VAPID_NOT_CONFIGURED'
  ) {
    return { publicKey: null, status: 'not_configured' };
  }
  if (
    params.ok &&
    params.data &&
    typeof params.data.publicKey === 'string' &&
    params.data.publicKey.trim().length > 20
  ) {
    return { publicKey: params.data.publicKey.trim(), status: 'ok' };
  }
  return { publicKey: null, status: 'error' };
}

