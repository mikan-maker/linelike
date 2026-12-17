export type OwnerStyleId =
  | 'gold_crown'
  | 'royal_aurora'
  | 'emerald_legend'
  | 'crimson_emperor';

export interface OwnerStyleConfig {
  id: OwnerStyleId;
  label: string;
  description: string;
  ringBg: string;
  glowShadow: string;
  nameClass: string;
  nameOnDarkClass: string;
  badgeClass: string;
  badgeIcon: string;
  swatchHex: string;
}

export const OWNER_STYLES: ReadonlyArray<OwnerStyleConfig> = [
  {
    id: 'gold_crown',
    label: 'ゴールドクラウン',
    description: '至高の黄金王冠＆光彩オーラリング',
    ringBg: 'conic-gradient(from 0deg, #B45309, #F59E0B, #FEF9C3, #FACC15, #F97316, #FDE047, #B45309)',
    glowShadow: '0 0 18px rgba(245, 158, 11, 0.72), 0 0 6px rgba(254, 240, 138, 0.9)',
    nameClass: 'bg-gradient-to-r from-amber-700 via-yellow-500 to-amber-600 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_1px_rgba(245,158,11,0.22)]',
    nameOnDarkClass: 'bg-gradient-to-r from-amber-200 via-yellow-50 to-amber-300 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_4px_rgba(251,191,36,0.45)]',
    badgeClass: 'owner-badge-gleam relative overflow-hidden bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-600 text-slate-950 border border-amber-100/90 shadow-[0_2px_10px_rgba(245,158,11,0.45)]',
    badgeIcon: '👑',
    swatchHex: '#F59E0B',
  },
  {
    id: 'royal_aurora',
    label: 'ロイヤルオーロラ',
    description: '七彩オーロラ光環＆プラチナクラウン',
    ringBg: 'conic-gradient(from 45deg, #6366F1, #EC4899, #F59E0B, #06B6D4, #A855F7, #6366F1)',
    glowShadow: '0 0 18px rgba(168, 85, 247, 0.65), 0 0 6px rgba(56, 189, 248, 0.75)',
    nameClass: 'bg-gradient-to-r from-indigo-700 via-fuchsia-600 to-cyan-600 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_1px_rgba(168,85,247,0.2)]',
    nameOnDarkClass: 'bg-gradient-to-r from-sky-200 via-fuchsia-100 to-amber-200 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_4px_rgba(217,70,239,0.45)]',
    badgeClass: 'owner-badge-gleam relative overflow-hidden bg-gradient-to-r from-indigo-600 via-fuchsia-600 to-pink-500 text-white border border-white/60 shadow-[0_2px_10px_rgba(168,85,247,0.45)]',
    badgeIcon: '🌟',
    swatchHex: '#8B5CF6',
  },
  {
    id: 'emerald_legend',
    label: 'エメラルドレジェンド',
    description: '翠玉の光彩＆マスタークレスト',
    ringBg: 'conic-gradient(from 90deg, #047857, #34D399, #A7F3D0, #0284C7, #10B981, #047857)',
    glowShadow: '0 0 18px rgba(16, 185, 129, 0.65), 0 0 6px rgba(110, 231, 183, 0.8)',
    nameClass: 'bg-gradient-to-r from-emerald-800 via-teal-500 to-cyan-600 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_1px_rgba(16,185,129,0.22)]',
    nameOnDarkClass: 'bg-gradient-to-r from-emerald-200 via-teal-50 to-cyan-200 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_4px_rgba(52,211,153,0.45)]',
    badgeClass: 'owner-badge-gleam relative overflow-hidden bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-600 text-white border border-emerald-100/70 shadow-[0_2px_10px_rgba(16,185,129,0.42)]',
    badgeIcon: '✨',
    swatchHex: '#10B981',
  },
  {
    id: 'crimson_emperor',
    label: 'クリムゾンエンペラー',
    description: '紅蓮と金の帝王ヘイローフレーム',
    ringBg: 'conic-gradient(from 0deg, #991B1B, #EF4444, #FDE047, #F97316, #FB7185, #991B1B)',
    glowShadow: '0 0 18px rgba(220, 38, 38, 0.65), 0 0 6px rgba(251, 191, 36, 0.75)',
    nameClass: 'bg-gradient-to-r from-rose-700 via-red-500 to-amber-600 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_1px_rgba(220,38,38,0.2)]',
    nameOnDarkClass: 'bg-gradient-to-r from-rose-200 via-amber-100 to-red-200 bg-clip-text text-transparent font-black tracking-tight owner-name-shimmer drop-shadow-[0_1px_4px_rgba(244,63,94,0.45)]',
    badgeClass: 'owner-badge-gleam relative overflow-hidden bg-gradient-to-r from-rose-600 via-red-500 to-amber-500 text-white border border-amber-100/75 shadow-[0_2px_10px_rgba(225,29,72,0.45)]',
    badgeIcon: '🔥',
    swatchHex: '#E11D48',
  },
];

export const DEFAULT_OWNER_STYLE: OwnerStyleId = 'gold_crown';
export const DEFAULT_OWNER_TITLE = 'OWNER';
export const OWNER_REACTION_EMOJIS = ['👑', '💎', '🔥', '✨', '🎉', '💯'] as const;

// Immutable VIP badge label (cannot be renamed or customized by users)
export const VIP_BADGE_LABEL = 'VIP' as const;

export const VIP_STYLE_CONFIG = {
  label: VIP_BADGE_LABEL,
  icon: '💎',
  ringBg: 'conic-gradient(from 0deg, #0284C7, #38BDF8, #E0F2FE, #6366F1, #0EA5E9, #0284C7)',
  glowShadow: '0 0 11px rgba(14, 165, 233, 0.45)',
  badgeClass:
    'vip-badge-sheen relative overflow-hidden bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 text-white border border-sky-100/80 shadow-xs',
  nameClass: 'text-sky-700 font-bold',
  nameOnDarkClass: 'text-sky-200 font-bold',
} as const;

export function getOwnerStyleConfig(styleId?: OwnerStyleId | string | null): OwnerStyleConfig {
  return OWNER_STYLES.find((s) => s.id === styleId) ?? OWNER_STYLES[0];
}

export const CURRENT_OWNER_EPOCH = 2;

export function isEffectiveOwner(isOwner: unknown, ownerEpoch: unknown): boolean {
  return isOwner === true && ownerEpoch === CURRENT_OWNER_EPOCH;
}

export interface ChatUserProfile {
  userId: string;
  nickname: string;
  statusMessage: string;
  avatarUrl: string;
  isOwner?: boolean;
  isVip?: boolean;
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  ownerEpoch?: number;
  updatedAtMs?: number;
}

export interface RecentAccount {
  userId: string;
  nickname: string;
  avatarUrl: string;
  lastUsedAtMs: number;
  isOwner?: boolean;
  isVip?: boolean;
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  ownerEpoch?: number;
}

export interface FriendEntry {
  friendId: string;
  ownerId: string;
  nickname: string;
  statusMessage: string;
  avatarUrl: string;
  roomId: string;
  addedAtMs: number;
  isOwner?: boolean;
  isVip?: boolean;
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  ownerEpoch?: number;
}

export interface RoomSummary {
  roomId: string;
  type: 'passphrase' | 'dm' | 'group';
  name: string;
  memberIds: string[];
  lastMessageText: string;
  lastMessageAtMs: number;
  lastSenderId: string;
  pinnedMessageId: string;
  pinnedPreview: string;
  pinnedSenderName: string;
  isPinned: boolean;
  isLocked?: boolean;
  slowModeSec?: number;
  lockedBy?: string;
}

export interface ReplyRef {
  messageId: string;
  senderName: string;
  preview: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string;
  senderIsOwner?: boolean;
  senderIsVip?: boolean;
  senderOwnerStyle?: OwnerStyleId;
  senderOwnerTitle?: string;
  senderOwnerEpoch?: number;
  type: 'text' | 'image' | 'sticker' | 'voice' | 'video';
  text: string;
  imageUrl: string;
  videoUrl?: string;
  stickerId: string;
  audioUrl: string;
  audioDurationSec: number;
  ttlSeconds: number;
  expireAtMs: number;
  replyTo: ReplyRef | null;
  reactions: Record<string, string>;
  readBy: string[];
  createdAtMs: number;
  updatedAtMs: number;
  editedAtMs?: number;
}

export interface ScheduledMessage {
  id: string;
  ownerId: string;
  roomId: string;
  roomName: string;
  text: string;
  ttlSeconds: number;
  sendAtMs: number;
  createdAtMs: number;
}

