import * as THREE from 'three';
import { ball, cone, createBlob, drawn, paint, part, pivot, tube } from './shapes.ts';
import type { Out } from './shared.ts';
import type { Pose } from './signs.ts';

/**
 * The people, straight out of bed: pajamas in their player's color, some in robes, with slippers and messy hair.
 * They're made of simple chunky shapes, about 1.9 m tall, and face +z. Also the words that float over them.
 */

const SKIN = [0xf3c19b, 0xa8683c, 0xe0a070, 0x7a4a2c, 0xffd3b0, 0xc68650, 0x935a34, 0xeab488];
const HAIR = [0x6b3e1e, 0x1f1a1a, 0xd9702a, 0x2b1a12, 0xe8c25a, 0x8d8d95, 0x3d2413, 0xa54a2a];
const HIPS = 0.56;
/** One jump, up and down, in seconds. */
export const JUMP_SECONDS = 0.46;
const JUMP_HEIGHT = 0.85;
/** How long a shove's lunge shows, in seconds. */
const LUNGE_SECONDS = 0.3;

const capsule = new THREE.CapsuleGeometry(1, 2, 6, 12);

/** Pajama cloth in someone's color, with stripes, dots or checks. */
function cloth(color: THREE.Color, pattern: number): THREE.MeshLambertMaterial {
  const map = drawn(128, 128, (g) => {
    g.fillStyle = `#${color.getHexString()}`;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.72;
    if (pattern === 0) for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 5, 128);
    if (pattern === 1) {
      for (let x = 0; x < 8; x++) {
        for (let y = 0; y < 6; y++) {
          g.beginPath();
          g.arc(x * 16 + (y % 2) * 8 + 4, y * 22 + 11, 3.6, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    if (pattern === 2) {
      g.globalAlpha = 0.4;
      for (let i = 0; i < 128; i += 32) {
        g.fillRect(i, 0, 13, 128);
        g.fillRect(0, i, 128, 13);
      }
    }
  });
  return new THREE.MeshLambertMaterial({ map });
}

export interface Look {
  /** How far they've walked, which swings their legs. */
  stride: number;
  /** 0 is standing still and 1 is walking. */
  pace: number;
  pose: Pose | null;
  holding: boolean;
  stunned: boolean;
  safe: boolean;
  doing: boolean;
  eating: boolean;
  /** Pulling a face, having stopped eating. */
  face: boolean;
  out: Out | null;
  /** Seconds since they last shoved. */
  sinceShove: number;
  /** Seconds, for things that wobble. */
  time: number;
  dt: number;
}

/** Everything a pose moves. Each eases toward where the pose wants it. */
const REST = {
  x: 0, y: HIPS, rx: 0, ry: 0, rz: 0, head: 0, nod: 0,
  armLx: 0, armLz: 0.16, armRx: 0, armRz: 0.16, legL: 0, legR: 0, spread: 0,
};
type Joints = typeof REST;

function jointsFor({ pose, holding, stunned, eating, face, out, sinceShove, stride, pace, time }: Look): Joints {
  const j = { ...REST };
  const swing = Math.sin(stride * 3.4) * pace;
  j.legL = swing * 0.8;
  j.legR = -swing * 0.8;
  j.armLx = -swing * 0.7;
  j.armRx = swing * 0.7;
  j.rz = swing * 0.05;
  j.y += Math.abs(swing) * 0.05;
  if (holding) {
    j.armRx = -1.15;
    j.armRz = 0.35;
  }
  if (stunned) {
    j.rx = -0.4;
    j.rz = Math.sin(time * 24) * 0.25;
    j.armLz = 1.5 + Math.sin(time * 28) * 0.5;
    j.armRz = 1.5 + Math.cos(time * 28) * 0.5;
    return j;
  }
  if (out === 'carried') {
    // Flat on their front over the gorilla's head, kicking.
    j.y = 0.1;
    j.rx = Math.PI / 2;
    j.nod = -0.6;
    j.legL = Math.sin(time * 16) * 0.6;
    j.legR = -j.legL;
    j.armLz = 1.9 + Math.sin(time * 14) * 0.5;
    j.armRz = 1.9 + Math.cos(time * 14) * 0.5;
    return j;
  }
  if (out === 'caught') {
    j.rz = Math.sin(time * 40) * 0.04;
    j.armLz = j.armRz = 2.5;
    j.nod = -0.2;
    return j;
  }
  if (out === 'chair') {
    // Arms folded, in a sulk.
    j.y = 0.2;
    j.legL = j.legR = -1.42;
    j.armLx = j.armRx = -1.05;
    j.armLz = j.armRz = -0.55;
    j.nod = 0.3;
    j.head = Math.sin(time * 1.6) * 0.12;
    return j;
  }
  if (eating) {
    j.rx = 0.42;
    j.nod = 0.15 + Math.sin(time * 13) * 0.14;
    j.armLx = -1.75 + Math.sin(time * 13) * 0.55;
    j.armRx = holding ? -1.15 : -1.75 - Math.sin(time * 13) * 0.55;
    j.armLz = j.armRz = -0.25;
    return j;
  }
  if (face) {
    j.rx = -0.18;
    j.nod = -0.1;
    j.head = Math.sin(time * 22) * 0.22;
    j.armLz = 0.9 + Math.sin(time * 20) * 0.25;
    if (!holding) j.armRz = 0.9 - Math.sin(time * 20) * 0.25;
    return j;
  }
  if (pose === 'sit') {
    j.y = 0.2;
    j.legL = j.legR = -1.42;
    j.spread = 0.2;
    j.armLx = -0.5;
    j.nod = Math.sin(time * 2) * 0.06;
    if (!holding) j.armRx = -0.5;
  } else if (pose === 'jump') {
    const hop = Math.abs(Math.sin((time * Math.PI) / JUMP_SECONDS));
    j.y = HIPS + hop * JUMP_HEIGHT;
    j.armLz = 1.4 + hop * 1.2;
    if (!holding) j.armRz = 1.4 + hop * 1.2;
    j.legL = 0.5 * hop;
    j.legR = -0.35 * hop;
  } else if (pose === 'dance') {
    const beat = time * 7;
    j.ry = Math.sin(beat / 2) * 0.5;
    j.rz = Math.sin(beat) * 0.2;
    j.x = Math.sin(beat) * 0.12;
    j.y = HIPS + Math.abs(Math.cos(beat)) * 0.12;
    j.armLz = 1.7 + Math.sin(beat) * 1.1;
    j.armRz = holding ? 0.6 + Math.sin(beat) * 0.3 : 1.7 - Math.sin(beat) * 1.1;
    j.legL = Math.max(0, Math.sin(beat)) * -0.8;
    j.legR = Math.max(0, -Math.sin(beat)) * -0.8;
    j.spread = 0.14;
    j.head = Math.sin(beat + 0.5) * 0.25;
  } else if (pose === 'wave') {
    j.armLz = 2.45 + Math.sin(time * 11) * 0.45;
    j.head = 0.16;
    j.rz = 0.06;
  } else if (pose === 'lie') {
    // On their side, facing the crowd, with their middle where they stood.
    j.y = 0.36;
    j.x = 0.4;
    j.rz = Math.PI / 2;
    j.armLx = -0.7;
    j.armRz = holding ? 0.35 : 0.1;
    j.legL = -0.35;
    j.legR = 0.1;
    j.head = -0.15;
    j.nod = Math.sin(time * 2.2) * 0.05;
  }
  if (sinceShove < LUNGE_SECONDS) {
    const out = Math.sin((Math.PI * sinceShove) / LUNGE_SECONDS);
    j.rx += out * 0.5;
    j.armLx = -1.55;
    j.armLz = 0;
    if (!holding) {
      j.armRx = -1.55;
      j.armRz = 0;
    }
  }
  return j;
}

export function createPerson(color: string, seat: number) {
  const group = new THREE.Group();
  const main = new THREE.Color(color);
  const pajamas = cloth(main, seat % 3);
  const pale = paint(main.clone().lerp(new THREE.Color(0xffffff), 0.65));
  const deep = paint(main.clone().multiplyScalar(0.55));
  const skin = paint(SKIN[seat % SKIN.length]!);
  const hair = paint(HAIR[seat % HAIR.length]!);
  const black = paint(0x14202b);
  const white = paint(0xffffff);

  const body = pivot(group, 0, HIPS, 0);
  part(body, ball, pajamas, [0, 0.3, 0], [0.4, 0.46, 0.34]);
  for (const y of [0.2, 0.36, 0.52]) part(body, ball, white, [0, y, 0.33 - Math.abs(y - 0.3) * 0.15], [0.04, 0.04, 0.03]);
  const robed = seat % 2 === 1;
  if (robed) {
    // A robe, open down the front, with a belt.
    const gap = 0.9;
    const robe = new THREE.SphereGeometry(1, 20, 12, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, 0, Math.PI * 0.62);
    const thick = new THREE.MeshLambertMaterial({ color: main.clone().multiplyScalar(0.62), side: THREE.DoubleSide });
    part(body, robe, thick, [0, 0.12, 0], [0.5, 0.72, 0.44]);
    part(body, new THREE.TorusGeometry(1, 0.12, 6, 22).rotateX(Math.PI / 2), pale, [0, 0.22, 0], [0.48, 0.5, 0.43]);
    part(body, ball, pale, [0.1, 0.18, 0.42], [0.07, 0.12, 0.05]);
  }

  const head = pivot(body, 0, 0.72, 0);
  part(head, ball, skin, [0, 0.27, 0], [0.38, 0.38, 0.36]);
  for (const side of [-1, 1]) {
    part(head, ball, skin, [side * 0.37, 0.25, 0], [0.08, 0.1, 0.07]);
    part(head, ball, white, [side * 0.14, 0.29, 0.3], [0.1, 0.12, 0.08]);
    part(head, ball, black, [side * 0.135, 0.27, 0.365], [0.05, 0.062, 0.035]);
    // Only half awake: heavy lids, drooping at the outside.
    const lid = part(head, ball, skin, [side * 0.15, 0.385, 0.3], [0.13, 0.065, 0.1]);
    lid.rotation.z = -side * 0.22;
  }
  const mouth = part(head, ball, paint(0xa33a34), [0, 0.12, 0.33], [0.08, 0.045, 0.04]);
  /** Out as far as it'll go, for feeding time. */
  const tongue = part(head, ball, paint(0xff7f96), [0, 0.02, 0.38], [0.075, 0.14, 0.04]);
  // Bed hair: a cap of it with tufts going every which way.
  part(head, new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.44), hair, [0, 0.3, -0.03], [0.41, 0.41, 0.4]);
  part(head, ball, hair, [0, 0.27, -0.14], [0.38, 0.36, 0.28]);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seat;
    const out = 0.12 + (i / 9) * 0.26;
    const tuft = part(head, cone, hair, [Math.sin(a) * out, 0.68 - out * 0.5, Math.cos(a) * out * 0.7 - 0.05], [0.1, 0.3, 0.1]);
    tuft.rotation.set(Math.cos(a * 1.7) * 0.8, 0, -Math.sin(a) * 0.9 + Math.sin(i * 5 + seat) * 0.4);
  }
  if (seat % 4 === 2) {
    // An eye mask, pushed up.
    part(head, ball, deep, [0, 0.47, 0.26], [0.27, 0.09, 0.13]);
  }

  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.18, -0.02, 0);
    part(leg, capsule, pajamas, [0, -0.2, 0], [0.13, 0.1, 0.13]);
    const slipper = pivot(leg, 0, -0.46, 0.07);
    const fluffy = seat % 3 === 0 ? paint(0xffc4d6) : robed ? deep : pale;
    part(slipper, ball, fluffy, [0, 0, 0], [0.15, 0.1, 0.22]);
    if (seat % 3 === 0) for (const ear of [-1, 1]) part(slipper, ball, fluffy, [ear * 0.07, 0.13, 0.06], [0.035, 0.11, 0.03]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.36, 0.55, 0);
    part(arm, capsule, robed ? deep : pajamas, [0, -0.2, 0], [0.105, 0.1, 0.105]);
    part(arm, tube, pale, [0, -0.38, 0], [0.12, 0.06, 0.12]);
    part(arm, ball, skin, [0, -0.47, 0], [0.105, 0.105, 0.105]);
    return arm;
  });
  /** What they're holding goes here. */
  const hand = pivot(arms[1]!, 0, -0.52, 0.02);

  // Stars going round their head just after a shove.
  const stars = pivot(group, 0, 1.95, 0);
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    part(stars, new THREE.OctahedronGeometry(1, 0), gold, [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], [0.13, 0.13, 0.13]);
  }
  const bubble = part(
    group, ball, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }),
    [0, 0.95, 0], [0.85, 1.1, 0.8],
  );
  bubble.renderOrder = 6;
  const blob = createBlob(0.5);
  blob.position.y = 0.03;
  group.add(blob);
  const zzz = createLabel('Zzz', '#ffffff');
  group.add(zzz);
  /** A bright ring in your color, or green while they're doing what the sign says. */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.62, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
  );
  ring.position.y = 0.04;
  ring.renderOrder = 3;
  group.add(ring);

  const now = { ...REST };
  const healthy = skin.color.clone();
  const queasy = healthy.clone().lerp(new THREE.Color(0x8fd052), 0.7);
  return {
    group,
    hand,
    zzz,
    show(look: Look, isMe: boolean) {
      const want = jointsFor(look);
      const ease = 1 - Math.exp(-18 * look.dt);
      for (const key of Object.keys(now) as (keyof Joints)[]) now[key] += (want[key] - now[key]) * ease;
      // A hop is quick, so its height isn't smoothed away.
      if (look.pose === 'jump' && !look.stunned) now.y = want.y;
      body.position.set(now.x, now.y, 0);
      body.rotation.set(now.rx, now.ry, now.rz);
      head.rotation.set(now.nod, 0, now.head);
      arms[0]!.rotation.set(now.armLx, 0, -now.armLz);
      arms[1]!.rotation.set(now.armRx, 0, now.armRz);
      legs[0]!.rotation.set(now.legL, 0, -now.spread);
      legs[1]!.rotation.set(now.legR, 0, now.spread);
      const isGreen = look.face && !look.out;
      skin.color.lerp(isGreen ? queasy : healthy, ease);
      tongue.visible = isGreen;
      const chew = Math.abs(Math.sin(look.time * 13));
      if (look.eating) mouth.scale.set(0.12, 0.05 + chew * 0.07, 0.05);
      else if (isGreen || look.out === 'caught') mouth.scale.set(0.12, 0.09, 0.05);
      else mouth.scale.set(0.08, 0.045, 0.04);
      stars.visible = look.stunned;
      stars.rotation.y = look.time * 7;
      bubble.visible = look.safe && !look.stunned;
      const lying = look.pose === 'lie' && !look.stunned && !look.out;
      blob.visible = look.out !== 'carried';
      blob.scale.set(lying ? 1 : 0.5, 1, 0.5);
      zzz.visible = lying;
      zzz.position.set(-0.75, 1.05 + ((look.time * 0.6) % 1) * 0.5, 0);
      zzz.material.opacity = 1 - ((look.time * 0.6) % 1) * 0.8;
      ring.visible = (isMe && !look.out) || look.doing;
      ring.material.color.set(look.doing ? 0x5dff7a : main);
      ring.scale.setScalar(look.doing ? 1.12 + Math.sin(look.time * 8) * 0.08 : 1);
    },
  };
}

