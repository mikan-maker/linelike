export type KukuRouteAction = 'health' | 'ticket' | 'resolve' | 'unknown';

export interface KukuHandlerResult {
  statusCode: number;
  payload: Record<string, unknown>;
}

const MAX_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MiB
const REQUEST_TIMEOUT_MS = 12_000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function resolveKukuRouteAction(
  pathname: string,
  queryAction?: string
): KukuRouteAction {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  const actionParam = (queryAction || '').trim().toLowerCase();
  if (normalized.endsWith('/health') || actionParam === 'health') {
    return 'health';
  }
  if (
    normalized.endsWith('/kuku-ticket') ||
    normalized.endsWith('/ticket') ||
    actionParam === 'kuku-ticket' ||
    actionParam === 'ticket'
  ) {
    return 'ticket';
  }
  if (
    normalized.endsWith('/kuku-resolve') ||
    normalized.endsWith('/resolve') ||
    actionParam === 'kuku-resolve' ||
    actionParam === 'resolve'
  ) {
    return 'resolve';
  }
  return 'unknown';
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === 'ip6-localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  if (/^(fe80|fc00|fd[0-9a-f]{2}|::ffff:)/i.test(lower)) {
    return true;
  }
  return false;
}

export function isAllowedKukuPageUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 160) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    return false;
  }
  if (parsed.hostname.toLowerCase() !== 'd.kuku.lu') {
    return false;
  }
  return /^\/[A-Za-z0-9_-]{4,40}$/.test(parsed.pathname);
}

export function isAllowedKukuUploadServerUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(host)) return false;
  return (
    host === 'd.kuku.lu' ||
    host.endsWith('.d.kuku.lu') ||
    host === 'filenowsv.com' ||
    host.endsWith('.filenowsv.com')
  );
}

export function isAllowedFilenowDirectUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(host)) return false;
  if (host !== 'filenowsv.com' && !host.endsWith('.filenowsv.com')) {
    return false;
  }
  return parsed.pathname.startsWith('/files/') && !/[\s"'<>]/.test(trimmed);
}

export function parseKukuCookies(setCookieHeaders: ReadonlyArray<string>): string {
  const pairs: string[] = [];
  for (const line of setCookieHeaders) {
    const first = line.split(';')[0]?.trim();
    if (first && first.includes('=')) {
      pairs.push(first);
    }
  }
  return pairs.join('; ');
}

function readSetCookieHeaders(headers: Headers): string[] {
  const typed = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof typed.getSetCookie === 'function') {
    return typed.getSetCookie();
  }
  const combined = headers.get('set-cookie');
  if (!combined) return [];
  // Fallback split on cookie boundaries when getSetCookie is absent
  return combined.split(/,(?=\s*[A-Za-z0-9_.-]+=)/);
}

export function sanitizeUploadFilename(raw: unknown): string {
  const base = typeof raw === 'string' ? raw : 'upload.bin';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, '_')
    .trim()
    .slice(0, 140);
  return cleaned || 'upload.bin';
}

export function validateUploadSize(raw: unknown): number | null {
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim()
        ? Number(raw.trim())
        : NaN;
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0 || num > MAX_UPLOAD_BYTES) {
    return null;
  }
  return num;
}

