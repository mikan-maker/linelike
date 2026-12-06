import { useMemo, useState } from 'react';
import { Bookmark, Forward, Hash, Search, Users, X } from 'lucide-react';
import {
  deriveDmRoomId,
  deriveKeepMemoRoomId,
  deriveRoomDocId,
  getMessagePreviewText,
  isKeepMemoRoom,
  type ChatMessage,
  type FriendEntry,
  type RoomSummary,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface ForwardTarget {
  roomId: string;
  name: string;
  type: 'passphrase' | 'dm' | 'group';
  memberIds: string[];
  avatarUrl?: string;
  isKeepMemo?: boolean;
}

interface ForwardMessageModalProps {
  message: ChatMessage | null;
  currentRoomId: string;
  myUserId: string;
  rooms: RoomSummary[];
  friends: FriendEntry[];
  isSending: boolean;
  onForwardToTarget: (target: ForwardTarget) => Promise<void>;
  onClose: () => void;
}

export function ForwardMessageModal({
  message,
  currentRoomId,
  myUserId,
  rooms,
  friends,
  isSending,
  onForwardToTarget,
  onClose,
}: ForwardMessageModalProps) {
  const [queryText, setQueryText] = useState('');
  const [customPassphrase, setCustomPassphrase] = useState('');

  const targets = useMemo(() => {
    const map = new Map<string, ForwardTarget>();
    const keepRoomId = deriveKeepMemoRoomId(myUserId);
    if (keepRoomId !== currentRoomId) {
      map.set(keepRoomId, {
        roomId: keepRoomId,
        name: 'Keepメモ',
        type: 'dm',
        memberIds: [myUserId],
        isKeepMemo: true,
      });
    }
    for (const r of rooms) {
      if (r.roomId === currentRoomId) continue;
      if (isKeepMemoRoom(r.roomId, myUserId)) continue;
      map.set(r.roomId, {
        roomId: r.roomId,
        name: r.name,
        type: r.type,
        memberIds: r.memberIds,
      });
    }
    for (const f of friends) {
      const dmRoomId = f.roomId || deriveDmRoomId(myUserId, f.friendId);
      if (dmRoomId === currentRoomId) continue;
      if (!map.has(dmRoomId)) {
        map.set(dmRoomId, {
          roomId: dmRoomId,
          name: f.nickname,
          type: 'dm',
          memberIds: [myUserId, f.friendId],
          avatarUrl: f.avatarUrl,
        });
      } else {
        const existing = map.get(dmRoomId)!;
        map.set(dmRoomId, { ...existing, name: f.nickname, avatarUrl: f.avatarUrl });
      }
    }
    const q = queryText.trim().toLowerCase();
    return Array.from(map.values()).filter((t) =>
      !q ? true : t.name.toLowerCase().includes(q)
    );
  }, [currentRoomId, friends, myUserId, queryText, rooms]);

  if (!message) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="別のトークへ転送"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[82dvh]"
      >
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Forward className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">別のトークへ転送</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="転送画面を閉じる"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100">
          <p className="text-[11px] font-semibold text-slate-500 mb-0.5">転送するメッセージ</p>
          <p className="text-xs text-slate-800 truncate">{getMessagePreviewText(message)}</p>
        </div>

        <div className="p-3 border-b border-slate-100 space-y-2">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="トークや友達を検索"
              aria-label="転送先のトークや友達を検索"
              className="w-full min-h-[38px] rounded-xl bg-slate-100 pl-9 pr-3 text-xs text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#06C755]/30"
            />
          </div>

          {/* Direct Passphrase forward */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = customPassphrase.trim();
              if (!clean || isSending) return;
              const targetId = deriveRoomDocId(clean);
              void onForwardToTarget({
                roomId: targetId,
                name: clean,
                type: 'passphrase',
                memberIds: [],
              });
            }}
            className="flex items-center gap-1.5"
          >
            <div className="relative flex-1 flex items-center">
              <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={customPassphrase}
                onChange={(e) => setCustomPassphrase(e.target.value)}
                placeholder="合言葉ルーム名を指定して転送..."
                aria-label="合言葉ルーム名を指定して転送"
                className="w-full min-h-[36px] rounded-xl border border-slate-200 pl-8 pr-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
              />
            </div>
            <button
              type="submit"
              disabled={!customPassphrase.trim() || isSending}
              className="min-h-[36px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              転送
            </button>
          </form>
        </div>

        <div className="flex-1 overflow-y-auto chat-scroll divide-y divide-slate-100">
          {targets.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              転送先のトークや友達がいません。上の欄に合言葉を入力しても転送できます。
            </div>
          ) : (
            targets.map((target) => (
              <div
                key={target.roomId}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {target.isKeepMemo ? (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#06C755] to-[#0891B2] text-white flex items-center justify-center shrink-0">
                      <Bookmark className="w-4 h-4" aria-hidden="true" />
                    </div>
                  ) : target.type === 'group' ? (
                    <div className="w-9 h-9 rounded-full bg-[#52709E] text-white flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" aria-hidden="true" />
                    </div>
                  ) : (
                    <Avatar
                      name={target.name}
                      userId={target.roomId}
                      avatarUrl={target.avatarUrl ?? ''}
                      size="md"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{target.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {target.isKeepMemo
                        ? '自分専用のメモ'
                        : target.type === 'group'
                          ? 'グループ'
                          : target.type === 'dm'
                            ? '友達トーク'
                            : '合言葉ルーム'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => void onForwardToTarget(target)}
                  className="min-h-[34px] px-3 rounded-xl bg-[#06C755]/12 hover:bg-[#06C755] text-[#059642] hover:text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  送信
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
