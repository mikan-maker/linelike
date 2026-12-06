import { useState } from 'react';
import { Bell, Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PWAInstallGuideModal({ isOpen, onClose }: PWAInstallGuideModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-100 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#06C755]/12 text-[#059642] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pwa-guide-title" className="text-base font-bold text-slate-900">
                iPad / iPhone ホーム画面に追加
              </h3>
              <p className="text-xs text-slate-500">
                アプリとして起動すると通知の許可が可能になります
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="手順モーダルを閉じる"
            className="min-w-[36px] min-h-[36px] rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="space-y-2.5 text-xs text-slate-700">
          <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 border border-slate-100">
            <span className="w-5 h-5 rounded-full bg-[#06C755] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
              1
            </span>
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Share className="w-3.5 h-3.5 text-[#52709E]" aria-hidden="true" />
                <span>Safariの「共有（□↑）」ボタンをタップ</span>
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                iPadは画面右上のアドレスバー付近、iPhoneは画面下のツールバーにあります。
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 border border-slate-100">
            <span className="w-5 h-5 rounded-full bg-[#06C755] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
              2
            </span>
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <PlusSquare className="w-3.5 h-3.5 text-[#52709E]" aria-hidden="true" />
                <span>「ホーム画面に追加」を選択して追加</span>
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                メニューを下にスクロールし、「ホーム画面に追加」→右上の「追加」をタップします。
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 border border-slate-100">
            <span className="w-5 h-5 rounded-full bg-[#06C755] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
              3
            </span>
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
                <span>ホーム画面のアイコンから開き、通知を許可</span>
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Safariではなくホーム画面のアイコンから起動し、「設定」タブの「通知を許可する」を押してください（iPadOS / iOS 16.4以降）。
              </p>
            </div>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
        >
          閉じる
        </button>
      </div>
    </div>
  );
}

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
  showGuideFallback?: boolean;
}

export function PWAInstallButton({
  variant = 'compact',
  showGuideFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'card'
            ? 'w-full min-h-[42px] px-3.5 rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors'
            : 'min-h-[34px] px-2.5 rounded-lg bg-[#06C755] hover:bg-[#05b34c] text-white text-[11px] font-semibold flex items-center gap-1 shadow-xs cursor-pointer transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>アプリ追加</span>
      </button>
    );
  }

  if (isIOS || showGuideFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors'
              : 'min-h-[34px] px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0'
          }
        >
          <PlusSquare className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
          <span>{variant === 'card' ? 'iPad / iPhone ホーム画面への追加手順' : 'ホーム追加'}</span>
        </button>

        <PWAInstallGuideModal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
        />
      </>
    );
  }

  return null;
}