export function extractDownloadDirectUrl(html: string): string | null {
  const cleanCandidate = (raw: string): string =>
    raw.replace(/&amp;/gi, '&').trim();

  const directMatch = html.match(/downloadDirect\s*\(\s*["']([^"']+)["']\s*\)/i);
  if (directMatch?.[1]) {
    const candidate = cleanCandidate(directMatch[1]);
    if (isAllowedFilenowDirectUrl(candidate)) {
      return candidate;
    }
  }
  const tagOrAttrMatch = html.match(
    /(?:href|src)\s*=\s*["'](https:\/\/(?:[a-z0-9-]+\.)?filenowsv\.com\/files\/[^"'\s<>]+)["']/i
  );
  if (tagOrAttrMatch?.[1]) {
    const candidate = cleanCandidate(tagOrAttrMatch[1]);
    if (isAllowedFilenowDirectUrl(candidate)) {
      return candidate;
    }
  }
  const fallbackMatch = html.match(
    /https:\/\/(?:[a-z0-9-]+\.)?filenowsv\.com\/files\/[^\s"'<>]+/i
  );
  if (fallbackMatch?.[0]) {
    const candidate = cleanCandidate(fallbackMatch[0]);
    if (isAllowedFilenowDirectUrl(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function inferMediaKindFromFilenameOrUrl(
  input: string
): 'video' | 'image' | 'unknown' {
  const lower = input.toLowerCase().split('?')[0] ?? '';
  if (/\.(mp4|m4v|mov|webm|ogv|3gp|mkv)$/.test(lower)) {
    return 'video';
  }
  if (/\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/.test(lower)) {
    return 'image';
  }
  return 'unknown';
}

export function resolveSafeKukuRedirectUrl(
  currentUrl: string,
  locationHeader: string | null
): string | null {
  if (!locationHeader) return null;
  let nextUrl: URL;
  try {
    nextUrl = new URL(locationHeader.trim(), currentUrl);
  } catch {
    return null;
  }
  if (nextUrl.protocol !== 'https:' || nextUrl.username || nextUrl.password) {
    return null;
  }
  const host = nextUrl.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(host)) return null;
  if (
    host === 'd.kuku.lu' ||
    host.endsWith('.d.kuku.lu') ||
    host === 'filenowsv.com' ||
    host.endsWith('.filenowsv.com')
  ) {
    return nextUrl.toString();
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchKukuFollowingSafeRedirects(
  startUrl: string,
  init: RequestInit,
  maxRedirects = 3
): Promise<{ res: Response; finalUrl: string }> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const res = await fetchWithTimeout(currentUrl, {
      ...init,
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const nextUrl = resolveSafeKukuRedirectUrl(currentUrl, res.headers.get('location'));
      if (!nextUrl) {
        return { res, finalUrl: currentUrl };
      }
      if (isAllowedFilenowDirectUrl(nextUrl)) {
        return { res, finalUrl: nextUrl };
      }
      currentUrl = nextUrl;
      continue;
    }
    return { res, finalUrl: currentUrl };
  }
  const lastRes = await fetchWithTimeout(currentUrl, {
    ...init,
    redirect: 'manual',
  });
  return { res: lastRes, finalUrl: currentUrl };
}

export async function executeKukuTicket(
  rawInput: unknown
): Promise<KukuHandlerResult> {
  const input =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : {};
  const fileName = sanitizeUploadFilename(input.filename ?? input.fileName);
  const size = validateUploadSize(input.size);
  if (size === null) {
    return {
      statusCode: 400,
      payload: {
        ok: false,
        error: 'ファイルサイズが不正です（1B〜150MBまで対応）',
      },
    };
  }

  let lastErrorResult: KukuHandlerResult = {
    statusCode: 502,
    payload: {
      ok: false,
      error: 'd.kuku.lu アップロード準備に失敗しました',
    },
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) {
      await sleep(300);
    }
    try {
      const { res: homeRes } = await fetchKukuFollowingSafeRedirects('https://d.kuku.lu/', {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!homeRes.ok) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error: `d.kuku.lu への初期接続に失敗しました (HTTP ${homeRes.status})`,
          },
        };
        continue;
      }

      const cookieHeader = parseKukuCookies(readSetCookieHeaders(homeRes.headers));
      const homeHtml = await homeRes.text();
      const uuidMatch =
        homeHtml.match(/uuid\s*[:=]\s*["']?([a-f0-9]{12,64})["']?/i) ||
        homeHtml.match(/filenow_upload-s3\.js\.php\?[^"']*uuid=([a-f0-9]{12,64})/i);

      const uuid = uuidMatch?.[1] ?? '';
      if (!uuid) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error: 'd.kuku.lu のアップロードセッションID取得に失敗しました',
          },
        };
        continue;
      }

      const jsRes = await fetchWithTimeout(
        `https://d.kuku.lu/filenow_upload-s3.js.php?uuid=${encodeURIComponent(uuid)}&iframe=1`,
        {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'User-Agent': USER_AGENT,
            Referer: 'https://d.kuku.lu/',
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
        }
      );
      if (!jsRes.ok) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error: `d.kuku.lu トークン取得に失敗しました (HTTP ${jsRes.status})`,
          },
        };
        continue;
      }

      const jsBody = await jsRes.text();
      const csrfMatch = jsBody.match(/csrf_token_check\s*=\s*["']?([a-f0-9]{12,64})["']?/i);
      const csrfToken = csrfMatch?.[1] ?? '';
      if (!csrfToken) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error: 'd.kuku.lu のCSRFトークン解析に失敗しました',
          },
        };
        continue;
      }

      const uploadFilesJson = JSON.stringify({
        '0': {
          filename: fileName,
          size,
        },
      });
      const formBody = `action=getUploadURL&upload_files=${encodeURIComponent(uploadFilesJson)}`;

      const ticketRes = await fetchWithTimeout(
        `https://d.kuku.lu/_server.php?csrf_token_check=${encodeURIComponent(csrfToken)}`,
        {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'User-Agent': USER_AGENT,
            Referer: 'https://d.kuku.lu/',
            Origin: 'https://d.kuku.lu',
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
          body: formBody,
        }
      );

      if (!ticketRes.ok) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error: `d.kuku.lu アップロードURL発行に失敗しました (HTTP ${ticketRes.status})`,
          },
        };
        continue;
      }

      const ticketJson = (await ticketRes.json()) as {
        result?: string;
        servers?: Array<{ url?: string }>;
        message?: string;
      };
      const rawUploadUrl = ticketJson?.servers?.[0]?.url ?? '';
      if (
        ticketJson?.result !== 'OK' ||
        !isAllowedKukuUploadServerUrl(rawUploadUrl)
      ) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error:
              ticketJson?.message ||
              'd.kuku.lu から有効なアップロード先URLを取得できませんでした',
          },
        };
        continue;
      }

      return {
        statusCode: 200,
        payload: {
          ok: true,
          uuid,
          uploadUrl: rawUploadUrl,
          fileName,
        },
      };
    } catch (err) {
      lastErrorResult = {
        statusCode: 502,
        payload: {
          ok: false,
          error:
            err instanceof Error
              ? `d.kuku.lu 通信エラー: ${err.message}`
              : 'd.kuku.lu 通信エラーが発生しました',
        },
      };
    }
  }

  return lastErrorResult;
}

