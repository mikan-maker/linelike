/**
 * Pure parser and structuredQuery builders for Google Cloud Firestore REST v1 payloads.
 * Used to migrate legacy Firestore data cleanly into Supabase PostgreSQL without bundling
 * the full Firestore WebSocket client SDK.
 */

export interface FirestoreRestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: string | number;
  timestampValue?: string;
  stringValue?: string;
  bytesValue?: string;
  referenceValue?: string;
  geoPointValue?: { latitude?: number; longitude?: number };
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

export interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreRunQueryItem {
  document?: FirestoreRestDocument;
  readTime?: string;
  skippedResults?: number;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export type FirestoreFieldFilterOp = 'EQUAL' | 'GREATER_THAN_OR_EQUAL';

export interface FirestoreRunQueryOptions {
  collectionId: string;
  fieldPath: string;
  op: FirestoreFieldFilterOp;
  value: string;
  limit?: number;
  orderByField?: string;
  startAfterString?: string;
}

export function buildRunQueryPayload(options: FirestoreRunQueryOptions): {
  structuredQuery: Record<string, unknown>;
} {
  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: options.collectionId }],
    where: {
      fieldFilter: {
        field: { fieldPath: options.fieldPath },
        op: options.op,
        value: { stringValue: options.value },
      },
    },
    limit: options.limit ?? 500,
  };

  if (options.orderByField) {
    structuredQuery.orderBy = [
      {
        field: { fieldPath: options.orderByField },
        direction: 'ASCENDING',
      },
    ];
  }

  if (options.startAfterString !== undefined && options.startAfterString !== '') {
    structuredQuery.startAt = {
      values: [{ stringValue: options.startAfterString }],
      before: false,
    };
  }

  return { structuredQuery };
}

export function extractDocumentsFromRunQueryResponse(
  payload: unknown
): FirestoreRestDocument[] {
  if (!Array.isArray(payload)) return [];
  const docs: FirestoreRestDocument[] = [];
  for (const item of payload) {
    if (
      item &&
      typeof item === 'object' &&
      'document' in item &&
      item.document &&
      typeof item.document === 'object'
    ) {
      docs.push(item.document as FirestoreRestDocument);
    }
  }
  return docs;
}

export function extractFirestoreDocId(docName: string | undefined): string {
  if (!docName || typeof docName !== 'string') return '';
  const idx = docName.lastIndexOf('/');
  return idx >= 0 ? docName.slice(idx + 1) : docName;
}

export function decodeFirestoreValue(val: FirestoreRestValue | undefined | null): unknown {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) {
    const n = Number(val.integerValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('doubleValue' in val) {
    const n = Number(val.doubleValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('stringValue' in val) return String(val.stringValue ?? '');
  if ('timestampValue' in val) {
    const parsed = Date.parse(String(val.timestampValue ?? ''));
    return Number.isFinite(parsed) ? parsed : String(val.timestampValue ?? '');
  }
  if ('referenceValue' in val) return String(val.referenceValue ?? '');
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map((item) => decodeFirestoreValue(item)) : [];
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields(val.mapValue?.fields);
  }
  return null;
}

export function decodeFirestoreFields(
  fields: Record<string, FirestoreRestValue> | undefined | null
): Record<string, unknown> {
  if (!fields || typeof fields !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

export function extractTimestampMs(value: unknown, fallbackIso?: string): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const asNum = Number(value);
    if (Number.isFinite(asNum) && asNum > 1_000_000_000_000) return Math.round(asNum);
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (fallbackIso) {
    const parsed = Date.parse(fallbackIso);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export function inferRoomTypeFromDocId(
  roomId: string,
  declaredType?: unknown
): 'passphrase' | 'dm' | 'group' {
  if (roomId.startsWith('grp_')) return 'group';
  if (roomId.startsWith('dm_') || roomId.startsWith('keep_')) return 'dm';
  if (declaredType === 'group' || declaredType === 'dm') return declaredType;
  return 'passphrase';
}