export interface CallSession {
  callId: string;
  roomId: string;
  callerId: string;
  callerName: string;
  calleeId: string;
  callType: 'audio' | 'video';
  status: 'ringing' | 'connected' | 'ended' | 'declined';
  offerSdp: string;
  answerSdp: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LinkCardInfo {
  url: string;
  hostname: string;
  displayPath: string;
  titleHint: string;
}

export interface RoomPoll {
  pollId: string;
  roomId: string;
  creatorId: string;
  creatorName: string;
  question: string;
  options: string[];
  multiSelect: boolean;
  isAnonymous: boolean;
  isClosed: boolean;
  votes: Record<string, string>;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RoomNote {
  noteId: string;
  roomId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  checklist: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export type ChatWallpaperId =
  | 'line_blue'
  | 'mint_soft'
  | 'sakura_pink'
  | 'warm_sand'
  | 'midnight_navy'
  | 'slate_clean'
  | 'aurora_violet'
  | 'matcha_latte'
  | 'sunset_coral'
  | 'obsidian_dark';

export interface ChatWallpaperTheme {
  id: ChatWallpaperId;
  label: string;
  bgClass: string;
  headerClass: string;
  dateChipClass: string;
  emptyBoxClass: string;
  swatchColor: string;
  darkTextOnBg: boolean;
}

export const CHAT_WALLPAPERS: ReadonlyArray<ChatWallpaperTheme> = [
  {
    id: 'line_blue',
    label: 'クラシックブルー',
    bgClass: 'bg-[#7494C0]',
    headerClass: 'bg-[#52709E]',
    dateChipClass: 'bg-[#4D6587]/70 text-white',
    emptyBoxClass: 'bg-[#516B91]/55 text-white',
    swatchColor: '#7494C0',
    darkTextOnBg: false,
  },
  {
    id: 'mint_soft',
    label: 'ミントグリーン',
    bgClass: 'bg-[#7FB6A6]',
    headerClass: 'bg-[#4E8978]',
    dateChipClass: 'bg-[#427566]/70 text-white',
    emptyBoxClass: 'bg-[#427566]/55 text-white',
    swatchColor: '#7FB6A6',
    darkTextOnBg: false,
  },
  {
    id: 'sakura_pink',
    label: 'さくらピンク',
    bgClass: 'bg-[#DFB2BF]',
    headerClass: 'bg-[#A66A7C]',
    dateChipClass: 'bg-[#8E5667]/70 text-white',
    emptyBoxClass: 'bg-[#8E5667]/60 text-white',
    swatchColor: '#DFB2BF',
    darkTextOnBg: false,
  },
  {
    id: 'warm_sand',
    label: 'カフェラテ',
    bgClass: 'bg-[#D6C3AC]',
    headerClass: 'bg-[#8B6F52]',
    dateChipClass: 'bg-[#735A41]/70 text-white',
    emptyBoxClass: 'bg-[#735A41]/60 text-white',
    swatchColor: '#D6C3AC',
    darkTextOnBg: false,
  },
  {
    id: 'midnight_navy',
    label: 'ナイトネイビー',
    bgClass: 'bg-[#283548]',
    headerClass: 'bg-[#1D2736]',
    dateChipClass: 'bg-black/45 text-slate-100',
    emptyBoxClass: 'bg-white/10 text-slate-100',
    swatchColor: '#283548',
    darkTextOnBg: false,
  },
  {
    id: 'slate_clean',
    label: 'シンプルライト',
    bgClass: 'bg-[#E8EDF3]',
    headerClass: 'bg-[#475569]',
    dateChipClass: 'bg-slate-600/75 text-white',
    emptyBoxClass: 'bg-slate-700/70 text-white',
    swatchColor: '#E8EDF3',
    darkTextOnBg: true,
  },
  {
    id: 'aurora_violet',
    label: 'オーロラバイオレット',
    bgClass: 'bg-gradient-to-br from-[#3B2667] via-[#51348E] to-[#235789]',
    headerClass: 'bg-[#2C1C52]',
    dateChipClass: 'bg-black/40 text-indigo-100',
    emptyBoxClass: 'bg-white/15 text-white',
    swatchColor: '#51348E',
    darkTextOnBg: false,
  },
  {
    id: 'matcha_latte',
    label: '抹茶ミルク',
    bgClass: 'bg-[#C4D7B2]',
    headerClass: 'bg-[#5B7D4C]',
    dateChipClass: 'bg-[#48653B]/75 text-white',
    emptyBoxClass: 'bg-[#48653B]/65 text-white',
    swatchColor: '#A9C495',
    darkTextOnBg: true,
  },
  {
    id: 'sunset_coral',
    label: 'サンセットコーラル',
    bgClass: 'bg-gradient-to-b from-[#E5989B] to-[#FFB4A2]',
    headerClass: 'bg-[#9D5B62]',
    dateChipClass: 'bg-[#7F464D]/75 text-white',
    emptyBoxClass: 'bg-[#7F464D]/65 text-white',
    swatchColor: '#E5989B',
    darkTextOnBg: false,
  },
  {
    id: 'obsidian_dark',
    label: 'オブシディアン',
    bgClass: 'bg-[#12161E]',
    headerClass: 'bg-[#0B0E14]',
    dateChipClass: 'bg-white/10 text-slate-200',
    emptyBoxClass: 'bg-white/10 text-slate-200',
    swatchColor: '#12161E',
    darkTextOnBg: false,
  },
];

export const DEFAULT_QUICK_PHRASES: ReadonlyArray<string> = [
  '了解です！',
  'ありがとうございます！',
  '今向かっています！',
  'お疲れ様です！',
  'また後で連絡します',
  'ごめんなさい、少し遅れます！',
];

export const STATUS_MESSAGE_PRESETS: ReadonlyArray<string> = [
  '💻 作業中',
  '☕ 休憩中',
  '🎮 ゲーム中',
  '📞 通話OK',
  '💤 おやすみ',
  '✨ 雑談歓迎',
];

export const DEFAULT_ROOM_NAME = '秘密のトークルーム';
export const DEFAULT_STATUS_MESSAGE = 'よろしくお願いします！';
export const MAX_NICKNAME_LENGTH = 40;
export const MAX_STATUS_LENGTH = 100;
export const MAX_ROOM_NAME_LENGTH = 80;
export const MAX_MESSAGE_TEXT_LENGTH = 2000;
export const MAX_READ_BY_COUNT = 50;
export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
export const EXTENDED_REACTION_EMOJIS = [
  '🎉', '🔥', '💯', '🙌', '👏', '🤔', '😭', '🤩',
  '👀', '🫶', '🥳', '🚀', '🙏', '🫡', '✨', '🤝',
  '💖', '⭐', '✅', '⚡', '🍀', '🎵', '☕', '🌈',
] as const;

export const DISAPPEARING_TIMER_OPTIONS = [
  { seconds: 0, label: 'オフ', shortLabel: 'オフ' },
  { seconds: 10, label: '10秒後に消去', shortLabel: '10秒' },
  { seconds: 60, label: '1分後に消去', shortLabel: '1分' },
  { seconds: 300, label: '5分後に消去', shortLabel: '5分' },
  { seconds: 3600, label: '1時間後に消去', shortLabel: '1時間' },
] as const;

const STORAGE_USER_KEY = 'line_webchat_user_profile_v1';
const STORAGE_RECENT_ACCOUNTS_KEY = 'line_webchat_recent_accounts_v1';
const STORAGE_STEALTH_KEY = 'line_webchat_stealth_mode_v1';
const STORAGE_ROOM_READ_KEY = 'line_webchat_room_read_v1';
const STORAGE_FAVORITE_STICKERS_KEY = 'line_webchat_fav_stickers_v1';
const STORAGE_RECENT_STICKERS_KEY = 'line_webchat_recent_stickers_v1';
const STORAGE_ROOM_DRAFTS_KEY = 'line_webchat_room_drafts_v1';
const STORAGE_ROOM_WALLPAPERS_KEY = 'line_webchat_room_wallpapers_v1';
const STORAGE_MUTED_ROOMS_KEY = 'line_webchat_muted_rooms_v1';
const STORAGE_QUICK_PHRASES_KEY = 'line_webchat_quick_phrases_v1';
const STORAGE_CHAT_PREFS_KEY = 'line_webchat_prefs_v1';
const STORAGE_FAVORITE_FRIENDS_KEY = 'line_webchat_fav_friends_v1';
const STORAGE_FRIEND_ALIASES_KEY = 'line_webchat_friend_aliases_v1';
const STORAGE_OWNER_PREFS_KEY = 'line_webchat_owner_prefs_v1';
const STORAGE_VIP_PREFS_KEY = 'line_webchat_vip_prefs_v1';
const STORAGE_IMAGE_SEND_TIMESTAMPS_KEY = 'line_webchat_image_send_ts_v1';
const STORAGE_BOOKMARKS_PREFIX = 'line_webchat_bookmarks_v1_';
const STORAGE_NOTIF_HISTORY_PREFIX = 'line_webchat_notif_history_v1_';

export type ChatFontSize = 'sm' | 'md' | 'lg';
export type ChatBubbleDensity = 'standard' | 'compact';

export interface ChatPreferences {
  fontSize: ChatFontSize;
  bubbleDensity: ChatBubbleDensity;
  enterToSend: boolean;
  stickerPreviewMode: boolean;
  stickerBurstMode: boolean;
  stickerSuggestEnabled: boolean;
  soundEffectsEnabled: boolean;
  desktopNotificationsEnabled: boolean;
}

export const DEFAULT_CHAT_PREFERENCES: ChatPreferences = {
  fontSize: 'md',
  bubbleDensity: 'standard',
  enterToSend: true,
  stickerPreviewMode: false,
  stickerBurstMode: false,
  stickerSuggestEnabled: true,
  soundEffectsEnabled: true,
  desktopNotificationsEnabled: true,
};

const AVATAR_PALETTE = [
  { bgColor: '#4F7CAC', textColor: '#FFFFFF' },
  { bgColor: '#5B8E7D', textColor: '#FFFFFF' },
  { bgColor: '#D97757', textColor: '#FFFFFF' },
  { bgColor: '#7C6A9A', textColor: '#FFFFFF' },
  { bgColor: '#C06C84', textColor: '#FFFFFF' },
  { bgColor: '#3E7B86', textColor: '#FFFFFF' },
  { bgColor: '#B5835A', textColor: '#FFFFFF' },
  { bgColor: '#586BA4', textColor: '#FFFFFF' },
];

function fnvPairHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}_${h2.toString(36)}`;
}

/**
 * Deterministically converts any Unicode room passphrase (e.g. "秘密の合言葉")
 * into a DB-safe document ID matching ^[a-zA-Z0-9_-]+$ (<= 64 chars).
 */
export function deriveRoomDocId(roomName: string): string {
  const normalized = roomName.trim().slice(0, MAX_ROOM_NAME_LENGTH) || DEFAULT_ROOM_NAME;
  const asciiSlug = normalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const hashPart = fnvPairHash(normalized);
  return asciiSlug ? `r_${asciiSlug}_${hashPart}` : `r_${hashPart}`;
}

/**
 * Deterministically derives a shared 1-on-1 DM room ID from two user IDs.
 */
export function deriveDmRoomId(userA: string, userB: string): string {
  const sorted = [userA.trim(), userB.trim()].sort();
  return `dm_${fnvPairHash(`${sorted[0]}:${sorted[1]}`)}`;
}

/**
 * Deterministically derives the user's personal LINE-style "Keepメモ" room ID.
 */
export function deriveKeepMemoRoomId(userId: string): string {
  return `keep_${fnvPairHash(userId.trim())}`;
}

export function isKeepMemoRoom(roomId: string, userId: string): boolean {
  if (!roomId || !userId) return false;
  return roomId === deriveKeepMemoRoomId(userId);
}

export function hasRoomParamInSearch(search: string): boolean {
  const params = new URLSearchParams(search);
  const raw = params.get('room');
  return typeof raw === 'string' && raw.trim().length > 0;
}

export function getRoomNameFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const raw = params.get('room');
  if (!raw) return DEFAULT_ROOM_NAME;
  const trimmed = raw.trim().slice(0, MAX_ROOM_NAME_LENGTH);
  return trimmed || DEFAULT_ROOM_NAME;
}

export function getInviteUserIdFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('add');
  if (!raw) return null;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(trimmed) ? trimmed : null;
}

export function buildRoomShareUrl(origin: string, pathname: string, roomName: string): string {
  const normalized = roomName.trim().slice(0, MAX_ROOM_NAME_LENGTH) || DEFAULT_ROOM_NAME;
  const url = new URL(pathname || '/', origin);
  url.searchParams.set('room', normalized);
  return url.toString();
}

export function buildInviteShareUrl(origin: string, pathname: string, userId: string): string {
  const url = new URL(pathname || '/', origin);
  url.searchParams.set('add', userId.trim());
  return url.toString();
}

export function sanitizeNickname(name: string): string {
  return name.trim().slice(0, MAX_NICKNAME_LENGTH);
}

export function sanitizeStatusMessage(status: string): string {
  return status.trim().slice(0, MAX_STATUS_LENGTH);
}

export function sanitizeRoomName(name: string): string {
  return name.trim().slice(0, MAX_ROOM_NAME_LENGTH);
}

export function isValidEntityId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id.trim());
}

export function generateRandomId(prefix: string): string {
  const timePart = Date.now().toString(36);
  const randPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  return `${prefix}_${timePart}_${randPart}`.slice(0, 64);
}

export function getAvatarInfo(name: string, userId: string): {
  initial: string;
  bgColor: string;
  textColor: string;
} {
  const chars = Array.from(name.trim());
  const initial = (chars[0] ?? '?').toUpperCase();
  let sum = 0;
  const seed = userId || name;
  for (let i = 0; i < seed.length; i++) {
    sum = (sum * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const color = AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
  return {
    initial,
    bgColor: color.bgColor,
    textColor: color.textColor,
  };
}

export function formatMessageTime(ms: number): string {
  const date = new Date(ms);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatRoomListTime(ms: number, nowMs: number = Date.now()): string {
  if (!ms) return '';
  if (isSameDay(ms, nowMs)) return formatMessageTime(ms);
  const yesterday = new Date(nowMs);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(ms, yesterday.getTime())) return '昨日';
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatCallDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function formatScheduleTimeLabel(sendAtMs: number, nowMs: number = Date.now()): string {
  if (isSameDay(sendAtMs, nowMs)) {
    return `今日 ${formatMessageTime(sendAtMs)}`;
  }
  const d = new Date(sendAtMs);
  return `${d.getMonth() + 1}/${d.getDate()} ${formatMessageTime(sendAtMs)}`;
}

export function formatRemainingCountdown(expireAtMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.ceil((expireAtMs - nowMs) / 1000);
  if (diffSec <= 0) return 'まもなく消去';
  if (diffSec < 60) return `残り ${diffSec}秒`;
  const diffMin = Math.ceil(diffSec / 60);
  if (diffMin < 60) return `残り ${diffMin}分`;
  const diffHr = Math.ceil(diffMin / 60);
  return `残り ${diffHr}時間`;
}

export function isMessageExpired(
  msg: Pick<ChatMessage, 'ttlSeconds' | 'expireAtMs'>,
  nowMs: number = Date.now()
): boolean {
  return msg.ttlSeconds > 0 && msg.expireAtMs > 0 && nowMs >= msg.expireAtMs;
}

export function isSameDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatDateSeparator(ms: number, nowMs: number = Date.now()): string {
  if (isSameDay(ms, nowMs)) return '今日';
  const yesterday = new Date(nowMs);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(ms, yesterday.getTime())) return '昨日';

  const d = new Date(ms);
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const w = weekdays[d.getDay()];
  const nowYear = new Date(nowMs).getFullYear();
  return y === nowYear ? `${m}月${day}日 (${w})` : `${y}年${m}月${day}日 (${w})`;
}

export function getMessagePreviewText(
  msg: Pick<ChatMessage, 'type' | 'text' | 'stickerId'>
): string {
  if (msg.type === 'image') return '画像を送信しました';
  if (msg.type === 'video') return '動画を送信しました';
  if (msg.type === 'sticker') return 'スタンプを送信しました';
  if (msg.type === 'voice') return '音声メッセージを送信しました';
  return msg.text.replace(/\s+/g, ' ').trim().slice(0, 100);
}

const URL_MATCH_REGEX = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gi;
const TRAILING_PUNCT_REGEX = /[.,!?;:)\]]+$/;

function cleanExtractedUrl(raw: string): string {
  return raw.replace(TRAILING_PUNCT_REGEX, '');
}

export function extractUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(URL_MATCH_REGEX) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const cleaned = cleanExtractedUrl(m);
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const href = parsed.toString();
      if (!seen.has(href)) {
        seen.add(href);
        result.push(href);
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return result;
}

export function splitTextWithUrls(
  text: string
): Array<{ type: 'text' | 'url'; value: string }> {
  if (!text) return [];
  const parts: Array<{ type: 'text' | 'url'; value: string }> = [];
  let lastIndex = 0;
  const regex = new RegExp(URL_MATCH_REGEX.source, 'gi');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const rawUrl = match[0];
    const cleanUrl = cleanExtractedUrl(rawUrl);
    const trailing = rawUrl.slice(cleanUrl.length);

    let isValid = false;
    try {
      const parsed = new URL(cleanUrl);
      isValid = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      isValid = false;
    }

    if (!isValid) {
      continue;
    }

    if (start > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, start) });
    }
    parts.push({ type: 'url', value: cleanUrl });
    if (trailing) {
      parts.push({ type: 'text', value: trailing });
    }
    lastIndex = start + rawUrl.length;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return parts;
}

export function parseLinkCardInfo(url: string): LinkCardInfo | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const hostname = parsed.hostname.replace(/^www\./, '');
    const rawPath = decodeURIComponent(parsed.pathname + parsed.search);
    const displayPath = rawPath === '/' ? hostname : `${hostname}${rawPath}`.slice(0, 68);
    const pathSlug = parsed.pathname
      .split('/')
      .filter(Boolean)
      .pop();
    const titleHint = pathSlug
      ? decodeURIComponent(pathSlug).replace(/[-_]+/g, ' ').slice(0, 48)
      : hostname;

    return {
      url: parsed.toString(),
      hostname,
      displayPath,
      titleHint,
    };
  } catch {
    return null;
  }
}

export function aggregateReactions(
  reactions: Record<string, string>
): Array<{ emoji: string; count: number; userIds: string[] }> {
  const grouped = new Map<string, string[]>();
  for (const [uid, emoji] of Object.entries(reactions || {})) {
    if (!emoji) continue;
    const list = grouped.get(emoji) ?? [];
    list.push(uid);
    grouped.set(emoji, list);
  }
  return Array.from(grouped.entries()).map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    userIds,
  }));
}

export function toggleReactionMap(
  current: Record<string, string>,
  userId: string,
  emoji: string
): Record<string, string> {
  const next = { ...(current || {}) };
  if (next[userId] === emoji) {
    delete next[userId];
  } else {
    next[userId] = emoji;
  }
  return next;
}

export function getUnreadIncomingMessageIds(
  messages: Pick<ChatMessage, 'id' | 'senderId' | 'readBy'>[],
  myUserId: string,
  stealthMode: boolean
): string[] {
  if (stealthMode || !myUserId) return [];
  return messages
    .filter(
      (msg) =>
        msg.senderId !== myUserId &&
        !msg.readBy.includes(myUserId) &&
        msg.readBy.length < MAX_READ_BY_COUNT
    )
    .map((msg) => msg.id);
}

export function getReadCountForOwnMessage(
  message: Pick<ChatMessage, 'senderId' | 'readBy'>,
  myUserId: string
): number {
  if (message.senderId !== myUserId) return 0;
  return message.readBy.filter((id) => id !== myUserId).length;
}

export function validateOutgoingText(text: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = text.trim();
  if (!trimmed) {
    return { valid: false, trimmed: '', error: 'メッセージを入力してください' };
  }
  if (trimmed.length > MAX_MESSAGE_TEXT_LENGTH) {
    return {
      valid: false,
      trimmed: trimmed.slice(0, MAX_MESSAGE_TEXT_LENGTH),
      error: `メッセージは${MAX_MESSAGE_TEXT_LENGTH}文字以内で入力してください`,
    };
  }
  return { valid: true, trimmed };
}

export function isRoomUnread(
  room: Pick<RoomSummary, 'lastMessageAtMs' | 'lastSenderId'>,
  myUserId: string,
  lastReadMs: number
): boolean {
  if (!room.lastMessageAtMs || !room.lastSenderId) return false;
  if (room.lastSenderId === myUserId) return false;
  return room.lastMessageAtMs > lastReadMs;
}

export function sortRoomsWithPinned<
  T extends Pick<RoomSummary, 'isPinned' | 'lastMessageAtMs'>
>(rooms: T[]): T[] {
  return [...rooms].sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return b.lastMessageAtMs - a.lastMessageAtMs;
  });
}

export function filterRooms<
  T extends Pick<RoomSummary, 'name' | 'lastMessageText' | 'lastMessageAtMs' | 'lastSenderId' | 'isPinned'>
>(
  rooms: T[],
  query: string,
  unreadOnly: boolean,
  myUserId: string,
  roomReadMap: Record<string, number>,
  getRoomId: (room: T) => string
): T[] {
  const q = query.trim().toLowerCase();
  const filtered = rooms.filter((r) => {
    if (unreadOnly) {
      const lastReadMs = roomReadMap[getRoomId(r)] ?? 0;
      if (!isRoomUnread(r, myUserId, lastReadMs)) return false;
    }
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.lastMessageText.toLowerCase().includes(q)
    );
  });
  return sortRoomsWithPinned(filtered);
}

export function sanitizeOwnerTitle(title: string): string {
  return title.trim().slice(0, 24);
}

export function isValidOwnerStyle(style: unknown): style is OwnerStyleId {
  return (
    style === 'gold_crown' ||
    style === 'royal_aurora' ||
    style === 'emerald_legend' ||
    style === 'crimson_emperor'
  );
}

export function loadStoredUserProfile(): ChatUserProfile | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChatUserProfile>;
    if (
      typeof parsed.userId === 'string' &&
      isValidEntityId(parsed.userId) &&
      typeof parsed.nickname === 'string' &&
      parsed.nickname.trim().length > 0
    ) {
      const effectiveOwner = isEffectiveOwner(parsed.isOwner, parsed.ownerEpoch);
      const profile: ChatUserProfile = {
        userId: parsed.userId,
        nickname: sanitizeNickname(parsed.nickname),
        statusMessage:
          typeof parsed.statusMessage === 'string'
            ? sanitizeStatusMessage(parsed.statusMessage)
            : '',
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : '',
        isOwner: effectiveOwner,
        isVip: Boolean(parsed.isVip),
        ownerStyle: isValidOwnerStyle(parsed.ownerStyle) ? parsed.ownerStyle : DEFAULT_OWNER_STYLE,
        ownerTitle:
          typeof parsed.ownerTitle === 'string' && parsed.ownerTitle.trim()
            ? sanitizeOwnerTitle(parsed.ownerTitle)
            : DEFAULT_OWNER_TITLE,
        ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
      };
      if (parsed.isOwner === true && !effectiveOwner) {
        try {
          window.localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
        } catch {
          // Ignore storage quota errors
        }
      }
      return profile;
    }
    return null;
  } catch {
    return null;
  }
}

export function loadRecentAccounts(): RecentAccount[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_RECENT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list: RecentAccount[] = [];
    let needsCleanupWrite = false;
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.userId === 'string' &&
        isValidEntityId(item.userId) &&
        typeof item.nickname === 'string' &&
        item.nickname.trim().length > 0
      ) {
        const effectiveOwner = isEffectiveOwner(item.isOwner, item.ownerEpoch);
        if (item.isOwner === true && !effectiveOwner) {
          needsCleanupWrite = true;
        }
        list.push({
          userId: item.userId,
          nickname: sanitizeNickname(item.nickname),
          avatarUrl: typeof item.avatarUrl === 'string' ? item.avatarUrl : '',
          lastUsedAtMs:
            typeof item.lastUsedAtMs === 'number' && Number.isFinite(item.lastUsedAtMs)
              ? item.lastUsedAtMs
              : 0,
          isOwner: effectiveOwner,
          isVip: Boolean(item.isVip),
          ownerStyle: isValidOwnerStyle(item.ownerStyle) ? item.ownerStyle : DEFAULT_OWNER_STYLE,
          ownerTitle:
            typeof item.ownerTitle === 'string' && item.ownerTitle.trim()
              ? sanitizeOwnerTitle(item.ownerTitle)
              : DEFAULT_OWNER_TITLE,
          ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
        });
      }
    }
    const sorted = list.sort((a, b) => b.lastUsedAtMs - a.lastUsedAtMs).slice(0, 8);
    if (needsCleanupWrite) {
      try {
        window.localStorage.setItem(STORAGE_RECENT_ACCOUNTS_KEY, JSON.stringify(sorted));
      } catch {
        // Ignore storage quota errors
      }
    }
    return sorted;
  } catch {
    return [];
  }
}

export function saveRecentAccount(profile: ChatUserProfile): RecentAccount[] {
  const existing = loadRecentAccounts().filter((acc) => acc.userId !== profile.userId);
  const effectiveOwner = isEffectiveOwner(profile.isOwner, profile.ownerEpoch);
  const entry: RecentAccount = {
    userId: profile.userId,
    nickname: sanitizeNickname(profile.nickname) || 'ゲスト',
    avatarUrl: profile.avatarUrl.slice(0, 180000),
    lastUsedAtMs: Date.now(),
    isOwner: effectiveOwner,
    isVip: Boolean(profile.isVip),
    ownerStyle: isValidOwnerStyle(profile.ownerStyle) ? profile.ownerStyle : DEFAULT_OWNER_STYLE,
    ownerTitle: sanitizeOwnerTitle(profile.ownerTitle || DEFAULT_OWNER_TITLE) || DEFAULT_OWNER_TITLE,
    ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
  };
  const next = [entry, ...existing].slice(0, 8);
  try {
    window.localStorage.setItem(STORAGE_RECENT_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeRecentAccount(userId: string): RecentAccount[] {
  const next = loadRecentAccounts().filter((acc) => acc.userId !== userId);
  try {
    window.localStorage.setItem(STORAGE_RECENT_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function saveUserProfile(
  nickname: string,
  options?: {
    userId?: string;
    statusMessage?: string;
    avatarUrl?: string;
    isOwner?: boolean;
    isVip?: boolean;
    ownerStyle?: OwnerStyleId;
    ownerTitle?: string;
    ownerEpoch?: number;
  }
): ChatUserProfile {
  const cleanName = sanitizeNickname(nickname);
  const existingUserId = options?.userId;
  const userId =
    existingUserId && isValidEntityId(existingUserId)
      ? existingUserId
      : generateRandomId('u');
  const effectiveOwner = isEffectiveOwner(
    options?.isOwner,
    options?.ownerEpoch ?? (options?.isOwner ? CURRENT_OWNER_EPOCH : undefined)
  );
  const profile: ChatUserProfile = {
    userId,
    nickname: cleanName,
    statusMessage:
      options?.statusMessage !== undefined
        ? sanitizeStatusMessage(options.statusMessage)
        : DEFAULT_STATUS_MESSAGE,
    avatarUrl: options?.avatarUrl ?? '',
    isOwner: effectiveOwner,
    isVip: Boolean(options?.isVip),
    ownerStyle: isValidOwnerStyle(options?.ownerStyle) ? options.ownerStyle : DEFAULT_OWNER_STYLE,
    ownerTitle:
      options?.ownerTitle !== undefined
        ? sanitizeOwnerTitle(options.ownerTitle) || DEFAULT_OWNER_TITLE
        : DEFAULT_OWNER_TITLE,
    ownerEpoch: effectiveOwner ? CURRENT_OWNER_EPOCH : undefined,
  };
  try {
    window.localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
    saveRecentAccount(profile);
  } catch {
    // Ignore storage quota errors
  }
  return profile;
}

export function loadStealthMode(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_STEALTH_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveStealthMode(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_STEALTH_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

export function loadRoomReadMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(STORAGE_ROOM_READ_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveRoomReadTimestamp(roomId: string, ms: number): Record<string, number> {
  const map = loadRoomReadMap();
  map[roomId] = Math.max(map[roomId] ?? 0, ms);
  try {
    window.localStorage.setItem(STORAGE_ROOM_READ_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
  return map;
}

export function saveMultipleRoomsReadTimestamp(
  entries: ReadonlyArray<{ roomId: string; ms: number }>
): Record<string, number> {
  const map = loadRoomReadMap();
  for (const entry of entries) {
    if (!entry.roomId) continue;
    map[entry.roomId] = Math.max(map[entry.roomId] ?? 0, entry.ms);
  }
  safeSetItem(STORAGE_ROOM_READ_KEY, JSON.stringify(map));
  return map;
}

export function getWallpaperTheme(id?: ChatWallpaperId | string | null): ChatWallpaperTheme {
  return CHAT_WALLPAPERS.find((w) => w.id === id) ?? CHAT_WALLPAPERS[0];
}

// --- Poll Pure Logic ---

export function parseVoteIndices(raw: string | undefined, optionCount: number): number[] {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set<number>();
  for (const part of raw.split(',')) {
    const idx = Number.parseInt(part.trim(), 10);
    if (Number.isInteger(idx) && idx >= 0 && idx < optionCount) {
      seen.add(idx);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function togglePollVote(
  currentVotes: Record<string, string>,
  userId: string,
  optionIndex: number,
  optionCount: number,
  multiSelect: boolean
): Record<string, string> {
  const next: Record<string, string> = { ...(currentVotes || {}) };
  if (optionIndex < 0 || optionIndex >= optionCount) return next;

  const existing = parseVoteIndices(next[userId], optionCount);
  if (multiSelect) {
    const updated = existing.includes(optionIndex)
      ? existing.filter((i) => i !== optionIndex)
      : [...existing, optionIndex].sort((a, b) => a - b);
    if (updated.length === 0) {
      delete next[userId];
    } else {
      next[userId] = updated.join(',');
    }
  } else {
    if (existing.length === 1 && existing[0] === optionIndex) {
      delete next[userId];
    } else {
      next[userId] = String(optionIndex);
    }
  }
  return next;
}

export function computePollResults(
  poll: Pick<RoomPoll, 'options' | 'votes'>
): {
  totalVoters: number;
  totalVotes: number;
  counts: number[];
  percentages: number[];
  voterIdsByOption: string[][];
} {
  const counts = poll.options.map(() => 0);
  const voterIdsByOption: string[][] = poll.options.map(() => []);
  let totalVoters = 0;
  let totalVotes = 0;

  for (const [uid, raw] of Object.entries(poll.votes || {})) {
    const indices = parseVoteIndices(raw, poll.options.length);
    if (indices.length > 0) {
      totalVoters += 1;
    }
    for (const idx of indices) {
      counts[idx] += 1;
      voterIdsByOption[idx].push(uid);
      totalVotes += 1;
    }
  }

  const denominator = totalVoters > 0 ? totalVoters : 1;
  const percentages = counts.map((c) =>
    totalVoters === 0 ? 0 : Math.round((c / denominator) * 100)
  );

  return { totalVoters, totalVotes, counts, percentages, voterIdsByOption };
}

// --- Note Checklist Pure Logic ---

export function parseChecklistLine(line: string): { checked: boolean; text: string } {
  const trimmed = line.trim();
  if (trimmed.startsWith('[x] ') || trimmed.startsWith('[X] ')) {
    return { checked: true, text: trimmed.slice(4).trim() };
  }
  if (trimmed.startsWith('[ ] ')) {
    return { checked: false, text: trimmed.slice(4).trim() };
  }
  return { checked: false, text: trimmed };
}

export function formatChecklistLine(checked: boolean, text: string): string {
  const clean = text.trim().slice(0, 115);
  return `${checked ? '[x] ' : '[ ] '}${clean}`;
}

export function toggleChecklistLineAtIndex(lines: string[], idx: number): string[] {
  return lines.map((line, i) => {
    if (i !== idx) return line;
    const parsed = parseChecklistLine(line);
    return formatChecklistLine(!parsed.checked, parsed.text);
  });
}

// --- Transcript Export Pure Logic ---

export function formatTranscriptText(
  roomName: string,
  messages: ReadonlyArray<ChatMessage>
): string {
  const header = `=== ${roomName} トーク履歴 ===\n出力日時: ${new Date().toLocaleString('ja-JP')}\n件数: ${messages.length}件\n==============================\n`;
  if (messages.length === 0) {
    return `${header}\n（メッセージはありません）\n`;
  }
  const lines: string[] = [header];
  let lastDateLabel = '';
  for (const m of messages) {
    const dateLabel = formatDateSeparator(m.createdAtMs);
    if (dateLabel !== lastDateLabel) {
      lines.push(`\n--- ${dateLabel} ---`);
      lastDateLabel = dateLabel;
    }
    const timeLabel = formatMessageTime(m.createdAtMs);
    let content = '';
    if (m.type === 'text') content = m.text;
    else if (m.type === 'image') content = '[画像]';
    else if (m.type === 'video') content = '[動画]';
    else if (m.type === 'sticker') content = `[スタンプ: ${m.stickerId}]`;
    else if (m.type === 'voice') content = `[ボイスメッセージ ${formatCallDuration(m.audioDurationSec)}]`;
    lines.push(`[${timeLabel}] ${m.senderName}: ${content}`);
  }
  return `${lines.join('\n')}\n`;
}

// --- Local Convenience Storage Helpers ---

function safeGetItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFavoriteStickers(): string[] {
  try {
    const raw = safeGetItem(STORAGE_FAVORITE_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteSticker(stickerId: string): string[] {
  const current = loadFavoriteStickers();
  const next = current.includes(stickerId)
    ? current.filter((id) => id !== stickerId)
    : [stickerId, ...current].slice(0, 64);
  safeSetItem(STORAGE_FAVORITE_STICKERS_KEY, JSON.stringify(next));
  return next;
}

export function loadRecentStickers(): string[] {
  try {
    const raw = safeGetItem(STORAGE_RECENT_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentSticker(stickerId: string): string[] {
  const current = loadRecentStickers().filter((id) => id !== stickerId);
  const next = [stickerId, ...current].slice(0, 16);
  safeSetItem(STORAGE_RECENT_STICKERS_KEY, JSON.stringify(next));
  return next;
}

export function loadRoomDraft(roomId: string): string {
  try {
    const raw = safeGetItem(STORAGE_ROOM_DRAFTS_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return typeof parsed[roomId] === 'string' ? parsed[roomId] : '';
  } catch {
    return '';
  }
}

export function saveRoomDraft(roomId: string, text: string): void {
  try {
    const raw = safeGetItem(STORAGE_ROOM_DRAFTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    if (text.trim().length === 0) {
      delete parsed[roomId];
    } else {
      parsed[roomId] = text.slice(0, MAX_MESSAGE_TEXT_LENGTH);
    }
    safeSetItem(STORAGE_ROOM_DRAFTS_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage errors
  }
}

export function loadRoomWallpaper(roomId: string): ChatWallpaperId {
  try {
    const raw = safeGetItem(STORAGE_ROOM_WALLPAPERS_KEY);
    if (!raw) return 'line_blue';
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const candidate = parsed[roomId];
    if (
      typeof candidate === 'string' &&
      CHAT_WALLPAPERS.some((w) => w.id === candidate)
    ) {
      return candidate as ChatWallpaperId;
    }
    return 'line_blue';
  } catch {
    return 'line_blue';
  }
}

export function saveRoomWallpaper(roomId: string, wallpaperId: ChatWallpaperId): void {
  try {
    const raw = safeGetItem(STORAGE_ROOM_WALLPAPERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[roomId] = wallpaperId;
    safeSetItem(STORAGE_ROOM_WALLPAPERS_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage errors
  }
}

export function loadMutedRoomIds(): string[] {
  try {
    const raw = safeGetItem(STORAGE_MUTED_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleMutedRoom(roomId: string): string[] {
  const current = loadMutedRoomIds();
  const next = current.includes(roomId)
    ? current.filter((id) => id !== roomId)
    : [...current, roomId].slice(0, 100);
  safeSetItem(STORAGE_MUTED_ROOMS_KEY, JSON.stringify(next));
  return next;
}

export function loadCustomQuickPhrases(): string[] {
  try {
    const raw = safeGetItem(STORAGE_QUICK_PHRASES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveCustomQuickPhrase(phrase: string): string[] {
  const clean = phrase.trim().slice(0, 100);
  if (!clean) return loadCustomQuickPhrases();
  const current = loadCustomQuickPhrases().filter((p) => p !== clean);
  const next = [clean, ...current].slice(0, 12);
  safeSetItem(STORAGE_QUICK_PHRASES_KEY, JSON.stringify(next));
  return next;
}

export function deleteCustomQuickPhrase(phrase: string): string[] {
  const next = loadCustomQuickPhrases().filter((p) => p !== phrase);
  safeSetItem(STORAGE_QUICK_PHRASES_KEY, JSON.stringify(next));
  return next;
}

// --- In-Chat Search Navigation & Highlight Pure Helpers ---

export function findMatchingMessageIds(
  messages: ReadonlyArray<Pick<ChatMessage, 'id' | 'text' | 'senderName' | 'type'>>,
  query: string
): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return messages
    .filter(
      (m) =>
        (m.type === 'text' && m.text.toLowerCase().includes(q)) ||
        m.senderName.toLowerCase().includes(q)
    )
    .map((m) => m.id);
}

export function splitTextByHighlight(
  text: string,
  query: string
): Array<{ text: string; highlight: boolean }> {
  const q = query.trim();
  if (!q || !text) return [{ text, highlight: false }];
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const segments: Array<{ text: string; highlight: boolean }> = [];
  let cursor = 0;

  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQ, cursor);
    if (idx === -1) {
      segments.push({ text: text.slice(cursor), highlight: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: text.slice(cursor, idx), highlight: false });
    }
    segments.push({
      text: text.slice(idx, idx + q.length),
      highlight: true,
    });
    cursor = idx + q.length;
  }

  return segments.length > 0 ? segments : [{ text, highlight: false }];
}

// --- LINE-style Chat Preferences, Favorite Friends & Friend Aliases ---

export function loadChatPreferences(): ChatPreferences {
  try {
    const raw = safeGetItem(STORAGE_CHAT_PREFS_KEY);
    if (!raw) return { ...DEFAULT_CHAT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<ChatPreferences>;
    const fontSize: ChatFontSize =
      parsed.fontSize === 'sm' || parsed.fontSize === 'lg' ? parsed.fontSize : 'md';
    const bubbleDensity: ChatBubbleDensity =
      parsed.bubbleDensity === 'compact' ? 'compact' : 'standard';
    return {
      fontSize,
      bubbleDensity,
      enterToSend:
        typeof parsed.enterToSend === 'boolean'
          ? parsed.enterToSend
          : DEFAULT_CHAT_PREFERENCES.enterToSend,
      stickerPreviewMode:
        typeof parsed.stickerPreviewMode === 'boolean'
          ? parsed.stickerPreviewMode
          : DEFAULT_CHAT_PREFERENCES.stickerPreviewMode,
      stickerBurstMode:
        typeof parsed.stickerBurstMode === 'boolean'
          ? parsed.stickerBurstMode
          : DEFAULT_CHAT_PREFERENCES.stickerBurstMode,
      stickerSuggestEnabled:
        typeof parsed.stickerSuggestEnabled === 'boolean'
          ? parsed.stickerSuggestEnabled
          : DEFAULT_CHAT_PREFERENCES.stickerSuggestEnabled,
      soundEffectsEnabled:
        typeof parsed.soundEffectsEnabled === 'boolean'
          ? parsed.soundEffectsEnabled
          : DEFAULT_CHAT_PREFERENCES.soundEffectsEnabled,
      desktopNotificationsEnabled:
        typeof parsed.desktopNotificationsEnabled === 'boolean'
          ? parsed.desktopNotificationsEnabled
          : DEFAULT_CHAT_PREFERENCES.desktopNotificationsEnabled,
    };
  } catch {
    return { ...DEFAULT_CHAT_PREFERENCES };
  }
}

export function saveChatPreferences(prefs: ChatPreferences): ChatPreferences {
  safeSetItem(STORAGE_CHAT_PREFS_KEY, JSON.stringify(prefs));
  return prefs;
}

export function loadFavoriteFriendIds(): string[] {
  try {
    const raw = safeGetItem(STORAGE_FAVORITE_FRIENDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteFriend(friendId: string): string[] {
  const current = loadFavoriteFriendIds();
  const next = current.includes(friendId)
    ? current.filter((id) => id !== friendId)
    : [friendId, ...current].slice(0, 100);
  safeSetItem(STORAGE_FAVORITE_FRIENDS_KEY, JSON.stringify(next));
  return next;
}

export function loadFriendAliases(): Record<string, string> {
  try {
    const raw = safeGetItem(STORAGE_FRIEND_ALIASES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) {
        clean[k] = v.trim().slice(0, MAX_NICKNAME_LENGTH);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveFriendAlias(
  friendId: string,
  alias: string
): Record<string, string> {
  const current = loadFriendAliases();
  const clean = alias.trim().slice(0, MAX_NICKNAME_LENGTH);
  if (!clean) {
    delete current[friendId];
  } else {
    current[friendId] = clean;
  }
  safeSetItem(STORAGE_FRIEND_ALIASES_KEY, JSON.stringify(current));
  return current;
}

export interface NotifyIncomingParams {
  enabled: boolean;
  permission: 'granted' | 'denied' | 'default' | 'unsupported';
  roomId: string;
  activeRoomId: string | null;
  lastSenderId: string;
  myUserId: string;
  lastMessageAtMs: number;
  previousSeenAtMs: number;
  isDocumentHidden: boolean;
  isMuted: boolean;
  isKeepMemo: boolean;
  activeTab?: 'talks' | 'friends' | 'voom' | 'games' | 'settings';
  hasWindowFocus?: boolean;
}

export function isUserActivelyViewingRoom(params: {
  roomId: string;
  activeRoomId: string | null;
  isDocumentHidden: boolean;
  activeTab?: 'talks' | 'friends' | 'voom' | 'games' | 'settings';
  hasWindowFocus?: boolean;
}): boolean {
  if (params.isDocumentHidden) return false;
  if (params.hasWindowFocus === false) return false;
  if (params.activeTab && params.activeTab !== 'talks') return false;
  return params.activeRoomId === params.roomId;
}

export function shouldNotifyIncomingMessage(params: NotifyIncomingParams): boolean {
  if (!params.enabled || params.permission !== 'granted') return false;
  if (!params.lastMessageAtMs || params.lastMessageAtMs <= params.previousSeenAtMs) {
    return false;
  }
  if (!params.lastSenderId || params.lastSenderId === params.myUserId) {
    return false;
  }
  if (params.isMuted || params.isKeepMemo) {
    return false;
  }
  return !isUserActivelyViewingRoom(params);
}

export function shouldTriggerInAppNotification(params: {
  roomId: string;
  activeRoomId: string | null;
  lastSenderId: string;
  myUserId: string;
  lastMessageAtMs: number;
  previousSeenAtMs: number;
  isMuted: boolean;
  isKeepMemo: boolean;
  activeTab?: 'talks' | 'friends' | 'voom' | 'games' | 'settings';
  hasWindowFocus?: boolean;
  isDocumentHidden?: boolean;
}): boolean {
  if (!params.lastMessageAtMs || params.lastMessageAtMs <= params.previousSeenAtMs) {
    return false;
  }
  if (!params.lastSenderId || params.lastSenderId === params.myUserId) {
    return false;
  }
  if (params.isMuted || params.isKeepMemo) {
    return false;
  }
  return !isUserActivelyViewingRoom({
    roomId: params.roomId,
    activeRoomId: params.activeRoomId,
    isDocumentHidden: Boolean(params.isDocumentHidden),
    activeTab: params.activeTab,
    hasWindowFocus: params.hasWindowFocus,
  });
}

// --- Per-Room Unread Message Counts & First Unread Divider ---

export function countUnreadMessagesInRoom(
  messages: ReadonlyArray<Pick<ChatMessage, 'senderId' | 'createdAtMs'>>,
  myUserId: string,
  lastReadMs: number
): number {
  if (!myUserId) return 0;
  let count = 0;
  for (const m of messages) {
    if (m.senderId !== myUserId && m.createdAtMs > lastReadMs) {
      count += 1;
    }
  }
  return count;
}

export function findFirstUnreadMessageId(
  messages: ReadonlyArray<Pick<ChatMessage, 'id' | 'senderId' | 'createdAtMs'>>,
  myUserId: string,
  lastReadMs: number
): string | null {
  if (!myUserId || lastReadMs <= 0) return null;
  for (const m of messages) {
    if (m.senderId !== myUserId && m.createdAtMs > lastReadMs) {
      return m.id;
    }
  }
  return null;
}

export function computeTotalUnreadCount(
  rooms: ReadonlyArray<Pick<RoomSummary, 'roomId' | 'lastMessageAtMs' | 'lastSenderId'>>,
  myUserId: string,
  roomReadMap: Record<string, number>,
  unreadCountsByRoom: Record<string, number>
): number {
  if (!myUserId) return 0;
  let total = 0;
  for (const room of rooms) {
    const lastReadMs = roomReadMap[room.roomId] ?? 0;
    if (!isRoomUnread(room, myUserId, lastReadMs)) continue;
    const exactCount = unreadCountsByRoom[room.roomId];
    total += typeof exactCount === 'number' && exactCount > 0 ? exactCount : 1;
  }
  return total;
}

// --- Puter.js AI Friend & Pure Message Formatting Helpers ---

export const AI_FRIEND_USER_ID = 'gemini_ai_bot';

export const AI_FRIEND_PROFILE: ChatUserProfile = {
  userId: AI_FRIEND_USER_ID,
  nickname: 'AIフレンド',
  statusMessage: 'APIキー不要・いつでも雑談や相談OK ✨',
  avatarUrl: '',
};

export const AI_SYSTEM_PROMPT =
  'あなたは親しい友人です。LINEのメッセージのように、1〜3文程度の短く自然な日本語で返信・提案してください';

export interface PuterChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function buildPuterChatMessages(
  history: ReadonlyArray<{ role: 'user' | 'assistant' | 'model'; text: string }>,
  latestUserText: string,
  systemPrompt: string = AI_SYSTEM_PROMPT
): PuterChatMessage[] {
  const result: PuterChatMessage[] = [{ role: 'system', content: systemPrompt }];
  const trimmedHistory = history.slice(-24);
  for (const item of trimmedHistory) {
    const cleanContent = item.text.trim();
    if (!cleanContent) continue;
    result.push({
      role: item.role === 'user' ? 'user' : 'assistant',
      content: cleanContent,
    });
  }
  const cleanLatest = latestUserText.trim();
  if (cleanLatest) {
    const last = result[result.length - 1];
    if (!(last && last.role === 'user' && last.content === cleanLatest)) {
      result.push({ role: 'user', content: cleanLatest });
    }
  }
  return result;
}

export function extractPuterResponseText(response: unknown): string {
  if (response && typeof response === 'object') {
    const msg = (response as { message?: { content?: unknown } }).message;
    const content = msg?.content;
    if (typeof content === 'string') {
      return content.trim();
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part === 'object' && 'text' in part) {
            return String((part as { text?: unknown }).text ?? '');
          }
          return '';
        })
        .join('')
        .trim();
      if (joined) return joined;
    }
    if (content !== undefined && content !== null) {
      return String(content).trim();
    }
  }
  if (typeof response === 'string') {
    return response.trim();
  }
  return String(response ?? '').trim();
}

export function parseSmartReplySuggestions(rawText: string): string[] {
  const fallback = ['了解です！', 'いいね！ありがとう', 'なるほど、そうなんだ！'];
  const trimmed = (rawText || '').trim();
  if (!trimmed) return fallback;

  const jsonMatch = trimmed.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed)) {
        const clean = parsed
          .map((item) => String(item ?? '').trim())
          .filter((s) => s.length > 0)
          .slice(0, 3);
        if (clean.length > 0) return clean;
      }
    } catch {
      // Fall through to line parsing
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•・]|\d+[.)．])\s*/, '').replace(/^["「]|["」]$/g, '').trim())
    .filter((line) => line.length > 0 && line.length <= 80)
    .slice(0, 3);

  return lines.length > 0 ? lines : fallback;
}

// --- Owner Authentication (Salted SHA-256), Preferences & u_... Directory ---

const OWNER_PASSWORD_SALT = 'line_webchat_owner_salt_2026:';
const OWNER_PASSWORD_SHA256 =
  'a0ff8539af3b1678063f2a18a7cd2e7992a00106263221a59d041d75bb67bb3e';

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((val) => val.toString(16).padStart(8, '0'))
    .join('');
}

export function verifyOwnerPassword(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const digest = sha256Hex(`${OWNER_PASSWORD_SALT}${trimmed}`);
  if (digest.length !== OWNER_PASSWORD_SHA256.length) return false;
  let diff = 0;
  for (let i = 0; i < digest.length; i++) {
    diff |= digest.charCodeAt(i) ^ OWNER_PASSWORD_SHA256.charCodeAt(i);
  }
  return diff === 0;
}

const VIP_PASSWORD_SALT = 'line_webchat_vip_salt_2026:';
const VIP_PASSWORD_SHA256 =
  '48d47e500ad64d44f026542a60ae08af15d03cd1267992a6b3485457037c4bb4';

export function verifyVipPassword(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const digest = sha256Hex(`${VIP_PASSWORD_SALT}${trimmed}`);
  if (digest.length !== VIP_PASSWORD_SHA256.length) return false;
  let diff = 0;
  for (let i = 0; i < digest.length; i++) {
    diff |= digest.charCodeAt(i) ^ VIP_PASSWORD_SHA256.charCodeAt(i);
  }
  return diff === 0;
}

export const USER_AUTH_NOTE_ROOM_ID = '__sys_auth_pw__';
const USER_AUTH_SALT = 'linelike_user_pw_v1:';
export const MIN_USER_PASSWORD_LENGTH = 4;
export const MAX_USER_PASSWORD_LENGTH = 64;

export function deriveAuthPasswordNoteId(userId: string): string {
  return `auth_pw_${userId.trim()}`;
}

export function hashUserLoginPassword(userId: string, password: string): string {
  const cleanId = userId.trim();
  const cleanPw = password.trim();
  if (!cleanId || !cleanPw) return '';
  return sha256Hex(`${USER_AUTH_SALT}${cleanId}:${cleanPw}`);
}

export function verifyUserLoginPasswordHash(
  userId: string,
  candidatePassword: string,
  storedHash: string
): boolean {
  const cleanStored = storedHash.trim();
  if (!cleanStored) {
    // No password configured on account -> u_ ID alone is sufficient
    return true;
  }
  const cleanPw = candidatePassword.trim();
  if (!cleanPw) return false;
  const digest = hashUserLoginPassword(userId, cleanPw);
  if (digest.length !== cleanStored.length) return false;
  let diff = 0;
  for (let i = 0; i < digest.length; i++) {
    diff |= digest.charCodeAt(i) ^ cleanStored.charCodeAt(i);
  }
  return diff === 0;
}

export function validateNewLoginPassword(rawPassword: string): string | null {
  const clean = rawPassword.trim();
  if (!clean) return null; // Empty means clear / unset password
  if (clean.length < MIN_USER_PASSWORD_LENGTH) {
    return `パスワードは ${MIN_USER_PASSWORD_LENGTH}文字以上で入力してください`;
  }
  if (clean.length > MAX_USER_PASSWORD_LENGTH) {
    return `パスワードは ${MAX_USER_PASSWORD_LENGTH}文字以内で入力してください`;
  }
  return null;
}

export interface VipPreferences {
  isVip: boolean;
  showInlineUserIds: boolean;
  unlockedAtMs: number;
}

export const DEFAULT_VIP_PREFERENCES: VipPreferences = {
  isVip: false,
  showInlineUserIds: true,
  unlockedAtMs: 0,
};

export function loadVipPreferences(): VipPreferences {
  try {
    const raw = safeGetItem(STORAGE_VIP_PREFS_KEY);
    if (!raw) return { ...DEFAULT_VIP_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<VipPreferences>;
    return {
      isVip: parsed.isVip === true,
      showInlineUserIds:
        typeof parsed.showInlineUserIds === 'boolean' ? parsed.showInlineUserIds : true,
      unlockedAtMs:
        typeof parsed.unlockedAtMs === 'number' && Number.isFinite(parsed.unlockedAtMs)
          ? parsed.unlockedAtMs
          : 0,
    };
  } catch {
    return { ...DEFAULT_VIP_PREFERENCES };
  }
}

export function saveVipPreferences(prefs: VipPreferences): VipPreferences {
  const clean: VipPreferences = {
    isVip: Boolean(prefs.isVip),
    showInlineUserIds: Boolean(prefs.showInlineUserIds),
    unlockedAtMs: Number.isFinite(prefs.unlockedAtMs) ? prefs.unlockedAtMs : 0,
  };
  safeSetItem(STORAGE_VIP_PREFS_KEY, JSON.stringify(clean));
  return clean;
}

export interface OwnerPreferences {
  isOwner: boolean;
  ownerEpoch: number;
  ownerStyle: OwnerStyleId;
  ownerTitle: string;
  showInlineUserIds: boolean;
  unlockedAtMs: number;
}

export const DEFAULT_OWNER_PREFERENCES: OwnerPreferences = {
  isOwner: false,
  ownerEpoch: CURRENT_OWNER_EPOCH,
  ownerStyle: DEFAULT_OWNER_STYLE,
  ownerTitle: DEFAULT_OWNER_TITLE,
  showInlineUserIds: true,
  unlockedAtMs: 0,
};

export function loadOwnerPreferences(): OwnerPreferences {
  try {
    const raw = safeGetItem(STORAGE_OWNER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_OWNER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<OwnerPreferences>;
    const effectiveOwner = isEffectiveOwner(parsed.isOwner, parsed.ownerEpoch);
    const result: OwnerPreferences = {
      isOwner: effectiveOwner,
      ownerEpoch: CURRENT_OWNER_EPOCH,
      ownerStyle: isValidOwnerStyle(parsed.ownerStyle) ? parsed.ownerStyle : DEFAULT_OWNER_STYLE,
      ownerTitle:
        typeof parsed.ownerTitle === 'string' && parsed.ownerTitle.trim()
          ? sanitizeOwnerTitle(parsed.ownerTitle)
          : DEFAULT_OWNER_TITLE,
      showInlineUserIds:
        typeof parsed.showInlineUserIds === 'boolean' ? parsed.showInlineUserIds : true,
      unlockedAtMs:
        effectiveOwner &&
        typeof parsed.unlockedAtMs === 'number' &&
        Number.isFinite(parsed.unlockedAtMs)
          ? parsed.unlockedAtMs
          : 0,
    };
    if (parsed.isOwner === true && !effectiveOwner) {
      // Wipe pre-epoch Owner registration immediately
      safeSetItem(STORAGE_OWNER_PREFS_KEY, JSON.stringify(result));
    }
    return result;
  } catch {
    return { ...DEFAULT_OWNER_PREFERENCES };
  }
}

export function saveOwnerPreferences(prefs: OwnerPreferences): OwnerPreferences {
  const effectiveOwner = isEffectiveOwner(
    prefs.isOwner,
    prefs.ownerEpoch ?? (prefs.isOwner ? CURRENT_OWNER_EPOCH : undefined)
  );
  const clean: OwnerPreferences = {
    isOwner: effectiveOwner,
    ownerEpoch: CURRENT_OWNER_EPOCH,
    ownerStyle: isValidOwnerStyle(prefs.ownerStyle) ? prefs.ownerStyle : DEFAULT_OWNER_STYLE,
    ownerTitle: sanitizeOwnerTitle(prefs.ownerTitle) || DEFAULT_OWNER_TITLE,
    showInlineUserIds: Boolean(prefs.showInlineUserIds),
    unlockedAtMs: effectiveOwner && Number.isFinite(prefs.unlockedAtMs) ? prefs.unlockedAtMs : 0,
  };
  safeSetItem(STORAGE_OWNER_PREFS_KEY, JSON.stringify(clean));
  return clean;
}

export interface RoomPresenceEntry {
  userId: string;
  roomId: string;
  nickname: string;
  avatarUrl: string;
  isOwner: boolean;
  isVip?: boolean;
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  ownerEpoch?: number;
  lastActiveAtMs: number;
}

export const ROOM_PRESENCE_ONLINE_WINDOW_MS = 90_000;

export function isPresenceOnline(
  entry: Pick<RoomPresenceEntry, 'lastActiveAtMs'>,
  nowMs: number = Date.now()
): boolean {
  return entry.lastActiveAtMs > 0 && nowMs - entry.lastActiveAtMs <= ROOM_PRESENCE_ONLINE_WINDOW_MS;
}

export interface DiscoveredUserEntry {
  userId: string;
  nickname: string;
  avatarUrl: string;
  statusMessage: string;
  source: 'self' | 'friend' | 'room' | 'message' | 'recent' | 'ai' | 'presence' | 'directory';
  isOwner: boolean;
  isVip: boolean;
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  roomIds: string[];
  lastSeenAtMs: number;
  isOnlineInRoom?: boolean;
}

export function collectDiscoveredUsers(params: {
  selfProfile: ChatUserProfile;
  friends: ReadonlyArray<FriendEntry>;
  rooms: ReadonlyArray<RoomSummary>;
  recentAccounts: ReadonlyArray<RecentAccount>;
  activeRoomMessages?: ReadonlyArray<ChatMessage>;
  fetchedProfiles?: Record<string, ChatUserProfile>;
  roomPresence?: ReadonlyArray<RoomPresenceEntry>;
  allUsers?: ReadonlyArray<ChatUserProfile>;
  nowMs?: number;
}): DiscoveredUserEntry[] {
  const {
    selfProfile,
    friends,
    rooms,
    recentAccounts,
    activeRoomMessages = [],
    fetchedProfiles = {},
    roomPresence = [],
    allUsers = [],
    nowMs = Date.now(),
  } = params;
  const map = new Map<string, DiscoveredUserEntry>();

  const upsert = (entry: {
    userId: string;
    nickname?: string;
    avatarUrl?: string;
    statusMessage?: string;
    source: DiscoveredUserEntry['source'];
    isOwner?: boolean;
    isVip?: boolean;
    ownerStyle?: OwnerStyleId;
    ownerTitle?: string;
    roomId?: string;
    lastSeenAtMs?: number;
    isOnlineInRoom?: boolean;
  }) => {
    const uid = entry.userId?.trim();
    if (!uid || !isValidEntityId(uid)) return;
    const prev = map.get(uid);
    const nextRoomIds = prev ? [...prev.roomIds] : [];
    if (entry.roomId && !nextRoomIds.includes(entry.roomId)) {
      nextRoomIds.push(entry.roomId);
    }
    const resolvedSource: DiscoveredUserEntry['source'] =
      prev?.source === 'self'
        ? 'self'
        : prev?.source === 'friend'
          ? 'friend'
          : entry.source === 'friend'
            ? 'friend'
            : prev?.source ?? entry.source;
    map.set(uid, {
      userId: uid,
      nickname: entry.nickname || prev?.nickname || (uid === AI_FRIEND_USER_ID ? AI_FRIEND_PROFILE.nickname : uid),
      avatarUrl: entry.avatarUrl ?? prev?.avatarUrl ?? '',
      statusMessage: entry.statusMessage ?? prev?.statusMessage ?? '',
      source: resolvedSource,
      isOwner: Boolean(entry.isOwner || prev?.isOwner),
      isVip: Boolean(entry.isVip || prev?.isVip),
      ownerStyle: entry.ownerStyle ?? prev?.ownerStyle,
      ownerTitle: entry.ownerTitle ?? prev?.ownerTitle,
      roomIds: nextRoomIds,
      lastSeenAtMs: Math.max(prev?.lastSeenAtMs ?? 0, entry.lastSeenAtMs ?? 0),
      isOnlineInRoom: Boolean(entry.isOnlineInRoom || prev?.isOnlineInRoom),
    });
  };

  upsert({
    userId: selfProfile.userId,
    nickname: selfProfile.nickname,
    avatarUrl: selfProfile.avatarUrl,
    statusMessage: selfProfile.statusMessage,
    source: 'self',
    isOwner: isEffectiveOwner(selfProfile.isOwner, selfProfile.ownerEpoch),
    isVip: Boolean(selfProfile.isVip),
    ownerStyle: selfProfile.ownerStyle,
    ownerTitle: selfProfile.ownerTitle,
    lastSeenAtMs: nowMs,
  });

  for (const p of roomPresence) {
    upsert({
      userId: p.userId,
      nickname: p.nickname,
      avatarUrl: p.avatarUrl,
      source: 'presence',
      isOwner: isEffectiveOwner(p.isOwner, p.ownerEpoch),
      isVip: Boolean(p.isVip),
      ownerStyle: p.ownerStyle,
      ownerTitle: p.ownerTitle,
      roomId: p.roomId,
      lastSeenAtMs: p.lastActiveAtMs,
      isOnlineInRoom: isPresenceOnline(p, nowMs),
    });
  }

  for (const f of friends) {
    upsert({
      userId: f.friendId,
      nickname: f.nickname,
      avatarUrl: f.avatarUrl,
      statusMessage: f.statusMessage,
      source: 'friend',
      isOwner: isEffectiveOwner(f.isOwner, f.ownerEpoch),
      isVip: Boolean(f.isVip),
      ownerStyle: f.ownerStyle,
      ownerTitle: f.ownerTitle,
      roomId: f.roomId,
      lastSeenAtMs: f.addedAtMs,
    });
  }

  for (const u of allUsers) {
    if (!u || !u.userId) continue;
    upsert({
      userId: u.userId,
      nickname: u.nickname,
      avatarUrl: u.avatarUrl,
      statusMessage: u.statusMessage,
      source: u.userId === AI_FRIEND_USER_ID ? 'ai' : 'directory',
      isOwner: isEffectiveOwner(u.isOwner, u.ownerEpoch),
      isVip: Boolean(u.isVip),
      ownerStyle: u.ownerStyle,
      ownerTitle: u.ownerTitle,
      lastSeenAtMs: u.updatedAtMs ?? 0,
    });
  }

  for (const r of rooms) {
    for (const memberId of r.memberIds) {
      upsert({
        userId: memberId,
        source: memberId === AI_FRIEND_USER_ID ? 'ai' : 'room',
        roomId: r.roomId,
        lastSeenAtMs: r.lastMessageAtMs,
      });
    }
    if (r.lastSenderId) {
      upsert({
        userId: r.lastSenderId,
        source: r.lastSenderId === AI_FRIEND_USER_ID ? 'ai' : 'room',
        roomId: r.roomId,
        lastSeenAtMs: r.lastMessageAtMs,
      });
    }
  }

  for (const acc of recentAccounts) {
    upsert({
      userId: acc.userId,
      nickname: acc.nickname,
      avatarUrl: acc.avatarUrl,
      source: 'recent',
      isOwner: isEffectiveOwner(acc.isOwner, acc.ownerEpoch),
      isVip: Boolean(acc.isVip),
      ownerStyle: acc.ownerStyle,
      ownerTitle: acc.ownerTitle,
      lastSeenAtMs: acc.lastUsedAtMs,
    });
  }

  for (const m of activeRoomMessages) {
    upsert({
      userId: m.senderId,
      nickname: m.senderName,
      avatarUrl: m.senderAvatarUrl,
      source: m.senderId === AI_FRIEND_USER_ID ? 'ai' : 'message',
      isOwner: isEffectiveOwner(m.senderIsOwner, m.senderOwnerEpoch),
      isVip: Boolean(m.senderIsVip),
      ownerStyle: m.senderOwnerStyle,
      ownerTitle: m.senderOwnerTitle,
      roomId: m.roomId,
      lastSeenAtMs: m.createdAtMs,
    });
    for (const readerId of m.readBy) {
      upsert({
        userId: readerId,
        source: 'message',
        roomId: m.roomId,
        lastSeenAtMs: m.updatedAtMs,
      });
    }
  }

  for (const profile of Object.values(fetchedProfiles)) {
    if (!profile) continue;
    upsert({
      userId: profile.userId,
      nickname: profile.nickname,
      avatarUrl: profile.avatarUrl,
      statusMessage: profile.statusMessage,
      source: profile.userId === AI_FRIEND_USER_ID ? 'ai' : 'directory',
      isOwner: isEffectiveOwner(profile.isOwner, profile.ownerEpoch),
      isVip: Boolean(profile.isVip),
      ownerStyle: profile.ownerStyle,
      ownerTitle: profile.ownerTitle,
      lastSeenAtMs: profile.updatedAtMs ?? 0,
    });
  }

  const priority = (u: DiscoveredUserEntry): number => {
    if (u.userId === selfProfile.userId) return 0;
    if (u.isOnlineInRoom) return 1;
    if (u.isOwner) return 2;
    if (u.isVip) return 3;
    if (u.source === 'friend') return 4;
    if (u.userId.startsWith('u_')) return 5;
    return 6;
  };

  return Array.from(map.values()).sort(
    (a, b) => priority(a) - priority(b) || b.lastSeenAtMs - a.lastSeenAtMs || a.userId.localeCompare(b.userId)
  );
}

export type DirectoryRoleFilter = 'all' | 'online' | 'owner' | 'vip' | 'not_friend';

export function filterDirectoryUsers(params: {
  users: ReadonlyArray<DiscoveredUserEntry>;
  query: string;
  roleFilter: DirectoryRoleFilter;
  friendIds: ReadonlySet<string> | ReadonlyArray<string>;
  canViewUserIds: boolean;
}): DiscoveredUserEntry[] {
  const { users, query, roleFilter, friendIds, canViewUserIds } = params;
  const friendSet = friendIds instanceof Set ? friendIds : new Set(friendIds);
  const q = query.trim().toLowerCase();

  return users.filter((u) => {
    if (roleFilter === 'online' && !u.isOnlineInRoom) return false;
    if (roleFilter === 'owner' && !u.isOwner) return false;
    if (roleFilter === 'vip' && (!u.isVip || u.isOwner)) return false;
    if (roleFilter === 'not_friend' && friendSet.has(u.userId)) return false;

    if (!q) return true;
    const matchName = u.nickname.toLowerCase().includes(q);
    const matchStatus = u.statusMessage.toLowerCase().includes(q);
    const matchId = canViewUserIds && u.userId.toLowerCase().includes(q);
    return matchName || matchStatus || matchId;
  });
}

export function formatRelativeActiveTime(ms: number, nowMs: number = Date.now()): string {
  if (!ms || ms <= 0) return '登録済み';
  const diff = Math.max(0, nowMs - ms);
  if (diff <= ROOM_PRESENCE_ONLINE_WINDOW_MS) return 'オンライン';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}分前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}時間前`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}日前`;
  return formatRoomListTime(ms, nowMs);
}

// --- Message Edit, Folder Tabs, Bookmarks, Notification Inbox & AI Utilities ---

export function isMessageEdited(msg: Pick<ChatMessage, 'editedAtMs'>): boolean {
  return typeof msg.editedAtMs === 'number' && msg.editedAtMs > 0;
}

export type RoomFolderFilter = 'all' | 'unread' | 'dm' | 'group' | 'pinned';

export function filterRoomsByFolder<
  T extends Pick<RoomSummary, 'type' | 'name' | 'lastMessageText' | 'lastMessageAtMs' | 'lastSenderId' | 'isPinned'>
>(
  rooms: T[],
  query: string,
  folder: RoomFolderFilter,
  myUserId: string,
  roomReadMap: Record<string, number>,
  getRoomId: (room: T) => string
): T[] {
  const q = query.trim().toLowerCase();
  const filtered = rooms.filter((r) => {
    if (folder === 'unread') {
      const lastReadMs = roomReadMap[getRoomId(r)] ?? 0;
      if (!isRoomUnread(r, myUserId, lastReadMs)) return false;
    } else if (folder === 'dm') {
      if (r.type !== 'dm') return false;
    } else if (folder === 'group') {
      if (r.type !== 'group' && r.type !== 'passphrase') return false;
    } else if (folder === 'pinned') {
      if (!r.isPinned) return false;
    }
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.lastMessageText.toLowerCase().includes(q)
    );
  });
  return sortRoomsWithPinned(filtered);
}

export interface BookmarkedMessageItem {
  messageId: string;
  roomId: string;
  roomName: string;
  roomType: 'passphrase' | 'dm' | 'group';
  senderName: string;
  preview: string;
  createdAtMs: number;
  savedAtMs: number;
}

export function loadBookmarkedMessages(userId: string): BookmarkedMessageItem[] {
  if (!userId) return [];
  try {
    const raw = safeGetItem(`${STORAGE_BOOKMARKS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is BookmarkedMessageItem =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.messageId === 'string' &&
              typeof item.roomId === 'string'
          )
      )
      .slice(0, 120);
  } catch {
    return [];
  }
}

