import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';
import type { WeaponId } from './shared.ts';

export interface Sounds {
  play(cue: Cue): void;
  /** Your own shot, played the moment you fire. */
  fire(weapon: WeaponId): void;
  /** How loud the flamethrower roar is, from 0 (silent) to 1 (yours). Call it every frame. */
  flame(level: number): void;
  /** A beep for a vote or a weapon swap. */
  click(): void;
  destroy(): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { context, output } = audio;
  const { tone, noise, tune, isReady } = createSynth(audio);

  // The flamethrower never stops, it just goes silent, so it can roar smoothly.
  const hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const roar = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const roarFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 700, Q: 0.8 });
  const roarVolume = new GainNode(context, { gain: 0 });
  roar.connect(roarFilter).connect(roarVolume).connect(output);
  roar.start();

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go() {
      tone({ wave: 'square', from: 523, lasts: 0.12, volume: 0.12 });
      tone({ wave: 'square', from: 784, at: 0.12, lasts: 0.4, volume: 0.14 });
    },
    drop: () => noise(300, 1500, 1.2, 0.25),
    land: () => tone({ from: 150, to: 60, lasts: 0.2, volume: 0.45 }),
    hit: () => tone({ wave: 'square', from: 1400, lasts: 0.05, volume: 0.09 }),
    hurt() {
      tone({ from: 220, to: 90, lasts: 0.16, volume: 0.4 });
      noise(900, 300, 0.1, 0.25);
    },
    ko: () => tune([784, 988, 1319], 0.07, 0.22, 'square'),
    out: () => tune([392, 330, 262, 196], 0.16, 0.28),
    pickup: () => tune([523, 784, 1047], 0.06, 0.24),
    gear() {
      tone({ wave: 'triangle', from: 660, to: 1320, lasts: 0.25, volume: 0.22 });
    },
    boom() {
      noise(900, 60, 0.9, 0.9);
      tone({ from: 120, to: 35, lasts: 0.7, volume: 0.7 });
    },
    farBoom: () => noise(400, 60, 0.7, 0.3),
    farShot: () => noise(1800, 600, 0.06, 0.08),
    zone() {
      tone({ wave: 'sawtooth', from: 180, to: 140, lasts: 0.9, volume: 0.12 });
      tone({ wave: 'sawtooth', from: 270, to: 210, lasts: 0.9, volume: 0.08 });
    },
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  const shots: Record<WeaponId, () => void> = {
    smg() {
      noise(2600, 700, 0.07, 0.35);
      tone({ wave: 'square', from: 180, to: 90, lasts: 0.05, volume: 0.12 });
    },
    shotgun() {
      noise(1800, 150, 0.35, 0.85);
      tone({ from: 140, to: 50, lasts: 0.3, volume: 0.6 });
    },
    sniper() {
      noise(4000, 400, 0.18, 0.7);
      tone({ wave: 'sawtooth', from: 900, to: 120, lasts: 0.35, volume: 0.18 });
    },
    rpg() {
      noise(500, 2500, 0.5, 0.5);
      tone({ from: 90, to: 160, lasts: 0.4, volume: 0.3 });
    },
    flame() {},
  };

  return {
    play(cue) {
      if (isReady()) sounds[cue]();
    },
    fire(weapon) {
      if (isReady()) shots[weapon]();
    },
    flame(level) {
      const now = context.currentTime;
      roarVolume.gain.setTargetAtTime(level * 0.4, now, 0.06);
      roarFilter.frequency.setTargetAtTime(500 + level * 900, now, 0.1);
    },
    click: () => {
      if (isReady()) tone({ wave: 'triangle', from: 880, lasts: 0.06, volume: 0.15 });
    },
    destroy() {
      roar.stop();
      roarVolume.disconnect();
    },
  };
}
