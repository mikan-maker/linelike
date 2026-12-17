import { useMemo, useState, type FormEvent } from 'react';
import { Check, Search, Users, X } from 'lucide-react';
import {
  AI_FRIEND_USER_ID,
  collectDiscoveredUsers,
  type ChatUserProfile,
  type FriendEntry,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface CreateGroupModalProps {
  isOpen: boolean;
  myUserId?: string;
  friends: FriendEntry[];
  allUsers?: ChatUserProfile[];
  isSubmitting: boolean;
  onCreateGroup: (groupName: string, memberIds: string[]) => Promise<void>;
  onClose: () => void;
}

export function CreateGroupModal({
  isOpen,
  myUserId = '',
  friends,
  allUsers = [],
  isSubmitting,
  onCreateGroup,
  onClose,
}: CreateGroupModalProps) {
  const [groupName, setGroupName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [candidateFilter, setCandidateFilter] = useState<'all' | 'friends'>('all');
  const [error, setError] = useState('');

  const friendIdSet = useMemo(() => new Set(friends.map((f) => f.friendId)), [friends]);

  const allCandidates = useMemo(() => {
    const selfProfile: ChatUserProfile = {
      userId: myUserId || '__self__',
      nickname: '自分',
      statusMessage: '',
      avatarUrl: '',
    };
    const merged = collectDiscoveredUsers({
      selfProfile,
      friends,
      rooms: [],
      recentAccounts: [],
      allUsers,
    });
    return merged.filter(
      (u) => u.userId !== myUserId && u.userId !== '__self__' && u.userId !== AI_FRIEND_USER_ID
    );
  }, [allUsers, friends, myUserId]);

  const visibleCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCandidates.filter((u) => {
      if (candidateFilter === 'friends' && !friendIdSet.has(u.userId)) return false;
      if (!q) return true;
      return (
        u.nickname.toLowerCase().includes(q) ||
        u.statusMessage.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q)
      );
    });
  }, [allCandidates, candidateFilter, friendIdSet, searchQuery]);

  if (!isOpen) return null;

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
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
      data-testid="create-group-modal"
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

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 flex flex-col gap-3.5 overflow-y-auto">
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

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                招待するメンバー ({selectedIds.length}人選択中)
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCandidateFilter('all')}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    candidateFilter === 'all'
                      ? 'bg-[#06C755] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  全員 ({allCandidates.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCandidateFilter('friends')}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    candidateFilter === 'friends'
                      ? 'bg-[#06C755] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  友達 ({friends.length})
                </button>
              </div>
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="名前やIDで検索..."
                aria-label="招待するメンバーを検索"
                className="w-full min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 focus:bg-white focus:border-[#06C755] focus:outline-none"
              />
            </div>

            {visibleCandidates.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 text-center">
                {searchQuery.trim()
                  ? '一致するメンバーが見つかりません'
                  : '参加可能なユーザーがまだ見つかりません'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1 chat-scroll">
                {visibleCandidates.map((user) => {
                  const selected = selectedIds.includes(user.userId);
                  const isFriend = friendIdSet.has(user.userId);
                  return (
                    <button
                      key={user.userId}
                      type="button"
                      onClick={() => toggleMember(user.userId)}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 border transition-colors cursor-pointer text-left ${
                        selected
                          ? 'bg-[#06C755]/8 border-[#06C755]/40'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={user.nickname}
                          userId={user.userId}
                          avatarUrl={user.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {user.nickname}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                              {isFriend ? '・友達' : '・全員'}
                            </span>
                          </div>
                        </div>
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
            disabled={isSubmitting || allCandidates.length === 0}
            className="w-full min-h-[44px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            {isSubmitting ? '作成中...' : 'グループを作成する'}
          </button>
        </form>
      </div>
    </div>
  );
}

