import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { generateRandomId, sanitizeNickname, type CallSession } from '../utils/chatLogic';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

export function subscribeToRoomCalls(
  roomDocId: string,
  onCalls: (calls: CallSession[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomDocId, 'calls'),
    where('roomId', '==', roomDocId),
    limit(10)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: CallSession[] = snap.docs.map((d) => {
        const data = d.data();
        const status =
          data.status === 'connected' || data.status === 'ended' || data.status === 'declined'
            ? data.status
            : 'ringing';
        const callType = data.callType === 'video' ? 'video' : 'audio';
        return {
          callId: typeof data.callId === 'string' ? data.callId : d.id,
          roomId: typeof data.roomId === 'string' ? data.roomId : roomDocId,
          callerId: typeof data.callerId === 'string' ? data.callerId : '',
          callerName: typeof data.callerName === 'string' ? data.callerName : '相手',
          calleeId: typeof data.calleeId === 'string' ? data.calleeId : '',
          callType,
          status,
          offerSdp: typeof data.offerSdp === 'string' ? data.offerSdp : '',
          answerSdp: typeof data.answerSdp === 'string' ? data.answerSdp : '',
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onCalls(list);
    },
    (error) => {
      console.warn('Call subscription error:', error);
    }
  );
}

export interface ActiveCallHandle {
  callId: string;
  pc: RTCPeerConnection;
  cleanup: () => void;
}

export async function startCall(params: {
  roomDocId: string;
  callerId: string;
  callerName: string;
  callType: 'audio' | 'video';
  localStream: MediaStream;
  onRemoteStream: (stream: MediaStream) => void;
  onStateChange: (status: CallSession['status']) => void;
}): Promise<ActiveCallHandle> {
  const {
    roomDocId,
    callerId,
    callerName,
    callType,
    localStream,
    onRemoteStream,
    onStateChange,
  } = params;
  const callId = generateRandomId('call');
  const pc = new RTCPeerConnection(ICE_SERVERS);
  const remoteStream = new MediaStream();

  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  pc.ontrack = (event) => {
    const incomingTracks = event.streams[0]?.getTracks() ?? [event.track];
    incomingTracks.forEach((t) => {
      if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
        remoteStream.addTrack(t);
      }
    });
    onRemoteStream(remoteStream);
  };

  pc.onicecandidate = async (event) => {
    if (!event.candidate) return;
    const candId = generateRandomId('ice');
    try {
      await setDoc(
        doc(db, 'rooms', roomDocId, 'calls', callId, 'callerCandidates', candId),
        {
          callId,
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? '',
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
          createdAt: serverTimestamp(),
        }
      );
    } catch {
      // Ignore ICE write failures on hangup
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const callPath = `rooms/${roomDocId}/calls/${callId}`;
  try {
    await setDoc(doc(db, 'rooms', roomDocId, 'calls', callId), {
      callId,
      roomId: roomDocId,
      callerId,
      callerName: sanitizeNickname(callerName) || 'ゲスト',
      calleeId: '',
      callType,
      status: 'ringing',
      offerSdp: JSON.stringify(offer).slice(0, 20000),
      answerSdp: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    pc.close();
    handleFirestoreError(error, OperationType.CREATE, callPath);
  }

  let answerApplied = false;
  const unsubCall = onSnapshot(doc(db, 'rooms', roomDocId, 'calls', callId), async (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    const status = data.status as CallSession['status'];
    onStateChange(status);

    if (!answerApplied && typeof data.answerSdp === 'string' && data.answerSdp) {
      answerApplied = true;
      try {
        const parsed = JSON.parse(data.answerSdp) as RTCSessionDescriptionInit;
        if (!pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(parsed));
        }
      } catch (e) {
        console.warn('Failed to set remote answer SDP:', e);
      }
    }
  });

  const unsubCalleeIce = onSnapshot(
    query(
      collection(db, 'rooms', roomDocId, 'calls', callId, 'calleeCandidates'),
      where('callId', '==', callId),
      limit(100)
    ),
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const c = change.doc.data();
          if (typeof c.candidate === 'string') {
            void pc.addIceCandidate(
              new RTCIceCandidate({
                candidate: c.candidate,
                sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid : '',
                sdpMLineIndex: typeof c.sdpMLineIndex === 'number' ? c.sdpMLineIndex : 0,
              })
            );
          }
        }
      });
    }
  );

  return {
    callId,
    pc,
    cleanup: () => {
      unsubCall();
      unsubCalleeIce();
      pc.close();
    },
  };
}

