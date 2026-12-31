/**
 * Plays clips of real people moving (clips.ts) on a person's skeleton: standing still, jogging and sprinting, mixed by how
 * fast they go. It works out how every joint below the neck is turned, on plain numbers, so it's tested without a browser
 * (test/recorded.test.ts). people.ts puts it on the bones, with the arms, the weapon and the head on top.
 *
 * The recordings follow the game, never the other way round. People here go much faster than anyone with legs that long
 * could, so strides are longer and quicker than the recorded ones, and the legs aren't simply copied. A clip says where each
 * foot is, and the hips and knees are worked out from there. That way a foot on the ground stays just where it landed, at any
 * speed and on any slope, and a knee can't bend the wrong way.
 */
import { CLIPS } from './clips.ts';
import { downAt, runStride, settle, stepping } from './gait.ts';
import type { Gait } from './gait.ts';
import { AT } from './skeleton.ts';
import { aboutX, aboutY, aboutZ, cross, fromAxes, fromLine, long, scaled, squareTo, times, turned, undo } from './turns.ts';
import type { Quat, Vec3 } from './turns.ts';

// Change these to tune how the clips play. Lengths are in units, speeds in units a second, angles in radians.
/** The jogging clip is for this speed (WALK_SPEED) and the sprinting one for this (SPRINT_SPEED), with a mix of both between. */
export const JOG_AT = 9;
export const SPRINT_AT = 13.5;
/** How much of the shoulders' turning shows. Less than all of it, as both hands are on a weapon. */
export const SHOULDERS = 0.55;
/** Feet swing this many times as high as recorded: a bit goofier, and clear of the grass. */
const LIFT = 1.2;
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
/** Uphill, how much of the slope's angle the heels come up by. */
const TIPTOE = 0.5;
/** The straightest a leg gets, as a share of its length. */
const STRAIGHTEST = 0.997;
/** Hills steeper than this count as this steep, for the feet. */
export const STEEPEST = 0.8;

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
 * - each leg: how far to the side the foot is; how far ahead it is (running, 1 where it lands and -1 where it leaves the
 *   ground); how far off the ground it is; how far up and ahead the knee's hinge points (2); and how far the shoe's toe
 *   points down, round to the left, and rolled over (3)
 *
 * The other turns are three numbers too: the line it's about, as long as the angle (see fromLine in turns.ts).
 */
