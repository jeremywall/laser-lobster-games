/**
 * Plays clips of real people moving (clips.ts) on a person's skeleton: standing still, jogging, sprinting, backing up and
 * sidestepping, mixed by how fast and which way they go; whole moves, such as a jump or a fall (acting.ts says when); and dances on the spot. It works out how every joint below the neck is turned, on plain numbers, so it's tested without a browser
 * (test/recorded.test.ts). people.ts puts it on the bones, with the arms, the weapon and the head on top.
 *
 * The recordings follow the game, never the other way round. People here go much faster than anyone with legs that long
 * could, so strides are longer and quicker than the recorded ones, and the legs aren't simply copied. A clip says where each
 * foot is, and the hips and knees are worked out from there. That way a foot on the ground stays just where it landed, at any
 * speed and on any slope, and a knee can't bend the wrong way.
 */
import { CLIPS, LOOPS, MOVES } from './clips.ts';
import { downAt, runStride, settle, shortness, SIDE_SHORT, stepping, waysOf } from './gait.ts';
import type { Gait } from './gait.ts';
import { AT, FOREARM, UPPER_ARM } from './skeleton.ts';
import { aboutX, aboutY, aboutZ, between, cross, fromAxes, fromLine, long, minus, plus, scaled, squareTo, times, turned, undo } from './turns.ts';
import type { Quat, Vec3 } from './turns.ts';

// Change these to tune how the clips play. Lengths are in units, speeds in units a second, angles in radians.
/** The jogging clip is for this speed (WALK_SPEED) and the sprinting one for this (SPRINT_SPEED), with a mix of both between. */
export const JOG_AT = 9;
export const SPRINT_AT = 13.5;
/** How much of the shoulders' turning shows. Less than all of it, as both hands are on a weapon. */
export const SHOULDERS = 0.55;
/** Feet swing this many times as high as recorded: a bit goofier, and clear of the grass. */
const LIFT = 1.2;
/** People only walked in the recordings of backing up and sidestepping, hardly lifting their feet: running, they come up this much more. */
const WALK_LIFT = 0.13;
/** Going forward at an angle, the hips turn this much of the way there. The feet go all the way, and the chest stays on the aim. */
const HIPS_ROUND = 0.6;
/** Sprinting, they lean this much further into it than recorded. */
const SPRINT_LEAN = 0.15;
/** Leaning into a start and back from a stop, at full tilt, and into a hill for each unit it rises over one along. */
const START_LEAN = 0.22;
const STOP_LEAN = 0.16;
const HILL_LEAN = 0.22;
/** Strides this long land a bit further ahead than recorded, or the leg left behind couldn't reach. */
const FORWARD = 0.07;
/** Feet land this much further ahead uphill, and further back downhill, for each unit it rises over one along. */
const UPHILL = 0.22;
/** How far the hips sink as they stop. */
const STOP_SINK = 0.05;
/** The hips are this much lower than recorded, so the knees are never quite straight. */
const SOFT = 0.018;
/** The hips start to sink for a foot this share of a stride before it lands, and stop as long after it leaves. */
const SINKING = 0.12;
/** The most a foot tips further over its toes than recorded, pushing off, to reach the ground from hips that are far ahead of it. */
const PUSH_OFF = 0.6;
/** Facing uphill, how much of the slope's angle the heels come up by; and backing down it. */
const TIPTOE = 0.5;
const BACK_TIPTOE = 1.4;
/** The straightest a leg gets, as a share of its length. */
const STRAIGHTEST = 0.997;
/** Hills steeper than this count as this steep, for the feet. */
export const STEEPEST = 0.8;
/** Going sideways, the foot that swings past the other goes this much further round behind it than recorded. */
const PAST = 0.1;
/** Stepping round to face another way: how high a foot comes up, how far its toe hangs, and how far the hips turn after the chest and shift over the other foot. */
const ROUND_LIFT = 0.09;
const ROUND_TIP = 0.35;
const ROUND_HIPS = 0.6;
const ROUND_SHIFT = 0.035;
/** Ways of standing about. Everyone takes the next one each time they've been for a run, starting from their own. */
export const STANDS = ['stand', 'proud', 'loose', 'ready'] as const;
/** How long they take to settle into it, in seconds. */
const SETTLE_IN = 0.6;
/** How much bigger or smaller than recorded each person's bounce and swagger is at most, and how much further forward or back they lean, running. */
const OWN_SWAGGER = 0.3;
const OWN_LEAN = 0.05;

