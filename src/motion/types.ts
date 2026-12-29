export type AxisName = 'x' | 'y' | 'z';

export type EasingName = 'easeInOut' | 'easeOut' | 'easeIn' | 'spring' | 'linear';

export type IkEffectorName = 'right_hand' | 'left_hand' | 'right_foot' | 'left_foot';

export type BodyAnchorName =
  | 'head_top'
  | 'forehead'
  | 'eyes'
  | 'right_cheek'
  | 'left_cheek'
  | 'chin'
  | 'mouth'
  | 'neck'
  | 'chest'
  | 'heart'
  | 'right_shoulder'
  | 'left_shoulder'
  | 'stomach'
  | 'waist'
  | 'right_hip'
  | 'left_hip'
  | 'right_knee'
  | 'left_knee'
  | 'front_high'
  | 'front_mid'
  | 'front_low'
  | 'above_head'
  | 'right_side'
  | 'left_side';

export type FaceMorphName =
  | 'smile'
  | 'frown'
  | 'surprise'
  | 'brow_raise_left'
  | 'brow_raise_right'
  | 'brow_furrow'
  | 'blink_left'
  | 'blink_right'
  | 'squint'
  | 'mouth_open'
  | 'mouth_round'
  | 'mouth_wide';

export type BoneName =
  | 'root'
  | 'pelvis'
  | 'spine_lower'
  | 'spine_upper'
  | 'chest'
  | 'neck'
  | 'head'
  | 'eye_left'
  | 'eye_right'
  | 'jaw'
  | 'clavicle_right'
  | 'upper_arm_right'
  | 'forearm_right'
  | 'hand_right'
  | 'thumb_r_1'
  | 'thumb_r_2'
  | 'index_r_1'
  | 'index_r_2'
  | 'middle_r_1'
  | 'middle_r_2'
  | 'ring_r_1'
  | 'ring_r_2'
  | 'pinky_r_1'
  | 'pinky_r_2'
  | 'clavicle_left'
  | 'upper_arm_left'
  | 'forearm_left'
  | 'hand_left'
  | 'thumb_l_1'
  | 'thumb_l_2'
  | 'index_l_1'
  | 'index_l_2'
  | 'middle_l_1'
  | 'middle_l_2'
  | 'ring_l_1'
  | 'ring_l_2'
  | 'pinky_l_1'
  | 'pinky_l_2'
  | 'thigh_right'
  | 'shin_right'
  | 'foot_right'
  | 'toe_right'
  | 'thigh_left'
  | 'shin_left'
  | 'foot_left'
  | 'toe_left';

export interface JointOscillation {
  axis: AxisName;
  ampDeg: number;
  freqHz: number;
  phaseDeg?: number;
}

export interface JointTarget {
  bone: BoneName;
  rx?: number;
  ry?: number;
  rz?: number;
  oscillate?: JointOscillation;
}

export interface IkTarget {
  effector: IkEffectorName;
  anchor?: BodyAnchorName;
  offset?: { x: number; y: number; z: number };
  weight?: number;
}

export interface FaceTarget {
  morph: FaceMorphName;
  value: number;
  oscillateAmp?: number;
  oscillateFreqHz?: number;
}

export interface RootOffset {
  x?: number;
  y?: number;
  z?: number;
  yawDeg?: number;
}

export interface MotionStep {
  labelAr: string;
  durationSec: number;
  holdSec?: number;
  repeat?: number;
  alternate?: boolean;
  easing?: EasingName;
  maintainBalance?: boolean;
  jointTargets?: JointTarget[];
  ikTargets?: IkTarget[];
  faceTargets?: FaceTarget[];
  rootOffset?: RootOffset;
}

export interface MotionPlan {
  id: string;
  prompt: string;
  summaryAr: string;
  supported: boolean;
  partial?: boolean;
  limitationAr?: string;
  interruptCurrent?: boolean;
  returnToIdle?: boolean;
  priority: 'explicit' | 'ambient';
  steps: MotionStep[];
}

export interface MotionExecutionStatus {
  active: boolean;
  planId: string | null;
  summaryAr: string;
  currentStepLabelAr: string;
  stepIndex: number;
  totalSteps: number;
  progress: number;
  priority: 'explicit' | 'ambient' | 'idle';
  supported: boolean;
  limitationAr: string | null;
  clampedCount: number;
}

export interface JointLimitDeg {
  rx: [number, number];
  ry: [number, number];
  rz: [number, number];
}
