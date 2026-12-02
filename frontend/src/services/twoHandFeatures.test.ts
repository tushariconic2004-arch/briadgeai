import { describe, expect, it } from 'vitest';
import type { HandLandmarkPoint } from './handTracking';
import { runDynamicGru, runStaticMlp, type DynamicGruModel, type StaticMlpModel } from './mlInference';
import {
  DYNAMIC_FEATURE_DIM,
  extractTwoHandSequenceFeatures,
  extractTwoHandStaticFeatures,
  STATIC_FEATURE_DIM,
} from './twoHandFeatures';

function makeDummyHand(offsetX = 0): HandLandmarkPoint[] {
  return Array.from({ length: 21 }, (_, idx) => ({
    x: offsetX + idx * 0.01,
    y: -idx * 0.02,
    z: 0,
  }));
}

describe('Two-hand feature engineering', () => {
  it('produces exact 166 static features and handles missing hands consistently', () => {
    const both = extractTwoHandStaticFeatures(makeDummyHand(-0.2), makeDummyHand(0.2));
    const rightOnly = extractTwoHandStaticFeatures(null, makeDummyHand(0.2));
    const none = extractTwoHandStaticFeatures(null, null);

    expect(both).toHaveLength(STATIC_FEATURE_DIM);
    expect(both[0]).toBe(1);
    expect(both[1]).toBe(1);

    expect(rightOnly).toHaveLength(STATIC_FEATURE_DIM);
    expect(rightOnly[0]).toBe(0);
    expect(rightOnly[1]).toBe(1);

    expect(none).toHaveLength(STATIC_FEATURE_DIM);
    expect(none.every((v) => v === 0)).toBe(true);
  });

  it('produces exact expected values for known symmetric two-hand geometry', () => {
    const hand = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    hand[9] = { x: 0, y: -1, z: 0 };
    hand[5] = { x: 0.5, y: -1, z: 0 };
    hand[17] = { x: -0.5, y: -1, z: 0 };
    hand[8] = { x: 0.5, y: -2, z: 0 };
    const rightShift = hand.map((p) => ({ x: p.x + 1, y: p.y, z: p.z }));
    const feat = extractTwoHandStaticFeatures(hand, rightShift);
    // wrist distance = 1.0, palm center dx = -1.0
    expect(feat[162]).toBeCloseTo(1.0, 5);
    expect(feat[164]).toBeCloseTo(-1.0, 5);
  });

  it('produces exact (seqLen, 178) dynamic sequence features', () => {
    const frames = [
      { left: makeDummyHand(-0.2), right: makeDummyHand(0.2) },
      { left: makeDummyHand(-0.15), right: makeDummyHand(0.25) },
      { left: makeDummyHand(-0.1), right: makeDummyHand(0.3) },
    ];
    const seq = extractTwoHandSequenceFeatures(frames, 30);
    expect(seq).toHaveLength(30);
    expect(seq[0]).toHaveLength(DYNAMIC_FEATURE_DIM);
  });
});

describe('Browser MLP and GRU inference', () => {
  it('runs static MLP forward pass cleanly', () => {
    const model: StaticMlpModel = {
      model_type: 'static_mlp_v1',
      feature_dim: STATIC_FEATURE_DIM,
      labels: ['A', 'B'],
      mean: new Array(STATIC_FEATURE_DIM).fill(0),
      std: new Array(STATIC_FEATURE_DIM).fill(1),
      layers: [
        {
          W: Array.from({ length: STATIC_FEATURE_DIM }, () => [0.1, -0.1]),
          b: [1.5, -1.5],
        },
      ],
    };
    const res = runStaticMlp(model, null, makeDummyHand());
    expect(res.token).toBe('A');
    expect(res.confidence).toBeGreaterThan(0.8);
  });

  it('runs dynamic GRU sequence forward pass cleanly', () => {
    const H = 2;
    const model: DynamicGruModel = {
      model_type: 'dynamic_gru_v1',
      feature_dim: DYNAMIC_FEATURE_DIM,
      seq_len: 4,
      hidden_size: H,
      labels: ['HELLO', 'EAT'],
      mean: new Array(DYNAMIC_FEATURE_DIM).fill(0),
      std: new Array(DYNAMIC_FEATURE_DIM).fill(1),
      weights: {
        Wz: Array.from({ length: DYNAMIC_FEATURE_DIM }, () => [0, 0]),
        Uz: [[0, 0], [0, 0]],
        bz: [0, 0],
        Wr: Array.from({ length: DYNAMIC_FEATURE_DIM }, () => [0, 0]),
        Ur: [[0, 0], [0, 0]],
        br: [0, 0],
        Wh: Array.from({ length: DYNAMIC_FEATURE_DIM }, () => [0, 0]),
        Uh: [[0, 0], [0, 0]],
        bh: [0, 0],
        Wcls: [[0, 0], [0, 0], [0, 0], [0, 0]],
        bcls: [-1.0, 2.0],
      },
    };
    const res = runDynamicGru(model, [{ left: null, right: makeDummyHand() }]);
    expect(res.token).toBe('EAT');
    expect(res.confidence).toBeGreaterThan(0.9);
  });
});
