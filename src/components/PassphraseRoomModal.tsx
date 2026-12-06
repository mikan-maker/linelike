import { useState, type FormEvent } from 'react';
import { Hash, X } from 'lucide-react';
import { MAX_ROOM_NAME_LENGTH } from '../utils/chatLogic';

interface PassphraseRoomModalProps {
  isOpen: boolean;
  onJoinRoom: (roomName: string) => void;
  onClose: () => void;
}

export function PassphraseRoomModal({
  isOpen,
  onJoinRoom,
  onClose,
}: PassphraseRoomModalProps) {
  const [roomName, setRoomName] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = roomName.trim();
    if (!clean) {
      setError('合言葉（ルーム名）を入力してください');
      return;
    }
    setError('');
    setRoomName('');
    onJoinRoom(clean);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="合言葉ルームに参加"
      onClick={onClose}
      className="fixed inset-0 z-40 bg-black/55 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 p-5"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-[#06C755]" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">合言葉トークを開く</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-500 mb-3 leading-relaxed">
          友達登録なしでも、同じ合言葉や `?room=...` URLを知っているメンバー同士で会話できます。
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={roomName}
            onChange={(e) => {
              setRoomName(e.target.value);
              if (error) setError('');
            }}
            maxLength={MAX_ROOM_NAME_LENGTH}
            placeholder="例: 秘密の合言葉"
            aria-label="合言葉"
            autoFocus
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#06C755] focus:bg-white focus:outline-none"
          />

          {error && (
            <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#06C755] hover:bg-[#05b34c] text-white text-sm font-semibold cursor-pointer"
          >
            ルームに入る
          </button>
        </form>
      </div>
    </div>
  );
}
