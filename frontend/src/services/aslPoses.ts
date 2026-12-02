export type Vec3Tuple = [number, number, number];
// [splayZ, mcpX, pipX, dipX]
export type FingerJoints = [number, number, number, number];
// [abductZ, mcpX, ipX]
export type ThumbJoints = [number, number, number];

export type FacialExpressionName =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'confused'
  | 'questioning'
  | 'excited'
  | 'serious';

export interface HandJointPose {
  thumb: ThumbJoints;
  index: FingerJoints;
  middle: FingerJoints;
  ring: FingerJoints;
  pinky: FingerJoints;
}

export interface FullAvatarPose {
  chestPosY: number;
  headRot: Vec3Tuple;
  browOffset: number; // + raised (YN_Q), - furrowed (WH_Q)
  browTilt: number;
  smile: number;
  expression?: FacialExpressionName;
  rShoulderRot: Vec3Tuple;
  rUpperArmRot: Vec3Tuple;
  rForearmRot: Vec3Tuple;
  rHandRot: Vec3Tuple;
  rHand: HandJointPose;
  lShoulderRot: Vec3Tuple;
  lUpperArmRot: Vec3Tuple;
  lForearmRot: Vec3Tuple;
  lHandRot: Vec3Tuple;
  lHand: HandJointPose;
}

const F_EXT: FingerJoints = [0, 0.04, 0.04, 0.03];
const F_RELAX: FingerJoints = [0, 0.25, 0.35, 0.25];
const F_CURVE: FingerJoints = [0, 0.55, 0.72, 0.55];
const F_CLAW: FingerJoints = [0, 0.75, 1.15, 0.95];
const F_FIST: FingerJoints = [0, 1.38, 1.45, 1.25];

export const RELAXED_HAND: HandJointPose = {
  thumb: [-0.25, 0.2, 0.15],
  index: F_RELAX,
  middle: F_RELAX,
  ring: F_RELAX,
  pinky: F_RELAX,
};

export const OPEN_FLAT_HAND: HandJointPose = {
  thumb: [-0.35, 0.05, 0.05],
  index: [0.02, 0.03, 0.03, 0.02],
  middle: [0, 0.03, 0.03, 0.02],
  ring: [-0.02, 0.03, 0.03, 0.02],
  pinky: [-0.04, 0.04, 0.04, 0.02],
};

export const OPEN_SPREAD_HAND: HandJointPose = {
  thumb: [-0.82, 0.05, 0.05],
  index: [-0.2, 0.03, 0.03, 0.02],
  middle: [-0.04, 0.03, 0.03, 0.02],
  ring: [0.08, 0.03, 0.03, 0.02],
  pinky: [0.22, 0.04, 0.04, 0.02],
};

export const FIST_S_HAND: HandJointPose = {
  thumb: [0.75, 0.75, 0.65],
  index: F_FIST,
  middle: F_FIST,
  ring: F_FIST,
  pinky: F_FIST,
};

export const THUMBS_UP_HAND: HandJointPose = {
  thumb: [-0.85, 0.02, 0.02],
  index: F_FIST,
  middle: F_FIST,
  ring: F_FIST,
  pinky: F_FIST,
};

export const POINT_1_HAND: HandJointPose = {
  thumb: [0.65, 0.55, 0.45],
  index: F_EXT,
  middle: F_FIST,
  ring: F_FIST,
  pinky: F_FIST,
};

export const IDLE_POSE: FullAvatarPose = {
  chestPosY: 0.12,
  headRot: [0.02, 0, 0],
  browOffset: 0,
  browTilt: 0,
  smile: 1.0,
  rShoulderRot: [0, 0, 0],
  rUpperArmRot: [-0.22, 0.12, -0.14],
  rForearmRot: [-0.88, 0.18, 0],
  rHandRot: [0, 0, 0],
  rHand: RELAXED_HAND,
  lShoulderRot: [0, 0, 0],
  lUpperArmRot: [-0.22, -0.12, 0.14],
  lForearmRot: [-0.88, -0.18, 0],
  lHandRot: [0, 0, 0],
  lHand: RELAXED_HAND,
};

export interface SignKeyframeStep {
  at: number; // normalized 0..1 within token duration
  pose: Partial<FullAvatarPose>;
}

/**
 * Complete ASL A-Z alphabet handshapes + wrist orientations (plus motion keyframes for J & Z).
 */
