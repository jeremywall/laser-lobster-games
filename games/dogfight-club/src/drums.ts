import type { Drum } from './tune.ts';

/**
 * The band's drums, each worked out once as plain samples. Playing one is then only playing back a short
 * recording, which is much cheaper than making it from waves every time.
 */

/** Seconds each lasts. */
const LENGTHS: Record<Drum, number> = { bass: 0.34, snare: 0.19, clash: 0.28, splash: 1.5, woof: 0.26 };
export const DRUMS = Object.keys(LENGTHS) as Drum[];

export function bakeDrum(drum: Drum, rate: number): Float32Array<ArrayBuffer> {
  // Hiss that's the same every time.
  let a = 11;
  const hiss = () => {
    a = (Math.imul(a, 1103515245) + 12345) | 0;
    return a / 2147483648;
  };
  /** Hiss without its low end, for metal and snares. */
  let before = 0;
  const thin = () => {
    const now = hiss();
    const out = (now - before) * 0.6;
    before = now;
    return out;
  };
  /** A wave whose pitch changes as it goes. */
  let turned = 0;
  const wave = (hertz: number) => Math.sin((turned += (2 * Math.PI * hertz) / rate));
  // A mouth that opens and shuts, for the woof: a throat's buzz, ringing at one pitch.
  let [low, band] = [0, 0];
  const mouth = (sound: number, hertz: number, narrow: number) => {
    const f = 2 * Math.sin((Math.PI * hertz) / rate);
    low += f * band;
    band += f * (sound - low - narrow * band);
    return band;
  };
  let throat = 0;
  const shapes: Record<Drum, (t: number) => number> = {
    // Big, soft and round, with a felt beater.
    bass: (t) => wave(58 + 70 * Math.exp(-t * 38)) * Math.exp(-t * 10) + hiss() * 0.1 * Math.exp(-t * 150),
    // Tight and dry, with a good rattle.
    snare: (t) => wave(205 + 60 * Math.exp(-t * 60)) * 0.4 * Math.exp(-t * 32) + thin() * 0.95 * Math.exp(-t * 24) + hiss() * 0.25 * Math.exp(-t * 60),
    // Two small cymbals, choked.
    clash: (t) => thin() * Math.min(1, t * 200) * Math.exp(-t * 17),
    splash: (t) => thin() * Math.min(1, t * 300) * (0.65 * Math.exp(-t * 3.4) + 0.35 * Math.exp(-t * 25)),
    woof(t) {
      const along = t / LENGTHS.woof;
      throat = (throat + (210 + 190 * Math.sin(Math.PI * Math.min(1, along * 1.5))) / rate) % 1;
      const buzz = throat * 2 - 1 + hiss() * 0.25;
      return mouth(buzz, 620 + 520 * Math.sin(Math.PI * along), 0.35) * Math.min(1, t * 90) * Math.exp(-along * 3.2) * 0.9;
    },
  };
  const samples = new Float32Array(Math.floor(LENGTHS[drum] * rate));
  const fade = 0.012 * rate;
  // It starts and ends at nothing, so there's no click.
  for (let i = 0; i < samples.length; i++) samples[i] = shapes[drum](i / rate) * Math.min(1, (samples.length - 1 - i) / fade, i / 20);
  return samples;
}
