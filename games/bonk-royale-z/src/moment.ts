/**
 * What's on screen at one moment: which two updates everyone else is drawn between, and how each of them is posed.
 * playback.ts says which moment that is: 0.1 s ago on a steady connection, and longer on a bumpy one.
 */
import { clamp } from './physics.ts';
import { DELAY_MS } from './playback.ts';
import { TICK_MS } from './shared.ts';
import type { PlayerView, State } from './shared.ts';

/** An update, at its time on the server's clock. */
export interface Update<S = State> { at: number; state: S }

/** The two updates either side of `when`, and how far from `a` to `b` it is. Past the newest, carry on in a straight line for up to one tick. */
export function around<S>(history: readonly Update<S>[], when: number): { a: S; b: S; t: number } {
  let i = history.findIndex((h) => h.at >= when);
  if (i === -1) i = history.length - 1;
  const b = history[i]!;
  const a = history[i - 1] ?? b;
  const gap = b.at - a.at;
  return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + TICK_MS / gap) : 1 };
}

/**
 * The update whole moves start from, with `when` on screen: the newest one on a steady connection. Moves such as falling
 * down and sitting in a vehicle start that little bit before the person's drawn to get there, and blend in. When everyone's
 * drawn further in the past this is an older update, so they start no earlier than that, and nobody sits down while they're still running.
 */
export function leadOf<S>(history: readonly Update<S>[], when: number): S {
  return (history.findLast((h) => h.at <= when + DELAY_MS) ?? history[0]!).state;
}

/**
 * Someone else, posed to go with where they're drawn. `now` is the newest we've heard, `lead` is them in `leadOf`'s update, and
 * `then` as they were at the moment on screen. Whether they're still in, their health, what they hold, and bubbles are always the newest.
 */
export function posed(now: PlayerView, lead: PlayerView | undefined, then: PlayerView | undefined): PlayerView {
  const still = (p: PlayerView | undefined): p is PlayerView => !!p && !p.hidden && (p.alive || p.down > 0);
  // Knocked out, they fall over where they are straight away.
  if (!still(now)) return now;
  const from = still(lead) ? lead : now;
  const on = still(then) && then.alive ? then : now;
  return {
    ...now,
    alive: from.alive, down: from.down, helper: from.helper, help: from.help,
    riding: from.riding, washed: from.washed, driving: from.driving, passenger: from.passenger,
    // A dance that's stopped, by being hit or anything else, stops straight away.
    dance: now.dance && from.dance,
    sliding: on.sliding, sprinting: on.sprinting, gliding: on.gliding,
  };
}
