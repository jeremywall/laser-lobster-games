/**
 * Which recording each clip comes from, and which of its frames. This is the list to change to make a clip from
 * something else: then run convert.ts (see "Motion capture" in DESIGN.md).
 *
 * Frames are at 120 a second. Frame 0 is the T-pose at the start of every recording, never part of a clip.
 */

export interface Recipe {
  /** The recording's name in the CMU database: the subject, then the trial. */
  recording: string;
  /** What CMU's index says it is. */
  about: string;
  /** The first frame, and the frame it starts over at. */
  from: number;
  to: number;
  /** For running: the frames each foot lands and leaves the ground at, from `from` on. `to` is the foot that lands at `from` landing again. */
  steps?: { right: [number, number]; left: [number, number] };
}

export const RECIPES: Record<string, Recipe> = {
  stand: { recording: '77_02', about: 'standing', from: 61, to: 841 },
  jog: { recording: '35_22', about: 'run/jog', from: 10, to: 98, steps: { right: [10, 38], left: [55, 81] } },
  sprint: { recording: '104_37', about: 'RunThrough', from: 36, to: 126, steps: { left: [36, 62], right: [82, 106] } },
};

/** Where a recording is kept, in the BVH version by Bruce Hahne. */
export const addressOf = (recording: string): string =>
  `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/${recording.split('_')[0]!.padStart(3, '0')}/${recording}.bvh`;
