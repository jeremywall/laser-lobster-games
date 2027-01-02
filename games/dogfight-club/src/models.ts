import * as THREE from 'three';
import { BREEDS } from './breeds.ts';
import { ball, Build, ONLY, plate, skin } from './shapes.ts';

/** The shapes of everything that flies. Planes have their nose toward +z. The scenery's in scenery.ts. */

const CREAM = '#fff6e0';
const WHITE = '#ffffff';
const NAVY = '#4b5796';
const INKY = '#27306b';
const SCARF = '#ffd23f';
const both = (f: (side: 1 | -1) => void) => { f(1); f(-1); };
/** How many sides round things have. Fewer on a Chromebook or a phone. */
const sides = (modest: boolean) => (n: number): number => (modest ? Math.max(Math.min(n, 4), Math.round(n * 0.68)) : n);

/** Where a puppy's neck is in its plane. */
export const SEAT = new THREE.Vector3(0, 1.02, 0.1);

/** A plane. It's about 5.6 across, and the same size for everyone. */
export function planeShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  const n = sides(modest);
  b.add(skin([[-2.9, 0.02, 0.02, 0.35], [-2.8, 0.24, 0.27, 0.35], [-1.9, 0.62, 0.66, 0.18], [-0.7, 1.1, 1.05], [0.5, 1.24, 1.14], [1.4, 1.08, 1], [1.75, 0.9, 0.86]], n(18)), WHITE, { finish: 'paint' });
  // The engine, which shakes as it puffs, and the hub of the propeller.
  const engine = { part: 'engine', pivot: [0, 0, 1.9] } as const;
  b.add(skin([[1.5, 0.8, 0.8], [1.6, 0.94, 0.94], [2, 0.92, 0.92], [2.35, 0.74, 0.74], [2.38, 0.02, 0.02]], n(16)), NAVY, { finish: 'gloss', ...engine });
  b.add(ball(0.38, n(8), n(6)), '#ffb02e', { at: [0, 0, 2.45], size: [1, 1, 1.3], finish: 'gloss' });
  both((side) => {
    const flat = (corners: [number, number][]): [number, number][] => corners.map(([x, z]) => [x * side, z]);
    const ordered = (corners: [number, number][]) => (side > 0 ? flat(corners) : flat(corners).reverse());
    // Exhausts.
    b.add(new THREE.CylinderGeometry(0.15, 0.19, 0.6, n(8)), INKY, { at: [0.98 * side, -0.42, 1.45], turn: [-1.2, 0, -0.5 * side], ...engine });
    // Wings, with tips and flaps in the player's color.
    b.add(plate(ordered([[0.7, -0.38], [2.3, -0.38], [2.3, 0.8], [0.7, 1.1]]), 0.2, 0.13, modest ? 1 : 2), CREAM, { at: [0, -0.1, 0], finish: 'gloss' });
    b.add(plate(ordered([[2.28, -0.5], [2.65, -0.4], [2.82, 0], [2.78, 0.45], [2.28, 0.8]]), 0.21, 0.14, modest ? 1 : 2), WHITE, { at: [0, -0.1, 0], finish: 'paint' });
    b.add(plate(ordered([[1, -0.92], [2.1, -0.88], [2.1, -0.55], [1, -0.55]]), 0.1, 0.08), WHITE, { at: [0, -0.14, 0], finish: 'paint', part: side > 0 ? 'leftFlap' : 'rightFlap', pivot: [1.5 * side, -0.19, -0.5] });
    // A paw print on each, for whoever's above.
    for (const [x, z, r] of [[1.55, 0.02, 0.26], [1.25, 0.34, 0.11], [1.55, 0.44, 0.12], [1.85, 0.34, 0.11]] as const) b.add(new THREE.CylinderGeometry(r, r, 0.06, n(9)), WHITE, { fine: true, at: [x * side, 0.03, z], finish: 'paint' });
    // The tail.
    b.add(plate(ordered([[0.1, -2.75], [1.1, -2.7], [1.2, -2.4], [1, -2.1], [0.1, -1.75]]), 0.12, 0.09), CREAM, { at: [0, 0.52, 0], finish: 'gloss' });
    b.add(plate(ordered([[0.25, -3.1], [1, -3.05], [1, -2.9], [0.25, -2.9]]), 0.08, 0.06), WHITE, { at: [0, 0.5, 0], finish: 'paint', part: 'elevator', pivot: [0.6 * side, 0.46, -2.84] });
    // Fat little wheels.
    b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 5), CREAM, { fine: true, at: [0.62 * side, -1.1, 0.75], turn: [0, 0, 0.35 * side] });
    b.add(new THREE.CylinderGeometry(0.38, 0.38, 0.32, n(12)), INKY, { at: [0.8 * side, -1.42, 0.75], turn: [0, 0, Math.PI / 2] });
    b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.4, n(8)), CREAM, { fine: true, at: [0.8 * side, -1.42, 0.75], turn: [0, 0, Math.PI / 2] });
    // A sticking plaster, for when it's hurt.
    b.add(new THREE.BoxGeometry(1.05, 0.12, 0.34), '#ffdcae', { at: [0.12, 1, -1.05], turn: [0.32, 0.8 * side, 0], only: 'hurt' });
  });
  const upright = (corners: [z: number, y: number][]): [number, number][] => corners.map(([z, y]): [number, number] => [y, z]).reverse();
  b.add(plate(upright([[-2.85, 0.4], [-2.8, 1.5], [-2.55, 1.72], [-2.2, 1.6], [-1.6, 0.5]]), 0.12, 0.09), WHITE, { at: [0.06, 0, 0], turn: [0, 0, Math.PI / 2], finish: 'paint' });
  b.add(plate(upright([[-3.25, 0.62], [-3.2, 1.45], [-3, 1.45], [-3, 0.62]]), 0.07, 0.06), CREAM, { at: [0.035, 0, 0], turn: [0, 0, Math.PI / 2], finish: 'gloss', part: 'rudder', pivot: [0, 1, -2.94] });
  // The collar of the cockpit.
  b.add(new THREE.TorusGeometry(0.72, 0.16, n(6), n(16)), WHITE, { at: [0, 1, 0.1], turn: [Math.PI / 2, 0, 0] });
  return b.done();
}

