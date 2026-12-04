import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Square, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';

export function VoiceRecorder({
  onVoiceReady,
  onCancel,
}: {
  onVoiceReady: (attachmentId: string, durationMs: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [state, setState] = useState<'recording' | 'preview' | 'uploading' | 'error'>('recording');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
  };

  useEffect(() => {
    let active = true;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setState('error');
        setErrorMsg('Audio recording is not supported in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, { mimeType });
        chunksRef.current = [];
        startedAtRef.current = Date.now();

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          stopTracks();
          const blob = new Blob(chunksRef.current, { type: mimeType });
          const url = URL.createObjectURL(blob);
          setAudioBlob(blob);
          setAudioUrl(url);
          setState('preview');
        };

        recorderRef.current = recorder;
        recorder.start();
        timerRef.current = window.setInterval(() => {
          setElapsedMs(Date.now() - startedAtRef.current);
        }, 250);
      } catch {
        setState('error');
        setErrorMsg('Microphone permission denied or unavailable.');
      }
    }

    void start();

    return () => {
      active = false;
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopTracks();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const formatDuration = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleStop = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const handleSend = async () => {
    if (!audioBlob) return;
    setState('uploading');
    try {
      const ext = audioBlob.type.includes('mp4') ? 'm4a' : 'webm';
      const file = new File([audioBlob], `voice-${Date.now()}.${ext}`, { type: audioBlob.type });
      const uploaded = await api.uploadMedia(file, elapsedMs);
      await onVoiceReady(uploaded.id, elapsedMs);
    } catch (err) {
      setState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload voice note');
    }
  };

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
      <button
        type="button"
        onClick={onCancel}
        className="p-2 rounded-full text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
        title="Cancel recording"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      {state === 'error' ? (
        <span className="flex-1 text-xs text-red-500">{errorMsg}</span>
      ) : state === 'recording' ? (
        <>
          <div className="flex items-center gap-2 flex-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            <Mic className="w-4 h-4 text-sky-500" />
            <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200">
              {formatDuration(elapsedMs)}
            </span>
            <div className="flex items-center gap-0.5 ml-2 h-5">
              {[8, 16, 12, 20, 14, 18, 10, 16, 12].map((h, i) => (
                <span
                  key={i}
                  className="w-1 rounded-full bg-sky-500/70 animate-pulse"
                  style={{ height: `${h}px`, animationDelay: `${i * 80}ms` }}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleStop}
            className="p-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            title="Stop recording"
          >
            <Square className="w-4 h-4" />
          </button>
        </>
      ) : (
        <>
          <div className="flex-1 flex items-center gap-2">
            {audioUrl && <audio controls src={audioUrl} className="h-8 max-w-full" />}
            <span className="text-xs text-slate-500">{formatDuration(elapsedMs)}</span>
          </div>
          <button
            type="button"
            disabled={state === 'uploading'}
            onClick={handleSend}
            className="p-2.5 rounded-full bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
            title="Send voice note"
          >
            <Send className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}
