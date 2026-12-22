import * as THREE from 'three';
import { clamp, groundAt } from './purse.ts';
import type { HandStage, HandView } from './shared.ts';
import { DROP_SECONDS, HAND_REACH, LIFT_SECONDS, SHADOW_SECONDS, TOSS_LEFT } from './tuning.ts';

/** Grandma's giant, friendly hand, and the shadow that shows where it's coming. */

const ball = new THREE.SphereGeometry(1, 24, 18);

/** Which way her arm goes from her hand: up, and away from the camera so it never hides much. */
const ARM = new THREE.Vector3(0, 0.78, -0.63).normalize();
/** How far up her arm the hand waits, out of sight. */
const AWAY = 13;
/** And while its shadow shows. */
const HOVER = 9.5;
/** Where the thing it's caught hangs, from the palm: on the camera's side, so you can see it. */
const HOLD = new THREE.Vector3(0, 0.25, 0.95);

/** Turns a point in the hand's own space, where the camera is toward +z, to match a camera round the side. */
const turned = (v: THREE.Vector3, turn: number) => v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);

const ease = (t: number) => t * t * (3 - 2 * t);

/** Where the palm is, `left` seconds before the end of a stage, and how closed the hand is. */
function poseAt(stage: HandStage, left: number, caught: boolean): { up: number; closed: number } {
  if (stage === 'shadow') {
    const t = clamp(1 - left / SHADOW_SECONDS, 0, 1);
    return { up: AWAY + (HOVER - AWAY) * ease(Math.min(1, t * 1.5)), closed: 0 };
  }
  if (stage === 'drop') {
    const t = clamp(1 - left / DROP_SECONDS, 0, 1);
    return { up: HOVER * (1 - t * t), closed: clamp((t - 0.8) * 5, 0, 1) };
  }
  const gone = LIFT_SECONDS - left;
  // It holds a wrong item up for a look before tossing it, and opens to let go.
  const letGo = caught ? clamp((TOSS_LEFT - left) / 0.15, 0, 1) : 0;
  return { up: AWAY * clamp((gone - 0.12) / (LIFT_SECONDS - 0.12), 0, 1) ** 1.8, closed: 1 - letGo };
}

