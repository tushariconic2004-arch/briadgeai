import type { CameraStatus } from '../types/signai';

export interface CameraStartResult {
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage?: string;
}

/**
 * Requests local webcam access with privacy-preserving defaults (video only, no audio).
 */
export async function startWebcam(): Promise<CameraStartResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      stream: null,
      status: 'unsupported',
      errorMessage: 'This browser does not support camera access. You can still type messages below.',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    return { stream, status: 'active' };
  } catch (err) {
    const domErr = err as DOMException | undefined;
    const name = domErr?.name ?? '';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        stream: null,
        status: 'permission-denied',
        errorMessage:
          'Camera permission was denied. Allow camera access in your browser settings to sign, or type your message instead.',
      };
    }

    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        stream: null,
        status: 'not-found',
        errorMessage:
          'No webcam was detected on this device. Connect a camera or continue using text input.',
      };
    }

    return {
      stream: null,
      status: 'error',
      errorMessage:
        domErr?.message || 'Unable to access the webcam right now. You can continue using text input.',
    };
  }
}

/**
 * Stops all video tracks so the browser camera hardware indicator turns off immediately.
 */
export function stopWebcam(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}
