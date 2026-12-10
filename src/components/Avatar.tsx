import { useState } from 'react';
import {
  getAvatarInfo,
  getOwnerStyleConfig,
  VIP_STYLE_CONFIG,
  type OwnerStyleId,
} from '../utils/chatLogic';

interface AvatarProps {
  name: string;
  userId: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOwner?: boolean;
  isVip?: boolean;
  ownerStyle?: OwnerStyleId;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
};

const RING_PADDING: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'p-[2px]',
  md: 'p-[2.5px]',
  lg: 'p-[3px]',
  xl: 'p-[3.5px]',
};

const CORNER_BADGE_SIZE: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-3.5 h-3.5 text-[8px] -top-1 -right-1',
  md: 'w-4 h-4 text-[9px] -top-1 -right-1',
  lg: 'w-5 h-5 text-[10px] -top-1 -right-1',
  xl: 'w-6 h-6 text-xs -top-1 -right-1',
};

export function Avatar({
  name,
  userId,
  avatarUrl = '',
  size = 'md',
  isOwner = false,
  isVip = false,
  ownerStyle,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const info = getAvatarInfo(name, userId);
  const sizeClass = SIZE_CLASSES[size];
  const hasHaloFrame = isOwner || isVip;

  const innerAvatar =
    avatarUrl && !imgFailed ? (
      <img
        src={avatarUrl}
        alt={`${name}のアイコン`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-black/10 select-none ${
          hasHaloFrame ? 'ring-2 ring-white' : ''
        } ${!hasHaloFrame ? className : ''}`}
      />
    ) : (
      <div
        aria-hidden="true"
        className={`${sizeClass} rounded-full flex items-center justify-center font-bold shrink-0 select-none shadow-xs ${
          hasHaloFrame ? 'ring-2 ring-white' : ''
        } ${!hasHaloFrame ? className : ''}`}
        style={{ backgroundColor: info.bgColor, color: info.textColor }}
      >
        {info.initial}
      </div>
    );

  if (isOwner) {
    const styleCfg = getOwnerStyleConfig(ownerStyle);

    return (
      <div
        data-testid="owner-avatar-frame"
        className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
        style={{ boxShadow: styleCfg.glowShadow }}
      >
        <span
          aria-hidden="true"
          className="absolute -inset-[4px] rounded-full owner-aura-pulse blur-[3px] opacity-65 pointer-events-none"
          style={{ background: styleCfg.ringBg }}
        />
        <span
          aria-hidden="true"
          className="absolute -inset-[2px] rounded-full owner-halo-ring-outer opacity-80 pointer-events-none border border-amber-200/70"
          style={{
            background:
              'conic-gradient(from 180deg, rgba(255,255,255,0.85), transparent 35%, rgba(251,191,36,0.9), transparent 75%, rgba(255,255,255,0.85))',
          }}
        />
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full owner-halo-ring ${RING_PADDING[size]}`}
          style={{ background: styleCfg.ringBg }}
        />
        <div className={`relative z-10 rounded-full ${RING_PADDING[size]}`}>
          {innerAvatar}
        </div>
        <span
          aria-hidden="true"
          className={`absolute z-20 ${CORNER_BADGE_SIZE[size]} rounded-full bg-gradient-to-br from-slate-900 to-slate-800 border-[1.5px] border-amber-200 ring-1 ring-amber-400/60 flex items-center justify-center shadow-md leading-none select-none`}
        >
          {styleCfg.badgeIcon}
        </span>
      </div>
    );
  }

  if (isVip) {
    return (
      <div
        data-testid="vip-avatar-frame"
        className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
        style={{ boxShadow: VIP_STYLE_CONFIG.glowShadow }}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full vip-prism-ring ${RING_PADDING[size]}`}
          style={{ background: VIP_STYLE_CONFIG.ringBg }}
        />
        <div className={`relative z-10 rounded-full ${RING_PADDING[size]}`}>
          {innerAvatar}
        </div>
        <span
          aria-hidden="true"
          className={`absolute z-20 ${CORNER_BADGE_SIZE[size]} rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 border border-sky-100 flex items-center justify-center shadow-sm leading-none select-none`}
        >
          {VIP_STYLE_CONFIG.icon}
        </span>
      </div>
    );
  }

  return innerAvatar;
}

