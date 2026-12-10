import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Flame,
  Globe,
  ImageOff,
  MoreHorizontal,
  Pause,
  Play,
  Reply,
  Star,
} from 'lucide-react';
import { StickerArt } from '../data/stickers';
import {
  aggregateReactions,
  extractUrls,
  formatCallDuration,
  formatMessageTime,
  formatRemainingCountdown,
  getReadCountForOwnMessage,
  isMessageEdited,
  parseLinkCardInfo,
  splitTextByHighlight,
  splitTextWithUrls,
  type ChatFontSize,
  type ChatMessage,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';
import { OwnerBadgeChip, OwnerIdChip, OwnerName } from './OwnerBadge';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  showSenderHeader: boolean;
  myUserId: string;
  nowMs: number;
  isHighlighted?: boolean;
  isBookmarked?: boolean;
  fontSize?: ChatFontSize;
  searchHighlightQuery?: string;
  viewerIsOwner?: boolean;
  canViewUserIds?: boolean;
  showInlineUserIds?: boolean;
  darkTextOnBg?: boolean;
  onSelectMessage: (message: ChatMessage) => void;
  onToggleReaction: (message: ChatMessage, emoji: string) => void;
  onJumpToReply: (targetMessageId: string) => void;
  onPreviewImage: (message: ChatMessage) => void;
  onQuickReply?: (message: ChatMessage) => void;
  onSaveToKeep?: (message: ChatMessage) => void;
}

const FONT_SIZE_CLASSES: Record<ChatFontSize, string> = {
  sm: 'text-[13.5px] leading-[1.45]',
  md: 'text-[15px] leading-[1.45]',
  lg: 'text-[17px] leading-[1.5]',
};