// What's in a clip. The converter (mocap/convert.ts) writes them, so changing these means running it again.
/** The leg, from the hip to the ankle, and the two halves of it. */
const THIGH = AT.hip[0][1] - AT.knee[0][1];
const SHIN = AT.knee[0][1] - AT.ankle[0][1];
export const LEG = THIGH + SHIN;
/** The sole is this far under the ankle, and the ground's felt at its toe and heel, this far in front of the ankle. */
export const SOLE = AT.ankle[0][1];
export const TOE = 0.15;
export const HEEL = -0.085;
/** In a running clip each foot is down for this share of a stride: the right one from 0 and the left from a half. */
export const CONTACT = 0.25;
/** The numbers for each leg, and for a whole frame. */
export const PER_LEG = 8;
export const CHANNELS = 17 + 2 * PER_LEG;
/** The same for a whole move. */
const PER_MOVE_LEG = 7;
export const MOVE_CHANNELS = 17 + 2 * PER_MOVE_LEG;
/** And for a dance: the same, then the head's turn. */
export const LOOP_CHANNELS = MOVE_CHANNELS + 3;
/** Where in a frame things start: the hips' place and turn, the chest's turn, then the arms and legs, right first. */
const HIPS_TURN = 3;
const CHEST_TURN = 6;
const ARMS = 9;
const LEGS = 17;

/**
 * A clip. A frame is CHANNELS numbers, all with them facing the way they go:
 *
 * - the hips: how far off where they stand at rest (3), and turned (3)
 * - the chest: turned (3), from the ground and not from the hips
 * - each arm: the upper arm turned from the chest (3), and the elbow's bend
 * - each leg: how far to the left the foot is (sidestepping, how far ahead); how far along the way they go it is (1 where it
 *   lands and -1 where it leaves the ground; standing, how far ahead); how far off the ground it is; how far up and ahead the knee's hinge points (2); and how far the shoe's toe
 *   points down, round to the left, and rolled over (3)
 *
 * A whole move (MOVES) has the hips, chest and arms the same, then for each leg how it's turned at the hip (3), how far the knee
 * bends, and how the shoe's turned at the ankle (3): 31 numbers a frame.
 *
 * A dance (LOOPS) has those 31, then how the head's turned from the chest (3).
 *
 * The other turns are three numbers too: the line it's about, as long as the angle (see fromLine in turns.ts).
 */
export interface Clip {
  frames: number;
  /** How long the recording took. */
  seconds: number;
  /** Where the middle of each foot's time on the ground is from the hips, right first: how far ahead, or sidestepping, how far to the left. */
  middle: [number, number];
  /** The frames, 16 bits a number, in base64. */
  data: string;
}

/** One of these in the 16 bits is this much. Everything fits in 4 either way. */
const GRAIN = 1 / 8192;
export function packed(frames: number[][]): string {
  const numbers = Int16Array.from(frames.flat(), (v) => Math.round(v / GRAIN));
  let text = '';
  const bytes = new DataView(numbers.buffer);
  for (let i = 0; i < bytes.byteLength; i++) text += String.fromCharCode(bytes.getUint8(i));
  return btoa(text);
}
export function unpacked(clip: Clip): Float32Array {
  const text = atob(clip.data);
  const bytes = new DataView(new ArrayBuffer(text.length));
  for (let i = 0; i < text.length; i++) bytes.setUint8(i, text.charCodeAt(i));
  // Little end first, as every computer that runs this writes them.
  return Float32Array.from({ length: text.length / 2 }, (_, i) => bytes.getInt16(i * 2, true) * GRAIN);
}

export type ClipName = keyof typeof CLIPS;
export type MoveName = keyof typeof MOVES;
export type LoopName = keyof typeof LOOPS;
type StandName = (typeof STANDS)[number];
const opened = new Map<Clip, Float32Array>();
const open = (clip: Clip): Float32Array => {
  let numbers = opened.get(clip);
  if (!numbers) opened.set(clip, numbers = unpacked(clip));
  return numbers;
};

