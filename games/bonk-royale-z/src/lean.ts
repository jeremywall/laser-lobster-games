/**
 * Leaning on a hillside: how crates, logs, rocks and everything else that stands on the ground lie along
 * it, and where that puts them for shots, feet and anyone walking into them.
 *
 * Something leaning is tipped the shortest way from upright, about the middle of its foot, which stays
 * where it would be on flat ground. The server and every browser work it out for themselves, so boxes only
 * use sums and square roots, which come out the same everywhere (see hills.ts).
 */

/** Which way is up for something: straight up is [0, 1, 0]. Always 1 long. */
export type Up = readonly [x: number, y: number, z: number];
export const UPRIGHT: Up = [0, 1, 0];

/** How something stands on the ground: how high the middle of its foot is, and which way is up for it. */
export interface Rest { y: number; up: Up }

/** How far apart the ground's looked at under something. */
const LOOK = 0.3;
/** On a slope everything's pressed this much into the ground, so its edges never show a sliver of light. */
const PRESSED = 0.02;
/** About half as far apart as the corners of the ground's mesh are (see world.ts). */
export const MESH = 1.1;

/**
 * How far below where it really is the ground could be drawn at (x, z): its mesh runs straight between its corners, so it cuts
 * off the top of a crest. Whatever stands there goes down that much further, so no gap shows at any quality level.
 */
export function crestAt(ground: (x: number, z: number) => number, x: number, z: number): number {
  const here = ground(x, z);
  let cut = 0;
  for (const [dx, dz] of [[MESH, 0], [0, MESH], [MESH, MESH], [MESH, -MESH]] as const) cut = Math.max(cut, here - (ground(x + dx, z + dz) + ground(x - dx, z - dz)) / 2);
  return cut;
}

/** Which way is up on a slope that rises this much for each unit along x and z. */
export function upOf(alongX: number, alongZ: number): Up {
  const long = Math.sqrt(alongX * alongX + 1 + alongZ * alongZ);
  return [-alongX / long, 1 / long, -alongZ / long];
}

/** Where the x, y and z of something standing with this way up point: its columns as a turn. */
export function axesOf([a, b, c]: Up): [Up, Up, Up] {
  const k = 1 / (1 + b);
  return [[1 - a * a * k, -a, -a * c * k], [a, b, c], [-a * c * k, -c, 1 - c * c * k]];
}

/** What else there is to know about a foot: how it's turned, whether it's round, with no corners to reach the ground, and how far under the ground it goes anyway. */
export interface Footing { yaw?: number; round?: boolean; roots?: number }

/**
 * How something `wide` by `deep` lies on the ground with the middle of its foot at (x, z). It leans as the
 * ground under it does on the whole, and goes down until no part of its foot is off the ground. So where the ground bends
 * under it, it sinks in a little, as much on one side as on the other.
 */
export function restOn(ground: (x: number, z: number) => number, x: number, z: number, wide: number, deep: number, { yaw = 0, round = false, roots = 0 }: Footing = {}): Rest {
  const [sin, cos] = yaw === 0 ? [0, 1] : [Math.sin(yaw), Math.cos(yaw)];
  const [nu, nw] = [Math.max(2, Math.ceil(wide / LOOK)), Math.max(2, Math.ceil(deep / LOOK))];
  const foot: [number, number][] = [];
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nw; k++) {
    const [u, w] = [(i / nu - 0.5) * wide, (k / nw - 0.5) * deep];
    if (round && (u * u) / (wide * wide) + (w * w) / (deep * deep) > 0.2501) continue;
    foot.push([u * cos + w * sin, w * cos - u * sin]);
  }
  // The plane that fits the ground best.
  let [xx, zz, xz, xh, zh] = [0, 0, 0, 0, 0];
  const middle = ground(x, z);
  for (const [px, pz] of foot) {
    const h = ground(x + px, z + pz) - middle;
    xx += px * px;
    zz += pz * pz;
    xz += px * pz;
    xh += px * h;
    zh += pz * h;
  }
  const size = xx * zz - xz * xz;
  const [alongX, alongZ] = [(xh * zz - zh * xz) / size, (zh * xx - xh * xz) / size];
  if (alongX === 0 && alongZ === 0) {
    let low = middle;
    for (const [px, pz] of foot) low = Math.min(low, ground(x + px, z + pz));
    return { y: low, up: UPRIGHT };
  }
  const up = upOf(alongX, alongZ);
  const [ax, , az] = axesOf(up);
  let y = Infinity;
  for (const [u, w] of foot) y = Math.min(y, ground(x + ax[0] * u + az[0] * w, z + ax[2] * u + az[2] * w) - ax[1] * u - az[1] * w);
  let crest = 0;
  for (const u of [-0.5, 0, 0.5]) for (const w of [-0.5, 0, 0.5]) {
    const [across, along] = [u * wide, w * deep];
    crest = Math.max(crest, crestAt(ground, x + across * cos + along * sin, z + along * cos - across * sin));
  }
  return { y: y - Math.max(0, crest + PRESSED - roots), up };
}

