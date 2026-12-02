import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { CameraDeviceOption } from '../services/camera';
import {
  detectHandsInVideoFrame,
  drawHandLandmarks,
  getHandLandmarker,
} from '../services/handTracking';
import { liveHandTrackingBridge } from '../services/mediapipeToAvatar';
import { loadTrainedModels } from '../services/mlInference';
import {
  CONFIDENCE_THRESHOLD,
  DraftAssembler,
  TwoHandRecognitionPipeline,
  type RecognitionPrediction,
} from '../services/recognition';
import type { CameraStatus, DetectedHandsLabel, SignMode } from '../types/signai';

interface CameraViewProps {
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage?: string;
  cameraDevices: CameraDeviceOption[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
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
  cameraDevices,
  selectedDeviceId,
  onSelectDevice,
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
  const pipelineRef = useRef(new TwoHandRecognitionPipeline());
  const modeRef = useRef(signMode);
  const showOverlayRef = useRef(true);
  const recognitionPausedRef = useRef(false);
  const onPredictionRef = useRef(onPredictionUpdate);
  const onCommitRef = useRef(onTokenCommitted);

  const [showOverlay, setShowOverlay] = useState(true);
  const [recognitionPaused, setRecognitionPaused] = useState(false);
  const [trackingState, setTrackingState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [trackingError, setTrackingError] = useState<string | undefined>();
  const [handsLabel, setHandsLabel] = useState<DetectedHandsLabel>('None');
  const [fps, setFps] = useState(0);
  const [livePrediction, setLivePrediction] = useState<RecognitionPrediction | null>(null);
  const [modelNotice, setModelNotice] = useState<string>('');

  modeRef.current = signMode;
  showOverlayRef.current = showOverlay;
  recognitionPausedRef.current = recognitionPaused;
  onPredictionRef.current = onPredictionUpdate;
  onCommitRef.current = onTokenCommitted;

  useEffect(() => {
    void loadTrainedModels().then(({ alphabet, dynamic }) => {
      if (alphabet && dynamic) setModelNotice('Trained MLP + GRU active');
      else if (alphabet) setModelNotice('Trained Alphabet MLP active');
      else if (dynamic) setModelNotice('Trained Dynamic GRU active');
      else setModelNotice('Geometric baseline (train ML in Training Lab)');
    });
  }, []);

  useEffect(() => {
    assemblerRef.current.reset();
    pipelineRef.current.reset();
  }, [signMode]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (stream) {
      videoEl.srcObject = stream;
      const tryPlay = () => {
        void videoEl.play().catch(() => {});
      };
      videoEl.onloadedmetadata = tryPlay;
      tryPlay();
    } else {
      videoEl.onloadedmetadata = null;
      videoEl.srcObject = null;
    }
  }, [stream]);

  useEffect(() => {
    const isActive = status === 'active' && Boolean(stream);
    if (!isActive) {
      setTrackingState('idle');
      setHandsLabel('None');
      setFps(0);
      setLivePrediction(null);
      onPredictionRef.current(null);
      assemblerRef.current.reset();
      pipelineRef.current.reset();
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastVideoTime = -1;
    let lastTimestampMs = 0;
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

          if (videoEl && canvasEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
            if (canvasEl.width !== videoEl.videoWidth || canvasEl.height !== videoEl.videoHeight) {
              canvasEl.width = videoEl.videoWidth;
              canvasEl.height = videoEl.videoHeight;
            }

            if (videoEl.currentTime !== lastVideoTime) {
              lastVideoTime = videoEl.currentTime;
              const monotonicTs = Math.max(lastTimestampMs + 1, Math.round(nowMs));
              lastTimestampMs = monotonicTs;

              try {
                const frame = detectHandsInVideoFrame(landmarker, videoEl, monotonicTs);
                liveHandTrackingBridge.publishFrame(frame);
                setHandsLabel(frame.handsLabel);

                if (showOverlayRef.current) {
                  drawHandLandmarks(canvasEl, frame.hands);
                } else {
                  const ctx = canvasEl.getContext('2d');
                  ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
                }

                if (!recognitionPausedRef.current) {
                  const prediction = pipelineRef.current.predict(
                    frame.leftHand,
                    frame.rightHand,
                    modeRef.current,
                    monotonicTs,
                  );

                  setLivePrediction(prediction);
                  onPredictionRef.current(prediction);

                  const committed = assemblerRef.current.push(prediction, monotonicTs);
                  if (committed) {
                    onCommitRef.current(committed, modeRef.current);
                  }
                }

                frameCounter += 1;
                if (nowMs - fpsWindowStart >= 1000) {
                  setFps(Math.round((frameCounter * 1000) / (nowMs - fpsWindowStart)));
                  frameCounter = 0;
                  fpsWindowStart = nowMs;
                }
              } catch (frameErr) {
                const msg = frameErr instanceof Error ? frameErr.message : 'Frame detection error';
                setTrackingError(`Hand tracking frame error: ${msg}`);
              }
            }
          }

          rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unknown initialization error';
          setTrackingState('error');
          setTrackingError(`Hand tracking failed to initialize (${msg}). Live camera preview still works.`);
        }
      }
    };

    void startTracking();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [status, stream]);

  const isActive = status === 'active' && Boolean(stream);
  const isRequesting = status === 'requesting';

  const hudStatusText = !isActive
    ? 'Camera Off'
    : recognitionPaused
      ? 'Paused'
      : !livePrediction
        ? 'Waiting for Hands'
        : !livePrediction.isUncertain && livePrediction.confidence >= CONFIDENCE_THRESHOLD
          ? 'Recognized'
          : 'Low Confidence';

