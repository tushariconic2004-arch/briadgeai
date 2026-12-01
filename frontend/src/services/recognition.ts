import type { SignMode } from '../types/signai';
import type { HandLandmarkPoint } from './handTracking';

export interface RecognitionPrediction {
  token: string;
  confidence: number;
  mode: SignMode;
  isUncertain: boolean;
}

export const CONFIDENCE_THRESHOLD = 0.72;

export const SUPPORTED_STATIC_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'F',
  'I',
  'L',
  'O',
  'U',
  'V',
  'W',
  'Y',
] as const;

export const SUPPORTED_STARTER_WORDS = [
  'HELLO',
  'YES',
  'YOU',
  'PLEASE',
  'LEARN',
] as const;

function distance(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Translates landmarks relative to the wrist (0), normalizes by palm scale (0 -> 9),
 * and mirrors X for left-handed signers so geometry is handedness-invariant.
 */
export function normalizeLandmarks(
  landmarks: HandLandmarkPoint[],
  handedness: 'Left' | 'Right' = 'Right',
): HandLandmarkPoint[] {
  if (landmarks.length < 21) {
    return [];
  }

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
  indexExtended: boolean;
  middleExtended: boolean;
  ringExtended: boolean;
  pinkyExtended: boolean;
  indexCurled: boolean;
  middleCurled: boolean;
  ringCurled: boolean;
  pinkyCurled: boolean;
  thumbIndexDist: number;
  indexMiddleDist: number;
  indexPinkyDist: number;
}

function extractFingerStates(pts: HandLandmarkPoint[]): FingerStates {
  const wrist = pts[0];

  const isExtended = (tip: number, pip: number, mcp: number) =>
    distance(pts[tip], wrist) > distance(pts[pip], wrist) * 1.12 &&
    distance(pts[tip], pts[mcp]) > distance(pts[pip], pts[mcp]) * 1.08;

  const isCurled = (tip: number, pip: number, mcp: number) =>
    distance(pts[tip], wrist) < distance(pts[pip], wrist) * 1.03 ||
    distance(pts[tip], pts[mcp]) < 0.72;

  const thumbOut =
    distance(pts[4], pts[5]) > 0.65 && distance(pts[4], pts[17]) > 0.95;
  const thumbTucked = distance(pts[4], pts[17]) < 0.85;

  return {
    thumbOut,
    thumbTucked,
    indexExtended: isExtended(8, 6, 5),
    middleExtended: isExtended(12, 10, 9),
    ringExtended: isExtended(16, 14, 13),
    pinkyExtended: isExtended(20, 18, 17),
    indexCurled: isCurled(8, 6, 5),
    middleCurled: isCurled(12, 10, 9),
    ringCurled: isCurled(16, 14, 13),
    pinkyCurled: isCurled(20, 18, 17),
    thumbIndexDist: distance(pts[4], pts[8]),
    indexMiddleDist: distance(pts[8], pts[12]),
    indexPinkyDist: distance(pts[8], pts[20]),
  };
}

/**
 * Classifies normalized 21-point hand landmarks into supported starter ASL letters or words.
 */
export function classifyLandmarks(
  rawLandmarks: HandLandmarkPoint[],
  mode: SignMode,
  handedness: 'Left' | 'Right' = 'Right',
): RecognitionPrediction {
  const pts = normalizeLandmarks(rawLandmarks, handedness);
  if (pts.length < 21) {
    return { token: '', confidence: 0, mode, isUncertain: true };
  }

  const f = extractFingerStates(pts);

  if (mode === 'letter') {
    if (f.thumbIndexDist < 0.42 && f.middleExtended && f.ringExtended && f.pinkyExtended) {
      return { token: 'F', confidence: 0.86, mode, isUncertain: false };
    }
    if (f.thumbIndexDist < 0.42 && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'O', confidence: 0.84, mode, isUncertain: false };
    }
    if (f.thumbOut && f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'L', confidence: 0.9, mode, isUncertain: false };
    }
    if (f.thumbOut && f.pinkyExtended && f.indexCurled && f.middleCurled && f.ringCurled) {
      return { token: 'Y', confidence: 0.88, mode, isUncertain: false };
    }
    if (!f.thumbOut && f.pinkyExtended && f.indexCurled && f.middleCurled && f.ringCurled) {
      return { token: 'I', confidence: 0.87, mode, isUncertain: false };
    }
    if (f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
      return { token: 'D', confidence: 0.83, mode, isUncertain: false };
    }
    if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyCurled) {
      return { token: 'W', confidence: 0.86, mode, isUncertain: false };
    }
    if (f.indexExtended && f.middleExtended && f.ringCurled && f.pinkyCurled) {
      const token = f.indexMiddleDist > 0.42 ? 'V' : 'U';
      return { token, confidence: 0.85, mode, isUncertain: false };
    }
    if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyExtended && f.thumbTucked) {
      return { token: 'B', confidence: 0.88, mode, isUncertain: false };
    }
    if (f.indexCurled && f.middleCurled && f.ringCurled && f.pinkyCurled && !f.thumbTucked) {
      return { token: 'A', confidence: 0.81, mode, isUncertain: false };
    }
    if (
      !f.indexExtended &&
      !f.middleExtended &&
      !f.indexCurled &&
      !f.middleCurled &&
      f.thumbIndexDist >= 0.42 &&
      f.thumbIndexDist <= 1.25
    ) {
      return { token: 'C', confidence: 0.77, mode, isUncertain: false };
    }

    return { token: '?', confidence: 0.45, mode, isUncertain: true };
  }

  // Word mode starter vocabulary
  if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyExtended && f.thumbOut) {
    return { token: 'HELLO', confidence: 0.85, mode, isUncertain: false };
  }
  if (f.indexExtended && f.middleExtended && f.ringExtended && f.pinkyExtended && f.thumbTucked) {
    return { token: 'PLEASE', confidence: 0.79, mode, isUncertain: false };
  }
  if (f.indexExtended && f.middleCurled && f.ringCurled && f.pinkyCurled) {
    return { token: 'YOU', confidence: 0.81, mode, isUncertain: false };
  }
  if (f.indexCurled && f.middleCurled && f.ringCurled && f.pinkyCurled && f.thumbTucked) {
    return { token: 'YES', confidence: 0.78, mode, isUncertain: false };
  }
  if (f.thumbIndexDist < 0.42 && f.middleCurled && f.ringCurled && f.pinkyCurled) {
    return { token: 'LEARN', confidence: 0.75, mode, isUncertain: false };
  }

  return { token: '?', confidence: 0.42, mode, isUncertain: true };
}

