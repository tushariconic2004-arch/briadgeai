import { resolvePublicAsset } from './assets';
import type { HandLandmarkPoint } from './handTracking';
import {
  extractTwoHandSequenceFeatures,
  extractTwoHandStaticFeatures,
  type TwoHandFrame,
} from './twoHandFeatures';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export interface StaticMlpModel {
  model_type: 'static_mlp_v1';
  feature_dim: number;
  labels: string[];
  mean: number[];
  std: number[];
  train_samples?: number;
  metrics?: EvaluationMetrics | null;
  layers: Array<{ W: number[][]; b: number[] }>;
}

export interface DynamicGruModel {
  model_type: 'dynamic_gru_v1';
  feature_dim: number;
  seq_len: number;
  hidden_size: number;
  labels: string[];
  mean: number[];
  std: number[];
  train_samples?: number;
  metrics?: EvaluationMetrics | null;
  weights: {
    Wz: number[][];
    Uz: number[][];
    bz: number[];
    Wr: number[][];
    Ur: number[][];
    br: number[];
    Wh: number[][];
    Uh: number[][];
    bh: number[];
    Wcls: number[][];
    bcls: number[];
  };
}

export interface EvaluationMetrics {
  accuracy: number | null;
  macro_f1: number | null;
  total_samples: number;
  correct: number;
  labels: string[];
  confusion_matrix: number[][];
  per_class?: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  note?: string;
}

export interface GesturesStatusResponse {
  categories: Record<'alphabet' | 'numbers' | 'dynamic_signs', string[]>;
  sample_counts: Record<'alphabet' | 'numbers' | 'dynamic_signs', Record<string, number>>;
  models: {
    alphabet: {
      trained: boolean;
      labels: string[];
      train_samples: number;
      trained_at: number | null;
      metrics: EvaluationMetrics | null;
    };
    dynamic: {
      trained: boolean;
      labels: string[];
      train_samples: number;
      trained_at: number | null;
      metrics: EvaluationMetrics | null;
    };
  };
}

let cachedAlphabetModel: StaticMlpModel | null = null;
let cachedDynamicModel: DynamicGruModel | null = null;

function softmax(logits: number[]): number[] {
  const maxLogit = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

function sigmoid(x: number): number {
  const c = Math.max(-20, Math.min(20, x));
  return 1 / (1 + Math.exp(-c));
}

export function runStaticMlp(
  model: StaticMlpModel,
  left: HandLandmarkPoint[] | null,
  right: HandLandmarkPoint[] | null,
): { token: string; confidence: number } {
  const raw = extractTwoHandStaticFeatures(left, right);
  let h = raw.map((val, idx) => (val - (model.mean[idx] ?? 0)) / (model.std[idx] || 1));

  for (let l = 0; l < model.layers.length; l++) {
    const { W, b } = model.layers[l];
    const outDim = b.length;
    const next = new Array<number>(outDim).fill(0);
    for (let j = 0; j < outDim; j++) {
      let acc = b[j];
      for (let i = 0; i < h.length; i++) {
        acc += h[i] * W[i][j];
      }
      next[j] = l < model.layers.length - 1 ? Math.max(0, acc) : acc;
    }
    h = next;
  }

  const probs = softmax(h);
  let bestIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[bestIdx]) bestIdx = i;
  }
  return {
    token: model.labels[bestIdx] ?? 'UNKNOWN',
    confidence: probs[bestIdx] ?? 0,
  };
}

