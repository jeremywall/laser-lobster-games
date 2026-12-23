import * as THREE from 'three';
import type { Bits } from './bits.ts';
import type { Office } from './office.ts';
import { TREE_HIGH } from './office.ts';
import { join } from './shapes.ts';
import { BLOWER, catAt, cleanerAt, pawAt, stageOf, vacuumAt } from './surprise.ts';
import type { Surprise } from './surprise.ts';
import { angleTo } from './physics.ts';
import { BLOWER_SPEED, CAT_NEAR, VACUUM_WIDE } from './tuning.ts';

/** The office cat, the robot vacuum, the sprinklers and the night cleaner: how they look, and what they get up to. */

type Part = readonly [THREE.BufferGeometry, THREE.ColorRepresentation];
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z);
const mesh = (parts: readonly Part[]) => new THREE.Mesh(join(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
const ringOf = (radius: number, color: number) => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.5, radius, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.16;
  return ring;
};

const GINGER = 0xe88a3a;
const CREAM = 0xfff0d8;
/** The cat, curled up or sitting up with one paw to bat with. It faces +z. */
function cat() {
  const root = new THREE.Group();
  const asleep = mesh([[ball(2.1, 0, 1, 0, 1.15, 0.6, 1), GINGER], [ball(1, 1.4, 1.2, 1.1, 1, 0.85, 1), GINGER], [ball(0.5, 1.7, 0.9, 1.9), CREAM], [new THREE.TorusGeometry(1.9, 0.38, 7, 16, 3.4).rotateX(Math.PI / 2).translate(0, 0.6, 0.2), 0xb8602a],
    [new THREE.ConeGeometry(0.36, 0.7, 4).translate(1.1, 2.1, 0.8), GINGER], [new THREE.ConeGeometry(0.36, 0.7, 4).translate(1.9, 2.1, 1), GINGER]]);
  const awake = new THREE.Group();
  const body = mesh([[ball(1.5, 0, 1.6, -0.3, 0.95, 1.25, 1), GINGER], [ball(0.9, 0, 1.7, 0.75, 0.9, 1.2, 0.6), CREAM], [box(0.6, 1.9, 0.7, -0.75, 0.95, 0.9), GINGER], [box(1.5, 0.25, 0.2, 0, 2.7, -1.72), 0xb8602a], [box(1.7, 0.25, 0.2, 0, 2, -1.8), 0xb8602a]]);
  const head = mesh([
    [ball(1.15, 0, 0, 0, 1.1, 0.95, 0.95), GINGER], [ball(0.55, 0, -0.35, 0.8, 1.2, 0.8, 0.8), CREAM], [ball(0.16, 0, -0.1, 1.24), 0xff7a9a],
    [new THREE.ConeGeometry(0.45, 0.95, 4).translate(-0.68, 1.1, 0), GINGER], [new THREE.ConeGeometry(0.45, 0.95, 4).translate(0.68, 1.1, 0), GINGER], [new THREE.ConeGeometry(0.24, 0.6, 4).translate(-0.68, 1.05, 0.2), 0xff9ab0], [new THREE.ConeGeometry(0.24, 0.6, 4).translate(0.68, 1.05, 0.2), 0xff9ab0],
    [ball(0.32, -0.45, 0.2, 0.86, 1, 1.1, 0.6), 0xd8ff5a], [ball(0.32, 0.45, 0.2, 0.86, 1, 1.1, 0.6), 0xd8ff5a], [ball(0.17, -0.45, 0.2, 1.03, 0.6, 1.4, 0.5), 0x10131c], [ball(0.17, 0.45, 0.2, 1.03, 0.6, 1.4, 0.5), 0x10131c],
    [box(1, 0.06, 0.06, -1.1, -0.3, 0.8), CREAM], [box(1, 0.06, 0.06, 1.1, -0.3, 0.8), CREAM],
  ]);
  head.position.set(0, 3.7, 0.5);
  const paw = mesh([[box(0.62, 0.62, 3.6, 0, 0, 1.8), GINGER], [ball(0.62, 0, 0, 3.7, 1.1, 0.9, 1), CREAM]]);
  paw.position.set(0.8, 2.3, 0.7);
  const tail = mesh([[box(0.45, 0.45, 2.6, 0, 0, -1.3), GINGER], [box(0.46, 0.46, 0.7, 0, 0, -2.5), CREAM]]);
  tail.position.set(0, 0.7, -1.4);
  awake.add(body, head, paw, tail);
  root.add(asleep, awake);
  root.scale.setScalar(1.25);
  return { root, asleep, awake, head, paw, tail };
}

/** The robot vacuum, with a light on top and a grumpy face. */
function vacuum() {
  const root = new THREE.Group();
  const body = mesh([
    [new THREE.CylinderGeometry(2.6, 2.8, 1.5, 26).translate(0, 1, 0), 0x3a4358], [new THREE.CylinderGeometry(2.3, 2.3, 0.2, 26).translate(0, 1.85, 0), 0xdfe5f0], [new THREE.CylinderGeometry(0.8, 0.8, 0.4, 16).translate(0, 2.05, 0), 0x3a4358],
    [box(4.4, 0.9, 0.4, 0, 0.8, 2.5), 0x181c28], [ball(0.42, -0.9, 1.35, 2.55), 0xffffff], [ball(0.42, 0.9, 1.35, 2.55), 0xffffff], [ball(0.2, -0.8, 1.3, 2.92), 0x10131c], [ball(0.2, 0.8, 1.3, 2.92), 0x10131c],
    [box(1.1, 0.22, 0.2, -0.9, 1.85, 2.72).rotateZ(-0.12), 0x181c28], [box(1.1, 0.22, 0.2, 0.9, 1.85, 2.72).rotateZ(0.12), 0x181c28],
  ]);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8).translate(0, 2.4, 0), new THREE.MeshBasicMaterial({ color: 0x3f7fd6 }));
  const brush = mesh([[box(1.8, 0.12, 0.2, 0, 0.3, 0), 0xffd23c], [box(0.2, 0.12, 1.8, 0, 0.3, 0), 0xffd23c]]);
  brush.position.set(2, 0, 1.9);
  root.add(body, bulb, brush);
  root.scale.setScalar(1.25);
  return { root, bulb, brush };
}

