import { DOUBLE_SECONDS, GENTLE, READY_SECONDS } from './tuning.ts';
import type { CarView, State } from './shared.ts';

/** What there is to hear, where it comes from and how loud it is. Plain numbers, so the tests can read them. */

/** Where you're listening from: the camera, and which way is right on the screen. */
export interface Ear { x: number; y: number; z: number; rightX: number; rightZ: number }

/** Something this close is at full volume, and it's half as loud each time it's about this much further off again. */
export const CLOSE = 16;
export const FADE = 22;
/** You can't hear anything further off than this. */
export const EARSHOT = 130;
/** How far to one side a sound goes, from 0 (both ears) to 1 (one only). */
export const WIDE = 0.85;

/** How loud something is from here, from 0 to 1, and how far to the right (1) or left (-1). */
export function hear(ear: Ear, x: number, y: number, z: number): { loud: number; side: number } {
  const [dx, dy, dz] = [x - ear.x, y - ear.y, z - ear.z];
  const far = Math.hypot(dx, dy, dz);
  // It fades all the way out by the edge, so nothing cuts off.
  const loud = far >= EARSHOT ? 0 : 2 ** (-Math.max(0, far - CLOSE) / FADE) * Math.min(1, (EARSHOT - far) / 30);
  const right = dx * ear.rightX + dz * ear.rightZ;
  // Right by your ear there's no side to it, so a car driving through you doesn't jump across.
  return { loud, side: WIDE * (right / Math.max(far, 10)) };
}

/** An engine, going by what the car's doing. */
export interface Engine {
  /** In hertz. */
  pitch: number;
  /** How bright and how loud, from 0 to 1. */
  bright: number;
  loud: number;
  /** The roar of the turbo, and the squeal of tires, from 0 to 1. */
  turbo: number;
  squeal: number;
}
/** Hertz standing still, and how much higher for each unit a second. */
export const IDLE_PITCH = 46;
export const PITCH_RISE = 2.1;

/** `gas` is how hard it's pushing, from 0 to 1. Other cars' isn't known, so it's guessed at. */
export function engineOf(car: Pick<CarView, 'boosting' | 'drifting' | 'air' | 'roof' | 'slip'>, speed: number, gas: number): Engine {
  const loose = car.air > 0.1 || car.roof > 0;
  // With its wheels off the ground an engine races.
  const pitch = (IDLE_PITCH + speed * PITCH_RISE) * (loose ? 1.18 : 1) * (car.boosting ? 1.12 : 1);
  const push = Math.max(gas, car.boosting ? 1 : 0);
  const going = Math.min(1, speed / 46);
  return {
    pitch, bright: 0.2 + push * 0.35 + going * 0.45, loud: 0.45 + push * 0.25 + going * 0.3,
    turbo: car.boosting ? 1 : 0,
    squeal: loose ? 0 : car.slip > 0 ? 0.6 : car.drifting ? Math.min(1, speed / 24) : 0,
  };
}

/** Something that's just happened. */
export type What =
  | 'laser' | 'missile' | 'mine' | 'ready' | 'slick' | 'charge' | 'blast' | 'minePop' | 'missilePop' | 'magnet' | 'slip'
  | 'weapon' | 'repair' | 'refill' | 'hurt' | 'landed' | 'crash' | 'bump' | 'thud' | 'wreck' | 'wrecked' | 'back' | 'low'
  | 'count' | 'go' | 'double' | 'last' | 'over';
export interface Cue {
  what: What;
  /** Whose it is, or '' for the game's own. */
  who: string;
  /** Where it is, or null to hear it all round you. */
  at: [number, number, number] | null;
  /** How hard, from 0 to 1. */
  hard: number;
}

/** Below this much health, your car beeps at you now and then. */
export const LOW_HEALTH = 30;
/** Seconds between those beeps. */
export const LOW_EVERY = 2.4;
/** The last this many seconds of the game tick. */
export const LAST_TICKS = 5;
/** Falls that end slower than this land without a thud. */
const SOFT_LANDING = 7;
/** Further apart than this and the two states aren't next to each other, such as after being in the background. */
const LONG_GAP_MS = 400;

/** How hard a crash sounds, from how fast the cars closed in. */
export const crashed = (closing: number) => Math.max(0.15, Math.min(1, (closing - GENTLE) / 32));

