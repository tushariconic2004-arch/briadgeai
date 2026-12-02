import type { AslGlossToken, AslPlan } from '../types/signai';
import {
  ALPHABET_ANIMATIONS,
  IDLE_POSE,
  NUMBER_ANIMATIONS,
  VOCAB_ANIMATIONS,
  type FingerJoints,
  type FullAvatarPose,
  type HandJointPose,
  type SignKeyframeStep,
  type ThumbJoints,
  type Vec3Tuple,
} from './aslPoses';

export { IDLE_POSE, type FacialExpressionName, type FullAvatarPose } from './aslPoses';

function lookupGlyphSteps(ch: string): SignKeyframeStep[] | undefined {
  return ALPHABET_ANIMATIONS[ch] ?? NUMBER_ANIMATIONS[ch];
}

function lookupTokenSteps(tokenId: string): SignKeyframeStep[] | undefined {
  if (tokenId.startsWith('LETTER_')) {
    return lookupGlyphSteps(tokenId.replace('LETTER_', '').toUpperCase());
  }
  if (tokenId.startsWith('NUMBER_')) {
    return NUMBER_ANIMATIONS[tokenId.replace('NUMBER_', '')];
  }
  return VOCAB_ANIMATIONS[tokenId] ?? lookupGlyphSteps(tokenId);
}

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

/**
 * C2-continuous quintic smootherstep (zero velocity and zero acceleration snaps at keyframes).
 */
function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export function mergePose(partial?: Partial<FullAvatarPose>): FullAvatarPose {
  return {
    ...IDLE_POSE,
    ...partial,
  };
}

export function lerpPose(a: FullAvatarPose, b: FullAvatarPose, alpha: number): FullAvatarPose {
  const t = smootherstep(alpha);
  return {
    chestPosY: lerp(a.chestPosY, b.chestPosY, t),
    headRot: lerpVec3(a.headRot, b.headRot, t),
    browOffset: lerp(a.browOffset, b.browOffset, t),
    browTilt: lerp(a.browTilt, b.browTilt, t),
    smile: lerp(a.smile, b.smile, t),
    expression: t < 0.5 ? (a.expression ?? 'neutral') : (b.expression ?? 'neutral'),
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

function isMultiGlyphToken(token: AslGlossToken): boolean {
  return (
    (token.kind === 'fingerspell' || token.id.startsWith('FS:')) &&
    !token.id.startsWith('LETTER_') &&
    !token.id.startsWith('NUMBER_')
  );
}

function extractGlyphs(token: AslGlossToken): string {
  return token.id.replace(/^FS:/, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'A';
}

function getTokenStartPose(token: AslGlossToken): FullAvatarPose {
  if (isMultiGlyphToken(token)) {
    const first = extractGlyphs(token)[0];
    const steps = lookupGlyphSteps(first);
    return steps?.length ? mergePose(steps[0].pose) : IDLE_POSE;
  }
  const steps = lookupTokenSteps(token.id);
  return steps?.length ? mergePose(steps[0].pose) : IDLE_POSE;
}

function getTokenEndPose(token: AslGlossToken): FullAvatarPose {
  if (isMultiGlyphToken(token)) {
    const glyphs = extractGlyphs(token);
    const last = glyphs[glyphs.length - 1];
    const steps = lookupGlyphSteps(last);
    return steps?.length ? mergePose(steps[steps.length - 1].pose) : IDLE_POSE;
  }
  const steps = lookupTokenSteps(token.id);
  return steps?.length ? mergePose(steps[steps.length - 1].pose) : IDLE_POSE;
}

/**
 * Shared boundary waypoint between token i-1 and token i so entryPose(i) === exitPose(i-1),
 * guaranteeing C1-continuous motion across consecutive signs with zero sudden jumps.
 */
function getSharedBoundaryPose(glosses: AslGlossToken[], boundaryIdx: number): FullAvatarPose {
  if (boundaryIdx <= 0 || boundaryIdx >= glosses.length) {
    return IDLE_POSE;
  }
  const prevEnd = getTokenEndPose(glosses[boundaryIdx - 1]);
  const nextStart = getTokenStartPose(glosses[boundaryIdx]);
  return lerpPose(prevEnd, nextStart, 0.5);
}

export interface TimelineSample {
  pose: FullAvatarPose;
  activeIndex: number;
  activeToken: AslGlossToken | null;
  activeSubLabel: string | null;
  finished: boolean;
}

/**
 * Evaluates C1-continuous co-articulated ASL animation across a gloss sequence.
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
      const entryPose = getSharedBoundaryPose(glosses, i);
      const exitPose = getSharedBoundaryPose(glosses, i + 1);

      if (isMultiGlyphToken(token)) {
        const word = extractGlyphs(token);
        const count = word.length;
        const idx = Math.min(count - 1, Math.floor(localT * count));
        const glyph = word[idx];
        const segT = (localT * count) % 1;
        const glyphSteps = lookupGlyphSteps(glyph) ?? ALPHABET_ANIMATIONS.A;

        // Shared continuous midpoints between adjacent fingerspelled glyphs
        const segEntry =
          idx === 0
            ? entryPose
            : lerpPose(
                mergePose((lookupGlyphSteps(word[idx - 1]) ?? ALPHABET_ANIMATIONS.A).slice(-1)[0]?.pose),
                mergePose(glyphSteps[0]?.pose),
                0.5,
              );
        const segExit =
          idx === count - 1
            ? exitPose
            : lerpPose(
                mergePose(glyphSteps[glyphSteps.length - 1]?.pose),
                mergePose((lookupGlyphSteps(word[idx + 1]) ?? ALPHABET_ANIMATIONS.A)[0]?.pose),
                0.5,
              );

        const pose = evaluateSteps(glyphSteps, segT, segEntry, segExit);

        return {
          pose,
          activeIndex: i,
          activeToken: token,
          activeSubLabel: `${token.label} (${glyph})`,
          finished: false,
        };
      }

      const steps = lookupTokenSteps(token.id) ?? [];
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
