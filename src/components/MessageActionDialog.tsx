import { useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Bookmark,
  Check,
  CheckSquare,
  Copy,
  Crown,
  Eye,
  Forward,
  Languages,
  ListChecks,
  Loader2,
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  Reply,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { translateOrExplainMessage } from '../services/aiService';
import {
  EXTENDED_REACTION_EMOJIS,
  OWNER_REACTION_EMOJIS,
  REACTION_EMOJIS,
  type ChatMessage,
  type TranslateModeId,
} from '../utils/chatLogic';
import { OwnerIdChip, OwnerName } from './OwnerBadge';

interface MessageActionDialogProps {
  message: ChatMessage | null;
  isOwn: boolean;
  myUserId: string;
  isDeleting: boolean;
  isBookmarked?: boolean;
  viewerIsOwner?: boolean;
  canViewUserIds?: boolean;
  knownUserNames?: Record<string, string>;
  onDirectDmUser?: (userId: string, nicknameHint?: string) => void;
  onBanUser?: (userId: string, nicknameHint?: string) => void;
  onReact: (message: ChatMessage, emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onEditMessage?: (message: ChatMessage, newText: string) => Promise<void>;
  onToggleBookmark?: (message: ChatMessage) => void;
  onAiReply?: (message: ChatMessage) => void;
  onSpeakText?: (text: string) => void;
  onPin: (message: ChatMessage) => void;
  onForward: (message: ChatMessage) => void;
  onSaveToKeep?: (message: ChatMessage) => void;
  onAddToTodoNote?: (message: ChatMessage) => void;
  onEnterSelectionMode?: (message: ChatMessage) => void;
  onCopyText: (text: string) => void;
  onUnsend: (message: ChatMessage) => void;
  onClose: () => void;
}

export function MessageActionDialog({
  message,
  isOwn,
  myUserId,
  isDeleting,
  isBookmarked = false,
  viewerIsOwner = false,
  canViewUserIds,
  knownUserNames = {},
  onDirectDmUser,
  onBanUser,
  onReact,
  onReply,
  onEditMessage,
  onToggleBookmark,
  onAiReply,
  onSpeakText,
  onPin,
  onForward,
  onSaveToKeep,
  onAddToTodoNote,
  onEnterSelectionMode,
  onCopyText,
  onUnsend,
  onClose,
}: MessageActionDialogProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [showMoreReactions, setShowMoreReactions] = useState(false);

  const [isTranslating, setIsTranslating] = useState(false);
  const [translationResult, setTranslationResult] = useState<string | null>(null);
  const [translationLabel, setTranslationLabel] = useState<string>('');

  useEffect(() => {
    setIsEditing(false);
    setEditDraft(message?.text ?? '');
    setIsSavingEdit(false);
    setEditError(null);
    setShowMoreReactions(false);
    setIsTranslating(false);
    setTranslationResult(null);
    setTranslationLabel('');
  }, [message?.id, message?.text]);

  if (!message) return null;

  const myCurrentEmoji = message.reactions[myUserId];
  const canDelete = isOwn || viewerIsOwner;
  const canEdit = isOwn && message.type === 'text' && Boolean(onEditMessage);

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onEditMessage) return;
    const clean = editDraft.trim();
    if (!clean) {
      setEditError('メッセージを入力してください');
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);
    try {
      await onEditMessage(message, clean);
      setIsEditing(false);
      onClose();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '編集の保存に失敗しました');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleRunTranslate = async (mode: TranslateModeId, label: string) => {
    if (!message.text) return;
    setIsTranslating(true);
    setTranslationLabel(label);
    setTranslationResult(null);
    try {
      const res = await translateOrExplainMessage(message.text, mode);
      setTranslationResult(res);
    } catch (err) {
      setTranslationResult(err instanceof Error ? err.message : '翻訳に失敗しました');
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="メッセージ操作メニュー"
      onClick={onClose}
      className="fixed inset-0 z-40 bg-black/50 flex items-end md:items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[88dvh] bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            {viewerIsOwner && <Crown className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />}
            <span>メッセージ操作</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="メニューを閉じる"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto chat-scroll">
          {/* Code Inspector Panel: VIP & Owner see sender u_... ID; Owner also sees readBy IDs */}
          {(canViewUserIds ?? viewerIsOwner) && (
            <div
              data-testid="owner-message-inspector"
              className={`px-4 py-3 border-b space-y-2 ${
                viewerIsOwner
                  ? 'bg-gradient-to-br from-amber-50/90 to-slate-50 border-amber-200/80'
                  : 'bg-sky-50/70 border-sky-200/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {viewerIsOwner ? (
                    <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-sky-600 shrink-0" aria-hidden="true" />
                  )}
                  <OwnerName
                    name={message.senderName}
                    isOwner={message.senderIsOwner}
                    isVip={Boolean(message.senderIsVip)}
                    ownerStyle={message.senderOwnerStyle}
                    ownerTitle={message.senderOwnerTitle}
                    compactBadge
                    className="text-xs font-bold text-slate-900"
                  />
                </div>
                <span className="text-[10px] font-mono text-slate-500 shrink-0 tabular-nums">
                  {new Date(message.createdAtMs).toLocaleString('ja-JP', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] font-bold ${viewerIsOwner ? 'text-amber-900' : 'text-sky-900'}`}>
                  送信者コード:
                </span>
                <OwnerIdChip userId={message.senderId} />
              </div>

              {viewerIsOwner && message.readBy.length > 0 && (
                <div className="pt-1 border-t border-amber-200/60 space-y-1">
                  <p className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                    <Eye className="w-3 h-3 text-amber-700" aria-hidden="true" />
                    <span>既読メンバー ({message.readBy.length}人)</span>
                  </p>
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto chat-scroll pr-1">
                    {message.readBy.map((uid) => {
                      const label = knownUserNames[uid];
                      return (
                        <span
                          key={uid}
                          className="px-1.5 py-0.5 rounded bg-white border border-amber-200/80 text-[10px] font-mono text-slate-700"
                        >
                          {label && label !== uid ? `${label} (${uid})` : uid}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Non-owner Read Members Inspector */}
          {!viewerIsOwner && message.readBy.length > 0 && (
            <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-100 space-y-1">
              <p className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                <span>既読メンバー ({message.readBy.length}人)</span>
              </p>
              <div className="flex flex-wrap gap-1">
                {message.readBy.map((uid) => (
                  <span
                    key={uid}
                    className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                  >
                    {knownUserNames[uid] || 'メンバー'}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Inline Edit Mode */}
          {isEditing && (
            <form
              onSubmit={(e) => void handleSaveEdit(e)}
              className="p-3 bg-emerald-50/60 border-b border-emerald-200 space-y-2"
            >
              <label htmlFor="edit-message-input" className="block text-[11px] font-bold text-[#059642]">
                メッセージを編集
              </label>
              <textarea
                id="edit-message-input"
                rows={3}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="w-full rounded-xl border border-emerald-300 bg-white p-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#06C755]"
              />
              {editError && <p className="text-[11px] text-red-600 font-medium">{editError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="min-h-[34px] px-3 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="min-h-[34px] px-3.5 rounded-lg bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSavingEdit ? '保存中...' : '保存'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Emoji Reaction Picker */}
          <div className="px-3 py-3 border-b border-slate-100 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-around">
              {REACTION_EMOJIS.map((emoji) => {
                const active = myCurrentEmoji === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onReact(message, emoji)}
                    aria-label={`リアクション ${emoji}`}
                    aria-pressed={active}
                    className={`w-10 h-10 rounded-full text-xl flex items-center justify-center transition-transform hover:scale-110 active:scale-95 cursor-pointer ${
                      active ? 'bg-[#06C755]/20 ring-2 ring-[#06C755]' : 'hover:bg-white'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowMoreReactions((prev) => !prev)}
                aria-label="その他の絵文字リアクションを開く"
                aria-expanded={showMoreReactions}
                data-testid="toggle-extended-reactions-btn"
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                  showMoreReactions
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {showMoreReactions && (
              <div
                data-testid="extended-reactions-grid"
                className="grid grid-cols-8 gap-1 pt-2 border-t border-slate-200/70"
              >
                {EXTENDED_REACTION_EMOJIS.map((emoji) => {
                  const active = myCurrentEmoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onReact(message, emoji)}
                      aria-label={`リアクション ${emoji}`}
                      aria-pressed={active}
                      className={`h-9 rounded-lg text-lg flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                        active ? 'bg-[#06C755]/20 ring-2 ring-[#06C755]' : 'hover:bg-white'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            )}
            {viewerIsOwner && (
              <div className="pt-1.5 border-t border-amber-200/60">
                <p className="text-[10px] font-bold text-amber-800 px-1 mb-1">
                  👑 オーナー専用リアクション
                </p>
                <div className="flex items-center justify-around">
                  {OWNER_REACTION_EMOJIS.map((emoji) => {
                    const active = myCurrentEmoji === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => onReact(message, emoji)}
                        aria-label={`オーナーリアクション ${emoji}`}
                        aria-pressed={active}
                        className={`w-9 h-9 rounded-full text-lg flex items-center justify-center transition-transform hover:scale-110 active:scale-95 cursor-pointer ${
                          active ? 'bg-amber-200 ring-2 ring-amber-500' : 'hover:bg-amber-50'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="p-2 space-y-1">
            <button
              type="button"
              onClick={() => onReply(message)}
              className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Reply className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>リプライ（引用返信）</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditDraft(message.text);
                  setIsEditing((prev) => !prev);
                }}
                data-testid="edit-message-btn"
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                <span>メッセージを編集</span>
              </button>
            )}

            {onToggleBookmark && (
              <button
                type="button"
                onClick={() => onToggleBookmark(message)}
                data-testid="toggle-bookmark-btn"
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Star
                  className={`w-4 h-4 ${
                    isBookmarked ? 'text-amber-500 fill-amber-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{isBookmarked ? 'スターを解除' : 'スター（しおり）保存'}</span>
              </button>
            )}

            {viewerIsOwner &&
              !isOwn &&
              message.senderId.startsWith('u_') &&
              onDirectDmUser && (
                <button
                  type="button"
                  onClick={() => onDirectDmUser(message.senderId, message.senderName)}
                  className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-semibold text-amber-900 bg-amber-50/80 hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>この人と直接DMを開く</span>
                </button>
              )}

            {viewerIsOwner &&
              !isOwn &&
              message.senderId.startsWith('u_') &&
              onBanUser && (
                <button
                  type="button"
                  onClick={() => onBanUser(message.senderId, message.senderName)}
                  className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-semibold text-rose-700 bg-rose-50/80 hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  <Ban className="w-4 h-4 text-rose-600" aria-hidden="true" />
                  <span>この人を一定期間BANする</span>
                </button>
              )}

            {!isOwn && message.type === 'text' && message.text && onAiReply && (
              <button
                type="button"
                onClick={() => onAiReply(message)}
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-sky-700 bg-sky-50/60 hover:bg-sky-100/70 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-sky-600" aria-hidden="true" />
                <span>AIで返信候補を作る</span>
              </button>
            )}

            {/* Inline AI Translate / Explain */}
            {message.type === 'text' && message.text && (
              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                  <Languages className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" />
                  <span>AI翻訳・わかりやすく解説</span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => void handleRunTranslate('ja', '日本語訳')}
                    className="flex-1 min-h-[30px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    日本語訳
                  </button>
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => void handleRunTranslate('en', '英語訳')}
                    className="flex-1 min-h-[30px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    英語訳
                  </button>
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => void handleRunTranslate('explain', '解説')}
                    className="flex-1 min-h-[30px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    意味解説
                  </button>
                </div>
                {isTranslating && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#06C755]" aria-hidden="true" />
                    <span>{translationLabel}を作成中...</span>
                  </div>
                )}
                {translationResult && (
                  <div className="rounded-lg bg-white border border-sky-200 p-2 text-xs text-slate-800 whitespace-pre-wrap">
                    <p className="text-[10px] font-bold text-[#0284C7] mb-0.5">{translationLabel}</p>
                    <p>{translationResult}</p>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => onForward(message)}
              className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Forward className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>別のトークへ転送</span>
            </button>

            {onSaveToKeep && (
              <button
                type="button"
                onClick={() => onSaveToKeep(message)}
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Bookmark className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
                <span>Keepメモに保存</span>
              </button>
            )}

            {onAddToTodoNote && (
              <button
                type="button"
                onClick={() => onAddToTodoNote(message)}
                data-testid="add-to-todo-note-btn"
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <ListChecks className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>共有ノートのToDoに追加</span>
              </button>
            )}

            {onEnterSelectionMode && (
              <button
                type="button"
                onClick={() => onEnterSelectionMode(message)}
                data-testid="enter-selection-mode-btn"
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <CheckSquare className="w-4 h-4 text-sky-600" aria-hidden="true" />
                <span>メッセージを選択（一括操作）</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onPin(message)}
              className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Pin className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>トーク上部にピン留め</span>
            </button>

            {message.type === 'text' && message.text && (
              <>
                <button
                  type="button"
                  onClick={() => onCopyText(message.text)}
                  className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <span>テキストをコピー</span>
                </button>

                {onSpeakText && (
                  <button
                    type="button"
                    onClick={() => onSpeakText(message.text)}
                    className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    <span>メッセージを読み上げる</span>
                  </button>
                )}
              </>
            )}

            {canDelete && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => onUnsend(message)}
                className="w-full min-h-[44px] px-4 rounded-xl flex items-center gap-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isDeleting
                    ? '削除中...'
                    : isOwn
                      ? '送信取消（双方から削除）'
                      : 'オーナー強制削除（双方から削除）'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
