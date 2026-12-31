/**
 * Reads a BVH motion capture recording: a skeleton of named joints, and how each one is turned in every frame.
 * Only the converter uses this (see convert.ts); the game never does.
 */

import { plus, times, turned } from '../src/turns.ts';
import type { Quat, Vec3 } from '../src/turns.ts';

export interface Joint {
  name: string;
  /** Which joint it hangs on, by number, or -1 for the root. */
  parent: number;
  /** Where it is from that joint, unturned. */
  offset: Vec3;
  /** Its channels in the order they're written, such as 'Zrotation', and where they start in a frame's numbers. */
  channels: string[];
  from: number;
}

export interface Recording {
  joints: Joint[];
  /** Seconds between frames. */
  step: number;
  frames: number[][];
}

/** Where every joint is and how it's turned, in the recording's own space. */
export interface Placed {
  at: Vec3[];
  turn: Quat[];
}

export function parseBvh(text: string): Recording {
  const words = text.split(/\s+/).filter(Boolean);
  let i = 0;
  const joints: Joint[] = [];
  const open: number[] = [];
  let channels = 0;
  const next = () => {
    const word = words[i++];
    if (word === undefined) throw new Error('The recording ends too soon.');
    return word;
  };
  const number = () => {
    const n = Number(next());
    if (!Number.isFinite(n)) throw new Error(`Not a number in the recording: ${words[i - 1]}`);
    return n;
  };
  let pending = -1;
  for (let word = next(); word !== 'MOTION'; word = next()) {
    if (word === 'ROOT' || word === 'JOINT') {
      joints.push({ name: next(), parent: open.at(-1) ?? -1, offset: [0, 0, 0], channels: [], from: 0 });
      pending = joints.length - 1;
    } else if (word === 'End') {
      next();
      pending = -2;
    } else if (word === '{') open.push(pending);
    else if (word === '}') open.pop();
    else if (word === 'OFFSET') {
      const offset: Vec3 = [number(), number(), number()];
      if (open.at(-1)! >= 0) joints[open.at(-1)!]!.offset = offset;
    } else if (word === 'CHANNELS') {
      const joint = joints[open.at(-1)!]!;
      joint.from = channels;
      joint.channels = Array.from({ length: number() }, next);
      channels += joint.channels.length;
    }
  }
  next(); // Frames:
  const count = number();
  next(); // Frame
  next(); // Time:
  const step = number();
  const frames = Array.from({ length: count }, () => Array.from({ length: channels }, number));
  return { joints, step, frames };
}

/** Where every joint is in one frame. */
export function place(recording: Recording, frame: number): Placed {
  const numbers = recording.frames[frame];
  if (!numbers) throw new Error(`There's no frame ${frame}.`);
  const at: Vec3[] = [];
  const turn: Quat[] = [];
  for (const joint of recording.joints) {
    const move: Vec3 = [0, 0, 0];
    let q: Quat = [0, 0, 0, 1];
    joint.channels.forEach((channel, i) => {
      const v = numbers[joint.from + i]!;
      const axis = 'XYZ'.indexOf(channel[0]!);
      if (channel.endsWith('position')) move[axis] = v;
      else {
        const half = (v * Math.PI) / 360;
        const by: Quat = [0, 0, 0, Math.cos(half)];
        by[axis] = Math.sin(half);
        q = times(q, by);
      }
    });
    const local = plus(joint.offset, move);
    if (joint.parent < 0) {
      at.push(local);
      turn.push(q);
    } else {
      at.push(plus(at[joint.parent]!, turned(turn[joint.parent]!, local)));
      turn.push(times(turn[joint.parent]!, q));
    }
  }
  return { at, turn };
}
