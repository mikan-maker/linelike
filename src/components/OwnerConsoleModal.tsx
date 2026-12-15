import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  CheckSquare,
  Clock,
  CloudDownload,
  Copy,
  Crown,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  Hash,
  LayoutGrid,
  Lock,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Square,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AI_FRIEND_USER_ID,
  BAN_DURATION_OPTIONS,
  collectDiscoveredUsers,
  DEFAULT_OWNER_TITLE,
  deriveDmRoomId,
  deriveRoomDocId,
  formatBanRemaining,
  formatBytesHuman,
  formatRoomListTime,
  formatServerItemsAsClassicText,
  isUserBanActive,
  loadRecentAccounts,
  OWNER_STYLES,
  sanitizeOwnerTitle,
  SLOW_MODE_OPTIONS,
  type ChatMessage,
  type ChatUserProfile,
  type DiscoveredUserEntry,
  type FriendEntry,
  type OwnerPreferences,
  type OwnerStyleId,
  type RoomPresenceEntry,
  type RoomSummary,
  type ServerResourceCategory,
  type ServerResourceItem,
  type ServerStatusSummary,
  type UserBanRecord,
} from '../utils/chatLogic';
import {
  cancelFriendRequest,
  deleteCustomSticker,
  deleteServerItemsBatch,
  deleteServerRoomWithMessages,
  deleteUserAccountCompletely,
  deleteUsersCompletelyBatch,
  deleteVoomPost,
  fetchMultipleUserProfiles,
  fetchOwnerServerSnapshot,
  fetchUserProfileById,
  purgeTestUsersAndVoomPosts,
  unbanUserAccount,
  unsendMessage,
} from '../services/chatService';
import { migrateLegacyFirebaseToSupabase } from '../services/firebaseMigrationService';
import { Avatar } from './Avatar';
import { OwnerBadgeChip, OwnerName } from './OwnerBadge';

export type OwnerConsoleTab =
  | 'participants'
  | 'users'
  | 'bans'
  | 'rooms'
  | 'server'
  | 'style';

interface OwnerConsoleModalProps {
  isOpen: boolean;
  initialTab?: OwnerConsoleTab;
  prefillBanTarget?: { userId: string; nickname?: string } | null;
  profile: ChatUserProfile;
  ownerPrefs: OwnerPreferences;
  friends: FriendEntry[];
  allUsers?: ChatUserProfile[];
  rooms: RoomSummary[];
  activeRoom: { roomId: string; name: string; type: 'passphrase' | 'dm' | 'group' } | null;
  activeRoomSummary?: RoomSummary | null;
  activeRoomMessages?: ChatMessage[];
  activeRoomPresence?: RoomPresenceEntry[];
  allBans?: UserBanRecord[];
  onClose: () => void;
  onUpdateOwnerPrefs: (next: OwnerPreferences) => Promise<void>;
  onOpenDirectDm: (targetId: string, nicknameHint?: string) => Promise<void>;
  onAddFriend: (targetId: string) => Promise<void>;
  onJoinPassphraseRoom: (passphrase: string) => void;
  onOpenExistingRoom: (room: RoomSummary) => void;
  onSendAnnouncement: (text: string, pinAnnouncement: boolean) => Promise<void>;
  onBanUser?: (params: {
    targetUserId: string;
    durationMs: number;
    durationLabel: string;
    reason: string;
  }) => Promise<void>;
  onUnbanUser?: (targetUserId: string) => Promise<void>;
  onUpdateRoomModeration?: (settings: {
    isLocked?: boolean;
    slowModeSec?: number;
  }) => Promise<void>;
  onUsersChanged?: () => void;
}

