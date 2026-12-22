import * as THREE from 'three';
import { bin, chair, door, EDGE_Z, middleOf, trough } from './room.ts';
import { ball, box, createBlob, drawn, paint, part, pivot, tube } from './shapes.ts';
import type { State } from './shared.ts';
import { DOOR_REACH, POUR_SECONDS, SIGN_SECONDS } from './tuning.ts';

/** Where trouble comes from and ends up: the gorilla's door, his bin, the time-out chair, the trough and his keys. */

const DOOR_WIDE = 1.35;
const DOOR_TALL = 2.45;
/** How long the door stays open after someone gets the keys to it, in seconds. */
const ESCAPE_LASTS = 2.5;

/** A painted board with words on it. */
function board(words: string[], wide: number, tall: number, color: string, ink: string): THREE.Mesh {
  const [w, h] = [256, Math.round((256 * tall) / wide)];
  const map = drawn(w, h, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = ink;
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.min((h * 0.72) / words.length, 1.7 * (w / Math.max(...words.map((word) => word.length))));
    g.font = `900 ${size}px "Nunito Variable", sans-serif`;
    words.forEach((word, i) => g.fillText(word, w / 2, h / 2 + (i - (words.length - 1) / 2) * size + size * 0.06, w - 30));
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshLambertMaterial({ map }));
}

function createDoor(scene: THREE.Scene, glow: THREE.Material) {
  const group = pivot(scene, door.x, 0, -EDGE_Z);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_WIDE, DOOR_TALL), new THREE.MeshBasicMaterial({ color: 0x1b1420 }));
  dark.position.set(0, DOOR_TALL / 2, 0.02);
  group.add(dark);
  const wood = paint(0x7a3f2a);
  for (const side of [-1, 1]) part(group, box, wood, [side * (DOOR_WIDE / 2 + 0.07), DOOR_TALL / 2, 0.05], [0.14, DOOR_TALL + 0.14, 0.1]);
  part(group, box, wood, [0, DOOR_TALL + 0.07, 0.05], [DOOR_WIDE + 0.28, 0.14, 0.1]);
  const sign = board(['ANIMALS ONLY'], 1.3, 0.3, '#fff3dc', '#7a3f2a');
  sign.position.set(0, DOOR_TALL + 0.34, 0.06);
  group.add(sign);
  // It swings into the room, hinged on the right.
  const hinge = pivot(group, DOOR_WIDE / 2, 0, 0.08);
  const panel = pivot(hinge, -DOOR_WIDE / 2, 0, 0);
  part(panel, box, paint(0xb5653f), [0, DOOR_TALL / 2, 0], [DOOR_WIDE, DOOR_TALL, 0.08]);
  part(panel, box, paint(0xa2563a), [0, 0.72, 0.045], [DOOR_WIDE * 0.72, 0.8, 0.03]);
  part(panel, ball, paint(0xffd23d), [-DOOR_WIDE * 0.38, 1.12, 0.09], [0.08, 0.08, 0.08]);
  const round = (size: number, color: number, z: number) => {
    const pane = part(panel, new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color }), [0, 1.78, z], [size, size, 1]);
    return pane;
  };
  round(0.42, 0x7a3f2a, 0.045);
  round(0.35, 0x241a2c, 0.05);
  // His eyes, glowering through the window while he knocks.
  const eyes = pivot(panel, 0, 1.78, 0.06);
  for (const side of [-1, 1]) {
    part(eyes, ball, new THREE.MeshBasicMaterial({ color: 0xffffff }), [side * 0.13, 0, 0], [0.1, 0.11, 0.02]);
    part(eyes, ball, paint(0x14202b), [side * 0.13, -0.02, 0.02], [0.045, 0.05, 0.02]);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(DOOR_REACH - 0.14, DOOR_REACH, 36, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), glow);
  ring.position.set(door.x, 0.05, door.z);
  ring.renderOrder = 2;
  scene.add(ring);
  let open = 0;
  return {
    show(state: State, sinceEscape: number, dt: number, time: number) {
      const { gorilla } = state;
      const isKnocking = gorilla?.does === 'knock';
      const passing = gorilla?.does === 'enter' || (gorilla?.does === 'leave' && gorilla.z < door.z + 1.6);
      const want = passing || sinceEscape < ESCAPE_LASTS ? 1 : 0;
      open += (want - open) * (1 - Math.exp(-9 * dt));
      hinge.rotation.y = open * 1.75;
      const thump = isKnocking ? Math.max(0, Math.sin(time * 11)) : 0;
      panel.position.z = thump * 0.07;
      eyes.visible = isKnocking;
      eyes.position.x = Math.sin(time * 3) * 0.05;
      ring.visible = state.keys !== null;
    },
  };
}

