import { clamp } from './math.ts';

/**
 * The big wave. The sea pulls back while the horn sounds, then the wave rolls in over the beach, and drains away with
 * everything that was on it. All of it is worked out from the seconds since the horn, so only that is sent. Every `sea` here
 * is that number, or less than 0 if there's no wave.
 */

/** The sand ends and the sea begins here, when there's no wave. */
export const SHORE_Z = 14;
/** The wave gets this far up the beach: over the towels, and short of the picnic tables. */
export const WASH_Z = -21;
/** The warning, from the horn to when it gets to where gulls can fly. */
export const WARN_SECONDS = 5;
/** It's all over by now, apart from what's floating. */
export const WAVE_SECONDS = 14;
/** How far out it's come from by the end of the warning, and how long it takes from there to the top of the beach. */
const FROM_Z = 64;
const RUN = 3.4;
/** It slows down as it runs up the beach. */
const SLOWING = 1.6;
/** It starts draining away now, and takes this long. */
export const DRAIN_FROM = 9.2;
export const DRAIN = 4;
/** How far back the sea goes first, and how high the wave and the water behind it are. */
const PULL_BACK = 22;
const CREST = 4.2;
const FLOOD = 1.7;

const smooth = (t: number) => t * t * (3 - 2 * t);
const share = (t: number, from: number, lasts: number) => clamp((t - from) / lasts, 0, 1);

/** Where the top of the wave is. */
export function crestAt(sea: number): number {
  if (sea <= WARN_SECONDS) return FROM_Z + (WARN_SECONDS - sea) * 38;
  return FROM_Z - (FROM_Z - WASH_Z) * (1 - (1 - share(sea, WARN_SECONDS, RUN)) ** SLOWING);
}
/** When the wave gets to somewhere, in seconds since the horn. Infinity if it never does. */
export function reaches(z: number): number {
  if (z <= WASH_Z) return Infinity;
  return WARN_SECONDS + RUN * (1 - (1 - clamp((FROM_Z - z) / (FROM_Z - WASH_Z), 0, 1)) ** (1 / SLOWING));
}
/** How far what's been washed away has got, from 0 (still where the wave found it) to 1 (out at sea). */
export const drained = (sea: number) => smooth(share(sea, DRAIN_FROM, DRAIN));

/** Where the edge of the water is. */
export function waterline(sea: number): number {
  if (sea < 0 || sea >= WAVE_SECONDS) return SHORE_Z;
  if (sea >= DRAIN_FROM) return WASH_Z + (SHORE_Z - WASH_Z) * drained(sea);
  const pulled = SHORE_Z + PULL_BACK * smooth(share(sea, 0, 4));
  return sea > WARN_SECONDS ? Math.min(pulled, crestAt(sea)) : pulled;
}

/** How high the water is above its usual level somewhere: 0 on dry sand and on a calm sea. */
export function surfaceAt(z: number, sea: number): number {
  if (sea <= 0 || sea >= WAVE_SECONDS) return 0;
  const line = waterline(sea);
  if (z <= line) return 0;
  const crest = crestAt(sea);
  // Lower the further up the beach it's got, and gone soon after it stops.
  const tall = CREST * (0.35 + 0.65 * share(crest, WASH_Z, SHORE_Z - WASH_Z)) * (1 - share(sea, WARN_SECONDS + RUN, 0.8));
  const flood = crest < z ? FLOOD * share(sea, WARN_SECONDS, 0.8) * (1 - share(sea, DRAIN_FROM, DRAIN + 0.6)) * clamp((z - line) / 14, 0, 1) : 0;
  return Math.max(flood, tall * Math.exp(-(((z - crest) / 5) ** 2)));
}