export function OwnerConsoleModal({
  isOpen,
  initialTab = 'users',
  prefillBanTarget = null,
  profile,
  ownerPrefs,
  friends,
  allUsers = [],
  rooms,
  activeRoom,
  activeRoomSummary = null,
  activeRoomMessages = [],
  activeRoomPresence = [],
  allBans = [],
  onClose,
  onUpdateOwnerPrefs,
  onOpenDirectDm,
  onAddFriend,
  onJoinPassphraseRoom,
  onOpenExistingRoom,
  onSendAnnouncement,
  onBanUser,
  onUnbanUser,
  onUpdateRoomModeration,
  onUsersChanged,
}: OwnerConsoleModalProps) {
  const [tab, setTab] = useState<OwnerConsoleTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<ChatUserProfile | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [fetchedProfiles, setFetchedProfiles] = useState<Record<string, ChatUserProfile>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [announcementText, setAnnouncementText] = useState('');
  const [pinAnnouncement, setPinAnnouncement] = useState(true);
  const [isSendingAnnouncement, setIsSendingAnnouncement] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [isUpdatingModeration, setIsUpdatingModeration] = useState(false);

  // Timed BAN form state
  const [banTargetId, setBanTargetId] = useState('');
  const [banDurationId, setBanDurationId] = useState<string>(BAN_DURATION_OPTIONS[1].id);
  const [banReason, setBanReason] = useState('');
  const [isSubmittingBan, setIsSubmittingBan] = useState(false);
  const [unbanningId, setUnbanningId] = useState<string | null>(null);
  const [isMigratingFirebase, setIsMigratingFirebase] = useState(false);
  const [migrationBanner, setMigrationBanner] = useState<string | null>(null);

  const [titleDraft, setTitleDraft] = useState(ownerPrefs.ownerTitle || DEFAULT_OWNER_TITLE);
  const [consoleToast, setConsoleToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Owner Server Monitoring & Deletion Console state
  const [serverSnapshot, setServerSnapshot] = useState<ServerStatusSummary | null>(null);
  const [serverLoading, setServerLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverViewMode, setServerViewMode] = useState<'visual' | 'classic'>('visual');
  const [serverCategory, setServerCategory] = useState<'all' | ServerResourceCategory>('all');
  const [serverSearch, setServerSearch] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingItemKey, setDeletingItemKey] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [isPurgingTests, setIsPurgingTests] = useState(false);

  // Multi-select batch deletion state (Users & Server Monitor)
  const [multiSelectUsers, setMultiSelectUsers] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [confirmBatchDeleteUsers, setConfirmBatchDeleteUsers] = useState(false);
  const [isBatchDeletingUsers, setIsBatchDeletingUsers] = useState(false);

  const [multiSelectServer, setMultiSelectServer] = useState(false);
  const [selectedServerKeys, setSelectedServerKeys] = useState<string[]>([]);
  const [confirmBatchDeleteServer, setConfirmBatchDeleteServer] = useState(false);
  const [isBatchDeletingServer, setIsBatchDeletingServer] = useState(false);

  useEffect(() => {
    setTitleDraft(ownerPrefs.ownerTitle || DEFAULT_OWNER_TITLE);
  }, [ownerPrefs.ownerTitle]);

  useEffect(() => {
    if (!isOpen) return;
    if (prefillBanTarget?.userId) {
      setBanTargetId(prefillBanTarget.userId);
      setTab('bans');
    } else {
      setTab(initialTab);
    }
    setNowMs(Date.now());
  }, [initialTab, isOpen, prefillBanTarget]);

  useEffect(() => {
    if (!isOpen || (tab !== 'bans' && tab !== 'participants')) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [isOpen, tab]);

  useEffect(() => {
    if (!consoleToast) return;
    const t = window.setTimeout(() => setConsoleToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [consoleToast]);

  const refreshServerSnapshot = async () => {
    setServerLoading(true);
    setServerError('');
    try {
      const snap = await fetchOwnerServerSnapshot({
        knownRooms: rooms,
        activeRoomId: activeRoom?.roomId,
        knownUsers: allUsers,
      });
      setServerSnapshot(snap);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'サーバー状態の取得に失敗しました');
    } finally {
      setServerLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || tab !== 'server') return;
    void refreshServerSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tab]);

  // Automatically resolve user profiles for any memberIds / readBy / presence / ban IDs
  useEffect(() => {
    if (!isOpen) return;
    const knownUserIds = new Set(allUsers.map((u) => u.userId));
    knownUserIds.add(profile.userId);
    const candidateIds = new Set<string>();
    rooms.forEach((r) => {
      r.memberIds.forEach((id) => candidateIds.add(id));
      if (r.lastSenderId) candidateIds.add(r.lastSenderId);
    });
    activeRoomSummary?.memberIds.forEach((id) => candidateIds.add(id));
    activeRoomPresence.forEach((p) => candidateIds.add(p.userId));
    activeRoomMessages.forEach((m) => {
      candidateIds.add(m.senderId);
      m.readBy.forEach((id) => candidateIds.add(id));
    });
    allBans.forEach((b) => candidateIds.add(b.userId));
    friends.forEach((f) => candidateIds.add(f.friendId));
    const unresolved = Array.from(candidateIds).filter(
      (id) => !fetchedProfiles[id] && !knownUserIds.has(id)
    );
    if (unresolved.length === 0) return;

    let active = true;
    void fetchMultipleUserProfiles(unresolved).then((resolved) => {
      if (!active || Object.keys(resolved).length === 0) return;
      setFetchedProfiles((prev) => ({ ...prev, ...resolved }));
    });
    return () => {
      active = false;
    };
  }, [
    activeRoomMessages,
    activeRoomPresence,
    activeRoomSummary?.memberIds,
    allBans,
    allUsers,
    fetchedProfiles,
    friends,
    isOpen,
    profile.userId,
    rooms,
  ]);

  const recentAccounts = useMemo(() => loadRecentAccounts(), [isOpen]);

  const discoveredUsers = useMemo(
    () =>
      collectDiscoveredUsers({
        selfProfile: profile,
        friends,
        rooms,
        recentAccounts,
        activeRoomMessages,
        fetchedProfiles,
        roomPresence: activeRoomPresence,
        allUsers,
        nowMs,
      }),
    [
      activeRoomMessages,
      activeRoomPresence,
      allUsers,
      fetchedProfiles,
      friends,
      nowMs,
      profile,
      recentAccounts,
      rooms,
    ]
  );

  const activeRoomMeta = useMemo(
    () =>
      activeRoomSummary ??
      (activeRoom ? rooms.find((r) => r.roomId === activeRoom.roomId) ?? null : null),
    [activeRoom, activeRoomSummary, rooms]
  );

  const roomParticipants = useMemo(() => {
    if (!activeRoom) return [];
    const list = collectDiscoveredUsers({
      selfProfile: profile,
      friends: [],
      rooms: activeRoomMeta
        ? [activeRoomMeta]
        : [
            {
              roomId: activeRoom.roomId,
              name: activeRoom.name,
              type: activeRoom.type,
              memberIds: [],
              lastMessageText: '',
              lastSenderId: '',
              lastMessageAtMs: 0,
              isPinned: false,
              pinnedMessageId: '',
              pinnedPreview: '',
              pinnedSenderName: '',
            },
          ],
      recentAccounts: [],
      activeRoomMessages,
      fetchedProfiles,
      roomPresence: activeRoomPresence,
      nowMs,
    });
    return list.filter((u) => u.userId !== AI_FRIEND_USER_ID);
  }, [activeRoom, activeRoomMessages, activeRoomMeta, activeRoomPresence, fetchedProfiles, nowMs, profile]);

  const activeBanMap = useMemo(() => {
    const map = new Map<string, UserBanRecord>();
    for (const b of allBans) {
      if (isUserBanActive(b, nowMs)) {
        map.set(b.userId, b);
      }
    }
    return map;
  }, [allBans, nowMs]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return discoveredUsers;
    return discoveredUsers.filter(
      (u) =>
        u.userId.toLowerCase().includes(q) ||
        u.nickname.toLowerCase().includes(q) ||
        u.statusMessage.toLowerCase().includes(q)
    );
  }, [discoveredUsers, searchQuery]);

  const filteredServerItems = useMemo(() => {
    if (!serverSnapshot) return [];
    const q = serverSearch.trim().toLowerCase();
    return serverSnapshot.items.filter((item) => {
      if (serverCategory !== 'all' && item.category !== serverCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.collectionPath.toLowerCase().includes(q)
      );
    });
  }, [serverCategory, serverSearch, serverSnapshot]);

  const classicServerDumpText = useMemo(() => {
    if (!serverSnapshot) return '';
    return formatServerItemsAsClassicText(filteredServerItems, serverSnapshot);
  }, [filteredServerItems, serverSnapshot]);

  if (!isOpen) return null;

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(value);
      setConsoleToast(`コピーしました: ${value}`);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setConsoleToast('コピーに失敗しました');
    }
  };

  const handleLookupUser = async (e: FormEvent) => {
    e.preventDefault();
    const clean = lookupInput.trim();
    if (!clean) {
      setLookupError('照会したい u_... ID を入力してください');
      return;
    }
    setLookupError('');
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const found = await fetchUserProfileById(clean);
      if (!found) {
        setLookupError(`「${clean}」は見つかりませんでした`);
        return;
      }
      setLookupResult(found);
      setFetchedProfiles((prev) => ({ ...prev, [found.userId]: found }));
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : '照会に失敗しました');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleBroadcastSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!announcementText.trim() || !activeRoom) return;
    setIsSendingAnnouncement(true);
    try {
      await onSendAnnouncement(announcementText.trim(), pinAnnouncement);
      setAnnouncementText('');
      setConsoleToast('公式アナウンスを送信しました');
    } catch {
      setConsoleToast('公式アナウンスの送信に失敗しました');
    } finally {
      setIsSendingAnnouncement(false);
    }
  };

  const handleSubmitBan = async (e: FormEvent) => {
    e.preventDefault();
    if (!onBanUser) return;
    const targetId = banTargetId.trim();
    if (!targetId) {
      setConsoleToast('BAN対象の u_... ID を入力または選択してください');
      return;
    }
    const option =
      BAN_DURATION_OPTIONS.find((opt) => opt.id === banDurationId) ??
      BAN_DURATION_OPTIONS[1];
    setIsSubmittingBan(true);
    try {
      await onBanUser({
        targetUserId: targetId,
        durationMs: option.durationMs,
        durationLabel: option.label,
        reason: banReason.trim(),
      });
      setBanTargetId('');
      setBanReason('');
      setConsoleToast(`${targetId} を「${option.label}」でBANしました`);
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : 'BANの実行に失敗しました');
    } finally {
      setIsSubmittingBan(false);
    }
  };

  const handleUnban = async (targetUserId: string) => {
    if (!onUnbanUser) return;
    setUnbanningId(targetUserId);
    try {
      await onUnbanUser(targetUserId);
      setConsoleToast(`${targetUserId} のBANを解除しました`);
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : 'BAN解除に失敗しました');
    } finally {
      setUnbanningId(null);
    }
  };

  const handleModerationUpdate = async (settings: { isLocked?: boolean; slowModeSec?: number }) => {
    if (!onUpdateRoomModeration || !activeRoom) return;
    setIsUpdatingModeration(true);
    try {
      await onUpdateRoomModeration(settings);
      setConsoleToast('ルーム制限設定を更新しました');
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : '設定変更に失敗しました');
    } finally {
      setIsUpdatingModeration(false);
    }
  };

  const handleExportAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      ownerUserId: profile.userId,
      ownerNickname: profile.nickname,
      discoveredUsers,
      activeBans: allBans,
      rooms: rooms.map((r) => ({
        roomId: r.roomId,
        type: r.type,
        name: r.name,
        memberIds: r.memberIds,
        isLocked: Boolean(r.isLocked),
        slowModeSec: r.slowModeSec ?? 0,
        lastMessageAtMs: r.lastMessageAtMs,
      })),
      activeRoomId: activeRoom?.roomId ?? null,
      activeRoomParticipants: roomParticipants.map((u) => ({
        userId: u.userId,
        nickname: u.nickname,
        isOnlineInRoom: Boolean(u.isOnlineInRoom),
      })),
      activeRoomMessagesCount: activeRoomMessages.length,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `owner_audit_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setConsoleToast('ユーザー＆ルーム一覧(JSON)を保存しました');
  };

  const handleDownloadClassicDump = () => {
    if (!classicServerDumpText) return;
    const blob = new Blob([classicServerDumpText], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `server_status_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setConsoleToast('サーバー状態をクラシックテキスト(.txt)で保存しました');
  };

  const handleDeleteServerItem = async (item: ServerResourceItem) => {
    const key = `${item.category}:${item.collectionPath}:${item.id}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      return;
    }
    setDeletingItemKey(key);
    try {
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
        if (item.id === profile.userId) {
          setConsoleToast('現在ログイン中のオーナー自身のプロフィールは削除できません');
          return;
        }
        await deleteUserAccountCompletely(item.id);
      }
      setConfirmDeleteKey(null);
      setConsoleToast(`サーバーから削除しました (${item.category}: ${item.id})`);
      if (item.category === 'user') {
        onUsersChanged?.();
      }
      await refreshServerSnapshot();
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : '削除に失敗しました');
    } finally {
      setDeletingItemKey(null);
    }
  };

  const handleFullDeleteUser = async (targetUserId: string, nickname: string) => {
    if (confirmDeleteUserId !== targetUserId) {
      setConfirmDeleteUserId(targetUserId);
      return;
    }
    setDeletingUserId(targetUserId);
    try {
      await deleteUserAccountCompletely(targetUserId);
      setConfirmDeleteUserId(null);
      setSelectedUserIds((prev) => prev.filter((id) => id !== targetUserId));
      setConsoleToast(`ユーザー「${nickname}」(${targetUserId}) をサーバーから完全削除しました`);
      onUsersChanged?.();
      if (tab === 'server') {
        await refreshServerSnapshot();
      }
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : 'ユーザー削除に失敗しました');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handlePurgeTestUsersAndPosts = async () => {
    setIsPurgingTests(true);
    try {
      const res = await purgeTestUsersAndVoomPosts();
      setSelectedUserIds([]);
      setConfirmBatchDeleteUsers(false);
      setConsoleToast(
        `テスト整理完了: ユーザー ${res.deletedUsers}人 / VOOM投稿 ${res.deletedPosts}件を削除しました`
      );
      onUsersChanged?.();
      if (tab === 'server') {
        await refreshServerSnapshot();
      }
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : 'テストデータ整理に失敗しました');
    } finally {
      setIsPurgingTests(false);
    }
  };

  const toggleSelectUser = (targetUserId: string) => {
    setConfirmBatchDeleteUsers(false);
    setSelectedUserIds((prev) =>
      prev.includes(targetUserId)
        ? prev.filter((id) => id !== targetUserId)
        : [...prev, targetUserId]
    );
  };

  const handleBatchDeleteUsers = async () => {
    if (selectedUserIds.length === 0) return;
    if (!confirmBatchDeleteUsers) {
      setConfirmBatchDeleteUsers(true);
      return;
    }
    setIsBatchDeletingUsers(true);
    try {
      const res = await deleteUsersCompletelyBatch(selectedUserIds);
      setSelectedUserIds([]);
      setConfirmBatchDeleteUsers(false);
      setConsoleToast(
        res.failedCount > 0
          ? `一括削除完了: ${res.deletedCount}人削除 / ${res.failedCount}人失敗`
          : `選択した ${res.deletedCount}人のアカウントを完全削除しました`
      );
      onUsersChanged?.();
      if (tab === 'server') {
        await refreshServerSnapshot();
      }
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : '一括ユーザー削除に失敗しました');
    } finally {
      setIsBatchDeletingUsers(false);
    }
  };

  const getServerItemKey = (item: ServerResourceItem) =>
    `${item.category}:${item.collectionPath}:${item.id}`;

  const toggleSelectServerItem = (key: string) => {
    setConfirmBatchDeleteServer(false);
    setSelectedServerKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleBatchDeleteServerItems = async () => {
    if (!serverSnapshot || selectedServerKeys.length === 0) return;
    if (!confirmBatchDeleteServer) {
      setConfirmBatchDeleteServer(true);
      return;
    }
    const keySet = new Set(selectedServerKeys);
    const targetItems = serverSnapshot.items.filter((item) => keySet.has(getServerItemKey(item)));
    if (targetItems.length === 0) return;

    setIsBatchDeletingServer(true);
    try {
      const res = await deleteServerItemsBatch({
        items: targetItems,
        currentOwnerId: profile.userId,
      });
      setSelectedServerKeys([]);
      setConfirmBatchDeleteServer(false);
      setConsoleToast(
        res.failedCount > 0
          ? `一括削除完了: ${res.deletedCount}件削除 / ${res.failedCount}件失敗`
          : `選択した ${res.deletedCount}件をサーバーから削除しました`
      );
      if (targetItems.some((item) => item.category === 'user')) {
        onUsersChanged?.();
      }
      await refreshServerSnapshot();
    } catch (err) {
      setConsoleToast(err instanceof Error ? err.message : '一括サーバー削除に失敗しました');
    } finally {
      setIsBatchDeletingServer(false);
    }
  };

  const renderUserCard = (u: DiscoveredUserEntry, context: 'room' | 'global' = 'global') => {
    const isSelf = u.userId === profile.userId;
    const isFriend = friends.some((f) => f.friendId === u.userId);
    const activeBan = activeBanMap.get(u.userId);
    const canMultiSelect = context === 'global' && multiSelectUsers && !isSelf && u.userId.startsWith('u_');
    const isSelected = selectedUserIds.includes(u.userId);
    const sourceBadge =
      u.source === 'self'
        ? 'あなた'
        : u.isOnlineInRoom || u.source === 'presence'
          ? '入室中'
          : u.source === 'friend'
            ? '友達'
            : u.source === 'ai'
              ? 'AI'
              : u.source === 'message'
                ? '発言/既読'
                : u.source === 'recent'
                  ? '履歴アカウント'
                  : 'ルームメンバー';

    return (
      <div
        key={`${context}-${u.userId}`}
        data-testid={`owner-${context}-user-row-${u.userId}`}
        className={`p-3 rounded-2xl border transition-colors space-y-2 ${
          canMultiSelect && isSelected
            ? 'border-rose-400 bg-rose-50/40 ring-1 ring-rose-300'
            : 'border-slate-200 bg-white hover:border-amber-300/80'
        }`}
      >
        <div className="flex items-center gap-3">
          {canMultiSelect && (
            <button
              type="button"
              data-testid={`owner-user-select-${u.userId}`}
              aria-pressed={isSelected}
              aria-label={`${u.nickname} を選択`}
              onClick={() => toggleSelectUser(u.userId)}
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
              }`}
            >
              {isSelected ? (
                <CheckSquare className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Square className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}
          <div className="relative shrink-0">
            <Avatar
              name={u.nickname}
              userId={u.userId}
              avatarUrl={u.avatarUrl}
              size="md"
              isOwner={u.isOwner}
              isVip={u.isVip}
              ownerStyle={u.ownerStyle}
            />
            {u.isOnlineInRoom && (
              <span
                title="現在この部屋に入室中"
                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <OwnerName
                name={u.nickname}
                isOwner={u.isOwner}
                isVip={u.isVip}
                ownerStyle={u.ownerStyle}
                ownerTitle={u.ownerTitle}
                compactBadge
                className="text-sm font-bold text-slate-900"
              />
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  u.isOnlineInRoom
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {sourceBadge}
              </span>
              {activeBan && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                  BAN中 ({formatBanRemaining(activeBan, nowMs)})
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
              <code className="text-[11px] font-mono font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded break-all">
                {u.userId}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy(u.userId)}
                className="min-h-[24px] px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedId === u.userId ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                    <span>済</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>コピー</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {!isSelf && u.userId.startsWith('u_') && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onClose();
                void onOpenDirectDm(u.userId, u.nickname);
              }}
              className="flex-1 min-w-[110px] min-h-[34px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>直接DM</span>
            </button>
            {!isFriend && (
              <button
                type="button"
                onClick={() => {
                  void onAddFriend(u.userId)
                    .then(() => setConsoleToast(`${u.nickname} を友達に追加しました`))
                    .catch((e) =>
                      setConsoleToast(e instanceof Error ? e.message : '追加失敗')
                    );
                }}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#06C755]/15 hover:bg-[#06C755]/25 text-[#059642] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>友達追加</span>
              </button>
            )}
            {onBanUser && (
              activeBan && onUnbanUser ? (
                <button
                  type="button"
                  onClick={() => void handleUnban(u.userId)}
                  className="min-h-[34px] px-2.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>BAN解除</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setBanTargetId(u.userId);
                    setTab('bans');
                  }}
                  className="min-h-[34px] px-2.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>期間BAN</span>
                </button>
              )
            )}
            <button
              type="button"
              disabled={deletingUserId === u.userId}
              data-testid={`owner-delete-user-btn-${u.userId}`}
              onClick={() => void handleFullDeleteUser(u.userId, u.nickname)}
              className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                confirmDeleteUserId === u.userId
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-red-50 border border-slate-200 text-slate-700 hover:text-red-700'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {deletingUserId === u.userId
                  ? '削除中'
                  : confirmDeleteUserId === u.userId
                    ? '確定削除'
                    : '完全削除'}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const banCandidates = discoveredUsers.filter(
    (u) => u.userId !== profile.userId && u.userId !== AI_FRIEND_USER_ID && u.userId.startsWith('u_')
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="オーナーコンソール"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[90dvh] sm:h-auto sm:max-h-[86vh] bg-slate-50 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-amber-300/50 flex flex-col overflow-hidden"
      >
        {/* Luxury Owner Console Header */}
        <header className="shrink-0 bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950 text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-amber-400/50 shadow-lg">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              name={profile.nickname}
              userId={profile.userId}
              avatarUrl={profile.avatarUrl}
              size="md"
              isOwner
              ownerStyle={ownerPrefs.ownerStyle}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-extrabold tracking-tight truncate">
                  オーナーコントロールセンター
                </h2>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-amber-100/85">
                <OwnerName
                  name={profile.nickname}
                  isOwner
                  ownerStyle={ownerPrefs.ownerStyle}
                  ownerTitle={ownerPrefs.ownerTitle}
                  onDarkBg
                  compactBadge
                />
                <span className="text-white/40">|</span>
                <span className="tabular-nums">検出ID: {discoveredUsers.length}件</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="オーナーコンソールを閉じる"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Tabs */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-2 pt-2 flex gap-1 overflow-x-auto chat-scroll">
          {[
            {
              id: 'participants' as const,
              label: `入室者 (${roomParticipants.length})`,
              icon: UserCheck,
            },
            {
              id: 'users' as const,
              label: `全ID (${discoveredUsers.length})`,
              icon: Users,
            },
            {
              id: 'bans' as const,
              label: `BAN (${activeBanMap.size})`,
              icon: ShieldAlert,
            },
            {
              id: 'rooms' as const,
              label: '部屋・制限',
              icon: Megaphone,
            },
            {
              id: 'server' as const,
              label: 'サーバー監視',
              icon: Server,
            },
            {
              id: 'style' as const,
              label: '豪華設定',
              icon: Sparkles,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`owner-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] px-3 rounded-t-xl text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  active
                    ? 'border-amber-500 text-amber-800 bg-amber-50/70'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {consoleToast && (
          <div className="px-4 py-2 bg-slate-900 text-amber-200 text-xs font-semibold text-center">
            {consoleToast}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto chat-scroll p-4 space-y-4">
          {tab === 'participants' && (
            <div className="space-y-3">
              {!activeRoom ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-bold text-slate-800">
                    トークルームが開かれていません
                  </p>
                  <p className="text-xs text-slate-500">
                    トーク画面を開いた状態で確認すると、現在この部屋に入室している人・メンバー全員と u_... コードを一覧表示できます。
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-white border border-amber-200 p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-amber-900 truncate">
                        「{activeRoom.name}」の入室者 &amp; コード一覧
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        現在オンライン:{' '}
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {roomParticipants.filter((u) => u.isOnlineInRoom).length}人
                        </span>{' '}
                        ／ 合計検出:{' '}
                        <span className="font-bold text-slate-800 tabular-nums">
                          {roomParticipants.length}人
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeRoom.roomId)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-[10px] font-mono text-slate-700 hover:bg-amber-50 cursor-pointer shrink-0"
                    >
                      roomIdコピー
                    </button>
                  </div>

                  {roomParticipants.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
                      この部屋の入室者情報がまだありません
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {roomParticipants.map((u) => renderUserCard(u, 'room'))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'users' && (
            <>
              {/* Direct u_... Supabase User Lookup */}
              <form
                onSubmit={(e) => void handleLookupUser(e)}
                className="rounded-2xl bg-white border border-amber-200 p-3.5 space-y-2.5 shadow-xs"
              >
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>任意の u_... ID を直接照会・DM・BAN</span>
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    placeholder="例: u_m8abc123_xyz"
                    className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-mono text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                  >
                    {lookupLoading ? '照会中' : '照会'}
                  </button>
                </div>
                {lookupError && (
                  <p className="text-xs text-red-600 font-medium">{lookupError}</p>
                )}
                {lookupResult && (
                  <div className="pt-2 border-t border-slate-100">
                    {renderUserCard({
                      userId: lookupResult.userId,
                      nickname: lookupResult.nickname,
                      avatarUrl: lookupResult.avatarUrl,
                      statusMessage: lookupResult.statusMessage,
                      source: 'room',
                      isOwner: Boolean(lookupResult.isOwner),
                      isVip: Boolean(lookupResult.isVip),
                      ownerStyle: lookupResult.ownerStyle,
                      ownerTitle: lookupResult.ownerTitle,
                      roomIds: [deriveDmRoomId(profile.userId, lookupResult.userId)],
                      lastSeenAtMs: Date.now(),
                    })}
                  </div>
                )}
              </form>

              {/* Filter Discovered Users */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ユーザー名・u_... ID で絞り込み"
                    className="w-full min-h-[40px] rounded-xl bg-white border border-slate-200 pl-9 pr-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportAuditJson}
                  className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>JSON出力</span>
                </button>
              </div>

              {/* One-click Test User & Test VOOM Cleanup Banner + Multi-select Batch Deletion */}
              <div className="rounded-2xl bg-rose-50/80 border border-rose-200 px-3.5 py-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-rose-900">
                      テストアカウント整理・複数選択一括削除
                    </p>
                    <p className="text-[11px] text-rose-700">
                      「テスト」「テスト太郎」等の一括整理や、任意のアカウントを複数選んで削除できます
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      data-testid="owner-users-multiselect-toggle"
                      onClick={() => {
                        setMultiSelectUsers((prev) => {
                          const next = !prev;
                          if (!next) {
                            setSelectedUserIds([]);
                            setConfirmBatchDeleteUsers(false);
                          }
                          return next;
                        });
                      }}
                      className={`min-h-[34px] px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        multiSelectUsers
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-rose-200 text-rose-800 hover:bg-rose-100'
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{multiSelectUsers ? '複数選択中' : '複数選択'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPurgingTests}
                      data-testid="owner-purge-tests-btn"
                      onClick={() => void handlePurgeTestUsersAndPosts()}
                      className="min-h-[34px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isPurgingTests ? '整理中...' : 'テストを一括削除'}</span>
                    </button>
                  </div>
                </div>

                {multiSelectUsers && (
                  <div
                    data-testid="owner-users-batch-toolbar"
                    className="pt-2 border-t border-rose-200/80 flex items-center justify-between gap-2 flex-wrap"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-extrabold text-rose-900 tabular-nums">
                        選択中: {selectedUserIds.length}人
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const selectable = filteredUsers
                            .filter(
                              (u) => u.userId !== profile.userId && u.userId.startsWith('u_')
                            )
                            .map((u) => u.userId);
                          setSelectedUserIds(selectable);
                          setConfirmBatchDeleteUsers(false);
                        }}
                        className="min-h-[28px] px-2.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-[11px] font-semibold text-rose-900 cursor-pointer"
                      >
                        表示中を全選択
                      </button>
                      {selectedUserIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUserIds([]);
                            setConfirmBatchDeleteUsers(false);
                          }}
                          className="min-h-[28px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-600 cursor-pointer"
                        >
                          選択解除
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {confirmBatchDeleteUsers && (
                        <button
                          type="button"
                          onClick={() => setConfirmBatchDeleteUsers(false)}
                          className="min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          取消
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={selectedUserIds.length === 0 || isBatchDeletingUsers}
                        data-testid="owner-users-batch-delete-btn"
                        onClick={() => void handleBatchDeleteUsers()}
                        className={`min-h-[30px] px-3 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                          confirmBatchDeleteUsers
                            ? 'bg-red-700 hover:bg-red-800 text-white shadow-xs'
                            : 'bg-rose-600 hover:bg-rose-700 text-white'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isBatchDeletingUsers
                            ? '一括削除中...'
                            : confirmBatchDeleteUsers
                              ? `確定削除 (${selectedUserIds.length}人)`
                              : `選択削除 (${selectedUserIds.length}人)`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {filteredUsers.map((u) => renderUserCard(u, 'global'))}
              </div>
            </>
          )}

          {tab === 'bans' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void handleSubmitBan(e)}
                className="rounded-2xl bg-white border border-red-200 p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-center gap-2">
                  <Ban className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                  <h3 className="text-xs font-extrabold text-slate-900">
                    一定期間BAN（発言・投稿の全体利用制限）
                  </h3>
                </div>

                <div>
                  <label
                    htmlFor="ban-target-id"
                    className="block text-[11px] font-bold text-slate-700 mb-1"
                  >
                    対象ユーザーの u_... コード
                  </label>
                  <input
                    id="ban-target-id"
                    type="text"
                    value={banTargetId}
                    onChange={(e) => setBanTargetId(e.target.value)}
                    placeholder="u_..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-mono text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                  {banCandidates.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {banCandidates.slice(0, 8).map((c) => (
                        <button
                          key={c.userId}
                          type="button"
                          onClick={() => setBanTargetId(c.userId)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                            banTargetId === c.userId
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-slate-50 hover:bg-red-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {c.nickname} ({c.userId.slice(0, 10)}...)
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-bold text-slate-700 mb-1.5">BAN期間を選択</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BAN_DURATION_OPTIONS.map((opt) => {
                      const active = banDurationId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBanDurationId(opt.id)}
                          className={`min-h-[36px] px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-red-600 text-white border-red-600 shadow-xs'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ban-reason-input"
                    className="block text-[11px] font-bold text-slate-700 mb-1"
                  >
                    理由メモ（任意・対象者に表示）
                  </label>
                  <input
                    id="ban-reason-input"
                    type="text"
                    value={banReason}
                    onChange={(e) => setBanReason(e.target.value)}
                    maxLength={120}
                    placeholder="例: スパム・連投のため一時制限"
                    className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!onBanUser || !banTargetId.trim() || isSubmittingBan}
                  className="w-full min-h-[42px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Ban className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmittingBan ? '適用中...' : 'この期間でBANを実行'}</span>
                </button>
              </form>

              {/* Active / Recent BANs List */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  現在のBANリスト ({allBans.length}件)
                </p>
                {allBans.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center text-xs text-slate-500">
                    現在BANされているユーザーはいません
                  </div>
                ) : (
                  allBans.map((b) => {
                    const resolved =
                      discoveredUsers.find((u) => u.userId === b.userId) ??
                      fetchedProfiles[b.userId];
                    const active = isUserBanActive(b, nowMs);
                    return (
                      <div
                        key={b.userId}
                        className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                          active ? 'bg-red-50/70 border-red-200' : 'bg-white border-slate-200 opacity-75'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">
                              {resolved?.nickname || b.userId}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                active ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {active ? formatBanRemaining(b, nowMs) : '期限終了'}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              ({b.durationLabel})
                            </span>
                          </div>
                          <code className="block text-[10px] font-mono text-slate-700 break-all">
                            {b.userId}
                          </code>
                          {b.reason && (
                            <p className="text-[11px] text-red-700 font-medium">
                              理由: {b.reason}
                            </p>
                          )}
                        </div>
                        {onUnbanUser && (
                          <button
                            type="button"
                            disabled={unbanningId === b.userId}
                            onClick={() => void handleUnban(b.userId)}
                            className="min-h-[34px] px-3 rounded-xl bg-white hover:bg-emerald-50 border border-slate-300 text-slate-800 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <ShieldOff className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            <span>{unbanningId === b.userId ? '解除中' : '解除'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'rooms' && (
            <div className="space-y-4">
              {/* Room Lock & Slow Mode Moderation Controls */}
              <div className="rounded-2xl bg-white border border-amber-200 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>ルーム制限設定（ロック・低速モード）</span>
                  </p>
                  <span className="text-[11px] font-semibold text-slate-500 truncate max-w-[160px]">
                    {activeRoom ? activeRoom.name : '部屋未選択'}
                  </span>
                </div>

                {!activeRoom ? (
                  <p className="text-xs text-slate-500">
                    先にトークルームを開くと、この部屋の発言ロックと低速モードを設定できます。
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex items-center gap-2 min-w-0">
                        {activeRoomMeta?.isLocked ? (
                          <Lock className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                        ) : (
                          <Unlock className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">
                            発言ロック（閲覧専用モード）
                          </p>
                          <p className="text-[11px] text-slate-500">
                            ONにするとオーナー以外の送信を一時停止できます
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        disabled={isUpdatingModeration}
                        aria-checked={Boolean(activeRoomMeta?.isLocked)}
                        aria-label="ルーム発言ロックを切り替え"
                        onClick={() =>
                          void handleModerationUpdate({
                            isLocked: !activeRoomMeta?.isLocked,
                          })
                        }
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                          activeRoomMeta?.isLocked ? 'bg-red-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            activeRoomMeta?.isLocked ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                        <span>低速モード（一般ユーザーの連投間隔制限）</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {SLOW_MODE_OPTIONS.map((opt) => {
                          const currentSlow = activeRoomMeta?.slowModeSec ?? 0;
                          const selected = currentSlow === opt.seconds;
                          return (
                            <button
                              key={opt.seconds}
                              type="button"
                              disabled={isUpdatingModeration}
                              onClick={() =>
                                void handleModerationUpdate({ slowModeSec: opt.seconds })
                              }
                              className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Official Owner Broadcast in Active Room */}
              <form
                onSubmit={(e) => void handleBroadcastSubmit(e)}
                className="rounded-2xl bg-gradient-to-br from-amber-50 to-white border border-amber-300/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                    <Megaphone className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>オーナー公式アナウンス送信</span>
                  </p>
                  <span className="text-[11px] font-semibold text-slate-600 truncate max-w-[180px]">
                    対象: {activeRoom ? activeRoom.name : 'トーク未選択'}
                  </span>
                </div>
                <textarea
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  rows={3}
                  disabled={!activeRoom}
                  placeholder={
                    activeRoom
                      ? '「👑 【OWNER 公式アナウンス】」付きで送信します...'
                      : '先に右側/画面でトークを開くと送信できます'
                  }
                  className="w-full rounded-xl border border-amber-200 bg-white p-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none disabled:opacity-50"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pinAnnouncement}
                      onChange={(e) => setPinAnnouncement(e.target.checked)}
                      className="rounded border-slate-300 accent-amber-500"
                    />
                    <span>送信と同時に上部ピン留めする</span>
                  </label>
                  <button
                    type="submit"
                    disabled={!activeRoom || !announcementText.trim() || isSendingAnnouncement}
                    className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:opacity-95 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer shadow-xs"
                  >
                    {isSendingAnnouncement ? '送信中...' : '公式アナウンス送信'}
                  </button>
                </div>
              </form>

              {/* Quick Passphrase Room Jump */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = passphraseInput.trim();
                  if (!clean) return;
                  onClose();
                  onJoinPassphraseRoom(clean);
                }}
                className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2"
              >
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-[#52709E]" aria-hidden="true" />
                  <span>合言葉ルーム・クイック潜入</span>
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={passphraseInput}
                    onChange={(e) => setPassphraseInput(e.target.value)}
                    placeholder="合言葉を入力..."
                    className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    入室
                  </button>
                </div>
                {passphraseInput.trim() && (
                  <p className="text-[10px] font-mono text-slate-500">
                    導出roomId: {deriveRoomDocId(passphraseInput.trim())}
                  </p>
                )}
              </form>

              {/* Rooms + Member IDs Inspector */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  参加ルーム・メンバーID一覧 ({rooms.length})
                </p>
                {rooms.map((r) => (
                  <div
                    key={r.roomId}
                    className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900 truncate">{r.name}</p>
                          {r.isLocked && (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-bold">
                              ロック中
                            </span>
                          )}
                          {(r.slowModeSec ?? 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                              低速{r.slowModeSec}s
                            </span>
                          )}
                        </div>
                        <code className="text-[10px] font-mono text-slate-500 break-all">
                          roomId: {r.roomId} ({r.type})
                        </code>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {r.lastMessageAtMs > 0 && (
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {formatRoomListTime(r.lastMessageAtMs)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenExistingRoom(r);
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg bg-[#06C755] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          開く
                        </button>
                      </div>
                    </div>
                    {r.memberIds.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                        {r.memberIds.map((mid) => {
                          const resolved = discoveredUsers.find((u) => u.userId === mid);
                          return (
                            <button
                              key={mid}
                              type="button"
                              onClick={() => void handleCopy(mid)}
                              className="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-[10px] font-mono text-amber-900 cursor-pointer"
                              title="クリックでIDコピー"
                            >
                              {resolved && resolved.nickname !== mid
                                ? `${resolved.nickname} (${mid})`
                                : mid}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'server' && (
            <div className="space-y-4">
              {/* Server Health & Measured Load Banner */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Database className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                    <h3 className="text-xs font-extrabold text-slate-900">
                      サーバー負荷＆データ管理コンソール
                    </h3>
                    {serverSnapshot && (
                      <span
                        data-testid="server-load-badge"
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          serverSnapshot.loadLevel === 'heavy'
                            ? 'bg-red-100 text-red-700'
                            : serverSnapshot.loadLevel === 'elevated'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {serverSnapshot.loadLevel === 'heavy'
                          ? '高負荷 (要整理)'
                          : serverSnapshot.loadLevel === 'elevated'
                            ? '注意 (やや増加)'
                            : '安定・余裕あり'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={isMigratingFirebase}
                      data-testid="server-migrate-firebase-btn"
                      onClick={async () => {
                        setIsMigratingFirebase(true);
                        setMigrationBanner('旧Firebaseデータを読み込み中...');
                        try {
                          const res = await migrateLegacyFirebaseToSupabase((s) =>
                            setMigrationBanner(s)
                          );
                          setMigrationBanner(res.message);
                          if (res.ok) {
                            onUsersChanged?.();
                            void refreshServerSnapshot();
                          }
                        } finally {
                          setIsMigratingFirebase(false);
                        }
                      }}
                      className="min-h-[34px] px-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 disabled:opacity-50 text-sky-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <CloudDownload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isMigratingFirebase ? '移行中...' : '旧データ復元'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPurgingTests}
                      data-testid="server-purge-tests-btn"
                      onClick={() => void handlePurgeTestUsersAndPosts()}
                      className="min-h-[34px] px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isPurgingTests ? '整理中' : 'テスト削除'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={serverLoading}
                      onClick={() => void refreshServerSnapshot()}
                      className="min-h-[34px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${serverLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{serverLoading ? '計測中...' : '再計測'}</span>
                    </button>
                  </div>
                </div>

                {migrationBanner && (
                  <p className="text-[11px] leading-relaxed font-medium text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2">
                    {migrationBanner}
                  </p>
                )}

                {serverError && (
                  <p className="text-xs text-red-600 font-medium">{serverError}</p>
                )}

                {serverSnapshot && (
                  <>
                    {/* Supabase Free 500 MB Capacity & Remaining Estimate */}
                    <div
                      data-testid="server-quota-card"
                      className="rounded-xl bg-slate-900 text-white p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                        <span className="font-bold text-slate-200">
                          残りサーバー容量（Supabase Free 500 MB 基準・通信無制限）
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] text-emerald-300 tabular-nums">
                          高速計測: {serverSnapshot.elapsedMs}ms
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#06C755] to-sky-400 transition-all"
                          style={{
                            width: `${Math.max(
                              2,
                              Math.min(100, 100 - serverSnapshot.remainingPercent)
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums flex-wrap">
                        <span className="text-slate-300">
                          推定DB使用量: {formatBytesHuman(serverSnapshot.estimatedDatabaseBytes)} /{' '}
                          {formatBytesHuman(serverSnapshot.quotaBytes)}
                        </span>
                        <span className="font-extrabold text-[#8DE055]">
                          残り約 {formatBytesHuman(serverSnapshot.remainingBytes)} (
                          {serverSnapshot.remainingPercent}%)
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {formatBytesHuman(serverSnapshot.estimatedTotalBytes)}
                        </p>
                        <p className="text-[10px] text-slate-500">サンプル容量</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {serverSnapshot.counts.users}人
                        </p>
                        <p className="text-[10px] text-slate-500">登録ユーザー総数</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {serverSnapshot.counts.voomPosts}件 / {serverSnapshot.counts.customStickers}枚
                        </p>
                        <p className="text-[10px] text-slate-500">VOOM投稿 / スタンプ</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {serverSnapshot.counts.sampledMessages}件
                        </p>
                        <p className="text-[10px] text-slate-500">
                          抽出メッセージ ({serverSnapshot.counts.rooms}室)
                        </p>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      計測時刻: {new Date(serverSnapshot.sampledAtMs).toLocaleString('ja-JP')} ・ 申請 {serverSnapshot.counts.friendRequests}件 ・ BAN {serverSnapshot.counts.bans}件
                    </p>
                  </>
                )}
              </div>

              {/* View Mode Switcher (Visual vs Classic Text) + Search + Category Filter */}
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label="サーバー表示形式切り替え"
                    className="inline-flex rounded-xl bg-slate-100 p-1 gap-1"
                  >
                    <button
                      type="button"
                      data-testid="server-view-visual"
                      onClick={() => setServerViewMode('visual')}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        serverViewMode === 'visual'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ビジュアル一覧</span>
                    </button>
                    <button
                      type="button"
                      data-testid="server-view-classic"
                      onClick={() => setServerViewMode('classic')}
                      className={`min-h-[32px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        serverViewMode === 'classic'
                          ? 'bg-slate-900 text-emerald-300 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>クラシック版テキスト表示</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      data-testid="server-multiselect-toggle"
                      onClick={() => {
                        setMultiSelectServer((prev) => {
                          const next = !prev;
                          if (!next) {
                            setSelectedServerKeys([]);
                            setConfirmBatchDeleteServer(false);
                          }
                          return next;
                        });
                      }}
                      className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer border ${
                        multiSelectServer
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{multiSelectServer ? '複数選択中' : '複数選択'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!classicServerDumpText}
                      onClick={handleDownloadClassicDump}
                      className="min-h-[32px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-45 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>.txt保存</span>
                    </button>
                  </div>
                </div>

                {multiSelectServer && (
                  <div
                    data-testid="server-batch-toolbar"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 flex items-center justify-between gap-2 flex-wrap"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-extrabold text-rose-900 tabular-nums">
                        選択中: {selectedServerKeys.length}件
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const selectable = filteredServerItems
                            .filter((item) => !(item.category === 'user' && item.id === profile.userId))
                            .map((item) => getServerItemKey(item));
                          setSelectedServerKeys(selectable);
                          setConfirmBatchDeleteServer(false);
                        }}
                        className="min-h-[28px] px-2.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-[11px] font-semibold text-rose-900 cursor-pointer"
                      >
                        表示中を全選択
                      </button>
                      {selectedServerKeys.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedServerKeys([]);
                            setConfirmBatchDeleteServer(false);
                          }}
                          className="min-h-[28px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-600 cursor-pointer"
                        >
                          選択解除
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {confirmBatchDeleteServer && (
                        <button
                          type="button"
                          onClick={() => setConfirmBatchDeleteServer(false)}
                          className="min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          取消
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={selectedServerKeys.length === 0 || isBatchDeletingServer}
                        data-testid="server-batch-delete-btn"
                        onClick={() => void handleBatchDeleteServerItems()}
                        className={`min-h-[30px] px-3 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-45 ${
                          confirmBatchDeleteServer
                            ? 'bg-red-700 hover:bg-red-800 text-white shadow-xs'
                            : 'bg-rose-600 hover:bg-rose-700 text-white'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isBatchDeletingServer
                            ? '一括削除中...'
                            : confirmBatchDeleteServer
                              ? `確定削除 (${selectedServerKeys.length}件)`
                              : `選択削除 (${selectedServerKeys.length}件)`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="relative flex items-center">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={serverSearch}
                    onChange={(e) => setServerSearch(e.target.value)}
                    placeholder="ID・本文・投稿者名・パスで絞り込み..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto chat-scroll pb-0.5">
                  {(
                    [
                      { id: 'all', label: 'すべて' },
                      { id: 'message', label: 'メッセージ' },
                      { id: 'voom', label: 'VOOM' },
                      { id: 'sticker', label: 'スタンプ' },
                      { id: 'room', label: 'ルーム' },
                      { id: 'request', label: '申請' },
                      { id: 'ban', label: 'BAN' },
                      { id: 'user', label: 'ユーザー' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setServerCategory(cat.id)}
                      className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                        serverCategory === cat.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {serverLoading && !serverSnapshot ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
                  サーバー上のデータ状態を取得しています...
                </div>
              ) : filteredServerItems.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs text-slate-500">
                  条件に一致するサーバーアイテムがありません
                </div>
              ) : serverViewMode === 'classic' ? (
                <div className="space-y-3">
                  <pre
                    data-testid="server-classic-dump"
                    className="rounded-2xl bg-slate-950 text-emerald-300 border border-slate-800 p-3.5 text-[11px] font-mono leading-relaxed overflow-x-auto whitespace-pre"
                  >
                    {classicServerDumpText}
                  </pre>

                  {/* Classic Monospaced Direct Deletion Rows */}
                  <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 space-y-1.5 font-mono text-[11px] text-slate-200">
                    <p className="text-[10px] text-amber-300 font-bold pb-1 border-b border-slate-800">
                      [CLASSIC DELETE COMMANDS] 対象を選択してサーバーから削除:
                    </p>
                    {filteredServerItems.map((item, idx) => {
                      const key = getServerItemKey(item);
                      const isSelfUser = item.category === 'user' && item.id === profile.userId;
                      const confirming = confirmDeleteKey === key;
                      const deleting = deletingItemKey === key;
                      const isSelected = selectedServerKeys.includes(key);
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 py-1 border-b border-slate-900 last:border-b-0"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {multiSelectServer && !isSelfUser && (
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => toggleSelectServerItem(key)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 cursor-pointer ${
                                  isSelected
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-800 text-slate-400 hover:text-white'
                                }`}
                              >
                                {isSelected ? '[x]' : '[ ]'}
                              </button>
                            )}
                            <div className="min-w-0 truncate">
                              <span className="text-slate-500">
                                [{String(idx + 1).padStart(3, '0')}]
                              </span>{' '}
                              <span className="text-amber-300 uppercase">[{item.category}]</span>{' '}
                              <span className="text-white">{item.title}</span>{' '}
                              <span className="text-slate-400">
                                ({item.collectionPath}/{item.id}) {formatBytesHuman(item.sizeBytes)}
                              </span>
                            </div>
                          </div>
                          {isSelfUser ? (
                            <span className="text-[10px] text-slate-500 shrink-0">[SELF]</span>
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              {confirming && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                                >
                                  [CANCEL]
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => void handleDeleteServerItem(item)}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                  confirming
                                    ? 'bg-red-600 text-white'
                                    : 'bg-red-950 hover:bg-red-900 text-red-300 border border-red-800'
                                }`}
                              >
                                {deleting ? '[DEL...]' : confirming ? '[CONFIRM DEL]' : '[DEL]'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredServerItems.map((item) => {
                    const key = getServerItemKey(item);
                    const isSelfUser = item.category === 'user' && item.id === profile.userId;
                    const confirming = confirmDeleteKey === key;
                    const deleting = deletingItemKey === key;
                    const isSelected = selectedServerKeys.includes(key);
                    return (
                      <div
                        key={key}
                        data-testid={`server-item-${item.category}-${item.id}`}
                        className={`rounded-2xl border p-3 flex items-start justify-between gap-3 ${
                          multiSelectServer && isSelected
                            ? 'bg-rose-50/40 border-rose-400 ring-1 ring-rose-300'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          {multiSelectServer && !isSelfUser && (
                            <button
                              type="button"
                              data-testid={`server-select-${item.category}-${item.id}`}
                              aria-pressed={isSelected}
                              aria-label={`${item.title} を選択`}
                              onClick={() => toggleSelectServerItem(key)}
                              className={`w-7 h-7 mt-0.5 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                              }`}
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Square className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                          )}
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt=""
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold uppercase">
                                {item.category}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-bold tabular-nums">
                                {formatBytesHuman(item.sizeBytes)}
                              </span>
                              {item.createdAtMs > 0 && (
                                <span className="text-[10px] text-slate-400 tabular-nums">
                                  {formatRoomListTime(item.createdAtMs)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-slate-600 line-clamp-2 break-all">
                              {item.subtitle}
                            </p>
                            <code className="block text-[10px] font-mono text-slate-400 break-all">
                              {item.collectionPath}/{item.id}
                            </code>
                          </div>
                        </div>

                        {isSelfUser ? (
                          <span className="px-2 py-1 rounded-lg bg-slate-100 text-[10px] font-semibold text-slate-500 shrink-0">
                            使用中
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => void handleDeleteServerItem(item)}
                              className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                confirming
                                  ? 'bg-red-600 text-white shadow-xs'
                                  : 'bg-red-50 hover:bg-red-100 border border-red-200 text-red-700'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{deleting ? '削除中' : confirming ? '確定削除' : '削除'}</span>
                            </button>
                            {confirming && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="min-h-[26px] px-2 rounded-lg bg-slate-100 text-[10px] font-semibold text-slate-600 cursor-pointer"
                              >
                                取消
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'style' && (
            <div className="space-y-4">
              {/* Preview Banner */}
              <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 p-4 text-white flex items-center gap-3.5 shadow-md">
                <Avatar
                  name={profile.nickname}
                  userId={profile.userId}
                  avatarUrl={profile.avatarUrl}
                  size="lg"
                  isOwner
                  ownerStyle={ownerPrefs.ownerStyle}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-amber-200/80 mb-0.5">
                    相手側の画面・トークでの表示プレビュー
                  </p>
                  <OwnerName
                    name={profile.nickname}
                    isOwner
                    ownerStyle={ownerPrefs.ownerStyle}
                    ownerTitle={titleDraft || DEFAULT_OWNER_TITLE}
                    onDarkBg
                    className="text-base"
                  />
                </div>
              </div>

              {/* Aura & Ring Style Picker */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  オーナーオーラ＆名前の豪華スタイル
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {OWNER_STYLES.map((style) => {
                    const active = ownerPrefs.ownerStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() =>
                          void onUpdateOwnerPrefs({
                            ...ownerPrefs,
                            ownerStyle: style.id as OwnerStyleId,
                          })
                        }
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                          active
                            ? 'border-amber-500 bg-amber-50/80 ring-2 ring-amber-400/50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <Avatar
                          name={profile.nickname}
                          userId={profile.userId}
                          avatarUrl={profile.avatarUrl}
                          size="md"
                          isOwner
                          ownerStyle={style.id}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {style.label}
                            </span>
                            <OwnerBadgeChip
                              ownerStyle={style.id}
                              ownerTitle={style.badgeIcon}
                              compact
                            />
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {style.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Owner Title Badge */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean =
                    sanitizeOwnerTitle(titleDraft) || DEFAULT_OWNER_TITLE;
                  void onUpdateOwnerPrefs({
                    ...ownerPrefs,
                    ownerTitle: clean,
                  }).then(() => setConsoleToast('オーナー称号を更新しました'));
                }}
                className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2"
              >
                <label
                  htmlFor="console-owner-title"
                  className="block text-xs font-bold text-slate-800"
                >
                  オーナー称号バッジテキスト（最大24文字）
                </label>
                <div className="flex gap-2">
                  <input
                    id="console-owner-title"
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    maxLength={24}
                    placeholder="例: OWNER / 開発者 / VIP"
                    className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                  >
                    変更
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['OWNER', 'オーナー', '管理人', '開発者', 'ADMIN'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setTitleDraft(preset);
                        void onUpdateOwnerPrefs({
                          ...ownerPrefs,
                          ownerTitle: preset,
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </form>

              {/* Inline u_... ID Display Toggle */}
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                    {ownerPrefs.showInlineUserIds ? (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      トーク・友達・一覧に相手の u_... ID を常時表示
                    </p>
                    <p className="text-[11px] text-slate-500">
                      OFFにすると画面上はスッキリし、タップ詳細やコンソールでのみ確認できます
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ownerPrefs.showInlineUserIds}
                  aria-label="u_ IDの常時表示を切り替え"
                  onClick={() =>
                    void onUpdateOwnerPrefs({
                      ...ownerPrefs,
                      showInlineUserIds: !ownerPrefs.showInlineUserIds,
                    })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                    ownerPrefs.showInlineUserIds ? 'bg-amber-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      ownerPrefs.showInlineUserIds ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
