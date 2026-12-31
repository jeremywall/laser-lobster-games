/**
 * How a player walks and runs. Running forward and standing are recordings of real people, played by recorded.ts: this keeps where they
 * are in their stride, and how long it is. Going backwards and sideways are worked out here: the steps their legs take, and the bob, sway and twist of their
 * body, worked out from how fast and which way they're going.
 *
 * Each browser keeps a `Gait` for every player it draws (bots too), steps it every frame with how
 * far they moved (`stepGait`), and the person model's `pose()` reads the legs and body from it
 * (`legPose`, `bodyPose`). It's plain math, so it's tested in test/gait.test.ts.
 *
 * A stride is one full cycle: both feet take a step. Each foot is planted for the first `duty`
 * share of its cycle, and moves straight back under the hip at the speed the body goes forward, so
 * it doesn't slide on the ground. The rest of the cycle it swings forward through the air, the
 * knee lifting and bending and then straightening to plant the heel. Faster means longer steps and
 * less time on the ground, until sprinting has both feet in the air between steps.
 */

// Change these to tune the walk. Lengths are in units, speeds in units a second, angles in radians.
/** From the hip to the sole of the boot, with the leg straight (see AT in skeleton.ts). */
export const LEG_LENGTH = 0.92;
/** The furthest a leg swings forward or back from straight down, at full tilt. */
export const MAX_SWING = 0.82;
/** How quickly the swing grows with speed: at this speed it's about two thirds of the way to MAX_SWING. */
export const SWING_SPEED = 5;
/** The share of a stride a foot is on the ground: most of it standing still, less of it the faster you go... */
export const DUTY_STILL = 0.62;
/** ...down to this when sprinting, with both feet off the ground between steps. */
export const DUTY_SPRINT = 0.33;
/** The share of a stride a foot spends on the ground drops by this for each unit a second of speed. */
export const DUTY_DROP = 0.02;
/** How far the knee bends while the leg swings forward, at walking speed. */
export const KNEE_LIFT = 1.0;
/** Walking speed (WALK_SPEED in physics.ts): the body motion is its full size at this speed, and bigger sprinting. */
export const BODY_SPEED = 9;
/** How far the body bobs down as each foot plants, at walking speed. */
export const BOB = 0.035;
/** Going sideways, the legs turn up to this far (radians) toward the way they're going, and swing to the side for the rest. */
export const LEG_TURN = 1.0;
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
  /** Their velocity in their own space, eased: what `speed`, `side` and `ahead` come from. */
  vx: number;
  vz: number;
  /** A slower-easing speed, so stopping can be noticed: `settle` is how much faster they were a moment ago. */
  was: number;
  /** How far the legs are turned toward the way they're going (rotation.y), eased. The upper body still faces the aim. */
  turn: number;
  /**
   * True while they step backwards: going backwards at an angle, the legs turn toward the way
   * they're going and walk backwards. It switches only well past sideways, so sidestepping doesn't flicker between the two.
   */
  back: boolean;
  /**
   * How much the recordings cover the way they're going, 0 to 1, eased: all of it forwards and forwards at an angle, and none of it
   * sideways or backwards, which are the steps worked out here.
   */
  forward: number;
}

