import { useEffect, useMemo, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  Bookmark,
  Calculator,
  Check,
  Copy,
  Download,
  FileText,
  Plus,
  QrCode,
  Send,
  Shuffle,
  Timer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  analyzeTextMetrics,
  calculateSplitBill,
  computeEventCountdown,
  loadEventCountdowns,
  saveEventCountdowns,
  splitMembersIntoTeams,
  type EventCountdownItem,
  type SplitBillRounding,
} from '../utils/chatLogic';

export type UtilityToolTab = 'split' | 'qr' | 'teams' | 'countdown' | 'text';

interface UtilitySuiteModalProps {
  isOpen: boolean;
  initialTab?: UtilityToolTab;
  activeRoomName?: string | null;
  roomParticipantNames?: string[];
  onClose: () => void;
  onSendToChat?: (text: string) => Promise<void>;
  onSaveToKeep?: (text: string) => Promise<void>;
}

const TAX_RATE_OPTIONS = [
  { label: '税調整なし', value: 0 },
  { label: '+8% (軽減税率)', value: 8 },
  { label: '+10% (標準税率)', value: 10 },
] as const;

export function UtilitySuiteModal({
  isOpen,
  initialTab = 'split',
  activeRoomName = null,
  roomParticipantNames = [],
  onClose,
  onSendToChat,
  onSaveToKeep,
}: UtilitySuiteModalProps) {
  const [activeTab, setActiveTab] = useState<UtilityToolTab>(initialTab);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  // Tab 1: Split bill & tax
  const [billBaseYen, setBillBaseYen] = useState('10000');
  const [billPeople, setBillPeople] = useState('4');
  const [billTaxPercent, setBillTaxPercent] = useState<number>(0);
  const [billRounding, setBillRounding] = useState<SplitBillRounding>('ceil_100');

  // Tab 2: Quick QR generator
  const [qrInputText, setQrInputText] = useState('https://d.kuku.lu');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrCopied, setQrCopied] = useState(false);

  // Tab 3: Team / Amida Splitter
  const [membersText, setMembersText] = useState('太郎\n花子\n健太\n美咲');
  const [teamCount, setTeamCount] = useState(2);
  const [splitTeamsResult, setSplitTeamsResult] = useState<
    Array<{ teamName: string; members: string[] }>
  >([]);

  // Tab 4: Event Countdown
  const [countdowns, setCountdowns] = useState<EventCountdownItem[]>(() =>
    loadEventCountdowns()
  );
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  // Tab 5: Text / Byte / Line Counter
  const [counterText, setCounterText] = useState('');
  const [textCopied, setTextCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setStatusFeedback(null);
      setCountdowns(loadEventCountdowns());
      setNowTickMs(Date.now());
    }
  }, [isOpen, initialTab]);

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
    if (!isOpen || activeTab !== 'countdown') return;
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'qr') return;
    const trimmed = qrInputText.trim();
    if (!trimmed) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(trimmed.slice(0, 1200), {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, qrInputText]);

  const billSummary = useMemo(() => {
    const base = Math.max(0, Number(billBaseYen) || 0);
    const taxedTotal = Math.round(base * (1 + billTaxPercent / 100));
    const people = Math.max(1, Math.min(100, Number(billPeople) || 1));
    return {
      taxedTotal,
      people,
      ...calculateSplitBill({
        totalYen: taxedTotal,
        peopleCount: people,
        rounding: billRounding,
      }),
    };
  }, [billBaseYen, billTaxPercent, billPeople, billRounding]);

  const textMetrics = useMemo(() => analyzeTextMetrics(counterText), [counterText]);

  if (!isOpen) return null;

  const dispatchChat = async (text: string, doneLabel: string) => {
    if (!onSendToChat || !text.trim()) return;
    setIsSending(true);
    setStatusFeedback(null);
    try {
      await onSendToChat(text.trim());
      setStatusFeedback(doneLabel);
    } catch {
      setStatusFeedback('送信に失敗しました');
    } finally {
      setIsSending(false);
    }
  };

  const dispatchKeep = async (text: string, doneLabel: string) => {
    if (!onSaveToKeep || !text.trim()) return;
    setIsSending(true);
    setStatusFeedback(null);
    try {
      await onSaveToKeep(text.trim());
      setStatusFeedback(doneLabel);
    } catch {
      setStatusFeedback('Keepメモ保存に失敗しました');
    } finally {
      setIsSending(false);
    }
  };

  const handleRunTeamSplit = () => {
    const parsedMembers = membersText
      .split(/[\n,、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const result = splitMembersIntoTeams(parsedMembers, teamCount);
    setSplitTeamsResult(result);
    setStatusFeedback(
      result.length > 0
        ? `${parsedMembers.length}人を${result.length}チームに分けました`
        : 'メンバーを2人以上入力してください'
    );
  };

  const handleAddCountdown = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = newEventTitle.trim();
    const parsedMs = new Date(newEventDate).getTime();
    if (!cleanTitle || !Number.isFinite(parsedMs)) {
      setStatusFeedback('イベント名と日時を正しく入力してください');
      return;
    }
    const next = saveEventCountdowns([
      {
        id: `cd_${Date.now()}`,
        title: cleanTitle,
        targetAtMs: parsedMs,
      },
      ...countdowns,
    ]);
    setCountdowns(next);
    setNewEventTitle('');
    setStatusFeedback(`「${cleanTitle}」を登録しました`);
  };

  const handleRemoveCountdown = (id: string) => {
    const next = saveEventCountdowns(countdowns.filter((c) => c.id !== id));
    setCountdowns(next);
  };

  const tabs: Array<{ id: UtilityToolTab; label: string; icon: typeof Calculator }> = [
    { id: 'split', label: '割り勘', icon: Calculator },
    { id: 'qr', label: 'QR生成', icon: QrCode },
    { id: 'teams', label: 'チーム分け', icon: Shuffle },
    { id: 'countdown', label: '予定', icon: Timer },
    { id: 'text', label: '文字数', icon: FileText },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="utility-suite-title"
      onClick={onClose}
    >
      <div
        data-testid="utility-suite-modal"
        className="w-full max-w-xl max-h-[88vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-3.5 bg-gradient-to-r from-[#06C755] to-teal-600 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 id="utility-suite-title" className="text-sm font-black tracking-tight">
              便利ツールスイート
            </h2>
            <p className="text-[11px] text-white/85 truncate">
              {activeRoomName
                ? `送信先: ${activeRoomName}`
                : '割り勘・QR・チーム分け・予定・文字数チェック'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Sub-Tabs */}
        <nav
          aria-label="便利ツール切替"
          className="px-3 pt-2.5 pb-2 bg-slate-50 border-b border-slate-200 grid grid-cols-5 gap-1 shrink-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`utility-tab-${tab.id}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  setStatusFeedback(null);
                }}
                aria-selected={active}
                className={`min-h-[38px] px-1.5 py-1 rounded-xl text-[11px] font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex-1 overflow-y-auto chat-scroll p-4 space-y-4">
          {statusFeedback && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800"
            >
              {statusFeedback}
            </div>
          )}

          {/* 1. Split Bill Calculator */}
          {activeTab === 'split' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    合計金額（円）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10_000_000}
                    value={billBaseYen}
                    onChange={(e) => setBillBaseYen(e.target.value)}
                    data-testid="utility-bill-amount"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    人数（人）
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={billPeople}
                    onChange={(e) => setBillPeople(e.target.value)}
                    data-testid="utility-bill-people"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TAX_RATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBillTaxPercent(opt.value)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      billTaxPercent === opt.value
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'ceil_100', label: '100円切り上げ' },
                    { id: 'ceil_10', label: '10円切り上げ' },
                    { id: 'exact', label: '1円単位' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setBillRounding(mode.id)}
                    className={`min-h-[34px] px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      billRounding === mode.id
                        ? 'bg-[#06C755]/15 border-[#06C755] text-[#059642]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div
                data-testid="utility-bill-result"
                className="rounded-2xl bg-slate-900 text-white p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[11px] text-slate-300">1人あたりのお支払い</p>
                  <p className="text-2xl font-black text-[#8DE055] tabular-nums">
                    ¥{billSummary.perPersonYen.toLocaleString('ja-JP')}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-300 space-y-0.5 tabular-nums">
                  <p>税込総額: ¥{billSummary.taxedTotal.toLocaleString('ja-JP')}</p>
                  <p>集金合計: ¥{billSummary.totalCollectedYen.toLocaleString('ja-JP')}</p>
                  <p className="text-amber-300 font-semibold">
                    おつりプール: ¥{billSummary.remainderYen.toLocaleString('ja-JP')}
                  </p>
                </div>
              </div>

              {onSendToChat && (
                <button
                  type="button"
                  disabled={isSending || billSummary.perPersonYen <= 0}
                  onClick={() =>
                    void dispatchChat(
                      `💴 【割り勘メモ】\n合計 ¥${billSummary.taxedTotal.toLocaleString('ja-JP')}${billTaxPercent > 0 ? `（+${billTaxPercent}%税込）` : ''} ÷ ${billSummary.people}人\n👉 1人あたり **¥${billSummary.perPersonYen.toLocaleString('ja-JP')}**（おつり余り ¥${billSummary.remainderYen.toLocaleString('ja-JP')}）`,
                      '割り勘結果をトークに送信しました'
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{activeRoomName ? `「${activeRoomName}」に結果を送信` : 'トークに結果を送信'}</span>
                </button>
              )}
            </div>
          )}

          {/* 2. Instant QR Code Generator */}
          {activeTab === 'qr' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  QRコード化するURL・テキスト
                </label>
                <textarea
                  rows={2}
                  value={qrInputText}
                  onChange={(e) => setQrInputText(e.target.value)}
                  placeholder="https://... や合言葉・メモを入力"
                  data-testid="utility-qr-input"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none resize-none"
                />
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col items-center justify-center gap-2.5">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="生成されたQRコード"
                    data-testid="utility-qr-image"
                    className="w-44 h-44 rounded-xl bg-white p-2 shadow-sm border border-slate-200"
                  />
                ) : (
                  <p className="text-xs text-slate-400 py-10">
                    文字を入力するとQRコードを即座に生成します
                  </p>
                )}

                {qrDataUrl && (
                  <div className="flex flex-wrap gap-2 justify-center">
                    <a
                      href={qrDataUrl}
                      download="linelike-qr.png"
                      className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PNG保存</span>
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(qrInputText);
                          setQrCopied(true);
                          window.setTimeout(() => setQrCopied(false), 1800);
                        } catch {
                          // Ignore clipboard block
                        }
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {qrCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                          <span>コピー済</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>文字コピー</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. Team / Amida Splitter */}
          {activeTab === 'teams' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-slate-700">
                  メンバー名（改行・カンマ区切り）
                </label>
                {roomParticipantNames.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setMembersText(roomParticipantNames.join('\n'))}
                    className="text-[11px] font-bold text-[#059642] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Users className="w-3 h-3" aria-hidden="true" />
                    <span>ルーム参加者を読込 ({roomParticipantNames.length}人)</span>
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                value={membersText}
                onChange={(e) => setMembersText(e.target.value)}
                data-testid="utility-teams-input"
                placeholder={'例:\n太郎\n花子\n健太\n美咲'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">チーム数</span>
                <div className="flex gap-1">
                  {[2, 3, 4, 5, 6].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setTeamCount(cnt)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold border cursor-pointer ${
                        teamCount === cnt
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="utility-teams-run-btn"
                onClick={handleRunTeamSplit}
                className="w-full min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>シャッフルしてチーム分け</span>
              </button>

              {splitTeamsResult.length > 0 && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {splitTeamsResult.map((t) => (
                      <div
                        key={t.teamName}
                        className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1"
                      >
                        <p className="text-xs font-extrabold text-slate-900">{t.teamName}</p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {t.members.join(' / ')}
                        </p>
                      </div>
                    ))}
                  </div>
                  {onSendToChat && (
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() =>
                        void dispatchChat(
                          `🎯 【公平チーム分け結果】\n${splitTeamsResult
                            .map((t) => `・${t.teamName}: ${t.members.join('、')}`)
                            .join('\n')}`,
                          'チーム分け結果をトークに送信しました'
                        )
                      }
                      className="w-full min-h-[40px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>結果をトークに送信</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. Event Countdown */}
          {activeTab === 'countdown' && (
            <div className="space-y-3">
              <form
                onSubmit={handleAddCountdown}
                className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2"
              >
                <p className="text-[11px] font-bold text-slate-700">
                  新しいイベント・締切を追加（端末に自動保存）
                </p>
                <input
                  type="text"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  maxLength={48}
                  placeholder="例: 文化祭・テスト・旅行出発"
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="datetime-local"
                    value={newEventDate}
                    onChange={(e) => setNewEventDate(e.target.value)}
                    className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#06C755] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>追加</span>
                  </button>
                </div>
              </form>

              {countdowns.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  登録済みのカウントダウンはまだありません
                </p>
              ) : (
                <ul className="space-y-2">
                  {countdowns.map((item) => {
                    const info = computeEventCountdown(item.targetAtMs, nowTickMs);
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl bg-white border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {item.title}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {new Date(item.targetAtMs).toLocaleString('ja-JP')}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-lg text-[11px] font-black shrink-0 ${
                            info.isPast
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-emerald-50 text-[#059642]'
                          }`}
                        >
                          {info.label}
                        </span>
                        {onSendToChat && (
                          <button
                            type="button"
                            onClick={() =>
                              void dispatchChat(
                                `⏳ 【カウントダウン】「${item.title}」まで **${info.label}**（${new Date(item.targetAtMs).toLocaleString('ja-JP')}）`,
                                '予定カウントダウンをトークに送信しました'
                              )
                            }
                            aria-label="トークに送信"
                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveCountdown(item.id)}
                          aria-label={`${item.title}を削除`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* 5. Text / UTF-8 Bytes / Line Counter */}
          {activeTab === 'text' && (
            <div className="space-y-3">
              <textarea
                rows={5}
                value={counterText}
                onChange={(e) => setCounterText(e.target.value)}
                data-testid="utility-text-input"
                placeholder="文字数・改行抜き・UTF-8バイト数・行数を即座に計測したい文章を入力してください..."
                className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
              />

              <div
                data-testid="utility-text-metrics"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center"
              >
                <div className="rounded-xl bg-slate-900 text-white p-2.5">
                  <p className="text-[10px] text-slate-300">総文字数</p>
                  <p className="text-lg font-black text-[#8DE055] tabular-nums">
                    {textMetrics.chars}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 text-slate-900 p-2.5">
                  <p className="text-[10px] text-slate-500">空白除く</p>
                  <p className="text-lg font-black tabular-nums">{textMetrics.charsNoSpaces}</p>
                </div>
                <div className="rounded-xl bg-slate-100 text-slate-900 p-2.5">
                  <p className="text-[10px] text-slate-500">行数</p>
                  <p className="text-lg font-black tabular-nums">{textMetrics.lines}</p>
                </div>
                <div className="rounded-xl bg-slate-100 text-slate-900 p-2.5">
                  <p className="text-[10px] text-slate-500">UTF-8バイト</p>
                  <p className="text-lg font-black tabular-nums">{textMetrics.utf8Bytes}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!counterText}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(counterText);
                      setTextCopied(true);
                      window.setTimeout(() => setTextCopied(false), 1800);
                    } catch {
                      // Ignore clipboard block
                    }
                  }}
                  className="flex-1 min-w-[110px] min-h-[38px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {textCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                      <span>コピー済</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>コピー</span>
                    </>
                  )}
                </button>
                {onSaveToKeep && (
                  <button
                    type="button"
                    disabled={isSending || !counterText.trim()}
                    onClick={() => void dispatchKeep(counterText, 'Keepメモに下書きを保存しました')}
                    className="flex-1 min-w-[110px] min-h-[38px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5 text-[#8DE055]" aria-hidden="true" />
                    <span>Keepに保存</span>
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
