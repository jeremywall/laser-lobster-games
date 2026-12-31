/**
 * How a player gets about on their feet: where they are in their stride, how long it is, which way it goes, and stepping
 * round to face another way standing still. recorded.ts plays recordings of real people by it, and works out the legs from there.
 *
 * Each browser keeps a `Gait` for every player it draws (bots too), steps it every frame with how
 * far they moved (`stepGait`), and the person model's `pose()` reads the body from it (`recordedPose`, `bodyPose`).
 * It's plain math, so it's tested in test/gait.test.ts.
 *
 * A stride is one full cycle: both feet take a step. Each foot is on the ground for the first share of its cycle (`downAt`),
 * and goes straight back under them at the speed they go along, so it doesn't slide. The rest of the cycle it swings through
 * the air. Faster means longer steps and less time on the ground, with both feet in the air between steps.
 */

// Change these to tune it. Lengths are in units, speeds in units a second, angles in radians.
/** Walking speed (WALK_SPEED in physics.ts): the body motion is its full size at this speed, and bigger sprinting. */
export const BODY_SPEED = 9;
/** How far the body bobs down as each foot plants, at walking speed. */
export const BOB = 0.035;
/**
 * Going at an angle, the legs turn up to this far toward the way they go (or away from it, going backwards). Straight ahead, straight
 * back and straight to the side they don't turn at all, with recordings for each. It changes smoothly all the way round, so there's
 * nowhere for them to flicker between two ways of stepping.
 */
export const LEG_TURN = 0.6;
/** Strides are this much shorter and quicker straight to the side, and straight back, and feet go this much less far on the ground. */
export const SIDE_SHORT = 0.22;
export const BACK_SHORT = 0.1;
export const SHORT_REACH = 1.4;
/** Faster than this is a teleport (respawning, a jump pad's landing), not walking. */
export const TELEPORT_SPEED = 40;

/** How one player is walking. Make one with `newGait` and step it every frame with `stepGait`. */
export interface Gait {
  /** Where they are in their stride, 0 to 1. Leg 0 plants at 0 and leg 1 at a half. */
  phase: number;
  /** How fast they're going over the ground, eased, in units a second. */
  speed: number;
  /** Which way they're going, in their own space: `side` to their left (+x), `ahead` forward (+z). Length 1. */
  side: number;
  ahead: number;
  /** `side` and `ahead`, eased, for leaning that way: it doesn't flip over as they turn straight back. */
  into: [number, number];
  /** Their velocity in their own space, eased: what `speed`, `side` and `ahead` come from. */
  vx: number;
  vz: number;
  /** A slower-easing speed, so stopping can be noticed: `settle` is how much faster they were a moment ago. */
  was: number;
  /** How far the legs are turned toward the way they're going (rotation.y), eased (see LEG_TURN). The upper body still faces the aim. */
  turn: number;
  /** Which way they faced last, or null when they've only just turned up. */
  yaw: number | null;
  /** Standing, how far round each foot points from the way they face: feet stay put as they turn, until they step round. Right first. */
  feet: [number, number];
  /** Which foot is stepping round (or -1), how far through the step it is, 0 to 1, and which way it pointed as it left. */
  round: { foot: -1 | 0 | 1; at: number; from: number };
  /** How long the feet have been left behind, in seconds. */
  behind: number;
  /** How much shorter and quicker their strides are than most people's (under 0, longer and slower), at most OWN_STRIDE either way. */
  own: number;
  /** How many times they've got going from standing about (REST at least), and how long they've stood still so far, in seconds. */
  runs: number;
  rested: number;
}

/** Only stopping for a moment, to go back the other way, isn't standing about. */
const REST = 0.5;


/** People's strides are up to this much shorter or longer than each other's, so a crowd doesn't run in step. */
export const OWN_STRIDE = 0.05;

/** What sets one person's moves apart from the next's, by their place in the lobby. The first is just as recorded. */
export interface Habits { stand: number; swagger: number; stride: number; phase: number; time: number }
export function habitsOf(look: number): Habits {
  // Evenly spread out, however many there are: each one's as far as it can be from the ones before.
  const spread = (by: number) => ((look * by + 0.5) % 1) * 2 - 1;
  return { stand: look, swagger: spread(0.618), stride: spread(0.382) * OWN_STRIDE, phase: (look * 0.618) % 1, time: look * 2.3 };
}

