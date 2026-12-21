import { Component, Suspense, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  applySmoothAvatarPose,
  type AvatarRigRefs,
  type FingerJointRefs,
} from '../services/animationEngine';
import { resolvePublicAsset } from '../services/assets';
import { IDLE_POSE, sampleGlossTimeline, type FacialExpressionName } from '../services/avatar';
import { liveHandTrackingBridge } from '../services/mediapipeToAvatar';
import { speechController } from '../services/speechService';
import type { AslGlossToken, AvatarCustomization } from '../types/signai';
import type { AvatarCameraPreset } from './AvatarControls';

export const AVATAR_MODELS: Record<'male' | 'female', string> = {
  male: resolvePublicAsset('models/signai_avatar_male.glb'),
  female: resolvePublicAsset('models/signai_avatar_female.glb'),
};

const CAMERA_PRESETS: Record<
  AvatarCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { pos: [0, 1.08, 3.25], target: [0, 0.96, 0] },
  upper: { pos: [0, 1.44, 2.28], target: [0, 1.37, 0] },
  hands: { pos: [0, 1.24, 1.36], target: [0, 1.2, 0.08] },
};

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
      <svg viewBox="0 0 220 200" className="h-44 w-48 drop-shadow-xl" aria-label="2D cartoon SignAI avatar fallback">
        <path d="M42 198 C45 148, 70 132, 110 132 C150 132, 175 148, 178 198 Z" fill={customization.hoodieColor} />
        <circle cx="136" cy="166" r="10" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
        <circle cx="136" cy="167" r="4" fill="#38bdf8" />
        <rect x="98" y="114" width="24" height="24" rx="10" fill={customization.skinTone} />
        <ellipse cx="110" cy="70" rx="44" ry="44" fill={customization.hairColor} />
        <ellipse cx="110" cy="84" rx="34" ry="37" fill={customization.skinTone} />
        <path d="M74 68 Q92 42 110 56 Q128 42 146 68 Q128 56 110 64 Q92 56 74 68 Z" fill={customization.hairColor} />
        <ellipse cx="95" cy="84" rx="7.5" ry="8.5" fill="#ffffff" />
        <ellipse cx="125" cy="84" rx="7.5" ry="8.5" fill="#ffffff" />
        <circle cx="95" cy="85" r="5" fill="#2b1b15" />
        <circle cx="125" cy="85" r="5" fill="#2b1b15" />
        <path d="M98 101 Q110 112 122 101" stroke="#b55752" strokeWidth="3.2" strokeLinecap="round" fill="none" />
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

function findFirstMesh(node: THREE.Object3D | undefined): THREE.Mesh | undefined {
  if (!node) return undefined;
  if ((node as THREE.Mesh).isMesh) return node as THREE.Mesh;
  let found: THREE.Mesh | undefined;
  node.traverse((child) => {
    if (!found && (child as THREE.Mesh).isMesh) found = child as THREE.Mesh;
  });
  return found;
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
  return `${boneMap[cleanNode] ?? nodePart}.${propPart}`;
}

