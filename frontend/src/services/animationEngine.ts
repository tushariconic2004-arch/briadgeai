import * as THREE from 'three';
import type { FacialExpressionName, FullAvatarPose, HandJointPose, Vec3Tuple } from './aslPoses';
import type { LipSyncSample } from './speechService';
import type { AvatarMotionStyle } from '../types/signai';

export interface FingerJointRefs {
  j1?: THREE.Object3D;
  j2?: THREE.Object3D;
  j3?: THREE.Object3D;
}

export interface AvatarRigRefs {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  spine1?: THREE.Object3D;
  chest?: THREE.Object3D;
  neck?: THREE.Object3D;
  head?: THREE.Object3D;
  browL?: THREE.Object3D;
  browR?: THREE.Object3D;
  eyelidL?: THREE.Object3D;
  eyelidR?: THREE.Object3D;
  mouth?: THREE.Object3D;
  jaw?: THREE.Object3D;
  upperLipMesh?: THREE.Mesh;
  lowerLipMesh?: THREE.Mesh;
  browLMesh?: THREE.Mesh;
  browRMesh?: THREE.Mesh;
  mouthCornerL?: THREE.Object3D;
  mouthCornerR?: THREE.Object3D;
  thighL?: THREE.Object3D;
  thighR?: THREE.Object3D;
  shinL?: THREE.Object3D;
  shinR?: THREE.Object3D;
  shoulderR?: THREE.Object3D;
  upperArmR?: THREE.Object3D;
  forearmR?: THREE.Object3D;
  handR?: THREE.Object3D;
  shoulderL?: THREE.Object3D;
  upperArmL?: THREE.Object3D;
  forearmL?: THREE.Object3D;
  handL?: THREE.Object3D;
  fingersR: Record<'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Pinky', FingerJointRefs>;
  fingersL: Record<'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Pinky', FingerJointRefs>;
}

export interface ExpressionTarget {
  browRaise: number;
  browFurrow: number;
  browTilt: number;
  smile: number;
  sad: number;
  eyesWide: number;
  headTiltZ: number;
}

export const FACIAL_EXPRESSION_PRESETS: Record<FacialExpressionName, ExpressionTarget> = {
  neutral: { browRaise: 0.0, browFurrow: 0.0, browTilt: 0.0, smile: 0.25, sad: 0.0, eyesWide: 0.0, headTiltZ: 0.0 },
  happy: { browRaise: 0.35, browFurrow: 0.0, browTilt: -0.05, smile: 0.95, sad: 0.0, eyesWide: 0.1, headTiltZ: 0.03 },
  excited: { browRaise: 0.55, browFurrow: 0.0, browTilt: -0.08, smile: 1.0, sad: 0.0, eyesWide: 0.25, headTiltZ: 0.04 },
  sad: { browRaise: 0.0, browFurrow: 0.2, browTilt: -0.24, smile: 0.0, sad: 0.9, eyesWide: -0.1, headTiltZ: 0.05 },
  angry: { browRaise: 0.0, browFurrow: 0.95, browTilt: 0.28, smile: 0.0, sad: 0.7, eyesWide: 0.05, headTiltZ: -0.03 },
  surprised: { browRaise: 1.0, browFurrow: 0.0, browTilt: -0.14, smile: 0.1, sad: 0.0, eyesWide: 0.55, headTiltZ: 0.0 },
  confused: { browRaise: 0.15, browFurrow: 0.65, browTilt: 0.18, smile: 0.0, sad: 0.25, eyesWide: 0.0, headTiltZ: 0.09 },
  questioning: { browRaise: 0.2, browFurrow: 0.72, browTilt: 0.2, smile: 0.1, sad: 0.1, eyesWide: 0.12, headTiltZ: 0.06 },
  serious: { browRaise: 0.0, browFurrow: 0.35, browTilt: 0.1, smile: 0.0, sad: 0.2, eyesWide: 0.0, headTiltZ: 0.0 },
};

// Reusable scratch math objects (zero per-frame allocations at 60 FPS)
const _scratchEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _scratchQuat = new THREE.Quaternion();

