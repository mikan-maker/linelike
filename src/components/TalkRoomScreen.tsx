import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  BarChart3,
  Bookmark,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Loader2,
  Lock,
  MessageSquareText,
  Pin,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  answerCall,
  createMixedAudioRecorder,
  createVideoAudioRecorder,
  startCall,
  subscribeToRoomCalls,
  switchCameraFacingMode,
  updateCallStatus,
  type ActiveCallHandle,
  type MixedCallRecorder,
} from '../services/callService';
import {
  addMembersToGroupRoom,
  appendTodoItemToRoomNoteOrCreate,
  closeRoomPoll,
  createRoomNote,
  createRoomPoll,
  deleteExpiredMessage,
  deleteRoomNote,
  deleteRoomPoll,
  editTextMessage,
  ensureRoomExists,
  forwardMessageToRoom,
  markMessagesAsRead,
  pinMessageInRoom,
  removeRoomPresence,
  renameGroupRoom,
  sendImageMessage,
  sendStickerMessage,
  sendTextMessage,
  sendVideoMessage,
  sendVoiceMessage,
  setTypingStatus,
  subscribeToRoom,
  subscribeToRoomMessages,
  subscribeToRoomNotes,
  subscribeToRoomPolls,
  subscribeToRoomPresence,
  subscribeToTyping,
  toggleMessageReaction,
  toggleRoomNoteChecklistItem,
  unpinMessageInRoom,
  unsendMessage,
  upsertRoomPresence,
  voteOnRoomPoll,
} from '../services/chatService';
import {
  AI_FRIEND_PROFILE,
  AI_FRIEND_USER_ID,
  buildInviteShareUrl,
  buildRoomShareUrl,
  collectDiscoveredUsers,
  computePollResults,
  deriveDmRoomId,
  evaluateImageSendRate,
  evaluateSlowModeRemainingSec,
  executeSlashCommand,
  findFirstUnreadMessageId,
  findMatchingMessageIds,
  formatBanRemaining,
  formatDateSeparator,
  formatTranscriptText,
  getMessagePreviewText,
  getUnreadIncomingMessageIds,
  getWallpaperTheme,
  isKeepMemoRoom,
  isMessageBookmarked,
  isMessageExpired,
  isPresenceOnline,
  isSameDay,
  isUserBanActive,
  loadRecentImageSendTimestamps,
  loadRoomReadMap,
  loadRoomWallpaper,
  recordImageSendTimestamp,
  saveRoomReadTimestamp,
  saveRoomWallpaper,
  shouldNotifyIncomingMessage,
  type BookmarkedMessageItem,
  type CallSession,
  type ChatMessage,
  type ChatPreferences,
  type ChatUserProfile,
  type ChatWallpaperId,
  type FriendEntry,
  type ReplyRef,
  type RoomNote,
  type RoomPoll,
  type RoomPresenceEntry,
  type RoomSummary,
  type ScheduledMessage,
  type UserBanRecord,
} from '../utils/chatLogic';
import { generateAiChatResponse, generateAiSmartReplies } from '../services/aiService';
import { inferMediaKindFromFileOrUrl } from '../services/kukuMediaService';
import {
  getNotificationPermissionState,
  showChatOsNotification,
} from '../utils/notifications';
import { playReceiveChimeSound, playSendPopSound } from '../utils/soundEffects';
import { CallOverlay, type ActiveCallUiState } from './CallOverlay';
import { ChatFooter } from './ChatFooter';
import { ChatHeader } from './ChatHeader';
import { ForwardMessageModal } from './ForwardMessageModal';
import { GroupMembersModal } from './GroupMembersModal';
import { ImageLightbox } from './ImageLightbox';
import { MessageActionDialog } from './MessageActionDialog';
import { MessageBubble, TypingIndicatorBubble } from './MessageBubble';
import { RoomToolsDrawer, type RoomToolsTab } from './RoomToolsDrawer';
import { StickerPanel } from './StickerPanel';

interface TalkRoomScreenProps {
  profile: ChatUserProfile;
  roomId: string;
  roomName: string;
  roomType: 'passphrase' | 'dm' | 'group';
  stealthMode: boolean;
  preferences: ChatPreferences;
  scheduledMessages: ScheduledMessage[];
  rooms: RoomSummary[];
  friends: FriendEntry[];
  allUsers?: ChatUserProfile[];
  friendAliases?: Record<string, string>;
  mutedRoomIds: string[];
  bookmarkedMessages?: BookmarkedMessageItem[];
  viewerIsOwner?: boolean;
  canViewUserIds?: boolean;
  showInlineUserIds?: boolean;
  myBanRecord?: UserBanRecord | null;
  onOpenOwnerConsole?: () => void;
  onOpenRoomParticipants?: () => void;
  onBanUser?: (userId: string, nicknameHint?: string) => void;
  onMessagesChange?: (messages: ChatMessage[]) => void;
  onPresenceChange?: (presence: RoomPresenceEntry[]) => void;
  onRoomMetaChange?: (room: RoomSummary | null) => void;
  onToggleBookmark?: (
    message: ChatMessage,
    roomName: string,
    roomType: 'passphrase' | 'dm' | 'group'
  ) => void;
  onRoomRenamed?: (roomId: string, newName: string) => void;
  onLeaveGroup?: (roomId: string) => Promise<void>;
  onRefreshDirectory?: () => void;
  onDirectDmUser?: (userId: string, nicknameHint?: string) => void;
  onToggleStealth: () => void;
  onToggleMuteRoom: (roomId: string) => void;
  onUpdatePreferences: (next: ChatPreferences) => void;
  onSaveToKeepMemo?: (msg: ChatMessage) => Promise<void>;
  onBack: () => void;
  onRoomReadUpdated: (readMap: Record<string, number>) => void;
  onScheduleMessage: (roomId: string, roomName: string, text: string, ttlSeconds: number, sendAtMs: number) => Promise<void>;
  onSendScheduledNow: (item: ScheduledMessage) => Promise<void>;
  onCancelScheduled: (id: string) => Promise<void>;
  onOpenUtilitySuite?: () => void;
}

