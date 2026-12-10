import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  DEFAULT_OWNER_TITLE,
  getOwnerStyleConfig,
  VIP_BADGE_LABEL,
  VIP_STYLE_CONFIG,
  type OwnerStyleId,
} from '../utils/chatLogic';

interface OwnerBadgeChipProps {
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  compact?: boolean;
}

export function OwnerBadgeChip({
  ownerStyle,
  ownerTitle,
  compact = false,
}: OwnerBadgeChipProps) {
  const cfg = getOwnerStyleConfig(ownerStyle);
  const label = ownerTitle?.trim() || DEFAULT_OWNER_TITLE;

  return (
    <span
      data-testid="owner-badge-chip"
      className={`inline-flex items-center gap-0.5 rounded-md font-black tracking-wider shrink-0 leading-none select-none ${cfg.badgeClass} ${
        compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      <span aria-hidden="true">{cfg.badgeIcon}</span>
      <span>{label}</span>
    </span>
  );
}

interface VipBadgeChipProps {
  compact?: boolean;
}

export function VipBadgeChip({ compact = false }: VipBadgeChipProps) {
  return (
    <span
      data-testid="vip-badge-chip"
      className={`inline-flex items-center gap-0.5 rounded-md font-extrabold tracking-wider shrink-0 leading-none select-none ${VIP_STYLE_CONFIG.badgeClass} ${
        compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      <span aria-hidden="true">{VIP_STYLE_CONFIG.icon}</span>
      <span>{VIP_BADGE_LABEL}</span>
    </span>
  );
}

interface OwnerNameProps {
  name: string;
  isOwner?: boolean;
  isVip?: boolean;
  ownerStyle?: OwnerStyleId;
  ownerTitle?: string;
  onDarkBg?: boolean;
  compactBadge?: boolean;
  className?: string;
}

export function OwnerName({
  name,
  isOwner = false,
  isVip = false,
  ownerStyle,
  ownerTitle,
  onDarkBg = false,
  compactBadge = false,
  className = '',
}: OwnerNameProps) {
  if (isOwner) {
    const cfg = getOwnerStyleConfig(ownerStyle);
    return (
      <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
        <span
          data-testid="owner-luxury-name"
          className={`truncate ${onDarkBg ? cfg.nameOnDarkClass : cfg.nameClass} ${className}`}
        >
          {name}
        </span>
        <OwnerBadgeChip ownerStyle={ownerStyle} ownerTitle={ownerTitle} compact={compactBadge} />
      </span>
    );
  }

  if (isVip) {
    return (
      <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
        <span
          data-testid="vip-luxury-name"
          className={`truncate ${
            onDarkBg ? VIP_STYLE_CONFIG.nameOnDarkClass : VIP_STYLE_CONFIG.nameClass
          } ${className}`}
        >
          {name}
        </span>
        <VipBadgeChip compact={compactBadge} />
      </span>
    );
  }

  return <span className={`truncate ${className}`}>{name}</span>;
}

interface OwnerIdChipProps {
  userId: string;
  onDarkBg?: boolean;
  compact?: boolean;
  interactive?: boolean;
}

export function OwnerIdChip({
  userId,
  onDarkBg = false,
  compact = false,
  interactive = true,
}: OwnerIdChipProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(userId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const baseClass = `inline-flex items-center gap-1 rounded-md font-mono transition-colors shrink-0 max-w-full ${
    compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
  } ${
    onDarkBg
      ? interactive
        ? 'bg-black/25 hover:bg-black/40 text-amber-100 border border-amber-200/30'
        : 'bg-black/25 text-amber-100 border border-amber-200/30'
      : interactive
        ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/70'
        : 'bg-amber-50 text-amber-900 border border-amber-300/70'
  }`;

  if (!interactive) {
    return (
      <span data-testid="owner-uid-chip" className={baseClass}>
        <span className="truncate max-w-[165px]">{userId}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => void handleCopy(e)}
      data-testid="owner-uid-chip"
      title={`IDをコピー: ${userId}`}
      aria-label={`ユーザーID ${userId} をコピー`}
      className={`${baseClass} cursor-pointer`}
    >
      <span className="truncate max-w-[165px]">{userId}</span>
      {copied ? (
        <Check className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="w-2.5 h-2.5 opacity-70 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}
