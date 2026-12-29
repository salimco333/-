import * as THREE from 'three';
import {
  ALL_BONE_NAMES,
  ALL_FACE_MORPHS,
  BODY_ANCHOR_SET,
  BONE_NAME_SET,
  FACE_MORPH_SET,
  IK_EFFECTOR_SET,
  ROOT_OFFSET_LIMITS,
  clampDeg,
} from './rigManifest';
import { solveTwoBoneIK, type AvatarRig } from './ikSolver';
import type {
  BodyAnchorName,
  BoneName,
  EasingName,
  FaceMorphName,
  IkEffectorName,
  MotionExecutionStatus,
  MotionPlan,
  MotionStep,
} from './types';

interface EulerDeg {
  x: number;
  y: number;
  z: number;
}

const DEG2RAD = Math.PI / 180;
const _anchorWorld = new THREE.Vector3();
const _targetWorld = new THREE.Vector3();
const _contactWorld = new THREE.Vector3();
const _localOffset = new THREE.Vector3();

function createZeroPose(): Record<BoneName, EulerDeg> {
  const pose = {} as Record<BoneName, EulerDeg>;
  for (const name of ALL_BONE_NAMES) {
    pose[name] = { x: 0, y: 0, z: 0 };
  }
  return pose;
}

function createZeroMorphs(): Record<FaceMorphName, number> {
  const m = {} as Record<FaceMorphName, number>;
  for (const name of ALL_FACE_MORPHS) {
    m[name] = 0;
  }
  return m;
}

function applyEasing(t: number, easing: EasingName = 'easeInOut'): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  switch (easing) {
    case 'linear':
      return c;
    case 'easeIn':
      return c * c * c;
    case 'easeOut':
      return 1 - Math.pow(1 - c, 3);
    case 'spring': {
      // Gentle overshoot spring curve settling smoothly at 1
      const c1 = 1.35;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
    }
    case 'easeInOut':
    default:
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }
}

export class MotionEngine {
  private rig: AvatarRig;
  private currentPose: Record<BoneName, EulerDeg> = createZeroPose();
  private targetPose: Record<BoneName, EulerDeg> = createZeroPose();
  private startPose: Record<BoneName, EulerDeg> = createZeroPose();

  private currentMorphs: Record<FaceMorphName, number> = createZeroMorphs();
  private startMorphs: Record<FaceMorphName, number> = createZeroMorphs();
  private currentRoot = { x: 0, y: 0, z: 0, yawDeg: 0 };
  private startRoot = { x: 0, y: 0, z: 0, yawDeg: 0 };

  private activePlan: MotionPlan | null = null;
  private stepIndex = 0;
  private stepElapsed = 0;
  private isReturningToIdle = false;
  private returnElapsed = 0;
  private returnDuration = 0.85;
  private clampedCount = 0;

  private elapsed = 0;
  private blinkTimer = 2.4;
  private speechEnvelope = 0;
  private blinkPhase = 0;
  private gazeTimer = 3.2;
  private gazeTarget = { x: 0, y: 0 };
  private gazeCurrent = { x: 0, y: 0 };

  private groundOffsetY = 0;
  private statusListener?: (status: MotionExecutionStatus) => void;
  private lastStatusEmit = 0;

  constructor(rig: AvatarRig, onStatusChange?: (status: MotionExecutionStatus) => void) {
    this.rig = rig;
    this.statusListener = onStatusChange;
  }

