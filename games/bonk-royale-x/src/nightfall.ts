/**
 * The Forest's nightfall: in some Forest games dusk comes partway through the fight, the sky
 * turns orange and then deep blue, and the forest stays dark for the rest of the game. Fireflies
 * drift through the trees, players keep a faint glow so nobody is invisible, and bots see a
 * little less far. It never counts toward winning and doesn't end the game. The server decides
 * when; `Match` keeps the clock and each state carries how far into dusk it is.
 */

// Change these to tune it. Times are in seconds into the fight, unless it says otherwise.
/** How often a Forest game has it. Other maps never do. */
export const NIGHT_CHANCE = 1 / 3;
/** Dusk starts at a random moment in this stretch: never in the first 30 s. */
export const NIGHT_WINDOW: [number, number] = [30, 200];
/** How long dusk takes, from day to full night. */
export const NIGHT_DUSK = 10;
/** How far bots see at full night, as a share of their daytime sight. */
export const NIGHT_SIGHT = 0.7;
/** The share of the dusk (from its start) that the sky stays orange, before it turns deep blue. */
export const NIGHT_ORANGE = 0.45;
/** Muzzle flashes at night are this many times brighter than by day. */
export const NIGHT_FLASH = 1.6;

/** Picks a moment for dusk, or Infinity if this game has none. Only the Forest ever has one. */
export function nightMoment(kind: string, random: () => number): number {
  // Always two rolls on the Forest, so the rolls after it don't depend on whether it came.
  const comes = kind === 'forest' && random() < NIGHT_CHANCE;
  const at = NIGHT_WINDOW[0] + random() * (NIGHT_WINDOW[1] - NIGHT_WINDOW[0]);
  return comes ? at : Infinity;
}

/** How dark it is `since` seconds after dusk began: 0 in the day, 1 at full night, and it stays there. */
export function darkness(since: number): number {
  if (!(since > 0)) return 0;
  const t = Math.min(1, since / NIGHT_DUSK);
  return t * t * (3 - 2 * t);
}

/** How far a bot sees, as a share of its daytime sight, when it's this dark (0 to 1). */
export function sightAt(dark: number): number {
  return 1 - (1 - NIGHT_SIGHT) * dark;
}
