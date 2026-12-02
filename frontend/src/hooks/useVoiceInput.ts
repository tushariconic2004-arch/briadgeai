import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeVoiceAudio } from '../services/aiService';

export type MicStatus = 'idle' | 'recording' | 'transcribing' | 'error';

export function useVoiceInput(responseLanguage: string) {
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  useEffect(() => cleanupMedia, [cleanupMedia]);

  const startRecording = useCallback(async () => {
    setMicError(null);
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('error');
      setMicError('Microphone requires http://localhost or HTTPS in a supported browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        cleanupMedia();
        setMicStatus('transcribing');
        void transcribeVoiceAudio(audioBlob, responseLanguage)
          .then((text) => {
            setTranscript(text);
            setMicStatus('idle');
          })
          .catch((err) => {
            setMicStatus('error');
            setMicError(
              err instanceof Error ? err.message : 'Unable to transcribe microphone audio.',
            );
          });
      };

      recorder.start();
      setElapsedSec(0);
      setMicStatus('recording');
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      cleanupMedia();
      const domErr = err as DOMException | undefined;
      setMicStatus('error');
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        setMicError('Microphone permission denied. Allow microphone access in browser settings.');
      } else if (domErr?.name === 'NotFoundError') {
        setMicError('No microphone detected on this device.');
      } else {
        setMicError(domErr?.message || 'Unable to access microphone.');
      }
    }
  }, [cleanupMedia, responseLanguage]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanupMedia();
      setMicStatus('idle');
    }
  }, [cleanupMedia]);

  return {
    micStatus,
    transcript,
    setTranscript,
    micError,
    setMicError,
    elapsedSec,
    startRecording,
    stopRecording,
  };
}
