import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import type { CallType, SocketCallSignalPayload } from '@realtime/contracts';
import type { RealtimeSocket } from '../lib/socket';

export interface ActiveCallState {
  callId: string;
  conversationId: string;
  peerName: string;
  callType: CallType;
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'active' | 'ended';
}

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302' },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: import.meta.env.VITE_TURN_USER,
      credential: import.meta.env.VITE_TURN_PASS,
    });
  }
  return servers;
}

export function CallModal({
  call,
  socket,
  onClose,
}: {
  call: ActiveCallState;
  socket: RealtimeSocket | null;
  onClose: () => void;
}) {
  const [status, setStatus] = useState(call.status);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(call.callType === 'VOICE');
  const [error, setError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const cleanup = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    pcRef.current?.close();
    localStreamRef.current = null;
    pcRef.current = null;
  };

  const setupPeer = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: call.callType === 'VIDEO',
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.ontrack = (ev) => {
      if (remoteVideoRef.current && ev.streams[0]) {
        remoteVideoRef.current.srcObject = ev.streams[0];
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && socket?.connected) {
        socket.emit('call:signal', {
          callId: call.callId,
          conversationId: call.conversationId,
          callType: call.callType,
          signalType: 'ICE_CANDIDATE',
          payload: ev.candidate,
        });
      }
    };

    return pc;
  };

  useEffect(() => {
    if (!socket) return;

    const onSignal = async (sig: SocketCallSignalPayload) => {
      if (sig.callId !== call.callId) return;

      if (sig.signalType === 'ACCEPT') {
        try {
          const pc = pcRef.current ?? (await setupPeer());
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('call:signal', {
            callId: call.callId,
            conversationId: call.conversationId,
            callType: call.callType,
            signalType: 'OFFER',
            payload: offer,
          });
          setStatus('active');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Media device error');
        }
      } else if (sig.signalType === 'OFFER' && sig.payload) {
        try {
          const pc = pcRef.current ?? (await setupPeer());
          await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('call:signal', {
            callId: call.callId,
            conversationId: call.conversationId,
            callType: call.callType,
            signalType: 'ANSWER',
            payload: answer,
          });
          setStatus('active');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to answer call');
        }
      } else if (sig.signalType === 'ANSWER' && sig.payload && pcRef.current) {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit),
        );
        setStatus('active');
      } else if (sig.signalType === 'ICE_CANDIDATE' && sig.payload && pcRef.current) {
        await pcRef.current
          .addIceCandidate(new RTCIceCandidate(sig.payload as RTCIceCandidateInit))
          .catch(() => undefined);
      } else if (sig.signalType === 'REJECT' || sig.signalType === 'END') {
        cleanup();
        onClose();
      }
    };

    socket.on('call:signal', onSignal);
    return () => {
      socket.off('call:signal', onSignal);
      cleanup();
    };
  }, [call.callId, socket]);

  const acceptIncoming = async () => {
    try {
      await setupPeer();
      socket?.emit('call:signal', {
        callId: call.callId,
        conversationId: call.conversationId,
        callType: call.callType,
        signalType: 'ACCEPT',
      });
      setStatus('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Microphone/Camera access denied');
    }
  };

  const endCall = () => {
    socket?.emit('call:signal', {
      callId: call.callId,
      conversationId: call.conversationId,
      callType: call.callType,
      signalType: call.direction === 'incoming' && status === 'ringing' ? 'REJECT' : 'END',
    });
    cleanup();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 text-white text-center shadow-2xl space-y-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-sky-400 font-semibold">
            {call.callType} CALL
          </p>
          <h3 className="text-xl font-bold mt-1">{call.peerName}</h3>
          <p className="text-sm text-slate-400 mt-0.5">
            {status === 'ringing'
              ? call.direction === 'incoming'
                ? 'Incoming call...'
                : 'Calling...'
              : 'Connected'}
          </p>
        </div>

        {call.callType === 'VIDEO' && (
          <div className="relative h-56 rounded-2xl bg-slate-800 overflow-hidden">
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-24 h-32 object-cover rounded-xl border border-slate-700 absolute bottom-2 right-2"
            />
          </div>
        )}

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="flex items-center justify-center gap-4 pt-2">
          {call.direction === 'incoming' && status === 'ringing' ? (
            <button
              onClick={acceptIncoming}
              className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-600 font-semibold text-sm"
            >
              Accept
            </button>
          ) : (
            <>
              <button
                onClick={() => {
                  const next = !micMuted;
                  setMicMuted(next);
                  localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
                }}
                className="p-3.5 rounded-full bg-slate-800 hover:bg-slate-700"
                title="Toggle mic"
              >
                {micMuted ? <MicOff className="w-5 h-5 text-red-400" /> : <Mic className="w-5 h-5" />}
              </button>
              {call.callType === 'VIDEO' && (
                <button
                  onClick={() => {
                    const next = !camOff;
                    setCamOff(next);
                    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
                  }}
                  className="p-3.5 rounded-full bg-slate-800 hover:bg-slate-700"
                  title="Toggle camera"
                >
                  {camOff ? <VideoOff className="w-5 h-5 text-red-400" /> : <Video className="w-5 h-5" />}
                </button>
              )}
            </>
          )}
          <button
            onClick={endCall}
            className="p-3.5 rounded-full bg-red-500 hover:bg-red-600"
            title="End call"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
