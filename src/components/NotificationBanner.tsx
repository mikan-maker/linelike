import { BellRing, ChevronRight, X } from 'lucide-react';
import { formatMessageTime } from '../utils/chatLogic';

export interface ActiveInAppBanner {
  id: string;
  roomId: string;
  roomName: string;
  roomType: 'passphrase' | 'dm' | 'group';
  senderName: string;
  body: string;
  createdAtMs: number;
}

interface NotificationBannerProps {
  banner: ActiveInAppBanner | null;
  onOpenRoom: (banner: ActiveInAppBanner) => void;
  onDismiss: () => void;
}

export function NotificationBanner({
  banner,
  onOpenRoom,
  onDismiss,
}: NotificationBannerProps) {
  if (!banner) return null;

  return (
    <div
      data-testid="inapp-notification-banner"
      role="status"
      aria-live="polite"
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-0 right-0 z-50 flex justify-center px-3 pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-slate-900 text-white shadow-2xl border border-white/15 px-3.5 py-2.5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => onOpenRoom(banner)}
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-full bg-[#06C755] text-white flex items-center justify-center shrink-0 shadow-xs">
            <BellRing className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white truncate">
                {banner.roomName}
              </span>
              <span className="text-[10px] text-white/60 tabular-nums shrink-0">
                {formatMessageTime(banner.createdAtMs)}
              </span>
            </div>
            <p className="text-xs text-white/85 truncate mt-0.5">
              {banner.senderName && banner.senderName !== banner.roomName
                ? `${banner.senderName}: ${banner.body}`
                : banner.body}
            </p>
          </div>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#8DE055] shrink-0 group-hover:translate-x-0.5 transition-transform">
            <span>開く</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="通知バナーを閉じる"
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:bg-white/15 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
