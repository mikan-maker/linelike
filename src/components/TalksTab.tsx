import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Bookmark,
  Calculator,
  CheckCheck,
  Crown,
  Hash,
  MessageCirclePlus,
  Pin,
  PinOff,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import {
  AI_FRIEND_PROFILE,
  AI_FRIEND_USER_ID,
  computeTotalUnreadCount,
  deriveDmRoomId,
  filterRoomsByFolder,
  formatRoomListTime,
  isEffectiveOwner,
  isKeepMemoRoom,
  isRoomUnread,
  type ChatUserProfile,
  type FriendEntry,
  type OwnerStyleId,
  type RoomFolderFilter,
  type RoomSummary,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { OwnerIdChip, OwnerName } from './OwnerBadge';
import { PWAInstallButton } from './PWAInstallButton';

interface TalksTabProps {
  profile: ChatUserProfile;
  friends: FriendEntry[];
  allUsers?: ChatUserProfile[];
  friendAliases?: Record<string, string>;
  rooms: RoomSummary[];
  roomReadMap: Record<string, number>;
  unreadCountsByRoom?: Record<string, number>;
  mutedRoomIds?: string[];
  activeRoomId: string | null;
  viewerIsOwner?: boolean;
  canViewUserIds?: boolean;
  showInlineUserIds?: boolean;
  onOpenOwnerConsole?: () => void;
  onOpenQuickSwitcher?: () => void;
  onOpenRoom: (room: RoomSummary) => void;
  onOpenKeepMemo?: () => void;
  onOpenAiFriend?: () => void;
  onMarkRoomRead?: (roomId: string, lastMessageAtMs: number) => void;
  onMarkAllRead?: () => void;
  onToggleMuteRoom?: (roomId: string) => void;
  onTogglePinRoom: (room: RoomSummary) => void;
  onOpenCreateGroup: () => void;
  onOpenPassphraseModal: () => void;
  onGoToFriends: () => void;
  inboxUnreadCount?: number;
  bookmarkCount?: number;
  onOpenNotificationsInbox?: () => void;
  onOpenBookmarksModal?: (tab?: 'bookmarks' | 'search') => void;
  onOpenUtilitySuite?: () => void;
}

export function TalksTab({
  profile,
  friends,
  allUsers = [],
  friendAliases = {},
  rooms,
  roomReadMap,
  unreadCountsByRoom = {},
  mutedRoomIds = [],
  activeRoomId,
  viewerIsOwner = false,
  canViewUserIds,
  showInlineUserIds = true,
  onOpenOwnerConsole,
  onOpenQuickSwitcher,
  onOpenRoom,
  onOpenKeepMemo,
  onOpenAiFriend,
  onMarkRoomRead,
  onMarkAllRead,
  onToggleMuteRoom,
  onTogglePinRoom,
  onOpenCreateGroup,
  onOpenPassphraseModal,
  onGoToFriends,
  inboxUnreadCount = 0,
  bookmarkCount = 0,
  onOpenNotificationsInbox,
  onOpenBookmarksModal,
  onOpenUtilitySuite,
}: TalksTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<RoomFolderFilter>('all');

  const friendMap = useMemo(() => {
    const map = new Map<string, FriendEntry>();
    for (const f of friends) {
      map.set(f.friendId, f);
    }
    return map;
  }, [friends]);

  const userMap = useMemo(() => {
    const map = new Map<string, ChatUserProfile>();
    for (const u of allUsers) {
      map.set(u.userId, u);
    }
    return map;
  }, [allUsers]);

  const hasKeepMemoInRooms = useMemo(
    () => rooms.some((r) => isKeepMemoRoom(r.roomId, profile.userId)),
    [profile.userId, rooms]
  );

  const aiRoomId = useMemo(
    () => deriveDmRoomId(profile.userId, AI_FRIEND_USER_ID),
    [profile.userId]
  );

  const hasAiFriendInRooms = useMemo(
    () => rooms.some((r) => r.roomId === aiRoomId),
    [aiRoomId, rooms]
  );

  const displayRooms = useMemo(() => {
    const enriched = rooms.map((room) => {
      if (isKeepMemoRoom(room.roomId, profile.userId)) {
        return {
          ...room,
          name: 'Keepメモ',
          peerAvatarUrl: '',
          peerId: room.roomId,
          peerIsOwner: false,
          peerIsVip: false,
          peerOwnerStyle: undefined as OwnerStyleId | undefined,
          peerOwnerTitle: undefined as string | undefined,
          isKeepMemo: true,
          isAiFriend: false,
        };
      }
      if (room.type === 'dm') {
        const peerId = room.memberIds.find((id) => id !== profile.userId) ?? '';
        if (peerId === AI_FRIEND_USER_ID || room.roomId === aiRoomId) {
          return {
            ...room,
            name: AI_FRIEND_PROFILE.nickname,
            peerAvatarUrl: '',
            peerId: AI_FRIEND_USER_ID,
            peerIsOwner: false,
            peerIsVip: false,
            peerOwnerStyle: undefined as OwnerStyleId | undefined,
            peerOwnerTitle: undefined as string | undefined,
            isKeepMemo: false,
            isAiFriend: true,
          };
        }
        const friend = friendMap.get(peerId);
        const dirUser = userMap.get(peerId);
        if (friend || dirUser) {
          return {
            ...room,
            name: friendAliases[peerId] || friend?.nickname || dirUser?.nickname || room.name,
            peerAvatarUrl: friend?.avatarUrl || dirUser?.avatarUrl || '',
            peerId,
            peerIsOwner: isEffectiveOwner(
              dirUser?.isOwner ?? friend?.isOwner,
              dirUser?.ownerEpoch ?? friend?.ownerEpoch
            ),
            peerIsVip: Boolean(dirUser?.isVip ?? friend?.isVip),
            peerOwnerStyle: dirUser?.ownerStyle ?? friend?.ownerStyle,
            peerOwnerTitle: dirUser?.ownerTitle ?? friend?.ownerTitle,
            isKeepMemo: false,
            isAiFriend: false,
          };
        }
        if (peerId) {
          return {
            ...room,
            peerAvatarUrl: '',
            peerId,
            peerIsOwner: false,
            peerIsVip: false,
            peerOwnerStyle: undefined as OwnerStyleId | undefined,
            peerOwnerTitle: undefined as string | undefined,
            isKeepMemo: false,
            isAiFriend: false,
          };
        }
      }
      return {
        ...room,
        peerAvatarUrl: '',
        peerId: room.roomId,
        peerIsOwner: false,
        peerIsVip: false,
        peerOwnerStyle: undefined as OwnerStyleId | undefined,
        peerOwnerTitle: undefined as string | undefined,
        isKeepMemo: false,
        isAiFriend: false,
      };
    });

    return filterRoomsByFolder(
      enriched,
      searchQuery,
      folderFilter,
      profile.userId,
      roomReadMap,
      (r) => r.roomId
    );
  }, [aiRoomId, folderFilter, friendAliases, friendMap, profile.userId, roomReadMap, rooms, searchQuery, userMap]);

  const unreadTotalCount = useMemo(
    () => computeTotalUnreadCount(rooms, profile.userId, roomReadMap, unreadCountsByRoom),
    [profile.userId, roomReadMap, rooms, unreadCountsByRoom]
  );

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      {/* Header */}
      <header className="h-14 shrink-0 px-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-lg font-bold text-slate-900 tracking-tight truncate">トーク</h1>
          {unreadTotalCount > 0 && onMarkAllRead && (
            <button
              type="button"
              onClick={onMarkAllRead}
              title="すべての未読トークを既読にする"
              aria-label="すべて既読にする"
              className="min-h-[28px] px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#059642] text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>すべて既読</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {viewerIsOwner && onOpenOwnerConsole && (
            <button
              type="button"
              onClick={onOpenOwnerConsole}
              aria-label="オーナーコンソールを開く"
              title="オーナーコンソール"
              className="min-h-[36px] px-2.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:opacity-90 text-slate-950 text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>管理</span>
            </button>
          )}
          {onOpenUtilitySuite && (
            <button
              type="button"
              onClick={onOpenUtilitySuite}
              aria-label="便利ツールを開く"
              title="便利ツールスイート"
              data-testid="open-utility-suite-btn"
              className="min-w-[34px] min-h-[36px] px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Calculator className="w-4 h-4 text-[#059642]" aria-hidden="true" />
            </button>
          )}
          {onOpenQuickSwitcher && (
            <button
              type="button"
              onClick={onOpenQuickSwitcher}
              aria-label="クイック検索を開く"
              title="クイック移動 (Ctrl/⌘+K)"
              data-testid="open-quick-switcher-btn"
              className="min-w-[34px] min-h-[36px] px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {onOpenNotificationsInbox && (
            <button
              type="button"
              onClick={onOpenNotificationsInbox}
              aria-label="通知ボックスを開く"
              title="通知履歴"
              data-testid="open-notifications-inbox-btn"
              className="relative min-w-[34px] min-h-[36px] px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {inboxUnreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {inboxUnreadCount > 99 ? '99+' : inboxUnreadCount}
                </span>
              )}
            </button>
          )}
          {onOpenBookmarksModal && (
            <button
              type="button"
              onClick={() => onOpenBookmarksModal('bookmarks')}
              aria-label="スター・横断検索を開く"
              title="スター済み・全体検索"
              data-testid="open-bookmarks-modal-btn"
              className="relative min-w-[34px] min-h-[36px] px-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Star
                className={`w-4 h-4 ${bookmarkCount > 0 ? 'text-amber-500 fill-amber-400' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={onOpenPassphraseModal}
            aria-label="合言葉ルームを開く"
            className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Hash className="w-3.5 h-3.5" aria-hidden="true" />
            <span>合言葉</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreateGroup}
            aria-label="新しいグループトークを作成"
            className="min-h-[36px] px-2.5 rounded-lg bg-[#06C755]/12 hover:bg-[#06C755]/20 text-[#059642] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageCirclePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>グループ</span>
          </button>
        </div>
      </header>

      {/* Search Bar & LINE-style Folder Filter Tabs */}
      <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70 space-y-2">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="トークやメッセージを検索"
            aria-label="トークやメッセージを検索"
            className="w-full min-h-[36px] rounded-xl bg-white border border-slate-200 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#06C755]"
          />
        </div>
        <div
          role="tablist"
          aria-label="トークフォルダ切り替え"
          data-testid="talk-folder-tabs"
          className="flex items-center gap-1.5 overflow-x-auto chat-scroll pb-0.5"
        >
          {(
            [
              { id: 'all', label: 'すべて' },
              {
                id: 'unread',
                label: unreadTotalCount > 0 ? `未読 (${unreadTotalCount})` : '未読',
              },
              { id: 'dm', label: '友達' },
              { id: 'group', label: 'グループ' },
              { id: 'pinned', label: 'ピン留め' },
            ] as const
          ).map((tab) => {
            const active = folderFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFolderFilter(tab.id)}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#06C755] text-white border-[#06C755] shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Room List */}
      <div className="flex-1 overflow-y-auto chat-scroll divide-y divide-slate-100">
        {!hasAiFriendInRooms && !searchQuery && folderFilter === 'all' && onOpenAiFriend && (
          <button
            type="button"
            onClick={onOpenAiFriend}
            data-testid="ai-friend-shortcut"
            className="w-full px-4 py-3 flex items-center gap-3 bg-gradient-to-r from-emerald-50/50 to-sky-50/50 hover:from-emerald-50 hover:to-sky-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#06C755] to-[#0284C7] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="text-[15px] font-semibold text-slate-900 truncate">
                  {AI_FRIEND_PROFILE.nickname}
                </span>
                <span className="text-[10px] font-bold text-white bg-gradient-to-r from-[#06C755] to-[#0284C7] px-1.5 py-0.5 rounded">
                  AI
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                {AI_FRIEND_PROFILE.statusMessage}
              </p>
            </div>
          </button>
        )}

        {!hasKeepMemoInRooms && !searchQuery && folderFilter === 'all' && onOpenKeepMemo && (
          <button
            type="button"
            onClick={onOpenKeepMemo}
            data-testid="keep-memo-shortcut"
            className="w-full px-4 py-3 flex items-center gap-3 hover:bg-emerald-50/50 active:bg-emerald-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#06C755] to-[#0891B2] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Bookmark className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="text-[15px] font-semibold text-slate-900 truncate">
                  Keepメモ
                </span>
                <span className="text-[10px] font-bold text-[#059642] bg-[#06C755]/12 px-1.5 py-0.5 rounded">
                  自分用
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                自分専用のメモ・画像・リンク・スタンプ保存
              </p>
            </div>
          </button>
        )}

        {displayRooms.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <Users className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-slate-800 mb-1">
              {folderFilter === 'unread'
                ? '未読のトークはありません'
                : folderFilter !== 'all'
                  ? 'このフォルダにはトークがありません'
                  : searchQuery
                    ? '一致するトークがありません'
                    : 'まだトークがありません'}
            </p>
            <p className="text-xs text-slate-500 max-w-[260px] leading-relaxed mb-4">
              {folderFilter === 'unread'
                ? 'すべてのトークが既読になっています。'
                : folderFilter !== 'all'
                  ? '「すべて」タブに戻ると全トークを表示できます。'
                  : '「友達」タブから友達を追加して1対1トークを始めるか、「合言葉」で部屋を開けます。'}
            </p>
            {folderFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => setFolderFilter('all')}
                className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                すべて表示
              </button>
            ) : !searchQuery ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onGoToFriends}
                  className="min-h-[40px] px-4 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  友達を追加する
                </button>
                <button
                  type="button"
                  onClick={onOpenPassphraseModal}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer transition-colors"
                >
                  合言葉で参加
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          displayRooms.map((room) => {
            const lastReadMs = roomReadMap[room.roomId] ?? 0;
            const unread = isRoomUnread(room, profile.userId, lastReadMs);
            const roomUnreadCount = unread
              ? Math.max(1, unreadCountsByRoom[room.roomId] ?? 1)
              : 0;
            const timeStr = formatRoomListTime(room.lastMessageAtMs);
            const isSelected = activeRoomId === room.roomId;
            const isMuted = mutedRoomIds.includes(room.roomId);

            return (
              <div
                key={room.roomId}
                className={`group flex items-center gap-0.5 pr-1.5 transition-colors ${
                  isSelected
                    ? 'bg-[#06C755]/10'
                    : room.isPinned
                      ? 'bg-slate-50/70 hover:bg-slate-100/70'
                      : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenRoom(room)}
                  className="flex-1 min-w-0 pl-4 pr-1 py-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  {room.isKeepMemo ? (
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#06C755] to-[#0891B2] text-white flex items-center justify-center shrink-0">
                      <Bookmark className="w-5 h-5" aria-hidden="true" />
                    </div>
                  ) : room.isAiFriend ? (
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#06C755] to-[#0284C7] text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" aria-hidden="true" />
                    </div>
                  ) : room.type === 'group' ? (
                    <div className="w-12 h-12 rounded-full bg-[#52709E] text-white flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" aria-hidden="true" />
                    </div>
                  ) : (
                    <Avatar
                      name={room.name}
                      userId={room.peerId}
                      avatarUrl={room.peerAvatarUrl}
                      size="lg"
                      isOwner={room.peerIsOwner}
                      isVip={room.peerIsVip}
                      ownerStyle={room.peerOwnerStyle}
                    />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {room.isPinned && (
                          <Pin className="w-3 h-3 text-[#06C755] shrink-0 fill-[#06C755]" aria-label="ピン留め中" />
                        )}
                        <OwnerName
                          name={room.name}
                          isOwner={room.peerIsOwner}
                          isVip={room.peerIsVip}
                          ownerStyle={room.peerOwnerStyle}
                          ownerTitle={room.peerOwnerTitle}
                          compactBadge
                          className="text-[15px] font-semibold text-slate-900"
                        />
                        {room.isAiFriend && (
                          <span className="text-[9px] font-bold bg-[#06C755] text-white px-1 py-0.2 rounded shrink-0">
                            AI
                          </span>
                        )}
                        {isMuted && (
                          <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label="消音中" />
                        )}
                        {room.type === 'group' && (
                          <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                            ({room.memberIds.length})
                          </span>
                        )}
                      </div>
                      {timeStr && (
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {timeStr}
                        </span>
                      )}
                    </div>
                    {(canViewUserIds ?? viewerIsOwner) && showInlineUserIds && !room.isKeepMemo && (
                      <div className="mb-0.5">
                        <OwnerIdChip userId={room.peerId} compact interactive={false} />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs truncate ${unread ? 'font-semibold text-slate-700' : 'text-slate-500'}`}>
                        {room.lastMessageText ||
                          (room.isKeepMemo
                            ? '自分専用のメモ・保存スペース'
                            : room.isAiFriend
                              ? AI_FRIEND_PROFILE.statusMessage
                              : 'タップしてトークを開始')}
                      </p>
                      {unread && (
                        <span
                          aria-label={`${roomUnreadCount}件の未読メッセージ`}
                          className={`min-w-[19px] h-[19px] px-1.5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                            isMuted ? 'bg-slate-400' : 'bg-[#06C755]'
                          }`}
                        >
                          {roomUnreadCount > 99 ? '99+' : roomUnreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center shrink-0">
                  {unread && onMarkRoomRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRoomRead(room.roomId, room.lastMessageAtMs)}
                      aria-label={`${room.name}を既読にする`}
                      title="既読にする"
                      className="min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center text-slate-300 group-hover:text-[#06C755] hover:bg-emerald-50 transition-colors cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {onToggleMuteRoom && !room.isKeepMemo && (
                    <button
                      type="button"
                      onClick={() => onToggleMuteRoom(room.roomId)}
                      aria-label={isMuted ? `${room.name}の通知をオンにする` : `${room.name}の通知をオフにする`}
                      title={isMuted ? '通知オフ中（クリックで解除）' : '通知オフ（消音）'}
                      className={`min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        isMuted
                          ? 'text-slate-400 hover:bg-slate-200/70'
                          : 'hidden md:group-hover:flex text-slate-300 hover:text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      {isMuted ? (
                        <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onTogglePinRoom(room)}
                    aria-label={room.isPinned ? `${room.name}のピン留めを解除` : `${room.name}を上にピン留め`}
                    title={room.isPinned ? 'ピン留めを解除' : '上部に固定（ピン留め）'}
                    className={`min-w-[30px] min-h-[30px] rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      room.isPinned
                        ? 'text-[#06C755] hover:bg-[#06C755]/15'
                        : 'text-slate-300 group-hover:text-slate-500 hover:bg-slate-200/70'
                    }`}
                  >
                    {room.isPinned ? (
                      <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
