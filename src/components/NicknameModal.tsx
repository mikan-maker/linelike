import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, LogIn, MessageCircle } from 'lucide-react';
import {
  loadRecentAccounts,
  MAX_NICKNAME_LENGTH,
  type RecentAccount,
} from '../utils/chatLogic';
import { Avatar } from './Avatar';

interface NicknameModalProps {
  initialRoomName?: string;
  inviteUserId?: string | null;
  onComplete: (nickname: string) => Promise<void>;
  onRestoreById: (transferId: string) => Promise<void>;
}

export function NicknameModal({
  initialRoomName,
  inviteUserId,
  onComplete,
  onRestoreById,
}: NicknameModalProps) {
  const [nickname, setNickname] = useState('');
  const [showRestore, setShowRestore] = useState(false);
  const [transferId, setTransferId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [recentAccounts] = useState<RecentAccount[]>(() => loadRecentAccounts());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = nickname.trim();
    if (!cleanName) {
      setError('表示名（ニックネーム）を入力してください');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await onComplete(cleanName);
    } catch (err) {
      setError(err instanceof Error ? err.message : '開始に失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestore = async (targetId: string) => {
    const clean = targetId.trim();
    if (!clean) {
      setError('アカウントID（引き継ぎコード）を入力してください');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await onRestoreById(clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : '再ログインに失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestoreSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleRestore(transferId);
  };

  return (
    <div className="min-h-dvh w-full flex items-center justify-center bg-[#E3EAF4] md:p-6">
      <div className="w-full min-h-dvh md:min-h-0 md:max-w-[440px] md:rounded-3xl bg-[#7494C0] md:shadow-2xl md:border md:border-slate-900/10 flex flex-col justify-center p-6">
        <div className="bg-white rounded-2xl p-6 shadow-lg border border-slate-100">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-2xl bg-[#06C755] flex items-center justify-center text-white shrink-0">
              <MessageCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                トークを始めよう
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                電話番号・メール登録なしですぐ使えます
              </p>
            </div>
          </div>

          {(inviteUserId || initialRoomName) && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
              {inviteUserId
                ? '友達招待リンクからアクセスしました。表示名を入力して友達に追加できます。'
                : `トークルーム「${initialRoomName}」への招待からアクセスしました。`}
            </div>
          )}

          {!showRestore ? (
            <div className="space-y-4">
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="nickname-input"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    表示名（ニックネーム）
                  </label>
                  <input
                    id="nickname-input"
                    type="text"
                    value={nickname}
                    onChange={(e) => {
                      setNickname(e.target.value);
                      if (error) setError('');
                    }}
                    maxLength={MAX_NICKNAME_LENGTH}
                    placeholder="例: たろう"
                    autoFocus
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-[16px] md:text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#06C755] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#06C755]/25"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-50 active:scale-[0.99] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                >
                  <span>{isSubmitting ? '準備中...' : '新規ではじめる'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowRestore(true);
                    setError('');
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogIn className="w-4 h-4 text-[#52709E]" aria-hidden="true" />
                  <span>別のアカウントでログイン（再ログイン）</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {recentAccounts.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-600">保存済みのアカウント</p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto chat-scroll">
                    {recentAccounts.map((acc) => (
                      <button
                        key={acc.userId}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleRestore(acc.userId)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <Avatar
                          name={acc.nickname}
                          userId={acc.userId}
                          avatarUrl={acc.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {acc.nickname}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 truncate">
                            {acc.userId}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#06C755] shrink-0">
                          ログイン
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleRestoreSubmit} className="space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="restore-id-input"
                    className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#52709E]" aria-hidden="true" />
                    <span>アカウントID（引き継ぎコード）</span>
                  </label>
                  <input
                    id="restore-id-input"
                    type="text"
                    value={transferId}
                    onChange={(e) => {
                      setTransferId(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="例: u_..."
                    autoFocus
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-[16px] md:text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#06C755] focus:bg-white focus:outline-none"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-[15px] cursor-pointer"
                >
                  {isSubmitting ? '復元中...' : 'このIDで再ログイン'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowRestore(false);
                    setError('');
                  }}
                  className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  新規作成に戻る
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
