import * as THREE from 'three';
import { clamp, groundAt } from './purse.ts';
import type { HandStage, HandView } from './shared.ts';
import { DROP_SECONDS, HAND_REACH, LIFT_SECONDS, SHADOW_SECONDS, TOSS_LEFT } from './tuning.ts';

/** Grandma's giant, friendly hands, and the shadows that show where they're coming. She mostly uses one. */

const ball = new THREE.SphereGeometry(1, 24, 18);

/**
 * The shadows, painted on by the lining's own material (see `takeShadow`), so it follows every slope and
 * pocket: a dark patch that darkens as the hand gets near, with a bright edge as far as it can reach.
 */
export interface HandShadow {
  /** For each hand, its middle, x and z, then how far the hand reaches and how dark it is (0 is none). */
  spots: { value: [THREE.Vector4, THREE.Vector4] };
  edge: { value: THREE.Color };
}
export const createShadow = (): HandShadow => ({
  spots: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] }, edge: { value: new THREE.Color() },
});

/** Lets the hand's shadow fall on a material. */
export function takeShadow<M extends THREE.Material>(material: M, shadow: HandShadow): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.handSpots = shadow.spots;
    shader.uniforms.handEdge = shadow.edge;
    shader.vertexShader = `varying vec2 vUnderHand;\n${shader.vertexShader}`
      .replace('#include <project_vertex>', '#include <project_vertex>\nvUnderHand = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = `varying vec2 vUnderHand;\nuniform vec4 handSpots[2];\nuniform vec3 handEdge;\n${shader.fragmentShader}`
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        for (int i = 0; i < 2; i++) {
          vec4 spot = handSpots[i];
          float far = distance(vUnderHand, spot.xy) / spot.z;
          float soft = fwidth(far) + 0.001;
          float dark = spot.w * (1.0 - smoothstep(0.55 + 0.4 * spot.w, 1.0, far));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.1, 0.03, 0.1), dark);
          float ring = smoothstep(0.93 - soft, 0.93, far) * (1.0 - smoothstep(1.0 - soft, 1.0, far));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, handEdge, ring * step(0.001, spot.w));
        }`);
  };
  return material;
}

/** Which way her arm goes from her hand: up, and away from the camera so it never hides much. */
const ARM = new THREE.Vector3(0, 0.78, -0.63).normalize();
/** How far up her arm the hand waits, out of sight. */
const AWAY = 13;
/** And while its shadow shows. */
const HOVER = 9.5;
/** Where the thing it's caught hangs, from the palm: on the camera's side, so you can see it. */
const HOLD = new THREE.Vector3(0, 0.3, 1.75);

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

/** `which` is 0 for the hand she always uses, and 1 for the other one: the same the other way round, without the ring and pearls. */
export function createHand(scene: THREE.Scene, shadow: HandShadow, which: 0 | 1) {
  const spot = shadow.spots.value[which];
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
  // Turned inside out like this, three.js still draws the right sides.
  hand.scale.x = which ? -1 : 1;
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
    finger(-0.28, 0.75, -0.1, 0.28, [0.8, 0.62], which === 0),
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
  for (let i = 0; i < (which ? 0 : 14); i++) {
    const a = (i / 14) * Math.PI * 2;
    add(arm, ball, pearl, [Math.cos(a) * 0.74, 0.55, Math.sin(a) * 0.74], [0.13, 0.13, 0.13]);
  }
  group.visible = false;
  scene.add(group);

  const palm = new THREE.Vector3();
  return {
    /**
     * `left` is how long is left of the stage right now, and `turn` which way the camera looks from. `edgeColor`
     * says whether you want it. Returns where to hang whatever it's caught.
     */
    show(view: HandView | null, left: number, turn: number, edgeColor: string, time: number): THREE.Vector3 | null {
      group.visible = view !== null;
      const shadowed = view !== null && view.stage !== 'lift';
      if (!shadowed) spot.w = 0;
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
        spot.set(view.x, view.z, HAND_REACH, 0.35 + near * 0.35);
        // It pulses, faster as the hand gets near.
        shadow.edge.value.set(edgeColor).multiplyScalar(0.85 + Math.sin(time * (6 + near * 8)) * 0.15);
      }
      return palm.clone().add(turned(HOLD, turn));
    },
  };
}