export function formatPredictionState(prediction: RecognitionPrediction | null): string {
  if (!prediction) {
    return 'Show a hand to the camera to begin recognition.';
  }
  if (prediction.isUncertain || prediction.confidence < CONFIDENCE_THRESHOLD) {
    return 'Uncertain sign — please hold steady or repeat.';
  }
  return `${prediction.token} (${Math.round(prediction.confidence * 100)}%)`;
}

/**
 * Debounces live frame predictions using a hold-duration window so transient
 * hand transitions do not pollute the editable text draft.
 */
export class DraftAssembler {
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
    this.candidateToken = '';
    this.candidateSinceMs = 0;
    this.lastCommittedToken = '';
    this.lastCommittedAtMs = 0;
  }

  /**
   * Returns a committed token when a stable confident sign has been held long enough.
   */
  push(prediction: RecognitionPrediction | null, nowMs: number): string | null {
    if (!prediction || prediction.isUncertain || prediction.confidence < CONFIDENCE_THRESHOLD) {
      this.candidateToken = '';
      this.candidateSinceMs = 0;
      if (!prediction) {
        this.lastCommittedToken = '';
      }
      return null;
    }

    if (prediction.token !== this.candidateToken) {
      this.candidateToken = prediction.token;
      this.candidateSinceMs = nowMs;
      return null;
    }

    if (nowMs - this.candidateSinceMs < this.holdMs) {
      return null;
    }

    const sameAsLast = prediction.token === this.lastCommittedToken;
    if (sameAsLast && nowMs - this.lastCommittedAtMs < this.repeatCooldownMs) {
      return null;
    }

    this.lastCommittedToken = prediction.token;
    this.lastCommittedAtMs = nowMs;
    this.candidateSinceMs = nowMs;
    return prediction.token;
  }
}
