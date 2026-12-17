import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  LogOut,
  MessageCircle,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { fetchUserProfileById } from '../services/chatService';
import {
  AI_FRIEND_USER_ID,
  collectDiscoveredUsers,
  isValidEntityId,
  MAX_ROOM_NAME_LENGTH,
  type ChatMessage,
  type ChatUserProfile,
  type FriendEntry,
  type RoomPresenceEntry,
  type RoomSummary,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { OwnerName } from './OwnerBadge';

interface GroupMembersModalProps {
  isOpen: boolean;
  roomName: string;
  selfProfile: ChatUserProfile;
  roomMemberIds: string[];
  friends: FriendEntry[];
  allUsers: ChatUserProfile[];
  roomPresence: RoomPresenceEntry[];
  messages: ChatMessage[];
  roomMeta: RoomSummary | null;
  friendAliases?: Record<string, string>;
  onAddMembers: (memberIds: string[]) => Promise<void>;
  onRenameGroup: (newName: string) => Promise<void>;
  onLeaveGroup?: () => Promise<void>;
  onOpenDirectDm?: (userId: string, nicknameHint?: string) => void;
  onRefreshDirectory?: () => void;
  onClose: () => void;
}

export function GroupMembersModal({
  isOpen,
  roomName,
  selfProfile,
  roomMemberIds,
  friends,
  allUsers,
  roomPresence,
  messages,
  roomMeta,
  friendAliases = {},
  onAddMembers,
  onRenameGroup,
  onLeaveGroup,
  onOpenDirectDm,
  onRefreshDirectory,
  onClose,
}: GroupMembersModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [candidateFilter, setCandidateFilter] = useState<'all' | 'friends'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [manualUserId, setManualUserId] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isResolvingManualId, setIsResolvingManualId] = useState(false);

  const [groupNameDraft, setGroupNameDraft] = useState(roomName);
  const [isRenaming, setIsRenaming] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setGroupNameDraft(roomName);
      setSelectedIds([]);
      setSearchQuery('');
      setManualUserId('');
      setConfirmLeave(false);
      setError('');
      setStatusMsg('');
    }
  }, [isOpen, roomName]);

  const friendIdSet = useMemo(() => new Set(friends.map((f) => f.friendId)), [friends]);
  const memberIdSet = useMemo(() => new Set(roomMemberIds), [roomMemberIds]);

  const discoveredUsers = useMemo(
    () =>
      collectDiscoveredUsers({
        selfProfile,
        friends,
        rooms: roomMeta ? [roomMeta] : [],
        recentAccounts: [],
        activeRoomMessages: messages,
        roomPresence,
        allUsers,
      }),
    [allUsers, friends, messages, roomMeta, roomPresence, selfProfile]
  );

  const userLookup = useMemo(() => {
    const map = new Map(discoveredUsers.map((u) => [u.userId, u]));
    return map;
  }, [discoveredUsers]);

  const currentMembers = useMemo(() => {
    const list = roomMemberIds
      .filter((id) => Boolean(id) && id !== AI_FRIEND_USER_ID)
      .map((id) => {
        const info = userLookup.get(id);
        return {
          userId: id,
          nickname:
            (id !== selfProfile.userId ? friendAliases[id] : undefined) ||
            info?.nickname ||
            id,
          avatarUrl: info?.avatarUrl ?? '',
          statusMessage: info?.statusMessage ?? '',
          isOwner: Boolean(info?.isOwner),
          isVip: Boolean(info?.isVip),
          ownerStyle: info?.ownerStyle,
          ownerTitle: info?.ownerTitle,
          isOnlineInRoom: Boolean(info?.isOnlineInRoom),
          isFriend: friendIdSet.has(id),
        };
      });
    return list;
  }, [friendAliases, friendIdSet, roomMemberIds, selfProfile.userId, userLookup]);

  const invitableUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return discoveredUsers.filter((u) => {
      if (u.userId === selfProfile.userId || u.userId === AI_FRIEND_USER_ID) return false;
      if (memberIdSet.has(u.userId)) return false;
      if (candidateFilter === 'friends' && !friendIdSet.has(u.userId)) return false;
      if (!q) return true;
      const alias = friendAliases[u.userId] ?? '';
      return (
        u.nickname.toLowerCase().includes(q) ||
        alias.toLowerCase().includes(q) ||
        u.statusMessage.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q)
      );
    });
  }, [
    candidateFilter,
    discoveredUsers,
    friendAliases,
    friendIdSet,
    memberIdSet,
    searchQuery,
    selfProfile.userId,
  ]);

  if (!isOpen) return null;

  const toggleSelect = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
    if (error) setError('');
  };

  const handleAddSelected = async () => {
    if (selectedIds.length === 0) return;
    setError('');
    setStatusMsg('');
    setIsAdding(true);
    try {
      await onAddMembers(selectedIds);
      setStatusMsg(`${selectedIds.length}人をグループに追加しました`);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'メンバー追加に失敗しました');
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddManualId = async (e: FormEvent) => {
    e.preventDefault();
    const clean = manualUserId.trim();
    if (!clean) {
      setError('追加したい人のユーザーID（u_...）を入力してください');
      return;
    }
    if (!isValidEntityId(clean)) {
      setError('ユーザーIDの形式が正しくありません');
      return;
    }
    if (memberIdSet.has(clean)) {
      setError('そのユーザーはすでにこのグループに参加しています');
      return;
    }
    setError('');
    setStatusMsg('');
    setIsResolvingManualId(true);
    try {
      const target = await fetchUserProfileById(clean);
      if (!target) {
        setError('該当するユーザーが見つかりませんでした');
        return;
      }
      await onAddMembers([target.userId]);
      setManualUserId('');
      setStatusMsg(`${target.nickname} さんをグループに追加しました`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'IDでの追加に失敗しました');
    } finally {
      setIsResolvingManualId(false);
    }
  };

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = groupNameDraft.trim();
    if (!clean) return;
    setError('');
    setIsRenaming(true);
    try {
      await onRenameGroup(clean);
      setStatusMsg('グループ名を変更しました');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'グループ名の変更に失敗しました');
    } finally {
      setIsRenaming(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="グループメンバーと招待"
      data-testid="group-members-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88dvh]"
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {roomName} のメンバー ({currentMembers.length}人)
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onRefreshDirectory && (
              <button
                type="button"
                onClick={onRefreshDirectory}
                aria-label="ユーザー一覧を再読み込み"
                title="ユーザー一覧を更新"
                className="min-w-[34px] min-h-[34px] rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="min-w-[34px] min-h-[34px] rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto chat-scroll p-4 space-y-5">
          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}
          {statusMsg && (
            <p role="status" className="text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl">
              {statusMsg}
            </p>
          )}

          {/* Section 1: Add Members from EVERYONE + Friends + direct u_ID */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                <span>メンバーを追加 ({selectedIds.length}人選択中)</span>
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCandidateFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    candidateFilter === 'all'
                      ? 'bg-[#06C755] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  全員から
                </button>
                <button
                  type="button"
                  onClick={() => setCandidateFilter('friends')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    candidateFilter === 'friends'
                      ? 'bg-[#06C755] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  友達のみ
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
                placeholder="名前やu_IDで追加候補を検索..."
                aria-label="追加候補を検索"
                data-testid="group-add-search-input"
                className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 focus:bg-white focus:border-[#06C755] focus:outline-none"
              />
            </div>

            {invitableUsers.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 text-center">
                {searchQuery.trim()
                  ? '一致する追加候補が見つかりません'
                  : candidateFilter === 'friends'
                    ? '未参加の友達はいません（「全員から」も確認できます）'
                    : '未参加のユーザーは見つかりませんでした'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 chat-scroll">
                {invitableUsers.map((user) => {
                  const selected = selectedIds.includes(user.userId);
                  const displayName = friendAliases[user.userId] || user.nickname;
                  const isFriend = friendIdSet.has(user.userId);
                  return (
                    <button
                      key={user.userId}
                      type="button"
                      onClick={() => toggleSelect(user.userId)}
                      data-testid={`group-candidate-${user.userId}`}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 border transition-colors cursor-pointer text-left ${
                        selected
                          ? 'bg-[#06C755]/8 border-[#06C755]/45'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Avatar
                          name={displayName}
                          userId={user.userId}
                          avatarUrl={user.avatarUrl}
                          size="sm"
                          isOwner={user.isOwner}
                          isVip={user.isVip}
                          ownerStyle={user.ownerStyle}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <OwnerName
                              name={displayName}
                              isOwner={user.isOwner}
                              isVip={user.isVip}
                              ownerStyle={user.ownerStyle}
                              ownerTitle={user.ownerTitle}
                              compactBadge
                              className="text-xs font-semibold text-slate-900 truncate"
                            />
                            <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                              {isFriend ? '・友達' : '・全員'}
                            </span>
                          </div>
                          {user.statusMessage && (
                            <p className="text-[10px] text-slate-400 truncate">
                              {user.statusMessage}
                            </p>
                          )}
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

            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={isAdding}
                onClick={() => void handleAddSelected()}
                data-testid="group-add-selected-submit"
                className="w-full min-h-[42px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                {isAdding ? '追加中...' : `${selectedIds.length}人をグループに追加する`}
              </button>
            )}

            <form onSubmit={(e) => void handleAddManualId(e)} className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={manualUserId}
                onChange={(e) => setManualUserId(e.target.value)}
                placeholder="見つからない場合は u_ID で直接追加"
                aria-label="ユーザーIDで直接追加"
                className="flex-1 min-w-0 min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#06C755] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isResolvingManualId || !manualUserId.trim()}
                className="min-h-[36px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-white text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
              >
                {isResolvingManualId ? '検索中' : 'ID追加'}
              </button>
            </form>
          </section>

          {/* Section 2: Current Group Members */}
          <section className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-xs font-bold text-slate-800">
              参加中のメンバー ({currentMembers.length}人)
            </p>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 chat-scroll">
              {currentMembers.map((member) => {
                const isSelf = member.userId === selfProfile.userId;
                return (
                  <div
                    key={member.userId}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Avatar
                        name={member.nickname}
                        userId={member.userId}
                        avatarUrl={member.avatarUrl}
                        size="sm"
                        isOwner={member.isOwner}
                        isVip={member.isVip}
                        ownerStyle={member.ownerStyle}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <OwnerName
                            name={member.nickname}
                            isOwner={member.isOwner}
                            isVip={member.isVip}
                            ownerStyle={member.ownerStyle}
                            ownerTitle={member.ownerTitle}
                            compactBadge
                            className="text-xs font-semibold text-slate-900 truncate"
                          />
                          {isSelf && (
                            <span className="text-[10px] font-bold text-[#059642] shrink-0">
                              （自分）
                            </span>
                          )}
                          {member.isOnlineInRoom && (
                            <span className="w-2 h-2 rounded-full bg-[#06C755] shrink-0" title="オンライン" />
                          )}
                        </div>
                        {member.statusMessage && (
                          <p className="text-[10px] text-slate-400 truncate">
                            {member.statusMessage}
                          </p>
                        )}
                      </div>
                    </div>
                    {!isSelf && onOpenDirectDm && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDirectDm(member.userId, member.nickname);
                        }}
                        className="min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="w-3 h-3 text-[#06C755]" aria-hidden="true" />
                        <span>DM</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Rename / Leave Group */}
          <section className="pt-3 border-t border-slate-100 space-y-2.5">
            <form onSubmit={(e) => void handleRenameSubmit(e)} className="flex gap-2">
              <input
                type="text"
                value={groupNameDraft}
                onChange={(e) => setGroupNameDraft(e.target.value)}
                maxLength={MAX_ROOM_NAME_LENGTH}
                aria-label="グループ名を変更"
                placeholder="グループ名"
                className="flex-1 min-w-0 min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isRenaming || !groupNameDraft.trim() || groupNameDraft.trim() === roomName}
                className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
              >
                {isRenaming ? '保存中' : '名前変更'}
              </button>
            </form>

            {onLeaveGroup && (
              <div>
                {!confirmLeave ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="w-full min-h-[38px] rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>このグループから退出する</span>
                  </button>
                ) : (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 space-y-2">
                    <p className="text-[11px] font-semibold text-rose-800 text-center">
                      本当に「{roomName}」から退出しますか？
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(false)}
                        className="flex-1 min-h-[34px] rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        キャンセル
                      </button>
                      <button
                        type="button"
                        disabled={isLeaving}
                        onClick={() => {
                          setIsLeaving(true);
                          void onLeaveGroup()
                            .then(() => onClose())
                            .catch((err) =>
                              setError(err instanceof Error ? err.message : '退出に失敗しました')
                            )
                            .finally(() => setIsLeaving(false));
                        }}
                        className="flex-1 min-h-[34px] rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        {isLeaving ? '退出中...' : '退出を確定'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
