import { MAX_HP, MAX_SHIELD } from './shared.ts';

/**
 * The disco storm: for one zone stage, the zone outside the safe circle stops hurting and heals
 * instead. It never moves or grows the circle, and when the stage ends the zone hurts again.
 *
 * A zone stage is one row of ZONE_STAGES in match.ts: the wait after the last shrink, then the
 * shrink itself. So it starts when the circle stops shrinking and ends when it next stops.
 */

/** How many games have one. It can happen on any map. */
export const DISCO_CHANCE = 1 / 5;
/** Which zone stages (index into ZONE_STAGES) it can take over: the 2nd and the 3rd. */
export const DISCO_STAGES = [1, 2];
/** With the storm turned off (a beta test option) there are no stages, so a forced one lasts this long: what's left of the first stage in a normal game. Then it heals everyone, wherever they are. */
export const DISCO_LASTS = 95;
/** Outside the safe circle while it's on, health and shield a second. */
export const DISCO_HEAL = 5;
export const DISCO_SHIELD = 3;
/** The toast that tells everyone to get back in, this many seconds before it ends. */
export const DISCO_WARN = 10;
/** The dance music's tempo, in beats a minute. Dancers bob to it too. */
export const DISCO_BPM = 120;

/** [starts shrinking, stops shrinking, radius after, damage a second outside until then] */
type Stage = readonly [number, number, number, number];

/**
 * Whether this game has a disco storm, and which stage: [seconds into the fight it starts,
 * seconds it ends], or null.
 */
export function discoStage(stages: readonly Stage[], random: () => number): [number, number] | null {
  if (random() >= DISCO_CHANCE) return null;
  const pick = DISCO_STAGES[Math.floor(random() * DISCO_STAGES.length)]!;
  return [stages[pick - 1]?.[1] ?? 0, stages[pick]![1]];
}

/** When the zone stage that `t` seconds into the fight falls in ends. */
export function stageEnds(stages: readonly Stage[], t: number): number {
  for (const [, to] of stages) if (t < to) return to;
  return Infinity;
}

/** What the disco storm does to someone out in it for `dt` seconds: health, then shield, up to full. */
export function discoHeal(p: { hp: number; shield: number }, dt: number): void {
  p.hp = Math.min(MAX_HP, p.hp + DISCO_HEAL * dt);
  p.shield = Math.min(MAX_SHIELD, p.shield + DISCO_SHIELD * dt);
}
