import type * as THREE from 'three';
import {
  around, boot, button, collar, cuff, front, hem, hips, leg, PI, shirt, shirtHem, shoe, SIDES, sleeve, waist,
} from './modelParts.ts';
import type { Build } from './modelParts.ts';
import { ball, bow, bowl, box, cone, cutout, flower, gem, group, moved, ring, rod, star, tube } from './shapes.ts';
import type { Vec } from './shapes.ts';

/**
 * Models for the seven later themes: rainy day detective, rock star, candy kingdom, snow princess,
 * wizard school, beach vacation and superhero. They work like the ones in `itemModels.ts`.
 */

type Mat = THREE.Material;
const FACING: Vec = [PI / 2, 0, 0];

// --- Shapes these themes share ---

const bolt = (m: Mat, size: number, at: Vec, turn?: Vec, thick = 0.04) => cutout(m, ([
  [0.08, 0.5], [-0.3, -0.05], [-0.05, -0.05], [-0.12, -0.5], [0.3, 0.1], [0.05, 0.1], [0.25, 0.5],
] as const).map(([x, y]) => [x * size, y * size] as const), thick, at, turn);

const gumdrop = (m: Mat, r: number, at: Vec, turn?: Vec) => bowl(m, [r, r * 1.5, r], 0, 0.55, at, turn);

const raindrop = (m: Mat, r: number, at: Vec) => group(ball(m, [r, r, r * 0.7], at), cone(m, r * 0.88, r * 1.9, [at[0], at[1] + r * 1.15, at[2]], [0, 0, 0], 10));

/** Six arms with little branches, facing +z. */
const flake = (m: Mat, r: number, at: Vec, turn?: Vec, thick = r * 0.09) => moved(group(...around(6, (a) => moved(group(
  rod(m, thick, thick, r, [0, r / 2, 0], [0, 0, 0], 6),
  ...SIDES.flatMap((s) => [0.5, 0.78].map((up) => rod(m, thick * 0.8, thick * 0.8, r * 0.34, [s * r * 0.12, r * (up + 0.1), 0], [0, 0, -s * 0.8], 6))),
), [0, 0, 0], [0, 0, a]))), at, turn);

const paw = (m: Mat, r: number, at: Vec, turn?: Vec) => moved(group(
  ball(m, [r * 0.55, r * 0.45, r * 0.25], [0, -r * 0.2, 0]),
  ...[-0.6, -0.2, 0.2, 0.6].map((x) => ball(m, [r * 0.18, r * 0.24, r * 0.2], [x * r, r * (0.55 - Math.abs(x) * 0.45), 0])),
), at, turn);

const palm = (leaf: Mat, trunk: Mat, size: number, at: Vec, turn?: Vec) => moved(group(
  tube(trunk, [[0, 0, 0], [size * 0.08, size * 0.4, 0], [0, size * 0.8, 0]], size * 0.06),
  ...[-1.9, -1.1, -0.35, 0.35, 1.1, 1.9].map((a) => ball(leaf, [size * 0.09, size * 0.28, size * 0.05], [Math.sin(a) * size * 0.25, size * 0.82 + Math.cos(a) * size * 0.2, 0], [0, 0, -a])),
), at, turn);

/** Glasses' rims, round the eyes. */
const rims = (m: Mat, r: number, thick: number) => group(
  ...SIDES.map((s) => moved(group(ring(m, r, thick, [0, 0, 0], FACING)), [s * 0.22, -0.01, 0.56], [0, s * 0.33, 0])),
  tube(m, [[-0.05, 0.03, 0.59], [0, 0.06, 0.6], [0.05, 0.03, 0.59]], thick),
  ...SIDES.map((s) => rod(m, thick, thick, 0.42, [s * 0.52, 0.02, 0.32], [PI / 2, 0, s * 0.42], 6)),
);

/** A band over the top of the head, from ear to ear. */
const headband = (m: Mat, thick: number, r = 0.56) => ring(m, r, thick, [0, 0, 0.06], [-PI / 2, 0, 0], PI);

// --- Shoes ---

const SHOES: Record<string, Build> = {
  'puddle-boots': (p) => ({
    main: group(
      boot(p.plain(0), p.plain(1), p.plain(1)),
      rod(p.plain(0), 0.165, 0.15, 0.1, [0, 0.2, -0.03]),
      ring(p.plain(1), 0.165, 0.022, [0, 0.25, -0.03]),
      ...SIDES.map((s) => raindrop(p.plain(1), 0.036, [s * 0.09, 0.03, 0.24 - 0.02])),
    ),
  }),
  gumshoes: (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      ball(p.plain(1), [0.13, 0.085, 0.09], [0, -0.03, 0.235]),
      ...[0.06, 0.11, 0.16].map((z) => rod(p.plain(1), 0.011, 0.011, 0.15, [0, 0.115 - (z - 0.06) * 0.5, z], [0, 0, PI / 2], 6)),
      ring(p.plain(0), 0.125, 0.025, [0, 0.11, -0.03]),
    ),
  }),
  spats: (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(0)),
      ball(p.plain(1), [0.162, 0.115, 0.15], [0, 0.015, 0.02]),
      rod(p.plain(1), 0.135, 0.15, 0.16, [0, 0.1, -0.03]),
      ...[0.02, 0.08, 0.14].map((y) => ball(p.plain(0), [0.02, 0.02, 0.02], [0.14, y, 0.06])),
    ),
  }),
  'platform-boots': (p) => ({
    main: group(
      boot(p.plain(0), p.plain(1), p.plain(1)),
      ball(p.plain(1), [0.17, 0.08, 0.25], [0, -0.09, 0.07]),
      star(p.plain(1), 0.08, [0, 0.09, 0.2], [-0.7, 0, 0]),
    ),
  }),
  'bolt-sneakers': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(2)),
      ball(p.plain(2), [0.12, 0.07, 0.08], [0, -0.05, 0.25]),
      ...SIDES.map((s) => bolt(p.plain(1), 0.2, [s * 0.155, 0, 0.06], [0, s * PI / 2, 0], 0.03)),
      ...[0.08, 0.14].map((z) => rod(p.plain(2), 0.013, 0.013, 0.14, [0, 0.115 - (z - 0.08) * 0.6, z], [0, 0, PI / 2], 6)),
      ring(p.plain(1), 0.125, 0.028, [0, 0.11, -0.03]),
    ),
  }),
  'studded-boots': (p) => ({
    main: group(
      boot(p.plain(0), p.plain(0), p.plain(0)),
      ...[0.03, 0.17].flatMap((y) => around(8, (a) => cone(p.plain(1), 0.022, 0.055, [Math.sin(a) * 0.165, y + 0.02, Math.cos(a) * 0.165 - 0.03 + (y < 0.1 && Math.cos(a) > 0 ? Math.cos(a) * 0.1 : 0)], [PI / 2 * Math.cos(a), 0, -PI / 2 * Math.sin(a)], 6))),
      box(p.plain(1), [0.1, 0.07, 0.03], [0, 0.085, 0.17], [-0.9, 0, 0]),
    ),
  }),
  'gumdrop-shoes': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      ring(p.plain(1), 0.125, 0.03, [0, 0.11, -0.03]),
      gumdrop(p.plain(1), 0.065, [0, 0.06, 0.2], [0.4, 0, 0]),
      ...SIDES.map((s) => gumdrop(p.plain(2), 0.045, [s * 0.1, 0.04, 0.17], [0.3, 0, -s * 0.4])),
    ),
  }),
  'candy-cane-boots': (p) => ({
    main: group(
      shoe(p.stripes(0, 1, 5), p.plain(1)),
      rod(p.stripes(0, 1, 2), 0.15, 0.135, 0.2, [0, 0.11, -0.03]),
      ring(p.plain(1), 0.145, 0.045, [0, 0.21, -0.03]),
      ball(p.plain(1), [0.045, 0.045, 0.045], [0, 0.02, 0.31]),
    ),
  }),
  'fluffy-boots': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      ...[0.1, 0.2].flatMap((y, row) => around(8, (a) => ball(p.plain(0), [0.075, 0.07, 0.075], [Math.sin(a + row * 0.4) * 0.12, y, Math.cos(a + row * 0.4) * 0.12 - 0.03]))),
      bow(p.plain(1), p.plain(1), 0.11, [0, 0.1, 0.17], [-0.5, 0, 0]),
      ...SIDES.map((s) => ball(p.plain(1), [0.04, 0.04, 0.04], [s * 0.07, 0.02, 0.24])),
    ),
  }),
  'ice-skates': (p) => ({
    main: group(
      moved(group(
        shoe(p.plain(0), p.plain(0)),
        rod(p.plain(0), 0.14, 0.13, 0.18, [0, 0.1, -0.03]),
        ring(p.plain(1), 0.14, 0.03, [0, 0.19, -0.03]),
        ...[0.07, 0.13].map((z) => rod(p.plain(1), 0.012, 0.012, 0.15, [0, 0.12 - (z - 0.07) * 0.6, z], [0, 0, PI / 2], 6)),
      ), [0, 0.05, 0]),
      box(p.plain(1), [0.03, 0.03, 0.5], [0, -0.13, 0.08]),
      ball(p.plain(1), [0.018, 0.045, 0.045], [0, -0.105, 0.33]),
      ...[-0.08, 0.2].map((z) => rod(p.plain(1), 0.02, 0.02, 0.1, [0, -0.09, z], [0, 0, 0], 8)),
    ),
  }),
  'curly-shoes': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      tube(p.plain(0), [[0, -0.03, 0.25], [0, 0.0, 0.36], [0, 0.11, 0.39], [0, 0.17, 0.32], [0, 0.12, 0.28]], 0.042),
      ball(p.plain(2), [0.045, 0.045, 0.045], [0, 0.12, 0.27]),
      ...around(7, (a) => cone(p.plain(1), 0.05, 0.12, [Math.sin(a) * 0.14, 0.08, Math.cos(a) * 0.14 - 0.03], [PI - 0.5 * Math.cos(a), 0, 0.5 * Math.sin(a)], 4)),
      ring(p.plain(1), 0.13, 0.03, [0, 0.13, -0.03]),
    ),
  }),
  'dragon-slippers': (p) => ({
    main: group(
      ball(p.scales(0, 1, 3), [0.165, 0.13, 0.26], [0, -0.03, 0.07]),
      ring(p.plain(0), 0.125, 0.04, [0, 0.08, -0.03]),
      ...SIDES.map((s) => group(
        ball(p.plain(2), [0.05, 0.055, 0.05], [s * 0.08, 0.09, 0.2]),
        ball(p.plain(3), [0.022, 0.035, 0.02], [s * 0.085, 0.092, 0.244]),
        cone(p.plain(1), 0.03, 0.1, [s * 0.08, 0.17, 0.15], [-0.4, 0, -s * 0.3], 8),
        ball(p.plain(3), [0.014, 0.014, 0.014], [s * 0.04, 0.02, 0.32]),
        cone(p.plain(2), 0.018, 0.05, [s * 0.06, -0.07, 0.3], [PI, 0, 0], 6),
      )),
      ...[0.02, -0.08].map((z) => cone(p.plain(1), 0.035, 0.1, [0, 0.12 - (0.02 - z), z - 0.08], [-0.5, 0, 0], 4)),
    ),
  }),
  'flip-flops': (p) => ({
    main: group(
      ball(p.plain(0), [0.155, 0.04, 0.26], [0, -0.1, 0.07]),
      ball(p.plain(1), [0.15, 0.02, 0.25], [0, -0.068, 0.07]),
      ...SIDES.map((s) => tube(p.plain(2), [[0, -0.05, 0.27], [s * 0.05, 0.06, 0.19], [s * 0.13, 0.05, 0.05], [s * 0.14, -0.07, -0.02]], 0.022)),
      flower(p.plain(0), p.plain(1), 0.15, [0, 0.075, 0.23], [-0.7, 0, 0]),
    ),
  }),
  sandals: (p) => ({
    main: group(
      ball(p.plain(0), [0.16, 0.045, 0.25], [0, -0.1, 0.07]),
      ...[0.17, 0.05].map((z) => ring(p.plain(1), 0.135, 0.03, [0, -0.07, z], [-PI / 2, 0, 0], PI)),
      ring(p.plain(0), 0.14, 0.025, [0, 0.06, -0.03]),
      ...SIDES.map((s) => rod(p.plain(0), 0.022, 0.022, 0.16, [s * 0.135, -0.01, -0.03], [0, 0, 0], 8)),
      ball(p.plain(0), [0.035, 0.035, 0.02], [0, 0.075, 0.17]),
    ),
  }),
  'hero-boots': (p) => ({
    main: group(
      boot(p.plain(0), p.plain(1), p.plain(1)),
      cutout(p.plain(1), [[-0.12, 0.05], [0, -0.05], [0.12, 0.05], [0, 0.13]], 0.04, [0, 0.2, 0.12], [-0.15, 0, 0]),
      star(p.plain(2), 0.085, [0, 0.07, 0.2], [-0.8, 0, 0]),
    ),
  }),
  'winged-boots': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      rod(p.plain(0), 0.14, 0.13, 0.14, [0, 0.1, -0.03]),
      ring(p.plain(1), 0.14, 0.03, [0, 0.17, -0.03]),
      ...SIDES.flatMap((s) => [0, 1, 2].map((i) => ball(p.plain(1), [0.03, 0.13 - i * 0.025, 0.035], [s * (0.18 + i * 0.012), 0.15 - i * 0.055, -0.08 - i * 0.02], [-0.9 - i * 0.25, 0, -s * 0.3]))),
    ),
  }),
};

