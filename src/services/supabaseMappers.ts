import {
  CURRENT_OWNER_EPOCH,
  DEFAULT_OWNER_STYLE,
  DEFAULT_OWNER_TITLE,
  DEFAULT_ROOM_NAME,
  isEffectiveOwner,
  isValidOwnerStyle,
  sanitizeOwnerTitle,
  type CallSession,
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
  type UserBanRecord,
  type VoomComment,
  type VoomMediaType,
  type VoomPost,
  type VoomPostKind,
} from '../utils/chatLogic';

export type DbRow = Record<string, unknown>;

export function toEpochMs(val: unknown, fallbackMs: number = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === 'string' && val.trim()) {
    const asNum = Number(val);
    if (Number.isFinite(asNum) && asNum > 0) return asNum;
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asStringArray(val: unknown, limitCount = 50): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === 'string').slice(0, limitCount);
}

function asStringMap(val: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof v === 'string') out[k] = v;
    }
  }
  return out;
}

export function mapUserProfileRow(row: DbRow): ChatUserProfile {
  const effectiveOwner = isEffectiveOwner(row.is_owner, row.owner_epoch);
  const ownerTitleRaw = asString(row.owner_title).trim();
  return {
    userId: asString(row.user_id),
    nickname: asString(row.nickname, 'ゲスト'),
    statusMessage: asString(row.status_message),
    avatarUrl: asString(row.avatar_url),
    isOwner: effectiveOwner,
    isVip: row.is_vip === true,
    ownerStyle: isValidOwnerStyle(row.owner_style) ? row.owner_style : DEFAULT_OWNER_STYLE,
    ownerTitle: ownerTitleRaw ? sanitizeOwnerTitle(ownerTitleRaw) : DEFAULT_OWNER_TITLE,
    ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    updatedAtMs: toEpochMs(row.updated_at_ms, toEpochMs(row.updated_at, Date.now())),
  };
}

export function mapFriendRow(row: DbRow, fallbackOwnerId = ''): FriendEntry {
  const effectiveOwner = isEffectiveOwner(row.is_owner, row.owner_epoch);
  const ownerTitleRaw = asString(row.owner_title).trim();
  return {
    friendId: asString(row.friend_id),
    ownerId: asString(row.owner_id, fallbackOwnerId),
    nickname: asString(row.nickname, '友達'),
    statusMessage: asString(row.status_message),
    avatarUrl: asString(row.avatar_url),
    isOwner: effectiveOwner,
    isVip: row.is_vip === true,
    ownerStyle: isValidOwnerStyle(row.owner_style) ? row.owner_style : DEFAULT_OWNER_STYLE,
    ownerTitle: ownerTitleRaw ? sanitizeOwnerTitle(ownerTitleRaw) : DEFAULT_OWNER_TITLE,
    ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    roomId: asString(row.room_id),
    addedAtMs: toEpochMs(row.added_at_ms, toEpochMs(row.added_at, Date.now())),
  };
}

export function mapRoomRow(row: DbRow): RoomSummary {
  const type = row.type === 'dm' || row.type === 'group' ? row.type : 'passphrase';
  const slowRaw = Number(row.slow_mode_sec ?? 0);
  return {
    roomId: asString(row.room_id),
    type,
    name: asString(row.name, DEFAULT_ROOM_NAME),
    memberIds: asStringArray(row.member_ids, 40),
    lastMessageText: asString(row.last_message_text),
    lastMessageAtMs: toEpochMs(row.last_message_at_ms, 0),
    lastSenderId: asString(row.last_sender_id),
    pinnedMessageId: asString(row.pinned_message_id),
    pinnedPreview: asString(row.pinned_preview),
    pinnedSenderName: asString(row.pinned_sender_name),
    isPinned: row.is_pinned === true,
    isLocked: row.is_locked === true,
    slowModeSec: Number.isFinite(slowRaw) ? slowRaw : 0,
    lockedBy: asString(row.locked_by),
  };
}

