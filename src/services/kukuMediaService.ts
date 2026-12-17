import { resolvePushApiUrl } from '../utils/pushHelpers';

export const MAX_KUKU_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MiB
export const MAX_KUKU_VIDEO_BYTES = 120 * 1024 * 1024; // 120 MiB
export const MAX_KUKU_STORY_VIDEO_BYTES = 35 * 1024 * 1024; // 35 MiB

export interface KukuUploadResult {
  pageUrl: string;
  directUrl: string;
  mediaKind: 'image' | 'video';
}

function getApiBase(): string {
  return (import.meta.env.VITE_PUSH_API_BASE as string | undefined) ?? '';
}

export function inferMediaKindFromFileOrUrl(
  nameOrUrl: string,
  mimeType = ''
): 'image' | 'video' | 'unknown' {
  const mimeLower = mimeType.toLowerCase();
  if (mimeLower.startsWith('video/')) return 'video';
  if (mimeLower.startsWith('image/')) return 'image';

  const clean = nameOrUrl.toLowerCase().split('?')[0] ?? '';
  if (/\.(mp4|m4v|mov|webm|ogv|3gp|mkv)$/.test(clean)) return 'video';
  if (/\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/.test(clean)) return 'image';
  return 'unknown';
}

export function isValidExternalMediaInputUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (host === 'd.kuku.lu') {
    return /^\/[A-Za-z0-9_-]{4,40}$/.test(parsed.pathname);
  }
  if (host === 'filenowsv.com' || host.endsWith('.filenowsv.com')) {
    return parsed.pathname.startsWith('/files/');
  }
  return false;
}

async function fetchJsonWithTransientRetry(
  url: string,
  init: RequestInit
): Promise<Response> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 400));
    }
    try {
      const res = await fetch(url, init);
      if (res.status >= 502 && res.status <= 504 && attempt === 0) {
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('d.kuku.lu 通信に失敗しました');
}

export async function resolveKukuSharePageUrl(
  pageUrl: string
): Promise<KukuUploadResult> {
  const trimmed = pageUrl.trim();
  if (!isValidExternalMediaInputUrl(trimmed)) {
    throw new Error('有効な d.kuku.lu / filenowsv.com のHTTPS URLを入力してください');
  }

  const parsed = new URL(trimmed);
  if (
    parsed.hostname.toLowerCase() === 'filenowsv.com' ||
    parsed.hostname.toLowerCase().endsWith('.filenowsv.com')
  ) {
    const inferred = inferMediaKindFromFileOrUrl(trimmed);
    return {
      pageUrl: trimmed,
      directUrl: trimmed,
      mediaKind: inferred === 'image' ? 'image' : 'video',
    };
  }

  const resolveEndpoint = resolvePushApiUrl('/api/media/kuku-resolve', getApiBase());
  const res = await fetchJsonWithTransientRetry(resolveEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pageUrl: trimmed }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    directUrl?: string;
    pageUrl?: string;
    mediaKind?: string;
    error?: string;
  };

  if (!res.ok || !data.ok || !data.directUrl) {
    throw new Error(
      data.error || `d.kuku.lu のURL解決に失敗しました (HTTP ${res.status})`
    );
  }

  const kind: 'image' | 'video' =
    data.mediaKind === 'image' || inferMediaKindFromFileOrUrl(data.directUrl) === 'image'
      ? 'image'
      : 'video';

  return {
    pageUrl: data.pageUrl || trimmed,
    directUrl: data.directUrl,
    mediaKind: kind,
  };
}

function postFormWithProgress(
  uploadUrl: string,
  formData: FormData,
  onProgress?: (pct: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);
    xhr.timeout = 180_000;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(90, Math.max(8, Math.round((event.loaded / event.total) * 90)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`d.kuku.lu アップロード失敗 (HTTP ${xhr.status})`));
        return;
      }
      resolve(xhr.responseText || '');
    };

    xhr.onerror = () => {
      reject(new Error('d.kuku.lu への送信中にネットワークエラーが発生しました'));
    };

    xhr.ontimeout = () => {
      reject(new Error('d.kuku.lu へのアップロードがタイムアウトしました'));
    };

    xhr.send(formData);
  });
}

export async function uploadFileToKuku(
  file: File,
  options?: {
    expectedKind?: 'image' | 'video';
    maxBytes?: number;
    onProgress?: (pct: number) => void;
  }
): Promise<KukuUploadResult> {
  const inferred = inferMediaKindFromFileOrUrl(file.name, file.type);
  const mediaKind: 'image' | 'video' =
    options?.expectedKind ?? (inferred === 'video' ? 'video' : 'image');

  const maxAllowedBytes =
    options?.maxBytes ??
    (mediaKind === 'video' ? MAX_KUKU_VIDEO_BYTES : MAX_KUKU_IMAGE_BYTES);

  if (file.size <= 0 || file.size > maxAllowedBytes) {
    const maxMb = Math.round(maxAllowedBytes / (1024 * 1024));
    throw new Error(`ファイルサイズは ${maxMb}MB 以下にしてください`);
  }

  options?.onProgress?.(3);

  const ticketEndpoint = resolvePushApiUrl('/api/media/kuku-ticket', getApiBase());
  const ticketRes = await fetchJsonWithTransientRetry(ticketEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name || (mediaKind === 'video' ? 'clip.mp4' : 'photo.jpg'),
      size: file.size,
    }),
  });

  const ticketData = (await ticketRes.json().catch(() => ({}))) as {
    ok?: boolean;
    uuid?: string;
    uploadUrl?: string;
    fileName?: string;
    error?: string;
  };

  if (!ticketRes.ok || !ticketData.ok || !ticketData.uuid || !ticketData.uploadUrl) {
    throw new Error(
      ticketData.error ||
        `d.kuku.lu アップロード準備に失敗しました (HTTP ${ticketRes.status})`
    );
  }

  options?.onProgress?.(8);

  const fallbackName = mediaKind === 'video' ? 'clip.mp4' : 'photo.jpg';
  const safeName = file.name || fallbackName;
  const formData = new FormData();
  formData.append('ajax', '1');
  formData.append('uuid', ticketData.uuid);
  formData.append('country', 'JP');
  formData.append('autolang', 'ja');
  formData.append('file_1', file, safeName);
  formData.append('file_1_name', ticketData.fileName || safeName);
  formData.append(
    'file_1_type',
    file.type || (mediaKind === 'video' ? 'video/mp4' : 'image/jpeg')
  );
  formData.append('filecnt', '1');

  const rawBody = await postFormWithProgress(
    ticketData.uploadUrl,
    formData,
    options?.onProgress
  );

  const trimmedBody = rawBody.trim();
  const okMatch = trimmedBody.match(/OK:(https:\/\/d\.kuku\.lu\/[A-Za-z0-9_-]+)/);
  if (!okMatch?.[1]) {
    throw new Error('d.kuku.lu から共有リンクを受信できませんでした');
  }

  options?.onProgress?.(94);
  const resolved = await resolveKukuSharePageUrl(okMatch[1]);
  options?.onProgress?.(100);

  return {
    pageUrl: resolved.pageUrl,
    directUrl: resolved.directUrl,
    mediaKind,
  };
}
