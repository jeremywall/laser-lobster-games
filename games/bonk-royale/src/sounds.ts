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

  /** A wobbly, spooky whistle, like an old film's flying saucer. */
  function spooky(from: number, to: number, lasts: number, volume: number) {
    const start = context.currentTime;
    const source = new OscillatorNode(context, { type: 'sine', frequency: from });
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + lasts);
    const wobble = new OscillatorNode(context, { type: 'sine', frequency: 6 });
    const depth = new GainNode(context, { gain: from * 0.06 });
    wobble.connect(depth).connect(source.frequency);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + lasts * 0.25);
    gain.gain.setValueAtTime(volume, start + lasts * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    source.connect(gain).connect(output);
    for (const node of [source, wobble]) {
      node.start(start);
      node.stop(start + lasts);
    }
  }

  let shrugUntil = 0;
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
    ufo() {
      spooky(520, 900, 1.4, 0.16);
      spooky(780, 620, 2.2, 0.1);
      tone({ wave: 'sawtooth', from: 55, to: 70, lasts: 2.4, volume: 0.08 });
    },
    ufoLeave() {
      spooky(600, 1600, 1.6, 0.14);
      noise(300, 3000, 1.4, 0.12);
    },
    laser: () => tone({ wave: 'square', from: 1800, to: 260, lasts: 0.16, volume: 0.07 }),
    /** A deep, rumbling howl from the trees. */
    roar() {
      tone({ wave: 'sawtooth', from: 95, to: 150, lasts: 0.6, volume: 0.22 });
      tone({ wave: 'sawtooth', from: 150, to: 60, at: 0.55, lasts: 1.5, volume: 0.26 });
      tone({ wave: 'square', from: 71, to: 45, at: 0.3, lasts: 1.8, volume: 0.1 });
      noise(500, 120, 2.1, 0.35);
    },
    /** A big swipe landing: a whoosh and a heavy thump. */
    thump() {
      noise(400, 1800, 0.14, 0.25);
      tone({ from: 110, to: 38, lasts: 0.35, volume: 0.85 });
      noise(700, 80, 0.3, 0.5);
    },
    /** A dull, furry thud: your shot did nothing. No more than a few a second, for fast weapons. */
    shrug() {
      if (context.currentTime < shrugUntil) return;
      shrugUntil = context.currentTime + 0.18;
      tone({ wave: 'triangle', from: 170, to: 110, lasts: 0.1, volume: 0.14 });
    },
    splat() {
      tone({ from: 300, to: 900, lasts: 0.12, volume: 0.3 });
      tone({ wave: 'triangle', from: 900, to: 220, at: 0.1, lasts: 0.22, volume: 0.22 });
      noise(1200, 300, 0.3, 0.2);
    },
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