export function newGait(): Gait {
  return { phase: 0, speed: 0, side: 0, ahead: 1, vx: 0, vz: 0, was: 0, turn: 0, back: false, forward: 1 };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How far a leg swings forward and back at this speed (radians). */
export function swingAt(speed: number): number {
  return MAX_SWING * (1 - Math.exp(-Math.max(0, speed) / SWING_SPEED));
}

/** The share of a stride each foot is on the ground at this speed. */
export function dutyAt(speed: number): number {
  return clamp(DUTY_STILL - DUTY_DROP * speed, DUTY_SPRINT, DUTY_STILL);
}

/** How far in front of the hip a foot plants, and how far behind it pushes off. */
export function reachAt(speed: number): number {
  return LEG_LENGTH * Math.sin(swingAt(speed));
}

/**
 * How far the body goes in one stride (both feet stepping) at this speed. A planted foot slides
 * back from `reach` in front to `reach` behind while the body goes forward, in `duty` of the
 * stride, so the stride is that far over `duty`.
 */
export function strideLength(speed: number): number {
  return Math.max(0.3, (2 * reachAt(speed)) / dutyAt(speed));
}

/** Steps a second (two per stride) at this speed. */
export function stepRate(speed: number): number {
  return (2 * Math.max(0, speed)) / strideLength(speed);
}

// --- Running forward, from recordings (see recorded.ts) ---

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

/** How far the body goes in one stride, running forward at this speed. */
export function runStride(speed: number): number {
  return speed / (RUN_CADENCE - (RUN_CADENCE - RUN_CADENCE_SLOW) * Math.exp(-speed / RUN_CADENCE_SPEED));
}

/** The share of a stride each foot is on the ground, running forward at this speed, on ground this steep (how far it rises for each unit along). */
export function downAt(speed: number, steep = 0): number {
  const reach = Math.min(RUN_REACH_TOP, RUN_REACH + RUN_REACH_GAIN * speed) * (1 - RUN_REACH_STEEP * Math.min(1, Math.abs(steep)));
  return Math.min(RUN_DOWN_TOP, reach / Math.max(1e-6, runStride(speed)));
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
  g.was += (g.speed - g.was) * (1 - Math.exp(-3 * dt));
  if (g.speed > 0.2) {
    g.side = g.vx / g.speed;
    g.ahead = g.vz / g.speed;
  }
  if (g.back ? g.ahead > 0.3 : g.ahead < -0.3) g.back = !g.back;
  // How far round from forwards (or backwards) they're going, turning the legs as far as they go toward it.
  let angle = Math.atan2(g.side, g.ahead);
  if (g.back) angle -= Math.PI * Math.sign(angle);
  const turn = clamp(angle, -LEG_TURN, LEG_TURN) * stepping(g);
  g.turn += (turn - g.turn) * (1 - Math.exp(-8 * dt));
  const covered = g.back ? 0 : clamp((g.ahead - 0.15) / 0.35, 0, 1);
  g.forward += (covered - g.forward) * (1 - Math.exp(-10 * dt));
  const stepped = (g.speed * dt) / strideLength(g.speed);
  // Running, by how far they really went and not the eased speed, so a foot on the ground stays put as they speed up and slow down.
  const went = Math.max(0, vx * g.side + vz * g.ahead) * dt;
  const ran = g.speed > 0.05 ? Math.min(RUN_CADENCE_TOP * dt, went / runStride(g.speed)) : 0;
  g.phase = (g.phase + stepped + (ran - stepped) * g.forward) % 1;
}

/**
 * How one leg is turned: `turn` toward the way they're going (rotation.y), then `hip` forward and
 * back (rotation.x) and `spread` out to the side (rotation.z), in that order (three.js's
 * 'YXZ'); `knee` and `ankle` bent (rotation.x).
 */
export interface LegPose {
  turn: number;
  hip: number;
  spread: number;
  knee: number;
  ankle: number;
  /** Where the foot is along the way they're going: 1 planted in front, -1 pushing off behind. */
  reach: number;
  /** True while the foot is on the ground. */
  planted: boolean;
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

/** How leg `leg` (0 or 1; leg 0 is at x = -0.12) is turned at this point in the gait. */
export function legPose(g: Gait, leg: number): LegPose {
  const duty = dutyAt(g.speed);
  const p = (g.phase + (leg ? 0.5 : 0)) % 1;
  const on = stepping(g);
  let u: number;
  let lift = 0;
  let toes: number;
  if (p < duty) {
    // Planted, sliding straight back under the hip as fast as the body goes along. The heel
    // lands with the toes up, the sole goes flat, and the toes push off at the back.
    u = 1 - (2 * p) / duty;
    toes = 0.5 * clamp((-u - 0.5) / 0.5, 0, 1) ** 2 - 0.35 * clamp((u - 0.6) / 0.4, 0, 1);
  } else {
    // Swinging forward through the air: toes still tipped down from the push off, then up ready for the heel.
    const q = (p - duty) / (1 - duty);
    u = -Math.cos(Math.PI * q);
    lift = Math.sin(Math.PI * q);
    toes = 0.5 * (1 - q) ** 2 - 0.35 * q * q;
  }
  // Which way they're going as the turned leg sees it.
  const c = Math.cos(g.turn);
  const s = Math.sin(g.turn);
  const side = g.side * c - g.ahead * s;
  const ahead = g.side * s + g.ahead * c;
  const reach = reachAt(g.speed);
  // A higher knee the faster they go.
  const knee = lift * KNEE_LIFT * on * (0.6 + 0.4 * clamp(g.speed / BODY_SPEED, 0, 1.5))
    // and a little give in the planted knee as the weight comes over it.
    + (lift ? 0 : 0.12 * on * (1 - Math.abs(u)));
  // Coming to a stop, the knees give a little.
  const give = 0.3 * settle(g);
  // Where the foot is from under the hip, out to the side and ahead, in the turned leg's own space.
  // Stepping sideways, the legs swing across, set a little wider apart.
  const out = leg ? 1 : -1;
  const x = u * reach * side + out * 0.09 * Math.abs(side) * on;
  const z = u * reach * ahead;
  // Swinging the leg out to the side, then forward or back, puts the foot just there.
  const spread = Math.asin(clamp(x / LEG_LENGTH, -1, 1));
  const hip = -Math.asin(clamp(z / (LEG_LENGTH * Math.cos(spread)), -1, 1))
    // The thigh lifts forward with the knee, whichever way they're going.
    - knee * 0.45 * lift - give * 0.5;
  // The boot stays flat on the ground while planted, hangs a bit in the air, and tips with the step.
  const flat = -(hip + knee + give) * (1 - lift);
  // Going backwards the boot tips the other way: landing on the toes, lifting the toes first.
  return { turn: g.turn, hip, spread, knee: knee + give, ankle: flat + toes * ahead * on, reach: u, planted: lift === 0 };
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
