import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import { ALL_BONE_NAMES } from './rigManifest';
import type { BodyAnchorName, BoneName } from './types';
import type { AvatarRig, ExternalAvatarMeta } from './ikSolver';

const DEG2RAD = Math.PI / 180;

interface BoneRetargetRecord {
  node: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  parentWorldRestInv: THREE.Quaternion;
  parentWorldRest: THREE.Quaternion;
}

const VRM_BONE_MAP: Partial<Record<BoneName, VRMHumanBoneName>> = {
  pelvis: 'hips',
  spine_lower: 'spine',
  spine_upper: 'chest',
  chest: 'upperChest',
  neck: 'neck',
  head: 'head',
  eye_left: 'leftEye',
  eye_right: 'rightEye',
  jaw: 'jaw',

  clavicle_right: 'rightShoulder',
  upper_arm_right: 'rightUpperArm',
  forearm_right: 'rightLowerArm',
  hand_right: 'rightHand',

  thumb_r_1: 'rightThumbMetacarpal',
  thumb_r_2: 'rightThumbProximal',
  index_r_1: 'rightIndexProximal',
  index_r_2: 'rightIndexIntermediate',
  middle_r_1: 'rightMiddleProximal',
  middle_r_2: 'rightMiddleIntermediate',
  ring_r_1: 'rightRingProximal',
  ring_r_2: 'rightRingIntermediate',
  pinky_r_1: 'rightLittleProximal',
  pinky_r_2: 'rightLittleIntermediate',

  clavicle_left: 'leftShoulder',
  upper_arm_left: 'leftUpperArm',
  forearm_left: 'leftLowerArm',
  hand_left: 'leftHand',

  thumb_l_1: 'leftThumbMetacarpal',
  thumb_l_2: 'leftThumbProximal',
  index_l_1: 'leftIndexProximal',
  index_l_2: 'leftIndexIntermediate',
  middle_l_1: 'leftMiddleProximal',
  middle_l_2: 'leftMiddleIntermediate',
  ring_l_1: 'leftRingProximal',
  ring_l_2: 'leftRingIntermediate',
  pinky_l_1: 'leftLittleProximal',
  pinky_l_2: 'leftLittleIntermediate',

  thigh_right: 'rightUpperLeg',
  shin_right: 'rightLowerLeg',
  foot_right: 'rightFoot',
  toe_right: 'rightToes',

  thigh_left: 'leftUpperLeg',
  shin_left: 'leftLowerLeg',
  foot_left: 'leftFoot',
  toe_left: 'leftToes',
};

