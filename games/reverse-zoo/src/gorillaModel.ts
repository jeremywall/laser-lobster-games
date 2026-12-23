import * as THREE from 'three';
import { clamp, EDGE_X, EDGE_Z } from './room.ts';
import { ball, box, createBlob, paint, part, pivot, tube } from './shapes.ts';
import type { GorillaView } from './shared.ts';
import { SIGHT_FAR, SIGHT_WIDE } from './tuning.ts';

/** The zookeeper: big, gray and chunky, in a khaki shirt and a cap. He faces +z. Also the light on the floor where he's looking. */

const capsule = new THREE.CapsuleGeometry(1, 2, 6, 12);
/** How many slices the patch he can see is drawn in. */
const SLICES = 24;

export interface GorillaLook {
  at: { x: number; z: number; yaw: number; look: number };
  does: GorillaView['does'];
  /** The nearest person he can see, for his pupils to follow, and whether that's you. */
  target: { x: number; z: number } | null;
  seesMe: boolean;
  hasKeys: boolean;
  dt: number;
  time: number;
}

export function createGorilla(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const fur = paint(0x59616e);
  const dark = paint(0x434a56);
  const face = paint(0xa9b0ba);
  const khaki = paint(0xc9a35e);
  const brown = paint(0x8a6a35);
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x777777 });
  const black = paint(0x14202b);

  const body = pivot(group, 0, 0, 0);
  part(body, ball, khaki, [0, 1.22, 0], [0.62, 0.66, 0.5]);
  part(body, ball, brown, [0, 0.78, 0], [0.52, 0.34, 0.44]);
  for (const y of [1, 1.22, 1.44]) part(body, ball, brown, [0, y, 0.49 - Math.abs(y - 1.22) * 0.2], [0.04, 0.04, 0.03]);
  // His pocket, with a badge on it.
  part(body, box, brown, [0.28, 1.36, 0.41], [0.2, 0.18, 0.05]).rotation.y = 0.5;
  part(body, ball, paint(0xffd23d), [-0.28, 1.4, 0.42], [0.08, 0.08, 0.04]);
  const belt = pivot(body, 0.42, 0.86, 0.3);
  part(belt, new THREE.TorusGeometry(0.11, 0.028, 8, 16), paint(0xffd23d), [0, 0, 0], [1, 1, 1]);
  part(belt, box, paint(0xffd23d), [0, -0.2, 0], [0.05, 0.22, 0.03]);

  const head = pivot(body, 0, 1.82, 0.12);
  part(head, ball, fur, [0, 0.2, 0], [0.42, 0.42, 0.4]);
  part(head, ball, face, [0, 0.06, 0.26], [0.3, 0.2, 0.2]);
  part(head, ball, dark, [0, 0.36, 0.26], [0.34, 0.07, 0.14]);
  for (const side of [-1, 1]) {
    part(head, ball, fur, [side * 0.42, 0.2, 0], [0.09, 0.13, 0.08]);
    part(head, ball, black, [side * 0.07, 0.12, 0.45], [0.035, 0.025, 0.02]);
  }
  const mouth = part(head, ball, paint(0x5a2a2a), [0, -0.02, 0.43], [0.13, 0.025, 0.04]);
  const pupils = [-1, 1].map((side) => {
    const eye = pivot(head, side * 0.15, 0.27, 0.34);
    part(eye, ball, white, [0, 0, 0], [0.125, 0.13, 0.08]);
    return part(eye, ball, black, [0, 0, 0.07], [0.055, 0.065, 0.03]);
  });
  part(head, tube, brown, [0, 0.55, 0], [0.34, 0.2, 0.34]);
  part(head, ball, brown, [0, 0.64, 0], [0.34, 0.12, 0.34]);
  part(head, box, dark, [0, 0.47, 0.38], [0.5, 0.04, 0.3]);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.27, 0.62, 0);
    part(leg, capsule, brown, [0, -0.2, 0], [0.19, 0.12, 0.19]);
    part(leg, ball, dark, [0, -0.52, 0.08], [0.2, 0.1, 0.28]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.6, 1.55, 0);
    part(arm, ball, khaki, [0, -0.06, 0], [0.24, 0.26, 0.24]);
    part(arm, capsule, fur, [0, -0.5, 0], [0.15, 0.24, 0.15]);
    part(arm, ball, dark, [0, -1, 0.02], [0.17, 0.17, 0.17]);
    return arm;
  });
  /** What he's tidying away goes here. */
  const hand = pivot(arms[1]!, 0, -1, 0.1);

  // The "!" when he's seen something.
  const alarm = pivot(group, 0, 2.95, 0);
  const red = new THREE.MeshBasicMaterial({ color: 0xff3d2e });
  part(alarm, tube, red, [0, 0.35, 0], [0.09, 0.42, 0.09]);
  part(alarm, ball, red, [0, 0, 0], [0.1, 0.1, 0.1]);

  const blob = createBlob(0.8);
  blob.position.y = 0.03;
  group.add(blob);

  // Where he's looking: a patch of light on the floor, stopping at the walls.
  const points = new Float32Array((SLICES + 2) * 3);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(points, 3));
  shape.setIndex(Array.from({ length: SLICES }, (_, i) => [0, i + 1, i + 2]).flat());
  const light = new THREE.MeshBasicMaterial({ color: 0xfff6b0, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const sight = new THREE.Mesh(shape, light);
  sight.frustumCulled = false;
  sight.renderOrder = 1;
  const rim = new THREE.LineLoop(shape.clone().setIndex(null), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
  rim.geometry.setAttribute('position', shape.getAttribute('position'));
  rim.frustumCulled = false;
  rim.renderOrder = 2;
  scene.add(sight, rim);
  const calm = new THREE.Color(0xfff6b0);
  const cross = new THREE.Color(0xff5a2e);

  function showSight({ x, z, look }: GorillaLook['at']) {
    points.set([x, 0.042, z]);
    for (let i = 0; i <= SLICES; i++) {
      const a = look + (i / SLICES - 0.5) * 2 * SIGHT_WIDE;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const toWall = (from: number, way: number, edge: number) => (Math.abs(way) < 1e-6 ? Infinity : (Math.sign(way) * edge - from) / way);
      const far = clamp(Math.min(toWall(x, dx, EDGE_X), toWall(z, dz, EDGE_Z)), 0, SIGHT_FAR);
      points.set([x + dx * far, 0.042, z + dz * far], (i + 1) * 3);
    }
    shape.getAttribute('position').needsUpdate = true;
  }

  let stride = 0;
  let pace = 0;
  let last: { x: number; z: number } | null = null;
  const joints = { armLx: 0, armRx: 0, armZ: 0.18, lean: 0 };

  return {
    group,
    hand,
    show({ at, does, target, seesMe, hasKeys, dt, time }: GorillaLook) {
      group.visible = does !== 'knock';
      const canSee = group.visible && does !== 'enter' && does !== 'catch' && does !== 'carry';
      sight.visible = rim.visible = canSee;
      if (!group.visible) {
        last = null;
        return;
      }
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = { x: at.x, z: at.z };
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 0.5 ? 1 : 0) - pace) * (1 - Math.exp(-12 * dt));
      group.position.set(at.x, 0, at.z);
      group.rotation.y = at.yaw;
      head.rotation.y = Math.atan2(Math.sin(at.look - at.yaw), Math.cos(at.look - at.yaw));
      const swing = Math.sin(stride * 2.6) * pace;
      const isCross = does === 'catch';
      const want = does === 'carry' ? { armLx: -3, armRx: -3, armZ: 0.1, lean: 0 }
        : isCross ? { armLx: -1.5 + swing * 0.3, armRx: -1.5 - swing * 0.3, armZ: 0, lean: 0.25 }
        : does === 'bin' ? { armLx: -swing * 0.6, armRx: -1.2, armZ: 0.2, lean: 0.05 }
        : { armLx: -swing * 0.7, armRx: swing * 0.7, armZ: 0.18, lean: 0.06 };
      const ease = 1 - Math.exp(-14 * dt);
      for (const key of Object.keys(joints) as (keyof typeof joints)[]) joints[key] += (want[key] - joints[key]) * ease;
      arms[0]!.rotation.set(joints.armLx, 0, -joints.armZ);
      arms[1]!.rotation.set(joints.armRx, 0, joints.armZ);
      legs[0]!.rotation.x = swing * 0.7;
      legs[1]!.rotation.x = -swing * 0.7;
      body.rotation.set(joints.lean, 0, swing * 0.06);
      body.position.y = Math.abs(swing) * 0.05;
      mouth.scale.y = isCross ? 0.09 : 0.025;
      alarm.visible = isCross;
      alarm.position.y = 2.95 + Math.abs(Math.sin(time * 12)) * 0.12;
      belt.visible = hasKeys;
      // His pupils swing toward whoever's in sight.
      const turn = target ? Math.atan2(target.x - at.x, target.z - at.z) - at.look : 0;
      const aim = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.11, -0.06, 0.06);
      for (const pupil of pupils) pupil.position.x += (aim - pupil.position.x) * ease;
      light.color.lerp(seesMe ? cross : calm, ease);
      light.opacity = seesMe ? 0.55 + Math.sin(time * 10) * 0.1 : 0.5;
      if (canSee) showSight(at);
    },
    hide() {
      group.visible = sight.visible = rim.visible = false;
      last = null;
    },
  };
}
