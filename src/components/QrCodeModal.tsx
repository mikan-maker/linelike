import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, X } from 'lucide-react';

interface QrCodeModalProps {
  isOpen: boolean;
  inviteUrl: string;
  userId: string;
  nickname: string;
  onClose: () => void;
}

export function QrCodeModal({
  isOpen,
  inviteUrl,
  userId,
  nickname,
  onClose,
}: QrCodeModalProps) {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !inviteUrl) return;
    let active = true;
    void QRCode.toString(inviteUrl, {
      type: 'svg',
      margin: 2,
      width: 220,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    }).then((svg) => {
      if (active) setQrSvg(svg);
    });
    return () => {
      active = false;
    };
  }, [inviteUrl, isOpen]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      // Ignore clipboard fallback
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="マイQRコード"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl border border-slate-200 text-center"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-900">マイQRコード</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="QRコードを閉じる"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-500 mb-3">
          {nickname} さんを友達追加するためのQRコード
        </p>

        <div className="mx-auto w-[220px] h-[220px] rounded-2xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden p-2">
          {qrSvg ? (
            <div
              className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
              aria-label="友達招待用QRコード"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <span className="text-xs text-slate-400">QR生成中...</span>
          )}
        </div>

        <p className="mt-3 text-[11px] font-mono text-slate-600 bg-slate-100 rounded-lg px-2.5 py-1.5 break-all">
          ID: {userId}
        </p>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>招待URLをコピーしました</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" aria-hidden="true" />
              <span>招待URLをコピー</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
