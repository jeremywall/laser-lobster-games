/** The six kinds of puppy, and who gets which. The server uses this too, so there's no drawing in it. */

interface Breed {
  name: string;
  /** Its head, body and arms. */
  fur: string;
  /** Round its nose, its tummy and its paws. */
  muzzle: string;
  ears: string;
}

/** In the order of `ONLY` in shapes.ts. What else makes each one different is in models.ts. */
export const BREEDS = [
  { name: 'Beagle', fur: '#dc9a58', muzzle: '#fff3df', ears: '#8a4f2a' },
  { name: 'Corgi', fur: '#f59b3c', muzzle: '#ffffff', ears: '#f08a28' },
  { name: 'Dalmatian', fur: '#fbfbff', muzzle: '#ffffff', ears: '#3a3550' },
  { name: 'Husky', fur: '#7f8fb0', muzzle: '#ffffff', ears: '#5d6a8c' },
  { name: 'Poodle', fur: '#f3b3c6', muzzle: '#ffdce6', ears: '#e893ae' },
  { name: 'Pug', fur: '#ecd0a2', muzzle: '#4b3d48', ears: '#4b3d48' },
] as const satisfies readonly Breed[];

/** Which puppy each player has: a place in `BREEDS`. */
export type Pups = Record<string, number>;

/** A random puppy for everyone. All six are out before there are two of any. */
export function dealPups(ids: readonly string[], random: () => number = Math.random): Pups {
  const pups: Pups = {};
  let left: number[] = [];
  for (const id of ids) {
    if (left.length === 0) left = BREEDS.map((_, i) => i);
    pups[id] = left.splice(Math.floor(random() * left.length), 1)[0]!;
  }
  return pups;
}
