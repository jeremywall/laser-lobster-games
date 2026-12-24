import type { Course } from './courses.ts';
import type { Ground } from './history.ts';
import { angleTo } from './physics.ts';
import type { Spotted, Track } from './track.ts';
import { BOX_BEND, BOX_CLEAR, BOX_GAP, BOX_GROUPS, BOX_ODDS, BOX_REACH, BOX_RUNWAY, BOX_SIDE, BOX_SPREAD, POND_RADIUS } from './tuning.ts';

/**
 * Boost boxes: groups of three across the track, in new places every age, each with a random boost
 * inside. The server picks where they are, and what's in one when somebody drives into it. Browsers
 * are told where they are and which are there.
 */

/** What can be inside, from the most common to the rarest. */
export const BOOSTS = ['putt', 'turbo', 'mega', 'rocket'] as const;
export type BoostKind = (typeof BOOSTS)[number];

/** Where a group's middle box is: how far round the track, and how far to the right of its middle. */
export type BoxGroup = readonly [s: number, side: number];
export interface Box extends Spotted { s: number; side: number }

/** Every box in these groups, three for each, from left to right. */
export const boxesIn = ({ track }: Course, groups: readonly BoxGroup[]): Box[] =>
  groups.flatMap(([s, middle]) => [-BOX_GAP, 0, BOX_GAP].map((off) => ({ s, side: middle + off, ...track.pointAt(s, middle + off) })));

/** Whether going from one place to another passes close enough to a box to take it. */
export function takes(box: { x: number; z: number }, from: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const square = dx * dx + dz * dz;
  const t = square > 0 ? Math.max(0, Math.min(1, ((box.x - from.x) * dx + (box.z - from.z) * dz) / square)) : 0;
  return Math.hypot(from.x + dx * t - box.x, from.z + dz * t - box.z) <= BOX_REACH;
}

/** What's inside, for someone in the front half or the back half. */
export function openBox(behind: boolean, random: () => number): BoostKind {
  const odds = BOX_ODDS[behind ? 'back' : 'front'];
  let left = random();
  // A putt-putt is whatever's left over.
  for (const kind of ['rocket', 'mega', 'turbo'] as const) if ((left -= odds[kind]) < 0) return kind;
  return 'putt';
}

/** Whether the track stays gentle enough from here for someone at full boost to hold on. */
function gentle(track: Track, s: number): boolean {
  for (let on = 0; on < BOX_RUNWAY; on += 5) if (Math.abs(angleTo(track.center(s + on).yaw, track.center(s + on + 10).yaw)) > 10 / BOX_BEND) return false;
  return true;
}

/** Everywhere round the lap that a group could go in this age: away from everything else on the track, with a clear run after it. */
export function roomForBoxes(ground: Ground): number[] {
  const { course, age } = ground;
  const { track, spots, ponds, pickups } = course;
  const { cut } = track;
  // Where things are, and how far before and after them there can't be any boxes.
  const zones: [at: number, before: number, after: number][] = [
    // The start line, and the ways in and out of the shortcut.
    [0, 30, 50], [cut.s0, 20, 20], [cut.s1, 20, 20],
    ...ponds.map((p): [number, number, number] => [p.s, BOX_RUNWAY + POND_RADIUS, POND_RADIUS + 15]),
    ...pickups.map((p): [number, number, number] => [p.s, BOX_CLEAR, BOX_CLEAR]),
    ...ground.walls.map((w): [number, number, number] => [spots[w.spot]!.s, BOX_RUNWAY, BOX_CLEAR]),
    ...ground.strips.map((w): [number, number, number] => [spots[w.spot]!.s, BOX_CLEAR, BOX_CLEAR]),
  ];
  for (const spot of spots) {
    if (spot.age === age && spot.kind !== 'sapling') zones.push([spot.s, spot.kind === 'hedge' ? BOX_RUNWAY : BOX_CLEAR, BOX_CLEAR]);
  }
  if (ground.nest > 0) zones.push([spots[course.nest]!.s, BOX_RUNWAY, BOX_CLEAR]);
  // The weed only reaches out over the track once it has vines.
  if (ground.weed > 0) zones.push([spots[course.weed]!.s, ground.weed < 4 ? BOX_CLEAR : BOX_RUNWAY, BOX_CLEAR]);
  const room: number[] = [];
  for (let s = 0; s < track.length; s += 2) {
    const clear = zones.every(([at, before, after]) => {
      const past = track.gap(at, s);
      return past <= -before || past >= after;
    });
    if (clear && gentle(track, s)) room.push(s);
  }
  return room;
}

/** Picks where this age's groups go: one somewhere in each fifth of the lap. `before` is where they were last age, so they're somewhere else. */
export function placeBoxes(ground: Ground, random: () => number, before: readonly BoxGroup[] = []): BoxGroup[] {
  const { track } = ground.course;
  const far = (s: number, from: readonly BoxGroup[], least: number) => from.every(([at]) => Math.abs(track.gap(s, at)) >= least);
  const room = roomForBoxes(ground);
  const groups: BoxGroup[] = [];
  for (let part = 0; part < BOX_GROUPS; part++) {
    const here = room.filter((s) => Math.floor((s / track.length) * BOX_GROUPS) === part);
    const apart = here.filter((s) => far(s, groups, BOX_SPREAD));
    const fresh = apart.filter((s) => far(s, before, BOX_CLEAR));
    const from = [fresh, apart, here].find((list) => list.length > 0);
    if (!from) continue;
    // To the nearest half, which is what's sent.
    groups.push([from[Math.floor(random() * from.length)]!, Math.round((random() * 2 - 1) * BOX_SIDE * 2) / 2 + 0]);
  }
  return groups;
}
