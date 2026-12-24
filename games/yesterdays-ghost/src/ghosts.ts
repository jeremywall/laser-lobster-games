import { angleTo } from './house.ts';
import type { Mansion, Spot } from './house.ts';
import { DT } from './shared.ts';
import type { HouseView, PackedRun, Use } from './shared.ts';
import { isOnPlate, LASTS, quiet } from './things.ts';
import { CROWD_GHOSTS, STILL_SPEED } from './tuning.ts';

/**
 * Runs: where someone was, which way they faced and what they were doing, every tick of a round. Ghosts replay
 * exactly that, on the server and in browsers, so they can't drift. Nothing here ever changes a finished run.
 */

export const UP = 0;
export const DASHING = 1;
export const DOWN = 2;
/** Falling through a trapdoor. */
export const FALLING = 3;

export interface Run {
  id: number;
  owner: string;
  round: number;
  /** One of each per tick, from the start of the round: whole centimeters, and hundredths of a radian. */
  x: number[];
  z: number[];
  yaw: number[];
  state: number[];
  /** What they set off, and at which tick: numbers in the mansion's `things`. */
  uses: Use[];
}

export const newRun = (id: number, owner: string, round: number): Run => ({ id, owner, round, x: [], z: [], yaw: [], state: [], uses: [] });

export function record(run: Run, at: Spot & { yaw: number }, state: number): void {
  // `+ 0` turns -0 into 0, which is all JSON can carry.
  run.x.push(Math.round(at.x * 100) + 0);
  run.z.push(Math.round(at.z * 100) + 0);
  run.yaw.push(Math.round(angleTo(0, at.yaw) * 100) + 0);
  run.state.push(state);
}

export interface Moment extends Spot { yaw: number; state: number }

/** Where a run is at a tick, or null once it's over (its owner left partway). */
export function momentAt(run: Run, tick: number): Moment | null {
  const x = run.x[tick];
  if (x === undefined) return null;
  return { x: x / 100, z: run.z[tick]! / 100, yaw: run.yaw[tick]! / 100, state: run.state[tick]! };
}

/** Nobody moves this far in a tick, so it must be someone popping out of a trapdoor. In meters. */
const LEAP = 1.5;
export const isLeap = (from: Spot, to: Spot) => Math.hypot(to.x - from.x, to.z - from.z) > LEAP;

/** Whether a ghost could knock someone down during the tick that ends at `tick`: it's up and moving. */
export function isMoving(run: Run, tick: number): boolean {
  const from = momentAt(run, tick - 1);
  const to = momentAt(run, tick);
  if (!from || !to || to.state === DOWN || to.state === FALLING || isLeap(from, to)) return false;
  return Math.hypot(to.x - from.x, to.z - from.z) >= STILL_SPEED * DT - 1e-9;
}

/** The runs that replay in a round: everyone's earlier ones, or only each person's last few in a crowd. */
export function ghostsFor(runs: readonly Run[], round: number, crowded: boolean): Run[] {
  const earlier = runs.filter((r) => r.round < round);
  if (!crowded) return earlier;
  return earlier.filter((r) => earlier.filter((o) => o.owner === r.owner && o.id > r.id).length < CROWD_GHOSTS);
}

/** What the house would be doing at a tick, if these runs were the only people in it. For the replay at the end. */
export function houseDuring(mansion: Mansion, runs: readonly Run[], tick: number): HouseView {
  const house = quiet(mansion);
  for (const [at, i] of runs.flatMap((r) => r.uses)) {
    const ticks = tick - at;
    // While it's going off, setting it off again does nothing, so the oldest one counts.
    if (ticks >= 0 && ticks < LASTS[mansion.things[i]!.kind]) house.things[i] = Math.max(house.things[i]!, ticks);
  }
  const people = runs.flatMap((r) => momentAt(r, tick) ?? []);
  house.plates = mansion.plates.map((plate) => people.some((at) => isOnPlate(at, plate)));
  house.vault = house.plates.every(Boolean);
  return house;
}

// --- Sending them to browsers ---

const changes = (list: readonly number[]) => list.map((n, i) => n - (list[i - 1] ?? 0));
function sums(list: readonly number[]): number[] {
  let sum = 0;
  return list.map((n) => (sum += n));
}

export function pack(run: Run, color: string): PackedRun {
  const state: number[] = [];
  for (const s of run.state) {
    if (state.at(-1) === s) state[state.length - 2]!++;
    else state.push(1, s);
  }
  return { id: run.id, owner: run.owner, color, round: run.round, x: changes(run.x), z: changes(run.z), yaw: changes(run.yaw), state, uses: run.uses };
}

export function unpack(p: PackedRun): Run {
  const state: number[] = [];
  for (let i = 0; i + 1 < p.state.length; i += 2) {
    for (let n = p.state[i]!; n > 0; n--) state.push(p.state[i + 1]!);
  }
  return { id: p.id, owner: p.owner, round: p.round, x: sums(p.x), z: sums(p.z), yaw: sums(p.yaw), state, uses: p.uses };
}

/** Remembers which runs each browser has been sent, so each goes out once, and again only if they ask. */
export class RunPost {
  private readonly colors: ReadonlyMap<string, string>;
  private readonly sent = new Map<string, number>();
  private readonly packed = new Map<number, PackedRun>();

  constructor(colors: ReadonlyMap<string, string>) {
    this.colors = colors;
  }

  /** Someone says the newest run they have is this one. */
  has(playerId: string, id: number): void {
    this.sent.set(playerId, Math.min(id, this.sent.get(playerId) ?? 0));
  }

  /** The finished runs this browser hasn't been sent, or undefined if there are none. */
  take(playerId: string, finished: readonly Run[]): PackedRun[] | undefined {
    const from = this.sent.get(playerId) ?? 0;
    const fresh = finished.filter((r) => r.id > from);
    if (fresh.length === 0) return undefined;
    this.sent.set(playerId, fresh.at(-1)!.id);
    return fresh.map((run) => {
      let p = this.packed.get(run.id);
      if (!p) this.packed.set(run.id, (p = pack(run, this.colors.get(run.owner) ?? '#ffffff')));
      return p;
    });
  }
}
