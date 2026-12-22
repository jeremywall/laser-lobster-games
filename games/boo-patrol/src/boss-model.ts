import * as THREE from 'three';
import type { DropKind } from './boss.ts';
import { ball, createLabel, cube, dome, paint, part, pivot, rod, spike } from './models.ts';
import type { GhostModel } from './models.ts';
import { DROP_HIT, WAKE_SECONDS } from './tuning.ts';
import { createFurniture } from './world.ts';

/** Old Grumblewick, and the furniture that falls when he bangs on the roof. */

/**
 * A giant, grumpy old ghost, just out of bed: a pale blue nightshirt of a ghost with baggy eyes, bushy
 * brows and a walrus mustache, a stripy nightcap with a pompom, tartan slippers and big soft hands.
 */
export function createBoss(): GhostModel {
  const group = new THREE.Group();
  const color = new THREE.Color(0xa9c0ff);
  const calm = color.clone().multiplyScalar(0.36);
  const queasy = new THREE.Color(0x5f9a10);
  const angry = new THREE.Color(0xb02a28);
  const skin = new THREE.MeshLambertMaterial({ color, emissive: calm.clone(), transparent: true, opacity: 0.93 });
  const deep = new THREE.MeshLambertMaterial({ color: 0x7f95e0, emissive: 0x26305a, transparent: true, opacity: 0.9 });
  const lidded = new THREE.MeshLambertMaterial({ color: 0x8fa4ec, emissive: 0x2c3866 });
  const hair = new THREE.MeshLambertMaterial({ color: 0xf6f2ff, emissive: 0x4a4658 });
  const red = new THREE.MeshLambertMaterial({ color: 0xd84a5a, emissive: 0x3a1016 });
  const cream = new THREE.MeshLambertMaterial({ color: 0xfff0d0, emissive: 0x3a3428 });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const black = new THREE.MeshBasicMaterial({ color: 0x1b1430 });

  const drop = new THREE.Mesh(new THREE.CircleGeometry(1.7, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }));
  drop.position.y = 0.03;
  group.add(drop);

  const body = pivot(group, 0, 0, 0);
  // A big pear in a nightshirt, wide at the hem.
  const outline = [[0, 4.1], [0.5, 4.02], [0.92, 3.72], [1.12, 3.25], [1.18, 2.8], [1.32, 2.3], [1.62, 1.6], [1.78, 1], [1.7, 0.62]]
    .map(([r, y]) => new THREE.Vector2(r!, y!)).reverse();
  part(body, new THREE.LatheGeometry(outline, 28), skin, [0, 0, 0], [1, 1, 0.9]);
  const hem = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    const strand = pivot(body, Math.sin(angle) * 1.5, 0.75, Math.cos(angle) * 1.35);
    part(strand, spike, i % 2 ? skin : deep, [0, -0.28, 0], [0.38, i % 2 ? 0.8 : 0.6, 0.32], [Math.PI, 0, 0]);
    return strand;
  });
  // A collar and three buttons, and stripes round the shirt.
  part(body, new THREE.TorusGeometry(1.2, 0.09, 8, 30).rotateX(Math.PI / 2), hair, [0, 2.55, 0], [1, 1, 0.9]);
  for (const [y, z] of [[2.2, 1.24], [1.75, 1.42], [1.3, 1.56]] as const) part(body, ball, red, [0, y, z], [0.1, 0.1, 0.06]);
  part(body, new THREE.TorusGeometry(1.75, 0.05, 6, 34).rotateX(Math.PI / 2), deep, [0, 1.05, 0], [1, 1, 0.9]);
  // One patch pocket, with a hankie in it.
  part(body, cube, deep, [0.68, 1.75, 1.22], [0.5, 0.5, 0.08], [-0.24, 0.45, 0]);
  part(body, spike, hair, [0.68, 2.06, 1.18], [0.16, 0.3, 0.06], [-0.24, 0.45, 0]);

  // The nightcap: stripes that get narrower, flopped over to one side with a pompom on the end.
  const cap = pivot(body, 0, 3.72, -0.05);
  cap.rotation.z = -0.1;
  part(cap, new THREE.TorusGeometry(0.9, 0.17, 8, 26).rotateX(Math.PI / 2), hair, [0, 0.02, 0], [1, 1, 0.94]);
  let at = pivot(cap, 0, 0.05, 0);
  const folds: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const wide = 0.88 - i * 0.135;
    part(at, new THREE.CylinderGeometry(wide - 0.125, wide, 0.36, 20), i % 2 ? cream : red, [0, 0.18, 0], [1, 1, 0.94]);
    at = pivot(at, 0, 0.34, 0);
    folds.push(at);
  }
  part(at, ball, hair, [0, 0.14, 0], [0.26, 0.26, 0.26]);

  // The face.
  const eyes = [-1, 1].map((side) => {
    const eye = pivot(body, side * 0.4, 3.24, 0.86);
    part(eye, ball, deep, [0, -0.13, -0.02], [0.32, 0.26, 0.1]);
    part(eye, ball, white, [0, 0, 0], [0.27, 0.3, 0.14]);
    const pupil = part(eye, ball, black, [0, 0, 0.12], [0.11, 0.13, 0.05]);
    const lid = part(eye, dome, lidded, [0, 0, 0], [0.3, 0.3, 0.19]);
    const swirl = part(eye, new THREE.TorusGeometry(0.13, 0.028, 6, 18, Math.PI * 1.7), black, [0, 0, 0.13], [1, 1, 1]);
    // Bushy: a row of tufts.
    const brow = pivot(eye, 0, 0.36, 0.1);
    for (let i = 0; i < 4; i++) part(brow, ball, hair, [(i - 1.5) * 0.14 * side, Math.sin(i * 0.9) * 0.05, 0], [0.13, 0.09, 0.09], [0, 0, side * 0.3]);
    return { eye, pupil, lid, swirl, brow, side };
  });
  part(body, ball, new THREE.MeshLambertMaterial({ color: 0xff9ab0, emissive: 0x5a2030 }), [0, 2.98, 1.12], [0.2, 0.17, 0.18]);
  const mouth = part(body, ball, black, [0, 2.6, 1.04], [0.3, 0.16, 0.12]);
  const cheeks = [-1, 1].map((side) => part(body, ball, skin, [side * 0.62, 2.78, 0.78], [0.3, 0.26, 0.24]));
  const mustache = [-1, 1].map((side) => {
    const half = pivot(body, side * 0.08, 2.83, 1.12);
    for (const [x, y, size] of [[0.12, 0, 0.17], [0.31, -0.06, 0.16], [0.48, -0.07, 0.12], [0.61, 0, 0.08]] as const) part(half, ball, hair, [side * x, y, -x * 0.32], [size, size * 0.8, size * 0.8]);
    return half;
  });

  // Big soft hands on short arms.
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 1.25, 2.35, 0.15);
    part(arm, ball, skin, [side * 0.35, -0.1, 0.06], [0.52, 0.3, 0.3], [0, 0, side * -0.35]);
    const hand = pivot(arm, side * 0.88, -0.32, 0.12);
    part(hand, ball, hair, [side * -0.16, 0.05, 0], [0.16, 0.24, 0.24]);
    part(hand, ball, skin, [0, 0, 0], [0.3, 0.27, 0.27]);
    for (const a of [-0.5, 0, 0.5]) part(hand, ball, skin, [side * 0.22, Math.sin(a) * 0.24, Math.cos(a) * 0.12], [0.13, 0.1, 0.1]);
    return arm;
  });
  // Tartan slippers, treading the air.
  const slippers = [-1, 1].map((side) => {
    const foot = pivot(group, side * 0.62, 0.42, 0.75);
    part(foot, ball, red, [0, 0, 0.1], [0.34, 0.22, 0.52]);
    part(foot, cube, cream, [0, 0.17, 0.2], [0.08, 0.05, 0.6]);
    part(foot, cube, cream, [0, 0.18, 0.18], [0.5, 0.04, 0.07]);
    part(foot, rod, paint(0x3a2a3a), [0, -0.16, 0.08], [0.32, 0.08, 0.5]);
    part(foot, ball, hair, [0, 0.16, 0.5], [0.12, 0.12, 0.12]);
    return foot;
  });

  const alarm = createLabel('!', '#ff5a4a', 0.15);
  alarm.position.y = 6.4;
  const zzz = createLabel('💤', '#ffffff', 0.08);
  zzz.position.set(1.3, 4.4, 0);
  group.add(alarm, zzz);
  // Stars that whirl round his head in a daze.
  const stars = pivot(group, 0, 3.7, 0);
  const starry = new THREE.MeshBasicMaterial({ color: 0xffe25a });
  for (let i = 0; i < 6; i++) {
    const star = pivot(stars, Math.sin((i / 6) * 6.283) * 1.5, 0, Math.cos((i / 6) * 6.283) * 1.5);
    part(star, spike, starry, [0, 0.07, 0], [0.13, 0.2, 0.06]);
    part(star, spike, starry, [0, -0.02, 0], [0.13, 0.2, 0.06], [0, 0, Math.PI]);
  }

  let last = 0;
  let wokeAt: number | null = null;
  /** Where his arms are, his lean, and how far he's sunk, easing from one pose to the next. */
  const now = { arms: 0, lean: 0, sunk: 0, puff: 1 };
  return {
    group,
    pose({ mood, beams, sleepy, tired, time }) {
      const dt = Math.min(0.1, Math.max(0, time - last));
      last = time;
      const waking = mood === 'wake';
      if (waking) wokeAt ??= time;
      else wokeAt = null;
      const up = waking ? Math.min(1, (time - wokeAt!) / (WAKE_SECONDS * 0.7)) : 1;
      const held = beams > 0 && !sleepy;
      const cross = mood === 'spit' || mood === 'slam';
      const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-speed * dt));
      // Arms up to bang on the roof, and down again in a flash.
      now.arms = ease(now.arms, mood === 'slam' ? 1.9 : waking ? 1.5 : mood === 'spit' ? -0.5 : sleepy ? -0.7 : 0, mood === 'slam' || waking ? 7 : 26);
      now.lean = ease(now.lean, mood === 'spit' ? -0.24 : mood === 'slam' ? -0.12 : sleepy ? 0.1 : 0.04, 9);
      now.sunk = ease(now.sunk, sleepy ? 0.75 : 0, 6);
      now.puff = ease(now.puff, mood === 'spit' ? 1.75 : 1, mood === 'spit' ? 4 : 20);

      const bob = Math.sin(time * 1.5) * 0.14 * (sleepy ? 0.3 : 1);
      body.position.set(held ? Math.sin(time * 45) * 0.05 : 0, 0.55 + bob - now.sunk - (1 - up) * 6, 0);
      body.rotation.set(now.lean, 0, held ? Math.sin(time * 11) * 0.06 : sleepy ? Math.sin(time * 1.3) * 0.12 : Math.sin(time * 0.9) * 0.03);
      const squash = sleepy ? 0.88 : 1 + Math.sin(time * 1.5 + 1) * 0.012;
      body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      drop.visible = up > 0.2;
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        arm.rotation.z = side * (now.arms + Math.sin(time * 1.5 + i) * 0.1 + (held ? Math.sin(time * 17 + i * 2) * 0.4 : 0));
      });
      slippers.forEach((foot, i) => {
        foot.visible = up > 0.7;
        foot.position.y = 0.42 + bob * 0.6 - now.sunk * 0.2;
        foot.rotation.x = sleepy ? -0.9 : Math.sin(time * 2.4 + i * Math.PI) * 0.35;
        foot.position.z = 0.75 + now.sunk * 0.9;
      });
      hem.forEach((strand, i) => { strand.rotation.set(Math.sin(time * 2.6 + i) * 0.16, 0, Math.cos(time * 2.2 + i * 1.3) * 0.16); });
      // The cap flops over, and swings.
      folds.forEach((fold, i) => { fold.rotation.z = -0.3 - i * 0.05 + Math.sin(time * 1.9 - i * 0.5) * 0.05; });

      const blink = (time % 4.1) < 0.14;
      for (const { eye, pupil, lid, swirl, brow, side } of eyes) {
        // Sleepy eyes at the best of times.
        const shut = blink || (waking && up < 0.6) ? 1 : cross ? 0.42 : held ? 0.12 : 0.5;
        lid.visible = !sleepy;
        lid.position.y = 0.3 - shut * 0.34;
        lid.scale.y = Math.max(0.02, shut * 0.38);
        pupil.visible = !sleepy;
        pupil.position.x = held ? Math.sin(time * 8) * 0.09 : Math.sin(time * 0.7) * 0.05;
        swirl.visible = sleepy;
        swirl.rotation.z = time * 5 * side;
        eye.scale.setScalar(held ? 1.12 : 1);
        brow.position.y = 0.36 + (held || waking ? 0.1 : cross ? -0.08 : 0);
        brow.rotation.z = side * (cross ? 0.55 : held ? -0.35 : 0.15);
      }
      const yawn = waking && up > 0.35 ? Math.sin(Math.min(1, (up - 0.35) / 0.65) * Math.PI) : 0;
      const mutter = Math.max(0, Math.sin(time * 9) * Math.sin(time * 2.3)) * 0.08;
      mouth.scale.set(mood === 'spit' ? 0.14 : 0.3 + yawn * 0.12, mood === 'spit' ? 0.14 : mood === 'slam' ? 0.36 : 0.1 + mutter + yawn * 0.42 + (held ? 0.14 : 0), 0.12);
      for (const cheek of cheeks) cheek.scale.set(0.3 * now.puff, 0.26 * now.puff, 0.24 * now.puff);
      mustache.forEach((half, i) => { half.rotation.z = (i ? 1 : -1) * (Math.sin(time * 9) * mutter * 2 + (mood === 'slam' || yawn > 0.3 ? 0.35 : 0)); });

      const flash = cross ? 0.55 + Math.sin(time * 16) * 0.2 : 0;
      skin.emissive.copy(calm).lerp(mood === 'spit' ? queasy : angry, flash);
      skin.opacity = sleepy ? 0.8 : 0.93 - tired * 0.08;
      alarm.visible = cross && Math.sin(time * 14) > -0.4;
      zzz.visible = sleepy || (waking && up < 0.45);
      stars.visible = sleepy;
      stars.rotation.y = time * 2.6;
      stars.position.y = 3.95 - now.sunk + Math.sin(time * 3) * 0.08;
    },
  };
}

