import type { HandLandmarkPoint, HandTrackingFrame } from './handTracking';
import { RELAXED_HAND, type FullAvatarPose, type HandJointPose, type Vec3Tuple } from './aslPoses';

function sub(a: HandLandmarkPoint, b: HandLandmarkPoint): [number, number, number] {
  return [a.x - b.x, a.y - b.y, a.z - b.z];
}

function dot(u: [number, number, number], v: [number, number, number]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function norm(u: [number, number, number]): number {
  return Math.hypot(u[0], u[1], u[2]) || 1e-6;
}

function jointFlexAngle(
  a: HandLandmarkPoint,
  b: HandLandmarkPoint,
  c: HandLandmarkPoint,
  maxRad = 1.5,
): number {
  const u = sub(b, a);
  const v = sub(c, b);
  const cos = Math.max(-1, Math.min(1, dot(u, v) / (norm(u) * norm(v))));
  return Math.max(0.02, Math.min(maxRad, Math.acos(cos)));
}

/**
 * Converts a 21-point MediaPipe hand landmark array into the SignAI 3D rig's
 * 15-joint finger pose and approximate wrist rotation.
 */
export function landmarksToHandPose(landmarks: HandLandmarkPoint[]): {
  handPose: HandJointPose;
  handRot: Vec3Tuple;
  armLift: Vec3Tuple;
  forearmBend: Vec3Tuple;
} {
  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];

  const handPose: HandJointPose = {
    thumb: [
      Math.max(-0.9, Math.min(0.8, (landmarks[4].x - landmarks[2].x) * 4.5)),
      jointFlexAngle(wrist, landmarks[1], landmarks[2], 1.1),
      jointFlexAngle(landmarks[2], landmarks[3], landmarks[4], 1.25),
    ],
    index: [
      Math.max(-0.35, Math.min(0.35, (indexMcp.x - middleMcp.x) * 3.0)),
      jointFlexAngle(wrist, indexMcp, landmarks[6], 1.48),
      jointFlexAngle(indexMcp, landmarks[6], landmarks[7], 1.55),
      jointFlexAngle(landmarks[6], landmarks[7], landmarks[8], 1.35),
    ],
    middle: [
      0,
      jointFlexAngle(wrist, middleMcp, landmarks[10], 1.48),
      jointFlexAngle(middleMcp, landmarks[10], landmarks[11], 1.55),
      jointFlexAngle(landmarks[10], landmarks[11], landmarks[12], 1.35),
    ],
    ring: [
      Math.max(-0.35, Math.min(0.35, (landmarks[13].x - middleMcp.x) * 2.8)),
      jointFlexAngle(wrist, landmarks[13], landmarks[14], 1.48),
      jointFlexAngle(landmarks[13], landmarks[14], landmarks[15], 1.55),
      jointFlexAngle(landmarks[14], landmarks[15], landmarks[16], 1.35),
    ],
    pinky: [
      Math.max(-0.4, Math.min(0.4, (pinkyMcp.x - landmarks[13].x) * 3.2)),
      jointFlexAngle(wrist, pinkyMcp, landmarks[18], 1.48),
      jointFlexAngle(pinkyMcp, landmarks[18], landmarks[19], 1.55),
      jointFlexAngle(landmarks[18], landmarks[19], landmarks[20], 1.35),
    ],
  };

  // Approximate palm orientation and signing arm lift from wrist screen coordinates
  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  const tiltZ = Math.max(-0.9, Math.min(0.9, Math.atan2(dx, -dy) * 0.75));
  const palmRoll = Math.max(-1.2, Math.min(1.2, (pinkyMcp.z - indexMcp.z) * 14));

  const liftX = Math.max(-0.85, Math.min(0.15, (wrist.y - 0.85) * 1.1));
  const sideYaw = Math.max(-0.55, Math.min(0.55, (0.5 - wrist.x) * 1.1));

  return {
    handPose,
    handRot: [0.15, palmRoll, tiltZ],
    armLift: [liftX * 0.65, sideYaw * 0.5, 0],
    forearmBend: [-0.95 + liftX * 0.45, sideYaw * 0.4, 0],
  };
}

class LiveHandTrackingBridge {
  private latestFrame: HandTrackingFrame | null = null;
  private updatedAt = 0;

  publishFrame(frame: HandTrackingFrame): void {
    this.latestFrame = frame;
    this.updatedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  hasRecentHands(maxAgeMs = 450): boolean {
    if (!this.latestFrame) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.updatedAt > maxAgeMs) return false;
    return Boolean(this.latestFrame.leftHand || this.latestFrame.rightHand);
  }

  sampleMirroredPose(basePose: FullAvatarPose): FullAvatarPose {
    if (!this.hasRecentHands() || !this.latestFrame) {
      return basePose;
    }

    const r = this.latestFrame.rightHand ? landmarksToHandPose(this.latestFrame.rightHand) : null;
    const l = this.latestFrame.leftHand ? landmarksToHandPose(this.latestFrame.leftHand) : null;

    return {
      ...basePose,
      rUpperArmRot: r ? r.armLift : basePose.rUpperArmRot,
      rForearmRot: r ? r.forearmBend : basePose.rForearmRot,
      rHandRot: r ? r.handRot : basePose.rHandRot,
      rHand: r ? r.handPose : RELAXED_HAND,
      lUpperArmRot: l ? l.armLift : basePose.lUpperArmRot,
      lForearmRot: l ? l.forearmBend : basePose.lForearmRot,
      lHandRot: l ? l.handRot : basePose.lHandRot,
      lHand: l ? l.handPose : RELAXED_HAND,
    };
  }
}

export const liveHandTrackingBridge = new LiveHandTrackingBridge();