/** Adds `share` of a clip to `into`, `at` (0 to 1) of the way through it, on a smooth curve through its frames. */
export function sample(name: ClipName, at: number, share: number, into: Float64Array): void {
  if (share <= 0) return;
  const { frames } = CLIPS[name];
  const numbers = open(CLIPS[name]);
  const spot = (at - Math.floor(at)) * frames;
  const i = Math.floor(spot) % frames;
  const t = spot - Math.floor(spot);
  const [a, b, c, d] = [(i + frames - 1) % frames, i, (i + 1) % frames, (i + 2) % frames].map((f) => f * CHANNELS) as [number, number, number, number];
  const [t2, t3] = [t * t, t * t * t];
  const wa = share * (-t3 + 2 * t2 - t) / 2;
  const wb = share * (3 * t3 - 5 * t2 + 2) / 2;
  const wc = share * (-3 * t3 + 4 * t2 + t) / 2;
  const wd = share * (t3 - t2) / 2;
  for (let n = 0; n < CHANNELS; n++) into[n]! += wa * numbers[a + n]! + wb * numbers[b + n]! + wc * numbers[c + n]! + wd * numbers[d + n]!;
}

/** Adds `share` of a whole move to `into`, `at` (0 to 1) of the way through it. */
export function sampleMove(name: MoveName, at: number, share: number, into: Float64Array): void {
  const clip: Clip = MOVES[name];
  const numbers = open(clip);
  const spot = clamp(at, 0, 1) * (clip.frames - 1);
  const i = Math.min(clip.frames - 2, Math.floor(spot));
  const t = spot - i;
  for (let n = 0; n < MOVE_CHANNELS; n++) into[n]! += share * (numbers[i * MOVE_CHANNELS + n]! * (1 - t) + numbers[(i + 1) * MOVE_CHANNELS + n]! * t);
}

/** Where in a clip a point of the stride is: a foot is on the ground for `down` of the stride, and for CONTACT of the clip. */
export function clipAt(phase: number, down: number): number {
  const half = phase >= 0.5 ? 0.5 : 0;
  const p = phase - half;
  // A curve that only goes up, with no jolt as a foot lands or leaves.
  const [a, b] = [CONTACT / down, (0.5 - CONTACT) / (0.5 - down)];
  const slope = (2 * a * b) / (a + b);
  const [x, w, y, h] = p < down ? [0, down, 0, CONTACT] : [down, 0.5 - down, CONTACT, 0.5 - CONTACT];
  const t = (p - x) / w;
  const [t2, t3] = [t * t, t * t * t];
  return half + y + h * (3 * t2 - 2 * t3) + slope * w * (2 * t3 - 3 * t2 + t);
}

/** How the body below the neck is turned, to put on the skeleton. All of it is with them facing +z, stood on the ground at (0, 0, 0). */
export interface RecordedPose {
  /** Where the hips are, and how they're turned. */
  at: Vec3;
  pelvis: Quat;
  /** How the chest is turned from there, not from the hips. */
  chest: Quat;
  /** Each leg's joints, right first, each turned from the one above it. */
  hip: [Quat, Quat];
  knee: [number, number];
  ankle: [Quat, Quat];
  /** Where the middle of the shoulders is, at the height of AIM_FROM (people.ts) at rest. */
  shoulders: Vec3;
  /** Which way each upper arm points. */
  arm: [Vec3, Vec3];
  /** Whether each foot is on the ground. */
  down: [boolean, boolean];
  /** In a whole move, how each upper arm is turned from the chest and how far the elbow bends, for when there's no weapon in their hands. */
  arms?: { upper: [Quat, Quat]; elbow: [number, number] };
  /** In a dance, how the head is turned from the chest. */
  head?: Quat;
}

/** What acting.ts adds to standing and running: landing, being hit, and swinging a mallet. All of it is 0 most of the time. */
export interface Extra {
  /** How far the hips sink, with the feet staying where they are. */
  sink: number;
  /** How far the hips are pushed to their left, and ahead. */
  push: [number, number];
  /** How the hips and the chest tip, as fromLine takes it. */
  hips: Vec3;
  chest: Vec3;
}
export const NO_EXTRA: Extra = { sink: 0, push: [0, 0], hips: [0, 0, 0], chest: [0, 0, 0] };