export function isMessageBookmarked(
  list: ReadonlyArray<Pick<BookmarkedMessageItem, 'messageId'>>,
  messageId: string
): boolean {
  return list.some((b) => b.messageId === messageId);
}

export function toggleBookmarkMessage(
  userId: string,
  item: Omit<BookmarkedMessageItem, 'savedAtMs'>
): BookmarkedMessageItem[] {
  if (!userId) return [];
  const current = loadBookmarkedMessages(userId);
  const exists = current.some((b) => b.messageId === item.messageId);
  const next = exists
    ? current.filter((b) => b.messageId !== item.messageId)
    : [{ ...item, savedAtMs: Date.now() }, ...current].slice(0, 120);
  safeSetItem(`${STORAGE_BOOKMARKS_PREFIX}${userId}`, JSON.stringify(next));
  return next;
}

export interface AppNotificationItem {
  id: string;
  roomId: string;
  roomName: string;
  roomType: 'passphrase' | 'dm' | 'group';
  senderName: string;
  body: string;
  createdAtMs: number;
  read: boolean;
}

export function loadNotificationHistory(userId: string): AppNotificationItem[] {
  if (!userId) return [];
  try {
    const raw = safeGetItem(`${STORAGE_NOTIF_HISTORY_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AppNotificationItem =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.roomId === 'string'
          )
      )
      .slice(0, 60);
  } catch {
    return [];
  }
}

export function saveNotificationHistory(
  userId: string,
  list: ReadonlyArray<AppNotificationItem>
): AppNotificationItem[] {
  if (!userId) return [];
  const trimmed = list.slice(0, 60);
  safeSetItem(`${STORAGE_NOTIF_HISTORY_PREFIX}${userId}`, JSON.stringify(trimmed));
  return trimmed;
}

export function appendNotificationHistoryItem(
  userId: string,
  item: Omit<AppNotificationItem, 'id' | 'read'>
): AppNotificationItem[] {
  const current = loadNotificationHistory(userId);
  const nextItem: AppNotificationItem = {
    ...item,
    id: generateRandomId('ntf'),
    read: false,
  };
  return saveNotificationHistory(userId, [nextItem, ...current]);
}

export function markAllNotificationsRead(userId: string): AppNotificationItem[] {
  const current = loadNotificationHistory(userId);
  return saveNotificationHistory(
    userId,
    current.map((n) => ({ ...n, read: true }))
  );
}

export type RewriteToneId = 'polite' | 'friendly' | 'concise';
export type TranslateModeId = 'ja' | 'en' | 'explain';

export function buildRoomSummaryPrompt(
  roomName: string,
  messages: ReadonlyArray<Pick<ChatMessage, 'senderName' | 'type' | 'text'>>
): string {
  const recent = messages
    .slice(-30)
    .map((m) => {
      const content =
        m.type === 'text'
          ? m.text
          : m.type === 'image'
            ? '[画像]'
            : m.type === 'video'
              ? '[動画]'
              : m.type === 'sticker'
                ? '[スタンプ]'
                : '[音声メッセージ]';
      return `${m.senderName}: ${content}`;
    })
    .join('\n');

  return `トークルーム「${roomName}」の直近の会話を日本語でわかりやすく要約してください。\n・主な話題\n・決まったことやポイント\n・次にするべきこと（あれば）\nを3〜5行の箇条書きで簡潔にまとめてください。\n\n【会話ログ】\n${recent}`;
}

export function buildTranslatePrompt(text: string, mode: TranslateModeId): string {
  const clean = text.trim().slice(0, 1200);
  if (mode === 'en') {
    return `次の日本語メッセージを自然な英語に翻訳してください。翻訳文のみを返してください。\n\n${clean}`;
  }
  if (mode === 'explain') {
    return `次のメッセージの意味やニュアンスを、親しみやすく分かりやすい日本語で1〜3文で解説してください。\n\n${clean}`;
  }
  return `次のメッセージを自然な日本語に翻訳してください（すでに日本語の場合はより分かりやすく要約・言い換えしてください）。結果のみを簡潔に返してください。\n\n${clean}`;
}

export function buildRewriteDraftPrompt(draft: string, tone: RewriteToneId): string {
  const clean = draft.trim().slice(0, 1000);
  const toneInstruction =
    tone === 'polite'
      ? '目上の人や仕事相手にもそのまま送れる丁寧で礼儀正しい日本語（敬語）'
      : tone === 'friendly'
        ? '親しい友人に送るような温かく柔らかいLINE風の日本語'
        : '要点を絞ってスッキリ短くまとめた分かりやすい日本語';
  return `次の下書きメッセージを「${toneInstruction}」に整えてください。書き換えたメッセージ本文のみを1つ返してください（前置き不要）。\n\n${clean}`;
}

// --- Timed BANs, Room Moderation (Lock / Slow Mode), Custom Stickers & Image Spam Limiter ---

export interface UserBanRecord {
  userId: string;
  bannedUntilMs: number;
  durationLabel: string;
  reason: string;
  bannedBy: string;
  bannedByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export const BAN_DURATION_OPTIONS = [
  { id: '5m', label: '5分間', durationMs: 5 * 60 * 1000 },
  { id: '10m', label: '10分間', durationMs: 10 * 60 * 1000 },
  { id: '1h', label: '1時間', durationMs: 60 * 60 * 1000 },
  { id: '24h', label: '24時間', durationMs: 24 * 60 * 60 * 1000 },
  { id: '7d', label: '7日間', durationMs: 7 * 24 * 60 * 60 * 1000 },
  { id: 'perm', label: '無期限（永久）', durationMs: 0 },
] as const;

export function computeBanUntilMs(durationMs: number, nowMs: number = Date.now()): number {
  return durationMs <= 0 ? 0 : nowMs + durationMs;
}

export function isUserBanActive(
  ban: Pick<UserBanRecord, 'bannedUntilMs'> | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!ban) return false;
  if (ban.bannedUntilMs === 0) return true;
  return ban.bannedUntilMs > nowMs;
}

export function formatBanRemaining(
  ban: Pick<UserBanRecord, 'bannedUntilMs'> | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!ban) return '';
  if (ban.bannedUntilMs === 0) return '無期限（永久）';
  const diffMs = ban.bannedUntilMs - nowMs;
  if (diffMs <= 0) return '解除済み';
  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) return `残り ${totalSec}秒`;
  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 60) {
    return remSec > 0 ? `残り ${totalMin}分${remSec}秒` : `残り ${totalMin}分`;
  }
  const totalHr = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHr < 24) {
    return remMin > 0 ? `残り ${totalHr}時間${remMin}分` : `残り ${totalHr}時間`;
  }
  const days = Math.floor(totalHr / 24);
  const remHr = totalHr % 24;
  return remHr > 0 ? `残り ${days}日${remHr}時間` : `残り ${days}日`;
}

export const SLOW_MODE_OPTIONS = [
  { seconds: 0, label: 'オフ' },
  { seconds: 5, label: '5秒間隔' },
  { seconds: 15, label: '15秒間隔' },
  { seconds: 30, label: '30秒間隔' },
  { seconds: 60, label: '1分間隔' },
] as const;

export function evaluateSlowModeRemainingSec(params: {
  slowModeSec?: number;
  isOwner?: boolean;
  lastSentAtMs: number;
  nowMs?: number;
}): number {
  const { slowModeSec = 0, isOwner = false, lastSentAtMs, nowMs = Date.now() } = params;
  if (isOwner || slowModeSec <= 0 || lastSentAtMs <= 0) return 0;
  const unlockAtMs = lastSentAtMs + slowModeSec * 1000;
  if (nowMs >= unlockAtMs) return 0;
  return Math.max(1, Math.ceil((unlockAtMs - nowMs) / 1000));
}

export interface CustomStickerEntry {
  stickerId: string;
  label: string;
  keywords: string[];
  imageUrl: string;
  creatorId: string;
  creatorName: string;
  createdAtMs: number;
}

export function sanitizeCustomStickerLabel(raw: string): string {
  return raw.trim().slice(0, 32);
}

export function parseCustomStickerKeywords(raw: string, label?: string): string[] {
  const tokens = raw
    .split(/[\s,、#]+/)
    .map((t) => t.trim().slice(0, 24))
    .filter((t) => t.length > 0);
  const combined = label && sanitizeCustomStickerLabel(label)
    ? [sanitizeCustomStickerLabel(label).slice(0, 24), ...tokens]
    : tokens;
  const unique: string[] = [];
  for (const item of combined) {
    if (!unique.includes(item)) {
      unique.push(item);
      if (unique.length >= 8) break;
    }
  }
  return unique;
}

export interface ImageRateEvaluation {
  status: 'ok' | 'warning' | 'cooldown';
  countLast60s: number;
  countLast5m: number;
  cooldownRemainingSec: number;
  message: string;
}

const IMAGE_WINDOW_60S_MS = 60_000;
const IMAGE_WINDOW_5M_MS = 300_000;
const IMAGE_WARN_THRESHOLD_60S = 3;
const IMAGE_LIMIT_THRESHOLD_60S = 6;
const IMAGE_WARN_THRESHOLD_5M = 7;
const IMAGE_LIMIT_THRESHOLD_5M = 12;

export function evaluateImageSendRate(
  timestamps: ReadonlyArray<number>,
  nowMs: number = Date.now()
): ImageRateEvaluation {
  const recent5m = timestamps
    .filter((ts) => Number.isFinite(ts) && ts <= nowMs && nowMs - ts < IMAGE_WINDOW_5M_MS)
    .sort((a, b) => a - b);
  const recent60s = recent5m.filter((ts) => nowMs - ts < IMAGE_WINDOW_60S_MS);
  const countLast60s = recent60s.length;
  const countLast5m = recent5m.length;

  if (countLast60s >= IMAGE_LIMIT_THRESHOLD_60S || countLast5m >= IMAGE_LIMIT_THRESHOLD_5M) {
    const unblockAt60s =
      countLast60s >= IMAGE_LIMIT_THRESHOLD_60S
        ? recent60s[countLast60s - IMAGE_LIMIT_THRESHOLD_60S] + IMAGE_WINDOW_60S_MS
        : 0;
    const unblockAt5m =
      countLast5m >= IMAGE_LIMIT_THRESHOLD_5M
        ? recent5m[countLast5m - IMAGE_LIMIT_THRESHOLD_5M] + IMAGE_WINDOW_5M_MS
        : 0;
    const unblockAt = Math.max(unblockAt60s, unblockAt5m);
    const cooldownRemainingSec = Math.max(5, Math.ceil((unblockAt - nowMs) / 1000));
    return {
      status: 'cooldown',
      countLast60s,
      countLast5m,
      cooldownRemainingSec,
      message: `画像の連続送信が多すぎます（1分間に${countLast60s}枚）。あと約${cooldownRemainingSec}秒待ってから送信してください。`,
    };
  }

  if (countLast60s >= IMAGE_WARN_THRESHOLD_60S || countLast5m >= IMAGE_WARN_THRESHOLD_5M) {
    const remainingBeforeLimit = Math.max(1, IMAGE_LIMIT_THRESHOLD_60S - countLast60s);
    return {
      status: 'warning',
      countLast60s,
      countLast5m,
      cooldownRemainingSec: 0,
      message: `⚠️ 画像を連続で送りすぎています（直近1分に${countLast60s}枚・あと${remainingBeforeLimit}枚で一時送信制限がかかります）。`,
    };
  }

  return {
    status: 'ok',
    countLast60s,
    countLast5m,
    cooldownRemainingSec: 0,
    message: '',
  };
}

export function loadRecentImageSendTimestamps(nowMs: number = Date.now()): number[] {
  try {
    const raw = safeGetItem(STORAGE_IMAGE_SEND_TIMESTAMPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (ts): ts is number =>
        typeof ts === 'number' && Number.isFinite(ts) && ts <= nowMs && nowMs - ts < IMAGE_WINDOW_5M_MS
    );
  } catch {
    return [];
  }
}

export function recordImageSendTimestamp(nowMs: number = Date.now()): number[] {
  const recent = loadRecentImageSendTimestamps(nowMs);
  const next = [...recent, nowMs].slice(-20);
  safeSetItem(STORAGE_IMAGE_SEND_TIMESTAMPS_KEY, JSON.stringify(next));
  return next;
}

// --- Rich Text Formatting, Slash Commands, Roulette & Room Analytics ---

export type FormattedMessageSegment =
  | { kind: 'codeblock'; code: string; lang?: string }
  | { kind: 'inlinecode'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'strike'; value: string }
  | { kind: 'mention'; value: string }
  | { kind: 'url'; value: string }
  | { kind: 'text'; value: string };

const INLINE_FORMAT_REGEX =
  /(`[^`\n]{1,300}`|\*\*[^*\n]{1,300}\*\*|~~[^~\n]{1,300}~~|@[A-Za-z0-9_\-\u3040-\u30FF\u4E00-\u9FFF\u3005\uFF66-\uFF9F]{1,30})/g;

function parseInlineSegmentsFromText(chunk: string): FormattedMessageSegment[] {
  if (!chunk) return [];
  const urlParts = splitTextWithUrls(chunk);
  const result: FormattedMessageSegment[] = [];

  for (const part of urlParts) {
    if (part.type === 'url') {
      result.push({ kind: 'url', value: part.value });
      continue;
    }
    const text = part.value;
    let lastIdx = 0;
    const regex = new RegExp(INLINE_FORMAT_REGEX.source, 'g');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        result.push({ kind: 'text', value: text.slice(lastIdx, match.index) });
      }
      const token = match[0];
      if (token.startsWith('`') && token.endsWith('`') && token.length >= 3) {
        result.push({ kind: 'inlinecode', value: token.slice(1, -1) });
      } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 5) {
        result.push({ kind: 'bold', value: token.slice(2, -2) });
      } else if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 5) {
        result.push({ kind: 'strike', value: token.slice(2, -2) });
      } else if (token.startsWith('@') && token.length >= 2) {
        result.push({ kind: 'mention', value: token });
      } else {
        result.push({ kind: 'text', value: token });
      }
      lastIdx = match.index + token.length;
    }
    if (lastIdx < text.length) {
      result.push({ kind: 'text', value: text.slice(lastIdx) });
    }
  }

  return result;
}

