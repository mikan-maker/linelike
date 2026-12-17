import {
  formatSupabaseError,
  requireSupabase,
  throwSupabaseError,
} from '../supabase';
import { inferRoomTypeFromDocId } from './firestoreRestMapper';
import {
  AI_FRIEND_USER_ID,
  computeServerLoadLevel,
  computeServerQuotaSummary,
  countUnreadMessagesInRoom,
  CURRENT_OWNER_EPOCH,
  DEFAULT_OWNER_STYLE,
  DEFAULT_OWNER_TITLE,
  DEFAULT_ROOM_NAME,
  deriveDmRoomId,
  deriveFriendRequestId,
  formatBanRemaining,
  generateRandomId,
  getMessagePreviewText,
  isEffectiveOwner,
  isKeepMemoRoom,
  isLikelyTestUserName,
  isLikelyTestVoomCaption,
  isUserBanActive,
  isValidEntityId,
  isValidOwnerStyle,
  isVoomPostExpired,
  MAX_MESSAGE_TEXT_LENGTH,
  MAX_READ_BY_COUNT,
  MAX_VOOM_CAPTION_LENGTH,
  MAX_VOOM_COMMENT_LENGTH,
  parseCustomStickerKeywords,
  sanitizeCustomStickerLabel,
  sanitizeNickname,
  sanitizeOwnerTitle,
  sanitizeRoomName,
  sanitizeStatusMessage,
  sha256Hex,
  toggleChecklistLineAtIndex,
  togglePollVote,
  toggleReactionMap,
  toggleVoomLikeMap,
  USER_AUTH_NOTE_ROOM_ID,
  validateNewLoginPassword,
  verifyUserLoginPasswordHash,
  VOOM_STORY_TTL_MS,
  deriveAuthPasswordNoteId,
  hashUserLoginPassword,
  type ChatMessage,
  type ChatUserProfile,
  type CustomStickerEntry,
  type FriendEntry,
  type FriendRequestEntry,
  type ReplyRef,
  type RoomNote,
  type RoomPoll,
  type RoomPresenceEntry,
  type RoomSummary,
  type ScheduledMessage,
  type ServerResourceItem,
  type ServerStatusSummary,
  type UserBanRecord,
  type VoomComment,
  type VoomMediaType,
  type VoomPost,
  type VoomPostKind,
} from '../utils/chatLogic';
import {
  MAX_KUKU_IMAGE_BYTES,
  MAX_KUKU_STORY_VIDEO_BYTES,
  MAX_KUKU_VIDEO_BYTES,
  resolveKukuSharePageUrl,
  uploadFileToKuku,
} from './kukuMediaService';
import {
  sendPushToSubscriptions,
  type StoredPushSubscriptionPayload,
} from '../utils/notifications';
import { mergeRoomParticipantIds } from '../utils/pushHelpers';
import {
  mapCustomStickerRow,
  mapFriendRequestRow,
  mapFriendRow,
  mapMessageRow,
  mapRoomNoteRow,
  mapRoomPollRow,
  mapRoomPresenceRow,
  mapRoomRow,
  mapScheduledMessageRow,
  mapUserBanRow,
  mapUserProfileRow,
  mapVoomCommentRow,
  mapVoomPostRow,
  sortMessagesChronologically,
  type DbRow,
} from './supabaseMappers';
import { subscribeSupabaseQuery } from './supabaseRealtime';

// ============================================================================
// In-tab immediate message/room refresh registry (0ms latency after own writes)
// ============================================================================

const roomMessageRefreshHooks = new Map<string, Set<() => void>>();

function notifyRoomMessageListeners(roomDocId: string): void {
  const listeners = roomMessageRefreshHooks.get(roomDocId);
  if (!listeners) return;
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore callback error
    }
  });
}