/** Words that float in the room and stay the same size on screen (see `sizeLabel`). */
export function createLabel(text: string, color: string): THREE.Sprite {
  const font = '800 44px "Nunito Variable", sans-serif';
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const wide = Math.ceil(measure.measureText(text).width) + 36;
  return sprite(drawn(wide, 64, (g) => {
    g.font = font;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 12;
    g.strokeStyle = '#2b1608';
    g.strokeText(text, 18, 34);
    g.fillStyle = color;
    g.fillText(text, 18, 34);
  }), wide / 64);
}

/** How many times taller the check mark is than a name. */
export const CHECK_SIZE = 1.7;

/** The check mark over someone who's doing what the sign says. It sits on top of their name on screen, however steeply the camera looks down. */
export function createCheck(): THREE.Sprite {
  const check = sprite(drawn(96, 96, (g) => {
    g.beginPath();
    g.arc(48, 48, 40, 0, Math.PI * 2);
    g.fillStyle = '#22b14c';
    g.fill();
    g.lineWidth = 7;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.beginPath();
    g.moveTo(28, 50);
    g.lineTo(43, 65);
    g.lineTo(69, 33);
    g.lineWidth = 12;
    g.lineCap = g.lineJoin = 'round';
    g.stroke();
  }), 1);
  check.center.set(0.5, -0.85 / CHECK_SIZE);
  return check;
}

/** A heart between two partners on a sign for two. */
export function createHeart(): THREE.Sprite {
  const heart = sprite(drawn(96, 96, (g) => {
    g.beginPath();
    g.moveTo(48, 84);
    g.bezierCurveTo(4, 50, 6, 14, 30, 14);
    g.bezierCurveTo(42, 14, 48, 26, 48, 30);
    g.bezierCurveTo(48, 26, 54, 14, 66, 14);
    g.bezierCurveTo(90, 14, 92, 50, 48, 84);
    g.fillStyle = '#ff5a78';
    g.fill();
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = '#ffffff';
    g.stroke();
  }), 1);
  heart.center.set(0.5, 0.5);
  return heart;
}

function sprite(map: THREE.Texture, wide: number): THREE.Sprite {
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false }));
  label.userData.wide = wide;
  label.center.set(0.5, 0);
  label.renderOrder = 10;
  return label;
}

/** `tall` is a share of the screen's height, as three.js measures it: see `label` in view.ts. */
export function sizeLabel(label: THREE.Sprite, tall: number): void {
  label.scale.set(tall * (label.userData.wide as number), tall, 1);
}
