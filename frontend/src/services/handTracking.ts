import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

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
}

const MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let landmarkerPromise: Promise<HandLandmarker> | null = null;

/**
 * Lazily initializes the MediaPipe HandLandmarker using local WASM assets in /mediapipe/wasm.
 */
export async function getHandLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      try {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_ASSET_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });
      } catch {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_ASSET_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });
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
  const hands: DetectedHand[] = (result.landmarks ?? []).map((landmarks, idx) => {
    const rawHandedness = result.handedness?.[idx]?.[0]?.categoryName;
    const handedness: 'Left' | 'Right' = rawHandedness === 'Left' ? 'Left' : 'Right';
    return {
      landmarks: landmarks.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
      handedness,
    };
  });

  return { timestampMs, hands };
}

/**
 * Draws 21-point hand skeletons onto an overlay canvas (styled with -scale-x-100 to match video).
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

  for (let hIdx = 0; hIdx < hands.length; hIdx++) {
    const { landmarks } = hands[hIdx];
    const strokeColor = hIdx === 0 ? '#38bdf8' : '#a78bfa';
    const dotColor = hIdx === 0 ? '#22c55e' : '#f472b6';

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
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
      ctx.arc(pt.x * canvas.width, pt.y * canvas.height, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