/**
 * How low the foot of something round that stays upright goes, like a tree's trunk `radius` wide at (x, z): the lowest ground
 * round it, so there's no gap on its downhill side.
 */
export function footOn(ground: (x: number, z: number) => number, x: number, z: number, radius: number): number {
  let low = ground(x, z);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [DIAGONAL, DIAGONAL], [-DIAGONAL, DIAGONAL], [DIAGONAL, -DIAGONAL], [-DIAGONAL, -DIAGONAL]] as const) low = Math.min(low, ground(x + dx * radius, z + dz * radius));
  return low - crestAt(ground, x, z);
}
const DIAGONAL = Math.SQRT1_2;

/** A solid box that leans: the middle of its foot, half its width and depth, how tall it is, which way its sides point, and how far it reaches. */
export interface Lean {
  x: number; y: number; z: number;
  wide: number; deep: number; tall: number;
  ax: Up; up: Up; az: Up;
  x0: number; x1: number; z0: number; z1: number;
  /** As high as any of it gets. */
  top: number;
}

/** A corner of it: each of `u`, `v` and `w` is how far along its own sides, from the middle of its foot. */
const spotOn = (l: Lean, u: number, v: number, w: number): [number, number, number] => [
  l.x + l.ax[0] * u + l.up[0] * v + l.az[0] * w, l.y + l.ax[1] * u + l.up[1] * v + l.az[1] * w, l.z + l.ax[2] * u + l.up[2] * v + l.az[2] * w,
];
const cornersOf = (l: Lean) => [0, l.tall].flatMap((v) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => spotOn(l, u! * l.wide, v, w! * l.deep)));

export function leanBox(x: number, z: number, { y, up }: Rest, wide: number, deep: number, tall: number): Lean {
  const [ax, , az] = axesOf(up);
  const l: Lean = { x, y, z, wide: wide / 2, deep: deep / 2, tall, ax, up, az, x0: 0, x1: 0, z0: 0, z1: 0, top: 0 };
  const corners = cornersOf(l);
  const [xs, ys, zs] = [0, 1, 2].map((k) => corners.map((c) => c[k]!)) as [number[], number[], number[]];
  return { ...l, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), top: Math.max(...ys) };
}

/** Where (x, y, z) is for something leaning: how far along each of its own sides from the middle of its foot. */
export const withinOf = (at: { x: number; y: number; z: number }, [ax, up, az]: readonly [Up, Up, Up], x: number, y: number, z: number): [number, number, number] => {
  const [dx, dy, dz] = [x - at.x, y - at.y, z - at.z];
  return [dx * ax[0] + dy * ax[1] + dz * ax[2], dx * up[0] + dy * up[1] + dz * up[2], dx * az[0] + dy * az[1] + dz * az[2]];
};

/** How high something is where there's none of it: lower than anything, even the bottom of a valley. */
export const NOWHERE = -Infinity;

/** How high its top is at (x, z), or `NOWHERE` if that's off it. With `edge`, off it is as high as it is at the nearest place on it. */
export function leanTop(l: Lean, x: number, z: number, edge = false): number {
  const { up, ax, az } = l;
  const [mx, my, mz] = [l.x + up[0] * l.tall, l.y + up[1] * l.tall, l.z + up[2] * l.tall];
  const dy = -((x - mx) * up[0] + (z - mz) * up[2]) / up[1];
  const u = (x - mx) * ax[0] + dy * ax[1] + (z - mz) * ax[2];
  const w = (x - mx) * az[0] + dy * az[1] + (z - mz) * az[2];
  if (Math.abs(u) < l.wide && Math.abs(w) < l.deep) return my + dy;
  if (!edge) return NOWHERE;
  return my + ax[1] * Math.min(l.wide, Math.max(-l.wide, u)) + az[1] * Math.min(l.deep, Math.max(-l.deep, w));
}

