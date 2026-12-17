import { useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  Crown,
  Globe,
  Link2,
  MessageCircle,
  Pencil,
  QrCode,
  Search,
  Star,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { fetchUserProfileById } from '../services/chatService';
import {
  AI_FRIEND_PROFILE,
  AI_FRIEND_USER_ID,
  buildInviteShareUrl,
  collectDiscoveredUsers,
  deriveDmRoomId,
  filterDirectoryUsers,
  formatRelativeActiveTime,
  isValidEntityId,
  MAX_NICKNAME_LENGTH,
  type ChatUserProfile,
  type DirectoryRoleFilter,
  type DiscoveredUserEntry,
  type FriendEntry,
  type FriendRequestEntry,
  type RoomSummary,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { OwnerBadgeChip, OwnerIdChip, OwnerName, VipBadgeChip } from './OwnerBadge';

interface FriendsTabProps {
  profile: ChatUserProfile;
  friends: FriendEntry[];
  allUsers?: ChatUserProfile[];
  rooms?: RoomSummary[];
  incomingRequests?: FriendRequestEntry[];
  outgoingRequests?: FriendRequestEntry[];
  favoriteFriendIds?: string[];
  friendAliases?: Record<string, string>;
  viewerIsOwner?: boolean;
  canViewUserIds?: boolean;
  showInlineUserIds?: boolean;
  onOpenOwnerConsole?: () => void;
  onAddFriend: (targetUserId: string) => Promise<void>;
  onSendFriendRequest?: (targetUser: DiscoveredUserEntry) => Promise<void>;
  onAcceptFriendRequest?: (req: FriendRequestEntry) => Promise<void>;
  onDeclineFriendRequest?: (req: FriendRequestEntry) => Promise<void>;
  onCancelFriendRequest?: (req: FriendRequestEntry) => Promise<void>;
  onOpenFriendDm: (friend: FriendEntry) => void;
  onOpenDirectDm?: (targetUserId: string, nicknameHint?: string) => void;
  onToggleFavoriteFriend?: (friendId: string) => void;
  onSaveFriendAlias?: (friendId: string, alias: string) => void;
  onOpenKeepMemo?: () => void;
  onOpenQrModal: () => void;
}

type SelectedProfileTarget = {
  userId: string;
  nickname: string;
  statusMessage: string;
  avatarUrl: string;
  isOwner: boolean;
  isVip: boolean;
  ownerStyle?: ChatUserProfile['ownerStyle'];
  ownerTitle?: string;
  isFriend: boolean;
  friendEntry?: FriendEntry;
  directoryEntry?: DiscoveredUserEntry;
  lastSeenAtMs?: number;
};

export function FriendsTab({
  profile,
  friends,
  allUsers = [],
  rooms = [],
  incomingRequests = [],
  outgoingRequests = [],
  favoriteFriendIds = [],
  friendAliases = {},
  viewerIsOwner = false,
  canViewUserIds,
  showInlineUserIds = true,
  onOpenOwnerConsole,
  onAddFriend,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onCancelFriendRequest,
  onOpenFriendDm,
  onOpenDirectDm,
  onToggleFavoriteFriend,
  onSaveFriendAlias,
  onOpenKeepMemo,
  onOpenQrModal,
}: FriendsTabProps) {
  const [directoryTab, setDirectoryTab] = useState<'friends' | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<DirectoryRoleFilter>('all');
  const [friendIdInput, setFriendIdInput] = useState('');
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [addingUserId, setAddingUserId] = useState<string | null>(null);
  const [handlingRequestId, setHandlingRequestId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedType, setCopiedType] = useState<'id' | 'link' | 'friendId' | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<SelectedProfileTarget | null>(null);
  const [aliasInput, setAliasInput] = useState('');

  const effectiveCanViewIds = canViewUserIds ?? viewerIsOwner;

  const inviteUrl = buildInviteShareUrl(
    window.location.origin,
    window.location.pathname,
    profile.userId
  );

  const friendMap = useMemo(() => {
    const map = new Map<string, FriendEntry>();
    for (const f of friends) {
      map.set(f.friendId, f);
    }
    return map;
  }, [friends]);

  const friendIdSet = useMemo(() => new Set(friends.map((f) => f.friendId)), [friends]);

  const outgoingByTargetMap = useMemo(() => {
    const map = new Map<string, FriendRequestEntry>();
    for (const req of outgoingRequests) {
      map.set(req.toUserId, req);
    }
    return map;
  }, [outgoingRequests]);

  const incomingBySenderMap = useMemo(() => {
    const map = new Map<string, FriendRequestEntry>();
    for (const req of incomingRequests) {
      map.set(req.fromUserId, req);
    }
    return map;
  }, [incomingRequests]);

  const allMemberEntries = useMemo(() => {
    const list = collectDiscoveredUsers({
      selfProfile: profile,
      friends,
      rooms,
      recentAccounts: [],
      allUsers,
    });
    return list.filter((u) => u.userId !== profile.userId && u.userId !== AI_FRIEND_USER_ID);
  }, [allUsers, friends, profile, rooms]);

  const filteredDirectory = useMemo(
    () =>
      filterDirectoryUsers({
        users: allMemberEntries,
        query: friendSearchQuery,
        roleFilter,
        friendIds: friendIdSet,
        canViewUserIds: effectiveCanViewIds,
      }),
    [allMemberEntries, effectiveCanViewIds, friendIdSet, friendSearchQuery, roleFilter]
  );

  // When typing a username search in "友達" subtab, also surface matching non-friend registered members!
  const directorySearchMatches = useMemo(() => {
    if (!friendSearchQuery.trim()) return [];
    return filterDirectoryUsers({
      users: allMemberEntries,
      query: friendSearchQuery,
      roleFilter: 'not_friend',
      friendIds: friendIdSet,
      canViewUserIds: effectiveCanViewIds,
    });
  }, [allMemberEntries, effectiveCanViewIds, friendIdSet, friendSearchQuery]);

  const handleCopy = async (value: string, type: 'id' | 'link' | 'friendId') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setError('クリップボードへのコピーに失敗しました');
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = friendIdInput.trim();
    if (!clean) {
      setError('友達のユーザーIDまたはユーザー名を入力してください');
      return;
    }
    setError('');
    setSuccessMsg('');
    setIsAdding(true);
    try {
      if (viewerIsOwner) {
        await onAddFriend(clean);
        setFriendIdInput('');
        setSuccessMsg('オーナー特権で承認なしに友達へ追加しました');
      } else {
        let matched = allMemberEntries.find(
          (u) => u.userId === clean || u.nickname.toLowerCase() === clean.toLowerCase()
        );
        if (!matched && isValidEntityId(clean)) {
          const fetched = await fetchUserProfileById(clean).catch(() => null);
          if (fetched && fetched.userId !== profile.userId) {
            matched = {
              userId: fetched.userId,
              nickname: fetched.nickname,
              avatarUrl: fetched.avatarUrl,
              statusMessage: fetched.statusMessage,
              source: 'directory',
              isOwner: Boolean(fetched.isOwner),
              isVip: Boolean(fetched.isVip),
              ownerStyle: fetched.ownerStyle,
              ownerTitle: fetched.ownerTitle,
              roomIds: [],
              lastSeenAtMs: fetched.updatedAtMs ?? 0,
            };
          }
        }
        if (!matched) {
          setError('登録ユーザーが見つかりません（下の名前検索からも申請できます）');
          return;
        }
        if (onSendFriendRequest) {
          await onSendFriendRequest(matched);
          setFriendIdInput('');
          setSuccessMsg(`${matched.nickname} さんにフレンド申請を送信しました`);
        } else {
          await onAddFriend(matched.userId);
          setFriendIdInput('');
          setSuccessMsg('友達を追加しました');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作に失敗しました');
    } finally {
      setIsAdding(false);
    }
  };

  const handleDirectoryAction = async (entry: DiscoveredUserEntry) => {
    setAddingUserId(entry.userId);
    setError('');
    setSuccessMsg('');
    try {
      if (viewerIsOwner) {
        await onAddFriend(entry.userId);
        if (selectedProfile && selectedProfile.userId === entry.userId) {
          setSelectedProfile({ ...selectedProfile, isFriend: true });
        }
      } else if (incomingBySenderMap.has(entry.userId) && onAcceptFriendRequest) {
        const req = incomingBySenderMap.get(entry.userId)!;
        await onAcceptFriendRequest(req);
        if (selectedProfile && selectedProfile.userId === entry.userId) {
          setSelectedProfile({ ...selectedProfile, isFriend: true });
        }
      } else if (outgoingByTargetMap.has(entry.userId) && onCancelFriendRequest) {
        const req = outgoingByTargetMap.get(entry.userId)!;
        await onCancelFriendRequest(req);
      } else if (onSendFriendRequest) {
        await onSendFriendRequest(entry);
      } else {
        await onAddFriend(entry.userId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '友達処理に失敗しました');
    } finally {
      setAddingUserId(null);
    }
  };

  const handleRequestRespond = async (
    req: FriendRequestEntry,
    action: 'accept' | 'decline'
  ) => {
    setHandlingRequestId(req.requestId);
    setError('');
    try {
      if (action === 'accept' && onAcceptFriendRequest) {
        await onAcceptFriendRequest(req);
      } else if (action === 'decline' && onDeclineFriendRequest) {
        await onDeclineFriendRequest(req);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '申請処理に失敗しました');
    } finally {
      setHandlingRequestId(null);
    }
  };

  const openFriendProfile = (friend: FriendEntry) => {
    setSelectedProfile({
      userId: friend.friendId,
      nickname: friend.nickname,
      statusMessage: friend.statusMessage,
      avatarUrl: friend.avatarUrl,
      isOwner: Boolean(friend.isOwner),
      isVip: Boolean(friend.isVip),
      ownerStyle: friend.ownerStyle,
      ownerTitle: friend.ownerTitle,
      isFriend: true,
      friendEntry: friend,
    });
    setAliasInput(friendAliases[friend.friendId] ?? '');
  };

  const openDirectoryProfile = (entry: DiscoveredUserEntry) => {
    const existingFriend = friendMap.get(entry.userId);
    setSelectedProfile({
      userId: entry.userId,
      nickname: entry.nickname,
      statusMessage: entry.statusMessage,
      avatarUrl: entry.avatarUrl,
      isOwner: entry.isOwner,
      isVip: entry.isVip,
      ownerStyle: entry.ownerStyle,
      ownerTitle: entry.ownerTitle,
      isFriend: Boolean(existingFriend),
      friendEntry: existingFriend,
      directoryEntry: entry,
      lastSeenAtMs: entry.lastSeenAtMs,
    });
    setAliasInput(friendAliases[entry.userId] ?? '');
  };

  const filteredFriends = useMemo(() => {
    const q = friendSearchQuery.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => {
      const alias = friendAliases[f.friendId] || '';
      return (
        f.nickname.toLowerCase().includes(q) ||
        alias.toLowerCase().includes(q) ||
        f.statusMessage.toLowerCase().includes(q) ||
        (effectiveCanViewIds && f.friendId.toLowerCase().includes(q))
      );
    });
  }, [effectiveCanViewIds, friendAliases, friendSearchQuery, friends]);

  const favoriteFriends = useMemo(
    () => filteredFriends.filter((f) => favoriteFriendIds.includes(f.friendId)),
    [favoriteFriendIds, filteredFriends]
  );

  const regularFriends = useMemo(
    () => filteredFriends.filter((f) => !favoriteFriendIds.includes(f.friendId)),
    [favoriteFriendIds, filteredFriends]
  );

  const renderFriendRow = (friend: FriendEntry) => {
    const displayName = friendAliases[friend.friendId] || friend.nickname;
    const isFav = favoriteFriendIds.includes(friend.friendId);

    return (
      <div
        key={friend.friendId}
        className="px-4 py-2.5 flex items-center gap-2 hover:bg-slate-50 transition-colors"
      >
        <button
          type="button"
          onClick={() => openFriendProfile(friend)}
          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer py-0.5"
        >
          <Avatar
            name={displayName}
            userId={friend.friendId}
            avatarUrl={friend.avatarUrl}
            size="lg"
            isOwner={friend.isOwner}
            isVip={friend.isVip}
            ownerStyle={friend.ownerStyle}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <OwnerName
                name={displayName}
                isOwner={friend.isOwner}
                isVip={friend.isVip}
                ownerStyle={friend.ownerStyle}
                ownerTitle={friend.ownerTitle}
                compactBadge
                className="text-[15px] font-semibold text-slate-900"
              />
              {friendAliases[friend.friendId] && (
                <span className="text-[10px] text-slate-400 truncate shrink-0">
                  ({friend.nickname})
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {friend.statusMessage || 'ステータスメッセージ未設定'}
            </p>
            {effectiveCanViewIds && showInlineUserIds && (
              <div className="mt-1">
                <OwnerIdChip userId={friend.friendId} compact interactive={false} />
              </div>
            )}
          </div>
        </button>

        {onToggleFavoriteFriend && (
          <button
            type="button"
            onClick={() => onToggleFavoriteFriend(friend.friendId)}
            aria-label={isFav ? `${displayName}をお気に入りから外す` : `${displayName}をお気に入りに追加`}
            aria-pressed={isFav}
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isFav
                ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                : 'text-slate-300 hover:text-amber-500 hover:bg-slate-100'
            }`}
          >
            <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400' : ''}`} aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenFriendDm(friend)}
          aria-label={`${displayName}とトークを開く`}
          className="min-h-[36px] px-3 rounded-xl bg-[#06C755]/12 hover:bg-[#06C755] text-[#059642] hover:text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          トーク
        </button>
      </div>
    );
  };

  const renderDirectoryRow = (entry: DiscoveredUserEntry) => {
    const displayName = friendAliases[entry.userId] || entry.nickname;
    const isFriend = friendIdSet.has(entry.userId);
    const outgoingReq = outgoingByTargetMap.get(entry.userId);
    const incomingReq = incomingBySenderMap.get(entry.userId);
    const activeLabel = formatRelativeActiveTime(entry.lastSeenAtMs);

    return (
      <div
        key={entry.userId}
        data-testid={`directory-user-${entry.userId}`}
        className="px-4 py-2.5 flex items-center gap-2 hover:bg-slate-50 transition-colors"
      >
        <button
          type="button"
          onClick={() => openDirectoryProfile(entry)}
          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer py-0.5"
        >
          <Avatar
            name={displayName}
            userId={entry.userId}
            avatarUrl={entry.avatarUrl}
            size="lg"
            isOwner={entry.isOwner}
            isVip={entry.isVip}
            ownerStyle={entry.ownerStyle}
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <OwnerName
                name={displayName}
                isOwner={entry.isOwner}
                isVip={entry.isVip}
                ownerStyle={entry.ownerStyle}
                ownerTitle={entry.ownerTitle}
                compactBadge
                className="text-[15px] font-semibold text-slate-900"
              />
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {entry.statusMessage || 'よろしくお願いします！'} ·{' '}
              <span
                className={
                  activeLabel === 'オンライン' ? 'text-emerald-600 font-semibold' : 'text-slate-400'
                }
              >
                {activeLabel}
              </span>
            </p>
            {effectiveCanViewIds && showInlineUserIds && (
              <div className="mt-1">
                <OwnerIdChip userId={entry.userId} compact interactive={false} />
              </div>
            )}
          </div>
        </button>

        {!isFriend && (
          viewerIsOwner ? (
            <button
              type="button"
              disabled={addingUserId === entry.userId}
              data-testid={`directory-instant-add-${entry.userId}`}
              onClick={() => void handleDirectoryAction(entry)}
              aria-label={`${displayName}を承認なしで即友達に追加`}
              className="min-h-[36px] px-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 disabled:opacity-50 text-amber-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <Crown className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>{addingUserId === entry.userId ? '追加中' : '即追加'}</span>
            </button>
          ) : incomingReq ? (
            <button
              type="button"
              disabled={addingUserId === entry.userId}
              data-testid={`directory-accept-req-${entry.userId}`}
              onClick={() => void handleDirectoryAction(entry)}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>承諾</span>
            </button>
          ) : outgoingReq ? (
            <button
              type="button"
              disabled={addingUserId === entry.userId}
              data-testid={`directory-pending-req-${entry.userId}`}
              onClick={() => void handleDirectoryAction(entry)}
              title="クリックで申請を取り消す"
              className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>申請中</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={addingUserId === entry.userId}
              data-testid={`directory-send-req-${entry.userId}`}
              onClick={() => void handleDirectoryAction(entry)}
              aria-label={`${displayName}にフレンド申請を送る`}
              className="min-h-[36px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
              <span>{addingUserId === entry.userId ? '送信中' : 'フレンド申請'}</span>
            </button>
          )
        )}

        {isFriend ? (
          <button
            type="button"
            onClick={() => {
              const friend = friendMap.get(entry.userId);
              if (friend) {
                onOpenFriendDm(friend);
              } else if (onOpenDirectDm) {
                onOpenDirectDm(entry.userId, entry.nickname);
              }
            }}
            aria-label={`${displayName}とトークを開く`}
            className="min-h-[36px] px-3 rounded-xl bg-[#06C755]/12 hover:bg-[#06C755] text-[#059642] hover:text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            トーク
          </button>
        ) : viewerIsOwner && onOpenDirectDm ? (
          <button
            type="button"
            onClick={() => onOpenDirectDm(entry.userId, entry.nickname)}
            aria-label={`${displayName}とトークを開く`}
            title="直接トークを開く"
            className="w-9 h-9 rounded-xl bg-[#06C755]/12 hover:bg-[#06C755] text-[#059642] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  };

  const myIsOwner = Boolean(profile.isOwner || viewerIsOwner);
  const myIsVip = Boolean(profile.isVip);

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      <header className="h-14 shrink-0 px-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
        <h1 className="text-lg font-bold text-slate-900 tracking-tight">メンバー</h1>
        <div className="flex items-center gap-1.5 shrink-0">
          {viewerIsOwner && onOpenOwnerConsole && (
            <button
              type="button"
              onClick={onOpenOwnerConsole}
              aria-label="オーナーコンソールを開く"
              className="min-h-[36px] px-2.5 rounded-lg bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:opacity-90 text-slate-950 text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>管理</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenQrModal}
            aria-label="マイQRコードを表示"
            className="min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>QRコード</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto chat-scroll divide-y divide-slate-100">
        {/* Incoming Friend Requests Inbox */}
        {incomingRequests.length > 0 && (
          <section
            data-testid="incoming-friend-requests-section"
            className="p-3.5 bg-rose-50/75 space-y-2 border-b border-rose-200/70"
          >
            <p className="text-xs font-extrabold text-rose-800 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>届いたフレンド申請 ({incomingRequests.length}件)</span>
            </p>
            <div className="space-y-2">
              {incomingRequests.map((req) => (
                <div
                  key={req.requestId}
                  data-testid={`incoming-request-row-${req.fromUserId}`}
                  className="bg-white rounded-2xl border border-rose-200 p-2.5 flex items-center gap-2.5 shadow-xs"
                >
                  <Avatar
                    name={req.fromNickname}
                    userId={req.fromUserId}
                    avatarUrl={req.fromAvatarUrl}
                    size="md"
                    isOwner={req.fromIsOwner}
                    isVip={req.fromIsVip}
                    ownerStyle={req.fromOwnerStyle}
                  />
                  <div className="min-w-0 flex-1">
                    <OwnerName
                      name={req.fromNickname}
                      isOwner={req.fromIsOwner}
                      isVip={req.fromIsVip}
                      ownerStyle={req.fromOwnerStyle}
                      ownerTitle={req.fromOwnerTitle}
                      compactBadge
                      className="text-xs font-bold text-slate-900"
                    />
                    <p className="text-[11px] text-slate-500 truncate">
                      {req.fromStatusMessage || 'フレンド申請が届いています'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={handlingRequestId === req.requestId}
                      data-testid={`accept-request-btn-${req.fromUserId}`}
                      onClick={() => void handleRequestRespond(req, 'accept')}
                      className="min-h-[34px] px-2.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                    >
                      承認
                    </button>
                    <button
                      type="button"
                      disabled={handlingRequestId === req.requestId}
                      data-testid={`decline-request-btn-${req.fromUserId}`}
                      onClick={() => void handleRequestRespond(req, 'decline')}
                      className="min-h-[34px] px-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 text-[11px] font-bold cursor-pointer"
                    >
                      拒否
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* My Profile & Invite Actions */}
        <section className="p-4 space-y-3 bg-slate-50/50">
          <div
            className={`rounded-2xl p-3 flex items-center gap-3 transition-all ${
              myIsOwner
                ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950 border border-amber-400/60 shadow-lg text-white'
                : myIsVip
                  ? 'bg-gradient-to-br from-sky-900 via-blue-900 to-indigo-950 border border-sky-400/50 shadow-md text-white'
                  : ''
            }`}
          >
            <Avatar
              name={profile.nickname}
              userId={profile.userId}
              avatarUrl={profile.avatarUrl}
              size="lg"
              isOwner={myIsOwner}
              isVip={myIsVip}
              ownerStyle={profile.ownerStyle}
            />
            <div className="min-w-0 flex-1">
              <OwnerName
                name={profile.nickname}
                isOwner={myIsOwner}
                isVip={myIsVip}
                ownerStyle={profile.ownerStyle}
                ownerTitle={profile.ownerTitle}
                onDarkBg={myIsOwner || myIsVip}
                className="text-[15px] font-bold text-slate-900"
              />
              <p
                className={`text-xs truncate mt-0.5 ${
                  myIsOwner || myIsVip ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                {profile.statusMessage || 'ステータスメッセージ未設定'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">マイユーザーID</span>
              <code className="text-xs font-mono text-slate-800 bg-slate-100 px-2 py-0.5 rounded truncate max-w-[200px]">
                {profile.userId}
              </code>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(profile.userId, 'id')}
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedType === 'id' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                    <span>IDをコピー済</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>IDをコピー</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleCopy(inviteUrl, 'link')}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#06C755]/10 hover:bg-[#06C755]/20 text-xs font-semibold text-[#059642] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>招待URLコピー済</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>招待リンクコピー</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {onOpenKeepMemo && (
            <button
              type="button"
              onClick={onOpenKeepMemo}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#06C755]/50 hover:bg-emerald-50/40 flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#06C755] to-[#0891B2] text-white flex items-center justify-center shrink-0">
                <Bookmark className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900">Keepメモ</p>
                <p className="text-[11px] text-slate-500 truncate">
                  自分専用のメモ・リンク・画像保存トークを開く
                </p>
              </div>
            </button>
          )}
        </section>

        {/* Add Friend Form (Owner = instant without approval / Regular = Request approval) */}
        <section className="p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              {viewerIsOwner ? (
                <Crown className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              ) : (
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{viewerIsOwner ? 'IDで即友達追加（オーナー特権・承認不要）' : 'ID・ユーザー名でフレンド申請'}</span>
            </h2>
          </div>
          <form onSubmit={(e) => void handleAddSubmit(e)} className="flex gap-2">
            <input
              type="text"
              value={friendIdInput}
              onChange={(e) => {
                setFriendIdInput(e.target.value);
                if (error) setError('');
              }}
              placeholder={
                viewerIsOwner
                  ? '相手のユーザーID (例: u_...)'
                  : 'ユーザー名 または ID を入力'
              }
              aria-label="申請または追加する相手"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#06C755] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={isAdding}
              className={`min-h-[44px] px-4 rounded-xl disabled:opacity-50 text-xs font-bold cursor-pointer shrink-0 transition-colors ${
                viewerIsOwner
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  : 'bg-[#06C755] hover:bg-[#05b34c] text-white'
              }`}
            >
              {isAdding ? '処理中' : viewerIsOwner ? '即追加' : '申請'}
            </button>
          </form>

          {error && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
              {error}
            </p>
          )}
          {successMsg && (
            <p role="status" className="mt-2 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg">
              {successMsg}
            </p>
          )}
        </section>

        {/* Global Registered Directory vs Friends */}
        <section>
          <div className="px-4 py-2.5 bg-slate-50/70 space-y-2.5 border-b border-slate-100">
            <div
              role="tablist"
              aria-label="メンバー表示切り替え"
              className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={directoryTab === 'all'}
                data-testid="friends-subtab-all"
                onClick={() => setDirectoryTab('all')}
                className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  directoryTab === 'all'
                    ? 'bg-white text-[#059642] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span>linelike全員 ({allMemberEntries.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={directoryTab === 'friends'}
                data-testid="friends-subtab-friends"
                onClick={() => setDirectoryTab('friends')}
                className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  directoryTab === 'friends'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>友達 ({friends.length})</span>
              </button>
            </div>

            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={friendSearchQuery}
                onChange={(e) => setFriendSearchQuery(e.target.value)}
                data-testid="friends-directory-search-input"
                placeholder={
                  effectiveCanViewIds
                    ? 'ユーザー名・ステータス・u_IDで全員から検索'
                    : 'ユーザー名・ステータスで全員から検索'
                }
                aria-label="登録メンバーを検索"
                className="w-full min-h-[38px] rounded-xl bg-white border border-slate-200 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#06C755]"
              />
            </div>

            {directoryTab === 'all' && (
              <div className="flex items-center gap-1.5 overflow-x-auto chat-scroll pb-0.5">
                {(
                  [
                    { id: 'all', label: 'すべて' },
                    { id: 'online', label: 'オンライン' },
                    { id: 'owner', label: 'オーナー' },
                    { id: 'vip', label: 'VIP' },
                    { id: 'not_friend', label: '未追加' },
                  ] as ReadonlyArray<{ id: DirectoryRoleFilter; label: string }>
                ).map((chip) => {
                  const active = roleFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      data-testid={`directory-role-filter-${chip.id}`}
                      onClick={() => setRoleFilter(chip.id)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {directoryTab === 'friends' ? (
            <>
              {/* AI Friend Card */}
              {(!friendSearchQuery ||
                AI_FRIEND_PROFILE.nickname.toLowerCase().includes(friendSearchQuery.toLowerCase()) ||
                'ai'.includes(friendSearchQuery.toLowerCase())) && (
                <div className="px-4 py-3 bg-gradient-to-r from-emerald-50/60 to-sky-50/60 border-b border-slate-100 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#06C755] to-[#0284C7] text-white flex items-center justify-center shrink-0 shadow-sm font-bold text-lg">
                    ✨
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[15px] font-bold text-slate-900 truncate">
                        {AI_FRIEND_PROFILE.nickname}
                      </span>
                      <span className="text-[10px] font-bold bg-[#06C755] text-white px-1.5 py-0.5 rounded">
                        AI
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {AI_FRIEND_PROFILE.statusMessage}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenFriendDm({
                        friendId: AI_FRIEND_USER_ID,
                        ownerId: profile.userId,
                        nickname: AI_FRIEND_PROFILE.nickname,
                        statusMessage: AI_FRIEND_PROFILE.statusMessage,
                        avatarUrl: '',
                        roomId: deriveDmRoomId(profile.userId, AI_FRIEND_USER_ID),
                        addedAtMs: 0,
                      })
                    }
                    aria-label="AIフレンドとトークを開く"
                    className="min-h-[36px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    トーク
                  </button>
                </div>
              )}

              {friends.length === 0 && !friendSearchQuery ? (
                <div className="py-8 px-6 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-slate-500 leading-relaxed">
                    「linelike全員」タブまたは上の検索欄から、登録中の全ユーザーを名前で探してフレンド申請できます。
                  </p>
                </div>
              ) : (
                <div>
                  {favoriteFriends.length > 0 && (
                    <div>
                      <div className="px-4 py-1.5 bg-amber-50/70 text-[11px] font-bold text-amber-700 flex items-center gap-1 border-b border-slate-100">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                        <span>お気に入り ({favoriteFriends.length})</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {favoriteFriends.map((f) => renderFriendRow(f))}
                      </div>
                    </div>
                  )}

                  {regularFriends.length > 0 && (
                    <div>
                      {favoriteFriends.length > 0 && (
                        <div className="px-4 py-1.5 bg-slate-50 text-[11px] font-bold text-slate-500 border-y border-slate-100">
                          友達 ({regularFriends.length})
                        </div>
                      )}
                      <div className="divide-y divide-slate-100">
                        {regularFriends.map((f) => renderFriendRow(f))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Global Username Search Results even when viewing "友達" subtab */}
              {friendSearchQuery.trim() && directorySearchMatches.length > 0 && (
                <div>
                  <div className="px-4 py-1.5 bg-emerald-50/70 text-[11px] font-bold text-[#059642] border-y border-emerald-100">
                    linelike全員からの検索結果 ({directorySearchMatches.length}人)
                  </div>
                  <div className="divide-y divide-slate-100">
                    {directorySearchMatches.map((entry) => renderDirectoryRow(entry))}
                  </div>
                </div>
              )}

              {friendSearchQuery.trim() &&
                filteredFriends.length === 0 &&
                directorySearchMatches.length === 0 && (
                  <div className="py-8 px-6 text-center text-xs text-slate-500">
                    「{friendSearchQuery}」に一致するユーザーが見つかりませんでした
                  </div>
                )}
            </>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredDirectory.length === 0 ? (
                <div className="py-10 px-6 text-center text-xs text-slate-500">
                  条件に一致する登録ユーザーは見つかりませんでした
                </div>
              ) : (
                filteredDirectory.map((entry) => renderDirectoryRow(entry))
              )}
            </div>
          )}
        </section>
      </div>

      {/* Unified Member Profile Modal */}
      {selectedProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedProfile.nickname}のプロフィール`}
          onClick={() => setSelectedProfile(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div
              className={`relative px-5 pt-6 pb-5 text-white text-center ${
                selectedProfile.isOwner
                  ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950 border-b border-amber-400/50'
                  : selectedProfile.isVip
                    ? 'bg-gradient-to-br from-sky-800 via-blue-900 to-indigo-950 border-b border-sky-400/40'
                    : 'bg-gradient-to-br from-[#52709E] to-[#3B547B]'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                aria-label="プロフィールを閉じる"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="flex justify-center mb-3">
                <Avatar
                  name={friendAliases[selectedProfile.userId] || selectedProfile.nickname}
                  userId={selectedProfile.userId}
                  avatarUrl={selectedProfile.avatarUrl}
                  size="xl"
                  isOwner={selectedProfile.isOwner}
                  isVip={selectedProfile.isVip}
                  ownerStyle={selectedProfile.ownerStyle}
                />
              </div>
              <div className="flex justify-center">
                <OwnerName
                  name={friendAliases[selectedProfile.userId] || selectedProfile.nickname}
                  isOwner={selectedProfile.isOwner}
                  isVip={selectedProfile.isVip}
                  ownerStyle={selectedProfile.ownerStyle}
                  ownerTitle={selectedProfile.ownerTitle}
                  onDarkBg
                  className="text-base font-bold"
                />
              </div>
              {(selectedProfile.isOwner || selectedProfile.isVip) && (
                <div className="mt-2 flex justify-center">
                  {selectedProfile.isOwner ? (
                    <OwnerBadgeChip
                      ownerStyle={selectedProfile.ownerStyle}
                      ownerTitle={selectedProfile.ownerTitle}
                    />
                  ) : (
                    <VipBadgeChip />
                  )}
                </div>
              )}
              {friendAliases[selectedProfile.userId] && (
                <p className="text-[11px] text-white/80 mt-1">
                  元の名前: {selectedProfile.nickname}
                </p>
              )}
              <p className="text-xs text-white/85 mt-1.5 line-clamp-2">
                {selectedProfile.statusMessage || 'ステータスメッセージ未設定'}
              </p>
            </div>

            <div className="p-4 space-y-4">
              {selectedProfile.isFriend && onSaveFriendAlias && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveFriendAlias(selectedProfile.userId, aliasInput);
                  }}
                  className="space-y-1.5"
                >
                  <label
                    htmlFor="friend-alias-input"
                    className="flex items-center gap-1 text-[11px] font-semibold text-slate-600"
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                    <span>表示名の変更（この端末のみ）</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="friend-alias-input"
                      type="text"
                      value={aliasInput}
                      onChange={(e) => setAliasInput(e.target.value)}
                      maxLength={MAX_NICKNAME_LENGTH}
                      placeholder={selectedProfile.nickname}
                      className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-slate-200 px-3 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      保存
                    </button>
                  </div>
                </form>
              )}

              {effectiveCanViewIds && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                  <code className="text-[11px] font-mono text-amber-900 truncate">
                    {selectedProfile.userId}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy(selectedProfile.userId, 'friendId')}
                    className="text-xs font-bold text-amber-800 hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedType === 'friendId' ? 'コピー済' : 'u_IDコピー'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {selectedProfile.isFriend && onToggleFavoriteFriend ? (
                  <button
                    type="button"
                    onClick={() => onToggleFavoriteFriend(selectedProfile.userId)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      favoriteFriendIds.includes(selectedProfile.userId)
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        favoriteFriendIds.includes(selectedProfile.userId)
                          ? 'fill-amber-400 text-amber-500'
                          : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {favoriteFriendIds.includes(selectedProfile.userId)
                        ? 'お気に入り済'
                        : 'お気に入り'}
                    </span>
                  </button>
                ) : (
                  (() => {
                    const entry: DiscoveredUserEntry = selectedProfile.directoryEntry ?? {
                      userId: selectedProfile.userId,
                      nickname: selectedProfile.nickname,
                      avatarUrl: selectedProfile.avatarUrl,
                      statusMessage: selectedProfile.statusMessage,
                      source: 'directory',
                      isOwner: selectedProfile.isOwner,
                      isVip: selectedProfile.isVip,
                      ownerStyle: selectedProfile.ownerStyle,
                      ownerTitle: selectedProfile.ownerTitle,
                      roomIds: [],
                      lastSeenAtMs: selectedProfile.lastSeenAtMs ?? 0,
                    };
                    const isOut = outgoingByTargetMap.has(selectedProfile.userId);
                    const isIn = incomingBySenderMap.has(selectedProfile.userId);
                    return (
                      <button
                        type="button"
                        disabled={addingUserId === selectedProfile.userId}
                        onClick={() => void handleDirectoryAction(entry)}
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          viewerIsOwner
                            ? 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                            : isOut
                              ? 'bg-slate-100 border-slate-300 text-slate-700'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        {viewerIsOwner ? (
                          <Crown className="w-4 h-4 text-amber-600" aria-hidden="true" />
                        ) : (
                          <UserPlus className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                        )}
                        <span>
                          {viewerIsOwner
                            ? addingUserId === selectedProfile.userId
                              ? '追加中...'
                              : '承認なし即追加'
                            : isIn
                              ? '申請を承諾'
                              : isOut
                                ? '申請中(取消)'
                                : addingUserId === selectedProfile.userId
                                  ? '送信中...'
                                  : 'フレンド申請'}
                        </span>
                      </button>
                    );
                  })()
                )}

                {(selectedProfile.isFriend || viewerIsOwner) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedProfile;
                      setSelectedProfile(null);
                      if (target.friendEntry) {
                        onOpenFriendDm(target.friendEntry);
                      } else if (onOpenDirectDm) {
                        onOpenDirectDm(target.userId, target.nickname);
                      }
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>トーク</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

