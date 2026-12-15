/**
 * The maze, and how people move through it. The server and every browser build the same maze
 * from the same seed, so only the seed is sent.
 *
 * The maze is a grid of square blocks, each either wall or floor. Rooms sit on odd blocks, with
 * a floor block between two rooms wherever they're joined. Position x runs along columns and z
 * along rows, in world units, and block (bx, bz) covers x from bx * BLOCK to (bx + 1) * BLOCK.
 */

/** World units across one block, which is also how wide the corridors are. */
export const BLOCK = 3;
export const WALL_HEIGHT = 3;
/** How wide a person is, from the middle. */
export const RADIUS = 0.45;
/** Units a second. */
export const WALK_SPEED = 4.5;
export const BACK_SPEED = 2.5;
/** Of the walls left between rooms after carving, the share knocked out to make loops. */
const LOOPS = 0.1;

export interface Maze {
  /** Rooms across and down. Always odd, so there's a middle room. */
  size: number;
  /** Blocks across and down: size * 2 + 1. */
  grid: number;
  /** 1 for wall, 0 for floor, at bz * grid + bx. */
  walls: Uint8Array;
  /** The block everyone starts in. */
  start: [number, number];
  /** The gap in the outer wall. Stepping into it gets you out. */
  exit: [number, number];
}

/** A repeatable stand-in for Math.random (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STEPS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function shuffle<T>(list: T[], random: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export function buildMaze(seed: number, size: number): Maze {
  const random = seeded(seed);
  const grid = size * 2 + 1;
  const walls = new Uint8Array(grid * grid).fill(1);
  const open = (bx: number, bz: number) => { walls[bz * grid + bx] = 0; };
  const middle = Math.floor(size / 2) * 2 + 1;
  const start: [number, number] = [middle, middle];

  // Carve a tree of corridors from the middle room, backtracking at dead ends.
  open(...start);
  const stack = [start];
  while (stack.length > 0) {
    const [x, z] = stack[stack.length - 1]!;
    const next = shuffle([...STEPS], random)
      .map(([dx, dz]) => [x + dx * 2, z + dz * 2, dx, dz] as const)
      .find(([nx, nz]) => nx > 0 && nz > 0 && nx < grid - 1 && nz < grid - 1 && walls[nz * grid + nx]);
    if (!next) {
      stack.pop();
      continue;
    }
    const [nx, nz, dx, dz] = next;
    open(x + dx, z + dz);
    open(nx, nz);
    stack.push([nx, nz]);
  }

  // Knock out a few walls between rooms, so there's more than one way round.
  const between: [number, number][] = [];
  for (let bz = 1; bz < grid - 1; bz++) {
    for (let bx = 1; bx < grid - 1; bx++) {
      if ((bx + bz) % 2 === 1 && walls[bz * grid + bx]) between.push([bx, bz]);
    }
  }
  for (const [bx, bz] of shuffle(between, random).slice(0, Math.round(between.length * LOOPS))) open(bx, bz);

  // The way out is in the outer wall, next to whichever edge room is furthest from the start.
  const maze: Maze = { size, grid, walls, start, exit: [0, 0] };
  const far = distancesFrom(maze, ...start);
  let best = -1;
  for (let bz = 1; bz < grid - 1; bz += 2) {
    for (let bx = 1; bx < grid - 1; bx += 2) {
      const sides: [number, number][] = [];
      if (bx === 1) sides.push([0, bz]);
      if (bx === grid - 2) sides.push([grid - 1, bz]);
      if (bz === 1) sides.push([bx, 0]);
      if (bz === grid - 2) sides.push([bx, grid - 1]);
      const distance = far[bz * grid + bx]!;
      if (sides.length > 0 && distance > best) {
        best = distance;
        maze.exit = sides[Math.floor(random() * sides.length)]!;
      }
    }
  }
  open(...maze.exit);
  return maze;
}

export function isWall(maze: Maze, bx: number, bz: number): boolean {
  if (bx < 0 || bz < 0 || bx >= maze.grid || bz >= maze.grid) return true;
  return maze.walls[bz * maze.grid + bx] === 1;
}

export const blockOf = (v: number) => Math.floor(v / BLOCK);
/** The middle of a block, in world units. */
export const middleOf = (b: number) => (b + 0.5) * BLOCK;

/** Steps from (bx, bz) to every floor block, or -1 where it can't reach. */
export function distancesFrom(maze: Maze, bx: number, bz: number): Int32Array {
  const distances = new Int32Array(maze.grid * maze.grid).fill(-1);
  distances[bz * maze.grid + bx] = 0;
  const queue = [[bx, bz]];
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i]!;
    for (const [dx, dz] of STEPS) {
      const nx = x! + dx;
      const nz = z! + dz;
      if (isWall(maze, nx, nz) || distances[nz * maze.grid + nx] !== -1) continue;
      distances[nz * maze.grid + nx] = distances[z! * maze.grid + x!]! + 1;
      queue.push([nx, nz]);
    }
  }
  return distances;
}

/** The floor blocks next door. */
export function neighbours(maze: Maze, bx: number, bz: number): [number, number][] {
  return STEPS.map(([dx, dz]): [number, number] => [bx + dx, bz + dz]).filter(([x, z]) => !isWall(maze, x, z));
}

/** Whether a person standing at (x, z) would overlap a wall. */
export function blocked(maze: Maze, x: number, z: number, radius = RADIUS): boolean {
  for (let bz = blockOf(z - radius); bz <= blockOf(z + radius); bz++) {
    for (let bx = blockOf(x - radius); bx <= blockOf(x + radius); bx++) {
      if (!isWall(maze, bx, bz)) continue;
      const nearX = Math.min(Math.max(x, bx * BLOCK), (bx + 1) * BLOCK);
      const nearZ = Math.min(Math.max(z, bz * BLOCK), (bz + 1) * BLOCK);
      if (Math.hypot(x - nearX, z - nearZ) < radius) return true;
    }
  }
  return false;
}

export interface Body { x: number; z: number; yaw: number }

/** Which way `yaw` faces: 0 is +z, and turning left adds to it. */
export const facing = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)];

/**
 * Walks forward (1) or back (-1) the way the body faces, sliding along walls.
 * Small steps, so nobody slips through a corner on a slow tick.
 */
export function walk(maze: Maze, body: Body, forward: number, dt: number): void {
  const speed = forward * (forward < 0 ? BACK_SPEED : WALK_SPEED);
  if (speed === 0) return;
  const [fx, fz] = facing(body.yaw);
  const dx = fx * speed * dt;
  const dz = fz * speed * dt;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.15));
  for (let i = 0; i < steps; i++) {
    body.x += furthest(dx / steps, (d) => !blocked(maze, body.x + d, body.z));
    body.z += furthest(dz / steps, (d) => !blocked(maze, body.x, body.z + d));
  }
}

/** The longest part of a step that `fits`, so people stop flush against walls rather than short of them. */
function furthest(step: number, fits: (d: number) => boolean): number {
  if (step === 0 || fits(step)) return step;
  let ok = 0;
  let bad = step;
  for (let i = 0; i < 6; i++) {
    const mid = (ok + bad) / 2;
    if (fits(mid)) ok = mid;
    else bad = mid;
  }
  return ok;
}

/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
