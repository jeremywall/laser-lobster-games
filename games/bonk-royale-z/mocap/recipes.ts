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
  /**
   * For running: the frames each foot lands and leaves the ground at, from `from` on. `to` is the foot that lands at `from` landing again.
   * Going any way but ahead, they walked, so the times can overlap. */
  steps?: { right: [number, number]; left: [number, number] };
  /** Which way they go, from the way they face: ahead if it doesn't say. */
  goes?: 'ahead' | 'back' | 'left' | 'right';
}

/** A whole move, played from start to end. */
export interface MoveRecipe {
  recording: string;
  about: string;
  from: number;
  to: number;
  /** In the air, where the game says how high they are; or on the ground, ending up down on it or up on their feet. */
  kind: 'air' | 'fall' | 'land' | 'getup';
}

export const RECIPES: Record<string, Recipe> = {
  stand: { recording: '77_02', about: 'standing', from: 61, to: 841 },
  jog: { recording: '35_22', about: 'run/jog', from: 10, to: 98, steps: { right: [10, 38], left: [55, 81] } },
  sprint: { recording: '16_46', about: 'run/jog', from: 19, to: 101, steps: { right: [19, 45], left: [61, 85] } },
  back: { recording: '141_31', about: 'Walk Backwards', from: 103, to: 166, steps: { right: [103, 130], left: [133, 160] }, goes: 'back' },
  left: { recording: '141_33', about: 'Walk Sideways, Foot to Foot', from: 717, to: 786, steps: { left: [717, 748], right: [746, 785] }, goes: 'left' },
  right: { recording: '141_33', about: 'Walk Sideways, Foot to Foot', from: 283, to: 345, steps: { right: [283, 308], left: [303, 344] }, goes: 'right' },
};

export const MOVE_RECIPES: Record<string, MoveRecipe> = {
  hop: { recording: '16_03', about: 'high jump', from: 181, to: 250, kind: 'air' },
  leap: { recording: '127_21', about: 'Run Jump Stop Run', from: 80, to: 131, kind: 'air' },
  land: { recording: '16_03', about: 'high jump', from: 253, to: 321, kind: 'land' },
  crash: { recording: '82_04', about: 'Jump off ledge', from: 303, to: 583, kind: 'land' },
  fall: { recording: '90_18', about: 'RugPullFall', from: 62, to: 170, kind: 'fall' },
  getup: { recording: '140_08', about: 'Get Up From Ground Laying on Back', from: 143, to: 662, kind: 'getup' },
};

/** Where a recording is kept, in the BVH version by Bruce Hahne. */
export const addressOf = (recording: string): string =>
  `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/${recording.split('_')[0]!.padStart(3, '0')}/${recording}.bvh`;