/**
 * A puppy from the neck up, with its neck at 0, and the rest of it for when it's under a parachute. It has every breed's
 * ears and marks, and the shader draws the ones it needs.
 */
export function puppyShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  const n = sides(modest);
  b.add(ball(0.6, n(14), n(9)), WHITE, { at: [0, 0.62, 0], size: [1.04, 0.95, 0.96], finish: 'fur' });
  // Its nose, and a mouth that opens to bark.
  b.add(ball(0.31, n(10), n(6)), WHITE, { at: [0, 0.47, 0.54], size: [1.05, 0.72, 1], finish: 'muzzle' });
  b.add(ball(0.12, 6, 5), '#33222b', { fine: true, at: [0, 0.6, 0.83], size: [1.2, 0.85, 0.9], finish: 'plain' });
  b.add(ball(0.2, 6, 5), '#8e2338', { fine: true, at: [0, 0.34, 0.5] });
  const jaw = { part: 'jaw', pivot: [0, 0.34, 0.3] } as const;
  b.add(ball(0.23, n(8), 5), WHITE, { at: [0, 0.27, 0.52], size: [1, 0.55, 1.05], finish: 'muzzle', ...jaw });
  b.add(ball(0.13, 6, 4), '#ff7f96', { fine: true, at: [0, 0.35, 0.62], size: [0.9, 0.4, 1.3], ...jaw });
  // A flying cap, and goggles on a strap.
  b.add(new THREE.SphereGeometry(0.66, n(14), n(6), 0, Math.PI * 2, 0, 1.38), '#d9483b', { at: [0, 0.66, -0.04], turn: [-0.3, 0, 0] });
  b.add(new THREE.TorusGeometry(0.63, 0.075, 4, n(14)), INKY, { fine: true, at: [0, 0.74, -0.02], turn: [Math.PI / 2 - 0.08, 0, 0] });
  both((side) => {
    b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.14, n(10)), '#c9f3ff', { fine: true, at: [0.23 * side, 0.78, 0.58], turn: [Math.PI / 2, 0, 0.18 * side], finish: 'bright' });
    b.add(new THREE.TorusGeometry(0.21, 0.06, 4, n(10)), INKY, { fine: true, at: [0.23 * side, 0.78, 0.63] });
    b.add(ball(0.085, 6, 4), INKY, { fine: true, at: [0.2 * side, 0.77, 0.65], size: [1, 1.25, 0.5] });
    // A scarf with two tails that flap.
    b.add(new THREE.BoxGeometry(0.3, 0.09, 1.55, 1, 1, modest ? 4 : 6), side > 0 ? SCARF : '#ffbf0f', { at: [0.17 * side, 0.18, -1.12], turn: [0.1, 0, 0], part: 'scarf', pivot: [0.17 * side, 0.12, -0.36] });
  });
  b.add(new THREE.TorusGeometry(0.42, 0.17, n(6), n(11)), SCARF, { at: [0, 0.1, 0], turn: [Math.PI / 2, 0, 0] });

  // --- What makes each breed different, most of all from behind ---
  const color = (breed: keyof typeof ONLY) => BREEDS[ONLY[breed] - 1]!.ears;
  both((side) => {
    const ear = (x: number, y: number, z = 0) => ({ part: 'ear', pivot: [x * side, y, z] }) as const;
    // Beagle: long floppy ears.
    b.add(ball(0.3, n(8), n(6)), color('beagle'), { at: [0.72 * side, 0.3, -0.02], size: [0.5, 1.75, 1], turn: [0, 0, 0.14 * side], only: 'beagle', ...ear(0.6, 0.8) });
    // Corgi: great big pointy ones.
    b.add(new THREE.ConeGeometry(0.38, 0.9, n(8)), color('corgi'), { at: [0.45 * side, 1.46, -0.08], size: [1, 1, 0.5], turn: [0, 0, -0.28 * side], only: 'corgi' });
    b.add(new THREE.ConeGeometry(0.25, 0.66, n(6)), '#ffd3c2', { fine: true, at: [0.45 * side, 1.44, 0.06], size: [1, 1, 0.35], turn: [0, 0, -0.28 * side], only: 'corgi' });
    // Dalmatian: short floppy ears, and spots.
    b.add(ball(0.27, n(8), n(5)), color('dalmatian'), { at: [0.68 * side, 0.56, -0.02], size: [0.5, 1.25, 1], turn: [0, 0, 0.3 * side], only: 'dalmatian', ...ear(0.58, 0.82) });
    for (const [x, y, z, r] of [[0.5, 0.36, 0.28, 0.11], [0.22, 0.4, -0.52, 0.13], [0.42, 0.26, -0.28, 0.1], [0.14, 0.36, 0.78, 0.045]] as const) b.add(new THREE.IcosahedronGeometry(r, 0), color('dalmatian'), { fine: true, at: [x * side, y + 0.03 * side, z], only: 'dalmatian' });
    // Husky: shorter pointy ears with white in them, and white cheeks.
    b.add(new THREE.ConeGeometry(0.3, 0.66, n(8)), color('husky'), { at: [0.38 * side, 1.38, -0.05], size: [1, 1, 0.6], turn: [0, 0, -0.1 * side], only: 'husky' });
    b.add(new THREE.ConeGeometry(0.17, 0.44, n(6)), WHITE, { fine: true, at: [0.38 * side, 1.33, 0.1], size: [1, 1, 0.45], turn: [0, 0, -0.1 * side], only: 'husky' });
    b.add(ball(0.26, n(7), n(5)), WHITE, { fine: true, at: [0.36 * side, 0.42, 0.28], only: 'husky' });
    // Poodle: pompoms.
    b.add(ball(0.37, n(8), n(6)), color('poodle'), { at: [0.76 * side, 0.5, -0.02], only: 'poodle', ...ear(0.6, 0.85) });
    b.add(ball(0.24, n(7), n(5)), color('poodle'), { at: [0.2 * side, 1.36, 0.02], only: 'poodle' });
    // Pug: little folded ears, and round cheeks.
    b.add(ball(0.24, n(7), n(5)), color('pug'), { at: [0.52 * side, 1.06, 0.12], size: [1.1, 0.55, 1], turn: [0, 0, -0.75 * side], only: 'pug' });
    b.add(ball(0.27, n(7), n(5)), BREEDS[ONLY.pug - 1]!.fur, { at: [0.36 * side, 0.36, 0.2], only: 'pug' });

    // --- The rest of it, under a parachute ---
    b.add(ball(0.24, n(7), 5), WHITE, { at: [0.3 * side, -0.98, 0.28], size: [0.95, 0.8, 1.5], finish: 'muzzle', only: 'floating' });
  });
  b.add(ball(0.32, n(7), n(5)), color('poodle'), { at: [0, 1.46, -0.08], only: 'poodle' });
  b.add(ball(0.55, n(11), n(7)), WHITE, { at: [0, -0.45, 0], size: [1, 1.15, 0.92], finish: 'fur', only: 'floating' });
  b.add(ball(0.38, n(8), n(6)), WHITE, { fine: true, at: [0, -0.5, 0.25], size: [1, 1.2, 0.8], finish: 'muzzle', only: 'floating' });
  b.add(ball(0.12, 5, 4), WHITE, { at: [0, -0.6, -0.72], size: [0.9, 0.9, 2.6], turn: [0.7, 0, 0], finish: 'fur', only: 'floating' });
  // One paw holds on, and the other waves.
  b.add(ball(0.17, n(7), 5), WHITE, { at: [0.6, 0.12, 0.08], size: [0.9, 2.3, 0.9], turn: [0, 0, -0.35], finish: 'fur', only: 'floating' });
  const wave = { part: 'wave', pivot: [-0.42, -0.12, 0.1], only: 'floating' } as const;
  b.add(ball(0.18, n(7), 5), WHITE, { at: [-0.72, 0.16, 0.14], size: [0.9, 2.4, 0.9], turn: [0, 0, 0.8], finish: 'fur', ...wave });
  b.add(ball(0.23, n(7), 5), WHITE, { at: [-1.05, 0.5, 0.16], finish: 'muzzle', ...wave });
  return b.done();
}

