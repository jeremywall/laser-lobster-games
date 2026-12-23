/**
 * Controller rumble: the pad shakes when you're shot, blown or knocked about, even when your
 * shield or armor soaks it all up and you lose no health, and when your mallet lands on something.
 *
 * `rumbleFor` works on plain numbers, so the tests can run it without a browser. `shakePads`
 * hands the shake to every connected pad that can rumble; the rest, and browsers without
 * rumble, just ignore it.
 */
import type { State } from './shared.ts';

/** How hard each motor shakes, 0 to 1, and for how long. */
export interface Shake {
  /** The big, slow motor. */
  strong: number;
  /** The small, fast motor. */
  weak: number;
  ms: number;
}

/** Hits this big or bigger shake as hard as a pad can. A sniper shot is 90. */
export const RUMBLE_FULL_HIT = 60;
/** The lightest hit (anything that touches you, even for 0 damage)... */
export const RUMBLE_TAP: Shake = { strong: 0.25, weak: 0.45, ms: 90 };
/** ...and the heaviest. Sizes in between are mixed by damage. */
export const RUMBLE_HEAVY: Shake = { strong: 1, weak: 1, ms: 350 };
/** Blown away by the giant pigeon's gust, which does no damage. */
export const RUMBLE_GUST: Shake = { strong: 0.5, weak: 0.8, ms: 300 };
/** Caught by the tsunami, which does no damage. */
export const RUMBLE_WASH: Shake = { strong: 0.8, weak: 1, ms: 600 };

/** Your own mallet landing on something: a short, solid thunk. */
export const RUMBLE_BONK: Shake = { strong: 0.6, weak: 0.4, ms: 130 };

/** Caught in a bubble, which does no damage by itself: a soft wobble. */
export const RUMBLE_CAUGHT: Shake = { strong: 0.3, weak: 0.7, ms: 250 };

/** Launching someone with a vehicle, and running it into something hard: that's harder the faster it was. */
export const RUMBLE_RAM: Shake = { strong: 0.5, weak: 0.6, ms: 160 };
export const RUMBLE_CRASH: Shake = { strong: 0.9, weak: 0.6, ms: 220 };

/** How the pad should shake for what happened to you this tick, or null for not at all. */
export function rumbleFor(state: Pick<State, 'hits' | 'gusts' | 'washes' | 'bonks'> & Partial<Pick<State, 'catches' | 'rams' | 'crashes' | 'players'>>, me: string): Shake | null {
  const shakes: Shake[] = [];
  for (const [, on, damage] of state.hits) {
    if (on !== me) continue;
    const k = Math.max(0, Math.min(1, damage / RUMBLE_FULL_HIT));
    const mix = (a: number, b: number) => a + (b - a) * k;
    shakes.push({
      strong: mix(RUMBLE_TAP.strong, RUMBLE_HEAVY.strong),
      weak: mix(RUMBLE_TAP.weak, RUMBLE_HEAVY.weak),
      ms: Math.round(mix(RUMBLE_TAP.ms, RUMBLE_HEAVY.ms)),
    });
  }
  if (state.gusts.includes(me)) shakes.push(RUMBLE_GUST);
  if (state.bonks.some(([by]) => by === me)) shakes.push(RUMBLE_BONK);
  if (state.catches?.some(([, on]) => on === me)) shakes.push(RUMBLE_CAUGHT);
  if (state.rams?.some(([by]) => by === me)) shakes.push(RUMBLE_RAM);
  const mine = state.players?.find((p) => p.id === me);
  const ride = mine ? Math.max(mine.driving, mine.passenger) : -1;
  if (ride >= 0 && state.crashes?.some(([id]) => id === ride)) shakes.push(RUMBLE_CRASH);
  if (state.washes.includes(me)) shakes.push(RUMBLE_WASH);
  if (shakes.length === 0) return null;
  return {
    strong: Math.max(...shakes.map((s) => s.strong)),
    weak: Math.max(...shakes.map((s) => s.weak)),
    ms: Math.max(...shakes.map((s) => s.ms)),
  };
}

type Rumbler = { vibrationActuator?: { playEffect?: (type: string, options: object) => Promise<unknown> } | null };

/** Shakes every connected controller that can. Browsers only offer controllers to secure pages. */
export function shakePads(shake: Shake): void {
  let pads: readonly (Gamepad | null)[] = [];
  try { pads = navigator.getGamepads?.() ?? []; } catch { return; }
  for (const pad of pads) {
    const actuator = (pad as (Gamepad & Rumbler) | null)?.vibrationActuator;
    try {
      actuator?.playEffect?.('dual-rumble', {
        duration: shake.ms, startDelay: 0, strongMagnitude: shake.strong, weakMagnitude: shake.weak,
      })?.catch(() => {});
    } catch { /* This pad can't rumble. */ }
  }
}
