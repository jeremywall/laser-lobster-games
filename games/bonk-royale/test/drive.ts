import assert from 'node:assert/strict';
import { buildArena } from '../src/arena.ts';
import type { Arena, Box, MapKind } from '../src/arena.ts';
import { Match } from '../src/match.ts';
import { TICK_MS } from '../src/shared.ts';
import { newVehicle, stepDrive } from '../src/vehicles.ts';
import type { Drive, Vehicle, VehicleKind } from '../src/vehicles.ts';

/** What the tests about vehicles share: an empty field to drive on, and ways to get in and go. */

export const DT = TICK_MS / 1000;

export function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
export const near = (a: number, b: number, slack: number, what = '') => assert.ok(Math.abs(a - b) <= slack, `${what} ${a} is not within ${slack} of ${b}`);
export const box = (x0: number, x1: number, z0: number, z1: number, h: number): Box => ({ x0, x1, z0, z1, h, look: 'building', tint: 0 });

export interface Options { ids?: string[]; kind?: VehicleKind; map?: MapKind; teams?: 'none' | 'pairs' }
/** A fight on an empty field with no surprises: a in a vehicle at (0, 0) facing +z, b 40 in front, and c out of the way. */
export function fight({ ids = ['a', 'b', 'c'], kind = 'kart', map = 'city', teams = 'none' }: Options = {}) {
  const match = new Match(ids, seeded(1), {}, 'limited', teams);
  match.useMap(map, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], valleys: [], pickups: [], pads: [], loot: [], vehicles: [{ kind, x: 0, y: 0, z: 0, yaw: 0 }] });
  match.vehicles = [newVehicle(0, match.arena!.vehicles[0]!)];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  match.players.forEach((p, i) => put(match, p.id, i === 1 ? 0 : i * 60, i === 1 ? 40 : i * 60));
  put(match, 'a', 1.8, 0);
  return match;
}
export const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
export function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, dropping: false, past: [], lows: [], forms: [], shove: [0, 0] });
}
/** Holds this for some time: Use, and [right, gas]. */
export function hold(match: Match, id: string, seconds: number, { use = false, drive = [0, 0] as [number, number], move = [0, 0] as [number, number], fire = false, each = () => {} } = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    match.input(id, move, [0, 0], fire, 0, match.madeAt, false, 0, false, false, use, drive);
    match.tick();
    each();
  }
}
/** Gets in, and lets go of Use. */
export function getIn(match: Match, id = 'a') {
  hold(match, id, 0.4, { use: true });
  hold(match, id, DT);
  assert.ok(who(match, id).driving >= 0, `${id} is driving`);
  return match.vehicles.find((v) => v.driver === id)!;
}
/** Sends it off at this speed. */
export const roll = (v: Vehicle, speed: number) => Object.assign(v, { vx: Math.sin(v.yaw) * speed, vz: Math.cos(v.yaw) * speed, asleep: false });

/** Runs `stepDrive` for some time on its own. */
export function drive(arena: Arena, kind: VehicleKind, d: Drive, seconds: number, steer: number, gas: number, dt = DT, each: (crash: number) => void = () => {}) {
  for (let i = 0; i < Math.round(seconds / dt); i++) each(stepDrive(arena, d, kind, steer, gas, dt).crash);
  return d;
}
export const still = (x = 0, z = 0, yaw = 0, y = 0): Drive => ({ x, y, z, yaw, vx: 0, vy: 0, vz: 0 });
export function field(kind: MapKind = 'city', boxes: Box[] = []): Arena {
  return { ...buildArena(kind, 7), boxes, trees: [], hills: [], valleys: [], pads: [], loot: [], pickups: [] };
}