// Broad fuzzy aliases for 3ds Max Biped (Rocketbox), Mixamo, Avaturn,
// Character Creator, Blender Rigify, Unreal & glTF
const GLB_BONE_ALIASES: Partial<Record<BoneName, string[]>> = {
  pelvis: ['bip01pelvis', 'hips', 'pelvis', 'root_hips', 'cc_base_hip', 'hip'],
  spine_lower: ['bip01spine', 'spine', 'spine1', 'spine01', 'spine_01', 'cc_base_waist', 'lower_spine'],
  spine_upper: ['bip01spine1', 'spine2', 'spine02', 'spine_02', 'chest', 'cc_base_spine01', 'spine_upper'],
  chest: ['bip01spine2', 'upperchest', 'upper_chest', 'spine3', 'spine03', 'spine_03', 'cc_base_spine02', 'torso'],
  neck: ['bip01neck', 'neck', 'neck1', 'neck_01', 'cc_base_necktwist01'],
  head: ['bip01head', 'head', 'cc_base_head'],
  eye_left: ['bip01leye', 'lefteye', 'eye_l', 'eyel', 'cc_base_l_eye', 'left_eye'],
  eye_right: ['bip01reye', 'righteye', 'eye_r', 'eyer', 'cc_base_r_eye', 'right_eye'],
  jaw: ['bip01mjaw', 'jaw', 'cc_base_jawroot', 'chin'],

  clavicle_right: ['bip01rclavicle', 'rightshoulder', 'clavicle_r', 'shoulder_r', 'r_clavicle', 'cc_base_r_clavicle', 'rightclavicle'],
  upper_arm_right: ['bip01rupperarm', 'rightarm', 'rightupperarm', 'upper_arm_r', 'upperarm_r', 'r_upperarm', 'cc_base_r_upperarm', 'arm_r'],
  forearm_right: ['bip01rforearm', 'rightforearm', 'rightlowerarm', 'forearm_r', 'lowerarm_r', 'r_forearm', 'cc_base_r_forearm'],
  hand_right: ['bip01rhand', 'righthand', 'hand_r', 'r_hand', 'cc_base_r_hand', 'wrist_r'],

  thumb_r_1: ['bip01rfinger0', 'righthandthumb1', 'thumb_01_r', 'r_thumb1', 'cc_base_r_thumb1', 'rightthumbmetacarpal'],
  thumb_r_2: ['bip01rfinger01', 'righthandthumb2', 'thumb_02_r', 'r_thumb2', 'cc_base_r_thumb2', 'rightthumbproximal'],
  index_r_1: ['bip01rfinger1', 'righthandindex1', 'index_01_r', 'r_index1', 'cc_base_r_index1', 'rightindexproximal'],
  index_r_2: ['bip01rfinger11', 'righthandindex2', 'index_02_r', 'r_index2', 'cc_base_r_index2', 'rightindexintermediate'],
  middle_r_1: ['bip01rfinger2', 'righthandmiddle1', 'middle_01_r', 'r_mid1', 'cc_base_r_mid1', 'rightmiddleproximal'],
  middle_r_2: ['bip01rfinger21', 'righthandmiddle2', 'middle_02_r', 'r_mid2', 'cc_base_r_mid2', 'rightmiddleintermediate'],
  ring_r_1: ['bip01rfinger3', 'righthandring1', 'ring_01_r', 'r_ring1', 'cc_base_r_ring1', 'rightringproximal'],
  ring_r_2: ['bip01rfinger31', 'righthandring2', 'ring_02_r', 'r_ring2', 'cc_base_r_ring2', 'rightringintermediate'],
  pinky_r_1: ['bip01rfinger4', 'righthandpinky1', 'pinky_01_r', 'little_01_r', 'r_pinky1', 'cc_base_r_pinky1', 'rightlittleproximal'],
  pinky_r_2: ['bip01rfinger41', 'righthandpinky2', 'pinky_02_r', 'little_02_r', 'r_pinky2', 'cc_base_r_pinky2', 'rightlittleintermediate'],

  clavicle_left: ['bip01lclavicle', 'leftshoulder', 'clavicle_l', 'shoulder_l', 'l_clavicle', 'cc_base_l_clavicle', 'leftclavicle'],
  upper_arm_left: ['bip01lupperarm', 'leftarm', 'leftupperarm', 'upper_arm_l', 'upperarm_l', 'l_upperarm', 'cc_base_l_upperarm', 'arm_l'],
  forearm_left: ['bip01lforearm', 'leftforearm', 'leftlowerarm', 'forearm_l', 'lowerarm_l', 'l_forearm', 'cc_base_l_forearm'],
  hand_left: ['bip01lhand', 'lefthand', 'hand_l', 'l_hand', 'cc_base_l_hand', 'wrist_l'],

  thumb_l_1: ['bip01lfinger0', 'lefthandthumb1', 'thumb_01_l', 'l_thumb1', 'cc_base_l_thumb1', 'leftthumbmetacarpal'],
  thumb_l_2: ['bip01lfinger01', 'lefthandthumb2', 'thumb_02_l', 'l_thumb2', 'cc_base_l_thumb2', 'leftthumbproximal'],
  index_l_1: ['bip01lfinger1', 'lefthandindex1', 'index_01_l', 'l_index1', 'cc_base_l_index1', 'leftindexproximal'],
  index_l_2: ['bip01lfinger11', 'lefthandindex2', 'index_02_l', 'l_index2', 'cc_base_l_index2', 'leftindexintermediate'],
  middle_l_1: ['bip01lfinger2', 'lefthandmiddle1', 'middle_01_l', 'l_mid1', 'cc_base_l_mid1', 'leftmiddleproximal'],
  middle_l_2: ['bip01lfinger21', 'lefthandmiddle2', 'middle_02_l', 'l_mid2', 'cc_base_l_mid2', 'leftmiddleintermediate'],
  ring_l_1: ['bip01lfinger3', 'lefthandring1', 'ring_01_l', 'l_ring1', 'cc_base_l_ring1', 'leftringproximal'],
  ring_l_2: ['bip01lfinger31', 'lefthandring2', 'ring_02_l', 'l_ring2', 'cc_base_l_ring2', 'leftringintermediate'],
  pinky_l_1: ['bip01lfinger4', 'lefthandpinky1', 'pinky_01_l', 'little_01_l', 'l_pinky1', 'cc_base_l_pinky1', 'leftlittleproximal'],
  pinky_l_2: ['bip01lfinger41', 'lefthandpinky2', 'pinky_02_l', 'little_02_l', 'l_pinky2', 'cc_base_l_pinky2', 'leftlittleintermediate'],

  thigh_right: ['bip01rthigh', 'rightupleg', 'rightupperleg', 'thigh_r', 'upperleg_r', 'r_thigh', 'cc_base_r_thigh', 'rightthigh'],
  shin_right: ['bip01rcalf', 'rightleg', 'rightlowerleg', 'shin_r', 'calf_r', 'lowerleg_r', 'r_calf', 'cc_base_r_calf'],
  foot_right: ['bip01rfoot', 'rightfoot', 'foot_r', 'r_foot', 'cc_base_r_foot', 'ankle_r'],
  toe_right: ['bip01rtoe0', 'righttoebase', 'righttoes', 'toe_r', 'toes_r', 'r_toebase', 'cc_base_r_toebase'],

  thigh_left: ['bip01lthigh', 'leftupleg', 'leftupperleg', 'thigh_l', 'upperleg_l', 'l_thigh', 'cc_base_l_thigh', 'leftthigh'],
  shin_left: ['bip01lcalf', 'leftleg', 'leftlowerleg', 'shin_l', 'calf_l', 'lowerleg_l', 'l_calf', 'cc_base_l_calf'],
  foot_left: ['bip01lfoot', 'leftfoot', 'foot_l', 'l_foot', 'cc_base_l_foot', 'ankle_l'],
  toe_left: ['bip01ltoe0', 'lefttoebase', 'lefttoes', 'toe_l', 'toes_l', 'l_toebase', 'cc_base_l_toebase'],
};

function normalizeKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^mixamorig\d*[:_]?/i, '')
    // Strip separators too: Biped nodes arrive as "Bip01_Spine1" while the
    // alias table lists "bip01spine1" — keeping "_" silently unmapped the
    // chest, fingers, eyes, jaw and toes on Rocketbox models.
    .replace(/[^a-z0-9]/g, '');
}

function findMatchingNode(
  allNodes: Array<{ node: THREE.Object3D; key: string }>,
  aliases: string[]
): THREE.Object3D | null {
  for (const alias of aliases) {
    const cleanAlias = normalizeKey(alias);
    const exact = allNodes.find((n) => n.key === cleanAlias);
    if (exact) return exact.node;
  }
  for (const alias of aliases) {
    const cleanAlias = normalizeKey(alias);
    if (cleanAlias.length < 4) continue;
    const partial = allNodes.find((n) => n.key.endsWith(cleanAlias) || n.key.includes(cleanAlias));
    if (partial) return partial.node;
  }
  return null;
}

function buildMorphSetter(
  morphMeshes: THREE.Mesh[],
  vrm: VRM | null
): {
  apply: (weights: Record<string, number>) => void;
  morphsCount: number;
  expressionsCount: number;
} {
  const uniqueMorphKeys = new Set<string>();
  const meshBindings: Array<{
    influences: number[];
    dict: Record<string, number>;
    lookup: (keys: string[]) => number[];
  }> = [];

  for (const mesh of morphMeshes) {
    const dict = mesh.morphTargetDictionary;
    const influences = mesh.morphTargetInfluences;
    if (!dict || !influences) continue;

    const lowerMap = new Map<string, number>();
    for (const [k, idx] of Object.entries(dict)) {
      uniqueMorphKeys.add(k);
      lowerMap.set(k.toLowerCase(), idx);
      // Rocketbox prefixes ARKit shapes with AK_<n>_ and Oculus visemes
      // with AA_VI_<n>_; index the unprefixed name too so the shared
      // ARKit/viseme aliases below resolve on those models.
      const unprefixed = k.replace(/^(?:AK|AA_VI)_\d+_/i, '').toLowerCase();
      if (!lowerMap.has(unprefixed)) lowerMap.set(unprefixed, idx);
    }

    const lookup = (candidates: string[]): number[] => {
      const hits: number[] = [];
      for (const c of candidates) {
        const idx = lowerMap.get(c.toLowerCase());
        if (idx !== undefined && !hits.includes(idx)) {
          hits.push(idx);
        }
      }
      return hits;
    };

    meshBindings.push({ influences, dict, lookup });
  }

  // Pre-resolve morph indices for zero-GC per-frame updates
  const resolved = meshBindings.map((b) => ({
    influences: b.influences,
    smile: b.lookup(['mouthSmileLeft', 'mouthSmileRight', 'mouthSmile', 'smile', 'happy', 'joy', 'Fcl_MTH_Joy', 'Fcl_ALL_Joy']),
    frown: b.lookup(['mouthFrownLeft', 'mouthFrownRight', 'mouthFrown', 'frown', 'sad', 'sorrow', 'Fcl_MTH_Sorrow']),
    surprise: b.lookup(['jawOpen', 'eyeWideLeft', 'eyeWideRight', 'surprise', 'surprised', 'Fcl_ALL_Surprised']),
    browL: b.lookup(['browOuterUpLeft', 'browInnerUp', 'browRaiseLeft', 'Fcl_BRW_Surprised']),
    browR: b.lookup(['browOuterUpRight', 'browInnerUp', 'browRaiseRight', 'Fcl_BRW_Surprised']),
    furrow: b.lookup(['browDownLeft', 'browDownRight', 'angry', 'Fcl_BRW_Angry']),
    blinkL: b.lookup(['eyeBlinkLeft', 'blinkLeft', 'blink_l', 'blink', 'Fcl_EYE_Close_L', 'Fcl_EYE_Close']),
    blinkR: b.lookup(['eyeBlinkRight', 'blinkRight', 'blink_r', 'blink', 'Fcl_EYE_Close_R', 'Fcl_EYE_Close']),
    squint: b.lookup(['eyeSquintLeft', 'eyeSquintRight', 'cheekSquintLeft', 'cheekSquintRight', 'Fcl_EYE_Joy']),
    cheek: b.lookup(['cheekSquintLeft', 'cheekSquintRight']),
    eyeWide: b.lookup(['eyeWideLeft', 'eyeWideRight']),
    open: b.lookup(['jawOpen', 'mouthOpen', 'viseme_aa', 'viseme_a', 'aa', 'a', 'Fcl_MTH_A']),
    round: b.lookup(['mouthFunnel', 'mouthPucker', 'viseme_O', 'viseme_U', 'ou', 'oh', 'o', 'u', 'Fcl_MTH_O', 'Fcl_MTH_U']),
    wide: b.lookup(['mouthStretchLeft', 'mouthStretchRight', 'viseme_E', 'viseme_I', 'ee', 'ih', 'e', 'i', 'Fcl_MTH_E', 'Fcl_MTH_I']),
  }));

  const exprMgr = vrm?.expressionManager ?? null;
  const availableExpressions = exprMgr ? Object.keys(exprMgr.expressionMap || {}) : [];
  const hasExpr = (name: string) => availableExpressions.includes(name);

  const setExpr = (name: string, val: number) => {
    if (exprMgr && hasExpr(name)) {
      exprMgr.setValue(name, THREE.MathUtils.clamp(val, 0, 1));
    }
  };

  const apply = (w: Record<string, number>) => {
    const smile = THREE.MathUtils.clamp(w.smile ?? 0, 0, 1);
    const frown = THREE.MathUtils.clamp(w.frown ?? 0, 0, 1);
    const surprise = THREE.MathUtils.clamp(w.surprise ?? 0, 0, 1);
    const browL = THREE.MathUtils.clamp(w.brow_raise_left ?? 0, 0, 1);
    const browR = THREE.MathUtils.clamp(w.brow_raise_right ?? 0, 0, 1);
    const furrow = THREE.MathUtils.clamp(w.brow_furrow ?? 0, 0, 1);
    const blinkL = THREE.MathUtils.clamp(w.blink_left ?? 0, 0, 1);
    const blinkR = THREE.MathUtils.clamp(w.blink_right ?? 0, 0, 1);
    const squint = THREE.MathUtils.clamp(w.squint ?? 0, 0, 1);
    const mouthOpen = THREE.MathUtils.clamp(w.mouth_open ?? 0, 0, 1);
    const mouthRound = THREE.MathUtils.clamp(w.mouth_round ?? 0, 0, 1);
    const mouthWide = THREE.MathUtils.clamp(w.mouth_wide ?? 0, 0, 1);

    // 1. VRM ExpressionManager (supports VRM 1.0 & normalized VRM 0.x presets)
    if (exprMgr) {
      setExpr('happy', smile * 0.85);
      setExpr('sad', frown * 0.85);
      setExpr('angry', furrow * 0.8);
      setExpr('surprised', Math.max(surprise, (browL + browR) * 0.35));
      setExpr('relaxed', squint * 0.5);
      setExpr('blinkLeft', blinkL);
      setExpr('blinkRight', blinkR);
      if (!hasExpr('blinkLeft') && !hasExpr('blinkRight')) {
        setExpr('blink', (blinkL + blinkR) * 0.5);
      }
      setExpr('aa', mouthOpen * 0.92);
      setExpr('oh', mouthRound * 0.72 + mouthOpen * 0.18);
      setExpr('ou', mouthRound * 0.65);
      setExpr('ee', mouthWide * 0.68);
      setExpr('ih', mouthWide * 0.42);
    }

    // 2. ARKit / Ready Player Me / Avaturn / Blender morph targets
    for (const r of resolved) {
      const setMax = (indices: number[], val: number) => {
        for (const i of indices) {
          r.influences[i] = Math.max(r.influences[i] || 0, val);
        }
      };
      // Reset tracked morph indices before applying fresh frame weights
      for (const list of [r.smile, r.frown, r.surprise, r.browL, r.browR, r.furrow, r.blinkL, r.blinkR, r.squint, r.cheek, r.eyeWide, r.open, r.round, r.wide]) {
        for (const i of list) r.influences[i] = 0;
      }
      // Gentle friendly resting expression so the realistic face does not
      // read as stern/scary at neutral; fades out when frowning.
      const resting = 1 - frown;
      setMax(r.smile, Math.max(smile, 0.22 * resting));
      setMax(r.cheek, 0.18 * resting);
      setMax(r.eyeWide, 0.12 * resting);
      setMax(r.frown, frown);
      // ARKit jawOpen at 1.0 is a full scream on Rocketbox-style heads;
      // speech peaks must stay well below that or the face looks frightening.
      setMax(r.surprise, surprise * 0.4);
      setMax(r.browL, browL);
      setMax(r.browR, browR);
      setMax(r.furrow, furrow);
      setMax(r.blinkL, blinkL);
      setMax(r.blinkR, blinkR);
      setMax(r.squint, squint);
      setMax(r.open, mouthOpen * 0.32);
      setMax(r.round, mouthRound * 0.85);
      setMax(r.wide, mouthWide * 0.75);
    }
  };

  return {
    apply,
    morphsCount: uniqueMorphKeys.size,
    expressionsCount: availableExpressions.length,
  };
}