export function runDynamicGru(
  model: DynamicGruModel,
  frames: TwoHandFrame[],
): { token: string; confidence: number } {
  const seq = extractTwoHandSequenceFeatures(frames, model.seq_len || 30);
  const H = model.hidden_size;
  const w = model.weights;
  let h = new Array<number>(H).fill(0);
  const hSum = new Array<number>(H).fill(0);

  for (let t = 0; t < seq.length; t++) {
    const xt = seq[t].map((val, idx) => (val - (model.mean[idx] ?? 0)) / (model.std[idx] || 1));
    const z = new Array<number>(H);
    const r = new Array<number>(H);

    for (let j = 0; j < H; j++) {
      let zAcc = w.bz[j];
      let rAcc = w.br[j];
      for (let i = 0; i < xt.length; i++) {
        zAcc += xt[i] * w.Wz[i][j];
        rAcc += xt[i] * w.Wr[i][j];
      }
      for (let k = 0; k < H; k++) {
        zAcc += h[k] * w.Uz[k][j];
        rAcc += h[k] * w.Ur[k][j];
      }
      z[j] = sigmoid(zAcc);
      r[j] = sigmoid(rAcc);
    }

    const hNext = new Array<number>(H);
    for (let j = 0; j < H; j++) {
      let hAcc = w.bh[j];
      for (let i = 0; i < xt.length; i++) {
        hAcc += xt[i] * w.Wh[i][j];
      }
      for (let k = 0; k < H; k++) {
        hAcc += r[k] * h[k] * w.Uh[k][j];
      }
      const hTilde = Math.tanh(hAcc);
      hNext[j] = (1 - z[j]) * h[j] + z[j] * hTilde;
      hSum[j] += hNext[j];
    }
    h = hNext;
  }

  const feat = [...h, ...hSum.map((v) => v / seq.length)];
  const numClasses = model.labels.length;
  const logits = new Array<number>(numClasses).fill(0);
  for (let c = 0; c < numClasses; c++) {
    let acc = w.bcls[c];
    for (let i = 0; i < feat.length; i++) {
      acc += feat[i] * w.Wcls[i][c];
    }
    logits[c] = acc;
  }

  const probs = softmax(logits);
  let bestIdx = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i] > probs[bestIdx]) bestIdx = i;
  }
  return {
    token: model.labels[bestIdx] ?? 'UNKNOWN',
    confidence: probs[bestIdx] ?? 0,
  };
}

export async function loadTrainedModels(forceReload = false): Promise<{
  alphabet: StaticMlpModel | null;
  dynamic: DynamicGruModel | null;
}> {
  if (!forceReload && (cachedAlphabetModel || cachedDynamicModel)) {
    return { alphabet: cachedAlphabetModel, dynamic: cachedDynamicModel };
  }

  const loadJson = async <T>(urls: string[]): Promise<T | null> => {
    for (const url of urls) {
      try {
        const resp = await fetch(`${url}?t=${Date.now()}`);
        if (resp.ok) {
          return (await resp.json()) as T;
        }
      } catch {
        // try next URL
      }
    }
    return null;
  };

  cachedAlphabetModel = await loadJson<StaticMlpModel>([
    `${API_BASE_URL}/api/ml/models/export/alphabet`,
    resolvePublicAsset('models/alphabet_model.json'),
  ]);
  cachedDynamicModel = await loadJson<DynamicGruModel>([
    `${API_BASE_URL}/api/ml/models/export/dynamic`,
    resolvePublicAsset('models/dynamic_model.json'),
  ]);

  return { alphabet: cachedAlphabetModel, dynamic: cachedDynamicModel };
}

export function getLoadedModels() {
  return { alphabet: cachedAlphabetModel, dynamic: cachedDynamicModel };
}

export async function fetchGesturesStatus(): Promise<GesturesStatusResponse> {
  const resp = await fetch(`${API_BASE_URL}/api/ml/gestures`);
  if (!resp.ok) throw new Error(`Failed to load gestures (${resp.status})`);
  return (await resp.json()) as GesturesStatusResponse;
}

export async function addCustomGesture(category: 'alphabet' | 'numbers' | 'dynamic_signs', label: string) {
  const resp = await fetch(`${API_BASE_URL}/api/ml/gestures`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category, label }),
  });
  if (!resp.ok) throw new Error(await resp.text());
  return resp.json();
}

export async function collectDatasetSample(payload: {
  category: 'alphabet' | 'numbers' | 'dynamic_signs';
  label: string;
  frames: TwoHandFrame[];
  signer_id: string;
  handedness: string;
}) {
  const toArrays = (pts: HandLandmarkPoint[] | null) =>
    pts ? pts.map((p) => [p.x, p.y, p.z]) : null;
  const resp = await fetch(`${API_BASE_URL}/api/ml/dataset/collect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      frames: payload.frames.map((f) => ({
        left: toArrays(f.left),
        right: toArrays(f.right),
      })),
    }),
  });
  if (!resp.ok) throw new Error(await resp.text());
  return (await resp.json()) as { category: string; label: string; sample_count: number };
}

export async function trainAlphabetModel(epochs = 120, includeNumbers = true) {
  const resp = await fetch(`${API_BASE_URL}/api/ml/train/alphabet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ epochs, include_numbers: includeNumbers }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: 'Training failed' }));
    throw new Error(err.detail || 'Alphabet training failed');
  }
  const data = await resp.json();
  await loadTrainedModels(true);
  return data;
}

export async function trainDynamicModel(epochs = 85) {
  const resp = await fetch(`${API_BASE_URL}/api/ml/train/dynamic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ epochs }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: 'Training failed' }));
    throw new Error(err.detail || 'Dynamic training failed');
  }
  const data = await resp.json();
  await loadTrainedModels(true);
  return data;
}
