import { useEffect, useState } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import { formatMessageTime, type ChatMessage } from '../utils/chatLogic';

interface ImageLightboxProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export function ImageLightbox({ message, onClose }: ImageLightboxProps) {
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    setDimensions(null);
    if (!message) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [message, onClose]);

  if (!message) return null;

  const handleDownload = async () => {
    if (!message.imageUrl || isDownloading) return;
    setIsDownloading(true);
    try {
      const res = await fetch(message.imageUrl);
      if (!res.ok) throw new Error('download failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `image_${message.createdAtMs || Date.now()}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch {
      const link = document.createElement('a');
      link.href = message.imageUrl;
      link.download = `image_${message.createdAtMs || Date.now()}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="画像の拡大プレビュー"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-xs flex flex-col items-center justify-center p-4"
    >
      <div
        className="w-full max-w-3xl flex items-center justify-between gap-2 text-white mb-3 px-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{message.senderName}</p>
          <p className="text-xs text-white/70 tabular-nums flex items-center gap-2 flex-wrap">
            <span>{formatMessageTime(message.createdAtMs)}</span>
            {dimensions && (
              <span className="text-emerald-300 font-semibold">
                {dimensions.w} × {dimensions.h} px（高画質）
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownload()}
            aria-label="画像を保存"
            title="画像を保存"
            className="min-h-[40px] px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span className="hidden xs:inline">{isDownloading ? '保存中...' : '保存'}</span>
          </button>

          {!message.imageUrl.startsWith('data:') && (
            <a
              href={message.imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="元画像を別タブで開く"
              title="原寸で開く"
              className="min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="プレビューを閉じる"
            className="min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <img
        src={message.imageUrl}
        alt={`${message.senderName}が送信した画像の拡大表示`}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="max-w-[94vw] max-h-[80dvh] object-contain rounded-lg shadow-2xl select-none"
      />
    </div>
  );
}