  public executePlan(rawPlan: MotionPlan): MotionExecutionStatus {
    // Priority check: ambient conversational motion NEVER interrupts an active explicit instruction
    if (
      rawPlan.priority === 'ambient' &&
      this.activePlan &&
      this.activePlan.priority === 'explicit'
    ) {
      return this.getStatus();
    }

    if (!rawPlan.supported && (!rawPlan.steps || rawPlan.steps.length === 0)) {
      const status: MotionExecutionStatus = {
        active: false,
        planId: rawPlan.id,
        summaryAr: rawPlan.summaryAr,
        currentStepLabelAr: '',
        stepIndex: 0,
        totalSteps: 0,
        progress: 0,
        priority: rawPlan.priority,
        supported: false,
        limitationAr: rawPlan.limitationAr || 'هذه الحركة غير مدعومة حالياً في هيكل المجسم.',
        clampedCount: 0,
      };
      this.statusListener?.(status);
      return status;
    }

    // Validate & clamp every step strictly against rig limits
    let clamps = 0;
    const sanitizedSteps: MotionStep[] = [];

    for (const step of (rawPlan.steps || []).slice(0, 14)) {
      const durationSec = THREE.MathUtils.clamp(Number(step.durationSec) || 1.0, 0.15, 12);
      const holdSec = THREE.MathUtils.clamp(Number(step.holdSec) || 0, 0, 15);
      const repeat = Math.max(1, Math.min(10, Math.round(Number(step.repeat) || 1)));

      const jointTargets = (step.jointTargets || [])
        .filter((jt) => BONE_NAME_SET.has(jt.bone))
        .map((jt) => {
          const out = { ...jt };
          if (jt.rx !== undefined) {
            const c = clampDeg(jt.bone, 'x', jt.rx);
            out.rx = c.value;
            if (c.clamped) clamps++;
          }
          if (jt.ry !== undefined) {
            const c = clampDeg(jt.bone, 'y', jt.ry);
            out.ry = c.value;
            if (c.clamped) clamps++;
          }
          if (jt.rz !== undefined) {
            const c = clampDeg(jt.bone, 'z', jt.rz);
            out.rz = c.value;
            if (c.clamped) clamps++;
          }
          if (jt.oscillate) {
            out.oscillate = {
              axis: jt.oscillate.axis === 'y' || jt.oscillate.axis === 'z' ? jt.oscillate.axis : 'x',
              ampDeg: THREE.MathUtils.clamp(Number(jt.oscillate.ampDeg) || 0, 0, 65),
              freqHz: THREE.MathUtils.clamp(Number(jt.oscillate.freqHz) || 1, 0.1, 6),
              phaseDeg: Number(jt.oscillate.phaseDeg) || 0,
            };
          }
          return out;
        });

      const ikTargets = (step.ikTargets || [])
        .filter((ik) => IK_EFFECTOR_SET.has(ik.effector))
        .map((ik) => ({
          effector: ik.effector as IkEffectorName,
          anchor: ik.anchor && BODY_ANCHOR_SET.has(ik.anchor) ? (ik.anchor as BodyAnchorName) : undefined,
          offset: ik.offset
            ? {
                x: THREE.MathUtils.clamp(Number(ik.offset.x) || 0, -0.6, 0.6),
                y: THREE.MathUtils.clamp(Number(ik.offset.y) || 0, -0.6, 0.6),
                z: THREE.MathUtils.clamp(Number(ik.offset.z) || 0, -0.6, 0.6),
              }
            : undefined,
          weight: THREE.MathUtils.clamp(ik.weight ?? 1, 0, 1),
        }));

      const faceTargets = (step.faceTargets || [])
        .filter((ft) => FACE_MORPH_SET.has(ft.morph))
        .map((ft) => ({
          morph: ft.morph as FaceMorphName,
          value: THREE.MathUtils.clamp(Number(ft.value) || 0, 0, 1),
          oscillateAmp: ft.oscillateAmp ? THREE.MathUtils.clamp(ft.oscillateAmp, 0, 0.6) : undefined,
          oscillateFreqHz: ft.oscillateFreqHz ? THREE.MathUtils.clamp(ft.oscillateFreqHz, 0.1, 6) : undefined,
        }));

      const rootOffset = step.rootOffset
        ? {
            x: THREE.MathUtils.clamp(Number(step.rootOffset.x) || 0, ROOT_OFFSET_LIMITS.x[0], ROOT_OFFSET_LIMITS.x[1]),
            y: THREE.MathUtils.clamp(Number(step.rootOffset.y) || 0, ROOT_OFFSET_LIMITS.y[0], ROOT_OFFSET_LIMITS.y[1]),
            z: THREE.MathUtils.clamp(Number(step.rootOffset.z) || 0, ROOT_OFFSET_LIMITS.z[0], ROOT_OFFSET_LIMITS.z[1]),
            yawDeg: THREE.MathUtils.clamp(Number(step.rootOffset.yawDeg) || 0, ROOT_OFFSET_LIMITS.yawDeg[0], ROOT_OFFSET_LIMITS.yawDeg[1]),
          }
        : undefined;

      sanitizedSteps.push({
        labelAr: step.labelAr || 'حركة',
        durationSec,
        holdSec,
        repeat,
        alternate: Boolean(step.alternate),
        easing: step.easing || 'easeInOut',
        maintainBalance: step.maintainBalance ?? true,
        jointTargets,
        ikTargets,
        faceTargets,
        rootOffset,
      });
    }

    if (sanitizedSteps.length === 0) {
      return this.getStatus();
    }

    // Snapshot current live pose so interrupting/chaining blends smoothly with ZERO snapping!
    this.snapshotStartState();

    this.activePlan = {
      ...rawPlan,
      steps: sanitizedSteps,
    };
    this.stepIndex = 0;
    this.stepElapsed = 0;
    this.isReturningToIdle = false;
    this.returnElapsed = 0;
    this.clampedCount = clamps;

    const status = this.getStatus();
    this.statusListener?.(status);
    return status;
  }

