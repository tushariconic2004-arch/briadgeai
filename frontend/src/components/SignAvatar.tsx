import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { Hand, SlidersHorizontal, Sparkles, Upload } from 'lucide-react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  IDLE_POSE,
  sampleGlossTimeline,
  summarizeAslPlan,
  type FullAvatarPose,
} from '../services/avatar';
import type { HandJointPose } from '../services/aslPoses';
import { liveHandTrackingBridge } from '../services/mediapipeToAvatar';
import { speechController } from '../services/speechService';
import type {
  AslGlossToken,
  AslPlan,
  AvatarCustomization,
  AvatarMotionStyle,
  OutputMode,
} from '../types/signai';
import { AvatarControls } from './AvatarControls';

interface SignAvatarProps {
  latestPlan?: AslPlan;
  latestSubtitle?: string;
  outputMode: OutputMode;
  isPlaying: boolean;
  playbackRunId: number;
  speed: number;
  customization?: AvatarCustomization;
  onCustomizationChange?: (next: AvatarCustomization) => void;
  onTogglePlay: () => void;
  onReplay: () => void;
  onPreviewPlan: (plan: AslPlan, subtitle: string) => void;
  onPlaybackFinished: () => void;
  onSpeedChange: (speed: number) => void;
  highContrast: boolean;
}

const AVATAR_MODELS: Record<'male' | 'female', string> = {
  male: '/models/signai_avatar_male.glb',
  female: '/models/signai_avatar_female.glb',
};

export const DEFAULT_AVATAR_CUSTOMIZATION: AvatarCustomization = {
  gender: 'male',
  skinTone: '#f7cbb0',
  hairColor: '#2d1e18',
  hoodieColor: '#181f2e',
  motionStyle: 'mixamo',
};

const SKIN_SWATCHES = [
  { label: 'Fair', color: '#fde0cc' },
  { label: 'Peach', color: '#f7cbb0' },
  { label: 'Tan', color: '#dfa67c' },
  { label: 'Caramel', color: '#b87b52' },
  { label: 'Deep', color: '#784a31' },
];

const HAIR_SWATCHES = [
  { label: 'Espresso', color: '#2d1e18' },
  { label: 'Jet Black', color: '#141318' },
  { label: 'Chestnut', color: '#5b3424' },
  { label: 'Honey', color: '#a87c45' },
  { label: 'Auburn', color: '#7c2d1f' },
];

const HOODIE_SWATCHES = [
  { label: 'SignAI Navy', color: '#181f2e' },
  { label: 'Cobalt', color: '#1e3a8a' },
  { label: 'Violet', color: '#4c1d95' },
  { label: 'Forest', color: '#14532d' },
  { label: 'Crimson', color: '#7f1d1d' },
];

const ALPHABET_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AvatarErrorBoundary extends Component<
  {
    resetKey: string;
    renderFallback: (errorMessage: string, retry: () => void) => ReactNode;
    children: ReactNode;
  },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : 'WebGL initialization failed';
    return { hasError: true, errorMessage: msg };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.renderFallback(this.state.errorMessage, () =>
        this.setState({ hasError: false, errorMessage: '' }),
      );
    }
    return this.props.children;
  }
}

function isWebGlAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
        canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
        canvas.getContext('experimental-webgl'),
    );
  } catch {
    return false;
  }
}

