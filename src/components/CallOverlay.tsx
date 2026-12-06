import { useEffect, useRef } from 'react';
import {
  Camera,
  CameraOff,
  CircleDot,
  Download,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  RefreshCw,
  Square,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { formatCallDuration, type CallSession } from '../utils/chatLogic';

export interface ActiveCallUiState {
  callType: 'audio' | 'video';
  status: 'calling' | 'connected';
  durationSec: number;
  isMuted: boolean;
  isCameraOff: boolean;
  facingMode: 'user' | 'environment';
  isMinimized: boolean;
  isRecording: boolean;
  recordingUrl: string | null;
}

interface CallOverlayProps {
  roomName: string;
  incomingCall: CallSession | null;
  activeCallState: ActiveCallUiState | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  hasRemoteVideo: boolean;
  onAcceptIncoming: () => void;
  onDeclineIncoming: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleMinimized: () => void;
  onToggleRecording: () => void;
  onHangup: () => void;
  onClearRecording: () => void;
}

export function CallOverlay({
  roomName,
  incomingCall,
  activeCallState,
  localStream,
  remoteStream,
  hasRemoteVideo,
  onAcceptIncoming,
  onDeclineIncoming,
  onToggleMute,
  onToggleCamera,
  onSwitchCamera,
  onToggleMinimized,
  onToggleRecording,
  onHangup,
  onClearRecording,
}: CallOverlayProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.srcObject = localStream;
    if (localStream) {
      void el.play().catch(() => {});
    }
  }, [localStream, activeCallState?.isCameraOff, activeCallState?.isMinimized]);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    el.srcObject = remoteStream;
    if (remoteStream) {
      void el.play().catch(() => {});
    }
  }, [remoteStream, hasRemoteVideo, activeCallState?.isMinimized]);

  if (!incomingCall && !activeCallState) return null;

  // Incoming Call Modal (matches dark full-screen call reference with twin red/green circles)
  if (incomingCall && !activeCallState) {
    const isVideo = incomingCall.callType === 'video';
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isVideo ? 'ビデオ通話の着信' : '音声通話の着信'}
        className="absolute inset-0 z-40 bg-[#151922] text-white flex flex-col items-center justify-between py-12 px-6 overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(44,82,130,0.42),transparent_65%)]"
        />

        <div className="relative text-center space-y-2 mt-8">
          <p className="text-xs font-semibold text-[#8DE055] tracking-wider">
            {isVideo ? 'ビデオ通話の着信' : '音声通話の着信'}
          </p>
          <h2 className="text-3xl font-bold tracking-tight">{incomingCall.callerName}</h2>
          <p className="text-sm text-white/70">{roomName}</p>
        </div>

        <div className="relative w-28 h-28 rounded-full bg-white/10 border border-white/15 flex items-center justify-center shadow-2xl">
          {isVideo ? (
            <Video className="w-11 h-11 text-[#8DE055]" aria-hidden="true" />
          ) : (
            <Phone className="w-11 h-11 text-[#8DE055]" aria-hidden="true" />
          )}
        </div>

        <div className="relative w-full max-w-[290px] flex items-center justify-between px-4 mb-4">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onDeclineIncoming}
              aria-label="着信を拒否"
              className="w-16 h-16 rounded-full bg-[#FF3B30] hover:bg-[#e63329] active:scale-95 text-white flex items-center justify-center shadow-lg cursor-pointer transition-all"
            >
              <PhoneOff className="w-7 h-7" aria-hidden="true" />
            </button>
            <span className="text-xs font-medium text-white/90">拒否</span>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onAcceptIncoming}
              aria-label="着信に応答"
              className="w-16 h-16 rounded-full bg-[#06C755] hover:bg-[#05b34c] active:scale-95 text-white flex items-center justify-center shadow-lg cursor-pointer transition-all"
            >
              {isVideo ? (
                <Video className="w-7 h-7" aria-hidden="true" />
              ) : (
                <Phone className="w-7 h-7" aria-hidden="true" />
              )}
            </button>
            <span className="text-xs font-medium text-white/90">応答</span>
          </div>
        </div>
      </div>
    );
  }

  if (!activeCallState) return null;

  // Full-Screen Video Call UI (or Minimized Top Strip)
  if (activeCallState.callType === 'video' && !activeCallState.isMinimized) {
    return (
      <div
        role="region"
        aria-label="ビデオ通話画面"
        className="absolute inset-0 z-40 bg-slate-950 text-white flex flex-col justify-between overflow-hidden"
      >
        {/* Remote Video Full-Bleed Canvas */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            hasRemoteVideo ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {!hasRemoteVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,#253651_0%,#0F172A_70%)] px-6 text-center">
            <div className="w-24 h-24 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-4">
              <Video className="w-10 h-10 text-white/80" aria-hidden="true" />
            </div>
            <p className="text-xl font-bold">{roomName}</p>
            <p className="text-sm text-white/75 mt-1">
              {activeCallState.status === 'calling'
                ? 'ビデオ通話を呼び出し中...'
                : '相手の映像を待機しています'}
            </p>
          </div>
        )}

        {/* Top Scrim & Local PiP + Quick Utility Icons */}
        <div className="relative z-10 flex items-start justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] bg-gradient-to-b from-black/65 via-black/25 to-transparent">
          {/* Top-left Vertical PiP Local Preview */}
          <div className="relative w-[96px] h-[136px] md:w-[124px] md:h-[172px] rounded-2xl overflow-hidden bg-slate-900 border border-white/25 shadow-2xl shrink-0">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                activeCallState.facingMode === 'user' ? 'scale-x-[-1]' : ''
              } ${activeCallState.isCameraOff ? 'hidden' : 'block'}`}
            />
            {activeCallState.isCameraOff && (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-white/70">
                <VideoOff className="w-6 h-6" aria-hidden="true" />
                <span className="text-[10px] font-medium">カメラオフ</span>
              </div>
            )}
          </div>

          {/* Top-right Call Status & Camera Flip / Minimize */}
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              {activeCallState.isRecording && (
                <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-bold flex items-center gap-1">
                  <CircleDot className="w-3 h-3" aria-hidden="true" />
                  <span>録画中</span>
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-xs text-xs font-mono font-semibold tabular-nums">
                {activeCallState.status === 'calling'
                  ? '呼出中'
                  : formatCallDuration(activeCallState.durationSec)}
              </span>

              <button
                type="button"
                onClick={onSwitchCamera}
                aria-label="カメラの前後を切り替え"
                title="カメラ切替"
                className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-xs flex items-center justify-center cursor-pointer transition-colors"
              >
                <RefreshCw className="w-4.5 h-4.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onToggleMinimized}
                aria-label="トーク画面に戻る（通話継続）"
                title="最小化してトークを見る"
                className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-xs flex items-center justify-center cursor-pointer transition-colors"
              >
                <Minimize2 className="w-4.5 h-4.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Scrim & Controls */}
        <div className="relative z-10 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent space-y-4">
          {activeCallState.recordingUrl && (
            <div className="max-w-md mx-auto flex items-center justify-between gap-2 bg-slate-900/90 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs">
              <span className="text-white/95 truncate">ビデオ通話の録画が完了しました</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeCallState.recordingUrl}
                  download={`video-call-${Date.now()}.webm`}
                  className="px-3 py-1.5 rounded-lg bg-[#06C755] hover:bg-[#05b34c] text-white font-semibold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>保存</span>
                </a>
                <button
                  type="button"
                  onClick={onClearRecording}
                  className="text-white/70 hover:text-white cursor-pointer px-1"
                >
                  閉じる
                </button>
              </div>
            </div>
          )}

          <div className="max-w-md mx-auto flex items-center justify-around gap-2">
            {/* Mic Toggle */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={activeCallState.isMuted ? 'マイクをオン' : 'マイクをオフ'}
                aria-pressed={activeCallState.isMuted}
                className={`w-13 h-13 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                  activeCallState.isMuted
                    ? 'bg-white text-slate-900'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                {activeCallState.isMuted ? (
                  <MicOff className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <Mic className="w-6 h-6" aria-hidden="true" />
                )}
              </button>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {activeCallState.isMuted ? 'マイクオン' : 'マイクをオフ'}
              </span>
            </div>

            {/* Camera Toggle */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleCamera}
                aria-label={activeCallState.isCameraOff ? 'カメラをオン' : 'カメラをオフ'}
                aria-pressed={activeCallState.isCameraOff}
                className={`w-13 h-13 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                  activeCallState.isCameraOff
                    ? 'bg-white text-slate-900'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                {activeCallState.isCameraOff ? (
                  <CameraOff className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <Camera className="w-6 h-6" aria-hidden="true" />
                )}
              </button>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {activeCallState.isCameraOff ? 'カメラオン' : 'カメラをオフ'}
              </span>
            </div>

            {/* End Call Red X */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onHangup}
                aria-label="ビデオ通話を終了"
                className="w-15 h-15 rounded-full bg-[#FF3B30] hover:bg-[#e63329] active:scale-95 text-white flex items-center justify-center shadow-xl cursor-pointer transition-all"
              >
                <X className="w-7 h-7 stroke-[2.6]" aria-hidden="true" />
              </button>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">終了</span>
            </div>

            {/* Record Toggle */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleRecording}
                aria-label={activeCallState.isRecording ? '録画を停止' : 'ビデオ通話を録画'}
                aria-pressed={activeCallState.isRecording}
                className={`w-13 h-13 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                  activeCallState.isRecording
                    ? 'bg-red-600 text-white'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                {activeCallState.isRecording ? (
                  <Square className="w-5 h-5 fill-current" aria-hidden="true" />
                ) : (
                  <CircleDot className="w-6 h-6 text-red-400" aria-hidden="true" />
                )}
              </button>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {activeCallState.isRecording ? '録画停止' : '録画'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Audio Call Bar or Minimized Video Call Bar
  return (
    <div
      role="region"
      aria-label="通話コントロール"
      className="shrink-0 bg-[#1E2B40] text-white px-4 py-3 border-b border-white/10 z-30 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#8DE055]">
            {activeCallState.status === 'calling'
              ? '呼び出し中...'
              : activeCallState.callType === 'video'
                ? 'ビデオ通話中（最小化）'
                : '音声通話中'}
          </p>
          <p className="text-sm font-bold truncate">
            {roomName}{' '}
            <span className="text-xs font-mono text-white/80 tabular-nums ml-1">
              {formatCallDuration(activeCallState.durationSec)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeCallState.callType === 'video' && (
            <button
              type="button"
              onClick={onToggleMinimized}
              aria-label="ビデオ通話画面を拡大"
              className="min-h-[38px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>映像</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={activeCallState.isMuted ? 'ミュートを解除' : 'マイクをミュート'}
            aria-pressed={activeCallState.isMuted}
            className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              activeCallState.isMuted
                ? 'bg-amber-500 text-slate-950'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {activeCallState.isMuted ? (
              <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{activeCallState.isMuted ? 'ミュート中' : 'マイク'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleRecording}
            aria-label={activeCallState.isRecording ? '通話を録音停止' : '通話音声を録音'}
            aria-pressed={activeCallState.isRecording}
            className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              activeCallState.isRecording
                ? 'bg-red-500 text-white'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {activeCallState.isRecording ? (
              <>
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>停止</span>
              </>
            ) : (
              <>
                <CircleDot className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                <span>録音</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onHangup}
            aria-label="通話を終了"
            className="min-h-[38px] px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
          >
            <PhoneOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>終了</span>
          </button>
        </div>
      </div>

      {activeCallState.recordingUrl && (
        <div className="flex items-center justify-between gap-2 bg-white/10 rounded-xl px-3 py-2 text-xs">
          <span className="text-white/90 truncate">録音が完了しました</span>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={activeCallState.recordingUrl}
              download={`call-recording-${Date.now()}.webm`}
              className="px-2.5 py-1 rounded-lg bg-[#06C755] hover:bg-[#05b34c] text-white font-semibold flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>保存</span>
            </a>
            <button
              type="button"
              onClick={onClearRecording}
              className="text-white/70 hover:text-white cursor-pointer px-1"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
