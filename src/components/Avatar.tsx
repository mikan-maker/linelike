import { useState } from 'react';
import {
  getAvatarInfo,
  getOwnerStyleConfig,
  type OwnerStyleId,
} from '../utils/chatLogic';

interface AvatarProps {
  name: string;
  userId: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOwner?: boolean;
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
  ownerStyle,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const info = getAvatarInfo(name, userId);
  const sizeClass = SIZE_CLASSES[size];

  const innerAvatar =
    avatarUrl && !imgFailed ? (
      <img
        src={avatarUrl}
        alt={`${name}のアイコン`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-black/10 select-none ${
          isOwner ? 'ring-2 ring-white' : ''
        } ${!isOwner ? className : ''}`}
      />
    ) : (
      <div
        aria-hidden="true"
        className={`${sizeClass} rounded-full flex items-center justify-center font-bold shrink-0 select-none shadow-xs ${
          isOwner ? 'ring-2 ring-white' : ''
        } ${!isOwner ? className : ''}`}
        style={{ backgroundColor: info.bgColor, color: info.textColor }}
      >
        {info.initial}
      </div>
    );

  if (!isOwner) {
    return innerAvatar;
  }

  const styleCfg = getOwnerStyleConfig(ownerStyle);

  return (
    <div
      data-testid="owner-avatar-frame"
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
      style={{ boxShadow: styleCfg.glowShadow }}
    >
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
        className={`absolute z-20 ${CORNER_BADGE_SIZE[size]} rounded-full bg-slate-900 border border-amber-300 flex items-center justify-center shadow-sm leading-none select-none`}
      >
        {styleCfg.badgeIcon}
      </span>
    </div>
  );
}