export function mapMessageRow(row: DbRow, fallbackRoomId = ''): ChatMessage {
  const rawReply = row.reply_to as DbRow | null | undefined;
  const replyTo: ReplyRef | null =
    rawReply &&
    typeof rawReply === 'object' &&
    typeof rawReply.messageId === 'string' &&
    typeof rawReply.senderName === 'string'
      ? {
          messageId: rawReply.messageId,
          senderName: rawReply.senderName,
          preview: typeof rawReply.preview === 'string' ? rawReply.preview : '',
        }
      : null;

  const rawType = row.type;
  const msgType: ChatMessage['type'] =
    rawType === 'image' ||
    rawType === 'video' ||
    rawType === 'sticker' ||
    rawType === 'voice'
      ? rawType
      : 'text';

  const effectiveSenderOwner = isEffectiveOwner(row.sender_is_owner, row.sender_owner_epoch);
  const titleRaw = asString(row.sender_owner_title).trim();
  const createdAtMs = toEpochMs(row.created_at_ms, toEpochMs(row.created_at, Date.now()));
  const updatedAtMs = toEpochMs(row.updated_at_ms, toEpochMs(row.updated_at, createdAtMs));

  return {
    id: asString(row.id),
    roomId: asString(row.room_id, fallbackRoomId),
    senderId: asString(row.sender_id, 'unknown'),
    senderName: asString(row.sender_name, 'ゲスト'),
    senderAvatarUrl: asString(row.sender_avatar_url),
    senderIsOwner: effectiveSenderOwner,
    senderIsVip: row.sender_is_vip === true,
    senderOwnerStyle: isValidOwnerStyle(row.sender_owner_style)
      ? row.sender_owner_style
      : DEFAULT_OWNER_STYLE,
    senderOwnerTitle: titleRaw ? sanitizeOwnerTitle(titleRaw) : DEFAULT_OWNER_TITLE,
    senderOwnerEpoch: effectiveSenderOwner ? CURRENT_OWNER_EPOCH : undefined,
    type: msgType,
    text: asString(row.text),
    imageUrl: asString(row.image_url),
    videoUrl: asString(row.video_url),
    stickerId: asString(row.sticker_id),
    audioUrl: asString(row.audio_url),
    audioDurationSec: Number.isFinite(Number(row.audio_duration_sec))
      ? Number(row.audio_duration_sec)
      : 0,
    ttlSeconds: Number.isFinite(Number(row.ttl_seconds)) ? Number(row.ttl_seconds) : 0,
    expireAtMs: toEpochMs(row.expire_at_ms, 0),
    replyTo,
    reactions: asStringMap(row.reactions),
    readBy: asStringArray(row.read_by, 100),
    createdAtMs,
    updatedAtMs,
    editedAtMs: toEpochMs(row.edited_at_ms, 0),
  };
}

export function sortMessagesChronologically(
  list: ReadonlyArray<ChatMessage>
): ChatMessage[] {
  const deduped = new Map<string, ChatMessage>();
  for (const msg of list) {
    if (!msg.id) continue;
    const prev = deduped.get(msg.id);
    if (!prev || msg.updatedAtMs >= prev.updatedAtMs) {
      deduped.set(msg.id, msg);
    }
  }
  return Array.from(deduped.values()).sort(
    (a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id)
  );
}

export function mapScheduledMessageRow(row: DbRow, fallbackOwnerId = ''): ScheduledMessage {
  return {
    id: asString(row.schedule_id),
    ownerId: asString(row.owner_id, fallbackOwnerId),
    roomId: asString(row.room_id),
    roomName: asString(row.room_name, DEFAULT_ROOM_NAME),
    text: asString(row.text),
    ttlSeconds: Number.isFinite(Number(row.ttl_seconds)) ? Number(row.ttl_seconds) : 0,
    sendAtMs: toEpochMs(row.send_at_ms, Date.now()),
    createdAtMs: toEpochMs(row.created_at_ms, toEpochMs(row.created_at, Date.now())),
  };
}

export function mapRoomPresenceRow(row: DbRow, fallbackRoomId = ''): RoomPresenceEntry {
  const effectiveOwner = isEffectiveOwner(row.is_owner, row.owner_epoch);
  const titleRaw = asString(row.owner_title).trim();
  return {
    userId: asString(row.user_id),
    roomId: asString(row.room_id, fallbackRoomId),
    nickname: asString(row.nickname, 'ゲスト'),
    avatarUrl: asString(row.avatar_url),
    isOwner: effectiveOwner,
    isVip: row.is_vip === true,
    ownerStyle: isValidOwnerStyle(row.owner_style) ? row.owner_style : DEFAULT_OWNER_STYLE,
    ownerTitle: titleRaw ? sanitizeOwnerTitle(titleRaw) : DEFAULT_OWNER_TITLE,
    ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    lastActiveAtMs: toEpochMs(row.last_active_at_ms, toEpochMs(row.updated_at, Date.now())),
  };
}