export function parseFormattedMessageSegments(text: string): FormattedMessageSegment[] {
  if (!text) return [];
  const result: FormattedMessageSegment[] = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]{0,20})?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result.push(...parseInlineSegmentsFromText(text.slice(lastIndex, match.index)));
    }
    const code = (match[2] ?? '').replace(/^\n+|\n+$/g, '');
    if (code) {
      result.push({
        kind: 'codeblock',
        lang: match[1]?.trim() || undefined,
        code,
      });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    result.push(...parseInlineSegmentsFromText(text.slice(lastIndex)));
  }

  return result;
}

export interface SlashCommandHint {
  command: string;
  usage: string;
  description: string;
  fillText: string;
}

export const SLASH_COMMAND_HINTS: ReadonlyArray<SlashCommandHint> = [
  { command: '/dice', usage: '/dice [面数]', description: 'サイコロを振る（例: /dice 100）', fillText: '/dice 6' },
  { command: '/coin', usage: '/coin', description: 'コイントス（表 / 裏）', fillText: '/coin' },
  { command: '/omikuji', usage: '/omikuji', description: 'おみくじを引く', fillText: '/omikuji' },
  { command: '/roulette', usage: '/roulette A,B,C', description: '候補からランダム抽選', fillText: '/roulette ラーメン,焼肉,寿司' },
  { command: '/shrug', usage: '/shrug', description: '¯\\_(ツ)_/¯ を送信', fillText: '/shrug' },
];

