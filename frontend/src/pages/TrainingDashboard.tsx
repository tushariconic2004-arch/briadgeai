import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
} from 'lucide-react';
import {
  detectHandsInVideoFrame,
  drawHandLandmarks,
  getHandLandmarker,
} from '../services/handTracking';
import {
  addCustomGesture,
  collectDatasetSample,
  fetchGesturesStatus,
  trainAlphabetModel,
  trainDynamicModel,
  type EvaluationMetrics,
  type GesturesStatusResponse,
} from '../services/mlInference';
import type { TwoHandFrame } from '../services/twoHandFeatures';
import type { CameraStatus, DetectedHandsLabel } from '../types/signai';

interface TrainingDashboardProps {
  cameraStream: MediaStream | null;
  cameraStatus: CameraStatus;
  onStartCamera: () => void;
  onStopCamera: () => void;
  highContrast: boolean;
}

type CategoryKey = 'alphabet' | 'numbers' | 'dynamic_signs';

export function TrainingDashboard({
  cameraStream,
  cameraStatus,
  onStartCamera,
  onStopCamera,
  highContrast,
}: TrainingDashboardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestFrameRef = useRef<TwoHandFrame>({ left: null, right: null });
  const recordingTargetRef = useRef<{
    active: boolean;
    category: CategoryKey;
    label: string;
    targetFrames: number;
    buffer: TwoHandFrame[];
    signerId: string;
    handsLabel: DetectedHandsLabel;
  } | null>(null);

  const [statusData, setStatusData] = useState<GesturesStatusResponse | null>(null);
  const [category, setCategory] = useState<CategoryKey>('alphabet');
  const [selectedLabel, setSelectedLabel] = useState<string>('A');
  const [newGestureLabel, setNewGestureLabel] = useState('');
  const [signerId, setSignerId] = useState('signer_1');
  const [handsLabel, setHandsLabel] = useState<DetectedHandsLabel>('None');
  const [recordProgress, setRecordProgress] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [activeMetricsView, setActiveMetricsView] = useState<'alphabet' | 'dynamic'>('alphabet');

  const refreshStatus = async () => {
    try {
      const data = await fetchGesturesStatus();
      setStatusData(data);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Backend unreachable. Start FastAPI on port 8000 to manage dataset & training.',
      );
    }
  };

  useEffect(() => {
    void refreshStatus();
  }, []);

  useEffect(() => {
    const labels = statusData?.categories[category] ?? [];
    if (labels.length > 0 && !labels.includes(selectedLabel)) {
      setSelectedLabel(labels[0]);
    }
  }, [category, statusData, selectedLabel]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (cameraStream) {
      videoEl.srcObject = cameraStream;
      void videoEl.play().catch(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [cameraStream]);

  useEffect(() => {
    const isActive = cameraStatus === 'active' && Boolean(cameraStream);
    if (!isActive) {
      setHandsLabel('None');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastVideoTime = -1;
    let lastTs = 0;

    const run = async () => {
      try {
        const landmarker = await getHandLandmarker();
        if (cancelled) return;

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
              const ts = Math.max(lastTs + 1, Math.round(nowMs));
              lastTs = ts;
              try {
                const frame = detectHandsInVideoFrame(landmarker, videoEl, ts);
                setHandsLabel(frame.handsLabel);
                drawHandLandmarks(canvasEl, frame.hands);
                latestFrameRef.current = { left: frame.leftHand, right: frame.rightHand };

                const rec = recordingTargetRef.current;
                if (rec && rec.active) {
                  rec.buffer.push({ left: frame.leftHand, right: frame.rightHand });
                  rec.handsLabel = frame.handsLabel;
                  setRecordProgress(`Recording ${rec.buffer.length}/${rec.targetFrames} frames…`);
                  if (rec.buffer.length >= rec.targetFrames) {
                    rec.active = false;
                    const payload = {
                      category: rec.category,
                      label: rec.label,
                      frames: rec.buffer,
                      signer_id: rec.signerId,
                      handedness: rec.handsLabel,
                    };
                    recordingTargetRef.current = null;
                    void collectDatasetSample(payload)
                      .then((res) => {
                        setRecordProgress('');
                        setMessage(
                          `Saved sample for ${res.label} (total: ${res.sample_count} samples).`,
                        );
                        void refreshStatus();
                      })
                      .catch((err) => {
                        setRecordProgress('');
                        setErrorMsg(err instanceof Error ? err.message : 'Failed to save sample');
                      });
                  }
                }
              } catch {
                // ignore transient frame error
              }
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize MediaPipe tracker');
      }
    };
    void run();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [cameraStatus, cameraStream]);

  const handleRecordSample = () => {
    if (cameraStatus !== 'active') {
      setErrorMsg('Start the webcam first to record landmark samples.');
      return;
    }
    setErrorMsg('');
    setMessage('');

    if (category === 'dynamic_signs') {
      recordingTargetRef.current = {
        active: true,
        category,
        label: selectedLabel,
        targetFrames: 30,
        buffer: [],
        signerId: signerId.trim() || 'signer_1',
        handsLabel,
      };
      setRecordProgress('Recording 0/30 frames… perform the dynamic sign now!');
    } else {
      const f = latestFrameRef.current;
      if (!f.left && !f.right) {
        setErrorMsg('No hand detected in frame. Hold your hand clearly in view and try again.');
        return;
      }
      void collectDatasetSample({
        category,
        label: selectedLabel,
        frames: [f],
        signer_id: signerId.trim() || 'signer_1',
        handedness: handsLabel,
      })
        .then((res) => {
          setMessage(`Saved static sample for ${res.label} (total: ${res.sample_count}).`);
          void refreshStatus();
        })
        .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to save sample'));
    }
  };

  const handleAddGesture = async () => {
    const clean = newGestureLabel.trim();
    if (!clean) return;
    setErrorMsg('');
    try {
      const res = await addCustomGesture(category, clean);
      setNewGestureLabel('');
      setSelectedLabel(res.label);
      setMessage(`Added gesture "${res.label}" to ${category}.`);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add gesture');
    }
  };

  const handleTrainAlphabet = async () => {
    setBusyAction('alphabet');
    setErrorMsg('');
    setMessage('');
    try {
      const res = await trainAlphabetModel(120, true);
      setActiveMetricsView('alphabet');
      const acc = res.metrics?.accuracy;
      setMessage(
        acc !== null && acc !== undefined
          ? `Alphabet MLP trained on ${res.train_samples} samples · Held-out test accuracy: ${(acc * 100).toFixed(1)}%`
          : `Alphabet MLP trained on ${res.train_samples} samples (collect >=2 samples per class for test evaluation).`,
      );
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Alphabet training failed');
    } finally {
      setBusyAction('');
    }
  };

  const handleTrainDynamic = async () => {
    setBusyAction('dynamic');
    setErrorMsg('');
    setMessage('');
    try {
      const res = await trainDynamicModel(85);
      setActiveMetricsView('dynamic');
      const acc = res.metrics?.accuracy;
      setMessage(
        acc !== null && acc !== undefined
          ? `Dynamic GRU trained on ${res.train_samples} sequences · Held-out test accuracy: ${(acc * 100).toFixed(1)}%`
          : `Dynamic GRU trained on ${res.train_samples} sequences (collect >=2 samples per class for test evaluation).`,
      );
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dynamic training failed');
    } finally {
      setBusyAction('');
    }
  };

  const handleExportModel = (kind: 'alphabet' | 'dynamic') => {
    const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
    window.open(`${apiBase}/api/ml/models/export/${kind}`, '_blank');
  };

  const cardClass = `rounded-2xl border p-4 ${
    highContrast ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white shadow-sm'
  }`;

  const currentLabels = statusData?.categories[category] ?? [];
  const currentCounts = statusData?.sample_counts[category] ?? {};
  const displayedMetrics: EvaluationMetrics | null | undefined =
    activeMetricsView === 'alphabet'
      ? statusData?.models.alphabet.metrics
      : statusData?.models.dynamic.metrics;

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Model Training &amp; Dataset Lab</h1>
          <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
            Collect two-hand landmark samples, add custom signs, train the Static MLP &amp; Temporal GRU models, and inspect confusion matrices.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshStatus()}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
            highContrast ? 'border-slate-700 bg-slate-900 text-slate-200' : 'border-slate-300 bg-white text-slate-700'
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Counts
        </button>
      </div>

      {message && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-4 py-2.5 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-600/30 bg-rose-600/10 px-4 py-2.5 text-sm font-medium text-rose-600">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Webcam Dataset Collector */}
        <section className={`space-y-4 lg:col-span-5 ${cardClass}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">1. Record Landmark Samples</h2>
            {cameraStatus === 'active' ? (
              <button
                type="button"
                onClick={onStopCamera}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <CameraOff className="h-3.5 w-3.5" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartCamera}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Camera className="h-3.5 w-3.5" />
                Start Camera
              </button>
            )}
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full -scale-x-100 object-cover ${cameraStatus === 'active' ? 'block' : 'hidden'}`}
            />
            <canvas
              ref={canvasRef}
              className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover ${
                cameraStatus === 'active' ? 'block' : 'hidden'
              }`}
            />
            {cameraStatus !== 'active' && (
              <div className="flex h-full items-center justify-center p-4 text-center text-xs text-slate-400">
                Start webcam to capture Left &amp; Right hand landmarks (42 landmarks × 3).
              </div>
            )}
            {cameraStatus === 'active' && (
              <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-slate-900/85 px-2.5 py-1 text-xs font-semibold text-white">
                Hands: {handsLabel}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="block">
              <span className="mb-1 block font-medium">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryKey)}
                className={`w-full rounded-xl border px-3 py-2 ${
                  highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
                }`}
              >
                <option value="alphabet">Alphabet (A–Z)</option>
                <option value="numbers">Numbers (0–9)</option>
                <option value="dynamic_signs">Dynamic Words</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-medium">Signer ID</span>
              <input
                type="text"
                value={signerId}
                onChange={(e) => setSignerId(e.target.value)}
                placeholder="signer_1"
                className={`w-full rounded-xl border px-3 py-2 ${
                  highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
                }`}
              />
            </label>
          </div>

          <div className="flex items-end gap-2 text-xs">
            <label className="flex-1">
              <span className="mb-1 block font-medium">Selected Gesture ({selectedLabel})</span>
              <select
                value={selectedLabel}
                onChange={(e) => setSelectedLabel(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 ${
                  highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
                }`}
              >
                {currentLabels.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl} ({currentCounts[lbl] ?? 0} samples)
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={Boolean(recordProgress)}
              onClick={handleRecordSample}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Radio className="h-4 w-4" />
              {category === 'dynamic_signs' ? 'Record 30 Frames' : 'Capture Sample'}
            </button>
          </div>

          {recordProgress && (
            <p className="text-xs font-semibold text-blue-500">{recordProgress}</p>
          )}

          <div className="flex gap-2 pt-1 text-xs">
            <input
              type="text"
              value={newGestureLabel}
              onChange={(e) => setNewGestureLabel(e.target.value)}
              placeholder="Add custom gesture (e.g. COFFEE)"
              className={`flex-1 rounded-xl border px-3 py-2 ${
                highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
              }`}
            />
            <button
              type="button"
              onClick={() => void handleAddGesture()}
              className="inline-flex items-center gap-1 rounded-xl border border-blue-600 px-3 py-2 font-semibold text-blue-600 hover:bg-blue-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Gesture
            </button>
          </div>
        </section>

        {/* Right: Dataset Counts, Training & Confusion Matrix */}
        <section className="space-y-4 lg:col-span-7">
          <div className={cardClass}>
            <h2 className="text-base font-semibold">2. Dataset Counts ({category})</h2>
            <div className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {currentLabels.map((lbl) => {
                const count = currentCounts[lbl] ?? 0;
                const active = lbl === selectedLabel;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setSelectedLabel(lbl)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : count > 0
                          ? 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700'
                          : highContrast
                            ? 'border-slate-700 bg-slate-800 text-slate-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {lbl}: {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={cardClass}>
            <h2 className="text-base font-semibold">3. Train &amp; Export Neural Models</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className={`rounded-xl border p-3 ${highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                <h3 className="text-sm font-semibold">Static Alphabet &amp; Numbers (MLP)</h3>
                <p className={`mt-1 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                  {statusData?.models.alphabet.trained
                    ? `Trained on ${statusData.models.alphabet.train_samples} samples (${statusData.models.alphabet.labels.length} classes)`
                    : 'Not trained yet — collect samples above first.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleTrainAlphabet()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {busyAction === 'alphabet' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Train Alphabet Model
                  </button>
                  {statusData?.models.alphabet.trained && (
                    <button
                      type="button"
                      onClick={() => handleExportModel('alphabet')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export
                    </button>
                  )}
                </div>
              </div>

              <div className={`rounded-xl border p-3 ${highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                <h3 className="text-sm font-semibold">Dynamic Word Sequences (GRU)</h3>
                <p className={`mt-1 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                  {statusData?.models.dynamic.trained
                    ? `Trained on ${statusData.models.dynamic.train_samples} sequences (${statusData.models.dynamic.labels.length} classes)`
                    : 'Not trained yet — record 30-frame word clips first.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleTrainDynamic()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {busyAction === 'dynamic' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Train Dynamic Model
                  </button>
                  {statusData?.models.dynamic.trained && (
                    <button
                      type="button"
                      onClick={() => handleExportModel('dynamic')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">4. Evaluation &amp; Confusion Matrix</h2>
              <div className="flex gap-1 text-xs">
                {(['alphabet', 'dynamic'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveMetricsView(tab)}
                    className={`rounded-lg px-2.5 py-1 font-semibold capitalize ${
                      activeMetricsView === tab ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {displayedMetrics && displayedMetrics.total_samples > 0 ? (
              <div className="mt-3 space-y-3 text-xs">
                <div className="flex flex-wrap gap-4">
                  <span>
                    <strong>Held-out Test Accuracy:</strong>{' '}
                    {displayedMetrics.accuracy !== null
                      ? `${(displayedMetrics.accuracy * 100).toFixed(1)}% (${displayedMetrics.correct}/${displayedMetrics.total_samples})`
                      : 'N/A'}
                  </span>
                  <span>
                    <strong>Macro F1:</strong>{' '}
                    {displayedMetrics.macro_f1 !== null
                      ? `${(displayedMetrics.macro_f1 * 100).toFixed(1)}%`
                      : 'N/A'}
                  </span>
                </div>

                {displayedMetrics.confusion_matrix.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse text-center text-[11px]">
                      <thead>
                        <tr>
                          <th className="border border-slate-300 px-2 py-1">True \ Pred</th>
                          {displayedMetrics.labels.map((lbl) => (
                            <th key={lbl} className="border border-slate-300 px-2 py-1">
                              {lbl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {displayedMetrics.confusion_matrix.map((row, rIdx) => (
                          <tr key={displayedMetrics.labels[rIdx]}>
                            <th className="border border-slate-300 px-2 py-1 text-left">
                              {displayedMetrics.labels[rIdx]}
                            </th>
                            {row.map((val, cIdx) => (
                              <td
                                key={cIdx}
                                className={`border border-slate-300 px-2 py-1 ${
                                  rIdx === cIdx && val > 0 ? 'bg-emerald-500/20 font-bold' : ''
                                }`}
                              >
                                {val}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <p className={`mt-2 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                {displayedMetrics?.note ||
                  'No held-out test metrics yet. Collect >= 2 samples per gesture (ideally from multiple signers) and train to view measured test accuracy and confusion matrix.'}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
