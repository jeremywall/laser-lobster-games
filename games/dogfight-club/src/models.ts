import * as THREE from 'three';
import { ARCHES, BALLOONS, BASKET, groundAt, ISLANDS, STACKS } from './world.ts';
import { ball, Build, plate, skin } from './shapes.ts';

/** Everything's shape. Planes have their nose toward +z. */

const CREAM = '#fff6e0';
const WHITE = '#ffffff';
const both = (f: (side: 1 | -1) => void) => { f(1); f(-1); };

/** The plane and its puppy. It's about 5.6 across, and the same size for everyone. */
export function planeShape(): THREE.BufferGeometry {
  const b = new Build();
  b.add(skin([[-2.9, 0.02, 0.02, 0.35], [-2.8, 0.22, 0.25, 0.35], [-1.9, 0.55, 0.6, 0.18], [-0.6, 1.02, 1], [0.6, 1.15, 1.08], [1.6, 0.98, 0.92], [2.05, 0.74, 0.7], [2.1, 0.02, 0.02]], 16), WHITE, { finish: 'paint' });
  // The nose, and the hub of the propeller.
  b.add(new THREE.CylinderGeometry(0.66, 0.8, 0.45, 14), '#4b5796', { at: [0, 0, 2.15], turn: [Math.PI / 2, 0, 0] });
  b.add(ball(0.34, 10, 8), CREAM, { at: [0, 0, 2.5] });
  both((side) => {
    const flat = (corners: [number, number][]): [number, number][] => corners.map(([x, z]) => [x * side, z]);
    const ordered = (corners: [number, number][]) => (side > 0 ? flat(corners) : flat(corners).reverse());
    // Wings, with tips in the player's color, and the tail.
    b.add(plate(ordered([[0.7, -0.65], [2.35, -0.55], [2.35, 0.75], [0.7, 1.05]]), 0.16, 0.1), CREAM, { at: [0, -0.15, 0] });
    b.add(plate(ordered([[2.3, -0.55], [2.75, -0.35], [2.85, 0.3], [2.3, 0.75]]), 0.17, 0.11), WHITE, { at: [0, -0.15, 0], finish: 'paint' });
    b.add(plate(ordered([[0.1, -2.85], [1.15, -2.75], [1.1, -2.2], [0.1, -1.75]]), 0.1, 0.07), CREAM, { at: [0, 0.5, 0] });
    // Floppy ears.
    b.add(ball(0.24, 8, 7), '#8a5a30', { at: [0.5 * side, 1.5, 0.1], size: [0.6, 1.55, 0.85], turn: [0, 0, 0.25 * side] });
    // Goggles.
    b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 10), '#bdf0ff', { at: [0.19 * side, 1.66, 0.62], turn: [Math.PI / 2, 0, 0], finish: 'bright' });
    b.add(new THREE.TorusGeometry(0.18, 0.05, 5, 10), '#27306b', { at: [0.19 * side, 1.66, 0.67] });
  });
  b.add(plate([[-2.9, 0.4], [-2.75, 1.65], [-2.2, 1.6], [-1.6, 0.5]].map(([z, y]) => [y!, z!] as [number, number]).reverse(), 0.1, 0.07), WHITE, { at: [0.05, 0, 0], turn: [0, 0, Math.PI / 2], finish: 'paint' });
  // The puppy, with a red cap, a white collar and a yellow scarf.
  b.add(new THREE.TorusGeometry(0.66, 0.14, 7, 16), WHITE, { at: [0, 0.98, 0.1], turn: [Math.PI / 2, 0, 0] });
  b.add(ball(0.52, 14, 10), '#e0a060', { at: [0, 1.5, 0.15] });
  b.add(ball(0.26, 10, 8), '#f6d9ae', { at: [0, 1.36, 0.6], size: [1, 0.8, 1] });
  b.add(ball(0.1, 8, 6), '#3a2420', { at: [0, 1.46, 0.85] });
  b.add(new THREE.SphereGeometry(0.55, 14, 7, 0, Math.PI * 2, 0, 1.3), '#d9483b', { at: [0, 1.57, 0.08], turn: [-0.25, 0, 0] });
  b.add(ball(0.26, 8, 6), '#ffd23f', { at: [0.12, 1.06, -0.5], size: [0.9, 0.5, 2.1], turn: [-0.2, -0.15, 0] });
  return b.done();
}

/** Three blades, which spin. */
export function propellerShape(): THREE.BufferGeometry {
  const b = new Build();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.28, 1.15, 0.08), '#ffd23f', { at: [-Math.sin(a) * 0.7, Math.cos(a) * 0.7, 0], turn: [0, 0, a] });
  }
  return b.done();
}

/** A puff of smoke or spray. */
export const puffShape = (): THREE.BufferGeometry => new Build().add(new THREE.IcosahedronGeometry(1, 1), WHITE, { finish: 'paint' }).done();

const CLOUD: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [0, 0, 0, 5], [-5, -1, 0.6, 3.8], [5, -1, -0.5, 4], [-2.4, 2.4, -0.5, 3.8], [2.6, 2, 0, 3.6], [-9, -1.8, 0, 2.5], [9, -1.8, 0, 2.6], [1, -0.8, 3, 3.6], [-2, -0.8, -3, 3.4],
];
export function cloudShape(): THREE.BufferGeometry {
  const b = new Build();
  for (const [x, y, z, r] of CLOUD) b.add(new THREE.IcosahedronGeometry(r, 2), WHITE, { at: [x, y, z] });
  return b.done();
}