// --- Pants ---

const PANTS: Record<string, Build> = {
  'tweed-pants': (p) => ({
    main: group(hips(p.checks(0, 1, 7)), waist(p.plain(0)), box(p.plain(1), [0.11, 0.09, 0.04], [0, 0.18, 0.36])),
    limb: () => group(leg(p.checks(0, 1, 4)), hem(p.plain(0), -0.34)),
  }),
  'rain-pants': (p) => ({
    main: group(
      hips(p.plain(0), 1.05), waist(p.plain(1)),
      ...([[-0.24, 0.02, 0.31], [0, -0.03, 0.39], [0.24, 0.04, 0.31]] as Vec[]).map((at) => raindrop(p.plain(1), 0.045, at)),
    ),
    limb: () => group(leg(p.plain(0), 0.36, 0.18, 0.21), raindrop(p.plain(1), 0.042, [0, -0.19, 0.2]), hem(p.plain(1), -0.33, 0.2)),
  }),
  'pinstripe-pants': (p) => ({
    main: group(hips(p.stripes(0, 1, 9)), waist(p.plain(0)), box(p.plain(1), [0.13, 0.09, 0.04], [0, 0.18, 0.36]), ...SIDES.map((s) => ball(p.plain(1), [0.03, 0.03, 0.03], [s * 0.24, 0.13, 0.31]))),
    limb: () => group(leg(p.stripes(0, 1, 6)), hem(p.plain(0), -0.34)),
  }),
  'studded-pants': (p) => ({
    main: group(
      hips(p.plain(0)), ring(p.plain(0), 0.36, 0.05, [0, 0.18, 0]),
      ...around(14, (a) => cone(p.plain(1), 0.03, 0.06, [Math.sin(a) * 0.42, 0.18, Math.cos(a) * 0.42], [PI / 2 * Math.cos(a), 0, -PI / 2 * Math.sin(a)], 6)),
      tube(p.plain(1), [[0.12, 0.14, 0.38], [0.22, -0.04, 0.42], [0.36, 0.0, 0.26], [0.4, 0.12, 0.12]], 0.016),
      bow(p.plain(2), p.plain(2), 0.17, [-0.3, 0.13, 0.27], [0, -0.7, 0]),
    ),
    limb: () => group(leg(p.plain(0), 0.37, 0.17, 0.16), box(p.plain(2), [0.13, 0.03, 0.03], [0, -0.17, 0.17]), ...around(8, (a) => cone(p.plain(1), 0.025, 0.05, [Math.sin(a) * 0.18, -0.31, Math.cos(a) * 0.18], [PI / 2 * Math.cos(a), 0, -PI / 2 * Math.sin(a)], 6))),
  }),
  'flame-pants': (p) => {
    const flames = (n: number, r: number, y: number, tall: number) => around(n, (a, i) => group(
      cone(p.plain(1), 0.075, tall, [Math.sin(a) * r, y + tall * 0.35, Math.cos(a) * r], [0.1 * Math.cos(a), 0, -0.1 * Math.sin(a)], 8),
      cone(p.plain(2), 0.045, tall * (i % 2 ? 0.55 : 0.75), [Math.sin(a) * (r + 0.035), y + tall * 0.2, Math.cos(a) * (r + 0.035)], [0.1 * Math.cos(a), 0, -0.1 * Math.sin(a)], 8),
    ));
    return {
      main: group(hips(p.plain(0)), waist(p.plain(2))),
      limb: () => group(leg(p.plain(0), 0.37, 0.175, 0.17), ...flames(8, 0.155, -0.29, 0.25), hem(p.plain(1), -0.34)),
    };
  },
  'ripped-jeans': (p) => ({
    main: group(hips(p.plain(0)), waist(p.plain(0)), ...SIDES.map((s) => tube(p.plain(1), [[s * 0.12, 0.13, 0.37], [s * 0.17, 0.04, 0.38], [s * 0.3, 0.02, 0.3]], 0.012)), ball(p.plain(1), [0.035, 0.035, 0.03], [0, 0.18, 0.38])),
    limb: (s) => group(
      leg(p.plain(0)),
      ...(s === 1 ? [-0.13, -0.17, -0.21] : [-0.2, -0.24]).map((y, i) => ball(p.plain(1), [0.09 - i * 0.012, 0.012, 0.03], [0, y, 0.165])),
      ...around(12, (a) => rod(p.plain(1), 0.012, 0.004, 0.07, [Math.sin(a) * 0.18, -0.37, Math.cos(a) * 0.18], [0, 0, 0], 5)),
    ),
  }),
  'candy-stripe-pants': (p) => ({
    main: group(hips(p.stripes(0, 1, 5), 1.05), waist(p.plain(1)), bow(p.plain(0), p.plain(1), 0.18, [0, 0.17, 0.38])),
    limb: () => group(leg(p.stripes(0, 1, 3), 0.36, 0.18, 0.2), ...around(9, (a) => ball(p.plain(1), [0.05, 0.045, 0.05], [Math.sin(a) * 0.19, -0.33, Math.cos(a) * 0.19]))),
  }),
  'donut-shorts': (p) => ({
    main: group(
      hips(p.plain(0)),
      ring(p.plain(0), 0.37, 0.12, [0, 0.06, 0]),
      ring(p.plain(1), 0.37, 0.112, [0, 0.09, 0]),
      ...around(18, (a, i) => rod(p.plain(2), 0.013, 0.013, 0.06, [Math.sin(a) * (0.43 + (i % 3) * 0.02), 0.17 - (i % 3) * 0.035, Math.cos(a) * (0.43 + (i % 3) * 0.02)], [i, a, i * 2], 6)),
    ),
    limb: () => group(leg(p.plain(0), 0.22, 0.18, 0.2), hem(p.plain(1), -0.19, 0.19, 0.045)),
  }),
  'snowflake-leggings': (p) => ({
    main: group(hips(p.plain(0)), waist(p.plain(1)), flake(p.plain(1), 0.13, [0.17, 0.02, 0.36], [0, 0.4, 0]), flake(p.plain(1), 0.1, [-0.2, 0.0, 0.35], [0, -0.5, 0.3])),
    limb: () => group(leg(p.plain(0), 0.37, 0.165, 0.155), flake(p.plain(1), 0.1, [0, -0.16, 0.175]), hem(p.plain(1), -0.34, 0.155, 0.045)),
  }),
  'icicle-shorts': (p) => ({
    main: group(hips(p.plain(1)), ring(p.plain(0), 0.36, 0.05, [0, 0.17, 0]), ...around(14, (a, i) => cone(p.plain(0), 0.05, i % 2 ? 0.16 : 0.26, [Math.sin(a) * 0.385, i % 2 ? 0.08 : 0.03, Math.cos(a) * 0.36], [PI, 0, 0], 8))),
    limb: () => group(leg(p.plain(1), 0.24, 0.18, 0.19), hem(p.plain(0), -0.2, 0.18), ...around(8, (a, i) => cone(p.plain(0), 0.04, i % 2 ? 0.1 : 0.16, [Math.sin(a) * 0.18, i % 2 ? -0.25 : -0.28, Math.cos(a) * 0.18], [PI, 0, 0], 8))),
  }),
  'fluffy-pants': (p) => ({
    main: group(hips(p.plain(0), 1.06), ...around(12, (a) => ball(p.plain(0), [0.085, 0.07, 0.08], [Math.sin(a) * 0.36, 0.16, Math.cos(a) * 0.34])), bow(p.plain(1), p.plain(1), 0.17, [0, 0.14, 0.43])),
    limb: () => group(...[-0.06, -0.17, -0.28].map((y) => ball(p.plain(0), [0.21, 0.09, 0.21], [0, y, 0])), hem(p.plain(1), -0.115, 0.19, 0.02), hem(p.plain(1), -0.225, 0.19, 0.02)),
  }),
  'moon-pants': (p) => ({
    main: group(hips(p.stars(0, 1, 3)), waist(p.plain(1)), tube(p.plain(1), [[0.05, 0.12, 0.38], [-0.07, 0.07, 0.41], [-0.07, -0.05, 0.41], [0.05, -0.1, 0.4]], 0.04)),
    limb: () => group(leg(p.stars(0, 1, 2), 0.36, 0.18, 0.2), hem(p.plain(1), -0.33, 0.2)),
  }),
  'dragon-pants': (p) => ({
    main: group(hips(p.scales(0, 1, 5)), waist(p.plain(1)), ...[-1, 0, 1].map((i) => cone(p.plain(1), 0.07, 0.17, [i * 0.18, 0.1, -0.38], [-1.2, 0, 0], 4)), ...SIDES.map((s) => cone(p.plain(1), 0.06, 0.15, [s * 0.42, 0.06, 0], [0, 0, -s * 1.3], 4))),
    limb: (s) => group(leg(p.scales(0, 1, 3)), ...[-0.08, -0.2].map((y) => cone(p.plain(1), 0.05, 0.12, [s * 0.21, y, 0], [0, 0, -s * 1.3], 4)), ...[-0.08, 0, 0.08].map((x) => cone(p.plain(1), 0.035, 0.09, [x, -0.35, 0.18], [PI / 2 + 0.5, 0, 0], 6))),
  }),
  'uniform-pants': (p) => ({
    main: group(hips(p.plain(0)), ring(p.plain(1), 0.36, 0.045, [0, 0.18, 0]), box(p.plain(2), [0.15, 0.11, 0.04], [0, 0.18, 0.38])),
    limb: (s) => group(leg(p.plain(0)), box(p.plain(2), [0.025, 0.34, 0.05], [s * 0.175, -0.15, 0.02]), hem(p.plain(1), -0.29, 0.175, 0.02), hem(p.plain(2), -0.34, 0.175, 0.022)),
  }),
  'palm-shorts': (p) => ({
    main: group(hips(p.plain(0), 1.06), waist(p.plain(1)), palm(p.plain(1), p.plain(2), 0.26, [0.19, -0.1, 0.38], [0, 0.4, -0.1]), palm(p.plain(1), p.plain(2), 0.22, [-0.2, -0.08, 0.37], [0, -0.4, 0.15])),
    limb: () => group(leg(p.plain(0), 0.29, 0.19, 0.23), hem(p.plain(1), -0.26, 0.22, 0.025)),
  }),
  'ring-trunks': (p) => ({
    main: group(
      hips(p.plain(2)),
      ...around(8, (a, i) => ring(p.plain(i % 2 ? 1 : 0), 0.42, 0.105, [0, 0.12, 0], [0, a, 0], PI / 4)),
    ),
    limb: () => group(leg(p.plain(2), 0.24, 0.18, 0.2), hem(p.plain(1), -0.2, 0.195, 0.025)),
  }),
  'hero-tights': (p) => ({
    main: group(
      hips(p.plain(0)), bowl(p.plain(1), [0.415, 0.3, 0.375], 0.22, 0.72, [0, 0.035, 0]),
      ring(p.plain(2), 0.365, 0.045, [0, 0.18, 0]), ball(p.plain(2), [0.09, 0.07, 0.04], [0, 0.18, 0.4]), star(p.plain(1), 0.05, [0, 0.18, 0.45]),
    ),
    limb: () => group(leg(p.plain(0), 0.37, 0.165, 0.15)),
  }),
  'bolt-pants': (p) => ({
    main: group(hips(p.plain(0)), waist(p.plain(1)), bolt(p.plain(1), 0.2, [0, 0.03, 0.4], [0, 0, 0])),
    limb: (s) => group(leg(p.plain(0)), bolt(p.plain(1), 0.3, [s * 0.11, -0.16, 0.15], [0, s * 0.65, 0]), hem(p.plain(1), -0.34)),
  }),
};

