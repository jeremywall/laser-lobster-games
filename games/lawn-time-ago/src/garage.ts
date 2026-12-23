/** The mowers and the dads there are to pick from. They only change how someone looks: they all drive the same. */

export const MOWERS = [
  { id: 'ride-on', icon: '🚜', name: 'Ride-on' },
  { id: 'push', icon: '🛹', name: 'Push mower' },
  { id: 'robot', icon: '🤖', name: 'Robot' },
  { id: 'goat', icon: '🐐', name: 'Goat on wheels' },
] as const;
export type MowerKind = (typeof MOWERS)[number]['id'];

export const DADS = [
  { id: 'visor', icon: '😎', name: 'Visor' },
  { id: 'straw-hat', icon: '👒', name: 'Straw hat' },
  { id: 'bathrobe', icon: '☕', name: 'Bathrobe' },
  { id: 'sunscreen', icon: '🧴', name: 'Too much sunscreen' },
] as const;
export type DadKind = (typeof DADS)[number]['id'];

/** Which of MOWERS and which of DADS someone is, by number. */
export type Outfit = [mower: number, dad: number];

/** Eight people in a row all start out different. */
export const outfitFor = (seat: number): Outfit => [seat % MOWERS.length, (seat + Math.floor(seat / MOWERS.length)) % DADS.length];

export function isOutfit(o: unknown): o is Outfit {
  const ok = (n: unknown, most: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < most;
  return Array.isArray(o) && o.length === 2 && ok(o[0], MOWERS.length) && ok(o[1], DADS.length);
}
