import { useEffect, useMemo, useState } from 'react';
import { Clock, Eye, Search, Send, Star, X } from 'lucide-react';
import {
  getStickerById,
  searchStickers,
  STICKER_PACKS,
  StickerArt,
  type StickerDefinition,
  type StickerPackId,
} from '../data/stickers';
import {
  loadFavoriteStickers,
  loadRecentStickers,
  recordRecentSticker,
  toggleFavoriteSticker,
} from '../utils/chatLogic';

interface StickerPanelProps {
  isOpen: boolean;
  previewMode?: boolean;
  onTogglePreviewMode?: () => void;
  onSelectSticker: (stickerId: string) => void;
}

type PanelTab = StickerPackId | 'fav_recent';

export function StickerPanel({
  isOpen,
  previewMode = false,
  onTogglePreviewMode,
  onSelectSticker,
}: StickerPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('pack_sc');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewStickerId, setPreviewStickerId] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteStickers());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentStickers());

  useEffect(() => {
    if (!isOpen) {
      setPreviewStickerId(null);
    }
  }, [isOpen]);

  const favoriteStickers = useMemo(
    () =>
      favoriteIds
        .map((id) => getStickerById(id))
        .filter((s): s is StickerDefinition => s !== undefined),
    [favoriteIds]
  );

  const recentStickers = useMemo(
    () =>
      recentIds
        .map((id) => getStickerById(id))
        .filter((s): s is StickerDefinition => s !== undefined),
    [recentIds]
  );

  const visibleStickers = useMemo(() => {
    const q = searchQuery.trim();
    if (q) {
      return searchStickers(q);
    }
    if (activeTab === 'fav_recent') return [];
    return searchStickers('', activeTab);
  }, [activeTab, searchQuery]);

  const previewSticker = useMemo(
    () => (previewStickerId ? getStickerById(previewStickerId) : undefined),
    [previewStickerId]
  );

  if (!isOpen) return null;

  const sendStickerNow = (stickerId: string) => {
    setRecentIds(recordRecentSticker(stickerId));
    setPreviewStickerId(null);
    onSelectSticker(stickerId);
  };

  const handleStickerTap = (stickerId: string) => {
    if (previewMode) {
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

  const renderStickerCard = (sticker: StickerDefinition) => {
    const isFav = favoriteIds.includes(sticker.id);
    const isPreviewing = previewMode && previewStickerId === sticker.id;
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
          title={sticker.label}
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
      </div>
    );
  };

  return (
    <div
      role="region"
      aria-label="スタンプパネル"
      className="relative shrink-0 h-72 sm:h-80 bg-[#F8FAFC] border-t border-slate-200 flex flex-col overflow-visible"
    >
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
            const active = !searchQuery.trim() && activeTab === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSearchQuery('');
                  setActiveTab(pack.id);
                }}
                className={`min-h-[32px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#06C755] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {pack.label}
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={!searchQuery.trim() && activeTab === 'fav_recent'}
            onClick={() => {
              setSearchQuery('');
              setActiveTab('fav_recent');
            }}
            className={`min-h-[32px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer ${
              !searchQuery.trim() && activeTab === 'fav_recent'
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Star className="w-3.5 h-3.5" aria-hidden="true" />
            <span>お気に入り・履歴</span>
          </button>
        </div>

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

          {onTogglePreviewMode && (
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
              className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                previewMode
                  ? 'bg-[#06C755]/12 border-[#06C755] text-[#059642]'
                  : 'bg-slate-100 border-transparent text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>プレビュー</span>
            </button>
          )}
        </div>
      </div>

      {/* Sticker Grid */}
      <div className="flex-1 overflow-y-auto chat-scroll p-2.5">
        {searchQuery.trim() ? (
          visibleStickers.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              「{searchQuery}」に一致するスタンプがありません
            </div>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
              {visibleStickers.map(renderStickerCard)}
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
