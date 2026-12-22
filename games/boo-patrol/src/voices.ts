import type { GameAudio } from '@lobster/game-sdk';
import type { State } from './shared.ts';
import type { GhostKind } from './tuning.ts';

/** The ghosts' voices: a buzz through two filters shaped like a mouth saying "oo", "ah" or "ee". No words, only noises. */

export type Line =
  /** Floating about, or having a giggle. */
  | 'idle' | 'laugh'
  /** Held by a beam, worn out, and shut in a lunchbox. */
  | 'strain' | 'snore' | 'caught'
  /** Startled, and off it goes. */
  | 'flee' | 'whee'
  /** The boss's own: getting up, puffing up, and in a temper. */
  | 'yawn' | 'gulp' | 'roar';

type Vowel = 'oo' | 'oh' | 'ah' | 'eh' | 'ee';
const MOUTH: Record<Vowel, [number, number]> = { oo: [320, 800], oh: [520, 900], ah: [760, 1180], eh: [540, 1800], ee: [290, 2300] };
/** One noise: a vowel sliding from one pitch to another (as a share of the ghost's own), for so many seconds, after a gap. */
type Noise = [vowel: Vowel, from: number, to: number, lasts: number, gap?: number];

const LINES: Record<Line, Noise[][]> = {
  idle: [
    [['oo', 0.9, 1.35, 0.5], ['oo', 1.35, 0.85, 0.6]],
    [['oo', 1, 1.2, 0.28], ['ah', 1.2, 0.95, 0.4]],
    [['oh', 0.8, 0.9, 0.3, 0.05], ['oh', 1.1, 0.8, 0.5]],
  ],
  laugh: [
    [['ee', 1.3, 1.15, 0.12, 0.05], ['ee', 1.4, 1.2, 0.12, 0.05], ['ee', 1.5, 1.2, 0.2]],
    [['ah', 1.2, 1, 0.13, 0.05], ['ah', 1.15, 0.95, 0.13, 0.05], ['ah', 1.1, 0.85, 0.13, 0.05], ['ah', 1, 0.75, 0.24]],
  ],
  strain: [[['eh', 1.1, 1.4, 0.35, 0.04], ['eh', 1.25, 1.6, 0.45]], [['oo', 1.5, 1.1, 0.2, 0.03], ['eh', 1.2, 1.5, 0.5]]],
  snore: [[['oh', 0.45, 0.62, 0.7, 0.15], ['oo', 1.15, 0.9, 0.55]]],
  caught: [[['oh', 1.6, 1.5, 0.18], ['oh', 1.5, 0.45, 0.9]]],
  flee: [[['oo', 1.2, 2, 0.22], ['ee', 2, 1.7, 0.3]]],
  whee: [[['oo', 1, 1.5, 0.15], ['ee', 1.5, 2.1, 0.65]]],
  yawn: [[['ah', 0.8, 1.5, 0.9], ['ah', 1.5, 0.7, 1.2, 0.2], ['oh', 0.8, 0.7, 0.35, 0.08], ['eh', 0.9, 0.7, 0.5]]],
  gulp: [[['oo', 0.7, 1.7, 0.7]]],
  roar: [[['oh', 0.9, 1.3, 0.25], ['ah', 1.3, 0.75, 0.9]]],
};
/** Each kind's own pitch in hertz, how wobbly it is, and how fast it talks. */
const VOICE: Record<GhostKind, { pitch: number; wobble: number; hurry: number }> = {
  basic: { pitch: 290, wobble: 14, hurry: 1 },
  thrower: { pitch: 205, wobble: 9, hurry: 1.15 },
  pretender: { pitch: 370, wobble: 8, hurry: 1.1 },
  possessor: { pitch: 235, wobble: 34, hurry: 0.8 },
  splitter: { pitch: 140, wobble: 10, hurry: 0.75 },
  little: { pitch: 560, wobble: 18, hurry: 1.6 },
  boss: { pitch: 92, wobble: 4, hurry: 0.8 },
};

export interface Voices { say(kind: GhostKind, line: Line, volume: number): void }

export function createVoices({ context, output }: GameAudio): Voices {
  return {
    say(kind, line, volume) {
      if (context.state !== 'running' || volume < 0.01) return;
      const { pitch, wobble, hurry } = VOICE[kind];
      const own = pitch * (0.92 + Math.random() * 0.16);
      const ways = LINES[line];
      let at = context.currentTime + 0.01;
      for (const [vowel, from, to, long, gap = 0] of ways[Math.floor(Math.random() * ways.length)]!) {
        const lasts = long / hurry;
        const buzz = new OscillatorNode(context, { type: 'sawtooth', frequency: own * from });
        buzz.frequency.setValueAtTime(own * from, at);
        buzz.frequency.exponentialRampToValueAtTime(own * to, at + lasts);
        const shiver = new OscillatorNode(context, { frequency: 6.5 });
        const depth = new GainNode(context, { gain: wobble });
        shiver.connect(depth).connect(buzz.frequency);
        const gain = new GainNode(context, { gain: 0 });
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.05, lasts * 0.3));
        gain.gain.setValueAtTime(volume, at + lasts * 0.7);
        gain.gain.linearRampToValueAtTime(0, at + lasts);
        gain.connect(output);
        MOUTH[vowel].forEach((frequency, i) => {
          const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency, Q: i ? 9 : 5 });
          buzz.connect(filter).connect(new GainNode(context, { gain: i ? 0.7 : 1.3 })).connect(gain);
        });
        for (const source of [buzz, shiver]) {
          source.start(at);
          source.stop(at + lasts + 0.02);
        }
        at += lasts + gap;
      }
    },
  };
}

/** What the ghosts have to say about whatever just happened. */
export function linesFor(before: State, after: State): { kind: GhostKind; line: Line; x: number; z: number }[] {
  if (after.phase !== 'play' || before.phase !== 'play') return [];
  const said: ReturnType<typeof linesFor> = [];
  for (const g of after.ghosts) {
    const old = before.ghosts.find((o) => o.id === g.id);
    const say = (line: Line) => said.push({ kind: g.kind, line, x: g.x, z: g.z });
    if (g.mood === old?.mood) continue;
    if (g.mood === 'flee') say('flee');
    if (g.mood === 'swoop') say('whee');
    if (g.mood === 'wake') say('yawn');
    if (g.mood === 'spit') say('gulp');
    if (g.mood === 'slam') say('roar');
    if (g.mood === 'dazed') say('snore');
    if (old?.mood === 'dazed') say('roar');
  }
  if (after.catches > before.catches) {
    // Whoever's gone is in a lunchbox.
    const gone = before.ghosts.find((g) => g.beams > 0 && !after.ghosts.some((o) => o.id === g.id));
    if (gone) said.push({ kind: gone.kind, line: 'caught', x: gone.x, z: gone.z });
  }
  const slimed = after.players.find((p) => p.slimes > (before.players.find((o) => o.id === p.id)?.slimes ?? Infinity));
  if (slimed) {
    const [joker] = [...after.ghosts].sort((a, b) => Math.hypot(a.x - slimed.x, a.z - slimed.z) - Math.hypot(b.x - slimed.x, b.z - slimed.z));
    if (joker) said.push({ kind: joker.kind, line: 'laugh', x: joker.x, z: joker.z });
  }
  return said;
}