export interface Moving {
  gait: Gait;
  /** The clock, in seconds, for standing still. Start everyone somewhere else, so a crowd doesn't sway as one. */
  time: number;
  /** Which way of standing they start with (STANDS), and how much of a swagger they have, -1 to 1. */
  own?: { stand: number; swagger: number };
  /** How far the ground rises for each unit to their left, and ahead. */
  slope?: readonly [number, number];
  /** How far the chest is turned round for holding a weapon. */
  upper?: number;
  extra?: Extra;
}

/** From the hips up to the middle of the back's bend, and to the shoulders the weapon turns about. */
const WAIST_UP = 0.2;
const SHOULDERS_UP = 1.38 - AT.pelvis[1];

/** How a shoe is turned: its toe down, then round to the left, then rolled over. */
export const shoeTurn = (tip: number, splay: number, roll: number): Quat => times(times(aboutX(tip), aboutY(splay)), aboutZ(roll));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
const frame = new Float64Array(CHANNELS);
const stood = new Float64Array(CHANNELS);
const stride = new Float64Array(CHANNELS);
const line = (from: ArrayLike<number>, i: number): Quat => fromLine(from[i]!, from[i + 1]!, from[i + 2]!);

/** Where the middle of the shoulders gets to, for the weapon to go with. */
function shouldersAt(at: Vec3, pelvis: Quat, back: Quat): Vec3 {
  return plus(plus(at, turned(pelvis, [0, WAIST_UP, 0])), turned(back, [0, SHOULDERS_UP - WAIST_UP, 0]));
}

/** A frame of a whole move as a pose. */
export function poseOf(numbers: ArrayLike<number>): RecordedPose {
  const [pelvis, chest] = [line(numbers, HIPS_TURN), line(numbers, CHEST_TURN)];
  const at: Vec3 = [numbers[0]!, AT.pelvis[1] + numbers[1]!, numbers[2]!];
  const upper = [0, 1].map((side) => line(numbers, ARMS + side * 4)) as [Quat, Quat];
  const leg = (side: number) => LEGS + side * PER_MOVE_LEG;
  return {
    at, pelvis, chest,
    hip: [line(numbers, leg(0)), line(numbers, leg(1))],
    knee: [Math.max(0, numbers[leg(0) + 3]!), Math.max(0, numbers[leg(1) + 3]!)],
    ankle: [line(numbers, leg(0) + 4), line(numbers, leg(1) + 4)],
    shoulders: shouldersAt(at, pelvis, chest),
    arm: upper.map((q) => turned(chest, turned(q, [0, -1, 0]))) as [Vec3, Vec3],
    arms: { upper, elbow: [Math.max(0, numbers[ARMS + 3]!), Math.max(0, numbers[ARMS + 7]!)] },
    down: [false, false],
  };
}

/** `t` of the way from one pose to another. */
export function mixPoses(a: RecordedPose, b: RecordedPose, t: number): RecordedPose {
  const spot = (p: Vec3, q: Vec3) => p.map((v, i) => v + (q[i]! - v) * t) as Vec3;
  const both = <T,>(p: [T, T], q: [T, T], mix: (x: T, y: T) => T): [T, T] => [mix(p[0], q[0]), mix(p[1], q[1])];
  const turn = (p: Quat, q: Quat) => between(p, q, t);
  const plain = (p: number, q: number) => p + (q - p) * t;
  const [arms, others] = [a.arms ?? b.arms, b.arms ?? a.arms];
  const [head, other] = [a.head ?? b.head, b.head ?? a.head];
  return {
    at: spot(a.at, b.at), pelvis: turn(a.pelvis, b.pelvis), chest: turn(a.chest, b.chest), hip: both(a.hip, b.hip, turn), knee: both(a.knee, b.knee, plain), ankle: both(a.ankle, b.ankle, turn),
    shoulders: spot(a.shoulders, b.shoulders), arm: both(a.arm, b.arm, spot), down: t < 0.5 ? a.down : b.down,
    ...(arms && others && { arms: { upper: both(arms.upper, others.upper, turn), elbow: both(arms.elbow, others.elbow, plain) } }), ...(head && other && { head: turn(head, other) }),
  };
}