  const handleReloadModels = async () => {
    const { alphabet, dynamic } = await loadTrainedModels(true);
    if (alphabet && dynamic) setModelNotice('Reloaded Trained MLP + GRU');
    else if (alphabet) setModelNotice('Reloaded Trained Alphabet MLP');
    else if (dynamic) setModelNotice('Reloaded Trained Dynamic GRU');
    else setModelNotice('No trained ML files yet — using geometric baseline');
  };

  return (
    <section
      aria-label="Two-hand webcam input"
      className={`rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Two-Hand Sign Camera</h2>
          <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
            {modelNotice || 'Loading model status…'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isActive && (
            <>
              <button
                type="button"
                onClick={() => setRecognitionPaused((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
                  recognitionPaused
                    ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                    : highContrast
                      ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {recognitionPaused ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                {recognitionPaused ? 'Resume' : 'Pause'}
              </button>

              <button
                type="button"
                onClick={() => setShowOverlay((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
                  highContrast
                    ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {showOverlay ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                Skeleton
              </button>
            </>
          )}

          <button
            type="button"
            title="Reload trained models"
            onClick={() => void handleReloadModels()}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
              highContrast
                ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          {isActive ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              Stop Camera
            </button>
          ) : (
            <button
              type="button"
              disabled={isRequesting}
              onClick={onStart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {isRequesting ? 'Requesting…' : 'Start Camera'}
            </button>
          )}
        </div>
      </div>

      {cameraDevices.length > 1 && (
        <div className="mb-3">
          <label htmlFor="camera-device-select" className="sr-only">
            Switch camera device
          </label>
          <select
            id="camera-device-select"
            value={selectedDeviceId}
            onChange={(e) => onSelectDevice(e.target.value)}
            className={`w-full rounded-xl border px-3 py-1.5 text-xs ${
              highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-slate-50 text-slate-900'
            }`}
          >
            {cameraDevices.map((dev) => (
              <option key={dev.deviceId} value={dev.deviceId}>
                {dev.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label="Mirrored live webcam feed for two-hand sign language input"
          className={`h-full w-full -scale-x-100 object-cover ${isActive ? 'block' : 'hidden'}`}
        />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover ${
            isActive ? 'block' : 'hidden'
          }`}
        />

        {isActive ? (
          <>
            <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/95 px-2.5 py-1 text-xs font-semibold text-white">
                <span className="h-2 w-2 rounded-full bg-white" aria-hidden="true" />
                Camera On
              </span>
              {trackingState === 'ready' && (
                <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-xs font-medium text-slate-100">
                  {handsLabel} · {fps} FPS
                </span>
              )}
              {trackingState === 'loading' && (
                <span className="rounded-full bg-blue-600/90 px-2.5 py-1 text-xs font-medium text-white">
                  Loading Hand Tracker…
                </span>
              )}
            </div>

            {trackingError && (
              <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-lg bg-rose-950/90 px-3 py-1.5 text-xs text-rose-200">
                {trackingError}
              </div>
            )}
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-5 text-center text-slate-200">
            {errorMessage ? (
              <>
                <AlertTriangle className="mb-2 h-8 w-8 text-amber-400" aria-hidden="true" />
                <p className="max-w-sm text-sm font-medium text-amber-200" role="alert">
                  {errorMessage}
                </p>
                <button
                  type="button"
                  onClick={onStart}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try Camera Again
                </button>
              </>
            ) : (
              <>
                <Camera className="mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-medium">Camera is off</p>
                <p className="mt-1 max-w-xs text-xs text-slate-400">
                  Start your webcam to detect Left &amp; Right hands (21 landmarks each), or type below.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Live Recognition HUD */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className={`rounded-xl border p-2 ${highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
          <span className={`block text-[10px] uppercase tracking-wide ${highContrast ? 'text-slate-400' : 'text-slate-500'}`}>
            Detected Sign
          </span>
          <span className="mt-0.5 block truncate text-sm font-bold">
            {livePrediction ? livePrediction.token : '—'}
          </span>
        </div>
        <div className={`rounded-xl border p-2 ${highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
          <span className={`block text-[10px] uppercase tracking-wide ${highContrast ? 'text-slate-400' : 'text-slate-500'}`}>
            Confidence
          </span>
          <span className="mt-0.5 block text-sm font-bold">
            {livePrediction ? `${Math.round(livePrediction.confidence * 100)}%` : '0%'}
          </span>
        </div>
        <div className={`rounded-xl border p-2 ${highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
          <span className={`block text-[10px] uppercase tracking-wide ${highContrast ? 'text-slate-400' : 'text-slate-500'}`}>
            Detected Hands
          </span>
          <span className="mt-0.5 block text-sm font-bold">{handsLabel}</span>
        </div>
        <div className={`rounded-xl border p-2 ${highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
          <span className={`block text-[10px] uppercase tracking-wide ${highContrast ? 'text-slate-400' : 'text-slate-500'}`}>
            Status
          </span>
          <span
            className={`mt-0.5 block truncate text-sm font-bold ${
              hudStatusText === 'Recognized'
                ? 'text-emerald-600'
                : hudStatusText === 'Low Confidence'
                  ? 'text-amber-500'
                  : ''
            }`}
          >
            {hudStatusText}
          </span>
        </div>
      </div>

      <p className={`mt-2.5 flex items-center gap-1.5 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
        Cyan = Left Hand · Violet = Right Hand. Webcam frames stay local in your browser.
      </p>
    </section>
  );
}