export const ALPHABET_ANIMATIONS: Record<string, SignKeyframeStep[]> = {
  A: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [-0.28, 0.15, 0.1], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } }],
  B: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.85, 0.5, 0.45], index: F_EXT, middle: F_EXT, ring: F_EXT, pinky: F_EXT } } }],
  C: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, -0.55, 0], rHand: { thumb: [-0.3, 0.65, 0.45], index: F_CURVE, middle: F_CURVE, ring: F_CURVE, pinky: F_CURVE } } }],
  D: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.45, 0.65, 0.45], index: F_EXT, middle: F_CURVE, ring: F_CURVE, pinky: F_CURVE } } }],
  E: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.78, 0.75, 0.65], index: F_CLAW, middle: F_CLAW, ring: F_CLAW, pinky: F_CLAW } } }],
  F: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.45, 0.75, 0.55], index: [0, 0.95, 1.05, 0.75], middle: [-0.08, 0.04, 0.04, 0.02], ring: [0.02, 0.04, 0.04, 0.02], pinky: [0.12, 0.04, 0.04, 0.02] } } }],
  G: [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.18, -0.22], rForearmRot: [-1.6, 0.95, 0], rHandRot: [0, 0, 0.85], rHand: { thumb: [-0.45, 0.15, 0.1], index: F_EXT, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } }],
  H: [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.18, -0.22], rForearmRot: [-1.6, 0.95, 0], rHandRot: [0, 0, 0.85], rHand: { thumb: [0.65, 0.5, 0.4], index: F_EXT, middle: F_EXT, ring: F_FIST, pinky: F_FIST } } }],
  I: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.7, 0.6, 0.5], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: F_EXT } } }],
  J: [
    { at: 0.25, pose: { rUpperArmRot: [-0.3, 0.1, -0.32], rForearmRot: [-1.85, 0.0, 0], rHandRot: [0, 0, 0], rHand: { thumb: [0.7, 0.6, 0.5], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: F_EXT } } },
    { at: 0.55, pose: { rUpperArmRot: [-0.28, 0.22, -0.18], rForearmRot: [-1.55, 0.35, 0], rHandRot: [0.35, 0.3, -0.45], rHand: { thumb: [0.7, 0.6, 0.5], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: F_EXT } } },
    { at: 0.85, pose: { rUpperArmRot: [-0.32, 0.32, -0.08], rForearmRot: [-1.75, 0.65, 0], rHandRot: [0.1, 0.45, -0.65], rHand: { thumb: [0.7, 0.6, 0.5], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: F_EXT } } },
  ],
  K: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.15, 0], rHand: { thumb: [0.35, 0.35, 0.2], index: [-0.12, 0.05, 0.05, 0.02], middle: [0.08, 0.45, 0.15, 0.05], ring: F_FIST, pinky: F_FIST } } }],
  L: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [-0.92, 0.02, 0.02], index: F_EXT, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } }],
  M: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.88, 0.72, 0.55], index: [0, 1.15, 1.3, 1.1], middle: [0, 1.15, 1.3, 1.1], ring: [0, 1.15, 1.3, 1.1], pinky: F_FIST } } }],
  N: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.72, 0.65, 0.5], index: [0, 1.15, 1.3, 1.1], middle: [0, 1.15, 1.3, 1.1], ring: F_FIST, pinky: F_FIST } } }],
  O: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, -0.5, 0], rHand: { thumb: [0.42, 0.78, 0.55], index: [0, 0.92, 1.05, 0.8], middle: [0, 0.92, 1.05, 0.8], ring: [0, 0.92, 1.05, 0.8], pinky: [0, 0.92, 1.05, 0.8] } } }],
  P: [{ at: 0.45, pose: { rUpperArmRot: [-0.38, 0.15, -0.22], rForearmRot: [-1.25, 0.25, 0], rHandRot: [0.85, 0, 0], rHand: { thumb: [0.35, 0.35, 0.2], index: [-0.12, 0.05, 0.05, 0.02], middle: [0.08, 0.45, 0.15, 0.05], ring: F_FIST, pinky: F_FIST } } }],
  Q: [{ at: 0.45, pose: { rUpperArmRot: [-0.38, 0.15, -0.22], rForearmRot: [-1.2, 0.45, 0], rHandRot: [0.9, 0, 0.2], rHand: { thumb: [-0.45, 0.15, 0.1], index: F_EXT, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } }],
  R: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.65, 0.55, 0.45], index: [0.16, 0.08, 0.05, 0.02], middle: [-0.16, 0.22, 0.1, 0.02], ring: F_FIST, pinky: F_FIST } } }],
  S: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: FIST_S_HAND } }],
  T: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.5, 0.45, 0.35], index: [0, 1.15, 1.35, 1.15], middle: F_FIST, ring: F_FIST, pinky: F_FIST } } }],
  U: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.68, 0.55, 0.45], index: [0.02, 0.03, 0.03, 0.02], middle: [-0.02, 0.03, 0.03, 0.02], ring: F_FIST, pinky: F_FIST } } }],
  V: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.68, 0.55, 0.45], index: [-0.22, 0.03, 0.03, 0.02], middle: [0.2, 0.03, 0.03, 0.02], ring: F_FIST, pinky: F_FIST } } }],
  W: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.75, 0.6, 0.5], index: [-0.18, 0.03, 0.03, 0.02], middle: [0, 0.03, 0.03, 0.02], ring: [0.18, 0.03, 0.03, 0.02], pinky: F_FIST } } }],
  X: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, -0.35, 0], rHand: { thumb: [0.65, 0.55, 0.45], index: [0, 0.6, 1.15, 0.95], middle: F_FIST, ring: F_FIST, pinky: F_FIST } } }],
  Y: [{ at: 0.45, pose: { rUpperArmRot: [-0.3, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [-0.88, 0.04, 0.04], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: [-0.18, 0.04, 0.04, 0.02] } } }],
  Z: [
    { at: 0.2, pose: { rUpperArmRot: [-0.45, -0.05, -0.28], rForearmRot: [-1.65, 0.0, 0], rHand: POINT_1_HAND } },
    { at: 0.42, pose: { rUpperArmRot: [-0.45, 0.22, -0.15], rForearmRot: [-1.65, 0.0, 0], rHand: POINT_1_HAND } },
    { at: 0.68, pose: { rUpperArmRot: [-0.28, -0.05, -0.28], rForearmRot: [-1.45, 0.0, 0], rHand: POINT_1_HAND } },
    { at: 0.9, pose: { rUpperArmRot: [-0.28, 0.22, -0.15], rForearmRot: [-1.45, 0.0, 0], rHand: POINT_1_HAND } },
  ],
};

