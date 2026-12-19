/**
 * The course: 9 holes, written as data, so more courses can be added later.
 *
 * Units are about a metre. +z runs from the tee towards the cup (mostly), +x is to the right
 * looking from the tee, and y is up. A direction's `yaw` is the angle from +z towards +x, so it
 * points along (sin yaw, cos yaw).
 *
 * - **Pads** are the floor: rectangles, flat or sloped, and one that seesaws. Where there is no
 *   pad there's nothing, so a ball falls (into the void, or into water or lava below).
 * - **Walls** are the low rails a ball bounces off: open lines, or closed loops.
 * - **Hazards** are water or lava. Water and lava pools lie below the floor (`y`), so a ball
 *   falls in; lava streams lie on the floor (no `y`) and can slide from side to side.
 * - **Movers** are the obstacles that move, on the server's clock (see obstacles.ts).
 * - **Path** is the way round, from the tee to the cup, for the bots and the flyover camera.
 */

export type Pt = [number, number];

export interface Tilt {
  /** It seesaws round the line x = this. */
  x: number;
  /** The most it rises per unit of x, at the top of each swing. */
  amp: number;
  /** Seconds for a whole swing, there and back. */
  period: number;
}

export interface Pad {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Height at (x0, z0). */
  y: number;
  /** Rise per unit of x and of z. */
  sx?: number;
  sz?: number;
  tilt?: Tilt;
  /** Only how it looks. */
  look?: 'green' | 'fairway' | 'rock' | 'wood' | 'metal';
}

export interface Wall {
  pts: Pt[];
  /** Joins the last point back to the first. */
  closed?: boolean;
}

export interface Hazard {
  kind: 'water' | 'lava';
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** A pool's surface, below the floor. Left out for a stream on the floor. */
  y?: number;
  /** Slides from side to side by up to `dx`, over `period` seconds. */
  sway?: { dx: number; period: number };
}

export type Mover =
  /** A windmill over a tunnel through its base. Its blades shut the tunnel and swat balls back. */
  | { kind: 'windmill'; x: number; z: number; y: number; width: number; period: number }
  /** A kraken arm that rises from the water next to one of `spots` and slams down on it. */
  | { kind: 'kraken'; spots: Pt[]; every: number; radius: number }
  /** A cannon: roll into its barrel and it fires you, at wherever its sweeping aim points. */
  | { kind: 'cannon'; x: number; z: number; yaw: number; sweep: number; period: number; speed: number; lift: number }
  /** A belt carrying balls at (vx, vz). */
  | { kind: 'conveyor'; x0: number; z0: number; x1: number; z1: number; vx: number; vz: number }
  /** A spinning disc, with a bar across it, turning `spin` radians a second. */
  | { kind: 'turntable'; x: number; z: number; r: number; spin: number }
  /** A springy post that fires balls away at `kick`. */
  | { kind: 'bumper'; x: number; z: number; r: number; kick: number }
  /** A flipper on a pivot that flicks from `rest` to `up` (yaws) every `every` seconds. */
  | { kind: 'flipper'; x: number; z: number; len: number; rest: number; up: number; every: number; offset: number }
  /** A bumper crab walking back and forth between a and b. */
  | { kind: 'crab'; a: Pt; b: Pt; period: number; offset: number; r: number }
  /** A loop-de-loop at (x, z) along +z. Slower than `minSpeed` and you roll back. */
  | { kind: 'loop'; x: number; z: number; r: number; width: number; minSpeed: number }
  /** A jump pad that throws balls up and on along +z. */
  | { kind: 'jump'; x0: number; z0: number; x1: number; z1: number; lift: number; push: number };

export interface Cup {
  x: number;
  z: number;
  /** Erupts every `every` seconds for `lasts`, popping balls out. */
  erupt?: { every: number; lasts: number; radius: number };
}

/** A point on the way round. */
export interface Waypoint {
  x: number;
  z: number;
  /** A gate: shoot through it at least this fast (a loop, a windmill, a cannon). Bots never skip one. */
  through?: number;
  /** Which mover (index in `movers`) to time the shot for, when a bot is careful. */
  wait?: number;
}

export interface Hole {
  name: string;
  par: number;
  tee: { x: number; z: number; yaw: number };
  cup: Cup;
  pads: Pad[];
  walls: Wall[];
  hazards: Hazard[];
  movers: Mover[];
  /** Power-up boxes. */
  boxes: Pt[];
  path: Waypoint[];
  /** Water all around, at this height, just for looks: falling in still counts as the void. */
  sea?: number;
  /** The setting, for the scenery. */
  scene: 'beach' | 'cove' | 'volcano';
}

const pad = (x0: number, z0: number, x1: number, z1: number, y = 0, more: Partial<Pad> = {}): Pad =>
  ({ x0, z0, x1, z1, y, ...more });
const loop = (...pts: Pt[]): Wall => ({ pts, closed: true });
const fence = (...pts: Pt[]): Wall => ({ pts });