export function mapRoomPollRow(row: DbRow, fallbackRoomId = ''): RoomPoll {
  const createdAtMs = toEpochMs(row.created_at_ms, Date.now());
  return {
    pollId: asString(row.poll_id),
    roomId: asString(row.room_id, fallbackRoomId),
    creatorId: asString(row.creator_id),
    creatorName: asString(row.creator_name, 'ゲスト'),
    question: asString(row.question),
    options: asStringArray(row.options, 10),
    multiSelect: row.multi_select === true,
    isAnonymous: row.is_anonymous === true,
    isClosed: row.is_closed === true,
    votes: asStringMap(row.votes),
    createdAtMs,
    updatedAtMs: toEpochMs(row.updated_at_ms, createdAtMs),
  };
}

export function mapRoomNoteRow(row: DbRow, fallbackRoomId = ''): RoomNote {
  const createdAtMs = toEpochMs(row.created_at_ms, Date.now());
  return {
    noteId: asString(row.note_id),
    roomId: asString(row.room_id, fallbackRoomId),
    authorId: asString(row.author_id),
    authorName: asString(row.author_name, 'ゲスト'),
    title: asString(row.title, '無題のノート'),
    body: asString(row.body),
    checklist: asStringArray(row.checklist, 30),
    createdAtMs,
    updatedAtMs: toEpochMs(row.updated_at_ms, createdAtMs),
  };
}

export function mapUserBanRow(row: DbRow): UserBanRecord {
  const createdAtMs = toEpochMs(row.created_at_ms, Date.now());
  return {
    userId: asString(row.user_id),
    bannedUntilMs: toEpochMs(row.banned_until_ms, 0),
    durationLabel: asString(row.duration_label, '一時制限'),
    reason: asString(row.reason),
    bannedBy: asString(row.banned_by),
    bannedByName: asString(row.banned_by_name, 'オーナー'),
    createdAtMs,
    updatedAtMs: toEpochMs(row.updated_at_ms, createdAtMs),
  };
}

export function mapCustomStickerRow(row: DbRow): CustomStickerEntry | null {
  const imageUrl = asString(row.image_url);
  if (!imageUrl) return null;
  const label = asString(row.label).trim() || 'スタンプ';
  return {
    stickerId: asString(row.sticker_id),
    label,
    keywords: asStringArray(row.keywords, 8),
    imageUrl,
    creatorId: asString(row.creator_id),
    creatorName: asString(row.creator_name, 'ゲスト'),
    createdAtMs: toEpochMs(row.created_at_ms, Date.now()),
  };
}

export function mapFriendRequestRow(row: DbRow): FriendRequestEntry {
  const status =
    row.status === 'accepted' || row.status === 'declined' ? row.status : 'pending';
  const createdAtMs = toEpochMs(row.created_at_ms, Date.now());
  return {
    requestId: asString(row.request_id),
    fromUserId: asString(row.from_user_id),
    fromNickname: asString(row.from_nickname, 'ゲスト'),
    fromStatusMessage: asString(row.from_status_message),
    fromAvatarUrl: asString(row.from_avatar_url),
    fromIsOwner: row.from_is_owner === true,
    fromIsVip: row.from_is_vip === true,
    fromOwnerStyle: isValidOwnerStyle(row.from_owner_style) ? row.from_owner_style : undefined,
    fromOwnerTitle: typeof row.from_owner_title === 'string' ? row.from_owner_title : undefined,
    toUserId: asString(row.to_user_id),
    toNickname: asString(row.to_nickname, 'ゲスト'),
    toStatusMessage: asString(row.to_status_message),
    toAvatarUrl: asString(row.to_avatar_url),
    toIsOwner: row.to_is_owner === true,
    toIsVip: row.to_is_vip === true,
    toOwnerStyle: isValidOwnerStyle(row.to_owner_style) ? row.to_owner_style : undefined,
    toOwnerTitle: typeof row.to_owner_title === 'string' ? row.to_owner_title : undefined,
    roomId: asString(row.room_id),
    status,
    createdAtMs,
    updatedAtMs: toEpochMs(row.updated_at_ms, createdAtMs),
  };
}

