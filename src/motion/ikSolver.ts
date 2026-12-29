import * as THREE from 'three';
import type { BodyAnchorName, BoneName, IkEffectorName } from './types';
import { BONE_LIMITS_DEG } from './rigManifest';

/**
 * Reusable zero-GC math scratch objects for real-time 2-bone analytical IK.
 */
const _shoulderWorld = new THREE.Vector3();
const _elbowWorld = new THREE.Vector3();
const _wristWorld = new THREE.Vector3();
const _targetWorld = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _poleWorld = new THREE.Vector3();
const _parentQuatInv = new THREE.Quaternion();
const _localDir = new THREE.Vector3();
const _localPole = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _planeNormal = new THREE.Vector3();
const _upperTargetDir = new THREE.Vector3();
const _bendAxis = new THREE.Vector3();
const _desiredUpperQuat = new THREE.Quaternion();
const _desiredElbowQuat = new THREE.Quaternion();
const _tempEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _down = new THREE.Vector3(0, -1, 0);
const _upperX = new THREE.Vector3();
const _upperY = new THREE.Vector3();
const _upperZ = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();

export interface ExternalAvatarMeta {
  fileName: string;
  format: 'VRM' | 'GLB';
  mappedBonesCount: number;
  morphsCount: number;
  expressionsCount: number;
  hasSpringBones: boolean;
}