export const HOLES: Hole[] = [
  {
    name: 'Warm-Up Lagoon',
    par: 2,
    scene: 'beach',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 20, z: 17.5 },
    pads: [pad(-3.5, -3, 3.5, 21), pad(3.5, 14, 24, 21)],
    walls: [loop([-3.5, -3], [3.5, -3], [3.5, 14], [24, 14], [24, 21], [-3.5, 21])],
    hazards: [],
    movers: [
      { kind: 'crab', a: [-2.6, 8], b: [2.6, 8], period: 5, offset: 0, r: 0.6 },
      { kind: 'crab', a: [12, 14.9], b: [12, 20.1], period: 4.4, offset: 1.5, r: 0.6 },
    ],
    boxes: [[7, 17.5]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 17.5 }, { x: 20, z: 17.5 }],
    sea: -1.2,
  },
  {
    name: 'The Windmill of Doom',
    par: 3,
    scene: 'beach',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 0, z: 30 },
    pads: [
      pad(-3.5, -3, 3.5, 8),
      pad(-3.5, 8, 3.5, 16, 0, { sz: 0.25 }),
      pad(-3.5, 16, 3.5, 35, 2),
    ],
    walls: [
      loop([-3.5, -3], [3.5, -3], [3.5, 35], [-3.5, 35]),
      // The windmill's base, with a tunnel through the middle.
      fence([-3.5, 20.5], [-1.2, 20.5], [-1.2, 23.5], [-3.5, 23.5]),
      fence([3.5, 20.5], [1.2, 20.5], [1.2, 23.5], [3.5, 23.5]),
    ],
    hazards: [],
    movers: [{ kind: 'windmill', x: 0, z: 22, y: 2, width: 2.4, period: 6 }],
    boxes: [[2, 4]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 18.5 }, { x: 0, z: 22, through: 7, wait: 0 }, { x: 0, z: 30 }],
    sea: -1.2,
  },
  {
    name: 'Kraken Cove',
    par: 3,
    scene: 'cove',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 2, z: 42 },
    pads: [pad(-4, -3, 4, 6), pad(-2.5, 6, 2.5, 36), pad(-5, 36, 5, 47)],
    walls: [
      fence([-2.5, 6], [-4, 6], [-4, -3], [4, -3], [4, 6], [2.5, 6]),
      // The causeway's rails, with gaps where the water laps over.
      fence([-2.5, 6], [-2.5, 15]), fence([-2.5, 19], [-2.5, 28]), fence([-2.5, 32], [-2.5, 36]),
      fence([2.5, 6], [2.5, 11]), fence([2.5, 15], [2.5, 24]), fence([2.5, 28], [2.5, 36]),
      fence([-2.5, 36], [-5, 36], [-5, 47], [5, 47], [5, 36], [2.5, 36]),
    ],
    hazards: [{ kind: 'water', x0: -40, z0: -20, x1: 40, z1: 70, y: -1.2 }],
    movers: [{ kind: 'kraken', spots: [[0, 13], [0, 21], [0, 29], [-1, 40]], every: 3.5, radius: 2.4 }],
    boxes: [[-3, 44]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 34 }, { x: 2, z: 42 }],
  },
  {
    name: 'The Tilt-a-Green',
    par: 3,
    scene: 'beach',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 5, z: 28 },
    pads: [
      pad(-3.5, -3, 3.5, 16),
      pad(-8, 16, 8, 34, 0, { tilt: { x: 0, amp: 0.15, period: 7 }, look: 'green' }),
    ],
    walls: [
      fence([-3.5, 16], [-3.5, -3], [3.5, -3], [3.5, 16]),
      fence([-3.5, 16], [-8, 16], [-8, 34], [8, 34], [8, 16], [3.5, 16]),
    ],
    hazards: [],
    movers: [],
    boxes: [[-5, 24]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 19 }, { x: 5, z: 28 }],
    sea: -1.2,
  },
  {
    name: 'Cannon Alley',
    par: 4,
    scene: 'cove',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 0, z: 34 },
    pads: [pad(-4, -3, 10, 10), pad(6, 10, 10, 26), pad(-6, 26, 10, 40)],
    walls: [
      // Round the outside: the tee, the long way round on the right, and the green.
      fence([-4, 10], [-4, -3], [10, -3], [10, 40], [-6, 40], [-6, 26]),
      // The long way round's inside edge, so it's safe.
      fence([6, 10], [6, 26]),
      // The cannon's carriage, either side of its mouth.
      fence([-1.4, 10], [-1.4, 7.6]), fence([1.4, 10], [1.4, 7.6]),
    ],
    hazards: [],
    movers: [{ kind: 'cannon', x: 0, z: 8.6, yaw: 0, sweep: 0.6, period: 5, speed: 19, lift: 9 }],
    boxes: [[8, 18]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 8.6, through: 1, wait: 0 }, { x: 0, z: 30 }, { x: 0, z: 34 }],
    sea: -6,
  },
  {
    name: 'Conveyor Chaos',
    par: 3,
    scene: 'beach',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 0, z: 33 },
    pads: [pad(-8, -3, 8, 36, 0, { look: 'fairway' })],
    walls: [loop([-8, -3], [8, -3], [8, 36], [-8, 36])],
    hazards: [],
    movers: [
      { kind: 'conveyor', x0: -8, z0: 8, x1: 8, z1: 13, vx: 5, vz: 0 },
      { kind: 'conveyor', x0: -8, z0: 16, x1: 8, z1: 21, vx: -5, vz: 0 },
      { kind: 'turntable', x: 0, z: 27, r: 3.5, spin: 1.4 },
    ],
    boxes: [[-6, 25]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 23 }, { x: 0, z: 33 }],
    sea: -1.2,
  },
  {
    name: 'Pinball Palace',
    par: 4,
    scene: 'beach',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 0, z: 44 },
    pads: [pad(-9, -3, 9, 48, 0, { look: 'metal' })],
    walls: [loop([-9, -3], [9, -3], [9, 48], [-9, 48])],
    hazards: [],
    movers: [
      { kind: 'bumper', x: -3.5, z: 12, r: 1.1, kick: 13 },
      { kind: 'bumper', x: 3.5, z: 12, r: 1.1, kick: 13 },
      { kind: 'bumper', x: 0, z: 20, r: 1.3, kick: 14 },
      { kind: 'bumper', x: -3, z: 27, r: 1.1, kick: 13 },
      { kind: 'bumper', x: 3.5, z: 27, r: 1.1, kick: 13 },
      { kind: 'flipper', x: -5.5, z: 38, len: 3.2, rest: 2.0, up: 0.9, every: 2.5, offset: 0 },
      { kind: 'flipper', x: 5.5, z: 38, len: 3.2, rest: -2.0, up: -0.9, every: 2.5, offset: 1.25 },
    ],
    boxes: [[6.5, 20]],
    path: [{ x: 0, z: 0 }, { x: -6.5, z: 16 }, { x: -6.5, z: 32 }, { x: 0, z: 35 }, { x: 0, z: 44 }],
    sea: -1.2,
  },
  {
    name: 'Loop-de-Loop',
    par: 3,
    scene: 'beach',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 0, z: 35 },
    pads: [pad(-3.5, -3, 3.5, 40)],
    walls: [
      loop([-3.5, -3], [3.5, -3], [3.5, 40], [-3.5, 40]),
      // A funnel into the loop and out of it.
      fence([-3.5, 12], [-1.2, 15], [-1.2, 21.5], [-3.5, 24]),
      fence([3.5, 12], [1.2, 15], [1.2, 21.5], [3.5, 24]),
    ],
    hazards: [],
    movers: [{ kind: 'loop', x: 0, z: 18, r: 2.4, width: 2.4, minSpeed: 9 }],
    boxes: [[-2, 6]],
    path: [{ x: 0, z: 0 }, { x: 0, z: 18, through: 12 }, { x: 0, z: 35 }],
    sea: -1.2,
  },
  {
    name: 'The Volcano',
    par: 5,
    scene: 'volcano',
    tee: { x: 0, z: 0, yaw: 0 },
    cup: { x: 0, z: 58, erupt: { every: 7, lasts: 2, radius: 3.2 } },
    pads: [
      pad(-6, -3, 6, 10, 0, { look: 'rock' }),
      pad(-6, 10, 6, 40, 0, { sz: 0.1, look: 'rock' }),
      pad(-6, 40, 6, 50, 3, { look: 'rock' }),
      pad(-6, 50, 6, 64, 5.5, { look: 'rock' }),
    ],
    walls: [
      loop([-6, -3], [6, -3], [6, 64], [-6, 64]),
      // The crater's rim, open towards the tee.
      fence([-1.5, 54.3], [-3.0, 55.0], [-3.9, 56.5], [-3.9, 59.5], [-3.0, 61.0], [-1.5, 61.8], [1.5, 61.8],
        [3.0, 61.0], [3.9, 59.5], [3.9, 56.5], [3.0, 55.0], [1.5, 54.3]),
    ],
    hazards: [{ kind: 'lava', x0: -0.5, z0: 14, x1: 2.5, z1: 36, sway: { dx: 2.5, period: 6 } }],
    movers: [{ kind: 'jump', x0: -2, z0: 45, x1: 2, z1: 48, lift: 11, push: 7 }],
    boxes: [[4.5, 44]],
    path: [
      { x: 0, z: 0 }, { x: -4.5, z: 11 }, { x: -4.5, z: 40 }, { x: 0, z: 46.5, through: 2 },
      { x: 0, z: 52 }, { x: 0, z: 54.6 }, { x: 0, z: 58, wait: -1 },
    ],
  },
];
