import * as THREE from 'three';
import { seeded } from './arena.ts';
import type { Tree } from './arena.ts';

/**
 * How the high-poly trees grow: each kind has one rule that's used again on what it just made, so
 * every limb is a small copy of the one it grows from, shorter and thinner by the same share each time.
 *
 * - A leafy tree forks: a limb splits into a few more, one carrying on and the others turned aside.
 * - A pine is a stem with rings of boughs, longest at the bottom, and every bough is a pine lying down.
 * - A palm doesn't branch. Its fronds do: a rib with leaflets down both sides, and each leaflet is a small frond.
 *
 * This only works out where the limbs go (`growTree`). foliage.ts makes shapes of them, and its last split, into
 * leaves, needles and the tips of a frond, goes by the same rules. What a rule grows is cut off at the
 * outline of the simple trees in world.ts (`insideCrown`), since that's what landings and disguises go by.
 * The same seed always grows the same tree.
 */

export type TreeKind = Tree['kind'];

/** How many different trees of each kind a map grows. */
export const VARIETIES = 4;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const UP = new THREE.Vector3(0, 1, 0);

// Change these to tune how the trees grow. Shares are of the limb it grows from.
export const LEAFY = {
  /** The trunk: how tall it is up to its last fork, and how thick at its foot and there. */
  trunk: { long: 3.25, thick: [0.42, 0.24] as const },
  /** How many each limb splits into, at every split: limbs, branches, twigs, and the smallest twigs. Leaves are the split after. */
  split: [5, 3, 4, 3] as const,
  /** Each is this share as long and as thick as the one it grows from. */
  long: 0.67, thick: 0.5,
  /** How far it turns aside, in radians, and how much less the one that carries on does. */
  turn: 0.78, onward: 0.35,
  /** The trunk's own limbs turn more at its foot than near its top: this many times as far, if they grew from its very foot or its very top. */
  low: 3.2, high: 0.6,
  /** They start from this far along it to its end. The trunk's start higher, so nothing's in the way under a tree. */
  from: 0.4, fromTrunk: 0.76,
  /** How strongly they reach for the light. */
  up: 0.16,
  /** How much lengths and turns vary. */
  wobble: 0.22,
};
export const PINE = {
  trunk: { long: 7.95, thick: [0.42, 0.03] as const },
  /** How many rings a stem has, and how many grow from each: round the trunk, and then on either side of a bough. */
  rings: [13, 6] as const, round: [6, 2] as const,
  /** One growing from the very foot of a stem would be this share as long, and it's less the further along it grows. */
  long: 0.405, thick: 0.3, taper: 0.85,
  /** Where along a stem the first and last rings are. */
  from: 0.27, to: 0.97,
  /** Nothing hangs lower than about this, so you can see under a pine as well as you could. */
  clear: 2.3,
  /** How much closer together the rings get toward the end of a stem: 1 is evenly spaced. */
  closer: 1.35,
  /** How far boughs hang at the bottom and point up at the top (rise over run), and how far forward the next ones lean. */
  hang: -0.42, rise: 0.4, lean: 0.85,
  wobble: 0.1,
};
export const PALM = {
  trunk: { long: 6.15, thick: [0.31, 0.255] as const },
  /** Fronds, and the young ones standing up in the middle: fewest and most. */
  fronds: [9, 11] as const, young: [3, 5] as const,
  /** How long a frond is, and a young one as a share of it. */
  long: 3.35, small: 0.56,
  /** Pairs of leaflets on a frond, and how long the longest is as a share of the frond. The leaflets' own go by it too. */
  pairs: 14, share: 0.27, thick: 0.3,
  /** How far down a frond droops, for its length squared. */
  droop: 0.09,
  wobble: 0.1,
};
/** Where a palm's fronds grow from, at the top of its trunk. */
export const PALM_HEART = new THREE.Vector3(0.5, 6.1, 0);

/** One length of a tree, from the trunk (level 0) down. */
export interface Limb {
  level: number;
  /** Which one it grows from (-1 for the trunk), and how far along it. */
  parent: number;
  at: number;
  /** A curve: where it starts, what it bends toward, and where it ends. */
  curve: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  /** How thick it is at its start and its end: half its width. */
  thick: readonly [number, number];
  /** How far it moves in the wind at its start and its end. It starts with as much as the one it grows from has there, so they never come apart. */
  flex: readonly [number, number];
  /** Which way is up for what grows on it: a flat spray's or a frond's top side. */
  top: THREE.Vector3;
}

