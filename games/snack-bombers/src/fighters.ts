import * as THREE from 'three';
import { GRANNY, KID, PEOPLE } from './beach.ts';
import type { Bits } from './bits.ts';
import { angleTo, clamp } from './physics.ts';
import { createLabel, paint, Sculpture } from './shapes.ts';
import type { TroubleView } from './shared.ts';
import { AIM_SECONDS, GRANNY_REACH } from './tuning.ts';

/** What whoever fights back has with them: the water gun and its water, granny's chair and umbrella, and the dog, which is all its own. */

const WHITE = 0xffffff;
const DARK = 0x2a2028;
/** How long granny's swing and the squirt take on screen. */
const SWING = 0.4;
const STREAM = 12;

function dogBody(): THREE.BufferGeometry {
  const [fur, pale] = [0xc98a45, 0xf4e2c2];
  const s = new Sculpture()
    .ball(fur, [0, 0.92, -0.05], [0.42, 0.4, 0.78]).ball(pale, [0, 0.8, 0.2], [0.36, 0.34, 0.5]).ball(fur, [0, 1.28, 0.72], [0.36, 0.34, 0.36])
    .ball(pale, [0, 1.17, 1.06], [0.2, 0.17, 0.26]).bead(DARK, [0, 1.27, 1.3], [0.09, 0.07, 0.07]).ball(0xff7d8c, [0.05, 1.01, 1.16], [0.08, 0.04, 0.17], [0.5, 0, 0])
    .ring(0xe5484d, [0, 1.06, 0.5], 0.32, 0.06, [0.5, 0, 0]).bead(0xffd23c, [0, 0.78, 0.68], [0.09, 0.09, 0.05]).ball(fur, [0, 0.95, -0.7], [0.32, 0.32, 0.25]);
  for (const x of [-1, 1]) {
    s.bead(DARK, [x * 0.15, 1.38, 1.0], [0.055, 0.07, 0.04]).bead(WHITE, [x * 0.165, 1.41, 1.03], [0.02, 0.02, 0.02]);
    s.ball(0x8a5628, [x * 0.36, 1.28, 0.66], [0.1, 0.28, 0.17], [0, 0, x * 0.35]);
  }
  return s.shape();
}

function createDog() {
  const root = new THREE.Group();
  const material = paint();
  const body = new THREE.Mesh(dogBody(), material);
  // The front pair and the back pair, which swing opposite ways.
  const pair = (z: number) => {
    const s = new Sculpture();
    for (const x of [-0.24, 0.24]) s.tube(0xc98a45, [x, -0.33, 0], [0.1, 0.66, 0.1], { sides: 7 }).bead(0xf4e2c2, [x, -0.65, 0.05], [0.13, 0.09, 0.17]);
    const mesh = new THREE.Mesh(s.shape(), material);
    mesh.position.set(0, 0.74, z);
    body.add(mesh);
    return mesh;
  };
  const legs = [pair(0.42), pair(-0.55)];
  const tail = new THREE.Mesh(new Sculpture().ball(0xc98a45, [0, 0.26, -0.12], [0.1, 0.34, 0.12], [-0.5, 0, 0]).bead(0xf4e2c2, [0, 0.52, -0.25], [0.09, 0.12, 0.1]).shape(), material);
  tail.position.set(0, 1.12, -0.82);
  body.add(tail);
  root.add(body);
  root.scale.setScalar(1.25);
  return { root, body, legs, tail };
}

/** A big bright plastic water gun, pointing along +z, held by its handle. */
const gunShape = () => new Sculpture().box(0x4fd13f, [0, 0.05, 0.3], [0.24, 0.26, 1.15]).box(0xff7a1f, [0, -0.2, 0], [0.16, 0.36, 0.2], [0.25, 0, 0]).ball(0x3fb4f0, [0, 0.33, 0.12], [0.24, 0.24, 0.42]).tube(0xff7a1f, [0, 0.05, 1], [0.09, 0.35, 0.09], { sides: 8, turn: [Math.PI / 2, 0, 0] }).ring(0xffd23c, [0, 0.05, 0.85], 0.13, 0.05).shape();
/** Granny's umbrella, rolled up, pointing along +y from its handle. */
const brollyShape = () => new Sculpture().ring(0x7a4a24, [0.13, -0.32, 0], 0.13, 0.045).tube(0x7a4a24, [0, 0.1, 0], [0.05, 0.9, 0.05], { sides: 6 }).tube(0xb05bd6, [0, 1.3, 0], [0.24, 1.7, 0.24], { top: 0.2, sides: 9 }).tube(0xffd23c, [0, 0.55, 0], [0.26, 0.12, 0.26], { sides: 9 }).tube(0xe8e8ee, [0, 2.3, 0], [0.04, 0.4, 0.04], { sides: 6 }).shape();
const chairShape = () => new Sculpture().box(0x3f7fd6, [0, 0.52, 0], [0.95, 0.07, 0.85]).box(WHITE, [0, 0.525, 0], [0.32, 0.08, 0.86]).box(0x3f7fd6, [0, 1.1, -0.5], [0.95, 1.1, 0.07], [-0.2, 0, 0]).box(WHITE, [0, 1.1, -0.49], [0.32, 1.1, 0.08], [-0.2, 0, 0])
  .tube(0xb98a5a, [0.5, 0.27, 0.35], [0.05, 0.55, 0.05], { sides: 6 }).tube(0xb98a5a, [-0.5, 0.27, 0.35], [0.05, 0.55, 0.05], { sides: 6 }).tube(0xb98a5a, [0.5, 0.27, -0.4], [0.05, 0.55, 0.05], { sides: 6 }).tube(0xb98a5a, [-0.5, 0.27, -0.4], [0.05, 0.55, 0.05], { sides: 6 }).shape();

