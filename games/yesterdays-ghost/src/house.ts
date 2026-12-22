import type { Thing } from './things.ts';
import { DOOR_REACH, PLAYER_RADIUS } from './tuning.ts';

/**
 * How a haunted mansion works: its walls, doorways, vault, furniture and front doors, what's solid, and how far it
 * is to walk. The mansions themselves are in mansions.ts. The middle of a mansion is [0, 0], x goes right and z comes
 * toward the camera. Turn one halfway round and its walls and doors are the same, so opposite doors are equally good.
 */

export interface Spot { x: number; z: number }
/** Something solid, as a box on the ground. */
export interface Block { x0: number; z0: number; x1: number; z1: number }

export const WALL_THICK = 0.3;

export const angleTo = (from: number, to: number) => {
  const turn = (to - from) % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
};
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
export const inside = (at: Spot, b: Block) => at.x >= b.x0 && at.x <= b.x1 && at.z >= b.z0 && at.z <= b.z1;
/** How far a spot is from a box, or 0 inside it. */
export const awayFrom = (at: Spot, b: Block) =>
  Math.hypot(at.x - clamp(at.x, b.x0, b.x1), at.z - clamp(at.z, b.z0, b.z1));
export const isHome = (at: Spot, door: Spot) => Math.hypot(at.x - door.x, at.z - door.z) <= DOOR_REACH;

// --- What a mansion is made of ---

/** A gap in a wall: `along` is the middle of it on the wall's own line. */
export interface Gap { along: number; wide: number }
/** A wall between rooms. An upright one runs up the screen at x = `at`, and the rest run across it at z = `at`. */
export interface WallLine { upright: boolean; at: number; from: number; to: number; gaps: readonly Gap[] }
/** A gap that a bookcase fills, in an upright wall or one that runs across. */
export interface Passage extends Spot { upright: boolean }

export type RoomId =
  | 'library' | 'dining' | 'bathroom' | 'music' | 'hall' | 'bedroom' | 'greenhouse' | 'kitchen' | 'playroom'
  | 'ballroom' | 'parlor' | 'games' | 'armory' | 'observatory';
export interface Room extends Block { id: RoomId }

/** Whether a room has floorboards, which creak. The rest are tiled. */
export const isWood = (id: RoomId) => id !== 'hall' && id !== 'kitchen' && id !== 'bathroom';

export type FurnitureKind =
  | 'bookcase' | 'diningTable' | 'bathtub' | 'plant' | 'piano' | 'bed' | 'clock' | 'planter' | 'island' | 'counter'
  | 'toyShelf' | 'trainTable' | 'sofa' | 'poolTable' | 'fountain' | 'organ' | 'armor' | 'telescope' | 'pillar';
export interface Furniture extends Block { kind: FurnitureKind }

/** Just for looks. Round ones are `wide` across. */
export interface Rug extends Spot { wide: number; deep: number; color: number; round?: boolean }

/** A floor plate, and the corners of the line on the floor from it to the vault. */
export interface Plate extends Spot { line: readonly Spot[] }

export interface Door extends Spot {
  /** Which way is in: from the door into the room. */
  yaw: number;
  /** Where the door itself is, in the outside wall. The spot is the middle of the mat inside it. */
  wall: Spot;
}

/** Everything that makes one mansion different from another. */
export interface Plan<Id extends string = string> {
  id: Id;
  name: string;
  /** Half the inside of the house, each way. */
  half: Spot;
  rooms: readonly Room[];
  /** The walls between the rooms. The outside ones are just the edge of the house. */
  walls: readonly WallLine[];
  passages: readonly Passage[];
  /** Whether the vault's gates are at its left and right, not its top and bottom. */
  vaultTurned: boolean;
  furniture: readonly Furniture[];
  rugs: readonly Rug[];
  /** Where the front doors are in the outside wall, clockwise from the top left. */
  doors: readonly Spot[];
  things: readonly Thing[];
  plates: readonly Plate[];
}

/** What's open just now: the vault, and each secret passage. */
export interface Openings { vault: boolean; passages: readonly boolean[] }
export const ALL_SHUT: Openings = { vault: false, passages: [] };

/** How far it is to walk from one spot to everywhere else, with these things open. */
export interface Walks {
  /** Infinity where nobody can go. */
  to(at: Spot): number;
  /** The squares to walk through on the way there, first to last, or none if there's no way. */
  path(at: Spot): Spot[];
}

// --- Walls ---

const PASSAGE_WIDE = 1.6;
/** Half the thickness of a bookcase that fills a passage. */
const BOOKCASE_HALF = 0.35;