// --- Tops ---

const lapels = (m: Mat, drop = 0.36) => SIDES.map((s) => cutout(m, [[0, -drop], [s * 0.2, 0.02], [s * 0.16, 0.08], [s * 0.06, 0.08]], 0.035, [0, 0.58, 0.3], [-0.28, s * 0.25, 0]));

const TOPS: Record<string, Build> = {
  'trench-coat': (p) => ({
    main: group(
      shirt(p.plain(0), 1.06), ...lapels(p.plain(0), 0.24),
      ring(p.plain(1), 0.38, 0.032, [0, 0.21, 0]), box(p.plain(2), [0.12, 0.1, 0.03], [0, 0.21, 0.385]),
      ...SIDES.flatMap((s) => [0.33, 0.44].map((y) => button(p.plain(1), y, s * 0.11, 0.034))),
      ...SIDES.map((s) => ball(p.plain(0), [0.13, 0.04, 0.12], [s * 0.29, 0.6, 0], [0, 0, -s * 0.4])),
      collar(p.plain(0), 0.23, 0.075),
      rod(p.plain(0), 0.35, 0.41, 0.14, [0, 0.07, 0]),
    ),
    limb: () => group(sleeve(p.plain(0), 0.28, 0.15, 0.17), cuff(p.plain(1), -0.21, 0.165, 0.02)),
  }),
  raincoat: (p) => ({
    main: group(
      shirt(p.plain(0), 1.08), rod(p.plain(0), 0.36, 0.44, 0.16, [0, 0.07, 0]),
      ...[0.2, 0.34, 0.48].map((y) => group(rod(p.plain(1), 0.02, 0.02, 0.15, [0, y, front(y) + 0.03], [0, 0, PI / 2], 8), ...SIDES.map((s) => ball(p.plain(1), [0.03, 0.03, 0.03], [s * 0.08, y, front(y) + 0.03])))),
      ring(p.plain(1), 0.44, 0.02, [0, 0.0, 0]),
      collar(p.plain(0), 0.24, 0.085),
    ),
    limb: () => group(sleeve(p.plain(0), 0.27, 0.15, 0.19), cuff(p.plain(1), -0.27, 0.185, 0.025)),
  }),
  'tweed-jacket': (p) => ({
    main: group(
      shirt(p.checks(0, 1, 7)),
      cutout(p.plain(2), [[-0.13, 0.14], [0.13, 0.14], [0, -0.2]], 0.04, [0, 0.52, 0.28], [-0.33, 0, 0]),
      cutout(p.plain(1), [[-0.035, 0.12], [0.035, 0.12], [0.06, -0.14], [0, -0.2], [-0.06, -0.14]], 0.05, [0, 0.5, 0.31], [-0.33, 0, 0]),
      ...lapels(p.plain(0)), button(p.plain(1), 0.2), shirtHem(p.plain(1)), collar(p.plain(2), 0.2, 0.045),
    ),
    limb: () => group(sleeve(p.checks(0, 1, 4), 0.27), ball(p.plain(1), [0.06, 0.08, 0.04], [0, -0.14, -0.14]), cuff(p.plain(2), -0.28, 0.14, 0.03)),
  }),
  'studded-jacket': (p) => ({
    main: group(
      shirt(p.plain(0), 1.04),
      cutout(p.plain(2), [[-0.12, 0.16], [0.12, 0.16], [0.03, -0.3], [-0.03, -0.3]], 0.04, [0, 0.47, 0.31], [-0.22, 0, 0]),
      ...lapels(p.plain(0)),
      tube(p.plain(1), [[0.05, 0.12, 0.33], [0.05, 0.28, 0.37], [0.13, 0.46, 0.34]], 0.014),
      ...SIDES.flatMap((s) => [0.21, 0.28, 0.35].map((x, i) => cone(p.plain(1), 0.026, 0.07, [s * x, 0.66 - i * 0.05, 0.05], [0, 0, -s * 0.5], 6))),
      ring(p.plain(1), 0.345, 0.022, [0, 0.1, 0]), collar(p.plain(0), 0.22, 0.07),
    ),
    limb: (s) => group(sleeve(p.plain(0), 0.28), ...around(6, (a) => cone(p.plain(1), 0.022, 0.05, [Math.sin(a) * 0.165, -0.24, Math.cos(a) * 0.165], [PI / 2 * Math.cos(a), 0, -PI / 2 * Math.sin(a)], 6)), cone(p.plain(1), 0.026, 0.07, [s * 0.13, 0.03, 0.06], [0, 0, -s * 1.1], 6)),
  }),
  'guitar-shirt': (p) => ({
    main: group(
      shirt(p.plain(0)),
      moved(group(
        ball(p.plain(1), [0.1, 0.085, 0.03], [0, -0.08, 0]), ball(p.plain(1), [0.075, 0.065, 0.03], [0, 0.02, 0]),
        box(p.plain(2), [0.028, 0.22, 0.03], [0, 0.15, 0.01]), box(p.plain(2), [0.055, 0.05, 0.03], [0, 0.27, 0.01]), ball(p.plain(2), [0.025, 0.025, 0.02], [0, -0.03, 0.03]),
      ), [0.02, 0.29, 0.355], [-0.05, 0, -0.65]),
      collar(p.plain(2), 0.2, 0.04), shirtHem(p.plain(2)),
    ),
    limb: () => group(sleeve(p.plain(0), 0.16, 0.14, 0.16), cuff(p.plain(2), -0.16, 0.155, 0.025)),
  }),
  'sequin-jacket': (p) => ({
    main: group(
      shirt(p.scales(0, 1, 7), 1.03),
      cutout(p.plain(1), [[-0.12, 0.16], [0.12, 0.16], [0.03, -0.32], [-0.03, -0.32]], 0.04, [0, 0.46, 0.31], [-0.22, 0, 0]),
      ...lapels(p.plain(0)), bow(p.plain(0), p.plain(1), 0.16, [0, 0.6, 0.31]), ring(p.plain(1), 0.34, 0.03, [0, 0.1, 0]),
    ),
    limb: () => group(ball(p.plain(1), [0.17, 0.1, 0.17], [0, 0.03, 0]), sleeve(p.scales(0, 1, 4), 0.28), cuff(p.plain(1), -0.28, 0.155, 0.04)),
  }),
  'gumdrop-sweater': (p) => ({
    main: group(
      shirt(p.plain(0), 1.05),
      ...([[-0.2, 0.42, 1], [0.05, 0.47, 2], [0.24, 0.36, 3], [-0.08, 0.27, 3], [0.13, 0.19, 1], [-0.25, 0.18, 2]] as const).map(([x, y, c]) => gumdrop(p.plain(c), 0.055, [x, y - 0.03, front(y, x) + 0.03])),
      ring(p.plain(1), 0.34, 0.045, [0, 0.1, 0]), collar(p.plain(1), 0.2, 0.06),
    ),
    limb: () => group(sleeve(p.plain(0), 0.27, 0.15, 0.17), gumdrop(p.plain(3), 0.05, [0, -0.15, 0.17]), cuff(p.plain(1), -0.27, 0.155, 0.045)),
  }),
  'candy-cane-shirt': (p) => ({
    main: group(
      shirt(p.stripes(0, 1, 6)),
      bow(p.plain(2), p.plain(2), 0.24, [0, 0.55, 0.32], [-0.2, 0, 0]),
      ...[0.18, 0.3].map((y) => button(p.plain(2), y)),
      collar(p.plain(1)), shirtHem(p.plain(1)),
    ),
    limb: () => group(sleeve(p.stripes(0, 1, 4), 0.27), cuff(p.plain(1), -0.27, 0.155, 0.045)),
  }),
  'gingerbread-vest': (p) => ({
    main: group(
      shirt(p.plain(0), 1.03),
      ...SIDES.map((s) => tube(p.plain(1), Array.from({ length: 9 }, (_, i): Vec => { const y = 0.12 + i * 0.055; const x = s * (0.17 + (i % 2) * 0.05); return [x, y, front(y, x) + 0.02]; }), 0.017)),
      ...[0.2, 0.33, 0.46].map((y) => gumdrop(p.plain(2), 0.045, [0, y - 0.03, front(y) + 0.02])),
      ...around(14, (a) => ball(p.plain(1), [0.045, 0.045, 0.045], [Math.sin(a) * 0.34, 0.09, Math.cos(a) * 0.31])),
      collar(p.plain(1), 0.2, 0.045),
    ),
    limb: () => group(ball(p.plain(0), [0.16, 0.14, 0.16], [0, -0.02, 0]), ...around(8, (a) => ball(p.plain(1), [0.035, 0.035, 0.035], [Math.sin(a) * 0.14, -0.12, Math.cos(a) * 0.14]))),
  }),
  'snowflake-cape': (p) => ({
    main: group(
      shirt(p.plain(0)),
      cutout(p.plain(0), [[-0.22, 0.6], [0.22, 0.6], [0.58, -0.55], [0.3, -0.47], [0, -0.58], [-0.3, -0.47], [-0.58, -0.55]], 0.03, [0, 0.05, -0.4], [0.15, 0, 0]),
      ...around(12, (a) => ball(p.plain(1), [0.085, 0.07, 0.085], [Math.sin(a) * 0.25, 0.63, Math.cos(a) * 0.23])),
      flake(p.plain(1), 0.17, [0, 0.33, 0.37]), ...SIDES.map((s) => ball(p.plain(1), [0.04, 0.04, 0.04], [s * 0.06, 0.52, 0.31])),
      ring(p.plain(1), 0.34, 0.04, [0, 0.1, 0]),
    ),
    limb: () => group(sleeve(p.plain(0), 0.24, 0.15, 0.19), cuff(p.plain(1), -0.24, 0.18, 0.04)),
  }),
  'fluffy-coat': (p) => ({
    main: group(
      shirt(p.plain(0), 1.08),
      ...[[0.12, 0.36, 14], [0.63, 0.24, 11]].flatMap(([y, r, n]) => around(n!, (a) => ball(p.plain(0), [0.09, 0.08, 0.09], [Math.sin(a) * r!, y!, Math.cos(a) * r! * 0.95]))),
      ...[0.26, 0.38, 0.5].map((y) => gem(p.plain(1), 0.045, [0, y, front(y) + 0.05])),
      ring(p.plain(2), 0.395, 0.022, [0, 0.21, 0]), bow(p.plain(2), p.plain(1), 0.16, [0, 0.21, 0.4]),
    ),
    limb: () => group(...[0, -0.1, -0.2].map((y) => ball(p.plain(0), [0.17, 0.085, 0.17], [0, y, 0])), cuff(p.plain(2), -0.27, 0.13, 0.03)),
  }),
  'wizard-robe': (p) => ({
    main: group(
      shirt(p.stars(0, 1, 4), 1.06), rod(p.stars(0, 1, 1), 0.36, 0.47, 0.22, [0, 0.04, 0]),
      ring(p.plain(1), 0.47, 0.028, [0, -0.07, 0]), ring(p.plain(1), 0.375, 0.03, [0, 0.2, 0]),
      collar(p.plain(0), 0.24, 0.07), star(p.plain(1), 0.09, [0, 0.56, 0.33], [-0.35, 0, 0]),
    ),
    limb: () => group(rod(p.plain(0), 0.13, 0.24, 0.3, [0, -0.13, 0]), ball(p.plain(0), [0.15, 0.14, 0.15]), cuff(p.plain(1), -0.28, 0.24, 0.025)),
  }),
  'school-sweater': (p) => ({
    main: group(
      shirt(p.plain(0)),
      box(p.plain(2), [0.13, 0.13, 0.03], [-0.17, 0.4, 0.33], [-0.05, -0.4, 0.78]), star(p.plain(1), 0.05, [-0.18, 0.4, 0.355], [0, -0.4, 0]),
      ring(p.stripes(1, 2, 1), 0.25, 0.085, [0, 0.65, 0]),
      cutout(p.stripes(1, 2, 6), [[-0.07, 0], [0.07, 0], [0.08, -0.42], [-0.08, -0.42]], 0.04, [0.14, 0.62, 0.34], [0, 0.25, 0.05]),
      ...[-0.05, 0, 0.05].map((x) => rod(p.plain(2), 0.014, 0.014, 0.07, [0.16 + x, 0.17, 0.355], [0, 0, 0], 6)),
      shirtHem(p.plain(1)),
    ),
    limb: () => group(sleeve(p.plain(0), 0.28), cuff(p.plain(1), -0.22, 0.155, 0.02), cuff(p.plain(2), -0.27, 0.155, 0.025)),
  }),
  'potion-vest': (p) => ({
    main: group(
      shirt(p.plain(0)),
      ...[-0.17, 0, 0.17].map((x, i) => group(
        ball(p.plain(1), [0.055, 0.06, 0.04], [x, 0.3, front(0.3, x) + 0.03]), rod(p.plain(1), 0.022, 0.022, 0.07, [x, 0.37, front(0.36, x) + 0.03], [0, 0, 0], 8),
        ball(p.plain(2), [0.026, 0.026, 0.026], [x, 0.42, front(0.4, x) + 0.03]), ball(p.plain(1), [0.018, 0.018, 0.018], [x + 0.04, 0.46 + (i % 2) * 0.04, front(0.46, x) + 0.02]),
      )),
      tube(p.plain(2), [[-0.3, 0.27, 0.2], [-0.17, 0.26, front(0.26, 0.17) + 0.05], [0, 0.25, front(0.25) + 0.06], [0.17, 0.26, front(0.26, 0.17) + 0.05], [0.3, 0.27, 0.2]], 0.025),
      shirtHem(p.plain(2)), collar(p.plain(2), 0.21, 0.05),
    ),
    limb: () => group(ball(p.plain(0), [0.16, 0.14, 0.16], [0, -0.02, 0]), cuff(p.plain(2), -0.12, 0.14, 0.03)),
  }),
  'tropical-shirt': (p) => ({
    main: group(
      shirt(p.plain(0), 1.05),
      ...([[-0.2, 0.41, 1], [0.21, 0.43, 2], [-0.12, 0.2, 2], [0.2, 0.2, 1]] as const).map(([x, y, c]) => flower(p.plain(c), p.plain(3 - c), 0.15, [x, y, front(y, x) + 0.02], [-0.1, x * 1.8, 0])),
      ...[0.18, 0.3, 0.42].map((y) => button(p.plain(2), y, 0, 0.025)),
      ...SIDES.map((s) => cutout(p.plain(0), [[0, 0], [s * 0.2, 0.05], [s * 0.15, -0.14]], 0.035, [0, 0.63, 0.26], [-0.6, 0, 0])),
      shirtHem(p.plain(1)),
    ),
    limb: () => group(sleeve(p.plain(0), 0.17, 0.15, 0.19), flower(p.plain(1), p.plain(2), 0.13, [0, -0.08, 0.18]), cuff(p.plain(1), -0.17, 0.185, 0.02)),
  }),
  'life-vest': (p) => ({
    main: group(
      ...[0.18, 0.33, 0.48].map((y, i) => ball(p.plain(0), [0.42 - i * 0.03, 0.115, 0.4 - i * 0.03], [0, y, 0])),
      shirt(p.plain(0)),
      box(p.plain(2), [0.04, 0.44, 0.04], [0, 0.32, 0.375]),
      ...[0.24, 0.41].map((y) => group(ring(p.plain(2), 0.39, 0.022, [0, y, 0]), box(p.plain(1), [0.14, 0.08, 0.05], [0, y, 0.4]))),
      ...SIDES.map((s) => box(p.plain(1), [0.1, 0.05, 0.03], [s * 0.2, 0.52, 0.3], [-0.3, s * 0.5, 0])),
      collar(p.plain(0), 0.24, 0.085),
    ),
    limb: () => group(ball(p.plain(0), [0.16, 0.12, 0.16], [0, 0, 0]), cuff(p.plain(1), -0.08, 0.14, 0.025)),
  }),
  'hero-cape': (p) => ({
    main: group(
      shirt(p.plain(0)),
      cutout(p.plain(1), [[-0.22, 0.6], [0.22, 0.6], [0.62, -0.5], [0.35, -0.6], [0, -0.52], [-0.35, -0.6], [-0.62, -0.5]], 0.03, [0, 0.05, -0.42], [0.2, 0, 0]),
      ring(p.plain(1), 0.22, 0.06, [0, 0.64, 0]),
      cutout(p.plain(2), [[-0.17, 0.11], [0.17, 0.11], [0.15, -0.04], [0, -0.17], [-0.15, -0.04]], 0.04, [0, 0.35, 0.35]), paw(p.plain(1), 0.11, [0, 0.36, 0.39]),
      shirtHem(p.plain(2)),
    ),
    limb: () => group(sleeve(p.plain(0), 0.26, 0.135, 0.13), cuff(p.plain(1), -0.21, 0.135, 0.04), cuff(p.plain(2), -0.27, 0.14, 0.025)),
  }),
  'bolt-suit': (p) => ({
    main: group(
      shirt(p.plain(0)),
      ball(p.plain(1), [0.17, 0.17, 0.05], [0, 0.35, 0.33]), bolt(p.plain(0), 0.3, [0, 0.35, 0.39]),
      ...SIDES.map((s) => ball(p.plain(1), [0.15, 0.05, 0.15], [s * 0.29, 0.6, 0], [0, 0, -s * 0.35])),
      ring(p.plain(1), 0.33, 0.045, [0, 0.1, 0]), collar(p.plain(1)),
    ),
    limb: (s) => group(sleeve(p.plain(0), 0.27, 0.135, 0.135), bolt(p.plain(1), 0.2, [s * 0.1, -0.12, 0.12], [0, s * 0.7, 0]), cuff(p.plain(1), -0.27, 0.14, 0.045)),
  }),
  'paw-suit': (p) => ({
    main: group(
      shirt(p.plain(0)),
      ball(p.plain(2), [0.18, 0.18, 0.05], [0, 0.35, 0.33]), paw(p.plain(1), 0.15, [0, 0.36, 0.39]),
      ...SIDES.map((s) => tube(p.plain(2), [[s * 0.2, 0.62, front(0.62, 0.2) + 0.02], [s * 0.27, 0.4, front(0.4, 0.27) + 0.02], [s * 0.25, 0.16, front(0.16, 0.25) + 0.02]], 0.03)),
      ring(p.plain(1), 0.33, 0.04, [0, 0.1, 0]), collar(p.plain(2)),
    ),
    limb: () => group(sleeve(p.plain(0), 0.27, 0.135, 0.13), cuff(p.plain(2), -0.1, 0.14, 0.025), cuff(p.plain(1), -0.27, 0.14, 0.04)),
  }),
};

