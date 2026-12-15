import type { SupabaseClient } from '@supabase/supabase-js';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { requireSupabase } from '../supabase';
import {
  AI_FRIEND_USER_ID,
  DEFAULT_ROOM_NAME,
  deriveDmRoomId,
  deriveKeepMemoRoomId,
  deriveRoomDocId,
} from '../utils/chatLogic';
import {
  buildRunQueryPayload,
  decodeFirestoreFields,
  extractDocumentsFromRunQueryResponse,
  extractFirestoreDocId,
  extractTimestampMs,
  inferRoomTypeFromDocId,
  type FirestoreFieldFilterOp,
  type FirestoreRestDocument,
} from './firestoreRestMapper';

export interface FirebaseMigrationReport {
  ok: boolean;
  quotaExceeded: boolean;
  message: string;
  counts: {
    users: number;
    friends: number;
    rooms: number;
    userRooms: number;
    messages: number;
    voomPosts: number;
    voomComments: number;
    polls: number;
    notes: number;
    scheduled: number;
    customStickers: number;
    friendRequests: number;
    bans: number;
  };
}

interface FirestoreErrorPayload {
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

class FirestoreQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FirestoreQuotaError';
  }
}

function getFirestoreBaseDocumentsUrl(): { baseDocsUrl: string; apiKey: string } {
  const projectId = firebaseAppletConfig.projectId;
  const dbId = firebaseAppletConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseAppletConfig.apiKey;
  if (!projectId || !apiKey) {
    throw new Error('firebase-applet-config.json に接続情報がありません');
  }
  const baseDocsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents`;
  return { baseDocsUrl, apiKey };
}

function checkQuotaOrError(status: number, errObj?: FirestoreErrorPayload['error']): void {
  if (status === 429 || errObj?.status === 'RESOURCE_EXHAUSTED') {
    throw new FirestoreQuotaError(
      errObj?.message || 'Firestore quota exceeded (429 RESOURCE_EXHAUSTED)'
    );
  }
}

async function runFirestoreQuery(params: {
  parentRelativePath?: string;
  collectionId: string;
  fieldPath: string;
  op: FirestoreFieldFilterOp;
  value: string;
  limit?: number;
  orderByField?: string;
  maxPages?: number;
}): Promise<FirestoreRestDocument[]> {
  const { baseDocsUrl, apiKey } = getFirestoreBaseDocumentsUrl();
  const parentSegment = params.parentRelativePath
    ? `/${params.parentRelativePath.replace(/^\/+|\/+$/g, '')}`
    : '';
  const url = `${baseDocsUrl}${parentSegment}:runQuery?key=${encodeURIComponent(apiKey)}`;
  const limit = params.limit ?? 500;
  const maxPages = params.orderByField ? Math.max(1, params.maxPages ?? 5) : 1;

  const collected: FirestoreRestDocument[] = [];
  let startAfterString = '';

  for (let page = 0; page < maxPages; page++) {
    const body = buildRunQueryPayload({
      collectionId: params.collectionId,
      fieldPath: params.fieldPath,
      op: params.op,
      value: params.value,
      limit,
      orderByField: params.orderByField,
      startAfterString: startAfterString || undefined,
    });

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const raw = (await res.json().catch(() => null)) as unknown;
    const maybeErr =
      raw && !Array.isArray(raw) && typeof raw === 'object'
        ? (raw as FirestoreErrorPayload).error
        : Array.isArray(raw) && raw[0] && typeof raw[0] === 'object' && 'error' in raw[0]
          ? (raw[0] as FirestoreErrorPayload).error
          : undefined;

    checkQuotaOrError(res.status, maybeErr);

    if (!res.ok) {
      if (res.status === 404) return collected;
      throw new Error(maybeErr?.message || `Firestore query error (${res.status})`);
    }

    const docs = extractDocumentsFromRunQueryResponse(raw);
    if (docs.length === 0) break;
    collected.push(...docs);

    if (!params.orderByField || docs.length < limit) break;
    const lastFields = decodeFirestoreFields(docs[docs.length - 1]?.fields);
    const nextCursor = lastFields[params.orderByField];
    if (typeof nextCursor !== 'string' || !nextCursor || nextCursor === startAfterString) {
      break;
    }
    startAfterString = nextCursor;
  }

  return collected;
}

async function getFirestoreDoc(relativeDocPath: string): Promise<FirestoreRestDocument | null> {
  const { baseDocsUrl, apiKey } = getFirestoreBaseDocumentsUrl();
  const cleanPath = relativeDocPath.replace(/^\/+|\/+$/g, '');
  const url = `${baseDocsUrl}/${cleanPath}?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as FirestoreRestDocument & FirestoreErrorPayload;
  checkQuotaOrError(res.status, data.error);

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(data.error?.message || `Firestore get error (${res.status})`);
  }
  return data.name ? data : null;
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