function wallPieces({ upright, at, from, to, gaps }: WallLine): Block[] {
  const pieces: Block[] = [];
  let start = from;
  const add = (end: number) => {
    const [near, far] = [at - WALL_THICK / 2, at + WALL_THICK / 2];
    pieces.push(upright ? { x0: near, x1: far, z0: start, z1: end } : { x0: start, x1: end, z0: near, z1: far });
  };
  for (const gap of [...gaps].sort((a, b) => a.along - b.along)) {
    add(gap.along - gap.wide / 2);
    start = gap.along + gap.wide / 2;
  }
  add(to);
  return pieces;
}

/** Swaps left and right for up and down. */
const swapped = (b: Block): Block => ({ x0: b.z0, x1: b.z1, z0: b.x0, z1: b.x1 });

// --- The vault: in the middle of every mansion, the same but for which way it's turned ---

const VAULT: Block = { x0: -1.6, x1: 1.6, z0: -1.15, z1: 1.15 };
const VAULT_THICK = 0.2;
const GATE_HALF = 0.9;
const VAULT_WALLS: readonly Block[] = [
  { x0: VAULT.x0, x1: VAULT.x0 + VAULT_THICK, z0: VAULT.z0, z1: VAULT.z1 },
  { x0: VAULT.x1 - VAULT_THICK, x1: VAULT.x1, z0: VAULT.z0, z1: VAULT.z1 },
  ...[VAULT.z0, VAULT.z1 - VAULT_THICK].flatMap((z0) => [
    { x0: VAULT.x0, x1: -GATE_HALF, z0, z1: z0 + VAULT_THICK },
    { x0: GATE_HALF, x1: VAULT.x1, z0, z1: z0 + VAULT_THICK },
  ]),
];
const GATES: readonly Block[] = [VAULT.z0, VAULT.z1 - VAULT_THICK].map((z0) => ({ x0: -GATE_HALF, x1: GATE_HALF, z0, z1: z0 + VAULT_THICK }));

// --- Front doors ---

const MAT_IN = 1.15;
function frontDoor(wall: Spot, half: Spot): Door {
  const side = Math.abs(wall.x) === half.x;
  const [inX, inZ] = side ? [-Math.sign(wall.x), 0] : [0, -Math.sign(wall.z)];
  return { x: wall.x + inX * MAT_IN, z: wall.z + inZ * MAT_IN, yaw: Math.atan2(inX, inZ), wall };
}
/** Which doors are used with this many players, spread out round the house. */
const SEATS: Record<number, readonly number[]> = {
  1: [7], 2: [7, 3], 3: [0, 2, 5], 4: [0, 2, 4, 6], 5: [0, 2, 4, 6, 1], 6: [0, 2, 4, 6, 1, 5],
  7: [0, 2, 4, 6, 1, 5, 3], 8: [0, 1, 2, 3, 4, 5, 6, 7],
};
/** The door of each player, by number in a mansion's `doors`. */
export const doorsFor = (players: number): readonly number[] => SEATS[clamp(players, 1, 8)]!;

// --- A mansion, built ---

