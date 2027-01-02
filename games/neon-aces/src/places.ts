/** Where things are that are only to look at. Plain numbers, so the tests can check them. */

/** A pyramid, with its foot this far from its middle, and how far it's turned. */
export interface Mountain { x: number; z: number; wide: number; high: number; turn: number; sides: number }

/** The same made-up numbers every time. */
function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Two rows of them all the way round, the back one higher. */
export const MOUNTAINS: readonly Mountain[] = (() => {
  const roll = dice(41);
  const row = (many: number, out: number, wide: number, high: number): Mountain[] => Array.from({ length: many }, (_, i) => {
    const a = ((i + roll() * 0.6) / many) * Math.PI * 2;
    const size = 0.7 + roll() * 0.6;
    const far = out + roll() * 50;
    return { x: Math.sin(a) * far, z: Math.cos(a) * far, wide: wide * size, high: high * size, turn: roll() * 6, sides: 4 + Math.floor(roll() * 2) };
  });
  return [...row(40, 740, 62, 84), ...row(34, 930, 105, 165)];
})();