export interface AvatarRig {
  root: THREE.Group;
  bones: Record<BoneName, THREE.Object3D>;
  anchors: Record<BodyAnchorName, THREE.Object3D>;
  morphTargets: {
    meshes: THREE.Mesh[];
    apply: (weights: Record<string, number>) => void;
  };
  skeletonHelper: THREE.SkeletonHelper | THREE.Group;
  limbLengths: {
    upperArm: number;
    forearm: number;
    thigh: number;
    shin: number;
  };
  basePelvisY: number;
  isExternal?: boolean;
  externalMeta?: ExternalAvatarMeta;
  applyBoneDelta?: (bone: BoneName, rxDeg: number, ryDeg: number, rzDeg: number) => void;
  tickExternal?: (dt: number) => void;
  getHeadWorldY?: () => number;
  dispose: () => void;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Analytical 2-bone limb IK solver (upper + lower segment, pointing along local -Y at rest).
 * Smoothly blends with the current FK rotation via `weight` (0..1) and enforces joint limits.
 */
export function solveTwoBoneIK(
  rig: AvatarRig,
  effector: IkEffectorName,
  targetWorldPos: THREE.Vector3,
  weight: number
): void {
  if (weight <= 0.001) return;

  const isArm = effector === 'right_hand' || effector === 'left_hand';
  const isRight = effector === 'right_hand' || effector === 'right_foot';

  const upperName: BoneName = isArm
    ? isRight
      ? 'upper_arm_right'
      : 'upper_arm_left'
    : isRight
      ? 'thigh_right'
      : 'thigh_left';
  const lowerName: BoneName = isArm
    ? isRight
      ? 'forearm_right'
      : 'forearm_left'
    : isRight
      ? 'shin_right'
      : 'shin_left';
  const endName: BoneName = isArm
    ? isRight
      ? 'hand_right'
      : 'hand_left'
    : isRight
      ? 'foot_right'
      : 'foot_left';

  const upper = rig.bones[upperName];
  const lower = rig.bones[lowerName];
  const end = rig.bones[endName];
  const parent = upper.parent;
  if (!parent) return;

  parent.updateMatrixWorld(true);
  upper.getWorldPosition(_shoulderWorld);
  lower.getWorldPosition(_elbowWorld);
  end.getWorldPosition(_wristWorld);

  const l1 = isArm ? rig.limbLengths.upperArm : rig.limbLengths.thigh;
  const l2 = isArm ? rig.limbLengths.forearm : rig.limbLengths.shin;

  _targetWorld.copy(targetWorldPos);
  _toTarget.subVectors(_targetWorld, _shoulderWorld);
  const rawDist = _toTarget.length();
  if (rawDist < 1e-4) return;

  // Clamp reachable distance cleanly inside joint singularities
  const minReach = Math.max(0.08, Math.abs(l1 - l2) + 0.04);
  const maxReach = l1 + l2 - 0.015;
  const dist = THREE.MathUtils.clamp(rawDist, minReach, maxReach);

  // Convert target vector into parent local space
  parent.getWorldQuaternion(_parentQuatInv).invert();
  _localDir.copy(_toTarget).normalize().applyQuaternion(_parentQuatInv).normalize();

  // Pole vector in world space -> parent local space
  // Elbows naturally point outward & slightly backward; knees point forward (+Z).
  if (isArm) {
    _poleWorld.set(isRight ? -0.9 : 0.9, -0.35, -0.55).normalize();
  } else {
    _poleWorld.set(isRight ? -0.15 : 0.15, 0.0, 1.0).normalize();
  }
  _localPole.copy(_poleWorld).applyQuaternion(_parentQuatInv).normalize();

  // Law of cosines for shoulder/hip deflection angle and elbow/knee bend angle
  const cosAngleA = THREE.MathUtils.clamp(
    (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist),
    -1,
    1
  );
  const angleA = Math.acos(cosAngleA);

  const cosAngleB = THREE.MathUtils.clamp(
    (l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2),
    -1,
    1
  );
  const kneeOrElbowBend = Math.PI - Math.acos(cosAngleB);

  // Build bend plane normal perpendicular to target direction and pole vector
  _planeNormal.crossVectors(_localDir, _localPole);
  if (_planeNormal.lengthSq() < 1e-5) {
    _planeNormal.set(1, 0, 0);
  } else {
    _planeNormal.normalize();
  }

  // Upper segment direction rotated away from target by angleA in the bend plane
  // For arms (pole behind/out), bend direction bends elbow toward pole (+pole)
  _axis.crossVectors(_planeNormal, _localDir).normalize();
  _upperTargetDir
    .copy(_localDir)
    .multiplyScalar(Math.cos(angleA))
    .addScaledVector(_axis, Math.sin(angleA))
    .normalize();

  // Ensure upper segment points along -Y of the desired basis
  _upperY.copy(_upperTargetDir).negate().normalize(); // bone +Y points opposite to limb
  // Bend side for elbow hinge: local +X aligns so rotating by -bend (arm) or +bend (leg) moves distal toward target
  if (isArm) {
    // Rotate forearm toward +Z (negative rx)
    _bendAxis.crossVectors(_upperTargetDir, _localDir);
    if (_bendAxis.lengthSq() < 1e-5) {
      _bendAxis.copy(_planeNormal).negate();
    } else {
      _bendAxis.normalize();
    }
    // We want forearm to bend toward local -rx (forward): cross(-limbDir, -Z) = X
    _upperX.copy(_bendAxis).negate();
  } else {
    // Knees bend backward (+rx)
    _bendAxis.crossVectors(_upperTargetDir, _localDir);
    if (_bendAxis.lengthSq() < 1e-5) {
      _bendAxis.copy(_planeNormal);
    } else {
      _bendAxis.normalize();
    }
    _upperX.copy(_bendAxis);
  }

  _upperZ.crossVectors(_upperX, _upperY);
  if (_upperZ.lengthSq() < 1e-5) {
    _desiredUpperQuat.setFromUnitVectors(_down, _upperTargetDir);
  } else {
    _upperZ.normalize();
    _upperX.crossVectors(_upperY, _upperZ).normalize();
    _basisMat.makeBasis(_upperX, _upperY, _upperZ);
    _desiredUpperQuat.setFromRotationMatrix(_basisMat);
  }

  // Clamp upper joint Euler within anatomical limits
  _tempEuler.setFromQuaternion(_desiredUpperQuat, 'XYZ');
  const uLim = BONE_LIMITS_DEG[upperName];
  _tempEuler.x = THREE.MathUtils.clamp(_tempEuler.x, uLim.rx[0] * DEG2RAD, uLim.rx[1] * DEG2RAD);
  _tempEuler.y = THREE.MathUtils.clamp(_tempEuler.y, uLim.ry[0] * DEG2RAD, uLim.ry[1] * DEG2RAD);
  _tempEuler.z = THREE.MathUtils.clamp(_tempEuler.z, uLim.rz[0] * DEG2RAD, uLim.rz[1] * DEG2RAD);
  _desiredUpperQuat.setFromEuler(_tempEuler);

  // Clamp elbow / knee hinge angle
  const lLim = BONE_LIMITS_DEG[lowerName];
  const bendDeg = isArm
    ? THREE.MathUtils.clamp(-kneeOrElbowBend * RAD2DEG, lLim.rx[0], lLim.rx[1])
    : THREE.MathUtils.clamp(kneeOrElbowBend * RAD2DEG, lLim.rx[0], lLim.rx[1]);

  _tempEuler.set(bendDeg * DEG2RAD, 0, 0, 'XYZ');
  _desiredElbowQuat.setFromEuler(_tempEuler);

  const t = THREE.MathUtils.clamp(weight, 0, 1);
  upper.quaternion.slerp(_desiredUpperQuat, t);
  lower.quaternion.slerp(_desiredElbowQuat, t);
  upper.updateMatrixWorld(true);
}
