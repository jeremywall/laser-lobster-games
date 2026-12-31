/**
 * Turns motion capture recordings into the game's clips. Run by hand, never as part of the build:
 *
 *   node games/bonk-royale-z/mocap/convert.ts [a folder for the recordings]
 *
 * It downloads the recordings in recipes.ts into the folder (your computer's temporary one if you don't say), unless
 * they're there already, and writes src/clips.ts. The recordings themselves never go in the repo.
 *
 * Out of each recording it takes the stretch its recipe names, fits it to our skeleton (skeleton.ts), takes out the way it
 * travels across the floor, makes its end join up with its start, and keeps 30 frames a second. See "Motion capture" in
 * DESIGN.md.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AT } from '../src/skeleton.ts';
import { CHANNELS, CONTACT, HEEL, LEG, packed, PER_LEG, shoeTurn, SOLE, TOE } from '../src/recorded.ts';
import type { Clip } from '../src/recorded.ts';
import { aboutX, aboutY, cross, dot, fromAxes, long, minus, plus, scaled, squareTo, times, toLine, turned, undo, unit } from '../src/turns.ts';
import type { Quat, Vec3 } from '../src/turns.ts';
import { parseBvh, place } from './bvh.ts';
import type { Placed, Recording } from './bvh.ts';
import { addressOf, RECIPES } from './recipes.ts';
import type { Recipe } from './recipes.ts';

/** Clips keep this many frames a second; the recordings have 120. */
const RATE = 30;
const RECORDED_RATE = 120;

/** A smooth curve that only ever goes up, through these points: where in the recording each point of a stride is. */
export function climbing(xs: number[], ys: number[]): (x: number) => number {
  const slopes = xs.slice(1).map((x, i) => (ys[i + 1]! - ys[i]!) / (x - xs[i]!));
  // Fritsch and Carlson's: each point's slope is the harmonic mean of those either side.
  const at = xs.map((_, i) => {
    const [a, b] = [slopes[i - 1] ?? slopes.at(-1)!, slopes[i] ?? slopes[0]!];
    return (2 * a * b) / (a + b);
  });
  return (x) => {
    let i = 0;
    while (i < slopes.length - 1 && x > xs[i + 1]!) i++;
    const w = xs[i + 1]! - xs[i]!;
    const t = (x - xs[i]!) / w;
    const [t2, t3] = [t * t, t * t * t];
    return ys[i]! * (2 * t3 - 3 * t2 + 1) + at[i]! * w * (t3 - 2 * t2 + t) + ys[i + 1]! * (3 * t2 - 2 * t3) + at[i + 1]! * w * (t3 - t2);
  };
}