/** How far a ray goes before it hits it, or `max` if it doesn't. Starting inside (pressed up against it) doesn't stop every shot. */
export function leanHit(l: Lean, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  const axes = [l.ax, l.up, l.az] as const;
  const o = withinOf(l, axes, ox, oy, oz);
  let [from, to, inside] = [0, max, true];
  for (const [i, min, far] of [[0, -l.wide, l.wide], [1, 0, l.tall], [2, -l.deep, l.deep]] as const) {
    const [at, way] = [o[i]!, dx * axes[i]![0] + dy * axes[i]![1] + dz * axes[i]![2]];
    if (at <= min || at >= far) inside = false;
    if (Math.abs(way) < 1e-9) {
      if (at < min || at > far) return max;
      continue;
    }
    const [t0, t1] = [(min - at) / way, (far - at) / way];
    from = Math.max(from, Math.min(t0, t1));
    to = Math.min(to, Math.max(t0, t1));
  }
  return from <= to && !inside ? from : max;
}

/** Which two of `cornersOf` each of its edges joins. */
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/** The outline, seen from above, of the part of it between these two heights, going round one way. Empty if there's none. */
function outlineOf(l: Lean, low: number, high: number): [number, number][] {
  const corners = cornersOf(l);
  const spots: [number, number][] = corners.filter(([, y]) => y >= low && y <= high).map(([x, , z]) => [x, z]);
  for (const [i, k] of EDGES) {
    const [a, b] = [corners[i]!, corners[k]!];
    for (const y of [low, high]) {
      if ((a[1] < y) === (b[1] < y)) continue;
      const t = (y - a[1]) / (b[1] - a[1]);
      spots.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  spots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const p of list) {
      for (;;) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if (!a || !b || (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(spots), ...half(spots.reverse())];
}

/**
 * Keeps something round out of it: where the middle of something `radius` wide at (x, z), with its foot at `y` and `tall` high, has
 * to go so they don't touch. Null if they don't. Only the part of it beside them counts, so you can walk right up to the side that leans away.
 */
export function leanOut(l: Lean, x: number, y: number, z: number, radius: number, tall: number): [number, number] | null {
  const outline = outlineOf(l, y, y + tall);
  if (outline.length < 3) return null;
  let [best, nx, nz, ex, ez, inside] = [Infinity, 0, 0, 0, 0, true];
  for (let i = 0; i < outline.length; i++) {
    const [a, b] = [outline[i]!, outline[(i + 1) % outline.length]!];
    const [sx, sz] = [b[0] - a[0], b[1] - a[1]];
    const long = sx * sx + sz * sz;
    if (long < 1e-12) continue;
    if (sx * (z - a[1]) - sz * (x - a[0]) < 0) inside = false;
    const t = Math.min(1, Math.max(0, ((x - a[0]) * sx + (z - a[1]) * sz) / long));
    const [px, pz] = [a[0] + sx * t, a[1] + sz * t];
    const far = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (far >= best) continue;
    const root = Math.sqrt(long);
    [best, nx, nz, ex, ez] = [far, px, pz, sz / root, -sx / root];
  }
  const far = Math.sqrt(best);
  // Right inside (or right on its edge): leave by the closest side.
  if (inside || far < 1e-9) return [nx + ex * radius, nz + ez * radius];
  return far < radius ? [nx + ((x - nx) / far) * radius, nz + ((z - nz) / far) * radius] : null;
}

/** Something long that follows the ground: which way it goes, how high its foot is at even steps along it, and how tall it is. Its sides and its posts are upright. */
export interface Run { alongX: boolean; feet: readonly number[]; tall: number }
type Footprint = { x0: number; x1: number; z0: number; z1: number };

/** How far apart those steps are, at most, unless it says. */
const RUN_STEP = 2.5;

/**
 * How something long follows the ground, or null if that's level. At each step its foot is as low as the lowest ground across it, and
 * then lower if the ground dips between two steps, so there's never a gap under it.
 */
export function runOn(ground: (x: number, z: number) => number, { x0, x1, z0, z1 }: Footprint, tall: number, step = RUN_STEP): Run | null {
  const alongX = x1 - x0 > z1 - z0;
  const [from, long, side, wide] = alongX ? [x0, x1 - x0, z0, z1 - z0] : [z0, z1 - z0, x0, x1 - x0];
  const at = (along: number, across: number) => (alongX ? ground(along, across) : ground(across, along));
  const [n, across] = [Math.ceil(long / step), Math.max(2, Math.ceil(wide / LOOK))];
  const each = Math.ceil(long / n / LOOK);
  /** The lowest ground across it, each look along it. */
  const low: number[] = [];
  let level = true;
  const first = at(from, side);
  for (let i = 0; i <= n * each; i++) {
    let least = Infinity;
    for (let k = 0; k <= across; k++) {
      const y = at(from + (long * i) / (n * each), side + (wide * k) / across);
      if (y !== first) level = false;
      least = Math.min(least, y);
    }
    low.push(least);
  }
  if (level) return null;
  const feet = Array.from({ length: n + 1 }, (_, i) => low[i * each]!);
  /** How far each step's two ends have to go down for what's between them. */
  const dips = Array.from({ length: n }, (_, i) => {
    let dip = 0;
    for (let k = 1; k < each; k++) dip = Math.max(dip, feet[i]! + ((feet[i + 1]! - feet[i]!) * k) / each - low[i * each + k]!);
    return dip;
  });
  return {
    alongX, tall,
    feet: feet.map((y, i) => {
      const along = from + (long * i) / n;
      const crest = alongX ? crestAt(ground, along, side + wide / 2) : crestAt(ground, side + wide / 2, along);
      return y - Math.max(dips[i - 1] ?? 0, dips[i] ?? 0) - crest - PRESSED;
    }),
  };
}

/** How high its foot is at (x, z), or at the nearest place along it. */
export function runFoot(b: Footprint, { alongX, feet }: Run, x: number, z: number): number {
  const n = feet.length - 1;
  const t = Math.min(n, Math.max(0, (alongX ? (x - b.x0) / (b.x1 - b.x0) : (z - b.z0) / (b.z1 - b.z0)) * n));
  const i = Math.min(n - 1, Math.floor(t));
  return feet[i]! + (feet[i + 1]! - feet[i]!) * (t - i);
}

/** How far a ray goes before it hits it, or `max` if it doesn't. As with `leanHit`, starting inside doesn't stop every shot. */
export function runHit(b: Footprint, run: Run, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  const { alongX, feet, tall } = run;
  if (ox > b.x0 && ox < b.x1 && oz > b.z0 && oz < b.z1) {
    const over = oy - runFoot(b, run, ox, oz);
    if (over > 0 && over < tall) return max;
  }
  const n = feet.length - 1;
  const [start, long] = alongX ? [b.x0, b.x1 - b.x0] : [b.z0, b.z1 - b.z0];
  const [o, d] = alongX ? [ox, dx] : [oz, dz];
  let best = max;
  for (let i = 0; i < n; i++) {
    const u0 = start + (long * i) / n;
    const rise = ((feet[i + 1]! - feet[i]!) * n) / long;
    let [from, to] = [0, best];
    // Across it, along it, and up from its foot, which a ray gets further from or closer to as the ground rises.
    for (const [at, way, min, most] of [
      alongX ? [oz, dz, b.z0, b.z1] : [ox, dx, b.x0, b.x1], [o, d, u0, u0 + long / n], [oy - feet[i]! - rise * (o - u0), dy - rise * d, 0, tall],
    ] as const) {
      if (Math.abs(way) < 1e-9) {
        if (at < min || at > most) to = -1;
        continue;
      }
      const [t0, t1] = [(min - at) / way, (most - at) / way];
      from = Math.max(from, Math.min(t0, t1));
      to = Math.min(to, Math.max(t0, t1));
    }
    if (from <= to) best = Math.min(best, from);
  }
  return best;
}