export function createHand(scene: THREE.Scene) {
  const group = new THREE.Group();
  const skin = new THREE.MeshPhongMaterial({ color: 0xf3c3a0, specular: 0x332018, shininess: 12 });
  const soft = new THREE.MeshPhongMaterial({ color: 0xe9ae8a, specular: 0x332018, shininess: 12 });
  const nail = new THREE.MeshPhongMaterial({ color: 0xd9304f, specular: 0xffffff, shininess: 80 });
  const gold = new THREE.MeshPhongMaterial({ color: 0xffc93c, emissive: 0x3a2400, specular: 0xffffff, shininess: 80 });
  const wool = new THREE.MeshLambertMaterial({ color: 0x9b6bd1 });
  const cuff = new THREE.MeshLambertMaterial({ color: 0xc9a6ee });
  const add = (parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: THREE.Vector3Tuple, size: THREE.Vector3Tuple = [1, 1, 1]) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(...at);
    mesh.scale.set(...size);
    parent.add(mesh);
    return mesh;
  };

  // The palm, face down, with the fingers toward the camera.
  const hand = new THREE.Group();
  hand.position.set(0, 0.95, -0.35);
  group.add(hand);
  add(hand, ball, skin, [0, 0.12, -0.1], [1.12, 0.46, 1.05]);
  add(hand, ball, soft, [0, 0.42, -0.25], [0.7, 0.2, 0.6]);

  /** A chain of joints that curl together. */
  function finger(x: number, z: number, spread: number, size: number, lengths: readonly number[], ring = false) {
    const joints: THREE.Group[] = [];
    let parent: THREE.Object3D = hand;
    let at: THREE.Vector3Tuple = [x, 0.12, z];
    lengths.forEach((length, i) => {
      const joint = new THREE.Group();
      joint.position.set(...at);
      if (i === 0) joint.rotation.set(0, spread, 0, 'YXZ');
      parent.add(joint);
      const thick = size * (1 - i * 0.1);
      add(joint, new THREE.CapsuleGeometry(thick, length, 6, 14).rotateX(Math.PI / 2), skin, [0, 0, length / 2]);
      if (ring && i === 0) {
        add(joint, new THREE.TorusGeometry(thick * 1.03, 0.055, 8, 24), gold, [0, 0, length * 0.45]);
        add(joint, new THREE.OctahedronGeometry(0.17), new THREE.MeshPhongMaterial({ color: 0x3fd0ff, emissive: 0x06384a, shininess: 100 }), [0, thick + 0.1, length * 0.45]);
      }
      if (i === lengths.length - 1) add(joint, ball, nail, [0, thick * 0.62, length + thick * 0.4], [thick * 0.7, thick * 0.42, thick * 0.85]);
      joints.push(joint);
      parent = joint;
      at = [0, 0, length];
    });
    return joints;
  }
  const fingers = [
    finger(-0.78, 0.55, -0.3, 0.25, [0.62, 0.5]),
    finger(-0.28, 0.75, -0.1, 0.28, [0.8, 0.62], true),
    finger(0.28, 0.75, 0.1, 0.28, [0.8, 0.62]),
    finger(0.78, 0.55, 0.3, 0.26, [0.7, 0.55]),
  ];
  const thumb = finger(-1, -0.1, -1.05, 0.31, [0.62, 0.52]);

  // Her cardigan sleeve, going up out of the picture.
  const arm = new THREE.Group();
  arm.position.set(0, 0.15, -0.75);
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ARM);
  hand.add(arm);
  add(arm, new THREE.CylinderGeometry(0.72, 0.62, 1.3, 20), skin, [0, 0.4, 0]);
  add(arm, new THREE.TorusGeometry(0.86, 0.24, 10, 28).rotateX(Math.PI / 2), cuff, [0, 1.15, 0]);
  add(arm, new THREE.CylinderGeometry(1.5, 0.9, 16, 24), wool, [0, 9.1, 0]);
  // Pearls round her wrist.
  const pearl = new THREE.MeshPhongMaterial({ color: 0xfff6ea, specular: 0xffffff, shininess: 90 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    add(arm, ball, pearl, [Math.cos(a) * 0.74, 0.55, Math.sin(a) * 0.74], [0.13, 0.13, 0.13]);
  }
  group.visible = false;
  scene.add(group);

  // The shadow: a dark patch that follows the floor, darker as the hand gets near, with a bright edge as far as it can reach.
  const RINGS = 7;
  const SPOKES = 48;
  const makePatch = (from: number, material: THREE.MeshBasicMaterial) => {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SPOKES + 1) * 3), 3));
    const faces: number[] = [];
    for (let r = 0; r < RINGS; r++) {
      for (let s = 0; s < SPOKES; s++) {
        const a = r * (SPOKES + 1) + s;
        faces.push(a, a + 1, a + SPOKES + 1, a + 1, a + SPOKES + 2, a + SPOKES + 1);
      }
    }
    shape.setIndex(faces);
    const mesh = new THREE.Mesh(shape, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return {
      mesh,
      lay(x: number, z: number, radius: number) {
        const at = shape.getAttribute('position');
        for (let r = 0; r <= RINGS; r++) {
          const far = radius * (from + (1 - from) * (r / RINGS));
          for (let s = 0; s <= SPOKES; s++) {
            const a = (s / SPOKES) * Math.PI * 2;
            const [px, pz] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
            at.setXYZ(r * (SPOKES + 1) + s, px, groundAt(px, pz) + 0.05, pz);
          }
        }
        at.needsUpdate = true;
      },
    };
  };
  const flat = (color: number, order: number) => {
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    return { material, order };
  };
  const dark = flat(0x1d0a1c, 1);
  const edge = flat(0xffffff, 2);
  const patch = makePatch(0, dark.material);
  const rim = makePatch(0.92, edge.material);
  patch.mesh.renderOrder = dark.order;
  rim.mesh.renderOrder = edge.order;

  const palm = new THREE.Vector3();
  return {
    /**
     * `left` is how long is left of the stage right now, and `turn` which way the camera looks from. `edgeColor`
     * says whether you want it. Returns where to hang whatever it's caught.
     */
    show(view: HandView | null, left: number, turn: number, edgeColor: string, time: number): THREE.Vector3 | null {
      group.visible = view !== null;
      const shadowed = view !== null && view.stage !== 'lift';
      patch.mesh.visible = rim.mesh.visible = shadowed;
      if (!view) return null;
      const { up, closed } = poseAt(view.stage, left, view.caught !== null && !view.right);
      const ground = groundAt(view.x, view.z);
      palm.set(view.x, ground, view.z).addScaledVector(turned(ARM, turn), up);
      group.position.copy(palm);
      group.rotation.y = turn;
      // A friendly wiggle while it waits.
      fingers.forEach((joints, i) => joints.forEach((joint, j) => {
        joint.rotation.x = (j ? 0.35 : 0.15) + closed * (j ? 1.1 : 0.75) + (1 - closed) * Math.sin(time * 5 + i * 0.8) * 0.1;
      }));
      thumb.forEach((joint, j) => { joint.rotation.x = 0.3 + closed * (j ? 0.7 : 0.5); });
      if (shadowed) {
        const near = view.stage === 'drop' ? 1 : clamp(1 - left / SHADOW_SECONDS, 0, 1);
        patch.lay(view.x, view.z, HAND_REACH * (0.7 + 0.3 * near));
        rim.lay(view.x, view.z, HAND_REACH);
        dark.material.opacity = 0.3 + near * 0.35;
        edge.material.color.set(edgeColor);
        edge.material.opacity = 0.75 + Math.sin(time * (6 + near * 8)) * 0.25;
      }
      return palm.clone().add(turned(HOLD, turn));
    },
  };
}