  public stopAndReturnToIdle(): void {
    if (!this.activePlan && !this.isReturningToIdle) return;
    this.snapshotStartState();
    this.activePlan = null;
    this.isReturningToIdle = true;
    this.returnElapsed = 0;
    this.emitStatus(true);
  }

  private snapshotStartState(): void {
    for (const name of ALL_BONE_NAMES) {
      this.startPose[name].x = this.currentPose[name].x;
      this.startPose[name].y = this.currentPose[name].y;
      this.startPose[name].z = this.currentPose[name].z;
    }
    for (const m of ALL_FACE_MORPHS) {
      this.startMorphs[m] = this.currentMorphs[m];
    }
    this.startRoot.x = this.currentRoot.x;
    this.startRoot.y = this.currentRoot.y;
    this.startRoot.z = this.currentRoot.z;
    this.startRoot.yawDeg = this.currentRoot.yawDeg;
  }

  public getStatus(): MotionExecutionStatus {
    if (this.activePlan) {
      const step = this.activePlan.steps[this.stepIndex];
      const totalDuration = step
        ? step.durationSec * (step.repeat || 1) + (step.holdSec || 0)
        : 1;
      const stepPct = Math.min(1, this.stepElapsed / Math.max(0.05, totalDuration));
      const overall = (this.stepIndex + stepPct) / Math.max(1, this.activePlan.steps.length);
      return {
        active: true,
        planId: this.activePlan.id,
        summaryAr: this.activePlan.summaryAr,
        currentStepLabelAr: step?.labelAr || '',
        stepIndex: this.stepIndex + 1,
        totalSteps: this.activePlan.steps.length,
        progress: THREE.MathUtils.clamp(overall, 0, 1),
        priority: this.activePlan.priority,
        supported: this.activePlan.supported,
        limitationAr: this.activePlan.limitationAr || null,
        clampedCount: this.clampedCount,
      };
    }
    return {
      active: this.isReturningToIdle,
      planId: null,
      summaryAr: this.isReturningToIdle ? 'العودة إلى وضعية الاسترخاء' : '',
      currentStepLabelAr: this.isReturningToIdle ? 'استقرار' : '',
      stepIndex: 0,
      totalSteps: 0,
      progress: this.isReturningToIdle ? Math.min(1, this.returnElapsed / this.returnDuration) : 0,
      priority: 'idle',
      supported: true,
      limitationAr: null,
      clampedCount: 0,
    };
  }

  private emitStatus(force = false): void {
    if (!this.statusListener) return;
    if (force || this.elapsed - this.lastStatusEmit > 0.08) {
      this.lastStatusEmit = this.elapsed;
      this.statusListener(this.getStatus());
    }
  }

