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
  /** In the air, where the game says how high they are; or on the ground, ending up down on it or up on their feet, or on them the whole time. */
  kind: 'air' | 'fall' | 'land' | 'getup' | 'swing';
}

/** A dance on the spot, played round and round. */
export interface LoopRecipe {
  recording: string;
  about: string;
  from: number;
  /** The frame it starts over at. */
  to: number;
  /** Over this many frames before `to` it melts into the ones before `from`, so it joins up. */
  melt: number;
}

export const RECIPES: Record<string, Recipe> = {
  stand: { recording: '77_02', about: 'standing', from: 61, to: 841 },
  proud: { recording: '137_41', about: 'Strong Man Wait', from: 2230, to: 3034 },
  loose: { recording: '113_21', about: 'Standing Still', from: 500, to: 1036 },
  ready: { recording: '77_03', about: 'ready stance', from: 393, to: 919 },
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
  chop: { recording: '79_01', about: 'chopping wood', from: 304, to: 368, kind: 'swing' },
};

export const LOOP_RECIPES: Record<string, LoopRecipe> = {
  bounce: { recording: '22_16', about: 'synchronized jumping jacks', from: 64, to: 198, melt: 16 },
  spin: { recording: '05_11', about: 'dance - sideways steps, pirouette', from: 112, to: 428, melt: 44 },
  twist: { recording: '141_12', about: 'Dance, Twist', from: 246, to: 408, melt: 24 },
  groove: { recording: '93_03', about: 'charleston_01', from: 100, to: 260, melt: 24 },
  cheer: { recording: '79_69', about: 'very happy', from: 164, to: 440, melt: 36 },
  haunt: { recording: '54_10', about: 'ghost (human subject)', from: 3762, to: 4288, melt: 60 },
};

/** Where a recording is kept, in the BVH version by Bruce Hahne. */
export const addressOf = (recording: string): string =>
  `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/${recording.split('_')[0]!.padStart(3, '0')}/${recording}.bvh`;