function CartoonAvatarFallback2D({
  customization,
  activeSignLabel,
  reason,
  onRetry3d,
}: {
  customization: AvatarCustomization;
  activeSignLabel: string | null;
  reason?: string;
  onRetry3d: () => void;
}) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#172242] via-[#1c2b56] to-[#0f172a] p-4">
      <svg
        viewBox="0 0 220 200"
        className="h-44 w-48 drop-shadow-xl"
        aria-label="2D cartoon SignAI avatar fallback"
      >
        {/* Hoodie shoulders */}
        <path
          d="M42 198 C45 148, 70 132, 110 132 C150 132, 175 148, 178 198 Z"
          fill={customization.hoodieColor}
        />
        {/* SignAI cyan chest emblem */}
        <circle cx="136" cy="166" r="10" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
        <circle cx="136" cy="167" r="4" fill="#38bdf8" />
        {/* Neck */}
        <rect x="98" y="114" width="24" height="24" rx="10" fill={customization.skinTone} />
        {/* Hair silhouette */}
        <ellipse cx="110" cy="70" rx="44" ry="44" fill={customization.hairColor} />
        {customization.gender === 'female' && (
          <path d="M72 72 Q62 118 76 136 M148 72 Q158 118 144 136" stroke={customization.hairColor} strokeWidth="14" strokeLinecap="round" fill="none" />
        )}
        {/* Friendly face */}
        <ellipse cx="110" cy="84" rx="34" ry="37" fill={customization.skinTone} />
        {/* Bangs */}
        <path
          d="M74 68 Q92 42 110 56 Q128 42 146 68 Q128 56 110 64 Q92 56 74 68 Z"
          fill={customization.hairColor}
        />
        {/* Eyes */}
        <ellipse cx="95" cy="84" rx="7.5" ry="8.5" fill="#ffffff" />
        <ellipse cx="125" cy="84" rx="7.5" ry="8.5" fill="#ffffff" />
        <circle cx="95" cy="85" r="5" fill="#2b1b15" />
        <circle cx="125" cy="85" r="5" fill="#2b1b15" />
        <circle cx="93" cy="82.5" r="2" fill="#ffffff" />
        <circle cx="123" cy="82.5" r="2" fill="#ffffff" />
        {/* Warm smile */}
        <path d="M98 101 Q110 112 122 101" stroke="#b55752" strokeWidth="3.2" strokeLinecap="round" fill="none" />
        {/* Waving hand */}
        <g className={activeSignLabel ? 'animate-bounce' : ''}>
          <circle cx="52" cy="130" r="13" fill={customization.skinTone} />
        </g>
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-center">
        <span className="text-[11px] text-slate-300">
          {reason ? `2D Avatar Active (${reason})` : '2D Cartoon Avatar Mode (WebGL unavailable)'}
        </span>
        <button
          type="button"
          onClick={onRetry3d}
          className="rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-700"
        >
          Retry 3D
        </button>
      </div>
    </div>
  );
}

interface FingerJointRefs {
  j1?: THREE.Object3D;
  j2?: THREE.Object3D;
  j3?: THREE.Object3D;
}