/** Three blades, which spin. */
export function propellerShape(): THREE.BufferGeometry {
  const b = new Build();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.3, 1.15, 0.08), SCARF, { at: [-Math.sin(a) * 0.75, Math.cos(a) * 0.75, 0], turn: [0, 0, a] });
  }
  return b.done();
}

/** A dog bone, as long as z. */
export function boneShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  b.add(new THREE.CylinderGeometry(0.2, 0.2, 1.5, modest ? 6 : 8), CREAM, { turn: [Math.PI / 2, 0, 0] });
  both((end) => both((side) => b.add(ball(0.34, modest ? 6 : 8, modest ? 5 : 6), CREAM, { at: [0.25 * side, 0, 0.82 * end] })));
  return b.done();
}

/** A rubber duck riding a little rocket, about 4 long, with bands in the color of whoever launched it. Its wings flap. */
export function duckShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  const n = sides(modest);
  const [yellow, orange] = ['#ffd21f', '#ff8a2a'];
  // The rocket, with fins and a flame.
  b.add(skin([[-1.6, 0.02, 0.02], [-1.55, 0.44, 0.44], [-1.1, 0.5, 0.5], [0.9, 0.5, 0.5], [1.6, 0.3, 0.3], [2, 0.02, 0.02]], n(12)), '#d9483b', { finish: 'gloss' });
  both((end) => b.add(new THREE.CylinderGeometry(0.54, 0.54, 0.3, n(12), 1, true), WHITE, { at: [0, 0, 0.05 + 0.75 * end], turn: [Math.PI / 2, 0, 0], finish: 'paint' }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.1, 0.75, 0.8), CREAM, { at: [-Math.sin(a) * 0.75, -Math.cos(a) * 0.75, -1.2], turn: [0, 0, -a] });
  }
  b.add(new THREE.ConeGeometry(0.4, 1.5, n(10)), orange, { at: [0, 0, -2.3], turn: [-Math.PI / 2, 0, 0], finish: 'bright' });
  b.add(new THREE.ConeGeometry(0.22, 0.9, n(8)), '#fff2a8', { fine: true, at: [0, 0.05, -1.95], turn: [-Math.PI / 2, 0, 0], size: [1.3, 1, 1.3], finish: 'bright' });
  // The duck.
  b.add(ball(0.95, n(14), n(10)), yellow, { at: [0, 0.95, -0.15], size: [0.95, 0.78, 1.2], finish: 'gloss' });
  b.add(new THREE.ConeGeometry(0.42, 0.9, n(8)), yellow, { at: [0, 1.4, -1.2], turn: [-0.75, 0, 0], finish: 'gloss' });
  b.add(ball(0.66, n(14), n(10)), yellow, { at: [0, 2.05, 0.55], finish: 'gloss' });
  b.add(ball(0.34, n(10), n(7)), orange, { at: [0, 1.93, 1.2], size: [1.15, 0.45, 1], finish: 'gloss' });
  both((side) => {
    b.add(ball(0.62, n(10), n(7)), '#ffbf0f', { at: [1.25 * side, 1.15, -0.25], size: [1.15, 0.24, 0.95], turn: [0, 0.3 * side, 0], finish: 'gloss', part: 'wing', pivot: [0.7 * side, 1.12, -0.2] });
    b.add(ball(0.17, 8, 6), WHITE, { fine: true, at: [0.3 * side, 2.25, 1.04] });
    b.add(ball(0.1, 8, 6), INKY, { fine: true, at: [0.32 * side, 2.26, 1.17] });
  });
  return b.done();
}

