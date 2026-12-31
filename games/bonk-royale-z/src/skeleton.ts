import * as THREE from 'three';
import type { Vec } from './shapes.ts';

/**
 * A person's skeleton: one set of joints that every pose turns, from walking to dancing to holding
 * a gun. Every version of the body hangs on the same one, so they all move alike.
 *
 * At rest they stand straight, facing +z, with their arms hanging down at their sides, and every
 * joint is unturned. Sides are pairs, [first, second]: the first is their right (-x) and the second
 * their left (+x), the same as the legs in gait.ts and the arms in dances.ts. An elbow folds the
 * forearm forward (-x turns), and a knee folds the shin back (+x turns).
 */

/** From the shoulder to the elbow, and from there to the wrist. */
export const UPPER_ARM = 0.27;
export const FOREARM = 0.25;

const pair = (x: number, y: number, z = 0): [Vec, Vec] => [[-x, y, z], [x, y, z]];
/** Where each joint is on someone standing at rest, from the ground between their feet. */
export const AT = {
  pelvis: [0, 0.92, 0] as Vec,
  spine: [0, 1.04, 0] as Vec,
  chest: [0, 1.2, 0] as Vec,
  neck: [0, 1.43, 0] as Vec,
  head: [0, 1.5, 0] as Vec,
  shoulder: pair(0.24, 1.36),
  elbow: pair(0.24, 1.36 - UPPER_ARM),
  wrist: pair(0.24, 1.36 - UPPER_ARM - FOREARM),
  hip: pair(0.12, 0.92),
  knee: pair(0.12, 0.45),
  ankle: pair(0.12, 0.06),
  /** The middle of each eye, and the knuckles. */
  eye: pair(0.06, 1.635, 0.118),
  knuckles: pair(0.24, 1.36 - UPPER_ARM - FOREARM - 0.08),
};

type Pair<T> = [T, T];
/** The joints a pose turns. */
export interface Joints {
  pelvis: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  shoulder: Pair<THREE.Bone>;
  elbow: Pair<THREE.Bone>;
  wrist: Pair<THREE.Bone>;
  hip: Pair<THREE.Bone>;
  knee: Pair<THREE.Bone>;
  ankle: Pair<THREE.Bone>;
}

/**
 * Bones that follow the joints by themselves, for the skin to hang on: the arms' flesh, which stretches
 * when a hand reaches further than the arm is long; half-way elbows and knees, which keep them round as they
 * bend; the fingers, which open and close; and the pupils and eyelids.
 */
interface Helpers {
  upperArm: Pair<THREE.Bone>;
  forearm: Pair<THREE.Bone>;
  halfElbow: Pair<THREE.Bone>;
  halfKnee: Pair<THREE.Bone>;
  fingers: Pair<THREE.Bone>;
  pupil: Pair<THREE.Bone>;
  lids: THREE.Bone;
}

/** Every bone's name, in the order the body's shape knows them by. */
export const BONES = [
  'pelvis', 'spine', 'chest', 'neck', 'head', 'shoulder0', 'shoulder1', 'elbow0', 'elbow1', 'wrist0', 'wrist1', 'hip0', 'hip1',
  'knee0', 'knee1', 'ankle0', 'ankle1', 'upperArm0', 'upperArm1', 'forearm0', 'forearm1', 'halfElbow0', 'halfElbow1',
  'halfKnee0', 'halfKnee1', 'fingers0', 'fingers1', 'pupil0', 'pupil1', 'lids',
] as const;
export type BoneName = (typeof BONES)[number];
export const boneIndex = (name: BoneName): number => BONES.indexOf(name);

/** The joints alone, for anything that plays movement on the skeleton. */
export const JOINT_COUNT = 17;

export interface Skeleton {
  root: THREE.Bone;
  joints: Joints;
  helpers: Helpers;
  skin: THREE.Skeleton;
  /**
   * Reaches a hand out: puts the wrist at `at` (in the space the pelvis is in), with the elbow out toward `pole`, and turns the
   * hand to `hand`. The arm stretches a bit if it has to. Call it once the body is posed.
   */
  reach(side: number, at: THREE.Vector3, hand: THREE.Quaternion, pole: THREE.Vector3): void;
  /** Lets go: the arm is its own length again, for posing by turning its joints. */
  relax(side: number): void;
  /** Bends the half-way elbows and knees to match. Call it last. */
  settle(): void;
}

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const basis = new THREE.Matrix4();
const upper = new THREE.Matrix4();
const goal = new THREE.Vector3();
const bend = new THREE.Vector3();
const toward = new THREE.Vector3();
const elbowAt = new THREE.Vector3();
const chestTurn = new THREE.Quaternion();
const armTurn = new THREE.Quaternion();

