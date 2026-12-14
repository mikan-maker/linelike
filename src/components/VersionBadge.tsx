import { useState } from 'react';
import { History, Sparkles, X } from 'lucide-react';
import { APP_CHANGELOG, APP_VERSION } from '../utils/chatLogic';

interface VersionBadgeProps {
  hasActiveRoom?: boolean;
  isOnboarding?: boolean;
  isWideTab?: boolean;
}

export function VersionBadge({
  hasActiveRoom = false,
  isOnboarding = false,
  isWideTab = false,
}: VersionBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);

  const positionClass = isOnboarding
    ? 'inline-flex bottom-3 right-3'
    : hasActiveRoom
      ? 'hidden md:inline-flex bottom-[106px] right-3'
      : isWideTab
        ? 'inline-flex bottom-[68px] right-3'
        : 'inline-flex bottom-[68px] md:bottom-3 right-3';

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        data-testid="version-badge-btn"
        aria-label={`アプリバージョン ${APP_VERSION}（クリックで更新履歴）`}
        className={`fixed ${positionClass} z-30 items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/75 hover:bg-slate-900/95 text-white/95 backdrop-blur-md border border-white/15 shadow-sm text-[11px] font-mono font-bold tracking-wide transition-all cursor-pointer select-none`}
      >
        <Sparkles className="w-3 h-3 text-[#8DE055]" aria-hidden="true" />
        <span>{APP_VERSION}</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="version-changelog-title"
          onClick={() => setIsOpen(false)}
        >
          <div
            data-testid="version-changelog-modal"
            className="w-full max-w-lg max-h-[85vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-5 py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#06C755]/20 border border-[#06C755]/40 text-[#8DE055] flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 id="version-changelog-title" className="text-sm font-black tracking-tight">
                    アップデート履歴 ({APP_VERSION})
                  </h2>
                  <p className="text-[11px] text-white/75 truncate">
                    これまでの大型機能追加の歩み
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="閉じる"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto chat-scroll p-4 space-y-3 bg-slate-50">
              {APP_CHANGELOG.map((entry, idx) => (
                <article
                  key={entry.version}
                  className={`rounded-2xl p-4 border ${
                    idx === 0
                      ? 'bg-white border-emerald-300 shadow-sm'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-extrabold ${
                        idx === 0
                          ? 'bg-[#06C755] text-white'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {entry.version}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {entry.dateLabel}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-slate-900 mb-2">
                    {entry.title}
                  </h3>
                  <ul className="space-y-1">
                    {entry.highlights.map((h) => (
                      <li
                        key={h}
                        className="text-[11px] text-slate-600 leading-relaxed flex items-start gap-1.5"
                      >
                        <span className="text-[#06C755] font-bold shrink-0">•</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
