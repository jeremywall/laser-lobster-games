import * as THREE from 'three';
import { touching } from '@lobster/dogfight/world';
import { ARCHES, BALLOONS, BASKET, groundAt, HYDRANT, ISLANDS, LIGHTHOUSE, PALMS, STACKS } from './world.ts';
import { ball, Build, skin } from './shapes.ts';

/** The shapes of everything that stays put. What's solid is drawn as big as it is to fly into (see world.ts). */

const CREAM = '#fff6e0';
const WHITE = '#ffffff';
const FOAM = '#bdf3f5';
const INKY = '#27306b';
const RED = '#e8433a';
const YELLOW = '#ffd23f';
const LEAF = '#2f9e4a';

const CLOUD: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [0, 0.2, 0, 5.4], [-5, -1, 0.8, 4.2], [5, -1, -0.5, 4.4], [-2.6, 2.6, -0.6, 4], [2.8, 2.2, 0.2, 3.9], [-9, -1.8, 0, 2.8], [9, -1.8, 0, 2.9], [1, -1, 4, 4], [-2, -1, -4, 3.9],
];
export function cloudShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  CLOUD.forEach(([x, y, z, r], i) => {
    const hidden = (p: THREE.Vector3) => CLOUD.some(([ox, oy, oz, or], k) => k !== i && Math.hypot(p.x - ox, p.y - oy, p.z - oz) < or * 0.95);
    b.add(new THREE.IcosahedronGeometry(r, r > 3.5 && !modest ? 2 : 1), WHITE, { at: [x, y, z], hidden });
  });
  return b.done();
}

/** Every island in one shape, drawn from the same heights planes skim over. */
export function islandShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  const up = [0, 1, 0] as const;
  for (const isle of ISLANDS) {
    const round = modest ? 22 : 30;
    const rings = Math.round(isle.wide / (modest ? 9 : 7));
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
        b.face(corners.map(point), corners.map(normal), WHITE, 'land');
      }
    }
    // Shallow water round the beach.
    for (let i = 0; i < round; i++) {
      const at = (k: number, r: number) => [isle.x + Math.cos((k / round) * Math.PI * 2) * r, 0.25, isle.z + Math.sin((k / round) * Math.PI * 2) * r] as const;
      b.face([at(i, isle.wide * 0.96), at(i + 1, isle.wide * 0.96), at(i + 1, isle.wide * 1.14), at(i, isle.wide * 1.14)], [up, up, up, up], FOAM, 'bright');
    }
    // Bushes, low enough that planes skim over them.
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + isle.x;
      const r = isle.wide * (0.42 + 0.34 * ((i * 0.618) % 1));
      const [x, z] = [isle.x + Math.cos(a) * r, isle.z + Math.sin(a) * r];
      const big = 2.8 + (i % 3) * 0.6;
      b.add(new THREE.IcosahedronGeometry(big, modest ? 0 : 1), LEAF, { at: [x, groundAt(x, z) - big * 0.45, z], size: [1.25, 1, 1.25], hidden: (p) => p.y < groundAt(p.x, p.z) });
    }
  }
  return b.done();
}

/** Turned so that what was up points along `way`. */
function along(way: THREE.Vector3): [number, number, number] {
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), 'YXZ');
  return [turn.x, turn.y, turn.z];
}

