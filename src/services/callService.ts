import {
  formatSupabaseError,
  requireSupabase,
  supabase,
  throwSupabaseError,
} from '../supabase';
import { generateRandomId, sanitizeNickname, type CallSession } from '../utils/chatLogic';
import { mapCallSessionRow, type DbRow } from './supabaseMappers';
import { subscribeSupabaseQuery } from './supabaseRealtime';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function subscribeToRoomCalls(
  roomDocId: string,
  onCalls: (calls: CallSession[]) => void
): () => void {
  return subscribeSupabaseQuery({
    channelName: `calls_${roomDocId}`,
    table: 'calls',
    filter: `room_id=eq.${roomDocId}`,
    fetcher: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('calls')
        .select('*')
        .eq('room_id', roomDocId)
        .order('created_at_ms', { ascending: false })
        .limit(10);
      if (error) throw error;
      return ((data ?? []) as DbRow[])
        .map((row) => mapCallSessionRow(row, roomDocId))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    onData: onCalls,
    onError: (err) => {
      console.warn('Call subscription warning:', err.message);
    },
    fallbackPollMs: 2500,
  });
}

export interface ActiveCallHandle {
  callId: string;
  pc: RTCPeerConnection;
  cleanup: () => void;
}

function subscribeToCallSessionRow(
  callId: string,
  onRow: (row: DbRow) => void
): () => void {
  const client = supabase;
  if (!client) return () => {};

  let disposed = false;
  const fetchRow = async () => {
    if (disposed) return;
    const { data } = await client
      .from('calls')
      .select('*')
      .eq('call_id', callId)
      .maybeSingle();
    if (!disposed && data) {
      onRow(data as DbRow);
    }
  };

  void fetchRow();

  const ch = client
    .channel(`call_row_${callId}_${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'calls', filter: `call_id=eq.${callId}` },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          onRow(payload.new as DbRow);
        } else {
          void fetchRow();
        }
      }
    )
    .subscribe();

  const timer = window.setInterval(() => {
    void fetchRow();
  }, 2500);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    void client.removeChannel(ch);
  };
}

function subscribeToRemoteIceCandidates(
  callId: string,
  expectedRole: 'caller' | 'callee',
  onCandidate: (candidate: RTCIceCandidateInit) => void
): () => void {
  const client = supabase;
  if (!client) return () => {};

  let disposed = false;
  const seenIds = new Set<string>();

  const processRows = (rows: DbRow[]) => {
    for (const c of rows) {
      const candId = typeof c.id === 'string' ? c.id : '';
      if (c.role !== expectedRole || typeof c.candidate !== 'string') continue;
      if (candId && seenIds.has(candId)) continue;
      if (candId) seenIds.add(candId);
      onCandidate({
        candidate: c.candidate,
        sdpMid: typeof c.sdp_mid === 'string' ? c.sdp_mid : '',
        sdpMLineIndex: typeof c.sdp_m_line_index === 'number' ? c.sdp_m_line_index : 0,
      });
    }
  };

  const fetchCandidates = async () => {
    if (disposed) return;
    const { data } = await client
      .from('call_candidates')
      .select('*')
      .eq('call_id', callId)
      .eq('role', expectedRole)
      .order('created_at_ms', { ascending: true })
      .limit(100);
    if (!disposed && Array.isArray(data)) {
      processRows(data as DbRow[]);
    }
  };

  void fetchCandidates();

  const ch = client
    .channel(`call_ice_${callId}_${expectedRole}_${Date.now()}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'call_candidates', filter: `call_id=eq.${callId}` },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          processRows([payload.new as DbRow]);
        }
      }
    )
    .subscribe();

  const timer = window.setInterval(() => {
    void fetchCandidates();
  }, 2500);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    void client.removeChannel(ch);
  };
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
  const client = requireSupabase();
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
      await client.from('call_candidates').insert({
        id: candId,
        call_id: callId,
        role: 'caller',
        candidate: event.candidate.candidate,
        sdp_mid: event.candidate.sdpMid ?? '',
        sdp_m_line_index: event.candidate.sdpMLineIndex ?? 0,
        created_at_ms: Date.now(),
      });
    } catch {
      // Ignore ICE write failures on hangup
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const nowMs = Date.now();
  const { error } = await client.from('calls').upsert(
    {
      call_id: callId,
      room_id: roomDocId,
      caller_id: callerId,
      caller_name: sanitizeNickname(callerName) || 'ゲスト',
      callee_id: '',
      call_type: callType,
      status: 'ringing',
      offer_sdp: JSON.stringify(offer).slice(0, 20000),
      answer_sdp: '',
      created_at_ms: nowMs,
      updated_at_ms: nowMs,
    },
    { onConflict: 'call_id' }
  );

  if (error) {
    pc.close();
    throwSupabaseError(error, '通話開始');
  }

  let answerApplied = false;
  const unsubCall = subscribeToCallSessionRow(callId, async (data) => {
    const status = data.status as CallSession['status'];
    if (status) {
      onStateChange(status);
    }

    if (!answerApplied && typeof data.answer_sdp === 'string' && data.answer_sdp) {
      answerApplied = true;
      try {
        const parsed = JSON.parse(data.answer_sdp) as RTCSessionDescriptionInit;
        if (!pc.currentRemoteDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(parsed));
        }
      } catch (e) {
        console.warn('Failed to set remote answer SDP:', formatSupabaseError(e));
      }
    }
  });

  const unsubCalleeIce = subscribeToRemoteIceCandidates(callId, 'callee', (candidate) => {
    void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
  });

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
  const { call, calleeId, localStream, onRemoteStream, onStateChange } = params;
  const client = requireSupabase();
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
      await client.from('call_candidates').insert({
        id: candId,
        call_id: call.callId,
        role: 'callee',
        candidate: event.candidate.candidate,
        sdp_mid: event.candidate.sdpMid ?? '',
        sdp_m_line_index: event.candidate.sdpMLineIndex ?? 0,
        created_at_ms: Date.now(),
      });
    } catch {
      // Ignore ICE write failures on hangup
    }
  };

  const parsedOffer = JSON.parse(call.offerSdp) as RTCSessionDescriptionInit;
  await pc.setRemoteDescription(new RTCSessionDescription(parsedOffer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  const { error } = await client
    .from('calls')
    .update({
      callee_id: calleeId,
      status: 'connected',
      answer_sdp: JSON.stringify(answer).slice(0, 20000),
      updated_at_ms: Date.now(),
    })
    .eq('call_id', call.callId);

  if (error) {
    pc.close();
    throwSupabaseError(error, '通話応答');
  }

  const unsubCall = subscribeToCallSessionRow(call.callId, (data) => {
    const status = data.status as CallSession['status'];
    if (status) {
      onStateChange(status);
    }
  });

  const unsubCallerIce = subscribeToRemoteIceCandidates(call.callId, 'caller', (candidate) => {
    void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
  });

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
  _roomDocId: string,
  callId: string,
  status: 'ended' | 'declined'
): Promise<void> {
  try {
    const client = requireSupabase();
    await client
      .from('calls')
      .update({
        status,
        updated_at_ms: Date.now(),
      })
      .eq('call_id', callId);
  } catch {
    // Non-fatal if call row already removed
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
