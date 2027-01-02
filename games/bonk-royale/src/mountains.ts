/**
 * Neon's angular mountains (see buildNeon in arena.ts): folded like paper, with flat faces that
 * meet at sharp creases. They're hills like any other to everything that walks on them: `groundAt`
 * asks `foldAt` how high they are. world.ts draws exactly the same faces, so what you see is what
 * you stand on. Also where the town's roads run, as the mountains keep out of their way.
 */

/** One way out from a mountain's top: to its foot at (x, z) from the middle, over a shoulder `f` of the way there and `y` high. */
export interface Corner { x: number; z: number; f: number; y: number }
/** The shape of a mountain: its top is `h` high in the middle, and its corners go round it. None is further out than `r`. */
export interface Fold { x: number; z: number; r: number; h: number; corners: readonly Corner[] }

/** Change these to tune the mountains on the map: how many, how wide (the radius) and how steep their steepest face is. */
export const MOUNTAINS: { count: number; radius: [number, number]; steep: [number, number] } = { count: 7, radius: [34, 54], steep: [0.34, 0.42] };
/** The town reaches this far to each side of the middle of its main road, and this far along it from the middle of the map. */
export const TOWN = { wide: 46, long: 130 };
/** Half as wide as the main road, and as the ones across it. */
export const MAIN_ROAD = 8;
export const CROSS_ROAD = 5;
/** Where the roads across the town are along the main road, before each moves a little to one side. */
const CROSSINGS = [-104, -52, 0, 52, 104];
/** Mountains keep this far from the town and from roads. */
const ROOM = 5;

/** Where Neon's roads run. Along the main road is x, or z if `turned`. */
export interface Plan {
  turned: boolean;
  /** Where the roads across are along the main road, and whether each goes on out to the edge of the map. */
  crossings: { at: number; through: boolean }[];
}

export function planTown(random: () => number): Plan {
  const turned = random() < 0.5;
  // One road on each side of the middle goes all the way.
  const through = [random() < 0.5 ? 0 : 1, random() < 0.5 ? 3 : 4];
  return { turned, crossings: CROSSINGS.map((at, i) => ({ at: Math.round(at + (random() - 0.5) * 10), through: through.includes(i) })) };
}

/** Sines and cosines can differ in the last digit from browser to browser, so corners are rounded to this. */
const round = (n: number) => Math.round(n * 64) / 64;

/** A mountain's shape: ridges and folds by turns all round it, up to `r` out, as high as its steepest face allows. */
export function foldMountain(x: number, z: number, r: number, steep: number, random: () => number): Fold {
  const between = (min: number, max: number) => min + random() * (max - min);
  const count = random() < 0.5 ? 8 : 10;
  const turn = between(0, Math.PI * 2);
  const corners: Corner[] = [];
  for (let i = 0; i < count; i++) {
    const angle = turn + ((i + between(-0.16, 0.16)) / count) * Math.PI * 2;
    const ridge = i % 2 === 0;
    const out = r * (ridge ? between(0.86, 0.99) : between(0.7, 0.8));
    const f = round(between(0.38, 0.6));
    // A ridge's shoulder bulges, and a fold's sags.
    corners.push({ x: round(Math.sin(angle) * out), z: round(Math.cos(angle) * out), f, y: (1 - f) * (ridge ? between(1.02, 1.16) : between(0.82, 0.94)) });
  }
  const one: Fold = { x, z, r, h: 1, corners };
  let most = 0;
  for (const [p, q, s] of facesOf(one)) {
    // The slope of the plane through three corners.
    const [ax, ay, az, bx, by, bz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], s[0] - p[0], s[1] - p[1], s[2] - p[2]];
    const det = ax * bz - az * bx;
    const [gx, gz] = [(ay * bz - az * by) / det, (ax * by - ay * bx) / det];
    most = Math.max(most, Math.sqrt(gx * gx + gz * gz));
  }
  const h = round(steep / most);
  return { x, z, r, h, corners: corners.map((c) => ({ ...c, y: round(c.y * h) })) };
}

type Point = [x: number, y: number, z: number];
/** Every face, as three corners counterclockwise from above, in map coordinates: three for each slice round the middle. */
export function facesOf(m: Fold): [Point, Point, Point][] {
  const faces: [Point, Point, Point][] = [];
  const top: Point = [m.x, m.h, m.z];
  m.corners.forEach((a, i) => {
    const b = m.corners[(i + 1) % m.corners.length]!;
    const shoulder = (c: Corner): Point => [m.x + c.x * c.f, c.y, m.z + c.z * c.f];
    const foot = (c: Corner): Point => [m.x + c.x, 0, m.z + c.z];
    faces.push([top, shoulder(a), shoulder(b)], [shoulder(a), foot(b), shoulder(b)], [shoulder(a), foot(a), foot(b)]);
  });
  return faces;
}

/** How high a mountain is at (dx, dz) from its middle, and how much it rises there for each unit along x and along z. */
export function foldAt(m: Pick<Fold, 'h' | 'corners'>, dx: number, dz: number): [y: number, sx: number, sz: number] {
  const { corners, h } = m;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    // How far along each of the two ways out it is: between them if neither's below 0.
    const det = a.x * b.z - a.z * b.x;
    const s = (dx * b.z - dz * b.x) / det;
    const t = (a.x * dz - a.z * dx) / det;
    if (s < 0 || t < 0) continue;
    if (s + t >= 1) return [0, 0, 0];
    // The height is y + q·s + p·t on each face.
    let [y, q, p] = [h, 0, 0];
    if (s / a.f + t / b.f <= 1) [q, p] = [(a.y - h) / a.f, (b.y - h) / b.f];
    else if (s / a.f + t <= 1) {
      y = b.y / (1 - b.f);
      [q, p] = [(a.y - y) / a.f, -y];
    } else {
      y = a.y / (1 - a.f);
      [q, p] = [-y, -y];
    }
    return [Math.max(0, y + q * s + p * t), (q * b.z - p * a.z) / det, (p * a.x - q * b.x) / det];
  }
  return [0, 0, 0];
}

/** The mountains on the map: clear of the town, the roads, each other, and the edge, which is `edge` from the middle. */
export function placeMountains(plan: Plan, random: () => number, edge: number): Fold[] {
  const between = (min: number, max: number) => min + random() * (max - min);
  const mountains: Fold[] = [];
  for (let i = 0; i < 4000 && mountains.length < MOUNTAINS.count; i++) {
    // Smaller ones once it gets crowded.
    const r = between(MOUNTAINS.radius[0], MOUNTAINS.radius[1] - Math.min(1, i / 2000) * 12);
    const steep = between(...MOUNTAINS.steep);
    const side = mountains.filter((m) => (plan.turned ? m.x : m.z) > 0).length * 2 > mountains.length ? -1 : 1;
    const along = between(-edge + r, edge - r);
    const across = side * between(TOWN.wide + ROOM + r, edge - r);
    if (plan.crossings.some((c) => c.through && Math.abs(c.at - along) < r + CROSS_ROAD + ROOM)) continue;
    const [x, z] = plan.turned ? [across, along] : [along, across];
    if (mountains.some((m) => (m.x - x) * (m.x - x) + (m.z - z) * (m.z - z) < (m.r + r) * (m.r + r))) continue;
    mountains.push(foldMountain(round(x), round(z), r, steep, random));
  }
  return mountains;
}