function buildOwnerProfileFields(profile: ChatUserProfile) {
  const effectiveOwner = isEffectiveOwner(profile.isOwner, profile.ownerEpoch);
  return {
    is_owner: effectiveOwner,
    is_vip: Boolean(profile.isVip),
    owner_style: isValidOwnerStyle(profile.ownerStyle) ? profile.ownerStyle : DEFAULT_OWNER_STYLE,
    owner_title:
      sanitizeOwnerTitle(profile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    owner_epoch: CURRENT_OWNER_EPOCH,
  };
}

function buildOwnerSenderFields(profile: ChatUserProfile) {
  const effectiveOwner = isEffectiveOwner(profile.isOwner, profile.ownerEpoch);
  return {
    sender_is_owner: effectiveOwner,
    sender_is_vip: Boolean(profile.isVip),
    sender_owner_style: isValidOwnerStyle(profile.ownerStyle)
      ? profile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    sender_owner_title:
      sanitizeOwnerTitle(profile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    sender_owner_epoch: CURRENT_OWNER_EPOCH,
  };
}

// ============================================================================
// User Profiles & Global Directory
// ============================================================================

export async function syncUserProfileToCloud(profile: ChatUserProfile): Promise<void> {
  const client = requireSupabase();
  const nowMs = Date.now();
  const ownerFields = buildOwnerProfileFields(profile);
  const { error } = await client.from('users').upsert(
    {
      user_id: profile.userId,
      nickname: sanitizeNickname(profile.nickname) || 'ゲスト',
      status_message: sanitizeStatusMessage(profile.statusMessage),
      avatar_url: profile.avatarUrl.slice(0, 180000),
      ...ownerFields,
      updated_at_ms: nowMs,
      created_at_ms: nowMs,
    },
    { onConflict: 'user_id' }
  );
  if (error) {
    throwSupabaseError(error, 'プロフィール同期');
  }
}

async function recoverMissingUserProfile(userId: string): Promise<ChatUserProfile | null> {
  const cleanId = userId.trim();
  if (!cleanId || cleanId === AI_FRIEND_USER_ID || !isValidEntityId(cleanId)) return null;
  const client = requireSupabase();

  const [msgRes, friendRes, voomRes, presRes, reqFromRes, reqToRes] = await Promise.all([
    client
      .from('messages')
      .select('sender_id, sender_name, sender_avatar_url, sender_is_owner, sender_is_vip, sender_owner_style, sender_owner_title, sender_owner_epoch, created_at_ms')
      .eq('sender_id', cleanId)
      .order('created_at_ms', { ascending: false })
      .limit(1),
    client
      .from('friends')
      .select('friend_id, nickname, status_message, avatar_url, is_owner, is_vip, owner_style, owner_title, owner_epoch, added_at_ms')
      .eq('friend_id', cleanId)
      .limit(1),
    client
      .from('voom_posts')
      .select('author_id, author_name, author_avatar_url, author_is_owner, author_is_vip, author_owner_style, author_owner_title, author_owner_epoch, created_at_ms')
      .eq('author_id', cleanId)
      .order('created_at_ms', { ascending: false })
      .limit(1),
    client
      .from('room_presence')
      .select('user_id, nickname, avatar_url, is_owner, is_vip, owner_style, owner_title, owner_epoch, last_active_at_ms')
      .eq('user_id', cleanId)
      .order('last_active_at_ms', { ascending: false })
      .limit(1),
    client
      .from('friend_requests')
      .select('from_user_id, from_nickname, from_status_message, from_avatar_url, from_is_owner, from_is_vip, from_owner_style, from_owner_title, created_at_ms')
      .eq('from_user_id', cleanId)
      .limit(1),
    client
      .from('friend_requests')
      .select('to_user_id, to_nickname, to_status_message, to_avatar_url, to_is_owner, to_is_vip, to_owner_style, to_owner_title, created_at_ms')
      .eq('to_user_id', cleanId)
      .limit(1),
  ]);

  const msg = (msgRes.data?.[0] as DbRow | undefined) ?? null;
  const fr = (friendRes.data?.[0] as DbRow | undefined) ?? null;
  const vm = (voomRes.data?.[0] as DbRow | undefined) ?? null;
  const pr = (presRes.data?.[0] as DbRow | undefined) ?? null;
  const rf = (reqFromRes.data?.[0] as DbRow | undefined) ?? null;
  const rt = (reqToRes.data?.[0] as DbRow | undefined) ?? null;

  let nickname = '';
  let avatarUrl = '';
  let statusMessage = '';
  let isOwner = false;
  let isVip = false;
  let ownerStyle = DEFAULT_OWNER_STYLE;
  let ownerTitle = DEFAULT_OWNER_TITLE;
  let updatedAtMs = 0;

  if (fr) {
    nickname = String(fr.nickname ?? '');
    avatarUrl = String(fr.avatar_url ?? '');
    statusMessage = String(fr.status_message ?? '');
    isOwner = isEffectiveOwner(Boolean(fr.is_owner), Number(fr.owner_epoch ?? 0));
    isVip = Boolean(fr.is_vip);
    if (isValidOwnerStyle(fr.owner_style)) ownerStyle = fr.owner_style;
    if (typeof fr.owner_title === 'string' && fr.owner_title) ownerTitle = fr.owner_title;
    updatedAtMs = Math.max(updatedAtMs, Number(fr.added_at_ms ?? 0) || 0);
  }
  if (vm) {
    if (!nickname) nickname = String(vm.author_name ?? '');
    if (!avatarUrl) avatarUrl = String(vm.author_avatar_url ?? '');
    isOwner = isOwner || isEffectiveOwner(Boolean(vm.author_is_owner), Number(vm.author_owner_epoch ?? 0));
    isVip = isVip || Boolean(vm.author_is_vip);
    if (isValidOwnerStyle(vm.author_owner_style)) ownerStyle = vm.author_owner_style;
    updatedAtMs = Math.max(updatedAtMs, Number(vm.created_at_ms ?? 0) || 0);
  }
  if (pr) {
    if (!nickname) nickname = String(pr.nickname ?? '');
    if (!avatarUrl) avatarUrl = String(pr.avatar_url ?? '');
    isOwner = isOwner || isEffectiveOwner(Boolean(pr.is_owner), Number(pr.owner_epoch ?? 0));
    isVip = isVip || Boolean(pr.is_vip);
    if (isValidOwnerStyle(pr.owner_style)) ownerStyle = pr.owner_style;
    updatedAtMs = Math.max(updatedAtMs, Number(pr.last_active_at_ms ?? 0) || 0);
  }
  if (msg) {
    if (!nickname) nickname = String(msg.sender_name ?? '');
    if (!avatarUrl) avatarUrl = String(msg.sender_avatar_url ?? '');
    isOwner = isOwner || isEffectiveOwner(Boolean(msg.sender_is_owner), Number(msg.sender_owner_epoch ?? 0));
    isVip = isVip || Boolean(msg.sender_is_vip);
    if (isValidOwnerStyle(msg.sender_owner_style)) ownerStyle = msg.sender_owner_style;
    updatedAtMs = Math.max(updatedAtMs, Number(msg.created_at_ms ?? 0) || 0);
  }
  if (rf) {
    if (!nickname) nickname = String(rf.from_nickname ?? '');
    if (!avatarUrl) avatarUrl = String(rf.from_avatar_url ?? '');
    if (!statusMessage) statusMessage = String(rf.from_status_message ?? '');
  }
  if (rt) {
    if (!nickname) nickname = String(rt.to_nickname ?? '');
    if (!avatarUrl) avatarUrl = String(rt.to_avatar_url ?? '');
    if (!statusMessage) statusMessage = String(rt.to_status_message ?? '');
  }

  if (!nickname) {
    const [urRes, roomMemRes] = await Promise.all([
      client.from('user_rooms').select('owner_id').eq('owner_id', cleanId).limit(1),
      client.from('rooms').select('room_id').contains('member_ids', [cleanId]).limit(1),
    ]);
    if (!urRes.data?.length && !roomMemRes.data?.length) {
      return null;
    }
    nickname = 'メンバー';
  }

  const recovered: ChatUserProfile = {
    userId: cleanId,
    nickname: sanitizeNickname(nickname) || 'ゲスト',
    statusMessage: sanitizeStatusMessage(statusMessage),
    avatarUrl: avatarUrl.slice(0, 180000),
    isOwner,
    isVip,
    ownerStyle,
    ownerTitle,
    ownerEpoch: isOwner ? CURRENT_OWNER_EPOCH : undefined,
    updatedAtMs: updatedAtMs || Date.now(),
  };

  void syncUserProfileToCloud(recovered).catch(() => {});
  return recovered;
}

export async function fetchUserProfileById(userId: string): Promise<ChatUserProfile | null> {
  const cleanId = userId.trim();
  if (!cleanId) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('users')
    .select('*')
    .eq('user_id', cleanId)
    .maybeSingle();
  if (error) {
    throwSupabaseError(error, 'ユーザー取得');
  }
  if (data) return mapUserProfileRow(data as DbRow);
  return recoverMissingUserProfile(cleanId);
}

async function readStoredUserPasswordHash(userId: string): Promise<string> {
  const cleanId = userId.trim();
  if (!cleanId) return '';
  const client = requireSupabase();
  const noteId = deriveAuthPasswordNoteId(cleanId);
  try {
    const { data: noteRow } = await client
      .from('room_notes')
      .select('body')
      .eq('room_id', USER_AUTH_NOTE_ROOM_ID)
      .eq('note_id', noteId)
      .maybeSingle();
    const noteHash = typeof noteRow?.body === 'string' ? noteRow.body.trim() : '';
    if (noteHash) return noteHash;
  } catch {
    // Non-fatal
  }

  try {
    const { data: userRow } = await client
      .from('users')
      .select('*')
      .eq('user_id', cleanId)
      .maybeSingle();
    const colHash =
      userRow && typeof (userRow as DbRow).password_hash === 'string'
        ? String((userRow as DbRow).password_hash).trim()
        : '';
    return colHash;
  } catch {
    return '';
  }
}

export async function fetchUserHasLoginPassword(userId: string): Promise<boolean> {
  const hash = await readStoredUserPasswordHash(userId);
  return Boolean(hash);
}

export async function verifyUserLoginCredentials(
  userId: string,
  password: string = ''
): Promise<ChatUserProfile> {
  const cleanId = userId.trim();
  if (!cleanId) {
    throw new Error('アカウントID（u_...）を入力してください');
  }
  const profile = await fetchUserProfileById(cleanId);
  if (!profile) {
    throw new Error('指定されたアカウントIDが見つかりません');
  }
  const storedHash = await readStoredUserPasswordHash(profile.userId);
  if (storedHash) {
    if (!password.trim()) {
      throw new Error('このアカウントにはパスワードが設定されています。パスワードを入力してください');
    }
    if (!verifyUserLoginPasswordHash(profile.userId, password, storedHash)) {
      throw new Error('パスワードが正しくありません');
    }
  }
  return profile;
}

export async function setUserLoginPassword(params: {
  userId: string;
  nickname?: string;
  currentPassword?: string;
  newPassword: string;
}): Promise<{ hasPassword: boolean }> {
  const cleanId = params.userId.trim();
  if (!isValidEntityId(cleanId)) {
    throw new Error('アカウントIDが不正です');
  }
  const validationErr = validateNewLoginPassword(params.newPassword);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const existingHash = await readStoredUserPasswordHash(cleanId);
  if (existingHash && !verifyUserLoginPasswordHash(cleanId, params.currentPassword ?? '', existingHash)) {
    throw new Error('現在のパスワードが正しくありません');
  }

  const nextHash = params.newPassword.trim()
    ? hashUserLoginPassword(cleanId, params.newPassword)
    : '';
  const client = requireSupabase();
  const noteId = deriveAuthPasswordNoteId(cleanId);
  const nowMs = Date.now();

  if (nextHash) {
    const { error } = await client.from('room_notes').upsert(
      {
        note_id: noteId,
        room_id: USER_AUTH_NOTE_ROOM_ID,
        author_id: cleanId,
        author_name: sanitizeNickname(params.nickname ?? '') || 'auth',
        title: 'auth_pw',
        body: nextHash,
        checklist: [],
        created_at_ms: nowMs,
        updated_at_ms: nowMs,
      },
      { onConflict: 'note_id' }
    );
    if (error) throwSupabaseError(error, 'ログインパスワード保存');
  } else {
    const { error } = await client
      .from('room_notes')
      .delete()
      .eq('room_id', USER_AUTH_NOTE_ROOM_ID)
      .eq('note_id', noteId);
    if (error) throwSupabaseError(error, 'ログインパスワード解除');
  }

  try {
    await client.from('users').update({ password_hash: nextHash }).eq('user_id', cleanId);
  } catch {
    // Ignore when users.password_hash column hasn't been added via SQL migration yet
  }

  return { hasPassword: Boolean(nextHash) };
}

let cachedRegisteredUsers: { list: ChatUserProfile[]; fetchedAtMs: number } | null = null;
let inFlightUsersFetch: Promise<ChatUserProfile[]> | null = null;

async function fetchDirectoryWithRecovery(limitCount: number): Promise<ChatUserProfile[]> {
  const safeLimit = Math.max(10, Math.min(500, limitCount));
  const client = requireSupabase();

  const safeQuery = async (
    promise: PromiseLike<{ data: unknown[] | null; error: unknown }>
  ): Promise<{ data: DbRow[] }> => {
    try {
      const res = await promise;
      if (res.error || !Array.isArray(res.data)) return { data: [] };
      return { data: res.data as DbRow[] };
    } catch {
      return { data: [] };
    }
  };

  const [usersRes, msgsRes, voomRes, presRes, reqRes, friendsRes] = await Promise.all([
    client.from('users').select('*').order('updated_at_ms', { ascending: false }).limit(safeLimit),
    safeQuery(
      client
        .from('messages')
        .select(
          'sender_id, sender_name, sender_is_owner, sender_is_vip, sender_owner_style, sender_owner_title, sender_owner_epoch, created_at_ms'
        )
        .order('created_at_ms', { ascending: false })
        .limit(700)
    ),
    safeQuery(
      client
        .from('voom_posts')
        .select(
          'author_id, author_name, author_avatar_url, author_is_owner, author_is_vip, author_owner_style, author_owner_title, author_owner_epoch, created_at_ms'
        )
        .order('created_at_ms', { ascending: false })
        .limit(120)
    ),
    safeQuery(
      client
        .from('room_presence')
        .select('user_id, nickname, avatar_url, is_owner, is_vip, owner_style, owner_title, owner_epoch, last_active_at_ms')
        .order('last_active_at_ms', { ascending: false })
        .limit(200)
    ),
    safeQuery(
      client
        .from('friend_requests')
        .select(
          'from_user_id, from_nickname, from_status_message, from_avatar_url, from_is_owner, from_is_vip, from_owner_style, from_owner_title, to_user_id, to_nickname, to_status_message, to_avatar_url, to_is_owner, to_is_vip, to_owner_style, to_owner_title, created_at_ms'
        )
        .order('created_at_ms', { ascending: false })
        .limit(150)
    ),
    safeQuery(
      client
        .from('friends')
        .select('friend_id, nickname, status_message, is_owner, is_vip, owner_style, owner_title, added_at_ms')
        .order('added_at_ms', { ascending: false })
        .limit(250)
    ),
  ]);

  if (usersRes.error) throw formatSupabaseError(usersRes.error, 'ユーザー一覧取得');

  const byId = new Map<string, ChatUserProfile>();
  for (const row of (usersRes.data ?? []) as DbRow[]) {
    const profile = mapUserProfileRow(row);
    if (profile.userId && isValidEntityId(profile.userId)) {
      byId.set(profile.userId, profile);
    }
  }

  const mergeFallback = (candidate: {
    userId: string;
    nickname: string;
    avatarUrl?: string;
    statusMessage?: string;
    isOwner?: boolean;
    isVip?: boolean;
    ownerStyle?: string;
    ownerTitle?: string;
    ownerEpoch?: number;
    updatedAtMs?: number;
  }) => {
    const uid = candidate.userId.trim();
    if (!uid || uid === AI_FRIEND_USER_ID || !isValidEntityId(uid) || byId.has(uid)) return;
    const cleanName = sanitizeNickname(candidate.nickname);
    if (!cleanName || isLikelyTestUserName(cleanName)) return;
    const effectiveOwner = isEffectiveOwner(Boolean(candidate.isOwner), candidate.ownerEpoch);
    byId.set(uid, {
      userId: uid,
      nickname: cleanName,
      statusMessage: sanitizeStatusMessage(candidate.statusMessage ?? ''),
      avatarUrl: (candidate.avatarUrl ?? '').slice(0, 180000),
      isOwner: effectiveOwner,
      isVip: Boolean(candidate.isVip),
      ownerStyle: isValidOwnerStyle(candidate.ownerStyle) ? candidate.ownerStyle : DEFAULT_OWNER_STYLE,
      ownerTitle: sanitizeOwnerTitle(candidate.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
      ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
      updatedAtMs: candidate.updatedAtMs ?? 0,
    });
  };

  for (const row of presRes.data) {
    mergeFallback({
      userId: String(row.user_id ?? ''),
      nickname: String(row.nickname ?? ''),
      avatarUrl: String(row.avatar_url ?? ''),
      isOwner: Boolean(row.is_owner),
      isVip: Boolean(row.is_vip),
      ownerStyle: String(row.owner_style ?? ''),
      ownerTitle: String(row.owner_title ?? ''),
      ownerEpoch: Number(row.owner_epoch ?? 0),
      updatedAtMs: Number(row.last_active_at_ms ?? 0) || 0,
    });
  }

  for (const row of voomRes.data) {
    mergeFallback({
      userId: String(row.author_id ?? ''),
      nickname: String(row.author_name ?? ''),
      avatarUrl: String(row.author_avatar_url ?? ''),
      isOwner: Boolean(row.author_is_owner),
      isVip: Boolean(row.author_is_vip),
      ownerStyle: String(row.author_owner_style ?? ''),
      ownerTitle: String(row.author_owner_title ?? ''),
      ownerEpoch: Number(row.author_owner_epoch ?? 0),
      updatedAtMs: Number(row.created_at_ms ?? 0) || 0,
    });
  }

  for (const row of friendsRes.data) {
    mergeFallback({
      userId: String(row.friend_id ?? ''),
      nickname: String(row.nickname ?? ''),
      statusMessage: String(row.status_message ?? ''),
      isOwner: Boolean(row.is_owner),
      isVip: Boolean(row.is_vip),
      ownerStyle: String(row.owner_style ?? ''),
      ownerTitle: String(row.owner_title ?? ''),
      updatedAtMs: Number(row.added_at_ms ?? 0) || 0,
    });
  }

  for (const row of msgsRes.data) {
    mergeFallback({
      userId: String(row.sender_id ?? ''),
      nickname: String(row.sender_name ?? ''),
      isOwner: Boolean(row.sender_is_owner),
      isVip: Boolean(row.sender_is_vip),
      ownerStyle: String(row.sender_owner_style ?? ''),
      ownerTitle: String(row.sender_owner_title ?? ''),
      ownerEpoch: Number(row.sender_owner_epoch ?? 0),
      updatedAtMs: Number(row.created_at_ms ?? 0) || 0,
    });
  }

  for (const row of reqRes.data) {
    mergeFallback({
      userId: String(row.from_user_id ?? ''),
      nickname: String(row.from_nickname ?? ''),
      statusMessage: String(row.from_status_message ?? ''),
      avatarUrl: String(row.from_avatar_url ?? ''),
      isOwner: Boolean(row.from_is_owner),
      isVip: Boolean(row.from_is_vip),
      updatedAtMs: Number(row.created_at_ms ?? 0) || 0,
    });
    mergeFallback({
      userId: String(row.to_user_id ?? ''),
      nickname: String(row.to_nickname ?? ''),
      statusMessage: String(row.to_status_message ?? ''),
      avatarUrl: String(row.to_avatar_url ?? ''),
      isOwner: Boolean(row.to_is_owner),
      isVip: Boolean(row.to_is_vip),
      updatedAtMs: Number(row.created_at_ms ?? 0) || 0,
    });
  }

  const list = Array.from(byId.values());
  list.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
  return list;
}

export async function fetchAllRegisteredUsers(params?: {
  limitCount?: number;
  forceRefresh?: boolean;
}): Promise<ChatUserProfile[]> {
  const limitCount = Math.max(10, Math.min(500, params?.limitCount ?? 400));
  const now = Date.now();
  if (
    !params?.forceRefresh &&
    cachedRegisteredUsers &&
    now - cachedRegisteredUsers.fetchedAtMs < 30_000
  ) {
    return cachedRegisteredUsers.list;
  }
  if (inFlightUsersFetch) {
    return inFlightUsersFetch;
  }

  inFlightUsersFetch = fetchDirectoryWithRecovery(limitCount)
    .then((list) => {
      cachedRegisteredUsers = { list, fetchedAtMs: Date.now() };
      return list;
    })
    .finally(() => {
      inFlightUsersFetch = null;
    });

  return inFlightUsersFetch;
}

export function invalidateRegisteredUsersCache(): void {
  cachedRegisteredUsers = null;
}

export function subscribeToAllRegisteredUsers(
  onUsers: (users: ChatUserProfile[]) => void,
  onError?: (err: Error) => void,
  limitCount: number = 400
): () => void {
  const safeLimit = Math.max(10, Math.min(500, limitCount));
  return subscribeSupabaseQuery({
    channelName: 'all_users',
    table: 'users',
    fetcher: () => fetchDirectoryWithRecovery(safeLimit),
    onData: onUsers,
    onError: (err) => {
      console.warn('Global user directory sync warning:', err.message);
      onError?.(err);
    },
    fallbackPollMs: 12000,
    safetySyncMs: 30000,
  });
}

export async function fetchMultipleUserProfiles(
  userIds: ReadonlyArray<string>
): Promise<Record<string, ChatUserProfile>> {
  const uniqueIds = Array.from(
    new Set(userIds.map((id) => id.trim()).filter((id) => isValidEntityId(id)))
  ).slice(0, 100);
  if (uniqueIds.length === 0) return {};

  const result: Record<string, ChatUserProfile> = {};
  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from('users')
      .select('*')
      .in('user_id', uniqueIds);
    if (error) return result;
    for (const row of (data ?? []) as DbRow[]) {
      const profile = mapUserProfileRow(row);
      if (profile.userId) {
        result[profile.userId] = profile;
      }
    }
  } catch {
    // Non-fatal skip
  }
  return result;
}

// ============================================================================
// Friends & Room Membership
// ============================================================================

async function upsertUserRoomEntry(
  ownerId: string,
  params: {
    roomId: string;
    type: 'dm' | 'group';
    name: string;
    memberIds: string[];
    lastMessageText?: string;
    lastMessageAtMs?: number;
    lastSenderId?: string;
  }
): Promise<void> {
  if (!ownerId || ownerId === AI_FRIEND_USER_ID) return;
  const cleanName = sanitizeRoomName(params.name) || DEFAULT_ROOM_NAME;
  try {
    const client = requireSupabase();
    const { data: existing } = await client
      .from('user_rooms')
      .select('is_pinned')
      .eq('owner_id', ownerId)
      .eq('room_id', params.roomId)
      .maybeSingle();

    const nowMs = Date.now();
    if (!existing) {
      await client.from('user_rooms').upsert(
        {
          owner_id: ownerId,
          room_id: params.roomId,
          type: params.type,
          name: cleanName,
          member_ids: params.memberIds.slice(0, 100),
          last_message_text: (params.lastMessageText ?? '').slice(0, 120),
          last_message_at_ms: params.lastMessageAtMs ?? 0,
          last_sender_id: (params.lastSenderId ?? '').slice(0, 64),
          is_pinned: false,
          updated_at_ms: nowMs,
        },
        { onConflict: 'owner_id,room_id' }
      );
    } else if (
      params.lastMessageText !== undefined ||
      params.lastMessageAtMs !== undefined ||
      params.lastSenderId !== undefined
    ) {
      await client
        .from('user_rooms')
        .update({
          ...(params.lastMessageText !== undefined
            ? { last_message_text: params.lastMessageText.slice(0, 120) }
            : {}),
          ...(params.lastMessageAtMs !== undefined
            ? { last_message_at_ms: params.lastMessageAtMs }
            : {}),
          ...(params.lastSenderId !== undefined
            ? { last_sender_id: params.lastSenderId.slice(0, 64) }
            : {}),
          member_ids: params.memberIds.slice(0, 100),
          updated_at_ms: nowMs,
        })
        .eq('owner_id', ownerId)
        .eq('room_id', params.roomId);
    }
  } catch (error) {
    console.warn(`User room index sync skipped for ${ownerId}/${params.roomId}:`, error);
  }
}

export async function addFriendById(
  myProfile: ChatUserProfile,
  targetUserId: string
): Promise<FriendEntry> {
  const cleanTargetId = targetUserId.trim();
  if (!cleanTargetId || !/^[a-zA-Z0-9_-]{1,64}$/.test(cleanTargetId)) {
    throw new Error('有効なユーザーIDを入力してください');
  }
  if (cleanTargetId === myProfile.userId) {
    throw new Error('自分自身は友達に追加できません');
  }

  await syncUserProfileToCloud(myProfile);

  const targetProfile = await fetchUserProfileById(cleanTargetId);
  if (!targetProfile) {
    throw new Error('該当するユーザーIDが見つかりません。相手に一度アプリを開いてもらってください。');
  }

  const client = requireSupabase();
  const dmRoomId = deriveDmRoomId(myProfile.userId, cleanTargetId);
  const nowMs = Date.now();

  const { data: existingRoom, error: roomCheckErr } = await client
    .from('rooms')
    .select('room_id')
    .eq('room_id', dmRoomId)
    .maybeSingle();
  if (roomCheckErr) throwSupabaseError(roomCheckErr, 'DMルーム確認');

  if (!existingRoom) {
    const { error: roomInsertErr } = await client.from('rooms').upsert(
      {
        room_id: dmRoomId,
        type: 'dm',
        name: targetProfile.nickname,
        member_ids: [myProfile.userId, cleanTargetId],
        last_message_text: '',
        last_message_at_ms: 0,
        last_sender_id: '',
        pinned_message_id: '',
        pinned_preview: '',
        pinned_sender_name: '',
        created_at_ms: nowMs,
        updated_at_ms: nowMs,
      },
      { onConflict: 'room_id' }
    );
    if (roomInsertErr) throwSupabaseError(roomInsertErr, 'DMルーム作成');
  }

  const targetOwnerFields = buildOwnerProfileFields(targetProfile);
  const { error: myFriendErr } = await client.from('friends').upsert(
    {
      friend_id: cleanTargetId,
      owner_id: myProfile.userId,
      nickname: targetProfile.nickname,
      status_message: targetProfile.statusMessage,
      avatar_url: targetProfile.avatarUrl,
      ...targetOwnerFields,
      room_id: dmRoomId,
      added_at_ms: nowMs,
    },
    { onConflict: 'owner_id,friend_id' }
  );
  if (myFriendErr) throwSupabaseError(myFriendErr, '友達追加');

  try {
    const { data: revExisting } = await client
      .from('friends')
      .select('friend_id')
      .eq('owner_id', cleanTargetId)
      .eq('friend_id', myProfile.userId)
      .maybeSingle();
    if (!revExisting) {
      await client.from('friends').upsert(
        {
          friend_id: myProfile.userId,
          owner_id: cleanTargetId,
          nickname: myProfile.nickname,
          status_message: myProfile.statusMessage,
          avatar_url: myProfile.avatarUrl,
          ...buildOwnerProfileFields(myProfile),
          room_id: dmRoomId,
          added_at_ms: nowMs,
        },
        { onConflict: 'owner_id,friend_id' }
      );
    }
  } catch (err) {
    console.warn('Reciprocal friend sync warning:', err);
  }

  await upsertUserRoomEntry(myProfile.userId, {
    roomId: dmRoomId,
    type: 'dm',
    name: targetProfile.nickname,
    memberIds: [myProfile.userId, cleanTargetId],
  });
  await upsertUserRoomEntry(cleanTargetId, {
    roomId: dmRoomId,
    type: 'dm',
    name: myProfile.nickname,
    memberIds: [myProfile.userId, cleanTargetId],
  });

  const targetOwner = isEffectiveOwner(targetProfile.isOwner, targetProfile.ownerEpoch);
  return {
    friendId: cleanTargetId,
    ownerId: myProfile.userId,
    nickname: targetProfile.nickname,
    statusMessage: targetProfile.statusMessage,
    avatarUrl: targetProfile.avatarUrl,
    isOwner: targetOwner,
    isVip: Boolean(targetProfile.isVip),
    ownerStyle: isValidOwnerStyle(targetProfile.ownerStyle)
      ? targetProfile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    ownerTitle:
      sanitizeOwnerTitle(targetProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    ownerEpoch: targetOwner ? CURRENT_OWNER_EPOCH : undefined,
    roomId: dmRoomId,
    addedAtMs: nowMs,
  };
}

export function subscribeToFriends(
  userId: string,
  onFriends: (friends: FriendEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `friends_${userId}`,
    table: 'friends',
    filter: `owner_id=eq.${userId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('friends')
        .select('*')
        .eq('owner_id', userId)
        .order('added_at_ms', { ascending: false })
        .limit(80);
      if (error) throw error;
      const list = ((data ?? []) as DbRow[]).map((row) => mapFriendRow(row, userId));
      list.sort((a, b) => b.addedAtMs - a.addedAtMs);
      return list;
    },
    onData: onFriends,
    onError,
  });
}

export async function toggleRoomPinned(
  userId: string,
  roomId: string,
  nextPinned: boolean
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('user_rooms')
    .update({
      is_pinned: nextPinned,
      updated_at_ms: Date.now(),
    })
    .eq('owner_id', userId)
    .eq('room_id', roomId);
  if (error) throwSupabaseError(error, 'ピン留め更新');
}

export function subscribeToMyRooms(
  userId: string,
  onRooms: (rooms: RoomSummary[]) => void,
  onError: (err: Error) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `my_rooms_${userId}`,
    table: 'user_rooms',
    filter: `owner_id=eq.${userId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('user_rooms')
        .select('*')
        .eq('owner_id', userId)
        .order('is_pinned', { ascending: false })
        .order('last_message_at_ms', { ascending: false })
        .limit(100);
      if (error) throw error;
      const list = ((data ?? []) as DbRow[]).map(mapRoomRow);
      list.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.lastMessageAtMs - a.lastMessageAtMs;
      });
      return list;
    },
    onData: onRooms,
    onError,
    fallbackPollMs: 3500,
  });
}

