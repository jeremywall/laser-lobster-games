import * as THREE from 'three';
import { Build } from './shapes.ts';
import type { Face, V } from './shapes.ts';
import { MOUNTAINS } from './places.ts';
import { GATES, TOWERS } from './world.ts';
import type { Tower } from './world.ts';
import { CITY } from './colors.ts';

/** Everything's shape. Jets have their nose toward +z, and their right wing toward -x. */

const SIDES = [1, -1] as const;
const DARK: Omit<Face, 'edges'> = { fill: CITY.body, kind: 'lines' };
const GLASS: Omit<Face, 'edges'> = { fill: CITY.glass, kind: 'lines' };
const GLOW: Omit<Face, 'edges'> = { fill: '#ffffff', kind: 'glow' };

/** Corners given for the left side, or mirrored for the right. */
const mirrored = (corners: readonly V[], side: 1 | -1): V[] => corners.map(([x, y, z]) => [x * side, y, z]);

/** A ring of six corners round the body: flat above and below, and sharp at the sides. Anticlockwise seen from in front. */
const ring = (z: number, w: number, h: number, y = 0): V[] => [[w, y, z], [w * 0.5, y + h, z], [-w * 0.5, y + h, z], [-w, y, z], [-w * 0.5, y - h * 0.7, z], [w * 0.5, y - h * 0.7, z]];
const atSides = (corner: number) => corner % 3 === 0;

// The jet's parts, which it breaks into when it's shot down.

function nose(b: Build): void {
  b.skin([ring(1, 0.52, 0.4), ring(2.5, 0.27, 0.22, -0.03), ring(3.7, 0.02, 0.02, -0.08)], DARK, atSides, (k) => k === 1);
  // The cockpit.
  b.skin([ring(-0.5, 0.1, 0.06, 0.46), ring(0.35, 0.3, 0.34, 0.42), ring(1.1, 0.28, 0.28, 0.36), ring(2.1, 0.04, 0.03, 0.16)], GLASS, (i) => i === 1 || i === 2, () => false);
  for (const side of SIDES) b.plate(mirrored([[0.3, -0.02, 2], [0.4, -0.02, 1.15], [1.15, -0.02, 0.95], [1.15, -0.02, 1.2]], side), [0, 0.05, 0], DARK);
}

function middle(b: Build): void {
  b.skin([ring(-2.7, 0.72, 0.36), ring(-1, 0.74, 0.48), ring(1, 0.52, 0.4)], DARK, atSides, (k) => k === 0);
}

function wing(b: Build, side: 1 | -1): void {
  b.plate(mirrored([[0.5, 0, 1], [0.66, 0, -2.3], [2.9, -0.08, -2.45], [2.95, -0.08, -1.75]], side), [0, 0.08, 0], DARK);
  // A bar of light along it, which makes the tips easy to follow as it banks.
  b.plate(mirrored([[1.2, 0.05, -0.6], [1.2, 0.05, -1.1], [2.75, -0.03, -2.1], [2.8, -0.03, -1.8]], side), [0, 0.06, 0], GLOW);
}

function tail(b: Build): void {
  for (const side of SIDES) {
    b.plate(mirrored([[0.5, 0.3, -1.3], [1.15, 1.4, -2.35], [1.15, 1.4, -2.85], [0.55, 0.3, -2.75]], side), [0.06, 0, 0], DARK);
  }
}

/** How long the flames are as built. The shader makes them longer and shorter. */
function engines(b: Build): void {
  const round = (x: number, z: number, r: number): V[] => Array.from({ length: 8 }, (_, i) => [x + Math.cos((i / 8) * Math.PI * 2) * r, Math.sin((i / 8) * Math.PI * 2) * r, z] as const);
  for (const side of SIDES) {
    const x = 0.36 * side;
    b.skin([round(x, -3, 0.34), round(x, -2.3, 0.3)], DARK, () => false, (k) => k === 0);
    b.face([...round(x, -2.95, 0.28)].reverse(), GLOW);
    b.skin([round(x, -5, 0.01), round(x, -3.4, 0.2), round(x, -2.94, 0.24)], { fill: '#ffffff', kind: 'flame' });
  }
}

/** The whole jet: 5.9 across, and the same for everyone. */
export function jetShape(): THREE.BufferGeometry {
  const b = new Build();
  nose(b);
  middle(b);
  for (const side of SIDES) wing(b, side);
  tail(b);
  engines(b);
  return b.done();
}

/** The pieces a jet breaks into, and where the middle of each is on it. */
export const PIECES: readonly { shape: () => THREE.BufferGeometry; at: V }[] = [
  [nose, [0, 0, 1.6]], [middle, [0, 0, -1]], [(b: Build) => wing(b, 1), [1.7, 0, -1.2]], [(b: Build) => wing(b, -1), [-1.7, 0, -1.2]], [tail, [0, 0.8, -2.3]],
].map((piece) => {
  const [build, at] = piece as [(b: Build) => void, V];
  return { at, shape: () => {
    const b = new Build();
    build(b);
    return b.done().translate(-at[0], -at[1], -at[2]);
  } };
});