async function upsertChunked(
  client: SupabaseClient,
  table: string,
  rows: Array<Record<string, unknown>>,
  onConflict: string,
  chunkSize = 50
): Promise<void> {
  if (rows.length === 0) return;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await client
      .from(table)
      .upsert(chunk, { onConflict, ignoreDuplicates: true });
    if (error) {
      throw new Error(`${table}: ${error.message}`);
    }
  }
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asBoolean(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asInt(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export async function migrateLegacyFirebaseToSupabase(
  onProgress?: (statusText: string) => void
): Promise<FirebaseMigrationReport> {
  const counts = {
    users: 0,
    friends: 0,
    rooms: 0,
    userRooms: 0,
    messages: 0,
    voomPosts: 0,
    voomComments: 0,
    polls: 0,
    notes: 0,
    scheduled: 0,
    customStickers: 0,
    friendRequests: 0,
    bans: 0,
  };

  try {
    const client = requireSupabase();
    const candidateRoomIds = new Set<string>([
      deriveRoomDocId(DEFAULT_ROOM_NAME),
      deriveRoomDocId('秘密の合言葉'),
      deriveRoomDocId('吹奏楽部'),
      deriveRoomDocId('雑談'),
      deriveRoomDocId('メイン'),
    ]);

    // Include any rooms already known in Supabase so we also pull their legacy messages/polls/notes
    const existingRoomMemberMap = new Map<string, string[]>();
    const { data: existingSupabaseRooms } = await client
      .from('rooms')
      .select('room_id,member_ids')
      .limit(300);
    if (Array.isArray(existingSupabaseRooms)) {
      for (const row of existingSupabaseRooms) {
        if (typeof row?.room_id === 'string' && row.room_id) {
          candidateRoomIds.add(row.room_id);
          existingRoomMemberMap.set(row.room_id, asStringArray(row.member_ids));
        }
      }
    }

    onProgress?.('旧Firebaseから登録ユーザーを取得中...');
    const userDocs = await runFirestoreQuery({
      collectionId: 'users',
      fieldPath: 'userId',
      op: 'GREATER_THAN_OR_EQUAL',
      value: '',
      orderByField: 'userId',
      limit: 300,
      maxPages: 5,
    });

    const userMap = new Map<
      string,
      {
        user_id: string;
        nickname: string;
        status_message: string;
        avatar_url: string;
        is_owner: boolean;
        is_vip: boolean;
        owner_style: string;
        owner_title: string;
        owner_epoch: number;
        created_at_ms: number;
        updated_at_ms: number;
      }
    >();

    for (const doc of userDocs) {
      const uid = extractFirestoreDocId(doc.name);
      if (!uid) continue;
      const d = decodeFirestoreFields(doc.fields);
      const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
      const updatedMs =
        extractTimestampMs(d.updatedAtMs ?? d.updatedAt, doc.updateTime) || createdMs;
      userMap.set(uid, {
        user_id: uid,
        nickname: asString(d.nickname, 'ゲスト') || 'ゲスト',
        status_message: asString(d.statusMessage),
        avatar_url: asString(d.avatarUrl).slice(0, 180000),
        is_owner: asBoolean(d.isOwner),
        is_vip: asBoolean(d.isVip),
        owner_style: asString(d.ownerStyle, 'gold_crown') || 'gold_crown',
        owner_title: asString(d.ownerTitle, 'OWNER') || 'OWNER',
        owner_epoch: asInt(d.ownerEpoch, 2),
        created_at_ms: createdMs,
        updated_at_ms: updatedMs,
      });
      candidateRoomIds.add(deriveKeepMemoRoomId(uid));
      candidateRoomIds.add(deriveDmRoomId(uid, AI_FRIEND_USER_ID));
    }

    const userRows = Array.from(userMap.values());
    await upsertChunked(client, 'users', userRows, 'user_id', 50);
    counts.users = userRows.length;

    onProgress?.(`ユーザー ${counts.users}人 取得完了。友達リスト・トーク一覧を移行中...`);

    const allFriendRows: Array<Record<string, unknown>> = [];
    const userRoomMap = new Map<string, Record<string, unknown>>();
    const allScheduledRows: Array<Record<string, unknown>> = [];

    await runWithConcurrency(userRows, 4, async (u) => {
      const encodedUid = encodeURIComponent(u.user_id);
      const [friendDocs, userRoomDocs, scheduledDocs] = await Promise.all([
        runFirestoreQuery({
          parentRelativePath: `users/${encodedUid}`,
          collectionId: 'friends',
          fieldPath: 'ownerId',
          op: 'EQUAL',
          value: u.user_id,
          limit: 300,
        }),
        runFirestoreQuery({
          parentRelativePath: `users/${encodedUid}`,
          collectionId: 'rooms',
          fieldPath: 'ownerId',
          op: 'EQUAL',
          value: u.user_id,
          limit: 300,
        }),
        runFirestoreQuery({
          parentRelativePath: `users/${encodedUid}`,
          collectionId: 'scheduled',
          fieldPath: 'ownerId',
          op: 'EQUAL',
          value: u.user_id,
          limit: 200,
        }),
      ]);

      for (const doc of friendDocs) {
        const fid = extractFirestoreDocId(doc.name);
        if (!fid) continue;
        const d = decodeFirestoreFields(doc.fields);
        const rid = asString(d.roomId) || deriveDmRoomId(u.user_id, fid);
        candidateRoomIds.add(rid);
        allFriendRows.push({
          owner_id: u.user_id,
          friend_id: fid,
          nickname: asString(d.nickname, '友達') || '友達',
          status_message: asString(d.statusMessage),
          avatar_url: asString(d.avatarUrl).slice(0, 180000),
          is_owner: asBoolean(d.isOwner),
          is_vip: asBoolean(d.isVip),
          owner_style: asString(d.ownerStyle, 'gold_crown') || 'gold_crown',
          owner_title: asString(d.ownerTitle, 'OWNER') || 'OWNER',
          owner_epoch: asInt(d.ownerEpoch, 2),
          room_id: rid,
          added_at_ms: extractTimestampMs(d.addedAtMs ?? d.addedAt, doc.createTime),
        });
      }

      for (const doc of userRoomDocs) {
        const rid = extractFirestoreDocId(doc.name);
        if (!rid) continue;
        const d = decodeFirestoreFields(doc.fields);
        candidateRoomIds.add(rid);
        const lastMs = extractTimestampMs(
          d.lastMessageAtMs ?? d.lastMessageAt ?? d.updatedAt,
          doc.updateTime
        );
        userRoomMap.set(`${u.user_id}:${rid}`, {
          owner_id: u.user_id,
          room_id: rid,
          type: inferRoomTypeFromDocId(rid, d.type),
          name: asString(d.name, DEFAULT_ROOM_NAME) || DEFAULT_ROOM_NAME,
          member_ids: asStringArray(d.memberIds),
          last_message_text: asString(d.lastMessageText).slice(0, 120),
          last_message_at_ms: lastMs,
          last_sender_id: asString(d.lastSenderId),
          is_pinned: asBoolean(d.isPinned),
          updated_at_ms: lastMs || Date.now(),
        });
      }

      for (const doc of scheduledDocs) {
        const sid = extractFirestoreDocId(doc.name);
        if (!sid) continue;
        const d = decodeFirestoreFields(doc.fields);
        const rid = asString(d.roomId);
        if (!rid) continue;
        candidateRoomIds.add(rid);
        allScheduledRows.push({
          schedule_id: sid,
          owner_id: u.user_id,
          room_id: rid,
          room_name: asString(d.roomName, DEFAULT_ROOM_NAME) || DEFAULT_ROOM_NAME,
          text: asString(d.text),
          ttl_seconds: asInt(d.ttlSeconds),
          send_at_ms: extractTimestampMs(d.sendAtMs),
          created_at_ms: extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime),
        });
      }
    });

    await upsertChunked(client, 'friends', allFriendRows, 'owner_id,friend_id', 50);
    counts.friends = allFriendRows.length;

    await upsertChunked(client, 'scheduled_messages', allScheduledRows, 'schedule_id', 50);
    counts.scheduled = allScheduledRows.length;

    onProgress?.('VOOM・スタンプ・友達申請を取得中...');
    const [voomDocs, stickerDocs, reqDocs, banDocs] = await Promise.all([
      runFirestoreQuery({
        collectionId: 'voomPosts',
        fieldPath: 'scope',
        op: 'EQUAL',
        value: 'global',
        limit: 500,
      }),
      runFirestoreQuery({
        collectionId: 'customStickers',
        fieldPath: 'scope',
        op: 'EQUAL',
        value: 'global',
        limit: 500,
      }),
      runFirestoreQuery({
        collectionId: 'friendRequests',
        fieldPath: 'scope',
        op: 'EQUAL',
        value: 'global',
        limit: 500,
      }),
      runFirestoreQuery({
        collectionId: 'bans',
        fieldPath: 'scope',
        op: 'EQUAL',
        value: 'global',
        limit: 500,
      }),
    ]);

    const reqRows = reqDocs
      .map((doc) => {
        const rid = extractFirestoreDocId(doc.name);
        if (!rid) return null;
        const d = decodeFirestoreFields(doc.fields);
        const roomId = asString(d.roomId);
        if (roomId) candidateRoomIds.add(roomId);
        const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
        return {
          request_id: rid,
          scope: 'global',
          from_user_id: asString(d.fromUserId),
          from_nickname: asString(d.fromNickname, 'ゲスト') || 'ゲスト',
          from_status_message: asString(d.fromStatusMessage),
          from_avatar_url: asString(d.fromAvatarUrl).slice(0, 180000),
          from_is_owner: asBoolean(d.fromIsOwner),
          from_is_vip: asBoolean(d.fromIsVip),
          from_owner_style: typeof d.fromOwnerStyle === 'string' ? d.fromOwnerStyle : null,
          from_owner_title: typeof d.fromOwnerTitle === 'string' ? d.fromOwnerTitle : null,
          to_user_id: asString(d.toUserId),
          to_nickname: asString(d.toNickname, 'ゲスト') || 'ゲスト',
          to_status_message: asString(d.toStatusMessage),
          to_avatar_url: asString(d.toAvatarUrl).slice(0, 180000),
          to_is_owner: asBoolean(d.toIsOwner),
          to_is_vip: asBoolean(d.toIsVip),
          to_owner_style: typeof d.toOwnerStyle === 'string' ? d.toOwnerStyle : null,
          to_owner_title: typeof d.toOwnerTitle === 'string' ? d.toOwnerTitle : null,
          room_id: roomId,
          status: asString(d.status, 'pending') || 'pending',
          created_at_ms: createdMs,
          updated_at_ms: extractTimestampMs(d.updatedAtMs, doc.updateTime) || createdMs,
        };
      })
      .filter(
        (x): x is NonNullable<typeof x> =>
          x !== null && Boolean(x.from_user_id) && Boolean(x.to_user_id)
      );

    await upsertChunked(client, 'friend_requests', reqRows, 'request_id', 50);
    counts.friendRequests = reqRows.length;

    const roomCandidateList = Array.from(candidateRoomIds).filter(
      (id) => id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id)
    );

    onProgress?.(
      `候補トークルーム ${roomCandidateList.length}件を確認し、過去メッセージを復元中...`
    );

    const roomRows: Array<Record<string, unknown>> = [];
    await runWithConcurrency(roomCandidateList, 6, async (rid) => {
      const doc = await getFirestoreDoc(`rooms/${encodeURIComponent(rid)}`);
      if (!doc) return;
      const d = decodeFirestoreFields(doc.fields);
      const roomType = inferRoomTypeFromDocId(rid, d.type);
      const memberIds = asStringArray(d.memberIds);
      const lastMs = extractTimestampMs(d.lastMessageAtMs ?? d.lastMessageAt, doc.updateTime);
      const createdMs =
        extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime) || lastMs;
      const name = asString(d.name, DEFAULT_ROOM_NAME) || DEFAULT_ROOM_NAME;
      const lastText = asString(d.lastMessageText).slice(0, 120);
      const lastSenderId = asString(d.lastSenderId);

      roomRows.push({
        room_id: rid,
        type: roomType,
        name,
        member_ids: memberIds,
        last_message_text: lastText,
        last_message_at_ms: lastMs,
        last_sender_id: lastSenderId,
        pinned_message_id: asString(d.pinnedMessageId),
        pinned_preview: asString(d.pinnedPreview),
        pinned_sender_name: asString(d.pinnedSenderName),
        is_locked: asBoolean(d.isLocked),
        slow_mode_sec: asInt(d.slowModeSec),
        locked_by: asString(d.lockedBy),
        created_at_ms: createdMs,
        updated_at_ms: lastMs || createdMs,
      });

      if (roomType === 'group' || roomType === 'dm') {
        for (const memberId of memberIds) {
          if (!memberId || memberId === AI_FRIEND_USER_ID) continue;
          const key = `${memberId}:${rid}`;
          if (!userRoomMap.has(key)) {
            userRoomMap.set(key, {
              owner_id: memberId,
              room_id: rid,
              type: roomType,
              name,
              member_ids: memberIds,
              last_message_text: lastText,
              last_message_at_ms: lastMs,
              last_sender_id: lastSenderId,
              is_pinned: false,
              updated_at_ms: lastMs || createdMs || Date.now(),
            });
          }
        }
      }
    });

    await upsertChunked(client, 'rooms', roomRows, 'room_id', 50);
    counts.rooms = roomRows.length;

    // Preserve newer Supabase message previews/timestamps while restoring missing members
    for (const r of roomRows) {
      const rid = String(r.room_id);
      const existingMembers = existingRoomMemberMap.get(rid);
      if (!existingMembers) continue;
      const incomingMembers = asStringArray(r.member_ids);
      const mergedMembers = Array.from(new Set([...existingMembers, ...incomingMembers]));
      if (mergedMembers.length > existingMembers.length) {
        await client
          .from('rooms')
          .update({ member_ids: mergedMembers })
          .eq('room_id', rid);
        await client
          .from('user_rooms')
          .update({ member_ids: mergedMembers })
          .eq('room_id', rid);
      }
    }

    const userRoomRows = Array.from(userRoomMap.values());
    await upsertChunked(client, 'user_rooms', userRoomRows, 'owner_id,room_id', 50);
    counts.userRooms = userRoomRows.length;

    await runWithConcurrency(roomRows, 4, async (r) => {
      const rid = String(r.room_id);
      const encodedRid = encodeURIComponent(rid);
      const [msgDocs, pollDocs, noteDocs] = await Promise.all([
        runFirestoreQuery({
          parentRelativePath: `rooms/${encodedRid}`,
          collectionId: 'messages',
          fieldPath: 'roomId',
          op: 'EQUAL',
          value: rid,
          limit: 1000,
        }),
        runFirestoreQuery({
          parentRelativePath: `rooms/${encodedRid}`,
          collectionId: 'polls',
          fieldPath: 'roomId',
          op: 'EQUAL',
          value: rid,
          limit: 200,
        }),
        runFirestoreQuery({
          parentRelativePath: `rooms/${encodedRid}`,
          collectionId: 'notes',
          fieldPath: 'roomId',
          op: 'EQUAL',
          value: rid,
          limit: 200,
        }),
      ]);

      const msgRows = msgDocs
        .map((doc) => {
          const mid = extractFirestoreDocId(doc.name);
          if (!mid) return null;
          const d = decodeFirestoreFields(doc.fields);
          const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
          const updatedMs =
            extractTimestampMs(d.updatedAtMs ?? d.updatedAt, doc.updateTime) || createdMs;
          return {
            id: mid,
            room_id: rid,
            sender_id: asString(d.senderId, 'unknown') || 'unknown',
            sender_name: asString(d.senderName, 'ゲスト') || 'ゲスト',
            sender_avatar_url: asString(d.senderAvatarUrl).slice(0, 180000),
            sender_is_owner: asBoolean(d.senderIsOwner),
            sender_is_vip: asBoolean(d.senderIsVip),
            sender_owner_style: asString(d.senderOwnerStyle, 'gold_crown') || 'gold_crown',
            sender_owner_title: asString(d.senderOwnerTitle, 'OWNER') || 'OWNER',
            sender_owner_epoch: asInt(d.senderOwnerEpoch, 2),
            type: asString(d.type, 'text') || 'text',
            text: asString(d.text),
            image_url: asString(d.imageUrl),
            video_url: asString(d.videoUrl),
            sticker_id: asString(d.stickerId),
            audio_url: asString(d.audioUrl),
            audio_duration_sec: asInt(d.audioDurationSec),
            ttl_seconds: asInt(d.ttlSeconds),
            expire_at_ms: extractTimestampMs(d.expireAtMs),
            reply_to: d.replyTo && typeof d.replyTo === 'object' ? d.replyTo : null,
            reactions: asObject(d.reactions),
            read_by: asStringArray(d.readBy),
            created_at_ms: createdMs,
            updated_at_ms: updatedMs,
            edited_at_ms: extractTimestampMs(d.editedAtMs),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      await upsertChunked(client, 'messages', msgRows, 'room_id,id', 40);
      counts.messages += msgRows.length;

      const pollRows = pollDocs
        .map((doc) => {
          const pid = extractFirestoreDocId(doc.name);
          if (!pid) return null;
          const d = decodeFirestoreFields(doc.fields);
          const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
          return {
            poll_id: pid,
            room_id: rid,
            creator_id: asString(d.creatorId),
            creator_name: asString(d.creatorName, 'ゲスト') || 'ゲスト',
            question: asString(d.question),
            options: asStringArray(d.options),
            multi_select: asBoolean(d.multiSelect),
            is_anonymous: asBoolean(d.isAnonymous),
            is_closed: asBoolean(d.isClosed),
            votes: asObject(d.votes),
            created_at_ms: createdMs,
            updated_at_ms:
              extractTimestampMs(d.updatedAtMs ?? d.updatedAt, doc.updateTime) || createdMs,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      await upsertChunked(client, 'room_polls', pollRows, 'poll_id', 40);
      counts.polls += pollRows.length;

      const noteRows = noteDocs
        .map((doc) => {
          const nid = extractFirestoreDocId(doc.name);
          if (!nid) return null;
          const d = decodeFirestoreFields(doc.fields);
          const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
          return {
            note_id: nid,
            room_id: rid,
            author_id: asString(d.authorId),
            author_name: asString(d.authorName, 'ゲスト') || 'ゲスト',
            title: asString(d.title, '無題のノート') || '無題のノート',
            body: asString(d.body),
            checklist: asStringArray(d.checklist),
            created_at_ms: createdMs,
            updated_at_ms:
              extractTimestampMs(d.updatedAtMs ?? d.updatedAt, doc.updateTime) || createdMs,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      await upsertChunked(client, 'room_notes', noteRows, 'note_id', 40);
      counts.notes += noteRows.length;
    });

    const voomRows = voomDocs
      .map((doc) => {
        const pid = extractFirestoreDocId(doc.name);
        if (!pid) return null;
        const d = decodeFirestoreFields(doc.fields);
        const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
        return {
          post_id: pid,
          scope: 'global',
          kind: asString(d.kind, 'post') || 'post',
          media_type: asString(d.mediaType, 'none') || 'none',
          author_id: asString(d.authorId, 'unknown') || 'unknown',
          author_name: asString(d.authorName, 'ゲスト') || 'ゲスト',
          author_avatar_url: asString(d.authorAvatarUrl).slice(0, 180000),
          author_is_owner: asBoolean(d.authorIsOwner),
          author_is_vip: asBoolean(d.authorIsVip),
          author_owner_style: asString(d.authorOwnerStyle, 'gold_crown') || 'gold_crown',
          author_owner_title: asString(d.authorOwnerTitle, 'OWNER') || 'OWNER',
          author_owner_epoch: asInt(d.authorOwnerEpoch, 2),
          caption: asString(d.caption),
          image_url: asString(d.imageUrl),
          video_url: asString(d.videoUrl),
          media_duration_sec: asInt(d.mediaDurationSec),
          likes: asObject(d.likes),
          comment_count: asInt(d.commentCount),
          expires_at_ms: extractTimestampMs(d.expiresAtMs),
          created_at_ms: createdMs,
          updated_at_ms: extractTimestampMs(d.updatedAtMs, doc.updateTime) || createdMs,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    await upsertChunked(client, 'voom_posts', voomRows, 'post_id', 40);
    counts.voomPosts = voomRows.length;

    await runWithConcurrency(voomRows, 4, async (post) => {
      const commentDocs = await runFirestoreQuery({
        parentRelativePath: `voomPosts/${encodeURIComponent(post.post_id)}`,
        collectionId: 'comments',
        fieldPath: 'postId',
        op: 'EQUAL',
        value: post.post_id,
        limit: 300,
      });
      const commentRows = commentDocs
        .map((doc) => {
          const cid = extractFirestoreDocId(doc.name);
          if (!cid) return null;
          const d = decodeFirestoreFields(doc.fields);
          return {
            comment_id: cid,
            post_id: post.post_id,
            author_id: asString(d.authorId, 'unknown') || 'unknown',
            author_name: asString(d.authorName, 'ゲスト') || 'ゲスト',
            author_avatar_url: asString(d.authorAvatarUrl).slice(0, 180000),
            author_is_owner: asBoolean(d.authorIsOwner),
            author_is_vip: asBoolean(d.authorIsVip),
            author_owner_style: asString(d.authorOwnerStyle, 'gold_crown') || 'gold_crown',
            author_owner_title: asString(d.authorOwnerTitle, 'OWNER') || 'OWNER',
            author_owner_epoch: asInt(d.authorOwnerEpoch, 2),
            text: asString(d.text),
            created_at_ms: extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      await upsertChunked(client, 'voom_comments', commentRows, 'comment_id', 50);
      counts.voomComments += commentRows.length;
    });

    const stickerRows = stickerDocs
      .map((doc) => {
        const sid = extractFirestoreDocId(doc.name);
        if (!sid) return null;
        const d = decodeFirestoreFields(doc.fields);
        const imageUrl = asString(d.imageUrl);
        if (!imageUrl) return null;
        return {
          sticker_id: sid,
          scope: 'global',
          label: asString(d.label, 'スタンプ') || 'スタンプ',
          keywords: asStringArray(d.keywords),
          image_url: imageUrl,
          creator_id: asString(d.creatorId),
          creator_name: asString(d.creatorName, 'ゲスト') || 'ゲスト',
          created_at_ms: extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    await upsertChunked(client, 'custom_stickers', stickerRows, 'sticker_id', 30);
    counts.customStickers = stickerRows.length;

    const banRows = banDocs
      .map((doc) => {
        const uid = extractFirestoreDocId(doc.name);
        if (!uid) return null;
        const d = decodeFirestoreFields(doc.fields);
        const createdMs = extractTimestampMs(d.createdAtMs ?? d.createdAt, doc.createTime);
        return {
          user_id: uid,
          scope: 'global',
          banned_until_ms: extractTimestampMs(d.bannedUntilMs),
          duration_label: asString(d.durationLabel, '一時制限') || '一時制限',
          reason: asString(d.reason),
          banned_by: asString(d.bannedBy),
          banned_by_name: asString(d.bannedByName, 'オーナー') || 'オーナー',
          created_at_ms: createdMs,
          updated_at_ms: extractTimestampMs(d.updatedAtMs, doc.updateTime) || createdMs,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    await upsertChunked(client, 'bans', banRows, 'user_id', 50);
    counts.bans = banRows.length;

    return {
      ok: true,
      quotaExceeded: false,
      message: `復元完了: ユーザー ${counts.users}件 / ルーム ${counts.rooms}件 / メッセージ ${counts.messages}件 / 友達 ${counts.friends}件 / VOOM ${counts.voomPosts}件 / スタンプ ${counts.customStickers}件`,
      counts,
    };
  } catch (err) {
    if (err instanceof FirestoreQuotaError) {
      return {
        ok: false,
        quotaExceeded: true,
        message:
          '旧データ自体はFirebaseに安全に残っていますが、現在Firebase側が「1日の無料読み取り制限 (429 RESOURCE_EXHAUSTED)」に達しているため一時的に読み出せません。日本時間17:00の制限リセット後に再度このボタンを押すと一括復元できます。',
        counts,
      };
    }
    return {
      ok: false,
      quotaExceeded: false,
      message: err instanceof Error ? err.message : 'Firebaseデータ復元に失敗しました',
      counts,
    };
  }
}
