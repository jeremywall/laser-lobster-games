import type { GameAudio } from '@lobster/game-sdk';
import type { Cue } from './cues.ts';

/** Every sound is made from simple waves, so there are no files to download. */

interface Tone {
  wave?: OscillatorType;
  /** Pitch in hertz. With `to`, it slides there by the end. */
  from: number;
  to?: number;
  /** Seconds from now. */
  at?: number;
  lasts: number;
  volume: number;
}

export function createSounds({ context, output }: GameAudio): (cue: Cue) => void {
  const hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  /** A volume knob that starts quickly and fades to nothing, so there are no clicks. */
  function fade(start: number, lasts: number, volume: number): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    gain.connect(output);
    return gain;
  }

  function tone({ wave = 'sine', from, to, at = 0, lasts, volume }: Tone) {
    const start = context.currentTime + at;
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, start);
    if (to) source.frequency.exponentialRampToValueAtTime(to, start + lasts);
    source.connect(fade(start, lasts, volume));
    source.start(start);
    source.stop(start + lasts);
  }

  /** A whoosh or crackle, depending on the pitch. */
  function noise(from: number, to: number, lasts: number, volume: number) {
    const start = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
    const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: from, Q: 1.2 });
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + lasts);
    source.connect(filter).connect(fade(start, lasts, volume));
    source.start(start, Math.random());
    source.stop(start + lasts);
  }

  function tune(notes: number[], gap: number, volume: number, wave: OscillatorType = 'triangle') {
    notes.forEach((from, i) => {
      const last = i === notes.length - 1;
      tone({ wave, from, at: i * gap, lasts: last ? gap * 4 : gap * 1.6, volume });
    });
  }

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.4 }),
    warn: () => tone({ from: 520, to: 780, lasts: 0.16, volume: 0.12 }),
    laser() {
      tone({ wave: 'sawtooth', from: 1500, to: 180, lasts: 0.32, volume: 0.16 });
      tone({ wave: 'square', from: 760, to: 90, lasts: 0.28, volume: 0.07 });
    },
    sweep() {
      tone({ wave: 'sawtooth', from: 110, to: 190, lasts: 2.2, volume: 0.13 });
      noise(500, 1600, 2.2, 0.16);
    },
    zapMe() {
      noise(3000, 250, 0.6, 0.6);
      tone({ wave: 'sawtooth', from: 620, to: 55, lasts: 0.7, volume: 0.3 });
    },
    zapFriend() {
      noise(2600, 500, 0.3, 0.3);
      tone({ wave: 'square', from: 420, to: 110, lasts: 0.3, volume: 0.09 });
    },
    power: () => tune([523, 659, 784, 1047], 0.06, 0.28),
    friendPower: () => tune([523, 784], 0.06, 0.08),
    shield() {
      tone({ from: 1900, to: 1250, lasts: 0.45, volume: 0.2 });
      tone({ from: 2650, to: 1700, at: 0.03, lasts: 0.35, volume: 0.12 });
    },
    bump: () => tone({ from: 150, to: 420, lasts: 0.22, volume: 0.45 }),
    roundOver: () => tune([659, 523, 587], 0.13, 0.22),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return (cue) => {
    // While sound is blocked the clock stands still, and everything would play at once later.
    if (context.state === 'running') play[cue]();
  };
}