/**
 * Smooth frame-rate independent Quaternion SLERP rotation toward a target Euler orientation.
 */
export function slerpNodeRotation(
  node: THREE.Object3D | undefined,
  x: number,
  y: number,
  z: number,
  dt: number,
  lambda = 16,
): void {
  if (!node) return;
  _scratchEuler.set(x, y, z, 'XYZ');
  _scratchQuat.setFromEuler(_scratchEuler);
  const alpha = 1 - Math.exp(-lambda * Math.max(0.001, dt));
  node.quaternion.slerp(_scratchQuat, alpha);
}

/**
 * Prevents upper arms & elbows from intersecting inside the character's ribcage.
 */
export function clampArmCollisionSafe(rot: Vec3Tuple, side: 'R' | 'L'): Vec3Tuple {
  const maxInwardZ = 0.22;
  const clampedZ =
    side === 'R' ? Math.min(maxInwardZ, rot[2]) : Math.max(-maxInwardZ, rot[2]);
  const clampedY =
    side === 'R'
      ? Math.max(-0.45, Math.min(0.68, rot[1]))
      : Math.min(0.45, Math.max(-0.68, rot[1]));
  return [rot[0], clampedY, clampedZ];
}

function slerpHand(
  fingers: AvatarRigRefs['fingersR'],
  pose: HandJointPose,
  side: 'R' | 'L',
  dt: number,
  lambda = 20,
): void {
  const mirrorZ = side === 'L' ? -1 : 1;

  slerpNodeRotation(fingers.Thumb.j1, pose.thumb[1] * 0.45, 0, pose.thumb[0] * mirrorZ, dt, lambda);
  slerpNodeRotation(fingers.Thumb.j2, pose.thumb[1], 0, 0, dt, lambda);
  slerpNodeRotation(fingers.Thumb.j3, pose.thumb[2], 0, 0, dt, lambda);

  const map: Array<['Index' | 'Middle' | 'Ring' | 'Pinky', [number, number, number, number]]> = [
    ['Index', pose.index],
    ['Middle', pose.middle],
    ['Ring', pose.ring],
    ['Pinky', pose.pinky],
  ];

  for (const [name, vals] of map) {
    const ref = fingers[name];
    slerpNodeRotation(ref.j1, vals[1], 0, vals[0] * mirrorZ, dt, lambda);
    slerpNodeRotation(ref.j2, vals[2], 0, 0, dt, lambda);
    slerpNodeRotation(ref.j3, vals[3], 0, 0, dt, lambda);
  }
}

function lerpScalar(curr: number, target: number, dt: number, speed = 12): number {
  const a = 1 - Math.exp(-speed * Math.max(0.001, dt));
  return curr + (target - curr) * a;
}

