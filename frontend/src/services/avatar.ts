import type { AslGlossToken, AslPlan } from '../types/signai';

export type Vec3Tuple = [number, number, number];
export type FingerTuple = [number, number, number, number]; // [index, middle, ring, pinky] curl 0..1

export interface AvatarPose {
  headRot: Vec3Tuple;
  browOffset: number; // + raised (YN question), - furrowed (WH question)
  smile: number;
  rShoulderRot: Vec3Tuple;
  rElbowRot: Vec3Tuple;
  rWristRot: Vec3Tuple;
  rFingers: FingerTuple;
  lShoulderRot: Vec3Tuple;
  lElbowRot: Vec3Tuple;
  lWristRot: Vec3Tuple;
  lFingers: FingerTuple;
}

const OPEN_HAND: FingerTuple = [0.02, 0.02, 0.02, 0.02];
const RELAXED_HAND: FingerTuple = [0.25, 0.25, 0.25, 0.25];
const FIST_HAND: FingerTuple = [0.95, 0.95, 0.95, 0.95];
const POINT_HAND: FingerTuple = [0.04, 0.95, 0.95, 0.95];

export const IDLE_POSE: AvatarPose = {
  headRot: [0, 0, 0],
  browOffset: 0,
  smile: 0.25,
  rShoulderRot: [0.18, 0, -0.22],
  rElbowRot: [-0.45, 0, 0],
  rWristRot: [0, 0, 0],
  rFingers: RELAXED_HAND,
  lShoulderRot: [0.18, 0, 0.22],
  lElbowRot: [-0.45, 0, 0],
  lWristRot: [0, 0, 0],
  lFingers: RELAXED_HAND,
};

interface SignKeyframePair {
  peak: Partial<AvatarPose>;
  end?: Partial<AvatarPose>;
}