/** Makes one clip out of a recording. */
export function convert(recording: Recording, recipe: Recipe): Clip {
  const { from, to, steps } = recipe;
  const index = (name: string) => {
    const i = recording.joints.findIndex((j) => j.name === name);
    if (i < 0) throw new Error(`The recording has no ${name}.`);
    return i;
  };
  const both = (name: string) => [index(`Right${name}`), index(`Left${name}`)] as const;
  const [hip, knee, ankle, shoulder, elbow, wrist] = ['UpLeg', 'Leg', 'Foot', 'Arm', 'ForeArm', 'Hand'].map(both) as [readonly [number, number], ...(readonly [number, number])[]] as (readonly [number, number])[];
  const pelvis = index('Hips');
  const chest = index('Spine1');
  // Everyone's turns are measured from how they stand in the T-pose, straight and facing +z, as our skeleton does at rest.
  const rest = place(recording, 0);
  const placed = Array.from({ length: to - from + 1 }, (_, i) => place(recording, from + i));
  const count = to - from;
  /** How they're turned since the T-pose, facing the way they go. */
  const middle = (p: Placed): Vec3 => scaled(plus(p.at[hip![0]]!, p.at[hip![1]]!), 0.5);

  // Which way they go; or standing, which way they face.
  let heading: number;
  if (steps) {
    const gone = minus(middle(placed[count]!), middle(placed[0]!));
    heading = Math.atan2(gone[0], gone[2]);
  } else {
    const facing = placed.reduce<Vec3>((sum, p) => plus(sum, turned(p.turn[pelvis]!, [0, 0, 1])), [0, 0, 0]);
    heading = Math.atan2(facing[0], facing[2]);
  }
  const ahead = aboutY(-heading);
  const since = (p: Placed, joint: number): Quat => times(times(ahead, p.turn[joint]!), undo(rest.turn[joint]!));

  // Their size to ours, by how long their legs are.
  const legLong = (side: number) => long(minus(rest.at[knee![side]!]!, rest.at[hip![side]!]!)) + long(minus(rest.at[ankle![side]!]!, rest.at[knee![side]!]!));
  const size = LEG / ((legLong(0) + legLong(1)) / 2);

  // Where they'd be if they went along steadily: what's left is how they bob and sway.
  const [start, end] = [middle(placed[0]!), middle(placed[count]!)];
  const drift = (i: number): Vec3 => plus(start, scaled(minus(end, start), i / count));
  const leaning = placed.reduce<Vec3>((sum, p, i) => plus(sum, scaled(minus(middle(p), drift(i)), 1 / placed.length)), [0, 0, 0]);

  /** When each foot is down, in the recording's frames from `from`, for finding the floor and how flat the shoe is. */
  const downs = [0, 1].map((side): [number, number] => {
    if (!steps) return [0, count];
    const [a, b] = side ? steps.left : steps.right;
    return [a - from, b - from];
  });
  const flat = [0, 1].map((side) => {
    // The middle of the time it's down, when the whole sole is on the floor.
    const [a, b] = downs[side]!;
    const mids = placed.slice(Math.round(a + (b - a) * 0.3), Math.round(a + (b - a) * 0.6) + 1);
    let [tip, floor] = [0, 0];
    for (const p of mids) {
      tip += Math.asin(turned(since(p, ankle![side]!), [0, 0, 1])[1]) / mids.length;
      floor += p.at[ankle![side]!]![1] / mids.length;
    }
    return { tip, floor };
  });

  const raw = placed.map((p, i): number[] => {
    const out = new Array<number>(CHANNELS).fill(0);
    const pelvisTurn = since(p, pelvis);
    const chestTurn = since(p, chest);
    // The hips are as high over each ankle at its flattest as in the recording.
    const mid = minus(minus(middle(p), drift(i)), leaning);
    const across = turned(ahead, [mid[0], 0, mid[2]]);
    const high = (side: number) => (middle(p)[1] - flat[side]!.floor) * size + AT.ankle[0][1];
    const hipsAt: Vec3 = [across[0] * size, (high(0) + high(1)) / 2, across[2] * size];
    out.splice(0, 9, hipsAt[0], hipsAt[1] - AT.pelvis[1], hipsAt[2], ...toLine(pelvisTurn), ...toLine(chestTurn));
    for (const side of [0, 1]) {
      // The arm hangs down -y from the shoulder, and the forearm folds forward from it.
      const way = (a: number, b: number) => turned(ahead, unit(minus(p.at[b]!, p.at[a]!)));
      const upper = way(shoulder![side]!, elbow![side]!);
      const fore = way(elbow![side]!, wrist![side]!);
      const y = scaled(upper, -1);
      const bend = Math.acos(Math.max(-1, Math.min(1, dot(upper, fore))));
      // Nearly straight there's no telling which way it's folded, so it leans on where the chest faces.
      const folds = plus(scaled(squareTo(fore, y), Math.sin(bend)), scaled(turned(chestTurn, [0, 0, 1]), 0.15 * Math.max(0, 1 - bend)));
      const z = squareTo(folds, y);
      out.splice(9 + side * 4, 4, ...toLine(times(undo(chestTurn), fromAxes(cross(y, z), y, z))), bend);

      // The foot: where it would be flat on the floor, rolled back from whichever end of the sole it's on, and how far off the floor it is.
      const foot = times(since(p, ankle![side]!), aboutX(flat[side]!.tip));
      const leg = turned(ahead, minus(p.at[ankle![side]!]!, p.at[hip![side]!]!));
      const socket = plus(hipsAt, turned(pelvisTurn, minus(AT.hip[side]!, AT.pelvis)));
      const at = plus(socket, scaled(leg, size));
      const nose = turned(foot, [0, 0, 1]);
      const splay = Math.asin(nose[0]);
      // Kicked up behind, the toe can point down and past straight back: it's still the same way round.
      const tip = Math.atan2(-nose[1], nose[2]);
      const rolled = times(undo(shoeTurn(tip, splay, 0)), foot);
      const roll = 2 * Math.atan(rolled[2] / rolled[3]);
      const end = tip < 0 && tip > -Math.PI / 2 ? HEEL : TOE;
      const lowest = plus(at, turned(foot, [0, -SOLE, end]));
      // Which way the knee's hinge points, to our left.
      const hinge = turned(since(p, hip![side]!), [1, 0, 0]);
      out.splice(17 + side * PER_LEG, PER_LEG, lowest[0] - Math.sin(splay) * end, lowest[2] - Math.cos(splay) * end, lowest[1], hinge[1], hinge[2], tip < -Math.PI / 2 ? tip + Math.PI * 2 : tip, splay, roll);
    }
    return out;
  });

  // The end joins up with the start: whatever's different is spread over the whole clip.
  const apart = raw[count]!.map((v, c) => v - raw[0]![c]!);
  const joined = raw.map((frame, i) => frame.map((v, c) => v - apart[c]! * (i / count - 0.5)));
  const at = (frame: number): number[] => {
    const i = Math.min(count - 1, Math.floor(frame));
    return joined[i]!.map((v, c) => v + (joined[i + 1]![c]! - v) * (frame - i));
  };

  if (!steps) {
    const length = Math.round((count / RECORDED_RATE) * RATE);
    const frames = Array.from({ length }, (_, i) => at((i / length) * count));
    for (const side of [0, 1]) {
      // Feet that never leave the ground don't shuffle about on it either.
      const c = 17 + side * PER_LEG;
      const mean = (n: number) => frames.reduce((sum, f) => sum + f[c + n]!, 0) / length;
      const still = [mean(0), mean(1), 0, null, null, 0, mean(6), 0];
      for (const f of frames) still.forEach((v, n) => { if (v !== null) f[c + n] = v; });
    }
    return { frames: length, seconds: count / RECORDED_RATE, middle: 0, data: packed(frames) };
  }

  // Every stride is timed alike: the right foot lands at 0 and the left at a half, and each is down for CONTACT of it.
  // Between those, the recording plays quicker or slower to fit.
  const { right, left } = steps;
  const first = right[0] < left[0] ? 0 : 0.5;
  const [one, two] = first ? [left, right] : [right, left];
  const knots = [one[0], one[1], two[0], two[1], to].map((f) => f - from);
  const frameAt = climbing([0, CONTACT, 0.5, 0.5 + CONTACT, 1], knots);
  const length = Math.ceil(((count / RECORDED_RATE) * RATE) / 4) * 4;
  const frames = Array.from({ length }, (_, i) => at(frameAt((i / length + 1 - first) % 1)));
  let centers = 0;
  for (const side of [0, 1]) {
    const c = 17 + side * PER_LEG;
    const lands = (side ? 0.5 : 0) * length;
    const down = CONTACT * length;
    const frame = (i: number) => frames[(i + length) % length]!;
    const [landed, left] = [frame(lands)[c + 1]!, frame(lands + down)[c + 1]!];
    const center = (landed + left) / 2;
    centers += center / 2;
    // On the ground it's pinned: straight back at the speed of the ground, never off to the side, and never twisting.
    let [x, splay] = [0, 0];
    for (let i = 0; i <= down; i++) {
      x += frame(lands + i)[c]! / (down + 1);
      splay += frame(lands + i)[c + 6]! / (down + 1);
    }
    for (let i = 0; i < length; i++) {
      const f = frame(lands + i);
      // How far along its reach it is: 1 where it lands, -1 where it leaves.
      f[c + 1] = (f[c + 1]! - center) / ((landed - left) / 2);
      f[c + 2] = Math.max(0, f[c + 2]!);
      if (i <= down) {
        f.splice(c, 3, x, 1 - (2 * i) / down, 0);
        f.splice(c + 6, 2, splay, 0);
      }
      // The first and last moments in the air ease off that line.
      const near = Math.min(i - down, length - i);
      if (i > down && near < 3) for (const [n, to] of [[0, x], [6, splay], [7, 0]] as const) f[c + n] = to + (f[c + n]! - to) * (near / 3);
    }
  }
  return { frames: length, seconds: count / RECORDED_RATE, middle: centers, data: packed(frames) };
}

