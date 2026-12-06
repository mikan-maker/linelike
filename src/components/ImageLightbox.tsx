import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatMessageTime, type ChatMessage } from '../utils/chatLogic';

interface ImageLightboxProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export function ImageLightbox({ message, onClose }: ImageLightboxProps) {
  useEffect(() => {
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="画像の拡大プレビュー"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-xs flex flex-col items-center justify-center p-4"
    >
      <div
        className="w-full max-w-3xl flex items-center justify-between text-white mb-3 px-1"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{message.senderName}</p>
          <p className="text-xs text-white/70 tabular-nums">
            {formatMessageTime(message.createdAtMs)}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="プレビューを閉じる"
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <img
        src={message.imageUrl}
        alt={`${message.senderName}が送信した画像の拡大表示`}
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
        className="max-w-[94vw] max-h-[80dvh] object-contain rounded-lg shadow-2xl select-none"
      />
    </div>
  );
}
