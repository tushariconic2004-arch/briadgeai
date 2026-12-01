import { describe, expect, it } from 'vitest';
import type { HandLandmarkPoint } from './handTracking';
import {
  classifyLandmarks,
  DraftAssembler,
  normalizeLandmarks,
} from './recognition';

function makeBaseHand(): HandLandmarkPoint[] {
  // 21 landmarks anchored at wrist (0,0,0), middle MCP at (0,-1,0)
  const pts: HandLandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  pts[0] = { x: 0, y: 0, z: 0 };
  // Thumb (1-4) tucked near palm by default
  pts[1] = { x: 0.35, y: -0.2, z: 0 };
  pts[2] = { x: 0.45, y: -0.45, z: 0 };
  pts[3] = { x: 0.25, y: -0.6, z: 0 };
  pts[4] = { x: -0.1, y: -0.7, z: 0 };
  // Index (5-8) curled by default
  pts[5] = { x: 0.3, y: -0.95, z: 0 };
  pts[6] = { x: 0.3, y: -0.75, z: -0.1 };
  pts[7] = { x: 0.3, y: -0.55, z: -0.15 };
  pts[8] = { x: 0.3, y: -0.45, z: -0.1 };
  // Middle (9-12) curled by default
  pts[9] = { x: 0, y: -1, z: 0 };
  pts[10] = { x: 0, y: -0.75, z: -0.1 };
  pts[11] = { x: 0, y: -0.55, z: -0.15 };
  pts[12] = { x: 0, y: -0.45, z: -0.1 };
  // Ring (13-16) curled by default
  pts[13] = { x: -0.25, y: -0.95, z: 0 };
  pts[14] = { x: -0.25, y: -0.75, z: -0.1 };
  pts[15] = { x: -0.25, y: -0.55, z: -0.15 };
  pts[16] = { x: -0.25, y: -0.45, z: -0.1 };
  // Pinky (17-20) curled by default
  pts[17] = { x: -0.5, y: -0.85, z: 0 };
  pts[18] = { x: -0.5, y: -0.68, z: -0.1 };
  pts[19] = { x: -0.5, y: -0.52, z: -0.15 };
  pts[20] = { x: -0.5, y: -0.42, z: -0.1 };
  return pts;
}

function extendFinger(pts: HandLandmarkPoint[], base: number, tipX: number) {
  pts[base + 1] = { x: tipX, y: -1.3, z: 0 };
  pts[base + 2] = { x: tipX, y: -1.6, z: 0 };
  pts[base + 3] = { x: tipX, y: -1.9, z: 0 };
}

describe('normalizeLandmarks', () => {
  it('centers on wrist, normalizes palm scale, and mirrors left hand', () => {
    const hand = makeBaseHand().map((p) => ({
      x: p.x * 2 + 10,
      y: p.y * 2 + 5,
      z: p.z * 2,
    }));
    const normRight = normalizeLandmarks(hand, 'Right');
    const normLeft = normalizeLandmarks(hand, 'Left');
    expect(normRight[0]).toEqual({ x: 0, y: 0, z: 0 });
    expect(normRight[9].y).toBeCloseTo(-1, 4);
    expect(normLeft[5].x).toBeCloseTo(-normRight[5].x, 4);
  });
});

describe('classifyLandmarks', () => {
  it('recognizes L, V, U, and I letters', () => {
    const lHand = makeBaseHand();
    extendFinger(lHand, 5, 0.3);
    lHand[4] = { x: 1.1, y: -0.6, z: 0 };
    expect(classifyLandmarks(lHand, 'letter').token).toBe('L');

    const vHand = makeBaseHand();
    extendFinger(vHand, 5, 0.45);
    extendFinger(vHand, 9, -0.15);
    expect(classifyLandmarks(vHand, 'letter').token).toBe('V');

    const uHand = makeBaseHand();
    extendFinger(uHand, 5, 0.15);
    extendFinger(uHand, 9, 0.0);
    expect(classifyLandmarks(uHand, 'letter').token).toBe('U');

    const iHand = makeBaseHand();
    extendFinger(iHand, 17, -0.5);
    expect(classifyLandmarks(iHand, 'letter').token).toBe('I');
  });

  it('recognizes HELLO in word mode', () => {
    const hello = makeBaseHand();
    hello[4] = { x: 1.0, y: -0.6, z: 0 };
    extendFinger(hello, 5, 0.3);
    extendFinger(hello, 9, 0.0);
    extendFinger(hello, 13, -0.25);
    extendFinger(hello, 17, -0.5);
    const pred = classifyLandmarks(hello, 'word');
    expect(pred.token).toBe('HELLO');
    expect(pred.isUncertain).toBe(false);
  });
});

describe('DraftAssembler', () => {
  it('commits only after hold duration and respects repeat cooldown', () => {
    const assembler = new DraftAssembler(500, 1200);
    const pred = { token: 'L', confidence: 0.9, mode: 'letter' as const, isUncertain: false };

    expect(assembler.push(pred, 100)).toBeNull();
    expect(assembler.push(pred, 400)).toBeNull();
    expect(assembler.push(pred, 650)).toBe('L');
    // Immediately repeated frame should not duplicate
    expect(assembler.push(pred, 900)).toBeNull();
    // After cooldown expires, intentional repeat commits
    expect(assembler.push(pred, 1950)).toBe('L');
  });
});