export function applySmoothAvatarPose(params: {
  rig: AvatarRigRefs;
  pose: FullAvatarPose;
  overrideExpression?: FacialExpressionName;
  lipSync: LipSyncSample;
  clockSec: number;
  dt: number;
  blinkAmount: number;
  motionStyle: AvatarMotionStyle;
  hasExternalMixamoClip: boolean;
}): void {
  const {
    rig,
    pose,
    overrideExpression,
    lipSync,
    clockSec,
    dt,
    blinkAmount,
    motionStyle,
    hasExternalMixamoClip,
  } = params;

  const motionGain = motionStyle === 'expressive' ? 1.4 : motionStyle === 'calm' ? 0.55 : 1.0;
  const breath = Math.sin(clockSec * 1.65) * 0.005 * motionGain;
  const idleSwayY = Math.sin(clockSec * 0.78) * 0.02 * motionGain;
  const hipShiftX = Math.sin(clockSec * 0.9) * 0.011 * motionGain;
  const hipSwayZ = Math.sin(clockSec * 0.9) * 0.02 * motionGain;

  const activeExprName: FacialExpressionName = overrideExpression ?? pose.expression ?? 'neutral';
  const expr = FACIAL_EXPRESSION_PRESETS[activeExprName];

  if (!hasExternalMixamoClip) {
    if (rig.hips) {
      rig.hips.position.x = hipShiftX;
      rig.hips.position.y = 0.86 + Math.abs(Math.sin(clockSec * 0.9)) * 0.004 * motionGain;
      slerpNodeRotation(rig.hips, 0, Math.sin(clockSec * 0.52) * 0.028 * motionGain, hipSwayZ, dt, 10);
    }
    const torsoFollowYaw = (pose.rUpperArmRot[1] - pose.lUpperArmRot[1]) * 0.14;
    slerpNodeRotation(
      rig.spine,
      Math.sin(clockSec * 1.65) * 0.014 * motionGain,
      torsoFollowYaw,
      -hipSwayZ * 0.6,
      dt,
      11,
    );
    slerpNodeRotation(rig.spine1, Math.sin(clockSec * 1.1) * 0.014 * motionGain, idleSwayY * 0.35, 0, dt, 11);
    slerpNodeRotation(rig.thighL, -0.03 + Math.sin(clockSec * 0.9) * 0.018 * motionGain, 0, -0.035, dt, 10);
    slerpNodeRotation(rig.shinL, 0.04, 0, 0, dt, 10);
    slerpNodeRotation(rig.thighR, -0.03 - Math.sin(clockSec * 0.9) * 0.018 * motionGain, 0, 0.035, dt, 10);
    slerpNodeRotation(rig.shinR, 0.04, 0, 0, dt, 10);
  }

  if (rig.chest) {
    rig.chest.position.y = lerpScalar(rig.chest.position.y, pose.chestPosY + breath, dt, 10);
  }

  const headTargetX = pose.headRot[0] + Math.sin(clockSec * 1.1) * 0.01 + lipSync.syllablePulse * 0.035;
  const headTargetY = pose.headRot[1] + idleSwayY;
  const headTargetZ = pose.headRot[2] + expr.headTiltZ + (lipSync.isSpeaking ? Math.sin(clockSec * 2.4) * 0.022 : 0);

  slerpNodeRotation(rig.neck, headTargetX * 0.35, headTargetY * 0.35, headTargetZ * 0.35, dt, 9);
  slerpNodeRotation(rig.head, headTargetX * 0.72, headTargetY * 0.72, headTargetZ * 0.72, dt, 11);

  // Eyebrows: combine bone offset/tilt + GLTF morphTargetInfluences [0: browRaise, 1: browFurrow]
  const browDeltaY = pose.browOffset + (expr.browRaise - expr.browFurrow) * 0.012 + lipSync.syllablePulse * 0.004;
  const browTiltZ = Math.abs(pose.browTilt) > 0.01 ? pose.browTilt : expr.browTilt;
  if (rig.browL) {
    rig.browL.position.y = lerpScalar(rig.browL.position.y, 0.207 + browDeltaY, dt, 14);
    rig.browL.rotation.z = lerpScalar(rig.browL.rotation.z, -browTiltZ, dt, 14);
  }
  if (rig.browR) {
    rig.browR.position.y = lerpScalar(rig.browR.position.y, 0.207 + browDeltaY, dt, 14);
    rig.browR.rotation.z = lerpScalar(rig.browR.rotation.z, browTiltZ, dt, 14);
  }
  for (const bm of [rig.browLMesh, rig.browRMesh]) {
    if (bm?.morphTargetInfluences) {
      bm.morphTargetInfluences[0] = lerpScalar(bm.morphTargetInfluences[0] ?? 0, expr.browRaise, dt, 12);
      bm.morphTargetInfluences[1] = lerpScalar(bm.morphTargetInfluences[1] ?? 0, expr.browFurrow, dt, 12);
    }
  }

  // Eyelids: smooth natural blink + wide/narrow expression scaling
  const lidBaseScale = Math.max(0.06, 0.12 - expr.eyesWide * 0.07);
  if (rig.eyelidL) {
    rig.eyelidL.scale.y = lidBaseScale + blinkAmount * 1.12;
    rig.eyelidL.position.y = 0.186 - blinkAmount * 0.036;
  }
  if (rig.eyelidR) {
    rig.eyelidR.scale.y = lidBaseScale + blinkAmount * 1.12;
    rig.eyelidR.position.y = 0.186 - blinkAmount * 0.036;
  }

  // Mouth + Jaw + Morph targets [0: mouthSmile, 1: mouthSad, 2: mouthOpen]
  const smileBlend = Math.min(1, Math.max(0, (pose.smile - 0.8) * 0.8 + expr.smile));
  if (rig.jaw) {
    rig.jaw.position.y = -0.002 - lipSync.openness * 0.016;
    slerpNodeRotation(rig.jaw, lipSync.openness * 0.42, 0, 0, dt, 22);
  }
  if (rig.mouth) {
    const smileW = 0.92 + smileBlend * 0.16 + lipSync.width * 0.1;
    const smileH = 0.9 + smileBlend * 0.1 + lipSync.openness * 0.52;
    rig.mouth.scale.set(smileW, smileH, 1);
  }
  if (rig.upperLipMesh?.morphTargetInfluences) {
    rig.upperLipMesh.morphTargetInfluences[0] = lerpScalar(rig.upperLipMesh.morphTargetInfluences[0] ?? 0, smileBlend, dt, 12);
    rig.upperLipMesh.morphTargetInfluences[1] = lerpScalar(rig.upperLipMesh.morphTargetInfluences[1] ?? 0, expr.sad, dt, 12);
  }
  if (rig.lowerLipMesh?.morphTargetInfluences) {
    rig.lowerLipMesh.morphTargetInfluences[0] = lerpScalar(rig.lowerLipMesh.morphTargetInfluences[0] ?? 0, smileBlend, dt, 12);
    rig.lowerLipMesh.morphTargetInfluences[1] = lerpScalar(rig.lowerLipMesh.morphTargetInfluences[1] ?? 0, expr.sad, dt, 12);
    rig.lowerLipMesh.morphTargetInfluences[2] = lerpScalar(rig.lowerLipMesh.morphTargetInfluences[2] ?? 0, lipSync.openness, dt, 22);
  }

  // Smooth hierarchical SLERP cascade (Shoulder -> UpperArm -> Forearm -> Wrist -> Fingers)
  const safeRUpper = clampArmCollisionSafe(pose.rUpperArmRot, 'R');
  const safeLUpper = clampArmCollisionSafe(pose.lUpperArmRot, 'L');
  const rShoulderLift = Math.max(0, -safeRUpper[0] - 0.2) * 0.09;
  const lShoulderLift = Math.max(0, -safeLUpper[0] - 0.2) * 0.09;
  const wristFloat = Math.sin(clockSec * 1.9) * 0.014 * motionGain;

  slerpNodeRotation(rig.shoulderR, pose.rShoulderRot[0], pose.rShoulderRot[1], pose.rShoulderRot[2] - rShoulderLift - breath * 1.4, dt, 10);
  slerpNodeRotation(rig.upperArmR, safeRUpper[0], safeRUpper[1], safeRUpper[2], dt, 12);
  slerpNodeRotation(rig.forearmR, pose.rForearmRot[0], pose.rForearmRot[1], pose.rForearmRot[2], dt, 14);
  slerpNodeRotation(rig.handR, pose.rHandRot[0] + wristFloat, pose.rHandRot[1], pose.rHandRot[2], dt, 16);
  slerpHand(rig.fingersR, pose.rHand, 'R', dt, 18);

  slerpNodeRotation(rig.shoulderL, pose.lShoulderRot[0], pose.lShoulderRot[1], pose.lShoulderRot[2] + lShoulderLift + breath * 1.4, dt, 10);
  slerpNodeRotation(rig.upperArmL, safeLUpper[0], safeLUpper[1], safeLUpper[2], dt, 12);
  slerpNodeRotation(rig.forearmL, pose.lForearmRot[0], pose.lForearmRot[1], pose.lForearmRot[2], dt, 14);
  slerpNodeRotation(rig.handL, pose.lHandRot[0] - wristFloat, pose.lHandRot[1], pose.lHandRot[2], dt, 16);
  slerpHand(rig.fingersL, pose.lHand, 'L', dt, 18);
}