export function createSkeleton(): Skeleton {
  const made = new Map<string, THREE.Bone>();
  const bone = (name: BoneName, at: Vec, parent?: [BoneName, Vec]): THREE.Bone => {
    const b = new THREE.Bone();
    b.name = name;
    const from = parent?.[1] ?? [0, 0, 0];
    b.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    if (parent) made.get(parent[0])!.add(b);
    made.set(name, b);
    return b;
  };
  const both = (name: string, at: [Vec, Vec], parent: string, from: Vec | [Vec, Vec]): Pair<THREE.Bone> => [0, 1].map((side) => {
    const sided = Array.isArray(from[0]);
    return bone(`${name}${side}` as BoneName, at[side]!, [(sided ? `${parent}${side}` : parent) as BoneName, (sided ? from[side] : from) as Vec]);
  }) as Pair<THREE.Bone>;
  const pelvis = bone('pelvis', AT.pelvis);
  const spine = bone('spine', AT.spine, ['pelvis', AT.pelvis]);
  const chest = bone('chest', AT.chest, ['spine', AT.spine]);
  const neck = bone('neck', AT.neck, ['chest', AT.chest]);
  const head = bone('head', AT.head, ['neck', AT.neck]);
  const shoulder = both('shoulder', AT.shoulder, 'chest', AT.chest);
  const elbow = both('elbow', AT.elbow, 'shoulder', AT.shoulder);
  const wrist = both('wrist', AT.wrist, 'elbow', AT.elbow);
  const hip = both('hip', AT.hip, 'pelvis', AT.pelvis);
  const knee = both('knee', AT.knee, 'hip', AT.hip);
  const ankle = both('ankle', AT.ankle, 'knee', AT.knee);
  // Turned toward the way they're going first, then swung (see LegPose in gait.ts).
  for (const h of hip) h.rotation.order = 'YXZ';
  const helpers: Helpers = {
    upperArm: both('upperArm', AT.shoulder, 'shoulder', AT.shoulder),
    forearm: both('forearm', AT.elbow, 'elbow', AT.elbow),
    halfElbow: both('halfElbow', AT.elbow, 'shoulder', AT.shoulder),
    halfKnee: both('halfKnee', AT.knee, 'hip', AT.hip),
    fingers: both('fingers', AT.knuckles, 'wrist', AT.wrist),
    pupil: both('pupil', AT.eye, 'head', AT.head),
    lids: bone('lids', [0, AT.eye[1][1], AT.eye[1][2]], ['head', AT.head]),
  };
  const bones = BONES.map((name) => made.get(name)!);
  pelvis.updateMatrixWorld(true);
  const skin = new THREE.Skeleton(bones);

  const stretch = (side: number, k: number) => {
    elbow[side]!.position.y = helpers.halfElbow[side]!.position.y = -UPPER_ARM * k;
    wrist[side]!.position.y = -FOREARM * k;
    helpers.upperArm[side]!.scale.y = helpers.forearm[side]!.scale.y = k;
  };

  return {
    root: pelvis,
    joints: { pelvis, spine, chest, neck, head, shoulder, elbow, wrist, hip, knee, ankle },
    helpers,
    skin,
    reach(side, at, hand, pole) {
      // Into the chest's space, which the shoulders are fixed in.
      for (const b of [pelvis, spine, chest]) b.updateMatrix();
      upper.multiplyMatrices(pelvis.matrix, spine.matrix).multiply(chest.matrix);
      chestTurn.copy(pelvis.quaternion).multiply(spine.quaternion).multiply(chest.quaternion).invert();
      upper.invert();
      goal.copy(at).applyMatrix4(upper).sub(shoulder[side]!.position);
      bend.copy(pole).applyQuaternion(chestTurn);
      const far = Math.max(0.12, goal.length());
      toward.copy(goal).normalize();
      // Nearly straight at the most, so the elbow always knows which way to bend.
      const k = Math.max(1, far / ((UPPER_ARM + FOREARM) * 0.995));
      stretch(side, k);
      const [a, b] = [UPPER_ARM * k, FOREARM * k];
      bend.addScaledVector(toward, -bend.dot(toward)).normalize();
      const cos = Math.max(-1, Math.min(1, (a * a + far * far - b * b) / (2 * a * far)));
      elbowAt.copy(toward).multiplyScalar(a * cos).addScaledVector(bend, a * Math.sqrt(1 - cos * cos));
      // The upper arm hangs along -y, and the forearm folds toward +z, away from where the elbow points.
      Y.copy(elbowAt).normalize().negate();
      Z.copy(bend).negate();
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      X.crossVectors(Y, Z);
      shoulder[side]!.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
      const open = Math.max(-1, Math.min(1, (a * a + b * b - far * far) / (2 * a * b)));
      elbow[side]!.rotation.set(-(Math.PI - Math.acos(open)), 0, 0);
      // Whatever way the arm got there, the hand is turned as asked.
      armTurn.copy(shoulder[side]!.quaternion).multiply(elbow[side]!.quaternion).invert();
      wrist[side]!.quaternion.copy(armTurn).multiply(chestTurn).multiply(hand);
    },
    relax(side) {
      stretch(side, 1);
      wrist[side]!.rotation.set(0, 0, 0);
    },
    settle() {
      for (const side of [0, 1]) {
        helpers.halfElbow[side]!.rotation.set(elbow[side]!.rotation.x / 2, 0, 0);
        helpers.halfKnee[side]!.rotation.set(knee[side]!.rotation.x / 2, 0, 0);
      }
    },
  };
}
