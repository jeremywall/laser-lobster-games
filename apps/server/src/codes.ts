import { randomInt } from 'node:crypto';

/** Words that are easy to say out loud and spell. 3 to 6 letters each. */
const WORDS = [
  'TACO', 'FROG', 'CRAB', 'FISH', 'MOON', 'STAR', 'CAKE', 'DUCK', 'BEAR', 'LION',
  'SHIP', 'KITE', 'DRUM', 'SNOW', 'LEAF', 'CORN', 'PLUM', 'GOAT', 'WOLF', 'BOAT',
  'SHARK', 'WHALE', 'SQUID', 'CORAL', 'OCEAN', 'BEACH', 'PIZZA', 'LEMON', 'MANGO', 'GRAPE',
  'ROBOT', 'TIGER', 'ZEBRA', 'PANDA', 'OTTER', 'KOALA', 'CAMEL', 'HIPPO', 'CLOUD', 'TRAIN',
  'ROCKET', 'PICKLE', 'WAFFLE', 'NUGGET', 'COOKIE', 'BANANA', 'TURTLE', 'PIRATE', 'DRAGON', 'BUBBLE',
];

/** e.g. "TACO-4827": half a million combinations, and guesses are rate limited. */
export function makeCode(isTaken: (code: string) => boolean): string {
  for (;;) {
    const code = `${WORDS[randomInt(WORDS.length)]}-${String(randomInt(10_000)).padStart(4, '0')}`;
    if (!isTaken(code)) return code;
  }
}
