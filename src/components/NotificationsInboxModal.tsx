import { Bell, BellRing, CheckCheck, ChevronRight, Settings, Trash2, X } from 'lucide-react';
import { formatRoomListTime, type AppNotificationItem } from '../utils/chatLogic';

interface NotificationsInboxModalProps {
  isOpen: boolean;
  items: AppNotificationItem[];
  onClose: () => void;
  onSelectNotification: (item: AppNotificationItem) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onOpenNotificationSettings: () => void;
}

export function NotificationsInboxModal({
  isOpen,
  items,
  onClose,
  onSelectNotification,
  onMarkAllRead,
  onClearAll,
  onOpenNotificationSettings,
}: NotificationsInboxModalProps) {
  if (!isOpen) return null;

  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="通知履歴・お知らせ"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[85dvh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[#06C755] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 truncate">新着通知ボックス</h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#06C755]/15 text-[#059642] text-[10px] font-bold tabular-nums">
                未読 {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNotificationSettings();
              }}
              aria-label="通知設定を開く"
              title="通知・バッジ設定へ"
              className="min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>設定</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="通知ボックスを閉じる"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {items.length > 0 && (
          <div className="shrink-0 px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              disabled={unreadCount === 0}
              className="min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-45 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#06C755]" aria-hidden="true" />
              <span>すべて既読</span>
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-50 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>履歴を空にする</span>
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto chat-scroll divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <BellRing className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-800">新着通知はまだありません</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                別のトークや非表示中にメッセージが届くとここに履歴が記録され、タップですぐトークを開けます。
              </p>
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNotification(item);
                  onClose();
                }}
                className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  item.read ? 'bg-white hover:bg-slate-50' : 'bg-emerald-50/60 hover:bg-emerald-50'
                }`}
              >
                <div className="relative w-10 h-10 rounded-full bg-[#06C755]/15 text-[#059642] flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4" aria-hidden="true" />
                  {!item.read && (
                    <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {item.roomName}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                      {formatRoomListTime(item.createdAtMs)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate mt-0.5">
                    {item.senderName && item.senderName !== item.roomName
                      ? `${item.senderName}: ${item.body}`
                      : item.body}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