export async function createGroupRoom(
  myUserId: string,
  groupName: string,
  friendIds: string[]
): Promise<RoomSummary> {
  const client = requireSupabase();
  const roomId = generateRandomId('grp');
  const cleanName = sanitizeRoomName(groupName) || 'グループトーク';
  const members = Array.from(new Set([myUserId, ...friendIds]))
    .filter((uid) => Boolean(uid) && uid !== AI_FRIEND_USER_ID && isValidEntityId(uid))
    .slice(0, 100);
  const nowMs = Date.now();

  const { error } = await client.from('rooms').upsert(
    {
      room_id: roomId,
      type: 'group',
      name: cleanName,
      member_ids: members,
      last_message_text: 'グループを作成しました',
      last_message_at_ms: nowMs,
      last_sender_id: myUserId,
      pinned_message_id: '',
      pinned_preview: '',
      pinned_sender_name: '',
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
    },
    { onConflict: 'room_id' }
  );
  if (error) throwSupabaseError(error, 'グループ作成');

  await Promise.all(
    members.map((memberId) =>
      upsertUserRoomEntry(memberId, {
        roomId,
        type: 'group',
        name: cleanName,
        memberIds: members,
        lastMessageText: 'グループを作成しました',
        lastMessageAtMs: nowMs,
        lastSenderId: myUserId,
      })
    )
  );

  return {
    roomId,
    type: 'group',
    name: cleanName,
    memberIds: members,
    lastMessageText: 'グループを作成しました',
    lastMessageAtMs: nowMs,
    lastSenderId: myUserId,
    pinnedMessageId: '',
    pinnedPreview: '',
    pinnedSenderName: '',
    isPinned: false,
  };
}

const inFlightEnsureRoom = new Map<string, Promise<void>>();
const ensuredRoomSignatureCache = new Map<string, { sig: string; atMs: number }>();

export function ensureRoomExists(
  roomDocId: string,
  roomName: string,
  type: 'passphrase' | 'dm' | 'group' = 'passphrase',
  memberIds: string[] = []
): Promise<void> {
  const effectiveType = inferRoomTypeFromDocId(roomDocId, type);
  const sig = `${effectiveType}:${memberIds.slice().sort().join(',')}`;
  const cached = ensuredRoomSignatureCache.get(roomDocId);
  if (cached && cached.sig === sig && Date.now() - cached.atMs < 5 * 60_000) {
    return Promise.resolve();
  }

  const existingPromise = inFlightEnsureRoom.get(roomDocId);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async () => {
    const client = requireSupabase();
    const { data: snap, error: getErr } = await client
      .from('rooms')
      .select('room_id, type, name, member_ids, last_message_text, last_message_at_ms, last_sender_id')
      .eq('room_id', roomDocId)
      .maybeSingle();
    if (getErr) throwSupabaseError(getErr, 'ルーム確認');

    const cleanName = sanitizeRoomName(roomName) || DEFAULT_ROOM_NAME;
    const { nextMemberIds: initialMembers } = mergeRoomParticipantIds(
      [],
      memberIds,
      isValidEntityId,
      effectiveType === 'passphrase' ? [AI_FRIEND_USER_ID] : []
    );
    const nowMs = Date.now();

    let resolvedMemberIds = initialMembers;
    let resolvedName = cleanName;
    let resolvedLastText: string | undefined;
    let resolvedLastAtMs: number | undefined;
    let resolvedLastSender: string | undefined;

    if (!snap) {
      const { error: insErr } = await client.from('rooms').upsert(
        {
          room_id: roomDocId,
          type: effectiveType,
          name: cleanName,
          member_ids: initialMembers,
          last_message_text: '',
          last_message_at_ms: 0,
          last_sender_id: '',
          pinned_message_id: '',
          pinned_preview: '',
          pinned_sender_name: '',
          created_at_ms: nowMs,
          updated_at_ms: nowMs,
        },
        { onConflict: 'room_id' }
      );
      if (insErr) throwSupabaseError(insErr, 'ルーム作成');
    } else {
      const existingType = inferRoomTypeFromDocId(roomDocId, snap.type);
      const existingMembers = Array.isArray(snap.member_ids)
        ? snap.member_ids.filter((v): v is string => typeof v === 'string')
        : [];
      const { nextMemberIds, changed } = mergeRoomParticipantIds(
        existingMembers,
        memberIds,
        isValidEntityId,
        existingType === 'passphrase' ? [AI_FRIEND_USER_ID] : []
      );
      resolvedMemberIds = nextMemberIds;
      resolvedName =
        typeof snap.name === 'string' && snap.name.trim() ? snap.name.trim() : cleanName;
      resolvedLastText =
        typeof snap.last_message_text === 'string' && snap.last_message_text
          ? snap.last_message_text
          : undefined;
      resolvedLastAtMs =
        Number(snap.last_message_at_ms ?? 0) > 0 ? Number(snap.last_message_at_ms) : undefined;
      resolvedLastSender =
        typeof snap.last_sender_id === 'string' && snap.last_sender_id
          ? snap.last_sender_id
          : undefined;

      const needsTypeRepair = snap.type !== existingType;
      if (needsTypeRepair || (changed && (existingType === 'passphrase' || existingMembers.length < 2 || existingType === 'group'))) {
        await client
          .from('rooms')
          .update({
            ...(needsTypeRepair ? { type: existingType } : {}),
            ...(changed ? { member_ids: nextMemberIds } : {}),
            updated_at_ms: nowMs,
          })
          .eq('room_id', roomDocId);
      }
    }

    if (effectiveType === 'dm' || effectiveType === 'group') {
      const targets = Array.from(new Set([...resolvedMemberIds, ...memberIds].filter(Boolean))).slice(
        0,
        100
      );
      await Promise.all(
        targets.map((memberId) =>
          upsertUserRoomEntry(memberId, {
            roomId: roomDocId,
            type: effectiveType,
            name: resolvedName,
            memberIds: resolvedMemberIds,
            ...(resolvedLastText !== undefined ? { lastMessageText: resolvedLastText } : {}),
            ...(resolvedLastAtMs !== undefined ? { lastMessageAtMs: resolvedLastAtMs } : {}),
            ...(resolvedLastSender !== undefined ? { lastSenderId: resolvedLastSender } : {}),
          })
        )
      );
    }
    ensuredRoomSignatureCache.set(roomDocId, { sig, atMs: Date.now() });
  })().finally(() => {
    inFlightEnsureRoom.delete(roomDocId);
  });

  inFlightEnsureRoom.set(roomDocId, run);
  return run;
}

export function subscribeToRoom(
  roomDocId: string,
  onRoom: (room: RoomSummary | null) => void,
  onError: (err: Error) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `room_${roomDocId}`,
    table: 'rooms',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('rooms')
        .select('*')
        .eq('room_id', roomDocId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return mapRoomRow(data as DbRow);
    },
    onData: onRoom,
    onError,
  });
}

// ============================================================================
// Room Messages (Latest-first ORDER BY created_at_ms DESC + Realtime Sync)
// ============================================================================

export function subscribeToRoomMessages(
  roomDocId: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError: (error: Error) => void
): () => void {
  const fetchLatest = async () => {
    const client = requireSupabase();
    const { data, error } = await client
      .from('messages')
      .select('*')
      .eq('room_id', roomDocId)
      .order('created_at_ms', { ascending: false })
      .order('id', { ascending: false })
      .limit(150);
    if (error) throw error;
    const mapped = ((data ?? []) as DbRow[]).map((row) => mapMessageRow(row, roomDocId));
    return sortMessagesChronologically(mapped);
  };

  let triggerImmediate: (() => void) | null = null;
  let lastMessagesSnapshot: ChatMessage[] = [];
  let inTabRefreshQueued = false;

  const refreshNow = async () => {
    if (inTabRefreshQueued) return;
    inTabRefreshQueued = true;
    try {
      const latest = await fetchLatest();
      lastMessagesSnapshot = latest;
      onMessages(latest);
    } catch (err) {
      onError(formatSupabaseError(err));
    } finally {
      inTabRefreshQueued = false;
    }
  };

  triggerImmediate = () => {
    void refreshNow();
  };

  let set = roomMessageRefreshHooks.get(roomDocId);
  if (!set) {
    set = new Set();
    roomMessageRefreshHooks.set(roomDocId, set);
  }
  set.add(triggerImmediate);

  const unsubSub = subscribeSupabaseQuery({
    channelName: `msgs_${roomDocId}`,
    table: 'messages',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: fetchLatest,
    onData: (list) => {
      // Avoid emitting backwards/stale empty snapshots only if truly unchanged,
      // but always pass through genuine DB truth.
      lastMessagesSnapshot = list;
      onMessages(list);
    },
    onError,
    fallbackPollMs: 3000,
    safetySyncMs: 12000,
  });

  // Keep reference to satisfy lint if needed
  void lastMessagesSnapshot;

  return () => {
    unsubSub();
    const hooks = roomMessageRefreshHooks.get(roomDocId);
    if (hooks && triggerImmediate) {
      hooks.delete(triggerImmediate);
      if (hooks.size === 0) {
        roomMessageRefreshHooks.delete(roomDocId);
      }
    }
  };
}

export async function countUnreadMessagesOnce(
  roomDocId: string,
  myUserId: string,
  lastReadMs: number
): Promise<number> {
  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from('messages')
      .select('sender_id, created_at_ms, read_by')
      .eq('room_id', roomDocId)
      .order('created_at_ms', { ascending: false })
      .limit(40);
    if (error) return 1;
    const lightweightMsgs = ((data ?? []) as DbRow[]).map((row) => ({
      senderId: typeof row.sender_id === 'string' ? row.sender_id : 'unknown',
      createdAtMs: typeof row.created_at_ms === 'number' ? row.created_at_ms : Number(row.created_at_ms ?? 0),
      readBy: Array.isArray(row.read_by)
        ? row.read_by.filter((v): v is string => typeof v === 'string')
        : [],
    }));
    return countUnreadMessagesInRoom(lightweightMsgs, myUserId, lastReadMs);
  } catch {
    return 1;
  }
}

async function updateRoomLastMessage(
  roomDocId: string,
  lastMessageText: string,
  lastSenderId: string,
  lastSenderName?: string
): Promise<void> {
  const nowMs = Date.now();
  const cleanPreview = lastMessageText.slice(0, 120);
  try {
    const client = requireSupabase();
    await client
      .from('rooms')
      .update({
        last_message_text: cleanPreview,
        last_message_at_ms: nowMs,
        last_sender_id: lastSenderId,
        updated_at_ms: nowMs,
      })
      .eq('room_id', roomDocId);

    const { data: roomRow } = await client
      .from('rooms')
      .select('type, name, member_ids')
      .eq('room_id', roomDocId)
      .maybeSingle();

    if (!roomRow) return;
    const effectiveType = inferRoomTypeFromDocId(roomDocId, roomRow.type);
    if (effectiveType === 'dm' || effectiveType === 'group') {
      const rawMembers = Array.isArray(roomRow.member_ids)
        ? roomRow.member_ids.filter((v): v is string => typeof v === 'string')
        : [];
      const members = Array.from(
        new Set([...rawMembers, ...(lastSenderId && lastSenderId !== AI_FRIEND_USER_ID ? [lastSenderId] : [])])
      ).slice(0, 30);
      const fallbackName =
        effectiveType === 'dm'
          ? lastSenderName || 'トーク'
          : typeof roomRow.name === 'string'
            ? roomRow.name
            : DEFAULT_ROOM_NAME;
      await Promise.all(
        members.map((memberId) =>
          upsertUserRoomEntry(memberId, {
            roomId: roomDocId,
            type: effectiveType,
            name: fallbackName,
            memberIds: members,
            lastMessageText: cleanPreview,
            lastMessageAtMs: nowMs,
            lastSenderId,
          })
        )
      );
    }
  } catch {
    // Non-fatal if room summary update races
  }
}

function clampTtl(ttlSeconds: number = 0): number {
  return Math.max(0, Math.min(86400, Math.floor(ttlSeconds || 0)));
}

export async function assertUserCanSendInRoom(
  userId: string,
  roomDocId: string,
  isOwner: boolean
): Promise<void> {
  if (!userId || userId === AI_FRIEND_USER_ID || isOwner) return;
  const client = requireSupabase();

  try {
    const { data: banRow } = await client
      .from('bans')
      .select('banned_until_ms, reason')
      .eq('user_id', userId)
      .maybeSingle();
    if (banRow) {
      const banRec: Pick<UserBanRecord, 'bannedUntilMs' | 'reason'> = {
        bannedUntilMs: Number(banRow.banned_until_ms ?? 0) || 0,
        reason: typeof banRow.reason === 'string' ? banRow.reason : '',
      };
      if (isUserBanActive(banRec)) {
        const remain = formatBanRemaining(banRec);
        const reasonLine = banRec.reason ? `（理由: ${banRec.reason}）` : '';
        throw new Error(`オーナーにより送信制限中です（${remain}）${reasonLine}`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('オーナーにより送信制限中')) {
      throw err;
    }
  }

  if (!isKeepMemoRoom(roomDocId, userId)) {
    try {
      const { data: roomRow } = await client
        .from('rooms')
        .select('is_locked')
        .eq('room_id', roomDocId)
        .maybeSingle();
      if (roomRow && roomRow.is_locked === true) {
        throw new Error('現在このトークルームはオーナーにより発言ロック（閲覧専用）されています');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('発言ロック')) {
        throw err;
      }
    }
  }
}

export async function sendTextMessage(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  text: string;
  replyTo?: ReplyRef | null;
  ttlSeconds?: number;
}): Promise<void> {
  const { roomDocId, roomName, senderProfile, text, replyTo = null, ttlSeconds = 0 } = params;
  const cleanText = text.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH);
  if (!cleanText) return;

  await assertUserCanSendInRoom(
    senderProfile.userId,
    roomDocId,
    isEffectiveOwner(senderProfile.isOwner, senderProfile.ownerEpoch)
  );

  await ensureRoomExists(
    roomDocId,
    roomName,
    inferRoomTypeFromDocId(roomDocId),
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const client = requireSupabase();
  const messageId = generateRandomId('m');
  const nowMs = Date.now();
  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: roomDocId,
    sender_id: senderProfile.userId,
    sender_name: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields(senderProfile),
    type: 'text',
    text: cleanText,
    image_url: '',
    video_url: '',
    sticker_id: '',
    audio_url: '',
    audio_duration_sec: 0,
    ttl_seconds: clampTtl(ttlSeconds),
    expire_at_ms: 0,
    reply_to: replyTo,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, 'テキストメッセージ送信');

  notifyRoomMessageListeners(roomDocId);
  await updateRoomLastMessage(roomDocId, cleanText, senderProfile.userId);
  if (senderProfile.userId !== AI_FRIEND_USER_ID) {
    void dispatchWebPushForRoomMessage({
      roomDocId,
      roomName,
      myUserId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || '新着メッセージ',
      body: cleanText,
    });
  }
}

