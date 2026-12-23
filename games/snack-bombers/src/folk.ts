import * as THREE from 'three';
import { GRANNY, isHere, KID, PEOPLE, personAt, SIZES } from './beach.ts';
import type { Person } from './beach.ts';
import { angleTo } from './physics.ts';
import { createLabel, dice, paint, Sculpture } from './shapes.ts';
import type { TroubleView } from './shared.ts';
import { SODA, WATERMELON } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import { CROSS_SECONDS } from './tuning.ts';
import { waterline } from './wave.ts';

/**
 * Everybody on the beach: cartoon people of all ages, in ordinary beach clothes. Each has a body of their own, and all the
 * arms and legs are one draw. They face +z. When they're robbed or splatted they jump up and down and shout about it.
 * What the kid with the water gun and granny hold is in fighters.ts.
 */

const SKINS = [0xffd9b8, 0xf2bd91, 0xd99a68, 0xb0713f, 0x8a5530, 0x633c22];
const HAIRS = [0x2b1d14, 0x5b3b26, 0x8a5a2b, 0xd9a441, 0xc4562a, 0x1c1c24];
const BRIGHTS = [0xe5484d, 0x3f7fd6, 0xf2b632, 0x35a06f, 0xb05bd6, 0xff8a3d, 0x27b5b5, 0xff6fa3];
const WHITE = 0xffffff;
const DARK = 0x1c2230;

/** How long they're cross for on screen. */
const CROSS = 3.4;

/** From the shoulders and hips of a grown-up: where each arm and leg joins on. */
const SHOULDER = { x: 0.42, y: 1.62 };
const HIP = { x: 0.19, y: 0.86 };

interface Look { skin: number; body: THREE.BufferGeometry }

