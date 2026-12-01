import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import {
  detectHandsInVideoFrame,
  drawHandLandmarks,
  getHandLandmarker,
} from '../services/handTracking';
import {
  classifyLandmarks,
  DraftAssembler,
  formatPredictionState,
  type RecognitionPrediction,
} from '../services/recognition';
import type { CameraStatus, SignMode } from '../types/signai';

interface CameraViewProps {
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage?: string;
  signMode: SignMode;
  onStart: () => void;
  onStop: () => void;
  onPredictionUpdate: (prediction: RecognitionPrediction | null) => void;
  onTokenCommitted: (token: string, mode: SignMode) => void;
  highContrast: boolean;
}

export function CameraView({
  stream,
  status,
  errorMessage,
  signMode,
  onStart,
  onStop,
  onPredictionUpdate,
  onTokenCommitted,
  highContrast,
}: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const assemblerRef = useRef(new DraftAssembler());
  const modeRef = useRef(signMode);
  const onPredictionRef = useRef(onPredictionUpdate);
  const onCommitRef = useRef(onTokenCommitted);

  const [showOverlay, setShowOverlay] = useState(true);
  const [trackingState, setTrackingState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [trackingError, setTrackingError] = useState<string | undefined>();
  const [handCount, setHandCount] = useState(0);
  const [fps, setFps] = useState(0);
  const [livePrediction, setLivePrediction] = useState<RecognitionPrediction | null>(null);

  modeRef.current = signMode;
  onPredictionRef.current = onPredictionUpdate;
  onCommitRef.current = onTokenCommitted;

  useEffect(() => {
    assemblerRef.current.reset();
  }, [signMode]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (stream) {
      videoEl.srcObject = stream;
      void videoEl.play().catch(() => {
        // Ignore autoplay rejection
      });
    } else {
      videoEl.srcObject = null;
    }
  }, [stream]);

  useEffect(() => {
    const isActive = status === 'active' && Boolean(stream);
    if (!isActive) {
      setTrackingState('idle');
      setHandCount(0);
      setFps(0);
      setLivePrediction(null);
      onPredictionRef.current(null);
      assemblerRef.current.reset();
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastVideoTime = -1;
    let frameCounter = 0;
    let fpsWindowStart = performance.now();

    const startTracking = async () => {
      setTrackingState('loading');
      setTrackingError(undefined);
      try {
        const landmarker = await getHandLandmarker();
        if (cancelled) return;
        setTrackingState('ready');

        const loop = (nowMs: number) => {
          if (cancelled) return;
          const videoEl = videoRef.current;
          const canvasEl = canvasRef.current;

          if (videoEl && canvasEl && videoEl.readyState >= 2) {
            if (canvasEl.width !== videoEl.videoWidth || canvasEl.height !== videoEl.videoHeight) {
              canvasEl.width = videoEl.videoWidth || 640;
              canvasEl.height = videoEl.videoHeight || 480;
            }

            if (videoEl.currentTime !== lastVideoTime) {
              lastVideoTime = videoEl.currentTime;
              const frame = detectHandsInVideoFrame(landmarker, videoEl, nowMs);
              setHandCount(frame.hands.length);

              if (showOverlay) {
                drawHandLandmarks(canvasEl, frame.hands);
              } else {
                const ctx = canvasEl.getContext('2d');
                ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
              }

              const primaryHand = frame.hands[0];
              const prediction = primaryHand
                ? classifyLandmarks(primaryHand.landmarks, modeRef.current, primaryHand.handedness)
                : null;

              setLivePrediction(prediction);
              onPredictionRef.current(prediction);

              const committed = assemblerRef.current.push(prediction, nowMs);
              if (committed) {
                onCommitRef.current(committed, modeRef.current);
              }

              frameCounter += 1;
              if (nowMs - fpsWindowStart >= 1000) {
                setFps(Math.round((frameCounter * 1000) / (nowMs - fpsWindowStart)));
                frameCounter = 0;
                fpsWindowStart = nowMs;
              }
            }
          }

          rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
      } catch {
        if (!cancelled) {
          setTrackingState('error');
          setTrackingError(
            'Hand tracking model could not load (check internet connection for initial model download). Text input remains available.',
          );
        }
      }
    };

    void startTracking();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [status, stream, showOverlay]);

  const isActive = status === 'active' && Boolean(stream);
  const isRequesting = status === 'requesting';

  return (
    <section
      aria-label="Webcam input"
      className={`rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Live Sign Camera</h2>
          <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
            Mode: {signMode === 'letter' ? 'ASL Letter Mode (Starter Set)' : 'ASL Word Mode (Starter Set)'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isActive && (
            <button
              type="button"
              onClick={() => setShowOverlay((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium ${
                highContrast
                  ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {showOverlay ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
              Landmarks
            </button>
          )}

          {isActive ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              Stop Camera
            </button>
          ) : (
            <button
              type="button"
              disabled={isRequesting}
              onClick={onStart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {isRequesting ? 'Requesting Access…' : 'Start Camera'}
            </button>
          )}
        </div>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950">
        {isActive ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Mirrored live webcam feed for sign language input"
              className="h-full w-full -scale-x-100 object-cover"
            />
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
            />

            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/95 px-2.5 py-1 text-xs font-semibold text-white">
                <span className="h-2 w-2 rounded-full bg-white" aria-hidden="true" />
                Camera On
              </span>
              {trackingState === 'ready' && (
                <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-xs font-medium text-slate-100">
                  {handCount} {handCount === 1 ? 'hand' : 'hands'} · {fps} FPS
                </span>
              )}
              {trackingState === 'loading' && (
                <span className="rounded-full bg-blue-600/90 px-2.5 py-1 text-xs font-medium text-white">
                  Loading Hand Tracker…
                </span>
              )}
            </div>

            <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-lg bg-slate-950/80 px-3 py-1.5 text-xs text-slate-100">
              {trackingError ? trackingError : formatPredictionState(livePrediction)}
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-5 text-center text-slate-200">
            {errorMessage ? (
              <>
                <AlertTriangle className="mb-2 h-8 w-8 text-amber-400" aria-hidden="true" />
                <p className="max-w-sm text-sm font-medium text-amber-200" role="alert">
                  {errorMessage}
                </p>
              </>
            ) : (
              <>
                <Camera className="mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-medium">Camera is off</p>
                <p className="mt-1 max-w-xs text-xs text-slate-400">
                  Start your webcam to track hand landmarks locally, or type directly in the chat box.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      <p className={`mt-2.5 flex items-center gap-1.5 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
        Webcam frames stay local in your browser and are never saved or uploaded by default.
      </p>
    </section>
  );
}
