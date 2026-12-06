import { useState, type FormEvent } from 'react';
import { Check, Users, X } from 'lucide-react';
import type { FriendEntry } from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface CreateGroupModalProps {
  isOpen: boolean;
  friends: FriendEntry[];
  isSubmitting: boolean;
  onCreateGroup: (groupName: string, friendIds: string[]) => Promise<void>;
  onClose: () => void;
}

export function CreateGroupModal({
  isOpen,
  friends,
  isSubmitting,
  onCreateGroup,
  onClose,
}: CreateGroupModalProps) {
  const [groupName, setGroupName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const toggleFriend = (friendId: string) => {
    setSelectedIds((prev) =>
      prev.includes(friendId)
        ? prev.filter((id) => id !== friendId)
        : [...prev, friendId]
    );
    if (error) setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = groupName.trim();
    if (!cleanName) {
      setError('グループ名を入力してください');
      return;
    }
    if (selectedIds.length === 0) {
      setError('メンバーを1人以上選択してください');
      return;
    }
    setError('');
    await onCreateGroup(cleanName, selectedIds);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="グループトークを作成"
      onClick={onClose}
      className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[85dvh]"
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">グループ作成</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 flex flex-col gap-4 overflow-y-auto">
          <div>
            <label htmlFor="group-name-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              グループ名
            </label>
            <input
              id="group-name-input"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={80}
              placeholder="例: 週末旅行メンバー"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06C755]/25"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">
              招待する友達 ({selectedIds.length}人選択中)
            </p>
            {friends.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 text-center">
                先に「友達」タブから友達を追加してください
              </p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {friends.map((friend) => {
                  const selected = selectedIds.includes(friend.friendId);
                  return (
                    <button
                      key={friend.friendId}
                      type="button"
                      onClick={() => toggleFriend(friend.friendId)}
                      className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#06C755]/8 border-[#06C755]/40'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={friend.nickname}
                          userId={friend.friendId}
                          avatarUrl={friend.avatarUrl}
                          size="sm"
                        />
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {friend.nickname}
                        </span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-[#06C755] border-[#06C755] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || friends.length === 0}
            className="w-full min-h-[44px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            {isSubmitting ? '作成中...' : 'グループを作成する'}
          </button>
        </form>
      </div>
    </div>
  );
}
