import * as THREE from 'three';
import { clamp } from './physics.ts';
import { createLabel, Sculpture } from './shapes.ts';
import type { State } from './shared.ts';
import { HALF_Z } from './town.ts';
import { CAT_ARRIVES, PAW_REACH, SHADOW_SECONDS } from './tuning.ts';

/**
 * What the family cat looks like: an enormous ginger face that comes up from behind the table, and a very long striped leg that reaches over
 * the town, with the shadow of its paw growing on the table first.
 */

const [FUR, STRIPE, CREAM, PINK, DARK] = [0xf09a45, 0xc96a24, 0xfff0dc, 0xff9fa6, 0x1c2230];
/** Between the toy box and the door, in the gap behind the table. */
const FACE = { x: -0.9, y: 1.55, z: -HALF_Z - 1.45 };
/** How far below the tabletop it hides. */
const HIDDEN = -4.5;
/** The leg's a chain of balls, from the shoulder, up over the town and down to the paw. */
const LINKS = 26;
/** How long the paw takes to come down and to go back up, in seconds. */
const DROPS = 0.16;
const LIFTS = 0.3;

export function createKitty(scene: THREE.Scene) {
  const cat = new THREE.Group();
  const head = new Sculpture().ball(FUR, [0, 0, 0], [2.25, 1.75, 1.2]);
  for (const x of [-1, 1]) {
    head.ball(FUR, [x * 1.25, -0.5, 0.35], [1.05, 0.95, 0.95]);
    // Stripes on its forehead and cheeks.
    head.ball(STRIPE, [x * 0.55, 1.32, 0.62], [0.13, 0.5, 0.3], [-0.6, 0, x * -0.2]);
    for (const y of [-0.05, -0.45]) head.ball(STRIPE, [x * 1.98, y, 0.62], [0.42, 0.1, 0.3], [0, x * 0.8, x * 0.15]);
    head.ball(CREAM, [x * 0.42, -0.62, 1.12], [0.55, 0.42, 0.38]);
    // Whiskers.
    for (const y of [-0.12, 0, 0.12]) head.box(0xffffff, [x * 1.5, -0.55 + y * 1.6, 1.35], [1.5, 0.035, 0.035], [0, x * -0.25, x * y * 2]);
  }
  head.ball(STRIPE, [0, 1.42, 0.55], [0.14, 0.45, 0.32], [-0.6, 0, 0]).ball(CREAM, [0, -1.02, 0.95], [0.6, 0.4, 0.4]);
  head.ball(PINK, [0, -0.28, 1.46], [0.24, 0.16, 0.14]).box(DARK, [0, -0.52, 1.47], [0.05, 0.28, 0.05]);
  for (const x of [-1, 1]) head.box(DARK, [x * 0.15, -0.68, 1.46], [0.34, 0.05, 0.05], [0, 0, x * 0.4]);
  cat.add(head.mesh());
  const ears = [-1, 1].map((side) => {
    const ear = new Sculpture().tube(FUR, [0, 0.55, 0], [0.72, 1.3, 0.36], { top: 0, sides: 12 }).tube(PINK, [0, 0.45, 0.13], [0.46, 0.95, 0.27], { top: 0, sides: 12 }).mesh();
    ear.position.set(side * 1.35, 1.0, 0);
    ear.rotation.z = side * -0.32;
    cat.add(ear);
    return ear;
  });
  // Big green eyes that follow its paw, wider when it's about to pounce.
  const eyes = [-1, 1].map((side) => {
    const eye = new Sculpture().ball(0xb6e05a, [0, 0, 0], [0.52, 0.5, 0.24]).mesh();
    eye.position.set(side * 0.86, 0.32, 1.0);
    const pupil = new Sculpture().ball(DARK, [0, 0, 0], [0.2, 0.4, 0.1]).ball(0xffffff, [0.09, 0.17, 0.09], [0.08, 0.08, 0.04]).mesh();
    pupil.position.z = 0.2;
    eye.add(pupil);
    cat.add(eye);
    return { eye, pupil };
  });
  // The tip of its tail, waving behind.
  const tail = new THREE.Group();
  for (let i = 0; i < 6; i++) tail.add(new Sculpture().ball(i % 2 ? STRIPE : FUR, [Math.sin(i * 0.35) * 0.5, i * 0.42, 0], [0.34 - i * 0.02, 0.34, 0.32]).mesh());
  tail.position.set(2.5, 0.2, -0.3);
  cat.add(tail);
  scene.add(cat);

  const links = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshLambertMaterial(), LINKS);
  links.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < LINKS; i++) links.setColorAt(i, new THREE.Color(i % 4 === 3 ? STRIPE : FUR));
  links.frustumCulled = false;
  links.castShadow = true;
  scene.add(links);
  const mitt = new Sculpture().ball(CREAM, [0, 0.62, 0], [1.12, 0.66, 1.08]);
  for (const [x, z] of [[-0.78, 0.55], [-0.28, 0.88], [0.28, 0.88], [0.78, 0.55]] as const) mitt.ball(CREAM, [x, 0.4, z], [0.36, 0.38, 0.42]);
  const paw = mitt.mesh();
  scene.add(paw);

  // A dark paw print that grows, with a red ring as wide as it'll hit.
  const shadow = new THREE.Group();
  const black = new THREE.MeshBasicMaterial({ color: 0x0d0a18, transparent: true, opacity: 0, depthWrite: false });
  const spot = (x: number, z: number, wide: number) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(wide, 26).rotateX(-Math.PI / 2), black);
    mesh.position.set(x, 0, z);
    mesh.renderOrder = 3;
    shadow.add(mesh);
  };
  spot(0, -0.2, 1.0);
  for (const [x, z] of [[-1.0, 0.6], [-0.38, 1.06], [0.38, 1.06], [1.0, 0.6]] as const) spot(x, z, 0.33);
  const red = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(PAW_REACH - 0.12, PAW_REACH, 40).rotateX(-Math.PI / 2), red);
  ring.renderOrder = 6;
  scene.add(shadow, ring);
  const mrrow = createLabel('Mrrow?', '#ffd9a8');
  scene.add(mrrow);

  const pose = new THREE.Object3D();
  const [from, over, to, at] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let up = 0;
  /** Where the paw was last headed, and how long since it was lifted. */
  const last = { x: 0, z: 0, lifted: 9 };
  let look = 0;

  /** The leg, from the shoulder on the nearer side, with the paw this high over the table. */
  function reach(x: number, z: number, high: number) {
    from.set(FACE.x + (x < FACE.x ? -2 : 2), 0.4, FACE.z + 0.2);
    to.set(x, high + 0.9, z);
    over.set((from.x + to.x) / 2 + (x - from.x) * 0.2, 8 + high * 0.6, (from.z + to.z) / 2 + (z - from.z) * 0.12);
    for (let i = 0; i < LINKS; i++) {
      const t = i / (LINKS - 1);
      at.set(0, 0, 0).addScaledVector(from, (1 - t) ** 2).addScaledVector(over, 2 * t * (1 - t)).addScaledVector(to, t * t);
      pose.position.copy(at);
      pose.scale.setScalar(0.82 + Math.abs(t - 0.5) * 0.3);
      pose.updateMatrix();
      links.setMatrixAt(i, pose.matrix);
    }
    links.instanceMatrix.needsUpdate = true;
    paw.position.set(x, high, z);
  }

  return {
    label: mrrow,
    /** The cat's shown as it is now, not in the past like other monsters, since you've got to get out from under its paw. `late` is how old the news is. */
    show(state: State, late: number, dt: number, time: number) {
      const { cat: view } = state;
      const wants = view !== null && view.stage !== 'leaves';
      up += ((wants ? 1 : 0) - up) * (1 - Math.exp(-(wants ? 5 / CAT_ARRIVES : view?.shooed ? 9 : 3) * dt));
      cat.visible = up > 0.02;
      const target = view?.paw ?? null;
      const lands = target ? Math.max(0, target.lands - late) : 0;
      if (target) Object.assign(last, { x: target.x, z: target.z, lifted: 0 });
      else last.lifted += dt;
      look += ((target ? clamp((target.x - FACE.x) / 8, -1, 1) : Math.sin(time * 0.9) * 0.4) - look) * (1 - Math.exp(-7 * dt));
      cat.position.set(FACE.x + look * 0.35, FACE.y + HIDDEN * (1 - up), FACE.z);
      cat.rotation.set(target ? 0.08 : 0, look * 0.22, Math.sin(time * 1.6) * 0.035 + look * -0.07);
      // Its ears twitch, and go flat when Dad catches it.
      ears.forEach((ear, i) => { ear.rotation.z = (i ? -1 : 1) * (view?.shooed ? 1.1 : 0.32) + Math.max(0, Math.sin(time * 5 + i * 2) - 0.93) * 2; });
      const blink = Math.sin(time * 1.3) > 0.985 ? 0.1 : 1;
      for (const { eye, pupil } of eyes) {
        eye.scale.y = blink;
        pupil.scale.x = target ? 1.7 : 1;
        pupil.position.set(look * 0.2, target ? -0.1 : 0, 0.2);
      }
      tail.rotation.z = Math.sin(time * 2.2) * 0.3;

      // High up until just before it lands, then down fast, and away again.
      const high = !target ? clamp(last.lifted / LIFTS, 0, 1) * 9 : target.down || lands <= 0 ? 0 : lands < DROPS ? (lands / DROPS) * 9 : 9;
      const showing = view !== null && high < 8.9;
      links.visible = paw.visible = showing;
      if (showing) {
        // A quick flick sideways once it's down.
        const flick = target && lands <= 0 ? Math.sin(time * 26) * 0.16 : 0;
        reach(last.x + flick, last.z, high);
        paw.rotation.y = Math.atan2(last.x - FACE.x, last.z - FACE.z) * 0.6;
      }
      const soon = target ? clamp(1 - lands / SHADOW_SECONDS, 0, 1) : 0;
      shadow.visible = ring.visible = target !== null;
      shadow.position.set(last.x, 0.07, last.z);
      shadow.scale.setScalar(0.45 + soon * 0.6);
      black.opacity = 0.2 + soon * 0.45;
      ring.position.set(last.x, 0.09, last.z);
      red.opacity = 0.35 + soon * 0.4 + Math.sin(time * (14 + soon * 16)) * 0.2;
      mrrow.visible = view?.stage === 'comes' || (view?.stage === 'leaves' && !view.shooed);
      mrrow.position.set(FACE.x + 2.6, cat.position.y + 2.4, FACE.z + 0.6);
    },
  };
}

