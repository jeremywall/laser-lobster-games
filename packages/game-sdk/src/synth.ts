import type { GameAudio } from './index.ts';

/** Makes sounds from simple waves, so games have no audio files to download. */

export interface Tone {
  wave?: OscillatorType;
  /** Pitch in hertz. With `to`, it slides there by the end. */
  from: number;
  to?: number;
  /** Seconds from now. */
  at?: number;
  lasts: number;
  volume: number;
}

export function createSynth({ context, output }: GameAudio) {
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

  return {
    tone,
    noise,
    tune,
    /** False while the browser blocks sound. Don't play then, or it all comes out at once later. */
    isReady: () => context.state === 'running',
  };
}