const SIGN_POSES: Record<string, SignKeyframePair> = {
  HELLO: {
    peak: {
      headRot: [0, -0.05, 0.04],
      smile: 0.65,
      rShoulderRot: [-0.95, 0.2, -0.65],
      rElbowRot: [-1.45, 0, -0.25],
      rWristRot: [0, 0, 0.2],
      rFingers: OPEN_HAND,
    },
    end: {
      headRot: [0, 0, 0],
      smile: 0.5,
      rShoulderRot: [-0.85, 0.35, -0.85],
      rElbowRot: [-0.95, 0, -0.35],
      rWristRot: [0, 0, 0.35],
      rFingers: OPEN_HAND,
    },
  },
  THANK_YOU: {
    peak: {
      smile: 0.6,
      rShoulderRot: [-0.85, 0.15, -0.2],
      rElbowRot: [-1.75, 0, 0.2],
      rWristRot: [0.25, 0, 0],
      rFingers: OPEN_HAND,
    },
    end: {
      smile: 0.5,
      rShoulderRot: [-0.55, 0.05, -0.15],
      rElbowRot: [-0.65, 0, 0.1],
      rWristRot: [0.45, 0, 0],
      rFingers: OPEN_HAND,
    },
  },
  PLEASE: {
    peak: {
      smile: 0.45,
      rShoulderRot: [-0.55, 0.45, -0.12],
      rElbowRot: [-1.5, 0, 0.45],
      rWristRot: [0.1, 0.2, 0],
      rFingers: OPEN_HAND,
    },
    end: {
      rShoulderRot: [-0.45, 0.55, -0.05],
      rElbowRot: [-1.35, 0, 0.55],
      rFingers: OPEN_HAND,
    },
  },
  YES: {
    peak: {
      headRot: [0.15, 0, 0],
      smile: 0.45,
      rShoulderRot: [-0.7, 0.1, -0.25],
      rElbowRot: [-1.2, 0, 0],
      rWristRot: [0.35, 0, 0],
      rFingers: FIST_HAND,
    },
    end: {
      headRot: [-0.04, 0, 0],
      rShoulderRot: [-0.7, 0.1, -0.25],
      rElbowRot: [-1.2, 0, 0],
      rWristRot: [-0.35, 0, 0],
      rFingers: FIST_HAND,
    },
  },
  NO: {
    peak: {
      headRot: [0, 0.22, 0],
      smile: 0.05,
      rShoulderRot: [-0.75, 0.15, -0.3],
      rElbowRot: [-1.1, 0, 0],
      rWristRot: [0.1, 0, -0.15],
      rFingers: [0.3, 0.3, 0.95, 0.95],
    },
    end: {
      headRot: [0, -0.22, 0],
      rShoulderRot: [-0.75, 0.15, -0.3],
      rElbowRot: [-1.1, 0, 0],
      rWristRot: [0.1, 0, -0.15],
      rFingers: [0.6, 0.6, 0.95, 0.95],
    },
  },
  HELP: {
    peak: {
      rShoulderRot: [-0.55, 0.25, -0.15],
      rElbowRot: [-1.25, 0, 0.25],
      rFingers: FIST_HAND,
      lShoulderRot: [-0.55, -0.25, 0.15],
      lElbowRot: [-1.25, 0, -0.25],
      lFingers: OPEN_HAND,
    },
    end: {
      rShoulderRot: [-0.85, 0.25, -0.15],
      rElbowRot: [-1.25, 0, 0.25],
      rFingers: FIST_HAND,
      lShoulderRot: [-0.85, -0.25, 0.15],
      lElbowRot: [-1.25, 0, -0.25],
      lFingers: OPEN_HAND,
    },
  },
  SORRY: {
    peak: {
      headRot: [0.08, 0, 0.06],
      smile: 0.1,
      rShoulderRot: [-0.55, 0.45, -0.12],
      rElbowRot: [-1.5, 0, 0.45],
      rFingers: FIST_HAND,
    },
    end: {
      headRot: [0.08, 0, -0.04],
      rShoulderRot: [-0.45, 0.55, -0.05],
      rElbowRot: [-1.35, 0, 0.55],
      rFingers: FIST_HAND,
    },
  },
  GOOD: {
    peak: {
      smile: 0.6,
      rShoulderRot: [-0.85, 0.15, -0.2],
      rElbowRot: [-1.75, 0, 0.2],
      rFingers: OPEN_HAND,
      lShoulderRot: [-0.55, -0.25, 0.15],
      lElbowRot: [-1.15, 0, -0.2],
      lFingers: OPEN_HAND,
    },
    end: {
      smile: 0.55,
      rShoulderRot: [-0.55, 0.15, -0.15],
      rElbowRot: [-1.0, 0, 0.25],
      rFingers: OPEN_HAND,
      lShoulderRot: [-0.55, -0.25, 0.15],
      lElbowRot: [-1.15, 0, -0.2],
      lFingers: OPEN_HAND,
    },
  },
  LEARN: {
    peak: {
      rShoulderRot: [-0.5, 0.2, -0.2],
      rElbowRot: [-1.15, 0, 0.15],
      rFingers: OPEN_HAND,
      lShoulderRot: [-0.5, -0.2, 0.2],
      lElbowRot: [-1.15, 0, -0.2],
      lFingers: OPEN_HAND,
    },
    end: {
      rShoulderRot: [-1.05, 0.2, -0.25],
      rElbowRot: [-1.65, 0, 0.2],
      rFingers: [0.65, 0.65, 0.65, 0.65],
      lShoulderRot: [-0.5, -0.2, 0.2],
      lElbowRot: [-1.15, 0, -0.2],
      lFingers: OPEN_HAND,
    },
  },
  SIGN: {
    peak: {
      rShoulderRot: [-0.7, 0.15, -0.25],
      rElbowRot: [-1.2, 0, 0.1],
      rFingers: POINT_HAND,
      lShoulderRot: [-0.7, -0.15, 0.25],
      lElbowRot: [-1.2, 0, -0.1],
      lFingers: POINT_HAND,
    },
    end: {
      rShoulderRot: [-0.85, 0.2, -0.2],
      rElbowRot: [-1.0, 0, 0.15],
      rFingers: POINT_HAND,
      lShoulderRot: [-0.55, -0.2, 0.2],
      lElbowRot: [-1.35, 0, -0.15],
      lFingers: POINT_HAND,
    },
  },
  WHAT: {
    peak: {
      browOffset: -0.03,
      headRot: [0.08, 0, 0.06],
      rShoulderRot: [-0.5, 0, -0.5],
      rElbowRot: [-1.15, 0, 0],
      rWristRot: [0, 0.5, 0],
      rFingers: OPEN_HAND,
      lShoulderRot: [-0.5, 0, 0.5],
      lElbowRot: [-1.15, 0, 0],
      lWristRot: [0, -0.5, 0],
      lFingers: OPEN_HAND,
    },
  },
  HOW: {
    peak: {
      browOffset: -0.03,
      headRot: [0.08, 0, 0],
      rShoulderRot: [-0.6, 0.2, -0.2],
      rElbowRot: [-1.3, 0, 0.2],
      rFingers: [0.45, 0.45, 0.45, 0.45],
      lShoulderRot: [-0.6, -0.2, 0.2],
      lElbowRot: [-1.3, 0, -0.2],
      lFingers: [0.45, 0.45, 0.45, 0.45],
    },
    end: {
      browOffset: -0.03,
      rShoulderRot: [-0.55, 0.1, -0.35],
      rElbowRot: [-1.05, 0, 0],
      rFingers: OPEN_HAND,
      lShoulderRot: [-0.55, -0.1, 0.35],
      lElbowRot: [-1.05, 0, 0],
      lFingers: OPEN_HAND,
    },
  },
  WHERE: {
    peak: {
      browOffset: -0.03,
      rShoulderRot: [-0.85, 0.1, -0.45],
      rElbowRot: [-1.25, 0, 0.15],
      rFingers: POINT_HAND,
    },
    end: {
      browOffset: -0.03,
      rShoulderRot: [-0.85, 0.1, -0.65],
      rElbowRot: [-1.25, 0, -0.15],
      rFingers: POINT_HAND,
    },
  },
  YOU: {
    peak: {
      rShoulderRot: [-0.75, 0.05, -0.1],
      rElbowRot: [-0.65, 0, 0],
      rFingers: POINT_HAND,
    },
  },
  ME: {
    peak: {
      rShoulderRot: [-0.6, 0.35, -0.1],
      rElbowRot: [-1.65, 0, 0.4],
      rFingers: POINT_HAND,
    },
  },
  NMM_WH_Q: {
    peak: {
      browOffset: -0.035,
      headRot: [0.1, 0, 0.08],
    },
  },
  NMM_YN_Q: {
    peak: {
      browOffset: 0.035,
      headRot: [0.12, 0, 0],
    },
  },
};