/** The spot `t` (0 to 1) of the way along a limb. */
export function spotOn({ curve: [a, b, c] }: Pick<Limb, 'curve'>, t: number): THREE.Vector3 {
  const s = 1 - t;
  return a.clone().multiplyScalar(s * s).addScaledVector(b, 2 * s * t).addScaledVector(c, t * t);
}
/** Which way a limb is heading there. */
export function headingOn({ curve: [a, b, c] }: Pick<Limb, 'curve'>, t: number): THREE.Vector3 {
  return b.clone().sub(a).multiplyScalar(1 - t).addScaledVector(c.clone().sub(b), t).normalize();
}
export const thickOn = ({ thick }: Limb, t: number): number => thick[0] + (thick[1] - thick[0]) * t;
export const flexOn = ({ flex }: Limb, t: number): number => flex[0] + (flex[1] - flex[0]) * t;
/** How long it is from end to end. */
export const longOf = ({ curve }: Limb): number => curve[0].distanceTo(curve[2]);

/** How high up the middle of a leafy tree's crown is. */
export const CROWN_MIDDLE = 4.42;

/** How far out a pine reaches this high up: a cone over the simple one's four tiers. */
const pineReach = (y: number) => (y < 1.2 ? 0 : 1.03 * PINE.trunk.long * pineShare(Math.min(1, y / 8.1)));
/**
 * How far out something in a tree's crown is, from 0 in its middle to 1 at its outline: a leafy tree's
 * round ball, a little flat on top so there's something to stand on, a pine's cone, and a palm's umbrella.
 */
export function outlineAt(kind: TreeKind, { x, y, z }: THREE.Vector3): number {
  if (kind === 'round') return ((Math.hypot(x, z) / 2.62) ** 2.4 + (Math.abs(y - CROWN_MIDDLE) / 2) ** 2.4) ** (1 / 2.4);
  if (kind === 'pine') return Math.max(Math.hypot(x, z) / Math.max(pineReach(y), 1e-3), (y - 1.2) / 6.85);
  return Math.hypot((x - PALM_HEART.x) / 3.6, (y - 6) / (y > 6 ? 1.3 : 2.2), z / 3.6);
}
export const insideCrown = (kind: TreeKind, at: THREE.Vector3): boolean => outlineAt(kind, at) <= 1;

/** Grows one tree: its limbs, each after the one it grows from. `growTree(kind, seed)` is always the same tree. */
export function growTree(kind: TreeKind, seed: number): Limb[] {
  const random = seeded(seed);
  return kind === 'round' ? growLeafy(random) : kind === 'pine' ? growPine(random) : growPalm(random);
}

/** Some direction at right angles to this one. */
export function aside(ahead: THREE.Vector3): THREE.Vector3 {
  return new THREE.Vector3(0.31, 0.17, 0.93).cross(ahead).normalize();
}

function growLeafy(random: () => number): Limb[] {
  const { trunk, split, long, thick, turn, onward, low, high, from, fromTrunk, up, wobble } = LEAFY;
  const vary = () => 1 + (random() * 2 - 1) * wobble;
  const limbs: Limb[] = [{
    level: 0, parent: -1, at: 0, thick: trunk.thick, flex: [0, 0], top: UP,
    curve: [new THREE.Vector3(), new THREE.Vector3(0, trunk.long / 2, 0), new THREE.Vector3(0, trunk.long, 0)],
  }];
  const middle = new THREE.Vector3(0, CROWN_MIDDLE, 0);
  const fork = (parent: number, level: number) => {
    const stem = limbs[parent]!;
    const count = split[level - 1]!;
    const start = random() * Math.PI * 2;
    for (let k = 0; k < count; k++) {
      const first = level === 1 ? fromTrunk : from;
      const at = first + ((1 - first) * k) / (count - 1);
      const last = k === count - 1;
      const foot = spotOn(stem, at);
      const ahead = headingOn(stem, at);
      // Each one goes off a golden turn round from the one before, so they don't grow over each other.
      const side = aside(ahead).applyAxisAngle(ahead, start + k * GOLDEN + (random() - 0.5) * wobble * 2);
      const way = ahead.clone().applyAxisAngle(side, turn * (last ? onward : level === 1 ? low + (high - low) * at : 1) * vary()).addScaledVector(UP, up).normalize();
      let reach = longOf(stem) * long * (1 - random() * wobble);
      // Near the crown's edge it bends back in, and stops short if that's not enough.
      for (let tries = 0; tries < 16 && !insideCrown('round', foot.clone().addScaledVector(way, reach * 1.08)); tries++) {
        if (tries < 3) way.lerp(middle.clone().sub(foot).normalize(), 0.16).normalize();
        reach *= 0.88;
      }
      const start0 = Math.min(stem.thick[0] * thick, thickOn(stem, at) * 0.96);
      const flex = flexOn(stem, at);
      limbs.push({
        level, parent, at, thick: [start0, start0 * thick], flex: [flex, flex + 0.1 + level * 0.07], top: UP,
        curve: [foot, foot.clone().addScaledVector(ahead.clone().multiplyScalar(0.4).add(way).normalize(), reach * 0.5), foot.clone().addScaledVector(way, reach)],
      });
      if (level < split.length) fork(limbs.length - 1, level + 1);
    }
  };
  fork(0, 1);
  return limbs;
}