export function TalkRoomScreen({
  profile,
  roomId,
  roomName,
  roomType,
  stealthMode,
  preferences,
  scheduledMessages,
  rooms,
  friends,
  allUsers = [],
  friendAliases = {},
  mutedRoomIds,
  bookmarkedMessages = [],
  viewerIsOwner = false,
  canViewUserIds,
  showInlineUserIds = true,
  myBanRecord = null,
  onOpenOwnerConsole,
  onOpenRoomParticipants,
  onBanUser,
  onMessagesChange,
  onPresenceChange,
  onRoomMetaChange,
  onToggleBookmark,
  onRoomRenamed,
  onLeaveGroup,
  onRefreshDirectory,
  onDirectDmUser,
  onToggleStealth,
  onToggleMuteRoom,
  onUpdatePreferences,
  onSaveToKeepMemo,
  onBack,
  onRoomReadUpdated,
  onScheduleMessage,
  onSendScheduledNow,
  onCancelScheduled,
  onOpenUtilitySuite,
}: TalkRoomScreenProps) {
  const [roomMeta, setRoomMeta] = useState<RoomSummary | null>(null);
  const [roomPresence, setRoomPresence] = useState<RoomPresenceEntry[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lastSentAtMs, setLastSentAtMs] = useState(0);
  const [imageSpamBanner, setImageSpamBanner] = useState<{
    status: 'warning' | 'cooldown';
    message: string;
  } | null>(null);
  const [polls, setPolls] = useState<RoomPoll[]>([]);
  const [notes, setNotes] = useState<RoomNote[]>([]);
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const [isDeletingMessage, setIsDeletingMessage] = useState(false);
  const [isForwarding, setIsForwarding] = useState(false);
  const [disappearingTtlSec, setDisappearingTtlSec] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [wallpaperId, setWallpaperId] = useState<ChatWallpaperId>(() =>
    loadRoomWallpaper(roomId)
  );
  const [isStickerOpen, setIsStickerOpen] = useState(false);
  const [burstSentCount, setBurstSentCount] = useState(0);
  const [isGroupMembersOpen, setIsGroupMembersOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [replyingTo, setReplyingTo] = useState<ReplyRef | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [previewImageMessage, setPreviewImageMessage] = useState<ChatMessage | null>(null);
  const [isRoomToolsOpen, setIsRoomToolsOpen] = useState(false);
  const [roomToolsTab, setRoomToolsTab] = useState<RoomToolsTab>('polls');
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unreadWhileScrolledCount, setUnreadWhileScrolledCount] = useState(0);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(() => new Set());
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [aiSmartReplies, setAiSmartReplies] = useState<string[]>([]);
  const [isGeneratingAiReplies, setIsGeneratingAiReplies] = useState(false);
  const [isAiTyping, setIsAiTyping] = useState(false);

  // WebRTC Audio & Video Call + Recording State
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [activeCallState, setActiveCallState] = useState<ActiveCallUiState | null>(null);
  const [localStreamState, setLocalStreamState] = useState<MediaStream | null>(null);
  const [remoteStreamState, setRemoteStreamState] = useState<MediaStream | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const callHandleRef = useRef<ActiveCallHandle | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MixedCallRecorder | null>(null);
  const activeCallIdRef = useRef<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevMessageCountRef = useRef<number>(0);
  const prevLatestMessageIdRef = useRef<string | null>(null);
  const initialLastReadMsRef = useRef<number>(loadRoomReadMap()[roomId] ?? 0);
  const markingIdsRef = useRef<Set<string>>(new Set());
  const expiringIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (!highlightedId) return;
    const t = window.setTimeout(() => setHighlightedId(null), 1600);
    return () => window.clearTimeout(t);
  }, [highlightedId]);

  // Reset room-transient states when switching rooms in 2-pane mode
  useEffect(() => {
    setSelectedMessage(null);
    setForwardingMessage(null);
    setPreviewImageMessage(null);
    setReplyingTo(null);
    setSearchQuery('');
    setActiveMatchIndex(0);
    setIsSearchOpen(false);
    setIsStickerOpen(false);
    setIsRoomToolsOpen(false);
    setShowScrollDown(false);
    setUnreadWhileScrolledCount(0);
    setSelectionMode(false);
    setSelectedMessageIds(new Set());
    setAiSmartReplies([]);
    setIsAiTyping(false);
    setRoomPresence([]);
    setLastSentAtMs(0);
    setImageSpamBanner(null);
    setWallpaperId(loadRoomWallpaper(roomId));
    initialLastReadMsRef.current = loadRoomReadMap()[roomId] ?? 0;
    prevMessageCountRef.current = 0;
    prevLatestMessageIdRef.current = null;
    onMessagesChange?.([]);
    onPresenceChange?.([]);
    onRoomMetaChange?.(null);
  }, [onMessagesChange, onPresenceChange, onRoomMetaChange, roomId]);

  // Subscribe to Room metadata, Presence, Messages, Polls, Notes, Typing, and WebRTC Calls
  useEffect(() => {
    let active = true;
    setIsLoadingMessages(true);
    setErrorBanner(null);

    if (roomType === 'passphrase') {
      void ensureRoomExists(roomId, roomName, 'passphrase', [profile.userId]).catch((err) => {
        if (!active) return;
        console.error(err);
        setErrorBanner('ルームへの接続に失敗しました。');
      });
    }

    const unsubRoom = subscribeToRoom(
      roomId,
      (meta) => {
        if (active) {
          setRoomMeta(meta);
          onRoomMetaChange?.(meta);
        }
      },
      (err) => console.warn('Room meta error:', err)
    );

    const unsubPresence = subscribeToRoomPresence(roomId, (nextPresence) => {
      if (active) {
        setRoomPresence(nextPresence);
        onPresenceChange?.(nextPresence);
      }
    });

    let lastReadSyncAt = 0;
    let lastMsgCount = -1;
    const unsubMessages = subscribeToRoomMessages(
      roomId,
      (nextMessages) => {
        if (!active) return;
        setMessages(nextMessages);
        onMessagesChange?.(nextMessages);
        setIsLoadingMessages(false);
        setErrorBanner(null);
        const now = Date.now();
        if (
          document.visibilityState === 'visible' &&
          (nextMessages.length !== lastMsgCount || now - lastReadSyncAt > 4000)
        ) {
          lastReadSyncAt = now;
          lastMsgCount = nextMessages.length;
          const updatedMap = saveRoomReadTimestamp(roomId, now);
          onRoomReadUpdated(updatedMap);
        }
      },
      (err) => {
        if (!active) return;
        console.error(err);
        setIsLoadingMessages(false);
        setErrorBanner(err?.message?.trim() || 'メッセージのリアルタイム同期に失敗しました。');
      }
    );

    const unsubPolls = subscribeToRoomPolls(roomId, (nextPolls) => {
      if (active) setPolls(nextPolls);
    });

    const unsubNotes = subscribeToRoomNotes(roomId, (nextNotes) => {
      if (active) setNotes(nextNotes);
    });

    const unsubTyping = subscribeToTyping(roomId, profile.userId, (names) => {
      if (active) setTypingNames(names);
    });

    const unsubCalls = subscribeToRoomCalls(roomId, (calls) => {
      if (!active) return;
      const now = Date.now();
      const ringing = calls.find(
        (c) =>
          c.status === 'ringing' &&
          c.callerId !== profile.userId &&
          now - c.createdAtMs < 60000
      );
      setIncomingCall(ringing ?? null);
    });

    return () => {
      active = false;
      unsubRoom();
      unsubPresence();
      unsubMessages();
      unsubPolls();
      unsubNotes();
      unsubTyping();
      unsubCalls();
    };
  }, [onPresenceChange, onRoomMetaChange, onRoomReadUpdated, profile.userId, roomId, roomName, roomType]);

  // Live Room Presence Heartbeat (allows Owner to view active participants & u_ codes)
  const latestProfileForPresenceRef = useRef(profile);
  latestProfileForPresenceRef.current = profile;

  useEffect(() => {
    if (!roomId || !profile.userId) return;
    let disposed = false;

    const sendHeartbeat = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      void upsertRoomPresence({
        roomDocId: roomId,
        roomName,
        profile: latestProfileForPresenceRef.current,
      });
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 45_000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisChange);
      void removeRoomPresence(roomId, profile.userId);
    };
  }, [profile.userId, roomId, roomName]);

  // Live 1s countdown ticker & automatic deletion for expiring messages + BAN/slow-mode/image cooldown
  const hasActiveTimers = useMemo(
    () => messages.some((m) => m.ttlSeconds > 0 && m.expireAtMs > 0),
    [messages]
  );
  const needsLiveTicker =
    hasActiveTimers ||
    isUserBanActive(myBanRecord, nowMs) ||
    (!viewerIsOwner && (roomMeta?.slowModeSec ?? 0) > 0 && lastSentAtMs > 0) ||
    imageSpamBanner?.status === 'cooldown';

  useEffect(() => {
    if (!needsLiveTicker) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (hasActiveTimers) {
        messages.forEach((m) => {
          if (isMessageExpired(m, current) && !expiringIdsRef.current.has(m.id)) {
            expiringIdsRef.current.add(m.id);
            void deleteExpiredMessage(roomId, m.id).finally(() => {
              expiringIdsRef.current.delete(m.id);
            });
          }
        });
      }
      if (imageSpamBanner?.status === 'cooldown') {
        const recheck = evaluateImageSendRate(loadRecentImageSendTimestamps(current), current);
        if (recheck.status !== 'cooldown') {
          setImageSpamBanner(null);
        } else {
          setImageSpamBanner({ status: 'cooldown', message: recheck.message });
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasActiveTimers, imageSpamBanner?.status, messages, needsLiveTicker, roomId]);

  const showScrollDownRef = useRef(showScrollDown);
  showScrollDownRef.current = showScrollDown;

  // Auto-scroll to bottom & play receive sound on new incoming messages
  const scrollToBottom = useCallback((smooth = true) => {
    setUnreadWhileScrolledCount(0);
    const runScroll = () => {
      const container = scrollContainerRef.current;
      if (!container) return;
      container.scrollTo({
        top: container.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    };
    window.requestAnimationFrame(() => {
      runScroll();
      if (!smooth) {
        // Initial room load: second rAF guarantees images/stickers/replies have settled
        window.requestAnimationFrame(runScroll);
      }
    });
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!showScrollDownRef.current) {
        container.scrollTo({ top: container.scrollHeight, behavior: 'auto' });
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [roomId]);

  const isMuted = mutedRoomIds.includes(roomId);

  useEffect(() => {
    const prevCount = prevMessageCountRef.current;
    const prevLatestId = prevLatestMessageIdRef.current;
    const latest = messages[messages.length - 1] ?? null;
    const hasNewTail =
      Boolean(latest) &&
      (prevCount === 0 || latest!.id !== prevLatestId || messages.length > prevCount);

    if (hasNewTail && latest) {
      if (prevCount === 0 || !showScrollDown || latest.senderId === profile.userId) {
        scrollToBottom(prevCount > 0);
      } else {
        let addedIncomingCount = 0;
        if (prevLatestId) {
          const prevIdx = messages.findIndex((m) => m.id === prevLatestId);
          const addedSlice = prevIdx >= 0 ? messages.slice(prevIdx + 1) : [latest];
          addedIncomingCount = addedSlice.filter((m) => m.senderId !== profile.userId).length;
        } else if (messages.length > prevCount) {
          addedIncomingCount = messages
            .slice(prevCount)
            .filter((m) => m.senderId !== profile.userId).length;
        }
        if (addedIncomingCount > 0) {
          setUnreadWhileScrolledCount((c) => c + addedIncomingCount);
        }
      }
      if (
        prevCount > 0 &&
        latest.id !== prevLatestId &&
        latest.senderId !== profile.userId &&
        !isMuted
      ) {
        if (preferences.soundEffectsEnabled) {
          playReceiveChimeSound();
        }
        if (
          roomType === 'passphrase' &&
          shouldNotifyIncomingMessage({
            enabled: preferences.desktopNotificationsEnabled,
            permission: getNotificationPermissionState(),
            roomId,
            activeRoomId: roomId,
            lastSenderId: latest.senderId,
            myUserId: profile.userId,
            lastMessageAtMs: latest.createdAtMs,
            previousSeenAtMs: 0,
            isDocumentHidden: document.visibilityState !== 'visible',
            hasWindowFocus: typeof document.hasFocus === 'function' ? document.hasFocus() : true,
            isMuted,
            isKeepMemo: false,
          })
        ) {
          void showChatOsNotification({
            title: `${roomName} (${latest.senderName})`,
            body: getMessagePreviewText(latest) || '新しいメッセージ',
            tag: `room_${roomId}`,
            roomId,
            roomName,
            roomType,
          });
        }
      }
    }
    prevMessageCountRef.current = messages.length;
    prevLatestMessageIdRef.current = latest?.id ?? null;
  }, [
    isMuted,
    messages,
    preferences.desktopNotificationsEnabled,
    preferences.soundEffectsEnabled,
    profile.userId,
    roomId,
    roomName,
    roomType,
    scrollToBottom,
    showScrollDown,
  ]);

  // Stealth-aware Read Receipt Synchronization
  const syncReadReceipts = useCallback(() => {
    if (stealthMode || document.visibilityState !== 'visible') return;
    const unreadIds = getUnreadIncomingMessageIds(
      messages,
      profile.userId,
      stealthMode
    ).filter((id) => !markingIdsRef.current.has(id));
    if (unreadIds.length === 0) return;

    unreadIds.forEach((id) => markingIdsRef.current.add(id));
    void markMessagesAsRead(roomId, unreadIds, profile.userId).finally(() => {
      unreadIds.forEach((id) => markingIdsRef.current.delete(id));
    });
  }, [messages, profile.userId, roomId, stealthMode]);

  useEffect(() => {
    syncReadReceipts();
  }, [syncReadReceipts]);

  useEffect(() => {
    const onBecameVisible = () => {
      if (document.visibilityState === 'visible') {
        const updatedMap = saveRoomReadTimestamp(roomId, Date.now());
        onRoomReadUpdated(updatedMap);
        syncReadReceipts();
      }
    };
    document.addEventListener('visibilitychange', onBecameVisible);
    window.addEventListener('focus', onBecameVisible);
    return () => {
      document.removeEventListener('visibilitychange', onBecameVisible);
      window.removeEventListener('focus', onBecameVisible);
    };
  }, [onRoomReadUpdated, roomId, syncReadReceipts]);

  // Call duration ticker
  useEffect(() => {
    if (!activeCallState || activeCallState.status !== 'connected') return;
    const interval = window.setInterval(() => {
      setActiveCallState((prev) =>
        prev ? { ...prev, durationSec: prev.durationSec + 1 } : null
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCallState?.status]);

  // Cleanup call on unmount or room change
  const teardownCallResources = useCallback(() => {
    callHandleRef.current?.cleanup();
    callHandleRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    setLocalStreamState(null);
    setRemoteStreamState(null);
    setHasRemoteVideo(false);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    recorderRef.current = null;
    activeCallIdRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      teardownCallResources();
    };
  }, [teardownCallResources, roomId]);

  const bindRemoteStream = useCallback((stream: MediaStream) => {
    remoteStreamRef.current = stream;
    setRemoteStreamState(stream);
    setHasRemoteVideo(stream.getVideoTracks().some((t) => t.readyState === 'live'));
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      void remoteAudioRef.current.play().catch(() => {});
    }
  }, []);

  const handleStartCall = async (callType: 'audio' | 'video') => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast(
        callType === 'video'
          ? 'このブラウザはビデオ通話に対応していません'
          : 'このブラウザは音声通話に対応していません'
      );
      return;
    }
    try {
      const localStream = await navigator.mediaDevices.getUserMedia(
        callType === 'video'
          ? { audio: true, video: { facingMode: 'user' } }
          : { audio: true }
      );
      localStreamRef.current = localStream;
      setLocalStreamState(localStream);
      setActiveCallState({
        callType,
        status: 'calling',
        durationSec: 0,
        isMuted: false,
        isCameraOff: false,
        facingMode: 'user',
        isMinimized: false,
        isRecording: false,
        recordingUrl: null,
      });

      const handle = await startCall({
        roomDocId: roomId,
        callerId: profile.userId,
        callerName: profile.nickname,
        callType,
        localStream,
        onRemoteStream: bindRemoteStream,
        onStateChange: (status) => {
          if (status === 'connected') {
            setActiveCallState((prev) =>
              prev ? { ...prev, status: 'connected' } : null
            );
          } else if (status === 'ended' || status === 'declined') {
            teardownCallResources();
            setActiveCallState(null);
            showToast(status === 'declined' ? '通話が拒否されました' : '通話が終了しました');
          }
        },
      });
      callHandleRef.current = handle;
      activeCallIdRef.current = handle.callId;
    } catch (err) {
      teardownCallResources();
      setActiveCallState(null);
      showToast(
        err instanceof Error && err.name === 'NotAllowedError'
          ? callType === 'video'
            ? 'カメラとマイクの使用許可が必要です'
            : 'マイクの使用許可が必要です'
          : callType === 'video'
            ? 'ビデオ通話の開始に失敗しました'
            : '音声通話の開始に失敗しました'
      );
    }
  };

  const handleAcceptIncomingCall = async () => {
    if (!incomingCall) return;
    const isVideo = incomingCall.callType === 'video';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('このブラウザは通話に対応していません');
      return;
    }
    try {
      const localStream = await navigator.mediaDevices.getUserMedia(
        isVideo ? { audio: true, video: { facingMode: 'user' } } : { audio: true }
      );
      localStreamRef.current = localStream;
      setLocalStreamState(localStream);
      setActiveCallState({
        callType: incomingCall.callType,
        status: 'connected',
        durationSec: 0,
        isMuted: false,
        isCameraOff: false,
        facingMode: 'user',
        isMinimized: false,
        isRecording: false,
        recordingUrl: null,
      });

      const handle = await answerCall({
        roomDocId: roomId,
        call: incomingCall,
        calleeId: profile.userId,
        localStream,
        onRemoteStream: bindRemoteStream,
        onStateChange: (status) => {
          if (status === 'ended' || status === 'declined') {
            teardownCallResources();
            setActiveCallState(null);
            showToast('通話が終了しました');
          }
        },
      });
      callHandleRef.current = handle;
      activeCallIdRef.current = incomingCall.callId;
      setIncomingCall(null);
    } catch {
      teardownCallResources();
      setActiveCallState(null);
      showToast(
        isVideo
          ? '応答に失敗しました（カメラ・マイク許可を確認してください）'
          : '応答に失敗しました（マイク許可を確認してください）'
      );
    }
  };

  const handleDeclineIncomingCall = async () => {
    if (!incomingCall) return;
    await updateCallStatus(roomId, incomingCall.callId, 'declined');
    setIncomingCall(null);
  };

  const handleHangup = async () => {
    const cId = activeCallIdRef.current;
    if (recorderRef.current) {
      try {
        await recorderRef.current.stop();
      } catch {
        // Ignore recorder stop error on hangup
      }
    }
    teardownCallResources();
    setActiveCallState(null);
    if (cId) {
      await updateCallStatus(roomId, cId, 'ended');
    }
  };

  const handleToggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream || !activeCallState) return;
    const nextMuted = !activeCallState.isMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setActiveCallState((prev) => (prev ? { ...prev, isMuted: nextMuted } : null));
  };

  const handleToggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream || !activeCallState) return;
    const nextOff = !activeCallState.isCameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setActiveCallState((prev) => (prev ? { ...prev, isCameraOff: nextOff } : null));
  };

  const handleSwitchCamera = async () => {
    const stream = localStreamRef.current;
    if (!stream || !activeCallState) return;
    const nextFacing = activeCallState.facingMode === 'user' ? 'environment' : 'user';
    try {
      const updated = await switchCameraFacingMode(
        callHandleRef.current?.pc ?? null,
        stream,
        nextFacing
      );
      localStreamRef.current = updated;
      setLocalStreamState(new MediaStream(updated.getTracks()));
      setActiveCallState((prev) => (prev ? { ...prev, facingMode: nextFacing } : null));
    } catch {
      showToast('カメラの切り替えに失敗しました');
    }
  };

  const handleToggleRecording = async () => {
    if (!activeCallState || !localStreamRef.current) return;
    if (!activeCallState.isRecording) {
      try {
        const rec =
          activeCallState.callType === 'video'
            ? createVideoAudioRecorder(localStreamRef.current, remoteStreamRef.current)
            : createMixedAudioRecorder(localStreamRef.current, remoteStreamRef.current);
        rec.start();
        recorderRef.current = rec;
        setActiveCallState((prev) =>
          prev ? { ...prev, isRecording: true, recordingUrl: null } : null
        );
        showToast(
          activeCallState.callType === 'video'
            ? 'ビデオ通話の録画を開始しました'
            : '通話の録音を開始しました'
        );
      } catch {
        showToast('このブラウザは録画・録音機能に対応していません');
      }
    } else if (recorderRef.current) {
      const blob = await recorderRef.current.stop();
      recorderRef.current = null;
      const url = URL.createObjectURL(blob);
      setActiveCallState((prev) =>
        prev ? { ...prev, isRecording: false, recordingUrl: url } : null
      );
      showToast('録画・録音を停止しました。「保存」からダウンロードできます');
    }
  };

  const handleShareRoom = async () => {
    const shareUrl =
      roomType === 'passphrase'
        ? buildRoomShareUrl(window.location.origin, window.location.pathname, roomName)
        : buildInviteShareUrl(window.location.origin, window.location.pathname, profile.userId);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast(
        roomType === 'passphrase'
          ? 'ルーム共有URLをコピーしました'
          : 'あなたの招待URLをコピーしました'
      );
    } catch {
      showToast('URLのコピーに失敗しました');
    }
  };

  const isAiFriendRoom = roomId === deriveDmRoomId(profile.userId, AI_FRIEND_USER_ID);

  const handleGenerateAiReplies = async (targetMessage?: ChatMessage) => {
    const lastIncoming =
      targetMessage && targetMessage.text
        ? targetMessage
        : [...messages].reverse().find((m) => m.senderId !== profile.userId && m.text);
    const promptText = lastIncoming
      ? lastIncoming.text
      : messages[messages.length - 1]?.text || 'こんにちは！最近どう？';
    const recentHistory = messages.slice(-8).map((m) => ({
      role: m.senderId === profile.userId ? ('user' as const) : ('assistant' as const),
      text:
        m.text ||
        (m.type === 'image'
          ? '[画像]'
          : m.type === 'video'
            ? '[動画]'
            : m.type === 'sticker'
              ? '[スタンプ]'
              : '[音声]'),
    }));
    setIsGeneratingAiReplies(true);
    try {
      const suggestions = await generateAiSmartReplies(promptText, recentHistory);
      setAiSmartReplies(suggestions);
    } catch {
      setAiSmartReplies(['了解です！', 'ありがとうございます！', 'なるほどですね！']);
    } finally {
      setIsGeneratingAiReplies(false);
    }
  };

  const handleSpeakText = (text: string) => {
    setSelectedMessage(null);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('このブラウザは読み上げ機能に対応していません');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ja-JP';
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
      showToast('メッセージを読み上げています');
    } catch {
      showToast('読み上げに失敗しました');
    }
  };

  const isBanActive = isUserBanActive(myBanRecord, nowMs);
  const slowModeRemainingSec = evaluateSlowModeRemainingSec({
    slowModeSec: roomMeta?.slowModeSec ?? 0,
    isOwner: viewerIsOwner,
    lastSentAtMs,
    nowMs,
  });
  const composerDisabledReason = isBanActive
    ? `アカウント利用制限中（${formatBanRemaining(myBanRecord, nowMs)}）${
        myBanRecord?.reason ? `：${myBanRecord.reason}` : ''
      }`
    : roomMeta?.isLocked && !viewerIsOwner
      ? 'オーナーにより発言ロック中（閲覧専用）'
      : null;

  const assertCanCompose = (): boolean => {
    if (composerDisabledReason) {
      showToast(composerDisabledReason);
      return false;
    }
    if (slowModeRemainingSec > 0) {
      showToast(`低速モード中です（あと ${slowModeRemainingSec}秒）`);
      return false;
    }
    return true;
  };

  const handleSendText = async (rawText: string) => {
    if (!assertCanCompose()) return;
    let textToSend = rawText;
    if (rawText.trim().startsWith('/')) {
      const cmdRes = executeSlashCommand(rawText);
      if (cmdRes.handled) {
        if (cmdRes.error) {
          showToast(cmdRes.error);
          return;
        }
        if (cmdRes.outputText) {
          textToSend = cmdRes.outputText;
        }
      }
    }

    try {
      await sendTextMessage({
        roomDocId: roomId,
        roomName,
        senderProfile: profile,
        text: textToSend,
        replyTo: replyingTo,
        ttlSeconds: disappearingTtlSec,
      });
      setLastSentAtMs(Date.now());
      setReplyingTo(null);
      if (preferences.soundEffectsEnabled) playSendPopSound();
      setAiSmartReplies([]);

      if (isAiFriendRoom) {
        setIsAiTyping(true);
        try {
          const history = messages.map((m) => ({
            role: m.senderId === profile.userId ? ('user' as const) : ('assistant' as const),
            text:
              m.text ||
              (m.type === 'image'
                ? '[画像]'
                : m.type === 'video'
                  ? '[動画]'
                  : m.type === 'sticker'
                    ? '[スタンプ]'
                    : '[音声]'),
          }));
          const aiReplyText = await generateAiChatResponse(textToSend, history);
          await sendTextMessage({
            roomDocId: roomId,
            roomName: AI_FRIEND_PROFILE.nickname,
            senderProfile: AI_FRIEND_PROFILE,
            text: aiReplyText,
          });
        } catch (aiErr) {
          showToast(aiErr instanceof Error ? aiErr.message : 'AI応答の取得に失敗しました');
        } finally {
          setIsAiTyping(false);
        }
      }
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'メッセージの送信に失敗しました');
    }
  };

  const handleSendSticker = async (stickerId: string) => {
    if (!assertCanCompose()) return;
    if (!preferences.stickerBurstMode) {
      setIsStickerOpen(false);
    } else {
      setBurstSentCount((c) => c + 1);
    }
    try {
      await sendStickerMessage({
        roomDocId: roomId,
        roomName,
        senderProfile: profile,
        stickerId,
        replyTo: replyingTo,
        ttlSeconds: disappearingTtlSec,
      });
      setLastSentAtMs(Date.now());
      setReplyingTo(null);
      if (preferences.soundEffectsEnabled) playSendPopSound();
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'スタンプの送信に失敗しました');
    }
  };

  const handleSendImage = async (file: File) => {
    if (!assertCanCompose()) return;
    if (inferMediaKindFromFileOrUrl(file.name, file.type) !== 'image') {
      showToast('画像ファイルのみ送信できます');
      return;
    }
    const rateBefore = evaluateImageSendRate(loadRecentImageSendTimestamps());
    if (rateBefore.status === 'cooldown') {
      setImageSpamBanner({ status: 'cooldown', message: rateBefore.message });
      showToast(rateBefore.message);
      return;
    }

    setIsUploadingImage(true);
    setImageUploadProgress(0);
    try {
      await sendImageMessage({
        roomDocId: roomId,
        roomName,
        senderProfile: profile,
        file,
        onProgress: (pct) => setImageUploadProgress(pct),
        replyTo: replyingTo,
        ttlSeconds: disappearingTtlSec,
      });
      setLastSentAtMs(Date.now());
      setReplyingTo(null);
      if (preferences.soundEffectsEnabled) playSendPopSound();

      const updatedTs = recordImageSendTimestamp();
      const rateAfter = evaluateImageSendRate(updatedTs);
      if (rateAfter.status === 'warning' || rateAfter.status === 'cooldown') {
        setImageSpamBanner({ status: rateAfter.status, message: rateAfter.message });
        showToast(rateAfter.message);
      }
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : '画像の送信に失敗しました');
    } finally {
      setIsUploadingImage(false);
      setImageUploadProgress(0);
    }
  };

  const handleSendVideo = async (videoParams: { file?: File; externalMediaUrl?: string }) => {
    if (!assertCanCompose()) return;
    setIsUploadingVideo(true);
    setVideoUploadProgress(0);
    try {
      await sendVideoMessage({
        roomDocId: roomId,
        roomName,
        senderProfile: profile,
        file: videoParams.file,
        externalMediaUrl: videoParams.externalMediaUrl,
        onProgress: (pct) => setVideoUploadProgress(pct),
        replyTo: replyingTo,
        ttlSeconds: disappearingTtlSec,
      });
      setLastSentAtMs(Date.now());
      setReplyingTo(null);
      if (preferences.soundEffectsEnabled) playSendPopSound();
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : '動画の送信に失敗しました');
    } finally {
      setIsUploadingVideo(false);
      setVideoUploadProgress(0);
    }
  };

  const handleSendVoice = async (blob: Blob, durationSec: number) => {
    if (!assertCanCompose()) return;
    setIsUploadingVoice(true);
    try {
      await sendVoiceMessage({
        roomDocId: roomId,
        roomName,
        senderProfile: profile,
        audioBlob: blob,
        durationSec,
        replyTo: replyingTo,
        ttlSeconds: disappearingTtlSec,
      });
      setLastSentAtMs(Date.now());
      setReplyingTo(null);
      if (preferences.soundEffectsEnabled) playSendPopSound();
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : '音声メッセージの送信に失敗しました');
    } finally {
      setIsUploadingVoice(false);
    }
  };

  const handleToggleReaction = async (msg: ChatMessage, emoji: string) => {
    setSelectedMessage(null);
    try {
      await toggleMessageReaction(roomId, msg.id, msg.reactions, profile.userId, emoji);
    } catch {
      showToast('リアクションの更新に失敗しました');
    }
  };

  const handleReplyToMessage = (msg: ChatMessage) => {
    setReplyingTo({
      messageId: msg.id,
      senderName: msg.senderName,
      preview: getMessagePreviewText(msg),
    });
    setSelectedMessage(null);
  };

  const handlePinMessage = async (msg: ChatMessage) => {
    setSelectedMessage(null);
    try {
      await pinMessageInRoom(roomId, msg);
      showToast('メッセージをピン留めしました');
    } catch {
      showToast('ピン留めに失敗しました');
    }
  };

  const handleUnpin = async () => {
    try {
      await unpinMessageInRoom(roomId);
      showToast('ピン留めを解除しました');
    } catch {
      showToast('解除に失敗しました');
    }
  };

  const handleJumpToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(messageId);
    }
  }, []);

  const handleUnsend = async (msg: ChatMessage) => {
    setIsDeletingMessage(true);
    try {
      await unsendMessage(roomId, msg.id, msg.imageUrl);
      setSelectedMessage(null);
      showToast('送信を取り消しました');
    } catch {
      showToast('送信取消に失敗しました');
    } finally {
      setIsDeletingMessage(false);
    }
  };

  const handleCopyMessageText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('テキストをコピーしました');
    } catch {
      showToast('コピーに失敗しました');
    } finally {
      setSelectedMessage(null);
    }
  };

  const handleEditMessage = async (msg: ChatMessage, newText: string) => {
    try {
      await editTextMessage(roomId, msg.id, newText);
      setSelectedMessage(null);
      showToast('メッセージを編集しました');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '編集に失敗しました');
      throw err;
    }
  };

  const handleRenameGroup = async (newName: string) => {
    const updated = await renameGroupRoom(roomId, currentRoomMemberIds, newName);
    onRoomRenamed?.(roomId, updated);
    showToast('グループ名を変更しました');
  };

  const handleAddGroupMembers = async (newMemberIds: string[]) => {
    await addMembersToGroupRoom(roomId, displayRoomName, currentRoomMemberIds, newMemberIds);
    showToast(`${newMemberIds.length}人のメンバーを追加しました`);
  };

  const handleDownloadTranscript = () => {
    const content = formatTranscriptText(displayRoomName, displayedMessages);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${displayRoomName.replace(/[/\\?%*:|"<>]/g, '_')}_履歴.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('トーク履歴をダウンロードしました');
  };

  const handleOpenToolsTab = (tab: RoomToolsTab) => {
    setRoomToolsTab(tab);
    setIsRoomToolsOpen(true);
  };

  const handleToggleSelectMessage = useCallback((msg: ChatMessage) => {
    setSelectedMessageIds((prev) => {
      const next = new Set(prev);
      if (next.has(msg.id)) next.delete(msg.id);
      else next.add(msg.id);
      return next;
    });
  }, []);

  const handleAddToTodoNote = async (msg: ChatMessage) => {
    setSelectedMessage(null);
    const todoText = getMessagePreviewText(msg);
    if (!todoText) return;
    try {
      await appendTodoItemToRoomNoteOrCreate({
        roomDocId: roomId,
        roomName: displayRoomName,
        authorProfile: profile,
        todoText,
        latestNote: notes[0] ?? null,
      });
      showToast('共有ノートのToDoに追加しました');
    } catch {
      showToast('ToDoへの追加に失敗しました');
    }
  };

  const displayedMessages = useMemo(
    () => messages.filter((m) => !isMessageExpired(m, nowMs)),
    [messages, nowMs]
  );

  const matchingIds = useMemo(
    () =>
      isSearchOpen && searchQuery.trim()
        ? findMatchingMessageIds(displayedMessages, searchQuery)
        : [],
    [displayedMessages, isSearchOpen, searchQuery]
  );

  useEffect(() => {
    if (!isSearchOpen || matchingIds.length === 0) {
      setActiveMatchIndex(0);
      return;
    }
    const latestIdx = matchingIds.length - 1;
    setActiveMatchIndex(latestIdx);
    handleJumpToMessage(matchingIds[latestIdx]);
  }, [handleJumpToMessage, isSearchOpen, matchingIds]);

  const stepSearchMatch = (delta: -1 | 1) => {
    if (matchingIds.length === 0) return;
    const nextIdx = (activeMatchIndex + delta + matchingIds.length) % matchingIds.length;
    setActiveMatchIndex(nextIdx);
    handleJumpToMessage(matchingIds[nextIdx]);
  };

  const firstUnreadMessageId = useMemo(
    () =>
      findFirstUnreadMessageId(
        displayedMessages,
        profile.userId,
        initialLastReadMsRef.current
      ),
    [displayedMessages, profile.userId]
  );

  const isKeepMemo = isKeepMemoRoom(roomId, profile.userId);
  const displayRoomName = useMemo(() => {
    if (isKeepMemo) return 'Keepメモ';
    if (isAiFriendRoom) return AI_FRIEND_PROFILE.nickname;
    if (roomType === 'dm') {
      const peerFriend = friends.find(
        (f) => f.roomId === roomId || roomMeta?.memberIds.includes(f.friendId)
      );
      if (peerFriend && friendAliases[peerFriend.friendId]) {
        return friendAliases[peerFriend.friendId];
      }
      return roomName;
    }
    return roomMeta?.name || roomName;
  }, [friendAliases, friends, isAiFriendRoom, isKeepMemo, roomId, roomMeta?.memberIds, roomMeta?.name, roomName, roomType]);

  const effectiveTypingNames = useMemo(
    () => (isAiTyping ? [...typingNames, AI_FRIEND_PROFILE.nickname] : typingNames),
    [isAiTyping, typingNames]
  );

  const roomScheduledMessages = useMemo(
    () => scheduledMessages.filter((s) => s.roomId === roomId),
    [roomId, scheduledMessages]
  );

  const activeWallpaper = getWallpaperTheme(wallpaperId);
  const openPolls = useMemo(() => polls.filter((p) => !p.isClosed), [polls]);
  const currentRoomMemberIds = useMemo(() => {
    const listRoom = rooms.find((r) => r.roomId === roomId);
    const ids = roomMeta?.memberIds?.length
      ? roomMeta.memberIds
      : listRoom?.memberIds ?? [];
    return Array.from(new Set(ids));
  }, [roomId, roomMeta?.memberIds, rooms]);

  const dmPeerInfo = useMemo(() => {
    if (isKeepMemo || roomType !== 'dm') return null;
    if (isAiFriendRoom) {
      return {
        userId: AI_FRIEND_USER_ID,
        isOwner: false,
        isVip: false,
        ownerStyle: undefined,
        ownerTitle: undefined,
      };
    }
    const listRoom = rooms.find((r) => r.roomId === roomId);
    const peerFriend = friends.find(
      (f) =>
        f.roomId === roomId ||
        roomMeta?.memberIds.includes(f.friendId) ||
        listRoom?.memberIds.includes(f.friendId)
    );
    const peerId =
      peerFriend?.friendId ||
      roomMeta?.memberIds.find((id) => id !== profile.userId) ||
      listRoom?.memberIds.find((id) => id !== profile.userId) ||
      messages.find((m) => m.senderId !== profile.userId)?.senderId ||
      null;
    if (!peerId) return null;
    const peerDirUser = allUsers.find((u) => u.userId === peerId);
    const latestPeerMsg = [...messages].reverse().find((m) => m.senderId === peerId);
    return {
      userId: peerId,
      isOwner: Boolean(peerFriend?.isOwner || peerDirUser?.isOwner || latestPeerMsg?.senderIsOwner),
      isVip: Boolean(peerFriend?.isVip || peerDirUser?.isVip || latestPeerMsg?.senderIsVip),
      ownerStyle: peerFriend?.ownerStyle ?? peerDirUser?.ownerStyle ?? latestPeerMsg?.senderOwnerStyle,
      ownerTitle: peerFriend?.ownerTitle ?? peerDirUser?.ownerTitle ?? latestPeerMsg?.senderOwnerTitle,
    };
  }, [allUsers, friends, isAiFriendRoom, isKeepMemo, messages, profile.userId, roomId, roomMeta?.memberIds, roomType, rooms]);

  const knownUserNames = useMemo(() => {
    const map: Record<string, string> = {
      [profile.userId]: profile.nickname,
      [AI_FRIEND_USER_ID]: AI_FRIEND_PROFILE.nickname,
    };
    for (const u of allUsers) {
      if (u.userId && u.nickname) {
        map[u.userId] = u.nickname;
      }
    }
    for (const f of friends) {
      map[f.friendId] = friendAliases[f.friendId] || f.nickname;
    }
    for (const m of messages) {
      if (!map[m.senderId] && m.senderName) {
        map[m.senderId] = m.senderName;
      }
    }
    return map;
  }, [allUsers, friendAliases, friends, messages, profile.nickname, profile.userId]);

  const mentionCandidates = useMemo(() => {
    const discovered = collectDiscoveredUsers({
      selfProfile: profile,
      friends,
      rooms: roomMeta ? [roomMeta] : rooms,
      recentAccounts: [],
      activeRoomMessages: messages,
      roomPresence,
      allUsers,
      nowMs,
    });
    return discovered.filter((u) => u.userId !== profile.userId);
  }, [allUsers, friends, messages, nowMs, profile, roomMeta, roomPresence, rooms]);

  const onlineCount = useMemo(
    () => roomPresence.filter((p) => isPresenceOnline(p, nowMs)).length,
    [nowMs, roomPresence]
  );

  const roomParticipantCount = useMemo(() => {
    const discovered = collectDiscoveredUsers({
      selfProfile: profile,
      friends: [],
      rooms: roomMeta ? [roomMeta] : [],
      recentAccounts: [],
      activeRoomMessages: messages,
      roomPresence,
      allUsers,
      nowMs,
    });
    return discovered.filter((u) => u.userId !== AI_FRIEND_USER_ID).length;
  }, [allUsers, messages, nowMs, profile, roomMeta, roomPresence]);

  const selectedMessagesList = useMemo(
    () => displayedMessages.filter((m) => selectedMessageIds.has(m.id)),
    [displayedMessages, selectedMessageIds]
  );

  const handleBatchCopy = async () => {
    if (selectedMessagesList.length === 0) return;
    const text = selectedMessagesList
      .map((m) => `[${m.senderName}] ${getMessagePreviewText(m)}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${selectedMessagesList.length}件をコピーしました`);
      setSelectionMode(false);
      setSelectedMessageIds(new Set());
    } catch {
      showToast('コピーに失敗しました');
    }
  };

  const handleBatchKeep = async () => {
    if (!onSaveToKeepMemo || selectedMessagesList.length === 0) return;
    for (const m of selectedMessagesList) {
      await onSaveToKeepMemo(m);
    }
    showToast(`${selectedMessagesList.length}件をKeepメモに保存しました`);
    setSelectionMode(false);
    setSelectedMessageIds(new Set());
  };

  const handleBatchDelete = async () => {
    const deletable = selectedMessagesList.filter(
      (m) => m.senderId === profile.userId || viewerIsOwner
    );
    if (deletable.length === 0) {
      showToast('削除できる自分のメッセージが選択されていません');
      return;
    }
    setIsDeletingMessage(true);
    try {
      for (const m of deletable) {
        await unsendMessage(roomId, m.id, m.imageUrl);
      }
      showToast(`${deletable.length}件のメッセージを削除しました`);
      setSelectionMode(false);
      setSelectedMessageIds(new Set());
    } catch {
      showToast('一部メッセージの削除に失敗しました');
    } finally {
      setIsDeletingMessage(false);
    }
  };

  return (
    <div
      className={`relative h-full w-full ${activeWallpaper.bgClass} flex flex-col overflow-hidden transition-colors duration-200`}
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      <ChatHeader
        roomName={displayRoomName}
        typingNames={effectiveTypingNames}
        stealthMode={stealthMode}
        copied={copied}
        isSearchOpen={isSearchOpen}
        isInCall={Boolean(activeCallState)}
        isMuted={isMuted}
        openPollCount={openPolls.length}
        headerClass={activeWallpaper.headerClass}
        viewerIsOwner={viewerIsOwner}
        canViewUserIds={canViewUserIds}
        isGroupRoom={roomType === 'group'}
        groupMemberCount={currentRoomMemberIds.length}
        roomParticipantCount={roomParticipantCount}
        onlineCount={onlineCount}
        isRoomLocked={Boolean(roomMeta?.isLocked)}
        slowModeSec={roomMeta?.slowModeSec ?? 0}
        dmPeerId={dmPeerInfo?.userId ?? null}
        dmPeerIsOwner={dmPeerInfo?.isOwner ?? false}
        dmPeerIsVip={dmPeerInfo?.isVip ?? false}
        dmPeerOwnerStyle={dmPeerInfo?.ownerStyle}
        dmPeerOwnerTitle={dmPeerInfo?.ownerTitle}
        onOpenOwnerConsole={onOpenOwnerConsole}
        onOpenRoomParticipants={onOpenRoomParticipants}
        onOpenGroupMembers={
          roomType === 'group'
            ? () => {
                onRefreshDirectory?.();
                setIsGroupMembersOpen(true);
              }
            : undefined
        }
        onBack={onBack}
        onToggleSearch={() => {
          setIsSearchOpen((prev) => !prev);
          setSearchQuery('');
        }}
        onStartAudioCall={() => void handleStartCall('audio')}
        onStartVideoCall={() => void handleStartCall('video')}
        onToggleStealth={onToggleStealth}
        onShareRoom={() => void handleShareRoom()}
        onOpenRoomTools={() => handleOpenToolsTab('polls')}
      />

      {/* Call Overlay / Incoming Call */}
      <CallOverlay
        roomName={displayRoomName}
        incomingCall={incomingCall}
        activeCallState={activeCallState}
        localStream={localStreamState}
        remoteStream={remoteStreamState}
        hasRemoteVideo={hasRemoteVideo}
        onAcceptIncoming={() => void handleAcceptIncomingCall()}
        onDeclineIncoming={() => void handleDeclineIncomingCall()}
        onToggleMute={handleToggleMute}
        onToggleCamera={handleToggleCamera}
        onSwitchCamera={() => void handleSwitchCamera()}
        onToggleMinimized={() =>
          setActiveCallState((prev) =>
            prev ? { ...prev, isMinimized: !prev.isMinimized } : null
          )
        }
        onToggleRecording={() => void handleToggleRecording()}
        onHangup={() => void handleHangup()}
        onClearRecording={() =>
          setActiveCallState((prev) => (prev ? { ...prev, recordingUrl: null } : null))
        }
      />

      {/* In-chat Search Bar (LINE-style jump & highlight without hiding timeline) */}
      {isSearchOpen && (
        <div className="shrink-0 bg-white/95 border-b border-slate-200 px-3 py-2 flex items-center gap-2 z-20">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="トーク履歴を検索"
            aria-label="トーク履歴を検索"
            autoFocus
            className="flex-1 min-w-0 text-sm text-slate-900 bg-transparent focus:outline-none"
          />
          {searchQuery.trim() && (
            <div className="flex items-center gap-1 shrink-0">
              <span
                data-testid="search-match-counter"
                className="text-[11px] font-semibold text-slate-600 tabular-nums px-1.5"
              >
                {matchingIds.length > 0
                  ? `${activeMatchIndex + 1} / ${matchingIds.length}`
                  : '0件'}
              </span>
              <button
                type="button"
                disabled={matchingIds.length === 0}
                onClick={() => stepSearchMatch(-1)}
                aria-label="前の検索結果へ"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-35 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={matchingIds.length === 0}
                onClick={() => stepSearchMatch(1)}
                aria-label="次の検索結果へ"
                className="w-7 h-7 rounded-lg hover:bg-slate-100 disabled:opacity-35 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setIsSearchOpen(false);
              setSearchQuery('');
            }}
            aria-label="検索を閉じる"
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 cursor-pointer shrink-0"
          >
            閉じる
          </button>
        </div>
      )}

      {/* Pinned Announcement Banner */}
      {roomMeta?.pinnedMessageId && roomMeta.pinnedPreview && (
        <div className="shrink-0 bg-white/95 border-b border-black/10 px-3 py-2 flex items-center justify-between gap-2 z-10">
          <button
            type="button"
            onClick={() => handleJumpToMessage(roomMeta.pinnedMessageId)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5 text-[#06C755] shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-slate-700 truncate">
                {roomMeta.pinnedSenderName} のアナウンス
              </p>
              <p className="text-xs text-slate-600 truncate">{roomMeta.pinnedPreview}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => void handleUnpin()}
            aria-label="ピン留めを解除"
            className="min-w-[30px] min-h-[30px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Active Open Poll Slim Banner */}
      {openPolls.length > 0 && (
        <button
          type="button"
          onClick={() => handleOpenToolsTab('polls')}
          className="shrink-0 bg-white/95 hover:bg-white border-b border-black/10 px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer z-10 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-[#06C755]/15 text-[#059642] text-[10px] font-bold flex items-center gap-1 shrink-0">
              <BarChart3 className="w-3 h-3" aria-hidden="true" />
              <span>投票中</span>
            </span>
            <span className="text-xs font-semibold text-slate-800 truncate">
              {openPolls[0].question}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500 flex items-center gap-0.5 shrink-0 tabular-nums">
            <span>{computePollResults(openPolls[0]).totalVoters}人回答</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* Active Ban or Room Lock Banner */}
      {composerDisabledReason && (
        <div
          data-testid="room-restriction-banner"
          className={`shrink-0 px-3 py-2 border-b flex items-center gap-2 z-10 text-xs font-bold ${
            isBanActive
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {isBanActive ? (
            <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
          ) : (
            <Lock className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
          )}
          <span className="flex-1 min-w-0 truncate">{composerDisabledReason}</span>
        </div>
      )}

      {/* Image Spam Warning / Cooldown Banner */}
      {imageSpamBanner && (
        <div
          data-testid="image-spam-warning-banner"
          role="alert"
          className={`shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2 z-10 text-xs font-bold ${
            imageSpamBanner.status === 'cooldown'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span className="leading-snug">{imageSpamBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setImageSpamBanner(null)}
            aria-label="警告を閉じる"
            className="w-6 h-6 rounded-full hover:bg-black/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Subtle status / error notification */}
      {(toastMessage || errorBanner) && (
        <div className="pointer-events-none absolute top-16 left-0 right-0 z-30 flex justify-center px-4">
          <div
            role="status"
            className={`px-3.5 py-2 rounded-xl text-xs font-medium shadow-md max-w-[90%] text-center ${
              errorBanner
                ? 'bg-red-600 text-white'
                : 'bg-slate-900/92 text-white'
            }`}
          >
            {errorBanner || toastMessage}
          </div>
        </div>
      )}

      {/* Multi-message Batch Selection Bar */}
      {selectionMode && (
        <div
          data-testid="batch-selection-bar"
          className="shrink-0 bg-slate-900 text-white px-3 py-2 border-b border-slate-800 flex items-center justify-between gap-2 z-20"
        >
          <span className="text-xs font-bold flex items-center gap-1.5 shrink-0">
            <CheckSquare className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
            <span className="tabular-nums">選択中 {selectedMessageIds.size}件</span>
          </span>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            <button
              type="button"
              disabled={selectedMessageIds.size === 0}
              onClick={() => void handleBatchCopy()}
              className="min-h-[30px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>コピー</span>
            </button>
            {!isKeepMemo && onSaveToKeepMemo && (
              <button
                type="button"
                disabled={selectedMessageIds.size === 0}
                onClick={() => void handleBatchKeep()}
                className="min-h-[30px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#8DE055]" aria-hidden="true" />
                <span>Keep</span>
              </button>
            )}
            <button
              type="button"
              disabled={selectedMessageIds.size === 0 || isDeletingMessage}
              onClick={() => void handleBatchDelete()}
              className="min-h-[30px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>削除</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectionMode(false);
                setSelectedMessageIds(new Set());
              }}
              className="min-h-[30px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
            >
              完了
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Talk Area */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <main
          ref={scrollContainerRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            const scrolledUp = distanceFromBottom > 240;
            setShowScrollDown(scrolledUp);
            if (!scrolledUp) {
              setUnreadWhileScrolledCount(0);
            }
          }}
          className={`flex-1 overflow-y-auto chat-scroll px-3 md:px-6 py-4 ${
            preferences.bubbleDensity === 'compact' ? 'space-y-1.5' : 'space-y-3'
          }`}
          aria-label="トーク履歴"
        >
          {isLoadingMessages ? (
            <div className="h-full flex flex-col items-center justify-center text-white/90 gap-2">
              <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
              <p className="text-xs font-medium">トークを読み込んでいます...</p>
            </div>
          ) : displayedMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center px-6 text-center">
              <div
                className={`${activeWallpaper.emptyBoxClass} rounded-2xl px-5 py-4 max-w-[340px] space-y-2`}
              >
                {isKeepMemo ? (
                  <Bookmark className="w-6 h-6 mx-auto text-[#8DE055]" aria-hidden="true" />
                ) : isAiFriendRoom ? (
                  <Sparkles className="w-6 h-6 mx-auto text-[#8DE055]" aria-hidden="true" />
                ) : (
                  <MessageSquareText className="w-6 h-6 mx-auto text-white/90" aria-hidden="true" />
                )}
                <p className="text-sm font-semibold">
                  {isKeepMemo
                    ? 'Keepメモ（自分専用スペース）'
                    : isAiFriendRoom
                      ? `${AI_FRIEND_PROFILE.nickname}とトーク`
                      : 'まだメッセージがありません'}
                </p>
                <p className="text-xs text-white/85 leading-relaxed">
                  {isKeepMemo
                    ? '自分だけのメモ・リンク・画像・スタンプを保存できます。他トークから「Keepメモに保存」でも追加できます。'
                    : isAiFriendRoom
                      ? '親しい友達みたいに自然な日本語で返事してくれます。雑談や返信文の相談など、気軽に送ってみよう！'
                      : 'メッセージ・音声・スタンプ・写真を送って会話を始めましょう。'}
                </p>
                {isAiFriendRoom ? (
                  <div className="pt-1 flex flex-wrap justify-center gap-1.5">
                    {['今日の雑談しよう！', 'おすすめの気分転換教えて', 'ちょっと相談聞いてほしい'].map(
                      (starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => void handleSendText(starter)}
                          className="px-3 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-800 text-[11px] font-semibold cursor-pointer shadow-xs transition-colors"
                        >
                          {starter}
                        </button>
                      )
                    )}
                  </div>
                ) : !isKeepMemo ? (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => void handleSendText('こんにちは！よろしくね 👋')}
                      className="px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-800 text-xs font-semibold cursor-pointer shadow-xs transition-colors"
                    >
                      挨拶を送る「こんにちは！よろしくね 👋」
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              {displayedMessages.map((msg, index) => {
                const prev = index > 0 ? displayedMessages[index - 1] : null;
                const showDateDivider = !prev || !isSameDay(prev.createdAtMs, msg.createdAtMs);
                const showUnreadDivider = firstUnreadMessageId === msg.id;
                const isOwn = msg.senderId === profile.userId;
                const showSenderHeader =
                  !isOwn &&
                  (showDateDivider || !prev || prev.senderId !== msg.senderId);
                const isMatchFocused =
                  isSearchOpen &&
                  matchingIds.length > 0 &&
                  matchingIds[activeMatchIndex] === msg.id;

                return (
                  <div key={msg.id} className="space-y-3">
                    {showDateDivider && (
                      <div className="flex justify-center my-2">
                        <span
                          className={`${activeWallpaper.dateChipClass} text-[11px] font-medium px-3 py-1 rounded-full select-none tabular-nums`}
                        >
                          {formatDateSeparator(msg.createdAtMs)}
                        </span>
                      </div>
                    )}
                    {showUnreadDivider && (
                      <div
                        data-testid="unread-divider"
                        className="flex items-center gap-2 my-1"
                      >
                        <span className="flex-1 h-px bg-white/35" />
                        <span className="text-[11px] font-semibold text-white bg-black/30 px-3 py-0.5 rounded-full select-none">
                          ここから未読メッセージ
                        </span>
                        <span className="flex-1 h-px bg-white/35" />
                      </div>
                    )}
                    <MessageBubble
                      message={msg}
                      isOwn={isOwn}
                      showSenderHeader={showSenderHeader}
                      myUserId={profile.userId}
                      nowMs={nowMs}
                      fontSize={preferences.fontSize}
                      bubbleDensity={preferences.bubbleDensity}
                      selectionMode={selectionMode}
                      isSelected={selectedMessageIds.has(msg.id)}
                      searchHighlightQuery={isSearchOpen ? searchQuery : ''}
                      isHighlighted={highlightedId === msg.id || isMatchFocused}
                      isBookmarked={isMessageBookmarked(bookmarkedMessages, msg.id)}
                      viewerIsOwner={viewerIsOwner}
                      canViewUserIds={canViewUserIds}
                      showInlineUserIds={showInlineUserIds}
                      darkTextOnBg={activeWallpaper.darkTextOnBg}
                      onSelectMessage={setSelectedMessage}
                      onToggleSelect={handleToggleSelectMessage}
                      onToggleReaction={(m, emoji) => void handleToggleReaction(m, emoji)}
                      onJumpToReply={handleJumpToMessage}
                      onPreviewImage={setPreviewImageMessage}
                      onQuickReply={handleReplyToMessage}
                      onSaveToKeep={
                        !isKeepMemo && onSaveToKeepMemo
                          ? (m) => void onSaveToKeepMemo(m)
                          : undefined
                      }
                    />
                  </div>
                );
              })}
              <TypingIndicatorBubble names={effectiveTypingNames} />
            </>
          )}
        </main>

        {/* Floating Scroll to Bottom Button */}
        {showScrollDown && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            aria-label="最新のメッセージへ移動"
            className="absolute bottom-3 right-3 z-20 min-h-[36px] px-3 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-lg border border-slate-200 flex items-center gap-1 text-xs font-semibold cursor-pointer transition-all"
          >
            <ArrowDown className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
            <span>
              {unreadWhileScrolledCount > 0
                ? `新着 ${unreadWhileScrolledCount}件`
                : '最新へ'}
            </span>
          </button>
        )}
      </div>

      <StickerPanel
        isOpen={isStickerOpen}
        previewMode={preferences.stickerPreviewMode}
        burstMode={preferences.stickerBurstMode}
        burstSentCount={burstSentCount}
        currentUserProfile={profile}
        viewerIsOwner={viewerIsOwner}
        onTogglePreviewMode={() =>
          onUpdatePreferences({
            ...preferences,
            stickerPreviewMode: !preferences.stickerPreviewMode,
          })
        }
        onToggleBurstMode={() => {
          const next = !preferences.stickerBurstMode;
          setBurstSentCount(0);
          onUpdatePreferences({
            ...preferences,
            stickerBurstMode: next,
          });
        }}
        onClose={() => {
          setIsStickerOpen(false);
          setBurstSentCount(0);
        }}
        onSelectSticker={(id) => void handleSendSticker(id)}
      />

      {/* AI Smart Reply Suggestions Bar */}
      <div className="px-3 py-1.5 bg-white/95 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto chat-scroll">
        <button
          type="button"
          disabled={isGeneratingAiReplies}
          onClick={() => void handleGenerateAiReplies()}
          className="min-h-[30px] px-2.5 rounded-full bg-gradient-to-r from-[#06C755] to-[#0284C7] hover:opacity-90 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
        >
          {isGeneratingAiReplies ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI返信提案</span>
            </>
          )}
        </button>
        {aiSmartReplies.map((reply) => (
          <button
            key={reply}
            type="button"
            onClick={() => {
              void handleSendText(reply);
              setAiSmartReplies([]);
            }}
            className="min-h-[30px] px-3 rounded-full bg-slate-100 hover:bg-[#06C755]/15 hover:text-[#059642] border border-slate-200 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
          >
            {reply}
          </button>
        ))}
      </div>

      <ChatFooter
        roomId={roomId}
        replyingTo={replyingTo}
        isStickerOpen={isStickerOpen}
        isUploadingImage={isUploadingImage}
        imageUploadProgress={imageUploadProgress}
        isUploadingVideo={isUploadingVideo}
        videoUploadProgress={videoUploadProgress}
        isUploadingVoice={isUploadingVoice}
        disappearingTtlSec={disappearingTtlSec}
        scheduledMessages={roomScheduledMessages}
        mentionCandidates={mentionCandidates}
        enterToSend={preferences.enterToSend}
        stickerSuggestEnabled={preferences.stickerSuggestEnabled}
        stickerBurstMode={preferences.stickerBurstMode}
        disabledReason={composerDisabledReason}
        slowModeRemainingSec={slowModeRemainingSec}
        onChangeDisappearingTtl={setDisappearingTtlSec}
        onToggleStickerPanel={() => {
          setIsStickerOpen((prev) => {
            if (prev) setBurstSentCount(0);
            return !prev;
          });
        }}
        onToggleStickerBurstMode={() => {
          const next = !preferences.stickerBurstMode;
          setBurstSentCount(0);
          onUpdatePreferences({
            ...preferences,
            stickerBurstMode: next,
          });
          if (next && !isStickerOpen) {
            setIsStickerOpen(true);
          }
        }}
        onCancelReply={() => setReplyingTo(null)}
        onSendText={handleSendText}
        onSendSticker={handleSendSticker}
        onSendImage={handleSendImage}
        onSendVideo={handleSendVideo}
        onSendVoice={handleSendVoice}
        onScheduleMessage={async (text, sendAtMs) => {
          await onScheduleMessage(
            roomId,
            displayRoomName,
            text,
            disappearingTtlSec,
            sendAtMs
          );
          showToast('メッセージを予約しました');
        }}
        onSendScheduledNow={onSendScheduledNow}
        onCancelScheduled={onCancelScheduled}
        onOpenRoomTools={handleOpenToolsTab}
        onOpenUtilitySuite={onOpenUtilitySuite}
        onVoiceError={showToast}
        onTypingChange={(typing) =>
          void setTypingStatus(roomId, profile.userId, profile.nickname, typing)
        }
        onInputFocus={() => {
          setIsStickerOpen(false);
          setBurstSentCount(0);
          scrollToBottom(true);
        }}
      />

      <MessageActionDialog
        message={selectedMessage}
        isOwn={selectedMessage?.senderId === profile.userId}
        myUserId={profile.userId}
        isDeleting={isDeletingMessage}
        isBookmarked={
          selectedMessage ? isMessageBookmarked(bookmarkedMessages, selectedMessage.id) : false
        }
        viewerIsOwner={viewerIsOwner}
        canViewUserIds={canViewUserIds}
        knownUserNames={knownUserNames}
        onDirectDmUser={
          onDirectDmUser
            ? (uid, hint) => {
                setSelectedMessage(null);
                onDirectDmUser(uid, hint);
              }
            : undefined
        }
        onBanUser={
          onBanUser
            ? (uid, hint) => {
                setSelectedMessage(null);
                onBanUser(uid, hint);
              }
            : undefined
        }
        onReact={(m, emoji) => void handleToggleReaction(m, emoji)}
        onReply={handleReplyToMessage}
        onEditMessage={handleEditMessage}
        onToggleBookmark={
          onToggleBookmark
            ? (m) => {
                onToggleBookmark(m, displayRoomName, roomType);
                setSelectedMessage(null);
              }
            : undefined
        }
        onAiReply={(m) => {
          setSelectedMessage(null);
          void handleGenerateAiReplies(m);
        }}
        onSpeakText={handleSpeakText}
        onPin={(m) => void handlePinMessage(m)}
        onForward={(m) => {
          setSelectedMessage(null);
          setForwardingMessage(m);
        }}
        onSaveToKeep={
          !isKeepMemo && onSaveToKeepMemo
            ? (m) => {
                setSelectedMessage(null);
                void onSaveToKeepMemo(m);
              }
            : undefined
        }
        onAddToTodoNote={(m) => void handleAddToTodoNote(m)}
        onEnterSelectionMode={(m) => {
          setSelectedMessage(null);
          setSelectionMode(true);
          setSelectedMessageIds(new Set([m.id]));
        }}
        onCopyText={(txt) => void handleCopyMessageText(txt)}
        onUnsend={(m) => void handleUnsend(m)}
        onClose={() => setSelectedMessage(null)}
      />

      <ForwardMessageModal
        message={forwardingMessage}
        currentRoomId={roomId}
        myUserId={profile.userId}
        rooms={rooms}
        friends={friends}
        isSending={isForwarding}
        onForwardToTarget={async (target) => {
          if (!forwardingMessage) return;
          setIsForwarding(true);
          try {
            await forwardMessageToRoom({
              targetRoomId: target.roomId,
              targetRoomName: target.name,
              targetRoomType: target.type,
              targetMemberIds: target.memberIds,
              senderProfile: profile,
              sourceMessage: forwardingMessage,
            });
            setForwardingMessage(null);
            showToast(`「${target.name}」へ転送しました`);
          } catch {
            showToast('転送に失敗しました');
          } finally {
            setIsForwarding(false);
          }
        }}
        onClose={() => setForwardingMessage(null)}
      />

      <RoomToolsDrawer
        isOpen={isRoomToolsOpen}
        initialTab={roomToolsTab}
        roomName={displayRoomName}
        roomType={roomType}
        roomMemberIds={currentRoomMemberIds}
        roomPresence={roomPresence}
        friends={friends}
        allUsers={allUsers}
        friendAliases={friendAliases}
        myUserId={profile.userId}
        polls={polls}
        notes={notes}
        messages={displayedMessages}
        wallpaperId={wallpaperId}
        isMuted={isMuted}
        onClose={() => setIsRoomToolsOpen(false)}
        onSendTextDirect={handleSendText}
        onCreatePoll={async (params) => {
          await createRoomPoll({
            roomDocId: roomId,
            roomName: displayRoomName,
            creatorProfile: profile,
            ...params,
          });
          showToast('投票を作成しました');
        }}
        onVotePoll={(poll, optionIndex) =>
          voteOnRoomPoll(roomId, poll, profile.userId, optionIndex)
        }
        onClosePoll={(pollId) => closeRoomPoll(roomId, pollId, true)}
        onDeletePoll={(pollId) => deleteRoomPoll(roomId, pollId)}
        onCreateNote={async (params) => {
          await createRoomNote({
            roomDocId: roomId,
            roomName: displayRoomName,
            authorProfile: profile,
            ...params,
          });
          showToast('ノートを作成しました');
        }}
        onToggleNoteItem={(note, idx) => toggleRoomNoteChecklistItem(roomId, note, idx)}
        onDeleteNote={(noteId) => deleteRoomNote(roomId, noteId)}
        onChangeWallpaper={(nextId) => {
          setWallpaperId(nextId);
          saveRoomWallpaper(roomId, nextId);
          showToast('壁紙を変更しました');
        }}
        onToggleMuteRoom={() => onToggleMuteRoom(roomId)}
        onDownloadTranscript={handleDownloadTranscript}
        onPreviewImage={setPreviewImageMessage}
        onJumpToMessage={handleJumpToMessage}
        onOpenUtilitySuite={onOpenUtilitySuite}
        onRenameGroup={roomType === 'group' ? handleRenameGroup : undefined}
        onAddGroupMembers={roomType === 'group' ? handleAddGroupMembers : undefined}
        onOpenGroupMembersModal={
          roomType === 'group'
            ? () => {
                setIsRoomToolsOpen(false);
                onRefreshDirectory?.();
                setIsGroupMembersOpen(true);
              }
            : undefined
        }
      />

      {roomType === 'group' && (
        <GroupMembersModal
          isOpen={isGroupMembersOpen}
          roomName={displayRoomName}
          selfProfile={profile}
          roomMemberIds={currentRoomMemberIds}
          friends={friends}
          allUsers={allUsers}
          roomPresence={roomPresence}
          messages={messages}
          roomMeta={roomMeta}
          friendAliases={friendAliases}
          onAddMembers={handleAddGroupMembers}
          onRenameGroup={handleRenameGroup}
          onLeaveGroup={onLeaveGroup ? () => onLeaveGroup(roomId) : undefined}
          onOpenDirectDm={onDirectDmUser}
          onRefreshDirectory={onRefreshDirectory}
          onClose={() => setIsGroupMembersOpen(false)}
        />
      )}

      <ImageLightbox
        message={previewImageMessage}
        onClose={() => setPreviewImageMessage(null)}
      />
    </div>
  );
}