/** A feather, curling a little. */
export function featherShape(): THREE.BufferGeometry {
  const b = new Build();
  b.add(ball(0.5, 7, 5), WHITE, { size: [0.42, 0.1, 1.15], finish: 'paint' });
  b.add(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 4), CREAM, { at: [0, 0.03, -0.15], turn: [Math.PI / 2, 0, 0] });
  return b.done();
}

/** A bubble that floats off. */
export const suds = (): THREE.BufferGeometry => ball(1, 12, 8);

/** A stripy parachute in the player's color, from its top down to its puppy's paws. The puppy's neck is at `SEAT`. */
export function parachuteShape(modest = false): THREE.BufferGeometry {
  const b = new Build();
  const stripes = 12;
  const [across, down] = modest ? [2, 4] : [3, 6];
  const [middle, r] = [3.9, 3];
  /** Each stripe puffs out, and its edge dips between the lines. */
  const spot = (stripe: number, u: number, v: number) => {
    const a = ((stripe + u) / stripes) * Math.PI * 2;
    const puff = Math.sin(Math.PI * u);
    const tip = v * 1.42;
    const out = r * Math.sin(tip) * (1 + 0.05 * puff * v);
    return [Math.cos(a) * out, middle + r * 0.86 * Math.cos(tip) + 0.07 * puff * v - 0.22 * (1 - puff) * v ** 4, Math.sin(a) * out] as const;
  };
  const normal = ([x, y, z]: readonly [number, number, number], up: number) => {
    const d = new THREE.Vector3(x, (y - middle) * 1.35, z).normalize().multiplyScalar(up);
    return [d.x, d.y, d.z] as const;
  };
  for (let i = 0; i < stripes; i++) {
    const [color, finish] = i % 2 ? [CREAM, 'plain'] as const : [WHITE, 'paint'] as const;
    for (let j = 0; j < down; j++) {
      for (let k = 0; k < across; k++) {
        const at = (u: number, v: number) => spot(i, u / across, v / down);
        const corners = [at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1)];
        b.face(corners, corners.map((c) => normal(c, 1)), color, finish);
      }
    }
    // The underside, darker.
    for (let k = 0; k < across; k++) {
      const under = [[0, middle + 0.9, 0] as const, spot(i, k / across, 1), spot(i, (k + 1) / across, 1)];
      b.face(under, under.map(() => [0, -1, 0] as const), color, finish);
    }
  }
  b.add(ball(0.28, 8, 6), CREAM, { at: [0, middle + r * 0.86, 0], size: [1, 0.6, 1] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 6;
    const from = new THREE.Vector3(Math.cos(a) * 0.35, 1.2, Math.sin(a) * 0.35);
    const to = new THREE.Vector3(Math.cos(a) * 2.9, middle + 0.25, Math.sin(a) * 2.9);
    const way = to.clone().sub(from);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), 'YXZ');
    b.add(new THREE.CylinderGeometry(0.05, 0.05, way.length(), 4), INKY, { fine: true, at: from.add(to).multiplyScalar(0.5).toArray(), turn: [turn.x, turn.y, turn.z] });
  }
  return b.done();
}

/** A bit of confetti. */
export const confettiShape = (): THREE.BufferGeometry => new Build().add(new THREE.BoxGeometry(0.75, 0.5, 0.08), WHITE, { finish: 'paint' }).done();

/** The bubble round a plane that's just come back. */
export const bubbleShape = (): THREE.BufferGeometry => ball(4.1, 24, 16);

/** A puff of smoke or spray. */
export const puffShape = (): THREE.BufferGeometry => new Build().add(new THREE.IcosahedronGeometry(1, 1), WHITE, { finish: 'paint' }).done();