export async function answerCall(params: {
  roomDocId: string;
  call: CallSession;
  calleeId: string;
  localStream: MediaStream;
  onRemoteStream: (stream: MediaStream) => void;
  onStateChange: (status: CallSession['status']) => void;
}): Promise<ActiveCallHandle> {
  const { roomDocId, call, calleeId, localStream, onRemoteStream, onStateChange } = params;
  const pc = new RTCPeerConnection(ICE_SERVERS);
  const remoteStream = new MediaStream();

  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  pc.ontrack = (event) => {
    const incomingTracks = event.streams[0]?.getTracks() ?? [event.track];
    incomingTracks.forEach((t) => {
      if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
        remoteStream.addTrack(t);
      }
    });
    onRemoteStream(remoteStream);
  };

  pc.onicecandidate = async (event) => {
    if (!event.candidate) return;
    const candId = generateRandomId('ice');
    try {
      await setDoc(
        doc(db, 'rooms', roomDocId, 'calls', call.callId, 'calleeCandidates', candId),
        {
          callId: call.callId,
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? '',
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
          createdAt: serverTimestamp(),
        }
      );
    } catch {
      // Ignore ICE write failures on hangup
    }
  };

  const parsedOffer = JSON.parse(call.offerSdp) as RTCSessionDescriptionInit;
  await pc.setRemoteDescription(new RTCSessionDescription(parsedOffer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  await updateDoc(doc(db, 'rooms', roomDocId, 'calls', call.callId), {
    calleeId,
    status: 'connected',
    answerSdp: JSON.stringify(answer).slice(0, 20000),
    updatedAt: serverTimestamp(),
  });

  const unsubCall = onSnapshot(
    doc(db, 'rooms', roomDocId, 'calls', call.callId),
    (snap) => {
      if (!snap.exists()) return;
      onStateChange(snap.data().status as CallSession['status']);
    }
  );

  const unsubCallerIce = onSnapshot(
    query(
      collection(db, 'rooms', roomDocId, 'calls', call.callId, 'callerCandidates'),
      where('callId', '==', call.callId),
      limit(100)
    ),
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const c = change.doc.data();
          if (typeof c.candidate === 'string') {
            void pc.addIceCandidate(
              new RTCIceCandidate({
                candidate: c.candidate,
                sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid : '',
                sdpMLineIndex: typeof c.sdpMLineIndex === 'number' ? c.sdpMLineIndex : 0,
              })
            );
          }
        }
      });
    }
  );

  return {
    callId: call.callId,
    pc,
    cleanup: () => {
      unsubCall();
      unsubCallerIce();
      pc.close();
    },
  };
}

export async function switchCameraFacingMode(
  pc: RTCPeerConnection | null,
  currentStream: MediaStream,
  nextFacingMode: 'user' | 'environment'
): Promise<MediaStream> {
  const newVideoStream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: nextFacingMode },
    audio: false,
  });
  const newVideoTrack = newVideoStream.getVideoTracks()[0];
  if (!newVideoTrack) {
    throw new Error('カメラを切り替えられませんでした');
  }

  const oldVideoTracks = currentStream.getVideoTracks();
  const sender = pc?.getSenders().find((s) => s.track?.kind === 'video');
  if (sender) {
    await sender.replaceTrack(newVideoTrack);
  }

  oldVideoTracks.forEach((t) => {
    currentStream.removeTrack(t);
    t.stop();
  });
  currentStream.addTrack(newVideoTrack);
  return currentStream;
}

export async function updateCallStatus(
  roomDocId: string,
  callId: string,
  status: 'ended' | 'declined'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomDocId, 'calls', callId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if call doc already removed
  }
}

export interface MixedCallRecorder {
  start: () => void;
  stop: () => Promise<Blob>;
}

