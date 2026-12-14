import {
  executeKukuResolve,
  executeKukuTicket,
  resolveKukuRouteAction,
} from '../../shared/kukuMediaServer';
import { resolveCorsOriginHeader } from '../../shared/pushServer';
import type { NetlifyEvent, NetlifyResponse } from './push';

const MAX_BODY_BYTES = 32 * 1024;

function buildHeaders(requestOrigin: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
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

function parseBodyOrQuery(
  event: NetlifyEvent
): { ok: true; data: unknown } | { ok: false; statusCode: number; error: string } {
  if ((event.httpMethod || 'GET').toUpperCase() === 'GET') {
    return { ok: true, data: event.queryStringParameters ?? {} };
  }
  if (!event.body) {
    return { ok: true, data: event.queryStringParameters ?? {} };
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
  const originHeader = event.headers?.origin || event.headers?.Origin || undefined;
  const headers = buildHeaders(originHeader);

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  let pathname = event.path || '';
  if (!pathname && event.rawUrl) {
    try {
      pathname = new URL(event.rawUrl).pathname;
    } catch {
      pathname = '';
    }
  }

  const action = resolveKukuRouteAction(pathname, event.queryStringParameters?.action);

  if (action === 'health') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        runtime: 'netlify-functions',
        provider: 'd.kuku.lu',
      }),
    };
  }

  const parsed = parseBodyOrQuery(event);
  if (!parsed.ok) {
    return {
      statusCode: parsed.statusCode,
      headers,
      body: JSON.stringify({ ok: false, error: parsed.error }),
    };
  }

  if (action === 'ticket' && (method === 'POST' || method === 'GET')) {
    const res = await executeKukuTicket(parsed.data);
    return {
      statusCode: res.statusCode,
      headers,
      body: JSON.stringify(res.payload),
    };
  }

  if (action === 'resolve' && (method === 'POST' || method === 'GET')) {
    const res = await executeKukuResolve(parsed.data);
    return {
      statusCode: res.statusCode,
      headers,
      body: JSON.stringify(res.payload),
    };
  }

  return {
    statusCode: 404,
    headers,
    body: JSON.stringify({ ok: false, error: 'Unknown media endpoint' }),
  };
}
