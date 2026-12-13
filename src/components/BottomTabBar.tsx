import { Clapperboard, Gamepad2, MessageCircle, Settings, Users } from 'lucide-react';

export type HomeTab = 'talks' | 'friends' | 'voom' | 'games' | 'settings';

interface BottomTabBarProps {
  activeTab: HomeTab;
  unreadTalkCount: number;
  friendCount: number;
  incomingRequestCount?: number;
  voomCount?: number;
  onSelectTab: (tab: HomeTab) => void;
}

export function BottomTabBar({
  activeTab,
  unreadTalkCount,
  friendCount,
  incomingRequestCount = 0,
  voomCount = 0,
  onSelectTab,
}: BottomTabBarProps) {
  const tabs: Array<{
    id: HomeTab;
    label: string;
    icon: typeof MessageCircle;
    badge?: number;
    alertBadge?: boolean;
  }> = [
    {
      id: 'talks',
      label: 'トーク',
      icon: MessageCircle,
      badge: unreadTalkCount,
      alertBadge: unreadTalkCount > 0,
    },
    {
      id: 'friends',
      label: '友達',
      icon: Users,
      badge: incomingRequestCount > 0 ? incomingRequestCount : friendCount > 0 ? friendCount : undefined,
      alertBadge: incomingRequestCount > 0,
    },
    {
      id: 'voom',
      label: 'VOOM',
      icon: Clapperboard,
      badge: voomCount > 0 ? voomCount : undefined,
    },
    {
      id: 'games',
      label: 'ゲーム',
      icon: Gamepad2,
    },
    {
      id: 'settings',
      label: '設定',
      icon: Settings,
    },
  ];

  return (
    <nav
      aria-label="メインナビゲーション"
      className="shrink-0 bg-white border-t border-slate-200 grid grid-cols-5 h-15 pb-[env(safe-area-inset-bottom)] z-20"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            data-testid={`bottom-tab-${tab.id}`}
            onClick={() => onSelectTab(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
              isActive
                ? 'text-[#06C755]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <div className="relative">
              <Icon
                className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`}
                aria-hidden="true"
              />
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className={`absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                    tab.id === 'friends' && tab.alertBadge
                      ? 'bg-rose-500 text-white'
                      : tab.id === 'talks'
                        ? 'bg-[#06C755] text-white'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.badge > 99 ? '99+' : tab.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
