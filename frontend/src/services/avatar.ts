import type { AslGlossToken, AslPlan } from '../types/signai';
import {
  ALPHABET_ANIMATIONS,
  IDLE_POSE,
  VOCAB_ANIMATIONS,
  type FingerJoints,
  type FullAvatarPose,
  type HandJointPose,
  type SignKeyframeStep,
  type ThumbJoints,
  type Vec3Tuple,
} from './aslPoses';

export { IDLE_POSE, type FullAvatarPose } from './aslPoses';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerpTuple4(a: FingerJoints, b: FingerJoints, t: number): FingerJoints {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
}

function lerpTuple3(a: ThumbJoints, b: ThumbJoints, t: number): ThumbJoints {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerpHand(a: HandJointPose, b: HandJointPose, t: number): HandJointPose {
  return {
    thumb: lerpTuple3(a.thumb, b.thumb, t),
    index: lerpTuple4(a.index, b.index, t),
    middle: lerpTuple4(a.middle, b.middle, t),
    ring: lerpTuple4(a.ring, b.ring, t),
    pinky: lerpTuple4(a.pinky, b.pinky, t),
  };
}

function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export function mergePose(partial?: Partial<FullAvatarPose>): FullAvatarPose {
  return {
    ...IDLE_POSE,
    ...partial,
  };
}

export function lerpPose(a: FullAvatarPose, b: FullAvatarPose, alpha: number): FullAvatarPose {
  const t = smoothstep(alpha);
  return {
    chestPosY: lerp(a.chestPosY, b.chestPosY, t),
    headRot: lerpVec3(a.headRot, b.headRot, t),
    browOffset: lerp(a.browOffset, b.browOffset, t),
    browTilt: lerp(a.browTilt, b.browTilt, t),
    smile: lerp(a.smile, b.smile, t),
    rShoulderRot: lerpVec3(a.rShoulderRot, b.rShoulderRot, t),
    rUpperArmRot: lerpVec3(a.rUpperArmRot, b.rUpperArmRot, t),
    rForearmRot: lerpVec3(a.rForearmRot, b.rForearmRot, t),
    rHandRot: lerpVec3(a.rHandRot, b.rHandRot, t),
    rHand: lerpHand(a.rHand, b.rHand, t),
    lShoulderRot: lerpVec3(a.lShoulderRot, b.lShoulderRot, t),
    lUpperArmRot: lerpVec3(a.lUpperArmRot, b.lUpperArmRot, t),
    lForearmRot: lerpVec3(a.lForearmRot, b.lForearmRot, t),
    lHandRot: lerpVec3(a.lHandRot, b.lHandRot, t),
    lHand: lerpHand(a.lHand, b.lHand, t),
  };
}

function evaluateSteps(
  steps: SignKeyframeStep[],
  localT: number,
  entryPose: FullAvatarPose,
  exitPose: FullAvatarPose,
): FullAvatarPose {
  if (steps.length === 0) {
    return lerpPose(entryPose, exitPose, localT);
  }

  const timeline: Array<{ at: number; pose: FullAvatarPose }> = [
    { at: 0, pose: entryPose },
    ...steps.map((s) => ({ at: s.at, pose: mergePose(s.pose) })),
    { at: 1, pose: exitPose },
  ];

  for (let i = 0; i < timeline.length - 1; i++) {
    const curr = timeline[i];
    const next = timeline[i + 1];
    if (localT <= next.at) {
      const span = Math.max(1e-4, next.at - curr.at);
      return lerpPose(curr.pose, next.pose, (localT - curr.at) / span);
    }
  }
  return exitPose;
}

function getTokenHoldPose(token: AslGlossToken): FullAvatarPose {
  if (token.kind === 'fingerspell' || token.id.startsWith('FS:')) {
    const letters = token.id.replace(/^FS:/, '').replace(/[^A-Za-z]/g, '').toUpperCase() || 'A';
    const last = letters[letters.length - 1];
    const steps = ALPHABET_ANIMATIONS[last];
    return steps?.length ? mergePose(steps[steps.length - 1].pose) : IDLE_POSE;
  }
  if (token.id.startsWith('LETTER_')) {
    const letter = token.id.replace('LETTER_', '').toUpperCase();
    const steps = ALPHABET_ANIMATIONS[letter];
    return steps?.length ? mergePose(steps[steps.length - 1].pose) : IDLE_POSE;
  }
  const steps = VOCAB_ANIMATIONS[token.id] ?? ALPHABET_ANIMATIONS[token.id];
  return steps?.length ? mergePose(steps[steps.length - 1].pose) : IDLE_POSE;
}

export interface TimelineSample {
  pose: FullAvatarPose;
  activeIndex: number;
  activeToken: AslGlossToken | null;
  activeSubLabel: string | null;
  finished: boolean;
}

/**
 * Evaluates natural co-articulated ASL animation across a gloss sequence.
 */
export function sampleGlossTimeline(
  glosses: AslGlossToken[],
  elapsedMs: number,
): TimelineSample {
  if (glosses.length === 0) {
    return {
      pose: IDLE_POSE,
      activeIndex: -1,
      activeToken: null,
      activeSubLabel: null,
      finished: true,
    };
  }

  let cursor = 0;
  for (let i = 0; i < glosses.length; i++) {
    const token = glosses[i];
    const dur = Math.max(token.durationMs || 850, 300);
    if (elapsedMs <= cursor + dur) {
      const localT = Math.max(0, Math.min(1, (elapsedMs - cursor) / dur));
      const entryPose = i === 0 ? IDLE_POSE : lerpPose(getTokenHoldPose(glosses[i - 1]), IDLE_POSE, 0.35);
      const isLast = i === glosses.length - 1;
      const exitPose = isLast
        ? IDLE_POSE
        : lerpPose(getTokenHoldPose(token), getTokenHoldPose(glosses[i + 1]), 0.35);

      if (token.kind === 'fingerspell' || token.id.startsWith('FS:')) {
        const word = token.id.replace(/^FS:/, '').replace(/[^A-Za-z]/g, '').toUpperCase() || 'A';
        const count = word.length;
        const idx = Math.min(count - 1, Math.floor(localT * count));
        const letter = word[idx];
        const segT = (localT * count) % 1;
        const letterSteps = ALPHABET_ANIMATIONS[letter] ?? ALPHABET_ANIMATIONS.A;
        const prevLetterPose =
          idx > 0
            ? mergePose(ALPHABET_ANIMATIONS[word[idx - 1]]?.[0]?.pose)
            : entryPose;
        const nextLetterPose =
          idx < count - 1
            ? mergePose(ALPHABET_ANIMATIONS[word[idx + 1]]?.[0]?.pose)
            : exitPose;

        const pose = evaluateSteps(
          letterSteps,
          segT,
          lerpPose(prevLetterPose, mergePose(letterSteps[0]?.pose), 0.35),
          lerpPose(mergePose(letterSteps[letterSteps.length - 1]?.pose), nextLetterPose, 0.35),
        );

        return {
          pose,
          activeIndex: i,
          activeToken: token,
          activeSubLabel: `${token.label} (${letter})`,
          finished: false,
        };
      }

      const rawId = token.id.startsWith('LETTER_') ? token.id.replace('LETTER_', '') : token.id;
      const steps = VOCAB_ANIMATIONS[rawId] ?? ALPHABET_ANIMATIONS[rawId] ?? [];
      const pose = evaluateSteps(steps, localT, entryPose, exitPose);

      return {
        pose,
        activeIndex: i,
        activeToken: token,
        activeSubLabel: token.label,
        finished: false,
      };
    }
    cursor += dur;
  }

  return {
    pose: IDLE_POSE,
    activeIndex: -1,
    activeToken: null,
    activeSubLabel: null,
    finished: true,
  };
}

export function summarizeAslPlan(plan?: AslPlan): string {
  if (!plan) {
    return 'Send a message or try a quick ASL preview below.';
  }
  if (plan.coverage === 'none' || plan.glosses.length === 0) {
    return plan.note || 'Sign output unavailable for this message — showing English text.';
  }
  if (plan.coverage === 'partial') {
    return plan.note || 'Partial ASL coverage — unsupported terms are shown in text.';
  }
  return `Validated ASL sequence (${plan.glosses.length} tokens)`;
}
