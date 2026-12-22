import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);

  /**
   * Grandma, talking in made-up mumbles: a run of short wobbly syllables, each a buzz with a softer note
   * over it. `mood` lifts the pitch when she's pleased and drops it when she isn't.
   */
  function mumble(syllables: number, mood: number, at = 0) {
    let when = at;
    let pitch = 235 * mood;
    for (let i = 0; i < syllables; i++) {
      const last = i === syllables - 1;
      const lasts = (last ? 0.24 : 0.1) + Math.random() * 0.07;
      pitch = 235 * mood * (0.86 + Math.random() * 0.34);
      const to = pitch * (last ? (mood >= 1 ? 1.3 : 0.7) : 0.88 + Math.random() * 0.24);
      tone({ wave: 'sawtooth', from: pitch, to, at: when, lasts, volume: 0.09 });
      tone({ wave: 'triangle', from: pitch * 2, to: to * 2, at: when, lasts, volume: 0.13 });
      tone({ wave: 'sine', from: pitch * 3.1, to: to * 2.7, at: when + 0.01, lasts: lasts * 0.7, volume: 0.05 });
      when += lasts * 0.86 + 0.02;
    }
  }

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 660, lasts: 0.4, volume: 0.3 }),
    hop: () => tone({ wave: 'sine', from: 240, to: 520, lasts: 0.13, volume: 0.16 }),
    // Grandma says a clue, and a soft ding if it's one of yours.
    clue: () => mumble(5 + Math.floor(Math.random() * 3), 1),
    match: () => tone({ wave: 'triangle', from: 988, at: 0.85, lasts: 0.3, volume: 0.22 }),
    shadow: () => tone({ wave: 'sine', from: 130, to: 175, lasts: 0.7, volume: 0.22 }),
    whoosh() {
      noise(1600, 260, 0.4, 0.5);
      tone({ from: 300, to: 60, lasts: 0.38, volume: 0.25 });
    },
    // She closes on nothing.
    miss() {
      noise(420, 200, 0.14, 0.2);
      mumble(2, 0.8, 0.25);
    },
    shove() {
      noise(700, 220, 0.14, 0.32);
      tone({ from: 190, to: 80, lasts: 0.14, volume: 0.3 });
    },
    shoveFar: () => noise(600, 220, 0.12, 0.1),
    shoved: () => tone({ wave: 'square', from: 520, to: 170, lasts: 0.26, volume: 0.11 }),
    // You're the one she wanted.
    grab() {
      tune([659, 784, 988, 1319], 0.09, 0.3);
      mumble(4, 1.35, 0.4);
    },
    grabFar() {
      tune([659, 988], 0.09, 0.12);
      mumble(4, 1.35, 0.2);
    },
    // "That's not it!"
    wrong() {
      mumble(4, 0.72, 0.05);
      tone({ wave: 'square', from: 220, to: 150, lasts: 0.4, volume: 0.1 });
    },
    wrongFar: () => mumble(4, 0.72, 0.05),
    // Flying out, with a slide whistle.
    toss() {
      tone({ wave: 'sine', from: 380, to: 1250, lasts: 0.4, volume: 0.2 });
      tone({ wave: 'sine', from: 1250, to: 260, at: 0.38, lasts: 0.55, volume: 0.16 });
    },
    points: () => tune([784, 1047], 0.08, 0.24),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue: Cue) {
      if (isReady()) sounds[cue]();
    },
  };
}