interface RigRefs {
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

function getRigNode(root: THREE.Object3D, canonical: string, mixamo?: string): THREE.Object3D | undefined {
  return root.getObjectByName(canonical) ?? (mixamo ? root.getObjectByName(mixamo) : undefined);
}

function collectFingerRefs(root: THREE.Object3D, side: 'R' | 'L') {
  const names = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
  const mixSide = side === 'L' ? 'Left' : 'Right';
  const out = {} as Record<(typeof names)[number], FingerJointRefs>;
  for (const name of names) {
    out[name] = {
      j1: getRigNode(root, `${name}_01_${side}`, `mixamorig${mixSide}Hand${name}1`),
      j2: getRigNode(root, `${name}_02_${side}`, `mixamorig${mixSide}Hand${name}2`),
      j3: getRigNode(root, `${name}_03_${side}`, `mixamorig${mixSide}Hand${name}3`),
    };
  }
  return out;
}

function applyHandPose(
  fingers: RigRefs['fingersR'],
  pose: HandJointPose,
  side: 'R' | 'L',
): void {
  const mirrorZ = side === 'L' ? -1 : 1;

  if (fingers.Thumb.j1) {
    fingers.Thumb.j1.rotation.set(pose.thumb[1] * 0.45, 0, pose.thumb[0] * mirrorZ);
  }
  if (fingers.Thumb.j2) {
    fingers.Thumb.j2.rotation.set(pose.thumb[1], 0, 0);
  }
  if (fingers.Thumb.j3) {
    fingers.Thumb.j3.rotation.set(pose.thumb[2], 0, 0);
  }

  const map: Array<['Index' | 'Middle' | 'Ring' | 'Pinky', [number, number, number, number]]> = [
    ['Index', pose.index],
    ['Middle', pose.middle],
    ['Ring', pose.ring],
    ['Pinky', pose.pinky],
  ];

  for (const [name, vals] of map) {
    const ref = fingers[name];
    if (ref.j1) ref.j1.rotation.set(vals[1], 0, vals[0] * mirrorZ);
    if (ref.j2) ref.j2.rotation.set(vals[2], 0, 0);
    if (ref.j3) ref.j3.rotation.set(vals[3], 0, 0);
  }
}

function mapTrackNodeToCanonical(trackName: string): string {
  const [nodePart, propPart] = trackName.split('.');
  if (!propPart) return trackName;
  const cleanNode = nodePart.replace(/^mixamorig:?/, '');
  const boneMap: Record<string, string> = {
    Hips: 'Hips',
    Spine: 'Spine',
    Spine1: 'Spine1',
    Spine2: 'Chest',
    Neck: 'Neck',
    Head: 'Head',
    LeftShoulder: 'Shoulder_L',
    LeftArm: 'UpperArm_L',
    LeftForeArm: 'Forearm_L',
    LeftHand: 'Hand_L',
    RightShoulder: 'Shoulder_R',
    RightArm: 'UpperArm_R',
    RightForeArm: 'Forearm_R',
    RightHand: 'Hand_R',
    LeftUpLeg: 'Thigh_L',
    LeftLeg: 'Shin_L',
    RightUpLeg: 'Thigh_R',
    RightLeg: 'Shin_R',
  };
  const mapped = boneMap[cleanNode] ?? nodePart;
  return `${mapped}.${propPart}`;
}

function applyFullPose(
  rig: RigRefs,
  pose: FullAvatarPose,
  clockSec: number,
  blinkAmount: number,
  motionStyle: AvatarMotionStyle,
  hasExternalMixamoClip: boolean,
): void {
  const motionGain = motionStyle === 'expressive' ? 1.45 : motionStyle === 'calm' ? 0.55 : 1.0;
  const breath = Math.sin(clockSec * 1.65) * 0.0055 * motionGain;
  const idleSwayY = Math.sin(clockSec * 0.78) * 0.022 * motionGain;
  const hipShiftX = Math.sin(clockSec * 0.9) * 0.012 * motionGain;
  const hipSwayZ = Math.sin(clockSec * 0.9) * 0.022 * motionGain;

  const lipSync = speechController.getLipSyncSample(clockSec);

  // Full-body posture & weight shift (skip overriding hips/spine if an external Mixamo clip drives them)
  if (!hasExternalMixamoClip) {
    if (rig.hips) {
      rig.hips.position.x = hipShiftX;
      rig.hips.position.y = 0.86 + Math.abs(Math.sin(clockSec * 0.9)) * 0.004 * motionGain;
      rig.hips.rotation.z = hipSwayZ;
      rig.hips.rotation.y = Math.sin(clockSec * 0.52) * 0.03 * motionGain;
    }
    if (rig.spine) {
      const torsoFollowYaw = (pose.rUpperArmRot[1] - pose.lUpperArmRot[1]) * 0.14;
      rig.spine.rotation.set(
        Math.sin(clockSec * 1.65) * 0.014 * motionGain,
        torsoFollowYaw,
        -hipSwayZ * 0.6,
      );
    }
    if (rig.spine1) {
      rig.spine1.rotation.set(Math.sin(clockSec * 1.1) * 0.015 * motionGain, idleSwayY * 0.4, 0);
    }
    if (rig.thighL && rig.shinL) {
      rig.thighL.rotation.set(-0.03 + Math.sin(clockSec * 0.9) * 0.02 * motionGain, 0, -0.04);
      rig.shinL.rotation.set(0.05, 0, 0);
    }
    if (rig.thighR && rig.shinR) {
      rig.thighR.rotation.set(-0.03 - Math.sin(clockSec * 0.9) * 0.02 * motionGain, 0, 0.04);
      rig.shinR.rotation.set(0.05, 0, 0);
    }
  }

  if (rig.chest) {
    rig.chest.position.y = pose.chestPosY + breath;
  }

  if (rig.head) {
    rig.head.rotation.set(
      pose.headRot[0] + Math.sin(clockSec * 1.1) * 0.012 + lipSync.syllablePulse * 0.035,
      pose.headRot[1] + idleSwayY,
      pose.headRot[2] + (lipSync.isSpeaking ? Math.sin(clockSec * 2.4) * 0.025 : 0),
    );
  }

  // Facial expressions (eyebrows, eyelids, smile corners)
  if (rig.browL) {
    rig.browL.position.y = 0.207 + pose.browOffset + lipSync.syllablePulse * 0.004;
    rig.browL.rotation.z = -pose.browTilt;
  }
  if (rig.browR) {
    rig.browR.position.y = 0.207 + pose.browOffset + lipSync.syllablePulse * 0.004;
    rig.browR.rotation.z = pose.browTilt;
  }
  if (rig.eyelidL) {
    rig.eyelidL.scale.y = 0.12 + blinkAmount * 1.14;
    rig.eyelidL.position.y = 0.186 - blinkAmount * 0.036;
  }
  if (rig.eyelidR) {
    rig.eyelidR.scale.y = 0.12 + blinkAmount * 1.14;
    rig.eyelidR.position.y = 0.186 - blinkAmount * 0.036;
  }

  // Real-time lip-sync + smile facial articulation
  if (rig.jaw) {
    rig.jaw.position.y = -0.002 - lipSync.openness * 0.016;
    rig.jaw.rotation.x = lipSync.openness * 0.42;
  }
  if (rig.mouth) {
    const smileW = 0.9 + (pose.smile - 0.8) * 0.2 + lipSync.width * 0.12;
    const smileH = 0.88 + (pose.smile - 0.8) * 0.14 + lipSync.openness * 0.55;
    rig.mouth.scale.set(smileW, smileH, 1);
  }
  if (rig.mouthCornerL) {
    rig.mouthCornerL.position.y = 0.006 + (pose.smile - 0.8) * 0.008;
  }
  if (rig.mouthCornerR) {
    rig.mouthCornerR.position.y = 0.006 + (pose.smile - 0.8) * 0.008;
  }

  rig.shoulderR?.rotation.set(
    pose.rShoulderRot[0],
    pose.rShoulderRot[1],
    pose.rShoulderRot[2] - breath * 1.4,
  );
  rig.upperArmR?.rotation.set(...pose.rUpperArmRot);
  rig.forearmR?.rotation.set(...pose.rForearmRot);
  rig.handR?.rotation.set(...pose.rHandRot);
  applyHandPose(rig.fingersR, pose.rHand, 'R');

  rig.shoulderL?.rotation.set(
    pose.lShoulderRot[0],
    pose.lShoulderRot[1],
    pose.lShoulderRot[2] + breath * 1.4,
  );
  rig.upperArmL?.rotation.set(...pose.lUpperArmRot);
  rig.forearmL?.rotation.set(...pose.lForearmRot);
  rig.handL?.rotation.set(...pose.lHandRot);
  applyHandPose(rig.fingersL, pose.lHand, 'L');
}

function applyMaterialCustomization(
  avatarScene: THREE.Object3D,
  customization: AvatarCustomization,
): void {
  const skinBase = new THREE.Color(customization.skinTone);
  const skinShade = skinBase.clone().multiplyScalar(0.88);
  const hairBase = new THREE.Color(customization.hairColor);
  const hairDark = hairBase.clone().multiplyScalar(0.55);
  const hoodieBase = new THREE.Color(customization.hoodieColor);
  const hoodieShade = hoodieBase.clone().multiplyScalar(0.76);
  const hoodieInner = hoodieBase.clone().lerp(new THREE.Color('#38bdf8'), 0.12);

  avatarScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std?.name || !std.color) continue;
      if (std.name === 'SkinMat') std.color.copy(skinBase);
      else if (std.name === 'SkinShadeMat') std.color.copy(skinShade);
      else if (std.name === 'HairMat') std.color.copy(hairBase);
      else if (std.name === 'HairDarkMat') std.color.copy(hairDark);
      else if (std.name === 'HoodieMat') std.color.copy(hoodieBase);
      else if (std.name === 'HoodieShadeMat') std.color.copy(hoodieShade);
      else if (std.name === 'HoodieInnerMat') std.color.copy(hoodieInner);
    }
  });
}