export function mapVoomPostRow(row: DbRow): VoomPost {
  const effectiveOwner = isEffectiveOwner(row.author_is_owner, row.author_owner_epoch);
  const rawKind = row.kind;
  const kind: VoomPostKind =
    rawKind === 'story' || rawKind === 'landscape' || rawKind === 'short' ? rawKind : 'post';
  const videoUrl = asString(row.video_url);
  const imageUrl = asString(row.image_url);
  const mediaType: VoomMediaType =
    row.media_type === 'video' || Boolean(videoUrl)
      ? 'video'
      : row.media_type === 'image' || Boolean(imageUrl)
        ? 'image'
        : 'none';
  const titleRaw = asString(row.author_owner_title).trim();
  const createdAtMs = toEpochMs(row.created_at_ms, Date.now());

  return {
    postId: asString(row.post_id),
    kind,
    mediaType,
    authorId: asString(row.author_id),
    authorName: asString(row.author_name, 'ゲスト'),
    authorAvatarUrl: asString(row.author_avatar_url),
    authorIsOwner: effectiveOwner,
    authorIsVip: row.author_is_vip === true,
    authorOwnerStyle: isValidOwnerStyle(row.author_owner_style)
      ? row.author_owner_style
      : DEFAULT_OWNER_STYLE,
    authorOwnerTitle: titleRaw ? sanitizeOwnerTitle(titleRaw) : DEFAULT_OWNER_TITLE,
    authorOwnerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    caption: asString(row.caption),
    imageUrl,
    videoUrl,
    mediaDurationSec: Number.isFinite(Number(row.media_duration_sec))
      ? Number(row.media_duration_sec)
      : 0,
    likes: asStringMap(row.likes),
    commentCount: Number.isFinite(Number(row.comment_count)) ? Number(row.comment_count) : 0,
    expiresAtMs: toEpochMs(row.expires_at_ms, 0),
    createdAtMs,
    updatedAtMs: toEpochMs(row.updated_at_ms, createdAtMs),
  };
}

export function mapVoomCommentRow(row: DbRow, fallbackPostId = ''): VoomComment {
  const effectiveOwner = isEffectiveOwner(row.author_is_owner, row.author_owner_epoch);
  return {
    commentId: asString(row.comment_id),
    postId: asString(row.post_id, fallbackPostId),
    authorId: asString(row.author_id),
    authorName: asString(row.author_name, 'ゲスト'),
    authorAvatarUrl: asString(row.author_avatar_url),
    authorIsOwner: effectiveOwner,
    authorIsVip: row.author_is_vip === true,
    authorOwnerStyle: isValidOwnerStyle(row.author_owner_style)
      ? row.author_owner_style
      : DEFAULT_OWNER_STYLE,
    authorOwnerTitle: typeof row.author_owner_title === 'string' ? row.author_owner_title : undefined,
    authorOwnerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    text: asString(row.text),
    createdAtMs: toEpochMs(row.created_at_ms, Date.now()),
  };
}

export function mapCallSessionRow(row: DbRow, fallbackRoomId = ''): CallSession {
  const status =
    row.status === 'connected' || row.status === 'ended' || row.status === 'declined'
      ? row.status
      : 'ringing';
  const callType = row.call_type === 'video' ? 'video' : 'audio';
  const createdAtMs = toEpochMs(row.created_at_ms, Date.now());
  return {
    callId: asString(row.call_id),
    roomId: asString(row.room_id, fallbackRoomId),
    callerId: asString(row.caller_id),
    callerName: asString(row.caller_name, '相手'),
    calleeId: asString(row.callee_id),
    callType,
    status,
    offerSdp: asString(row.offer_sdp),
    answerSdp: asString(row.answer_sdp),
    createdAtMs,
    updatedAtMs: toEpochMs(row.updated_at_ms, createdAtMs),
  };
}