export async function sendOwnerAnnouncement(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  text: string;
  pinAnnouncement?: boolean;
}): Promise<void> {
  const { roomDocId, roomName, senderProfile, text, pinAnnouncement = true } = params;
  const cleanBody = text.trim();
  if (!cleanBody) return;
  const titleTag =
    sanitizeOwnerTitle(senderProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE;
  const formatted = `👑 【${titleTag} 公式アナウンス】\n${cleanBody}`.slice(
    0,
    MAX_MESSAGE_TEXT_LENGTH
  );

  await ensureRoomExists(
    roomDocId,
    roomName,
    inferRoomTypeFromDocId(roomDocId),
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const client = requireSupabase();
  const messageId = generateRandomId('m');
  const senderName = sanitizeNickname(senderProfile.nickname) || 'オーナー';
  const nowMs = Date.now();

  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: roomDocId,
    sender_id: senderProfile.userId,
    sender_name: senderName,
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields({
      ...senderProfile,
      isOwner: true,
      ownerEpoch: CURRENT_OWNER_EPOCH,
    }),
    type: 'text',
    text: formatted,
    image_url: '',
    video_url: '',
    sticker_id: '',
    audio_url: '',
    audio_duration_sec: 0,
    ttl_seconds: 0,
    expire_at_ms: 0,
    reply_to: null,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, '公式アナウンス送信');

  notifyRoomMessageListeners(roomDocId);
  await updateRoomLastMessage(roomDocId, formatted, senderProfile.userId);
  if (pinAnnouncement) {
    await client
      .from('rooms')
      .update({
        pinned_message_id: messageId,
        pinned_preview: formatted.replace(/\s+/g, ' ').slice(0, 120),
        pinned_sender_name: senderName.slice(0, 40),
        updated_at_ms: Date.now(),
      })
      .eq('room_id', roomDocId);
  }
  if (senderProfile.userId !== AI_FRIEND_USER_ID) {
    void dispatchWebPushForRoomMessage({
      roomDocId,
      roomName,
      myUserId: senderProfile.userId,
      senderName,
      body: formatted,
    });
  }
}

export async function sendStickerMessage(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  stickerId: string;
  replyTo?: ReplyRef | null;
  ttlSeconds?: number;
}): Promise<void> {
  const { roomDocId, roomName, senderProfile, stickerId, replyTo = null, ttlSeconds = 0 } = params;
  await assertUserCanSendInRoom(
    senderProfile.userId,
    roomDocId,
    isEffectiveOwner(senderProfile.isOwner, senderProfile.ownerEpoch)
  );
  await ensureRoomExists(
    roomDocId,
    roomName,
    inferRoomTypeFromDocId(roomDocId),
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const client = requireSupabase();
  const messageId = generateRandomId('m');
  const nowMs = Date.now();
  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: roomDocId,
    sender_id: senderProfile.userId,
    sender_name: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields(senderProfile),
    type: 'sticker',
    text: '',
    image_url: '',
    video_url: '',
    sticker_id: stickerId.slice(0, 64),
    audio_url: '',
    audio_duration_sec: 0,
    ttl_seconds: clampTtl(ttlSeconds),
    expire_at_ms: 0,
    reply_to: replyTo,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, 'スタンプ送信');

  notifyRoomMessageListeners(roomDocId);
  await updateRoomLastMessage(roomDocId, 'スタンプを送信しました', senderProfile.userId);
  if (senderProfile.userId !== AI_FRIEND_USER_ID) {
    void dispatchWebPushForRoomMessage({
      roomDocId,
      roomName,
      myUserId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || '新着メッセージ',
      body: 'スタンプを送信しました',
    });
  }
}

// ============================================================================
// Media Compression & d.kuku.lu Hosting (Preserved intact)
// ============================================================================

async function compressImage(
  file: File,
  maxDimension: number,
  quality: number
): Promise<{ blob: Blob; dataUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('画像処理コンテキストを取得できませんでした');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('画像データの生成に失敗しました'));
        },
        'image/jpeg',
        quality
      );
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressAvatarImage(file: File): Promise<string> {
  for (const [dim, q] of [
    [256, 0.78],
    [192, 0.68],
    [140, 0.58],
  ] as const) {
    const { dataUrl } = await compressImage(file, dim, q);
    if (dataUrl.length <= 170000) {
      return dataUrl;
    }
  }
  throw new Error('プロフィール画像のサイズが大きすぎます');
}

let kukuConsecutiveFailures = 0;
let kukuCooldownUntilMs = 0;

async function tryAutoOriginalImageUploadToKuku(
  file: File,
  onProgress?: (pct: number) => void
): Promise<string | null> {
  const now = Date.now();
  if (now < kukuCooldownUntilMs) {
    return null;
  }
  if (file.size <= 0 || file.size > MAX_KUKU_IMAGE_BYTES) {
    return null;
  }

  try {
    const res = await uploadFileToKuku(file, {
      expectedKind: 'image',
      maxBytes: MAX_KUKU_IMAGE_BYTES,
      onProgress,
    });
    if (res.directUrl && res.directUrl.length <= 2048) {
      kukuConsecutiveFailures = 0;
      kukuCooldownUntilMs = 0;
      return res.directUrl;
    }
  } catch (err) {
    kukuConsecutiveFailures += 1;
    if (kukuConsecutiveFailures >= 2) {
      kukuCooldownUntilMs = Date.now() + 15_000;
    }
    console.warn('d.kuku.lu auto-upload fallback triggered:', err);
  }
  return null;
}

async function uploadImageToKukuOrFallback(
  file: File,
  _messageId: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const kukuUrl = await tryAutoOriginalImageUploadToKuku(file, onProgress);
  if (kukuUrl) {
    return kukuUrl;
  }

  for (const [dim, q] of [
    [720, 0.72],
    [540, 0.62],
    [400, 0.52],
  ] as const) {
    const { dataUrl } = await compressImage(file, dim, q);
    if (dataUrl.length <= 340000) {
      return dataUrl;
    }
  }

  throw new Error('画像サイズが大きすぎます。別の画像をお選びください。');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('音声データの変換に失敗しました'));
      }
    };
    reader.onerror = () => reject(new Error('音声データの読み込みに失敗しました'));
    reader.readAsDataURL(blob);
  });
}

async function encodeAudioFallback(blob: Blob): Promise<string> {
  const dataUrl = await blobToDataUrl(blob);
  if (dataUrl.length > 480000) {
    throw new Error('音声メッセージが長すぎます（30秒以内で録音してください）');
  }
  return dataUrl;
}

export async function sendImageMessage(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  file: File;
  onProgress?: (pct: number) => void;
  replyTo?: ReplyRef | null;
  ttlSeconds?: number;
}): Promise<void> {
  const {
    roomDocId,
    roomName,
    senderProfile,
    file,
    onProgress,
    replyTo = null,
    ttlSeconds = 0,
  } = params;

  await assertUserCanSendInRoom(
    senderProfile.userId,
    roomDocId,
    isEffectiveOwner(senderProfile.isOwner, senderProfile.ownerEpoch)
  );

  const messageId = generateRandomId('m');
  const imageUrl = await uploadImageToKukuOrFallback(file, messageId, onProgress);

  await ensureRoomExists(
    roomDocId,
    roomName,
    inferRoomTypeFromDocId(roomDocId),
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const client = requireSupabase();
  const nowMs = Date.now();
  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: roomDocId,
    sender_id: senderProfile.userId,
    sender_name: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields(senderProfile),
    type: 'image',
    text: '',
    image_url: imageUrl,
    video_url: '',
    sticker_id: '',
    audio_url: '',
    audio_duration_sec: 0,
    ttl_seconds: clampTtl(ttlSeconds),
    expire_at_ms: 0,
    reply_to: replyTo,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, '画像メッセージ送信');

  notifyRoomMessageListeners(roomDocId);
  await updateRoomLastMessage(roomDocId, '画像を送信しました', senderProfile.userId);
  if (senderProfile.userId !== AI_FRIEND_USER_ID) {
    void dispatchWebPushForRoomMessage({
      roomDocId,
      roomName,
      myUserId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || '新着メッセージ',
      body: '画像を送信しました',
    });
  }
}

export async function sendVideoMessage(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  file?: File | null;
  externalMediaUrl?: string;
  onProgress?: (pct: number) => void;
  replyTo?: ReplyRef | null;
  ttlSeconds?: number;
}): Promise<void> {
  const {
    roomDocId,
    roomName,
    senderProfile,
    file,
    externalMediaUrl,
    onProgress,
    replyTo = null,
    ttlSeconds = 0,
  } = params;

  await assertUserCanSendInRoom(
    senderProfile.userId,
    roomDocId,
    isEffectiveOwner(senderProfile.isOwner, senderProfile.ownerEpoch)
  );

  let resolvedVideoUrl = '';
  if (externalMediaUrl?.trim()) {
    const resolved = await resolveKukuSharePageUrl(externalMediaUrl);
    resolvedVideoUrl = resolved.directUrl;
  } else if (file) {
    const uploaded = await uploadFileToKuku(file, {
      expectedKind: 'video',
      maxBytes: MAX_KUKU_VIDEO_BYTES,
      onProgress,
    });
    resolvedVideoUrl = uploaded.directUrl;
  } else {
    throw new Error('動画ファイルまたは d.kuku.lu リンクを指定してください');
  }

  await ensureRoomExists(
    roomDocId,
    roomName,
    inferRoomTypeFromDocId(roomDocId),
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const client = requireSupabase();
  const messageId = generateRandomId('m');
  const nowMs = Date.now();
  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: roomDocId,
    sender_id: senderProfile.userId,
    sender_name: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields(senderProfile),
    type: 'video',
    text: '',
    image_url: '',
    video_url: resolvedVideoUrl.slice(0, 2048),
    sticker_id: '',
    audio_url: '',
    audio_duration_sec: 0,
    ttl_seconds: clampTtl(ttlSeconds),
    expire_at_ms: 0,
    reply_to: replyTo,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, '動画メッセージ送信');

  notifyRoomMessageListeners(roomDocId);
  await updateRoomLastMessage(roomDocId, '動画を送信しました', senderProfile.userId);
  if (senderProfile.userId !== AI_FRIEND_USER_ID) {
    void dispatchWebPushForRoomMessage({
      roomDocId,
      roomName,
      myUserId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || '新着メッセージ',
      body: '動画を送信しました',
    });
  }
}

export async function sendVoiceMessage(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  audioBlob: Blob;
  durationSec: number;
  replyTo?: ReplyRef | null;
  ttlSeconds?: number;
}): Promise<void> {
  const {
    roomDocId,
    roomName,
    senderProfile,
    audioBlob,
    durationSec,
    replyTo = null,
    ttlSeconds = 0,
  } = params;

  await assertUserCanSendInRoom(
    senderProfile.userId,
    roomDocId,
    isEffectiveOwner(senderProfile.isOwner, senderProfile.ownerEpoch)
  );

  await ensureRoomExists(
    roomDocId,
    roomName,
    inferRoomTypeFromDocId(roomDocId),
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const client = requireSupabase();
  const messageId = generateRandomId('m');
  const audioUrl = await encodeAudioFallback(audioBlob);
  const safeDuration = Math.max(1, Math.min(600, Math.round(durationSec || 1)));
  const nowMs = Date.now();

  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: roomDocId,
    sender_id: senderProfile.userId,
    sender_name: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields(senderProfile),
    type: 'voice',
    text: '',
    image_url: '',
    video_url: '',
    sticker_id: '',
    audio_url: audioUrl,
    audio_duration_sec: safeDuration,
    ttl_seconds: clampTtl(ttlSeconds),
    expire_at_ms: 0,
    reply_to: replyTo,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, '音声メッセージ送信');

  notifyRoomMessageListeners(roomDocId);
  await updateRoomLastMessage(roomDocId, '音声メッセージを送信しました', senderProfile.userId);
  if (senderProfile.userId !== AI_FRIEND_USER_ID) {
    void dispatchWebPushForRoomMessage({
      roomDocId,
      roomName,
      myUserId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || '新着メッセージ',
      body: '音声メッセージを送信しました',
    });
  }
}

export async function markMessagesAsRead(
  roomDocId: string,
  messageIds: string[],
  myUserId: string
): Promise<void> {
  if (!messageIds.length || !myUserId) return;
  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from('messages')
      .select('id, read_by, ttl_seconds, expire_at_ms')
      .eq('room_id', roomDocId)
      .in('id', messageIds.slice(0, 50));
    if (error || !Array.isArray(data)) return;

    await Promise.all(
      data.map(async (row) => {
        const msgId = typeof row.id === 'string' ? row.id : '';
        if (!msgId) return;
        const currentReadBy = Array.isArray(row.read_by)
          ? row.read_by.filter((v): v is string => typeof v === 'string')
          : [];
        if (currentReadBy.includes(myUserId) || currentReadBy.length >= MAX_READ_BY_COUNT) {
          return;
        }
        const ttlSec = typeof row.ttl_seconds === 'number' ? row.ttl_seconds : 0;
        const currentExpire = Number(row.expire_at_ms ?? 0) || 0;
        const nextExpire =
          ttlSec > 0 && currentExpire === 0 ? Date.now() + ttlSec * 1000 : currentExpire;

        await client
          .from('messages')
          .update({
            read_by: [...currentReadBy, myUserId],
            ...(nextExpire !== currentExpire ? { expire_at_ms: nextExpire } : {}),
            updated_at_ms: Date.now(),
          })
          .eq('room_id', roomDocId)
          .eq('id', msgId);
      })
    );
  } catch (error) {
    console.warn('Non-fatal markMessagesAsRead failure:', error);
  }
}

export async function deleteExpiredMessage(
  roomDocId: string,
  messageId: string
): Promise<void> {
  try {
    const client = requireSupabase();
    await client.from('messages').delete().eq('room_id', roomDocId).eq('id', messageId);
    notifyRoomMessageListeners(roomDocId);
  } catch {
    // Non-fatal if already deleted
  }
}

export async function toggleMessageReaction(
  roomDocId: string,
  messageId: string,
  currentReactions: Record<string, string>,
  userId: string,
  emoji: string
): Promise<void> {
  const nextReactions = toggleReactionMap(currentReactions, userId, emoji);
  if (Object.keys(nextReactions).length > 30) return;

  const client = requireSupabase();
  const { error } = await client
    .from('messages')
    .update({
      reactions: nextReactions,
      updated_at_ms: Date.now(),
    })
    .eq('room_id', roomDocId)
    .eq('id', messageId);
  if (error) throwSupabaseError(error, 'リアクション更新');
  notifyRoomMessageListeners(roomDocId);
}

export async function pinMessageInRoom(
  roomDocId: string,
  message: ChatMessage
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('rooms')
    .update({
      pinned_message_id: message.id,
      pinned_preview: getMessagePreviewText(message).slice(0, 120),
      pinned_sender_name: message.senderName.slice(0, 40),
      updated_at_ms: Date.now(),
    })
    .eq('room_id', roomDocId);
  if (error) throwSupabaseError(error, 'メッセージ固定');
}

export async function unpinMessageInRoom(roomDocId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('rooms')
    .update({
      pinned_message_id: '',
      pinned_preview: '',
      pinned_sender_name: '',
      updated_at_ms: Date.now(),
    })
    .eq('room_id', roomDocId);
  if (error) throwSupabaseError(error, 'ピン留め解除');
}

export async function unsendMessage(
  roomDocId: string,
  messageId: string,
  _imageUrl?: string
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('messages')
    .delete()
    .eq('room_id', roomDocId)
    .eq('id', messageId);
  if (error) throwSupabaseError(error, '送信取消');
  notifyRoomMessageListeners(roomDocId);
}

// ============================================================================
// Scheduled Messages & Typing Status
// ============================================================================

export async function createScheduledMessage(params: {
  ownerId: string;
  roomId: string;
  roomName: string;
  text: string;
  ttlSeconds?: number;
  sendAtMs: number;
}): Promise<ScheduledMessage> {
  const client = requireSupabase();
  const scheduleId = generateRandomId('sch');
  const cleanText = params.text.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH);
  const cleanRoomName = sanitizeRoomName(params.roomName) || DEFAULT_ROOM_NAME;
  const ttlSeconds = clampTtl(params.ttlSeconds ?? 0);
  const nowMs = Date.now();

  const { error } = await client.from('scheduled_messages').insert({
    schedule_id: scheduleId,
    owner_id: params.ownerId,
    room_id: params.roomId,
    room_name: cleanRoomName,
    text: cleanText,
    ttl_seconds: ttlSeconds,
    send_at_ms: params.sendAtMs,
    created_at_ms: nowMs,
  });
  if (error) throwSupabaseError(error, '予約送信作成');

  return {
    id: scheduleId,
    ownerId: params.ownerId,
    roomId: params.roomId,
    roomName: cleanRoomName,
    text: cleanText,
    ttlSeconds,
    sendAtMs: params.sendAtMs,
    createdAtMs: nowMs,
  };
}