interface CharacterRigProps {
  modelUrl: string;
  customization: AvatarCustomization;
  glosses: AslGlossToken[];
  isPlaying: boolean;
  playbackRunId: number;
  speed: number;
  mirrorCameraHands: boolean;
  externalMixamoClip: THREE.AnimationClip | null;
  onActiveChange: (index: number, subLabel: string | null) => void;
  onFinished: () => void;
}

function CharacterRigModel({
  modelUrl,
  customization,
  glosses,
  isPlaying,
  playbackRunId,
  speed,
  mirrorCameraHands,
  externalMixamoClip,
  onActiveChange,
  onFinished,
}: CharacterRigProps) {
  const gltf = useGLTF(modelUrl);
  const avatarScene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  useEffect(() => {
    applyMaterialCustomization(avatarScene, customization);
  }, [avatarScene, customization]);

  const rig = useMemo<RigRefs>(() => {
    return {
      hips: getRigNode(avatarScene, 'Hips', 'mixamorigHips'),
      spine: getRigNode(avatarScene, 'Spine', 'mixamorigSpine'),
      spine1: getRigNode(avatarScene, 'Spine1', 'mixamorigSpine1'),
      chest: getRigNode(avatarScene, 'Chest', 'mixamorigSpine2'),
      neck: getRigNode(avatarScene, 'Neck', 'mixamorigNeck'),
      head: getRigNode(avatarScene, 'Head', 'mixamorigHead'),
      browL: avatarScene.getObjectByName('Brow_L'),
      browR: avatarScene.getObjectByName('Brow_R'),
      eyelidL: avatarScene.getObjectByName('Eyelid_L'),
      eyelidR: avatarScene.getObjectByName('Eyelid_R'),
      mouth: avatarScene.getObjectByName('MouthGroup'),
      jaw: avatarScene.getObjectByName('Jaw'),
      mouthCornerL: avatarScene.getObjectByName('MouthCorner_L'),
      mouthCornerR: avatarScene.getObjectByName('MouthCorner_R'),
      thighL: getRigNode(avatarScene, 'Thigh_L', 'mixamorigLeftUpLeg'),
      thighR: getRigNode(avatarScene, 'Thigh_R', 'mixamorigRightUpLeg'),
      shinL: getRigNode(avatarScene, 'Shin_L', 'mixamorigLeftLeg'),
      shinR: getRigNode(avatarScene, 'Shin_R', 'mixamorigRightLeg'),
      shoulderR: getRigNode(avatarScene, 'Shoulder_R', 'mixamorigRightShoulder'),
      upperArmR: getRigNode(avatarScene, 'UpperArm_R', 'mixamorigRightArm'),
      forearmR: getRigNode(avatarScene, 'Forearm_R', 'mixamorigRightForeArm'),
      handR: getRigNode(avatarScene, 'Hand_R', 'mixamorigRightHand'),
      shoulderL: getRigNode(avatarScene, 'Shoulder_L', 'mixamorigLeftShoulder'),
      upperArmL: getRigNode(avatarScene, 'UpperArm_L', 'mixamorigLeftArm'),
      forearmL: getRigNode(avatarScene, 'Forearm_L', 'mixamorigLeftForeArm'),
      handL: getRigNode(avatarScene, 'Hand_L', 'mixamorigLeftHand'),
      fingersR: collectFingerRefs(avatarScene, 'R'),
      fingersL: collectFingerRefs(avatarScene, 'L'),
    };
  }, [avatarScene]);

  const mixer = useMemo(() => new THREE.AnimationMixer(avatarScene), [avatarScene]);
  const elapsedRef = useRef(0);
  const clockRef = useRef(0);
  const lastIndexRef = useRef(-1);
  const lastSubRef = useRef<string | null>(null);
  const finishedEmittedRef = useRef(false);

  useEffect(() => {
    mixer.stopAllAction();
    if (externalMixamoClip) {
      const remappedTracks = externalMixamoClip.tracks.map((track) => {
        const cloned = track.clone();
        cloned.name = mapTrackNodeToCanonical(track.name);
        return cloned;
      });
      const adaptedClip = new THREE.AnimationClip(
        externalMixamoClip.name,
        externalMixamoClip.duration,
        remappedTracks,
      );
      const action = mixer.clipAction(adaptedClip);
      action.play();
      return () => {
        action.stop();
      };
    }

    if (gltf.animations.length > 0) {
      const idleClip = gltf.animations[0];
      const action = mixer.clipAction(idleClip);
      action.play();
      return () => {
        action.stop();
      };
    }
    return undefined;
  }, [externalMixamoClip, gltf.animations, mixer]);

  useEffect(() => {
    elapsedRef.current = 0;
    lastIndexRef.current = glosses.length > 0 ? 0 : -1;
    lastSubRef.current = glosses[0]?.label ?? null;
    finishedEmittedRef.current = false;
  }, [playbackRunId, glosses]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    clockRef.current += dt;
    mixer.update(externalMixamoClip ? dt : dt * 0.45);

    const blinkCycle = clockRef.current % 3.8;
    let blinkAmount = 0;
    if (blinkCycle > 3.58 && blinkCycle < 3.76) {
      const p = (blinkCycle - 3.58) / 0.18;
      blinkAmount = Math.sin(p * Math.PI);
    }

    let basePose = IDLE_POSE;
    if (isPlaying && glosses.length > 0) {
      elapsedRef.current += dt * 1000 * speed;
      const sample = sampleGlossTimeline(glosses, elapsedRef.current);
      basePose = sample.pose;

      if (
        sample.activeIndex !== lastIndexRef.current ||
        sample.activeSubLabel !== lastSubRef.current
      ) {
        lastIndexRef.current = sample.activeIndex;
        lastSubRef.current = sample.activeSubLabel;
        onActiveChange(sample.activeIndex, sample.activeSubLabel);
      }

      if (sample.finished && !finishedEmittedRef.current) {
        finishedEmittedRef.current = true;
        onFinished();
      }
    } else if (glosses.length > 0 && elapsedRef.current > 0) {
      basePose = sampleGlossTimeline(glosses, elapsedRef.current).pose;
    }

    const effectivePose = mirrorCameraHands
      ? liveHandTrackingBridge.sampleMirroredPose(basePose)
      : basePose;

    applyFullPose(
      rig,
      effectivePose,
      clockRef.current,
      blinkAmount,
      customization.motionStyle,
      Boolean(externalMixamoClip),
    );
  });

  return <primitive object={avatarScene} />;
}

