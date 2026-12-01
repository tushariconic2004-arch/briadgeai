import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  IDLE_POSE,
  sampleGlossTimeline,
  summarizeAslPlan,
  type AvatarPose,
} from '../services/avatar';
import type { AslPlan, OutputMode } from '../types/signai';
import { AvatarControls } from './AvatarControls';

interface SignAvatarProps {
  latestPlan?: AslPlan;
  outputMode: OutputMode;
  isPlaying: boolean;
  playbackRunId: number;
  speed: number;
  onTogglePlay: () => void;
  onReplay: () => void;
  onPlaybackFinished: () => void;
  onSpeedChange: (speed: number) => void;
  highContrast: boolean;
}

interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  fingers: THREE.Group[];
}

interface HumanoidRig {
  headGroup: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouth: THREE.Mesh;
  rightArm: ArmRig;
  leftArm: ArmRig;
}

function createArmRig(side: 1 | -1, skinMat: THREE.Material, sleeveMat: THREE.Material): ArmRig {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.42, 0.56, 0);

  const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.46, 14), sleeveMat);
  upperArm.position.y = -0.23;
  shoulder.add(upperArm);

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.46, 0);
  shoulder.add(elbow);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.42, 14), skinMat);
  forearm.position.y = -0.21;
  elbow.add(forearm);

  const wrist = new THREE.Group();
  wrist.position.set(0, -0.42, 0);
  elbow.add(wrist);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.045), skinMat);
  palm.position.y = -0.07;
  wrist.add(palm);

  const fingers: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const fGroup = new THREE.Group();
    fGroup.position.set(-0.045 + i * 0.03, -0.15, 0);
    const fMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.11, 8), skinMat);
    fMesh.position.y = -0.055;
    fGroup.add(fMesh);
    wrist.add(fGroup);
    fingers.push(fGroup);
  }

  // Thumb
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.09, 8), skinMat);
  thumb.position.set(side * -0.08, -0.06, 0.02);
  thumb.rotation.z = side * 0.65;
  wrist.add(thumb);

  return { shoulder, elbow, wrist, fingers };
}

function buildAvatarScene(scene: THREE.Scene): HumanoidRig {
  const root = new THREE.Group();
  root.position.set(0, -0.45, 0);
  scene.add(root);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

  // Torso (waist-up framing with high-contrast shirt distinct from hands)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.85, 20), shirtMat);
  torso.position.y = 0.25;
  root.add(torso);

  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.28), shirtMat);
  shoulders.position.y = 0.61;
  root.add(shoulders);

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 14), skinMat);
  neck.position.y = 0.76;
  root.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.98, 0);
  root.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), skinMat);
  headGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    accentMat,
  );
  hair.position.set(0, 0.03, -0.02);
  headGroup.add(hair);

  const eyeGeo = new THREE.SphereGeometry(0.026, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, accentMat);
  leftEye.position.set(-0.08, 0.03, 0.21);
  const rightEye = new THREE.Mesh(eyeGeo, accentMat);
  rightEye.position.set(0.08, 0.03, 0.21);
  headGroup.add(leftEye, rightEye);

  const browGeo = new THREE.BoxGeometry(0.07, 0.016, 0.02);
  const leftBrow = new THREE.Mesh(browGeo, accentMat);
  leftBrow.position.set(-0.08, 0.09, 0.22);
  const rightBrow = new THREE.Mesh(browGeo, accentMat);
  rightBrow.position.set(0.08, 0.09, 0.22);
  headGroup.add(leftBrow, rightBrow);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.02), accentMat);
  mouth.position.set(0, -0.09, 0.215);
  headGroup.add(mouth);

  // Right arm (viewer left when facing camera -> +x is avatar's left, -x is avatar's right)
  const rightArm = createArmRig(-1, skinMat, shirtMat);
  const leftArm = createArmRig(1, skinMat, shirtMat);
  root.add(rightArm.shoulder, leftArm.shoulder);

  return { headGroup, leftBrow, rightBrow, mouth, rightArm, leftArm };
}

