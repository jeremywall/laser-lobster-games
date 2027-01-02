import type { Drive } from '../src/physics.ts';
import { IDLE, newBody, stepCar } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { Match } from '../src/match.ts';
import type { Car } from '../src/match.ts';
import { PLAY_SECONDS, STEP_S, TICK_MS } from '../src/tuning.ts';

export const GAS: Drive = { ...IDLE, gas: 1 };

/** A car standing at a spot. */
export const standing = (x: number, z: number, yaw: number, y?: number): Body => {
  const b = newBody(x, z, yaw, 50);
  if (y !== undefined) b.y = y;
  return b;
};

/** Sends a car along its nose at this speed. */
export function rolling<B extends Body>(b: B, speed: number): B {
  b.vx = Math.sin(b.yaw) * speed;
  b.vz = Math.cos(b.yaw) * speed;
  return b;
}

/** Drives for a while, calling `look` after each step. */
export function drive(b: Body, d: Drive, seconds: number, look: (b: Body, t: number) => void = () => {}): void {
  for (let t = 0; t < seconds; t += STEP_S) {
    stepCar(b, d, STEP_S);
    look(b, t);
  }
}

/** A match with the countdown over. Unless it's told otherwise, every pad has a laser blaster on it. */
export function playing(ids = ['a', 'b'], random: () => number = () => 0): Match {
  const m = new Match(ids, random);
  while (m.phase === 'ready') m.tick();
  return m;
}

export function ticks(m: Match, seconds: number, each: () => void = () => {}): void {
  for (let t = 0; t < Math.round((seconds * 1000) / TICK_MS); t++) {
    each();
    m.tick();
  }
}

/** Puts a car somewhere open, standing still unless it's given a speed. */
export function put(c: Car, x: number, z: number, yaw: number, speed = 0): Car {
  Object.assign(c, standing(x, z, yaw));
  return rolling(c, speed);
}

/** Skips to this many seconds left. */
export const skipTo = (m: Match, left: number) => { m.clock = Math.min(PLAY_SECONDS, left); };