// --- Tail decorations ---

const TAILS: Record<string, Build> = {
  'magnifying-glass': (p) => ({
    main: moved(group(
      ring(p.plain(1), 0.2, 0.035, [0, 0.12, 0], FACING), ball(p.glass(2), [0.19, 0.19, 0.04], [0, 0.12, 0]),
      rod(p.plain(1), 0.035, 0.035, 0.06, [0, -0.13, 0]), rod(p.plain(0), 0.045, 0.055, 0.24, [0, -0.27, 0]),
      ...[-0.06, 0.02].map((x) => rod(p.plain(2), 0.012, 0.012, 0.13, [x, 0.16 + x * 0.5, 0.035], [0, 0, -0.7], 6)),
    ), [0, 0.06, 0.08], [0, 0, -0.45]),
  }),
  umbrella: (p) => ({
    main: moved(group(
      bowl(p.plain(0), [0.38, 0.3, 0.38], 0, 0.48, [0, 0.1, 0]),
      ...around(8, (a) => tube(p.plain(2), [[0, 0.4, 0], [Math.sin(a) * 0.28, 0.32, Math.cos(a) * 0.28], [Math.sin(a) * 0.385, 0.12, Math.cos(a) * 0.385]], 0.014)),
      ...around(8, (a) => ball(p.plain(2), [0.022, 0.022, 0.022], [Math.sin(a) * 0.385, 0.11, Math.cos(a) * 0.385])),
      rod(p.plain(1), 0.017, 0.017, 0.62, [0, 0.12, 0], [0, 0, 0], 8), cone(p.plain(1), 0.025, 0.08, [0, 0.45, 0]),
      ring(p.plain(1), 0.06, 0.02, [0.06, -0.19, 0], [PI / 2, 0, 0], PI),
    ), [0, 0.02, 0.05], [0.15, 0, -0.2]),
  }),
  'rain-cloud': (p) => ({
    main: group(
      ...([[0, 0.14, 0.17], [-0.17, 0.08, 0.13], [0.17, 0.08, 0.13], [0.08, 0.2, 0.13], [-0.09, 0.19, 0.12]] as const).map(([x, y, r]) => ball(p.plain(0), [r, r * 0.9, r * 0.9], [x, y, 0.06])),
      ...([[-0.17, -0.1], [0, -0.16], [0.17, -0.1], [-0.08, -0.29], [0.1, -0.28]] as const).map(([x, y]) => raindrop(p.plain(1), 0.036, [x, y, 0.09])),
    ),
  }),
  guitar: (p) => ({
    main: moved(group(
      cutout(p.plain(0), [[0, -0.27], [0.15, -0.25], [0.2, -0.12], [0.12, 0], [0.17, 0.13], [0.06, 0.06], [-0.06, 0.06], [-0.15, 0.16], [-0.13, 0], [-0.2, -0.12], [-0.15, -0.25]], 0.07, [0, 0, 0]),
      cutout(p.plain(1), [[0.02, -0.2], [0.12, -0.17], [0.09, -0.02], [-0.05, 0.02], [-0.07, -0.08]], 0.02, [0, 0, 0.055]),
      box(p.plain(3), [0.05, 0.4, 0.04], [0, 0.24, 0.05]), cutout(p.plain(0), [[-0.04, 0], [0.05, 0], [0.08, 0.13], [-0.04, 0.08]], 0.04, [0, 0.43, 0.05]),
      ...[-0.014, 0.014].map((x) => box(p.plain(2), [0.006, 0.56, 0.006], [x, 0.16, 0.077])),
      ...[-0.05, -0.12].map((y) => box(p.plain(2), [0.09, 0.03, 0.03], [0, y, 0.065])),
    ), [-0.02, -0.02, 0.08], [0, 0, -0.5]),
  }),
  microphone: (p) => ({
    main: moved(group(
      ball(p.scales(0, 1, 6), [0.15, 0.16, 0.15], [0, 0.2, 0]), ring(p.plain(1), 0.14, 0.028, [0, 0.16, 0]),
      rod(p.plain(1), 0.1, 0.06, 0.38, [0, -0.06, 0]), rod(p.plain(0), 0.105, 0.105, 0.03, [0, 0.09, 0]), ball(p.plain(0), [0.02, 0.035, 0.02], [0, 0.02, 0.09]),
    ), [0, 0, 0.08], [0.15, 0, -0.45]),
  }),
  'music-note': (p) => ({
    main: moved(group(
      ...SIDES.map((s) => group(ball(p.plain(0), [0.1, 0.075, 0.06], [s * 0.17 - 0.06, -0.19 + s * 0.03, 0], [0, 0, 0.4]), box(p.plain(0), [0.035, 0.42, 0.045], [s * 0.17 + 0.02, 0.03 + s * 0.03, 0]))),
      cutout(p.plain(1), [[-0.17, 0.16], [0.21, 0.22], [0.21, 0.33], [-0.17, 0.27]], 0.05), cutout(p.plain(1), [[-0.15, 0.07], [0.19, 0.13], [0.19, 0.17], [-0.15, 0.11]], 0.04),
    ), [0, 0, 0.08]),
  }),
  lollipop: (p) => ({
    main: moved(group(
      rod(p.plain(1), 0.022, 0.022, 0.45, [0, -0.2, 0], [0, 0, 0], 10), rod(p.plain(0), 0.24, 0.24, 0.07, [0, 0.14, 0], FACING, 32),
      ...SIDES.map((s) => tube(p.plain(1), Array.from({ length: 15 }, (_, i): Vec => [Math.cos(i * 0.9) * (0.225 - i * 0.0145), 0.14 + Math.sin(i * 0.9) * (0.225 - i * 0.0145), s * 0.035]), 0.02)),
    ), [0, 0, 0.07], [0, 0, -0.2]),
  }),
  'wrapped-candy': (p) => ({
    main: moved(group(
      ball(p.stripes(0, 1, 5), [0.18, 0.18, 0.16], [0, 0, 0], [0, 0, 0.7]),
      ...SIDES.map((s) => group(cone(p.plain(0), 0.14, 0.18, [s * 0.25, 0, 0], [0, 0, s * PI / 2], 9), ring(p.plain(1), 0.055, 0.02, [s * 0.17, 0, 0], [0, 0, PI / 2]), ring(p.plain(1), 0.135, 0.014, [s * 0.335, 0, 0], [0, 0, PI / 2]))),
    ), [0, 0.02, 0.07], [0, 0, 0.35]),
  }),
  donut: (p) => ({
    main: moved(group(
      ring(p.plain(0), 0.17, 0.1, [0, 0, 0], FACING), ring(p.plain(1), 0.17, 0.095, [0, 0, 0.025], FACING),
      ...around(14, (a, i) => rod(p.plain(i % 2 ? 2 : 3), 0.012, 0.012, 0.055, [Math.sin(a) * (0.17 + ((i % 3) - 1) * 0.045), Math.cos(a) * (0.17 + ((i % 3) - 1) * 0.045), 0.115], [0, 0, i * 1.7], 6)),
    ), [0, 0.02, 0.07], [0, -0.2, 0]),
  }),
  snowflake: (p) => ({ main: group(flake(p.plain(0), 0.33, [0, 0.02, 0.08], [0, 0, 0.15], 0.034), gem(p.plain(1), 0.085, [0, 0.02, 0.11]), ...around(6, (a) => ball(p.plain(1), [0.032, 0.032, 0.032], [Math.sin(a - 0.15) * 0.35, 0.02 + Math.cos(a - 0.15) * 0.35, 0.08]))) }),
  snowman: (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.19, 0.17, 0.18], [0, -0.13, 0]), ball(p.plain(0), [0.14, 0.13, 0.13], [0, 0.11, 0]),
      cone(p.plain(1), 0.027, 0.12, [0, 0.1, 0.17], FACING, 10), ...SIDES.map((s) => ball(p.plain(2), [0.018, 0.022, 0.015], [s * 0.05, 0.15, 0.118])),
      ...[-0.07, -0.15].map((y) => ball(p.plain(2), [0.02, 0.02, 0.02], [0, y, 0.175])),
      ring(p.plain(3), 0.11, 0.032, [0, 0.01, 0]), box(p.plain(3), [0.05, 0.13, 0.03], [0.08, -0.06, 0.14], [0.1, 0.3, 0.2]),
      rod(p.plain(2), 0.14, 0.14, 0.02, [0, 0.21, 0]), rod(p.plain(2), 0.09, 0.09, 0.12, [0, 0.27, 0]),
    ), [0, -0.02, 0.05]),
  }),
  mittens: (p) => ({
    main: group(
      ...SIDES.map((s) => moved(group(
        ball(p.plain(0), [0.11, 0.14, 0.06], [0, -0.06, 0]), ball(p.plain(0), [0.045, 0.08, 0.045], [-s * 0.11, -0.02, 0], [0, 0, s * 0.6]),
        rod(p.plain(1), 0.085, 0.085, 0.08, [0, 0.09, 0]), flake(p.plain(1), 0.065, [0, -0.07, 0.065]),
      ), [s * 0.16, -0.1, 0.09], [0, 0, s * 0.25])),
      tube(p.plain(1), [[-0.17, 0.02, 0.08], [-0.08, 0.17, 0.08], [0.08, 0.17, 0.08], [0.17, 0.02, 0.08]], 0.016), ball(p.plain(1), [0.045, 0.045, 0.045], [0, 0.19, 0.08]),
    ),
  }),
  broomstick: (p) => ({
    main: moved(group(
      rod(p.plain(0), 0.022, 0.022, 0.5, [0, 0.14, 0], [0, 0, 0], 8), cone(p.plain(1), 0.13, 0.26, [0, -0.2, 0], [0, 0, 0], 14),
      ...around(9, (a) => rod(p.plain(1), 0.022, 0.012, 0.16, [Math.sin(a) * 0.1, -0.35, Math.cos(a) * 0.1], [-0.2 * Math.cos(a), 0, 0.2 * Math.sin(a)], 6)),
      ring(p.plain(2), 0.055, 0.022, [0, -0.13, 0]), ring(p.plain(2), 0.075, 0.018, [0, -0.18, 0]),
    ), [0, 0.02, 0.07], [0, 0, 0.75]),
  }),
  'spell-book': (p) => ({
    main: moved(group(
      ...SIDES.map((s) => box(p.plain(0), [0.32, 0.42, 0.025], [0, 0, s * 0.06])), box(p.plain(0), [0.03, 0.42, 0.14], [-0.155, 0, 0]), box(p.plain(1), [0.29, 0.38, 0.1], [0.005, 0, 0]),
      star(p.plain(2), 0.11, [0.01, 0.03, 0.08]), ...SIDES.flatMap((s) => SIDES.map((t) => box(p.plain(2), [0.06, 0.06, 0.03], [s * 0.13, t * 0.18, 0.065]))),
    ), [0, 0, 0.08], [0, -0.4, 0.15]),
  }),
  potion: (p) => ({
    main: group(
      ball(p.plain(0), [0.2, 0.19, 0.18], [0, -0.1, 0.06]), rod(p.plain(0), 0.06, 0.08, 0.18, [0, 0.12, 0.06]), ring(p.plain(0), 0.065, 0.02, [0, 0.2, 0.06]), rod(p.plain(1), 0.05, 0.045, 0.08, [0, 0.23, 0.06]),
      ...([[-0.07, -0.05, 0.03], [0.05, -0.14, 0.045], [0.09, -0.02, 0.025], [-0.04, -0.17, 0.025]] as const).map(([x, y, r]) => ball(p.plain(2), [r, r, r * 0.7], [x, y, 0.06 + 0.18 * Math.sqrt(1 - (x / 0.2) ** 2 - ((y + 0.1) / 0.19) ** 2)])),
      ...([[0.1, 0.31, 0.035], [-0.09, 0.34, 0.028], [0.03, 0.4, 0.024]] as const).map(([x, y, r]) => ball(p.plain(2), [r, r, r], [x, y, 0.06])),
    ),
  }),
  'beach-ball': (p) => ({
    main: moved(group(
      ...around(6, (a, i) => ball(p.plain(i % 3), [0.075, 0.235, 0.17], [Math.sin(a) * 0.075, 0, Math.cos(a) * 0.075], [0, a, 0])),
      ...SIDES.map((s) => ball(p.plain(1), [0.06, 0.025, 0.06], [0, s * 0.23, 0])),
    ), [0, 0.03, 0.06], [0.5, 0, 0.4]),
  }),
  'ice-cream': (p) => ({
    main: moved(group(
      cone(p.checks(0, 0, 4), 0.14, 0.34, [0, -0.17, 0], [PI, 0, 0]), ring(p.plain(0), 0.135, 0.025, [0, 0, 0]),
      ball(p.plain(1), [0.16, 0.14, 0.16], [0, 0.08, 0]), ball(p.plain(2), [0.13, 0.12, 0.13], [0, 0.24, 0]),
      ...around(7, (a) => ball(p.plain(1), [0.045, 0.035, 0.045], [Math.sin(a) * 0.14, 0.01, Math.cos(a) * 0.14])), ball(p.plain(1), [0.04, 0.04, 0.04], [0, 0.37, 0]),
    ), [0, 0, 0.06], [0, 0, -0.15]),
  }),
  'sand-bucket': (p) => ({
    main: group(
      rod(p.plain(0), 0.19, 0.14, 0.26, [-0.03, -0.12, 0.06]), ring(p.plain(0), 0.19, 0.022, [-0.03, 0.01, 0.06]), ball(p.plain(1), [0.18, 0.09, 0.18], [-0.03, 0.01, 0.06]),
      ring(p.plain(2), 0.19, 0.014, [-0.03, 0.01, 0.06], [-PI / 2 + 0.5, 0, 0], PI), star(p.plain(1), 0.08, [-0.03, -0.12, 0.23], [0.15, 0, 0]),
      moved(group(rod(p.plain(2), 0.018, 0.018, 0.28, [0, 0.02, 0], [0, 0, 0], 8), box(p.plain(2), [0.1, 0.03, 0.03], [0, 0.16, 0]), cutout(p.plain(2), [[-0.06, 0], [0.06, 0], [0.06, -0.09], [0, -0.15], [-0.06, -0.09]], 0.02, [0, -0.11, 0])), [0.24, -0.06, 0.1], [0, 0, -0.25]),
    ),
  }),
  'lightning-bolt': (p) => ({ main: group(bolt(p.plain(1), 0.78, [0, 0.03, 0.03], [0, 0, 0], 0.04), bolt(p.plain(0), 0.6, [0, 0.03, 0.08], [0, 0, 0], 0.05)) }),
  'hero-shield': (p) => ({
    main: moved(group(
      ...([[0, 0.3], [1, 0.22], [0, 0.15], [2, 0.09]] as const).map(([c, r], i) => ball(p.plain(c), [r, r, 0.05 + i * 0.012], [0, 0, i * 0.012])),
      star(p.plain(1), 0.075, [0, 0, 0.12], [0, 0, 0], 0.48, 0.03),
    ), [0, 0.02, 0.07], [0, -0.25, 0]),
  }),
  'pow-burst': (p) => {
    const burst = (m: Mat, r: number, z: number) => cutout(m, Array.from({ length: 20 }, (_, i) => {
      const size = i % 2 ? r * 0.68 : r * (i % 4 ? 0.9 : 1.05);
      return [Math.sin(i * PI / 10) * size * 1.15, Math.cos(i * PI / 10) * size] as const;
    }), 0.035, [0, 0, z]);
    // P, O and W, out of rods.
    const line = (x: number, y: number, long: number, lean = 0) => rod(p.plain(1), 0.017, 0.017, long, [x, y, 0.09], [0, 0, lean], 8);
    return {
      main: moved(group(
        burst(p.plain(0), 0.35, 0), burst(p.plain(2), 0.26, 0.04),
        line(-0.16, 0, 0.16), ring(p.plain(1), 0.035, 0.016, [-0.125, 0.043, 0.09], FACING), ring(p.plain(1), 0.055, 0.017, [-0.015, 0, 0.09], FACING),
        ...[0.075, 0.115, 0.15, 0.19].map((x, i) => line(x, 0, 0.16, i % 2 ? -0.25 : 0.25)),
      ), [0, 0.03, 0.05], [0, 0, 0.12]),
    };
  },
};