const SAND = new THREE.Color('#ffe7a3');
const GRASS = new THREE.Color('#6fd66c');
const HIGH = new THREE.Color('#43b457');
const FOAM = new THREE.Color('#bdf3f5');
const shadeAt = (y: number): THREE.Color => (y < 3.05 ? SAND : y < 24 ? GRASS : HIGH);

/** Every island in one shape, drawn from the same heights planes skim over. */
export function islandShape(): THREE.BufferGeometry {
  const b = new Build();
  const up = [0, 1, 0] as const;
  for (const isle of ISLANDS) {
    const round = 36;
    const rings = Math.round(isle.wide / 4.5);
    const spot = (ring: number, i: number) => {
      const a = (i / round) * Math.PI * 2;
      const r = (ring / rings) * isle.wide;
      return [isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r] as const;
    };
    const point = ([x, z]: readonly [number, number]) => [x, groundAt(x, z), z] as const;
    const normal = ([x, z]: readonly [number, number]) => {
      const n = new THREE.Vector3(groundAt(x - 1, z) - groundAt(x + 1, z), 2, groundAt(x, z - 1) - groundAt(x, z + 1)).normalize();
      return [n.x, n.y, n.z] as const;
    };
    for (let ring = 0; ring < rings; ring++) {
      for (let i = 0; i < round; i++) {
        const corners = ring === 0 ? [spot(0, 0), spot(1, i + 1), spot(1, i)] : [spot(ring, i), spot(ring, i + 1), spot(ring + 1, i + 1), spot(ring + 1, i)];
        const points = corners.map(point);
        const color = shadeAt(points.reduce((sum, p) => sum + p[1], 0) / points.length);
        b.face(points, corners.map(normal), corners.map(() => color));
      }
    }
    // Shallow water round the beach.
    for (let i = 0; i < round; i++) {
      const at = (k: number, r: number) => [isle.x + Math.cos((k / round) * Math.PI * 2) * r, 0.25, isle.z + Math.sin((k / round) * Math.PI * 2) * r] as const;
      b.face([at(i, isle.wide * 0.96), at(i + 1, isle.wide * 0.96), at(i + 1, isle.wide * 1.14), at(i, isle.wide * 1.14)], [up, up, up, up], [FOAM, FOAM, FOAM, FOAM], 'bright');
    }
    // Bushes, low enough that planes skim over them.
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + isle.x;
      const r = isle.wide * (0.42 + 0.34 * ((i * 0.618) % 1));
      const [x, z] = [isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r];
      const big = 2.6 + (i % 3) * 0.5;
      b.add(new THREE.IcosahedronGeometry(big, 1), '#2f9e4a', { at: [x, groundAt(x, z) - big * 0.45, z], size: [1.25, 1, 1.25] });
    }
  }
  return b.done();
}

/** The arches, sea stacks and balloons, drawn just as big as they are to fly into. */
export function thingsShape(): THREE.BufferGeometry {
  const b = new Build();
  const up = new THREE.Vector3(0, 1, 0);
  const rock = (o: (typeof ARCHES)[number], color: string) => {
    const a = new THREE.Vector3(...o.a);
    const way = new THREE.Vector3(...o.b).sub(a);
    const long = way.length();
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.clone().normalize()), 'YXZ');
    b.add(new THREE.CapsuleGeometry(o.r, long, 4, 12), color, { at: a.addScaledVector(way, 0.5).toArray(), turn: [turn.x, turn.y, turn.z] });
  };
  for (const o of ARCHES) rock(o, '#f0b27a');
  for (const o of STACKS) {
    rock(o, '#e6a56e');
    // Grass on top.
    b.add(new THREE.SphereGeometry(o.r + 0.15, 12, 5, 0, Math.PI * 2, 0, 1.15), '#6fd66c', { at: [...o.b] });
  }
  for (const o of [...ARCHES, ...STACKS]) {
    if (o.a[1] < 0) b.add(new THREE.CircleGeometry(o.r * 1.5, 18), '#bdf3f5', { at: [o.a[0], 0.3, o.a[2]], turn: [-Math.PI / 2, 0, 0], finish: 'bright' });
  }
  const STRIPES = [['#ff5a4f', CREAM], ['#8f63ff', '#ffd23f'], ['#ff7ac6', CREAM]] as const;
  BALLOONS.forEach((o, n) => {
    const colors = STRIPES[n % STRIPES.length]!;
    const [x, y, z] = o.a;
    for (let i = 0; i < 10; i++) b.add(new THREE.SphereGeometry(o.r, 2, 10, (i / 10) * Math.PI * 2, Math.PI / 5), colors[i % 2]!, { at: [x, y, z] });
    b.add(new THREE.CylinderGeometry(4.5, 1.8, 5.5, 10, 1, true), colors[0], { at: [x, y - 14, z] });
    b.add(new THREE.CylinderGeometry(2.3, 1.9, 2.8, 10), '#b9783f', { at: [x, y - BASKET.down - 0.6, z] });
  });
  return b.done();
}
