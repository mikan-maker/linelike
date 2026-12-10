import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, CornerDownLeft, Hash, Search, Sparkles, Users, X } from 'lucide-react';
import {
  AI_FRIEND_PROFILE,
  AI_FRIEND_USER_ID,
  collectDiscoveredUsers,
  deriveDmRoomId,
  formatRelativeActiveTime,
  isEffectiveOwner,
  isKeepMemoRoom,
  type ChatUserProfile,
  type FriendEntry,
  type RoomSummary,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { OwnerIdChip, OwnerName } from './OwnerBadge';

interface QuickSwitcherModalProps {
  isOpen: boolean;
  profile: ChatUserProfile;
  rooms: RoomSummary[];
  friends: FriendEntry[];
  allUsers: ChatUserProfile[];
  friendAliases?: Record<string, string>;
  canViewUserIds?: boolean;
  onClose: () => void;
  onSelectRoom: (room: RoomSummary) => void;
  onSelectUser: (userId: string, nicknameHint?: string) => void;
  onOpenKeepMemo: () => void;
  onOpenAiFriend: () => void;
}

type QuickItem =
  | {
      kind: 'room';
      id: string;
      title: string;
      subtitle: string;
      room: RoomSummary;
      isOwner?: boolean;
      isVip?: boolean;
      ownerStyle?: ChatUserProfile['ownerStyle'];
      ownerTitle?: string;
      avatarUrl?: string;
      peerId?: string;
    }
  | {
      kind: 'user';
      id: string;
      userId: string;
      title: string;
      subtitle: string;
      isOwner: boolean;
      isVip: boolean;
      ownerStyle?: ChatUserProfile['ownerStyle'];
      ownerTitle?: string;
      avatarUrl: string;
      isFriend: boolean;
    }
  | {
      kind: 'keep';
      id: string;
      title: string;
      subtitle: string;
    }
  | {
      kind: 'ai';
      id: string;
      title: string;
      subtitle: string;
    };

export function QuickSwitcherModal({
  isOpen,
  profile,
  rooms,
  friends,
  allUsers,
  friendAliases = {},
  canViewUserIds = false,
  onClose,
  onSelectRoom,
  onSelectUser,
  onOpenKeepMemo,
  onOpenAiFriend,
}: QuickSwitcherModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  const friendIds = useMemo(() => new Set(friends.map((f) => f.friendId)), [friends]);
  const userById = useMemo(() => {
    const map = new Map<string, ChatUserProfile>();
    for (const u of allUsers) {
      map.set(u.userId, u);
    }
    return map;
  }, [allUsers]);

  const items = useMemo<QuickItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: QuickItem[] = [];

    // Built-in shortcuts
    if (!q || 'keep'.includes(q) || 'メモ'.includes(q)) {
      list.push({
        kind: 'keep',
        id: 'shortcut_keep',
        title: 'Keepメモ',
        subtitle: '自分専用のメモ・画像・リンク保存',
      });
    }
    if (!q || 'ai'.includes(q) || AI_FRIEND_PROFILE.nickname.toLowerCase().includes(q)) {
      list.push({
        kind: 'ai',
        id: 'shortcut_ai',
        title: AI_FRIEND_PROFILE.nickname,
        subtitle: AI_FRIEND_PROFILE.statusMessage,
      });
    }

    // Existing rooms
    const aiRoomId = deriveDmRoomId(profile.userId, AI_FRIEND_USER_ID);
    for (const r of rooms) {
      if (isKeepMemoRoom(r.roomId, profile.userId) || r.roomId === aiRoomId) continue;
      let title = r.name;
      let avatarUrl = '';
      let peerId = r.roomId;
      let isOwner = false;
      let isVip = false;
      let ownerStyle: ChatUserProfile['ownerStyle'];
      let ownerTitle: string | undefined;

      if (r.type === 'dm') {
        const targetId = r.memberIds.find((id) => id !== profile.userId) ?? '';
        const friend = friends.find((f) => f.friendId === targetId);
        const dirUser = userById.get(targetId);
        peerId = targetId || r.roomId;
        title =
          friendAliases[targetId] ||
          friend?.nickname ||
          dirUser?.nickname ||
          r.name;
        avatarUrl = friend?.avatarUrl || dirUser?.avatarUrl || '';
        isOwner = isEffectiveOwner(
          friend?.isOwner ?? dirUser?.isOwner,
          friend?.ownerEpoch ?? dirUser?.ownerEpoch
        );
        isVip = Boolean(friend?.isVip ?? dirUser?.isVip);
        ownerStyle = friend?.ownerStyle ?? dirUser?.ownerStyle;
        ownerTitle = friend?.ownerTitle ?? dirUser?.ownerTitle;
      }

      const matches =
        !q ||
        title.toLowerCase().includes(q) ||
        r.lastMessageText.toLowerCase().includes(q) ||
        (canViewUserIds && peerId.toLowerCase().includes(q));
      if (!matches) continue;

      list.push({
        kind: 'room',
        id: `room_${r.roomId}`,
        title,
        subtitle:
          r.lastMessageText ||
          (r.type === 'group' ? `グループ (${r.memberIds.length}人)` : r.type === 'passphrase' ? '合言葉ルーム' : 'ダイレクトメッセージ'),
        room: r,
        isOwner,
        isVip,
        ownerStyle,
        ownerTitle,
        avatarUrl,
        peerId,
      });
    }

    // Global directory users
    const discovered = collectDiscoveredUsers({
      selfProfile: profile,
      friends,
      rooms: [],
      recentAccounts: [],
      allUsers,
    }).filter((u) => u.userId !== profile.userId && u.userId !== AI_FRIEND_USER_ID);

    for (const u of discovered) {
      const displayName = friendAliases[u.userId] || u.nickname;
      const matches =
        !q ||
        displayName.toLowerCase().includes(q) ||
        u.nickname.toLowerCase().includes(q) ||
        u.statusMessage.toLowerCase().includes(q) ||
        (canViewUserIds && u.userId.toLowerCase().includes(q));
      if (!matches) continue;

      list.push({
        kind: 'user',
        id: `user_${u.userId}`,
        userId: u.userId,
        title: displayName,
        subtitle: u.statusMessage || formatRelativeActiveTime(u.lastSeenAtMs),
        isOwner: u.isOwner,
        isVip: u.isVip,
        ownerStyle: u.ownerStyle,
        ownerTitle: u.ownerTitle,
        avatarUrl: u.avatarUrl,
        isFriend: friendIds.has(u.userId),
      });
    }

    return list.slice(0, 40);
  }, [allUsers, canViewUserIds, friendAliases, friendIds, friends, profile, query, rooms, userById]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const triggerItem = (item: QuickItem | undefined) => {
    if (!item) return;
    onClose();
    if (item.kind === 'keep') {
      onOpenKeepMemo();
    } else if (item.kind === 'ai') {
      onOpenAiFriend();
    } else if (item.kind === 'room') {
      onSelectRoom(item.room);
    } else {
      onSelectUser(item.userId, item.title);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="クイック検索・トーク切り替え"
      data-testid="quick-switcher-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center pt-12 sm:pt-20 px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) =>
              items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            triggerItem(items[activeIndex] ?? items[0]);
          }
        }}
        className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[76vh]"
      >
        {/* Search bar */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2.5 bg-slate-50/60">
          <Search className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="トークルーム・linelike全員を検索..."
            aria-label="クイック検索"
            data-testid="quick-switcher-input"
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="クイック検索を閉じる"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto chat-scroll divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="py-10 px-6 text-center text-xs text-slate-500">
              「{query}」に一致するトークやユーザーが見つかりません
            </div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => triggerItem(item)}
                  className={`w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[#06C755]/10' : 'hover:bg-slate-50'
                  }`}
                >
                  {item.kind === 'keep' ? (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#06C755] to-[#0891B2] text-white flex items-center justify-center shrink-0">
                      <Bookmark className="w-4 h-4" aria-hidden="true" />
                    </div>
                  ) : item.kind === 'ai' ? (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#06C755] to-[#0284C7] text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    </div>
                  ) : item.kind === 'room' && item.room.type === 'group' ? (
                    <div className="w-10 h-10 rounded-full bg-[#52709E] text-white flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" aria-hidden="true" />
                    </div>
                  ) : item.kind === 'room' && item.room.type === 'passphrase' ? (
                    <div className="w-10 h-10 rounded-full bg-slate-700 text-white flex items-center justify-center shrink-0">
                      <Hash className="w-4 h-4" aria-hidden="true" />
                    </div>
                  ) : (
                    <Avatar
                      name={item.title}
                      userId={item.kind === 'user' ? item.userId : item.peerId || item.room.roomId}
                      avatarUrl={item.avatarUrl}
                      size="md"
                      isOwner={item.isOwner}
                      isVip={item.isVip}
                      ownerStyle={item.ownerStyle}
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {item.kind === 'room' || item.kind === 'user' ? (
                        <OwnerName
                          name={item.title}
                          isOwner={item.isOwner}
                          isVip={item.isVip}
                          ownerStyle={item.ownerStyle}
                          ownerTitle={item.ownerTitle}
                          compactBadge
                          className="text-sm font-bold text-slate-900"
                        />
                      ) : (
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {item.title}
                        </span>
                      )}
                      {item.kind === 'user' && (
                        <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                          · {item.isFriend ? '友達' : 'linelikeメンバー'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                    {canViewUserIds && item.kind === 'user' && (
                      <div className="mt-1">
                        <OwnerIdChip userId={item.userId} compact interactive={false} />
                      </div>
                    )}
                  </div>

                  {selected && (
                    <CornerDownLeft className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>↑↓ で選択 · Enter で開く · Esc で閉じる</span>
          <span className="font-mono">Ctrl/⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
