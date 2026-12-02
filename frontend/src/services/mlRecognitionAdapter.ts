import type { HandTrackingFrame } from './handTracking';
import { liveHandTrackingBridge } from './mediapipeToAvatar';
import {
  CONFIDENCE_THRESHOLD,
  DraftAssembler,
  TwoHandRecognitionPipeline,
  type RecognitionPrediction,
} from './recognition';
import type { AslPlan, SignMode } from '../types/signai';

export interface AdaptedRecognitionResult {
  prediction: RecognitionPrediction | null;
  accepted: boolean;
  committedToken: string | null;
}

/**
 * Clean boundary adapter connecting the existing Two-Hand MediaPipe + MLP/GRU
 * recognition pipeline to the UI draft builder and validated avatar generator.
 */
export class MlRecognitionAdapter {
  private readonly pipeline = new TwoHandRecognitionPipeline();
  private readonly assembler = new DraftAssembler();

  reset(): void {
    this.pipeline.reset();
    this.assembler.reset();
  }

  processFrame(
    frame: HandTrackingFrame,
    mode: SignMode,
    timestampMs: number,
    isPaused = false,
  ): AdaptedRecognitionResult {
    liveHandTrackingBridge.publishFrame(frame);
    if (isPaused) {
      return { prediction: null, accepted: false, committedToken: null };
    }

    const raw = this.pipeline.predict(frame.leftHand, frame.rightHand, mode, timestampMs);
    if (!raw) {
      this.assembler.push(null, timestampMs);
      return { prediction: null, accepted: false, committedToken: null };
    }

    const accepted =
      !raw.isUncertain && raw.token !== 'UNKNOWN' && raw.confidence >= CONFIDENCE_THRESHOLD;
    const normalized: RecognitionPrediction = accepted
      ? raw
      : { ...raw, token: 'UNKNOWN', isUncertain: true };

    const committedToken = this.assembler.push(normalized, timestampMs);
    return {
      prediction: normalized,
      accepted,
      committedToken,
    };
  }
}

/**
 * Converts a single recognized ML label into an explicit, validated ASL avatar preview plan.
 */
export function recognizedTokenToAvatarPlan(token: string, spokenHint?: string): AslPlan {
  const normalizedId = token.trim().toUpperCase().replace(/\s+/g, '_');
  const isSingleLetter = /^[A-Z]$/.test(normalizedId);
  const isSingleDigit = /^[0-9]$/.test(normalizedId);

  return {
    coverage: 'full',
    translation_meaning: spokenHint || token,
    asl_structure: isSingleLetter
      ? 'ASL Fingerspelling (A-Z)'
      : isSingleDigit
        ? 'ASL Number Sign (0-9)'
        : 'Recognized Sign Echo',
    note: `Validated gesture preview: ${normalizedId}`,
    glosses: [
      {
        id: isSingleLetter
          ? `LETTER_${normalizedId}`
          : isSingleDigit
            ? `NUMBER_${normalizedId}`
            : normalizedId,
        label: isSingleLetter
          ? `Letter ${normalizedId}`
          : isSingleDigit
            ? `Number ${normalizedId}`
            : normalizedId.replace(/_/g, '-'),
        kind: isSingleLetter || isSingleDigit ? 'fingerspell' : 'sign',
        durationMs: normalizedId === 'J' || normalizedId === 'Z' ? 1200 : 900,
      },
    ],
  };
}
