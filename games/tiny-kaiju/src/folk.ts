import * as THREE from 'three';
import { angleTo, clamp } from './physics.ts';
import { painted, Sculpture } from './shapes.ts';
import { cellAt, cells, groundAt, HALF_X, HALF_Z } from './town.ts';
import type { Building } from './town.ts';

/**
 * The little plastic people, who wave their arms and run, the cars, and the trees. They're only for show, so each browser
 * makes up its own. Nobody gets hurt: anyone who's bowled over pops straight back up.
 */

interface Monster { x: number; y: number; z: number; moving: boolean }

const SHIRTS = [0xe5484d, 0x3f7fd6, 0xf2b632, 0x35a06f, 0xb05bd6, 0xff8a3d];
const CARS = [0xe5484d, 0x4aa3df, 0xf7c948, 0xffffff, 0x58b368, 0xff8cc6];

/** This close to a monster they run, and this close they're bowled over. */
const SCARED = 2.6;
const BUMPED = 0.62;

export function createFolk(scene: THREE.Scene, modest: boolean) {
  const count = modest ? 14 : 28;
  const instanced = (shape: THREE.BufferGeometry, most: number, shadow = false) => {
    const mesh = new THREE.InstancedMesh(shape, painted, most);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color(0xffffff));
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  // Standing on a round plastic base, like all the best ones.
  const bodies = instanced(new Sculpture().tube(0xffffff, [0, 0.25, 0], [0.085, 0.24, 0.085], { top: 0.8, sides: 10 }).shape(), count);
  const heads = instanced(new Sculpture().tube(0x3c7a4c, [0, 0.015, 0], [0.13, 0.03, 0.13], { sides: 10 }).tube(0x3a4a66, [0, 0.09, 0], [0.06, 0.13, 0.06], { sides: 8 }).ball(0xffd3ac, [0, 0.45, 0], [0.095, 0.1, 0.095]).ball(0x5b3b26, [0, 0.49, -0.02], [0.1, 0.08, 0.1]).shape(), count);
  const arms = instanced(new Sculpture().box(0xffd3ac, [0, 0.09, 0], [0.045, 0.18, 0.045]).shape(), count * 2);
  const carShape = new Sculpture().box(0xffffff, [0, 0.17, 0], [0.36, 0.16, 0.68]).box(0xffffff, [0, 0.3, -0.04], [0.3, 0.14, 0.36]).box(0x9fd4ee, [0, 0.3, -0.04], [0.32, 0.1, 0.28]).box(0xfff3b0, [0, 0.18, 0.345], [0.28, 0.05, 0.02]);
  for (const x of [-0.18, 0.18]) for (const z of [-0.21, 0.21]) carShape.tube(0x24282e, [x, 0.09, z], [0.09, 0.07, 0.09], { sides: 10, turn: [0, 0, Math.PI / 2] });
  const cars = instanced(carShape.shape(), 12, true);
  const trees = instanced(new Sculpture().tube(0x7a5236, [0, 0.16, 0], [0.07, 0.34, 0.07], { sides: 7 }).ball(0xffffff, [0, 0.52, 0], [0.31, 0.32, 0.31]).ball(0xffffff, [0.05, 0.8, 0], [0.21, 0.22, 0.21]).shape(), 72, true);

  const people = Array.from({ length: count }, (_, i) => ({ x: 0, z: 0, y: 0, vy: 0, yaw: 0, want: 0, until: 0, flat: 0, scared: 0, step: i, shirt: SHIRTS[i % SHIRTS.length]! }));
  /** `gone` is how many more seconds until one that a crab threw is back. */
  const parked: { x: number; z: number; yaw: number; vx: number; vz: number; spin: number; gone: number }[] = [];
  const woods: { x: number; z: number; size: number; bend: number; way: number; gone: number }[] = [];
  const pose = new THREE.Object3D();
  const [root, arm] = [new THREE.Matrix4(), new THREE.Matrix4()];
  const tint = new THREE.Color();

  const stay = (thing: { x: number; z: number }) => {
    thing.x = clamp(thing.x, -HALF_X + 0.25, HALF_X - 0.25);
    thing.z = clamp(thing.z, -HALF_Z + 0.25, HALF_Z - 0.25);
  };

  return {
    /** Everyone's out for a walk in the new town. */
    start(round: number) {
      const road = cells(round, '=');
      for (const [i, p] of people.entries()) {
        const at = cellAt(road[(i * 7 + round) % road.length]!.column, road[(i * 7 + round) % road.length]!.row);
        Object.assign(p, { x: at.x + (Math.random() - 0.5) * 1.4, z: at.z + (Math.random() - 0.5) * 1.4, y: 0, vy: 0, flat: 0, scared: 0, until: 0 });
        bodies.setColorAt(i, tint.set(p.shirt));
      }
      bodies.instanceColor!.needsUpdate = true;
      parked.length = 0;
      for (let i = 0; i < 12; i++) {
        const { column, row } = road[(i * 5 + round * 3) % road.length]!;
        const at = cellAt(column, row);
        const along = road.some((c) => c.row === row && Math.abs(c.column - column) === 1);
        const side = i % 2 ? 0.34 : -0.34;
        parked.push({ x: at.x + (along ? 0 : side), z: at.z + (along ? side : 0), yaw: (along ? Math.PI / 2 : 0) + (i % 2 ? Math.PI : 0), vx: 0, vz: 0, spin: 0, gone: 0 });
        cars.setColorAt(i, tint.set(CARS[i % CARS.length]!));
      }
      cars.instanceColor!.needsUpdate = true;
      woods.length = 0;
      for (const { column, row } of cells(round, 'T')) {
        const at = cellAt(column, row);
        for (let n = 0; n < 3; n++) woods.push({ x: at.x + [-0.5, 0.45, 0.02][n]! + (Math.random() - 0.5) * 0.2, z: at.z + [-0.35, -0.2, 0.45][n]! + (Math.random() - 0.5) * 0.2, size: 0.85 + Math.random() * 0.5, bend: 0, way: 0, gone: 0 });
      }
      woods.length = Math.min(woods.length, 72);
      woods.forEach((_, i) => trees.setColorAt(i, tint.set(i % 3 ? 0x4fa65b : 0x7cc05a)));
      trees.instanceColor!.needsUpdate = true;
    },
    /** A crab has picked up the nearest car or tree, if there's one about. Another pops up in its place later. */
    take(what: 'car' | 'tree', x: number, z: number) {
      const near = (what === 'car' ? parked : woods).filter((t) => t.gone === 0 && Math.hypot(t.x - x, t.z - z) < 3.5);
      const one = near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      if (one) one.gone = 8;
    },
    /** Something just came down here: everyone nearby jumps, and runs. */
    scare(x: number, z: number, far = 4) {
      for (const p of people) {
        if (p.flat > 0 || Math.hypot(p.x - x, p.z - z) > far) continue;
        p.scared = 2 + Math.random();
        p.want = Math.atan2(p.x - x, p.z - z);
        if (p.y === 0) p.vy = 2.2;
      }
    },
    update(town: readonly Building[], monsters: readonly Monster[], dt: number, time: number) {
      for (const [i, p] of people.entries()) {
        let near: Monster | null = null;
        let far = SCARED;
        for (const m of monsters) {
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d < far && m.y > -0.5) [near, far] = [m, d];
        }
        if (near && far < BUMPED && near.y < 0.4 && near.moving && p.flat <= 0) {
          p.flat = 1.5 + Math.random() * 0.5;
          p.vy = 3.4;
          p.want = Math.atan2(p.x - near.x, p.z - near.z);
        } else if (near && p.flat <= 0) {
          p.scared = Math.max(p.scared, 0.8);
          p.want = Math.atan2(p.x - near.x, p.z - near.z) + Math.sin(time * 2 + i) * 0.5;
        }
        const before = p.flat;
        p.flat = Math.max(0, p.flat - dt);
        // Pops back up.
        if (before > 0 && p.flat === 0) p.vy = 2.6;
        p.scared = Math.max(0, p.scared - dt);
        if (p.scared === 0 && time > p.until) {
          p.until = time + 1 + Math.random() * 3;
          p.want = Math.random() * Math.PI * 2;
        }
        const speed = p.flat > 0 ? (p.y > 0 ? 1.6 : 0) : p.scared > 0 ? 1.9 : Math.sin(i * 5 + p.until) > 0 ? 0.45 : 0;
        p.yaw += angleTo(p.yaw, p.want) * Math.min(1, dt * 10);
        const [x, z] = [p.x + Math.sin(p.want) * speed * dt, p.z + Math.cos(p.want) * speed * dt];
        if (groundAt(town, x, z) === 0) [p.x, p.z] = [x, z];
        else p.want += (i % 2 ? 1 : -1) * 6 * dt + (groundAt(town, p.x, p.z) > 0 ? Math.random() : 0);
        // Whoever starts out in a doorway comes out of it.
        if (groundAt(town, p.x, p.z) > 0) [p.x, p.z] = [x, z];
        stay(p);
        p.vy -= 14 * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
        if (p.y === 0) p.vy = 0;
        p.step += speed * dt * 9;
        const lying = clamp(p.flat * 5, 0, 1);
        pose.position.set(p.x, p.y + Math.abs(Math.sin(p.step)) * 0.05 + lying * 0.08, p.z);
        pose.rotation.set(-lying * 1.45, p.yaw, Math.sin(p.step) * 0.12, 'YXZ');
        pose.scale.setScalar(1.25);
        pose.updateMatrix();
        root.copy(pose.matrix);
        bodies.setMatrixAt(i, root);
        heads.setMatrixAt(i, root);
        for (const side of [0, 1]) {
          const x = side ? 0.1 : -0.1;
          const wave = p.scared > 0 || p.flat > 0 ? Math.sin(time * 22 + i + side * 2) * 0.55 : Math.PI - 0.25;
          pose.position.set(x, 0.33, 0);
          pose.rotation.set(0, 0, side ? -wave : wave);
          pose.scale.setScalar(1);
          pose.updateMatrix();
          arms.setMatrixAt(i * 2 + side, arm.multiplyMatrices(root, pose.matrix));
        }
      }
      for (const mesh of [bodies, heads, arms]) mesh.instanceMatrix.needsUpdate = true;

      for (const thing of [...parked, ...woods]) thing.gone = Math.max(0, thing.gone - dt);
      for (const [i, car] of parked.entries()) {
        for (const m of monsters) {
          const [dx, dz] = [car.x - m.x, car.z - m.z];
          const d = Math.hypot(dx, dz);
          if (d > 0.72 || m.y > 0.4 || m.y < -0.5) continue;
          car.vx += (dx / (d || 1)) * (m.moving ? 22 : 6) * dt;
          car.vz += (dz / (d || 1)) * (m.moving ? 22 : 6) * dt;
          car.spin += (i % 2 ? 14 : -14) * dt * (m.moving ? 1 : 0);
        }
        const slow = Math.exp(-3 * dt);
        car.vx *= slow;
        car.vz *= slow;
        car.spin *= slow;
        const [x, z] = [car.x + car.vx * dt, car.z + car.vz * dt];
        if (groundAt(town, x, z) === 0) [car.x, car.z] = [x, z];
        else car.vx = car.vz = 0;
        car.yaw += car.spin * dt;
        stay(car);
        pose.position.set(car.x, 0, car.z);
        pose.rotation.set(0, car.yaw, 0);
        pose.scale.setScalar(1.3 * clamp(1 - car.gone * 4, 0, 1));
        pose.updateMatrix();
        cars.setMatrixAt(i, pose.matrix);
      }
      cars.count = parked.length;
      cars.instanceMatrix.needsUpdate = true;

      for (const [i, tree] of woods.entries()) {
        let want = 0;
        for (const m of monsters) {
          const d = Math.hypot(tree.x - m.x, tree.z - m.z);
          if (d > 0.75 || m.y > 0.7 || m.y < -0.5) continue;
          want = 1.25;
          tree.way = Math.atan2(tree.x - m.x, tree.z - m.z);
        }
        // Squashed flat, and then it springs back up.
        tree.bend += (want - tree.bend) * Math.min(1, dt * (want ? 16 : 4));
        pose.position.set(tree.x, 0, tree.z);
        pose.quaternion.setFromAxisAngle(pose.up.set(Math.cos(tree.way), 0, -Math.sin(tree.way)), tree.bend + Math.sin(time * 1.4 + i) * 0.03);
        pose.up.set(0, 1, 0);
        pose.scale.setScalar(tree.size * clamp(1 - tree.gone * 4, 0, 1));
        pose.updateMatrix();
        trees.setMatrixAt(i, pose.matrix);
      }
      trees.count = woods.length;
      trees.instanceMatrix.needsUpdate = true;
    },
  };
}