const QUICK_ASL_PREVIEWS: Array<{ label: string; subtitle: string; plan: AslPlan }> = [
  {
    label: 'Hello',
    subtitle: 'Hello! Nice to meet you.',
    plan: {
      coverage: 'full',
      note: 'Friendly ASL Hello wave',
      glosses: [{ id: 'HELLO', label: 'HELLO', kind: 'sign', durationMs: 950 }],
    },
  },
  {
    label: 'Thank You',
    subtitle: 'Thank you very much!',
    plan: {
      coverage: 'full',
      note: 'ASL Thank You sign',
      glosses: [{ id: 'THANK_YOU', label: 'THANK-YOU', kind: 'sign', durationMs: 950 }],
    },
  },
  {
    label: 'Yes',
    subtitle: 'Yes, I understand.',
    plan: {
      coverage: 'full',
      note: 'ASL Yes with head nod',
      glosses: [{ id: 'YES', label: 'YES', kind: 'sign', durationMs: 850 }],
    },
  },
  {
    label: 'No',
    subtitle: 'No, thank you.',
    plan: {
      coverage: 'full',
      note: 'ASL No with head shake',
      glosses: [{ id: 'NO', label: 'NO', kind: 'sign', durationMs: 850 }],
    },
  },
  {
    label: 'Please',
    subtitle: 'Please tell me more.',
    plan: {
      coverage: 'full',
      note: 'ASL Please sign',
      glosses: [{ id: 'PLEASE', label: 'PLEASE', kind: 'sign', durationMs: 950 }],
    },
  },
  {
    label: 'Love',
    subtitle: 'Love & connection!',
    plan: {
      coverage: 'full',
      note: 'Two-handed ASL Love sign',
      glosses: [{ id: 'LOVE', label: 'LOVE', kind: 'sign', durationMs: 1000 }],
    },
  },
  {
    label: 'How Can I Help?',
    subtitle: 'How can I help you today?',
    plan: {
      coverage: 'full',
      note: 'Two-handed HELP + WH-Question facial marker',
      glosses: [
        { id: 'HOW', label: 'HOW', kind: 'sign', durationMs: 950 },
        { id: 'ME', label: 'ME', kind: 'sign', durationMs: 650 },
        { id: 'HELP', label: 'HELP', kind: 'sign', durationMs: 1050 },
        { id: 'YOU', label: 'YOU', kind: 'sign', durationMs: 650 },
        { id: 'NMM_WH_Q', label: '[NMM:WH-Question]', kind: 'nmm', durationMs: 500 },
      ],
    },
  },
];