export function TypingIndicatorBubble({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  const label =
    names.length === 1 ? `${names[0]}さんが入力中...` : `${names[0]}さん他が入力中...`;
  return (
    <div
      data-testid="typing-indicator-bubble"
      className="flex items-end gap-2 pr-10 pt-1"
      aria-live="polite"
    >
      <div className="w-9 shrink-0" />
      <div className="flex flex-col items-start gap-1">
        <span className="text-[11px] font-medium text-white/90 ml-1 drop-shadow-xs">
          {label}
        </span>
        <div className="relative bg-white text-slate-600 px-3.5 py-2.5 rounded-[18px] rounded-tl-[4px] shadow-xs flex items-center gap-1.5">
          <span
            className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
            style={{ animationDelay: '0ms' }}
          />
          <span
            className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
            style={{ animationDelay: '150ms' }}
          />
          <span
            className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
            style={{ animationDelay: '300ms' }}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 10 12"
            className="w-2.5 h-3 absolute -left-1.5 top-1.5 fill-white pointer-events-none"
          >
            <path d="M10 0 C6 1 2 0 0 0 C3 4 6 7 10 11 Z" />
          </svg>
        </div>
      </div>
    </div>
  );
}

export function MessageBubble({
  message,
  isOwn,
  showSenderHeader,
  myUserId,
  nowMs,
  isHighlighted = false,
  isBookmarked = false,
  fontSize = 'md',
  searchHighlightQuery = '',
  viewerIsOwner = false,
  canViewUserIds,
  showInlineUserIds = true,
  darkTextOnBg = false,
  onSelectMessage,
  onToggleReaction,
  onJumpToReply,
  onPreviewImage,
  onQuickReply,
  onSaveToKeep,
}: MessageBubbleProps) {
  const [imageError, setImageError] = useState(false);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [voiceProgress, setVoiceProgress] = useState(0);
  const [voiceCurrentSec, setVoiceCurrentSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);

  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, []);

  const timeLabel = formatMessageTime(message.createdAtMs);
  const edited = isMessageEdited(message);
  const readCount = getReadCountForOwnMessage(message, myUserId);
  const reactionGroups = aggregateReactions(message.reactions);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchStart = () => {
    didLongPressRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      onSelectMessage(message);
    }, 450);
  };

  const handleBubbleAreaClick = (target: EventTarget | null) => {
    if (target instanceof HTMLElement && target.closest('a, button')) {
      return;
    }
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    onSelectMessage(message);
  };

  const toggleVoicePlayback = () => {
    const audioEl = audioRef.current;
    if (!audioEl || !message.audioUrl) return;
    audioEl.playbackRate = playbackRate;
    if (isPlayingVoice) {
      audioEl.pause();
      setIsPlayingVoice(false);
    } else {
      void audioEl.play().then(() => {
        setIsPlayingVoice(true);
      }).catch(() => {
        setIsPlayingVoice(false);
      });
    }
  };

  const cyclePlaybackRate = () => {
    const nextRate: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const renderDisappearingBadge = () => {
    if (!message.ttlSeconds) return null;
    const label =
      message.expireAtMs > 0
        ? formatRemainingCountdown(message.expireAtMs, nowMs)
        : `既読後 ${message.ttlSeconds >= 60 ? `${Math.round(message.ttlSeconds / 60)}分` : `${message.ttlSeconds}秒`}で消去`;
    return (
      <span
        data-testid="disappearing-badge"
        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-900 bg-amber-200/80 px-1.5 py-0.5 rounded-md tabular-nums mt-1"
      >
        <Flame className="w-3 h-3 text-amber-700" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  };

  const renderReplySnippet = (ownStyle: boolean) => {
    if (!message.replyTo) return null;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onJumpToReply(message.replyTo!.messageId);
        }}
        className={`w-full text-left mb-1.5 px-2.5 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
          ownStyle
            ? 'bg-black/10 hover:bg-black/15 text-slate-900'
            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
        }`}
      >
        <p className="font-bold text-[11px] truncate">{message.replyTo.senderName}</p>
        <p className="truncate opacity-80">{message.replyTo.preview}</p>
      </button>
    );
  };

  const renderTextWithLinksAndCards = (ownStyle: boolean) => {
    const segments = splitTextWithUrls(message.text);
    const urls = extractUrls(message.text).slice(0, 2);
    const cards = urls
      .map((u) => parseLinkCardInfo(u))
      .filter((c): c is NonNullable<typeof c> => c !== null);

    return (
      <div className="space-y-2">
        <p className="break-words whitespace-pre-wrap">
          {segments.map((seg, i) =>
            seg.type === 'url' ? (
              <a
                key={`${seg.value}-${i}`}
                href={seg.value}
                target="_blank"
                rel="noopener noreferrer"
                className={`underline break-all font-medium ${
                  ownStyle ? 'text-[#0E4A24] hover:text-slate-950' : 'text-[#2563EB] hover:text-[#1D4ED8]'
                }`}
              >
                {seg.value}
              </a>
            ) : (
              <span key={i}>
                {searchHighlightQuery
                  ? splitTextByHighlight(seg.value, searchHighlightQuery).map((part, idx) =>
                      part.highlight ? (
                        <mark
                          key={idx}
                          className="bg-amber-300/95 text-slate-950 rounded-xs px-0.5"
                        >
                          {part.text}
                        </mark>
                      ) : (
                        <span key={idx}>{part.text}</span>
                      )
                    )
                  : seg.value}
              </span>
            )
          )}
        </p>

        {cards.length > 0 && (
          <div className="space-y-1.5">
            {cards.map((card) => (
              <a
                key={card.url}
                href={card.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="link-preview-card"
                className={`block rounded-xl border p-2.5 transition-colors ${
                  ownStyle
                    ? 'bg-white/65 hover:bg-white/85 border-black/10 text-slate-900'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059642] truncate">
                    <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{card.hostname}</span>
                  </span>
                  <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                </div>
                <p className="text-xs font-semibold text-slate-800 truncate">
                  {card.titleHint}
                </p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {card.displayPath}
                </p>
              </a>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderVoicePlayer = (ownStyle: boolean) => {
    const totalSec = message.audioDurationSec || 1;
    const displayTime = isPlayingVoice
      ? formatCallDuration(voiceCurrentSec)
      : formatCallDuration(totalSec);

    return (
      <div className="flex items-center gap-2.5 min-w-[180px] sm:min-w-[210px] py-0.5">
        <audio
          ref={audioRef}
          src={message.audioUrl}
          preload="metadata"
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration && Number.isFinite(el.duration)) {
              setVoiceProgress(Math.min(100, (el.currentTime / el.duration) * 100));
            }
            setVoiceCurrentSec(Math.floor(el.currentTime));
          }}
          onEnded={() => {
            setIsPlayingVoice(false);
            setVoiceProgress(0);
            setVoiceCurrentSec(0);
          }}
        />
        <button
          type="button"
          onClick={toggleVoicePlayback}
          aria-label={isPlayingVoice ? '音声を一時停止' : '音声を再生'}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
            ownStyle
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-[#06C755] text-white hover:bg-[#05b34c]'
          }`}
        >
          {isPlayingVoice ? (
            <Pause className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4 translate-x-0.5" aria-hidden="true" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <div className={`h-1.5 rounded-full overflow-hidden ${ownStyle ? 'bg-black/15' : 'bg-slate-200'}`}>
            <div
              className={`h-full transition-all duration-150 ${ownStyle ? 'bg-slate-900' : 'bg-[#06C755]'}`}
              style={{ width: `${voiceProgress}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium tabular-nums opacity-85">
            <span>ボイス</span>
            <div className="flex items-center gap-1.5">
              <span>{displayTime}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cyclePlaybackRate();
                }}
                aria-label={`再生速度を変更（現在${playbackRate}倍速）`}
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                  ownStyle
                    ? 'bg-black/15 hover:bg-black/25 text-slate-900'
                    : 'bg-slate-200/80 hover:bg-slate-300 text-slate-700'
                }`}
              >
                {playbackRate}x
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderReactionsRow = (alignRight: boolean) => {
    if (reactionGroups.length === 0) return null;
    return (
      <div className={`flex flex-wrap gap-1 mt-1 ${alignRight ? 'justify-end' : 'justify-start'}`}>
        {reactionGroups.map((group) => {
          const isMine = group.userIds.includes(myUserId);
          return (
            <button
              key={group.emoji}
              type="button"
              onClick={() => onToggleReaction(message, group.emoji)}
              aria-label={`リアクション ${group.emoji} (${group.count}件)`}
              aria-pressed={isMine}
              className={`px-2 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors cursor-pointer ${
                isMine
                  ? 'bg-[#06C755] text-white'
                  : 'bg-white/95 hover:bg-white text-slate-800'
              }`}
            >
              <span>{group.emoji}</span>
              <span className="text-[11px] tabular-nums">{group.count}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const highlightClass = isHighlighted
    ? 'ring-2 ring-amber-300 bg-amber-100/25 rounded-2xl p-1 -m-1 transition-all'
    : '';

  const textFontClass = FONT_SIZE_CLASSES[fontSize];

  const renderHoverQuickActions = () => (
    <div className="hidden md:group-hover/msg:flex items-center gap-0.5 bg-white/95 rounded-full shadow-sm border border-slate-200/80 px-1 py-0.5 self-center shrink-0">
      <button
        type="button"
        onClick={() => onToggleReaction(message, '👍')}
        aria-label="いいねリアクション"
        title="👍"
        className="w-6 h-6 rounded-full hover:bg-slate-100 text-xs flex items-center justify-center cursor-pointer"
      >
        👍
      </button>
      <button
        type="button"
        onClick={() => onToggleReaction(message, '❤️')}
        aria-label="ハートリアクション"
        title="❤️"
        className="w-6 h-6 rounded-full hover:bg-slate-100 text-xs flex items-center justify-center cursor-pointer"
      >
        ❤️
      </button>
      {onQuickReply && (
        <button
          type="button"
          onClick={() => onQuickReply(message)}
          aria-label="このメッセージにリプライ"
          title="リプライ"
          className="w-6 h-6 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Reply className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
      {onSaveToKeep && (
        <button
          type="button"
          onClick={() => onSaveToKeep(message)}
          aria-label="Keepメモに保存"
          title="Keepメモに保存"
          className="w-6 h-6 rounded-full hover:bg-emerald-50 text-slate-500 hover:text-[#06C755] flex items-center justify-center cursor-pointer"
        >
          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={() => onSelectMessage(message)}
        aria-label="メッセージの操作メニューを開く"
        title="詳細メニュー"
        className="w-6 h-6 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
      >
        <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );

  if (isOwn) {
    return (
      <div
        id={`msg-${message.id}`}
        className={`group/msg flex flex-col items-end pl-10 ${highlightClass}`}
        data-testid="message-own"
      >
        {message.senderIsOwner && (
          <div className="mb-1 flex items-center gap-1.5">
            <OwnerBadgeChip
              ownerStyle={message.senderOwnerStyle}
              ownerTitle={message.senderOwnerTitle}
              compact
            />
          </div>
        )}
        <div className="flex items-end justify-end gap-1.5 w-full">
          {renderHoverQuickActions()}
          {/* Read indicator & Timestamp on the LEFT of own bubble */}
          <div className="flex flex-col items-end justify-end shrink-0 leading-tight mb-0.5 select-none">
            {readCount > 0 && (
              <span
                className="text-[11px] font-semibold text-[#111E33] tabular-nums"
                data-testid="read-receipt"
              >
                {readCount > 1 ? `既読 ${readCount}` : '既読'}
              </span>
            )}
            <span className="text-[11px] text-[#111E33]/80 tabular-nums flex items-center gap-0.5">
              {isBookmarked && (
                <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" aria-label="スター済み" />
              )}
              {edited && <span className="text-[10px] opacity-80">編集済</span>}
              <span>{timeLabel}</span>
            </span>
          </div>

          <div className="relative max-w-[75%]">
            {message.type === 'sticker' ? (
              <button
                type="button"
                onClick={() => onSelectMessage(message)}
                onTouchStart={handleTouchStart}
                onTouchEnd={clearLongPress}
                onTouchCancel={clearLongPress}
                aria-label="送信したスタンプの操作メニューを開く"
                className="block rounded-2xl hover:scale-[1.02] transition-transform cursor-pointer"
              >
                <StickerArt stickerId={message.stickerId} size={132} />
              </button>
            ) : message.type === 'image' ? (
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  onClick={() => onPreviewImage(message)}
                  aria-label="送信した画像を拡大表示"
                  className="block rounded-2xl overflow-hidden shadow-xs border border-black/10 bg-white/30 cursor-pointer"
                >
                  {imageError || !message.imageUrl ? (
                    <div className="w-44 h-36 flex flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-500 p-3">
                      <ImageOff className="w-6 h-6" aria-hidden="true" />
                      <span className="text-xs">画像を読み込めませんでした</span>
                    </div>
                  ) : (
                    <img
                      src={message.imageUrl}
                      alt="送信画像"
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                      className="max-w-[220px] max-h-[260px] object-cover block"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMessage(message)}
                  aria-label="送信した画像の操作メニューを開く"
                  className="text-[11px] font-medium text-white bg-[#4A6284]/75 hover:bg-[#4A6284] rounded-full px-2.5 py-0.5 transition-colors cursor-pointer"
                >
                  メニュー
                </button>
              </div>
            ) : (
              <div
                onClick={(e) => handleBubbleAreaClick(e.target)}
                onTouchStart={handleTouchStart}
                onTouchEnd={clearLongPress}
                onTouchCancel={clearLongPress}
                className={`relative text-left bg-[#8DE055] hover:bg-[#84d74c] text-[#111827] ${textFontClass} px-3.5 py-2 rounded-[18px] rounded-tr-[4px] shadow-xs transition-colors cursor-pointer`}
              >
                {renderReplySnippet(true)}
                {message.type === 'voice'
                  ? renderVoicePlayer(true)
                  : renderTextWithLinksAndCards(true)}
                {message.ttlSeconds > 0 && (
                  <div className="flex items-center justify-start mt-0.5">
                    {renderDisappearingBadge()}
                  </div>
                )}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 10 12"
                  className="w-2.5 h-3 absolute -right-1.5 top-1.5 fill-[#8DE055] pointer-events-none"
                >
                  <path d="M0 0 C4 1 8 0 10 0 C7 4 4 7 0 11 Z" />
                </svg>
              </div>
            )}
          </div>
        </div>
        {message.type === 'sticker' || message.type === 'image' ? renderDisappearingBadge() : null}
        {renderReactionsRow(true)}
      </div>
    );
  }

  // Peer Message (Left side)
  return (
    <div
      id={`msg-${message.id}`}
      className={`group/msg flex items-start justify-start gap-2 pr-10 ${highlightClass}`}
      data-testid="message-peer"
    >
      <div className="w-9 shrink-0">
        {showSenderHeader && (
          <Avatar
            name={message.senderName}
            userId={message.senderId}
            avatarUrl={message.senderAvatarUrl}
            size="md"
            isOwner={message.senderIsOwner}
            ownerStyle={message.senderOwnerStyle}
          />
        )}
      </div>

      <div className="flex flex-col items-start max-w-[75%]">
        {showSenderHeader && (
          <div className="mb-1 ml-0.5 flex items-center gap-1.5 flex-wrap max-w-full">
            <OwnerName
              name={message.senderName}
              isOwner={message.senderIsOwner}
              ownerStyle={message.senderOwnerStyle}
              ownerTitle={message.senderOwnerTitle}
              onDarkBg={!darkTextOnBg}
              compactBadge
              className={`text-xs font-medium ${
                darkTextOnBg ? 'text-[#111E33]/90' : 'text-white/95 drop-shadow-xs'
              }`}
            />
            {(canViewUserIds ?? viewerIsOwner) && showInlineUserIds && (
              <OwnerIdChip
                userId={message.senderId}
                onDarkBg={!darkTextOnBg}
                compact
              />
            )}
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <div className="relative">
            {message.type === 'sticker' ? (
              <button
                type="button"
                onClick={() => onSelectMessage(message)}
                onTouchStart={handleTouchStart}
                onTouchEnd={clearLongPress}
                onTouchCancel={clearLongPress}
                aria-label={`${message.senderName}のスタンプの操作メニューを開く`}
                className="block rounded-2xl hover:scale-[1.02] transition-transform cursor-pointer"
              >
                <StickerArt stickerId={message.stickerId} size={132} />
              </button>
            ) : message.type === 'image' ? (
              <div className="flex flex-col items-start gap-1">
                <button
                  type="button"
                  onClick={() => onPreviewImage(message)}
                  aria-label={`${message.senderName}が送信した画像を拡大表示`}
                  className="block rounded-2xl overflow-hidden shadow-xs border border-black/10 bg-white cursor-pointer"
                >
                  {imageError || !message.imageUrl ? (
                    <div className="w-44 h-36 flex flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-500 p-3">
                      <ImageOff className="w-6 h-6" aria-hidden="true" />
                      <span className="text-xs">画像を読み込めませんでした</span>
                    </div>
                  ) : (
                    <img
                      src={message.imageUrl}
                      alt={`${message.senderName}からの画像`}
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                      className="max-w-[220px] max-h-[260px] object-cover block"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMessage(message)}
                  aria-label={`${message.senderName}の画像の操作メニューを開く`}
                  className="text-[11px] font-medium text-white bg-[#4A6284]/75 hover:bg-[#4A6284] rounded-full px-2.5 py-0.5 transition-colors cursor-pointer"
                >
                  リプライ・反応
                </button>
              </div>
            ) : (
              <div
                onClick={(e) => handleBubbleAreaClick(e.target)}
                onTouchStart={handleTouchStart}
                onTouchEnd={clearLongPress}
                onTouchCancel={clearLongPress}
                className={`relative text-left bg-white hover:bg-slate-50 text-[#111827] ${textFontClass} px-3.5 py-2 rounded-[18px] rounded-tl-[4px] shadow-xs transition-colors cursor-pointer`}
              >
                {renderReplySnippet(false)}
                {message.type === 'voice'
                  ? renderVoicePlayer(false)
                  : renderTextWithLinksAndCards(false)}
                {message.ttlSeconds > 0 && (
                  <div className="flex items-center justify-start mt-0.5">
                    {renderDisappearingBadge()}
                  </div>
                )}
                {showSenderHeader && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 10 12"
                    className="w-2.5 h-3 absolute -left-1.5 top-1.5 fill-white pointer-events-none"
                  >
                    <path d="M10 0 C6 1 2 0 0 0 C3 4 6 7 10 11 Z" />
                  </svg>
                )}
              </div>
            )}
          </div>

          <span className="text-[11px] text-[#111E33]/80 tabular-nums shrink-0 mb-0.5 select-none flex items-center gap-0.5">
            {isBookmarked && (
              <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" aria-label="スター済み" />
            )}
            {edited && <span className="text-[10px] opacity-80">編集済</span>}
            <span>{timeLabel}</span>
          </span>
          {renderHoverQuickActions()}
        </div>

        {message.type === 'sticker' || message.type === 'image' ? renderDisappearingBadge() : null}
        {renderReactionsRow(false)}
      </div>
    </div>
  );
}
