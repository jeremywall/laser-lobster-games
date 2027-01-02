/**
 * Every color in the world that jets, bolts and missiles are seen against. Players keep their colors from the lobby, pink and violet
 * too, so it's the sky and the city that stay clear of them: dark, whatever their color. test/colors.test.ts checks that,
 * for the common kinds of color blindness as well.
 */
export const SKY = { top: '#07041c', mid: '#1b0a48', low: '#450e58' } as const;
export const SUN = { top: '#ffe66b', middle: '#ff9a5c', low: '#ff4f86', /** Added to the sky round it. */ glow: '#390b2c' } as const;
/** Which way the sun is, as an angle from +z toward +x, how high up its middle is, and how big it is. */
export const SUN_AT = { turn: 2.5, high: 0.2, size: 0.27 } as const;
export const GROUND = { base: '#0b0624', line: '#4a3bd0', far: '#2f1566' } as const;
export const CITY = {
  wall: '#120a30', roof: '#1d1050', rock: '#12082e', gate: '#241266',
  pink: '#b0287e', cyan: '#2477a8', gateLine: '#9db2ff',
  window: ['#a8662a', '#8f2f74', '#2a6f96'],
  /** A jet's dark skin, and its cockpit. */
  body: '#150e34', glass: '#4a3f9c',
} as const;
/** The dark edge round everything that flies, for when it's in front of the sun. */
export const INK = '#07021a';