export function subscribeToScheduledMessages(
  userId: string,
  onScheduled: (list: ScheduledMessage[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `scheduled_${userId}`,
    table: 'scheduled_messages',
    filter: `owner_id=eq.${userId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('scheduled_messages')
        .select('*')
        .eq('owner_id', userId)
        .order('send_at_ms', { ascending: true })
        .limit(50);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map((row) => mapScheduledMessageRow(row, userId))
        .sort((a, b) => a.sendAtMs - b.sendAtMs);
    },
    onData: onScheduled,
    onError: (err) => console.warn('Scheduled messages sync warning:', err.message),
  });
}

export async function deleteScheduledMessage(
  userId: string,
  scheduleId: string
): Promise<void> {
  try {
    const client = requireSupabase();
    await client
      .from('scheduled_messages')
      .delete()
      .eq('owner_id', userId)
      .eq('schedule_id', scheduleId);
  } catch {
    // Non-fatal
  }
}

export async function setTypingStatus(
  roomDocId: string,
  userId: string,
  nickname: string,
  isTyping: boolean
): Promise<void> {
  try {
    const client = requireSupabase();
    await client.from('room_typing').upsert(
      {
        room_id: roomDocId,
        user_id: userId,
        nickname: sanitizeNickname(nickname) || 'ゲスト',
        is_typing: isTyping,
        updated_at_ms: Date.now(),
      },
      { onConflict: 'room_id,user_id' }
    );
  } catch {
    // Non-fatal typing failure
  }
}

export function subscribeToTyping(
  roomDocId: string,
  myUserId: string,
  onTypingNames: (names: string[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `typing_${roomDocId}`,
    table: 'room_typing',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('room_typing')
        .select('*')
        .eq('room_id', roomDocId)
        .limit(20);
      if (error) throw error;
      const now = Date.now();
      return ((data ?? []) as DbRow[])
        .filter((d) => {
          if (d.user_id === myUserId || d.is_typing !== true) return false;
          const updatedMs = Number(d.updated_at_ms ?? 0) || 0;
          return now - updatedMs < 8000;
        })
        .map((d) => (typeof d.nickname === 'string' ? d.nickname : '相手'));
    },
    onData: onTypingNames,
    onError: () => onTypingNames([]),
    fallbackPollMs: 4000,
    safetySyncMs: 8000,
  });
}

// ============================================================================
// Room Polls (投票・アンケート)
// ============================================================================

export async function createRoomPoll(params: {
  roomDocId: string;
  roomName: string;
  creatorProfile: ChatUserProfile;
  question: string;
  options: string[];
  multiSelect: boolean;
  isAnonymous: boolean;
}): Promise<RoomPoll> {
  const { roomDocId, roomName, creatorProfile, question, options, multiSelect, isAnonymous } =
    params;
  const cleanQuestion = question.trim().slice(0, 140);
  const cleanOptions = options
    .map((o) => o.trim().slice(0, 60))
    .filter((o) => o.length > 0)
    .slice(0, 6);
  if (!cleanQuestion) {
    throw new Error('質問を入力してください');
  }
  if (cleanOptions.length < 2) {
    throw new Error('選択肢を2つ以上入力してください');
  }

  await ensureRoomExists(roomDocId, roomName);
  const client = requireSupabase();
  const pollId = generateRandomId('poll');
  const creatorName = sanitizeNickname(creatorProfile.nickname) || 'ゲスト';
  const nowMs = Date.now();

  const { error } = await client.from('room_polls').insert({
    poll_id: pollId,
    room_id: roomDocId,
    creator_id: creatorProfile.userId,
    creator_name: creatorName,
    question: cleanQuestion,
    options: cleanOptions,
    multi_select: Boolean(multiSelect),
    is_anonymous: Boolean(isAnonymous),
    is_closed: false,
    votes: {},
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
  });
  if (error) throwSupabaseError(error, '投票作成');

  return {
    pollId,
    roomId: roomDocId,
    creatorId: creatorProfile.userId,
    creatorName,
    question: cleanQuestion,
    options: cleanOptions,
    multiSelect: Boolean(multiSelect),
    isAnonymous: Boolean(isAnonymous),
    isClosed: false,
    votes: {},
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function subscribeToRoomPolls(
  roomDocId: string,
  onPolls: (polls: RoomPoll[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `polls_${roomDocId}`,
    table: 'room_polls',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('room_polls')
        .select('*')
        .eq('room_id', roomDocId)
        .order('created_at_ms', { ascending: false })
        .limit(50);
      if (error) throw error;
      const list = ((data ?? []) as DbRow[]).map((row) => mapRoomPollRow(row, roomDocId));
      list.sort(
        (a, b) => Number(a.isClosed) - Number(b.isClosed) || b.createdAtMs - a.createdAtMs
      );
      return list;
    },
    onData: onPolls,
    onError: (err) => console.warn('Polls sync warning:', err.message),
  });
}

export async function voteOnRoomPoll(
  _roomDocId: string,
  poll: RoomPoll,
  userId: string,
  optionIndex: number
): Promise<void> {
  if (poll.isClosed) return;
  const nextVotes = togglePollVote(
    poll.votes,
    userId,
    optionIndex,
    poll.options.length,
    poll.multiSelect
  );
  if (Object.keys(nextVotes).length > 100) return;

  const client = requireSupabase();
  const { error } = await client
    .from('room_polls')
    .update({
      votes: nextVotes,
      updated_at_ms: Date.now(),
    })
    .eq('poll_id', poll.pollId);
  if (error) throwSupabaseError(error, '投票更新');
}

export async function closeRoomPoll(
  _roomDocId: string,
  pollId: string,
  isClosed: boolean = true
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('room_polls')
    .update({
      is_closed: isClosed,
      updated_at_ms: Date.now(),
    })
    .eq('poll_id', pollId);
  if (error) throwSupabaseError(error, '投票終了更新');
}

export async function deleteRoomPoll(_roomDocId: string, pollId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('room_polls').delete().eq('poll_id', pollId);
  if (error) throwSupabaseError(error, '投票削除');
}

// ============================================================================
// Room Shared Notes & Checklists (ノート / ToDo)
// ============================================================================

export async function createRoomNote(params: {
  roomDocId: string;
  roomName: string;
  authorProfile: ChatUserProfile;
  title: string;
  body: string;
  checklist: string[];
}): Promise<RoomNote> {
  const { roomDocId, roomName, authorProfile, title, body, checklist } = params;
  const cleanTitle = title.trim().slice(0, 80);
  if (!cleanTitle) {
    throw new Error('ノートのタイトルを入力してください');
  }
  const cleanBody = body.trim().slice(0, 1000);
  const cleanChecklist = checklist
    .map((line) => line.trim().slice(0, 120))
    .filter((line) => line.length > 0)
    .slice(0, 25);

  await ensureRoomExists(roomDocId, roomName);
  const client = requireSupabase();
  const noteId = generateRandomId('note');
  const authorName = sanitizeNickname(authorProfile.nickname) || 'ゲスト';
  const nowMs = Date.now();

  const { error } = await client.from('room_notes').insert({
    note_id: noteId,
    room_id: roomDocId,
    author_id: authorProfile.userId,
    author_name: authorName,
    title: cleanTitle,
    body: cleanBody,
    checklist: cleanChecklist,
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
  });
  if (error) throwSupabaseError(error, 'ノート作成');

  return {
    noteId,
    roomId: roomDocId,
    authorId: authorProfile.userId,
    authorName,
    title: cleanTitle,
    body: cleanBody,
    checklist: cleanChecklist,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function subscribeToRoomNotes(
  roomDocId: string,
  onNotes: (notes: RoomNote[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `notes_${roomDocId}`,
    table: 'room_notes',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('room_notes')
        .select('*')
        .eq('room_id', roomDocId)
        .order('updated_at_ms', { ascending: false })
        .limit(50);
      if (error) throw error;
      const list = ((data ?? []) as DbRow[]).map((row) => mapRoomNoteRow(row, roomDocId));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      return list;
    },
    onData: onNotes,
    onError: (err) => console.warn('Notes sync warning:', err.message),
  });
}

export async function toggleRoomNoteChecklistItem(
  _roomDocId: string,
  note: RoomNote,
  itemIndex: number
): Promise<void> {
  const nextChecklist = toggleChecklistLineAtIndex(note.checklist, itemIndex);
  const client = requireSupabase();
  const { error } = await client
    .from('room_notes')
    .update({
      checklist: nextChecklist,
      updated_at_ms: Date.now(),
    })
    .eq('note_id', note.noteId);
  if (error) throwSupabaseError(error, 'チェックリスト更新');
}

export async function deleteRoomNote(_roomDocId: string, noteId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('room_notes').delete().eq('note_id', noteId);
  if (error) throwSupabaseError(error, 'ノート削除');
}

export async function appendTodoItemToRoomNoteOrCreate(params: {
  roomDocId: string;
  roomName: string;
  authorProfile: ChatUserProfile;
  todoText: string;
  latestNote?: RoomNote | null;
}): Promise<void> {
  const cleanItem = `[ ] ${params.todoText.replace(/\s+/g, ' ').trim().slice(0, 114)}`;
  if (!cleanItem || cleanItem === '[ ] ') return;

  if (params.latestNote && params.latestNote.checklist.length < 25) {
    const client = requireSupabase();
    const { error } = await client
      .from('room_notes')
      .update({
        checklist: [...params.latestNote.checklist, cleanItem],
        updated_at_ms: Date.now(),
      })
      .eq('note_id', params.latestNote.noteId);
    if (error) throwSupabaseError(error, 'ToDo追記');
    return;
  }

  await createRoomNote({
    roomDocId: params.roomDocId,
    roomName: params.roomName,
    authorProfile: params.authorProfile,
    title: 'トークからのToDo',
    body: '',
    checklist: [cleanItem],
  });
}

// ============================================================================
// Forward Message, Edit, Group Management
// ============================================================================

export async function forwardMessageToRoom(params: {
  targetRoomId: string;
  targetRoomName: string;
  targetRoomType?: 'passphrase' | 'dm' | 'group';
  targetMemberIds?: string[];
  senderProfile: ChatUserProfile;
  sourceMessage: ChatMessage;
}): Promise<void> {
  const {
    targetRoomId,
    targetRoomName,
    targetRoomType = 'passphrase',
    targetMemberIds = [],
    senderProfile,
    sourceMessage,
  } = params;

  await ensureRoomExists(targetRoomId, targetRoomName, targetRoomType, targetMemberIds);

  const client = requireSupabase();
  const messageId = generateRandomId('m');
  const cleanText =
    sourceMessage.type === 'text'
      ? sourceMessage.text.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH)
      : sourceMessage.text.slice(0, MAX_MESSAGE_TEXT_LENGTH);
  const nowMs = Date.now();

  const { error } = await client.from('messages').insert({
    id: messageId,
    room_id: targetRoomId,
    sender_id: senderProfile.userId,
    sender_name: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
    sender_avatar_url: senderProfile.avatarUrl.slice(0, 180000),
    ...buildOwnerSenderFields(senderProfile),
    type: sourceMessage.type,
    text: cleanText,
    image_url: sourceMessage.type === 'image' ? sourceMessage.imageUrl.slice(0, 350000) : '',
    video_url:
      sourceMessage.type === 'video' ? (sourceMessage.videoUrl || '').slice(0, 2048) : '',
    sticker_id: sourceMessage.type === 'sticker' ? sourceMessage.stickerId.slice(0, 64) : '',
    audio_url: sourceMessage.type === 'voice' ? sourceMessage.audioUrl.slice(0, 480000) : '',
    audio_duration_sec:
      sourceMessage.type === 'voice' ? Math.max(0, Math.min(600, sourceMessage.audioDurationSec)) : 0,
    ttl_seconds: 0,
    expire_at_ms: 0,
    reply_to: null,
    reactions: {},
    read_by: [],
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
    edited_at_ms: 0,
  });
  if (error) throwSupabaseError(error, 'メッセージ転送');

  notifyRoomMessageListeners(targetRoomId);
  const previewText = getMessagePreviewText(sourceMessage);
  await updateRoomLastMessage(
    targetRoomId,
    previewText,
    senderProfile.userId,
    senderProfile.nickname
  );
  if (
    senderProfile.userId !== AI_FRIEND_USER_ID &&
    !isKeepMemoRoom(targetRoomId, senderProfile.userId)
  ) {
    void dispatchWebPushForRoomMessage({
      roomDocId: targetRoomId,
      roomName: targetRoomName,
      myUserId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || '新着メッセージ',
      body: previewText,
    });
  }
}

export async function editTextMessage(
  roomDocId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = newText.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH);
  if (!cleanText) {
    throw new Error('メッセージ内容を入力してください');
  }
  const client = requireSupabase();
  const nowMs = Date.now();
  const { error } = await client
    .from('messages')
    .update({
      text: cleanText,
      edited_at_ms: nowMs,
      updated_at_ms: nowMs,
    })
    .eq('room_id', roomDocId)
    .eq('id', messageId);
  if (error) throwSupabaseError(error, 'メッセージ編集');
  notifyRoomMessageListeners(roomDocId);
}

export async function renameGroupRoom(
  roomDocId: string,
  memberIds: string[],
  newName: string
): Promise<string> {
  const cleanName = sanitizeRoomName(newName) || 'グループトーク';
  const client = requireSupabase();
  const nowMs = Date.now();
  const { error } = await client
    .from('rooms')
    .update({
      name: cleanName,
      updated_at_ms: nowMs,
    })
    .eq('room_id', roomDocId);
  if (error) throwSupabaseError(error, 'グループ名変更');

  await Promise.all(
    memberIds
      .filter((uid) => Boolean(uid) && uid !== AI_FRIEND_USER_ID)
      .slice(0, 100)
      .map((uid) =>
        client
          .from('user_rooms')
          .update({ name: cleanName, updated_at_ms: nowMs })
          .eq('owner_id', uid)
          .eq('room_id', roomDocId)
      )
  );
  return cleanName;
}

export async function addMembersToGroupRoom(
  roomDocId: string,
  roomName: string,
  currentMemberIds: string[],
  newMemberIds: string[]
): Promise<string[]> {
  const client = requireSupabase();
  const { data: roomSnap } = await client
    .from('rooms')
    .select('name, member_ids, last_message_text, last_message_at_ms, last_sender_id')
    .eq('room_id', roomDocId)
    .maybeSingle();

  const dbMembers = Array.isArray(roomSnap?.member_ids)
    ? roomSnap.member_ids.filter((v): v is string => typeof v === 'string')
    : [];
  const merged = Array.from(new Set([...dbMembers, ...currentMemberIds, ...newMemberIds]))
    .filter((uid) => Boolean(uid) && uid !== AI_FRIEND_USER_ID && isValidEntityId(uid))
    .slice(0, 100);
  const nowMs = Date.now();
  const resolvedName =
    (typeof roomSnap?.name === 'string' && roomSnap.name.trim()) || sanitizeRoomName(roomName) || 'グループトーク';
  const lastText =
    typeof roomSnap?.last_message_text === 'string' && roomSnap.last_message_text
      ? roomSnap.last_message_text
      : `${resolvedName}に参加しました`;
  const lastAtMs = Number(roomSnap?.last_message_at_ms ?? 0) || nowMs;

  if (!roomSnap) {
    const { error } = await client.from('rooms').upsert(
      {
        room_id: roomDocId,
        type: 'group',
        name: resolvedName,
        member_ids: merged,
        last_message_text: lastText,
        last_message_at_ms: lastAtMs,
        last_sender_id: '',
        pinned_message_id: '',
        pinned_preview: '',
        pinned_sender_name: '',
        created_at_ms: nowMs,
        updated_at_ms: nowMs,
      },
      { onConflict: 'room_id' }
    );
    if (error) throwSupabaseError(error, 'メンバー招待');
  } else {
    const { error } = await client
      .from('rooms')
      .update({
        member_ids: merged,
        updated_at_ms: nowMs,
      })
      .eq('room_id', roomDocId);
    if (error) throwSupabaseError(error, 'メンバー招待');
  }

  ensuredRoomSignatureCache.delete(roomDocId);

  await Promise.all(
    merged.map(async (uid) => {
      const { data: existing } = await client
        .from('user_rooms')
        .select('room_id')
        .eq('owner_id', uid)
        .eq('room_id', roomDocId)
        .maybeSingle();
      if (!existing) {
        await upsertUserRoomEntry(uid, {
          roomId: roomDocId,
          type: 'group',
          name: resolvedName,
          memberIds: merged,
          lastMessageText: lastText,
          lastMessageAtMs: lastAtMs,
        });
      } else {
        await client
          .from('user_rooms')
          .update({ name: resolvedName, member_ids: merged, updated_at_ms: nowMs })
          .eq('owner_id', uid)
          .eq('room_id', roomDocId);
      }
    })
  );
  return merged;
}

export async function leaveGroupRoom(roomDocId: string, userId: string): Promise<void> {
  const cleanId = userId.trim();
  if (!cleanId) return;
  const client = requireSupabase();
  const nowMs = Date.now();
  const { data: roomSnap } = await client
    .from('rooms')
    .select('member_ids')
    .eq('room_id', roomDocId)
    .maybeSingle();
  const existing = Array.isArray(roomSnap?.member_ids)
    ? roomSnap.member_ids.filter((v): v is string => typeof v === 'string')
    : [];
  const nextMembers = existing.filter((id) => id !== cleanId);

  await client
    .from('rooms')
    .update({ member_ids: nextMembers, updated_at_ms: nowMs })
    .eq('room_id', roomDocId);

  await Promise.all([
    client.from('user_rooms').delete().eq('owner_id', cleanId).eq('room_id', roomDocId),
    ...nextMembers.slice(0, 100).map((uid) =>
      client
        .from('user_rooms')
        .update({ member_ids: nextMembers, updated_at_ms: nowMs })
        .eq('owner_id', uid)
        .eq('room_id', roomDocId)
    ),
  ]);
  ensuredRoomSignatureCache.delete(roomDocId);
}

// ============================================================================
// Web Push Subscriptions (Supabase + /api/push/send)
// ============================================================================

export interface SavedPushSubscriptionDoc extends StoredPushSubscriptionPayload {
  subId: string;
  ownerId: string;
}

export interface SavePushSubscriptionResult {
  ok: boolean;
  subId: string;
  error?: string;
}

export async function saveUserPushSubscription(
  userId: string,
  sub: StoredPushSubscriptionPayload,
  platform: string = 'web'
): Promise<SavePushSubscriptionResult> {
  if (!userId || userId === AI_FRIEND_USER_ID) {
    return { ok: false, subId: '', error: 'invalid_user' };
  }
  const subId = `sub_${sha256Hex(sub.endpoint).slice(0, 28)}`;
  try {
    const client = requireSupabase();
    const { error } = await client.from('push_subscriptions').upsert(
      {
        sub_id: subId,
        owner_id: userId,
        endpoint: sub.endpoint.slice(0, 2048),
        p256dh: sub.keys.p256dh.slice(0, 512),
        auth: sub.keys.auth.slice(0, 256),
        platform: platform.slice(0, 32),
        updated_at_ms: Date.now(),
      },
      { onConflict: 'owner_id,sub_id' }
    );
    if (error) {
      return { ok: false, subId: '', error: error.message };
    }
    return { ok: true, subId };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('saveUserPushSubscription warning:', msg);
    return { ok: false, subId: '', error: msg };
  }
}

export async function fetchUserPushSubscriptions(
  userId: string
): Promise<SavedPushSubscriptionDoc[]> {
  if (!userId || userId === AI_FRIEND_USER_ID) return [];
  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from('push_subscriptions')
      .select('*')
      .eq('owner_id', userId)
      .limit(15);
    if (error || !Array.isArray(data)) return [];
    return data
      .map((d): SavedPushSubscriptionDoc | null => {
        const endpoint = typeof d.endpoint === 'string' ? d.endpoint : '';
        const p256dh = typeof d.p256dh === 'string' ? d.p256dh : '';
        const auth = typeof d.auth === 'string' ? d.auth : '';
        if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
        return {
          subId: typeof d.sub_id === 'string' ? d.sub_id : '',
          ownerId: typeof d.owner_id === 'string' ? d.owner_id : userId,
          endpoint,
          expirationTime: null,
          keys: { p256dh, auth },
        };
      })
      .filter((item): item is SavedPushSubscriptionDoc => item !== null);
  } catch {
    return [];
  }
}

export async function deleteUserPushSubscription(
  userId: string,
  subId: string
): Promise<void> {
  try {
    const client = requireSupabase();
    await client
      .from('push_subscriptions')
      .delete()
      .eq('owner_id', userId)
      .eq('sub_id', subId);
  } catch {
    // Non-fatal
  }
}

export async function dispatchWebPushForRoomMessage(params: {
  roomDocId: string;
  roomName: string;
  myUserId: string;
  senderName: string;
  body: string;
}): Promise<void> {
  try {
    if (isKeepMemoRoom(params.roomDocId, params.myUserId)) return;
    const client = requireSupabase();
    const { data: roomData } = await client
      .from('rooms')
      .select('type, name, member_ids')
      .eq('room_id', params.roomDocId)
      .maybeSingle();
    if (!roomData) return;

    const roomType: 'passphrase' | 'dm' | 'group' =
      roomData.type === 'dm' || roomData.type === 'group' ? roomData.type : 'passphrase';
    const rawMembers = Array.isArray(roomData.member_ids)
      ? roomData.member_ids.filter((v): v is string => typeof v === 'string')
      : [];
    const recipientIds = rawMembers.filter(
      (uid) => uid !== params.myUserId && uid !== AI_FRIEND_USER_ID && isValidEntityId(uid)
    );
    if (recipientIds.length === 0) return;

    const allSubs: SavedPushSubscriptionDoc[] = [];
    await Promise.all(
      recipientIds.slice(0, 20).map(async (uid) => {
        const subs = await fetchUserPushSubscriptions(uid);
        allSubs.push(...subs);
      })
    );
    if (allSubs.length === 0) return;

    const cleanRoomTitle =
      sanitizeRoomName(typeof roomData.name === 'string' ? roomData.name : params.roomName) ||
      DEFAULT_ROOM_NAME;
    const title =
      roomType === 'dm' ? params.senderName : `${cleanRoomTitle} (${params.senderName})`;

    const result = await sendPushToSubscriptions({
      subscriptions: allSubs.map(({ endpoint, expirationTime, keys }) => ({
        endpoint,
        expirationTime,
        keys,
      })),
      title,
      body: params.body.slice(0, 140),
      roomId: params.roomDocId,
      roomName: roomType === 'dm' ? params.senderName : cleanRoomTitle,
      roomType,
      badgeMode: 'increment',
      badgeCount: 1,
      tag: `room_${params.roomDocId}`,
    });

    if (result.expiredEndpoints.length > 0) {
      await Promise.all(
        allSubs
          .filter((s) => result.expiredEndpoints.includes(s.endpoint))
          .map((s) => deleteUserPushSubscription(s.ownerId, s.subId))
      );
    }
  } catch {
    // Web Push dispatch is best-effort
  }
}

// ============================================================================
// Room Moderation, Presence, Timed BANs & Custom Stickers
// ============================================================================

export async function updateRoomModerationSettings(params: {
  roomDocId: string;
  roomName: string;
  isLocked?: boolean;
  slowModeSec?: number;
  lockedBy?: string;
}): Promise<void> {
  const { roomDocId, roomName, isLocked, slowModeSec, lockedBy } = params;
  await ensureRoomExists(roomDocId, roomName);
  const client = requireSupabase();
  const { error } = await client
    .from('rooms')
    .update({
      ...(typeof isLocked === 'boolean' ? { is_locked: isLocked } : {}),
      ...(typeof slowModeSec === 'number'
        ? { slow_mode_sec: Math.max(0, Math.min(600, Math.round(slowModeSec))) }
        : {}),
      ...(typeof lockedBy === 'string' ? { locked_by: lockedBy.slice(0, 64) } : {}),
      updated_at_ms: Date.now(),
    })
    .eq('room_id', roomDocId);
  if (error) throwSupabaseError(error, 'ルーム制限更新');
}

export async function upsertRoomPresence(params: {
  roomDocId: string;
  roomName: string;
  profile: ChatUserProfile;
}): Promise<void> {
  const { roomDocId, roomName, profile } = params;
  if (!roomDocId || !isValidEntityId(profile.userId) || profile.userId === AI_FRIEND_USER_ID) {
    return;
  }
  try {
    await ensureRoomExists(roomDocId, roomName, inferRoomTypeFromDocId(roomDocId), [profile.userId]);
    const client = requireSupabase();
    const ownerFields = buildOwnerProfileFields(profile);
    await client.from('room_presence').upsert(
      {
        user_id: profile.userId,
        room_id: roomDocId,
        nickname: sanitizeNickname(profile.nickname) || 'ゲスト',
        avatar_url: profile.avatarUrl.slice(0, 180000),
        ...ownerFields,
        last_active_at_ms: Date.now(),
      },
      { onConflict: 'room_id,user_id' }
    );
  } catch {
    // Non-fatal presence heartbeat
  }
}

export async function removeRoomPresence(roomDocId: string, userId: string): Promise<void> {
  if (!roomDocId || !isValidEntityId(userId) || userId === AI_FRIEND_USER_ID) return;
  try {
    const client = requireSupabase();
    await client
      .from('room_presence')
      .delete()
      .eq('room_id', roomDocId)
      .eq('user_id', userId);
  } catch {
    // Non-fatal
  }
}

export function subscribeToRoomPresence(
  roomDocId: string,
  onPresence: (entries: RoomPresenceEntry[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `presence_${roomDocId}`,
    table: 'room_presence',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('room_presence')
        .select('*')
        .eq('room_id', roomDocId)
        .order('last_active_at_ms', { ascending: false })
        .limit(60);
      if (error) throw error;
      const list = ((data ?? []) as DbRow[]).map((row) => mapRoomPresenceRow(row, roomDocId));
      list.sort((a, b) => b.lastActiveAtMs - a.lastActiveAtMs);
      return list;
    },
    onData: onPresence,
    onError: (err) => console.warn('Room presence sync warning:', err.message),
  });
}

export async function banUserAccount(params: {
  targetUserId: string;
  bannedUntilMs: number;
  durationLabel: string;
  reason: string;
  actorProfile: ChatUserProfile;
}): Promise<void> {
  const cleanTarget = params.targetUserId.trim();
  if (!isValidEntityId(cleanTarget)) {
    throw new Error('有効なユーザーIDを指定してください');
  }
  if (cleanTarget === params.actorProfile.userId) {
    throw new Error('自分自身をBANすることはできません');
  }
  if (cleanTarget === AI_FRIEND_USER_ID) {
    throw new Error('AIフレンドはBAN対象外です');
  }
  const client = requireSupabase();
  const nowMs = Date.now();
  const { error } = await client.from('bans').upsert(
    {
      user_id: cleanTarget,
      scope: 'global',
      banned_until_ms: params.bannedUntilMs <= 0 ? 0 : Math.floor(params.bannedUntilMs),
      duration_label: (params.durationLabel.trim() || '一時制限').slice(0, 40),
      reason: params.reason.trim().slice(0, 160),
      banned_by: params.actorProfile.userId,
      banned_by_name: sanitizeNickname(params.actorProfile.nickname) || 'オーナー',
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
    },
    { onConflict: 'user_id' }
  );
  if (error) throwSupabaseError(error, 'BAN設定');
}

export async function unbanUserAccount(targetUserId: string): Promise<void> {
  const cleanTarget = targetUserId.trim();
  if (!isValidEntityId(cleanTarget)) return;
  const client = requireSupabase();
  const { error } = await client.from('bans').delete().eq('user_id', cleanTarget);
  if (error) throwSupabaseError(error, 'BAN解除');
}

export function subscribeToUserBan(
  userId: string,
  onBan: (ban: UserBanRecord | null) => void
): () => void {
  if (!userId || !isValidEntityId(userId) || userId === AI_FRIEND_USER_ID) {
    onBan(null);
    return () => {};
  }
  return subscribeSupabaseQuery({
    channelName: `user_ban_${userId}`,
    table: 'bans',
    filter: `user_id=eq.${userId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('bans')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return mapUserBanRow(data as DbRow);
    },
    onData: onBan,
    onError: (err) => console.warn('User ban sync warning:', err.message),
  });
}

