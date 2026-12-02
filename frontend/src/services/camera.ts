import type { CameraStatus } from '../types/signai';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export interface CameraStartResult {
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage?: string;
}

/**
 * Lists available video input devices (labels are populated once permission is granted).
 */
export async function listVideoDevices(): Promise<CameraDeviceOption[]> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Requests local webcam access with privacy-preserving defaults (video only, no audio),
 * falling back to basic `{ video: true }` if ideal constraints fail.
 */
export async function startWebcam(deviceId?: string): Promise<CameraStartResult> {
  if (!window.isSecureContext) {
    return {
      stream: null,
      status: 'unsupported',
      errorMessage:
        'Camera access requires a secure context (http://localhost or https://). Open the app on http://localhost:5173.',
    };
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      stream: null,
      status: 'unsupported',
      errorMessage: 'This browser does not support camera access. You can still type messages below.',
    };
  }

  const primaryConstraints: MediaStreamConstraints = {
    video: deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  };

  try {
    const stream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
    return { stream, status: 'active' };
  } catch (err) {
    const domErr = err as DOMException | undefined;
    const name = domErr?.name ?? '';

    // Retry with minimal constraints if ideal/facingMode constraints were rejected
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : true,
          audio: false,
        });
        return { stream: fallbackStream, status: 'active' };
      } catch (fallbackErr) {
        const fbErr = fallbackErr as DOMException | undefined;
        return {
          stream: null,
          status: 'error',
          errorMessage: fbErr?.message || 'Unable to start the selected camera.',
        };
      }
    }

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        stream: null,
        status: 'permission-denied',
        errorMessage:
          'Camera permission was denied. Click the camera icon in your browser address bar to allow access, then try again.',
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

    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return {
        stream: null,
        status: 'error',
        errorMessage:
          'Your camera appears to be in use by another app (or blocked by OS privacy settings). Close other camera apps or switch cameras and try again.',
      };
    }

    if (name === 'SecurityError') {
      return {
        stream: null,
        status: 'unsupported',
        errorMessage: 'Camera blocked by browser security policy. Open SignAI via http://localhost:5173 or HTTPS.',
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