/** A dance, `at` (0 to 1, and round again) of the way through it. */
export function loopPose(name: LoopName, at: number): RecordedPose {
  const clip: Clip = LOOPS[name];
  const numbers = open(clip);
  const spot = (at - Math.floor(at)) * clip.frames;
  const i = Math.floor(spot) % clip.frames;
  const [a, b] = [i, (i + 1) % clip.frames].map((f) => {
    const from = numbers.subarray(f * LOOP_CHANNELS, (f + 1) * LOOP_CHANNELS);
    return { ...poseOf(from), head: line(from, MOVE_CHANNELS) };
  }) as [RecordedPose, RecordedPose];
  // Turned that way, and not mixed as plain numbers, as a spin goes right round.
  return mixPoses(a, b, spot - Math.floor(spot));
}

/** Bends just the chest of a pose over, and the shoulders with it, as landing and being hit do. */
export function bent(pose: RecordedPose, chest: Vec3): RecordedPose {
  const over = fromLine(...chest);
  const waist = plus(pose.at, turned(pose.pelvis, [0, WAIST_UP, 0]));
  return { ...pose, chest: times(over, pose.chest), shoulders: plus(waist, turned(over, minus(pose.shoulders, waist))), arm: pose.arm.map((v) => turned(over, v)) as [Vec3, Vec3] };
}

/** Spots on the chest that touch the ground first, lying down: the backpack's corners, the shoulders and the back of the head. From the ground, stood at rest. */
const BACK_SPOTS: Vec3[] = [[0.12, 1.12, -0.33], [-0.12, 1.12, -0.33], [0.12, 1.33, -0.31], [-0.12, 1.33, -0.31], [0.25, 1.36, -0.08], [-0.25, 1.36, -0.08], [0, 1.6, -0.17], [0, 1.6, 0.17], [0, 1.2, 0.17]];
/** And on the hips. */
const SEAT_SPOTS: Vec3[] = [[0.12, 0.84, -0.13], [-0.12, 0.84, -0.13], [0.2, 0.9, 0], [-0.2, 0.9, 0], [0, 0.88, 0.14]];

/** How high the lowest bit of them is over the ground, which rises by `slope` for each unit to their left, and ahead. */
export function lowestOf(pose: Omit<RecordedPose, 'shoulders' | 'arm' | 'down'>, slope: readonly [number, number] = [0, 0]): number {
  const { at, pelvis, chest } = pose;
  let lowest = Infinity;
  const feel = (p: Vec3, round = 0) => { lowest = Math.min(lowest, p[1] - p[0] * slope[0] - p[2] * slope[1] - round); };
  for (const spot of SEAT_SPOTS) feel(plus(at, turned(pelvis, minus(spot, AT.pelvis))));
  const waist = plus(at, turned(pelvis, [0, WAIST_UP, 0]));
  const onChest = (spot: Vec3) => plus(waist, turned(chest, minus(spot, [0, AT.pelvis[1] + WAIST_UP, 0])));
  for (const spot of BACK_SPOTS) feel(onChest(spot));
  for (const side of [0, 1] as const) {
    const thigh = times(pelvis, pose.hip[side]);
    const knee = plus(plus(at, turned(pelvis, [AT.hip[side][0], 0, 0])), turned(thigh, [0, -THIGH, 0]));
    const shin = times(thigh, aboutX(pose.knee[side]));
    const ankle = plus(knee, turned(shin, [0, -SHIN, 0]));
    const shoe = times(shin, pose.ankle[side]);
    feel(knee, 0.07);
    for (const end of [HEEL, TOE]) feel(plus(ankle, turned(shoe, [0, -SOLE, end])));
    if (!pose.arms) continue;
    const upper = times(chest, pose.arms.upper[side]);
    const elbow = plus(onChest(AT.shoulder[side]), turned(upper, [0, -UPPER_ARM, 0]));
    feel(elbow, 0.05);
    feel(plus(elbow, turned(times(upper, aboutX(-pose.arms.elbow[side])), [0, -FOREARM - 0.06, 0])), 0.04);
  }
  return lowest;
}

