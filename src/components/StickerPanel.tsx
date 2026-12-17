import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Clock, Eye, ImagePlus, Loader2, Plus, Search, Send, Sparkles, Star, Trash2, X } from 'lucide-react';
import {
  getCustomStickerDefinitions,
  getStickerById,
  searchStickers,
  STICKER_PACKS,
  StickerArt,
  subscribeCustomStickerRegistry,
  upsertCustomStickerInRegistry,
  type StickerDefinition,
  type StickerPackId,
} from '../data/stickers';
import {
  loadFavoriteStickers,
  loadRecentStickers,
  recordRecentSticker,
  toggleFavoriteSticker,
  type ChatUserProfile,
} from '../utils/chatLogic';
import { createCustomSticker, deleteCustomSticker } from '../services/chatService';

interface StickerPanelProps {
  isOpen: boolean;
  previewMode?: boolean;
  burstMode?: boolean;
  burstSentCount?: number;
  currentUserProfile?: ChatUserProfile;
  viewerIsOwner?: boolean;
  onTogglePreviewMode?: () => void;
  onToggleBurstMode?: () => void;
  onClose?: () => void;
  onSelectSticker: (stickerId: string) => void;
}

type PanelTab = StickerPackId | 'fav_recent';

export function StickerPanel({
  isOpen,
  previewMode = false,
  burstMode = false,
  burstSentCount = 0,
  currentUserProfile,
  viewerIsOwner = false,
  onTogglePreviewMode,
  onToggleBurstMode,
  onClose,
  onSelectSticker,
}: StickerPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('pack_sc');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewStickerId, setPreviewStickerId] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteStickers());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentStickers());
  const [customCount, setCustomCount] = useState<number>(() => getCustomStickerDefinitions().length);
  const [registryTick, setRegistryTick] = useState(0);

  // Custom sticker maker state (open to EVERYONE)
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState<string>('');
  const [stickerLabel, setStickerLabel] = useState('');
  const [stickerKeywords, setStickerKeywords] = useState('');
  const [cropSquare, setCropSquare] = useState(true);
  const [isUploadingSticker, setIsUploadingSticker] = useState(false);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeCustomStickerRegistry(() => {
      setCustomCount(getCustomStickerDefinitions().length);
      setRegistryTick((t) => t + 1);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setPreviewStickerId(null);
      setIsCreatorOpen(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (selectedPreviewUrl) {
        URL.revokeObjectURL(selectedPreviewUrl);
      }
    };
  }, [selectedPreviewUrl]);

  const favoriteStickers = useMemo(
    () =>
      favoriteIds
        .map((id) => getStickerById(id))
        .filter((s): s is StickerDefinition => s !== undefined),
    [favoriteIds, registryTick]
  );

  const recentStickers = useMemo(
    () =>
      recentIds
        .map((id) => getStickerById(id))
        .filter((s): s is StickerDefinition => s !== undefined),
    [recentIds, registryTick]
  );

  const visibleStickers = useMemo(() => {
    const q = searchQuery.trim();
    if (q) {
      return searchStickers(q);
    }
    if (activeTab === 'fav_recent') return [];
    return searchStickers('', activeTab);
  }, [activeTab, searchQuery, registryTick]);

  const previewSticker = useMemo(
    () => (previewStickerId ? getStickerById(previewStickerId) : undefined),
    [previewStickerId, registryTick]
  );

  if (!isOpen) return null;

  const sendStickerNow = (stickerId: string) => {
    setRecentIds(recordRecentSticker(stickerId));
    setPreviewStickerId(null);
    onSelectSticker(stickerId);
  };

  const handleStickerTap = (stickerId: string) => {
    if (previewMode && !burstMode) {
      if (previewStickerId === stickerId) {
        sendStickerNow(stickerId);
      } else {
        setPreviewStickerId(stickerId);
      }
      return;
    }
    sendStickerNow(stickerId);
  };

  const handleToggleFavorite = (stickerId: string) => {
    setFavoriteIds(toggleFavoriteSticker(stickerId));
  };

  const handlePickStickerImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCreatorError('画像ファイルを選択してください');
      return;
    }
    if (selectedPreviewUrl) {
      URL.revokeObjectURL(selectedPreviewUrl);
    }
    setSelectedFile(file);
    setSelectedPreviewUrl(URL.createObjectURL(file));
    if (!stickerLabel.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '').slice(0, 20);
      setStickerLabel(base || 'マイスタンプ');
    }
    setCreatorError(null);
  };

  const resetCreatorForm = () => {
    if (selectedPreviewUrl) {
      URL.revokeObjectURL(selectedPreviewUrl);
    }
    setSelectedFile(null);
    setSelectedPreviewUrl('');
    setStickerLabel('');
    setStickerKeywords('');
    setCreatorError(null);
  };

  const handleCreateCustomSticker = async () => {
    if (!selectedFile) {
      setCreatorError('スタンプにする画像を選択してください');
      return;
    }
    if (!currentUserProfile) {
      setCreatorError('プロフィール情報を読み込んでから再度お試しください');
      return;
    }
    setIsUploadingSticker(true);
    setCreatorError(null);
    try {
      const created = await createCustomSticker({
        file: selectedFile,
        label: stickerLabel,
        keywordsRaw: stickerKeywords,
        cropSquare,
        creatorProfile: currentUserProfile,
      });
      upsertCustomStickerInRegistry(created);
      resetCreatorForm();
      setIsCreatorOpen(false);
      setSearchQuery('');
      setActiveTab('pack_custom');
    } catch (err) {
      setCreatorError(err instanceof Error ? err.message : 'スタンプの保存に失敗しました');
    } finally {
      setIsUploadingSticker(false);
    }
  };

  const handleDeleteCustomSticker = async (sticker: StickerDefinition) => {
    try {
      await deleteCustomSticker(sticker.id, sticker.imagePath);
    } catch {
      // ignore non-fatal errors
    }
  };

  const renderStickerCard = (sticker: StickerDefinition) => {
    const isFav = favoriteIds.includes(sticker.id);
    const isPreviewing = previewMode && previewStickerId === sticker.id;
    const canDeleteCustom =
      sticker.pack === 'pack_custom' &&
      (viewerIsOwner || (currentUserProfile && sticker.creatorId === currentUserProfile.userId));

    return (
      <div key={sticker.id} className="relative group">
        <button
          type="button"
          onClick={() => handleStickerTap(sticker.id)}
          aria-label={
            previewMode
              ? isPreviewing
                ? `スタンプ「${sticker.label}」を送信`
                : `スタンプ「${sticker.label}」をプレビュー`
              : `スタンプ「${sticker.label}」を送信`
          }
          title={
            sticker.creatorName
              ? `${sticker.label}（作成: ${sticker.creatorName}）`
              : sticker.label
          }
          className={`w-full flex flex-col items-center justify-center p-1.5 rounded-2xl active:scale-95 transition-all cursor-pointer border ${
            isPreviewing
              ? 'bg-[#06C755]/10 border-[#06C755] ring-2 ring-[#06C755]/30'
              : 'hover:bg-white border-transparent hover:border-slate-200'
          }`}
        >
          <StickerArt stickerId={sticker.id} size={66} />
          <span className="mt-1 text-[10px] text-slate-600 font-medium truncate max-w-full px-1">
            {sticker.label}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleToggleFavorite(sticker.id)}
          aria-label={
            isFav
              ? `スタンプ「${sticker.label}」をお気に入りから外す`
              : `スタンプ「${sticker.label}」をお気に入りに追加`
          }
          aria-pressed={isFav}
          title={isFav ? 'お気に入り解除' : 'お気に入り登録'}
          className={`absolute top-1 right-1 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isFav
              ? 'bg-amber-100 text-amber-500 opacity-100 shadow-xs'
              : 'bg-white/90 text-slate-300 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-amber-500 shadow-xs'
          }`}
        >
          <Star
            className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-500' : ''}`}
            aria-hidden="true"
          />
        </button>

        {canDeleteCustom && (
          <button
            type="button"
            onClick={() => void handleDeleteCustomSticker(sticker)}
            aria-label={`カスタムスタンプ「${sticker.label}」を削除`}
            title="サーバーから削除"
            className="absolute top-1 left-1 w-6 h-6 rounded-full bg-white/90 text-rose-500 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-rose-50 shadow-xs flex items-center justify-center transition-all cursor-pointer"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      role="region"
      data-testid="sticker-panel"
      aria-label="スタンプパネル"
      className="relative shrink-0 h-80 sm:h-[21.5rem] bg-[#F8FAFC] border-t border-slate-200 flex flex-col overflow-visible"
    >
      {/* Hidden File Picker for Custom Sticker Creation */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePickStickerImage}
        aria-label="スタンプにする画像を選択"
      />

      {/* LINE-style Floating Sticker Preview Bar */}
      {previewMode && previewSticker && (
        <div
          role="dialog"
          aria-label="スタンプ送信プレビュー"
          className="absolute bottom-full left-0 right-0 z-30 bg-slate-900/75 backdrop-blur-md text-white px-4 py-2.5 flex items-center justify-between gap-3 border-t border-white/10"
        >
          <button
            type="button"
            onClick={() => sendStickerNow(previewSticker.id)}
            aria-label={`プレビュー中のスタンプ「${previewSticker.label}」を送信`}
            className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer group/prev"
          >
            <div className="bg-white/10 group-hover/prev:bg-white/20 p-1.5 rounded-2xl transition-colors shrink-0">
              <StickerArt stickerId={previewSticker.id} size={84} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{previewSticker.label}</p>
              <p className="text-[11px] text-[#8DE055] font-semibold mt-0.5 flex items-center gap-1">
                <Send className="w-3 h-3" aria-hidden="true" />
                <span>タップしてこのまま送信</span>
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setPreviewStickerId(null)}
            aria-label="プレビューを閉じる"
            className="min-w-[34px] min-h-[34px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top Tabs + Search */}
      <div className="shrink-0 px-2.5 pt-2 pb-1.5 border-b border-slate-200 bg-white space-y-1.5">
        <div className="flex items-center gap-1 overflow-x-auto chat-scroll pb-0.5" role="tablist">
          {STICKER_PACKS.map((pack) => {
            const active = !isCreatorOpen && !searchQuery.trim() && activeTab === pack.id;
            const label =
              pack.id === 'pack_custom'
                ? `みんなのスタンプ (${customCount})`
                : pack.label;
            return (
              <button
                key={pack.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setIsCreatorOpen(false);
                  setSearchQuery('');
                  setActiveTab(pack.id);
                }}
                className={`min-h-[32px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? pack.id === 'pack_custom'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#06C755] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={!isCreatorOpen && !searchQuery.trim() && activeTab === 'fav_recent'}
            onClick={() => {
              setIsCreatorOpen(false);
              setSearchQuery('');
              setActiveTab('fav_recent');
            }}
            className={`min-h-[32px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
              !isCreatorOpen && !searchQuery.trim() && activeTab === 'fav_recent'
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Star className="w-3.5 h-3.5" aria-hidden="true" />
            <span>お気に入り・履歴</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsCreatorOpen((prev) => !prev);
              setCreatorError(null);
            }}
            aria-expanded={isCreatorOpen}
            className={`min-h-[32px] px-3 rounded-full text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
              isCreatorOpen
                ? 'bg-indigo-600 text-white'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>画像から作成</span>
          </button>
        </div>

        {!isCreatorOpen && (
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 flex items-center min-w-0">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="スタンプ検索（例: スパチャ、サメ、ありがとう、OK）"
                aria-label="スタンプを検索"
                className="w-full min-h-[32px] rounded-xl bg-slate-100 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#06C755]/30 border border-transparent focus:border-[#06C755]/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="検索をクリア"
                  className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {onToggleBurstMode && (
              <label
                title="連打モード（送信してもスタンプパネルを閉じません）"
                className={`min-h-[32px] px-2 rounded-xl text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border transition-colors select-none ${
                  burstMode
                    ? 'bg-[#06C755]/12 border-[#06C755] text-[#059642]'
                    : 'bg-slate-100 border-transparent text-slate-600 hover:bg-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={burstMode}
                  onChange={() => {
                    setPreviewStickerId(null);
                    onToggleBurstMode();
                  }}
                  aria-label="スタンプ連打モードを切り替え"
                  data-testid="sticker-panel-burst-checkbox"
                  className="w-3.5 h-3.5 accent-[#06C755] cursor-pointer m-0"
                />
                <span>連打</span>
                {burstMode && burstSentCount > 0 && (
                  <span className="tabular-nums text-[10px] font-extrabold text-[#059642]">
                    ({burstSentCount})
                  </span>
                )}
              </label>
            )}

            {onTogglePreviewMode && !burstMode && (
              <button
                type="button"
                role="switch"
                aria-checked={previewMode}
                onClick={() => {
                  setPreviewStickerId(null);
                  onTogglePreviewMode();
                }}
                aria-label="スタンプ送信前プレビューを切り替え"
                title="誤爆防止の送信前プレビュー"
                className={`min-h-[32px] px-2 rounded-xl text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  previewMode
                    ? 'bg-[#06C755]/12 border-[#06C755] text-[#059642]'
                    : 'bg-slate-100 border-transparent text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden xs:inline sm:inline">確認</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="スタンプパネルを閉じる"
                data-testid="sticker-panel-close-btn"
                className="min-w-[32px] min-h-[32px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Custom Sticker Maker OR Sticker Grid */}
      <div className="flex-1 overflow-y-auto chat-scroll p-2.5">
        {isCreatorOpen ? (
          <div
            data-testid="custom-sticker-creator-form"
            className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5 shadow-2xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                  <span>誰でも使える共有スタンプを作成</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  保存したスタンプはサーバーに保存され、全員がいつでも送れます
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetCreatorForm();
                  setIsCreatorOpen(false);
                }}
                aria-label="スタンプ作成を閉じる"
                className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {creatorError && (
              <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                {creatorError}
              </div>
            )}

            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-20 h-20 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50 flex flex-col items-center justify-center shrink-0 overflow-hidden cursor-pointer transition-colors"
                aria-label="スタンプ画像を選択"
              >
                {selectedPreviewUrl ? (
                  <img
                    src={selectedPreviewUrl}
                    alt="選択中のスタンプ画像"
                    className={`w-full h-full ${cropSquare ? 'object-cover' : 'object-contain'}`}
                  />
                ) : (
                  <>
                    <ImagePlus className="w-6 h-6 text-indigo-500 mb-1" aria-hidden="true" />
                    <span className="text-[10px] font-bold text-indigo-700">画像を選ぶ</span>
                  </>
                )}
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <input
                  type="text"
                  value={stickerLabel}
                  onChange={(e) => setStickerLabel(e.target.value)}
                  maxLength={32}
                  placeholder="スタンプ名（例: いいね！、推しの笑顔）"
                  aria-label="スタンプ名"
                  className="w-full min-h-[34px] rounded-xl bg-slate-50 border border-slate-200 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
                <input
                  type="text"
                  value={stickerKeywords}
                  onChange={(e) => setStickerKeywords(e.target.value)}
                  maxLength={60}
                  placeholder="検索キーワード（スペース区切り・例: 最高 草 ありがとう）"
                  aria-label="検索キーワード"
                  className="w-full min-h-[34px] rounded-xl bg-slate-50 border border-slate-200 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setCropSquare((v) => !v)}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                      cropSquare
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    {cropSquare ? '比率: 正方形トリミング' : '比率: 元の比率を保つ'}
                  </button>

                  <button
                    type="button"
                    disabled={!selectedFile || isUploadingSticker}
                    onClick={() => void handleCreateCustomSticker()}
                    className="min-h-[34px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {isUploadingSticker ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>保存中…</span>
                      </>
                    ) : (
                      <span>サーバーに保存</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : searchQuery.trim() ? (
          visibleStickers.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              「{searchQuery}」に一致するスタンプがありません
            </div>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
              {visibleStickers.map(renderStickerCard)}
            </div>
          )
        ) : activeTab === 'pack_custom' ? (
          visibleStickers.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-slate-500 gap-2">
              <ImagePlus className="w-6 h-6 text-emerald-500" aria-hidden="true" />
              <p className="font-semibold text-slate-700">まだみんなのスタンプがありません</p>
              <p>右上の「+ 画像から作成」から好きな画像をサーバーに保存して、全員で使えます！</p>
              <button
                type="button"
                onClick={() => setIsCreatorOpen(true)}
                className="min-h-[34px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
              >
                + 最初のスタンプを作る
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold text-emerald-700">
                  サーバー保存済み・全ユーザー共有 ({visibleStickers.length}個)
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreatorOpen(true)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  + 追加する
                </button>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
                {visibleStickers.map(renderStickerCard)}
              </div>
            </div>
          )
        ) : activeTab === 'fav_recent' ? (
          favoriteStickers.length === 0 && recentStickers.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-slate-500 gap-1">
              <Star className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <p className="font-semibold text-slate-700">お気に入りや送信履歴がまだありません</p>
              <p>スタンプ右上の★で登録したり、スタンプを送るとここに表示されます。</p>
            </div>
          ) : (
            <div className="space-y-3">
              {favoriteStickers.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-amber-700 flex items-center gap-1 mb-1.5 px-1">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                    <span>お気に入り ({favoriteStickers.length})</span>
                  </p>
                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
                    {favoriteStickers.map(renderStickerCard)}
                  </div>
                </div>
              )}
              {recentStickers.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1 mb-1.5 px-1">
                    <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    <span>最近使ったスタンプ ({recentStickers.length})</span>
                  </p>
                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
                    {recentStickers.map(renderStickerCard)}
                  </div>
                </div>
              )}
            </div>
          )
        ) : (
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
            {visibleStickers.map(renderStickerCard)}
          </div>
        )}
      </div>
    </div>
  );
}