/** The recording's text, from the folder, or downloaded into it. */
async function fetched(name: string, folder: string): Promise<string> {
  const file = join(folder, `${name}.bvh`);
  if (!existsSync(file)) {
    const answer = await fetch(addressOf(name));
    if (!answer.ok) throw new Error(`Couldn't download ${name}: ${answer.status}`);
    writeFileSync(file, await answer.text());
  }
  return readFileSync(file, 'utf8');
}

async function main(): Promise<void> {
  const folder = process.argv[2] ?? join(tmpdir(), 'cmu-mocap');
  mkdirSync(folder, { recursive: true });
  const lines: string[] = [];
  for (const [name, recipe] of Object.entries(RECIPES)) {
    const clip = convert(parseBvh(await fetched(recipe.recording, folder)), recipe);
    console.log(`${name}: ${clip.frames} frames from ${recipe.recording}, ${(clip.data.length / 1024).toFixed(1)} KB`);
    lines.push(`  /** CMU ${recipe.recording} (${recipe.about}), frames ${recipe.from} to ${recipe.to}. */`);
    lines.push(`  ${name}: { frames: ${clip.frames}, seconds: ${+clip.seconds.toFixed(4)}, middle: ${+clip.middle.toFixed(4)}, data: '${clip.data}' },`);
  }
  writeFileSync(fileURLToPath(new URL('../src/clips.ts', import.meta.url)), `/**
 * Clips of real people moving, made by mocap/convert.ts from the recordings listed in mocap/recipes.ts. Don't edit this by
 * hand. recorded.ts plays them, and says what's in \`data\`.
 *
 * The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
 */
import type { Clip } from './recorded.ts';

export const CLIPS = {
${lines.join('\n')}
} satisfies Record<string, Clip>;
`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
