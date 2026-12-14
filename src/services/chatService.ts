import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  db,
  handleFirestoreError,
  isCustomFirebaseConfig,
  OperationType,
  storage,
} from '../firebase';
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
  VOOM_STORY_TTL_MS,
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

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return Date.now();
}

function buildOwnerProfileFields(profile: ChatUserProfile) {
  const effectiveOwner = isEffectiveOwner(profile.isOwner, profile.ownerEpoch);
  return {
    isOwner: effectiveOwner,
    isVip: Boolean(profile.isVip),
    ownerStyle: isValidOwnerStyle(profile.ownerStyle) ? profile.ownerStyle : DEFAULT_OWNER_STYLE,
    ownerTitle:
      sanitizeOwnerTitle(profile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    ownerEpoch: CURRENT_OWNER_EPOCH,
  };
}

function buildOwnerSenderFields(profile: ChatUserProfile) {
  const effectiveOwner = isEffectiveOwner(profile.isOwner, profile.ownerEpoch);
  return {
    senderIsOwner: effectiveOwner,
    senderIsVip: Boolean(profile.isVip),
    senderOwnerStyle: isValidOwnerStyle(profile.ownerStyle)
      ? profile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    senderOwnerTitle:
      sanitizeOwnerTitle(profile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    senderOwnerEpoch: CURRENT_OWNER_EPOCH,
  };
}

function parseUserProfileDoc(id: string, data: Record<string, unknown>): ChatUserProfile {
  const effectiveOwner = isEffectiveOwner(data.isOwner, data.ownerEpoch);
  return {
    userId: typeof data.userId === 'string' ? data.userId : id,
    nickname: typeof data.nickname === 'string' ? data.nickname : 'ゲスト',
    statusMessage: typeof data.statusMessage === 'string' ? data.statusMessage : '',
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    isOwner: effectiveOwner,
    isVip: data.isVip === true,
    ownerStyle: isValidOwnerStyle(data.ownerStyle) ? data.ownerStyle : DEFAULT_OWNER_STYLE,
    ownerTitle:
      typeof data.ownerTitle === 'string' && data.ownerTitle.trim()
        ? sanitizeOwnerTitle(data.ownerTitle)
        : DEFAULT_OWNER_TITLE,
    ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    updatedAtMs: toMillis(data.updatedAt),
  };
}

const syncedUserProfileIds = new Set<string>();

export async function syncUserProfileToCloud(profile: ChatUserProfile): Promise<void> {
  const path = `users/${profile.userId}`;
  const userRef = doc(db, 'users', profile.userId);
  const ownerFields = buildOwnerProfileFields(profile);
  const sharedFields = {
    nickname: sanitizeNickname(profile.nickname) || 'ゲスト',
    statusMessage: sanitizeStatusMessage(profile.statusMessage),
    avatarUrl: profile.avatarUrl.slice(0, 180000),
    ...ownerFields,
    updatedAt: serverTimestamp(),
  };
  try {
    if (syncedUserProfileIds.has(profile.userId)) {
      try {
        await updateDoc(userRef, sharedFields);
        return;
      } catch (fastErr) {
        const code =
          typeof fastErr === 'object' && fastErr !== null && 'code' in fastErr
            ? String((fastErr as { code?: unknown }).code)
            : '';
        if (code !== 'not-found' && code !== 'permission-denied') {
          throw fastErr;
        }
        syncedUserProfileIds.delete(profile.userId);
      }
    }

    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        userId: profile.userId,
        ...sharedFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, sharedFields);
    }
    syncedUserProfileIds.add(profile.userId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserProfileById(userId: string): Promise<ChatUserProfile | null> {
  const cleanId = userId.trim();
  const path = `users/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'users', cleanId));
    if (!snap.exists()) return null;
    return parseUserProfileDoc(cleanId, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

let cachedRegisteredUsers: { list: ChatUserProfile[]; fetchedAtMs: number } | null = null;
let inFlightUsersFetch: Promise<ChatUserProfile[]> | null = null;

export async function fetchAllRegisteredUsers(params?: {
  limitCount?: number;
  forceRefresh?: boolean;
}): Promise<ChatUserProfile[]> {
  const limitCount = Math.max(10, Math.min(200, params?.limitCount ?? 150));
  const now = Date.now();
  if (
    !params?.forceRefresh &&
    cachedRegisteredUsers &&
    now - cachedRegisteredUsers.fetchedAtMs < 90_000
  ) {
    return cachedRegisteredUsers.list;
  }
  if (inFlightUsersFetch) {
    return inFlightUsersFetch;
  }

  inFlightUsersFetch = (async () => {
    const q = query(
      collection(db, 'users'),
      where('userId', '>=', ''),
      limit(limitCount)
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) => parseUserProfileDoc(d.id, d.data()));
    list.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
    cachedRegisteredUsers = { list, fetchedAtMs: Date.now() };
    return list;
  })().finally(() => {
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
  limitCount: number = 150
): Unsubscribe {
  const path = 'users';
  const q = query(
    collection(db, 'users'),
    where('userId', '>=', ''),
    limit(Math.max(10, Math.min(200, limitCount)))
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => parseUserProfileDoc(d.id, d.data()));
      list.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
      onUsers(list);
    },
    (error) => {
      console.warn('Global user directory sync warning:', path, error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function fetchMultipleUserProfiles(
  userIds: ReadonlyArray<string>
): Promise<Record<string, ChatUserProfile>> {
  const uniqueIds = Array.from(
    new Set(userIds.map((id) => id.trim()).filter((id) => isValidEntityId(id)))
  ).slice(0, 30);
  const result: Record<string, ChatUserProfile> = {};
  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const profile = await fetchUserProfileById(id);
        if (profile) {
          result[id] = profile;
        }
      } catch {
        // Non-fatal skip for unavailable or virtual user profiles
      }
    })
  );
  return result;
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

  const dmRoomId = deriveDmRoomId(myProfile.userId, cleanTargetId);
  const roomRef = doc(db, 'rooms', dmRoomId);

  try {
    const roomSnap = await getDoc(roomRef);
    if (!roomSnap.exists()) {
      await setDoc(roomRef, {
        roomId: dmRoomId,
        type: 'dm',
        name: targetProfile.nickname,
        memberIds: [myProfile.userId, cleanTargetId],
        lastMessageText: '',
        lastMessageAtMs: 0,
        lastSenderId: '',
        pinnedMessageId: '',
        pinnedPreview: '',
        pinnedSenderName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${dmRoomId}`);
  }

  const myFriendPath = `users/${myProfile.userId}/friends/${cleanTargetId}`;
  const targetOwnerFields = buildOwnerProfileFields(targetProfile);
  try {
    const myFriendRef = doc(db, 'users', myProfile.userId, 'friends', cleanTargetId);
    const existingSnap = await getDoc(myFriendRef);
    if (!existingSnap.exists()) {
      await setDoc(myFriendRef, {
        friendId: cleanTargetId,
        ownerId: myProfile.userId,
        nickname: targetProfile.nickname,
        statusMessage: targetProfile.statusMessage,
        avatarUrl: targetProfile.avatarUrl,
        ...targetOwnerFields,
        roomId: dmRoomId,
        addedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(myFriendRef, {
        nickname: targetProfile.nickname,
        statusMessage: targetProfile.statusMessage,
        avatarUrl: targetProfile.avatarUrl,
        ...targetOwnerFields,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, myFriendPath);
  }

  const reverseFriendPath = `users/${cleanTargetId}/friends/${myProfile.userId}`;
  try {
    const reverseRef = doc(db, 'users', cleanTargetId, 'friends', myProfile.userId);
    const revSnap = await getDoc(reverseRef);
    if (!revSnap.exists()) {
      await setDoc(reverseRef, {
        friendId: myProfile.userId,
        ownerId: cleanTargetId,
        nickname: myProfile.nickname,
        statusMessage: myProfile.statusMessage,
        avatarUrl: myProfile.avatarUrl,
        ...buildOwnerProfileFields(myProfile),
        roomId: dmRoomId,
        addedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Reciprocal friend sync failed:', reverseFriendPath, error);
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

  return {
    friendId: cleanTargetId,
    ownerId: myProfile.userId,
    nickname: targetProfile.nickname,
    statusMessage: targetProfile.statusMessage,
    avatarUrl: targetProfile.avatarUrl,
    ...targetOwnerFields,
    roomId: dmRoomId,
    addedAtMs: Date.now(),
  };
}

export function subscribeToFriends(
  userId: string,
  onFriends: (friends: FriendEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/friends`;
  const q = query(
    collection(db, 'users', userId, 'friends'),
    where('ownerId', '==', userId),
    limit(80)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: FriendEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        const effectiveOwner = isEffectiveOwner(data.isOwner, data.ownerEpoch);
        return {
          friendId: typeof data.friendId === 'string' ? data.friendId : d.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : userId,
          nickname: typeof data.nickname === 'string' ? data.nickname : '友達',
          statusMessage: typeof data.statusMessage === 'string' ? data.statusMessage : '',
          avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
          isOwner: effectiveOwner,
          isVip: data.isVip === true,
          ownerStyle: isValidOwnerStyle(data.ownerStyle) ? data.ownerStyle : DEFAULT_OWNER_STYLE,
          ownerTitle:
            typeof data.ownerTitle === 'string' && data.ownerTitle.trim()
              ? sanitizeOwnerTitle(data.ownerTitle)
              : DEFAULT_OWNER_TITLE,
          ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
          roomId: typeof data.roomId === 'string' ? data.roomId : '',
          addedAtMs: toMillis(data.addedAt),
        };
      });
      list.sort((a, b) => b.addedAtMs - a.addedAtMs);
      onFriends(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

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
  const refDoc = doc(db, 'users', ownerId, 'rooms', params.roomId);
  try {
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        ownerId,
        roomId: params.roomId,
        type: params.type,
        name: cleanName,
        memberIds: params.memberIds.slice(0, 30),
        lastMessageText: (params.lastMessageText ?? '').slice(0, 120),
        lastMessageAtMs: params.lastMessageAtMs ?? 0,
        lastSenderId: (params.lastSenderId ?? '').slice(0, 64),
        isPinned: false,
        updatedAt: serverTimestamp(),
      });
    } else if (
      params.lastMessageText !== undefined ||
      params.lastMessageAtMs !== undefined ||
      params.lastSenderId !== undefined
    ) {
      const existingData = snap.data();
      if (existingData.isPinned === undefined) {
        return;
      }
      await updateDoc(refDoc, {
        ...(params.lastMessageText !== undefined
          ? { lastMessageText: params.lastMessageText.slice(0, 120) }
          : {}),
        ...(params.lastMessageAtMs !== undefined
          ? { lastMessageAtMs: params.lastMessageAtMs }
          : {}),
        ...(params.lastSenderId !== undefined
          ? { lastSenderId: params.lastSenderId.slice(0, 64) }
          : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn(`User room index sync skipped for users/${ownerId}/rooms/${params.roomId}:`, error);
  }
}

export async function toggleRoomPinned(
  userId: string,
  roomId: string,
  nextPinned: boolean
): Promise<void> {
  const path = `users/${userId}/rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'rooms', roomId), {
      isPinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToMyRooms(
  userId: string,
  onRooms: (rooms: RoomSummary[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/rooms`;
  const q = query(
    collection(db, 'users', userId, 'rooms'),
    where('ownerId', '==', userId),
    limit(35)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: RoomSummary[] = snapshot.docs.map((d) => parseRoomDoc(d.id, d.data()));
      list.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.lastMessageAtMs - a.lastMessageAtMs;
      });
      onRooms(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

function parseRoomDoc(id: string, data: Record<string, unknown>): RoomSummary {
  const type =
    data.type === 'dm' || data.type === 'group' ? data.type : 'passphrase';
  return {
    roomId: typeof data.roomId === 'string' ? data.roomId : id,
    type,
    name: typeof data.name === 'string' ? data.name : DEFAULT_ROOM_NAME,
    memberIds: Array.isArray(data.memberIds)
      ? data.memberIds.filter((v): v is string => typeof v === 'string')
      : [],
    lastMessageText: typeof data.lastMessageText === 'string' ? data.lastMessageText : '',
    lastMessageAtMs: typeof data.lastMessageAtMs === 'number' ? data.lastMessageAtMs : 0,
    lastSenderId: typeof data.lastSenderId === 'string' ? data.lastSenderId : '',
    pinnedMessageId: typeof data.pinnedMessageId === 'string' ? data.pinnedMessageId : '',
    pinnedPreview: typeof data.pinnedPreview === 'string' ? data.pinnedPreview : '',
    pinnedSenderName: typeof data.pinnedSenderName === 'string' ? data.pinnedSenderName : '',
    isPinned: data.isPinned === true,
    isLocked: data.isLocked === true,
    slowModeSec:
      typeof data.slowModeSec === 'number' && Number.isFinite(data.slowModeSec)
        ? data.slowModeSec
        : 0,
    lockedBy: typeof data.lockedBy === 'string' ? data.lockedBy : '',
  };
}

export async function createGroupRoom(
  myUserId: string,
  groupName: string,
  friendIds: string[]
): Promise<RoomSummary> {
  const roomId = generateRandomId('grp');
  const cleanName = sanitizeRoomName(groupName) || 'グループトーク';
  const members = Array.from(new Set([myUserId, ...friendIds])).slice(0, 30);
  const nowMs = Date.now();
  const path = `rooms/${roomId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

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
  const sig = `${type}:${memberIds.slice().sort().join(',')}`;
  const cached = ensuredRoomSignatureCache.get(roomDocId);
  if (cached && cached.sig === sig && Date.now() - cached.atMs < 5 * 60_000) {
    return Promise.resolve();
  }

  const existingPromise = inFlightEnsureRoom.get(roomDocId);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async () => {
    const path = `rooms/${roomDocId}`;
    const roomRef = doc(db, 'rooms', roomDocId);
    try {
      const snap = await getDoc(roomRef);
      const cleanName = sanitizeRoomName(roomName) || DEFAULT_ROOM_NAME;
      const { nextMemberIds: initialMembers } = mergeRoomParticipantIds(
        [],
        memberIds,
        isValidEntityId,
        type === 'passphrase' ? [AI_FRIEND_USER_ID] : []
      );

      if (!snap.exists()) {
        await setDoc(roomRef, {
          roomId: roomDocId,
          type,
          name: cleanName,
          memberIds: initialMembers,
          lastMessageText: '',
          lastMessageAtMs: 0,
          lastSenderId: '',
          pinnedMessageId: '',
          pinnedPreview: '',
          pinnedSenderName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (memberIds.length > 0) {
        const snapData = snap.data();
        const existingType =
          snapData.type === 'dm' || snapData.type === 'group' ? snapData.type : 'passphrase';
        const existingMembers = Array.isArray(snapData.memberIds)
          ? snapData.memberIds.filter((v): v is string => typeof v === 'string')
          : [];
        const { nextMemberIds, changed } = mergeRoomParticipantIds(
          existingMembers,
          memberIds,
          isValidEntityId,
          existingType === 'passphrase' ? [AI_FRIEND_USER_ID] : []
        );
        if (changed && (existingType === 'passphrase' || existingMembers.length < 2)) {
          await updateDoc(roomRef, {
            memberIds: nextMemberIds,
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (type === 'dm' || type === 'group') {
        await Promise.all(
          initialMembers.slice(0, 30).map((memberId) =>
            upsertUserRoomEntry(memberId, {
              roomId: roomDocId,
              type,
              name: cleanName,
              memberIds: initialMembers,
            })
          )
        );
      }
      ensuredRoomSignatureCache.set(roomDocId, { sig, atMs: Date.now() });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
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
): Unsubscribe {
  const path = `rooms/${roomDocId}`;
  return onSnapshot(
    doc(db, 'rooms', roomDocId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom(parseRoomDoc(snap.id, snap.data()));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToRoomMessages(
  roomDocId: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = `rooms/${roomDocId}/messages`;
  const q = query(
    collection(db, 'rooms', roomDocId, 'messages'),
    where('roomId', '==', roomDocId),
    limit(120)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        const rawReply = data.replyTo;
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

        const rawReactions = data.reactions;
        const reactions: Record<string, string> = {};
        if (rawReactions && typeof rawReactions === 'object') {
          for (const [k, v] of Object.entries(rawReactions as Record<string, unknown>)) {
            if (typeof v === 'string') reactions[k] = v;
          }
        }

        const msgType: ChatMessage['type'] =
          data.type === 'image' ||
          data.type === 'video' ||
          data.type === 'sticker' ||
          data.type === 'voice'
            ? data.type
            : 'text';

        const effectiveSenderOwner = isEffectiveOwner(data.senderIsOwner, data.senderOwnerEpoch);
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          roomId: typeof data.roomId === 'string' ? data.roomId : roomDocId,
          senderId: typeof data.senderId === 'string' ? data.senderId : 'unknown',
          senderName: typeof data.senderName === 'string' ? data.senderName : 'ゲスト',
          senderAvatarUrl:
            typeof data.senderAvatarUrl === 'string' ? data.senderAvatarUrl : '',
          senderIsOwner: effectiveSenderOwner,
          senderIsVip: data.senderIsVip === true,
          senderOwnerStyle: isValidOwnerStyle(data.senderOwnerStyle)
            ? data.senderOwnerStyle
            : DEFAULT_OWNER_STYLE,
          senderOwnerTitle:
            typeof data.senderOwnerTitle === 'string' && data.senderOwnerTitle.trim()
              ? sanitizeOwnerTitle(data.senderOwnerTitle)
              : DEFAULT_OWNER_TITLE,
          senderOwnerEpoch: effectiveSenderOwner ? CURRENT_OWNER_EPOCH : undefined,
          type: msgType,
          text: typeof data.text === 'string' ? data.text : '',
          imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
          videoUrl: typeof data.videoUrl === 'string' ? data.videoUrl : '',
          stickerId: typeof data.stickerId === 'string' ? data.stickerId : '',
          audioUrl: typeof data.audioUrl === 'string' ? data.audioUrl : '',
          audioDurationSec:
            typeof data.audioDurationSec === 'number' && Number.isFinite(data.audioDurationSec)
              ? data.audioDurationSec
              : 0,
          ttlSeconds:
            typeof data.ttlSeconds === 'number' && Number.isFinite(data.ttlSeconds)
              ? data.ttlSeconds
              : 0,
          expireAtMs:
            typeof data.expireAtMs === 'number' && Number.isFinite(data.expireAtMs)
              ? data.expireAtMs
              : 0,
          replyTo,
          reactions,
          readBy: Array.isArray(data.readBy)
            ? data.readBy.filter((v): v is string => typeof v === 'string')
            : [],
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
          editedAtMs:
            typeof data.editedAtMs === 'number' && Number.isFinite(data.editedAtMs)
              ? data.editedAtMs
              : 0,
        };
      });

      items.sort((a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id));
      onMessages(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function countUnreadMessagesOnce(
  roomDocId: string,
  myUserId: string,
  lastReadMs: number
): Promise<number> {
  try {
    const q = query(
      collection(db, 'rooms', roomDocId, 'messages'),
      where('roomId', '==', roomDocId),
      limit(40)
    );
    const snap = await getDocs(q);
    const lightweightMsgs = snap.docs.map((d) => {
      const data = d.data();
      return {
        senderId: typeof data.senderId === 'string' ? data.senderId : 'unknown',
        createdAtMs: toMillis(data.createdAt),
        readBy: Array.isArray(data.readBy)
          ? data.readBy.filter((v): v is string => typeof v === 'string')
          : [],
      };
    });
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
    const roomRef = doc(db, 'rooms', roomDocId);
    await updateDoc(roomRef, {
      lastMessageText: cleanPreview,
      lastMessageAtMs: nowMs,
      lastSenderId,
      updatedAt: serverTimestamp(),
    });

    const snap = await getDoc(roomRef);
    if (!snap.exists()) return;
    const data = snap.data();
    if ((data.type === 'dm' || data.type === 'group') && Array.isArray(data.memberIds)) {
      const members = data.memberIds.filter((v): v is string => typeof v === 'string').slice(0, 30);
      const fallbackName =
        data.type === 'dm'
          ? (lastSenderName || 'トーク')
          : (typeof data.name === 'string' ? data.name : DEFAULT_ROOM_NAME);
      await Promise.all(
        members.map((memberId) =>
          upsertUserRoomEntry(memberId, {
            roomId: roomDocId,
            type: data.type,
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
  try {
    const banSnap = await getDoc(doc(db, 'bans', userId));
    if (banSnap.exists()) {
      const b = banSnap.data();
      const banRec: Pick<UserBanRecord, 'bannedUntilMs' | 'reason'> = {
        bannedUntilMs: typeof b.bannedUntilMs === 'number' ? b.bannedUntilMs : 0,
        reason: typeof b.reason === 'string' ? b.reason : '',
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
      const roomSnap = await getDoc(doc(db, 'rooms', roomDocId));
      if (roomSnap.exists() && roomSnap.data().isLocked === true) {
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
    'passphrase',
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const messageId = generateRandomId('m');
  const path = `rooms/${roomDocId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      id: messageId,
      roomId: roomDocId,
      senderId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields(senderProfile),
      type: 'text',
      text: cleanText,
      imageUrl: '',
      stickerId: '',
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: clampTtl(ttlSeconds),
      expireAtMs: 0,
      replyTo,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
    'passphrase',
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );
  const messageId = generateRandomId('m');
  const path = `rooms/${roomDocId}/messages/${messageId}`;
  const senderName = sanitizeNickname(senderProfile.nickname) || 'オーナー';
  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      id: messageId,
      roomId: roomDocId,
      senderId: senderProfile.userId,
      senderName,
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields({
        ...senderProfile,
        isOwner: true,
        ownerEpoch: CURRENT_OWNER_EPOCH,
      }),
      type: 'text',
      text: formatted,
      imageUrl: '',
      stickerId: '',
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: 0,
      expireAtMs: 0,
      replyTo: null,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateRoomLastMessage(roomDocId, formatted, senderProfile.userId);
    if (pinAnnouncement) {
      await updateDoc(doc(db, 'rooms', roomDocId), {
        pinnedMessageId: messageId,
        pinnedPreview: formatted.replace(/\s+/g, ' ').slice(0, 120),
        pinnedSenderName: senderName.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
    'passphrase',
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const messageId = generateRandomId('m');
  const path = `rooms/${roomDocId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      id: messageId,
      roomId: roomDocId,
      senderId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields(senderProfile),
      type: 'sticker',
      text: '',
      imageUrl: '',
      stickerId: stickerId.slice(0, 64),
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: clampTtl(ttlSeconds),
      expireAtMs: 0,
      replyTo,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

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

let storageUnavailableForSession = !isCustomFirebaseConfig;
let kukuUnavailableForSession = false;

async function uploadImageToStorageOrFallback(
  file: File,
  roomDocId: string,
  messageId: string
): Promise<string> {
  const { blob } = await compressImage(file, 1280, 0.85);

  if (!kukuUnavailableForSession) {
    try {
      const kukuFile = new File([blob], `${messageId}.jpg`, { type: 'image/jpeg' });
      const res = await uploadFileToKuku(kukuFile, {
        expectedKind: 'image',
        maxBytes: MAX_KUKU_IMAGE_BYTES,
      });
      if (res.directUrl && res.directUrl.length <= 2048) {
        return res.directUrl;
      }
    } catch {
      // Fall back cleanly if d.kuku.lu is unavailable in offline/restricted environments
      kukuUnavailableForSession = true;
      window.setTimeout(() => {
        kukuUnavailableForSession = false;
      }, 60_000);
    }
  }

  if (!storageUnavailableForSession) {
    try {
      storage.maxUploadRetryTime = 2000;
      storage.maxOperationRetryTime = 2000;
      const storagePath = `rooms/${roomDocId}/images/${messageId}.jpg`;
      const storageRef = ref(storage, storagePath);

      const uploadPromise = (async () => {
        await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
        return await getDownloadURL(storageRef);
      })();

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timeout')), 2500)
      );

      const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
      if (downloadUrl && downloadUrl.length <= 350000) {
        return downloadUrl;
      }
    } catch {
      storageUnavailableForSession = true;
    }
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

async function uploadAudioToStorageOrFallback(
  blob: Blob,
  roomDocId: string,
  messageId: string
): Promise<string> {
  if (!storageUnavailableForSession) {
    try {
      storage.maxUploadRetryTime = 2000;
      storage.maxOperationRetryTime = 2000;
      const storagePath = `rooms/${roomDocId}/voice/${messageId}.webm`;
      const storageRef = ref(storage, storagePath);

      const uploadPromise = (async () => {
        await uploadBytes(storageRef, blob, { contentType: blob.type || 'audio/webm' });
        return await getDownloadURL(storageRef);
      })();

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timeout')), 2500)
      );

      const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
      if (downloadUrl && downloadUrl.length <= 350000) {
        return downloadUrl;
      }
    } catch {
      storageUnavailableForSession = true;
    }
  }

  const dataUrl = await blobToDataUrl(blob);
  if (dataUrl.length > 345000) {
    throw new Error('音声メッセージが長すぎます（30秒以内で録音してください）');
  }
  return dataUrl;
}

export async function sendImageMessage(params: {
  roomDocId: string;
  roomName: string;
  senderProfile: ChatUserProfile;
  file: File;
  replyTo?: ReplyRef | null;
  ttlSeconds?: number;
}): Promise<void> {
  const { roomDocId, roomName, senderProfile, file, replyTo = null, ttlSeconds = 0 } = params;

  await assertUserCanSendInRoom(
    senderProfile.userId,
    roomDocId,
    isEffectiveOwner(senderProfile.isOwner, senderProfile.ownerEpoch)
  );

  await ensureRoomExists(
    roomDocId,
    roomName,
    'passphrase',
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const messageId = generateRandomId('m');
  const imageUrl = await uploadImageToStorageOrFallback(file, roomDocId, messageId);
  const path = `rooms/${roomDocId}/messages/${messageId}`;

  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      id: messageId,
      roomId: roomDocId,
      senderId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields(senderProfile),
      type: 'image',
      text: '',
      imageUrl,
      videoUrl: '',
      stickerId: '',
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: clampTtl(ttlSeconds),
      expireAtMs: 0,
      replyTo,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
    'passphrase',
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const messageId = generateRandomId('m');
  const path = `rooms/${roomDocId}/messages/${messageId}`;

  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      id: messageId,
      roomId: roomDocId,
      senderId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields(senderProfile),
      type: 'video',
      text: '',
      imageUrl: '',
      videoUrl: resolvedVideoUrl.slice(0, 2048),
      stickerId: '',
      audioUrl: '',
      audioDurationSec: 0,
      ttlSeconds: clampTtl(ttlSeconds),
      expireAtMs: 0,
      replyTo,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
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
    'passphrase',
    senderProfile.userId !== AI_FRIEND_USER_ID ? [senderProfile.userId] : []
  );

  const messageId = generateRandomId('m');
  const audioUrl = await uploadAudioToStorageOrFallback(audioBlob, roomDocId, messageId);
  const safeDuration = Math.max(1, Math.min(600, Math.round(durationSec || 1)));
  const path = `rooms/${roomDocId}/messages/${messageId}`;

  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      id: messageId,
      roomId: roomDocId,
      senderId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields(senderProfile),
      type: 'voice',
      text: '',
      imageUrl: '',
      stickerId: '',
      audioUrl,
      audioDurationSec: safeDuration,
      ttlSeconds: clampTtl(ttlSeconds),
      expireAtMs: 0,
      replyTo,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markMessagesAsRead(
  roomDocId: string,
  messageIds: string[],
  myUserId: string
): Promise<void> {
  if (!messageIds.length || !myUserId) return;

  await Promise.all(
    messageIds.map(async (messageId) => {
      const path = `rooms/${roomDocId}/messages/${messageId}`;
      try {
        const msgRef = doc(db, 'rooms', roomDocId, 'messages', messageId);
        const snap = await getDoc(msgRef);
        if (!snap.exists()) return;
        const data = snap.data();
        const currentReadBy = data.readBy;
        if (
          Array.isArray(currentReadBy) &&
          (currentReadBy.includes(myUserId) || currentReadBy.length >= MAX_READ_BY_COUNT)
        ) {
          return;
        }
        // Skip strict update on pre-schema legacy docs lacking ttlSeconds
        if (data.ttlSeconds === undefined) {
          return;
        }
        const ttlSec = typeof data.ttlSeconds === 'number' ? data.ttlSeconds : 0;
        const currentExpire = typeof data.expireAtMs === 'number' ? data.expireAtMs : 0;
        const nextExpire =
          ttlSec > 0 && currentExpire === 0
            ? Date.now() + ttlSec * 1000
            : currentExpire;

        await updateDoc(msgRef, {
          readBy: arrayUnion(myUserId),
          ...(nextExpire !== currentExpire ? { expireAtMs: nextExpire } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn(`Non-fatal markMessagesAsRead failure at ${path}:`, error);
      }
    })
  );
}

export async function deleteExpiredMessage(
  roomDocId: string,
  messageId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomDocId, 'messages', messageId));
  } catch {
    // Non-fatal if already deleted by peer
  }
}

export async function toggleMessageReaction(
  roomDocId: string,
  messageId: string,
  currentReactions: Record<string, string>,
  userId: string,
  emoji: string
): Promise<void> {
  const path = `rooms/${roomDocId}/messages/${messageId}`;
  const nextReactions = toggleReactionMap(currentReactions, userId, emoji);
  if (Object.keys(nextReactions).length > 30) return;

  try {
    await updateDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pinMessageInRoom(
  roomDocId: string,
  message: ChatMessage
): Promise<void> {
  const path = `rooms/${roomDocId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId), {
      pinnedMessageId: message.id,
      pinnedPreview: getMessagePreviewText(message).slice(0, 120),
      pinnedSenderName: message.senderName.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unpinMessageInRoom(roomDocId: string): Promise<void> {
  const path = `rooms/${roomDocId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId), {
      pinnedMessageId: '',
      pinnedPreview: '',
      pinnedSenderName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unsendMessage(
  roomDocId: string,
  messageId: string,
  imageUrl?: string
): Promise<void> {
  const path = `rooms/${roomDocId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomDocId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  if (imageUrl && imageUrl.startsWith('https://firebasestorage.googleapis.com')) {
    try {
      const storageRef = ref(storage, `rooms/${roomDocId}/images/${messageId}.jpg`);
      await deleteObject(storageRef);
    } catch {
      // Ignore storage cleanup errors
    }
  }
}

export async function createScheduledMessage(params: {
  ownerId: string;
  roomId: string;
  roomName: string;
  text: string;
  ttlSeconds?: number;
  sendAtMs: number;
}): Promise<ScheduledMessage> {
  const scheduleId = generateRandomId('sch');
  const cleanText = params.text.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH);
  const cleanRoomName = sanitizeRoomName(params.roomName) || DEFAULT_ROOM_NAME;
  const ttlSeconds = clampTtl(params.ttlSeconds ?? 0);
  const path = `users/${params.ownerId}/scheduled/${scheduleId}`;
  try {
    await setDoc(doc(db, 'users', params.ownerId, 'scheduled', scheduleId), {
      scheduleId,
      ownerId: params.ownerId,
      roomId: params.roomId,
      roomName: cleanRoomName,
      text: cleanText,
      ttlSeconds,
      sendAtMs: params.sendAtMs,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: scheduleId,
    ownerId: params.ownerId,
    roomId: params.roomId,
    roomName: cleanRoomName,
    text: cleanText,
    ttlSeconds,
    sendAtMs: params.sendAtMs,
    createdAtMs: Date.now(),
  };
}

export function subscribeToScheduledMessages(
  userId: string,
  onScheduled: (list: ScheduledMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', userId, 'scheduled'),
    where('ownerId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ScheduledMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: typeof data.scheduleId === 'string' ? data.scheduleId : d.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : userId,
          roomId: typeof data.roomId === 'string' ? data.roomId : '',
          roomName: typeof data.roomName === 'string' ? data.roomName : DEFAULT_ROOM_NAME,
          text: typeof data.text === 'string' ? data.text : '',
          ttlSeconds: typeof data.ttlSeconds === 'number' ? data.ttlSeconds : 0,
          sendAtMs: typeof data.sendAtMs === 'number' ? data.sendAtMs : Date.now(),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => a.sendAtMs - b.sendAtMs);
      onScheduled(list);
    },
    (err) => {
      console.warn('Scheduled messages sync warning:', err);
    }
  );
}

export async function deleteScheduledMessage(
  userId: string,
  scheduleId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', userId, 'scheduled', scheduleId));
  } catch {
    // Non-fatal if already dispatched/cancelled
  }
}

export async function setTypingStatus(
  roomDocId: string,
  userId: string,
  nickname: string,
  isTyping: boolean
): Promise<void> {
  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'typing', userId), {
      userId,
      roomId: roomDocId,
      nickname: sanitizeNickname(nickname) || 'ゲスト',
      isTyping,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal typing status failure
  }
}

export function subscribeToTyping(
  roomDocId: string,
  myUserId: string,
  onTypingNames: (names: string[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomDocId, 'typing'),
    where('roomId', '==', roomDocId),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const activeNames = snap.docs
        .map((d) => d.data())
        .filter((d) => {
          if (d.userId === myUserId || d.isTyping !== true) return false;
          const updatedMs = toMillis(d.updatedAt);
          return now - updatedMs < 8000;
        })
        .map((d) => (typeof d.nickname === 'string' ? d.nickname : '相手'));
      onTypingNames(activeNames);
    },
    () => {
      onTypingNames([]);
    }
  );
}

// --- Room Polls (投票・アンケート) ---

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
  const pollId = generateRandomId('poll');
  const path = `rooms/${roomDocId}/polls/${pollId}`;
  const creatorName = sanitizeNickname(creatorProfile.nickname) || 'ゲスト';

  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'polls', pollId), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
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
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function subscribeToRoomPolls(
  roomDocId: string,
  onPolls: (polls: RoomPoll[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomDocId, 'polls'),
    where('roomId', '==', roomDocId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RoomPoll[] = snap.docs.map((d) => {
        const data = d.data();
        const rawVotes = data.votes;
        const votes: Record<string, string> = {};
        if (rawVotes && typeof rawVotes === 'object') {
          for (const [k, v] of Object.entries(rawVotes as Record<string, unknown>)) {
            if (typeof v === 'string') votes[k] = v;
          }
        }
        return {
          pollId: typeof data.pollId === 'string' ? data.pollId : d.id,
          roomId: typeof data.roomId === 'string' ? data.roomId : roomDocId,
          creatorId: typeof data.creatorId === 'string' ? data.creatorId : '',
          creatorName: typeof data.creatorName === 'string' ? data.creatorName : 'ゲスト',
          question: typeof data.question === 'string' ? data.question : '',
          options: Array.isArray(data.options)
            ? data.options.filter((v): v is string => typeof v === 'string')
            : [],
          multiSelect: data.multiSelect === true,
          isAnonymous: data.isAnonymous === true,
          isClosed: data.isClosed === true,
          votes,
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => Number(a.isClosed) - Number(b.isClosed) || b.createdAtMs - a.createdAtMs);
      onPolls(list);
    },
    (err) => {
      console.warn('Polls sync warning:', err);
    }
  );
}

export async function voteOnRoomPoll(
  roomDocId: string,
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

  const path = `rooms/${roomDocId}/polls/${poll.pollId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId, 'polls', poll.pollId), {
      votes: nextVotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function closeRoomPoll(
  roomDocId: string,
  pollId: string,
  isClosed: boolean = true
): Promise<void> {
  const path = `rooms/${roomDocId}/polls/${pollId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId, 'polls', pollId), {
      isClosed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomPoll(roomDocId: string, pollId: string): Promise<void> {
  const path = `rooms/${roomDocId}/polls/${pollId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomDocId, 'polls', pollId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Room Shared Notes & Checklists (ノート / ToDo) ---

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
  const noteId = generateRandomId('note');
  const path = `rooms/${roomDocId}/notes/${noteId}`;
  const authorName = sanitizeNickname(authorProfile.nickname) || 'ゲスト';

  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'notes', noteId), {
      noteId,
      roomId: roomDocId,
      authorId: authorProfile.userId,
      authorName,
      title: cleanTitle,
      body: cleanBody,
      checklist: cleanChecklist,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  return {
    noteId,
    roomId: roomDocId,
    authorId: authorProfile.userId,
    authorName,
    title: cleanTitle,
    body: cleanBody,
    checklist: cleanChecklist,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function subscribeToRoomNotes(
  roomDocId: string,
  onNotes: (notes: RoomNote[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomDocId, 'notes'),
    where('roomId', '==', roomDocId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RoomNote[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          noteId: typeof data.noteId === 'string' ? data.noteId : d.id,
          roomId: typeof data.roomId === 'string' ? data.roomId : roomDocId,
          authorId: typeof data.authorId === 'string' ? data.authorId : '',
          authorName: typeof data.authorName === 'string' ? data.authorName : 'ゲスト',
          title: typeof data.title === 'string' ? data.title : '無題のノート',
          body: typeof data.body === 'string' ? data.body : '',
          checklist: Array.isArray(data.checklist)
            ? data.checklist.filter((v): v is string => typeof v === 'string')
            : [],
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onNotes(list);
    },
    (err) => {
      console.warn('Notes sync warning:', err);
    }
  );
}

export async function toggleRoomNoteChecklistItem(
  roomDocId: string,
  note: RoomNote,
  itemIndex: number
): Promise<void> {
  const nextChecklist = toggleChecklistLineAtIndex(note.checklist, itemIndex);
  const path = `rooms/${roomDocId}/notes/${note.noteId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId, 'notes', note.noteId), {
      checklist: nextChecklist,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomNote(roomDocId: string, noteId: string): Promise<void> {
  const path = `rooms/${roomDocId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomDocId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
    const path = `rooms/${params.roomDocId}/notes/${params.latestNote.noteId}`;
    try {
      await updateDoc(doc(db, 'rooms', params.roomDocId, 'notes', params.latestNote.noteId), {
        checklist: [...params.latestNote.checklist, cleanItem],
        updatedAt: serverTimestamp(),
      });
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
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

// --- Forward Message to Another Room ---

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

  const messageId = generateRandomId('m');
  const path = `rooms/${targetRoomId}/messages/${messageId}`;
  const cleanText =
    sourceMessage.type === 'text'
      ? sourceMessage.text.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH)
      : sourceMessage.text.slice(0, MAX_MESSAGE_TEXT_LENGTH);

  try {
    await setDoc(doc(db, 'rooms', targetRoomId, 'messages', messageId), {
      id: messageId,
      roomId: targetRoomId,
      senderId: senderProfile.userId,
      senderName: sanitizeNickname(senderProfile.nickname) || 'ゲスト',
      senderAvatarUrl: senderProfile.avatarUrl.slice(0, 180000),
      ...buildOwnerSenderFields(senderProfile),
      type: sourceMessage.type,
      text: cleanText,
      imageUrl: sourceMessage.type === 'image' ? sourceMessage.imageUrl.slice(0, 350000) : '',
      videoUrl:
        sourceMessage.type === 'video' ? (sourceMessage.videoUrl || '').slice(0, 2048) : '',
      stickerId: sourceMessage.type === 'sticker' ? sourceMessage.stickerId.slice(0, 64) : '',
      audioUrl: sourceMessage.type === 'voice' ? sourceMessage.audioUrl.slice(0, 350000) : '',
      audioDurationSec:
        sourceMessage.type === 'voice' ? Math.max(0, Math.min(600, sourceMessage.audioDurationSec)) : 0,
      ttlSeconds: 0,
      expireAtMs: 0,
      replyTo: null,
      reactions: {},
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Message Editing & Group Management ---

export async function editTextMessage(
  roomDocId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = newText.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH);
  if (!cleanText) {
    throw new Error('メッセージ内容を入力してください');
  }
  const path = `rooms/${roomDocId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId, 'messages', messageId), {
      text: cleanText,
      editedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameGroupRoom(
  roomDocId: string,
  memberIds: string[],
  newName: string
): Promise<string> {
  const cleanName = sanitizeRoomName(newName) || 'グループトーク';
  const path = `rooms/${roomDocId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId), {
      name: cleanName,
      updatedAt: serverTimestamp(),
    });
    await Promise.all(
      memberIds
        .filter((uid) => Boolean(uid) && uid !== AI_FRIEND_USER_ID)
        .slice(0, 30)
        .map(async (uid) => {
          try {
            await updateDoc(doc(db, 'users', uid, 'rooms', roomDocId), {
              name: cleanName,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Skip missing user room index
          }
        })
    );
    return cleanName;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addMembersToGroupRoom(
  roomDocId: string,
  roomName: string,
  currentMemberIds: string[],
  newMemberIds: string[]
): Promise<string[]> {
  const merged = Array.from(new Set([...currentMemberIds, ...newMemberIds]))
    .filter((uid) => Boolean(uid) && uid !== AI_FRIEND_USER_ID && isValidEntityId(uid))
    .slice(0, 30);
  const path = `rooms/${roomDocId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId), {
      memberIds: merged,
      updatedAt: serverTimestamp(),
    });
    await Promise.all(
      merged.map(async (uid) => {
        const userRoomRef = doc(db, 'users', uid, 'rooms', roomDocId);
        const existingSnap = await getDoc(userRoomRef).catch(() => null);
        if (!existingSnap || !existingSnap.exists()) {
          await upsertUserRoomEntry(uid, {
            roomId: roomDocId,
            type: 'group',
            name: roomName,
            memberIds: merged,
            lastMessageText: `${roomName}に参加しました`,
            lastMessageAtMs: Date.now(),
          });
        } else {
          try {
            await updateDoc(userRoomRef, {
              memberIds: merged,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal index sync
          }
        }
      })
    );
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Web Push Subscriptions (Firestore + /api/push/send) ---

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
  const path = `users/${userId}/pushSubscriptions/${subId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'pushSubscriptions', subId), {
      subId,
      ownerId: userId,
      endpoint: sub.endpoint.slice(0, 2048),
      p256dh: sub.keys.p256dh.slice(0, 512),
      auth: sub.keys.auth.slice(0, 256),
      platform: platform.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, subId };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('saveUserPushSubscription warning:', path, msg);
    return { ok: false, subId: '', error: msg };
  }
}

export async function fetchUserPushSubscriptions(
  userId: string
): Promise<SavedPushSubscriptionDoc[]> {
  if (!userId || userId === AI_FRIEND_USER_ID) return [];
  try {
    const q = query(
      collection(db, 'users', userId, 'pushSubscriptions'),
      where('ownerId', '==', userId),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d): SavedPushSubscriptionDoc | null => {
        const data = d.data();
        const endpoint = typeof data.endpoint === 'string' ? data.endpoint : '';
        const p256dh = typeof data.p256dh === 'string' ? data.p256dh : '';
        const auth = typeof data.auth === 'string' ? data.auth : '';
        if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
        return {
          subId: typeof data.subId === 'string' ? data.subId : d.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : userId,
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
    await deleteDoc(doc(db, 'users', userId, 'pushSubscriptions', subId));
  } catch {
    // Non-fatal cleanup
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
    const roomSnap = await getDoc(doc(db, 'rooms', params.roomDocId));
    if (!roomSnap.exists()) return;
    const data = roomSnap.data();
    const roomType: 'passphrase' | 'dm' | 'group' =
      data.type === 'dm' || data.type === 'group' ? data.type : 'passphrase';
    const rawMembers = Array.isArray(data.memberIds)
      ? data.memberIds.filter((v): v is string => typeof v === 'string')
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

    const title =
      roomType === 'dm'
        ? params.senderName
        : `${sanitizeRoomName(typeof data.name === 'string' ? data.name : params.roomName) || DEFAULT_ROOM_NAME} (${params.senderName})`;

    const result = await sendPushToSubscriptions({
      subscriptions: allSubs.map(({ endpoint, expirationTime, keys }) => ({
        endpoint,
        expirationTime,
        keys,
      })),
      title,
      body: params.body.slice(0, 140),
      roomId: params.roomDocId,
      roomName:
        roomType === 'dm'
          ? params.senderName
          : sanitizeRoomName(typeof data.name === 'string' ? data.name : params.roomName),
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
    // Web Push dispatch is best-effort and must never fail message send
  }
}

// --- Room Moderation (Lock / Slow Mode), Presence, Timed BANs & Server Custom Stickers ---

export async function updateRoomModerationSettings(params: {
  roomDocId: string;
  roomName: string;
  isLocked?: boolean;
  slowModeSec?: number;
  lockedBy?: string;
}): Promise<void> {
  const { roomDocId, roomName, isLocked, slowModeSec, lockedBy } = params;
  await ensureRoomExists(roomDocId, roomName);
  const path = `rooms/${roomDocId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomDocId), {
      ...(typeof isLocked === 'boolean' ? { isLocked } : {}),
      ...(typeof slowModeSec === 'number'
        ? { slowModeSec: Math.max(0, Math.min(600, Math.round(slowModeSec))) }
        : {}),
      ...(typeof lockedBy === 'string' ? { lockedBy: lockedBy.slice(0, 64) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
    await ensureRoomExists(roomDocId, roomName, 'passphrase', [profile.userId]);
    const ownerFields = buildOwnerProfileFields(profile);
    await setDoc(doc(db, 'rooms', roomDocId, 'presence', profile.userId), {
      userId: profile.userId,
      roomId: roomDocId,
      nickname: sanitizeNickname(profile.nickname) || 'ゲスト',
      avatarUrl: profile.avatarUrl.slice(0, 180000),
      isOwner: ownerFields.isOwner,
      isVip: ownerFields.isVip,
      ownerStyle: ownerFields.ownerStyle,
      ownerTitle: ownerFields.ownerTitle,
      ownerEpoch: ownerFields.ownerEpoch,
      lastActiveAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Presence heartbeat is non-fatal
  }
}

export async function removeRoomPresence(roomDocId: string, userId: string): Promise<void> {
  if (!roomDocId || !isValidEntityId(userId) || userId === AI_FRIEND_USER_ID) return;
  try {
    await deleteDoc(doc(db, 'rooms', roomDocId, 'presence', userId));
  } catch {
    // Non-fatal cleanup
  }
}

export function subscribeToRoomPresence(
  roomDocId: string,
  onPresence: (entries: RoomPresenceEntry[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomDocId, 'presence'),
    where('roomId', '==', roomDocId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RoomPresenceEntry[] = snap.docs.map((d) => {
        const data = d.data();
        const effectiveOwner = isEffectiveOwner(data.isOwner, data.ownerEpoch);
        return {
          userId: typeof data.userId === 'string' ? data.userId : d.id,
          roomId: typeof data.roomId === 'string' ? data.roomId : roomDocId,
          nickname: typeof data.nickname === 'string' ? data.nickname : 'ゲスト',
          avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
          isOwner: effectiveOwner,
          isVip: data.isVip === true,
          ownerStyle: isValidOwnerStyle(data.ownerStyle) ? data.ownerStyle : DEFAULT_OWNER_STYLE,
          ownerTitle:
            typeof data.ownerTitle === 'string' && data.ownerTitle.trim()
              ? sanitizeOwnerTitle(data.ownerTitle)
              : DEFAULT_OWNER_TITLE,
          ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
          lastActiveAtMs:
            typeof data.lastActiveAtMs === 'number' && Number.isFinite(data.lastActiveAtMs)
              ? data.lastActiveAtMs
              : toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.lastActiveAtMs - a.lastActiveAtMs);
      onPresence(list);
    },
    (err) => {
      console.warn('Room presence sync warning:', err);
    }
  );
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
  const path = `bans/${cleanTarget}`;
  const banRef = doc(db, 'bans', cleanTarget);
  const payload = {
    bannedUntilMs: params.bannedUntilMs <= 0 ? 0 : Math.floor(params.bannedUntilMs),
    durationLabel: (params.durationLabel.trim() || '一時制限').slice(0, 40),
    reason: params.reason.trim().slice(0, 160),
    bannedBy: params.actorProfile.userId,
    bannedByName: sanitizeNickname(params.actorProfile.nickname) || 'オーナー',
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(banRef);
    if (!existing.exists()) {
      await setDoc(banRef, {
        userId: cleanTarget,
        scope: 'global',
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(banRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unbanUserAccount(targetUserId: string): Promise<void> {
  const cleanTarget = targetUserId.trim();
  if (!isValidEntityId(cleanTarget)) return;
  const path = `bans/${cleanTarget}`;
  try {
    await deleteDoc(doc(db, 'bans', cleanTarget));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function parseUserBanDoc(id: string, data: Record<string, unknown>): UserBanRecord {
  return {
    userId: typeof data.userId === 'string' ? data.userId : id,
    bannedUntilMs:
      typeof data.bannedUntilMs === 'number' && Number.isFinite(data.bannedUntilMs)
        ? data.bannedUntilMs
        : 0,
    durationLabel: typeof data.durationLabel === 'string' ? data.durationLabel : '一時制限',
    reason: typeof data.reason === 'string' ? data.reason : '',
    bannedBy: typeof data.bannedBy === 'string' ? data.bannedBy : '',
    bannedByName: typeof data.bannedByName === 'string' ? data.bannedByName : 'オーナー',
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function subscribeToUserBan(
  userId: string,
  onBan: (ban: UserBanRecord | null) => void
): Unsubscribe {
  if (!userId || !isValidEntityId(userId) || userId === AI_FRIEND_USER_ID) {
    onBan(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'bans', userId),
    (snap) => {
      if (!snap.exists()) {
        onBan(null);
        return;
      }
      onBan(parseUserBanDoc(snap.id, snap.data()));
    },
    (err) => {
      console.warn('User ban sync warning:', err);
    }
  );
}

export function subscribeToAllBans(onBans: (bans: UserBanRecord[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'bans'),
    where('scope', '==', 'global'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => parseUserBanDoc(d.id, d.data()));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onBans(list);
    },
    (err) => {
      console.warn('All bans sync warning:', err);
    }
  );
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
  if (!storageUnavailableForSession) {
    try {
      storage.maxUploadRetryTime = 2000;
      storage.maxOperationRetryTime = 2000;
      const ext = mimeType === 'image/png' ? 'png' : 'webp';
      const storageRef = ref(storage, `customStickers/${stickerId}.${ext}`);
      const uploadPromise = (async () => {
        await uploadBytes(storageRef, blob, { contentType: mimeType });
        return await getDownloadURL(storageRef);
      })();
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timeout')), 2500)
      );
      const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
      if (downloadUrl && downloadUrl.startsWith('https://') && downloadUrl.length <= 350000) {
        imageUrl = downloadUrl;
      }
    } catch {
      storageUnavailableForSession = true;
    }
  }

  const nowMs = Date.now();
  const creatorName = sanitizeNickname(params.creatorProfile.nickname) || 'ゲスト';
  const path = `customStickers/${stickerId}`;
  try {
    await setDoc(doc(db, 'customStickers', stickerId), {
      stickerId,
      scope: 'global',
      label: cleanLabel,
      keywords,
      imageUrl,
      creatorId: params.creatorProfile.userId,
      creatorName,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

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

function parseCustomStickerDoc(id: string, data: Record<string, unknown>): CustomStickerEntry | null {
  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl : '';
  if (!imageUrl) return null;
  return {
    stickerId: typeof data.stickerId === 'string' ? data.stickerId : id,
    label: typeof data.label === 'string' && data.label.trim() ? data.label : 'スタンプ',
    keywords: Array.isArray(data.keywords)
      ? data.keywords.filter((v): v is string => typeof v === 'string').slice(0, 8)
      : [],
    imageUrl,
    creatorId: typeof data.creatorId === 'string' ? data.creatorId : '',
    creatorName: typeof data.creatorName === 'string' ? data.creatorName : 'ゲスト',
    createdAtMs:
      typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
        ? data.createdAtMs
        : toMillis(data.createdAt),
  };
}

export function subscribeToCustomStickers(
  onStickers: (stickers: CustomStickerEntry[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'customStickers'),
    where('scope', '==', 'global'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => parseCustomStickerDoc(d.id, d.data()))
        .filter((s): s is CustomStickerEntry => s !== null);
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onStickers(list);
    },
    (err) => {
      console.warn('Custom stickers sync warning:', err);
    }
  );
}

export async function fetchCustomStickerById(
  stickerId: string
): Promise<CustomStickerEntry | null> {
  const cleanId = stickerId.trim();
  if (!isValidEntityId(cleanId)) return null;
  try {
    const snap = await getDoc(doc(db, 'customStickers', cleanId));
    if (!snap.exists()) return null;
    return parseCustomStickerDoc(snap.id, snap.data());
  } catch {
    return null;
  }
}

export async function deleteCustomSticker(
  stickerId: string,
  imageUrl?: string
): Promise<void> {
  const cleanId = stickerId.trim();
  if (!isValidEntityId(cleanId)) return;
  const path = `customStickers/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'customStickers', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  if (imageUrl && imageUrl.startsWith('https://firebasestorage.googleapis.com')) {
    for (const ext of ['webp', 'png'] as const) {
      try {
        await deleteObject(ref(storage, `customStickers/${cleanId}.${ext}`));
      } catch {
        // Ignore storage cleanup errors
      }
    }
  }
}

// ============================================================================
// Friend Request & Approval Workflow (vs. Owner Approval-Free Instant Add)
// ============================================================================

function parseFriendRequestDoc(
  id: string,
  data: Record<string, unknown>
): FriendRequestEntry {
  const status =
    data.status === 'accepted' || data.status === 'declined' ? data.status : 'pending';
  return {
    requestId: typeof data.requestId === 'string' ? data.requestId : id,
    fromUserId: typeof data.fromUserId === 'string' ? data.fromUserId : '',
    fromNickname: typeof data.fromNickname === 'string' ? data.fromNickname : 'ゲスト',
    fromStatusMessage: typeof data.fromStatusMessage === 'string' ? data.fromStatusMessage : '',
    fromAvatarUrl: typeof data.fromAvatarUrl === 'string' ? data.fromAvatarUrl : '',
    fromIsOwner: data.fromIsOwner === true,
    fromIsVip: data.fromIsVip === true,
    fromOwnerStyle: isValidOwnerStyle(data.fromOwnerStyle) ? data.fromOwnerStyle : undefined,
    fromOwnerTitle: typeof data.fromOwnerTitle === 'string' ? data.fromOwnerTitle : undefined,
    toUserId: typeof data.toUserId === 'string' ? data.toUserId : '',
    toNickname: typeof data.toNickname === 'string' ? data.toNickname : 'ゲスト',
    toStatusMessage: typeof data.toStatusMessage === 'string' ? data.toStatusMessage : '',
    toAvatarUrl: typeof data.toAvatarUrl === 'string' ? data.toAvatarUrl : '',
    toIsOwner: data.toIsOwner === true,
    toIsVip: data.toIsVip === true,
    toOwnerStyle: isValidOwnerStyle(data.toOwnerStyle) ? data.toOwnerStyle : undefined,
    toOwnerTitle: typeof data.toOwnerTitle === 'string' ? data.toOwnerTitle : undefined,
    roomId: typeof data.roomId === 'string' ? data.roomId : '',
    status,
    createdAtMs:
      typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
        ? data.createdAtMs
        : toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function sendFriendRequest(
  myProfile: ChatUserProfile,
  targetProfile: ChatUserProfile
): Promise<{ status: 'pending' | 'accepted'; request: FriendRequestEntry }> {
  const targetId = targetProfile.userId.trim();
  if (!isValidEntityId(targetId) || targetId === myProfile.userId) {
    throw new Error('有効な相手のユーザーを選択してください');
  }

  await syncUserProfileToCloud(myProfile);

  // Check if the other user already sent a pending request to us -> mutual accept!
  const reverseReqId = deriveFriendRequestId(targetId, myProfile.userId);
  try {
    const reverseSnap = await getDoc(doc(db, 'friendRequests', reverseReqId));
    if (reverseSnap.exists()) {
      const reverseReq = parseFriendRequestDoc(reverseSnap.id, reverseSnap.data());
      if (reverseReq.status === 'pending') {
        await acceptFriendRequest(reverseReq, myProfile);
        return { status: 'accepted', request: { ...reverseReq, status: 'accepted' } };
      }
    }
  } catch {
    // Non-fatal check
  }

  const requestId = deriveFriendRequestId(myProfile.userId, targetId);
  const path = `friendRequests/${requestId}`;
  const reqRef = doc(db, 'friendRequests', requestId);
  const dmRoomId = deriveDmRoomId(myProfile.userId, targetId);
  const nowMs = Date.now();

  const myOwner = isEffectiveOwner(myProfile.isOwner, myProfile.ownerEpoch);
  const targetOwner = isEffectiveOwner(targetProfile.isOwner, targetProfile.ownerEpoch);

  const payload = {
    requestId,
    scope: 'global',
    fromUserId: myProfile.userId,
    fromNickname: sanitizeNickname(myProfile.nickname) || 'ゲスト',
    fromStatusMessage: sanitizeStatusMessage(myProfile.statusMessage),
    fromAvatarUrl: myProfile.avatarUrl.slice(0, 180000),
    fromIsOwner: myOwner,
    fromIsVip: Boolean(myProfile.isVip),
    fromOwnerStyle: isValidOwnerStyle(myProfile.ownerStyle)
      ? myProfile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    fromOwnerTitle:
      sanitizeOwnerTitle(myProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    toUserId: targetId,
    toNickname: sanitizeNickname(targetProfile.nickname) || 'ゲスト',
    toStatusMessage: sanitizeStatusMessage(targetProfile.statusMessage),
    toAvatarUrl: targetProfile.avatarUrl.slice(0, 180000),
    toIsOwner: targetOwner,
    toIsVip: Boolean(targetProfile.isVip),
    toOwnerStyle: isValidOwnerStyle(targetProfile.ownerStyle)
      ? targetProfile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    toOwnerTitle:
      sanitizeOwnerTitle(targetProfile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    roomId: dmRoomId,
    status: 'pending' as const,
    createdAtMs: nowMs,
  };

  try {
    const existingSnap = await getDoc(reqRef);
    if (!existingSnap.exists()) {
      await setDoc(reqRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(reqRef, {
        status: 'pending',
        fromNickname: payload.fromNickname,
        fromStatusMessage: payload.fromStatusMessage,
        fromAvatarUrl: payload.fromAvatarUrl,
        fromIsOwner: payload.fromIsOwner,
        fromIsVip: payload.fromIsVip,
        fromOwnerStyle: payload.fromOwnerStyle,
        fromOwnerTitle: payload.fromOwnerTitle,
        toNickname: payload.toNickname,
        toStatusMessage: payload.toStatusMessage,
        toAvatarUrl: payload.toAvatarUrl,
        toIsOwner: payload.toIsOwner,
        toIsVip: payload.toIsVip,
        toOwnerStyle: payload.toOwnerStyle,
        toOwnerTitle: payload.toOwnerTitle,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return {
    status: 'pending',
    request: {
      ...payload,
      updatedAtMs: nowMs,
    },
  };
}

export async function acceptFriendRequest(
  req: FriendRequestEntry,
  myProfile: ChatUserProfile
): Promise<FriendEntry> {
  const path = `friendRequests/${req.requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', req.requestId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Establish mutual friend links + DM room for both participants
  const partnerId = req.fromUserId === myProfile.userId ? req.toUserId : req.fromUserId;
  return await addFriendById(myProfile, partnerId);
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const cleanId = requestId.trim();
  if (!cleanId) return;
  const path = `friendRequests/${cleanId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', cleanId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const cleanId = requestId.trim();
  if (!cleanId) return;
  const path = `friendRequests/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToIncomingFriendRequests(
  userId: string,
  onRequests: (list: FriendRequestEntry[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'friendRequests'),
    where('toUserId', '==', userId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => parseFriendRequestDoc(d.id, d.data()))
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onRequests(list);
    },
    (err) => {
      console.warn('Incoming friend requests sync warning:', err);
    }
  );
}

export function subscribeToOutgoingFriendRequests(
  userId: string,
  onRequests: (list: FriendRequestEntry[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'friendRequests'),
    where('fromUserId', '==', userId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => parseFriendRequestDoc(d.id, d.data()))
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onRequests(list);
    },
    (err) => {
      console.warn('Outgoing friend requests sync warning:', err);
    }
  );
}

// ============================================================================
// LINE VOOM (Image-Only 24h Stories & Photo/Text Timeline — NO VIDEO)
// ============================================================================

async function uploadVoomImageToStorageOrFallback(
  file: File,
  postId: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('画像ファイルを選択してください');
  }
  const { blob } = await compressImage(file, 1280, 0.85);

  if (!kukuUnavailableForSession) {
    try {
      const kukuFile = new File([blob], `${postId}.jpg`, { type: 'image/jpeg' });
      const res = await uploadFileToKuku(kukuFile, {
        expectedKind: 'image',
        maxBytes: MAX_KUKU_IMAGE_BYTES,
        onProgress,
      });
      if (res.directUrl && res.directUrl.length <= 2048) {
        return res.directUrl;
      }
    } catch {
      kukuUnavailableForSession = true;
      window.setTimeout(() => {
        kukuUnavailableForSession = false;
      }, 60_000);
    }
  }

  if (!storageUnavailableForSession) {
    try {
      storage.maxUploadRetryTime = 2000;
      storage.maxOperationRetryTime = 2000;
      const storageRef = ref(storage, `voomPosts/${postId}.jpg`);
      const uploadPromise = (async () => {
        await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
        return await getDownloadURL(storageRef);
      })();
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timeout')), 2500)
      );
      const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
      if (downloadUrl && downloadUrl.startsWith('https://') && downloadUrl.length <= 350000) {
        return downloadUrl;
      }
    } catch {
      storageUnavailableForSession = true;
    }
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
      imageUrl = await uploadVoomImageToStorageOrFallback(file, postId, onProgress);
      mediaType = 'image';
    }
  }

  const nowMs = Date.now();
  const expiresAtMs = kind === 'story' ? nowMs + VOOM_STORY_TTL_MS : 0;
  const authorName = sanitizeNickname(authorProfile.nickname) || 'ゲスト';
  const effectiveOwner = isEffectiveOwner(authorProfile.isOwner, authorProfile.ownerEpoch);
  const clampedDuration = Math.max(0, Math.min(36000, Math.round(mediaDurationSec || 0)));

  const path = `voomPosts/${postId}`;
  try {
    await setDoc(doc(db, 'voomPosts', postId), {
      postId,
      scope: 'global',
      kind,
      mediaType,
      authorId: authorProfile.userId,
      authorName,
      authorAvatarUrl: authorProfile.avatarUrl.slice(0, 180000),
      authorIsOwner: effectiveOwner,
      authorIsVip: Boolean(authorProfile.isVip),
      authorOwnerStyle: isValidOwnerStyle(authorProfile.ownerStyle)
        ? authorProfile.ownerStyle
        : DEFAULT_OWNER_STYLE,
      authorOwnerTitle:
        sanitizeOwnerTitle(authorProfile.ownerTitle || DEFAULT_OWNER_TITLE) ||
        DEFAULT_OWNER_TITLE,
      authorOwnerEpoch: CURRENT_OWNER_EPOCH,
      caption: cleanCaption,
      imageUrl,
      videoUrl,
      mediaDurationSec: clampedDuration,
      likes: {},
      commentCount: 0,
      expiresAtMs,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    postId,
    kind,
    mediaType,
    authorId: authorProfile.userId,
    authorName,
    authorAvatarUrl: authorProfile.avatarUrl.slice(0, 180000),
    authorIsOwner: effectiveOwner,
    authorIsVip: Boolean(authorProfile.isVip),
    authorOwnerStyle: isValidOwnerStyle(authorProfile.ownerStyle)
      ? authorProfile.ownerStyle
      : DEFAULT_OWNER_STYLE,
    authorOwnerTitle:
      sanitizeOwnerTitle(authorProfile.ownerTitle || DEFAULT_OWNER_TITLE) ||
      DEFAULT_OWNER_TITLE,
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

function parseVoomPostDoc(id: string, data: Record<string, unknown>): VoomPost {
  const rawLikes = data.likes;
  const likes: Record<string, string> = {};
  if (rawLikes && typeof rawLikes === 'object') {
    for (const [k, v] of Object.entries(rawLikes as Record<string, unknown>)) {
      if (typeof v === 'string') likes[k] = v;
    }
  }
  const effectiveOwner = isEffectiveOwner(data.authorIsOwner, data.authorOwnerEpoch);
  const rawKind = data.kind;
  const kind: VoomPostKind =
    rawKind === 'story' ||
    rawKind === 'landscape' ||
    rawKind === 'short'
      ? rawKind
      : 'post';
  const videoUrl = typeof data.videoUrl === 'string' ? data.videoUrl : '';
  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl : '';
  const mediaType: VoomMediaType =
    data.mediaType === 'video' || Boolean(videoUrl)
      ? 'video'
      : data.mediaType === 'image' || Boolean(imageUrl)
        ? 'image'
        : 'none';

  return {
    postId: typeof data.postId === 'string' ? data.postId : id,
    kind,
    mediaType,
    authorId: typeof data.authorId === 'string' ? data.authorId : '',
    authorName: typeof data.authorName === 'string' ? data.authorName : 'ゲスト',
    authorAvatarUrl: typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : '',
    authorIsOwner: effectiveOwner,
    authorIsVip: data.authorIsVip === true,
    authorOwnerStyle: isValidOwnerStyle(data.authorOwnerStyle)
      ? data.authorOwnerStyle
      : DEFAULT_OWNER_STYLE,
    authorOwnerTitle:
      typeof data.authorOwnerTitle === 'string' && data.authorOwnerTitle.trim()
        ? sanitizeOwnerTitle(data.authorOwnerTitle)
        : DEFAULT_OWNER_TITLE,
    authorOwnerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
    caption: typeof data.caption === 'string' ? data.caption : '',
    imageUrl,
    videoUrl,
    mediaDurationSec:
      typeof data.mediaDurationSec === 'number' && Number.isFinite(data.mediaDurationSec)
        ? data.mediaDurationSec
        : 0,
    likes,
    commentCount:
      typeof data.commentCount === 'number' && Number.isFinite(data.commentCount)
        ? data.commentCount
        : 0,
    expiresAtMs:
      typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs)
        ? data.expiresAtMs
        : 0,
    createdAtMs:
      typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
        ? data.createdAtMs
        : toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function subscribeToVoomPosts(onPosts: (posts: VoomPost[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'voomPosts'),
    where('scope', '==', 'global'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => parseVoomPostDoc(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onPosts(list);
    },
    (err) => {
      console.warn('VOOM posts sync warning:', err);
    }
  );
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

  let deleted = 0;
  await Promise.all(
    expired.slice(0, 10).map(async (story) => {
      purgedStoryIdsInSession.add(story.postId);
      try {
        await deleteDoc(doc(db, 'voomPosts', story.postId));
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
  const path = `voomPosts/${postId}`;
  try {
    await updateDoc(doc(db, 'voomPosts', postId), {
      likes: nextLikes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVoomPost(postId: string, imageUrl?: string): Promise<void> {
  const cleanId = postId.trim();
  if (!cleanId) return;
  const path = `voomPosts/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'voomPosts', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  if (imageUrl && imageUrl.startsWith('https://firebasestorage.googleapis.com')) {
    try {
      await deleteObject(ref(storage, `voomPosts/${cleanId}.jpg`));
    } catch {
      // Ignore storage cleanup errors
    }
  }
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
  const path = `voomPosts/${postId}/comments/${commentId}`;
  const effectiveOwner = isEffectiveOwner(authorProfile.isOwner, authorProfile.ownerEpoch);

  try {
    await setDoc(doc(db, 'voomPosts', postId, 'comments', commentId), {
      commentId,
      postId,
      authorId: authorProfile.userId,
      authorName: sanitizeNickname(authorProfile.nickname) || 'ゲスト',
      authorAvatarUrl: authorProfile.avatarUrl.slice(0, 180000),
      authorIsOwner: effectiveOwner,
      authorIsVip: Boolean(authorProfile.isVip),
      authorOwnerStyle: isValidOwnerStyle(authorProfile.ownerStyle)
        ? authorProfile.ownerStyle
        : DEFAULT_OWNER_STYLE,
      authorOwnerTitle:
        sanitizeOwnerTitle(authorProfile.ownerTitle || DEFAULT_OWNER_TITLE) ||
        DEFAULT_OWNER_TITLE,
      authorOwnerEpoch: CURRENT_OWNER_EPOCH,
      text: cleanText,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'voomPosts', postId), {
      commentCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToVoomComments(
  postId: string,
  onComments: (comments: VoomComment[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'voomPosts', postId, 'comments'),
    where('postId', '==', postId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: VoomComment[] = snap.docs
        .map((d) => {
          const data = d.data();
          const effectiveOwner = isEffectiveOwner(data.authorIsOwner, data.authorOwnerEpoch);
          return {
            commentId: typeof data.commentId === 'string' ? data.commentId : d.id,
            postId: typeof data.postId === 'string' ? data.postId : postId,
            authorId: typeof data.authorId === 'string' ? data.authorId : '',
            authorName: typeof data.authorName === 'string' ? data.authorName : 'ゲスト',
            authorAvatarUrl:
              typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : '',
            authorIsOwner: effectiveOwner,
            authorIsVip: data.authorIsVip === true,
            authorOwnerStyle: isValidOwnerStyle(data.authorOwnerStyle)
              ? data.authorOwnerStyle
              : DEFAULT_OWNER_STYLE,
            authorOwnerTitle:
              typeof data.authorOwnerTitle === 'string' ? data.authorOwnerTitle : undefined,
            authorOwnerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
            text: typeof data.text === 'string' ? data.text : '',
            createdAtMs:
              typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
                ? data.createdAtMs
                : toMillis(data.createdAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onComments(list);
    },
    (err) => {
      console.warn('VOOM comments sync warning:', err);
    }
  );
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
  const { knownRooms, activeRoomId, knownUsers = [] } = params;

  const usersQ = query(collection(db, 'users'), where('userId', '>=', ''), limit(100));
  const voomQ = query(collection(db, 'voomPosts'), where('scope', '==', 'global'), limit(60));
  const stickerQ = query(
    collection(db, 'customStickers'),
    where('scope', '==', 'global'),
    limit(50)
  );
  const reqQ = query(
    collection(db, 'friendRequests'),
    where('scope', '==', 'global'),
    limit(50)
  );
  const banQ = query(collection(db, 'bans'), where('scope', '==', 'global'), limit(50));

  const safeCount = async (qRef: ReturnType<typeof query>): Promise<number> => {
    try {
      const snap = await getCountFromServer(qRef);
      return snap.data().count;
    } catch {
      return 0;
    }
  };

  // Discover target rooms immediately from knownRooms + activeRoomId to skip N+1 waterfalls
  const roomIdsSet = new Set<string>(knownRooms.map((r) => r.roomId));
  if (activeRoomId) roomIdsSet.add(activeRoomId);

  const fallbackSampleUsers =
    roomIdsSet.size < 4 ? knownUsers.slice(0, 3).map((u) => u.userId) : [];

  const [
    usersCount,
    voomCount,
    stickersCount,
    requestsCount,
    bansCount,
    usersSnap,
    voomSnap,
    stickersSnap,
    reqSnap,
    banSnap,
    ...extraRoomSnaps
  ] = await Promise.all([
    safeCount(query(collection(db, 'users'), where('userId', '>=', ''))),
    safeCount(query(collection(db, 'voomPosts'), where('scope', '==', 'global'))),
    safeCount(query(collection(db, 'customStickers'), where('scope', '==', 'global'))),
    safeCount(query(collection(db, 'friendRequests'), where('scope', '==', 'global'))),
    safeCount(query(collection(db, 'bans'), where('scope', '==', 'global'))),
    getDocs(usersQ).catch(() => null),
    getDocs(voomQ).catch(() => null),
    getDocs(stickerQ).catch(() => null),
    getDocs(reqQ).catch(() => null),
    getDocs(banQ).catch(() => null),
    ...fallbackSampleUsers.map((uid) =>
      getDocs(
        query(collection(db, 'users', uid, 'rooms'), where('ownerId', '==', uid), limit(12))
      ).catch(() => null)
    ),
  ]);

  extraRoomSnaps.forEach((snap) => {
    snap?.docs.forEach((rd) => {
      const rid = typeof rd.data().roomId === 'string' ? rd.data().roomId : rd.id;
      if (rid) roomIdsSet.add(rid);
    });
  });

  const roomIds = Array.from(roomIdsSet).slice(0, 8);
  let totalSampledMessagesCount = 0;
  const items: ServerResourceItem[] = [];
  let totalBytes = 0;

  // Room messages & counts in one parallel pass
  await Promise.all(
    roomIds.map(async (rid) => {
      try {
        const [roomSnap, msgCount, msgSnap] = await Promise.all([
          getDoc(doc(db, 'rooms', rid)).catch(() => null),
          safeCount(query(collection(db, 'rooms', rid, 'messages'), where('roomId', '==', rid))),
          getDocs(
            query(
              collection(db, 'rooms', rid, 'messages'),
              where('roomId', '==', rid),
              limit(15)
            )
          ).catch(() => null),
        ]);

        const roomData = roomSnap?.exists() ? roomSnap.data() : null;
        const roomName =
          (roomData && typeof roomData.name === 'string' ? roomData.name : '') ||
          knownRooms.find((r) => r.roomId === rid)?.name ||
          rid;

        if (roomData) {
          const rBytes = fastEstimateDocBytes(roomData);
          totalBytes += rBytes;
          items.push({
            id: rid,
            category: 'room',
            collectionPath: 'rooms',
            title: `${roomName} (${String(roomData.type ?? 'room')})`,
            subtitle: `メッセージ ${msgCount}件 / 参加 ${Array.isArray(roomData.memberIds) ? roomData.memberIds.length : 0}人`,
            sizeBytes: rBytes,
            createdAtMs:
              typeof roomData.lastMessageAtMs === 'number' && roomData.lastMessageAtMs > 0
                ? roomData.lastMessageAtMs
                : toMillis(roomData.updatedAt),
          });
        }

        totalSampledMessagesCount += msgCount;
        msgSnap?.docs.forEach((md) => {
          const mdata = md.data();
          const mBytes = fastEstimateDocBytes(mdata);
          totalBytes += mBytes;
          const mType = typeof mdata.type === 'string' ? mdata.type : 'text';
          const senderName = typeof mdata.senderName === 'string' ? mdata.senderName : '不明';
          const preview =
            mType === 'image'
              ? '[画像メッセージ]'
              : mType === 'video'
                ? '[動画メッセージ]'
                : mType === 'voice'
                  ? `[ボイス ${Number(mdata.audioDurationSec ?? 0)}秒]`
                  : mType === 'sticker'
                    ? `[スタンプ: ${String(mdata.stickerId ?? '')}]`
                    : String(mdata.text ?? '').slice(0, 60);
          items.push({
            id: md.id,
            secondaryId: rid,
            category: 'message',
            collectionPath: `rooms/${rid}/messages`,
            title: `${senderName} (${roomName})`,
            subtitle: preview,
            sizeBytes: mBytes,
            createdAtMs: toMillis(mdata.createdAt),
            imageUrl: typeof mdata.imageUrl === 'string' ? mdata.imageUrl : undefined,
          });
        });
      } catch {
        // Non-fatal room inspection error
      }
    })
  );

  // Users
  usersSnap?.docs.forEach((d) => {
    const data = d.data();
    const uid = typeof data.userId === 'string' ? data.userId : d.id;
    const bytes = fastEstimateDocBytes(data);
    totalBytes += bytes;
    items.push({
      id: uid,
      category: 'user',
      collectionPath: 'users',
      title: typeof data.nickname === 'string' ? data.nickname : uid,
      subtitle: typeof data.statusMessage === 'string' && data.statusMessage ? data.statusMessage : uid,
      sizeBytes: bytes,
      createdAtMs: toMillis(data.updatedAt),
      imageUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    });
  });

  // VOOM posts
  voomSnap?.docs.forEach((d) => {
    const data = d.data();
    const bytes = fastEstimateDocBytes(data);
    totalBytes += bytes;
    const kindLabel =
      data.kind === 'story'
        ? '[ストーリー]'
        : data.kind === 'landscape'
          ? '[横動画]'
          : data.kind === 'short'
            ? '[ショート]'
            : '[VOOM投稿]';
    items.push({
      id: d.id,
      category: 'voom',
      collectionPath: 'voomPosts',
      title: `${kindLabel} ${String(data.authorName ?? '')}`,
      subtitle:
        String(data.caption ?? '').slice(0, 60) ||
        (data.videoUrl ? '(動画投稿)' : '(画像のみ)'),
      sizeBytes: bytes,
      createdAtMs:
        typeof data.createdAtMs === 'number' ? data.createdAtMs : toMillis(data.createdAt),
      imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
    });
  });

  // Custom stickers
  stickersSnap?.docs.forEach((d) => {
    const data = d.data();
    const bytes = fastEstimateDocBytes(data);
    totalBytes += bytes;
    items.push({
      id: d.id,
      category: 'sticker',
      collectionPath: 'customStickers',
      title: String(data.label ?? d.id),
      subtitle: `作成者: ${String(data.creatorName ?? '不明')}`,
      sizeBytes: bytes,
      createdAtMs:
        typeof data.createdAtMs === 'number' ? data.createdAtMs : toMillis(data.createdAt),
      imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
    });
  });

  // Friend requests
  reqSnap?.docs.forEach((d) => {
    const data = d.data();
    const bytes = fastEstimateDocBytes(data);
    totalBytes += bytes;
    items.push({
      id: d.id,
      category: 'request',
      collectionPath: 'friendRequests',
      title: `${String(data.fromNickname ?? '')} → ${String(data.toNickname ?? '')}`,
      subtitle: `状態: ${String(data.status ?? 'pending')}`,
      sizeBytes: bytes,
      createdAtMs:
        typeof data.createdAtMs === 'number' ? data.createdAtMs : toMillis(data.createdAt),
    });
  });

  // BANs
  banSnap?.docs.forEach((d) => {
    const data = d.data();
    const bytes = fastEstimateDocBytes(data);
    totalBytes += bytes;
    items.push({
      id: d.id,
      category: 'ban',
      collectionPath: 'bans',
      title: `BAN対象: ${String(data.userId ?? d.id)}`,
      subtitle: `${String(data.durationLabel ?? '')} / ${String(data.reason ?? '理由なし')}`,
      sizeBytes: bytes,
      createdAtMs: toMillis(data.updatedAt),
    });
  });

  items.sort((a, b) => b.sizeBytes - a.sizeBytes || b.createdAtMs - a.createdAtMs);

  const counts = {
    users: usersCount,
    voomPosts: voomCount,
    customStickers: stickersCount,
    friendRequests: requestsCount,
    bans: bansCount,
    rooms: roomIds.length,
    sampledMessages: totalSampledMessagesCount,
  };

  const quotaSummary = computeServerQuotaSummary(totalBytes, counts, {
    users: usersSnap?.docs.length ?? 0,
    voomPosts: voomSnap?.docs.length ?? 0,
    customStickers: stickersSnap?.docs.length ?? 0,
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
  try {
    const msgSnap = await getDocs(
      query(collection(db, 'rooms', cleanId, 'messages'), where('roomId', '==', cleanId), limit(150))
    ).catch(() => null);
    if (msgSnap) {
      await Promise.all(msgSnap.docs.map((m) => deleteDoc(m.ref).catch(() => {})));
    }
    const roomSnap = await getDoc(doc(db, 'rooms', cleanId)).catch(() => null);
    if (roomSnap?.exists()) {
      const mIds = Array.isArray(roomSnap.data().memberIds)
        ? (roomSnap.data().memberIds as unknown[]).filter((v): v is string => typeof v === 'string')
        : [];
      await Promise.all(
        mIds.map((uid) => deleteDoc(doc(db, 'users', uid, 'rooms', cleanId)).catch(() => {}))
      );
    }
    await deleteDoc(doc(db, 'rooms', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${cleanId}`);
  }
}

export async function deleteUserProfileDoc(userId: string): Promise<void> {
  const cleanId = userId.trim();
  if (!isValidEntityId(cleanId)) return;
  try {
    await deleteDoc(doc(db, 'users', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${cleanId}`);
  }
}

export async function deleteUserAccountCompletely(userId: string): Promise<void> {
  const cleanId = userId.trim();
  if (!isValidEntityId(cleanId)) {
    throw new Error('削除対象のユーザーIDが不正です');
  }

  try {
    const [
      friendsSnap,
      roomsSnap,
      scheduledSnap,
      pushSnap,
      voomSnap,
      reqOutSnap,
      reqInSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users', cleanId, 'friends'), limit(120))).catch(() => null),
      getDocs(query(collection(db, 'users', cleanId, 'rooms'), limit(120))).catch(() => null),
      getDocs(query(collection(db, 'users', cleanId, 'scheduled'), limit(120))).catch(() => null),
      getDocs(query(collection(db, 'users', cleanId, 'pushSubscriptions'), limit(60))).catch(
        () => null
      ),
      getDocs(
        query(collection(db, 'voomPosts'), where('authorId', '==', cleanId), limit(60))
      ).catch(() => null),
      getDocs(
        query(collection(db, 'friendRequests'), where('fromUserId', '==', cleanId), limit(60))
      ).catch(() => null),
      getDocs(
        query(collection(db, 'friendRequests'), where('toUserId', '==', cleanId), limit(60))
      ).catch(() => null),
    ]);

    const deleteTasks: Array<Promise<unknown>> = [];
    friendsSnap?.docs.forEach((d) => deleteTasks.push(deleteDoc(d.ref).catch(() => {})));
    roomsSnap?.docs.forEach((d) => {
      deleteTasks.push(deleteDoc(d.ref).catch(() => {}));
      const rid = typeof d.data().roomId === 'string' ? d.data().roomId : d.id;
      if (rid) {
        deleteTasks.push(deleteDoc(doc(db, 'rooms', rid, 'presence', cleanId)).catch(() => {}));
      }
    });
    scheduledSnap?.docs.forEach((d) => deleteTasks.push(deleteDoc(d.ref).catch(() => {})));
    pushSnap?.docs.forEach((d) => deleteTasks.push(deleteDoc(d.ref).catch(() => {})));
    voomSnap?.docs.forEach((d) => deleteTasks.push(deleteDoc(d.ref).catch(() => {})));
    reqOutSnap?.docs.forEach((d) => deleteTasks.push(deleteDoc(d.ref).catch(() => {})));
    reqInSnap?.docs.forEach((d) => deleteTasks.push(deleteDoc(d.ref).catch(() => {})));

    deleteTasks.push(deleteDoc(doc(db, 'bans', cleanId)).catch(() => {}));

    await Promise.all(deleteTasks);
    await deleteDoc(doc(db, 'users', cleanId));
    syncedUserProfileIds.delete(cleanId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${cleanId}`);
  }
}

export async function purgeTestUsersAndVoomPosts(): Promise<{
  deletedUsers: number;
  deletedPosts: number;
}> {
  const [usersSnap, voomSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), where('userId', '>=', ''), limit(150))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'voomPosts'), where('scope', '==', 'global'), limit(120))).catch(
      () => null
    ),
  ]);

  const targetUserIds: string[] = [];
  usersSnap?.docs.forEach((d) => {
    const data = d.data();
    const uid = typeof data.userId === 'string' ? data.userId : d.id;
    const nickname = typeof data.nickname === 'string' ? data.nickname : '';
    if (uid && isLikelyTestUserName(nickname)) {
      targetUserIds.push(uid);
    }
  });

  const targetPostRefs =
    voomSnap?.docs.filter((d) => {
      const data = d.data();
      const authorName = typeof data.authorName === 'string' ? data.authorName : '';
      const caption = typeof data.caption === 'string' ? data.caption : '';
      const authorId = typeof data.authorId === 'string' ? data.authorId : '';
      return (
        isLikelyTestUserName(authorName) ||
        isLikelyTestVoomCaption(caption) ||
        targetUserIds.includes(authorId)
      );
    }) ?? [];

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
    ...targetPostRefs.map(async (docSnap) => {
      try {
        await deleteDoc(docSnap.ref);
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