export function createMixedAudioRecorder(
  localStream: MediaStream,
  remoteStream: MediaStream | null
): MixedCallRecorder {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const destination = ctx.createMediaStreamDestination();

  if (localStream.getAudioTracks().length > 0) {
    const localSrc = ctx.createMediaStreamSource(localStream);
    localSrc.connect(destination);
  }
  if (remoteStream && remoteStream.getAudioTracks().length > 0) {
    const remoteSrc = ctx.createMediaStreamSource(remoteStream);
    remoteSrc.connect(destination);
  }

  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : 'audio/webm';
  const recorder = new MediaRecorder(destination.stream, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  return {
    start: () => {
      if (recorder.state === 'inactive') {
        recorder.start(250);
      }
    },
    stop: () =>
      new Promise<Blob>((resolve) => {
        if (recorder.state === 'inactive') {
          void ctx.close();
          resolve(new Blob(chunks, { type: mimeType }));
          return;
        }
        recorder.onstop = () => {
          void ctx.close();
          resolve(new Blob(chunks, { type: mimeType }));
        };
        recorder.stop();
      }),
  };
}

export function createVideoAudioRecorder(
  localStream: MediaStream,
  remoteStream: MediaStream | null
): MixedCallRecorder {
  const hasAnyVideo =
    localStream.getVideoTracks().length > 0 ||
    (remoteStream?.getVideoTracks().length ?? 0) > 0;
  if (!hasAnyVideo) {
    return createMixedAudioRecorder(localStream, remoteStream);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    return createMixedAudioRecorder(localStream, remoteStream);
  }

  const localVid = document.createElement('video');
  localVid.muted = true;
  localVid.playsInline = true;
  localVid.autoplay = true;
  localVid.srcObject = localStream;
  void localVid.play().catch(() => {});

  const remoteVid = document.createElement('video');
  remoteVid.muted = true;
  remoteVid.playsInline = true;
  remoteVid.autoplay = true;
  if (remoteStream) {
    remoteVid.srcObject = remoteStream;
    void remoteVid.play().catch(() => {});
  }

  const drawFrame = () => {
    ctx2d.fillStyle = '#0F172A';
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);

    // Draw remote video cover, or fallback to local if remote not yet connected
    const primaryVid =
      remoteVid.readyState >= 2 && remoteVid.videoWidth > 0 ? remoteVid : localVid;
    if (primaryVid.readyState >= 2 && primaryVid.videoWidth > 0) {
      const vw = primaryVid.videoWidth;
      const vh = primaryVid.videoHeight;
      const scale = Math.max(canvas.width / vw, canvas.height / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx2d.drawImage(primaryVid, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    }

    // Draw local PiP in top-left if remote is primary
    if (primaryVid === remoteVid && localVid.readyState >= 2 && localVid.videoWidth > 0) {
      const pipW = 160;
      const pipH = 220;
      const pipX = 28;
      const pipY = 36;
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.roundRect(pipX, pipY, pipW, pipH, 16);
      ctx2d.clip();
      const vw = localVid.videoWidth;
      const vh = localVid.videoHeight;
      const scale = Math.max(pipW / vw, pipH / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx2d.drawImage(localVid, pipX + (pipW - dw) / 2, pipY + (pipH - dh) / 2, dw, dh);
      ctx2d.restore();
    }
  };

  drawFrame();
  const drawTimer = window.setInterval(drawFrame, 40);

  const canvasStream = canvas.captureStream(25);
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const destination = audioCtx.createMediaStreamDestination();
  if (localStream.getAudioTracks().length > 0) {
    audioCtx.createMediaStreamSource(localStream).connect(destination);
  }
  if (remoteStream && remoteStream.getAudioTracks().length > 0) {
    audioCtx.createMediaStreamSource(remoteStream).connect(destination);
  }

  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
    ? 'video/webm;codecs=vp8,opus'
    : 'video/webm';
  const recorder = new MediaRecorder(combined, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const cleanup = () => {
    window.clearInterval(drawTimer);
    localVid.srcObject = null;
    remoteVid.srcObject = null;
    void audioCtx.close();
  };

  return {
    start: () => {
      if (recorder.state === 'inactive') {
        recorder.start(250);
      }
    },
    stop: () =>
      new Promise<Blob>((resolve) => {
        if (recorder.state === 'inactive') {
          cleanup();
          resolve(new Blob(chunks, { type: mimeType }));
          return;
        }
        recorder.onstop = () => {
          cleanup();
          resolve(new Blob(chunks, { type: mimeType }));
        };
        recorder.stop();
      }),
  };
}