/** The night cleaner, in overalls and big headphones, with the leaf blower. They face +z. */
function cleaner() {
  const root = new THREE.Group();
  const [BLUE, SKIN] = [0x3f6fb8, 0xb8805a];
  const body = mesh([
    [box(1.1, 4.6, 1.2, -0.75, 2.6, 0), BLUE], [box(1.1, 4.6, 1.2, 0.75, 2.6, 0), BLUE], [box(1.3, 0.7, 2, -0.75, 0.35, 0.3), 0x2a3042], [box(1.3, 0.7, 2, 0.75, 0.35, 0.3), 0x2a3042],
    [box(3, 4, 1.7, 0, 6.6, 0), 0xf2b632], [box(2.4, 3, 1.75, 0, 6, 0.04), BLUE], [box(0.35, 1.6, 1.8, -0.85, 7.9, 0), BLUE], [box(0.35, 1.6, 1.8, 0.85, 7.9, 0), BLUE],
    [ball(1.15, 0, 9.9, 0, 0.95, 1.1, 0.95), SKIN], [ball(1.22, 0, 10.35, -0.12, 1, 0.8, 1), 0x4a2f28], [ball(0.14, -0.38, 10, 1.05), 0x10131c], [ball(0.14, 0.38, 10, 1.05), 0x10131c], [box(0.7, 0.1, 0.1, 0, 9.4, 1.04), 0x7a3f38],
    [new THREE.TorusGeometry(1.3, 0.16, 6, 16, Math.PI).translate(0, 10.1, 0), 0xe5484d], [ball(0.5, -1.25, 10, 0, 0.6, 1, 1), 0xe5484d], [ball(0.5, 1.25, 10, 0, 0.6, 1, 1), 0xe5484d],
  ]);
  const arms = mesh([
    [box(0.8, 0.8, 3, -1.7, 7.7, 1.2), 0xf2b632], [box(0.8, 0.8, 3, 1.7, 7.7, 1.2), 0xf2b632], [ball(0.5, -1.6, 7.6, 2.8), SKIN], [ball(0.5, 1.6, 7.6, 2.8), SKIN],
    [box(2, 2.2, 2.6, 0, 7.4, 2.2), 0x35a06f], [new THREE.CylinderGeometry(0.55, 0.85, 3.4, 12).rotateX(Math.PI / 2).translate(0, BLOWER.high, 4.8), 0x2a3042], [box(1.2, 0.4, 1, 0, 8.7, 2.2), 0x2a3042],
  ]);
  root.add(body, arms);
  return { root, arms };
}