/** The head, hair and hat, and the clothes, of a grown-up. Children are the same but smaller, with bigger heads. */
function dress(person: Person, i: number): Look {
  const random = dice(i * 7919 + 13);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const skin = pick(SKINS);
  const old = person.age === 'old';
  const hair = old ? pick([0xf2f2f2, 0xcfd2d6]) : pick(HAIRS);
  const [first, second] = [pick(BRIGHTS), pick(BRIGHTS)];
  const s = new Sculpture();
  const big = { tot: 1.55, kid: 1.3, teen: 1.1, grown: 1, old: 1.04 }[person.age];
  const style = person.stance === 'serve' ? 0 : Math.floor(random() * 4);

  // Clothes: a T-shirt or a flowery shirt with shorts, a sundress, or a swimsuit with shorts over it.
  const round = old ? 1.16 : 1;
  if (style === 2) {
    s.tube(first, [0, 1.02, 0], [0.5 * round, 0.86, 0.38 * round], { top: 0.62, sides: 12 }).ball(first, [0, 1.42, 0], [0.33 * round, 0.28, 0.25 * round]);
    for (let n = 0; n < 7; n++) s.bead(WHITE, [Math.sin(n * 0.9) * 0.43 * round, 0.76 + (n % 3) * 0.2, Math.cos(n * 0.9) * 0.33 * round], [0.06, 0.06, 0.05]);
    for (const x of [-0.2, 0.2]) s.box(first, [x, 1.62, 0.02], [0.08, 0.2, 0.34]);
    s.bead(skin, [0, 1.58, 0], [0.34, 0.16, 0.2]);
  } else {
    s.ball(first, [0, 1.3, 0], [0.4 * round, 0.46, 0.28 * round]).tube(second, [0, 0.86, 0], [0.4 * round, 0.34, 0.3 * round], { top: 0.92, sides: 12 });
    if (style === 1) for (let n = 0; n < 9; n++) s.bead(n % 2 ? WHITE : second, [Math.sin(n * 0.72) * 0.36 * round, 1.12 + (n % 3) * 0.17, Math.cos(n * 0.72) * 0.25 * round], [0.08, 0.08, 0.05]);
    if (style === 0) s.tube(WHITE, [0, 1.3, 0], [0.405 * round, 0.12, 0.29 * round], { sides: 12 });
    // Sleeves, except on a swimsuit.
    if (style !== 3) for (const x of [-1, 1]) s.bead(first, [x * 0.4, 1.56, 0], [0.18, 0.17, 0.18]);
    else s.bead(skin, [0, 1.62, 0], [0.37, 0.13, 0.2]);
  }
  if (person.stance === 'serve') s.box(WHITE, [0, 1.15, 0.28], [0.5, 0.75, 0.06]);

  // A head, with rosy cheeks and a smile.
  const y = 1.84 + 0.26 * big;
  const r = 0.33 * big;
  s.tube(skin, [0, 1.76, 0], [0.12, 0.2, 0.12], { sides: 8 }).ball(skin, [0, y, 0], [r, r * 1.05, r]);
  const shades = person.stance === 'lie' || (person.age !== 'tot' && random() < 0.35);
  for (const x of [-1, 1]) {
    s.bead(skin, [x * r, y, 0], [r * 0.2, r * 0.26, r * 0.16]).bead(0xff9d8a, [x * r * 0.56, y - r * 0.28, r * 0.76], [r * 0.18, r * 0.13, r * 0.1]);
    if (shades) s.bead(DARK, [x * r * 0.38, y + r * 0.12, r * 0.86], [r * 0.32, r * 0.24, r * 0.16]);
    else s.bead(DARK, [x * r * 0.36, y + r * 0.12, r * 0.92], [r * 0.12, r * 0.18, r * 0.08]);
  }
  if (shades) s.box(DARK, [0, y + r * 0.16, r * 0.9], [r * 0.5, r * 0.08, r * 0.1]);
  s.bead(skin, [0, y - r * 0.06, r * 1.02], [r * 0.14, r * 0.12, r * 0.14]).box(0x9c3b34, [0, y - r * 0.42, r * 0.88], [r * 0.5, r * 0.09, r * 0.1]);

  const bald = old && random() < 0.4;
  if (!bald) s.ball(hair, [0, y + r * 0.3, -r * 0.18], [r * 1.07, r * 0.86, r * 1.02]);
  else for (const x of [-1, 1]) s.bead(hair, [x * r * 0.86, y + r * 0.05, -r * 0.2], [r * 0.26, r * 0.4, r * 0.55]);
  const long = !bald && random() < 0.5;
  if (long && old) s.bead(hair, [0, y + r * 1.15, -r * 0.35], [r * 0.45, r * 0.4, r * 0.45]);
  else if (long) s.bead(hair, [0, y - r * 0.45, -r * 0.6], [r * 0.85, r * 1.1, r * 0.45]);
  const top = pick(['sun', 'cap', 'bucket', 'none', 'none'] as const);
  const cloth = pick(BRIGHTS);
  if (person.stance === 'serve') s.box(WHITE, [0, y + r * 1.02, 0], [r * 1.1, r * 0.4, r * 1.8]).box(first, [0, y + r * 0.92, 0], [r * 1.14, r * 0.14, r * 1.84]);
  else if (top === 'sun' || (bald && top === 'none')) s.ball(0xf2dca0, [0, y + r * 0.62, 0], [r * 1.9, r * 0.12, r * 1.9]).ball(0xf2dca0, [0, y + r * 0.85, 0], [r * 1, r * 0.62, r * 1]).tube(cloth, [0, y + r * 0.76, 0], [r * 1.05, r * 0.2, r * 1.05], { sides: 12 });
  else if (top === 'cap') s.ball(cloth, [0, y + r * 0.46, 0], [r * 1.1, r * 0.78, r * 1.1]).box(cloth, [0, y + r * 0.5, r * 1.2], [r * 1.2, r * 0.12, r * 0.9]);
  else if (top === 'bucket') s.tube(cloth, [0, y + r * 0.85, 0], [r * 1.05, r * 0.7, r * 1.05], { top: 0.8, sides: 12 }).tube(cloth, [0, y + r * 0.48, 0], [r * 1.5, r * 0.24, r * 1.5], { top: 0.72, sides: 12 });
  // A rubber ring for the swimmers.
  if (person.stance === 'swim') {
    for (let n = 0; n < 10; n++) s.bead(n % 2 ? WHITE : cloth, [Math.sin((n / 10) * Math.PI * 2) * 0.72, 1.08, Math.cos((n / 10) * Math.PI * 2) * 0.72], [0.28, 0.2, 0.28]);
  }
  if (person.stance === 'dig') s.tube(cloth, [0.95, 0.24, 0.75], [0.24, 0.46, 0.24], { top: 1.25, sides: 12 }).ring(WHITE, [0.95, 0.48, 0.75], 0.27, 0.03);
  return { skin, body: s.shape() };
}