/** A palm, leaning out over the water, with a few coconuts. */
function palm(b: Build, { a, b: top, r }: (typeof PALMS)[number], modest: boolean): void {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...top)];
  const way = to.clone().sub(from);
  // The trunk bends a little, inside what's solid.
  const joints = modest ? 2 : 3;
  const at = (t: number) => from.clone().addScaledVector(way, t).add(new THREE.Vector3(0, Math.sin(t * Math.PI) * 0.5, 0));
  for (let i = 0; i < joints; i++) {
    const [low, high] = [at(i / joints), at((i + 1) / joints)];
    const piece = high.clone().sub(low);
    b.add(new THREE.CylinderGeometry(r * (0.78 - 0.05 * i), r * (0.6 - 0.05 * i), piece.length(), modest ? 5 : 6, 1, true), i % 2 ? '#b9814a' : '#cb935a', { at: low.add(high).multiplyScalar(0.5).toArray(), turn: along(piece) });
  }
  const leaves = modest ? 5 : 6;
  const [tx, ty, tz] = top;
  for (let i = 0; i < leaves; i++) {
    const turn = (i / leaves) * Math.PI * 2 + tx;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    // Two halves that slope off a ridge, drooping to the tip. Both sides show.
    const spine = [[0.3, 0.9, 0], [2.6, 1.7, 1.15], [4.9, 0.7, 0.95], [6.4, -1.5, 0]] as const;
    const edge = (k: number, side: number) => {
      const [out, y, wide] = spine[k]!;
      const drop = side === 0 ? 0 : 0.55 * Math.min(1, wide);
      return [tx + c * out - s * wide * side, ty + y - drop, tz + s * out + c * wide * side] as const;
    };
    for (let k = 0; k < 3; k++) {
      for (const side of [1, -1]) {
        const corners = [edge(k, 0), edge(k + 1, 0), edge(k + 1, side), edge(k, side)];
        b.face(side > 0 ? corners.reverse() : corners, corners.map(() => [-s * side * 0.35, 1, c * side * 0.35] as const), i % 2 ? '#3cae52' : LEAF);
      }
      // From underneath it's flat.
      const under = [edge(k, 1), edge(k + 1, 1), edge(k + 1, -1), edge(k, -1)].reverse();
      b.face(under, under.map(() => [0, -1, 0] as const), LEAF);
    }
  }
  for (let i = 0; i < (modest ? 0 : 3); i++) b.add(new THREE.IcosahedronGeometry(0.66, 0), '#7a4a2a', { at: [tx + Math.cos(i * 2.1) * 0.9, ty - 0.1, tz + Math.sin(i * 2.1) * 0.9] });
}

function lighthouse(b: Build, n: (sides: number) => number): void {
  const { x, y, z, tower, r } = LIGHTHOUSE;
  const wide = (t: number) => r * (1.04 - 0.2 * t);
  // Painted in bands, from a little under the ground.
  b.add(new THREE.CylinderGeometry(r * 1.1, r * 1.16, 5, n(20)), '#c9ccd8', { at: [x, y - 1.2, z] });
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const [low, high] = [i / bands, (i + 1) / bands];
    b.add(new THREE.CylinderGeometry(wide(high), wide(low), tower / bands, n(20), 1, true), i % 2 ? RED : WHITE, { at: [x, y + tower * (low + high) / 2, z] });
  }
  for (const [turn, t] of [[0.4, 0.3], [2.6, 0.5], [4.4, 0.7]] as const) {
    b.add(new THREE.BoxGeometry(1.5, 2.2, 0.6), INKY, { at: [x + Math.sin(turn) * (wide(t) - 0.1), y + tower * t, z + Math.cos(turn) * (wide(t) - 0.1)], turn: [0, turn, 0] });
  }
  // The gallery, the lamp and a pointy roof.
  b.add(new THREE.CylinderGeometry(r * 1.08, r * 0.95, 1, n(20)), INKY, { at: [x, y + tower + 0.5, z] });
  b.add(new THREE.CylinderGeometry(3, 3, 3.6, n(14), 1, true), '#fff2a8', { at: [x, y + tower + 2.8, z], finish: 'bright' });
  for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.4, 3.6, 0.4), INKY, { at: [x + Math.cos((i / 6) * Math.PI * 2) * 3, y + tower + 2.8, z + Math.sin((i / 6) * Math.PI * 2) * 3] });
  b.add(new THREE.ConeGeometry(4.3, 4, n(16)), RED, { at: [x, y + tower + 6.6, z] });
  b.add(ball(0.8, n(8), 6), YELLOW, { at: [x, y + tower + 8.8, z] });
}