export async function loadExternalRealisticAvatar(
  fileName: string,
  buffer: ArrayBuffer
): Promise<{ rig: AvatarRig; meta: ExternalAvatarMeta }> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register((parser) => new VRMLoaderPlugin(parser));

  const blob = new Blob([buffer]);
  const objectUrl = URL.createObjectURL(blob);

  let gltf;
  try {
    gltf = await loader.loadAsync(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const vrm = (gltf.userData.vrm as VRM | undefined) ?? null;
  const isVrm = Boolean(vrm);

  if (vrm) {
    try {
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.removeUnnecessaryJoints(gltf.scene);
      VRMUtils.rotateVRM0(vrm);
    } catch {
      // Non-fatal compatibility helper
    }
  }

  const modelRoot = vrm ? vrm.scene : gltf.scene;
  modelRoot.updateMatrixWorld(true);

  // Measure bounding box to normalize height cleanly to ~1.67m & plant soles at y = 0
  const rawBox = new THREE.Box3().setFromObject(modelRoot);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const targetHeight = 1.67;
  const scaleFactor = rawSize.y > 0.05 ? targetHeight / rawSize.y : 1;
  modelRoot.scale.setScalar(scaleFactor);
  modelRoot.position.set(
    -rawCenter.x * scaleFactor,
    -rawBox.min.y * scaleFactor,
    -rawCenter.z * scaleFactor
  );
  modelRoot.updateMatrixWorld(true);

  const root = new THREE.Group();
  root.name = 'rafiqa_external_root';
  root.add(modelRoot);
  root.updateMatrixWorld(true);

  // Collect all meshes (enable shadows, collect morph target meshes)
  const morphMeshes: THREE.Mesh[] = [];
  modelRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
        morphMeshes.push(obj);
      }
      // Ensure standard/physical maps have smooth anisotropy and sRGB consistency
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.envMapIntensity = 0.85;
        }
      }
    }
  });

  // Collect candidate bones/nodes for non-VRM GLB auto-mapping
  const allNodes: Array<{ node: THREE.Object3D; key: string }> = [];
  modelRoot.traverse((obj) => {
    if (obj.name) {
      allNodes.push({ node: obj, key: normalizeKey(obj.name) });
    }
  });

  const bones = {} as Record<BoneName, THREE.Object3D>;
  const retargetMap = new Map<BoneName, BoneRetargetRecord>();
  const dummyAnchorHost = new THREE.Object3D();
  dummyAnchorHost.name = 'dummy_fallback_bone';
  root.add(dummyAnchorHost);

  let mappedBonesCount = 0;
  for (const boneName of ALL_BONE_NAMES) {
    if (boneName === 'root') {
      bones.root = root;
      continue;
    }

    let found: THREE.Object3D | null = null;
    if (vrm?.humanoid) {
      const vrmKey = VRM_BONE_MAP[boneName];
      if (vrmKey) {
        found = vrm.humanoid.getNormalizedBoneNode(vrmKey) ?? vrm.humanoid.getRawBoneNode(vrmKey) ?? null;
      }
    }
    if (!found) {
      const aliases = GLB_BONE_ALIASES[boneName];
      if (aliases) {
        found = findMatchingNode(allNodes, aliases);
      }
    }

    if (found) {
      bones[boneName] = found;
      const restLocalQuat = found.quaternion.clone();
      const parentWorldRest = new THREE.Quaternion();
      if (found.parent) {
        found.parent.getWorldQuaternion(parentWorldRest);
      }
      retargetMap.set(boneName, {
        node: found,
        restLocalQuat,
        parentWorldRest,
        parentWorldRestInv: parentWorldRest.clone().invert(),
      });
      mappedBonesCount++;
    } else {
      bones[boneName] = dummyAnchorHost;
    }
  }

  // Measure real pelvis Y height and limb lengths directly from the imported skeleton
  root.updateMatrixWorld(true);
  const pelvisPos = new THREE.Vector3();
  const shoulderR = new THREE.Vector3();
  const elbowR = new THREE.Vector3();
  const handR = new THREE.Vector3();
  const thighR = new THREE.Vector3();
  const shinR = new THREE.Vector3();
  const footR = new THREE.Vector3();

  const hasPelvis = retargetMap.has('pelvis');
  if (hasPelvis) bones.pelvis.getWorldPosition(pelvisPos);
  else pelvisPos.set(0, 0.92, 0);

  const measureLen = (a: BoneName, b: BoneName, va: THREE.Vector3, vb: THREE.Vector3, fallback: number) => {
    if (!retargetMap.has(a) || !retargetMap.has(b)) return fallback;
    bones[a].getWorldPosition(va);
    bones[b].getWorldPosition(vb);
    const d = va.distanceTo(vb);
    return d > 0.05 ? d : fallback;
  };

  const limbLengths = {
    upperArm: measureLen('upper_arm_right', 'forearm_right', shoulderR, elbowR, 0.27),
    forearm: measureLen('forearm_right', 'hand_right', elbowR, handR, 0.245),
    thigh: measureLen('thigh_right', 'shin_right', thighR, shinR, 0.41),
    shin: measureLen('shin_right', 'foot_right', shinR, footR, 0.4),
  };

  // Build dynamic body landmark anchors mounted directly onto the model's real bones
  const anchors = {} as Record<BodyAnchorName, THREE.Object3D>;
  const makeWorldMatchedAnchor = (name: BodyAnchorName, parentBone: THREE.Object3D, wx: number, wy: number, wz: number) => {
    const a = new THREE.Object3D();
    a.name = `anchor_${name}`;
    const localPos = new THREE.Vector3(wx, wy, wz);
    parentBone.worldToLocal(localPos);
    a.position.copy(localPos);
    parentBone.add(a);
    anchors[name] = a;
  };

  const headWorld = new THREE.Vector3(0, 1.5, 0);
  if (retargetMap.has('head')) bones.head.getWorldPosition(headWorld);
  const chestWorld = new THREE.Vector3(0, 1.24, 0);
  if (retargetMap.has('chest')) bones.chest.getWorldPosition(chestWorld);
  else if (retargetMap.has('spine_upper')) bones.spine_upper.getWorldPosition(chestWorld);

  const headBone = retargetMap.has('head') ? bones.head : root;
  const chestBone = retargetMap.has('chest') ? bones.chest : retargetMap.has('spine_upper') ? bones.spine_upper : root;
  const pelvisBone = hasPelvis ? bones.pelvis : root;
  const shinRBone = retargetMap.has('shin_right') ? bones.shin_right : root;
  const shinLBone = retargetMap.has('shin_left') ? bones.shin_left : root;

  const shinRWorld = new THREE.Vector3(-0.09, 0.48, 0.06);
  const shinLWorld = new THREE.Vector3(0.09, 0.48, 0.06);
  if (retargetMap.has('shin_right')) bones.shin_right.getWorldPosition(shinRWorld);
  if (retargetMap.has('shin_left')) bones.shin_left.getWorldPosition(shinLWorld);

  makeWorldMatchedAnchor('head_top', headBone, headWorld.x, headWorld.y + 0.2, headWorld.z);
  makeWorldMatchedAnchor('forehead', headBone, headWorld.x, headWorld.y + 0.11, headWorld.z + 0.1);
  makeWorldMatchedAnchor('eyes', headBone, headWorld.x, headWorld.y + 0.07, headWorld.z + 0.1);
  makeWorldMatchedAnchor('right_cheek', headBone, headWorld.x - 0.07, headWorld.y + 0.04, headWorld.z + 0.09);
  makeWorldMatchedAnchor('left_cheek', headBone, headWorld.x + 0.07, headWorld.y + 0.04, headWorld.z + 0.09);
  makeWorldMatchedAnchor('chin', headBone, headWorld.x, headWorld.y - 0.02, headWorld.z + 0.09);
  makeWorldMatchedAnchor('mouth', headBone, headWorld.x, headWorld.y + 0.01, headWorld.z + 0.1);
  makeWorldMatchedAnchor('neck', headBone, headWorld.x, headWorld.y - 0.06, headWorld.z + 0.05);
  makeWorldMatchedAnchor('chest', chestBone, chestWorld.x, chestWorld.y + 0.06, chestWorld.z + 0.13);
  makeWorldMatchedAnchor('heart', chestBone, chestWorld.x + 0.05, chestWorld.y + 0.07, chestWorld.z + 0.13);
  makeWorldMatchedAnchor('right_shoulder', chestBone, chestWorld.x - 0.18, chestWorld.y + 0.12, chestWorld.z + 0.04);
  makeWorldMatchedAnchor('left_shoulder', chestBone, chestWorld.x + 0.18, chestWorld.y + 0.12, chestWorld.z + 0.04);
  makeWorldMatchedAnchor('stomach', chestBone, chestWorld.x, (chestWorld.y + pelvisPos.y) * 0.52, chestWorld.z + 0.12);
  makeWorldMatchedAnchor('waist', pelvisBone, pelvisPos.x, pelvisPos.y + 0.08, pelvisPos.z + 0.12);
  makeWorldMatchedAnchor('right_hip', pelvisBone, pelvisPos.x - 0.16, pelvisPos.y, pelvisPos.z + 0.04);
  makeWorldMatchedAnchor('left_hip', pelvisBone, pelvisPos.x + 0.16, pelvisPos.y, pelvisPos.z + 0.04);
  makeWorldMatchedAnchor('right_knee', shinRBone, shinRWorld.x - 0.01, shinRWorld.y + 0.02, shinRWorld.z + 0.08);
  makeWorldMatchedAnchor('left_knee', shinLBone, shinLWorld.x + 0.01, shinLWorld.y + 0.02, shinLWorld.z + 0.08);
  makeWorldMatchedAnchor('front_high', chestBone, 0, chestWorld.y + 0.18, 0.38);
  makeWorldMatchedAnchor('front_mid', chestBone, 0, chestWorld.y - 0.04, 0.42);
  makeWorldMatchedAnchor('front_low', pelvisBone, 0, pelvisPos.y - 0.08, 0.38);
  makeWorldMatchedAnchor('above_head', headBone, headWorld.x, headWorld.y + 0.32, headWorld.z + 0.06);
  makeWorldMatchedAnchor('right_side', chestBone, -0.42, chestWorld.y + 0.04, 0.12);
  makeWorldMatchedAnchor('left_side', chestBone, 0.42, chestWorld.y + 0.04, 0.12);

  // Rest-pose delta quaternion retargeter (zero-GC scratch objects)
  const _deltaEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _worldDeltaQ = new THREE.Quaternion();
  const _localDeltaQ = new THREE.Quaternion();

  // Detect whether model is in a T-pose (arms horizontal along ±X) so we naturally drop arms down at idle!
  const armDropOffset: Partial<Record<BoneName, number>> = {};
  if (retargetMap.has('upper_arm_right') && retargetMap.has('forearm_right')) {
    const uR = new THREE.Vector3();
    const fR = new THREE.Vector3();
    bones.upper_arm_right.getWorldPosition(uR);
    bones.forearm_right.getWorldPosition(fR);
    const armVec = fR.sub(uR).normalize();
    // Angle from straight down (-Y): dot((0,-1,0), armVec) = -armVec.y
    const angleFromDown = Math.acos(THREE.MathUtils.clamp(-armVec.y, -1, 1));
    if (angleFromDown > 0.35) {
      // Right arm (-X): +rz swings toward -Y. Left arm (+X): -rz swings toward -Y.
      const dropDeg = THREE.MathUtils.radToDeg(Math.max(0, angleFromDown - 0.14));
      armDropOffset.upper_arm_right = dropDeg;
      armDropOffset.upper_arm_left = -dropDeg;
    }
  }

  const applyBoneDelta = (boneName: BoneName, rxDeg: number, ryDeg: number, rzDeg: number) => {
    const rec = retargetMap.get(boneName);
    if (!rec) return;
    const extraRz = armDropOffset[boneName] ?? 0;
    // External jaw bones (Biped MJaw) open far wider per degree than the
    // built-in rig the engine's 15° speech peak was tuned for; soften so
    // jaw bone + jawOpen morph together stay a speaking mouth, not a scream.
    const effectiveRx = boneName === 'jaw' ? rxDeg * 0.35 : rxDeg;
    _deltaEuler.set(effectiveRx * DEG2RAD, ryDeg * DEG2RAD, (rzDeg + extraRz) * DEG2RAD, 'XYZ');
    _worldDeltaQ.setFromEuler(_deltaEuler);

    // q_local_desired = parentWorldRest^-1 * q_world_delta * parentWorldRest * q_local_rest
    _localDeltaQ
      .copy(rec.parentWorldRestInv)
      .multiply(_worldDeltaQ)
      .multiply(rec.parentWorldRest)
      .multiply(rec.restLocalQuat);

    rec.node.quaternion.copy(_localDeltaQ);
  };

  // Morph & Expression retargeter
  const morphController = buildMorphSetter(morphMeshes, vrm);

  // SkeletonHelper toggleable overlay
  const skelHelper = new THREE.SkeletonHelper(modelRoot);
  skelHelper.visible = false;
  if (skelHelper.material instanceof THREE.LineBasicMaterial) {
    skelHelper.material.color.setHex(0xa78bfa);
    skelHelper.material.depthTest = false;
    skelHelper.material.transparent = true;
    skelHelper.material.opacity = 0.85;
  }
  skelHelper.renderOrder = 999;
  root.add(skelHelper);

  const headWorldTmp = new THREE.Vector3();
  const getHeadWorldY = () => {
    if (retargetMap.has('head')) {
      bones.head.getWorldPosition(headWorldTmp);
      return headWorldTmp.y;
    }
    return 1.5;
  };

  const hasSpringBones = Boolean(vrm?.springBoneManager && vrm.springBoneManager.joints.size > 0);
  const tickExternal = (dt: number) => {
    if (vrm) {
      vrm.update(dt);
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          std.metalnessMap?.dispose();
          std.emissiveMap?.dispose();
          m.dispose();
        }
      }
    });
    skelHelper.dispose();
  };

  const meta: ExternalAvatarMeta = {
    fileName,
    format: isVrm ? 'VRM' : 'GLB',
    mappedBonesCount,
    morphsCount: morphController.morphsCount,
    expressionsCount: morphController.expressionsCount,
    hasSpringBones,
  };

  return {
    rig: {
      root,
      bones,
      anchors,
      morphTargets: {
        meshes: morphMeshes,
        apply: morphController.apply,
      },
      skeletonHelper: skelHelper,
      limbLengths,
      basePelvisY: pelvisPos.y,
      isExternal: true,
      externalMeta: meta,
      applyBoneDelta,
      tickExternal,
      getHeadWorldY,
      dispose,
    },
    meta,
  };
}