const FINGERSPELL_HANDSHAPES: Record<string, FingerTuple> = {
  A: [0.95, 0.95, 0.95, 0.95],
  B: [0.02, 0.02, 0.02, 0.02],
  C: [0.45, 0.45, 0.45, 0.45],
  D: [0.02, 0.95, 0.95, 0.95],
  E: [0.75, 0.75, 0.75, 0.75],
  F: [0.65, 0.02, 0.02, 0.02],
  G: [0.05, 0.95, 0.95, 0.95],
  H: [0.05, 0.05, 0.95, 0.95],
  I: [0.95, 0.95, 0.95, 0.02],
  J: [0.95, 0.95, 0.95, 0.02],
  K: [0.02, 0.15, 0.95, 0.95],
  L: [0.02, 0.95, 0.95, 0.95],
  M: [0.85, 0.85, 0.85, 0.95],
  N: [0.85, 0.85, 0.95, 0.95],
  O: [0.55, 0.55, 0.55, 0.55],
  P: [0.05, 0.25, 0.95, 0.95],
  Q: [0.1, 0.95, 0.95, 0.95],
  R: [0.04, 0.08, 0.95, 0.95],
  S: [0.98, 0.98, 0.98, 0.98],
  T: [0.7, 0.95, 0.95, 0.95],
  U: [0.02, 0.02, 0.95, 0.95],
  V: [0.02, 0.02, 0.95, 0.95],
  W: [0.02, 0.02, 0.02, 0.95],
  X: [0.45, 0.95, 0.95, 0.95],
  Y: [0.95, 0.95, 0.95, 0.02],
  Z: [0.02, 0.95, 0.95, 0.95],
};

