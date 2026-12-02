import { describe, expect, it } from 'vitest';
import { ALPHABET_ANIMATIONS, VOCAB_ANIMATIONS } from './aslPoses';
import { IDLE_POSE, sampleGlossTimeline, summarizeAslPlan } from './avatar';
import { landmarksToHandPose } from './mediapipeToAvatar';
import { speechController } from './speechService';
import type { AslGlossToken } from '../types/signai';

describe('ASL pose coverage', () => {
  it('defines all 26 alphabet signs A-Z with dynamic motion for J and Z', () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    for (const letter of alphabet) {
      expect(ALPHABET_ANIMATIONS[letter]?.length).toBeGreaterThanOrEqual(1);
    }
    expect(ALPHABET_ANIMATIONS.J.length).toBeGreaterThanOrEqual(3);
    expect(ALPHABET_ANIMATIONS.Z.length).toBeGreaterThanOrEqual(4);
  });

  it('defines two-handed signs and NMM facial markers', () => {
    expect(VOCAB_ANIMATIONS.HELP[0].pose.lHand).toBeDefined();
    expect(VOCAB_ANIMATIONS.WHAT[0].pose.lHand).toBeDefined();
    expect(VOCAB_ANIMATIONS.NMM_WH_Q[0].pose.browOffset).toBeLessThan(0);
    expect(VOCAB_ANIMATIONS.NMM_YN_Q[0].pose.browOffset).toBeGreaterThan(0);
  });
});

describe('sampleGlossTimeline', () => {
  const glosses: AslGlossToken[] = [
    { id: 'HELLO', label: 'HELLO', kind: 'sign', durationMs: 900 },
    { id: 'FS:KAIZ', label: 'FS:KAI-Z', kind: 'fingerspell', durationMs: 1200 },
    { id: 'THANK_YOU', label: 'THANK-YOU', kind: 'sign', durationMs: 1000 },
  ];

  it('returns idle and finished when glosses are empty', () => {
    const sample = sampleGlossTimeline([], 0);
    expect(sample.finished).toBe(true);
    expect(sample.pose).toEqual(IDLE_POSE);
  });

  it('tracks active token index and fingerspelling letter sublabel across timeline', () => {
    const first = sampleGlossTimeline(glosses, 350);
    expect(first.activeIndex).toBe(0);
    expect(first.activeToken?.id).toBe('HELLO');
    expect(first.finished).toBe(false);

    const fsSample = sampleGlossTimeline(glosses, 1300);
    expect(fsSample.activeIndex).toBe(1);
    expect(fsSample.activeToken?.kind).toBe('fingerspell');
    expect(fsSample.activeSubLabel).toMatch(/^FS:KAI-Z \([KAIZ]\)$/);

    const third = sampleGlossTimeline(glosses, 2400);
    expect(third.activeIndex).toBe(2);
    expect(third.activeToken?.id).toBe('THANK_YOU');

    const done = sampleGlossTimeline(glosses, 3300);
    expect(done.finished).toBe(true);
    expect(done.pose).toEqual(IDLE_POSE);
  });
});

describe('summarizeAslPlan', () => {
  it('explains unavailable sign output honestly', () => {
    expect(
      summarizeAslPlan({ coverage: 'none', note: 'Text only fallback', glosses: [] }),
    ).toBe('Text only fallback');
  });
});

describe('MediaPipe hand mirroring & speech lip-sync telemetry', () => {
  it('maps 21 MediaPipe landmarks into finite avatar finger & arm poses', () => {
    const mockLandmarks = Array.from({ length: 21 }, (_, idx) => ({
      x: 0.5 + (idx % 5) * 0.02,
      y: 0.7 - Math.floor(idx / 5) * 0.05,
      z: -0.02 * (idx % 3),
    }));
    const converted = landmarksToHandPose(mockLandmarks);
    expect(converted.handPose.index).toHaveLength(4);
    expect(converted.handPose.thumb).toHaveLength(3);
    expect(Number.isFinite(converted.armLift[0])).toBe(true);
    expect(Number.isFinite(converted.handRot[2])).toBe(true);
  });

  it('returns calm non-speaking lip-sync telemetry when speech controller is idle', () => {
    speechController.stop();
    const lip = speechController.getLipSyncSample(1.2);
    expect(lip.isSpeaking).toBe(false);
    expect(lip.openness).toBeGreaterThanOrEqual(0);
    expect(lip.openness).toBeLessThanOrEqual(1);
  });
});
