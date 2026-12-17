import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import {
  BarChart3,
  Calculator,
  Clock,
  Film,
  Flame,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageSquareQuote,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { getSuggestedStickers, StickerArt } from '../data/stickers';
import { rewriteDraftMessage } from '../services/aiService';
import {
  DEFAULT_QUICK_PHRASES,
  DISAPPEARING_TIMER_OPTIONS,
  deleteCustomQuickPhrase,
  formatCallDuration,
  formatScheduleTimeLabel,
  loadCustomQuickPhrases,
  loadRoomDraft,
  MAX_MESSAGE_TEXT_LENGTH,
  recordRecentSticker,
  saveCustomQuickPhrase,
  saveRoomDraft,
  SLASH_COMMAND_HINTS,
  type DiscoveredUserEntry,
  type ReplyRef,
  type RewriteToneId,
  type ScheduledMessage,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { OwnerName } from './OwnerBadge';
import type { RoomToolsTab } from './RoomToolsDrawer';

interface ChatFooterProps {
  roomId: string;
  replyingTo: ReplyRef | null;
  isStickerOpen: boolean;
  isUploadingImage: boolean;
  imageUploadProgress?: number;
  isUploadingVideo?: boolean;
  videoUploadProgress?: number;
  isUploadingVoice: boolean;
  disappearingTtlSec: number;
  scheduledMessages: ScheduledMessage[];
  mentionCandidates?: ReadonlyArray<DiscoveredUserEntry>;
  enterToSend?: boolean;
  stickerSuggestEnabled?: boolean;
  stickerBurstMode?: boolean;
  disabledReason?: string | null;
  slowModeRemainingSec?: number;
  onChangeDisappearingTtl: (seconds: number) => void;
  onToggleStickerPanel: () => void;
  onToggleStickerBurstMode?: () => void;
  onCancelReply: () => void;
  onSendText: (text: string) => Promise<void>;
  onSendSticker?: (stickerId: string) => Promise<void>;
  onSendImage: (file: File) => Promise<void>;
  onSendVideo?: (params: { file?: File; externalMediaUrl?: string }) => Promise<void>;
  onSendVoice: (blob: Blob, durationSec: number) => Promise<void>;
  onScheduleMessage: (text: string, sendAtMs: number) => Promise<void>;
  onSendScheduledNow: (item: ScheduledMessage) => Promise<void>;
  onCancelScheduled: (id: string) => Promise<void>;
  onOpenRoomTools: (tab: RoomToolsTab) => void;
  onOpenUtilitySuite?: () => void;
  onVoiceError: (message: string) => void;
  onTypingChange?: (isTyping: boolean) => void;
  onInputFocus?: () => void;
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function ChatFooter({
  roomId,
  replyingTo,
  isStickerOpen,
  isUploadingImage,
  imageUploadProgress = 0,
  isUploadingVideo = false,
  videoUploadProgress = 0,
  isUploadingVoice,
  disappearingTtlSec,
  scheduledMessages,
  mentionCandidates = [],
  enterToSend = true,
  stickerSuggestEnabled = true,
  stickerBurstMode = false,
  disabledReason = null,
  slowModeRemainingSec = 0,
  onChangeDisappearingTtl,
  onToggleStickerPanel,
  onToggleStickerBurstMode,
  onCancelReply,
  onSendText,
  onSendSticker,
  onSendImage,
  onSendVideo,
  onSendVoice,
  onScheduleMessage,
  onSendScheduledNow,
  onCancelScheduled,
  onOpenRoomTools,
  onOpenUtilitySuite,
  onVoiceError,
  onTypingChange,
  onInputFocus,
}: ChatFooterProps) {
  const [text, setText] = useState(() => loadRoomDraft(roomId));
  const [isSending, setIsSending] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [dismissedSuggestText, setDismissedSuggestText] = useState('');
  const [isPlusTrayOpen, setIsPlusTrayOpen] = useState(false);
  const [isQuickPhrasesOpen, setIsQuickPhrasesOpen] = useState(false);
  const [customPhrases, setCustomPhrases] = useState<string[]>(() => loadCustomQuickPhrases());
  const [newPhraseDraft, setNewPhraseDraft] = useState('');
  const [isTtlMenuOpen, setIsTtlMenuOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isScheduledListOpen, setIsScheduledListOpen] = useState(false);
  const [isKukuVideoUrlOpen, setIsKukuVideoUrlOpen] = useState(false);
  const [kukuVideoUrlInput, setKukuVideoUrlInput] = useState('');
  const [scheduleDatetime, setScheduleDatetime] = useState(() =>
    toDatetimeLocalValue(Date.now() + 5 * 60 * 1000)
  );

  // Voice recording state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceDurationSec, setVoiceDurationSec] = useState(0);

  // AI Draft Rewrite state
  const [isRewritingDraft, setIsRewritingDraft] = useState(false);
  const [undoDraftBackup, setUndoDraftBackup] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const sendLongPressRef = useRef<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceStartMsRef = useRef<number>(0);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceCancelledRef = useRef<boolean>(false);

  // Restore saved draft when switching rooms
  useEffect(() => {
    setText(loadRoomDraft(roomId));
    setIsPlusTrayOpen(false);
    setIsQuickPhrasesOpen(false);
    setIsTtlMenuOpen(false);
    setIsScheduleOpen(false);
    setUndoDraftBackup(null);
  }, [roomId]);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  useEffect(() => {
    adjustHeight();
    saveRoomDraft(roomId, text);
  }, [roomId, text]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      if (voiceTimerRef.current !== null) {
        window.clearInterval(voiceTimerRef.current);
      }
      if (sendLongPressRef.current !== null) {
        window.clearTimeout(sendLongPressRef.current);
      }
      voiceStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const notifyTyping = (val: string) => {
    if (!onTypingChange) return;
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (val.trim().length > 0) {
      onTypingChange(true);
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 3000);
    } else {
      onTypingChange(false);
    }
  };

  const closeAllSubPanels = () => {
    setIsPlusTrayOpen(false);
    setIsQuickPhrasesOpen(false);
    setIsTtlMenuOpen(false);
    setIsScheduleOpen(false);
    setIsKukuVideoUrlOpen(false);
  };

  const submitMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || isSending || disabledReason || slowModeRemainingSec > 0) return;
    setIsSending(true);
    setText('');
    setUndoDraftBackup(null);
    saveRoomDraft(roomId, '');
    setIsScheduleOpen(false);
    onTypingChange?.(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    try {
      await onSendText(trimmed);
    } finally {
      setIsSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isComposing || e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      const shouldSend = enterToSend ? !e.shiftKey : e.ctrlKey || e.metaKey;
      if (shouldSend) {
        e.preventDefault();
        void submitMessage();
      }
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onSendImage(file);
  };

  const handleVideoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onSendVideo) return;
    await onSendVideo({ file });
  };

  const stopVoiceTracks = () => {
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    voiceStreamRef.current?.getTracks().forEach((t) => t.stop());
    voiceStreamRef.current = null;
  };

  const startVoiceRecording = async () => {
    if (isRecordingVoice || isUploadingVoice) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onVoiceError('このブラウザは音声録音に対応していません');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceCancelledRef.current = false;
      voiceStartMsRef.current = Date.now();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(1, Math.round((Date.now() - voiceStartMsRef.current) / 1000));
        const chunks = [...voiceChunksRef.current];
        const finalType = recorder.mimeType || 'audio/webm';
        stopVoiceTracks();
        setIsRecordingVoice(false);
        setVoiceDurationSec(0);

        if (voiceCancelledRef.current || chunks.length === 0) {
          return;
        }
        const blob = new Blob(chunks, { type: finalType });
        void onSendVoice(blob, elapsedSec);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecordingVoice(true);
      setVoiceDurationSec(0);

      voiceTimerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - voiceStartMsRef.current) / 1000);
        setVoiceDurationSec(sec);
        if (sec >= 30 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 250);
    } catch {
      stopVoiceTracks();
      onVoiceError('マイクの使用許可が必要です');
    }
  };

  const finishVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelVoiceRecording = () => {
    voiceCancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      stopVoiceTracks();
      setIsRecordingVoice(false);
      setVoiceDurationSec(0);
    }
  };

  const handleScheduleQuick = async (sendAtMs: number) => {
    const trimmed = text.trim();
    if (!trimmed) {
      onVoiceError('予約送信するメッセージを入力してください');
      return;
    }
    if (sendAtMs <= Date.now() + 5000) {
      onVoiceError('現在時刻より後の日時を指定してください');
      return;
    }
    setText('');
    saveRoomDraft(roomId, '');
    setIsScheduleOpen(false);
    await onScheduleMessage(trimmed, sendAtMs);
  };

  const insertPhraseIntoInput = (phrase: string) => {
    setText((prev) => {
      const next = prev.trim() ? `${prev} ${phrase}` : phrase;
      notifyTyping(next);
      return next.slice(0, MAX_MESSAGE_TEXT_LENGTH);
    });
    setIsQuickPhrasesOpen(false);
    textareaRef.current?.focus();
  };

  const isComposerLocked = Boolean(disabledReason);
  const canSend = text.trim().length > 0 && !isSending && !isComposerLocked && slowModeRemainingSec <= 0;
  const activeTtlOption =
    DISAPPEARING_TIMER_OPTIONS.find((o) => o.seconds === disappearingTtlSec) ??
    DISAPPEARING_TIMER_OPTIONS[0];
  const allQuickPhrases = [...customPhrases, ...DEFAULT_QUICK_PHRASES];

  const suggestedStickers = useMemo(() => {
    if (!stickerSuggestEnabled || isStickerOpen || !onSendSticker || isComposerLocked || slowModeRemainingSec > 0) return [];
    const trimmed = text.trim();
    if (!trimmed || trimmed === dismissedSuggestText) return [];
    return getSuggestedStickers(trimmed, 10);
  }, [dismissedSuggestText, isComposerLocked, isStickerOpen, onSendSticker, slowModeRemainingSec, stickerSuggestEnabled, text]);

  const handleSendSuggestedSticker = async (stickerId: string) => {
    if (!onSendSticker || isComposerLocked || slowModeRemainingSec > 0) return;
    recordRecentSticker(stickerId);
    setText('');
    setDismissedSuggestText('');
    saveRoomDraft(roomId, '');
    onTypingChange?.(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await onSendSticker(stickerId);
  };

  const slashHints = useMemo(() => {
    if (isRecordingVoice || isComposerLocked || !text.startsWith('/') || text.includes('\n')) {
      return [];
    }
    const q = text.trim().toLowerCase();
    if (q.includes(' ')) return [];
    return SLASH_COMMAND_HINTS.filter((h) => h.command.startsWith(q));
  }, [isComposerLocked, isRecordingVoice, text]);

  const mentionMatches = useMemo(() => {
    if (isRecordingVoice || isComposerLocked || mentionCandidates.length === 0) return [];
    const match = text.match(/(?:^|\s)@([^\s@]{0,20})$/);
    if (!match) return [];
    const q = (match[1] ?? '').toLowerCase();
    return mentionCandidates
      .filter((u) => !q || u.nickname.toLowerCase().includes(q))
      .slice(0, 8);
  }, [isComposerLocked, isRecordingVoice, mentionCandidates, text]);

  const handleInsertMention = (nickname: string) => {
    const clean = nickname.replace(/\s+/g, '');
    setText((prev) => {
      const updated = prev.replace(/(^|\s)@([^\s@]{0,20})$/, `$1@${clean} `);
      notifyTyping(updated);
      return updated.slice(0, MAX_MESSAGE_TEXT_LENGTH);
    });
    textareaRef.current?.focus();
  };

  return (
    <footer className="relative shrink-0 bg-white border-t border-slate-200 z-20">
      {(disabledReason || slowModeRemainingSec > 0) && (
        <div
          data-testid="composer-restriction-banner"
          className={`px-3 py-1.5 border-b text-xs font-semibold flex items-center justify-between gap-2 ${
            disabledReason
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <span>
            {disabledReason || `低速モード中：次の送信まであと ${slowModeRemainingSec}秒`}
          </span>
        </div>
      )}
      {/* Slash Command Hints */}
      {slashHints.length > 0 && (
        <div
          role="region"
          aria-label="スラッシュコマンド候補"
          data-testid="slash-command-hints"
          className="px-3 py-2 bg-slate-900 text-white border-b border-slate-800 space-y-1 max-h-40 overflow-y-auto chat-scroll"
        >
          <p className="text-[10px] font-bold text-slate-400">
            コマンド（タップで入力・そのまま送信）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {slashHints.map((hint) => (
              <button
                key={hint.command}
                type="button"
                onClick={() => {
                  setText(hint.fillText);
                  textareaRef.current?.focus();
                }}
                className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-left cursor-pointer"
              >
                <span className="text-xs font-mono font-bold text-[#8DE055] mr-1.5">
                  {hint.usage}
                </span>
                <span className="text-[10px] text-slate-300">{hint.description}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {/* @Mention Autocomplete Strip */}
      {mentionMatches.length > 0 && (
        <div
          role="region"
          aria-label="メンション候補"
          data-testid="mention-autocomplete-bar"
          className="px-3 py-1.5 bg-emerald-50/90 border-b border-emerald-200/70 flex items-center gap-1.5 overflow-x-auto chat-scroll"
        >
          <span className="text-[10px] font-bold text-[#059642] shrink-0">@メンション</span>
          {mentionMatches.map((user) => (
            <button
              key={user.userId}
              type="button"
              onClick={() => handleInsertMention(user.nickname)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white hover:bg-[#06C755]/10 border border-emerald-200 text-xs font-semibold text-slate-800 shrink-0 cursor-pointer shadow-2xs"
            >
              <Avatar
                name={user.nickname}
                userId={user.userId}
                avatarUrl={user.avatarUrl}
                size="sm"
                isOwner={user.isOwner}
                isVip={user.isVip}
                ownerStyle={user.ownerStyle}
              />
              <OwnerName
                name={`@${user.nickname}`}
                isOwner={user.isOwner}
                isVip={user.isVip}
                ownerStyle={user.ownerStyle}
                compactBadge
                className="text-xs font-bold text-slate-800"
              />
            </button>
          ))}
        </div>
      )}
      {/* LINE-style Real-time Sticker Autosuggest Strip */}
      {suggestedStickers.length > 0 && (
        <div
          role="region"
          aria-label="スタンプ入力サジェスト"
          className="px-2.5 py-2 bg-white/95 border-b border-slate-100 flex items-center gap-2"
        >
          <span className="text-[10px] font-bold text-[#059642] flex items-center gap-0.5 shrink-0 select-none">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>サジェスト</span>
          </span>
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto chat-scroll py-0.5">
            {suggestedStickers.map((stk) => (
              <button
                key={stk.id}
                type="button"
                onClick={() => void handleSendSuggestedSticker(stk.id)}
                aria-label={`サジェストスタンプ「${stk.label}」を送信`}
                title={`${stk.label} を送信`}
                className="shrink-0 p-1 rounded-xl bg-slate-50 hover:bg-[#06C755]/10 border border-slate-200/80 hover:border-[#06C755] transition-all active:scale-95 cursor-pointer"
              >
                <StickerArt stickerId={stk.id} size={52} />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setDismissedSuggestText(text.trim())}
            aria-label="スタンプ候補を閉じる"
            className="min-w-[28px] min-h-[28px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      {/* Queued Scheduled Messages Summary */}
      {scheduledMessages.length > 0 && (
        <div className="px-3 py-1.5 bg-sky-50 border-b border-sky-100">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsScheduledListOpen((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-semibold text-sky-800 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>予約送信 ({scheduledMessages.length}件)</span>
              <span className="text-[11px] font-normal text-sky-600">
                {isScheduledListOpen ? '▲ 閉じる' : '▼ 確認'}
              </span>
            </button>
            <span className="text-[11px] text-sky-700 tabular-nums truncate">
              次回: {formatScheduleTimeLabel(scheduledMessages[0].sendAtMs)}
            </span>
          </div>

          {isScheduledListOpen && (
            <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto chat-scroll">
              {scheduledMessages.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-sky-200 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-sky-700 tabular-nums">
                      {formatScheduleTimeLabel(item.sendAtMs)}
                    </p>
                    <p className="text-xs text-slate-700 truncate">{item.text}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onSendScheduledNow(item)}
                      className="px-2 py-1 rounded-lg bg-[#06C755] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      今すぐ
                    </button>
                    <button
                      type="button"
                      onClick={() => void onCancelScheduled(item.id)}
                      aria-label="予約を取り消す"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Disappearing Message Active Indicator */}
      {disappearingTtlSec > 0 && (
        <div className="px-3 py-1 bg-amber-50 border-b border-amber-200/70 flex items-center justify-between text-[11px] text-amber-800">
          <span className="flex items-center gap-1 font-semibold">
            <Flame className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>消えるメッセージON（既読後 {activeTtlOption.label}）</span>
          </span>
          <button
            type="button"
            onClick={() => onChangeDisappearingTtl(0)}
            className="font-semibold text-amber-700 hover:text-amber-900 underline cursor-pointer"
          >
            オフにする
          </button>
        </div>
      )}

      {/* Quick Phrases Panel */}
      {isQuickPhrasesOpen && (
        <div
          role="dialog"
          aria-label="定型文テンプレート"
          className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <MessageSquareQuote className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
              <span>定型文（タップで入力欄に挿入）</span>
            </span>
            <button
              type="button"
              onClick={() => setIsQuickPhrasesOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              閉じる
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto chat-scroll">
            {allQuickPhrases.map((phrase) => {
              const isCustom = customPhrases.includes(phrase);
              return (
                <div
                  key={phrase}
                  className="inline-flex items-center rounded-full bg-white border border-slate-200 hover:border-[#06C755] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => insertPhraseIntoInput(phrase)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-[#06C755]/10 cursor-pointer"
                  >
                    {phrase}
                  </button>
                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => setCustomPhrases(deleteCustomQuickPhrase(phrase))}
                      aria-label={`定型文「${phrase}」を削除`}
                      className="pr-2 pl-0.5 py-1 text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPhraseDraft}
              onChange={(e) => setNewPhraseDraft(e.target.value)}
              maxLength={80}
              placeholder="よく使う定型文を登録..."
              aria-label="新しい定型文を登録"
              className="flex-1 min-h-[34px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
            />
            <button
              type="button"
              disabled={!newPhraseDraft.trim()}
              onClick={() => {
                if (!newPhraseDraft.trim()) return;
                setCustomPhrases(saveCustomQuickPhrase(newPhraseDraft));
                setNewPhraseDraft('');
              }}
              className="min-h-[34px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              追加
            </button>
          </div>
        </div>
      )}

      {/* Disappearing Timer Picker Popover */}
      {isTtlMenuOpen && (
        <div
          role="dialog"
          aria-label="消えるメッセージのタイマー設定"
          className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>消えるメッセージ（相手が既読後に自動消去）</span>
            </span>
            <button
              type="button"
              onClick={() => setIsTtlMenuOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              閉じる
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DISAPPEARING_TIMER_OPTIONS.map((opt) => {
              const selected = disappearingTtlSec === opt.seconds;
              return (
                <button
                  key={opt.seconds}
                  type="button"
                  onClick={() => {
                    onChangeDisappearingTtl(opt.seconds);
                    setIsTtlMenuOpen(false);
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-amber-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Schedule Message Picker Popover */}
      {isScheduleOpen && (
        <div
          role="dialog"
          aria-label="メッセージの予約送信設定"
          className="px-3 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#52709E]" aria-hidden="true" />
              <span>予約送信（指定日時に自動送信）</span>
            </span>
            <button
              type="button"
              onClick={() => setIsScheduleOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              閉じる
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void handleScheduleQuick(Date.now() + 60 * 1000)}
              className="min-h-[34px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              1分後
            </button>
            <button
              type="button"
              onClick={() => void handleScheduleQuick(Date.now() + 5 * 60 * 1000)}
              className="min-h-[34px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              5分後
            </button>
            <button
              type="button"
              onClick={() => void handleScheduleQuick(Date.now() + 60 * 60 * 1000)}
              className="min-h-[34px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              1時間後
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="datetime-local"
              value={scheduleDatetime}
              onChange={(e) => setScheduleDatetime(e.target.value)}
              aria-label="予約送信日時"
              className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                const parsed = new Date(scheduleDatetime).getTime();
                if (Number.isFinite(parsed)) {
                  void handleScheduleQuick(parsed);
                }
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              予約する
            </button>
          </div>
        </div>
      )}

      {/* d.kuku.lu External Video URL Sub-Panel */}
      {isKukuVideoUrlOpen && onSendVideo && (
        <div
          role="region"
          aria-label="d.kuku.lu動画URL送信"
          className="px-3 py-2.5 bg-[#F8FAFC] border-b border-slate-200 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
              <span>d.kuku.lu URLを貼り付け送信（ファイル選択なら自動アップロード）</span>
            </span>
            <button
              type="button"
              onClick={() => setIsKukuVideoUrlOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
            >
              閉じる
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              value={kukuVideoUrlInput}
              onChange={(e) => setKukuVideoUrlInput(e.target.value)}
              placeholder="https://d.kuku.lu/..."
              className="flex-1 min-w-0 min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
            />
            <button
              type="button"
              disabled={isUploadingVideo || !kukuVideoUrlInput.trim()}
              onClick={() => {
                const targetUrl = kukuVideoUrlInput.trim();
                setIsKukuVideoUrlOpen(false);
                setKukuVideoUrlInput('');
                void onSendVideo({ externalMediaUrl: targetUrl });
              }}
              className="min-h-[36px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-45 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              送信
            </button>
          </div>
        </div>
      )}

      {/* Image Auto-Upload Progress Strip */}
      {isUploadingImage && (
        <div
          data-testid="chat-image-upload-progress"
          className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-[#059642]">
            <span>d.kuku.lu へ画像を自動アップロード中...</span>
            <span className="tabular-nums">{imageUploadProgress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-emerald-200 overflow-hidden">
            <div
              className="h-full bg-[#06C755] transition-all duration-150"
              style={{ width: `${Math.max(8, imageUploadProgress)}%` }}
            />
          </div>
        </div>
      )}

      {/* Video Upload Progress Strip */}
      {isUploadingVideo && (
        <div
          data-testid="chat-video-upload-progress"
          className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 space-y-1"
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-[#059642]">
            <span>d.kuku.lu へ動画を自動アップロード中...</span>
            <span className="tabular-nums">{videoUploadProgress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-emerald-200 overflow-hidden">
            <div
              className="h-full bg-[#06C755] transition-all duration-150"
              style={{ width: `${Math.max(8, videoUploadProgress)}%` }}
            />
          </div>
        </div>
      )}

      {/* LINE-style "+" Convenience Tools Tray */}
      {isPlusTrayOpen && (
        <div
          role="region"
          aria-label="便利ツールメニュー"
          className="px-3 py-3 bg-[#F8FAFC] border-b border-slate-200"
        >
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                closeAllSubPanels();
                setIsQuickPhrasesOpen(true);
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
            >
              <MessageSquareQuote className="w-5 h-5 text-[#06C755]" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-700">定型文</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllSubPanels();
                onOpenRoomTools('polls');
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
            >
              <BarChart3 className="w-5 h-5 text-sky-600" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-700">投票</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllSubPanels();
                onOpenRoomTools('notes');
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
            >
              <StickyNote className="w-5 h-5 text-amber-600" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-700">ノート・ToDo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllSubPanels();
                setIsTtlMenuOpen(true);
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-amber-500 hover:bg-amber-50 transition-colors cursor-pointer"
            >
              <Flame className="w-5 h-5 text-orange-500" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-700">消える設定</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllSubPanels();
                setScheduleDatetime(toDatetimeLocalValue(Date.now() + 5 * 60 * 1000));
                setIsScheduleOpen(true);
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#52709E] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Clock className="w-5 h-5 text-[#52709E]" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-700">予約送信</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllSubPanels();
                onOpenRoomTools('settings');
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-5 h-5 text-purple-600" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-slate-700">壁紙・管理</span>
            </button>

            {onSendVideo && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    closeAllSubPanels();
                    videoInputRef.current?.click();
                  }}
                  className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
                >
                  <Film className="w-5 h-5 text-[#06C755]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-slate-700">動画送信</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeAllSubPanels();
                    setIsKukuVideoUrlOpen(true);
                  }}
                  className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
                >
                  <Link2 className="w-5 h-5 text-indigo-600" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-slate-700">動画URL</span>
                </button>
              </>
            )}

            {onOpenUtilitySuite && (
              <button
                type="button"
                onClick={() => {
                  closeAllSubPanels();
                  onOpenUtilitySuite();
                }}
                className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-white border border-slate-200 hover:border-[#06C755] hover:bg-[#06C755]/5 transition-colors cursor-pointer"
              >
                <Calculator className="w-5 h-5 text-teal-600" aria-hidden="true" />
                <span className="text-[11px] font-semibold text-slate-700">便利ツール</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Reply Preview Strip */}
      {replyingTo && (
        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 pl-2 border-l-2 border-[#06C755]">
            <p className="text-[11px] font-bold text-[#059642] truncate">
              {replyingTo.senderName} へのリプライ
            </p>
            <p className="text-xs text-slate-600 truncate">{replyingTo.preview}</p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="リプライを取り消す"
            className="min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* AI Draft Tone Rewrite Bar (visible when draft has text) */}
      {!isRecordingVoice && text.trim().length >= 2 && (
        <div
          data-testid="ai-draft-rewrite-bar"
          className="px-3 py-1.5 bg-slate-50/90 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto chat-scroll"
        >
          <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1 shrink-0">
            <Sparkles className="w-3 h-3 text-[#0284C7]" aria-hidden="true" />
            <span>AI整文</span>
          </span>
          {(
            [
              { id: 'polite', label: '丁寧・敬語' },
              { id: 'friendly', label: 'フレンドリー' },
              { id: 'concise', label: '簡潔に' },
            ] as Array<{ id: RewriteToneId; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isRewritingDraft}
              onClick={() => {
                const original = text;
                setIsRewritingDraft(true);
                void rewriteDraftMessage(original, opt.id)
                  .then((rewritten) => {
                    if (rewritten.trim()) {
                      setUndoDraftBackup(original);
                      setText(rewritten.trim().slice(0, MAX_MESSAGE_TEXT_LENGTH));
                    }
                  })
                  .catch((err) => {
                    onVoiceError(
                      err instanceof Error ? err.message : 'AI整文に失敗しました'
                    );
                  })
                  .finally(() => {
                    setIsRewritingDraft(false);
                  });
              }}
              className="min-h-[26px] px-2.5 rounded-full bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 disabled:opacity-50 text-[11px] font-semibold text-slate-700 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
            >
              {isRewritingDraft ? '変換中...' : opt.label}
            </button>
          ))}
          {undoDraftBackup !== null && (
            <button
              type="button"
              onClick={() => {
                setText(undoDraftBackup);
                setUndoDraftBackup(null);
              }}
              className="min-h-[26px] px-2 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-semibold text-amber-800 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>元に戻す</span>
            </button>
          )}
        </div>
      )}

      {isRecordingVoice ? (
        <div className="px-3 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-2 bg-red-50/70">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0" />
            <span className="text-xs font-bold text-red-700">録音中</span>
            <span className="text-xs font-mono text-red-800 tabular-nums">
              {formatCallDuration(voiceDurationSec)} / 00:30
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cancelVoiceRecording}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={finishVoiceRecording}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>送信</span>
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="px-1.5 sm:px-2.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-end gap-1"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-hidden="true"
            data-testid="chat-image-file-input"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/*"
            onChange={(e) => void handleVideoFileChange(e)}
            className="hidden"
            aria-hidden="true"
            data-testid="chat-video-file-input"
          />

          <button
            type="button"
            disabled={isComposerLocked}
            onClick={() => {
              const next = !isPlusTrayOpen;
              closeAllSubPanels();
              setIsPlusTrayOpen(next);
            }}
            aria-label="便利ツールを開く"
            aria-expanded={isPlusTrayOpen}
            title="定型文・投票・ノート・タイマー・動画送信・便利ツール"
            className={`min-w-[36px] min-h-[40px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 disabled:opacity-40 ${
              isPlusTrayOpen
                ? 'bg-[#06C755] text-white rotate-45'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingImage || isComposerLocked || slowModeRemainingSec > 0}
            aria-label="画像を選択して送信"
            title="画像送信（自動でd.kuku.luにアップロード）"
            data-testid="chat-image-upload-btn"
            className="min-w-[34px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
          >
            {isUploadingImage ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#06C755]" aria-hidden="true" />
            ) : (
              <ImageIcon className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {onSendVideo && (
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              disabled={isUploadingVideo || isComposerLocked || slowModeRemainingSec > 0}
              aria-label="動画を選択して送信"
              title="動画送信（d.kuku.lu連携）"
              data-testid="chat-video-upload-btn"
              className="min-w-[34px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              {isUploadingVideo ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#06C755]" aria-hidden="true" />
              ) : (
                <Film className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          )}

          <div className="flex items-end gap-0.5 shrink-0">
            <button
              type="button"
              disabled={isComposerLocked || slowModeRemainingSec > 0}
              onClick={() => {
                closeAllSubPanels();
                onToggleStickerPanel();
              }}
              aria-label="スタンプパネルを開閉"
              aria-pressed={isStickerOpen}
              data-testid="sticker-panel-toggle-btn"
              className={`min-w-[34px] min-h-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${
                isStickerOpen
                  ? 'bg-[#06C755]/15 text-[#06C755]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Smile className="w-5 h-5" aria-hidden="true" />
            </button>

            {onToggleStickerBurstMode && (
              <label
                title="チェックを入れるとスタンプを送ってもパネルが閉じず連打できます"
                className={`min-w-[34px] min-h-[40px] px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none transition-colors shrink-0 ${
                  stickerBurstMode
                    ? 'bg-[#06C755]/12 border-[#06C755]/60 text-[#059642]'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  checked={stickerBurstMode}
                  disabled={isComposerLocked}
                  onChange={() => onToggleStickerBurstMode()}
                  aria-label="スタンプ連打モード"
                  data-testid="sticker-burst-checkbox"
                  className="w-3.5 h-3.5 accent-[#06C755] cursor-pointer m-0"
                />
                <span className="text-[9px] font-bold leading-none whitespace-nowrap">
                  連打
                </span>
              </label>
            )}
          </div>

          <div className="flex-1 min-w-0 relative">
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              disabled={isComposerLocked}
              onChange={(e) => {
                setText(e.target.value);
                notifyTyping(e.target.value);
              }}
              onFocus={() => {
                if (onInputFocus) {
                  window.setTimeout(onInputFocus, 250);
                }
              }}
              onKeyDown={handleKeyDown}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              maxLength={MAX_MESSAGE_TEXT_LENGTH}
              placeholder={
                disabledReason
                  ? disabledReason
                  : slowModeRemainingSec > 0
                    ? `低速モード (${slowModeRemainingSec}秒)`
                    : enterToSend
                      ? 'メッセージを入力'
                      : 'メッセージを入力 (Ctrl+Enter)'
              }
              aria-label="メッセージを入力"
              className="w-full min-h-[40px] max-h-[120px] resize-none rounded-[20px] bg-[#F1F3F6] px-3.5 py-2 text-[16px] md:text-[15px] leading-[1.4] text-slate-900 placeholder:text-[13px] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#06C755]/30 focus:bg-white border border-transparent focus:border-[#06C755]/50 transition-colors block disabled:opacity-60"
            />
            {text.length >= 1500 && (
              <span
                className={`block text-right text-[10px] tabular-nums pr-2 pt-0.5 ${
                  text.length >= MAX_MESSAGE_TEXT_LENGTH - 80 ? 'text-rose-600 font-bold' : 'text-slate-400'
                }`}
              >
                {text.length} / {MAX_MESSAGE_TEXT_LENGTH}
              </span>
            )}
          </div>

          {canSend ? (
            <button
              type="submit"
              aria-label="送信（長押しで予約送信）"
              onPointerDown={() => {
                sendLongPressRef.current = window.setTimeout(() => {
                  setScheduleDatetime(toDatetimeLocalValue(Date.now() + 5 * 60 * 1000));
                  setIsScheduleOpen(true);
                }, 550);
              }}
              onPointerUp={() => {
                if (sendLongPressRef.current !== null) {
                  window.clearTimeout(sendLongPressRef.current);
                  sendLongPressRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (sendLongPressRef.current !== null) {
                  window.clearTimeout(sendLongPressRef.current);
                  sendLongPressRef.current = null;
                }
              }}
              className="min-w-[40px] min-h-[40px] rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white cursor-pointer shadow-xs active:scale-95 flex items-center justify-center transition-all shrink-0"
            >
              <Send className="w-4 h-4 -translate-x-0.5 translate-y-0.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startVoiceRecording()}
              disabled={isUploadingVoice || isComposerLocked || slowModeRemainingSec > 0}
              aria-label="音声メッセージを録音して送信"
              title="音声メッセージ録音"
              className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer flex items-center justify-center transition-colors shrink-0 disabled:opacity-40"
            >
              {isUploadingVoice ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#06C755]" aria-hidden="true" />
              ) : (
                <Mic className="w-4.5 h-4.5" aria-hidden="true" />
              )}
            </button>
          )}
        </form>
      )}
    </footer>
  );
}