function mergePose(partial?: Partial<AvatarPose>): AvatarPose {
  return {
    ...IDLE_POSE,
    ...partial,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerpFingers(a: FingerTuple, b: FingerTuple, t: number): FingerTuple {
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
    lerp(a[3], b[3], t),
  ];
}

function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export function lerpPose(a: AvatarPose, b: AvatarPose, alpha: number): AvatarPose {
  const t = smoothstep(alpha);
  return {
    headRot: lerpVec3(a.headRot, b.headRot, t),
    browOffset: lerp(a.browOffset, b.browOffset, t),
    smile: lerp(a.smile, b.smile, t),
    rShoulderRot: lerpVec3(a.rShoulderRot, b.rShoulderRot, t),
    rElbowRot: lerpVec3(a.rElbowRot, b.rElbowRot, t),
    rWristRot: lerpVec3(a.rWristRot, b.rWristRot, t),
    rFingers: lerpFingers(a.rFingers, b.rFingers, t),
    lShoulderRot: lerpVec3(a.lShoulderRot, b.lShoulderRot, t),
    lElbowRot: lerpVec3(a.lElbowRot, b.lElbowRot, t),
    lWristRot: lerpVec3(a.lWristRot, b.lWristRot, t),
    lFingers: lerpFingers(a.lFingers, b.lFingers, t),
  };
}

function buildFingerspellPose(letter: string, letterIndex: number): AvatarPose {
  const shape = FINGERSPELL_HANDSHAPES[letter.toUpperCase()] ?? RELAXED_HAND;
  return mergePose({
    rShoulderRot: [-0.72, 0.08, -0.34 - (letterIndex % 2) * 0.03],
    rElbowRot: [-1.35, 0, 0.06],
    rWristRot: [0.05, 0, 0],
    rFingers: shape,
  });
}

export interface TimelineSample {
  pose: AvatarPose;
  activeIndex: number;
  activeToken: AslGlossToken | null;
  activeSubLabel: string | null;
  finished: boolean;
}

/**
 * Evaluates the blended avatar pose and active gloss caption for a given elapsed time.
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
      const localMs = elapsedMs - cursor;
      const localT = localMs / dur;

      if (token.kind === 'fingerspell' || token.id.startsWith('FS:')) {
        const word = token.id.replace(/^FS:/, '').replace(/[^A-Za-z]/g, '') || 'A';
        const letterCount = word.length;
        const idx = Math.min(letterCount - 1, Math.floor(localT * letterCount));
        const letter = word[idx];
        const target = buildFingerspellPose(letter, idx);
        const prev = idx > 0 ? buildFingerspellPose(word[idx - 1], idx - 1) : IDLE_POSE;
        const segmentT = (localT * letterCount) % 1;
        const pose =
          localT > 0.9
            ? lerpPose(target, IDLE_POSE, (localT - 0.9) / 0.1)
            : lerpPose(prev, target, Math.min(1, segmentT / 0.45));

        return {
          pose,
          activeIndex: i,
          activeToken: token,
          activeSubLabel: `${token.label} (${letter})`,
          finished: false,
        };
      }

      const keyframe = SIGN_POSES[token.id];
      const peakPose = mergePose(keyframe?.peak);
      const endPose = mergePose(keyframe?.end ?? keyframe?.peak);

      let pose: AvatarPose;
      if (localT < 0.3) {
        pose = lerpPose(IDLE_POSE, peakPose, localT / 0.3);
      } else if (localT < 0.72) {
        pose = lerpPose(peakPose, endPose, (localT - 0.3) / 0.42);
      } else {
        pose = lerpPose(endPose, IDLE_POSE, (localT - 0.72) / 0.28);
      }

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
    return 'Send a message to see validated starter ASL sign playback.';
  }
  if (plan.coverage === 'none' || plan.glosses.length === 0) {
    return plan.note || 'Sign output unavailable for this message — showing English text.';
  }
  if (plan.coverage === 'partial') {
    return plan.note || 'Partial ASL coverage — unsupported terms are shown in text.';
  }
  return `Validated ASL sequence (${plan.glosses.length} tokens)`;
}