function createBin(scene: THREE.Scene) {
  const { x, z } = middleOf(bin);
  const group = pivot(scene, x, 0, z);
  const green = new THREE.MeshLambertMaterial({ color: 0x3d9b6a, side: THREE.DoubleSide });
  part(group, new THREE.CylinderGeometry(0.44, 0.34, 0.72, 20, 1, true), green, [0, 0.36, 0], [1, 1, 1]);
  part(group, new THREE.TorusGeometry(0.44, 0.045, 8, 24).rotateX(Math.PI / 2), paint(0x2d7a52), [0, 0.72, 0], [1, 1, 1]);
  part(group, tube, paint(0x1f4f38), [0, 0.3, 0], [0.38, 0.04, 0.38]);
  // A paw print on the front.
  const pale = paint(0xeafff2);
  part(group, ball, pale, [0, 0.32, 0.385], [0.1, 0.08, 0.03]);
  for (const [px, py] of [[-0.12, 0.43], [-0.04, 0.48], [0.04, 0.48], [0.12, 0.43]] as const) part(group, ball, pale, [px, py, 0.4], [0.035, 0.045, 0.03]);
  const shade = createBlob(0.5);
  shade.position.y = 0.02;
  group.add(shade);
}

function createChair(scene: THREE.Scene) {
  const { x, z } = middleOf(chair);
  const group = pivot(scene, x, 0, z);
  group.rotation.y = 0.5;
  const pink = paint(0xf08fa6);
  part(group, box, pink, [0, 0.4, 0], [0.62, 0.1, 0.58]);
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) part(group, box, pink, [side * 0.26, 0.18, front * 0.24], [0.08, 0.38, 0.08]);
    part(group, box, pink, [side * 0.26, 0.85, -0.26], [0.08, 0.9, 0.08]);
  }
  part(group, box, paint(0xffc4d6), [0, 1.05, -0.26], [0.5, 0.4, 0.06]);
  const words = board(['TIME', 'OUT'], 0.72, 0.6, '#ffe14d', '#a83a2c');
  words.position.set(-5.52, 2.05, -EDGE_Z + 0.06);
  words.rotation.z = 0.05;
  scene.add(words);
}

