import type { DetectedHandsLabel, SignMode } from '../types/signai';
import type { HandLandmarkPoint } from './handTracking';
import { getLoadedModels, runDynamicGru, runStaticMlp } from './mlInference';
import type { TwoHandFrame } from './twoHandFeatures';

export interface RecognitionPrediction {
  token: string;
  confidence: number;
  mode: SignMode;
  isUncertain: boolean;
  hands: DetectedHandsLabel;
  source: 'trained-mlp' | 'trained-gru' | 'geometric-baseline';
}

export const CONFIDENCE_THRESHOLD = 0.72;

export const SUPPORTED_STATIC_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
] as const;

export const SUPPORTED_NUMBERS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export const SUPPORTED_STARTER_WORDS = [
  'HELLO', 'GOODBYE', 'THANK_YOU', 'PLEASE', 'SORRY', 'YES', 'NO', 'HELP',
  'STOP', 'EAT', 'DRINK', 'WATER', 'FOOD', 'LOVE', 'HAPPY', 'SAD', 'NAME',
  'FRIEND', 'HOME', 'SCHOOL', 'WORK', 'FAMILY', 'UNDERSTAND', 'WANT',
  'NEED', 'MORE', 'FINISHED',
] as const;

function distance(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function normalizeLandmarks(
  landmarks: HandLandmarkPoint[],
  handedness: 'Left' | 'Right' = 'Right',
): HandLandmarkPoint[] {
  if (landmarks.length < 21) return [];
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmScale = Math.max(distance(wrist, middleMcp), 1e-4);
  const mirrorX = handedness === 'Left' ? -1 : 1;

  return landmarks.map((pt) => ({
    x: ((pt.x - wrist.x) * mirrorX) / palmScale,
    y: (pt.y - wrist.y) / palmScale,
    z: (pt.z - wrist.z) / palmScale,
  }));
}

interface FingerStates {
  thumbOut: boolean;
  thumbTucked: boolean;
  thumbAcrossMiddle: boolean;
  indexExtended: boolean;
  middleExtended: boolean;
  ringExtended: boolean;
  pinkyExtended: boolean;
  indexCurled: boolean;
  middleCurled: boolean;
  ringCurled: boolean;
  pinkyCurled: boolean;
  thumbIndexDist: number;
  thumbMiddlePipDist: number;
  thumbIndexPipDist: number;
  thumbBetweenIndexMiddle: boolean;
  thumbMiddleTipDist: number;
  indexMiddleDist: number;
  isHorizontal: boolean;
  isPointingDown: boolean;
  fingersCrossed: boolean;
  indexHooked: boolean;
}

function extractFingerStates(pts: HandLandmarkPoint[]): FingerStates {
  const wrist = pts[0];

  const isExtended = (tip: number, pip: number, mcp: number) =>
    distance(pts[tip], wrist) > distance(pts[pip], wrist) * 1.06 &&
    distance(pts[tip], pts[mcp]) > distance(pts[pip], pts[mcp]) * 1.04;

  const isCurled = (tip: number, pip: number, mcp: number) =>
    distance(pts[tip], wrist) < distance(pts[pip], wrist) * 1.04 ||
    distance(pts[tip], pts[mcp]) < 0.78;

  const thumbOut =
    distance(pts[4], pts[5]) > 0.55 && distance(pts[4], pts[17]) > 0.85;
  const thumbTucked = distance(pts[4], pts[17]) < 0.95;
  const thumbAcrossMiddle = distance(pts[4], pts[10]) < 0.72;
  const thumbBetweenIndexMiddle =
    pts[4].x > pts[9].x + 0.07 &&
    pts[4].x < pts[5].x - 0.04 &&
    distance(pts[4], pts[6]) < 0.45;
  const isHorizontal = Math.abs(pts[8].x - pts[5].x) > Math.abs(pts[8].y - pts[5].y) * 1.25;
  const isPointingDown = pts[8].y > pts[5].y + 0.15;
  const fingersCrossed =
    (pts[8].x - pts[12].x) * (pts[5].x - pts[9].x) < -0.005;
  const indexHooked =
    distance(pts[8], pts[5]) < distance(pts[6], pts[5]) * 1.4 &&
    distance(pts[8], wrist) > distance(pts[12], wrist) * 1.15;

  return {
    thumbOut,
    thumbTucked,
    thumbAcrossMiddle,
    indexExtended: isExtended(8, 6, 5),
    middleExtended: isExtended(12, 10, 9),
    ringExtended: isExtended(16, 14, 13),
    pinkyExtended: isExtended(20, 18, 17),
    indexCurled: isCurled(8, 6, 5),
    middleCurled: isCurled(12, 10, 9),
    ringCurled: isCurled(16, 14, 13),
    pinkyCurled: isCurled(20, 18, 17),
    thumbIndexDist: distance(pts[4], pts[8]),
    thumbMiddlePipDist: distance(pts[4], pts[10]),
    thumbIndexPipDist: distance(pts[4], pts[6]),
    thumbBetweenIndexMiddle,
    thumbMiddleTipDist: distance(pts[4], pts[12]),
    indexMiddleDist: distance(pts[8], pts[12]),
    isHorizontal,
    isPointingDown,
    fingersCrossed,
    indexHooked,
  };
}

/**
 * Geometric fallback classifier used before a custom ML model is trained on user data.
 */
export function classifyLandmarks(
  rawLandmarks: HandLandmarkPoint[],
  mode: SignMode,
  handedness: 'Left' | 'Right' = 'Right',
  handsLabel: DetectedHandsLabel = handedness,
): RecognitionPrediction {
  const pts = normalizeLandmarks(rawLandmarks, handedness);
  if (pts.length < 21) {
    return {
      token: 'UNKNOWN',
      confidence: 0,
      mode,
      isUncertain: true,
      hands: handsLabel,
      source: 'geometric-baseline',
    };
  }

  const f = extractFingerStates(pts);

  if (mode === 'letter' || mode === 'auto') {
    if (f.thumbIndexDist < 0.42 && f.middleExtended && f.ringExtended && f.pinkyExtended) {
      return { token: 'F', confidence: 0.86, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.thumbIndexDist < 0.42 && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'O', confidence: 0.84, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.isPointingDown && f.indexExtended && f.middleExtended && f.ringCurled && f.pinkyCurled) {
      return { token: 'P', confidence: 0.81, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.isPointingDown && f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'Q', confidence: 0.81, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.thumbOut && f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'L', confidence: 0.9, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.thumbOut && f.pinkyExtended && f.indexCurled && f.middleCurled && f.ringCurled) {
      return { token: 'Y', confidence: 0.88, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (!f.thumbOut && f.pinkyExtended && f.indexCurled && f.middleCurled && f.ringCurled) {
      return { token: 'I', confidence: 0.87, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyCurled) {
      return { token: 'W', confidence: 0.86, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.indexExtended && f.middleExtended && f.ringCurled && f.pinkyCurled) {
      if (f.isHorizontal) {
        return { token: 'H', confidence: 0.8, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      if (f.fingersCrossed) {
        return { token: 'R', confidence: 0.82, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      if (f.thumbMiddlePipDist < 0.55) {
        return { token: 'K', confidence: 0.82, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      const token = f.indexMiddleDist > 0.42 ? 'V' : 'U';
      return { token, confidence: 0.85, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: f.isHorizontal ? 'G' : 'D', confidence: 0.82, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.indexHooked && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'X', confidence: 0.78, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyExtended && f.thumbTucked) {
      return { token: 'B', confidence: 0.88, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }
    if (f.indexCurled && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      if (distance(pts[4], pts[14]) < 0.65 && pts[4].y < pts[17].y) {
        return { token: 'M', confidence: 0.77, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      if (f.thumbBetweenIndexMiddle) {
        return { token: 'T', confidence: 0.78, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      if (f.thumbMiddleTipDist < 0.52 && pts[4].y > pts[12].y - 0.02 && pts[4].y > pts[10].y + 0.08) {
        return { token: 'E', confidence: 0.77, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      if (f.thumbAcrossMiddle) {
        return { token: 'S', confidence: 0.81, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
      if (!f.thumbTucked) {
        return { token: 'A', confidence: 0.81, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
      }
    }
    if (
      !f.indexExtended &&
      !f.middleExtended &&
      !f.indexCurled &&
      !f.middleCurled &&
      f.thumbIndexDist >= 0.42 &&
      f.thumbIndexDist <= 1.25
    ) {
      return { token: 'C', confidence: 0.77, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
    }

    if (mode === 'letter') {
      return { token: 'UNKNOWN', confidence: 0.45, mode, isUncertain: true, hands: handsLabel, source: 'geometric-baseline' };
    }
  }

  // Word mode baseline
  if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyExtended && f.thumbOut) {
    return { token: 'HELLO', confidence: 0.85, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
  }
  if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyExtended && f.thumbTucked) {
    return { token: 'PLEASE', confidence: 0.79, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
  }
  if (f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
    return { token: 'YOU', confidence: 0.81, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
  }
  if (f.indexCurled && f.middleCurled && f.ringCurled && f.pinkyCurled && f.thumbTucked) {
    return { token: 'YES', confidence: 0.78, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
  }
  if (f.thumbIndexDist < 0.42 && f.middleCurled && f.ringCurled && f.pinkyCurled) {
    return { token: 'LEARN', confidence: 0.75, mode, isUncertain: false, hands: handsLabel, source: 'geometric-baseline' };
  }

  return {
    token: 'UNKNOWN',
    confidence: 0.42,
    mode,
    isUncertain: true,
    hands: handsLabel,
    source: 'geometric-baseline',
  };
}

interface MotionSample {
  tMs: number;
  indexTip: { x: number; y: number };
  pinkyTip: { x: number; y: number };
  baseToken: string;
}

export class DynamicLetterTracker {
  private samples: MotionSample[] = [];
  private readonly windowMs: number;

  constructor(windowMs = 1100) {
    this.windowMs = windowMs;
  }

  reset(): void {
    this.samples = [];
  }

  push(
    rawLandmarks: HandLandmarkPoint[],
    basePrediction: RecognitionPrediction,
    nowMs: number,
  ): RecognitionPrediction {
    if ((basePrediction.mode !== 'letter' && basePrediction.mode !== 'auto') || rawLandmarks.length < 21) {
      return basePrediction;
    }

    this.samples.push({
      tMs: nowMs,
      indexTip: { x: rawLandmarks[8].x, y: rawLandmarks[8].y },
      pinkyTip: { x: rawLandmarks[20].x, y: rawLandmarks[20].y },
      baseToken: basePrediction.token,
    });
    this.samples = this.samples.filter((s) => nowMs - s.tMs <= this.windowMs);

    if (this.samples.length < 5) {
      return basePrediction;
    }

    const iSamples = this.samples.filter((s) => s.baseToken === 'I');
    if (iSamples.length >= 5) {
      const first = iSamples[0].pinkyTip;
      const last = iSamples[iSamples.length - 1].pinkyTip;
      const maxY = Math.max(...iSamples.map((s) => s.pinkyTip.y));
      if (maxY - first.y > 0.075 && Math.abs(last.x - first.x) > 0.055) {
        return { ...basePrediction, token: 'J', confidence: 0.82, isUncertain: false };
      }
    }

    const dSamples = this.samples.filter((s) => s.baseToken === 'D');
    if (dSamples.length >= 6) {
      const xs = dSamples.map((s) => s.indexTip.x);
      const ys = dSamples.map((s) => s.indexTip.y);
      const spanX = Math.max(...xs) - Math.min(...xs);
      const spanY = Math.max(...ys) - Math.min(...ys);
      let reversals = 0;
      let prevDir = 0;
      for (let i = 1; i < xs.length; i++) {
        const dx = xs[i] - xs[i - 1];
        if (Math.abs(dx) < 0.012) continue;
        const dir = dx > 0 ? 1 : -1;
        if (prevDir !== 0 && dir !== prevDir) reversals += 1;
        prevDir = dir;
      }
      if (spanX > 0.08 && spanY > 0.06 && reversals >= 2) {
        return { ...basePrediction, token: 'Z', confidence: 0.81, isUncertain: false };
      }
    }

    return basePrediction;
  }
}

/**
 * Combined two-hand recognition pipeline: uses trained MLP & GRU models when available,
 * falling back cleanly to the geometric baseline.
 */
export class TwoHandRecognitionPipeline {
  private readonly letterTracker = new DynamicLetterTracker();
  private readonly sequenceBuffer: TwoHandFrame[] = [];
  private lastDynamicEvalMs = 0;

  reset(): void {
    this.letterTracker.reset();
    this.sequenceBuffer.length = 0;
    this.lastDynamicEvalMs = 0;
  }

  predict(
    leftHand: HandLandmarkPoint[] | null,
    rightHand: HandLandmarkPoint[] | null,
    mode: SignMode,
    nowMs: number,
  ): RecognitionPrediction | null {
    if (!leftHand && !rightHand) {
      this.sequenceBuffer.length = 0;
      return null;
    }

    const handsLabel: DetectedHandsLabel =
      leftHand && rightHand ? 'Both' : leftHand ? 'Left' : 'Right';

    const { alphabet: alphaModel, dynamic: dynModel } = getLoadedModels();

    // Maintain rolling 30-frame buffer for temporal word inference
    this.sequenceBuffer.push({ left: leftHand, right: rightHand });
    if (this.sequenceBuffer.length > 30) {
      this.sequenceBuffer.shift();
    }

    // 1. Dynamic Word Mode (GRU temporal model if trained)
    if ((mode === 'word' || mode === 'auto') && dynModel && this.sequenceBuffer.length >= 16) {
      if (nowMs - this.lastDynamicEvalMs >= 120) {
        this.lastDynamicEvalMs = nowMs;
      }
      const res = runDynamicGru(dynModel, this.sequenceBuffer);
      const isValid = res.token !== 'UNKNOWN' && res.confidence >= CONFIDENCE_THRESHOLD;
      if (mode === 'word' || isValid) {
        return {
          token: isValid ? res.token : 'UNKNOWN',
          confidence: res.confidence,
          mode,
          isUncertain: !isValid,
          hands: handsLabel,
          source: 'trained-gru',
        };
      }
    }

    // 2. Static Alphabet / Number Mode (Trained MLP + dynamic J/Z tracking)
    if ((mode === 'letter' || mode === 'auto') && alphaModel) {
      const res = runStaticMlp(alphaModel, leftHand, rightHand);
      const isValid = res.token !== 'UNKNOWN' && res.confidence >= CONFIDENCE_THRESHOLD;
      const mlpPred: RecognitionPrediction = {
        token: isValid ? res.token : 'UNKNOWN',
        confidence: res.confidence,
        mode,
        isUncertain: !isValid,
        hands: handsLabel,
        source: 'trained-mlp',
      };
      const primary = rightHand ?? leftHand!;
      return this.letterTracker.push(primary, mlpPred, nowMs);
    }

    // 3. Geometric fallback when ML models have not been trained yet
    const primary = rightHand ?? leftHand!;
    const primarySide: 'Left' | 'Right' = rightHand ? 'Right' : 'Left';
    const base = classifyLandmarks(primary, mode, primarySide, handsLabel);
    return this.letterTracker.push(primary, base, nowMs);
  }
}

export function formatPredictionState(prediction: RecognitionPrediction | null): string {
  if (!prediction) {
    return 'Show one or both hands to begin recognition.';
  }
  if (prediction.isUncertain || prediction.confidence < CONFIDENCE_THRESHOLD) {
    return `Low Confidence (${Math.round(prediction.confidence * 100)}%) — UNKNOWN`;
  }
  return `${prediction.token} (${Math.round(prediction.confidence * 100)}%)`;
}

/**
 * Sliding-window prediction stabilizer preventing frame-level jitter and duplicate spam.
 */
export class DraftAssembler {
  private readonly window: Array<{ token: string; tMs: number }> = [];
  private candidateToken = '';
  private candidateSinceMs = 0;
  private lastCommittedToken = '';
  private lastCommittedAtMs = 0;
  private readonly holdMs: number;
  private readonly repeatCooldownMs: number;

  constructor(holdMs = 550, repeatCooldownMs = 1400) {
    this.holdMs = holdMs;
    this.repeatCooldownMs = repeatCooldownMs;
  }

  reset(): void {
    this.window.length = 0;
    this.candidateToken = '';
    this.candidateSinceMs = 0;
    this.lastCommittedToken = '';
    this.lastCommittedAtMs = 0;
  }

  push(prediction: RecognitionPrediction | null, nowMs: number): string | null {
    if (!prediction || prediction.isUncertain || prediction.confidence < CONFIDENCE_THRESHOLD || prediction.token === 'UNKNOWN') {
      this.candidateToken = '';
      this.candidateSinceMs = 0;
      if (!prediction) {
        this.lastCommittedToken = '';
        this.window.length = 0;
      }
      return null;
    }

    // Sliding window majority vote over last 700ms
    this.window.push({ token: prediction.token, tMs: nowMs });
    while (this.window.length > 7 || (this.window.length > 0 && nowMs - this.window[0].tMs > 700)) {
      this.window.shift();
    }

    const counts = new Map<string, number>();
    for (const item of this.window) {
      counts.set(item.token, (counts.get(item.token) ?? 0) + 1);
    }
    let dominant = prediction.token;
    let dominantCount = 0;
    for (const [tok, count] of counts.entries()) {
      if (count > dominantCount) {
        dominant = tok;
        dominantCount = count;
      }
    }

    if (dominant !== this.candidateToken) {
      this.candidateToken = dominant;
      this.candidateSinceMs = nowMs;
      return null;
    }

    if (nowMs - this.candidateSinceMs < this.holdMs) {
      return null;
    }

    const sameAsLast = dominant === this.lastCommittedToken;
    if (sameAsLast && nowMs - this.lastCommittedAtMs < this.repeatCooldownMs) {
      return null;
    }

    this.lastCommittedToken = dominant;
    this.lastCommittedAtMs = nowMs;
    this.candidateSinceMs = nowMs;
    return dominant;
  }
}

/**
 * Formats a list of confirmed ASL sign tokens cleanly while preserving original tokens.
 */
export function formatSignedTokens(tokens: string[]): string {
  return tokens
    .map((t) => t.replace(/_/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}