/** Lays a pose along the ground, `flat` of the way: all the way lying down, not at all stood up. */
export function layOn(pose: RecordedPose, slope: readonly [number, number], flat: number): RecordedPose {
  if (flat <= 0 || (!slope[0] && !slope[1])) return pose;
  const [left, ahead] = [clamp(slope[0], -STEEPEST, STEEPEST), clamp(slope[1], -STEEPEST, STEEPEST)];
  const lean = times(aboutZ(Math.atan(left) * flat), aboutX(-Math.atan(ahead) * flat));
  return {
    ...pose, at: turned(lean, pose.at), pelvis: times(lean, pose.pelvis), chest: times(lean, pose.chest), shoulders: turned(lean, pose.shoulders),
    arm: pose.arm.map((v) => turned(lean, v)) as [Vec3, Vec3],
  };
}

export function recordedPose({ gait, time, own, slope = [0, 0], upper = 0, extra = NO_EXTRA }: Moving): RecordedPose {
  const { speed } = gait;
  const moving = stepping(gait);
  const [left, ahead] = [clamp(slope[0], -STEEPEST, STEEPEST), clamp(slope[1], -STEEPEST, STEEPEST)];
  /** How steeply it goes up the way they're going. */
  const climb = left * gait.side + ahead * gait.ahead;
  const short = shortness(gait);
  const down = downAt(speed, climb, short);
  const quick = clamp((speed - JOG_AT) / (SPRINT_AT - JOG_AT), 0, 1);
  const sprint = smooth(quick);
  frame.fill(0);
  stood.fill(0);
  const at = clipAt(gait.phase, down);
  const standing = STANDS[((own?.stand ?? 0) + gait.runs) % STANDS.length]!;
  sample(standing, time / CLIPS[standing].seconds, 1 - moving, stood);
  // Their feet stop the way they'll stand, but the rest of them settles into it, so turning straight back the other way doesn't show as a twitch.
  const settled = smooth(gait.rested / SETTLE_IN);
  if (settled < 1 && moving < 1 && standing !== 'stand') {
    stride.fill(0);
    sample('stand', time / CLIPS.stand.seconds, 1 - moving, stride);
    for (let i = 0; i < LEGS; i++) stood[i]! += (stride[i]! - stood[i]!) * (1 - settled);
  }
  const swagger = own?.swagger ?? 0;
  const ways = waysOf(gait);
  /** Where the middle of each foot's time on the ground is, as the turned legs see it: to the left, then ahead. */
  const middles: [number, number][] = [[0, 0], [0, 0]];
  const mix = (name: Exclude<ClipName, StandName>, share: number, across: boolean) => {
    if (share <= 0) return;
    stride.fill(0);
    sample(name, at, share, stride);
    for (const side of [0, 1]) {
      const c = LEGS + side * PER_LEG;
      const middle = CLIPS[name].middle[side]! * share;
      if (across) {
        // Swinging past the foot that's on the ground, it goes round behind it.
        middles[side]![1] += stride[c]! - PAST * share * Math.min(1, (stride[c + 2]! / share) * 8);
        middles[side]![0] += middle;
        stride[c] = 0;
      } else middles[side]![1] += middle;
    }
    for (let i = 0; i < CHANNELS; i++) frame[i]! += stride[i]!;
  };
  mix('jog', moving * ways.ahead * (1 - sprint), false);
  mix('sprint', moving * ways.ahead * sprint, false);
  mix('back', moving * ways.back, false);
  mix('left', moving * ways.left, true);
  mix('right', moving * ways.right, true);
  /** How far along the way they go feet land from where they're recorded. */
  const further = (FORWARD * (1 - short / SIDE_SHORT) + climb * UPHILL) * moving;
  const walked = (1 - ways.ahead) * moving * Math.min(1, speed / JOG_AT);
  // Everyone rolls and turns a bit more or less than the next as they run.
  for (const i of [0, HIPS_TURN + 1, HIPS_TURN + 2, CHEST_TURN + 1, CHEST_TURN + 2]) frame[i]! *= 1 + OWN_SWAGGER * swagger;
  // Half of how far a foot goes back under them while it's down.
  const reach = (runStride(speed, short) * down) / 2;

  // The legs face the way they go, the hips some of the way there, and the chest stays on the aim.
  const round = gait.turn;
  const way = aboutY(round);
  const leaning = clamp((speed - gait.was) / JOG_AT, 0, 1) * START_LEAN - settle(gait) * STOP_LEAN
    + (climb * HILL_LEAN + sprint * ways.ahead * SPRINT_LEAN + swagger * OWN_LEAN * ways.ahead) * moving;
  /** Leaning so far the way they're going. */
  const into = (a: number): Quat => fromLine(gait.into[1] * a, 0, -gait.into[0] * a);
  // Standing, the feet are left behind as they turn, and the hips come round between the two.
  const planted = 1 - moving;
  const [right, leftFoot] = gait.feet;
  const hipsBack = ((right + leftFoot) / 2) * ROUND_HIPS * planted;
  const { foot: rounding, at: roundAt } = gait.round;
  const lifting = rounding < 0 ? 0 : Math.sin(Math.PI * roundAt) * planted;
  for (let i = 0; i < LEGS; i++) frame[i]! += stood[i]!;
  const pelvis = times(fromLine(...extra.hips), times(times(into(leaning * 0.5), times(way, line(frame, HIPS_TURN))), aboutY((HIPS_ROUND - 1) * round + hipsBack)));
  frame[CHEST_TURN + 1]! *= SHOULDERS;
  const chest = times(fromLine(...extra.chest), times(times(into(leaning), times(way, line(frame, CHEST_TURN))), aboutY(upper - round)));
  const hips = turned(way, [frame[0]!, 0, frame[2]!]);
  hips[0] += extra.push[0] + (rounding === 0 ? 1 : -1) * ROUND_SHIFT * lifting;
  hips[2] += extra.push[1];
  hips[1] = AT.pelvis[1] + frame[1]! - SOFT - STOP_SINK * settle(gait) - extra.sink;

  // Where each ankle goes: the shoe on the ground, or as far off it as in the clip.
  const spots: Vec3[] = [];
  const shoes: Quat[] = [];
  const landed: boolean[] = [];
  let sink = 0;
  for (const side of [0, 1]) {
    const c = LEGS + side * PER_LEG;
    const p = (gait.phase + (side ? 0.5 : 0)) % 1;
    const on = p < down;
    const swinging = side === rounding ? lifting : 0;
    landed.push((on || moving < 0.02) && !swinging);
    // On the ground it goes straight back as fast as they go forward. In the air it goes the way the clip does.
    const along = reach * (on ? 1 - (2 * p) / down : moving > 0 ? frame[c + 1]! / moving : 0);
    const off = (on ? 0 : Math.max(0, frame[c + 2]!) * LIFT + WALK_LIFT * walked * Math.sin((Math.PI * (p - down)) / (1 - down)) ** 2) + ROUND_LIFT * swinging;
    const base = turned(way, [frame[c]! + middles[side]![0], 0, middles[side]![1]]);
    // Standing, it stays where it is as they turn round over it.
    const behind = gait.feet[side]! * planted;
    const stand = turned(aboutY(behind), [stood[c]!, 0, stood[c + 1]!]);
    const x = base[0] + stand[0] + gait.side * (along + further);
    const z = base[2] + stand[2] + gait.ahead * (along + further);
    // The sole lies along the ground, whichever way that leans, and comes level again as it lifts. Up something steep they're on their toes.
    const lies = clamp(1 - off / 0.3, 0, 1);
    const splay = frame[c + 6]! + stood[c + 6]! + behind;
    const [sideways, forward] = [Math.sin(round + splay), Math.cos(round + splay)];
    const tiptoe = Math.max(0, Math.atan(left * sideways + ahead * forward)) * (TIPTOE + (BACK_TIPTOE - TIPTOE) * ways.back);
    const tip = frame[c + 5]! + stood[c + 5]! + tiptoe * lies * moving + ROUND_TIP * swinging;
    const socket = turned(pelvis, [AT.hip[side]![0], 0, 0]);
    const eased = Math.max(planted, on ? 1 : 1 - smooth(Math.min(p - down, 1 - p) / SINKING));
    // A shoe on a slope reaches less far across the map.
    const flat = 1 + (1 / Math.hypot(1, left * sideways + ahead * forward) - 1) * lies;
    /** How far in front of them it is, as the foot points. */
    const behindThem = (gait.side * sideways + gait.ahead * forward) * along;
    let shoe: Quat;
    let spot: Vec3;
    let lacking: number;
    let push = 0;
    for (let tries = 0; ; tries++) {
      shoe = times(way, shoeTurn(tip + push, splay, frame[c + 7]! + stood[c + 7]!));
      // It rolls from the heel to the toe, whichever end is lower.
      const end = tip + push < 0 ? HEEL : TOE;
      const [ex, ez] = [x + sideways * end * flat, z + forward * end * flat];
      if (lies > 0 && (left || ahead)) shoe = times(times(aboutZ(Math.atan(left) * lies), aboutX(-Math.atan(ahead) * lies)), shoe);
      const sole = turned(shoe, [0, -SOLE, end]);
      spot = [ex - sole[0], ex * left + ez * ahead + off - sole[1], ez - sole[2]];
      // How far above where the leg can reach the hips are.
      const across = Math.min(LEG * 0.9, Math.hypot(spot[0] - hips[0] - socket[0], spot[2] - hips[2] - socket[2]));
      lacking = hips[1] + socket[1] - spot[1] - Math.sqrt((LEG * STRAIGHTEST) ** 2 - across * across);
      // Behind them, it pushes off further over its toes to reach.
      if (tries === 3 || lacking <= 0 || behindThem >= 0 || tip <= 0) break;
      push = Math.min(PUSH_OFF, push + (lacking / TOE) * eased * Math.min(1, tip / 0.3));
    }
    spots.push(spot);
    shoes.push(shoe);
    // If that's not enough, on a long stride or a steep hill, the hips sink until a foot on the ground can reach it.
    sink = Math.max(sink, lacking * eased);
  }
  hips[1] -= sink;

  const hip: Quat[] = [];
  const knee: number[] = [];
  const ankle: Quat[] = [];
  for (const side of [0, 1]) {
    const c = LEGS + side * PER_LEG;
    const socket = turned(pelvis, [AT.hip[side]![0], 0, 0]);
    const spot = spots[side]!;
    const to: Vec3 = [spot[0] - hips[0] - socket[0], spot[1] - hips[1] - socket[1], spot[2] - hips[2] - socket[2]];
    const far = clamp(long(to), 0.2, LEG * STRAIGHTEST);
    const toward = scaled(to, 1 / Math.max(1e-6, long(to)));
    const [hy, hz] = [frame[c + 3]! + stood[c + 3]!, frame[c + 4]! + stood[c + 4]!];
    const hinge = squareTo(turned(times(way, aboutY(gait.feet[side]! * planted)), [Math.sqrt(Math.max(0.1, 1 - hy * hy - hz * hz)), hy, hz]), toward);
    const front = cross(toward, hinge);
    const cos = clamp((THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far), -1, 1);
    const sin = Math.sqrt(1 - cos * cos);
    const up: Vec3 = [-toward[0] * cos - front[0] * sin, -toward[1] * cos - front[1] * sin, -toward[2] * cos - front[2] * sin];
    const thigh = fromAxes(hinge, up, cross(hinge, up));
    const bend = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - far * far) / (2 * THIGH * SHIN), -1, 1));
    hip.push(times(undo(pelvis), thigh));
    knee.push(bend);
    ankle.push(times(undo(times(thigh, aboutX(bend))), shoes[side]!));
  }
  const arm = [0, 1].map((side) => turned(chest, turned(line(frame, ARMS + side * 4), [0, -1, 0]))) as [Vec3, Vec3];
  const back = times(chest, aboutY(-upper));
  const shoulders = shouldersAt(hips, pelvis, back);
  return { at: hips, shoulders, pelvis, chest, hip: hip as [Quat, Quat], knee: knee as [number, number], ankle: ankle as [Quat, Quat], arm, down: landed as [boolean, boolean] };
}
