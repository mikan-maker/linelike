import {
  ArrowLeft,
  BellOff,
  Check,
  Crown,
  Eye,
  EyeOff,
  LayoutGrid,
  Lock,
  Phone,
  Search,
  Share2,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import type { OwnerStyleId } from '../utils/chatLogic';
import { OwnerIdChip, OwnerName } from './OwnerBadge';

interface ChatHeaderProps {
  roomName: string;
  typingNames: string[];
  stealthMode: boolean;
  copied: boolean;
  isSearchOpen: boolean;
  isInCall: boolean;
  isMuted?: boolean;
  openPollCount?: number;
  headerClass?: string;
  viewerIsOwner?: boolean;
  canViewUserIds?: boolean;
  isGroupRoom?: boolean;
  groupMemberCount?: number;
  roomParticipantCount?: number;
  onlineCount?: number;
  isRoomLocked?: boolean;
  slowModeSec?: number;
  dmPeerId?: string | null;
  dmPeerIsOwner?: boolean;
  dmPeerIsVip?: boolean;
  dmPeerOwnerStyle?: OwnerStyleId;
  dmPeerOwnerTitle?: string;
  onOpenOwnerConsole?: () => void;
  onOpenRoomParticipants?: () => void;
  onOpenGroupMembers?: () => void;
  onBack: () => void;
  onToggleSearch: () => void;
  onStartAudioCall: () => void;
  onStartVideoCall: () => void;
  onToggleStealth: () => void;
  onShareRoom: () => void;
  onOpenRoomTools: () => void;
}

export function ChatHeader({
  roomName,
  typingNames,
  stealthMode,
  copied,
  isSearchOpen,
  isInCall,
  isMuted = false,
  openPollCount = 0,
  headerClass = 'bg-[#52709E]',
  viewerIsOwner = false,
  canViewUserIds,
  isGroupRoom = false,
  groupMemberCount = 0,
  roomParticipantCount = 0,
  onlineCount = 0,
  isRoomLocked = false,
  slowModeSec = 0,
  dmPeerId = null,
  dmPeerIsOwner = false,
  dmPeerIsVip = false,
  dmPeerOwnerStyle,
  dmPeerOwnerTitle,
  onOpenOwnerConsole,
  onOpenRoomParticipants,
  onOpenGroupMembers,
  onBack,
  onToggleSearch,
  onStartAudioCall,
  onStartVideoCall,
  onToggleStealth,
  onShareRoom,
  onOpenRoomTools,
}: ChatHeaderProps) {
  return (
    <header
      className={`h-14 shrink-0 ${headerClass} text-white px-2 sm:px-3 md:px-4 flex items-center justify-between gap-1 border-b border-black/10 z-20 transition-colors`}
    >
      <div className="flex items-center gap-1 min-w-0 flex-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="トーク一覧に戻る"
          className="md:hidden min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-[15px] font-bold truncate leading-tight min-w-0" title={roomName}>
              <OwnerName
                name={roomName}
                isOwner={dmPeerIsOwner}
                isVip={dmPeerIsVip}
                ownerStyle={dmPeerOwnerStyle}
                ownerTitle={dmPeerOwnerTitle}
                onDarkBg
                compactBadge
              />
            </h1>
            {isMuted && (
              <BellOff
                className="w-3.5 h-3.5 text-white/75 shrink-0"
                aria-label="通知消音中"
              />
            )}
            {isRoomLocked && (
              <Lock
                className="w-3.5 h-3.5 text-amber-200 shrink-0"
                aria-label="発言ロック中"
              />
            )}
          </div>
          {typingNames.length > 0 ? (
            <p className="text-[11px] text-[#E2E8F0] truncate leading-tight">
              {typingNames[0]}が入力中...
            </p>
          ) : (canViewUserIds ?? viewerIsOwner) && dmPeerId ? (
            <div className="mt-0.5 flex items-center gap-1.5">
              <OwnerIdChip userId={dmPeerId} onDarkBg compact />
              {onlineCount > 0 && (
                <span className="text-[10px] text-emerald-200 font-semibold whitespace-nowrap">
                  オンライン {onlineCount}人
                </span>
              )}
              {slowModeSec > 0 && (
                <span className="text-[10px] text-amber-100/90 font-semibold whitespace-nowrap">
                  低速{slowModeSec}s
                </span>
              )}
            </div>
          ) : isRoomLocked || slowModeSec > 0 || onlineCount > 0 ? (
            <p className="text-[10px] text-white/85 truncate leading-tight flex items-center gap-1.5">
              {onlineCount > 0 && (
                <span className="text-emerald-200 font-semibold">
                  ● オンライン {onlineCount}人
                </span>
              )}
              {(isRoomLocked || slowModeSec > 0) && (
                <span className="text-amber-100/95">
                  {onlineCount > 0 ? '・ ' : ''}
                  {isRoomLocked ? '閲覧専用（発言ロック中）' : ''}
                  {isRoomLocked && slowModeSec > 0 ? ' ・ ' : ''}
                  {slowModeSec > 0 ? `低速モード ${slowModeSec}秒` : ''}
                </span>
              )}
            </p>
          ) : null}
        </div>
      </div>

      {/* Right Action Controls */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        {isGroupRoom && onOpenGroupMembers && (
          <button
            type="button"
            onClick={onOpenGroupMembers}
            data-testid="open-group-members-btn"
            aria-label="メンバー確認・グループに人を追加"
            title="メンバー確認・追加"
            className="min-h-[30px] sm:min-h-[34px] px-2 rounded-full bg-[#06C755] hover:bg-[#05b34c] text-white text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>追加</span>
            {groupMemberCount > 0 && (
              <span className="tabular-nums opacity-90">{groupMemberCount}</span>
            )}
          </button>
        )}

        {viewerIsOwner && onOpenRoomParticipants && (
          <button
            type="button"
            onClick={onOpenRoomParticipants}
            data-testid="open-room-participants-btn"
            aria-label="このルームの入室者とコード一覧を見る"
            title="入室者・コード一覧"
            className="min-h-[30px] sm:min-h-[34px] px-2 rounded-full bg-amber-400/25 hover:bg-amber-400/35 border border-amber-300/60 text-amber-100 text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">入室者</span>
            {roomParticipantCount > 0 && (
              <span className="tabular-nums">{roomParticipantCount}</span>
            )}
          </button>
        )}

        {viewerIsOwner && onOpenOwnerConsole && (
          <button
            type="button"
            onClick={onOpenOwnerConsole}
            aria-label="オーナーコンソールを開く"
            title="オーナーコンソール"
            className="min-w-[30px] min-h-[30px] sm:min-w-[34px] sm:min-h-[34px] rounded-full bg-amber-400/25 hover:bg-amber-400/35 border border-amber-300/60 text-amber-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        {/* Search Toggle */}
        <button
          type="button"
          onClick={onToggleSearch}
          aria-label="トーク内メッセージを検索"
          aria-pressed={isSearchOpen}
          className={`min-w-[30px] min-h-[30px] sm:min-w-[34px] sm:min-h-[34px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isSearchOpen ? 'bg-white/25 text-white' : 'hover:bg-white/15 text-white/90'
          }`}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Voice Call Trigger */}
        <button
          type="button"
          onClick={onStartAudioCall}
          disabled={isInCall}
          aria-label="音声通話を開始"
          title="音声通話"
          className="min-w-[30px] min-h-[30px] sm:min-w-[34px] sm:min-h-[34px] rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-50 text-white transition-colors cursor-pointer"
        >
          <Phone className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Video Call Trigger */}
        <button
          type="button"
          onClick={onStartVideoCall}
          disabled={isInCall}
          aria-label="ビデオ通話を開始"
          title="ビデオ通話"
          className="min-w-[30px] min-h-[30px] sm:min-w-[34px] sm:min-h-[34px] rounded-full flex items-center justify-center hover:bg-white/15 disabled:opacity-50 text-white transition-colors cursor-pointer"
        >
          <Video className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Stealth Read Mode Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={stealthMode}
          aria-label={
            stealthMode
              ? 'ステルス既読モードON（既読をつけません。クリックで解除）'
              : 'ステルス既読モードOFF（既読をつけます。クリックでON）'
          }
          onClick={onToggleStealth}
          className={`min-h-[30px] sm:min-h-[34px] px-1.5 sm:px-2 rounded-full flex items-center gap-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
            stealthMode
              ? 'bg-[#2B3D5B] text-[#FDE68A] border-[#FDE68A]/40'
              : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
          }`}
        >
          {stealthMode ? (
            <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden xs:inline sm:inline">{stealthMode ? '既読オフ' : '既読オン'}</span>
        </button>

        {/* Share Room Button */}
        <button
          type="button"
          onClick={onShareRoom}
          aria-label="ルーム共有URLをコピー"
          title="招待URLコピー"
          className="min-w-[30px] min-h-[30px] sm:min-w-[34px] sm:min-h-[34px] rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-semibold flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[#8DE055]" aria-hidden="true" />
          ) : (
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        {/* Room Tools Drawer Button (Polls, Notes, Album, Wallpaper) */}
        <button
          type="button"
          onClick={onOpenRoomTools}
          aria-label="投票・ノート・アルバム・壁紙メニューを開く"
          title="ルームメニュー（投票・ノート・アルバム・壁紙）"
          className="relative min-w-[30px] min-h-[30px] sm:min-w-[34px] sm:min-h-[34px] rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <LayoutGrid className="w-4 h-4" aria-hidden="true" />
          {openPollCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#06C755] text-white text-[9px] font-bold flex items-center justify-center border border-white tabular-nums"
            >
              {openPollCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