/** How long what grows from this far along a pine's stem is, as a share of the stem. */
export const pineShare = (t: number): number => PINE.long * (1 - t) ** PINE.taper;

function growPine(random: () => number): Limb[] {
  const { trunk, rings, round, thick, from, to, clear, closer, hang, rise, lean, wobble } = PINE;
  const vary = () => 1 + (random() * 2 - 1) * wobble;
  const limbs: Limb[] = [{
    level: 0, parent: -1, at: 0, thick: trunk.thick, flex: [0, 0.35], top: UP,
    curve: [new THREE.Vector3(), new THREE.Vector3(0, trunk.long / 2, 0), new THREE.Vector3(0, trunk.long, 0)],
  }];
  const ring = (parent: number, level: number) => {
    const stem = limbs[parent]!;
    const long = longOf(stem);
    const count = rings[level - 1]!;
    const start = random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const middle = Math.max(0, Math.min(1, (i + (level === 1 ? 0.35 * (random() - 0.5) : 0)) / (count - 1)));
      for (let k = 0; k < round[level - 1]!; k++) {
        const at = Math.min(to, Math.max(from * 0.95, from + (to - from) * (1 - (1 - middle) ** closer) + (random() - 0.5) * (level === 1 ? 0.03 : 0.06)));
        const foot = spotOn(stem, at);
        let way: THREE.Vector3;
        if (level === 1) {
          const angle = start + i * GOLDEN + ((k + (random() - 0.5) * wobble * 3) / round[0]) * Math.PI * 2;
          way = new THREE.Vector3(Math.sin(angle), hang + (rise - hang) * at ** 1.5 + (random() - 0.5) * 0.12, Math.cos(angle)).normalize();
        } else {
          const ahead = headingOn(stem, at);
          const side = ahead.clone().cross(stem.top).normalize().multiplyScalar(k === 0 ? 1 : -1);
          way = side.addScaledVector(ahead, lean * vary()).addScaledVector(stem.top, (-0.08 - random() * 0.4) * Math.min(1, Math.max(0, foot.y - 1.9))).normalize();
        }
        const reach = long * pineShare(at) * (level === 1 ? 1 - random() * wobble * 1.2 : 1.5 * vary());
        if (level === 1) way.setY(Math.max(way.y, (clear - foot.y) / reach)).normalize();
        const end = foot.clone().addScaledVector(way, reach);
        // A bough sags in the middle and turns up at its tip.
        const bend = foot.clone().addScaledVector(way, reach * 0.5).addScaledVector(UP, level === 1 ? -0.09 * reach : 0);
        const base = Math.min(stem.thick[0] * thick, thickOn(stem, at) * 0.7);
        const flex = flexOn(stem, at);
        const limb: Limb = { level, parent, at, thick: [base, base * 0.25], flex: [flex, flex + (level === 1 ? 0.3 : 0.4)], top: UP, curve: [foot, bend, end] };
        const ahead = headingOn(limb, 0.5);
        limb.top = ahead.clone().cross(new THREE.Vector3(ahead.z, 0, -ahead.x)).normalize();
        if (limb.top.y < 0) limb.top.negate();
        limbs.push(limb);
        if (level < rings.length) ring(limbs.length - 1, level + 1);
      }
    }
  };
  ring(0, 1);
  return limbs;
}

/** How long what grows from this far along a frond's rib is, as a share of the rib: longest a bit before its middle. */
export const frondShare = (t: number): number => PALM.share * (0.16 + 0.84 * Math.sin(Math.PI * (0.14 + t * 0.78)));

