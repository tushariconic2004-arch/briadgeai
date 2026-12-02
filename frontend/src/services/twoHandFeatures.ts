import type { HandLandmarkPoint } from './handTracking';

export const STATIC_FEATURE_DIM = 166;
export const DYNAMIC_FEATURE_DIM = 178;

function dist(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function angle(a: HandLandmarkPoint, b: HandLandmarkPoint, c: HandLandmarkPoint): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v1z = a.z - b.z;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const v2z = c.z - b.z;
  const n1 = Math.sqrt(v1x * v1x + v1y * v1y + v1z * v1z);
  const n2 = Math.sqrt(v2x * v2x + v2y * v2y + v2z * v2z);
  if (n1 < 1e-6 || n2 < 1e-6) return 0;
  const dot = v1x * v2x + v1y * v2y + v1z * v2z;
  const cosTheta = Math.max(-1, Math.min(1, dot / (n1 * n2)));
  return Math.acos(cosTheta) / Math.PI;
}

function normalizeSingleHand(
  landmarks: HandLandmarkPoint[] | null,
  mirrorX: boolean,
): { pts: HandLandmarkPoint[]; scale: number } {
  if (!landmarks || landmarks.length < 21) {
    return {
      pts: Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 })),
      scale: 0,
    };
  }
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const scale = Math.max(dist(wrist, middleMcp), 1e-4);
  const sx = mirrorX ? -1 : 1;

  return {
    pts: landmarks.slice(0, 21).map((pt) => ({
      x: ((pt.x - wrist.x) * sx) / scale,
      y: (pt.y - wrist.y) / scale,
      z: (pt.z - wrist.z) / scale,
    })),
    scale,
  };
}

function singleHandDescriptors(pts: HandLandmarkPoint[], present: boolean) {
  if (!present) {
    return {
      angles: [0, 0, 0, 0, 0],
      tips: [0, 0, 0, 0, 0],
      inter: [0, 0, 0, 0],
      palm: [0, 0, 0],
    };
  }
  const angles = [
    angle(pts[2], pts[3], pts[4]),
    angle(pts[5], pts[6], pts[8]),
    angle(pts[9], pts[10], pts[12]),
    angle(pts[13], pts[14], pts[16]),
    angle(pts[17], pts[18], pts[20]),
  ];
  const tips = [
    dist(pts[4], pts[0]),
    dist(pts[8], pts[0]),
    dist(pts[12], pts[0]),
    dist(pts[16], pts[0]),
    dist(pts[20], pts[0]),
  ];
  const inter = [
    dist(pts[4], pts[8]),
    dist(pts[4], pts[12]),
    dist(pts[8], pts[12]),
    dist(pts[12], pts[16]),
  ];
  const u = pts[5];
  const v = pts[17];
  const nx = u.y * v.z - u.z * v.y;
  const ny = u.z * v.x - u.x * v.z;
  const nz = u.x * v.y - u.y * v.x;
  const nLen = Math.max(Math.sqrt(nx * nx + ny * ny + nz * nz), 1e-5);
  return {
    angles,
    tips,
    inter,
    palm: [nx / nLen, ny / nLen, nz / nLen],
  };
}

/**
 * Extracts the exact 166-dim two-hand static feature vector matching ml/feature_engineering.py.
 */
export function extractTwoHandStaticFeatures(
  leftLandmarks: HandLandmarkPoint[] | null,
  rightLandmarks: HandLandmarkPoint[] | null,
): number[] {
  const hasLeft = Boolean(leftLandmarks && leftLandmarks.length >= 21);
  const hasRight = Boolean(rightLandmarks && rightLandmarks.length >= 21);

  const { pts: leftNorm, scale: leftScale } = normalizeSingleHand(hasLeft ? leftLandmarks : null, true);
  const { pts: rightNorm, scale: rightScale } = normalizeSingleHand(hasRight ? rightLandmarks : null, false);

  const lDesc = singleHandDescriptors(leftNorm, hasLeft);
  const rDesc = singleHandDescriptors(rightNorm, hasRight);

  let interaction = [0, 0, 0, 0];
  if (hasLeft && hasRight && leftLandmarks && rightLandmarks) {
    const meanScale = Math.max((leftScale + rightScale) * 0.5, 1e-4);
    interaction = [
      dist(leftLandmarks[0], rightLandmarks[0]) / meanScale,
      dist(leftLandmarks[9], rightLandmarks[9]) / meanScale,
      (leftLandmarks[9].x - rightLandmarks[9].x) / meanScale,
      (leftLandmarks[9].y - rightLandmarks[9].y) / meanScale,
    ];
  }

  const out: number[] = [hasLeft ? 1 : 0, hasRight ? 1 : 0];
  for (const pt of leftNorm) out.push(pt.x, pt.y, pt.z);
  for (const pt of rightNorm) out.push(pt.x, pt.y, pt.z);
  out.push(
    ...lDesc.angles,
    ...rDesc.angles,
    ...lDesc.tips,
    ...rDesc.tips,
    ...lDesc.inter,
    ...rDesc.inter,
    ...lDesc.palm,
    ...rDesc.palm,
    ...interaction,
  );
  return out;
}

export interface TwoHandFrame {
  left: HandLandmarkPoint[] | null;
  right: HandLandmarkPoint[] | null;
}

/**
 * Extracts a (seqLen, 178) temporal feature matrix matching ml/feature_engineering.py.
 */
export function extractTwoHandSequenceFeatures(frames: TwoHandFrame[], seqLen = 30): number[][] {
  if (frames.length === 0) {
    return Array.from({ length: seqLen }, () => new Array(DYNAMIC_FEATURE_DIM).fill(0));
  }

  const sampled: TwoHandFrame[] = [];
  for (let step = 0; step < seqLen; step++) {
    const srcIdx = Math.round((step / Math.max(1, seqLen - 1)) * (frames.length - 1));
    sampled.push(frames[srcIdx]);
  }

  const vel = (curr: HandLandmarkPoint[] | null, prev: HandLandmarkPoint[] | null, idx: number) => {
    if (!curr || !prev || curr.length < 21 || prev.length < 21) return [0, 0, 0];
    return [curr[idx].x - prev[idx].x, curr[idx].y - prev[idx].y, curr[idx].z - prev[idx].z];
  };

  return sampled.map((curr, t) => {
    const prev = sampled[Math.max(0, t - 1)];
    const stat = extractTwoHandStaticFeatures(curr.left, curr.right);
    return [
      ...stat,
      ...vel(curr.left, prev.left, 0),
      ...vel(curr.right, prev.right, 0),
      ...vel(curr.left, prev.left, 8),
      ...vel(curr.right, prev.right, 8),
    ];
  });
}