/**
 * Multi-keyframe ASL vocabulary animations (1-handed, 2-handed, dynamic, and NMM facial cues).
 */
export const VOCAB_ANIMATIONS: Record<string, SignKeyframeStep[]> = {
  HELLO: [
    { at: 0.28, pose: { headRot: [0, -0.06, 0.05], smile: 1.3, rShoulderRot: [0, 0, -0.1], rUpperArmRot: [-0.65, -0.05, -0.45], rForearmRot: [-1.85, -0.25, 0], rHandRot: [0, 0, 0.15], rHand: OPEN_FLAT_HAND } },
    { at: 0.72, pose: { headRot: [0, 0.02, 0], smile: 1.35, rShoulderRot: [0, 0, -0.1], rUpperArmRot: [-0.65, -0.25, -0.68], rForearmRot: [-1.35, -0.35, 0], rHandRot: [0, 0, 0.25], rHand: OPEN_FLAT_HAND } },
  ],
  GOODBYE: [
    { at: 0.25, pose: { smile: 1.2, rUpperArmRot: [-0.55, -0.1, -0.42], rForearmRot: [-1.75, 0.05, 0], rHand: OPEN_FLAT_HAND } },
    { at: 0.5, pose: { rUpperArmRot: [-0.55, -0.1, -0.42], rForearmRot: [-1.75, 0.05, 0], rHand: { ...OPEN_FLAT_HAND, index: F_CLAW, middle: F_CLAW, ring: F_CLAW, pinky: F_CLAW } } },
    { at: 0.75, pose: { rUpperArmRot: [-0.55, -0.1, -0.42], rForearmRot: [-1.75, 0.05, 0], rHand: OPEN_FLAT_HAND } },
  ],
  THANK_YOU: [
    { at: 0.32, pose: { headRot: [0.06, 0, 0], smile: 1.3, rUpperArmRot: [-0.7, 0.3, -0.12], rForearmRot: [-1.95, 0.65, 0], rHandRot: [0.25, 0, 0], rHand: OPEN_FLAT_HAND } },
    { at: 0.78, pose: { headRot: [0.1, 0, 0], smile: 1.25, rUpperArmRot: [-0.68, 0.1, -0.1], rForearmRot: [-0.85, 0.25, 0], rHandRot: [0.55, 0, 0], rHand: OPEN_FLAT_HAND } },
  ],
  PLEASE: [
    { at: 0.25, pose: { smile: 1.2, rUpperArmRot: [-0.45, 0.45, -0.05], rForearmRot: [-1.65, 0.85, 0], rHand: OPEN_FLAT_HAND } },
    { at: 0.55, pose: { smile: 1.2, rUpperArmRot: [-0.32, 0.58, 0.06], rForearmRot: [-1.52, 0.85, 0], rHand: OPEN_FLAT_HAND } },
    { at: 0.82, pose: { smile: 1.2, rUpperArmRot: [-0.48, 0.42, -0.08], rForearmRot: [-1.68, 0.85, 0], rHand: OPEN_FLAT_HAND } },
  ],
  SORRY: [
    { at: 0.25, pose: { headRot: [0.1, 0, 0.06], browOffset: 0.008, smile: 0.55, rUpperArmRot: [-0.45, 0.45, -0.05], rForearmRot: [-1.65, 0.85, 0], rHand: FIST_S_HAND } },
    { at: 0.55, pose: { headRot: [0.1, 0, -0.04], browOffset: 0.008, smile: 0.55, rUpperArmRot: [-0.32, 0.58, 0.06], rForearmRot: [-1.52, 0.85, 0], rHand: FIST_S_HAND } },
    { at: 0.82, pose: { headRot: [0.08, 0, 0], smile: 0.65, rUpperArmRot: [-0.46, 0.42, -0.08], rForearmRot: [-1.65, 0.85, 0], rHand: FIST_S_HAND } },
  ],
  YES: [
    { at: 0.28, pose: { headRot: [0.16, 0, 0], smile: 1.2, rUpperArmRot: [-0.45, 0.12, -0.24], rForearmRot: [-1.55, 0.1, 0], rHandRot: [0.45, 0, 0], rHand: FIST_S_HAND } },
    { at: 0.52, pose: { headRot: [-0.02, 0, 0], smile: 1.2, rUpperArmRot: [-0.45, 0.12, -0.24], rForearmRot: [-1.55, 0.1, 0], rHandRot: [-0.25, 0, 0], rHand: FIST_S_HAND } },
    { at: 0.78, pose: { headRot: [0.15, 0, 0], smile: 1.2, rUpperArmRot: [-0.45, 0.12, -0.24], rForearmRot: [-1.55, 0.1, 0], rHandRot: [0.45, 0, 0], rHand: FIST_S_HAND } },
  ],
  NO: [
    { at: 0.28, pose: { headRot: [0, 0.2, 0], smile: 0.55, rUpperArmRot: [-0.42, 0.12, -0.26], rForearmRot: [-1.5, 0.1, 0], rHand: { thumb: [0.4, 0.3, 0.2], index: F_EXT, middle: F_EXT, ring: F_FIST, pinky: F_FIST } } },
    { at: 0.68, pose: { headRot: [0, -0.2, 0], smile: 0.55, rUpperArmRot: [-0.42, 0.12, -0.26], rForearmRot: [-1.5, 0.1, 0], rHand: { thumb: [0.55, 0.7, 0.5], index: [0, 0.9, 0.9, 0.6], middle: [0, 0.9, 0.9, 0.6], ring: F_FIST, pinky: F_FIST } } },
  ],
  HELP: [
    { at: 0.3, pose: { rUpperArmRot: [-0.42, 0.32, 0.05], rForearmRot: [-1.25, 0.35, 0], rHand: THUMBS_UP_HAND, lUpperArmRot: [-0.42, -0.32, -0.05], lForearmRot: [-1.25, -0.55, 0], lHandRot: [-0.4, 0, 0], lHand: OPEN_FLAT_HAND } },
    { at: 0.78, pose: { rUpperArmRot: [-0.68, 0.32, 0.05], rForearmRot: [-1.35, 0.35, 0], rHand: THUMBS_UP_HAND, lUpperArmRot: [-0.68, -0.32, -0.05], lForearmRot: [-1.35, -0.55, 0], lHandRot: [-0.4, 0, 0], lHand: OPEN_FLAT_HAND } },
  ],
  GOOD: [
    { at: 0.3, pose: { smile: 1.35, rUpperArmRot: [-0.68, 0.28, -0.12], rForearmRot: [-1.92, 0.65, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.42, -0.25, 0.05], lForearmRot: [-1.15, -0.55, 0], lHandRot: [-0.35, 0, 0], lHand: OPEN_FLAT_HAND } },
    { at: 0.78, pose: { smile: 1.35, rUpperArmRot: [-0.46, 0.25, 0.02], rForearmRot: [-1.08, 0.5, 0], rHandRot: [0.35, 0, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.42, -0.25, 0.05], lForearmRot: [-1.15, -0.55, 0], lHandRot: [-0.35, 0, 0], lHand: OPEN_FLAT_HAND } },
  ],
  BAD: [
    { at: 0.3, pose: { browOffset: -0.008, smile: 0.4, rUpperArmRot: [-0.66, 0.25, -0.12], rForearmRot: [-1.9, 0.6, 0], rHand: OPEN_FLAT_HAND } },
    { at: 0.78, pose: { browOffset: -0.008, smile: 0.4, rUpperArmRot: [-0.48, 0.05, -0.18], rForearmRot: [-0.85, -0.65, 0], rHandRot: [0.5, 0, 0], rHand: OPEN_FLAT_HAND } },
  ],
  LEARN: [
    { at: 0.3, pose: { rUpperArmRot: [-0.4, 0.22, -0.05], rForearmRot: [-1.15, 0.45, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.4, -0.22, 0.05], lForearmRot: [-1.15, -0.55, 0], lHandRot: [-0.35, 0, 0], lHand: OPEN_FLAT_HAND } },
    { at: 0.78, pose: { headRot: [0.05, 0, 0], rUpperArmRot: [-0.78, 0.15, -0.18], rForearmRot: [-1.95, 0.35, 0], rHand: { thumb: [0.42, 0.78, 0.55], index: F_CURVE, middle: F_CURVE, ring: F_CURVE, pinky: F_CURVE }, lUpperArmRot: [-0.4, -0.22, 0.05], lForearmRot: [-1.15, -0.55, 0], lHandRot: [-0.35, 0, 0], lHand: OPEN_FLAT_HAND } },
  ],
  UNDERSTAND: [
    { at: 0.3, pose: { browOffset: 0.012, rUpperArmRot: [-0.65, 0.08, -0.28], rForearmRot: [-1.95, 0.2, 0], rHand: FIST_S_HAND } },
    { at: 0.72, pose: { browOffset: 0.018, smile: 1.25, rUpperArmRot: [-0.65, 0.08, -0.28], rForearmRot: [-1.95, 0.2, 0], rHand: POINT_1_HAND } },
  ],
  SIGN: [
    { at: 0.28, pose: { rUpperArmRot: [-0.48, 0.18, -0.14], rForearmRot: [-1.35, 0.25, 0], rHand: POINT_1_HAND, lUpperArmRot: [-0.35, -0.18, 0.14], lForearmRot: [-1.05, -0.25, 0], lHand: POINT_1_HAND } },
    { at: 0.55, pose: { rUpperArmRot: [-0.35, 0.18, -0.14], rForearmRot: [-1.05, 0.25, 0], rHand: POINT_1_HAND, lUpperArmRot: [-0.48, -0.18, 0.14], lForearmRot: [-1.35, -0.25, 0], lHand: POINT_1_HAND } },
    { at: 0.8, pose: { rUpperArmRot: [-0.48, 0.18, -0.14], rForearmRot: [-1.35, 0.25, 0], rHand: POINT_1_HAND, lUpperArmRot: [-0.35, -0.18, 0.14], lForearmRot: [-1.05, -0.25, 0], lHand: POINT_1_HAND } },
  ],
  NAME: [
    { at: 0.3, pose: { rUpperArmRot: [-0.42, 0.28, 0], rForearmRot: [-1.4, 0.55, 0], rHand: { thumb: [0.65, 0.5, 0.4], index: F_EXT, middle: F_EXT, ring: F_FIST, pinky: F_FIST }, lUpperArmRot: [-0.42, -0.28, 0], lForearmRot: [-1.4, -0.55, 0], lHand: { thumb: [0.65, 0.5, 0.4], index: F_EXT, middle: F_EXT, ring: F_FIST, pinky: F_FIST } } },
    { at: 0.68, pose: { rUpperArmRot: [-0.46, 0.3, 0.03], rForearmRot: [-1.32, 0.55, 0], rHand: { thumb: [0.65, 0.5, 0.4], index: F_EXT, middle: F_EXT, ring: F_FIST, pinky: F_FIST }, lUpperArmRot: [-0.42, -0.28, 0], lForearmRot: [-1.4, -0.55, 0], lHand: { thumb: [0.65, 0.5, 0.4], index: F_EXT, middle: F_EXT, ring: F_FIST, pinky: F_FIST } } },
  ],
  FRIEND: [
    { at: 0.32, pose: { smile: 1.3, rUpperArmRot: [-0.44, 0.3, 0.04], rForearmRot: [-1.35, 0.35, 0], rHand: { thumb: [0.6, 0.5, 0.4], index: F_CLAW, middle: F_FIST, ring: F_FIST, pinky: F_FIST }, lUpperArmRot: [-0.44, -0.3, -0.04], lForearmRot: [-1.35, -0.35, 0], lHand: { thumb: [0.6, 0.5, 0.4], index: F_CLAW, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } },
    { at: 0.72, pose: { smile: 1.35, rUpperArmRot: [-0.46, 0.32, 0.06], rForearmRot: [-1.4, -0.25, 0], rHand: { thumb: [0.6, 0.5, 0.4], index: F_CLAW, middle: F_FIST, ring: F_FIST, pinky: F_FIST }, lUpperArmRot: [-0.46, -0.32, -0.06], lForearmRot: [-1.4, 0.25, 0], lHand: { thumb: [0.6, 0.5, 0.4], index: F_CLAW, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } },
  ],
  WHAT: [
    { at: 0.3, pose: { browOffset: -0.014, browTilt: 0.18, headRot: [0.08, 0, 0.06], smile: 0.65, rUpperArmRot: [-0.38, 0.02, -0.34], rForearmRot: [-1.15, -0.55, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.38, -0.02, 0.34], lForearmRot: [-1.15, 0.55, 0], lHand: OPEN_SPREAD_HAND } },
    { at: 0.72, pose: { browOffset: -0.014, browTilt: 0.18, headRot: [0.08, 0, -0.05], smile: 0.65, rUpperArmRot: [-0.38, -0.1, -0.42], rForearmRot: [-1.15, -0.55, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.38, 0.1, 0.42], lForearmRot: [-1.15, 0.55, 0], lHand: OPEN_SPREAD_HAND } },
  ],
  WHERE: [
    { at: 0.28, pose: { browOffset: -0.014, browTilt: 0.18, headRot: [0.08, 0, 0], rUpperArmRot: [-0.42, 0.05, -0.35], rForearmRot: [-1.6, 0.05, 0], rHand: POINT_1_HAND } },
    { at: 0.7, pose: { browOffset: -0.014, browTilt: 0.18, headRot: [0.08, 0, 0], rUpperArmRot: [-0.42, -0.12, -0.48], rForearmRot: [-1.6, -0.15, 0], rHand: POINT_1_HAND } },
  ],
  WHO: [
    { at: 0.35, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.62, 0.25, -0.14], rForearmRot: [-1.95, 0.35, 0], rHand: { thumb: [-0.35, 0.25, 0.2], index: F_CURVE, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } },
    { at: 0.72, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.62, 0.25, -0.14], rForearmRot: [-1.95, 0.35, 0], rHand: { thumb: [-0.35, 0.25, 0.2], index: F_EXT, middle: F_FIST, ring: F_FIST, pinky: F_FIST } } },
  ],
  WHEN: [
    { at: 0.3, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.45, 0.25, -0.08], rForearmRot: [-1.45, 0.2, 0], rHand: POINT_1_HAND, lUpperArmRot: [-0.45, -0.25, 0.08], lForearmRot: [-1.45, -0.2, 0], lHand: POINT_1_HAND } },
    { at: 0.72, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.52, 0.35, 0.02], rForearmRot: [-1.52, 0.35, 0], rHand: POINT_1_HAND, lUpperArmRot: [-0.45, -0.25, 0.08], lForearmRot: [-1.45, -0.2, 0], lHand: POINT_1_HAND } },
  ],
  WHY: [
    { at: 0.3, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.72, 0.15, -0.2], rForearmRot: [-1.95, 0.35, 0], rHand: OPEN_FLAT_HAND } },
    { at: 0.74, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.55, 0.12, -0.28], rForearmRot: [-1.55, 0.1, 0], rHand: { thumb: [0.88, 0.04, 0.04], index: F_FIST, middle: F_FIST, ring: F_FIST, pinky: [-0.18, 0.04, 0.04, 0.02] } } },
  ],
  HOW: [
    { at: 0.3, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.44, 0.25, -0.05], rForearmRot: [-1.35, 0.65, 0], rHand: { thumb: [0.4, 0.4, 0.3], index: F_CURVE, middle: F_CURVE, ring: F_CURVE, pinky: F_CURVE }, lUpperArmRot: [-0.44, -0.25, 0.05], lForearmRot: [-1.35, -0.65, 0], lHand: { thumb: [0.4, 0.4, 0.3], index: F_CURVE, middle: F_CURVE, ring: F_CURVE, pinky: F_CURVE } } },
    { at: 0.75, pose: { browOffset: -0.014, browTilt: 0.18, rUpperArmRot: [-0.44, 0.15, -0.18], rForearmRot: [-1.15, -0.35, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.44, -0.15, 0.18], lForearmRot: [-1.15, 0.35, 0], lHand: OPEN_FLAT_HAND } },
  ],
  YOU: [{ at: 0.45, pose: { rUpperArmRot: [-0.55, 0.08, -0.12], rForearmRot: [-0.72, 0.15, 0], rHand: POINT_1_HAND } }],
  ME: [{ at: 0.45, pose: { rUpperArmRot: [-0.45, 0.42, -0.05], rForearmRot: [-1.75, 0.65, 0], rHand: POINT_1_HAND } }],
  WE: [
    { at: 0.3, pose: { rUpperArmRot: [-0.45, 0.35, -0.12], rForearmRot: [-1.55, 0.45, 0], rHand: POINT_1_HAND } },
    { at: 0.72, pose: { rUpperArmRot: [-0.45, 0.55, 0.08], rForearmRot: [-1.55, 0.7, 0], rHand: POINT_1_HAND } },
  ],
  WATER: [
    { at: 0.32, pose: { rUpperArmRot: [-0.66, 0.25, -0.12], rForearmRot: [-1.92, 0.4, 0], rHand: ALPHABET_ANIMATIONS.W[0].pose.rHand! } },
    { at: 0.7, pose: { rUpperArmRot: [-0.62, 0.25, -0.12], rForearmRot: [-1.84, 0.4, 0], rHand: ALPHABET_ANIMATIONS.W[0].pose.rHand! } },
  ],
  EAT: [
    { at: 0.32, pose: { rUpperArmRot: [-0.64, 0.28, -0.1], rForearmRot: [-1.92, 0.5, 0], rHand: ALPHABET_ANIMATIONS.O[0].pose.rHand! } },
    { at: 0.68, pose: { rUpperArmRot: [-0.58, 0.28, -0.1], rForearmRot: [-1.8, 0.5, 0], rHand: ALPHABET_ANIMATIONS.O[0].pose.rHand! } },
  ],
  HOME: [
    { at: 0.3, pose: { rUpperArmRot: [-0.64, 0.25, -0.12], rForearmRot: [-1.9, 0.45, 0], rHand: ALPHABET_ANIMATIONS.O[0].pose.rHand! } },
    { at: 0.72, pose: { rUpperArmRot: [-0.64, 0.14, -0.2], rForearmRot: [-1.88, 0.35, 0], rHand: ALPHABET_ANIMATIONS.O[0].pose.rHand! } },
  ],
  WORK: [
    { at: 0.3, pose: { rUpperArmRot: [-0.42, 0.3, 0.02], rForearmRot: [-1.35, 0.2, 0], rHand: FIST_S_HAND, lUpperArmRot: [-0.42, -0.3, -0.02], lForearmRot: [-1.35, -0.2, 0], lHand: FIST_S_HAND } },
    { at: 0.7, pose: { rUpperArmRot: [-0.52, 0.3, 0.02], rForearmRot: [-1.45, 0.2, 0], rHand: FIST_S_HAND, lUpperArmRot: [-0.42, -0.3, -0.02], lForearmRot: [-1.35, -0.2, 0], lHand: FIST_S_HAND } },
  ],
  QUESTION: [
    { at: 0.3, pose: { browOffset: 0.015, rUpperArmRot: [-0.48, 0.05, -0.28], rForearmRot: [-1.6, 0.05, 0], rHand: POINT_1_HAND } },
    { at: 0.72, pose: { browOffset: 0.015, rUpperArmRot: [-0.38, 0.08, -0.24], rForearmRot: [-1.45, 0.05, 0], rHand: ALPHABET_ANIMATIONS.X[0].pose.rHand! } },
  ],
  LOVE: [
    { at: 0.45, pose: { smile: 1.35, rUpperArmRot: [-0.45, 0.55, 0.12], rForearmRot: [-1.65, 0.85, 0], rHand: FIST_S_HAND, lUpperArmRot: [-0.45, -0.55, -0.12], lForearmRot: [-1.65, -0.85, 0], lHand: FIST_S_HAND } },
  ],
  NMM_WH_Q: [{ at: 0.45, pose: { expression: 'questioning', browOffset: -0.016, browTilt: 0.2, headRot: [0.1, 0, 0.07], smile: 0.65 } }],
  NMM_YN_Q: [{ at: 0.45, pose: { expression: 'questioning', browOffset: 0.018, browTilt: -0.12, headRot: [0.12, 0, 0], smile: 1.05 } }],
  HAPPY: [
    { at: 0.3, pose: { expression: 'happy', browOffset: 0.008, smile: 1.45, headRot: [-0.04, 0, 0.04], rUpperArmRot: [-0.42, 0.36, -0.06], rForearmRot: [-1.58, 0.65, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.42, -0.36, 0.06], lForearmRot: [-1.58, -0.65, 0], lHand: OPEN_FLAT_HAND } },
    { at: 0.72, pose: { expression: 'happy', browOffset: 0.012, smile: 1.5, headRot: [-0.08, 0, 0], rUpperArmRot: [-0.56, 0.32, -0.12], rForearmRot: [-1.78, 0.65, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.56, -0.32, 0.12], lForearmRot: [-1.78, -0.65, 0], lHand: OPEN_FLAT_HAND } },
  ],
  SAD: [
    { at: 0.3, pose: { expression: 'sad', browOffset: -0.006, browTilt: -0.22, smile: 0.35, headRot: [0.1, 0, 0], rUpperArmRot: [-0.58, 0.22, -0.1], rForearmRot: [-1.85, 0.2, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.58, -0.22, 0.1], lForearmRot: [-1.85, -0.2, 0], lHand: OPEN_SPREAD_HAND } },
    { at: 0.78, pose: { expression: 'sad', browOffset: -0.008, browTilt: -0.24, smile: 0.3, headRot: [0.16, 0, 0], rUpperArmRot: [-0.42, 0.22, -0.12], rForearmRot: [-1.45, 0.2, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.42, -0.22, 0.12], lForearmRot: [-1.45, -0.2, 0], lHand: OPEN_SPREAD_HAND } },
  ],
  ANGRY: [
    { at: 0.35, pose: { expression: 'angry', browOffset: -0.02, browTilt: 0.26, smile: 0.35, headRot: [0.06, 0, 0], rUpperArmRot: [-0.55, 0.26, -0.14], rForearmRot: [-1.78, 0.35, 0], rHand: { thumb: [-0.4, 0.4, 0.3], index: F_CLAW, middle: F_CLAW, ring: F_CLAW, pinky: F_CLAW } } },
    { at: 0.78, pose: { expression: 'angry', browOffset: -0.022, browTilt: 0.28, smile: 0.35, headRot: [0.08, 0, -0.04], rUpperArmRot: [-0.62, 0.16, -0.24], rForearmRot: [-1.52, 0.25, 0], rHand: { thumb: [-0.4, 0.4, 0.3], index: F_CLAW, middle: F_CLAW, ring: F_CLAW, pinky: F_CLAW } } },
  ],
  SURPRISED: [
    { at: 0.45, pose: { expression: 'surprised', browOffset: 0.024, browTilt: -0.14, smile: 0.9, headRot: [-0.08, 0, 0], rUpperArmRot: [-0.55, 0.15, -0.28], rForearmRot: [-1.85, 0.15, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.55, -0.15, 0.28], lForearmRot: [-1.85, -0.15, 0], lHand: OPEN_SPREAD_HAND } },
  ],
  EXCITED: [
    { at: 0.3, pose: { expression: 'excited', browOffset: 0.015, smile: 1.5, headRot: [-0.05, 0, 0.04], rUpperArmRot: [-0.44, 0.35, -0.08], rForearmRot: [-1.62, 0.5, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.36, -0.35, 0.08], lForearmRot: [-1.42, -0.5, 0], lHand: OPEN_SPREAD_HAND } },
    { at: 0.72, pose: { expression: 'excited', browOffset: 0.015, smile: 1.5, headRot: [-0.05, 0, -0.04], rUpperArmRot: [-0.36, 0.35, -0.08], rForearmRot: [-1.42, 0.5, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.44, -0.35, 0.08], lForearmRot: [-1.62, -0.5, 0], lHand: OPEN_SPREAD_HAND } },
  ],
  WANT: [
    { at: 0.28, pose: { expression: 'neutral', rUpperArmRot: [-0.56, 0.12, -0.16], rForearmRot: [-0.95, 0.15, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.56, -0.12, 0.16], lForearmRot: [-0.95, -0.15, 0], lHand: OPEN_SPREAD_HAND } },
    { at: 0.76, pose: { expression: 'neutral', rUpperArmRot: [-0.4, 0.22, -0.08], rForearmRot: [-1.45, 0.25, 0], rHand: { thumb: [-0.4, 0.45, 0.35], index: F_CLAW, middle: F_CLAW, ring: F_CLAW, pinky: F_CLAW }, lUpperArmRot: [-0.4, -0.22, 0.08], lForearmRot: [-1.45, -0.25, 0], lHand: { thumb: [-0.4, 0.45, 0.35], index: F_CLAW, middle: F_CLAW, ring: F_CLAW, pinky: F_CLAW } } },
  ],
  NEED: [
    { at: 0.3, pose: { expression: 'serious', browOffset: -0.008, rUpperArmRot: [-0.42, 0.14, -0.22], rForearmRot: [-1.52, 0.08, 0], rHandRot: [0, 0, 0], rHand: ALPHABET_ANIMATIONS.X[0].pose.rHand! } },
    { at: 0.72, pose: { expression: 'serious', browOffset: -0.008, rUpperArmRot: [-0.42, 0.14, -0.22], rForearmRot: [-1.42, 0.08, 0], rHandRot: [0.55, 0, 0], rHand: ALPHABET_ANIMATIONS.X[0].pose.rHand! } },
  ],
  MORE: [
    { at: 0.28, pose: { expression: 'neutral', rUpperArmRot: [-0.42, 0.22, -0.16], rForearmRot: [-1.35, 0.2, 0], rHand: ALPHABET_ANIMATIONS.O[0].pose.rHand!, lUpperArmRot: [-0.42, -0.22, 0.16], lForearmRot: [-1.35, -0.2, 0], lHand: ALPHABET_ANIMATIONS.O[0].pose.rHand! } },
    { at: 0.65, pose: { expression: 'happy', rUpperArmRot: [-0.44, 0.32, 0], rForearmRot: [-1.42, 0.35, 0], rHand: ALPHABET_ANIMATIONS.O[0].pose.rHand!, lUpperArmRot: [-0.44, -0.32, 0], lForearmRot: [-1.42, -0.35, 0], lHand: ALPHABET_ANIMATIONS.O[0].pose.rHand! } },
  ],
  STOP: [
    { at: 0.3, pose: { expression: 'serious', rUpperArmRot: [-0.48, 0.25, -0.1], rForearmRot: [-1.45, 0.3, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.38, -0.25, 0.06], lForearmRot: [-1.15, -0.55, 0], lHandRot: [-0.35, 0, 0], lHand: OPEN_FLAT_HAND } },
    { at: 0.72, pose: { expression: 'serious', rUpperArmRot: [-0.38, 0.28, 0.02], rForearmRot: [-1.15, 0.3, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.38, -0.25, 0.06], lForearmRot: [-1.15, -0.55, 0], lHandRot: [-0.35, 0, 0], lHand: OPEN_FLAT_HAND } },
  ],
  FINISHED: [
    { at: 0.3, pose: { expression: 'happy', rUpperArmRot: [-0.46, 0.18, -0.14], rForearmRot: [-1.45, 0.1, 0], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.46, -0.18, 0.14], lForearmRot: [-1.45, -0.1, 0], lHand: OPEN_SPREAD_HAND } },
    { at: 0.72, pose: { expression: 'happy', rUpperArmRot: [-0.46, 0.05, -0.3], rForearmRot: [-1.35, -0.55, 0], rHandRot: [0.3, 0, -0.35], rHand: OPEN_SPREAD_HAND, lUpperArmRot: [-0.46, -0.05, 0.3], lForearmRot: [-1.35, 0.55, 0], lHandRot: [0.3, 0, 0.35], lHand: OPEN_SPREAD_HAND } },
  ],
  FAMILY: [
    { at: 0.3, pose: { expression: 'happy', rUpperArmRot: [-0.42, 0.28, -0.04], rForearmRot: [-1.35, 0.25, 0], rHand: ALPHABET_ANIMATIONS.F[0].pose.rHand!, lUpperArmRot: [-0.42, -0.28, 0.04], lForearmRot: [-1.35, -0.25, 0], lHand: ALPHABET_ANIMATIONS.F[0].pose.rHand! } },
    { at: 0.74, pose: { expression: 'happy', rUpperArmRot: [-0.45, 0.08, -0.24], rForearmRot: [-1.25, 0.1, 0], rHand: ALPHABET_ANIMATIONS.F[0].pose.rHand!, lUpperArmRot: [-0.45, -0.08, 0.24], lForearmRot: [-1.25, -0.1, 0], lHand: ALPHABET_ANIMATIONS.F[0].pose.rHand! } },
  ],
  SCHOOL: [
    { at: 0.3, pose: { expression: 'neutral', rUpperArmRot: [-0.42, 0.28, 0.02], rForearmRot: [-1.3, 0.45, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.42, -0.28, -0.02], lForearmRot: [-1.3, -0.45, 0], lHand: OPEN_FLAT_HAND } },
    { at: 0.68, pose: { expression: 'happy', rUpperArmRot: [-0.42, 0.34, 0.08], rForearmRot: [-1.35, 0.45, 0], rHand: OPEN_FLAT_HAND, lUpperArmRot: [-0.42, -0.34, -0.08], lForearmRot: [-1.35, -0.45, 0], lHand: OPEN_FLAT_HAND } },
  ],
  DRINK: [
    { at: 0.32, pose: { expression: 'neutral', rUpperArmRot: [-0.55, 0.24, -0.12], rForearmRot: [-1.55, 0.25, 0], rHand: ALPHABET_ANIMATIONS.C[0].pose.rHand! } },
    { at: 0.74, pose: { expression: 'neutral', headRot: [-0.08, 0, 0], rUpperArmRot: [-0.72, 0.26, -0.08], rForearmRot: [-1.92, 0.25, 0], rHandRot: [-0.35, 0, 0], rHand: ALPHABET_ANIMATIONS.C[0].pose.rHand! } },
  ],
  I_LOVE_YOU: [
    {
      at: 0.45,
      pose: {
        expression: 'happy',
        smile: 1.45,
        headRot: [-0.03, 0, 0.05],
        rUpperArmRot: [-0.48, 0.06, -0.26],
        rForearmRot: [-1.72, 0.06, 0],
        rHand: {
          thumb: [-0.88, 0.04, 0.04],
          index: F_EXT,
          middle: F_FIST,
          ring: F_FIST,
          pinky: [-0.16, 0.04, 0.04, 0.02],
        },
      },
    },
  ],
};