function createTrough(scene: THREE.Scene) {
  const { x, z } = middleOf(trough);
  const wide = trough.x1 - trough.x0;
  const long = trough.z1 - trough.z0;
  const group = pivot(scene, x, 0, z);
  const wood = paint(0xb0763c);
  const deep = paint(0x8a5a2b);
  part(group, box, deep, [0, 0.12, 0], [wide - 0.1, 0.1, long - 0.1]);
  for (const side of [-1, 1]) {
    part(group, box, wood, [side * (wide / 2 - 0.04), 0.3, 0], [0.08, 0.36, long]);
    part(group, box, wood, [0, 0.32, side * (long / 2 - 0.04)], [wide + 0.06, 0.44, 0.08]);
    part(group, box, deep, [0, 0.06, side * (long / 2 - 0.25)], [wide + 0.16, 0.12, 0.14]);
  }
  const words = board(['YUM!'], 0.5, 0.26, '#fff3dc', '#a83a2c');
  words.position.set(0, 0.32, long / 2 + 0.005);
  group.add(words);
  // Nobody knows what's in it.
  const slop = pivot(group, 0, 0.3, 0);
  const green = paint(0x93a83a);
  part(slop, box, green, [0, 0, 0], [wide - 0.14, 0.12, long - 0.14]);
  const lumps = Array.from({ length: 9 }, (_, i) => part(
    slop, ball, i % 3 ? green : paint([0xd5e07a, 0x7a5a2b, 0xd98a9a][i / 3]!),
    [Math.sin(i * 2.4) * 0.17, 0.06, (i / 8 - 0.5) * (long - 0.4)], [0.12, 0.07, 0.13],
  ));
  const bucket = pivot(scene, x + 0.55, 0, z);
  const swing = pivot(bucket, 0, 0, 0);
  const steel = new THREE.MeshLambertMaterial({ color: 0xaab6c2, side: THREE.DoubleSide });
  part(swing, new THREE.CylinderGeometry(0.42, 0.32, 0.6, 18, 1, true), steel, [0, 0, 0], [1, 1, 1]);
  part(swing, tube, steel, [0, -0.29, 0], [0.32, 0.03, 0.32]);
  part(swing, tube, green, [0, 0.2, 0], [0.38, 0.05, 0.38]);
  part(bucket, tube, deep, [0, 2.4, 0], [0.025, 4.2, 0.025]);
  const stream = part(scene, tube, green, [x, 1, z], [0.14, 1, 0.2]);
  return {
    show(feeding: State['feeding'], time: number) {
      const since = feeding ? SIGN_SECONDS - feeding.left : 0;
      slop.visible = !!feeding && since > POUR_SECONDS * 0.6;
      slop.position.y = 0.16 + 0.16 * Math.min(1, Math.max(0, (since / POUR_SECONDS - 0.6) / 0.4));
      lumps.forEach((lump, i) => { lump.position.y = 0.05 + Math.max(0, Math.sin(time * 2.5 + i * 1.9)) * 0.05; });
      // Down it comes, over it goes, and back up out of the way.
      bucket.visible = !!feeding && since < POUR_SECONDS + 1;
      const down = Math.min(1, since / (POUR_SECONDS * 0.35)) - Math.max(0, since - POUR_SECONDS);
      bucket.position.y = 1.75 + (1 - down) * 3;
      const tip = Math.min(1, Math.max(0, (since / POUR_SECONDS - 0.4) / 0.2));
      swing.rotation.z = tip * 2 * Math.min(1, Math.max(0, down));
      stream.visible = !!feeding && since > POUR_SECONDS * 0.55 && since < POUR_SECONDS * 0.98;
      stream.scale.x = 0.12 + Math.sin(time * 30) * 0.02;
      stream.scale.y = 1.3;
    },
  };
}

function createKeys(scene: THREE.Scene, glow: THREE.Material) {
  const group = new THREE.Group();
  const gold = new THREE.MeshLambertMaterial({ color: 0xffd23d, emissive: 0x7a5200 });
  const silver = new THREE.MeshLambertMaterial({ color: 0xe8e2d0, emissive: 0x444444 });
  part(group, new THREE.TorusGeometry(0.2, 0.05, 8, 22), gold, [0, 0.62, 0], [1, 1, 1]);
  for (const [turn, metal] of [[0.45, gold], [-0.4, silver]] as const) {
    const key = pivot(group, 0, 0.44, 0);
    key.rotation.z = turn;
    part(key, tube, metal, [0, -0.22, 0], [0.045, 0.46, 0.045]);
    for (const y of [-0.3, -0.42]) part(key, box, metal, [0.09, y, 0], [0.13, 0.06, 0.05]);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 28).rotateX(-Math.PI / 2), glow);
  ring.renderOrder = 3;
  scene.add(group, ring);
  const at = new THREE.Vector3();
  let isNew = true;
  return {
    /** `over` is where they float while someone has them. */
    show(keys: State['keys'], over: THREE.Vector3 | null, floor: number, dt: number, time: number) {
      group.visible = ring.visible = keys !== null;
      if (!keys) {
        isNew = true;
        return;
      }
      if (over) at.copy(over);
      else at.set(keys.x, floor + 0.1 + Math.abs(Math.sin(time * 4)) * 0.2, keys.z);
      if (isNew) group.position.copy(at);
      isNew = false;
      group.position.lerp(at, 1 - Math.exp(-(over ? 22 : 12) * dt));
      group.rotation.y = Math.sin(time * 3) * 0.7;
      group.scale.setScalar(over ? 1.05 : 1.2);
      ring.visible = !over;
      ring.position.set(keys.x, floor + 0.05, keys.z);
    },
  };
}

export function createFixtures(scene: THREE.Scene, glow: THREE.Material) {
  createBin(scene);
  createChair(scene);
  const theDoor = createDoor(scene, glow);
  const theTrough = createTrough(scene);
  const theKeys = createKeys(scene, glow);
  return {
    show(state: State, sinceEscape: number, dt: number, time: number) {
      theDoor.show(state, sinceEscape, dt, time);
      theTrough.show(state.feeding, time);
    },
    showKeys: theKeys.show,
  };
}
