import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Hash, MessageCircle, MessageCirclePlus, Sparkles } from 'lucide-react';
import { BookmarksAndSearchModal } from './components/BookmarksAndSearchModal';
import { BottomTabBar, type HomeTab } from './components/BottomTabBar';
import { CreateGroupModal } from './components/CreateGroupModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsTab } from './components/FriendsTab';
import { MiniGamesHub } from './components/MiniGamesHub';
import { NicknameModal } from './components/NicknameModal';
import { NotificationBanner, type ActiveInAppBanner } from './components/NotificationBanner';
import { NotificationsInboxModal } from './components/NotificationsInboxModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OwnerConsoleModal, type OwnerConsoleTab } from './components/OwnerConsoleModal';
import { PassphraseRoomModal } from './components/PassphraseRoomModal';
import { QrCodeModal } from './components/QrCodeModal';
import { QuickSwitcherModal } from './components/QuickSwitcherModal';
import { SettingsTab } from './components/SettingsTab';
import { TalkRoomScreen } from './components/TalkRoomScreen';
import { TalksTab } from './components/TalksTab';
import { UtilitySuiteModal } from './components/UtilitySuiteModal';
import { VersionBadge } from './components/VersionBadge';
import { VoomTab } from './components/VoomTab';
import { setCustomStickerResolver, setCustomStickersRegistry } from './data/stickers';
import {
  acceptFriendRequest,
  addFriendById,
  banUserAccount,
  cancelFriendRequest,
  countUnreadMessagesOnce,
  createGroupRoom,
  createScheduledMessage,
  declineFriendRequest,
  deleteScheduledMessage,
  ensureRoomExists,
  fetchAllRegisteredUsers,
  fetchCustomStickerById,
  fetchUserProfileById,
  forwardMessageToRoom,
  invalidateRegisteredUsersCache,
  leaveGroupRoom,
  saveUserPushSubscription,
  sendFriendRequest,
  sendOwnerAnnouncement,
  sendTextMessage,
  setUserLoginPassword,
  subscribeToAllBans,
  subscribeToCustomStickers,
  subscribeToFriends,
  subscribeToIncomingFriendRequests,
  subscribeToMyRooms,
  subscribeToOutgoingFriendRequests,
  subscribeToScheduledMessages,
  subscribeToUserBan,
  subscribeToVoomPosts,
  syncUserProfileToCloud,
  toggleRoomPinned,
  unbanUserAccount,
  updateRoomModerationSettings,
  verifyUserLoginCredentials,
} from './services/chatService';
import {
  AI_FRIEND_PROFILE,
  AI_FRIEND_USER_ID,
  appendNotificationHistoryItem,
  buildInviteShareUrl,
  computeBanUntilMs,
  computeTotalUnreadCount,
  CURRENT_OWNER_EPOCH,
  DEFAULT_OWNER_PREFERENCES,
  DEFAULT_OWNER_TITLE,
  deriveDmRoomId,
  deriveKeepMemoRoomId,
  deriveRoomDocId,
  getInviteUserIdFromSearch,
  getMessagePreviewText,
  getRoomNameFromSearch,
  hasRoomParamInSearch,
  isEffectiveOwner,
  isKeepMemoRoom,
  isRoomUnread,
  isVoomStoryActive,
  loadBookmarkedMessages,
  loadChatPreferences,
  loadFavoriteFriendIds,
  loadFriendAliases,
  loadMutedRoomIds,
  loadNotificationHistory,
  loadOwnerPreferences,
  loadRoomReadMap,
  loadStealthMode,
  loadStoredUserProfile,
  loadVipPreferences,
  markAllNotificationsRead,
  saveChatPreferences,
  saveFriendAlias,
  saveMultipleRoomsReadTimestamp,
  saveNotificationHistory,
  saveOwnerPreferences,
  saveRoomReadTimestamp,
  saveStealthMode,
  saveUserProfile,
  saveVipPreferences,
  shouldNotifyIncomingMessage,
  shouldTriggerInAppNotification,
  toggleBookmarkMessage,
  toggleFavoriteFriend,
  toggleMutedRoom,
  verifyOwnerPassword,
  verifyVipPassword,
  type AppNotificationItem,
  type BookmarkedMessageItem,
  type ChatMessage,
  type ChatPreferences,
  type ChatUserProfile,
  type FriendEntry,
  type FriendRequestEntry,
  type OwnerPreferences,
  type RoomPresenceEntry,
  type RoomSummary,
  type ScheduledMessage,
  type UserBanRecord,
  type VipPreferences,
  type VoomPost,
} from './utils/chatLogic';
import {
  getNotificationPermissionState,
  showChatOsNotification,
  subscribeDeviceToWebPush,
  updateAppBadge,
} from './utils/notifications';
import { playReceiveChimeSound } from './utils/soundEffects';

interface ActiveRoomState {
  roomId: string;
  name: string;
  type: 'passphrase' | 'dm' | 'group';
}

