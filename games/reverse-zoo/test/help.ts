import { Match } from '../src/match.ts';
import type { Person } from '../src/match.ts';
import { rooms } from '../src/room.ts';
import type { RoomId } from '../src/room.ts';
import { TICK_MS } from '../src/shared.ts';
import { fits, signById } from '../src/signs.ts';

/** The same "random" numbers every time. */
export function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

export function run(match: Match, seconds: number): void {
  for (let i = 0; i < Math.round((seconds * 1000) / TICK_MS); i++) match.tick();
}

/** A game that's just reached its first day, before any sign is up, with no trouble in store that day. Always in the same room. */
export function playing(players = 2, days = 3, seed = 1, room: RoomId = 'living'): Match {
  const match = new Match(ids(players), { days, room, random: seeded(seed) });
  while (match.phase !== 'play') match.tick();
  match.plan = { visits: [], feed: -1, swap: -1, keys: false };
  return match;
}

/** The same, with this sign just gone up, in a room it's used in. */
export function withSign(id: string, players = 2, seed = 1): Match {
  const sign = signById(id)!;
  const match = playing(players, 3, seed, fits(sign, rooms.living) ? 'living' : 'office');
  match.startSign(sign);
  return match;
}

export function put(p: Person, x: number, z: number, yaw = 0): Person {
  return Object.assign(p, { x, z, yaw });
}

/** Moves a prop of this kind here, on the floor or in someone's hands. */
export function placeProp(match: Match, kind: string, x: number, z: number, by: string | null = null) {
  const prop = match.props.find((p) => p.kind === kind && p.by === null)!;
  return Object.assign(prop, { x, z, by });
}