export function subscribeToAllBans(onBans: (bans: UserBanRecord[]) => void): () => void {
  return subscribeSupabaseQuery({
    channelName: 'all_bans',
    table: 'bans',
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('bans')
        .select('*')
        .order('updated_at_ms', { ascending: false })
        .limit(100);
      if (error) throw error;
      const list = ((data ?? []) as DbRow[]).map(mapUserBanRow);
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      return list;
    },
    onData: onBans,
    onError: (err) => console.warn('All bans sync warning:', err.message),
  });
}

export async function compressCustomStickerImage(
  file: File,
  cropSquare: boolean = true
): Promise<{ blob: Blob; dataUrl: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('スタンプ画像の読み込みに失敗しました'));
      el.src = objectUrl;
    });

    const attempts: Array<{ size: number; mime: 'image/webp' | 'image/png'; quality?: number }> = [
      { size: 220, mime: 'image/webp', quality: 0.88 },
      { size: 180, mime: 'image/webp', quality: 0.8 },
      { size: 148, mime: 'image/webp', quality: 0.72 },
      { size: 140, mime: 'image/png' },
      { size: 112, mime: 'image/png' },
    ];

    for (const attempt of attempts) {
      const canvas = document.createElement('canvas');
      let targetW = attempt.size;
      let targetH = attempt.size;

      if (cropSquare) {
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('画像処理コンテキストを取得できませんでした');
        const srcSide = Math.max(1, Math.min(img.width, img.height));
        const sx = Math.max(0, Math.round((img.width - srcSide) / 2));
        const sy = Math.max(0, Math.round((img.height - srcSide) / 2));
        ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, targetW, targetH);
      } else {
        const scale = Math.min(1, attempt.size / Math.max(img.width, img.height, 1));
        targetW = Math.max(1, Math.round(img.width * scale));
        targetH = Math.max(1, Math.round(img.height * scale));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('画像処理コンテキストを取得できませんでした');
        ctx.drawImage(img, 0, 0, targetW, targetH);
      }

      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (!dataUrl.startsWith(`data:${attempt.mime}`)) {
        continue;
      }
      if (dataUrl.length <= 330000) {
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => {
              if (b) resolve(b);
              else reject(new Error('スタンプ画像データの生成に失敗しました'));
            },
            attempt.mime,
            attempt.quality
          );
        });
        return { blob, dataUrl, mimeType: attempt.mime };
      }
    }

    throw new Error('画像サイズが大きすぎます。別の画像でお試しください。');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function createCustomSticker(params: {
  file: File;
  label: string;
  keywordsRaw?: string;
  cropSquare?: boolean;
  creatorProfile: ChatUserProfile;
}): Promise<CustomStickerEntry> {
  const cleanLabel =
    sanitizeCustomStickerLabel(params.label) ||
    sanitizeCustomStickerLabel(params.file.name.replace(/\.[^.]+$/, '')) ||
    'マイスタンプ';
  const keywords = parseCustomStickerKeywords(params.keywordsRaw ?? '', cleanLabel);
  const stickerId = generateRandomId('cstk');
  const { blob, dataUrl, mimeType } = await compressCustomStickerImage(
    params.file,
    params.cropSquare ?? true
  );

  let imageUrl = dataUrl;
  const stickerFile = new File(
    [blob],
    `${stickerId}.${mimeType === 'image/png' ? 'png' : 'webp'}`,
    { type: mimeType }
  );
  const kukuStickerUrl = await tryAutoOriginalImageUploadToKuku(stickerFile);
  if (kukuStickerUrl) {
    imageUrl = kukuStickerUrl;
  }

  const nowMs = Date.now();
  const creatorName = sanitizeNickname(params.creatorProfile.nickname) || 'ゲスト';
  const client = requireSupabase();
  const { error } = await client.from('custom_stickers').insert({
    sticker_id: stickerId,
    scope: 'global',
    label: cleanLabel,
    keywords,
    image_url: imageUrl,
    creator_id: params.creatorProfile.userId,
    creator_name: creatorName,
    created_at_ms: nowMs,
  });
  if (error) throwSupabaseError(error, 'カスタムスタンプ登録');

  return {
    stickerId,
    label: cleanLabel,
    keywords,
    imageUrl,
    creatorId: params.creatorProfile.userId,
    creatorName,
    createdAtMs: nowMs,
  };
}

