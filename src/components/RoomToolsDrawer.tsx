import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BellOff,
  Calculator,
  Check,
  CheckSquare,
  Dices,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Mic,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Smile,
  Sparkles,
  Square,
  StickyNote,
  Timer,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { StickerArt } from '../data/stickers';
import { summarizeRoomMessages } from '../services/aiService';
import {
  calculateSplitBill,
  CHAT_WALLPAPERS,
  collectDiscoveredUsers,
  computePollResults,
  computeRoomStats,
  extractUrls,
  formatCallDuration,
  formatChecklistLine,
  formatMessageTime,
  AI_FRIEND_USER_ID,
  MAX_ROOM_NAME_LENGTH,
  parseChecklistLine,
  parseLinkCardInfo,
  parseVoteIndices,
  spinRouletteChoice,
  type ChatMessage,
  type ChatUserProfile,
  type ChatWallpaperId,
  type FriendEntry,
  type RoomNote,
  type RoomPoll,
  type RoomPresenceEntry,
  type SplitBillRounding,
} from '../utils/chatLogic';

export type RoomToolsTab = 'polls' | 'notes' | 'album' | 'settings';

interface RoomToolsDrawerProps {
  isOpen: boolean;
  initialTab: RoomToolsTab;
  roomName: string;
  roomType?: 'passphrase' | 'dm' | 'group';
  roomMemberIds?: string[];
  roomPresence?: RoomPresenceEntry[];
  friends?: FriendEntry[];
  allUsers?: ChatUserProfile[];
  friendAliases?: Record<string, string>;
  myUserId: string;
  polls: RoomPoll[];
  notes: RoomNote[];
  messages: ChatMessage[];
  wallpaperId: ChatWallpaperId;
  isMuted: boolean;
  onClose: () => void;
  onSendTextDirect?: (text: string) => Promise<void>;
  onCreatePoll: (params: {
    question: string;
    options: string[];
    multiSelect: boolean;
    isAnonymous: boolean;
  }) => Promise<void>;
  onVotePoll: (poll: RoomPoll, optionIndex: number) => Promise<void>;
  onClosePoll: (pollId: string) => Promise<void>;
  onDeletePoll: (pollId: string) => Promise<void>;
  onCreateNote: (params: {
    title: string;
    body: string;
    checklist: string[];
  }) => Promise<void>;
  onToggleNoteItem: (note: RoomNote, itemIndex: number) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onChangeWallpaper: (wallpaperId: ChatWallpaperId) => void;
  onToggleMuteRoom: () => void;
  onDownloadTranscript: () => void;
  onPreviewImage: (message: ChatMessage) => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenUtilitySuite?: () => void;
  onRenameGroup?: (newName: string) => Promise<void>;
  onAddGroupMembers?: (newMemberIds: string[]) => Promise<void>;
  onOpenGroupMembersModal?: () => void;
}