/**
 * What to play for the change from one state to the next. Your own shots aren't here: they're heard
 * as you press the button. Nor is anything that carries on, such as engines.
 */
export function cuesBetween(a: State, b: State, me: string): Cue[] {
  const cues: Cue[] = [];
  const add = (what: What, who = '', at: Cue['at'] = null, hard = 1) => cues.push({ what, who, at, hard });
  if (b.at - a.at > LONG_GAP_MS || b.at <= a.at) return cues;

  /** The number on the screen in the countdown. */
  const number = (s: State) => Math.ceil(s.clock - 1);
  if (b.phase === 'ready' && (number(b) < number(a) || a.clock === READY_SECONDS)) add(number(b) >= 1 ? 'count' : 'go');
  if (b.phase === 'play') {
    const passed = (at: number) => a.phase === 'play' && a.clock > at && b.clock <= at;
    if (passed(DOUBLE_SECONDS)) add('double');
    for (let s = 1; s <= LAST_TICKS; s++) if (passed(s)) add('last');
  }
  if (b.phase === 'done' && a.phase === 'play') add('over');
  if (b.phase === 'ready') return cues;

  for (const c of b.cars) {
    const was = a.cars.find((o) => o.id === c.id);
    if (!was) continue;
    const here: Cue['at'] = c.id === me ? null : [c.x, c.y, c.z];
    if (was.wrecked === 0 && c.wrecked > 0) {
      add(c.id === me ? 'wrecked' : 'wreck', c.id, c.id === me ? null : [was.x, was.y, was.z]);
      continue;
    }
    if (was.wrecked > 0 && c.wrecked === 0) add('back', c.id, here);
    if (was.wrecked > 0 || c.wrecked > 0) continue;
    if (c.crashes > was.crashes) add('crash', c.id, here, crashed(c.hit));
    if (c.shot > was.shot) add('hurt', c.id, here);
    if (c.slip > was.slip) add('slip', c.id, here);
    if (c.weapon !== null && was.weapon === null) add('weapon', c.id, here);
    if (c.health > was.health + 4) add('repair', c.id, here);
    if (c.turbo > was.turbo + 8) add('refill', c.id, here);
    if (c.charge > 0 && was.charge === 0) add('charge', c.id, here);
    if (c.pulls !== null && was.pulls === null) add('magnet', c.id, here);
    if (was.air > 0.25 && c.air === 0 && -was.vy > SOFT_LANDING) add('thud', c.id, here, Math.min(1, -was.vy / 30));
    if (c.id !== me) continue;
    if (c.landed > was.landed) add('landed', me);
    if (c.health < LOW_HEALTH && was.health >= LOW_HEALTH) add('low', me);
  }

  const fresh = <T extends readonly unknown[]>(now: readonly T[], then: readonly T[]) => now.filter((n) => !then.some((o) => o[0] === n[0]));
  for (const [, by, x, y, z] of fresh(b.bolts, a.bolts)) if (by !== me) add('laser', by, [x, y, z]);
  for (const [, by, x, y, z] of fresh(b.missiles, a.missiles)) add('missile', by, by === me ? null : [x, y, z]);
  for (const [, by, x, y, z] of fresh(b.mines, a.mines)) add('mine', by, by === me ? null : [x, y, z]);
  for (const [, by, x, y, z] of fresh(b.puddles, a.puddles)) add('slick', by, by === me ? null : [x, y, z]);
  for (const [id, by, x, y, z, ready] of b.mines) if (ready && a.mines.some((m) => m[0] === id && !m[5])) add('ready', by, [x, y, z]);
  const heard = Math.max(0, ...a.booms.map((o) => o.n));
  for (const o of b.booms) if (o.n > heard) add(o.what === 'mine' ? 'minePop' : o.what === 'missile' ? 'missilePop' : 'blast', o.by, [o.x, o.y, o.z]);
  return cues;
}

/** Seconds between beeps for a missile this far from you: quicker as it gets closer. */
export const beepEvery = (far: number) => 0.09 + Math.min(1, far / 90) * 0.36;

/** Whether your car should be beeping at you. */
export const isLow = (c: CarView | undefined) => !!c && c.wrecked === 0 && c.health < LOW_HEALTH;