// --- Falling furniture ---

export interface DropModel {
  group: THREE.Group;
  /** `falls` is how many seconds until it lands, and `down` how many since it did, or null. Returns whether there's anything left to see. */
  show(falls: number, down: number | null, time: number): boolean;
}
/** It comes into view this many seconds before it lands, this fast. */
const IN_SIGHT = 0.75;
const FALL_SPEED = 19;
const BITS_SECONDS = 2.2;
const SPLINTERS = [0x8a5a34, 0xf1e6cc, 0xc25b6e, 0x5f3d26];

/** A shadow with a red edge that closes in on where it'll land, the furniture itself, and what's left of it. */
export function createDrop(kind: DropKind): DropModel {
  const group = new THREE.Group();
  const flat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const dark = part(group, new THREE.CircleGeometry(DROP_HIT, 28).rotateX(-Math.PI / 2), flat(0x000000, 0.5), [0, 0.04, 0], [1, 1, 1]);
  const edge = part(group, new THREE.RingGeometry(DROP_HIT - 0.1, DROP_HIT, 36).rotateX(-Math.PI / 2), flat(0xff4a4a, 0.95), [0, 0.06, 0], [1, 1, 1]);
  const closing = part(group, new THREE.RingGeometry(0.965, 1, 36).rotateX(-Math.PI / 2), flat(0xffd23d, 0.9), [0, 0.07, 0], [1, 1, 1]);
  const furniture = createFurniture(kind);
  group.add(furniture);
  const dust = flat(0xd8ccc0, 0.6);
  const ring = part(group, new THREE.RingGeometry(0.72, 1, 30).rotateX(-Math.PI / 2), dust, [0, 0.12, 0], [1, 1, 1]);
  const bits = Array.from({ length: 16 }, (_, i) => {
    const size = 0.1 + ((i * 7) % 5) * 0.045;
    const mesh = part(group, cube, new THREE.MeshLambertMaterial({ color: SPLINTERS[i % SPLINTERS.length]!, transparent: true }), [0, 0, 0], [size * 2.2, size * 0.5, size]);
    return { mesh, angle: i * 2.4, out: 1.6 + ((i * 5) % 7) * 0.45, up: 2 + ((i * 3) % 5) * 0.8 };
  });
  return {
    group,
    show(falls, down, time) {
      const landed = down !== null;
      dark.visible = edge.visible = closing.visible = !landed;
      furniture.visible = !landed && falls < IN_SIGHT;
      if (!landed) {
        dark.scale.setScalar(Math.max(0.25, 1 - falls * 0.4));
        (edge.material as THREE.MeshBasicMaterial).opacity = 0.7 + Math.sin(time * 14) * 0.3;
        closing.scale.setScalar(DROP_HIT * (1 + falls * 0.6));
        furniture.position.y = falls * FALL_SPEED;
        furniture.rotation.set(falls * 1.4, falls * 2, falls * 0.9);
      }
      const t = down ?? 0;
      ring.visible = landed && t < 0.45;
      ring.scale.setScalar(0.8 + t * 6);
      dust.opacity = Math.max(0, 0.6 - t * 1.4);
      for (const { mesh, angle, out, up } of bits) {
        mesh.visible = landed;
        const lands = (up + Math.sqrt(up * up + 2 * 9.8 * 0.5)) / 9.8;
        const s = Math.min(t, lands);
        mesh.position.set(Math.sin(angle) * out * s, Math.max(0.05, 0.5 + up * s - 4.9 * s * s), Math.cos(angle) * out * s);
        mesh.rotation.set(s * 9, angle, s * 6);
        (mesh.material as THREE.MeshLambertMaterial).opacity = Math.min(1, Math.max(0, (BITS_SECONDS - t) * 2));
      }
      return t < BITS_SECONDS;
    },
  };
}
