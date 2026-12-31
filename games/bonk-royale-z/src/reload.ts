import type { WeaponId } from './shared.ts';

/**
 * How reloading looks and sounds: each gun has its own little act, worked out from how far into
 * the reload it is (0 to 1), so it's the same in your own hands and on everyone else's bodies.
 * Everything is in the gun's own space: +x is the holder's left, +y up and +z toward the muzzle.
 * How long a reload takes, and everything else about ammo, is in ammo.ts.
 */

type Spot = [number, number, number];

export interface ReloadPose {
  /**
   * The whole gun, in radians: how far it turns to the holder's left, so its working side shows, how
   * far its muzzle tips up, and how far it rolls its belly round to the left. And how far it's moved.
   */
  turn: number;
  tip: number;
  roll: number;
  move: Spot;
  /** How far the loose bit (the SMG's magazine, a shell, a round, a rocket or a bottle of bubble soap) is from where it goes in, or null while there isn't one. */
  load: Spot | null;
  /** How far back the SMG's and sniper's bolt or the shotgun's pump is pulled, 0 to 1. */
  slide: number;
  /** How far up the sniper's bolt handle is turned, 0 to 1. */
  lift: number;
  /** Where the free hand is. It starts and ends at the front of the gun. */
  hand: Spot;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 0 before `from`, 1 after `to`, and smoothly between. */
const rise = (t: number, from: number, to: number) => smooth(clamp01((t - from) / (to - from)));
/** Up from 0 to 1 and back down again. */
const pulse = (t: number, from: number, top: number, to: number) => (t < top ? rise(t, from, top) : 1 - rise(t, top, to));

/** Where something is on its way through these moments, each [when, where]. */
function track(t: number, keys: readonly (readonly [number, Spot])[]): Spot {
  const next = keys.findIndex(([when]) => when > t);
  if (next < 0) return [...keys.at(-1)![1]];
  if (next === 0) return [...keys[0]![1]];
  const [[t0, a], [t1, b]] = [keys[next - 1]!, keys[next]!];
  const k = rise(t, t0, t1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
const add = (a: Spot, b: Spot): Spot => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Pushes `count` things in one after another between two moments. How far this one is from going in, or null between them. */
function feed(t: number, from: number, to: number, count: number, start: Spot): Spot | null {
  if (t < from || t >= to) return null;
  const into = (((t - from) / (to - from)) * count) % 1;
  const left = 1 - smooth(clamp01(into / 0.8));
  return [start[0] * left, start[1] * left, start[2] * left];
}

/** Where the free hand holds each gun between shots: the same as `fore` in HOLDS (weapons.ts). */
const FORE = { smg: [0, -0.1, 0.32], shotgun: [0, -0.03, 0.32], sniper: [0, -0.06, 0.34], rpg: [0, -0.08, 0.32], bubble: [0, -0.07, 0.3] } satisfies Record<string, Spot>;
/** Where each gun's loose bit goes in. */
export const LOAD_AT = { smg: [0, -0.1, 0.17], shotgun: [0, -0.03, 0.08], sniper: [0.045, 0.07, 0.05], rpg: [0, 0.12, 0.78], bubble: [0, 0.14, 0.02] } satisfies Record<string, Spot>;
/** How many shells and rounds go in, whatever was in there already. */
const SHELLS = 4;
const ROUNDS = 4;

/** How a gun looks `t` (0 to 1) of the way through its reload, or null for a weapon that never reloads. */
export function reloadPose(weapon: WeaponId, t: number): ReloadPose | null {
  // The gun comes round to be worked on, and goes back to the ready at the end.
  const up = rise(t, 0, 0.12) * (1 - rise(t, 0.9, 1));
  const pose: ReloadPose = { turn: 0, tip: 0, roll: 0, move: [0, 0, 0], load: null, slide: 0, lift: 0, hand: [0, 0, 0] };
  if (weapon === 'smg') {
    // The old magazine drops away, a new one is slapped in, and the bolt is racked.
    const out: Spot = [0.04, -0.45, -0.05];
    pose.turn = 0.5 * up;
    pose.tip = 0.3 * up;
    pose.roll = 0.55 * up;
    pose.load = t >= 0.3 && t < 0.38 ? null : track(t, [[0.1, [0, 0, 0]], [0.3, out], [0.38, out], [0.6, [0, 0, 0]]]);
    pose.slide = pulse(t, 0.74, 0.81, 0.86);
    const mag = add(LOAD_AT.smg, [0, -0.1, 0]);
    pose.hand = track(t, [
      [0, FORE.smg], [0.1, mag], [0.3, add(mag, out)], [0.38, add(mag, out)], [0.6, mag], [0.64, add(mag, [0, -0.04, 0])],
      [0.74, [0.05, 0.13, 0.16]], [0.81, [0.05, 0.13, 0.05]], [0.87, [0.05, 0.13, 0.16]], [1, FORE.smg],
    ]);
  } else if (weapon === 'shotgun') {
    // Rolled over to push fat shells in from below, one by one, then one big pump.
    const from: Spot = [0.12, -0.32, -0.08];
    pose.turn = 0.5 * up;
    pose.tip = 0.22 * up;
    pose.roll = 1.1 * rise(t, 0, 0.12) * (1 - rise(t, 0.76, 0.84));
    pose.load = feed(t, 0.12, 0.76, SHELLS, from);
    pose.slide = pulse(t, 0.84, 0.9, 0.96);
    const gate = add(LOAD_AT.shotgun, [0, -0.05, 0]);
    pose.hand = t < 0.12 ? track(t, [[0, FORE.shotgun], [0.12, add(gate, from)]])
      : t < 0.76 ? add(gate, pose.load ?? from)
        : track(t, [[0.76, gate], [0.84, FORE.shotgun], [0.9, [0, -0.03, 0.2]], [0.96, FORE.shotgun]]);
  } else if (weapon === 'sniper') {
    // The bolt is lifted and pulled back, rounds go in one by one, and it's pushed home again.
    const from: Spot = [0.22, -0.2, 0];
    pose.turn = 0.45 * up;
    pose.tip = 0.16 * up;
    pose.roll = 0.15 * up;
    pose.lift = rise(t, 0.08, 0.14) * (1 - rise(t, 0.84, 0.9));
    pose.slide = rise(t, 0.14, 0.22) * (1 - rise(t, 0.76, 0.84));
    pose.load = feed(t, 0.26, 0.72, ROUNDS, from);
    const chamber = add(LOAD_AT.sniper, [0.05, -0.02, 0]);
    pose.hand = t < 0.26 ? track(t, [
      [0, FORE.sniper], [0.08, [0.1, 0.08, -0.02]], [0.14, [0.08, 0.13, -0.02]], [0.22, [0.08, 0.13, -0.13]], [0.26, add(chamber, from)],
    ]) : t < 0.72 ? add(chamber, pose.load ?? from) : track(t, [
      [0.72, chamber], [0.76, [0.08, 0.13, -0.13]], [0.84, [0.08, 0.13, -0.02]], [0.9, [0.1, 0.08, -0.02]], [1, FORE.sniper],
    ]);
  } else if (weapon === 'rpg') {
    // A new rocket is lined up with the end of the tube, slid in, and given a good thump.
    pose.tip = 0.28 * up + 0.08 * pulse(t, 0.78, 0.81, 0.87);
    pose.turn = 0.2 * up;
    pose.roll = 0.15 * up;
    pose.move = [0, -0.04 * up, -0.22 * up];
    const from: Spot = [0.3, -0.55, 0.05];
    pose.load = t < 0.14 ? null : track(t, [[0.14, from], [0.42, [0, 0, 0.32]], [0.5, [0, 0, 0.32]], [0.74, [0, 0, 0]]]);
    const nose = add(LOAD_AT.rpg, [0.02, -0.07, 0]);
    pose.hand = track(t, [
      [0, FORE.rpg], [0.14, add(nose, from)], [0.42, add(nose, [0, 0, 0.32])], [0.5, add(nose, [0, 0, 0.32])], [0.74, nose],
      [0.78, [0.04, 0.12, 1.08]], [0.81, [0.04, 0.12, 1]], [0.87, [0.04, 0.05, 1.04]], [1, FORE.rpg],
    ]);
  } else if (weapon === 'bubble') {
    // The empty soap bottle is plucked off the top, and a full one is plugged in, neck down, to glug away.
    pose.turn = 0.35 * up;
    pose.tip = 0.12 * up;
    pose.roll = 0.3 * up + 0.05 * Math.sin((t - 0.62) * 60) * pulse(t, 0.62, 0.74, 0.88);
    const lifted: Spot = [0.1, 0.3, -0.06];
    const fresh: Spot = [0.32, -0.42, -0.02];
    pose.load = t >= 0.27 && t < 0.35 ? null
      : t < 0.27 ? track(t, [[0.1, [0, 0, 0]], [0.27, lifted]])
        : track(t, [[0.35, fresh], [0.5, [0.05, 0.24, 0]], [0.6, [0, 0, 0]]]);
    const neck = add(LOAD_AT.bubble, [0.05, 0.06, 0]);
    pose.hand = track(t, [
      [0, FORE.bubble], [0.1, neck], [0.27, add(neck, lifted)], [0.35, add(neck, fresh)], [0.5, add(neck, [0.05, 0.24, 0])],
      [0.6, neck], [0.86, neck], [1, FORE.bubble],
    ]);
  } else {
    return null;
  }
  return pose;
}

/** Where a spot on the gun ends up once the gun is turned, tipped, rolled and moved, about its grip. */
export function posed({ turn, tip, roll, move }: ReloadPose, [x, y, z]: Spot): Spot {
  const [rx, ry] = [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
  const [ty, tz] = [ry * Math.cos(tip) + z * Math.sin(tip), z * Math.cos(tip) - ry * Math.sin(tip)];
  return [move[0] + rx * Math.cos(turn) + tz * Math.sin(turn), move[1] + ty, move[2] + tz * Math.cos(turn) - rx * Math.sin(turn)];
}

/**
 * How to turn an arm that hangs along -y so it reaches from `a` to `b`: tipped by `tip` about x,
 * then turned by `turn` about y (the order 'YXZ'), its middle, and its length.
 */
export function reachArm(a: Spot, b: Spot): { middle: Spot; tip: number; turn: number; length: number } {
  const [dx, dy, dz] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const length = Math.hypot(dx, dy, dz) || 1e-6;
  return {
    middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    tip: Math.acos(Math.max(-1, Math.min(1, dy / length))), turn: Math.atan2(dx, dz), length,
  };
}

/** The noises a reload makes. sounds.ts plays them. */
export type ReloadSound = 'out' | 'in' | 'rack' | 'shell' | 'pump' | 'open' | 'round' | 'close' | 'heave' | 'scrape' | 'thump' | 'cork' | 'plug' | 'glug';
const evenly = (from: number, to: number, count: number, sound: ReloadSound): [number, ReloadSound][] =>
  Array.from({ length: count }, (_, i) => [from + ((i + 0.75) / count) * (to - from), sound]);

/** What each gun's reload sounds like, and when, 0 to 1 of the way through, to match its act. */
export const RELOAD_SOUNDS: Partial<Record<WeaponId, readonly [number, ReloadSound][]>> = {
  smg: [[0.11, 'out'], [0.58, 'in'], [0.78, 'rack'], [0.85, 'rack']],
  shotgun: [...evenly(0.12, 0.76, SHELLS, 'shell'), [0.86, 'pump'], [0.93, 'pump']],
  sniper: [[0.12, 'open'], ...evenly(0.26, 0.72, ROUNDS, 'round'), [0.82, 'close']],
  rpg: [[0.18, 'heave'], [0.55, 'scrape'], [0.8, 'thump']],
  bubble: [[0.13, 'cork'], [0.6, 'plug'], ...evenly(0.62, 0.9, 3, 'glug')],
};
/** Someone else reloading is heard from this close. */
export const RELOAD_EARSHOT = 18;
