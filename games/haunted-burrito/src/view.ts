import { planBites } from './burrito.ts';
import type { Drop, Meal, Side } from './shared.ts';
import { clamp, MEALS, mix } from './shared.ts';
import { FLOOR_ROOM, GHOST_ROOM, HALF_HEIGHT, HALF_LENGTH, SHAPES } from './tuning.ts';

/**
 * The camera. It keeps all that's left of the burrito, the hands and the mouth on screen, tipped or
 * not, and moves in as the burrito gets shorter, so people are drawn bigger. It works on plain
 * numbers, so the tests can check nothing's ever cut off.
 */

/** Pixels to keep clear at each edge of the screen. */
export interface Insets { top: number; right: number; bottom: number; left: number }

/** Where the camera is: the middle of the screen, in units, and how many pixels a unit is. */
export interface Camera {
  /** The middle of the burrito, which it tips around. */
  pivot: number;
  /** The middle of the picture, from the pivot. */
  x: number;
  y: number;
  scale: number;
}

/** How much room the mouth takes past its end of the burrito. */
export const MOUTH_ROOM = 14;
const OTHER_ROOM = 5;
/** The middle of the open mouth past the end, and how far up and down its lips are from there. */
export const LIPS = [5.5, 12.5] as const;
/** From the middle to the outside of the tortilla, with names or fingers past it. */
const SHELL = HALF_HEIGHT + 4.5;
/** Never this much closer than when the burrito's whole. */
const CLOSEST = 1.7;

/** How far each food tips for each bite, whichever way. */
const TILTS = Object.fromEntries(MEALS.map((meal) => [meal, planBites(1, undefined, meal).bites.map((b) => Math.abs(b.tilt))])) as Record<Meal, number[]>;

/** What the camera goes by. */
export interface Subject { left: number; right: number; mouth: Side; bites: number; meal?: Meal; drop?: Drop | null }

/** The box that has to be on screen for this much burrito, from its middle, level, and tipped for the next bite. */
export function boxFor({ left, right, mouth, bites, meal = 'burrito', drop = null }: Subject): { x0: number; x1: number; y0: number; y1: number } {
  const half = (right - left) / 2;
  // On the floor there's no mouth about, and people at both ends.
  if (drop && drop.stage !== 'pickup') return { x0: -half - FLOOR_ROOM - 2.5, x1: half + FLOOR_ROOM + 2.5, y0: -GHOST_ROOM[1] - 0.5, y1: GHOST_ROOM[1] + 0.5 };
  const [x0, x1] = [-half - (mouth === -1 ? MOUTH_ROOM : OTHER_ROOM), half + (mouth === 1 ? MOUTH_ROOM : OTHER_ROOM)];
  const box = { x0, x1, y0: -GHOST_ROOM[1] - 0.5, y1: GHOST_ROOM[1] + 0.5 };
  const full = mouth * TILTS[meal][clamp(bites, 0, TILTS[meal].length - 1)]!;
  // Each end, and the mouth's lips when it's wide open.
  const lips = mouth * (half + LIPS[0]);
  // A taco rocks back the other way first.
  for (const tilt of [-full * SHAPES[meal].rocks, full / 2, full]) {
    for (const [x, high] of [[x0, SHELL], [x1, SHELL], [lips, LIPS[1]]] as const) {
      for (const y of [-high, high]) {
        const across = x * Math.cos(tilt) - y * Math.sin(tilt);
        const down = x * Math.sin(tilt) + y * Math.cos(tilt);
        box.x0 = Math.min(box.x0, across);
        box.x1 = Math.max(box.x1, across);
        box.y0 = Math.min(box.y0, down);
        box.y1 = Math.max(box.y1, down);
      }
    }
  }
  return box;
}

const room = (width: number, height: number, insets: Insets) => ({ across: Math.max(60, width - insets.left - insets.right), down: Math.max(60, height - insets.top - insets.bottom) });

/** The best place for the camera right now. */
export function aim(state: Subject, width: number, height: number, insets: Insets): Camera {
  const { across, down } = room(width, height, insets);
  const fit = (box: ReturnType<typeof boxFor>) => Math.min(across / (box.x1 - box.x0), down / (box.y1 - box.y0));
  const box = boxFor(state);
  const scale = Math.min(fit(box), CLOSEST * fit(boxFor({ left: -HALF_LENGTH, right: HALF_LENGTH, mouth: 1, bites: 0 })));
  return { pivot: (state.left + state.right) / 2, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, scale };
}

/** Moves the camera part of the way, smoothly. */
export function follow(from: Camera | null, to: Camera, dt: number): Camera {
  if (!from) return { ...to };
  const t = 1 - Math.exp(-3.2 * dt);
  return { pivot: mix(from.pivot, to.pivot, t), x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), scale: mix(from.scale, to.scale, t) };
}

/** Where the middle of the picture goes on the screen, in pixels. */
export const middle = (width: number, height: number, insets: Insets): [number, number] => {
  const { across, down } = room(width, height, insets);
  return [insets.left + across / 2, insets.top + down / 2];
};