/** Squares of the floor, for measuring walks. */
const CELL = 0.5;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export class Mansion<Id extends string = string> {
  readonly id: Id;
  readonly name: string;
  readonly half: Spot;
  readonly rooms: readonly Room[];
  readonly walls: readonly Block[];
  /** The middle of every doorway between two rooms, not counting the secret passages. */
  readonly doorways: readonly Spot[];
  /** The ends of the walls either side of every doorway, and which way the wall runs. */
  readonly doorposts: readonly (Spot & { upright: boolean })[];
  readonly vaultTurned: boolean;
  /** The outside of the vault. */
  readonly vault: Block;
  readonly vaultWalls: readonly Block[];
  /** The vault's two gates. They open together. */
  readonly gates: readonly Block[];
  readonly passages: readonly Passage[];
  /** The bookcases that fill the secret passages while they're shut. */
  readonly bookcases: readonly Block[];
  readonly furniture: readonly Furniture[];
  readonly rugs: readonly Rug[];
  /** Everything that's always solid. */
  readonly blocks: readonly Block[];
  readonly doors: readonly Door[];
  readonly things: readonly Thing[];
  readonly plates: readonly Plate[];

  /** How many squares wide and deep the floor is. */
  private readonly wide: number;
  private readonly deep: number;
  /** What's solid, and which squares can be walked on, for each mix of what's open. */
  private readonly solids = new Map<string, readonly Block[]>();
  private readonly floors = new Map<string, readonly boolean[]>();
  private readonly doorWalks = new Map<number, Walks>();

  constructor(plan: Plan<Id>) {
    this.id = plan.id;
    this.name = plan.name;
    this.half = plan.half;
    this.rooms = plan.rooms;
    this.passages = plan.passages;
    this.furniture = plan.furniture;
    this.rugs = plan.rugs;
    this.things = plan.things;
    this.plates = plan.plates;
    this.walls = plan.walls.flatMap((line) => wallPieces({
      ...line,
      gaps: [...line.gaps, ...plan.passages.flatMap((p) => {
        const [across, along] = p.upright ? [p.x, p.z] : [p.z, p.x];
        return p.upright === line.upright && across === line.at && along > line.from && along < line.to ? [{ along, wide: PASSAGE_WIDE }] : [];
      })],
    }));
    const spotOn = (line: WallLine, along: number) => (line.upright ? { x: line.at, z: along } : { x: along, z: line.at });
    this.doorways = plan.walls.flatMap((line) => line.gaps.map((g) => spotOn(line, g.along)));
    this.doorposts = plan.walls.flatMap((line) => line.gaps.flatMap((g) =>
      [-1, 1].map((side) => ({ ...spotOn(line, g.along + side * (g.wide / 2 + 0.16)), upright: line.upright }))));
    const turn = plan.vaultTurned ? swapped : (b: Block) => b;
    this.vaultTurned = plan.vaultTurned;
    this.vault = turn(VAULT);
    this.vaultWalls = VAULT_WALLS.map(turn);
    this.gates = GATES.map(turn);
    this.bookcases = plan.passages.map(({ x, z, upright }) => {
      const [dx, dz] = upright ? [BOOKCASE_HALF, PASSAGE_WIDE / 2] : [PASSAGE_WIDE / 2, BOOKCASE_HALF];
      return { x0: x - dx, x1: x + dx, z0: z - dz, z1: z + dz };
    });
    this.blocks = [...this.walls, ...this.vaultWalls, ...this.furniture];
    this.doors = plan.doors.map((d) => frontDoor(d, plan.half));
    this.wide = Math.round((plan.half.x * 2) / CELL) - 1;
    this.deep = Math.round((plan.half.z * 2) / CELL) - 1;
  }

  room(id: RoomId): Room {
    return this.rooms.find((r) => r.id === id)!;
  }

  /** Which room a spot is in. */
  roomAt(at: Spot): RoomId {
    return this.rooms.find((r) => inside(at, r))?.id ?? 'hall';
  }

  // --- Bumping into things ---

  /** Everything that's solid just now. */
  solid({ vault, passages }: Openings): readonly Block[] {
    const key = `${vault}${this.bookcases.map((_, i) => (passages[i] ? 1 : 0)).join('')}`;
    let solid = this.solids.get(key);
    if (!solid) this.solids.set(key, (solid = [...this.blocks, ...this.bookcases.filter((_, i) => !passages[i]), ...(vault ? [] : this.gates)]));
    return solid;
  }

  /** Moves a circle out of any walls and furniture it's in, and out of anything that's shut. */
  pushOut(at: Spot, openings: Openings, radius = PLAYER_RADIUS): void {
    // The gates never stop anyone who's inside the vault, so they can walk out.
    const solid = this.solid(!openings.vault && inside(at, this.vault) ? { ...openings, vault: true } : openings);
    // Twice, for corners where being pushed out of one thing puts you in another.
    for (let i = 0; i < 2; i++) {
      for (const b of solid) {
        const dx = at.x - clamp(at.x, b.x0, b.x1);
        const dz = at.z - clamp(at.z, b.z0, b.z1);
        if (Math.abs(dx) >= radius || Math.abs(dz) >= radius) continue;
        const far = Math.hypot(dx, dz);
        if (far >= radius) continue;
        if (far > 1e-9) {
          at.x += (dx / far) * (radius - far);
          at.z += (dz / far) * (radius - far);
          continue;
        }
        // Right inside: out of the nearest side.
        const outs = [b.x0 - radius - at.x, b.x1 + radius - at.x, b.z0 - radius - at.z, b.z1 + radius - at.z];
        const least = outs.reduce((best, o) => (Math.abs(o) < Math.abs(best) ? o : best));
        if (outs.indexOf(least) < 2) at.x += least;
        else at.z += least;
      }
      at.x = clamp(at.x, radius - this.half.x, this.half.x - radius);
      at.z = clamp(at.z, radius - this.half.z, this.half.z - radius);
    }
  }

  /** Slides a circle this far, stopping at walls and furniture. Short steps, so it can't skip through a wall. */
  slide(at: Spot, dx: number, dz: number, openings: Openings, radius = PLAYER_RADIUS): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    for (let i = 0; i < steps; i++) {
      at.x += dx / steps;
      at.z += dz / steps;
      this.pushOut(at, openings, radius);
    }
  }

  // --- How far it is to walk ---

  private cellAt(i: number): Spot {
    return { x: ((i % this.wide) + 1) * CELL - this.half.x, z: (Math.floor(i / this.wide) + 1) * CELL - this.half.z };
  }

  private cellOf({ x, z }: Spot): number {
    return clamp(Math.round((x + this.half.x) / CELL) - 1, 0, this.wide - 1)
      + clamp(Math.round((z + this.half.z) / CELL) - 1, 0, this.deep - 1) * this.wide;
  }

  /** Which squares can be walked on. */
  private floorWith(openings: Openings): readonly boolean[] {
    const key = `${openings.vault}${this.bookcases.map((_, i) => (openings.passages[i] ? 1 : 0)).join('')}`;
    let open = this.floors.get(key);
    if (!open) {
      const solid = this.solid(openings);
      open = Array.from({ length: this.wide * this.deep }, (_, i) => {
        const at = this.cellAt(i);
        return solid.every((b) => awayFrom(at, b) >= PLAYER_RADIUS - 0.05);
      });
      this.floors.set(key, open);
    }
    return open;
  }

  walksFrom(from: Spot, openings: Openings = ALL_SHUT): Walks {
    const { wide, deep } = this;
    const open = this.floorWith(openings);
    const far = new Float64Array(wide * deep).fill(Infinity);
    const cameFrom = new Int32Array(wide * deep).fill(-1);
    const start = this.cellOf(from);
    far[start] = 0;
    let edge = [start];
    while (edge.length > 0) {
      const next: number[] = [];
      const waiting = new Set<number>();
      for (const i of edge) {
        const c = i % wide;
        const r = Math.floor(i / wide);
        for (const [dc, dr] of STEPS) {
          if (c + dc < 0 || c + dc >= wide || r + dr < 0 || r + dr >= deep) continue;
          const j = i + dc + dr * wide;
          // No cutting corners.
          if (!open[j] || (dc && dr && !(open[i + dc] && open[i + dr * wide]))) continue;
          const walk = far[i]! + (dc && dr ? Math.SQRT2 : 1) * CELL;
          if (walk >= far[j]! - 1e-9) continue;
          far[j] = walk;
          cameFrom[j] = i;
          if (waiting.has(j)) continue;
          waiting.add(j);
          next.push(j);
        }
      }
      edge = next;
    }
    /** The square a spot is in, or the best one beside it if that's right up against something. */
    const nearest = (at: Spot): number => {
      const i = this.cellOf(at);
      if (far[i]! < Infinity) return i;
      const { x, z } = this.cellAt(i);
      const beside = STEPS.map(([dc, dr]) => this.cellOf({ x: x + dc * CELL, z: z + dr * CELL }));
      return beside.reduce((best, j) => (far[j]! < far[best]! ? j : best), i);
    };
    return {
      to: (at) => far[nearest(at)]!,
      path: (at) => {
        const way: Spot[] = [];
        const end = nearest(at);
        if (far[end] === Infinity) return way;
        for (let i = end; i !== start && i >= 0; i = cameFrom[i]!) way.push(this.cellAt(i));
        return way.reverse();
      },
    };
  }

  /** How far it is to walk from front door number `door` to a spot, with everything shut. */
  walkFrom(door: number, to: Spot): number {
    let walks = this.doorWalks.get(door);
    if (!walks) this.doorWalks.set(door, (walks = this.walksFrom(this.doors[door]!)));
    return walks.to(to);
  }

  /** Whether there's this much clear floor round a spot, with everything shut. */
  isClear(at: Spot, room: number): boolean {
    return Math.abs(at.x) <= this.half.x - room && Math.abs(at.z) <= this.half.z - room
      && this.solid(ALL_SHUT).every((b) => awayFrom(at, b) >= room);
  }

  /** Every spot treasure could start at: a grid of the clear floor outside the vault, away from the front doors. */
  clearSpots(fromDoor: number): Spot[] {
    const spots: Spot[] = [];
    for (let x = -Math.floor(this.half.x); x <= this.half.x; x++) {
      for (let z = -Math.floor(this.half.z); z <= this.half.z; z++) {
        const at = { x, z };
        if (this.isClear(at, 0.7) && !inside(at, this.vault) && this.doors.every((d) => Math.hypot(d.x - x, d.z - z) >= fromDoor)) spots.push(at);
      }
    }
    return spots;
  }
}
