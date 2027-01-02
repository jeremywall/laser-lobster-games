import type { Drum } from './tune.ts';

/**
 * The drums, worked out once as plain samples when the game opens. Playing one is then only
 * playing back a short recording, which is much cheaper than building it from waves every time.
 */

/** Seconds each lasts. */
const LENGTHS: Record<Exclude<Drum, 'rise'>, number> = { kick: 0.32, snare: 0.62, hat: 0.05, open: 0.2, tom: 0.42, crash: 1.7 };
export type Baked = Record<keyof typeof LENGTHS, Float32Array<ArrayBuffer>>;

export function bakeDrums(rate: number): Baked {
  // Hiss that's the same every time.
  let a = 7;
  const hiss = () => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return a / 2147483648;
  };
  /** A wave whose pitch falls from one note to another. Returns where it's got to in its cycle. */
  const falling = (from: number, to: number, quick: number) => (t: number) => 2 * Math.PI * (to * t + ((from - to) * (1 - Math.exp(-t * quick))) / quick);
  const make = (drum: keyof typeof LENGTHS, at: (t: number) => number) => {
    const samples = new Float32Array(Math.floor(LENGTHS[drum] * rate));
    const fade = 0.01 * rate;
    // Ends at nothing, so there's no click.
    for (let i = 0; i < samples.length; i++) samples[i] = at(i / rate) * Math.min(1, (samples.length - i) / fade, (i + 1) / 24);
    return samples;
  };
  /** Takes the low end off hiss. */
  const thin = () => {
    let before = 0;
    return () => {
      const now = hiss();
      const out = (now - before) * 0.6;
      before = now;
      return out;
    };
  };
  const [kick, body, tom] = [falling(165, 46, 32), falling(260, 178, 30), falling(190, 105, 9)];
  const [hat, open, crash] = [thin(), thin(), thin()];
  // The snare's room, in two halves that don't quite line up.
  let dull = 0;
  return {
    kick: make('kick', (t) => Math.sin(kick(t)) * Math.exp(-t * 9) + hiss() * 0.25 * Math.exp(-t * 220)),
    // A crack, and then a big bright room that's cut off short: the sound of the 1980s.
    snare: make('snare', (t) => {
      dull += (hiss() - dull) * 0.55;
      const room = t < 0.3 ? 0.42 * (1 - t * 0.9) : 0.42 * 0.73 * Math.exp(-(t - 0.3) * 16);
      return Math.sin(body(t)) * 0.6 * Math.exp(-t * 20) + hiss() * 0.5 * Math.exp(-t * 30) + dull * room;
    }),
    hat: make('hat', (t) => hat() * Math.exp(-t * 75)),
    open: make('open', (t) => open() * Math.exp(-t * 15)),
    tom: make('tom', (t) => Math.sin(tom(t)) * Math.exp(-t * 8) + hiss() * 0.18 * Math.exp(-t * 45)),
    crash: make('crash', (t) => crash() * (Math.exp(-t * 2.6) * 0.7 + Math.exp(-t * 30) * 0.3)),
  };
}