/**
 * Validated ASL Numbers 0–9 handshapes (notice ASL 3 uses Thumb+Index+Middle, 6-9 tap thumb to each finger).
 */
export const NUMBER_ANIMATIONS: Record<string, SignKeyframeStep[]> = {
  '0': ALPHABET_ANIMATIONS.O,
  '1': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: POINT_1_HAND } }],
  '2': ALPHABET_ANIMATIONS.V,
  '3': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [-0.85, 0.04, 0.04], index: [-0.15, 0.03, 0.03, 0.02], middle: [0.15, 0.03, 0.03, 0.02], ring: F_FIST, pinky: F_FIST } } }],
  '4': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.85, 0.55, 0.45], index: [-0.18, 0.03, 0.03, 0.02], middle: [-0.04, 0.03, 0.03, 0.02], ring: [0.06, 0.03, 0.03, 0.02], pinky: [0.2, 0.04, 0.04, 0.02] } } }],
  '5': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: OPEN_SPREAD_HAND } }],
  '6': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.75, 0.55, 0.45], index: F_EXT, middle: F_EXT, ring: F_EXT, pinky: [0.1, 0.95, 1.05, 0.8] } } }],
  '7': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.62, 0.55, 0.45], index: F_EXT, middle: F_EXT, ring: [0, 0.95, 1.05, 0.8], pinky: F_EXT } } }],
  '8': [{ at: 0.45, pose: { rUpperArmRot: [-0.32, 0.12, -0.24], rForearmRot: [-1.75, 0.05, 0], rHand: { thumb: [0.48, 0.55, 0.45], index: F_EXT, middle: [0, 0.95, 1.05, 0.8], ring: F_EXT, pinky: F_EXT } } }],
  '9': ALPHABET_ANIMATIONS.F,
};
