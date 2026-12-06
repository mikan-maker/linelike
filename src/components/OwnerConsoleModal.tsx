import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  Hash,
  Megaphone,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  collectDiscoveredUsers,
  DEFAULT_OWNER_TITLE,
  deriveDmRoomId,
  deriveRoomDocId,
  formatRoomListTime,
  loadRecentAccounts,
  OWNER_STYLES,
  sanitizeOwnerTitle,
  type ChatMessage,
  type ChatUserProfile,
  type DiscoveredUserEntry,
  type FriendEntry,
  type OwnerPreferences,
  type OwnerStyleId,
  type RoomSummary,
} from '../utils/chatLogic';
import { fetchMultipleUserProfiles, fetchUserProfileById } from '../services/chatService';
import { Avatar } from './Avatar';
import { OwnerBadgeChip, OwnerName } from './OwnerBadge';

type ConsoleTab = 'users' | 'rooms' | 'style';

interface OwnerConsoleModalProps {
  isOpen: boolean;
  profile: ChatUserProfile;
  ownerPrefs: OwnerPreferences;
  friends: FriendEntry[];
  rooms: RoomSummary[];
  activeRoom: { roomId: string; name: string; type: 'passphrase' | 'dm' | 'group' } | null;
  activeRoomMessages?: ChatMessage[];
  onClose: () => void;
  onUpdateOwnerPrefs: (next: OwnerPreferences) => Promise<void>;
  onOpenDirectDm: (targetId: string, nicknameHint?: string) => Promise<void>;
  onAddFriend: (targetId: string) => Promise<void>;
  onJoinPassphraseRoom: (passphrase: string) => void;
  onOpenExistingRoom: (room: RoomSummary) => void;
  onSendAnnouncement: (text: string, pinAnnouncement: boolean) => Promise<void>;
}

export function OwnerConsoleModal({
  isOpen,
  profile,
  ownerPrefs,
  friends,
  rooms,
  activeRoom,
  activeRoomMessages = [],
  onClose,
  onUpdateOwnerPrefs,
  onOpenDirectDm,
  onAddFriend,
  onJoinPassphraseRoom,
  onOpenExistingRoom,
  onSendAnnouncement,
}: OwnerConsoleModalProps) {
  const [tab, setTab] = useState<ConsoleTab>('users');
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

  const [titleDraft, setTitleDraft] = useState(ownerPrefs.ownerTitle || DEFAULT_OWNER_TITLE);
  const [consoleToast, setConsoleToast] = useState<string | null>(null);

  useEffect(() => {
    setTitleDraft(ownerPrefs.ownerTitle || DEFAULT_OWNER_TITLE);
  }, [ownerPrefs.ownerTitle]);

  useEffect(() => {
    if (!consoleToast) return;
    const t = window.setTimeout(() => setConsoleToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [consoleToast]);

  // Automatically resolve user profiles for any memberIds / readBy IDs seen across rooms & active messages
  useEffect(() => {
    if (!isOpen) return;
    const candidateIds = new Set<string>();
    rooms.forEach((r) => {
      r.memberIds.forEach((id) => candidateIds.add(id));
      if (r.lastSenderId) candidateIds.add(r.lastSenderId);
    });
    activeRoomMessages.forEach((m) => {
      candidateIds.add(m.senderId);
      m.readBy.forEach((id) => candidateIds.add(id));
    });
    friends.forEach((f) => candidateIds.add(f.friendId));
    const unresolved = Array.from(candidateIds).filter((id) => !fetchedProfiles[id]);
    if (unresolved.length === 0) return;

    let active = true;
    void fetchMultipleUserProfiles(unresolved).then((resolved) => {
      if (!active || Object.keys(resolved).length === 0) return;
      setFetchedProfiles((prev) => ({ ...prev, ...resolved }));
    });
    return () => {
      active = false;
    };
  }, [activeRoomMessages, fetchedProfiles, friends, isOpen, rooms]);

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
      }),
    [activeRoomMessages, fetchedProfiles, friends, profile, recentAccounts, rooms]
  );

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

  const handleExportAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      ownerUserId: profile.userId,
      ownerNickname: profile.nickname,
      discoveredUsers,
      rooms: rooms.map((r) => ({
        roomId: r.roomId,
        type: r.type,
        name: r.name,
        memberIds: r.memberIds,
        lastMessageAtMs: r.lastMessageAtMs,
      })),
      activeRoomId: activeRoom?.roomId ?? null,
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

  const renderUserCard = (u: DiscoveredUserEntry) => {
    const isSelf = u.userId === profile.userId;
    const isFriend = friends.some((f) => f.friendId === u.userId);
    const sourceBadge =
      u.source === 'self'
        ? 'あなた'
        : u.source === 'friend'
          ? '友達'
          : u.source === 'ai'
            ? 'AI'
            : u.source === 'message'
              ? 'トーク履歴'
              : u.source === 'recent'
                ? '履歴アカウント'
                : 'ルームメンバー';

    return (
      <div
        key={u.userId}
        data-testid={`owner-user-row-${u.userId}`}
        className="p-3 rounded-2xl border border-slate-200 bg-white hover:border-amber-300/80 transition-colors space-y-2"
      >
        <div className="flex items-center gap-3">
          <Avatar
            name={u.nickname}
            userId={u.userId}
            avatarUrl={u.avatarUrl}
            size="md"
            isOwner={u.isOwner}
            ownerStyle={u.ownerStyle}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <OwnerName
                name={u.nickname}
                isOwner={u.isOwner}
                ownerStyle={u.ownerStyle}
                ownerTitle={u.ownerTitle}
                compactBadge
                className="text-sm font-bold text-slate-900"
              />
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                {sourceBadge}
              </span>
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
          <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onClose();
                void onOpenDirectDm(u.userId, u.nickname);
              }}
              className="flex-1 min-h-[34px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>直接DMを開く</span>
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
                className="min-h-[34px] px-3 rounded-xl bg-[#06C755]/15 hover:bg-[#06C755]/25 text-[#059642] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>友達追加</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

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
        <header className="shrink-0 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-amber-400/30">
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
        <div className="shrink-0 bg-white border-b border-slate-200 px-3 pt-2 flex gap-1">
          {[
            { id: 'users' as const, label: `ユーザー・u_ID (${discoveredUsers.length})`, icon: Users },
            { id: 'rooms' as const, label: 'アナウンス・部屋管理', icon: Megaphone },
            { id: 'style' as const, label: '豪華演出・権限設定', icon: Sparkles },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 min-h-[40px] px-2 rounded-t-xl text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-amber-500 text-amber-800 bg-amber-50/70'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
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
          {tab === 'users' && (
            <>
              {/* Direct u_... Firestore Lookup */}
              <form
                onSubmit={(e) => void handleLookupUser(e)}
                className="rounded-2xl bg-white border border-amber-200 p-3.5 space-y-2.5 shadow-xs"
              >
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>任意の u_... ID を直接照会・DM</span>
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

              <div className="space-y-2.5">
                {filteredUsers.map((u) => renderUserCard(u))}
              </div>
            </>
          )}

          {tab === 'rooms' && (
            <div className="space-y-4">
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
                        <p className="text-sm font-bold text-slate-900 truncate">{r.name}</p>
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
                  {['OWNER', 'オーナー', 'VIP', '開発者', 'ADMIN'].map((preset) => (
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