export async function executeKukuResolve(
  rawInput: unknown
): Promise<KukuHandlerResult> {
  const input =
    rawInput && typeof rawInput === 'object'
      ? (rawInput as Record<string, unknown>)
      : {};
  const rawPageUrl = typeof input.pageUrl === 'string' ? input.pageUrl.trim() : '';

  if (isAllowedFilenowDirectUrl(rawPageUrl)) {
    return {
      statusCode: 200,
      payload: {
        ok: true,
        pageUrl: rawPageUrl,
        directUrl: rawPageUrl,
        mediaKind: inferMediaKindFromFilenameOrUrl(rawPageUrl),
      },
    };
  }

  if (!isAllowedKukuPageUrl(rawPageUrl)) {
    return {
      statusCode: 400,
      payload: {
        ok: false,
        error: 'd.kuku.lu の共有URL形式（https://d.kuku.lu/...）のみ解析できます',
      },
    };
  }

  let lastErrorResult: KukuHandlerResult = {
    statusCode: 502,
    payload: {
      ok: false,
      error: 'd.kuku.lu の共有ページ解析に失敗しました',
    },
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) {
      await sleep(attempt === 1 ? 350 : 700);
    }
    try {
      const { res, finalUrl } = await fetchKukuFollowingSafeRedirects(rawPageUrl, {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      if (isAllowedFilenowDirectUrl(finalUrl)) {
        return {
          statusCode: 200,
          payload: {
            ok: true,
            pageUrl: rawPageUrl,
            directUrl: finalUrl,
            mediaKind: inferMediaKindFromFilenameOrUrl(finalUrl),
            fileName: '',
          },
        };
      }

      if (!res.ok) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error: `d.kuku.lu ページの取得に失敗しました (HTTP ${res.status})`,
          },
        };
        continue;
      }

      const html = await res.text();
      const directUrl = extractDownloadDirectUrl(html);
      if (!directUrl) {
        lastErrorResult = {
          statusCode: 502,
          payload: {
            ok: false,
            error:
              'd.kuku.lu の共有ページから動画・画像の直接再生URLを検出できませんでした（削除済みまたは未対応のページです）',
          },
        };
        continue;
      }

      const titleMatch = html.match(/<title>([^<]{1,120})<\/title>/i);
      const pageTitle = titleMatch?.[1]?.trim() ?? '';

      return {
        statusCode: 200,
        payload: {
          ok: true,
          pageUrl: rawPageUrl,
          directUrl,
          mediaKind: inferMediaKindFromFilenameOrUrl(directUrl),
          fileName: pageTitle,
        },
      };
    } catch (err) {
      lastErrorResult = {
        statusCode: 502,
        payload: {
          ok: false,
          error:
            err instanceof Error
              ? `d.kuku.lu ページ解析エラー: ${err.message}`
              : 'd.kuku.lu ページ解析エラーが発生しました',
        },
      };
    }
  }

  return lastErrorResult;
}