// --- Things for the head and face ---

const HEADS: Record<string, Build> = {
  deerstalker: (p) => ({
    main: moved(group(
      bowl(p.checks(0, 1, 5), [0.52, 0.42, 0.48], 0, 0.5, [0, 0, 0]), ring(p.plain(0), 0.49, 0.035),
      ball(p.plain(0), [0.36, 0.03, 0.2], [0, -0.01, 0.52], [0.25, 0, 0]), ball(p.plain(0), [0.36, 0.03, 0.18], [0, -0.01, -0.5], [-0.25, 0, 0]),
      ...SIDES.map((s) => ball(p.plain(0), [0.05, 0.25, 0.2], [s * 0.47, 0.16, 0], [0, 0, s * 0.4])), bow(p.plain(1), p.plain(1), 0.2, [0, 0.45, 0.03]),
    ), [0, 0.34, 0], [0.02, 0, 0]),
  }),
  fedora: (p) => ({
    main: group(
      moved(group(
        ball(p.plain(0), [0.64, 0.035, 0.58]), rod(p.plain(0), 0.27, 0.36, 0.3, [0, 0.15, 0]), ball(p.plain(0), [0.27, 0.06, 0.27], [0, 0.29, 0]), rod(p.plain(1), 0.345, 0.365, 0.08, [0, 0.06, 0]),
      ), [0, 0.45, 0.02], [0.05, 0, -0.1]),
      ...SIDES.map((s) => tube(p.plain(1), [[s * 0.02, -0.2, 0.56], [s * 0.13, -0.235, 0.55], [s * 0.23, -0.2, 0.5], [s * 0.27, -0.12, 0.48]], 0.034)),
    ),
  }),
  'rain-hat': (p) => ({
    main: moved(group(
      bowl(p.plain(0), [0.5, 0.42, 0.48], 0, 0.5), rod(p.plain(0), 0.48, 0.72, 0.15, [0, -0.06, -0.03]), ring(p.plain(1), 0.72, 0.022, [0, -0.135, -0.03]),
      ring(p.plain(1), 0.49, 0.026, [0, 0.03, 0]), raindrop(p.plain(1), 0.075, [0, 0.16, 0.46]),
    ), [0, 0.44, 0], [-0.08, 0, 0]),
  }),
  mohawk: (p) => ({
    main: group(
      ...[-1.1, -0.65, -0.2, 0.25, 0.7].map((a, i) => cone(p.plain(0), 0.12, 0.42 - Math.abs(i - 2.5) * 0.04, [0, Math.cos(a) * 0.66, Math.sin(a) * 0.62], [a, 0, 0], 8)),
      ...SIDES.map((s) => ball(p.plain(1), [0.19, 0.14, 0.05], [s * 0.21, -0.01, 0.55], [0, s * 0.3, s * 0.08])), rod(p.plain(1), 0.018, 0.018, 0.12, [0, 0.03, 0.59], [0, 0, PI / 2], 8),
      ...SIDES.map((s) => rod(p.plain(1), 0.018, 0.018, 0.34, [s * 0.5, 0.02, 0.33], [PI / 2, 0, s * 0.42], 6)),
    ),
  }),
  headphones: (p) => ({
    main: group(
      headband(p.plain(2), 0.04, 0.64), headband(p.plain(0), 0.03, 0.69),
      ...SIDES.map((s) => group(rod(p.plain(2), 0.2, 0.2, 0.09, [s * 0.61, 0, 0.06], [0, 0, PI / 2]), rod(p.plain(0), 0.18, 0.2, 0.1, [s * 0.69, 0, 0.06], [0, 0, -s * PI / 2]), rod(p.plain(1), 0.1, 0.1, 0.04, [s * 0.74, 0, 0.06], [0, 0, PI / 2]))),
      tube(p.plain(1), [[-0.66, -0.12, 0.12], [-0.55, -0.3, 0.42], [-0.28, -0.35, 0.56]], 0.018), ball(p.plain(2), [0.05, 0.04, 0.04], [-0.25, -0.35, 0.57]),
    ),
  }),
  'star-glasses': (p) => ({
    main: group(
      ...SIDES.map((s) => group(star(p.plain(0), 0.235, [s * 0.235, -0.01, 0.55], [0, s * 0.3, 0], 0.55, 0.03), star(p.plain(1), 0.165, [s * 0.24, -0.01, 0.585], [0, s * 0.3, 0], 0.55, 0.03))),
      rod(p.plain(0), 0.02, 0.02, 0.12, [0, 0.03, 0.59], [0, 0, PI / 2], 8), ...SIDES.map((s) => rod(p.plain(0), 0.02, 0.02, 0.36, [s * 0.52, 0.02, 0.32], [PI / 2, 0, s * 0.42], 6)),
    ),
  }),
  'lollipop-band': (p) => ({
    main: group(
      headband(p.plain(2), 0.04),
      ...SIDES.map((s) => moved(group(
        rod(p.plain(1), 0.016, 0.016, 0.3, [0, 0.13, 0], [0, 0, 0], 8), rod(p.plain(0), 0.17, 0.17, 0.05, [0, 0.4, 0], FACING, 28),
        tube(p.plain(1), Array.from({ length: 12 }, (_, i): Vec => [Math.cos(i * 0.95) * (0.155 - i * 0.012), 0.4 + Math.sin(i * 0.95) * (0.155 - i * 0.012), 0.027]), 0.016),
      ), [s * 0.2, 0.52, 0.08], [0, 0, -s * 0.3])),
      bow(p.plain(2), p.plain(1), 0.22, [0, 0.6, 0.14]),
    ),
  }),
  'ice-cream-hat': (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.4, 0.24, 0.38], [0, 0.04, 0]), ...around(11, (a, i) => ball(p.plain(0), [0.09, i % 2 ? 0.12 : 0.07, 0.08], [Math.sin(a) * 0.37, -0.05, Math.cos(a) * 0.35])),
      moved(group(cone(p.checks(1, 1, 4), 0.27, 0.62, [0, 0.31, 0]), ring(p.plain(1), 0.26, 0.035)), [0.02, 0.18, 0], [0, 0, -0.18]),
      ...([[-0.2, 0.2, 0.26], [0.24, 0.17, 0.24], [0.02, 0.13, 0.36]] as Vec[]).map((at, i) => rod(p.plain(2), 0.018, 0.018, 0.09, at, [0, 0, i * 1.2], 6)),
      ball(p.plain(2), [0.07, 0.07, 0.07], [-0.24, 0.27, 0.1]),
    ), [0, 0.5, 0.02]),
  }),
  'gumdrop-crown': (p) => ({
    main: moved(group(
      ...around(14, (a) => ball(p.plain(0), [0.075, 0.075, 0.075], [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3])), rod(p.plain(3), 0.3, 0.29, 0.12, [0, 0.07, 0]),
      ...around(7, (a, i) => gumdrop(p.plain(1 + (i % 3)), 0.09, [Math.sin(a) * 0.27, 0.16, Math.cos(a) * 0.27])), ball(p.plain(0), [0.25, 0.1, 0.25], [0, 0.1, 0]),
    ), [0, 0.51, 0.05], [0.1, 0, 0]),
  }),
  'ice-tiara': (p) => ({
    main: moved(group(
      headband(p.plain(0), 0.032, 0.5),
      ...[-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map((a, i) => cone(p.plain(i % 2 ? 0 : 1), 0.06, 0.4 - Math.abs(a) * 0.24, [Math.sin(a) * 0.52, Math.cos(a) * 0.5 + 0.13 - Math.abs(a) * 0.05, 0.08], [0, 0, -a * 0.7], 6)),
      flake(p.plain(0), 0.13, [0, 0.58, 0.16]), gem(p.plain(1), 0.05, [0, 0.58, 0.19]),
    ), [0, 0.01, 0.1], [0.12, 0, 0]),
  }),
  earmuffs: (p) => ({
    main: group(
      headband(p.plain(1), 0.035, 0.63),
      ...SIDES.map((s) => group(ball(p.plain(0), [0.13, 0.21, 0.21], [s * 0.63, -0.03, 0.06]), ...around(8, (a) => ball(p.plain(0), [0.075, 0.075, 0.075], [s * 0.66, -0.03 + Math.sin(a) * 0.15, 0.06 + Math.cos(a) * 0.15])), flake(p.plain(1), 0.1, [s * 0.75, -0.03, 0.12], [0, s * 1.2, 0]))),
    ),
  }),
  'bobble-hat': (p) => ({
    main: moved(group(
      bowl(p.stripes(0, 1, 6), [0.58, 0.58, 0.54], 0, 0.5), ring(p.plain(1), 0.55, 0.085, [0, 0.01, 0]),
      ball(p.plain(1), [0.13, 0.13, 0.13], [0, 0.66, 0]), ...around(8, (a) => ball(p.plain(1), [0.06, 0.06, 0.06], [Math.sin(a) * 0.1, 0.66 + Math.cos(a) * 0.1, 0.06])),
    ), [0, 0.27, -0.01], [-0.05, 0, 0]),
  }),
  'wizard-hat': (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.68, 0.035, 0.62]), cone(p.stars(0, 1, 3), 0.38, 0.66, [0, 0.32, 0]), moved(group(cone(p.plain(0), 0.13, 0.34, [0, 0.1, 0]), ball(p.plain(1), [0.05, 0.05, 0.05], [0, 0.28, 0])), [0.03, 0.56, 0], [0, 0, -0.7]),
      ring(p.plain(1), 0.37, 0.035, [0, 0.05, 0]), box(p.plain(1), [0.14, 0.12, 0.03], [0, 0.07, 0.4]),
    ), [0, 0.47, 0.02], [-0.06, 0, 0.08]),
  }),
  owl: (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.24, 0.27, 0.22], [0, 0.2, 0]), ball(p.plain(1), [0.16, 0.17, 0.06], [0, 0.12, 0.18]),
      ...SIDES.map((s) => group(
        ball(p.plain(1), [0.1, 0.1, 0.05], [s * 0.095, 0.3, 0.18]), ball(p.plain(3), [0.05, 0.055, 0.03], [s * 0.09, 0.3, 0.225]), ball(p.plain(1), [0.018, 0.018, 0.01], [s * 0.09 - 0.015, 0.32, 0.252]),
        cone(p.plain(0), 0.06, 0.14, [s * 0.14, 0.46, 0.03], [0, 0, -s * 0.35], 8), ball(p.plain(0), [0.06, 0.18, 0.13], [s * 0.24, 0.17, 0], [0, 0, s * 0.2]),
        ...[-0.03, 0.03].map((x) => ball(p.plain(2), [0.025, 0.02, 0.05], [s * 0.1 + x, -0.05, 0.17])),
      )),
      cone(p.plain(2), 0.035, 0.09, [0, 0.24, 0.25], [2.4, 0, 0], 8),
    ), [0, 0.52, 0.02]),
  }),
  'scholar-cap': (p) => ({
    main: group(
      moved(group(
        bowl(p.plain(0), [0.38, 0.26, 0.36], 0, 0.5, [0, -0.08, 0]), box(p.plain(0), [0.82, 0.04, 0.82], [0, 0.18, 0], [0, PI / 4, 0]), ball(p.plain(1), [0.04, 0.025, 0.04], [0, 0.21, 0]),
        tube(p.plain(1), [[0, 0.21, 0], [0.3, 0.215, 0.18], [0.42, 0.17, 0.27], [0.43, -0.03, 0.28]], 0.016), cone(p.plain(1), 0.045, 0.14, [0.43, -0.09, 0.28]),
      ), [0, 0.52, 0.02], [0.08, 0, -0.06]),
      rims(p.plain(1), 0.175, 0.022),
    ),
  }),
  'palm-hat': (p) => ({
    main: moved(group(
      ball(p.plain(2), [0.4, 0.13, 0.38]), tube(p.plain(1), [[0, 0.08, 0], [0.07, 0.25, 0], [0.05, 0.42, 0], [-0.02, 0.56, 0]], 0.055),
      ...around(7, (a) => group(ball(p.plain(0), [0.075, 0.04, 0.2], [Math.sin(a) * 0.17 - 0.02, 0.6, Math.cos(a) * 0.17], [-0.15, a, 0]), ball(p.plain(0), [0.06, 0.035, 0.13], [Math.sin(a) * 0.38 - 0.02, 0.54, Math.cos(a) * 0.38], [0.6, a, 0], ))),
      ...SIDES.map((s) => ball(p.plain(1), [0.055, 0.055, 0.055], [s * 0.07 - 0.02, 0.53, 0.07])),
    ), [0, 0.5, 0.02], [0, 0, 0.06]),
  }),
  'hero-mask': (p) => ({
    main: group(
      ...SIDES.map((s) => moved(group(
        ring(p.plain(0), 0.17, 0.05, [0, 0, 0], FACING), cutout(p.plain(0), [[0.13 * s, -0.08], [0.17 * s, 0.13], [0.36 * s, 0.24], [0.26 * s, 0]], 0.03),
        ring(p.plain(1), 0.21, 0.014, [0, 0, 0.02], FACING),
      ), [s * 0.215, -0.01, 0.535], [0, s * 0.36, 0])),
      ball(p.plain(0), [0.07, 0.06, 0.03], [0, 0.02, 0.57]), moved(group(ring(p.plain(0), 0.585, 0.045)), [0, 0.0, -0.02]),
      bow(p.plain(0), p.plain(1), 0.24, [0.6, 0.02, -0.12], [0, 0.9, 0]), bolt(p.plain(1), 0.22, [0, 0.27, 0.5], [-0.5, 0, 0]),
    ),
  }),
  'hero-cowl': (p) => ({
    main: group(
      bowl(p.plain(0), [0.635, 0.555, 0.56], 0, 0.4, [0, 0.01, -0.02], [-0.12, 0, 0]), ring(p.plain(1), 0.605, 0.025, [0, 0.17, -0.0], [0.08, 0, 0]),
      ...SIDES.map((s) => group(cone(p.plain(0), 0.24, 0.42, [s * 0.4, 0.53, 0], [0, 0, -s * 0.42], 20), ball(p.plain(0), [0.07, 0.22, 0.26], [s * 0.58, -0.05, 0]))),
      cutout(p.plain(1), [[-0.13, 0.08], [0.13, 0.08], [0, -0.12]], 0.03, [0, 0.37, 0.45], [-0.7, 0, 0]), paw(p.plain(2), 0.07, [0, 0.4, 0.46], [-0.7, 0, 0]),
    ),
  }),
  'winged-helmet': (p) => ({
    main: moved(group(
      bowl(p.plain(0), [0.62, 0.52, 0.56], 0, 0.45), ring(p.plain(2), 0.6, 0.04, [0, 0.07, 0]), ball(p.plain(2), [0.05, 0.36, 0.44], [0, 0.24, 0]),
      ...SIDES.map((s) => group(...[0, 1, 2].map((i) => ball(p.plain(1), [0.05, 0.27 - i * 0.055, 0.09], [s * (0.68 + i * 0.05), 0.35 - i * 0.13, -0.03], [0, 0, -s * (0.35 + i * 0.35)])), ball(p.plain(2), [0.06, 0.08, 0.08], [s * 0.63, 0.13, 0.02]))),
    ), [0, 0.12, -0.02], [-0.08, 0, 0]),
  }),
};

export const THEME_MODELS: Record<string, Build> = { ...SHOES, ...PANTS, ...TOPS, ...TAILS, ...HEADS };