function ChatAppContent() {
  const [userProfile, setUserProfile] = useState<ChatUserProfile | null>(() => {
    const existing = loadStoredUserProfile();
    if (existing) return existing;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return saveUserProfile('ゲスト');
    }
    return null;
  });

  const [pendingInviteId, setPendingInviteId] = useState<string | null>(() =>
    getInviteUserIdFromSearch(window.location.search)
  );
  const [initialRoomParam] = useState<string | null>(() =>
    hasRoomParamInSearch(window.location.search)
      ? getRoomNameFromSearch(window.location.search)
      : null
  );

  const [activeTab, setActiveTab] = useState<HomeTab>('talks');
  const [activeRoom, setActiveRoom] = useState<ActiveRoomState | null>(() => {
    if (hasRoomParamInSearch(window.location.search)) {
      const name = getRoomNameFromSearch(window.location.search);
      return {
        roomId: deriveRoomDocId(name),
        name,
        type: 'passphrase',
      };
    }
    return null;
  });

  const [stealthMode, setStealthMode] = useState<boolean>(() => loadStealthMode());
  const [chatPreferences, setChatPreferences] = useState<ChatPreferences>(() =>
    loadChatPreferences()
  );
  const [favoriteFriendIds, setFavoriteFriendIds] = useState<string[]>(() =>
    loadFavoriteFriendIds()
  );
  const [friendAliases, setFriendAliases] = useState<Record<string, string>>(() =>
    loadFriendAliases()
  );
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessage[]>([]);
  const [roomReadMap, setRoomReadMap] = useState<Record<string, number>>(() =>
    loadRoomReadMap()
  );
  const [unreadCountsByRoom, setUnreadCountsByRoom] = useState<Record<string, number>>({});
  const [mutedRoomIds, setMutedRoomIds] = useState<string[]>(() => loadMutedRoomIds());
  const [ownerPrefs, setOwnerPrefs] = useState<OwnerPreferences>(() => {
    const storedPrefs = loadOwnerPreferences();
    const storedProfile = loadStoredUserProfile();
    if (
      storedProfile &&
      isEffectiveOwner(storedProfile.isOwner, storedProfile.ownerEpoch) &&
      !storedPrefs.isOwner
    ) {
      return saveOwnerPreferences({
        ...storedPrefs,
        isOwner: true,
        ownerEpoch: CURRENT_OWNER_EPOCH,
        ownerStyle: storedProfile.ownerStyle ?? storedPrefs.ownerStyle,
        ownerTitle: storedProfile.ownerTitle ?? storedPrefs.ownerTitle,
      });
    }
    return storedPrefs;
  });
  const [vipPrefs, setVipPrefs] = useState<VipPreferences>(() => {
    const storedVip = loadVipPreferences();
    const storedProfile = loadStoredUserProfile();
    if (storedProfile?.isVip && !storedVip.isVip) {
      return saveVipPreferences({ ...storedVip, isVip: true });
    }
    return storedVip;
  });
  const [allRegisteredUsers, setAllRegisteredUsers] = useState<ChatUserProfile[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestEntry[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestEntry[]>([]);
  const [voomPosts, setVoomPosts] = useState<VoomPost[]>([]);
  const [activeRoomMessages, setActiveRoomMessages] = useState<ChatMessage[]>([]);
  const [activeRoomPresence, setActiveRoomPresence] = useState<RoomPresenceEntry[]>([]);
  const [activeRoomSummary, setActiveRoomSummary] = useState<RoomSummary | null>(null);
  const [myBanRecord, setMyBanRecord] = useState<UserBanRecord | null>(null);
  const [allBans, setAllBans] = useState<UserBanRecord[]>([]);
  const [ownerConsoleState, setOwnerConsoleState] = useState<{
    open: boolean;
    initialTab: OwnerConsoleTab;
    prefillBanTarget: { userId: string; nickname?: string } | null;
  }>({ open: false, initialTab: 'users', prefillBanTarget: null });

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [isPassphraseModalOpen, setIsPassphraseModalOpen] = useState(false);
  const [showQuickSwitcher, setShowQuickSwitcher] = useState(false);
  const [isUtilitySuiteOpen, setIsUtilitySuiteOpen] = useState(false);
  const [globalToast, setGlobalToast] = useState<string | null>(null);

  const [hasWindowFocus, setHasWindowFocus] = useState<boolean>(() =>
    typeof document !== 'undefined' && typeof document.hasFocus === 'function'
      ? document.hasFocus()
      : true
  );
  const [activeBanner, setActiveBanner] = useState<ActiveInAppBanner | null>(null);
  const [notificationInbox, setNotificationInbox] = useState<AppNotificationItem[]>(() =>
    userProfile ? loadNotificationHistory(userProfile.userId) : []
  );
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [bookmarkedMessages, setBookmarkedMessages] = useState<BookmarkedMessageItem[]>(() =>
    userProfile ? loadBookmarkedMessages(userProfile.userId) : []
  );
  const [bookmarksModalState, setBookmarksModalState] = useState<{
    open: boolean;
    tab: 'bookmarks' | 'search';
  }>({ open: false, tab: 'bookmarks' });

  // iPad Safari & mobile virtual keyboard viewport height guard
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const dispatchingScheduleIdsRef = useRef<Set<string>>(new Set());
  const prevRoomTimestampsRef = useRef<Map<string, number> | null>(null);
  const roomsSnapshotReadyRef = useRef<boolean>(false);
  const userProfileRef = useRef<ChatUserProfile | null>(userProfile);
  userProfileRef.current = userProfile;
  const lastCloudSyncAtRef = useRef<number>(0);
  const fetchedUnreadSigRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const syncFocus = () => {
      setHasWindowFocus(
        document.visibilityState === 'visible' &&
          (typeof document.hasFocus === 'function' ? document.hasFocus() : true)
      );
    };
    window.addEventListener('focus', syncFocus);
    window.addEventListener('blur', syncFocus);
    document.addEventListener('visibilitychange', syncFocus);
    return () => {
      window.removeEventListener('focus', syncFocus);
      window.removeEventListener('blur', syncFocus);
      document.removeEventListener('visibilitychange', syncFocus);
    };
  }, []);

  useEffect(() => {
    if (!activeBanner) return;
    const t = window.setTimeout(() => setActiveBanner(null), 5200);
    return () => window.clearTimeout(t);
  }, [activeBanner]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleResize = () => {
      setViewportHeight(vv.height);
    };
    handleResize();
    vv.addEventListener('resize', handleResize);
    vv.addEventListener('scroll', handleResize);
    return () => {
      vv.removeEventListener('resize', handleResize);
      vv.removeEventListener('scroll', handleResize);
    };
  }, []);

  useEffect(() => {
    if (!globalToast) return;
    const t = window.setTimeout(() => setGlobalToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [globalToast]);

  const refreshRegisteredUsers = useCallback((forceRefresh = false) => {
    void fetchAllRegisteredUsers({ limitCount: 400, forceRefresh })
      .then((list) => {
        setAllRegisteredUsers(list);
      })
      .catch((err) => console.warn('Global directory fetch warning:', err));
  }, []);

  // Sync user profile to Supabase & subscribe to friends, rooms, and scheduled messages
  useEffect(() => {
    const activeUserId = userProfile?.userId;
    if (!activeUserId) return;
    let active = true;

    const syncProfileAndPush = async (force = false) => {
      const latestProfile = userProfileRef.current;
      if (!latestProfile || latestProfile.userId !== activeUserId) return;
      const now = Date.now();
      if (!force && now - lastCloudSyncAtRef.current < 3 * 60_000) {
        return;
      }
      lastCloudSyncAtRef.current = now;
      try {
        await syncUserProfileToCloud(latestProfile);
      } catch (err) {
        console.warn('Profile cloud sync warning:', err);
      }
      if (!active || getNotificationPermissionState() !== 'granted') return;
      const sub = await subscribeDeviceToWebPush().catch(() => null);
      if (sub && active) {
        await saveUserPushSubscription(activeUserId, sub).catch(() => {});
      }
    };

    void syncProfileAndPush(true);
    void refreshRegisteredUsers(false);

    const handleVisibilityResync = () => {
      if (document.visibilityState === 'visible') {
        void syncProfileAndPush(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityResync);

    const unsubFriends = subscribeToFriends(
      activeUserId,
      (list) => {
        if (active) setFriends(list);
      },
      (err) => console.warn('Friends sync error:', err)
    );

    const unsubRooms = subscribeToMyRooms(
      activeUserId,
      (list) => {
        if (active) {
          roomsSnapshotReadyRef.current = true;
          setRooms(list);
        }
      },
      (err) => console.warn('Rooms sync error:', err)
    );

    const unsubScheduled = subscribeToScheduledMessages(activeUserId, (list) => {
      if (active) setScheduledMessages(list);
    });

    const unsubMyBan = subscribeToUserBan(activeUserId, (ban) => {
      if (active) setMyBanRecord(ban);
    });

    const unsubIncomingReq = subscribeToIncomingFriendRequests(activeUserId, (list) => {
      if (active) setIncomingRequests(list);
    });

    const unsubOutgoingReq = subscribeToOutgoingFriendRequests(activeUserId, (list) => {
      if (active) setOutgoingRequests(list);
    });

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibilityResync);
      unsubFriends();
      unsubRooms();
      unsubScheduled();
      unsubMyBan();
      unsubIncomingReq();
      unsubOutgoingReq();
    };
  }, [refreshRegisteredUsers, userProfile?.userId]);

  // Refresh user directory when opening Friends tab, Group Creator, Quick Switcher, or Owner Console
  useEffect(() => {
    if (!userProfile?.userId) return;
    if (
      activeTab === 'friends' ||
      showQuickSwitcher ||
      ownerConsoleState.open ||
      isCreateGroupOpen
    ) {
      refreshRegisteredUsers(isCreateGroupOpen || activeTab === 'friends');
    }
  }, [
    activeTab,
    isCreateGroupOpen,
    ownerConsoleState.open,
    refreshRegisteredUsers,
    showQuickSwitcher,
    userProfile?.userId,
  ]);

  // Keep local profile VIP flag aligned with vipPrefs on startup or reload
  useEffect(() => {
    const current = userProfileRef.current;
    if (!current) return;
    if (Boolean(current.isVip) !== vipPrefs.isVip) {
      const normalized = saveUserProfile(current.nickname, {
        userId: current.userId,
        statusMessage: current.statusMessage,
        avatarUrl: current.avatarUrl,
        isOwner: ownerPrefs.isOwner,
        isVip: vipPrefs.isVip,
        ownerEpoch: ownerPrefs.isOwner ? CURRENT_OWNER_EPOCH : undefined,
        ownerStyle: ownerPrefs.ownerStyle,
        ownerTitle: ownerPrefs.ownerTitle,
      });
      setUserProfile(normalized);
      void syncUserProfileToCloud(normalized).catch(() => {});
    }
  }, [ownerPrefs.isOwner, ownerPrefs.ownerStyle, ownerPrefs.ownerTitle, userProfile?.userId, userProfile?.isVip, vipPrefs.isVip]);

  // Global Ctrl/Cmd+K keyboard shortcut for Quick Switcher
  useEffect(() => {
    if (!userProfile?.userId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSwitcher((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [userProfile?.userId]);

  // Subscribe globally to server-stored custom stickers & LINE VOOM (only after entering app)
  useEffect(() => {
    setCustomStickerResolver(fetchCustomStickerById);
    if (!userProfile) return;
    const unsubCustomStickers = subscribeToCustomStickers((list) => {
      setCustomStickersRegistry(list);
    });
    const unsubVoom = subscribeToVoomPosts((list) => {
      setVoomPosts(list);
    });
    return () => {
      unsubCustomStickers();
      unsubVoom();
    };
  }, [Boolean(userProfile)]);

  // Subscribe to all global BANs when authenticated as Owner
  useEffect(() => {
    if (!ownerPrefs.isOwner) {
      setAllBans([]);
      return;
    }
    return subscribeToAllBans((list) => {
      setAllBans(list);
    });
  }, [ownerPrefs.isOwner]);

  useEffect(() => {
    roomsSnapshotReadyRef.current = false;
    prevRoomTimestampsRef.current = null;
    fetchedUnreadSigRef.current.clear();
    setUnreadCountsByRoom({});
    if (userProfile?.userId) {
      setNotificationInbox(loadNotificationHistory(userProfile.userId));
      setBookmarkedMessages(loadBookmarkedMessages(userProfile.userId));
    } else {
      setNotificationInbox([]);
      setBookmarkedMessages([]);
    }
  }, [userProfile?.userId]);

  // Incrementally compute exact unread message counts via bounded one-time reads only for rooms whose timestamp/read state changed
  const unreadSummaryKey = useMemo(() => {
    if (!userProfile?.userId) return '';
    return rooms
      .filter((r) => !isKeepMemoRoom(r.roomId, userProfile.userId))
      .slice(0, 15)
      .map((r) => `${r.roomId}:${r.lastMessageAtMs}:${r.lastSenderId}:${roomReadMap[r.roomId] ?? 0}`)
      .join('|');
  }, [roomReadMap, rooms, userProfile?.userId]);

  useEffect(() => {
    const activeUserId = userProfile?.userId;
    if (!activeUserId || !unreadSummaryKey) {
      setUnreadCountsByRoom({});
      return;
    }

    let cancelled = false;
    const unreadTargets: Array<{ roomId: string; lastReadMs: number; sig: string }> = [];
    const immediateZeroIds: string[] = [];

    for (const r of rooms) {
      if (isKeepMemoRoom(r.roomId, activeUserId)) continue;
      const lastReadMs = roomReadMap[r.roomId] ?? 0;
      const isUnreadNow = isRoomUnread(r, activeUserId, lastReadMs);
      if (!isUnreadNow) {
        immediateZeroIds.push(r.roomId);
        fetchedUnreadSigRef.current.delete(r.roomId);
      } else if (unreadTargets.length < 8) {
        const sig = `${r.lastMessageAtMs}:${r.lastSenderId}:${lastReadMs}`;
        if (fetchedUnreadSigRef.current.get(r.roomId) !== sig) {
          unreadTargets.push({ roomId: r.roomId, lastReadMs, sig });
        }
      }
    }

    if (immediateZeroIds.length > 0) {
      setUnreadCountsByRoom((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const rid of immediateZeroIds) {
          if (rid in next) {
            delete next[rid];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    if (unreadTargets.length === 0) return;

    void Promise.all(
      unreadTargets.map(async ({ roomId, lastReadMs, sig }) => {
        const count = await countUnreadMessagesOnce(roomId, activeUserId, lastReadMs);
        fetchedUnreadSigRef.current.set(roomId, sig);
        return { roomId, count };
      })
    ).then((results) => {
      if (cancelled) return;
      setUnreadCountsByRoom((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const { roomId, count } of results) {
          if (next[roomId] !== count) {
            next[roomId] = count;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [unreadSummaryKey, userProfile?.userId]);

  // Listen for Service Worker notification click deep-link messages
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        roomId?: string;
        roomName?: string;
        roomType?: 'passphrase' | 'dm' | 'group';
      } | null;
      if (payload?.type === 'OPEN_ROOM_FROM_NOTIFICATION' && payload.roomId) {
        setActiveTab('talks');
        setActiveRoom({
          roomId: payload.roomId,
          name: payload.roomName || 'トークルーム',
          type: payload.roomType || 'dm',
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  // Trigger in-app notification banner, chime, inbox log & OS notifications for new incoming messages
  useEffect(() => {
    if (!userProfile || !roomsSnapshotReadyRef.current) return;
    const prevMap = prevRoomTimestampsRef.current;
    const nextMap = new Map<string, number>();
    for (const room of rooms) {
      nextMap.set(room.roomId, room.lastMessageAtMs);
    }

    if (prevMap === null) {
      prevRoomTimestampsRef.current = nextMap;
      return;
    }

    const permission = getNotificationPermissionState();
    const isDocumentHidden = document.visibilityState !== 'visible';

    for (const room of rooms) {
      const previousSeenAtMs = prevMap.get(room.roomId) ?? 0;
      const isKeepMemo = isKeepMemoRoom(room.roomId, userProfile.userId);
      const isMuted = mutedRoomIds.includes(room.roomId);

      let displayName = room.name;
      let senderName = room.name;
      if (room.type === 'dm') {
        const peerId = room.memberIds.find((id) => id !== userProfile.userId) ?? '';
        if (peerId === AI_FRIEND_USER_ID) {
          displayName = AI_FRIEND_PROFILE.nickname;
          senderName = AI_FRIEND_PROFILE.nickname;
        } else {
          const friend = friends.find((f) => f.friendId === peerId);
          if (friend) {
            displayName = friendAliases[friend.friendId] || friend.nickname;
            senderName = displayName;
          }
        }
      }

      const bodyText = room.lastMessageText || '新しいメッセージが届きました';

      if (
        shouldTriggerInAppNotification({
          roomId: room.roomId,
          activeRoomId: activeRoom?.roomId ?? null,
          lastSenderId: room.lastSenderId,
          myUserId: userProfile.userId,
          lastMessageAtMs: room.lastMessageAtMs,
          previousSeenAtMs,
          isMuted,
          isKeepMemo,
          activeTab,
          hasWindowFocus,
          isDocumentHidden,
        })
      ) {
        setActiveBanner({
          id: `${room.roomId}_${room.lastMessageAtMs}`,
          roomId: room.roomId,
          roomName: displayName,
          roomType: room.type,
          senderName,
          body: bodyText,
          createdAtMs: room.lastMessageAtMs,
        });
        setNotificationInbox(
          appendNotificationHistoryItem(userProfile.userId, {
            roomId: room.roomId,
            roomName: displayName,
            roomType: room.type,
            senderName,
            body: bodyText,
            createdAtMs: room.lastMessageAtMs,
          })
        );
        if (chatPreferences.soundEffectsEnabled) {
          playReceiveChimeSound();
        }
      }

      if (
        shouldNotifyIncomingMessage({
          enabled: chatPreferences.desktopNotificationsEnabled,
          permission,
          roomId: room.roomId,
          activeRoomId: activeRoom?.roomId ?? null,
          lastSenderId: room.lastSenderId,
          myUserId: userProfile.userId,
          lastMessageAtMs: room.lastMessageAtMs,
          previousSeenAtMs,
          isDocumentHidden,
          activeTab,
          hasWindowFocus,
          isMuted,
          isKeepMemo,
        })
      ) {
        void showChatOsNotification({
          title: displayName,
          body: bodyText,
          tag: `room_${room.roomId}`,
          roomId: room.roomId,
          roomName: displayName,
          roomType: room.type,
        });
      }
    }

    prevRoomTimestampsRef.current = nextMap;
  }, [
    activeRoom?.roomId,
    activeTab,
    chatPreferences.desktopNotificationsEnabled,
    chatPreferences.soundEffectsEnabled,
    friendAliases,
    friends,
    hasWindowFocus,
    mutedRoomIds,
    rooms,
    userProfile,
  ]);

  const dispatchScheduledItem = useCallback(
    async (item: ScheduledMessage) => {
      if (!userProfile || dispatchingScheduleIdsRef.current.has(item.id)) return;
      dispatchingScheduleIdsRef.current.add(item.id);
      try {
        await deleteScheduledMessage(userProfile.userId, item.id);
        await sendTextMessage({
          roomDocId: item.roomId,
          roomName: item.roomName,
          senderProfile: userProfile,
          text: item.text,
          ttlSeconds: item.ttlSeconds,
        });
        setGlobalToast(`予約メッセージを「${item.roomName}」に送信しました`);
      } catch (err) {
        console.warn('Scheduled dispatch failed:', err);
      } finally {
        dispatchingScheduleIdsRef.current.delete(item.id);
      }
    },
    [userProfile]
  );

  // Global background scheduler interval across all rooms
  useEffect(() => {
    if (!userProfile || scheduledMessages.length === 0) return;
    const checkDue = () => {
      const now = Date.now();
      scheduledMessages.forEach((item) => {
        if (item.sendAtMs <= now) {
          void dispatchScheduledItem(item);
        }
      });
    };
    checkDue();
    const timer = window.setInterval(checkDue, 2000);
    return () => window.clearInterval(timer);
  }, [dispatchScheduledItem, scheduledMessages, userProfile]);

  // Handle ?add=<userId> invite URL automatically once user is ready
  useEffect(() => {
    if (!userProfile || !pendingInviteId) return;
    const inviteId = pendingInviteId;
    setPendingInviteId(null);

    const url = new URL(window.location.href);
    url.searchParams.delete('add');
    window.history.replaceState({}, '', url.toString());

    if (inviteId === userProfile.userId) {
      setActiveTab('friends');
      return;
    }

    const isInviterOwner =
      ownerPrefs.isOwner && ownerPrefs.ownerEpoch === CURRENT_OWNER_EPOCH;

    if (isInviterOwner) {
      void addFriendById(userProfile, inviteId)
        .then((friend) => {
          setActiveRoom({
            roomId: friend.roomId,
            name: friend.nickname,
            type: 'dm',
          });
          setGlobalToast(`${friend.nickname} さんを即追加しました`);
        })
        .catch((err) => {
          setActiveTab('friends');
          setGlobalToast(err instanceof Error ? err.message : '友達追加に失敗しました');
        });
    } else {
      void fetchUserProfileById(inviteId)
        .then(async (target) => {
          if (!target) {
            throw new Error('招待元のユーザーが見つかりません');
          }
          const res = await sendFriendRequest(userProfile, target);
          setActiveTab('friends');
          setGlobalToast(
            res.status === 'accepted'
              ? `${target.nickname} さんと相互承認で友達になりました`
              : `${target.nickname} さんにフレンド申請を送りました`
          );
        })
        .catch((err) => {
          setActiveTab('friends');
          setGlobalToast(err instanceof Error ? err.message : 'フレンド申請に失敗しました');
        });
    }
  }, [ownerPrefs.isOwner, ownerPrefs.ownerEpoch, pendingInviteId, userProfile]);

  const handleOnboardingComplete = async (nickname: string, initialPassword?: string) => {
    const profile = saveUserProfile(nickname);
    try {
      await syncUserProfileToCloud(profile);
      if (initialPassword?.trim()) {
        await setUserLoginPassword({
          userId: profile.userId,
          nickname: profile.nickname,
          newPassword: initialPassword.trim(),
        });
      }
      invalidateRegisteredUsersCache();
      refreshRegisteredUsers(true);
    } catch (err) {
      console.warn('Onboarding cloud sync deferred:', err);
      setGlobalToast('ローカル開始しました（クラウド同期は後で再試行されます）');
    }
    setUserProfile(profile);
  };

  const handleCreateNewAccount = async (nickname: string, initialPassword?: string) => {
    const resetOwner = saveOwnerPreferences({
      ...DEFAULT_OWNER_PREFERENCES,
      showInlineUserIds: ownerPrefs.showInlineUserIds,
    });
    setOwnerPrefs(resetOwner);
    const resetVip = saveVipPreferences({
      ...vipPrefs,
      isVip: false,
      unlockedAtMs: 0,
    });
    setVipPrefs(resetVip);
    setOwnerConsoleState({ open: false, initialTab: 'users', prefillBanTarget: null });
    const profile = saveUserProfile(nickname);
    try {
      await syncUserProfileToCloud(profile);
      if (initialPassword?.trim()) {
        await setUserLoginPassword({
          userId: profile.userId,
          nickname: profile.nickname,
          newPassword: initialPassword.trim(),
        });
      }
      invalidateRegisteredUsersCache();
      refreshRegisteredUsers(true);
    } catch (err) {
      console.warn('New account cloud sync deferred:', err);
    }
    setActiveRoom(null);
    setActiveRoomMessages([]);
    setActiveRoomPresence([]);
    setActiveRoomSummary(null);
    setActiveTab('talks');
    setUserProfile(profile);
    setGlobalToast(`新しいアカウント「${profile.nickname}」を作成しました`);
  };

  const handleRestoreAccount = async (transferId: string, password = '') => {
    const cleanId = transferId.trim();
    const cloudProfile = await verifyUserLoginCredentials(cleanId, password);
    const effectiveCloudOwner = isEffectiveOwner(cloudProfile.isOwner, cloudProfile.ownerEpoch);
    const nextOwnerPrefs = saveOwnerPreferences({
      ...ownerPrefs,
      isOwner: effectiveCloudOwner,
      ownerEpoch: CURRENT_OWNER_EPOCH,
      ownerStyle: cloudProfile.ownerStyle ?? ownerPrefs.ownerStyle,
      ownerTitle: cloudProfile.ownerTitle || ownerPrefs.ownerTitle || DEFAULT_OWNER_TITLE,
    });
    setOwnerPrefs(nextOwnerPrefs);
    const nextVipPrefs = saveVipPreferences({
      ...vipPrefs,
      isVip: Boolean(cloudProfile.isVip),
    });
    setVipPrefs(nextVipPrefs);
    if (!nextOwnerPrefs.isOwner) {
      setOwnerConsoleState({ open: false, initialTab: 'users', prefillBanTarget: null });
    }
    const saved = saveUserProfile(cloudProfile.nickname, {
      userId: cloudProfile.userId,
      statusMessage: cloudProfile.statusMessage,
      avatarUrl: cloudProfile.avatarUrl,
      isOwner: nextOwnerPrefs.isOwner,
      isVip: nextVipPrefs.isVip,
      ownerEpoch: nextOwnerPrefs.isOwner ? CURRENT_OWNER_EPOCH : undefined,
      ownerStyle: nextOwnerPrefs.ownerStyle,
      ownerTitle: nextOwnerPrefs.ownerTitle,
    });
    setActiveRoom(null);
    setActiveRoomMessages([]);
    setActiveRoomPresence([]);
    setActiveRoomSummary(null);
    invalidateRegisteredUsersCache();
    refreshRegisteredUsers(true);
    setUserProfile(saved);
    setGlobalToast(`「${saved.nickname}」にログインしました`);
  };

  const handleUpdateProfile = async (next: ChatUserProfile) => {
    const saved = saveUserProfile(next.nickname, {
      userId: next.userId,
      statusMessage: next.statusMessage,
      avatarUrl: next.avatarUrl,
      isOwner: ownerPrefs.isOwner,
      isVip: vipPrefs.isVip,
      ownerEpoch: ownerPrefs.isOwner ? CURRENT_OWNER_EPOCH : undefined,
      ownerStyle: ownerPrefs.ownerStyle,
      ownerTitle: ownerPrefs.ownerTitle,
    });
    await syncUserProfileToCloud(saved);
    invalidateRegisteredUsersCache();
    refreshRegisteredUsers(true);
    setUserProfile(saved);
  };

  const handleUnlockOwner = async (password: string): Promise<boolean> => {
    if (!userProfile) return false;
    if (!verifyOwnerPassword(password)) {
      return false;
    }
    const nextOwnerPrefs = saveOwnerPreferences({
      ...ownerPrefs,
      isOwner: true,
      ownerEpoch: CURRENT_OWNER_EPOCH,
      unlockedAtMs: Date.now(),
    });
    setOwnerPrefs(nextOwnerPrefs);
    const updatedProfile = saveUserProfile(userProfile.nickname, {
      userId: userProfile.userId,
      statusMessage: userProfile.statusMessage,
      avatarUrl: userProfile.avatarUrl,
      isOwner: true,
      isVip: vipPrefs.isVip,
      ownerEpoch: CURRENT_OWNER_EPOCH,
      ownerStyle: nextOwnerPrefs.ownerStyle,
      ownerTitle: nextOwnerPrefs.ownerTitle,
    });
    await syncUserProfileToCloud(updatedProfile);
    setUserProfile(updatedProfile);
    setGlobalToast('オーナーモードを認証・有効化しました');
    return true;
  };

  const handleRevokeOwner = async () => {
    if (!userProfile) return;
    const nextOwnerPrefs = saveOwnerPreferences({
      ...ownerPrefs,
      isOwner: false,
      ownerEpoch: CURRENT_OWNER_EPOCH,
    });
    setOwnerPrefs(nextOwnerPrefs);
    setOwnerConsoleState({ open: false, initialTab: 'users', prefillBanTarget: null });
    const updatedProfile = saveUserProfile(userProfile.nickname, {
      userId: userProfile.userId,
      statusMessage: userProfile.statusMessage,
      avatarUrl: userProfile.avatarUrl,
      isOwner: false,
      isVip: vipPrefs.isVip,
      ownerEpoch: undefined,
      ownerStyle: nextOwnerPrefs.ownerStyle,
      ownerTitle: nextOwnerPrefs.ownerTitle,
    });
    await syncUserProfileToCloud(updatedProfile);
    setUserProfile(updatedProfile);
    setGlobalToast('オーナーモードを解除しました');
  };

  const handleUpdateOwnerPrefs = async (next: OwnerPreferences) => {
    const savedPrefs = saveOwnerPreferences(next);
    setOwnerPrefs(savedPrefs);
    if (!userProfile) return;
    const updatedProfile = saveUserProfile(userProfile.nickname, {
      userId: userProfile.userId,
      statusMessage: userProfile.statusMessage,
      avatarUrl: userProfile.avatarUrl,
      isOwner: savedPrefs.isOwner,
      isVip: vipPrefs.isVip,
      ownerEpoch: savedPrefs.isOwner ? CURRENT_OWNER_EPOCH : undefined,
      ownerStyle: savedPrefs.ownerStyle,
      ownerTitle: savedPrefs.ownerTitle,
    });
    await syncUserProfileToCloud(updatedProfile);
    setUserProfile(updatedProfile);
  };

  const handleUnlockVip = async (password: string): Promise<boolean> => {
    if (!userProfile) return false;
    if (!verifyVipPassword(password)) {
      return false;
    }
    const nextVip = saveVipPreferences({
      ...vipPrefs,
      isVip: true,
      unlockedAtMs: Date.now(),
    });
    setVipPrefs(nextVip);
    const updatedProfile = saveUserProfile(userProfile.nickname, {
      userId: userProfile.userId,
      statusMessage: userProfile.statusMessage,
      avatarUrl: userProfile.avatarUrl,
      isOwner: ownerPrefs.isOwner,
      isVip: true,
      ownerEpoch: ownerPrefs.isOwner ? CURRENT_OWNER_EPOCH : undefined,
      ownerStyle: ownerPrefs.ownerStyle,
      ownerTitle: ownerPrefs.ownerTitle,
    });
    await syncUserProfileToCloud(updatedProfile);
    setUserProfile(updatedProfile);
    setGlobalToast('VIPモード（💎 VIP・コード閲覧専用）を有効化しました');
    return true;
  };

  const handleRevokeVip = async () => {
    const nextVip = saveVipPreferences({
      ...vipPrefs,
      isVip: false,
    });
    setVipPrefs(nextVip);
    if (userProfile) {
      const updatedProfile = saveUserProfile(userProfile.nickname, {
        userId: userProfile.userId,
        statusMessage: userProfile.statusMessage,
        avatarUrl: userProfile.avatarUrl,
        isOwner: ownerPrefs.isOwner,
        isVip: false,
        ownerEpoch: ownerPrefs.isOwner ? CURRENT_OWNER_EPOCH : undefined,
        ownerStyle: ownerPrefs.ownerStyle,
        ownerTitle: ownerPrefs.ownerTitle,
      });
      await syncUserProfileToCloud(updatedProfile);
      setUserProfile(updatedProfile);
    }
    setGlobalToast('VIPモードを解除しました');
  };

  const handleUpdateVipPrefs = (next: VipPreferences) => {
    setVipPrefs(saveVipPreferences(next));
  };

  const handleOpenDirectDmByUserId = async (targetId: string, nicknameHint?: string) => {
    if (!userProfile) return;
    const cleanId = targetId.trim();
    if (!cleanId || cleanId === userProfile.userId) return;
    const fetched = await fetchUserProfileById(cleanId).catch(() => null);
    const friend = friends.find((f) => f.friendId === cleanId);
    const resolvedName =
      friendAliases[cleanId] ||
      friend?.nickname ||
      fetched?.nickname ||
      nicknameHint ||
      cleanId;
    const dmRoomId = friend?.roomId || deriveDmRoomId(userProfile.userId, cleanId);
    await ensureRoomExists(dmRoomId, resolvedName, 'dm', [userProfile.userId, cleanId]);
    setActiveTab('talks');
    setActiveRoom({
      roomId: dmRoomId,
      name: resolvedName,
      type: 'dm',
    });
  };

  const handleToggleStealth = useCallback(() => {
    setStealthMode((prev) => {
      const next = !prev;
      saveStealthMode(next);
      return next;
    });
  }, []);

  const handleToggleMuteRoom = useCallback((targetRoomId: string) => {
    const nextMuted = toggleMutedRoom(targetRoomId);
    setMutedRoomIds(nextMuted);
    const isNowMuted = nextMuted.includes(targetRoomId);
    setGlobalToast(
      isNowMuted ? 'このトークの通知を消音にしました' : 'このトークの消音を解除しました'
    );
  }, []);

  const handleUpdatePreferences = useCallback((next: ChatPreferences) => {
    setChatPreferences(saveChatPreferences(next));
  }, []);

  const handleToggleFavoriteFriend = useCallback((friendId: string) => {
    const next = toggleFavoriteFriend(friendId);
    setFavoriteFriendIds(next);
    const added = next.includes(friendId);
    setGlobalToast(added ? 'お気に入りに追加しました' : 'お気に入りから解除しました');
  }, []);

  const handleSaveFriendAlias = useCallback((friendId: string, alias: string) => {
    const next = saveFriendAlias(friendId, alias);
    setFriendAliases(next);
    setGlobalToast(alias.trim() ? '表示名を変更しました' : '表示名を元に戻しました');
  }, []);

  const handleOpenKeepMemo = async () => {
    if (!userProfile) return;
    const keepRoomId = deriveKeepMemoRoomId(userProfile.userId);
    try {
      await ensureRoomExists(keepRoomId, 'Keepメモ', 'dm', [userProfile.userId]);
    } catch (err) {
      console.warn('KeepMemo cloud ensure deferred:', err);
    }
    setActiveRoom({
      roomId: keepRoomId,
      name: 'Keepメモ',
      type: 'dm',
    });
  };

  const handleOpenAiFriend = async () => {
    if (!userProfile) return;
    const aiRoomId = deriveDmRoomId(userProfile.userId, AI_FRIEND_USER_ID);
    try {
      await ensureRoomExists(aiRoomId, AI_FRIEND_PROFILE.nickname, 'dm', [
        userProfile.userId,
        AI_FRIEND_USER_ID,
      ]);
    } catch (err) {
      console.warn('AI friend cloud ensure deferred:', err);
    }
    setActiveRoom({
      roomId: aiRoomId,
      name: AI_FRIEND_PROFILE.nickname,
      type: 'dm',
    });
  };

  const handleMarkRoomRead = useCallback((roomId: string, lastMessageAtMs: number) => {
    const updated = saveRoomReadTimestamp(roomId, Math.max(Date.now(), lastMessageAtMs));
    setRoomReadMap(updated);
  }, []);

  const handleMarkAllRead = useCallback(() => {
    if (!userProfile) return;
    const now = Date.now();
    const entries = rooms.map((r) => ({
      roomId: r.roomId,
      ms: Math.max(now, r.lastMessageAtMs),
    }));
    const updated = saveMultipleRoomsReadTimestamp(entries);
    setRoomReadMap(updated);
    setUnreadCountsByRoom({});
    setGlobalToast('すべてのトークを既読にしました');
  }, [rooms, userProfile]);

  const handleSaveToKeepMemo = async (sourceMessage: ChatMessage) => {
    if (!userProfile) return;
    const keepRoomId = deriveKeepMemoRoomId(userProfile.userId);
    try {
      await forwardMessageToRoom({
        targetRoomId: keepRoomId,
        targetRoomName: 'Keepメモ',
        targetRoomType: 'dm',
        targetMemberIds: [userProfile.userId],
        senderProfile: userProfile,
        sourceMessage,
      });
      setGlobalToast('Keepメモに保存しました');
    } catch {
      setGlobalToast('Keepメモへの保存に失敗しました');
    }
  };

  const handleOpenFriendDm = async (friend: FriendEntry) => {
    if (!userProfile) return;
    const dmRoomId = friend.roomId || deriveDmRoomId(userProfile.userId, friend.friendId);
    await ensureRoomExists(dmRoomId, friend.nickname, 'dm', [
      userProfile.userId,
      friend.friendId,
    ]);
    setActiveRoom({
      roomId: dmRoomId,
      name: friendAliases[friend.friendId] || friend.nickname,
      type: 'dm',
    });
  };

  const handleTogglePinRoom = async (room: RoomSummary) => {
    if (!userProfile) return;
    try {
      await toggleRoomPinned(userProfile.userId, room.roomId, !room.isPinned);
      setGlobalToast(
        !room.isPinned
          ? `「${room.name}」を上部に固定しました`
          : `「${room.name}」の固定を解除しました`
      );
    } catch {
      setGlobalToast('ピン留めの切り替えに失敗しました');
    }
  };

  const handleCreateGroup = async (groupName: string, friendIds: string[]) => {
    if (!userProfile) return;
    setIsCreatingGroup(true);
    try {
      const room = await createGroupRoom(userProfile.userId, groupName, friendIds);
      setIsCreateGroupOpen(false);
      setActiveRoom({
        roomId: room.roomId,
        name: room.name,
        type: 'group',
      });
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const handleJoinPassphraseRoom = (passphrase: string) => {
    const roomId = deriveRoomDocId(passphrase);
    const url = new URL(window.location.href);
    url.searchParams.set('room', passphrase);
    window.history.replaceState({}, '', url.toString());
    setIsPassphraseModalOpen(false);
    setActiveRoom({
      roomId,
      name: passphrase,
      type: 'passphrase',
    });
  };

  const handleBackFromRoom = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
    setActiveRoom(null);
    setActiveRoomMessages([]);
  };

  const handleToggleBookmarkMessage = (
    msg: ChatMessage,
    roomName: string,
    roomType: 'passphrase' | 'dm' | 'group'
  ) => {
    if (!userProfile) return;
    const wasBookmarked = bookmarkedMessages.some((b) => b.messageId === msg.id);
    const updated = toggleBookmarkMessage(userProfile.userId, {
      messageId: msg.id,
      roomId: msg.roomId,
      roomName,
      roomType,
      senderName: msg.senderName,
      preview: getMessagePreviewText(msg),
      createdAtMs: msg.createdAtMs,
    });
    setBookmarkedMessages(updated);
    setGlobalToast(
      wasBookmarked ? 'ブックマークから外しました' : 'メッセージをブックマークしました'
    );
  };

  const handleTriggerTestInAppBanner = () => {
    if (!userProfile) return;
    const now = Date.now();
    const targetRoom =
      rooms[0] ??
      ({
        roomId: deriveDmRoomId(userProfile.userId, AI_FRIEND_USER_ID),
        name: AI_FRIEND_PROFILE.nickname,
        type: 'dm',
      } as const);

    const banner: ActiveInAppBanner = {
      id: `test_${now}`,
      roomId: targetRoom.roomId,
      roomName: targetRoom.name,
      roomType: targetRoom.type,
      senderName: targetRoom.name,
      body: 'テスト通知が届きました！通知バナーと受信ボックスが正常に動作しています。',
      createdAtMs: now,
    };
    setActiveBanner(banner);
    setNotificationInbox(
      appendNotificationHistoryItem(userProfile.userId, {
        roomId: banner.roomId,
        roomName: banner.roomName,
        roomType: banner.roomType,
        senderName: banner.senderName,
        body: banner.body,
        createdAtMs: now,
      })
    );
    if (chatPreferences.soundEffectsEnabled) {
      playReceiveChimeSound();
    }
  };

  const handleRoomRenamed = (targetRoomId: string, newName: string) => {
    setActiveRoom((prev) =>
      prev && prev.roomId === targetRoomId ? { ...prev, name: newName } : prev
    );
  };

  const handleLeaveGroup = async (targetRoomId: string) => {
    if (!userProfile) return;
    await leaveGroupRoom(targetRoomId, userProfile.userId);
    setActiveRoom((prev) => (prev?.roomId === targetRoomId ? null : prev));
    setActiveRoomMessages([]);
    setActiveRoomPresence([]);
    setActiveRoomSummary(null);
    setGlobalToast('グループから退出しました');
  };

  const unreadTalkCount = useMemo(() => {
    if (!userProfile) return 0;
    return computeTotalUnreadCount(rooms, userProfile.userId, roomReadMap, unreadCountsByRoom);
  }, [roomReadMap, rooms, unreadCountsByRoom, userProfile]);

  const activeVoomStoryCount = useMemo(
    () => voomPosts.filter((p) => isVoomStoryActive(p)).length,
    [voomPosts]
  );

  useEffect(() => {
    void updateAppBadge(unreadTalkCount);
  }, [unreadTalkCount]);

  if (!userProfile) {
    return (
      <>
        <NicknameModal
          initialRoomName={initialRoomParam ?? undefined}
          inviteUserId={pendingInviteId}
          onComplete={handleOnboardingComplete}
          onRestoreById={handleRestoreAccount}
        />
        <VersionBadge isOnboarding />
      </>
    );
  }

  const inviteUrl = buildInviteShareUrl(
    window.location.origin,
    window.location.pathname,
    userProfile.userId
  );

  const viewerIsOwner = ownerPrefs.isOwner && ownerPrefs.ownerEpoch === CURRENT_OWNER_EPOCH;
  const canViewUserIds = viewerIsOwner || vipPrefs.isVip;
  const showInlineUserIds =
    (viewerIsOwner && ownerPrefs.showInlineUserIds) ||
    (vipPrefs.isVip && vipPrefs.showInlineUserIds);

  const openOwnerConsole = (
    initialTab: OwnerConsoleTab = 'users',
    prefillBanTarget: { userId: string; nickname?: string } | null = null
  ) => {
    if (!viewerIsOwner) return;
    setOwnerConsoleState({
      open: true,
      initialTab,
      prefillBanTarget,
    });
  };

  const isWideWorkspaceTab = !activeRoom && (activeTab === 'voom' || activeTab === 'games');

  // Mobile/iPad Safari keyboard-safe height on narrow screens
  const mobileHeightStyle =
    viewportHeight && window.innerWidth < 768
      ? { height: `${viewportHeight}px` }
      : undefined;

  return (
    <div
      style={mobileHeightStyle}
      className="relative h-dvh w-full bg-[#E3EAF4] overflow-hidden flex"
    >
      {globalToast && (
        <div
          className={`pointer-events-none fixed bottom-20 left-0 right-0 z-50 flex justify-center px-4 ${
            activeRoom ? 'md:left-[340px] lg:left-[360px]' : ''
          }`}
        >
          <div
            role="status"
            className="px-4 py-2 rounded-xl text-xs font-medium shadow-lg bg-slate-900/95 text-white max-w-[90%] text-center"
          >
            {globalToast}
          </div>
        </div>
      )}

      {/* Left Pane / Full Workspace for VOOM & Games when no chat room is open */}
      <aside
        aria-label="ホームナビゲーションと一覧"
        className={`${
          isWideWorkspaceTab
            ? 'w-full flex'
            : `w-full md:w-[340px] lg:w-[360px] md:border-r md:border-slate-200 ${
                activeRoom ? 'hidden md:flex' : 'flex'
              }`
        } bg-white flex-col shrink-0 h-full overflow-hidden`}
      >
        {activeTab === 'talks' && (
          <TalksTab
            profile={userProfile}
            friends={friends}
            allUsers={allRegisteredUsers}
            friendAliases={friendAliases}
            rooms={rooms}
            roomReadMap={roomReadMap}
            unreadCountsByRoom={unreadCountsByRoom}
            mutedRoomIds={mutedRoomIds}
            activeRoomId={activeRoom?.roomId ?? null}
            viewerIsOwner={viewerIsOwner}
            canViewUserIds={canViewUserIds}
            showInlineUserIds={showInlineUserIds}
            onOpenOwnerConsole={() => openOwnerConsole('users')}
            onOpenQuickSwitcher={() => setShowQuickSwitcher(true)}
            onOpenRoom={(room) =>
              setActiveRoom({
                roomId: room.roomId,
                name: room.name,
                type: room.type,
              })
            }
            onOpenKeepMemo={() => void handleOpenKeepMemo()}
            onOpenAiFriend={() => void handleOpenAiFriend()}
            onMarkRoomRead={handleMarkRoomRead}
            onMarkAllRead={handleMarkAllRead}
            onToggleMuteRoom={handleToggleMuteRoom}
            onTogglePinRoom={(room) => void handleTogglePinRoom(room)}
            onOpenCreateGroup={() => setIsCreateGroupOpen(true)}
            onOpenPassphraseModal={() => setIsPassphraseModalOpen(true)}
            onGoToFriends={() => setActiveTab('friends')}
            inboxUnreadCount={notificationInbox.filter((n) => !n.read).length}
            bookmarkCount={bookmarkedMessages.length}
            onOpenNotificationsInbox={() => setIsInboxOpen(true)}
            onOpenBookmarksModal={(tab = 'bookmarks') =>
              setBookmarksModalState({ open: true, tab })
            }
            onOpenUtilitySuite={() => setIsUtilitySuiteOpen(true)}
          />
        )}

        {activeTab === 'friends' && (
          <FriendsTab
            profile={userProfile}
            friends={friends}
            allUsers={allRegisteredUsers}
            rooms={rooms}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            favoriteFriendIds={favoriteFriendIds}
            friendAliases={friendAliases}
            viewerIsOwner={viewerIsOwner}
            canViewUserIds={canViewUserIds}
            showInlineUserIds={showInlineUserIds}
            onOpenOwnerConsole={() => openOwnerConsole('users')}
            onAddFriend={async (targetId) => {
              const friend = await addFriendById(userProfile, targetId);
              setGlobalToast(`${friend.nickname} さんを追加しました`);
            }}
            onSendFriendRequest={async (targetUser) => {
              const res = await sendFriendRequest(userProfile, {
                userId: targetUser.userId,
                nickname: targetUser.nickname,
                statusMessage: targetUser.statusMessage,
                avatarUrl: targetUser.avatarUrl,
                isOwner: targetUser.isOwner,
                isVip: targetUser.isVip,
                ownerStyle: targetUser.ownerStyle,
                ownerTitle: targetUser.ownerTitle,
              });
              setGlobalToast(
                res.status === 'accepted'
                  ? `${targetUser.nickname} さんと友達になりました`
                  : `${targetUser.nickname} さんにフレンド申請を送りました`
              );
            }}
            onAcceptFriendRequest={async (req) => {
              const friend = await acceptFriendRequest(req, userProfile);
              setGlobalToast(`${friend.nickname} さんのフレンド申請を承認しました`);
            }}
            onDeclineFriendRequest={async (req) => {
              await declineFriendRequest(req.requestId);
              setGlobalToast(`${req.fromNickname} さんの申請を辞退しました`);
            }}
            onCancelFriendRequest={async (req) => {
              await cancelFriendRequest(req.requestId);
              setGlobalToast('フレンド申請を取り消しました');
            }}
            onOpenFriendDm={(friend) => void handleOpenFriendDm(friend)}
            onOpenDirectDm={(uid, hint) => void handleOpenDirectDmByUserId(uid, hint)}
            onToggleFavoriteFriend={handleToggleFavoriteFriend}
            onSaveFriendAlias={handleSaveFriendAlias}
            onOpenKeepMemo={() => void handleOpenKeepMemo()}
            onOpenQrModal={() => setIsQrModalOpen(true)}
          />
        )}

        {activeTab === 'voom' && (
          <VoomTab
            profile={userProfile}
            posts={voomPosts}
            rooms={rooms}
            viewerIsOwner={viewerIsOwner}
            onToast={setGlobalToast}
            onSharePostToRoom={async (targetRoom, post) => {
              if (post.videoUrl || post.imageUrl) {
                const isVideo = Boolean(post.videoUrl);
                await forwardMessageToRoom({
                  targetRoomId: targetRoom.roomId,
                  targetRoomName: targetRoom.name,
                  targetRoomType: targetRoom.type,
                  targetMemberIds: targetRoom.memberIds,
                  senderProfile: userProfile,
                  sourceMessage: {
                    id: post.postId,
                    roomId: targetRoom.roomId,
                    senderId: userProfile.userId,
                    senderName: userProfile.nickname,
                    senderAvatarUrl: userProfile.avatarUrl,
                    type: isVideo ? 'video' : 'image',
                    text: '',
                    imageUrl: isVideo ? '' : post.imageUrl,
                    videoUrl: isVideo ? post.videoUrl : '',
                    stickerId: '',
                    audioUrl: '',
                    audioDurationSec: 0,
                    ttlSeconds: 0,
                    expireAtMs: 0,
                    replyTo: null,
                    reactions: {},
                    readBy: [userProfile.userId],
                    createdAtMs: Date.now(),
                    updatedAtMs: Date.now(),
                  },
                });
              }
              const icon = post.videoUrl ? '🎬' : '📸';
              const captionLine = post.caption
                ? `${icon} 【VOOM共有: ${post.authorName}】\n${post.caption}`
                : `${icon} 【VOOM共有: ${post.authorName}】の投稿`;
              await sendTextMessage({
                roomDocId: targetRoom.roomId,
                roomName: targetRoom.name,
                senderProfile: userProfile,
                text: captionLine,
              });
              setGlobalToast(`「${targetRoom.name}」にVOOM投稿を共有しました`);
            }}
          />
        )}

        {activeTab === 'games' && (
          <MiniGamesHub
            activeRoomName={activeRoom?.name ?? rooms[0]?.name ?? 'Keepメモ'}
            onShareScoreToChat={async (summaryText) => {
              const target = activeRoom ?? rooms[0];
              if (target) {
                await sendTextMessage({
                  roomDocId: target.roomId,
                  roomName: target.name,
                  senderProfile: userProfile,
                  text: summaryText,
                });
                setGlobalToast(`「${target.name}」にスコアを送信しました`);
              } else {
                const keepId = deriveKeepMemoRoomId(userProfile.userId);
                await ensureRoomExists(keepId, 'Keepメモ', 'dm', [userProfile.userId]);
                await sendTextMessage({
                  roomDocId: keepId,
                  roomName: 'Keepメモ',
                  senderProfile: userProfile,
                  text: summaryText,
                });
                setGlobalToast('Keepメモにスコアを保存しました');
              }
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            key={userProfile.userId}
            profile={userProfile}
            stealthMode={stealthMode}
            preferences={chatPreferences}
            ownerPrefs={ownerPrefs}
            vipPrefs={vipPrefs}
            unreadTalkCount={unreadTalkCount}
            onUpdateProfile={handleUpdateProfile}
            onRestoreAccount={handleRestoreAccount}
            onCreateNewAccount={handleCreateNewAccount}
            onToggleStealth={handleToggleStealth}
            onUpdatePreferences={handleUpdatePreferences}
            onUnlockOwner={handleUnlockOwner}
            onRevokeOwner={handleRevokeOwner}
            onUpdateOwnerPrefs={handleUpdateOwnerPrefs}
            onOpenOwnerConsole={() => openOwnerConsole('users')}
            onUnlockVip={handleUnlockVip}
            onRevokeVip={handleRevokeVip}
            onUpdateVipPrefs={handleUpdateVipPrefs}
            onTriggerTestInAppBanner={handleTriggerTestInAppBanner}
            onOpenUtilitySuite={() => setIsUtilitySuiteOpen(true)}
          />
        )}

        <BottomTabBar
          activeTab={activeTab}
          unreadTalkCount={unreadTalkCount}
          friendCount={friends.length}
          incomingRequestCount={incomingRequests.length}
          voomCount={activeVoomStoryCount}
          onSelectTab={setActiveTab}
        />
      </aside>

      {/* Right Pane: Full-Width Talk Screen or Desktop Empty State */}
      <section
        aria-label="トーク表示エリア"
        className={`flex-1 min-w-0 h-full flex-col overflow-hidden bg-[#7494C0] ${
          activeRoom ? 'flex' : isWideWorkspaceTab ? 'hidden' : 'hidden md:flex'
        }`}
      >
        {activeRoom ? (
          <TalkRoomScreen
            key={activeRoom.roomId}
            profile={userProfile}
            roomId={activeRoom.roomId}
            roomName={activeRoom.name}
            roomType={activeRoom.type}
            stealthMode={stealthMode}
            preferences={chatPreferences}
            scheduledMessages={scheduledMessages}
            rooms={rooms}
            friends={friends}
            allUsers={allRegisteredUsers}
            friendAliases={friendAliases}
            mutedRoomIds={mutedRoomIds}
            bookmarkedMessages={bookmarkedMessages}
            viewerIsOwner={viewerIsOwner}
            canViewUserIds={canViewUserIds}
            showInlineUserIds={showInlineUserIds}
            myBanRecord={myBanRecord}
            onOpenOwnerConsole={() => openOwnerConsole('users')}
            onOpenRoomParticipants={() => openOwnerConsole('participants')}
            onBanUser={(uid, hint) => openOwnerConsole('bans', { userId: uid, nickname: hint })}
            onMessagesChange={setActiveRoomMessages}
            onPresenceChange={setActiveRoomPresence}
            onRoomMetaChange={setActiveRoomSummary}
            onToggleBookmark={handleToggleBookmarkMessage}
            onRoomRenamed={handleRoomRenamed}
            onLeaveGroup={handleLeaveGroup}
            onRefreshDirectory={() => {
              invalidateRegisteredUsersCache();
              refreshRegisteredUsers(true);
            }}
            onDirectDmUser={(uid, hint) => void handleOpenDirectDmByUserId(uid, hint)}
            onToggleStealth={handleToggleStealth}
            onToggleMuteRoom={handleToggleMuteRoom}
            onUpdatePreferences={handleUpdatePreferences}
            onSaveToKeepMemo={handleSaveToKeepMemo}
            onBack={handleBackFromRoom}
            onRoomReadUpdated={setRoomReadMap}
            onScheduleMessage={async (rId, rName, text, ttlSeconds, sendAtMs) => {
              await createScheduledMessage({
                ownerId: userProfile.userId,
                roomId: rId,
                roomName: rName,
                text,
                ttlSeconds,
                sendAtMs,
              });
            }}
            onSendScheduledNow={dispatchScheduledItem}
            onCancelScheduled={async (id) => {
              await deleteScheduledMessage(userProfile.userId, id);
              setGlobalToast('予約送信を取り消しました');
            }}
            onOpenUtilitySuite={() => setIsUtilitySuiteOpen(true)}
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center bg-[#7494C0]">
            <div className="max-w-md w-full rounded-3xl bg-[#5C7CA9]/75 border border-white/15 px-8 py-10 text-white shadow-xl space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-[#06C755] text-white flex items-center justify-center mx-auto shadow-md">
                <MessageCircle className="w-8 h-8" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                トークを選択して会話を始めよう
              </h2>
              <p className="text-sm text-white/85 leading-relaxed">
                左側のトーク一覧や友達リストから相手を選ぶか、新しい合言葉ルーム・グループを作成してください。
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleOpenAiFriend()}
                  className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#06C755] to-[#0284C7] hover:opacity-95 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-opacity shadow-sm"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>AIフレンドと話す</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenKeepMemo()}
                  className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Bookmark className="w-4 h-4 text-[#8DE055]" aria-hidden="true" />
                  <span>Keepメモ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPassphraseModalOpen(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Hash className="w-4 h-4 text-[#52709E]" aria-hidden="true" />
                  <span>合言葉ルームに入る</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreateGroupOpen(true)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <MessageCirclePlus className="w-4 h-4" aria-hidden="true" />
                  <span>グループ作成</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <QrCodeModal
        isOpen={isQrModalOpen}
        inviteUrl={inviteUrl}
        userId={userProfile.userId}
        nickname={userProfile.nickname}
        onClose={() => setIsQrModalOpen(false)}
      />

      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        myUserId={userProfile.userId}
        friends={friends}
        allUsers={allRegisteredUsers}
        isSubmitting={isCreatingGroup}
        onCreateGroup={handleCreateGroup}
        onClose={() => setIsCreateGroupOpen(false)}
      />

      <PassphraseRoomModal
        isOpen={isPassphraseModalOpen}
        onJoinRoom={handleJoinPassphraseRoom}
        onClose={() => setIsPassphraseModalOpen(false)}
      />

      {viewerIsOwner && (
        <OwnerConsoleModal
          isOpen={ownerConsoleState.open}
          initialTab={ownerConsoleState.initialTab}
          prefillBanTarget={ownerConsoleState.prefillBanTarget}
          profile={userProfile}
          ownerPrefs={ownerPrefs}
          friends={friends}
          allUsers={allRegisteredUsers}
          rooms={rooms}
          activeRoom={activeRoom}
          activeRoomSummary={activeRoomSummary}
          activeRoomMessages={activeRoomMessages}
          activeRoomPresence={activeRoomPresence}
          allBans={allBans}
          onClose={() =>
            setOwnerConsoleState((prev) => ({
              ...prev,
              open: false,
              prefillBanTarget: null,
            }))
          }
          onUpdateOwnerPrefs={handleUpdateOwnerPrefs}
          onUsersChanged={() => {
            invalidateRegisteredUsersCache();
            refreshRegisteredUsers(true);
          }}
          onOpenDirectDm={handleOpenDirectDmByUserId}
          onAddFriend={async (targetId) => {
            const friend = await addFriendById(userProfile, targetId);
            setGlobalToast(`${friend.nickname} さんを友達に追加しました`);
          }}
          onJoinPassphraseRoom={handleJoinPassphraseRoom}
          onOpenExistingRoom={(room) =>
            setActiveRoom({
              roomId: room.roomId,
              name: room.name,
              type: room.type,
            })
          }
          onSendAnnouncement={async (text, pinAnnouncement) => {
            if (!activeRoom) return;
            await sendOwnerAnnouncement({
              roomDocId: activeRoom.roomId,
              roomName: activeRoom.name,
              senderProfile: userProfile,
              text,
              pinAnnouncement,
            });
          }}
          onBanUser={async ({ targetUserId, durationMs, durationLabel, reason }) => {
            await banUserAccount({
              targetUserId,
              bannedUntilMs: computeBanUntilMs(durationMs),
              durationLabel,
              reason,
              actorProfile: userProfile,
            });
            setGlobalToast(`${targetUserId} をBANしました（${durationLabel}）`);
          }}
          onUnbanUser={async (targetUserId) => {
            await unbanUserAccount(targetUserId);
            setGlobalToast(`${targetUserId} のBANを解除しました`);
          }}
          onUpdateRoomModeration={async (settings) => {
            if (!activeRoom) return;
            await updateRoomModerationSettings({
              roomDocId: activeRoom.roomId,
              roomName: activeRoom.name,
              ...settings,
              lockedBy: userProfile.userId,
            });
            setGlobalToast('ルームのモデレーション設定を更新しました');
          }}
        />
      )}

      <NotificationBanner
        banner={activeBanner}
        onOpenRoom={(b) => {
          setActiveBanner(null);
          setActiveTab('talks');
          setActiveRoom({
            roomId: b.roomId,
            name: b.roomName,
            type: b.roomType,
          });
        }}
        onDismiss={() => setActiveBanner(null)}
      />

      <NotificationsInboxModal
        isOpen={isInboxOpen}
        items={notificationInbox}
        onClose={() => setIsInboxOpen(false)}
        onSelectNotification={(item) => {
          const next = notificationInbox.map((n) =>
            n.id === item.id ? { ...n, read: true } : n
          );
          setNotificationInbox(saveNotificationHistory(userProfile.userId, next));
          setIsInboxOpen(false);
          setActiveTab('talks');
          setActiveRoom({
            roomId: item.roomId,
            name: item.roomName,
            type: item.roomType,
          });
        }}
        onMarkAllRead={() => {
          setNotificationInbox(markAllNotificationsRead(userProfile.userId));
          setGlobalToast('通知履歴をすべて既読にしました');
        }}
        onClearAll={() => {
          setNotificationInbox(saveNotificationHistory(userProfile.userId, []));
          setGlobalToast('通知履歴をクリアしました');
        }}
        onOpenNotificationSettings={() => {
          setIsInboxOpen(false);
          setActiveTab('settings');
        }}
      />

      <BookmarksAndSearchModal
        isOpen={bookmarksModalState.open}
        initialTab={bookmarksModalState.tab}
        bookmarks={bookmarkedMessages}
        rooms={rooms}
        friends={friends}
        friendAliases={friendAliases}
        myUserId={userProfile.userId}
        onClose={() => setBookmarksModalState((prev) => ({ ...prev, open: false }))}
        onOpenRoomById={(rId, rName, rType) => {
          setBookmarksModalState((prev) => ({ ...prev, open: false }));
          setActiveTab('talks');
          setActiveRoom({ roomId: rId, name: rName, type: rType });
        }}
        onRemoveBookmark={(item) => {
          const updated = toggleBookmarkMessage(userProfile.userId, {
            messageId: item.messageId,
            roomId: item.roomId,
            roomName: item.roomName,
            roomType: item.roomType,
            senderName: item.senderName,
            preview: item.preview,
            createdAtMs: item.createdAtMs,
          });
          setBookmarkedMessages(updated);
          setGlobalToast('ブックマークを解除しました');
        }}
      />

      <QuickSwitcherModal
        isOpen={showQuickSwitcher}
        profile={userProfile}
        rooms={rooms}
        friends={friends}
        allUsers={allRegisteredUsers}
        friendAliases={friendAliases}
        canViewUserIds={canViewUserIds}
        onClose={() => setShowQuickSwitcher(false)}
        onSelectRoom={(room) => {
          setActiveTab('talks');
          setActiveRoom({
            roomId: room.roomId,
            name: room.name,
            type: room.type,
          });
        }}
        onSelectUser={(uid, hint) => void handleOpenDirectDmByUserId(uid, hint)}
        onOpenKeepMemo={() => void handleOpenKeepMemo()}
        onOpenAiFriend={() => void handleOpenAiFriend()}
      />

      <UtilitySuiteModal
        isOpen={isUtilitySuiteOpen}
        activeRoomName={activeRoom?.name ?? rooms[0]?.name ?? 'Keepメモ'}
        roomParticipantNames={activeRoomPresence.map((p) => p.nickname).filter(Boolean)}
        onClose={() => setIsUtilitySuiteOpen(false)}
        onSendToChat={async (summaryText) => {
          const target = activeRoom ?? rooms[0];
          if (target) {
            await sendTextMessage({
              roomDocId: target.roomId,
              roomName: target.name,
              senderProfile: userProfile,
              text: summaryText,
            });
            setGlobalToast(`「${target.name}」に送信しました`);
          } else {
            const keepId = deriveKeepMemoRoomId(userProfile.userId);
            await ensureRoomExists(keepId, 'Keepメモ', 'dm', [userProfile.userId]);
            await sendTextMessage({
              roomDocId: keepId,
              roomName: 'Keepメモ',
              senderProfile: userProfile,
              text: summaryText,
            });
            setGlobalToast('Keepメモに保存しました');
          }
        }}
        onSaveToKeep={async (summaryText) => {
          const keepId = deriveKeepMemoRoomId(userProfile.userId);
          await ensureRoomExists(keepId, 'Keepメモ', 'dm', [userProfile.userId]);
          await sendTextMessage({
            roomDocId: keepId,
            roomName: 'Keepメモ',
            senderProfile: userProfile,
            text: summaryText,
          });
          setGlobalToast('Keepメモに保存しました');
        }}
      />

      <VersionBadge
        hasActiveRoom={Boolean(activeRoom)}
        isWideTab={isWideWorkspaceTab}
      />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ChatAppContent />
    </ErrorBoundary>
  );
}
