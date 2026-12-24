import type { Player } from '@lobster/game-sdk';

/** Two flocks: who's in which, and what they're called. */

export const FLOCKS = [
  { name: 'Sunny Flock', short: 'Sunny', icon: '☀️', color: '#ff8a1f' },
  { name: 'Salty Flock', short: 'Salty', icon: '🧂', color: '#3f8cff' },
] as const;

/** A bot the game brings along when the flocks are uneven. */
export const GUEST = { id: 'guest-gull', name: 'Gulliver', color: '#ffffff' } as const;

/**
 * People first, one to each flock in turn, so they're as even as they can be. Then the lobby's bots go wherever there are fewer,
 * and if it's still uneven the game brings a bot of its own.
 */
export function makeFlocks(players: readonly Pick<Player, 'id' | 'isBot'>[]): { flockOf: Map<string, number>; guest: boolean } {
  const flockOf = new Map<string, number>();
  const count = [0, 0];
  const add = (id: string) => {
    const flock = count[0]! <= count[1]! ? 0 : 1;
    count[flock]!++;
    flockOf.set(id, flock);
  };
  for (const p of players) if (!p.isBot) add(p.id);
  for (const p of players) if (p.isBot) add(p.id);
  const guest = players.length % 2 === 1;
  if (guest) add(GUEST.id);
  return { flockOf, guest };
}