function applyMaterialCustomization(
  avatarScene: THREE.Object3D,
  customization: AvatarCustomization,
): void {
  const skinBase = new THREE.Color(customization.skinTone);
  const skinShade = skinBase.clone().multiplyScalar(0.9);
  const hairBase = new THREE.Color(customization.hairColor);
  const hairDark = hairBase.clone().multiplyScalar(0.55);
  const hoodieBase = new THREE.Color(customization.hoodieColor);
  const hoodieShade = hoodieBase.clone().multiplyScalar(0.76);
  const hoodieInner = hoodieBase.clone().lerp(new THREE.Color('#38bdf8'), 0.14);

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

function CameraPresetRig({
  cameraPreset,
  resetSignal,
}: {
  cameraPreset: AvatarCameraPreset;
  resetSignal: number;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera } = useThree();
  const goalPos = useMemo(() => new THREE.Vector3(...CAMERA_PRESETS[cameraPreset].pos), [cameraPreset]);
  const goalTarget = useMemo(() => new THREE.Vector3(...CAMERA_PRESETS[cameraPreset].target), [cameraPreset]);
  const settlingRef = useRef(true);

  useEffect(() => {
    settlingRef.current = true;
  }, [cameraPreset, resetSignal]);

  useFrame((_, delta) => {
    if (!settlingRef.current || !controlsRef.current) return;
    const alpha = 1 - Math.exp(-8 * Math.min(delta, 0.05));
    camera.position.lerp(goalPos, alpha);
    controlsRef.current.target.lerp(goalTarget, alpha);
    controlsRef.current.update();
    if (camera.position.distanceTo(goalPos) < 0.01 && controlsRef.current.target.distanceTo(goalTarget) < 0.01) {
      settlingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      target={CAMERA_PRESETS.upper.target}
      enablePan={false}
      minDistance={0.95}
      maxDistance={4.0}
      minPolarAngle={Math.PI * 0.25}
      maxPolarAngle={Math.PI * 0.68}
      minAzimuthAngle={-0.75}
      maxAzimuthAngle={0.75}
      onStart={() => {
        settlingRef.current = false;
      }}
    />
  );
}

interface CharacterRigProps {
  modelUrl: string;
  customization: AvatarCustomization;
  glosses: AslGlossToken[];
  isPlaying: boolean;
  playbackRunId: number;
  speed: number;
  mirrorCameraHands: boolean;
  overrideExpression?: FacialExpressionName;
  externalMixamoClip: THREE.AnimationClip | null;
  onActiveChange: (index: number, subLabel: string | null, inferredExpr: FacialExpressionName) => void;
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
  overrideExpression,
  externalMixamoClip,
  onActiveChange,
  onFinished,
}: CharacterRigProps) {
  const gltf = useGLTF(modelUrl);
  const avatarScene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  useEffect(() => {
    applyMaterialCustomization(avatarScene, customization);
  }, [avatarScene, customization]);

  const rig = useMemo<AvatarRigRefs>(() => {
    const browL = avatarScene.getObjectByName('Brow_L');
    const browR = avatarScene.getObjectByName('Brow_R');
    const upperLip = avatarScene.getObjectByName('UpperLip');
    const lowerLip = avatarScene.getObjectByName('LowerLip');
    return {
      hips: getRigNode(avatarScene, 'Hips', 'mixamorigHips'),
      spine: getRigNode(avatarScene, 'Spine', 'mixamorigSpine'),
      spine1: getRigNode(avatarScene, 'Spine1', 'mixamorigSpine1'),
      chest: getRigNode(avatarScene, 'Chest', 'mixamorigSpine2'),
      neck: getRigNode(avatarScene, 'Neck', 'mixamorigNeck'),
      head: getRigNode(avatarScene, 'Head', 'mixamorigHead'),
      browL,
      browR,
      browLMesh: findFirstMesh(browL),
      browRMesh: findFirstMesh(browR),
      eyelidL: avatarScene.getObjectByName('Eyelid_L'),
      eyelidR: avatarScene.getObjectByName('Eyelid_R'),
      mouth: avatarScene.getObjectByName('MouthGroup'),
      jaw: avatarScene.getObjectByName('Jaw'),
      upperLipMesh: findFirstMesh(upperLip),
      lowerLipMesh: findFirstMesh(lowerLip),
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
  const lastExprRef = useRef<FacialExpressionName>('neutral');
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
      action.reset().fadeIn(0.25).play();
      return () => {
        action.fadeOut(0.2).stop();
      };
    }
    return undefined;
  }, [externalMixamoClip, mixer]);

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
      const expr: FacialExpressionName = sample.pose.expression ?? 'neutral';

      if (
        sample.activeIndex !== lastIndexRef.current ||
        sample.activeSubLabel !== lastSubRef.current ||
        expr !== lastExprRef.current
      ) {
        lastIndexRef.current = sample.activeIndex;
        lastSubRef.current = sample.activeSubLabel;
        lastExprRef.current = expr;
        onActiveChange(sample.activeIndex, sample.activeSubLabel, expr);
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

    applySmoothAvatarPose({
      rig,
      pose: effectivePose,
      overrideExpression,
      lipSync: speechController.getLipSyncSample(clockRef.current),
      clockSec: clockRef.current,
      dt,
      blinkAmount,
      motionStyle: customization.motionStyle,
      hasExternalMixamoClip: Boolean(externalMixamoClip),
    });
  });

  return <primitive object={avatarScene} />;
}

interface AvatarSceneProps {
  customization: AvatarCustomization;
  glosses: AslGlossToken[];
  isPlaying: boolean;
  playbackRunId: number;
  speed: number;
  cameraPreset: AvatarCameraPreset;
  resetSignal: number;
  mirrorCameraHands: boolean;
  overrideExpression?: FacialExpressionName;
  externalMixamoClip: THREE.AnimationClip | null;
  latestSubtitle?: string;
  activeSubLabel: string | null;
  onActiveChange: (index: number, subLabel: string | null, inferredExpr: FacialExpressionName) => void;
  onFinished: () => void;
}

export function AvatarScene({
  customization,
  glosses,
  isPlaying,
  playbackRunId,
  speed,
  cameraPreset,
  resetSignal,
  mirrorCameraHands,
  overrideExpression,
  externalMixamoClip,
  latestSubtitle,
  activeSubLabel,
  onActiveChange,
  onFinished,
}: AvatarSceneProps) {
  const [canvasRetryKey, setCanvasRetryKey] = useState(0);
  const webGlSupported = useMemo(() => isWebGlAvailable(), [canvasRetryKey]);

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-b from-[#172242] via-[#1c2b56] to-[#0f172a]"
      aria-label="3D cartoon ASL avatar stage"
    >
      {!webGlSupported ? (
        <CartoonAvatarFallback2D
          customization={customization}
          activeSignLabel={activeSubLabel}
          onRetry3d={() => setCanvasRetryKey((k) => k + 1)}
        />
      ) : (
        <AvatarErrorBoundary
          resetKey={`${customization.gender}-${canvasRetryKey}`}
          renderFallback={(errMsg, retry) => (
            <CartoonAvatarFallback2D
              customization={customization}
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
            camera={{ position: CAMERA_PRESETS.upper.pos, fov: 38 }}
            dpr={[1, 2]}
            gl={{
              antialias: true,
              powerPreference: 'default',
              failIfMajorPerformanceCaveat: false,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.15,
            }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
              });
            }}
          >
            <color attach="background" args={['#141e38']} />
            <hemisphereLight args={['#e0f2fe', '#1e293b', 0.88]} />
            <ambientLight intensity={0.62} />
            <directionalLight position={[1.6, 2.5, 2.8]} intensity={1.45} color="#fff7ed" />
            <directionalLight position={[-1.6, 1.6, 2.2]} intensity={0.95} color="#93c5fd" />
            <directionalLight position={[0, 1.4, 2.4]} intensity={0.65} color="#ffffff" />
            <directionalLight position={[0.2, 2.2, -2.1]} intensity={0.9} color="#93c5fd" />

            {/* Subtle illuminated stage floor ring for grounded Full-Body view */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
              <ringGeometry args={[0.38, 0.44, 48]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} />
            </mesh>

            <Suspense fallback={null}>
              <CharacterRigModel
                modelUrl={AVATAR_MODELS[customization.gender]}
                customization={customization}
                glosses={glosses}
                isPlaying={isPlaying}
                playbackRunId={playbackRunId}
                speed={speed}
                mirrorCameraHands={mirrorCameraHands}
                overrideExpression={overrideExpression}
                externalMixamoClip={externalMixamoClip}
                onActiveChange={onActiveChange}
                onFinished={onFinished}
              />
            </Suspense>

            <CameraPresetRig cameraPreset={cameraPreset} resetSignal={resetSignal} />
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
  );
}

useGLTF.preload(AVATAR_MODELS.male);
useGLTF.preload(AVATAR_MODELS.female);
