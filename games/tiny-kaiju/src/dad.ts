import type { DadStage } from './shared.ts';
import { LOOK_SECONDS, PAUSE_CHANCE, PAUSE_SECONDS, QUIET_SECONDS, ROUND_SECONDS, STEPS_SECONDS, VISIT_GAP, VISITS } from './tuning.ts';

/** When Dad comes down the stairs. Browsers are never told what's still to come. */
export interface Visit {
  /** When his footsteps start, in seconds after "go". */
  starts: number;
  /** Whether he looks in, or only stops at the door. */
  looks: boolean;
  /** How long he looks or stops for, once the footsteps are over. */
  lasts: number;
}

export const endOf = (v: Visit) => v.starts + STEPS_SECONDS + v.lasts;

/** Two or three visits at random times, never at the very beginning or end, with a breather in between. */
export function planVisits(random: () => number): Visit[] {
  const count = VISITS[Math.floor(random() * VISITS.length)]!;
  const visits = Array.from({ length: count }, (): Visit => {
    const looks = random() >= PAUSE_CHANCE;
    return { starts: 0, looks, lasts: looks ? LOOK_SECONDS[0] + random() * (LOOK_SECONDS[1] - LOOK_SECONDS[0]) : PAUSE_SECONDS };
  });
  if (!visits.some((v) => v.looks)) visits[Math.floor(random() * count)] = { starts: 0, looks: true, lasts: LOOK_SECONDS[0] };
  // Whatever time's left over is split up at random before, between and after them.
  const spare = ROUND_SECONDS - QUIET_SECONDS * 2 - VISIT_GAP * (count - 1) - visits.reduce((sum, v) => sum + endOf(v), 0);
  const cuts = visits.map(() => random() * spare).sort((a, b) => a - b);
  let used = QUIET_SECONDS;
  visits.forEach((v, i) => {
    v.starts = used + cuts[i]!;
    used += STEPS_SECONDS + v.lasts + VISIT_GAP;
  });
  return visits;
}

/** What he's doing `since` seconds after "go". */
export function dadAt(visits: readonly Visit[], since: number): { n: number; stage: DadStage; left: number; started: number } | null {
  const i = visits.findIndex((v) => since >= v.starts && since < endOf(v));
  const v = visits[i];
  if (!v) return null;
  const opens = v.starts + STEPS_SECONDS;
  return since < opens ? { n: i + 1, stage: 'steps', left: opens - since, started: v.starts } : { n: i + 1, stage: v.looks ? 'look' : 'pause', left: endOf(v) - since, started: opens };
}
