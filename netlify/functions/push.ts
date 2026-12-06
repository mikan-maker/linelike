import * as webpush from 'web-push';
import {
  executePushSend,
  executePushTest,
  resolveCorsOriginHeader,
  resolvePushRouteAction,
} from '../../shared/pushServer';

export interface NetlifyEvent {
  httpMethod: string;
  path: string;
  rawUrl?: string;
  body: string | null;
  isBase64Encoded?: boolean;
  headers?: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
}

export interface NetlifyResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const MAX_BODY_BYTES = 64 * 1024;

function buildHeaders(
  requestOrigin: string | undefined,
  extra: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extra,
  };
  const allowedOrigin = resolveCorsOriginHeader(
    requestOrigin,
    process.env.CORS_ALLOWED_ORIGINS
  );
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function parseJsonBody(event: NetlifyEvent): { ok: true; data: unknown } | { ok: false; statusCode: number; error: string } {
  if (!event.body) {
    return { ok: true, data: {} };
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return { ok: false, statusCode: 413, error: 'Payload too large' };
  }
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, statusCode: 400, error: 'Invalid JSON body' };
  }
}

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  const method = (event.httpMethod || 'GET').toUpperCase();
  const originHeader =
    event.headers?.origin || event.headers?.Origin || undefined;
  const headers = buildHeaders(originHeader);

  if (method === 'OPTIONS') {
    return {
      statusCode: 204,
      headers,
      body: '',
    };
  }

  let pathname = event.path || '';
  if (!pathname && event.rawUrl) {
    try {
      pathname = new URL(event.rawUrl).pathname;
    } catch {
      pathname = '';
    }
  }
  const action = resolvePushRouteAction(
    pathname,
    event.queryStringParameters?.action
  );

  if (action === 'health') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        runtime: 'netlify-functions',
        vapidConfigured: Boolean(
          process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim()
        ),
      }),
    };
  }

  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@talkroom.app';

  if (!publicKey || !privateKey) {
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({
        ok: false,
        code: 'VAPID_NOT_CONFIGURED',
        error:
          'Netlify環境変数 VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY が未設定のためWeb Pushを開始できません',
      }),
    };
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  if (action === 'vapid-public-key' && method === 'GET') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ publicKey }),
    };
  }

  if (action === 'send' && method === 'POST') {
    const parsed = parseJsonBody(event);
    if (!parsed.ok) {
      return {
        statusCode: parsed.statusCode,
        headers,
        body: JSON.stringify({ ok: false, error: parsed.error }),
      };
    }
    const result = await executePushSend(webpush, parsed.data);
    return {
      statusCode: result.statusCode,
      headers,
      body: JSON.stringify(result.payload),
    };
  }

  if (action === 'test' && method === 'POST') {
    const parsed = parseJsonBody(event);
    if (!parsed.ok) {
      return {
        statusCode: parsed.statusCode,
        headers,
        body: JSON.stringify({ ok: false, error: parsed.error }),
      };
    }
    const result = await executePushTest(webpush, parsed.data);
    return {
      statusCode: result.statusCode,
      headers,
      body: JSON.stringify(result.payload),
    };
  }

  return {
    statusCode: 404,
    headers,
    body: JSON.stringify({ ok: false, error: 'Unknown push endpoint' }),
  };
}