export function createActors(office: Office) {
  const group = new THREE.Group();
  const [puss, robot, person] = [cat(), vacuum(), cleaner()];
  const [catRing, vacuumRing] = [ringOf(CAT_NEAR, 0xffb03d), ringOf(VACUUM_WIDE, 0xff5a4a)];
  /** A lamp over whatever's about to happen. */
  const warning = new THREE.Mesh(new THREE.OctahedronGeometry(1.1), new THREE.MeshBasicMaterial({ color: 0xff5a4a }));
  // The sprinklers' heads along each ceiling, and the rain under them, one draw each.
  const heads = new THREE.InstancedMesh(join([[new THREE.CylinderGeometry(0.3, 0.3, 1.4, 8), 0xd0d6e2], [new THREE.CylinderGeometry(1, 0.7, 0.3, 10).translate(0, -0.8, 0), 0xe5484d]]), new THREE.MeshBasicMaterial({ vertexColors: true }), 40);
  const DROPS = 260;
  const rain = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 2.6), new THREE.MeshBasicMaterial({ color: 0xa8dcff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }), DROPS);
  const mist = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.BackSide }));
  heads.frustumCulled = rain.frustumCulled = false;
  rain.renderOrder = 6;
  mist.renderOrder = 6;
  group.add(puss.root, robot.root, person.root, catRing, vacuumRing, warning, heads, rain, mist);
  const pose = new THREE.Object3D();
  let headsFor = -1;
  let catYaw = 0;

  return {
    group,
    /**
     * `time` is how long the race has been going and `now` is any clock. `planes` is where everyone's drawn, for the cat to look at,
     * and `eye` is where you're looking from, since only the rain near you is drawn.
     */
    update(surprises: readonly Surprise[], time: number, now: number, dt: number, planes: readonly { x: number; y: number; z: number }[], eye: { x: number; z: number }, bits: Bits) {
      const of = (kind: Surprise['kind']) => surprises.find((s) => s.kind === kind);
      const about = { cat: of('cat'), vacuum: of('vacuum'), sprinklers: of('sprinklers'), cleaner: of('cleaner') };
      warning.visible = false;
      const warn = (x: number, y: number, z: number) => {
        warning.visible = Math.sin(now * 14) > -0.3;
        warning.position.set(x, y + Math.sin(now * 6) * 0.4, z);
        warning.rotation.y = now * 4;
      };

      puss.root.visible = !!about.cat;
      catRing.visible = false;
      if (about.cat) {
        const { stage, since } = stageOf(about.cat, time);
        const at = catAt(office, about.cat);
        puss.root.position.set(at.x, at.y, at.z);
        const up = stage === 'warning' || stage === 'going';
        puss.asleep.visible = !up;
        puss.awake.visible = up;
        catRing.visible = up;
        catRing.position.set(at.x, 0.16, at.z);
        catRing.material.opacity = stage === 'warning' ? 0.35 + 0.35 * Math.sin(now * 10) : 0.7;
        if (stage === 'warning') warn(at.x, TREE_HIGH + 10, at.z);
        const nearest = [...planes].sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
        if (up && nearest && Math.hypot(nearest.x - at.x, nearest.z - at.z) < 60) catYaw += angleTo(catYaw, Math.atan2(nearest.x - at.x, nearest.z - at.z)) * (1 - Math.exp(-dt * 7));
        puss.root.rotation.y = catYaw;
        const paw = stage === 'going' ? pawAt(since) : -0.5;
        // Up, and then down hard and back.
        puss.paw.rotation.x = paw >= 0 ? -0.4 - paw * 1.3 : paw < -0.8 ? -1.7 + ((paw + 1) / 0.2) * 2.4 : 0.7;
        puss.tail.rotation.set(0.5 + Math.sin(now * 5) * 0.15, Math.sin(now * 3.4) * 0.6, 0);
        puss.head.rotation.x = Math.sin(now * 2.2) * 0.06;
      }

      robot.root.visible = !!about.vacuum;
      vacuumRing.visible = false;
      if (about.vacuum) {
        const { stage } = stageOf(about.vacuum, time);
        const at = vacuumAt(office, about.vacuum, time);
        robot.root.position.set(at.x, 0, at.z);
        robot.root.rotation.y = at.yaw;
        const on = stage === 'going';
        robot.bulb.material.color.set(stage === 'warning' ? (Math.sin(now * 14) > 0 ? 0xff5a4a : 0x5a1a14) : on ? 0xff5a4a : 0x3f7fd6);
        vacuumRing.visible = on;
        vacuumRing.position.set(at.x, 0.16, at.z);
        vacuumRing.scale.setScalar(1 - ((now * 0.9) % 1) * 0.75);
        if (stage === 'warning') warn(at.x, 7, at.z);
        if (on) {
          robot.brush.rotation.y = now * 13;
          if (Math.random() < dt * 26) {
            const turn = Math.random() * 7;
            const far = VACUUM_WIDE * (0.6 + Math.random() * 0.4);
            bits.throw(0xb8c4dc, at.x + Math.cos(turn) * far, 0.5 + Math.random() * 4, at.z + Math.sin(turn) * far, -Math.cos(turn) * far * 1.7, 0, -Math.sin(turn) * far * 1.7, 0.1, 0.5, 2);
          }
        }
      }

      person.root.visible = !!about.cleaner;
      if (about.cleaner) {
        const { stage } = stageOf(about.cleaner, time);
        const at = cleanerAt(office, about.cleaner, time);
        person.root.position.set(at.x, 0, at.z);
        person.root.rotation.y = at.yaw;
        const on = stage === 'going';
        // Nodding along to whatever's in the headphones, or shaken about by the blower.
        person.root.rotation.z = Math.sin(now * 5) * 0.02;
        person.arms.position.y = on ? Math.sin(now * 60) * 0.06 : stage === 'warning' ? Math.sin(now * 30) * 0.08 : -0.5;
        if (stage === 'warning') warn(at.x, 14.5, at.z);
        if (on) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) {
          const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)];
          const [across, up] = [(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5];
          bits.throw([0x9be08a, 0xd8b45a, 0x4fd8ff, 0xfaf6ea][Math.floor(Math.random() * 4)]!, at.x + sin * 7, BLOWER.high, at.z + cos * 7, sin * BLOWER_SPEED * 1.6 + cos * across, up, cos * BLOWER_SPEED * 1.6 - sin * across, 0.16, 1.2, 1);
        }
      }

      const wet = about.sprinklers;
      heads.visible = !!wet;
      rain.visible = mist.visible = false;
      if (wet) {
        const { stage } = stageOf(wet, time);
        const { rooms } = office.sections[wet.section]!;
        if (headsFor !== wet.section) {
          headsFor = wet.section;
          let n = 0;
          for (const r of rooms) for (let x = r.x0 + 15; x < r.x1 - 8; x += 24) for (let z = r.z0 + 15; z < r.z1 - 8 && n < 40; z += 24) {
            pose.position.set(x, r.y1 - 1.2, z);
            pose.rotation.set(0, 0, 0);
            pose.updateMatrix();
            heads.setMatrixAt(n++, pose.matrix);
          }
          heads.count = n;
          heads.instanceMatrix.needsUpdate = true;
        }
        const room = rooms.find((r) => eye.x > r.x0 && eye.x < r.x1 && eye.z > r.z0 && eye.z < r.z1) ?? rooms[0]!;
        if (stage === 'warning') warn((room.x0 + room.x1) / 2, room.y1 - 4, (room.z0 + room.z1) / 2);
        if (stage === 'going') {
          rain.visible = mist.visible = true;
          mist.position.set((room.x0 + room.x1) / 2, room.y1 / 2, (room.z0 + room.z1) / 2);
          mist.scale.set(room.x1 - room.x0 - 1, room.y1 - 1, room.z1 - room.z0 - 1);
          const [wide, deep] = [Math.min(70, room.x1 - room.x0 - 2), Math.min(70, room.z1 - room.z0 - 2)];
          const [mx, mz] = [Math.min(room.x1 - wide / 2, Math.max(room.x0 + wide / 2, eye.x)), Math.min(room.z1 - deep / 2, Math.max(room.z0 + deep / 2, eye.z))];
          for (let i = 0; i < DROPS; i++) {
            const t = (now * 1.6 + i * 0.6180339) % 1;
            pose.position.set(mx + (((i * 0.7548776) % 1) - 0.5) * wide, room.y1 * (1 - t), mz + (((i * 0.5698402) % 1) - 0.5) * deep);
            pose.rotation.set(0, i, 0);
            pose.updateMatrix();
            rain.setMatrixAt(i, pose.matrix);
          }
          rain.instanceMatrix.needsUpdate = true;
        }
      }
    },
  };
}