const UP = new THREE.Vector3(0, -1, 0);
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** A rubber ring, for a grown-up: white, and painted in stripes. */
function ringShape(): THREE.BufferGeometry {
  const s = new Sculpture();
  for (let n = 0; n < 12; n++) s.bead(n % 2 ? WHITE : 0xff5a4a, [Math.sin((n / 12) * Math.PI * 2) * 0.74, 1.06, Math.cos((n / 12) * Math.PI * 2) * 0.74], [0.27, 0.2, 0.27]);
  return s.shape();
}

export function createFolk(scene: THREE.Scene) {
  const material = paint();
  const looks = PEOPLE.map(dress);
  const bodies = looks.map(({ body }) => {
    const mesh = new THREE.Mesh(body, material);
    mesh.rotation.order = 'YXZ';
    scene.add(mesh);
    return mesh;
  });
  // Every arm and leg hangs down 1 from where it joins on, with a hand or a foot at the end.
  const limbs = new THREE.InstancedMesh(new Sculpture().tube(WHITE, [0, -0.46, 0], [0.8, 0.96, 0.8], { top: 1.2, sides: 6 }).bead(WHITE, [0, -1, 0], [1.15, 0.13, 1.15]).shape(), new THREE.MeshLambertMaterial(), PEOPLE.length * 4);
  limbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  limbs.frustumCulled = false;
  const tint = new THREE.Color();
  PEOPLE.forEach((_, i) => { for (let n = 0; n < 4; n++) limbs.setColorAt(i * 4 + n, tint.set(looks[i]!.skin)); });
  scene.add(limbs);
  // A rubber ring for everyone the big wave gets. Nobody knows where they come from.
  const floats = new THREE.InstancedMesh(ringShape(), new THREE.MeshLambertMaterial({ vertexColors: true }), PEOPLE.length);
  floats.frustumCulled = false;
  floats.count = 0;
  scene.add(floats);

  const state = PEOPLE.map((p, i) => ({ yaw: p.yaw, cross: 0, toward: 0, duck: 0, reach: 1, step: i, mess: -1 as SnackKind | -1, messy: 0, awake: 1, dry: 0 }));
  const pose = new THREE.Object3D();
  const joint = new THREE.Matrix4();
  const way = new THREE.Vector3();
  /** Where each one's shadow goes. */
  const spots = PEOPLE.map(() => ({ x: 0, z: 0, size: 0 }));

  const shouts: { label: THREE.Sprite; who: number; left: number }[] = [];
  const hush = (i: number) => {
    const { label } = shouts[i]!;
    scene.remove(label);
    label.material.map?.dispose();
    label.material.dispose();
    shouts.splice(i, 1);
  };

  const head = new THREE.Vector3();
  function shout(who: number, text: string) {
    const already = shouts.findIndex((s) => s.who === who);
    if (already >= 0) hush(already);
    else if (shouts.length >= 5) hush(0);
    const label = createLabel(text, '#12324a', '#ffffff');
    scene.add(label);
    shouts.push({ label, who, left: 2.2 });
  }

  return {
    shout,
    spots,
    /** Where somebody's body is, for what they're holding. */
    matrixOf: (who: number) => bodies[who]!.matrix,
    /** Whether they've still got lunch all over them, or are still cross, so they're no points. */
    crossed: (who: number) => state[who]!.messy > 0,
    /** Calls back with everybody who's wearing a snack, and where it goes. */
    wearing(each: (kind: SnackKind, at: THREE.Vector3, size: number, yaw: number) => void) {
      state.forEach((p, i) => {
        if (p.messy <= 0 || p.mess < 0) return;
        const size = SIZES[PEOPLE[i]!.age];
        each(p.mess, head.set(0, 2.62 + (1 - size) * 0.5, 0.05).applyMatrix4(bodies[i]!.matrix), 0.62 * Math.min(1, p.messy * 3), p.yaw);
      });
    },
    /** Somebody's just been robbed by whoever's at x, z, or had `mess` land on them. */
    robbed(who: number, text: string, x: number, z: number, time: number, wave: number, mess: SnackKind | -1 = -1) {
      const p = state[who];
      if (!p) return;
      const at = personAt(PEOPLE[who]!, time, wave);
      p.cross = CROSS;
      p.messy = CROSS_SECONDS;
      p.mess = mess;
      p.toward = Math.atan2(x - at.x, z - at.z);
      shout(who, text);
    },
    /** `holding` says who has a snack in their hand, and `gulls` are where the gulls are, for ducking. */
    update(dt: number, time: number, holding: ReadonlySet<number>, gulls: readonly { x: number; y: number; z: number }[], trouble: TroubleView, swinging: number, camera: THREE.Camera, now: number, still: boolean, wave: number, crowd: number) {
      const line = wave < 0 ? -Infinity : waterline(time - wave);
      let floating = 0;
      PEOPLE.forEach((person, i) => {
        const p = state[i]!;
        const body = bodies[i]!;
        body.visible = isHere(person, crowd);
        if (!body.visible) {
          for (let n = 0; n < 4; n++) limbs.setMatrixAt(i * 4 + n, NOWHERE);
          spots[i] = { x: 0, z: 0, size: 0 };
          return;
        }
        const at = personAt(person, time, wave);
        const size = SIZES[person.age];
        const swept = person.stance !== 'swim' && at.afloat > 0.3;
        const stance = swept ? 'swim' : person.stance;
        // The sea's gone out from under them.
        p.dry += ((person.stance === 'swim' && line > at.z + 1 ? 1 : 0) - p.dry) * (1 - Math.exp(-dt * 5));
        const before = p.cross;
        p.cross = Math.max(0, p.cross - dt);
        const cross = p.cross > 0;
        p.messy = Math.max(0, p.messy - dt);
        // The kid with the water gun, and granny, who gets out of her chair when she wakes up.
        const aiming = i === KID && trouble.kid.aim !== '' && !cross;
        const lifting = i === GRANNY && !cross && (trouble.granny.mode === 'lift' || swinging > 0);
        p.awake += ((i === GRANNY && trouble.granny.mode === 'doze' && !cross ? 0 : 1) - p.awake) * (1 - Math.exp(-dt * 8));
        const asleep = 1 - p.awake;
        // A big jump at first, and then little angry ones. Whoever's lying down or sitting gets up.
        const since = CROSS - p.cross;
        const up = cross && (stance === 'lie' || stance === 'sit' || stance === 'dig') ? Math.min(1, since * 6, p.cross * 3) : 0;
        const hop = cross && !still ? Math.abs(Math.sin(since * 8)) * (since < 0.4 ? (p.mess === WATERMELON ? 2.2 : 0.7) : 0.22) * Math.min(1, p.cross) : 0;
        if (before > 0 && !cross) p.toward = 0;
        const near = stance !== 'swim' && stance !== 'guard' && !aiming && !cross && gulls.some((g) => g.y < 3.6 && Math.hypot(g.x - at.x, g.z - at.z) < 3.2);
        p.duck += ((near ? 1 : 0) - p.duck) * (1 - Math.exp(-dt * 12));
        p.reach += ((holding.has(i) && !cross ? 1 : 0) - p.reach) * (1 - Math.exp(-dt * 9));
        const want = cross && stance !== 'walk' ? p.toward : i === KID ? trouble.kid.yaw : i === GRANNY && asleep < 0.5 ? trouble.granny.yaw : at.yaw;
        p.yaw += angleTo(p.yaw, want) * Math.min(1, dt * 9);
        if (at.walking) p.step += dt * 6.5 / Math.sqrt(size);

        const seated = (stance === 'sit' || stance === 'dig' || stance === 'lie') ? 1 - up : asleep;
        const flat = stance === 'lie' ? 1 - up : 0;
        // How far down everything is: on the sand, on a bench, or in the sea.
        const bench = (stance === 'sit' && person.z < -25) || stance === 'guard' ? 0.62 : 0.2;
        let y = hop + (at.walking ? Math.abs(Math.sin(p.step)) * 0.07 : 0);
        y -= seated * (0.72 * size - (flat > 0 ? 0 : bench));
        if (stance === 'swim') y = (-0.95 * size + Math.sin(time * 1.6 + i) * 0.12) * (1 - p.dry) + hop;
        y += at.y;
        const breathe = 1 + Math.sin(time * 2 + i) * 0.012;
        body.position.set(at.x, y, at.z);
        // Soda spins them round, and granny's whole swing goes round with her.
        const spun = still ? 0 : cross && p.mess === SODA ? Math.max(0, 1.6 - since) ** 2 * 7 : i === GRANNY ? swinging * Math.PI * 2 : 0;
        body.rotation.set(-flat * 1.5 + p.duck * 0.45 * (1 - flat) + asleep * 0.22, p.yaw + spun, stance === 'swim' ? Math.sin(time * 1.3 + i) * 0.06 : at.walking ? Math.sin(p.step) * 0.04 : cross && !still ? Math.sin(since * 17) * 0.06 : 0);
        body.scale.set(size, size * breathe * (1 - p.duck * 0.12), size);
        if (flat > 0) {
          // On their back, with their feet toward the sea.
          body.position.y = y * (1 - flat) + (0.34 * size + at.y) * flat;
          body.position.x -= Math.sin(p.yaw) * 0.9 * flat * -1;
          body.position.z += Math.cos(p.yaw) * 0.9 * flat;
        }
        body.updateMatrix();
        if (swept) floats.setMatrixAt(floating++, body.matrix);
        spots[i] = { x: at.x, z: at.z, size: stance === 'swim' ? 0 : (0.62 + flat * 0.3) * size };

        for (let n = 0; n < 4; n++) {
          const side = n % 2 ? -1 : 1;
          const arm = n < 2;
          if (arm) {
            pose.position.set(side * SHOULDER.x, SHOULDER.y, 0);
            if (cross) way.set(side * (0.45 + Math.sin(since * 19 + n * 2) * 0.35), 1, 0.25);
            else if (stance === 'kite') way.set(side * -0.3, 0.55 + Math.sin(time * 2.2 + n) * 0.12, 0.8);
            else if (swept && side > 0) way.set(0.5, 1, 0.1 + Math.sin(time * 7 + i) * 0.4);
            else if (aiming) way.set(side * -0.35, 0.12, 0.9);
            else if (stance === 'squirt' || (swept && i === KID)) way.set(side * -0.3, -0.35, 0.8);
            else if (lifting && side < 0) way.set(0.05, swinging > 0 ? -0.1 : 0.9, swinging > 0 ? 1 : 0.2);
            else if (stance === 'guard' && side < 0) way.set(-0.05, asleep > 0.5 ? -0.6 : -0.25, 0.9);
            else if (p.duck > 0.4) way.set(side * -0.25, 0.8, 0.35);
            else if (stance === 'dig') way.set(side * 0.1, -0.45 + Math.sin(time * 5 + n * 2) * 0.3, 0.8);
            else if (stance === 'lie') way.set(side * 0.75, 0.6, -0.1);
            else if (stance === 'swim' && side > 0) way.set(0.9, -0.3 + Math.sin(time * 3 + i) * 0.3, 0.4);
            else way.set(side * 0.22, -1, at.walking ? Math.sin(p.step) * side * 0.6 : seated * 0.5);
            // Holding a snack out, for anybody to see. It's their right hand.
            if (side < 0 && p.reach > 0.01 && !cross) way.lerp(HOLD, p.reach);
          } else {
            pose.position.set(side * HIP.x, HIP.y, 0);
            if (at.walking) way.set(0, -1, Math.sin(p.step) * -side * 0.55);
            else if (flat > 0.5) way.set(side * 0.12, -1, 0.05);
            else if (seated > 0.5) way.set(side * 0.3, bench > 0.5 ? -0.75 : -0.18, 0.9);
            else way.set(side * 0.06, -1, cross ? Math.sin(since * 16) * side * 0.35 : 0);
          }
          pose.quaternion.setFromUnitVectors(UP, way.normalize());
          const thick = arm ? 0.1 : 0.13;
          pose.scale.set(thick, stance === 'swim' && !arm && p.dry < 0.5 ? 0.01 : arm ? 0.72 : bench > 0.5 && seated > 0.5 ? 0.7 : 0.84, thick);
          pose.updateMatrix();
          limbs.setMatrixAt(i * 4 + n, joint.multiplyMatrices(body.matrix, pose.matrix));
        }
      });
      limbs.instanceMatrix.needsUpdate = true;
      floats.count = floating;
      floats.visible = floating > 0;
      floats.instanceMatrix.needsUpdate = true;

      for (let i = shouts.length - 1; i >= 0; i--) {
        const s = shouts[i]!;
        s.left -= dt;
        if (s.left <= 0) {
          hush(i);
          continue;
        }
        const { x, y, z } = bodies[s.who]!.position;
        const size = Math.min(2.4, Math.max(0.8, camera.position.distanceTo(s.label.position.set(x, Math.max(0, y) + 3.4 * SIZES[PEOPLE[s.who]!.age] + 0.5 + (still ? 0 : Math.sin(now / 60) * 0.05), z)) * 0.05)) * Math.min(1, (2.2 - s.left) * 8, s.left * 5);
        s.label.scale.set(size * (s.label.userData.wide as number), size, 1);
      }
    },
  };
}

/** From a shoulder to `handAt`, for a grown-up: the arm's a bit short of it, and the snack covers the gap. */
const HOLD = new THREE.Vector3(-0.2, 0.23, 0.75).normalize();