function growPalm(random: () => number): Limb[] {
  const { trunk, fronds, young, long, small, pairs, thick, droop, wobble } = PALM;
  const vary = () => 1 + (random() * 2 - 1) * wobble;
  const count = ([least, most]: readonly [number, number]) => least + Math.floor(random() * (most - least + 1));
  // It leans as it goes up. The trunk's own shape is in foliage.ts, the same for every palm.
  const limbs: Limb[] = [{ level: 0, parent: -1, at: 0, thick: trunk.thick, flex: [0, 0], top: UP, curve: [new THREE.Vector3(), new THREE.Vector3(PALM_HEART.x / 2, trunk.long / 2, 0), new THREE.Vector3(PALM_HEART.x, trunk.long, 0)] }];
  const frond = (turn: number, reach: number, rise: number) => {
    const pose = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationX(-rise));
    const put = (y: number, z: number) => new THREE.Vector3(0, y, z).applyMatrix4(pose).add(limbs[0]!.curve[2]);
    const size = reach / long;
    const rib: Limb = {
      level: 1, parent: 0, at: 1, flex: [0, 0.75], thick: [0.05 * size, 0.008], top: new THREE.Vector3(0, 1, 0.2).transformDirection(pose),
      curve: [put(0, 0), put(0, reach / 2), put(-droop * reach * reach / size, reach)],
    };
    const parent = limbs.push(rib) - 1;
    for (let k = 0; k < pairs; k++) {
      for (const s of [-1, 1]) {
        const at = 0.07 + ((k + (random() - 0.5) * 0.3) / (pairs - 1)) * 0.9;
        const t = Math.max(0.05, Math.min(0.99, at));
        const foot = spotOn(rib, t);
        const ahead = headingOn(rib, t);
        const side = ahead.clone().cross(rib.top).normalize().multiplyScalar(-s);
        const way = side.multiplyScalar(0.86 - t * 0.42).addScaledVector(ahead, 0.42 + t * 0.55).addScaledVector(UP, -0.24 - random() * 0.16).normalize();
        const far = reach * frondShare(t) * vary();
        const flex = flexOn(rib, t);
        limbs.push({
          level: 2, parent, at: t, flex: [flex, flex + 0.3], thick: [Math.min(rib.thick[0] * thick, thickOn(rib, t) * 0.9), 0.002], top: rib.top,
          curve: [foot, foot.clone().addScaledVector(way, far * 0.5).addScaledVector(UP, far * 0.05), foot.clone().addScaledVector(way, far)],
        });
      }
    }
  };
  const old = count(fronds);
  const start = random() * Math.PI * 2;
  for (let i = 0; i < old; i++) frond(start + ((i + (random() - 0.5) * 0.35) / old) * Math.PI * 2, long * (1 - random() * wobble * 1.4), 0.25 + (random() - 0.5) * 0.22);
  const fresh = count(young);
  for (let i = 0; i < fresh; i++) frond(start + 0.35 + ((i + (random() - 0.5) * 0.4) / fresh) * Math.PI * 2, long * small * vary(), 0.62 + random() * 0.22);
  return limbs;
}

/**
 * Which of the `VARIETIES` each tree is, so that no two next to each other are the same: the one whose
 * nearest is furthest off. `spots` are trees of one kind, and `others` ones that have theirs already.
 */
export function varietiesFor(spots: readonly { x: number; z: number }[], others: readonly { x: number; z: number; variety: number }[] = []): number[] {
  const out: number[] = [];
  for (const [i, { x, z }] of spots.entries()) {
    const nearest = new Array<number>(VARIETIES).fill(Infinity);
    const look = (o: { x: number; z: number }, variety: number) => {
      const away = (o.x - x) ** 2 + (o.z - z) ** 2;
      if (away < nearest[variety]!) nearest[variety] = away;
    };
    for (const o of others) look(o, o.variety);
    for (let k = 0; k < i; k++) look(spots[k]!, out[k]!);
    // Out on its own it could be any of them.
    const first = Math.abs(Math.floor(x * 7.3 + z * 3.1)) % VARIETIES;
    let best = first;
    for (let k = 1; k < VARIETIES; k++) {
      const v = (first + k) % VARIETIES;
      if (nearest[v]! > nearest[best]!) best = v;
    }
    out.push(best);
  }
  return out;
}