const OMIKUJI_FORTUNES = [
  '大吉 ✨ — 今日は最高のラッキーデー！',
  '中吉 🌟 — 嬉しいニュースが届きそう！',
  '小吉 🍀 — 穏やかで実りある一日になりそう',
  '吉 😊 — コツコツ進めると良い結果に！',
  '末吉 ☕ — 深呼吸してマイペースにいこう',
] as const;

export function executeSlashCommand(
  input: string,
  randFn: () => number = Math.random
): { handled: boolean; outputText?: string; error?: string } {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return { handled: false };

  const spaceIdx = trimmed.indexOf(' ');
  const cmd = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase();
  const arg = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();
  const r = Math.min(0.999999999, Math.max(0, randFn()));

  if (cmd === '/dice') {
    let sides = 6;
    if (arg) {
      const parsed = Number.parseInt(arg, 10);
      if (!Number.isFinite(parsed) || parsed < 2 || parsed > 1000) {
        return { handled: true, error: '/dice の面数は 2〜1000 の数字で指定してください' };
      }
      sides = parsed;
    }
    const rolled = Math.floor(r * sides) + 1;
    return { handled: true, outputText: `🎲 サイコロ(1〜${sides}): **${rolled}**` };
  }

  if (cmd === '/coin') {
    const face = r < 0.5 ? '表' : '裏';
    return { handled: true, outputText: `🪙 コイントス: **${face}**` };
  }

  if (cmd === '/omikuji') {
    const fortune = OMIKUJI_FORTUNES[Math.floor(r * OMIKUJI_FORTUNES.length)] ?? OMIKUJI_FORTUNES[0];
    return { handled: true, outputText: `⛩️ おみくじ結果: **${fortune}**` };
  }

  if (cmd === '/shrug') {
    return { handled: true, outputText: '¯\\_(ツ)_/¯' };
  }

  if (cmd === '/roulette') {
    const picked = spinRouletteChoice(
      arg.split(/[\s,、/]+/).map((s) => s.trim()).filter(Boolean),
      () => r
    );
    if (!picked) {
      return {
        handled: true,
        error: '候補を2つ以上指定してください（例: /roulette ラーメン,焼肉,寿司）',
      };
    }
    return {
      handled: true,
      outputText: `🎯 ルーレット抽選（${picked.total}候補）→ **${picked.winner}** が選ばれました！`,
    };
  }

  return { handled: false };
}