export function newGait(habits?: Habits): Gait {
  return {
    own: habits?.stride ?? 0, runs: 0, rested: 0, phase: habits?.phase ?? 0, speed: 0, side: 0, ahead: 1, into: [0, 1], vx: 0, vz: 0, was: 0, turn: 0, yaw: null, feet: [0, 0], round: { foot: -1, at: 0, from: 0 }, behind: 0,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Strides a second, setting off and flat out. People take a little over two at a run, whatever their speed. */
export const RUN_CADENCE_SLOW = 1.2;
export const RUN_CADENCE = 2.4;
/** How quickly it goes from one to the other: at this speed it's about two thirds of the way there. */
export const RUN_CADENCE_SPEED = 5;
/** Strides never come quicker than this, setting off with a jolt or tiny. */
export const RUN_CADENCE_TOP = 3.2;
/** How far a foot goes back under them while it's on the ground, setting off, for each unit a second of speed, and at most. */
export const RUN_REACH = 0.62;
export const RUN_REACH_GAIN = 0.043;
export const RUN_REACH_TOP = 1.02;
/** Up or down a slope it goes this much less far for each unit the slope rises over one along, as far as the leg can reach. */
export const RUN_REACH_STEEP = 0.65;
/** A foot is never on the ground for more than this share of a stride. */
export const RUN_DOWN_TOP = 0.46;

/** How far the body goes in one stride at this speed, `short` (see shortness) being how much shorter than running ahead. */
export function runStride(speed: number, short = 0): number {
  return ((1 - short) * speed) / (RUN_CADENCE - (RUN_CADENCE - RUN_CADENCE_SLOW) * Math.exp(-speed / RUN_CADENCE_SPEED));
}

/** The share of a stride each foot is on the ground at this speed, on ground this steep (how far it rises for each unit along). */
export function downAt(speed: number, steep = 0, short = 0): number {
  const reach = Math.min(RUN_REACH_TOP, RUN_REACH + RUN_REACH_GAIN * speed) * (1 - RUN_REACH_STEEP * Math.min(1, Math.abs(steep))) * (1 - SHORT_REACH * short);
  return Math.min(RUN_DOWN_TOP, reach / Math.max(1e-6, runStride(speed, short)));
}

/** How much of each way of going there is, adding up to 1: ahead, back, to the left and to the right, as the turned legs see it. */
export function waysOf(g: Gait): { ahead: number; back: number; left: number; right: number } {
  const [c, s] = [Math.cos(g.turn), Math.sin(g.turn)];
  const [side, ahead] = [g.side * c - g.ahead * s, g.side * s + g.ahead * c];
  const across = side * side;
  return { ahead: ahead > 0 ? 1 - across : 0, back: ahead > 0 ? 0 : 1 - across, left: side > 0 ? across : 0, right: side > 0 ? 0 : across };
}

/** How much shorter their strides are for going sideways or back, and for being theirs. */
export function shortness(g: Gait): number {
  const { back, left, right } = waysOf(g);
  return (left + right) * SIDE_SHORT + back * BACK_SHORT + g.own;
}

// --- Turning on the spot ---

/** Past this far round from the way they face, a foot steps round straight away. A smaller turn waits until they've stopped turning. */
export const TURN_FAR = 0.6;
export const TURN_NEAR = 0.12;
export const TURN_WAIT = 0.3;
/** How long a foot takes to step round, in seconds: about as long as in CMU's recordings of turning in place (69_16). Turning fast, it's quicker. */
export const TURN_STEP = 0.24;
/** Feet never point further round than this from the way they face, however fast they spin. */
export const TURN_MOST = 1.1;

/** Keeps standing feet where they are as they turn by `by`, and steps them round one at a time. */
function stepRound(g: Gait, by: number, dt: number): void {
  const { feet, round } = g;
  const planted = 1 - stepping(g);
  for (const foot of [0, 1] as const) feet[foot] = clamp(feet[foot] - by, -TURN_MOST, TURN_MOST) * (planted > 0.02 ? 1 : 0);
  if (planted <= 0.02) {
    round.foot = -1;
    g.behind = 0;
    return;
  }
  // Setting off, whatever's left of a turn goes with the first step.
  if (planted < 0.98) for (const foot of [0, 1] as const) feet[foot] *= Math.exp(-12 * dt);
  const worst = Math.abs(feet[0]) > Math.abs(feet[1]) ? 0 : 1;
  const far = Math.abs(feet[worst]);
  g.behind = far > TURN_NEAR && Math.abs(by) < 0.5 * dt ? g.behind + dt : far > TURN_NEAR ? g.behind : 0;
  if (round.foot < 0 && (far > TURN_FAR || g.behind > TURN_WAIT)) Object.assign(round, { foot: worst, at: 0, from: feet[worst] });
  if (round.foot < 0) return;
  const foot = round.foot === 0 ? 0 : 1;
  // It goes to where they face now, and the next one goes when it's there.
  round.at = Math.min(1, round.at + (dt / TURN_STEP) * (1 + 1.5 * clamp((far - TURN_FAR) / (TURN_MOST - TURN_FAR), 0, 1)));
  round.from = clamp(round.from - by, -TURN_MOST, TURN_MOST);
  feet[foot] = round.from * (1 - round.at * round.at * (3 - 2 * round.at));
  if (round.at >= 1) {
    round.foot = -1;
    // The other follows without waiting.
    if (Math.abs(feet[1 - foot as 0 | 1]) > TURN_NEAR) g.behind = TURN_WAIT + dt;
  }
}

/**
 * Moves a gait on a frame: they went `dx`, `dz` across the ground (in the world) in `dt` seconds,
 * facing `yaw` (as the model's rotation.y). `scale` is how big they are (see mushrooms.ts): the bigger, the longer their strides.
 */
export function stepGait(g: Gait, dx: number, dz: number, yaw: number, dt: number, scale = 1): void {
  if (dt <= 0) return;
  let vx = 0;
  let vz = 0;
  if (Math.hypot(dx, dz) / dt < TELEPORT_SPEED) {
    // Into their own space: turned back by their yaw.
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    vx = (dx * c - dz * s) / dt / scale;
    vz = (dx * s + dz * c) / dt / scale;
  }
  // Eased over about a sixth of a second, so starting, stopping and turning round blend.
  const ease = 1 - Math.exp(-6 * dt);
  g.vx += (vx - g.vx) * ease;
  g.vz += (vz - g.vz) * ease;
  g.speed = Math.hypot(g.vx, g.vz);
  if (stepping(g) < 0.05) g.rested += dt;
  else if (stepping(g) >= 1) {
    if (g.rested > REST) g.runs++;
    g.rested = 0;
  }
  g.was += (g.speed - g.was) * (1 - Math.exp(-3 * dt));
  if (g.speed > 0.2) {
    g.side = g.vx / g.speed;
    g.ahead = g.vz / g.speed;
    const lean = 1 - Math.exp(-10 * dt);
    g.into[0] += (g.side - g.into[0]) * lean;
    g.into[1] += (g.ahead - g.into[1]) * lean;
  }
  // How far round from straight ahead they're going: twice round for the legs, so they face the way they go at every diagonal.
  const turn = LEG_TURN * 2 * g.side * g.ahead * stepping(g);
  g.turn += (turn - g.turn) * (1 - Math.exp(-8 * dt));
  const by = g.yaw === null ? 0 : Math.atan2(Math.sin(yaw - g.yaw), Math.cos(yaw - g.yaw));
  g.yaw = yaw;
  stepRound(g, by, dt);
  // By how far they really went and not the eased speed, so a foot on the ground stays put as they speed up and slow down.
  const went = Math.max(0, vx * g.side + vz * g.ahead) * dt;
  const ran = g.speed > 0.05 ? Math.min(RUN_CADENCE_TOP * dt, went / runStride(g.speed, shortness(g))) : 0;
  g.phase = (g.phase + ran) % 1;
}

/** 0 standing still to 1 walking along: how much of the walk shows. */
export function stepping(g: Gait): number {
  const t = clamp(g.speed / 4, 0, 1);
  return t * t * (3 - 2 * t);
}

/** How much they're stopping: 1 just after a run comes to a halt, easing off over a moment. */
export function settle(g: Gait): number {
  return clamp((g.was - g.speed) / BODY_SPEED, 0, 1);
}

/** How the body moves with the steps. All of it is 0 standing still. */
export interface BodyPose {
  /** Up and down: lowest as each foot plants, and a dip as they stop. */
  bob: number;
  /** Rolled side to side over the planted foot (rotation.z). */
  sway: number;
  /** The hips turned with the leg that's forward (rotation.y); the shoulders turn the other way. */
  twist: number;
  /** Leant into the way they're going: forward (rotation.x) and sideways (rotation.z). */
  lean: number;
  tilt: number;
  /** A nod with each step, for the arms and gun: 1 as each foot plants, -1 between. */
  step: number;
  /** 0 standing still to 1 walking, more sprinting: how big the body motion is. */
  size: number;
}

export function bodyPose(g: Gait): BodyPose {
  const size = clamp(g.speed / BODY_SPEED, 0, 1.5) * stepping(g);
  const step = Math.cos(4 * Math.PI * g.phase);
  // Bigger and bouncier sprinting.
  const bob = -BOB * size * (1 + 0.3 * size) * (1 + step) / 2 - 0.06 * settle(g);
  // About where leg 0's foot is: in front as it plants at 0, behind at a half.
  const leg0 = Math.cos(2 * Math.PI * g.phase);
  return {
    bob,
    sway: 0.045 * size * Math.sin(2 * Math.PI * g.phase),
    twist: 0.22 * size * leg0 * g.ahead,
    // Stopping, they rock back a touch.
    lean: 0.05 * size * g.ahead - 0.08 * settle(g),
    tilt: -0.05 * size * g.side,
    step,
    size,
  };
}