export function RoomToolsDrawer({
  isOpen,
  initialTab,
  roomName,
  roomType = 'dm',
  roomMemberIds = [],
  roomPresence = [],
  friends = [],
  allUsers = [],
  friendAliases = {},
  myUserId,
  polls,
  notes,
  messages,
  wallpaperId,
  isMuted,
  onClose,
  onSendTextDirect,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  onDeletePoll,
  onCreateNote,
  onToggleNoteItem,
  onDeleteNote,
  onChangeWallpaper,
  onToggleMuteRoom,
  onDownloadTranscript,
  onPreviewImage,
  onJumpToMessage,
  onOpenUtilitySuite,
  onRenameGroup,
  onAddGroupMembers,
  onOpenGroupMembersModal,
}: RoomToolsDrawerProps) {
  const [activeTab, setActiveTab] = useState<RoomToolsTab>(initialTab);

  // Sync tab when drawer opens with a specific requested tab
  const [lastInitialTab, setLastInitialTab] = useState<RoomToolsTab>(initialTab);
  if (initialTab !== lastInitialTab) {
    setLastInitialTab(initialTab);
    setActiveTab(initialTab);
  }

  // AI Room Summary state
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [aiSummaryText, setAiSummaryText] = useState<string | null>(null);
  const [aiSummaryError, setAiSummaryError] = useState<string | null>(null);

  // Group Management state
  const [groupNameDraft, setGroupNameDraft] = useState(roomName);
  const [isRenamingGroup, setIsRenamingGroup] = useState(false);
  const [selectedNewMemberIds, setSelectedNewMemberIds] = useState<string[]>([]);
  const [isAddingMembers, setIsAddingMembers] = useState(false);

  // Poll Creation State
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollMulti, setPollMulti] = useState(false);
  const [pollAnon, setPollAnon] = useState(false);
  const [pollSubmitting, setPollSubmitting] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);

  // Note Creation State
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteTodoDraft, setNoteTodoDraft] = useState('');
  const [noteTodos, setNoteTodos] = useState<string[]>([]);
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  // Roulette State
  const [rouletteInput, setRouletteInput] = useState('ラーメン, 焼肉, 寿司, カレー');
  const [rouletteResult, setRouletteResult] = useState<{
    winner: string;
    total: number;
  } | null>(null);

  // Split Bill Calculator State
  const [billTotalInput, setBillTotalInput] = useState('6000');
  const [billPeopleInput, setBillPeopleInput] = useState('3');
  const [billRounding, setBillRounding] = useState<SplitBillRounding>('ceil_100');

  // Pomodoro / Focus Timer State
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusRemainingSec, setFocusRemainingSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  useEffect(() => {
    if (!focusRunning) return;
    const timer = window.setInterval(() => {
      setFocusRemainingSec((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning]);

  const splitBillSummary = useMemo(
    () =>
      calculateSplitBill({
        totalYen: Number(billTotalInput) || 0,
        peopleCount: Number(billPeopleInput) || 1,
        rounding: billRounding,
      }),
    [billPeopleInput, billRounding, billTotalInput]
  );

  // Album Filter
  const [albumSection, setAlbumSection] = useState<'images' | 'videos' | 'stickers' | 'voice' | 'links'>('images');

  const imageMessages = useMemo(
    () => messages.filter((m) => m.type === 'image' && m.imageUrl).slice().reverse(),
    [messages]
  );

  const videoMessages = useMemo(
    () => messages.filter((m) => m.type === 'video' && m.videoUrl).slice().reverse(),
    [messages]
  );

  const stickerMessages = useMemo(
    () => messages.filter((m) => m.type === 'sticker' && m.stickerId).slice().reverse(),
    [messages]
  );

  const voiceMessages = useMemo(
    () => messages.filter((m) => m.type === 'voice' && m.audioUrl).slice().reverse(),
    [messages]
  );

  const roomStats = useMemo(() => computeRoomStats(messages), [messages]);

  const linkItems = useMemo(() => {
    const items: Array<{
      id: string;
      url: string;
      hostname: string;
      titleHint: string;
      senderName: string;
      createdAtMs: number;
    }> = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.type !== 'text' || !m.text) continue;
      for (const u of extractUrls(m.text)) {
        const card = parseLinkCardInfo(u);
        if (card) {
          items.push({
            id: `${m.id}_${u}`,
            url: card.url,
            hostname: card.hostname,
            titleHint: card.titleHint,
            senderName: m.senderName,
            createdAtMs: m.createdAtMs,
          });
        }
      }
    }
    return items;
  }, [messages]);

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

  if (!isOpen) return null;

  const handleSubmitPoll = async (e: FormEvent) => {
    e.preventDefault();
    setPollError(null);
    const q = pollQuestion.trim();
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q) {
      setPollError('質問を入力してください');
      return;
    }
    if (opts.length < 2) {
      setPollError('選択肢を2つ以上入力してください');
      return;
    }
    setPollSubmitting(true);
    try {
      await onCreatePoll({
        question: q,
        options: opts,
        multiSelect: pollMulti,
        isAnonymous: pollAnon,
      });
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollMulti(false);
      setPollAnon(false);
      setShowPollForm(false);
    } catch (err) {
      setPollError(err instanceof Error ? err.message : '投票の作成に失敗しました');
    } finally {
      setPollSubmitting(false);
    }
  };

  const handleAddTodoDraft = () => {
    const clean = noteTodoDraft.trim();
    if (!clean || noteTodos.length >= 25) return;
    setNoteTodos((prev) => [...prev, formatChecklistLine(false, clean)]);
    setNoteTodoDraft('');
  };

  const handleSubmitNote = async (e: FormEvent) => {
    e.preventDefault();
    setNoteError(null);
    const title = noteTitle.trim();
    if (!title) {
      setNoteError('タイトルを入力してください');
      return;
    }
    const finalTodos = noteTodoDraft.trim()
      ? [...noteTodos, formatChecklistLine(false, noteTodoDraft.trim())]
      : noteTodos;

    setNoteSubmitting(true);
    try {
      await onCreateNote({
        title,
        body: noteBody.trim(),
        checklist: finalTodos.slice(0, 25),
      });
      setNoteTitle('');
      setNoteBody('');
      setNoteTodoDraft('');
      setNoteTodos([]);
      setShowNoteForm(false);
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'ノートの保存に失敗しました');
    } finally {
      setNoteSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="トークルーム便利メニュー"
      onClick={onClose}
      className="fixed inset-0 z-40 bg-black/45 flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="h-14 shrink-0 px-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">ルーム機能メニュー</h2>
            <p className="text-[11px] text-slate-500 truncate">{roomName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="メニューを閉じる"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          className="shrink-0 grid grid-cols-4 border-b border-slate-200 bg-slate-50"
          role="tablist"
        >
          {(
            [
              { id: 'polls', label: '投票', count: polls.filter((p) => !p.isClosed).length, icon: BarChart3 },
              { id: 'notes', label: 'ノート', count: notes.length, icon: StickyNote },
              { id: 'album', label: 'アルバム', count: imageMessages.length, icon: FolderOpen },
              { id: 'settings', label: '壁紙・設定', count: 0, icon: Palette },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  selected
                    ? 'border-[#06C755] text-[#059642] bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {tab.count > 0 && (
                    <span className="px-1.5 rounded-full bg-[#06C755]/15 text-[#059642] text-[10px] tabular-nums">
                      {tab.count}
                    </span>
                  )}
                </div>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto chat-scroll p-4 space-y-4 bg-slate-50/50">
          {/* TAB 1: POLLS */}
          {activeTab === 'polls' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">みんなの投票・アンケート</h3>
                <button
                  type="button"
                  onClick={() => setShowPollForm((prev) => !prev)}
                  className="min-h-[34px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showPollForm ? '作成を閉じる' : '投票を作成'}</span>
                </button>
              </div>

              {showPollForm && (
                <form
                  onSubmit={handleSubmitPoll}
                  className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3 shadow-xs"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      質問タイトル
                    </label>
                    <input
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      maxLength={140}
                      placeholder="例: 今週のランチどこ行く？"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700">選択肢 (2〜6個)</span>
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const next = [...pollOptions];
                            next[idx] = e.target.value;
                            setPollOptions(next);
                          }}
                          maxLength={60}
                          placeholder={`選択肢 ${idx + 1}`}
                          aria-label={`選択肢 ${idx + 1}`}
                          className="flex-1 min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`選択肢 ${idx + 1} を削除`}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                    {pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ''])}
                        className="text-xs font-semibold text-[#059642] hover:underline flex items-center gap-1 pt-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>選択肢を追加</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-slate-700 pt-1">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pollMulti}
                        onChange={(e) => setPollMulti(e.target.checked)}
                        className="rounded border-slate-300 text-[#06C755]"
                      />
                      <span>複数選択を許可</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pollAnon}
                        onChange={(e) => setPollAnon(e.target.checked)}
                        className="rounded border-slate-300 text-[#06C755]"
                      />
                      <span>匿名投票</span>
                    </label>
                  </div>

                  {pollError && <p className="text-xs text-red-600">{pollError}</p>}

                  <button
                    type="submit"
                    disabled={pollSubmitting}
                    className="w-full min-h-[40px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {pollSubmitting ? '作成中...' : 'この内容で投票を開始'}
                  </button>
                </form>
              )}

              {polls.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500 space-y-1">
                  <BarChart3 className="w-6 h-6 mx-auto text-slate-300" aria-hidden="true" />
                  <p className="font-semibold text-slate-700">まだ投票がありません</p>
                  <p>日程調整や多数決に便利なリアルタイム投票を作成できます。</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {polls.map((poll) => {
                    const results = computePollResults(poll);
                    const myVotes = parseVoteIndices(poll.votes[myUserId], poll.options.length);
                    return (
                      <div
                        key={poll.pollId}
                        className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  poll.isClosed
                                    ? 'bg-slate-200 text-slate-600'
                                    : 'bg-[#06C755]/15 text-[#059642]'
                                }`}
                              >
                                {poll.isClosed ? '受付終了' : '投票受付中'}
                              </span>
                              {poll.multiSelect && (
                                <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 text-[10px] font-semibold">
                                  複数選択可
                                </span>
                              )}
                              {poll.isAnonymous && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                  匿名
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-slate-900">{poll.question}</h4>
                            <p className="text-[11px] text-slate-400">
                              作成: {poll.creatorName} ・ {results.totalVoters}人回答
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!poll.isClosed && (
                              <button
                                type="button"
                                onClick={() => void onClosePoll(poll.pollId)}
                                title="投票を締め切る"
                                aria-label="投票を締め切る"
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                              >
                                <Lock className="w-3 h-3" aria-hidden="true" />
                                <span>締切</span>
                              </button>
                            )}
                            {poll.creatorId === myUserId && (
                              <button
                                type="button"
                                onClick={() => void onDeletePoll(poll.pollId)}
                                aria-label="投票を削除"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {poll.options.map((opt, idx) => {
                            const selected = myVotes.includes(idx);
                            const count = results.counts[idx];
                            const pct = results.percentages[idx];
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={poll.isClosed}
                                onClick={() => void onVotePoll(poll, idx)}
                                aria-pressed={selected}
                                className={`relative w-full text-left rounded-xl border px-3 py-2 overflow-hidden transition-colors cursor-pointer disabled:cursor-default ${
                                  selected
                                    ? 'border-[#06C755] bg-[#06C755]/5'
                                    : 'border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                <div
                                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                    selected ? 'bg-[#06C755]/20' : 'bg-slate-200/60'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                                <div className="relative flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                                    {selected && (
                                      <Check
                                        className="w-3.5 h-3.5 text-[#059642] shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>{opt}</span>
                                  </span>
                                  <span className="font-bold text-slate-600 tabular-nums shrink-0">
                                    {count}票 ({pct}%)
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: NOTES & CHECKLISTS */}
          {activeTab === 'notes' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">共有ノート・チェックリスト</h3>
                <button
                  type="button"
                  onClick={() => setShowNoteForm((prev) => !prev)}
                  className="min-h-[34px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showNoteForm ? '作成を閉じる' : 'ノートを作成'}</span>
                </button>
              </div>

              {showNoteForm && (
                <form
                  onSubmit={handleSubmitNote}
                  className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3 shadow-xs"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      タイトル
                    </label>
                    <input
                      type="text"
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      maxLength={80}
                      placeholder="例: 旅行の持ち物リスト / 集合情報"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      メモ本文（任意）
                    </label>
                    <textarea
                      rows={2}
                      value={noteBody}
                      onChange={(e) => setNoteBody(e.target.value)}
                      maxLength={1000}
                      placeholder="集合場所やURLなどのメモ"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700">
                      ToDoチェック項目（任意）
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={noteTodoDraft}
                        onChange={(e) => setNoteTodoDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTodoDraft();
                          }
                        }}
                        maxLength={110}
                        placeholder="チェック項目を追加..."
                        className="flex-1 min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:border-[#06C755]"
                      />
                      <button
                        type="button"
                        onClick={handleAddTodoDraft}
                        className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        追加
                      </button>
                    </div>
                    {noteTodos.length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {noteTodos.map((line, i) => {
                          const parsed = parseChecklistLine(line);
                          return (
                            <li
                              key={i}
                              className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5"
                            >
                              <span className="truncate text-slate-700">☐ {parsed.text}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setNoteTodos((prev) => prev.filter((_, idx) => idx !== i))
                                }
                                aria-label="項目を削除"
                                className="text-slate-400 hover:text-red-500 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {noteError && <p className="text-xs text-red-600">{noteError}</p>}

                  <button
                    type="submit"
                    disabled={noteSubmitting}
                    className="w-full min-h-[40px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {noteSubmitting ? '保存中...' : 'ノートを共有する'}
                  </button>
                </form>
              )}

              {notes.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500 space-y-1">
                  <StickyNote className="w-6 h-6 mx-auto text-slate-300" aria-hidden="true" />
                  <p className="font-semibold text-slate-700">共有ノートがまだありません</p>
                  <p>みんなでチェックできる買い物リストや集合メモを残せます。</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {notes.map((note) => {
                    const doneCount = note.checklist.filter(
                      (l) => parseChecklistLine(l).checked
                    ).length;
                    return (
                      <div
                        key={note.noteId}
                        className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-slate-900">{note.title}</h4>
                            <p className="text-[11px] text-slate-400">
                              {note.authorName}
                              {note.checklist.length > 0 &&
                                ` ・ 完了 ${doneCount}/${note.checklist.length}`}
                            </p>
                          </div>
                          {note.authorId === myUserId && (
                            <button
                              type="button"
                              onClick={() => void onDeleteNote(note.noteId)}
                              aria-label="ノートを削除"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        {note.body && (
                          <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-xl p-2.5">
                            {note.body}
                          </p>
                        )}

                        {note.checklist.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {note.checklist.map((line, idx) => {
                              const parsed = parseChecklistLine(line);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => void onToggleNoteItem(note, idx)}
                                  className="w-full text-left flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-slate-50 text-xs transition-colors cursor-pointer"
                                >
                                  {parsed.checked ? (
                                    <CheckSquare
                                      className="w-4 h-4 text-[#06C755] shrink-0"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Square
                                      className="w-4 h-4 text-slate-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span
                                    className={
                                      parsed.checked
                                        ? 'line-through text-slate-400'
                                        : 'text-slate-800 font-medium'
                                    }
                                  >
                                    {parsed.text}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ALBUM / MEDIA / LINKS */}
          {activeTab === 'album' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto chat-scroll pb-0.5">
                <button
                  type="button"
                  onClick={() => setAlbumSection('images')}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                    albumSection === 'images'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>写真 ({imageMessages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAlbumSection('videos')}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                    albumSection === 'videos'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>動画 ({videoMessages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAlbumSection('stickers')}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                    albumSection === 'stickers'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <Smile className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>スタンプ ({stickerMessages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAlbumSection('voice')}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                    albumSection === 'voice'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ボイス ({voiceMessages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAlbumSection('links')}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                    albumSection === 'links'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>リンク ({linkItems.length})</span>
                </button>
              </div>

              {albumSection === 'images' &&
                (imageMessages.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    まだ送信された画像はありません
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {imageMessages.map((msg) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => {
                          onPreviewImage(msg);
                          onClose();
                        }}
                        aria-label={`${msg.senderName}の画像を拡大表示`}
                        className="aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 hover:opacity-90 cursor-pointer"
                      >
                        <img
                          src={msg.imageUrl}
                          alt={`${msg.senderName}の画像`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ))}

              {albumSection === 'videos' &&
                (videoMessages.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    まだ送信された動画はありません
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {videoMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="bg-white border border-slate-200 rounded-2xl p-2.5 space-y-2"
                      >
                        <video
                          src={msg.videoUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-48 rounded-xl bg-black"
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-slate-800 truncate">
                            {msg.senderName} ・ {formatMessageTime(msg.createdAtMs)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToMessage(msg.id);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#06C755]/12 text-[#059642] font-semibold cursor-pointer shrink-0"
                          >
                            表示へ移動
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}

              {albumSection === 'stickers' &&
                (stickerMessages.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    まだ送信されたスタンプはありません
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {stickerMessages.map((msg) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => {
                          onJumpToMessage(msg.id);
                          onClose();
                        }}
                        aria-label={`${msg.senderName}のスタンプ位置へ移動`}
                        className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 p-2 flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <StickerArt stickerId={msg.stickerId} size={64} />
                        <span className="text-[10px] text-slate-500 truncate w-full text-center">
                          {msg.senderName}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}

              {albumSection === 'voice' &&
                (voiceMessages.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    まだボイスメッセージはありません
                  </div>
                ) : (
                  <div className="space-y-2">
                    {voiceMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            {msg.senderName}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {formatMessageTime(msg.createdAtMs)} ・ 長さ{' '}
                            {formatCallDuration(msg.audioDurationSec)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToMessage(msg.id);
                            onClose();
                          }}
                          className="min-h-[32px] px-3 rounded-lg bg-[#06C755]/12 text-[#059642] text-xs font-semibold cursor-pointer shrink-0"
                        >
                          表示へ移動
                        </button>
                      </div>
                    ))}
                  </div>
                ))}

              {albumSection === 'links' &&
                (linkItems.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    共有されたURLリンクはまだありません
                  </div>
                ) : (
                  <div className="space-y-2">
                    {linkItems.map((item) => (
                      <a
                        key={item.id}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block bg-white border border-slate-200 rounded-xl p-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059642] truncate">
                            <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{item.hostname}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        </div>
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {item.titleHint}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {item.senderName} ・ {item.url}
                        </p>
                      </a>
                    ))}
                  </div>
                ))}
            </div>
          )}

          {/* TAB 4: WALLPAPER & CONVENIENCE SETTINGS */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                  <h3 className="text-xs font-bold text-slate-800">きせかえ壁紙テーマ</h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CHAT_WALLPAPERS.map((wp) => {
                    const selected = wallpaperId === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => onChangeWallpaper(wp.id)}
                        aria-pressed={selected}
                        className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-[#06C755] bg-[#06C755]/8 ring-1 ring-[#06C755]'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full border border-black/15 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: wp.swatchColor }}
                        >
                          {selected && (
                            <Check
                              className={`w-3.5 h-3.5 ${wp.darkTextOnBg ? 'text-slate-800' : 'text-white'}`}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {wp.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
                    <h3 className="text-xs font-bold text-slate-800">AI会話要約（直近30件）</h3>
                  </div>
                  <button
                    type="button"
                    disabled={isSummarizing || messages.length === 0}
                    data-testid="ai-room-summary-btn"
                    onClick={() => {
                      setIsSummarizing(true);
                      setAiSummaryError(null);
                      void summarizeRoomMessages(roomName, messages)
                        .then((summary) => setAiSummaryText(summary))
                        .catch((err) =>
                          setAiSummaryError(
                            err instanceof Error ? err.message : '要約の生成に失敗しました'
                          )
                        )
                        .finally(() => setIsSummarizing(false));
                    }}
                    className="min-h-[30px] px-3 rounded-lg bg-gradient-to-r from-[#06C755] to-[#0284C7] hover:opacity-90 disabled:opacity-45 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {isSummarizing ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        <span>要約中...</span>
                      </>
                    ) : (
                      <span>AIで要約する</span>
                    )}
                  </button>
                </div>
                {aiSummaryError && (
                  <p className="text-[11px] text-red-600">{aiSummaryError}</p>
                )}
                {aiSummaryText ? (
                  <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3 space-y-2">
                    <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {aiSummaryText}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void onCreateNote({
                          title: `AI会話要約 (${new Date().toLocaleDateString('ja-JP')})`,
                          body: aiSummaryText,
                          checklist: [],
                        })
                      }
                      className="min-h-[28px] px-2.5 rounded-lg bg-white border border-sky-300 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
                    >
                      この要約をノートに保存
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    長くなったトークの決定事項や要点をAIが箇条書きでまとめます。
                  </p>
                )}
              </div>

              {roomType === 'group' && (onRenameGroup || onAddGroupMembers || onOpenGroupMembersModal) && (
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#52709E]" aria-hidden="true" />
                      <h3 className="text-xs font-bold text-slate-800">
                        グループ管理（メンバー {roomMemberIds.length}人）
                      </h3>
                    </div>
                    {onOpenGroupMembersModal && (
                      <button
                        type="button"
                        onClick={onOpenGroupMembersModal}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[#06C755]/10 hover:bg-[#06C755]/20 text-[#059642] text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>検索・一覧・退出</span>
                      </button>
                    )}
                  </div>

                  {onRenameGroup && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = groupNameDraft.trim();
                        if (!clean) return;
                        setIsRenamingGroup(true);
                        void onRenameGroup(clean).finally(() => setIsRenamingGroup(false));
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={groupNameDraft}
                        onChange={(e) => setGroupNameDraft(e.target.value)}
                        maxLength={MAX_ROOM_NAME_LENGTH}
                        aria-label="グループ名を変更"
                        placeholder="新しいグループ名"
                        className="flex-1 min-w-0 min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isRenamingGroup || !groupNameDraft.trim()}
                        className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        {isRenamingGroup ? '変更中' : '名前保存'}
                      </button>
                    </form>
                  )}

                  {onAddGroupMembers && (() => {
                    const mergedUsers = collectDiscoveredUsers({
                      selfProfile: {
                        userId: myUserId,
                        nickname: '自分',
                        statusMessage: '',
                        avatarUrl: '',
                      },
                      friends,
                      rooms: [],
                      recentAccounts: [],
                      roomPresence,
                      allUsers,
                    });
                    const invitable = mergedUsers.filter(
                      (u) =>
                        u.userId !== myUserId &&
                        u.userId !== AI_FRIEND_USER_ID &&
                        !roomMemberIds.includes(u.userId)
                    );
                    if (invitable.length === 0) {
                      return onOpenGroupMembersModal ? (
                        <button
                          type="button"
                          onClick={onOpenGroupMembersModal}
                          className="w-full min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          u_IDを指定してメンバーを追加する
                        </button>
                      ) : null;
                    }
                    return (
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                          <UserPlus className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                          <span>メンバーをグループに追加 ({invitable.length}人)</span>
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto chat-scroll">
                          {invitable.map((u) => {
                            const selected = selectedNewMemberIds.includes(u.userId);
                            const label = friendAliases[u.userId] || u.nickname;
                            return (
                              <button
                                key={u.userId}
                                type="button"
                                onClick={() =>
                                  setSelectedNewMemberIds((prev) =>
                                    prev.includes(u.userId)
                                      ? prev.filter((id) => id !== u.userId)
                                      : [...prev, u.userId]
                                  )
                                }
                                className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                                  selected
                                    ? 'bg-[#06C755] text-white border-[#06C755]'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {selected ? `✓ ${label}` : `+ ${label}`}
                              </button>
                            );
                          })}
                        </div>
                        {selectedNewMemberIds.length > 0 && (
                          <button
                            type="button"
                            disabled={isAddingMembers}
                            onClick={() => {
                              setIsAddingMembers(true);
                              void onAddGroupMembers(selectedNewMemberIds)
                                .then(() => setSelectedNewMemberIds([]))
                                .finally(() => setIsAddingMembers(false));
                            }}
                            className="w-full min-h-[36px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            {isAddingMembers
                              ? '追加中...'
                              : `${selectedNewMemberIds.length}人をグループに追加する`}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800">ルーム管理・書き出し</h3>

                <button
                  type="button"
                  onClick={onToggleMuteRoom}
                  aria-pressed={isMuted}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {isMuted ? (
                      <BellOff className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    ) : (
                      <Bell className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                    )}
                    <span>トーク通知の消音（ミュート）</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      isMuted ? 'bg-slate-200 text-slate-700' : 'bg-[#06C755]/15 text-[#059642]'
                    }`}
                  >
                    {isMuted ? '消音中' : '通知オン'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onDownloadTranscript}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-[#52709E]" aria-hidden="true" />
                    <span>トーク履歴をテキスト保存 (.txt)</span>
                  </span>
                  <span className="text-[11px] text-slate-400">{messages.length}件</span>
                </button>
              </div>

              {/* Feature #12: Fair Roulette Widget */}
              <div
                data-testid="room-roulette-card"
                className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Dices className="w-4 h-4 text-purple-600" aria-hidden="true" />
                    <h3 className="text-xs font-bold text-slate-800">フェア抽選・ルーレット</h3>
                  </div>
                  {roomPresence.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        const names = Array.from(
                          new Set(roomPresence.map((p) => p.nickname).filter(Boolean))
                        );
                        if (names.length >= 2) {
                          setRouletteInput(names.join(', '));
                        }
                      }}
                      className="text-[11px] font-semibold text-purple-700 hover:underline cursor-pointer"
                    >
                      入室メンバーを読み込む
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={rouletteInput}
                  onChange={(e) => setRouletteInput(e.target.value)}
                  placeholder="候補をカンマまたは改行区切りで入力..."
                  aria-label="ルーレット候補"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-purple-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const items = rouletteInput
                        .split(/[\n,、]+/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const picked = spinRouletteChoice(items);
                      if (picked) {
                        setRouletteResult({ winner: picked.winner, total: picked.total });
                      }
                    }}
                    className="flex-1 min-h-[36px] rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ルーレットを回す</span>
                  </button>
                  {rouletteResult && onSendTextDirect && (
                    <button
                      type="button"
                      onClick={() => {
                        void onSendTextDirect(
                          `🎯 ルーレット抽選（${rouletteResult.total}候補）→ **${rouletteResult.winner}** が選ばれました！`
                        );
                        onClose();
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>結果を送信</span>
                    </button>
                  )}
                </div>
                {rouletteResult && (
                  <div className="rounded-xl bg-purple-50 border border-purple-200 px-3 py-2 text-xs font-bold text-purple-900">
                    🎯 当選結果: {rouletteResult.winner} （全{rouletteResult.total}候補）
                  </div>
                )}
              </div>

              {/* Feature #17: Room Analytics Dashboard */}
              <div
                data-testid="room-stats-card"
                className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
                  <h3 className="text-xs font-bold text-slate-800">トーク統計ダッシュボード</h3>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
                    <p className="text-base font-extrabold text-slate-900 tabular-nums">
                      {roomStats.totalMessages}
                    </p>
                    <p className="text-[10px] text-slate-500">総メッセージ</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
                    <p className="text-base font-extrabold text-[#059642] tabular-nums">
                      {roomStats.reactionCount}
                    </p>
                    <p className="text-[10px] text-slate-500">リアクション</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
                    <p className="text-base font-extrabold text-sky-600 tabular-nums">
                      {roomStats.activeSendersCount}
                    </p>
                    <p className="text-[10px] text-slate-500">参加発言者</p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  テキスト {roomStats.textCount} · 画像 {roomStats.imageCount} · 動画{' '}
                  {roomStats.videoCount} · スタンプ {roomStats.stickerCount} · ボイス{' '}
                  {roomStats.voiceCount}
                </p>
                {onOpenUtilitySuite && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenUtilitySuite();
                    }}
                    className="w-full min-h-[36px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5 text-[#8DE055]" aria-hidden="true" />
                    <span>便利ツールスイート（QR・チーム分け・予定・文字数）</span>
                  </button>
                )}
                {roomStats.topSpeakers.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-100">
                    <p className="text-[10px] font-bold text-slate-500">発言ランキング Top5</p>
                    {roomStats.topSpeakers.map((sp, i) => (
                      <div key={sp.senderId} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-800 truncate">
                            {i + 1}. {sp.senderName}
                          </span>
                          <span className="text-slate-500 tabular-nums shrink-0">
                            {sp.count}件 ({sp.percent}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#06C755] to-[#0284C7]"
                            style={{ width: `${Math.max(4, sp.percent)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Convenience Widget: Split Bill Calculator */}
              <div
                data-testid="room-splitbill-card"
                className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-[#059642]" aria-hidden="true" />
                  <h3 className="text-xs font-bold text-slate-800">割り勘・精算計算</h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="split-bill-total"
                      className="block text-[10px] font-bold text-slate-500 mb-1"
                    >
                      合計金額 (円)
                    </label>
                    <input
                      id="split-bill-total"
                      type="number"
                      min={0}
                      step={100}
                      value={billTotalInput}
                      onChange={(e) => setBillTotalInput(e.target.value)}
                      className="w-full min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-900 tabular-nums focus:border-[#06C755] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="split-bill-people"
                      className="block text-[10px] font-bold text-slate-500 mb-1"
                    >
                      人数 (人)
                    </label>
                    <input
                      id="split-bill-people"
                      type="number"
                      min={1}
                      max={99}
                      value={billPeopleInput}
                      onChange={(e) => setBillPeopleInput(e.target.value)}
                      className="w-full min-h-[36px] rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-900 tabular-nums focus:border-[#06C755] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'ceil_100', label: '100円単位' },
                      { id: 'ceil_10', label: '10円単位' },
                      { id: 'exact', label: '1円単位' },
                    ] as const
                  ).map((unit) => (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => setBillRounding(unit.id)}
                      className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer ${
                        billRounding === unit.id
                          ? 'bg-[#06C755] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {unit.label}
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#059642] tabular-nums">
                      1人あたり ¥{splitBillSummary.perPersonYen.toLocaleString('ja-JP')}
                    </p>
                    {splitBillSummary.remainderYen > 0 && (
                      <p className="text-[10px] text-emerald-800 tabular-nums">
                        集金計 ¥{splitBillSummary.totalCollectedYen.toLocaleString('ja-JP')} ／
                        お釣り・余り +¥{splitBillSummary.remainderYen.toLocaleString('ja-JP')}
                      </p>
                    )}
                  </div>
                  {onSendTextDirect && splitBillSummary.perPersonYen > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const ppl = Math.max(1, Math.round(Number(billPeopleInput) || 1));
                        const totalVal = Math.max(0, Math.round(Number(billTotalInput) || 0));
                        void onSendTextDirect(
                          `🧾 【割り勘計算】合計 ¥${totalVal.toLocaleString('ja-JP')} ÷ ${ppl}人 ＝ **1人あたり ¥${splitBillSummary.perPersonYen.toLocaleString('ja-JP')}**${splitBillSummary.remainderYen > 0 ? `（お釣り・余り +¥${splitBillSummary.remainderYen.toLocaleString('ja-JP')}）` : ''}`
                        );
                        onClose();
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[#06C755] hover:bg-[#05b34c] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3 h-3" aria-hidden="true" />
                      <span>送信</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Convenience Widget: Focus / Pomodoro Timer */}
              <div
                data-testid="room-timer-card"
                className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Timer className="w-4 h-4 text-sky-600" aria-hidden="true" />
                    <h3 className="text-xs font-bold text-slate-800">集中ポモドーロタイマー</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    {[5, 15, 25].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => {
                          setFocusRunning(false);
                          setFocusMinutes(min);
                          setFocusRemainingSec(min * 60);
                        }}
                        className={`min-h-[26px] px-2 rounded-lg text-[10px] font-bold cursor-pointer ${
                          focusMinutes === min
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {min}分
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900 text-white p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-2xl font-black tabular-nums tracking-tight">
                      {formatCallDuration(focusRemainingSec)}
                    </p>
                    <p className="text-[10px] text-slate-300">
                      {focusRemainingSec === 0
                        ? 'お疲れさまです！タイマー完了'
                        : focusRunning
                          ? '集中カウントダウン中...'
                          : `${focusMinutes}分セット待機中`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (focusRemainingSec === 0) {
                          setFocusRemainingSec(focusMinutes * 60);
                        }
                        setFocusRunning((prev) => !prev);
                      }}
                      aria-label={focusRunning ? 'タイマーを一時停止' : 'タイマーを開始'}
                      className="min-h-[34px] px-3 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {focusRunning ? (
                        <>
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>停止</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>開始</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusRunning(false);
                        setFocusRemainingSec(focusMinutes * 60);
                      }}
                      aria-label="タイマーをリセット"
                      className="min-h-[34px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {onSendTextDirect && (
                  <button
                    type="button"
                    onClick={() => {
                      void onSendTextDirect(
                        `⏱️ 【集中タイマー宣言】これから ${focusMinutes}分間 作業・勉強に集中します！`
                      );
                      onClose();
                    }}
                    className="w-full min-h-[34px] rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>「{focusMinutes}分集中します」をトークに送る</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