/** `folk` says where people are, so what they hold stays in their hands. */
export function createFighters(scene: THREE.Scene, matrixOf: (person: number) => THREE.Matrix4) {
  const material = paint();
  const held = (shape: THREE.BufferGeometry) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return mesh;
  };
  const gun = held(gunShape());
  const brolly = held(brollyShape());
  const granny = PEOPLE[GRANNY]!;
  const chair = new THREE.Mesh(chairShape(), material);
  chair.position.set(granny.x, 0, granny.z - 0.25);
  scene.add(chair);

  /** How far granny's umbrella reaches, while she's awake to swing it. */
  const reach = new THREE.Mesh(new THREE.RingGeometry(GRANNY_REACH - 0.16, GRANNY_REACH, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb05bd6, transparent: true, opacity: 0.5, depthWrite: false }));
  reach.position.set(granny.x, 0.13, granny.z);
  reach.renderOrder = 2;
  const swoosh = new THREE.Mesh(new THREE.CircleGeometry(GRANNY_REACH, 40, 0, Math.PI * 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
  swoosh.position.set(granny.x, 2, granny.z);
  swoosh.renderOrder = 5;
  const snore = createLabel('Zzz', '#ffffff');
  snore.position.set(granny.x, 3.4, granny.z);
  scene.add(reach, swoosh, snore);

  /** The warning before a squirt: a star on the end of the gun, and a line to whoever it's for. */
  const glint = new THREE.Mesh(new Sculpture().box(WHITE, [0, 0, 0], [0.12, 1.5, 0.12]).box(WHITE, [0, 0, 0], [1.5, 0.12, 0.12]).box(WHITE, [0, 0, 0], [0.09, 0.8, 0.09], [0, 0, Math.PI / 4]).box(WHITE, [0, 0, 0], [0.8, 0.09, 0.09], [0, 0, Math.PI / 4]).shape(), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(glint, line);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.85 }), STREAM);
  drops.frustumCulled = false;
  drops.count = 0;
  scene.add(drops);
  /** Where the front of the water's been, newest first. */
  let stream: THREE.Vector3[] = [];

  const dog = createDog();
  scene.add(dog.root);
  const alert = createLabel('!', '#12324a', '#ffe066');
  scene.add(alert);
  const at = { x: NaN, y: 0, z: 0, yaw: 0, step: 0, crouch: 0 };

  let swung = 0;
  const pose = new THREE.Object3D();
  const spot = new THREE.Vector3();
  const muzzle = new THREE.Vector3();
  /** Puts something in somebody's hands: where it is on a grown-up, and how it's turned. */
  const give = (mesh: THREE.Mesh, person: number, x: number, y: number, z: number, tip: number, lean = 0) => {
    pose.position.set(x, y, z);
    pose.rotation.set(tip, 0, lean);
    pose.scale.setScalar(1);
    pose.updateMatrix();
    mesh.matrix.multiplyMatrices(matrixOf(person), pose.matrix);
    mesh.matrixWorldNeedsUpdate = true;
  };

  return {
    swing() { swung = SWING; },
    /** How far through her swing granny is, 0 to 1, for turning her round, or 0. */
    get swinging() { return swung > 0 ? 1 - swung / SWING : 0; },
    /** `target` is where whoever the kid's aiming at is drawn. */
    update(trouble: TroubleView, target: { x: number; y: number; z: number } | null, dt: number, now: number, camera: THREE.Camera, bits: Bits, still: boolean) {
      // The kid.
      const aiming = trouble.kid.aim !== '';
      give(gun, KID, 0, aiming ? 1.62 : 1.3, 0.62, aiming ? -0.35 : 0.25);
      muzzle.set(0, 0.1, 1.3).applyMatrix4(gun.matrix);
      glint.visible = aiming;
      line.visible = aiming && !!target;
      if (aiming) {
        const near = clamp(1 - trouble.kid.left / AIM_SECONDS, 0, 1);
        glint.position.copy(muzzle);
        glint.quaternion.copy(camera.quaternion);
        if (!still) glint.rotateZ(now / 260);
        glint.scale.setScalar((0.7 + near * 1.1) * clamp(camera.position.distanceTo(muzzle) / 16, 0.8, 2.2) * (still ? 1 : 0.85 + Math.sin(now / 45) * 0.15));
        if (target) {
          line.position.copy(muzzle);
          line.lookAt(spot.set(target.x, target.y, target.z));
          line.scale.set(1 + near, 1 + near, muzzle.distanceTo(spot));
        }
      }
      // Its water, in a long line that breaks up behind.
      if (trouble.water) {
        const front = spot.set(...trouble.water);
        if (stream.length === 0) stream = [muzzle.clone()];
        const last = stream[0]!;
        const steps = clamp(Math.ceil(last.distanceTo(front) / 0.9), 1, 6);
        const from = last.clone();
        for (let i = 1; i <= steps; i++) stream.unshift(from.clone().lerp(front, i / steps));
        bits.throw(0x9fe8f5, front.x, front.y, front.z, (Math.random() - 0.5) * 4, 1, (Math.random() - 0.5) * 4, 0.12, 0.5);
      } else stream.splice(Math.max(0, stream.length - 2));
      stream.length = Math.min(stream.length, STREAM);
      stream.forEach((p, i) => {
        pose.position.copy(p);
        pose.rotation.set(0, 0, 0);
        pose.scale.setScalar(0.34 * (1 - (i / STREAM) * 0.75));
        pose.updateMatrix();
        drops.setMatrixAt(i, pose.matrix);
      });
      drops.count = stream.length;
      drops.visible = stream.length > 0;
      drops.instanceMatrix.needsUpdate = true;

      // Granny.
      swung = Math.max(0, swung - dt);
      const { mode } = trouble.granny;
      if (swung > 0) give(brolly, GRANNY, -0.5, 1.5, 0.75, Math.PI / 2 - 0.1);
      else if (mode === 'lift') give(brolly, GRANNY, -0.42, 2.45, 0.15, -0.35);
      else if (mode === 'doze') give(brolly, GRANNY, -0.15, 1.25, 0.55, 1.5, 1.3);
      else give(brolly, GRANNY, -0.5, 1.5, 0.62, 0.35);
      reach.visible = mode !== 'doze';
      (reach.material as THREE.MeshBasicMaterial).opacity = mode === 'lift' ? 0.95 : 0.45;
      swoosh.visible = swung > 0;
      swoosh.rotation.y = (swung / SWING) * Math.PI * 2;
      (swoosh.material as THREE.MeshBasicMaterial).opacity = (swung / SWING) * 0.5;
      snore.visible = mode === 'doze';
      const high = clamp(camera.position.distanceTo(snore.position) * 0.045, 0.7, 2.2) * (still ? 1 : 1 + Math.sin(now / 400) * 0.15);
      snore.position.y = 3 + (still ? 0 : ((now / 1300) % 1) * 0.6);
      snore.scale.set(high * (snore.userData.wide as number), high, 1);

      // The dog.
      const d = trouble.dog;
      if (Number.isNaN(at.x) || Math.hypot(d.x - at.x, d.z - at.z) > 8) Object.assign(at, { x: d.x, y: d.y, z: d.z, yaw: d.yaw });
      const ease = 1 - Math.exp(-dt * 16);
      const [bx, bz] = [at.x, at.z];
      at.x += (d.x - at.x) * ease;
      at.y += (d.y - at.y) * ease;
      at.z += (d.z - at.z) * ease;
      at.yaw += angleTo(at.yaw, d.yaw) * ease;
      const speed = dt > 0 ? Math.hypot(at.x - bx, at.z - bz) / dt : 0;
      const leaping = d.mode === 'leap';
      at.step += dt * clamp(speed, 0, 11) * 2.1;
      at.crouch += ((d.mode === 'crouch' ? 1 : 0) - at.crouch) * (1 - Math.exp(-dt * 18));
      const swing = leaping ? -1 : Math.sin(at.step) * clamp(speed / 6, 0, 0.75);
      dog.legs[0]!.rotation.x = swing;
      dog.legs[1]!.rotation.x = -swing;
      dog.tail.rotation.z = still ? 0 : Math.sin(now / (d.mode === 'rest' ? 190 : 70)) * 0.6;
      dog.root.position.set(at.x, at.y, at.z);
      dog.root.rotation.y = at.yaw;
      dog.body.position.y = -at.crouch * 0.28 + (leaping || still ? 0 : Math.abs(Math.sin(at.step)) * 0.08);
      dog.body.rotation.x = leaping ? -0.45 : at.crouch * 0.18;
      alert.visible = d.mode === 'crouch';
      const big = clamp(camera.position.distanceTo(dog.root.position) * 0.09, 1.3, 3);
      alert.position.set(at.x, at.y + 2.6 + big * 0.4, at.z);
      alert.scale.set(big * (alert.userData.wide as number), big, 1);
    },
    /** Where the dog's drawn, for its shadow. */
    dog: at,
  };
}
