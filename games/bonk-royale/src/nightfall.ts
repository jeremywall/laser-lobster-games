/**
 * The Forest's nightfall: in some Forest games, partway through the fight, the sky turns orange,
 * then deep blue, and the forest stays dark for the rest of the game. Fireflies drift through the
 * trees, people glow faintly so nobody is invisible, and muzzle flashes give shooters away. Bots
 * see a bit less far in the dark. It never hurts anyone and never ends the game.
 *
 * The server decides when; states carry when dusk began, so every browser darkens together. How it
 * looks is up to each browser (see the night look in client.ts and world.ts).
 */

// Change these to tune it. Times are in seconds.
/** How often a Forest game has it. Other maps never do. */
export const NIGHT_CHANCE = 1 / 3;
/** Dusk starts at a random moment in this stretch of the fight: never in the first 30 s. */
export const NIGHT_WINDOW: [number, number] = [30, 200];
/** How long dusk takes, from the first orange to full night. */
export const DUSK = 10;
/** At night, bots notice people this much as far away as in the day. */
export const NIGHT_SIGHT = 0.7;

/** Seconds into the fight that dusk starts, or Infinity if this game has none. Only the Forest ever has it. */
export function nightMoment(kind: string, random: () => number): number {
  if (kind !== 'forest' || random() >= NIGHT_CHANCE) return Infinity;
  return NIGHT_WINDOW[0] + random() * (NIGHT_WINDOW[1] - NIGHT_WINDOW[0]);
}

/** How dark it is, `since` seconds after dusk began: 0 before, easing to 1 over DUSK, then 1 for good. */
export function darkAt(since: number): number {
  if (!(since > 0)) return 0;
  if (since >= DUSK) return 1;
  const t = since / DUSK;
  return t * t * (3 - 2 * t);
}

/**
 * How orange the sky is, `since` seconds after dusk began: a sunset glow that comes up over the
 * first part of dusk, peaks a third of the way in, and is gone by full night.
 */
export function sunsetAt(since: number): number {
  if (!(since > 0) || since >= DUSK) return 0;
  const t = since / DUSK;
  return t < 1 / 3 ? Math.sin((t * 3 * Math.PI) / 2) : Math.cos(((t - 1 / 3) * 1.5 * Math.PI) / 2);
}

/** How far a bot notices people at this darkness, from how far it does in the day. */
export function sightIn(dark: number, day: number): number {
  return day * (1 - (1 - NIGHT_SIGHT) * Math.min(1, Math.max(0, dark)));
}

/**
 * Nightfall has two looks, made by two Claude models from the same issue, so they can be compared
 * in play: Opus's (night.ts and the night in world.ts) and Sonnet's (night-sonnet.ts). The
 * gameplay is the same for both; only the drawing differs. A game with nightfall gets one of them.
 */
export const NIGHT_LOOKS = ['opus', 'sonnet'] as const;
export type NightLook = (typeof NIGHT_LOOKS)[number];

/** Picks a game's look: a coin toss. */
export function nightLookOf(random: () => number): NightLook {
  return random() < 0.5 ? 'opus' : 'sonnet';
}