export interface Clip {
  frames: number;
  /** How long the recording took. */
  seconds: number;
  /** Running, where the middle of a foot's time on the ground is, ahead of the hips. */
  middle: number;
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
const opened = new Map<ClipName, Float32Array>();
const open = (name: ClipName): Float32Array => {
  let numbers = opened.get(name);
  if (!numbers) opened.set(name, numbers = unpacked(CLIPS[name]));
  return numbers;
};

/** Adds `share` of a clip to `into`, `at` (0 to 1) of the way through it, on a smooth curve through its frames. */
export function sample(name: ClipName, at: number, share: number, into: Float64Array): void {
  if (share <= 0) return;
  const { frames } = CLIPS[name];
  const numbers = open(name);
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
}

export interface Moving {
  gait: Gait;
  /** The clock, in seconds, for standing still. Start everyone somewhere else, so a crowd doesn't sway as one. */
  time: number;
  /** How far the ground rises for each unit to their left, and ahead. */
  slope?: readonly [number, number];
  /** How far the chest is turned round for holding a weapon. */
  upper?: number;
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
const line = (from: Float64Array, i: number): Quat => fromLine(from[i]!, from[i + 1]!, from[i + 2]!);

export function recordedPose({ gait, time, slope = [0, 0], upper = 0 }: Moving): RecordedPose {
  const { speed } = gait;
  const moving = stepping(gait);
  const [left, ahead] = [clamp(slope[0], -STEEPEST, STEEPEST), clamp(slope[1], -STEEPEST, STEEPEST)];
  /** How steeply it goes up the way they're going. */
  const climb = left * gait.side + ahead * gait.ahead;
  const down = downAt(speed, climb);
  const quick = clamp((speed - JOG_AT) / (SPRINT_AT - JOG_AT), 0, 1);
  const sprint = smooth(quick);
  frame.fill(0);
  stood.fill(0);
  const at = clipAt(gait.phase, down);
  sample('stand', time / CLIPS.stand.seconds, 1 - moving, stood);
  sample('jog', at, moving * (1 - sprint), frame);
  sample('sprint', at, moving * sprint, frame);
  const middle = CLIPS.jog.middle * (1 - sprint) + CLIPS.sprint.middle * sprint + FORWARD + climb * UPHILL;
  // Half of how far a foot goes back under them while it's down.
  const reach = (runStride(speed) * down) / 2;

  // The legs face the way they go, the hips some of the way there, and the chest stays on the aim.
  const round = gait.turn;
  const way = aboutY(round);
  const leaning = clamp((speed - gait.was) / JOG_AT, 0, 1) * START_LEAN - settle(gait) * STOP_LEAN
    + (climb * HILL_LEAN + sprint * SPRINT_LEAN) * moving;
  for (let i = 0; i < LEGS; i++) frame[i]! += stood[i]!;
  const pelvis = times(times(way, times(aboutX(leaning * 0.5), line(frame, HIPS_TURN))), aboutY((HIPS_ROUND - 1) * round));
  frame[CHEST_TURN + 1]! *= SHOULDERS;
  const chest = times(times(way, times(aboutX(leaning), line(frame, CHEST_TURN))), aboutY(upper - round));
  const hips = turned(way, [frame[0]!, 0, frame[2]!]);
  hips[1] = AT.pelvis[1] + frame[1]! - SOFT - STOP_SINK * settle(gait);

  // Where each ankle goes: the shoe on the ground, or as far off it as in the clip.
  const spots: Vec3[] = [];
  const shoes: Quat[] = [];
  const landed: boolean[] = [];
  let sink = 0;
  for (const side of [0, 1]) {
    const c = LEGS + side * PER_LEG;
    const p = (gait.phase + (side ? 0.5 : 0)) % 1;
    const on = p < down;
    landed.push(on || moving < 0.02);
    // On the ground it goes straight back as fast as they go forward. In the air it goes the way the clip does.
    const along = reach * (on ? 1 - (2 * p) / down : moving > 0 ? frame[c + 1]! / moving : 0);
    const off = on ? 0 : Math.max(0, frame[c + 2]!) * LIFT;
    const base = turned(way, [frame[c]!, 0, middle * moving]);
    const x = base[0] + stood[c]! + gait.side * along;
    const z = base[2] + stood[c + 1]! + gait.ahead * along;
    // The sole lies along the ground, whichever way that leans, and comes level again as it lifts. Up something steep they're on their toes.
    const lies = clamp(1 - off / 0.3, 0, 1);
    const tip = frame[c + 5]! + stood[c + 5]! + Math.max(0, Math.atan(climb)) * TIPTOE * lies * moving;
    const splay = frame[c + 6]! + stood[c + 6]!;
    const socket = turned(pelvis, [AT.hip[side]![0], 0, 0]);
    const eased = Math.max(1 - moving, on ? 1 : 1 - smooth(Math.min(p - down, 1 - p) / SINKING));
    // A shoe on a slope reaches less far across the map.
    const [sideways, forward] = [Math.sin(round + splay), Math.cos(round + splay)];
    const flat = 1 + (1 / Math.hypot(1, left * sideways + ahead * forward) - 1) * lies;
    let shoe: Quat;
    let spot: Vec3;
    let short: number;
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
      short = hips[1] + socket[1] - spot[1] - Math.sqrt((LEG * STRAIGHTEST) ** 2 - across * across);
      // Behind them, it pushes off further over its toes to reach.
      if (tries === 3 || short <= 0 || along >= 0 || tip <= 0) break;
      push = Math.min(PUSH_OFF, push + (short / TOE) * eased * Math.min(1, tip / 0.3));
    }
    spots.push(spot);
    shoes.push(shoe);
    // If that's not enough, on a long stride or a steep hill, the hips sink until a foot on the ground can reach it.
    sink = Math.max(sink, short * eased);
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
    const hinge = squareTo(turned(way, [Math.sqrt(Math.max(0.1, 1 - hy * hy - hz * hz)), hy, hz]), toward);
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
  const [low, high] = [turned(pelvis, [0, WAIST_UP, 0]), turned(back, [0, SHOULDERS_UP - WAIST_UP, 0])];
  const shoulders: Vec3 = [hips[0] + low[0] + high[0], hips[1] + low[1] + high[1], hips[2] + low[2] + high[2]];
  return { at: hips, shoulders, pelvis, chest, hip: hip as [Quat, Quat], knee: knee as [number, number], ankle: ankle as [Quat, Quat], arm, down: landed as [boolean, boolean] };
}
