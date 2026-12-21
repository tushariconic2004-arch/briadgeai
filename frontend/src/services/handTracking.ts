import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { resolvePublicAsset } from './assets';
import type { DetectedHandsLabel } from '../types/signai';

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface DetectedHand {
  landmarks: HandLandmarkPoint[];
  handedness: 'Left' | 'Right';
}

export interface HandTrackingFrame {
  timestampMs: number;
  hands: DetectedHand[];
  leftHand: HandLandmarkPoint[] | null;
  rightHand: HandLandmarkPoint[] | null;
  handsLabel: DetectedHandsLabel;
}

const LOCAL_MODEL_ASSET_URL = resolvePublicAsset('models/hand_landmarker.task');
const REMOTE_MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let landmarkerPromise: Promise<HandLandmarker> | null = null;

async function createWithDelegate(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  modelAssetPath: string,
  delegate: 'CPU' | 'GPU',
): Promise<HandLandmarker> {
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.45,
    minHandPresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  });
}

export async function getHandLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(resolvePublicAsset('mediapipe/wasm'));
      const localCheck = await fetch(LOCAL_MODEL_ASSET_URL, { method: 'HEAD' }).catch(() => null);
      const modelUrl = localCheck?.ok ? LOCAL_MODEL_ASSET_URL : REMOTE_MODEL_ASSET_URL;

      try {
        return await createWithDelegate(vision, modelUrl, 'CPU');
      } catch {
        return await createWithDelegate(vision, modelUrl, 'GPU');
      }
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

export function detectHandsInVideoFrame(
  landmarker: HandLandmarker,
  video: HTMLVideoElement,
  timestampMs: number,
): HandTrackingFrame {
  const result = landmarker.detectForVideo(video, timestampMs);
  let leftHand: HandLandmarkPoint[] | null = null;
  let rightHand: HandLandmarkPoint[] | null = null;

  const hands: DetectedHand[] = (result.landmarks ?? []).map((landmarks, idx) => {
    const rawHandedness = result.handedness?.[idx]?.[0]?.categoryName;
    // Note: raw video is un-mirrored, while display is mirrored visually; invert camera label to match user's anatomical hand
    const userHandedness: 'Left' | 'Right' = rawHandedness === 'Left' ? 'Right' : 'Left';
    const pts = landmarks.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }));
    if (userHandedness === 'Left' && !leftHand) {
      leftHand = pts;
    } else if (userHandedness === 'Right' && !rightHand) {
      rightHand = pts;
    }
    return { landmarks: pts, handedness: userHandedness };
  });

  const handsLabel: DetectedHandsLabel =
    leftHand && rightHand ? 'Both' : leftHand ? 'Left' : rightHand ? 'Right' : 'None';

  return { timestampMs, hands, leftHand, rightHand, handsLabel };
}

/**
 * Draws color-coded Left (cyan) and Right (violet) 21-point skeletons onto the mirrored canvas.
 */
export function drawHandLandmarks(
  canvas: HTMLCanvasElement,
  hands: DetectedHand[],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (hands.length === 0) return;

  const connections = HandLandmarker.HAND_CONNECTIONS;

  for (const { landmarks, handedness } of hands) {
    const isLeft = handedness === 'Left';
    const strokeColor = isLeft ? '#06b6d4' : '#a855f7';
    const dotColor = isLeft ? '#22c55e' : '#f472b6';

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    for (const conn of connections) {
      const start = landmarks[conn.start];
      const end = landmarks[conn.end];
      if (!start || !end) continue;
      ctx.beginPath();
      ctx.moveTo(start.x * canvas.width, start.y * canvas.height);
      ctx.lineTo(end.x * canvas.width, end.y * canvas.height);
      ctx.stroke();
    }

    ctx.fillStyle = dotColor;
    for (const pt of landmarks) {
      ctx.beginPath();
      ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