export function subscribeToCustomStickers(
  onStickers: (stickers: CustomStickerEntry[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: 'custom_stickers',
    table: 'custom_stickers',
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('custom_stickers')
        .select('*')
        .order('created_at_ms', { ascending: false })
        .limit(60);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map(mapCustomStickerRow)
        .filter((s): s is CustomStickerEntry => s !== null)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    onData: onStickers,
    onError: (err) => console.warn('Custom stickers sync warning:', err.message),
  });
}

export async function fetchCustomStickerById(
  stickerId: string
): Promise<CustomStickerEntry | null> {
  const cleanId = stickerId.trim();
  if (!isValidEntityId(cleanId)) return null;
  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from('custom_stickers')
      .select('*')
      .eq('sticker_id', cleanId)
      .maybeSingle();
    if (error || !data) return null;
    return mapCustomStickerRow(data as DbRow);
  } catch {
    return null;
  }
}

export async function deleteCustomSticker(
  stickerId: string,
  _imageUrl?: string
): Promise<void> {
  const cleanId = stickerId.trim();
  if (!isValidEntityId(cleanId)) return;
  const client = requireSupabase();
  const { error } = await client
    .from('custom_stickers')
    .delete()
    .eq('sticker_id', cleanId);
  if (error) throwSupabaseError(error, 'スタンプ削除');
}

// ============================================================================
// Friend Request & Approval Workflow
// ============================================================================

