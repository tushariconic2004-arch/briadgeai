import { useEffect, useRef, useState } from 'react';
import { Hand, SlidersHorizontal, Sparkles, Upload } from 'lucide-react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { summarizeAslPlan, type FacialExpressionName } from '../services/avatar';
import type { AslPlan, AvatarCustomization } from '../types/signai';
import { AvatarControls, type AvatarCameraPreset } from './AvatarControls';
import { AvatarScene } from './AvatarScene';
import { FacialExpressions } from './FacialExpressions';
import { GestureTimeline } from './GestureTimeline';

interface SignAvatarProps {
  latestPlan?: AslPlan;
  latestSubtitle?: string;
  outputMode: 'combined' | 'text' | 'sign';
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

export const DEFAULT_AVATAR_CUSTOMIZATION: AvatarCustomization = {
  gender: 'male',
  skinTone: '#f7cbb0',
  hairColor: '#2a1d17',
  hoodieColor: '#263550',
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
  { label: 'Espresso', color: '#2a1d17' },
  { label: 'Jet Black', color: '#141318' },
  { label: 'Chestnut', color: '#5b3424' },
  { label: 'Honey', color: '#a87c45' },
  { label: 'Auburn', color: '#7c2d1f' },
];

const HOODIE_SWATCHES = [
  { label: 'Studio Slate', color: '#263550' },
  { label: 'Cobalt', color: '#1e3a8a' },
  { label: 'Violet', color: '#4c1d95' },
  { label: 'Forest', color: '#14532d' },
  { label: 'Crimson', color: '#7f1d1d' },
];

const ALPHABET_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const NUMBER_DIGITS = '0123456789'.split('');
const ALL_WORD_GESTURES: Array<{ id: string; label: string; durationMs: number }> = [
  { id: 'HELLO', label: 'HELLO', durationMs: 900 },
  { id: 'GOODBYE', label: 'GOODBYE', durationMs: 950 },
  { id: 'THANK_YOU', label: 'THANK-YOU', durationMs: 950 },
  { id: 'PLEASE', label: 'PLEASE', durationMs: 950 },
  { id: 'SORRY', label: 'SORRY', durationMs: 950 },
  { id: 'YES', label: 'YES', durationMs: 850 },
  { id: 'NO', label: 'NO', durationMs: 850 },
  { id: 'HELP', label: 'HELP', durationMs: 1000 },
  { id: 'GOOD', label: 'GOOD', durationMs: 900 },
  { id: 'BAD', label: 'BAD', durationMs: 900 },
  { id: 'HAPPY', label: 'HAPPY', durationMs: 950 },
  { id: 'SAD', label: 'SAD', durationMs: 950 },
  { id: 'ANGRY', label: 'ANGRY', durationMs: 900 },
  { id: 'SURPRISED', label: 'SURPRISED', durationMs: 900 },
  { id: 'EXCITED', label: 'EXCITED', durationMs: 950 },
  { id: 'WANT', label: 'WANT', durationMs: 900 },
  { id: 'NEED', label: 'NEED', durationMs: 900 },
  { id: 'MORE', label: 'MORE', durationMs: 900 },
  { id: 'STOP', label: 'STOP', durationMs: 900 },
  { id: 'FINISHED', label: 'FINISHED', durationMs: 900 },
  { id: 'FAMILY', label: 'FAMILY', durationMs: 950 },
  { id: 'SCHOOL', label: 'SCHOOL', durationMs: 900 },
  { id: 'LEARN', label: 'LEARN', durationMs: 950 },
  { id: 'UNDERSTAND', label: 'UNDERSTAND', durationMs: 900 },
  { id: 'SIGN', label: 'SIGN', durationMs: 1000 },
  { id: 'NAME', label: 'NAME', durationMs: 900 },
  { id: 'FRIEND', label: 'FRIEND', durationMs: 1000 },
  { id: 'WHAT', label: 'WHAT', durationMs: 850 },
  { id: 'WHERE', label: 'WHERE', durationMs: 850 },
  { id: 'WHO', label: 'WHO', durationMs: 850 },
  { id: 'WHEN', label: 'WHEN', durationMs: 900 },
  { id: 'WHY', label: 'WHY', durationMs: 900 },
  { id: 'HOW', label: 'HOW', durationMs: 950 },
  { id: 'YOU', label: 'YOU', durationMs: 700 },
  { id: 'ME', label: 'ME', durationMs: 700 },
  { id: 'WE', label: 'WE', durationMs: 800 },
  { id: 'WATER', label: 'WATER', durationMs: 850 },
  { id: 'DRINK', label: 'DRINK', durationMs: 850 },
  { id: 'EAT', label: 'EAT', durationMs: 850 },
  { id: 'HOME', label: 'HOME', durationMs: 900 },
  { id: 'WORK', label: 'WORK', durationMs: 900 },
  { id: 'QUESTION', label: 'QUESTION', durationMs: 900 },
  { id: 'LOVE', label: 'LOVE', durationMs: 1000 },
  { id: 'I_LOVE_YOU', label: 'I-LOVE-YOU', durationMs: 950 },
];

const QUICK_ASL_PREVIEWS: Array<{ label: string; subtitle: string; plan: AslPlan }> = [
  {
    label: 'Hello',
    subtitle: 'Hello! Nice to meet you.',
    plan: {
      coverage: 'full',
      asl_structure: 'Polite Greeting',
      glosses: [{ id: 'HELLO', label: 'HELLO', kind: 'sign', durationMs: 950 }],
    },
  },
  {
    label: 'Thank You',
    subtitle: 'Thank you very much!',
    plan: {
      coverage: 'full',
      asl_structure: 'Polite Gratitude',
      glosses: [{ id: 'THANK_YOU', label: 'THANK-YOU', kind: 'sign', durationMs: 950 }],
    },
  },
  {
    label: 'Please',
    subtitle: 'Please tell me more.',
    plan: {
      coverage: 'full',
      asl_structure: 'Polite Request',
      glosses: [{ id: 'PLEASE', label: 'PLEASE', kind: 'sign', durationMs: 950 }],
    },
  },
  {
    label: 'Help Me',
    subtitle: 'Please help me.',
    plan: {
      coverage: 'full',
      asl_structure: 'Two-Hand HELP + ME',
      glosses: [
        { id: 'HELP', label: 'HELP', kind: 'sign', durationMs: 1000 },
        { id: 'ME', label: 'ME', kind: 'sign', durationMs: 650 },
      ],
    },
  },
  {
    label: 'I Love You',
    subtitle: 'I love you!',
    plan: {
      coverage: 'full',
      asl_structure: 'ILY Expression',
      glosses: [{ id: 'I_LOVE_YOU', label: 'I-LOVE-YOU', kind: 'sign', durationMs: 1000 }],
    },
  },
  {
    label: 'Yes',
    subtitle: 'Yes, I understand.',
    plan: {
      coverage: 'full',
      asl_structure: 'Affirmative Head Nod',
      glosses: [{ id: 'YES', label: 'YES', kind: 'sign', durationMs: 850 }],
    },
  },
  {
    label: 'No',
    subtitle: 'No, thank you.',
    plan: {
      coverage: 'full',
      asl_structure: 'Negative Head Shake',
      glosses: [{ id: 'NO', label: 'NO', kind: 'sign', durationMs: 850 }],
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
  const [inferredExpr, setInferredExpr] = useState<FacialExpressionName>('neutral');
  const [selectedExpr, setSelectedExpr] = useState<FacialExpressionName | 'auto'>('auto');
  const [cameraPreset, setCameraPreset] = useState<AvatarCameraPreset>('upper');
  const [resetSignal, setResetSignal] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAlphabet, setShowAlphabet] = useState(false);
  const [showAllWords, setShowAllWords] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [mirrorCameraHands, setMirrorCameraHands] = useState(false);
  const [externalMixamoClip, setExternalMixamoClip] = useState<THREE.AnimationClip | null>(null);
  const [mixamoLabel, setMixamoLabel] = useState<string | null>(null);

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
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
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

  const handleStopAndReset = (resetView = false) => {
    if (isPlaying) onTogglePlay();
    setActiveTokenIndex(-1);
    setActiveSubLabel(null);
    if (resetView) {
      setCameraPreset('upper');
      setSelectedExpr('auto');
      setMirrorCameraHands(false);
      setExternalMixamoClip(null);
      setMixamoLabel(null);
      setResetSignal((n) => n + 1);
      onPlaybackFinished();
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
      () => setMixamoLabel('Invalid GLB file'),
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
          <h2 className="text-base font-semibold">{characterName} — SignAI 3D ASL Companion</h2>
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
                        : 'border border-slate-200 bg-white text-slate-700'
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
                        : 'border border-slate-200 bg-white text-slate-700'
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
                    activeCustomization.skinTone === s.color ? 'scale-110 border-blue-500' : 'border-white/70'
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
                    activeCustomization.hairColor === s.color ? 'scale-110 border-blue-500' : 'border-white/70'
                  }`}
                  style={{ backgroundColor: s.color }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium">Jacket:</span>
              {HOODIE_SWATCHES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  title={s.label}
                  aria-label={`Hoodie color ${s.label}`}
                  onClick={() => updateCustomization({ hoodieColor: s.color })}
                  className={`h-5 w-5 rounded-full border-2 ${
                    activeCustomization.hoodieColor === s.color ? 'scale-110 border-blue-500' : 'border-white/70'
                  }`}
                  style={{ backgroundColor: s.color }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/40 pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
              <Sparkles className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
              Quaternion SLERP · Morph Blendshapes · Mixamo Compatible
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

      <AvatarScene
        customization={activeCustomization}
        glosses={glosses}
        isPlaying={isPlaying}
        playbackRunId={playbackRunId}
        speed={speed}
        cameraPreset={cameraPreset}
        resetSignal={resetSignal}
        mirrorCameraHands={mirrorCameraHands}
        overrideExpression={selectedExpr === 'auto' ? undefined : selectedExpr}
        externalMixamoClip={externalMixamoClip}
        latestSubtitle={latestSubtitle}
        activeSubLabel={activeSubLabel}
        onActiveChange={(idx, sub, expr) => {
          setActiveTokenIndex(idx);
          setActiveSubLabel(sub);
          setInferredExpr(expr);
        }}
        onFinished={onPlaybackFinished}
      />

      <GestureTimeline
        plan={latestPlan}
        activeTokenIndex={activeTokenIndex}
        activeSubLabel={activeSubLabel}
        onReplayToken={onPreviewPlan}
        highContrast={highContrast}
      />

      <FacialExpressions
        activeExpression={selectedExpr}
        currentInferredExpression={inferredExpr}
        onSelect={setSelectedExpr}
        highContrast={highContrast}
      />

      <AvatarControls
        isPlaying={isPlaying}
        speed={speed}
        isFullscreen={isFullscreen}
        cameraPreset={cameraPreset}
        onCameraPresetChange={setCameraPreset}
        onTogglePlay={onTogglePlay}
        onStop={() => handleStopAndReset(false)}
        onReplay={onReplay}
        onResetAvatar={() => handleStopAndReset(true)}
        onSpeedChange={onSpeedChange}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        disabled={glosses.length === 0}
        highContrast={highContrast}
      />

      {/* Quick ASL Preview Bar + Show All Gestures + Words / Numbers / A-Z Explorer */}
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
          onClick={() =>
            onPreviewPlan(
              {
                coverage: 'full',
                asl_structure: 'Complete ASL Vocabulary + 0–9 + A–Z Showcase',
                note: `Demonstrating all ${ALL_WORD_GESTURES.length} ASL words, 0–9 numbers, and A–Z alphabet`,
                glosses: [
                  ...ALL_WORD_GESTURES.map((g) => ({
                    id: g.id,
                    label: g.label,
                    kind: 'sign' as const,
                    durationMs: g.durationMs,
                  })),
                  {
                    id: 'FS:0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
                    label: 'FS:0–9 & A–Z',
                    kind: 'fingerspell' as const,
                    durationMs: 36 * 650,
                  },
                ],
              },
              `Showing all ${ALL_WORD_GESTURES.length} words, 0–9 numbers & A–Z alphabet.`,
            )
          }
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Show All Gestures
        </button>

        <button
          type="button"
          aria-expanded={showAllWords}
          onClick={() => setShowAllWords((prev) => !prev)}
          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
            showAllWords
              ? 'border-blue-600 bg-blue-600 text-white'
              : highContrast
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {showAllWords ? 'Hide Words' : `All Words (${ALL_WORD_GESTURES.length})`}
        </button>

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
          {showAlphabet ? 'Hide A–Z & 0–9' : 'A–Z & 0–9'}
        </button>
      </div>

      {showAllWords && (
        <div
          role="group"
          aria-label="All ASL word gestures"
          className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6"
        >
          {ALL_WORD_GESTURES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() =>
                onPreviewPlan(
                  {
                    coverage: 'full',
                    asl_structure: 'Single ASL Vocabulary Sign',
                    glosses: [{ id: g.id, label: g.label, kind: 'sign', durationMs: g.durationMs }],
                  },
                  `Signing ${g.label.replace(/-/g, ' ').toLowerCase()}`,
                )
              }
              className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${
                highContrast
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-blue-600'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-500 hover:bg-blue-50'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}

      {showAlphabet && (
        <div
          role="group"
          aria-label="ASL Alphabet A to Z and Numbers 0 to 9 explorer"
          className="mt-2.5 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium opacity-75">Numbers (0–9) &amp; Letters (A–Z):</span>
            <button
              type="button"
              onClick={() =>
                onPreviewPlan(
                  {
                    coverage: 'full',
                    asl_structure: 'Complete ASL A–Z Fingerspelling',
                    glosses: [
                      {
                        id: 'FS:ABCDEFGHIJKLMNOPQRSTUVWXYZ',
                        label: 'FS:A–Z',
                        kind: 'fingerspell',
                        durationMs: 26 * 700,
                      },
                    ],
                  },
                  'Signing the complete A to Z alphabet.',
                )
              }
              className="rounded-md bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-700"
            >
              Play All A–Z
            </button>
          </div>

          <div className="grid grid-cols-10 gap-1">
            {NUMBER_DIGITS.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() =>
                  onPreviewPlan(
                    {
                      coverage: 'full',
                      asl_structure: `ASL Number ${digit}`,
                      glosses: [
                        {
                          id: `NUMBER_${digit}`,
                          label: `Number ${digit}`,
                          kind: 'fingerspell',
                          durationMs: 900,
                        },
                      ],
                    },
                    `ASL Number: ${digit}`,
                  )
                }
                className={`rounded-md border py-1 text-xs font-bold transition ${
                  highContrast
                    ? 'border-slate-700 bg-slate-800 text-cyan-200 hover:bg-blue-600'
                    : 'border-cyan-200 bg-cyan-50 text-cyan-900 hover:border-cyan-500 hover:bg-cyan-100'
                }`}
              >
                {digit}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-9 gap-1 sm:grid-cols-13">
            {ALPHABET_LETTERS.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() =>
                  onPreviewPlan(
                    {
                      coverage: 'full',
                      asl_structure: `ASL Alphabet ${letter}`,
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
        </div>
      )}
    </section>
  );
}