function applyPose(rig: HumanoidRig, pose: AvatarPose): void {
  rig.headGroup.rotation.set(...pose.headRot);
  rig.leftBrow.position.y = 0.09 + pose.browOffset;
  rig.rightBrow.position.y = 0.09 + pose.browOffset;
  rig.leftBrow.rotation.z = pose.browOffset < 0 ? -0.18 : 0.05;
  rig.rightBrow.rotation.z = pose.browOffset < 0 ? 0.18 : -0.05;
  rig.mouth.scale.x = 0.8 + pose.smile * 0.55;

  rig.rightArm.shoulder.rotation.set(...pose.rShoulderRot);
  rig.rightArm.elbow.rotation.set(...pose.rElbowRot);
  rig.rightArm.wrist.rotation.set(...pose.rWristRot);
  rig.rightArm.fingers.forEach((finger, idx) => {
    finger.rotation.x = (pose.rFingers[idx] ?? 0.25) * 1.35;
  });

  rig.leftArm.shoulder.rotation.set(...pose.lShoulderRot);
  rig.leftArm.elbow.rotation.set(...pose.lElbowRot);
  rig.leftArm.wrist.rotation.set(...pose.lWristRot);
  rig.leftArm.fingers.forEach((finger, idx) => {
    finger.rotation.x = (pose.lFingers[idx] ?? 0.25) * 1.35;
  });
}

export function SignAvatar({
  latestPlan,
  outputMode,
  isPlaying,
  playbackRunId,
  speed,
  onTogglePlay,
  onReplay,
  onPlaybackFinished,
  onSpeedChange,
  highContrast,
}: SignAvatarProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const rigRef = useRef<HumanoidRig | null>(null);
  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const speedRef = useRef(speed);
  const glossesRef = useRef(latestPlan?.glosses ?? []);
  const onFinishedRef = useRef(onPlaybackFinished);

  const [activeTokenIndex, setActiveTokenIndex] = useState(-1);
  const [activeSubLabel, setActiveSubLabel] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  isPlayingRef.current = isPlaying;
  speedRef.current = speed;
  glossesRef.current = latestPlan?.glosses ?? [];
  onFinishedRef.current = onPlaybackFinished;

  useEffect(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setActiveTokenIndex(glossesRef.current.length > 0 ? 0 : -1);
  }, [playbackRunId, latestPlan]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (outputMode === 'text') return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 270;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 20);
    camera.position.set(0, 0.25, 2.35);
    camera.lookAt(0, 0.2, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(1.5, 2.5, 2.5);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fillLight.position.set(-1.5, 1.0, 1.5);
    scene.add(ambient, keyLight, fillLight);

    const rig = buildAvatarScene(scene);
    rigRef.current = rig;
    applyPose(rig, IDLE_POSE);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const observer = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 270;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    observer.observe(container);

    let rafId = 0;
    const renderLoop = (nowMs: number) => {
      const glosses = glossesRef.current;
      if (isPlayingRef.current && glosses.length > 0) {
        if (lastFrameRef.current !== null) {
          elapsedRef.current += (nowMs - lastFrameRef.current) * speedRef.current;
        }
        lastFrameRef.current = nowMs;

        const sample = sampleGlossTimeline(glosses, elapsedRef.current);
        applyPose(rig, sample.pose);
        setActiveTokenIndex((prev) => (prev !== sample.activeIndex ? sample.activeIndex : prev));
        setActiveSubLabel((prev) => (prev !== sample.activeSubLabel ? sample.activeSubLabel : prev));

        if (sample.finished) {
          lastFrameRef.current = null;
          onFinishedRef.current();
        }
      } else {
        lastFrameRef.current = null;
        if (glosses.length === 0) {
          applyPose(rig, IDLE_POSE);
        } else {
          const sample = sampleGlossTimeline(glosses, elapsedRef.current);
          applyPose(rig, sample.pose);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      renderer.dispose();
      rigRef.current = null;
    };
  }, [outputMode]);

  if (outputMode === 'text') {
    return null;
  }

  const glosses = latestPlan?.glosses ?? [];

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else {
      await el.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <section
      ref={containerRef}
      aria-label="ASL 3D Avatar Stage"
      className={`rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">ASL 3D Avatar</h2>
          <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
            {summarizeAslPlan(latestPlan)}
          </p>
        </div>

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
            ? 'Full Starter ASL'
            : latestPlan?.coverage === 'partial'
              ? 'Partial ASL'
              : 'Idle / Text Fallback'}
        </span>
      </div>

      <div
        ref={mountRef}
        className="aspect-video w-full overflow-hidden rounded-xl bg-slate-950"
        aria-label="3D cartoon avatar performing ASL signs"
      />

      {glosses.length > 0 && (
        <div
          aria-live="polite"
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
        >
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
    </section>
  );
}
