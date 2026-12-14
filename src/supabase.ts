import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import supabaseAppletConfig from '../supabase-applet-config.json';

type EnvRecord = Record<string, string | undefined>;

function readEnv(): EnvRecord {
  try {
    return ((import.meta as unknown as { env?: EnvRecord }).env ?? {}) as EnvRecord;
  } catch {
    return {};
  }
}

const env = readEnv();
const rawUrl = (
  env.VITE_SUPABASE_URL ||
  env.NEXT_PUBLIC_SUPABASE_URL ||
  supabaseAppletConfig.supabaseUrl ||
  ''
).trim();
const rawKey = (
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  env.VITE_SUPABASE_ANON_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  supabaseAppletConfig.supabasePublishableKey ||
  ''
).trim();

export const supabaseUrl = rawUrl;
export const isSupabaseConfigured = Boolean(rawUrl && rawKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase設定が未構成です。VITE_SUPABASE_URL と VITE_SUPABASE_PUBLISHABLE_KEY を設定してください。'
    );
  }
  return supabase;
}

export function isSupabaseSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    const msg = String(error ?? '');
    return msg.includes('PGRST205') || msg.includes('42P01') || msg.includes('does not exist');
  }
  const e = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = String(e.code ?? '');
  const msg = `${String(e.message ?? '')} ${String(e.details ?? '')}`;
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  );
}

export function formatSupabaseError(error: unknown, context?: string): Error {
  if (isSupabaseSchemaMissingError(error)) {
    return new Error(
      'Supabaseのテーブルがまだ作成されていません。Supabase管理画面の「SQL Editor」で supabase/schema.sql を貼り付けて「Run」してください。'
    );
  }
  if (error instanceof Error) {
    return error;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = String((error as { message?: unknown }).message ?? '');
    if (msg) {
      return new Error(context ? `${context}: ${msg}` : msg);
    }
  }
  return new Error(context ? `${context}: ${String(error)}` : String(error));
}

export function throwSupabaseError(error: unknown, context?: string): never {
  const err = formatSupabaseError(error, context);
  console.error('Supabase Error:', context ?? '', error);
  throw err;
}
