import type { BodyAnchorName, BoneName, FaceMorphName, IkEffectorName, JointLimitDeg } from './types';

/**
 * Single source of truth for Rafiqa's articulated 3D skeleton limits and capabilities.
 * Coordinate convention: right-handed Y-up, avatar faces +Z (viewer).
 * Avatar's RIGHT side = -X (viewer's left). Avatar's LEFT side = +X (viewer's right).
 *
 * All rotations are degrees around local rest axes (anatomical neutral standing pose, arms slightly relaxed at sides):
 *   +rx: bends/pitches forward/downward for head/spine; for arms/legs +rx lifts backward? Let's keep explicit:
 *   Right-hand rule around +X (avatar's left): thumb points +X, fingers curl from +Y to +Z to -Y.
 *   Therefore, for a limb hanging DOWN (-Y):
 *     NEGATIVE rx (-rx) swings the limb FORWARD (+Z) and UP!
 *     POSITIVE rx (+rx) swings the limb BACKWARD (-Z)!
 *   For head/spine pointing UP (+Y):
 *     POSITIVE rx (+rx) nods/bends FORWARD (chin down / bow forward)!
 *     NEGATIVE rx (-rx) tilts BACKWARD (look up / arch back)!
 *   For right arm hanging DOWN (-Y) on -X side (raising out to RIGHT side = -X):
 *     NEGATIVE rz (-rz) raises the RIGHT arm OUT/UP laterally!
 *   For left arm hanging DOWN (-Y) on +X side (raising out to LEFT side = +X):
 *     POSITIVE rz (+rz) raises the LEFT arm OUT/UP laterally!
 *   For yaw (+ry): turns counter-clockwise viewed from above (faces avatar's LEFT / +X).
 *     NEGATIVE ry (-ry) turns toward avatar's RIGHT (-X).
 */

export const BONE_LIMITS_DEG: Record<BoneName, JointLimitDeg> = {
  root: { rx: [0, 0], ry: [-180, 180], rz: [0, 0] },
  pelvis: { rx: [-45, 95], ry: [-65, 65], rz: [-35, 35] },
  spine_lower: { rx: [-35, 58], ry: [-45, 45], rz: [-32, 32] },
  spine_upper: { rx: [-32, 50], ry: [-42, 42], rz: [-28, 28] },
  chest: { rx: [-26, 40], ry: [-35, 35], rz: [-24, 24] },
  neck: { rx: [-40, 48], ry: [-55, 55], rz: [-35, 35] },
  head: { rx: [-42, 48], ry: [-68, 68], rz: [-38, 38] },
  eye_left: { rx: [-24, 24], ry: [-32, 32], rz: [0, 0] },
  eye_right: { rx: [-24, 24], ry: [-32, 32], rz: [0, 0] },
  jaw: { rx: [0, 28], ry: [-6, 6], rz: [0, 0] },

  clavicle_right: { rx: [-16, 16], ry: [-25, 25], rz: [-32, 16] },
  upper_arm_right: { rx: [-175, 65], ry: [-105, 105], rz: [-175, 36] },
  forearm_right: { rx: [-148, 0], ry: [-90, 90], rz: [-18, 18] },
  hand_right: { rx: [-75, 75], ry: [-50, 50], rz: [-50, 50] },

  thumb_r_1: { rx: [-55, 45], ry: [-45, 45], rz: [-45, 45] },
  thumb_r_2: { rx: [-80, 10], ry: [0, 0], rz: [-15, 15] },
  index_r_1: { rx: [-90, 25], ry: [-15, 15], rz: [-22, 22] },
  index_r_2: { rx: [-100, 5], ry: [0, 0], rz: [0, 0] },
  middle_r_1: { rx: [-95, 22], ry: [-10, 10], rz: [-18, 18] },
  middle_r_2: { rx: [-105, 5], ry: [0, 0], rz: [0, 0] },
  ring_r_1: { rx: [-95, 20], ry: [-10, 10], rz: [-18, 18] },
  ring_r_2: { rx: [-105, 5], ry: [0, 0], rz: [0, 0] },
  pinky_r_1: { rx: [-95, 20], ry: [-12, 12], rz: [-22, 22] },
  pinky_r_2: { rx: [-100, 5], ry: [0, 0], rz: [0, 0] },

  clavicle_left: { rx: [-16, 16], ry: [-25, 25], rz: [-16, 32] },
  upper_arm_left: { rx: [-175, 65], ry: [-105, 105], rz: [-36, 175] },
  forearm_left: { rx: [-148, 0], ry: [-90, 90], rz: [-18, 18] },
  hand_left: { rx: [-75, 75], ry: [-50, 50], rz: [-50, 50] },

  thumb_l_1: { rx: [-55, 45], ry: [-45, 45], rz: [-45, 45] },
  thumb_l_2: { rx: [-80, 10], ry: [0, 0], rz: [-15, 15] },
  index_l_1: { rx: [-90, 25], ry: [-15, 15], rz: [-22, 22] },
  index_l_2: { rx: [-100, 5], ry: [0, 0], rz: [0, 0] },
  middle_l_1: { rx: [-95, 22], ry: [-10, 10], rz: [-18, 18] },
  middle_l_2: { rx: [-105, 5], ry: [0, 0], rz: [0, 0] },
  ring_l_1: { rx: [-95, 20], ry: [-10, 10], rz: [-18, 18] },
  ring_l_2: { rx: [-105, 5], ry: [0, 0], rz: [0, 0] },
  pinky_l_1: { rx: [-95, 20], ry: [-12, 12], rz: [-22, 22] },
  pinky_l_2: { rx: [-100, 5], ry: [0, 0], rz: [0, 0] },

  // Note: Knees bend backward (+rx when hanging down along -Y!)
  thigh_right: { rx: [-145, 65], ry: [-50, 50], rz: [-78, 30] },
  shin_right: { rx: [0, 152], ry: [-16, 16], rz: [0, 0] },
  foot_right: { rx: [-50, 75], ry: [-25, 25], rz: [-26, 26] },
  toe_right: { rx: [-55, 45], ry: [0, 0], rz: [0, 0] },

  thigh_left: { rx: [-145, 65], ry: [-50, 50], rz: [-30, 78] },
  shin_left: { rx: [0, 152], ry: [-16, 16], rz: [0, 0] },
  foot_left: { rx: [-50, 75], ry: [-25, 25], rz: [-26, 26] },
  toe_left: { rx: [-55, 45], ry: [0, 0], rz: [0, 0] },
};