export function spinRouletteChoice(
  options: ReadonlyArray<string>,
  randFn: () => number = Math.random
): { winner: string; index: number; total: number } | null {
  const clean = options.map((o) => o.trim()).filter((o) => o.length > 0);
  if (clean.length < 2) return null;
  const r = Math.min(0.999999999, Math.max(0, randFn()));
  const index = Math.floor(r * clean.length);
  return {
    winner: clean[index] ?? clean[0],
    index,
    total: clean.length,
  };
}

export interface RoomConversationStats {
  totalMessages: number;
  textCount: number;
  imageCount: number;
  videoCount: number;
  stickerCount: number;
  voiceCount: number;
  reactionCount: number;
  activeSendersCount: number;
  topSpeakers: Array<{
    senderId: string;
    senderName: string;
    count: number;
    percent: number;
  }>;
}

export function computeRoomStats(
  messages: ReadonlyArray<Pick<ChatMessage, 'senderId' | 'senderName' | 'type' | 'reactions'>>
): RoomConversationStats {
  let textCount = 0;
  let imageCount = 0;
  let videoCount = 0;
  let stickerCount = 0;
  let voiceCount = 0;
  let reactionCount = 0;
  const speakerMap = new Map<string, { senderId: string; senderName: string; count: number }>();

  for (const m of messages) {
    if (m.type === 'text') textCount += 1;
    else if (m.type === 'image') imageCount += 1;
    else if (m.type === 'video') videoCount += 1;
    else if (m.type === 'sticker') stickerCount += 1;
    else if (m.type === 'voice') voiceCount += 1;

    reactionCount += Object.keys(m.reactions || {}).length;
    const prev = speakerMap.get(m.senderId);
    if (prev) {
      prev.count += 1;
      if (m.senderName) prev.senderName = m.senderName;
    } else {
      speakerMap.set(m.senderId, {
        senderId: m.senderId,
        senderName: m.senderName || m.senderId,
        count: 1,
      });
    }
  }

  const totalMessages = messages.length;
  const topSpeakers = Array.from(speakerMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((s) => ({
      ...s,
      percent: totalMessages > 0 ? Math.round((s.count / totalMessages) * 100) : 0,
    }));

  return {
    totalMessages,
    textCount,
    imageCount,
    videoCount,
    stickerCount,
    voiceCount,
    reactionCount,
    activeSendersCount: speakerMap.size,
    topSpeakers,
  };
}

// --- Friend Requests (Approval Flow vs Owner Privilege) ---

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequestEntry {
  requestId: string;
  fromUserId: string;
  fromNickname: string;
  fromStatusMessage: string;
  fromAvatarUrl: string;
  fromIsOwner?: boolean;
  fromIsVip?: boolean;
  fromOwnerStyle?: OwnerStyleId;
  fromOwnerTitle?: string;
  toUserId: string;
  toNickname: string;
  toStatusMessage: string;
  toAvatarUrl: string;
  toIsOwner?: boolean;
  toIsVip?: boolean;
  toOwnerStyle?: OwnerStyleId;
  toOwnerTitle?: string;
  roomId: string;
  status: FriendRequestStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export function deriveFriendRequestId(fromUserId: string, toUserId: string): string {
  const fromClean = fromUserId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const toClean = toUserId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const combined = `${fromClean}__${toClean}`;
  if (combined.length > 0 && combined.length <= 128) {
    return combined;
  }
  return `freq_${sha256Hex(`${fromUserId}__${toUserId}`).slice(0, 48)}`;
}

// --- LINE VOOM (Images, Landscape Video, Short Video, 24h Auto-Delete Stories via d.kuku.lu) ---

export const VOOM_STORY_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_VOOM_CAPTION_LENGTH = 500;
export const MAX_VOOM_COMMENT_LENGTH = 300;

export type VoomPostKind = 'story' | 'post' | 'landscape' | 'short';
export type VoomMediaType = 'none' | 'image' | 'video';

export interface VoomPost {
  postId: string;
  kind: VoomPostKind;
  mediaType?: VoomMediaType;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  authorIsOwner?: boolean;
  authorIsVip?: boolean;
  authorOwnerStyle?: OwnerStyleId;
  authorOwnerTitle?: string;
  authorOwnerEpoch?: number;
  caption: string;
  imageUrl: string;
  videoUrl?: string;
  mediaDurationSec?: number;
  likes: Record<string, string>;
  commentCount: number;
  expiresAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface VoomComment {
  commentId: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  authorIsOwner?: boolean;
  authorIsVip?: boolean;
  authorOwnerStyle?: OwnerStyleId;
  authorOwnerTitle?: string;
  authorOwnerEpoch?: number;
  text: string;
  createdAtMs: number;
}

export function isVoomStoryActive(
  post: Pick<VoomPost, 'kind' | 'expiresAtMs' | 'imageUrl' | 'videoUrl'>,
  nowMs: number = Date.now()
): boolean {
  if (post.kind !== 'story') return false;
  if (!post.imageUrl && !post.videoUrl) return false;
  return post.expiresAtMs === 0 || post.expiresAtMs > nowMs;
}

export function isVoomPostExpired(
  post: Pick<VoomPost, 'kind' | 'expiresAtMs'>,
  nowMs: number = Date.now()
): boolean {
  return post.kind === 'story' && post.expiresAtMs > 0 && post.expiresAtMs <= nowMs;
}

export interface VoomAuthorStoryGroup {
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  authorIsOwner: boolean;
  authorIsVip: boolean;
  authorOwnerStyle?: OwnerStyleId;
  authorOwnerTitle?: string;
  stories: VoomPost[];
  latestAtMs: number;
}

export function groupActiveVoomStoriesByAuthor(
  posts: ReadonlyArray<VoomPost>,
  nowMs: number = Date.now()
): VoomAuthorStoryGroup[] {
  const map = new Map<string, VoomAuthorStoryGroup>();
  const activeStories = posts
    .filter((p) => isVoomStoryActive(p, nowMs))
    .sort((a, b) => a.createdAtMs - b.createdAtMs);

  for (const story of activeStories) {
    const existing = map.get(story.authorId);
    if (existing) {
      existing.stories.push(story);
      existing.latestAtMs = Math.max(existing.latestAtMs, story.createdAtMs);
    } else {
      map.set(story.authorId, {
        authorId: story.authorId,
        authorName: story.authorName,
        authorAvatarUrl: story.authorAvatarUrl,
        authorIsOwner: Boolean(story.authorIsOwner),
        authorIsVip: Boolean(story.authorIsVip),
        authorOwnerStyle: story.authorOwnerStyle,
        authorOwnerTitle: story.authorOwnerTitle,
        stories: [story],
        latestAtMs: story.createdAtMs,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.latestAtMs - a.latestAtMs);
}

export function toggleVoomLikeMap(
  likes: Record<string, string>,
  userId: string
): Record<string, string> {
  if (!userId) return likes;
  const next = { ...likes };
  if (next[userId]) {
    delete next[userId];
  } else if (Object.keys(next).length < 100) {
    next[userId] = '❤️';
  }
  return next;
}

// --- Owner Server Status Monitoring, Quota Capacity & Classic Text Deletion Console ---

export const SUPABASE_QUOTA_BYTES = 500 * 1024 * 1024; // 500 MiB (Supabase Free PostgreSQL database quota reference)
export const SPARK_QUOTA_BYTES = SUPABASE_QUOTA_BYTES;

export type ServerResourceCategory =
  | 'room'
  | 'message'
  | 'voom'
  | 'sticker'
  | 'request'
  | 'ban'
  | 'user';

export interface ServerResourceItem {
  id: string;
  category: ServerResourceCategory;
  collectionPath: string;
  title: string;
  subtitle: string;
  sizeBytes: number;
  createdAtMs: number;
  secondaryId?: string;
  imageUrl?: string;
}

export interface ServerStatusCounts {
  users: number;
  voomPosts: number;
  customStickers: number;
  friendRequests: number;
  bans: number;
  rooms: number;
  sampledMessages: number;
}

export interface ServerStatusSummary {
  sampledAtMs: number;
  elapsedMs: number;
  counts: ServerStatusCounts;
  estimatedTotalBytes: number;
  estimatedDatabaseBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  remainingPercent: number;
  loadLevel: 'healthy' | 'elevated' | 'heavy';
  items: ServerResourceItem[];
}

export function computeServerQuotaSummary(
  estimatedSampleBytes: number,
  counts: ServerStatusCounts,
  sampledCounts?: {
    users?: number;
    voomPosts?: number;
    customStickers?: number;
  }
): {
  estimatedDatabaseBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  remainingPercent: number;
} {
  const safeSample = Math.max(0, Math.round(estimatedSampleBytes));
  const extraUsers = Math.max(0, counts.users - (sampledCounts?.users ?? counts.users));
  const extraVoom = Math.max(0, counts.voomPosts - (sampledCounts?.voomPosts ?? counts.voomPosts));
  const extraStickers = Math.max(
    0,
    counts.customStickers - (sampledCounts?.customStickers ?? counts.customStickers)
  );
  // Conservative average estimate per unsampled row
  const extrapolatedTail = extraUsers * 1200 + extraVoom * 4096 + extraStickers * 24576;
  const estimatedDatabaseBytes = safeSample + extrapolatedTail;
  const remainingBytes = Math.max(0, SUPABASE_QUOTA_BYTES - estimatedDatabaseBytes);
  const remainingPercent = Number(
    Math.max(0, Math.min(100, (remainingBytes / SUPABASE_QUOTA_BYTES) * 100)).toFixed(2)
  );

  return {
    estimatedDatabaseBytes,
    quotaBytes: SUPABASE_QUOTA_BYTES,
    remainingBytes,
    remainingPercent,
  };
}

export function computeServerLoadLevel(
  counts: ServerStatusCounts,
  estimatedTotalBytes: number
): 'healthy' | 'elevated' | 'heavy' {
  const totalDocs =
    counts.users +
    counts.voomPosts +
    counts.customStickers +
    counts.friendRequests +
    counts.bans +
    counts.rooms +
    counts.sampledMessages;
  if (estimatedTotalBytes >= 8 * 1024 * 1024 || totalDocs >= 600) {
    return 'heavy';
  }
  if (estimatedTotalBytes >= 2 * 1024 * 1024 || totalDocs >= 180) {
    return 'elevated';
  }
  return 'healthy';
}

export function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const CATEGORY_TAG_MAP: Record<ServerResourceCategory, string> = {
  message: 'MSG',
  voom: 'VOOM',
  sticker: 'STKR',
  room: 'ROOM',
  request: 'REQ',
  ban: 'BAN',
  user: 'USER',
};

export function formatServerItemsAsClassicText(
  items: ReadonlyArray<ServerResourceItem>,
  summary?: Pick<
    ServerStatusSummary,
    'sampledAtMs' | 'elapsedMs' | 'counts' | 'estimatedTotalBytes' | 'remainingBytes' | 'remainingPercent' | 'loadLevel'
  > | null
): string {
  const lines: string[] = [];
  if (summary) {
    const loadLabel =
      summary.loadLevel === 'heavy'
        ? 'HIGH (要注意)'
        : summary.loadLevel === 'elevated'
          ? 'MODERATE (やや負荷)'
          : 'HEALTHY (安定)';
    lines.push('=== LINELIKE SERVER AUDIT (CLASSIC TEXT VIEW) ===');
    lines.push(
      `STATUS: ${loadLabel} | PAYLOAD(SAMPLE): ${formatBytesHuman(summary.estimatedTotalBytes)} | REMAIN(EST): ${formatBytesHuman(summary.remainingBytes)} (${summary.remainingPercent}%) | TIME: ${summary.elapsedMs}ms | SAMPLED: ${new Date(summary.sampledAtMs).toLocaleString('ja-JP')}`
    );
    lines.push(
      `COUNTS: USERS=${summary.counts.users} ROOMS=${summary.counts.rooms} MSGS=${summary.counts.sampledMessages} VOOM=${summary.counts.voomPosts} STICKERS=${summary.counts.customStickers} REQ=${summary.counts.friendRequests} BANS=${summary.counts.bans}`
    );
    lines.push('------------------------------------------------------------');
  }

  if (items.length === 0) {
    lines.push('(表示可能なサーバー項目はありません)');
    return lines.join('\n');
  }

  items.forEach((item, index) => {
    const tag = CATEGORY_TAG_MAP[item.category];
    const dateStr = item.createdAtMs > 0 ? formatRoomListTime(item.createdAtMs) : '-';
    const sizeStr = formatBytesHuman(item.sizeBytes).padStart(8, ' ');
    const safeTitle = item.title.replace(/\s+/g, ' ').slice(0, 48);
    const safeSub = item.subtitle.replace(/\s+/g, ' ').slice(0, 56);
    lines.push(
      `${String(index + 1).padStart(3, '0')} [${tag.padEnd(4, ' ')}] ${sizeStr} | ${dateStr.padEnd(7, ' ')} | ${item.collectionPath}/${item.id} | ${safeTitle} :: ${safeSub}`
    );
  });

  return lines.join('\n');
}

// --- Test User & Test Post Detection Helpers ---

export function isLikelyTestUserName(nickname: string): boolean {
  const clean = nickname.trim().toLowerCase();
  if (!clean) return false;
  if (
    clean === 'テスト' ||
    clean === 'てすと' ||
    clean === 'テスト太郎' ||
    clean === 'テスト花子' ||
    clean === 'スタンプ検証' ||
    clean === 'test' ||
    clean === 'testuser' ||
    clean.startsWith('テスト_') ||
    clean.startsWith('テストユーザー') ||
    clean.startsWith('みかんテスト') ||
    clean.startsWith('verifytemp') ||
    clean.startsWith('playwright')
  ) {
    return true;
  }
  return /^テスト[0-9０-９]*$/.test(clean);
}

export function isLikelyTestVoomCaption(caption: string): boolean {
  const clean = caption.trim();
  if (!clean) return false;
  return (
    clean.includes('Playwrightからテスト') ||
    clean === 'テスト投稿' ||
    clean === 'テストVOOM' ||
    clean === 'テスト'
  );
}

// --- Split Bill Convenience Tool ---

export type SplitBillRounding = 'ceil_100' | 'ceil_10' | 'exact';

export function calculateSplitBill(params: {
  totalYen: number;
  peopleCount: number;
  rounding?: SplitBillRounding;
}): {
  perPersonYen: number;
  totalCollectedYen: number;
  remainderYen: number;
} {
  const total = Math.max(0, Math.round(Number(params.totalYen) || 0));
  const people = Math.max(1, Math.min(100, Math.round(Number(params.peopleCount) || 1)));
  const mode = params.rounding ?? 'ceil_100';

  if (total === 0) {
    return { perPersonYen: 0, totalCollectedYen: 0, remainderYen: 0 };
  }

  let perPerson = Math.ceil(total / people);
  if (mode === 'ceil_100') {
    perPerson = Math.ceil(total / people / 100) * 100;
  } else if (mode === 'ceil_10') {
    perPerson = Math.ceil(total / people / 10) * 10;
  }

  const totalCollectedYen = perPerson * people;
  return {
    perPersonYen: perPerson,
    totalCollectedYen,
    remainderYen: Math.max(0, totalCollectedYen - total),
  };
}

// --- Application Version & Evolution History ---

export const APP_VERSION = 'V.5.1.0' as const;

export interface AppChangelogEntry {
  version: string;
  title: string;
  dateLabel: string;
  highlights: string[];
}

export const APP_CHANGELOG: ReadonlyArray<AppChangelogEntry> = [
  {
    version: 'V.5.1.0',
    title: 'Supabase高速サーバー移行＆最新メッセージ即時同期修正',
    dateLabel: '大型アップデート 第5.1波',
    highlights: [
      'データベースをFirebaseからSupabase (PostgreSQL + Realtime) へ完全移行し、読み書き制限エラーを解消',
      '通知のみ届いて古いチャットしか出ない不具合を修正（最新順取得＋Realtime＋復帰時自動再取得＋最下部自動スクロール）',
      '画像・動画・スタンプの d.kuku.lu 自動アップロード＆ダイレクト再生をそのまま継続対応',
    ],
  },
  {
    version: 'V.5.0.0',
    title: 'd.kuku.lu 動画・画像対応＆高速サーバー管理＆便利ツール拡充',
    dateLabel: '大型アップデート 第5波',
    highlights: [
      'd.kuku.lu 連携で画像・動画をダイレクト再生（VOOM横動画・ショート動画・24時間自動消去ストーリー・トーク動画送信）',
      'サーバー監視計測を大幅高速化し、推定使用量と残りサーバー容量を即座に表示',
      'オーナーコンソールにアカウント完全削除機能とテストユーザー・テスト投稿一括整理を追加',
      '便利ツールスイート（税率対応 割り勘電卓・即席QR生成・あみだチーム分け・イベントカウントダウン・文字数/バイト数チェッカー）を追加',
      '右下にバージョン表記（クリックで更新履歴）を常設',
    ],
  },
  {
    version: 'V.4.5.0',
    title: 'LINE VOOM＆グローバルフレンド検索＆サーバー負荷監視',
    dateLabel: '大型アップデート 第4.5波',
    highlights: [
      'LINE VOOM（画像タイムライン＆24時間ストーリー）とミニゲームハブを搭載',
      '全登録ユーザーの検索・申請機能とオーナー即時追加権限を実装',
      'クラシックテキスト表示付きサーバー監査＆リソース削除コンソールを追加',
    ],
  },
  {
    version: 'V.4.0.0',
    title: 'VIP / Owner 権限分離・カスタムスタンプ・一定期間BAN',
    dateLabel: '大型アップデート 第4波',
    highlights: [
      'VIP（コード閲覧専用・固定💎VIP装飾）と豪華Ownerモードを分離',
      '誰でも画像をカスタムスタンプ登録して全員で使える共有スタンプ機能',
      '一定期間BAN・部屋ロック・低速モード・画像連投スパム警告を追加',
    ],
  },
  {
    version: 'V.3.0.0',
    title: 'AIフレンド＆Web Pushバックグラウンド通知＆クイック検索',
    dateLabel: '大型アップデート 第3波',
    highlights: [
      'AIフレンド「りん」・AI返信提案・AI整文・AI会話要約を実装',
      'iOS/iPadOS/Desktop向けWeb Push通知・通知履歴・スター＆全体横断検索を追加',
      'Ctrl/⌘+K クイック移動スイッチャーを実装',
    ],
  },
  {
    version: 'V.1.0.0 ~ V.2.0.0',
    title: '初期公開＆リアルタイムトーク基盤・音声通話・ツール強化',
    dateLabel: '第1〜2波',
    highlights: [
      'アカウント不要で始められるLINE風リアルタイムトーク・DM・グループ・合言葉ルーム',
      '音声メッセージ・絵文字リアクション・リプライ・予約送信・消えるメッセージ',
      'WebRTC音声/ビデオ通話・ステルス既読・投票・共有ノート・きせかえ壁紙',
    ],
  },
];

// --- Pure Convenience Utilities (Team Split, Countdowns, Text Counter) ---

export function splitMembersIntoTeams(
  membersInput: ReadonlyArray<string>,
  teamCount: number,
  randFn: () => number = Math.random
): Array<{ teamName: string; members: string[] }> {
  const clean = Array.from(
    new Set(membersInput.map((m) => m.trim()).filter(Boolean))
  );
  if (clean.length === 0) return [];
  const count = Math.max(2, Math.min(6, Math.round(teamCount) || 2, clean.length));

  const shuffled = [...clean];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const r = Math.min(0.999999999, Math.max(0, randFn()));
    const j = Math.floor(r * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const labels = ['チームA', 'チームB', 'チームC', 'チームD', 'チームE', 'チームF'];
  const teams = Array.from({ length: count }, (_, idx) => ({
    teamName: labels[idx] ?? `チーム${idx + 1}`,
    members: [] as string[],
  }));

  shuffled.forEach((member, idx) => {
    teams[idx % count].members.push(member);
  });

  return teams;
}

export interface EventCountdownItem {
  id: string;
  title: string;
  targetAtMs: number;
}

export function computeEventCountdown(
  targetAtMs: number,
  nowMs: number = Date.now()
): {
  isPast: boolean;
  days: number;
  hours: number;
  minutes: number;
  label: string;
} {
  const diff = targetAtMs - nowMs;
  if (diff <= 0) {
    const passedHours = Math.floor(Math.abs(diff) / (60 * 60 * 1000));
    return {
      isPast: true,
      days: 0,
      hours: 0,
      minutes: 0,
      label: passedHours < 24 ? '達成済み / 当日' : `${Math.floor(passedHours / 24)}日前に終了`,
    };
  }
  const totalMinutes = Math.ceil(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const label =
    days > 0
      ? `あと ${days}日 ${hours}時間`
      : hours > 0
        ? `あと ${hours}時間 ${minutes}分`
        : `あと ${minutes}分`;
  return { isPast: false, days, hours, minutes, label };
}

export function analyzeTextMetrics(text: string): {
  chars: number;
  charsNoSpaces: number;
  lines: number;
  words: number;
  utf8Bytes: number;
} {
  const chars = Array.from(text).length;
  const charsNoSpaces = Array.from(text.replace(/\s+/g, '')).length;
  const lines = text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  let utf8Bytes = 0;
  if (typeof TextEncoder !== 'undefined') {
    utf8Bytes = new TextEncoder().encode(text).length;
  } else {
    utf8Bytes = chars * 2;
  }
  return { chars, charsNoSpaces, lines, words, utf8Bytes };
}

const EVENT_COUNTDOWNS_KEY = 'line_chat_event_countdowns_v1';

export function loadEventCountdowns(): EventCountdownItem[] {
  const raw = safeGetItem(EVENT_COUNTDOWNS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is EventCountdownItem =>
          Boolean(x) &&
          typeof x.id === 'string' &&
          typeof x.title === 'string' &&
          typeof x.targetAtMs === 'number' &&
          Number.isFinite(x.targetAtMs)
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function saveEventCountdowns(items: ReadonlyArray<EventCountdownItem>): EventCountdownItem[] {
  const sanitized = items
    .map((x) => ({
      id: x.id,
      title: x.title.trim().slice(0, 48),
      targetAtMs: x.targetAtMs,
    }))
    .filter((x) => x.id && x.title && Number.isFinite(x.targetAtMs))
    .slice(0, 20);
  safeSetItem(EVENT_COUNTDOWNS_KEY, JSON.stringify(sanitized));
  return sanitized;
}


