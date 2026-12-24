import type { Air, Office } from './office.ts';
import { TREE_HIGH } from './office.ts';
import {
  BLOWER_REACH, BLOWER_SECONDS, BLOWER_SPEED, BLOWER_WAVE, CAT_EVERY, CAT_SECONDS, CAT_WINDS_UP, CLEANER_SECONDS, SPRINKLER_SECONDS, SURPRISE_WARNS, VACUUM_HIGH, VACUUM_PULL, VACUUM_SECONDS, VACUUM_SPEED, VACUUM_WIDE,
} from './tuning.ts';

/**
 * The surprises: the office cat, the robot vacuum, the sprinklers and the night cleaner's leaf blower. The server says which there are,
 * where and when each woke up, and everything they do after that depends only on the time, so browsers know what the air's doing.
 */

export const SURPRISES = ['cat', 'vacuum', 'sprinklers', 'cleaner'] as const;
export type SurpriseKind = (typeof SURPRISES)[number];
export interface Surprise {
  kind: SurpriseKind;
  /** Which section of the office it's in. The first area is 1. */
  section: number;
  /** Seconds into the race its warning started, or null if it's still to come. */
  at: number | null;
}

export const SURPRISE_LASTS: Record<SurpriseKind, number> = { cat: CAT_SECONDS, vacuum: VACUUM_SECONDS, sprinklers: SPRINKLER_SECONDS, cleaner: CLEANER_SECONDS };

/** What it's up to, and how long it's been at it. */
export function stageOf(s: Surprise, time: number): { stage: 'asleep' | 'warning' | 'going' | 'done'; since: number } {
  if (s.at === null || time < s.at) return { stage: 'asleep', since: 0 };
  const since = time - s.at;
  if (since < SURPRISE_WARNS) return { stage: 'warning', since };
  return since < SURPRISE_WARNS + SURPRISE_LASTS[s.kind] ? { stage: 'going', since: since - SURPRISE_WARNS } : { stage: 'done', since: since - SURPRISE_WARNS - SURPRISE_LASTS[s.kind] };
}

/** On top of its tower. */
export const catAt = (office: Office, s: Surprise) => {
  const { plan, place } = office.sections[s.section]!;
  return { ...place.spot(plan.perch), y: TREE_HIGH };
};
/** How far through its next bat the cat is: up to 1 with its paw going up, and then less than 0 while it rests. */
export const pawAt = (since: number) => {
  const t = since % CAT_EVERY;
  return t <= CAT_WINDS_UP ? t / CAT_WINDS_UP : (t - CAT_WINDS_UP) / (CAT_EVERY - CAT_WINDS_UP) - 1;
};
/** Whether it bats in the `dt` up to `since`. */
export const batsIn = (since: number, dt: number) => Math.floor((since - CAT_WINDS_UP) / CAT_EVERY) > Math.floor((since - dt - CAT_WINDS_UP) / CAT_EVERY);

/** The vacuum drives up and down the middle of the way, starting where it's parked. */
export function vacuumAt(office: Office, s: Surprise, time: number): { x: number; z: number; yaw: number } {
  const { plan, from } = office.sections[s.section]!;
  const { stage, since } = stageOf(s, time);
  const [a, b] = plan.vacuum;
  const span = b - a;
  const driven = (stage === 'going' ? since : stage === 'done' ? VACUUM_SECONDS : 0) * VACUUM_SPEED;
  const lap = driven % (span * 2);
  const back = lap > span;
  const { x, z, yaw } = office.routeAt(from + a + (back ? span * 2 - lap : lap));
  return { x, z, yaw: back ? yaw + Math.PI : yaw };
}

/** Where the night cleaner stands, and which way they're blowing. */
export function cleanerAt(office: Office, s: Surprise, time: number): { x: number; z: number; yaw: number } {
  const { plan, place } = office.sections[s.section]!;
  const [at, to] = [place.spot(plan.cleaner), place.spot(plan.cleaner.to)];
  const { stage, since } = stageOf(s, time);
  const wave = stage === 'going' ? Math.sin((since / BLOWER_SECONDS) * Math.PI * 2) * BLOWER_WAVE : 0;
  return { ...at, yaw: Math.atan2(to.x - at.x, to.z - at.z) + wave };
}
/** How far in front of them the end of the blower is, and how high. */
export const BLOWER = { ahead: 4.5, high: 7.5 };

/** The air the surprises are stirring up right now. */
export function gustsAt(office: Office, surprises: readonly Surprise[], time: number): Air[] {
  const gusts: Air[] = [];
  for (const s of surprises) {
    if (s.kind !== 'vacuum' && s.kind !== 'cleaner') continue;
    const { stage, since } = stageOf(s, time);
    if (stage !== 'going') continue;
    // They take a moment to get going.
    const power = Math.min(1, since / 0.8);
    if (s.kind === 'vacuum') {
      const { x, z } = vacuumAt(office, s, time);
      gusts.push({ kind: 'suck', x, y: 0, z, yaw: 0, radius: VACUUM_WIDE, reach: VACUUM_HIGH, speed: VACUUM_PULL * power });
    } else {
      const { x, z, yaw } = cleanerAt(office, s, time);
      gusts.push({ kind: 'fan', x: x + Math.sin(yaw) * BLOWER.ahead, y: BLOWER.high, z: z + Math.cos(yaw) * BLOWER.ahead, yaw, radius: 7.5, reach: BLOWER_REACH, speed: BLOWER_SPEED * power });
    }
  }
  return gusts;
}