export function SignAvatar({
  latestPlan,
  latestSubtitle,
  outputMode,
  isPlaying,
  playbackRunId,
  speed,
  customization,
  onCustomizationChange,
  onTogglePlay,
  onReplay,
  onPreviewPlan,
  onPlaybackFinished,
  onSpeedChange,
  highContrast,
}: SignAvatarProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const mixamoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [localCustomization, setLocalCustomization] = useState<AvatarCustomization>(
    customization ?? DEFAULT_AVATAR_CUSTOMIZATION,
  );
  const activeCustomization = customization ?? localCustomization;

  const [activeTokenIndex, setActiveTokenIndex] = useState(-1);
  const [activeSubLabel, setActiveSubLabel] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAlphabet, setShowAlphabet] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [mirrorCameraHands, setMirrorCameraHands] = useState(false);
  const [externalMixamoClip, setExternalMixamoClip] = useState<THREE.AnimationClip | null>(null);
  const [mixamoLabel, setMixamoLabel] = useState<string | null>(null);
  const [canvasRetryKey, setCanvasRetryKey] = useState(0);
  const webGlSupported = useMemo(() => isWebGlAvailable(), [canvasRetryKey]);

  const updateCustomization = (patch: Partial<AvatarCustomization>) => {
    const next = { ...activeCustomization, ...patch };
    setLocalCustomization(next);
    onCustomizationChange?.(next);
  };

  useEffect(() => {
    setActiveTokenIndex(latestPlan?.glosses.length ? 0 : -1);
    setActiveSubLabel(latestPlan?.glosses[0]?.label ?? null);
  }, [playbackRunId, latestPlan]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (outputMode === 'text') {
    return null;
  }

  const glosses = latestPlan?.glosses ?? [];
  const characterName = activeCustomization.gender === 'female' ? 'Maya' : 'Kai';

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else {
      await el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleMixamoUpload = async (file: File | undefined) => {
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      (gltf) => {
        if (gltf.animations.length > 0) {
          setExternalMixamoClip(gltf.animations[0]);
          setMixamoLabel(file.name);
        } else {
          setMixamoLabel('No animation tracks found in GLB');
        }
      },
      () => {
        setMixamoLabel('Invalid GLB file');
      },
    );
  };

  return (
    <section
      ref={containerRef}
      aria-label={`${characterName} ASL 3D Avatar Stage`}
      className={`rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">
            {characterName} — SignAI 3D ASL Companion
          </h2>
          <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
            {mirrorCameraHands
              ? 'Live MediaPipe hand mirroring enabled'
              : summarizeAslPlan(latestPlan)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMirrorCameraHands((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
              mirrorCameraHands
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600'
                : highContrast
                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Hand className="h-3 w-3" aria-hidden="true" />
            Mirror Hands
          </button>

          <button
            type="button"
            aria-expanded={showCustomize}
            onClick={() => setShowCustomize((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
              showCustomize
                ? 'border-blue-600 bg-blue-600 text-white'
                : highContrast
                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            Customize
          </button>

          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              latestPlan?.coverage === 'full'
                ? 'bg-emerald-600/15 text-emerald-600'
                : latestPlan?.coverage === 'partial'
                  ? 'bg-amber-500/15 text-amber-600'
                  : highContrast
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-slate-100 text-slate-600'
            }`}
          >
            {latestPlan?.coverage === 'full'
              ? 'Full ASL Match'
              : latestPlan?.coverage === 'partial'
                ? 'Partial ASL'
                : 'Ready (Idle)'}
          </span>
        </div>
      </div>

      {showCustomize && (
        <div
          className={`mb-3 space-y-2.5 rounded-xl border p-3 text-xs ${
            highContrast ? 'border-slate-700 bg-slate-950 text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold">Character:</span>
              {(['male', 'female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => updateCustomization({ gender: g })}
                  className={`rounded-lg px-2.5 py-1 font-medium capitalize ${
                    activeCustomization.gender === g
                      ? 'bg-blue-600 text-white'
                      : highContrast
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {g === 'male' ? 'Male (Kai)' : 'Female (Maya)'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold">Body Motion:</span>
              {(['mixamo', 'expressive', 'calm'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateCustomization({ motionStyle: mode })}
                  className={`rounded-lg px-2 py-1 capitalize ${
                    activeCustomization.motionStyle === mode
                      ? 'bg-indigo-600 text-white'
                      : highContrast
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="font-medium">Skin:</span>
              {SKIN_SWATCHES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  title={s.label}
                  aria-label={`Skin tone ${s.label}`}
                  onClick={() => updateCustomization({ skinTone: s.color })}
                  className={`h-5 w-5 rounded-full border-2 ${
                    activeCustomization.skinTone === s.color ? 'border-blue-500 scale-110' : 'border-white/70'
                  }`}
                  style={{ backgroundColor: s.color }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium">Hair:</span>
              {HAIR_SWATCHES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  title={s.label}
                  aria-label={`Hair color ${s.label}`}
                  onClick={() => updateCustomization({ hairColor: s.color })}
                  className={`h-5 w-5 rounded-full border-2 ${
                    activeCustomization.hairColor === s.color ? 'border-blue-500 scale-110' : 'border-white/70'
                  }`}
                  style={{ backgroundColor: s.color }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium">Hoodie:</span>
              {HOODIE_SWATCHES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  title={s.label}
                  aria-label={`Hoodie color ${s.label}`}
                  onClick={() => updateCustomization({ hoodieColor: s.color })}
                  className={`h-5 w-5 rounded-full border-2 ${
                    activeCustomization.hoodieColor === s.color ? 'border-blue-500 scale-110' : 'border-white/70'
                  }`}
                  style={{ backgroundColor: s.color }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/40 pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
              <Sparkles className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
              Blender + Mixamo GLB rig · Live TTS lip-sync · Scroll/drag to inspect full body
            </span>

            <div className="flex items-center gap-1.5">
              <input
                ref={mixamoFileInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  void handleMixamoUpload(e.target.files?.[0]);
                  e.currentTarget.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => mixamoFileInputRef.current?.click()}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                  highContrast
                    ? 'border-slate-700 bg-slate-800 text-slate-200'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                Load Mixamo GLB
              </button>
              {externalMixamoClip && (
                <button
                  type="button"
                  onClick={() => {
                    setExternalMixamoClip(null);
                    setMixamoLabel(null);
                  }}
                  className="rounded-lg bg-slate-700 px-2 py-1 text-[11px] text-white"
                >
                  Clear ({mixamoLabel})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div
        className="relative aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-b from-[#172242] via-[#1c2b56] to-[#0f172a]"
        aria-label="3D cartoon ASL avatar stage"
      >
        {!webGlSupported ? (
          <CartoonAvatarFallback2D
            customization={activeCustomization}
            activeSignLabel={activeSubLabel}
            onRetry3d={() => setCanvasRetryKey((k) => k + 1)}
          />
        ) : (
          <AvatarErrorBoundary
            resetKey={`${activeCustomization.gender}-${canvasRetryKey}`}
            renderFallback={(errMsg, retry) => (
              <CartoonAvatarFallback2D
                customization={activeCustomization}
                activeSignLabel={activeSubLabel}
                reason={errMsg}
                onRetry3d={() => {
                  setCanvasRetryKey((k) => k + 1);
                  retry();
                }}
              />
            )}
          >
            <Canvas
              key={`canvas-${canvasRetryKey}`}
              camera={{ position: [0, 1.28, 1.72], fov: 35 }}
              dpr={[1, 2]}
              gl={{
                antialias: true,
                powerPreference: 'default',
                failIfMajorPerformanceCaveat: false,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.12,
              }}
              onCreated={({ gl }) => {
                gl.domElement.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault();
                });
              }}
            >
              <color attach="background" args={['#141e38']} />
              <hemisphereLight args={['#dbeafe', '#1e293b', 0.72]} />
              <ambientLight intensity={0.48} />
              <directionalLight position={[1.8, 2.6, 2.6]} intensity={1.5} color="#fff7ed" />
              <directionalLight position={[-1.8, 1.5, 1.9]} intensity={0.85} color="#60a5fa" />
              <directionalLight position={[0.2, 2.1, -2.1]} intensity={1.0} color="#93c5fd" />

              <Suspense fallback={null}>
                <CharacterRigModel
                  modelUrl={AVATAR_MODELS[activeCustomization.gender]}
                  customization={activeCustomization}
                  glosses={glosses}
                  isPlaying={isPlaying}
                  playbackRunId={playbackRunId}
                  speed={speed}
                  mirrorCameraHands={mirrorCameraHands}
                  externalMixamoClip={externalMixamoClip}
                  onActiveChange={(idx, sub) => {
                    setActiveTokenIndex(idx);
                    setActiveSubLabel(sub);
                  }}
                  onFinished={onPlaybackFinished}
                />
              </Suspense>

              <OrbitControls
                target={[0, 1.22, 0]}
                enablePan={false}
                minDistance={0.95}
                maxDistance={3.1}
                minPolarAngle={Math.PI * 0.28}
                maxPolarAngle={Math.PI * 0.65}
                minAzimuthAngle={-0.65}
                maxAzimuthAngle={0.65}
              />
            </Canvas>
          </AvatarErrorBoundary>
        )}

        {(latestSubtitle || activeSubLabel) && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-col items-center gap-1 text-center"
          >
            {activeSubLabel && (
              <span className="rounded-full bg-blue-600/95 px-3 py-0.5 text-xs font-bold tracking-wide text-white shadow">
                Signing: {activeSubLabel}
              </span>
            )}
            {latestSubtitle && (
              <p className="max-w-lg rounded-lg bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-100">
                {latestSubtitle}
              </p>
            )}
          </div>
        )}
      </div>

      {glosses.length > 0 && (
        <div aria-live="polite" className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {glosses.map((token, idx) => {
            const active = idx === activeTokenIndex;
            return (
              <span
                key={`${token.id}-${idx}`}
                className={`rounded-lg px-2 py-0.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white'
                    : highContrast
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                {active && activeSubLabel ? activeSubLabel : token.label}
              </span>
            );
          })}
        </div>
      )}

      <AvatarControls
        isPlaying={isPlaying}
        speed={speed}
        isFullscreen={isFullscreen}
        onTogglePlay={onTogglePlay}
        onReplay={onReplay}
        onSpeedChange={onSpeedChange}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        disabled={glosses.length === 0}
        highContrast={highContrast}
      />

      {/* Quick ASL Preview Bar (includes all 6 starter signs from the SignAI spec) */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/60 pt-2.5">
        <span className={`text-xs font-medium ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
          Try {characterName}:
        </span>
        {QUICK_ASL_PREVIEWS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onPreviewPlan(item.plan, item.subtitle)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              highContrast
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}

        <button
          type="button"
          aria-expanded={showAlphabet}
          onClick={() => setShowAlphabet((prev) => !prev)}
          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
            showAlphabet
              ? 'border-blue-600 bg-blue-600 text-white'
              : highContrast
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {showAlphabet ? 'Hide A–Z' : 'A–Z Alphabet'}
        </button>
      </div>

      {showAlphabet && (
        <div
          role="group"
          aria-label="ASL Alphabet A to Z explorer"
          className="mt-2.5 grid grid-cols-9 gap-1 sm:grid-cols-13"
        >
          {ALPHABET_LETTERS.map((letter) => (
            <button
              key={letter}
              type="button"
              onClick={() =>
                onPreviewPlan(
                  {
                    coverage: 'full',
                    note: `ASL Alphabet letter ${letter}`,
                    glosses: [
                      {
                        id: `LETTER_${letter}`,
                        label: `Letter ${letter}`,
                        kind: 'fingerspell',
                        durationMs: letter === 'J' || letter === 'Z' ? 1250 : 950,
                      },
                    ],
                  },
                  `ASL Alphabet: ${letter}`,
                )
              }
              className={`rounded-md border py-1 text-xs font-bold transition ${
                highContrast
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-blue-600'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-500 hover:bg-blue-50'
              }`}
            >
              {letter}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

useGLTF.preload(AVATAR_MODELS.male);
useGLTF.preload(AVATAR_MODELS.female);