/** Where the trails leave the wingtips. */
export const TIPS: readonly V[] = [[2.9, -0.08, -2.4], [-2.9, -0.08, -2.4]];

/** A missile: an arrowhead with four blades, about 4 long, all aglow. */
export function arrowheadShape(): THREE.BufferGeometry {
  const b = new Build();
  const tip: V = [0, 0, 2.3];
  const notch: V = [0, 0, -0.5];
  const [up, down, left, right]: V[] = [[0, 0.75, -1.7], [0, -0.75, -1.7], [1.25, 0, -1.7], [-1.25, 0, -1.7]];
  const lit: Omit<Face, 'edges'> = { fill: CITY.missile, kind: 'lines' };
  for (const [p, q] of [[left, up], [up, right], [right, down], [down, left]] as const) {
    b.face([tip, p!, q!], lit);
    b.face([notch, q!, p!], { fill: '#ffffff', kind: 'glow' });
  }
  return b.done();
}

/** The shield round a new jet: a ball of triangles. */
export function shieldShape(): THREE.BufferGeometry {
  const b = new Build();
  const ball = new THREE.IcosahedronGeometry(4.3, 1);
  const pos = ball.getAttribute('position');
  const at = (i: number): V => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  for (let i = 0; i < pos.count; i += 3) b.face([at(i), at(i + 1), at(i + 2)], { fill: '#ffffff', kind: 'lines' });
  ball.dispose();
  return b.done();
}

// The city.

/** How big a window's share of a wall is, across and up. */
const WINDOW = { wide: 3.4, high: 4.6 } as const;
/** Steps in toward the top, so that it's as big as the round-topped post that jets fly into: [share of `r` across, share of `r` under the top]. */
const STEPS = [[1, 0.72], [0.72, 0.3], [0.4, 0]] as const;
const CORNERS = 8;

function towerShape(b: Build, { x, z, r, high }: Tower, n: number): void {
  const line = n % 2 ? CITY.pink : CITY.cyan;
  // Halfway between its corners being on the circle and its walls being.
  const out = r * 1.04;
  const spin = Math.PI / CORNERS;
  const corner = (i: number, share: number, y: number): V => {
    const a = spin + (i / CORNERS) * Math.PI * 2;
    return [x + Math.cos(a) * out * share, y, z - Math.sin(a) * out * share];
  };
  let foot = 0;
  for (const [s, [share, under]] of STEPS.entries()) {
    const top = high - r * under;
    const wide = Math.max(1, Math.round((2 * out * share * Math.sin(spin)) / WINDOW.wide));
    for (let i = 0; i < CORNERS; i++) {
      const wall = { at: [[0, foot / WINDOW.high], [wide, foot / WINDOW.high], [wide, top / WINDOW.high], [0, top / WINDOW.high]] as const, seed: n * CORNERS + i };
      b.face([corner(i, share, foot), corner(i + 1, share, foot), corner(i + 1, share, top), corner(i, share, top)], { fill: CITY.wall, line, wall });
    }
    b.face(Array.from({ length: CORNERS }, (_, i) => corner(i, share, top)), { fill: s === STEPS.length - 1 ? line : CITY.roof, line });
    foot = top;
  }
}

/** A six-sided beam, as big as the round one that jets fly into. */
function beamShape(b: Build, from: V, to: V, r: number): void {
  const [a, c] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const way = c.clone().sub(a).normalize();
  // Any way across it will do, as long as it's the same for both ends. Gateways stand up, so one way through them always works.
  const side = new THREE.Vector3(0, 1, 0).cross(way);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  const up = way.clone().cross(side);
  // Past the ends a little, where they're round.
  a.addScaledVector(way, -r * 0.5);
  c.addScaledVector(way, r * 0.5);
  const end = (at: THREE.Vector3): V[] => Array.from({ length: 6 }, (_, i) => {
    const t = (i / 6) * Math.PI * 2;
    return at.clone().addScaledVector(side, Math.cos(t) * r * 1.05).addScaledVector(up, Math.sin(t) * r * 1.05).toArray();
  });
  const [near, far] = [end(a), end(c)];
  const look = { fill: CITY.gate, line: CITY.gateLine };
  b.skin([near, far], look);
  b.face([...near].reverse(), look);
  b.face(far, look);
}

/** The towers, the gateways and the mountains, all in one. */
export function cityShape(): THREE.BufferGeometry {
  const b = new Build();
  TOWERS.forEach((t, n) => towerShape(b, t, n));
  for (const g of GATES) for (const o of g.beams) beamShape(b, o.a, o.b, o.r);
  MOUNTAINS.forEach((m, n) => {
    const foot = Array.from({ length: m.sides }, (_, i): V => {
      const a = m.turn + (i / m.sides) * Math.PI * 2;
      return [m.x + Math.cos(a) * m.wide, -2, m.z - Math.sin(a) * m.wide];
    });
    foot.forEach((p, i) => b.face([p, foot[(i + 1) % foot.length]!, [m.x, m.high, m.z]], { fill: CITY.rock, line: n % 3 ? CITY.cyan : CITY.pink, edges: [false, true, true] }));
  });
  return b.done();
}