export async function sendFriendRequest(
  myProfile: ChatUserProfile,
  targetProfile: ChatUserProfile
): Promise<{ status: 'pending' | 'accepted'; request: FriendRequestEntry }> {
  const targetId = targetProfile.userId.trim();
  if (!isValidEntityId(targetId) || targetId === myProfile.userId) {
    throw new Error('有効な相手のユーザーを選択してください');
  }

  await syncUserProfileToCloud(myProfile);
  const client = requireSupabase();

  const reverseReqId = deriveFriendRequestId(targetId, myProfile.userId);
  try {
    const { data: revRow } = await client
      .from('friend_requests')
      .select('*')
      .eq('request_id', reverseReqId)
      .maybeSingle();
    if (revRow) {
      const reverseReq = mapFriendRequestRow(revRow as DbRow);
      if (reverseReq.status === 'pending') {
        await acceptFriendRequest(reverseReq, myProfile);
        return { status: 'accepted', request: { ...reverseReq, status: 'accepted' } };
      }
    }
  } catch {
    // Non-fatal
  }

  const requestId = deriveFriendRequestId(myProfile.userId, targetId);
  const dmRoomId = deriveDmRoomId(myProfile.userId, targetId);
  const nowMs = Date.now();
  const myOwner = isEffectiveOwner(myProfile.isOwner, myProfile.ownerEpoch);
  const targetOwner = isEffectiveOwner(targetProfile.isOwner, targetProfile.ownerEpoch);

  const fromOwnerStyle = isValidOwnerStyle(myProfile.ownerStyle)
    ? myProfile.ownerStyle
    : DEFAULT_OWNER_STYLE;
  const fromOwnerTitle =
    sanitizeOwnerTitle(myProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE;
  const toOwnerStyle = isValidOwnerStyle(targetProfile.ownerStyle)
    ? targetProfile.ownerStyle
    : DEFAULT_OWNER_STYLE;
  const toOwnerTitle =
    sanitizeOwnerTitle(targetProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE;

  const { error } = await client.from('friend_requests').upsert(
    {
      request_id: requestId,
      scope: 'global',
      from_user_id: myProfile.userId,
      from_nickname: sanitizeNickname(myProfile.nickname) || 'ゲスト',
      from_status_message: sanitizeStatusMessage(myProfile.statusMessage),
      from_avatar_url: myProfile.avatarUrl.slice(0, 180000),
      from_is_owner: myOwner,
      from_is_vip: Boolean(myProfile.isVip),
      from_owner_style: fromOwnerStyle,
      from_owner_title: fromOwnerTitle,
      to_user_id: targetId,
      to_nickname: sanitizeNickname(targetProfile.nickname) || 'ゲスト',
      to_status_message: sanitizeStatusMessage(targetProfile.statusMessage),
      to_avatar_url: targetProfile.avatarUrl.slice(0, 180000),
      to_is_owner: targetOwner,
      to_is_vip: Boolean(targetProfile.isVip),
      to_owner_style: toOwnerStyle,
      to_owner_title: toOwnerTitle,
      room_id: dmRoomId,
      status: 'pending',
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
    },
    { onConflict: 'request_id' }
  );
  if (error) throwSupabaseError(error, '友達申請送信');

  return {
    status: 'pending',
    request: {
      requestId,
      fromUserId: myProfile.userId,
      fromNickname: sanitizeNickname(myProfile.nickname) || 'ゲスト',
      fromStatusMessage: sanitizeStatusMessage(myProfile.statusMessage),
      fromAvatarUrl: myProfile.avatarUrl.slice(0, 180000),
      fromIsOwner: myOwner,
      fromIsVip: Boolean(myProfile.isVip),
      fromOwnerStyle,
      fromOwnerTitle,
      toUserId: targetId,
      toNickname: sanitizeNickname(targetProfile.nickname) || 'ゲスト',
      toStatusMessage: sanitizeStatusMessage(targetProfile.statusMessage),
      toAvatarUrl: targetProfile.avatarUrl.slice(0, 180000),
      toIsOwner: targetOwner,
      toIsVip: Boolean(targetProfile.isVip),
      toOwnerStyle,
      toOwnerTitle,
      roomId: dmRoomId,
      status: 'pending',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    },
  };
}

export async function acceptFriendRequest(
  req: FriendRequestEntry,
  myProfile: ChatUserProfile
): Promise<FriendEntry> {
  const client = requireSupabase();
  const { error } = await client
    .from('friend_requests')
    .update({ status: 'accepted', updated_at_ms: Date.now() })
    .eq('request_id', req.requestId);
  if (error) throwSupabaseError(error, '友達申請承認');

  const partnerId = req.fromUserId === myProfile.userId ? req.toUserId : req.fromUserId;
  return await addFriendById(myProfile, partnerId);
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const cleanId = requestId.trim();
  if (!cleanId) return;
  const client = requireSupabase();
  const { error } = await client
    .from('friend_requests')
    .update({ status: 'declined', updated_at_ms: Date.now() })
    .eq('request_id', cleanId);
  if (error) throwSupabaseError(error, '友達申請拒否');
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const cleanId = requestId.trim();
  if (!cleanId) return;
  const client = requireSupabase();
  const { error } = await client
    .from('friend_requests')
    .delete()
    .eq('request_id', cleanId);
  if (error) throwSupabaseError(error, '友達申請削除');
}

export function subscribeToIncomingFriendRequests(
  userId: string,
  onRequests: (list: FriendRequestEntry[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `req_in_${userId}`,
    table: 'friend_requests',
    filter: `to_user_id=eq.${userId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('friend_requests')
        .select('*')
        .eq('to_user_id', userId)
        .order('created_at_ms', { ascending: false })
        .limit(60);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map(mapFriendRequestRow)
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    onData: onRequests,
    onError: (err) => console.warn('Incoming friend requests sync warning:', err.message),
  });
}

export function subscribeToOutgoingFriendRequests(
  userId: string,
  onRequests: (list: FriendRequestEntry[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `req_out_${userId}`,
    table: 'friend_requests',
    filter: `from_user_id=eq.${userId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('friend_requests')
        .select('*')
        .eq('from_user_id', userId)
        .order('created_at_ms', { ascending: false })
        .limit(60);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map(mapFriendRequestRow)
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    onData: onRequests,
    onError: (err) => console.warn('Outgoing friend requests sync warning:', err.message),
  });
}

// ============================================================================
// LINE VOOM (Stories, Images & Videos via d.kuku.lu)
// ============================================================================

async function uploadVoomImageToKukuOrFallback(
  file: File,
  _postId: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const isImg =
    (file.type && file.type.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
  if (!isImg) {
    throw new Error('画像ファイルを選択してください');
  }

  const kukuUrl = await tryAutoOriginalImageUploadToKuku(file, onProgress);
  if (kukuUrl) {
    return kukuUrl;
  }

  for (const [dim, q] of [
    [760, 0.74],
    [560, 0.64],
    [420, 0.54],
  ] as const) {
    const { dataUrl } = await compressImage(file, dim, q);
    if (dataUrl.length <= 340000) {
      return dataUrl;
    }
  }

  throw new Error('画像サイズが大きすぎます。別の画像をお選びください。');
}

export async function createVoomPost(params: {
  authorProfile: ChatUserProfile;
  kind: VoomPostKind;
  caption: string;
  file?: File | null;
  externalMediaUrl?: string;
  mediaDurationSec?: number;
  onProgress?: (pct: number) => void;
}): Promise<VoomPost> {
  const {
    authorProfile,
    kind,
    caption,
    file,
    externalMediaUrl,
    mediaDurationSec = 0,
    onProgress,
  } = params;
  const cleanCaption = caption.trim().slice(0, MAX_VOOM_CAPTION_LENGTH);

  const isVideoFile =
    Boolean(file) &&
    (Boolean(file?.type?.startsWith('video/')) ||
      /\.(mp4|m4v|mov|webm|ogv|3gp|mkv)$/i.test(file?.name || ''));

  if ((kind === 'landscape' || kind === 'short') && !file && !externalMediaUrl?.trim()) {
    throw new Error('動画ファイルまたは d.kuku.lu のURLを指定してください');
  }
  if (kind === 'story' && !file && !externalMediaUrl?.trim()) {
    throw new Error('ストーリーには写真または短い動画を選択してください');
  }
  if (kind === 'post' && !file && !externalMediaUrl?.trim() && !cleanCaption) {
    throw new Error('テキストまたは写真・動画を入力してください');
  }

  const postId = generateRandomId(kind === 'story' ? 'story' : 'voom');
  let imageUrl = '';
  let videoUrl = '';
  let mediaType: VoomMediaType = 'none';

  if (externalMediaUrl?.trim()) {
    const resolved = await resolveKukuSharePageUrl(externalMediaUrl);
    if (resolved.mediaKind === 'image') {
      if (kind === 'landscape' || kind === 'short') {
        throw new Error('動画枠には動画の d.kuku.lu リンクを指定してください');
      }
      imageUrl = resolved.directUrl.slice(0, 350000);
      mediaType = 'image';
    } else {
      videoUrl = resolved.directUrl.slice(0, 2048);
      mediaType = 'video';
    }
  } else if (file) {
    if (isVideoFile || kind === 'landscape' || kind === 'short') {
      if (!isVideoFile && (kind === 'landscape' || kind === 'short')) {
        throw new Error('動画ファイル（mp4 / mov / webm等）を選択してください');
      }
      if (kind === 'story' && mediaDurationSec > 120) {
        throw new Error('ストーリー動画は2分（120秒）以内にしてください');
      }
      const maxBytes = kind === 'story' ? MAX_KUKU_STORY_VIDEO_BYTES : MAX_KUKU_VIDEO_BYTES;
      const uploaded = await uploadFileToKuku(file, {
        expectedKind: 'video',
        maxBytes,
        onProgress,
      });
      videoUrl = uploaded.directUrl.slice(0, 2048);
      mediaType = 'video';
    } else {
      imageUrl = await uploadVoomImageToKukuOrFallback(file, postId, onProgress);
      mediaType = 'image';
    }
  }

  const nowMs = Date.now();
  const expiresAtMs = kind === 'story' ? nowMs + VOOM_STORY_TTL_MS : 0;
  const authorName = sanitizeNickname(authorProfile.nickname) || 'ゲスト';
  const effectiveOwner = isEffectiveOwner(authorProfile.isOwner, authorProfile.ownerEpoch);
  const clampedDuration = Math.max(0, Math.min(36000, Math.round(mediaDurationSec || 0)));
  const ownerStyle = isValidOwnerStyle(authorProfile.ownerStyle)
    ? authorProfile.ownerStyle
    : DEFAULT_OWNER_STYLE;
  const ownerTitle =
    sanitizeOwnerTitle(authorProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE;

  const client = requireSupabase();
  const { error } = await client.from('voom_posts').insert({
    post_id: postId,
    scope: 'global',
    kind,
    media_type: mediaType,
    author_id: authorProfile.userId,
    author_name: authorName,
    author_avatar_url: authorProfile.avatarUrl.slice(0, 180000),
    author_is_owner: effectiveOwner,
    author_is_vip: Boolean(authorProfile.isVip),
    author_owner_style: ownerStyle,
    author_owner_title: ownerTitle,
    author_owner_epoch: CURRENT_OWNER_EPOCH,
    caption: cleanCaption,
    image_url: imageUrl,
    video_url: videoUrl,
    media_duration_sec: clampedDuration,
    likes: {},
    comment_count: 0,
    expires_at_ms: expiresAtMs,
    created_at_ms: nowMs,
    updated_at_ms: nowMs,
  });
  if (error) throwSupabaseError(error, 'VOOM投稿作成');

  return {
    postId,
    kind,
    mediaType,
    authorId: authorProfile.userId,
    authorName,
    authorAvatarUrl: authorProfile.avatarUrl.slice(0, 180000),
    authorIsOwner: effectiveOwner,
    authorIsVip: Boolean(authorProfile.isVip),
    authorOwnerStyle: ownerStyle,
    authorOwnerTitle: ownerTitle,
    authorOwnerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    caption: cleanCaption,
    imageUrl,
    videoUrl,
    mediaDurationSec: clampedDuration,
    likes: {},
    commentCount: 0,
    expiresAtMs,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function subscribeToVoomPosts(onPosts: (posts: VoomPost[]) => void): () => void {
  return subscribeSupabaseQuery({
    channelName: 'voom_posts',
    table: 'voom_posts',
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('voom_posts')
        .select('*')
        .order('created_at_ms', { ascending: false })
        .limit(60);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map(mapVoomPostRow)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    onData: onPosts,
    onError: (err) => console.warn('VOOM posts sync warning:', err.message),
  });
}

const purgedStoryIdsInSession = new Set<string>();

export async function purgeExpiredVoomStories(
  posts: ReadonlyArray<VoomPost>,
  nowMs: number = Date.now()
): Promise<number> {
  const expired = posts.filter(
    (p) => isVoomPostExpired(p, nowMs) && !purgedStoryIdsInSession.has(p.postId)
  );
  if (expired.length === 0) return 0;

  const client = requireSupabase();
  let deleted = 0;
  await Promise.all(
    expired.slice(0, 10).map(async (story) => {
      purgedStoryIdsInSession.add(story.postId);
      try {
        await client.from('voom_posts').delete().eq('post_id', story.postId);
        deleted += 1;
      } catch {
        purgedStoryIdsInSession.delete(story.postId);
      }
    })
  );
  return deleted;
}

export async function toggleVoomPostLike(
  postId: string,
  currentLikes: Record<string, string>,
  userId: string
): Promise<void> {
  const nextLikes = toggleVoomLikeMap(currentLikes, userId);
  const client = requireSupabase();
  const { error } = await client
    .from('voom_posts')
    .update({
      likes: nextLikes,
      updated_at_ms: Date.now(),
    })
    .eq('post_id', postId);
  if (error) throwSupabaseError(error, 'VOOMいいね更新');
}

export async function deleteVoomPost(postId: string, _imageUrl?: string): Promise<void> {
  const cleanId = postId.trim();
  if (!cleanId) return;
  const client = requireSupabase();
  await client.from('voom_comments').delete().eq('post_id', cleanId);
  const { error } = await client.from('voom_posts').delete().eq('post_id', cleanId);
  if (error) throwSupabaseError(error, 'VOOM削除');
}

export async function addVoomComment(
  postId: string,
  authorProfile: ChatUserProfile,
  text: string
): Promise<void> {
  const cleanText = text.trim().slice(0, MAX_VOOM_COMMENT_LENGTH);
  if (!cleanText) return;
  const commentId = generateRandomId('vcmt');
  const nowMs = Date.now();
  const effectiveOwner = isEffectiveOwner(authorProfile.isOwner, authorProfile.ownerEpoch);
  const client = requireSupabase();

  const { error } = await client.from('voom_comments').insert({
    comment_id: commentId,
    post_id: postId,
    author_id: authorProfile.userId,
    author_name: sanitizeNickname(authorProfile.nickname) || 'ゲスト',
    author_avatar_url: authorProfile.avatarUrl.slice(0, 180000),
    author_is_owner: effectiveOwner,
    author_is_vip: Boolean(authorProfile.isVip),
    author_owner_style: isValidOwnerStyle(authorProfile.ownerStyle)
      ? authorProfile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    author_owner_title:
      sanitizeOwnerTitle(authorProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    author_owner_epoch: CURRENT_OWNER_EPOCH,
    text: cleanText,
    created_at_ms: nowMs,
  });
  if (error) throwSupabaseError(error, 'VOOMコメント送信');

  const { count } = await client
    .from('voom_comments')
    .select('*', { count: 'exact', head: true })
    .eq('post_id', postId);
  if (typeof count === 'number') {
    await client
      .from('voom_posts')
      .update({ comment_count: count, updated_at_ms: Date.now() })
      .eq('post_id', postId);
  }
}

export function subscribeToVoomComments(
  postId: string,
  onComments: (comments: VoomComment[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `voom_comments_${postId}`,
    table: 'voom_comments',
    filter: `post_id=eq.${postId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('voom_comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at_ms', { ascending: true })
        .limit(60);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map((row) => mapVoomCommentRow(row, postId))
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
    },
    onData: onComments,
    onError: (err) => console.warn('VOOM comments sync warning:', err.message),
  });
}

// ============================================================================
// Owner Server Status Monitoring, Fast Quota Auditing & Account Deletion
// ============================================================================

function fastEstimateDocBytes(value: unknown, depth = 0): number {
  if (value === null || value === undefined) return 4;
  const t = typeof value;
  if (t === 'string') return (value as string).length + 4;
  if (t === 'number') return 8;
  if (t === 'boolean') return 4;
  if (depth >= 4) return 32;
  if (Array.isArray(value)) {
    let total = 8;
    const maxLen = Math.min(value.length, 40);
    for (let i = 0; i < maxLen; i++) {
      total += fastEstimateDocBytes(value[i], depth + 1);
    }
    if (value.length > maxLen) {
      total += (value.length - maxLen) * 24;
    }
    return total;
  }
  if (t === 'object') {
    let total = 16;
    const entries = Object.entries(value as Record<string, unknown>);
    const maxEntries = Math.min(entries.length, 45);
    for (let i = 0; i < maxEntries; i++) {
      const [k, v] = entries[i];
      total += k.length + 4 + fastEstimateDocBytes(v, depth + 1);
    }
    return total;
  }
  return 16;
}

export async function fetchOwnerServerSnapshot(params: {
  knownRooms: ReadonlyArray<RoomSummary>;
  activeRoomId?: string | null;
  knownUsers?: ReadonlyArray<ChatUserProfile>;
}): Promise<ServerStatusSummary> {
  const startedAtMs =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const { knownRooms } = params;
  const client = requireSupabase();

  const safeHeadCount = async (table: string): Promise<number> => {
    try {
      const { count } = await client
        .from(table)
        .select('*', { count: 'exact', head: true });
      return typeof count === 'number' ? count : 0;
    } catch {
      return 0;
    }
  };

  const [
    usersCount,
    voomCount,
    stickersCount,
    requestsCount,
    bansCount,
    roomsCount,
    messagesCount,
    usersRes,
    roomsRes,
    msgsRes,
    voomRes,
    stickersRes,
    reqRes,
    banRes,
  ] = await Promise.all([
    safeHeadCount('users'),
    safeHeadCount('voom_posts'),
    safeHeadCount('custom_stickers'),
    safeHeadCount('friend_requests'),
    safeHeadCount('bans'),
    safeHeadCount('rooms'),
    safeHeadCount('messages'),
    client.from('users').select('*').order('updated_at_ms', { ascending: false }).limit(100),
    client.from('rooms').select('*').order('last_message_at_ms', { ascending: false }).limit(40),
    client.from('messages').select('*').order('created_at_ms', { ascending: false }).limit(80),
    client.from('voom_posts').select('*').order('created_at_ms', { ascending: false }).limit(60),
    client.from('custom_stickers').select('*').order('created_at_ms', { ascending: false }).limit(50),
    client.from('friend_requests').select('*').order('created_at_ms', { ascending: false }).limit(50),
    client.from('bans').select('*').order('updated_at_ms', { ascending: false }).limit(50),
  ]);

  const items: ServerResourceItem[] = [];
  let totalBytes = 0;

  const roomNameMap = new Map<string, string>();
  knownRooms.forEach((r) => roomNameMap.set(r.roomId, r.name));

  ((roomsRes.data ?? []) as DbRow[]).forEach((row) => {
    const rid = String(row.room_id ?? '');
    const roomName = (typeof row.name === 'string' && row.name) || roomNameMap.get(rid) || rid;
    roomNameMap.set(rid, roomName);
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    const memberLen = Array.isArray(row.member_ids) ? row.member_ids.length : 0;
    items.push({
      id: rid,
      category: 'room',
      collectionPath: 'rooms',
      title: `${roomName} (${String(row.type ?? 'room')})`,
      subtitle: `参加 ${memberLen}人 / 最終: ${String(row.last_message_text ?? '').slice(0, 32)}`,
      sizeBytes: bytes,
      createdAtMs: Number(row.last_message_at_ms ?? row.updated_at_ms ?? 0) || 0,
    });
  });

  ((msgsRes.data ?? []) as DbRow[]).forEach((row) => {
    const rid = String(row.room_id ?? '');
    const roomName = roomNameMap.get(rid) || rid;
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    const mType = typeof row.type === 'string' ? row.type : 'text';
    const senderName = typeof row.sender_name === 'string' ? row.sender_name : '不明';
    const preview =
      mType === 'image'
        ? '[画像メッセージ]'
        : mType === 'video'
          ? '[動画メッセージ]'
          : mType === 'voice'
            ? `[ボイス ${Number(row.audio_duration_sec ?? 0)}秒]`
            : mType === 'sticker'
              ? `[スタンプ: ${String(row.sticker_id ?? '')}]`
              : String(row.text ?? '').slice(0, 60);
    items.push({
      id: String(row.id ?? ''),
      secondaryId: rid,
      category: 'message',
      collectionPath: `rooms/${rid}/messages`,
      title: `${senderName} (${roomName})`,
      subtitle: preview,
      sizeBytes: bytes,
      createdAtMs: Number(row.created_at_ms ?? 0) || 0,
      imageUrl: typeof row.image_url === 'string' ? row.image_url : undefined,
    });
  });

  ((usersRes.data ?? []) as DbRow[]).forEach((row) => {
    const uid = String(row.user_id ?? '');
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    items.push({
      id: uid,
      category: 'user',
      collectionPath: 'users',
      title: typeof row.nickname === 'string' ? row.nickname : uid,
      subtitle:
        typeof row.status_message === 'string' && row.status_message ? row.status_message : uid,
      sizeBytes: bytes,
      createdAtMs: Number(row.updated_at_ms ?? 0) || 0,
      imageUrl: typeof row.avatar_url === 'string' ? row.avatar_url : undefined,
    });
  });

  ((voomRes.data ?? []) as DbRow[]).forEach((row) => {
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    const kindLabel =
      row.kind === 'story'
        ? '[ストーリー]'
        : row.kind === 'landscape'
          ? '[横動画]'
          : row.kind === 'short'
            ? '[ショート]'
            : '[VOOM投稿]';
    items.push({
      id: String(row.post_id ?? ''),
      category: 'voom',
      collectionPath: 'voomPosts',
      title: `${kindLabel} ${String(row.author_name ?? '')}`,
      subtitle:
        String(row.caption ?? '').slice(0, 60) ||
        (row.video_url ? '(動画投稿)' : '(画像のみ)'),
      sizeBytes: bytes,
      createdAtMs: Number(row.created_at_ms ?? 0) || 0,
      imageUrl: typeof row.image_url === 'string' ? row.image_url : undefined,
    });
  });

  ((stickersRes.data ?? []) as DbRow[]).forEach((row) => {
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    items.push({
      id: String(row.sticker_id ?? ''),
      category: 'sticker',
      collectionPath: 'customStickers',
      title: String(row.label ?? row.sticker_id ?? ''),
      subtitle: `作成者: ${String(row.creator_name ?? '不明')}`,
      sizeBytes: bytes,
      createdAtMs: Number(row.created_at_ms ?? 0) || 0,
      imageUrl: typeof row.image_url === 'string' ? row.image_url : undefined,
    });
  });

  ((reqRes.data ?? []) as DbRow[]).forEach((row) => {
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    items.push({
      id: String(row.request_id ?? ''),
      category: 'request',
      collectionPath: 'friendRequests',
      title: `${String(row.from_nickname ?? '')} → ${String(row.to_nickname ?? '')}`,
      subtitle: `状態: ${String(row.status ?? 'pending')}`,
      sizeBytes: bytes,
      createdAtMs: Number(row.created_at_ms ?? 0) || 0,
    });
  });

  ((banRes.data ?? []) as DbRow[]).forEach((row) => {
    const bytes = fastEstimateDocBytes(row);
    totalBytes += bytes;
    items.push({
      id: String(row.user_id ?? ''),
      category: 'ban',
      collectionPath: 'bans',
      title: `BAN対象: ${String(row.user_id ?? '')}`,
      subtitle: `${String(row.duration_label ?? '')} / ${String(row.reason ?? '理由なし')}`,
      sizeBytes: bytes,
      createdAtMs: Number(row.updated_at_ms ?? 0) || 0,
    });
  });

  items.sort((a, b) => b.sizeBytes - a.sizeBytes || b.createdAtMs - a.createdAtMs);

  const counts = {
    users: usersCount,
    voomPosts: voomCount,
    customStickers: stickersCount,
    friendRequests: requestsCount,
    bans: bansCount,
    rooms: roomsCount,
    sampledMessages: messagesCount,
  };

  const quotaSummary = computeServerQuotaSummary(totalBytes, counts, {
    users: usersRes.data?.length ?? 0,
    voomPosts: voomRes.data?.length ?? 0,
    customStickers: stickersRes.data?.length ?? 0,
  });

  const endedAtMs =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();

  return {
    sampledAtMs: Date.now(),
    elapsedMs: Math.max(1, Math.round(endedAtMs - startedAtMs)),
    counts,
    estimatedTotalBytes: totalBytes,
    estimatedDatabaseBytes: quotaSummary.estimatedDatabaseBytes,
    quotaBytes: quotaSummary.quotaBytes,
    remainingBytes: quotaSummary.remainingBytes,
    remainingPercent: quotaSummary.remainingPercent,
    loadLevel: computeServerLoadLevel(counts, totalBytes),
    items,
  };
}

export async function deleteServerRoomWithMessages(roomId: string): Promise<void> {
  const cleanId = roomId.trim();
  if (!cleanId) return;
  const client = requireSupabase();
  await Promise.all([
    client.from('messages').delete().eq('room_id', cleanId),
    client.from('room_presence').delete().eq('room_id', cleanId),
    client.from('room_typing').delete().eq('room_id', cleanId),
    client.from('room_polls').delete().eq('room_id', cleanId),
    client.from('room_notes').delete().eq('room_id', cleanId),
    client.from('calls').delete().eq('room_id', cleanId),
    client.from('user_rooms').delete().eq('room_id', cleanId),
  ]);
  const { error } = await client.from('rooms').delete().eq('room_id', cleanId);
  if (error) throwSupabaseError(error, 'ルーム削除');
}

export async function deleteUserProfileDoc(userId: string): Promise<void> {
  const cleanId = userId.trim();
  if (!isValidEntityId(cleanId)) return;
  const client = requireSupabase();
  const { error } = await client.from('users').delete().eq('user_id', cleanId);
  if (error) throwSupabaseError(error, 'ユーザー削除');
}

export async function deleteUserAccountCompletely(userId: string): Promise<void> {
  const cleanId = userId.trim();
  if (!isValidEntityId(cleanId)) {
    throw new Error('削除対象のユーザーIDが不正です');
  }
  const client = requireSupabase();
  await Promise.all([
    client.from('friends').delete().eq('owner_id', cleanId),
    client.from('friends').delete().eq('friend_id', cleanId),
    client.from('user_rooms').delete().eq('owner_id', cleanId),
    client.from('scheduled_messages').delete().eq('owner_id', cleanId),
    client.from('push_subscriptions').delete().eq('owner_id', cleanId),
    client.from('room_presence').delete().eq('user_id', cleanId),
    client.from('room_typing').delete().eq('user_id', cleanId),
    client.from('voom_posts').delete().eq('author_id', cleanId),
    client.from('voom_comments').delete().eq('author_id', cleanId),
    client.from('friend_requests').delete().eq('from_user_id', cleanId),
    client.from('friend_requests').delete().eq('to_user_id', cleanId),
    client.from('bans').delete().eq('user_id', cleanId),
  ]);
  const { error } = await client.from('users').delete().eq('user_id', cleanId);
  if (error) throwSupabaseError(error, 'ユーザー完全削除');
  cachedRegisteredUsers = null;
}

export async function purgeTestUsersAndVoomPosts(): Promise<{
  deletedUsers: number;
  deletedPosts: number;
}> {
  const client = requireSupabase();
  const [{ data: usersRows }, { data: voomRows }] = await Promise.all([
    client.from('users').select('user_id, nickname').limit(200),
    client.from('voom_posts').select('post_id, author_name, caption, author_id').limit(200),
  ]);

  const targetUserIds: string[] = [];
  ((usersRows ?? []) as DbRow[]).forEach((row) => {
    const uid = typeof row.user_id === 'string' ? row.user_id : '';
    const nickname = typeof row.nickname === 'string' ? row.nickname : '';
    if (uid && isLikelyTestUserName(nickname)) {
      targetUserIds.push(uid);
    }
  });

  const targetPostIds = ((voomRows ?? []) as DbRow[])
    .filter((row) => {
      const authorName = typeof row.author_name === 'string' ? row.author_name : '';
      const caption = typeof row.caption === 'string' ? row.caption : '';
      const authorId = typeof row.author_id === 'string' ? row.author_id : '';
      return (
        isLikelyTestUserName(authorName) ||
        isLikelyTestVoomCaption(caption) ||
        targetUserIds.includes(authorId)
      );
    })
    .map((row) => String(row.post_id ?? ''))
    .filter(Boolean);

  let deletedUsers = 0;
  let deletedPosts = 0;

  await Promise.all([
    ...targetUserIds.map(async (uid) => {
      try {
        await deleteUserAccountCompletely(uid);
        deletedUsers += 1;
      } catch {
        // Non-fatal
      }
    }),
    ...targetPostIds.map(async (pid) => {
      try {
        await deleteVoomPost(pid);
        deletedPosts += 1;
      } catch {
        // Non-fatal
      }
    }),
  ]);

  cachedRegisteredUsers = null;
  return { deletedUsers, deletedPosts };
}

export async function deleteUsersCompletelyBatch(
  userIds: ReadonlyArray<string>
): Promise<{ deletedCount: number; failedCount: number }> {
  const uniqueIds = Array.from(
    new Set(userIds.map((id) => id.trim()).filter((id) => isValidEntityId(id)))
  );
  let deletedCount = 0;
  let failedCount = 0;
  await Promise.all(
    uniqueIds.map(async (uid) => {
      try {
        await deleteUserAccountCompletely(uid);
        deletedCount += 1;
      } catch {
        failedCount += 1;
      }
    })
  );
  cachedRegisteredUsers = null;
  return { deletedCount, failedCount };
}

export async function deleteServerItemsBatch(params: {
  items: ReadonlyArray<ServerResourceItem>;
  currentOwnerId: string;
}): Promise<{ deletedCount: number; failedCount: number }> {
  let deletedCount = 0;
  let failedCount = 0;
  await Promise.all(
    params.items.map(async (item) => {
      try {
        if (item.category === 'user' && item.id === params.currentOwnerId) {
          failedCount += 1;
          return;
        }
        if (item.category === 'message') {
          const roomId = item.secondaryId || item.collectionPath.split('/')[1] || '';
          if (roomId) {
            await unsendMessage(roomId, item.id);
          }
        } else if (item.category === 'room') {
          await deleteServerRoomWithMessages(item.id);
        } else if (item.category === 'voom') {
          await deleteVoomPost(item.id, item.imageUrl);
        } else if (item.category === 'sticker') {
          await deleteCustomSticker(item.id);
        } else if (item.category === 'request') {
          await cancelFriendRequest(item.id);
        } else if (item.category === 'ban') {
          await unbanUserAccount(item.id);
        } else if (item.category === 'user') {
          await deleteUserAccountCompletely(item.id);
        }
        deletedCount += 1;
      } catch {
        failedCount += 1;
      }
    })
  );
  cachedRegisteredUsers = null;
  return { deletedCount, failedCount };
}
