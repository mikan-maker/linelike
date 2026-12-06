import { useMemo, useState } from 'react';
import { ChevronRight, MessageSquare, Search, Star, Trash2, X } from 'lucide-react';
import {
  formatMessageTime,
  type BookmarkedMessageItem,
  type FriendEntry,
  type RoomSummary,
} from '../utils/chatLogic';

interface BookmarksAndSearchModalProps {
  isOpen: boolean;
  initialTab?: 'bookmarks' | 'search';
  bookmarks: BookmarkedMessageItem[];
  rooms: RoomSummary[];
  friends: FriendEntry[];
  friendAliases: Record<string, string>;
  myUserId: string;
  onClose: () => void;
  onOpenRoomById: (roomId: string, roomName: string, roomType: 'passphrase' | 'dm' | 'group') => void;
  onRemoveBookmark: (item: BookmarkedMessageItem) => void;
}

export function BookmarksAndSearchModal({
  isOpen,
  initialTab = 'bookmarks',
  bookmarks,
  rooms,
  friends,
  friendAliases,
  myUserId,
  onClose,
  onOpenRoomById,
  onRemoveBookmark,
}: BookmarksAndSearchModalProps) {
  const [tab, setTab] = useState<'bookmarks' | 'search'>(initialTab);
  const [query, setQuery] = useState('');

  const [lastInitial, setLastInitial] = useState(initialTab);
  if (initialTab !== lastInitial) {
    setLastInitial(initialTab);
    setTab(initialTab);
  }

  const normalizedQuery = query.trim().toLowerCase();

  const resolvedRooms = useMemo(() => {
    return rooms.map((r) => {
      let displayName = r.name;
      if (r.type === 'dm') {
        const peerId = r.memberIds.find((id) => id !== myUserId);
        if (peerId) {
          const friend = friends.find((f) => f.friendId === peerId);
          displayName = friendAliases[peerId] || friend?.nickname || r.name;
        }
      }
      return { ...r, displayName };
    });
  }, [friendAliases, friends, myUserId, rooms]);

  const matchingRooms = useMemo(() => {
    if (!normalizedQuery) return resolvedRooms.slice(0, 12);
    return resolvedRooms.filter(
      (r) =>
        r.displayName.toLowerCase().includes(normalizedQuery) ||
        r.lastMessageText.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, resolvedRooms]);

  const matchingBookmarks = useMemo(() => {
    if (!normalizedQuery) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.preview.toLowerCase().includes(normalizedQuery) ||
        b.senderName.toLowerCase().includes(normalizedQuery) ||
        b.roomName.toLowerCase().includes(normalizedQuery)
    );
  }, [bookmarks, normalizedQuery]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="スター保存済みメッセージと横断検索"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[86dvh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500 fill-amber-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">スター・トーク横断検索</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="shrink-0 grid grid-cols-2 border-b border-slate-200 bg-slate-50" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bookmarks'}
            onClick={() => setTab('bookmarks')}
            className={`py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'bookmarks'
                ? 'border-[#06C755] text-[#059642] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Star className="w-3.5 h-3.5" aria-hidden="true" />
            <span>スター保存 ({bookmarks.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'search'}
            onClick={() => setTab('search')}
            className={`py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'search'
                ? 'border-[#06C755] text-[#059642] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>全体検索</span>
          </button>
        </div>

        <div className="shrink-0 p-3 border-b border-slate-100 bg-slate-50/70">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'bookmarks' ? 'スター済み発言を検索...' : 'ルーム名・友達・発言を検索...'}
              aria-label="スターやトークを検索"
              className="w-full min-h-[38px] rounded-xl bg-white border border-slate-200 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#06C755]"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto chat-scroll p-3 space-y-2">
          {tab === 'bookmarks' ? (
            matchingBookmarks.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <Star className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-700">
                  {normalizedQuery
                    ? '一致するスター済みメッセージがありません'
                    : 'スター保存したメッセージはまだありません'}
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  トーク内のメッセージをタップして「スター保存」を押すと、大切な予定や住所などをすぐに呼び出せます。
                </p>
              </div>
            ) : (
              matchingBookmarks.map((b) => (
                <div
                  key={b.messageId}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 hover:border-[#06C755]/60 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#059642] truncate">
                      {b.roomName} ・ {b.senderName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {formatMessageTime(b.createdAtMs)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(b)}
                        aria-label="スターを解除"
                        className="w-6 h-6 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-800 whitespace-pre-wrap break-words">
                    {b.preview}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenRoomById(b.roomId, b.roomName, b.roomType);
                      onClose();
                    }}
                    className="text-[11px] font-semibold text-[#52709E] hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>このトークを開く</span>
                    <ChevronRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))
            )
          ) : (
            <div className="space-y-3">
              {matchingRooms.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500 px-1">
                    トークルーム ({matchingRooms.length})
                  </p>
                  {matchingRooms.map((r) => (
                    <button
                      key={r.roomId}
                      type="button"
                      onClick={() => {
                        onOpenRoomById(r.roomId, r.displayName, r.type);
                        onClose();
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white hover:bg-slate-50 p-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-full bg-[#06C755]/12 text-[#059642] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {r.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {r.lastMessageText || 'タップして開く'}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}

              {matchingBookmarks.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500 px-1">
                    スター保存済みメッセージ ({matchingBookmarks.length})
                  </p>
                  {matchingBookmarks.map((b) => (
                    <button
                      key={b.messageId}
                      type="button"
                      onClick={() => {
                        onOpenRoomById(b.roomId, b.roomName, b.roomType);
                        onClose();
                      }}
                      className="w-full rounded-xl border border-amber-200/80 bg-amber-50/40 hover:bg-amber-50 p-2.5 text-left cursor-pointer space-y-0.5"
                    >
                      <p className="text-[11px] font-bold text-amber-800 truncate">
                        {b.roomName} ・ {b.senderName}
                      </p>
                      <p className="text-xs text-slate-800 truncate">{b.preview}</p>
                    </button>
                  ))}
                </div>
              )}

              {matchingRooms.length === 0 && matchingBookmarks.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-500">
                  {normalizedQuery
                    ? `「${query.trim()}」に一致する結果はありません`
                    : '検索キーワードを入力するか、トークを開始するとここに表示されます'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