  /**
   * Advances procedural idle, speech lip-sync, ambient speaking gestures,
   * dynamic motion plans, IK, and anatomical limits in one frame tick.
   */
  public update(
    rawDelta: number,
    options: { isSpeaking: boolean; isListening: boolean; speechLevel: number }
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDelta));
    this.elapsed += dt;
    const t = this.elapsed;

    // 1. Reset working target pose to natural relaxed standing idle
    for (const name of ALL_BONE_NAMES) {
      this.targetPose[name].x = 0;
      this.targetPose[name].y = 0;
      this.targetPose[name].z = 0;
    }

    // Subtle organic resting arm posture (relaxed at sides, elbows slightly soft)
    this.targetPose.upper_arm_right.z = -9;
    this.targetPose.upper_arm_right.x = -3;
    this.targetPose.forearm_right.x = -12;
    this.targetPose.upper_arm_left.z = 9;
    this.targetPose.upper_arm_left.x = -3;
    this.targetPose.forearm_left.x = -12;

    // Natural gentle relaxed finger curl
    for (const sfx of ['r', 'l'] as const) {
      this.targetPose[`thumb_${sfx}_1` as BoneName].x = -12;
      this.targetPose[`index_${sfx}_1` as BoneName].x = -14;
      this.targetPose[`index_${sfx}_2` as BoneName].x = -18;
      this.targetPose[`middle_${sfx}_1` as BoneName].x = -18;
      this.targetPose[`middle_${sfx}_2` as BoneName].x = -22;
      this.targetPose[`ring_${sfx}_1` as BoneName].x = -22;
      this.targetPose[`ring_${sfx}_2` as BoneName].x = -24;
      this.targetPose[`pinky_${sfx}_1` as BoneName].x = -26;
      this.targetPose[`pinky_${sfx}_2` as BoneName].x = -26;
    }

    // Subtle breathing & organic poise
    const breath = Math.sin(t * 1.45);
    this.targetPose.chest.x = breath * 1.8;
    this.targetPose.clavicle_right.z = -breath * 1.1;
    this.targetPose.clavicle_left.z = breath * 1.1;
    this.targetPose.spine_lower.z = Math.sin(t * 0.42) * 1.1;
    this.targetPose.head.z = Math.sin(t * 0.35 + 0.8) * 1.4;
    this.targetPose.head.x = breath * 0.8 - (options.isListening ? 2.5 : 0);

    // Subtle speaking ambient hand/head/torso expressiveness (only when no explicit motion overrides)
    if (options.isSpeaking && (!this.activePlan || this.activePlan.priority !== 'explicit')) {
      const energy = Math.min(1, options.speechLevel * 1.5 + 0.24);
      this.targetPose.head.x += Math.sin(t * 2.8) * 3.4 * energy;
      this.targetPose.head.y += Math.sin(t * 1.55 + 0.6) * 5.2 * energy;
      this.targetPose.head.z += Math.cos(t * 1.15) * 2.4 * energy;
      this.targetPose.spine_upper.x += Math.sin(t * 1.3) * 2.2 * energy;
      this.targetPose.upper_arm_right.x += -14 * energy + Math.sin(t * 2.1) * 6 * energy;
      this.targetPose.forearm_right.x += -32 * energy + Math.sin(t * 2.4 + 0.4) * 9 * energy;
      this.targetPose.upper_arm_left.x += -10 * energy + Math.cos(t * 1.9) * 5 * energy;
      this.targetPose.forearm_left.x += -25 * energy + Math.cos(t * 2.2) * 7 * energy;
    }

    // Natural eye micro-saccades
    this.gazeTimer -= dt;
    if (this.gazeTimer <= 0) {
      this.gazeTimer = 2.2 + Math.random() * 3.5;
      this.gazeTarget.x = (Math.random() - 0.5) * 6;
      this.gazeTarget.y = (Math.random() - 0.5) * 9;
    }
    this.gazeCurrent.x = THREE.MathUtils.damp(this.gazeCurrent.x, this.gazeTarget.x, 5, dt);
    this.gazeCurrent.y = THREE.MathUtils.damp(this.gazeCurrent.y, this.gazeTarget.y, 5, dt);
    this.targetPose.eye_left.x = this.gazeCurrent.x;
    this.targetPose.eye_left.y = this.gazeCurrent.y;
    this.targetPose.eye_right.x = this.gazeCurrent.x;
    this.targetPose.eye_right.y = this.gazeCurrent.y;

    // 2. Natural periodic blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && this.blinkPhase === 0) {
      this.blinkPhase = 0.001;
      this.blinkTimer = 3.0 + Math.random() * 3.4;
    }
    let blinkWeight = 0;
    if (this.blinkPhase > 0) {
      this.blinkPhase += dt * 7.5;
      if (this.blinkPhase >= Math.PI) {
        this.blinkPhase = 0;
      } else {
        blinkWeight = Math.sin(this.blinkPhase);
      }
    }

    // Working morph defaults
    const targetMorphs = createZeroMorphs();
    targetMorphs.smile = options.isSpeaking ? 0.24 : 0.14;
    targetMorphs.blink_left = blinkWeight;
    targetMorphs.blink_right = blinkWeight;

    // Working root defaults
    const targetRoot = { x: 0, y: 0, z: 0, yawDeg: 0 };

    // Pending IK solves for this frame
    const activeIks: Array<{ effector: IkEffectorName; anchor?: BodyAnchorName; offset?: { x: number; y: number; z: number }; weight: number }> = [];

    // 3. Apply Active Dynamic Motion Plan (sequential steps + simultaneous parts + repeat/oscillate/hold)
    let blendSpeed = 7.5;
    if (this.activePlan) {
      const step = this.activePlan.steps[this.stepIndex];
      if (step) {
        this.stepElapsed += dt;
        const repeat = step.repeat || 1;
        const moveDur = step.durationSec * repeat;
        const holdDur = step.holdSec || 0;
        const totalDur = moveDur + holdDur;

        let alpha: number;
        if (this.stepElapsed <= moveDur) {
          const cyclePos = (this.stepElapsed / step.durationSec) % 1;
          const isEvenCycle = Math.floor(this.stepElapsed / step.durationSec) % 2 === 1;
          let rawT = cyclePos;
          if (step.alternate && isEvenCycle) {
            rawT = 1 - cyclePos;
          }
          if (this.stepElapsed >= moveDur - dt) {
            rawT = step.alternate && repeat % 2 === 0 ? 0 : 1;
          }
          alpha = applyEasing(rawT, step.easing);
        } else {
          alpha = step.alternate && repeat % 2 === 0 ? 0 : 1;
        }

        // Joint targets interpolated smoothly from step start pose + continuous oscillation
        if (step.jointTargets) {
          for (const jt of step.jointTargets) {
            const start = this.startPose[jt.bone];
            let tx = jt.rx !== undefined ? THREE.MathUtils.lerp(start.x, jt.rx, alpha) : this.targetPose[jt.bone].x;
            let ty = jt.ry !== undefined ? THREE.MathUtils.lerp(start.y, jt.ry, alpha) : this.targetPose[jt.bone].y;
            let tz = jt.rz !== undefined ? THREE.MathUtils.lerp(start.z, jt.rz, alpha) : this.targetPose[jt.bone].z;

            if (jt.oscillate) {
              const phase = ((jt.oscillate.phaseDeg || 0) * Math.PI) / 180;
              const osc = Math.sin(this.stepElapsed * Math.PI * 2 * jt.oscillate.freqHz + phase) * jt.oscillate.ampDeg * Math.min(1, alpha * 1.4);
              if (jt.oscillate.axis === 'x') tx += osc;
              else if (jt.oscillate.axis === 'y') ty += osc;
              else tz += osc;
            }

            const cx = clampDeg(jt.bone, 'x', tx).value;
            const cy = clampDeg(jt.bone, 'y', ty).value;
            const cz = clampDeg(jt.bone, 'z', tz).value;

            this.targetPose[jt.bone].x = cx;
            this.targetPose[jt.bone].y = cy;
            this.targetPose[jt.bone].z = cz;
          }
        }

        // IK targets blended by step progress alpha
        if (step.ikTargets) {
          for (const ik of step.ikTargets) {
            activeIks.push({
              effector: ik.effector,
              anchor: ik.anchor,
              offset: ik.offset,
              weight: (ik.weight ?? 1) * THREE.MathUtils.clamp(alpha, 0, 1),
            });
          }
        }

        // Facial morph targets
        if (step.faceTargets) {
          for (const ft of step.faceTargets) {
            const osc =
              ft.oscillateAmp && ft.oscillateFreqHz
                ? Math.sin(this.stepElapsed * Math.PI * 2 * ft.oscillateFreqHz) * ft.oscillateAmp
                : 0;
            const desired = THREE.MathUtils.clamp(ft.value + osc, 0, 1);
            targetMorphs[ft.morph] = THREE.MathUtils.lerp(this.startMorphs[ft.morph], desired, alpha);
          }
        }

        // Root locomotion / yaw / crouch
        if (step.rootOffset) {
          targetRoot.x = THREE.MathUtils.lerp(this.startRoot.x, step.rootOffset.x ?? 0, alpha);
          targetRoot.y = THREE.MathUtils.lerp(this.startRoot.y, step.rootOffset.y ?? 0, alpha);
          targetRoot.z = THREE.MathUtils.lerp(this.startRoot.z, step.rootOffset.z ?? 0, alpha);
          targetRoot.yawDeg = THREE.MathUtils.lerp(this.startRoot.yawDeg, step.rootOffset.yawDeg ?? 0, alpha);
        }

        // Subtle automatic balance counter-shift when leaning or lifting a leg
        if (step.maintainBalance !== false) {
          const rightLegLift = Math.max(0, -this.targetPose.thigh_right.x);
          const leftLegLift = Math.max(0, -this.targetPose.thigh_left.x);
          if (rightLegLift > 10 || leftLegLift > 10) {
            const shift = ((rightLegLift - leftLegLift) / 90) * 0.08;
            targetRoot.x += shift;
            this.targetPose.pelvis.z += ((leftLegLift - rightLegLift) / 90) * 8;
          }
          const spinePitch = this.targetPose.spine_lower.x + this.targetPose.spine_upper.x;
          if (spinePitch > 12) {
            targetRoot.z -= Math.min(0.08, (spinePitch - 12) * 0.002);
          }
        }

        blendSpeed = 14;
        this.emitStatus(false);

        // Advance sequence when step + hold finishes
        if (this.stepElapsed >= totalDur) {
          if (this.stepIndex < this.activePlan.steps.length - 1) {
            this.snapshotStartState();
            this.stepIndex++;
            this.stepElapsed = 0;
            this.emitStatus(true);
          } else {
            const shouldReturn = this.activePlan.returnToIdle !== false;
            this.snapshotStartState();
            this.activePlan = null;
            if (shouldReturn) {
              this.isReturningToIdle = true;
              this.returnElapsed = 0;
            }
            this.emitStatus(true);
          }
        }
      }
    } else if (this.isReturningToIdle) {
      this.returnElapsed += dt;
      const alpha = applyEasing(this.returnElapsed / this.returnDuration, 'easeInOut');
      for (const name of ALL_BONE_NAMES) {
        this.targetPose[name].x = THREE.MathUtils.lerp(this.startPose[name].x, this.targetPose[name].x, alpha);
        this.targetPose[name].y = THREE.MathUtils.lerp(this.startPose[name].y, this.targetPose[name].y, alpha);
        this.targetPose[name].z = THREE.MathUtils.lerp(this.startPose[name].z, this.targetPose[name].z, alpha);
      }
      if (this.returnElapsed >= this.returnDuration) {
        this.isReturningToIdle = false;
        this.emitStatus(true);
      } else {
        this.emitStatus(false);
      }
    }

    // 4. Real-time Audio Speech Lip Synchronization (layered cleanly on top of jaw & mouth!)
    // Natural speech envelope: fast attack so open syllables open clearly,
    // slower decay so the mouth settles instead of vibrating, and a full
    // close at pauses. No artificial periodic wobble.
    const envelopeTarget = options.isSpeaking
      ? THREE.MathUtils.clamp(options.speechLevel * 1.65, 0, 1)
      : 0;
    const envelopeRate = envelopeTarget > this.speechEnvelope ? 18 : 7;
    this.speechEnvelope = THREE.MathUtils.damp(
      this.speechEnvelope,
      envelopeTarget,
      envelopeRate,
      dt
    );
    if (envelopeTarget < 0.02 && this.speechEnvelope < 0.02) {
      this.speechEnvelope = 0;
    }
    if (this.speechEnvelope > 0.012) {
      const openAmt = this.speechEnvelope;
      this.targetPose.jaw.x = Math.max(this.targetPose.jaw.x, openAmt * 15);
      targetMorphs.mouth_open = Math.max(targetMorphs.mouth_open, openAmt * 0.78);
      targetMorphs.mouth_round = Math.max(targetMorphs.mouth_round, openAmt * 0.35);
      targetMorphs.mouth_wide = Math.max(targetMorphs.mouth_wide, openAmt * 0.3);
      // Subtle expressive brow lift accompanying vocal emphasis
      const browBoost = openAmt * 0.12;
      targetMorphs.brow_raise_left = Math.max(targetMorphs.brow_raise_left, browBoost);
      targetMorphs.brow_raise_right = Math.max(targetMorphs.brow_raise_right, browBoost);
    }

    // 5. Damp all bones smoothly toward target pose & enforce physiological limits
    for (const name of ALL_BONE_NAMES) {
      if (name === 'root') continue;
      const cur = this.currentPose[name];
      const tgt = this.targetPose[name];
      cur.x = THREE.MathUtils.damp(cur.x, tgt.x, blendSpeed, dt);
      cur.y = THREE.MathUtils.damp(cur.y, tgt.y, blendSpeed, dt);
      cur.z = THREE.MathUtils.damp(cur.z, tgt.z, blendSpeed, dt);

      if (this.rig.applyBoneDelta) {
        this.rig.applyBoneDelta(name, cur.x, cur.y, cur.z);
      } else {
        const bone = this.rig.bones[name];
        bone.rotation.set(cur.x * DEG2RAD, cur.y * DEG2RAD, cur.z * DEG2RAD, 'XYZ');
      }
    }

    // Apply damped root position & yaw
    this.currentRoot.x = THREE.MathUtils.damp(this.currentRoot.x, targetRoot.x, blendSpeed * 0.7, dt);
    this.currentRoot.y = THREE.MathUtils.damp(this.currentRoot.y, targetRoot.y, blendSpeed * 0.7, dt);
    this.currentRoot.z = THREE.MathUtils.damp(this.currentRoot.z, targetRoot.z, blendSpeed * 0.7, dt);
    this.currentRoot.yawDeg = THREE.MathUtils.damp(this.currentRoot.yawDeg, targetRoot.yawDeg, blendSpeed * 0.7, dt);

    // Root X/Z/Yaw move freely; positive Y supports athletic jumps while grounding handles lowering
    const jumpLiftY = Math.max(0, this.currentRoot.y);
    this.rig.root.rotation.y = this.currentRoot.yawDeg * DEG2RAD;

    // Reset vertical offset to jumpLiftY before measuring true lowest body contact point
    if (this.rig.isExternal) {
      this.rig.root.position.set(this.currentRoot.x, jumpLiftY, this.currentRoot.z);
    } else {
      this.rig.root.position.set(this.currentRoot.x, jumpLiftY, this.currentRoot.z);
      this.rig.bones.pelvis.position.y = this.rig.basePelvisY;
    }
    this.rig.root.updateMatrixWorld(true);

    let minContactY = Infinity;
    const sampleContact = (obj: THREE.Object3D, lx: number, ly: number, lz: number) => {
      if (obj.name === 'dummy_fallback_bone') return;
      _localOffset.set(lx, ly, lz);
      _contactWorld.copy(_localOffset).applyMatrix4(obj.matrixWorld);
      if (_contactWorld.y < minContactY) minContactY = _contactWorld.y;
    };

    if (this.rig.isExternal) {
      // Sample external bone world positions directly in pure world meters (scale-safe!)
      const sampleBoneWorldY = (b: THREE.Object3D, subtractMeters: number) => {
        if (b.name === 'dummy_fallback_bone') return;
        b.getWorldPosition(_contactWorld);
        const y = _contactWorld.y - subtractMeters;
        if (y < minContactY) minContactY = y;
      };
      sampleBoneWorldY(this.rig.bones.foot_right, 0.085);
      sampleBoneWorldY(this.rig.bones.foot_left, 0.085);
      sampleBoneWorldY(this.rig.bones.toe_right, 0.02);
      sampleBoneWorldY(this.rig.bones.toe_left, 0.02);
      sampleBoneWorldY(this.rig.bones.shin_right, 0.05);
      sampleBoneWorldY(this.rig.bones.shin_left, 0.05);
      sampleBoneWorldY(this.rig.bones.pelvis, 0.075);
      sampleBoneWorldY(this.rig.bones.hand_right, 0.045);
      sampleBoneWorldY(this.rig.bones.hand_left, 0.045);
      sampleBoneWorldY(this.rig.anchors.forehead, 0.02);
    } else {
      // Heels, soles, toes
      sampleContact(this.rig.bones.foot_right, 0, -0.088, -0.025);
      sampleContact(this.rig.bones.foot_right, 0, -0.088, 0.05);
      sampleContact(this.rig.bones.foot_left, 0, -0.088, -0.025);
      sampleContact(this.rig.bones.foot_left, 0, -0.088, 0.05);
      sampleContact(this.rig.bones.toe_right, 0, -0.018, 0.03);
      sampleContact(this.rig.bones.toe_left, 0, -0.018, 0.03);
      // Knees (for kneeling, prayer Tashahhud, Sujood, lunges)
      sampleContact(this.rig.bones.shin_right, 0, -0.052, 0.02);
      sampleContact(this.rig.bones.shin_left, 0, -0.052, 0.02);
      // Pelvis base (for sitting on the floor)
      sampleContact(this.rig.bones.pelvis, 0, -0.075, 0);
      // Hands & forehead (for Sujood / push-ups / floor stretches)
      sampleContact(this.rig.bones.hand_right, 0, -0.055, 0);
      sampleContact(this.rig.bones.hand_left, 0, -0.055, 0);
      sampleContact(this.rig.anchors.forehead, 0, -0.022, 0);
    }

    // Desired shift relative to jumpLiftY so lowest contact touches y = jumpLiftY (never sinks below y=0!)
    const targetShift = Number.isFinite(minContactY) ? -(minContactY - jumpLiftY) : 0;
    const clampedShift = THREE.MathUtils.clamp(targetShift, -this.rig.basePelvisY + 0.04, 0.25);
    this.groundOffsetY = THREE.MathUtils.damp(this.groundOffsetY, clampedShift, 18, dt);

    if (this.rig.isExternal) {
      this.rig.root.position.y = jumpLiftY + this.groundOffsetY;
    } else {
      this.rig.bones.pelvis.position.y = this.rig.basePelvisY + this.groundOffsetY;
    }

    // 6. Solve real-time 2-bone analytical IK after FK (for built-in rig whose bones point along local -Y)
    if (activeIks.length > 0 && !this.rig.isExternal) {
      this.rig.root.updateMatrixWorld(true);
      for (const ik of activeIks) {
        if (ik.anchor) {
          this.rig.anchors[ik.anchor].getWorldPosition(_anchorWorld);
          _targetWorld.copy(_anchorWorld);
        } else {
          this.rig.bones.chest.getWorldPosition(_targetWorld);
        }
        if (ik.offset) {
          _targetWorld.x += ik.offset.x;
          _targetWorld.y += ik.offset.y;
          _targetWorld.z += ik.offset.z;
        }
        solveTwoBoneIK(this.rig, ik.effector, _targetWorld, ik.weight);
      }
    } else if (activeIks.length > 0 && this.rig.isExternal && this.rig.applyBoneDelta) {
      // Friendly anatomical reaching fallback for external VRM/GLB humanoids when IK targets are requested
      for (const ik of activeIks) {
        const w = THREE.MathUtils.clamp(ik.weight, 0, 1);
        if (ik.effector === 'right_hand' || ik.effector === 'left_hand') {
          const isR = ik.effector === 'right_hand';
          const sgn = isR ? -1 : 1;
          const upBone: BoneName = isR ? 'upper_arm_right' : 'upper_arm_left';
          const loBone: BoneName = isR ? 'forearm_right' : 'forearm_left';
          let uRx = -45;
          let uRz = sgn * 8;
          let lRx = -80;
          if (ik.anchor === 'heart' || ik.anchor === 'chest') {
            uRx = -52; uRz = sgn * 10; lRx = -98;
          } else if (ik.anchor === 'forehead' || ik.anchor === 'head_top' || ik.anchor === 'above_head') {
            uRx = ik.anchor === 'above_head' ? -155 : -118; uRz = sgn * 16; lRx = ik.anchor === 'above_head' ? -18 : -88;
          } else if (ik.anchor === 'right_knee' || ik.anchor === 'left_knee') {
            uRx = -65; uRz = sgn * 6; lRx = -24;
          } else if (ik.anchor === 'chin' || ik.anchor === 'mouth' || ik.anchor === 'right_cheek' || ik.anchor === 'left_cheek') {
            uRx = -78; uRz = sgn * 12; lRx = -105;
          } else if (ik.anchor === 'waist' || ik.anchor === 'stomach') {
            uRx = -28; uRz = sgn * 24; lRx = -74;
          }
          this.rig.applyBoneDelta(
            upBone,
            THREE.MathUtils.lerp(this.currentPose[upBone].x, uRx, w),
            this.currentPose[upBone].y,
            THREE.MathUtils.lerp(this.currentPose[upBone].z, uRz, w)
          );
          this.rig.applyBoneDelta(
            loBone,
            THREE.MathUtils.lerp(this.currentPose[loBone].x, lRx, w),
            this.currentPose[loBone].y,
            this.currentPose[loBone].z
          );
        }
      }
    }

    // 7. Smoothly damp facial morph targets & apply
    for (const m of ALL_FACE_MORPHS) {
      this.currentMorphs[m] = THREE.MathUtils.damp(this.currentMorphs[m], targetMorphs[m], 14, dt);
    }
    this.rig.morphTargets.apply(this.currentMorphs);

    // 7b. Tick external physics (e.g., VRM SpringBones for flowing hair & clothes)
    this.rig.tickExternal?.(dt);

    // 8. Refresh skeleton debug overlay if active
    const updateLines = this.rig.skeletonHelper.userData.updateLines as (() => void) | undefined;
    if (updateLines) updateLines();
  }
}