export const ALL_BONE_NAMES = Object.keys(BONE_LIMITS_DEG) as BoneName[];
export const BONE_NAME_SET = new Set<string>(ALL_BONE_NAMES);

export const ALL_FACE_MORPHS: FaceMorphName[] = [
  'smile',
  'frown',
  'surprise',
  'brow_raise_left',
  'brow_raise_right',
  'brow_furrow',
  'blink_left',
  'blink_right',
  'squint',
  'mouth_open',
  'mouth_round',
  'mouth_wide',
];
export const FACE_MORPH_SET = new Set<string>(ALL_FACE_MORPHS);

export const ALL_IK_EFFECTORS: IkEffectorName[] = [
  'right_hand',
  'left_hand',
  'right_foot',
  'left_foot',
];
export const IK_EFFECTOR_SET = new Set<string>(ALL_IK_EFFECTORS);

export const ALL_BODY_ANCHORS: BodyAnchorName[] = [
  'head_top',
  'forehead',
  'eyes',
  'right_cheek',
  'left_cheek',
  'chin',
  'mouth',
  'neck',
  'chest',
  'heart',
  'right_shoulder',
  'left_shoulder',
  'stomach',
  'waist',
  'right_hip',
  'left_hip',
  'right_knee',
  'left_knee',
  'front_high',
  'front_mid',
  'front_low',
  'above_head',
  'right_side',
  'left_side',
];
export const BODY_ANCHOR_SET = new Set<string>(ALL_BODY_ANCHORS);

export const ROOT_OFFSET_LIMITS = {
  x: [-1.1, 1.1] as [number, number],
  y: [-0.88, 0.45] as [number, number],
  z: [-1.1, 1.1] as [number, number],
  yawDeg: [-180, 180] as [number, number],
};

export function clampDeg(bone: BoneName, axis: 'x' | 'y' | 'z', deg: number): { value: number; clamped: boolean } {
  const limits = BONE_LIMITS_DEG[bone];
  const [min, max] = axis === 'x' ? limits.rx : axis === 'y' ? limits.ry : limits.rz;
  if (!Number.isFinite(deg)) {
    return { value: 0, clamped: true };
  }
  if (deg < min) return { value: min, clamped: true };
  if (deg > max) return { value: max, clamped: true };
  return { value: deg, clamped: false };
}