function hydrant(b: Build, n: (sides: number) => number): void {
  const { x, y, z, turn, high, r, spout } = HYDRANT;
  const post = (wide: number, low: number, top: number, color: string) => b.add(new THREE.CylinderGeometry(wide, wide, top - low, n(24)), color, { at: [x, y + (low + top) / 2, z] });
  post(r * 1.06, -8, 3, '#c9302f');
  post(r * 0.9, 2, high, RED);
  post(r * 1.06, high - 3.4, high, YELLOW);
  b.add(new THREE.SphereGeometry(r * 0.96, n(24), n(10), 0, Math.PI * 2, 0, Math.PI / 2), RED, { at: [x, y + high, z], size: [1, 0.86, 1] });
  post(2.4, high + r * 0.78, high + r + 1, YELLOW);
  // Bolts round the collar.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.add(new THREE.IcosahedronGeometry(0.85, 0), CREAM, { at: [x + Math.cos(a) * r * 1.06, y + high - 1.7, z + Math.sin(a) * r * 1.06] });
  }
  for (const a of [turn, turn + Math.PI]) {
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const put = (wide: number, from: number, to: number, color: string) =>
      b.add(new THREE.CylinderGeometry(wide, wide, to - from, n(16)), color, { at: [x + out.x * (from + to) / 2, y + spout.y, z + out.z * (from + to) / 2], turn: along(out) });
    put(spout.r * 0.85, 4, spout.out + 1, '#c9302f');
    put(spout.r, spout.out - 0.5, spout.out + 2.8, YELLOW);
    put(1.5, spout.out + 2, spout.out + spout.r, CREAM);
  }
  // A paw print on the front and back.
  for (const face of [turn + Math.PI / 2, turn - Math.PI / 2]) {
    for (const [side, up, wide] of [[0, 9, 2.5], [-2.9, 12.2, 1.05], [-1, 13.5, 1.15], [1, 13.5, 1.15], [2.9, 12.2, 1.05]] as const) {
      const a = face + side / (r * 0.9);
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      b.add(new THREE.CylinderGeometry(wide, wide, 0.5, n(12)), CREAM, { at: [x + out.x * r * 0.9, y + up, z + out.z * r * 0.9], turn: along(out) });
    }
  }
}

/** Everything solid that isn't ground: the arches, sea stacks, balloons, palms, lighthouse and hydrant. */
export function thingsShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  const n = (sides: number) => (modest ? Math.max(6, Math.round(sides * 0.7)) : sides);
  const rocks = [...ARCHES, ...STACKS];
  const rock = (o: (typeof ARCHES)[number], color: string) => {
    const a = new THREE.Vector3(...o.a);
    const way = new THREE.Vector3(...o.b).sub(a);
    b.add(new THREE.CapsuleGeometry(o.r, way.length(), 2, n(13)), color, {
      at: a.addScaledVector(way, 0.5).toArray(), turn: along(way), finish: 'rock',
      hidden: (p) => p.y < -1 || rocks.some((other) => other !== o && touching(other, p.x, p.y, p.z, -0.4) !== null),
    });
  };
  for (const o of ARCHES) rock(o, '#f0b27a');
  for (const o of STACKS) {
    rock(o, '#e6a56e');
    // Grass on top.
    b.add(new THREE.SphereGeometry(o.r + 0.15, n(14), 5, 0, Math.PI * 2, 0, 1.15), '#6fd66c', { at: [...o.b] });
  }
  for (const o of rocks) {
    for (const [x, y, z] of [o.a, o.b]) if (y < 0) b.add(new THREE.CircleGeometry(o.r * 1.5, 18), FOAM, { at: [x, 0.3, z], turn: [-Math.PI / 2, 0, 0], finish: 'bright' });
  }
  for (const o of PALMS) palm(b, o, modest);
  lighthouse(b, n);
  hydrant(b, n);
  const STRIPES = [['#ff5a4f', CREAM], ['#8f63ff', YELLOW], ['#ff7ac6', CREAM]] as const;
  BALLOONS.forEach((o, i) => {
    const colors = STRIPES[i % STRIPES.length]!;
    const [x, y, z] = o.a;
    for (let k = 0; k < 10; k++) b.add(new THREE.SphereGeometry(o.r, modest ? 1 : 2, modest ? 8 : 10, (k / 10) * Math.PI * 2, Math.PI / 5), colors[k % 2]!, { at: [x, y, z] });
    b.add(new THREE.CylinderGeometry(4.5, 1.8, 5.5, 10, 1, true), colors[0], { at: [x, y - 14, z] });
    b.add(new THREE.CylinderGeometry(2.3, 1.9, 2.8, 10), '#b9783f', { at: [x, y - BASKET.down - 0.6, z] });
    b.add(skin([[-0.3, 2.45, 2.45], [0.3, 2.45, 2.45]], 10), '#8a5a30', { at: [x, y - BASKET.down + 0.8, z], turn: [Math.PI / 2, 0, 0] });
  });
  return b.done();
}
